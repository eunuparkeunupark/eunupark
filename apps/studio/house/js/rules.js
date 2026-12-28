// House — AI 가 읽은 도면을 재는 기준표(three·document 없음, 테스트 tests/unit/house-rules.test.mjs).
// 순서: 잉크로 벽 확인(inkOf·dropGhosts) → 적힌 치수에 벽 줄 맞추기(fitLines) → 끊긴 외벽 잇기(closeGaps) → 문·창 규격(openSize·windowFit) → 가구 자리(arrange) → 남은 문제 목록(audit, AI 두 번째 읽기에 그대로 보냄)
import { sub, add, mul, dot, dist, norm, perp, segDist, inPoly, lineX, area } from './util.js';
import { openPos, wallGeo } from './plan.js';

/* ---------- 기준 ---------- */
export const STD = {
  step: 5, // 문·창 폭은 5cm 단위
  head: 210, // 문·창 윗선은 바닥에서 210cm 로 나란히
  width: { swing: [60, 120], double: [110, 240], slide: [90, 500], barn: [70, 180], fold: [60, 300], up: [200, 600], none: [50, 600], window: [40, 500] },
  ink: 0.5, // 벽 자리의 절반도 이어진 선이 없으면 벽이 아니다(글자·무늬)
  clear: 60, // 문 앞은 60cm 비운다
};
export function openSize(leaf, w) { const [lo, hi] = STD.width[leaf] || STD.width.window; return Math.min(hi, Math.max(lo, Math.round(w / STD.step) * STD.step)); }
// 창 높이: 윗선을 문과 같은 높이로. 바닥까지 오는 창은 밑을 두고 키를 줄인다
export function windowFit(d, ceiling) { const top = Math.min(STD.head, ceiling - 10); if (d.s <= 20) return { s: d.s, h: top - d.s }; const h = Math.min(d.h, top - 10); return { s: top - h, h }; }

/* ---------- 벽이 정말 그려져 있나 ---------- */
// 벽마다 ink(0~1): 벽 띠 안에서 가장 잘 이어진 줄 하나가 벽 길이의 얼마를 채우나. 짧게 끊기는 토막(글자 획·점선)은 세지 않고, 문·창 자리는 이어진 것으로 본다. 진짜 벽은 거의 1, 글자 줄은 거의 0
// 믿을 수 있을 때만 true(벽이 옅은 색인 그림에서는 재지 못한다)
export function inkOf(ai, { g, W, H }) {
  const all = []; for (let i = 0; i < g.length; i += 37) all.push(g[i]); all.sort((a, b) => a - b);
  const paper = all[Math.floor(all.length * 0.9)], ink = all[Math.floor(all.length * 0.01)], cut = paper - (paper - ink) * 0.45, spans = [...(ai.doors || []), ...(ai.windows || [])];
  for (const w of ai.walls) delete w.ink; if (paper - ink < 60) return false;
  const dark = (x, y) => { x = Math.round(x); y = Math.round(y); return x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] < cut; };
  let n = 0, ok = 0;
  for (const w of ai.walls) {
    const a = [w.x1, w.y1], b = [w.x2, w.y2], L = dist(a, b); if (L < 14) continue; const d = norm(sub(b, a)), q = perp(d), T = Math.max(3, w.thickness_px), us = [];
    for (let u = Math.min(T, L * 0.15); u <= L - Math.min(T, L * 0.15); u++) { const p = add(a, mul(d, u)); us.push([p[0], p[1], spans.some((o) => segDist(p, [o.x1, o.y1], [o.x2, o.y2]).d < T)]); }
    const tot = us.filter((p) => !p[2]).length; if (tot < 10) continue; let best = 0; const min = Math.min(us.length * 0.6, Math.max(T * 2.5, L * 0.12)), R = Math.ceil(T * 0.75 + 1);
    for (let k = -R; k <= R; k++) {
      let c = 0, run = 0, hit = 0; const end = () => { if (run >= min) c += hit; run = hit = 0; };
      for (const p of us) if (p[2]) run++; else if (dark(p[0] + q[0] * k, p[1] + q[1] * k) || dark(p[0] + q[0] * (k + 1), p[1] + q[1] * (k + 1))) { run++; hit++; } else end();
      end(); best = Math.max(best, c / tot);
    }
    w.ink = Math.round(best * 100) / 100; n++; if (best >= 0.75) ok++;
  }
  return n >= 4 && ok / n >= 0.7;
}
export function dropGhosts(ai) { const keep = ai.walls.filter((w) => !(w.ink < STD.ink)), n = ai.walls.length - keep.length; ai.walls = keep; return n; }

/* ---------- 적힌 치수대로 ---------- */
// 한 축의 벽 줄 lines [{ v 위치, t 두께, len 벽 길이 }] 와 그 축의 치수 dims [{ a, b, cm }] → 새 위치 v 의 배열.
// 치수가 벽 가운데끼리인지 안쪽·바깥 면끼리인지는 잰 길이와 가장 잘 맞는 쪽으로 정하고, 잰 자리와 3cm·2% 넘게 다른 치수는 잘못 읽은 것으로 보고 버린다
export function fitLines(lines, dims) {
  const v = lines.map((l) => l.v), ties = [];
  for (const d of dims) {
    const [a, b] = d.a < d.b ? [d.a, d.b] : [d.b, d.a]; let best = null;
    lines.forEach((p, i) => lines.forEach((q, j) => {
      if (q.v <= p.v || Math.abs(p.v - a) > p.t + 15 || Math.abs(q.v - b) > q.t + 15) return;
      for (const [s, e] of [[0, 0], [1, -1], [-1, 1]]) { const off = e * q.t / 2 - s * p.t / 2, miss = Math.abs(q.v - p.v + off - d.cm), e2 = miss + 0.25 * (Math.abs(p.v + s * p.t / 2 - a) + Math.abs(q.v + e * q.t / 2 - b)); if (miss <= Math.max(3, d.cm * 0.02) && (!best || e2 < best.e2)) best = { i, j, D: d.cm - off, e2 }; }
    }));
    if (best) ties.push(best);
  }
  if (!ties.length) return v;
  for (let n = 0; n < 400; n++) for (let i = 0; i < v.length; i++) { let s = lines[i].v * 0.02, w = 0.02; for (const t of ties) { if (t.i === i) { s += v[t.j] - t.D; w++; } if (t.j === i) { s += v[t.i] + t.D; w++; } } v[i] = s / w; }
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] < (lines[i].v - lines[i - 1].v) * 0.5) return lines.map((l) => l.v); // 순서가 뒤집히면 쓰지 않는다
  return v;
}
// 옛 줄 위치 → 새 위치로 옮기는 함수(사이는 비례로)
export function warpOf(from, to) {
  if (!from.length) return (x) => x;
  return (x) => { let i = 0; while (i < from.length && from[i] < x) i++; if (!i) return x + to[0] - from[0]; if (i === from.length) return x + to[i - 1] - from[i - 1]; const k = (x - from[i - 1]) / (from[i] - from[i - 1] || 1); return to[i - 1] + (to[i] - to[i - 1]) * k; };
}

/* ---------- 끊긴 벽 잇기 ---------- */
// segs [{ a, b, ext }]. 홀로 끝난 두 끝이 가까우면: 직각이면 모서리로, 한 줄이면 이어 붙인다. 실내 벽은 그 틈에 문·창이 읽혔을 때만(그냥 트인 곳을 막지 않게)
export function closeGaps(segs, spans = [], max = 90) {
  const free = () => segs.flatMap((s) => ['a', 'b'].map((e) => ({ s, e, q: s[e], o: s[e === 'a' ? 'b' : 'a'] }))).filter((f) => !segs.some((o) => o !== f.s && segDist(f.q, o.a, o.b).d < 1));
  let n = 0;
  for (let again = true; again && n < 40;) {
    again = false; const F = free(), pairs = [];
    F.forEach((A, i) => F.slice(i + 1).forEach((B) => { const d = dist(A.q, B.q); if (A.s !== B.s && d < max) pairs.push([d, A, B]); })); pairs.sort((p, q) => p[0] - q[0]);
    for (const [, A, B] of pairs) {
      const da = norm(sub(A.q, A.o)), db = norm(sub(B.q, B.o)), par = Math.abs(dot(da, db)), mid = mul(add(A.q, B.q), 0.5);
      if (!(A.s.ext && B.s.ext) && !spans.some((o) => segDist(mid, o[0], o[1]).d < 12)) continue;
      if (par < 0.3) { const x = lineX(A.q, da, B.q, db); if (!x || dot(sub(x, A.q), da) < -25 || dot(sub(x, B.q), db) < -25) continue; for (const f of [A, B]) f.s[f.e] = x.slice(); }
      else if (par > 0.99 && Math.abs(dot(sub(B.q, A.q), perp(da))) < 3 && dot(sub(B.q, A.q), da) > 0) A.s[A.e] = B.q.slice(); else continue;
      n++; again = true; break;
    }
  }
  return n;
}

/* ---------- 가구 ---------- */
const box = (it) => { const a = it.r * Math.PI / 180; return { c: [it.x, it.y], u: [Math.cos(a), Math.sin(a)], v: [-Math.sin(a), Math.cos(a)], hw: it.w / 2, hd: it.d / 2 }; };
// 겹친 두 직사각형: b 를 밀어낼 가장 짧은 거리와 방향(안 겹치면 null)
export function overlap(a, b) {
  const D = sub(b.c, a.c); let best = null;
  for (const n of [a.u, a.v, b.u, b.v]) { const r = (o) => o.hw * Math.abs(dot(o.u, n)) + o.hd * Math.abs(dot(o.v, n)), p = dot(D, n), d = r(a) + r(b) - Math.abs(p); if (d <= 0.01) return null; if (!best || d < best.d) best = { d, n: p < 0 ? mul(n, -1) : n }; }
  return best;
}
const flat = (it) => /^rug|mat$/.test(it.type), TUCK = /chair|stool|bench|pouf/;
// 바닥에 서서 자리를 차지하는 가구끼리만 본다(깔개·벽걸이·위에 얹는 것·매다는 것·식탁 밑 의자는 겹쳐도 됨)
const solid = (it, D) => !flat(it) && it.d > 5 && !D[it.type]?.on && (it.z || 0) < 40;
const clash = (a, b, D) => solid(a, D) && solid(b, D) && !(TUCK.test(a.type) && /Table|Desk|Kitchen/.test(D[b.type]?.cat)) && !(TUCK.test(b.type) && /Table|Desk|Kitchen/.test(D[a.type]?.cat));
export function doorZones(p, G = wallGeo(p)) {
  return p.opens.filter((o) => o.kind === 'door').map((o) => { const q = openPos(p, o, G); return q && { c: q.c, u: q.g.d, v: q.g.n, hw: o.w / 2, hd: q.g.w.t / 2 + STD.clear }; }).filter(Boolean);
}
// 그림에 있는 가구는 읽기 오차만큼만(25cm) 고치고, AI 가 새로 넣은 가구(it.made)는 기준을 못 지키면 뺀다. hug = 벽에 붙이기
export function arrange(p, D, hug = () => {}) {
  const G = wallGeo(p), zones = doorZones(p, G), size = (it) => it.w * it.d, roomOf = (it) => p.rooms.find((r) => inPoly([it.x, it.y], r.pts));
  // 1) 같은 물건을 두 번 읽은 것
  p.items = p.items.filter((it, i) => !p.items.slice(0, i).some((o) => o.type === it.type && dist([o.x, o.y], [it.x, it.y]) < Math.min(it.w, it.d) * 0.4));
  // 2) 겹침·문 앞
  for (let n = 0; n < 4; n++) {
    let moved = false;
    for (let i = 0; i < p.items.length; i++) for (let j = i + 1; j < p.items.length; j++) {
      const [a, b] = [p.items[i], p.items[j]]; if (!clash(a, b, D)) continue; const [big, small] = (a.made ? 0 : 1e9) + size(a) >= (b.made ? 0 : 1e9) + size(b) ? [a, b] : [b, a], o = overlap(box(big), box(small));
      if (!o || o.d < 0.6 || o.d > (small.made ? 80 : 25)) continue; const was = [small.x, small.y, roomOf(small)]; small.x += o.n[0] * o.d; small.y += o.n[1] * o.d; if (roomOf(small) !== was[2]) { small.x = was[0]; small.y = was[1]; } else moved = true;
    }
    for (const it of p.items) if (solid(it, D)) for (const z of zones) {
      const o = overlap(z, box(it)); if (!o || o.d < 1 || o.d > (it.made ? 120 : 25)) continue; const s = Math.sign(dot(sub([it.x, it.y], z.c), z.u)) || 1, u = z.u, need = z.hw + it.w / 2 * Math.abs(dot(box(it).u, u)) + it.d / 2 * Math.abs(dot(box(it).v, u)) - Math.abs(dot(sub([it.x, it.y], z.c), u)); // 벽을 따라 옆으로 비킨다
      if (need > (it.made ? 120 : 25)) continue; const was = [it.x, it.y, roomOf(it)]; it.x += u[0] * s * need; it.y += u[1] * s * need; if (roomOf(it) !== was[2]) { it.x = was[0]; it.y = was[1]; } else moved = true;
    }
    for (const it of p.items) if (!flat(it)) hug(it, G); if (!moved) break;
  }
  // 3) 나란한 주방 가구는 빈틈없이
  const K = p.items.filter((it) => D[it.type]?.cat === 'Kitchen' && solid(it, D)), row = (it) => dot([it.x, it.y], box(it).u); K.sort((a, b) => a.r - b.r || row(a) - row(b));
  for (const a of K) for (const b of K) { if (a === b || a.r !== b.r) continue; const A = box(a), d = sub([b.x, b.y], A.c), u = dot(d, A.u), gap = u - a.w / 2 - b.w / 2; if (gap > 0.1 && gap < 15 && Math.abs(dot(d, A.v)) < 12) { b.x -= A.u[0] * gap; b.y -= A.u[1] * gap; } }
  // 4) 새로 넣은 가구가 아직도 문을 막거나 겹치거나 방 밖이면 뺀다
  p.items = p.items.filter((it) => { if (!it.made || !solid(it, D)) return true; if (!roomOf(it)) return false; const b = box(it); return !zones.some((z) => (overlap(z, b)?.d || 0) > 8) && !p.items.some((o) => o !== it && clash(it, o, D) && !(o.made && size(o) < size(it)) && (overlap(box(o), b)?.d || 0) > 8); });
  for (const it of p.items) delete it.made;
}
// 이름이 없는 방은 안에 있는 가구로 정하고, 같은 이름은 번호를 붙인다
const BY_ITEM = [[/^(toilet|bathtub|tub_|shower|vanity)/, 'Bathroom'], [/^(stove|sink$|counter|fridge|island)/, 'Kitchen'], [/^(bed_|bunk|crib)/, 'Bedroom'], [/^(sofa|sectional|loveseat)/, 'Living Room'], [/^(dining|round_table)/, 'Dining Room'], [/^desk/, 'Office'], [/^(wardrobe|open_wardrobe)/, 'Closet'], [/^(washer|dryer)/, 'Laundry'], [/^car$/, 'Garage']];
export function nameRooms(p, named) {
  for (const r of p.rooms) if (!named.has(r)) { const T = p.items.filter((it) => inPoly([it.x, it.y], r.pts)).map((it) => it.type), hit = BY_ITEM.find(([re]) => T.some((t) => re.test(t))); if (hit) r.name = hit[1]; }
  const n = {}; for (const r of p.rooms) if (r.name && r.name !== 'Room') { n[r.name] = (n[r.name] || 0) + 1; if (n[r.name] > 1) r.name = `${r.name} ${n[r.name]}`; }
}

/* ---------- 남은 문제 ---------- */
// r = toPlan 결과 { plan, k, at(px) → cm }, trusted = 잉크를 믿을 수 있나. → [{ w 무게, t 문장 }]
export function audit(ai, r, trusted) {
  const out = [], say = (w, t) => out.push({ w, t }), P = (q) => `(${Math.round(q[0])}, ${Math.round(q[1])})`, N = Math.round, { plan: p, k } = r;
  const ends = (w) => [[w.x1, w.y1], [w.x2, w.y2]], touch = (q, w) => ai.walls.some((o) => o !== w && segDist(q, ...ends(o)).d < Math.max(4, (o.thickness_px + w.thickness_px) * 0.6));
  for (const w of ai.walls) {
    if (trusted && w.ink < 0.75) say(3, `Wall ${w.id}: only ${N(w.ink * 100)}% of its length has a continuous drawn line. It may be shifted, too long, or text or a symbol and not a wall.`);
    if (w.exterior) for (const q of ends(w)) if (!touch(q, w)) say(4, `Outer wall ${w.id} ends at ${P(q)} without meeting another wall, so the outline is open.`);
  }
  for (const [list, L, n0] of [[ai.doors || [], 'D', 'Door'], [ai.windows || [], 'W', 'Window']]) list.forEach((o, i) => {
    const m = [(o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2], w = ai.walls.map((q) => [segDist(m, ...ends(q)).d - q.thickness_px / 2, q]).sort((a, b) => a[0] - b[0])[0], cm = dist([o.x1, o.y1], [o.x2, o.y2]) * k;
    if (!w || w[0] > w[1].thickness_px * 0.6 + 3) say(3, `${n0} ${L}${i + 1} at ${P(m)} is not on any wall.`); else if (L === 'W' && !w[1].exterior) say(1, `Window W${i + 1} is in wall ${w[1].id}, which you marked as an inside wall.`);
    if (cm < (L === 'D' ? 50 : 30) || cm > 600) say(2, `${n0} ${L}${i + 1} comes out ${N(cm)} cm wide, which is not a real size.`);
  });
  const seen = new Map();
  for (const m of ai.rooms || []) { const f = p.rooms.find((q) => inPoly(r.at([m.x, m.y]), q.pts)); if (!f) say(4, `The room "${m.name}" at ${P([m.x, m.y])} is not enclosed: a wall around it is missing or stops short.`); else if (seen.has(f)) say(3, `"${seen.get(f)}" and "${m.name}" are in one space with no wall between them. Add the missing wall, or keep one name if it really is one open room.`); else seen.set(f, m.name); }
  const nm = (q) => q.c || (q.c = r.px(q.pts.reduce((s, v) => add(s, v), [0, 0]).map((v) => v / q.pts.length)));
  for (const f of p.rooms) if (!seen.has(f) && Math.abs(area(f.pts)) > 15000) say(2, `The enclosed space around ${P(nm({ pts: f.pts }))} has no name.`);
  const zones = doorZones(p); for (const [f, m] of seen) if (Math.abs(area(f.pts)) > 15000 && !zones.some((z) => [1, -1].some((s) => inPoly(add(z.c, mul(z.v, s * (z.hd - STD.clear + 5))), f.pts)))) say(2, `"${m}" has no door or opening.`);
  const ks = (ai.dimensions || []).map((d) => ({ d, k: d.cm / (dist([d.x1, d.y1], [d.x2, d.y2]) || 1) })); for (const q of ks) if (Math.abs(q.k / k - 1) > 0.06) say(2, `The length "${String(q.d.text).slice(0, 24)}" (${N(q.d.cm)} cm) doesn't fit the scale of the others: between its two points the plan measures ${N(q.d.cm * k / q.k)} cm. Check the number and both end points.`);
  const dw = (ai.doors || []).filter((o) => /^door(_flush|_six|_glass)?$/.test(o.type)).map((o) => dist([o.x1, o.y1], [o.x2, o.y2]) * k).sort((a, b) => a - b), md = dw[dw.length >> 1]; if (dw.length >= 2 && (md < 60 || md > 115)) say(4, `Inside doors come out ${N(md)} cm wide. Real ones are 70 to 90 cm, so the scale is probably wrong.`);
  (ai.furniture || []).forEach((f, i) => { if (f.drawn !== false && p.rooms.length && !p.rooms.some((q) => inPoly(r.at([f.x, f.y]), q.pts)) && !/^(car|sunbed|patio|plant|palm|column|stairs)/.test(f.type)) say(1, `Furniture F${i + 1} (${f.type}) is outside every room.`); });
  return out.sort((a, b) => b.w - a.w);
}
export const scoreOf = (issues) => issues.reduce((s, i) => s + i.w, 0);
