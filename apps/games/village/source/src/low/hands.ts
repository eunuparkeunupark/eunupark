// Hands with real fingers: one hangs half closed, one is a fist shut round a handle. Village only (EP World keeps its mittens).
import * as THREE from 'three';
import { skinTone } from '../../../../../world/js/low/face.js';
import { HAND } from '../../../../../world/js/low/wear.js';
import { Lump } from './kit';

type P = [number, number, number];
const A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), E = new THREE.Euler();
/** one finger: bones between the joints, a knuckle at each */
function finger(L: Lump, pts: P[], r: number, c: THREE.ColorRepresentation) {
  for (let i = 1; i < pts.length; i++) {
    const k = r * (1 - (i - 1) * 0.05), d = B.set(...pts[i]).sub(A.set(...pts[i - 1])), n = d.length(); E.setFromQuaternion(Q.setFromUnitVectors(UP, d.normalize()));
    L.cyl(k * 0.95, k, n, 5, c, { at: pts[i - 1], rot: [E.x, E.y, E.z], tint: 0.05 }); L.ico(k * 1.02, 0, c, { at: pts[i], tint: 0.04 });
  }
}
/**
 * s = -1 right, 1 left. Shut: the handle runs up (+y) through the middle, the arm comes from behind (-z), knuckles in front, thumb on top.
 * Hanging: fingers down (-y), the palm towards the body. Gloves are rubber ones, with a cuff up the arm.
 */
function draw(L: Lump, s: number, shut: boolean, c: string, glove: boolean) {
  const g = glove ? 1.14 : 1, R = [1, 1.06, 1, 0.86];
  L.at({ s: 1.1 }, () => {
    if (shut) {
      L.ico(1, 1, c, { at: [s * 0.04, -0.002, -0.022], s: [0.04 * g, 0.084, 0.07], tint: 0.03 }).ico(1, 1, c, { at: [s * 0.006, -0.01, -0.052], s: [0.05 * g, 0.066, 0.05], tint: 0.03 });
      for (let i = 0; i < 4; i++) { const y = 0.058 - i * 0.0385, r = 0.0212 * R[i] * g, o = i === 3 ? 0.9 : 1; finger(L, [[s * 0.058, y, 0.018], [s * 0.046 * o, y, 0.064 * o], [-s * 0.004, y - 0.003, 0.083 * o], [-s * 0.05 * o, y - 0.004, 0.054 * o], [-s * 0.053 * o, y - 0.004, 0.008]], r, c); }
      finger(L, [[s * 0.008, 0.052, -0.066], [-s * 0.046, 0.062, -0.042], [-s * 0.072, 0.056, 0.012], [-s * 0.066, 0.046, 0.05]], 0.0255 * g, c);
    } else {
      L.ico(1, 1, c, { at: [0, -0.004, 0], s: [0.042 * g, 0.066, 0.064], tint: 0.03 });
      for (let i = 0; i < 4; i++) { const z = 0.05 - i * 0.034, r = 0.0205 * R[i] * g, l = [0.9, 1, 0.96, 0.78][i]; finger(L, [[s * 0.012, -0.046, z], [s * 0.008, -0.046 - 0.042 * l, z * 1.02], [-s * 0.018, -0.046 - 0.074 * l, z], [-s * 0.046, -0.046 - 0.066 * l, z * 0.96]], r, c); }
      finger(L, [[-s * 0.006, 0.014, 0.05], [-s * 0.022, -0.022, 0.076], [-s * 0.034, -0.062, 0.074]], 0.0245 * g, c);
    }
  });
  if (!glove || shut) return; const d = new THREE.Vector3(s * HAND[0], HAND[1], HAND[2]).normalize().negate(); E.setFromQuaternion(Q.setFromUnitVectors(UP, d)); const rot: P = [E.x, E.y, E.z], at = (k: number): P => [d.x * k, d.y * k, d.z * k];
  L.cyl(0.073, 0.062, 0.12, 8, c, { at: at(0.03), rot, tint: 0.05 }).cyl(0.082, 0.078, 0.028, 8, new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.28), { at: at(0.138), rot, tint: 0.03 });
}
const made = new Map<string, THREE.BufferGeometry>();
/** shared shapes, in the village's own unit */
export function hand(s: number, shut: boolean, skin: string, glove = '') {
  const k = [s, shut, skin, glove].join(); let g = made.get(k);
  if (!g) { const L = new Lump(8); draw(L, s, shut, glove || '#' + skinTone(skin, '#eed5c0').getHexString(), !!glove); g = L.geometry(); made.set(k, g); } return g;
}
