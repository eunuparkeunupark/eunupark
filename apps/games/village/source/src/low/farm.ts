// The farm: beds you work with the hoe. What is ripe comes up with a few strokes; then the bare earth is hoed, sown and grows again while you look on.
// Only for you, like the veins. Every sort of crop is one instanced mesh, and the beds are another.
import * as THREE from 'three';
import { FLAT, Lump, clamp, rng } from './kit';
import { HOUSES, faceSquare, ground } from './land';
import { makeChips } from './chips';
import { COLOR, thing, type Thing } from './tools';

/** strokes of the wooden hoe to lift what is ripe and to work the bare earth, how many you get, seconds until the next is ripe */
export const FARM = { lift: 4, till: 3, n: 2, grow: 45, cols: 8, size: 1.2, dx: 1.42, dz: 1.62 };
/** one row each, from the far fence to the gate */
export const ROWS: Thing[] = ['corn', 'wheat', 'pumpkin', 'cabbage', 'carrot', 'strawberry'];
const STEPS = 5, BARE = new THREE.Color('#9a6e49'), WET = new THREE.Color('#7a5336');
export interface Bed { x: number; z: number; y: number; row: number; n: number; /** what grows here */ crop: Thing; /** 0 bare earth, then up to 1 = ripe */ grown: number; left: number; sown: number; shown: number }

/** how each grows, round its own bed */
const DRAW: Record<string, (L: Lump, r: () => number) => void> = {
  carrot: (L, r) => { for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [0, 0.05], [-0.3, 0.33], [0.3, 0.33]]) L.at({ at: [x, 0, z], rot: [0, r() * 6, 0] }, () => { L.cyl(0.07, 0.06, 0.1, 6, COLOR.carrot, { at: [0, -0.03, 0] }); for (let q = 0; q < 5; q++) L.cyl(0, 0.045, 0.34, 3, '#4f9a3f', { at: [0, 0.05, 0], rot: [Math.sin(q * 1.257) * 0.5, 0, Math.cos(q * 1.257) * 0.5], tint: 0.16 }); }); },
  cabbage: (L, r) => { for (const [x, z] of [[-0.28, -0.27], [0.28, -0.27], [-0.28, 0.3], [0.28, 0.3]]) L.at({ at: [x, 0.1, z], rot: [0, r() * 6, 0] }, () => { for (let q = 0; q < 5; q++) L.ico(0.17, 0, '#6fb84f', { at: [Math.sin(q * 1.257) * 0.13, -0.02, Math.cos(q * 1.257) * 0.13], rot: [Math.cos(q * 1.257) * 0.6, 0, -Math.sin(q * 1.257) * 0.6], s: [1, 0.35, 1], tint: 0.14 }); L.ico(0.16, 1, COLOR.cabbage, { at: [0, 0.07, 0], tint: 0.1 }).ico(0.08, 0, '#cdeaa8', { at: [0, 0.18, 0] }); }); },
  wheat: (L, r) => { for (let i = 0; i < 11; i++) { const x = ((i % 4) - 1.5) * 0.25 + r() * 0.08, z = (Math.floor(i / 4) - 1) * 0.32 + r() * 0.1, h = 0.55 + r() * 0.16; L.at({ at: [x, 0, z], rot: [(r() - 0.5) * 0.24, 0, (r() - 0.5) * 0.24] }, () => L.cyl(0.014, 0.022, h, 3, '#d8ae45', { tint: 0.1 }).ico(0.058, 0, '#f0cb62', { at: [0, h + 0.06, 0], s: [0.8, 2.1, 0.8], tint: 0.1 })); } },
  pumpkin: (L, r) => { L.at({ at: [0.02, 0.23, 0.02], rot: [0, r(), 0], s: 1.9 }, () => thing(L, 'pumpkin')); for (const [x, z, a] of [[-0.42, 0.25, 0.4], [0.4, -0.3, 2], [-0.3, -0.38, 1], [0.36, 0.36, 3]]) L.ico(0.16, 0, '#4f8f3c', { at: [x, 0.07, z], rot: [0.2, a, 0.15], s: [1.2, 0.3, 1], tint: 0.14 }); L.cyl(0.02, 0.02, 0.8, 4, '#4f8f3c', { at: [-0.4, 0.03, 0.25], rot: [0, 0.6, -Math.PI / 2] }); },
  strawberry: (L, r) => { for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [0, 0.05], [-0.3, 0.33], [0.3, 0.33]]) L.at({ at: [x, 0, z], rot: [0, r() * 6, 0] }, () => { for (let q = 0; q < 5; q++) L.ico(0.1, 0, '#4f9a3f', { at: [Math.sin(q * 1.257) * 0.1, 0.13, Math.cos(q * 1.257) * 0.1], rot: [Math.cos(q * 1.257) * 0.5, 0, -Math.sin(q * 1.257) * 0.5], s: [1, 0.3, 1], tint: 0.16 }); for (let q = 0; q < 3; q++) L.cyl(0.05, 0.008, 0.1, 6, COLOR.strawberry, { at: [Math.sin(q * 2.1 + 0.4) * 0.17, 0.02, Math.cos(q * 2.1 + 0.4) * 0.17], tint: 0.1 }); }); },
  corn: (L, r) => { for (const [x, z] of [[-0.28, -0.24], [0.26, -0.05], [-0.1, 0.32]]) { const h = 1.25 + r() * 0.2; L.at({ at: [x, 0, z], rot: [(r() - 0.5) * 0.1, r() * 6, (r() - 0.5) * 0.1] }, () => { L.cyl(0.025, 0.04, h, 5, '#6fae48', { tint: 0.1 }); for (let q = 0; q < 6; q++) L.at({ at: [0, 0.2 + q * 0.16, 0], rot: [0, q * 2.1, 0] }, () => L.ico(1, 0, '#62a341', { at: [0.17, 0.1, 0], rot: [0, 0, 0.55], s: [0.21, 0.018, 0.045], tint: 0.16 })); L.cyl(0.02, 0.055, 0.25, 6, COLOR.corn, { at: [0.06, h * 0.52, 0.04], rot: [0.25, 0, -0.35], tint: 0.14 }).ico(0.05, 0, '#d8ae45', { at: [0, h + 0.05, 0], s: [0.8, 2, 0.8] }); }); } },
};

export function makeFarm(scene: THREE.Object3D, still: THREE.Object3D) {
  const h = HOUSES.find((v) => v.place === 'farm')!, ry = faceSquare(h.x, h.z), cs = Math.cos(ry), sn = Math.sin(ry), chips = makeChips(scene), r = rng(83), o = new THREE.Object3D(), c = new THREE.Color(); let clock = 0, changed = false;
  const beds: Bed[] = []; for (const [row, crop] of ROWS.entries()) for (let n = 0; n < FARM.cols; n++) { const a = bedAt(n, row), x = h.x + a[0] * cs + a[1] * sn, z = h.z - a[0] * sn + a[1] * cs; beds.push({ x, z, y: ground(x, z), row, n, crop, grown: 1, left: FARM.lift, sown: 0, shown: 1 }); }
  const put = (m: THREE.InstancedMesh) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; still.add(m); return m; };
  const soil = new Lump(84); soil.box(FARM.size, 0.22, FARM.size, '#ffffff', { at: [0, 0.02, 0], tint: 0.05 }); for (let i = 0; i < 4; i++) soil.prism(FARM.size * 0.24, 0.07, FARM.size * 0.98, '#ffffff', { at: [(i - 1.5) * FARM.size * 0.25, 0.128, 0], tint: 0.08 });
  const earth = put(new THREE.InstancedMesh(soil.geometry(), FLAT, beds.length)), plants = ROWS.map((k) => { const L = new Lump(85); DRAW[k](L, r); return put(new THREE.InstancedMesh(L.geometry(), FLAT, FARM.cols)); });
  const draw = (b: Bed) => {
    const i = b.row * FARM.cols + b.n; o.position.set(b.x, b.y, b.z); o.rotation.set(0, ry, 0); o.scale.setScalar(1); o.updateMatrix(); earth.setMatrixAt(i, o.matrix); earth.setColorAt(i, c.copy(b.grown ? WET : BARE).multiplyScalar(0.95 + ((i * 7) % 5) * 0.025));
    const k = b.grown ? 0.16 + b.grown * 0.84 : 0.0001; o.position.y = b.y + 0.15; o.rotation.y = ry + (((i * 13) % 7) - 3) * 0.07; o.scale.set(k ** 0.7, k, k ** 0.7); o.updateMatrix(); plants[b.row].setMatrixAt(b.n, o.matrix); plants[b.row].instanceMatrix.needsUpdate = earth.instanceMatrix.needsUpdate = true; if (earth.instanceColor) earth.instanceColor.needsUpdate = true; changed = true;
  };
  beds.forEach(draw);
  return {
    beds, gate: { x: h.x + (h.d / 2) * sn, z: h.z + (h.d / 2) * cs },
    get changed() { const v = changed; changed = false; return v; },
    /** the bed in front of me that there is something to do in: ripe or bare */
    near(x: number, z: number, face: number) { const ax = x + Math.sin(face) * 0.75, az = z + Math.cos(face) * 0.75; let best: Bed | null = null, bd = 0.95; for (const b of beds) { if (b.grown > 0 && b.grown < 1) continue; const d = Math.hypot(b.x - ax, b.z - az); if (d < bd) { bd = d; best = b; } } return best; },
    /** one stroke; the crop, if that lifted it */
    hit(b: Bed, power: number, from: { x: number; z: number }): Thing | null {
      if (b.grown > 0 && b.grown < 1) return null; const d = Math.hypot(from.x - b.x, from.z - b.z) || 1, ripe = b.grown === 1; b.left -= power; const done = b.left <= 0;
      chips.burst(b.x, b.y + 0.25, b.z, (from.x - b.x) / d, (from.z - b.z) / d, done ? 14 : 6, ripe ? ['#7a5336', '#4f9a3f', COLOR[b.crop]] : ['#7a5336', '#9a6e49']); if (!done) return null;
      if (ripe) { b.grown = 0; b.left = FARM.till; } else { b.sown = clock; b.grown = b.shown = 0.02; b.left = FARM.lift; } draw(b); return ripe ? b.crop : null;
    },
    update(now: number, dt: number) {
      clock = now; chips.update(dt); // it grows in steps: the kept shadows are drawn again only that often
      for (const b of beds) if (b.grown > 0 && b.grown < 1) { b.grown = clamp((now - b.sown) / FARM.grow, 0.001, 1); const k = b.grown === 1 ? 1 : Math.max(0.02, Math.floor(b.grown * STEPS) / STEPS); if (k !== b.shown) { const g = b.grown; b.shown = b.grown = k; draw(b); b.grown = g; } }
    },
  };
}
/** the middle of a bed on the farm's own ground: the shed has the left side */
export const bedAt = (n: number, row: number): [number, number] => [(n - (FARM.cols - 1) / 2) * FARM.dx + 1.15, (row - (ROWS.length - 1) / 2) * FARM.dz - 0.35];
