// What the animals look like: a body lofted through a few rings, a leg and (on birds) a wing, each one shared shape. They face +z.
import * as THREE from 'three';
import { Lump, rng } from './kit';
import { BEASTS, type Species } from './species';

type Ring = [z: number, y: number, w: number, h: number];
type Paint = string | ((x: number, y: number, z: number) => string);
/** a closed body through rings standing across z, every facet in one colour */
export function loft(L: Lump, rings: Ring[], paint: Paint, n = 8, tint = 0.05) {
  const r = rng(rings.length * 7 + n), c = new THREE.Color(), mid = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), P = rings.map(([z, y, w, h]) => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * w, y + Math.cos(a) * h, z); }));
  const put = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, from: THREE.Vector3) => { mid.copy(a).add(b).add(d).divideScalar(3); c.set(typeof paint === 'string' ? paint : paint(mid.x, mid.y, mid.z)).multiplyScalar(1 + (r() * 2 - 1) * tint); const out = a1.subVectors(b, a).cross(a2.subVectors(d, a)).dot(mid.clone().sub(from)) > 0; if (out) L.face(a, b, d, c); else L.face(a, d, b, c); };
  for (let j = 1; j < rings.length; j++) { const from = new THREE.Vector3(0, (rings[j][1] + rings[j - 1][1]) / 2, (rings[j][0] + rings[j - 1][0]) / 2); for (let i = 0; i < n; i++) { const k = (i + 1) % n; put(P[j - 1][i], P[j - 1][k], P[j][k], from); put(P[j - 1][i], P[j][k], P[j][i], from); } }
  for (const [j, s] of [[0, 1], [rings.length - 1, -1]]) { const [z, y] = rings[j], m = new THREE.Vector3(0, y, z), from = new THREE.Vector3(0, y, z + s); for (let i = 0; i < n; i++) put(P[j][i], P[j][(i + 1) % n], m, from); }
  return L;
}
const INK = '#16181d', eyes = (L: Lump, x: number, y: number, z: number, r: number, c = INK) => { for (const s of [-1, 1]) L.ico(r, 1, c, { at: [s * x, y, z], tint: 0 }).ico(r * 0.34, 0, '#ffffff', { at: [s * (x + r * 0.55), y + r * 0.45, z + r * 0.6], tint: 0 }); };
const both = (f: (s: number) => void) => { f(-1); f(1); };
/** blotches: near one of these spots it is the other colour */
const spots = (main: string, other: string, at: [number, number, number, number][]) => (x: number, y: number, z: number) => (at.some(([a, b, c, r]) => Math.hypot(x - a, y - b, z - c) < r) ? other : main);
/** pieces that swing: where they hang, which way round they go in a stride (0 or PI), and the shape */
export interface Parts { body: (L: Lump) => void; leg?: { at: [number, number, number][]; draw: (L: Lump) => void }; wing?: { at: [number, number, number]; draw: (L: Lump) => void }; s?: number }
const four = (x: number, y: number, z: number, back = -z): [number, number, number][] => [[-x, y, z], [x, y, z], [-x, y, back], [x, y, back]];
const limb = (r: number, r2: number, h: number, c: string, hoof: string, hh = h * 0.2) => (L: Lump) => L.cyl(r, r2, h - hh, 6, c, { at: [0, hh - h, 0] }).cyl(r2 * 1.06, r2 * 1.16, hh, 6, hoof, { at: [0, -h, 0] });
/** a flat wing out to the left (+x), folding round its root */
const wing = (c: string, tip: string, w: number, d: number) => (L: Lump) => { const v = (x: number, z: number) => new THREE.Vector3(x, 0.012, z), u = (x: number, z: number) => new THREE.Vector3(x, -0.012, z), A = new THREE.Color(c), B = new THREE.Color(tip), q: [number, number][] = [[0, d * 0.5], [w * 0.55, d * 0.46], [w, -d * 0.1], [w * 0.62, -d * 0.5], [0, -d * 0.42]]; for (let i = 1; i < q.length - 1; i++) { const k = i === 2 ? B : A; L.face(v(...q[0]), v(...q[i]), v(...q[i + 1]), k); L.face(u(...q[0]), u(...q[i + 1]), u(...q[i]), k); } };
const C = Object.fromEntries(Object.entries(BEASTS).map(([k, b]) => [k, b.hide])) as Record<Species, [string, string]>;

export const LOOKS: Record<Species, Parts> = {
  cow: {
    body(L) {
      const skin = spots(C.cow[0], C.cow[1], [[0.4, 1.15, -0.45, 0.36], [-0.42, 0.95, 0.1, 0.34], [0.3, 1.2, 0.5, 0.3], [-0.3, 1.25, -0.75, 0.3], [0.2, 1.5, 1.05, 0.24]]);
      loft(L, [[-0.86, 0.98, 0.16, 0.18], [-0.74, 0.98, 0.35, 0.34], [-0.2, 0.92, 0.43, 0.42], [0.35, 0.96, 0.4, 0.4], [0.68, 1.1, 0.25, 0.3], [0.86, 1.22, 0.18, 0.22]], skin);
      loft(L, [[0.76, 1.34, 0.15, 0.15], [0.9, 1.36, 0.2, 0.2], [1.1, 1.28, 0.16, 0.17], [1.2, 1.22, 0.14, 0.14]], (x, y, z) => (Math.abs(x) < 0.07 && y > 1.3 ? '#ffffff' : skin(x, y, z))); loft(L, [[1.16, 1.2, 0.145, 0.13], [1.28, 1.17, 0.16, 0.13], [1.36, 1.16, 0.12, 0.1]], '#f0aea4');
      eyes(L, 0.17, 1.38, 1.04, 0.035); both((s) => { L.ico(0.1, 0, C.cow[1], { at: [s * 0.29, 1.4, 0.86], rot: [0, 0, -s * 0.25], s: [1.35, 0.55, 0.5] }).cyl(0, 0.045, 0.2, 5, '#e9dcc0', { at: [s * 0.13, 1.5, 0.88], rot: [0.1, 0, -s * 0.5] }).ico(0.022, 0, '#7a4a48', { at: [s * 0.065, 1.2, 1.37], tint: 0 }); });
      L.ico(0.17, 0, '#f0aea4', { at: [0, 0.55, -0.42], s: [1, 0.7, 1] }).cyl(0.022, 0.028, 0.6, 4, C.cow[0], { at: [0, 0.48, -0.95], rot: [-0.1, 0, 0] }).ico(0.07, 0, C.cow[1], { at: [0, 0.46, -0.95], s: [1, 1.6, 1] });
    }, leg: { at: four(0.22, 0.86, 0.38, -0.56), draw: limb(0.13, 0.08, 0.86, C.cow[0], C.cow[1], 0.15) },
  },
  pig: {
    body(L) {
      const [a, b] = C.pig; loft(L, [[-0.56, 0.58, 0.14, 0.14], [-0.46, 0.57, 0.29, 0.27], [-0.05, 0.54, 0.35, 0.33], [0.3, 0.57, 0.31, 0.3], [0.5, 0.64, 0.24, 0.24], [0.68, 0.66, 0.17, 0.17]], (x, y) => (y < 0.36 ? '#f7c4bc' : a)); loft(L, [[0.64, 0.63, 0.115, 0.1], [0.77, 0.62, 0.115, 0.1]], b);
      eyes(L, 0.155, 0.76, 0.6, 0.032); both((s) => L.cyl(0, 0.1, 0.17, 3, b, { at: [s * 0.15, 0.83, 0.46], rot: [0.75, 0, -s * 0.35], s: [1, 1, 0.5] }).ico(0.022, 0, '#a3565a', { at: [s * 0.04, 0.625, 0.775], tint: 0 }));
      for (let i = 0; i < 5; i++) { const q = i * 1.3; L.ico(0.032, 0, b, { at: [Math.sin(q) * 0.045, 0.66 + Math.cos(q) * 0.045, -0.58 - i * 0.022] }); }
    }, leg: { at: four(0.17, 0.44, 0.3), draw: limb(0.095, 0.065, 0.44, C.pig[0], '#8c5350', 0.07) },
  },
  sheep: {
    body(L) {
      const [w, d] = C.sheep, face = '#403b3a'; L.blob(0.48, 1, 0.1, (y) => (y < -0.15 ? d : w), { at: [0, 0.72, -0.04], s: [0.88, 0.84, 1.2] }); for (let i = 0; i < 12; i++) { const q = i * 2.4, y = 0.98 - (i / 12) * 0.5, k = 0.3 + (i % 3) * 0.05; L.blob(0.17, 0, 0.12, w, { at: [Math.sin(q) * k, y, Math.cos(q) * k * 1.25 - 0.04] }); }
      loft(L, [[0.42, 0.98, 0.14, 0.15], [0.56, 0.98, 0.16, 0.17], [0.78, 0.9, 0.115, 0.12], [0.86, 0.87, 0.08, 0.08]], face); L.blob(0.18, 0, 0.12, w, { at: [0, 1.13, 0.48], s: [1.1, 0.75, 1] }); eyes(L, 0.13, 1.0, 0.68, 0.034, '#f6e7b0'); both((s) => L.ico(0.026, 0, INK, { at: [s * 0.145, 1.0, 0.705], tint: 0 }).ico(0.09, 0, face, { at: [s * 0.23, 1, 0.5], rot: [0, 0, -s * 0.35], s: [1.4, 0.5, 0.6] }));
    }, leg: { at: four(0.19, 0.42, 0.28), draw: limb(0.065, 0.055, 0.42, '#403b3a', '#2a2726') },
  },
  rabbit: {
    body(L) {
      const [a, b] = C.rabbit; loft(L, [[-0.27, 0.17, 0.08, 0.08], [-0.2, 0.19, 0.155, 0.16], [-0.04, 0.19, 0.16, 0.165], [0.12, 0.2, 0.11, 0.12], [0.18, 0.22, 0.08, 0.09]], (x, y) => (y < 0.1 ? b : a)); loft(L, [[0.1, 0.33, 0.085, 0.085], [0.17, 0.34, 0.115, 0.115], [0.27, 0.32, 0.085, 0.085], [0.32, 0.3, 0.05, 0.05]], (x, y, z) => (z > 0.24 && y < 0.33 ? b : a)); eyes(L, 0.092, 0.365, 0.22, 0.024);
      both((s) => L.ico(0.05, 0, a, { at: [s * 0.055, 0.55, 0.12], rot: [-0.2, 0, -s * 0.16], s: [0.75, 2.7, 0.5] }).ico(0.032, 0, '#f2b6ac', { at: [s * 0.058, 0.54, 0.142], rot: [-0.2, 0, -s * 0.16], s: [0.7, 2.7, 0.5], tint: 0 }).ico(0.055, 0, a, { at: [s * 0.11, 0.05, -0.09], s: [0.7, 0.75, 1.9] }).ico(0.036, 0, b, { at: [s * 0.065, 0.04, 0.15], s: [0.8, 1, 1.5] })); L.ico(0.07, 0, '#ffffff', { at: [0, 0.23, -0.29] }).ico(0.017, 0, '#d9827c', { at: [0, 0.325, 0.33], tint: 0 });
    },
  },
  chicken: {
    body(L) {
      const [w, r] = C.chicken; loft(L, [[-0.26, 0.48, 0.03, 0.1], [-0.16, 0.38, 0.11, 0.13], [0, 0.33, 0.16, 0.16], [0.12, 0.37, 0.12, 0.15], [0.17, 0.44, 0.075, 0.12]], w); loft(L, [[0.07, 0.6, 0.05, 0.08], [0.13, 0.61, 0.075, 0.09], [0.2, 0.6, 0.05, 0.06]], w); L.cyl(0.062, 0.1, 0.17, 7, w, { at: [0, 0.41, 0.1], rot: [0.12, 0, 0] });
      L.cyl(0, 0.032, 0.1, 4, '#f2a52f', { at: [0, 0.59, 0.19], rot: [Math.PI / 2, 0, 0] }).ico(0.032, 0, r, { at: [0, 0.535, 0.205], s: [0.7, 1.4, 0.7] }); for (let i = 0; i < 3; i++) L.ico(0.036, 0, r, { at: [0, 0.715 - Math.abs(i - 1) * 0.02, 0.185 - i * 0.05], s: [0.5, 1.25, 0.9] }); eyes(L, 0.062, 0.625, 0.16, 0.016);
      for (let i = -1; i < 2; i++) L.ico(0.07, 0, w, { at: [i * 0.045, 0.53, -0.27], rot: [-0.5, 0, i * 0.3], s: [0.35, 1.8, 0.8] });
    }, leg: { at: [[-0.065, 0.2, 0.01], [0.065, 0.2, 0.01]], draw: (L) => L.cyl(0.016, 0.016, 0.2, 4, '#f2a52f', { at: [0, -0.2, 0] }).box(0.085, 0.018, 0.11, '#f2a52f', { at: [0, -0.191, 0.03] }) }, wing: { at: [0.13, 0.42, -0.01], draw: wing('#f3ead8', '#dccfb6', 0.26, 0.26) },
  },
  duck: {
    body(L) {
      const [b, g] = C.duck; loft(L, [[-0.32, 0.3, 0.03, 0.03], [-0.2, 0.22, 0.12, 0.1], [0, 0.19, 0.165, 0.14], [0.14, 0.22, 0.125, 0.13], [0.2, 0.27, 0.06, 0.08]], (x, y, z) => (z < -0.2 ? '#f4efe4' : z > 0.1 ? '#8a5a3c' : b)); L.cyl(0.055, 0.075, 0.16, 7, g, { at: [0, 0.28, 0.14] }).cyl(0.073, 0.077, 0.025, 7, '#ffffff', { at: [0, 0.29, 0.14], tint: 0 }); loft(L, [[0.07, 0.47, 0.06, 0.06], [0.14, 0.48, 0.085, 0.085], [0.23, 0.46, 0.06, 0.06]], g); loft(L, [[0.21, 0.445, 0.045, 0.028], [0.33, 0.43, 0.052, 0.016], [0.36, 0.43, 0.035, 0.01]], '#f0b02f'); eyes(L, 0.068, 0.5, 0.19, 0.017);
    }, leg: { at: [[-0.07, 0.1, 0], [0.07, 0.1, 0]], draw: (L) => L.cyl(0.016, 0.016, 0.1, 4, '#f0952f', { at: [0, -0.1, 0] }).box(0.09, 0.016, 0.12, '#f0952f', { at: [0, -0.092, 0.03] }) }, wing: { at: [0.14, 0.26, 0], draw: wing('#9c8a73', '#3f67a8', 0.3, 0.26) },
  },
  pigeon: {
    body(L) {
      const [a, d] = C.pigeon; loft(L, [[-0.27, 0.2, 0.05, 0.012], [-0.13, 0.185, 0.07, 0.05], [-0.02, 0.17, 0.1, 0.09], [0.09, 0.19, 0.085, 0.09], [0.14, 0.23, 0.05, 0.06]], (x, y, z) => (z < -0.17 ? d : a)); L.cyl(0.04, 0.06, 0.11, 7, '#5f9a8c', { at: [0, 0.22, 0.1], rot: [0.1, 0, 0], tint: 0.16 }); L.ico(0.056, 1, d, { at: [0, 0.345, 0.125] }).cyl(0, 0.018, 0.055, 4, '#34373d', { at: [0, 0.335, 0.17], rot: [Math.PI / 2 + 0.2, 0, 0] }); eyes(L, 0.046, 0.355, 0.15, 0.013, '#e0702c');
    }, leg: { at: [[-0.04, 0.1, 0], [0.04, 0.1, 0]], draw: (L) => L.cyl(0.01, 0.01, 0.1, 4, '#d9584a', { at: [0, -0.1, 0] }).box(0.045, 0.012, 0.07, '#d9584a', { at: [0, -0.094, 0.02] }) }, wing: { at: [0.085, 0.215, 0], draw: wing('#a9b5c7', '#3e475c', 0.36, 0.22) }, s: 1.15,
  },
  frog: {
    body(L) {
      const [g, b] = C.frog, d = '#4f9a34'; loft(L, [[-0.2, 0.1, 0.06, 0.04], [-0.12, 0.13, 0.13, 0.09], [0.02, 0.15, 0.155, 0.115], [0.14, 0.15, 0.14, 0.09], [0.21, 0.13, 0.085, 0.05]], (x, y, z) => (y < 0.115 ? b : Math.hypot(Math.abs(x) - 0.07, z + 0.05) < 0.06 ? d : g));
      both((s) => { L.ico(0.052, 1, g, { at: [s * 0.082, 0.25, 0.1] }).ico(0.033, 1, '#fff7d6', { at: [s * 0.1, 0.262, 0.128], tint: 0 }).ico(0.021, 0, INK, { at: [s * 0.11, 0.264, 0.15], tint: 0 }).ico(0.07, 0, d, { at: [s * 0.15, 0.085, -0.09], rot: [0, -s * 0.5, 0], s: [0.75, 0.95, 1.6] }).ico(0.045, 0, g, { at: [s * 0.2, 0.025, 0], s: [1, 0.5, 1.9] }).cyl(0.026, 0.02, 0.1, 5, g, { at: [s * 0.13, 0.01, 0.13] }).ico(0.035, 0, g, { at: [s * 0.14, 0.018, 0.165], s: [1.1, 0.5, 1.3] }); });
    }, s: 1.25,
  },
  croc: {
    body(L) {
      const [g, b] = C.croc, d = '#47632f', skin = (_x: number, y: number) => (y < 0.2 ? b : g);
      loft(L, [[-1.75, 0.2, 0.02, 0.03], [-1.35, 0.22, 0.08, 0.09], [-0.85, 0.27, 0.18, 0.17], [-0.45, 0.3, 0.31, 0.21], [0.1, 0.31, 0.35, 0.22], [0.5, 0.32, 0.25, 0.19], [0.68, 0.34, 0.21, 0.17]], skin, 9); loft(L, [[0.62, 0.36, 0.2, 0.13], [0.82, 0.38, 0.235, 0.13], [1.0, 0.345, 0.17, 0.08], [1.35, 0.325, 0.125, 0.06], [1.45, 0.33, 0.13, 0.075], [1.52, 0.32, 0.08, 0.05]], g); loft(L, [[0.66, 0.24, 0.19, 0.06], [1.0, 0.225, 0.16, 0.045], [1.42, 0.22, 0.11, 0.035]], b);
      both((s) => { L.ico(0.07, 1, g, { at: [s * 0.12, 0.5, 0.82] }).ico(0.045, 1, '#f0d34a', { at: [s * 0.14, 0.52, 0.85], tint: 0 }).box(0.014, 0.055, 0.03, INK, { at: [s * 0.165, 0.525, 0.885], tint: 0 }).ico(0.03, 0, d, { at: [s * 0.055, 0.41, 1.45] }); for (let i = 0; i < 6; i++) L.cyl(0, 0.021, 0.06, 4, '#fffdf2', { at: [s * (0.165 - i * 0.009), 0.295, 0.96 + i * 0.085], rot: [Math.PI, 0, 0], tint: 0 }); for (let i = 0; i < 9; i++) L.cyl(0, 0.055, 0.12, 4, d, { at: [s * (i < 5 ? 0.1 : 0.05), 0.48 - Math.max(0, i - 3) * 0.035, 0.42 - i * 0.2] }); });
    }, leg: { at: [[-0.27, 0.27, 0.36], [0.27, 0.27, 0.36], [-0.28, 0.27, -0.34], [0.28, 0.27, -0.34]], draw: (L) => L.ico(0.12, 0, C.croc[0], { at: [0, -0.02, 0], s: [1.1, 0.9, 1.3] }).cyl(0.095, 0.07, 0.25, 6, C.croc[0], { at: [0, -0.24, 0] }).box(0.17, 0.05, 0.22, '#47632f', { at: [0, -0.245, 0.05] }) },
  },
  fox: {
    body(L) {
      const [o, w] = C.fox, dark = '#3a2a26'; loft(L, [[-0.42, 0.5, 0.09, 0.09], [-0.34, 0.49, 0.155, 0.16], [0, 0.47, 0.165, 0.17], [0.28, 0.51, 0.155, 0.17], [0.4, 0.58, 0.1, 0.13]], (x, y, z) => (y < 0.38 && z > -0.1 ? w : o)); loft(L, [[0.32, 0.7, 0.1, 0.1], [0.43, 0.71, 0.155, 0.13], [0.56, 0.67, 0.08, 0.075], [0.7, 0.64, 0.035, 0.035]], (x, y, z) => (y < 0.67 || (Math.abs(x) > 0.1 && y < 0.72) ? w : o)); L.ico(0.032, 0, INK, { at: [0, 0.655, 0.71], tint: 0 }); eyes(L, 0.095, 0.735, 0.525, 0.024);
      both((s) => L.cyl(0, 0.075, 0.18, 4, o, { at: [s * 0.1, 0.79, 0.41], rot: [0, 0, -s * 0.14], s: [1, 1, 0.55] }).cyl(0, 0.045, 0.1, 4, dark, { at: [s * 0.111, 0.87, 0.411], rot: [0, 0, -s * 0.14], s: [1, 1, 0.55] })); L.at({ at: [0, 0.5, -0.4], rot: [0.35, 0, 0] }, () => { loft(L, [[-0.68, 0, 0.02, 0.02], [-0.5, 0, 0.11, 0.11], [-0.25, 0, 0.13, 0.13], [0, 0, 0.05, 0.05]], (_x, _y, z) => (z < -0.42 ? w : o), 7); });
    }, leg: { at: four(0.1, 0.38, 0.26, -0.28), draw: limb(0.05, 0.038, 0.38, C.fox[0], '#3a2a26', 0.17) },
  },
  bear: {
    body(L) {
      const [b, m] = C.bear; loft(L, [[-0.85, 0.92, 0.2, 0.2], [-0.72, 0.9, 0.44, 0.42], [-0.15, 0.9, 0.52, 0.48], [0.35, 1, 0.48, 0.48], [0.68, 1.1, 0.32, 0.34], [0.8, 1.16, 0.24, 0.26]], b); loft(L, [[0.66, 1.3, 0.22, 0.22], [0.82, 1.33, 0.3, 0.27], [1.02, 1.28, 0.22, 0.2]], b); loft(L, [[0.98, 1.22, 0.16, 0.13], [1.2, 1.19, 0.13, 0.1], [1.26, 1.19, 0.09, 0.07]], m); L.ico(0.055, 0, INK, { at: [0, 1.25, 1.26], s: [1.3, 0.8, 0.8], tint: 0 }); eyes(L, 0.15, 1.4, 1.0, 0.034);
      both((s) => L.ico(0.11, 1, b, { at: [s * 0.24, 1.58, 0.78], s: [1, 1, 0.6] }).ico(0.065, 0, m, { at: [s * 0.245, 1.58, 0.83], s: [1, 1, 0.5] })); L.ico(0.11, 0, b, { at: [0, 1.02, -0.9] }).ico(0.2, 0, m, { at: [0, 0.86, 0.66], s: [1.1, 0.8, 0.5] });
    }, leg: { at: four(0.3, 0.64, 0.42, -0.52), draw: (L) => { L.cyl(0.18, 0.14, 0.62, 7, C.bear[0], { at: [0, -0.62, 0] }).ico(0.16, 0, '#573622', { at: [0, -0.57, 0.06], s: [1, 0.5, 1.25] }); for (let i = -1; i < 2; i++) L.cyl(0, 0.02, 0.07, 3, '#f3ead8', { at: [i * 0.07, -0.58, 0.2], rot: [1.9, 0, 0] }); } },
  },
};
