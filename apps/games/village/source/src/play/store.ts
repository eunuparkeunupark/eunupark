// The shop window, what I am carrying (E), and the list under the profile that shows what I just picked up.
import { AXES, GOODS, GOOD_IDS, PICKS, buy, saveBag, sell, short, type Bag, type Good, type Tool } from './bag';
import { panel } from './hud';
import { sound } from './sound';

const $ = (id: string) => document.getElementById(id)!;
const svg = (b: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${b}</svg>`;
const dark = (c: string, k: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
/** little cut-stone pictures in the same flat facets as the 3D */
const log = svg('<path fill="#8a5a33" d="M3 20L19 6l8 9-16 13z"/><path fill="#a9713f" d="M3 20L19 6l4 4L7 24z"/><path fill="#e6bf8a" d="M3 20l4-2 5 5-1 5-5-1z"/><path fill="#c9975f" d="M5 21l3-1 2 3-1 2-3-1z"/>');
const gem = (o: Good) => { const c = GOODS[o].color; return o === 'wood' ? log : svg(`<path fill="${c}" d="M9 6l9-2 8 8-9 5z"/><path fill="${dark(c, 0.86)}" d="M9 6l8 11-6 11-7-12z"/><path fill="${dark(c, 0.72)}" d="M26 12l2 9-8 7-3-11z"/><path fill="${dark(c, 0.6)}" d="M17 17l3 11-9 0z"/>`); };
const coin = svg('<path fill="#ffd75a" d="M10 3h12l7 7v12l-7 7H10l-7-7V10z"/><path fill="#e0a92c" d="M12 8h8l4 4v8l-4 4h-8l-4-4v-8z"/><path fill="#ffe48c" d="M14 11h4l3 3v4l-3 3h-4l-3-3v-4z"/>');
const pickIcon = (n: number) => { const [a, w] = [['#d3a064', '#8a5a33'], ['#c3ccd6', '#8a5f3b'], ['#f4c542', '#6b472b']][n - 1]; return svg(`<path fill="${w}" d="M7 28l-3-3 15-15 3 3z"/><path fill="${a}" d="M9 4l12 2 5 5 2 12-4-7-9-8z"/><path fill="${dark(a, 0.8)}" d="M9 4l6 4 2 2 5-4z"/>`); };
const axeIcon = svg('<path fill="#8a5a33" d="M7 29l-3-3L19 7l3 3z"/><path fill="#d3a064" d="M14 9l5-6 9 7c1 5-1 9-5 11l-3-6z"/><path fill="#e6bf8a" d="M25 7l3 3c1 5-1 9-5 11l-1-2c3-3 4-7 3-12z"/>');
const sack = svg('<path fill="#8a5a33" d="M11 9V5h10v4h-3V7h-4v2z"/><path fill="#b98a57" d="M6 11l4-3h12l4 3 1 17H5z"/><path fill="#9c7346" d="M6 11h20l.4 7-10.4 3-10.4-3z"/><path fill="#f4c542" d="M14 18h4v5h-4z"/>');
const cross = '<button type="button" class="w-icon-btn" data-x aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
const won = (n: number) => n.toLocaleString('en-US');
const SLOTS = 20, STAY = 6000;

export function makeStore(b: Bag, o: { closed: () => void; changed: () => void }) {
  const box = $('store'), inv = $('inv'), purse = $('purse'), feed = $('got'), rows = new Map<Good, { el: HTMLElement; n: number; off: number }>();
  const head = (t: string) => `<header><h2>${t}</h2><span class="c">${coin}<b title="${won(b.coins)}">${short(b.coins)}</b></span>${cross}</header>`;
  const paint = () => {
    purse.innerHTML = `${sack}<span class="c">${coin}<b>${short(b.coins)}</b></span>`;
    if (!box.hidden) shop(); if (!inv.hidden) bag();
  };
  const shop = () => {
    const good = (kind: Tool, n: number, it: { name: string; price: number }, icon: string, sub: string) => { const have = n <= b[kind]; return `<li>${icon}<div><b>${it.name}</b><small>${sub}</small></div><button type="button" class="w-btn${have ? '' : ' w-primary'}" data-buy="${kind}" data-n="${n}" ${have || b.coins < it.price ? 'disabled' : ''}>${have ? '있음' : won(it.price)}</button></li>`; };
    // the wooden tools first; a better pickaxe shows up once you have both
    const top = b.pick && b.axe ? b.pick + 1 : Math.max(1, b.pick), have = GOOD_IDS.filter((i) => b.goods[i]), total = have.reduce((n, i) => n + b.goods[i] * GOODS[i].price, 0), at = box.querySelector('.st')?.scrollTop ?? 0;
    box.innerHTML = `<div class="st" role="dialog" aria-label="상점">${head('상점')}
      <ul>${PICKS.map((p, i) => (i + 1 >= Math.max(1, b.pick) && i < top ? good('pick', i + 1, p, pickIcon(i + 1), '광산에서 캐기') : '')).join('')}${good('axe', 1, AXES[0], axeIcon, '나무 베기')}</ul>
      ${have.length ? `<h3>팔기</h3><ul>${have.map((i) => `<li>${gem(i)}<div><b>${GOODS[i].name} ${short(b.goods[i])}</b><small>하나에 ${GOODS[i].price}</small></div><button type="button" class="w-btn" data-sell="${i}">${short(b.goods[i] * GOODS[i].price)}</button></li>`).join('')}</ul><button type="button" class="w-btn w-primary all" data-sell="all">모두 팔기 ${short(total)}</button>` : ''}</div>`;
    box.querySelector('.st')!.scrollTop = at;
  };
  const bag = () => {
    const mine = [...(b.pick ? [[PICKS[b.pick - 1].name, pickIcon(b.pick), 0] as const] : []), ...(b.axe ? [[AXES[b.axe - 1].name, axeIcon, 0] as const] : []), ...GOOD_IDS.filter((i) => b.goods[i]).map((i) => [GOODS[i].name, gem(i), b.goods[i]] as const)];
    inv.innerHTML = `<div class="st" role="dialog" aria-label="내 아이템">${head('내 아이템')}<ul class="slots">${Array.from({ length: Math.max(SLOTS, mine.length) }, (_, i) => { const m = mine[i]; return m ? `<li title="${m[0]}${m[2] ? ' ' + won(m[2]) : ''}">${m[1]}<small>${m[0]}</small>${m[2] ? `<b>${short(m[2])}</b>` : ''}</li>` : '<li></li>'; }).join('')}</ul></div>`;
  };
  const after = () => { saveBag(b); paint(); o.changed(); };
  /** under the profile: what came in just now, and how many there are altogether */
  const got = (i: Good, n: number) => {
    let r = rows.get(i); if (!r) { const el = document.createElement('div'); rows.set(i, (r = { el, n: 0, off: 0 })); } r.n += n; clearTimeout(r.off);
    r.el.innerHTML = `${gem(i)}<span>${GOODS[i].name}</span><em>+${short(r.n)}</em><b>${short(b.goods[i])}</b>`; r.el.style.animation = 'none'; feed.prepend(r.el); void r.el.offsetWidth; r.el.style.animation = ''; const was = r; r.off = window.setTimeout(() => { was.el.remove(); rows.delete(i); }, STAY);
  };
  const click = (e: Event) => {
    const t = e.target as Element, c = t.closest<HTMLElement>('[data-buy]'), s = t.closest<HTMLElement>('[data-sell]');
    if (c) { if (buy(b, c.dataset.buy as Tool, +c.dataset.n!)) { sound.coin(); after(); } } else if (s) { if (sell(b, s.dataset.sell as Good | 'all')) { sound.coin(); after(); } } else if (t === box || t === inv || t.closest('[data-x]')) panel.close();
  };
  box.addEventListener('click', click); inv.addEventListener('click', click); paint();
  return {
    open() { panel.show(box, o.closed); paint(); box.querySelector<HTMLElement>('button:not([disabled]):not([data-x])')?.focus({ preventScroll: true }); },
    /** E: everything I have */
    bag() { if (!inv.hidden) { panel.close(); return; } panel.show(inv, o.closed); paint(); },
    after, got,
  };
}
