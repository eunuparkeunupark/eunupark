// 롤러코스터 둘(빨강 약 2.3km·최고 130m·48 m/s, 파랑 뒤집힌 출발 약 1.35km)과 후룹라이드(물길 약 620m, 낙하 넷).
// 길은 coasterpath.js(순수 계산)가 만들고 여기서는 모양·운행만.
// 사람이 탔을 때만 운행: amuse.js 가 넘기는 세션 시작 t0 로 B 초 탑승 대기 → RUN 초 한 바퀴 → 역 자리로 정확히 돌아옴.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { Q } from './quality.js';
import { NOW } from './daytime.js';
import { M, tex } from './bkit.js';
import { flumeSpeeds3, rideSpeeds, LANE, FLUME } from './coasterpath.js';
import { flumePts, redPts, bluePts, amSurface, POS } from './amlayout.js';
import { put, mats, rod, seatAnchor, bulbs, fontTex, LOW, Rods, mergeGroup, Instancer, bucketSeat, harnessK, OPEN, runU, elapsed, timeTable } from './rides.js';
import { createSplash } from './splash.js';
import { trackFrames } from './trackframe.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UPV = V(0, 1, 0);

// 곡선 데이터: 점·누적 거리·접선·위·오른쪽. bank=false 면 위 = 세계 위(접선에 수직), true 면 힌트 또는 중력+원심
function track(raw, speedsFn, bank) {
  const n = raw.length, P = raw.map((p) => V(p.x, p.y, p.z)), s = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) s[i + 1] = s[i] + P[i].distanceTo(P[(i + 1) % n]);
  const v = speedsFn(raw, s[n] / n);
  const T = P.map((_, i) => P[(i + 1) % n].clone().sub(P[(i - 1 + n) % n]).normalize());
  const F = trackFrames(raw, v, bank); // 롤 각 방식(trackframe.js): 뒤집혀도 꼬이지 않음
  const U = F.U.map((u) => V(...u)), R = F.R.map((r) => V(...r));
  const tab = timeTable(s, v);
  const mt = new THREE.Matrix4(), tq = V(0, 0, 0), uq = V(0, 0, 0), rq = V(0, 0, 0);
  // 거리 d 의 점·방향(로컬 +x 왼쪽, +y 위, +z 앞)
  const frameAt = (d, outP, outQ, outU) => {
    const L = s[n]; d = ((d % L) + L) % L; const i = tab.idx(d), j = (i + 1) % n, k = (d - s[i]) / Math.max(1e-9, s[i + 1] - s[i]);
    outP.copy(P[i]).lerp(P[j], k);
    tq.copy(T[i]).lerp(T[j], k).normalize(); uq.copy(U[i]).lerp(U[j], k); rq.copy(tq).cross(uq).normalize(); uq.copy(rq).cross(tq);
    if (outQ) { mt.makeBasis(rq.clone().negate(), uq, tq); outQ.setFromRotationMatrix(mt); }
    if (outU) outU.copy(uq);
    return outP;
  };
  return { raw, n, P, s, L: s[n], v, T, U, R, tab, frameAt, tagAt: (d) => raw[tab.idx(d)].tag };
}
// 단면(prof: [[a, b]…], a 는 A 축·b 는 B 축)을 점 목록을 따라 쓸어 만든 면
function sweep(C, A, B, prof, closedPath, closedProf, vScale = 1) {
  const n = C.length, m = prof.length, pos = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), idx = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    if (i) acc += C[i].distanceTo(C[i - 1]);
    for (let j = 0; j < m; j++) {
      const [a, b] = prof[j], o = (i * m + j) * 3;
      pos[o] = C[i].x + A[i].x * a + B[i].x * b; pos[o + 1] = C[i].y + A[i].y * a + B[i].y * b; pos[o + 2] = C[i].z + A[i].z * a + B[i].z * b;
      uv[(i * m + j) * 2] = j / Math.max(1, m - 1); uv[(i * m + j) * 2 + 1] = acc * vScale;
    }
  }
  const iN = closedPath ? n : n - 1, jN = closedProf ? m : m - 1;
  for (let i = 0; i < iN; i++) for (let j = 0; j < jN; j++) { const i2 = (i + 1) % n, j2 = (j + 1) % m, a = i * m + j, b = i2 * m + j, c = i2 * m + j2, d = i * m + j2; idx.push(a, b, d, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const circle = (r, seg) => Array.from({ length: seg }, (_, i) => [Math.cos((i / seg) * Math.PI * 2) * r, Math.sin((i / seg) * Math.PI * 2) * r]);
// 같은 성질이 이어지는 구간들(닫힌 고리, 처음·끝이 같으면 하나로)
function runsOf(n, pred) {
  const runs = []; let cur = null;
  for (let i = 0; i < n; i++) { const k = pred(i); if (!cur || cur.k !== k) { cur = { k, ix: [] }; runs.push(cur); } cur.ix.push(i); }
  if (runs.length > 1 && runs[0].k === runs[runs.length - 1].k) runs[0].ix = runs.pop().ix.concat(runs[0].ix);
  if (runs.length === 1) runs[0].closed = true;
  return runs;
}
const onPath = (x, z) => amSurface(x, z) === 'stone';
const FARV = Q.fogFar; // 선로·받침은 칸으로 쪼개되(gfx.js splitStill) 안개에 완전히 묻히는 곳까지는 보인다
const instBoxes = (scene, geo, mat, list, name) => { // list: [{p, q}]
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)), mt = new THREE.Matrix4(), one = V(1, 1, 1);
  list.forEach((o, i) => { mt.compose(o.p, o.q, o.s || one); im.setMatrixAt(i, mt); });
  im.count = list.length; im.castShadow = true; im.receiveShadow = true; im.name = name; im.userData.still = true; im.userData.far = FARV; im.computeBoundingSphere(); scene.add(im); return im;
};

// ──────────────── 롤러코스터 둘(같은 빌더) ────────────────
// 두 코스터는 입구 남쪽 한 역(x 163~181·z 20~62)에서 한 레일 차이로 나란히 출발(빨강 x 167 바깥·파랑 x 176 안쪽, 가운데 섬 승강장)해
// 울타리를 따라 놀이공원을 한 바퀴 돈다(빨강이 바깥 테두리, 파랑이 그 안쪽 테두리, 모서리는 같은 중심의 헬릭스).
// 빨강(co) 약 2.3km: 곡선 LSM 56 m/s → 톱햇 138m → 루프 둘 → 남동 헬릭스 → 낙하·두 번째 LSM·스파이크·루프 둘 → 북동 헬릭스 → 코르크스크루 둘·낙타등 → 북서 헬릭스
// 파랑(cb) 약 1.35km: 나서자마자 반 바퀴 돌아 머리가 땅으로 → 뒤집힌 채 LSM 34 m/s → 오름·스톨·롤 → 내려가는 헬릭스 → 롤·코브라·루프 → 헬릭스 → 매달린 구간·트리플 롤·코르크스크루
export const coaster = (add, scene) => makeCoaster(add, scene, { id: 'co', name: '롤러코스터', path: redPts, other: bluePts, lsm: { lsm: 56, lsm2: 40 }, x: LANE.redX, rail: '#e00000', spine: '#b80000', body: '#d40000', trim: '#f1c232', glow: '#ff2a2a', title: 'EP COASTER', NC: 7, B: 20, station: true });
export const coasterBlue = (add, scene) => makeCoaster(add, scene, { id: 'cb', name: '파란 코스터', path: bluePts, other: redPts, lsm: { lsm: 34 }, x: LANE.blueX, rail: '#1f5fd6', spine: '#163f94', body: '#1f5fd6', trim: '#ffffff', glow: '#4f8dff', title: 'EP INVERT', NC: 5, B: 20 });
const ISL = { x0: LANE.redX + 1.25, x1: LANE.blueX - 1.25, xc: (LANE.redX + LANE.blueX) / 2 }; // 가운데 섬 승강장
const BIG = /^(drop|loop|tophat|cork|zerog|helix|cobra|flip|dive|spin|immel|stall|roll|inv|camel)/;
function* makeCoaster(add, scene, o) {
  const m = mats(), raw = o.path();
  const K = track(raw, (P, ds) => rideSpeeds(P, ds, { lsm: o.lsm }), true);
  // 다른 코스터 길(2m 칸): 받침 기둥이 그 레일을 뚫지 않게
  const OG = new Map(); for (const p of o.other()) { const k = `${Math.round(p.x / 2)},${Math.round(p.z / 2)}`; OG.set(k, Math.min(OG.get(k) ?? 1e9, p.y)); yield; } yield;
  const clash = (x, z, top) => { const kx = Math.round(x / 2), kz = Math.round(z / 2); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const y = OG.get(`${kx + dx},${kz + dz}`); if (y != null && y < top + 1.5) return true; } return false; };
  const { n, P, U, R } = K;
  // 역: 앞 차가 출발점에서 32m 에 선다. 역 안 속도는 서서히(들어오며 멈추고, 나가며 출발)
  let iRest = 0; while (K.s[iRest] < 32) iRest++;
  const S0 = K.s[iRest];
  for (let i = 0; i < n; i++) if (raw[i].tag === 'station') { const d = K.s[i] - S0; K.v[i] = d < 0 ? Math.max(0.9, Math.min(3.2, Math.sqrt(2 * 0.3 * -d))) : Math.min(4, 0.9 + Math.sqrt(2 * 0.6 * d)); } yield;
  const tab = timeTable(K.s, K.v); K.tab = tab;
  const T0 = tab.timeAt(S0);
  const C = P.map((p, i) => p.clone().addScaledVector(U[i], -1.1)); // 레일 가운데(심장선 1.1m 아래)
  const inStation = (p) => p.x > 163 && p.x < 182 && p.z > 19 && p.z < 64;
  // ── 트랙: 레일 둘·상자 등뼈·침목·받침살 ──
  const railM = M(o.rail, { rough: 0.3, metal: 0.55, side: THREE.DoubleSide }), spineM = M(o.spine, { rough: 0.4, metal: 0.4, side: THREE.DoubleSide });
  const Rn = R.map((r) => r.clone().negate());
  for (const s of [-0.62, 0.62]) { const cs = C.map((c, i) => c.clone().addScaledVector(R[i], s)); const g = new THREE.Mesh(sweep(cs, R, U, circle(0.085, 8), true, true), railM); g.castShadow = true; g.name = 'live-rail'; g.userData.still = true; g.userData.far = FARV; scene.add(g); yield; } yield;
  const sp = C.map((c, i) => c.clone().addScaledVector(U[i], -0.58));
  { const g = new THREE.Mesh(sweep(sp, R, U, [[-0.24, -0.28], [0.24, -0.28], [0.24, 0.28], [-0.24, 0.28]], true, true), spineM); g.castShadow = true; g.receiveShadow = true; g.name = 'live-spine'; g.userData.still = true; g.userData.far = FARV; scene.add(g); }
  const ties = [], q = new THREE.Quaternion(), mt = new THREE.Matrix4(), step = LOW ? 2 : 1;
  const braceR = new Rods(m.steel, 6);
  for (let i = 0; i < n; i += step) {
    mt.makeBasis(Rn[i], U[i], K.T[i]); q.setFromRotationMatrix(mt);
    ties.push({ p: C[i].clone().addScaledVector(U[i], -0.12), q: q.clone() });
    if (i % (step * 2) === 0) for (const s of [-0.6, 0.6]) braceR.add(C[i].clone().addScaledVector(R[i], s).addScaledVector(U[i], -0.08), sp[i].clone().addScaledVector(R[i], s * 0.35), 0.035);
    yield;
  } yield;
  instBoxes(scene, new THREE.BoxGeometry(1.36, 0.1, 0.12), m.black, ties, 'live-ties');
  braceR.build(scene, 'live-braces', false, true);
  // LSM 판·브레이크 핀
  const fin = (tag, mat, name) => { const list = []; for (let i = 0; i < n; i++) if (raw[i].tag === tag) { mt.makeBasis(Rn[i], U[i], K.T[i]); list.push({ p: C[i].clone().addScaledVector(U[i], -0.3), q: new THREE.Quaternion().setFromRotationMatrix(mt) }); } instBoxes(scene, new THREE.BoxGeometry(0.05, 0.36, 0.95), mat, list, name); };
  fin('lsm', M('#dfe3e8', { rough: 0.2, metal: 0.9 }), 'live-lsm'); yield;
  fin('brake', M('#b87333', { rough: 0.3, metal: 0.8 }), 'live-brake'); fin('trim', M('#b87333', { rough: 0.3, metal: 0.8 }), 'live-trim');
  // 리프트: 체인 띠(운행 중 흐름) + 옆 계단 통로·난간
  const chainT = tex(32, 128, (x, w, h) => { x.fillStyle = '#1a1a1a'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { x.strokeStyle = '#777'; x.lineWidth = 3; x.strokeRect(8, y + 2, 16, 12); } }, [1, 1]);
  chainT.wrapT = THREE.RepeatWrapping;
  const chainM = new THREE.MeshStandardMaterial({ map: chainT, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide }); yield;
  for (const r of runsOf(n, (i) => raw[i].tag === 'lift').filter((r) => r.k)) {
    const ix = r.ix, cc = ix.map((i) => C[i].clone().addScaledVector(U[i], -0.02)), RR = ix.map((i) => R[i]), UU = ix.map((i) => U[i]);
    scene.add(put(new THREE.Mesh(sweep(cc, RR, UU, [[-0.16, 0], [0.16, 0]], false, false, 1 / 2), chainM), { name: 'live-chain' }));
    if (Math.max(...ix.map((i) => P[i].y)) < 12) continue;
    const walk = ix.map((i) => C[i].clone().addScaledVector(R[i], 1.25).addScaledVector(U[i], -0.35));
    const wg = new THREE.Mesh(sweep(walk, RR, UU, [[-0.4, 0], [0.4, 0]], false, false), M('#8a8f96', { rough: 0.6, metal: 0.5, side: THREE.DoubleSide })); yield; wg.name = 'live-catwalk'; scene.add(wg);
    const rail = ix.map((i) => C[i].clone().addScaledVector(R[i], 1.62).addScaledVector(U[i], 0.7));
    scene.add(put(new THREE.Mesh(sweep(rail, RR, UU, circle(0.035, 5), false, true), m.steel), { name: 'live-handrail' }));
  } yield;
  // ── 받침: 낮으면 기둥 하나, 높으면 A자 격자 탑, 옆으로 누운 곳은 바깥에서 비스듬히, 뒤집힌 곳은 ㄷ자(골대) 위에서 매달고,
  //    수직 구간(리프트·낙하·톱햇)은 네 기둥 격자 탑. 길·광장 위에는 세우지 않는다 ──
  const supM = M('#eeece6', { rough: 0.45, metal: 0.35 });
  const sup = new Rods(supM, 10), lat = new Rods(supM, 6), colliders = [], rects = [], feet = [];
  const foot = (x, z, r) => { colliders.push({ x, z, r }); feet.push(V(x, 0, z)); };
  const vert = (i) => Math.abs(K.T[i].y) > 0.8 && !/^loop|^immel|^dive|^cobra/.test(raw[i].tag || '');
  for (const r of runsOf(n, vert).filter((r) => r.k && r.ix.length > 12)) { // 수직 탑
    let top = 0, bi = r.ix[0]; for (const i of r.ix) if (P[i].y > top) { top = P[i].y; bi = i; } yield;
    const i0 = r.ix[Math.floor(r.ix.length / 2)], u = V(U[i0].x, 0, U[i0].z).normalize(), rh = V(R[i0].x, 0, R[i0].z).normalize();
    const c0 = sp[i0].clone().setY(0).addScaledVector(u, -1.6);
    const cs = [[-1.6, 0], [1.6, 0], [-1.6, 3.2], [1.6, 3.2]].map(([a, b]) => c0.clone().addScaledVector(rh, a).addScaledVector(u, -b));
    const H = top - 1.2;
    if (cs.some((c) => clash(c.x, c.z, H))) continue;
    for (const c of cs) { sup.add(c, c.clone().setY(H), 0.3); foot(c.x, c.z, 0.5); } yield;
    for (let y = 4; y < H; y += 6) { for (let k = 0; k < 4; k++) { const a = cs[k], b = cs[[1, 3, 0, 2][k]]; lat.add(a.clone().setY(y), b.clone().setY(y), 0.1); lat.add(a.clone().setY(y), b.clone().setY(Math.min(H, y + 6)), 0.07); } } yield;
    for (const i of r.ix) if (i % 6 === 0) lat.add(sp[i], c0.clone().setY(Math.min(H, sp[i].y)).addScaledVector(u, 0.2), 0.1); yield;
  } yield;
  for (let i = 0; i < n; i += 5) {
    const c = C[i], u = U[i], bot = c.clone().addScaledVector(u, -0.9);
    if (inStation(c) || vert(i)) continue;
    if (u.y > 0.55) {
      if (bot.y < 0.9) continue;
      const h = bot.y;
      if (onPath(bot.x, bot.z) || clash(bot.x, bot.z, h)) continue;
      if (h < 16) { sup.add(V(bot.x, 0, bot.z), bot, 0.3); foot(bot.x, bot.z, 0.45); continue; }
      if (i % 10) continue; // 높은 격자 탑은 10m 마다
      const rh = V(R[i].x, 0, R[i].z).normalize(), spr = 1.6 + h * 0.07;
      const a = V(bot.x, 0, bot.z).addScaledVector(rh, -spr), b = V(bot.x, 0, bot.z).addScaledVector(rh, spr);
      if (onPath(a.x, a.z) || onPath(b.x, b.z) || clash(a.x, a.z, h * 0.3) || clash(b.x, b.z, h * 0.3) || clash((a.x + bot.x) / 2, (a.z + bot.z) / 2, h * 0.6) || clash((b.x + bot.x) / 2, (b.z + bot.z) / 2, h * 0.6)) continue;
      const ta = bot.clone().addScaledVector(rh, -0.45), tb = bot.clone().addScaledVector(rh, 0.45);
      sup.add(a, ta, 0.34); sup.add(b, tb, 0.34); foot(a.x, a.z, 0.5); foot(b.x, b.z, 0.5);
      let prevL = null, prevR = null;
      for (let y = 5; y < h - 2; y += 6.5) { const f = y / h, la = a.clone().lerp(ta, f), lb = b.clone().lerp(tb, f); lat.add(la, lb, 0.12); if (prevL) { lat.add(prevL, lb, 0.08); lat.add(prevR, la, 0.08); } prevL = la; prevR = lb; }
    } else if (u.y > -0.25) { // 옆으로 누운 곳(루프 옆면·롤): 바깥(-위) 쪽 땅에서
      const out = V(-u.x, 0, -u.z); if (out.lengthSq() < 0.05) continue; out.normalize();
      const g = V(bot.x, 0, bot.z).addScaledVector(out, Math.min(7, Math.max(0, bot.y) * 0.35));
      if (onPath(g.x, g.z) || bot.y < 0.6 || clash(g.x, g.z, bot.y) || clash((g.x + bot.x) / 2, (g.z + bot.z) / 2, bot.y)) continue;
      sup.add(g, bot, 0.3); foot(g.x, g.z, 0.45);
    } else { // 뒤집힌 곳: 등뼈가 위 → 양옆 기둥 + 가로대에서 매단다(밑으로 열차가 지나감)
      if (i % 10 && bot.y > 14) continue;
      const rh = V(R[i].x, 0, R[i].z).normalize(), y = bot.y + 0.7, spr = 2.3;
      const a = V(bot.x, 0, bot.z).addScaledVector(rh, -spr), b = V(bot.x, 0, bot.z).addScaledVector(rh, spr);
      if (onPath(a.x, a.z) || onPath(b.x, b.z) || clash(a.x, a.z, y) || clash(b.x, b.z, y)) continue;
      sup.add(a, a.clone().setY(y), 0.28); sup.add(b, b.clone().setY(y), 0.28); sup.add(a.clone().setY(y), b.clone().setY(y), 0.24);
      lat.add(V(bot.x, y, bot.z), bot, 0.14); foot(a.x, a.z, 0.45); foot(b.x, b.z, 0.45);
    } yield;
  } yield;
  sup.build(scene, 'live-supports', true, true); lat.build(scene, 'live-lattice', true, true);
  const footG = new THREE.CylinderGeometry(0.55, 0.65, 0.3, 10); instBoxes(scene, footG, m.conc, feet.map((p) => ({ p: p.clone().setY(0.15), q: new THREE.Quaternion() })), 'live-footings');
  // 낮은 트랙은 걸어서 못 지나간다(뒤집혀 매달린 열차 밑도)
  for (let i = 0; i < n; i += 2) { const c = C[i], low = U[i].y < -0.3 ? P[i].y - 1.6 : c.y; if (low < 2.4 && !inStation(c)) colliders.push({ x: c.x, z: c.z, r: 1.1 }); yield; } yield;
  // ── 역: 두 코스터가 함께 쓰는 검은 건물 하나(빨강이 지을 때만), 이름 간판은 각자 ──
  if (o.station) yield* dualStation(add, scene, colliders, rects, m);
  const sign = fontTex(1024, 192, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.font = '800 150px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = o.glow; x.shadowBlur = 24; x.fillText(o.title, w / 2, h / 2 + 8); x.fillText(o.title, w / 2, h / 2 + 8); });
  const sgM = new THREE.MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false, depthWrite: false });
  const SZ = o.station ? 32 : 52; yield; // 동쪽 면(놀이공원 안쪽)에 둘을 나란히
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.2), sgM); sg.position.set(182.95, 8.9, SZ); sg.rotation.y = Math.PI / 2; sg.name = 'live-cosign'; scene.add(sg);
  // ── 열차: NC 량 × 4자리(버킷 의자·머리 받침·어깨 하네스) ──
  const NC = o.NC, CAR = 2.7, bodyM = M(o.body, { rough: 0.28, metal: 0.45 }), trimM = M(o.trim, { rough: 0.3, metal: 0.7 }), wheelM = M('#2a2a2a', { metal: 0.6, rough: 0.4 }), chas = M('#3a3d42', { metal: 0.6, rough: 0.4 });
  const SEATS = [[0.4, 0.5], [-0.4, 0.5], [0.4, -0.6], [-0.4, -0.6]];
  const carProto = (front) => {
    const g = new THREE.Group();
    g.add(put(mk(new THREE.BoxGeometry(1.5, 0.14, 2.5), bodyM), { position: V(0, 0.34, 0) }));
    for (const s of [-1, 1]) { g.add(put(mk(new THREE.BoxGeometry(0.1, 0.55, 2.5), bodyM), { position: V(s * 0.78, 0.62, 0) })); g.add(put(mk(new THREE.BoxGeometry(0.12, 0.06, 2.52), trimM), { position: V(s * 0.79, 0.9, 0) })); }
    g.add(put(mk(new THREE.BoxGeometry(0.5, 0.26, 2.3), chas), { position: V(0, 0.14, 0) }));
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.9, 0.9]) { const w = mk(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 12), wheelM); w.rotation.z = Math.PI / 2; w.position.set(sx, 0.16, sz); g.add(w); const w2 = mk(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 10), wheelM); w2.rotation.z = Math.PI / 2; w2.position.set(sx, -0.14, sz); g.add(w2); }
    if (front) {
      const nose = mk(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bodyM); nose.scale.set(0.8, 0.55, 0.9); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.5, 1.25); g.add(nose);
      g.add(put(mk(new THREE.BoxGeometry(1.5, 0.5, 0.1), bodyM), { position: V(0, 0.7, 1.22) }));
      for (const sx of [-0.4, 0.4]) g.add(put(new THREE.Mesh(new THREE.CircleGeometry(0.12, 14), new THREE.MeshBasicMaterial({ color: '#fff6d0', toneMapped: false })), { position: V(sx, 0.62, 2.16) }));
    } else g.add(put(mk(new THREE.BoxGeometry(1.5, 0.5, 0.1), bodyM), { position: V(0, 0.62, 1.22) }));
    for (const [sx, sz] of SEATS) { const sg2 = new THREE.Group(); sg2.position.set(sx, 0.75, sz); g.add(sg2); const s = bucketSeat(sg2, m, { foot: false }); s.g.remove(s.harness); }
    return mergeGroup(g, 'car');
  };
  const harnessProto = (() => { const tmpG = new THREE.Group(); const s = bucketSeat(tmpG, m, { foot: false }); const h = s.harness; s.g.remove(h); h.position.set(0, 0, 0); const wrap = new THREE.Group(); wrap.add(h); return mergeGroup(wrap, 'harness'); })(); yield;
  const protoF = carProto(true), protoC = carProto(false);
  const cars = [], seats = [], harness = [], inst = new Instancer('live-cars');
  for (let c = 0; c < NC; c++) {
    const g = new THREE.Group(); g.name = 'live-car'; scene.add(g); inst.add(c ? protoC : protoF, g);
    for (const [sx, sz] of SEATS) {
      const h = new THREE.Object3D(); h.position.set(sx, 0.75 + 0.96, sz - 0.2); g.add(h); harness.push(h); inst.add(harnessProto, h);
      seats.push(seatAnchor(g, sx, 0.75, sz + 0.02, 0));
    }
    cars.push(g);
    yield;
  } yield;
  inst.build(scene);
  const fP = V(0, 0, 0), fU = V(0, 0, 0);
  const out = { id: o.id, name: o.name, seats, center: { x: o.x, z: 42 }, B: o.B, RUN: tab.total, colliders, rects, K, TOP: Math.max(...P.map((p) => p.y)), VMAX: Math.max(...K.v) };
  const front = (now, t0) => { const u = runU(out, now, t0); return u == null ? S0 : tab.sAt(T0 + u); };
  out.front = front;
  let lastTag = '', chainAcc = 0, rumble = null, chainOff = 0;
  Object.assign(out, {
    pose(now, t0) {
      const f = front(now, t0);
      cars.forEach((g, c) => { K.frameAt(f - 1.35 - c * CAR, g.position, g.quaternion, fU); g.position.addScaledVector(fU, -1.1); });
      const k = harnessK(out, now, t0); for (const h of harness) h.rotation.x = OPEN * (1 - k);
      inst.sync();
    },
    update(now, dt, cam, snd, riding, t0) {
      sgM.opacity = 0.55 + 0.45 * NOW.lamp;
      const run = runU(out, now, t0) != null, f = front(now, t0), tag = K.tagAt(f) || '', v = run ? tab.vAt(f) : 0;
      K.frameAt(f, fP); const d = cam.distanceTo(fP);
      if (run && tag === 'lift') { chainOff -= dt * 2; chainT.offset.y = chainOff; }
      if (snd) {
        if (run && tag === 'lift' && d < 90 && (chainAcc += dt) > 0.22) { chainAcc = 0; snd.chain?.(fP.x, fP.y, fP.z, riding ? 1.6 : 1.1); }
        if (snd.rumble) { rumble ||= snd.rumble(); rumble?.set(fP.x, fP.y, fP.z, !run ? 0 : riding ? Math.min(1, v / 30) : d < 150 ? Math.min(0.8, v / 38) * (1 - d / 150) : 0); }
        if (run && tag !== lastTag) {
          if (tag === 'lsm' && d < 200) snd.launch?.(fP.x, fP.y, fP.z, 2.4);
          if (BIG.test(tag) && v > 8 && d < 200) snd.screams?.(fP.x, fP.y, fP.z, 5, riding ? 1.3 : 0.9);
        }
      }
      lastTag = run ? tag : '';
    },
    pick(taken) { for (let i = 0; i < seats.length; i++) if (!taken(i)) return i; return null; },
    exit(i) { const c = i >> 2; K.frameAt(S0 - 1.35 - c * CAR, fP); return { x: ISL.xc + (o.x < ISL.xc ? -0.9 : 0.9), z: Math.max(14.5, Math.min(58, fP.z)), ry: Math.PI }; }, // 섬 승강장 위, 나가는 계단(북쪽) 쪽을 보고
    arms(i, now, t0) { const f = front(now, t0), tag = K.tagAt(f) || ''; if (runU(out, now, t0) == null) return 'ride'; return tab.vAt(f) > 22 || /^(drop|tophat|flip|inv|spin)/.test(tag) ? 'rideUp' : 'ride'; },
  });
  return out;
}

// 두 코스터 역(입구 남쪽 z 20~62): 서쪽 벽·지붕·동쪽 기둥과 간판 띠, 빨강(x 167)·파랑(x 176) 레일 사이 가운데 섬 승강장(높이 1m),
// 북쪽 끝 계단으로 올라가 자기 열차 옆에서 Shift. 레일 칸은 걸어 들어갈 수 없다(rects).
function* dualStation(add, scene, colliders, rects, m) {
  const st = new THREE.Group(); add(st);
  const blk = M('#141518', { rough: 0.6 }), floorM = M('#5b5f66', { rough: 0.7 }), redM = M('#d40000', { rough: 0.4 }), bluM = M('#1f5fd6', { rough: 0.4 });
  const Z0 = 20, Z1 = 63, ZC = (Z0 + Z1) / 2, ZL = Z1 - Z0;
  st.add(put(mk(new THREE.BoxGeometry(0.4, 7, ZL), blk), { position: V(163.2, 3.5, ZC) }));
  st.add(put(mk(new THREE.BoxGeometry(19.6, 0.45, ZL + 0.4), blk), { position: V(172.6, 7.0, ZC) }));
  st.add(put(mk(new THREE.BoxGeometry(19.7, 0.9, ZL / 2 + 0.05), redM), { position: V(172.6, 6.4, Z0 + ZL / 4) })); yield;
  st.add(put(mk(new THREE.BoxGeometry(19.7, 0.9, ZL / 2 + 0.05), bluM), { position: V(172.6, 6.4, Z1 - ZL / 4) }));
  for (const z of [Z0, Z1]) { st.add(put(mk(new THREE.BoxGeometry(19.6, 1.6, 0.4), blk), { position: V(172.6, 5.4, z) })); yield; } yield;
  for (let z = Z0 + 0.4; z <= Z1; z += 7.1) { st.add(put(mk(new THREE.BoxGeometry(0.35, 6.8, 0.35), blk), { position: V(182.2, 3.4, z) })); colliders.push({ x: 182.2, z, r: 0.3 }); yield; } yield;
  st.add(put(mk(new THREE.BoxGeometry(0.3, 2.9, ZL), blk), { position: V(182.7, 8.9, ZC) }));
  // 가운데 섬 승강장 + 노란 안전선 + 출발 게이트(양쪽) + 북쪽 계단
  const w = ISL.x1 - ISL.x0;
  st.add(put(mk(new THREE.BoxGeometry(w, 1.0, 62 - 13), floorM), { position: V(ISL.xc, 0.5, (13 + 62) / 2) }));
  st.add(put(mk(new THREE.BoxGeometry(w + 0.1, 0.04, 62 - 13), M('#71767d', { rough: 0.8 })), { position: V(ISL.xc, 1.02, (13 + 62) / 2) }));
  const yel = M('#f1c232', { rough: 0.5 }), gateM = M('#9aa1a7', { metal: 0.8, rough: 0.3 });
  for (const sx of [ISL.x0 + 0.25, ISL.x1 - 0.25]) {
    st.add(put(mk(new THREE.BoxGeometry(0.14, 0.03, 62 - 13), yel), { position: V(sx, 1.05, (13 + 62) / 2) }));
    for (let z = 25; z <= 60; z += 1.35) st.add(put(mk(new THREE.BoxGeometry(0.05, 1.0, 1.0), gateM), { position: V(sx + (sx < ISL.xc ? -0.2 : 0.2), 1.55, z) }));
    yield;
  } yield;
  for (let k = 0; k < 4; k++) { st.add(put(mk(new THREE.BoxGeometry(w - 0.7, 0.25 * (k + 1), 1.25), m.conc), { position: V(ISL.xc, 0.125 * (k + 1), 8.6 + k * 1.25) })); yield; } yield;
  for (const sx of [ISL.x0 + 0.4, ISL.x1 - 0.4]) { rod(st, V(sx, 0.9, 8.2), V(sx, 1.9, 13), 0.035, m.steel, 6); rod(st, V(sx, 0, 8.2), V(sx, 0.9, 8.2), 0.035, m.steel, 6); yield; } yield;
  st.add(put(mk(new THREE.BoxGeometry(2.2, 2.6, 2.4), M('#222', { rough: 0.4 })), { position: V(ISL.xc, 2.3, 61) })); // 조작 부스
  st.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), m.glass), { position: V(ISL.xc, 2.8, 59.78), rotation: new THREE.Euler(0, Math.PI, 0) }));
  colliders.push({ x: ISL.xc, z: 61, r: 1.3 });
  // 레일 칸(서쪽 벽~섬, 섬~동쪽 기둥)은 못 들어감
  rects.push({ x0: 163, x1: ISL.x0 - 0.02, z0: Z0 - 1, z1: Z1 + 0.5 }, { x0: ISL.x1 + 0.02, x1: 182.4, z0: Z0 - 1, z1: Z1 + 0.5 });
  const stl = []; for (let z = Z0 + 0.5; z <= Z1 - 0.5; z += 1.2) stl.push(V(182.9, 5.95, z)); yield; for (let x = 164; x <= 182; x += 1.2) { stl.push(V(x, 5.95, Z0 - 0.25), V(x, 5.95, Z1 + 0.25)); yield; } yield;
  const stLights = bulbs(stl, 0.5, '#ffe2a0'); stLights.name = 'live-stlights'; scene.add(stLights);
}

// ──────────────── 후룹라이드 ────────────────
// 동쪽 새 땅의 물길 약 620m(coasterpath.js flumePath3): 리프트 셋(8·23·34m), 낙하 넷(8·12·내려가며 도는 헬릭스·34m 급낙하), 물은 7.5 m/s 로 흐름.
// 배 8척 × 4자리. 배마다 따로 운행: 탄 사람이 있는 배만 B 초 뒤 출발, 한 번에 한 척만 타는 중(가득 차면 다음 배).
// 바닥 물길에서는 늘 뱃머리 물보라, 낙하마다 물보라(마지막이 가장 큼) + 탄 배·가까운 사람은 젖고 내리면 털기.
export function* flume(add, scene) {
  const m = mats(), F = flumePts(), raw = F.pts, WY = F.W;
  const K = track(raw, (P, ds) => flumeSpeeds3(P, ds), false);
  const { n, P, U, R, tab } = K;
  const low = (i) => ['station', 'water', 'tunnel', 'splash'].includes(raw[i].tag);
  const g = new THREE.Group(); add(g);
  const waterT = tex(128, 256, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#d8f3ff'); gr.addColorStop(0.12, '#4fb0e0'); gr.addColorStop(0.5, '#2f8fcf'); gr.addColorStop(0.88, '#4fb0e0'); gr.addColorStop(1, '#d8f3ff'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(255,255,255,${0.12 + Math.random() * 0.3})`; x.lineWidth = 1.5 + Math.random() * 2; const y = Math.random() * h, xx = Math.random() * w; x.beginPath(); x.moveTo(xx, y); x.quadraticCurveTo(xx + 8, y + 5, xx + 18, y); x.stroke(); }
  }, [1, 1]); yield;
  waterT.wrapS = waterT.wrapT = THREE.RepeatWrapping;
  const waterM = new THREE.MeshStandardMaterial({ map: waterT, color: '#bfe9ff', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  const wallM = M('#cfc7b8', { rough: 0.85, side: THREE.DoubleSide }), capM = M('#ece6da', { rough: 0.7, side: THREE.DoubleSide }), troughM = M('#0b5394', { rough: 0.35, metal: 0.25, side: THREE.DoubleSide });
  const Rh = R.map((r) => V(r.x, 0, r.z).normalize());
  const colliders = [], rects = []; yield;
  const supR = new Rods(m.white, 8);
  for (const run of runsOf(n, low)) {
    const ix = run.closed ? run.ix : run.ix.concat([(run.ix[run.ix.length - 1] + 1) % n]), closed = !!run.closed;
    const CC = ix.map((i) => P[i]), RR = ix.map((i) => (run.k ? Rh[i] : R[i])), UU = ix.map((i) => (run.k ? UPV : U[i]));
    if (run.k) { // 바닥 물길: 물 + 콘크리트 벽 + 갓돌
      const half = (i) => (raw[i].tag === 'splash' ? 2.5 : 1.45);
      const Wp = ix.map((i) => [-half(i), half(i)]);
      const water = new THREE.Mesh(sweepVar(CC, RR, ix.map((i) => [[-half(i), -0.02], [half(i), -0.02]]), closed, 0.12), waterM); water.name = 'live-water'; water.receiveShadow = true; scene.add(water);
      for (const s of [-1, 1]) {
        g.add(mk(sweepVar(CC, RR, ix.map((i, k) => [[s * (Wp[k][1] + 0.05), -0.95], [s * (Wp[k][1] + 0.05), 0.5]]), closed), wallM));
        g.add(mk(sweepVar(CC, RR, ix.map((i, k) => [[s * (Wp[k][1] + 0.02), 0.5], [s * (Wp[k][1] + 0.4), 0.5]]), closed), capM));
        g.add(mk(sweepVar(CC, RR, ix.map((i, k) => [[s * (Wp[k][1] + 0.4), 0.5], [s * (Wp[k][1] + 0.4), -0.6]]), closed), wallM));
      }
      for (let k = 0; k < ix.length; k += 3) { const i = ix[k]; colliders.push({ x: P[i].x, z: P[i].z, r: (raw[i].tag === 'splash' ? 2.5 : 1.45) + 0.5 }); }
    } else { // 올라간 홈통: 파란 U 단면 + 흐르는 물 + 리프트 컨베이어 + 흰 기둥
      g.add(mk(sweep(CC, RR, UU, [[-1.2, 0.7], [-1.2, -0.1], [-0.98, -0.48], [0.98, -0.48], [1.2, -0.1], [1.2, 0.7]], closed, false), troughM));
      for (const s of [-1, 1]) g.add(mk(sweep(CC.map((c, k) => c.clone().addScaledVector(RR[k], s * 1.22).addScaledVector(UU[k], 0.72)), RR, UU, circle(0.06, 6), closed, true), m.white));
      const tw = new THREE.Mesh(sweep(CC, RR, UU, [[-1.05, -0.12], [1.05, -0.12]], closed, false, 0.12), waterM); tw.name = 'live-twater'; scene.add(tw);
      const lix = ix.filter((i) => raw[i].tag.startsWith('lift'));
      if (lix.length > 2) g.add(mk(sweep(lix.map((i) => P[i].clone().addScaledVector(U[i], -0.4)), lix.map((i) => R[i]), lix.map((i) => U[i]), [[-0.5, 0], [0.5, 0]], false, false), M('#2a2a2a', { rough: 0.6, side: THREE.DoubleSide })));
      for (let k = 0; k < ix.length; k += 4) {
        const i = ix[k], p = P[i]; if (p.y < 1.3) continue;
        const top = p.clone().addScaledVector(U[i], -0.5);
        for (const s of [-1, 1]) { const b = top.clone().addScaledVector(Rh[i], s * 1.1); supR.add(V(b.x, 0, b.z), b, 0.13); colliders.push({ x: b.x, z: b.z, r: 0.25 }); }
        if (top.y > 2) supR.add(top.clone().addScaledVector(Rh[i], -1.1).setY(Math.max(0.6, top.y * 0.5)), top.clone().addScaledVector(Rh[i], 1.1).setY(Math.max(0.6, top.y * 0.5)), 0.07);
      }
      for (let k = 0; k < ix.length; k += 2) { const p = P[ix[k]]; if (p.y < 2.3) colliders.push({ x: p.x, z: p.z, r: 1.35 }); }
    } yield;
  } yield;
  supR.build(scene, 'live-flume-sup');
  // 터널: 바위 아치 + 위에 바위
  const rockM = M('#8a7f72', { rough: 0.95 }), rockM2 = M('#6f665b', { rough: 0.95 });
  const tun = []; for (let i = 0; i < n; i++) if (raw[i].tag === 'tunnel') tun.push(i); yield;
  if (tun.length) {
    const ix = [tun[0] - 2, ...tun, tun[tun.length - 1] + 1, tun[tun.length - 1] + 2].map((i) => (i + n) % n);
    const prof = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI; prof.push([Math.cos(a) * 2.6, -0.6 + Math.sin(a) * 3.2]); yield; }
    g.add(mk(sweep(ix.map((i) => P[i]), ix.map((i) => Rh[i]), ix.map(() => UPV), prof, false, false), M('#7a7066', { rough: 0.95, side: THREE.DoubleSide })));
    const rk = (x, y, z, s, mm) => { const geo = new THREE.IcosahedronGeometry(s, 1), pp = geo.attributes.position; for (let i = 0; i < pp.count; i++) { const f = 1 + Math.sin(pp.getX(i) * 3.1 + x) * 0.12 + Math.cos(pp.getZ(i) * 2.7 + z) * 0.12; pp.setXYZ(i, pp.getX(i) * f, pp.getY(i) * f * 0.8, pp.getZ(i) * f); } geo.computeVertexNormals(); g.add(put(mk(geo, mm), { position: V(x, y, z) })); };
    for (let q = 0; q < tun.length; q += 6) { const p = P[tun[q]]; for (let k = 0; k < 3; k++) { const a = k * 2.1 + q; rk(p.x + Math.cos(a) * 1.2, 3.0 + (k % 2) * 0.6, p.z + Math.sin(a) * 1.2, 1.3 + (k % 3) * 0.4, k % 2 ? rockM : rockM2); } yield; }
  } yield;
  // 타는 곳: 나무 데크(물길 북쪽) + 지붕 + 간판, 역은 x FLUME.x-16 ~ FLUME.x·z FLUME.z(서쪽으로 흐름)
  const wood = M('#6b4d24', { rough: 0.75 }), deck = M('#9a7448', { rough: 0.8 });
  const FX = FLUME.x - 10, FZ = FLUME.z;
  g.add(put(mk(new THREE.BoxGeometry(18, 0.14, 2.5), deck), { position: V(FX, 0.07, FZ - 3.35) }));
  for (const x of [FX - 8.5, FX - 2.8, FX + 2.8, FX + 8.5]) for (const z of [FZ - 4.4, FZ + 3.8]) { g.add(put(mk(new THREE.CylinderGeometry(0.16, 0.18, 4.4, 8), wood), { position: V(x, 2.2, z) })); colliders.push({ x, z, r: 0.25 }); } yield;
  const roofT = tex(256, 128, (x, w, h) => { x.fillStyle = '#5a3d1a'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 12) { x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, y, w, 2); } }, [6, 2]);
  const roof = mk(new THREE.CylinderGeometry(4.6, 4.6, 19.6, 3, 1, false), M('#fff', { map: roofT, rough: 0.8 })); roof.geometry.rotateZ(Math.PI / 2); roof.scale.set(1, 0.55, 1); roof.position.set(FX, 5.4, FZ); g.add(roof);
  const sign = fontTex(1024, 192, (x, w, h) => { x.fillStyle = '#0b5394'; x.fillRect(0, 0, w, h); x.strokeStyle = '#fff'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16); x.fillStyle = '#fff'; x.font = '800 118px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('LOG FLUME', w / 2, h / 2 + 6); }); yield;
  const sgm = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.5), new THREE.MeshStandardMaterial({ map: sign, roughness: 0.5, emissive: '#ffffff', emissiveMap: sign, emissiveIntensity: 0.2 })); sgm.position.set(FX, 4.1, FZ - 4.1); sgm.rotation.y = Math.PI; g.add(sgm);
  const dl = []; for (let x = FX - 9; x <= FX + 9; x += 1.1) dl.push(V(x, 4.0, FZ - 3.9)); yield; const dLights = bulbs(dl, 0.5, '#ffe2a0'); scene.add(dLights);
  // 배 8척
  const NB = 8, BL = 4.8, S0 = 10, B = 8;
  const bark = tex(256, 128, (x, w, h) => { x.fillStyle = '#6e4a28'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '40,25,10' : '150,110,70'},.35)`; x.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3); } }, [2, 1]);
  const logM = M('#fff', { map: bark, rough: 0.8, side: THREE.DoubleSide }), inM = M('#4e321c', { rough: 0.85 }), ringM = M('#c79a63', { rough: 0.7 }); yield;
  const boatProto = (() => {
    const root = new THREE.Group(), bg = new THREE.Group(); bg.position.y = 0.32; root.add(bg); // 물 위로 띄움
    const hull = new THREE.CylinderGeometry(0.82, 0.82, 3.8, 18, 1, true, -Math.PI / 2, Math.PI); hull.rotateX(Math.PI / 2);
    bg.add(put(mk(hull, logM), { position: V(0, 0.36, 0), scale: V(1, 0.9, 1) }));
    for (const z of [-1.9, 1.9]) bg.add(put(mk(new THREE.CircleGeometry(0.82, 16, Math.PI, Math.PI), logM), { position: V(0, 0.36, z), scale: V(1, 0.9, 1), rotation: new THREE.Euler(0, z < 0 ? Math.PI : 0, 0) }));
    for (const s2 of [-1, 1]) bg.add(put(mk(new THREE.CylinderGeometry(0.09, 0.09, 3.8, 8), ringM), { position: V(s2 * 0.82, 0.36, 0), rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
    const nose = mk(new THREE.ConeGeometry(0.62, 1.1, 14), logM); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.05, 2.4); nose.scale.set(1, 0.85, 1); bg.add(nose);
    bg.add(put(mk(new THREE.BoxGeometry(1.3, 0.04, 3.6), inM), { position: V(0, -0.2, 0) }));
    for (const z of [1.1, 0.4, -0.3, -1.0]) { bg.add(put(mk(new THREE.BoxGeometry(1.2, 0.1, 0.36), inM), { position: V(0, -0.05, z) })); bg.add(put(mk(new THREE.BoxGeometry(1.2, 0.4, 0.07), inM), { position: V(0, 0.15, z - 0.22) })); rod(bg, V(-0.5, 0.35, z + 0.3), V(0.5, 0.35, z + 0.3), 0.03, m.steel, 6); }
    return mergeGroup(root, 'boat');
  })(); yield;
  const boats = [], seats = [], bInst = new Instancer('live-boats');
  for (let b = 0; b < NB; b++) {
    const bg = new THREE.Group(); bg.name = 'live-boat'; scene.add(bg); bInst.add(boatProto, bg);
    for (const z of [1.1, 0.4, -0.3, -1.0]) seats.push(seatAnchor(bg, 0, 0.34, z - 0.02, 0));
    boats.push({ g: bg, last: S0, sprayT: 0 });
    yield;
  } yield;
  bInst.build(scene);
  const splash = createSplash(scene, LOW);
  // 낙하 끝(물보라 자리)과 세기: 낙하 높이 / 33
  const drops = [];
  for (let i = 0; i < n; i++) { const t = raw[i].tag, nt = raw[(i + 1) % n].tag; if (/^drop/.test(t) && nt !== t) { let j = i; while (raw[(j - 1 + n) % n].tag === t) j = (j - 1 + n) % n; const h = P[j].y - P[i].y; drops.push({ s: K.s[(i + 1) % n], i: (i + 1) % n, k: Math.min(1, Math.max(0.3, h / 33)) }); } yield; } yield;
  const T0 = tab.timeAt(S0), RUN = tab.total;
  const out = { id: 'lf', name: '후룹라이드', seats, center: { x: POS.lf.x, z: POS.lf.z }, B, RUN, multi: true, colliders, rects, K, TOP: Math.max(...P.map((p) => p.y)) - WY };
  out.groupOf = (i) => i >> 2;
  // 배 b 의 거리: 세션(ss[b] = 탄 시각) 없으면 null(쉬는 배), 타는 중이면 S0, 운행 중이면 물길 위
  const dRun = (b, now, ss) => { const t0 = ss && ss[b]; if (t0 == null) return null; const u = (now - t0) / 1000 - B; if (u < 0 || u >= RUN) return S0; return tab.sAt(T0 + u); };
  const running = (b, now, ss) => { const t0 = ss && ss[b]; if (t0 == null) return false; const u = (now - t0) / 1000 - B; return u >= 0 && u < RUN; };
  const tq = new THREE.Quaternion(), tp = V(0, 0, 0); yield;
  Object.assign(out, {
    onSplash: null,
    pose(now, ss) {
      // 역 가까이(25m 뒤~S0)에 돌아오는 배가 있으면 쉬는 배는 숨김(겹치지 않게), 아니면 쉬는 배 하나만 S0 에
      let blocked = false, shown = false;
      for (let b = 0; b < NB; b++) if (ss && ss[b] != null) { const d = dRun(b, now, ss), rel = ((d - S0) % K.L + K.L) % K.L; if (!running(b, now, ss) || rel > K.L - 25) blocked = true; }
      for (let b = 0; b < NB; b++) {
        const B2 = boats[b], d = dRun(b, now, ss);
        if (d == null) { if (blocked || shown) { B2.g.visible = false; continue; } shown = true; }
        B2.g.visible = true;
        const dd = d ?? S0; K.frameAt(dd, B2.g.position, B2.g.quaternion); if (low(tab.idx(dd))) B2.g.position.y += Math.sin(now / 500 + b) * 0.03 - 0.04;
      }
      bInst.sync();
    },
    update(now, dt, cam, snd, riding, ss) {
      waterT.offset.y -= dt * 1.4; dLights.material.opacity = 0.35 + 0.65 * NOW.lamp;
      splash.update(dt);
      for (let b = 0; b < NB; b++) {
        const B2 = boats[b];
        if (!running(b, now, ss)) { B2.last = S0; continue; }
        const d = dRun(b, now, ss), v = tab.vAt(d), i = tab.idx(d), near = cam.distanceTo(B2.g.position);
        for (const D of drops) if (B2.last < D.s && d >= D.s && d - B2.last < 40) {
          K.frameAt(D.s, tp); const t = K.T[D.i];
          if (cam.distanceTo(tp) < 180) { splash.big(tp.x, WY, tp.z, t.x, t.z, D.k, WY - 0.05); snd?.bigSplash?.(tp.x, 1, tp.z, 0.5 + D.k * 0.8); snd?.screams?.(tp.x, 2, tp.z, 4, 0.5 + D.k * 0.4); }
          out.onSplash?.(b, tp.x, tp.z, D.k);
        }
        // 뱃머리 물보라: 바닥 물길은 늘, 홈통은 빠를 때. 굽은 곳은 바깥으로 더
        if ((B2.sprayT += dt) > (LOW ? 0.12 : 0.06) && near < 70 && v > 3) {
          B2.sprayT = 0; const t = K.T[i], t2 = K.T[(i + 4) % n], curl = (t.x * t2.z - t.z * t2.x) * 6;
          if (low(i)) splash.bow(B2.g.position.x, WY, B2.g.position.z, t.x, t.z, v, Math.max(-0.8, Math.min(0.8, curl)));
          else if (v > 7) splash.bow(B2.g.position.x, B2.g.position.y + 0.2, B2.g.position.z, t.x, t.z, v * 0.6, Math.max(-0.8, Math.min(0.8, curl)));
        }
        B2.last = d;
      }
    },
    // 한 번에 한 척만 탄다: 타는 중인 배(출발 2초 전까지)에 빈자리 → 그 자리, 없으면 쉬는 배 중 번호 작은 배
    pickMulti(taken, now, ss) {
      for (let b = 0; b < NB; b++) { const t0 = ss && ss[b]; if (t0 == null) continue; if (now - t0 < (B - 2) * 1000) { for (let k = 0; k < 4; k++) if (!taken(b * 4 + k)) return b * 4 + k; return { msg: '다음 배를 기다려 주세요' }; } }
      for (let b = 0; b < NB; b++) if (!(ss && ss[b] != null)) { let free = true; for (let k = 0; k < 4; k++) if (taken(b * 4 + k)) free = false; if (free) return b * 4; }
      return { msg: '배가 다 나갔어요, 잠깐만요' };
    },
    pick(taken) { for (let i = 0; i < seats.length; i++) if (!taken(i)) return i; return null; },
    exit(i) { K.frameAt(S0, tp); return { x: tp.x + ((i & 3) - 1.5) * 0.7, z: FLUME.z - 3.4, ry: Math.PI }; },
    arms(i, now, ss) { const d = dRun(i >> 2, now, ss); if (d == null) return 'ride'; const tag = K.tagAt(d) || ''; return /^drop|splash/.test(tag) ? 'rideUp' : 'ride'; },
  });
  return out;
}
// 점마다 단면이 다른 띠(물길 폭이 바뀌는 곳): profs[k] = [[a, b], …], a 는 오른쪽(수평)·b 는 위
function sweepVar(C, Rr, profs, closed, vScale = 1) {
  const n = C.length, m = profs[0].length, pos = new Float32Array(n * m * 3), uv = new Float32Array(n * m * 2), idx = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    if (i) acc += C[i].distanceTo(C[i - 1]);
    for (let j = 0; j < m; j++) { const [a, b] = profs[i][j], o = (i * m + j) * 3; pos[o] = C[i].x + Rr[i].x * a; pos[o + 1] = C[i].y + b; pos[o + 2] = C[i].z + Rr[i].z * a; uv[(i * m + j) * 2] = j / (m - 1); uv[(i * m + j) * 2 + 1] = acc * vScale; }
  }
  const iN = closed ? n : n - 1;
  for (let i = 0; i < iN; i++) for (let j = 0; j < m - 1; j++) { const i2 = (i + 1) % n, a = i * m + j, b = i2 * m + j, c = i2 * m + j + 1, d = i * m + j + 1; idx.push(a, b, d, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
