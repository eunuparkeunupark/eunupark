// 뭘 그렸게?(js/games/draw.js) 화면: 무대 패널 안 그림판(4:3 캔버스)·위 줄(단어/빈칸·주제·남은 초)·아래 줄(그리는 사람 = 색·굵기·지우개·
// 되돌리기·전체 지우기, 맞히는 사람 = 정답 입력칸)·캔버스 위 안내(단어 고르기·정답 공개·최종 점수).
// 노드는 한 번 만들어 렌더가 바뀌어도 옮겨 붙이기만 한다(그림·입력 중인 글자가 날아가지 않게).
// 획은 서버에 남기지 않는다: 그리는 사람이 DataChannel 'cmk' 로 모두에게 50ms 묶음
//   {r: 판 id, i: 획 번호, c: 색, w: 굵기, p: [x,y,…](가로 0..1000·세로 0..750 정수)} · 지우기 {r, x:1} · 되돌리기 {r, u: 획 번호}
// 새로 연결된 사람에게는 그리는 사람이 그 판 획 전체 {r, all: […]} 를 다시 보낸다.
import { L } from './i18n.js';
import { esc } from './util.js';

const W = 1000, H = 750;
const COLORS = ['#111111', '#868686', '#e03131', '#f08c00', '#f2c200', '#2f9e44', '#1971c2', '#7048e8', '#8b5a2b'];
const SIZES = [4, 10, 24];
const ERASER = '#ffffff';
const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IC = {
  undo: 'M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62A7.96 7.96 0 0 1 12.5 10.5c3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
  trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z',
  eraser: 'M16.24 3.56l4.95 4.94a2 2 0 0 1 0 2.83L12 20.53A5 5 0 0 1 8.46 22H6.24L2.81 18.56a2 2 0 0 1 0-2.83L13.41 3.56a2 2 0 0 1 2.83 0zM4.22 15.15l3.54 3.54c.24.24.56.38.9.38h1.79l2.25-2.25-4.95-4.95-3.53 3.28z',
  send: 'M2.01 21L23 12 2.01 3 2 10l15 2-15 2z',
};

let A = null; // { call, games, me, nameOf }
export function initDraw(o) { A = o; }

// ── 말풍선 신선도(틀린 답은 처음 본 뒤 ms 동안만) ──
const seen = new Map();
export function fresh(k, ms) {
  const now = Date.now();
  if (!seen.has(k)) seen.set(k, now);
  if (seen.size > 300) for (const [x, t] of seen) if (now - t > 60000) seen.delete(x);
  return now - seen.get(k) < ms;
}

// ── 획 ──
let round = '', strokes = new Map(), nextI = 0; // 지금 판의 획: i → { c, w, p: [] }
function setRound(r) { if (r === round) return; round = r; strokes = new Map(); nextI = 0; redraw(); pen.c = COLORS[0]; pen.w = SIZES[1]; pen.erase = false; paintTools(); }

// ── 노드 ──
const node = document.createElement('div');
node.className = 'dr-box';
node.innerHTML = `<div class="dr-top"><div class="dr-w"></div><b class="dr-sec"></b></div>
  <div class="dr-cv"><canvas></canvas><div class="dr-over"></div></div>
  <div class="dr-bot">
    <div class="dr-tools" hidden>
      <span class="dr-cols">${COLORS.map((c, k) => `<button class="dr-c${k ? '' : ' on'}" data-c="${c}" style="--c:${c}" aria-label="${L('색', 'Color')}"></button>`).join('')}</span>
      <span class="dr-sz">${SIZES.map((s, k) => `<button class="dr-s${k === 1 ? ' on' : ''}" data-s="${s}" aria-label="${L(`굵기 ${k + 1}`, `Size ${k + 1}`)}"><i style="--d:${6 + k * 6}px"></i></button>`).join('')}</span>
      <span class="dr-act"><button class="dr-e" aria-label="${L('지우개', 'Eraser')}" title="${L('지우개', 'Eraser')}">${SVG(IC.eraser)}</button><button class="dr-u" aria-label="${L('되돌리기', 'Undo')}" title="${L('되돌리기', 'Undo')}">${SVG(IC.undo)}</button><button class="dr-x" aria-label="${L('전체 지우기', 'Clear')}" title="${L('전체 지우기', 'Clear')}">${SVG(IC.trash)}</button></span>
    </div>
    <form class="dr-form" hidden><input class="dr-in" maxlength="30" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" placeholder="${L('정답 입력', 'Type your guess')}"><button class="dr-go" aria-label="${L('보내기', 'Send')}">${SVG(IC.send)}</button></form>
  </div>`;
const cv = node.querySelector('canvas'), g2 = cv.getContext('2d');
const top = node.querySelector('.dr-w'), sec = node.querySelector('.dr-sec'), over = node.querySelector('.dr-over');
const tools = node.querySelector('.dr-tools'), form = node.querySelector('.dr-form'), inp = node.querySelector('.dr-in');
const pen = { c: COLORS[0], w: SIZES[1], erase: false };

// 캔버스 크기: 보이는 크기 × 화면 배율, 바뀌면 다시 그림
let scale = 1;
function fit() {
  const r = cv.getBoundingClientRect(); if (!r.width) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (cv.width === w && cv.height === h) return;
  cv.width = w; cv.height = h; scale = w / W; redraw();
}
try { new ResizeObserver(fit).observe(cv); } catch {}
function seg(s, from) {
  const p = s.p; if (p.length < 2) return;
  g2.strokeStyle = s.c; g2.fillStyle = s.c; g2.lineWidth = s.w * scale; g2.lineCap = 'round'; g2.lineJoin = 'round';
  if (p.length === 2) { g2.beginPath(); g2.arc(p[0] * scale, p[1] * scale, (s.w * scale) / 2, 0, Math.PI * 2); g2.fill(); return; }
  const k = Math.max(0, from - 2);
  g2.beginPath(); g2.moveTo(p[k] * scale, p[k + 1] * scale);
  for (let i = k + 2; i < p.length; i += 2) g2.lineTo(p[i] * scale, p[i + 1] * scale);
  g2.stroke();
}
function redraw() {
  g2.fillStyle = '#fff'; g2.fillRect(0, 0, cv.width, cv.height);
  for (const s of [...strokes.keys()].sort((a, b) => a - b).map((i) => strokes.get(i))) seg(s, 0);
}

// ── 그리기(차례인 사람만) ──
let drawing = null, sent = 0, flushT = 0;
const canDraw = () => { const p = A && A.games.st.pub, s = p && p.phase === 'play' && p.game === 'draw' ? p.s : null; return !!s && s.ph === 'draw' && s.cur === A.me.uid; };
const pos = (e) => { const r = cv.getBoundingClientRect(); return [Math.round(Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W))), Math.round(Math.max(0, Math.min(H, ((e.clientY - r.top) / r.height) * H)))]; };
cv.addEventListener('pointerdown', (e) => {
  if (!canDraw() || e.button > 0) return;
  e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {}
  const i = nextI++, s = { c: pen.erase ? ERASER : pen.c, w: pen.erase ? 36 : pen.w, p: pos(e) };
  strokes.set(i, s); drawing = { i, s }; sent = 0; seg(s, 0); queue();
});
cv.addEventListener('pointermove', (e) => {
  if (!drawing) return;
  const [x, y] = pos(e), p = drawing.s.p;
  if (Math.abs(x - p[p.length - 2]) + Math.abs(y - p[p.length - 1]) < 3) return;
  p.push(x, y); seg(drawing.s, p.length - 2); queue();
});
const end = () => { if (!drawing) return; flush(); drawing = null; };
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('lostpointercapture', end);
function queue() { if (!flushT) flushT = setTimeout(flush, 50); }
function flush() {
  clearTimeout(flushT); flushT = 0;
  if (!drawing || !A) return;
  const { i, s } = drawing, pts = s.p.slice(sent);
  if (!pts.length) return;
  A.call.broadcast({ t: 'cmk', r: round, i, c: s.c, w: s.w, p: pts });
  sent = s.p.length;
}
for (const b of node.querySelectorAll('.dr-c')) b.addEventListener('click', () => { pen.c = b.dataset.c; pen.erase = false; paintTools(); });
for (const b of node.querySelectorAll('.dr-s')) b.addEventListener('click', () => { pen.w = +b.dataset.s; pen.erase = false; paintTools(); });
node.querySelector('.dr-e').addEventListener('click', () => { pen.erase = !pen.erase; paintTools(); });
node.querySelector('.dr-u').addEventListener('click', () => {
  if (!canDraw() || !strokes.size) return;
  const i = Math.max(...strokes.keys()); strokes.delete(i); redraw();
  A.call.broadcast({ t: 'cmk', r: round, u: i });
});
node.querySelector('.dr-x').addEventListener('click', () => { if (!canDraw()) return; strokes.clear(); redraw(); A.call.broadcast({ t: 'cmk', r: round, x: 1 }); });
function paintTools() {
  for (const b of node.querySelectorAll('.dr-c')) b.classList.toggle('on', !pen.erase && b.dataset.c === pen.c);
  for (const b of node.querySelectorAll('.dr-s')) b.classList.toggle('on', !pen.erase && +b.dataset.s === pen.w);
  node.querySelector('.dr-e').classList.toggle('on', pen.erase);
  cv.classList.toggle('erase', pen.erase);
}

// ── 정답 입력(한글 조합 중 Enter 는 무시) ──
function submit() {
  const v = inp.value.trim(); if (!v || !A) return;
  A.games.send({ a: 'guess', v }); inp.value = '';
}
form.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); submit(); });
inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.isComposing && e.keyCode !== 229) submit(); } });

// ── 받기 ──
export function onDrawData(uid, m) {
  if (!A) return;
  const p = A.games.st.pub, s = p && p.game === 'draw' ? p.s : null;
  if (m.t === 'open') { // 새로 연결된 사람: 내가 그리는 중이면 지금 판 획 전체를
    if (s && s.cur === A.me.uid && round && strokes.size) A.call.send(uid, { t: 'cmk', r: round, all: [...strokes].map(([i, x]) => ({ i, c: x.c, w: x.w, p: x.p })) });
    return;
  }
  if (m.t !== 'cmk' || !s || s.cur !== uid || m.r !== s.round) return;
  setRound(m.r);
  if (m.x) { strokes.clear(); redraw(); return; }
  if (m.u != null) { strokes.delete(m.u); redraw(); return; }
  if (Array.isArray(m.all)) { strokes = new Map(m.all.map((x) => [x.i, { c: x.c, w: +x.w || 4, p: x.p.slice() }])); redraw(); return; }
  if (!Array.isArray(m.p) || !/^#[0-9a-f]{6}$/i.test(m.c || '')) return;
  let x = strokes.get(m.i);
  if (!x) { x = { c: m.c, w: Math.max(1, Math.min(40, +m.w || 4)), p: [] }; strokes.set(m.i, x); }
  const from = x.p.length; x.p.push(...m.p.map((v) => +v || 0)); seg(x, from);
}

// ── 화면 ──
export function drawView() { return '<div class="g-panel g-p-draw"><div class="dr-slot"></div></div>'; }

let mode = '';
export function mount(root, p) {
  const s = p && p.game === 'draw' && p.s ? p.s : null;
  const slot = root && root.querySelector('.dr-slot');
  if (slot && node.parentNode !== slot) { slot.appendChild(node); requestAnimationFrame(fit); }
  if (!s || !A) { mode = ''; return; }
  setRound(s.round);
  const me = A.me.uid, priv = A.games.st.priv || {}, mine = s.cur === me, isOver = p.phase === 'over' || s.ph === 'end';
  const nm = (u) => esc(p.names?.[u] || A.nameOf(u));
  const drawNow = !isOver && s.ph === 'draw';
  tools.hidden = !(drawNow && mine);
  form.hidden = !(drawNow && !mine);
  const got = s.got.includes(me);
  inp.disabled = got; inp.placeholder = got ? L('정답! 다른 사람을 기다려요', 'Correct! Waiting for the others') : L('정답 입력', 'Type your guess');
  if (got && document.activeElement === inp) inp.blur();
  cv.classList.toggle('pen', drawNow && mine);
  const k = [s.round, s.ph, isOver, mine, s.mask, s.word, (priv.opts || []).join(), priv.word || ''].join('|');
  if (k === mode) return;
  mode = k;
  // 위 줄
  sec.innerHTML = isOver || s.ph === 'reveal' ? '' : `<span data-until="${s.until}"></span>`;
  if (isOver) top.innerHTML = L('<b>최종 점수</b>', '<b>Final score</b>');
  else if (s.ph === 'choose') top.innerHTML = `<span class="dr-n">${s.n}/${s.total}</span>`;
  else if (s.ph === 'draw') top.innerHTML = mine ? `<b>${esc(priv.word || '')}</b>` : `<b class="dr-mask">${[...s.mask].map((c) => (c === ' ' ? '<i class="sp"></i>' : `<i>${c === '_' ? '' : esc(c)}</i>`)).join('')}</b><span class="dr-tp">${esc(s.topic || '')}</span>`;
  else top.innerHTML = `<span class="dr-n">${s.n}/${s.total}</span>`;
  // 캔버스 위 안내
  if (isOver) {
    const rank = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), best = s.scores[rank[0]] || 0;
    over.innerHTML = `<div class="dr-card dr-rank">${rank.map((u, i) => `<div${best > 0 && (s.scores[u] || 0) === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${s.scores[u] || 0}</i></div>`).join('')}</div>`;
  } else if (s.ph === 'choose') {
    over.innerHTML = mine && priv.opts
      ? `<div class="dr-card"><span class="dr-k">${L('그릴 단어를 골라 주세요', 'Pick a word to draw')}</span><div class="dr-opts">${priv.opts.map((w, i) => `<button class="dr-opt" data-a="word" data-v="${i}">${esc(w)}</button>`).join('')}</div></div>`
      : `<div class="dr-card"><b class="dr-big">${nm(s.cur)}</b><span class="dr-k">${L('단어 고르는 중', 'Picking a word')}</span></div>`;
  } else if (s.ph === 'reveal') {
    over.innerHTML = `<div class="dr-card"><span class="dr-k">${L('정답', 'Answer')}</span><b class="dr-big">${esc(s.word || '')}</b><span class="dr-k">${s.got.length ? s.got.map(nm).join(', ') : L('아무도 못 맞혔어요', 'No one got it')}</span></div>`;
  } else over.innerHTML = '';
  over.classList.toggle('on', !!over.innerHTML);
}
