import { WORKERS, TRIP, BUILDINGS, ITEMS, OUT_CAP, MAX_SIZE, RECIPES, SHOP_STOCK, type Recipe, barOf, expandCost, type Bar, type Bag, type BuildingType, type Cost, type ItemId } from './data';
import { makeBuilding, placeMeFree, type Building, type GameState, type Stack } from './state';

export type Result = { ok: true; msg?: string } | { ok: false; msg: string };
const ok = (msg?: string): Result => ({ ok: true, msg });
const fail = (msg: string): Result => ({ ok: false, msg });

/** where worker i of a slot is in its round trip (0 = just dropped at the center) */
export const workerPhase = (slot: { prog: number; workers: number }, i: number) => (slot.prog + i / slot.workers) % 1;
export const TRIP_PHASES = TRIP;

export const outTotal = (b: Building) => Object.values(b.out ?? {}).reduce((a, n) => a + (n ?? 0), 0);

export function findBuilding(s: GameState, id: number): { b: Building; idx: number } | null {
  const idx = s.tiles.findIndex((t) => t?.id === id);
  return idx < 0 ? null : { b: s.tiles[idx]!, idx };
}
export const findType = (s: GameState, type: BuildingType) => s.tiles.findIndex((t) => t?.type === type);

/** production speed multiplier at a tile (no buffs for now) */
export function speedAt(_s: GameState, _idx: number) { return 1; }

export function workPeriod(type: BuildingType, item: ItemId) {
  return BUILDINGS[type].works?.find((w) => w.item === item)?.period ?? Infinity;
}

/** advance the world by dt seconds (works for big catch-up steps too) */
export function tick(s: GameState, dt: number) {
  s.t += dt;
  s.tiles.forEach((b, idx) => {
    if (!b?.slots || !b.out) return;
    const mult = speedAt(s, idx);
    for (const slot of b.slots) {
      if (!slot) continue;
      const w = Math.max(1, slot.workers | 0);
      // one round trip takes period × workers; each worker delivers once per trip → 1 item per period overall
      let a = slot.prog * w; // in "deliveries"
      let left = (dt * mult) / workPeriod(b.type, slot.item);
      while (left > 0) {
        const toNext = Math.floor(a) + 1 - a; // until the next worker reaches the center
        if (left < toNext) { a += left; break; }
        if (outTotal(b) >= OUT_CAP) { a = Math.floor(a) + 1 - 1e-6; break; } // center full: everyone waits
        a += toNext; left -= toNext;
        b.out[slot.item] = (b.out[slot.item] ?? 0) + 1;
      }
      slot.prog = (a / w) % 1;
    }
  });
}

// ---------- items in the inventory ----------
export const count = (s: GameState, item: ItemId) => s.inv.reduce((a, st) => a + (st?.item === item ? st.n : 0), 0);
export const canPay = (s: GameState, c: Cost) =>
  s.gold >= c.gold && Object.entries(c.items ?? {}).every(([i, n]) => count(s, i as ItemId) >= (n ?? 0));
/** what is missing, as text, or '' */
export function missing(s: GameState, c: Cost) {
  const out: string[] = [];
  if (s.gold < c.gold) out.push(`골드 ${c.gold - s.gold}`);
  for (const [i, n] of Object.entries(c.items ?? {}) as [ItemId, number][]) {
    const lack = n - count(s, i);
    if (lack > 0) out.push(`${ITEMS[i].name} ${lack}`);
  }
  return out.join(', ');
}
export function takeItem(s: GameState, item: ItemId, n: number) {
  for (let i = 0; i < s.inv.length && n > 0; i++) {
    const st = s.inv[i];
    if (st?.item !== item) continue;
    const k = Math.min(n, st.n); st.n -= k; n -= k;
    if (!st.n) s.inv[i] = null;
  }
}
function pay(s: GameState, c: Cost): Result {
  if (!canPay(s, c)) return fail(`부족해요: ${missing(s, c)}`);
  s.gold -= c.gold;
  for (const [i, n] of Object.entries(c.items ?? {}) as [ItemId, number][]) takeItem(s, i, n);
  return ok();
}

/** the bar (slot array) an item belongs in */
export const bagOf = (s: GameState, item: ItemId) => s[barOf(item)];

/** put n of item into a slot array: one stack per item, no limit; returns how many did NOT fit (no free slot) */
export function addTo(slots: (Stack | null)[], item: ItemId, n: number): number {
  if (n <= 0) return 0;
  const st = slots.find((x) => x?.item === item);
  if (st) { st.n += n; return 0; }
  const i = slots.indexOf(null);
  if (i < 0) return n;
  slots[i] = { item, n };
  return 0;
}

// ---------- buildings ----------
export function build(s: GameState, idx: number, type: BuildingType): Result {
  if (idx < 0 || idx >= s.tiles.length) return fail('맵 밖이에요');
  if (s.tiles[idx]) return fail('이미 건물이 있어요');
  if (BUILDINGS[type].kind === 'place') return fail('여긴 마을에 하나뿐인 곳이에요');
  const r = pay(s, BUILDINGS[type].cost);
  if (!r.ok) return r;
  s.tiles[idx] = makeBuilding(s, type);
  placeMeFree(s);
  return ok(`${BUILDINGS[type].name} 건설 완료!`);
}

/** move a building to another tile; if that tile is taken, the two swap places */
export function moveBuilding(s: GameState, from: number, to: number): Result {
  const n = s.tiles.length;
  if (from < 0 || to < 0 || from >= n || to >= n) return fail('맵 밖이에요');
  const b = s.tiles[from];
  if (!b) return fail('옮길 건물이 없어요');
  if (from === to) return fail('같은 자리예요');
  const other = s.tiles[to];
  s.tiles[to] = b; s.tiles[from] = other;
  placeMeFree(s);
  return ok(other ? `${BUILDINGS[b.type].name} ↔ ${BUILDINGS[other.type].name} 자리 바꿈` : `${BUILDINGS[b.type].name} 옮김`);
}

/** grow the land by one column ('right') or one row ('down'); buildings keep their column/row */
export function expand(s: GameState, dir: 'right' | 'down'): Result {
  if (dir === 'right' ? s.cols >= MAX_SIZE : s.rows >= MAX_SIZE) return fail(`이미 최대예요 (${MAX_SIZE}칸)`);
  const r = pay(s, expandCost(s.cols, s.rows));
  if (!r.ok) return r;
  if (dir === 'down') s.tiles.push(...Array<Building | null>(s.cols).fill(null)), s.rows++;
  else {
    const n = s.cols + 1;
    const tiles: (Building | null)[] = Array(n * s.rows).fill(null);
    s.tiles.forEach((b, i) => { if (b) tiles[Math.floor(i / s.cols) * n + (i % s.cols)] = b; });
    s.tiles = tiles; s.cols = n;
  }
  return ok(`땅이 ${s.cols}×${s.rows}로 넓어졌어요!`);
}

export function plant(s: GameState, id: number, slot: number, item: ItemId): Result {
  const f = findBuilding(s, id);
  if (!f?.b.slots) return fail('생산 건물이 아니에요');
  const w = BUILDINGS[f.b.type].works!.find((x) => x.item === item);
  if (!w) return fail('여기서는 만들 수 없어요');
  if (f.b.slots[slot] !== null || slot < 0 || slot >= f.b.slots.length) return fail('빈 칸이 아니에요');
  if (s.gold < w.cost) return fail(`골드가 부족해요 (${w.cost} 필요)`);
  s.gold -= w.cost;
  f.b.slots[slot] = { item, prog: 0, workers: WORKERS };
  return ok(`${w.name} 시작`);
}

export function clearSlot(s: GameState, id: number, slot: number): Result {
  const f = findBuilding(s, id);
  if (!f?.b.slots?.[slot]) return fail('빈 칸이에요');
  f.b.slots[slot] = null;
  return ok();
}

/** center (blue) cell → inventory */
export function collect(s: GameState, id: number): Result {
  const f = findBuilding(s, id);
  if (!f?.b.out) return fail('생산 건물이 아니에요');
  let moved = 0, left = 0;
  for (const item of Object.keys(f.b.out) as ItemId[]) {
    const n = f.b.out[item] ?? 0;
    if (!n) { delete f.b.out[item]; continue; }
    const rest = addTo(s.inv, item, n);
    moved += n - rest; left += rest;
    if (rest) f.b.out[item] = rest; else delete f.b.out[item];
  }
  if (!moved && !left) return fail('아직 모인 게 없어요');
  if (left) return moved ? ok(`${moved}개 옮김 · 인벤토리 칸이 모자라요`) : fail('인벤토리 칸이 모자라요');
  return ok(`${moved}개를 인벤토리로 옮겼어요`);
}

function moveStack(from: (Stack | null)[], i: number, to: (Stack | null)[]): number {
  const st = from[i];
  if (!st) return -1;
  const rest = addTo(to, st.item, st.n);
  const moved = st.n - rest;
  from[i] = rest ? { item: st.item, n: rest } : null;
  return moved;
}

export function putInBox(s: GameState, id: number, invIdx: number, bar: Bar = 'inv'): Result {
  const f = findBuilding(s, id);
  if (!f?.b.box) return fail('창고가 아니에요');
  const m = moveStack(s[bar], invIdx, f.b.box);
  if (m < 0) return fail('넣을 아이템을 골라 주세요');
  return m ? ok(`${m}개 넣었어요`) : fail('창고가 가득 찼어요');
}

export function takeFromBox(s: GameState, id: number, boxIdx: number): Result {
  const f = findBuilding(s, id);
  if (!f?.b.box) return fail('창고가 아니에요');
  const st = f.b.box[boxIdx];
  const m = moveStack(f.b.box, boxIdx, st ? bagOf(s, st.item) : s.inv);
  if (m < 0) return fail('꺼낼 칸을 골라 주세요');
  return m ? ok(`${m}개 꺼냈어요`) : fail('인벤토리 칸이 모자라요');
}

// ---------- shop ----------
/** sell n (or everything when n is Infinity) of an inventory stack */
export function sellItem(s: GameState, invIdx: number, n = Infinity, bar: Bar = 'inv'): Result {
  const st = s[bar][invIdx];
  if (!st) return fail('팔 아이템을 골라 주세요');
  const k = Math.min(st.n, Math.max(1, Math.floor(n)));
  const g = k * ITEMS[st.item].sell;
  s.gold += g;
  st.n -= k;
  const name = ITEMS[st.item].name;
  if (!st.n) s[bar][invIdx] = null;
  return ok(`${name} ${k}개 판매 +${g}`);
}

export function buyItem(s: GameState, item: ItemId, n: number): Result {
  const price = ITEMS[item].buy;
  if (!price) return fail('상점에 없는 물건이에요');
  const g = price * n;
  if (s.gold < g) return fail(`골드가 부족해요 (${g} 필요)`);
  if (addTo(s.inv, item, n)) return fail('인벤토리 칸이 모자라요');
  s.gold -= g;
  return ok(`${ITEMS[item].name} ${n}개 구매 -${g}`);
}

/** buy a whole cart at once (all or nothing) */
export function buyCart(s: GameState, cart: Partial<Record<ItemId, number>>): Result {
  const lines = (Object.entries(cart) as [ItemId, number][]).filter(([i, n]) => n > 0 && SHOP_STOCK.includes(i));
  if (!lines.length) return fail('장바구니가 비어 있어요');
  const total = lines.reduce((a, [i, n]) => a + ITEMS[i].buy! * n, 0);
  if (s.gold < total) return fail(`골드가 부족해요 (${total} 필요)`);
  const free = s.inv.filter((x) => !x).length;
  const newKinds = lines.filter(([i]) => !s.inv.some((x) => x?.item === i)).length;
  if (newKinds > free) return fail('인벤토리 칸이 모자라요');
  for (const [i, n] of lines) addTo(s.inv, i, n);
  s.gold -= total;
  return ok(`${lines.length}종 구매 완료 -${total}`);
}

/** sell a cart of items (by kind, from whichever bar holds them); all or nothing */
export function sellCart(s: GameState, cart: Partial<Record<ItemId, number>>): Result {
  const lines = (Object.entries(cart) as [ItemId, number][]).filter(([, n]) => n > 0);
  if (!lines.length) return fail('장바구니가 비어 있어요');
  const have = (i: ItemId) => bagOf(s, i).reduce((a, st) => a + (st?.item === i ? st.n : 0), 0);
  if (lines.some(([i, n]) => n > have(i))) return fail('가진 것보다 많아요');
  let total = 0;
  for (const [i, n] of lines) {
    const bag = bagOf(s, i);
    let left = n;
    for (let k = 0; k < bag.length && left > 0; k++) {
      const st = bag[k];
      if (st?.item !== i) continue;
      const d = Math.min(left, st.n); st.n -= d; left -= d;
      if (!st.n) bag[k] = null;
    }
    total += ITEMS[i].sell * n;
  }
  s.gold += total;
  return ok(`판매 완료 +${total}`);
}

// ---------- armory ----------
export function craft(s: GameState, item: ItemId, list: Recipe[] = RECIPES): Result {
  const rc = list.find((r) => r.item === item);
  if (!rc) return fail('만들 수 없는 물건이에요');
  const out = bagOf(s, item);
  const keep = { gold: s.gold, inv: s.inv.map((x) => (x ? { ...x } : null)) };
  const r = pay(s, { gold: rc.gold, items: rc.needs });
  if (!r.ok) return r;
  if (addTo(out, item, 1)) { // no room even after the materials were used: undo
    s.gold = keep.gold; s.inv = keep.inv;
    return fail(barOf(item) === 'inv' ? '아이템 칸이 모자라요' : '장비 칸이 모자라요');
  }
  const d = ITEMS[item];
  return ok(`${d.name} 완성!${d.atk ? ` 공격 +${d.atk}` : d.def ? ` 방어 +${d.def}` : ''}`);
}

/** attack/defense: base + every piece of equipment you own (inventory and storage) */
export function stats(s: GameState) {
  let atk = s.atk, def = s.def;
  const add = (st: Stack | null) => { if (st) { atk += (ITEMS[st.item].atk ?? 0) * st.n; def += (ITEMS[st.item].def ?? 0) * st.n; } };
  s.inv.forEach(add); s.wpn.forEach(add); s.gear.forEach(add);
  for (const b of s.tiles) b?.box?.forEach(add);
  return { atk, def };
}
