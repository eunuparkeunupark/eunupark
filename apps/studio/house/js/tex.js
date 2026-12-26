// House — 반복 무늬 텍스처: 노이즈 도구, 바닥 재질(FLOORS), 벽지·벽 마감(WALLS)
import * as THREE from '../vendor/three.module.min.js';

/* ---------- 바닥 재질: 픽셀마다 계산하는 반복 무늬(2D 무늬·3D 색·3D 요철 공용) ---------- */
// 반복되는(주기 있는) 값 노이즈와 fbm. 좌표는 칸 단위, px·py 칸마다 처음과 이어진다.
export function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, px, py, s, oct = 4) { let t = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { t += a * vnoise(x, y, px, py, s + i * 101); n += a; x *= 2; y *= 2; px *= 2; py *= 2; a *= 0.5; } return t / n; }
export const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// 마루: R 줄, 줄마다 판자 길이·이음 위치가 다르고 판자마다 톤·결·옹이가 다르다
function planks(o) {
  const R = o.rows || 7, r = rng(o.seed), L0 = hx(o.light), D0 = hx(o.dark), rows = [];
  for (let i = 0; i < R; i++) {
    const n = 1 + (r() < 0.55 ? 1 : 0), cuts = []; let p = r();
    for (let k = 0; k < n; k++) { cuts.push(p % 1); p += (1 / n) * (0.7 + r() * 0.6); }
    cuts.sort((a, b) => a - b);
    rows.push({ cuts, tone: cuts.map(() => [0.86 + r() * 0.24, r()]), knot: cuts.map(() => r() < 0.3 ? [r(), 0.3 + r() * 0.4, 0.006 + r() * 0.008] : null) });
  }
  return (u, v, S) => {
    const i = Math.min(R - 1, Math.floor(v * R)), fv = v * R - i, row = rows[i], c = row.cuts;
    let j = c.length - 1; for (let k = 0; k < c.length; k++) if (u >= c[k]) j = k;
    const a = c[j], b = j + 1 < c.length ? c[j + 1] : c[0] + 1, uu = u < a ? u + 1 : u, du = Math.min(uu - a, b - uu);
    const [tk, sd] = row.tone[j], pid = i * 7 + j + o.seed;
    let g = fbm(u * 3, v * R * 7, 3, R * 7, pid, 4);
    const kn = row.knot[j]; let kd = 9;
    if (kn) { const ku = a + (b - a) * kn[0], dx = (uu - ku) / 2.2, dy = (fv - kn[1]) / R; kd = Math.hypot(dx, dy) / kn[2]; g += 0.45 / (1 + kd * kd * 0.15); }
    const ring = Math.abs(((g * (o.rings || 9)) % 1) - 0.5) * 2, fine = vnoise(u * 160, v * R * 900 / R, 160, 900, pid);
    let col = mix(L0, D0, Math.min(1, Math.pow(ring, 3) * 0.55 + (fbm(u * 2, v * R * 2, 2, R * 2, pid + 9, 3) - 0.3) * 0.5 + fine * 0.12));
    if (kn && kd < 0.8) col = mix(col, mul(D0, 0.55), sst(0.8, 0.2, kd) * 0.85);
    col = mul(col, tk);
    const pw = S / R, e = Math.min(fv * pw, (1 - fv) * pw, du * S);
    return [col, sst(0, o.bevel || 2.2, e) * 0.9 + fine * 0.1, (sd - 0.5) * 0.04];
  };
}
// 타일: nx × ny 칸(stagger = 줄마다 밀기), 줄눈, 가장자리 둥근 높이. face(u,v,id,lu,lv) → 색
function tiles(o) {
  const nx = o.nx, ny = o.ny, G = hx(o.grout), r = rng(o.seed || 3), ids = Array.from({ length: nx * ny * 2 }, () => r());
  return (u, v, S) => {
    const j = Math.floor(v * ny), sh = o.stagger ? (j % 2) * o.stagger : 0, uu = (u + sh / nx) % 1, i = Math.floor(uu * nx);
    const lu = uu * nx - i, lv = v * ny - j, e = Math.min(lu * S / nx, (1 - lu) * S / nx, lv * S / ny, (1 - lv) * S / ny);
    const gw = o.gw || 2.2, id = ids[(j * nx + i) % ids.length];
    const gn = fbm(u * 64, v * 64, 64, 64, 77, 2);
    if (e < gw) return [mul(G, 0.85 + gn * 0.3), 0.05 + gn * 0.1, 0];
    const col = o.face(u, v, id, lu, lv, i, j);
    return [col, 0.35 + 0.65 * sst(gw, gw + (o.bevel || 3), e), 0];
  };
}
const speck = (u, v, s, k) => (vnoise(u * 300, v * 300, 300, 300, s) - 0.5) * k;
export function marbleAt(u, v, s, base, vein, sc = 2) {
  // 굵은 결 하나 + 가는 결 둘, 흐릿한 구름 무늬
  const n = fbm(u * sc, v * sc, sc, sc, s, 3), n2 = fbm(u * sc * 2, v * sc * 2, sc * 2, sc * 2, s + 5, 4);
  const t1 = Math.abs(Math.sin((u * 2 + v + n * 2.4) * Math.PI)), t2 = Math.abs(Math.sin((u * 3 - v * 2 + n2 * 3) * Math.PI)), t3 = Math.abs(Math.sin((v * 4 + u + n2 * 2.2 + n) * Math.PI));
  const vv = (1 - sst(0, 0.06, t1)) * 0.55 + Math.pow(1 - t1, 6) * 0.25 + (1 - sst(0, 0.03, t2)) * 0.22 + Math.pow(1 - t2, 10) * 0.12 + (1 - sst(0, 0.015, t3)) * 0.1;
  const cl = (fbm(u * 3, v * 3, 3, 3, s + 9, 5) - 0.5) * 0.1;
  return mix(mul(base, 1 + cl), vein, Math.min(1, vv));
}
// 판 하나 안의 나뭇결(판 좌표 a = 길이 0..1, b = 폭 0..1, 판 비율 len)
const PQ_L = hx('#cfac82'), PQ_D = hx('#946a45'), HB_L = hx('#cba57b'), HB_D = hx('#8c623f');
function woodAt(a, b, id, L0, D0, len) {
  const g = fbm(a * len * 1.2 + id * 3.1, b * 6 + id * 1.7, 997, 997, id, 4), ring = Math.abs(((g * 8) % 1) - 0.5) * 2;
  const fine = vnoise(a * len * 60, b * 300, 99991, 99991, id);
  return mix(L0, D0, Math.min(1, Math.pow(ring, 3) * 0.55 + (fbm(a * 2, b * 2, 997, 997, id + 9, 3) - 0.3) * 0.45 + fine * 0.12));
}
export const FLOORS = {
  oak: { name: 'Light Oak', cm: 260, c: '#d8c4a3', gen: planks({ seed: 11, light: '#dcc8a6', dark: '#a8865f', rows: 12 }), rough: 0.55 },
  smoked: { name: 'Smoked Oak', cm: 260, c: '#8d7660', gen: planks({ seed: 41, light: '#9c8670', dark: '#5f4b3a', rows: 12 }), rough: 0.6 },
  walnut: { name: 'Walnut', cm: 260, c: '#7b5a41', gen: planks({ seed: 21, light: '#8a6548', dark: '#4e3423', rows: 12, rings: 7 }), rough: 0.5 },
  ash: { name: 'Gray Ash', cm: 260, c: '#b9b2a7', gen: planks({ seed: 31, light: '#c4bdb2', dark: '#8f877c', rows: 12, rings: 11 }), rough: 0.6 },
  parquet: { name: 'Parquet', cm: 120, c: '#c6a27a', rough: 0.5, gen: (u, v, S) => {
    // 바구니 짜임: 4×4 칸, 칸마다 판 셋, 칸마다 방향이 바뀜
    const n = 4, i = Math.floor(u * n), j = Math.floor(v * n), lu = u * n - i, lv = v * n - j, flip = (i + j) % 2;
    const [a, b] = flip ? [lv, lu] : [lu, lv], k = Math.min(2, Math.floor(b * 3)), lb = b * 3 - k, id = (j * n + i) * 3 + k;
    const col = woodAt(a, lb, id + 50, PQ_L, PQ_D, 3);
    const e = Math.min(Math.min(lb, 1 - lb) * S / n / 3, Math.min(a, 1 - a) * S / n);
    return [mul(col, 0.9 + hash(id, 1, 5) * 0.2), sst(0, 1.8, e), 0];
  } },
  herring: { name: 'Herringbone', cm: 80, c: '#c09a70', rough: 0.5, gen: (u, v, S) => {
    // 90° 헤링본, 판 1 × 4: 칸 (x,y) 에서 k = (x - y) mod 8, k < 4 면 가로 판, 아니면 세로 판(주기 8 칸)
    const N = 8, n = 4, X = u * N, Y = v * N, x = Math.floor(X), y = Math.floor(Y), k = (((x - y) % (2 * n)) + 2 * n) % (2 * n);
    let lu, lv, id;
    if (k < n) { const x0 = x - k; lu = (X - x0) / n; lv = Y - y; id = ((x0 % N) + N) % N * 13 + y; }
    else { const y0 = y - (2 * n - 1 - k); lu = (Y - y0) / n; lv = X - x; id = 500 + x * 13 + ((y0 % N) + N) % N; }
    const col = woodAt(lu, lv, id + 90, HB_L, HB_D, 4), pw = S / N;
    const e = Math.min(Math.min(lv, 1 - lv) * pw, Math.min(lu, 1 - lu) * pw * n);
    return [mul(col, 0.88 + hash(id, 2, 9) * 0.22), sst(0, 1.8, e), 0];
  } },
  tile: { name: 'White Tile', cm: 120, c: '#eeeeec', rough: 0.25, gen: tiles({ nx: 2, ny: 2, grout: '#cfcdc8', face: (u, v, id) => mul(hx('#f1f0ec'), 0.97 + id * 0.04 + speck(u, v, 3, 0.05) + (fbm(u * 6, v * 6, 6, 6, 5, 3) - 0.5) * 0.04) }) },
  gray_tile: { name: 'Large Gray Tile', cm: 240, c: '#9d9c99', rough: 0.4, gen: tiles({ nx: 2, ny: 4, grout: '#7f7d79', stagger: 0.5, gw: 1.6, face: (u, v, id) => mul(hx('#a3a29e'), 0.93 + id * 0.1 + (fbm(u * 8, v * 8, 8, 8, 13, 5) - 0.5) * 0.22 + speck(u, v, 9, 0.08)) }) },
  marble: { name: 'Marble', cm: 240, c: '#ecebe8', rough: 0.18, gen: tiles({ nx: 2, ny: 2, grout: '#dcdad5', gw: 1, bevel: 1.5, face: (u, v) => marbleAt(u, v, 17, hx('#f2f1ee'), hx('#8e8f96')) }) },
  black_marble: { name: 'Nero Marble', cm: 240, c: '#2a2a2c', rough: 0.15, gen: tiles({ nx: 2, ny: 2, grout: '#1a1a1a', gw: 1, bevel: 1.5, face: (u, v) => marbleAt(u, v, 29, hx('#2a2a2d'), hx('#d9d6cf'), 3) }) },
  checker: { name: 'Checker', cm: 80, c: '#9a9a9a', rough: 0.3, gen: tiles({ nx: 4, ny: 4, grout: '#bdbab4', gw: 1.4, face: (u, v, id, lu, lv, i, j) => (i + j) % 2 ? mul(hx('#2b2b2d'), 1 + speck(u, v, 4, 0.2) + id * 0.08) : mul(hx('#f1f0ec'), 0.97 + speck(u, v, 4, 0.04) + id * 0.03) }) },
  terracotta: { name: 'Terracotta', cm: 120, c: '#c0714f', rough: 0.85, gen: tiles({ nx: 4, ny: 4, grout: '#d9cfc1', gw: 3, bevel: 6, seed: 13, face: (u, v, id, lu, lv) => {
    const e = Math.min(lu, 1 - lu, lv, 1 - lv), base = mix(hx('#c4704a'), hx('#a95a3a'), id);
    return mul(base, 0.88 + (fbm(u * 10, v * 10, 10, 10, 23, 5) - 0.5) * 0.35 + speck(u, v, 6, 0.1) - (1 - sst(0, 0.12, e)) * 0.1);
  } }) },
  brick: { name: 'Brick Pavers', cm: 120, c: '#a65a42', rough: 0.9, gen: tiles({ nx: 3, ny: 6, grout: '#b9b0a3', gw: 2.6, bevel: 5, stagger: 0.5, seed: 19, face: (u, v, id) => mul(mix(hx('#b2644a'), hx('#7f3f2d'), id * 0.7), 0.9 + (fbm(u * 18, v * 18, 18, 18, 31, 4) - 0.5) * 0.4 + speck(u, v, 8, 0.16)) }) },
  slate: { name: 'Slate', cm: 160, c: '#55595c', rough: 0.75, gen: tiles({ nx: 2, ny: 2, grout: '#3c3d3e', gw: 2, bevel: 2, seed: 37, face: (u, v, id) => {
    const l = fbm(u * 3 + v * 9, v * 3, 3, 3, 41 + Math.floor(id * 9), 6);
    return mul(mix(hx('#5d6266'), hx('#454a4f'), id), 0.8 + l * 0.45 + speck(u, v, 2, 0.1));
  } }) },
  concrete: { name: 'Concrete', cm: 300, c: '#b7b5b1', rough: 0.8, gen: (u, v, S) => {
    const b = fbm(u * 5, v * 5, 5, 5, 23, 6), p = hash(Math.floor(u * 700), Math.floor(v * 700), 4), e = Math.min(u, 1 - u, v, 1 - v) * S;
    let col = mul(hx('#b9b7b2'), 0.86 + b * 0.26 + speck(u, v, 1, 0.07));
    let h = 0.6 + b * 0.3;
    if (p > 0.997) { col = mul(col, 0.7); h = 0.2; }
    if (e < 1.6) { col = mul(col, 0.7); h = 0.1; }
    return [col, h, 0];
  } },
  carpet: { name: 'Carpet', cm: 80, c: '#a9a59f', rough: 1, gen: (u, v) => {
    const f = hash(Math.floor(u * 512), Math.floor(v * 512), 9), l = fbm(u * 12, v * 12, 12, 12, 29, 4);
    return [mul(hx('#a8a49d'), 0.82 + f * 0.26 + (l - 0.5) * 0.18), f, 0];
  } },
  carpet_blue: { name: 'Navy Carpet', cm: 80, c: '#3d4a5e', rough: 1, gen: (u, v) => {
    const f = hash(Math.floor(u * 512), Math.floor(v * 512), 19), l = fbm(u * 12, v * 12, 12, 12, 39, 4);
    return [mul(hx('#3e4b60'), 0.8 + f * 0.32 + (l - 0.5) * 0.2), f, 0];
  } },
};
/* ---------- 벽 마감: 벽 색(흰색 = 그대로)에 곱해지는 무늬. draw 는 캔버스에 그리는 벽지, gen 은 픽셀마다 계산 ---------- */
// 끝이 이어지게 그리기: 같은 그림을 가장자리 너머로도 그린다
const wrap = (x, S, px, py, r, f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (px + ox < -r || px + ox > S + r || py + oy < -r || py + oy > S + r) continue; x.save(); x.translate(px + ox, py + oy); f(x); x.restore(); } };
const leafP = (x, L, W) => { x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(W, -L * 0.25, W * 0.8, -L * 0.75, 0, -L); x.bezierCurveTo(-W * 0.8, -L * 0.75, -W, -L * 0.25, 0, 0); };
function sprig(x, k, cols, n = 5) { // 줄기 하나에 마주난 잎
  x.strokeStyle = cols[0]; x.lineWidth = 2.2 * k; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(14 * k, -60 * k, 4 * k, -130 * k); x.stroke();
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { x.save(); x.translate(8 * k * Math.sin(i / n * 3), -(18 + i * 22) * k); x.rotate(s * (1.05 - i * 0.09)); x.fillStyle = cols[(i + (s > 0 ? 1 : 0)) % cols.length]; leafP(x, (46 - i * 4) * k, 11 * k); x.fill(); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = k; x.beginPath(); x.moveTo(0, -3 * k); x.lineTo(0, -(38 - i * 4) * k); x.stroke(); x.restore(); }
  x.save(); x.translate(4 * k, -126 * k); x.fillStyle = cols[1]; leafP(x, 30 * k, 8 * k); x.fill(); x.restore();
}
function bloom(x, r, c, core) { for (const [n, k, a] of [[7, 1, 0.75], [6, 0.68, 0.9]]) for (let i = 0; i < n; i++) { x.save(); x.rotate(i / n * Math.PI * 2 + k); x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.ellipse(0, -r * 0.55 * k, r * 0.32 * k, r * 0.52 * k, 0, 0, 7); x.fill(); x.strokeStyle = 'rgba(120,60,60,.16)'; x.lineWidth = r * 0.03; x.stroke(); x.restore(); } x.globalAlpha = 1; x.fillStyle = core; x.beginPath(); x.arc(0, 0, r * 0.17, 0, 7); x.fill(); }
function damask(x, k, c) { // 좌우 대칭 장식 무늬
  x.fillStyle = c; for (const s of [-1, 1]) { x.save(); x.scale(s * k, k);
    for (const [px, py, a, L, W] of [[0, 10, 0.12, 95, 24], [2, 0, 0.75, 78, 17], [2, 14, 1.35, 62, 14], [2, 22, 2.1, 58, 13], [0, 30, 2.95, 80, 17], [30, -52, 0.35, 42, 10], [36, 6, 0.9, 34, 9]]) { x.save(); x.translate(px, py); x.rotate(a); leafP(x, L, W); x.fill(); x.restore(); }
    x.strokeStyle = c; x.lineWidth = 4; x.beginPath(); x.arc(52, -36, 14, 0.4, 5); x.stroke(); x.beginPath(); x.arc(44, 46, 12, -1.5, 3); x.stroke(); x.restore(); }
  x.beginPath(); x.arc(0, -96 * k, 7 * k, 0, 7); x.arc(0, 112 * k, 6 * k, 0, 7); x.fill();
}
const paper = (u, v) => 0.5 + (fbm(u * 90, v * 90, 90, 90, 5, 3) - 0.5) * 0.7;
const weave = (u, v, n, s = 3) => { const a = u * n, b = v * n, i = Math.floor(a), j = Math.floor(b), fu = a - i, fv = b - j, over = (i + j) % 2; return [Math.sin(Math.PI * (over ? fv : fu)) * (0.6 + 0.4 * hash(over ? j : i, 7, s)), over ? j : i, over]; };
const brickWall = (a, b, g, k) => tiles({ nx: 4, ny: 12, grout: g, gw: 4, bevel: 7, stagger: 0.5, seed: 5 + k, face: (u, v, id) => mul(mix(hx(a), hx(b), id * id), 0.84 + (fbm(u * 20, v * 40, 20, 40, 31 + k, 5) - 0.5) * 0.5 + speck(u, v, 8, 0.18)) });
export const WALLS = {
  paint: { S: 512, name: 'Paint', cm: 120, c: '#ffffff', rough: 0.92, bump: 0.05, bake: 0.03, gen: (u, v) => { const n = fbm(u * 110, v * 110, 110, 110, 3, 3); return [mul([255, 255, 255], 0.975 + (fbm(u * 4, v * 4, 4, 4, 8, 4) - 0.5) * 0.03), n, 0]; } },
  limewash: { S: 512, name: 'Limewash', cm: 260, rough: 0.95, bump: 0.12, bake: 0.12, gen: (u, v) => { const a = fbm(u * 5 + fbm(u * 3, v * 3, 3, 3, 4, 3) * 1, v * 5, 5, 5, 21, 6), b = fbm(u * 24, v * 9, 24, 9, 22, 4); return [mul([255, 252, 246], 0.78 + a * 0.27 + (b - 0.5) * 0.1), 0.4 + a * 0.4, 0]; } },
  linen: { S: 512, name: 'Linen', cm: 50, rough: 0.95, gen: (u, v) => { const [h, id, o] = weave(u, v, 128); return [mul([252, 248, 240], 0.84 + h * 0.14 + (hash(id, o, 9) - 0.5) * 0.1), h, 0]; } },
  grass: { name: 'Grasscloth', cm: 90, rough: 0.95, gen: (u, v) => { const j = Math.floor(v * 180), w = hash(j, 3, 5), f = fbm(u * 7 + j * 3, j, 7, 999, 6, 3), l = Math.abs(v * 180 - j - 0.5) * 2; return [mul(mix([247, 238, 214], [196, 176, 134], w * 0.55 + f * 0.4), 0.98 - l * l * 0.22), 1 - l * l, 0]; } },
  stripe: { name: 'Stripes', cm: 40, rough: 0.8, gen: (u, v) => { const a = (u * 4) % 1, on = a < 0.5, e = Math.min(Math.abs(a - 0.5), a, 1 - a); return [mul(on ? [255, 255, 253] : [205, 211, 213], 0.985 + (paper(u, v) - 0.5) * 0.04 - (e < 0.02 ? 0.06 : 0)), paper(u, v), 0]; } },
  damask: { name: 'Damask', cm: 64, rough: 0.7, draw: (x, S) => { const k = S / 512; for (const [a, b] of [[0.25, 0.25], [0.75, 0.75]]) wrap(x, S, a * S, b * S, 130 * k, (y) => damask(y, 1.02 * k, '#cfc7b6')); } },
  leaves: { name: 'Botanical', cm: 90, rough: 0.85, draw: (x, S) => { const k = S / 512, r = rng(17), P = [['#7c9a78', '#9fb795', '#5f8265'], ['#a9bba0', '#c3cfb6', '#93a98c']]; for (let i = 0; i < 20; i++) { const a = (i % 5 + (Math.floor(i / 5) % 2) * 0.5 + r() * 0.3) / 5, b = (Math.floor(i / 5) + r() * 0.4) / 4, t = (r() - 0.5) * 2.4, s = 0.75 + r() * 0.35, p = P[i % 2]; wrap(x, S, a * S, b * S, 170 * k, (y) => { y.rotate(t); sprig(y, s * k, p); }); } } },
  floral: { name: 'Floral', cm: 80, rough: 0.85, draw: (x, S) => { const k = S / 512, r = rng(29), C = [['#e2a9a4', '#c98a4e'], ['#efd3bd', '#b98554'], ['#b7c0d8', '#d3ae62'], ['#d98f8a', '#f0d9a0']]; for (let i = 0; i < 16; i++) { const a = (i % 4 + (Math.floor(i / 4) % 2) * 0.5 + r() * 0.25) / 4, b = (Math.floor(i / 4) + r() * 0.3) / 4, t = r() * 6, z = (26 + r() * 18) * k, c = C[i % 4]; wrap(x, S, a * S, b * S, 120 * k, (y) => { y.rotate(t); for (const q of [0.4, 2.5, 4.4]) { y.save(); y.rotate(q); y.translate(0, -z * 0.5); sprig(y, 0.42 * k, ['#8ea587', '#a9ba9d', '#789274'], 3); y.restore(); } bloom(y, z, c[0], c[1]); }); } } },
  deco: { name: 'Art Deco', cm: 48, rough: 0.6, draw: (x, S) => { const n = 4, w = S / n; x.lineWidth = S / 230; for (let j = 0; j <= n * 2 + 1; j++) for (let i = -1; i <= n; i++) { const cx = (i + (j % 2) * 0.5 + 0.5) * w, cy2 = j * w / 2; x.fillStyle = '#fffefb'; x.beginPath(); x.arc(cx, cy2, w / 2, Math.PI, 0); x.fill(); x.strokeStyle = '#c2a467'; for (let q = 1; q <= 5; q++) { x.beginPath(); x.arc(cx, cy2, w / 2 * q / 5, Math.PI, 0); x.stroke(); } } } },
  geo: { name: 'Geometric', cm: 56, rough: 0.8, draw: (x, S) => { const n = 4, w = S / n; x.strokeStyle = '#b9b2a4'; x.lineWidth = S / 170; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.save(); x.translate(i * w, j * w); x.beginPath(); for (const q of [0, 0.2]) { x.moveTo(w / 2, q * w); x.lineTo(w * (1 - q), w / 2); x.lineTo(w / 2, w * (1 - q)); x.lineTo(q * w, w / 2); x.closePath(); } x.moveTo(0, 0); x.lineTo(w * 0.25, w * 0.25); x.moveTo(w, 0); x.lineTo(w * 0.75, w * 0.25); x.moveTo(0, w); x.lineTo(w * 0.25, w * 0.75); x.moveTo(w, w); x.lineTo(w * 0.75, w * 0.75); x.stroke(); x.restore(); } } },
  chevron: { name: 'Chevron', cm: 48, rough: 0.8, gen: (u, v) => { const a = Math.abs(((u * 6) % 1) - 0.5) * 2, b = (v * 12 + a * 0.9) % 1; return [mul(b < 0.5 ? [255, 255, 253] : [214, 206, 194], 0.98 + (paper(u, v) - 0.5) * 0.04), paper(u, v), 0]; } },
  stars: { name: 'Night Sky', cm: 100, rough: 0.85, draw: (x, S) => { const r = rng(8), k = S / 512; x.fillStyle = '#34425c'; x.fillRect(0, 0, S, S); for (let i = 0; i < 46; i++) { const z = (2 + r() * r() * 9) * k, c = r() < 0.3 ? '#f1dca0' : '#eef1f6'; wrap(x, S, r() * S, r() * S, 12 * k, (y) => { y.fillStyle = c; y.beginPath(); if (z > 5 * k) for (let q = 0; q < 10; q++) { const a = q * Math.PI / 5, l = q % 2 ? z * 0.42 : z; y.lineTo(Math.sin(a) * l, -Math.cos(a) * l); } else y.arc(0, 0, z * 0.45, 0, 7); y.fill(); }); } } },
  clouds: { name: 'Clouds', cm: 110, rough: 0.9, draw: (x, S) => { const r = rng(12), k = S / 512; x.fillStyle = '#cfe0ea'; x.fillRect(0, 0, S, S); for (let i = 0; i < 9; i++) wrap(x, S, ((i % 3) + (Math.floor(i / 3) % 2) * 0.5 + 0.2 + r() * 0.2) / 3 * S, (Math.floor(i / 3) + 0.5) / 3 * S, 90 * k, (y) => { y.fillStyle = '#fbfdfe'; for (const [a, b, c] of [[-34, 0, 18], [-14, -12, 25], [14, -8, 22], [36, 2, 15], [0, 4, 20]]) { y.beginPath(); y.arc(a * k, b * k, c * k, 0, 7); y.fill(); } }); } },
  slats: { name: 'Wood Slats', cm: 64, rough: 0.55, gen: (u, v) => { const a = u * 16, i = Math.floor(a), f = a - i; if (f > 0.66) return [[34, 27, 22], 0, 0]; const e = Math.min(f, 0.66 - f); return [mul(woodAt(v, f, i + 400, hx('#c99f6d'), hx('#8a5f38'), 5), 0.9 + hash(i, 2, 3) * 0.16), 0.55 + 0.45 * sst(0, 0.07, e), 0]; } },
  planks: { name: 'Wood Panels', cm: 200, rough: 0.6, gen: (() => { const g = planks({ seed: 61, light: '#d2ad7e', dark: '#97693f', rows: 12, bevel: 3 }); return (u, v, S) => g(v, u, S); })() },
  shiplap: { S: 512, name: 'Shiplap', cm: 108, rough: 0.7, gen: (u, v, S) => { const a = v * 6, f = a - Math.floor(a), e = Math.min(f, 1 - f) * S / 6; return [mul([253, 252, 248], 0.96 + (fbm(u * 5, v * 120, 5, 120, 14, 3) - 0.5) * 0.06), sst(0.8, 4.5, e), 0]; } },
  bead: { S: 512, name: 'Beadboard', cm: 40, rough: 0.6, gen: (u, v, S) => { const a = u * 5, f = a - Math.floor(a), e = Math.min(f, 1 - f), b = Math.abs(f - 0.12); return [[251, 250, 246], Math.min(sst(0.01, 0.05, e), 0.3 + 0.7 * sst(0.005, 0.03, b)), 0]; } },
  brick: { name: 'Red Brick', cm: 92, rough: 0.92, bump: 3, gen: brickWall('#b4674c', '#7c4030', '#c9c1b4', 0) },
  brick_white: { name: 'White Brick', cm: 92, rough: 0.85, bump: 3, gen: brickWall('#f4f2ed', '#dcd8cf', '#e2dfd8', 3) },
  subway: { name: 'Subway Tile', cm: 60, rough: 0.16, gen: tiles({ nx: 3, ny: 6, grout: '#c9c7c2', gw: 3, bevel: 7, stagger: 0.5, face: (u, v, id) => mul([250, 250, 247], 0.965 + id * 0.05) }) },
  zellige: { name: 'Zellige', cm: 60, rough: 0.14, gen: tiles({ nx: 5, ny: 5, grout: '#e4e0d6', gw: 2.4, bevel: 5, seed: 23, face: (u, v, id, lu, lv) => mul(mix(hx('#8fb3a7'), hx('#5f8f86'), id), 0.9 + (fbm(u * 9, v * 9, 9, 9, 51, 4) - 0.5) * 0.45 + (lu - lv) * 0.06) }) },
  mosaic: { name: 'Mosaic', cm: 40, rough: 0.2, gen: tiles({ nx: 12, ny: 12, grout: '#e9e7e1', gw: 2.6, bevel: 3, seed: 31, face: (u, v, id) => mul(mix(hx('#e8ecec'), hx('#86a3ad'), id * id), 1) }) },
  marble: { name: 'Marble Slab', cm: 240, rough: 0.12, gen: (u, v) => [marbleAt(u, v, 53, hx('#f5f4f1'), hx('#8c8d95')), 1, 0] },
  concrete: { name: 'Concrete', cm: 240, rough: 0.85, gen: (u, v, S) => { const b = fbm(u * 5, v * 5, 5, 5, 71, 6), c = Math.hypot(((u * 2) % 1) - 0.5, ((v * 2) % 1) - 0.5) * 120, e = Math.min((u * 2) % 1, 1 - (u * 2) % 1, (v * 2) % 1, 1 - (v * 2) % 1) * S / 2; const k = e < 1.4 || Math.abs(c - 2.6) < 0.5 ? 0.72 : 1; return [mul([196, 194, 190], (0.84 + b * 0.3 + speck(u, v, 1, 0.06)) * k), k < 1 ? 0.2 : 0.6 + b * 0.3, 0]; } },
};

// 계산한 무늬를 해상도마다 한 번만: 색 캔버스 + 높이 캔버스(3D 요철). 높이의 기울기로 홈 그늘·모서리 빛도 색에 굽는다
const floorCache = new Map();
const floorMaps = (id, S) => maps('f:' + id, FLOORS[id] || FLOORS.oak, S), wallMaps = (id, S) => maps('w:' + id, WALLS[id] || WALLS.paint, S);
export function maps(key, f, S) {
  const k = key + '|' + S; if (floorCache.has(k)) return floorCache.get(k);
  if (f.draw) { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#fffefb'; x.fillRect(0, 0, S, S); f.draw(x, S); const o = { col: c, h: maps('paper', { gen: (u, v) => [[255, 255, 255], paper(u, v), 0] }, Math.min(S, 512)).h }; floorCache.set(k, o); return o; }
  const col = new Float32Array(S * S * 3), H = new Float32Array(S * S), ps = S / 1024;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [c, h, t] = f.gen((x + 0.5) / S, (y + 0.5) / S, S); const i = y * S + x;
    col[i * 3] = c[0] * (1 + t); col[i * 3 + 1] = c[1] * (1 + t); col[i * 3 + 2] = c[2] * (1 + t); H[i] = h;
  }
  const cv = document.createElement('canvas'), hv = document.createElement('canvas'); cv.width = cv.height = hv.width = hv.height = S;
  const cx = cv.getContext('2d'), hxx = hv.getContext('2d'), ci = cx.createImageData(S, S), hi = hxx.createImageData(S, S);
  const bk = f.bake ?? 1, kd = 0.9 / Math.max(0.5, ps);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, l = H[y * S + (x + S - 1) % S], r = H[y * S + (x + 1) % S], u = H[((y + S - 1) % S) * S + x], d = H[((y + 1) % S) * S + x];
    const lit = 1 + ((l - r) + (u - d)) * 0.35 * bk * Math.min(1, kd) - (1 - H[i]) * 0.35 * bk;
    for (let c = 0; c < 3; c++) ci.data[i * 4 + c] = Math.max(0, Math.min(255, col[i * 3 + c] * lit));
    ci.data[i * 4 + 3] = 255; const hv8 = H[i] * 255; hi.data[i * 4] = hi.data[i * 4 + 1] = hi.data[i * 4 + 2] = hv8; hi.data[i * 4 + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); hxx.putImageData(hi, 0, 0);
  const out = { col: cv, h: hv }; floorCache.set(k, out); return out;
}
export const FLOOR_S = 1024;
export function floorCanvasOf(id, S = FLOOR_S) { return floorMaps(id, S).col; }
const floorTex = new Map();
function canvasTex(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export const wallCanvasOf = (id, S) => wallMaps(id, S).col;
export function texOf(k, make, srgb) { if (!floorTex.has(k)) floorTex.set(k, canvasTex(make(), srgb)); return floorTex.get(k); }
export const wallTexture = (id) => texOf('w:' + id, () => wallMaps(id, WALLS[id]?.S || FLOOR_S).col, true), wallBump = (id) => texOf('wh:' + id, () => wallMaps(id, WALLS[id]?.S || FLOOR_S).h, false);
export function floorTexture(id) { if (!floorTex.has(id)) floorTex.set(id, canvasTex(floorCanvasOf(id), true)); return floorTex.get(id); }
export function floorBump(id) { const k = id + ':h'; if (!floorTex.has(k)) floorTex.set(k, canvasTex(floorMaps(id, FLOOR_S).h, false)); return floorTex.get(k); }
// 창밖: 잔디 바닥 무늬와 하늘·먼 나무가 그려진 둥근 배경
export const lawnTexture = () => texOf('lawn', () => maps('lawn', { gen: (u, v) => { const n = fbm(u * 6, v * 6, 6, 6, 3, 5), b = hash(Math.floor(u * 512), Math.floor(v * 512), 2); return [mul(mix([122, 146, 88], [92, 122, 66], n), 0.78 + b * 0.36), b, 0]; } }, 512).col, true);
export function skyTexture() {
  const W = 2048, H = 1024, c = document.createElement('canvas'), x = c.getContext('2d'), r = rng(19); c.width = W; c.height = H;
  const g = x.createLinearGradient(0, 0, 0, H / 2); g.addColorStop(0, '#6d9cc9'); g.addColorStop(0.6, '#a9c8e0'); g.addColorStop(1, '#e6edf0'); x.fillStyle = g; x.fillRect(0, 0, W, H / 2 + 2);
  for (let i = 0; i < 26; i++) { const cx = r() * W, cy = H * (0.2 + r() * 0.24), s = 40 + r() * 90; for (let k = 0; k < 16; k++) { const a = cx + (r() - 0.5) * s * 3.4, b = cy + (r() - 0.5) * s * 0.5, q = s * (0.25 + r() * 0.4), gr = x.createRadialGradient(a, b, 0, a, b, q); gr.addColorStop(0, 'rgba(255,255,255,.34)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); for (const o of [-W, 0, W]) { x.save(); x.translate(o, 0); x.fillStyle = gr; x.fillRect(a - q, b - q, q * 2, q * 2); x.restore(); } } }
  // 먼 나무: 한 그루 = 작은 잎 덩이 70개(위는 햇빛, 아래는 그늘). 뒤 층은 옅고 흐리게
  [['#b7c8c6', 30, 1.6, 150], ['#93ab95', 44, 0.9, 130], ['#6f8d60', 54, 0.5, 110]].forEach(([col, h, bl, n]) => {
    const lc = document.createElement('canvas'), y = lc.getContext('2d'), c0 = hx(col), base = H / 2 + 6; lc.width = W; lc.height = H; y.fillStyle = `rgb(${mul(c0, 0.62).map(Math.round)})`; y.fillRect(0, base - h * 0.3, W, h);
    for (let i = 0; i < n; i++) {
      const cx = ((i + r()) / n) * W, th = h * (0.6 + r() * 0.6), rx = th * (0.34 + r() * 0.2), tint = 0.9 + r() * 0.2;
      { const g = y.createLinearGradient(0, base - th, 0, base); g.addColorStop(0, `rgb(${mul(c0, 0.92 * tint).map(Math.round)})`); g.addColorStop(1, `rgb(${mul(c0, 0.62).map(Math.round)})`); y.fillStyle = g; for (const o of [-W, 0, W]) { y.beginPath(); y.ellipse(cx + o, base - th * 0.5, rx * 0.95, th * 0.44, 0, 0, 7); y.fill(); } }
      for (let q = 0; q < 70; q++) { const a = r() * 6.28, d = Math.sqrt(r()), px = cx + Math.cos(a) * d * rx, up = 0.55 + Math.sin(a) * d * 0.45, py = base - th * up, lit = 0.58 + (q / 70) * 0.2 + up * 0.32 + r() * 0.12; y.fillStyle = `rgb(${mul(c0, lit * tint).map((v) => Math.min(255, Math.round(v)))})`; for (const o of px < 40 ? [0, W] : px > W - 40 ? [0, -W] : [0]) { y.beginPath(); y.ellipse(px + o, py, 1.6 + r() * 2.6, 1.3 + r() * 1.9, r() * 3, 0, 7); y.fill(); } }
    }
    x.filter = `blur(${bl}px)`; x.drawImage(lc, 0, 0);
  }); x.filter = 'none'; x.globalAlpha = 1;
  x.fillStyle = '#8ba06a'; x.fillRect(0, H / 2 + 4, W, H / 2); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}
