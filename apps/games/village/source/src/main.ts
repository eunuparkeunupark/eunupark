import './styles.css';
import { BUILD_ORDER, BUILDINGS, ITEMS, MAX_SIZE, RECIPES, WORKSHOP_RECIPES, type Recipe, barOf, expandCost, fmtFull, fmtNum, type Bar, type BuildingType, type Cost, type ItemId } from './core/data';
import { buyCart, sellCart, build, canPay, missing, clearSlot, collect, count, craft, expand, findBuilding, moveBuilding, plant, putInBox, stats, takeFromBox, tick, workPeriod, type Result } from './core/rules';
import { load, newGame, save, type Building, type GameState } from './core/state';
import { buildingNear, nudge, type Cell } from './core/walk';
import { SLOT_X, STAGE_H, STAGE_W } from './ui/layout';
import { bakeIcons, buildingImg, itemImg } from './three/icons3d';
import { BOX_CELL, createRoomLayer, roomImg, type RoomKind } from './three/rooms';
import { createWorld, type Pick } from './three/world';

type Sel = { kind: Bar | 'box' | 'work'; i: number } | null;

let s: GameState = load() ?? newGame();
// offline catch-up (max 1 hour)
const savedAt = Number(sessionlessGet('red-border-village-at')) || 0;
if (savedAt) tick(s, Math.min(3600, Math.max(0, (Date.now() - savedAt) / 1000)));

const ui = {
  open: null as number | null, // building id whose panel is open
  sel: null as Sel,
  picker: -1, // work slot index
  placing: null as BuildingType | null, // realty contract: choosing a tile
  shopTab: 'crop' as 'crop' | 'ore' | 'sell',
  cart: {} as Partial<Record<ItemId, number>>, scart: {} as Partial<Record<ItemId, number>>, page: 0,
  recipe: 'sword' as ItemId, wrecipe: 'cement' as ItemId, wsq: '', realtyTab: 'map' as 'map' | 'bld',
  walk: { path: [] as Cell[], target: -1, goal: -1 }, // target = building id to open on arrival
  keys: new Set<string>(),
  face: [0, -1] as Cell,
  usingKeys: false,
  bar: 'inv' as Bar, // active inventory bar (Tab cycles, 1-5 pick a slot in it)
};

bakeIcons();
// pre-render the shop / armory / office rooms in idle time so opening them is instant
const fontsReady = (document.fonts?.load?.("700 20px 'Noto Sans KR'", '창고 신선') ?? Promise.resolve()).catch(() => {}).then(() => document.fonts?.ready);
fontsReady.then(() => (['shop', 'armory', 'realty', 'box', 'workshop'] as RoomKind[]).forEach((k, i) => setTimeout(() => roomImg(k), 1500 + i * 1200)));
const app = document.getElementById('app')!;
app.innerHTML = `<div id="stage">
  <div id="labels"></div><div id="panel"></div><div id="inv" class="invwrap"></div><div id="actions" class="actions"></div>
  <div id="pop"></div><div id="banner"></div><div id="toast" class="toast hide"></div><div id="tip" class="tip hide"></div>
  <button class="iconbtn" data-act="reset" style="right:6px;top:8px;width:48px;height:48px;font-size:22px" title="처음부터">⟲</button>
</div>`;
const stage = document.getElementById('stage')!;
const parts = { panel: '', inv: '', actions: '', pop: '', banner: '' } as Record<string, string>;
const world = createWorld(stage, () => s);
const room = createRoomLayer(stage);
const ROOM_OF: Partial<Record<BuildingType, RoomKind>> = { shop: 'shop', armory: 'armory', realty: 'realty', box: 'box', workshop: 'workshop' };

// ---------- helpers ----------
const fmt = fmtNum;
const openB = () => (ui.open == null ? null : findBuilding(s, ui.open));
const tipOf = (item: ItemId, n: number) => `${ITEMS[item].name} · ${fmtFull(n)}개 · 개당 ${ITEMS[item].sell}🪙`;

let toastTimer = 0;
function toast(msg: string, bad = false) {
  const el = document.getElementById('toast')!;
  el.textContent = msg; el.className = 'toast' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => el.classList.add('hide'), 1900);
}
function act(r: Result) { if (r.msg) toast(r.msg, !r.ok); if (r.ok) persist(); render(); return r.ok; }

/** "🪙300 · [stone] 12/20" with what you lack in red */
function costHtml(c: Cost) {
  const g = `<span class="c${s.gold < c.gold ? ' lack' : ''}">🪙${fmt(c.gold)}</span>`;
  const it = (Object.entries(c.items ?? {}) as [ItemId, number][]).map(([i, n]) => {
    const have = count(s, i);
    return `<span class="c${have < n ? ' lack' : ''}" data-tip="${ITEMS[i].name} ${fmtFull(n)}개 필요 · 보유 ${fmtFull(have)}">${itemImg(i, 'ci')}${fmt(n)}</span>`;
  }).join('');
  return (c.gold ? g : '') + it;
}

// ---------- views ----------
const BARS = [
  { bar: 'inv' as const, x: 195, y: 902, ic: '🪙', tip: (v: number) => `골드 ${fmtFull(v)}` },
  { bar: 'wpn' as const, x: 724, y: 898, ic: '🗡️', tip: (v: number) => `공격력 ${fmtFull(v)}` },
  { bar: 'gear' as const, x: 1237, y: 894, ic: '🔰', tip: (v: number) => `방어력 ${fmtFull(v)}` },
];
function invHtml() {
  const st0 = stats(s);
  return BARS.map(({ bar, x, y, ic, tip }) => {
    const v = bar === 'inv' ? s.gold : bar === 'wpn' ? st0.atk : st0.def;
    let h = `<div class="inv${ui.bar === bar ? ' active' : ''}" style="left:${x}px;top:${y}px"><div class="stats"><span data-tip="${tip(v)}">${ic}<b>${fmt(v)}</b></span></div>`;
    s[bar].forEach((st, i) => {
      const sel = ui.sel?.kind === bar && ui.sel.i === i;
      h += `<div class="slot${sel ? ' sel' : ''}${st ? '' : ' empty'}" data-act="inv" data-t="${bar}" data-i="${i}" data-k="${i + 1}" style="left:${SLOT_X[i] + 1.8}px"${st ? ` data-tip="${tipOf(st.item, st.n)}"` : ''}>` +
        (st ? `${itemImg(st.item)}<span class="cnt">${fmt(st.n)}</span>` : '') + '</div>';
    });
    return h + (ui.bar === bar ? '<span class="keyhint"><kbd>Tab</kbd><kbd>1</kbd>–<kbd>5</kbd></span>' : '') + '</div>';
  }).join('');
}

/** absolutely positioned box in slide coordinates (the menus are laid out like the design slides) */
const bx = (cls: string, x: number, y: number, w: number, h: number, inner = '', attrs = '', st = '') =>
  `<div class="${cls}" ${attrs} style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${st}">${inner}</div>`;
const closeBtn = (x: number, y: number) => `<button class="iconbtn close" data-act="close" style="left:${x}px;top:${y}px">✕</button>`;

// ---- MARKET ----
const SHELVES = { crop: ['carrot', 'potato', 'apple', 'wheat', 'rice', 'corn', 'sugarcane'] as ItemId[], ore: ['stone', 'sand', 'gravel', 'clay', 'limestone', 'coal', 'ore', 'gear'] as ItemId[] };
function owned(i: ItemId) { return s[barOf(i)].reduce((a, st) => a + (st?.item === i ? st.n : 0), 0); }
function shelfItems(): ItemId[] {
  if (ui.shopTab !== 'sell') return SHELVES[ui.shopTab];
  return (Object.keys(ITEMS) as ItemId[]).filter((i) => owned(i) > 0);
}
const cartOf = () => (ui.shopTab === 'sell' ? ui.scart : ui.cart);
function cartTotal() {
  return (Object.entries(cartOf()) as [ItemId, number][]).reduce((a, [i, n]) => a + n * (ui.shopTab === 'sell' ? ITEMS[i].sell : ITEMS[i].buy!), 0);
}
function shopHtml() {
  const sell = ui.shopTab === 'sell';
  const items = shelfItems(), per = 4, pages = Math.max(1, Math.ceil(items.length / (per * 2)));
  ui.page = Math.min(ui.page, pages - 1);
  const pageItems = items.slice(ui.page * per * 2, (ui.page + 1) * per * 2);
  const tab = (t: string, label: string, x: number) => bx('tab' + (ui.shopTab === t ? ' on' : ''), x, 206, 104, 46, label, `data-act="tab" data-t="${t}"`);
  const shelf = (row: number) => pageItems.slice(row * per, row * per + per).map((it, k) => {
    const price = sell ? ITEMS[it].sell : ITEMS[it].buy!;
    const inCart = cartOf()[it] ?? 0;
    return bx('prod', 640 + k * 160, 296 + row * 146, 150, 132,
      `${itemImg(it, 'pimg')}<span class="pn">${ITEMS[it].name}</span><span class="pp">${sell ? `${fmt(owned(it))}개 · ` : ''}🪙${price}</span>${inCart ? `<span class="inc">${inCart}</span>` : ''}`,
      `data-act="shelf" data-t="${it}"`);
  }).join('');
  const cart = (Object.entries(cartOf()) as [ItemId, number][]).filter(([, n]) => n > 0).map(([i, n]) =>
    `<div class="ce">${itemImg(i, 'cimg')}<div class="q"><button data-act="cartq" data-t="${i}" data-i="-1">-</button><b>${n}</b><button data-act="cartq" data-t="${i}" data-i="1">+</button></div></div>`).join('');
  const total = cartTotal();
  const lack = !sell && total > s.gold;
  return `<div class="scene" style="top:-15px">` +
    tab('crop', '작물', 601) + tab('ore', '원석', 712) + tab('sell', '팔기', 823) +
    shelf(0) + shelf(1) +
    (pages > 1 ? bx('arrow l', 510, 430, 75, 75, '', 'data-act="page" data-i="-1"') + bx('arrow r', 1322, 430, 75, 75, '', 'data-act="page" data-i="1"') : '') +
    (!pageItems.length ? bx('emptyshelf', 640, 330, 640, 60, '팔 물건이 없어요. 농장·동굴에서 모아 오세요!') : '') +
    bx('cart', 599, 680, 548, 202, `<div class="ct">장바구니</div><div class="cl">${cart || '<span class="hintt">물건을 한 번 누르면 담겨요</span>'}</div>`) +
    bx('tot', 990, 680, 157, 202, `<div class="tg"><i class="coin">C</i>${fmt(s.gold)}</div><div class="tsum${lack ? ' lack' : ''}">${sell ? '+' : '-'}${fmt(total)}</div><button class="buy${total && !lack ? '' : ' off'}" data-act="checkout">${sell ? '판매' : '구매'}</button>`) +
    closeBtn(1500, 190) + '</div>';
}

// ---- ARMORY ----
function armoryHtml() {
  const rc = RECIPES.find((r) => r.item === ui.recipe) ?? RECIPES[0];
  const d = ITEMS[rc.item];
  const needs = Object.entries(rc.needs) as [ItemId, number][];
  const slotBox = (k: number, x: number, w: number) => {
    const n = needs[k];
    if (!n) return bx('wslot none', x, 279, w, 159, '', 'data-tip="재료 칸"');
    const have = count(s, n[0]);
    return bx('wslot', x, 279, w, 159, `${itemImg(n[0], 'wimg')}<b class="${have < n[1] ? 'lack' : ''}">${fmt(have)}/${fmt(n[1])}</b>`, `data-tip="${ITEMS[n[0]].name} ${fmtFull(n[1])}개 필요 · 보유 ${fmtFull(have)}"`);
  };
  const okc = canPay(s, { gold: rc.gold, items: rc.needs });
  const rack = RECIPES.map((r, k) => bx('rk' + (r.item === rc.item ? ' on' : ''), 12 + (k % 2) * 92, 14 + Math.floor(k / 2) * 144, 86, 130,
    `<i class="peg"></i>${itemImg(r.item, 'rimg')}<span>${ITEMS[r.item].name}</span>`, `data-act="recipe" data-t="${r.item}" data-tip="${ITEMS[r.item].name} · ${ITEMS[r.item].atk ? '공격 +' + ITEMS[r.item].atk : '방어 +' + ITEMS[r.item].def}"`)).join('');
  return `<div class="scene">` + bx('glow', 1330, 640, 300, 180) +
    bx('rack', 393, 324, 198, 458, rack) +
    slotBox(0, 810, 158) + slotBox(1, 1023, 153) +
    bx('makeit' + (okc ? '' : ' off'), 921, 461, 158, 47, '<i class="hm">⚒</i>MAKE IT', 'data-act="craft" data-t="' + rc.item + '"') +
    bx('mkinfo', 810, 520, 366, 70, `<div><b>${d.name}</b> ${d.atk ? `🗡️ 공격 +${d.atk}` : `🔰 방어 +${d.def}`}</div><div class="${s.gold < rc.gold ? 'lack' : ''}">필요 골드 🪙${rc.gold}</div>`) +
    closeBtn(1560, 170) + '</div>';
}

// ---- WORKSHOP ----
const recipeText = (r: Recipe) => (Object.entries(r.needs) as [ItemId, number][]).map(([i, n]) => `${ITEMS[i].name}${n > 1 ? '×' + n : ''}`).join(' + ');
function workshopHtml() {
  const q = ui.wsq.trim();
  const list = WORKSHOP_RECIPES.filter((r) => !q || ITEMS[r.item].name.includes(q) || Object.keys(r.needs).some((i) => ITEMS[i as ItemId].name.includes(q)));
  const rc = WORKSHOP_RECIPES.find((r) => r.item === ui.wrecipe) ?? WORKSHOP_RECIPES[0];
  const rows = list.map((r) => {
    const can = canPay(s, { gold: r.gold, items: r.needs });
    return `<div class="wrow${r.item === rc.item ? ' on' : ''}${can ? ' can' : ''}" data-act="wrecipe" data-t="${r.item}" data-tip="${ITEMS[r.item].name} = ${recipeText(r)}"><i class="nail"></i>${itemImg(r.item, 'wri')}<b>${ITEMS[r.item].name}</b><span>${(Object.keys(r.needs) as ItemId[]).map((i) => itemImg(i, 'wrn')).join('')}</span></div>`;
  }).join('') || '<div class="wnone">찾는 레시피가 없어요</div>';
  const needs = Object.entries(rc.needs) as [ItemId, number][];
  const n = needs.length, cw = n === 3 ? 78 : n === 2 ? 100 : 118, sw = 24;
  const total = n * cw + n * sw + cw; // slots + signs + result
  let x = 1030 - total / 2;
  let cells = '';
  needs.forEach(([it, k], i) => {
    const have = count(s, it);
    cells += bx('wslot ws2', x, 392, cw, 124, `${itemImg(it, 'wimg')}<b class="${have < k ? 'lack' : ''}">${fmt(have)}/${fmt(k)}</b>`, `data-tip="${ITEMS[it].name} ${fmtFull(k)}개 필요 · 보유 ${fmtFull(have)}"`);
    x += cw;
    cells += bx('wsign', x, 392, sw, 124, i < n - 1 ? '+' : '=');
    x += sw;
  });
  cells += bx('wslot ws2 res', x, 392, cw, 124, `${itemImg(rc.item, 'wimg')}<b>${fmt(count(s, rc.item))}</b>`, `data-tip="${ITEMS[rc.item].name} · 판매가 🪙${ITEMS[rc.item].sell}"`);
  const okc = canPay(s, { gold: rc.gold, items: rc.needs });
  return `<div class="scene">` +
    bx('wsearchbox', 466, 336, 218, 40, `<span>🔍</span><input class="wsearch" type="text" placeholder="레시피 검색" value="${ui.wsq.replace(/"/g, '&quot;')}" spellcheck="false" autocomplete="off">`) +
    bx('wlist', 466, 384, 218, 262, rows) +
    bx('wtitle', 880, 342, 300, 40, `<b>${ITEMS[rc.item].name}</b> 만들기`) +
    cells +
    bx('wcost', 927, 540, 235, 59, `<span class="${s.gold < rc.gold ? 'lack' : ''}">🪙 ${rc.gold} 골드</span><small>얼마 드는지</small>`) +
    bx('makeit' + (okc ? '' : ' off'), 951, 612, 158, 47, '<i class="hm">🎨</i>MAKE IT', `data-act="wcraft" data-t="${rc.item}"`) +
    closeBtn(1580, 150) + '</div>';
}

// ---- REAL ESTATE ----
function realtyHtml() {
  const cost = expandCost(s.cols, s.rows);
  const costRow = (c: Cost) => `<div class="cost">${costHtml(c)}</div>`;
  const grow = (dir: 'right' | 'down', x: number) => {
    const maxed = dir === 'right' ? s.cols >= MAX_SIZE : s.rows >= MAX_SIZE;
    const okc = !maxed && canPay(s, cost);
    return bx('ecard' + (okc ? '' : ' off'), x, 382, 190, 200,
      `<div class="et">${dir === 'right' ? '오른쪽<br>1칸 +' : '아래<br>1칸 +'}</div>` + (maxed ? '<div class="mx">최대</div>' : costRow(cost)), `data-act="expand" data-t="${dir}"`);
  };
  const tab = (t: string, label: string, x: number) => bx('rtab' + (ui.realtyTab === t ? ' on' : ''), x, 316, 78, 40, label, `data-act="rtab" data-t="${t}"`);
  let body = '';
  if (ui.realtyTab === 'map') {
    body = grow('right', 443) + grow('down', 653) +
      bx('rinfo', 880, 382, 470, 200, `<div class="rt"><div>지금 땅 <b>${s.cols}×${s.rows}</b></div><div class="sm">가로 ${s.cols}칸 · 세로 ${s.rows}칸<br>최대 ${MAX_SIZE}×${MAX_SIZE}</div></div>` +
        `<div class="mini" style="--c:${s.cols};--r:${s.rows};--u:${Math.floor(156 / Math.max(s.cols, s.rows))}px">${Array.from({ length: s.cols * s.rows }, (_, i) => `<i class="${s.tiles[i] ? 'b' : ''}"></i>`).join('')}</div>`);
  } else {
    body = BUILD_ORDER.map((t, k) => {
      const d = BUILDINGS[t], okc = canPay(s, d.cost);
      return bx('ecard bcard' + (okc ? '' : ' off'), 443 + k * 214, 382, 200, 290,
        `${buildingImg(t, 'bimg')}<div class="et sm">${d.name}</div><div class="bd">${d.desc}</div>${costRow(d.cost)}`, `data-act="contract" data-t="${t}"`);
    }).join('');
  }
  return `<div class="scene" style="top:-40px">` +
    tab('map', '맵', 443) + tab('bld', '건물', 531) + body +
    closeBtn(1540, 220) + '</div>';
}

function panelHtml() {
  const f = openB();
  if (!f) return '';
  const b = f.b;
  if (b.slots) {
    return `<div class="yardhead"><b>${BUILDINGS[b.type].name}</b>` +
      `<span>칸을 눌러 일을 고르고, 가운데 파란 매트를 눌러 수확물을 챙겨요</span></div>` +
      `<button class="iconbtn close yard" data-act="close">✕</button>`;
  }
  if (b.type === 'shop') return shopHtml();
  if (b.type === 'armory') return armoryHtml();
  if (b.type === 'workshop') return workshopHtml();
  if (b.type === 'realty') return realtyHtml();
  const { x0, y0, w, h, gap } = BOX_CELL;
  const cells = b.box!.map((st, i) => {
    const sel = ui.sel?.kind === 'box' && ui.sel.i === i;
    const x = x0 + (i % 3) * (w + gap), y = y0 + Math.floor(i / 3) * (h + gap);
    return bx('cubby' + (st ? '' : ' empty') + (sel ? ' sel' : ''), x, y, w, h,
      st ? `${itemImg(st.item, 'bimg')}<span class="cnt">${fmt(st.n)}</span><span class="tag">${ITEMS[st.item].name}</span>` : '',
      `data-act="boxcell" data-i="${i}"${st ? ` data-tip="${tipOf(st.item, st.n)}"` : ''}`);
  }).join('');
  return `<div class="scene">${cells}` +
    bx('boxhint', 600, 842 - 60, 726, 40, ui.sel?.kind === 'box' ? '꺼낼 칸을 골랐어요 · 아래 버튼으로 꺼내요' : '아래 인벤토리에서 물건을 고르면 창고에 넣을 수 있어요') +
    closeBtn(1500, 110) + '</div>';
}

function actionsHtml() {
  const out: string[] = [];
  const f = openB();
  if (ui.sel && (ui.sel.kind === 'inv' || ui.sel.kind === 'wpn' || ui.sel.kind === 'gear')) {
    const st = s[ui.sel.kind][ui.sel.i];
    if (st) {
      out.push(`<div class="btn info">${itemImg(st.item, 'ci')} ${ITEMS[st.item].name} <b>${fmtFull(st.n)}</b>개</div>`);
      if (f?.b.box) out.push(`<button class="btn blue" data-act="put">넣기 ▶ 창고</button>`);
      else if (!f) out.push(`<div class="btn hintbtn">팔기는 상점에서!</div>`);
    }
  } else if (ui.sel?.kind === 'box' && f?.b.box?.[ui.sel.i]) {
    const st = f.b.box[ui.sel.i]!;
    out.push(`<div class="btn info">${itemImg(st.item, 'ci')} ${ITEMS[st.item].name} <b>${fmtFull(st.n)}</b>개</div>`);
    out.push(`<button class="btn blue" data-act="take">◀ 꺼내기</button>`);
  } else if (ui.sel?.kind === 'work' && f?.b.slots?.[ui.sel.i]) {
    const w = f.b.slots[ui.sel.i]!;
    const per = workPeriod(f.b.type, w.item);
    out.push(`<div class="btn info">${itemImg(w.item, 'ci')} ${per}초마다 1개</div>`);
    out.push(`<button class="btn red" data-act="clear">비우기</button>`);
  }
  if (!out.length) return '';
  const b0 = BARS.find((x) => x.bar === ui.sel?.kind);
  const [x, y] = b0 ? [b0.x + 10, b0.y - 72] : [760, 830];
  return `<div class="actrow" style="left:${x}px;top:${y}px">${out.join('')}</div>`;
}

function popHtml() {
  const f = openB();
  if (ui.picker >= 0 && f?.b.slots) {
    const opts = BUILDINGS[f.b.type].works!.map((w) => {
      const no = s.gold < w.cost;
      return `<div class="opt${no ? ' no' : ''}" data-act="plant" data-t="${w.item}"><div class="ic">${itemImg(w.item)}</div><b>${w.name} <span class="cost">🪙${w.cost}</span></b><span>${w.period}초마다 ${ITEMS[w.item].name} 1개</span></div>`;
    }).join('');
    const n = BUILDINGS[f.b.type].works!.length;
    if (n > 4) {
      const cols = n > 9 ? 5 : 4, w = cols * 150 + (cols - 1) * 10 + 32, rows = Math.ceil(n / cols);
      const grid = BUILDINGS[f.b.type].works!.map((wk) => `<div class="opt${s.gold < wk.cost ? ' no' : ''}" data-act="plant" data-t="${wk.item}" data-tip="${wk.period}초마다 ${ITEMS[wk.item].name} 1개"><div class="ic">${itemImg(wk.item)}</div><b>${wk.name}</b><span>${wk.period}초 <i class="cost">🪙${wk.cost}</i></span></div>`).join('');
      return `<div class="dim" data-act="closepop" style="z-index:39"></div><div class="pop grid" style="--cols:${cols};left:${Math.round(960 - w / 2)}px;top:${Math.max(40, Math.round(500 - rows * 92))}px"><div class="pophead">어떤 일을 시킬까요? <small>일꾼 4명이 일해요</small></div>${grid}</div>`;
    }
    return `<div class="dim" data-act="closepop" style="z-index:39"></div><div class="pop" style="left:730px;top:260px"><div class="pophead">어떤 일을 시킬까요? <small>일꾼 4명이 일해요</small></div>${opts}</div>`;
  }
  return '';
}

function bannerHtml() {
  if (!ui.placing) return '';
  return `<div class="banner">${buildingImg(ui.placing, 'ci')} <b>${BUILDINGS[ui.placing].name}</b> 지을 빈칸을 눌러 주세요 <button class="btn sm red" data-act="cancelplace">취소</button></div>`;
}

function render() {
  world.hl.picker = ui.picker;
  world.hl.selSlot = ui.sel?.kind === 'work' ? ui.sel.i : -1;
  world.hl.placing = !!ui.placing;
  const ob = openB()?.b;
  room.show(ob ? ROOM_OF[ob.type] ?? null : null);
  const next: Record<string, string> = { panel: panelHtml(), inv: invHtml(), actions: actionsHtml(), pop: popHtml(), banner: bannerHtml() };
  const ae = document.activeElement as HTMLInputElement | null;
  const typing = ae?.classList?.contains('wsearch') ? { a: ae.selectionStart ?? 0, b: ae.selectionEnd ?? 0 } : null;
  for (const k of Object.keys(next)) {
    if (next[k] !== parts[k]) { parts[k] = next[k]; document.getElementById(k)!.innerHTML = next[k]; }
  }
  if (typing) {
    const inp = document.querySelector<HTMLInputElement>('.wsearch');
    if (inp && document.activeElement !== inp) { inp.focus(); inp.setSelectionRange(typing.a, typing.b); }
  }
}
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.classList?.contains('wsearch')) { ui.wsq = el.value; render(); }
});

// ---------- walking ----------
function stopWalk() { ui.walk = { path: [], target: -1, goal: -1 }; world.hl.walkTo = -1; }
function stepWalk(dt: number) {
  if (world.mode !== 'map' || ui.open != null) return;
  // keyboard
  let vx = 0, vz = 0;
  const k = ui.keys;
  if (k.has('arrowleft') || k.has('a')) vx--;
  if (k.has('arrowright') || k.has('d')) vx++;
  if (k.has('arrowup') || k.has('w')) vz--;
  if (k.has('arrowdown') || k.has('s')) vz++;
  if (vx || vz) {
    stopWalk(); nudge(s, vx, vz, dt);
    ui.face = Math.abs(vx) > Math.abs(vz) ? [Math.sign(vx), 0] : [0, Math.sign(vz)];
  }
  // "Space to open" when standing next to something with the keyboard
  const near = buildingNear(s, ui.face);
  world.hl.hint = near >= 0 ? `<b>Space</b> ${BUILDINGS[s.tiles[near]!.type].name} 열기` : '';
}

// ---------- input ----------
function toStage(e: { clientX: number; clientY: number }) {
  const { k, tx, ty, rot } = view;
  return rot ? [(e.clientY - ty) / k, -(e.clientX - tx) / k] as const : [(e.clientX - tx) / k, (e.clientY - ty) / k] as const;
}
function onPick(p: Pick): { a: string; i: number } | null {
  if (!p) return null;
  if (p.kind === 'tile') return { a: 'tile', i: p.idx };
  if (p.kind === 'plot') return { a: 'work', i: p.k };
  return { a: 'collect', i: 0 };
}

// ---------- press and hold a building to pick it up, drag, release to place ----------
const HOLD_MS = 380;
const press = { id: -1, from: -1, x: 0, y: 0, timer: 0, dragging: false, swallowClick: false };
function endPress() { clearTimeout(press.timer); press.id = -1; press.from = -1; press.dragging = false; world.hl.drag = null; }

stage.addEventListener('pointerdown', (e) => {
  if ((e.target as HTMLElement).id !== 'gl' || world.mode !== 'map' || ui.open != null || ui.placing) return;
  const [x, y] = toStage(e);
  const p = world.pick(x, y);
  if (p?.kind !== 'tile' || !s.tiles[p.idx]) return;
  endPress();
  Object.assign(press, { id: e.pointerId, from: p.idx, x: e.clientX, y: e.clientY });
  press.timer = window.setTimeout(() => {
    if (press.from < 0) return;
    press.dragging = true; stopWalk();
    world.hl.drag = { from: press.from, over: press.from };
    navigator.vibrate?.(15);
    toast(`${BUILDINGS[s.tiles[press.from]!.type].name}을(를) 옮길 칸에 놓으세요`);
    render();
  }, HOLD_MS);
});

stage.addEventListener('pointermove', (e) => {
  const [x, y] = toStage(e);
  if (press.id === e.pointerId) {
    if (press.dragging) {
      const p = world.pick(x, y, true);
      if (p?.kind === 'tile') world.hl.drag!.over = p.idx;
      e.preventDefault();
      return;
    }
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14) endPress(); // moved before the hold finished
  }
  if (e.pointerType !== 'mouse') return;
  world.setHover((e.target as HTMLElement).id === 'gl' ? world.pick(x, y) : null);
});

function releasePress(e: PointerEvent, cancel = false) {
  if (press.id !== e.pointerId) return;
  if (press.dragging) {
    const { from, over } = world.hl.drag!;
    press.swallowClick = true; setTimeout(() => (press.swallowClick = false), 400);
    if (!cancel && over !== from) act(moveBuilding(s, from, over));
    else toast('제자리에 뒀어요');
  }
  endPress();
  render();
}
stage.addEventListener('pointerup', (e) => releasePress(e));
stage.addEventListener('pointercancel', (e) => releasePress(e, true));
stage.addEventListener('contextmenu', (e) => e.preventDefault());

stage.addEventListener('click', (e) => {
  if (press.swallowClick) { press.swallowClick = false; return; }
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  let a: string, i: number, t: string | undefined;
  if (el) { a = el.dataset.act!; i = Number(el.dataset.i); t = el.dataset.t; }
  else if ((e.target as HTMLElement).id === 'gl') {
    const [x, y] = toStage(e);
    const r = onPick(world.pick(x, y));
    if (!r) return;
    ({ a, i } = r);
  } else return;
  ui.usingKeys = false;
  handle(a, i, t);
});

function handle(a: string, i: number, t?: string) {
  switch (a) {
    case 'tile': {
      if (ui.placing) {
        if (s.tiles[i]) { toast('빈칸을 골라 주세요', true); break; }
        const type = ui.placing;
        if (act(build(s, i, type))) { ui.placing = null; stopWalk(); }
        return;
      }
      break; // moving is WASD only; buildings open with Space/Enter
    }
    case 'closepop': ui.picker = -1; break;
    case 'close': closePanel(); break;
    case 'inv': { const bar = t as Bar; ui.bar = bar; ui.sel = ui.sel?.kind === bar && ui.sel.i === i ? null : (s[bar][i] ? { kind: bar, i } : null); break; }
    case 'boxcell': ui.sel = ui.sel?.kind === 'box' && ui.sel.i === i ? null : (openB()?.b.box?.[i] ? { kind: 'box', i } : null); break;
    case 'work': {
      const f = openB();
      if (!f?.b.slots) break;
      if (!f.b.slots[i]) { ui.picker = i; ui.sel = null; }
      else ui.sel = ui.sel?.kind === 'work' && ui.sel.i === i ? null : { kind: 'work', i };
      break;
    }
    case 'plant': { const f = openB(); if (f && act(plant(s, f.b.id, ui.picker, t as ItemId))) ui.picker = -1; return; }
    case 'collect': { const f = openB(); if (f) act(collect(s, f.b.id)); return; }
    case 'put': { const f = openB(); const k = ui.sel?.kind; if (f && (k === 'inv' || k === 'wpn' || k === 'gear')) { act(putInBox(s, f.b.id, ui.sel!.i, k)); if (!s[k][ui.sel!.i]) ui.sel = null; render(); } return; }
    case 'take': { const f = openB(); if (f && ui.sel?.kind === 'box') { act(takeFromBox(s, f.b.id, ui.sel.i)); if (!f.b.box![ui.sel.i]) ui.sel = null; render(); } return; }
    case 'clear': { const f = openB(); if (f && ui.sel?.kind === 'work') { const k = ui.sel.i; ui.sel = null; act(clearSlot(s, f.b.id, k)); } return; }
    // shop
    case 'tab': ui.shopTab = t as 'crop' | 'ore' | 'sell'; ui.page = 0; break;
    case 'page': ui.page = Math.max(0, ui.page + i); break;
    case 'shelf': {
      const it = t as ItemId, c = cartOf();
      c[it] = Math.min(ui.shopTab === 'sell' ? owned(it) : 9999, (c[it] ?? 0) + 1);
      break;
    }
    case 'cartq': {
      const it = t as ItemId, c = cartOf();
      const n = (c[it] ?? 0) + i;
      if (n <= 0) delete c[it]; else c[it] = Math.min(ui.shopTab === 'sell' ? owned(it) : 9999, n);
      break;
    }
    case 'checkout': {
      const sell = ui.shopTab === 'sell';
      if (act(sell ? sellCart(s, ui.scart) : buyCart(s, ui.cart))) { if (sell) ui.scart = {}; else ui.cart = {}; }
      return;
    }
    // armory
    case 'recipe': ui.recipe = t as ItemId; break;
    case 'craft': act(craft(s, t as ItemId)); return;
    case 'wrecipe': ui.wrecipe = t as ItemId; break;
    case 'wcraft': act(craft(s, t as ItemId, WORKSHOP_RECIPES)); return;
    // realty
    case 'contract': {
      const type = t as BuildingType;
      if (!canPay(s, BUILDINGS[type].cost)) { toast(`부족해요: ${missing(s, BUILDINGS[type].cost)}`, true); return; }
      if (!s.tiles.includes(null)) { toast('빈칸이 없어요. 땅을 넓혀 보세요', true); return; }
      closePanel(); ui.placing = type;
      toast(`${BUILDINGS[type].name} 계약! 지을 빈칸을 고르세요`);
      break;
    }
    case 'cancelplace': ui.placing = null; break;
    case 'rtab': ui.realtyTab = t as 'map' | 'bld'; break;
    case 'expand': if (act(expand(s, t as 'right' | 'down'))) stopWalk(); return;
    case 'reset':
      if (confirm('마을을 처음 상태로 되돌릴까요?')) { closePanel(); s = newGame(); ui.open = null; ui.sel = null; ui.picker = -1; ui.placing = null; stopWalk(); persist(); }
      break;
  }
  render();
}

function openPanel(b: Building, idx: number) {
  document.getElementById('toast')!.classList.add('hide');
  hideTip();
  ui.open = b.id; ui.sel = ui.sel?.kind === 'inv' || ui.sel?.kind === 'wpn' || ui.sel?.kind === 'gear' ? ui.sel : null; ui.picker = -1;
  if (b.type === 'shop') { ui.shopTab = 'crop'; ui.cart = {}; ui.scart = {}; ui.page = 0; }
  if (b.type === 'realty') ui.realtyTab = 'map';
  if (b.slots) world.enter(b, idx);
  render();
}
function closePanel() {
  const f = openB();
  if (f?.b.slots) world.exit(f.idx);
  ui.open = null; ui.picker = -1; if (ui.sel?.kind === 'box' || ui.sel?.kind === 'work') ui.sel = null;
  hideTip();
}

// ---------- keyboard ----------
const MOVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ((e.target as HTMLElement)?.tagName === 'INPUT') { // typing in the recipe search: no game shortcuts
    if (k === 'escape') (e.target as HTMLInputElement).blur();
    return;
  }
  if (k === 'escape') {
    if (ui.picker >= 0) ui.picker = -1; else if (ui.placing) ui.placing = null; else closePanel();
    render(); return;
  }
  if (k === 'tab') { // cycle the active inventory bar
    e.preventDefault();
    const order: Bar[] = ['inv', 'wpn', 'gear'];
    ui.bar = order[(order.indexOf(ui.bar) + (e.shiftKey ? 2 : 1)) % 3];
    if (ui.sel && (ui.sel.kind === 'inv' || ui.sel.kind === 'wpn' || ui.sel.kind === 'gear')) ui.sel = null;
    render(); return;
  }
  if (/^[1-5]$/.test(k) && ui.picker < 0) { // pick slot 1-5 of the active bar
    const i = Number(k) - 1;
    ui.sel = ui.sel?.kind === ui.bar && ui.sel.i === i ? null : (s[ui.bar][i] ? { kind: ui.bar, i } : null);
    if (!s[ui.bar][i]) toast('빈 칸이에요');
    render(); return;
  }
  if (MOVE_KEYS.has(k) && ui.open == null && world.mode === 'map') { ui.keys.add(k); ui.usingKeys = true; e.preventDefault(); return; }
  if ((k === ' ' || k === 'enter') && ui.open == null && world.mode === 'map') {
    const near = buildingNear(s, ui.face);
    if (near >= 0) { e.preventDefault(); openPanel(s.tiles[near]!, near); }
  }
});
window.addEventListener('keyup', (e) => ui.keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => ui.keys.clear());

// ---------- tooltip: exact numbers on hover (mouse) or press-and-hold (touch) ----------
const tipEl = document.getElementById('tip')!;
let tipFor: HTMLElement | null = null, tipTimer = 0;
function stagePos(el: HTMLElement) {
  let x = 0, y = 0, n: HTMLElement | null = el;
  while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent as HTMLElement | null; }
  return [x, y] as const;
}
function showTip(el: HTMLElement) {
  tipFor = el;
  tipEl.textContent = el.dataset.tip!;
  const [x, y] = stagePos(el);
  tipEl.style.left = `${x + el.offsetWidth / 2}px`; tipEl.style.top = `${y - 10}px`;
  tipEl.className = 'tip';
}
function hideTip() { tipFor = null; clearTimeout(tipTimer); tipEl.className = 'tip hide'; }
stage.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
  if (el) showTip(el); else if (tipFor) hideTip();
});
stage.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]');
  clearTimeout(tipTimer);
  if (el) tipTimer = window.setTimeout(() => showTip(el), 420);
});
stage.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') { clearTimeout(tipTimer); if (tipFor) tipTimer = window.setTimeout(hideTip, 1400); } });

// ---------- stage scaling ----------
const view = { k: 1, tx: 0, ty: 0, rot: false };
function fit() {
  const W = innerWidth, H = innerHeight;
  view.rot = H > W * 1.15; // portrait phone: turn the landscape stage sideways so it uses the whole screen
  if (view.rot) {
    const k = Math.min(W / STAGE_H, H / STAGE_W);
    Object.assign(view, { k, tx: (W + STAGE_H * k) / 2, ty: (H - STAGE_W * k) / 2 });
    stage.style.transform = `translate(${view.tx}px, ${view.ty}px) rotate(90deg) scale(${k})`;
  } else {
    const k = Math.min(W / STAGE_W, H / STAGE_H);
    Object.assign(view, { k, tx: (W - STAGE_W * k) / 2, ty: (H - STAGE_H * k) / 2 });
    stage.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${k})`;
  }
  world.setPixelRatio(Math.min(2, view.k * (devicePixelRatio || 1)));
  room.setPixelRatio(Math.min(2, view.k * (devicePixelRatio || 1)));
}
addEventListener('resize', fit);
fit();

// ---------- loop + save ----------
function persist() { save(s); sessionlessSet('red-border-village-at', String(Date.now())); }
function sessionlessGet(k: string) { try { return localStorage.getItem(k); } catch { return null; } }
function sessionlessSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }

let last = performance.now(), lastSave = 0, lastUi = 0, lblHtml = '';
const lblEl = document.getElementById('labels')!;
function step() {
  const now = performance.now();
  const dt = Math.min(3600, (now - last) / 1000);
  tick(s, dt);
  stepWalk(Math.min(0.25, dt));
  last = now;
  if (now - lastSave > 3000) { persist(); lastSave = now; }
  if (now - lastUi > 250) { render(); lastUi = now; }
}
function loop() {
  step();
  if (room.kind) room.frame(); else world.frame();
  const l = world.labels(s);
  if (l !== lblHtml) { lblHtml = l; lblEl.innerHTML = l; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
setInterval(() => { if (document.hidden) step(); }, 1000);
addEventListener('visibilitychange', () => { if (document.hidden) persist(); });
addEventListener('pagehide', persist);
render();

// test hook
(window as unknown as { village: unknown }).village = { get state() { return s; }, ui, render, world, handle, step };
