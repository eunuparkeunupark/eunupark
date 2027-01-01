// 몸과 옷: 목에서 발까지 내려오는 원뿔 몸통에 옷을 면으로 감싼다. 옷 한 벌 = 높이마다 [y, 몸에서 띄운 거리] 줄을 이은 통(shell) + 몸 위에 얹은 조각(patch·flap).
// 겹쳐 입는 순서는 띄운 거리로 지킨다: 살 < 바지(0.016) < 상의(≤0.045) < 외투(≥0.05). 무늬 그림 없이 색과 면으로만.
import * as THREE from 'three';
import { HEAD, skinTone } from './face.js';
import { Lump, rng, vec } from './kit.js';

const PI = Math.PI, T = PI * 2, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = (c) => '#' + c.getHexString(), lum = (c) => { const k = new THREE.Color(c); return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b; };
/** 옷의 골·시보리 색: 밝은 옷은 어둡게, 까만 옷은 밝게 */
export const shade = (c, k = 0.82) => { const q = new THREE.Color(c); return lum(c) < 0.02 && k < 1 ? hex(q.add(new THREE.Color(0.02, 0.02, 0.022))) : hex(q.multiplyScalar(k)); };
/** 까만 옷도 면이 보이게 아주 조금 띄운다 */
const cloth = (c) => { const q = new THREE.Color(c), l = lum(c); return l < 0.012 ? hex(q.add(new THREE.Color(0.011, 0.0115, 0.013))) : c; };

export const BODY = { y0: 0.1, y1: 0.84, r0: 0.315, r1: 0.18, flat: 0.84 }, WAIST = 0.35;
/** 몸통 겉면: a = 앞에서 돈 각, y = 높이, out = 띄운 거리 */
export const skinAt = (a, y, out = 0) => { const r = BODY.r0 + (BODY.r1 - BODY.r0) * ((y - BODY.y0) / (BODY.y1 - BODY.y0)) + out; return vec(Math.sin(a) * r, y, Math.cos(a) * r * BODY.flat); };

/** 몸 위에 얹는 네모 조각. 가장자리는 몸까지 닫는다 */
export function patch(L, a0, a1, y0, y1, out, color, { tone = 1, cols = 1, rows = 1, base = out - 0.03 } = {}) {
  const c = new THREE.Color(color).multiplyScalar(tone), e = c.clone().multiplyScalar(0.8), P = (i, j, o) => skinAt(mix(a0, a1, i / cols), mix(y0, y1, j / rows), o);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    L.quad(P(i, j, out), P(i + 1, j, out), P(i + 1, j + 1, out), P(i, j + 1, out), c);
    if (!j) L.quad(P(i, 0, base), P(i + 1, 0, base), P(i + 1, 0, out), P(i, 0, out), e); if (j === rows - 1) L.quad(P(i, rows, out), P(i + 1, rows, out), P(i + 1, rows, base), P(i, rows, base), c);
    if (!i) L.quad(P(0, j, base), P(0, j, out), P(0, j + 1, out), P(0, j + 1, base), e); if (i === cols - 1) L.quad(P(cols, j, out), P(cols, j, base), P(cols, j + 1, base), P(cols, j + 1, out), e);
  }
}
/** 깃·라펠: 몸 위 점 [a, y, out] 들(바깥에서 반시계)로 만든 얇은 판. s = -1 은 좌우 뒤집기 */
export function flap(L, pts, color, s = 1, th = 0.016) {
  const c = new THREE.Color(color), e = c.clone().multiplyScalar(0.75), O = pts.map(([a, y, o]) => skinAt(a * s, y, o)), I = pts.map(([a, y, o]) => skinAt(a * s, y, o - th)), n = pts.length;
  for (let i = 1; i < n - 1; i++) { if (s > 0) { L.tri(O[0], O[i], O[i + 1], c); L.tri(I[0], I[i + 1], I[i], e); } else { L.tri(O[0], O[i + 1], O[i], c); L.tri(I[0], I[i], I[i + 1], e); } }
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; if (s > 0) L.quad(O[i], I[i], I[k], O[k], e); else L.quad(O[i], O[k], I[k], I[i], e); }
}
const both = (f) => { f(1); f(-1); };
const dot = (L, a, y, out, r, c) => { const p = skinAt(a, y, out); L.ico(r, 0, c, { at: [p.x, p.y, p.z], s: [1, 1, 0.6], tint: 0.03 }); };
/**
 * 통: rows = [[y, out, 색?], …] 아래에서 위로. open(y) = 앞이 벌어진 반각(0 이면 닫힘), n 칸, puff(i, j) 면마다 더 띄우기, col(i, j) 색
 */
function shell(L, rows, color, { n = 16, open, puff, col, wild = 0.03, inner = 0.03, seed = 5 } = {}) {
  const r = rng(seed), m = rows.length, c = new THREE.Color(), A = (i, j) => { const o = open ? Math.max(0, open(rows[j][0])) : 0; return o + (T - 2 * o) * (i / n); };
  const O = rows.map(([y, o], j) => Array.from({ length: n + 1 }, (_, i) => skinAt(A(i, j), y, o + (puff ? puff(i % n, j) : 0)))), I = rows.map(([y, o], j) => Array.from({ length: n + 1 }, (_, i) => skinAt(A(i, j), y, o - inner)));
  const set = (i, j, k = 1) => { c.set(col?.(i, j) ?? rows[j][2] ?? color).multiplyScalar(k * (1 + (r() * 2 - 1) * wild)); return c; };
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) {
    const a = O[j][i], b = O[j][i + 1], d = O[j + 1][i + 1], e = O[j + 1][i], k = 1 + (r() * 2 - 1) * wild; set(i, j, k); if ((i + j) % 2) { L.tri(a, b, d, c); L.tri(a, d, e, c); } else { L.tri(a, b, e, c); L.tri(b, d, e, c); }
    if (open) L.quad(I[j][i], I[j + 1][i], I[j + 1][i + 1], I[j][i + 1], set(i, j, 0.55));
  }
  for (let i = 0; i < n; i++) { L.quad(I[0][i], I[0][i + 1], O[0][i + 1], O[0][i], set(i, 0, 0.72)); L.quad(O[m - 1][i], O[m - 1][i + 1], I[m - 1][i + 1], I[m - 1][i], set(i, m - 2, 0.9)); }
  if (open) for (let j = 0; j < m - 1; j++) { L.quad(O[j][0], O[j + 1][0], I[j + 1][0], I[j][0], set(0, j, 0.8)); L.quad(O[j][n], I[j][n], I[j + 1][n], O[j + 1][n], set(n - 1, j, 0.8)); }
}

// ---------- 하의 ----------
/** 바지: 가랑이 아래는 앞뒤 가운데가 파여 두 다리로 보인다. hem 밑단 높이, wide(y) 통 */
function trousers(L, color, { hem = 0.1, wide = () => 0, notch = 1, rows = [WAIST + 0.02, 0.3, 0.22, 0.16] } = {}) {
  const n = 16, ys = [...rows.filter((y) => y > hem + 0.02), hem], c = new THREE.Color(), r = rng(4);
  const P = ys.map((y) => Array.from({ length: n }, (_, i) => { const a = (i / n) * T, k = notch * clamp((0.3 - y) / 0.1, 0, 1), d = Math.min(Math.abs(Math.sin(a)) * 2.6, 1), p = skinAt(a, y, 0.014 + wide(y)); p.z *= 1 - k * 0.5 * (1 - d) ** 1.5; return p; }));
  for (let j = 1; j < ys.length; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; c.set(color).multiplyScalar(0.97 + r() * 0.07); L.quad(P[j][i], P[j][k], P[j - 1][k], P[j - 1][i], c); }
  const low = P[P.length - 1]; for (let i = 0; i < n; i++) { const k = (i + 1) % n; c.set(color).multiplyScalar(0.55); L.tri(low[k], low[i], vec(0, hem + 0.01, 0), c); }
}
/** 맨다리·맨몸 */
const bareLegs = (S, skin, top) => trousers(S, skinTone(skin, '#efd6c1'), { hem: 0.1, rows: [top, 0.28, 0.2, 0.15], wide: () => -0.022, notch: 1.2 });
const bareTrunk = (S, skin) => shell(S, [[0.28, 0], [0.45, 0], [0.62, 0], [0.84, 0]], skinTone(skin, '#f0d8c4'), { wild: 0.02 });
const belt = (L, color) => { patch(L, 0, T, WAIST - 0.022, WAIST + 0.016, 0.027, color, { cols: 16 }); patch(L, -0.1, 0.1, WAIST - 0.028, WAIST + 0.022, 0.036, '#cdb468', { cols: 1 }); };
const BOT = {
  pants(L, c, skin, covered) { // 청바지: 벨트·사선 앞주머니·접은 밑단
    trousers(L, c, { hem: 0.115, wide: (y) => Math.max(0, 0.29 - y) * 0.06 }); const hi = shade(c, lum(c) < 0.02 ? 2.4 : 1.35);
    if (!covered) { belt(L, lum(c) < 0.02 ? '#6b4423' : '#2a2624'); both((s) => flap(L, [[0.95, 0.325, 0.03], [1.02, 0.325, 0.03], [0.66, 0.255, 0.032], [0.6, 0.27, 0.032]].reverse(), hi, s, 0.01)); patch(L, -0.028, 0.028, 0.25, 0.325, 0.028, shade(c, 0.78)); }
    both((s) => { for (let i = 0; i < 5; i++) { const a = s * (0.36 + i * 0.46); patch(L, Math.min(a, a + s * 0.46), Math.max(a, a + s * 0.46), 0.1, 0.142, 0.03, hi, { base: 0 }); } });
  },
  slacks(L, c, skin, covered) { trousers(L, c, { hem: 0.07, wide: (y) => Math.max(0, 0.29 - y) * 0.2 }); both((s) => patch(L, s * 0.5 - 0.016, s * 0.5 + 0.016, 0.085, 0.3, 0.05, shade(c, 1.25), { base: 0 })); if (!covered) belt(L, '#2a2624'); },
  jogger(L, c, skin, covered) { trousers(L, c, { hem: 0.13, wide: (y) => Math.sin(clamp((0.29 - y) / 0.15, 0, 1) * PI) * 0.022 }); for (let i = 0; i < 16; i++) if (i % 8) patch(L, (i - 0.5) / 16 * T, (i + 0.5) / 16 * T, 0.095, 0.145, i % 2 ? 0.006 : 0.012, shade(c), { base: -0.03 }); both((s) => patch(L, s * PI / 2 - 0.09, s * PI / 2 + 0.09, 0.14, 0.3, 0.046, lum(c) > 0.6 ? '#2b2f3a' : '#f2f0ea', { rows: 3, base: 0 })); if (!covered) { patch(L, 0, T, WAIST - 0.02, WAIST + 0.016, 0.026, shade(c), { cols: 16 }); both((s) => patch(L, s * 0.1 - 0.02, s * 0.1 + 0.02, 0.255, WAIST, 0.036, '#f2f0ea')); } },
  shorts(L, c, skin, covered, S) { bareLegs(S, skin, 0.24); trousers(L, c, { hem: 0.205, rows: [WAIST + 0.02, 0.28], wide: (y) => Math.max(0, 0.29 - y) * 0.45, notch: 0.9 }); if (!covered) belt(L, lum(c) < 0.02 ? '#6b4423' : '#2a2624'); },
  skirt(L, c, skin, covered, S) { bareLegs(S, skin, 0.26); shell(L, [[0.165, 0.085], [0.25, 0.045], [WAIST, 0.014]], c, { n: 24, puff: (i, j) => (i % 2 ? 0.016 : -0.006) * (2 - j) * 0.6, wild: 0.04, inner: 0.05 }); if (!covered) patch(L, 0, T, WAIST - 0.02, WAIST + 0.018, 0.026, shade(c), { cols: 16 }); },
  none(L, c, skin, covered, S) { bareLegs(S, skin, 0.26); trousers(L, '#f2f0ea', { hem: 0.215, rows: [WAIST, 0.28], wide: () => 0, notch: 1 }); patch(L, 0, T, WAIST - 0.022, WAIST + 0.012, 0.018, '#dedad0', { cols: 16 }); },
};

// ---------- 상의 ----------
const rib = (L, y0, y1, out, color, n = 16) => shell(L, [[y0, out], [y1, out - 0.002]], color, { n: n * 2, puff: (i) => (i % 2 ? 0.006 : 0), col: (i) => (i % 2 ? color : shade(color, 0.9)), wild: 0 }); // 골지
const pin = (c) => (lum(c) > 0.6 ? '#8d9097' : '#f6f4ee');
const collar = (L, c, s, w = 1) => flap(L, [[0.02, 0.765, 0.05], [0.3 * w, 0.685, 0.06], [0.72 * w, 0.735, 0.055], [0.95, 0.8, 0.04], [0.5, 0.815, 0.03]], c, s);
const TOP = {
  tee(L, c) { shell(L, [[0.305, 0.03], [0.345, 0.029], [0.47, 0.016], [0.64, 0.012], [0.8, 0.012]], c); patch(L, 0, T, 0.3, 0.33, 0.034, shade(c, 0.92), { cols: 16 }); patch(L, 0, T, 0.762, 0.805, 0.022, shade(c, 0.88), { cols: 16 }); },
  tank(L, c, skin, under, S) { bareTrunk(S, skin); shell(L, [[0.3, 0.028], [0.345, 0.027], [0.47, 0.016], [0.6, 0.012]], c); for (const m of [0, PI]) { patch(L, m - T * 3 / 16, m + T * 3 / 16, 0.598, 0.66, 0.0125, c, { cols: 6, base: -0.02 }); both((s) => patch(L, m + s * T * 2.25 / 16 - T * 0.75 / 16, m + s * T * 2.25 / 16 + T * 0.75 / 16, 0.658, 0.86, 0.0135, c, { cols: 2, rows: 2, base: -0.02 })); } },
  hoodie(L, c) {
    rib(L, 0.285, 0.33, 0.032, shade(c)); shell(L, [[0.325, 0.034], [0.37, 0.05], [0.5, 0.042], [0.66, 0.034], [0.8, 0.03]], c);
    flap(L, [[-0.62, 0.36, 0.064], [0.62, 0.36, 0.064], [0.62, 0.43, 0.06], [0.42, 0.52, 0.056], [-0.42, 0.52, 0.056], [-0.62, 0.43, 0.06]], shade(c, 0.9), 1, 0.03);
    shell(L, [[0.7, 0.045], [0.745, 0.085], [0.8, 0.09], [0.84, 0.05]], c, { puff: (i) => { const b = (1 - Math.cos((i / 16) * T)) / 2; return b * b * 0.1 - (b < 0.1 ? 0.012 : 0); }, inner: 0.05 }); // 뒤로 젖힌 모자
    both((s) => { patch(L, s * 0.17 - 0.022, s * 0.17 + 0.022, 0.55, 0.71, 0.052, '#f4f2ec'); dot(L, s * 0.17, 0.545, 0.05, 0.016, '#b9bec6'); });
  },
  shirt(L, c, skin, under) {
    shell(L, [[0.27, 0.034], [0.345, 0.031], [0.47, 0.019], [0.64, 0.014], [0.8, 0.014]], c); patch(L, -0.06, 0.06, 0.275, 0.77, 0.03, shade(c, 0.93), { rows: 3 });
    for (let i = 0; i < 5; i++) dot(L, 0, 0.34 + i * 0.088, 0.036, 0.0135, pin(c)); if (under) return; both((s) => collar(L, shade(c, 1.05), s)); patch(L, 0.45, 0.85, 0.56, 0.65, 0.026, shade(c, 0.93));
  },
  none(L, c, skin, under, S) { bareTrunk(S, skin); },
  sweat(L, c) { rib(L, 0.285, 0.332, 0.032, shade(c)); shell(L, [[0.327, 0.034], [0.37, 0.048], [0.5, 0.038], [0.66, 0.028], [0.8, 0.024]], c); rib(L, 0.745, 0.8, 0.036, shade(c)); flap(L, [[0, 0.67, 0.038], [0.11, 0.745, 0.038], [-0.11, 0.745, 0.038]], shade(c, 0.88), 1, 0.012); },
  turtle(L, c) { shell(L, [[0.3, 0.032], [0.345, 0.034], [0.5, 0.022], [0.66, 0.016], [0.76, 0.016]], c, { n: 32, puff: (i) => (i % 2 ? 0.007 : 0), col: (i) => (i % 2 ? c : shade(c, 0.9)), wild: 0.01 }); shell(L, [[0.7, 0.05], [0.72, 0.062], [0.8, 0.056], [0.825, 0.04]], c, { n: 24, puff: (i) => (i % 2 ? 0.006 : 0), wild: 0.02 }); },
  polo(L, c, skin, under) { shell(L, [[0.3, 0.03], [0.345, 0.029], [0.47, 0.016], [0.64, 0.012], [0.8, 0.012]], c); patch(L, -0.085, 0.085, 0.6, 0.77, 0.026, shade(c, 0.9)); for (const y of [0.64, 0.7]) dot(L, 0, y, 0.032, 0.0135, pin(c)); if (!under) both((s) => collar(L, shade(c, 0.94), s, 0.85)); },
};
/** 소매: [길이 0..1, 어깨 굵기, 소매 끝 굵기, 시보리] */
const SLEEVE = { tee: [0.55, 0.09, 0.076], polo: [0.52, 0.088, 0.072, 1], hoodie: [0.86, 0.096, 0.076, 2], shirt: [0.88, 0.086, 0.066, 1], sweat: [0.86, 0.095, 0.074, 2], turtle: [0.88, 0.084, 0.064, 2] };

// ---------- 외투 ----------
const vee = (y, low, w) => clamp((y - low) / (0.8 - low), 0, 1) * w;
const lapel = (L, c, low, s, w = 1) => { const o = 0.082; flap(L, [[0.03, low + 0.01, o], [vee(0.6, low, 0.58) + 0.3 * w, 0.6, o], [vee(0.66, low, 0.58) + 0.36 * w, 0.655, o], [vee(0.66, low, 0.58) + 0.22 * w, 0.66, o], [0.62, 0.8, o - 0.01], [0.5, 0.8, o - 0.01], [vee(0.6, low, 0.58), 0.6, o]], c, s, 0.02); flap(L, [[vee(0.66, low, 0.58) + 0.24 * w, 0.668, o + 0.004], [0.9, 0.7, o], [1.25, 0.8, o - 0.014], [0.62, 0.81, o - 0.012]], shade(c, 0.9), s, 0.02); };
const OUT = {
  trench(L, c) {
    const rows = [[0.13, 0.1], [0.25, 0.08], [0.4, 0.056], [0.55, 0.058], [0.68, 0.055], [0.8, 0.052]], d = shade(c, 0.86);
    shell(L, rows, c, { open: (y) => (y > 0.5 ? vee(y, 0.5, 0.58) : y < 0.36 ? (0.36 - y) * 0.5 : 0) }); lapel(L, c, 0.5, 1, 1.15); lapel(L, c, 0.5, -1, 1.15);
    patch(L, 0, T, 0.385, 0.43, 0.078, d, { cols: 16 }); flap(L, [[-0.16, 0.37, 0.095], [0.1, 0.37, 0.095], [0.1, 0.445, 0.095], [-0.16, 0.445, 0.095]], '#3a2c22', 1, 0.02); flap(L, [[-0.1, 0.388, 0.099], [0.04, 0.388, 0.099], [0.04, 0.427, 0.099], [-0.1, 0.427, 0.099]], d, 1, 0.01);
    both((s) => { for (const y of [0.47, 0.335]) dot(L, s * 0.26, y, y > 0.4 ? 0.068 : 0.078, 0.019, '#3a2c22'); patch(L, s * 1.05 - 0.2, s * 1.05 + 0.2, 0.27, 0.3, 0.09, d, { cols: 2 }); patch(L, s * 1.5 - 0.2, s * 1.5 + 0.2, 0.755, 0.785, 0.07, d, { cols: 2 }); });
  },
  puffer(L, c) {
    const rows = []; for (let i = 0; i < 5; i++) { const y = 0.29 + i * 0.096, k = 1 - i * 0.05; rows.push([y, 0.052], [y + 0.024, 0.105 * k], [y + 0.07, 0.102 * k]); } rows.push([0.77, 0.05]);
    shell(L, rows, c, { wild: 0.05, col: (i, j) => (j % 3 === 2 ? shade(c, 0.8) : undefined) }); shell(L, [[0.75, 0.06], [0.775, 0.098], [0.835, 0.094], [0.86, 0.06]], c, { inner: 0.05 }); patch(L, -0.03, 0.03, 0.29, 0.83, 0.105, shade(c, 0.6), { rows: 4, base: 0.04 }); const p = skinAt(0, 0.76, 0.125); L.box(0.022, 0.05, 0.014, '#cfd3d8', { at: [p.x, p.y, p.z] });
  },
  cardigan(L, c) { const d = shade(c, 0.86), open = (y) => vee(y, 0.45, 0.52) + 0.015; shell(L, [[0.24, 0.068], [0.33, 0.062], [0.47, 0.052], [0.64, 0.05], [0.8, 0.05]], c, { n: 24, open, puff: (i) => (i % 2 ? 0.005 : 0), wild: 0.02 }); both((s) => { flap(L, [[0.0, 0.235, 0.078], [0.12, 0.235, 0.078], [0.13, 0.46, 0.066], [0, 0.46, 0.066]], d, s); flap(L, [[0, 0.455, 0.066], [0.14, 0.455, 0.066], [0.68, 0.8, 0.062], [0.5, 0.8, 0.062]], d, s); patch(L, s * 0.78 - 0.17, s * 0.78 + 0.17, 0.3, 0.4, 0.07, d, { cols: 2 }); }); for (const y of [0.27, 0.34, 0.41]) dot(L, 0.06, y, 0.08, 0.016, '#6f4e37'); },
  jumper(L, c) { rib(L, 0.275, 0.325, 0.052, shade(c)); shell(L, [[0.32, 0.056], [0.365, 0.082], [0.5, 0.072], [0.66, 0.06], [0.79, 0.054]], c); rib(L, 0.745, 0.81, 0.066, shade(c)); patch(L, -0.025, 0.025, 0.285, 0.79, 0.082, '#c3c8ce', { rows: 4, base: 0.03 }); both((s) => flap(L, [[0.55, 0.42, 0.084], [0.62, 0.41, 0.084], [0.82, 0.5, 0.078], [0.75, 0.51, 0.078]], shade(c, 0.7), s, 0.014)); },
  blazer(L, c) {
    shell(L, [[0.215, 0.07], [0.33, 0.06], [0.47, 0.052], [0.64, 0.052], [0.8, 0.05]], c, { open: (y) => (y > 0.43 ? vee(y, 0.43, 0.58) : y < 0.33 ? (0.33 - y) * 2.2 : 0) }); lapel(L, c, 0.43, 1); lapel(L, c, 0.43, -1);
    for (const y of [0.345, 0.41]) dot(L, 0.03, y, 0.064, 0.0165, '#2c2622'); both((s) => patch(L, s * 0.85 - 0.19, s * 0.85 + 0.19, 0.325, 0.36, 0.074, shade(c, 0.84), { cols: 2 })); flap(L, [[0.62, 0.55, 0.078], [0.86, 0.56, 0.078], [0.84, 0.585, 0.078], [0.74, 0.605, 0.078], [0.62, 0.575, 0.078]], '#f2f0ea', 1, 0.012);
  },
  denim(L, c) {
    const s0 = lum(c) > 0.55 ? shade(c, 0.78) : shade(c, lum(c) < 0.02 ? 2.6 : 1.5); shell(L, [[0.32, 0.06], [0.37, 0.066], [0.5, 0.058], [0.66, 0.052], [0.8, 0.05]], c); patch(L, 0, T, 0.3, 0.345, 0.07, shade(c, 0.9), { cols: 16 }); patch(L, -0.06, 0.06, 0.34, 0.77, 0.068, shade(c, 0.9), { rows: 3 });
    for (let i = 0; i < 5; i++) dot(L, 0, 0.325 + i * 0.1, 0.078, 0.0145, '#c98f4e'); both((s) => { patch(L, s * 0.55 - 0.24, s * 0.55 + 0.24, 0.52, 0.64, 0.066, shade(c, 0.94), { cols: 2 }); flap(L, [[0.31, 0.635, 0.078], [0.55, 0.595, 0.08], [0.79, 0.635, 0.078], [0.79, 0.66, 0.074], [0.31, 0.66, 0.074]], shade(c, 1.1), s, 0.016); dot(L, s * 0.55, 0.62, 0.084, 0.012, '#c98f4e'); for (const a of [0.34, 0.76]) patch(L, s * a - 0.011, s * a + 0.011, 0.345, 0.52, 0.068, s0, { rows: 2 }); collar(L, shade(c, 1.08), s, 1.15); }); patch(L, 1.0, T - 1.0, 0.655, 0.667, 0.06, s0, { cols: 10 });
    both((s) => flap(L, [[0.02, 0.76, 0.085], [0.34, 0.675, 0.092], [0.82, 0.73, 0.088], [1.05, 0.805, 0.07], [0.5, 0.82, 0.06]], shade(c, 1.1), s, 0.03));
  },
  varsity(L, c) { const w = alt(c); shell(L, [[0.325, 0.056], [0.37, 0.078], [0.5, 0.068], [0.66, 0.058], [0.79, 0.053]], c); for (const [y, k] of [[0.275, c], [0.29, w], [0.303, c], [0.316, w]]) patch(L, 0, T, y, y + 0.014, 0.066, k, { cols: 16, base: 0.02 }); patch(L, 0, T, 0.755, 0.777, 0.074, w, { cols: 16 }); patch(L, 0, T, 0.777, 0.81, 0.074, c, { cols: 16 }); patch(L, -0.05, 0.05, 0.325, 0.755, 0.08, shade(c, 0.88), { rows: 3 }); for (let i = 0; i < 5; i++) dot(L, 0, 0.37 + i * 0.085, 0.088, 0.0145, '#e9e9e4'); flap(L, [[0.45, 0.55, 0.082], [0.52, 0.55, 0.082], [0.52, 0.625, 0.078], [0.75, 0.625, 0.078], [0.75, 0.67, 0.076], [0.45, 0.67, 0.076]].reverse().reverse(), w, 1, 0.012); flap(L, [[0.45, 0.535, 0.083], [0.72, 0.535, 0.083], [0.72, 0.565, 0.082], [0.45, 0.565, 0.082]], w, 1, 0.012); },
};
const alt = (c) => (lum(c) > 0.5 ? '#1F2A44' : '#EFE9DC');
const OSLEEVE = { trench: [0.9, 0.112, 0.092, 1], puffer: [0.9, 0.122, 0.1, 3], cardigan: [0.9, 0.106, 0.084, 1], jumper: [0.88, 0.112, 0.088, 2], blazer: [0.91, 0.108, 0.086], denim: [0.89, 0.108, 0.086, 1], varsity: [0.88, 0.112, 0.088, 4] };

/** o = {top, tc, bot, bc, ow, oc, skin} (이름 k 와 색). 맨살은 S 에 따로 모을 수 있다 */
export function drawBody(L, o, S = L) {
  const has = o.ow && o.ow !== 'none', long = has || (o.top !== 'none' && o.top !== undefined);
  (BOT[o.bot] ?? BOT.pants)(L, cloth(o.bc), o.skin, long, S); (TOP[o.top] ?? TOP.tee)(L, cloth(o.tc), o.skin, has, S); if (has) OUT[o.ow]?.(L, cloth(o.oc), o.skin);
}
/** 어깨(0,0,0)에서 늘어진 팔의 손 자리(s = 1 은 +x 쪽) */
export const HAND = [0.138, -0.345, 0.053];
const PATH = new THREE.CatmullRomCurve3([[-0.05, 0.03, 0], [0.045, -0.06, 0], [0.105, -0.19, 0.005], [0.13, -0.31, 0.045]].map((p) => vec(...p)));
/** 팔 길이 t(0..1)에서 굵기 r 인 고리 */
const ringAt = (s, t, r, n = 8) => { const p = PATH.getPoint(t), d = PATH.getTangent(t); p.x *= s; d.x *= s; const u = vec(0, 0, 1).cross(d).normalize(), w = d.clone().cross(u); return Array.from({ length: n }, (_, i) => { const a = (i / n) * T; return p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); }); };
/** 팔 전체: 소매 + 맨살. 손은 따로(drawHand) */
export function drawArm(L, s, o, S = L) {
  const c = new THREE.Color(), rnd = rng(13), band = (t0, r0, t1, r1, col, k = 1, w = 0.03, M = L) => { const A = ringAt(s, t0, r0), B = ringAt(s, t1, r1); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; c.set(col).multiplyScalar(k * (1 + (rnd() * 2 - 1) * w)); M.quad(A[i], A[j], B[j], B[i], c); } };
  const close = (t, r0, r1, col) => band(t, r0, t, r1, col, 0.7, 0);
  const sleeve = ([len, r0, r1, cuff], col, sub) => { // 시보리 1 접은 단, 2 골지, 3 누빔(패딩), 4 줄무늬
    const n = cuff === 3 ? 4 : 5, R = (k) => mix(r0, r1, k); close(0, 0.02, r0, col);
    for (let j = 0; j < n; j++) { const a = (j / n) * len, b = ((j + 1) / n) * len; if (cuff === 3) { const r = R((j + 0.5) / n); band(a, r * 0.8, a + (b - a) * 0.25, r, col); band(a + (b - a) * 0.25, r, a + (b - a) * 0.75, r, col, 1.04); band(a + (b - a) * 0.75, r, b, r * 0.8, col, 0.86); } else band(a, R(j / n), b, R((j + 1) / n) + (cuff === 2 && j === n - 2 ? 0.006 : 0), col); }
    const e = cuff === 3 ? r1 * 0.8 : r1, w = cuff === 2 || cuff === 4 ? 0.1 : 0.085; if (!cuff || cuff === 3) { close(len, e, 0.03, col); return; }
    if (cuff === 4) { const q = [sub, col, sub]; q.forEach((k, i) => band(len + i * 0.026, e * 0.9, len + (i + 1) * 0.026, e * 0.9, k)); close(len + 0.078, e * 0.9, 0.03, col); }
    else if (cuff === 2) { band(len - 0.01, e, len + 0.005, e * 0.84, col, 0.85); band(len + 0.005, e * 0.84, Math.min(1, len + w), e * 0.82, shade(col)); close(Math.min(1, len + w), e * 0.82, 0.03, col); }
    else { close(len - w, e, e + 0.011, col); band(len - w, e + 0.011, len + 0.01, e + 0.011, shade(col, 0.9)); close(len + 0.01, e + 0.011, 0.03, col); }
  };
  const has = o.ow && o.ow !== 'none', cut = SLEEVE[o.top], bare = skinTone(o.skin, '#efd6c1'), long = has ? 0.86 : cut ? cut[0] : 0;
  if (long < 0.8) band(Math.max(0, long - 0.06), 0.062, 0.8, 0.056, bare, 1, 0.02, S); band(0.8, 0.056, 1, 0.05, bare, 1, 0.02, S); if (!long) band(0, 0.02, 0, 0.062, bare, 0.9, 0, S);
  if (has) sleeve(OSLEEVE[o.ow], o.ow === 'varsity' ? cloth(alt(o.oc)) : cloth(o.oc), cloth(o.oc)); else if (cut) sleeve(cut, cloth(o.tc));
  if (o.wt && o.wt !== 'none') { const t = 0.94, p = PATH.getPoint(t), d = PATH.getTangent(t); p.x *= s; d.x *= s; d.negate(); const out = vec(s, 0, 0.35); out.addScaledVector(d, -out.dot(d)).normalize(); const M = new THREE.Matrix4().makeBasis(d.clone().cross(out), d, out).setPosition(p); const W = new Lump(2); drawWatch(W, o.wt, o.wm, o.wb, has || long > 0.8 ? 0.064 : 0.058); L.join(W, M); }
}
/** 벙어리 손: 손바닥 + 엄지. 가운데가 0 */
export function drawHand(L, s, skin) { const c = skinTone(skin, '#eed5c0'); L.ico(1, 1, c, { s: [0.078, 0.095, 0.084], tint: 0.02 }).ico(1, 0, c, { at: [-s * 0.043, 0.02, 0.064], rot: [0.5, 0, s * 0.3], s: [0.029, 0.045, 0.031], tint: 0 }); }
/** 신발(흰 운동화: 위·밑창 두 색) 또는 맨발 */
export function drawFoot(L, skin) { if (skin) L.ico(1, 1, skinTone(skin, '#eed5c0'), { s: [0.135, 0.072, 0.22], tint: 0.02 }); else { L.ico(1, 1, '#f7f5f0', { at: [0, 0.006, 0], s: [0.15, 0.084, 0.24], tint: 0.02 }); L.cyl(0.148, 0.152, 0.034, 10, '#dcd9d0', { at: [0, -0.078, 0.0], s: [1.03, 1, 1.6], tint: 0.02 }); } }

// ---------- 장신구 ----------
const LENS = {
  aviator: [[-.1, .062], [.1, .066], [.122, .012], [.09, -.074], [.015, -.1], [-.066, -.07], [-.106, -.006]],
  wayfarer: [[-.108, .066], [.128, .082], [.114, -.042], [.07, -.074], [-.066, -.07], [-.106, -.028]],
  round: Array.from({ length: 10 }, (_, i) => { const a = -(i / 10) * T + 0.3; return [Math.cos(a) * 0.1, Math.sin(a) * 0.096]; }),
  square: [[-.108, .05], [-.094, .064], [.104, .068], [.12, .052], [.116, -.05], [.1, -.066], [-.09, -.064], [-.106, -.048]],
};
/** 안경 면의 앞뒤: 가운데는 눈썹 앞, 바깥은 관자놀이로 */
const faceZ = (x) => 0.412 - Math.max(0, Math.abs(x) - 0.07) ** 2 * 2.1;
/** 테는 L 에, 투명 렌즈는 G 에(선글라스 렌즈는 불투명이라 L) */
export function drawGlasses(L, G, k, color) {
  const P = LENS[k]; if (!P) return; const sun = k === 'aviator' || k === 'wayfarer', t = { aviator: 0.008, wayfarer: 0.02, round: 0.012, square: 0.015 }[k], c = new THREE.Color(color), d = c.clone().multiplyScalar(0.7), cx = 0.158, cy = -0.004;
  const at = (x, y, s, dz = 0) => vec((cx + x) * s, cy + y, faceZ(cx + x) + dz);
  both((s) => {
    const n = P.length, q = (a, b, e, f, col) => { if (s > 0) L.quad(a, f, e, b, col); else L.quad(a, b, e, f, col); }, big = P.map(([x, y]) => { const l = Math.hypot(x, y); return [x * (1 + t / l), y * (1 + (k === 'wayfarer' && y > 0 ? 1.5 : 1) * t / l)]; });
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = at(...P[i], s), b = at(...P[j], s), e = at(...big[j], s), f = at(...big[i], s), back = (v) => v.clone().setZ(v.z - 0.03); q(a, b, e, f, c); q(f, e, back(e), back(f), d); q(b, a, back(a), back(b), d); }
    const lens = P.map(([x, y]) => at(x, y, s, -0.008)), put = (K, col) => { for (let i = 1; i < n - 1; i++) { if (s > 0) K.tri(lens[0], lens[i + 1], lens[i], col(i)); else K.tri(lens[0], lens[i], lens[i + 1], col(i)); } };
    if (sun) { const A = new THREE.Color(k === 'aviator' ? '#39473a' : '#17181c'), B = A.clone().multiplyScalar(2.1); put(L, (i) => (i === 2 ? B : A)); } else put(G, () => new THREE.Color('#dff0ff'));
    const e = vec((cx + P.reduce((m, p) => Math.max(m, p[0]), 0) + t * 0.5) * s, 0.03, 0); e.z = faceZ(e.x); const h = vec(s * (HEAD.half + 0.03), 0.03, -0.08), m = e.clone().lerp(h, 0.5), v = h.clone().sub(e); // 다리
    L.box(0.014, 0.022, v.length(), d, { at: [m.x, m.y, m.z], rot: [0, Math.atan2(v.x, v.z), 0], tint: 0 });
  });
  L.box(0.1, k === 'wayfarer' ? 0.024 : 0.014, 0.02, c, { at: [0, 0.036, 0.413], tint: 0 }); if (k === 'aviator') L.box(0.13, 0.012, 0.014, c, { at: [0, 0.062, 0.41], tint: 0 });
}
/** 목걸이: 몸 앞에 반원으로 걸린 고리들. off = 입은 옷 두께 */
export function drawChain(L, k, off) {
  const fat = k === 'thick', n = fat ? 17 : 23, r = fat ? 0.022 : 0.012, q = new THREE.Quaternion(), P = (i) => { const a = mix(-1.5, 1.5, i / n); return skinAt(a, 0.79 - 0.165 * Math.cos(a * 0.95) ** 0.8, off + r * 0.8); };
  for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1), m = a.clone().lerp(b, 0.5), d = b.clone().sub(a), l = d.length(); q.setFromUnitVectors(vec(1, 0, 0), d.normalize()); L.ico(1, 0, i % 2 ? '#e6b840' : '#c8942a', { at: [m.x, m.y, m.z], q, s: [l * 0.62, r * (i % 2 ? 1 : 0.8), r * 0.7], tint: 0.06 }); }
}
/** 시계: 팔 축 = y, 문자판 = +z. 팔 굵기 r */
export function drawWatch(L, k, metal, strap, r = 0.058) {
  const M = metal ? '#dcae3c' : '#c3c9d0', S = strap ? M : '#3a2a20', n = 10, c = new THREE.Color(), ring = (y, q) => Array.from({ length: n }, (_, i) => { const a = (i / n) * T; return vec(Math.sin(a) * q, y, Math.cos(a) * q); }), b = [ring(-0.017, r), ring(-0.017, r + 0.009), ring(0.017, r + 0.009), ring(0.017, r)];
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { c.set(S).multiplyScalar(strap && i % 2 ? 0.82 : 1); L.quad(b[j][i], b[j][(i + 1) % n], b[j + 1][(i + 1) % n], b[j + 1][i], c); }
  const z = r + 0.013; if (k === 'digital') { L.box(0.062, 0.054, 0.022, M, { at: [0, 0, z], tint: 0 }); L.box(0.046, 0.036, 0.006, '#10221c', { at: [0, 0, z + 0.011], tint: 0 }); L.box(0.03, 0.012, 0.004, '#8df0b4', { at: [0, 0, z + 0.014], tint: 0 }); }
  else { L.cyl(0.032, 0.036, 0.02, 10, M, { at: [0, 0, z - 0.008], rot: [PI / 2, 0, 0], tint: 0 }); L.cyl(0.025, 0.025, 0.004, 10, '#f6f4ec', { at: [0, 0, z + 0.011], rot: [PI / 2, 0, 0], tint: 0 }); L.box(0.005, 0.02, 0.003, '#16181d', { at: [0, 0.008, z + 0.0155], tint: 0 }); L.box(0.014, 0.005, 0.003, '#16181d', { at: [0.006, 0, z + 0.0155], tint: 0 }); }
}
/** 찜질방 양머리 수건 */
export function drawSheep(L) {
  const W = '#fbf8f0', D = '#e6e0d2', n = 14, c = new THREE.Color(), sup = (a, y, k) => { const p = (v) => Math.sign(v) * Math.abs(v) ** 0.74; return vec(p(Math.sin(a)) * 0.31 * k, y + Math.cos(a) * 0.025, p(Math.cos(a)) * (Math.cos(a) > 0 ? 0.315 : 0.4) * k); };
  const rows = [[0.15, 1.02], [0.165, 1.17], [0.235, 1.2], [0.25, 1.1], [0.262, 1.16], [0.33, 1.14], [0.345, 1.02], [0.43, 0.74], [0.46, 0.3]], R = rows.map(([y, k]) => Array.from({ length: n }, (_, i) => sup((i / n) * T, y, k)));
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) { const k = (i + 1) % n; c.set(j === 2 || j === 5 ? D : W).multiplyScalar(0.96 + ((i * 5 + j * 3) % 4) * 0.02); L.quad(R[j][i], R[j][k], R[j + 1][k], R[j + 1][i], c); } for (let i = 0; i < n; i++) L.tri(R[8][i], R[8][(i + 1) % n], vec(0, 0.465, -0.03), c.set(W));
  both((s) => { [[0.135, 0.1, W], [0.1, 0.128, D], [0.075, 0.15, W], [0.042, 0.17, D]].forEach(([r, h, k]) => L.cyl(r * 0.92, r, h, 10, k, { at: [s * 0.35, 0.235, -0.02], rot: [0, 0, -s * (PI / 2 - 0.28)], tint: 0.03 })); });
}
