import { describe, expect, it, vi } from 'vitest';
import { HOUSES, MINE, Walls, canStand, floor, ground, inMine } from '../src/low/land';
import { ORES, VEINS } from '../src/low/mine';
import { doorOf } from '../src/low/places';
import { Group, Vector3 } from 'three';
import { Lump, pluck } from '../src/low/kit';
import { PLAZA, pathDist } from '../src/low/land';
import { FARM, ROWS, bedAt, makeFarm } from '../src/low/farm';
import { GRIPS, THINGS, code, isCode, kindOf, toolMesh } from '../src/low/tools';
import { TURF } from '../src/low/turf';
import { buildVillage } from '../src/low/village';
import { KINDS as ACTS, BLOW, SWING, blowIn, hitAt, swingOf, toolIn, toolPose } from '../src/play/moves';
import { SORTS as TREES, TREE, makeWoods } from '../src/low/woods';
import { GOODS, GOOD_IDS, KINDS, MADE, NEED, SLOTS, SORTS, START, STOCK, TIER, TOOLS, at, move, placeOf, wear, buy, cleanBag, costOf, craft, forge, make, mix, nameOf, needOf, place, put, sell, short, sortOf } from '../src/play/bag';

describe('the mine', () => {
  const w = new Walls();
  it('you walk straight in, and the rock holds on both sides of the way', () => {
    for (let z = MINE.z + MINE.r + 4; z > MINE.z - 4; z -= 0.25) { expect(w.push(MINE.x, z)).toEqual([MINE.x, z]); expect(canStand(MINE.x, z)).toBe(true); expect(Math.abs(floor(MINE.x, z) - floor(MINE.x, z - 0.25))).toBeLessThan(0.2); }
    for (const s of [-1, 1]) for (const z of [MINE.z + 14, MINE.z + 17]) expect(Math.abs(w.push(MINE.x + s * 3, z)[0] - MINE.x)).toBeLessThan(MINE.w);
    for (let a = 0.4; a < 5.9; a += 0.1) { const [x, z] = w.push(MINE.x + Math.sin(a) * (MINE.r - 0.5), MINE.z + Math.cos(a) * (MINE.r - 0.5)); expect(Math.hypot(x - MINE.x, z - MINE.z)).toBeGreaterThan(MINE.r); const [p, q] = w.push(MINE.x + Math.sin(a) * (MINE.cave + 0.4), MINE.z + Math.cos(a) * (MINE.cave + 0.4)); expect(Math.hypot(p - MINE.x, q - MINE.z)).toBeLessThan(MINE.cave); }
  });
  it('the cavern floor is level and every vein can be reached from it', () => {
    for (const [kind, a, d, r] of VEINS) { const x = MINE.x + Math.sin(a) * d, z = MINE.z + Math.cos(a) * d, inside = d < MINE.cave, k = d + (inside ? -1 : 1) * (r + 0.7), sx = MINE.x + Math.sin(a) * k, sz = MINE.z + Math.cos(a) * k; expect(ORES[kind].hits).toBeGreaterThan(0); expect(inMine(x, z)).toBe(inside); const [px, pz] = w.push(sx, sz); expect(Math.hypot(px - x, pz - z) - r, kind + a).toBeLessThan(1.35); expect(canStand(px, pz)).toBe(true); if (inside) expect(Math.abs(ground(x, z) - ground(MINE.x, MINE.z))).toBeLessThan(0.1); }
    for (const k of Object.keys(ORES)) expect(VEINS.some((v) => v[0] === k)).toBe(true);
  });
  it('the shopkeeper, the carpenter and the smith are on open ground near the square, and the last two are neighbours', () => { const at = (['shop', 'workshop', 'armory'] as const).map((k) => doorOf(k, HOUSES, 0, 1.6)); for (const d of at) { expect(canStand(d.x, d.z)).toBe(true); expect(Math.hypot(d.x, d.z)).toBeLessThan(20); } expect(Math.hypot(at[1].x - at[2].x, at[1].z - at[2].z)).toBeLessThan(16); });
});

describe('what I own', () => {
  it('you start with nothing; the workshop turns wood into the five wooden tools, which go into the first slots', () => {
    const b = cleanBag(null); expect(b.coins).toBe(START); for (const k of KINDS) { expect(craft(b, k)).toBe(false); put(b, 'wood', TOOLS[k].wood - 1); expect(craft(b, k)).toBe(false); put(b, 'wood', 1); expect(craft(b, k)).toBe(true); expect(b.goods.wood).toBe(0); put(b, 'wood', 9); expect(craft(b, k)).toBe(false); b.goods.wood = 0; } expect(b).toMatchObject({ coins: 0, pick: 1, axe: 1, shovel: 1, hoe: 1, sword: 1, bar: ['axe', 'pick', 'shovel', 'hoe', 'sword'], on: 0 });
  });
  it('everything belongs to one sort, and the carpenter knows what each thing takes', () => {
    for (const i of [...KINDS, ...GOOD_IDS]) expect(SORTS.map((s) => s[0])).toContain(sortOf(i)); expect([sortOf('axe'), sortOf('wood'), sortOf('petal'), sortOf('gold'), sortOf('corn'), sortOf('dirt'), sortOf('cowhide')]).toEqual(['tool', 'wood', 'leaf', 'ore', 'crop', 'earth', 'hide']);
    const b = cleanBag(null); for (const m of MADE) { const { g, n } = needOf(b, m); expect(n).toBeGreaterThan(0); put(b, g, n); expect(make(b, m)).toBe(true); expect(b.goods[g]).toBe(0); } expect(needOf(b, 'axe').n).toBe(0); expect(needOf(b, 'frog').n).toBe(5);
  });
  it('the shop sells fruit and silver for more than it pays for them, one at a time or ten', () => {
    for (const g of ['apple', 'cherry', 'silver'] as const) expect(STOCK).toContain(g); for (const g of STOCK) expect(costOf(g)).toBeGreaterThan(GOODS[g].price); const b = cleanBag({ v: 2, coins: costOf('silver') * 3 }); expect(buy(b, 'silver', 10)).toBe(false); expect(buy(b, 'silver', 2)).toBe(true); expect(buy(b, 'wood')).toBe(false); expect(buy(b, 'silver', -5)).toBe(false); expect(b).toMatchObject({ coins: costOf('silver'), goods: { silver: 2, wood: 0 } }); expect(sell(b, 'silver', 1)).toBe(GOODS.silver.price); expect(b.goods.silver).toBe(1);
  });
  it('never fills up, and sells', () => {
    const b = cleanBag({ coins: 0, pick: 1 }); for (let i = 0; i < 300; i++) put(b, 'wood', 3); put(b, 'gold', 9); expect(b.goods.wood).toBe(900); expect(sell(b, 'wood')).toBe(900 * GOODS.wood.price); expect(b.goods).toMatchObject({ wood: 0, gold: 9 }); expect(sell(b, 'all')).toBe(9 * GOODS.gold.price);
  });
  it('the smith makes a better tool out of the one you have and five of a metal, never a worse one', () => {
    const b = cleanBag({ v: 2, coins: 0, pick: 1, goods: { copper: 5, ore: 5, gold: 4, stone: 99 } }); expect(mix(b, 'pick', 'stone')).toBe(0); expect(mix(b, 'axe', 'ore')).toBe(0); expect(mix(b, 'pick', null)).toBe(0); expect(forge(b, 'pick', 'gold')).toBe(false); expect(forge(b, 'pick', 'ore')).toBe(true); expect(b).toMatchObject({ pick: 3, goods: { ore: 0, copper: 5 } }); expect(nameOf(b, 'pick')).toBe('철 곡괭이'); expect(forge(b, 'pick', 'copper')).toBe(false); put(b, 'gold', 1); expect(forge(b, 'pick', 'gold')).toBe(true); expect(nameOf(b, 'pick')).toBe('금 곡괭이'); expect(b.goods.gold).toBe(4 + 1 - NEED);
    for (let i = 1; i < TIER.length; i++) expect(TIER[i].power).toBeGreaterThan(TIER[i - 1].power); expect(ORES.gold.hits).toBeGreaterThan(ORES.stone.hits * 3);
    for (const k of KINDS) for (let t = 2; t <= TIER.length; t++) { expect(swingOf(BLOW[k] + t)).toBeLessThan(swingOf(BLOW[k] + (t - 1))); } expect(Math.ceil(TREE.hits / TIER[1].power) * swingOf('chop2')).toBeLessThan(TREE.hits * swingOf('chop1') * 0.6); // the next tool is worth it
  });
  it('things in E lie where I put them: onto a blank, in exchange for another, in and out of the slots; nothing is ever lost or there twice', () => {
    const b = cleanBag({ v: 2, axe: 1, pick: 1, goods: { wood: 5, stone: 2, gold: 1 }, armor: { cow: 2 }, bar: ['axe', null, null, null, null] }); expect(b.grid).toEqual(['pick', 'cow', 'wood', 'stone', 'gold']);
    expect(move(b, placeOf(b, 'wood'), SLOTS + 9)).toBe(true); expect(b.grid[9]).toBe('wood'); expect(b.grid[2]).toBe(null); move(b, placeOf(b, 'gold'), placeOf(b, 'wood')); expect([b.grid[9], b.grid[4]]).toEqual(['gold', 'wood']); expect(cleanBag(JSON.parse(JSON.stringify(b)))).toEqual(b);
    move(b, 0, placeOf(b, 'stone')); expect(b.bar[0]).toBe('stone'); expect(b.grid).toContain('axe'); expect(move(b, placeOf(b, 'cow'), 1)).toBe(false); expect(move(b, 0, placeOf(b, 'cow'))).toBe(false); for (const bad of [-1, 1.5, NaN, 9999]) expect(move(b, 0, bad)).toBe(false); expect(move(b, 3, 1)).toBe(false);
    put(b, 'coal', 1); expect(b.grid[2]).toBe('coal'); place(b, 'coal', 0); expect(b.grid).toContain('stone'); wear(b, 'cow'); expect(at(b, placeOf(b, 'cow'))).toBe('cow'); sell(b, 'gold'); expect(b.grid).not.toContain('gold');
    let q = 7; for (let i = 0; i < 500; i++) { q = (q * 7919 + 13) % 10007; move(b, q % 20, (q >> 4) % 20); const all = [...b.bar, ...b.grid].filter(Boolean); expect(new Set(all).size).toBe(all.length); expect(all.sort()).toEqual(['axe', 'coal', 'cow', 'pick', 'stone', 'wood']); }
    expect(cleanBag({ v: 2, axe: 1, bar: [], grid: ['<b>', 'axe', 'axe', 7, null, 'dragon'] })).toMatchObject({ grid: [null, 'axe'] }); expect(cleanBag({ v: 2, axe: 1, grid: 'axe' }).bar[0]).toBe('axe');
  });
  it('five slots: items swap, leave, and go when there are none left', () => {
    const b = cleanBag({ v: 2, pick: 1, axe: 1, goods: { dirt: 3 } }); place(b, 'dirt', 0); expect(b.bar).toEqual(['dirt', 'pick', null, null, null]); place(b, 'pick', 0); expect(b.bar).toEqual(['pick', 'dirt', null, null, null]); place(b, 'gold', 2); place(b, 'pick', 9); expect(b.bar).toEqual(['pick', 'dirt', null, null, null]); place(b, 'axe', 4); place(b, null, 0); sell(b, 'dirt'); expect(b.bar).toEqual([null, null, null, null, 'axe']);
  });
  it('big numbers are cut short', () => { for (const [n, s] of [[0, '0'], [100, '100'], [999, '999'], [1000, '1K'], [1300, '1.3K'], [1999, '1.9K'], [10000, '10K'], [12345, '12.3K'], [123456, '123K'], [2500000, '2.5M'], [4e9, '4B']] as const) expect(short(n)).toBe(s); });
  it('older and broken saves are read, a bag bought before is paid back, and nothing is lost', () => {
    expect(cleanBag({ coins: -5, pick: 99, axe: 'x', ores: { gold: 1e15, stone: NaN, coal: 7 } })).toMatchObject({ coins: 0, pick: 4, axe: 0, goods: { gold: 1e12, stone: 0, coal: 7, wood: 0 }, bar: ['pick', null, null, null, null] }); expect(cleanBag({ coins: 5, pick: 1, bag: 1 })).toMatchObject({ coins: 125, pick: 1 }); expect(cleanBag({ coins: 3 })).toMatchObject({ coins: 3, hoe: 0 }); expect(cleanBag('hi').coins).toBe(START);
    expect(cleanBag({ pick: 2 }).pick).toBe(3); expect(cleanBag({ v: 2, pick: 2, bar: ['pick', 'pick', '<b>', 'axe', 7, 'pick'], on: 99 })).toMatchObject({ pick: 2, bar: ['pick', null, null, null, null], on: 4 });
    const b = cleanBag(null); put(b, 'wood', 9); craft(b, 'axe'); place(b, 'wood', 3); b.on = 3; expect(cleanBag(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
});

describe('tools', () => {
  it('everything you can own has a shape and a number that others accept', () => {
    expect([...THINGS].sort()).toEqual([...GOOD_IDS].sort()); for (const k of KINDS) for (let t = 1; t <= TIER.length; t++) { expect(isCode(code(k, t))).toBe(true); expect(toolMesh(code(k, t)).geometry.attributes.position.count).toBeGreaterThan(50); } for (const g of GOOD_IDS) expect(isCode(code(g))).toBe(true);
    expect(41 + THINGS.length).toBeLessThanOrEqual(101); for (const n of [0, 9, 10, 15, 20, 35, 40, 41 + THINGS.length, 100, 105, 110, 115, 11.5, '11', null, NaN]) expect(isCode(n)).toBe(false); for (const a of ['mine1', 'chop4', 'dig2', 'till3']) { expect(ACTS.has(a)).toBe(true); expect(isCode(toolIn(a))).toBe(true); } for (const a of ['dig5', 'dig', 'punch', 'dance', null]) expect(toolIn(a)).toBe(0); expect(ACTS.has('punch')).toBe(true);
  });
  it('both hands stay on the handle and within reach through every blow, and it lands before the blow is over', () => {
    const v = new Vector3(); for (const k of KINDS) { expect(kindOf(code(k, 2))).toBe(k); expect(blowIn(BLOW[k] + 3)).toEqual({ kind: k, tier: 3 }); expect(hitAt(BLOW[k] + 1)).toBeLessThan(swingOf(BLOW[k] + 1)); toolMesh(code(k, 1)).geometry.computeBoundingBox(); const low = toolMesh(code(k, 1)).geometry.boundingBox!.min.y; for (const y of GRIPS[k]) expect(y).toBeGreaterThan(low + 0.05); for (let t = 0; t <= SWING; t += 0.02) { const h = toolPose(k, t); for (const i of [0, 1]) { v.set(0, GRIPS[k][1 - i], 0).applyQuaternion(h.q).add(h.at); expect(v.distanceTo(new Vector3((i * 2 - 1) * 0.18, 0.72, 0)), k + t.toFixed(2) + i).toBeLessThan(0.78); } } }
  });
});

describe('the ground', () => {
  const brush = new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true }); vi.stubGlobal('document', { createElement: () => ({ getContext: () => brush }) });
  const V = buildVillage({ light: true }), T = V.turf, far = { x: 0, z: 0 };
  it('grass comes off, then earth in layers, and you stand that much lower; only open grass can be dug', () => {
    expect(T.plot(0, 5)).toBe(null); expect(T.plot(0, 60)).toBe(null); let n = 0; for (let x = -50; x < 50; x += 2) for (let z = -40; z < 50; z += 2) { const p = T.plot(x, z); if (!p) continue; n++; expect(Math.hypot(p.x, p.z)).toBeGreaterThan(PLAZA); expect(pathDist(p.x, p.z)).toBeGreaterThan(1.25); expect(HOUSES.every((h) => Math.hypot(p.x - h.x, p.z - h.z) > 4)).toBe(true); } expect(n).toBeGreaterThan(600);
    let p = T.plot(-30, 20)!; for (let x = -32; !p; x++) p = T.plot(x, 22)!; V.update(1, 0.02, far); const got: (string | null)[] = []; for (let i = 0; i < TURF.grass + TURF.dirt * TURF.layers; i++) got.push(T.hit(p, 1, far)); expect(got.filter(Boolean)).toEqual(['grass', 'dirt', 'dirt', 'dirt']); expect(got[TURF.grass - 1]).toBe('grass'); expect(T.hit(p, 9, far)).toBe(null);
    expect(T.depth(p.x, p.z)).toBeCloseTo(TURF.deep * (1 + TURF.layers)); expect(T.depth(p.x, p.z)).toBeLessThan(0.75); expect(T.depth(p.x + 3, p.z)).toBe(0); expect(T.pits.visible).toBe(true); expect(T.near(p.x, p.z, 0, 0)).not.toBe(p); const a = T.pits.geometry.attributes.normal; for (let i = 0; i < a.count; i++) expect(a.getY(i)).toBeGreaterThan(-0.2);
    V.update(2 + TURF.back, 0.02, { x: p.x, z: p.z }); expect(p.gone).toBeGreaterThan(0); V.update(3 + TURF.back, 0.02, far); expect(p.gone).toBe(0); expect(T.depth(p.x, p.z)).toBe(0); expect(T.pits.visible).toBe(false); // it waits until you have left
  });
  it('triangles taken out of the ground come back exactly', () => {
    const L = new Lump(1); for (let i = 0; i < 30; i++) L.box(1, 1, 1, '#ffffff', { at: [i * 3, 0, 0] }); const g = L.cells(24), all = () => g.children.flatMap((m: any) => [...m.geometry.attributes.position.array]), was = all(), back = pluck(g, [12, 13, 200]), now = all(); expect(now.filter((v, i) => v !== was[i]).length).toBeGreaterThan(9); expect(now.filter((v, i) => v !== was[i]).every((v) => v === 0)).toBe(true); back(); expect(all()).toEqual(was);
  });
});

describe('the trees', () => {
  it('one comes down after enough blows, is out of reach, and grows back whole', () => {
    const L = new Lump(1), at = (x: number) => { const from = L.count; L.at({ at: [x, ground(x, 30), 30] }, () => L.cyl(0.2, 0.2, 2, 6, '#885533').blob(1, 1, 0.1, '#6fb04a', { at: [0, 2.3, 0] })); return { x, z: 30, s: 1, r: 0.28, sort: 0, cell: 'a', from, to: L.count }; }, list = [at(2), at(8)], walls = new Walls(), w = makeWoods(new Group(), new Group(), new Map([['a', L]]), list, walls), p = w.meshes.get('a')!.geometry.attributes.position, was = p.array.slice(), me = { x: 2, z: 31 }; w.update(1, 0.02);
    const t = w.trees[0]; expect(w.shape(t)).toMatchObject([{ from: list[0].from, count: list[0].to - list[0].from }]); for (let i = 1; i < TREE.hits; i++) expect(w.hit(t, me)).toBe(false); expect(w.hit(t, me)).toBe(true); expect(w.hit(t, me)).toBe(false); expect(t.back).toBeGreaterThan(0);
    for (let i = 0; i < p.count; i++) expect(p.getY(i) === 0 && p.getX(i) === 0).toBe(i < list[0].to); // only that one left the big mesh
    for (let i = 0; i < 200; i++) w.update(1 + i * 0.02, 0.02); expect(w.trees[0].m!.visible).toBe(false); expect(w.trees[0].stump!.visible).toBe(true); w.update(2 + TREE.back, 0.02); for (let i = 0; i < 99; i++) w.update(3 + TREE.back, 0.02); expect(t.back).toBe(0); expect(w.trees[0].stump!.visible).toBe(false); expect(w.trees[0].m).toBe(null); for (let i = 0; i < p.array.length; i++) expect(p.array[i]).toBeCloseTo(was[i], 4); // and is part of the big mesh again
    const t2 = w.trees[1]; w.veil(new Vector3(8, t2.y + 3, 24), new Vector3(8, t2.y + 1.3, 31)); w.update(200, 0.02); expect(t2.crown.opacity).toBeLessThan(1); w.veil(new Vector3(30, 5, 30), new Vector3(30, 1, 34)); for (let i = 0; i < 60; i++) w.update(201, 0.05); expect(t2.m).toBe(null);
  });
});

describe('the sorts of trees', () => {
  it('every sort stands somewhere on the island, and their leaves differ', () => {
    const V = buildVillage({ light: true }); expect(new Set(V.woods.trees.map((t) => t.sort)).size).toBe(TREES.length); for (const s of TREES) { expect(GOODS[s.drop].price).toBeGreaterThan(0); if (s.fruit) expect(GOODS[s.fruit].price).toBeGreaterThan(0); } expect(new Set(TREES.map((s) => s.drop)).size).toBeGreaterThan(6);
  });
});

describe('the farm', () => {
  it('the beds lie inside the fence, clear of each other and of the gate', () => {
    const h = HOUSES.find((v) => v.place === 'farm')!; for (let r = 0; r < ROWS.length; r++) for (let n = 0; n < FARM.cols; n++) { const [x, z] = bedAt(n, r); expect(Math.abs(x) + FARM.size / 2).toBeLessThan(h.w / 2 - 0.1); expect(Math.abs(z) + FARM.size / 2).toBeLessThan(h.d / 2 - 0.3); } expect(Math.min(FARM.dx, FARM.dz)).toBeGreaterThan(FARM.size + 0.1); expect(new Set(ROWS).size).toBe(ROWS.length);
  });
  it('ripe crops come up, the bare earth is hoed, and it grows again in a few steps', () => {
    const F = makeFarm(new Group(), new Group()), b = F.beds[10], me = { x: b.x, z: b.z - 0.75 }; F.update(1, 0.02); void F.changed; expect(F.shape(b).length).toBe(2); let got = null; for (let i = 0; i < FARM.lift; i++) { expect(got).toBe(null); got = F.hit(b, 1, me); } expect(got).toBe(b.crop); expect(b.grown).toBe(0); expect(F.changed).toBe(true); expect(F.changed).toBe(false);
    expect(F.shape(b).length).toBe(1); for (let i = 0; i < FARM.till; i++) expect(F.hit(b, 1, me)).toBe(null); expect(b.grown).toBeGreaterThan(0); expect(b.grown).toBeLessThan(1); expect(F.hit(b, 9, me)).toBe(null); void F.changed;
    let redrawn = 0; for (let t = 1; t < FARM.grow + 2; t += 0.5) { F.update(t, 0.02); if (F.changed) redrawn++; } expect(redrawn).toBeLessThan(8); expect(b.grown).toBe(1); expect(b.left).toBe(FARM.lift);
  });
});
