// 댄스타임(js/games/dance.js) 화면·채점·음악. 노드는 한 번 만들어 옮겨 붙인다.
// 채점: devicemotion 의 가속도(중력 뺀 값)를 박자 앞뒤 170ms 에서 가장 큰 값으로. 멈춰! 는 반대로 가만히 있어야, 빙글빙글은 돈 각도로.
// 아이폰은 센서 권한을 버튼으로 받아야 하고(askMotion), 센서가 없는 기기(PC)는 박자에 맞춰 화면을 누른다.
import { L as tr } from './i18n.js';
import { esc } from './util.js';
import { audio } from './sound.js';
import { BEAT, SEC, N, PLAY, MAX, MOVES, moves } from './games/dance.js';

let A = null; // { mp, games, me, nameOf }
export function initDance(o) { A = o; }

// ── 움직임 센서 ──
const M = { asked: false, at: 0, on: false };
const hasMotion = () => M.at > 0 && performance.now() - M.at < 1500;
// 권한을 물어야 하는데(아이폰) 아직 안 물었고 값도 안 들어옴. 거절하면 화면 누르기로
const needAsk = () => typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function' && matchMedia('(pointer:coarse)').matches && !M.asked && !hasMotion();
function listen() { if (M.on) return; M.on = true; addEventListener('devicemotion', onMotion); }
export async function askMotion() { // 반드시 누른 순간에 부른다(아이폰)
  listen();
  if (!needAsk()) return;
  try { await DeviceMotionEvent.requestPermission(); } catch {}
  M.asked = true;
}
let grav = null;
function onMotion(e) {
  let a = e.acceleration;
  if (!a || a.x == null) { // 중력을 못 빼 주는 기기: 천천히 따라가는 평균을 중력으로 보고 뺀다
    const g = e.accelerationIncludingGravity; if (!g || g.x == null) return;
    grav ||= { x: g.x, y: g.y, z: g.z }; for (const k of ['x', 'y', 'z']) grav[k] += (g[k] - grav[k]) * 0.08;
    a = { x: g.x - grav.x, y: g.y - grav.y, z: g.z - grav.z };
  }
  M.at = performance.now();
  const r = e.rotationRate || {};
  feel(Math.hypot(a.x, a.y, a.z), Math.hypot(r.alpha || 0, r.beta || 0, r.gamma || 0), (e.interval > 1 ? e.interval : (e.interval || 0.016) * 1000) / 1000);
}

// ── 점수: 동작마다 박자 8개(12.5점씩). 박자별 가장 큰 세기를 모아 두고 그 박자가 지나면 더한다 ──
const S = { id: '', t0: 0, seq: [], peak: [], spin: [], pts: 0, done: 0, sentAt: 0, sent: -1 };
const HIT = { shake: 9, up: 6, side: 6, jump: 11 }; // m/s², 이만큼이면 만점
function feel(acc, rot, dt) {
  if (!cur || cur.ph !== 'play') return;
  const el = Date.now() - S.t0, b = Math.round(el / BEAT), near = Math.abs(el - b * BEAT) < 170;
  if (b < 0 || b >= N * SEC) return;
  const k = MOVES[S.seq[Math.floor(b / SEC)]].k;
  if (k === 'freeze' || near) S.peak[b] = Math.max(S.peak[b] || 0, acc);
  if (k === 'spin') S.spin[b] = (S.spin[b] || 0) + rot * Math.min(0.1, dt);
}
function tap() { if (!hasMotion()) feel(12, 0, 0); if (!hasMotion() && cur && cur.ph === 'play') { const b = Math.round((Date.now() - S.t0) / BEAT); if (Math.abs(Date.now() - S.t0 - b * BEAT) < 170) S.spin[b] = 90; } }
function score(el) {
  const upto = Math.min(N * SEC, Math.floor((el - 200) / BEAT) + 1);
  for (; S.done < upto; S.done++) {
    const b = S.done, k = MOVES[S.seq[Math.floor(b / SEC)]].k, p = S.peak[b] || 0;
    let v;
    if (k === 'freeze') v = b % SEC === 0 ? 1 : p < 1.6 ? 1 : p < 3 ? 0.4 : 0; // 첫 박은 멈추는 틈
    else if (k === 'spin') v = Math.min(1, (S.spin[b] || 0) / 70);
    else v = Math.min(1, p / HIT[k]);
    if (k === 'freeze' && !hasMotion() && !S.touched) v = 0; // 아무것도 안 하고 있으면 멈춰 점수도 없음
    S.pts += (v * 100) / SEC;
    grade = k === 'freeze' && b % SEC === 0 ? '' : v > 0.85 ? 'PERFECT' : v > 0.45 ? 'GOOD' : v > 0.15 ? 'OK' : 'MISS';
  }
}
let cur = null, grade = '';

// ── 음악(합성): 4박 킥, 엇박 하이햇, 2·4 박 클랩, 베이스·리드. 멈춰! 구간은 하이햇만 ──
let nextStep = -1;
function music(el) {
  const c = audio(); if (!c) return;
  const { ac, out } = c, STEP = BEAT / 4;
  if (nextStep < 0 || nextStep * STEP < el - 200) nextStep = Math.max(0, Math.ceil(el / STEP));
  while (nextStep * STEP < el + 180 && nextStep < N * SEC * 4) {
    const s = nextStep++, t = Math.max(ac.currentTime, ac.currentTime + (s * STEP - el) / 1000), bar = Math.floor(s / 16), q = s % 16, frz = MOVES[S.seq[Math.floor(s / (SEC * 4))]].k === 'freeze';
    const tone = (f, len, g, type, f1) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + len); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(a); a.connect(out); o.start(t); o.stop(t + len + 0.02); };
    const hiss = (len, g, f) => { const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const h = ac.createBiquadFilter(), a = ac.createGain(); h.type = 'highpass'; h.frequency.value = f; a.gain.value = g; n.buffer = b; n.connect(h); h.connect(a); a.connect(out); n.start(t); };
    if (s % 4 === 2) hiss(0.05, 0.22, 7000);
    if (frz) continue;
    if (s % 4 === 0) tone(150, 0.2, 0.9, 'sine', 45);
    if (q === 4 || q === 12) hiss(0.13, 0.4, 1500);
    const root = [110, 87.31, 130.81, 98][bar % 4]; // Am F C G
    if (s % 4 !== 0) tone(root, 0.11, 0.26, 'sawtooth');
    if ([0, 3, 6, 10, 12].includes(q)) { const f = root * 4 * [1, 1.5, 2, 1.5, 1.189][[0, 3, 6, 10, 12].indexOf(q)]; tone(f, 0.18, 0.12, 'square'); }
  }
}

// ── 화면 ──
// 사람 그림: 머리·몸 + 동작마다 다른 팔다리(폰은 빨간 네모). 두 자세를 박자마다 번갈아
const L = (d) => `<path d="${d}"/>`, PH = (x, y) => `<rect x="${x - 5}" y="${y - 8}" width="10" height="16" rx="2.5" fill="#c00" stroke="none"/>`;
const body = (o = '') => `<circle cx="60" cy="26" r="13"/>${L('M60 40V78')}${o}`;
const POSE = {
  shake: [body(L('M60 48 38 62M60 48 88 40M60 78 46 108M60 78 74 108') + PH(90, 36)), body(L('M60 48 38 62M60 48 86 68M60 78 46 108M60 78 74 108') + PH(88, 72))],
  up: [body(L('M60 48 40 60M60 48 78 14M60 78 46 108M60 78 74 108') + PH(80, 8)), body(L('M60 48 40 60M60 48 82 44M60 78 46 108M60 78 74 108') + PH(85, 40))],
  side: [body(L('M60 48 26 48M60 48 38 38M60 78 40 106M60 78 72 108') + PH(22, 46)), body(L('M60 48 94 48M60 48 82 38M60 78 48 108M60 78 80 106') + PH(98, 46))],
  jump: [body(L('M60 48 36 30M60 48 84 30M60 78 42 92M60 78 78 92') + PH(87, 25)), body(L('M60 48 40 66M60 48 80 66M60 78 50 108M60 78 70 108') + PH(82, 70))],
  spin: [body(L('M60 48 32 54M60 48 88 54M60 78 52 108M60 78 72 100') + PH(92, 54)) + '<path d="M22 98a40 12 0 0 0 76 0m0 0-3 9m3-9-10 2" stroke="#999"/>', body(L('M60 48 88 54M60 48 32 54M60 78 68 108M60 78 48 100') + PH(28, 54)) + '<path d="M98 98a40 12 0 0 1-76 0m0 0 3 9m-3-9 10 2" stroke="#999"/>'],
  freeze: [body(L('M60 48 36 44 36 24M60 48 84 44 84 24M60 78 50 108M60 78 70 108') + PH(84, 18))],
};
const fig = (k, i) => { const p = POSE[k]; return `<svg viewBox="0 0 120 116" aria-hidden="true"><g fill="none" stroke="#434343" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">${p[i % p.length]}</g></svg>`; };
const node = document.createElement('div');
node.className = 'dn';
node.innerHTML = '<div class="dn-bar"><i></i></div><div class="dn-fig"></div><b class="dn-t"></b><div class="dn-g"></div><div class="dn-b"></div>';
const $1 = (q) => node.querySelector(q), barI = $1('.dn-bar i'), figE = $1('.dn-fig'), tE = $1('.dn-t'), gE = $1('.dn-g'), bE = $1('.dn-b');
node.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; S.touched = true; tap(); });
addEventListener('keydown', (e) => { if (e.code !== 'Space' || e.repeat || !cur || !node.isConnected || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return; e.preventDefault(); S.touched = true; tap(); });
bE.addEventListener('click', async (e) => { if (e.target.closest('[data-m]')) { await askMotion(); key = ''; } });

let key = '', raf = 0;
const set = (k, f) => { if (k !== key) { key = k; f(); } };
export function mount(root, p) {
  const s = p && p.game === 'dance' && p.s ? p.s : null;
  cur = s && p.phase === 'play' ? s : null;
  const slot = root && root.querySelector('.dn-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  if (!s) { key = ''; nextStep = -1; return; }
  if (S.id !== s.id) { Object.assign(S, { id: s.id, t0: 0, seq: moves(s.seed), peak: [], spin: [], pts: 0, done: 0, sent: -1, touched: false }); grade = ''; key = ''; nextStep = -1; listen(); }
  // 시작 시각: 받을 때마다 조금씩 늦게 온 만큼 커지므로 가장 이른 값을 쓴다
  const t0 = s.ph === 'ready' ? s.until : s.ph === 'play' ? s.until - PLAY : S.t0;
  if (!S.t0 || t0 < S.t0) S.t0 = t0;
  if (p.phase === 'over') {
    set('over' + s.id + JSON.stringify(s.scores), () => {
      const rank = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), best = s.scores[rank[0]] || 0;
      node.classList.remove('frz'); figE.innerHTML = ''; tE.textContent = tr('최종 점수', 'Final score'); gE.textContent = ''; barI.style.width = '100%';
      bE.innerHTML = `<div class="dr-card dr-rank">${rank.map((u, i) => `<div${best > 0 && (s.scores[u] || 0) === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${esc(p.names?.[u] || A.nameOf(u))}</b><i>${s.scores[u] || 0}</i></div>`).join('')}</div>`;
    });
    return;
  }
  if (!raf && cur) raf = requestAnimationFrame(frame);
}
function frame() {
  raf = 0; const s = cur; if (!s) return;
  raf = requestAnimationFrame(frame);
  const el = Date.now() - S.t0;
  if (el < 0) {
    const sec = Math.ceil(-el / 1000);
    set(`r${sec}${needAsk()}${hasMotion()}`, () => {
      figE.innerHTML = fig('shake', sec); tE.textContent = sec <= 3 ? sec : hasMotion() || needAsk() ? tr('폰을 손에 꼭 쥐세요', 'Hold your phone tight') : tr('박자를 타세요', 'Feel the beat'); barI.style.width = '0';
      gE.textContent = ''; bE.innerHTML = needAsk() ? tr('<button class="g-btn again" data-m="1">움직임 센서 켜기</button>', '<button class="g-btn again" data-m="1">Turn on motion sensor</button>') : hasMotion() ? '' : tr('<span class="op-note">박자에 맞춰 화면이나 스페이스를 누르세요</span>', '<span class="op-note">Tap the screen or Space on the beat</span>');
    });
    return;
  }
  if (el < PLAY && s.order.includes(A.me.uid)) score(el);
  if (el >= PLAY) { score(PLAY + 1000); set('w', () => { tE.textContent = tr('끝!', 'Time!'); gE.textContent = ''; bE.innerHTML = ''; barI.style.width = '100%'; }); }
  else {
    if (!A.mp || s.dj === A.me.uid) music(el); // 멀리 있는 방(온라인)은 모두 자기 기기에서
    const b = Math.floor(el / BEAT), i = Math.floor(b / SEC), m = MOVES[S.seq[i]], nx = MOVES[S.seq[i + 1]];
    barI.style.width = `${(el / PLAY) * 100}%`;
    set(`p${b}${grade}`, () => {
      figE.innerHTML = fig(m.k, b); tE.textContent = m.t; node.classList.toggle('frz', m.k === 'freeze');
      gE.textContent = grade; gE.className = `dn-g ${grade.toLowerCase()}`;
      bE.innerHTML = needAsk() ? tr('<button class="g-btn again" data-m="1">움직임 센서 켜기</button>', '<button class="g-btn again" data-m="1">Turn on motion sensor</button>') : nx ? `<span class="dn-n">${tr('다음', 'Next')} <b>${nx.t}</b> ${SEC - (b % SEC)}</span>` : '';
      try { figE.firstChild.animate([{ transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: BEAT * 0.8, easing: 'ease-out' }); } catch {}
    });
  }
  const now = Date.now(), v = Math.min(MAX, Math.round(S.pts));
  if (s.order.includes(A.me.uid) && v !== S.sent && now - S.sentAt > (el >= PLAY ? 0 : 900)) { S.sent = v; S.sentAt = now; A.games.send({ a: 'sc', r: s.id, v }); }
}
