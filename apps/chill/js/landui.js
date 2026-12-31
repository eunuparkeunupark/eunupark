// 땅따먹기(js/games/land.js) 화면: 땅 전체를 캔버스 한 장에, 사람은 캠 얼굴(꺼져 있으면 프사·이름 첫 글자) 동그라미.
// 캔버스 아래 남는 자리(.ld-pad)가 조이스틱: 아무 데나 누르면 그 자리에 조이스틱이 오고 끄는 쪽으로 간다. PC 는 WASD·방향키, 또는 판 위를 끌기(조이스틱은 누른 자리에만 잠깐, 판이 아래까지 참).
// 내 자리는 여기서 바로 움직이고 칠해 보이며(0.2초마다 오는 호스트의 땅이 맞는 값), 남은 0.12초 늦춘 자리로 이어 그린다.
import { esc } from './util.js';
import { L } from './i18n.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { N, V, move, line, count, unpack, spot } from './games/land.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initLand(o) { A = o; }
const isBot = (u) => String(u).startsWith('bot:');
const COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00', '#9c36b5', '#0ca678', '#f06595', '#5c7cfa', '#94d82d', '#a0643c'];
const node = document.createElement('div'); node.className = 'ld';
node.innerHTML = '<div class="ld-top"><b class="ld-me"></b><div class="ld-bar"></div><b class="dr-sec"></b></div><div class="ld-cv"><canvas></canvas></div><div class="ld-pad"><div class="ld-j"><i></i></div></div><div class="ir-end" hidden></div>';
const q = (s) => node.querySelector(s), top = q('.ld-top'), meEl = q('.ld-me'), barEl = q('.ld-bar'), secEl = q('.dr-sec'), box = q('.ld-cv'), cv = q('canvas'), g = cv.getContext('2d'), pad = q('.ld-pad'), joy = q('.ld-j'), knob = joy.firstChild, endEl = q('.ir-end');

let P = null, names = {}, over = false, mounted = false, raf = 0, lastT = 0, W = 0, D = 1;
const { head, dropHeads } = makeHeads(() => A, () => names);
const fine = matchMedia('(hover:hover) and (pointer:fine)');
const setT = (el, t) => { if (el.textContent !== t) el.textContent = t; };

// ── 조이스틱·키 ──
const J = { id: null, cx: 0, cy: 0, x: 0, y: 0 }, held = new Set();
const KEY = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const rad = () => joy.offsetWidth / 2 || 60;
function stick(e) { const r = rad(), dx = e.clientX - J.cx, dy = e.clientY - J.cy, d = Math.hypot(dx, dy), k = d > r ? r / d : 1; J.x = d < r * 0.14 ? 0 : dx / d; J.y = d < r * 0.14 ? 0 : dy / d; knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; }
function drop() { J.id = null; J.x = J.y = 0; knob.style.transform = joy.style.transform = ''; pad.classList.remove('on'); }
pad.addEventListener('pointerdown', (e) => {
  if (over || J.id != null) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {}
  const b = pad.getBoundingClientRect(), r = rad(), c = (v, a, z) => (z < a ? (a + z) / 2 : Math.max(a, Math.min(z, v))); J.id = e.pointerId; J.cx = c(e.clientX, b.left + r + 4, b.right - r - 4); J.cy = c(e.clientY, b.top + r + 4, b.bottom - r - 4);
  joy.style.transform = `translate(${J.cx - b.left - b.width / 2}px,${J.cy - b.top - b.height / 2}px)`; pad.classList.add('on'); stick(e);
});
pad.addEventListener('pointermove', (e) => { if (e.pointerId === J.id) stick(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, (e) => { if (e.pointerId === J.id) drop(); });
pad.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { if (!KEY[e.code] || !mounted || over || !P || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); held.add(e.code); });
addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => { held.clear(); drop(); });
function dir() { let x = J.x, y = J.y; if (J.id == null) { for (const k of held) { x += KEY[k][0]; y += KEY[k][1]; } } const d = Math.hypot(x, y); return d > 0.01 ? [x / d, y / d] : [0, 0]; }

// ── 받기 ──
export function onLandData(uid, m) {
  if (!P || m.r !== P.id || uid === A.me.uid || !P.order.includes(uid)) return;
  const x = +m.x, y = +m.y; if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  put(uid, Math.max(0, Math.min(N, x)), Math.max(0, Math.min(N, y)));
  const G = A.games.st.G; if (G && G.phase === 'play' && G.game === 'land' && G.s && G.s.id === P.id) move(G.s, uid, x, y, Date.now());
}
function put(u, x, y) { let l = P.net.get(u); if (!l) P.net.set(u, l = []); l.push({ x, y, t: performance.now() }); if (l.length > 10) l.shift(); }
function at(u, now) {
  if (u === A.me.uid && P.me) return P.me;
  const l = P.net.get(u); if (!l || !l.length) return P.base[u];
  const t = now - (isBot(u) ? 230 : 120); let i = l.length - 1; while (i > 0 && l[i - 1].t > t) i--; const b = l[i], a = l[i - 1]; if (!a || t >= b.t) return b;
  const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

// ── 그리기 ──
const light = COL.map((c) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.round(v + (255 - v) * 0.42); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; });
function draw(now) {
  const s = cv.width / N; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#f1f1ec'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = 'rgba(0,0,0,.05)'; g.lineWidth = 1; g.beginPath(); for (let i = 4; i < N; i += 4) { const v = Math.round(i * s) + 0.5; g.moveTo(v, 0); g.lineTo(v, cv.height); g.moveTo(0, v); g.lineTo(cv.width, v); } g.stroke();
  const G = P.view; for (let y = 0; y < N; y++) for (let x = 0; x < N;) { const c = G[y * N + x]; let e = x + 1; while (e < N && G[y * N + e] === c) e++; if (c) { const a = Math.floor(x * s), b = Math.floor(y * s); g.fillStyle = light[c - 1]; g.fillRect(a, b, Math.floor(e * s) - a, Math.floor((y + 1) * s) - b); } x = e; }
  // 땅 경계선
  for (let c = 1; c <= P.order.length; c++) { g.strokeStyle = COL[c - 1]; g.lineWidth = Math.max(1.5, s * 0.16); g.beginPath(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (G[y * N + x] === c) { const X = x * s, Y = y * s; if (x && G[y * N + x - 1] !== c) { g.moveTo(X, Y); g.lineTo(X, Y + s); } if (y && G[(y - 1) * N + x] !== c) { g.moveTo(X, Y); g.lineTo(X + s, Y); } if (x < N - 1 && G[y * N + x + 1] !== c) { g.moveTo(X + s, Y); g.lineTo(X + s, Y + s); } if (y < N - 1 && G[(y + 1) * N + x] !== c) { g.moveTo(X, Y + s); g.lineTo(X + s, Y + s); } } g.stroke(); }
  const us = P.order.filter((u) => !P.gone.includes(u)).sort((a, b) => (a === A.me.uid) - (b === A.me.uid)), r = Math.max(13 * D, s * 1.45), f = Math.max(10 * D, r * 0.62);
  for (const u of us) {
    const p = at(u, now), c = COL[P.order.indexOf(u)], me = u === A.me.uid, X = Math.max(r, Math.min(cv.width - r, p.x * s)), Y = Math.max(r, Math.min(cv.width - r, p.y * s)), ring = r * 0.2;
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(X, Y + r * 0.95, r * 0.8, r * 0.26, 0, 0, 7); g.fill();
    if (me) { g.fillStyle = '#16181d'; g.beginPath(); g.arc(X, Y, r + ring * 0.75, 0, 7); g.fill(); }
    g.fillStyle = c; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(X, Y, r - ring, 0, 7); g.clip(); g.drawImage(head(u, now), X - r + ring, Y - r + ring, (r - ring) * 2, (r - ring) * 2); g.restore();
    if (!me) { const t = String(names[u] || A.nameOf(u)).slice(0, 8); g.font = `700 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width / 2, x = Math.max(w + 3, Math.min(cv.width - w - 3, X)), y = Y > cv.height - r - f * 1.6 ? Y - r - f * 0.8 : Y + r + f * 0.8; g.lineWidth = f * 0.32; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.strokeText(t, x, y); g.fillStyle = '#16181d'; g.fillText(t, x, y); }
  }
  if (P.ph === 'count') { const k = Math.min(3, Math.max(1, Math.ceil((P.until - Date.now()) / 1000))); g.font = `900 ${cv.width * 0.3}px Inter,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = cv.width * 0.03; g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.strokeText(k, cv.width / 2, cv.height / 2); g.fillStyle = '#16181d'; g.fillText(k, cv.width / 2, cv.height / 2); if (fine.matches) { const t = L('방향키나 WASD 로 움직여요', 'Move with arrow keys or WASD'); g.font = `700 ${cv.width * 0.036}px Inter,"Asta Sans",sans-serif`; g.lineWidth = cv.width * 0.012; g.strokeText(t, cv.width / 2, cv.height * 0.7); g.fillText(t, cv.width / 2, cv.height * 0.7); } if (P.cd !== k) { P.cd = k; sound.tick(k === 1, false); } }
}
function frame(t) {
  raf = 0; if (!P || over || !mounted) return; raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000)), now = performance.now(); lastT = t;
  if (P.ph === 'go' && P.me) {
    const [dx, dy] = dir();
    if (dx || dy) { const x = Math.max(0.6, Math.min(N - 0.6, P.me.x + dx * V * dt)), y = Math.max(0.6, Math.min(N - 0.6, P.me.y + dy * V * dt)); P.trail.push([P.me.x, P.me.y, x, y, Date.now()]); line(P.view, P.me.x, P.me.y, x, y, P.c); P.me.x = x; P.me.y = y; P.moved = true; }
    if (now - P.sentAt > 80 && (P.moved || now - P.sentAt > 600)) {
      P.sentAt = now; P.moved = false; const m = { t: 'ldp', r: P.id, x: +P.me.x.toFixed(2), y: +P.me.y.toFixed(2) }; A.call.broadcast(m);
      const G = A.games.st.G; if (G && G.phase === 'play' && G.game === 'land' && G.s && G.s.id === P.id) move(G.s, A.me.uid, m.x, m.y, Date.now());
    }
  }
  draw(now);
}
function fit() {
  const st = node.closest('.stage'); if (!st || over) return;
  const w = node.clientWidth, room = Math.max(320, st.clientHeight - (node.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 62);
  node.style.height = `${room}px`; const h = Math.floor(Math.min(w, fine.matches ? room - top.offsetHeight - 12 : (room - top.offsetHeight - 20) * (w < 600 ? 0.68 : 0.8))), d = Math.min(2, devicePixelRatio || 1); if (!w || (W === h && D === d)) return;
  W = h; D = d; box.style.width = box.style.height = `${h}px`; cv.width = cv.height = Math.round(h * d);
}
const pct = (n) => `${Math.round(n / (N * N) * 100)}%`;
export function mount(root, p) {
  const s = p && p.game === 'land' && p.s ? p.s : null, slot = root && root.querySelector('.ld-slot');
  if (slot && node.parentNode !== slot) { slot.appendChild(node); W = 0; }
  mounted = !!slot; if (!mounted) { held.clear(); if (J.id != null) drop(); }
  if (!s) { if (P) { P = null; dropHeads(); held.clear(); } return; }
  names = p.names || {}; over = p.phase === 'over'; const me = A.me.uid;
  if (!P || P.id !== s.id) { const i = s.order.indexOf(me); P = { id: s.id, order: s.order, c: i + 1, me: i >= 0 ? spot(i, s.order.length) : null, base: Object.fromEntries(s.order.map((u, k) => [u, spot(k, s.order.length)])), net: new Map(), trail: [], sentAt: 0, k: '', view: new Uint8Array(N * N) }; W = 0; }
  if (P.ph !== s.ph) { if (P.ph && s.ph === 'go') sound.whistle(); if (P.ph === 'go' && s.ph === 'end') sound.whistle(); P.ph = s.ph; }
  P.gone = s.gone; P.until = s.until;
  if (P.k !== `${p.seq}`) { // 새로 받은 땅 + 아직 호스트가 못 본 내 길(0.35초)
    P.k = `${p.seq}`; const v = unpack(s.g), now = Date.now(); P.trail = P.trail.filter((l) => now - l[4] < 350); if (!over && P.c) for (const l of P.trail) line(v, l[0], l[1], l[2], l[3], P.c); P.view = v;
    for (const [u, b] of Object.entries(s.b || {})) put(u, b[0], b[1]);
    const a = count(unpack(s.g), s.order.length), my = P.c ? a[P.c] : 0; if (P.my != null && my - P.my > 25 && s.ph === 'go') sound.ok(); P.my = my; P.n = a;
    setT(meEl, P.c ? pct(my) : ''); meEl.style.color = P.c ? COL[P.c - 1] : '';
    const h = s.order.map((u, i) => [u, i]).sort((x, y) => a[y[1] + 1] - a[x[1] + 1]).map(([, i]) => `<i style="width:${(a[i + 1] / (N * N) * 100).toFixed(1)}%;background:${COL[i]}"></i>`).join(''); if (barEl._h !== h) { barEl._h = h; barEl.innerHTML = h; }
  }
  setT(secEl, s.ph === 'go' ? String(Math.max(0, Math.ceil((s.until - Date.now()) / 1000))) : '');
  top.hidden = pad.hidden = over; endEl.hidden = !over; node.classList.toggle('over', over);
  if (over) {
    node.style.height = ''; const r = s.order.map((u, i) => [u, P.n[i + 1], i]).sort((x, y) => y[1] - x[1]), h = `<div class="dr-card dr-rank">${r.map(([u, n, i], k) => `<div${n && n === r[0][1] ? ' class="win"' : ''}><span>${k + 1}</span><b><i class="ld-dot" style="background:${COL[i]}"></i>${esc(names[u] || A.nameOf(u))}</b><i>${pct(n)}</i></div>`).join('')}</div>`;
    if (endEl._h !== h) { endEl._h = h; endEl.innerHTML = h; } if (mounted) { const w = Math.min(node.clientWidth, 360), d = Math.min(2, devicePixelRatio || 1); if (w && W !== -w) { W = -w; D = d; box.style.width = box.style.height = `${w}px`; cv.width = cv.height = Math.round(w * d); } draw(performance.now()); } return;
  }
  if (mounted) { fit(); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
}
export const landState = () => P; // 테스트용
