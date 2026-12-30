// EP World 집: 미국식 아파트 한 채(안쪽 860 × 650cm = 약 56㎡, 602 sq ft). 방 둘 + 욕실 + 주방이 트인 큰 거실.
// 벽·문·창은 정해져 있고(모두에게 같음) 가구(items)와 방마다 바닥·벽(fin)만 사람마다 다르다. 단위 cm, x 오른쪽 · y 아래(남쪽 = 공원이 보이는 큰 창).
import { emptyPlan, addWall, syncRooms, roomSides } from '../house/plan.js';
import { ITEMS, FLOORS, WALLS } from '../house/catalog.js';
import { inPoly, dist, uid } from '../house/util.js';

export const W = 875, H = 665, T = 15, TI = 12, CEIL = 280; // 바깥벽 가운데 선, 벽 두께(바깥·안), 천장
export const IN = { x0: T / 2, y0: T / 2, x1: W - T / 2, y1: H - T / 2 };
export const MAX_ITEMS = 160, MAX_DATA = 60000; // firestore.rules 의 world_homes 와 같은 값
export const SKIP = new Set(['car', 'stairs', 'railing']); // 아파트에 안 들어가는 것
const BX = 312, BY = 335, TX = 522, TY = 214; // 침실 벽(세로)·두 침실 사이·욕실 오른쪽·욕실 아래

export const ROOMS = {
  living: { name: '거실', at: [600, 450] }, bed1: { name: '침실 1', at: [150, 170] }, bed2: { name: '침실 2', at: [150, 500] }, bath: { name: '욕실', at: [417, 110] },
};
const FIN = {
  living: { fl: 'oak', wf: 'paint', wc: '#f3efe7' }, bed1: { fl: 'oak', wf: 'paint', wc: '#dfe5e8' }, bed2: { fl: 'oak', wf: 'paint', wc: '#f3efe7' }, bath: { fl: 'checker', wf: 'subway', wc: '#ffffff' },
};
// 문·창: [종류, 벽 위의 점, 폭, 높이, 바닥에서, 뒤집기, 경첩 반대, 색]
export const ENTRY = { x: W, y: 266 }; // 현관문
const OPENS = [
  ['door_front', [W, 266], 98, 215, 0, 0, 0, '#2f3a40'],
  ['door', [BX, 274], 92, 210, 0, 0, 0], ['door', [BX, 396], 92, 210, 0, 0, 1], ['door', [418, TY], 88, 210, 0, 1, 0],
  ['window_picture', [672, H], 260, 175, 55], ['window_grid', [424, H], 130, 150, 80],
  ['window_grid', [0, 165], 150, 150, 80], ['window_grid', [0, 500], 150, 150, 80],
];

// 저장된 값(st = { items, fin }) → 벽·문·창·방이 들어 있는 도면(house/plan.js 모양)
export function buildPlan(st) {
  const p = emptyPlan(); p.def = { t: T, h: CEIL, al: 50 };
  const line = (a, b, o) => addWall(p, a, b, o);
  line([0, 0], [W, 0]); line([W, 0], [W, H]); line([W, H], [0, H]); line([0, H], [0, 0]);
  const i = { t: TI };
  line([BX, 0], [BX, H], i); line([0, BY], [BX, BY], i); line([TX, 0], [TX, TY], i); line([BX, TY], [TX, TY], i);
  syncRooms(p);
  for (const r of p.rooms) {
    r.key = Object.keys(ROOMS).find((k) => inPoly(ROOMS[k].at, r.pts)) || 'living';
    r.floor = st.fin[r.key].fl; r.trim = { b: true, c: r.key !== 'bath' };
  }
  for (const w of p.walls) w.c = '#e9e4da';
  for (const r of p.rooms) { const f = st.fin[r.key]; for (const [w, k] of roomSides(p, r)) w[k] = { f: f.wf, c: f.wc }; }
  for (const [type, q, w, h, s, flip, hinge, c] of OPENS) {
    const wall = p.walls.find((v) => Math.abs(dist(v.a, q) + dist(q, v.b) - dist(v.a, v.b)) < 0.5); if (!wall) continue;
    p.opens.push({ id: type + q.join(), wall: wall.id, kind: type.startsWith('window') ? 'window' : 'door', type, at: dist(wall.a, q) / dist(wall.a, wall.b), w, h, s, flip: !!flip, hinge: !!hinge, c: c || '#f4f1ea' });
  }
  p.items = st.items; return p;
}

// 처음 들어왔을 때 놓여 있는 것: [종류, x, y, 돌림(0 = 등이 북쪽), 바꿀 값]
const START = [
  // 침실 1
  ['bed_queen', 157, 118, 0], ['nightstand', 38, 30, 0], ['nightstand', 276, 30, 0], ['table_lamp', 38, 30, 0], ['book_stack', 276, 30, 0],
  ['dresser', 72, 304, 180], ['rug_moroccan', 157, 190, 0], ['curtain', 18, 165, 270, { w: 190, c: '#dfe3e2' }], ['ceiling_light', 157, 168, 0],
  // 침실 2(비워 둔 방: 꾸미라고 상자와 책상만)
  ['desk', 44, 500, 270, { c: '#c9a273' }], ['office_chair', 108, 500, 90], ['desk_lamp', 40, 548, 270], ['moving_boxes', 250, 615, 180], ['ceiling_light', 157, 500, 0],
  // 욕실
  ['bathtub', 417, 46, 0], ['toilet', 353, 132, 270], ['vanity', 491, 136, 90], ['mirror', 514, 136, 90], ['bath_mat', 418, 112, 0], ['downlight', 417, 110, 0],
  // 주방
  ['fridge', 566, 44, 0], ['dishwasher', 634, 38, 0], ['sink', 704, 38, 0], ['stove', 774, 38, 0], ['counter', 836, 38, 0, { w: 62 }],
  ['wall_cabinet', 634, 26, 0, { w: 60 }], ['wall_cabinet', 704, 26, 0, { w: 80 }], ['range_hood', 774, 33, 0], ['wall_cabinet', 836, 26, 0, { w: 62 }], ['coffee_machine', 842, 34, 0],
  ['island', 690, 176, 0, { w: 170, d: 76 }], ['stool', 646, 240, 180], ['stool', 734, 240, 180], ['fruit_bowl', 690, 176, 0], ['pendant_trio', 690, 176, 0],
  // 거실
  ['rug_persian', 672, 480, 90], ['sofa_gray', 542, 480, 270, { w: 210 }], ['coffee_table', 662, 480, 90], ['magazines', 662, 500, 20], ['tv_stand', 844, 480, 90], ['tv', 846, 480, 90],
  ['floor_lamp', 542, 622, 0], ['plant', 832, 622, 0], ['ceiling_light', 600, 400, 0], ['curtain', 672, 648, 180, { w: 320 }],
  ['round_table', 404, 560, 0], ['chair', 404, 486, 0], ['chair', 404, 634, 180], ['flowers', 404, 560, 0], ['wall_art', 320, 560, 270], ['doormat', 836, 266, 90],
];
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
const col = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined);
const r1 = (v) => Math.round(v * 10) / 10;

export function makeItem(type, x, y, r = 0, o = {}) {
  const d = ITEMS[type]; return { id: uid(), type, x, y, r, w: d.w, d: d.d, h: d.h, z: d.z, c: d.c, ...o };
}
export const freshHome = (rest) => {
  const items = START.map(([t, x, y, r, o]) => makeItem(t, x, y, r, o));
  for (const it of items) if (ITEMS[it.type].on) it.z = rest(it, items);
  return { v: 1, items, fin: JSON.parse(JSON.stringify(FIN)) };
};
// 저장하는 글자: 기본값과 같은 것은 뺀다
export const pack = (st) => JSON.stringify({ v: 1, fin: st.fin, items: st.items.map((it) => {
  const d = ITEMS[it.type], o = { t: it.type, x: r1(it.x), y: r1(it.y) };
  if (it.r) o.r = r1(it.r); if (it.z) o.z = r1(it.z);
  for (const k of ['w', 'd', 'h']) if (it[k] !== d[k]) o[k] = r1(it[k]);
  if (it.c && it.c !== d.c) o.c = it.c; if (it.mx) o.mx = 1; return o;
}) });
// 저장된 글자 → 상태. 모르는 종류·이상한 값은 버린다(없거나 깨졌으면 null)
export function unpack(s) {
  let o; try { o = typeof s === 'string' && s.length <= MAX_DATA ? JSON.parse(s) : null; } catch { o = null; }
  if (!o || typeof o !== 'object' || !Array.isArray(o.items)) return null;
  const fin = {}; for (const k in FIN) { const f = o.fin?.[k] || {}; fin[k] = { fl: Object.hasOwn(FLOORS, f.fl) ? f.fl : FIN[k].fl, wf: Object.hasOwn(WALLS, f.wf) ? f.wf : FIN[k].wf, wc: col(f.wc) || FIN[k].wc }; }
  const items = [];
  for (const q of o.items.slice(0, MAX_ITEMS)) {
    if (!q || !Object.hasOwn(ITEMS, q.t) || SKIP.has(q.t)) continue; const d = ITEMS[q.t];
    items.push(makeItem(q.t, num(q.x, IN.x0, IN.x1, W / 2), num(q.y, IN.y0, IN.y1, H / 2), num(q.r, -360, 720, 0), { z: num(q.z, 0, CEIL, 0), w: num(q.w, 5, 400, d.w), d: num(q.d, 0.5, 400, d.d), h: num(q.h, 0.5, CEIL, d.h), c: col(q.c) || d.c, ...(q.mx ? { mx: 1 } : {}) }));
  }
  return { v: 1, items, fin };
}
