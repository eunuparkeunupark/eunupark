// What a hand can hold: pickaxes, axes, shovels and hoes in four metals, and a piece of anything you have gathered.
import * as THREE from 'three';
import { Lump } from './kit';
import { axe, hoe, pickaxe, shovel, sword } from './smithy';
import { BEASTS, SPECIES, hideOf, type Hide, type Species } from './species';

/** head and handle of each tier: wood, copper, iron, gold */
export const METAL = [['#c6a06b', '#85562f'], ['#d97a42', '#8a5f3b'], ['#a9b7c6', '#74492f'], ['#ffc42e', '#5c3a24']] as const;
export const TIERS = METAL.length;
/** the numbers travel to other people: 11..14 pickaxe, 21..24 axe, 31..34 shovel, 101..104 hoe, 111..114 sword, 41.. things, in this order (new ones at the end, 100 at most) */
export const THINGS = ['wood', 'stone', 'coal', 'copper', 'ore', 'gold', 'grass', 'dirt', 'silver', 'leaf', 'deep', 'lime', 'needle', 'petal', 'amber', 'maple', 'apple', 'cherry', 'orange', 'carrot', 'cabbage', 'wheat', 'pumpkin', 'strawberry', 'corn',
  'cowhide', 'pighide', 'sheephide', 'rabbithide', 'chickenhide', 'duckhide', 'pigeonhide', 'froghide', 'crochide', 'foxhide', 'bearhide', 'wolfhide', 'turtlehide'] as const;
export type Thing = (typeof THINGS)[number];
export type Kind = 'pick' | 'axe' | 'shovel' | 'hoe' | 'sword';
const KIND: Kind[] = ['pick', 'axe', 'shovel', 'hoe', 'sword'], BASE = [10, 20, 30, 100, 110];
export const code = (k: Kind | Thing, tier = 1) => { const i = KIND.indexOf(k as Kind); return i < 0 ? 41 + THINGS.indexOf(k as Thing) : BASE[i] + tier; };
/** which tool a number is, or null for a thing (or nothing) */
export const kindOf = (n: number): Kind | null => KIND[BASE.findIndex((b) => n > b && n <= b + TIERS)] ?? null;
export const isCode = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && (!!kindOf(n) || (n > 40 && n <= 40 + THINGS.length));
/** where the hands go on the handle, from the middle of the upper one: [lower hand, upper hand]. The business end is up (+y), the edge looks to +z */
export const GRIPS: Record<Kind, [number, number]> = { pick: [-0.23, 0], axe: [-0.23, 0], shovel: [-0.3, 0], hoe: [-0.27, 0], sword: [-0.1, 0] };

export const COLOR: Record<Thing, string> = { wood: '#a9713f', stone: '#b7b0a6', coal: '#2b2b31', copper: '#e08a4f', ore: '#8f9bab', gold: '#ffcf3a', grass: '#7cb850', dirt: '#8f6240', silver: '#dce7f8', leaf: '#6fb04a', deep: '#3f7f3c', lime: '#a3cf52', needle: '#468f52', petal: '#f2a7bd', amber: '#f0a33c', maple: '#d2492c', apple: '#d8392f', cherry: '#c2213f', orange: '#f58a1f', carrot: '#f0802f', cabbage: '#9fd67a', wheat: '#e5bd55', pumpkin: '#ef8a2c', strawberry: '#e0303a', corn: '#f6cf45', ...(Object.fromEntries(SPECIES.map((k) => [hideOf(k), BEASTS[k].hide[0]])) as Record<Hide, string>) };
/** whose hide this is, or null */
export const hideFrom = (t: Thing): Species | null => (t.endsWith('hide') ? (t.slice(0, -4) as Species) : null);
const GREEN = '#4f9a3f', stem = (L: Lump, x: number, y: number, h: number, rz = 0, c = '#6b472b') => L.cyl(0.012, 0.016, h, 4, c, { at: [x, y, 0], rot: [0, 0, rz] });
/** three or so leaves, flat and pointed, fanned out */
const sprig = (L: Lump, c: string, wide: number, long: number, n = 5) => { for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.2; L.ico(1, 0, c, { at: [Math.sin(a) * long * 0.62, Math.cos(a) * long * 0.62, (i % 2) * 0.03], rot: [0, 0.3 * (i % 3) - 0.3, -a], s: [wide, long * 0.5, 0.018], tint: 0.14 }); } stem(L, 0, -long * 0.42, long * 0.6); };
/** a hide spread flat: neck up, four legs out, blotches of its other colour and the pale inside behind */
const pelt = (L: Lump, k: Species) => {
  const [a, b] = BEASTS[k].hide, half: [number, number][] = [[0.045, 0.2], [0.06, 0.13], [0.17, 0.17], [0.19, 0.1], [0.115, 0.05], [0.105, -0.06], [0.185, -0.12], [0.17, -0.19], [0.07, -0.145], [0.02, -0.21]], pts = [...half, ...[...half].reverse().map(([x, y]) => [-x, y] as [number, number])], v = (p: [number, number], z: number) => new THREE.Vector3(p[0], p[1], z - Math.abs(p[0]) * 0.28), top = new THREE.Color(a), low = new THREE.Color('#d9bd96'), rim = new THREE.Color(a).multiplyScalar(0.72), mid: [number, number] = [0, 0];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], c = top.clone().multiplyScalar(0.94 + (i % 3) * 0.06); L.face(v(mid, 0.03), v(q, 0.015), v(p, 0.015), c).face(v(mid, 0), v(p, -0.015), v(q, -0.015), low).face(v(p, 0.015), v(q, 0.015), v(q, -0.015), rim).face(v(p, 0.015), v(q, -0.015), v(p, -0.015), rim); });
  for (const [x, y, s] of [[0.045, 0.07, 1], [-0.06, -0.03, 1.25], [0.05, -0.1, 0.8]]) L.ico(0.034 * s, 0, b, { at: [x, y, 0.02], s: [1, 1.15, 0.3], tint: 0.04 });
};
/** how each thing looks in a hand; the same shapes lie about in the shop and grow on the farm */
export const thing = (L: Lump, k: Thing) => {
  const c = COLOR[k];
  const from = hideFrom(k); if (from) { pelt(L, from); return L; }
  if (k === 'wood') L.cyl(0.085, 0.09, 0.42, 7, c, { at: [0, 0, -0.21], rot: [Math.PI / 2, 0, 0], tint: 0.12 }).cyl(0.07, 0.07, 0.43, 7, '#e6bf8a', { at: [0, 0, -0.215], rot: [Math.PI / 2, 0, 0], tint: 0.03 });
  else if (k === 'grass') L.box(0.26, 0.11, 0.26, c, { at: [0, 0.1, 0], tint: 0.12 }).box(0.25, 0.15, 0.25, COLOR.dirt, { at: [0, -0.02, 0], tint: 0.12 });
  else if (k === 'dirt') L.blob(0.17, 1, 0.16, c, { s: [1, 0.85, 1], tint: 0.12 });
  else if (k === 'leaf' || k === 'deep' || k === 'lime') sprig(L, c, 0.07, 0.24);
  else if (k === 'amber') sprig(L, c, 0.1, 0.2, 4);
  else if (k === 'needle') { for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4; L.cyl(0.002, 0.014, 0.26, 3, c, { at: [0, 0.02, 0], rot: [(i % 3 - 1) * 0.25, 0, -a], tint: 0.16 }); } stem(L, 0, -0.1, 0.14); }
  else if (k === 'petal') { for (const [x, y, s] of [[-0.07, 0.04, 1], [0.08, 0.1, 0.85], [0.04, -0.06, 0.7]]) { for (let i = 0; i < 5; i++) { const a = i * 1.2566; L.ico(0.052 * s, 0, c, { at: [x + Math.sin(a) * 0.06 * s, y + Math.cos(a) * 0.06 * s, 0], rot: [0, 0, -a], s: [0.8, 1.15, 0.35], tint: 0.08 }); } L.ico(0.022 * s, 0, '#f6d35a', { at: [x, y, 0.02] }); } }
  else if (k === 'maple') { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.72, l = [0.15, 0.2, 0.24, 0.2, 0.15][i]; L.cyl(0, 0.055, l, 4, c, { rot: [0, 0, -a], s: [1, 1, 0.3], tint: 0.16 }); } stem(L, 0, -0.14, 0.16); }
  else if (k === 'apple') { L.blob(0.15, 1, 0.05, c, { s: [1, 0.92, 1], tint: 0.1 }); stem(L, 0, 0.1, 0.1, 0.2); L.ico(0.05, 0, GREEN, { at: [0.06, 0.17, 0], s: [1.3, 0.35, 0.7] }); }
  else if (k === 'cherry') { for (const s of [-1, 1]) { L.ico(0.082, 1, c, { at: [s * 0.08, -0.03, 0], tint: 0.1 }); stem(L, s * 0.08, 0.03, 0.2, s * 0.36, '#4f8637'); } L.ico(0.06, 0, GREEN, { at: [0.05, 0.22, 0], s: [1.3, 0.35, 0.7] }); }
  else if (k === 'orange') { L.ico(0.15, 1, c, { s: [1, 0.9, 1], tint: 0.08 }).ico(0.03, 0, GREEN, { at: [0, 0.135, 0] }).ico(0.055, 0, GREEN, { at: [0.07, 0.15, 0], s: [1.3, 0.35, 0.7] }); }
  else if (k === 'carrot') { L.cyl(0.075, 0.008, 0.34, 6, c, { at: [0, -0.2, 0], tint: 0.1 }); for (let i = 0; i < 4; i++) L.cyl(0, 0.032, 0.24, 3, GREEN, { at: [0, 0.13, 0], rot: [Math.sin(i * 1.57) * 0.4, 0, Math.cos(i * 1.57) * 0.4], tint: 0.14 }); }
  else if (k === 'cabbage') L.blob(0.15, 1, 0.1, c, { tint: 0.1 }).ico(0.15, 0, '#6fb84f', { at: [-0.07, -0.05, 0.02], s: [0.9, 0.75, 0.9], tint: 0.12 }).ico(0.14, 0, '#6fb84f', { at: [0.08, -0.06, -0.02], s: [0.9, 0.75, 0.9], tint: 0.12 }).ico(0.09, 0, '#cdeaa8', { at: [0, 0.1, 0.04] });
  else if (k === 'wheat') { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.2; L.at({ rot: [(i % 2) * 0.2 - 0.1, 0, -a] }, () => L.cyl(0.01, 0.012, 0.36, 3, '#d8ae45', { at: [0, -0.2, 0], tint: 0.1 }).ico(0.045, 0, '#f0cb62', { at: [0, 0.22, 0], s: [0.8, 2.1, 0.8], tint: 0.1 })); } L.cyl(0.05, 0.05, 0.04, 6, '#b5803a', { at: [0, -0.06, 0] }); }
  else if (k === 'pumpkin') { for (let i = 0; i < 6; i++) { const a = i * 1.047; L.ico(0.095, 1, c, { at: [Math.sin(a) * 0.085, 0, Math.cos(a) * 0.085], s: [1, 1.3, 1], tint: 0.07 }); } L.cyl(0.02, 0.032, 0.1, 5, '#4f8f3c', { at: [0, 0.1, 0], rot: [0, 0, 0.2] }); }
  else if (k === 'strawberry') { L.cyl(0.095, 0.012, 0.19, 7, c, { at: [0, -0.12, 0], tint: 0.1 }).cyl(0.05, 0.095, 0.045, 7, c, { at: [0, 0.07, 0], tint: 0.06 }); for (let i = 0; i < 8; i++) L.ico(0.011, 0, '#ffe39a', { at: [Math.sin(i * 2.4) * (0.05 + (i % 4) * 0.012), -0.04 + (i % 4) * 0.03, Math.cos(i * 2.4) * (0.05 + (i % 4) * 0.012)] }); for (let i = 0; i < 5; i++) L.cyl(0, 0.028, 0.1, 3, GREEN, { at: [0, 0.115, 0], rot: [Math.sin(i * 1.257) * 1.5, 0, Math.cos(i * 1.257) * 1.5] }); }
  else if (k === 'corn') { L.cyl(0.02, 0.075, 0.34, 7, c, { at: [0, -0.12, 0], tint: 0.14 }); for (const s of [-1, 1]) L.ico(0.09, 0, '#7dbb4e', { at: [s * 0.06, -0.06, 0], rot: [0, 0, -s * 0.28], s: [0.5, 1.9, 0.9], tint: 0.1 }); }
  else L.blob(0.16, 0, 0.18, c, { rot: [0.3, 0.5, 0], s: [1, 1.15, 1], tint: 0.16 });
  return L;
};

const DRAW: Record<Kind, (L: Lump, c: string, wood: string) => void> = { pick: pickaxe, axe, shovel, hoe, sword };
const made = new Map<number, THREE.BufferGeometry>();
/** the mesh for a code; shapes are shared, never thrown away */
export function toolMesh(n: number) {
  if (!made.has(n)) { const L = new Lump(30 + n); const k = kindOf(n); if (!k) thing(L, THINGS[n - 41]); else { const [c, w] = METAL[(n % 10) - 1]; DRAW[k](L, c, w); } const g = L.geometry(); g.userData.shared = true; made.set(n, g); }
  const m = new Lump().mesh(); m.geometry = made.get(n)!; return m;
}
