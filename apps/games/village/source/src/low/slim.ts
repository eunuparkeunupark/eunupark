// The village's own build: short in the trunk, long in the leg, and no wider at the hips than at the chest. EP World's body is a cone down to the floor; its apron and the armour are drawn on that cone, and everything drawn on it goes through here so it still fits ours (body.ts).
import * as THREE from 'three';

/** how far to each side the legs stand, and how high they hang from the body */
export const HIP = 0.108, LEG = 0.44;
const line = (at: number[][], y: number) => { let i = 1; while (i < at.length - 1 && y > at[i][0]) i++; const [a, b] = [at[i - 1], at[i]], k = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * k; };
/** height on the cone -> height on us */
const LIFT = [[0.1, 0.27], [0.3, 0.405], [0.84, 0.845], [1.2, 1.205]];
/** height on the cone -> how much of its width is left */
const WIDE = [[0.14, 0.66], [0.3, 0.7], [0.5, 0.86], [0.66, 1.06], [0.76, 1.06], [0.84, 0.9]], DEEP = [[0.14, 0.7], [0.3, 0.74], [0.5, 0.86], [0.84, 0.94]];
export const fit = (v: THREE.Vector3) => v.set(v.x * line(WIDE, v.y), line(LIFT, v.y), v.z * line(DEEP, v.y));
const done = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>(), V = new THREE.Vector3();
/** the same shape on our build; unit = how big one of our units is in it. Shared, like what it came from */
export function slim(g: THREE.BufferGeometry, unit = 1) {
  let s = done.get(g); if (s) return s; s = g.index ? g.toNonIndexed() : g.clone(); const p = s.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { fit(V.fromBufferAttribute(p, i).divideScalar(unit)).multiplyScalar(unit); p.setXYZ(i, V.x, V.y, V.z); }
  s.computeVertexNormals(); s.computeBoundingSphere(); done.set(g, s); return s;
}
