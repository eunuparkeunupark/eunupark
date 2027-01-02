// Digging: the grass comes off one facet pair (about a square metre) at a time and leaves that much of a hole with earth in it; the earth is shovelled out layer by layer.
// Only for you, like the veins; it has grown back after a while, once you are away from it.
import * as THREE from 'three';
import { FLAT, clamp, pluck, rng } from './kit';
import { HOUSES, MINE, PLAZA, POND, edge, ground, pathDist, type Walls } from './land';
import { makeChips } from './chips';

/** strokes of the wooden shovel for the grass and for each layer of earth, layers of earth, how deep one goes, seconds until it has grown back */
export const TURF = { grass: 3, dirt: 4, layers: 3, deep: 0.13, back: 90 };
const EARTH = ['#9d6d45', '#8b5d3b', '#7b5235', '#8d867e'], SOD = '#5f9a40', DEPTH = (n: number) => (n ? n * TURF.deep : 0);
/** the ground's corner grid, as makeGround laid it out */
export interface Grid { pts: (THREE.Vector3 | null)[]; n: number; step: number; x0: number; z0: number; /** first of the two triangles of each square */ tri: Int32Array; group: THREE.Object3D }
/** something small that grows here, with its triangles in `home` */
export interface Sprout { x: number; z: number; from: number; to: number }
export interface Plot { i: number; j: number; x: number; z: number; y: number; /** 0 grass, then layers gone */ gone: number; left: number; back: number; fill: (() => void)[] }

export function makeTurf(scene: THREE.Object3D, still: THREE.Object3D, G: Grid, walls: Walls, home: THREE.Object3D, sprouts: Sprout[]) {
  const { pts, n, step } = G, w = n + 1, plots = new Map<number, Plot>(), open = new Set<Plot>(), chips = makeChips(scene), no = new Set<number>(); let changed = false, clock = 0;
  const pits = new THREE.Mesh(new THREE.BufferGeometry(), FLAT); pits.castShadow = pits.receiveShadow = true; pits.visible = false; still.add(pits);
  const ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })); ring.visible = false; ring.frustumCulled = false; scene.add(ring); let ringed = '';
  /** corners in order round the square */
  const corners = (i: number, j: number) => [pts[j * w + i], pts[(j + 1) * w + i], pts[(j + 1) * w + i + 1], pts[j * w + i + 1]];
  const within = (c: (THREE.Vector3 | null)[], x: number, z: number) => { let s = 0; for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; if (!a || !b) return false; const q = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x), t = Math.sign(q); if (!t) continue; if (s && t !== s) return false; s = t; } return true; };
  const find = (x: number, z: number): [number, number] | null => { const j0 = Math.floor((z - G.z0) / step), i0 = Math.floor((x - G.x0) / step - (j0 % 2 ? 0.5 : 0)); for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) if (i >= 0 && j >= 0 && i < n && j < n && within(corners(i, j), x, z)) return [i, j]; return null; };
  /** grass with nothing on it: not a path, the square, a yard, the shore, the cliff or the mountain */
  const soft = (i: number, j: number) => {
    const c = corners(i, j), tri = G.tri[j * n + i]; if (tri < 0 || c.some((p) => !p || edge(p.x, p.z) > 0.975)) return false; const x = c.reduce((s, p) => s + p!.x, 0) / 4, z = c.reduce((s, p) => s + p!.z, 0) / 4, ys = c.map((p) => p!.y);
    if (Math.max(...ys) - Math.min(...ys) > 0.8 || Math.hypot(x, z) < PLAZA + 1.3 || pathDist(x, z) < 1.9 || Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.6 || Math.hypot(x - MINE.x, z - MINE.z) < MINE.r + 1.8 || HOUSES.some((h) => Math.hypot(x - h.x, z - h.z) < h.r - 0.2)) return false;
    return walls.near(x, z).every((s) => ('r' in s ? Math.hypot(x - s.x, z - s.z) > s.r + 0.75 : Math.hypot(Math.max(0, Math.abs((x - s.x) * Math.cos(s.ry) - (z - s.z) * Math.sin(s.ry)) - s.w / 2), Math.max(0, Math.abs((x - s.x) * Math.sin(s.ry) + (z - s.z) * Math.cos(s.ry)) - s.d / 2)) > 0.75));
  };
  const plot = (x: number, z: number) => {
    const at = find(x, z); if (!at) return null; const k = at[1] * n + at[0]; let p = plots.get(k); if (p) return p; if (no.has(k)) return null; if (!soft(...at)) { no.add(k); return null; }
    const c = corners(...at) as THREE.Vector3[], mx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4, mz = (c[0].z + c[1].z + c[2].z + c[3].z) / 4; plots.set(k, (p = { i: at[0], j: at[1], x: mx, z: mz, y: ground(mx, mz), gone: 0, left: TURF.grass, back: 0, fill: [] })); return p;
  };
  const full = (p: Plot) => p.gone > TURF.layers;
  const deepAt = (i: number, j: number) => DEPTH(plots.get(j * n + i)?.gone ?? 0);

  /** every open hole: the floor, a fan of four clods, and a wall wherever the next square is higher */
  const redraw = () => {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], N = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Color();
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: string, k: number) => { N.subVectors(b, a).cross(e.subVectors(c, a)).normalize(); q.set(color).multiplyScalar(k); for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); nor.push(N.x, N.y, N.z); col.push(q.r, q.g, q.b); } };
    const low = (p: THREE.Vector3, d: number) => new THREE.Vector3(p.x, p.y - d, p.z);
    for (const p of open) {
      const c = corners(p.i, p.j) as THREE.Vector3[], r = rng(p.j * n + p.i + p.gone * 7919), D = DEPTH(p.gone), color = EARTH[p.gone - 1], m = low(c[0], D).add(low(c[1], D)).add(low(c[2], D)).add(low(c[3], D)).multiplyScalar(0.25); m.x += (r() - 0.5) * 0.4; m.z += (r() - 0.5) * 0.4; m.y += full(p) ? 0 : (r() - 0.3) * 0.07;
      const next = [[p.i - 1, p.j], [p.i, p.j + 1], [p.i + 1, p.j], [p.i, p.j - 1]];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4]; tri(low(a, D), low(b, D), m, color, 0.9 + r() * 0.2);
        let y = deepAt(next[k][0], next[k][1]); if (y >= D) continue; const band = (d: number, color: string) => { const t = 0.9 + r() * 0.14, A = low(a, y), B = low(b, y), C = low(a, d), E = low(b, d); tri(A, B, C, color, t); tri(B, E, C, color, t * 0.96); y = d; };
        if (!y) band(0.05, SOD); band(D, EARTH[0]);
      }
    }
    pits.geometry.dispose(); pits.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); pits.visible = pos.length > 0; changed = true;
  };
  const lift = (p: Plot) => { const c = corners(p.i, p.j), t = G.tri[p.j * n + p.i], up = sprouts.filter((s) => Math.abs(s.x - p.x) < 2 && Math.abs(s.z - p.z) < 2 && within(c, s.x, s.z)).flatMap((s) => Array.from({ length: s.to - s.from }, (_, i) => s.from + i)); p.fill = [pluck(G.group, [t, t + 1]), pluck(home, up)]; open.add(p); };
  return {
    open, pits, ring,
    /** did the ground change since you last asked (the shadows kept in gfx.ts are out of date) */
    get changed() { const c = changed; changed = false; return c; },
    plot,
    /** the square to dig: `far` ahead of (x, z), or else the nearest one on the way that still has something in it */
    near(x: number, z: number, ry: number, far = 1) { for (const d of [far, far + 0.5, far - 0.45, 0.05]) { const p = plot(x + Math.sin(ry) * d, z + Math.cos(ry) * d); if (p && !full(p)) return p; } return null; },
    /** one stroke; what comes off, if that was the last one for this layer */
    hit(p: Plot, power: number, from: { x: number; z: number }): 'grass' | 'dirt' | null {
      if (full(p)) return null; const d = Math.hypot(from.x - p.x, from.z - p.z) || 1, sod = !p.gone; p.left -= power; p.back = clock + TURF.back; const off = p.left <= 0;
      chips.burst(p.x, p.y - DEPTH(p.gone) + 0.12, p.z, (from.x - p.x) / d, (from.z - p.z) / d, off ? 12 : 6, sod ? ['#7cb850', SOD, EARTH[0]] : EARTH.slice(0, 3)); if (!off) return null;
      if (sod) lift(p); p.gone++; p.left = TURF.dirt; redraw(); return sod ? 'grass' : 'dirt';
    },
    /** how far below the ground you stand here */
    depth(x: number, z: number) { for (const p of open) if (Math.abs(x - p.x) < 2 && Math.abs(z - p.z) < 2 && within(corners(p.i, p.j), x, z)) return DEPTH(p.gone); return 0; },
    /** a frame round the square you are about to dig */
    mark(p: Plot | null) {
      ring.visible = !!p; if (!p) return; const key = p.i + ',' + p.j + ',' + p.gone; if (key === ringed) return; ringed = key; const c = corners(p.i, p.j) as THREE.Vector3[], up = 0.035 - DEPTH(p.gone), out: number[] = [], m = new THREE.Vector3(); for (const v of c) m.addScaledVector(v, 0.25);
      const P = c.map((v) => [v.clone().setY(v.y + up), v.clone().lerp(m, clamp(0.05 / (v.distanceTo(m) || 1), 0, 1) * 1.4).setY(v.y + up)]); for (let k = 0; k < 4; k++) { const [a, b] = P[k], [d, e] = P[(k + 1) % 4]; for (const v of [a, d, b, d, e, b]) out.push(v.x, v.y, v.z); }
      ring.geometry.dispose(); ring.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    },
    update(now: number, dt: number, me: { x: number; z: number }) {
      clock = now; chips.update(dt); let shut = false;
      for (const p of plots.values()) if (p.back && now > p.back && Math.hypot(p.x - me.x, p.z - me.z) > 5) { p.back = 0; p.left = TURF.grass; if (p.gone) { p.gone = 0; for (const f of p.fill) f(); p.fill = []; open.delete(p); shut = true; } } if (shut) redraw();
    },
  };
}
