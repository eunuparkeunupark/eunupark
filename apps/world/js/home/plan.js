// EP World 집: 안쪽 1225 × 925cm(약 113㎡, 34평)·천장 3.6m 의 크게 트인 방 하나(예전 860 × 650·2.8m 의 두 배, 그때 저장된 집은 grow.js 가 넓혀 준다). 바깥벽·창·현관문은 모두에게 같고, 안쪽 벽(walls)·문(doors)·가구(items)·방마다 바닥과 벽지(fin)는 사람마다 다르다.
// 단위 cm, x 오른쪽 · y 아래(남쪽 = 공원이 보이는 큰 창). 벽은 가로·세로로만. 다 꾸며진 집은 presets.js.
//  st { v: 3, walls: [{ id, a, b }], doors: [{ id, type, x, y, w, flip, hinge, c }], fin: [{ x, y, fl, wf, wc }](방마다 하나, x·y 는 그 방 안의 점), items }
import { emptyPlan, addWall, syncRooms, roomSides } from '../house/plan.js';
import { ITEMS, FLOORS, WALLS, OPENINGS } from '../house/catalog.js';
import { grow, tall, OLD } from './grow.js';
import { inPoly, dist, uid, interiorPoint, area } from '../house/util.js';

export const W = 1240, H = 940, T = 15, TI = 12, CEIL = 360; // 바깥벽 가운데 선, 벽 두께(바깥·안), 천장
export const IN = { x0: T / 2, y0: T / 2, x1: W - T / 2, y1: H - T / 2 };
export const MAX_ITEMS = 160, MAX_WALLS = 30, MAX_DOORS = 20, MAX_DATA = 60000; // MAX_DATA 는 firestore.rules 의 world_homes 와 같은 값
export const SKIP = new Set(['car', 'stairs', 'railing']); // 아파트에 안 들어가는 것
export const DOORS = ['door', 'door_six', 'door_glass', 'door_barn', 'door_double', 'door_french', 'door_slide', 'door_open']; // 안쪽 벽에 다는 문
export const ENTRY = { x: W, y: 376, w: 98 }; // 현관문
const FIN0 = { fl: 'oak', wf: 'paint', wc: '#f3efe7' };
// 바깥벽의 창·현관문: [종류, 벽 위의 점, 폭, 높이, 바닥에서, 색]
const OPENS = [
  ['door_front', [W, ENTRY.y], ENTRY.w, 225, 0, '#2f3a40'],
  ['window_picture', [952, H], 368, 250, 45], ['window_grid', [601, H], 184, 215, 70],
  ['window_grid', [0, 233], 212, 215, 70], ['window_grid', [0, 707], 212, 215, 70],
];

const on = (q, w) => Math.abs(dist(w.a, q) + dist(q, w.b) - dist(w.a, w.b)) < 0.5;
// 상태 → 벽·문·창·방이 들어 있는 도면(house/plan.js 모양). prev = 바뀌기 전 도면: 방이 나뉘거나 합쳐지면 있던 방의 바닥·벽지를 이어받는다. st.fin 을 방 순서대로 다시 적는다
export function buildPlan(st, prev) {
  const p = emptyPlan(); p.def = { t: T, h: CEIL, al: 50 };
  for (const [a, b] of [[[0, 0], [W, 0]], [[W, 0], [W, H]], [[W, H], [0, H]], [[0, H], [0, 0]]]) addWall(p, a, b);
  for (const w of st.walls) addWall(p, w.a, w.b, { t: TI, src: w.id });
  syncRooms(p); p.rooms.sort((a, b) => Math.abs(area(a.pts)) - Math.abs(area(b.pts))); // 방 안에 따로 선 칸이 있으면 작은 쪽이 먼저 잡히게
  const old = prev?.rooms || [], used = new Set(), has = (f, r) => inPoly([f.x, f.y], r.pts), same = st.fin.length === p.rooms.length && p.rooms.every((r, i) => has(st.fin[i], r));
  st.fin = p.rooms.map((r, i) => {
    const c = interiorPoint(r.pts); r.at = c; let f;
    if (prev) f = (old.find((o) => inPoly(c, o.pts)) || old.find((o) => inPoly(o.at, r.pts)))?.fin;
    else { f = same ? st.fin[i] : st.fin.find((q) => !used.has(q) && has(q, r)); used.add(f); }
    f = { ...FIN0, ...f, x: Math.round(c[0]), y: Math.round(c[1]) }; r.fin = f; r.floor = f.fl; r.trim = { b: true, c: f.wf !== 'subway' }; return f;
  });
  for (const w of p.walls) w.c = '#e9e4da';
  for (const r of p.rooms) for (const [w, k] of roomSides(p, r)) w[k] = { f: r.fin.wf, c: r.fin.wc };
  // 창·현관문: 벽이 창 가운데로 붙으면 창을 둘로 나눈다
  for (const [type, q, w, h, s, c] of OPENS) {
    const flat = q[1] === H, mid = flat ? q[0] : q[1];
    for (const v of p.walls) {
      if (v.src || !(flat ? v.a[1] === H && v.b[1] === H : v.a[0] === q[0] && v.b[0] === q[0])) continue;
      const A = flat ? v.a[0] : v.a[1], B = flat ? v.b[0] : v.b[1], lo = Math.max(mid - w / 2, Math.min(A, B) + 12), hi = Math.min(mid + w / 2, Math.max(A, B) - 12); if (hi - lo < 45) continue;
      p.opens.push({ id: type + q.join() + '.' + v.id, wall: v.id, kind: type.startsWith('window') ? 'window' : 'door', type, at: ((lo + hi) / 2 - A) / (B - A), w: hi - lo, h, s, flip: false, hinge: false, c: c || '#f4f1ea' });
    }
  }
  // 안쪽 문: 그 점을 지나는 벽 조각에 단다(조각이 짧으면 문도 좁아지고, 너무 짧으면 안 단다)
  const busy = [];
  for (const d of st.doors) {
    const v = p.walls.find((w) => w.src && on([d.x, d.y], w)); if (!v) continue;
    const L = dist(v.a, v.b), w = Math.min(d.w, L - 20); if (w < 55) continue;
    const u = Math.min(L - 10 - w / 2, Math.max(10 + w / 2, dist(v.a, [d.x, d.y]))); if (busy.some((b) => b.id === v.id && Math.abs(b.u - u) < (b.w + w) / 2 + 8)) continue; busy.push({ id: v.id, u, w });
    p.opens.push({ id: d.id, wall: v.id, kind: 'door', type: d.type, at: u / L, w, h: OPENINGS[d.type].h, s: 0, flip: !!d.flip, hinge: !!d.hinge, c: d.c || OPENINGS[d.type].c });
  }
  p.items = st.items; return p;
}
export const roomAt = (p, x, y) => p.rooms.findIndex((r) => inPoly([x, y], r.pts));
// 방 이름은 놓인 가구로 정한다
export function roomNames(p) {
  const T2 = p.rooms.map(() => new Set()); for (const it of p.items) { const i = roomAt(p, it.x, it.y); if (i >= 0) T2[i].add(ITEMS[it.type].cat === 'Bed' && !['nightstand', 'dressing_table', 'crib'].includes(it.type) ? 'bed' : ['toilet', 'bathtub', 'shower', 'tub_free'].includes(it.type) ? 'bath' : ITEMS[it.type].cat === 'Sofa' ? 'sofa' : ['stove', 'sink', 'fridge'].includes(it.type) ? 'kitchen' : ['desk', 'desk_curved', 'desk_corner', 'desk_standing', 'library_wall', 'bookcase_wide'].includes(it.type) ? 'study' : ''); }
  const N = T2.map((s, i) => (p.rooms.length === 1 ? '큰 방' : s.has('bath') ? '욕실' : s.has('bed') && !s.has('kitchen') ? '침실' : s.has('kitchen') ? (s.has('sofa') || i === p.rooms.length - 1 ? '거실' : '주방') : s.has('study') ? '서재' : s.has('sofa') ? '거실' : '방')), n = {};
  return N.reverse().map((t) => { const many = N.filter((q) => q === t).length > 1; n[t] = (n[t] || 0) + 1; return many ? `${t} ${n[t]}` : t; }).reverse(); // 큰 방부터 1번
}

/* ---------- 만들기·저장 ---------- */
const num = (v, lo, hi, d) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d);
const col = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : undefined);
const r1 = (v) => Math.round(v * 10) / 10, arr = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);

export function makeItem(type, x, y, r = 0, o = {}) {
  const d = ITEMS[type], t = tall(type, d, CEIL); return { id: uid(), type, x, y, r, w: d.w, d: d.d, h: t.h, z: t.z, c: d.c, ...o }; // 천장등·커튼은 이 집 천장에 맞춘 높이로
}
export const makeWall = (a, b) => ({ id: uid(), a: a.map(Math.round), b: b.map(Math.round) });
export const makeDoor = (type, x, y, o = {}) => ({ id: uid(), type, x: Math.round(x), y: Math.round(y), w: Math.min(OPENINGS[type].w, 160), flip: 0, hinge: 0, c: '', ...o });
export const emptyHome = () => ({ v: 3, walls: [], doors: [], fin: [{ x: W / 2, y: H / 2, ...FIN0 }], items: [] });
// 추천 집(presets.js) → 상태. 물건 = [종류, x, y, 돌림(0 = 등이 북쪽), 바꿀 값]. 옛 크기로 적힌 도면을 넓힌 뒤(grow.js) more 를 새 크기 자리에 더한다
export function fromPreset(q, rest) {
  const st = grow({ walls: q.walls.map(([a, b, c, d]) => makeWall([a, b], [c, d])), doors: q.doors.map(([t, x, y, o]) => makeDoor(t, x, y, o)), fin: q.fin.map(([x, y, fl, wf, wc]) => ({ x, y, fl, wf, wc })), items: q.items.map(([t, x, y, r, o]) => { const { w, d, h, z, c } = ITEMS[t]; return makeItem(t, x, y, r, { w, d, h, z, c, ...o }); }) }, { W, H, CEIL });
  st.items.push(...(q.more || []).map(([t, x, y, r, o]) => makeItem(t, x, y, r, o))); for (const it of st.items) if (ITEMS[it.type].on) it.z = rest(it, st.items); return st;
}
// 저장하는 글자: 기본값과 같은 것은 뺀다
export const pack = (st) => JSON.stringify({ v: 3, walls: st.walls.map((w) => [...w.a, ...w.b]), doors: st.doors.map((d) => ({ t: d.type, x: d.x, y: d.y, w: d.w, ...(d.flip ? { f: 1 } : {}), ...(d.hinge ? { g: 1 } : {}), ...(d.c ? { c: d.c } : {}) })), fin: st.fin, items: st.items.map((it) => {
  const d = ITEMS[it.type], o = { t: it.type, x: r1(it.x), y: r1(it.y) };
  if (it.r) o.r = r1(it.r); if (it.z) o.z = r1(it.z);
  for (const k of ['w', 'd', 'h']) if (it[k] !== d[k]) o[k] = r1(it[k]);
  if (it.c && it.c !== d.c) o.c = it.c; if (it.mx) o.mx = 1; return o;
}) });
// 판 1(벽이 정해져 있던 방 둘짜리 아파트)로 저장된 집은 그 벽을 그대로 세워 준다
const V1 = { walls: [[312, 0, 312, 665], [0, 335, 312, 335], [522, 0, 522, 214], [312, 214, 522, 214]], doors: [['door', 312, 274, { w: 92 }], ['door', 312, 396, { w: 92, hinge: 1 }], ['door', 418, 214, { w: 88, flip: 1 }]],
  fin: { living: [600, 450, 'oak', 'paint', '#f3efe7'], bed1: [150, 170, 'oak', 'paint', '#dfe5e8'], bed2: [150, 500, 'oak', 'paint', '#f3efe7'], bath: [417, 110, 'checker', 'subway', '#ffffff'] } };
// 저장된 글자 → 상태(판 1·2 = 작은 집이면 넓혀서). 모르는 종류·이상한 값은 버린다(없거나 깨졌으면 null). 남의 집을 볼 때도 이 문을 지난다
export function unpack(s) {
  let o; try { o = typeof s === 'string' && s.length <= MAX_DATA ? JSON.parse(s) : null; } catch { o = null; }
  if (!o || typeof o !== 'object' || !Array.isArray(o.items)) return null;
  const old = !Array.isArray(o.walls), small = old || o.v !== 3, S = small ? OLD : { W, H, CEIL }, e = T / 2, F = (f, d) => ({ fl: Object.hasOwn(FLOORS, f?.fl) ? f.fl : d.fl, wf: Object.hasOwn(WALLS, f?.wf) ? f.wf : d.wf, wc: col(f?.wc) || d.wc });
  const walls = [], doors = [], fin = [];
  if (old) {
    for (const [a, b, c, d] of V1.walls) walls.push(makeWall([a, b], [c, d])); for (const [t, x, y, q] of V1.doors) doors.push(makeDoor(t, x, y, q));
    for (const k in V1.fin) { const [x, y, fl, wf, wc] = V1.fin[k]; fin.push({ x, y, ...F(o.fin?.[k], { fl, wf, wc }) }); }
  } else {
    for (const q of arr(o.walls, MAX_WALLS)) { if (!Array.isArray(q)) continue; const a = [num(q[0], 0, S.W, 0), num(q[1], 0, S.H, 0)], b = [num(q[2], 0, S.W, 0), num(q[3], 0, S.H, 0)]; if ((a[0] === b[0] || a[1] === b[1]) && dist(a, b) >= 20) walls.push(makeWall(a, b)); }
    for (const q of arr(o.doors, MAX_DOORS)) if (q && DOORS.includes(q.t)) doors.push(makeDoor(q.t, num(q.x, 0, S.W, 0), num(q.y, 0, S.H, 0), { w: num(q.w, 55, 200, 90), flip: q.f ? 1 : 0, hinge: q.g ? 1 : 0, c: col(q.c) || '' }));
    for (const q of arr(o.fin, 60)) if (q) fin.push({ x: num(q.x, 0, S.W, 0), y: num(q.y, 0, S.H, 0), ...F(q, FIN0) });
  }
  const items = [];
  for (const q of o.items.slice(0, MAX_ITEMS)) {
    if (!q || !Object.hasOwn(ITEMS, q.t) || SKIP.has(q.t)) continue; const d = ITEMS[q.t];
    items.push(makeItem(q.t, num(q.x, e, S.W - e, S.W / 2), num(q.y, e, S.H - e, S.H / 2), num(q.r, -360, 720, 0), { z: num(q.z, 0, S.CEIL, 0), w: num(q.w, 5, 600, d.w), d: num(q.d, 0.5, 400, d.d), h: num(q.h, 0.5, S.CEIL, d.h), c: col(q.c) || d.c, ...(q.mx ? { mx: 1 } : {}) }));
  }
  const st = { v: 3, walls, doors, fin, items }; return small ? grow(st, { W, H, CEIL }) : st;
}
