// 농구(공원 농구장). 공은 호스트가 물리로 움직이고(중력·바운드·백보드·림·펜스) 0.12초마다 모두에게 보낸다:
//  · 공을 가진 사람: Q 왼손 드리블, E 오른손 드리블(마음대로 섞어서, 손을 바꾸면 순간 가속)
//  · 누르고 있다가 놓기 = 슛: 게이지 초록 칸에서 놓으면 오차 없이 보는 방향(골대로 꺾지 않음)으로 날아간다.
//    힘은 보는 방향으로 골대까지의 거리에 맞춘다 → 골대를 보고 초록이면 들어간다. 초록에서 멀수록 힘·방향 오차
//  · 짧게 클릭 = 던지기: 카메라가 보는 쪽으로(하늘을 보면 높이, 바닥을 보면 바로 바운드)
//  · 수비: 상대가 (상대 기준) 왼손 드리블이면 Q, 오른손이면 E 로 스틸. 틀린 키는 헛손질(0.9초 못 함). Space 점프 블록
//  · 크로스오버(Q/E 로 손 바꾸기)는 공을 몸 앞 바닥에 한 번 튕겨 반대 손으로 옮긴다
//  · 덩크: 공을 들고 골대 가까이에서 Space 두 번(점프 중에 한 번 더) → 림까지 날아올라 꽂는다. 붙은 수비가 점프 중이면 막힌다
//  · 점프샷: 공중에서 슛을 누르고 있거나 쏘면 잠깐 떠 있다가(중력이 약해짐) 천천히 내려온다
//  · 혼자 연습할 때는 코트 전체를 다니며 양쪽 골대 어디에나 쏠 수 있다
//  · 굴러다니는 공은 누구나 줍는다. 1v1 은 Games 농구(halfCourt) 규칙: 북쪽 하프코트, 11점 먼저, 아크 안 2점 / 밖 3점,
//    득점하면 상대가 탑에서 체크볼, 공격권이 바뀌면(스틸·수비 리바운드·블록) 0.9초 멈추고 탑에서 다시, 24초 샷클락(넘기면 공격권 교체),
//    경기 시간 3:00(끝났을 때 앞서면 승리, 같으면 다음 득점이 이김)
//  · 혼자 발판에 서면 연습. 다른 사람이 반대 발판에 서면 바로 1v1
import * as THREE from 'three';
import { COURT } from '../court.js';
import { mk } from '../gfx.js';
import { createArena, esc } from './arena.js';

const WIN = 11, G9 = 9.8, BALL_R = 0.26, SHOT_MS = 24000, GAME_MS = 180000, DEAD_S = 0.9;
const HOOP = new THREE.Vector3(COURT.hoopN.x, COURT.rimY, COURT.hoopN.z);
// 두 골대. s: 코트가 골대에서 어느 쪽(+z 면 1)에 있는지 — 북쪽 골대는 백보드가 북쪽 뒤에 있다
const HOOPS = [{ x: COURT.hoopN.x, y: COURT.rimY, z: COURT.hoopN.z, s: 1 }, { x: COURT.hoopS.x, y: COURT.rimY, z: COURT.hoopS.z, s: -1 }];
const hoopNear = (x, z) => (Math.hypot(x - HOOPS[0].x, z - HOOPS[0].z) <= Math.hypot(x - HOOPS[1].x, z - HOOPS[1].z) ? HOOPS[0] : HOOPS[1]);
const DUNK_R = 1.8, LAYUP_R = 3.2, HANG_S = 0.5;
const GREEN = 0.62, PERFECT = 0.045, GREAT = 0.11, FILL_S = 0.85, TAP_S = 0.18, THROW_V = 9;
const RED = '#cc0000', BLUE = '#0b5394';
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const rnd = (a, b) => a + Math.random() * (b - a);
const r3 = (v) => Math.round(v * 1000) / 1000;
// 게이지 타이밍 → 오차(초록 칸이면 0)
function timing(g) {
  const d = Math.abs(g - GREEN);
  if (d <= PERFECT) return { n: 'Perfect', e: 0 };
  if (d <= GREAT) return { n: 'Great', e: 0 };
  return g < GREEN ? { n: 'Early', e: Math.min(1, (d - GREAT) * 3.2) * -1 } : { n: 'Late', e: Math.min(1, (d - GREAT) * 3.2) };
}

export function createBasketball(ctx) {
  const { scene, net, me, P, posOf, avatarOf, ui } = ctx;
  const ballTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#e69138'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#3a2412'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(0, 32); x.lineTo(128, 32); x.moveTo(32, 0); x.lineTo(32, 64); x.moveTo(96, 0); x.lineTo(96, 64); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ball = mk(new THREE.SphereGeometry(BALL_R, 20, 14), '#ffffff', { flat: false });
  ball.material = ball.material.clone(); ball.material.map = ballTex; ball.material.roughness = 0.6; ball.castShadow = true;
  ball.visible = false; scene.add(ball);
  const B = { p: new THREE.Vector3(), v: new THREE.Vector3(), made: false };
  const L = { charging: false, chargeT: 0, followT: 0, hand: -1, burstT: 0, crossCd: 0, stealCd: 0, throwT: 0, airJump: false, dunk: null, hangT: 0, airChg: 0 };
  const CR = new Map(); // 공 가진 사람별 크로스오버 진행(손, 진행 0..1, 시작 위치, 드리블 위상 보정)
  const H = { noPick: {}, phaseAt: 0, after: null };
  const now = () => performance.now() / 1000;
  let A = null;
  const G_ = () => A && A.G;
  const iHold = () => { const G = G_(); return !!(A && A.mine && G.ball.s === 'held' && G.ball.h === me.uid); };
  const handOf = (uid) => (uid === me.uid ? L.hand : (net.remote.get(uid)?.hand ?? -1));
  const cam = () => ({ yaw: window.__world?.camYaw ?? P.ry, pitch: window.__world?.camPitch ?? 0 });

  function contestOf(G, shooter) {
    if (G.solo) return { d: 99, jump: 0 };
    const o = shooter === G.red ? G.blue : G.red, sp = posOf(shooter), op = posOf(o);
    if (!sp || !op) return { d: 99, jump: 0 };
    return { d: d2(sp.x, sp.z, op.x, op.z), jump: op.y || 0 };
  }
  function release_(G, uid, p0, v0, pts, shot) {
    B.p.copy(p0); B.v.copy(v0); B.made = false;
    G.ball = { s: 'loose', by: uid, pts, shot: !!shot }; H.noPick[uid] = now() + 0.35;
    if (shot && !G.solo) G.sc = Date.now() + SHOT_MS; // 슛을 쏘면 샷클락을 다시
  }
  // 슛: 보는 방향(yaw)으로 골대까지의 거리만큼, 초록이면 오차 0
  function hostShoot(G, uid, m) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const pos = posOf(uid), x = +m.x, z = +m.z, yaw = +m.yaw || 0;
    const hand = new THREE.Vector3(x + Math.sin(yaw) * 0.25, (pos?.y || 0) + 2.25, z + Math.cos(yaw) * 0.25);
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const hp = hoopNear(x, z);
    const along = (hp.x - hand.x) * dx + (hp.z - hand.z) * dz, D = Math.max(1.2, along > 0 ? along : 5);
    const tm = timing(+m.g || 0), c = contestOf(G, uid), three = d2(x, z, hp.x, hp.z) > COURT.arc;
    if (G.solo) G.tries = (G.tries || 0) + 1;
    if (c.d < 1.5 && c.jump > 0.3 && Math.random() < 0.5) { // 점프한 수비 앞에서는 막힐 수 있다
      release_(G, uid, hand, new THREE.Vector3(-dx * rnd(2.5, 4), rnd(1, 2.5), -dz * rnd(2.5, 4)), 0, false);
      A.msg('Blocked!'); A.push(); return;
    }
    // 오차: 타이밍(초록 밖) + 붙은 수비
    let e = tm.e; const crowd = c.d < 1.0 ? 0.35 : c.d < 1.6 ? 0.15 : 0;
    const pw = 1 + e * 0.16 + (crowd ? rnd(-crowd, crowd) * 0.12 : 0), side = (Math.abs(e) * 0.09 + crowd * 0.1) * (Math.random() < 0.5 ? -1 : 1);
    const ty = hp.y + 0.02, T = 0.75 + D * 0.07;
    const target = new THREE.Vector3(hand.x + dx * D, ty, hand.z + dz * D);
    const v0 = target.sub(hand).addScaledVector(new THREE.Vector3(0, -G9, 0), -0.5 * T * T).divideScalar(T);
    v0.x *= pw; v0.z *= pw; v0.y *= 1 + (pw - 1) * 0.5;
    v0.applyAxisAngle(new THREE.Vector3(0, 1, 0), side);
    release_(G, uid, hand, v0, three ? 3 : 2, true);
    A.msg(tm.n); A.push();
  }
  // 레이업: 골대 가까이에서 점프 중 클릭. 림 바로 위로 부드럽게 올려 놓는다(오차가 작다)
  function hostLayup(G, uid, m) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const pos = posOf(uid), x = +m.x, z = +m.z, hp = hoopNear(x, z);
    if (d2(x, z, hp.x, hp.z) > LAYUP_R + 0.6) return hostShoot(G, uid, { ...m, g: GREEN });
    const dx = hp.x - x, dz = hp.z - z, dd = Math.hypot(dx, dz) || 1;
    const hand = new THREE.Vector3(x + (dx / dd) * 0.3, (pos?.y || 0) + 2.3, z + (dz / dd) * 0.3);
    if (G.solo) G.tries = (G.tries || 0) + 1;
    const c = contestOf(G, uid);
    if (c.d < 1.4 && c.jump > 0.3 && Math.random() < 0.5) {
      release_(G, uid, hand, new THREE.Vector3(-(dx / dd) * rnd(2.5, 4), rnd(1, 2.5), -(dz / dd) * rnd(2.5, 4)), 0, false);
      A.msg('Blocked!'); A.push(); return;
    }
    const crowd = c.d < 1.0 ? 0.12 : 0, T = 0.88 + dd * 0.03; // 높게 띄워 위에서 떨어지게(낮게 들어가면 림 앞에 걸린다)
    const target = new THREE.Vector3(hp.x + rnd(-1, 1) * (0.03 + crowd * 0.3), hp.y + 0.03, hp.z + rnd(-1, 1) * (0.03 + crowd * 0.3));
    const v0 = target.sub(hand).addScaledVector(new THREE.Vector3(0, -G9, 0), -0.5 * T * T).divideScalar(T);
    release_(G, uid, hand, v0, 2, true);
    G.ball.lay = 1; A.push();
  }
  // 던지기: 카메라가 보는 쪽으로
  function hostThrow(G, uid, m) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const pos = posOf(uid), x = +m.x, z = +m.z, yaw = +m.yaw || 0, pt = Math.max(-1.2, Math.min(1.3, +m.pitch || 0));
    const hand = new THREE.Vector3(x + Math.sin(yaw) * 0.35, (pos?.y || 0) + 1.5, z + Math.cos(yaw) * 0.35);
    const v = new THREE.Vector3(Math.sin(yaw) * Math.cos(pt), Math.sin(pt), Math.cos(yaw) * Math.cos(pt)).multiplyScalar(THROW_V);
    const hp = hoopNear(x, z);
    release_(G, uid, hand, v, d2(x, z, hp.x, hp.z) > COURT.arc ? 3 : 2, false);
    A.push();
  }
  // 덩크: 골대 바로 앞까지 날아왔으면 림 위에서 아래로 꽂는다. 붙어서 점프한 수비가 있으면 막힌다
  function hostDunk(G, uid) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const p = posOf(uid); if (!p) return;
    const hp = hoopNear(p.x, p.z); if (d2(p.x, p.z, hp.x, hp.z) > 2.3) return;
    if (G.solo) G.tries = (G.tries || 0) + 1;
    else {
      const o = uid === G.red ? G.blue : G.red, op = posOf(o);
      if (op && d2(op.x, op.z, p.x, p.z) < 1.5 && (op.y || 0) > 0.3) {
        release_(G, o, new THREE.Vector3(hp.x, hp.y + 0.1, hp.z + hp.s * 0.7), new THREE.Vector3(rnd(-2.5, 2.5), 2, hp.s * rnd(3.5, 5)), 0, false);
        H.noPick[uid] = now() + 0.6; A.msg('Blocked!'); A.push(); return;
      }
    }
    release_(G, uid, new THREE.Vector3(hp.x, hp.y + 0.45, hp.z), new THREE.Vector3(0, -3.2, 0), 2, true);
    G.ball.dunk = 1; H.noPick[uid] = now() + 0.9; A.push();
  }
  // 스틸: 공 가진 사람이 지금 쓰는 손과 같은 쪽 키여야 한다(이미 보낸 쪽에서 확인, 호스트가 다시 확인)
  function hostSteal(G, uid, m) {
    if (G.solo || G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h === uid) return;
    const hd = G.ball.h, a = posOf(uid), h = posOf(hd); if (!a || !h) return;
    const dd = d2(a.x, a.z, h.x, h.z); if (dd > 1.6) return;
    if ((m.side | 0) !== handOf(hd)) return;
    if (m.auto && Math.random() > 0.5) return;
    const ry = net.remote.get(hd)?.ry ?? (hd === me.uid ? P.ry : 0);
    if (((a.x - h.x) * Math.sin(ry) + (a.z - h.z) * Math.cos(ry)) / (dd || 1) < -0.2) return; // 등 뒤에서는 안 된다
    const dir = new THREE.Vector3(a.x - h.x, 0, a.z - h.z).normalize();
    release_(G, uid, new THREE.Vector3(h.x + dir.x * 0.4, 0.7, h.z + dir.z * 0.4), new THREE.Vector3(dir.x * 2, 2, dir.z * 2), 0, false);
    H.noPick[uid] = 0; H.noPick[hd] = now() + 0.45;
    A.msg('Stolen!'); A.push();
  }

  // ── 공 물리: 정확한 포물선 적분 + 바닥·펜스·백보드·림 ──
  const F = COURT.fence, RIM = COURT.rimR, BBZ = COURT.bbZ, tv = new THREE.Vector3();
  function ballPhysics(dt) {
    const steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const y0 = B.p.y;
      B.p.x += B.v.x * h; B.p.z += B.v.z * h; B.p.y += B.v.y * h - 0.5 * G9 * h * h; B.v.y -= G9 * h;
      if (B.p.y < BALL_R) { B.p.y = BALL_R; if (B.v.y < 0) B.v.y = -B.v.y * 0.72; B.v.x *= 0.9; B.v.z *= 0.9; if (B.v.y < 0.45) B.v.y = 0; }
      if (B.p.y <= BALL_R + 0.001) { const k = Math.max(0, 1 - h * 1.6); B.v.x *= k; B.v.z *= k; } // 굴러가며 멈춘다
      if (B.p.x < F.x0 + 0.2) { B.p.x = F.x0 + 0.2; B.v.x = Math.abs(B.v.x) * 0.5; }
      if (B.p.x > F.x1 - 0.2) { B.p.x = F.x1 - 0.2; B.v.x = -Math.abs(B.v.x) * 0.5; }
      if (B.p.z < F.z0 + 0.2) { B.p.z = F.z0 + 0.2; B.v.z = Math.abs(B.v.z) * 0.5; }
      if (B.p.z > F.z1 - 0.2) { B.p.z = F.z1 - 0.2; B.v.z = -Math.abs(B.v.z) * 0.5; }
      for (const hp of HOOPS) {
        // 백보드(가로 1.8, 세로 1.1): 골대 쪽 좌표(lz = 코트 방향 +)로 바꿔서 같은 식
        let lz = (B.p.z - hp.z) * hp.s, lvz = B.v.z * hp.s;
        if (Math.abs(B.p.x - hp.x) < 0.9 + BALL_R * 0.5 && B.p.y > hp.y - 0.1 - BALL_R * 0.5 && B.p.y < hp.y + 1.1 + BALL_R * 0.5) {
          if (lvz < 0 && lz < BBZ + BALL_R && lz > BBZ - 0.15) { lz = BBZ + BALL_R; lvz = -lvz * 0.6; }
          else if (lvz > 0 && lz > BBZ - 0.06 - BALL_R && lz < BBZ) { lz = BBZ - 0.06 - BALL_R; lvz = -lvz * 0.6; }
          B.p.z = hp.z + lz * hp.s; B.v.z = lvz * hp.s;
        }
        // 림(원 둘레의 가장 가까운 점과 부딪힘)
        const rx = B.p.x - hp.x, rz = B.p.z - hp.z, rh = Math.max(Math.hypot(rx, rz), 1e-6), ex = rh < 1e-3 ? 1 : rx / rh, ez = rh < 1e-3 ? 0 : rz / rh; // 정가운데면 아무 방향(림과는 멀다)
        tv.set(hp.x + ex * RIM, hp.y, hp.z + ez * RIM);
        const nx = B.p.x - tv.x, ny = B.p.y - tv.y, nz = B.p.z - tv.z, nd = Math.hypot(nx, ny, nz), rr = BALL_R + 0.025;
        if (nd < rr) {
          const ux = nx / nd, uy = ny / nd, uz = nz / nd, vn = B.v.x * ux + B.v.y * uy + B.v.z * uz;
          B.p.x = tv.x + ux * rr; B.p.y = tv.y + uy * rr; B.p.z = tv.z + uz * rr;
          if (vn < 0) { B.v.x -= 1.6 * vn * ux; B.v.y -= 1.6 * vn * uy; B.v.z -= 1.6 * vn * uz; B.v.multiplyScalar(0.8); }
        }
        // 들어감: 림 높이를 위에서 아래로 지나며 안쪽
        if (y0 > hp.y && B.p.y <= hp.y && B.v.y < 0 && Math.hypot(B.p.x - hp.x, B.p.z - hp.z) < RIM - BALL_R * 0.35) { B.made = true; B.v.x *= 0.3; B.v.z *= 0.3; B.v.y = Math.min(B.v.y, -1.2); }
      }
    }
  }
  const tmpV = new THREE.Vector3();
  function placeBall(dt, G) {
    ball.visible = true;
    const b = G.ball;
    if (b.s === 'held') {
      const av = avatarOf(b.h); if (!av) return;
      const mine = b.h === me.uid;
      const pose = mine ? myPose() : net.remote.get(b.h)?.pose;
      const hand = handOf(b.h);
      let c = CR.get(b.h);
      if (!c) { c = { hand, t: 1, x0: 0, y0: 0, off: 0, x: hand * 0.55, y: 0.6 }; CR.set(b.h, c); }
      if (hand !== c.hand) { c.hand = hand; c.t = 0; c.x0 = c.x; c.y0 = c.y; } // 손이 바뀌면: 바닥에 한 번 튕겨 반대 손으로
      if (pose === 'shoot') { tmpV.set(0, 2.25, 0.4); av.cross = -1; c.t = 1; }
      else if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / 0.34); const u = c.t, sm = u * u * (3 - 2 * u);
        c.x = c.x0 + (hand * 0.55 - c.x0) * sm;
        c.y = u < 0.42 ? c.y0 + (BALL_R - c.y0) * (u / 0.42) ** 2 : BALL_R + 0.5 * (1 - (1 - (u - 0.42) / 0.58) ** 2);
        av.cross = (c.y - BALL_R) / 0.5;
        if (c.t >= 1) { c.off = Math.round(av.drib) - av.drib; av.cross = -1; } // 다음 드리블은 손 높이(맨 위)에서 이어진다
        tmpV.set(c.x, c.y, 0.42);
      } else {
        av.cross = -1; av.dribOff = c.off;
        const bb = Math.abs(Math.cos(Math.PI * (av.drib + c.off)));
        c.x = hand * 0.55; c.y = BALL_R + bb * 0.5; tmpV.set(c.x, c.y, 0.42);
      }
      av.g.updateMatrixWorld(); B.p.copy(av.g.localToWorld(tmpV)); B.v.set(0, 0, 0);
    } else { ballPhysics(dt); ball.rotation.x += B.v.z * dt * 4; ball.rotation.z -= B.v.x * dt * 4; for (const [u] of CR) { const av = avatarOf(u); if (av) av.cross = -1; } CR.clear(); }
    ball.position.copy(B.p);
  }
  function myPose() {
    const G = G_(); if (!A || !A.mine || G.phase === 'over') return null;
    if ((L.charging && L.chargeT >= TAP_S) || L.followT > 0 || L.dunk) return 'shoot';
    if (iHold()) return 'dribble';
    return null;
  }
  // 상대(공 가진 사람)
  const holder = () => { const G = G_(); return G && G.ball.s === 'held' && G.ball.h !== me.uid ? G.ball.h : null; };

  const game = {
    init(G) {
      const first = Math.random() < 0.5 ? G.red : G.blue;
      Object.assign(G, { poss: first, ball: { s: 'held', h: first }, end: Date.now() + GAME_MS + 1000, sc: Date.now() + SHOT_MS + 1000, sd: false });
      G.msg = { id: Date.now(), t: `${G.names[first]}'s ball` }; H.phaseAt = now();
    },
    initSolo(G) {
      const u = G.red || G.blue;
      Object.assign(G, { poss: u, ball: { s: 'held', h: u }, made: 0, tries: 0 });
      G.msg = { id: Date.now(), t: 'Practice' };
    },
    spot(G, uid) {
      if (G.solo) return COURT.practice;
      return G.poss === uid ? COURT.check.off : COURT.check.def;
    },
    wire(G) { return { ...G, ball: { ...G.ball, p: B.p.toArray().map(r3), v: B.v.toArray().map(r3) } }; },
    state(G, prev) {
      const b = G.ball;
      if ((b.s === 'loose' || b.s === 'dead') && b.p && !A.host) {
        const np = tmpV.fromArray(b.p);
        if (np.distanceTo(B.p) > 0.6 || !prev || prev.ball.s === 'held') B.p.copy(np); else B.p.lerp(np, 0.5);
        B.v.fromArray(b.v);
      }
      if (!prev || prev.check !== G.check) { L.charging = false; ui.gauge.hidden = true; }
    },
    input(uid, m, G) {
      if (m.a === 'shoot') hostShoot(G, uid, m);
      else if (m.a === 'throw') hostThrow(G, uid, m);
      else if (m.a === 'steal') hostSteal(G, uid, m);
      else if (m.a === 'dunk') hostDunk(G, uid);
      else if (m.a === 'layup') hostLayup(G, uid, m);
    },
    hostStep(dt, G) {
      if (G.phase === 'check' && now() - H.phaseAt > 1.0) { G.phase = 'play'; if (!G.solo) G.sc = Date.now() + SHOT_MS; A.push(); }
      const b = G.ball;
      // 공격권을 넘긴다: 0.9초 멈췄다가 새 공격이 탑에서 체크볼
      const turnover = (to, why) => { G.ball = { s: 'dead' }; H.after = { at: now() + DEAD_S, poss: to }; A.msg(why); A.push(); };
      if (!G.solo && G.phase === 'play') {
        const t = Date.now();
        if (!G.sd && t > G.end && b.s !== 'loose') { // 경기 시간 끝: 앞서면 승리, 같으면 서든데스
          const a = G.score[G.red], c = G.score[G.blue];
          if (a !== c) { const w = a > c ? G.red : G.blue; A.over(w, `${G.names[w]} wins ${a} : ${c}`); return; }
          G.sd = true; A.msg('Sudden death — next basket wins'); A.push();
        }
        if (b.s === 'held' && t > G.sc) { turnover(G.poss === G.red ? G.blue : G.red, 'Shot clock violation'); return; }
      }
      if (b.s === 'loose') {
        if (B.made) { // 들어갔다
          B.made = false;
          const by = b.by, pts = b.pts || 2;
          G.ball = { s: 'dead' };
          const word = b.dunk ? 'Dunk!' : b.lay ? 'Layup!' : pts === 3 ? 'Three!' : 'Bucket!';
          if (G.solo) { G.made = (G.made || 0) + 1; A.msg(word); H.after = { at: now() + 0.9, poss: G.poss }; A.push(); return; }
          if (!by || !G.score || G.score[by] === undefined) { H.after = { at: now() + 0.9, poss: G.poss }; A.push(); return; }
          const other = by === G.red ? G.blue : G.red;
          G.score[by] += pts; A.msg(`${word}  ${G.names[by]} ${G.score[by]}`);
          if (G.score[by] >= WIN || G.sd) { A.over(by, `${G.names[by]} wins ${G.score[G.red]} : ${G.score[G.blue]}`); return; }
          H.after = { at: now() + 0.9, poss: other }; A.push(); return;
        }
        for (const uid of [G.red, G.blue]) {
          if (!uid) continue;
          const p = posOf(uid); if (!p || (H.noPick[uid] || 0) > now()) continue;
          if (d2(p.x, p.z, B.p.x, B.p.z) < (G.solo ? 1.0 : 0.85) + BALL_R && B.p.y < 1.9 + (p.y || 0)) {
            if (!G.solo && uid !== G.poss) { turnover(uid, `${G.names[uid]}'s ball — back to the top`); break; } // 스틸·수비 리바운드·블록
            G.ball = { s: 'held', h: uid }; A.push(); break;
          }
        }
        // 연습: 공이 멀리 굴러가 멈추면 손으로 돌아온다
        if (G.solo && B.v.lengthSq() < 0.01 && B.p.y < 0.3) { H.idle = (H.idle || 0) + dt; if (H.idle > 1.5) { H.idle = 0; G.ball = { s: 'held', h: G.poss }; A.push(); } } else H.idle = 0;
      } else if (b.s === 'dead' && H.after && now() >= H.after.at) {
        G.poss = H.after.poss; H.after = null;
        if (!G.solo) { G.phase = 'check'; G.check++; H.phaseAt = now(); }
        G.ball = { s: 'held', h: G.poss }; A.push();
      }
    },
    frame(dt, G) {
      L.stealCd = Math.max(0, L.stealCd - dt); L.crossCd = Math.max(0, L.crossCd - dt);
      L.burstT = Math.max(0, L.burstT - dt); L.followT = Math.max(0, L.followT - dt); L.hangT = Math.max(0, L.hangT - dt);
      if (L.charging && P.y > 0.05) L.airChg += dt; else if (P.y <= 0.001) L.airChg = 0;
      if (P.y <= 0.001 && P.vy <= 0) L.airJump = false;
      if (L.dunk) { // 골대 바로 앞으로 날아간다(0.42초), 꼭대기 즈음 꽂기를 보낸다
        const D = L.dunk; D.t += dt;
        const u = Math.min(1, D.t / 0.42), sm = u * u * (3 - 2 * u), tx = D.hp.x, tz = D.hp.z + D.hp.s * 0.75;
        P.x = D.x0 + (tx - D.x0) * sm; P.z = D.z0 + (tz - D.z0) * sm;
        if (!D.sent && D.t >= 0.38) { D.sent = true; A.send({ a: 'dunk' }); }
        if ((D.t > 0.45 && P.y <= 0.001) || D.t > 2) L.dunk = null;
      }
      if (L.lay) { // 레이업: 0.3초 동안 골대 쪽으로 0.6m(골대 1m 앞에서 멈춤)
        const Y = L.lay; Y.t += dt;
        const u = Math.min(1, Y.t / 0.3), dx = Y.hp.x - Y.x0, dz = Y.hp.z - Y.z0, dd = Math.hypot(dx, dz) || 1, go = Math.max(0, Math.min(0.6, dd - 1));
        P.x = Y.x0 + (dx / dd) * go * u; P.z = Y.z0 + (dz / dd) * go * u;
        if (u >= 1) L.lay = null;
      }
      if (L.charging) {
        if (!iHold()) cancel();
        else {
          L.chargeT += dt;
          if (L.chargeT >= TAP_S) { ui.gauge.hidden = false; ui.fill.style.width = Math.min(100, ((L.chargeT - TAP_S) / FILL_S) * 100) + '%'; }
          if (L.chargeT - TAP_S > FILL_S * 1.15) release();
        }
      }
      placeBall(dt, G);
    },
    dress(G, on) {
      if (!on) { avatarOf(G.red)?.setJersey(null); avatarOf(G.blue)?.setJersey(null); return; }
      if (G.red) avatarOf(G.red)?.setJersey(RED, G.names[G.red]);
      if (G.blue) avatarOf(G.blue)?.setJersey(BLUE, G.names[G.blue]);
    },
    ended() { L.charging = false; L.dunk = null; L.lay = null; L.hangT = 0; ui.gauge.hidden = true; ball.visible = false; for (const [u] of CR) { const av = avatarOf(u); if (av) av.cross = -1; } CR.clear(); },
    // 연습은 코트 전체(양쪽 골대), 1v1 은 북쪽 반 코트
    area(G) { return G.solo ? { x0: COURT.fence.x0 + 0.6, x1: COURT.fence.x1 - 0.6, z0: COURT.fence.z0 + 0.6, z1: COURT.fence.z1 - 0.6 } : { ...COURT.half }; },
    score(G) {
      if (G.solo) {
        const u = G.red || G.blue;
        return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.made || 0}</b><span class="bb-sep">/</span><b>${G.tries || 0}</b><small>Practice · waiting for a player</small>`;
      }
      const dot = (u) => (G.poss === u && G.phase !== 'over' ? '<i class="bb-dot"></i>' : '');
      const t = Date.now(), gl = Math.max(0, (G.end || t) - t), sc = Math.max(0, (G.sc || t) - t), mm = Math.floor(gl / 60000), ss = Math.floor(gl / 1000) % 60;
      const clock = G.phase === 'over' ? 'FINAL' : G.sd ? 'OT' : `${mm}:${String(ss).padStart(2, '0')}`;
      return `<span class="bb-team" style="--c:${RED}">${dot(G.red)}${esc(G.names[G.red])}</span><b>${G.score[G.red]}</b><span class="bb-sep">${clock}</span><b>${G.score[G.blue]}</b><span class="bb-team" style="--c:${BLUE}">${esc(G.names[G.blue])}${dot(G.blue)}</span>`
        + `<small>${G.phase === 'over' ? 'Final' : G.sd ? 'Sudden death' : 'First to ' + WIN}${G.phase !== 'over' && !G.sd ? '' : ''}<i class="bb-sc${sc < 5000 && G.ball.s === 'held' ? ' low' : ''}">${G.phase === 'over' ? '' : Math.ceil(sc / 1000)}</i></small>`;
    },
    hint() { return iHold() ? 'Hold Shoot · tap Throw     Jump+Click near the hoop  Layup     Space×2 under the hoop  Dunk     Q / E  Crossover' : A.G.solo ? 'Grab the ball' : holder() ? 'Q / E  Steal (their dribble hand)     Space  Block' : 'Grab the ball'; },
    pose() { return myPose(); },
    hand() { return L.hand; },
    speed() { if (L.charging && L.chargeT >= TAP_S) return 0.3; if (iHold()) return L.burstT > 0 ? 1.35 : 0.88; return 0.98; },
  };

  function press() {
    const G = G_(); if (!A || !A.mine) return false;
    if (G.phase !== 'play') return true;
    if (!iHold()) return true;
    // 골대 가까이에서 점프 중 = 레이업(게이지 없이 바로, 골대 쪽으로 살짝 다가가며 한 손으로 올린다)
    const hp = hoopNear(P.x, P.z);
    if (P.y > 0.05 && !L.dunk && d2(P.x, P.z, hp.x, hp.z) < LAYUP_R) {
      const c = cam(); L.lay = { t: 0, x0: P.x, z0: P.z, hp }; L.followT = 0.5; L.hangT = 0.3; P.vy = Math.max(P.vy, 1.2);
      A.send({ a: 'layup', x: P.x, z: P.z, yaw: r3(c.yaw) });
      return true;
    }
    L.charging = true; L.chargeT = 0; ui.fill.style.width = '0%';
    return true;
  }
  function release() {
    if (!L.charging) return !!(A && A.mine);
    L.charging = false; ui.gauge.hidden = true;
    if (!iHold()) return true;
    const c = cam();
    if (L.chargeT < TAP_S) { A.send({ a: 'throw', x: P.x, z: P.z, yaw: r3(c.yaw), pitch: r3(c.pitch + 0.12) }); L.followT = 0.2; return true; }
    const g = (L.chargeT - TAP_S) / FILL_S;
    L.followT = 0.45;
    if (P.y <= 0.001) P.vy = 4.3;
    else { L.hangT = HANG_S; P.vy = Math.max(P.vy, 0.6); } // 점프샷: 공중에서 쏘면 잠깐 떠 있다
    A.send({ a: 'shoot', g: r3(g), x: P.x, z: P.z, yaw: r3(c.yaw) });
    return true;
  }
  function cancel() { if (L.charging) { L.charging = false; ui.gauge.hidden = true; } }
  // Q(side=-1 → 왼손) / E(side=1 → 오른손). 아바타 쪽 손 값은 +1 이 몸의 왼쪽(local +x)
  function cross(side, auto) {
    if (!A || !A.mine) return false;
    const want = side < 0 ? 1 : -1;
    if (iHold()) {
      if (want !== L.hand && L.crossCd <= 0) { L.hand = want; L.burstT = 0.35; L.crossCd = 0.3; }
      return true;
    }
    const h = holder(); if (!h || L.stealCd > 0 || A.G.phase !== 'play') return true;
    L.stealCd = 0.9;
    if (!auto && want !== handOf(h)) { A.say('Whiff'); return true; }
    A.send({ a: 'steal', side: auto ? handOf(h) : want, auto: auto ? 1 : 0 });
    return true;
  }

  const arena = createArena({
    key: 'bb', title: 'Basketball', ...ctx,
    pads: COURT.pads, padObjs: ctx.padObjs, padR: COURT.padR,
    exits: [{ x: COURT.exit.x, z: COURT.exit.z, door: ctx.doors && ctx.doors[0], out: { x: COURT.fence.x0 - 1.3, z: COURT.exit.z, ry: -Math.PI / 2 } }],
    area: { ...COURT.half }, cam: COURT.fence, center: { x: COURT.x, z: COURT.z }, game,
  });
  A = arena.A;
  // 모바일: Hit 길게 = 슛, 짧게 = 던지기. Sit = 손 바꾸기(공격) / 스틸(수비, 반반)
  Object.defineProperties(arena, { holding: { get: iHold }, ballPos: { get: () => B.p } }); // Object.assign 은 getter 를 값으로 굳힌다
  return Object.assign(arena, {
    press, release, cancel, cross,
    sit() { if (!A.mine) return false; if (iHold()) cross(L.hand > 0 ? 1 : -1); else cross(-1, true); return true; },
    sitUp() { return false; },
    // Space 두 번(공중에서 한 번 더) = 덩크
    jump() {
      if (!A || !A.mine) return false;
      if (iHold() && A.G.phase === 'play' && !L.dunk && P.y > 0.05 && L.airJump) {
        const hp = hoopNear(P.x, P.z);
        if (d2(P.x, P.z, hp.x, hp.z) < DUNK_R) { L.dunk = { t: 0, hp, sent: false, x0: P.x, z0: P.z }; P.vy = Math.max(P.vy, 7.2); cancel(); L.airJump = false; return true; }
      }
      if (P.y <= 0.001) L.airJump = true; // 이번 점프에서 한 번 더 누르면 덩크
      return false;
    },
    // 점프샷: 공중에서 누르고 있는 동안(최대 0.7초)과 쏜 뒤 잠깐은 천천히 떨어진다
    grav() { if (!A || !A.mine) return 1; if (L.hangT > 0) return 0.28; if (L.charging && L.chargeT >= TAP_S && P.y > 0.05 && L.airChg < 0.7) return 0.4; return 1; },
    labels: () => ({ hit: iHold() ? 'Shoot' : 'Hit', sit: iHold() ? 'Cross' : 'Steal', ready: iHold() }),
  });
}
