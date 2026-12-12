// 배드민턴(공원 배드민턴장). Games 의 Badminton(apps/games/badminton) 조작과 물리를 옮겨 왔다:
//  · 셔틀: 공기저항 K 0.09 + 중력(원작 simulate). 경로는 발사 값으로 모두가 똑같이 계산한다
//  · 뒤 시점(Ctrl)은 원작 Court 시점: 내 코트 뒤 높은 곳에서 네트 쪽을 내려다보는 고정 카메라. 마우스는 상대 코트의 조준점을 움직인다
//  · 클릭·F 를 누르고 있으면 차징(0.7초에 최대), 떼면 스윙. 누르는 동안 조준점 옆에 원작 차징 링(샷 종류·힘·타이밍)과 떨어질 곳(초록 = 안, 빨강 = 밖) 스윙 0.34초 안에 셔틀이 리치(어깨에서 2.1m)에 들어오면 친다
//    누르는 동안 Shift = 스파이크, Q·Z = 리프트, X = 드롭, 아니면 높이로 자동(낮으면 리프트, 높으면 클리어·킬, 어깨 높이 드라이브)
//  · 맞는 자리로 PERFECT / GOOD / LATE / STRETCH, 힘과 정확도가 달라진다. 사람 샷은 웬만하면 코트 안에 떨어지게 보정(원작 humanShot)
//  · Space 점프(점프 스매시), Space 두 번 런지(리치 +0.35), R 스프린트. 스태미나가 모자라면 힘이 빠진다
//  · 서브: 차례에 차징 → 떼기. 대각선 서비스 박스(쇼트 서비스 라인 너머)에 떨어져야 한다
//  · 네트에 걸리거나 단식 라인 밖이면 상대 점수. 랠리 포인트, 11점(2점 차, 최대 15)
//  · 혼자 발판에 서면 연습: 반대편 셔틀 머신이 계속 띄워 준다(연속으로 넘긴 수를 센다)
import * as THREE from 'three';
import { mk, lit, at } from '../gfx.js';
import { chainFence, makePads, courtSign, courtFloor } from '../courtkit.js';
import { createArena, esc } from './arena.js';
import { SDX } from '../layout.js';

const CX = 55 + SDX, CZ = -14;
export const BD = {
  x: CX, z: CZ, w: 6.1, l: 13.4, sw: 5.18, netH: 1.55,
  fence: { x0: CX - 4.5, x1: CX + 4.5, z0: CZ - 8, z1: CZ + 8 },
  pads: [{ x: CX - 7.4, z: CZ - 2.1, color: '#cc0000' }, { x: CX - 7.4, z: CZ + 2.1, color: '#0b5394' }],
  padR: 0.8,
};
const RED = '#cc0000', BLUE = '#0b5394';
const WIN = 11, CAP = 15;
const MACHINE = { x: CX, y: 1.25, z: CZ + 6.3 }; // 연습: 남쪽 끝(파랑 쪽). 내가 파랑이면 북쪽으로 옮긴다
const r3 = (v) => Math.round(v * 1000) / 1000;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const randn = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// ── 원작 물리(코트 좌표: 네트 z=0, 가운데 x=0. side +1 = 남쪽(z>0) 사람이 -z 로 친다) ──
const G = 9.8, K = 0.09, DT = 1 / 120, REACH = 2.1, CHARGE_T = 0.7;
const HALF_W = 2.59, HALF_L = 6.7, NET_H = 1.55, SSL = 1.98, POST_X = 3.05;
function simulate(x, y, z, vx, vy, vz, path) {
  let t = 0, netY = null;
  while (t < 7) {
    const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
    vx -= K * sp * vx * DT; vz -= K * sp * vz * DT; vy += (-G - K * sp * vy) * DT;
    const oz = z, oy = y;
    x += vx * DT; y += vy * DT; z += vz * DT; t += DT;
    if (netY === null && ((oz > 0 && z <= 0) || (oz < 0 && z >= 0))) netY = oy + (y - oy) * (oz / (oz - z));
    if (path) path.push(t, x, y, z);
    if (y <= 0) break;
  }
  return { x, y, z, t, netY };
}
function shotVel(type, cx, cy, cz, az, p, side, jump) {
  const dirz = -side;
  const mkv = (ang, sp) => { const a = (ang * Math.PI) / 180, h = sp * Math.cos(a); return { vx: h * Math.sin(az), vy: sp * Math.sin(a), vz: h * Math.cos(az) * dirz, ang, sp, type }; };
  const clears = (v) => { const r = simulate(cx, cy, cz, v.vx, v.vy, v.vz); return r.netY !== null && r.netY >= NET_H + 0.22; };
  const raise = (ang, sp, max, step) => { const base = mkv(ang, sp); for (let a = ang; a <= max; a += step) { const v = mkv(a, sp); if (clears(v)) return v; } return base; };
  if ((type === 'smash' || type === 'kill') && cy >= (type === 'kill' ? 1.55 : 1.7)) {
    const kill = type === 'kill', sp = ((kill ? 24 : 22) + (kill ? 30 : 36) * p) * (jump ? 1.12 : 1);
    for (let a = kill ? -52 : -38; a <= 14; a += 1.5) { const v = mkv(a, sp); if (clears(v)) return v; }
  }
  if (type === 'under') return raise(58, 6 + 22 * p, 80, 2);
  if (type === 'serve') return raise(42, 6.5 + 9 * p, 70, 2);
  if (type === 'clear') return raise(36, 6 + 16 * p, 60, 2);
  if (type === 'drop') return raise(18, 4.5 + 8 * p, 55, 2);
  if (type === 'drive') return raise(6 + Math.max(0, 1.5 - cy) * 8, 11 + 18 * p, 35, 2);
  type = 'normal';
  return raise(16 + Math.max(0, 1.7 - cy) * 16, 5 + 15 * p, 55, 2);
}
const ANG_LISTS = { normal: [20, 28, 36, 14, 44, 52], under: [58, 66, 50, 74, 42], serve: [42, 34, 50, 58], smash: [-10, -16, -22, -28, -34, -4, 4], kill: [-18, -26, -34, -10, -44, -4, 4], clear: [36, 44, 30, 52, 24], drop: [18, 10, 26, 34, 44, 56, 4], drive: [6, 12, 2, 18, 26, 36, -4] };
function velFrom(type, ang, sp, az, side) { const a = (ang * Math.PI) / 180, h = sp * Math.cos(a); return { vx: h * Math.sin(az), vy: sp * Math.sin(a), vz: h * Math.cos(az) * -side, ang, sp, type }; }
function solveTo(type, s, side, az, D) {
  if (type === 'smash' && s.y < 1.7) type = 'normal';
  if (type === 'kill' && s.y < 1.55) type = 'normal';
  const list = ANG_LISTS[type] || ANG_LISTS.normal;
  const dist = (ang, sp) => { const v = velFrom(type, ang, sp, az, side), r = simulate(s.x, s.y, s.z, v.vx, v.vy, v.vz); return { d: Math.hypot(r.x - s.x, r.z - s.z), r }; };
  for (const ang of list) {
    if (dist(ang, 75).d < D) continue;
    let lo = 3, hi = 75;
    for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (dist(ang, m).d < D) lo = m; else hi = m; }
    const o = dist(ang, (lo + hi) / 2);
    if (Math.abs(o.d - D) < 0.4 && o.r.netY !== null && o.r.netY >= NET_H + 0.2) return velFrom(type, ang, (lo + hi) / 2, az, side);
  }
  return null;
}
const Q_TABLE = { PERFECT: { mult: 1.06, noise: 0, skip: 0 }, GOOD: { mult: 1, noise: 0.02, skip: 0 }, LATE: { mult: 0.85, noise: 0.06, skip: 0.25 }, STRETCH: { mult: 0.8, noise: 0.07, skip: 0.35 } };
const TYPE_LABEL = { normal: 'HIT', clear: 'CLEAR', drop: 'DROP', drive: 'DRIVE', smash: 'SMASH', kill: 'KILL', under: 'LIFT', serve: 'SERVE' };
const autoType = (s) => { const y = s.y, zn = Math.abs(s.z); if (y < 1.05) return 'under'; if (y >= 1.75 && zn < 2.6) return 'kill'; if (y >= 1.75) return 'clear'; return 'drive'; };
// 사람 샷: 힘의 바닥을 올리고, 밖으로 나갈 샷은 가장 가까운 안전한 곳으로 다시 겨눈다(원작 humanShot0)
function humanShot(s, side, type, p, az, qn, fat, jump, serveX) {
  const q = Q_TABLE[qn] || { mult: 1, noise: 0, skip: 0 };
  const sx = Math.sign(serveX) || 1;
  const p0 = clamp((0.32 + 0.68 * p) * q.mult * fat, 0.12, 1);
  if (q.noise) az += randn() * q.noise;
  const v = shotVel(type, s.x, s.y, s.z, az, p0, side, jump), r = simulate(s.x, s.y, s.z, v.vx, v.vy, v.vz), d = side * r.z;
  const ok = r.netY !== null && r.netY >= NET_H + 0.12 && d <= -0.4 && d >= -(HALF_L - 0.3) && Math.abs(r.x) <= HALF_W - 0.3 && (type !== 'serve' || (d <= -(SSL + 0.3) && r.x * sx <= -0.25));
  if (ok || (type !== 'serve' && q.skip && Math.random() < q.skip)) return v;
  let tx = clamp(r.x, -(HALF_W - 0.5), HALF_W - 0.5);
  if (type === 'serve') tx = -sx * clamp(Math.abs(r.x), 0.5, HALF_W - 0.5);
  const far = -(HALF_L - 0.5), near = type === 'serve' ? -(SSL + 0.5) : -1.3;
  const failedNet = r.netY === null || r.netY < NET_H + 0.12;
  const td = failedNet ? (type === 'serve' ? -(SSL + 0.6) : type === 'smash' || type === 'kill' ? -3.5 : -2.4) : clamp(d, far, near);
  const tz = side * td, dx = tx - s.x, dz = tz - s.z, D = Math.hypot(dx, dz), az2 = Math.atan2(dx, dz * -side);
  let sol = solveTo(type, s, side, az2, D);
  if (!sol) for (const alt of type === 'under' ? ['clear'] : ['under', 'clear']) { sol = solveTo(alt, s, side, az2, D); if (sol) break; }
  return sol || v;
}
// 화면에 그릴 경로(월드 좌표). 네트에 걸리면 원작처럼 튕겨 떨어진다
function flight(p0, v0) {
  let x = p0[0] - CX, y = p0[1], z = p0[2] - CZ, [vx, vy, vz] = v0;
  const pts = [p0[0], p0[1], p0[2]]; let net = false, t = 0;
  while (t < 7) {
    const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
    vx -= K * sp * vx * DT; vz -= K * sp * vz * DT; vy += (-G - K * sp * vy) * DT;
    const oz = z, oy = y;
    x += vx * DT; y += vy * DT; z += vz * DT; t += DT;
    if (!net && ((oz > 0 && z <= 0) || (oz < 0 && z >= 0))) {
      const f = oz / (oz - z), yc = oy + (y - oy) * f;
      if (yc < NET_H && Math.abs(x) < POST_X + 0.35) { net = true; z = oz * 0.97; vz *= -0.14; vx *= 0.3; vy = Math.min(vy, 0) * 0.3; }
    }
    if (y <= 0) { y = 0; pts.push(x + CX, 0.03, z + CZ); break; }
    pts.push(x + CX, y, z + CZ);
  }
  return { pts, T: t, net, land: { x: x + CX, z: z + CZ } };
}
function at_(fl, t) {
  const n = fl.pts.length / 3 - 1, i = clamp(t / DT, 0, n), a = Math.floor(i), b = Math.min(n, a + 1), u = i - a, P = fl.pts;
  return new THREE.Vector3(P[a * 3] + (P[b * 3] - P[a * 3]) * u, P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u, P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * u);
}

export function buildBadminton(scene, statics) {
  const C = BD, F = C.fence, add = (o) => (statics.add(o), o);
  courtFloor(add, F, (g, X, Z, PX) => {
    g.fillStyle = '#4f8a5b'; g.fillRect(0, 0, 9999, 9999);
    g.fillStyle = '#3f7d50'; g.fillRect(X(C.x - C.w / 2 - 0.4), Z(C.z - C.l / 2 - 0.4), (C.w + 0.8) * PX, (C.l + 0.8) * PX);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 0.05 * PX;
    const L = (x0, z0, x1, z1) => { g.beginPath(); g.moveTo(X(x0), Z(z0)); g.lineTo(X(x1), Z(z1)); g.stroke(); };
    const x0 = C.x - C.w / 2, x1 = C.x + C.w / 2, z0 = C.z - C.l / 2, z1 = C.z + C.l / 2, s0 = C.x - C.sw / 2, s1 = C.x + C.sw / 2;
    g.strokeRect(X(x0), Z(z0), C.w * PX, C.l * PX);
    L(s0, z0, s0, z1); L(s1, z0, s1, z1);
    for (const s of [-1, 1]) { L(x0, C.z + s * 1.98, x1, C.z + s * 1.98); L(x0, C.z + s * (C.l / 2 - 0.76), x1, C.z + s * (C.l / 2 - 0.76)); L(C.x, C.z + s * 1.98, C.x, C.z + s * C.l / 2); }
  });
  // 네트: 기둥 2개 + 반투명 그물 + 흰 띠
  const post = lit('#2e3136', { flat: false, rough: 0.4 });
  for (const s of [-1, 1]) add(at(mk(new THREE.CylinderGeometry(0.04, 0.05, C.netH + 0.05, 10), post), C.x + s * (C.w / 2 + 0.15), (C.netH + 0.05) / 2, C.z));
  const nc = document.createElement('canvas'); nc.width = nc.height = 32; const nx = nc.getContext('2d');
  nx.strokeStyle = '#1b1d21'; nx.lineWidth = 3; nx.strokeRect(0, 0, 32, 32);
  const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set((C.w + 0.3) / 0.05, 0.76 / 0.05);
  const netM = new THREE.Mesh(new THREE.PlaneGeometry(C.w + 0.3, 0.76), new THREE.MeshStandardMaterial({ map: nt, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 }));
  netM.position.set(C.x, C.netH - 0.38, C.z); netM.name = 'live-bdnet'; scene.add(netM);
  add(at(mk(new THREE.BoxGeometry(C.w + 0.3, 0.05, 0.02), '#ffffff'), C.x, C.netH - 0.02, C.z));
  const doors = chainFence(add, F, 2.4, undefined, [-1, 1].map((s) => ({ side: 'w', at: C.z + s * 4.5, w: 1.2 })));
  const pads = makePads(scene, C.pads);
  const colliders = [];
  courtSign(add, C.pads[0].x - 1.7, F.z0 + 0.6, 'Badminton', '1v1', colliders);
  // 연습용 셔틀 머신(파랑 쪽 끝, 연습할 때 반대편으로 옮겨진다)
  const machine = new THREE.Group(); machine.name = 'live-machine';
  machine.add(at(mk(new THREE.BoxGeometry(0.55, 0.9, 0.55), '#e8e8e8', { flat: false }), 0, 0.45, 0));
  const tube = mk(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 12), '#2e3136', { flat: false }); tube.rotation.x = -0.9; machine.add(at(tube, 0, 1.05, -0.12));
  machine.add(at(mk(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 14), '#cc0000', { flat: false }), 0, 1.0, 0.12));
  machine.position.set(MACHINE.x + 2.2, 0, MACHINE.z + 0.4); machine.rotation.y = Math.PI; scene.add(machine);
  return { pads, colliders, machine, doors, rect: { ...F } };
}

export function createBadminton(ctx) {
  const { scene, net, me, P, posOf, avatarOf, ui } = ctx;
  // 셔틀: 코르크(흰 반구) + 깃털 원뿔
  const shuttle = new THREE.Group();
  const cork = mk(new THREE.SphereGeometry(0.035, 12, 8), '#ffffff', { flat: false }); shuttle.add(cork);
  const skirt = mk(new THREE.ConeGeometry(0.06, 0.09, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
  skirt.rotation.x = Math.PI; skirt.position.y = 0.06; shuttle.add(skirt);
  shuttle.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  shuttle.scale.setScalar(1.6); shuttle.visible = false; scene.add(shuttle);
  const S = { fl: null, fid: 0, ft: 0 };
  // L: 내 입력 상태(차징·스윙 창·런지·스프린트·스태미나)
  const L = { chg: null, sw: 0, win: null, lastJump: 0, lunge: 0, lungeHold: 0, lungeCd: 0, ldx: 0, ldz: 0, sprint: 0, sprintCd: 0, stam: 100 };
  const H = { at: 0 };
  const keys = new Set();
  addEventListener('keydown', (e) => { keys.add(e.code); if (e.code === 'KeyR' && A && A.mine) sprint(); }, true);
  addEventListener('keyup', (e) => keys.delete(e.code), true);
  addEventListener('blur', () => keys.clear());
  let liftNext = false; // 모바일 Lift 버튼
  // 조준점(상대 코트, 코트 좌표: x 화면 오른쪽, d 네트에서 깊이) — 원작 reticle/aimPt
  const AIM = { x: 0, d: 4.2 }; let ovSeen = false, ovNow = false; // 이번 프레임에 코트 시점 카메라를 썼는지
  const ovOn = () => ovNow;
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.36, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  reticle.rotation.x = -Math.PI / 2; reticle.visible = false; reticle.renderOrder = 2; scene.add(reticle);
  const pred = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: '#2bd35f', transparent: true, opacity: 0.55, depthWrite: false }));
  pred.rotation.x = -Math.PI / 2; pred.visible = false; pred.renderOrder = 2; scene.add(pred);
  // 원작 차징 링(금색 원호) + 글자
  const ring = document.createElement('div'); ring.className = 'chg-ring'; ring.hidden = true;
  const ringLb = document.createElement('div'); ringLb.className = 'chg-lb'; ringLb.hidden = true;
  document.body.append(ring, ringLb);
  const aimWorld = (G) => { const s = sideZ(G, me.uid); return { x: CX + s * AIM.x, z: CZ - s * AIM.d }; };
  const now = () => performance.now() / 1000;
  let A = null;
  const machine = ctx.built.machine;

  const sideZ = (G, uid) => (uid === G.red ? -1 : 1);
  const homeOf = (G, uid, serve) => { const s = sideZ(G, uid); const x = serve ? (G.score && G.score[uid] % 2 ? -s * 0.9 : s * 0.9) : 0; return { x: CX + x, z: CZ + s * (serve ? 3.0 : 4.0), ry: s < 0 ? 0 : Math.PI }; };
  const machineSide = (G) => (G.red ? 1 : -1);
  const machinePos = (G) => new THREE.Vector3(MACHINE.x, MACHINE.y, CZ + machineSide(G) * 6.3);
  const fatigue = (st) => (st >= 30 ? 1 : lerp(0.62, 1, st / 30));
  const local = (v) => ({ x: v.x - CX, y: v.y, z: v.z - CZ });

  function launch(G, from, v, by, extra) {
    const f = { id: Date.now() + Math.random(), p0: [from.x, from.y, from.z].map(r3), v0: [v.vx, v.vy, v.vz].map(r3), by, ...(extra || {}) };
    G.f = f; S.fl = flight(f.p0, f.v0); S.fid = f.id; S.ft = now();
  }
  // 호스트: 친 사람이 보낸 접촉 시각·힘·종류로 새 경로를 만든다
  function hostHit(G, uid, m) {
    const side = sideZ(G, uid);
    if (m.a === 'serve') {
      if (G.phase !== 'serve' || G.server !== uid) return;
      const o = posOf(uid) || P, from = { x: o.x - CX + 0.34 * side, y: 1.0, z: o.z - CZ - side * 0.4 };
      const v = humanShot(from, side, 'serve', clamp(+m.p || 0, 0, 1), clamp(+m.az || 0, -1.1, 1.1), 'GOOD', fatigue(+m.st || 100), false, from.x);
      G.phase = 'play'; G.rally = 0;
      launch(G, { x: from.x + CX, y: from.y, z: from.z + CZ }, v, uid, { serve: Math.sign(from.x) || 1 });
      G.q = { id: Date.now(), uid, t: `SERVE · ${Math.round(v.sp * 3.6)} km/h` };
      A.push(); return;
    }
    if (G.phase !== 'play' || !S.fl || m.fid !== S.fid || G.f.by === uid) return;
    const sp = at_(S.fl, clamp(+m.ts || 0, 0, S.fl.T));
    if (side * (sp.z - CZ) < -0.15) return; // 내 쪽 셔틀만
    const o = posOf(uid) || { x: +m.x, z: +m.z };
    if (Math.hypot(sp.x - o.x, sp.z - o.z) > REACH + 1.4) return; // 너무 멀면 무시(지연 여유 포함)
    const s = local(sp);
    const type = ['smash', 'under', 'drop', 'auto'].includes(m.k) ? m.k : 'auto';
    const used0 = type === 'auto' ? autoType(s) : type;
    const v = humanShot(s, side, used0, clamp(+m.p || 0, 0, 1), clamp(+m.az || 0, -1.1, 1.1), m.q, fatigue(+m.st || 100), !!m.j, 1);
    launch(G, sp, v, uid);
    const used = v.type || used0;
    G.rally = (G.rally || 0) + 1;
    G.q = { id: Date.now(), uid, t: `${m.q} · ${TYPE_LABEL[used] || 'HIT'}${m.j && (used === 'smash' || used === 'kill') ? ' · JUMP' : ''} · ${Math.round(v.sp * 3.6)} km/h` };
    A.push();
  }
  function machineFeed(G) {
    const side = machineSide(G), from = local(machinePos(G));
    const type = Math.random() < 0.25 ? 'drop' : Math.random() < 0.3 ? 'drive' : 'clear';
    const v = shotVel(type, from.x, from.y, from.z, rnd(-0.35, 0.35), rnd(0.25, 0.6), side, false);
    launch(G, machinePos(G), v, 'm');
  }
  function pointTo(G, winner, why) {
    G.phase = 'point'; G.f = null; S.fl = null;
    if (G.solo) { G.best = Math.max(G.best || 0, G.rally || 0); G.rally = 0; A.msg(why); H.at = now() + 1.1; A.push(); return; }
    G.score[winner]++; G.server = winner;
    const a = G.score[G.red], b = G.score[G.blue];
    A.msg(`${why}  ${G.names[winner]} ${G.score[winner]}`);
    if ((Math.max(a, b) >= WIN && Math.abs(a - b) >= 2) || Math.max(a, b) >= CAP) { A.over(winner, `${G.names[winner]} wins ${a} : ${b}`); return; }
    H.at = now() + 1.3; A.push();
  }
  // 떨어진 곳 판정(원작 onLand / onFault)
  function judge(G) {
    const f = S.fl, by = G.f.by, other = by === 'm' ? (G.red || G.blue) : G.solo ? 'm' : by === G.red ? G.blue : G.red;
    const hs = by === 'm' ? machineSide(G) : sideZ(G, by);
    const lx = f.land.x - CX, lz = f.land.z - CZ;
    const inB = Math.abs(lx) <= HALF_W + 0.02 && Math.abs(lz) <= HALF_L + 0.02, far = hs * lz < 0;
    if (G.solo) {
      if (by === 'm') { if (inB && far) pointTo(G, null, 'Miss'); else { H.at = now() + 0.6; G.phase = 'point'; G.f = null; S.fl = null; A.push(); } return; }
      if (f.net) pointTo(G, null, 'Net'); else if (!(inB && far)) pointTo(G, null, inB ? 'Short' : 'Out');
      else { G.phase = 'point'; G.f = null; S.fl = null; G.best = Math.max(G.best || 0, G.rally || 0); H.at = now() + 0.35; A.push(); }
      return;
    }
    if (f.net) return pointTo(G, other, 'Net');
    if (G.f.serve) {
      if (inB && hs * lz < -SSL && lx * G.f.serve <= 0.02) return pointTo(G, by, 'Ace');
      return pointTo(G, other, !inB ? 'Out' : hs * lz >= -SSL ? 'Short serve' : 'Wrong box');
    }
    if (inB && far) pointTo(G, by, 'In');
    else pointTo(G, other, !inB ? 'Out' : 'Short');
  }

  // ── 내 입력 ──
  const shoulder = () => ({ x: P.x - Math.cos(P.ry) * 0.27, y: P.y + 1.38, z: P.z + Math.sin(P.ry) * 0.27 });
  const myAz = (G) => {
    const s = sideZ(G, me.uid);
    if (ovOn()) { const a = aimWorld(G); return clamp(Math.atan2(clamp(a.x - CX, -3.6, 3.6) + CX - P.x, Math.max(0.6, (a.z - P.z) * -s)), -1.1, 1.1); } // 원작 aimAzFor
    return clamp(Math.atan2(Math.sin(P.ry), Math.cos(P.ry) * -s), -1.1, 1.1);
  };
  const modType = () => (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 'smash' : keys.has('KeyQ') || keys.has('KeyZ') || liftNext ? 'under' : keys.has('KeyX') ? 'drop' : 'auto');
  function press() {
    const G = A && A.G; if (!A || !A.mine || !G) return false;
    if (G.phase === 'serve' && G.server !== me.uid) return true;
    L.chg = { t: 0, k: modType() };
    return true;
  }
  function release() {
    const G = A && A.G; if (!A || !A.mine || !G) return false;
    if (!L.chg) return true;
    const p = clamp(L.chg.t / CHARGE_T, 0, 1), k = L.chg.k === 'auto' ? modType() : L.chg.k;
    L.chg = null; hideRing(); liftNext = false;
    L.sw++;
    if (G.phase === 'serve') { if (G.server === me.uid) A.send({ a: 'serve', p: r3(p), az: r3(myAz(G)), st: Math.round(L.stam) }); return true; }
    L.win = { t: 0, p, k };
    return true;
  }
  function sprint() { if (L.sprintCd > 0 || L.stam < 10) return; L.sprint = 1.2; L.sprintCd = 3; L.stam -= 8; }
  function jump(src) {
    if (!A || !A.mine) return false;
    const t = now();
    if (t - L.lastJump < 0.32 && L.lungeCd <= 0 && L.stam >= 8) { // 두 번: 런지
      L.lastJump = 0;
      const G = A.G, s = sideZ(G, me.uid);
      let dx = 0, dz = 0;
      if (S.fl) { const sp = at_(S.fl, now() - S.ft); if (s * (sp.z - CZ) > 0) { dx = sp.x - P.x; dz = sp.z - P.z; } }
      if (!dx && !dz) { dx = Math.sin(P.ry); dz = Math.cos(P.ry); }
      const m = Math.hypot(dx, dz) || 1; L.ldx = dx / m; L.ldz = dz / m; L.lunge = 0.24; L.lungeHold = 0.5; L.lungeCd = 1.2; L.stam -= 12;
      return true; // 점프 대신 런지
    }
    L.lastJump = t;
    return false; // 보통 점프는 공원 점프 그대로
  }
  function hideRing() { ring.hidden = ringLb.hidden = true; pred.visible = false; }
  const scr = new THREE.Vector3();
  // 원작 updateCharge + updatePreview
  function chargeUi(G) {
    if (!L.chg || !(G.phase === 'play' || G.phase === 'serve')) { hideRing(); return; }
    const p = clamp(L.chg.t / CHARGE_T, 0, 1), side = sideZ(G, me.uid), serve = G.phase === 'serve';
    let s = null;
    if (serve) s = { x: P.x - CX + 0.34 * side, y: 1.0, z: P.z - CZ - side * 0.4 };
    else if (S.fl && G.f && G.f.by !== me.uid) { const w = at_(S.fl, now() - S.ft), sh = shoulder(); if (Math.hypot(w.x - sh.x, w.y - sh.y, w.z - sh.z) <= 3.2) s = local(w); }
    const type = serve ? 'serve' : L.chg.k === 'auto' ? (s ? autoType(s) : 'normal') : L.chg.k;
    let q = '';
    if (s && !serve) { const w = at_(S.fl, now() - S.ft), sh = shoulder(), d = Math.hypot(w.x - sh.x, w.y - sh.y, w.z - sh.z), f = -side * (w.z - P.z); q = f < -0.05 ? 'LATE' : d > 1.75 ? 'STRETCH' : d <= 1.25 ? 'PERFECT' : 'GOOD'; }
    // 링은 조준점(코트 시점) 또는 화면 가운데
    let sx = innerWidth / 2, sy = innerHeight / 2;
    if (ovOn() && window.__world) { const a = aimWorld(G); scr.set(a.x, 0.05, a.z).project(window.__world.camera); sx = (scr.x * 0.5 + 0.5) * innerWidth; sy = (-scr.y * 0.5 + 0.5) * innerHeight; }
    ring.hidden = ringLb.hidden = false;
    ring.style.left = ringLb.style.left = sx + 'px'; ring.style.top = ringLb.style.top = sy + 'px'; ring.style.setProperty('--p', p);
    ringLb.textContent = `${TYPE_LABEL[type] || 'HIT'} ${Math.round(p * 100)}%${q ? ' · ' + q : ''}`;
    if (!s) { pred.visible = false; return; }
    const v = humanShot(s, side, type, p, myAz(G), 'GOOD', fatigue(L.stam), P.y > 0.15, s.x), r = simulate(s.x, s.y, s.z, v.vx, v.vy, v.vz), d = side * r.z;
    const ok = r.netY !== null && r.netY >= NET_H && Math.abs(r.x) <= HALF_W && Math.abs(r.z) <= HALF_L && d < 0 && (!serve || d < -SSL);
    pred.visible = true; pred.position.set(r.x + CX, 0.06, r.z + CZ); pred.material.color.set(ok ? '#2bd35f' : '#ff4a4a');
  }
  // 매 프레임: 스윙 창 안에서 셔틀이 리치에 들어오면 친다
  function myFrame(dt, G) {
    if (L.chg) { L.chg.t += dt; const k = modType(); if (k !== 'auto') L.chg.k = k; } // 누르는 중에 Shift·Q·X 를 바꿔도 된다(원작)
    chargeUi(G);
    L.lungeCd -= dt; L.lungeHold -= dt; L.sprintCd -= dt; L.sprint -= dt;
    if (L.lunge > 0) { L.lunge -= dt; P.x += L.ldx * 9.2 * dt; P.z += L.ldz * 9.2 * dt; }
    const spNow = P.moving ? (L.sprint > 0 ? 1.35 : 1) : 0;
    L.stam = clamp(L.stam + (spNow ? -spNow * 3 * dt : 7 * dt), 0, 100);
    if (!L.win) return;
    L.win.t += dt;
    if (G.phase === 'play' && S.fl && G.f && G.f.by !== me.uid && L.win.t >= 0.025) {
      const t = now() - S.ft, s = at_(S.fl, t), sh = shoulder(), side = sideZ(G, me.uid);
      const R = REACH + (L.lungeHold > 0 ? 0.35 : 0), d = Math.hypot(s.x - sh.x, s.y - sh.y, s.z - sh.z);
      if (d <= R && side * (s.z - CZ) > -0.1 && s.y > 0.05 && t < S.fl.T) {
        const f = -side * (s.z - P.z), q = f < -0.05 ? 'LATE' : d > 1.75 ? 'STRETCH' : d <= 1.25 ? 'PERFECT' : 'GOOD';
        const p = L.win.p, k = L.win.k; L.win = null;
        L.stam = Math.max(0, L.stam - (k === 'smash' ? 7 : 2.5));
        A.send({ a: 'hit', fid: S.fid, ts: r3(t), p: r3(p), k, q, az: r3(myAz(G)), j: P.y > 0.15 ? 1 : 0, st: Math.round(L.stam), x: r3(P.x), z: r3(P.z) });
        return;
      }
    }
    if (L.win.t > 0.34) L.win = null;
  }

  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const game = {
    init(G) { const s = Math.random() < 0.5 ? G.red : G.blue; Object.assign(G, { server: s, phase: 'check', f: null, rally: 0 }); G.msg = { id: Date.now(), t: `${G.names[s]} serves` }; H.at = now() + 1.0; },
    initSolo(G) { Object.assign(G, { server: 'm', phase: 'point', f: null, rally: 0, best: 0 }); G.msg = { id: Date.now(), t: 'Practice' }; H.at = now() + 1.4; },
    spot(G, uid) { return homeOf(G, uid, !G.solo && G.server === uid); },
    area(G, A2) {
      const s = sideZ(G, A2.me.uid), x0 = CX - BD.w / 2 - 0.6, x1 = CX + BD.w / 2 + 0.6;
      return s < 0 ? { x0: BD.fence.x0 + 0.6, x1, z0: BD.fence.z0 + 0.6, z1: CZ - 0.45 } : { x0: BD.fence.x0 + 0.6, x1, z0: CZ + 0.45, z1: BD.fence.z1 - 0.6 };
    },
    state(G, prev) {
      if (G.f && G.f.id !== S.fid) { S.fid = G.f.id; S.fl = flight(G.f.p0, G.f.v0); S.ft = now(); L.win = null; }
      if (!G.f) S.fl = null;
      if (G.q && (!prev || !prev.q || prev.q.id !== G.q.id) && G.q.uid === me.uid) A.say(G.q.t);
    },
    input(uid, m, G) { if (m.a === 'hit' || m.a === 'serve') hostHit(G, uid, m); },
    hostStep(dt, G) {
      if (G.phase === 'check' && now() > H.at) { G.phase = 'serve'; A.push(); }
      else if (G.phase === 'point' && now() > H.at) {
        if (G.solo) { G.phase = 'play'; machineFeed(G); A.push(); }
        else { G.phase = 'serve'; G.f = null; A.push(); }
      } else if (G.phase === 'play' && S.fl && now() - S.ft >= S.fl.T + 0.2) judge(G); // 0.2초: 상대 타구가 오는 지연 여유
    },
    frame(dt, G) {
      ovNow = ovSeen; ovSeen = false;
      if (A.mine) myFrame(dt, G); else hideRing();
      reticle.visible = !!(A.mine && ovOn() && (G.phase === 'play' || G.phase === 'serve'));
      if (reticle.visible) { const a = aimWorld(G); reticle.position.set(a.x, 0.06, a.z); }
      machine.position.set(G.solo ? CX : CX + 2.2, 0, G.solo ? CZ + machineSide(G) * 6.9 : MACHINE.z + 0.4);
      machine.rotation.y = G.solo && machineSide(G) < 0 ? 0 : Math.PI;
      shuttle.visible = true;
      if (G.phase === 'serve' && G.server && G.server !== 'm') {
        const av = avatarOf(G.server); if (av) { av.g.updateMatrixWorld(); av.handL.getWorldPosition(tmp); shuttle.position.copy(tmp).add(new THREE.Vector3(0, 0.08, 0)); shuttle.quaternion.identity(); }
      } else if (S.fl) {
        const t = now() - S.ft, p = at_(S.fl, t), q = at_(S.fl, t + 0.02);
        shuttle.position.copy(p);
        const dir = q.sub(p); if (dir.lengthSq() > 1e-8) shuttle.quaternion.setFromUnitVectors(up, dir.normalize().negate());
      } else if (G.solo) shuttle.position.copy(machinePos(G));
      else shuttle.visible = false;
    },
    dress(G, on) { for (const [u, c] of [[G.red, RED], [G.blue, BLUE]]) if (u) avatarOf(u)?.setGear(on ? 'racket' : null, c); },
    ended() { shuttle.visible = false; S.fl = null; L.chg = null; L.win = null; ui.gauge.hidden = true; hideRing(); reticle.visible = false; machine.position.set(MACHINE.x + 2.2, 0, MACHINE.z + 0.4); machine.rotation.y = Math.PI; },
    score(G) {
      if (G.solo) { const u = G.red || G.blue; return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.rally || 0}</b><small>Rally · best ${G.best || 0} · waiting for a player</small>`; }
      const dot = (u) => (G.server === u && G.phase !== 'over' ? '<i class="bb-dot bd"></i>' : '');
      return `<span class="bb-team" style="--c:${RED}">${dot(G.red)}${esc(G.names[G.red])}</span><b>${G.score[G.red]}</b><span class="bb-sep">:</span><b>${G.score[G.blue]}</b><span class="bb-team" style="--c:${BLUE}">${esc(G.names[G.blue])}${dot(G.blue)}</span><small>${G.phase === 'over' ? 'Final' : 'First to 11'}</small>`;
    },
    face(G) { if (!ovOn()) return null; const a = aimWorld(G); return Math.atan2(a.x - P.x, a.z - P.z); },
    hint(G) { return G.phase === 'serve' && G.server === me.uid ? 'Hold F  Charge, release to serve' : 'Hold F Charge · release Swing   +Shift Spike   +Q Lift   +X Drop   Space×2 Lunge   R Sprint'; },
    pose() { return L.chg ? 'racketUp' : 'racket'; },
    swing() { return L.sw; },
    speed() { return 1.12 * (L.sprint > 0 ? 1.35 : 1) * fatigue(L.stam); },
  };
  const arena = createArena({
    key: 'bd', title: 'Badminton', ...ctx,
    pads: BD.pads, padObjs: ctx.built.pads, padR: BD.padR,
    exits: [-1, 1].map((s, i) => ({ x: BD.fence.x0 + 0.7, z: CZ + s * 4.5, door: ctx.built.doors[i], out: { x: BD.fence.x0 - 1.3, z: CZ + s * 4.5, ry: -Math.PI / 2 } })),
    area: { x0: BD.fence.x0 + 0.6, x1: BD.fence.x1 - 0.6, z0: BD.fence.z0 + 0.6, z1: BD.fence.z1 - 0.6 }, cam: BD.fence,
    center: { x: CX, z: CZ }, game,
  });
  A = arena.A;
  return Object.assign(arena, {
    press, release, cancel() { L.chg = null; hideRing(); }, cross: () => !!A.mine,
    // 원작 VIEWS[0] 'Court': pos [x*0.25, 8f, 12.2f], look [x*0.08, 0, -0.4], fov 42 (f = 화면이 좁을수록 멀리)
    overhead() {
      const G = A.G; if (!A.mine || !G) return null;
      ovSeen = true; ovNow = true;
      const s = sideZ(G, me.uid), f = clamp(1.78 / (innerWidth / innerHeight), 1, 2.4), dx = P.x - CX;
      return { yaw: s > 0 ? Math.PI : 0, fov: 42, pos: [CX + dx * 0.25, 8 * f, CZ + s * 12.2 * f], look: [CX + dx * 0.08, 0, CZ - s * 0.4] };
    },
    aim(dyaw, dpitch) { AIM.x = clamp(AIM.x - dyaw * 5, -3.4, 3.4); AIM.d = clamp(AIM.d + dpitch * 5, 0.3, 7.2); },
    sit() { if (!A.mine) return false; if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) liftNext = !liftNext; return true; }, sitUp: () => !!A.mine, jump,
    shuttle: () => (S.fl ? { p: at_(S.fl, now() - S.ft), q: at_(S.fl, now() - S.ft + 0.05), land: S.fl.land, left: S.fl.T - (now() - S.ft) } : null),
    labels: () => ({ hit: A.G && A.G.phase === 'serve' && A.G.server === me.uid ? 'Serve' : 'Swing', sit: liftNext ? 'Lift on' : 'Lift', ready: !!S.fl && A.G && A.G.f && A.G.f.by !== me.uid }),
  });
}
