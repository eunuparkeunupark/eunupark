// Light World: EP World 가운데 공원(울타리 안)을 비스듬히 내려다본 3/4 시점 2D 컬러 지도(park.js, 1m = 20px, 끝에서 멈춤).
// WASD/화살표로 움직이고(나무·가스등·울타리·물·코트 펜스에 막힘), Space 점프, Shift 로 벤치·의자·그네(play.js)에 앉기·자전거 타기,
// 그 밖에서는 Shift 땅에 앉기 → 눕기. 가까운 사람 목소리가 들리고(net.js hearK),
// 채팅하면 머리 위 말풍선, 말하면 머리가 커진다.
// start(store): index.html 이 로그인(또는 손님·로컬 데모) 뒤 부른다. store 는 store-fire.js / store-local.js.
import { createNet, sample } from './net.js';
import { createChat } from './chat.js';
import { createPark, S, K, HK } from './park.js';
import { createPlay, BIKE_SEAT } from './play.js';

const SPEED = 150; // px/s (7.5 m/s)
const SIT_R = 1.6; // 이 거리(m) 안의 빈 자리에 앉는다
const BUBBLE_MS = 5000;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const touch = matchMedia('(pointer: coarse)').matches;

export async function start(store) {
  const me = store.me;
  const D = await (await fetch(new URL('../data/park.json', import.meta.url))).json();
  const park = createPark(D), play = createPlay(D, park);
  const { MAP_W, MAP_H } = park;
  const cv = $('stage'), g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  };
  resize(); addEventListener('resize', resize);

  // 나
  // 처음 자리: EP World 와 같은 분수 북쪽(공지판 바로 뒤), State House 쪽(위)을 본다
  const sp = park.toPx(park.spawn.x + (Math.random() - 0.5) * 1.2, park.spawn.z - Math.random() * 0.5);
  // gp: 0 서기·1 땅에 앉기·2 눕기·3 날아감·4 쓰러짐, ah: 공중 높이(m)·vy, sa: 그네 각, bike: 탄 자전거 번호·v 속도·steer 핸들, fly: 날아가는 중
  const P = { x: sp.x, z: sp.z, ry: -Math.PI / 2, moving: false, walk: 0, talk: 0, sit: null, gp: 0, ah: 0, vy: 0, sa: 0, bike: null, v: 0, steer: 0, fly: null, downT: 0, spin: 0 };
  const cam = { x: P.x, z: P.z };
  let net = null, chat = null, entered = false;

  // ── 그리기 ──
  // 카메라 확대: 화면 1px = 맵 1/ZOOM px. VW·VH = 화면에 보이는 맵 크기
  const zoomOf = () => (W < 600 ? 1.25 : W < 1100 ? 1.45 : 1.6);
  let ZOOM = zoomOf(), VW = W / ZOOM, VH = H / ZOOM;
  function camClamp() {
    // 맵 끝에서 카메라가 멈춘다(맵 밖은 보이지 않음). 화면이 맵보다 큰 축만 가운데
    cam.x = VW >= MAP_W ? MAP_W / 2 : clamp(P.x, VW / 2, MAP_W - VW / 2);
    const mh = MAP_H * K; // 세로는 눌린 화면 좌표(z × K)
    cam.z = VH >= mh ? mh / 2 : clamp(P.z * K, VH / 2, mh - VH / 2);
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  // 캐릭터 한 명: (x, z) 가 발. EP World 3D 캐릭터(v/folk.js)와 같은 몸: 납작한 흰 발 둘 + 흰 원뿔대 몸 + 공 손 둘 + 흰 공 머리(크고 동그란 검은 눈,
  // 왼쪽 위 흰 하이라이트). 보는 방향(ry)대로 몸이 돌아(눈·손·발 자리), 등을 보이면 눈이 안 보인다. talk 0..1 이면 머리가 커진다.
  // 크기: EP World 1단위 = U px(머리 반지름 0.21, 키 약 0.87). 몸은 위에서 아래로 단순히 어두워지는 그라데이션.
  // 자세: o.gp 0 서기·1 땅에 앉기·2 눕기·3 날아감(빙글)·4 쓰러짐, o.seatH 자리 높이(px), o.ah 공중 높이(m), o.ride 자전거
  const U = 56, TILT = 0.5; // TILT = 땅 위 앞뒤 거리가 화면 세로로 보이는 비율
  function drawChar(x, z, o) {
    const ah = o.ah || 0, sk = 1 / (1 + ah * 0.45);
    if (!o.ride) { g.beginPath(); g.ellipse(x, z + 1, (o.gp === 2 || o.gp === 4 ? 0.5 : 0.24) * U * sk, 0.09 * U * sk, 0, 0, Math.PI * 2); g.fillStyle = `rgba(0,0,0,${0.16 * sk})`; g.fill(); }
    if (o.gp === 2 || o.gp === 4) { // 누움: 머리를 보는 쪽(좌우)으로 두고 몸을 눕힘. 쓰러짐(4)은 엎드려 눈이 안 보임
      const dir = Math.cos(o.ry) >= 0 ? 1 : -1, cy = z - 0.42 * U, gy = z - 0.16 * U;
      g.save(); g.translate(x, gy); g.rotate(dir * Math.PI / 2 * 0.94); g.translate(-x, -cy);
      body(x, z, { talk: o.talk, ry: o.gp === 4 ? -Math.PI / 2 : Math.PI / 2, moving: false, gp: 0, seatH: 0 });
      g.restore(); o._lx = x; o._top = gy - 0.5 * U; return;
    }
    const lift = ah * HK * S;
    if (o.gp === 3) { // 날아감: 빙글 돎
      const cy = z - lift - 0.42 * U;
      g.save(); g.translate(x, cy); g.rotate(o.spin || 0); g.translate(-x, -cy); body(x, z - lift, o); g.restore();
      o._lx = x; o._top = cy - 0.62 * U; return;
    }
    const t = body(x, z - lift, o); o._lx = x; o._top = t;
  }
  // 몸 그리기. 반환 = 머리 위 끝 y(이름·말풍선 자리)
  function body(x, z, o) {
    const sitG = o.gp === 1, sitS = !!o.seatH, ride = !!o.ride;
    const ph = o.moving && !sitG && !sitS ? Math.sin(o.walk * 9) : 0;
    const bob = o.moving && !sitG && !sitS ? Math.abs(ph) * 2.2 : 0;
    const y = z - (o.seatH || 0) + (sitG ? 0.1 * U : 0); // 자리에 앉으면 그 높이만큼 위, 땅에 앉으면 몸을 낮춤
    const fx = Math.cos(o.ry), fz = Math.sin(o.ry), rx = -fz, rz = fx; // 앞·오른쪽(땅 위, +z = 화면 아래 = 카메라 쪽)
    const at = (f, r, up) => [x + (fx * f + rx * r) * U, y - bob * (up > 0.2 ? 1 : 0) - up * U + (fz * f + rz * r) * U * TILT];
    const depth = (f, r) => fz * f + rz * r; // 클수록 카메라 쪽(나중에 그림)
    const white = (cx, cy, r, sx = 1, sy = 1) => { // 흰 공(왼쪽 위 밝고 오른쪽 아래 옅은 회색)
      const gr = g.createRadialGradient(cx - r * 0.35 * sx, cy - r * 0.4 * sy, r * 0.1, cx, cy, r * Math.max(sx, sy));
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.65, '#f6f6f6'); gr.addColorStop(1, '#dcdcdc');
      g.beginPath(); g.ellipse(cx, cy, r * sx, r * sy, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    };
    // 발: 걸으면 번갈아 앞뒤로. 땅에 앉으면 앞으로 내밀고, 자리에 앉으면 앞 아래로 늘어뜨림, 자전거는 페달 자리
    const feet = [-1, 1].map((sd) => {
      const f = ride ? 0.02 + Math.cos((o.crank || 0) + (sd > 0 ? Math.PI : 0)) * 0.07 : sitG ? 0.26 : sitS ? 0.18 : 0.03 + ph * sd * 0.09;
      const up = ride ? -0.27 + Math.sin((o.crank || 0) + (sd > 0 ? Math.PI : 0)) * 0.07 : sitG ? -0.07 : sitS ? -0.12 : 0.035 + Math.max(0, ph * sd) * 0.04;
      return { d: depth(f, sd * 0.09), f, r: sd * 0.09, up };
    });
    // 손: 몸 옆, 걸으면 발과 반대로 흔듦. 자전거는 핸들
    const hands = [-1, 1].map((sd) => { const f = ride ? 0.2 : 0.01 - ph * sd * 0.08; return { d: depth(f, sd * (ride ? 0.17 : 0.2)), f, r: sd * (ride ? 0.17 : 0.2), up: ride ? 0.17 : 0.26 }; });
    const foot = (p) => { const [cx, cy] = at(p.f, p.r, p.up); white(cx, cy, 0.1 * U, 1.05, 0.5); };
    const hand = (p) => { const [cx, cy] = at(p.f, p.r, p.up); g.save(); g.shadowColor = 'rgba(0,0,0,0.15)'; g.shadowBlur = 4; g.shadowOffsetY = 2; white(cx, cy, 0.06 * U); g.restore(); };
    for (const p of feet) if (p.d <= 0) foot(p);
    for (const p of hands) if (p.d < 0) hand(p);
    for (const p of feet) if (p.d > 0) foot(p);
    // 몸: 원뿔대(윗면 반지름 0.1, 아래 0.16, 높이 0.38, 땅에서 0.06 위)
    const by = y - bob - 0.06 * U, bt = y - bob - 0.44 * U, tw = 0.1 * U, bw = 0.16 * U, tr = tw * TILT * 0.7, br = bw * TILT * 0.7;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.2)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
    const down = g.createLinearGradient(0, bt, 0, by + br); // 위에서 아래로 단순히 어두워짐
    down.addColorStop(0, '#ffffff'); down.addColorStop(1, '#dcdcdc');
    g.beginPath(); g.moveTo(x - tw, bt); g.lineTo(x - bw, by); g.ellipse(x, by, bw, br, 0, Math.PI, 0, true); g.lineTo(x + tw, bt); g.ellipse(x, bt, tw, tr, 0, 0, Math.PI, true); g.closePath();
    g.fillStyle = down; g.fill(); g.restore();
    g.beginPath(); g.ellipse(x, bt, tw, tr, 0, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
    for (const p of hands) if (p.d >= 0) hand(p);
    // 머리: 흰 공(반지름 0.21, 가운데 높이 0.66)
    const hr = 0.21 * U * (1 + 0.38 * (o.talk || 0)), hy = y - bob - 0.66 * U - (hr - 0.21 * U) * 0.6;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.2)'; g.shadowBlur = 8; g.shadowOffsetY = 4; white(x, hy, hr); g.restore();
    // 눈: 머리 앞쪽 표면의 크고 동그란 검은 점(가로·세로 같은 원). 자리만 보는 방향 따라 옮기고, 옆으로 돌면 머리 테두리에서 잘림, 등을 보이면 안 보임
    const k = hr / 0.21, er = 0.058 * k;
    g.save(); g.beginPath(); g.arc(x, hy, hr, 0, Math.PI * 2); g.clip();
    for (const sd of [-1, 1]) {
      const nf = 0.88, nr = sd * 0.42, nu = 0.06; // 눈 자리 방향(머리 표면 법선, 대략 단위)
      const nx = fx * nf + rx * nr, nz = fz * nf + rz * nr;
      const c = nz * 0.72 + nu * 0.7; // 카메라 쪽으로 향한 정도
      if (c < -0.05) continue;
      const ex = x + nx * hr * 0.9, ey = hy - nu * hr + nz * hr * TILT * 0.5 - (1 - Math.max(0, c)) * hr * 0.12;
      g.globalAlpha = Math.max(0, Math.min(1, (c + 0.05) * 5));
      g.beginPath(); g.arc(ex, ey, er, 0, Math.PI * 2); g.fillStyle = '#111'; g.fill();
      g.beginPath(); g.arc(ex - er * 0.36, ey - er * 0.38, er * 0.3, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
      g.globalAlpha = 1;
    }
    g.restore();
    return hy - hr - 9;
  }
  // 이름·말풍선: 모든 그림 위에(나무 뒤에 있어도 보이게)
  function drawLabel(o) {
    const x = o._lx;
    let top = o._top;
    if (o.bubble) {
      g.font = '500 14px Inter, "Asta Sans", sans-serif';
      const t = o.bubble.length > 60 ? o.bubble.slice(0, 59) + '…' : o.bubble;
      const w = Math.max(98, g.measureText(t).width + 34), h = 32, bx = x - w / 2, by = top - h;
      g.save(); g.shadowColor = 'rgba(0,0,0,0.2)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = '#fff'; roundRect(bx, by, w, h, 16); g.fill(); g.restore();
      g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, by + h / 2 + 1);
      top = by - 10;
    }
    if (o.name) {
      g.font = '400 17px Poppins, Inter, "Asta Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#6b6b6b'; g.fillText(o.name, x, top);
    }
  }


  // ── 다른 사람 ──
  const others = new Map(); // uid → { x, z, ry, walk, talk, lastX, lastZ }
  const bubbles = new Map(); // uid → { text, until }
  const tmp = {};
  function remoteFrame(now, dt) {
    if (!net) return;
    for (const [uid, r] of net.remote) {
      const o = others.get(uid) || { x: r.x, z: r.z, ry: r.ry, walk: 0, talk: 0 };
      const s = sample(r, now, tmp);
      const tx = s ? s.x : r.x, tz = s ? s.z : r.z;
      if (s) { o.x = tx; o.z = tz; o.ry = s.ry; } else { // 접속 표시로만 받는 사람: 걸어가듯 따라감(멀면 순간이동)
        const d = Math.hypot(tx - o.x, tz - o.z);
        if (d > 600) { o.x = tx; o.z = tz; } else if (d > 1) { const st = Math.min(d, SPEED * dt); o.x += (tx - o.x) / d * st; o.z += (tz - o.z) / d * st; }
        o.ry = r.ry;
      }
      o.moving = s ? !!r.moving : Math.hypot(tx - o.x, tz - o.z) > 2;
      if (o.moving) o.walk += dt;
      const fresh = now - (r.at || 0) < 1500;
      const t = Math.max(fresh ? r.lvl || 0 : 0, r.heard || 0);
      o.talk += (t - o.talk) * (t > o.talk ? 0.35 : 0.12);
      o.name = r.name || 'Guest';
      o.sit = r.sit || null;
      o.gp = r.gp || 0; o.ah = r.ah || 0; o.sa = r.sa || 0; o.bk = r.bk ?? null; o.sr = r.sr || 0;
      if (o.gp === 3) o.spin = (o.spin || 0) + dt * 10;
      others.set(uid, o);
    }
    for (const uid of [...others.keys()]) if (!net.remote.has(uid)) others.delete(uid);
  }

  // ── 입력 ──
  const keys = new Set();
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  addEventListener('keydown', (e) => {
    if (!entered || e.target.closest?.('input,textarea')) return;
    if (e.code === 'Enter') { e.preventDefault(); chat.toggle(); keys.clear(); return; }
    if (chat?.open) return;
    if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
    else if (e.code === 'KeyM' && !e.repeat) toggleMic();
    else if (e.code === 'KeyF' && !e.repeat) toggleFull();
    else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) toggleSit();
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) jump(); }
  });
  addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
  addEventListener('blur', () => keys.clear());
  // 터치·마우스 끌기: 누른 자리에서 끈 방향으로 이동(간단한 조이스틱)
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { if (!entered) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; } });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  // ── 앉기·그네·자전거·땅에 앉기/눕기·점프 ──
  // Shift: 가까운(1.6m) 빈 벤치 자리·책상 의자·그네 자리·자전거 중 가장 가까운 것. 없으면 땅에 앉기 → 눕기 → 앉기. Space: 일어나기·점프
  const taken = () => { const t = new Set(); for (const o of others.values()) if (o.sit) t.add(o.sit); return t; };
  const mPos = () => park.toM(P.x, P.z);
  const setM = (x, z) => { const p = park.toPx(x, z); P.x = p.x; P.z = p.z; };
  function toggleSit() {
    if (!entered || P.fly || P.gp === 4) return;
    if (P.bike != null) return getOffBike();
    if (P.sit) return standUp();
    if (P.gp === 1) { P.gp = 2; return; }
    if (P.gp === 2) { P.gp = 1; return; }
    if (P.ah > 0) return;
    const m = mPos(), busy = taken();
    let best = null, bd = SIT_R;
    for (const s of park.seats) { const d = Math.hypot(s.x - m.x, s.z - m.z); if (d < bd && !busy.has(s.id)) { bd = d; best = { type: 'seat', s }; } }
    const sw = play.nearSeat(m.x, m.z, busy, SIT_R);
    if (sw) { const r = play.restOf(sw), d = Math.hypot(r.x - m.x, r.z - m.z); if (d < bd) { bd = d; best = { type: 'swing', id: sw, r }; } }
    const bk = play.nearBike(m.x, m.z, SIT_R);
    if (bk) { const d = Math.hypot(bk.x - m.x, bk.z - m.z); if (d < bd) { bd = d; best = { type: 'bike', b: bk }; } }
    if (!best) { P.gp = 1; return; } // 아무것도 없으면 땅에 앉기
    P.gp = 0;
    if (best.type === 'seat') { const s = best.s; P.sit = s.id; P.seat = s; setM(s.x, s.z); P.ry = Math.atan2(s.fz, s.fx); }
    else if (best.type === 'swing') { const r = best.r; P.sit = best.id; P.seat = { ...r, swing: true, id: best.id }; setM(r.x, r.z); P.ry = Math.atan2(r.fz, r.fx); P.sa = 0; play.my.loops = 0; }
    else { const b = best.b; P.bike = b.id; P.v = 0; P.steer = 0; setM(b.x, b.z); P.ry = b.h; }
  }
  function standUp() {
    const s = P.seat; P.sit = null; P.seat = null; P.sa = 0;
    if (!s) return;
    if (s.swing) { // 그네: 빨리 흔들리면 그 속도로 뛰어내림
      const rig = play.seatMap.get(s.id)?.r, m = play.mountOf(s.id);
      if (rig && rig.kind === 'swing' && Math.abs(rig.w) > 1.2 && m) {
        const v = rig.L * rig.w; setM(m.x, m.z);
        return startFly({ vx: Math.sin(rig.ry) * Math.cos(rig.th) * v, vz: Math.cos(rig.ry) * Math.cos(rig.th) * v, vy: Math.sin(rig.th) * v + 1, h: m.h, soft: Math.abs(v) < 6 });
      }
    }
    for (const k of [0.8, 1.1, 0.5]) { const x = s.x + s.fx * k, z = s.z + s.fz * k; if (!park.blocked(x, z)) return setM(x, z); }
  }
  function getOffBike() {
    const b = play.bikes[P.bike]; P.bike = null; P.v = 0; P.steer = 0;
    if (!b) return;
    const px = -Math.sin(b.h), pz = Math.cos(b.h);
    for (const k of [0.75, -0.75, 1.1, -1.1]) { const x = b.x + px * k, z = b.z + pz * k; if (!park.blocked(x, z)) return setM(x, z); }
  }
  function jump() {
    if (!entered || P.fly || P.gp === 4) return;
    if (P.sit) return standUp();
    if (P.gp === 1 || P.gp === 2) { P.gp = 0; return; }
    if (P.bike != null) return;
    if (P.ah <= 0) { P.vy = 5.2; P.ah = 0.001; }
  }
  // 날아가기(그네에서 튕겨 나감·자전거 충돌): 빙글 돌며 포물선, 한 번 튀고 쓰러져 4.5초(soft 면 그냥 착지)
  function startFly({ vx, vz, vy, h, soft }) { P.sit = null; P.seat = null; P.sa = 0; P.bike = null; P.v = 0; P.gp = 3; P.fly = { vx, vz, vy, y: h || 0.5, b: 0, soft }; }
  function flyStep(dt) {
    const f = P.fly;
    f.vy -= 9.8 * dt; f.y += f.vy * dt; P.spin += dt * (f.soft ? 0 : 10);
    const a = mPos(), b = park.step(a.x, a.z, f.vx * dt, f.vz * dt);
    if (Math.hypot(b.x - a.x, b.z - a.z) < Math.hypot(f.vx, f.vz) * dt * 0.5) { f.vx *= -0.3; f.vz *= -0.3; }
    setM(b.x, b.z); P.ah = Math.max(0, f.y); P.moving = false;
    if (f.y <= 0) {
      if (!f.soft && !f.b && f.vy < -3) { f.b = 1; f.vy = -f.vy * 0.35; f.y = 0.01; f.vx *= 0.5; f.vz *= 0.5; }
      else { P.fly = null; P.ah = 0; P.spin = 0; if (f.soft) P.gp = 0; else { P.gp = 4; P.downT = 4.5; } }
    }
  }
  // 입력: 키보드 + 끌기(조이스틱). {dx, dz, k}
  function readInput() {
    let dx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), dz = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0), k = 1;
    if (drag) { const m = Math.hypot(drag.dx, drag.dy); if (m > 8) { dx = drag.dx / m; dz = drag.dy / m; k = Math.min(1, m / 60); } }
    return { dx, dz, k };
  }
  // 자전거: W 페달·S 브레이크·A/D 핸들(회전 = 속도·tan(핸들)/휠베이스, 빠를수록 덜 꺾임). 세게 박으면 앞으로 날아감
  function bikeStep(dt, inp) {
    const pedal = inp.dz < -0.3, brake = inp.dz > 0.3, st = Math.abs(inp.dx) > 0.2 ? Math.sign(inp.dx) * Math.min(1, Math.abs(inp.dx) * inp.k * 1.4) : 0;
    if (pedal) P.v += 4.2 * dt; if (brake) P.v = Math.max(0, P.v - 9 * dt); if (!pedal && !brake) P.v *= Math.exp(-0.45 * dt);
    P.v = Math.min(P.v, 10);
    P.steer += ((st * 0.6) / (1 + P.v * 0.12) - P.steer) * Math.min(1, dt * 6);
    P.ry += (P.v * Math.tan(P.steer) / 1.04) * dt;
    const a = mPos(), want = P.v * dt, b = park.step(a.x, a.z, Math.cos(P.ry) * want, Math.sin(P.ry) * want), got = Math.hypot(b.x - a.x, b.z - a.z);
    if (want > 0.002 && got < want * 0.5) {
      if (P.v > 5.5) { setM(b.x, b.z); const v = P.v; getOffBike(); return startFly({ vx: Math.cos(P.ry) * v * 0.55, vz: Math.sin(P.ry) * v * 0.55, vy: 4.5, h: 0.7 }); }
      P.v *= 0.2; // 부딪히면 튕김
    }
    setM(b.x, b.z); P.moving = P.v > 0.3;
  }

  function move(dt) {
    P.moving = false;
    if (P.fly) return flyStep(dt);
    if (P.gp === 4) { P.downT -= dt; if (P.downT <= 0) P.gp = 0; return; }
    const inp = readInput();
    if (P.bike != null) return bikeStep(dt, inp);
    if (P.sit && play.isSwingSeat(P.sit)) { P.sa = play.myAngle(P.sit); return; } // W/S 는 그네(frame 의 updateSwings)
    const m = Math.hypot(inp.dx, inp.dz);
    if (m > 0) {
      if (P.sit) standUp(); // 움직이면 일어남
      P.gp = 0;
      const dx = inp.dx / m, dz = inp.dz / m;
      const a = mPos(), b = park.step(a.x, a.z, (dx * SPEED * inp.k * dt) / S, (dz * SPEED * inp.k * dt) / S);
      setM(b.x, b.z); P.moving = true;
      P.ry = Math.atan2(dz, dx); P.walk += dt;
    }
    if (P.ah > 0) { P.vy -= 14 * dt; P.ah = Math.max(0, P.ah + P.vy * dt); if (P.ah === 0) P.vy = 0; } // 점프
  }

  // ── 버튼 ──
  const micBtn = $('mic'), fsBtn = $('fs'), chatEl = $('chat');
  async function toggleMic() {
    if (!net) return;
    const want = !net.micOn;
    micBtn.classList.add('busy');
    const ok = await net.setMic(want);
    micBtn.classList.remove('busy');
    if (want && !ok) chat?.note('마이크를 켜지 못했어요. 브라우저의 마이크 권한을 확인해 주세요.');
    paintMic();
    try { localStorage.setItem('lw.mic', net.micOn ? '1' : '0'); } catch {}
  }
  const paintMic = () => { const on = !!net?.micOn; micBtn.classList.toggle('on', on); micBtn.title = on ? 'Mic on (M)' : 'Mic off (M)'; };
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  micBtn.addEventListener('click', toggleMic);
  fsBtn.addEventListener('click', toggleFull);
  $('chatBtn').addEventListener('click', () => { if (entered) chat.toggle(); });
  $('sitBtn').addEventListener('click', () => toggleSit());
  $('jumpBtn').addEventListener('click', () => jump());
  document.addEventListener('fullscreenchange', () => fsBtn.classList.toggle('on', !!document.fullscreenElement));

  // ── 입장 카드 ──
  const lobby = $('lobby'), nameIn = $('lbName'), lbMic = $('lbMic'), lbGo = $('lbGo');
  let micPref = (() => { try { const v = localStorage.getItem('lw.mic'); return v == null ? !touch : v === '1'; } catch { return !touch; } })();
  const paintLbMic = () => { lbMic.classList.toggle('on', micPref); lbMic.textContent = micPref ? 'Mic on' : 'Mic off'; };
  paintLbMic();
  lbMic.addEventListener('click', () => { micPref = !micPref; paintLbMic(); });
  nameIn.value = me.guest ? (localStorage.getItem('lw.name') || '') : me.name || '';
  lobby.hidden = false; window.__lwReady = true;
  if (!touch) setTimeout(() => nameIn.focus(), 50);
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } });
  lbGo.addEventListener('click', enter);

  function enter() {
    if (entered) return;
    const nm = nameIn.value.trim().slice(0, 16);
    if (!nm && me.guest) { lobby.querySelector('.card').classList.remove('shake'); void lobby.offsetWidth; lobby.querySelector('.card').classList.add('shake'); nameIn.focus(); return; }
    if (nm) { me.name = nm; try { localStorage.setItem('lw.name', nm); } catch {} }
    entered = true; lobby.hidden = true; nameIn.blur();
    net = createNet({ store, getState: () => P });
    chat = createChat({
      root: $('chat'), store,
      onNew: (m) => { if (m.uid) bubbles.set(m.uid, { text: m.text, until: performance.now() + BUBBLE_MS }); },
      onOpen: () => keys.clear(),
    });
    if (micPref) toggleMic(); // 클릭(사용자 동작) 안에서 AudioContext 를 연다
    else net.ctx();
    paintMic();
    // 방문 기록(관리자 화면 admin.eunupark.com/world 의 Light World)
    store.visitStart(me.name);
    setInterval(() => store.visitTouch(), 60000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) store.visitTouch(); });
    window.__lw = { P, get net() { return net; }, others, bubbles, park, play, D, toggleSit, jump };
  }

  // ── 루프 ──
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (entered) move(dt);
    ZOOM = zoomOf(); VW = W / ZOOM; VH = H / ZOOM;
    camClamp();
    const tnow = Date.now();
    remoteFrame(tnow, dt);
    // 그네(앉은 사람 중 uid 작은 쪽이 돌림)·자전거
    {
      const sitters = new Map(); if (entered) sitters.set(me.uid, { sit: P.sit, sa: P.sa });
      for (const [uid, o] of others) if (o.sit) sitters.set(uid, { sit: o.sit, sa: o.sa });
      const inp = entered && !P.fly ? readInput() : { dz: 0 };
      const launch = play.updateSwings(dt, me.uid, sitters, -inp.dz);
      if (P.sit && play.isSwingSeat(P.sit)) P.sa = play.myAngle(P.sit);
      if (launch && P.sit && play.isSwingSeat(P.sit)) { const m = play.mountOf(P.sit); setM(m.x, m.z); startFly(launch); }
      const riders = new Map();
      for (const [uid, o] of others) if (o.bk != null) { const m = park.toM(o.x, o.z); riders.set(o.bk, { x: m.x, z: m.z, h: o.ry, steer: o.sr, uid }); }
      const mm = park.toM(P.x, P.z);
      play.updateBikes(dt, riders, P.bike != null ? { id: P.bike, x: mm.x, z: mm.z, h: P.ry, steer: P.steer, uid: me.uid } : null);
    }
    if (net) net.mixAudio(P.x, P.z);
    const lvl = net ? net.level : 0;
    P.talk += (lvl - P.talk) * (lvl > P.talk ? 0.35 : 0.12);
    g.setTransform(dpr * ZOOM, 0, 0, dpr * ZOOM, 0, 0);
    const ox = cam.x - VW / 2, oz = cam.z - VH / 2;
    park.draw(g, ox, oz, VW, VH, ZOOM, dpr);
    // 내가 채팅창 뒤에 있으면 창을 흐리게(맵 왼쪽 위 구석)
    if (entered && !chat.open) { const sx = (P.x - ox) * ZOOM, sz = (P.z * K - oz) * ZOOM, r = chatEl.getBoundingClientRect(); chatEl.classList.toggle('under', sx > r.left - 30 && sx < r.right + 30 && sz - 110 * ZOOM < r.bottom && sz > r.top); }
    // 사람과 세운 그림(나무·가스등·벤치…)을 앞뒤(z) 순서로: 아래(z 큰) 것이 앞에
    const list = [];
    const pnow = performance.now();
    const people = [];
    for (const [uid, o] of others) people.push({ uid, o });
    if (entered) people.push({ uid: me.uid, o: Object.assign(P, { name: me.name }) });
    for (const p of people) {
      const o = p.o;
      if (o.x < ox - 200 || o.x > ox + VW + 200 || o.z * K < oz - 100 || o.z * K > oz + VH + 250) continue;
      let X = o.x, Z = o.z, key = o.z + 0.01;
      o.seatH = 0; o.ride = null;
      const bk = o === P ? P.bike : o.bk;
      if (o.sit && play.isSwingSeat(o.sit)) { // 그네: 지금 흔들리는 자리
        const m = play.mountOf(o.sit), q = park.toPx(m.x, m.z); X = q.x; Z = q.z; o.seatH = m.h * HK * S; o.ry = Math.atan2(m.fz, m.fx); key = Z + 1;
      } else if (o.sit && park.seatMap.get(o.sit)) { // 벤치·의자: 자리 앞쪽 값으로(등받이가 남쪽이면 등받이 뒤에, 북쪽이면 앞에)
        const st = park.seatMap.get(o.sit); o.seatH = st.h; key = o.z + st.fz * 0.3 * S + 0.01;
      } else if (bk != null && play.bikes[bk]) { o.ride = play.bikes[bk]; o.crank = o.ride.crank; o.seatH = BIKE_SEAT * HK * S; }
      list.push({ z: key, p, X, Z });
    }
    for (const it of play.items(ox, oz, VW, VH)) list.push({ z: it.zp, dyn: it });
    const spr = park.sprites(ox, oz, VW, VH);
    const myHead = entered ? { x: P.x, y: P.z * K - 40 } : null;
    for (const it of spr) list.push({ z: it.zp, it });
    list.sort((a, b) => a.z - b.z);
    const drawn = [];
    for (const e of list) {
      if (e.dyn) { e.dyn.draw(g); continue; }
      if (e.it) { park.drawSprite(g, e.it, ox, oz, myHead && e.it.zp > P.z && park.covers(e.it, myHead.x, myHead.y) ? 0.35 : 1); continue; }
      const { uid, o } = e.p;
      const b = bubbles.get(uid);
      o.bubble = b && b.until > pnow ? b.text : null;
      if (o.ride) play.drawRidden(g, ox, oz, o.ride.id);
      drawChar(e.X - ox, e.Z * K - oz, o);
      drawn.push(o);
    }
    for (const o of drawn) drawLabel(o);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
