// The tools themselves: a handle and a head with the right outline and real thickness, in a few big flat facets like everything else here.
// Up (+y) is the business end, the edge looks to +z; the middle of the upper hand is the origin (tools.ts GRIPS).
import * as THREE from 'three';
import type { Lump } from './kit';

type V = THREE.Vector3;
type Paint = THREE.Color;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), C = (c: string, k = 1) => new THREE.Color(c).multiplyScalar(k), WHITE = new THREE.Color('#fff8e8'), lit = (c: string, k: number) => C(c).lerp(WHITE, k);
const e1 = v(0, 0, 0), e2 = v(0, 0, 0);
/** every facet a little different, the same each time */
const grain = (a: V, b: V, c: V) => { const s = Math.sin((a.x + b.y * 1.7 + c.z * 2.3) * 91.7 + (b.x + c.y + a.z) * 47.3) * 43758.5; return s - Math.floor(s) - 0.5; };
/** one facet, turned so that it looks along `out` */
const facet = (L: Lump, a: V, b: V, c: V, out: V, col: Paint, tint: number) => { e1.subVectors(b, a).cross(e2.subVectors(c, a)); if (e1.lengthSq() < 1e-14) return; const q = col.clone().multiplyScalar(1 + grain(a, b, c) * tint); if (e1.dot(out) < 0) L.face(a, c, b, q); else L.face(a, b, c, q); };
const quad = (L: Lump, a: V, b: V, c: V, d: V, out: V, col: Paint, tint: number) => { facet(L, a, b, c, out, col, tint); facet(L, a, c, d, out, col, tint); };
const mean = (l: V[]) => l.reduce((m, p) => m.add(p), v(0, 0, 0)).divideScalar(l.length);
/** a skin over rings of points, closed at both ends; paint(ring, side) */
function loft(L: Lump, rings: V[][], paint: (i: number, j: number) => Paint, ends: [Paint, Paint] | null = null, tint = 0.07) {
  const mid = rings.map(mean), out = v(0, 0, 0), n = rings[0].length;
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, A = rings[i - 1], B = rings[i]; out.copy(A[j]).add(A[k]).add(B[j]).add(B[k]).divideScalar(4).sub(mid[i - 1].clone().add(mid[i]).multiplyScalar(0.5)); quad(L, A[j], A[k], B[k], B[j], out, paint(i - 1, j), tint); }
  const last = rings.length - 1; for (const [r, m, w, c] of [[rings[0], mid[0], mid[1], 0], [rings[last], mid[last], mid[last - 1], 1]] as const) { out.subVectors(m, w); const col = ends?.[c] ?? paint(c ? last - 1 : 0, 0); for (let j = 0; j < n; j++) facet(L, m, r[j], r[(j + 1) % n], out, col, 0.03); }
}
/** a plain square section round c: w along x, h along u */
const block = (c: V, x: V, u: V, w: number, h: number): V[] => [[w, h], [-w, h], [-w, -h], [w, -h]].map(([p, q]) => c.clone().addScaledVector(x, p).addScaledVector(u, q));
const X = v(1, 0, 0), Z = v(0, 0, 1);
/** shade of each side of a square section: top, left, bottom, right */
const SIDE = [1.1, 0.96, 0.84, 1.02];
/** a handle of six sides: [height, half width, half depth, how far it swings to the edge side] */
type Cut = [number, number, number, number];
const handle = (L: Lump, cuts: Cut[], wood: string) => loft(L, cuts.map(([y, w, d, z]) => Array.from({ length: 6 }, (_, j) => { const a = (j + 0.5) * 1.0472; return v(Math.cos(a) * w * 1.08, y, z + Math.sin(a) * d * 1.08); })), (_, j) => C(wood, [1.06, 0.98, 0.9, 1, 1.1, 0.94][j]), [lit(wood, 0.25), lit(wood, 0.25)], 0.08);
/** a flat plate: points[row][column], half thickness by row */
function plate(L: Lump, p: V[][], half: number[], up: V, paint: (i: number, j: number, s: number) => Paint, rim: Paint) {
  const n = p.length, m = p[0].length, at = (i: number, j: number, s: number) => p[i][j].clone().addScaledVector(up, s * half[i]), all = mean(p.flat()), out = v(0, 0, 0);
  for (const s of [-1, 1]) for (let i = 1; i < n; i++) for (let j = 1; j < m; j++) quad(L, at(i - 1, j - 1, s), at(i - 1, j, s), at(i, j, s), at(i, j - 1, s), out.copy(up).multiplyScalar(s), paint(i - 1, j - 1, s), 0.07);
  const edge = (i: number, j: number, a: number, b: number) => { out.copy(p[i][j]).add(p[a][b]).multiplyScalar(0.5).sub(all); quad(L, at(i, j, -1), at(a, b, -1), at(a, b, 1), at(i, j, 1), out, rim, 0.05); };
  for (let i = 1; i < n; i++) { edge(i - 1, 0, i, 0); edge(i - 1, m - 1, i, m - 1); } for (let j = 1; j < m; j++) { edge(0, j - 1, 0, j); edge(n - 1, j - 1, n - 1, j); }
}

/** a curved head in big facets, heavy in the middle, pointed at both ends */
export function pickaxe(L: Lump, c: string, wood: string) {
  handle(L, [[-0.35, 0.038, 0.044, 0], [-0.3, 0.029, 0.033, 0], [0.53, 0.033, 0.039, 0]], wood); const Y = 0.47, R = 0.52;
  for (const s of [-1, 1]) loft(L, [0, 0.36, 0.72, 1].map((k) => { const a = k * 0.84 * s; return block(v(0, Y - R + Math.cos(a) * R - k * k * 0.035, Math.sin(a) * R), X, v(0, Math.cos(a), Math.sin(a)), [0.046, 0.041, 0.026, 0.004][Math.round(k * 2.8)] ?? 0.004, [0.058, 0.05, 0.032, 0.004][Math.round(k * 2.8)] ?? 0.004); }), (i, j) => (i === 2 ? lit(c, 0.22) : C(c)).multiplyScalar(SIDE[j]));
  L.box(0.118, 0.14, 0.12, C(c, 0.84), { at: [0, Y - 0.005, 0], tint: 0.06 });
}

/** a thick block at the handle that flares out into one broad, bright edge */
export function axe(L: Lump, c: string, wood: string) {
  handle(L, [[-0.36, 0.036, 0.05, 0.014], [-0.3, 0.029, 0.035, 0.002], [0.1, 0.028, 0.034, 0], [0.53, 0.032, 0.042, 0]], wood);
  const cols = [[-0.1, 0.36, 0.48], [0.055, 0.352, 0.49], [0.185, 0.29, 0.522], [0.25, 0.24, 0.545]];
  plate(L, cols.map(([z, a, b], i) => [0, 0.5, 1].map((t) => v(0, a + (b - a) * t, z + (t === 0.5 ? [0, 0, 0.022, 0.04][i] : 0)))), [0.052, 0.05, 0.02, 0.002], X, (i, j) => (i === 2 ? lit(c, 0.42) : C(c, i ? 1 : 0.88)).multiplyScalar(j ? 1.04 : 0.95), C(c, 0.84));
}

/** a broad blade folded down the middle, to a point; a bar across the other end */
export function shovel(L: Lump, c: string, wood: string) {
  handle(L, [[-0.4, 0.027, 0.028, 0], [0.24, 0.027, 0.028, 0]], wood); L.box(0.19, 0.046, 0.05, lit(wood, 0.1), { at: [0, -0.415, 0], tint: 0.07 });
  const rows = [[0.33, 0.125], [0.5, 0.135], [0.59, 0.095], [0.655, 0.004]];
  plate(L, rows.map(([y, w], i) => [-1, 0, 1].map((t) => v(t * w, y, (t ? 0.016 : -0.022) - i * 0.006))), [0.011, 0.011, 0.01, 0.006], Z, (i, j, s) => (i === 2 ? lit(c, 0.3) : C(c)).multiplyScalar((s > 0 ? 1 : 0.9) * (j ? 1.05 : 0.95)), C(c, 0.82));
  loft(L, [block(v(0, 0.19, 0), X, Z, 0.039, 0.04), block(v(0, 0.33, 0), X, Z, 0.035, 0.036), block(v(0, 0.45, -0.018), X, Z, 0.012, 0.014)], (_, j) => C(c, SIDE[j] * 0.94));
}

/** a bent neck and a broad blade that hangs from it */
export function hoe(L: Lump, c: string, wood: string) {
  handle(L, [[-0.39, 0.035, 0.036, 0], [-0.34, 0.028, 0.029, 0], [0.42, 0.027, 0.028, 0]], wood);
  const ring = ([y, z, a, w, d]: number[]) => block(v(0, y, z), X, v(0, -Math.sin(a), Math.cos(a)), w, d);
  loft(L, [[0.36, 0, 0, 0.038, 0.039], [0.49, 0, 0.2, 0.029, 0.03], [0.56, 0.06, 1.1, 0.023, 0.023], [0.53, 0.17, 2, 0.032, 0.014]].map(ring), (_, j) => C(c, SIDE[j] * 0.95));
  plate(L, [[0.55, 0.135, 0.085], [0.48, 0.225, 0.122], [0.437, 0.275, 0.134]].map(([y, z, w]) => [-1, 0, 1].map((t) => v(t * w, y - (t ? 0.01 : 0), z))), [0.013, 0.012, 0.002], v(0, 0.78, 0.62).normalize(), (i, j, s) => (i ? lit(c, 0.38) : C(c)).multiplyScalar((s > 0 ? 1.02 : 0.88) * (j ? 1.03 : 0.96)), C(c, 0.8));
}

/** a short grip, a bar across it, and a long blade bright along both edges */
export function sword(L: Lump, c: string, wood: string) {
  handle(L, [[-0.13, 0.03, 0.034, 0], [0.1, 0.027, 0.031, 0]], wood); L.ico(0.05, 0, C(c, 0.8), { at: [0, -0.15, 0], tint: 0.06 }).box(0.07, 0.055, 0.3, C(c, 0.8), { at: [0, 0.115, 0], tint: 0.06 });
  const rows = [[0.13, 0.078], [0.62, 0.07], [0.74, 0.05], [0.86, 0.004]];
  plate(L, rows.map(([y, w]) => [-1, -0.42, 0.42, 1].map((t) => v(0, y, t * w))), [0.03, 0.026, 0.02, 0.004], X, (i, j) => (j === 1 ? C(c, 0.88) : lit(c, 0.34)).multiplyScalar(i === 2 ? 1.06 : 1), lit(c, 0.5));
}
