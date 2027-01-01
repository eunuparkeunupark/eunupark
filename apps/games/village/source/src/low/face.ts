// The Village face, after the design sheet: rounded skull, tapered jaw, black brows, round black eyes, long nose.
// A long, narrow head (deep front to back) with a clean, friendly look. Half of it is a list of landmarks, joined
// into triangles (Delaunay, seen from the front), mirrored, then subdivided (Loop) so the surface is smooth.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLAT, Lump } from './kit';

/** head-local: eye line = y 0, +z = forward */
export const HEAD = { eyeY: 1.264, top: 0.45, half: 0.3, chin: -0.493, front: 0.315, back: 0.45, eyeX: 0.15, eyeR: 0.074 };
const SKIN = new THREE.Color('#faf6f0'), SHADE = new THREE.Color('#d9cbc0'), BLUSH = new THREE.Color('#f3b9ab');
const NARROW = HEAD.half / 0.345;

/** round edges, keep real corners */
export const soft = (L: Lump, crease = 0.9, cast = true) => {
  const m = new THREE.Mesh(toCreasedNormals(L.geometry(), crease), FLAT); m.castShadow = cast; m.receiveShadow = true; return m;
};

// x, y, z, shade (+ = hollow, - = blush)
const MID: number[][] = [
  [0, .4, .17], [0, .325, .27], [0, .23, .315], [0, .15, .328], [0, .085, .33], [0, .01, .352], [0, -.085, .392], [0, -.16, .442], [0, -.205, .42, .08],
  [0, -.24, .362, .35], [0, -.295, .342], [0, -.34, .366], [0, -.373, .342, .2], [0, -.408, .364], [0, -.438, .326, .1], [0, -.468, .356],
];
const FACE: number[][] = [
  // nose
  [.034, .07, .318], [.03, -.015, .34], [.033, -.095, .374], [.042, -.16, .408], [.064, -.182, .36], [.058, -.218, .345, .12], [.03, -.226, .37, .3], [.07, .03, .288, .1], [.068, -.06, .31], [.08, -.13, .324],
  // brow
  [.066, .16, .325], [.07, .1, .312, .05], [.16, .178, .32], [.16, .11, .31, .05], [.255, .17, .268], [.268, .105, .256], [.312, .13, .165],
  // eye socket
  [.088, -.005, .285, .15], [.122, .066, .285, .15], [.178, .088, .288, .15], [.242, .062, .256, .12], [.272, -.005, .228, .1], [.244, -.066, .256, .05], [.178, -.092, .282, .05], [.118, -.066, .286, .08], [.178, 0, .24, .3],
  // cheeks: full and round
  [.115, -.12, .312, -.05], [.175, -.14, .313, -.35], [.24, -.122, .28, -.35], [.295, -.09, .205], [.33, -.055, .105], [.135, -.2, .312, -.15], [.2, -.215, .28, -.3], [.262, -.2, .2], [.092, -.245, .326], [.138, -.3, .296], [.196, -.31, .238], [.244, -.295, .15],
  // lips
  [.05, -.296, .336], [.05, -.337, .36], [.062, -.373, .33, .2], [.122, -.368, .296, .12], [.112, -.337, .31], [.062, -.405, .35], [.108, -.405, .31], [.058, -.438, .318, .1], [.165, -.385, .256],
  // chin and jaw
  [.07, -.468, .344], [.138, -.455, .284], [.19, -.43, .205], [.208, -.465, .115],
  // forehead and temple
  [.095, .245, .31], [.095, .345, .24], [.1, .41, .13], [.19, .25, .278], [.19, .34, .188], [.268, .225, .208], [.258, .315, .105], [.318, .2, .105],
];
/** the outline from the front: round top, straight sides, tapered jaw (z 0) */
const RIM: [number, number][] = [
  [0, .45], [.085, .445], [.18, .416], [.262, .36], [.32, .272], [.345, .166], [.348, .05], [.342, -.07], [.308, -.21], [.266, -.35], [.212, -.484], [.11, -.5], [0, -.503],
];

type P2 = [number, number];
type Mesh = { p: THREE.Vector3[]; c: THREE.Color[]; f: [number, number, number][] };
/** plain Bowyer-Watson; a few dozen points, run once */
function delaunay(pts: P2[]): [number, number, number][] {
  const n = pts.length, all: P2[] = [...pts, [-50, -50], [50, -50], [0, 80]];
  let tris: [number, number, number][] = [[n, n + 1, n + 2]];
  const inCircle = ([a, b, c]: number[], p: P2) => {
    const ax = all[a][0] - p[0], ay = all[a][1] - p[1], bx = all[b][0] - p[0], by = all[b][1] - p[1], cx = all[c][0] - p[0], cy = all[c][1] - p[1];
    return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0;
  };
  for (let i = 0; i < n; i++) {
    const bad = tris.filter((t) => inCircle(t, all[i])), edge = new Map<string, [number, number]>();
    for (const t of bad) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (!edge.delete(b + ',' + a)) edge.set(a + ',' + b, [a, b]); }
    tris = tris.filter((t) => !bad.includes(t)); for (const [a, b] of edge.values()) tris.push([a, b, i]);
  }
  return tris.filter((t) => t.every((v) => v < n));
}

/** one round of Loop subdivision of a closed mesh (positions and colours) */
function refine(m: Mesh): Mesh {
  const mid = new Map<string, { a: number; b: number; far: number[]; id: number }>(), near = m.p.map(() => new Set<number>());
  for (const t of m.f) for (let k = 0; k < 3; k++) {
    const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) + ',' + Math.max(a, b); let e = mid.get(key); if (!e) mid.set(key, (e = { a, b, far: [], id: 0 })); e.far.push(t[(k + 2) % 3]); near[a].add(b); near[b].add(a);
  }
  const p: THREE.Vector3[] = m.p.map((v, i) => {
    const n = near[i].size, w = n === 3 ? 3 / 16 : 3 / (8 * n), o = v.clone().multiplyScalar(1 - n * w); for (const j of near[i]) o.addScaledVector(m.p[j], w); return o;
  }), c = m.c.map((v) => v.clone());
  for (const e of mid.values()) {
    const v = m.p[e.a].clone().add(m.p[e.b]), k = m.c[e.a].clone().lerp(m.c[e.b], 0.5);
    if (e.far.length === 2) v.multiplyScalar(3 / 8).addScaledVector(m.p[e.far[0]], 1 / 8).addScaledVector(m.p[e.far[1]], 1 / 8); else v.multiplyScalar(0.5);
    e.id = p.push(v) - 1; c.push(k);
  }
  const at = (a: number, b: number) => mid.get(Math.min(a, b) + ',' + Math.max(a, b))!.id;
  return { p, c, f: m.f.flatMap(([a, b, d]): [number, number, number][] => { const x = at(a, b), y = at(b, d), z = at(d, a); return [[a, x, z], [x, b, y], [z, y, d], [x, y, z]]; }) };
}

/** irons out the back of the head, where the rows meet in one point; the face keeps its shape */
function calm(m: Mesh) {
  const near = m.p.map(() => new Set<number>()); for (const [a, b, d] of m.f) { near[a].add(b).add(d); near[b].add(a).add(d); near[d].add(a).add(b); }
  for (let n = 0; n < 24; n++) m.p = m.p.map((v, i) => {
    const k = Math.min(1, Math.max(0, (-0.02 - v.z) / 0.1)) * 0.6; if (!k) return v;
    const o = new THREE.Vector3(); for (const j of near[i]) o.add(m.p[j]); return o.divideScalar(near[i].size).sub(v).multiplyScalar(k).add(v);
  });
}

let skull: THREE.BufferGeometry | null = null;
/** the bare head (shared by everyone) */
export function headMesh() {
  if (!skull) {
    const rim = RIM.map(([x, y]) => [x, y, 0, 0]), pts = [...rim, ...MID, ...FACE];
    // straight runs bulge a hair so they stay on the outline while triangulating
    const flat = pts.map(([x, y], i): P2 => (i > 0 && i < rim.length - 1 ? [x * (1 + 1e-3 * (1 - y * y)), y] : x === 0 ? [-1e-3 * (1 - (y / 0.51) ** 2), y] : [x, y]));
    const m: Mesh = { p: [], c: [], f: [] }, seen = new Map<string, number>();
    const vert = (q: number[], s: number) => {
      const x = q[0] * s * NARROW, key = [x, q[1], q[2]].map((v) => Math.round(v * 5000)).join(); let i = seen.get(key);
      if (i === undefined) { const k = q[3] ?? 0; seen.set(key, (i = m.p.push(new THREE.Vector3(x, q[1], q[2])) - 1)); m.c.push(SKIN.clone().lerp(k < 0 ? BLUSH : SHADE, Math.abs(k))); }
      return i;
    };
    const face = (a: number[], b: number[], d: number[]) => {
      for (const s of [1, -1]) { const t: [number, number, number] = [vert(a, s), vert(s > 0 ? b : d, s), vert(s > 0 ? d : b, s)]; if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) m.f.push(t); }
    };
    for (const [a, b, d] of delaunay(flat)) face(pts[a], pts[b], pts[d]);
    // the long back of the head; the nape curves in under it
    const rows = [0, 0.28, 0.58, 0.88, 1.2, Math.PI / 2], mid = 0.04;
    const at = (p: P2, t: number) => { const k = t > 1.5 ? 0 : Math.pow(Math.cos(t), 0.56), y = p[1] - mid; return [p[0] * k, mid + y * (y < 0 ? k * (1 - 0.24 * Math.sin(t)) : k), -HEAD.back * Math.sin(t), 0]; };
    for (let r = 1; r < rows.length; r++) for (let i = 1; i < RIM.length; i++) {
      const a = at(RIM[i - 1], rows[r - 1]), b = at(RIM[i], rows[r - 1]), d = at(RIM[i - 1], rows[r]), e = at(RIM[i], rows[r]);
      if (r === rows.length - 1) face(a, b, d); else if ((r + i) % 2) { face(a, b, d); face(b, e, d); } else { face(a, b, e); face(a, e, d); }
    }
    const s = refine(refine(m)); calm(s); const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.p.flatMap((v) => [v.x, v.y, v.z]), 3)).setAttribute('color', new THREE.Float32BufferAttribute(s.c.flatMap((v) => [v.r, v.g, v.b]), 3)).setIndex(s.f.flat()); g.computeVertexNormals();
    // even out the shading behind the ears as well
    const N = g.attributes.normal, near = s.p.map(() => new Set<number>()); for (const [a, b, d] of s.f) { near[a].add(b).add(d); near[b].add(a).add(d); near[d].add(a).add(b); }
    let ns = s.p.map((_, i) => new THREE.Vector3().fromBufferAttribute(N, i));
    for (let n = 0; n < 14; n++) ns = ns.map((v, i) => { const k = Math.min(1, Math.max(0, (-0.06 - s.p[i].z) / 0.12)); if (!k) return v; const o = new THREE.Vector3(); for (const j of near[i]) o.add(ns[j]); return o.normalize().lerp(v, 1 - k * 0.8).normalize(); });
    ns.forEach((v, i) => N.setXYZ(i, v.x, v.y, v.z));
    skull = g; skull.userData.shared = true;
  }
  const mesh = new THREE.Mesh(skull, FLAT); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}

/** a soft bar that follows the face: sections of [x, y, z, half height] */
function bar(L: Lump, sec: number[][], out: number, color: string, flip = 1) {
  const curve = new THREE.CatmullRomCurve3(sec.map(([x, y, z]) => new THREE.Vector3(x * flip, y, z))), high = new THREE.CatmullRomCurve3(sec.map((s, i) => new THREE.Vector3(i, s[3], 0))), n = 16, k = 8, c = new THREE.Color(color), v = new THREE.Vector3(), rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= n; i++) { curve.getPoint(i / n, v); const h = high.getPoint(i / n).y; rows.push(Array.from({ length: k }, (_, j) => { const a = (j / k) * Math.PI * 2; return new THREE.Vector3(v.x, v.y + Math.cos(a) * h, v.z + Math.sin(a) * out); })); }
  const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => (flip > 0 ? L.tri(a, d, b, c) : L.tri(a, b, d, c));
  for (let i = 1; i <= n; i++) for (let j = 0; j < k; j++) { const a = rows[i - 1][j], b = rows[i][j], d = rows[i - 1][(j + 1) % k], e = rows[i][(j + 1) % k]; tri(a, b, d); tri(b, e, d); }
  for (const [r, s] of [[rows[0], 1], [rows[n], -1]] as const) for (let j = 1; j < k - 1; j++) { if (s > 0) tri(r[0], r[j], r[j + 1]); else tri(r[0], r[j + 1], r[j]); }
}
export function features() {
  const L = new Lump(3);
  for (const s of [1, -1]) bar(L, [[.06, .134, .316, .011], [.1, .146, .32, .018], [.155, .155, .309, .018], [.207, .148, .276, .013], [.243, .128, .232, .005]], 0.02, '#1b1a1d', s);
  bar(L, [[-.1, -.361, .288, .004], [-.056, -.372, .332, .009], [0, -.377, .35, .01], [.056, -.372, .332, .009], [.1, -.361, .288, .004]], 0.014, '#2a2022'); // a small smile
  return soft(L, 1.3);
}
/** level with the eyes and the nose; left off under hair that covers them */
export function ears() {
  const L = new Lump(4);
  for (const s of [1, -1]) L.ico(1, 3, '#f6efe7', { at: [s * (HEAD.half + 0.012), -0.045, -0.06], rot: [0.12, s * 0.35, 0], s: [0.026, 0.088, 0.056], tint: 0 }).ico(1, 2, '#e6d3c6', { at: [s * (HEAD.half + 0.033), -0.04, -0.05], rot: [0.12, s * 0.35, 0], s: [0.012, 0.055, 0.03], tint: 0 });
  return soft(L, 1.3);
}
/** one eye: a glossy black ball with a lid that closes over it */
export function makeEye(s: number) {
  const g = new THREE.Group(), lid = new THREE.Group(), r = HEAD.eyeR; g.position.set(s * HEAD.eyeX, 0.002, 0.257);
  g.add(soft(new Lump(5).ico(r, 4, '#17161a', { tint: 0 }).ico(r * 0.27, 2, '#ffffff', { at: [-r * 0.3, r * 0.34, r * 0.84], s: [1, 1, 0.3], tint: 0 }).ico(r * 0.13, 2, '#c9ced6', { at: [r * 0.34, -r * 0.34, r * 0.85], s: [1, 1, 0.3], tint: 0 }), 1.2, false));
  lid.add(soft(new Lump(6).add(new THREE.SphereGeometry(r * 1.1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), '#f1e9e0', { tint: 0 }), 1.2, false)); g.add(lid);
  return { g, lid };
}
export const LID_OPEN = -0.98;

/** hair and hats are modelled on a ball of radius `R`; this wraps them onto the real skull */
export const wrap = (R: number) => (v: THREE.Vector3) => {
  const k = v.length() / R; if (k < 1e-4) return;
  const x = v.x / (R * k), y = v.y / (R * k), z = v.z / (R * k), n = 2.5;
  const t = Math.pow(Math.abs(x / HEAD.half) ** n + Math.abs(y / HEAD.top) ** n + Math.abs(z / (z > 0 ? HEAD.front : HEAD.back)) ** n, -1 / n);
  v.set(x * t * k, y * t * k, z * t * k);
};
