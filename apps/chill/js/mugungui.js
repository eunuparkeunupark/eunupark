// 무궁화 꽃이 피었습니다(js/games/mugung.js) 화면: 캔버스 하나. 맨 위 나무 앞에 술래, 아래에서 위로 레인을 달려 올라가는 사람들(몸은 뒷모습, 얼굴은 캠).
// 술래는 외치는 동안 나무를 보고, 돌아보면 look(호스트가 정한 순서)대로 한 명씩 훑는다: 시선 빛이 그 사람에게 가고, 노려보면 좁아지며 심장 소리가 난다.
import { L as tr } from './i18n.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { SAY } from './games/mugung.js';
const COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599', '#e64980', '#5c7cfa', '#74b816', '#846358'], SKIN = '#f2c49b', SKIN2 = '#dba67c';
let A = null, shotOf = () => '';
export const G = { c: document.createElement('canvas'), s: null, names: {}, note: '', f: 0, raf: 0, yaw: Math.PI, ey: 0, at: '', run: new Map(), t: 0 }; // yaw: 0 = 우리를 봄, π = 나무를 봄
G.c.className = 'cb-mg'; const g = G.c.getContext('2d');
const { head, dropHeads } = makeHeads(() => A, () => G.names);
export function initMugung(o, shots) { A = o; shotOf = shots; }
export function mgSet(s, names, note, f) { G.s = s; G.names = names; G.note = note; G.f = f; if (!G.raf) G.raf = requestAnimationFrame(frame); }
export function mgOff() { if (!G.s) return; G.s = null; cancelAnimationFrame(G.raf); G.raf = 0; G.run.clear(); G.yaw = Math.PI; dropHeads(); }
const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const oval = (x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), r, 0, 7); g.fill(); };
const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const poly = (p, c) => { g.fillStyle = c; g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
const limb = (p, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke(); };
const hsh = (n) => { const q = Math.sin(n * 127.1) * 43758.5453; return q - Math.floor(q); };
const lerp = (a, b, k) => a + (b - a) * k, ease = (dt, sp) => 1 - Math.exp(-dt * sp);
const imgs = new Map(); const shotImg = (src) => { if (!src) return null; let i = imgs.get(src); if (!i) { i = new Image(); i.src = src; imgs.set(src, i); if (imgs.size > 24) imgs.delete(imgs.keys().next().value); } return i.complete && i.naturalWidth ? i : null; };

// ── 자리: z 0 = 출발선(가까움) … 1 = 결승선(멂) ──
let W = 0, H = 0, V = null, bgKey = '', bg = null;
const KZ = 0.85, sc = (z) => 1 / (1 + KZ * z);
function view(n) {
  const y0 = H * 0.9, y1 = H * 0.385, lane = Math.min((W * 0.94) / n, H * 0.5), u = Math.min(lane * 1.55, H * 0.4); // u = 가까이 있을 때 사람 키
  return { n, y0, y1, lane, u, cx: W / 2, y: (z) => y0 + ((y1 - y0) * (1 - sc(z))) / (1 - sc(1)), x: (i, z) => W / 2 + (i - (n - 1) / 2) * lane * sc(z) };
}
// 안 움직이는 배경은 한 번만 그려 둔다
function paintBg(d) {
  const k = `${W}|${H}|${V.n}|${d}`; if (bgKey === k) return; bgKey = k; bg ||= document.createElement('canvas'); bg.width = G.c.width; bg.height = G.c.height; const b = bg.getContext('2d'); b.setTransform(d, 0, 0, d, 0, 0);
  const o = { fillRect: (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(x, y, w, h); } }, P = (p, c) => { b.fillStyle = c; b.beginPath(); p.forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y))); b.closePath(); b.fill(); }, O = (x, y, a, e, c) => { b.fillStyle = c; b.beginPath(); b.ellipse(x, y, a, e, 0, 0, 7); b.fill(); };
  const hz = H * 0.27, q = b.createLinearGradient(0, 0, 0, hz); q.addColorStop(0, '#7fc4ee'); q.addColorStop(1, '#ffe9c4'); o.fillRect(0, 0, W, hz + 1, q);
  for (let i = 0; i < 5; i++) { const x = hsh(i + 3) * W, y = H * (0.03 + hsh(i + 9) * 0.1), r = H * 0.03; for (const [a, e, m] of [[0, 0, 1], [1.1, 0.2, 0.8], [-1.1, 0.25, 0.75]]) O(x + a * r, y + e * r, r * m * 1.3, r * m * 0.8, 'rgba(255,255,255,.75)'); }
  for (let i = 0; i < 9; i++) O((i + 0.5) * W / 8 - 20, hz, W / 9, H * (0.05 + hsh(i) * 0.05), i % 2 ? '#8cc7a4' : '#79b894'); // 먼 산
  o.fillRect(0, hz - H * 0.045, W, H * 0.05, '#d9a77c'); for (let i = 0; i < W / 26; i++) o.fillRect(i * 26, hz - H * 0.045, 1.5, H * 0.05, '#c18f65'); o.fillRect(0, hz - H * 0.052, W, H * 0.012, '#b57f55'); // 담
  const q2 = b.createLinearGradient(0, hz, 0, H); q2.addColorStop(0, '#8ccf6f'); q2.addColorStop(1, '#5fae4c'); o.fillRect(0, hz, W, H - hz, q2);
  for (let i = 0; i < 90; i++) { const z = hsh(i * 3.1), y = hz + (H - hz) * z, x = hsh(i * 7.7) * W, h = 3 + z * 9; b.strokeStyle = 'rgba(40,110,40,.35)'; b.lineWidth = 1 + z; b.beginPath(); b.moveTo(x, y); b.lineTo(x - h * 0.3, y - h); b.moveTo(x, y); b.lineTo(x + h * 0.35, y - h * 0.9); b.stroke(); }
  // 흙길 + 레인
  const z0 = -0.14, z1 = 1.12, e = (i, z) => [W / 2 + (i - V.n / 2) * V.lane * sc(z), V.y(z)], pad = V.lane * 0.12;
  P([[e(0, z0)[0] - pad * 1.6, V.y(z0)], [e(V.n, z0)[0] + pad * 1.6, V.y(z0)], [e(V.n, z1)[0] + pad, V.y(z1)], [e(0, z1)[0] - pad, V.y(z1)]], '#a9743f');
  for (let i = 0; i < V.n; i++) P([e(i, z0), e(i + 1, z0), e(i + 1, z1), e(i, z1)], i % 2 ? '#d8a468' : '#cf985b');
  for (let i = 0; i < 160; i++) { const z = hsh(i * 1.7) * 1.2 - 0.1, a = e(hsh(i * 5.3) * V.n, z); O(a[0], a[1], 1.6 * sc(z), 0.9 * sc(z), i % 3 ? 'rgba(110,70,30,.28)' : 'rgba(255,240,210,.5)'); }
  for (let i = 0; i <= V.n; i++) { const a = e(i, z0), c = e(i, z1), w = Math.max(1.4, V.lane * 0.022); P([[a[0] - w, a[1]], [a[0] + w, a[1]], [c[0] + w * 0.5, c[1]], [c[0] - w * 0.5, c[1]]], 'rgba(255,255,255,.85)'); }
  for (const z of [0.25, 0.5, 0.75]) { const a = e(0, z), c = e(V.n, z); b.strokeStyle = 'rgba(255,255,255,.3)'; b.lineWidth = 2 * sc(z); b.setLineDash([8 * sc(z), 9 * sc(z)]); b.beginPath(); b.moveTo(...a); b.lineTo(...c); b.stroke(); b.setLineDash([]); }
  const sq = Math.max(8, Math.round(V.n * 5)), za = 0.985, zb = 1.045; for (let r = 0; r < 2; r++) for (let i = 0; i < sq; i++) { const f = (k, z) => e((k * V.n) / sq, z), a = lerp(za, zb, r / 2), c = lerp(za, zb, (r + 1) / 2); P([f(i, a), f(i + 1, a), f(i + 1, c), f(i, c)], (i + r) % 2 ? '#16181d' : '#fff'); }
  { const a = e(0, -0.02), c = e(V.n, -0.02); b.strokeStyle = '#fff'; b.lineWidth = Math.max(3, V.lane * 0.04); b.beginPath(); b.moveTo(...a); b.lineTo(...c); b.stroke(); }
  // 나무(술래 바로 뒤)
  const tx = W / 2, tw = H * 0.05, ty = H * 0.335; P([[tx - tw, ty], [tx - tw * 1.7, ty + H * 0.012], [tx + tw * 1.7, ty + H * 0.012], [tx + tw, ty], [tx + tw * 0.8, 0], [tx - tw * 0.8, 0]], '#8a5f3c'); o.fillRect(tx - tw * 0.5, 0, tw * 0.22, ty, '#a37449'); o.fillRect(tx + tw * 0.25, 0, tw * 0.2, ty, '#75502f');
  for (let i = 0; i < 26; i++) { const a = hsh(i * 2.3) * 2 - 1, r = H * (0.045 + hsh(i) * 0.03); O(tx + a * H * 0.27, H * (0.005 + hsh(i * 9.1) * 0.05), r * 1.2, r * 0.8, ['#3f8f45', '#4da352', '#357a3b'][i % 3]); }
  for (let i = 0; i < 8; i++) { const l = i % 2 ? 1 : -1, z = (i / 8) * 1.05, x = W / 2 + l * ((V.n / 2) * V.lane * sc(z) + pad * 2 + H * 0.05 * sc(z)), r = H * 0.035 * sc(z); if (x > -r * 2 && x < W + r * 2) { O(x, V.y(z), r * 1.7, r * 0.5, 'rgba(0,0,0,.14)'); O(x - r * 0.7, V.y(z) - r * 0.6, r, r * 0.85, '#3d8b40'); O(x + r * 0.7, V.y(z) - r * 0.6, r, r * 0.8, '#357a3b'); O(x, V.y(z) - r, r * 1.05, r, '#4da352'); } }
}

// ── 술래: 고개(yaw)와 몸이 돌아간다 ──
function tagger(t, now, red, stare) {
  const x = W / 2, fy = H * 0.365, k = H * 0.3, R = k * 0.27, yaw = G.yaw, s = Math.sin(yaw), c = Math.cos(yaw), byaw = red ? yaw * 0.45 : yaw, bs = Math.sin(byaw), hy = fy - k * 0.68, bob = red ? 0 : Math.sin(now / 260) * k * 0.008;
  g.save(); g.translate(x, bob); oval(0, fy, k * 0.3, k * 0.05, 'rgba(0,0,0,.25)');
  for (const q of [-1, 1]) { limb([[q * k * 0.075, fy - k * 0.16], [q * k * 0.08, fy - k * 0.03]], k * 0.07, '#fff'); oval(q * k * 0.085 + bs * k * 0.02, fy - k * 0.01, k * 0.065, k * 0.034, '#16181d'); }
  // 치마·윗옷
  g.fillStyle = '#e0a100'; g.beginPath(); g.moveTo(-k * 0.13, fy - k * 0.44); g.quadraticCurveTo(-k * 0.16, fy - k * 0.3, -k * 0.23, fy - k * 0.13); g.quadraticCurveTo(0, fy - k * 0.07, k * 0.23, fy - k * 0.13); g.quadraticCurveTo(k * 0.16, fy - k * 0.3, k * 0.13, fy - k * 0.44); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,.1)'; g.beginPath(); g.moveTo(k * 0.02, fy - k * 0.44); g.lineTo(k * 0.13, fy - k * 0.44); g.quadraticCurveTo(k * 0.16, fy - k * 0.3, k * 0.23, fy - k * 0.13); g.quadraticCurveTo(k * 0.13, fy - k * 0.09, k * 0.05, fy - k * 0.09); g.closePath(); g.fill();
  if (c > 0) { rr(-k * 0.02 + bs * k * 0.08, fy - k * 0.43, k * 0.04, k * 0.3, 2, '#c78e00'); for (const q of [0.36, 0.28, 0.2]) circ(bs * k * 0.08, fy - k * q, k * 0.012, '#fff'); }
  // 팔: 나무를 볼 땐 두 팔로 눈을 가리고, 돌아보면 몸 옆 → 걸리면 손가락질
  const pt = G.point; const arm = (q) => {
    const a = [q * k * 0.13, fy - k * 0.42];
    if (c < -0.2) { limb([a, [q * k * 0.22, fy - k * 0.54], [q * k * 0.1, hy - R * 0.05]], k * 0.07, '#c78e00'); return; }
    if (pt && q === pt.q) { const d = Math.hypot(pt.x - x, pt.y - fy) || 1; const e = [a[0] + ((pt.x - x) / d) * k * 0.34, a[1] + ((pt.y - fy) / d) * k * 0.3 + k * 0.03]; limb([a, e], k * 0.07, '#e0a100'); circ(e[0], e[1], k * 0.045, SKIN); return; }
    limb([a, [q * k * 0.2, fy - k * 0.3], [q * k * 0.21, fy - k * 0.19]], k * 0.066, '#e0a100'); circ(q * k * 0.21, fy - k * 0.17, k * 0.038, SKIN);
  };
  if (c >= -0.2) { arm(-1); arm(1); }
  // 머리: 뒤통수 머리카락 → 얼굴 → 앞머리
  const HAIR = '#23252b'; for (const q of [-1, 1]) { circ(q * R * 1.02 * Math.abs(c) + s * R * 0.12, hy + R * 0.12, R * 0.36, HAIR); circ(q * R * 0.84 * Math.abs(c) + s * R * 0.1, hy - R * 0.02, R * 0.13, '#c00'); }
  circ(0, hy, R * 1.07, HAIR);
  if (c > 0.05) {
    const fx = s * R * 0.42; g.save(); g.beginPath(); g.arc(0, hy, R * 1.03, 0, 7); g.clip();
    oval(fx, hy + R * 0.2, R * (0.6 + 0.3 * c), R * 0.82, '#ffe6d2');
    oval(fx * 1.05, hy - R * 0.62, R * 0.98, R * 0.56, HAIR);
    const ex = R * 0.36 * c, ey = hy + R * 0.12, er = R * (stare ? 0.21 : 0.19); for (const q of [-1, 1]) { const X = fx * 1.35 + q * ex; oval(X, ey, er * (0.45 + 0.55 * c), er, '#fff'); g.strokeStyle = '#16181d'; g.lineWidth = R * 0.045; g.stroke(); const px = X + s * er * 0.5, py = ey + er * 0.28; circ(px, py, er * (stare ? 0.34 : 0.5), red ? '#c00' : '#16181d'); circ(px, py, er * 0.16, '#16181d'); limb([[X - er * 1.1, ey - er * (q < 0 ? 1.35 : 0.95)], [X + er * 1.1, ey - er * (q < 0 ? 0.95 : 1.35)]], R * 0.08, HAIR); }
    limb(stare ? [[fx * 1.4 - R * 0.2, hy + R * 0.62], [fx * 1.4 + R * 0.2, hy + R * 0.62]] : [[fx * 1.4 - R * 0.16, hy + R * 0.6], [fx * 1.4, hy + R * 0.64], [fx * 1.4 + R * 0.16, hy + R * 0.6]], R * 0.07, '#a33'); oval(fx * 1.2 - R * 0.5 * c, hy + R * 0.45, R * 0.13, R * 0.08, 'rgba(230,80,80,.3)'); oval(fx * 1.2 + R * 0.5 * c, hy + R * 0.45, R * 0.13, R * 0.08, 'rgba(230,80,80,.3)'); g.restore();
  } else { limb([[s * R * 0.3, hy - R * 0.95], [s * R * 0.2, hy - R * 0.2]], R * 0.045, '#4a4d57'); oval(-R * 0.35, hy - R * 0.5, R * 0.2, R * 0.1, 'rgba(255,255,255,.14)', -0.6); }
  if (c < -0.2) { arm(-1); arm(1); }
  g.restore(); return { x: x + s * R * 0.5, y: hy + bob + R * 0.12 };
}

// ── 달리는 사람(뒷모습 몸 + 캠 얼굴). 발 자리 (x,y), u = 키 ──
function runner(o) {
  const { u, ph, k: run, c } = o, sn = Math.sin(ph), bob = Math.abs(Math.cos(ph)) * 0.035 * run; g.save(); g.translate(o.x, o.y);
  oval(0, 0, u * (0.2 - bob), u * 0.045, 'rgba(60,30,0,.28)');
  g.translate(o.jit * u, -bob * u); g.rotate(o.rot + sn * 0.045 * run); const p = (a, b) => [a * u, -b * u];
  for (const q of [-1, 1]) {
    const w = Math.sin(ph + (q > 0 ? Math.PI : 0)), up = Math.max(0, w) * 0.17 * run, fw = Math.max(0, -w) * 0.03 * run, col = q > 0 ? SKIN : SKIN2;
    limb([p(q * 0.07, 0.31), p(q * (0.095 + up * 0.12), 0.17 + up * 0.5 + fw), p(q * 0.08, 0.045 + up + fw)], u * 0.075, col);
    if (up > 0.05) { oval(q * 0.08 * u, -(up + 0.03) * u, u * 0.05, u * 0.068, '#fff'); oval(q * 0.08 * u, -(up + 0.035) * u, u * 0.032, u * 0.046, c); } else { oval(q * 0.085 * u, -(0.022 + fw) * u, u * 0.06, u * 0.034, '#fff'); oval(q * 0.085 * u, -(0.038 + fw) * u, u * 0.05, u * 0.022, c); }
  }
  for (const q of [-1, 1]) { const w = Math.sin(ph + (q > 0 ? 0 : Math.PI)) * run, a = p(q * 0.13, 0.5); limb([a, p(q * 0.225, 0.42 + w * 0.02), p(q * (0.215 - 0.05 * Math.max(0, w)), 0.36 + w * 0.13 + 0.05 * run)], u * 0.062, q > 0 ? SKIN : SKIN2); limb([a, p(q * 0.18, 0.46)], u * 0.085, c); }
  rr(-0.13 * u, -0.37 * u, 0.26 * u, 0.12 * u, 0.045 * u, '#2b2f36');
  g.fillStyle = c; g.beginPath(); g.moveTo(...p(-0.12, 0.31)); g.lineTo(...p(-0.155, 0.51)); g.quadraticCurveTo(...p(0, 0.6), ...p(0.155, 0.51)); g.lineTo(...p(0.12, 0.31)); g.closePath(); g.fill();
  poly([p(0.04, 0.31), p(0.05, 0.55), p(0.155, 0.51), p(0.12, 0.31)], 'rgba(0,0,0,.13)'); if (u > 70) { g.fillStyle = '#fff'; g.font = `900 ${u * 0.13}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(o.no), 0, -0.42 * u); }
  const R = 0.235 * u, hy = -0.755 * u; circ(0, hy, R * 1.12, '#fff'); g.lineWidth = R * 0.12; g.strokeStyle = c; g.stroke(); g.save(); g.beginPath(); g.arc(0, hy, R, 0, 7); g.clip(); g.drawImage(o.img, -R, hy - R, R * 2, R * 2); if (o.red) { g.fillStyle = 'rgba(204,0,0,.35)'; g.fillRect(-R, hy - R, R * 2, R * 2); } g.restore();
  if (o.sweat) for (let i = 0; i < 3; i++) { const f = (o.t * 0.9 + i / 3) % 1; g.globalAlpha = 1 - f; oval((i % 2 ? 1 : -1) * R * (0.95 + f * 0.25), hy - R * 0.6 + f * R * 1.3, R * 0.07, R * 0.12, '#6cc4f5'); g.globalAlpha = 1; }
  g.restore();
}
function tag(t, x, y, me, size) { g.font = `800 ${size}px Inter,"Asta Sans",sans-serif`; const w = Math.min(g.measureText(t).width, V.lane * 1.05) + size * 0.9, h = size * 1.55; rr(x - w / 2, y - h / 2, w, h, h * 0.32, me ? '#16181d' : 'rgba(255,255,255,.92)'); g.fillStyle = me ? '#fff' : '#16181d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + size * 0.05, V.lane * 1.05); }

function frame(now) {
  const s = G.s; if (!s || !G.c.isConnected) { G.raf = 0; return; }
  G.raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (G.t || now)) / 1000); G.t = now; const t = now / 1000;
  const cw = G.c.clientWidth, ch = G.c.clientHeight; if (!cw || !ch) return; const d = Math.min(2, devicePixelRatio || 1), pw = Math.round(cw * d), pc = Math.round(ch * d);
  if (G.c.width !== pw || G.c.height !== pc) { G.c.width = pw; G.c.height = pc; bgKey = ''; } W = cw; H = ch; V = view(s.order.length); paintBg(d);
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(d, 0, 0, d, 0, 0);
  const red = s.ph === 'red', el = red ? s.red - (s.until - Date.now()) : 0; let cur = ['', '', 0];
  if (red && s.look) for (const q of s.look) if (q[0] <= el) cur = q;
  // 사람마다 보이는 자리·발놀림
  const L = s.order.map((u, i) => {
    let r = G.run.get(u); const p = Math.min(100, s.pos[u] || 0) / 100; if (!r || r.id !== s.id) { r = { id: s.id, z: p, v: 0, ph: i * 1.3, k: 0, hit: 0 }; G.run.set(u, r); }
    const hit = red && s.hit.includes(u); if (hit && !r.hit) { r.hit = now; r.z0 = r.z; } if (!hit) r.hit = 0;
    if (hit) { const f = Math.max(0, Math.min(1, (now - r.hit - 500) / 700)); r.z = lerp(r.z0 || 0, 0, f * f * (3 - 2 * f)); r.k = f > 0 && f < 1 ? 1 : 0; if (r.k) r.ph -= dt * 15; r.tum = f; } else { const was = r.z; r.z = lerp(r.z, p, ease(dt, 6)); r.v = lerp(r.v, (r.z - was) / Math.max(0.001, dt), ease(dt, 10)); const go = Math.min(1, r.v * 22); if (red) { r.k = Math.max(r.k * (1 - dt * 1.2), 0.35 * Math.min(1, r.k * 3)); } else r.k = lerp(r.k, go > 0.04 ? 0.35 + go * 0.65 : 0, ease(dt, 9)); r.ph += dt * (go > 0.04 && !red ? 7 + go * 10 : 0); r.tum = 0; }
    return { u, i, r, hit, x: V.x(i, r.z), y: V.y(r.z), s: V.u * sc(r.z), gone: s.gone.includes(u) };
  });
  // 술래 고개
  const last = L.filter((o) => o.hit && now - o.r.hit < 1300).sort((a, b) => b.r.hit - a.r.hit)[0], look = last || L.find((o) => o.u === cur[1]), stare = red && (!!last || cur[2] === 1);
  const away = !red || cur[1] === 'away', aim = away ? Math.PI : look ? Math.max(-0.72, Math.min(0.72, Math.atan2(look.x - W / 2, H * 0.42))) : 0;
  if (!away && G.yaw > 1.5) { G.yaw -= dt * 16; if (G.yaw < 1.5) G.yaw = Math.min(G.yaw, 1.5); } else G.yaw = lerp(G.yaw, aim, ease(dt, away ? (red ? 7 : 9) : last ? 18 : 8));
  const key = `${s.n}|${red}|${cur[0]}|${cur[1]}`; if (G.at !== key) { if (red && (cur[0] === 0 || cur[1] === '' && cur[2])) sound.snap(); else if (red && cur[1] !== 'away') sound.look(); G.at = key; }
  if (stare && look && now - (G.heart || 0) > 620) { G.heart = now; sound.heart(); }
  G.point = last ? { x: last.x, y: last.y - last.s * 0.5, q: last.x < W / 2 ? -1 : 1 } : null;
  G.dark = lerp(G.dark || 0, red && !away ? (stare ? 1 : 0.55) : 0, ease(dt, 6)); if (G.dark > 0.01) { g.fillStyle = `rgba(40,6,10,${(G.dark * 0.34).toFixed(3)})`; g.fillRect(0, 0, W, H); }
  const eye = tagger(t, now, red && !away, stare);
  // 시선 빛
  if (red && !away && look && Math.cos(G.yaw) > 0.5) { G.lx = lerp(G.lx ?? look.x, look.x, ease(dt, 9)); G.ly = lerp(G.ly ?? look.y, look.y, ease(dt, 9)); G.lr = lerp(G.lr ?? 1, stare ? 0.62 + Math.sin(now / 90) * 0.02 : 1, ease(dt, 4)); const w = V.lane * sc(look.r.z) * 0.72 * G.lr + 6, q = g.createLinearGradient(0, eye.y, 0, G.ly); const cc = stare ? '255,70,60' : '255,225,120'; q.addColorStop(0, `rgba(${cc},.62)`); q.addColorStop(1, `rgba(${cc},.2)`); poly([[eye.x - 4, eye.y], [eye.x + 4, eye.y], [G.lx + w, G.ly], [G.lx - w, G.ly]], q); oval(G.lx, G.ly, w, w * 0.3, `rgba(${cc},.42)`); } else { G.lx = W / 2; G.ly = V.y1; }
  // 사람(먼 사람부터)
  for (const o of L.slice().sort((a, b) => b.r.z - a.r.z)) {
    const me = o.u === A.me.uid, seen = red && look === o && !away, f = o.hit ? Math.min(1, (now - o.r.hit) / 500) : 0; g.globalAlpha = o.gone ? 0.35 : 1;
    if (me && !o.hit) { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = Math.max(2, o.s * 0.018); g.beginPath(); g.ellipse(o.x, o.y, o.s * 0.26, o.s * 0.065, 0, 0, 7); g.stroke(); }
    runner({ u: o.s, x: o.x, y: o.y, ph: o.r.ph, k: o.r.k, c: COL[o.i % COL.length], no: o.i + 1, img: head(o.u, now), rot: o.r.tum > 0 && o.r.tum < 1 ? Math.sin(o.r.tum * Math.PI) * 0.35 : 0, jit: seen ? Math.sin(now / 28) * 0.006 : o.hit && f < 1 ? Math.sin(now / 16) * 0.02 : 0, red: o.hit && now - o.r.hit < 1100, sweat: seen && !o.hit, t });
    tag(G.names[o.u] || A.nameOf(o.u), o.x, o.y + Math.max(11, o.s * 0.1), me, Math.max(10, Math.min(17, o.s * 0.085))); g.globalAlpha = 1;
  }
  // 걸린 사람: 도장 + 찍힌 사진
  for (const o of L) if (o.hit) { const a = Math.min(1, (now - o.r.hit) / 160), y = o.y - o.s * 0.78, z = Math.max(o.s, V.u * 0.62), im = shotImg(shotOf(s.round, o.u)); g.save(); g.translate(o.x, Math.max(H * 0.2, y)); g.rotate(-0.07); g.scale(1.5 - a * 0.5, 1.5 - a * 0.5); g.globalAlpha = a; if (im) { const w = z * 0.62; g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 14; g.fillStyle = '#fff'; g.fillRect(-w / 2 - 5, -w / 2 - 5, w + 10, w + 10 + w * 0.16); g.shadowBlur = 0; const q = Math.min(im.naturalWidth, im.naturalHeight); g.drawImage(im, (im.naturalWidth - q) / 2, (im.naturalHeight - q) / 2, q, q, -w / 2, -w / 2, w, w); } const fs = Math.max(14, z * 0.15); word(tr('걸림!', 'Caught!'), 0, im ? z * 0.31 : 0, fs, '#c00'); g.restore(); }
  // 술래가 하는 말: 옆에 두 줄(좁으면 작게)
  const cut = 5, R = H * 0.3 * 0.27, room = W / 2 - R * 1.7 - 10, say = (a, b) => SAY.slice(a, Math.min(b, G.f)).join('').trim();
  if (red) { const f = Math.min(1, el / 140), fs = Math.min(H * 0.11, room / (tr(2.4, 4.2))); if (!away) { g.save(); g.translate(W / 2 + R * 1.7 + room / 2, H * 0.17); g.scale(1.6 - f * 0.6, 1.6 - f * 0.6); word(s.hit.includes(A.me.uid) ? tr('걸렸다!', 'Caught!') : tr('멈춰!', 'Freeze!'), 0, 0, s.hit.includes(A.me.uid) ? fs * 0.8 : fs, '#c00'); g.restore(); } }
  else if (G.f) { const fs = Math.min(H * 0.075, room / tr(4.6, 7.2)), x = W / 2 + R * 1.7; word(say(0, cut), x, H * 0.125, fs, '#16181d', 'left'); if (G.f > cut) word(say(cut, 10), x, H * 0.125 + fs * 1.3, fs, '#16181d', 'left'); }
  if (G.note) { const fs = Math.max(15, Math.min(H * 0.045, W / (G.note.length * 0.62))); g.font = `800 ${fs}px Inter,"Asta Sans",sans-serif`; const w = Math.min(W - 16, g.measureText(G.note).width + fs * 1.6); rr(W / 2 - w / 2, H * 0.6 - fs * 1.05, w, fs * 2.1, 12, 'rgba(22,24,29,.86)'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(G.note, W / 2, H * 0.6 + 1, w - fs); }
  if (G.dark > 0.02) { const q = g.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75); q.addColorStop(0, 'rgba(120,0,0,0)'); q.addColorStop(1, `rgba(120,0,0,${(G.dark * 0.42).toFixed(3)})`); g.fillStyle = q; g.fillRect(0, 0, W, H); }
}
function word(t, x, y, size, c, al = 'center') { g.font = `900 ${size}px Inter,"Asta Sans",sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.24; g.strokeStyle = '#fff'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }
