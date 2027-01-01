// The Village face: a handsome, square-jawed head. Skin is smooth, but the planes that should be crisp are crisp:
// jaw line, chin, cheekbones, brow ridge, bridge of the nose. Narrow hooded eyes under low, straight brows.
// Half of the face is a list of landmarks, joined into triangles (Delaunay, seen from the front), mirrored, then
// subdivided (Loop) with creases along the landmarks that share a letter.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FLAT, Lump } from './kit';

/** head-local: eye line = y 0, +z = forward */
export const HEAD = { eyeY: 1.172, top: 0.4, half: 0.31, chin: -0.4, front: 0.315, back: 0.41, eyeX: 0.152, eyeR: 0.09 };
const SKIN = new THREE.Color('#faf6f0'), SHADE = new THREE.Color('#d3c3b6'), BLUSH = new THREE.Color('#f3b9ab');
type Pt = [number, number, number, number?, string?];

/** round edges, keep real corners */
export const soft = (L: Lump, crease = 0.9, cast = true) => {
  const m = new THREE.Mesh(toCreasedNormals(L.geometry(), crease), FLAT); m.castShadow = cast; m.receiveShadow = true; return m;
};

// x, y, z, shade (+ = hollow, - = blush), crease (J jaw, C cheekbone, B brow ridge, N nose)
const MID: Pt[] = [
  [0, .355, .17], [0, .285, .265], [0, .2, .303], [0, .125, .322], [0, .07, .332], [0, .012, .326], [0, -.06, .37], [0, -.125, .41], [0, -.16, .388, .1],
  [0, -.185, .338, .35], [0, -.222, .333], [0, -.252, .352, -.3], [0, -.274, .332, .2], [0, -.298, .35, -.3], [0, -.326, .316, .2], [0, -.358, .346], [0, -.4, .336, 0, 'J'],
];
const FACE: Pt[] = [
  // nose: a straight bridge with a flat top
  [.027, .06, .326], [.025, 0, .324, 0, 'N'], [.028, -.065, .36, 0, 'N'], [.037, -.125, .39, 0, 'N'], [.058, -.142, .346], [.053, -.17, .33, .15], [.027, -.177, .352, .3], [.06, .025, .286, .2], [.06, -.05, .302, .05], [.073, -.1, .31],
  // brow ridge, low and heavy
  [.062, .118, .332], [.072, .066, .33, 0, 'B'], [.15, .132, .328], [.155, .076, .328, 0, 'B'], [.235, .128, .284], [.245, .075, .28, 0, 'B'], [.285, .09, .17],
  // eye socket
  [.088, -.002, .28, .3], [.112, .04, .284, .3], [.162, .044, .284, .3], [.222, .042, .26, .25], [.262, .004, .232, .12], [.226, -.052, .292, .03], [.162, -.058, .318, .03], [.104, -.046, .312, .06], [.162, 0, .24, .3],
  // cheekbones, and the hollow under them
  [.112, -.092, .304], [.17, -.1, .314, -.1], [.236, -.088, .288, -.12, 'C'], [.28, -.07, .212, 0, 'C'], [.3, -.05, .11], [.13, -.155, .3], [.19, -.17, .262, .22], [.246, -.165, .19, .3], [.28, -.165, .1, .18], [.088, -.19, .318], [.136, -.232, .288], [.192, -.245, .228, .15], [.242, -.25, .145, .1],
  // lips
  [.048, -.226, .33], [.046, -.254, .347, -.3], [.058, -.274, .324, .2], [.112, -.274, .294, .15], [.106, -.252, .302], [.056, -.299, .342, -.3], [.102, -.302, .304, -.1], [.058, -.327, .313, .15], [.158, -.288, .252],
  // square chin and jaw line
  [.086, -.352, .342], [.114, -.4, .32, 0, 'J'], [.142, -.332, .29], [.18, -.356, .25, 0, 'J'], [.212, -.29, .205], [.25, -.308, .135, 0, 'J'], [.29, -.22, .07, .05],
  // forehead and temple
  [.095, .212, .3], [.095, .303, .235], [.1, .36, .13], [.19, .212, .272], [.19, .298, .185], [.262, .19, .205], [.25, .275, .105], [.288, .165, .105],
];
const CHIN = .114; // the corner of the chin
/** the outline from the front (must stay convex): round top, straight sides, a corner at the jaw (z 0) */
const RIM: [number, number, string?][] = [
  [0, .4], [.08, .396], [.165, .37], [.24, .318], [.286, .24], [.306, .145], [.311, .045], [.311, -.05], [.3105, -.13], [.3095, -.2], [.307, -.272, 'J'], [.2, -.38], [.1, -.41], [0, -.414],
];

type P2 = [number, number];
type Mesh = { p: THREE.Vector3[]; c: THREE.Color[]; f: [number, number, number][]; /** how many rounds an edge stays sharp */ sharp: Map<string, number>; /** corners the first round leaves alone */ pin?: Set<number> };
const edgeKey = (a: number, b: number) => Math.min(a, b) + ',' + Math.max(a, b);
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

/** one round of Loop subdivision of a closed mesh (positions, colours, creases) */
function refine(m: Mesh): Mesh {
  const mid = new Map<string, { a: number; b: number; far: number[]; id: number }>(), near = m.p.map(() => new Set<number>());
  for (const t of m.f) for (let k = 0; k < 3; k++) {
    const a = t[k], b = t[(k + 1) % 3], key = edgeKey(a, b); let e = mid.get(key); if (!e) mid.set(key, (e = { a, b, far: [], id: 0 })); e.far.push(t[(k + 2) % 3]); near[a].add(b); near[b].add(a);
  }
  const cut = m.p.map((): number[] => []); for (const k of m.sharp.keys()) { const [a, b] = k.split(',').map(Number); cut[a].push(b); cut[b].push(a); }
  const p: THREE.Vector3[] = m.p.map((v, i) => {
    if (m.pin?.has(i)) return v.clone();
    if (cut[i].length === 2) return v.clone().multiplyScalar(0.75).addScaledVector(m.p[cut[i][0]], 1 / 8).addScaledVector(m.p[cut[i][1]], 1 / 8);
    const n = near[i].size, w = n === 3 ? 3 / 16 : 3 / (8 * n), o = v.clone().multiplyScalar(1 - n * w); for (const j of near[i]) o.addScaledVector(m.p[j], w); return o;
  }), c = m.c.map((v) => v.clone());
  for (const e of mid.values()) {
    const v = m.p[e.a].clone().add(m.p[e.b]), k = m.c[e.a].clone().lerp(m.c[e.b], 0.5);
    if (e.far.length === 2 && !m.sharp.has(edgeKey(e.a, e.b))) v.multiplyScalar(3 / 8).addScaledVector(m.p[e.far[0]], 1 / 8).addScaledVector(m.p[e.far[1]], 1 / 8); else v.multiplyScalar(0.5);
    e.id = p.push(v) - 1; c.push(k);
  }
  const at = (a: number, b: number) => mid.get(edgeKey(a, b))!.id, sharp = new Map<string, number>();
  for (const [k, n] of m.sharp) if (n > 1) { const e = mid.get(k)!; sharp.set(edgeKey(e.a, e.id), n - 1); sharp.set(edgeKey(e.id, e.b), n - 1); }
  return { p, c, sharp, f: m.f.flatMap(([a, b, d]): [number, number, number][] => { const x = at(a, b), y = at(b, d), z = at(d, a); return [[a, x, z], [x, b, y], [z, y, d], [x, y, z]]; }) };
}

/** irons out the back of the head, where the rows meet in one point; the face keeps its shape */
function calm(m: Mesh) {
  const near = m.p.map(() => new Set<number>()); for (const [a, b, d] of m.f) { near[a].add(b).add(d); near[b].add(a).add(d); near[d].add(a).add(b); }
  for (let n = 0; n < 60; n++) m.p = m.p.map((v, i) => {
    const k = Math.min(1, Math.max(0, (-0.02 - v.z) / 0.1)) * 0.6; if (!k) return v;
    const o = new THREE.Vector3(); for (const j of near[i]) o.add(m.p[j]); return o.divideScalar(near[i].size).sub(v).multiplyScalar(k).add(v);
  });
}

let skull: THREE.BufferGeometry | null = null;
/** the bare head (shared by everyone) */
export function headMesh() {
  if (!skull) {
    const rim = RIM.map(([x, y, e]): Pt => [x, y, 0, 0, e]), pts: Pt[] = [...rim, ...MID, ...FACE];
    // unrolled round the head, so the steep sides get fair triangles too; straight runs bulge a hair to stay on the outline
    const flat = pts.map(([x0, y, z], i): P2 => { const x = Math.atan2(x0, z + 0.15) * 0.35; return (i > 0 && i < rim.length - 1 ? [x * (1 + 1e-3 * (1 - y * y)), y] : x === 0 ? [-1e-3 * (1 - (y / 0.42) ** 2), y] : [x, y]); });
    const m: Mesh = { p: [], c: [], f: [], sharp: new Map(), pin: new Set() }, seen = new Map<string, number>(), tag: (string | undefined)[] = [];
    const vert = (q: Pt, s: number) => {
      const x = q[0] * s, key = [x, q[1], q[2]].map((v) => Math.round(v * 5000)).join(); let i = seen.get(key);
      if (i === undefined) { const k = q[3] ?? 0; seen.set(key, (i = m.p.push(new THREE.Vector3(x, q[1], q[2])) - 1)); tag.push(q[4]); if (q[4] === 'J' && (q[2] === 0 || q[0] === CHIN)) m.pin!.add(m.p.length - 1); m.c.push(SKIN.clone().lerp(k < 0 ? BLUSH : SHADE, Math.abs(k))); }
      return i;
    };
    const face = (a: Pt, b: Pt, d: Pt) => {
      for (const s of [1, -1]) { const t: [number, number, number] = [vert(a, s), vert(s > 0 ? b : d, s), vert(s > 0 ? d : b, s)]; if (t[0] !== t[1] && t[1] !== t[2] && t[2] !== t[0]) m.f.push(t); }
    };
    for (const [a, b, d] of delaunay(flat)) face(pts[a], pts[b], pts[d]);
    // the long back of the head; the nape curves in under it
    const rows = [0, 0.28, 0.58, 0.88, 1.2, Math.PI / 2], mid = 0.04;
    const at = ([px, py, e]: (typeof RIM)[number], t: number): Pt => { const k = t > 1.5 ? 0 : Math.pow(Math.cos(t), 0.56), y = py - mid; return [px * k, mid + y * (y < 0 ? k * (1 - 0.24 * Math.sin(t)) : k), -HEAD.back * Math.sin(t), 0, t ? undefined : e]; };
    for (let r = 1; r < rows.length; r++) for (let i = 1; i < RIM.length; i++) {
      const a = at(RIM[i - 1], rows[r - 1]), b = at(RIM[i], rows[r - 1]), d = at(RIM[i - 1], rows[r]), e = at(RIM[i], rows[r]);
      if (r === rows.length - 1) face(a, b, d); else if ((r + i) % 2) { face(a, b, d); face(b, e, d); } else { face(a, b, e); face(a, e, d); }
    }
    const KEEP: Record<string, number> = { J: 3, N: 2, C: 2, B: 2 };
    for (const t of m.f) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], e = tag[a]; if (e && e === tag[b]) m.sharp.set(edgeKey(a, b), KEEP[e]); }
    const s = refine(refine(refine(m))); calm(s); const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.p.flatMap((v) => [v.x, v.y, v.z]), 3)).setAttribute('color', new THREE.Float32BufferAttribute(s.c.flatMap((v) => [v.r, v.g, v.b]), 3)).setIndex(s.f.flat()); g.computeVertexNormals();
    // even out the shading behind the ears as well
    const N = g.attributes.normal, near = s.p.map(() => new Set<number>()); for (const [a, b, d] of s.f) { near[a].add(b).add(d); near[b].add(a).add(d); near[d].add(a).add(b); }
    let ns = s.p.map((_, i) => new THREE.Vector3().fromBufferAttribute(N, i));
    for (let n = 0; n < 40; n++) ns = ns.map((v, i) => { const k = Math.min(1, Math.max(0, (-0.06 - s.p[i].z) / 0.12)); if (!k) return v; const o = new THREE.Vector3(); for (const j of near[i]) o.add(ns[j]); return o.normalize().lerp(v, 1 - k * 0.8).normalize(); });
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
  for (const s of [1, -1]) bar(L, [[.05, .09, .326, .013], [.088, .094, .332, .019], [.15, .103, .327, .019], [.213, .108, .292, .014], [.258, .094, .238, .004]], 0.02, '#1b1a1d', s);
  bar(L, [[-.094, -.268, .29, .003], [-.05, -.2745, .326, .006], [0, -.275, .342, .0065], [.05, -.271, .326, .006], [.1, -.257, .289, .003]], 0.013, '#2a2022'); // half a smile
  return soft(L, 1.3);
}
/** level with the eyes and the nose; left off under hair that covers them */
export function ears(tone: string | null = null) {
  const inner = tone ? '#' + new THREE.Color(tone).multiplyScalar(0.72).getHexString() : '#e6d3c6';
  const L = new Lump(4);
  for (const s of [1, -1]) L.ico(1, 3, tone ?? '#f6efe7', { at: [s * (HEAD.half + 0.012), -0.02, -0.06], rot: [0.12, s * 0.35, 0], s: [0.026, 0.088, 0.056], tint: 0 }).ico(1, 2, inner, { at: [s * (HEAD.half + 0.033), -0.015, -0.05], rot: [0.12, s * 0.35, 0], s: [0.012, 0.055, 0.03], tint: 0 });
  return soft(L, 1.3);
}
/** one eye: a wide, narrow, hooded almond. Two lids are half shells around the ball; where they stop is the shape of the eye */
export const LID_OPEN = -0.33;
const LOW_LID = 0.28;
export function makeEye(s: number) {
  const g = new THREE.Group(), lid = new THREE.Group(), r = HEAD.eyeR; g.position.set(s * HEAD.eyeX, -0.002, 0.205); g.rotation.z = s * 0.11; g.scale.set(1.06, 0.84, 1);
  const cap = (k: number, a: number, c: string, n = 24) => new Lump(5).add(new THREE.SphereGeometry(r * k, n, 8, 0, Math.PI * 2, 0, a).toNonIndexed(), c, { tint: 0 });
  const front = (L: Lump) => { const m = soft(L, 1.2, false); m.rotation.x = Math.PI / 2; return m; }, iris = new THREE.Group(); iris.rotation.set(-0.03, s * -0.03, 0);
  iris.add(front(cap(1.006, 0.43, '#1d2a36')), front(cap(1.012, 0.37, '#4d7390')), front(cap(1.018, 0.2, '#0e0f12')));
  iris.add(soft(new Lump(5).ico(r * 0.085, 2, '#ffffff', { at: [-r * 0.13, r * 0.14, r * 1.0], s: [1, 1, 0.4], tint: 0 }), 1.2, false));
  const rim = (k: number, w: number, c: string) => { const L = new Lump(8).add(new THREE.TorusGeometry(r * k, w, 6, 30, Math.PI).toNonIndexed(), c, { rot: [Math.PI / 2, 0, 0], tint: 0 }); return soft(L, 1.2, false); };
  const low = new THREE.Group(), under = soft(cap(1.045, Math.PI / 2, '#f8f2ec'), 1.2, false); under.rotation.x = Math.PI; low.add(under, rim(1.04, 0.0028, '#8d7b72')); low.rotation.x = LOW_LID;
  lid.add(soft(cap(1.065, Math.PI / 2, '#f1e6dc'), 1.2, false), rim(1.06, 0.0075, '#17161a'));
  g.add(soft(new Lump(5).ico(r, 4, '#ffffff', { tint: 0 }), 1.2, false), iris, low, lid);
  return { g, lid };
}

/** hair and hats are modelled on a ball of radius `R`; this wraps them onto the real skull */
export const wrap = (R: number) => (v: THREE.Vector3) => {
  const k = v.length() / R; if (k < 1e-4) return;
  const x = v.x / (R * k), y = v.y / (R * k), z = v.z / (R * k), n = 2.5;
  const t = Math.pow(Math.abs(x / HEAD.half) ** n + Math.abs(y / HEAD.top) ** n + Math.abs(z / (z > 0 ? HEAD.front : HEAD.back)) ** n, -1 / n);
  v.set(x * t * k, y * t * k, z * t * k);
};
