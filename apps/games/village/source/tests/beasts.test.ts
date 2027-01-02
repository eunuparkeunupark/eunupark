import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeBeasts } from '../src/low/beasts';
import { slim } from '../src/low/slim';
import { DEEP, MINE, POND, Walls, canStand, edge, floor, ground, headroom, inMine, onTop, swims } from '../src/low/land';
import { LOOKS } from '../src/low/animals';
import { makeArmor } from '../src/low/armor';
import { Lump } from '../src/low/kit';
import { BEASTS, HIDES, LEVELS, LIFE, SPECIES, giftOf, hideOf, hurtOf, isWear, levelOf, powersOf, wearCode, wearOf } from '../src/low/species';
import { GOODS, cleanBag, needOf, tan, wear } from '../src/play/bag';

const zoo = () => makeBeasts(new THREE.Scene(), new Walls(), floor), far = { x: 0, y: 0, z: 0 };
describe('the animals', () => {
  it('every kind has somewhere to live, a shape that stands on the ground, and a hide that can be sold', () => {
    for (const k of SPECIES) {
      const L = new Lump(1); LOOKS[k].body(L); const g = L.geometry(); g.computeBoundingBox(); const b = g.boundingBox!, leg = LOOKS[k].leg;
      expect([...(g.attributes.position.array as Float32Array)].every(Number.isFinite), k).toBe(true); expect(Math.abs(b.max.y * (LOOKS[k].s ?? 1) - BEASTS[k].tall), k).toBeLessThan(0.16); expect(b.min.y, k).toBeGreaterThan(-0.07);
      if (leg) { const q = new Lump(1); leg.draw(q); const h = q.geometry(); h.computeBoundingBox(); for (const at of leg.at) { expect(Math.abs(at[1] + h.boundingBox!.min.y), k).toBeLessThan(0.04); expect(at[1], k).toBeGreaterThan(b.min.y); } }
      expect(GOODS[hideOf(k)].name).toBe(`${BEASTS[k].name} 가죽`); expect(makeArmor(k).root.children.length).toBeGreaterThan(0);
    }
  });
  it('a whole while of grazing and hopping: on the island, out of the rock, and only swimmers in the pond', () => {
    const z = zoo(); expect(new Set(z.list.map((a) => a.k)).size).toBe(SPECIES.length); const from = z.list.map((a) => [a.x, a.z]), me = { x: 0, y: 0, z: 0, safe: true }; let moved = 0;
    for (const [x, zz] of [[0, 0], [30, 10], [0, -40]]) for (let i = 0; i < 1500; i++) { z.update(i / 30, 1 / 30, { ...me, x, z: zz }); for (const a of z.list) { if (!(edge(a.x, a.z) < 0.95 && !inMine(a.x, a.z) && (BEASTS[a.k].swim || canStand(a.x, a.z)) && Number.isFinite(a.y))) throw new Error(`${a.k} ${a.x} ${a.z}`); } }
    z.list.forEach((a, i) => { if (Math.hypot(a.x - from[i][0], a.z - from[i][1]) > 0.5) moved++; }); expect(moved).toBeGreaterThan(z.list.length * 0.7);
  });
  it('blows wear it down, the last one leaves its hide, which comes to me; another one comes back later', () => {
    const z = zoo(), a = z.list.find((q) => q.k === 'cow')!, me = { x: a.x, y: a.y, z: a.z + 1.2 }; expect(z.reach(a, me.x, me.y, me.z)).toBe(true); expect(z.reach(a, me.x + 9, me.y, me.z)).toBe(false); z.mark(a); z.update(0, 0.001, { ...me, safe: true }); expect(z.shape.length).toBe(5); z.mark(null); z.update(0, 0.001, { ...me, safe: true }); expect(z.shape.length).toBe(0); let n = 0; while (!z.hit(a, hurtOf(1), me)) n++; expect(n).toBe(Math.ceil(70 / 13) - 1); expect(a.gone).toBeGreaterThan(0);
    const got: [string, number][] = []; for (let i = 0; i < 200; i++) z.update(i / 30, 1 / 30, { ...me, x: a.x, z: a.z }, undefined, (g, k) => got.push([g, k])); expect(got).toEqual([['cowhide', 2]]); expect(z.drops.length).toBe(0);
    for (let i = 0; i < 1600; i++) z.update(i / 30, 1 / 30, { ...far, x: 0, z: 20 }); expect(a.gone).toBe(0); expect(a.hp).toBe(70);
  });
  it('the small ones run; crocodile and bear come and bite', () => {
    for (const k of ['croc', 'bear'] as const) { const z = zoo(), a = z.list.find((q) => q.k === k)!; let hurt = 0; const me = { x: a.x, y: a.y, z: a.z + 2 }; for (let i = 0; i < 200; i++) { me.y = a.y; z.update(i / 30, 1 / 30, me, (p) => { hurt += p; }); } expect(hurt, k).toBeGreaterThan(0); }
    const z = zoo(), a = z.list.find((q) => q.k === 'rabbit')!, me = { x: a.x + 0.5, y: a.y, z: a.z }; z.hit(a, 1, me); for (let i = 0; i < 45; i++) z.update(i / 30, 1 / 30, me); expect(Math.hypot(a.x - me.x, a.z - me.z)).toBeGreaterThan(2);
  });
});
describe('leather armour', () => {
  it('three hides make it, more and more of them make it better, five times over; it goes on, off, and is kept', () => {
    const b = cleanBag({ v: 2 }); b.goods.froghide = 2; expect(tan(b, 'frog')).toBe(false); let used = 0;
    for (let lv = 1; lv <= LEVELS; lv++) { b.goods.froghide = HIDES[lv - 1] - 1; expect(tan(b, 'frog')).toBe(false); b.goods.froghide = HIDES[lv - 1] + 1; expect(tan(b, 'frog')).toBe(true); expect([b.armor, b.worn, b.goods.froghide]).toEqual([{ frog: lv }, 'frog', 1]); expect(HIDES[lv - 1]).toBeGreaterThan(used); used = HIDES[lv - 1]; }
    b.goods.froghide = 999; expect(needOf(b, 'frog').n).toBe(0); expect(tan(b, 'frog')).toBe(false); wear(b, 'cow'); expect(b.worn).toBe('frog'); expect(cleanBag(JSON.parse(JSON.stringify(b)))).toEqual(b); wear(b, 'frog'); expect(b.worn).toBe(null);
    expect(cleanBag({ v: 2, armor: ['frog', 'dragon', 7], worn: 'frog' })).toMatchObject({ armor: { frog: 1 }, worn: 'frog' }); // a save from before there were steps
    expect(cleanBag({ v: 2, armor: { cow: 99, pig: -1, dragon: 3, fox: 'x' }, worn: 'pig' })).toMatchObject({ armor: { cow: LEVELS }, worn: null }); expect(cleanBag({ v: 2, armor: 'frog', worn: 'toString' })).toMatchObject({ armor: {}, worn: null });
  });
  it('travels as a number with its step, and only as one of ours', () => {
    for (const k of SPECIES) for (let lv = 1; lv <= LEVELS; lv++) { const n = wearCode(k, lv); expect(isWear(n)).toBe(true); expect([wearOf(n), levelOf(n)]).toEqual([k, lv]); } expect([wearOf(0), wearCode(null), isWear(0)]).toEqual([null, 0, true]);
    for (const bad of [-1, 1.5, SPECIES.length + 1, 100, 200 + SPECIES.length + 1, LEVELS * 100 + 1, '3', null, NaN]) expect(isWear(bad)).toBe(false); expect(hurtOf(0.5)).toBe(5);
  });
  it('a little at first, a great deal at the end: every step is better than the one before, and keeps off more', () => {
    const none = powersOf(null), better = { cow: 'life', pig: 'heal', rabbit: 'again', duck: 'swim', pigeon: 'fly', frog: 'jump', croc: 'back', fox: 'walk', sheep: 'defence', bear: 'defence', wolf: 'aura', turtle: 'defence' } as const; expect(none).toMatchObject({ defence: 0, life: LIFE.max, heal: 1, again: 0, fly: 0, back: 0 });
    for (const k of SPECIES) { let was = none; for (let lv = 1; lv <= LEVELS; lv++) { const p = powersOf(k, lv); expect(p.defence, k).toBeGreaterThan(was.defence); expect(p.defence).toBeLessThan(100); if (k === 'chicken') expect(p.fall).toBeLessThan(was.fall); else expect(p[better[k]], k).toBeGreaterThan(was[better[k]]); expect(giftOf(k, lv)).toMatch(/[가-힣]/); was = p; } }
    expect(powersOf('pigeon', 5).rest).toBeLessThan(powersOf('pigeon', 1).rest); expect(powersOf('bear', 5).defence).toBeGreaterThan(powersOf('sheep', 5).defence); expect(powersOf('rabbit', 5).jump).toBe(none.jump);
  });
  it('the body is taken in at the hips, the chest hardly', () => { const g = new THREE.BoxGeometry(2, 1, 2); g.translate(0, 0.5, 0); const s = slim(g), p = s.attributes.position; expect(slim(g)).toBe(s); for (let i = 0; i < p.count; i++) expect(Math.abs(p.getX(i))).toBeCloseTo(p.getY(i) > 0.9 ? 0.9 : 0.66); });
  it('the pond is for swimming', () => { expect(swims(POND.x, POND.y - DEEP, POND.z)).toBe(true); expect(swims(POND.x, POND.y + 1, POND.z)).toBe(false); expect(swims(0, -9, 0)).toBe(false); });
  it('over a house or the mountain I may pass, below its top I may not', () => {
    const w = new Walls(); w.add({ x: 5, z: 5, r: 1, h: 3 }); const top = ground(5, 5) + 3; expect(w.push(5.2, 5, top + 0.1)).toEqual([5.2, 5]); expect(w.push(5.2, 5, top - 1)[0]).not.toBeCloseTo(5.2); expect(w.under(5.2, top, 5)?.top).toBeCloseTo(top); expect(w.under(5.2, top + 2, 5)).toBe(null);
    const h = onTop(MINE.x + 6, MINE.z - 6); expect(h).toBeGreaterThan(3); expect(w.push(MINE.x + 6, MINE.z - 6, ground(MINE.x, MINE.z) + h + 1)).toEqual([MINE.x + 6, MINE.z - 6]); expect(onTop(0, 0)).toBe(0); const g = ground(MINE.x, MINE.z); expect(headroom(MINE.x, g, MINE.z)).toBeCloseTo(g + MINE.roof - 1.9); expect(headroom(MINE.x, g + 30, MINE.z)).toBe(Infinity); expect(headroom(0, 50, 0)).toBe(Infinity); expect(canStand(POND.x, POND.z)).toBe(false);
  });
});
