// The shop window and the strip that shows coins and ore.
import { ORES, type OreId } from '../low/mine';
import { BAGS, ORE_IDS, PICKS, buy, price, saveBag, sell, used, type Bag } from './bag';
import { panel } from './hud';
import { sound } from './sound';

const $ = (id: string) => document.getElementById(id)!;
const svg = (b: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
const dark = (c: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** little cut-stone pictures in the same flat facets as the 3D */
const gem = (o: OreId) => { const c = ORES[o].color; return svg(`<path fill="${c}" d="M9 6l9-2 8 8-9 5z"/><path fill="${dark(c, 0.86)}" d="M9 6l8 11-6 11-7-12z"/><path fill="${dark(c, 0.72)}" d="M26 12l2 9-8 7-3-11z"/><path fill="${dark(c, 0.6)}" d="M17 17l3 11-9 0z"/>`); };
const coin = svg('<path fill="#ffd75a" d="M10 3h12l7 7v12l-7 7H10l-7-7V10z"/><path fill="#e0a92c" d="M12 8h8l4 4v8l-4 4h-8l-4-4v-8z"/><path fill="#ffe48c" d="M14 11h4l3 3v4l-3 3h-4l-3-3v-4z"/>');
const pickIcon = (n: number) => { const [a, w] = [['#9a958d', '#a9713f'], ['#c3ccd6', '#8a5f3b'], ['#f4c542', '#6b472b']][n - 1]; return svg(`<path fill="${w}" d="M7 28l-3-3 15-15 3 3z"/><path fill="${a}" d="M9 4l12 2 5 5 2 12-4-7-9-8z"/><path fill="${dark(a, 0.8)}" d="M9 4l6 4 2 2 5-4z"/>`); };
const bagIcon = (n: number) => { const c = ['#b98a57', '#a8632f', '#6f7c88'][n]; return svg(`<path fill="${dark(c, 0.7)}" d="M11 9V5h10v4h-3V7h-4v2z"/><path fill="${c}" d="M6 11l4-3h12l4 3 1 17H5z"/><path fill="${dark(c, 0.84)}" d="M6 11h20l.4 7-10.4 3-10.4-3z"/><path fill="#f4c542" d="M14 18h4v5h-4z"/>`); };
const won = (n: number) => n.toLocaleString('en-US');

export function makeStore(b: Bag, o: { closed: () => void; changed: () => void }) {
  const box = $('store'), strip = $('bag'); let shown = '';
  const paintStrip = () => {
    const k = JSON.stringify(b); if (k === shown) return; const was = shown ? (JSON.parse(shown) as Bag) : null; shown = k;
    strip.innerHTML = `<span class="c" title="코인">${coin}<b>${won(b.coins)}</b></span>` + ORE_IDS.filter((i) => b.ores[i]).map((i) => `<span title="${ORES[i].name}" class="${was && b.ores[i] > was.ores[i] ? 'up' : ''}">${gem(i)}<b>${b.ores[i]}</b></span>`).join('') + (b.pick ? `<span class="room${used(b) >= BAGS[b.bag].room ? ' full' : ''}" title="가방">${used(b)}/${BAGS[b.bag].room}</span>` : '');
  };
  const paint = () => {
    const good = (kind: 'pick' | 'bag', n: number, name: string, cost: number, icon: string, sub: string) => { const have = n <= b[kind]; return `<li>${icon}<div><b>${name}</b><small>${sub}</small></div><button type="button" class="w-btn${have ? '' : ' w-primary'}" data-buy="${kind}" data-n="${n}" ${have || b.coins < cost ? 'disabled' : ''}>${have ? (n === b[kind] ? '쓰는 중' : '있음') : won(cost)}</button></li>`; };
    const ores = ORE_IDS.filter((i) => b.ores[i]), total = ores.reduce((n, i) => n + b.ores[i] * price(i), 0), at = box.querySelector('.st')?.scrollTop ?? 0;
    box.innerHTML = `<div class="st" role="dialog" aria-label="상점"><header><h2>상점</h2><span class="c">${coin}<b>${won(b.coins)}</b></span><button type="button" class="w-icon-btn" data-x aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></header>
      <h3>곡괭이</h3><ul>${PICKS.map((p, i) => good('pick', i + 1, p.name, p.price, pickIcon(i + 1), `힘 ${p.power}`)).join('')}</ul>
      <h3>가방</h3><ul>${BAGS.slice(1).map((p, i) => good('bag', i + 1, p.name, p.price, bagIcon(i + 1), `${p.room}칸`)).join('')}</ul>
      <h3>팔기</h3>${ores.length ? `<ul>${ores.map((i) => `<li>${gem(i)}<div><b>${ORES[i].name} ${b.ores[i]}</b><small>하나에 ${price(i)}</small></div><button type="button" class="w-btn" data-sell="${i}">${won(b.ores[i] * price(i))}</button></li>`).join('')}</ul><button type="button" class="w-btn w-primary all" data-sell="all">모두 팔기 ${won(total)}</button>` : '<p>가방이 비어 있어요</p>'}</div>`;
    box.querySelector('.st')!.scrollTop = at;
  };
  const after = () => { saveBag(b); paintStrip(); if (!box.hidden) paint(); o.changed(); };
  box.addEventListener('click', (e) => {
    const t = e.target as Element, c = t.closest<HTMLElement>('[data-buy]'), s = t.closest<HTMLElement>('[data-sell]');
    if (c) { if (buy(b, c.dataset.buy as 'pick' | 'bag', +c.dataset.n!)) { sound.coin(); after(); } } else if (s) { if (sell(b, s.dataset.sell as OreId | 'all')) { sound.coin(); after(); } } else if (t === box || t.closest('[data-x]')) panel.close();
  });
  paintStrip();
  return { open() { paint(); panel.show(box, o.closed); box.querySelector<HTMLElement>('button:not([disabled]):not([data-x])')?.focus({ preventScroll: true }); }, after };
}
