// What a hand can hold: pickaxes, axes and shovels in four metals, and a piece of anything you have gathered.
import * as THREE from 'three';
import { Lump } from './kit';

/** head and handle of each tier: wood, copper, iron, gold */
export const METAL = [['#d3a064', '#8a5a33'], ['#e08a4f', '#8a5f3b'], ['#dfe6ee', '#7a5236'], ['#ffc933', '#6b472b']] as const;
export const TIERS = METAL.length;
/** the numbers travel to other people: 11..14 pickaxe, 21..24 axe, 31..34 shovel, 41.. things, in this order (new ones at the end) */
export const THINGS = ['wood', 'stone', 'coal', 'copper', 'ore', 'gold', 'grass', 'dirt'] as const;
export type Thing = (typeof THINGS)[number];
export type Kind = 'pick' | 'axe' | 'shovel';
const KIND: Kind[] = ['pick', 'axe', 'shovel'];
export const code = (k: Kind | Thing, tier = 1) => { const i = KIND.indexOf(k as Kind); return i < 0 ? 41 + THINGS.indexOf(k as Thing) : (i + 1) * 10 + tier; };
export const isCode = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && (n > 40 ? n <= 40 + THINGS.length : n > 10 && n % 10 >= 1 && n % 10 <= TIERS);

const grow = (L: Lump, k: number, f: () => void) => L.at({ s: k }, f);
const DRAW: Record<Kind, (L: Lump, c: string, wood: string) => void> = {
  pick: (L, c, wood) => grow(L, 0.9, () => {
    L.cyl(0.026, 0.032, 0.74, 5, wood, { at: [0, -0.16, 0], tint: 0.08 }).box(0.1, 0.11, 0.1, c, { at: [0, 0.53, 0], tint: 0.06 });
    for (const s of [-1, 1]) L.box(0.2, 0.085, 0.07, c, { at: [0, 0.525, s * 0.13], rot: [s * 0.22, Math.PI / 2, 0], tint: 0.08 }).cyl(0, 0.05, 0.24, 4, c, { at: [0, 0.505, s * 0.2], rot: [s * (Math.PI / 2 + 0.42), 0, 0], tint: 0.1 });
  }),
  axe: (L, c, wood) => grow(L, 0.8, () => { L.cyl(0.026, 0.034, 0.76, 5, wood, { at: [0, -0.16, 0], tint: 0.08 }).box(0.09, 0.15, 0.12, c, { at: [0, 0.49, 0], tint: 0.05 }).cyl(0.17, 0.07, 0.17, 4, c, { at: [0, 0.49, 0.05], rot: [Math.PI / 2, Math.PI / 4, 0], s: [0.3, 1, 1], tint: 0.07 }).box(0.03, 0.3, 0.05, new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.35), { at: [0, 0.49, 0.235], tint: 0.04 }); }),
  // a long handle with a grip across its end, and a square blade that comes to a point
  shovel: (L, c, wood) => grow(L, 0.86, () => {
    L.cyl(0.024, 0.028, 0.72, 5, wood, { at: [0, -0.26, 0], tint: 0.08 }).box(0.2, 0.05, 0.05, wood, { at: [0, -0.27, 0], tint: 0.06 }).cyl(0.04, 0.036, 0.1, 5, c, { at: [0, 0.4, 0], tint: 0.05 });
    L.box(0.25, 0.2, 0.035, c, { at: [0, 0.56, 0.005], tint: 0.05 }).cyl(0, 0.177, 0.13, 4, c, { at: [0, 0.66, 0.005], rot: [0, Math.PI / 4, 0], s: [1, 1, 0.14], tint: 0.05 }); for (const s of [-1, 1]) L.box(0.03, 0.2, 0.05, c, { at: [s * 0.125, 0.56, 0.02], rot: [0, s * -0.4, 0], tint: 0.1 });
  }),
};
const COLOR: Record<Thing, string> = { wood: '#a9713f', stone: '#b7b0a6', coal: '#2b2b31', copper: '#e08a4f', ore: '#dfe6ee', gold: '#ffcf3a', grass: '#7cb850', dirt: '#8f6240' };
const thing = (L: Lump, k: Thing) => L.at({ at: [0, 0.16, 0.02] }, () => {
  if (k === 'wood') L.cyl(0.085, 0.09, 0.42, 7, COLOR.wood, { at: [0, 0, -0.21], rot: [Math.PI / 2, 0, 0], tint: 0.12 }).cyl(0.07, 0.07, 0.43, 7, '#e6bf8a', { at: [0, 0, -0.215], rot: [Math.PI / 2, 0, 0], tint: 0.03 });
  else if (k === 'grass') L.box(0.26, 0.11, 0.26, COLOR.grass, { at: [0, 0.1, 0], tint: 0.12 }).box(0.25, 0.15, 0.25, COLOR.dirt, { at: [0, -0.02, 0], tint: 0.12 });
  else if (k === 'dirt') L.blob(0.17, 1, 0.16, COLOR.dirt, { s: [1, 0.85, 1], tint: 0.12 });
  else L.blob(0.16, 0, 0.18, COLOR[k], { rot: [0.3, 0.5, 0], s: [1, 1.15, 1], tint: 0.16 });
});

const made = new Map<number, THREE.BufferGeometry>();
/** the mesh for a code; shapes are shared, never thrown away */
export function toolMesh(n: number) {
  if (!made.has(n)) { const L = new Lump(30 + n); if (n > 40) thing(L, THINGS[n - 41]); else { const [c, w] = METAL[(n % 10) - 1]; DRAW[KIND[Math.floor(n / 10) - 1]](L, c, w); } const g = L.geometry(); g.userData.shared = true; made.set(n, g); }
  const m = new Lump().mesh(); m.geometry = made.get(n)!; return m;
}
