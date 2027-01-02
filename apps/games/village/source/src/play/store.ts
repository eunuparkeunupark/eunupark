// The shop, the workshop, the smith, what I am carrying (E) with the five slots along the bottom, and the list under the profile that shows what I just picked up.
import { BEASTS, SKINS_NEED, SPECIES, hideOf, type Species } from '../low/species';
import { GOODS, GOOD_IDS, KINDS, METALS, NEED, SLOTS, STOCK, TIER, TOOLS, armorName, buy, costOf, craft, forge, has, isKind, mix, nameOf, place, saveBag, sell, short, tan, toolName, wear, type Bag, type Good, type Item, type Kind } from './bag';
import { panel } from './hud';
import { armorIcon, coin, goodIcon, itemIcon, sack, toolIcon } from './icons';
import { sound } from './sound';

const $ = (id: string) => document.getElementById(id)!;
const cross = '<button type="button" class="w-icon-btn" data-x aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
const won = (n: number) => n.toLocaleString('en-US');
const ROOM = 15, STAY = 6000;

export function makeStore(b: Bag, o: { closed: () => void; changed: () => void; sold?: () => void }) {
  const box = $('store'), inv = $('inv'), smithy = $('forge'), yard = $('craft'), purse = $('purse'), feed = $('got'), bar = $('bar5'), said = $('held'), rows = new Map<Good, { el: HTMLElement; n: number; off: number }>();
  const head = (t: string) => `<header><h2>${t}</h2><span class="c">${coin}<b title="${won(b.coins)}">${short(b.coins)}</b></span>${cross}</header>`;
  /** on the smith's table */
  let tool: Kind | null = null, metal: Good | null = null, made = 0, picked: Item | null = null;
  const many = (i: Item) => (isKind(i) ? '' : `<b>${short(b.goods[i])}</b>`);
  const slots = (at: (n: number) => string) => b.bar.map((i, n) => `<button type="button" data-s="${n}" class="${at(n)}" aria-label="${n + 1}번 칸${i ? ' ' + nameOf(b, i) : ''}"><i>${n + 1}</i>${i ? itemIcon(b, i) + many(i) : ''}</button>`).join('');
  const paint = () => {
    purse.innerHTML = `${sack}<span class="c">${coin}<b>${short(b.coins)}</b></span>`; bar.innerHTML = slots((n) => (n === b.on ? 'on' : ''));
    if (!box.hidden) shop(); if (!inv.hidden) bag(); if (!smithy.hidden) smith(); if (!yard.hidden) works();
  };
  /** the counter: what I sell, or what there is to buy */
  let side: 'sell' | 'buy' = 'sell', fresh: Kind | null = null, bench: 'tool' | 'armor' = 'tool', sewn: Species | null = null;
  const shop = () => {
    const have = GOOD_IDS.filter((i) => b.goods[i]), total = have.reduce((n, i) => n + b.goods[i] * GOODS[i].price, 0), at = box.querySelector('.st')?.scrollTop ?? 0;
    const mine = (i: Good) => `<li>${goodIcon(i)}<div><b>${GOODS[i].name} ${short(b.goods[i])}</b><small>하나에 ${GOODS[i].price}</small></div><button type="button" class="w-btn" data-sell="${i}" data-n="1">1개</button><button type="button" class="w-btn" data-sell="${i}">모두 ${short(b.goods[i] * GOODS[i].price)}</button></li>`;
    const ware = (i: Good) => `<li>${goodIcon(i)}<div><b>${GOODS[i].name}</b><small>하나에 ${costOf(i)}</small></div>${[1, 10].map((n) => `<button type="button" class="w-btn" data-buy="${i}" data-n="${n}" ${b.coins < costOf(i) * n ? 'disabled' : ''}>${n}개</button>`).join('')}</li>`;
    box.innerHTML = `<div class="st" role="dialog" aria-label="상점">${head('상점')}<p class="say">${side === 'buy' ? '오늘 들어온 거야. 골라 봐.' : have.length ? '어서 와! 뭘 가져왔어?' : '팔 게 없네? 나무나 돌을 캐 와 봐.'}</p>
      <div class="tabs" role="tablist">${([['sell', '팔기'], ['buy', '사기']] as const).map(([k, n]) => `<button type="button" role="tab" data-side="${k}" aria-selected="${side === k}" class="${side === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <ul>${side === 'buy' ? STOCK.map(ware).join('') : have.map(mine).join('')}</ul>${side === 'sell' && have.length ? `<button type="button" class="w-btn w-primary all" data-sell="all">모두 팔기 ${short(total)}</button>` : ''}</div>`;
    box.querySelector('.st')!.scrollTop = at;
  };
  const BENCH = () => `<div class="tabs" role="tablist">${([['tool', '도구'], ['armor', '가죽갑바']] as const).map(([k, n]) => `<button type="button" role="tab" data-bench="${k}" aria-selected="${bench === k}" class="${bench === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  /** and hides in, leather armour out: what I can make now is on top */
  const sew = () => {
    const at = yard.querySelector('.st')?.scrollTop ?? 0, n = (k: Species) => b.goods[hideOf(k)], can = (k: Species) => !b.armor.includes(k) && n(k) >= SKINS_NEED, rank = (k: Species) => (k === sewn ? 0 : can(k) ? 1 : b.armor.includes(k) ? 2 : n(k) ? 3 : 4), list = [...SPECIES].sort((x, y) => rank(x) - rank(y));
    const line = sewn ? `자, ${armorName(sewn)}야! 입으면 ${BEASTS[sewn].gift}.` : SPECIES.some(can) ? '좋은 가죽이네. 갑바로 만들어 줄까?' : b.armor.length === SPECIES.length ? '이제 없는 갑바가 없네!' : `같은 동물 가죽 ${SKINS_NEED}장이면 갑바를 만들어 줄게.`;
    yard.innerHTML = `<div class="st" role="dialog" aria-label="공방"><header><h2>공방</h2>${cross}</header><p class="say">${line}</p>${BENCH()}
      <ul>${list.map((k) => { const few = n(k) < SKINS_NEED; return `<li class="${sewn === k ? 'new' : ''}">${armorIcon(k)}<div><b>${armorName(k)}</b><small>${BEASTS[k].gift}</small></div>${b.armor.includes(k) ? `<button type="button" class="w-btn" data-wear="${k}">${b.worn === k ? '벗기' : '입기'}</button>` : `<span class="cost${few ? ' few' : ''}">${goodIcon(hideOf(k))}${Math.min(n(k), SKINS_NEED)}/${SKINS_NEED}</span><button type="button" class="w-btn w-primary" data-sew="${k}" ${few ? 'disabled' : ''}>만들기</button>`}</li>`; }).join('')}</ul></div>`;
    yard.querySelector('.st')!.scrollTop = at;
  };
  /** the workshop: wood in, wooden tools out */
  const works = () => {
    if (bench === 'armor') { sew(); return; }
    const at = yard.querySelector('.st')?.scrollTop ?? 0, left = KINDS.filter((k) => !b[k]), able = left.some((k) => b.goods.wood >= TOOLS[k].wood), line = fresh ? `자, ${toolName(fresh, 1)}${TOOLS[fresh].s === '이' ? '이야' : '야'}!` : !left.length ? '다 만들었네! 더 좋은 건 무기고에서 바꿔 줘.' : able ? '뭘 만들어 줄까?' : '나무를 가져오면 만들어 줄게.';
    yard.innerHTML = `<div class="st" role="dialog" aria-label="공방"><header><h2>공방</h2><span class="c">${goodIcon('wood')}<b title="${won(b.goods.wood)}">${short(b.goods.wood)}</b></span>${cross}</header><p class="say">${line}</p>${BENCH()}
      <ul>${KINDS.map((k) => { const t = TOOLS[k], few = b.goods.wood < t.wood; return `<li class="${fresh === k ? 'new' : ''}">${toolIcon(k, b[k] || 1)}<div><b>${toolName(k, b[k] || 1)}</b><small>${t.why}</small></div>${b[k] ? '<button type="button" class="w-btn" disabled>있음</button>' : `<span class="cost${few ? ' few' : ''}">${goodIcon('wood')}${Math.min(b.goods.wood, t.wood)}/${t.wood}</span><button type="button" class="w-btn w-primary" data-craft="${k}" ${few ? 'disabled' : ''}>만들기</button>`}</li>`; }).join('')}</ul></div>`;
    yard.querySelector('.st')!.scrollTop = at;
  };
  const mine = (): Item[] => [...KINDS, ...GOOD_IDS].filter((i) => has(b, i));
  const bag = () => {
    const all = mine(), at = inv.querySelector('.st')?.scrollTop ?? 0;
    inv.innerHTML = `<div class="st" role="dialog" aria-label="내 아이템">${head('내 아이템')}<ul class="slots">${Array.from({ length: Math.max(ROOM, Math.ceil(all.length / 5) * 5) }, (_, n) => { const i = all[n]; return i ? `<li data-i="${i}" role="button" tabindex="0" class="${picked === i ? 'on' : ''}" title="${nameOf(b, i)}${isKind(i) ? '' : ' ' + won(b.goods[i])}">${itemIcon(b, i)}<small>${nameOf(b, i)}</small>${many(i)}</li>` : '<li></li>'; }).join('')}</ul><div class="bar5">${slots((n) => (b.bar[n] && b.bar[n] === picked ? 'on' : ''))}</div>${b.armor.length ? `<h3>가죽갑바</h3><p class="gift">${b.worn ? `${armorName(b.worn)}: ${BEASTS[b.worn].gift}` : '누르면 입어요'}</p><ul class="slots coats">${b.armor.map((k) => `<li data-wear="${k}" role="button" tabindex="0" aria-pressed="${b.worn === k}" class="${b.worn === k ? 'on' : ''}" title="${armorName(k)}: ${BEASTS[k].gift}">${armorIcon(k)}<small>${BEASTS[k].name} 갑바</small></li>`).join('')}</ul>` : ''}</div>`;
    inv.querySelector('.st')!.scrollTop = at;
  };
  const smith = () => {
    if (tool && !b[tool]) tool = null; if (metal && !b.goods[metal]) metal = null; const t = mix(b, tool, metal), few = !!metal && b.goods[metal] < NEED, at = smithy.querySelector('.st')?.scrollTop ?? 0;
    const line = made ? '자, 다 됐다!' : tool && metal && !t ? '지금 게 더 좋은 거야.' : few ? `${GOODS[metal!].name} ${NEED}개는 있어야지.` : t ? '좋아, 합쳐 줄까?' : '도구랑 금속을 하나씩 올려 봐.', list: Item[] = [...KINDS.filter((k) => b[k]), ...(Object.keys(METALS) as Good[]).filter((m) => b.goods[m])];
    const pad = (what: string, i: Item | null, n = '') => `<button type="button" data-off="${what}" ${i ? '' : 'disabled'} aria-label="${i ? nameOf(b, i) + ' 내리기' : '빈 자리'}">${i ? itemIcon(b, i) + `<small>${nameOf(b, i)}</small>` + n : ''}</button>`;
    smithy.innerHTML = `<div class="st" role="dialog" aria-label="무기고">${head('무기고')}<p class="say">${line}</p>
      <div class="mix">${pad('tool', made ? null : tool)}<em>+</em>${pad('metal', made ? null : metal, metal ? `<b class="${few ? 'few' : ''}">${short(b.goods[metal])}/${NEED}</b>` : '')}<em>=</em><span class="${made ? 'new' : t && !few ? 'ok' : ''}">${made && tool ? itemIcon(b, tool) + `<small>${nameOf(b, tool)}</small>` : t ? toolIcon(tool!, t) + `<small>${toolName(tool!, t)}</small>` : ''}</span></div>
      <button type="button" class="w-btn w-primary all" data-forge ${t && !few && !made ? '' : 'disabled'}>합치기</button>
      <ul class="slots">${list.map((i) => `<li data-i="${i}" role="button" tabindex="0" class="${!made && (i === tool || i === metal) ? 'on' : ''}">${itemIcon(b, i)}<small>${nameOf(b, i)}</small>${many(i)}</li>`).join('') || '<li></li>'}</ul></div>`;
    smithy.querySelector('.st')!.scrollTop = at;
  };
  const after = () => { saveBag(b); paint(); o.changed(); };
  /** the slot in my hand; its name shows for a moment */
  const pick = (n: number) => { b.on = ((n % SLOTS) + SLOTS) % SLOTS; const i = b.bar[b.on]; said.textContent = i ? nameOf(b, i) : ''; said.style.animation = 'none'; void said.offsetWidth; said.style.animation = ''; after(); };
  /** under the profile: what came in just now, and how many there are altogether */
  const got = (i: Good, n: number) => {
    let r = rows.get(i); if (!r) { const el = document.createElement('div'); rows.set(i, (r = { el, n: 0, off: 0 })); } r.n += n; clearTimeout(r.off);
    r.el.innerHTML = `${goodIcon(i)}<span>${GOODS[i].name}</span><em>+${short(r.n)}</em><b>${short(b.goods[i])}</b>`; r.el.style.animation = 'none'; feed.prepend(r.el); void r.el.offsetWidth; r.el.style.animation = ''; const was = r; r.off = window.setTimeout(() => { was.el.remove(); rows.delete(i); }, STAY);
  };
  // ---------- E: an item goes into a slot by pressing one and then the other, by dragging it, or with 1..5 ----------
  const settle = (i: Item | null, n: number) => { place(b, i, n); picked = null; sound.pop(); after(); };
  const grab = { id: -1, i: null as Item | null, s: -1, x: 0, y: 0, ghost: null as HTMLElement | null };
  const spot = (e: Event) => { const t = e.target as Element, s = t.closest<HTMLElement>('[data-s]'), i = t.closest<HTMLElement>('[data-i]'); return { s: s ? +s.dataset.s! : -1, i: (s ? b.bar[+s.dataset.s!] : i ? (i.dataset.i as Item) : null) ?? null }; };
  const tap = (s: number, i: Item | null) => { if (s >= 0) { if (picked && picked !== b.bar[s]) { settle(picked, s); return; } if (picked) settle(null, s); else { picked = i; bag(); } } else { picked = picked === i ? null : i; bag(); } };
  inv.addEventListener('pointerdown', (e) => { const { s, i } = spot(e); if (e.button || (s < 0 && !i)) return; Object.assign(grab, { id: e.pointerId, i, s, x: e.clientX, y: e.clientY }); });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== grab.id || !grab.i) return; if (!grab.ghost) { if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 7) return; grab.ghost = document.createElement('div'); grab.ghost.className = 'ghost'; grab.ghost.innerHTML = itemIcon(b, grab.i); document.body.append(grab.ghost); }
    grab.ghost.style.translate = `${e.clientX - 24}px ${e.clientY - 24}px`;
  });
  const drop = (e: PointerEvent) => {
    if (e.pointerId !== grab.id) return; const { i, s, ghost } = grab; grab.id = -1; grab.ghost = null; ghost?.remove(); if (e.type === 'pointercancel' || inv.hidden) return;
    if (!ghost) { tap(s, i); return; } const to = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#inv [data-s]'); if (to) settle(i, +to.dataset.s!); else if (s >= 0) settle(null, s); // dropped anywhere else: out of the slot
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  const lay = (i: Item) => { if (made) { made = 0; tool = metal = null; } if (isKind(i)) tool = tool === i ? null : i; else metal = metal === i ? null : i; sound.pop(); smith(); };
  const click = (e: Event) => {
    const t = e.target as Element, c = t.closest<HTMLElement>('[data-buy]'), m = t.closest<HTMLElement>('[data-craft]'), tab = t.closest<HTMLElement>('[data-side]'), s = t.closest<HTMLElement>('[data-sell]'), off = t.closest<HTMLElement>('[data-off]'), i = t.closest<HTMLElement>('#forge [data-i]'), coat = t.closest<HTMLElement>('[data-wear]'), skins = t.closest<HTMLElement>('[data-sew]'), desk = t.closest<HTMLElement>('[data-bench]');
    if (coat) { wear(b, coat.dataset.wear as Species); sewn = null; sound.step(0.2); sound.pop(); after(); return; } if (skins) { const k = skins.dataset.sew as Species; if (tan(b, k)) { sewn = k; sound.build(); yard.querySelector('.st')!.scrollTop = 0; after(); } return; } if (desk) { bench = desk.dataset.bench as 'tool'; fresh = sewn = null; sound.pop(); works(); return; }
    if (c) { const g = c.dataset.buy as Good, n = +c.dataset.n!; if (buy(b, g, n)) { sound.coin(); got(g, n); after(); } } else if (s) { if (sell(b, s.dataset.sell as Good | 'all', +(s.dataset.n ?? 0) || undefined)) { sound.coin(); after(); o.sold?.(); } }
    else if (m) { const k = m.dataset.craft as Kind; if (craft(b, k)) { fresh = k; sound.build(); after(); } } else if (tab) { side = tab.dataset.side as 'buy'; sound.pop(); shop(); }
    else if (i) lay(i.dataset.i as Item); else if (off) { if (off.dataset.off === 'tool') tool = null; else metal = null; smith(); }
    else if (t.closest('[data-forge]')) { if (tool && metal && forge(b, tool, metal)) { made = 1; sound.forge(); after(); } }
    else if (t === box || t === inv || t === smithy || t === yard || t.closest('[data-x]')) panel.close();
  };
  for (const w of [box, inv, smithy, yard]) { w.addEventListener('click', click); w.addEventListener('keydown', (e) => { const i = (e.target as Element).closest<HTMLElement>('li[data-i]')?.dataset.i as Item | undefined; if (i && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); e.stopPropagation(); w === inv ? tap(-1, i) : lay(i); w.querySelector<HTMLElement>(`li[data-i=${i}]`)?.focus(); } else if ((e.target as HTMLElement).dataset.wear && e.target instanceof HTMLLIElement && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); e.stopPropagation(); const k = e.target.dataset.wear; e.target.click(); w.querySelector<HTMLElement>(`li[data-wear=${k}]`)?.focus(); } else if (w === inv && e.target instanceof HTMLButtonElement && e.target.dataset.s && (e.code === 'Enter' || e.code === 'Space')) { e.preventDefault(); e.stopPropagation(); tap(+e.target.dataset.s, b.bar[+e.target.dataset.s]); } }); }
  bar.addEventListener('pointerdown', (e) => { const t = (e.target as Element).closest<HTMLElement>('[data-s]'); if (t) { e.preventDefault(); pick(+t.dataset.s!); } }); paint();
  const show = (w: HTMLElement) => { panel.show(w, o.closed); paint(); w.querySelector<HTMLElement>('button:not([disabled]):not([data-x])')?.focus({ preventScroll: true }); };
  return {
    open() { side = GOOD_IDS.some((i) => b.goods[i]) ? 'sell' : 'buy'; show(box); },
    /** the carpenter's list */
    craft() { fresh = sewn = null; bench = SPECIES.some((k) => !b.armor.includes(k) && b.goods[hideOf(k)] >= SKINS_NEED) ? 'armor' : 'tool'; show(yard); },
    /** the smith's table, cleared */
    forge() { tool = metal = null; made = 0; for (const k of KINDS) if (b.bar[b.on] === k && b[k] && b[k] < TIER.length) tool = k; show(smithy); },
    /** E: everything I have */
    bag() { if (!inv.hidden) { panel.close(); return; } picked = null; panel.show(inv, o.closed); paint(); },
    /** 1..5 while E is open: the item I chose, or the one under the mouse, goes there */
    key(n: number) { if (inv.hidden) return; const i = picked ?? (inv.querySelector<HTMLElement>('li[data-i]:hover')?.dataset.i as Item | undefined); if (i) settle(i, n); },
    after, got, pick,
  };
}
