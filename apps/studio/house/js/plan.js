// House — 도면 모델. 단위는 cm, 평면 좌표는 x 오른쪽 · y 아래(화면과 같음).
// plan = { v, walls, rooms, opens, items, def }
//  wall  { id, a:[x,y], b:[x,y], t 두께, h 높이, z 바닥에서 띄움, al 축 기준 위치(0~100, 50 = 가운데), c 색 }
//        sl / sr 벽 양쪽 면의 마감 { f: 벽지 id(tex.js WALLS), c: 색 } (왼쪽 = d 를 90도 돌린 쪽). 없으면 벽 색 c 로 칠한 면
//  open  { id, wall, kind:'door'|'window', type, at 벽 위 위치(0~1), w, h, s 바닥에서(창 밑), flip 여는 쪽, hinge 경첩 쪽 }
//  item  { id, type, x, y, r 회전(도, 화면에서 시계 방향), w, d, h, z, c }
//  item  추가: cs 부분 색 { 키: 색 }, mx 좌우 뒤집기, lock 잠금
//  dim   { id, a, b }  — 치수선(측정)
//  room  { id, name, floor, pts }  — 방은 벽에서 계산한다(닫힌 칸마다 방 하나), 이름·바닥·몰딩 trim { b 걸레받이(기본 켬), c 천장 몰딩, w 징두리판 } 만 저장
import { uid, sub, add, mul, dot, cross, len, dist, norm, perp, key, rnd, lineX, segDist, inPoly, area, interiorPoint, same } from './util.js';

export const DEF = { t: 15, h: 280, al: 50 };
export const emptyPlan = () => ({ v: 1, walls: [], rooms: [], opens: [], items: [], def: { ...DEF } });

export function fixPlan(p) {
  p = p && typeof p === 'object' ? p : emptyPlan();
  for (const k of ['walls', 'rooms', 'opens', 'items', 'dims']) if (!Array.isArray(p[k])) p[k] = [];
  p.dims = p.dims.filter((d) => d && Array.isArray(d.a) && Array.isArray(d.b));
  p.def = { ...DEF, ...(p.def || {}) }; p.v = 1;
  p.walls = p.walls.filter((w) => w && Array.isArray(w.a) && Array.isArray(w.b));
  for (const w of p.walls) { w.t ??= DEF.t; w.h ??= DEF.h; w.z ??= 0; w.al ??= 50; w.c ??= '#ffffff'; }
  p.opens = p.opens.filter((o) => p.walls.some((w) => w.id === o.wall));
  return p;
}

export const wallById = (p, id) => p.walls.find((w) => w.id === id);
export const wlen = (w) => dist(w.a, w.b);
const near = (p, a, b, tol = 0.6) => { const r = segDist(p, a, b); return r.d < tol && r.t > 1e-4 && r.t < 1 - 1e-4 ? r.t : -1; };

/* ---------- 벽 나누기·더하기 ---------- */
// 벽을 점 q 에서 둘로 나눈다(문·창은 들어 있는 쪽으로)
export function splitWall(p, w, q) {
  const L = wlen(w); const t = dist(w.a, q) / L;
  if (t * L < 1 || (1 - t) * L < 1) return null;
  const w2 = { ...w, id: uid(), a: rnd(q), b: w.b.slice() };
  w.b = rnd(q);
  for (const o of p.opens) if (o.wall === w.id && o.at > t) { o.wall = w2.id; o.at = (o.at - t) / (1 - t); } else if (o.wall === w.id) o.at = o.at / t;
  p.walls.push(w2); return w2;
}
// 선분 a→b 를 벽으로 더한다: 겹치는 기존 벽 구간은 빼고, T자로 만나는 곳은 나눠서 이어지게
export function addWall(p, a, b, props = {}) {
  a = rnd(a); b = rnd(b); if (dist(a, b) < 5) return [];
  // 1) 새 끝점이 기존 벽 가운데에 닿으면 그 벽을 나눈다
  for (const q of [a, b]) for (const w of [...p.walls]) if (near(q, w.a, w.b) >= 0) splitWall(p, w, q);
  // 2) 같은 직선 위에 겹치는 기존 벽 구간을 뺀다
  const d = norm(sub(b, a)), L = dist(a, b);
  // 1-1) 열십자로 가로지르는 벽은 만나는 점에서 둘 다 나눈다(안 나누면 네 방이 한 방으로 합쳐진다)
  const cuts = new Set();
  for (const w of [...p.walls]) {
    const e = norm(sub(w.b, w.a)), x = Math.abs(cross(d, e)) < 0.05 ? null : lineX(a, d, w.a, e); if (!x) continue;
    const u = dot(sub(x, a), d), v = dot(sub(x, w.a), e); if (u > 1 && u < L - 1 && v > 1 && v < wlen(w) - 1 && splitWall(p, w, x)) cuts.add(u);
  }
  let parts = [[0, L]];
  for (const w of p.walls) {
    const u0 = dot(sub(w.a, a), d), u1 = dot(sub(w.b, a), d);
    if (Math.abs(cross(sub(w.a, a), d)) > 0.6 || Math.abs(cross(sub(w.b, a), d)) > 0.6) continue;
    const lo = Math.min(u0, u1), hi = Math.max(u0, u1);
    parts = parts.flatMap(([s, e]) => { if (hi <= s + 0.5 || lo >= e - 0.5) return [[s, e]]; const r = []; if (lo > s + 0.5) r.push([s, lo]); if (hi < e - 0.5) r.push([hi, e]); return r; });
  }
  // 3) 남은 조각 안에 기존 벽 끝점이 있으면 거기서 나눈다
  for (const w of p.walls) for (const q of [w.a, w.b]) { if (Math.abs(cross(sub(q, a), d)) < 0.6) { const u = dot(sub(q, a), d); if (u > 1 && u < L - 1 && ![...cuts].some((c) => Math.abs(c - u) < 2)) cuts.add(Math.round(u * 10) / 10); } }
  const out = [];
  for (const [s, e] of parts) {
    const us = [s, ...[...cuts].filter((u) => u > s + 1 && u < e - 1).sort((x, y) => x - y), e];
    for (let i = 0; i + 1 < us.length; i++) {
      if (us[i + 1] - us[i] < 2) continue;
      const w = { id: uid(), a: rnd(add(a, mul(d, us[i]))), b: rnd(add(a, mul(d, us[i + 1]))), t: p.def.t, h: p.def.h, z: 0, al: p.def.al, c: '#ffffff', ...props };
      p.walls.push(w); out.push(w);
    }
  }
  return out;
}
export function addRectWalls(p, x0, y0, x1, y1, props) {
  const a = [Math.min(x0, x1), Math.min(y0, y1)], c = [Math.max(x0, x1), Math.max(y0, y1)];
  const b = [c[0], a[1]], d = [a[0], c[1]];
  return [...addWall(p, a, b, props), ...addWall(p, b, c, props), ...addWall(p, c, d, props), ...addWall(p, d, a, props)];
}

// 점 하나(같은 좌표의 모든 벽 끝·방 점)를 옮긴다
export function movePoints(p, olds, delta) {
  const ks = new Set(olds.map(key));
  const mv = (q) => (ks.has(key(q)) ? rnd(add(q, delta)) : q);
  for (const w of p.walls) { w.a = mv(w.a); w.b = mv(w.b); }
  for (const r of p.rooms) r.pts = r.pts.map(mv);
}
// 벽에 이어진 점들: 두 끝 + 벽 가운데에 T자로 닿은 다른 벽 끝
export function wallPoints(p, w) {
  const pts = [w.a, w.b];
  for (const o of p.walls) if (o !== w) for (const q of [o.a, o.b]) if (near(q, w.a, w.b) >= 0) pts.push(q);
  return pts;
}
// 정리: 아주 짧은 벽·같은 벽 둘 지우기, 끝이 같은 직선으로 이어진 벽 한 줄은 그대로
export function tidy(p) {
  p.walls = p.walls.filter((w) => wlen(w) >= 2);
  const seen = new Set();
  p.walls = p.walls.filter((w) => { const k = [key(w.a), key(w.b)].sort().join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
  const ids = new Set(p.walls.map((w) => w.id));
  p.opens = p.opens.filter((o) => ids.has(o.wall));
  syncRooms(p);
}
export function deleteWall(p, id) {
  p.walls = p.walls.filter((w) => w.id !== id); p.opens = p.opens.filter((o) => o.wall !== id);
  // 같은 직선으로 이어지던 두 벽은 그대로 둔다(나중에 합칠 필요 없음)
  syncRooms(p);
}
// 방 지우기: 다른 방과 같이 쓰지 않는 벽만 지운다
export function deleteRoom(p, id) {
  const r = p.rooms.find((x) => x.id === id); if (!r) return;
  const others = p.rooms.filter((x) => x !== r);
  const onEdge = (q, pts) => pts.some((a, i) => segDist(q, a, pts[(i + 1) % pts.length]).d < 1);
  const dead = new Set(p.walls.filter((w) => { const m = mul(add(w.a, w.b), 0.5); return onEdge(m, r.pts) && !others.some((o) => onEdge(m, o.pts)); }).map((w) => w.id));
  p.walls = p.walls.filter((w) => !dead.has(w.id)); p.opens = p.opens.filter((o) => !dead.has(o.wall));
  p.rooms = others; syncRooms(p);
}
// 방을 통째로 옮기기: 방 둘레 위 점을 모두
export function roomPoints(p, r) {
  const pts = r.pts.slice();
  for (const w of p.walls) for (const q of [w.a, w.b]) if (r.pts.some((a, i) => segDist(q, a, r.pts[(i + 1) % r.pts.length]).d < 1)) pts.push(q);
  return pts;
}

/* ---------- 벽 모서리(마이터) ---------- */
// 벽마다 바닥 모양(다각형)과 양옆 면의 끝점을 계산한다.
export function wallGeo(p) {
  const ends = new Map();
  const halves = (w) => ({ hl: w.t * (1 - w.al / 100), hr: w.t * (w.al / 100) });
  for (const w of p.walls) {
    const { hl, hr } = halves(w);
    const d = norm(sub(w.b, w.a));
    for (const [P, dd, l, r, e] of [[w.a, d, hl, hr, 'a'], [w.b, mul(d, -1), hr, hl, 'b']]) {
      const k = key(P); if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push({ w, e, P, d: dd, n: perp(dd), l, r, ang: Math.atan2(dd[1], dd[0]) });
    }
  }
  const corner = new Map(); // `${id}:${e}` → { L, R, hub }
  for (const list of ends.values()) {
    list.sort((x, y) => x.ang - y.ang);
    const k = list.length;
    for (const e of list) corner.set(e.w.id + ':' + e.e, { L: add(e.P, mul(e.n, e.l)), R: sub(e.P, mul(e.n, e.r)), hub: k >= 3 ? e.P : null, free: k === 1 });
    if (k < 2) continue;
    for (let i = 0; i < k; i++) {
      const e0 = list[i], e1 = list[(i + 1) % k];
      const pL = add(e0.P, mul(e0.n, e0.l)), pR = sub(e1.P, mul(e1.n, e1.r));
      let x = Math.abs(cross(e0.d, e1.d)) < 1e-6 ? null : lineX(pL, e0.d, pR, e1.d);
      const lim = 3 * Math.max(e0.w.t, e1.w.t, 1);
      if (x && dist(x, e0.P) > lim) x = null;
      if (x) { corner.get(e0.w.id + ':' + e0.e).L = x; corner.get(e1.w.id + ':' + e1.e).R = x; }
    }
  }
  const out = new Map();
  for (const w of p.walls) {
    const { hl, hr } = halves(w);
    const d = norm(sub(w.b, w.a)), n = perp(d), L = wlen(w);
    const A = corner.get(w.id + ':a'), B = corner.get(w.id + ':b');
    const poly = [A.L, B.R, ...(B.hub ? [B.hub] : []), B.L, A.R, ...(A.hub ? [A.hub] : [])];
    const u = (q) => dot(sub(q, w.a), d);
    out.set(w.id, { w, d, n, L, hl, hr, poly, left: [u(A.L), u(B.R)], right: [u(A.R), u(B.L)], capA: A.free ? [A.L, A.R] : null, capB: B.free ? [B.R, B.L] : null });
  }
  return out;
}

/* ---------- 방(벽이 둘러싼 칸) ---------- */
export function faces(p) {
  const V = new Map(); // key → { p, out: [{to, ang}] }
  const vtx = (q) => { const k = key(q); if (!V.has(k)) V.set(k, { k, p: rnd(q), out: [] }); return V.get(k); };
  const seen = new Set();
  for (const w of p.walls) {
    const a = vtx(w.a), b = vtx(w.b); if (a === b) continue;
    const ek = [a.k, b.k].sort().join('|'); if (seen.has(ek)) continue; seen.add(ek);
    a.out.push({ to: b, ang: Math.atan2(b.p[1] - a.p[1], b.p[0] - a.p[0]) });
    b.out.push({ to: a, ang: Math.atan2(a.p[1] - b.p[1], a.p[0] - b.p[0]) });
  }
  for (const v of V.values()) v.out.sort((x, y) => x.ang - y.ang);
  const used = new Set(), res = [];
  for (const v of V.values()) for (const h of v.out) {
    if (used.has(v.k + '>' + h.to.k)) continue;
    const pts = []; let cu = v, ch = h, guard = 0;
    while (!used.has(cu.k + '>' + ch.to.k) && guard++ < 4000) {
      used.add(cu.k + '>' + ch.to.k); pts.push(cu.p);
      const nv = ch.to; const i = nv.out.findIndex((o) => o.to === cu);
      const nh = nv.out[(i - 1 + nv.out.length) % nv.out.length];
      cu = nv; ch = nh;
    }
    if (pts.length >= 3) { const A = area(pts); if (A > 2500) res.push(pts); } // 0.25㎡ 보다 큰 안쪽 칸만(바깥 둘레는 부호가 반대)
  }
  return res;
}
export const ROOM_NAMES = ['Room', 'Living Room', 'Bedroom', 'Kitchen', 'Bathroom', 'Dining Room', 'Office', 'Kids Room', 'Hallway', 'Closet', 'Laundry', 'Balcony', 'Garage', 'Studio'];
export function syncRooms(p) {
  const old = p.rooms.map((r) => ({ r, c: r.pts.length >= 3 ? interiorPoint(r.pts) : null }));
  const used = new Set();
  p.rooms = faces(p).map((pts) => {
    let m = old.find((o) => !used.has(o.r.id) && o.c && inPoly(o.c, pts));
    if (!m) { const c = interiorPoint(pts); m = old.find((o) => !used.has(o.r.id) && o.r.pts.length >= 3 && inPoly(c, o.r.pts)); }
    if (m) { used.add(m.r.id); return { ...m.r, pts }; }
    const base = old.find((o) => o.c && inPoly(o.c, pts)) || old.find((o) => o.r.pts.length >= 3 && inPoly(interiorPoint(pts), o.r.pts));
    return { id: uid(), name: base ? base.r.name : 'Room', floor: base ? base.r.floor : 'oak', ...(base?.r.trim ? { trim: base.r.trim } : {}), pts };
  });
}
// 벽 면의 마감, 그 면이 보는 방, 방을 두른 벽 면들
export const finishOf = (w, k) => ({ f: w[k]?.f || 'paint', c: w[k]?.c || w.c || '#ffffff' });
export function sideRoom(p, w, k) { const d = norm(sub(w.b, w.a)), n = perp(d), m = mul(add(w.a, w.b), 0.5), q = add(m, mul(n, (k === 'sl' ? 1 : -1) * (w.t / 2 + 4))); return p.rooms.find((r) => inPoly(q, r.pts)) || null; }
export const roomSides = (p, r) => p.walls.flatMap((w) => ['sl', 'sr'].filter((k) => sideRoom(p, w, k) === r).map((k) => [w, k]));
export const roomArea = (r) => Math.abs(area(r.pts)) / 10000;

/* ---------- 문·창 ---------- */
export function openPos(p, o, G) {
  const g = (G || wallGeo(p)).get(o.wall); if (!g) return null;
  const c = add(add(g.w.a, mul(g.d, o.at * g.L)), mul(g.n, (g.hl - g.hr) / 2));
  return { c, g };
}
export function clampOpen(p, o) {
  const w = wallById(p, o.wall); if (!w) return;
  const L = wlen(w); o.w = Math.min(o.w, Math.max(20, L - 4));
  const m = (o.w / 2 + 2) / L; o.at = Math.min(1 - m, Math.max(m, o.at));
}
// 벽 위의 가장 가까운 자리(문·창 놓기)
export function wallAt(p, q, tol, G) {
  let best = null;
  for (const w of p.walls) { const r = segDist(q, w.a, w.b); const lim = tol + w.t / 2; if (r.d < lim && (!best || r.d < best.d)) best = { w, t: r.t, d: r.d }; }
  return best;
}
export const opensOf = (p, id) => p.opens.filter((o) => o.wall === id);

/* ---------- 템플릿 ---------- */
export function template(kind, put) {
  const p = emptyPlan();
  if (kind === 'room') { addRectWalls(p, 0, 0, 400, 500); syncRooms(p); p.rooms[0].name = 'Bedroom'; return p; }
  if (kind === 'apt') {
    addRectWalls(p, 0, 0, 600, 450); addRectWalls(p, 600, 0, 950, 450); addRectWalls(p, 0, 450, 380, 750); addRectWalls(p, 380, 450, 950, 750);
    syncRooms(p);
    const name = (x, y, n, f) => { const r = p.rooms.find((r) => inPoly([x, y], r.pts)); if (r) { r.name = n; r.floor = f; } };
    name(300, 200, 'Living Room', 'oak'); name(775, 200, 'Bedroom', 'walnut'); name(190, 600, 'Bathroom', 'tile'); name(660, 600, 'Kitchen', 'marble');
    if (put) put(p);
    return p;
  }
  return p;
}
