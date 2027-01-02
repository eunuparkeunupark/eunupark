// The shop, the workshop, the smith, what I am carrying (E) with the five slots along the bottom, and the list under the profile that shows what I just picked up.
import { LEVELS, SPECIES, giftOf, powersOf, type Species } from '../low/species';
import { GOODS, GOOD_IDS, KINDS, MADE, METALS, NEED, SLOTS, SORTS, STOCK, TIER, TOOLS, armorLv, armorName, at as lying, buy, costOf, forge, has, isKind, make, mix, move, nameOf, needOf, place, placeOf, saveBag, sell, short, sortOf, tidy, toolName, wear, type Bag, type Good, type Item, type Kind, type Made, type Sort } from './bag';
import { panel } from './hud';
import { armorIcon, coin, goodIcon, itemIcon, sack, shield, toolIcon } from './icons';
import { sound } from './sound';

const $ = (id: string) => document.getElementById(id)!;
const cross = '<button type="button" class="w-icon-btn" data-x aria-label="닫기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
const won = (n: number) => n.toLocaleString('en-US');
const ROOM = 15, STAY = 6000;

export function makeStore(b: Bag, o: { closed: () => void; changed: () => void; sold?: () => void }) {
  const box = $('store'), inv = $('inv'), smithy = $('forge'), yard = $('craft'), purse = $('purse'), feed = $('got'), bar = $('bar5'), worn = $('worn'), said = $('held'), rows = new Map<Good, { el: HTMLElement; n: number; off: number }>();
  const head = (t: string) => `<header><h2>${t}</h2><span class="c">${coin}<b title="${won(b.coins)}">${short(b.coins)}</b></span>${cross}</header>`;
  /** on the smith's table */
  let tool: Kind | null = null, metal: Good | null = null, made = 0;
  /** the place (bag.ts) whose thing I have picked up, and the picture of it that follows the mouse */
  let picked = -1, carry: HTMLElement | null = null;
  const isCoat = (i: unknown): i is Species => SPECIES.includes(i as Species), art = (i: Item | Species) => (isCoat(i) ? armorIcon(i) : itemIcon(b, i));
  const many = (i: Item) => (isKind(i) ? '' : `<b>${short(b.goods[i])}</b>`);
  const slots = () => b.bar.map((i, n) => `<button type="button" data-s="${n}" class="${inv.hidden && yard.hidden ? (n === b.on ? 'on' : '') : (!inv.hidden && n === picked) || (!yard.hidden && i && i === using) ? 'on' : ''}" aria-label="${n + 1}번 칸${i ? ' ' + nameOf(b, i) : ''}"><i>${n + 1}</i>${i ? itemIcon(b, i) + many(i) : ''}</button>`).join('');
  const paint = () => {
    purse.innerHTML = `${sack}<span class="c">${coin}<b>${short(b.coins)}</b></span>`; bar.innerHTML = slots(); const w = b.worn, lv = w ? armorLv(b, w) : 1;
    worn.innerHTML = `<span class="df">${shield}방어력 <b>${powersOf(w, lv).defence}</b></span><span class="wn">${w ? armorIcon(w) : ''}<span>${w ? `<b>${armorName(w)}</b><small>${lv}단계</small>` : '<small>갑바 없음</small>'}</span></span>`;
    if (!box.hidden) shop(); if (!inv.hidden) bag(); if (!smithy.hidden) smith(); if (!yard.hidden) works();
  };
  /** the counter: what I sell, or what there is to buy */
  let side: 'sell' | 'buy' = 'sell';
  const shop = () => {
    const have = GOOD_IDS.filter((i) => b.goods[i]), total = have.reduce((n, i) => n + b.goods[i] * GOODS[i].price, 0), at = box.querySelector('.st')?.scrollTop ?? 0;
    const mine = (i: Good) => `<li>${goodIcon(i)}<div><b>${GOODS[i].name} ${short(b.goods[i])}</b><small>하나에 ${GOODS[i].price}</small></div><button type="button" class="w-btn" data-sell="${i}" data-n="1">1개</button><button type="button" class="w-btn" data-sell="${i}">모두 ${short(b.goods[i] * GOODS[i].price)}</button></li>`;
    const ware = (i: Good) => `<li>${goodIcon(i)}<div><b>${GOODS[i].name}</b><small>하나에 ${costOf(i)}</small></div>${[1, 10].map((n) => `<button type="button" class="w-btn" data-buy="${i}" data-n="${n}" ${b.coins < costOf(i) * n ? 'disabled' : ''}>${n}개</button>`).join('')}</li>`;
    box.innerHTML = `<div class="st" role="dialog" aria-label="상점">${head('상점')}<p class="say">${side === 'buy' ? '오늘 들어온 거야. 골라 봐.' : have.length ? '어서 와! 뭘 가져왔어?' : '팔 게 없네? 나무나 돌을 캐 와 봐.'}</p>
      <div class="tabs" role="tablist">${([['sell', '팔기'], ['buy', '사기']] as const).map(([k, n]) => `<button type="button" role="tab" data-side="${k}" aria-selected="${side === k}" class="${side === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <ul>${side === 'buy' ? STOCK.map(ware).join('') : have.map(mine).join('')}</ul>${side === 'sell' && have.length ? `<button type="button" class="w-btn w-primary all" data-sell="all">모두 팔기 ${short(total)}</button>` : ''}</div>`;
    box.querySelector('.st')!.scrollTop = at;
  };
  // ---------- the workshop: look for a thing, press it, lay what it takes into the blanks ----------
  let word = '', bench: 'all' | 'tool' | 'armor' = 'all', order: Made | null = null, laid = 0, fresh = false; /** only what this goes into */ let using: Item | Species | null = null;
  const pic = (m: Made) => (isKind(m) ? toolIcon(m, 1) : armorIcon(m)), called = (m: Made) => (isKind(m) ? toolName(m, 1) : armorName(m)), plain = (t: string) => t.replace(/\s/g, '').toLowerCase();
  const shelf = () => {
    const q = plain(word), list = MADE.filter((m) => (bench === 'all' || (bench === 'tool') === isKind(m)) && (!using || m === using || needOf(b, m).g === using) && (!q || plain(called(m) + (isKind(m) ? TOOLS[m].why : giftOf(m, 1))).includes(q)));
    return list.map((m) => { const { g, n } = needOf(b, m), lv = isKind(m) ? 0 : armorLv(b, m); return `<li data-made="${m}" role="button" tabindex="0" class="${n && b.goods[g] >= n ? 'can' : ''}" title="${called(m)}">${pic(m)}<small>${called(m)}</small>${lv ? `<b>${lv}단계</b>` : n ? '' : '<b>있음</b>'}</li>`; }).join('') || `<li class="none">${using && !q ? '이걸로 만들 수 있는 건 없어요' : '찾는 게 없어요'}</li>`;
  };
  const works = () => {
    const at = yard.querySelector('.work')?.scrollTop ?? 0, at2 = yard.querySelector('.have')?.scrollTop ?? 0, mine = `<div class="st have" role="group" aria-label="내 아이템"><header><h2>내 아이템</h2></header>${hoard(using ? placeOf(b, using) : -1)}</div>`;
    if (!order) yard.innerHTML = mine + `<div class="st work" role="dialog" aria-label="공방"><header><h2>공방</h2>${cross}</header><label class="find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M4 8l4-4h6l4 4v6l-4 4H8l-4-4zM16 16l5 5"/></svg><input type="search" maxlength="20" placeholder="검색" aria-label="만들 것 검색" autocomplete="off" spellcheck="false" enterkeyhint="search" value="${word.replace(/[&"<]/g, '')}" /></label>
      <div class="tabs" role="tablist">${([['all', '전체'], ['tool', '도구'], ['armor', '가죽갑바']] as const).map(([k, n]) => `<button type="button" role="tab" data-bench="${k}" aria-selected="${bench === k}" class="${bench === k ? 'on' : ''}">${n}</button>`).join('')}</div>${using ? `<button type="button" class="only" data-only aria-label="모두 보기">${art(using)}<span><b>${isCoat(using) ? armorName(using) : nameOf(b, using)}</b> 쓰는 것만</span>${cross.slice(cross.indexOf('<svg'), cross.indexOf('</button>'))}</button>` : ''}<ul class="slots shelf">${shelf()}</ul></div>`;
    else {
      const m = order, { g, n } = needOf(b, m), have = b.goods[g], lv = isKind(m) ? 0 : armorLv(b, m), name = called(m); laid = Math.min(laid, n, have);
      const from = <T,>(a: T, z: T) => `${lv && n ? `<s>${a}</s>` : ''}<b>${z}</b>`, next = n ? lv + 1 : lv;
      const facts = isKind(m) ? `<p>${TOOLS[m].why}</p>` : `<p>${from(giftOf(m, lv || 1), giftOf(m, next))}</p><p>방어력 ${from(powersOf(m, lv || 1).defence, powersOf(m, next).defence)}</p>`;
      yard.innerHTML = mine + `<div class="st work" role="dialog" aria-label="${name}"><header><button type="button" class="w-icon-btn" data-back title="목록" aria-label="목록"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${name}</h2>${cross}</header>
        <div class="make${fresh ? ' new' : ''}">${pic(m)}<div>${fresh ? `<em>${lv > 1 ? `${lv}단계가 됐어요!` : '다 만들었어요!'}</em>` : ''}${isKind(m) ? '' : `<small>${!lv ? '1단계' : n ? `${lv}단계 → ${lv + 1}단계` : `${LEVELS}단계 (최고)`}</small>`}${facts}</div></div>
        ${n ? `<div class="cells" role="group" aria-label="${GOODS[g].name} ${n}개">${Array.from({ length: n }, (_, i) => `<button type="button" data-cell="${i}" class="${i < laid ? 'in' : ''}" aria-label="${i < laid ? `${GOODS[g].name} 빼기` : `${GOODS[g].name} 넣기`}">${goodIcon(g)}</button>`).join('')}</div>
        <button type="button" class="mat" data-mat="${g}" ${have > laid && laid < n ? '' : 'disabled'}>${goodIcon(g)}<span><b>${GOODS[g].name}</b><small>${have < n ? `${n - have}개 모자라요` : laid < n ? '누르거나 끌어서 넣으세요' : '다 넣었어요'}</small></span><b>${short(have - laid)}</b></button>
        <button type="button" class="w-btn w-primary all" data-do ${laid === n ? '' : 'disabled'}>${lv ? '업그레이드' : '만들기'}</button>` : isKind(m) ? '<p class="say">이미 있어요. 더 좋은 건 무기고에서 바꿔 주세요.</p>' : ''}${lv ? `<button type="button" class="w-btn all" data-wear="${m}">${b.worn === m ? '벗기' : '입기'}</button>` : ''}</div>`;
    }
    yard.querySelector('.work')!.scrollTop = at; yard.querySelector('.have')!.scrollTop = at2; tall(yard);
  };
  yard.addEventListener('input', (e) => { word = (e.target as HTMLInputElement).value; yard.querySelector('.shelf')!.innerHTML = shelf(); }); // the box itself stays, or Korean would break up while it is typed
  const turn = (m: Made | null) => { order = m; laid = 0; fresh = false; sound.pop(); works(); yard.querySelector('.work')!.scrollTop = 0; yard.querySelector<HTMLElement>(m ? '[data-mat]:enabled, [data-back]' : '[data-bench].on')?.focus({ preventScroll: true }); };
  const fill = (k: number) => { if (!order) return; const { g, n } = needOf(b, order); laid = Math.max(0, Math.min(n, b.goods[g], k)); fresh = false; sound.pop(); works(); };
  /** all I have, each thing on its own square (what is in the five slots is there and not here), or one sort of it; `on` = the place that is lit */
  let sort: Sort = 'all';
  const hoard = (on: number) => {
    const cells = b.grid.map((i, n) => ({ i, p: SLOTS + n })), some = sort === 'all' ? cells : cells.filter(({ i }) => i && (isCoat(i) ? sort === 'armor' : sortOf(i) === sort)), room = Math.max(ROOM, Math.ceil((some.length + (sort === 'all' ? 1 : 0)) / 5) * 5);
    const cell = ({ i, p }: { i: Item | Species | null; p: number }) => (!i ? `<li data-p="${p}"></li>` : isCoat(i) ? `<li data-p="${p}" data-wear="${i}" role="button" tabindex="0" aria-pressed="${b.worn === i}" class="coat${b.worn === i && !inv.hidden ? ' on' : ''}${p === on ? ' up' : ''}" title="${armorName(i)}: ${giftOf(i, armorLv(b, i))}">${armorIcon(i)}<small>${armorName(i).replace('가죽', '')}</small><b>${armorLv(b, i)}단계</b></li>` : `<li data-p="${p}" data-i="${i}" role="button" tabindex="0" class="${p === on ? 'up' : ''}" title="${nameOf(b, i)}${isKind(i) ? '' : ' ' + won(b.goods[i])}">${itemIcon(b, i)}<small>${nameOf(b, i)}</small>${many(i)}</li>`);
    return `<div class="sorts" role="tablist">${SORTS.map(([k, n]) => `<button type="button" role="tab" data-sort="${k}" aria-selected="${sort === k}" class="${sort === k ? 'on' : ''}">${n}</button>`).join('')}</div>${!inv.hidden && some.some(({ i }) => isCoat(i)) ? `<p class="gift">${b.worn ? `${armorName(b.worn)} ${armorLv(b, b.worn)}단계: ${giftOf(b.worn, armorLv(b, b.worn))}` : '갑바를 누르면 입어요'}</p>` : ''}
      <ul class="slots">${some.map(cell).join('')}${Array.from({ length: room - some.length }, (_, n) => (sort === 'all' ? cell({ i: null, p: SLOTS + some.length + n }) : '<li></li>')).join('')}</ul>`;
  };
  /** longer than its window: a finger scrolls it, and moves things by pressing one and then the other */
  const tall = (w: HTMLElement) => w.querySelectorAll('.st').forEach((e) => e.classList.toggle('tall', e.scrollHeight > e.clientHeight + 2));
  const bag = () => { const at = inv.querySelector('.st')?.scrollTop ?? 0; inv.innerHTML = `<div class="st" role="dialog" aria-label="내 아이템">${head('내 아이템')}${hoard(picked)}</div>`; inv.querySelector('.st')!.scrollTop = at; tall(inv); };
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
  const after = () => { tidy(b); saveBag(b); paint(); o.changed(); };
  /** the slot in my hand; its name shows for a moment */
  const pick = (n: number) => { b.on = ((n % SLOTS) + SLOTS) % SLOTS; const i = b.bar[b.on]; said.textContent = i ? nameOf(b, i) : ''; said.style.animation = 'none'; void said.offsetWidth; said.style.animation = ''; after(); };
  /** under the profile: what came in just now, and how many there are altogether */
  const got = (i: Good, n: number) => {
    let r = rows.get(i); if (!r) { const el = document.createElement('div'); rows.set(i, (r = { el, n: 0, off: 0 })); } r.n += n; clearTimeout(r.off);
    r.el.innerHTML = `${goodIcon(i)}<span>${GOODS[i].name}</span><em>+${short(r.n)}</em><b>${short(b.goods[i])}</b>`; r.el.style.animation = 'none'; feed.prepend(r.el); void r.el.offsetWidth; r.el.style.animation = ''; const was = r; r.off = window.setTimeout(() => { was.el.remove(); rows.delete(i); }, STAY);
  };
  // ---------- E: press a thing and it comes along with the mouse, press another square and the two change places; or drag it; or 1..5 for the slots.
  // In the workshop the same things lie on the left: pressing one leaves only what it goes into ----------
  const both = () => { bar.innerHTML = slots(); if (!inv.hidden) bag(); if (!yard.hidden) works(); };
  const ghost = (i: Item | Species) => { const g = document.createElement('div'); g.className = 'ghost'; g.innerHTML = art(i); document.body.append(g); return g; }, follow = (g: HTMLElement, x: number, y: number) => { g.style.translate = `${x - 24}px ${y - 24}px`; };
  const lift = (p: number, e?: PointerEvent) => { picked = p; carry?.remove(); carry = null; const i = p < 0 ? null : lying(b, p); if (i && e?.pointerType === 'mouse') follow((carry = ghost(i)), e.clientX, e.clientY); };
  const shift = (from: number, to: number) => { lift(-1); if (move(b, from, to)) sound.pop(); after(); };
  const grab = { id: -1, i: null as Item | Species | null, p: -1, mat: false, x: 0, y: 0, ghost: null as HTMLElement | null };
  const spot = (t: Element | null) => { const s = t?.closest<HTMLElement>('#bar5 [data-s]'), c = t?.closest<HTMLElement>('[data-p]'); return s ? +s.dataset.s! : c ? +c.dataset.p! : -1; };
  const tap = (p: number, e?: PointerEvent) => {
    const i = lying(b, p); if (!yard.hidden) { if (!i) return; if (order && needOf(b, order).g === i) { fill(Infinity); return; } using = using === i && !order ? null : i; order = null; word = ''; bench = 'all'; fresh = false; sound.pop(); both(); yard.querySelector('.work')!.scrollTop = 0; return; }
    if (picked >= 0) { if (picked === p) { lift(-1); both(); } else shift(picked, p); } else if (i && !isCoat(i)) { lift(p, e); sound.pop(); both(); } // armour: the click puts it on
  };
  const hold = (e: PointerEvent, p: number, i = p < 0 ? null : lying(b, p), mat = false) => { if (!e.button) Object.assign(grab, { id: e.pointerId, i, p, mat, x: e.clientX, y: e.clientY }); };
  inv.addEventListener('pointerdown', (e) => { const p = spot(e.target as Element); if (p >= 0) hold(e, p); });
  yard.addEventListener('pointerdown', (e) => { const m = (e.target as Element).closest<HTMLButtonElement>('[data-mat]'), p = spot(e.target as Element); if (m && !m.disabled) hold(e, -1, m.dataset.mat as Good, true); else if (p >= 0) hold(e, p); });
  addEventListener('pointermove', (e) => {
    if (carry) follow(carry, e.clientX, e.clientY); if (e.pointerId !== grab.id || !grab.i || carry) return; if (!grab.ghost) { if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 7) return; grab.ghost = ghost(grab.i); }
    follow(grab.ghost, e.clientX, e.clientY);
  });
  const drop = (e: PointerEvent) => {
    if (e.pointerId !== grab.id) return; const { i, p, mat, ghost } = grab; grab.id = -1; grab.ghost = null; ghost?.remove(); if (e.type === 'pointercancel' || (inv.hidden && yard.hidden)) return; const under = document.elementFromPoint(e.clientX, e.clientY);
    if (ghost && !yard.hidden && order && needOf(b, order).g === i && under?.closest('.cells, .make')) { fill(Infinity); return; } if (mat) return;
    if (!ghost) { if (spot(under) === p) tap(p, e); return; } const to = spot(under); if (to >= 0) { if (to !== p) shift(p, to); } else if (p < SLOTS) { place(b, null, p); lift(-1); sound.pop(); after(); } // a slot's thing dropped anywhere else: out of the slot, among the rest
  };
  addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  const lay = (i: Item) => { if (made) { made = 0; tool = metal = null; } if (isKind(i)) tool = tool === i ? null : i; else metal = metal === i ? null : i; sound.pop(); smith(); };
  const click = (e: Event) => {
    const t = e.target as Element, c = t.closest<HTMLElement>('[data-buy]'), tab = t.closest<HTMLElement>('[data-side]'), s = t.closest<HTMLElement>('[data-sell]'), off = t.closest<HTMLElement>('[data-off]'), i = t.closest<HTMLElement>('#forge [data-i]'), coat = t.closest<HTMLElement>('[data-wear]'), made1 = t.closest<HTMLElement>('[data-made]'), cell = t.closest<HTMLElement>('[data-cell]'), kind = t.closest<HTMLElement>('[data-sort]'), desk = t.closest<HTMLElement>('[data-bench]');
    if (coat && !coat.closest('.have')) { if (coat.dataset.p && picked >= 0) return; wear(b, coat.dataset.wear as Species); fresh = false; sound.step(0.2); sound.pop(); after(); return; } if (kind) { sort = kind.dataset.sort as Sort; lift(-1); sound.pop(); both(); const w = inv.hidden ? yard : inv; w.querySelector('.st')!.scrollTop = 0; w.querySelector<HTMLElement>('.sorts .on')?.focus({ preventScroll: true }); return; } if (t.closest('[data-only]')) { using = null; sound.pop(); both(); return; }
    if (made1) { turn(made1.dataset.made as Made); return; } if (t.closest('[data-back]')) { turn(null); return; } if (cell) { fill(laid + (+cell.dataset.cell! < laid ? -1 : 1)); return; } if (t.closest('[data-mat]')) { fill(Infinity); return; }
    if (t.closest('[data-do]')) { if (order && laid === needOf(b, order).n && make(b, order)) { laid = 0; fresh = true; sound.build(); yard.querySelector('.work')!.scrollTop = 0; after(); } return; } if (desk) { bench = desk.dataset.bench as 'tool'; sound.pop(); works(); yard.querySelector<HTMLElement>('.tabs .on')?.focus({ preventScroll: true }); return; }
    if (c) { const g = c.dataset.buy as Good, n = +c.dataset.n!; if (buy(b, g, n)) { sound.coin(); got(g, n); after(); } } else if (s) { if (sell(b, s.dataset.sell as Good | 'all', +(s.dataset.n ?? 0) || undefined)) { sound.coin(); after(); o.sold?.(); } }
    else if (tab) { side = tab.dataset.side as 'buy'; sound.pop(); shop(); }
    else if (i) lay(i.dataset.i as Item); else if (off) { if (off.dataset.off === 'tool') tool = null; else metal = null; smith(); }
    else if (t.closest('[data-forge]')) { if (tool && metal && forge(b, tool, metal)) { made = 1; sound.forge(); after(); } }
    else if (t === box || t === inv || t === smithy || t === yard || t.closest('[data-x]')) panel.close();
  };
  for (const w of [box, inv, smithy, yard]) {
    w.addEventListener('click', click);
    w.addEventListener('keydown', (e) => {
      const li = e.target as HTMLElement, d = li.dataset; if (!(li instanceof HTMLLIElement) || (e.code !== 'Enter' && e.code !== 'Space')) return; e.preventDefault(); e.stopPropagation();
      if (d.p) { const p = +d.p; if (w === inv && d.wear && picked < 0) li.click(); else tap(p); w.querySelector<HTMLElement>(`li[data-p="${p}"]`)?.focus(); } else if (d.i) { lay(d.i as Item); w.querySelector<HTMLElement>(`li[data-i=${d.i}]`)?.focus(); } else li.click();
    });
  }
  bar.addEventListener('pointerdown', (e) => { const t = (e.target as Element).closest<HTMLElement>('[data-s]'); if (!t) return; e.preventDefault(); const n = +t.dataset.s!; if (inv.hidden && yard.hidden) pick(n); else hold(e, n); });
  bar.addEventListener('click', (e) => { const t = (e.target as Element).closest<HTMLElement>('[data-s]'); if (!t || e.detail) return; const n = +t.dataset.s!; if (inv.hidden && yard.hidden) pick(n); else tap(n); bar.querySelector<HTMLElement>(`[data-s="${n}"]`)?.focus(); }); paint();
  const show = (w: HTMLElement) => { panel.show(w, () => { bar.innerHTML = slots(); o.closed(); }); paint(); w.querySelector<HTMLElement>('button:not([disabled]):not([data-x])')?.focus({ preventScroll: true }); };
  return {
    open() { side = GOOD_IDS.some((i) => b.goods[i]) ? 'sell' : 'buy'; show(box); },
    /** the carpenter's list */
    craft() { word = ''; bench = 'all'; order = null; using = null; sort = 'all'; laid = 0; fresh = false; show(yard); yard.querySelector<HTMLElement>('[data-bench].on')?.focus({ preventScroll: true }); },
    /** the smith's table, cleared */
    forge() { tool = metal = null; made = 0; for (const k of KINDS) if (b.bar[b.on] === k && b[k] && b[k] < TIER.length) tool = k; show(smithy); },
    /** E: everything I have, or one sort of it */
    bag(what: Sort = 'all') { if (!inv.hidden) { panel.close(); return; } lift(-1); sort = what; panel.show(inv, () => { lift(-1); paint(); o.closed(); }); paint(); },
    /** 1..5 while E is open: the item I chose, or the one under the mouse, goes there */
    key(n: number) { if (inv.hidden) return; const p = picked >= 0 ? picked : +(inv.querySelector<HTMLElement>('li[data-i]:hover')?.dataset.p ?? -1); if (p >= 0) shift(p, n); },
    after, got, pick,
  };
}
