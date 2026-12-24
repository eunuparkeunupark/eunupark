// 놀이공원 배치(THREE 없음): 땅 모양, 기구·가게 자리, 길·광장, 그리고 공원 부품(벤치·가스등·나무·판석 길·잔디)을 까는 amuseDeco.
// map.js 가 공원 나무를 다 심은 뒤 자기 부품 함수(kit)를 넘겨 부른다 → 공원과 똑같은 벤치·가스등(밤 불빛 웅덩이 포함)·나무(흔들기·과일)·길.
import { redPath, bluePath, flumePath3, LANE, FLUME } from './coasterpath.js';

// 땅: 입구(x 158)에서 회전목마·대관람차가 한눈에 보이게 다시 줄인 둥근 사각형(242×224m)
export const AM = { x0: 158, x1: 400, z0: -112, z1: 112, r: 32 };
export const PASS = 7.5; // 건물 틈 통로 반폭(lots.js 'amuse' ±11)
// 놀이공원은 '놀이공원 local' 좌표(입구가 서쪽 x 158, 공원 쪽이 -x)로 만들고 세계에는 돌려서 놓는다: 공원 남쪽(스폰 뒤).
// local (x, z) → 세계 (-z, x + OZ): local +x(공원에서 멀어짐) = 세계 +z(남), local 통로 z ±PASS = 세계 x ±PASS(남쪽 줄 'amuse' 틈).
// 그룹 변환은 rotation.y = AMX.ry, position.z = OZ. amuse.js 는 API 경계에서 바꾼다(amW/amL), 안쪽은 전부 local.
export const AMX = { ry: -Math.PI / 2, oz: -30 };
export const amW = (x, z) => ({ x: -z, z: x + AMX.oz });
export const amL = (x, z) => ({ x: z - AMX.oz, z: -x });
export const amLV = (v) => { const x = v.x; v.x = v.z - AMX.oz; v.z = -x; return v; }; // 세계 Vector3 → local(제자리)
export const amRectW = (r) => ({ ...r, x0: -r.z1, x1: -r.z0, z0: r.x0 + AMX.oz, z1: r.x1 + AMX.oz });
export const amPlace = (o) => { o.rotation.y = AMX.ry; o.position.set(0, 0, AMX.oz); return o; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 둥근 사각형 밖이면 가장 가까운 안쪽 점, 안이면 null (여백 m)
export function inRR(x, z, m = 0) {
  const x0 = AM.x0 + m, x1 = AM.x1 - m, z0 = AM.z0 + m, z1 = AM.z1 - m, r = Math.max(1, AM.r - m);
  const cx = clamp(x, x0 + r, x1 - r), cz = clamp(z, z0 + r, z1 - r), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
  if (d <= r) return null;
  const k = r / d; return { x: cx + dx * k, z: cz + dz * k };
}
export const rrPath = (p, x0, z0, x1, z1, r) => { p.moveTo(x0 + r, z0); p.lineTo(x1 - r, z0); p.quadraticCurveTo(x1, z0, x1, z0 + r); p.lineTo(x1, z1 - r); p.quadraticCurveTo(x1, z1, x1 - r, z1); p.lineTo(x0 + r, z1); p.quadraticCurveTo(x0, z1, x0, z1 - r); p.lineTo(x0, z0 + r); p.quadraticCurveTo(x0, z0, x0 + r, z0); };
// 기구 자리. 두 코스터는 울타리를 따라 한 바퀴(빨강 바깥·파랑 안쪽, 역은 입구 남쪽 한 건물), 가운데 큰길(z 0)을 따라
// 입구 → 회전목마 → 대관람차(바퀴 면이 입구 쪽) → 푸드코트 → 자이로드롭. 북쪽 줄에 바이킹·범퍼카·귀신의 집, 남쪽 줄에 후룹라이드.
export const POS = {
  ca: { x: 206, z: 0 },          // 회전목마(입구 바로 앞 광장, 걸어 들어가 말 골라 타기)
  fw: { x: 270, z: 0 },          // 대관람차(큰길 가운데, 바퀴 면이 서쪽 입구를 봄)
  dt: { x: 348, z: 0 },          // 자이로드롭(큰길 끝 광장)
  vk: { x: 234, z: -52 },        // 바이킹(북쪽, 동서로 흔들림·돎)
  bc: { x: 292, z: -50 },        // 범퍼카(서쪽 입구)
  gh: { x: 336, z: -50 },        // 귀신의 집 미로(36×28m, 남쪽 가운데 입구, 동쪽 출구)
  co: { x: LANE.redX, z: 42 },   // 코스터 역(빨강 x 167·파랑 x 176, 가운데 섬 승강장)
  cb: { x: LANE.blueX, z: 42 },
  lf: { x: FLUME.x - 8, z: FLUME.z }, // 후룹라이드 역(물길 북쪽 데크)
};
// 걸어 올라가는 승강장(높이 y, 계단은 { x0,x1,z0,z1, y0→y1 을 축 ax 따라 }): amuse.ground 가 높이로 씀
export const DECKS = [
  { id: 'coaster', x0: LANE.redX + 1.25, x1: LANE.blueX - 1.25, z0: 13, z1: 62, y: 1.0 },   // 코스터 가운데 섬
  { id: 'coaster-st', x0: LANE.redX + 1.6, x1: LANE.blueX - 1.6, z0: 8, z1: 13, y0: 0, y1: 1.0, ax: 'z' }, // 북쪽 끝 계단
];
// 가게: 카운터 앞에서 클릭
export const SHOPS = [
  { id: 'churro', x: 300, z: -10.2, item: 'churro', name: 'Churros', msg: '츄러스 나왔어요. Shift 로 한 입씩' },
  { id: 'cotton', x: 312, z: -10.2, item: 'cotton', name: 'Cotton Candy', msg: '솜사탕 나왔어요. Shift 로 한 입씩' },
  { id: 'icecream', x: 306, z: 10.2, item: 'icecream', name: 'Ice Cream', msg: '아이스크림 나왔어요. Shift 로 한 입씩' },
  { id: 'diner', x: 238, z: 10.6, item: 'corndog', name: 'Corn Dog', msg: '핫도그 나왔어요. Shift 로 한 입씩' },
  { id: 'goods', x: 238, z: -10.8, item: 'balloon', name: 'Balloon', msg: '풍선이에요. 꾹 눌러 던질 수 있어요' },
];
// 건물·포차 자리(앞면 방향 ry: 0 = 앞이 +z(남), π = 앞이 -z(북))
export const BUILD = {
  diner: { x: 238, z: 17, w: 16, d: 11 },  // 앞(카운터)이 북쪽 큰길
  goods: { x: 238, z: -17, w: 14, d: 10 },  // 앞이 남쪽 큰길
  churro: { x: 300, z: -13.4, ry: 0 }, cotton: { x: 312, z: -13.4, ry: 0 }, icecream: { x: 306, z: 13.4, ry: Math.PI },
  court: { x: 306, z: 0, r: 12 },           // 푸드코트 광장(큰길이 가운데로 지남)
};
// 판석 길(중심선, 폭)
export const PATHS = [
  { w: 10, pts: [[150, 0], [190, 0]] },                         // 입구 → 회전목마 광장
  { w: 10, pts: [[222, 0], [258, 0]] },                         // → 대관람차 광장
  { w: 10, pts: [[282, 0], [294, 0]] },                         // → 푸드코트
  { w: 10, pts: [[318, 0], [336, 0]] },                         // → 자이로드롭 광장
  { w: 4, pts: [[171.5, 4.5], [171.5, 8.5]] },                  // → 코스터 승강장 계단
  { w: 5, pts: [[214, -12], [220, -30], [234, -36]] },          // 회전목마 → 바이킹 계단
  { w: 5, pts: [[262, -11], [268, -40], [276, -46]] },          // 대관람차 → 범퍼카 입구(서쪽)
  { w: 5, pts: [[316, -11], [330, -26], [336, -34]] },          // 푸드코트 → 귀신의 집 입구(남쪽)
  { w: 4, pts: [[356, -46], [362, -30], [356, -12]] },          // 귀신의 집 출구(동쪽) → 드롭 광장
  { w: 5, pts: [[300, 12], [296, 22], [292, 27]] },             // 푸드코트 → 후룹라이드 데크
];
// 화강암 원 광장
export const PLAZAS = [{ x: 206, z: 0, r: 16 }, { x: 270, z: 0, r: 12 }, { x: 306, z: 0, r: 12 }, { x: 348, z: 0, r: 12 }, { x: 171, z: 0, r: 8 }];
// 바이킹 승강장(배 양옆이 아니라 남쪽 한쪽, 높이 VK_DECK) + 남쪽으로 내려가는 계단
export const VK_DECK = 3.6;
DECKS.push(
  { id: 'viking', x0: POS.vk.x - 11, x1: POS.vk.x + 11, z0: POS.vk.z + 7.0, z1: POS.vk.z + 9.6, y: VK_DECK },
  { id: 'viking-st', x0: POS.vk.x - 2, x1: POS.vk.x + 2, z0: POS.vk.z + 9.6, z1: POS.vk.z + 16, y0: VK_DECK, y1: 0, ax: 'z' },
  { id: 'ferris', x0: POS.fw.x - 5.8, x1: POS.fw.x + 2.2, z0: POS.fw.z - 3.5, z1: POS.fw.z + 3.5, y: 0.6 },
  { id: 'ferris-st', x0: POS.fw.x - 7.2, x1: POS.fw.x - 5.8, z0: POS.fw.z - 2.2, z1: POS.fw.z + 2.2, y0: 0, y1: 0.6, ax: 'x' },
  { id: 'flume', x0: FLUME.x - 19, x1: FLUME.x - 1, z0: FLUME.z - 4.6, z1: FLUME.z - 2.1, y: 0.14 },
);
// 바닥 높이(승강장·계단), 아니면 null
export function deckAt(x, z) {
  for (const d of DECKS) {
    if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue;
    if (d.y != null) return d.y;
    const f = d.ax === 'x' ? (x - d.x0) / (d.x1 - d.x0) : (z - d.z0) / (d.z1 - d.z0);
    return d.y0 + (d.y1 - d.y0) * f;
  }
  return null;
}

let RP = null, BP = null, FL = null;
export const redPts = () => (RP ||= redPath().pts);
export const bluePts = () => (BP ||= bluePath().pts);
export const flumePts = () => (FL ||= { pts: flumePath3().pts, W: 0.6 });

// 나무·벤치·가스등을 놓으면 안 되는 곳(여백 m)
const BUSY = [
  { x: POS.ca.x, z: POS.ca.z, r: 17 }, { rect: [262, 278, -16, 16] }, { x: POS.dt.x, z: POS.dt.z, r: 9 },
  { rect: [214, 254, -66, -34] }, { rect: [274, 310, -64, -36] }, { rect: [316, 356, -66, -34] },
  { rect: [162, 182, 6, 64] }, { rect: [228, 248, 10, 24] }, { rect: [229, 247, -24, -10] }, { rect: [295, 317, -16, -11] }, { rect: [301, 311, 11, 16] },
  { rect: [154, 186, -14, 14] }, // 입구 게이트·매표소
  { rect: [214, 352, 24, 84] }, // 후룹라이드 물길 전체
];
export const PATHS_W = PATHS.map((p) => ({ ...p, pts: p.pts.map(([x, z]) => { const q = amW(x, z); return [q.x, q.z]; }) }));
export const PLAZAS_W = PLAZAS.map((q) => ({ ...q, ...amW(q.x, q.z) }));
const segD = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
let GRID = null; // 코스터·물길 발자국(2m 칸)
const trackGrid = () => {
  if (GRID) return GRID; GRID = new Set();
  const mark = (pts, r) => { for (const p of pts) for (let dx = -r; dx <= r; dx += 2) for (let dz = -r; dz <= r; dz += 2) GRID.add(`${Math.round((p.x + dx) / 2)},${Math.round((p.z + dz) / 2)}`); };
  mark(redPts(), 4); mark(bluePts(), 4); mark(flumePts().pts, 4);
  return GRID;
};
export function amBusy(x, z, m = 0) {
  for (const b of BUSY) {
    if (b.rect) { const [x0, x1, z0, z1] = b.rect; if (x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m) return true; }
    else if (Math.hypot(x - b.x, z - b.z) < b.r + m) return true;
  }
  for (const p of PATHS) for (let i = 0; i + 1 < p.pts.length; i++) if (segD(x, z, ...p.pts[i], ...p.pts[i + 1]) < p.w / 2 + m) return true;
  for (const q of PLAZAS) if (Math.hypot(x - q.x, z - q.z) < q.r + m) return true;
  const G = trackGrid(), k = Math.ceil(m / 2); for (let dx = -k; dx <= k; dx++) for (let dz = -k; dz <= k; dz++) if (G.has(`${Math.round(x / 2) + dx},${Math.round(z / 2) + dz}`)) return true;
  return inRR(x, z, 2.5 + m) != null;
}

// 발소리 바닥: 놀이공원 길·광장은 돌, 그 밖 놀이공원 땅은 잔디, 놀이공원 밖이면 null
export function amSurface(wx, wz) {
  const { x, z } = amL(wx, wz);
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
