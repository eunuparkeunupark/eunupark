// 지렁이 게임(js/games/snake.js) 화면: 내 지렁이를 따라다니는 캔버스, 머리는 캠 얼굴(꺼져 있으면 프사·이름 첫 글자).
// 휴대폰은 캔버스 아래 왼쪽 조이스틱 + 오른쪽 '빨리' 버튼, PC 는 마우스 쪽으로 가고(누르고 있으면 빨리) WASD·방향키·스페이스도 된다.
// 내 지렁이는 여기서 바로 움직이고 'snp' 로 알린다. 남의 지렁이는 0.11초 늦춘 머리 자리를 이어 몸을 만든다. 내 머리가 화면에 보이는 남의 몸·벽에 닿으면 호스트에게 'die'.
import { esc } from './util.js';
import { L } from './i18n.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { V, VB, TURN, N0, SAFE, rad, len, trim, touch, wrap, move, foods } from './games/snake.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initSnake(o) { A = o; }
const isBot = (u) => String(u).startsWith('bot:');
const COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00', '#9c36b5', '#0ca678', '#f06595', '#5c7cfa', '#74b816', '#a0643c'];
const LIT = COL.map((c) => { const n = parseInt(c.slice(1), 16), f = (v) => Math.round(v + (255 - v) * 0.32); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; });
const FOOD = ['#ff6b6b', '#4dabf7', '#51cf66', '#ffa94d', '#cc5de8', '#20c997', '#f783ac', '#fcc419'];
const node = document.createElement('div'); node.className = 'ld sk';
node.innerHTML = `<div class="ld-top"><b class="ld-me"></b><span class="sk-ev"></span><b class="dr-sec"></b></div><div class="ld-cv"><canvas></canvas></div><div class="sk-ctl"><div class="ld-pad"><div class="ld-j"><i></i></div></div><button class="sk-b">${L('빨리', 'Boost')}</button></div><div class="ir-end" hidden></div>`;
const q = (s) => node.querySelector(s), top = q('.ld-top'), meEl = q('.ld-me'), evEl = q('.sk-ev'), secEl = q('.dr-sec'), box = q('.ld-cv'), cv = q('canvas'), g = cv.getContext('2d'), ctl = q('.sk-ctl'), pad = q('.ld-pad'), joy = q('.ld-j'), knob = joy.firstChild, bB = q('.sk-b'), endEl = q('.ir-end');

let P = null, names = {}, over = false, mounted = false, raf = 0, lastT = 0, W = 0, H = 0, D = 1;
const { head, dropHeads } = makeHeads(() => A, () => names);
const fine = matchMedia('(hover:hover) and (pointer:fine)');
const setT = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const nm = (u) => String(names[u] || A.nameOf(u));

// ── 조작: want = 가고 싶은 쪽(라디안, 없으면 그대로), fast = 빨리 ──
const J = { id: null, cx: 0, cy: 0, a: null }, held = new Set(), M = { a: null, down: false }; let bst = null;
const KEY = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const jr = () => joy.offsetWidth / 2 || 60;
function stick(e) { const r = jr(), dx = e.clientX - J.cx, dy = e.clientY - J.cy, d = Math.hypot(dx, dy), k = d > r ? r / d : 1; if (d > r * 0.16) J.a = Math.atan2(dy, dx); knob.style.transform = `translate(${dx * k}px,${dy * k}px)`; }
function drop() { J.id = null; knob.style.transform = joy.style.transform = ''; pad.classList.remove('on'); }
pad.addEventListener('pointerdown', (e) => {
  if (over || J.id != null) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {}
  const b = pad.getBoundingClientRect(), r = jr(), c = (v, a, z) => (z < a ? (a + z) / 2 : Math.max(a, Math.min(z, v))); J.id = e.pointerId; J.cx = c(e.clientX, b.left + r + 4, b.right - r - 4); J.cy = c(e.clientY, b.top + r + 4, b.bottom - r - 4);
  joy.style.transform = `translate(${J.cx - b.left - b.width / 2}px,${J.cy - b.top - b.height / 2}px)`; pad.classList.add('on'); stick(e);
});
pad.addEventListener('pointermove', (e) => { if (e.pointerId === J.id) stick(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) { pad.addEventListener(ev, (e) => { if (e.pointerId === J.id) drop(); }); bB.addEventListener(ev, (e) => { if (e.pointerId === bst) bst = null; }); }
bB.addEventListener('pointerdown', (e) => { e.preventDefault(); bst = e.pointerId; try { bB.setPointerCapture(e.pointerId); } catch {} });
for (const el of [pad, bB, cv]) el.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !P) return; const b = cv.getBoundingClientRect(), x = e.clientX - b.left - b.width / 2, y = e.clientY - b.top - b.height / 2; if (Math.hypot(x, y) > 8) M.a = Math.atan2(y, x); });
cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { M.down = true; e.preventDefault(); } }); addEventListener('pointerup', () => { M.down = false; });
addEventListener('keydown', (e) => { if ((!KEY[e.code] && e.code !== 'Space') || !mounted || over || !P || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); held.add(e.code); if (KEY[e.code]) M.a = null; });
addEventListener('keyup', (e) => held.delete(e.code)); addEventListener('blur', () => { held.clear(); M.down = false; bst = null; drop(); });
function want() {
  let x = 0, y = 0; for (const k of held) if (KEY[k]) { x += KEY[k][0]; y += KEY[k][1]; }
  if (x || y) return Math.atan2(y, x); if (J.id != null) return J.a; return M.a;
}
const fast = () => bst != null || M.down || held.has('Space');

// ── 받기 ──
export function onSnakeData(uid, m) {
  if (!P || m.r !== P.id || uid === A.me.uid || !P.order.includes(uid)) return;
  const x = +m.x, y = +m.y, k = Math.floor(+m.k); if (![x, y, k].every(Number.isFinite)) return;
  put(uid, Math.max(0, Math.min(P.w, x)), Math.max(0, Math.min(P.w, y)), k, m.b ? 1 : 0); host(uid, m);
}
function host(u, m) { const G = A.games.st.G; if (G && G.phase === 'play' && G.game === 'snake' && G.s && G.s.id === P.id) move(G.s, u, m, Date.now()); }
function put(u, x, y, k, b) { const o = P.net.get(u); if (!o || k < o.k) return; if (k > o.k) Object.assign(o, { k, l: [], path: [] }); o.b = b; o.l.push({ x, y, t: performance.now() }); if (o.l.length > 10) o.l.shift(); }
function at(u, o, now) {
  const l = o.l; if (!l.length) return null;
  const t = now - (isBot(u) ? 250 : 110); let i = l.length - 1; while (i > 0 && l[i - 1].t > t) i--; const b = l[i], a = l[i - 1]; if (!a || t >= b.t) return b;
  const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
function follow(path, x, y, n) { const d = path.length ? Math.hypot(x - path[0], y - path[1]) : 9; if (d > 4) path.length = 0; if (d > 0.16) { path.unshift(x, y); trim(path, len(n)); } }

// ── 내 지렁이 ──
function birth(s) { const q = s.p[A.me.uid]; if (!q) return; P.me = { k: q[2], x: q[3], y: q[4], a: q[5], on: !!q[1], born: performance.now() - q[6], path: [q[3], q[4]], sent: 0, b: 0 }; M.a = J.id == null ? null : M.a; J.a = null; P.cx = P.cx ?? q[3]; P.cy = P.cy ?? q[4]; }
function die(by) { const m = P.me; m.on = false; m.at = performance.now(); m.by = by; burst(m.path, P.c, m.n); sound.boom(); try { navigator.vibrate?.(120); } catch {} A.games.send({ a: 'die', k: m.k, by: by || '' }); }
function burst(path, c, n) { const k = Math.min(26, Math.floor(path.length / 2)), m = Math.floor(path.length / 2); for (let i = 0; i < k; i++) { const j = Math.floor((i / k) * m) * 2, a = Math.random() * 7; P.fx.push({ x: path[j], y: path[j + 1], vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, c: COL[c], r: rad(n || N0) * 0.7, t: performance.now() }); } }
function step(dt, now) {
  const m = P.me, n = P.n[A.me.uid] || N0; m.n = n; if (!m.on || P.ph !== 'go') return;
  const w = want(), v = (m.b = fast() && n > N0 ? 1 : 0) ? VB : V; if (w != null) { const t = TURN * (1 - Math.min(0.35, (rad(n) - 0.5) * 0.7)) * dt; m.a = wrap(m.a + Math.max(-t, Math.min(t, wrap(w - m.a)))); }
  m.x += Math.cos(m.a) * v * dt; m.y += Math.sin(m.a) * v * dt; follow(m.path, m.x, m.y, n);
  const r = rad(n), e = r * 0.6; if (m.x < e || m.y < e || m.x > P.w - e || m.y > P.w - e) { m.x = Math.max(e, Math.min(P.w - e, m.x)); m.y = Math.max(e, Math.min(P.w - e, m.y)); die(null); return; }
  if (now - m.born > SAFE) for (const [u, o] of P.net) { const q = P.st[u]; if (!q || !q[1] || q[2] !== o.k || o.path.length < 2 || now - o.born < SAFE) continue; if (touch(o.path, m.x, m.y, (r + rad(P.n[u])) * 0.85)) { die(u); return; } }
  for (const f of P.food) if (!P.ate.has(f.k) && Math.hypot(f.x - m.x, f.y - m.y) < r + 0.7) { P.ate.set(f.k, now); if (now - (P.sAt || 0) > 55) { P.sAt = now; P.pitch = now - (P.pAt || 0) < 900 ? Math.min(12, P.pitch + 1) : 0; P.pAt = now; sound.step(P.pitch); } }
  if (now - m.sent > 66) { m.sent = now; const o = { t: 'snp', r: P.id, k: m.k, x: +m.x.toFixed(2), y: +m.y.toFixed(2), b: m.b }; A.call.broadcast(o); host(A.me.uid, o); }
}

// ── 그리기 ──
function worm(path, x, y, r, U, c, ghost, glow) {
  const X = (v) => (v - P.cx) * U + W / 2, Y = (v) => (v - P.cy) * U + H / 2; g.lineJoin = g.lineCap = 'round';
  const line = (dy = 0) => { g.beginPath(); g.moveTo(X(x), Y(y) + dy); for (let i = 0; i < path.length; i += 2) g.lineTo(X(path[i]), Y(path[i + 1]) + dy); g.stroke(); };
  g.globalAlpha = ghost ? 0.5 : 1; g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = r * 2 * U; line(r * 0.35 * U);
  if (glow) { g.strokeStyle = 'rgba(255,224,102,.75)'; g.lineWidth = r * 2.7 * U; line(); }
  g.strokeStyle = COL[c]; g.lineWidth = r * 2 * U; line();
  g.lineCap = 'butt'; g.strokeStyle = LIT[c]; g.lineWidth = r * 1.72 * U; g.setLineDash([r * 0.7 * U, r * 0.8 * U]); line(); g.setLineDash([]); g.globalAlpha = 1;
}
function face(u, x, y, r, U, c, now, ghost) {
  const X = (x - P.cx) * U + W / 2, Y = (y - P.cy) * U + H / 2, R = Math.max(12 * D, r * 1.42 * U), k = R * 0.14; if (X < -R * 3 || Y < -R * 3 || X > W + R * 3 || Y > H + R * 3) return;
  g.globalAlpha = ghost ? 0.65 : 1; if (u === A.me.uid) { g.fillStyle = '#16181d'; g.beginPath(); g.arc(X, Y, R + k * 0.8, 0, 7); g.fill(); }
  g.fillStyle = COL[c]; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(X, Y, R - k, 0, 7); g.clip(); g.drawImage(head(u, now), X - R + k, Y - R + k, (R - k) * 2, (R - k) * 2); g.restore(); g.globalAlpha = 1;
  if (u !== A.me.uid) text(nm(u).slice(0, 8), X, Y - R - 9 * D, 12 * D);
}
function text(t, x, y, f, c = '#16181d', al = 'center') { g.font = `800 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = al; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * 0.3; g.strokeStyle = '#fff'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }
function draw(now, dt) {
  const m = P.me, my = m ? rad(P.n[A.me.uid] || N0) : 0.6, U = Math.sqrt(W * H) / (16.5 + my * 5); let fx = P.w / 2, fy = P.w / 2;
  if (m) { fx = m.x; fy = m.y; } else { const u = P.order.find((v) => P.st[v]?.[1] && P.net.get(v)?.path.length); if (u) [fx, fy] = P.net.get(u).path; } // 구경하는 사람은 살아 있는 지렁이를 따라감
  const jump = P.cx == null || Math.hypot(fx - P.cx, fy - P.cy) > 30, k = jump ? 1 : Math.min(1, dt * (m && m.on && now - m.born > 700 ? 30 : 6)); P.cx = (P.cx ?? fx) + (fx - (P.cx ?? fx)) * k; P.cy = (P.cy ?? fy) + (fy - (P.cy ?? fy)) * k;
  const X = (v) => (v - P.cx) * U + W / 2, Y = (v) => (v - P.cy) * U + H / 2, vw = W / U / 2 + 1, vh = H / U / 2 + 1;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#c9c9c0'; g.fillRect(0, 0, W, H); g.fillStyle = '#f1f1ec'; g.fillRect(X(0), Y(0), P.w * U, P.w * U);
  g.fillStyle = '#e2e2da'; for (let y = Math.max(1, Math.floor((P.cy - vh) / 2) * 2); y < Math.min(P.w, P.cy + vh); y += 2) for (let x = Math.max(1, Math.floor((P.cx - vw) / 2) * 2); x < Math.min(P.w, P.cx + vw); x += 2) { g.beginPath(); g.arc(X(x), Y(y), 0.13 * U, 0, 7); g.fill(); }
  g.strokeStyle = '#e03131'; g.lineWidth = 0.3 * U; g.strokeRect(X(0), Y(0), P.w * U, P.w * U);
  for (const f of P.food) { if (P.ate.has(f.k) || Math.abs(f.x - P.cx) > vw || Math.abs(f.y - P.cy) > vh) continue; const r = (0.17 + Math.min(0.28, f.v * 0.045)) * U * (1 + 0.1 * Math.sin(now / 240 + f.x * 3)); g.fillStyle = FOOD[f.c] + '44'; g.beginPath(); g.arc(X(f.x), Y(f.y), r * 1.7, 0, 7); g.fill(); g.fillStyle = FOOD[f.c]; g.beginPath(); g.arc(X(f.x), Y(f.y), r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(X(f.x) - r * 0.3, Y(f.y) - r * 0.3, r * 0.3, 0, 7); g.fill(); }
  const list = []; for (const [u, o] of P.net) { const s = P.st[u]; if (!s || !s[1] || s[2] !== o.k || P.gone.includes(u)) continue; const p = at(u, o, now) || { x: s[3], y: s[4] }; if (P.ph === 'go' || !o.path.length) follow(o.path, p.x, p.y, P.n[u]); list.push([u, o.path, p.x, p.y, now - o.born < SAFE && P.ph === 'go', o.b]); }
  if (m && m.on) list.push([A.me.uid, m.path, m.x, m.y, now - m.born < SAFE && P.ph === 'go', m.b]);
  for (const [u, path, x, y, gh, b] of list) worm(path, x, y, rad(P.n[u]), U, P.order.indexOf(u), gh, b); for (const [u, , x, y, gh] of list) face(u, x, y, rad(P.n[u]), U, P.order.indexOf(u), now, gh);
  P.fx = P.fx.filter((f) => now - f.t < 600); for (const f of P.fx) { const t = (now - f.t) / 1000; g.globalAlpha = 1 - t / 0.6; g.fillStyle = f.c; g.beginPath(); g.arc(X(f.x + f.vx * t), Y(f.y + f.vy * t), f.r * U * (1 - t), 0, 7); g.fill(); } g.globalAlpha = 1;
  // 순위(왼쪽 위)·작은 지도(오른쪽 위)
  const rk = P.order.filter((u) => !P.gone.includes(u)).sort((a, b) => P.n[b] - P.n[a]), f = 12.5 * D, show = rk.slice(0, W / D < 480 ? 3 : 5); if (m && !show.includes(A.me.uid)) show.push(A.me.uid);
  show.forEach((u, i) => text(`${rk.indexOf(u) + 1}  ${nm(u).slice(0, 8)}  ${P.n[u]}`, 10 * D, (16 + i * 18) * D, f, COL[P.order.indexOf(u)], 'left'));
  const z = Math.min(84 * D, W * 0.22), ox = W - z - 8 * D, oy = 8 * D; g.fillStyle = 'rgba(255,255,255,.82)'; g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = D; g.beginPath(); g.roundRect(ox, oy, z, z, 8 * D); g.fill(); g.stroke();
  for (const [u, path, x, y] of list) { const c = P.order.indexOf(u); g.strokeStyle = COL[c]; g.lineWidth = 2 * D; g.beginPath(); g.moveTo(ox + (x / P.w) * z, oy + (y / P.w) * z); for (let i = 0; i < path.length; i += 10) g.lineTo(ox + (path[i] / P.w) * z, oy + (path[i + 1] / P.w) * z); g.stroke(); g.fillStyle = u === A.me.uid ? '#16181d' : COL[c]; g.beginPath(); g.arc(ox + (x / P.w) * z, oy + (y / P.w) * z, (u === A.me.uid ? 3.6 : 2.8) * D, 0, 7); g.fill(); }
  if (P.ph === 'count') { const k2 = Math.min(3, Math.max(1, Math.ceil((P.until - Date.now()) / 1000))), s = Math.min(W, H); text(String(k2), W / 2, H * 0.3, s * 0.26); if (fine.matches) text(L('마우스 쪽으로 가요 · 누르면 빨리', 'Follows your mouse · hold to boost'), W / 2, H * 0.72, 15 * D); if (P.cd !== k2) { P.cd = k2; sound.tick(k2 === 1, false); } }
  else if (m && !m.on && P.ph === 'go') { text(m.by ? L(`${nm(m.by)}에게 부딪혔어요`, `You hit ${nm(m.by)}`) : L('벽에 부딪혔어요', 'You hit the wall'), W / 2, H * 0.4, 20 * D, '#c00'); }
}
function frame(t) {
  raf = 0; if (!P || over || !mounted) return; raf = requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0, (t - lastT) / 1000)), now = performance.now(); lastT = t; if (!W) return;
  draw(now, dt); if (P.me) step(dt, now);
}
function fit() {
  const st = node.closest('.stage'); if (!st || over) return;
  const w = node.clientWidth, room = Math.max(300, st.clientHeight - (node.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 62), pc = fine.matches; if (!w) return;
  node.style.height = `${room}px`; const free = room - top.offsetHeight - 10, h = Math.floor(pc ? free : Math.min(w * 1.25, free * (w < 600 ? 0.74 : 0.8))), cw = Math.floor(Math.min(w, h * 2)), d = Math.min(w < 600 ? 2 : 1.5, devicePixelRatio || 1), k = `${cw}|${h}|${d}`; if (P.fk === k) return;
  P.fk = k; D = d; box.style.width = top.style.width = `${cw}px`; box.style.height = `${h}px`; W = cv.width = Math.round(cw * d); H = cv.height = Math.round(h * d);
}
export function mount(root, p) {
  const s = p && p.game === 'snake' && p.s ? p.s : null, slot = root && root.querySelector('.sk-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  mounted = !!slot; if (!mounted) { held.clear(); bst = null; if (J.id != null) drop(); }
  if (!s) { if (P) { P = null; dropHeads(); held.clear(); } return; }
  names = p.names || {}; over = p.phase === 'over'; const me = A.me.uid, now = performance.now();
  if (!P || P.id !== s.id) { P = { id: s.id, order: s.order, w: s.w, c: s.order.indexOf(me), me: null, net: new Map(s.order.filter((u) => u !== me).map((u) => [u, { k: 0, l: [], path: [], b: 0, born: now }])), st: {}, n: {}, food: [], ate: new Map(), fx: [], ev: s.ev?.k || 0, seq: '' }; evEl.textContent = ''; }
  if (P.ph !== s.ph) { if (P.ph && s.ph === 'go') { sound.whistle(); if (P.me) P.me.born = now; } if (P.ph === 'go' && s.ph === 'end') sound.whistle(); P.ph = s.ph; }
  P.gone = s.gone; P.until = s.until;
  if (P.seq !== `${p.seq}`) {
    P.seq = `${p.seq}`; P.st = s.p; P.food = foods(s.f); for (const [k, t] of P.ate) if (now - t > 700) P.ate.delete(k);
    for (const u of s.order) { const q = s.p[u]; P.n[u] = q[0]; const o = P.net.get(u); if (o) { o.born = now - q[6]; if (q[2] > o.k) Object.assign(o, { k: q[2], l: [], path: [] }); if (!q[1] && o.path.length) { burst(o.path, s.order.indexOf(u), q[0]); o.path = []; o.l = []; } } }
    for (const [u, b] of Object.entries(s.b || {})) put(u, b[0], b[1], s.p[u][2], 0);
    const q = s.p[me]; if (q && P.c >= 0) { if (!P.me || (q[1] && q[2] > P.me.k)) birth(s); else if (!P.me.on && q[1] && q[2] === P.me.k && now - P.me.at > 2500) { P.me.at = now; A.games.send({ a: 'die', k: P.me.k, by: P.me.by || '' }); } }
    if (s.ev && s.ev.k > P.ev) { P.ev = s.ev.k; setT(evEl, s.ev.by ? L(`${nm(s.ev.by)} → ${nm(s.ev.u)} 펑!`, `${nm(s.ev.by)} popped ${nm(s.ev.u)}`) : L(`${nm(s.ev.u)} 펑!`, `${nm(s.ev.u)} popped`)); if (s.ev.by === me) sound.ok(); }
  }
  setT(meEl, P.c >= 0 ? String(P.n[me] ?? '') : ''); meEl.style.color = P.c >= 0 ? COL[P.c] : ''; setT(secEl, s.ph === 'go' ? String(Math.max(0, Math.ceil((s.until - Date.now()) / 1000))) : '');
  top.hidden = ctl.hidden = box.hidden = over; endEl.hidden = !over; node.classList.toggle('over', over);
  if (over) {
    node.style.height = ''; P.fk = ''; const r = s.order.map((u, i) => [u, s.p[u][0], i, s.p[u][7]]).sort((x, y) => y[1] - x[1]), h = `<div class="dr-card dr-rank">${r.map(([u, n, i, k], j) => `<div${n > N0 && n === r[0][1] ? ' class="win"' : ''}><span>${j + 1}</span><b><i class="ld-dot" style="background:${COL[i]}"></i>${esc(nm(u))}</b><i>${n}${k ? `<small>${L(`${k}번 터뜨림`, `${k} popped`)}</small>` : ''}</i></div>`).join('')}</div>`;
    if (endEl._h !== h) { endEl._h = h; endEl.innerHTML = h; } return;
  }
  if (mounted) { fit(); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
}
export const snakeState = () => P; // 테스트용
