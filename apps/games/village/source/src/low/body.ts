// The body under the head, Village only: a white T-shirt with real shoulders, arms that hang from them, and two black trouser legs that swing from the hips. One colour per facet; what lies under the chin, under the arms and under the hem is painted darker, so the front has a shape even in full sun.
import * as THREE from 'three';
import { skinTone } from '../../../../../world/js/low/face.js';
import { skinAt } from '../../../../../world/js/low/wear.js';
import { Lump } from './kit';
import { LEG, fit } from './slim';

const T = Math.PI * 2, WHITE = '#f0f0f3', BLACK = '#1b1b1e', made = new Map<string, THREE.BufferGeometry>(), c = new THREE.Color();
/** draw once and keep; shade(corner) darkens it softly, like the corners of the houses */
const keep = (key: string, draw: (L: Lump) => void, shade?: (v: THREE.Vector3) => number) => { let g = made.get(key); if (!g) { const L = new Lump(17); draw(L); g = L.geometry(); if (shade) { const p = g.attributes.position, q = g.attributes.color, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { const k = shade(v.fromBufferAttribute(p, i)); q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); } } g.userData.shared = true; made.set(key, g); } return g; };
/** rings of points from the bottom up, closed round */
function tube(L: Lump, rings: THREE.Vector3[][], color: string, k = 1) { const n = rings[0].length; c.set(color).multiplyScalar(k); for (let j = 1; j < rings.length; j++) for (let i = 0; i < n; i++) { const q = (i + 1) % n; L.quad(rings[j - 1][i], rings[j - 1][q], rings[j][q], rings[j][i], c); } }
const ring = (x: number, y: number, z: number, rx: number, rz: number, n = 8, turn = 0.5) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * T; return new THREE.Vector3(x + Math.sin(a) * rx, y, z + Math.cos(a) * rz); });
const soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, near = (v: number, at: number, w: number) => Math.max(0, 1 - Math.abs(v - at) / w);
/** the shirt and the seat of the trousers */
export const trunk = () => keep('trunk', (L) => {
  const rows = [[0.3, 0.026], [0.33, 0.028], [0.43, 0.02], [0.53, 0.014], [0.6, 0.012], [0.665, 0.012], [0.72, 0.011], [0.77, 0.007], [0.815, -0.03], [0.835, -0.07]].map(([y, o]) => Array.from({ length: 16 }, (_, i) => fit(skinAt(((i + 0.5) / 16) * T, y, o) as THREE.Vector3)));
  tube(L, rows, WHITE);
  // across the shoulders, into the tops of both sleeves and a little inside them: no crease between the chest and an arm
  tube(L, [[-0.215, 0.718, 0.074, 0.084], [-0.16, 0.738, 0.08, 0.104], [-0.1, 0.752, 0.084, 0.122], [0.1, 0.752, 0.084, 0.122], [0.16, 0.738, 0.08, 0.104], [0.215, 0.718, 0.074, 0.084]].map(([x, y, ry, rz]) => Array.from({ length: 12 }, (_, i) => { const a = ((i + 0.5) / 12) * T; return new THREE.Vector3(x, y + Math.cos(a) * ry, Math.sin(a) * rz); })), WHITE);
  const low = rows[0], up = low.map((v) => v.clone().multiplyScalar(0.8).setY(v.y + 0.03)); tube(L, [up, low], WHITE, 0.55); // the hem has an inside
  tube(L, [ring(0, 0.335, 0, 0.11, 0.095, 12), ring(0, 0.365, 0, 0.168, 0.136, 12), ring(0, 0.46, 0, 0.166, 0.134, 12)], BLACK); const b = ring(0, 0.335, 0, 0.11, 0.095, 12), o = new THREE.Vector3(0, 0.33, 0); b.forEach((v, i) => L.tri(b[(i + 1) % 12], v, o, c.set(BLACK).multiplyScalar(0.6)));
}, (v) => { const chin = v.z > 0 ? soft(0.6, 0.77, v.y) * soft(0.2, 0.1, Math.abs(v.x)) * 0.6 : 0, side = soft(0.13, 0.2, Math.abs(v.x)) * soft(0.7, 0.56, v.y) * 0.26; return 1 - Math.max(chin, side); });
/** one trouser leg, hanging from the hip (0, 0, 0) */
export const leg = () => keep('leg', (L) => {
  const Y = (y: number) => y - LEG, rows = [ring(0, Y(0.118), 0.004, 0.083, 0.092), ring(0, Y(0.2), 0.002, 0.085, 0.092), ring(0, Y(0.3), 0.004, 0.092, 0.1), ring(0, Y(0.385), 0, 0.093, 0.105), ring(0, Y(0.44), 0, 0.07, 0.08)];
  tube(L, rows, BLACK, 1.2); const o = new THREE.Vector3(0, Y(0.12), 0); rows[0].forEach((v, i) => L.tri(rows[0][(i + 1) % 8], v, o, c.set(BLACK).multiplyScalar(0.5)));
});
/** a sleeve over a round shoulder, hanging straight down from (0, 0, 0); s = which side is out */
export const sleeve = (s: number) => keep('sleeve' + s, (L) => {
  const at = (y: number, rx: number, rz: number, x = 0) => ring(x * s, y, 0, rx, rz), rows = [at(-0.2, 0.079, 0.085), at(-0.1, 0.078, 0.088), at(-0.01, 0.082, 0.093), at(0.042, 0.07, 0.082, -0.004), at(0.074, 0.038, 0.048, -0.01)];  tube(L, rows, WHITE); const top = rows[4], tip = new THREE.Vector3(-0.012 * s, 0.085, 0); top.forEach((v, i) => L.tri(v, top[(i + 1) % 8], tip, c.set(WHITE)));
  const low = rows[0], o = new THREE.Vector3(0, -0.165, 0); low.forEach((v, i) => L.tri(low[(i + 1) % 8], v, o, c.set(WHITE).multiplyScalar(0.55)));
}, (v) => 1 - soft(0.02, 0.07, -v.x * s) * near(v.y, -0.13, 0.1) * 0.2);
/** the bare arm out of it, down to the wrist */
export const forearm = (skin: string, len: number) => keep(['arm', skin, len].join(), (L) => {
  const tone = '#' + skinTone(skin, '#efd6c1').getHexString(); tube(L, [ring(0, -len - 0.012, 0, 0.04, 0.044), ring(0, -len * 0.84, 0, 0.044, 0.048), ring(0, -len * 0.7, 0, 0.055, 0.057), ring(0, -0.2, 0, 0.056, 0.058), ring(0, -0.15, 0, 0.056, 0.058)], tone);
}, (v) => 1 - near(v.y, -0.18, 0.09) * 0.35);
