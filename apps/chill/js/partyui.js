// 말로 노는 게임(폭탄·돌림판·윷놀이·내 게 뭘까?·스피드 퀴즈·빙고)의 소리와 움직임. 화면 HTML 은 각 게임의 view 가 그리고, 여기서는 그 위를 움직인다.
import { sound } from './sound.js';
import { spin, SPIN } from './games/wheel.js';
import { XY } from './games/yut.js';

let A = null; // { games, me }
export function initParty(o) { A = o; }
const KEYS = ['bomb', 'wheel', 'yut', 'yang', 'speed', 'bingo', 'hunmin', 'davinci', 'yacht', 'ship'];
let cur = null, el = null, seen = {}, id = '', raf = 0, bt = 0, next = 0, hi = false;
// 같은 일을 한 번만. 이 판을 처음 볼 때(중간에 들어옴)는 알리지 않음
const once = (k, v, f) => { if (v == null || seen[k] === v) { if (!(k in seen)) seen[k] = v; return; } const first = !(k in seen); seen[k] = v; if (!first) f(); };

export function mount(root, p) {
  const s = p && KEYS.includes(p.game) && p.s ? p.s : null; el = root; cur = s && root ? p : null;
  if (!s) { id = ''; return; }
  if (id !== s.id) { id = s.id; seen = { act: s.act?.k ?? null, hit: s.hit?.k ?? null, miss: s.miss?.k ?? null, pn: s.pn, k: s.k, tk: s.tk, ph: '' }; }
  if (!root) return;
  const me = A.me.uid, g = p.game, over = p.phase === 'over';
  if (g === 'wheel') { if (!raf) raf = requestAnimationFrame(wheel); return; }
  if (g === 'bomb') {
    if (seen.f !== s.ph + s.n) { seen.f = s.ph + s.n; bt = Date.now(); seen.f0 = s.f; } // 탄 정도 f 는 받은 값에서 이어 간다
    if (s.ph === 'play' && s.f > (seen.f0 || 0)) { seen.f0 = s.f; bt = Date.now(); }
    once('pn', s.pn, () => sound.swish()); once('ph', s.ph + s.n, () => { if (s.ph === 'boom') sound.boom(); });
  } else if (g === 'yut') {
    once('tk', s.tk, () => sound.yut());
    once('act', s.act?.k ?? null, () => go(s));
  } else if (g === 'yang') {
    once('hit', s.hit?.k ?? null, () => sound.ok()); once('miss', s.miss?.k ?? null, () => sound.bad());
    once('turn', s.tn, () => { if (s.cur === me && !over) sound.turn(); });
  } else if (g === 'hunmin') {
    once('ph', s.ph + s.n, () => { if (s.ph === 'play') sound.turn(); }); once('got', s.n * 100 + s.got.length, () => { if (s.got.length) sound.ok(); });
    const c = (s.chat || []).filter((x) => x.u === me).pop(); once('bad', c ? c.k : '', () => { if (c) sound.bad(); });
  } else if (g === 'davinci') {
    once('act', s.act?.k ?? null, () => (s.act.a === 'draw' ? sound.stone() : s.act.a === 'ok' ? sound.ok() : sound.bad())); once('turn', s.cur, () => { if (s.cur === me && !over) setTimeout(() => sound.turn(), 350); });
  } else if (g === 'yacht') {
    once('roll', s.k, () => sound.dice()); once('keep', `${s.k}|${s.keep}`, () => { if (seen.kk === s.k) sound.step(2); seen.kk = s.k; });
    once('put', s.put ? s.put.k : 0, () => { if (s.put) (s.put.v >= 25 ? sound.ring() : s.put.v ? sound.ok() : sound.out()); }); once('turn', s.cur, () => { if (s.cur === me && !over && s.order.length > 1) sound.turn(); });
  } else if (g === 'ship') {
    once('act', s.act?.k ?? null, () => { const r = s.act.r; if (r === 'miss') sound.splash(0.6); else { sound.boom(); if (r === 'sunk') setTimeout(() => sound.splash(), 350); } }); once('turn', s.cur, () => { if (s.cur === me && !over) setTimeout(() => sound.turn(), 500); });
  } else if (g === 'speed') { once('hit', s.hit?.k ?? null, () => sound.ok()); once('ph', s.ph + s.n, () => { if (s.ph === 'rest') sound.out(); }); }
  else if (g === 'bingo') { once('k', s.k, () => sound.stone()); const n = s.lines[me] || 0; if (seen.ln != null && n > seen.ln) sound.ok(); seen.ln = n; }
}
function wheel() {
  raf = 0; const s = cur && cur.game === 'wheel' ? cur.s : null, w = s && el && el.querySelector('.wh-r'); if (!w) return;
  const f = cur.phase === 'over' || s.ph === 'end' ? 1 : 1 - (s.until - 300 - Date.now()) / SPIN;
  spin(w, s.order.length, s.who, s.jit, Math.max(0, f)); if (f < 1.02) raf = requestAnimationFrame(wheel);
}
// 윷말: 지나는 칸마다 톡톡 옮겨 간다
function go(s) {
  const a = s.act, k = s.order.indexOf(a.u), T = 170, pts = a.path.map((n) => XY[n]); if (pts.length < 2) return;
  const at = s.pos[a.u][a.i]; let m = null;
  if (at && at !== 'out') { const [x, y] = pts[pts.length - 1]; m = [...el.querySelectorAll(`[data-pc^="${k}:"]`)].find((e) => e.style.transform.replace(/\s/g, '').startsWith(`translate(${+x.toFixed(2)}px,${+y.toFixed(2)}px`)); }
  if (m) try { m.parentNode.appendChild(m); m.animate(pts.map(([x, y]) => ({ transform: `translate(${x}px,${y}px)` })), { duration: T * (pts.length - 1), easing: 'linear' }); } catch {}
  for (let i = 1; i < pts.length; i++) setTimeout(() => sound.step(i), T * i);
  if (a.cap || a.out) setTimeout(() => (a.cap ? sound.caught() : sound.ok()), T * pts.length);
}
// 폭탄 똑딱: 탈수록 빨라진다(약 29초에 다 탄다고 보고 받은 값 사이를 잇는다)
setInterval(() => {
  const s = cur && cur.game === 'bomb' && cur.phase === 'play' ? cur.s : null; if (!s || s.ph !== 'play') { next = 0; return; }
  const now = Date.now(), f = Math.min(1, (seen.f0 || 0) + (now - bt) / 29000); if (now < next) return;
  next = now + 900 - 720 * f * f; hi = !hi; sound.tick(hi, f > 0.75);
  const b = el && el.querySelector('.op-bomb'); if (b) b.style.transform = `scale(${hi ? 1.06 : 1})`;
}, 40);
