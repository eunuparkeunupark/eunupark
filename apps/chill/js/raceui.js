// 얼굴 레이스(js/games/race.js) 화면: 1인칭으로 길을 그리고(캔버스 2D 원근), 앞서가는 친구는 카트에 캠 얼굴로, 오른쪽 위 지도에는 모두의 얼굴이 돈다.
// 꺾기 = 고개 기울임(camsense 의 C.roll, 출발 전 자세가 가운데), 부스터 = 입 크게. 캠이 없으면 아래 칸 왼쪽·오른쪽 누르기, PC 는 ←→·A D·스페이스.
import { L as tr } from './i18n.js';
import { esc } from './util.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { C as CAM, sense, loadingFace } from './camsense.js';
import { track, at, kart, step, botAt, grid, rank, GOAL, LAPS, LEN, SEG, NN, HW, VM, DT, MAX } from './games/race.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initRace(o) { A = o; }
const isBot = (u) => String(u).startsWith('bot:'), cl = (v, a, b) => Math.max(a, Math.min(b, v)), mod = (a, n) => ((a % n) + n) % n;
const COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00', '#9c36b5', '#0ca678', '#f06595', '#5c7cfa', '#94d82d', '#a0643c'];
const node = document.createElement('div'); node.className = 'ld rc';
node.innerHTML = `<div class="rc-cv"><canvas></canvas></div><div class="rc-pad"><button data-k="l" aria-label="${tr('왼쪽', 'Left')}"><i></i></button><button data-k="b"><b>${tr('부스터', 'Boost')}</b><span></span></button><button data-k="r" aria-label="${tr('오른쪽', 'Right')}"><i></i></button></div><div class="ir-end" hidden></div>`;
const q = (s) => node.querySelector(s), box = q('.rc-cv'), cv = q('canvas'), g = cv.getContext('2d'), pad = q('.rc-pad'), hint = q('.rc-pad span'), endEl = q('.ir-end');
let P = null, S = null, names = {}, over = false, mounted = false, raf = 0, lastT = 0, W = 0, H = 0, D = 1, camId = '', sensing = false;
const { head, dropHeads } = makeHeads(() => A, () => names);
const nm = (u) => String(names[u] || A.nameOf(u));

// ── 조작 ──
const held = new Set(); let fireReq = false, mouthWas = false;
const KEY = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'b', ArrowUp: 'b', KeyW: 'b' };
const press = (k) => { held.add(k); if (k === 'b') fireReq = true; };
pad.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || over) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); press(b.dataset.k); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, (e) => { const b = e.target.closest('button'); if (b) { b.classList.remove('on'); held.delete(b.dataset.k); } });
pad.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { const k = KEY[e.code]; if (!k || !mounted || over || !P || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); if (!e.repeat) press(k); });
addEventListener('keyup', (e) => { if (KEY[e.code]) held.delete(KEY[e.code]); }); addEventListener('blur', () => held.clear());
const seeFace = () => CAM.lm && Date.now() - CAM.seen < 450;
function steer() {
  if (held.has('l') || held.has('r')) return (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0);
  if (!seeFace()) return 0; const a = (CAM.roll - P.zero) * 180 / Math.PI, m = Math.abs(a) - 2.5; return m <= 0 ? 0 : Math.sign(a) * Math.min(1, m / 17);
}

// ── 받기 ──
export function onRaceData(uid, m) {
  if (!P || m.r !== P.id || uid === A.me.uid || !P.order.includes(uid)) return;
  const s = +m.s, d = +m.d, v = +m.v; if (![s, d, v].every(Number.isFinite)) return;
  let l = P.net.get(uid); if (!l) P.net.set(uid, l = []); l.push({ s: cl(s, -60, GOAL + 400), d: cl(d, -12, 12), v: cl(v, 0, 70), b: !!m.b, t: performance.now() }); if (l.length > 8) l.shift();
}
function posOf(u, rt) {
  const i = P.order.indexOf(u); if (isBot(u)) return botAt(P.id, u, i, rt);
  const l = P.net.get(u); if (!l || !l.length) return { ...grid(i), v: 0 };
  const t = performance.now() - 110; let k = l.length - 1; while (k > 0 && l[k - 1].t > t) k--; const b = l[k], a = l[k - 1];
  if (!a || t >= b.t) return { ...b, s: b.s + b.v * Math.min(0.5, (t - b.t) / 1000) }; const f = cl((t - a.t) / Math.max(1, b.t - a.t), 0, 1); return { s: a.s + (b.s - a.s) * f, d: a.d + (b.d - a.d) * f, v: b.v, b: b.b };
}

// ── 그리기: 카메라 앞의 점(오른쪽 x, 위 y, 앞 z) → 화면 ──
let cam = null;
const NEAR = 0.7;
function toCam(p, h = 0) { const dx = p.x - cam.x, dy = p.y - cam.y; return { z: dx * cam.c + dy * cam.s, x: -dx * cam.s + dy * cam.c, y: p.h + h - cam.h }; }
const scr = (q) => [W / 2 + q.x / q.z * cam.f, cam.hy - q.y / q.z * cam.f];
function poly(pts, f) { // 가까운 면에서 자르고 채움
  const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (a.z >= NEAR) o.push(a); if ((a.z >= NEAR) !== (b.z >= NEAR)) { const k = (NEAR - a.z) / (b.z - a.z); o.push({ z: NEAR, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); } }
  if (o.length < 3) return; g.fillStyle = f; g.beginPath(); o.forEach((q, i) => { const [x, y] = scr(q); g[i ? 'lineTo' : 'moveTo'](x, y); }); g.fill();
}
const circ = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const rr = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
function bolt(x, y, r, f = '#ffd21f') { g.fillStyle = f; g.beginPath(); [[0.25, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.2], [0.05, -0.2]].forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * r, y + b * r)); g.closePath(); g.fill(); }
function sprite(o, now) {
  const c = toCam(o.p); if (c.z < (o.k === 'bolt' ? 3.2 : 1.1) || c.z > 330) return; const [x, y] = scr(c), k = cam.f / c.z, u = (n) => n * k; if (x < -u(8) || x > W + u(8)) return;
  if (o.k === 'tree') { const z = o.z; rr(x - u(0.35 * z), y - u(2.4 * z), u(0.7 * z), u(2.4 * z), 0, '#7a4f2b'); circ(x, y - u(4 * z), u(2.3 * z), '#2f8f46'); circ(x - u(0.7 * z), y - u(4.7 * z), u(1.4 * z), '#46ab5c'); }
  else if (o.k === 'bush') { circ(x - u(0.8), y - u(0.5), u(0.9), '#2f8f46'); circ(x + u(0.6), y - u(0.6), u(1.1), '#3c9c52'); }
  else if (o.k === 'rock') { g.fillStyle = '#9aa2a9'; g.beginPath(); g.ellipse(x, y, u(1.5), u(1.2), 0, Math.PI, 0); g.fill(); }
  else if (o.k === 'cone') { g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(x, y - u(1.5)); g.lineTo(x + u(0.62), y); g.lineTo(x - u(0.62), y); g.fill(); rr(x - u(0.36), y - u(0.85), u(0.72), u(0.28), 0, '#fff'); rr(x - u(0.8), y - u(0.14), u(1.6), u(0.18), 0, '#d9580a'); }
  else if (o.k === 'bolt') { const b = Math.sin(now / 220 + o.i) * 0.15; circ(x, y - u(1.25 + b), u(0.95), 'rgba(255,255,255,.4)'); bolt(x, y - u(1.25 + b), u(0.85), '#c98500'); bolt(x, y - u(1.3 + b), u(0.72)); }
  else if (o.k === 'arch') { for (const e of [-1, 1]) rr(x + u(e * (HW + 1)) - u(0.4), y - u(7), u(0.8), u(7), 0, '#25262b'); const w = u(HW * 2 + 2.8), z = w / 16; for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) rr(x - w / 2 + i * z, y - u(7.6) + j * u(0.85), z + 0.6, u(0.85), 0, (i + j) % 2 ? '#fff' : '#16181d'); }
  else if (o.k === 'kart') {
    const c1 = COL[o.i % COL.length], bob = Math.sin(now / 60 + o.i) * 0.02 * Math.min(1, o.v / 20); g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(x, y, u(1.35), u(0.3), 0, 0, 7); g.fill();
    if (o.b) for (const e of [-1, 1]) { circ(x + u(e * 0.5), y - u(0.45), u(0.42 + Math.random() * 0.15), '#ff8a00'); circ(x + u(e * 0.5), y - u(0.42), u(0.24), '#ffe066'); }
    for (const e of [-1, 1]) rr(x + u(e * 1.02) - u(0.27), y - u(0.78), u(0.54), u(0.8), u(0.16), '#1b1c20');
    rr(x - u(0.85), y - u(0.95 + bob), u(1.7), u(0.62), u(0.2), c1); rr(x - u(0.55), y - u(1.45 + bob), u(1.1), u(0.6), u(0.2), '#25262b'); rr(x - u(0.62), y - u(0.52), u(1.24), u(0.16), u(0.08), '#dfe3e8');
    const r = u(0.72), hy = y - u(2.05 + bob); circ(x, hy, r * 1.13, c1); g.save(); g.beginPath(); g.arc(x, hy, r, 0, 7); g.clip(); g.drawImage(head(o.u, performance.now()), x - r, hy - r, r * 2, r * 2); g.restore();
    if (c.z < 120) tag(nm(o.u).slice(0, 8), x, hy - r - Math.max(9, u(0.45)), cl(u(0.55), 10, 20));
  }
}
function tag(t, x, y, f, c = '#16181d') { g.font = `800 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * 0.32; g.strokeStyle = '#fff'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }
function big(t, y, f, c = '#fff', z = 1) { g.save(); g.translate(W / 2, y); g.scale(z, z); g.font = `900 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * 0.16; g.strokeStyle = '#16181d'; g.strokeText(t, 0, 0); g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); }
function world(K, others, now) {
  const C = P.C, me = at(C, K.s, K.d), ahead = at(C, K.s + 5 + K.v * 0.12), da = Math.atan2(Math.sin(ahead.a - me.a), Math.cos(ahead.a - me.a)), a = me.a + da * 0.8 + K.st * 0.1 + (K.spin ? Math.sin(K.spin * 14) * 0.35 : 0), sl = (at(C, K.s + 14).h - me.h) / 14;
  const back = 0.6, sh = K.off && !K.done ? Math.min(1, K.v / 12) * 0.05 : 0; P.fv += ((K.boost ? 0.8 : 1) - P.fv) * 0.08;
  cam = { c: Math.cos(a), s: Math.sin(a), x: me.x - Math.cos(a) * back, y: me.y - Math.sin(a) * back, h: me.h + 1.75 + (Math.random() - 0.5) * sh, f: Math.max(W * 0.62, H * 0.72) * P.fv, hy: H * 0.4 + sl * H * 0.45 };
  // 하늘·먼 산
  const hy = cam.hy, sky = g.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, '#4aa8ee'); sky.addColorStop(1, '#cfeeff'); g.fillStyle = sky; g.fillRect(0, 0, W, hy + 2);
  const px = W / (Math.PI * 0.55); for (let i = 0; i < 14; i++) { const an = Math.atan2(Math.sin(i * 0.449 - a), Math.cos(i * 0.449 - a)), x = W / 2 + an * px, r = H * (0.1 + (i * 37 % 7) * 0.014); if (x < -W || x > W * 2) continue; g.fillStyle = i % 2 ? '#8cc7a4' : '#79b894'; g.beginPath(); g.ellipse(x, hy + 3, r * 2.6, r, 0, Math.PI, 0); g.fill(); if (i % 2) { g.fillStyle = 'rgba(255,255,255,.9)'; for (const [e, z] of [[-1, 0.7], [0, 1], [1, 0.75]]) { g.beginPath(); g.arc(x + e * H * 0.045, hy * 0.42 + (i % 3) * H * 0.05, H * 0.035 * z, 0, 7); g.fill(); } } }
  g.fillStyle = '#6cbf5b'; g.fillRect(0, hy, W, H - hy);
  // 길: 먼 데서 가까이
  const i0 = Math.floor(K.s / SEG) - 1, far = 62, obj = new Map(), put = (n, o) => { if (n >= -1 && n <= far) (obj.get(n) || obj.set(n, []).get(n)).push(o); };
  for (const o of others) put(Math.floor(o.s / SEG) - i0, { ...o, k: 'kart', p: at(C, o.s, o.d) });
  const lapS = Math.floor(K.s / LEN) * LEN; C.it.forEach((o, i) => { for (const L of [lapS, lapS + LEN]) { const n = Math.floor((o.s + L) / SEG) - i0; if (n > far || n < -1 || K.gone[Math.round(L / LEN) * 1000 + i]) continue; put(n, { ...o, i, p: at(C, o.s, o.d) }); } });
  const sideAt = P.side; const pt = (n, d) => toCam(at(C, n * SEG, d));
  let A1 = null; const row = (n) => [-90, -HW - 0.9, -HW, -0.18, 0.18, HW, HW + 0.9, 90].map((d) => pt(n, d));
  A1 = row(i0 + far + 1);
  for (let k = far; k >= 0; k--) {
    const n = i0 + k, B = row(n), e = mod(n >> 1, 2), up = (q) => ({ ...q, y: q.y + Math.max(0, q.z) / cam.f * 1.2 }), z = (a, b, f) => poly([B[a], B[b], a ? up(A1[b]) : A1[b], a ? up(A1[a]) : A1[a]], f); const m = mod(n, NN);
    if (B[3].z > -8) {
      z(0, 7, e ? '#6cbf5b' : '#62b451'); z(1, 6, e ? '#fff' : '#e03131'); z(2, 5, m === 0 ? '#fff' : e ? '#6b7078' : '#666b73');
      if (m === 0) for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) poly([toCam(at(C, n * SEG + j * 2, -HW + i)), toCam(at(C, n * SEG + j * 2, -HW + i + 1)), toCam(at(C, n * SEG + j * 2 + 2, -HW + i + 1)), toCam(at(C, n * SEG + j * 2 + 2, -HW + i))], '#16181d');
      if (e && m) z(3, 4, '#fff');
      for (const o of obj.get(k) || []) if (o.k === 'pad' || o.k === 'oil') flat(o);
    }
    for (const o of sideAt[m] || []) sprite({ ...o, p: at(C, n * SEG, o.d) }, now); if (m === 0) sprite({ k: 'arch', p: at(C, n * SEG, 0) }, now);
    for (const o of (obj.get(k) || []).sort((x, y) => y.s - x.s)) if (o.k !== 'pad' && o.k !== 'oil') sprite(o, now);
    A1 = B;
  }
  function flat(o) {
    const c = (s, d) => toCam(at(C, o.s + s, o.d + d));
    if (o.k === 'pad') { poly([c(-1.6, -2), c(-1.6, 2), c(2.4, 2), c(2.4, -2)], '#ff922b'); for (const s of [-1.1, 0.3, 1.5]) poly([c(s, -1.4), c(s + 0.8, 0), c(s, 1.4), c(s - 0.45, 1.4), c(s + 0.35, 0), c(s - 0.45, -1.4)], '#fff3bf'); }
    else poly(Array.from({ length: 12 }, (_, i) => c(Math.cos(i / 6 * Math.PI) * 1.8, Math.sin(i / 6 * Math.PI) * 1.6)), '#2b2140');
  }
  if (K.boost && !K.done) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineCap = 'round'; for (let i = 0; i < 16; i++) { const an = i * 0.393 + (now % 300) / 900, r = Math.max(W, H) * (0.42 + ((now / 260 + i * 0.37) % 1) * 0.35); g.lineWidth = 3; g.beginPath(); g.moveTo(W / 2 + Math.cos(an) * r, hy + Math.sin(an) * r); g.lineTo(W / 2 + Math.cos(an) * r * 1.2, hy + Math.sin(an) * r * 1.2); g.stroke(); } }
}
function cockpit(K, i, now) { // 내 카트 앞부분과 핸들을 잡은 손
  const u = Math.min(W * 0.0021, H * 0.0032), sh = K.v > 5 ? Math.sin(now / 45) * 0.8 * (K.off ? 3 : 1) : 0; g.save(); g.translate(W / 2 + K.st * 10 * u, H + sh); g.scale(u, u); const c = COL[i % COL.length];
  for (const e of [-1, 1]) { g.save(); g.translate(e * 128, -44); g.rotate(K.st * 0.25); rr(-19, -34, 38, 66, 11, '#1b1c20'); rr(-9, -34, 5, 66, 2, '#3a3c43'); g.restore(); }
  g.fillStyle = c; g.beginPath(); g.moveTo(-105, 20); g.quadraticCurveTo(-92, -62, -46, -76); g.lineTo(46, -76); g.quadraticCurveTo(92, -62, 105, 20); g.fill(); g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(-9, -76, 18, 60); g.fillStyle = '#25262b'; g.beginPath(); g.ellipse(0, 6, 92, 30, 0, Math.PI, 0); g.fill();
  g.translate(0, -34); g.rotate(K.st * 1.25); g.lineWidth = 13; g.strokeStyle = '#16181d'; g.beginPath(); g.ellipse(0, 0, 50, 46, 0, 0, 7); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(-46, 0); g.lineTo(46, 0); g.moveTo(0, 0); g.lineTo(0, 42); g.stroke(); circ(0, 0, 15, c);
  for (const e of [-1, 1]) { circ(e * 50, -4, 17, '#cfd3d8'); circ(e * 50, -6, 16, '#fff'); } g.restore();
}
function map(list, mySize) { // 작은 지도: 길 모양 + 모두의 얼굴
  const s = mySize, M = P.map, k = (s - 26) / M.d, X = (p) => W - s - 10 + s / 2 + (p.x - M.cx) * k, Y = (p) => 10 + s / 2 + (p.y - M.cy) * k; rr(W - s - 10, 10, s, s, s * 0.14, 'rgba(22,24,29,.5)');
  g.lineJoin = 'round'; for (const [w, c] of [[s * 0.075, '#fff'], [s * 0.045, '#666b73']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); for (let i = 0; i < NN; i += 2) { const p = P.C.N[i]; g[i ? 'lineTo' : 'moveTo'](X(p), Y(p)); } g.closePath(); g.stroke(); }
  const a = P.C.N[0]; g.save(); g.translate(X(a), Y(a)); g.rotate(a.a); g.fillStyle = '#16181d'; g.fillRect(-2, -s * 0.05, 4, s * 0.1); g.restore();
  for (const o of list.slice().sort((x, y) => (x.u === A.me.uid) - (y.u === A.me.uid))) { const p = at(P.C, o.s, 0), me = o.u === A.me.uid, r = s * (me ? 0.088 : 0.072), x = X(p), y = Y(p); circ(x, y, r + 2.5, me ? '#fff' : COL[o.i % COL.length]); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.drawImage(head(o.u, performance.now()), x - r, y - r, r * 2, r * 2); g.restore(); if (me) { g.lineWidth = 2; g.strokeStyle = '#16181d'; g.beginPath(); g.arc(x, y, r + 3.2, 0, 7); g.stroke(); } }
}
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor(ms / 100) % 10}`;
const SND = { boost: () => { sound.fire(); sound.jump(true); }, pad: () => sound.jump(true), bolt: () => sound.ring(), charge: () => sound.ok(), oil: () => sound.splash(0.6), cone: () => sound.bump(), bump: () => sound.bump(), off: () => sound.splash(0.3), lap: () => sound.ok(), fin: () => sound.whistle() };

function frame() {
  raf = 0; if (!P || !S || over || !mounted) return; raf = requestAnimationFrame(frame);
  const now = performance.now(), rt = (Date.now() - P.t0) / 1000, K = P.K, racing = S.ph === 'race'; lastT = now;
  if (rt < 0 && seeFace() && Math.abs(CAM.roll) < 0.35) P.zero += (cl(CAM.roll, -0.2, 0.2) - P.zero) * 0.05; // 출발 전 자세를 가운데로
  const open = seeFace() && CAM.open > 0.16; if (open && !mouthWas) fireReq = true; mouthWas = open && (CAM.open > 0.1);
  const others = P.order.map((u, i) => ({ u, i, ...(u === A.me.uid && K ? { s: K.s, d: K.d, v: K.v } : posOf(u, rt)) })).filter((o) => !S.gone.includes(o.u)), near = others.filter((o) => o.u !== A.me.uid);
  if (K && rt > 0) {
    if (!P.go) { P.go = true; sound.whistle(); fireReq = false; }
    let n = Math.floor(rt / DT) - P.n; if (n > 600) { P.n += n - 600; K.t += (n - 600) * DT; n = 600; } const st = steer(); // 화면이 멈췄던 동안은 달리지 않은 것으로(기록 시간은 감)
    for (; n > 0; n--) { step(K, P.C, st, fireReq, near); fireReq = false; P.n++; }
    for (const e of K.ev) { SND[e]?.(); if (['oil', 'cone', 'bump'].includes(e)) { try { navigator.vibrate?.(60); } catch {} } if (e === 'lap') P.lapAt = now; } K.ev.length = 0;
    if (now - P.sentAt > 80) { P.sentAt = now; A.call.broadcast({ t: 'rcp', r: P.id, s: +K.s.toFixed(1), d: +K.d.toFixed(2), v: +K.v.toFixed(1), b: K.boost > 0 ? 1 : 0 }); }
    if (racing && now - P.atAt > 1000) { P.atAt = now; A.games.send({ a: 'at', r: P.id, v: Math.max(0, Math.round(K.s)) }); }
    if (racing && K.done && now - P.finAt > 1500 && !S.fin[A.me.uid]) { P.finAt = now; A.games.send({ a: 'fin', r: P.id, v: K.done }); }
  } else fireReq = false;
  if (!W || !cv.isConnected) return; g.setTransform(D, 0, 0, D, 0, 0);
  const order = others.slice().sort((a, b) => (S.fin[a.u] || 1e9) - (S.fin[b.u] || 1e9) || b.s - a.s); const eye = K || { ...(order[0] || { s: 0, d: 0, v: 0 }), st: 0, boost: 0, spin: 0, off: false, gone: {} };
  if (!K) eye.s -= 9; world(eye, K ? near : others, now); const i = P.order.indexOf(A.me.uid); if (K) cockpit(K, i, now); map(others, Math.min(W * 0.32, H * 0.42, 190));
  const f = cl(W * 0.05, 17, 30); g.textBaseline = 'top'; g.textAlign = 'left'; g.lineJoin = 'round'; const tl = (t, y, z) => { g.font = `900 ${z}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.lineWidth = z * 0.2; g.strokeStyle = '#16181d'; g.strokeText(t, 12, y); g.fillStyle = '#fff'; g.fillText(t, 12, y); };
  if (K) {
    const pl = order.findIndex((o) => o.u === A.me.uid) + 1; tl(tr(`${pl}위`, `#${pl}`), 10, f * 1.7); tl(tr(`${cl(Math.floor(K.s / LEN) + 1, 1, LAPS)}/${LAPS} 바퀴`, `Lap ${cl(Math.floor(K.s / LEN) + 1, 1, LAPS)}/${LAPS}`), 14 + f * 1.75, f * 0.8); tl(fmt(K.done || Math.max(0, rt * 1000)), 18 + f * 2.6, f * 0.8);
    for (let j = 0; j < 3; j++) { const x = 14 + f * 0.7 + j * f * 1.45, y = 30 + f * 4.2, on = j < K.bolts; circ(x, y, f * 0.64, on ? '#16181d' : 'rgba(22,24,29,.4)'); bolt(x, y, f * 0.45, on ? '#ffd21f' : j === K.bolts ? `rgba(255,210,31,${(K.got || 0) * 0.33})` : 'rgba(255,255,255,.25)'); }
  }
  const F = Math.min(W * 0.15, H * 0.2);
  if (rt < 0) { const n = Math.ceil(-rt); if (n <= 3) big(n, H * 0.46, F * 1.6, '#ffd43b', 1 + 0.35 * (-rt - n + 1)); else big(tr('고개를 기울여 운전!', 'Tilt to steer!'), H * 0.46, F * 0.62); if (P.cd !== n) { P.cd = n; if (n <= 3) sound.tick(n === 1, true); } }
  else if (rt < 0.9) big(tr('출발!', 'Go!'), H * 0.44, F, '#fff', 1 + Math.max(0, 0.25 - rt));
  else if (K?.done) big(tr(`${order.findIndex((o) => o.u === A.me.uid) + 1}위 골인!`, `Finished #${order.findIndex((o) => o.u === A.me.uid) + 1}!`), H * 0.42, F * 0.8, '#ffd43b');
  else if (P.lapAt && now - P.lapAt < 1400) big(Math.floor(K.s / LEN) + 1 === LAPS ? tr('마지막 바퀴!', 'Final lap!') : tr(`${Math.floor(K.s / LEN) + 1}바퀴`, `Lap ${Math.floor(K.s / LEN) + 1}`), H * 0.42, F * 0.7);
  const h = !K ? tr('구경 중', 'Watching') : K.bolts ? tr('입을 크게!', 'Open wide!') : seeFace() ? tr('번개를 모아요', 'Collect bolts') : loadingFace() ? tr('얼굴 준비 중', 'Finding your face') : tr('얼굴이 안 보여요', "Can't see your face"); if (hint.textContent !== h) hint.textContent = h; pad.classList.toggle('hot', !!K && K.bolts > 0);
}
function fit() {
  const st = node.closest('.stage'); if (!st || over) return;
  const w = node.clientWidth, room = Math.max(330, st.clientHeight - (node.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 62), h = Math.round(Math.min(room - 88, w * (w < 600 ? 1.25 : 0.62))), d = Math.min(w < 600 ? 2 : 1.5, devicePixelRatio || 1);
  if (!w || (W === w && H === h && D === d)) return; W = w; H = h; D = d; box.style.height = `${h}px`; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
}
export function mount(root, p) {
  const s = p && p.game === 'race' && p.s ? p.s : null, slot = root && root.querySelector('.rc-slot');
  if (slot && node.parentNode !== slot) { slot.appendChild(node); W = 0; } mounted = !!slot; if (!mounted) held.clear();
  const want = !!s && p.phase === 'play' && s.order.includes(A.me.uid); if (want) sense(A.call, 'face', null); else if (sensing) sense(null, null); sensing = want;
  if (!s) { if (P) { P = null; S = null; dropHeads(); held.clear(); } return; }
  S = s; names = p.names || {}; over = p.phase === 'over'; const me = A.me.uid;
  if (!P || P.id !== s.id) {
    const C = track(s.id), xs = C.N.map((n) => n.x), ys = C.N.map((n) => n.y), a = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], side = {}; for (const o of C.side) (side[o.i] ||= []).push(o);
    P = { id: s.id, order: s.order, C, side, map: { cx: (a[0] + a[1]) / 2, cy: (a[2] + a[3]) / 2, d: Math.max(a[1] - a[0], a[3] - a[2]) }, K: s.order.includes(me) ? kart(s.order.indexOf(me)) : null, net: new Map(), n: 0, t0: 0, zero: 0, sentAt: 0, atAt: 0, finAt: 0, lapAt: 0, fv: 1 }; W = 0; fireReq = false;
  }
  if (!over && s.until) { const t0 = s.ph === 'count' ? s.until : s.until - MAX; if (!P.t0 || t0 < P.t0) P.t0 = t0; }
  if (!over && camId !== s.id && P.K) { camId = s.id; if (!A.call.S.cam) A.call.toggleCam().catch(() => {}); }
  box.hidden = pad.hidden = over; endEl.hidden = !over; node.classList.toggle('over', over);
  if (over) { const R = rank(s), h = `<div class="dr-card dr-rank">${R.map((u, i) => `<div${s.fin[u] && s.fin[u] === s.fin[R[0]] ? ' class="win"' : ''}><span>${i + 1}</span><b>${esc(nm(u))}</b><i>${s.fin[u] ? fmt(s.fin[u]) : `${Math.round((s.pos[u] || 0) / GOAL * 100)}%`}</i></div>`).join('')}</div>`; if (endEl._h !== h) { endEl._h = h; endEl.innerHTML = h; } return; }
  if (mounted) { fit(); if (!raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } }
}
export const raceState = () => P; // 테스트용
