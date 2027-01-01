// The body under EP World's face: four heads tall, broad shoulders, a white T-shirt above and black trousers below.
// One closed skin, bent at the joints (a SkinnedMesh): the sleeves grow out of the shirt's armholes and the arms run through the elbow, so nothing hangs beside the body.
// One plain colour per facet. Units are metres, standing at the origin with the arms hanging.
import * as THREE from 'three';
import { skinTone } from '../../../../../world/js/low/face.js';
import { FLAT, rng } from './kit';

/** heights and lengths: hips, shoulder joint, head (its eye line), thigh, shin, upper arm, forearm */
export const HIP = 0.86, SHOULDER: [number, number] = [0.3, 1.268], HEAD_AT = 1.735, HEAD_K = 0.6, THIGH = 0.4, SHIN = 0.38, UPPER = 0.3, FORE = 0.27, STANCE = 0.118;
const TEE = '#ffffff', HEM = '#e4e4e0', PANTS = '#1d1d21';
/** joints, in the order makeBody() wants them */
const WAIST = 0, CHEST = 1, ARM = [2, 3], ELBOW = [4, 5], LEG = [6, 7], KNEE = [8, 9];

/** a corner: where it is, and how far it follows joint b instead of joint a */
interface Dot { p: THREE.Vector3; a: number; b: number; k: number }
const dot = (x: number, y: number, z: number, a: number, b = a, k = 0): Dot => ({ p: new THREE.Vector3(x, y, z), a, b, k });

class Skin {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = []; wgt: number[] = []; r = rng(5);
  private n = new THREE.Vector3(); private e = new THREE.Vector3(); private c = new THREE.Color();
  tri(a: Dot, b: Dot, d: Dot, color: string, k = 1, tint = 0.05) {
    this.n.subVectors(d.p, b.p).cross(this.e.subVectors(a.p, b.p)); if (this.n.lengthSq() < 1e-14) return; this.n.normalize(); this.c.set(color).multiplyScalar(k * (1 + (this.r() * 2 - 1) * tint));
    for (const q of [a, b, d]) { this.pos.push(q.p.x, q.p.y, q.p.z); this.nor.push(this.n.x, this.n.y, this.n.z); this.col.push(this.c.r, this.c.g, this.c.b); this.idx.push(q.a, q.b, 0, 0); this.wgt.push(1 - q.k, q.k, 0, 0); }
  }
  /** between two loops (same count, the same way round). out = the side facets look to, told from the middle of the loops */
  band(A: Dot[], B: Dot[], color: string, { k = 1, tint = 0.05, skip = (_: number): boolean => false } = {}) {
    const n = A.length, mid = new THREE.Vector3(); for (const q of [...A, ...B]) mid.add(q.p); mid.divideScalar(n * 2);
    const side = (a: Dot, b: Dot, d: Dot) => this.n.subVectors(b.p, a.p).cross(this.e.subVectors(d.p, a.p)).dot(this.e.copy(a.p).add(b.p).add(d.p).divideScalar(3).sub(mid));
    let s = 0; for (let i = 0; i < n; i++) s += side(A[i], A[(i + 1) % n], B[i]); const put = (a: Dot, b: Dot, d: Dot) => (s > 0 ? this.tri(a, b, d, color, k, tint) : this.tri(a, d, b, color, k, tint));
    for (let i = 0; i < n; i++) { if (skip(i)) continue; const j = (i + 1) % n; if (i % 2) { put(A[i], A[j], B[i]); put(A[j], B[j], B[i]); } else { put(A[i], A[j], B[j]); put(A[i], B[j], B[i]); } }
  }
  /** close a loop: toward = where the lid looks */
  lid(A: Dot[], toward: THREE.Vector3, color: string, k = 0.85) {
    for (let i = 1; i < A.length - 1; i++) { const ok = this.n.subVectors(A[i].p, A[0].p).cross(this.e.subVectors(A[i + 1].p, A[0].p)).dot(toward) > 0; if (ok) this.tri(A[0], A[i], A[i + 1], color, k, 0.02); else this.tri(A[0], A[i + 1], A[i], color, k, 0.02); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.idx, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.wgt, 4)); g.userData.shared = true; return g;
  }
}
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
/** the outline of the trunk, as parts of its half width and half depth; 2-3 and 8-9 are the flanks, where the armholes are */
const LINE = [[0.3, 1], [0.74, 0.9], [1, 0.52], [1, -0.52], [0.74, -0.9], [0.3, -1], [-0.3, -1], [-0.74, -0.9], [-1, -0.52], [-1, 0.52], [-0.74, 0.9], [-0.3, 1]];
/** shirt rings [y, half width, half depth, z]; the armholes are between the 5th and the 8th */
const TRUNK: [number, number, number, number][] = [[0.815, 0.229, 0.162, 0], [0.9, 0.206, 0.144, 0], [0.99, 0.202, 0.14, 0.004], [1.08, 0.224, 0.15, 0.01], [1.155, 0.252, 0.158, 0.012], [1.215, 0.264, 0.156, 0.008], [1.28, 0.262, 0.138, 0], [1.33, 0.238, 0.112, -0.008], [1.372, 0.15, 0.1, -0.012], [1.4, 0.094, 0.092, -0.01]];
const around = (x: number, y: number, z: number, rx: number, rz: number, n: number, a: number, b = a, k = 0, sq = 0.88) => Array.from({ length: n }, (_, i) => { const t = ((i + 0.5) / n) * Math.PI * 2, pw = (v: number) => Math.sign(v) * Math.abs(v) ** sq; return dot(x + pw(Math.sin(t)) * rx, y, z + pw(Math.cos(t)) * rz, a, b, k); });

function arm(S: Skin, i: number, flesh: string, hole: Dot[] | null) {
  const s = i ? 1 : -1, sy = SHOULDER[1], ax = SHOULDER[0] + 0.012;
  // a sleeve ring: its inner and outer corner, seen from the front, and its half depth; eight corners that follow the armhole round
  const ring = (inn: [number, number], out: [number, number], d: number, k: number) => [[-1, 0.5], [-1, -0.5], [-0.45, -0.95], [0.4, -0.95], [1, -0.48], [1, 0.48], [0.4, 0.95], [-0.45, 0.95]].map(([u, v]) => { const t = (u + 1) / 2; return dot(s * (inn[0] + (out[0] - inn[0]) * t), inn[1] + (out[1] - inn[1]) * t, v * d, CHEST, ARM[i], k); });
  const rings = [ring([0.25, 1.14], [0.335, 1.318], 0.098, 0.6), ring([0.25, 1.105], [0.379, 1.235], 0.097, 0.92), ring([0.249, 1.07], [0.383, 1.14], 0.088, 1), ring([0.247, 1.045], [0.382, 1.045], 0.084, 1)];
  if (hole) S.band(hole, rings[0], TEE); else S.lid(rings[0], UP, TEE, 1);
  for (let j = 1; j < rings.length; j++) S.band(rings[j - 1], rings[j], TEE);
  const hem = ring([0.246, 1.024], [0.383, 1.024], 0.085, 1); S.band(rings[3], hem, HEM, { tint: 0.02 }); S.lid(hem, DOWN, HEM, 0.7);
  // one tube from under the sleeve to the wrist, bending softly at the elbow
  const ey = sy - UPPER, T = ([[1.06, 0.054, 0.066, 0], [1.0, 0.055, 0.066, 0], [ey + 0.045, 0.048, 0.056, 0.15], [ey, 0.047, 0.055, 0.5], [ey - 0.045, 0.051, 0.058, 0.85], [ey - 0.1, 0.052, 0.058, 1], [ey - 0.2, 0.041, 0.046, 1], [ey - FORE, 0.034, 0.041, 1]] as const).map(([y, rx, rz, k]) => around(s * ax, y, 0, rx, rz, 8, ARM[i], ELBOW[i], k));
  for (let j = 1; j < T.length; j++) S.band(T[j - 1], T[j], flesh, { tint: 0.03 }); S.lid(T[T.length - 1], DOWN, flesh);
}
function trunk(S: Skin, flesh: string) {
  const R = TRUNK.map(([y, w, d, z], j) => LINE.map(([x, v]) => dot(x * w, y, z + v * d, CHEST, WAIST, [0.7, 0.45, 0.15][j] ?? 0))); // the hem goes with the hips
  for (let j = 1; j < R.length; j++) S.band(R[j - 1], R[j], TEE, { skip: (i) => j > 4 && j < 8 && (i === 2 || i === 8) });
  for (const i of [0, 1]) { // round the armhole: up the back, over the shoulder, down the front (the order of a sleeve ring)
    const [f, b] = i ? [2, 3] : [9, 8], hole = [R[4][f], R[4][b], R[5][b], R[6][b], R[7][b], R[7][f], R[6][f], R[5][f]]; for (const q of hole) { q.a = CHEST; q.b = ARM[i]; q.k = 0.22; } arm(S, i, flesh, hole);
  }
  const hem = LINE.map(([x, v]) => dot(x * 0.233, 0.8, v * 0.166, CHEST, WAIST, 0.7)); S.band(R[0], hem, HEM, { tint: 0.02 }); S.lid(hem, DOWN, HEM, 0.6);
  const col = around(0, 1.418, -0.008, 0.088, 0.086, 12, CHEST, CHEST, 0, 0.95); S.band(R[R.length - 1], col, HEM, { tint: 0.02 }); S.lid(col, UP, HEM, 0.8);
  const N = ([[1.36, 0.072, 0.072, -0.012], [1.45, 0.066, 0.066, -0.004], [1.53, 0.066, 0.068, 0.004]] as const).map(([y, rx, rz, z]) => around(0, y, z, rx, rz, 8, CHEST)); for (let j = 1; j < N.length; j++) S.band(N[j - 1], N[j], flesh, { tint: 0.03 });
  // trousers: the seat stays with the hips, a leg runs through the knee
  const H = ([[0.835, 0.11, 0.07], [0.805, 0.196, 0.126], [0.77, 0.203, 0.137], [0.715, 0.15, 0.115]] as const).map(([y, w, d]) => LINE.map(([x, v]) => dot(x * w, y, v * d, WAIST))); for (let j = 1; j < H.length; j++) S.band(H[j - 1], H[j], PANTS); S.lid(H[3], DOWN, PANTS);
  for (const i of [0, 1]) {
    const x = (i ? 1 : -1) * STANCE, top = HIP - 0.03, ky = top - THIGH, L = ([[top - 0.01, 0.055, 0.07, 0], [0.75, 0.088, 0.112, 0], [0.64, 0.096, 0.112, 0], [ky + 0.07, 0.084, 0.096, 0.08], [ky, 0.079, 0.092, 0.5], [ky - 0.07, 0.08, 0.093, 0.92], [ky - 0.17, 0.077, 0.088, 1], [ky - 0.3, 0.068, 0.078, 1], [ky - 0.335, 0.073, 0.085, 1]] as const).map(([y, rx, rz, k]) => around(x, y, 0.002, rx, rz, 8, LEG[i], KNEE[i], k));
    for (let j = 1; j < L.length; j++) S.band(L[j - 1], L[j], PANTS); S.lid(L[L.length - 1], DOWN, PANTS);
  }
}
const GEO = new Map<string, { all: THREE.BufferGeometry; arms: THREE.BufferGeometry }>();
/** the body in this skin colour, and the arms alone for when I look out of my own eyes: kept, never thrown away */
export function bodyIn(skin: string) {
  let g = GEO.get(skin); if (g) return g; const flesh = '#' + (skinTone(skin, '#efd6c1') as THREE.Color).getHexString(), A = new Skin(), B = new Skin();
  trunk(A, flesh); arm(B, 0, flesh, null); arm(B, 1, flesh, null); g = { all: A.geometry(), arms: B.geometry() }; GEO.set(skin, g); return g;
}
const CLOTH = FLAT.clone();
/** root has to stand at the origin, unturned, with every joint at rest */
export function makeBody(root: THREE.Object3D, j: { waist: THREE.Object3D; body: THREE.Object3D; arms: THREE.Object3D[]; elbows: THREE.Object3D[]; feet: THREE.Object3D[]; knees: THREE.Object3D[] }) {
  const m = new THREE.SkinnedMesh(bodyIn('#f3dcc8').all, CLOTH); m.castShadow = m.receiveShadow = true; root.add(m); root.updateMatrixWorld(true);
  m.bind(new THREE.Skeleton([j.waist, j.body, ...j.arms, ...j.elbows, ...j.feet, ...j.knees] as THREE.Bone[])); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2); return m;
}
