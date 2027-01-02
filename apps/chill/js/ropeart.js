// 한 줄 탈출 그림: 장소 다섯(사막·공원·도서관·학교·감옥)의 배경·땅·발판·위험물을 캔버스에 그린다. 그림은 모두 코드로 직접 그린 것.
// 자리·움직임은 js/games/rope.js 가 정하고 여기서는 그리기만. 되풀이되는 무늬(벽돌·책장)는 한 번 그려 둔 조각(tile)을 이어 붙인다.
import { L as tr } from './i18n.js';
import { mover, wave, pressed, haz, shown, SINK } from './games/rope.js';
export const V = { g: null, W: 0, H: 0, D: 1, cx: 0, cy: 0, U: 40 }; // 지금 그리는 캔버스와 카메라(왼쪽 아래 자리, 한 칸의 픽셀)
let g = null, W = 0, H = 0, U = 40;
export function view(o) { Object.assign(V, o); ({ g, W, H, U } = V); }
export const X = (x) => (x - V.cx) * U, Y = (y) => H - (y - V.cy) * U;
export const rr = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }, circ = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const poly = (a, f) => { g.fillStyle = f; g.beginPath(); for (let i = 0; i < a.length; i += 2) g[i ? 'lineTo' : 'moveTo'](a[i], a[i + 1]); g.closePath(); g.fill(); };
const line = (a, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < a.length; i += 2) g[i ? 'lineTo' : 'moveTo'](a[i], a[i + 1]); g.stroke(); };
const oval = (x, y, a, b, f, r = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
export const hsh = (n) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
export function label(t, x, y, f, c = '#16181d', s = '#fff') { g.font = `800 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * 0.32; g.strokeStyle = s; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }

// ── 무늬 조각: w×h 칸을 한 번 그려 두고 이어 붙임. fn(c) 은 칸 단위(아래가 +) ──
const TC = new Map();
function tile(k, w, h, fn) {
  const key = `${k}${Math.round(U * V.D * 4)}`; let c = TC.get(key); if (c) return c; if (TC.size > 24) TC.clear();
  c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * U * V.D)); c.height = Math.max(1, Math.round(h * U * V.D)); const x = c.getContext('2d'); x.scale(c.width / w, c.height / h); fn(x); c.tw = w; c.th = h; TC.set(key, c); return c;
}
function lay(c, x, y, w, h, ox, oy) { // 화면 칸 x,y,w,h 를 조각으로 채움(ox·oy = 조각이 시작하는 화면 자리)
  const tw = c.tw * U, th = c.th * U; g.save(); g.beginPath(); g.rect(x, y, w + 0.7, h); g.clip();
  for (let j = Math.floor((Math.max(0, y) - oy) / th); oy + j * th < Math.min(H, y + h); j++) for (let i = Math.floor((Math.max(0, x) - ox) / tw); ox + i * tw < Math.min(W, x + w); i++) g.drawImage(c, ox + i * tw, oy + j * th, tw + 0.7, th + 0.7);
  g.restore();
}
const box = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
const BOOK = ['#c0392b', '#2471a3', '#1e8449', '#d68910', '#7d3c98', '#117a65', '#a04000', '#2e4053', '#cb4335', '#5b7f95'];
const shelf = (dim) => (c) => { // 책장 6×4 칸
  box(c, 0, 0, 6, 4, dim ? '#4a3021' : '#5a3a22'); let s = dim ? 5 : 77;
  for (let j = 0; j < 2; j++) { box(c, 0.16, j * 2 + 0.16, 5.68, 1.66, dim ? '#33200f' : '#3a2413'); let x = 0.22; while (x < 5.55) { const w = 0.16 + hsh(s) * 0.2, h = 1.05 + hsh(s + 1) * 0.5, k = hsh(s + 2); s += 3; if (k > 0.9) { x += 0.35; continue; } if (x + w > 5.78) break; const y = j * 2 + 1.82 - h; box(c, x, y, w - 0.025, h, BOOK[Math.floor(k * 11) % 10]); box(c, x, y + 0.16, w - 0.025, 0.07, 'rgba(255,255,255,.4)'); box(c, x, y + h - 0.28, w - 0.025, 0.05, 'rgba(255,255,255,.3)'); x += w; } box(c, 0, j * 2 + 1.82, 6, 0.18, dim ? '#5d3d28' : '#7a5232'); }
  box(c, 0, 0, 0.14, 4, dim ? '#5d3d28' : '#7a5232'); box(c, 5.86, 0, 0.14, 4, dim ? '#5d3d28' : '#7a5232'); if (dim) box(c, 0, 0, 6, 4, 'rgba(48,30,20,.66)');
};
const bricks = (base, a, b, w, h, gap) => (c) => { box(c, 0, 0, w * 4, h * 4, base); for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) { const x = i * w + (j & 1 ? w / 2 : 0), k = ((i + 4) % 4) * 3 + j * 17; c.fillStyle = hsh(k) > 0.5 ? a : b; for (const d of [0, w * 4]) c.fillRect(x + d + gap, j * h + gap, w - gap * 2, h - gap * 2); } };

// ── 장소마다: 하늘(뒤 배경), 땅 무늬·윗면, 발판 색 ──
const grad = (a, b, k = 1) => { const q = g.createLinearGradient(0, 0, 0, H * k); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, W, H); };
const far = (k, step, fn) => { const ox = V.cx * k; for (let i = Math.floor(ox / step) - 1; i * step < ox + W / U + step; i++) fn((i * step - ox) * U, i); }; // k 만큼만 따라 움직이는 먼 것
const hor = (y, k) => H - (y - V.cy * k) * U;
const cloud = (x, y, s) => { for (const [a, b, r] of [[0, 0, 0.7], [0.8, -0.28, 0.85], [1.7, 0, 0.65], [0.85, 0.2, 0.75]]) circ(x + a * s, y + b * s, r * s, 'rgba(255,255,255,.9)'); };
const SKIN = {
  desert: {
    sky(t) {
      grad('#7ec8ea', '#ffe3ad'); circ(W * 0.8, H * 0.2, U * 1.5, 'rgba(255,246,200,.5)'); circ(W * 0.8, H * 0.2, U * 1.05, '#fff3b8');
      far(0.12, 15, (x, i) => { const s = (3.4 + hsh(i) * 2.2) * U, y = hor(2.2, 0.1); poly([x - s, y, x, y - s * 1.05, x + s, y], '#e2b36c'); poly([x, y - s * 1.05, x + s, y, x + s * 0.28, y], '#c99855'); });
      for (const [k, c, y, a] of [[0.25, '#f0c883', 2.6, 0.8], [0.45, '#e6b76c', 1.5, 0.6]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) { const w = x / U + V.cx * k; g.lineTo(x, hor(y + Math.sin(w * 0.33) * a + Math.sin(w * 0.13 + 1) * a, k * 0.5)); } g.lineTo(W, H); g.fill(); }
    },
    tile: () => tile('desert', 6, 4, (c) => { bricks('#c8934f', '#dcab66', '#d4a25c', 1.5, 1, 0.03)(c); for (let i = 0; i < 14; i++) box(c, hsh(i) * 5.8, hsh(i + 40) * 3.8, 0.09, 0.05, 'rgba(120,76,30,.35)'); }),
    top(x, y, w, b) { rr(x, y, w, 0.34 * U, 0, '#f4d28c'); for (let i = 0.4; i < b.w - 0.3; i += 1.15) oval(x + i * U, y + 0.34 * U, U * (0.34 + hsh(b.x + i) * 0.2), U * 0.13, '#f4d28c'); rr(x, y, w, 0.09 * U, 0, '#ffe9b8'); },
    deco(k, x, y, s) { if (k < 0.34) { for (const e of [-1, 1]) for (const a of [0.2, 0.62, 1.05]) { g.save(); g.translate(x + 0.16 * U, y - 2.7 * U); g.scale(e, 1); g.rotate(a); oval(0.62 * U, 0, 0.68 * U, 0.15 * U, a > 0.5 ? '#4f9a4b' : '#65b25c'); g.restore(); } line([x, y, x + 0.05 * U, y - 1.3 * U, x + 0.16 * U, y - 2.7 * U], 0.2 * U, '#9c6b3b'); circ(x + 0.02 * U, y - 2.5 * U, 0.14 * U, '#6b4423'); circ(x + 0.3 * U, y - 2.48 * U, 0.14 * U, '#6b4423'); } else if (k < 0.68) { oval(x, y - 0.42 * U, 0.4 * U, 0.44 * U, '#b5653a'); rr(x - 0.2 * U, y - 1.02 * U, 0.4 * U, 0.26 * U, 4, '#b5653a'); rr(x - 0.27 * U, y - 1.08 * U, 0.54 * U, 0.12 * U, 4, '#8f4a27'); line([x - 0.36 * U, y - 0.45 * U, x - 0.18 * U, y - 0.55 * U, x, y - 0.42 * U, x + 0.18 * U, y - 0.55 * U, x + 0.36 * U, y - 0.45 * U], 0.06 * U, '#f4d28c'); } else { rr(x - 0.5 * U, y - 1.9 * U, U, 1.9 * U, 4, '#d9a862'); rr(x - 0.62 * U, y - 2.1 * U, 1.24 * U, 0.3 * U, 3, '#e8bd78'); rr(x - 0.62 * U, y - 0.24 * U, 1.24 * U, 0.24 * U, 3, '#c8934f'); for (const e of [-0.24, 0, 0.24]) rr(x + e * U - 2, y - 1.72 * U, 4, 1.4 * U, 2, '#c08d4b'); } },
    plat: ['#c8934f', '#edc98a'],
  },
  park: {
    sky(t) {
      grad('#8fd0f5', '#e9f8e4'); far(0.06, 9, (x, i) => cloud(x + hsh(i) * 3 * U, H * (0.12 + hsh(i + 9) * 0.2), U * (0.6 + hsh(i + 3) * 0.3)));
      for (const [k, c, y] of [[0.14, '#bfe3b4', 3.1], [0.26, '#a3d598', 2.1]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 12; x += 12) { const w = x / U + V.cx * k; g.lineTo(x, hor(y + Math.sin(w * 0.28 + y) * 0.9, k * 0.5)); } g.lineTo(W, H); g.fill(); }
      far(0.42, 5.2, (x, i) => { const s = (0.9 + hsh(i) * 0.5) * U, y = hor(1.2 + hsh(i + 2) * 0.5, 0.25), c = hsh(i + 5); rr(x - s * 0.12, y - s * 1.3, s * 0.24, s * 3.6, 2, '#a3805a'); if (c > 0.5) for (const [a, b, r] of [[0, -2.2, 1.05], [-0.75, -1.6, 0.8], [0.75, -1.6, 0.8]]) circ(x + a * s, y + b * s, r * s, c > 0.8 ? '#f3b8c6' : '#7fc075'); else { poly([x - s, y - s, x, y - s * 3.5, x + s, y - s], '#6fb26c'); poly([x - s * 0.8, y - s * 1.9, x, y - s * 3.9, x + s * 0.8, y - s * 1.9], '#7fc07a'); } });
      g.fillStyle = '#93cd85'; g.fillRect(0, hor(0.9, 0.25), W, H);
    },
    water: ['#58b8dd', '#7fd0ec'],
    tile: () => tile('park', 6, 4, (c) => { box(c, 0, 0, 6, 4, '#a9764a'); for (let i = 0; i < 26; i++) { c.fillStyle = hsh(i) > 0.5 ? '#966439' : '#bb8a5d'; c.beginPath(); c.ellipse(0.3 + hsh(i + 60) * 5.4, 0.2 + hsh(i + 90) * 3.6, 0.1 + hsh(i + 20) * 0.13, 0.08 + hsh(i + 7) * 0.05, 0, 0, 7); c.fill(); } }),
    top(x, y, w, b) { rr(x - 0.06 * U, y, w + 0.12 * U, 0.36 * U, 6, '#69b75a'); for (let i = 0.25; i < b.w; i += 0.5) poly([x + (i - 0.25) * U, y + 0.3 * U, x + i * U, y + (0.5 + hsh(b.x + i) * 0.16) * U, x + (i + 0.25) * U, y + 0.3 * U], '#69b75a'); rr(x - 0.06 * U, y, w + 0.12 * U, 0.13 * U, 5, '#8ad478'); },
    deco(k, x, y) { if (k < 0.3) { rr(x - 0.05 * U, y - 2.9 * U, 0.1 * U, 2.9 * U, 2, '#3f4b57'); rr(x - 0.16 * U, y - 0.2 * U, 0.32 * U, 0.2 * U, 3, '#3f4b57'); rr(x - 0.22 * U, y - 3.3 * U, 0.44 * U, 0.46 * U, 5, '#fff2b0'); poly([x - 0.32 * U, y - 3.28 * U, x, y - 3.58 * U, x + 0.32 * U, y - 3.28 * U], '#3f4b57'); } else if (k < 0.6) { for (const e of [-0.6, 0.6]) rr(x + e * U - 0.05 * U, y - 0.95 * U, 0.1 * U, 0.95 * U, 2, '#3f4b57'); for (const e of [0.9, 0.68, 0.4]) rr(x - 0.85 * U, y - e * U, 1.7 * U, 0.15 * U, 3, '#c98d54'); } else for (let i = 0; i < 4; i++) { const a = x + (i - 1.5) * 0.34 * U, h = (0.5 + hsh(k + i) * 0.3) * U, c = ['#ff7f9f', '#ffd43b', '#ffffff', '#b197fc'][(i + Math.floor(k * 30)) % 4]; line([a, y, a, y - h], 2.5, '#4f9a4b'); for (let q = 0; q < 5; q++) circ(a + Math.cos(q * 1.257) * 0.1 * U, y - h + Math.sin(q * 1.257) * 0.1 * U, 0.08 * U, c); circ(a, y - h, 0.065 * U, '#f59f00'); } },
    plat: ['#a9703d', '#d09a62'],
  },
  library: {
    sky(t) {
      const c = tile('libbg', 6, 4, shelf(true)); lay(c, 0, 0, W, H, -V.cx * 0.5 * U % (6 * U) - 6 * U, H - (4 - V.cy * 0.5) * U);
      far(0.5, 18, (x, i) => { const y = hor(6.3, 0.5), w = 2.6 * U, h = 3.6 * U; rr(x + 1.7 * U, y, w, h, [w / 2, w / 2, 0, 0], '#6d4729'); rr(x + 1.85 * U, y + 0.15 * U, w - 0.3 * U, h - 0.3 * U, [w / 2, w / 2, 0, 0], '#ffe2a0'); rr(x + 1.7 * U + w / 2 - 3, y, 6, h, 0, '#6d4729'); rr(x + 1.7 * U, y + h * 0.5, w, 6, 0, '#6d4729'); });
      far(0.62, 9, (x) => { const y = hor(5.9, 0.62); line([x, -5, x, y], 3, '#2b1a0e'); circ(x, y + 0.45 * U, U * 1.25, 'rgba(255,214,120,.14)'); g.fillStyle = '#1f6f54'; g.beginPath(); g.arc(x, y + 0.42 * U, 0.55 * U, Math.PI, 0); g.fill(); oval(x, y + 0.45 * U, 0.36 * U, 0.12 * U, '#fff0b8'); });
    },
    tile: () => tile('lib', 6, 4, shelf(false)),
    top(x, y, w) { rr(x - 0.08 * U, y, w + 0.16 * U, 0.4 * U, 4, '#8f5d33'); rr(x - 0.08 * U, y, w + 0.16 * U, 0.15 * U, 4, '#c98f56'); },
    deco(k, x, y) { if (k < 0.34) { line([x, y, x, y - 1.25 * U], 0.09 * U, '#c9a227'); rr(x - 0.28 * U, y - 0.1 * U, 0.56 * U, 0.1 * U, 3, '#c9a227'); circ(x, y - 1.45 * U, 0.75 * U, 'rgba(255,226,140,.25)'); poly([x - 0.24 * U, y - 1.75 * U, x + 0.24 * U, y - 1.75 * U, x + 0.44 * U, y - 1.2 * U, x - 0.44 * U, y - 1.2 * U], '#2f9e6e'); } else if (k < 0.7) for (let i = 0, yy = y; i < 4; i++) { const h = (0.18 + hsh(k + i) * 0.08) * U, w = (0.95 + hsh(k * 3 + i) * 0.35) * U; rr(x - w / 2, yy - h, w, h, 2, BOOK[Math.floor(hsh(k * 7 + i) * 10)]); rr(x + w / 2 - 0.16 * U, yy - h + 2, 0.13 * U, h - 4, 0, '#fff6df'); yy -= h; } else { line([x - 0.3 * U, y, x, y - 0.5 * U, x + 0.3 * U, y], 0.08 * U, '#7a5232'); circ(x, y - 1.05 * U, 0.52 * U, '#5aa9d6'); oval(x - 0.14 * U, y - 1.15 * U, 0.2 * U, 0.14 * U, '#7cc46b', 0.4); oval(x + 0.2 * U, y - 0.9 * U, 0.16 * U, 0.2 * U, '#7cc46b'); g.strokeStyle = '#c9a227'; g.lineWidth = 0.07 * U; g.beginPath(); g.arc(x, y - 1.05 * U, 0.62 * U, -1.2, 1.9); g.stroke(); } },
    plat: ['#2471a3', '#3d8fc4'],
  },
  school: {
    sky(t) {
      grad('#f6e9cf', '#efdcb8'); g.fillStyle = '#9ec9b3'; const wy = hor(1.7, 0.5); g.fillRect(0, wy, W, H); g.fillStyle = '#7fae97'; g.fillRect(0, wy, W, 0.14 * U);
      far(0.5, 15, (x, i) => { const y = hor(6, 0.5); if (i % 2) { const w = 6.4 * U, h = 3 * U; rr(x, y, w, h, 6, '#a8713f'); rr(x + 0.16 * U, y + 0.16 * U, w - 0.32 * U, h - 0.32 * U, 3, '#2f6b52'); g.globalAlpha = 0.75; label2(['1 + 1 = 2', 'A B C', 'E = mc²', '♪ ♫ ♪'][Math.abs(i >> 1) % 4], x + w * 0.34, y + h * 0.42, 0.62 * U); line([x + w * 0.66, y + h * 0.7, x + w * 0.76, y + h * 0.35, x + w * 0.86, y + h * 0.7, x + w * 0.66, y + h * 0.7], 3, '#fff'); g.globalAlpha = 1; rr(x, y + h, w, 0.16 * U, 2, '#8f5d33'); } else for (const a of [0, 3.2]) { const w = 2.7 * U, h = 2.9 * U, xx = x + a * U; rr(xx, y, w, h, 5, '#fff'); rr(xx + 0.14 * U, y + 0.14 * U, w - 0.28 * U, h - 0.28 * U, 2, '#a9dcf5'); rr(xx + w / 2 - 0.05 * U, y, 0.1 * U, h, 0, '#fff'); rr(xx, y + h * 0.5, w, 0.1 * U, 0, '#fff'); } });
    },
    tile: () => tile('school', 6, 2, bricks('#a84f3a', '#c96a50', '#bf6047', 1.5, 0.5, 0.025)),
    top(x, y, w, b) { rr(x - 0.05 * U, y, w + 0.1 * U, 0.42 * U, 3, '#d79b56'); rr(x - 0.05 * U, y, w + 0.1 * U, 0.14 * U, 3, '#f3c688'); for (let i = 1.5 - (((b.x % 1.5) + 1.5) % 1.5); i < b.w; i += 1.5) rr(x + i * U - 1, y + 0.14 * U, 2, 0.28 * U, 0, '#b97f40'); },
    deco(k, x, y) { if (k < 0.36) { rr(x - 0.62 * U, y - 0.92 * U, 1.24 * U, 0.14 * U, 3, '#c98d54'); for (const e of [-0.5, 0.5]) line([x + e * U, y - 0.8 * U, x + e * U, y], 0.08 * U, '#7b8794'); rr(x - 0.2 * U, y - 1.1 * U, 0.5 * U, 0.16 * U, 2, '#e8590c'); } else if (k < 0.7) for (let i = 0; i < 3; i++) { const a = x + (i - 1) * 0.66 * U; rr(a - 0.32 * U, y - 2.1 * U, 0.63 * U, 2.1 * U, 3, ['#5c8fc7', '#6a9bd1', '#5c8fc7'][i]); for (const q of [1.9, 1.78, 1.66]) rr(a - 0.16 * U, y - q * U, 0.32 * U, 0.05 * U, 1, '#3d6fa6'); circ(a + 0.18 * U, y - 1.05 * U, 0.05 * U, '#ffe066'); } else { line([x, y, x, y - 1.9 * U], 0.1 * U, '#7b8794'); circ(x, y - 2.1 * U, 0.4 * U, '#fff'); g.lineWidth = 0.08 * U; g.strokeStyle = '#495057'; g.beginPath(); g.arc(x, y - 2.1 * U, 0.4 * U, 0, 7); g.stroke(); line([x, y - 2.35 * U, x, y - 2.1 * U, x + 0.18 * U, y - 2.02 * U], 0.06 * U, '#c92a2a'); } },
    plat: ['#a8713f', '#d9a066'],
  },
  prison: {
    sky(t) {
      const c = tile('prbg', 9.6, 4, (c) => { box(c, 0, 0, 9.6, 4, '#39415a'); for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) if (hsh(((i + 4) % 4) * 7 + j * 31) > 0.45) { c.fillStyle = '#414a66'; for (const d of [0, 9.6]) { c.beginPath(); c.roundRect(i * 2.4 + (j & 1 ? 1.2 : 0) + 0.05 + d, j + 0.05, 2.3, 0.9, 0.1); c.fill(); } } }); lay(c, 0, 0, W, H, -V.cx * 0.55 * U % (9.6 * U) - 9.6 * U, H + V.cy * 0.55 * U);
      far(0.55, 11, (x, i) => { const y = hor(5.6, 0.55); x += 4 * U; if (i % 2) { rr(x, y - 1.7 * U, 1.9 * U, 1.7 * U, 8, '#8fc4ee'); for (let k = 1; k < 4; k++) rr(x + k * 0.475 * U - 3, y - 1.7 * U, 6, 1.7 * U, 0, '#262c40'); } else { const f = 0.24 + Math.sin(t * 11 + i) * 0.03; circ(x, y - 0.9 * U, U * 1.5, 'rgba(255,180,60,.13)'); rr(x - 0.09 * U, y - 0.8 * U, 0.18 * U, 0.9 * U, 3, '#7a4f2b'); circ(x, y - 0.95 * U, U * f, '#ff8a1f'); circ(x, y - 0.9 * U, U * f * 0.55, '#ffe066'); } });
    },
    tile: () => tile('prison', 6, 3.6, bricks('#6d7488', '#7a8299', '#737a90', 1.5, 0.9, 0.035)),
    top(x, y, w) { rr(x, y, w, 0.24 * U, 0, '#aeb6cc'); rr(x, y, w, 0.08 * U, 0, '#cdd4e4'); },
    deco(k, x, y) { if (k < 0.4) { oval(x, y, 0.95 * U, 0.34 * U, '#b9974f'); for (let i = 0; i < 9; i++) line([x + (i - 4) * 0.19 * U, y - 0.05 * U, x + (i - 4) * 0.22 * U + (hsh(k + i) - 0.5) * 0.3 * U, y - (0.28 + hsh(k * 9 + i) * 0.2) * U], 2.5, i % 2 ? '#d9b96c' : '#a5853f'); rr(x - 0.95 * U, y, 1.9 * U, 0.4 * U, 0, '#aeb6cc'); } else if (k < 0.72) { rr(x - 0.5 * U, y - 2.9 * U, U, 1.35 * U, 3, '#d8c9a3'); rr(x - 0.38 * U, y - 2.78 * U, 0.76 * U, 0.16 * U, 2, '#8a6d3b'); circ(x, y - 2.2 * U, 0.24 * U, '#8a6d3b'); circ(x, y - 2.22 * U, 0.17 * U, '#d8c9a3'); rr(x - 0.3 * U, y - 1.83 * U, 0.6 * U, 0.09 * U, 2, '#8a6d3b'); } else { for (let i = 0; i < 5; i++) { g.strokeStyle = '#555c74'; g.lineWidth = 0.06 * U; g.beginPath(); g.ellipse(x, y - (2.6 - i * 0.24) * U, 0.08 * U, 0.14 * U, 0, 0, 7); g.stroke(); } g.beginPath(); g.arc(x, y - 1.28 * U, 0.17 * U, 0, 7); g.stroke(); } },
    plat: ['#a0703c', '#c08a4e'],
  },
};
function label2(t, x, y, f) { g.font = `700 ${f}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(t, x, y); }
export const sky = (L, t) => (SKIN[L.th] || SKIN.prison).sky(t);

// ── 물건 하나씩 ──
function plat(L, o, a = 1) { // 얇은 발판
  const x = X(o.x), y = Y(o.y + o.h), w = o.w * U, h = o.h * U, [c, d] = SKIN[L.th].plat;
  if (L.th === 'library') { const b = BOOK[Math.floor(hsh(o.x) * 10)]; rr(x, y, w, h, 5, b); rr(x + 0.14 * U, y + h * 0.24, w - 0.1 * U, h * 0.52, 2, '#fff6df'); for (const q of [0.38, 0.52, 0.66]) rr(x + 0.16 * U, y + h * q, w - 0.18 * U, 1.3, 0, '#d9cba6'); rr(x, y, w, h * 0.24, 4, b); rr(x, y + h * 0.76, w, h * 0.24, 4, b); rr(x, y, 0.2 * U, h, 5, b); return; }
  if (L.th === 'school') { rr(x, y, w, h * 0.5, 4, d); rr(x, y + h * 0.36, w, h * 0.2, 2, c); for (const e of [0.25, o.w - 0.35]) rr(x + e * U, y + h * 0.5, 0.1 * U, 0.75 * U, 2, '#7b8794'); return; }
  rr(x, y, w, h, 6, c); rr(x, y, w, h * 0.4, 6, d); if (L.th === 'desert') for (let i = 0.5; i < o.w - 0.2; i += 0.65) rr(x + i * U, y + h * 0.5, 0.28 * U, h * 0.22, 2, '#b17d3d'); if (L.th === 'park') for (const e of [0.3, o.w - 0.3]) circ(x + e * U, y + h * 0.55, 2.4, '#6d4423');
}
function ferry(L, o, m, t) { // 움직이는 발판
  const x = X(m.x), y = Y(m.y + m.h), w = m.w * U, h = m.h * U;
  if (L.th === 'desert') { const s = (i) => Math.sin(t * 5 + i * 1.1) * 0.05 * U; g.fillStyle = '#c0392b'; g.beginPath(); g.moveTo(x, y + s(0) * 0.3); for (let i = 1; i <= 6; i++) g.lineTo(x + w * i / 6, y + s(i) * 0.3); for (let i = 6; i >= 0; i--) g.lineTo(x + w * i / 6, y + h * 0.75 + s(i)); g.fill(); rr(x + 0.14 * U, y + h * 0.2, w - 0.28 * U, h * 0.16, 2, '#ffd43b'); for (let i = 0.5; i < o.w - 0.3; i += 0.5) { const q = x + i * U; poly([q - 5, y + h * 0.55, q, y + h * 0.4, q + 5, y + h * 0.55, q, y + h * 0.7], '#ffe066'); } for (const e of [0, 1]) for (let i = 0; i < 3; i++) line([x + w * e, y + h * (0.15 + i * 0.25), x + w * e + (e ? 1 : -1) * 0.16 * U, y + h * (0.25 + i * 0.25)], 2.5, '#ffd43b'); return; }
  if (L.th === 'park') { if (o.ay) { for (const e of [0.25, o.w - 0.25]) line([x + e * U, y + 2, x + w / 2, y - 3.1 * U], 2.5, '#8d6e4f'); circ(x + w / 2, y - 3.9 * U, 0.95 * U, '#ff6b6b'); oval(x + w / 2, y - 3.9 * U, 0.42 * U, 0.95 * U, '#ffd43b'); rr(x, y, w, h, 6, '#b7793f'); for (let i = 0.2; i < o.w; i += 0.4) rr(x + i * U, y + h * 0.35, 0.18 * U, h * 0.35, 2, '#d9a066'); return; }
    const by = y + h; poly([x - 0.1 * U, y, x + w + 0.1 * U, y, x + w - 0.3 * U, by + 0.35 * U, x + 0.3 * U, by + 0.35 * U], '#ffd43b'); rr(x - 0.1 * U, y, w + 0.2 * U, 0.14 * U, 3, '#ffe98a'); g.save(); g.globalAlpha = 0.95; line([x + w, y + 0.2 * U, x + w + 0.34 * U, y - 0.5 * U], 0.3 * U, '#ffd43b'); circ(x + w + 0.42 * U, y - 0.75 * U, 0.34 * U, '#ffd43b'); poly([x + w + 0.7 * U, y - 0.86 * U, x + w + 1.12 * U, y - 0.68 * U, x + w + 0.7 * U, y - 0.56 * U], '#ff922b'); circ(x + w + 0.5 * U, y - 0.85 * U, 0.06 * U, '#16181d'); g.restore(); return; }
  if (L.th === 'library') { const c = x + w / 2; g.fillStyle = '#8b2f2f'; g.beginPath(); g.roundRect(x - 0.06 * U, y + h * 0.3, w + 0.12 * U, h * 0.7, 5); g.fill(); for (const e of [-1, 1]) { g.fillStyle = e < 0 ? '#fff8e6' : '#f6ecd2'; g.beginPath(); g.moveTo(c, y + h * 0.75); g.lineTo(c, y + 2); g.quadraticCurveTo(c + e * w * 0.25, y - 2, c + e * w / 2, y); g.lineTo(c + e * w / 2, y + h * 0.66); g.quadraticCurveTo(c + e * w * 0.25, y + h * 0.5, c, y + h * 0.75); g.fill(); } const f = Math.sin(t * 9) * 0.22 * U; for (const e of [-1, 1]) poly([c + e * w / 2, y + h * 0.5, c + e * (w / 2 + 0.75 * U), y + h * 0.3 - f, c + e * (w / 2 + 0.2 * U), y + h], 'rgba(255,255,255,.85)'); return; }
  if (L.th === 'school') { if (o.ay) { let yy = y; for (const [c, k] of [['#e8590c', 0.34], ['#2b8a3e', 0.33], ['#1971c2', 0.33]]) { rr(x + (k === 0.33 ? 4 : 0), yy, w - (k === 0.33 ? 8 : 0), h * k + 1, 3, c); yy += h * k; } for (const e of [0.2, o.w - 0.2]) line([x + e * U, y, x + e * U, y - H], 2, 'rgba(73,80,87,.4)'); return; }
    rr(x, y, w, h * 0.45, 9, '#1c7ed6'); rr(x + 4, y, w - 8, h * 0.15, 4, '#74c0fc'); for (const e of [0.55, o.w - 0.55]) { rr(x + (e - 0.14) * U, y + h * 0.4, 0.28 * U, h * 0.2, 2, '#adb5bd'); circ(x + e * U, y + h * 0.78, 0.17 * U, '#f8f9fa'); circ(x + e * U, y + h * 0.78, 0.07 * U, '#495057'); } return; }
  rr(x, y, w, h, 7, '#e8a317'); rr(x, y, w, h * 0.4, 7, '#ffd043');
}
function spikes(L, s) {
  const x = X(s.x), y = Y(s.y), w = s.w * U, n = Math.max(3, Math.round(s.w / 0.42)), d = w / n;
  if (L.th === 'desert') { for (let i = 0; i < n; i += 1) { const h = (0.5 + hsh(s.x + i) * 0.16) * U, c = x + d * (i + 0.5); rr(c - d * 0.36, y - h, d * 0.72, h + 3, d * 0.36, i % 2 ? '#3f8f4f' : '#4ca35c'); rr(c - 1, y - h + 4, 2, h - 6, 1, '#2f7340'); for (const q of [0.25, 0.55, 0.8]) for (const e of [-1, 1]) line([c + e * d * 0.3, y - h * q, c + e * d * 0.52, y - h * q - 3], 1.6, '#fff8dc'); if (i % 3 === 1) circ(c, y - h, d * 0.17, '#ff6b9d'); } return; }
  if (L.th === 'park') { for (let i = 0; i <= n; i++) circ(x + d * i * 0.96 + d * 0.1, y - 0.2 * U, d * 0.56, i % 2 ? '#2f7d3b' : '#388e46'); for (let i = 0; i < n; i++) poly([x + d * (i + 0.2), y - 0.3 * U, x + d * (i + 0.5), y - 0.66 * U, x + d * (i + 0.8), y - 0.3 * U], '#dcefc9'); for (let i = 0; i < n; i += 2) { circ(x + d * (i + 0.9), y - 0.24 * U, d * 0.24, '#e03131'); circ(x + d * (i + 0.9), y - 0.25 * U, d * 0.1, '#ffa8a8'); } return; }
  if (L.th === 'library') { for (let i = 0; i < n; i++) { const a = x + d * i + 1, c = ['#f59f00', '#e03131', '#1c7ed6', '#2f9e44'][i % 4]; rr(a, y - 0.32 * U, d - 2, 0.32 * U + 2, 0, c); rr(a + (d - 2) * 0.33, y - 0.32 * U, (d - 2) * 0.33, 0.32 * U, 0, 'rgba(255,255,255,.3)'); poly([a, y - 0.32 * U, a + (d - 2) / 2, y - 0.66 * U, a + d - 2, y - 0.32 * U], '#f2d3a2'); poly([a + (d - 2) * 0.34, y - 0.55 * U, a + (d - 2) / 2, y - 0.68 * U, a + (d - 2) * 0.66, y - 0.55 * U], '#343a40'); } return; }
  if (L.th === 'school') { for (let i = 0; i < n; i++) { const c = x + d * (i + 0.5); oval(c, y - 0.07 * U, d * 0.44, 0.1 * U, ['#e03131', '#1c7ed6', '#f59f00'][i % 3]); oval(c, y - 0.16 * U, d * 0.26, 0.08 * U, ['#ff8787', '#74c0fc', '#ffd43b'][i % 3]); poly([c - d * 0.1, y - 0.2 * U, c, y - 0.64 * U, c + d * 0.1, y - 0.2 * U], '#adb5bd'); } return; }
  for (let i = 0; i < n; i++) { poly([x + d * i, y, x + d * (i + 0.5), y - 0.58 * U, x + d * (i + 1), y], '#e9ecef'); poly([x + d * (i + 0.5), y - 0.58 * U, x + d * (i + 1), y, x + d * (i + 0.55), y], '#adb5bd'); }
}
function danger(L, s, t) {
  const c = haz(s, t), r = (s.r || 1) * U;
  if (s.m === 'swing') { // 추: 사슬(공원은 밧줄 + 타이어, 도서관·학교에는 안 나옴)
    const x0 = X(s.x), y0 = Y(s.y), x = X(c.x), y = Y(c.y), pk = L.th === 'park'; rr(x0 - 1.1 * U, y0 - 0.16 * U, 2.2 * U, 0.3 * U, 4, pk ? '#8d6138' : '#4a5068'); for (const e of pk ? [-1, 1] : []) line([x0 + e * U, y0, x0 + e * 1.3 * U, Y(s.y - 5.5)], 0.16 * U, '#8d6138');
    line([x0, y0, x, y], pk ? 0.1 * U : 0.16 * U, pk ? '#d9ab6b' : '#555c74'); if (!pk) { g.setLineDash([0.12 * U, 0.16 * U]); line([x0, y0, x, y], 0.07 * U, '#aab2c8'); g.setLineDash([]); }
    if (pk) { circ(x, y, r, '#2b2f36'); circ(x, y, r * 0.8, '#3d434c'); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + c.a; line([x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86, x + Math.cos(a) * r, y + Math.sin(a) * r], 3, '#14171b'); } circ(x, y, r * 0.42, '#8ec9e6'); } else { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - c.a; poly([x + Math.cos(a - 0.17) * r * 0.9, y + Math.sin(a - 0.17) * r * 0.9, x + Math.cos(a) * r * 1.28, y + Math.sin(a) * r * 1.28, x + Math.cos(a + 0.17) * r * 0.9, y + Math.sin(a + 0.17) * r * 0.9], '#aab2c8'); } circ(x, y, r, '#343a4c'); circ(x - r * 0.3, y - r * 0.3, r * 0.26, '#6a7289'); }
    return;
  }
  if (s.m === 'roll') { for (const q of c.all) { const x = X(q.x), y = Y(q.y), a = (q.x - s.x) / s.r, k = Math.max(0, q.on), R = r * k; g.globalAlpha = 0.35 + 0.65 * k; oval(x, Y(s.y - s.r) + 2, R * 0.8, 3, 'rgba(0,0,0,.2)'); g.save(); g.translate(x, y); g.rotate(a);
      if (L.th === 'desert') { circ(0, 0, R * 0.9, '#a87842'); g.lineCap = 'round'; for (let i = 0; i < 11; i++) { const b = i * 2.4; g.strokeStyle = i % 3 ? '#6f4a22' : '#d6a763'; g.lineWidth = R * 0.11; g.beginPath(); g.ellipse(Math.cos(b) * R * 0.14, Math.sin(b) * R * 0.14, R * (0.55 + (i % 4) * 0.13), R * (0.3 + (i % 3) * 0.17), b, 0, 4.6); g.stroke(); } } else { circ(0, 0, R, '#16181d'); circ(0, 0, R * 0.95, '#fff'); const pent = (px, py, z, o) => { const p = []; for (let i = 0; i < 5; i++) p.push(px + Math.cos(o + i * 1.257) * z, py + Math.sin(o + i * 1.257) * z); poly(p, '#16181d'); }; g.save(); g.beginPath(); g.arc(0, 0, R * 0.95, 0, 7); g.clip(); pent(0, 0, R * 0.34, 0); for (let i = 0; i < 5; i++) { const b = i * 1.257; line([Math.cos(b) * R * 0.34, Math.sin(b) * R * 0.34, Math.cos(b) * R * 0.68, Math.sin(b) * R * 0.68], R * 0.06, '#16181d'); pent(Math.cos(b) * R * 0.95, Math.sin(b) * R * 0.95, R * 0.32, b + Math.PI); } g.restore(); }
      g.restore(); g.globalAlpha = 1; } return; }
  if (s.m === 'drop') { const sh = c.sh ? Math.sin(t * 70) * 0.05 * U : 0, x = X(s.x - s.w / 2) + sh, y = Y(c.y + s.h), w = s.w * U, h = s.h * U, gy = Y(s.y); oval(X(s.x), gy, w * 0.5, 0.1 * U, `rgba(0,0,0,${0.12 + 0.2 * (1 - (c.y - s.y) / s.up)})`);
    if (L.th !== 'desert' && L.th !== 'library') line([x + w / 2, Y(s.y + s.up + s.h + 1.4), x + w / 2, y], 0.1 * U, L.th === 'prison' ? '#8f97ad' : '#868e96');
    if (L.th === 'library') { const b = '#8b2f2f'; rr(x, y, w, h, 7, b); rr(x + 0.16 * U, y + h * 0.13, w - 0.08 * U, h * 0.74, 2, '#fff6df'); for (const q of [0.28, 0.42, 0.56, 0.7]) rr(x + 0.2 * U, y + h * q, w - 0.2 * U, 1.5, 0, '#d9cba6'); rr(x, y, w, h * 0.16, 6, '#a63c3c'); rr(x, y + h * 0.84, w, h * 0.16, 6, b); rr(x, y, 0.26 * U, h, 6, b); rr(x + 0.07 * U, y + h * 0.3, 0.1 * U, h * 0.4, 2, '#ffd43b'); return; }
    if (L.th === 'school') { rr(x, y, w, h * 0.62, 6, '#2b6cb0'); rr(x + 4, y + 4, w - 8, h * 0.14, 3, '#5b9bd8'); for (let i = 0; i < 6; i++) rr(x + w * i / 6 + 1, y + h * 0.56, w / 6 - 2, h * 0.44, 3, i % 2 ? '#f1f3f5' : '#ced4da'); if (c.y - s.y < 0.15) for (const e of [-1, 1]) circ(x + w / 2 + e * w * 0.66, gy - 6, 0.2 * U, 'rgba(255,255,255,.7)'); return; }
    rr(x, y, w, h, L.th === 'desert' ? 5 : 3, L.th === 'desert' ? '#a97436' : '#8089a6'); rr(x + 4, y + 4, w - 8, h * 0.2, 3, L.th === 'desert' ? '#e0b273' : '#b4bdd6');
    if (L.th === 'desert') { for (const e of [0.3, 0.7]) { rr(x + w * e - 0.15 * U, y + h * 0.36, 0.3 * U, 0.17 * U, 2, '#5d3a17'); rr(x + w * e - 0.05 * U, y + h * 0.39, 0.1 * U, 0.1 * U, 1, '#ffd43b'); } rr(x + w * 0.28, y + h * 0.7, w * 0.44, h * 0.17, 2, '#5d3a17'); for (let i = 0; i < 4; i++) rr(x + w * (0.3 + i * 0.105), y + h * 0.7, w * 0.07, h * 0.09, 1, '#f4d28c'); } else for (let i = 0; i < 5; i++) poly([x + w * i / 5, y + h - 1, x + w * (i + 0.5) / 5, y + h + 0.24 * U, x + w * (i + 1) / 5, y + h - 1], '#cdd4e4');
    return; }
  // 오르내리는 것: 감옥 톱니, 공원 벌, 도서관 유령, 학교 농구공
  const x = X(c.x), y = Y(c.y);
  if (L.th === 'park') { g.setLineDash([4, 8]); line([x, Y(s.y), x, Y(s.y + s.ay)], 2, 'rgba(255,255,255,.7)'); g.setLineDash([]); const f = Math.sin(t * 60) * 0.3; for (const e of [-1, 1]) oval(x + e * r * 0.34, y - r * 0.85, r * 0.3, r * 0.55, 'rgba(255,255,255,.85)', e * (0.5 + f)); poly([x + r * 0.85, y - r * 0.15, x + r * 1.25, y + r * 0.05, x + r * 0.85, y + r * 0.25], '#16181d'); g.save(); g.beginPath(); g.ellipse(x, y, r, r * 0.78, 0, 0, 7); g.clip(); g.fillStyle = '#ffd43b'; g.fillRect(x - r, y - r, r * 2, r * 2); for (const q of [-0.05, 0.45]) { g.fillStyle = '#16181d'; g.fillRect(x + r * q, y - r, r * 0.25, r * 2); } g.restore(); for (const e of [-0.62, -0.28]) { circ(x + e * r, y - r * 0.08, r * 0.13, '#16181d'); } line([x - r * 0.8, y - r * 0.38, x - r * 0.52, y - r * 0.24], 3, '#16181d'); line([x - r * 0.14, y - r * 0.38, x - r * 0.38, y - r * 0.24], 3, '#16181d'); line([x - r * 0.58, y + r * 0.28, x - r * 0.45, y + r * 0.2, x - r * 0.32, y + r * 0.28], 2.5, '#16181d'); return; }
  if (L.th === 'library') { g.globalAlpha = 0.93; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - r * 0.1, r * 0.92, Math.PI, 0); for (let i = 0; i <= 6; i++) g.lineTo(x + r * 0.92 - i * r * 1.84 / 6, y + r * (0.78 + (i % 2 ? 0.22 : 0) + Math.sin(t * 6 + i) * 0.05)); g.fill(); g.globalAlpha = 1; for (const e of [-0.34, 0.26]) { oval(x + e * r, y - r * 0.18, r * 0.13, r * 0.2, '#2b2f36'); circ(x + e * r - r * 0.03, y - r * 0.26, r * 0.05, '#fff'); } oval(x - r * 0.04, y + r * 0.25, r * 0.17, r * 0.24, '#2b2f36'); for (const e of [-0.58, 0.5]) oval(x + e * r, y + r * 0.1, r * 0.12, r * 0.07, '#ffc9c9'); return; }
  if (L.th === 'school') { oval(x, Y(s.y + 0.2), r * 0.8 * (1 - wave(s, t) * 0.5), 4, 'rgba(0,0,0,.25)'); circ(x, y, r, '#7c3a0c'); circ(x, y, r * 0.95, '#f08c3a'); g.save(); g.translate(x, y); g.rotate(t * 2); g.strokeStyle = '#7c3a0c'; g.lineWidth = r * 0.08; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); for (const e of [-1, 1]) { g.beginPath(); g.arc(e * r * 1.25, 0, r * 0.85, e > 0 ? 2.25 : -0.9, e > 0 ? 4.03 : 0.9); g.stroke(); } g.restore(); return; }
  rr(x - 2, Y(s.y + s.ay), 4, s.ay * U, 2, '#262c40'); g.save(); g.translate(x, y); g.rotate(t * 11); g.fillStyle = '#dfe3ea'; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, z = i % 2 ? r * 0.8 : r * 1.06; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * z, Math.sin(a) * z); } g.fill(); circ(0, 0, r * 0.3, '#868e96'); g.restore();
}
function spring(L, j, t, ps) { // 튀어 오르는 것: 공원 버섯, 그 밖은 구름판
  const near = ps.some((p) => Math.abs(p.x - j.x - j.w / 2) < j.w / 2 + 0.3 && p.vy > 9 && p.y - j.y < 1.4), k = near ? 1.3 : 1, x = X(j.x + j.w / 2), y = Y(j.y), w = j.w * U;
  if (L.th === 'park') { rr(x - w * 0.17, y - 0.12 * U * k, w * 0.34, 0.3 * U, 4, '#fff3dc'); g.fillStyle = '#e8403c'; g.beginPath(); g.ellipse(x, y - 0.1 * U * k, w * 0.56, 0.42 * U * k, 0, Math.PI, 0); g.fill(); rr(x - w * 0.56, y - 0.12 * U * k, w * 1.12, 0.11 * U, 4, '#c02f2c'); for (const [a, b, r] of [[-0.3, 0.24, 0.09], [0.02, 0.34, 0.11], [0.32, 0.22, 0.08]]) circ(x + a * w, y - b * U * k, r * U, '#fff'); return; }
  for (let i = 0; i < 4; i++) line([x + (i - 2) * w * 0.2 + w * 0.05, y, x + (i - 1.5) * w * 0.2 + w * 0.05, y - 0.16 * U * k, x + (i - 1) * w * 0.2 + w * 0.05, y], 3, '#868e96'); rr(x - w * 0.54, y - (0.16 * k + 0.16) * U, w * 1.08, 0.17 * U, 5, '#e03131'); rr(x - w * 0.54, y - (0.16 * k + 0.16) * U, w * 1.08, 0.06 * U, 4, '#ff8787');
}
const DECO_GAP = 7.5;
function decos(L) { // 땅 위에 놓는 장식(부딪히지 않음): 위험물·깃발·문과 겹치지 않는 자리에만
  const out = [], busy = [...L.X.map((o) => [o.x - 1, o.x + o.w + 1]), ...L.Z.map((o) => (o.m === 'roll' ? [o.x0 - 1, o.x + 1] : [o.x - 1.8, o.x + 1.8])), ...L.Q.map((o) => [o.x - 0.8, o.x + o.w + 0.8]), ...L.J.map((o) => [o.x - 1, o.x + o.w + 1]), ...L.D.map((o) => [o.a - 1.2, o.b + 1.2]), ...L.F.map((o) => [o.x - 1, o.x + 1.8]), ...L.tip.map((o) => [o.x - 3, o.x + 4]), [L.end.x - 1, L.end.x + 4], [-6, 2.6]];
  for (const b of L.B) if (!b.up && !b.pad && b.w > 3.4) for (let x = b.x + 1.3, i = 0; x < b.x + b.w - 1.3; x += DECO_GAP * (0.6 + hsh(b.x + i) * 0.7), i++) if (!busy.some(([a, c]) => x > a && x < c)) out.push({ x, y: b.y + b.h, k: hsh(x * 3.1) });
  return out;
}

export function world(L, t, ps, cp) { // ps = 우리 팀 자리(발판·문 누르기), cp = 내가 지난 깃발
  const S = SKIN[L.th] || SKIN.prison, on = (o, w = o.w || 1) => X(o.x) < W + 70 && X(o.x + w) > -70; L.deco ||= decos(L);
  for (const o of L.deco) if (on({ x: o.x - 1.5 }, 3)) S.deco(o.k, X(o.x), Y(o.y));
  const e = L.end; if (on(e, 5)) { rr(X(e.x + 0.4), Y(e.y + 2.9), 2.2 * U, 2.9 * U, U * 0.3, '#ffe9a8'); rr(X(e.x + 0.62), Y(e.y + 2.65), 1.76 * U, 2.65 * U, U * 0.2, '#fffbe8'); if (!L.hush) label(L.st < 2 ? tr('다음 단계', 'NEXT') : tr('출구', 'EXIT'), X(e.x + 1.5), Y(e.y + 3.4), U * 0.55, '#2f9e44'); }
  L.F.forEach((f, i) => { if (!on(f, 2)) return; rr(X(f.x) - 2, Y(f.y + 2.2), 4, 2.2 * U, 2, '#dfe3ea'); g.fillStyle = cp >= i ? '#40c057' : '#adb5bd'; g.beginPath(); const w = Math.sin(t * 5) * 0.08; g.moveTo(X(f.x), Y(f.y + 2.2)); g.lineTo(X(f.x + 1.1), Y(f.y + 1.85 + w)); g.lineTo(X(f.x), Y(f.y + 1.45)); g.fill(); });
  for (const s of L.Z) if (s.m === 'swing' && on({ x: s.x - 6 }, 12)) danger(L, s, t);
  if (!S.water) { const q = g.createLinearGradient(0, Y(-0.2), 0, Y(-4)); q.addColorStop(0, 'rgba(38,20,10,0)'); q.addColorStop(0.25, 'rgba(38,20,10,.5)'); q.addColorStop(1, 'rgba(38,20,10,.85)'); g.fillStyle = q; g.fillRect(0, Y(-0.2), W, Math.max(0, H - Y(-0.2))); } // 구덩이는 어둡게
  const T = S.tile();
  for (const b of L.B) if (on(b)) {
    const x = X(b.x), y = Y(b.y + b.h), w = b.w * U, h = Math.min(b.h * U, H - y + 4); if (h <= 0) continue;
    if (b.pad) { rr(x, y, w, h, 7, S.plat[0]); rr(x, y, w, h * 0.35, 7, S.plat[1]); continue; }
    lay(T, x, y, w, h, x - (((b.x % T.tw) + T.tw) % T.tw) * U, Y(Math.ceil((b.y + b.h) / T.th) * T.th)); const sink = L.Q.some((q) => Math.abs(q.x - b.x) < 1e-6); if (!b.up && !sink) S.top(x, y, w, b);
  }
  for (const o of L.O) if (on(o)) plat(L, o);
  for (const o of L.V) if (on(o)) { const k = shown(o, t); g.globalAlpha = k === 1 ? 1 : k ? (Math.floor(t * 9) % 2 ? 0.85 : 0.4) : 1; if (k) plat(L, o); else { g.globalAlpha = 0.55; g.setLineDash([6, 7]); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.roundRect(X(o.x), Y(o.y + o.h), o.w * U, o.h * U, 6); g.stroke(); g.setLineDash([]); } g.globalAlpha = 1; }
  for (const o of L.M) { const m = mover(o, t); if (!on({ x: m.x - 1 }, m.w + 2)) continue; if (L.th === 'prison' || o.ay) { g.setLineDash([7, 8]); line([X(o.x + o.w / 2), Y(o.y + o.h / 2), X(o.x + o.ax + o.w / 2), Y(o.y + o.ay + o.h / 2)], 3, 'rgba(255,255,255,.35)'); g.setLineDash([]); } ferry(L, o, m, t); }
  for (const s of L.X) if (on(s)) spikes(L, s);
  for (const j of L.J) if (on(j)) spring(L, j, t, ps);
  for (const d of L.D) if (on(d, 4) || on({ x: d.a, w: 1 })) {
    const op = pressed(d, ps); d.o = (d.o || 0) + ((op ? 1 : 0) - (d.o || 0)) * 0.2; for (const a of [d.a, d.b]) { const dn = ps.some((p) => Math.abs(p.y - d.y) < 0.3 && Math.abs(p.x - a) < 0.75); rr(X(a - 0.75), Y(d.y + (dn ? 0.08 : 0.2)), 1.5 * U, U * 0.2, 4, op ? '#40c057' : '#e03131'); }
    const hh = d.h * (1 - d.o * 0.92) * U, x = X(d.x), y = Y(d.y + d.h), w = d.w * U, c = { desert: ['#8f6230', '#d9a862'], park: ['#2b5d3a', '#3c7a4e'], library: ['#5a3a22', '#c98f56'], school: ['#1c4f82', '#4a90d0'], prison: ['#20242f', '#20242f'] }[L.th];
    if (L.th === 'prison' || L.th === 'park') { g.fillStyle = c[0]; for (let i = 0; i < 3; i++) g.fillRect(x + (0.06 + i * 0.24) * U, y, 0.11 * U, hh); g.fillRect(x, y + hh * 0.45, w, 0.12 * U); } else { rr(x, y, w, hh, 3, c[0]); rr(x + 0.1 * U, y + 3, w - 0.2 * U, Math.max(0, hh - 6), 2, c[1]); if (hh > U) circ(x + w / 2, y + hh * 0.55, 0.09 * U, c[0]); }
  }
  for (const s of L.Z) if (s.m !== 'swing' && on({ x: s.m === 'roll' ? s.x0 : s.x - 1.5, w: s.m === 'roll' ? s.x - s.x0 : 3 })) danger(L, s, t);
  for (const o of L.tip) if (on(o, 6)) label(o.t, X(o.x + 0.6), Y(o.y), Math.max(12, Math.min(20, U * 0.4)), '#fff', '#16181d');
}
// 사람보다 앞에 그리는 것: 모래 늪(몸이 잠김)·공원 물
export function front(L, t) {
  for (const q of L.Q) { const x = X(q.x), y = Y(q.y), w = q.w * U; if (x > W + 20 || x + w < -20) continue; const h = (SINK + 0.35) * U; g.globalAlpha = 0.9; rr(x, y + 0.1 * U, w, h, 0, '#c98e45'); g.globalAlpha = 1; for (let i = 0; i < 3; i++) { const k = ((t * 0.35 + i / 3) % 1); g.globalAlpha = 1 - k; g.strokeStyle = '#9a6628'; g.lineWidth = 3; g.beginPath(); g.ellipse(x + w / 2, y + 0.16 * U + h * 0.16, w * 0.5 * k, h * 0.12 * k, 0, 0, 7); g.stroke(); } g.globalAlpha = 1; for (let i = 0; i < 6; i++) { const k = (t * 0.5 + hsh(i + q.x)) % 1; circ(x + (0.1 + hsh(i * 3 + q.x) * 0.8) * w, y + h * (0.9 - k * 0.7), 2 + k * 3, 'rgba(255,233,184,.5)'); } }
  const w = SKIN[L.th]?.water; if (w) { const y = Y(-2.1); if (y < H) { let a = X(-4); const seg = L.B.filter((b) => !b.pad && !b.up).sort((p, q) => p.x - q.x); for (const b of [...seg, { x: L.len + 40, w: 0 }]) { const e = X(b.x); if (e > a + 1 && e > 0 && a < W) { g.globalAlpha = 0.82; g.fillStyle = w[0]; g.beginPath(); g.moveTo(a, H); for (let x = a; x < e + 8; x += 8) g.lineTo(Math.min(x, e), y + Math.sin(Math.min(x, e) / U * 2.4 + V.cx * 2.4 + t * 2.4) * 0.07 * U); g.lineTo(e, H); g.fill(); g.globalAlpha = 1; g.strokeStyle = w[1]; g.lineWidth = 3; g.beginPath(); for (let x = a; x < e + 8; x += 8) g[x === a ? 'moveTo' : 'lineTo'](Math.min(x, e), y + Math.sin(Math.min(x, e) / U * 2.4 + V.cx * 2.4 + t * 2.4) * 0.07 * U); g.stroke(); } a = Math.max(a, X(b.x + b.w)); } } }
}
