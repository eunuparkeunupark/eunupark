// 캠 게임 화면: 오렌지 게임·눈싸움·참참참·무궁화 꽃이 피었습니다(캠 칸을 이 화면 안에 크게) + 냠냠(내 캠 위로 음식)·누구 눈코입?(섞은 얼굴).
// 얼굴·움직임은 camsense.js 가 재고, 결과만 호스트에게, 걸린 순간 사진·두 손 사이 오렌지·눈코입 조각은 DataChannel 로 모두에게(서버 저장 없음).
// 메시지: cgs {r,img} 걸린 사진 · cgm {v,x,y,d} 지금 오렌지 크기(cm)·자리 · cgp {r,p:[눈,코,입]} 조각
import { L as tr } from './i18n.js';
import { esc, initial } from './util.js';
import { sound } from './sound.js';
import { C, sense, grab, cut, video, loadingFace } from './camsense.js';
import { SAY, said } from './games/mugung.js';
import { G as MG, mgSet, mgOff, initMugung } from './mugungui.js';
import { items, FOOD } from './games/yum.js';
import { lo, hi } from './games/orange.js';
import { D, dodgeSet, dodgeOff } from './dodgeui.js';
import { J, initJump, jrSet, jrOff, setHand, canHand } from './jumpui.js';
import { askMotion } from './danceui.js';

export const CAM_KEYS = ['orange', 'stare', 'cham', 'mugung', 'yum', 'parts', 'dodge', 'jumprope']; // 캠을 켜고 하는 게임
export const OWN_TILES = ['orange', 'stare', 'cham']; // 캠 칸을 이 화면이 직접 그리는 게임(위 캠 줄을 숨김)
let A = null; // { call, games, me, nameOf, photoOf, streamOf, toast }
export function initCam(o) { A = o; initJump(o); initMugung(o, (r, u) => shots.get(`${r}|${u}`) || ''); }
const isBot = (u) => String(u).startsWith('bot:');
const setT = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const setH = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };

const node = document.createElement('div'); node.className = 'cb';
node.innerHTML = `<div class="cb-top"><span class="dr-n"></span><b class="cb-head"></b><b class="dr-sec"></b></div><div class="cb-sub"></div>
  <div class="cb-mid"></div><div class="cb-play"><div class="cb-star"></div><div class="cb-tiles"></div><div class="cb-cd"></div></div><div class="cb-foot"></div><div class="cb-end"></div>`;
const q = (s) => node.querySelector(s);
const nEl = q('.dr-n'), head = q('.cb-head'), sec = q('.dr-sec'), sub = q('.cb-sub'), mid = q('.cb-mid'), play = q('.cb-play'), star = q('.cb-star'), box = q('.cb-tiles'), cd = q('.cb-cd'), foot = q('.cb-foot'), endEl = q('.cb-end');

// ── 받은 것 ──
const shots = new Map(), orbs = new Map(), cuts = new Map(); // `${round}|${uid}`
const cap = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); };
const isJpg = (s) => typeof s === 'string' && s.length < 120000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
export function onCamData(uid, m) {
  if (m.t === 'cgs' && isJpg(m.img)) { shots.set(`${m.r}|${uid}`, m.img); cap(shots, 40); }
  else if (m.t === 'cgm') { const n = (x, a, b) => Math.max(a, Math.min(b, +x || 0)); orbs.set(uid, { v: n(m.v, 0, 400), x: n(m.x, 0, 1), y: n(m.y, 0, 1), d: n(m.d, 0, 2), at: Date.now() }); }
  else if (m.t === 'cgp' && Array.isArray(m.p) && m.p.length === 3 && m.p.every(isJpg)) { cuts.set(`${m.r}|${uid}`, m.p); cap(cuts, 24); }
}

// ── 캠 칸 ──
let orN = 0; // 그라데이션 id 는 칸마다 따로(숨긴 칸 것을 가리키면 색이 안 나옴)
const ORANGE = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="orG" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#ffc55c"/><stop offset=".45" stop-color="#ff9a1f"/><stop offset="1" stop-color="#e06a00"/></radialGradient></defs><circle cx="50" cy="52" r="47" fill="url(#orG)"/><g fill="#d96400" opacity=".35"><circle cx="30" cy="70" r="1.6"/><circle cx="44" cy="82" r="1.6"/><circle cx="62" cy="76" r="1.6"/><circle cx="76" cy="60" r="1.6"/><circle cx="70" cy="40" r="1.6"/><circle cx="22" cy="50" r="1.6"/><circle cx="52" cy="62" r="1.6"/><circle cx="38" cy="54" r="1.6"/><circle cx="84" cy="46" r="1.6"/><circle cx="58" cy="90" r="1.6"/></g><ellipse cx="33" cy="30" rx="13" ry="8" fill="#fff" opacity=".45" transform="rotate(-35 33 30)"/><path d="M50 12q2-9 9-11" stroke="#6b4a1f" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M52 10q14-15 32-6-13 14-32 6z" fill="#3f9b3a"/></svg>';
// 오렌지를 그 사람 두 손 사이에: o = { x, y, d(영상 폭 기준), v(cm), cls }. 영상은 칸에 꽉 차게 잘려 있으므로 같은 셈으로 옮긴다
function orange(u, o) {
  const t = tiles.get(u); if (!t) return; t.or.hidden = !o; if (!o) return;
  const W = t.el.clientWidth, H = t.el.clientHeight, vw = t.video.videoWidth || W, vh = t.video.videoHeight || H, k = Math.max(W / vw, H / vh), mir = t.video.classList.contains('mirror');
  const px = (o.x - 0.5) * vw * k * (mir ? -1 : 1) + W / 2, py = (o.y - 0.5) * vh * k + H / 2, d = Math.max(24, o.d * vw * k);
  t.or.style.cssText = `left:${px.toFixed(1)}px;top:${py.toFixed(1)}px;width:${d.toFixed(1)}px`; t.or.className = `cb-or ${o.cls || ''}`; setT(t.or.lastChild, `${Math.round(o.v)}`);
}
const tiles = new Map();
function tileOf(u, p, mir) {
  let t = tiles.get(u);
  if (!t) {
    const el = document.createElement('div'); el.className = 'ox-tile cb-tile'; el.dataset.u = u;
    el.innerHTML = '<video autoplay playsinline muted></video><span class="ox-av"></span><img class="cb-shot" alt="" hidden><i class="cb-arr" hidden></i><b class="cb-stamp" hidden></b><b class="cb-pt" hidden></b><i class="cb-m" hidden><i></i></i><i class="cb-or" hidden>' + ORANGE.replaceAll('orG', `orG${++orN}`) + '<b></b></i><b class="ox-nm"></b>';
    t = { el, video: el.querySelector('video'), src: null, k: '', shot: el.querySelector('.cb-shot'), arr: el.querySelector('.cb-arr'), stamp: el.querySelector('.cb-stamp'), pt: el.querySelector('.cb-pt'), m: el.querySelector('.cb-m'), or: el.querySelector('.cb-or') };
    tiles.set(u, t);
  }
  const name = p.names?.[u] || A.nameOf(u), ph = isBot(u) ? '' : A.photoOf(u), k = name + '|' + ph;
  if (t.k !== k) { t.k = k; t.el.querySelector('.ox-nm').textContent = name; t.el.querySelector('.ox-av').innerHTML = ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(isBot(u) ? 'B' : initial(name)); }
  const s = isBot(u) ? null : A.streamOf(u);
  if (t.src !== s) { t.src = s; t.video.srcObject = s; if (s) t.video.play().catch(() => {}); }
  t.el.classList.toggle('vid', !!s);
  t.video.classList.toggle('mirror', mir ?? u === A.me.uid);
  return t;
}
function place(b, us, p, mir) {
  const want = us.map((u) => tileOf(u, p, mir && mir(u)).el);
  if (want.length === b.children.length && want.every((el, i) => b.children[i] === el)) return;
  want.forEach((el, i) => { if (b.children[i] !== el) b.insertBefore(el, b.children[i] || null); });
  while (b.children.length > want.length) b.lastChild.remove();
  for (const u of us) { const t = tiles.get(u); if (t.src) t.video.play().catch(() => {}); }
}
// 칸 꾸미기: shot 걸린 사진 · stamp 도장 · pt 점수 · m 막대(0~1) · arr 화살표(화면 기준 1 오른쪽) · out 흐림 · hi 테두리
function deco(u, o = {}) {
  const t = tiles.get(u); if (!t) return;
  t.el.classList.toggle('out', !!o.out); t.el.classList.toggle('hi', !!o.hi); t.el.classList.toggle('good', !!o.good);
  t.shot.hidden = !o.shot; if (o.shot && t.shot.getAttribute('src') !== o.shot) t.shot.src = o.shot;
  t.stamp.hidden = !o.stamp; if (o.stamp) { setT(t.stamp, o.stamp); t.stamp.classList.toggle('ok', !!o.ok); }
  t.pt.hidden = !o.pt; if (o.pt) setT(t.pt, o.pt);
  t.m.hidden = o.m == null; if (o.m != null) { t.m.firstChild.style.width = `${Math.round(o.m * 100)}%`; t.m.classList.toggle('hot', o.m > 0.7); }
  t.arr.hidden = !o.arr; if (o.arr) t.arr.classList.toggle('l', o.arr < 0);
}
// 남은 화면 높이에 맞춰 칸 열 수를 고른다
function fit(nTiles, hasStar, ar = 0.95) {
  const st = node.closest('.stage'); if (!st) return;
  const W = play.clientWidth || 300, wide = W >= 700, H = Math.max(270, Math.min(660, st.clientHeight - (play.getBoundingClientRect().top - st.getBoundingClientRect().top + st.scrollTop) - 66));
  play.style.height = `${H}px`; play.classList.toggle('wide', wide);
  const w = hasStar && wide ? W * 0.56 : W, h = hasStar && !wide ? H * 0.52 : H; let best = 9, c = 1;
  for (let i = 1; i <= nTiles; i++) { const r = Math.ceil(nTiles / i), d = Math.abs(Math.log((w / i) / (h / r) / ar)) + (i * r - nTiles) * 0.08; if (d < best) { best = d; c = i; } }
  box.style.setProperty('--c', c);
}

// ── 재기: 게임마다 내 캠에서 볼 것 ──
const M = { round: '', cam: '', base: [], hold: 0, sent: false, mAt: 0, peak: 0, dirSent: '', acc: 0, last: 0, over: 0, hidden: 0, cm: 0, lockAt: '' };
let S = null; // 지금 판(내가 참가 중일 때만)
const send = (m) => A.games.send(m);
const med = (l) => (l.length ? l.slice().sort((a, b) => a - b)[l.length >> 1] : 0);
function caught(extra = {}) {
  if (M.sent) return; M.sent = true;
  const r = S.key === 'mugung' ? S.n : S.round, img = grab();
  if (img) { shots.set(`${S.round}|${A.me.uid}`, img); cap(shots, 40); A.call.broadcast({ t: 'cgs', r: S.round, img }); }
  send({ a: 'out', r, ...extra });
}
function frame() {
  const s = S; if (!s || s.key === 'jumprope') return; // 줄넘기는 jumpui.js 가 직접 봄
  const now = Date.now(), face = (C.lm || s.key === 'orange') && now - C.seen < 250;
  if (M.round !== s.round) Object.assign(M, { round: s.round, base: [], hold: 0, sent: false, peak: 0, acc: 0, over: 0, hidden: 0 });
  if (M.cam !== s.id && (s.key === 'mugung' ? C.frames > 3 : face)) { M.cam = s.id; send({ a: 'cam' }); }
  if (s.key === 'orange') {
    const ok = C.orb && now - C.hAt < 350, k = `${s.round}:${s.k}`;
    if (s.ph !== 'turn' || s.cur !== A.me.uid) { M.hold = 0; return; }
    if (ok && now - M.mAt > 110) { M.mAt = now; A.call.broadcast({ t: 'cgm', v: +C.cm.toFixed(1), x: +C.orb.x.toFixed(3), y: +C.orb.y.toFixed(3), d: +C.orb.d.toFixed(3) }); }
    if (!ok || C.cm < lo(s.prev) || C.cm > hi(s.prev) || Math.abs(C.cm - M.cm) > Math.max(2.5, C.cm * 0.09)) { M.hold = 0; M.cm = C.cm; if (!ok) return; }
    if (C.cm >= lo(s.prev) && C.cm <= hi(s.prev)) { M.hold ||= now; if (now - M.hold > 420 && M.lockAt !== k) { M.lockAt = k; send({ a: 'lock', r: s.round, k: s.k, v: +C.cm.toFixed(1) }); } }
  } else if (s.key === 'stare') {
    if (s.ph === 'show' && face) M.base.push(C.blink);
    if (s.ph !== 'go' || M.cam !== s.id) return;
    const t = now - s.start;
    if (t < 250) return;
    if (!face) { M.hidden ||= now; if (now - M.hidden > 1500) caught({ ms: M.hidden - s.start }); return; }
    M.hidden = 0;
    const b = Math.min(0.45, med(M.base));
    if (C.blink > Math.max(0.45, b + (1 - b) * 0.42)) caught({ ms: t });
  } else if (s.key === 'cham') {
    const k = `${s.round}:${s.try}`;
    if (s.ph === 'snap' && M.dirSent !== k) {
      const t = 1400 - (s.until - now);
      if (face && Math.abs(C.yaw) > Math.abs(M.peak)) M.peak = C.yaw;
      if (t > 780) { M.dirSent = k; send({ a: 'dir', r: s.round, k: s.try, v: Math.abs(M.peak) > 0.26 ? Math.sign(M.peak) : 0 }); }
    } else if (s.ph !== 'snap') M.peak = 0;
  } else if (s.key === 'mugung') {
    if (s.ph === 'show') { M.quiet = M.quiet == null || M.qid !== s.id ? C.motion : Math.min(M.quiet * 1.02 + 0.002, Math.max(C.motion, M.quiet * 0.9)); M.qid = s.id; return; }
    const base = Math.min(1.2, M.quiet || 0), m = Math.max(0, Math.min(1, (C.motion - base - 0.5) / 5));
    if (s.ph === 'green') {
      const dt = Math.min(0.4, (now - (M.last || now)) / 1000); M.last = now; M.acc += m * dt * 11;
      if (now - M.mAt > 260 && M.acc > 0.05) { M.mAt = now; send({ a: 'mv', r: s.n, v: +M.acc.toFixed(2) }); M.acc = 0; }
    } else { M.last = 0; }
    if (s.ph === 'red') { const left = s.until - now; if (s.red - left > 650 && left > 120) { M.over = C.motion > base * 1.4 + 1.5 ? M.over + 1 : 0; if (M.over >= 2) caught(); } }
  }
}

// ── 냠냠: 내 캠(거울) + 떨어지는 음식 ──
const Y = { c: document.createElement('canvas'), round: '', list: [], ate: new Map(), pt: 0, sentPt: 0, sentAt: 0, pops: [], raf: 0, bestOpen: 0, img: '' };
Y.c.className = 'cb-yum';
function food(x, k, r) { // 가운데 (0,0), 반지름 r
  x.lineWidth = r * 0.12; x.lineJoin = 'round'; x.strokeStyle = 'rgba(0,0,0,.45)';
  const circ = (a, b, c, f, s) => { x.beginPath(); x.arc(a * r, b * r, c * r, 0, 7); x.fillStyle = f; x.fill(); if (s) x.stroke(); };
  if (k === 'berry') { x.beginPath(); x.moveTo(0, r); x.bezierCurveTo(-1.3 * r, 0.1 * r, -0.9 * r, -0.8 * r, 0, -0.55 * r); x.bezierCurveTo(0.9 * r, -0.8 * r, 1.3 * r, 0.1 * r, 0, r); x.fillStyle = '#e8263d'; x.fill(); x.stroke(); for (const [a, b] of [[-0.4, -0.15], [0.05, -0.2], [0.45, -0.1], [-0.2, 0.25], [0.25, 0.28], [0, 0.6]]) circ(a, b, 0.07, '#ffe08a'); x.beginPath(); for (let i = 0; i < 5; i++) { const t = -Math.PI + i * Math.PI / 4; x.moveTo(0, -0.5 * r); x.lineTo(Math.cos(t) * 0.7 * r, -0.55 * r + Math.sin(t) * 0.45 * r); } x.strokeStyle = '#2f9e44'; x.lineWidth = r * 0.24; x.lineCap = 'round'; x.stroke(); }
  else if (k === 'donut') { x.beginPath(); x.arc(0, 0, r, 0, 7); x.arc(0, 0, r * 0.32, 7, 0, true); x.fillStyle = '#d99a52'; x.fill('evenodd'); x.stroke(); x.beginPath(); x.arc(0, 0, r * 0.66, 0, 7); x.strokeStyle = '#ff7eb0'; x.lineWidth = r * 0.44; x.stroke(); ['#fff', '#ffe14d', '#5bc8ff', '#fff', '#8be07a', '#ffe14d', '#5bc8ff'].forEach((c, i) => { const t = i * 0.9; x.save(); x.rotate(t); x.translate(r * 0.66, 0); x.rotate(i); x.fillStyle = c; x.fillRect(-r * 0.13, -r * 0.04, r * 0.26, r * 0.09); x.restore(); }); }
  else if (k === 'cookie') { circ(0, 0, 1, '#d6a058', 1); for (const [a, b, c] of [[-0.4, -0.35, 0.18], [0.35, -0.45, 0.14], [0.5, 0.2, 0.18], [-0.1, 0.15, 0.17], [-0.5, 0.4, 0.13], [0.15, 0.62, 0.14]]) circ(a, b, c, '#5b3417'); }
  else if (k === 'star') { x.beginPath(); for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 0.5 : 1.15) * r; x[i ? 'lineTo' : 'moveTo'](Math.cos(t) * q, Math.sin(t) * q); } x.closePath(); x.fillStyle = '#ffd21f'; x.shadowColor = '#fff3a0'; x.shadowBlur = r; x.fill(); x.shadowBlur = 0; x.stroke(); }
  else if (k === 'chili') { x.beginPath(); x.moveTo(-0.3 * r, -0.7 * r); x.quadraticCurveTo(0.75 * r, -0.75 * r, 0.45 * r, 0.1 * r); x.quadraticCurveTo(0.2 * r, 0.9 * r, -0.75 * r, 1.05 * r); x.quadraticCurveTo(-0.1 * r, 0.4 * r, -0.3 * r, -0.7 * r); x.fillStyle = '#d3121b'; x.fill(); x.stroke(); x.beginPath(); x.moveTo(0.05 * r, -0.7 * r); x.quadraticCurveTo(0.05 * r, -1.1 * r, 0.4 * r, -1.15 * r); x.strokeStyle = '#2b8a3e'; x.lineWidth = r * 0.22; x.lineCap = 'round'; x.stroke(); }
  else { circ(0, 0.12, 0.88, '#2b2b2b', 1); circ(-0.3, -0.2, 0.2, 'rgba(255,255,255,.55)'); x.fillStyle = '#555'; x.fillRect(-0.24 * r, -0.98 * r, 0.48 * r, 0.3 * r); x.beginPath(); x.moveTo(0, -0.95 * r); x.quadraticCurveTo(0.2 * r, -1.4 * r, 0.6 * r, -1.25 * r); x.strokeStyle = '#c9a36a'; x.lineWidth = r * 0.13; x.stroke(); circ(0.64, -1.24, 0.2 + Math.random() * 0.08, '#ff9d1e'); }
}
function yumDraw() {
  Y.raf = 0; const s = Y.s; if (!s || !Y.c.isConnected) return;
  Y.raf = requestAnimationFrame(yumDraw);
  const cssW = Y.c.clientWidth, cssH = Y.c.clientHeight; if (!cssW) return;
  const d = Math.min(2, devicePixelRatio || 1), W = Math.round(cssW * d), H = Math.round(cssH * d); if (Y.c.width !== W || Y.c.height !== H) { Y.c.width = W; Y.c.height = H; }
  const x = Y.c.getContext('2d'), v = video(); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#2b2b2b'; x.fillRect(0, 0, W, H);
  let mouth = null, R = Math.min(W, H) * 0.058;
  if (v) {
    const k = Math.max(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k, ox = (W - w) / 2, oy = (H - h) / 2;
    x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(v, ox, oy, w, h); x.restore();
    if (C.lm && Date.now() - C.seen < 300) { const fw = C.fw * w; mouth = { x: W - (ox + C.mouth.x * w), y: oy + C.mouth.y * h, r: Math.max(R * 1.25, fw * 0.27), open: C.open > 0.055 }; }
  }
  const now = Date.now(), t = s.ph === 'go' ? 30000 - (s.until - now) : -1;
  if (mouth && s.ph !== 'reveal') { x.beginPath(); x.arc(mouth.x, mouth.y, mouth.r * (mouth.open ? 1 : 0.72), 0, 7); x.lineWidth = 4 * d; x.strokeStyle = mouth.open ? '#ffd21f' : 'rgba(255,255,255,.75)'; if (!mouth.open) x.setLineDash([9 * d, 8 * d]); x.stroke(); x.setLineDash([]); }
  if (s.ph === 'go') {
    if (mouth && mouth.open && C.open > Y.bestOpen) { Y.bestOpen = C.open; if (now - (Y.gAt || 0) > 400) { Y.gAt = now; Y.img = grab(); } }
    for (let i = 0; i < Y.list.length; i++) {
      const it = Y.list[i], f = (t - it.t) / it.d; if (f < 0) break; if (f > 1.15 || Y.ate.has(i)) continue;
      const px = (it.x + Math.sin(f * 7) * it.w) * W, py = -R + f * (H + 2 * R);
      if (S && mouth && mouth.open && Math.hypot(px - mouth.x, py - mouth.y) < mouth.r + R * 0.35) { Y.ate.set(i, 1); const g = FOOD[it.k]; Y.pt = Math.max(0, Y.pt + g); Y.pops.push({ x: px, y: py, at: now, g }); sound.eat(g > 0); continue; }
      x.save(); x.translate(px, py); x.rotate(f * it.r); food(x, it.k, R * (it.k === 'star' ? 1.1 : 1)); x.restore();
    }
    if (S && Y.pt !== Y.sentPt && now - Y.sentAt > 250) { Y.sentPt = Y.pt; Y.sentAt = now; send({ a: 'pt', r: s.round, v: Y.pt }); }
  }
  Y.pops = Y.pops.filter((q) => now - q.at < 700);
  for (const q of Y.pops) { const f = (now - q.at) / 700; x.globalAlpha = 1 - f; x.font = `900 ${Math.round(R * 1.5)}px Inter,sans-serif`; x.textAlign = 'center'; x.lineWidth = 5 * d; x.strokeStyle = '#fff'; x.fillStyle = q.g > 0 ? '#2f9e44' : '#c00'; const tx = q.g > 0 ? `+${q.g}` : String(q.g); x.strokeText(tx, q.x, q.y - f * R * 3); x.fillText(tx, q.x, q.y - f * R * 3); x.globalAlpha = 1; }
}

// ── 누구 눈코입?: 얼굴 하나(눈·코·입 조각) + 고르기 ──
const P = { k: 0, g: [null, null, null], round: '', shot: '' };
const PART = [tr('눈', 'Eyes'), tr('코', 'Nose'), tr('입', 'Mouth')];
node.addEventListener('click', (e) => {
  if (e.target.closest('[data-hand]')) { const on = !J.hand; (on ? askMotion() : Promise.resolve()).then(() => { setHand(on); mount(node.parentNode?.parentNode, last); }); return; } // 아이폰은 누른 순간에만 권한을 물을 수 있음
  const b = e.target.closest('[data-k],[data-w]'); if (!b || !S || S.key !== 'parts' || S.ph !== 'guess') return;
  if (b.dataset.k != null) P.k = +b.dataset.k;
  else { P.g[P.k] = b.dataset.w; send({ a: 'g', r: S.round, k: P.k, v: b.dataset.w }); const n = [1, 2, 3].map((d) => (P.k + d) % 3).find((i) => !P.g[i]); if (n != null) P.k = n; }
  mount(node.parentNode?.parentNode, last);
});

// ── 그리기 ──
let last = null, camGame = '', phase = '', beatN = -1;
export function mount(root, p) {
  last = p;
  const s0 = p && CAM_KEYS.includes(p.game) && p.s ? p.s : null, slot = root && root.querySelector && root.querySelector('.cb-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  if (!s0 || !A) { if (S || phase) { S = null; Y.s = null; dodgeOff(); mgOff(); jrOff(); phase = ''; sense(null, null); for (const [, t] of tiles) { t.video.srcObject = null; t.src = null; } } return; }
  const s = s0, key = p.game, me = A.me.uid, over = p.phase === 'over' || s.ph === 'end', mine = s.order.includes(me) && !over; s.key = key;
  const now = Date.now(), nm = (u) => p.names?.[u] || A.nameOf(u), left = s.until - now;
  if (key === 'stare') s.start = s.until - s.max;
  S = mine ? s : null; node.dataset.g = key; node.classList.toggle('over', over); node.classList.toggle('bare', key === 'jumprope' && !over && s.ph !== 'reveal');
  sense(A.call, mine ? (key === 'jumprope' ? (J.hand ? null : 'jump') : key === 'mugung' ? 'move' : key === 'orange' ? 'hands' : 'face') : null, frame);
  if (mine && camGame !== s.id) { camGame = s.id; if (!A.call.S.cam) A.call.toggleCam().then((ok) => { if (!ok) A.toast(tr('카메라를 켤 수 없어요', "Can't turn on the camera")); }); }
  const ph = `${s.id}|${s.n}|${s.try || 0}|${s.ph}|${over}`, fresh = ph !== phase; phase = ph; // 단계가 막 바뀜(소리·찍기 한 번)
  setT(nEl, over || !s.total || !s.n ? '' : `${s.n}/${s.total}`);
  const timed = !over && ['go', 'guess'].includes(s.ph) && key !== 'stare';
  setH(sec, timed ? `<span data-until="${s.until}"></span>` : ''); if (timed) setT(sec.firstChild, String(Math.max(0, Math.ceil(left / 1000))));
  const count = !over && s.ph === 'show' && left < 3050 ? String(Math.max(1, Math.ceil(left / 1000))) : '';
  if (cd.textContent !== count) { setT(cd, count); if (count) { cd.style.animation = 'none'; void cd.offsetWidth; cd.style.animation = ''; sound.tick(count === '1', false); } }
  mid.hidden = over || !['mugung', 'yum', 'parts', 'dodge', 'jumprope'].includes(key);
  const only = ['yum', 'parts', 'dodge', 'mugung', 'jumprope'].includes(key);
  play.hidden = over || (only && s.ph !== 'ready' && !count);
  play.classList.toggle('only', only);
  endEl.hidden = !over;
  if (over) {
    setT(head, tr('최종 점수', 'Final score')); head.style.fontSize = ''; head.classList.remove('red'); setH(sub, ''); setH(foot, '');
    const val = (u) => (key === 'orange' ? (s.outs.includes(u) || !s.cam[u] && !isBot(u) ? s.outs.indexOf(u) : 99) : key === 'mugung' ? Math.round(s.pos[u] || 0) : s.scores[u] || 0), rank = s.order.slice().sort((a, b) => val(b) - val(a)), top = val(rank[0]);
    setH(endEl, `<div class="dr-card dr-rank">${rank.map((u, i) => `<div${top > 0 && val(u) === top ? ' class="win"' : ''}><span>${i + 1}</span><b>${esc(nm(u))}</b><i>${key === 'orange' ? (s.best[u] ? `${Math.round(s.best[u])}cm` : '') : `${val(u)}${key === 'mugung' ? 'm' : ''}`}</i></div>`).join('')}</div>`);
    place(star, [], p); place(box, [], p); return;
  }
  for (const [u, t] of tiles) if (key !== 'orange' && !t.or.hidden) orange(u, null);
  if (key === 'jumprope') {
    const H = J.hand, note = !mine ? '' : s.ph === 'ready' ? (s.cam[me] ? tr('친구들을 기다리는 중…', 'Waiting for friends…') : H ? tr('폰을 꼭 쥐고 제자리에서 한 번 뛰어 보세요', 'Hold your phone tight and jump once') : !A.call.S.cam ? tr('캠을 켜 주세요', 'Turn on your camera') : C.fail ? tr('AI 를 불러오지 못했어요', "Couldn't load the AI") : loadingFace() ? tr('AI 준비 중…', 'Getting the AI ready…') : now - C.seen > 700 ? tr('뒤로 물러나 상체가 다 보이게', 'Step back so your upper body shows') : tr('제자리에서 한 번 뛰어 보세요', 'Jump once on the spot')) : s.ph === 'show' ? tr('줄이 발밑을 지날 때 뛰세요', 'Jump as the rope reaches your feet') : '';
    setT(head, s.ph === 'reveal' ? tr('넘은 횟수', 'Jumps cleared') : ''); setH(sub, ''); place(star, [], p); place(box, [], p); star.hidden = true; play.style.height = '';
    if (s.ph !== 'reveal') { if (mid.firstChild !== J.c) { mid._h = ''; mid.replaceChildren(J.c); } jrSet(s, p.names || {}, mine, note); } else jrSet(s, p.names || {}, false, '');
    play.hidden = true; mid.hidden = s.ph === 'reveal';
    if (fresh && s.ph === 'judge' && J.img) { shots.set(`${s.round}|${me}`, J.img); A.call.broadcast({ t: 'cgs', r: s.round, img: J.img }); }
    if (fresh && s.ph === 'go') sound.whistle();
    const rk = s.order.slice().sort((a, b) => (s.got[b] || 0) - (s.got[a] || 0)), shot = (u) => shots.get(`${s.round}|${u}`) || '';
    setH(foot, s.ph === 'ready' ? (mine && canHand && !s.cam[me] ? `<button class="g-btn other" data-hand="1">${H ? tr('캠으로 하기', 'Use the camera') : tr('폰 들고 하기', 'Hold the phone instead')}</button>` : '') : s.ph !== 'reveal' ? '' : `<div class="fc-shots">${rk.map((u) => `<div class="fc-shot${s.got[u] && s.got[u] === s.got[rk[0]] ? ' best' : ''}"><div class="fc-ph">${face(u, shot(u), nm(u))}</div><b>${esc(nm(u))}</b><span>${s.cm[u] && !isBot(u) ? `${s.cm[u]}cm ` : ''}<i>${s.got[u] || 0}</i></span></div>`).join('')}</div>`);
    return;
  }
  // 준비: 얼굴(무궁화는 캠)이 잡혔는지 칸마다
  if (s.ph === 'ready') {
    const self = !A.call.S.cam ? tr('캠을 켜 주세요', 'Turn on your camera') : C.fail && key !== 'mugung' ? tr('AI 를 불러오지 못했어요', "Couldn't load the AI") : loadingFace() ? tr('AI 준비 중…', 'Getting the AI ready…') : s.cam[me] ? tr('친구들을 기다리는 중…', 'Waiting for friends…') : key === 'orange' ? tr('어깨까지 보이게 앉아 주세요', 'Sit so your shoulders show') : tr('얼굴을 화면에 보여 주세요', 'Show your face on camera');
    setT(head, mine ? self : tr('준비 중…', 'Getting ready…')); setH(sub, ''); setH(foot, ''); mid.hidden = key !== 'mugung';
    if (key === 'mugung') { showMg(s, p, mine ? self : tr('준비 중…', 'Getting ready…')); play.hidden = true; return; }
    play.hidden = !OWN_TILES.includes(key); if (play.hidden) return;
    place(star, [], p); place(box, s.order, p); star.hidden = true; fit(s.order.length, false, key === 'orange' ? 1.4 : 0.95);
    for (const u of s.order) { const ok = isBot(u) || s.cam[u]; deco(u, { stamp: ok ? 'OK' : '', ok, out: !ok }); }
    return;
  }
  const shot = (u) => shots.get(`${s.round}|${u}`) || '', pts = (u) => (s.pts && s.pts[u] ? `+${s.pts[u]}` : '');
  if (key === 'orange') {
    star.hidden = true; place(star, [], p); place(box, s.order, p); fit(s.order.length, false, 1.4);
    const my = s.cur === me, now1 = C.orb && now - C.hAt < 450, L = lo(s.prev), H = hi(s.prev), big = s.ph === 'turn' || s.ph === 'ok';
    const mineBad = my && s.ph === 'turn' ? (!now1 ? tr('두 손이 다 보이게 해 주세요', 'Keep both hands in view') : C.cm < L ? tr('더 크게!', 'Bigger!') : C.cm > H ? tr('너무 커요!', 'Too big!') : tr('그대로!', 'Hold it!')) : '';
    setT(head, s.ph === 'show' ? (my ? tr('내가 먼저! 작은 오렌지부터', 'You go first! Start small') : tr(`${nm(s.cur)}부터 작은 오렌지`, `First up: ${nm(s.cur)}, start small`)) : s.ph === 'fail' ? tr(`${nm(s.last)} 탈락!`, `${nm(s.last)} is out!`) : s.ph === 'ok' ? tr('오렌지!', 'Orange!') : mineBad || nm(s.cur));
    head.classList.toggle('big', big); head.style.fontSize = s.ph === 'ok' ? `${Math.min(64, 24 + s.prev * 0.4)}px` : ''; head.classList.toggle('red', s.ph === 'turn' && my && now1 && C.cm > H);
    setH(sub, s.ph === 'show' ? (s.n === 1 ? tr('<span class="cb-tip">앞 사람보다 조금 더 크게, 오렌지!</span>', '<span class="cb-tip">Orange! A little bigger than the last one</span>') : '') : big ? `<span class="cb-tip">${s.ph === 'ok' || !s.prev ? (s.prev ? `${Math.round(s.prev)}cm` : tr('작게 시작', 'Start small')) : `${Math.round(L)}~${Math.round(H)}cm`}</span>` : '');
    for (const u of s.order) {
      const cur = s.cur === u, live1 = u === me ? (now1 ? { ...C.orb, v: C.cm } : null) : orbs.get(u) && now - orbs.get(u).at < 900 ? orbs.get(u) : null, fake = (v) => ({ x: 0.5, y: 0.62, d: Math.min(0.95, v / 130), v });
      let o = null;
      if (cur && s.ph === 'turn') o = live1 && { ...live1, cls: live1.v > H ? 'bad' : live1.v >= L ? 'ok' : '' };
      else if (cur && s.ph === 'ok') o = { ...(live1 || (tiles.get(u)?.last?.k === s.round ? tiles.get(u).last : fake(s.prev))), v: s.prev, cls: 'done' };
      if (live1 && cur) tiles.get(u).last = { ...live1, k: s.round };
      orange(u, o);
      deco(u, { hi: cur && big, out: s.outs.includes(u) && !(s.ph === 'fail' && s.last === u), stamp: s.outs.includes(u) ? tr('탈락', 'Out') : '', pt: s.cm[u] && !(cur && big) ? `${Math.round(s.cm[u])}cm` : '', m: cur && s.ph === 'turn' ? Math.max(0, Math.min(1, left / s.lim)) : null });
    }
    if (fresh && s.ph === 'ok') sound.orange(s.prev); if (fresh && s.ph === 'fail') sound.out(); if (fresh && s.ph === 'turn' && my) sound.turn();
  } else if (key === 'stare') {
    star.hidden = true; place(star, [], p); place(box, s.order, p); fit(s.order.length, false);
    const t = Math.max(0, now - s.start), n = Object.keys(s.fell).length;
    setT(head, s.ph === 'show' ? tr('눈을 크게 뜨고 준비', 'Open your eyes wide') : s.ph === 'go' ? tr('깜빡이면 탈락!', "Blink and you're out!") : s.ph === 'judge' ? tr('끝!', 'Time!') : tr('버틴 시간', 'Time survived'));
    setT(sec, s.ph === 'go' ? (t / 1000).toFixed(1) : ''); setH(sub, '');
    for (const u of s.order) { const o = s.fell[u]; deco(u, { shot: o != null ? shot(u) : '', stamp: o != null ? (o ? tr(`${(o / 1000).toFixed(1)}초`, `${(o / 1000).toFixed(1)}s`) : tr('캠 없음', 'No camera')) : s.ph === 'reveal' ? tr('승리', 'Winner') : '', ok: o == null, pt: pts(u), good: s.ph === 'reveal' && s.pts?.[u] === 3, out: o === 0 }); }
    if (M.outN !== n + s.round) { if (n && M.outN && s.ph !== 'show') sound.caught(); M.outN = n + s.round; }
  } else if (key === 'cham') {
    // 마주 본 것처럼: 내가 공격이면 나는 거울·수비는 그대로, 아니면 공격은 그대로·수비는 모두 거울 → 같은 쪽을 봤으면 화면에서도 같은 쪽
    const boss = s.star === me, mir = (u) => (u === s.star ? boss : !boss), scr = (u) => (s.dirs[u] || 0) * (mir(u) ? -1 : 1);
    star.hidden = false; place(star, [s.star], p, mir); place(box, s.order.filter((u) => u !== s.star), p, mir); fit(s.order.length - 1, true);
    const bn = s.ph === 'beat' ? (left > 650 ? 1 : 2) : s.ph === 'snap' ? 3 : 0;
    if (bn && beatN !== `${s.round}:${s.try}:${bn}`) { beatN = `${s.round}:${s.try}:${bn}`; sound.drum(bn === 3); }
    setT(head, s.ph === 'show' ? (boss ? tr('내가 공격! 마지막 참에 고개를 돌려요', 'You attack! Turn your head on the last beat') : tr(`${nm(s.star)} 님 공격! 반대쪽을 보세요`, `${nm(s.star)} attacks! Look the other way`)) : bn ? [tr('참', 'Ready'), tr('참 참', 'Set'), tr('참 참 참!', 'Look!')][bn - 1] : s.miss ? tr('공격이 고개를 안 돌렸어요', "The attacker didn't turn") : s.now.length ? tr(`${s.now.length}명 걸렸어요`, `${s.now.length} caught`) : tr('모두 피했어요', 'Everyone dodged'));
    head.classList.toggle('big', !!bn); setH(sub, s.try ? Array.from({ length: s.tries }, (_, i) => `<i class="cb-dot${i < s.try ? ' on' : ''}"></i>`).join('') : '');
    deco(s.star, { hi: true, arr: s.ph === 'hit' ? scr(s.star) : 0 });
    for (const u of s.order) if (u !== s.star) { const c = s.caught.includes(u), nw = s.now.includes(u), hit = s.ph === 'hit'; deco(u, { arr: hit && (nw || !c) ? scr(u) : 0, stamp: nw && hit ? (s.dirs[u] ? tr('걸림!', 'Caught!') : tr('안 돌림', "Didn't turn")) : c ? tr('걸림!', 'Caught!') : '', out: c && !(nw && hit), good: hit && !s.miss && !c && (isBot(u) || s.cam[u]) }); }
    if (fresh && s.ph === 'hit') (s.now.length ? sound.caught() : s.miss ? sound.bad() : sound.ok());
  } else if (key === 'mugung') {
    const red = s.ph === 'red', f = s.ph === 'green' ? Math.min(SAY.length, Math.floor(said(s.beat, Math.min(1, (s.dur - left) / Math.max(1, s.dur - 150))) * SAY.length) + 1) : 0;
    if (f && beatN !== `${s.n}:${f}`) { beatN = `${s.n}:${f}`; sound.chant(f - 1); }
    setT(head, ''); setH(sub, '');
    showMg(s, p, s.ph === 'show' ? tr('외칠 때 움직이고, 돌아보면 멈춰요', 'Move while it chants, freeze when it turns') : '', f);
    const hk = `${s.n}:${s.hit.length}`; if (M.hk !== hk) { if (s.hit.length && red) sound.caught(); M.hk = hk; }
  } else if (key === 'yum') {
    if (mid.firstChild !== Y.c) { mid._h = ''; mid.replaceChildren(Y.c); }
    place(star, [], p); place(box, [], p); star.hidden = true; play.style.height = '';
    if (Y.round !== s.round) Object.assign(Y, { round: s.round, list: items(s.round), ate: new Map(), pt: 0, sentPt: 0, pops: [], bestOpen: 0, img: '' });
    Y.s = s; if (!Y.raf) Y.raf = requestAnimationFrame(yumDraw);
    if (fresh && s.ph === 'judge' && mine) { send({ a: 'pt', r: s.round, v: Y.pt }); if (Y.img) { shots.set(`${s.round}|${me}`, Y.img); A.call.broadcast({ t: 'cgs', r: s.round, img: Y.img }); } }
    setT(head, s.ph === 'show' ? tr('입을 벌려 받아먹어요', 'Open your mouth to eat') : s.ph === 'go' ? tr(`${Y.pt}점`, `${Y.pt} pts`) : s.ph === 'judge' ? tr('끝!', 'Time!') : tr('가장 크게 벌린 순간', 'Biggest bite')); setH(sub, '');
    mid.hidden = s.ph === 'reveal';
    setH(foot, s.ph !== 'reveal' ? '' : `<div class="fc-shots">${s.order.slice().sort((a, b) => (s.got[b] || 0) - (s.got[a] || 0)).map((u, i) => `<div class="fc-shot${i ? '' : ' best'}"><div class="fc-ph">${face(u, shot(u), nm(u))}</div><b>${esc(nm(u))}</b><span><i>${s.got[u] || 0}</i></span></div>`).join('')}</div>`);
  } else if (key === 'dodge') {
    if (mid.firstChild !== D.c) { mid._h = ''; mid.replaceChildren(D.c); }
    place(star, [], p); place(box, [], p); star.hidden = true; play.style.height = '';
    dodgeSet(s, mine && !!s.cam[me], send);
    if (fresh && s.ph === 'judge' && mine && D.img) { shots.set(`${s.round}|${me}`, D.img); A.call.broadcast({ t: 'cgs', r: s.round, img: D.img }); }
    const tm = (u) => (s.ms[u] >= 45000 ? tr('끝까지!', 'To the end!') : tr(`${Math.floor((s.ms[u] || 0) / 1000)}초`, `${Math.floor((s.ms[u] || 0) / 1000)}s`)), rk = s.order.slice().sort((a, b) => (s.got[b] || 0) - (s.got[a] || 0));
    setT(head, s.ph === 'show' ? tr('머리를 움직여 피하세요', 'Move your head to dodge') : s.ph === 'go' ? (mine && s.outs.includes(me) ? tr(`${tm(me)} 버팀`, `Lasted ${tm(me)}`) : D.stars ? tr(`별 ${D.stars}개`, `Stars: ${D.stars}`) : tr('피하세요!', 'Dodge!')) : s.ph === 'judge' ? tr('끝!', 'Time!') : tr('버틴 시간', 'Time survived')); setH(sub, '');
    mid.hidden = s.ph === 'reveal';
    setH(foot, s.ph !== 'reveal' ? '' : `<div class="fc-shots">${rk.map((u) => `<div class="fc-shot${s.got[u] === s.got[rk[0]] ? ' best' : ''}"><div class="fc-ph">${face(u, shot(u), nm(u))}</div><b>${esc(nm(u))}</b><span>${tm(u)} <i>${s.got[u] || 0}</i></span></div>`).join('')}</div>`);
  } else {
    place(star, [], p); place(box, [], p); star.hidden = true; play.style.height = '';
    if (P.round !== s.round) Object.assign(P, { round: s.round, g: [null, null, null], k: 0 });
    if (s.ph === 'shot' && P.shot !== s.round) { // 찰칵: 얼굴이 안 잡혔으면 잡힐 때까지(이 단계 동안) 다시
      if (fresh) sound.shutter();
      const c = mine && left > 250 ? cut() : null;
      if (c) { P.shot = s.round; cuts.set(`${s.round}|${me}`, c); A.call.broadcast({ t: 'cgp', r: s.round, p: c }); send({ a: 'have', r: s.round }); }
    }
    const rev = s.ph === 'reveal';
    setT(head, s.ph === 'show' ? tr('재밌는 표정을 지어 보세요', 'Make a funny face') : s.ph === 'shot' ? tr('찰칵!', 'Click!') : rev ? tr('정답', 'Answer') : tr('누구 얼굴일까요?', 'Whose face is it?')); setH(sub, '');
    const im = (i) => cuts.get(`${s.round}|${s.src[i]}`)?.[i];
    setH(mid, s.src ? `<div class="cb-face${rev ? ' rev' : ''}">${[0, 1, 2].map((i) => `<div class="cb-pc p${i}">${im(i) ? `<img src="${im(i)}" alt="">` : ''}</div>`).join('')}</div>` : `<div class="cb-face wait">${kidFace()}</div>`);
    const mineG = P.g, row = (i) => rev ? `<div class="cb-ans${mineG[i] === s.src[i] ? ' ok' : ''}"><span>${PART[i]}</span><b>${esc(nm(s.src[i]))}</b></div>` : `<button class="cb-ans${P.k === i ? ' on' : ''}" data-k="${i}"><span>${PART[i]}</span><b>${mineG[i] ? esc(nm(mineG[i])) : '?'}</b></button>`;
    setH(foot, !s.src ? '' : `<div class="cb-anss">${[0, 1, 2].map(row).join('')}</div>${rev ? `<div class="cb-gets">${s.order.map((u) => `<span class="${s.pts?.[u] ? 'ok' : ''}">${esc(nm(u))} +${s.pts?.[u] || 0}</span>`).join('')}</div>` : mine ? `<div class="cb-who">${s.have.map((u) => `<button data-w="${esc(u)}"${mineG[P.k] === u ? ' class="on"' : ''}>${esc(nm(u))}</button>`).join('')}</div>` : ''}`);
    if (fresh && rev) (s.pts?.[me] ? sound.ok() : sound.bad());
  }
}
function showMg(s, p, note, f = 0) { if (mid.firstChild !== MG.c) { mid._h = ''; mid.replaceChildren(MG.c); } place(star, [], p); place(box, [], p); star.hidden = true; play.style.height = ''; mgSet(s, p.names || {}, note, f); }
const kidFace = () => '<svg viewBox="0 0 120 120"><ellipse cx="60" cy="60" rx="44" ry="54" fill="none" stroke="#999" stroke-width="4" stroke-dasharray="9 8"/></svg>';
function face(u, img, name) { const ph = isBot(u) ? '' : A.photoOf(u); return img ? `<img src="${img}" alt="">` : `<span class="fc-av">${ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(isBot(u) ? 'B' : initial(name))}</span>`; }
// 박자·시계가 있는 게임은 더 자주 그린다(app.js 는 0.25초마다)
setInterval(() => { if (last && node.isConnected && S) mount(node.parentNode?.parentNode, last); }, 60);
