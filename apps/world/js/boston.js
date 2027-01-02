// 공원을 둘러싼 집들: Back Bay·Beacon Hill 타운하우스의 특징(보우프런트·세 면 베이·높은 스툽·망사드 지붕·굴뚝)만 남긴 로우폴리.
// Games Village 의 집처럼 큼직한 상자와 단색 면으로만(block.js). 한 채가 메시 둘: 몸(정점 색) + 밤에 켜지는 창유리.
//  'bow' 벽돌 + 다섯 면 보우 · 'bay' 갈색 돌 + 세 면 베이 · 'flat' 벽돌 평면 + 덧창 · 'lime' 크림색 돌 + 가운데 문·발코니
// 앞면 local z=0(+z 가 거리), 안쪽 -z. 모두 statics(bake) 로 들어가 한 재질로 합쳐진다.
import * as THREE from 'three';
import { Block, shadeOf } from './block.js';

// 밤에 켜지는 창(낮에는 하늘색 그대로). 켜고 끄는 것은 windowsLit
const LIT = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: '#ffb95e', emissiveIntensity: 0 });
export function windowsLit(k) { LIT.emissiveIntensity = k * 0.95; }

const PANE = ['#8fcbe6', '#7fbfdd', '#a3d6ec', '#74b3d3'], CREAM = '#fbf3df', IRON = '#3a3f47', STONE = '#c9bfae', GLOW = '#ffe39a';
const BRICK = ['#b9573f', '#c76b4c', '#a84c3a', '#d08560'], BROWN = ['#9a6c4f', '#a87a58', '#8a5f48'], LIME = ['#f1e4c9', '#e8d6b4', '#f4ecd8'];
const ROOF = ['#4f5d70', '#5b6b7d', '#6b4f4a', '#465a56'], DOOR = ['#2f6690', '#3f7a45', '#b23a2e', '#d1932b', '#5b3f78'], SHUT = ['#2f5d4a', '#31506f', '#7a3a34'];
const FLOWER = ['#e5484d', '#f4c542', '#f2f0ea', '#e58fa5'];

export function pickBoston(r, side, w) {
  const roll = r(), T = side === 'W' ? [0.42, 0.8] : side === 'E' ? [0.3, 0.65] : side === 'N' ? [0.3, 0.65] : [0.25, 0.55];
  let kind = roll < T[0] ? 'bay' : roll < T[1] ? 'bow' : r() < 0.5 ? 'lime' : 'flat'; if (kind === 'lime' && w < 6.8) kind = 'bow';
  return { kind, seed: 1 + Math.floor(r() * 1e6) };
}

// 창: 흰 틀 + 하늘색 유리 + 십자 살 + 창턱. 유리는 절반쯤 밤에 켜진다
function win(B, G, x, y, z, w, h, { frame = CREAM, sill = STONE, shutter = null, box = false } = {}) {
  const r = B.r;
  B.box(w + 0.28, h + 0.28, 0.16, frame, x, y, z + 0.08, 'b');
  (r() < 0.55 ? G : B).box(w, h, 0.06, PANE[Math.floor(r() * 4)], x, y, z + 0.18, 'blrtu', 0.05);
  B.box(0.09, h, 0.05, frame, x, y, z + 0.235, 'btu').box(w, 0.09, 0.05, frame, x, y + h * 0.12, z + 0.235, 'blr');
  B.box(w + 0.5, 0.16, 0.34, sill, x, y - h / 2 - 0.2, z + 0.17, 'b');
  if (shutter) for (const s of [-1, 1]) B.box(0.42, h + 0.2, 0.12, shutter, x + s * (w / 2 + 0.37), y, z + 0.07, 'b', 0.05);
  if (!box) return;
  B.box(w + 0.3, 0.3, 0.4, '#8a5f3b', x, y - h / 2 - 0.02, z + 0.42, 'b');
  const n = Math.max(2, Math.round(w / 0.34)); for (let i = 0; i < n; i++) { const bx = x - w / 2 + (i + 0.5) * (w / n); B.cyl(0.05, 0.17, 0.26, 4, '#5c9a41', bx, y - h / 2 + 0.12, z + 0.45, { a0: i }); B.box(0.15, 0.13, 0.15, FLOWER[(i + Math.floor(r() * 4)) % 4], bx, y - h / 2 + 0.42, z + 0.47, 'bu'); }
}
// 여러 면 기둥처럼 튀어나온 앞벽. n 면, 돌출 p. 면마다 { x, z, ry, w }
function bump(B, cx, cw, p, n, y0, y1, color, cap = null) {
  const pt = n === 3 ? [[-cw / 2, 0], [-cw / 2 + p, p], [cw / 2 - p, p], [cw / 2, 0]] : Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (i / n); return [-Math.cos(a) * cw / 2, Math.sin(a) ** 0.8 * p]; });
  const out = [];
  for (let i = 0; i < n; i++) { const [ax, az] = pt[i], [bx, bz] = pt[i + 1]; B.poly([[cx + ax, y0, az], [cx + bx, y0, bz], [cx + bx, y1, bz], [cx + ax, y1, az]], color, 0.03); out.push({ x: cx + (ax + bx) / 2, z: (az + bz) / 2, ry: Math.atan2(-(bz - az), bx - ax), w: Math.hypot(bx - ax, bz - az) }); }
  const ring = (e, y, h, c) => { const q = pt.map(([x, z], i) => [cx + x * (1 + e / (cw / 2)), i === 0 || i === n ? 0 : z + e]); for (let i = 0; i < n; i++) B.poly([[q[i][0], y, q[i][1]], [q[i + 1][0], y, q[i + 1][1]], [q[i + 1][0], y + h, q[i + 1][1]], [q[i][0], y + h, q[i][1]]], c); B.poly([...q.map(([x, z]) => [x, y + h, z])], c); B.poly([...q.map(([x, z]) => [x, y, z])].reverse(), c); };
  if (cap) ring(0.28, y1, 0.42, cap); return { faces: out, ring };
}
// 지붕널이 줄줄이 얹힌 망사드(Village 지붕처럼 조각마다 길이·밝기가 다름) + 도머
function mansard(B, G, w, H, D, color, cols, frame) {
  const h = 2.7, dz = 1.25, rows = 4, L = Math.hypot(h, dz), a = Math.atan2(dz, h);
  B.slab([[0.1, H], [0.1 - dz, H + h], [-D + 0.3, H + h], [-D + 0.3, H]], w - 0.06, shadeOf(color, 0.8));
  for (let i = 0; i < rows; i++) { let x = -w / 2; const n = Math.max(2, Math.round(w / 2.2)); for (let k = 0; k < n; k++) { const ww = k === n - 1 ? w / 2 - x : (w / n) * (0.75 + B.r() * 0.5), t = (i + 0.5) / rows; B.at(x + ww / 2, H + h * t, 0.2 - dz * t, 0, () => B.box(ww, (L / rows) * 1.12, 0.16, color, 0, 0, 0, 'b', 0.1), -a - 0.09); x += ww; } }
  B.box(w + 0.04, 0.22, 0.5, shadeOf(color, 0.62), 0, H + h + 0.06, -dz + 0.05);
  for (const x of cols) { B.box(1.5, 1.9, 1.5, frame, x, H + 1.1, -0.5, 'bu'); win(B, G, x, H + 1.05, 0.25, 0.8, 1.1, { frame: CREAM, sill: frame }); B.gable(2.0, 0.8, 1.9, color, x, H + 2.03, 0.55); }
}
function chimney(B, w, y, D, color) { for (const s of [-1, 1]) { if (B.r() < 0.35) continue; const x = s * (w / 2 - 0.7), z = -D * (0.3 + B.r() * 0.3), h = 1.5 + B.r() * 0.9; B.box(1.0, h, 0.9, color, x, y + h / 2, z, 'u', 0.05).box(1.24, 0.24, 1.14, STONE, x, y + h, z); for (const k of [-1, 1]) B.cyl(0.13, 0.17, 0.45, 5, '#c0694a', x + k * 0.26, y + h + 0.1, z); } }
function lamp(B, G, x, y) { B.box(0.1, 0.1, 0.4, IRON, x, y + 0.28, 0.2, 'b'); G.cyl(0.17, 0.12, 0.34, 5, GLOW, x, y - 0.14, 0.4); B.cyl(0, 0.24, 0.18, 5, IRON, x, y + 0.2, 0.4); }
function door(B, G, x, y, w, h, color, trim) {
  B.box(w + 0.6, h + 0.4, 0.22, trim, x, y + h / 2 + 0.2, 0.11, 'bu').box(w, h, 0.12, color, x, y + h / 2, 0.26, 'bu', 0.03);
  for (const s of [-1, 1]) B.box(w * 0.34, h * 0.32, 0.06, shadeOf(color, 1.25), x + s * w * 0.23, y + h * 0.3, 0.34, 'b'); G.box(w * 0.78, h * 0.3, 0.06, PANE[0], x, y + h * 0.74, 0.34, 'b'); B.box(0.12, 0.12, 0.12, '#f4c542', x + w * 0.36, y + h * 0.5, 0.38, 'b');
  B.box(w + 1.0, 0.22, 0.62, trim, x, y + h + 0.5, 0.31, 'b').gable(w + 1.1, 0.5, 0.62, trim, x, y + h + 0.61, 0.62);
}
// 높은 현관 계단 + 양옆 볼 벽 + 철 손잡이
function stoop(B, x, wS, y0, color) {
  const n = 5, run = 0.34, land = 0.9, out = land + (n - 1) * run; B.box(wS, y0, land, color, x, y0 / 2, land / 2, 'bu');
  for (let k = 1; k < n; k++) { const y = y0 * (1 - k / n); B.box(wS, y, run, color, x, y / 2, land + (k - 0.5) * run, 'bu', 0.04); }
  for (const s of [-1, 1]) { const cx = x + s * (wS / 2 + 0.16); B.slab([[0, 0], [out + 0.1, 0], [out + 0.1, 0.4], [land, y0 + 0.35], [0, y0 + 0.35]], 0.32, color, cx); B.box(0.46, 0.95, 0.46, color, cx, 0.47, out + 0.05, 'u').box(0.58, 0.16, 0.58, CREAM, cx, 1.0, out + 0.05); B.box(0.09, 0.8, 0.09, IRON, cx, y0 + 0.7, 0.35).box(0.09, 0.8, 0.09, IRON, cx, y0 + 0.68, land); B.box(0.11, 0.11, land + 0.1, IRON, cx, y0 + 1.12, land / 2 + 0.1); }
  return out;
}

// 한 채: o = { w, n 층 수, st: pickBoston 결과 }. 반환 { solids: [{x, z, r}] } (로컬, 계단 부딪힘)
export function townhouse(g, o) {
  const { w, st } = o, D = 12, n = Math.max(2, o.n), B = new Block(st.seed), G = new Block(st.seed + 1), r = B.r, pick = (a) => a[Math.floor(r() * a.length)];
  const wall = pick(st.kind === 'bay' ? BROWN : st.kind === 'lime' ? LIME : BRICK), trim = st.kind === 'lime' ? shadeOf(wall, 1.06) : st.kind === 'bay' ? shadeOf(wall, 1.22) : pick([CREAM, '#e9dcc0', '#d9c6a4']), base = st.kind === 'lime' ? shadeOf(wall, 0.84) : shadeOf(trim, 0.78), roof = pick(ROOF), dc = pick(DOOR);
  const lime = st.kind === 'lime', y0 = lime ? 0.4 : 1.3, F0 = 3.7, FH = 3.3, fy = [y0]; for (let f = 1; f < n; f++) fy.push(y0 + F0 + (f - 1) * FH); const H = fy[n - 1] + FH + 0.2, solids = [];
  const wy = (f) => fy[f] + (f ? FH : F0) * 0.52, wh = (f) => (f === 0 ? 2.1 : f === n - 1 ? 1.6 : 1.85), flowers = () => r() < 0.3;
  B.box(w, H, D, wall, 0, H / 2, -D / 2, 'u', 0.03);
  B.box(w + 0.02, y0 + 0.1, 0.36, base, 0, (y0 + 0.1) / 2, 0.1, 'bu');
  for (let i = 0, m = lime ? 6 : 16; i < m; i++) B.box(0.56 + r() * 0.3, 0.24, 0.09, shadeOf(wall, r() < 0.5 ? 0.86 : 1.16), -w / 2 + 0.6 + r() * (w - 1.2), y0 + 0.5 + r() * (H - y0 - 1.2), 0.03, 'b', 0.04); // 군데군데 튀어나온 벽돌
  let cols = [];
  if (lime) {
    const m = w >= 9.4 ? 5 : 3, cw = w / m, mid = m >> 1; cols = Array.from({ length: m }, (_, i) => -w / 2 + cw * (i + 0.5));
    for (let k = 0; k < 2; k++) B.box(w + 0.02, 0.1, 0.1, base, 0, y0 + 1.1 + k * 1.25, 0.02, 'b');
    B.box(w + 0.1, 0.34, 0.5, trim, 0, fy[1] - 0.1, 0.2, 'b'); door(B, G, cols[mid], y0, 1.4, 2.6, dc, trim); for (let i = 0; i < 2; i++) B.box(2.6 - i * 0.4, 0.2, 1.1 - i * 0.4, STONE, cols[mid], 0.1 + i * 0.2, (1.1 - i * 0.4) / 2 + 0.2, 'bu');
    for (const s of [-1, 1]) lamp(B, G, cols[mid] + s * 1.25, y0 + 2.1); cols.forEach((x, i) => { if (i !== mid) win(B, G, x, wy(0), 0, Math.min(1.15, cw * 0.5), wh(0), { frame: trim }); });
    for (let f = 1; f < n; f++) for (const x of cols) { win(B, G, x, wy(f), 0, 1.05, wh(f), { frame: trim, box: f > 1 && flowers() }); if (f === 1) B.gable(1.9, 0.5, 0.36, trim, x, wy(1) + wh(1) / 2 + 0.2, 0.36); }
    const b0 = cols[m > 3 ? 1 : 0] - 0.85, b1 = cols[m > 3 ? m - 2 : m - 1] + 0.85; B.box(b1 - b0, 0.28, 1.0, trim, (b0 + b1) / 2, fy[1] + 0.12, 0.5, 'b').box(b1 - b0, 0.16, 0.18, trim, (b0 + b1) / 2, fy[1] + 1.0, 0.86); const nb = Math.round((b1 - b0) / 0.6); for (let i = 0; i <= nb; i++) B.box(0.18, 0.66, 0.16, trim, b0 + 0.1 + i * ((b1 - b0 - 0.2) / nb), fy[1] + 0.6, 0.86, 'tu');
    for (let i = 1; i < m; i++) B.box(0.46, H - fy[1] - 0.5, 0.18, trim, -w / 2 + cw * i, (H + fy[1] - 0.3) / 2, 0.07, 'bu');
  } else {
    const s = r() < 0.5 ? -1 : 1, xd = s * (w / 2 - 1.15), A = w - 2.3, xa = -s * 1.15, out = stoop(B, xd, 1.6, y0, base); for (let z = 1.2; z < out; z += 0.6) solids.push({ x: xd, z, r: 1.05 });
    door(B, G, xd, y0, 1.2, 2.35, dc, trim); lamp(B, G, xd - s * 1.05, y0 + 2.0);
    const top = H - 0.3, SH = pick(SHUT), fw = { frame: st.kind === 'flat' ? CREAM : trim };
    for (let f = 1; f < n; f++) win(B, G, xd, wy(f), 0, 0.9, wh(f), { ...fw, shutter: null, box: flowers() });
    if (st.kind === 'flat') { const m = Math.max(1, Math.round(A / 2.4)), c = A / m; for (let i = 0; i < m; i++) for (let f = 0; f < n; f++) win(B, G, xa - A / 2 + c * (i + 0.5), wy(f), 0, Math.min(1.05, c * 0.42), wh(f), { ...fw, shutter: SH, box: f > 0 && flowers() }); cols = [xa - A / 4, xa + A / 4]; }
    else {
      const cw = A - 0.3, nf = st.kind === 'bay' ? 3 : 5, Bp = bump(B, xa, cw, Math.min(1.15, cw * 0.28), nf, 0, top, wall, trim);
      for (let f = 0; f < n; f++) { Bp.ring(0.1, fy[f] - 0.12, 0.22, f ? trim : base); for (const q of Bp.faces) if (q.w > 0.75 && !(nf === 5 && (q === Bp.faces[0] || q === Bp.faces[4]))) for (const T of [B]) T.at(q.x, 0, q.z, q.ry, () => { G.m = B.m; win(B, G, 0, wy(f), 0, Math.min(1.15, q.w * 0.56), wh(f), fw); G.m = null; }); }
      cols = [xd, xa];
    }
  }
  // 처마: 두 단 + 큼직한 까치발
  B.box(w + 0.06, 0.34, 0.56, trim, 0, H - 0.05, 0.22, 'b').box(w + 0.16, 0.26, 0.86, shadeOf(trim, 0.92), 0, H + 0.24, 0.34); for (let i = 0, m = Math.max(3, Math.round(w / 1.1)); i < m; i++) B.box(0.24, 0.42, 0.36, trim, -w / 2 + 0.4 + i * ((w - 0.8) / (m - 1)), H - 0.4, 0.18, 'b');
  const mans = lime || r() < 0.7; if (mans) mansard(B, G, w, H + 0.36, D, roof, cols.length > 3 ? cols.filter((_, i) => i % 2 === 0 || cols.length < 5) : cols, trim);
  else B.box(w, 0.9, 0.44, wall, 0, H + 0.8, -0.2, 'u').box(w + 0.1, 0.2, 0.6, trim, 0, H + 1.3, -0.2);
  chimney(B, w, H + (mans ? 2.9 : 0.2), D, st.kind === 'lime' ? '#b9573f' : shadeOf(wall, 0.92));
  g.add(B.mesh(), G.mesh(LIT, false)); return { solids, H };
}

// ── 교회(Arlington Street Church 풍): 벽돌 본당·흰 기둥 현관·시계탑·구리 첨탑 ──
export function bostonChurch(g) {
  const B = new Block(7), G = new Block(8), BR = '#b9573f', W = 13, D = 22, H = 12, Z = -1.2, R = '#4f5d70', CU = '#6fae93', GOLD = '#f4c542';
  B.box(W, H, D, BR, 0, H / 2, Z - D / 2, 'u', 0.03).box(W + 0.3, 1, 0.5, STONE, 0, 0.5, Z + 0.1, 'bu');
  B.gable(W, 4.1, D, BR, 0, H, Z); for (const s of [-1, 1]) B.at(s * W / 4, H + 2.15, Z - D / 2 + 0.3, 0, () => B.box(Math.hypot(W / 2, 4.1) + 0.7, 0.34, D + 1.2, R, s * 0.1, 0.1, 0, '', 0.04), 0, -s * Math.atan2(4.1, W / 2));
  for (let i = 0; i < 26; i++) B.box(0.8, 0.3, 0.1, shadeOf(BR, B.r() < 0.5 ? 0.86 : 1.16), (B.r() - 0.5) * (W - 1.5), 1.6 + B.r() * (H - 2), Z + 0.03, 'b');
  for (const s of [-1, 1]) { B.box(1.0, H + 0.4, 0.5, STONE, s * (W / 2 - 0.3), H / 2 + 0.2, Z + 0.15, 'bu'); win(B, G, s * 4.5, 5.6, Z, 1.7, 4.2, { frame: CREAM }); B.gable(2.3, 1.3, 0.3, CREAM, s * 4.5, 7.8, Z + 0.3); }
  // 현관
  const pw = 6.4, pd = 2.6, ph = 5.8; for (let i = 0; i < 3; i++) B.box(pw + 1.8 - i * 0.5, 0.2, pd + 1.0 - i * 0.35, STONE, 0, 0.1 + i * 0.2, Z + (pd + 1.0 - i * 0.35) / 2, 'bu');
  for (let i = 0; i < 4; i++) { const x = -pw / 2 + 0.4 + i * ((pw - 0.8) / 3); B.box(0.9, 0.3, 0.9, CREAM, x, 0.75, Z + pd - 0.4).cyl(0.3, 0.38, ph - 1.3, 7, CREAM, x, 0.9, Z + pd - 0.4).box(0.9, 0.34, 0.9, CREAM, x, ph - 0.25, Z + pd - 0.4); }
  B.box(pw + 0.5, 0.8, pd + 0.3, CREAM, 0, ph + 0.3, Z + pd / 2).gable(pw + 1.0, 1.7, pd + 0.5, CREAM, 0, ph + 0.7, Z + pd + 0.4).box(2.4, 3.6, 0.3, CREAM, 0, 2.4, Z + 0.1, 'bu').box(1.9, 3.2, 0.2, '#7a3a34', 0, 2.2, Z + 0.3, 'bu');
  // 탑: 벽돌 → 종탑 → 팔각 랜턴 → 구리 첨탑
  const tz = -4.6, T = 5.4; B.box(T, 20, T, BR, 0, 10, tz, 'u', 0.03); for (const y of [H + 2.2, 16.6, 20.1]) B.box(T + 0.5, 0.5, T + 0.5, STONE, 0, y, tz);
  for (let s = 0; s < 4; s++) B.at(Math.sin(s * Math.PI / 2) * T / 2, 0, tz + Math.cos(s * Math.PI / 2) * T / 2, s * Math.PI / 2, () => {
    B.at(0, 18.4, 0.05, 0, () => { B.cyl(1.25, 1.25, 0.2, 10, GOLD, 0, 0, 0).cyl(1.05, 1.05, 0.1, 10, CREAM, 0, 0.17, 0); }, Math.PI / 2); B.box(0.12, 0.8, 0.08, IRON, 0, 18.75, 0.36, 'b').box(0.55, 0.12, 0.08, IRON, 0.24, 18.4, 0.36, 'b');
    B.box(1.5, 2.9, 0.16, IRON, 0, 22.2, 0.2, 'b'); for (const k of [-1, 1]) B.box(0.5, 3.6, 0.5, CREAM, k * 1.7, 22.4, 0.25, 'b');
  });
  B.box(T, 4.4, T, CREAM, 0, 22.5, tz).box(T + 0.9, 0.6, T + 0.9, CREAM, 0, 24.9, tz).cyl(1.9, 2.2, 3.2, 8, CREAM, 0, 25.2, tz).cyl(2.2, 2.2, 0.4, 8, STONE, 0, 28.3, tz).cyl(1.3, 1.5, 2, 8, CREAM, 0, 28.7, tz).cyl(0, 1.6, 9.5, 8, CU, 0, 30.7, tz, { t: 0.07 }).box(0.16, 1.6, 0.16, GOLD, 0, 40.7, tz).box(0.8, 0.16, 0.16, GOLD, 0, 40.9, tz);
  g.add(B.mesh(), G.mesh(LIT, false));
}
