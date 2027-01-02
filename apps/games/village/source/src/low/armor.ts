// The carpenter's leather armour: a vest in the colours of the animal it came from, with something of that animal on it. Only worn over the white T-shirt once you have made it.
import * as THREE from 'three';
import { patch, skinAt } from '../../../../../world/js/low/wear.js';
import { loft } from './animals';
import { FLAT, Lump } from './kit';
import { BEASTS, type Species } from './species';

const BELT = '#5c3a24', GOLD = '#f4c542', T = Math.PI * 2;
const both = (f: (s: number) => void) => { f(-1); f(1); };
/** a feathered wing held upright, out to +x from its root */
const wing = (L: Lump, a: string, b: string, k: number) => {
  const sheet = (pts: [number, number][], z: number, c: string) => { const C = new THREE.Color(c), D = C.clone().multiplyScalar(0.8), F = pts.map(([x, y]) => new THREE.Vector3(x * k, y * k, z)), G = pts.map(([x, y]) => new THREE.Vector3(x * k, y * k, z - 0.022)); for (let i = 1; i < pts.length - 1; i++) { L.face(F[0], F[i], F[i + 1], C); L.face(G[0], G[i + 1], G[i], D); } pts.forEach((_, i) => { const j = (i + 1) % pts.length; L.face(F[i], G[i], G[j], D).face(F[i], G[j], F[j], D); }); };
  for (let i = 0; i < 5; i++) { const x = 0.16 + i * 0.145, d = -0.3 - 0.05 * (2 - Math.abs(i - 2)); sheet([[x - 0.1, 0.02], [x - 0.02, d], [x + 0.08, d + 0.05], [x + 0.13, 0.08]], -0.012 - i * 0.004, i > 2 ? b : a); }
  sheet([[0, -0.1], [0.3, -0.13], [0.72, 0.0], [0.86, 0.14], [0.5, 0.17], [0.15, 0.12], [0, 0.07]], 0.016, a);
};
function vest(L: Lump, k: Species) {
  const [a, b] = BEASTS[k].hide, dark = '#' + new THREE.Color(a).multiplyScalar(0.72).getHexString(), on = (at: number, y: number, out: number) => { const v = skinAt(at, y, out) as THREE.Vector3; return [v.x, v.y, v.z] as [number, number, number]; }, dot = (at: number, y: number, r: number, c: string) => L.ico(r, 0, c, { at: on(at, y, 0.047), s: [1, 1, Math.abs(Math.cos(at)) > 0.7 ? 0.4 : 1], tint: 0.04 });
  for (let i = 0; i < 9; i++) patch(L, (i / 9) * T + 0.03, ((i + 1) / 9) * T - 0.03, 0.2 + (i % 2) * 0.018, 0.38, 0.05, i % 2 ? dark : a, { cols: 2, base: 0 }); // the skirt: strips
  patch(L, 0, T, 0.38, 0.76, 0.056, a, { cols: 16, rows: 2, base: 0 }); patch(L, -0.68, 0.68, 0.44, 0.7, 0.068, b, { cols: 4, rows: 2, base: 0 }); patch(L, 0, T, 0.345, 0.405, 0.074, BELT, { cols: 16, base: 0 });
  const [, by, bz] = on(0, 0.375, 0.078); L.box(0.11, 0.085, 0.03, GOLD, { at: [0, by, bz] }).box(0.05, 0.035, 0.034, BELT, { at: [0, by, bz + 0.002] });
  if (k !== 'frog') both((s) => L.ico(0.115, 1, a, { at: [s * 0.215, 0.765, 0], s: [1, 0.62, 1.08], rot: [0, 0, -s * 0.3], tint: 0.06 }).cyl(0.118, 0.122, 0.022, 8, BELT, { at: [s * 0.218, 0.735, 0], rot: [0, 0, -s * 0.3] }));
  const back = (y: number, out = 0.05) => on(Math.PI, y, out);
  if (k === 'cow') { for (const [q, y, r] of [[2.5, 0.6, 0.1], [3.7, 0.5, 0.085], [1.5, 0.62, 0.075], [4.8, 0.55, 0.08]]) dot(q, y, r, b); both((s) => L.cyl(0, 0.045, 0.17, 6, '#e9dcc0', { at: [s * 0.25, 0.79, 0], rot: [0, 0, -s * 0.55] })); }
  if (k === 'pig') { L.cyl(0.075, 0.08, 0.05, 8, b, { at: [0, by - 0.005, bz + 0.005], rot: [Math.PI / 2, 0, 0] }); both((s) => L.ico(0.014, 0, '#8c4a50', { at: [s * 0.028, by - 0.005, bz + 0.055], tint: 0 })); for (let i = 0; i < 9; i++) { const q = i * 0.95, [, y, z] = back(0.42); L.ico(0.032 - i * 0.0012, 0, b, { at: [Math.sin(q) * 0.055, y + Math.cos(q) * 0.055, z - 0.01 - i * 0.02] }); } }
  if (k === 'sheep') for (let i = 0; i < 15; i++) { const q = (i / 15) * T; L.blob(0.075, 0, 0.16, a, { at: on(q, 0.76, 0.05) }); if (i % 2) L.blob(0.07, 0, 0.16, a, { at: on(q, 0.24, 0.05) }); if (i > 4 && i < 11) L.blob(0.085, 0, 0.16, i % 2 ? a : b, { at: on(q, 0.58, 0.05) }); }
  if (k === 'rabbit') { const [x, y, z] = back(0.34, 0.1); L.blob(0.1, 1, 0.12, '#ffffff', { at: [x, y, z] }); for (let i = 0; i < 11; i++) L.ico(0.06, 0, b, { at: on((i / 11) * T, 0.765, 0.045), s: [1, 0.75, 1] }); }
  if (k === 'chicken' || k === 'duck') { patch(L, 0, T, 0.735, 0.795, 0.075, b, { cols: 14, base: 0 }); const [, y, z] = back(0.34); for (let i = -2; i < 3; i++) L.ico(0.075, 0, k === 'duck' ? '#f4efe4' : a, { at: [i * 0.055, y + 0.06, z - 0.07], rot: [-0.7, 0, i * 0.28], s: [0.4, 1.7, 0.6] }); if (k === 'duck') both((s) => { for (let i = -1; i < 2; i++) L.ico(0.04, 0, '#f0952f', { at: [s * 0.2 + i * 0.03, 0.27, 0.27 - Math.abs(i) * 0.02], rot: [0, 0, i * 0.4], s: [0.6, 1.4, 0.5] }); }); else for (let i = 0; i < 3; i++) L.ico(0.045, 0, b, { at: back(0.68 - i * 0.07, 0.075), s: [0.5, 0.9, 1] }); }
  if (k === 'frog') { for (const [q, y, r] of [[2.6, 0.64, 0.065], [3.5, 0.52, 0.075], [1.6, 0.5, 0.05], [4.6, 0.6, 0.055], [2.9, 0.45, 0.04]]) dot(q, y, r, '#4f9a34'); both((s) => L.ico(0.105, 1, a, { at: [s * 0.225, 0.8, 0.02] }).ico(0.07, 1, '#fff7d6', { at: [s * 0.245, 0.825, 0.065], tint: 0 }).ico(0.042, 0, '#16181d', { at: [s * 0.25, 0.83, 0.115], tint: 0 })); }
  if (k === 'croc') { for (let i = 0; i < 5; i++) { const [, y, z] = back(0.72 - i * 0.09, 0.05); both((s) => L.cyl(0, 0.045, 0.11, 4, '#47632f', { at: [s * 0.055, y, z], rot: [-Math.PI / 2 - 0.15, 0, 0] })); } both((s) => { for (let i = -1; i < 2; i++) L.cyl(0, 0.032, 0.09, 4, '#47632f', { at: [s * 0.23, 0.81, i * 0.065], rot: [i * 0.5, 0, -s * 0.35] }); }); for (let i = -2; i < 3; i++) { const [x, y, z] = on(i * 0.24, 0.72, 0.075); L.cyl(0, 0.02, 0.065, 4, '#fffdf2', { at: [x, y, z], rot: [Math.PI, 0, 0], tint: 0 }); } }
  if (k === 'fox') { const [, y, z] = back(0.33, 0.03); L.at({ at: [0, y, z], rot: [0.55, 0, 0] }, () => { loft(L, [[-0.62, 0.02, 0.015, 0.015], [-0.48, 0, 0.1, 0.1], [-0.25, 0, 0.125, 0.125], [0, 0, 0.045, 0.045]], (_x, _y, q) => (q < -0.4 ? b : a), 7); }); for (let i = 0; i < 9; i++) L.ico(0.062, 0, b, { at: on((i / 9) * T, 0.765, 0.045), s: [1, 0.8, 1] }); }
  if (k === 'bear') { for (let i = 0; i < 13; i++) L.blob(0.085, 0, 0.2, i % 2 ? a : b, { at: on((i / 13) * T, 0.765, 0.055) }); for (let i = -2; i < 3; i++) { const [x, y, z] = on(i * 0.2, 0.66 - (2 - Math.abs(i)) * 0.022, 0.08); L.cyl(0, 0.019, 0.085, 4, '#f6efdf', { at: [x, y, z], rot: [Math.PI, 0, 0], tint: 0 }); } }
}
const WINGS: Partial<Record<Species, number>> = { pigeon: 1, chicken: 0.52 };
const made = new Map<string, THREE.BufferGeometry>(), shape = (key: string, draw: (L: Lump) => void) => { let g = made.get(key); if (!g) { const L = new Lump(27); draw(L); g = L.geometry(); g.userData.shared = true; made.set(key, g); } return g; };
export interface Armor { root: THREE.Group; /** wings beat in the air and lie folded on the ground */ beat(t: number, air: boolean, dt: number): void }
export function makeArmor(k: Species): Armor {
  const root = new THREE.Group(), add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, FLAT); m.castShadow = m.receiveShadow = true; root.add(m); return m; }; add(shape(k, (L) => vest(L, k)));
  const size = WINGS[k], pair = size ? [1, -1].map((s) => { const m = add(shape(`${k}wing${s}`, (L) => wing(L, BEASTS[k].hide[0], k === 'chicken' ? '#e9dcc4' : BEASTS[k].hide[1], size))); m.position.set(s * 0.06, 0.6, -0.235); m.scale.x = s; return m; }) : []; let open = 0;
  // a mirrored mesh is drawn with its faces turned round by three itself
  return { root, beat(t, air, dt) { if (!pair.length) return; open += ((air ? 1 : 0) - open) * Math.min(1, dt * 9); const w = Math.sin(t * (k === 'pigeon' ? 11 : 24)); pair.forEach((m, i) => { const s = i ? -1 : 1; m.rotation.set(-0.15 * open, s * (1.05 * (1 - open) + 0.12 + w * 0.12 * open), s * (-0.35 * (1 - open) + (0.18 + w * 0.5) * open)); }); } };
}
