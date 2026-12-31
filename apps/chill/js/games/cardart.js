// 색깔 카드 그림(썸네일과 같은 그림: 흰 테두리 + 색 판 + 비스듬한 흰 타원 + 큰 글자, 모서리에도 작게). 판·손패·날아가는 카드가 모두 같이 쓴다.
const C = { r: '#cc0000', y: '#f2b705', g: '#2f9e44', b: '#1c7ed6' }, K = '#16181d';
const F = 'font-family="Inter,sans-serif" font-weight="800" text-anchor="middle" dominant-baseline="central"';
const tx = (t, x, y, s, f, o = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${f}" ${F} ${o}>${t}</text>`;
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// 기호(가운데 0,0 · 반지름 약 20)
const SYM = {
  S: (c, w) => `<circle r="17" fill="none" stroke="${c}" stroke-width="${w}"/>` + line('M-11.6 11.6L11.6 -11.6', c, w),
  R: (c, w) => line('M-15 9V-3A9 9 0 0 1 -6 -12H13M6 -19L13 -12L6 -5', c, w) + line('M15 -9V3A9 9 0 0 1 6 12H-13M-6 19L-13 12L-6 5', c, w),
};
// 네 색 타원(와일드): 타원을 네 조각으로
const four = (rx, ry, on) => { const q = [[0, -1, 1, 0, 'r'], [1, 0, 0, 1, 'b'], [0, 1, -1, 0, 'g'], [-1, 0, 0, -1, 'y']]; return q.map(([a, b, c, d, k]) => `<path d="M0 0L${a * rx} ${b * ry}A${rx} ${ry} 0 0 1 ${c * rx} ${d * ry}Z" fill="${on ? C[on] : C[k]}"/>`).join(''); };
const mem = new Map();
const svg = (h) => `<svg class="cd" viewBox="0 0 116 172" aria-hidden="true"><rect x=".5" y=".5" width="115" height="171" rx="16.5" fill="#fff" stroke="#d4d4ce"/>${h}</svg>`;
// c = 'r5' 'bS' 'gR' 'yD' 'W' 'W4', on = 와일드로 고른 색
export function cardSVG(c, on = '') {
  const k = c + on; let h = mem.get(k); if (h) return h;
  const wild = c[0] === 'W', col = wild ? K : C[c[0]], v = wild ? c : c.slice(1), t = v === 'D' ? '+2' : v === 'W4' ? '+4' : v;
  const big = (f) => (SYM[v] ? `<g transform="scale(1.32)">${SYM[v](f, 6.4)}</g>` : tx(t, 0, 1, t.length > 1 ? 50 : 66, f) + (t === '6' || t === '9' ? `<path d="M-15 32H15" stroke="${f}" stroke-width="6" stroke-linecap="round"/>` : ''));
  const small = v === 'W' ? `<g transform="scale(.3)">${four(24, 32)}</g>` : SYM[v] ? `<g transform="scale(.5)">${SYM[v]('#fff', 7)}</g>` : tx(t, 0, 0, t.length > 1 ? 20 : 24, '#fff') + (t === '6' || t === '9' ? '<path d="M-6 13H6" stroke="#fff" stroke-width="3" stroke-linecap="round"/>' : '');
  const mid = wild ? `<g transform="rotate(24)"><ellipse rx="43" ry="65" fill="#fff"/>${four(38, 60, on)}</g>${v === 'W4' ? tx('+4', 0, 1, 50, '#fff', `stroke="${K}" stroke-width="7" paint-order="stroke" stroke-linejoin="round"`) : ''}` : `<ellipse rx="40" ry="62" fill="#fff" transform="rotate(24)"/>${big(col)}`;
  h = svg(`<rect x="8" y="8" width="100" height="156" rx="12" fill="${col}"/><g transform="translate(58 86)">${mid}</g><g transform="translate(24 26)">${small}</g><g transform="translate(92 146) rotate(180)">${small}</g>`);
  mem.set(k, h); return h;
}
let back = '';
export const backSVG = () => (back ||= svg(`<rect x="8" y="8" width="100" height="156" rx="12" fill="${K}"/><g transform="translate(58 86)"><g transform="rotate(24)" fill="none"><ellipse rx="40" ry="62" stroke="#fff" stroke-opacity=".9" stroke-width="4"/><ellipse rx="31" ry="52" stroke="#fff" stroke-opacity=".22" stroke-width="2"/></g>${tx('EP', 0, 1, 34, '#fff')}</g>`));
export const HEX = C;
