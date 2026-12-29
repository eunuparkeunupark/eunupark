// 텔레스트레이션(js/games/tele.js) 화면: 모두가 동시에 쓰는 내 그림판(.tl-slot) + 받은 그림을 그려 주는 캔버스([data-tl="판:책:장"]).
// 그림은 서버에 남기지 않는다: '완료'(또는 시간이 다 됨)에 DataChannel 'tdw' {k: '판:책:장', a: [[색, 굵기, [x,y,…]], …]} 로 모두에게 한 번.
// 새로 연결된 사람에게는 내가 그린 이번 판 그림을 다시 보낸다.
import { L } from './i18n.js';
import { sound } from './sound.js';
let A = null; // { call, games, me }
export function initTele(o) { A = o; }
const W = 1000, H = 750, MAXN = 9000; // 한 그림의 좌표 수 상한(DataChannel 한 번에 가게)
const COLORS = ['#111111', '#868686', '#e03131', '#f08c00', '#f2c200', '#2f9e44', '#1971c2', '#7048e8', '#8b5a2b'], SIZES = [6, 14, 34];
const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const pics = new Map(), mine = new Map(); // '판:책:장' → 획들
export function clean(a) {
  if (!Array.isArray(a)) return null; const out = []; let n = 0;
  for (const s of a.slice(0, 600)) { if (!Array.isArray(s) || !/^#[0-9a-f]{6}$/i.test(s[0]) || !Array.isArray(s[2])) continue; const p = s[2].slice(0, MAXN - n).map((v, i) => Math.max(0, Math.min(i % 2 ? H : W, Math.round(+v) || 0))); n += p.length; if (p.length >= 2) out.push([s[0], Math.max(1, Math.min(60, +s[1] || 6)), p]); }
  return out;
}
function keep(k, a) { pics.delete(k); pics.set(k, a); while (pics.size > 120) pics.delete(pics.keys().next().value); }
export function onTeleData(uid, m) {
  if (m.t === 'open') { for (const [k, a] of mine) A.call.send(uid, { t: 'tdw', k, a }); return; }
  const s = A.games.st.pub?.game === 'tele' ? A.games.st.pub.s : null, k = String(m.k || '').slice(0, 30), q = k.split(':'), a = clean(m.a); if (!a || q.length !== 4) return;
  if (s && s.round === `${q[0]}:${q[1]}` && s.h[(+q[2] + +q[3]) % s.h.length] !== uid) return; // 남의 장은 못 바꾼다
  keep(k, a); paint(document);
}
function ink(c, a) {
  const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (!w) return;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'), k = w / W; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
  for (const [col, sz, p] of a) { g.strokeStyle = g.fillStyle = col; g.lineWidth = sz * k; if (p.length < 4) { g.beginPath(); g.arc(p[0] * k, p[1] * k, sz * k / 2, 0, 7); g.fill(); continue; } g.beginPath(); g.moveTo(p[0] * k, p[1] * k); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k); g.stroke(); }
}
function paint(root) { for (const c of root.querySelectorAll('canvas[data-tl]')) { const a = pics.get(c.dataset.tl), k = `${a ? a.length : -1}|${c.clientWidth}`; if (c._k === k && c._a === a) continue; c._k = k; c._a = a; ink(c, a || []); c.parentNode.classList.toggle('none', !a || !a.length); } }

// ── 내 그림판 ──
const node = document.createElement('div'); node.className = 'dr-box tl-pad';
node.innerHTML = `<div class="dr-cv"><canvas class="pen"></canvas></div><div class="dr-tools"><span>${COLORS.map((c) => `<button class="dr-c" data-c="${c}" style="--c:${c}" aria-label="${L('색', 'Color')}"></button>`).join('')}</span><span>${SIZES.map((s, i) => `<button class="dr-s" data-s="${s}" aria-label="${L(`굵기 ${i + 1}`, `Size ${i + 1}`)}"><i style="--d:${6 + i * 6}px"></i></button>`).join('')}</span><span><button class="dr-e" aria-label="${L('지우개', 'Eraser')}">${SVG('M16.24 3.56l4.95 4.94a2 2 0 0 1 0 2.83L12 20.53A5 5 0 0 1 8.46 22H6.24L2.81 18.56a2 2 0 0 1 0-2.83L13.41 3.56a2 2 0 0 1 2.83 0zM4.22 15.15l3.54 3.54c.24.24.56.38.9.38h1.79l2.25-2.25-4.95-4.95-3.53 3.28z')}</button><button class="tl-u" aria-label="${L('되돌리기', 'Undo')}">${SVG('M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62A7.96 7.96 0 0 1 12.5 10.5c3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z')}</button><button class="tl-x" aria-label="${L('전체 지우기', 'Clear')}">${SVG('M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z')}</button></span></div><button class="pt-btn tl-ok">${L('완료', 'Done')}</button><span class="pt-k tl-wait">${L('다른 사람을 기다려요', 'Waiting for the others')}</span>`;
const cv = node.querySelector('canvas'), pen = { c: COLORS[0], w: SIZES[0], e: false };
let key = '', done = false, S = [], cur = null, n = 0;
const redraw = () => ink(cv, S);
const tools = () => { for (const b of node.querySelectorAll('.dr-c')) b.classList.toggle('on', !pen.e && b.dataset.c === pen.c); for (const b of node.querySelectorAll('.dr-s')) b.classList.toggle('on', +b.dataset.s === pen.w); node.querySelector('.dr-e').classList.toggle('on', pen.e); };
const pos = (e) => { const r = cv.getBoundingClientRect(), f = (v, a, w, m) => Math.round(Math.max(0, Math.min(m, (v - a) / w * m))); return [f(e.clientX, r.left, r.width, W), f(e.clientY, r.top, r.height, H)]; };
cv.addEventListener('pointerdown', (e) => { if (done || !key || e.button > 0 || cur || n >= MAXN - 4) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} cur = { id: e.pointerId, s: [pen.e ? '#ffffff' : pen.c, pen.e ? Math.max(36, pen.w) : pen.w, pos(e)] }; n += 2; S.push(cur.s); redraw(); });
cv.addEventListener('pointermove', (e) => {
  if (!cur || e.pointerId !== cur.id || n >= MAXN) return; const p = cur.s[2], [x, y] = pos(e), a = p[p.length - 2], b = p[p.length - 1]; if (Math.abs(x - a) + Math.abs(y - b) < 5) return; p.push(x, y); n += 2;
  const g = cv.getContext('2d'), k = cv.width / W; g.strokeStyle = cur.s[0]; g.lineWidth = cur.s[1] * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(a * k, b * k); g.lineTo(x * k, y * k); g.stroke();
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, (e) => { if (cur && e.pointerId === cur.id) cur = null; });
const recount = () => { n = S.reduce((a, s) => a + s[2].length, 0); redraw(); };
node.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || done) return;
  if (b.dataset.c) { pen.c = b.dataset.c; pen.e = false; } else if (b.dataset.s) pen.w = +b.dataset.s; else if (b.matches('.dr-e')) pen.e = !pen.e; else if (b.matches('.tl-u')) { S.pop(); recount(); } else if (b.matches('.tl-x')) { S = []; recount(); } else if (b.matches('.tl-ok')) submit();
  tools();
});
function submit() { // key = '판id:바퀴:장:책' → 그림 이름은 '판id:바퀴:책:장'
  if (done || !key) return; done = true; cur = null; const [id, r, s, b] = key.split(':'), k = `${id}:${r}:${b}:${s}`, a = clean(S) || [];
  keep(k, a); if ([...mine.keys()].some((x) => !x.startsWith(`${id}:`))) mine.clear(); mine.set(k, a); A.call.broadcast({ t: 'tdw', k, a }); A.games.send({ a: 'drawn', r: `${id}:${r}:${s}` }); state();
}
const state = () => node.classList.toggle('done', done);

let seen = '', said = '';
export function mount(root, p) {
  const s = p && p.game === 'tele' && p.s ? p.s : null; if (!s) { if (key) { key = ''; S = []; cur = null; } return; }
  // 시간이 다 되면 그린 데까지·쓴 데까지 저절로 낸다(다른 탭을 보고 있어도 그림은 냄)
  const left = s.until - Date.now(), late = s.ph === 'pass' || left < 250;
  if (key && !done && ((s.ph === 'draw' && late) || (s.ph === 'pass' && s.s % 2 === 0)) && key.startsWith(`${s.round}:${s.s}:`)) submit();
  if (!root) return;
  const slot = root.querySelector('.tl-slot');
  if (slot) {
    if (slot.dataset.k !== key) { key = slot.dataset.k; done = !!slot.dataset.done; S = []; n = 0; cur = null; pen.e = false; tools(); state(); }
    if (node.parentNode !== slot) slot.appendChild(node); const w = `${cv.clientWidth}|${key}`; if (node._w !== w) { node._w = w; redraw(); }
  }
  const inp = root.querySelector('input[name="tl-say"]'), k = `${s.round}:${s.s}`; if (inp && inp.value.trim() && late && said !== k) { said = k; A.games.send({ a: 'say', r: k, v: inp.value.trim() }); }
  paint(root);
  const v = `${s.ph}|${s.s}|${s.bi}|${s.rp}`; if (v !== seen) { const was = seen; seen = v; if (was && p.phase === 'play') { if (s.ph === 'reveal') { s.rp ? sound.swish() : sound.join(); const l = root.querySelector('.tl-panel [data-a=next]') || root.querySelector('.tl-book')?.lastElementChild; if (l && s.rp) l.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } else if (s.ph !== 'pass') sound.turn(); } }
}
export const teleState = () => ({ key, done, S, pics });
