// 무늬 그림을 로우폴리로: 결·얼룩·점으로 그린 무늬(잔디·돌·대리석·카펫…)를 삼각형 조각마다 단색인 그림으로 바꾼다(Village 처럼 면마다 한 색).
// 널빤지·벽돌·타일처럼 줄이 있는 것은 planks·bricks·slabs 로 처음부터 반듯한 단색 조각으로 그린다. 모두 반복해도 이음새가 없다.
import * as THREE from 'three';
const rnd = (seed) => { let s = (seed * 9301 + 49297) | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const HX = new THREE.Color();
const hex = (c0) => { const c = c0[0] === '#' ? c0 : '#' + HX.set(c0).getHexString(); const n = parseInt(c.slice(1).replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = (c, k = 1) => `rgb(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0})`;

// 삼각형 격자(꼭짓점을 흔듦, 가장자리는 반대쪽과 같게 흔들어 이어짐)
function mesh(x, w, h, nx, ny, seed, color) {
  const r = rnd(seed), J = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) J.push([(r() - 0.5) * 0.72, (r() - 0.5) * 0.72]);
  const at = (i, j) => { const [a, b] = J[((j + ny) % ny) * nx + ((i + nx) % nx)]; return [(i + a) * (w / nx), (j + b) * (h / ny)]; };
  x.lineJoin = 'round'; x.lineWidth = 0.8;
  for (let j = -1; j <= ny; j++) for (let i = -1; i <= nx; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), f = (i + j) & 1;
    for (const [p, q, s] of f ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]) {
      const k = ((((i + nx) % nx) + ((j + ny) % ny) * nx) * 2 + (s === c && p === a ? 1 : p === b ? 1 : 0));
      x.fillStyle = x.strokeStyle = color((p[0] + q[0] + s[0]) / 3, (p[1] + q[1] + s[1]) / 3, k);
      x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.lineTo(s[0], s[1]); x.closePath(); x.fill(); x.stroke();
    }
  }
}
// 이미 그린 그림을 삼각형 조각으로(조각 색 = 그 둘레의 평균)
export function facet(x, w, h, n = 7, amp = 0.05) {
  const S = 24, s = document.createElement('canvas'); s.width = s.height = S; const q = s.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(x.canvas, 0, 0, x.canvas.width, x.canvas.height, 0, 0, S, S);
  const d = q.getImageData(0, 0, S, S).data, r = rnd(n * 7 + w), K = Array.from({ length: 4096 }, () => 1 - amp + r() * amp * 2), a0 = []; for (let i = 3; i < d.length; i += 4) a0.push(d[i]); if (Math.min(...a0) < 250) return; // 비치는 그림은 그대로
  const ny = Math.max(3, Math.round((n * h) / w)); x.save(); x.setLineDash([]); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  mesh(x, w, h, n, ny, n + 3, (px, py, k) => { const i = (((py / h + 1) * S | 0) % S * S + ((px / w + 1) * S | 0) % S) * 4; return css([d[i], d[i + 1], d[i + 2]], K[k & 4095]); });
  x.restore();
}
// 단색 삼각형 조각(잔디·자갈·대리석·양탄자): 색 여러 개를 섞음
export function shards(x, w, h, colors, n = 8, seed = 3, amp = 0.03) { const C = colors.map(hex), r = rnd(seed + 5), K = Array.from({ length: 4096 }, () => [C[(r() * C.length) | 0], 1 - amp + r() * amp * 2]); mesh(x, w, h, n, Math.max(2, Math.round((n * h) / w)), seed, (_, __, k) => css(...K[k & 4095])); }
// 네모 조각 하나: 대각선으로 나눈 두 면의 밝기가 다르다
function chip(x, a, b, w, h, c, k, r, cut = 0) {
  const q = cut * Math.min(w, h), P = [[a + q * r(), b + q * r()], [a + w - q * r(), b + q * r()], [a + w - q * r(), b + h - q * r()], [a + q * r(), b + h - q * r()]], flip = r() > 0.5, t = 0.02 + r() * 0.045;
  const fill = (v, s) => { x.fillStyle = s; x.beginPath(); v.forEach(([m, n], i) => (i ? x.lineTo(m, n) : x.moveTo(m, n))); x.closePath(); x.fill(); };
  fill(P, css(c, k)); fill(flip ? [P[0], P[1], P[2]] : [P[1], P[2], P[3]], css(c, k * (1 + (r() > 0.5 ? t : -t))));
}
// 널빤지: n 줄(세로, across 면 가로), 줄마다 길이를 나눔. gap = 줄 사이 틈(px)
export function planks(x, w, h, base, n = 6, { cuts = 2, gap = 0.012, seed = 5, amp = 0.09, across = false, dark = 0.72 } = {}) {
  const c = hex(base), r = rnd(seed), L = across ? w : h, W = across ? h : w, bw = W / n, g = Math.max(1, W * gap * 0.5);
  x.fillStyle = css(c, dark); x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const off = r() * L / cuts, len = L / cuts; for (let j = -1; j <= cuts; j++) { const k = 1 - amp + (((i * 7 + ((j + cuts) % cuts) * 13) * 37) % 100) / 100 * amp * 2, rr = rnd(seed + i * 31 + ((j + cuts) % cuts) * 7), y = off + j * len; if (y > L || y + len < 0) continue; if (across) chip(x, y + g * 0.5, i * bw + g * 0.5, len - g, bw - g, c, k, rr); else chip(x, i * bw + g * 0.5, y + g * 0.5, bw - g, len - g, c, k, rr); } }
}
// 벽돌: 줄 rows, 한 줄 cols 장, 반 칸씩 어긋남. joint = 줄눈 색(벽돌보다 조금만 밝거나 어둡게)
export function bricks(x, w, h, base, { rows = 8, cols = 4, joint = null, gap = 0.05, seed = 7, amp = 0.1, odd = [] } = {}) {
  const C = [base, base, base, ...odd].map(hex), r = rnd(seed), bh = h / rows, bw = w / cols, g = Math.max(1.2, bh * gap * 2); x.fillStyle = joint || css(C[0], 0.78); x.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) { const K = Array.from({ length: cols }, () => [C[(r() * C.length) | 0], 1 - amp + r() * amp * 2, r() * 1e4]); for (let i = -1; i <= cols; i++) { const [c, k, s] = K[(i + cols) % cols]; chip(x, i * bw + (j & 1 ? bw / 2 : 0) + g / 2, j * bh + g / 2, bw - g, bh - g, c, k, rnd(s), 0.1); } }
}
// 판석·타일: nx × ny 장, jitter 면 크기가 제각각(줄마다 폭이 다름), 색은 colors 에서
export function slabs(x, w, h, colors, { nx = 4, ny = 4, joint = null, gap = 0.03, seed = 9, amp = 0.05, jitter = 0, check = false } = {}) {
  const C = colors.map(hex), r = rnd(seed), bh = h / ny, g = Math.max(1, (w / nx) * gap); x.fillStyle = joint || css(C[0], 0.8); x.fillRect(0, 0, w, h);
  for (let j = 0; j < ny; j++) {
    const ws = Array.from({ length: nx }, () => 1 + (r() - 0.5) * jitter), sum = ws.reduce((a, b) => a + b), off = jitter ? r() * w : 0; let p = off - w;
    const K = ws.map((_, i) => [check ? C[(i + j) % C.length] : C[(r() * C.length) | 0], 1 - amp + r() * amp * 2, r() * 1e4]);
    for (let t = 0; t < nx * 2 + 1 && p < w; t++) { const i = t % nx, bw = (ws[i] / sum) * w; if (p + bw > 0) chip(x, p + g / 2, j * bh + g / 2, bw - g, bh - g, K[i][0], K[i][1], rnd(K[i][2]), jitter ? 0.08 : 0); p += bw; }
  }
}
// 대리석·화강암: 같은 색이 면마다 살짝 다른 큰 조각. tiles 면 그 칸 수만큼 줄눈
export function marble(x, w, h, base, { n = 6, tiles = 0, seed = 3, amp = 0.03, tint = null } = {}) {
  shards(x, w, h, tint ? [base, base, base, tint] : [base], n, seed, amp);
  if (tiles) { x.fillStyle = 'rgba(60,45,30,.22)'; const s = w / tiles, t = Math.max(2, w / 200); for (let i = 0; i < tiles; i++) { x.fillRect(i * s, 0, t, h); x.fillRect(0, i * s, w, t); } }
}
// 마름모 상감(타일 모서리마다): 칸 수 n, 크기 k(칸 비율), 테 색 rim
export function diamonds(x, w, h, n, k, color, rim = null) {
  const s = w / n, d = s * k, one = (cx, cy, q, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy - q); x.lineTo(cx + q, cy); x.lineTo(cx, cy + q); x.lineTo(cx - q, cy); x.fill(); };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { if (rim) one(i * s, j * s, d * 1.25, rim); one(i * s, j * s, d, color); }
}
// 그리는 함수로 묶기: paint(planks, '#a87444', 6) → (x, w, h) => … (이미 각진 그림이라 다시 조각내지 않는다)
export const paint = (f, ...a) => Object.assign((x, w, h) => f(x, w, h, ...a), { cut: true, pat: true }); // pat = 무늬일 뿐: 그리지 않고 평균색 하나로(gfx.js toneTex)
export const tone = (f) => Object.assign(f, { cut: true, pat: true });
export const cut = (f) => Object.assign(f, { cut: true });
