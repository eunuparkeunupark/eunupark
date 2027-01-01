// Hair, cut from the same flat planes as the face: a cap that follows the skull and ends on a sharp hairline, and big wedge-shaped locks laid over it (the EP World styles, in low poly).
import * as THREE from 'three';
import { SKIN, headMesh, wrap } from './face';
import type { Lump } from './kit';

export const HAIRS = ['버즈컷', '하이탑 페이드', '뾰족머리', '단발', '똥머리', '포니테일', '뽀글머리', '가르마', '올빽', '댄디컷', '울프컷', '버섯머리', '드레드', '콘로우', '긴 생머리', '긴 웨이브', '하이 포니', '히메컷', '양갈래 땋은머리', '투블럭'];
/** styles that cover the ears */
export const COVERED = new Set([3, 6, 14, 15, 17]);
type V = THREE.Vector3;
const R = 0.43, PI = Math.PI, bend = wrap(R), vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------- the cap ----------
/** hairlines: height above the eyes by the angle from the nose; two points at one angle make a square corner */
type Line = [number, number][];
/** an edge-up: dead straight over the forehead, square at the corner, straight down the temple, a square sideburn */
const SHARP: Line = [[0, .256], [.84, .274], [.84, .126], [1.14, .126], [1.14, -.085], [1.43, -.085], [1.43, .095], [1.98, .095], [2.02, -.09], [2.4, -.2], [PI, -.2]];
const SOFT: Line = [[0, .275], [.6, .262], [.95, .2], [1.16, .1], [1.2, -.04], [1.42, -.05], [1.5, .09], [1.96, .09], [2.1, -.08], [2.45, -.19], [PI, -.21]];
/** a fade: how much skin shows, by height */
const FADE: [number, number][] = [[-.02, .5], [.05, .33], [.122, .16], [9, 0]];
type Pt = { p: V; f: number };
const clip = (poly: Pt[], g: (v: Pt) => number) => {
  const out: Pt[] = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], u = g(a), v = g(b); if (u >= 0) out.push(a); if (u >= 0 !== v >= 0) { const t = u / (u - v); out.push({ p: a.p.clone().lerp(b.p, t), f: a.f + (b.f - a.f) * t }); } }
  return out;
};
/** the skull's own facets, lifted a little and cut exactly along the hairline */
function cap(L: Lump, color: string, line: Line, lift = 0.04, fade: [number, number][] = [[9, .02]], dim = 0.8) {
  const pos = headMesh().geometry.attributes.position, c0 = new THREE.Color(color), c = new THREE.Color(), up = (v: V) => v.clone().multiplyScalar(1 + lift), E = 1e-5;
  const cell = (t: V[], tone: number) => {
    const x = t[0].x + t[1].x + t[2].x, tri = t.map((p): Pt => ({ p, f: Math.abs(p.x) < 1e-4 ? (p.z + t[0].z + t[1].z + t[2].z > 0 ? 0 : PI) : Math.abs(Math.atan2(p.x, p.z)) })); if (!x) return;
    for (let i = 1; i < line.length; i++) {
      const [a, u] = line[i - 1], [b, v] = line[i]; if (b - a < E) continue; const at = (f: number) => u + ((v - u) * (f - a)) / (b - a);
      let q = clip(clip(tri, (k) => k.f - a), (k) => b - k.f); if (q.length < 3) continue; q = clip(q, (k) => k.p.y - at(k.f)); if (q.length < 3) continue;
      let from = -9; for (const [to, skin] of fade) {
        const lo = from, w = clip(clip(q, (k) => k.p.y - lo), (k) => to - k.p.y); from = to; if (w.length < 3) continue;
        c.copy(c0).lerp(SKIN, skin).multiplyScalar(tone * dim); for (let j = 1; j < w.length - 1; j++) L.tri(up(w[0].p), up(w[j].p), up(w[j + 1].p), c);
        const k = c.clone().multiplyScalar(0.72); w.forEach((m, j) => { // the cut edge, down to the skin
          const n = w[(j + 1) % w.length], on = (z: Pt) => Math.abs(z.p.y - at(z.f)) < E, side = (z: number, h: number) => Math.abs(m.f - z) < E && Math.abs(n.f - z) < E && Math.min(m.p.y, n.p.y) < h;
          if ((on(m) && on(n)) || (i > 1 && side(a, line[i - 1][0] - line[i - 2][0] < E ? line[i - 2][1] : -9)) || (i < line.length - 1 && side(b, line[i + 1][0] - b < E ? line[i + 1][1] : -9))) { L.tri(up(m.p), m.p, n.p, k); L.tri(up(m.p), n.p, up(n.p), k); }
        });
      }
    }
  };
  const split = (t: V[], d: number, tone: number) => { if (!d) { cell(t, tone); return; } const [a, b, e] = t, m = a.clone().lerp(b, 0.5), n = b.clone().lerp(e, 0.5), o = e.clone().lerp(a, 0.5); for (const k of [[a, m, o], [m, b, n], [o, n, e], [m, n, o]]) split(k, d - 1, tone); };
  for (let i = 0; i < pos.count; i += 3) { const t = [0, 1, 2].map((k) => vec(0, 0, 0).fromBufferAttribute(pos, i + k)); if (Math.max(t[0].y, t[1].y, t[2].y) < -0.24) continue; split(t, 1, 0.92 + ((i * 7) % 5) * 0.05); }
}

// ---------- locks ----------
/** a direction: a = round from the nose (left is +), e = up */
const dir = (a: number, e: number) => vec(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
interface Cut { L: Lump; c: string; /** a hat is on: nothing stands up above its brim */ low: boolean; n: number }
/** a spot `k` times the skull's radius out in that direction */
const spot = (q: Cut, d: V, k: number) => { const v = d.clone().normalize().multiplyScalar(R); bend(v); return v.multiplyScalar(q.low && v.y > 0.1 ? Math.min(k, 1.02) : k); };
/** the way over the skull from one direction to another; `rise` lifts the middle */
const over = (q: Cut, a: [number, number], b: [number, number], k0: number, k1: number, rise = 0, n = 4) => { const u = dir(...a), v = dir(...b), g = Math.acos(Math.max(-1, Math.min(1, u.dot(v)))), s = Math.sin(g) || 1; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, d = u.clone().multiplyScalar(Math.sin((1 - t) * g) / s).addScaledVector(v, Math.sin(t * g) / s); return spot(q, d, k0 + (k1 - k0) * t + Math.sin(t * PI) * rise); }); };
/** one lock: a wedge with a ridge down its back, wide in the middle; `end` 0 = pointed, 1 = cut straight */
function lock(q: Cut, path: V[], w: number, th: number, o: { end?: number; root?: number; tone?: number; out?: V } = {}) {
  if (q.low && path.every((p) => p.y > 0.12)) return; const { end = 0, root = 0.55 } = o, n = path.length - 1, c0 = new THREE.Color(q.c).multiplyScalar((o.tone ?? 1) * (0.9 + ((q.n++ * 3) % 5) * 0.055)), t = vec(0, 0, 0), b = vec(0, 0, 0);
  const sec = path.map((p, i) => {
    t.subVectors(path[Math.min(n, i + 1)], path[Math.max(0, i - 1)]).normalize(); const u = (o.out ?? vec(p.x, p.y * 0.7 + 0.02, p.z)).clone().normalize(); u.addScaledVector(t, -u.dot(t)).normalize(); b.crossVectors(t, u);
    const s = i / n, k = s < 0.4 ? root + (1 - root) * (s / 0.4) : 1 - (1 - end) * ((s - 0.4) / 0.6) ** 1.5, h = th * (0.55 + 0.45 * k); return [p.clone().addScaledVector(b, -w * k), p.clone().addScaledVector(u, h), p.clone().addScaledVector(b, w * k), p.clone().addScaledVector(u, -th * 0.5 * k)];
  });
  const tone = [1.42, 0.98, 0.6, 0.6].map((k) => c0.clone().multiplyScalar(k)), quad = (a: V, d: V, e: V, f: V, c: THREE.Color) => { if (a.distanceToSquared(d) > 1e-8) q.L.tri(a, d, e, c); if (e.distanceToSquared(f) > 1e-8) q.L.tri(a, e, f, c); };
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad(sec[i][k], sec[i][j], sec[i + 1][j], sec[i + 1][k], tone[k]); }
  quad(sec[0][0], sec[0][3], sec[0][2], sec[0][1], tone[2]); if (end > 0.05) quad(sec[n][0], sec[n][1], sec[n][2], sec[n][3], tone[2]);
}
/** a flat plait along a path: links as wide as `w`, every other one narrower, turned to lie on the head */
const plait = (q: Cut, p: V[], w: number, h: number) => { for (let i = 1; i < p.length; i++) { const m = p[i - 1].clone().add(p[i]).multiplyScalar(0.5); if (q.low && m.y > 0.24) continue; const t = p[i].clone().sub(p[i - 1]), l = t.length(), u = m.clone().normalize(); t.normalize(); u.addScaledVector(t, -u.dot(t)).normalize(); const e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(u.clone().cross(t), u, t)); q.L.ico(1, 0, q.c, { at: [m.x, m.y, m.z], rot: [e.x, e.y, e.z], s: [w * (i % 2 ? 0.62 : 0.5), h, l * 0.82], tint: 0.22 }); } };
const both = (f: (s: number) => void) => { f(1); f(-1); };
const band = (q: Cut, at: V, r: number, c = '#c9483b') => q.L.ico(r, 0, c, { at: [at.x, at.y, at.z], tint: 0.04 });
/** hair lying down all over the back and sides, from the crown to `hem` */
const fall = (q: Cut, from: number, hem: (a: number) => number, k: number, w: number, th: number, o: { rise?: number; end?: number; n?: number; crown?: [number, number]; ext?: (p: V, a: number) => V[] } = {}) => { const n = o.n ?? 6; for (let i = 0; i < n; i++) both((s) => { const a = from + ((PI - from) * (i + 0.5)) / n, p = over(q, o.crown ?? [PI, 1.35], [s * a, hem(a)], 1.03, k, o.rise ?? 0.04); lock(q, [...p, ...(o.ext?.(p[p.length - 1], s * a) ?? [])], w, th, { end: o.end }); }); };
/** everything combed tight to one knot */
const comb = (q: Cut, to: [number, number], k = 1.05) => { const n = 11; for (let i = 0; i < n; i++) { const a = -PI + ((i + 0.5) / n) * 2 * PI, f = Math.abs(a), e = f < 0.9 ? 0.74 - f * 0.12 : f < 1.3 ? 0.3 : f < 2 ? 0.36 : -0.42; lock(q, over(q, [a, e], to, 1.02, k, 0.03), 0.115, 0.035, { root: 0.8, end: 0.5 }); } };
/** a straight fringe of `n` blunt locks down to height `e` */
const fringe = (q: Cut, n: number, half: number, e: number, w: number, o: { end?: number; sweep?: number; from?: number; k?: number } = {}) => { for (let i = 0; i < n; i++) { const a = n > 1 ? -half + (2 * half * i) / (n - 1) : 0; lock(q, over(q, [a * 0.55, o.from ?? 1.2], [a + (o.sweep ?? 0), e + Math.abs(a) * -0.04], 1.04, o.k ?? 1.12, 0.09, 3), w, 0.042, { end: o.end ?? 0.8, root: 0.7 }); } };

const STYLES: ((q: Cut) => void)[] = [
  (q) => cap(q.L, q.c, SHARP, q.low ? 0.015 : 0.038, FADE, 1), // buzz with an edge-up
  (q) => { // high top: faded sides under a block cut flat
    cap(q.L, q.c, SHARP, q.low ? 0.015 : 0.035, FADE, 1); if (q.low) return; const N = 14, c = new THREE.Color(), rows: [number, number, number][] = [[.24, 1.13, 1.12], [.38, 1.15, 1.13], [.49, 1.14, 1.11], [.54, 1.05, 1.03]];
    const ring = ([y, kx, kz]: number[], j: number) => Array.from({ length: N }, (_, i) => { const a = ((i + (j % 2) * 0) / N) * 2 * PI, p = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62; return vec(p(Math.sin(a)) * 0.262 * kx, y, p(Math.cos(a)) * (Math.cos(a) > 0 ? 0.262 : 0.33) * kz); });
    const r = rows.map(ring), tone = (i: number) => c.set(q.c).multiplyScalar(0.9 + ((i * 7) % 5) * 0.06); for (let j = 1; j < r.length; j++) for (let i = 0; i < N; i++) { const k = (i + 1) % N; tone(i * 2 + j); q.L.tri(r[j - 1][i], r[j - 1][k], r[j][i], c); tone(i * 2 + j + 3); q.L.tri(r[j - 1][k], r[j][k], r[j][i], c); }
    for (let i = 0; i < N; i++) { tone(i); c.multiplyScalar(1.12); q.L.tri(r[3][i], r[3][(i + 1) % N], vec(0, 0.545, -0.03), c); }
  },
  (q) => { // spikes
    cap(q.L, q.c, SOFT, 0.05); if (q.low) return; const up = (a: number, e: number, len: number, w: number, lean = 0) => { const d = dir(a, e), p = spot(q, d, 0.95), t = d.clone().add(vec(0, 0.25, lean)).normalize(); lock(q, [p, p.clone().addScaledVector(t, len * 0.45), p.clone().addScaledVector(t, len * 0.8).add(vec(0, 0.02, 0)), p.clone().addScaledVector(t, len).add(vec(0, 0.05, lean * 0.1))], w, w * 0.75, { root: 1, out: vec(0, 0.3, 1) }); };
    for (const [a, l] of [[-.62, .26], [-.22, .32], [.22, .3], [.62, .26]]) up(a, 0.8, l, 0.11, 0.25); for (let i = 0; i < 6; i++) up(-1.5 + i * 0.6, 1.08, 0.34, 0.12, -0.1); up(0, 1.5, 0.36, 0.12); for (const k of [-1, 1]) { up(k * 1.02, 0.62, 0.26, 0.12, 0.05); up(k * 1.5, 0.5, 0.26, 0.12, -0.08); up(k * 1.24, 0.95, 0.32, 0.12); } for (let i = 0; i < 7; i++) up(1.25 + i * 0.63, 0.72 - (i % 2) * 0.1, 0.3, 0.12, -0.25); for (let i = 0; i < 6; i++) up(1.75 + i * 0.56, 0.28, 0.22, 0.11, -0.25);
  },
  (q) => { cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); fall(q, 0.84, (a) => (a < 1.7 ? -0.74 : -0.6), 1.16, 0.115, 0.05, { rise: 0.1, end: 0.75, n: 7, crown: [PI, 1.5] }); fringe(q, 5, 0.66, 0.4, 0.1); }, // bob
  (q) => { cap(q.L, q.c, SOFT, 0.05); comb(q, [PI, 1.42]); if (!q.low) { q.L.blob(0.19, 1, 0.07, q.c, { at: [0, 0.57, -0.08], s: [1, 0.86, 1], tint: 0.12 }); q.L.cyl(0.12, 0.14, 0.06, 7, '#c9483b', { at: [0, 0.41, -0.07] }); } both((s) => lock(q, over(q, [s * 0.55, 0.85], [s * 0.98, -0.3], 1.03, 1.1, 0.07), 0.042, 0.03)); }, // bun
  (q) => { // low ponytail
    cap(q.L, q.c, SOFT, 0.05); comb(q, [PI, 0.16]); band(q, vec(0, 0.07, -0.47), 0.085); for (const [x, w, l] of [[0, .12, .6], [-.07, .09, .5], [.07, .09, .52]]) lock(q, [vec(x * 0.3, 0.07, -0.47), vec(x, 0.03, -0.6), vec(x * 1.3, -0.18, -0.64), vec(x * 1.1, -0.36, -0.6), vec(x * 0.6, -l, -0.54)], w, 0.07, { out: vec(0, 0.2, -1) });
    both((s) => lock(q, over(q, [s * 0.2, 0.95], [s * 0.95, -0.05], 1.04, 1.1, 0.08), 0.07, 0.035));
  },
  (q) => { // afro: big facets, squared off at the line
    cap(q.L, q.c, SHARP, 0.05); const n = q.low ? 12 : 34; for (let i = 0; i < n; i++) { const y = q.low ? 0.02 : 1 - (i / (n - 1)) * 1.24, a = i * (q.low ? (2 * PI) / n : 2.4), r = Math.sqrt(Math.max(0, 1 - y * y)), f = Math.abs(Math.atan2(Math.sin(a) * r, Math.cos(a) * r)); if ((f < 1.05 && y < 0.66) || (f < 1.5 && y < 0.05)) continue; const p = vec(Math.sin(a) * r * 0.36, y * 0.42 + 0.04, Math.cos(a) * r * 0.37 - 0.04); q.L.ico(q.low ? 0.12 : 0.175, 0, q.c, { at: [p.x, p.y, p.z], rot: [a, y * 3, i], tint: 0.16 }); }
  },
  (q) => { // curtains: parted in the middle, falling past the temples
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); fall(q, 1.3, (a) => (a < 1.9 ? 0.02 : -0.42), 1.1, 0.12, 0.045, { rise: 0.07, n: 5 });
    both((s) => { lock(q, over(q, [s * 0.9, 1.42], [s * 1.28, -0.06], 1.05, 1.13, 0.13), 0.12, 0.05); lock(q, over(q, [s * 0.35, 1.2], [s * 1.05, 0.02], 1.06, 1.15, 0.15), 0.115, 0.055); lock(q, over(q, [s * 0.1, 1.0], [s * 0.82, 0.17], 1.07, 1.16, 0.15), 0.1, 0.055); });
  },
  (q) => { // slicked back
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.72); for (const a of [-.62, -.37, -.12, .12, .37, .62]) lock(q, over(q, [a, 0.76], [PI - a * 0.75, 0.05], 1.03, 1.06, 0.13, 6), 0.085, 0.05, { root: 0.8, end: 0.3 }); both((s) => { lock(q, over(q, [s * 1.0, 0.5], [s * 2.5, -0.05], 1.03, 1.06, 0.05, 5), 0.085, 0.04, { root: 0.7, end: 0.3 }); lock(q, over(q, [s * 1.26, 0.26], [s * 2.5, -0.38], 1.03, 1.06, 0.03, 5), 0.07, 0.035, { root: 0.7 }); }); for (const a of [-.35, 0, .35]) lock(q, over(q, [PI + a * 1.3, 0.3], [PI + a, -0.5], 1.05, 1.05, 0.03, 3), 0.09, 0.04);
  },
  (q) => { // dandy: soft fringe to the brows, tidy sides
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); fall(q, 0.92, (a) => (a < 2 ? 0.2 : -0.34), 1.07, 0.12, 0.045, { rise: 0.09, n: 5 }); for (const [a, e, s] of [[-.72, .3, -.1], [-.42, .42, -.12], [-.12, .43, -.12], [.18, .43, -.12], [.46, .4, -.1], [.78, .28, -.04]]) lock(q, over(q, [a * 0.5 + 0.12, 1.25], [a + s, e], 1.05, 1.13, 0.13), 0.092, 0.05, { end: 0.18 });
  },
  (q) => { // wolf: layers, a choppy fringe, a long flicked nape
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); fall(q, 2.0, () => -0.5, 1.12, 0.1, 0.05, { rise: 0.05, n: 4, end: 0.12, ext: (p, a) => [vec(p.x * 1.1 + Math.sin(a) * 0.03, p.y - 0.13, p.z * 1.0), vec(p.x * 1.34, p.y - 0.22, p.z * 1.12)] }); fall(q, 1.1, (a) => (a < 2 ? 0.0 : 0.05), 1.2, 0.11, 0.05, { rise: 0.12, n: 5 });
    both((s) => lock(q, [...over(q, [s * 0.7, 1.1], [s * 1.16, -0.1], 1.05, 1.12, 0.1), vec(s * 0.35, -0.2, 0.1)], 0.07, 0.04)); for (const [a, e] of [[-.66, .2], [-.38, .36], [-.1, .28], [.16, .38], [.42, .26], [.7, .2]]) lock(q, over(q, [a * 0.4, 1.3], [a, e], 1.05, 1.14, 0.14), 0.082, 0.045);
  },
  (q) => { cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); for (let i = 0; i < 16; i++) { const a = -PI + ((i + 0.5) / 16) * 2 * PI, f = Math.abs(a); lock(q, over(q, [a, 1.5], [a, f < 0.9 ? 0.4 : f < 1.3 ? 0.2 : 0.08], 1.1, 1.24, 0.12), 0.125, 0.05, { end: 0.92, root: 0.25 }); } }, // mushroom
  (q) => { // dreads, with the edge-up showing
    cap(q.L, q.c, SHARP, 0.045, undefined, 0.75); const rope = (p: V[], r: number) => { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], m = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(0, 1, 0), d.clone().normalize())); if (q.low && m.y > 0.12) continue; q.L.ico(1, 0, i === p.length - 1 && q.n++ % 3 === 0 ? '#e0b04a' : q.c, { at: [m.x, m.y, m.z], rot: [e.x, e.y, e.z], s: [r, d.length() * 0.66, r], tint: 0.16 }); } };
    for (let i = 0; i < 9; i++) both((s) => { const a = 1.12 + i * 0.235, p = over(q, [s * a * 0.8, 1.25], [s * a, a < 1.9 ? 0.05 : -0.1], 1.06, 1.15, 0.08, 4), z = p[4]; rope([...p, vec(z.x * 1.08, z.y - 0.13, z.z * 1.05), vec(z.x * 1.06, z.y - 0.26, z.z * 1.03), vec(z.x * 1.0, z.y - 0.36 - (i % 3) * 0.04, z.z)], 0.048); }); for (const a of [-.72, -.44, -.15, .15, .44, .72]) rope(over(q, [a * 1.02, 0.82], [a * 2.4, 1.15], 1.06, 1.13, 0.05, 4), 0.055);
  },
  (q) => { // cornrows: tight rows running back from the line
    cap(q.L, q.c, SHARP, 0.025, [[9, .3]], 1); const row = (lane: number, f0: number, f1: number, n: number) => { const p = Array.from({ length: n + 1 }, (_, i) => { const f = f0 + ((f1 - f0) * i) / n; return spot(q, vec(Math.sin(lane), Math.cos(lane) * Math.sin(f), Math.cos(lane) * Math.cos(f)), 1.05); }), z = p[n]; plait(q, p, 0.078, 0.034); plait(q, [z, vec(z.x * 1.08, z.y - 0.09, z.z * 1.05), vec(z.x * 1.1, z.y - 0.18, z.z * 1.03), vec(z.x * 1.08, z.y - 0.27, z.z)], 0.062, 0.03); };
    for (let r = -3; r <= 3; r++) row(r * 0.215, 0.76, PI + 0.5, 17); both((s) => { row(s * 0.87, 0.62, PI + 0.5, 15); row(s * 1.1, 0.75, PI + 0.3, 11); });
  },
  (q) => { // long and straight, middle part
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); fall(q, 0.92, () => -0.5, 1.12, 0.115, 0.05, { rise: 0.08, n: 7, end: 0.5, crown: [PI, 1.5], ext: (p) => [vec(p.x * 1.04, p.y - 0.2, p.z * 1.02), vec(p.x * 0.98, p.y - 0.42, p.z * 1.0)] }); both((s) => { lock(q, [...over(q, [s * 0.1, 1.05], [s * 0.98, 0.05], 1.06, 1.13, 0.13), vec(s * 0.35, -0.2, 0.14), vec(s * 0.35, -0.42, 0.15)], 0.1, 0.045); });
  },
  (q) => { // long waves
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); const wave = (p: V, s: number, n: number, f: number) => Array.from({ length: n }, (_, i) => { const k = 1.06 + (i % 2 ? 0.16 : 0.0) + i * 0.02; return vec(p.x * k + Math.sin(i * 2.6 + f) * 0.025 * s, p.y - 0.12 * (i + 1), p.z * k); });
    fall(q, 0.92, () => -0.32, 1.2, 0.125, 0.065, { rise: 0.12, n: 6, crown: [PI, 1.5], ext: (p, a) => wave(p, Math.sign(a), 4, a) }); both((s) => { const p = over(q, [s * -0.1, 1.05], [s * 0.94, 0.16], 1.07, 1.18, 0.17); lock(q, [...p, ...[vec(s * 0.4, -0.1, 0.16), vec(s * 0.36, -0.22, 0.2), vec(s * 0.42, -0.34, 0.18), vec(s * 0.36, -0.46, 0.18)]], 0.1, 0.055); });
  },
  (q) => { // high ponytail with a fringe
    cap(q.L, q.c, SOFT, 0.05); comb(q, [PI, 0.95]); if (!q.low) { band(q, vec(0, 0.42, -0.34), 0.095); for (const [x, w, l] of [[0, .13, .34], [-.09, .1, .24], [.09, .1, .26]]) lock(q, [vec(x * 0.3, 0.42, -0.34), vec(x * 0.8, 0.54, -0.5), vec(x * 1.4, 0.42, -0.64), vec(x * 1.5, 0.12, -0.67), vec(x * 1.2, -0.12, -0.62), vec(x * 0.9, -l, -0.54)], w, 0.08, { out: vec(0, 0.5, -1) }); }
    fringe(q, 4, 0.52, 0.4, 0.1, { end: 0.35 }); both((s) => lock(q, over(q, [s * 0.6, 0.95], [s * 1.1, -0.42], 1.05, 1.1, 0.08), 0.055, 0.035));
  },
  (q) => { // hime: blunt fringe, blunt cheek locks, long behind
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.68); fall(q, 1.3, () => -0.5, 1.13, 0.125, 0.05, { rise: 0.09, n: 6, end: 0.95, crown: [PI, 1.5], ext: (p) => [vec(p.x * 1.03, p.y - 0.2, p.z * 1.02), vec(p.x, p.y - 0.44, p.z)] }); fringe(q, 6, 0.72, 0.38, 0.092, { end: 0.97 }); both((s) => { lock(q, [...over(q, [s * 0.8, 1.2], [s * 1.12, 0.05], 1.06, 1.14, 0.09), vec(s * 0.36, -0.14, 0.12), vec(s * 0.355, -0.27, 0.12)], 0.095, 0.045, { end: 1 }); });
  },
  (q) => { // two braids
    cap(q.L, q.c, SOFT, 0.05, undefined, 0.72); both((s) => { for (let i = 0; i < 6; i++) { const a = [0.2, 0.55, 1.15, 1.9, 2.5, 3.0][i]; lock(q, over(q, [s * (i < 3 ? 0.06 : 2.9), 0.85 + Math.min(i, 3) * 0.22], [s * 1.95, -0.18], 1.04, 1.06, 0.05 + (i < 3 ? 0.03 : 0)), 0.1, 0.04, { end: 0.4 }); } const x = s * 0.37; band(q, vec(x, -0.11, -0.12), 0.07); for (let i = 0; i < 5; i++) q.L.ico(0.082 - i * 0.006, 0, q.c, { at: [x + s * (0.03 + (i % 2) * 0.024), -0.2 - i * 0.092, -0.09 + i * 0.012], rot: [i, s * 0.5, i * 2], s: [1, 0.86, 1], tint: 0.14 }); band(q, vec(x + s * 0.035, -0.64, -0.03), 0.05); lock(q, [vec(x + s * 0.035, -0.64, -0.03), vec(x + s * 0.04, -0.7, -0.02), vec(x + s * 0.04, -0.79, -0.01)], 0.05, 0.045, { root: 0.8 }); }); fringe(q, 4, 0.5, 0.42, 0.095, { end: 0.3 });
  },
  (q) => { // undercut: shaved sides with an edge, the top thrown over to one side
    cap(q.L, q.c, SHARP, q.low ? 0.015 : 0.03, FADE, 1); if (q.low) return; for (let i = 0; i < 6; i++) { const t = i / 5, z = 0.27 - t * 0.5; lock(q, [vec(-0.24, 0.27 + t * 0.02, z - 0.01), vec(-0.17, 0.43, z + 0.03), vec(0.02, 0.5 - t * 0.03, z + 0.04), vec(0.2, 0.44 - t * 0.03, z + 0.05), vec(0.33, 0.28, z + 0.05 - t * 0.02)], 0.088, 0.055, { root: 0.8, out: vec(0, 1, 0.25) }); } lock(q, [vec(-0.2, 0.3, 0.26), vec(-0.08, 0.42, 0.33), vec(0.1, 0.4, 0.36), vec(0.26, 0.26, 0.31), vec(0.3, 0.14, 0.27)], 0.08, 0.055, { root: 0.7, out: vec(0, 0.7, 1) }); both((s) => { for (const a of [0.25, 0.75]) lock(q, over(q, [s * (PI - a), 1.3], [s * (PI - a), 0.34], 1.07, 1.06, 0.06, 3), 0.1, 0.045, { root: 0.8 }); });
  },
];
export function drawHair(L: Lump, kind: number, c: string, hat: boolean) { STYLES[kind]({ L, c, low: hat, n: 0 }); }
