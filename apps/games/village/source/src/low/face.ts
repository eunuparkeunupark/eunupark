// The Village face: a handsome, square-jawed head cut from big flat planes, like a low-poly game character.
// Half of the face is a short list of corners, joined into triangles (Delaunay, seen from the front) and mirrored. Every facet is flat and keeps one tone.
import * as THREE from 'three';
import { FLAT, Lump, rng } from './kit';

/** head-local: eye line = y 0, +z = forward */
export const HEAD = { eyeY: 1.172, top: 0.4, half: 0.31, front: 0.315, back: 0.4 };
const SKIN = new THREE.Color('#f3dcc8'), SHADE = new THREE.Color('#c79f86'), BLUSH = new THREE.Color('#e79f8a');
type Pt = [number, number, number];

// down the middle, then the left half from the top to the jaw
const MID: Pt[] = [[0, .35, .18], [0, .25, .285], [0, .115, .33], [0, .045, .32], [0, -.12, .33], [0, -.168, .338], [0, -.222, .338], [0, -.262, .345], [0, -.302, .348], [0, -.334, .315], [0, -.402, .35]];
const FACE: Pt[] = [
  [.1, .33, .19], [.205, .285, .17], [.125, .195, .305], [.235, .185, .235], [.288, .16, .11], // forehead, temple
  [.055, .085, .345], [.16, .118, .345], [.252, .1, .275], [.293, .06, .15], // brow ridge
  [.034, .02, .322], [.066, -.01, .285], [.258, .0, .228], [.16, -.062, .298], // nose bridge, eye socket
  [.062, -.135, .334], [.044, -.168, .336], // beside the nose
  [.118, -.1, .322], [.232, -.082, .3], [.298, -.06, .17], // cheekbone
  [.14, -.2, .292], [.226, -.21, .205], [.292, -.19, .07], // hollow cheek
  [.05, -.232, .34], [.108, -.264, .3], [.062, -.308, .335], // lips
  [.118, -.335, .305], [.104, -.404, .335], [.2, -.368, .24], [.262, -.302, .13], // square chin, jaw line
];
/** the outline from the front: flat top, straight sides, a corner at the jaw (z 0) */
const RIM: [number, number][] = [[0, .4], [.17, .378], [.284, .25], [.312, .05], [.312, -.12], [.306, -.27], [.2, -.392], [0, -.42]];
/** tone by the middle of the facet: where it is hollow, where it is warm */
const tone = (x: number, y: number, z: number) => {
  const near = (a: number, b: number, r: number) => Math.max(0, 1 - Math.hypot(x - a, y - b) / r); if (z < 0.08) return 0;
  return -0.55 * near(0.2, -0.1, 0.09) + 0.42 * near(0.16, 0.01, 0.1) + 0.5 * near(0.2, -0.22, 0.09) + 0.3 * near(0.04, -0.19, 0.05) + 0.3 * near(0.05, -0.34, 0.06);
};

type P2 = [number, number];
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
const V = (p: Pt, s = 1) => new THREE.Vector3(p[0] * s, p[1], p[2]);
const shared = (L: Lump) => { const g = L.geometry(); g.userData.shared = true; return g; };
const solid = (g: THREE.BufferGeometry, cast = true) => { const m = new THREE.Mesh(g, FLAT); m.castShadow = cast; m.receiveShadow = cast; return m; };

let skull: THREE.BufferGeometry | null = null;
/** the bare head (shared by everyone) */
export function headMesh() {
  if (!skull) {
    const L = new Lump(21), r = rng(8), c = new THREE.Color(), rim = RIM.map(([x, y]): Pt => [x, y, 0]), pts = [...rim, ...MID, ...FACE];
    // unrolled round the head, so the steep sides get fair triangles too; straight runs bulge a hair to stay on the outline
    const flat = pts.map(([x0, y, z], i): P2 => { const x = Math.atan2(x0, z + 0.15) * 0.35; return i > 0 && i < rim.length - 1 ? [x * (1 + 1e-3 * (1 - y * y)), y] : x === 0 ? [-1e-3 * (1 - (y / 0.42) ** 2), y] : [x, y]; });
    const face = (a: Pt, b: Pt, d: Pt) => {
      const k = tone((a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3); c.copy(SKIN).lerp(k < 0 ? BLUSH : SHADE, Math.min(1, Math.abs(k))).multiplyScalar(0.975 + r() * 0.05);
      for (const s of [1, -1]) { const t = [V(a, s), V(s > 0 ? b : d, s), V(s > 0 ? d : b, s)]; if (t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).length() > 1e-6) L.tri(t[0], t[1], t[2], c); }
    };
    for (const [a, b, d] of delaunay(flat)) face(pts[a], pts[b], pts[d]);
    // the back of the head: three broad bands; the nape curves in under it
    const rows = [0, 0.5, 1, Math.PI / 2], mid = 0.04;
    const at = (i: number, t: number): Pt => { const [px, py] = RIM[i], k = t > 1.5 ? 0 : Math.pow(Math.cos(t), 0.6), y = py - mid; return [px * k, mid + y * (y < 0 ? k * (1 - 0.24 * Math.sin(t)) : k), -HEAD.back * Math.sin(t)]; };
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < RIM.length; i++) {
      const a = at(i - 1, rows[j - 1]), b = at(i, rows[j - 1]), d = at(i - 1, rows[j]), e = at(i, rows[j]);
      if (j === rows.length - 1) face(a, b, d); else if ((i + j) % 2) { face(a, b, d); face(b, e, d); } else { face(a, b, e); face(a, e, d); }
    }
    nose(L); skull = shared(L);
  }
  return solid(skull);
}
/** the nose, its own clean piece: a narrow flat bridge dropping dead straight from the brow to the tip, a plane down each side */
function nose(L: Lump) {
  const c = new THREE.Color(), quad = (a: Pt, b: Pt, d: Pt, e: Pt, k: number, s: number) => { c.copy(SKIN); if (k < 0) c.lerp(SHADE, -k); else c.multiplyScalar(1 + k); const q = [a, b, d, e].map((p) => V(p, s)); if (s > 0) { L.tri(q[0], q[1], q[2], c); L.tri(q[0], q[2], q[3], c); } else { L.tri(q[0], q[2], q[1], c); L.tri(q[0], q[3], q[2], c); } };
  for (const s of [1, -1]) {
    quad([0, -.108, .456], [.027, -.108, .454], [.019, .088, .364], [0, .088, .365], 0.05, s); // bridge
    quad([0, .088, .365], [.019, .088, .364], [.03, .118, .334], [0, .118, .334], 0.02, s); // into the brow
    quad([.027, -.108, .454], [.057, -.12, .33], [.034, .06, .322], [.019, .088, .364], -0.42, s); // side
    quad([0, -.138, .448], [.023, -.138, .446], [.027, -.108, .454], [0, -.108, .456], 0, s); // tip
    quad([.023, -.138, .446], [.05, -.16, .33], [.057, -.12, .33], [.027, -.108, .454], -0.5, s); // wing
    quad([0, -.163, .334], [.05, -.16, .33], [.023, -.138, .446], [0, -.138, .448], -0.85, s); // underneath
  }
}

/** the buzz cut's hairline: height above the eyes by the angle from the nose. Straight over the forehead, square at the temple, a sideburn, round the ear, down to the nape */
const LINE: [number, number][] = [[0, .272], [.62, .262], [.86, .215], [1.1, .13], [1.2, -.05], [1.44, -.06], [1.5, .088], [1.96, .088], [2.1, -.08], [2.45, -.19], [3.2, -.21]];
/** hair clipped close to the skull: the skull's own facets, lifted a little and cut off along the hairline */
export function buzz(L: Lump, color: string, lift = 0.04) {
  headMesh(); const pos = skull!.attributes.position, c0 = new THREE.Color(color).lerp(SKIN, 0.1), c = new THREE.Color(), I = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  const over = (p: THREE.Vector3) => { const f = Math.abs(Math.atan2(p.x, p.z)); let i = 1; while (i < LINE.length - 1 && LINE[i][0] < f) i++; const [a, u] = LINE[i - 1], [b, v] = LINE[i]; return p.y - (u + (v - u) * Math.min(1, (f - a) / (b - a))); };
  const up = (p: THREE.Vector3) => p.clone().multiplyScalar(1 + lift), mid = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().lerp(b, 0.5);
  const cut = (t: THREE.Vector3[], deep: number) => {
    const h = t.map(over), lo = Math.min(...h), hi = Math.max(...h); if (hi < -0.14) return; if (lo > 0.14 || (deep === 0 && lo >= 0)) { L.tri(up(t[0]), up(t[1]), up(t[2]), c); return; }
    if (deep) { const [a, b, d] = t, e = mid(a, b), f = mid(b, d), g = mid(d, a); for (const k of [[a, e, g], [e, b, f], [g, f, d], [e, f, g]]) cut(k, deep - 1); return; }
    if (hi <= 0) return; const poly: THREE.Vector3[] = [], edge: THREE.Vector3[] = [];
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (h[i] >= 0) poly.push(t[i]); if (h[i] >= 0 !== h[j] >= 0) { const p = t[i].clone().lerp(t[j], h[i] / (h[i] - h[j])); poly.push(p); if (h[i] >= 0) edge[0] = p; else edge[1] = p; } }
    for (let i = 1; i < poly.length - 1; i++) L.tri(up(poly[0]), up(poly[i]), up(poly[i + 1]), c);
    const [p, q] = edge, k = c.clone().multiplyScalar(0.8); L.tri(up(p), p, up(q), k); L.tri(up(q), p, q, k);
  };
  for (let i = 0; i < pos.count; i += 3) { c.copy(c0).multiplyScalar(0.9 + ((i * 7) % 5) * 0.07); cut([I(i), I(i + 1), I(i + 2)], 3); }
}
/** a flat piece with corners given anti-clockwise from the front; s = -1 mirrors it */
const plate = (L: Lump, pts: Pt[], color: string, s: number) => { const c = new THREE.Color(color), q = pts.map((p) => V(p, s)); for (let i = 1; i < q.length - 1; i++) { if (s > 0) L.tri(q[0], q[i], q[i + 1], c); else L.tri(q[0], q[i + 1], q[i], c); } };
/** the same with a side all round, `deep` thick */
const slab = (L: Lump, pts: Pt[], deep: number, color: string, s: number) => {
  plate(L, pts, color, s); const c = new THREE.Color(color).multiplyScalar(0.8);
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], a = V(p, s), b = V(q, s), d = V([p[0], p[1], p[2] - deep], s), e = V([q[0], q[1], q[2] - deep], s); if (s > 0) { L.tri(a, d, b, c); L.tri(b, d, e, c); } else { L.tri(a, b, d, c); L.tri(b, e, d, c); } });
};
let looks: THREE.BufferGeometry | null = null;
/** straight heavy brows and half a smile */
export function features() {
  if (!looks) {
    const L = new Lump(3);
    for (const s of [1, -1]) slab(L, [[.048, .068, .378], [.17, .083, .386], [.28, .066, .288], [.266, .108, .3], [.168, .132, .378], [.052, .11, .374]], 0.06, '#1b1a1d', s);
    for (const s of [1, -1]) { // lips: the upper one in shadow, the lower one catching light, a dark line that lifts at the corner
      plate(L, [[0, -.262, .361], [.112, -.258, .309], [.046, -.236, .353], [0, -.243, .354]], '#c98373', s);
      plate(L, [[0, -.304, .36], [.056, -.3, .347], [.112, -.258, .309], [0, -.266, .361]], '#dd9a86', s);
      plate(L, [[0, -.271, .363], [.118, -.256, .311], [.06, -.258, .35], [0, -.263, .363]], '#4a2624', s);
    }
    looks = shared(L);
  }
  return solid(looks, false);
}
/** level with the eyes and the nose; left off under hair that covers them */
export function ears() {
  const L = new Lump(4);
  for (const s of [1, -1]) L.ico(1, 0, '#eeddcd', { at: [s * (HEAD.half + 0.014), -0.025, -0.04], rot: [0.12, s * 0.35, 0], s: [0.034, 0.096, 0.064], tint: 0.03 });
  return solid(L.geometry());
}
const EYE: Pt[] = [[.072, -.012, .312], [.118, -.037, .324], [.2, -.034, .306], [.246, .006, .272], [.208, .037, .305], [.118, .032, .326]];
/** one eye: a narrow cut-out almond under the brow, with a lid that comes down over it */
export function makeEye(s: number) {
  const g = new THREE.Group(), L = new Lump(5), hex = (r: number, z: number, x = .158, y = .002): Pt[] => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.52; return [x + Math.cos(a) * r, y + Math.max(-.034, Math.min(.033, Math.sin(a) * r)), z - Math.cos(a) * r * 0.25]; });
  plate(L, EYE, '#ffffff', s); plate(L, hex(.04, .3275), '#3d6f96', s); plate(L, hex(.021, .3305), '#0f1014', s); plate(L, [[.158 - s * .018, .012, .334], [.158 - s * .018 + .012, .012, .334], [.158 - s * .018 + .012, .024, .334], [.158 - s * .018, .024, .334]], '#ffffff', s);
  slab(L, [[.064, .0, .33], [.118, .03, .34], [.21, .036, .318], [.262, .008, .274], [.214, .052, .318], [.116, .046, .342]], 0.02, '#1b1a1d', s); // lash line
  g.add(solid(L.geometry(), false));
  const K = new Lump(6), lid = new THREE.Group(); plate(K, EYE.map(([x, y, z]): Pt => [x, y * 1.12 - .04, z + .0085]), '#e4cdbb', s); lid.add(solid(K.geometry(), false)); lid.position.y = .042; lid.visible = false; g.add(lid);
  return { g, /** 0 open .. 1 closed */ shut(k: number) { lid.visible = k > 0.04; lid.scale.y = Math.max(0.01, k); } };
}

/** hair and hats are modelled on a ball of radius `R`; this wraps them onto the real skull */
export const wrap = (R: number) => (v: THREE.Vector3) => {
  const k = v.length() / R; if (k < 1e-4) return;
  const x = v.x / (R * k), y = v.y / (R * k), z = v.z / (R * k), n = 2.7;
  const t = Math.pow(Math.abs(x / HEAD.half) ** n + Math.abs(y / HEAD.top) ** n + Math.abs(z / (z > 0 ? HEAD.front : HEAD.back)) ** n, -1 / n);
  v.set(x * t * k, y * t * k, z * t * k);
};
