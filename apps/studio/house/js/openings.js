// House — 문·창 모델(문틀·몰딩·경첩·손잡이까지). 원점 = 벽 가운데·바닥, x = 벽 방향, z = 벽 두께 방향(+z 가 벽의 왼쪽), t = 벽 두께(m)
// leaf: 'swing' 여닫이 · 'double' 양여닫이 · 'slide' 미닫이 · 'barn' 벽 밖 레일 · 'fold' 접이 · 'up' 차고 · 'none' 문짝 없음 (2D 기호·Eyes 에서 여는 방식이 여기서 정해진다)
import * as THREE from '../vendor/three.module.min.js';
import { M, shade, BRASS, metal, glass, glow, bx, rb, cy, sp, rod, handle } from './kit.js';

export const OPENINGS = {
  door: { name: 'Panel Door', leaf: 'swing', w: 90, h: 210, c: '#f1eee8' },
  door_flush: { name: 'Flush Door', leaf: 'swing', w: 90, h: 210, c: '#b98a5c' },
  door_six: { name: 'Six Panel Door', leaf: 'swing', w: 90, h: 210, c: '#8a5a3b' },
  door_glass: { name: 'Glass Panel Door', leaf: 'swing', w: 90, h: 210, c: '#f1eee8' },
  door_front: { name: 'Front Door', leaf: 'swing', w: 100, h: 215, c: '#2f3a40' },
  door_double: { name: 'Double Door', leaf: 'double', w: 150, h: 210, c: '#f1eee8' },
  door_french: { name: 'French Doors', leaf: 'double', w: 160, h: 215, c: '#f1eee8' },
  door_slide: { name: 'Sliding Glass Door', leaf: 'slide', w: 180, h: 215, c: '#2e2e30' },
  door_barn: { name: 'Barn Door', leaf: 'barn', w: 95, h: 210, c: '#8a5a3b' },
  door_fold: { name: 'Folding Door', leaf: 'fold', w: 120, h: 210, c: '#f1eee8' },
  door_garage: { name: 'Garage Door', leaf: 'up', w: 260, h: 220, c: '#e9e6df' },
  door_open: { name: 'Opening', leaf: 'none', w: 90, h: 210, c: '#f6f4ef' },
  window: { name: 'Window', w: 120, h: 120, s: 90, c: '#f6f5f2' },
  window_slide: { name: 'Sliding Window', w: 180, h: 130, s: 85, c: '#f6f5f2' },
  window_grid: { name: 'Grid Window', w: 120, h: 140, s: 80, c: '#f6f5f2' },
  window_wide: { name: 'Wide Window', w: 200, h: 140, s: 80, c: '#f6f5f2' },
  window_picture: { name: 'Picture Window', w: 220, h: 160, s: 60, c: '#2e2e30' },
  window_tall: { name: 'Tall Window', w: 100, h: 220, s: 10, c: '#2e2e30' },
  window_small: { name: 'Bathroom Window', w: 60, h: 45, s: 155, c: '#f6f5f2' },
};
for (const [id, o] of Object.entries(OPENINGS)) { o.id = id; o.kind = id.startsWith('window') ? 'window' : 'door'; o.s ??= 0; }

const TRIM = '#f6f4ef', PI = Math.PI;
const trimM = (c = TRIM) => M(c, { r: 0.5 });
const frosted = () => M('#e9f1f2', { r: 0.55, op: 0.72, t: '' });
// 벽 면에 두르는 몰딩(양쪽 면): 판 + 바깥 테두리
function casing(g, m, w, h, t, y0 = 0, bottom = false) {
  const cw = 0.07, d = 0.016;
  for (const s of [-1, 1]) {
    const z = s * (t / 2 + d / 2 - 0.001), z2 = s * (t / 2 + 0.012), y1 = y0 + h, b = bottom ? cw : 0;
    for (const e of [-1, 1]) { const x = e * (w / 2 + cw / 2 - 0.012); rb(g, m, cw, h + cw - 0.012 + b, d, x, y0 + (h + cw - 0.012 - b) / 2, z, 0.004); rb(g, m, 0.018, h + cw - 0.012 + b, 0.026, e * (w / 2 + cw - 0.021), y0 + (h + cw - 0.012 - b) / 2, z2, 0.006); }
    rb(g, m, w - 0.022, cw, d, 0, y1 + cw / 2 - 0.012, z, 0.004); rb(g, m, w + 2 * cw - 0.03, 0.018, 0.026, 0, y1 + cw - 0.021, z2, 0.006);
    if (bottom) rb(g, m, w - 0.022, cw, d, 0, y0 - cw / 2 + 0.012, z, 0.004);
  }
}
// 문짝: 선틀·가로대 + 칸(p 판, g 유리, f 불투명 유리)
function leafGrid(p, m, lw, lh, x, y0, o = {}) {
  const st = Math.min(o.stile ?? 0.105, lw * 0.24), T = 0.04, bot = o.bottom ?? 0.2, top = o.top ?? st, mid = o.mid ?? 0.1, cols = o.cols || 1, rows = o.rows || [0.42, 0.58], cm = o.cm ?? 0.09;
  for (const s of [-1, 1]) rb(p, m, st, lh, T, x + s * (lw - st) / 2, y0 + lh / 2, 0, 0.003);
  const iw = lw - 2 * st, ih = lh - bot - top - mid * (rows.length - 1); rb(p, m, iw, bot, T, x, y0 + bot / 2, 0, 0.003); rb(p, m, iw, top, T, x, y0 + lh - top / 2, 0, 0.003);
  const cw = (iw - cm * (cols - 1)) / cols; let y = y0 + bot;
  rows.forEach((f, j) => {
    const rh = ih * f; if (j) { rb(p, m, iw, mid, T, x, y - mid / 2, 0, 0.003); }
    for (let i = 0; i < cols; i++) {
      const cx = x - iw / 2 + cw / 2 + i * (cw + cm), cyy = y + rh / 2, k = o.kind ? o.kind(i, j) : 'p'; if (i) rb(p, m, cm, rh, T, cx - cw / 2 - cm / 2, cyy, 0, 0.003);
      if (k === 'p') { bx(p, m, cw, rh, 0.012, cx, cyy, 0); rb(p, m, cw - 0.075, rh - 0.075, 0.03, cx, cyy, 0, 0.012); } else bx(p, k === 'g' ? glass() : frosted(), cw, rh, 0.008, cx, cyy, 0).castShadow = false;
      for (const s of [-1, 1]) for (const e of [-1, 1]) { rb(p, m, 0.012, rh, 0.012, cx + e * (cw / 2 - 0.006), cyy, s * 0.014, 0.005); rb(p, m, cw - 0.024, 0.012, 0.012, cx, cyy + e * (rh / 2 - 0.006), s * 0.014, 0.005); }
    }
    y += rh + mid;
  });
}
// 레버 손잡이 + 열쇠 구멍(양쪽)
function lever(p, x, dir, y = 1.0, c = '#b9b4ab', z0 = 0.02) {
  const m = metal(c);
  for (const s of [-1, 1]) { const z = s * z0; cy(p, m, 0.026, 0.026, 0.008, x, y, z + s * 0.004, 28).rotation.x = PI / 2; rod(p, m, [x, y, z], [x, y, z + s * 0.045], 0.009); rod(p, m, [x, y, z + s * 0.045], [x + dir * 0.115, y - 0.004, z + s * 0.045], 0.0095, 0.008, 12); sp(p, m, 0.0098, x, y, z + s * 0.045); cy(p, m, 0.02, 0.02, 0.006, x, y - 0.11, z + s * 0.003, 24).rotation.x = PI / 2; bx(p, M('#15151a', { r: 0.6 }), 0.004, 0.012, 0.002, x, y - 0.11, z + s * 0.0065); }
}
function hinges(p, h, z) { for (const y of [0.2, h * 0.52, h - 0.22]) { cy(p, metal(BRASS), 0.0075, 0.0075, 0.09, 0, y, z, 12); for (const e of [-1, 1]) sp(p, metal(BRASS), 0.008, 0, y + e * 0.048, z); } }
const STYLE = {
  door: (p, m, w, h, x, y) => leafGrid(p, m, w, h, x, y, { rows: [0.4, 0.6] }),
  door_double: (p, m, w, h, x, y) => leafGrid(p, m, w, h, x, y, { rows: [0.4, 0.6], stile: 0.095 }),
  door_six: (p, m, w, h, x, y) => leafGrid(p, m, w, h, x, y, { rows: [0.37, 0.46, 0.17], cols: 2 }),
  door_glass: (p, m, w, h, x, y) => leafGrid(p, m, w, h, x, y, { rows: [0.32, 0.68], kind: (i, j) => (j ? 'f' : 'p') }),
  door_french: (p, m, w, h, x, y) => leafGrid(p, m, w, h, x, y, { rows: [0.2, 0.2, 0.2, 0.2, 0.2], cols: 2, stile: 0.085, mid: 0.026, cm: 0.026, bottom: 0.24, kind: () => 'g' }),
  door_fold: (p, m, w, h, x, y) => leafGrid(p, m, w, h, x, y, { rows: [0.5, 0.5], stile: 0.05, bottom: 0.12, mid: 0.06 }),
  door_flush: (p, m, w, h, x, y) => { rb(p, m, w, h, 0.04, x, y + h / 2, 0, 0.003); for (const e of [-1, 1]) for (const k of [0.2, 0.4, 0.6, 0.8]) bx(p, M('#2a2018', { r: 0.9, t: '' }), w - 0.002, 0.003, 0.0012, x, y + h * k, e * 0.0202); },
  door_front: (p, m, w, h, x, y) => { rb(p, m, w, h, 0.05, x, y + h / 2, 0, 0.004); for (const e of [-1, 1]) { for (let i = 0; i < 7; i++) rb(p, m, 0.012, h * 0.88, 0.012, x - w * 0.3 + i * w * 0.075, y + h / 2, e * 0.026, 0.005); bx(p, M('#a9bcc2', { r: 0.12, t: '', env: 1.6 }), 0.09, h * 0.72, 0.004, x + w * 0.27, y + h * 0.53, e * 0.0255); for (const s of [-1, 1]) bx(p, metal(), 0.008, h * 0.72, 0.01, x + w * 0.27 + s * 0.049, y + h * 0.53, e * 0.027); } },
};
export function buildDoor(g, o, t) {
  const D = OPENINGS[o.type] || OPENINGS.door, w = o.w / 100, h = o.h / 100, fr = trimM(o.type === 'door_front' ? shade(o.c || D.c, -0.03) : TRIM), fw = 0.035, c = o.c || D.c, m = M(c, { r: 0.5 });
  g.leaves = []; // 걷기(Eyes)에서 여는 문짝 [그룹, 'ry'|'x'|'up', 다 열린 값]
  for (const s of [-1, 1]) bx(g, fr, fw, h, t + 0.004, s * (w / 2 - fw / 2), h / 2, 0);
  bx(g, fr, w - 2 * fw, fw, t + 0.004, 0, h - fw / 2, 0); if (D.leaf !== 'up') casing(g, fr, w, h, t);
  if (D.leaf === 'none') return;
  const sw = o.flip ? -1 : 1, hs = o.hinge ? 1 : -1, inner = w - fw * 2, lh = h - fw - 0.012; // 경첩은 기본이 벽 시작 쪽(2D 도면과 같다)
  if (D.leaf === 'swing' || D.leaf === 'double') {
    const pz = sw * (t / 2 - 0.004), th = o.type === 'door_front' ? 0.025 : 0.02;
    for (const s of [-1, 1]) bx(g, fr, 0.014, h - fw, 0.03, s * (inner / 2 - 0.007), (h - fw) / 2, pz - sw * (th * 2 + 0.017)); bx(g, fr, inner - 0.028, 0.014, 0.03, 0, h - fw - 0.007, pz - sw * (th * 2 + 0.017)); // 문이 닿는 턱
    if (D.leaf === 'swing') rb(g, M('#8b7a63', { r: 0.4, t: 'wood' }), inner, 0.012, t * 0.7, 0, 0.006, 0, 0.004); // 문턱
    const L = D.leaf === 'double' ? [[-inner / 4, inner / 2, -1], [inner / 4, inner / 2, 1]] : [[0, inner, hs]];
    for (const [x, lw, hh] of L) {
      const px = x + hh * lw / 2, p = new THREE.Group(), q = new THREE.Group(); p.position.set(px, 0, pz); q.position.z = -sw * th; p.add(q); g.add(p); g.leaves.push([p, 'ry', hh * sw * 1.5]);
      (STYLE[o.type] || STYLE.door)(q, m, lw - 0.006, lh, x - px, 0.008); hinges(p, h, sw * 0.004);
      const hx = x - px - hh * (lw / 2 - 0.06);
      if (o.type === 'door_front') { const k = metal('#d0cdc6'); for (const s of [-1, 1]) { const z = s * 0.075; rod(q, k, [hx, 0.75, z], [hx, 1.35, z], 0.013, 0.013, 14); for (const y of [0.82, 1.28]) rod(q, k, [hx, y, s * 0.02], [hx, y, z], 0.008); rb(q, M('#17181b', { r: 0.25, t: '' }), 0.065, 0.16, 0.022, hx, 1.5, s * 0.034, 0.008); } for (let i = 0; i < 9; i++) sp(q, glow('#dff1ff', '#9fd6ff', 0.8), 0.0035, hx + (i % 3 - 1) * 0.016, 1.53 - Math.floor(i / 3) * 0.02, sw * 0.0455, 1, 1, 0.3); } else lever(q, hx, hh, 1.0, o.type === 'door_six' ? BRASS : '#b9b4ab');
    }
    return;
  }
  if (D.leaf === 'slide') {
    const gl = glass(), ff = M(c, { r: 0.4, m: 0.4 });
    for (const z of [-0.025, 0.025]) bx(g, metal(), inner, 0.008, 0.012, 0, 0.004, z);
    for (const [x, z] of [[-inner / 4, -0.025], [inner / 4, 0.025]]) { const p = new THREE.Group(); g.add(p); if (x > 0) g.leaves.push([p, 'x', -inner / 2 + 0.03]); const lw = inner / 2 + 0.02, y = 0.012 + lh / 2; bx(p, gl, lw - 0.09, lh - 0.1, 0.01, x, y, z).castShadow = false; for (const s of [-1, 1]) { rb(p, ff, 0.048, lh, 0.034, x + s * (lw / 2 - 0.024), y, z, 0.004); rb(p, ff, lw - 0.096, 0.055, 0.034, x, y + s * (lh / 2 - 0.0275), z, 0.004); } for (const s of [-1, 1]) rb(p, metal(), 0.018, 0.2, 0.012, x + (x > 0 ? 1 : -1) * (lw / 2 - 0.024), 1.05, z + s * 0.022, 0.005); }
    return;
  }
  if (D.leaf === 'barn') {
    const z = sw * (t / 2 + 0.055), lw = w + 0.08, H = h + 0.03, p = new THREE.Group(), k = M('#1f2024', { r: 0.45, m: 0.6 }); g.add(p); g.leaves.push([p, 'x', hs * (w + 0.04)]);
    const n = Math.round(lw / 0.14); for (let i = 0; i < n; i++) rb(p, m, lw / n - 0.003, H, 0.03, -lw / 2 + (i + 0.5) * lw / n, 0.012 + H / 2, z, 0.003);
    for (const y of [0.1, H * 0.5, H - 0.08]) rb(p, m, lw, 0.12, 0.018, 0, 0.012 + y, z + sw * 0.024, 0.004); for (const [a, b] of [[0.16, H * 0.5 - 0.06], [H * 0.5 + 0.06, H - 0.14]]) { const L = Math.hypot(lw - 0.1, b - a), q = rb(p, m, L, 0.11, 0.016, 0, 0.012 + (a + b) / 2, z + sw * 0.0225, 0.004); q.rotation.z = Math.atan2(b - a, lw - 0.1); }
    for (const x of [-0.34, 0.34]) { rb(p, k, 0.045, 0.3, 0.006, x * lw, H - 0.03, z + sw * 0.036, 0.002); const r = cy(p, k, 0.045, 0.045, 0.018, x * lw, H + 0.135, z, 28); r.rotation.x = PI / 2; } rb(p, k, 0.022, 0.26, 0.02, -hs * lw * 0.38, 1.05, z + sw * 0.05, 0.008);
    rb(g, k, w * 2 + 0.16, 0.04, 0.008, hs * w / 2, H + 0.075, z, 0.002); for (let i = 0; i < 5; i++) rod(g, k, [hs * w / 2 + (i - 2) * w * 0.46, H + 0.075, sw * t / 2], [hs * w / 2 + (i - 2) * w * 0.46, H + 0.075, z], 0.009);
    return;
  }
  if (D.leaf === 'fold') {
    const lw = inner / 4; bx(g, metal(), inner, 0.012, 0.02, 0, h - fw - 0.006, 0);
    for (const e of [-1, 1]) { const a = new THREE.Group(); a.position.x = e * inner / 2; g.add(a); g.leaves.push([a, 'ry', e * sw * 1.4]); STYLE.door_fold(a, m, lw - 0.004, lh - 0.006, -e * lw / 2, 0.01); const b = new THREE.Group(); b.position.x = -e * lw; a.add(b); g.leaves.push([b, 'ry', -e * sw * 2.8]); STYLE.door_fold(b, m, lw - 0.004, lh - 0.006, -e * lw / 2, 0.01); for (const s of [-1, 1]) sp(b, metal(), 0.013, -e * lw * 0.86, 1.0, s * 0.034); }
    return;
  }
  // 차고 문: 가로 판 넷
  const p = new THREE.Group(); p.position.y = h - fw; g.add(p); g.leaves.push([p, 'up', 0.06]); const n = 4, ph = (h - fw) / n;
  for (let i = 0; i < n; i++) { const y = -(i + 0.5) * ph; rb(p, m, inner, ph - 0.006, 0.04, 0, y, 0, 0.006); const k = Math.max(2, Math.round(inner / 0.62)); for (let j = 0; j < k; j++) for (const s of [-1, 1]) { const x = -inner / 2 + (j + 0.5) * inner / k; if (i === 0) bx(p, M('#8fa3ab', { r: 0.1, t: '', env: 1.6 }), inner / k - 0.12, ph - 0.18, 0.003, x, y, s * 0.0205); else rb(p, m, inner / k - 0.09, ph - 0.14, 0.014, x, y, s * 0.02, 0.006); } } handle(p, 0, -ph * 3.5, 0.03, 0.18);
}
export function buildWindow(g, o, t) {
  const D = OPENINGS[o.type] || OPENINGS.window, w = o.w / 100, h = o.h / 100, y0 = o.s / 100, c = o.c || D.c, m = M(c, { r: 0.4 }), dark = M(c, { r: 0.4 }).color.getHSL({}).l < 0.3, tm = trimM(dark ? c : TRIM), fw = 0.045, dp = Math.min(t * 0.7, 0.12), yc = y0 + h / 2;
  for (const s of [-1, 1]) { bx(g, tm, 0.012, h, t + 0.002, s * (w / 2 - 0.006), yc, 0); bx(g, tm, w - 0.024, 0.012, t + 0.002, 0, yc + s * (h / 2 - 0.006), 0); rb(g, m, fw, h - 0.024, dp, s * (w / 2 - 0.012 - fw / 2), yc, 0, 0.005); rb(g, m, w - 0.024 - 2 * fw, fw, dp, 0, yc + s * (h / 2 - 0.012 - fw / 2), 0, 0.005); }
  casing(g, tm, w, h, t, y0, y0 < 0.12);
  if (y0 >= 0.12) for (const s of [-1, 1]) { rb(g, tm, w + 0.16, 0.028, 0.075, 0, y0 - 0.002, s * (t / 2 + 0.034), 0.009); rb(g, tm, w + 0.1, 0.07, 0.014, 0, y0 - 0.052, s * (t / 2 + 0.006), 0.004); } // 창턱
  const W = w - 0.024 - 2 * fw, H = h - 0.024 - 2 * fw;
  const sash = (x, sw, z, k = {}) => { // 창짝: 틀 + 유리 + 살
    const f = k.f ?? 0.042, d = 0.036; for (const s of [-1, 1]) { rb(g, m, f, H, d, x + s * (sw - f) / 2, yc, z, 0.005); rb(g, m, sw - 2 * f, f, d, x, yc + s * (H - f) / 2, z, 0.005); }
    const gm = bx(g, k.frost ? frosted() : glass(), sw - 2 * f, H - 2 * f, 0.008, x, yc, z); gm.castShadow = false; gm.renderOrder = 2;
    for (let i = 1; i < (k.nx || 1); i++) bx(g, m, 0.016, H - 2 * f, 0.022, x - sw / 2 + f + i * (sw - 2 * f) / k.nx, yc, z); for (let i = 1; i < (k.ny || 1); i++) bx(g, m, sw - 2 * f, 0.016, 0.0215, x, yc - H / 2 + f + i * (H - 2 * f) / k.ny, z);
    if (k.hd) for (const s of [-1, 1]) { const q = metal('#d8d5ce'), hx = x + k.hd * (sw / 2 - f / 2); rb(g, q, 0.022, 0.06, 0.008, hx, yc, z + s * (d / 2 + 0.003), 0.003); rod(g, q, [hx, yc, z + s * (d / 2 + 0.018)], [hx, yc - 0.085, z + s * (d / 2 + 0.018)], 0.006); rod(g, q, [hx, yc, z], [hx, yc, z + s * (d / 2 + 0.018)], 0.006); }
  };
  if (o.type === 'window_picture') sash(0, W, 0, { f: 0.02 });
  else if (o.type === 'window_slide') { sash(-W / 4 + 0.01, W / 2 + 0.02, -0.021, { hd: -1 }); sash(W / 4 - 0.01, W / 2 + 0.02, 0.021, { hd: 1 }); } else if (o.type === 'window_wide') for (const i of [-1, 0, 1]) sash(i * W / 3, W / 3 - 0.004, 0, { hd: i ? -i : 0 });
  else if (o.type === 'window_tall') sash(0, W, 0, { nx: 2, ny: 5, f: 0.034 });
  else if (o.type === 'window_small') sash(0, W, 0, { frost: true, f: 0.03 });
  else { const gr = o.type === 'window_grid' ? { nx: 2, ny: 3 } : {}; for (const s of [-1, 1]) sash(s * W / 4, W / 2 - 0.003, 0, { ...gr, hd: -s }); }
}
