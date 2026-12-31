// 집 안쪽 벽 셈(화면 없이): 자리 맞추기, 옮기면 닿아 있던 벽 끝·문도 같이, 지우기. 벽은 가로(k 0, y 가 같음) 아니면 세로(k 1, x 가 같음)
import { W, H, ENTRY, MAX_WALLS, makeWall } from './plan.js';

const EDGE = 60, SNAP = 28, MIN = 40, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r5 = (v) => Math.round(v / 5) * 5;
export const kind = (w) => (w.a[0] === w.b[0] && w.a[1] !== w.b[1] ? 1 : 0);
// { k, c 벽 줄의 자리, s, e 시작·끝 }
export const line = (w) => { const k = kind(w), i = k ? 1 : 0; return { k, c: w.a[1 - i], s: Math.min(w.a[i], w.b[i]), e: Math.max(w.a[i], w.b[i]) }; };
const ends = ({ k, c, s, e }) => (k ? [[c, s], [c, e]] : [[s, c], [e, c]]);
export const set = (w, l) => { [w.a, w.b] = ends(l); };
export const length = (w) => { const l = line(w); return l.e - l.s; };
export const onWall = (w, x, y, tol = 0.6) => { const l = line(w), u = l.k ? y : x, v = l.k ? x : y; return Math.abs(v - l.c) <= tol && u >= l.s - tol && u <= l.e + tol; };

// 벽 줄 자리: 바깥벽에 너무 붙지 않게, 나란한 벽 줄과 가까우면 같은 줄로, 현관문 앞은 비워 둔다
function across(st, k, c, s, e, me) {
  const L = k ? W : H; c = clamp(r5(c), EDGE, L - EDGE);
  for (const w of st.walls) { const l = line(w); if (w !== me && l.k === k && Math.abs(l.c - c) < 16 && l.s < e + 40 && l.e > s - 40) { c = l.c; break; } }
  const g = ENTRY.w / 2 + 15;
  if (k && c > W - 115 && s < ENTRY.y + g && e > ENTRY.y - g) c = W - 115;
  if (!k && e > W - 115 && Math.abs(c - ENTRY.y) < g) c = ENTRY.y + (c < ENTRY.y ? -g : g);
  return Math.round(c);
}
// 벽 끝: 바깥벽이나 가로지르는 벽에 가까우면 거기에 닿게
function along(st, k, c, u, me) {
  const L = k ? H : W; let best = null; const t = (v, m = SNAP) => { const d = Math.abs(v - u); if (d < m && (!best || d < best.d)) best = { d, v }; };
  t(0, 48); t(L, 48); for (const w of st.walls) { const l = line(w); if (w !== me && l.k !== k && c >= l.s - 8 && c <= l.e + 8) t(l.c); }
  return best ? best.v : clamp(r5(u), 0, L);
}
// 두 점 → 놓을 수 있는 벽(짧으면 null)
export function draft(st, a, b) {
  const k = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) ? 1 : 0, u0 = a[k], u1 = b[k]; let c = across(st, k, a[1 - k], Math.min(u0, u1), Math.max(u0, u1));
  let s = along(st, k, c, u0), e = along(st, k, c, u1); if (s > e) [s, e] = [e, s]; c = across(st, k, c, s, e); return e - s < MIN ? null : { k, c, s, e };
}
export function addLine(st, l) { if (st.walls.length >= MAX_WALLS) return null; const w = makeWall(...ends(l)); st.walls.push(w); return w; }
// (x, y) 를 지나는 벽을 양쪽으로 다른 벽에 닿을 때까지
export function across2(st, k, x, y) {
  const u = k ? y : x, c = across(st, k, k ? x : y, u, u); let s = 0, e = k ? H : W;
  for (const w of st.walls) { const l = line(w); if (l.k !== k && c > l.s + 1 && c < l.e - 1) { if (l.c <= u) s = Math.max(s, l.c); else e = Math.min(e, l.c); } }
  const c2 = across(st, k, c, s, e); return e - s < MIN ? null : { k, c: c2, s, e };
}
// 벽을 옆으로: 이 벽에 닿아 있던 벽 끝과 문이 따라온다
export function shift(st, w, c) {
  const l = line(w), join = st.walls.filter((o) => o !== w && line(o).k !== l.k).flatMap((o) => { const m = line(o); return m.c >= l.s - 1 && m.c <= l.e + 1 ? ['s', 'e'].filter((q) => Math.abs(m[q] - l.c) < 1).map((q) => ({ o, m, q })) : []; });
  c = across(st, l.k, c, l.s, l.e, w); for (const { m, q } of join) c = q === 's' ? Math.min(c, m.e - MIN) : Math.max(c, m.s + MIN);
  if (c === l.c) return 0; const d = c - l.c, D = st.doors.filter((q) => onWall(w, q.x, q.y)); set(w, { ...l, c }); for (const q of D) q[l.k ? 'x' : 'y'] = c;
  for (const { o, m, q } of join) set(o, { ...m, [q]: c }); return d;
}
export function stretch(st, w, end, u) { // 벽 끝 하나('s'·'e')를 늘이고 줄이기
  const l = line(w); let v = along(st, l.k, l.c, u, w); v = end === 's' ? Math.min(v, l.e - MIN) : Math.max(v, l.s + MIN); const c = across(st, l.k, l.c, end === 's' ? v : l.s, end === 'e' ? v : l.e, w); if (v === l[end] || c !== l.c) return false; set(w, { ...l, [end]: v }); return true;
}
export function remove(st, w) { st.walls = st.walls.filter((o) => o !== w); sweep(st); }
// 벽이 없어진 문은 치우고, 벽 끝 밖으로 나간 문은 안으로
export function sweep(st) { st.doors = st.doors.filter((d) => st.walls.some((w) => onWall(w, d.x, d.y, 1.5))); }
