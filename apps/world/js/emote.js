// 이모트(E, 감정)·댄스(R): 흰 팔각형 휠(8조각, 위에서부터 시계 방향, 숫자 1~8·클릭)에서 고르면 그 동작을 한다.
// 포즈는 'emo:<종류>' 로 P2P 상태에 실려 모두에게 같다. 동작은 avatar.js, 손가락 손은 fist.js.
//  감정: up(따봉)·down(역따봉) 2.5초, cry(고개 숙이고 두 손으로 눈을 가리고 흐느끼며 눈물 방울) 5초, clap(박수) 3초,
//        hello(손 흔들기) 2.5초, laugh(배 잡고 웃기) 3초, throat(목긋기) 2초, middle(뻐큐) 2.5초
//  댄스(움직이거나 Space·Shift 로 멈출 때까지, 약 110BPM): dumchit(둠칫둠칫)·dance(그루브 투스텝)·robot·shuffle(러닝맨)·floss·disco·wave(바디 웨이브)·hiproll(실룩샐룩)
import { h } from './panel.js';
import { shared } from './shared.js';

export const EMOTES = [
  { k: 'up', n: '따봉', d: 2.5 },
  { k: 'down', n: '역따봉', d: 2.5 },
  { k: 'cry', n: '눈물', d: 5 },
  { k: 'clap', n: '박수', d: 3 },
  { k: 'hello', n: '손 인사', d: 2.5 },
  { k: 'laugh', n: '빵 터짐', d: 3 },
  { k: 'throat', n: '목긋기', d: 2 },
  { k: 'middle', n: '뻐큐', d: 2.5 },
];
export const DANCES = [
  { k: 'dumchit', n: '둠칫둠칫', d: 0 },
  { k: 'dance', n: '그루브', d: 0 },
  { k: 'robot', n: '로봇', d: 0 },
  { k: 'shuffle', n: '셔플', d: 0 },
  { k: 'floss', n: '플로스', d: 0 },
  { k: 'disco', n: '디스코', d: 0 },
  { k: 'wave', n: '웨이브', d: 0 },
  { k: 'hiproll', n: '실룩샐룩', d: 0 },
];
export const ALL_EMOTES = [...EMOTES, ...DANCES];

// 팔각형(윗변이 수평) 꼭짓점과 조각
const R = 150, C = 160, rad = (a) => (a * Math.PI) / 180;
const vx = (i) => C + R * Math.cos(rad(-112.5 + i * 45)), vy = (i) => C + R * Math.sin(rad(-112.5 + i * 45));
function wheel(list, title, choose) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 320 320'); svg.setAttribute('class', 'wp-oct');
  list.forEach((e, i) => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', `M${C} ${C}L${vx(i).toFixed(1)} ${vy(i).toFixed(1)}L${vx(i + 1).toFixed(1)} ${vy(i + 1).toFixed(1)}Z`);
    p.setAttribute('class', 'wp-wedge'); p.addEventListener('click', () => choose(i));
    const a = rad(-90 + i * 45), tx = C + Math.cos(a) * R * 0.66, ty = C + Math.sin(a) * R * 0.66;
    const t = document.createElementNS(ns, 'text'); t.setAttribute('x', tx.toFixed(1)); t.setAttribute('y', (ty + 6).toFixed(1)); t.setAttribute('class', 'wp-wl'); t.textContent = e.n;
    const k = document.createElementNS(ns, 'text'); k.setAttribute('x', tx.toFixed(1)); k.setAttribute('y', (ty - 13).toFixed(1)); k.setAttribute('class', 'wp-wk'); k.textContent = String(i + 1);
    const g = document.createElementNS(ns, 'g'); g.setAttribute('class', 'wp-wg'); g.append(p, t, k); svg.append(g);
  });
  const c = document.createElementNS(ns, 'text'); c.setAttribute('x', C); c.setAttribute('y', C + 6); c.setAttribute('class', 'wp-wc'); c.textContent = title; svg.append(c);
  return h('div', { class: 'wp-wheel' }, svg);
}

export const createEmote = shared((A) => {
  let cur = null; // { k, t, d }
  let open = ''; // '', 'emote', 'dance'
  const listOf = (w) => (w === 'dance' ? DANCES : EMOTES);
  function choose(i) { const e = listOf(open)[i]; if (!e) return; cur = { k: e.k, t: 0, d: e.d }; A.panel.close(); A.onPick?.(e.k); }
  function show(w) {
    if (!A.canUse?.()) return;
    const node = wheel(listOf(w), w === 'dance' ? 'R' : 'E', choose);
    A.panel.open(node, () => { open = ''; });
    open = w;
  }
  function toggle(w) { if (open === w) A.panel.close(); else show(w); }
  // 창이 열려 있으면 1~8 로 고르고 E·R 로 닫거나 바꾼다(포인터가 풀려 키가 창 밖으로 가도)
  addEventListener('keydown', (e) => {
    if (!open || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '8') { e.preventDefault(); e.stopPropagation(); choose(+k - 1); }
    else if (k === 'e' || k === 'r') { e.preventDefault(); e.stopPropagation(); const w = k === 'e' ? 'emote' : 'dance'; if (open === w) A.panel.close(); else show(w); }
  }, true);
  const { btn, danceBtn } = A;
  btn && btn.addEventListener('click', (e) => { e.preventDefault(); toggle('emote'); });
  danceBtn && danceBtn.addEventListener('click', (e) => { e.preventDefault(); toggle('dance'); });
  return {
    toggle() { toggle('emote'); },
    toggleDance() { toggle('dance'); },
    get isOpen() { return !!open; },
    get pose() { return cur ? 'emo:' + cur.k : null; },
    stop() { cur = null; },
    update(dt) { if (cur) { cur.t += dt; if (cur.d && cur.t > cur.d) cur = null; } },
  };
});
