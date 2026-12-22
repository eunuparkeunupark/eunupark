// House — 작은 도구들(DOM, 수학, 토스트)
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

let toastT;
export function toast(msg) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400);
}

// 2D 벡터(배열 [x, y], 단위 cm)
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const len = (a) => Math.hypot(a[0], a[1]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
export const perp = (a) => [-a[1], a[0]]; // "왼쪽" 법선
export const same = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
export const key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`;
export const rnd = (p) => [Math.round(p[0]), Math.round(p[1])];

// 두 직선 p + s·d, q + t·e 의 교점(평행이면 null)
export function lineX(p, d, q, e) {
  const c = cross(d, e); if (Math.abs(c) < 1e-9) return null;
  const t = cross(sub(q, p), e) / c; return add(p, mul(d, t));
}
// 점과 선분 사이 거리 + 선분 위 비율
export function segDist(p, a, b) {
  const ab = sub(b, a), L2 = dot(ab, ab) || 1e-9;
  const t = clamp(dot(sub(p, a), ab) / L2, 0, 1);
  return { d: dist(p, add(a, mul(ab, t))), t };
}
export function inPoly(p, pts) {
  let r = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r;
  }
  return r;
}
export function area(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
export function centroid(pts) {
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const f = a[0] * b[1] - b[0] * a[1]; A += f; cx += (a[0] + b[0]) * f; cy += (a[1] + b[1]) * f; }
  if (Math.abs(A) < 1e-6) { const n = pts.length || 1; return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n]; }
  return [cx / (3 * A), cy / (3 * A)];
}
// 다각형 안쪽 아무 점(오목하면 무게중심이 밖일 수 있어서): 가운데 가로줄을 잘라 가장 넓은 구간의 가운데
export function interiorPoint(pts) {
  const c = centroid(pts); if (inPoly(c, pts)) return c;
  const ys = pts.map((p) => p[1]); const y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const xs = [];
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
  xs.sort((a, b) => a - b); let best = null, bw = -1;
  for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > bw) { bw = xs[i + 1] - xs[i]; best = [(xs[i] + xs[i + 1]) / 2, y]; }
  return best || c;
}
// 단위: 'm'(미터법) 또는 'ft'(피트·인치). 화면 글자에만 쓰고 저장 값은 늘 cm
export const UNITS = { u: localStorage.getItem('ephouse-units') === 'ft' ? 'ft' : 'm' };
export function fmtM(cm) {
  if (UNITS.u === 'ft') { const inch = Math.round(cm / 2.54); const f = Math.floor(inch / 12), i = inch % 12; return f ? `${f}' ${i}"` : `${i}"`; }
  return `${(cm / 100).toFixed(cm % 100 === 0 ? 1 : 2).replace(/(\.\d)0$/, '$1')}m`;
}
export const fmtA = (m2, d = 1) => UNITS.u === 'ft' ? `${Math.round(m2 * 10.7639)} ft²` : `${m2.toFixed(d)} m²`;
