// 줄넘기(js/games/jumprope.js) 그림·판정: 운동장에서 두 사람이 긴 줄을 돌리고 모두가 한 줄로 서서 넘는다(얼굴은 캠). camui.js 가 이 캔버스를 붙인다.
// 내가 뛴 것은 캠(camsense.js 의 readJump) 또는 손에 든 폰의 움직임 센서(hand)로 C.hops 에 쌓이고, 줄이 지날 때(beats) 앞뒤로 떠 있었으면 넘은 것이다.
// 친구가 뛴 것은 'jrj' 로 받아 그 사람 몸을 띄운다(로봇은 걸린 때를 빼고 박자에 맞춰).
import { L } from './i18n.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { C, grab, hop, video } from './camsense.js';
import { beats, GO, LIFE, WIN, LAG } from './games/jumprope.js';
const COL = ['#e03131', '#1c7ed6', '#2f9e44', '#f08c00', '#9c36b5', '#0c8599', '#e64980', '#5c7cfa', '#74b816', '#846358'], isBot = (u) => String(u).startsWith('bot:');
let A = null;
export const J = { c: document.createElement('canvas'), s: null, names: {}, mine: false, note: '', round: '', b: [], i: 0, hits: 0, cm: 0, img: '', raf: 0, hop: new Map(), fell: new Map(), was: {}, pop: 0, trip: 0, hopN: 0, hand: false, at: 0, snd: -1, t0: 0, skip: 0, done: false, id: '', base: 0, camAt: 0 };
J.c.className = 'cb-mg'; const g = J.c.getContext('2d');
const { head, dropHeads } = makeHeads(() => A, () => J.names);
export function initJump(o) { A = o; }
export function onJump(uid, m) { if (J.s && m.r === J.s.id && J.s.order.includes(uid)) J.hop.set(uid, performance.now()); }

// ── 폰을 손에 들고 뛰기: 떠 있는 동안은 무게가 거의 안 느껴진다(중력까지 합친 값이 작아짐) ──
export const canHand = typeof DeviceMotionEvent !== 'undefined' && matchMedia('(pointer:coarse)').matches;
let feltAt = 0;
function onMotion(e) { const a = e.accelerationIncludingGravity; if (!J.s || !J.hand || !a || a.x == null) return; const v = Math.hypot(a.x, a.y, a.z); feltAt = Date.now(); if (v < 5) hop(true); else if (v > 8.5) hop(false); }
export function setHand(on) { J.hand = on; hop(false); removeEventListener('devicemotion', onMotion); if (on) addEventListener('devicemotion', onMotion); } // 아이폰 권한은 누른 순간 camui.js 가 askMotion 으로
export const seeing = () => (J.hand ? Date.now() - feltAt < 1000 : Date.now() - C.seen < 700);

export function jrSet(s, names, mine, note) {
  J.s = s; J.names = names; J.mine = mine; J.note = note; if (J.id !== s.id) { J.id = s.id; J.base = J.hopN = C.hopN; J.camAt = 0; }
  if (J.round !== s.round) Object.assign(J, { round: s.round, b: s.n ? beats(s.round) : [], i: 0, hits: 0, cm: 0, img: '', was: {}, trip: 0, pop: 0, snd: -1, t0: 0, skip: 0, done: false });
  for (const u of s.order) { const h = s.hit[u] || 0; if (h > (J.was[u] || 0) && u !== A.me.uid) J.fell.set(u, performance.now()); J.was[u] = h; }
  if (!J.raf) J.raf = requestAnimationFrame(frame);
}
export function jrOff() { if (!J.s) return; J.s = null; cancelAnimationFrame(J.raf); J.raf = 0; J.hop.clear(); J.fell.clear(); J.round = ''; if (J.hand) setHand(false); dropHeads(); }
export const report = () => A.games.send({ a: 'st', r: J.round, k: J.i - J.skip, h: J.hits, c: Math.round(J.cm) });

// 이번 줄을 넘었나: 떠 있던 때가 줄이 지난 때의 앞뒤 WIN 안에 걸치면. 한 번 뛴 것은 줄 하나에만
function clear(tb, now) { const lag = J.hand ? 20 : LAG; const h = C.hops.find((x) => !x.used && x.on - lag <= tb + WIN && (x.off || now) - lag >= tb - WIN); if (h) h.used = true; return !!h; }
function judge(now) {
  const s = J.s, me = A.me.uid, on = J.mine && s.cam[me];
  if (J.mine && C.hopN !== J.hopN) { J.hopN = C.hopN; if (s.ph !== 'reveal') sound.jump(); J.hop.set(me, performance.now()); A.call.broadcast({ t: 'jrj', r: s.id }); }
  if (J.mine && !on && C.hopN > J.base && seeing() && now - J.camAt > 1000) { J.camAt = now; A.games.send({ a: 'cam' }); } // 한 번 뛴 것이 보이면 준비 끝
  if (s.ph !== 'go') { if (s.ph === 'judge' && on && !J.done) { J.done = true; report(); } return; }
  J.t0 = Math.min(J.t0 || Infinity, s.until - GO); // 받을 때마다 조금씩 다른 시각에 줄이 흔들리지 않게 가장 이른 것으로
  if (!on) { while (J.i < J.b.length && J.t0 + J.b[J.i] < now) J.i++; J.skip = J.i; return; }
  if (J.hits >= LIFE) return;
  if (C.up > J.cm && !J.hand) { J.cm = C.up; if (now - J.at > 250 && C.up > 6) { J.at = now; J.img = grab() || J.img; } }
  while (J.i < J.b.length && J.hits < LIFE) {
    const tb = J.t0 + J.b[J.i], ok = now >= tb && clear(tb, now); if (!ok && now < tb + WIN + (J.hand ? 60 : LAG + 60)) break;
    J.i++; if (ok) J.pop = now; else { J.hits++; J.trip = now; J.fell.set(me, performance.now()); sound.caught(); try { navigator.vibrate?.(150); } catch {} }
    if (!ok || J.i % 4 === 0 || J.i === J.b.length) report();
  }
}

// ── 그리기 ──
const circ = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const oval = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); };
function text(t, x, y, f, c = '#16181d', w = 0.28) { g.font = `900 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * w; g.strokeStyle = '#fff'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }
// 사람: (x, 바닥 y), r 머리 반지름, up 뜬 높이(px), 팔은 뛸 때 올라감
function man(x, y, r, c, up, face, o = {}) {
  g.save(); g.translate(x, y); oval(0, 0, r * 0.95 * (1 - Math.min(0.5, up / (r * 6))), r * 0.24, 'rgba(0,0,0,.18)'); g.translate(0, -up); if (o.rot) g.rotate(o.rot); g.globalAlpha = o.al ?? 1;
  const k = Math.min(1, up / (r * 0.8)); oval(-r * 0.38, -r * 0.12 + k * r * 0.1, r * 0.34, r * 0.2, '#16181d'); oval(r * 0.38, -r * 0.12 + k * r * 0.1, r * 0.34, r * 0.2, '#16181d');
  g.fillStyle = c; g.beginPath(); g.moveTo(-r * 0.42, -r * 1.55); g.lineTo(r * 0.42, -r * 1.55); g.lineTo(r * 0.72, -r * 0.28); g.quadraticCurveTo(0, -r * 0.05, -r * 0.72, -r * 0.28); g.closePath(); g.fill();
  if (!o.hands) { circ(-r * (0.86 + k * 0.2), -r * (0.72 + k * 0.7), r * 0.26, '#f2c49b'); circ(r * (0.86 + k * 0.2), -r * (0.72 + k * 0.7), r * 0.26, '#f2c49b'); }
  const hy = -r * 2.3; circ(0, hy, r, c); g.save(); g.beginPath(); g.arc(0, hy, r * 0.88, 0, 7); g.clip(); if (face) g.drawImage(face, -r * 0.88, hy - r * 0.88, r * 1.76, r * 1.76); else { g.fillStyle = '#fff'; g.fillRect(-r, hy - r, r * 2, r * 2); circ(-r * 0.3 + (o.lx || 0) * r, hy, r * 0.11, '#16181d'); circ(r * 0.3 + (o.lx || 0) * r, hy, r * 0.11, '#16181d'); } g.restore(); g.restore();
}
const arc = (at, now, ms) => { const f = (now - at) / ms; return f >= 0 && f < 1 ? 4 * f * (1 - f) : 0; };
function frame() {
  J.raf = 0; const s = J.s; if (!s || !J.c.isConnected) return; J.raf = requestAnimationFrame(frame); const d = Math.min(2, devicePixelRatio || 1), W = Math.round(J.c.clientWidth * d), H = Math.round(J.c.clientHeight * d); if (!W) return; if (J.c.width !== W || J.c.height !== H) { J.c.width = W; J.c.height = H; }
  const now = Date.now(), pn = performance.now(), el = s.ph === 'go' ? now - Math.min(J.t0 || Infinity, s.until - GO) : -1, me = A.me.uid, n = s.order.length; judge(now);
  // 운동장
  const gy = H * 0.62; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#bfe3f7'; g.fillRect(0, 0, W, gy); oval(W * 0.2, gy, W * 0.34, H * 0.13, '#a9d8a0'); oval(W * 0.82, gy, W * 0.4, H * 0.17, '#97cc8f'); circ(W * 0.86, H * 0.14, H * 0.05, '#ffe27a');
  g.fillStyle = '#e2b887'; g.fillRect(0, gy, W, H - gy); g.fillStyle = '#d8ab78'; g.fillRect(0, gy, W, H * 0.014); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = H * 0.008; g.beginPath(); g.ellipse(W / 2, H * 0.86, W * 0.44, H * 0.085, 0, 0, 7); g.stroke();
  // 자리: 여섯 명부터 두 줄
  const two = n > 5, back = two ? Math.floor(n / 2) : 0, per = two ? n - back : n, xl = W * 0.13, xr = W * 0.87, sp = (xr - xl) / (per + 1), r = Math.min(sp * 0.42, H * (two ? 0.075 : 0.095)), fy = H * 0.9, by = fy - r * 1.5;
  const pos = s.order.map((u, i) => { const b = two && i >= per, k = b ? i - per : i, c = b ? back : per; return { u, i, x: xl + ((xr - xl) / (c + 1)) * (k + 1), y: b ? by : two ? fy : H * 0.875, b }; }).sort((a, b) => a.y - b.y);
  // 줄: 0 = 바닥, 지난 뒤 뒤로 올라가 머리 위를 지나 앞으로 내려온다
  let th = 0; if (el >= 0 && J.b.length) { let i = 0; while (i < J.b.length && J.b[i] <= el) i++; const t1 = J.b[i], t0 = i ? J.b[i - 1] : t1 - 1200; if (t1 != null && el > t0) th = ((el - t0) / (t1 - t0)) * Math.PI * 2; if (J.snd !== i) { if (J.snd >= 0) sound.tick(i % 2 === 0, false); J.snd = i; J.sw = 0; } if (t1 != null && !J.sw && t1 - el < 260) { J.sw = 1; sound.swish(); } } else if (s.ph === 'show') th = Math.sin(now / 300) * 0.35;
  const tr = Math.min(H * 0.085, W * 0.07), hx = [W * 0.085, W * 0.915], base = H * 0.875, hand = tr * 1.7, cos = Math.cos(th), front = Math.sin(th) < 0 || Math.abs(th) < 0.3, top = Math.max(hand * 1.35, r * 4.6 - hand);
  const rope = () => { const amp = cos > 0 ? hand : top, z = -Math.sin(th); g.lineCap = 'round'; for (const [c, w] of [['#7a1022', 1.5], ['#e03131', 1]]) { g.strokeStyle = c; g.lineWidth = Math.max(3 * d, H * 0.011) * (1 + z * 0.25) * w; g.beginPath(); for (let i = 0; i <= 36; i++) { const t = i / 36, q = Math.sin(Math.PI * t) ** 0.62; g[i ? 'lineTo' : 'moveTo'](hx[0] + (hx[1] - hx[0]) * t, base - hand + q * amp * cos + q * z * H * 0.03); } g.stroke(); } };
  const swing = (x, k) => circ(x + Math.sin(th) * tr * 0.3 * k, base - hand + cos * tr * 0.3, tr * 0.3, '#f2c49b');
  for (const k of [0, 1]) man(hx[k] + (k ? 1 : -1) * tr * 0.25, base, tr, '#495057', 0, null, { hands: 1, lx: k ? -0.18 : 0.18 }); swing(hx[0], 1); swing(hx[1], 1);
  if (!front) rope();
  for (const p of pos) {
    const u = p.u, out = s.outs.includes(u) || (u === me && J.hits >= LIFE && s.ph === 'go'), c = COL[p.i % 10], fell = pn - (J.fell.get(u) ?? -1e9); let up = arc(J.hop.get(u) ?? -1e9, pn, 400) * r * 1.5;
    if (isBot(u) && el >= 0 && !out && fell > 700) for (const b of J.b) if (Math.abs(el - b) < 210) { up = (1 - ((el - b) / 210) ** 2) * r * 1.4; break; }
    if (u === me && !J.hand && J.mine && C.up > 2 && now - C.seen < 300) up = Math.max(up, Math.min(r * 2.6, (C.up / 20) * r * 1.5));
    const ready = s.ph === 'ready' && !isBot(u) && !s.cam[u]; man(p.x, p.y, p.b ? r * 0.92 : r, c, out ? 0 : up, head(u, pn), { al: out ? 0.4 : ready ? 0.55 : 1, rot: fell < 600 ? Math.sin(fell / 45) * 0.22 * (1 - fell / 600) : 0 });
    if (u === me) { g.strokeStyle = '#16181d'; g.lineWidth = r * 0.14; g.beginPath(); g.arc(p.x, p.y - (out ? 0 : up) - r * 2.3, r * 1.06, 0, 7); g.stroke(); }
    if (s.ph === 'ready' && !ready) text('OK', p.x, p.y - r * 3.7, r * 0.7, '#2f9e44'); else if (fell < 900) text(L('걸렸다!', 'Tripped!'), p.x, p.y - r * 3.8 - (fell / 900) * r * 0.5, Math.max(12 * d, r * 0.62), '#c00');
    if (!two || !p.b) text(String(J.names[u] || A.nameOf(u)).slice(0, 7), p.x, Math.min(H - 9 * d, p.y + r * 0.62), Math.max(10 * d, r * 0.42));
  }
  if (front) rope();
  // 내 기록·하트·안내
  if (J.mine && s.cam[me] && (s.ph === 'go' || s.ph === 'judge')) {
    const q = Math.max(0, 1 - (now - J.pop) / 220), f = H * 0.17 * (1 + q * 0.22); text(String(Math.max(0, J.i - J.skip - J.hits)), W / 2, H * 0.15, f, J.hits >= LIFE ? '#999' : '#16181d', 0.16);
    for (let i = 0; i < LIFE; i++) heart(W - H * (0.055 + i * 0.075), H * 0.05, H * 0.026, i < LIFE - J.hits ? '#e03131' : 'rgba(255,255,255,.7)', d);
    if (J.hits >= LIFE) text(L('끝! 친구들을 응원하세요', "You're out! Cheer them on"), W / 2, H * 0.3, 17 * d); else if (!seeing() && s.ph === 'go') text(J.hand ? L('폰을 손에 들고 뛰세요', 'Hold your phone and jump') : L('캠에 몸이 안 보여요', "The camera can't see you"), W / 2, H * 0.3, 17 * d, '#c00');
    if (now - J.trip < 300) { g.fillStyle = `rgba(224,49,49,${0.35 * (1 - (now - J.trip) / 300)})`; g.fillRect(0, 0, W, H); }
  } else if (J.note) { const f = Math.min(19 * d, W / (J.note.length * 0.78 + 2)); text(J.note, W / 2, H * 0.13, Math.max(13 * d, f)); }
  if (s.ph === 'show' && s.until - now < 3050) text(String(Math.max(1, Math.ceil((s.until - now) / 1000))), W / 2, H * 0.36, H * 0.24);
  // 내 캠을 왼쪽 위에 작게: 몸이 잘 보이는지 확인(준비할 때는 크게)
  const v = J.mine && !J.hand && video(); if (v) { const h = H * (s.ph === 'ready' ? 0.3 : 0.17), w = Math.min(W * 0.34, (h * v.videoWidth) / v.videoHeight), y = s.ph === 'ready' || s.ph === 'show' ? H * 0.2 : 8 * d, k = Math.max(w / v.videoWidth, h / v.videoHeight), ok = seeing(); g.save(); g.beginPath(); g.roundRect(8 * d, y, w, h, 8 * d); g.clip(); g.translate(8 * d + w, y); g.scale(-1, 1); g.drawImage(v, (w - v.videoWidth * k) / 2, (h - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k); g.restore(); g.strokeStyle = ok ? '#2f9e44' : '#e03131'; g.lineWidth = 3 * d; g.beginPath(); g.roundRect(8 * d, y, w, h, 8 * d); g.stroke(); }
}
function heart(a, b, r, f, d) { g.beginPath(); g.moveTo(a, b + r); g.bezierCurveTo(a - r * 1.9, b - r * 0.1, a - r * 0.9, b - r * 1.4, a, b - r * 0.4); g.bezierCurveTo(a + r * 0.9, b - r * 1.4, a + r * 1.9, b - r * 0.1, a, b + r); g.fillStyle = f; g.fill(); g.lineWidth = 1.5 * d; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke(); }
