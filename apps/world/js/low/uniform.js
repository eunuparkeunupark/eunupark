// 점원 제복: 앞치마·멜빵·조리모·경찰모를 사람(folk.js) 위에 덧댄다. 단위·방식은 wear.js 와 같다.
import { vec } from './kit.js';
import { flap, patch, shade, skinAt } from './wear.js';

const PI = Math.PI, both = (f) => { f(1); f(-1); };
const dot = (L, a, y, out, r, c) => { const p = skinAt(a, y, out); L.ico(r, 0, c, { at: [p.x, p.y, p.z], s: [1, 1, 0.6], tint: 0.03 }); };
/** 앞치마: 가슴판(bib) + 치마폭 + 허리끈 */
export function apron(f, color, { bib = true, out = 0.056 } = {}) {
  f.extra('body', `apron|${color}|${bib}|${out}`, (L) => {
    const d = shade(color, 0.86); patch(L, -1.15, 1.15, 0.13, 0.44, out + 0.01, color, { cols: 6, rows: 2, base: 0 }); patch(L, 0, PI * 2, 0.425, 0.465, out + 0.016, d, { cols: 16, base: 0 });
    patch(L, -0.5, 0.5, 0.27, 0.36, out + 0.018, d, { cols: 2 }); if (!bib) return;
    patch(L, -0.72, 0.72, 0.46, 0.665, out - 0.006, color, { cols: 4, base: 0 }); both((s) => patch(L, s * 0.62 - 0.09, s * 0.62 + 0.09, 0.66, 0.83, out - 0.008, d, { rows: 2, base: 0 }));
  });
}
/** 멜빵바지 윗부분(바지는 같은 색 청바지로) */
export function overall(f, color) {
  f.extra('body', 'overall|' + color, (L) => {
    const d = shade(color, 0.84); patch(L, 0, PI * 2, 0.3, 0.42, 0.044, color, { cols: 16, base: 0 }); patch(L, -0.68, 0.68, 0.41, 0.64, 0.04, color, { cols: 4, base: 0 }); patch(L, -0.34, 0.34, 0.49, 0.58, 0.052, d, { cols: 2 });
    both((s) => { patch(L, s * 0.56 - 0.1, s * 0.56 + 0.1, 0.6, 0.83, 0.046, d, { rows: 3, base: 0 }); patch(L, PI + s * 0.5 - 0.1, PI + s * 0.5 + 0.1, 0.4, 0.83, 0.036, d, { rows: 3, base: 0 }); dot(L, s * 0.56, 0.615, 0.056, 0.02, '#d8b45a'); });
  });
}
/** 조리모: 띠 + 부푼 윗부분 */
export function toque(f) {
  f.extra('head', 'toque', (L) => { const W = '#fbfaf6'; L.cyl(0.375, 0.36, 0.17, 14, W, { at: [0, 0.34, -0.035], s: [1, 1, 1.12], tint: 0.03 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; L.blob(0.18, 1, 0.06, W, { at: [Math.sin(a) * 0.26, 0.52, -0.035 + Math.cos(a) * 0.3], tint: 0.04 }); } L.blob(0.27, 1, 0.05, W, { at: [0, 0.58, -0.035], tint: 0.04 }); });
}
/** 경찰모: 남색 띠·넓은 윗판·검은 챙·금 배지 */
export function policeCap(f) {
  f.extra('head', 'police', (L) => {
    const N = '#1f3358', D = '#141c2e'; L.cyl(0.37, 0.362, 0.1, 14, D, { at: [0, 0.3, -0.035], s: [1, 1, 1.14], tint: 0.03 }); L.cyl(0.47, 0.37, 0.12, 14, N, { at: [0, 0.405, -0.02], s: [1, 1, 1.12], tint: 0.04 }); L.cyl(0.4, 0.47, 0.05, 14, N, { at: [0, 0.488, -0.02], s: [1, 1, 1.12], tint: 0.04 });
    const rim = (k, y) => [-1, -0.5, 0, 0.5, 1].map((t) => vec(Math.sin(t) * 0.36 * k, y - (k > 1 ? 0.05 - Math.abs(t) * 0.02 : 0), -0.035 + Math.cos(t) * 0.4 * k)), a = rim(1, 0.265), b = rim(1.34, 0.262); // 챙
    for (let i = 0; i < 4; i++) { L.quad(a[i], b[i], b[i + 1], a[i + 1], '#16181d'); const u = [a[i], a[i + 1], b[i + 1], b[i]].map((p) => vec(p.x, p.y - 0.018, p.z)); L.quad(...u, '#0c0d10'); L.quad(b[i], u[3], u[2], b[i + 1], '#22252c'); }
    L.ico(0.052, 0, '#e2b64a', { at: [0, 0.395, 0.43], s: [1, 1.15, 0.5], tint: 0.06 });
  });
}
/** 나비넥타이 + 허리 앞치마 */
export function bistro(f) { apron(f, '#17181c', { bib: false, out: 0.07 }); f.extra('body', 'bow', (L) => both((s) => flap(L, [[0, 0.735, 0.085], [0.24, 0.7, 0.09], [0.24, 0.79, 0.085], [0, 0.755, 0.085]], '#17181c', s, 0.03))); }
/** 가슴 배지 */
export const badge = (f) => f.extra('body', 'badge', (L) => dot(L, 0.6, 0.6, 0.034, 0.034, '#e2b64a'));
/** 꽃집 머리핀(해바라기) */
export const flowerPin = (f) => f.extra('head', 'pin', (L) => { const c = [0.27, 0.27, 0.2]; for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; L.ico(1, 0, '#ffd21f', { at: [c[0] + Math.cos(a) * 0.045, c[1] + Math.sin(a) * 0.05, c[2] - Math.cos(a) * 0.03], rot: [0, 0.6, a], s: [0.036, 0.018, 0.014], tint: 0.08 }); } L.ico(0.03, 0, '#6b3e14', { at: [c[0] + 0.01, c[1], c[2] + 0.014] }); });
