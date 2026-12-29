// 한 줄 탈출(js/games/rope.js) 화면: 감옥 점프맵을 캔버스에 옆에서 보고, 사람은 캠 얼굴 + 작은 손발, 같은 팀은 줄로 이어 그린다. 다른 팀은 흐리게.
// 내 몸은 여기서 1/60초 걸음으로 움직이고 자리는 'rpp' 로 서로에게, 진행('at')·도착('in')만 호스트에게. 팀에 낀 로봇은 그 팀의 첫 사람 기기가 움직여 함께 보낸다.
import { L as tr } from './i18n.js';
import { esc } from './util.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { level, mover, wave, pressed, body, spawn, step, follower, followStep, ghost, ghostAt, rank, isBot, DT, ROPE, BH, MAX } from './games/rope.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initRope(o) { A = o; }
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), TEAM = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00', '#9c36b5'];
const node = document.createElement('div'); node.className = 'ld rp';
node.innerHTML = `<div class="rp-top"><i class="rp-exit"></i></div><div class="rc-cv"><canvas></canvas></div><div class="rp-pad"><button data-k="l" aria-label="${tr('왼쪽', 'Left')}"><i></i></button><button data-k="r" aria-label="${tr('오른쪽', 'Right')}"><i></i></button><button data-k="j">${tr('점프', 'Jump')}</button></div><div class="ir-end" hidden></div>`;
const q = (s) => node.querySelector(s), top = q('.rp-top'), box = q('.rc-cv'), cv = q('canvas'), g = cv.getContext('2d'), pad = q('.rp-pad'), endEl = q('.ir-end');
let P = null, S = null, names = {}, over = false, mounted = false, raf = 0, W = 0, H = 0, D = 1;
const { head, dropHeads } = makeHeads(() => A, () => names);
const nm = (u) => String(names[u] || A.nameOf(u));

const held = new Set(); let jump = false;
const KEY = { KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', Space: 'j', ArrowUp: 'j', KeyW: 'j' };
const press = (k) => { held.add(k); if (k === 'j') jump = true; };
const PT = new Map(); // 손가락 → 누른 버튼. 왼쪽·오른쪽은 떼지 않고 미끄러뜨려 바꿀 수 있음
const btnAt = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY); return b && pad.contains(b) ? b.closest('button') : null; };
const paintPad = () => { for (const b of pad.children) b.classList.toggle('on', [...PT.values()].includes(b.dataset.k)); };
const setPT = (id, k) => { const old = PT.get(id); if (old === k) return; if (old) { PT.delete(id); if (![...PT.values()].includes(old)) held.delete(old); } if (k) { PT.set(id, k); press(k); } paintPad(); };
pad.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b || over) return; e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch {} setPT(e.pointerId, b.dataset.k); });
pad.addEventListener('pointermove', (e) => { const k = PT.get(e.pointerId); if (k !== 'l' && k !== 'r') return; const n = btnAt(e)?.dataset.k; if (n === 'l' || n === 'r') setPT(e.pointerId, n); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(ev, (e) => setPT(e.pointerId, null));
pad.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => { const k = KEY[e.code]; if (!k || !mounted || over || !P || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); if (!e.repeat) press(k); });
addEventListener('keyup', (e) => { if (KEY[e.code]) held.delete(KEY[e.code]); }); addEventListener('blur', () => { held.clear(); PT.clear(); paintPad(); });

// ── 받기: { x, y, g 땅에 섬, f 보는 쪽, k 죽은 횟수, c 깃발, n 나감, b 로봇들 } ──
export function onRopeData(uid, m) {
  if (!P || m.r !== P.id || uid === A.me.uid || !P.order.includes(uid)) return;
  put(uid, m); const mine = P.team && P.team.includes(uid);
  if (Array.isArray(m.b) && uid === boss(P.teamOf(uid))) for (const b of m.b.slice(0, 3)) if (b && isBot(b.u) && P.teamOf(b.u) === P.teamOf(uid)) put(b.u, b);
  if (mine && P.me) { const c = Math.min(P.L.F.length - 1, Math.floor(+m.c)); if (c > P.me.cp) P.me.cp = c; if (+m.k > P.me.rc) { P.me.rc = Math.floor(+m.k); back(); } }
}
function put(u, m) {
  const x = +m.x, y = +m.y; if (![x, y].every(Number.isFinite)) return; let l = P.net.get(u); if (!l) P.net.set(u, l = []);
  l.push({ x: cl(x, -10, P.L.len + 20), y: cl(y, -20, 60), g: !!m.g, face: m.f < 0 ? -1 : 1, rc: Math.floor(+m.k) || 0, inn: !!m.n, t: performance.now() }); if (l.length > 8) l.shift();
}
function at(u, now) { // 그릴 자리
  if (u === A.me.uid && P.me) return P.me; if (P.fol.has(u)) return P.fol.get(u);
  const k = P.teams.findIndex((t) => t.includes(u)), Q = P.gh.get(k); if (Q) return ghostAt(Q, Math.max(0, P.rt - 0.32 * P.teams[k].indexOf(u)));
  const l = P.net.get(u); if (!l || !l.length) { const b = body(P.teams[k].indexOf(u)); return { x: b.x, y: 0, g: true, face: 1 }; }
  const t = now - 90; let i = l.length - 1; while (i > 0 && l[i - 1].t > t) i--; const b = l[i], a = l[i - 1]; if (!a || t >= b.t || a.rc !== b.rc) return b; const f = cl((t - a.t) / Math.max(1, b.t - a.t), 0, 1); return { ...b, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
const raw = (u) => { if (P.fol.has(u)) return P.fol.get(u); const l = P.net.get(u); return l && l.length ? l[l.length - 1] : null; }; // 줄 셈에는 가장 새 자리
const boss = (t) => t && t.find((u) => !isBot(u) && !S.gone.includes(u));
function back() { spawn(P.me, P.L, P.team.indexOf(A.me.uid)); P.cut = performance.now(); sound.caught(); }

// ── 그리기 ──
let cx = 0, cy = 0, U = 40;
const X = (x) => (x - cx) * U, Y = (y) => H - (y - cy) * U;
const rr = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }, circ = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const hsh = (n) => { const v = Math.sin(n * 91.7) * 43758.5; return v - Math.floor(v); };
function label(t, x, y, f, c = '#16181d', s = '#fff') { g.font = `800 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * 0.32; g.strokeStyle = s; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); }
function wall() { // 뒤 벽돌·창살·횃불
  g.fillStyle = '#39415a'; g.fillRect(0, 0, W, H); const bw = 2.4, bh = 1, ox = cx * 0.55, oy = cy * 0.55; g.fillStyle = '#414a66';
  for (let j = Math.floor(oy / bh); j * bh < oy + H / U + 1; j++) for (let i = Math.floor(ox / bw) - 1; i * bw < ox + W / U + 1; i++) if (hsh(i * 7 + j * 31) > 0.45) rr((i * bw + (j & 1 ? bw / 2 : 0) - ox) * U + 2, H - (j * bh + bh - oy) * U + 2, bw * U - 4, bh * U - 4, 4, '#414a66');
  for (let i = Math.floor(ox / 11); i * 11 < ox + W / U + 3; i++) { const x = (i * 11 + 4 - ox) * U, y = H - (5.6 - oy) * U; if (i % 2) { rr(x, y - 1.7 * U, 1.9 * U, 1.7 * U, 8, '#8fc4ee'); for (let k = 1; k < 4; k++) rr(x + k * 0.475 * U - 3, y - 1.7 * U, 6, 1.7 * U, 0, '#262c40'); } else { const f = 0.24 + Math.sin(performance.now() / 90 + i) * 0.03; circ(x, y - 0.9 * U, U * 1.5, 'rgba(255,180,60,.13)'); rr(x - 0.09 * U, y - 0.8 * U, 0.18 * U, 0.9 * U, 3, '#7a4f2b'); circ(x, y - 0.95 * U, U * f, '#ff8a1f'); circ(x, y - 0.9 * U, U * f * 0.55, '#ffe066'); } }
}
function world(t, ps) {
  const L = P.L, on = (o, w = o.w || 1) => X(o.x) < W + 60 && X(o.x + w) > -60, now = performance.now();
  const e = L.end; if (on(e, 5)) { rr(X(e.x + 0.4), Y(e.y + 2.9), 2.2 * U, 2.9 * U, U * 0.3, '#ffe9a8'); rr(X(e.x + 0.62), Y(e.y + 2.65), 1.76 * U, 2.65 * U, U * 0.2, '#fffbe8'); label(tr('출구', 'EXIT'), X(e.x + 1.5), Y(e.y + 3.4), U * 0.55, '#2f9e44'); }
  for (const f of L.F) if (on(f, 2)) { const got = P.me ? P.me.cp >= L.F.indexOf(f) : false; rr(X(f.x) - 2, Y(f.y + 2.2), 4, 2.2 * U, 2, '#dfe3ea'); g.fillStyle = got ? '#40c057' : '#adb5bd'; g.beginPath(); const w = Math.sin(now / 200) * 0.08; g.moveTo(X(f.x), Y(f.y + 2.2)); g.lineTo(X(f.x + 1.1), Y(f.y + 1.85 + w)); g.lineTo(X(f.x), Y(f.y + 1.45)); g.fill(); }
  for (const s of L.Z) if (on(s, 2)) { const y = s.y + s.ay * wave(s, t), r = s.r * U; rr(X(s.x) - 2, Y(s.y + s.ay), 4, s.ay * U, 2, '#262c40'); g.save(); g.translate(X(s.x), Y(y)); g.rotate(now / 90); g.fillStyle = '#dfe3ea'; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, z = i % 2 ? r * 0.8 : r * 1.06; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * z, Math.sin(a) * z); } g.fill(); circ(0, 0, r * 0.3, '#868e96'); g.restore(); }
  for (const s of L.X) if (on(s)) { const n = 4, w = s.w / n; for (let i = 0; i < n; i++) { g.fillStyle = '#e9ecef'; g.beginPath(); g.moveTo(X(s.x + i * w), Y(s.y)); g.lineTo(X(s.x + (i + 0.5) * w), Y(s.y + 0.55)); g.lineTo(X(s.x + (i + 1) * w), Y(s.y)); g.fill(); } }
  for (const b of L.B) if (on(b)) {
    const x = X(b.x), y = Y(b.y + b.h), w = b.w * U, h = Math.min(b.h * U, H - y + 4); if (h <= 0) continue; g.fillStyle = '#6d7488'; g.fillRect(x, y, w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let j = 0; j * 0.9 < b.h && j < 16; j++) for (let i = -1; i * 1.5 < b.w; i++) { const yy = y + (0.34 + j * 0.9) * U; if (yy > H) break; g.fillStyle = hsh(i * 3 + j * 17 + b.x) > 0.5 ? '#7a8299' : '#737a90'; g.fillRect(x + (i * 1.5 + (j & 1 ? 0.75 : 0)) * U + 1.5, yy + 1.5, 1.5 * U - 3, 0.9 * U - 3); } g.restore(); if (b.w > 1) { g.fillStyle = '#aeb6cc'; g.fillRect(x, y, w, Math.max(4, 0.22 * U)); }
  }
  for (const o of L.O) if (on(o)) { rr(X(o.x), Y(o.y + o.h), o.w * U, o.h * U, 6, '#a0703c'); rr(X(o.x), Y(o.y + o.h), o.w * U, o.h * U * 0.4, 6, '#c08a4e'); }
  for (const o of L.M) { const m = mover(o, t); if (on(m)) { g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 3; g.setLineDash([7, 8]); g.beginPath(); g.moveTo(X(o.x + o.w / 2), Y(o.y + o.h / 2)); g.lineTo(X(o.x + o.ax + o.w / 2), Y(o.y + o.ay + o.h / 2)); g.stroke(); g.setLineDash([]); rr(X(m.x), Y(m.y + m.h), m.w * U, m.h * U, 7, '#e8a317'); rr(X(m.x), Y(m.y + m.h), m.w * U, m.h * U * 0.4, 7, '#ffd043'); } }
  for (const d of L.D) if (on(d, 4) || on({ x: d.a, w: 1 })) {
    const op = pressed(d, ps); d.o = (d.o || 0) + ((op ? 1 : 0) - (d.o || 0)) * 0.2; for (const a of [d.a, d.b]) { const dn = ps.some((p) => Math.abs(p.y - d.y) < 0.3 && Math.abs(p.x - a) < 0.75); rr(X(a - 0.75), Y(d.y + (dn ? 0.08 : 0.2)), 1.5 * U, U * 0.2, 4, op ? '#40c057' : '#e03131'); }
    const hh = d.h * (1 - d.o * 0.92); g.fillStyle = '#20242f'; for (let i = 0; i < 3; i++) g.fillRect(X(d.x + 0.06 + i * 0.24), Y(d.y + d.h), 0.11 * U, hh * U); g.fillRect(X(d.x), Y(d.y + d.h) + hh * U * 0.45, d.w * U, 0.12 * U);
  }
  for (const o of L.tip) if (on(o, 6)) label(o.t, X(o.x + 0.6), Y(o.y), cl(U * 0.4, 12, 20), '#fff', '#16181d');
}
function ropeLine(a, b, c) { // 느슨하면 늘어지고 팽팽하면 곧게
  const x1 = X(a.x), y1 = Y(a.y + BH * 0.42), x2 = X(b.x), y2 = Y(b.y + BH * 0.42), d = Math.hypot(a.x - b.x, a.y - b.y), sag = Math.max(0, ROPE - d) * U * 0.42; if (d > ROPE * 5) return;
  for (const [w, k] of [[U * 0.17, '#4d3620'], [U * 0.1, d > ROPE - 0.12 ? '#ffb066' : '#d9ab6b']]) { g.lineWidth = w; g.strokeStyle = k; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag, x2, y2); g.stroke(); }
}
function guy(u, p, c, me, now) {
  const x = X(p.x), y = Y(p.y), r = U * 0.44, run = p.g && Math.abs((p.px ?? p.x) - p.x) > 0.004, ph = now / 70; p.px = p.x; if (x < -60 || x > W + 60) return;
  for (const e of [-1, 1]) { const s = run ? Math.sin(ph + (e > 0 ? Math.PI : 0)) : 0; g.fillStyle = c; g.beginPath(); g.ellipse(x + (e * 0.19 + s * 0.16) * U, y - U * (0.08 + Math.max(0, s) * 0.12 - (p.g ? 0 : 0.03)), U * 0.17, U * 0.11, 0, 0, 7); g.fill(); }
  const hy = y - U * 0.55; for (const e of [-1, 1]) circ(x + e * r * 1.12, hy + (p.g ? U * 0.16 : -U * 0.2), U * 0.11, '#fff'); circ(x, hy, r + U * 0.06, c); if (me) { g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, hy, r + U * 0.1, 0, 7); g.stroke(); }
  g.save(); g.beginPath(); g.arc(x, hy, r, 0, 7); g.clip(); g.drawImage(head(u, now), x - r, hy - r, r * 2, r * 2); g.restore(); if (!me) label(nm(u).slice(0, 8), x, hy - r - U * 0.3, cl(U * 0.28, 10, 15));
}
function big(t, y, f, c = '#fff', z = 1) { g.save(); g.translate(W / 2, y); g.scale(z, z); g.font = `900 ${f}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = f * 0.16; g.strokeStyle = '#16181d'; g.strokeText(t, 0, 0); g.fillStyle = c; g.fillText(t, 0, 0); g.restore(); }
const SND = { jump: () => sound.jump(), climb: () => sound.stroke(), land: () => sound.step(0), flag: () => sound.ok(), in: () => sound.whistle() };
function frame() {
  raf = 0; if (!P || !S || over || !mounted) return; raf = requestAnimationFrame(frame);
  const now = performance.now(), rt = P.rt = (Date.now() - P.t0) / 1000, p = P.me, me = A.me.uid; if (rt < 0) jump = false; else if (!P.go) { P.go = true; sound.whistle(); }
  if (p && rt > 0) {
    const i = P.team.indexOf(me), us = P.team.filter((u) => u !== me && !S.gone.includes(u)), chain = P.team.filter((u) => !S.gone.includes(u)), ci = chain.indexOf(me); let n = Math.floor(rt / DT) - P.n; if (n > 20) { P.n += n - 20; n = 20; }
    const lead = boss(P.team) === me;
    for (; n > 0; n--) {
      const mates = us.map(raw).filter((m) => m && !m.inn), near = [chain[ci - 1], chain[ci + 1]].filter(Boolean).map(raw).filter((m) => m && !m.inn && (m.rc == null || m.rc === p.rc));
      step(p, P.L, { x: (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0), jump }, near, mates, P.n * DT); jump = false; P.n++;
      if (lead) for (const [u, f] of P.fol) { const j = P.team.indexOf(u), h = raw(P.team[j - 1]) || p; followStep(f, P.team[j - 1] === me ? p : { ...h, rc: p.rc }, P.L, j); }
    }
    for (const e of p.ev) { if (e === 'die') { p.rc++; sound.bump(); try { navigator.vibrate?.(100); } catch {} back(); P.sentAt = 0; break; } SND[e]?.(); } p.ev.length = 0;
    if (now - P.sentAt > 55) { P.sentAt = now; const o = (u, f) => ({ u, x: +f.x.toFixed(2), y: +f.y.toFixed(2), g: f.g ? 1 : 0, f: f.face }); A.call.broadcast({ t: 'rpp', r: P.id, ...o(me, p), k: p.rc, c: p.cp, n: p.inn ? 1 : 0, ...(lead && P.fol.size ? { b: [...P.fol].map(([u, f]) => ({ ...o(u, f), k: p.rc })) } : {}) }); }
    if (S.ph === 'go' && now - P.atAt > 900) { P.atAt = now; A.games.send({ a: 'at', r: P.id, v: Math.max(0, +p.x.toFixed(1)) }); }
    if (S.ph === 'go' && p.inn && now - P.inAt > 1500 && !S.in[me]) { P.inAt = now; A.games.send({ a: 'in', r: P.id, v: Math.round(p.inn * 1000) }); }
  }
  if (!W || !cv.isConnected) return; g.setTransform(D, 0, 0, D, 0, 0);
  const list = P.order.filter((u) => !S.gone.includes(u)).map((u) => ({ u, k: P.teams.findIndex((t) => t.includes(u)), p: at(u, now) })), eye = p || list.slice().sort((a, b) => b.p.x - a.p.x)[0]?.p; if (!eye) return;
  U = Math.max(W / 17, Math.min(W / 10.5, H / 9)); const tx = eye.x - W / U * 0.4, ty = Math.max(-5.4, eye.y - H / U * 0.4), k = P.cam ? 0.14 : 1; P.cam = 1; if (Math.abs(tx - cx) > 25) cx = tx; cx += (tx - cx) * k; cy += (ty - cy) * k * 0.7;
  const T = Math.max(0, rt), mineK = P.team ? P.teams.indexOf(P.team) : -1; wall(); world(T, list.filter((o) => o.k === (mineK < 0 ? 0 : mineK)).map((o) => o.p));
  for (const own of [false, true]) { g.globalAlpha = own || mineK < 0 ? 1 : 0.4; for (let t = 0; t < P.teams.length; t++) { if ((t === mineK) !== own) continue; const m = list.filter((o) => o.k === t); for (let i = 1; i < m.length; i++) ropeLine(m[i - 1].p, m[i].p, TEAM[t]); for (const o of m.filter((o) => o.u !== me)) guy(o.u, o.p, TEAM[t], false, now); const z = m.find((o) => o.u === me); if (z && !(z.p.safe > 0 && rt > 1.2 && Math.floor(now / 90) % 2)) guy(me, z.p, TEAM[t], true, now); } } g.globalAlpha = 1;
  const F = Math.min(W * 0.13, H * 0.17), tf = cl(W * 0.05, 16, 26); if (rt > 0) { g.font = `900 ${tf}px Inter,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.lineWidth = tf * 0.2; g.lineJoin = 'round'; g.strokeStyle = '#16181d'; const t = fmt(p?.inn ? p.inn * 1000 : rt * 1000); g.strokeText(t, 12, 10); g.fillStyle = '#fff'; g.fillText(t, 12, 10); }
  if (rt < 0) { const n = Math.ceil(-rt); if (n <= 3) big(n, H * 0.4, F * 1.5, '#ffd43b', 1 + 0.35 * (-rt - n + 1)); else big(tr('같이 탈출하세요!', 'Escape together!'), H * 0.4, F * 0.75); if (P.cd !== n) { P.cd = n; if (n <= 3) sound.tick(n === 1, true); } }
  else if (p?.inn) big(P.team.every((u) => isBot(u) || S.gone.includes(u) || S.in[u]) ? tr('탈출!', 'Escaped!') : tr('친구를 기다리는 중', 'Waiting for your friend'), H * 0.34, F * 0.75, '#ffd43b');
  else if (p?.taut && !p.g && raw(P.team[Math.max(0, P.team.indexOf(me) - 1)])) label(tr('점프를 눌러 줄을 타요', 'Press jump to climb the rope'), W / 2, H * 0.16, cl(U * 0.42, 13, 20));
  // 맨 위 줄: 출구까지 어디쯤인지 얼굴로
  if (now - P.topAt > 200) { P.topAt = now; for (const o of list) { let c = P.dots.get(o.u); if (!c) { c = document.createElement('canvas'); c.width = c.height = 48; c.style.borderColor = TEAM[o.k % 5]; c.title = nm(o.u); P.dots.set(o.u, c); top.append(c); } c.getContext('2d').drawImage(head(o.u, now), 0, 0, 48, 48); c.style.left = `${cl(o.p.x / P.L.len, 0, 1) * 100}%`; c.style.zIndex = o.u === me ? 2 : 1; } for (const [u, c] of P.dots) if (S.gone.includes(u)) { c.remove(); P.dots.delete(u); } }
}
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
function fit() {
  const st = node.closest('.stage'); if (!st || over) return;
  const w = node.clientWidth, room = Math.max(330, st.clientHeight - (node.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 62), h = Math.round(Math.min(room - 44 - 108, w * (w < 600 ? 1.2 : 0.56))), d = Math.min(w < 600 ? 2 : 1.5, devicePixelRatio || 1);
  if (!w || (W === w && H === h && D === d)) return; W = w; H = h; D = d; box.style.height = `${h}px`; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
}
export function mount(root, p) {
  const s = p && p.game === 'rope' && p.s ? p.s : null, slot = root && root.querySelector('.rp-slot');
  if (slot && node.parentNode !== slot) { slot.appendChild(node); W = 0; } mounted = !!slot; if (!mounted) { held.clear(); PT.clear(); }
  if (!s) { if (P) { for (const c of P.dots.values()) c.remove(); P = null; S = null; dropHeads(); held.clear(); } return; }
  S = s; names = p.names || {}; over = p.phase === 'over'; const me = A.me.uid;
  if (!P || P.id !== s.id) {
    if (P) for (const c of P.dots.values()) c.remove(); const L = level(s.id), team = s.teams.find((t) => t.includes(me)) || null, i = team ? team.indexOf(me) : 0;
    P = { id: s.id, order: s.order, teams: s.teams, team, L, me: team ? body(i) : null, net: new Map(), fol: new Map(), gh: new Map(), dots: new Map(), teamOf: (u) => s.teams.find((t) => t.includes(u)), n: 0, t0: 0, rt: -5, sentAt: 0, atAt: 0, inAt: 0, topAt: 0 }; W = 0; jump = false;
    s.teams.forEach((t, k) => { if (t.every(isBot)) P.gh.set(k, ghost(s.id, k, L)); });
  }
  // 우리 팀 로봇: 팀의 첫 사람 기기가 움직임(그 사람이 나가면 다음 사람이 이어받음)
  if (P.team && boss(P.team) === me) for (const u of P.team) if (isBot(u) && !P.fol.has(u)) { const l = P.net.get(u)?.at(-1), b = body(P.team.indexOf(u)); P.fol.set(u, Object.assign(follower(), { x: l?.x ?? b.x, y: l?.y ?? 0, rc: P.me.rc })); }
  if (!over && s.until) { const t0 = s.ph === 'count' ? s.until : s.until - MAX; if (!P.t0 || t0 < P.t0) P.t0 = t0; }
  top.hidden = box.hidden = pad.hidden = over; endEl.hidden = !over; node.classList.toggle('over', over);
  if (over) { const R = rank(s), h = `<div class="dr-card dr-rank">${R.map((k, i) => `<div${s.fin[k] && !i ? ' class="win"' : ''}><span>${i + 1}</span><b><i class="ld-dot" style="background:${TEAM[k % 5]}"></i>${s.teams[k].map((u) => esc(nm(u))).join(' · ')}</b><i>${s.fin[k] ? fmt(s.fin[k]) : `${Math.round(Math.min(1, (s.prog[k] || 0) / s.len) * 100)}%`}</i></div>`).join('')}</div>`; if (endEl._h !== h) { endEl._h = h; endEl.innerHTML = h; } return; }
  if (mounted) { fit(); if (!raf) raf = requestAnimationFrame(frame); }
}
export const ropeState = () => P; // 테스트용
