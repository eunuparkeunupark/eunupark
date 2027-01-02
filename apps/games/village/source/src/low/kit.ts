// Low-poly building kit: every solid is flat-shaded, plain-coloured and merged into one mesh (one draw call).
import * as THREE from 'three';

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

/** the one material everything solid uses: colour per facet, no textures */
export const FLAT = new THREE.MeshLambertMaterial({ vertexColors: true });

const cache = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) { g = make(); g = g.index ? g.toNonIndexed() : g; cache.set(key, g); }
  return g;
};
type V3 = [number, number, number];
export interface Put { at?: V3; rot?: V3; s?: number | V3; tint?: number }

const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), M = new THREE.Matrix4();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), AB = new THREE.Vector3();
const matrix = (o: Put) => {
  const s = o.s ?? 1;
  P.set(...(o.at ?? [0, 0, 0])); Q.setFromEuler(E.set(...(o.rot ?? [0, 0, 0])));
  if (typeof s === 'number') S.setScalar(s); else S.set(...s);
  return new THREE.Matrix4().compose(P, Q, S);
};

export class Lump {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  private r: () => number;
  /** bends every corner after it is placed (hair onto a skull) */
  warp: ((v: THREE.Vector3) => void) | null = null;
  constructor(seed = 1) { this.r = rng(seed); }
  /** run f with everything it adds placed at o */
  at(o: Put, f: () => void) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(matrix(o))); f(); this.stack.pop(); return this;
  }
  /** one triangle, counter-clockwise from outside */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) {
    N.subVectors(c, b).cross(AB.subVectors(a, b)).normalize();
    for (const v of [a, b, c]) { this.pos.push(v.x, v.y, v.z); this.nor.push(N.x, N.y, N.z); this.col.push(color.r, color.g, color.b); }
  }
  /** four corners, as EP World's own builder does it (wear.js draws with either) */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  /** the same, but placed like everything else */
  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) { const m = this.stack[this.stack.length - 1]; this.tri(a.clone().applyMatrix4(m), b.clone().applyMatrix4(m), c.clone().applyMatrix4(m), color); return this; }
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation | ((y: number) => THREE.ColorRepresentation), o: Put = {}) {
    M.multiplyMatrices(this.stack[this.stack.length - 1], matrix(o));
    const p = g.attributes.position, tint = o.tint ?? 0.05, c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2);
      c.set(typeof color === 'function' ? color((A.y + B.y + C.y) / 3) : color);
      if (tint) c.multiplyScalar(1 + (this.r() * 2 - 1) * tint);
      for (const v of [A, B, C]) { v.applyMatrix4(M); this.warp?.(v); }
      this.tri(A, B, C, c);
    }
    return this;
  }
  box(w: number, h: number, d: number, color: THREE.ColorRepresentation, o: Put = {}) {
    return this.add(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), color, { ...o, s: [w, h, d] });
  }
  /** cylinder / cone standing on y 0..h */
  cyl(top: number, bottom: number, h: number, seg: number, color: THREE.ColorRepresentation, o: Put = {}) {
    return this.add(geo(`c${top}_${bottom}_${h}_${seg}`, () => new THREE.CylinderGeometry(top, bottom, h, seg).translate(0, h / 2, 0)), color, o);
  }
  ico(r: number, detail: number, color: THREE.ColorRepresentation | ((y: number) => THREE.ColorRepresentation), o: Put = {}) {
    const s = o.s ?? 1, k: V3 = typeof s === 'number' ? [s, s, s] : s;
    return this.add(geo('i' + detail, () => new THREE.IcosahedronGeometry(1, detail)), color, { ...o, s: [k[0] * r, k[1] * r, k[2] * r] });
  }
  /** a lumpy rock / leaf ball: shared corners are pushed in and out together, so it stays closed */
  blob(r: number, detail: number, rough: number, color: THREE.ColorRepresentation | ((y: number) => THREE.ColorRepresentation), o: Put = {}) {
    const g = geo('i' + detail, () => new THREE.IcosahedronGeometry(1, detail)).clone(), p = g.attributes.position, seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      let m = seen.get(k); if (m === undefined) seen.set(k, (m = r * (1 + (this.r() * 2 - 1) * rough)));
      p.setXYZ(i, p.getX(i) * m, p.getY(i) * m, p.getZ(i) * m);
    }
    return this.add(g, color, o);
  }
  /** triangular prism: width w (x), height h, length d (z), standing on y 0 */
  prism(w: number, h: number, d: number, color: THREE.ColorRepresentation, o: Put = {}) {
    return this.add(geo('prism', () => {
      const a = [-.5, 0, .5], b = [.5, 0, .5], c = [0, 1, .5], e = [-.5, 0, -.5], f = [.5, 0, -.5], k = [0, 1, -.5];
      return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(
        [a, b, c, f, e, k, b, f, k, b, k, c, e, a, c, e, c, k, a, e, f, a, f, b].flat(), 3));
    }), color, { ...o, s: [w, h, d] });
  }
  /** corners so far */
  get count() { return this.pos.length / 3; }
  geometry() {
    return new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
      .setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
      .setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
  }
  /** the same triangles as one mesh per square of `cell` metres: what is behind us is skipped, and what is near is drawn first */
  cells(cell: number) {
    const bins = new Map<string, number[]>(), g = new THREE.Group(), P = this.pos, where = new Int32Array((P.length / 9) * 2); g.userData.where = where;
    for (let i = 0; i < P.length; i += 9) { const k = Math.floor((P[i] + P[i + 3] + P[i + 6]) / 3 / cell) + ',' + Math.floor((P[i + 2] + P[i + 5] + P[i + 8]) / 3 / cell); const b = bins.get(k); if (b) b.push(i); else bins.set(k, [i]); }
    const pick = (src: number[], at: number[]) => { const out = new Float32Array(at.length * 9); at.forEach((i, n) => { for (let k = 0; k < 9; k++) out[n * 9 + k] = src[i + k]; }); return new THREE.BufferAttribute(out, 3); };
    for (const at of bins.values()) { at.forEach((i, n) => { where[(i / 9) * 2] = g.children.length; where[(i / 9) * 2 + 1] = n; }); const m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', pick(P, at)).setAttribute('normal', pick(this.nor, at)).setAttribute('color', pick(this.col, at)), FLAT); m.castShadow = m.receiveShadow = true; g.add(m); }
    return g;
  }
  mesh(cast = true, receive = true) {
    const m = new THREE.Mesh(this.geometry(), FLAT);
    m.castShadow = cast; m.receiveShadow = receive; return m;
  }
}

/** take some triangles out of a cells() group; calling what it returns puts them back */
export function pluck(g: THREE.Object3D, tris: number[]) {
  const where = g.userData.where as Int32Array, kept = tris.map((t) => { const at = (g.children[where[t * 2]] as THREE.Mesh).geometry.attributes.position as THREE.BufferAttribute, i = where[t * 2 + 1] * 9; return { at, i, was: (at.array as Float32Array).slice(i, i + 9) }; });
  const write = (f: (k: (typeof kept)[number]) => void) => { for (const k of kept) { f(k); k.at.addUpdateRange(k.i, 9); k.at.needsUpdate = true; } };
  write((k) => (k.at.array as Float32Array).fill(0, k.i, k.i + 9)); return () => write((k) => (k.at.array as Float32Array).set(k.was, k.i));
}
