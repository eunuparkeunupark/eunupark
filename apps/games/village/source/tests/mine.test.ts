import { describe, expect, it } from 'vitest';
import { HOUSES, MINE, Walls, canStand, floor, ground, inMine } from '../src/low/land';
import { ORES, VEINS } from '../src/low/mine';
import { doorOf } from '../src/low/places';
import { PICKS, START, buy, cleanBag, put, room, sell, used } from '../src/play/bag';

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

describe('the bag', () => {
  it('starts with enough for the baby pickaxe, and buys only what is better and affordable', () => {
    const b = cleanBag(null); expect(b.coins).toBe(START); expect(buy(b, 'pick', 2)).toBe(false); expect(buy(b, 'pick', 1)).toBe(true); expect(b).toMatchObject({ coins: START - PICKS[0].price, pick: 1 }); expect(buy(b, 'pick', 1)).toBe(false); expect(buy(b, 'pick', 9)).toBe(false);
  });
  it('holds what fits, sells it, and pays for the next pickaxe', () => {
    const b = cleanBag({ coins: 0, pick: 1 }); expect(put(b, 'gold', 99)).toBe(15); expect(room(b)).toBe(0); expect(put(b, 'coal', 1)).toBe(0); expect(sell(b, 'all')).toBe(450); expect(used(b)).toBe(0); expect(buy(b, 'pick', 2)).toBe(true); expect(buy(b, 'bag', 1)).toBe(true); expect(b).toMatchObject({ coins: 80, pick: 2, bag: 1 });
  });
  it('broken saves are cleaned and never leave you stuck', () => {
    expect(cleanBag({ coins: -5, pick: 99, bag: 'x', ores: { gold: 1e9, stone: NaN } })).toMatchObject({ coins: 0, pick: 3, bag: 0, ores: { gold: 999, stone: 0 } }); expect(cleanBag({ coins: 3 }).coins).toBe(PICKS[0].price); expect(cleanBag('hi').coins).toBe(START);
  });
});
