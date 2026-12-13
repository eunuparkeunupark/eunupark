// 이모트(오른쪽 위 버튼·E): 창에서 고르면(숫자 1~6·클릭) 그 동작을 한다. 포즈는 'emo:<종류>' 로 P2P 상태에 실려 모두에게 같다.
//  dance: 약 110BPM 투스텝 그루브(무릎 바운스·골반 싣기·어깨 반대·느슨한 팔, 4박마다 두 손 위로; 움직이거나 Space·Shift 로 멈출 때까지)
//  clap: 3초 박수(0.26초마다 짝, 소리는 main.js)
//  middle(뻐큐, 화난 눈썹 \ /)·up(따봉, 올라간 눈썹 ∩ ∩)·down(역따봉) 2.5초, throat(목긋기) 2초
import { h } from './panel.js';

export const EMOTES = [
  { k: 'dance', n: 'Dance', d: 0 },
  { k: 'clap', n: 'Clap', d: 3 },
  { k: 'middle', n: 'Middle finger', d: 2.5 },
  { k: 'up', n: 'Thumbs up', d: 2.5 },
  { k: 'throat', n: 'Throat slash', d: 2 },
  { k: 'down', n: 'Thumbs down', d: 2.5 },
];
const SVG = {
  dance: '<circle cx="12" cy="4.5" r="2.2"/><path d="M12 7v7M12 14l-3 6M12 14l3.5 5.5M12 9l-5-4M12 9l5 3"/>',
  clap: '<path d="M9.5 21l-4-5.5a1.4 1.4 0 0 1 2.2-1.7L9 15.5V7.5a1.3 1.3 0 0 1 2.6 0V13M11.6 12.5V5.5a1.3 1.3 0 0 1 2.6 0v7M14.2 12.5V7a1.3 1.3 0 0 1 2.6 0v8a6 6 0 0 1-6 6h-1.3"/><path d="M5 5l1.5 1.5M3.5 9.5h2M8 2.5l.5 2"/>',
  middle: '<path d="M8 13V9.5a1.3 1.3 0 0 1 2.6 0V13M10.6 12V3.5a1.4 1.4 0 0 1 2.8 0V12M13.4 12V9.5a1.3 1.3 0 0 1 2.6 0V13M16 13v-1a1.3 1.3 0 0 1 2.6 0v4a6 6 0 0 1-6 6h-1A5.5 5.5 0 0 1 6 16.5V12.5a1.3 1.3 0 0 1 2-1"/>',
  up: '<path d="M7 11v9H4v-9zM7 11l4-7a2 2 0 0 1 2.6 2.3L12.8 10H18a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>',
  throat: '<circle cx="12" cy="8" r="4.5"/><path d="M10 12.5v3M14 12.5v3M5 14.5l14 1.5"/>',
  down: '<path d="M7 13V4H4v9zM7 13l4 7a2 2 0 0 0 2.6-2.3L12.8 14H18a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 16.8 4H7"/>',
};

export function createEmote({ panel, btn, canUse, onPick }) {
  let cur = null; // { k, t, d }
  let isOpen = false;
  function choose(i) { const e = EMOTES[i]; if (!e) return; cur = { k: e.k, t: 0, d: e.d }; panel.close(); onPick && onPick(e.k); }
  function open() {
    if (!canUse()) return;
    const node = h('div', { class: 'wp-card wp-emote' }, h('h2', {}, 'Emote'),
      h('div', { class: 'wp-emos' }, EMOTES.map((e, i) => {
        const b = h('button', { type: 'button', class: 'wp-emo', onclick: () => choose(i) });
        b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SVG[e.k]}</svg><span>${e.n}</span><i class="key">${i + 1}</i>`;
        return b;
      })),
      h('button', { type: 'button', class: 'wp-x', 'aria-label': 'Close', onclick: () => panel.close() }, '×'));
    panel.open(node, () => { isOpen = false; });
    isOpen = true;
  }
  // 창이 열려 있으면 1~6 으로 고르고 E 로 닫는다(포인터가 풀려 키가 창 밖으로 가도)
  addEventListener('keydown', (e) => {
    if (!isOpen || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
    if (e.key >= '1' && e.key <= '6') { e.preventDefault(); e.stopPropagation(); choose(+e.key - 1); }
    else if (e.key.toLowerCase() === 'e') { e.preventDefault(); e.stopPropagation(); panel.close(); }
  }, true);
  btn && btn.addEventListener('click', (e) => { e.preventDefault(); if (isOpen) panel.close(); else open(); });
  return {
    toggle() { if (isOpen) panel.close(); else open(); },
    get isOpen() { return isOpen; },
    get pose() { return cur ? 'emo:' + cur.k : null; },
    stop() { cur = null; },
    update(dt) { if (cur) { cur.t += dt; if (cur.d && cur.t > cur.d) cur = null; } },
  };
}
