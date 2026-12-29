// 철인 3종(js/games/iron.js) 화면: 옆에서 본 만화 코스를 캔버스 한 장에. 선수 머리 자리에 그 사람 캠(꺼져 있으면 프사·이름 첫 글자).
// 캔버스 아래 남는 자리 전체가 버튼(.ir-pad): 누르면 점프 / 헤엄 / 스퍼트 연타. 캔버스·스페이스·↑ 도 같다.
// 내 선수는 여기서 직접 계산(1/60초 걸음)하고 자리를 DataChannel 'irp' 로 1초에 12번, 남의 선수는 0.15초 늦춘 자리로 이어 그린다.
import { L as tr } from './i18n.js';
import { esc } from './util.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { END, FIN, DT, MAX, SEG, FLOOR, course, runner, step, rampY, jellyY, botOf, botStep, rank } from './games/iron.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initIron(o) { A = o; }
const isBot = (u) => String(u).startsWith('bot:');
const COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599', '#e64980', '#5c7cfa', '#74b816', '#846358'];

const node = document.createElement('div'); node.className = 'ir';
node.innerHTML = '<div class="ir-cv"><canvas></canvas></div><div class="ir-pad" role="button" tabindex="-1"><b></b><span></span></div><div class="ir-end" hidden></div>';
const cvBox = node.querySelector('.ir-cv'), cv = node.querySelector('canvas'), g = cv.getContext('2d'), pad = node.querySelector('.ir-pad'), padT = pad.querySelector('b'), padS = pad.querySelector('span'), endEl = node.querySelector('.ir-end');

// ── 한 판 ──
let P = null; // { id, C, R, bots: Map, net: Map, t0, sentAt, atAt, fin }
let pubS = null, over = false, mounted = false, raf = 0, names = {};
const inp = { taps: 0, hold: new Set() };
const parts = []; // 입자 { x, y, vx, vy, t, life, r, c, k }

export function onIronData(uid, m) {
  if (!P || m.r !== P.id || uid === A.me.uid) return;
  const n = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : 0));
  const q = { t: n(m.q, 0, MAX), x: n(m.x, 0, FIN + 40), y: n(m.y, FLOOR, 12), v: n(m.v, 0, 30), s: m.s & 7 };
  let l = P.net.get(uid); if (!l) P.net.set(uid, l = []);
  if (l.length && q.t <= l[l.length - 1].t) return;
  l.push(q); if (l.length > 14) l.shift();
}

function press(id) { if (inp.hold.has(id)) return; inp.hold.add(id); inp.taps++; pad.classList.add('on'); }
function release(id) { inp.hold.delete(id); if (!inp.hold.size) pad.classList.remove('on'); }
for (const el of [pad, cvBox]) {
  el.addEventListener('pointerdown', (e) => { if (over) return; e.preventDefault(); press(e.pointerId); });
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => release(e.pointerId));
addEventListener('blur', () => { inp.hold.clear(); pad.classList.remove('on'); });
const KEYS = [tr('스페이스', 'Space'), 'ArrowUp', 'KeyW'];
addEventListener('keydown', (e) => { if (!KEYS.includes(e.code) || !mounted || over || !P || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); if (!e.repeat) press(e.code); });
addEventListener('keyup', (e) => release(e.code));

const { head, dropHeads } = makeHeads(() => A, () => names); // 사람마다 작은 정사각 캔버스(캠·프사·첫 글자)

// ── 그리기 도구: 좌표는 "단위"(1 = 코스 한 칸), 화면 y 는 아래가 + 라서 여기서 뒤집어 쓴다 ──
let W = 0, H = 0, S = 40, camX = 0, base = 0, me0 = 0; // S = 단위당 픽셀, base = y 0 의 화면 높이
const X = (x) => (x - camX) * S, Y = (y) => base - y * S;
const hsh = (n) => { const q = Math.sin(n * 127.1) * 43758.5453; return q - Math.floor(q); };
const rr = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); };
// 시차 k 인 줄에 n 번째 물건을 gap 마다 놓는다: f(화면 x, 번호)
const row = (k, gap, f, off = 0) => { const c = camX * k; for (let i = Math.floor((c - off) / gap) - 1; (i * gap + off - c) * S < W + gap * S; i++) f((i * gap + off - c) * S, i); };

function sky(t) {
  const q = g.createLinearGradient(0, 0, 0, base); q.addColorStop(0, '#7cc4f5'); q.addColorStop(1, '#dff3ff'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  circ(W * 0.84, H * 0.17, S * 0.95, '#fff3b0'); circ(W * 0.84, H * 0.17, S * 0.72, '#ffd43b');
  g.globalAlpha = 0.9; row(0.06, 9, (x, i) => { const y = H * (0.12 + hsh(i) * 0.2), r = S * (0.5 + hsh(i + 9) * 0.35), d = ((t * 0.12) % 9) * S; for (const [a, b, c] of [[0, 0, 1], [1, 0.2, 0.75], [-1, 0.25, 0.7], [0.4, -0.45, 0.75]]) circ(x - d + a * r, y + b * r, c * r, '#fff'); }); g.globalAlpha = 1;
}
// 달리기 쪽은 도시·관중석, 자전거 쪽은 산·숲. b = 산이 보이는 정도(0~1)
function back(t) {
  const b = Math.max(0, Math.min(1, (camX - END[0] + 10) / 60)) * (1 - Math.max(0, Math.min(1, (camX - END[2] + 60) / 40)));
  if (b < 1) { g.globalAlpha = 1 - b; row(0.16, 2.6, (x, i) => { const h = S * (2.2 + hsh(i) * 3.4), w = S * 2.2; rr(x, base - h, w, h, S * 0.1, ['#b8cde0', '#a9c1d8', '#c6d6e6'][((i % 3) + 3) % 3]); g.fillStyle = 'rgba(255,255,255,.55)'; for (let a = 0; a < 3; a++) for (let c = 0; c < Math.floor(h / S / 0.7); c++) if (hsh(i * 31 + a * 7 + c) > 0.35) g.fillRect(x + S * (0.35 + a * 0.55), base - h + S * (0.3 + c * 0.7), S * 0.28, S * 0.32); }); g.globalAlpha = 1; }
  if (b > 0) {
    g.globalAlpha = b; row(0.12, 7, (x, i) => { const h = S * (3.6 + hsh(i) * 2.4), w = S * 5; poly([[x - w, base], [x, base - h], [x + w, base]], i % 2 ? '#8fb4d6' : '#9dc0de'); poly([[x - w * 0.24, base - h * 0.76], [x, base - h], [x + w * 0.24, base - h * 0.76], [x + w * 0.1, base - h * 0.7], [x, base - h * 0.78], [x - w * 0.12, base - h * 0.68]], '#fff'); });
    row(0.45, 2.1, (x, i) => { const h = S * (1.7 + hsh(i + 3) * 1.1), y = base + S * 0.1; g.fillStyle = '#7a5a3c'; g.fillRect(x - S * 0.09, y - h * 0.3, S * 0.18, h * 0.3); for (let k = 0; k < 3; k++) poly([[x - S * (0.75 - k * 0.17), y - h * (0.2 + k * 0.24)], [x, y - h * (0.58 + k * 0.21)], [x + S * (0.75 - k * 0.17), y - h * (0.2 + k * 0.24)]], k % 2 ? '#3d9a55' : '#338a4a'); }); g.globalAlpha = 1;
  }
  // 관중석: 출발·도착 근처
  for (const [a, z] of [[-14, 66], [END[2] - 6, FIN + 34]]) {
    if (X(z) < 0 || X(a) > W) continue;
    const x0 = Math.max(-S, X(a)), x1 = Math.min(W + S, X(z)), top = base - S * 3.1;
    rr(x0, top, x1 - x0, S * 3.1, 0, '#e9ecef');
    for (let r = 0; r < 4; r++) { const y = top + S * (0.62 + r * 0.66); g.fillStyle = r % 2 ? '#dee2e6' : '#ced4da'; g.fillRect(x0, y + S * 0.18, x1 - x0, S * 0.5); for (let i = Math.floor(camX / 0.62) - 2; X(i * 0.62) < x1; i++) { const wx = i * 0.62 + (r % 2) * 0.3; if (wx < a + 0.4 || wx > z - 0.4) continue; const j = Math.abs(Math.sin(t * (4 + hsh(i + r) * 3) + i * 1.7)) * 0.13, k = i * 13 + r * 5; rr(X(wx) - S * 0.2, y - S * j, S * 0.4, S * 0.42, S * 0.14, ['#ff8787', '#74c0fc', '#ffd43b', '#8ce99a', '#e599f7', '#fff'][Math.floor(hsh(k) * 6)]); circ(X(wx), y - S * (j + 0.1), S * 0.17, ['#ffe0c2', '#f3c9a5', '#d9a47a', '#8d5b3e'][Math.floor(hsh(k + 2) * 4)]); } }
    rr(x0, top - S * 0.18, x1 - x0, S * 0.24, S * 0.06, '#c00');
  }
}
function ground(t) {
  const lane = S * 1.5; // 레인이 깊어지는 만큼 뒤로 올라간 땅
  const strip = (a, z, c1, c2) => { const x0 = Math.max(-2, X(a)), x1 = Math.min(W + 2, X(z)); if (x1 <= x0) return false; const y0 = base - lane * 0.72; g.fillStyle = c1; g.fillRect(x0, y0, x1 - x0, H - y0); g.fillStyle = c2; g.fillRect(x0, base + S * 0.62, x1 - x0, H); return true; };
  for (const [a, z] of [[-40, END[0]], [END[2], FIN + 60]]) if (strip(a, z, '#d9583f', '#6cbf5f')) {
    g.save(); g.beginPath(); g.rect(X(a), 0, X(z) - X(a), H); g.clip(); g.fillStyle = 'rgba(255,255,255,.75)'; for (const k of [-0.72, -0.28, 0.14, 0.58]) g.fillRect(0, base + S * k * (k < 0 ? 1.5 : 1), W, Math.max(1, S * 0.045));
    for (let i = Math.floor(camX / 10); X(i * 10) < W; i++) { g.save(); g.transform(1, 0, -0.3, 1, X(i * 10), base + S * 0.5); g.font = `900 ${S * 0.42}px Inter,sans-serif`; g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.55)'; if (i >= 0 && i * 10 < END[0]) g.fillText(`${i * 10}`, 4, -S * 0.02); g.restore(); }
    grass(a, z, '#57a94c'); g.restore();
  }
  if (strip(END[1], END[2], '#c9a26b', '#7fc36a')) { g.save(); g.beginPath(); g.rect(X(END[1]), 0, X(END[2]) - X(END[1]), H); g.clip(); g.fillStyle = 'rgba(120,85,45,.25)'; for (const k of [-0.65, -0.2, 0.3]) for (let i = Math.floor(camX / 1.3); X(i * 1.3) < W; i++) g.fillRect(X(i * 1.3 + hsh(i + k * 9)), base + S * (k + hsh(i) * 0.2), S * (0.2 + hsh(i + 4) * 0.35), Math.max(1.5, S * 0.05)); grass(END[1], END[2], '#64ab52'); g.restore(); }
  sea(t);
  // 출발선·도착 문
  gate(-0.2, 'START', '#16181d'); finishGate();
}
function grass(a, z, c) { g.fillStyle = c; for (let i = Math.floor(camX / 0.7) - 1; X(i * 0.7) < W + S; i++) { const x = X(i * 0.7 + hsh(i) * 0.4), y = base + S * (0.95 + hsh(i + 5) * 2.2), h = S * 0.2; g.beginPath(); g.moveTo(x - h * 0.5, y); g.lineTo(x - h * 0.3, y - h); g.lineTo(x, y - h * 0.2); g.lineTo(x + h * 0.35, y - h * 1.1); g.lineTo(x + h * 0.55, y); g.fill(); } }
function sea(t) {
  const x0 = X(END[0]), x1 = X(END[1]); if (x1 < 0 || x0 > W) return;
  const a = Math.max(-2, x0), z = Math.min(W + 2, x1), fl = Y(FLOOR - 0.55);
  g.save(); g.beginPath(); g.rect(a, -S, z - a, H + 2 * S); g.clip();
  const q = g.createLinearGradient(0, base, 0, fl); q.addColorStop(0, '#4fc3e8'); q.addColorStop(0.5, '#1f94cc'); q.addColorStop(1, '#0b5f98'); g.fillStyle = q; g.fillRect(a, base - S * 1.2, z - a, H);
  sky2(t, a, z);
  g.fillStyle = q; g.beginPath(); g.moveTo(a, H + 9); for (let x = a; x <= z + 9; x += 8) g.lineTo(x, base + Math.sin(x / S * 1.6 + camX * 1.6 + t * 2.2) * S * 0.09); g.lineTo(z, H + 9); g.fill();
  // 빛줄기
  g.fillStyle = 'rgba(255,255,255,.08)'; row(0.7, 4.5, (x, i) => { const w = S * (0.6 + hsh(i) * 0.9), sw = Math.sin(t * 0.5 + i) * S * 0.4; g.beginPath(); g.moveTo(x, base); g.lineTo(x + w, base); g.lineTo(x + w * 2.4 - S * 2 + sw, fl); g.lineTo(x - S * 2 + sw, fl); g.fill(); });
  // 멀리 물고기 떼
  row(0.5, 7, (x, i) => { const y = base + S * (1.2 + hsh(i) * 3.2), d = ((t * (0.5 + hsh(i + 2))) % 7) * S; for (let k = 0; k < 5; k++) fish(x - d + S * (k % 3) * 0.8, y + S * ((k * 0.37) % 1), S * 0.2, ['#ffa94d', '#ffe066', '#a5d8ff'][((i % 3) + 3) % 3], 0.75); });
  // 모래·해초·돌
  g.fillStyle = '#ecd9a5'; g.beginPath(); g.moveTo(a, H + 9); for (let x = a; x <= z + 9; x += 10) g.lineTo(x, fl - Math.sin((x / S + camX) * 0.7) * S * 0.12); g.lineTo(z, H + 9); g.fill();
  for (let i = Math.floor(camX / 1.7) - 1; X(i * 1.7) < W + S; i++) { const wx = i * 1.7 + hsh(i), x = X(wx), y = fl + S * 0.15, n = hsh(i + 7); if (n < 0.45) { g.strokeStyle = n < 0.2 ? '#2b8a3e' : '#51a351'; g.lineWidth = S * 0.13; g.lineCap = 'round'; for (const k of [-0.2, 0.05, 0.3]) { const h = S * (0.7 + hsh(i + k) * 0.9); g.beginPath(); g.moveTo(x + k * S, y); g.quadraticCurveTo(x + k * S + Math.sin(t * 1.4 + i + k) * S * 0.25, y - h * 0.6, x + k * S + Math.sin(t * 1.4 + i + k + 0.7) * S * 0.35, y - h); g.stroke(); } } else if (n > 0.85) { circ(x, y, S * 0.26, '#b9a479'); circ(x + S * 0.3, y + S * 0.05, S * 0.18, '#a08c64'); } }
  // 수면
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = Math.max(2, S * 0.07); g.beginPath(); for (let x = a; x <= z + 9; x += 8) { const y = base + Math.sin(x / S * 1.6 + camX * 1.6 + t * 2.2) * S * 0.09; x === a ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  g.restore();
  // 다이빙대·모래톱
  rr(x0 - S * 4, base - S * 1.08, S * 4.3, S * 0.2, S * 0.05, '#f1f3f5'); g.fillStyle = '#adb5bd'; g.fillRect(x0 - S * 0.1, base - S * 0.9, S * 0.1, H);
  poly([[x1 - S * 3.4, fl + S], [x1 - S * 1.4, base + S * 1.2], [x1, base + S * 0.05], [x1 + 1, base - S * 1.08], [x1 + 3, H + 9], [x1 - S * 3.4, H + 9]], '#e6cf96');
}
function sky2(t, a, z) { const q = g.createLinearGradient(0, base - S * 1.2, 0, base); q.addColorStop(0, '#a9dcf5'); q.addColorStop(1, '#6fcdec'); g.fillStyle = q; g.fillRect(a, base - S * 1.2, z - a, S * 1.4); }
function fish(x, y, r, c, al = 1) { g.globalAlpha = al; g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * 1.2, r * 0.75, 0, 0, 7); g.fill(); poly([[x + r, y], [x + r * 2, y - r * 0.8], [x + r * 2, y + r * 0.8]], c); circ(x - r * 0.6, y - r * 0.15, r * 0.16, '#222'); g.globalAlpha = 1; }
function gate(x, word, c) {
  const a = X(x); if (a < -S * 3 || a > W + S * 3) return;
  const d = S * 0.32; for (const [dx, y] of [[d, -1.02], [-d, 0.5]]) { g.fillStyle = '#495057'; g.fillRect(a + dx - S * 0.08, base + y * S - S * 4.1, S * 0.16, S * 4.1); }
  poly([[a - d - S * 0.1, base - S * 3.65], [a + d + S * 0.1, base - S * 5.2], [a + d + S * 0.1, base - S * 4.35], [a - d - S * 0.1, base - S * 2.8]], c);
  const w = S * word.length * 0.62 + S; rr(a - w / 2, base - S * 4.6, w, S * 0.95, S * 0.18, c); g.fillStyle = '#fff'; g.font = `900 ${S * 0.62}px Outfit,Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, a, base - S * 4.1);
}
function finishGate() {
  const a = X(FIN); if (a < -S * 4 || a > W + S * 4) return;
  const n = 7, h = (S * 1.6) / n; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { g.fillStyle = (i + k) % 2 ? '#16181d' : '#fff'; const y = base - S * 1.05 + i * h, sl = (n - i) * S * 0.09; g.fillRect(a + k * S * 0.22 + sl - S * 0.6, y, S * 0.23, h + 1); }
  gate(FIN, 'FINISH', '#c00');
}

// ── 물건 ──
function things(t, rt, front) {
  const R = P.R, C = P.C;
  for (let i = 0; i < C.length; i++) {
    const o = C[i], a = X(o.x), w = (o.w || 0) * S; if (a + w < -S * 2) continue; if (a > W + S * 2) break;
    const gone = R.gone[i], dt = gone != null ? R.t - gone : -1;
    if (o.k === 'hurdle') {
      const c = o.h > 1.2 ? '#c00' : '#1c7ed6', fall = dt >= 0 ? Math.min(1, dt * 4) * 1.35 : 0;
      if (!front) { bar(a + S * 0.32, base - S * 0.9, o.h, c, fall); } else { bar(a - S * 0.12, base + S * 0.32, o.h, c, fall, true); }
    } else if (front) continue;
    else if (o.k === 'mud') { g.fillStyle = '#5b9bd5'; g.beginPath(); g.ellipse(a + w / 2, base - S * 0.22, w / 2 + S * 0.1, S * 0.62, 0, 0, 7); g.fill(); g.fillStyle = '#8fc4ee'; g.beginPath(); g.ellipse(a + w / 2 - S * 0.2, base - S * 0.32, w / 2 - S * 0.35, S * 0.38, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = S * 0.05; g.beginPath(); g.ellipse(a + w * 0.38, base - S * 0.35, w * 0.16, S * 0.1, 0, 3.4, 5.6); g.stroke(); }
    else if (o.k === 'pit') { const y0 = base - S * 1.08; poly([[a + S * 0.3, y0], [a + w + S * 0.2, y0], [a + w - S * 0.2, base + S * 0.62], [a - S * 0.2, base + S * 0.62]], '#6b4a2b'); poly([[a + S * 0.42, y0 + S * 0.22], [a + w + S * 0.05, y0 + S * 0.22], [a + w - S * 0.35, base + S * 0.62], [a - S * 0.02, base + S * 0.62]], '#3d2817'); g.fillStyle = '#5a9cc9'; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(a + w / 2, base + S * 0.22, w * 0.42, S * 0.28, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    else if (o.k === 'rock') { const y = base + S * 0.25, k = dt >= 0 ? 1 - Math.min(1, dt * 3) * 0.35 : 1, h = o.h * S * k; poly([[a - S * 0.25, y], [a - S * 0.05, y - h * 0.75], [a + w * 0.35, y - h * 1.22], [a + w * 0.85, y - h], [a + w + S * 0.3, y - h * 0.3], [a + w + S * 0.35, y]], '#868e96'); poly([[a - S * 0.05, y - h * 0.75], [a + w * 0.35, y - h * 1.22], [a + w * 0.5, y - h * 0.7], [a + w * 0.15, y - h * 0.35]], '#adb5bd'); poly([[a + w * 0.5, y - h * 0.7], [a + w * 0.85, y - h], [a + w + S * 0.3, y - h * 0.3], [a + w * 0.6, y]], '#6c757d'); }
    else if (o.k === 'log') { const r = S * 0.36, sh = dt >= 0 ? Math.min(1, dt * 3) * S * 0.5 : 0; for (const [dx, dy, n] of [[0.1, 0, 0], [0.88, 0, 1], [0.49, 0.64, 2]]) { const x = a + dx * S + (dt >= 0 ? (n - 1) * sh : 0), y = base - S * dy * (dt >= 0 ? 0.5 : 1) + S * 0.02; g.lineWidth = r * 2; g.strokeStyle = '#8a5a33'; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + S * 0.3, y - S * 0.85); g.lineTo(x, y); g.stroke(); circ(x, y, r, '#d9ab74'); g.strokeStyle = '#a87745'; g.lineWidth = S * 0.05; g.beginPath(); g.arc(x, y, r * 0.62, 0, 7); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.stroke(); } }
    else if (o.k === 'ramp') { const h = o.h * S, d = S * 0.5, y = base + S * 0.35, yb = base - S * 0.95; poly([[a + d, yb], [a + w + d, yb - h], [a + w + d, yb]], '#c78a4a'); poly([[a, y], [a + d, yb], [a + w + d, yb - h], [a + w, y - h]], '#f0b06a'); poly([[a, y], [a + w, y - h], [a + w, y]], '#b87333'); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = S * 0.12; g.lineCap = 'butt'; for (const k of [0.3, 0.55, 0.8]) { const mx = a + w * k + d * 0.5, my = (y + yb) / 2 - h * k; g.beginPath(); g.moveTo(mx - S * 0.32, my + S * 0.42); g.lineTo(mx + S * 0.12, my - S * 0.05); g.lineTo(mx + S * 0.16, my - S * 0.5); g.stroke(); } }
    else if (o.k === 'gate') coral(a, w, o, i, t, dt);
    else if (o.k === 'jelly') jelly(a, Y(jellyY(o, rt)), S * 0.62, t, dt);
    else if (o.k === 'ring') { if (dt > 0.35) continue; const k = dt >= 0 ? 1 + dt * 3 : 1, y = Y(o.y) + Math.sin(t * 3 + i) * S * 0.06; g.globalAlpha = dt >= 0 ? 1 - dt / 0.35 : 1; g.lineWidth = S * 0.2; g.strokeStyle = '#f08c00'; g.beginPath(); g.ellipse(a, y, S * (0.3 + 0.12 * Math.abs(Math.sin(t * 2 + i))) * k, S * 0.62 * k, 0, 0, 7); g.stroke(); g.lineWidth = S * 0.1; g.strokeStyle = '#ffe066'; g.stroke(); g.globalAlpha = 1; }
  }
}
function bar(x, y, h, c, fall, front) { // 허들 한 쪽(앞쪽이면 가로대까지)
  g.save(); g.translate(x, y); g.rotate(fall); g.fillStyle = '#495057'; g.fillRect(-S * 0.06, -h * S, S * 0.12, h * S); g.fillRect(-S * 0.42, -S * 0.08, S * 0.5, S * 0.1); g.restore();
  if (front) { const sx = -Math.sin(-fall) * h * S, cy = Math.cos(fall) * h * S, dx = S * 0.44, dy = -S * 1.22, th = S * 0.3 * Math.max(0.35, Math.cos(fall)); poly([[x + sx, y - cy], [x + sx + dx, y - cy + dy], [x + sx + dx, y - cy + dy + th], [x + sx, y - cy + th]], '#fff'); for (const k of [0, 0.4, 0.8]) poly([[x + sx + dx * k, y - cy + dy * k], [x + sx + dx * (k + 0.2), y - cy + dy * (k + 0.2)], [x + sx + dx * (k + 0.2), y - cy + dy * (k + 0.2) + th], [x + sx + dx * k, y - cy + dy * k + th]], c); }
}
function coral(a, w, o, i, t, dt) {
  const c = ['#ff6b81', '#ff922b', '#b46cf2'][i % 3], d = ['#d9455c', '#d9730f', '#8f45d1'][i % 3], top = Y(o.y + o.g / 2), bot = Y(o.y - o.g / 2), fl = Y(FLOOR - 0.6), sk = dt >= 0 && dt < 0.4 ? Math.sin(dt * 50) * S * 0.06 : 0;
  const col = (y0, y1, up) => { rr(a + sk, Math.min(y0, y1), w, Math.abs(y1 - y0), S * 0.3, c); g.fillStyle = d; g.fillRect(a + sk + w * 0.68, Math.min(y0, y1) + S * 0.2, w * 0.2, Math.max(0, Math.abs(y1 - y0) - S * 0.4)); for (let k = 0; k < 9; k++) { const y = y1 + (y0 - y1) * (k / 9); if ((y - y1) * up < 0) continue; circ(a + sk + w * (0.2 + hsh(i * 7 + k) * 0.45), y + up * S * 0.25, S * 0.07, 'rgba(255,255,255,.65)'); } for (const [k, r] of [[-0.05, 0.3], [0.5, 0.42], [1.05, 0.3]]) circ(a + sk + w * k, y1 + up * S * 0.14, S * r, c); circ(a + sk + w * 0.4, y1 + up * S * 0.05, S * 0.1, 'rgba(255,255,255,.5)'); };
  col(fl, bot, 1); col(base + S * 0.1, top, -1);
}
function jelly(x, y, r, t, dt) {
  const p = 1 + Math.sin(t * 3) * 0.1; g.globalAlpha = 0.92; g.strokeStyle = '#ff9ed2'; g.lineWidth = r * 0.16; g.lineCap = 'round';
  for (const k of [-0.6, -0.2, 0.2, 0.6]) { g.beginPath(); g.moveTo(x + k * r, y); for (let j = 1; j <= 5; j++) g.lineTo(x + k * r + Math.sin(t * 4 + j * 1.1 + k * 3) * r * 0.16, y + j * r * 0.32); g.stroke(); }
  g.fillStyle = dt >= 0 && dt < 0.5 ? '#fff' : '#ff77bd'; g.beginPath(); g.ellipse(x, y, r * p, r / p, 0, Math.PI, 0); g.quadraticCurveTo(x, y + r * 0.35, x - r * p, y); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.5, r * 0.22, r * 0.13, -0.5, 0, 7); g.fill(); circ(x - r * 0.3, y - r * 0.15, r * 0.1, '#5c1a3f'); circ(x + r * 0.3, y - r * 0.15, r * 0.1, '#5c1a3f'); g.globalAlpha = 1;
}

// ── 선수: 몸은 만화, 머리는 캠 ──
const HR = 0.74; // 머리 반지름
const limb = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w * S; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a * S, -b * S) : g.moveTo(a * S, -b * S))); g.stroke(); };
const joint = (x, y, a, l) => [x + Math.sin(a) * l, y - Math.cos(a) * l]; // 아래로 매달린 뼈
const SKIN = '#f2c49b', SKIN2 = '#dba67c', PANT = '#2b2f36';
function man(o, k) { // o = { u, x, y, seg, ph(발 구르는 각), air, stun, done, vx }, k = 뒤로 물러난 줄
  const u = o.u, c = COL[k.i % COL.length], me = u === A.me.uid, t = k.t, sc = 1 - k.l * 0.035, sx = X(o.x) + k.l * S * 0.36, swim = o.seg === 1 && !o.done;
  const sy = Y(o.y) - (swim ? k.l * S * 0.06 : k.l * S * 0.2);
  if (sx < -S * 3 || sx > W + S * 3) return;
  if (!swim) { g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.ellipse(sx, base - k.l * S * 0.2 + S * 0.05, S * 0.62 * sc * Math.max(0.5, 1 - o.y * 0.12), S * 0.13, 0, 0, 7); g.fill(); }
  g.save(); g.translate(sx, sy); g.scale(sc, sc); if (!me && !o.done) g.globalAlpha = 0.93;
  if (o.stun > 0 && !swim) g.rotate(Math.sin(t * 24) * 0.09);
  const a = Math.sin(o.ph), b = Math.sin(o.ph + Math.PI); let hx = 0.12, hy = 1.92;
  if (swim) { // 자유형: 몸을 눕히고 머리가 앞
    g.rotate(Math.max(-0.45, Math.min(0.45, -(o.vy || 0) * 0.07))); hx = 0.72; hy = 0.12;
    const f = Math.sin(o.ph * 2) * 0.16; limb([[-0.55, 0], [-1.05, f], [-1.42, f * 1.6]], 0.2, SKIN2); limb([[-0.55, -0.05], [-1.05, -f], [-1.42, -f * 1.6]], 0.2, SKIN); limb([[-1.42, f * 1.6], [-1.78, f * 2.6]], 0.16, '#ffd43b'); limb([[-1.42, -f * 1.6], [-1.78, -f * 2.6]], 0.16, '#ffd43b');
    limb([[-0.5, -0.02], [-0.3, 0]], 0.44, PANT); limb([[-0.2, 0.02], [0.18, 0.05]], 0.46, c);
    const ar = o.ph * 1.0; limb([[0.2, 0.05], [0.2 + Math.cos(ar + Math.PI) * 0.85, 0.05 + Math.sin(ar + Math.PI) * 0.62]], 0.17, SKIN2); k.arm = () => limb([[0.2, 0.0], [0.2 + Math.cos(ar) * 0.85, Math.sin(ar) * 0.62]], 0.18, SKIN);
  } else if (o.seg === 2 && !o.done) { // 자전거
    const tilt = o.air ? Math.max(-0.3, Math.min(0.35, -(o.vy || 0) * 0.028)) : o.tilt || 0; g.rotate(tilt); const wr = 0.44, r1 = [-0.72, wr], r2 = [0.78, wr], bb = [-0.05, 0.42], seat = [-0.35, 1.04], bar0 = [0.55, 1.12];
    for (const [wx, wy] of [r1, r2]) { g.strokeStyle = '#212529'; g.lineWidth = S * 0.1; g.beginPath(); g.arc(wx * S, -wy * S, wr * S * 0.9, 0, 7); g.stroke(); g.strokeStyle = '#adb5bd'; g.lineWidth = S * 0.025; for (let j = 0; j < 4; j++) { const q = o.ph * 1.5 + j * 0.785; g.beginPath(); g.moveTo((wx - Math.cos(q) * wr * 0.85) * S, (-wy - Math.sin(q) * wr * 0.85) * S); g.lineTo((wx + Math.cos(q) * wr * 0.85) * S, (-wy + Math.sin(q) * wr * 0.85) * S); g.stroke(); } }
    const foot = (q) => [bb[0] + Math.cos(q) * 0.2, bb[1] - Math.sin(q) * 0.2], hip = [-0.32, 1.12], leg = (q, col) => { const f = foot(q), dx = f[0] - hip[0], dy = f[1] - hip[1], d = Math.min(1.02, Math.hypot(dx, dy)), h = Math.sqrt(Math.max(0, 0.52 * 0.52 - (d / 2) ** 2)), kx = hip[0] + dx / 2 - (dy / d) * h, ky = hip[1] + dy / 2 + (dx / d) * h; limb([hip, [kx, ky], f], 0.19, col); limb([f, [f[0] + 0.16, f[1] - 0.02]], 0.15, '#fff'); };
    leg(o.ph + Math.PI, SKIN2); limb([r1, bb, seat, r1], 0.075, c); limb([seat, [0.5, 0.98], bb], 0.075, c); limb([[0.5, 0.98], r2], 0.075, '#868e96'); limb([[0.5, 0.98], bar0, [0.68, 1.1]], 0.075, '#343a40'); limb([[-0.5, 1.07], [-0.2, 1.07]], 0.11, '#343a40'); leg(o.ph, SKIN);
    limb([hip, [-0.22, 1.2]], 0.44, PANT); limb([[-0.2, 1.24], [0.08, 1.56]], 0.46, c); limb([[0.1, 1.56], [0.32, 1.26], [0.64, 1.12]], 0.16, SKIN); hx = 0.34; hy = 2.12;
  } else {
    const run = Math.min(1, o.vx / 6), air = o.air, bobY = o.done ? 0 : Math.abs(Math.cos(o.ph)) * 0.09 * run, hip = [0, 0.8 + bobY];
    const leg = (q, col) => { let th = q * 0.95 * run, kn = Math.max(0, -Math.cos(Math.asin(Math.max(-1, Math.min(1, q))) + (q === a ? o.ph : o.ph + Math.PI) * 0)) * 0; kn = (0.25 + Math.max(0, -q) * 1.15) * run; if (air) { th = q === a ? 1.15 : -0.75; kn = q === a ? 0.5 : 0.9; } const n = joint(hip[0], hip[1], th, 0.42), f = joint(n[0], n[1], th - kn, 0.4); limb([hip, n, f], 0.2, col); limb([f, [f[0] + 0.18, f[1] + 0.01]], 0.17, '#fff'); limb([[f[0] - 0.02, f[1] - 0.07], [f[0] + 0.2, f[1] - 0.06]], 0.06, c); };
    const arm = (q, col) => { const s0 = [0.02, 1.34 + bobY]; if (o.done) { const w = Math.sin(t * 9 + (q === a ? 0 : 1)) * 0.2; limb([s0, [q === a ? 0.52 : -0.5, 1.6], [(q === a ? 0.72 : -0.7) + w * 0.4, 2.25]], 0.17, col); return; } const th = air ? (q === a ? -1.3 : 1.9) : q * 1.0 * run, n = joint(s0[0], s0[1], th, 0.34), f = joint(n[0], n[1], th + 1.35, 0.32); limb([s0, n, f], 0.17, col); };
    arm(a, SKIN2); leg(b, SKIN2); leg(a, SKIN); limb([hip, [0.03, 0.96 + bobY]], 0.44, PANT); limb([[0.03, 1.02 + bobY], [0.06, 1.34 + bobY]], 0.48, c); g.fillStyle = '#fff'; g.font = `900 ${S * 0.3}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.i + 1, 0.05 * S, -(1.2 + bobY) * S); arm(b, SKIN); hy += bobY;
  }
  // 머리
  const r = HR * S, cx = hx * S, cy = -hy * S; g.rotate(0);
  circ(cx, cy, r + S * 0.09, me ? '#fff' : c); if (me) { g.strokeStyle = c; g.lineWidth = S * 0.09; g.beginPath(); g.arc(cx, cy, r + S * 0.09, 0, 7); g.stroke(); }
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); g.drawImage(head(u, k.now), cx - r, cy - r, r * 2, r * 2); g.restore();
  hat(o.done ? 3 : o.seg, cx, cy, r, c); if (k.arm) { k.arm(); k.arm = null; }
  if (o.stun > 0) for (let j = 0; j < 3; j++) { const q = t * 6 + j * 2.1; star(cx + Math.cos(q) * r * 1.15, cy - r * 0.9 + Math.sin(q) * r * 0.3, S * 0.16); }
  g.restore();
  if (!me) { const nx = sx + hx * S; if (k.tags.some((q) => Math.abs(q - nx) < S * 1.5)) return; k.tags.push(nx); const nm = String(names[u] || A.nameOf(u)).slice(0, 10), f = Math.max(10, S * 0.32); g.font = `700 ${f}px Inter,"Asta Sans",sans-serif`; const w = g.measureText(nm).width + f, ny = sy - (swim ? 1.35 : o.seg === 2 && !o.done ? 3.35 : 3.1) * S * sc; rr(sx + hx * S - w / 2, ny - f * 0.75, w, f * 1.5, f * 0.75, 'rgba(255,255,255,.9)'); g.fillStyle = '#16181d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, sx + hx * S, ny + 1); }
}
function star(x, y, r) { g.fillStyle = '#ffd43b'; g.strokeStyle = '#e67700'; g.lineWidth = r * 0.2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); g.stroke(); }
// 얼굴을 가리지 않게 이마 위로만: 달리기 머리띠·수영 모자와 물안경 끈·자전거 헬멧
function hat(seg, x, y, r, c) {
  g.save(); g.translate(x, y);
  if (seg === 1) { g.beginPath(); g.arc(0, 0, r * 1.04, Math.PI * 1.1, Math.PI * 1.9); g.quadraticCurveTo(0, -r * 0.62, Math.cos(Math.PI * 1.1) * r * 1.04, Math.sin(Math.PI * 1.1) * r * 1.04); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = r * 0.08; g.beginPath(); g.arc(0, 0, r * 0.9, Math.PI * 1.3, Math.PI * 1.5); g.stroke(); }
  else if (seg === 2) { g.beginPath(); g.ellipse(0, -r * 0.42, r * 1.14, r * 0.86, 0, Math.PI, 0); g.quadraticCurveTo(0, -r * 0.62, -r * 1.14, -r * 0.42); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = r * 0.13; g.lineCap = 'round'; for (const q of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(q * r, -r * 0.82); g.lineTo(q * r * 0.8, -r * 1.12); g.stroke(); } }
  else { g.beginPath(); g.arc(0, 0, r * 1.05, Math.PI * 1.17, Math.PI * 1.83); g.arc(0, 0, r * 0.86, Math.PI * 1.79, Math.PI * 1.21, true); g.closePath(); g.save(); g.fillStyle = c; g.translate(0, -r * 0.0); g.fill(); g.restore(); poly([[-r * 0.86, -r * 0.55], [-r * 1.4, -r * 0.75], [-r * 1.3, -r * 0.45]], c); poly([[-r * 0.86, -r * 0.5], [-r * 1.35, -r * 0.3], [-r * 1.12, -r * 0.18]], c); }
  g.restore();
}

// ── 입자 ──
const puff = (x, y, n, c, o = {}) => { for (let i = 0; i < n && parts.length < 160; i++) parts.push({ x: x + (Math.random() - 0.5) * (o.sp || 0.4), y, vx: (Math.random() - 0.5) * (o.vx || 3) + (o.bx || 0), vy: Math.random() * (o.vy || 3), t: 0, life: (o.life || 0.6) * (0.6 + Math.random() * 0.6), r: (o.r || 0.14) * (0.6 + Math.random() * 0.8), c, g: o.g ?? 8 }); };
function drawParts(dt) { for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.life) { parts.splice(i, 1); continue; } p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = 1 - p.t / p.life; circ(X(p.x), Y(p.y), p.r * S, p.c); } g.globalAlpha = 1; }
function events(R) {
  for (const e of R.ev.splice(0)) {
    if (e === 'jump' || e === 'jump2') { sound.jump(e === 'jump2'); puff(R.x, 0.05, 5, '#fff', { vy: 1.5 }); } else if (e === 'land') puff(R.x, 0.05, 4, R.seg === 2 ? '#d9b98a' : '#f3c4b8', { vy: 1.4 });
    else if (e === 'stroke') { sound.stroke(); puff(R.x - 1, R.y, 4, 'rgba(255,255,255,.8)', { g: -5, vy: 1, vx: 1.5, r: 0.12, life: 0.9 }); } else if (e === 'ring') { sound.ring(); puff(R.x, R.y + 0.8, 12, '#ffd43b', { vx: 8, vy: 5 }); } else if (e === 'ramp') sound.swish();
    else if (e === 'dash') { sound.step(Math.floor(R.t * 5) % 5); puff(R.x - 0.4, 0.05, 2, '#f3c4b8', { vy: 2, bx: -3 }); } else if (e === 'mud') { sound.splash(0.5); puff(R.x, 0.1, 10, '#8fc4ee', { vx: 6, vy: 6 }); }
    else if (e === 'seg') { P.segAt = performance.now(); if (R.seg === 1) { sound.splash(1); puff(R.x, 0.1, 26, '#d5f1ff', { vx: 7, vy: 9, r: 0.2 }); } else sound.turn(); if (R.seg === 2) puff(R.x, 0.2, 14, '#d5f1ff', { vx: 6, vy: 6 }); } else if (e === 'fin') { sound.ok(); puff(R.x, 1.6, 30, '#ffd43b', { vx: 12, vy: 10, life: 1.2 }); } else { sound.bump(); P.shake = 0.35; puff(R.x + 0.5, R.y + 0.8, 8, e === 'pit' ? '#8a6238' : '#ffd43b', { vx: 7, vy: 5 }); if (navigator.vibrate) try { navigator.vibrate(40); } catch {} }
  }
}

// ── 위 줄: 코스 막대 위에 얼굴, 등수·시간 ──
function hud(list, rt, now) {
  const m = Math.max(14, W * 0.03), y = Math.max(24, H * 0.075), x0 = m + (W < 600 ? 4 : 10), x1 = W - m - Math.max(17, Math.min(30, H * 0.06)) * 3.1, w = x1 - x0, hgt = Math.max(7, H * 0.02), at = (x) => x0 + (Math.max(0, Math.min(FIN, x)) / FIN) * w;
  rr(x0 - 3, y - hgt / 2 - 3, w + 6, hgt + 6, hgt, 'rgba(255,255,255,.92)');
  g.save(); g.beginPath(); g.roundRect(x0, y - hgt / 2, w, hgt, hgt / 2); g.clip(); [[0, END[0], '#e8795f'], [END[0], END[1], '#3fa9dc'], [END[1], END[2], '#79bf62'], [END[2], FIN, '#c00']].forEach(([a, b, c]) => { g.fillStyle = c; g.fillRect(at(a), y - hgt, at(b) - at(a) + 1, hgt * 2); }); g.restore();
  const r = Math.max(10, Math.min(17, H * 0.034));
  for (const o of list.slice().reverse()) { const x = at(o.x), c = COL[o.i % COL.length], q = o.u === A.me.uid ? r * 1.25 : r; circ(x, y, q + 2.5, c); g.save(); g.beginPath(); g.arc(x, y, q, 0, 7); g.clip(); g.drawImage(head(o.u, now), x - q, y - q, q * 2, q * 2); g.restore(); }
  const f = Math.max(17, Math.min(30, H * 0.06)); g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = `800 ${f}px Inter,sans-serif`; g.lineWidth = f * 0.22; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.95)'; const T = fmt(P.R && P.R.done ? P.R.done : Math.max(0, rt * 1000)); g.strokeText(T, W - m, y); g.fillStyle = '#16181d'; g.fillText(T, W - m, y);
  if (list.length > 1 && P.R) { const n = place(list) + 1, F = f * 1.9; g.textAlign = 'left'; g.font = `900 ${F}px Inter,"Asta Sans",sans-serif`; g.lineWidth = F * 0.16; const s = tr(`${n}위`, `#${n}`); g.strokeText(s, m, y + r + F * 0.85); g.fillStyle = n === 1 ? '#c00' : '#16181d'; g.fillText(s, m, y + r + F * 0.85); }
}
const place = (list) => { const me = list.find((o) => o.u === A.me.uid), f = pubS.fin; if (!me) return 0; const mine = P.R.done; return list.filter((o) => o !== me && (mine ? f[o.u] && f[o.u] < mine : f[o.u] || o.x > me.x)).length; };
const fmt = (ms) => { const s = ms / 1000; return s < 60 ? s.toFixed(1) : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
function big(t, y, size, c = '#fff', sc = 1) { g.save(); g.translate(W / 2, y); g.scale(sc, sc); g.font = `900 ${size}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * 0.16; g.strokeStyle = '#16181d'; g.strokeText(t, 0, 0); g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); }

// ── 매 프레임 ──
let lastT = 0, cnt = '';
function posOf(u, rt) { // 남의 자리: 0.15초 전
  const l = P.net.get(u); if (!l || !l.length) return null; const t = rt * 1000 - 150, z = l[l.length - 1];
  if (t >= z.t) { const d = Math.min(0.35, (t - z.t) / 1000); return { x: z.x + z.v * d, y: z.y, vx: z.v, s: z.s }; }
  for (let i = l.length - 1; i > 0; i--) if (l[i - 1].t <= t) { const a = l[i - 1], b = l[i], k = (t - a.t) / Math.max(1, b.t - a.t); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, vx: b.v, vy: ((b.y - a.y) / Math.max(1, b.t - a.t)) * 1000, s: b.s }; }
  return { x: l[0].x, y: l[0].y, vx: l[0].v, s: l[0].s };
}
const segAt = (x) => (x < END[0] ? 0 : x < END[1] ? 1 : x < END[2] ? 2 : 3);
function sim(rt) { // rt(초)까지 걸음을 채운다. 탭이 숨어 있던 동안은 아무것도 안 누른 것으로
  const R = P.R; if (!R) return; let n = Math.min(12000, Math.floor(rt / DT) - P.n);
  for (; n > 0; n--) { const tap = inp.taps > 0; if (tap) inp.taps--; step(R, P.C, tap, inp.hold.size > 0); P.n++; }
}
function frame() {
  raf = 0; if (!P || !pubS) return; raf = requestAnimationFrame(frame);
  const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000), t = now / 1000; lastT = now;
  const rt = (Date.now() - P.t0) / 1000, racing = pubS.ph === 'race' && !over;
  if (rt >= 0 && !P.go) { P.go = true; inp.taps = 0; sound.whistle(); }
  if (rt < 0) inp.taps = 0; else if (racing) sim(rt);
  for (const B of P.bots.values()) if (rt > 0) { let n = Math.min(12000, Math.floor(rt / DT) - B.n); for (; n > 0; n--) { botStep(B, P.C); B.R.ev.length = 0; B.n++; } }
  const R = P.R;
  if (R && racing) {
    const w = Date.now();
    if (w - P.sentAt > 82) { P.sentAt = w; A.call.broadcast({ t: 'irp', r: P.id, q: Math.round(R.t * 1000), x: +R.x.toFixed(2), y: +(R.y || (R.on ? rampY(R.x, P.C) : 0)).toFixed(2), v: +R.vx.toFixed(1), s: (R.stun > 0 ? 1 : 0) | (R.on ? 0 : 2) | (R.done ? 4 : 0) }); }
    if (w - P.atAt > 1000) { P.atAt = w; A.games.send({ a: 'at', r: P.id, v: Math.round(R.x) }); }
    if (R.done && w - P.finAt > 1500 && !pubS.fin[A.me.uid]) { P.finAt = w; A.games.send({ a: 'fin', r: P.id, v: R.done }); }
  }
  if (!cv.isConnected || !W) { if (R) R.ev.length = 0; return; }
  // 선수 목록
  const list = pubS.order.map((u, i) => {
    const o = { u, i, x: 0, y: 0, vx: 0, vy: 0, seg: 0, air: false, stun: 0, done: false }, r = u === A.me.uid ? R : P.bots.get(u)?.R;
    if (r) Object.assign(o, { x: r.x, y: r.y, vx: r.vx, vy: r.vy, seg: r.done ? 3 : r.seg, air: !r.on, stun: r.stun, done: !!r.done });
    else { const q = posOf(u, rt); if (q) Object.assign(o, { x: q.x, y: q.y, vx: q.vx, vy: q.vy || 0, seg: segAt(q.x), air: !!(q.s & 2), stun: q.s & 1, done: !!(q.s & 4) }); }
    if (!o.air && o.seg === 2) { const y = rampY(o.x, P.C); if (y > 0) { o.y = y; o.tilt = -0.42; } }
    o.gone = pubS.gone.includes(u);
    const ph = (P.ph[u] ||= Math.random() * 6); P.ph[u] = ph + (o.seg === 1 ? 5.5 : (o.air && o.seg !== 2 ? 0 : o.vx) * (o.seg === 2 ? 0.75 : 1.35)) * dt; o.ph = P.ph[u];
    return o;
  }).filter((o) => !o.gone);
  if (R) events(R);
  // 카메라: 나(구경이면 맨 앞 사람)를 왼쪽에
  const lead = list.find((o) => o.u === A.me.uid) || list.slice().sort((a, b) => b.x - a.x)[0]; if (!lead) return;
  const nar = W < 600, wide = lead.seg === 2 ? (nar ? 15 : 21) : nar ? 12 : 17, wantS = Math.min(H / 8.6, W / wide); S = P.s ? P.s + (wantS - P.s) * Math.min(1, dt * 2.4) : wantS; P.s = S;
  const sea = lead.seg === 1 && !lead.done ? 1 : 0; P.sea += (sea - P.sea) * Math.min(1, dt * 4); const by = H * 0.8, sy = Math.max(H * 0.22, H - S * 6.3);
  const up = Math.max(0, lead.y - 1.6) * (1 - P.sea); P.up += (up - P.up) * Math.min(1, dt * 7);
  P.shake = Math.max(0, P.shake - dt); base = by + (sy - by) * P.sea + P.up * S * 0.55 + (P.shake ? Math.sin(t * 70) * P.shake * S * 0.35 : 0); camX = lead.x - (W / S) * (nar ? 0.2 : 0.24);
  const d = P.dpr; g.setTransform(d, 0, 0, d, 0, 0); sky(t); back(t); ground(t); things(t, Math.max(0, R ? R.t : rt), false);
  const L = list.filter((o) => o !== lead); L.forEach((o, i) => { o.l = L.length - i; }); lead.l = 0;
  const tags = []; for (const o of [...L, lead]) man(o, { i: o.i, l: Math.min(6, o.l), t, now, tags });
  things(t, 0, true); drawParts(dt);
  if (R && R.boost > 0) { g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const y = H * (0.2 + hsh(i) * 0.65), x = W - ((t * (900 + hsh(i + 3) * 700) + i * 157) % (W + 200)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 70 + hsh(i) * 60, y); g.stroke(); } }
  hud(list.map((o) => ({ u: o.u, i: o.i, x: o.x })).sort((a, b) => (a.u === A.me.uid ? -1 : b.u === A.me.uid ? 1 : b.x - a.x)), rt, now);
  // 가운데 글자
  const F = Math.min(W * 0.16, H * 0.24);
  if (rt < 0) { const n = Math.ceil(-rt); if (n <= 3) { big(n, H * 0.45, F * 1.3, '#ffd43b', 1 + 0.35 * (-rt - n + 1)); } else big(tr('철인 3종', 'Triathlon'), H * 0.42, F * 0.8); const c = `c${n}`; if (cnt !== c) { cnt = c; if (n <= 3) sound.tick(true, true); } }
  else if (rt < 0.9) big(tr('출발!', 'Go!'), H * 0.42, F, '#fff', 1 + Math.max(0, 0.25 - rt));
  else if (R && R.done) big(list.length > 1 ? tr(`${place(list) + 1}위 골인!`, `Finished #${place(list) + 1}!`) : tr('골인!', 'Finished!'), H * 0.4, F * 0.8, '#ffd43b');
  else if (P.segAt && now - P.segAt < 1500) { const q = (now - P.segAt) / 1000; g.globalAlpha = Math.min(1, (1.5 - q) * 3); big(R.seg === 3 ? tr('연타!!!', 'Mash!!!') : `${SEG[R.seg]}!`, H * 0.38, F * (R.seg === 3 ? 1.05 : 0.8), R.seg === 3 ? '#ffd43b' : '#fff', 1 + Math.max(0, 0.3 - q)); g.globalAlpha = 1; }
  paintPad(rt);
}
let padK = '';
function paintPad(rt) {
  const R = P.R, s = !R ? 'w' : R.done ? 'd' : `${R.seg}`, k = s + (rt < 0);
  if (k === padK) return; padK = k; pad.dataset.s = s;
  padT.textContent = !R ? tr('구경 중', 'Watching') : R.done ? tr('골인!', 'Finished!') : [tr('점프', 'Jump'), tr('헤엄', 'Swim'), tr('점프', 'Jump'), tr('연타!', 'Mash!')][R.seg];
  padS.textContent = !R || R.done ? '' : rt < 0 ? tr('여기를 누르면 뛰어올라요 · 공중에서 한 번 더', 'Tap here to jump · tap again in the air') : [tr('공중에서 한 번 더 누르면 2단 점프', 'Tap again in the air to double jump'), tr('누를 때마다 위로, 놓으면 가라앉아요', 'Tap to rise, let go to sink'), tr('바위와 구덩이를 뛰어넘어요', 'Jump over rocks and pits'), tr('빨리 누를수록 빨라져요', 'The faster you tap, the faster you go')][R.seg];
}
// 캔버스 높이: 무대에 남는 높이에서 누르는 자리(아래)를 남기고
function fit() {
  const st = node.closest('.stage'); if (!st || over) return;
  const w = cvBox.clientWidth, room = Math.max(330, st.clientHeight - (node.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 66), h = Math.round(Math.min(w * (w < 600 ? 1.02 : 0.56), room * (w < 600 ? 0.7 : 0.8))), d = Math.min(w < 600 ? 2 : 1.75, devicePixelRatio || 1);
  node.style.height = `${room}px`; if (!w || (W === w && H === h && P.dpr === d)) { P.dpr = d; return; }
  W = w; H = h; P.dpr = d; cvBox.style.height = `${h}px`; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
}

let camId = '';
export function mount(root, p) {
  const s = p && p.game === 'iron' && p.s ? p.s : null, slot = root && root.querySelector('.ir-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  mounted = !!slot;
  if (!s) { if (P) { P = null; pubS = null; W = 0; parts.length = 0; dropHeads(); inp.hold.clear(); } return; }
  pubS = s; names = p.names || {}; over = p.phase === 'over';
  if (!P || P.id !== s.id) {
    P = { id: s.id, C: course(s.id), R: s.order.includes(A.me.uid) ? runner() : null, n: 0, bots: new Map(s.order.filter(isBot).map((u) => [u, Object.assign(botOf(s.id, u), { n: 0 })])), net: new Map(), ph: {}, t0: 0, sentAt: 0, atAt: 0, finAt: 0, sea: 0, up: 0, shake: 0, s: 0, dpr: 1, go: false, segAt: 0 };
    parts.length = 0; padK = ''; cnt = ''; inp.taps = 0; W = 0;
  }
  // 출발 시각: 받을 때마다 조금 늦게 온 만큼 커지므로 가장 이른 값
  if (!over && s.until) { const t0 = s.ph === 'count' ? s.until : s.until - MAX; if (!P.t0 || t0 < P.t0) P.t0 = t0; }
  // 캠이 꺼져 있으면 시작할 때 한 번 켬(얼굴이 선수 머리가 됨)
  if (!over && camId !== s.id && P.R) { camId = s.id; if (!A.call.S.cam) A.call.toggleCam().catch(() => {}); }
  cvBox.hidden = pad.hidden = over; endEl.hidden = !over; node.classList.toggle('over', over);
  if (over) {
    node.style.height = '';
    const k = JSON.stringify(s.fin) + s.id; if (endEl.dataset.k !== k) { endEl.dataset.k = k; endEl.innerHTML = `<div class="dr-card dr-rank">${rank(s).map((u, i) => `<div${s.fin[u] && s.fin[u] === s.fin[rank(s)[0]] ? ' class="win"' : ''}><span>${i + 1}</span><b>${esc(names[u] || A.nameOf(u))}</b><i>${s.fin[u] ? fmt(s.fin[u]) : `${Math.round(((s.pos[u] || 0) / FIN) * 100)}%`}</i></div>`).join('')}</div>`; }
    return;
  }
  if (mounted) fit();
  if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
}
export const ironState = () => P; // 테스트용
