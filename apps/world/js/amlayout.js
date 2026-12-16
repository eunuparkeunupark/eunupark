// 놀이공원 배치(THREE 없음): 땅 모양, 기구·가게 자리, 길·광장, 그리고 공원 부품(벤치·가스등·나무·판석 길·잔디)을 까는 amuseDeco.
// map.js 가 공원 나무를 다 심은 뒤 자기 부품 함수(kit)를 넘겨 부른다 → 공원과 똑같은 벤치·가스등(밤 불빛 웅덩이 포함)·나무(흔들기·과일)·길.
import { coasterPath, flumePath } from './coasterpath.js';

export const AM = { x0: 158, x1: 390, z0: -112, z1: 112, r: 32 };
export const PASS = 7.5; // 건물 틈 통로 반폭(lots.js 'amuse' z ±11)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 둥근 사각형 밖이면 가장 가까운 안쪽 점, 안이면 null (여백 m)
export function inRR(x, z, m = 0) {
  const x0 = AM.x0 + m, x1 = AM.x1 - m, z0 = AM.z0 + m, z1 = AM.z1 - m, r = Math.max(1, AM.r - m);
  const cx = clamp(x, x0 + r, x1 - r), cz = clamp(z, z0 + r, z1 - r), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
  if (d <= r) return null;
  const k = r / d; return { x: cx + dx * k, z: cz + dz * k };
}
export const rrPath = (p, x0, z0, x1, z1, r) => { p.moveTo(x0 + r, z0); p.lineTo(x1 - r, z0); p.quadraticCurveTo(x1, z0, x1, z0 + r); p.lineTo(x1, z1 - r); p.quadraticCurveTo(x1, z1, x1 - r, z1); p.lineTo(x0 + r, z1); p.quadraticCurveTo(x0, z1, x0, z1 - r); p.lineTo(x0, z0 + r); p.quadraticCurveTo(x0, z0, x0 + r, z0); };

// 기구 자리
export const POS = {
  ca: { x: 232, z: 0 },          // 회전목마(가운데 광장)
  vk: { x: 240, z: -64 },        // 바이킹(북쪽, 동서로 흔들림)
  fw: { x: 338, z: 0 },          // 대관람차(동쪽, 바퀴 면이 서쪽 = 큰길 끝)
  dt: { x: 322, z: 66 },         // 자이로드롭(남동)
  gh: { x: 196, z: -52 },        // 귀신의 집(북서)
  bc: { x: 318, z: -62 },        // 범퍼카 자리(북동)
  co: { x: 174, z: 42 },         // 롤러코스터 역(서쪽, 입구 남쪽)
  lf: { x: 254, z: 46 },         // 후룹라이드 역
};
// 탑승 원(초록): 이 안에서 Shift
export const STATIONS = { co: { x: 180.6, z: 20.6 }, ca: { x: 232, z: -11.2 }, vk: { x: 240, z: -54.2 }, fw: { x: 328.4, z: 0 }, dt: { x: 322, z: 57.6 }, lf: { x: 262.4, z: 41.6 } };
// 가게: 카운터 앞에서 클릭
export const SHOPS = [
  { id: 'churro', x: 204, z: -7.4, item: 'churro', name: 'Churros', msg: '츄러스 나왔어요. Shift 로 한 입씩' },
  { id: 'cotton', x: 268, z: -7.4, item: 'cotton', name: 'Cotton Candy', msg: '솜사탕 나왔어요. Shift 로 한 입씩' },
  { id: 'icecream', x: 268, z: 7.4, item: 'icecream', name: 'Ice Cream', msg: '아이스크림 나왔어요. Shift 로 한 입씩' },
  { id: 'diner', x: 200, z: 13.6, item: 'corndog', name: 'Corn Dog', msg: '핫도그 나왔어요. Shift 로 한 입씩' },
  { id: 'goods', x: 214, z: -15.2, item: 'balloon', name: 'Balloon', msg: '풍선이에요. 꾹 눌러 던질 수 있어요' },
];
// 건물·포차 자리(앞면 방향 ry: 0 = 앞이 +z(남), π = 앞이 -z(북))
export const BUILD = {
  diner: { x: 200, z: 20, w: 16, d: 11, ry: Math.PI },   // 앞(카운터)이 북쪽 큰길
  goods: { x: 214, z: -21.5, w: 14, d: 10, ry: 0 },      // 앞이 남쪽 큰길
  churro: { x: 204, z: -10.6, ry: 0 }, cotton: { x: 268, z: -10.6, ry: 0 }, icecream: { x: 268, z: 10.6, ry: Math.PI },
  court: { x: 290, z: 22, r: 11 },                       // 푸드코트 광장
};
// 판석 길(중심선, 폭)
export const PATHS = [
  { w: 10, pts: [[150, 0], [184, 0], [214, 0]] },              // 입구 → 회전목마 광장
  { w: 10, pts: [[249, 0], [280, 0], [307, 0]] },              // 회전목마 → 관람차 광장
  { w: 6, pts: [[232, -16.5], [234, -34], [240, -50]] },       // → 바이킹
  { w: 5, pts: [[206, -5], [203, -24], [200, -38]] },          // → 귀신의 집(굿즈샵 서쪽)
  { w: 5, pts: [[288, -5], [300, -30], [312, -50]] },          // → 범퍼카
  { w: 5, pts: [[318, 11.5], [320, 34], [322, 53]] },          // → 자이로드롭
  { w: 6, pts: [[241, 14.5], [252, 28], [260, 38]] },          // → 후룹라이드
  { w: 4, pts: [[181, 5], [181, 14], [180.6, 22]] },           // → 롤러코스터 역
  { w: 4, pts: [[262, 5], [276, 14], [282, 18]] },             // → 푸드코트
];
// 화강암 원 광장
export const PLAZAS = [{ x: 232, z: 0, r: 17 }, { x: 318, z: 0, r: 11.5 }, { x: 290, z: 22, r: 11 }, { x: 171, z: 0, r: 10 }];

let CO = null, FL = null;
export const coasterPts = () => (CO ||= coasterPath());
export const flumePts = () => (FL ||= flumePath());

// 나무·벤치·가스등을 놓으면 안 되는 곳(여백 m)
const BUSY = [
  { x: POS.ca.x, z: POS.ca.z, r: 17 }, { x: POS.fw.x, z: 0, r: 0, rect: [328, 348, -26, 26] }, { x: POS.dt.x, z: POS.dt.z, r: 9 },
  { rect: [218, 262, -74, -52] }, { rect: [180, 212, -66, -38] }, { rect: [303, 333, -73, -51] },
  { rect: [163, 186, 20, 62] }, { rect: [190, 210, 12, 28] }, { rect: [205, 223, -28, -15] }, { rect: [197, 211, -13, -7] }, { rect: [261, 275, -13, -7] }, { rect: [261, 275, 7, 13] },
  { rect: [154, 186, -14, 14] }, // 입구 게이트·매표소
];
const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
export function amBusy(x, z, m = 0) {
  for (const b of BUSY) {
    if (b.rect) { const [x0, x1, z0, z1] = b.rect; if (x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m) return true; }
    else if (Math.hypot(x - b.x, z - b.z) < b.r + m) return true;
  }
  for (const p of PATHS) for (let i = 0; i + 1 < p.pts.length; i++) if (segD(x, z, ...p.pts[i], ...p.pts[i + 1]) < p.w / 2 + m) return true;
  for (const q of PLAZAS) if (Math.hypot(x - q.x, z - q.z) < q.r + m) return true;
  const C = coasterPts(); for (let i = 0; i < C.length; i += 2) if (Math.abs(C[i].x - x) < 6 + m && Math.abs(C[i].z - z) < 6 + m && Math.hypot(C[i].x - x, C[i].z - z) < 4.2 + m) return true;
  const F = flumePts().pts; for (let i = 0; i < F.length; i += 2) if (Math.abs(F[i].x - x) < 6 + m && Math.abs(F[i].z - z) < 6 + m && Math.hypot(F[i].x - x, F[i].z - z) < 3.6 + m) return true;
  if (F.length && x > 203 && x < 285 && z > 44 && z < 96 && Math.hypot(x - 246, z - 70) < 18 + m) return true; // 후룹 안쪽 호수·바위
  return inRR(x, z, 2.5 + m) != null;
}

// 발소리 바닥: 놀이공원 길·광장은 돌, 그 밖 놀이공원 땅은 잔디, 놀이공원 밖이면 null
export function amSurface(x, z) {
  const inPass = x > 145.5 && x < AM.x0 + 2 && Math.abs(z) < PASS + 3;
  if (!inPass && (x < AM.x0 || x > AM.x1 || z < AM.z0 || z > AM.z1 || inRR(x, z, 0))) return null;
  for (const q of PLAZAS) if (Math.hypot(x - q.x, z - q.z) < q.r) return 'stone';
  for (const p of PATHS) for (let i = 0; i + 1 < p.pts.length; i++) if (segD(x, z, ...p.pts[i], ...p.pts[i + 1]) < p.w / 2) return 'stone';
  return 'grass';
}

// kit: { bench(x,z,ry), lamp(x,z), tree(x,z,k,kind), path(pts,w), plaza(x,z,r), ground(shape), rng }
export function amuseDeco(kit) {
  const R = kit.rng;
  // 잔디 바닥(둥근 사각형) + 건물 틈 통로 잔디
  kit.ground((S) => { const s = new S.Shape(); rrPath(s, AM.x0, -AM.z1, AM.x1, -AM.z0, AM.r); return s; });
  kit.ground((S) => { const s = new S.Shape(); s.moveTo(145.6, -PASS - 3); s.lineTo(AM.x0 + 2, -PASS - 3); s.lineTo(AM.x0 + 2, PASS + 3); s.lineTo(145.6, PASS + 3); s.closePath(); return s; });
  for (const p of PATHS) kit.path(p.pts, p.w);
  for (const q of PLAZAS) kit.plaza(q.x, q.z, q.r);
  const lamps = [], benches = [];
  const okL = (x, z) => !lamps.some(([a, b]) => Math.hypot(a - x, b - z) < 7) && !inRR(x, z, 2) && !amBusy(x, z, -0.6 - 0.25) && !(Math.abs(z) < PASS + 1 && x < AM.x0 + 4);
  const lamp = (x, z) => { if (!okL(x, z)) return; lamps.push([x, z]); kit.lamp(x, z); };
  // 길가 가스등 10m 간격(양쪽 번갈아), 벤치 14m 간격(길을 바라봄)
  for (const p of PATHS) {
    const pts = p.pts; let acc = 0, k = 0, bacc = 6, bs = 1;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
      for (let d = 0; d < L; d += 1) {
        const x = ax + tx * d, z = az + tz * d;
        if ((acc += 1) >= 10) { acc = 0; const s = k++ % 2 ? 1 : -1, off = p.w / 2 + 0.55; lamp(x + nx * off * s, z + nz * off * s); }
        if ((bacc += 1) >= 14 && p.w >= 5) {
          const s = bs, off = p.w / 2 + 1.1, bx2 = x + nx * off * s, bz2 = z + nz * off * s;
          if (!amBusy(bx2, bz2, 0.4 - 0.5) && !inRR(bx2, bz2, 3) && !benches.some(([a, b]) => Math.hypot(a - bx2, b - bz2) < 6) && !lamps.some(([a, b]) => Math.hypot(a - bx2, b - bz2) < 2)) {
            bacc = 0; bs = -bs; benches.push([bx2, bz2]); kit.bench(bx2, bz2, Math.atan2(-nx * s, -nz * s));
          }
        }
      }
    }
  }
  // 광장 둘레: 가스등 + 바깥에서 가운데를 보는 벤치
  for (const q of PLAZAS) {
    const n = Math.max(6, Math.round(q.r * 0.7));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.2; lamp(q.x + Math.cos(a) * (q.r + 0.7), q.z + Math.sin(a) * (q.r + 0.7)); }
    if (q.r > 15) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = q.x + Math.cos(a) * (q.r - 1.3), z = q.z + Math.sin(a) * (q.r - 1.3); if (!PATHS.some((p) => p.pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < p.w / 2 + 3))) { benches.push([x, z]); kit.bench(x, z, Math.atan2(q.x - x, q.z - z)); } }
  }
  // 어두운 빈 곳: 가장 가까운 등이 12m 넘는 곳부터
  {
    const cand = [];
    for (let x = AM.x0 + 6; x < AM.x1 - 4; x += 4) for (let z = AM.z0 + 6; z < AM.z1 - 4; z += 4) if (!inRR(x, z, 4) && !amBusy(x, z, 0.4)) cand.push({ x, z, d: Math.min(99, ...lamps.map(([a, b]) => Math.hypot(a - x, b - z))) });
    for (let n = 0; n < 60; n++) { let best = null; for (const c of cand) if (!best || c.d > best.d) best = c; if (!best || best.d < 13) break; lamp(best.x, best.z); for (const c of cand) c.d = Math.min(c.d, Math.hypot(best.x - c.x, best.z - c.z)); }
  }
  // 나무: 울타리 안쪽 띠 + 빈 잔디 무더기(공원과 같은 종류)
  const trees = [];
  const okT = (x, z, gap) => !inRR(x, z, 2.2) && !amBusy(x, z, 1.6) && !trees.some(([a, b]) => Math.hypot(a - x, b - z) < gap) && !lamps.some(([a, b]) => Math.hypot(a - x, b - z) < 2.4) && !benches.some(([a, b]) => Math.hypot(a - x, b - z) < 3.4);
  const kinds = ['elm', 'oak', 'round', 'maple', 'cherry', 'birch', 'pine', 'poplar'];
  const tree = (x, z, k, kind) => { trees.push([x, z]); kit.tree(x, z, k, kind); };
  { // 띠: 둥근 사각형 안쪽 4.5m
    const step = 8, W = AM.x1 - AM.x0, H = AM.z1 - AM.z0, per = 2 * (W + H);
    for (let s = 0; s < per; s += step) {
      let x, z; const m = 4.5;
      if (s < W) { x = AM.x0 + s; z = AM.z0 + m; } else if (s < W + H) { x = AM.x1 - m; z = AM.z0 + (s - W); } else if (s < 2 * W + H) { x = AM.x1 - (s - W - H); z = AM.z1 - m; } else { x = AM.x0 + m; z = AM.z1 - (s - 2 * W - H); }
      const q = inRR(x, z, m); if (q) { x = q.x; z = q.z; }
      if (Math.abs(z) < PASS + 5 && x < AM.x0 + 12) continue;
      if (okT(x, z, 6)) tree(x, z, 0.85 + R() * 0.3, ['elm', 'oak', 'poplar', 'round'][Math.floor(R() * 4)]);
    }
  }
  for (let t = 0, n = 0; t < 5000 && n < 150; t++) {
    const x = AM.x0 + 8 + R() * (AM.x1 - AM.x0 - 16), z = AM.z0 + 8 + R() * (AM.z1 - AM.z0 - 16);
    const clump = Math.sin(x * 0.09) * Math.cos(z * 0.11) + Math.sin((x - z) * 0.04) * 0.6;
    if (clump < 0.15 && R() > 0.12) continue;
    if (!okT(x, z, 5)) continue;
    tree(x, z, 0.8 + R() * 0.4, kinds[Math.floor(R() * kinds.length)]); n++;
  }
  return { lamps, benches, trees };
}
