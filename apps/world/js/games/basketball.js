// 농구(공원 농구장). 공은 호스트가 물리로 움직이고(중력·바운드·백보드·림·펜스) 0.12초마다 모두에게 보낸다:
//  · 공을 가진 사람: Q 왼손 드리블, E 오른손 드리블(마음대로 섞어서, 손을 바꾸면 순간 가속)
//  · 누르고 있다가 놓기 = 슛: 게이지 초록 칸에서 놓으면 오차 없이 보는 방향(골대로 꺾지 않음)으로 날아간다.
//    힘은 보는 방향으로 골대까지의 거리에 맞춘다 → 골대를 보고 초록이면 들어간다. 초록에서 멀수록 힘·방향 오차
//  · 짧게 클릭 = 던지기: 카메라가 보는 쪽으로(하늘을 보면 높이, 바닥을 보면 바로 바운드)
//  · 수비: 상대가 (상대 기준) 왼손 드리블이면 Q, 오른손이면 E 로 스틸. 틀린 키는 헛손질(0.9초 못 함). Space 점프 블록
//  · 굴러다니는 공은 누구나 줍는다. 1v1: 북쪽 하프코트, 11점 먼저, 아크 안 2점 / 밖 3점, 수비가 잡은 뒤에는 아크 밖으로 빼야 득점
//  · 혼자 발판에 서면 연습. 다른 사람이 반대 발판에 서면 바로 1v1
import * as THREE from 'three';
import { COURT } from '../court.js';
import { mk } from '../gfx.js';
import { createArena, esc } from './arena.js';

const WIN = 11, G9 = 9.8, BALL_R = 0.13;
const HOOP = new THREE.Vector3(COURT.hoopN.x, COURT.rimY, COURT.hoopN.z);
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
  const L = { charging: false, chargeT: 0, followT: 0, hand: -1, burstT: 0, crossCd: 0, stealCd: 0, throwT: 0 };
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
  }
  // 슛: 보는 방향(yaw)으로 골대까지의 거리만큼, 초록이면 오차 0
  function hostShoot(G, uid, m) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const pos = posOf(uid), x = +m.x, z = +m.z, yaw = +m.yaw || 0;
    const hand = new THREE.Vector3(x + Math.sin(yaw) * 0.25, (pos?.y || 0) + 2.25, z + Math.cos(yaw) * 0.25);
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const along = (HOOP.x - hand.x) * dx + (HOOP.z - hand.z) * dz, D = Math.max(1.2, along > 0 ? along : 5);
    const tm = timing(+m.g || 0), c = contestOf(G, uid), three = d2(x, z, HOOP.x, HOOP.z) > COURT.arc;
    if (G.solo) G.tries = (G.tries || 0) + 1;
    if (c.d < 1.5 && c.jump > 0.3 && Math.random() < 0.5) { // 점프한 수비 앞에서는 막힐 수 있다
      release_(G, uid, hand, new THREE.Vector3(-dx * rnd(2.5, 4), rnd(1, 2.5), -dz * rnd(2.5, 4)), 0, false);
      A.msg('Blocked!'); A.push(); return;
    }
    // 오차: 타이밍(초록 밖) + 붙은 수비
    let e = tm.e; const crowd = c.d < 1.0 ? 0.35 : c.d < 1.6 ? 0.15 : 0;
    const pw = 1 + e * 0.16 + (crowd ? rnd(-crowd, crowd) * 0.12 : 0), side = (Math.abs(e) * 0.09 + crowd * 0.1) * (Math.random() < 0.5 ? -1 : 1);
    const ty = HOOP.y + 0.02, T = 0.75 + D * 0.07;
    const target = new THREE.Vector3(hand.x + dx * D, ty, hand.z + dz * D);
    const v0 = target.sub(hand).addScaledVector(new THREE.Vector3(0, -G9, 0), -0.5 * T * T).divideScalar(T);
    v0.x *= pw; v0.z *= pw; v0.y *= 1 + (pw - 1) * 0.5;
    v0.applyAxisAngle(new THREE.Vector3(0, 1, 0), side);
    release_(G, uid, hand, v0, three ? 3 : 2, true);
    A.msg(tm.n); A.push();
  }
  // 던지기: 카메라가 보는 쪽으로
  function hostThrow(G, uid, m) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const pos = posOf(uid), x = +m.x, z = +m.z, yaw = +m.yaw || 0, pt = Math.max(-1.2, Math.min(1.3, +m.pitch || 0));
    const hand = new THREE.Vector3(x + Math.sin(yaw) * 0.35, (pos?.y || 0) + 1.5, z + Math.cos(yaw) * 0.35);
    const v = new THREE.Vector3(Math.sin(yaw) * Math.cos(pt), Math.sin(pt), Math.cos(yaw) * Math.cos(pt)).multiplyScalar(THROW_V);
    release_(G, uid, hand, v, d2(x, z, HOOP.x, HOOP.z) > COURT.arc ? 3 : 2, false);
    A.push();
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
  const F = COURT.fence, RIM = COURT.rimR, BZ = HOOP.z - 0.42, tv = new THREE.Vector3();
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
      // 백보드(가로 1.8, 세로 1.1)
      if (Math.abs(B.p.x - HOOP.x) < 0.9 + BALL_R * 0.5 && B.p.y > HOOP.y - 0.1 && B.p.y < HOOP.y + 1.0) {
        if (B.v.z < 0 && B.p.z < BZ + BALL_R && B.p.z > BZ - 0.15) { B.p.z = BZ + BALL_R; B.v.z = -B.v.z * 0.6; }
        else if (B.v.z > 0 && B.p.z > BZ - 0.06 - BALL_R && B.p.z < BZ) { B.p.z = BZ - 0.06 - BALL_R; B.v.z = -B.v.z * 0.6; }
      }
      // 림(원 둘레의 가장 가까운 점과 부딪힘)
      const rx = B.p.x - HOOP.x, rz = B.p.z - HOOP.z, rh = Math.hypot(rx, rz) || 1e-6;
      tv.set(HOOP.x + (rx / rh) * RIM, HOOP.y, HOOP.z + (rz / rh) * RIM);
      const nx = B.p.x - tv.x, ny = B.p.y - tv.y, nz = B.p.z - tv.z, nd = Math.hypot(nx, ny, nz), rr = BALL_R + 0.025;
      if (nd < rr) {
        const ux = nx / nd, uy = ny / nd, uz = nz / nd, vn = B.v.x * ux + B.v.y * uy + B.v.z * uz;
        B.p.x = tv.x + ux * rr; B.p.y = tv.y + uy * rr; B.p.z = tv.z + uz * rr;
        if (vn < 0) { B.v.x -= 1.6 * vn * ux; B.v.y -= 1.6 * vn * uy; B.v.z -= 1.6 * vn * uz; B.v.multiplyScalar(0.8); }
      }
      // 들어감: 림 높이를 위에서 아래로 지나며 안쪽
      if (y0 > HOOP.y && B.p.y <= HOOP.y && B.v.y < 0 && Math.hypot(B.p.x - HOOP.x, B.p.z - HOOP.z) < RIM - BALL_R * 0.35) { B.made = true; B.v.x *= 0.3; B.v.z *= 0.3; B.v.y = Math.min(B.v.y, -1.2); }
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
      if (pose === 'shoot') tmpV.set(0, 2.18, 0.32);
      else { const bb = Math.abs(Math.cos(Math.PI * av.drib)); tmpV.set(hand * 0.5, BALL_R + bb * 0.62, 0.34); }
      av.g.updateMatrixWorld(); B.p.copy(av.g.localToWorld(tmpV)); B.v.set(0, 0, 0);
    } else { ballPhysics(dt); ball.rotation.x += B.v.z * dt * 4; ball.rotation.z -= B.v.x * dt * 4; }
    ball.position.copy(B.p);
  }
  function myPose() {
    const G = G_(); if (!A || !A.mine || G.phase === 'over') return null;
    if ((L.charging && L.chargeT >= TAP_S) || L.followT > 0) return 'shoot';
    if (iHold()) return 'dribble';
    return null;
  }
  // 상대(공 가진 사람)
  const holder = () => { const G = G_(); return G && G.ball.s === 'held' && G.ball.h !== me.uid ? G.ball.h : null; };

  const game = {
    init(G) {
      const first = Math.random() < 0.5 ? G.red : G.blue;
      Object.assign(G, { poss: first, clear: false, ball: { s: 'held', h: first } });
      G.msg = { id: Date.now(), t: `${G.names[first]}'s ball` }; H.phaseAt = now();
    },
    initSolo(G) {
      const u = G.red || G.blue;
      Object.assign(G, { poss: u, clear: false, ball: { s: 'held', h: u }, made: 0, tries: 0 });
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
    },
    hostStep(dt, G) {
      if (G.phase === 'check' && now() - H.phaseAt > 1.0) { G.phase = 'play'; A.push(); }
      const b = G.ball;
      if (b.s === 'held') {
        const h = posOf(b.h);
        if (G.clear && h && d2(h.x, h.z, HOOP.x, HOOP.z) > COURT.arc + 0.15) { G.clear = false; A.msg('Cleared'); A.push(); }
      } else if (b.s === 'loose') {
        if (B.made) { // 들어갔다
          B.made = false;
          const by = b.by, pts = b.pts || 2;
          G.ball = { s: 'dead' };
          if (G.solo) { G.made = (G.made || 0) + 1; A.msg(pts === 3 ? 'Three!' : 'Bucket!'); H.after = { at: now() + 0.9, poss: G.poss }; A.push(); return; }
          if (!by || !G.score || G.score[by] === undefined) { H.after = { at: now() + 0.9, poss: G.poss }; A.push(); return; }
          const other = by === G.red ? G.blue : G.red;
          if (G.clear) A.msg('Take it back first — no basket');
          else { G.score[by] += pts; A.msg(`${pts === 3 ? 'Three!' : 'Bucket!'}  ${G.names[by]} ${G.score[by]}`); }
          if (G.score[by] >= WIN) { A.over(by, `${G.names[by]} wins ${G.score[G.red]} : ${G.score[G.blue]}`); return; }
          H.after = { at: now() + 0.9, poss: other }; A.push(); return;
        }
        for (const uid of [G.red, G.blue]) {
          if (!uid) continue;
          const p = posOf(uid); if (!p || (H.noPick[uid] || 0) > now()) continue;
          if (d2(p.x, p.z, B.p.x, B.p.z) < (G.solo ? 1.0 : 0.8) && B.p.y < 1.9 + (p.y || 0)) {
            if (!G.solo && uid !== G.poss) { G.poss = uid; G.clear = true; A.msg(`${G.names[uid]} — take it back`); }
            G.ball = { s: 'held', h: uid }; A.push(); break;
          }
        }
        // 연습: 공이 멀리 굴러가 멈추면 손으로 돌아온다
        if (G.solo && B.v.lengthSq() < 0.01 && B.p.y < 0.2) { H.idle = (H.idle || 0) + dt; if (H.idle > 1.5) { H.idle = 0; G.ball = { s: 'held', h: G.poss }; A.push(); } } else H.idle = 0;
      } else if (b.s === 'dead' && H.after && now() >= H.after.at) {
        G.poss = H.after.poss; H.after = null; G.clear = false;
        if (!G.solo) { G.phase = 'check'; G.check++; H.phaseAt = now(); }
        G.ball = { s: 'held', h: G.poss }; A.push();
      }
    },
    frame(dt, G) {
      L.stealCd = Math.max(0, L.stealCd - dt); L.crossCd = Math.max(0, L.crossCd - dt);
      L.burstT = Math.max(0, L.burstT - dt); L.followT = Math.max(0, L.followT - dt);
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
    ended() { L.charging = false; ui.gauge.hidden = true; ball.visible = false; },
    score(G) {
      if (G.solo) {
        const u = G.red || G.blue;
        return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.made || 0}</b><span class="bb-sep">/</span><b>${G.tries || 0}</b><small>Practice · waiting for a player</small>`;
      }
      const dot = (u) => (G.poss === u && G.phase !== 'over' ? '<i class="bb-dot"></i>' : '');
      return `<span class="bb-team" style="--c:${RED}">${dot(G.red)}${esc(G.names[G.red])}</span><b>${G.score[G.red]}</b><span class="bb-sep">:</span><b>${G.score[G.blue]}</b><span class="bb-team" style="--c:${BLUE}">${esc(G.names[G.blue])}${dot(G.blue)}</span>`
        + `<small>${G.phase === 'over' ? 'Final' : G.clear ? 'Take it back' : 'First to ' + WIN}</small>`;
    },
    hint() { return iHold() ? 'Hold Shoot · tap Throw     Q / E  Dribble left / right' : A.G.solo ? 'Grab the ball' : holder() ? 'Q / E  Steal (their dribble hand)     Space  Block' : 'Grab the ball'; },
    pose() { return myPose(); },
    hand() { return L.hand; },
    speed() { if (L.charging && L.chargeT >= TAP_S) return 0.3; if (iHold()) return L.burstT > 0 ? 1.35 : 0.88; return 0.98; },
  };

  function press() {
    const G = G_(); if (!A || !A.mine) return false;
    if (G.phase !== 'play') return true;
    if (iHold()) { L.charging = true; L.chargeT = 0; ui.fill.style.width = '0%'; }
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
    A.send({ a: 'shoot', g: r3(g), x: P.x, z: P.z, yaw: r3(c.yaw) });
    return true;
  }
  function cancel() { if (L.charging) { L.charging = false; ui.gauge.hidden = true; } }
  // Q(side=-1 → 왼손) / E(side=1 → 오른손). 아바타 쪽 손 값은 +1 이 몸의 왼쪽(local +x)
  function cross(side, auto) {
    if (!A || !A.mine) return false;
    const want = side < 0 ? 1 : -1;
    if (iHold()) {
      if (want !== L.hand && L.crossCd <= 0) { L.hand = want; L.burstT = 0.35; L.crossCd = 0.12; }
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
    jump() { return false; },
    labels: () => ({ hit: iHold() ? 'Shoot' : 'Hit', sit: iHold() ? 'Cross' : 'Steal', ready: iHold() }),
  });
}
