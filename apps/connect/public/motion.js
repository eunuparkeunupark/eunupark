// Connect 의 움직임. 값은 wae.css 토큰(--w-spring·--w-snap·--w-sheet …)을 읽어 쓰고, 여기에는 "언제·어디서 어디로"만 둔다.
//   transit  화면이 바뀔 때(View Transitions): 옛 화면을 붙잡아 두었다가 새 화면이 다 만들어진 순간에 이어 준다. kind 별 모양은 styles.css 의 html[data-go]
//   morph    카드 → 글처럼 같은 것이 자리를 옮겨 커진다(뒤로 가면 그 카드로 돌아간다)
//   settle   손을 뗀 빠르기를 그대로 이어받는 스프링(애플 WWDC18 Designing Fluid Interfaces)
//   sheetDrag 휴대폰 아래 시트를 손가락으로 내려 닫기
// '동작 줄이기'를 켰으면 모두 바로 바뀐다.
import { h } from './ui.js';

const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
export const calm = () => reduce.matches;
export const isPhone = () => matchMedia('(max-width: 560px)').matches;
export const isTouch = () => matchMedia('(hover: none) and (pointer: coarse)').matches;

/** 토큰 이름(spring·snap·bounce·sheet) → WAAPI 의 { duration, easing } */
const timing = (name) => {
  const s = getComputedStyle(root);
  return { duration: (parseFloat(s.getPropertyValue(`--w-${name}-t`)) || 0.4) * 1000, easing: s.getPropertyValue(`--w-${name}`).trim() || 'ease-out' };
};
/** el 을 keyframes 로 움직인다. 옛 브라우저가 linear() 를 모르면 ease-out */
export function play(el, frames, name = 'spring', more = {}) {
  if (calm() || !el?.animate) return null;
  const t = timing(name);
  try { return el.animate(frames, { ...t, ...more }); } catch { return el.animate(frames, { ...t, ...more, easing: 'ease-out' }); }
}
/** 안에서 갈아 끼운 것(필터·탭·달력)이 살짝 밀려 들어온다 */
export const enter = (el, { x = 0, y = 10 } = {}) => play(el, [{ opacity: 0, translate: `${x}px ${y}px` }, { opacity: 1, offset: 0.35 }, { opacity: 1, translate: '0 0' }]);
/** 숫자가 바뀐 쪽으로 굴러 들어온다 */
export function roll(el, next) {
  const was = Number(el.textContent);
  el.textContent = next;
  if (was !== Number(next)) play(el, [{ opacity: 0, translate: `0 ${Number(next) > was ? 70 : -70}%` }, { opacity: 1, translate: '0 0' }], 'snap');
}

/* ---------- 화면 전환 ---------- */
let active = null;
let named = [];
const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
const unname = () => { named.forEach((el) => { el.style.viewTransitionName = ''; }); named = []; };
/** pair = [카드나 글, 그 안의 그림]. 보이는 것만 이름을 단다 */
function setNames(pair) {
  unname();
  (pair || []).forEach((el, i) => { if (el && seen(el)) { el.style.viewTransitionName = i ? 'shot' : 'sheet'; named.push(el); } });
}
/**
 * update() 가 화면을 바꾼다. kind 가 없거나 못 움직이는 때면 바로 바꾼다.
 * from = 떠나는 쪽 [카드, 그림], to() = 바뀐 뒤의 [글, 그림]
 */
export function transit(kind, update, { from, to } = {}) {
  if (!kind || !document.startViewTransition || calm() || document.hidden || document.body.classList.contains('no-cap')) { update(); return Promise.resolve(); }
  if (from) setNames(from);
  root.dataset.go = kind;
  const t = document.startViewTransition(() => { unname(); update(); if (to) setNames(to()); });
  active = t;
  t.ready.catch(() => {}); // 다음 전환이 끼어들면 앞의 것은 건너뛴다
  t.finished.catch(() => {}).then(() => { if (active === t) { active = null; delete root.dataset.go; unname(); } });
  return t.updateCallbackDone;
}

/* ---------- 손가락 ---------- */
const OMEGA = (2 * Math.PI) / 0.36; // 튀지 않는 스프링(--w-spring 과 같은 느낌)
/** from → to(px). v = 손을 뗀 순간의 빠르기(px/ms). frame(값) → 그때의 CSS. 끝나면 풀리는 약속 */
export function settle(el, from, to, v, frame) {
  if (calm() || !el.animate) return Promise.resolve();
  const a = from - to; const b = v * 1000 + OMEGA * a; const at = (t) => to + (a + b * t) * Math.exp(-OMEGA * t);
  let T = 0.12; while (T < 1 && (Math.abs(at(T) - to) > 0.5 || Math.abs(at(T + 0.02) - to) > 0.5)) T += 0.02;
  const n = Math.ceil(T * 60);
  const an = el.animate(Array.from({ length: n + 1 }, (_, i) => frame(i === n ? to : at((T * i) / n))), { duration: T * 1000, easing: 'linear' });
  return an.finished.catch(() => {});
}
/** 손을 놓으면 어디까지 미끄러질지: 빠르기를 iOS 스크롤처럼 줄여 가며 더한다(감속 .998/ms) */
export const project = (v) => (v * 0.998) / (1 - 0.998);
/** 끝을 넘겨 끌면 점점 뻑뻑해진다(iOS 고무줄, 계수 .55) */
export const rubber = (d, size) => (d <= 0 ? 0 : (1 - 1 / ((d * 0.55) / size + 1)) * size);
/** 최근 움직임으로 빠르기(px/ms)를 잰다 */
export function speedometer() {
  let pts = [];
  return { add(v) { const t = performance.now(); pts.push([t, v]); pts = pts.filter((p) => t - p[0] < 100); },
    get v() { const a = pts[0]; const b = pts[pts.length - 1]; return !a || b[0] - a[0] < 8 || performance.now() - b[0] > 60 ? 0 : (b[1] - a[1]) / (b[0] - a[0]); } };
}

/** 아래 시트(휴대폰에서 .modal): 맨 위에서 아래로 끌면 따라 내려오고, 던지면 닫힌다. 안쪽 목록이 스크롤 중이면 건드리지 않는다. */
export function sheetDrag(modal, close) {
  let y0 = 0; let x0 = 0; let on = null; let dy = 0; let sp = null; // on: null 아직 모름 · true 끄는 중 · false 스크롤
  const inner = (el) => { for (let n = el; n && n !== modal; n = n.parentElement) if (n.scrollTop > 0) return true; return modal.scrollTop > 0; };
  modal.addEventListener('touchstart', (e) => {
    on = !isPhone() || e.touches.length > 1 || e.target.closest('input[type=range], textarea, .switch') || inner(e.target) ? false : null;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; sp = speedometer(); sp.add(0);
  }, { passive: true });
  modal.addEventListener('touchmove', (e) => {
    if (on === false) return;
    const d = e.touches[0].clientY - y0;
    if (on === null) {
      if (Math.abs(d) < 8 && Math.abs(e.touches[0].clientX - x0) < 8) return;
      on = d > 0 && d > Math.abs(e.touches[0].clientX - x0);
      if (!on) return;
      y0 += d; // 알아챈 자리부터 따라가서 튀지 않게
    }
    if (e.cancelable) e.preventDefault();
    const raw = e.touches[0].clientY - y0;
    dy = raw > 0 ? raw : -rubber(-raw, 160);
    sp.add(raw); modal.style.translate = `0 ${dy}px`;
  }, { passive: false });
  const end = () => {
    if (on !== true) return;
    on = false;
    const v = sp.v; const H = modal.offsetHeight;
    if (dy + project(v) > H * 0.5 && v > -0.05) { settle(modal, dy, H + 24, Math.max(v, 0), (y) => ({ translate: `0 ${y}px` })); modal.style.translate = `0 ${H + 24}px`; close(); return; }
    settle(modal, dy, 0, v, (y) => ({ translate: `0 ${y}px` })); modal.style.translate = '';
  };
  modal.addEventListener('touchend', end); modal.addEventListener('touchcancel', end);
}

/** 두 번 두드린 자리에 하트가 튀어나왔다 사라진다 */
export function burst(stage, svg, x, y) {
  const b = h('span', { class: 'burst', html: svg, style: { left: `${x}px`, top: `${y}px`, rotate: `${Math.round(Math.random() * 30 - 15)}deg` } });
  stage.append(b);
  const a = play(b, [{ scale: 0.3, opacity: 0 }, { opacity: 1, offset: 0.25 }, { scale: 1, opacity: 1 }], 'bounce');
  if (!a) { setTimeout(() => b.remove(), 600); return; }
  a.finished.then(() => play(b, [{ scale: 1, opacity: 1 }, { scale: 1.15, opacity: 0, translate: '0 -24px' }], 'sheet', { delay: 120, fill: 'both' }).finished).catch(() => {}).then(() => b.remove());
}

/* ---------- 받는 동안의 뼈대: 곧 나올 것과 같은 자리·크기 ---------- */
const bone = (cls, style) => h('i', { class: `bone ${cls}`, style });
const line = (w, ht = 12) => bone('', { width: w, height: `${ht}px` });
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const BONES = {
  entry: () => h('div', { class: 'entry bones-entry' }, bone('sq'), h('div', { class: 'bones-row' }, bone('round', { width: '32px', height: '32px' }), line('110px')), line('55%', 20), line('90%'), line('70%')),
  people: (n = 5) => h('div', { class: 'bones-list' }, times(n, () => h('div', { class: 'bones-row' }, bone('round', { width: '44px', height: '44px' }), h('div', { class: 'bones-col' }, line('40%', 13), line('65%', 11))))),
  grid: () => h('div', { class: 'grid' }, times(8, () => h('div', { class: 'card' }, bone('sq'), h('div', { class: 'film-cap' }, line('70%', 14), line('45%', 10))))),
  profile: () => h('div', {}, h('div', { class: 'profile' }, bone('round', { width: '104px', height: '104px' }), line('150px', 26), line('90px'), line('60px')), h('div', { style: { height: '96px' } }), BONES.grid()),
  post: () => h('div', { class: 'feed' }, h('div', { style: { height: '44px' } }), BONES.entry()),
  search: () => h('div', { class: 'home' }, h('div', { style: { height: '84px' } }), BONES.grid()),
};
export const bones = (kind, n) => h('div', { class: 'bones', role: 'status', 'aria-label': 'Loading' }, BONES[kind](n));
