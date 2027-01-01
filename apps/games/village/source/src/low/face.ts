// The Village face, after the design sheet: rounded skull, tapered jaw, straight black brows, round black eyes,
// long nose, flat mouth. The body stays simple; all the detail lives here.
// Half of the face is a list of landmarks; they are joined into facets (Delaunay, seen from the front) and mirrored.
import * as THREE from 'three';
import { Lump } from './kit';

/** head-local: eye line = y 0, +z = forward. Sizes come from the sheet (928 px tall figure = 1.7 units). */
export const HEAD = { eyeY: 1.264, top: 0.436, half: 0.345, chin: -0.493, back: 0.34, eyeX: 0.178, eyeR: 0.07 };
const SKIN = '#f7f5f0';

// x, y, z, shade (0 = plain, 1 = deepest hollow)
const MID: number[][] = [
  [0, .395, .16], [0, .32, .258], [0, .225, .305], [0, .15, .322], [0, .085, .318, .12], [0, .01, .362], [0, -.085, .415], [0, -.168, .47], [0, -.21, .452, .15],
  [0, -.24, .362, .6], [0, -.295, .334, .2], [0, -.338, .354], [0, -.373, .322, .5], [0, -.41, .35], [0, -.436, .314, .4], [0, -.466, .345],
];
const FACE: number[][] = [
  // nose: bridge, side, wing, nostril
  [.03, .07, .312, .1], [.027, -.015, .352], [.03, -.095, .398], [.04, -.165, .438], [.066, -.185, .375], [.062, -.222, .352, .35], [.03, -.23, .385, .6], [.06, .03, .27, .5], [.058, -.06, .292, .3], [.068, -.13, .312, .2],
  // brow ridge
  [.062, .16, .32], [.065, .1, .305, .35], [.16, .178, .318], [.16, .1, .312, .3], [.255, .17, .268], [.268, .1, .258, .3], [.312, .13, .165],
  // eye socket, all the way round
  [.085, -.005, .262, .65], [.118, .062, .264, .75], [.178, .084, .276, .75], [.242, .058, .242, .7], [.272, -.005, .212, .5], [.244, -.062, .238, .45], [.178, -.088, .262, .4], [.114, -.062, .262, .55], [.178, 0, .2, 1],
  // cheekbone, hollow cheek, smile line
  [.11, -.118, .302, .05], [.17, -.13, .306], [.238, -.112, .275], [.295, -.085, .2], [.33, -.055, .1], [.132, -.19, .298], [.2, -.2, .256, .2], [.262, -.19, .18, .22], [.092, -.235, .31, .3], [.136, -.29, .274, .22], [.196, -.3, .212, .25], [.244, -.285, .13, .12],
  // lips
  [.05, -.292, .328, .1], [.048, -.334, .35], [.06, -.373, .314, .5], [.122, -.373, .276, .45], [.112, -.342, .3, .1], [.06, -.408, .338], [.108, -.41, .298, .15], [.058, -.438, .306, .35], [.165, -.385, .24, .1],
  // chin and jaw
  [.07, -.468, .334], [.138, -.452, .272], [.19, -.425, .195], [.208, -.465, .11],
  // forehead and temple
  [.095, .245, .3], [.095, .34, .228], [.1, .405, .12], [.19, .25, .268], [.19, .335, .178], [.268, .225, .2], [.258, .31, .1], [.318, .2, .1],
];
/** silhouette from the sheet: flat top, 0.27 corners, straight sides, straight jaw (z 0) */
const RIM: [number, number][] = [
  [0, .436], [.075, .436], [.18, .4145], [.266, .357], [.325, .267], [.345, .166], [.345, .05], [.345, -.07], [.304, -.21], [.262, -.35], [.221, -.493], [.11, -.493], [0, -.493],
];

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

/** the bare head: about 400 facets, most of them in the face */
export function head(L: Lump) {
  const rim = RIM.map(([x, y]) => [x, y, 0, 0]), pts = [...rim, ...MID, ...FACE], V = (p: number[], s: number) => new THREE.Vector3(p[0] * s, p[1], p[2]);
  // straight runs bulge a hair so they stay on the outline while triangulating
  const flat = pts.map(([x, y], i): P2 => (i > 0 && i < rim.length - 1 && x > 0 && i < rim.length ? [x * (1 + 1e-3 * (1 - y * y)), y] : x === 0 ? [-1e-3 * (1 - (y / 0.5) ** 2), y] : [x, y]));
  const c = new THREE.Color(), dark = new THREE.Color('#c4bdb5');
  const face = (a: number[], b: number[], d: number[]) => {
    const k = ((a[3] ?? 0) + (b[3] ?? 0) + (d[3] ?? 0)) / 3;
    for (const s of [1, -1]) { c.set(SKIN).lerp(dark, k); L.tri(V(a, s), V(s > 0 ? b : d, s), V(s > 0 ? d : b, s), c); }
  };
  for (const [a, b, d] of delaunay(flat)) face(pts[a], pts[b], pts[d]);
  // the back of the skull: the same outline, shrinking as it goes back
  const mid = -0.01, rows = [0, 0.3, 0.62, 0.9, 1.2, Math.PI / 2], at = (p: P2, t: number) => { const k = Math.pow(Math.cos(t), 0.62); return [p[0] * k, mid + (p[1] - mid) * k, -HEAD.back * Math.sin(t), 0]; };
  for (let r = 1; r < rows.length; r++) for (let i = 1; i < RIM.length; i++) {
    const a = at(RIM[i - 1], rows[r - 1]), b = at(RIM[i], rows[r - 1]), d = at(RIM[i - 1], rows[r]), e = at(RIM[i], rows[r]);
    if (r % 2) { face(a, b, d); if (r < rows.length - 1) face(b, e, d); } else { face(a, b, e); if (r < rows.length - 1) face(a, e, d); }
  }
}

/** a bar that bends along the face: sections of [x, y, z, half height], ridged in the middle */
function bar(L: Lump, sec: number[][], out: number, color: string, flip = 1) {
  const c = new THREE.Color(), row = sec.map(([x, y, z, h]) => [[x, y + h, z], [x, y + h * 0.35, z + out], [x, y - h * 0.5, z + out * 0.85], [x, y - h, z], [x, y, z - 0.05]].map(([a, b, d]) => new THREE.Vector3(a * flip, b, d)));
  const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, tone: number) => { c.set(color).multiplyScalar(tone); if (flip > 0) L.tri(a, b, d, c); else L.tri(a, d, b, c); };
  for (let i = 1; i < row.length; i++) for (let k = 0; k < 5; k++) { const a = row[i - 1][k], b = row[i][k], d = row[i - 1][(k + 1) % 5], e = row[i][(k + 1) % 5], t = [1.5, 1, 0.8, 0.7, 1][k]; tri(a, d, b, t); tri(b, d, e, t); }
  for (const [r, s] of [[row[0], 1], [row[row.length - 1], -1]] as const) for (let k = 1; k < 4; k++) { if (s > 0) tri(r[0], r[k + 1], r[k], 0.9); else tri(r[0], r[k], r[k + 1], 0.9); }
}
export function features(L: Lump) {
  for (const s of [1, -1]) bar(L, [[.062, .121, .318, .019], [.11, .128, .326, .027], [.185, .139, .318, .027], [.25, .138, .28, .022], [.302, .12, .205, .009]], 0.03, '#17181c', s);
  bar(L, [[-.12, -.376, .27, .009], [-.066, -.373, .313, .019], [0, -.372, .33, .02], [.066, -.373, .313, .019], [.12, -.376, .27, .009]], 0.022, '#17181c');
}
/** one eye: a glossy black ball with a lid that closes over it */
export function makeEye(s: number) {
  const g = new THREE.Group(), lid = new THREE.Group(), r = HEAD.eyeR; g.position.set(s * HEAD.eyeX, 0, 0.25);
  g.add(new Lump(5).ico(r, 2, '#121317', { tint: 0.25 }).ico(r * 0.24, 1, '#ffffff', { at: [-r * 0.33, r * 0.34, r * 0.83], s: [1, 1, 0.3], tint: 0 }).ico(r * 0.11, 0, '#aeb6c2', { at: [r * 0.34, -r * 0.34, r * 0.84], s: [1, 1, 0.3], tint: 0 }).mesh(false, false));
  lid.add(new Lump(6).add(new THREE.SphereGeometry(r * 1.13, 12, 3, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), '#e9e5dd', { tint: 0.03 }).mesh(false, true)); g.add(lid);
  return { g, lid };
}

/** hair and hats are modelled on a ball of radius `R`; this wraps them onto the real skull */
export const wrap = (R: number) => (v: THREE.Vector3) => {
  const k = v.length() / R; if (k < 1e-4) return;
  const x = v.x / (R * k), y = v.y / (R * k), z = v.z / (R * k), n = 2.7;
  const a = HEAD.half, b = HEAD.top, c = z > 0 ? 0.315 : HEAD.back, t = Math.pow(Math.abs(x / a) ** n + Math.abs(y / b) ** n + Math.abs(z / c) ** n, -1 / n);
  v.set(x * t * k, y * t * k, z * t * k);
};
