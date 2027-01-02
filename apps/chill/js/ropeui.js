// 한 줄 탈출(js/games/rope.js) 화면: 장소를 고르고(사막·공원·도서관·학교·감옥) 점프맵을 캔버스에 옆에서 본다(장소 그림은 ropeart.js). 사람은 캠 얼굴 + 작은 손발, 같은 팀은 줄로 이어 그린다. 다른 팀은 흐리게.
// 내 몸은 여기서 1/60초 걸음으로 움직이고 자리는 'rpp' 로 서로에게, 진행('at')·도착('in')만 호스트에게. 팀에 낀 로봇은 그 팀의 첫 사람 기기가 움직여 함께 보낸다.
import { L as tr } from './i18n.js';
import { esc } from './util.js';
import { sound } from './sound.js';
import { makeHeads } from './heads.js';
import { level, body, spawn, step, follower, followStep, ghost, ghostAt, rank, isBot, DT, ROPE, BH, MAX, STAGES, THEMES } from './games/rope.js';
import { V, view, X, Y, circ, label, sky, world, front } from './ropeart.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initRope(o) { A = o; }
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), TEAM = ['#e03131', '#1c7ed6', '#2f9e44', '#f59f00', '#9c36b5'];
const node = document.createElement('div'); node.className = 'ld rp';
node.innerHTML = `<div class="rp-pick" hidden></div><div class="rp-top"><i class="rp-exit"></i></div><div class="rc-cv"><canvas></canvas></div><div class="rp-pad"><button data-k="l" aria-label="${tr('왼쪽', 'Left')}"><i></i></button><button data-k="r" aria-label="${tr('오른쪽', 'Right')}"><i></i></button><button data-k="j">${tr('점프', 'Jump')}</button></div><div class="ir-end" hidden></div>`;
const q = (s) => node.querySelector(s), top = q('.rp-top'), box = q('.rc-cv'), cv = q('canvas'), g = cv.getContext('2d'), pad = q('.rp-pad'), endEl = q('.ir-end'), pickEl = q('.rp-pick');
let P = null, S = null, names = {}, over = false, mounted = false, raf = 0, W = 0, H = 0, D = 1;
const { head, dropHeads } = makeHeads(() => A, () => names);
const nm = (u) => String(names[u] || A.nameOf(u));

const KB = matchMedia('(hover:hover) and (pointer:fine)').matches; // 키보드로 하는 기기: 아래 버튼 대신 화면을 더 크게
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
const SND = { jump: () => sound.jump(), climb: () => sound.stroke(), land: () => sound.step(0), flag: () => sound.ok(), in: () => sound.whistle(), boing: () => sound.jump(true), hop: () => sound.stroke() };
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
  U = Math.min(H / 6.8, Math.max(W / 17, Math.min(W / 10.5, H / 9))); const tx = eye.x - W / U * 0.4, ty = Math.max(-5.4, eye.y - H / U * 0.3), k = P.cam ? 0.14 : 1; P.cam = 1; if (Math.abs(tx - cx) > 25) cx = tx; cx += (tx - cx) * k; cy += (ty - cy) * k * 0.7; view({ g, W, H, D, cx, cy, U });
  const T = Math.max(0, rt), mineK = P.team ? P.teams.indexOf(P.team) : -1; sky(P.L, T); P.L.hush = S.ph === 'clear' || !!p?.inn; world(P.L, T, list.filter((o) => o.k === (mineK < 0 ? 0 : mineK)).map((o) => o.p), p ? p.cp : -1);
  for (const own of [false, true]) { g.globalAlpha = own || mineK < 0 ? 1 : 0.4; for (let t = 0; t < P.teams.length; t++) { if ((t === mineK) !== own) continue; const m = list.filter((o) => o.k === t); for (let i = 1; i < m.length; i++) ropeLine(m[i - 1].p, m[i].p, TEAM[t]); for (const o of m.filter((o) => o.u !== me)) guy(o.u, o.p, TEAM[t], false, now); const z = m.find((o) => o.u === me); if (z && !(z.p.safe > 0 && rt > 1.2 && Math.floor(now / 90) % 2)) guy(me, z.p, TEAM[t], true, now); } } g.globalAlpha = 1; front(P.L, T);
  const F = Math.min(W * 0.13, H * 0.17), tf = cl(W * 0.05, 16, 26); if (rt > 0) { g.font = `900 ${tf}px Inter,sans-serif`; g.textAlign = 'left'; g.textBaseline = 'top'; g.lineWidth = tf * 0.2; g.lineJoin = 'round'; g.strokeStyle = '#16181d'; const t = fmt(p?.inn ? p.inn * 1000 : rt * 1000); g.strokeText(t, 12, 10); g.fillStyle = '#fff'; g.fillText(t, 12, 10); }
  { const f = cl(W * 0.036, 13, 20), t = `${THEMES[S.th].n} ${S.st + 1}/${STAGES}`; g.font = `800 ${f}px Inter,"Asta Sans",sans-serif`; const w = g.measureText(t).width; label(t, W - 12 - w / 2, 10 + f * 0.6, f, '#fff', '#16181d'); }
  if (rt < 0) { const n = Math.ceil(-rt); if (n <= 3) big(n, H * 0.4, F * 1.5, '#ffd43b', 1 + 0.35 * (-rt - n + 1)); else { big(THEMES[S.th].n, H * 0.17, F); big(tr(`${S.st + 1}단계`, `Stage ${S.st + 1}`), H * 0.17 + F, F * 0.75, '#ffd43b'); if (KB) label(tr('← → 걷기 · 스페이스 점프', '← → to walk · Space to jump'), W / 2, H * 0.17 + F * 1.85, cl(F * 0.3, 13, 18), '#fff', '#16181d'); } if (P.cd !== n) { P.cd = n; if (n <= 3) sound.tick(n === 1, true); } }
  else if (S.ph === 'clear') cleared(F);
  else if (p?.inn) big(P.team.every((u) => isBot(u) || S.gone.includes(u) || S.in[u]) ? tr('통과!', 'Cleared!') : tr('친구를 기다리는 중', 'Waiting for your friend'), H * 0.34, F * 0.75, '#ffd43b');
  else if (p?.taut && !p.g && raw(P.team[Math.max(0, P.team.indexOf(me) - 1)])) label(tr('점프를 눌러 줄을 타요', 'Press jump to climb the rope'), W / 2, H * 0.16, cl(U * 0.42, 13, 20));
  // 맨 위 줄: 출구까지 어디쯤인지 얼굴로
  if (now - P.topAt > 200) { P.topAt = now; for (const o of list) { let c = P.dots.get(o.u); if (!c) { c = document.createElement('canvas'); c.width = c.height = 48; c.style.borderColor = TEAM[o.k % 5]; c.title = nm(o.u); P.dots.set(o.u, c); top.append(c); } c.getContext('2d').drawImage(head(o.u, now), 0, 0, 48, 48); c.style.left = `${cl(o.p.x / P.L.len, 0, 1) * 100}%`; c.style.zIndex = o.u === me ? 2 : 1; } for (const [u, c] of P.dots) if (S.gone.includes(u)) { c.remove(); P.dots.delete(u); } }
}
function cleared(F) { // 한 단계가 끝남: 팀마다 이번 단계 시간
  const one = P.teams.length === 1; big(tr(`${S.st + 1}단계 통과!`, `Stage ${S.st + 1} clear!`), H * 0.18, F * 0.85, '#ffd43b'); const f = cl(W * 0.045, 15, 24);
  rank(S).forEach((k, i) => { const y = H * 0.18 + F * 0.95 + i * f * 1.75, t = one ? fmt(S.fin[k]) : `${i + 1}. ${P.teams[k].map((u) => nm(u).slice(0, 7)).join(' · ')}  ${S.fin[k] ? fmt(S.fin[k]) : '–'}`; label(t, W / 2, y, f, '#fff', TEAM[k % 5]); });
}
// 장소 고르기: 누구나 누르면 시작. 그림은 그 장소 1단계를 그대로 그려 보여 줌, 점 셋 = 이 기기에서 통과한 단계
const best = (() => { try { const v = JSON.parse(localStorage.getItem('chill.rope') || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } })();
function mark(s) { const k = THEMES[s.th]?.k, i = s.teams.findIndex((t) => t.includes(A.me.uid)); if (!k || i < 0 || !s.fin[i] || best[k] >= s.st + 1) return; best[k] = s.st + 1; try { localStorage.setItem('chill.rope', JSON.stringify(best)); } catch {} }
const SHOW = { desert: 'Q', park: 'J', library: 'V', school: 'Z', prison: 'Z' };
function picker() {
  const key = THEMES.map((t) => best[t.k] || 0).join();
  if (pickEl._k !== key) { pickEl._k = key; pickEl._w = 0; pickEl.innerHTML = THEMES.map((t, i) => `<button data-i="${i}"><canvas></canvas><b>${t.n}</b><span>${[1, 2, 3].map((n) => `<i${(best[t.k] || 0) >= n ? ' class="on"' : ''}></i>`).join('')}</span></button>`).join(''); }
  const c0 = pickEl.querySelector('canvas'), w = `${c0.clientWidth}x${c0.clientHeight}`; if (!c0.clientWidth || pickEl._w === w) return; pickEl._w = w;
  pickEl.querySelectorAll('canvas').forEach((c, i) => { const cw = c.clientWidth, ch = c.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!cw) return; c.width = cw * d; c.height = ch * d; const x = c.getContext('2d'), L = level('show', THEMES[i].k, 0), o = L[SHOW[THEMES[i].k]][0], u = Math.max(13, ch / 7.2); x.scale(d, d); view({ g: x, W: cw, H: ch, D: d, cx: o.x + (o.w || 0) / 2 + (o.m === 'roll' ? -6 : 0) - cw / u / 2, cy: -1.9, U: u }); sky(L, 1.3); world({ ...L, tip: [] }, 1.3, [], -1); front(L, 1.3); });
}
pickEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) A.games.send({ a: 'th', v: +b.dataset.i }); });
const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
function fit() {
  const st = node.closest('.stage'); if (!st || over) return;
  const w = node.clientWidth, room = Math.max(330, st.clientHeight - (node.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 62), h = Math.round(Math.min(room - 44 - (KB ? 4 : 108), w * (w < 600 ? 1.2 : 0.5))), d = Math.min(w < 600 ? 2 : 1.5, devicePixelRatio || 1);
  if (!w || (W === w && H === h && D === d)) return; W = w; H = h; D = d; box.style.height = `${h}px`; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
}
export function mount(root, p) {
  const s = p && p.game === 'rope' && p.s ? p.s : null, slot = root && root.querySelector('.rp-slot');
  if (slot && node.parentNode !== slot) { slot.appendChild(node); W = 0; } mounted = !!slot; if (!mounted) { held.clear(); PT.clear(); }
  if (!s) { if (P) { for (const c of P.dots.values()) c.remove(); P = null; S = null; dropHeads(); held.clear(); } return; }
  S = s; names = p.names || {}; over = p.phase === 'over'; const me = A.me.uid;
  const picking = s.ph === 'pick' && !over; pickEl.hidden = !picking; if (picking || !THEMES[s.th]) { top.hidden = box.hidden = pad.hidden = true; endEl.hidden = true; node.classList.remove('over'); if (P) { for (const c of P.dots.values()) c.remove(); P = null; } if (picking && mounted) requestAnimationFrame(() => { if (S?.ph === 'pick' && mounted) picker(); }); return; }
  if (s.ph === 'clear' || over) mark(s);
  if (!P || P.id !== s.id) {
    if (P) for (const c of P.dots.values()) c.remove(); const L = level(s.id, THEMES[s.th].k, s.st), team = s.teams.find((t) => t.includes(me)) || null, i = team ? team.indexOf(me) : 0;
    P = { id: s.id, order: s.order, teams: s.teams, team, L, me: team ? body(i) : null, net: new Map(), fol: new Map(), gh: new Map(), dots: new Map(), teamOf: (u) => s.teams.find((t) => t.includes(u)), n: 0, t0: 0, rt: -5, sentAt: 0, atAt: 0, inAt: 0, topAt: 0 }; W = 0; jump = false;
    s.teams.forEach((t, k) => { if (t.every(isBot)) P.gh.set(k, ghost(s.id, k, L)); });
  }
  // 우리 팀 로봇: 팀의 첫 사람 기기가 움직임(그 사람이 나가면 다음 사람이 이어받음)
  if (P.team && boss(P.team) === me) for (const u of P.team) if (isBot(u) && !P.fol.has(u)) { const l = P.net.get(u)?.at(-1), b = body(P.team.indexOf(u)); P.fol.set(u, Object.assign(follower(), { x: l?.x ?? b.x, y: l?.y ?? 0, rc: P.me.rc })); }
  if (!over && s.until && (s.ph === 'count' || s.ph === 'go')) { const t0 = s.ph === 'count' ? s.until : s.until - MAX; if (!P.t0 || t0 < P.t0) P.t0 = t0; }
  top.hidden = box.hidden = over; pad.hidden = over || KB; endEl.hidden = !over; node.classList.toggle('over', over);
  if (over) { const R = rank(s), h = `<div class="dr-card dr-rank">${R.map((k, i) => `<div${s.done[k] && !i ? ' class="win"' : ''}><span>${i + 1}</span><b><i class="ld-dot" style="background:${TEAM[k % 5]}"></i>${s.teams[k].map((u) => esc(nm(u))).join(' · ')}</b><i>${s.done[k] === STAGES ? fmt(s.sum[k]) : tr(`${s.done[k] || 0}단계 통과`, `${s.done[k] || 0}/${STAGES} cleared`)}</i></div>`).join('')}</div>`; if (endEl._h !== h) { endEl._h = h; endEl.innerHTML = h; } return; }
  if (mounted) { fit(); if (!raf) raf = requestAnimationFrame(frame); }
}
export const ropeState = () => P; // 테스트용
