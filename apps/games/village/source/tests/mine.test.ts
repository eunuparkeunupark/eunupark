import { describe, expect, it } from 'vitest';
import { HOUSES, MINE, Walls, canStand, floor, ground, inMine } from '../src/low/land';
import { ORES, VEINS } from '../src/low/mine';
import { doorOf } from '../src/low/places';
import { Group, Vector3 } from 'three';
import { Lump } from '../src/low/kit';
import { TREE, makeWoods } from '../src/low/woods';
import { AXES, GOODS, PICKS, START, buy, cleanBag, put, sell, short } from '../src/play/bag';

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
  it('the counter of the shop is on open ground near the square', () => { const d = doorOf('shop', HOUSES, 0, 1.6); expect(canStand(d.x, d.z)).toBe(true); expect(Math.hypot(d.x, d.z)).toBeLessThan(16); });
});

describe('what I own', () => {
  it('the coins you start with buy both wooden tools, and only what is better and affordable', () => {
    const b = cleanBag(null); expect(b.coins).toBe(START); expect(START).toBe(PICKS[0].price + AXES[0].price); expect(buy(b, 'pick', 2)).toBe(false); expect(buy(b, 'pick', 1)).toBe(true); expect(buy(b, 'axe', 1)).toBe(true); expect(b).toMatchObject({ coins: 0, pick: 1, axe: 1 }); for (const [k, n] of [['pick', 1], ['axe', 1], ['pick', 9], ['axe', 2]] as const) expect(buy(b, k, n)).toBe(false);
  });
  it('never fills up, sells, and pays for the next pickaxe', () => {
    const b = cleanBag({ coins: 0, pick: 1 }); for (let i = 0; i < 300; i++) put(b, 'wood', 3); put(b, 'gold', 9); expect(b.goods.wood).toBe(900); expect(sell(b, 'wood')).toBe(900 * GOODS.wood.price); expect(b.goods).toMatchObject({ wood: 0, gold: 9 }); expect(sell(b, 'all')).toBe(9 * GOODS.gold.price); expect(buy(b, 'pick', 2)).toBe(true); expect(b.pick).toBe(2);
  });
  it('big numbers are cut short', () => { for (const [n, s] of [[0, '0'], [100, '100'], [999, '999'], [1000, '1K'], [1300, '1.3K'], [1999, '1.9K'], [10000, '10K'], [12345, '12.3K'], [123456, '123K'], [2500000, '2.5M'], [4e9, '4B']] as const) expect(short(n)).toBe(s); });
  it('older and broken saves are read, a bag bought before is paid back, and you are never stuck', () => {
    expect(cleanBag({ coins: -5, pick: 99, axe: 'x', ores: { gold: 1e15, stone: NaN, coal: 7 } })).toMatchObject({ coins: 0, pick: 3, axe: 0, goods: { gold: 1e12, stone: 0, coal: 7, wood: 0 } }); expect(cleanBag({ coins: 5, pick: 1, bag: 1 })).toMatchObject({ coins: 125, pick: 1 }); expect(cleanBag({ coins: 3 }).coins).toBe(PICKS[0].price); expect(cleanBag('hi').coins).toBe(START);
    const b = cleanBag(null); buy(b, 'axe', 1); put(b, 'wood', 5); expect(cleanBag(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
});

describe('the trees', () => {
  it('one comes down after enough blows, is out of reach, and grows back whole', () => {
    const L = new Lump(1), at = (x: number) => { const from = L.count; L.at({ at: [x, ground(x, 30), 30] }, () => L.cyl(0.2, 0.2, 2, 6, '#885533').blob(1, 1, 0.1, '#6fb04a', { at: [0, 2.3, 0] })); return { x, z: 30, s: 1, r: 0.28, leaf: '#6fb04a', cell: 'a', from, to: L.count }; }, list = [at(2), at(8)], walls = new Walls(), w = makeWoods(new Group(), new Group(), new Map([['a', L]]), list, walls), p = w.meshes.get('a')!.geometry.attributes.position, was = p.array.slice(), me = { x: 2, z: 31 }; w.update(1, 0.02);
    expect(w.near(2, 31, 0)).toBe(null); const t = w.near(2, 31, Math.PI)!; expect(t.x).toBe(2); for (let i = 1; i < TREE.hits; i++) expect(w.hit(t, me)).toBe(false); expect(w.hit(t, me)).toBe(true); expect(w.hit(t, me)).toBe(false); expect(w.near(2, 31, Math.PI)).toBe(null);
    for (let i = 0; i < p.count; i++) expect(p.getY(i) === 0 && p.getX(i) === 0).toBe(i < list[0].to); // only that one left the big mesh
    for (let i = 0; i < 200; i++) w.update(1 + i * 0.02, 0.02); expect(w.trees[0].m!.visible).toBe(false); expect(w.trees[0].stump!.visible).toBe(true); w.update(2 + TREE.back, 0.02); for (let i = 0; i < 99; i++) w.update(3 + TREE.back, 0.02); expect(w.near(2, 31, Math.PI)).toBe(t); expect(w.trees[0].stump!.visible).toBe(false); expect(w.trees[0].m).toBe(null); for (let i = 0; i < p.array.length; i++) expect(p.array[i]).toBeCloseTo(was[i], 4); // and is part of the big mesh again
    const t2 = w.trees[1]; w.veil(new Vector3(8, t2.y + 3, 24), new Vector3(8, t2.y + 1.3, 31)); w.update(200, 0.02); expect(t2.crown.opacity).toBeLessThan(1); w.veil(new Vector3(30, 5, 30), new Vector3(30, 1, 34)); for (let i = 0; i < 60; i++) w.update(201, 0.05); expect(t2.m).toBe(null);
  });
});
