import { describe, expect, it } from 'vitest';
import { fmtNum, expandCost, WORKSHOP_RECIPES } from '../src/core/data';
import { moveBuilding, workerPhase, build, collect, outTotal, plant, putInBox, sellItem, buyItem, buyCart, sellCart, craft, expand, stats, takeFromBox, tick, addTo, findType, count } from '../src/core/rules';
import { migrate, emptyState, load, newGame, save, type GameState } from '../src/core/state';
import { buildingNear, doorCells, findPath, nudge, walk } from '../src/core/walk';

const farmOf = (s: GameState) => s.tiles.find((t) => t?.type === 'farm')!;
const boxOf = (s: GameState) => s.tiles.find((t) => t?.type === 'box')!;

describe('village rules', () => {
  it('starts with the three places, generators, storage and me on a free tile', () => {
    const s = newGame();
    expect([s.cols, s.rows]).toEqual([6, 6]);
    expect(s.tiles.filter(Boolean).map((b) => b!.type).sort()).toEqual(['armory', 'box', 'cave', 'factory', 'farm', 'realty', 'shop', 'workshop']);
    expect(s.tiles[s.me.z * 6 + s.me.x]).toBeNull();
    expect(s.inv[0]).toEqual({ item: 'carrot', n: 2 });
  });

  it('carrot cell fills the center every 6s automatically', () => {
    const s = emptyState(); s.gold = 1000;
    expect(build(s, 30, 'farm').ok).toBe(true);
    const f = s.tiles[30]!;
    expect(plant(s, f.id, 0, 'carrot').ok).toBe(true);
    tick(s, 5.9); expect(f.out!.carrot ?? 0).toBe(0);
    tick(s, 0.2); expect(f.out!.carrot).toBe(1);
    tick(s, 60); expect(f.out!.carrot).toBe(11);
  });

  it('center cell caps at 99 and a big catch-up step is safe', () => {
    const s = emptyState(); s.gold = 1000; build(s, 0, 'farm');
    const f = s.tiles[0]!;
    for (let i = 0; i < 8; i++) plant(s, f.id, i, 'carrot');
    tick(s, 100000);
    expect(outTotal(f)).toBe(99);
  });

  it('stacks have no limit: one slot holds any amount', () => {
    const slots = [null, null] as any[];
    expect(addTo(slots, 'apple', 123451)).toBe(0);
    expect(addTo(slots, 'apple', 49)).toBe(0);
    expect(slots[0]).toEqual({ item: 'apple', n: 123500 }); expect(slots[1]).toBeNull();
    addTo(slots, 'ore', 1);
    expect(addTo(slots, 'stone', 5)).toBe(5); // no free slot for a new kind
  });

  it('short numbers', () => {
    expect([9999, 12345, 99999, 112000, 123451, 1234567, 45e6, 999e6, 1.23e9].map(fmtNum))
      .toEqual(['9999', '12.3K', '99.9K', '112K', '123K', '1.2M', '45M', '999M', '1.2B']);
  });

  it('collect into inventory; leftover kinds wait when slots run out', () => {
    const s = newGame(); const f = farmOf(s);
    expect(collect(s, f.id).ok).toBe(true);
    expect(s.inv.filter(Boolean)).toEqual([{ item: 'carrot', n: 4 }, { item: 'apple', n: 25 }, { item: 'potato', n: 3 }]);
    s.inv = [{ item: 'stone', n: 1 }, { item: 'ore', n: 1 }, { item: 'gear', n: 1 }, { item: 'potato', n: 1 }, { item: 'carrot', n: 500 }];
    f.out = { carrot: 5, apple: 2 };
    expect(collect(s, f.id).ok).toBe(true);
    expect(s.inv[4]!.n).toBe(505);
    expect(f.out).toEqual({ apple: 2 });
  });

  it('box put / take', () => {
    const s = newGame(); const b = boxOf(s);
    expect(putInBox(s, b.id, 1).ok).toBe(true);
    expect(s.inv[1]).toBeNull();
    expect(b.box![0]).toEqual({ item: 'apple', n: 13 });
    expect(takeFromBox(s, b.id, 0).ok).toBe(true);
    expect(s.inv.find((x) => x?.item === 'apple')!.n).toBe(13);
  });

  it('shop: sell some or all, buy with gold', () => {
    const s = newGame(); const g = s.gold;
    expect(sellItem(s, 1, 10).ok).toBe(true);
    expect(s.inv[1]!.n).toBe(3); expect(s.gold).toBe(g + 60);
    expect(sellItem(s, 1).ok).toBe(true);
    expect(s.inv[1]).toBeNull(); expect(s.gold).toBe(g + 78);
    expect(buyItem(s, 'stone', 10).ok).toBe(true);
    expect(s.gold).toBe(g + 78 - 90);
    expect(buyItem(s, 'sword', 1).ok).toBe(false); // not in stock
    s.gold = 0; expect(buyItem(s, 'stone', 1).ok).toBe(false);
  });

  it('armory: crafting takes items + gold and raises stats', () => {
    const s = newGame();
    const before = stats(s);
    expect(craft(s, 'sword').ok).toBe(false); // no ore
    s.inv[2] = { item: 'ore', n: 3 }; s.inv[3] = { item: 'stone', n: 5 };
    const g = s.gold;
    expect(craft(s, 'sword').ok).toBe(true);
    expect(s.gold).toBe(g - 40);
    expect(s.inv.find((x) => x?.item === 'ore')).toBeUndefined();
    expect(s.inv.find((x) => x?.item === 'stone')!.n).toBe(3);
    expect(s.wpn[0]).toEqual({ item: 'sword', n: 1 }); // weapons live in their own bar
    expect(stats(s).atk).toBe(before.atk + 5);
    putInBox(s, boxOf(s).id, 0, 'wpn');
    expect(s.wpn[0]).toBeNull();
    expect(stats(s).atk).toBe(before.atk + 5); // still yours in storage
  });

  it('shop cart: buys everything or nothing; old saves move equipment into its bars', () => {
    const s = newGame(); const g = s.gold;
    expect(buyCart(s, { stone: 2, ore: 1 }).ok).toBe(true);
    expect(s.gold).toBe(g - 2 * 9 - 24);
    expect(buyCart(s, {}).ok).toBe(false);
    s.gold = 5; expect(buyCart(s, { gear: 1 }).ok).toBe(false);
    const g1 = s.gold; s.wpn[0] = { item: 'sword', n: 2 };
    expect(sellCart(s, { sword: 3 }).ok).toBe(false);
    expect(sellCart(s, { sword: 1, apple: 13 }).ok).toBe(true);
    expect(s.gold).toBe(g1 + 60 + 78); expect(s.wpn[0]!.n).toBe(1); expect(s.inv.find((x) => x?.item === 'apple')).toBeUndefined();
    expect(s.inv.find((x) => x?.item === 'gear')).toBeUndefined();
    const v3: any = { v: 3, t: 0, gold: 1, atk: 0, def: 0, size: 6, inv: [{ item: 'sword', n: 1 }, { item: 'carrot', n: 2 }, { item: 'armor', n: 1 }, null, null], nextId: 2, tiles: Array(36).fill(null), me: { x: 0, z: 0 } };
    const m = migrate(v3);
    expect(m.inv.filter(Boolean)).toEqual([{ item: 'carrot', n: 2 }]);
    expect(m.wpn[0]).toEqual({ item: 'sword', n: 1 }); expect(m.gear[0]).toEqual({ item: 'armor', n: 1 });
  });

  it('realty: building needs gold and items; places cannot be built', () => {
    const s = newGame();
    const empty = s.tiles.findIndex((t, i) => !t && i !== s.me.z * 6 + s.me.x);
    expect(build(s, empty, 'cave').ok).toBe(false); // needs 10 carrots
    s.inv[0]!.n = 12;
    expect(build(s, empty, 'cave').ok).toBe(true);
    expect(s.inv[0]!.n).toBe(2);
    expect(build(s, s.tiles.indexOf(null), 'shop').ok).toBe(false);
    expect(build(s, findType(s, 'farm'), 'box').ok).toBe(false); // occupied
  });

  it('realty: land grows one row/column at a time and buildings keep their place', () => {
    const s = newGame(); s.gold = 1e6; s.inv[2] = { item: 'stone', n: 1000 }; s.inv[3] = { item: 'ore', n: 1000 }; s.inv[4] = { item: 'gear', n: 100 };
    const farmB = farmOf(s); // (4,3)
    expect(expandCost(6, 6)).toEqual({ gold: 250, items: { stone: 15 } });
    expect(expand(s, 'right').ok).toBe(true);
    expect([s.cols, s.rows, s.tiles.length]).toEqual([7, 6, 42]);
    expect(s.tiles[3 * 7 + 4]).toBe(farmB);
    expect(expand(s, 'down').ok).toBe(true);
    expect([s.cols, s.rows, s.tiles.length]).toEqual([7, 7, 49]);
    expect(s.tiles[3 * 7 + 4]).toBe(farmB);
    while (s.cols < 10) expect(expand(s, 'right').ok).toBe(true);
    expect(expand(s, 'right').ok).toBe(false);
    while (s.rows < 10) expect(expand(s, 'down').ok).toBe(true);
    expect(expand(s, 'down').ok).toBe(false);
    expect(s.tiles.length).toBe(100);
    expect(s.tiles[3 * 10 + 4]).toBe(farmB);
  });

  it('save / load roundtrip', () => {
    const mem = new Map<string, string>();
    const store = { setItem: (k: string, v: string) => mem.set(k, v), getItem: (k: string) => mem.get(k) ?? null };
    const s = newGame(); tick(s, 30);
    save(s, store);
    expect(load(store)).toEqual(s);
    expect(load({ getItem: () => '{bad' })).toBeNull();
  });

  it('4 workers per cell, staggered; a delivery lands exactly when one worker wraps to the center', () => {
    const s = emptyState(); s.gold = 1000; build(s, 0, 'farm');
    const f = s.tiles[0]!; plant(s, f.id, 0, 'carrot');
    const w = f.slots![0]!;
    expect(w.workers).toBe(4);
    expect([0, 1, 2, 3].map((i) => workerPhase(w, i))).toEqual([0, 0.25, 0.5, 0.75]);
    tick(s, 5.99); expect(f.out!.carrot ?? 0).toBe(0);
    tick(s, 0.02); expect(f.out!.carrot).toBe(1);
    tick(s, 24); expect(f.out!.carrot).toBe(5);
  });

  it('migrates v1/v2 saves: schools refunded, places added, me placed', () => {
    const v2: any = { v: 2, t: 0, gold: 10, atk: 1, def: 1, inv: [null, null, null, null, null], nextId: 9, tiles: Array(36).fill(null) };
    v2.tiles[0] = { id: 1, type: 'school' }; v2.tiles[1] = { id: 2, type: 'school' }; v2.tiles[7] = { id: 3, type: 'farm', slots: Array(8).fill(null), out: {} };
    const s = migrate(v2);
    expect(s.v).toBe(5); expect([s.cols, s.rows]).toEqual([6, 6]); expect(s.gold).toBe(410);
    expect(s.tiles.filter(Boolean).map((b) => b!.type).sort()).toEqual(['armory', 'farm', 'realty', 'shop', 'workshop']);
    expect(s.tiles[s.me.z * 6 + s.me.x]).toBeNull();
    const old: any = { v: 2, t: 0, gold: 1, atk: 0, def: 0, inv: [null, null, null, null, null], nextId: 9, tiles: Array(60).fill(null) };
    old.tiles[16] = { id: 2, type: 'factory' }; old.tiles[59] = { id: 3, type: 'box' };
    expect(migrate(old).tiles.length).toBe(36);
  });

  it('workshop: limestone + clay = cement, then sand + gravel + cement = concrete', () => {
    const s = newGame(); s.gold = 100;
    expect(craft(s, 'concrete', WORKSHOP_RECIPES).ok).toBe(false);
    s.inv = [null, null, null, null, null];
    for (const [i, n] of [['limestone', 2], ['clay', 1], ['sand', 2], ['gravel', 2]] as const) expect(addTo(s.inv, i, n)).toBe(0);
    expect(craft(s, 'concrete', WORKSHOP_RECIPES).ok).toBe(false); // no cement yet
    const r = craft(s, 'cement', WORKSHOP_RECIPES);
    expect(r.ok).toBe(true); expect(s.gold).toBe(95);
    expect(count(s, 'cement')).toBe(1); expect(count(s, 'limestone')).toBe(0);
    expect(craft(s, 'concrete', WORKSHOP_RECIPES).ok).toBe(true);
    expect(count(s, 'concrete')).toBe(1); expect(count(s, 'cement')).toBe(0); expect(count(s, 'sand')).toBe(0);
    expect(craft(s, 'cement').ok).toBe(false); // not an armory recipe
  });

  it('v4 saves get a workshop on a free tile', () => {
    const s = newGame(); const v4: any = JSON.parse(JSON.stringify(s)); v4.v = 4;
    const wi = v4.tiles.findIndex((b: any) => b?.type === 'workshop'); v4.tiles[wi] = null;
    const m = migrate(v4);
    expect(m.v).toBe(5);
    expect(m.tiles.filter((b) => b?.type === 'workshop').length).toBe(1);
    expect(m.tiles[m.me.z * m.cols + m.me.x]).toBeNull();
  });

  it('buildings move or swap; me steps off a building dropped on it', () => {
    const s = newGame();
    const shop = findType(s, 'shop');
    const meIdx = s.me.z * 6 + s.me.x;
    expect(moveBuilding(s, shop, meIdx).ok).toBe(true);
    expect(s.tiles[meIdx]!.type).toBe('shop');
    expect(s.tiles[s.me.z * 6 + s.me.x]).toBeNull();
  });

  it('walking: path goes around buildings to the door of a building', () => {
    const s = newGame(); // me (2,4); shop at (2,0) — door is (2,1)
    const shop = findType(s, 'shop');
    const doors = doorCells(s, shop);
    expect(doors[0]).toEqual([2, 1]);
    const path = findPath(s, doors)!;
    expect(path.at(-1)).toEqual([2, 1]);
    for (const [c, r] of path) expect(s.tiles[r * 6 + c]).toBeNull();
    let done = false; for (let i = 0; i < 100 && !done; i++) done = walk(s, path, 0.1);
    expect(done).toBe(true); expect([s.me.x, s.me.z]).toEqual([2, 1]);
    expect(buildingNear(s)).toBe(shop);
    // walled in → no path
    const t = emptyState(); t.me = { x: 0, z: 0 }; t.tiles[1] = { id: 1, type: 'box' }; t.tiles[6] = { id: 2, type: 'box' };
    expect(findPath(t, [[5, 5]])).toBeNull();
  });

  it('keyboard nudge cannot enter a building tile or leave the land', () => {
    const s = newGame(); s.me = { x: 2, z: 1 }; // under the shop
    for (let i = 0; i < 30; i++) nudge(s, 0, -1, 0.1);
    expect(s.me.z).toBeGreaterThan(0.5);
    s.me = { x: 0, z: 5 };
    for (let i = 0; i < 30; i++) nudge(s, -1, 1, 0.1);
    expect(s.me.x).toBeGreaterThan(-0.5); expect(s.me.z).toBeLessThan(5.5);
  });
});
