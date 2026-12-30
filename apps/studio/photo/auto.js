// 자동 보정. 사진을 재고(measure) → 색을 맞추고(balance) → 필름까지 입힌 마지막 결과가 보기 좋은 밝기·대비·색에 오도록 보정값을 푼다(solve).
// 값은 모두 슬라이더에 그대로 들어가므로 뒤에 손으로 고칠 수 있다. 얼굴 찾기만 MediaPipe(기기 안, 0.2MB)이고 못 받아도 돌아간다.
import { findSky } from './maskfind.js';
import { AUTO_KEYS, wbGains, paramFn, curveFn, curveIsId, filmTable, applyPreset, normalize } from './grade.js';

const luma = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722, cl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------------- 자동 느낌 ---------------- */
// s = 마무리(필름·알갱이·색), t = 이 느낌이 바라는 밝기(mid)·흰색(hi)·검정(lo)·대비(sd)·색 세기(ch) 를 기본에서 얼마나 옮길지
export const AUTO = [
  { id: 'a:natural', label: '자연스럽게', d: '필름 없이 밝기와 색만 보기 좋게', s: { vibrance: 6, clarity: 6, sharpen: 25 }, t: {} },
  { id: 'a:warm', label: '따뜻한 필름', d: '피부가 곱고 부드러운 Portra', s: { film: 'portra400', filmAmt: 85, temp: 6, tint: -3, saturation: -8, mixH: [0, 0, 0, -14, 0, -6, 0, 0], mixS: [0, -10, -8, -26, 0, -8, 0, 0], mixL: [0, 10, 0, 0, 0, 0, 0, 0], shL: 10, hiL: -4, hiH: 50, hiS: 6, grainType: 'film', grain: 16, grainSize: 26, halation: 8 }, t: { mid: 0.02, lo: 0.045, hi: -0.01 } },
  { id: 'a:clean', label: '맑은 필름', d: '밝고 투명한 Fuji 400H', s: { film: 'fuji400h', filmAmt: 75, temp: -4, mixH: [0, 0, 0, 14, 0, -60, -40, 0], mixS: [0, -8, -16, -34, -8, -18, 0, 0], mixL: [0, 12, 6, 14, 10, 16, 0, 0], shL: 13, shH: 190, shS: 6, glow: 7, grainType: 'film', grain: 10, grainSize: 22 }, t: { mid: 0.11, lo: 0.06, sd: -0.03 } },
  { id: 'a:gold', label: '여름 필름', d: '햇빛이 노랗게 물든 Gold 200', s: { film: 'gold200', filmAmt: 85, temp: 12, tint: -2, mixH: [0, 0, 0, -18, 0, -10, 0, 0], mixS: [0, -6, 0, -16, -10, -24, 0, 0], shL: 11, shH: 28, shS: 7, hiH: 50, hiS: 13, hiL: -5, grainType: 'film', grain: 24, grainSize: 30, halation: 20 }, t: { lo: 0.05, hi: -0.015 } },
  { id: 'a:cine', label: '영화', d: '청록 그림자와 살구빛 피부', s: { film: 'v250d', filmAmt: 80, tint: -11, saturation: -10, mixH: [0, 0, 0, 16, 0, -16, 0, 0], mixS: [0, 0, -18, -40, 0, -10, 0, 0], shL: 6, shH: 192, shS: 24, midH: 190, midS: 5, hiH: 38, hiS: 14, hiL: -4, grainType: 'film', grain: 14, grainSize: 28, halation: 8, vig: -14 }, t: { mid: -0.045, sd: 0.01, lo: 0.02 } },
  { id: 'a:night', label: '밤거리', d: '불빛이 붉게 번지는 CineStill 800T', s: { film: '800t', filmAmt: 85, temp: -12, tint: -5, shL: 6, shH: 205, shS: 14, grainType: 'film', grain: 22, grainSize: 32, halation: 62, glow: 12 }, t: { mid: -0.04, lo: 0.02 } },
  { id: 'a:retro', label: '빈티지', d: '서랍에서 꺼낸 듯 바랜 사진', s: { film: 'superia400', filmAmt: 75, temp: 6, tint: -2, saturation: -20, shL: 22, shH: 205, shS: 9, hiH: 48, hiS: 20, hiL: -13, vig: -14, grainType: 'rough', grain: 20, grainSize: 24, halation: 14 }, t: { lo: 0.09, hi: -0.05, sd: -0.035 } },
  { id: 'a:mono', label: '흑백 필름', d: '검정이 깊은 Tri-X', s: { film: 'trix400', filmAmt: 100, grainType: 'film', grain: 28, grainSize: 30, vig: -8 }, t: { sd: 0.03 } },
];
export const autoById = (id) => AUTO.find((a) => a.id === id);

/* ---------------- 재기 ---------------- */
// img → 화소 표본(0~1 RGB, 자리, 무게)
export function sample(img, iw, ih) {
  const k = 256 / Math.max(iw, ih), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
  return pixels(x.getImageData(0, 0, w, h).data, w, h);
}
const skyShare = (d, w, h) => { let m = null; try { m = findSky(d, w, h); } catch { /* 작은 사진 */ } if (!m) return 0; let n = 0; for (const v of m) if (v > 0.5) n++; return n / m.length; };
export function pixels(d, w, h, step = 5) {
  const a = [], wt = [], xy = [];
  for (let y = step >> 1; y < h; y += step) for (let x = (step >> 1) + (y / step & 1); x < w; x += step) {
    const i = (y * w + x) * 4; a.push(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); const u = (x + 0.5) / w, v = (y + 0.5) / h;
    xy.push(u, v); wt.push(0.45 + 0.55 * Math.exp(-(((u - 0.5) / 0.34) ** 2 + ((v - 0.52) / 0.36) ** 2) / 1.4)); // 가운데가 조금 더 중요
  }
  // 노이즈: 고른 곳의 이웃 차이
  const dif = []; for (let y = 2; y < h - 2; y += 4) for (let x = 2; x < w - 2; x += 4) { const i = (y * w + x) * 4; const L = (j) => luma(d[j], d[j + 1], d[j + 2]) / 255; dif.push(Math.abs(L(i) - (L(i - 4) + L(i + 4) + L(i - w * 4) + L(i + w * 4)) / 4)); }
  dif.sort((p, q) => p - q);
  return { px: Float32Array.from(a), w: Float32Array.from(wt), xy: Float32Array.from(xy), n: wt.length, noise: dif[Math.floor(dif.length * 0.3)] || 0, sky: skyShare(d, w, h) };
}
const NB = 512;
function stats(L, w, C) { // 무게 준 히스토그램 → 백분위
  const h = new Float32Array(NB); let W = 0, m = 0, q = 0, c = 0, cn = 0; for (let i = 0; i < L.length; i++) { const v = cl(L[i]); h[Math.min(NB - 1, v * NB | 0)] += w[i]; W += w[i]; m += v * w[i]; q += v * v * w[i]; if (C) { c += C[i] * w[i]; cn += w[i]; } }
  m /= W; const ps = [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99], out = []; let a = 0, k = 0; for (let i = 0; i < NB && k < ps.length; i++) { a += h[i]; while (k < ps.length && a >= W * ps[k]) { out.push((i + 0.5) / NB); k++; } } while (out.length < 7) out.push(1);
  let hot = 0; for (let i = Math.floor(NB * 0.985); i < NB; i++) hot += h[i];
  return { p1: out[0], p5: out[1], p25: out[2], p50: out[3], p75: out[4], p95: out[5], p99: out[6], mean: m, sd: Math.sqrt(Math.max(0, q / W - m * m)), hot: hot / W, ch: cn ? c / cn : 0 };
}

/* ---------------- 셰이더 흉내 ---------------- */
// grade.js develop() 가운데 밝기·색에 크게 드는 것만(결·번짐·혼합기·비네팅은 뺌). 셰이더를 고치면 여기도 고친다(tests/unit/photo-auto.test.mjs)
const FN = 33;
export function develop(px, s, out) {
  const n = px.length / 3, [gr, gg, gb] = wbGains(s.temp, s.tint), e = 2 ** s.exposure, HL = s.highlights / 100, SD = s.shadows / 100, wp = 1 - s.whites / 100 * 0.25, bp = -s.blacks / 100 * 0.12, dv = Math.max(0.05, wp - bp), CO = s.contrast / 100, DH = s.dehaze / 100, V = s.vibrance / 100, SA = s.saturation / 100;
  const cu = curveIsId(s.curve) && !s.pcH && !s.pcL && !s.pcD && !s.pcS ? null : (() => { const v = s.curve || {}, f = paramFn(s), m = curveFn(v.m), a = [curveFn(v.r), curveFn(v.g), curveFn(v.b)]; return (x, i) => a[i](m(f(x))); })();
  const T = s.film && filmTable(s.film), F = T ? s.filmAmt / 100 : 0, mono = s.profile === 'mono', b = s.balance / 100 * 0.25, bw = 0.25 + s.blend / 100 * 0.35;
  const con = (x) => { const q = cl(x); return CO > 0 ? mix(x, q * q * (3 - 2 * q) + (x - q), CO * 0.9) : mix(x, 0.5 + (x - 0.5) * 0.6, -CO * 0.8); };
  const o = out || new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i += 3) {
    let r = px[i] * gr * e, g = px[i + 1] * gg * e, B = px[i + 2] * gb * e, L;
    if (DH) { const hz = cl(luma(r, g, B)) * 0.5 * DH, k = Math.max(0.2, 1 - hz); r = (r - hz) / k; g = (g - hz) / k; B = (B - hz) / k; if (DH > 0) { L = luma(r, g, B); const q = 1 + DH * 0.25; r = L + (r - L) * q; g = L + (g - L) * q; B = L + (B - L) * q; } }
    L = cl(luma(r, g, B)); const hm = 1 + HL * 0.6 * ss(0.35, 1, L) * (HL < 0 ? 1 : 0.6), add = SD * 0.45 * (1 - ss(0, 0.6, L)) * (SD > 0 ? 1 - L : Math.max(L, 0.1));
    r = (r * hm + add - bp) / dv; g = (g * hm + add - bp) / dv; B = (B * hm + add - bp) / dv;
    if (CO) { r = con(r); g = con(g); B = con(B); }
    r = cl(r); g = cl(g); B = cl(B); if (cu) { r = cu(r, 0); g = cu(g, 1); B = cu(B, 2); }
    if (mono) r = g = B = luma(r, g, B);
    else if (V || SA) {
      const mx = Math.max(r, g, B), mn = Math.min(r, g, B), d = mx - mn; let h = 0; if (d > 1e-6) h = mx === r ? ((g - B) / d + 6) % 6 : mx === g ? (B - r) / d + 2 : (r - g) / d + 4;
      const sk = cl(1 - Math.min(Math.abs(h * 60 - 25), 360 - Math.abs(h * 60 - 25)) / 30), k = (1 + (V > 0 ? V * (1 - d) * (1 - sk * 0.6) : V)) * (1 + SA); L = luma(r, g, B); r = L + (r - L) * k; g = L + (g - L) * k; B = L + (B - L) * k;
    }
    if (F) { // 필름 색 표(여기서는 세 방향 직선 보간이면 넉넉하다)
      r = cl(r); g = cl(g); B = cl(B); const x = Math.min(31, r * 32 | 0), y = Math.min(31, g * 32 | 0), z = Math.min(31, B * 32 | 0), fx = r * 32 - x, fy = g * 32 - y, fz = B * 32 - z, q = [0, 0, 0];
      for (let c = 0; c < 8; c++) { const cx = c & 1, cy = c >> 1 & 1, cz = c >> 2, w = (cx ? fx : 1 - fx) * (cy ? fy : 1 - fy) * (cz ? fz : 1 - fz); if (!w) continue; const j = ((y + cy) * FN * FN + (z + cz) * FN + x + cx) * 4; q[0] += T[j] * w; q[1] += T[j + 1] * w; q[2] += T[j + 2] * w; }
      r = cl(mix(r, q[0] / 255, F)); g = cl(mix(g, q[1] / 255, F)); B = cl(mix(B, q[2] / 255, F));
    }
    if (s.shL || s.midL || s.hiL || s.glL) { L = cl(luma(r, g, B)); const ws = 1 - ss(0, 0.5 + b + bw * 0.3, L), wh = ss(0.5 + b - bw * 0.3, 1, L), a = (s.shL * ws + s.midL * cl(1 - ws - wh) + s.hiL * wh + s.glL) / 400; r += a; g += a; B += a; }
    o[i] = cl(r); o[i + 1] = cl(g); o[i + 2] = cl(B);
  }
  return o;
}
function result(m, s, faces) {
  const o = develop(m.px, s, m.buf || (m.buf = new Float32Array(m.n * 3))), L = m.L || (m.L = new Float32Array(m.n)), C = m.C || (m.C = new Float32Array(m.n));
  for (let i = 0, j = 0; i < m.n; i++, j += 3) { L[i] = luma(o[j], o[j + 1], o[j + 2]); C[i] = Math.max(o[j], o[j + 1], o[j + 2]) - Math.min(o[j], o[j + 1], o[j + 2]); }
  const r = stats(L, m.w, C); if (faces && m.face) { let a = 0, b = 0; for (const i of m.face) { a += L[i]; b++; } r.face = a / b; } return r;
}

/* ---------------- 화이트 밸런스 ---------------- */
// 카메라가 이미 맞춘 색이라 조금만 틀렸다고 보고, 가장 많은 곳이 무채색이 되는 색온도·색조를 찾는다. 한 가지 색 벽·잔디에 끌려가지 않게 자리(8×8 칸)마다 표의 상한을 둔다
export function balance(m) {
  const P = []; for (let i = 0; i < m.n; i++) { const r = m.px[i * 3], g = m.px[i * 3 + 1], b = m.px[i * 3 + 2], L = luma(r, g, b), mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (L < 0.1 || mx > 0.985 || (mx - mn) / mx > 0.5) continue; P.push([r, g, b, (m.xy[i * 2 + 1] * 8 | 0) * 8 + (m.xy[i * 2] * 8 | 0), 0.4 + L]); }
  if (P.length < m.n * 0.04) return { temp: 0, tint: 0, sure: 0 };
  const cell = new Float32Array(64), cap = P.length / 64 * 0.8; let best = -1, bt = 0, bn = 0, zero = 0;
  for (let t = -64; t <= 64; t += 4) for (let n = -24; n <= 24; n += 4) {
    const [a, b, c] = wbGains(t, n); cell.fill(0);
    for (const p of P) { const r = p[0] * a, g = p[1] * b, B = p[2] * c, L = luma(r, g, B), x = (r - g) / L, y = (B - g) / L, d = (x * x + y * y - x * y) / 0.0045; if (d < 6) cell[p[3]] += Math.exp(-d) * p[4]; }
    let q = 0; for (const v of cell) q += Math.min(v, cap); q *= Math.exp(-((t / 44) ** 2) - (n / 18) ** 2);
    if (!t && !n) zero = q; if (q > best) { best = q; bt = t; bn = n; }
  }
  return { temp: bt, tint: bn, sure: cl(best / (P.length * 0.12)), gain: best / (zero + 1e-6) };
}

/* ---------------- 풀기 ---------------- */
const STEP = { exposure: 0.4, contrast: 16, highlights: 24, shadows: 24, whites: 16, blacks: 16 }, BOX = { exposure: [-1.2, 2.2], contrast: [-30, 45], highlights: [-60, 12], shadows: [-20, 60], whites: [-30, 45], blacks: [-45, 25] };
function goal(m, t) {
  const o = m.st, key = o.mean * 0.5 + o.p50 * 0.5, night = m.night;
  // 어두운 사진은 밝게, 밝은 사진(눈·하얀 배경)은 그대로. 밤은 밤처럼 남긴다
  let mid = key < 0.47 ? mix(key, 0.49, mix(0.8, 0.42, night)) : mix(key, 0.5, 0.1);
  mid += (t.mid || 0) * (key > 0.55 ? 0.4 : 1) * (t.mid > 0 ? 1 - night * 0.7 : 1);
  return { mid, hi: mix(0.955, Math.min(0.955, o.p99 * 1.5 + 0.1), night) + (t.hi || 0), lo: 0.035 + (t.lo || 0), sd: mix(o.sd, 0.235, 0.6) * mix(1, 0.95, night) + (t.sd || 0), hot: o.hot + 0.004,
    face: m.face ? cl(mix(o.face, cl(o.face, 0.36, 0.7), 0.75), 0, 1) + (t.mid || 0) * 0.5 : null };
}
function cost(r, g, s) {
  const q = (a, b, k) => ((a - b) / k) ** 2;
  let c = q(r.mean * 0.5 + r.p50 * 0.5, g.mid, 0.042) + q(r.p99, g.hi, 0.05) * 0.9 + q(r.p1, g.lo, 0.035) * 0.7 + q(r.sd, g.sd, 0.035) * 0.9 + (r.hot > g.hot ? ((r.hot - g.hot) / 0.02) ** 2 : 0);
  if (g.face != null) c += q(r.face, g.face, 0.05) * 1.3;
  return c + (s.exposure / 1.6) ** 2 * 0.25 + (s.contrast / 40) ** 2 * 0.3 + (s.highlights / 40) ** 2 * 0.45 + (s.shadows / 50) ** 2 * 0.35 + (s.whites / 40) ** 2 * 0.2 + (s.blacks / 40) ** 2 * 0.25;
}
/** m = 잰 사진, look = AUTO 의 하나(또는 {s,t}), base = 그대로 둘 다른 보정 → AUTO_KEYS 에 넣을 값(base 의 그 값은 없는 셈 친다), amt = look 을 입히는 세기 */
export function solve(m, look, base, amt = 1) {
  const b = normalize(base || {}), t = look.t || {}, g = goal(m, t); for (const k of AUTO_KEYS) b[k] = 0; Object.assign(b, { dehaze: m.haze, temp: m.wb.temp, tint: m.wb.tint });
  const at = (v) => applyPreset({ ...b, ...v }, look.s || {}, amt), val = (v) => cost(result(m, at(v), true), g, v);
  let v = { exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0 }, c = val(v);
  // 노출부터 크게 훑는다
  for (let e = -0.9; e <= 2; e += 0.3) { const u = { ...v, exposure: e }, k = val(u); if (k < c) { c = k; v = u; } }
  for (let k = 1; k > 0.06; k *= 0.55) for (let r = 0; r < 2; r++) for (const key of Object.keys(STEP)) for (const d of [1, -1]) { const u = { ...v, [key]: cl(v[key] + STEP[key] * k * d, ...BOX[key]) }; if (u[key] === v[key]) continue; const q = val(u); if (q < c - 1e-4) { c = q; v = u; break; } }
  // 색 세기: 바랜 사진은 살리고 튀는 사진은 눌러 준다
  const ch = result(m, at(v)).ch, want = mix(ch, 0.2 + (t.ch || 0), ch < 0.2 ? 0.35 : 0.45), dull = m.st.ch < 0.03; let vib = 0, sat = 0;
  if (!dull) { const k = want / Math.max(0.02, ch); if (k > 1) vib = cl((k - 1) * 90, 0, 32); else sat = cl((k - 1) * 100, -28, 0); }
  const o = { temp: m.wb.temp, tint: m.wb.tint, wb: m.wb.temp || m.wb.tint ? 'auto' : 'shot', dehaze: m.haze, vibrance: vib, saturation: sat, nrC: m.nr, nrL: m.nr * 0.5, ...v };
  for (const k of Object.keys(o)) if (typeof o[k] === 'number') o[k] = k === 'exposure' ? Math.round(o[k] * 100) / 100 : Math.round(o[k]);
  return o;
}

export function measure(m, faces = []) {
  const L = new Float32Array(m.n), C = new Float32Array(m.n); for (let i = 0; i < m.n; i++) { const r = m.px[i * 3], g = m.px[i * 3 + 1], b = m.px[i * 3 + 2]; L[i] = luma(r, g, b); C[i] = Math.max(r, g, b) - Math.min(r, g, b); }
  m.face = null; const f = []; for (let i = 0; i < m.n; i++) if (faces.some((q) => ((m.xy[i * 2] - q.x) / q.w) ** 2 + ((m.xy[i * 2 + 1] - q.y) / q.h) ** 2 < 0.16)) f.push(i);
  if (f.length > 3) m.face = f;
  const st = m.st = stats(L, m.w, C); if (m.face) st.face = m.face.reduce((a, i) => a + L[i], 0) / m.face.length;
  m.night = cl((0.24 - st.p50) / 0.12) * cl((0.42 - st.p75) / 0.18) * cl((0.32 - st.mean) / 0.12); // 대부분이 어둡다
  const w = balance(m), warm = w.temp < 0 ? 0.6 : 0.75; m.raw = w; m.wb = { temp: Math.round(cl(w.temp * warm * w.sure, -26, 22)), tint: Math.round(w.tint * 0.8 * w.sure) };
  m.haze = Math.round(cl((st.p5 - 0.2) / 0.3) * cl((0.2 - st.sd) / 0.1) * 26);
  m.nr = Math.round(cl((m.noise - 0.006) / 0.02) * 30 * cl((0.45 - st.p50) / 0.3));
  return m;
}
// 이 사진에 어울리는 차례
export function rank(m) {
  if (m.st.ch < 0.015) return ['a:mono', ...AUTO.map((a) => a.id).filter((x) => x !== 'a:mono')]; // 흑백 사진
  const s = m.st, sky = m.sky < 0.9 && m.st.p50 > 0.33 ? m.sky : 0, bright = cl((s.p50 - 0.35) / 0.25), sc = { 'a:natural': 0.2, 'a:warm': 0.9 + (m.face ? 0.5 : 0), 'a:clean': 0.4 + bright * 0.62 + (sky > 0.15 ? 0.5 : 0) - m.night, 'a:gold': 0.7 + (sky ? 0 : 0.2), 'a:cine': 0.6 + m.night * 0.5 + (s.sd > 0.25 ? 0.2 : 0), 'a:night': m.night * 1.8, 'a:retro': 0.35, 'a:mono': 0.1 };
  return AUTO.map((a) => a.id).sort((a, b) => sc[b] - sc[a]);
}
