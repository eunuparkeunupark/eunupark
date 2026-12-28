// House — 사진 → AI(서버 ../api/floorplan, Claude) → 벽·문·창·방·가구·마감.
// ① 읽기 → ② 그림의 어두운 벽 띠에 픽셀 단위로 맞추기(refine) → ③ 기준표(rules.js)로 재서 문제 목록 만들기 → ④ 겹쳐 그린 그림 + 문제 목록을 주고 다시 읽기, 둘 중 문제가 적은 쪽 → ⑤ 도면(cm)으로 정리(toPlan)
import { dist, sub, add, mul, dot, cross, norm, perp, segDist, uid, inPoly } from './util.js';
import { emptyPlan, addWall, tidy, syncRooms, wallAt, clampOpen, roomSides, wallGeo } from './plan.js';
import { inkOf, dropGhosts, fitLines, warpOf, closeGaps, openSize, windowFit, arrange, nameRooms, audit, scoreOf } from './rules.js';
import { OPENINGS, ITEMS, FLOORS, WALLS, restZ } from './catalog.js';

// 모델이 줄이지 않고 그대로 보는 가장 큰 크기(긴 변 2576px · 28px 칸 4784개). 이 크기로 보내면 돌아온 좌표를 그대로 쓸 수 있다
export function fitSize(w, h, up = 1400) {
  const fits = (a, b) => Math.ceil(a / 28) * 28 <= 2576 && Math.ceil(b / 28) * 28 <= 2576 && Math.ceil(a / 28) * Math.ceil(b / 28) <= 4784;
  let k = Math.max(1, up / Math.max(w, h)); // 작은 그림은 키워서 좌표를 더 잘게
  for (; k > 0.01; k *= 0.995) { const a = Math.max(1, Math.round(w * k)), b = Math.max(1, Math.round(h * k)); if (fits(a, b)) return [a, b]; }
  return [w, h];
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const jpeg = (c, max = 2_000_000) => { let s = ''; for (const q of [0.92, 0.85, 0.76, 0.66, 0.55]) { s = c.toDataURL('image/jpeg', q); if (s.length < max) break; } return s; };
const open = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file isn’t an image')); i.src = src; });

// 그림 파일 → JPEG data URL (+ 크기). ai = AI 가 보는 가장 큰 크기로
export async function loadImage(file, max = 1568, q = 0.86, ai = false) {
  const url = URL.createObjectURL(file);
  try {
    const img = await open(url), k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const [W, H] = ai ? fitSize(img.naturalWidth, img.naturalHeight) : [Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k))];
    const c = canvas(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
    return { src: ai ? jpeg(c) : c.toDataURL('image/jpeg', q), width: W, height: H };
  } finally { URL.revokeObjectURL(url); }
}
// 저장용으로 더 작게(따라 그리기 배경은 문서 안에 같이 저장되므로)
export async function shrink(src, max = 1200, q = 0.7) {
  const img = await open(src), k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = canvas(Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k)), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q);
}

async function call(token, body) {
  const r = await fetch('../api/floorplan', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `The AI server answered ${r.status}`); return j;
}
// 읽기 → 겹쳐 보고 고치기 → 픽셀 맞추기. 두 번째가 실패하면 첫 번째 답을 쓴다
export async function readImage(image, { token, knownWidthCm, furnish, say = () => {} }) {
  const base = { image: image.src, width: image.width, height: image.height, knownWidthCm: knownWidthCm || undefined, furnish: !!furnish };
  say('Reading the image… this can take a couple of minutes.');
  let ai = await call(token, { mode: 'read', ...base });
  if (ai.image_kind === 'other' || !(ai.walls || []).length) throw new Error(ai.note || 'No walls were found in that image');
  if (ai.image_kind !== 'floor_plan') return ai;
  const img = await open(image.src), gray = grayOf(img, image.width, image.height);
  const measure = (a) => { refine(a, gray); const ok = inkOf(a, gray); return { ai: a, ok, issues: audit(a, toPlan(a, image, knownWidthCm), ok) }; };
  let best = measure(ai);
  say(`Found ${ai.walls.length} walls and ${ai.rooms.length} rooms. ${best.issues.length ? `Measured ${best.issues.length} things to fix` : 'Checking them'} against the image…`);
  try {
    const reading = { ...ai, walls: ai.walls.map(({ ink, ...w }) => w) };
    const b = await call(token, { mode: 'check', ...base, reading, issues: best.issues.slice(0, 40).map((i) => i.t), overlay: jpeg(overlay(img, ai, image.width, image.height), 1_700_000) });
    if (b.image_kind === 'floor_plan' && (b.walls || []).length >= ai.walls.length * 0.6) { const m = measure(b); if (scoreOf(m.issues) <= scoreOf(best.issues)) best = m; } // 고친 답이 더 나빠졌으면 첫 번째를 쓴다
  } catch (e) { console.warn('check', e); }
  if (best.ok) dropGhosts(best.ai); // 그림에 이어진 선이 없는 벽(글자·기호를 벽으로 읽은 것)은 뺀다
  return best.ai;
}
// 읽은 결과를 흐린 원본 위에 그린다(AI 가 스스로 맞춰 보는 그림)
export function overlay(img, ai, W, H) {
  const c = canvas(W, H), x = c.getContext('2d'), u = Math.max(W, H) / 1400; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.globalAlpha = 0.5; x.drawImage(img, 0, 0, W, H); x.globalAlpha = 1;
  const line = (a, b, d, e, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); }, tag = (t, a, b, col) => { x.font = `700 ${Math.round(15 * u)}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 4 * u; x.strokeStyle = '#fff'; x.strokeText(t, a, b); x.fillStyle = col; x.fillText(t, a, b); };
  for (const w of ai.walls) { x.globalAlpha = 0.38; line(w.x1, w.y1, w.x2, w.y2, '#e00020', Math.max(3, w.thickness_px)); x.globalAlpha = 1; line(w.x1, w.y1, w.x2, w.y2, '#e00020', 1.5 * u); }
  (ai.furniture || []).forEach((f, i) => { x.save(); x.translate(f.x, f.y); x.rotate(f.facing * Math.PI / 180); x.strokeStyle = '#e07800'; x.lineWidth = 1.5 * u; x.strokeRect(-f.w_px / 2, -f.d_px / 2, f.w_px, f.d_px); line(-f.w_px / 2, f.d_px / 2, f.w_px / 2, f.d_px / 2, '#e07800', 5 * u); x.restore(); tag('F' + (i + 1), f.x, f.y, '#b85c00'); });
  (ai.windows || []).forEach((o, i) => { line(o.x1, o.y1, o.x2, o.y2, '#0060ff', 6 * u); tag('W' + (i + 1), (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2 + 16 * u, '#0040c0'); });
  (ai.doors || []).forEach((o, i) => { const m = [(o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2]; line(o.x1, o.y1, o.x2, o.y2, '#00963c', 6 * u); line(m[0], m[1], o.swing_x, o.swing_y, '#00963c', 2 * u); if (o.hinge !== 'none') { x.fillStyle = '#00963c'; x.beginPath(); x.arc(o.hinge === 'end' ? o.x2 : o.x1, o.hinge === 'end' ? o.y2 : o.y1, 7 * u, 0, 7); x.fill(); } tag('D' + (i + 1), o.swing_x, o.swing_y, '#007a30'); });
  for (const w of ai.walls) tag(String(w.id), w.x1 * 0.6 + w.x2 * 0.4, w.y1 * 0.6 + w.y2 * 0.4, '#b00018');
  for (const r of ai.rooms || []) tag(r.name, r.x, r.y, '#7a20c0'); return c;
}

/* ---------- 픽셀 맞추기 ---------- */
export function grayOf(img, W, H) { const c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, g = new Uint8Array(W * H); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; return { g, W, H }; }
// 수평·수직 벽을 그림에서 실제로 어두운 띠(속이 찬 벽) 또는 두 줄(속이 빈 벽) 가운데로 옮기고, 문·창 끝은 띠가 끊기는 곳에 맞춘다
export function refine(ai, { g, W, H }) {
  const all = []; for (let i = 0; i < g.length; i += 37) all.push(g[i]); all.sort((a, b) => a - b);
  const paper = all[Math.floor(all.length * 0.9)], ink = all[Math.floor(all.length * 0.01)], cutv = paper - (paper - ink) * 0.45; if (paper - ink < 60) return ai; // 대비가 없으면 그대로
  const dark = (hz, along, across) => { const x = Math.round(hz ? along : across), y = Math.round(hz ? across : along); return x >= 0 && y >= 0 && x < W && y < H && g[y * W + x] < cutv ? 1 : 0; };
  const spans = [...(ai.doors || []), ...(ai.windows || [])];
  for (const w of ai.walls) {
    const dx = Math.abs(w.x2 - w.x1), dy = Math.abs(w.y2 - w.y1), hz = dx > dy, L = Math.max(dx, dy); w._hz = null; if (Math.min(dx, dy) > L * 0.03 || L < 14) continue;
    const c0 = hz ? (w.y1 + w.y2) / 2 : (w.x1 + w.x2) / 2, u0 = hz ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2), T = Math.max(3, Math.min(60, w.thickness_px)), R = Math.ceil(T * 1.1 + 4), us = [];
    for (let u = u0 + Math.min(T, L * 0.15); u <= u0 + L - Math.min(T, L * 0.15); u += 1) { const x = hz ? u : c0, y = hz ? c0 : u; if (!spans.some((o) => segDist([x, y], [o.x1, o.y1], [o.x2, o.y2]).d < T)) us.push(u); }
    if (us.length < 8) continue;
    const f = []; for (let k = -R; k <= R; k++) { let n = 0; for (const u of us) n += dark(hz, u, c0 + k); f.push(n / us.length); }
    const runs = []; for (let i = 0; i < f.length; i++) if (f[i] > 0.6) { let j = i; while (j + 1 < f.length && f[j + 1] > 0.6) j++; runs.push([i - R, j - R]); i = j; }
    if (!runs.length) continue;
    // 속이 찬 띠 하나, 아니면 두께가 비슷한 줄 두 개
    let best = null; const cand = (lo, hi, solid) => { const t = hi - lo + 1, m = (lo + hi) / 2, e = Math.abs(m) + Math.abs(t - T) * 0.7 - (solid ? 1.5 : 0); if (t > T * 0.45 && t < T * 1.9 && Math.abs(m) < T * 0.95 && (!best || e < best.e)) best = { m, t, e, solid }; };
    runs.forEach(([a, b], i) => { cand(a, b, true); for (let j = i + 1; j < runs.length; j++) cand(a, runs[j][1], false); });
    if (!best) continue;
    const c = c0 + best.m; if (hz) w.y1 = w.y2 = c; else w.x1 = w.x2 = c; w.thickness_px = best.t; w._hz = hz; w._solid = best.solid; w._c = c;
  }
  for (const o of spans) {
const m = [(o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2], hv = Math.abs(o.x2 - o.x1) > Math.abs(o.y2 - o.y1); let w = null, bd = 1e9; // 벽 번호는 틀릴 수 있으니 가까운지 확인하고, 번호가 맞으면 조금 더 믿는다
    for (const q of ai.walls) { if (q._hz !== hv) continue; const d = segDist(m, [q.x1, q.y1], [q.x2, q.y2]).d - (q.id === o.wall ? q.thickness_px * 0.5 : 0); if (d < q.thickness_px * 1.3 && d < bd) { bd = d; w = q; } }
    if (!w) continue;
    const hz = w._hz, len = Math.hypot(o.x2 - o.x1, o.y2 - o.y1), r = Math.max(6, Math.min(len * 0.2, 40)); if (hz) o.y1 = o.y2 = w._c; else o.x1 = o.x2 = w._c; if (!w._solid || len < 12) continue;
    const h = w.thickness_px * 0.3, d = (u) => { let n = 0, q = 0; for (let k = -h; k <= h; k += Math.max(1, h / 3)) { n += dark(hz, u, w._c + k); q++; } return n / q; };
    const a = hz ? 'x' : 'y', lo = o[a + '1'] < o[a + '2'] ? '1' : '2', hi = lo === '1' ? '2' : '1';
    for (const [e, s] of [[lo, -1], [hi, 1]]) { const v = o[a + e]; let hit = null; for (let k = -r; k <= r; k++) { const u = v + k, inn = (d(u - s) + d(u - 2 * s) + d(u - 3 * s)) / 3, out = (d(u + s) + d(u + 2 * s) + d(u + 3 * s)) / 3; if (out > 0.8 && inn < 0.35 && (hit == null || Math.abs(k) < Math.abs(hit))) hit = k; } if (hit != null) o[a + e] = v + hit; }
  }
  for (const w of ai.walls) { delete w._hz; delete w._solid; delete w._c; } return ai;
}

/* ---------- 도면으로 ---------- */
const FLOOR_OF = [[/bath|toilet|wc|shower|laundry|utility/i, 'tile'], [/kitchen/i, 'gray_tile'], [/balcony|terrace|porch|veranda/i, 'terracotta'], [/garage|storage|boiler/i, 'concrete'], [/entry|entrance|foyer/i, 'slate'], [/bed|kid|nursery/i, 'oak'], [/office|study/i, 'walnut']];
const median = (a) => { const s = a.filter((v) => isFinite(v)).sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; };
const R5 = (v) => Math.round(v), HEX = /^#[0-9a-f]{6}$/i, clampN = (v, a, b) => Math.min(b, Math.max(a, v));
const STRETCH = /counter|island|wardrobe|shel|bookcase|cabinet|closet|sideboard|desk|table|rug|curtain|blind|bench|mirror/;
const OLD = { swing: 'door', double: 'door_double', sliding: 'door_slide', opening: 'door_open' };
// 1px 이 몇 cm 인지: 적어 준 전체 폭 → 도면에 적힌 치수들(서로 맞는 것의 가운데 값) → AI 가 말한 값
export function scaleOf(ai, image, knownWidthCm) {
  const W = ai.walls || [], xs = W.flatMap((w) => [w.x1, w.x2]), span = Math.max(...xs) - Math.min(...xs);
  if (knownWidthCm > 50 && span > 10) return knownWidthCm / span;
  const ks = (ai.dimensions || []).map((d) => ({ k: d.cm / Math.hypot(d.x2 - d.x1, d.y2 - d.y1), px: Math.hypot(d.x2 - d.x1, d.y2 - d.y1) })).filter((d) => d.px > 24 && d.k > 0.03 && d.k < 60), m = median(ks.map((d) => d.k)), ok = ks.filter((d) => Math.abs(d.k / m - 1) < 0.06);
  if (ok.length >= 2 || (ok.length && Math.abs(ok[0].k / ai.cm_per_pixel - 1) < 0.15)) return ok.reduce((s, d) => s + d.k * d.px, 0) / ok.reduce((s, d) => s + d.px, 0); // 긴 치수를 더 믿는다
  const k = +ai.cm_per_pixel; return k > 0.03 && k < 60 ? k : 1000 / Math.max(image.width, image.height); // 모르면 긴 변 10m
}
// AI 답(픽셀) → 새 도면(cm). 좌표를 정리한다: 거의 수평·수직이면 똑바로, 가까운 끝점은 하나로, T 자 이음은 벽 위로.
export function toPlan(ai, image, knownWidthCm) {
  const W = ai.walls || [], k = scaleOf(ai, image, knownWidthCm);
  const tExt = median(W.filter((w) => w.exterior).map((w) => w.thickness_px * k)), tInt = median(W.filter((w) => !w.exterior).map((w) => w.thickness_px * k));
  const th = (w) => { const m = (w.exterior ? tExt : tInt) || 15, v = w.thickness_px * k; return Math.round(clampN(Math.abs(v / m - 1) < 0.3 ? m : v || m, 6, 45)); }; // 거의 같은 두께는 하나로, 다른 벽은 다르게
  let segs = W.map((w) => ({ a: [w.x1 * k, w.y1 * k], b: [w.x2 * k, w.y2 * k], t: th(w), ext: !!w.exterior })).filter((s) => dist(s.a, s.b) > 8);
  // 1) 똑바로(4° 안)
  for (const s of segs) {
    const d = sub(s.b, s.a), ang = Math.abs(Math.atan2(d[1], d[0]) * 180 / Math.PI) % 180;
    if (ang < 4 || ang > 176) { const y = (s.a[1] + s.b[1]) / 2; s.a[1] = s.b[1] = y; } else if (Math.abs(ang - 90) < 4) { const x = (s.a[0] + s.b[0]) / 2; s.a[0] = s.b[0] = x; }
  }
  // 2) 같은 줄에 있는 수평·수직 벽은 좌표를 맞춘다(길이로 무게를 준 평균)
  const tol = clampN((tExt || 20) * 0.7, 8, 22);
  for (const axis of [0, 1]) {
    const lines = segs.filter((s) => s.a[axis] === s.b[axis]).sort((p, q) => p.a[axis] - q.a[axis]);
    for (let i = 0; i < lines.length;) {
      let j = i; while (j + 1 < lines.length && lines[j + 1].a[axis] - lines[i].a[axis] < tol * 0.5) j++;
      const grp = lines.slice(i, j + 1), wt = grp.map((g) => dist(g.a, g.b)), v = grp.reduce((s, g, n) => s + g.a[axis] * wt[n], 0) / wt.reduce((s, n) => s + n, 0);
      for (const g of grp) g.a[axis] = g.b[axis] = v; i = j + 1;
    }
  }
  // 2-1) 적힌 치수가 있으면 벽 줄 사이를 그 숫자로. 문·창·가구도 같은 만큼 따라간다
  const warp = [0, 1].map((axis) => {
    const at = new Map(); for (const s of segs) if (s.a[axis] === s.b[axis]) { const l = at.get(s.a[axis]) || { v: s.a[axis], t: 0, len: 0 }, L = dist(s.a, s.b); if (L > l.len) { l.len = L; l.t = s.t; } at.set(l.v, l); }
    const lines = [...at.values()].sort((p, q) => p.v - q.v), n = ['x', 'y'][axis], m = ['y', 'x'][axis];
    const dims = knownWidthCm > 50 ? [] : (ai.dimensions || []).filter((d) => Math.abs(d[n + 1] - d[n + 2]) > 8 * Math.abs(d[m + 1] - d[m + 2])).map((d) => ({ a: d[n + 1] * k, b: d[n + 2] * k, cm: d.cm }));
    return warpOf(lines.map((l) => l.v), fitLines(lines, dims));
  }), Q = (x, y) => [warp[0](x * k), warp[1](y * k)];
  for (const s of segs) for (const e of ['a', 'b']) s[e] = [warp[0](s[e][0]), warp[1](s[e][1])];
  // 3) 모서리: 가까운 두 끝점은 두 벽이 만나는 점으로(축에 나란한 벽은 자기 줄을 지킨다), 그다음 T 자 이음
  const hv = (s) => (s.a[1] === s.b[1] ? 1 : s.a[0] === s.b[0] ? 0 : -1); // 1 수평, 0 수직, -1 비스듬
  const ends = segs.flatMap((s) => [{ s, q: s.a }, { s, q: s.b }]), near = Math.max(tol, 14);
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const A = ends[i], B = ends[j]; if (A.s === B.s || dist(A.q, B.q) >= near) continue; const ha = hv(A.s), hb = hv(B.s);
    let m = mul(add(A.q, B.q), 0.5); if (ha === 1 && hb === 0) m = [B.q[0], A.q[1]]; else if (ha === 0 && hb === 1) m = [A.q[0], B.q[1]]; else if (ha >= 0 && hb < 0) m = A.q.slice(); else if (hb >= 0 && ha < 0) m = B.q.slice();
    if (ha === 1 && hb === 1 && Math.abs(A.q[1] - B.q[1]) > 0.01) continue; if (ha === 0 && hb === 0 && Math.abs(A.q[0] - B.q[0]) > 0.01) continue; // 나란히 비낀 벽은 합치지 않음
    A.q[0] = B.q[0] = m[0]; A.q[1] = B.q[1] = m[1];
  }
  for (const s of segs) for (const [e, f] of [['a', 'b'], ['b', 'a']]) {
    const q = s[e], d = norm(sub(q, s[f])); let best = null;
    for (const o of segs) {
      if (o === s) continue; const r = segDist(q, o.a, o.b); if (r.d < 0.01) { best = null; break; }
      const lim = Math.max(near, o.t * 0.9); if (r.d >= lim) continue; // 벽을 자기 방향으로 늘이거나 줄여 상대 벽의 가운데 줄에 닿게
      const n = perp(norm(sub(o.b, o.a))), den = dot(d, n); if (Math.abs(den) < 0.2) continue; const u = dot(sub(o.a, q), n) / den; if (Math.abs(u) < lim * 1.6 && (!best || Math.abs(u) < Math.abs(best))) best = u;
    }
    if (best != null) { q[0] += d[0] * best; q[1] += d[1] * best; }
  }
  closeGaps(segs, [...(ai.doors || []), ...(ai.windows || [])].map((o) => [Q(o.x1, o.y1), Q(o.x2, o.y2)]));
  segs = segs.filter((s) => dist(s.a, s.b) >= 60 || segs.some((o) => o !== s && [s.a, s.b].some((q) => segDist(q, o.a, o.b).d < 2) || [o.a, o.b].some((q) => segDist(q, s.a, s.b).d < 2))); // 어디에도 닿지 않는 짧은 조각은 벽이 아니다
  // 4) 0,0 에서 시작, 1cm 단위
  const xs = segs.flatMap((s) => [s.a[0], s.b[0]]), ys = segs.flatMap((s) => [s.a[1], s.b[1]]);
  const ox = xs.length ? Math.min(...xs) : 0, oy = ys.length ? Math.min(...ys) : 0;
  const C = (q) => [R5(q[0] - ox), R5(q[1] - oy)], named = new Set();
  const p = emptyPlan(); if (isFinite(tExt)) p.def.t = Math.round(clampN(tExt, 6, 45)); const ch = +ai.ceiling_cm; if (ch >= 200 && ch <= 600) p.def.h = Math.round(ch);
  for (const s of segs) { const a = C(s.a), b = C(s.b); if (dist(a, b) >= 6) addWall(p, a, b, { t: s.t }); }
  tidy(p);
  // 방 이름·바닥·벽 마감
  for (const r of ai.rooms || []) {
    const q = C(Q(r.x, r.y)), room = p.rooms.find((m) => inPoly(q, m.pts)); if (!room || named.has(room)) continue; named.add(room);
    room.name = String(r.name || 'Room').replace(/[<>"`]/g, '').slice(0, 40); room.floor = FLOORS[r.floor] ? r.floor : (FLOOR_OF.find(([re]) => re.test(room.name)) || [0, 'oak'])[1];
    const f = WALLS[r.wall_finish] ? r.wall_finish : 'paint', c = HEX.test(r.wall_color) ? r.wall_color : '#ffffff'; for (const [w, s] of roomSides(p, room)) w[s] = { f, c }; if (['subway', 'zellige', 'mosaic', 'marble'].includes(f)) room.trim = { b: false };
  }
  // 문·창: 구간 가운데에서 가장 가까운 벽 위
  const put = (o, kind) => {
    const a = C(Q(o.x1, o.y1)), b = C(Q(o.x2, o.y2)), m = mul(add(a, b), 0.5), w = dist(a, b), hit = wallAt(p, m, 30); if (!hit || w < 30) return;
    let type = OPENINGS[o.type]?.kind === kind ? o.type : kind === 'window' ? (w > 160 ? 'window_wide' : 'window') : OLD[o.kind] || 'door';
    if (OPENINGS[type].leaf === 'swing' && w > 125) type = 'door_double'; if (type === 'window' && w > 160) type = 'window_wide'; if (type === 'window_small' && w > 110) type = 'window';
    const d = OPENINGS[type], op = { id: uid(), wall: hit.w.id, kind, type, at: hit.t, w: openSize(kind === 'window' ? 'window' : d.leaf, w), ...(kind === 'window' ? windowFit(d, hit.w.h) : { h: Math.min(d.h, hit.w.h - 5), s: d.s }), flip: false, hinge: false, c: d.c };
    const dir = norm(sub(hit.w.b, hit.w.a));
    if (isFinite(o.swing_x)) op.flip = dot(sub(C(Q(o.swing_x, o.swing_y)), m), perp(dir)) < 0;
    if (o.hinge === 'start' || o.hinge === 'end') op.hinge = dot(sub(o.hinge === 'end' ? b : a, m), dir) > 0;
    clampOpen(p, op); if (!p.opens.some((x) => x.wall === op.wall && Math.abs(x.at - op.at) * dist(hit.w.a, hit.w.b) < (x.w + op.w) / 2)) p.opens.push(op);
  };
  for (const o of ai.doors || []) put(o, 'door');
  for (const o of ai.windows || []) put(o, 'window');
  syncRooms(p);
  // 가구: 크기는 그림대로(침대·소파처럼 규격이 있는 것은 기본의 0.6~1.8배, 조리대·장·깔개처럼 맞춰 짜는 것은 0.25~3.5배 안. 벗어나면 기본 크기), 벽 가까이면 벽에 붙이고 파고들면 밀어낸다
  const G = wallGeo(p);
  for (const f of ai.furniture || []) {
    const d = ITEMS[f.type]; if (!d || !isFinite(f.x) || !isFinite(f.y)) continue; const f0 = Q(f.x, f.y), q = [f0[0] - ox, f0[1] - oy], [lo, hi] = STRETCH.test(f.type) ? [0.25, 3.5] : [0.6, 1.8], sz = (v, n) => (v * k > n * lo && v * k < n * hi ? Math.round(v * k) : n);
    const near90 = Math.round(f.facing / 90) * 90, r = Math.abs(f.facing - near90) < 8 ? near90 : Math.round(f.facing || 0);
    const it = { id: uid(), type: f.type, x: q[0], y: q[1], r: ((r % 360) + 360) % 360, w: d.d <= 5 ? d.w : sz(f.w_px, d.w), d: d.d <= 5 ? d.d : sz(f.d_px, d.d), h: d.h, z: d.z, c: HEX.test(f.color) ? f.color : d.c };
    if (d.z > 170) it.z = Math.max(0, Math.min(d.z, p.def.h - d.h)); // 매다는 등은 천장에
    if (!/^rug/.test(f.type)) hugWalls(it, G); if (f.drawn === false) it.made = true; p.items.push(it);
  }
  const known = new Set((ai.rooms || []).map((r) => { const q = C(Q(r.x, r.y)); return p.rooms.find((m) => inPoly(q, m.pts)); })); // syncRooms 가 방을 새로 만들었으니 다시 찾는다
  arrange(p, ITEMS, hugWalls); nameRooms(p, known);
  for (const r of p.rooms) if (!known.has(r)) r.floor = (FLOOR_OF.find(([re]) => re.test(r.name)) || [0, 'oak'])[1];
  for (const it of p.items) { it.x = Math.round(it.x * 2) / 2; it.y = Math.round(it.y * 2) / 2; }
  for (const it of p.items) if (ITEMS[it.type].on) it.z = restZ(it, p.items);
  return { plan: p, bg: ai.image_kind === 'room_photo' ? null : { x: -ox, y: -oy, w: image.width * k }, k, at: (q) => { const v = Q(q[0], q[1]); return [v[0] - ox, v[1] - oy]; }, px: (q) => [(q[0] + ox) / k, (q[1] + oy) / k] };
}
function hugWalls(it, G) {
  const a = it.r * Math.PI / 180, ax = [Math.cos(a), Math.sin(a)], ay = [-Math.sin(a), Math.cos(a)], used = [];
  for (let n = 0; n < 3; n++) {
    let best = null;
    for (const [, g] of G) {
      const c = [it.x, it.y], side = Math.sign(cross(g.d, sub(c, g.w.a))) || 1, nn = mul(g.n, side), face = side > 0 ? g.hl : g.hr, rng = side > 0 ? g.left : g.right, ext = (u) => it.w / 2 * Math.abs(dot(u, ax)) + it.d / 2 * Math.abs(dot(u, ay));
      if (used.some((u) => Math.abs(dot(u, nn)) > 0.3)) continue; const along = dot(sub(c, g.w.a), g.d), e = ext(g.d); if (along + e < Math.min(...rng) + 1 || along - e > Math.max(...rng) - 1) continue;
      const gap = dot(sub(c, g.w.a), nn) - face - ext(nn); if (gap > -ext(nn) - face && gap < 12 && (!best || gap < best.gap)) best = { gap, nn };
    }
    if (!best) return; it.x -= best.nn[0] * best.gap; it.y -= best.nn[1] * best.gap; used.push(best.nn);
  }
}
