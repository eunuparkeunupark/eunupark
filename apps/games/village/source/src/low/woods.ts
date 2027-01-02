// The trees, one mesh per 24 m square; one you hit is lifted out into its own, so it can shake, fall and grow back,
// and so is one whose leaves hide you from the camera: they turn see-through until they are out of the way.
import * as THREE from 'three';
import { FLAT, Lump, clamp, damp, smooth } from './kit';
import { ground, type Solid, type Walls } from './land';
import { makeChips } from './chips';
import { WOOD } from './parts';
import type { Thing } from './tools';

/** blows of the wooden axe to fell one, pieces of wood and leaves it gives, seconds until it has grown back */
export const TREE = { hits: 7, n: 4, leaves: 3, back: 60 };
/** each sort by its number in village.ts: the colour of its crown, the leaves it drops and the fruit, if it bears any */
export const SORTS: { leaf: string; drop: Thing; fruit?: Thing }[] = [
  { leaf: '#6fb04a', drop: 'leaf' }, { leaf: '#468f52', drop: 'needle' }, { leaf: '#a3cf52', drop: 'lime' }, { leaf: '#f0a33c', drop: 'amber' }, { leaf: '#f2a7bd', drop: 'petal', fruit: 'cherry' },
  { leaf: '#3f7f3c', drop: 'deep' }, { leaf: '#69ab48', drop: 'leaf', fruit: 'apple' }, { leaf: '#d2492c', drop: 'maple' }, { leaf: '#5f9f45', drop: 'leaf', fruit: 'orange' },
];
export interface Tree { x: number; z: number; s: number; r: number; /** its number in SORTS */ sort: number; /** its square, and its corners in that mesh */ cell: string; from: number; to: number; left: number; back: number }

export function makeWoods(scene: THREE.Object3D, home: THREE.Object3D, lumps: Map<string, Lump>, list: Omit<Tree, 'left' | 'back'>[], walls: Walls) {
  const meshes = new Map([...lumps].map(([k, L]) => { const m = L.mesh(); m.geometry.computeBoundingSphere(); home.add(m); return [k, m] as const; })), chips = makeChips(scene), axis = new THREE.Vector3();
  const trees = list.map((t) => { const solid = { x: t.x, z: t.z, r: t.r, h: 4.2 * t.s }; walls.add(solid); return { ...t, left: TREE.hits, back: 0, y: ground(t.x, t.z), solid: solid as Solid & { h: number }, m: null as THREE.Mesh | null, crown: FLAT, fade: 1, veil: false, stump: null as THREE.Mesh | null, shake: 0, fall: -1, grow: 1, dx: 0, dz: 1 }; });
  type T = (typeof trees)[number]; const moved = new Set<T>(), TRUNK = 72 /* corners of the trunk, always drawn first */, c = new THREE.Vector3(), ab = new THREE.Vector3(); let clock = 0;
  let changed = false; // the shadows kept in gfx.ts are out of date
  const write = (t: T, a: Float32Array | null) => { const pos = meshes.get(t.cell)!.geometry.attributes.position as THREE.BufferAttribute, p = pos.array as Float32Array; if (a) p.set(a, t.from * 3); else p.fill(0, t.from * 3, t.to * 3); pos.addUpdateRange(t.from * 3, (t.to - t.from) * 3); pos.needsUpdate = true; };
  const lift = (t: T) => {
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute((meshes.get(t.cell)!.geometry.attributes[k].array as Float32Array).slice(t.from * 3, t.to * 3), 3)); g.translate(-t.x, -t.y, -t.z);
    g.addGroup(0, TRUNK, 0); g.addGroup(TRUNK, t.to - t.from - TRUNK, 1); t.crown = FLAT.clone(); t.m = new THREE.Mesh(g, [FLAT, t.crown] as THREE.Material[]); t.m.castShadow = t.m.receiveShadow = true; t.m.position.set(t.x, t.y, t.z); scene.add(t.m);
    write(t, null); moved.add(t);
  };
  const cut = (t: T) => {
    t.stump ??= new Lump(5).cyl(0.2, 0.27, 0.42, 6, WOOD, { at: [0, -0.12, 0] }).cyl(0.17, 0.17, 0.02, 6, '#e0b984', { at: [0, 0.3, 0] }).mesh(); t.stump.scale.setScalar(t.s); t.stump.position.copy(t.m!.position); scene.add(t.stump); t.stump.visible = true;
  };
  /** untouched and in nobody's way: back into the big mesh */
  const rest = (t: T) => { const a = (t.m!.geometry.attributes.position.array as Float32Array).slice(); for (let i = 0; i < a.length; i += 3) { a[i] += t.x; a[i + 1] += t.y; a[i + 2] += t.z; } write(t, a); scene.remove(t.m!); t.m!.geometry.dispose(); t.crown.dispose(); t.m = null; moved.delete(t); changed = true; };
  return {
    trees, meshes,
    /** did a tree start to move, or settle, since you last asked */
    get changed() { const c = changed; changed = false; return c; },
    /** the standing tree within reach, roughly ahead */
    near(x: number, z: number, ry: number) { let best: T | null = null, bd = 1e9; for (const t of trees) { if (t.back) continue; const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz), gap = d - t.r; if (gap > 1.3) continue; const k = gap + (1 - (dx * Math.sin(ry) + dz * Math.cos(ry)) / (d || 1)) * 0.9; if (k < bd) { bd = k; best = t; } } return bd < 2 ? best : null; },
    /** one blow of `power`; true when it comes down */
    hit(t: T, from: { x: number; z: number }, power = 1) {
      if (t.back) return false; if (!t.m) lift(t); changed = true; const d = Math.hypot(from.x - t.x, from.z - t.z) || 1; t.dx = (from.x - t.x) / d; t.dz = (from.z - t.z) / d; t.left -= power; t.shake = 1; const done = t.left <= 0;
      chips.burst(t.x + t.dx * t.r, t.y + 0.75, t.z + t.dz * t.r, t.dx, t.dz, 6, ['#e0b984', WOOD]); chips.burst(t.x, t.y + 2.1 * t.s, t.z, t.dx, t.dz, done ? 18 : 6, [SORTS[t.sort].leaf]);
      if (done) { t.back = clock + TREE.back; t.fall = 0; t.solid.h = 0.5; cut(t); } return done;
    },
    /** leaves between the camera and me */
    veil(cam: THREE.Vector3, me: THREE.Vector3) {
      ab.subVectors(me, cam); const n = ab.lengthSq() || 1;
      for (const t of trees) { if (Math.abs(t.x - me.x) > 20 || Math.abs(t.z - me.z) > 20) { t.veil = false; continue; } c.set(t.x, t.y + 2.2 * t.s, t.z); const k = clamp(((c.x - cam.x) * ab.x + (c.y - cam.y) * ab.y + (c.z - cam.z) * ab.z) / n, 0, 1); t.veil = !t.back && Math.hypot(cam.x + ab.x * k - c.x, cam.y + ab.y * k - c.y, cam.z + ab.z * k - c.z) < 1.5 * t.s; if (t.veil && !t.m) lift(t); }
    },
    update(now: number, dt: number) {
      clock = now; chips.update(dt);
      for (const t of moved) {
        const m = t.m!, want = t.veil ? 0.14 : 1; if (t.fade !== want) { t.fade = Math.abs(want - t.fade) < 0.02 ? want : t.fade + (want - t.fade) * damp(12, dt); t.crown.opacity = t.fade; if (t.crown.transparent !== t.fade < 1) { t.crown.transparent = t.fade < 1; t.crown.depthWrite = t.fade >= 1; t.crown.needsUpdate = true; } } axis.set(-t.dz, 0, t.dx); // pushed away from whoever hit it
        if (t.back) {
          if (t.fall >= 0) { t.fall += dt; const a = Math.min(1, t.fall / 0.85), gone = smooth(1.1, 1.5, t.fall); m.quaternion.setFromAxisAngle(axis, a * a * 1.5); m.scale.setScalar(1 - gone); m.position.y = t.y + 0.3 * t.s * (1 - gone); if (gone >= 1) { t.fall = -1; m.visible = false; } }
          if (now > t.back) { t.back = 0; t.left = TREE.hits; t.grow = 0; t.fall = -1; m.visible = true; m.position.y = t.y; m.quaternion.identity(); t.stump!.visible = false; t.solid.h = 4.2 * t.s; }
          continue;
        }
        if (t.grow < 1) { t.grow = Math.min(1, t.grow + dt * 1.2); m.scale.setScalar(clamp(t.grow * (2 - t.grow), 0.01, 1)); }
        if (t.shake > 0) { t.shake = Math.max(0, t.shake - dt * 3); m.quaternion.setFromAxisAngle(axis, Math.sin(t.shake * 13) * 0.06 * t.shake); }
        if (!t.veil && t.fade === 1 && t.grow === 1 && !t.shake) rest(t);
      }
    },
  };
}
