// 집을 넓힌 뒤에도(875×665·천장 280 → 1240×940·천장 360) 예전 도면을 그대로 쓰게: 옛 상태 → 새 크기 상태.
// 벽·문·바닥은 비율대로 늘이고, 가구는 크기를 그대로 둔 채 벽에 붙은 것은 그 벽을 따라가고 붙어 있던 것끼리는 묶음으로 같이 간다.
// 예전에 저장된 집(판 1·2)과 추천 집(presets.js)이 같이 쓴다.
import { ITEMS } from '../house/catalog.js';

export const OLD = { W: 875, H: 665, T: 15, TI: 12, CEIL: 280 };
const TOUCH = 14, SNUG = 12, NEAR = 45; // 벽에 붙음, 가구끼리 붙음(한 덩어리), 가까움(따라감)
const HANG = new Set(['pendant', 'pendant_trio', 'paper_lantern', 'punching_bag']); // 줄이 천장까지 이어진 것: 줄만 길게

// 새 천장에 맞는 높이(가구 종류의 기본값이나 옛 천장에 맞춰 둔 물건 → 새 값)
export function tall(type, { h, z = 0 }, CEIL) {
  const D = CEIL - OLD.CEIL, d = ITEMS[type];
  if (d.cat === 'Windows') return z < 20 ? { h: h + D, z } : { h: Math.round(h * 1.46), z: Math.round(z * 0.85) }; // 커튼은 위 창틀까지, 블라인드는 커진 창만큼
  if (z < 20) return { h: h >= OLD.CEIL - 10 ? h + D : h, z }; // 기둥
  if (z + h < 250) return { h, z };
  if (HANG.has(type)) return { h: h + D, z };
  if (type === 'chandelier') { const k = Math.round(h * 1.35); return { h: k, z: z + h + D - k }; }
  return { h, z: z + D };
}

const box = (it) => { const r = it.r * Math.PI / 180, c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), hx = (c * it.w + s * it.d) / 2, hy = (s * it.w + c * it.d) / 2; return [it.x - hx, it.y - hy, it.x + hx, it.y + hy]; };
const gapOf = (a, b) => Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
const has = (b, x, y) => x > b[0] && x < b[2] && y > b[1] && y < b[3];

export function grow(st, { W, H, CEIL }) {
  const K = [W / OLD.W, H / OLD.H], P = (q) => [Math.round(q[0] * K[0]), Math.round(q[1] * K[1])];
  // 벽마다 { k 1 = 세로, c 줄, s·e 끝, t 반 두께 }
  const lines = [[[0, 0], [0, OLD.H], OLD.T], [[OLD.W, 0], [OLD.W, OLD.H], OLD.T], [[0, 0], [OLD.W, 0], OLD.T], [[0, OLD.H], [OLD.W, OLD.H], OLD.T], ...st.walls.map((w) => [w.a, w.b, OLD.TI])].map(([a, b, t]) => { const k = a[0] === b[0] ? 1 : 0; return { k, c: a[1 - k], s: Math.min(a[k], b[k]), e: Math.max(a[k], b[k]), t: t / 2 }; });
  const apart = (a, b) => lines.some((l) => { const i = 1 - l.k, u = (a[i] - l.c) * (b[i] - l.c); if (u >= 0) return false; const v = a[l.k] + (b[l.k] - a[l.k]) * (l.c - a[i]) / (b[i] - a[i]); return v > l.s && v < l.e; }); // 벽 너머
  const N = st.items.map((it) => {
    const d = ITEMS[it.type], b = box(it), flat = d.cat === 'Rugs' || it.h < 4 && !d.on, win = d.cat === 'Windows', q = [it.x, it.y], r = ((Math.round(it.r) % 360) + 360) % 360;
    const back = r === 0 ? [1, -1] : r === 90 ? [0, 1] : r === 180 ? [1, 1] : r === 270 ? [0, -1] : null; // 등이 향한 축과 쪽
    const wall = [0, 1].map((ax) => [-1, 1].map((side) => { // 이 축으로 그쪽 벽에 붙어 있나 → 벽 줄
      let best = null; for (const l of lines) { if (l.k !== 1 - ax || q[1 - ax] < l.s - 2 || q[1 - ax] > l.e + 2 || (l.c - q[ax]) * side <= 0) continue; const g = side < 0 ? b[ax] - (l.c + l.t) : l.c - l.t - b[ax + 2]; if (g < TOUCH && (!best || g < best.g)) best = { g, c: l.c }; }
      return best && best.c; }));
    return { it, b, q, flat, win, on: d.on, high: (it.z || 0) >= 180, back, wall, off: [null, null] };
  });
  const free = (n, ax) => n.q[ax] * (K[ax] - 1), stick = (c, ax) => c * (K[ax] - 1);
  const solid = N.filter((n) => !n.flat && !n.win && !n.on && !n.high), link = solid.map((a) => solid.map((b) => (a === b || apart(a.q, b.q) ? 1e9 : gapOf(a.b, b.b))));
  // 붙어 있는 것끼리 한 덩어리
  const team = solid.map((_, i) => i), root = (i) => (team[i] === i ? i : (team[i] = root(team[i]))); link.forEach((L, i) => L.forEach((g, j) => { if (g <= SNUG) team[root(i)] = root(j); }));
  const teams = [...new Set(solid.map((_, i) => root(i)))].map((r) => solid.filter((_, i) => root(i) === r));
  for (const ax of [0, 1]) {
    for (const T of teams) {
      const lean = T.filter((n) => n.back?.[0] === ax && n.wall[ax][n.back[1] < 0 ? 0 : 1] != null); for (const n of lean) n.off[ax] = stick(n.wall[ax][n.back[1] < 0 ? 0 : 1], ax); // 등을 댄 것은 그 벽으로
      const rest = T.filter((n) => n.off[ax] == null), kinds = new Set(lean.map((n) => n.off[ax]));
      if (kinds.size) for (const n of rest) n.off[ax] = lean.reduce((m, o) => (gapOf(n.b, o.b) < gapOf(n.b, m.b) ? o : m)).off[ax];
      else {
        const lo = T.map((n) => n.wall[ax][0]).filter((c) => c != null), hi = T.map((n) => n.wall[ax][1]).filter((c) => c != null);
        if (lo.length && !hi.length) for (const n of T) n.off[ax] = stick(Math.min(...lo), ax); else if (hi.length && !lo.length) for (const n of T) n.off[ax] = stick(Math.max(...hi), ax);
        else if (lo.length) { const m = (Math.min(...T.map((n) => n.b[ax])) + Math.max(...T.map((n) => n.b[ax + 2]))) / 2; for (const n of T) n.off[ax] = m * (K[ax] - 1); } // 양쪽 벽에 닿던 줄은 가운데로
      }
    }
    // 정해지지 않은 덩어리: 가까운 덩어리를 따라가고, 없으면 제 자리 비율대로
    for (let open = teams.filter((T) => T[0].off[ax] == null); open.length;) {
      let best = null; for (const T of open) for (const n of T) solid.forEach((o, j) => { if (o.off[ax] == null) return; const g = link[solid.indexOf(n)][j]; if (g <= NEAR && (!best || g < best.g)) best = { g, T, v: o.off[ax] }; });
      if (!best) { // 서로 가까운 덩어리끼리 한 묶음
        const group = [open[0]]; for (const T of group) for (const U of open) if (!group.includes(U) && T.some((n) => U.some((o) => link[solid.indexOf(n)][solid.indexOf(o)] <= NEAR))) group.push(U);
        const all = group.flat(), m = (Math.min(...all.map((n) => n.b[ax])) + Math.max(...all.map((n) => n.b[ax + 2]))) / 2; for (const n of all) n.off[ax] = m * (K[ax] - 1); open = open.filter((T) => !group.includes(T)); continue;
      }
      for (const n of best.T) n.off[ax] = best.v; open = open.filter((T) => T !== best.T);
    }
    for (const n of N) { // 위에 놓인 것·매단 등은 아래 가구를, 러그는 위에 놓인 가구를 따라간다
      if (n.off[ax] != null) continue; const under = solid.filter((o) => has(o.b, ...n.q) && !apart(o.q, n.q)).sort((a, b) => b.it.h - a.it.h)[0], w = n.wall[ax][0] ?? n.wall[ax][1];
      if (n.win) n.off[ax] = w != null && n.back?.[0] === ax ? stick(w, ax) : free(n, ax);
      else if (under && !n.flat) n.off[ax] = under.off[ax];
      else if (n.flat) { const on = solid.filter((o) => gapOf(o.b, n.b) === 0 && !apart(o.q, n.q)); n.off[ax] = on.length ? on.reduce((s, o) => s + o.off[ax], 0) / on.length : w != null ? stick(w, ax) : free(n, ax); }
      else n.off[ax] = w != null ? stick(w, ax) : free(n, ax);
    }
  }
  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    v: 3, walls: st.walls.map((w) => ({ ...w, a: P(w.a), b: P(w.b) })), doors: st.doors.map((d) => { const [x, y] = P([d.x, d.y]); return { ...d, x, y }; }),
    fin: st.fin.map((f) => { const [x, y] = P([f.x, f.y]); return { ...f, x, y }; }),
    items: N.map(({ it, off, win, back }) => ({ ...it, ...tall(it.type, it, CEIL), x: r1(it.x + off[0]), y: r1(it.y + off[1]), ...(win ? { w: Math.round(it.w * K[back?.[0] === 0 ? 1 : 0]) } : {}) })),
  };
}
