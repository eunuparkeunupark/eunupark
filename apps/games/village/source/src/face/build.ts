// A scanned face as a 3D head. Everything here runs in the browser: the camera frames never leave it.
// In: two or three frames of the same face (MediaPipe landmarks + picture), front and turned to each side.
//   1. every frame is turned back to "looking straight ahead" and the same 468 points are solved for from all frames at once
//      (turning the head is what gives the nose, cheeks and brow their real depth)
//   2. the frames are baked into one texture, evening out the light
//   3. the face is set into the character's skull, so hair and hats still fit
// Out: FaceData, small enough to keep in localStorage and hand to the people around you.
import * as THREE from 'three';
import { TRI, UV, XYZ } from '../../../../../chill/js/facemesh.js';
import { HEAD } from '../low/face';

export const NV = 468, TEX = 384;
/** the outline of the face, clockwise from the top of the forehead (as you look at it) */
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LIPS = new Set([78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]);
const LOWER_LIP = new Set([324, 318, 402, 317, 14, 87, 178, 88, 95]);
/** upper lid → lower lid, and the fold above it */
const LID: [number, number][] = [[246, 7], [161, 163], [160, 144], [159, 145], [158, 153], [157, 154], [173, 155], [466, 249], [388, 390], [387, 373], [386, 374], [385, 380], [384, 381], [398, 382]];
const FOLD: [number, number][] = [[247, 246], [30, 161], [29, 160], [27, 159], [28, 158], [56, 157], [190, 173], [467, 466], [260, 388], [259, 387], [257, 386], [258, 385], [286, 384], [414, 398]];
const BROW = new Set([70, 63, 105, 66, 107, 55, 65, 52, 53, 46, 300, 293, 334, 296, 336, 285, 295, 282, 283, 276]);
/** bare skin: forehead, cheeks, chin, nose */
const SKIN = [151, 108, 337, 69, 299, 104, 333, 68, 298, 116, 345, 123, 352, 147, 376, 213, 433, 192, 416, 135, 364, 169, 394, 50, 280, 101, 330, 205, 425, 9, 195, 199];

export interface View { lm: Float32Array; m: ArrayLike<number>; w: number; h: number; px: Uint8ClampedArray }
export interface FaceData { v: 1; p: string; t: string; s: string; e: string; hair: number; hc: string }
type V3 = [number, number, number];

const b64 = (b: Uint8Array) => { let s = ''; for (const v of b) s += String.fromCharCode(v); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const near: number[][] = (() => { const s = Array.from({ length: NV }, () => new Set<number>()); for (let i = 0; i < TRI.length; i += 3) for (let k = 0; k < 3; k++) { const a = TRI[i + k], b = TRI[i + ((k + 1) % 3)]; s[a].add(b); s[b].add(a); } return s.map((x) => [...x]); })();
/** rings in from the outline: 0 on it, 1, 2, … */
const depth = (() => { const d = new Array(NV).fill(99); let front = OVAL.slice(); front.forEach((i) => (d[i] = 0)); for (let n = 1; front.length; n++) { const next: number[] = []; for (const i of front) for (const j of near[i]) if (d[j] === 99) { d[j] = n; next.push(j); } front = next; } return d as number[]; })();

const normals = (p: Float32Array) => {
  const n = new Float32Array(p.length);
  for (let i = 0; i < TRI.length; i += 3) {
    const [a, b, c] = [TRI[i] * 3, TRI[i + 1] * 3, TRI[i + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
};
/** does the triangle list wind counter-clockwise seen from the front? (+1 / -1) */
const WIND = (() => { const n = normals(XYZ); let s = 0; for (let i = 2; i < n.length; i += 3) s += n[i]; return Math.sign(s); })();

/** best rotation + scale + shift taking a onto b (Horn) */
export function align(a: Float32Array, b: Float32Array, w?: Float32Array) {
  const n = a.length / 3, ca = [0, 0, 0], cb = [0, 0, 0]; let W = 0;
  for (let i = 0; i < n; i++) { const k = w ? w[i] : 1; W += k; for (let c = 0; c < 3; c++) { ca[c] += a[3 * i + c] * k; cb[c] += b[3 * i + c] * k; } }
  for (let c = 0; c < 3; c++) { ca[c] /= W; cb[c] /= W; }
  const S = new Float64Array(9); let va = 0, vb = 0;
  for (let i = 0; i < n; i++) { const k = w ? w[i] : 1; for (let r = 0; r < 3; r++) { const x = a[3 * i + r] - ca[r], yy = b[3 * i + r] - cb[r]; va += k * x * x; vb += k * yy * yy; for (let c = 0; c < 3; c++) S[r * 3 + c] += k * x * (b[3 * i + c] - cb[c]); } }
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = S;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]];
  const shift = N.reduce((m, r) => Math.max(m, r.reduce((s, v) => s + Math.abs(v), 0)), 0); let q = [1, 0.01, 0.01, 0.01];
  for (let it = 0; it < 400; it++) { const o = N.map((r, i) => r.reduce((s, v, j) => s + v * q[j], 0) + shift * q[i]), l = Math.hypot(...o) || 1; q = o.map((v) => v / l); }
  const [qw, qx, qy, qz] = q, R = [1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qw * qz), 2 * (qx * qz + qw * qy), 2 * (qx * qy + qw * qz), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qw * qx), 2 * (qx * qz - qw * qy), 2 * (qy * qz + qw * qx), 1 - 2 * (qx * qx + qy * qy)];
  const s = Math.sqrt(vb / va), t = [0, 1, 2].map((r) => cb[r] - s * (R[r * 3] * ca[0] + R[r * 3 + 1] * ca[1] + R[r * 3 + 2] * ca[2]));
  return { s, R, t };
}
/** landmarks as points in pixels, x right, y up, z towards the camera, with the close-up "big nose" taken out */
function points(v: View) {
  const q = new Float32Array(NV * 3);
  for (let i = 0; i < NV; i++) { q[3 * i] = (v.lm[3 * i] - 0.5) * v.w; q[3 * i + 1] = (0.5 - v.lm[3 * i + 1]) * v.h; q[3 * i + 2] = -v.lm[3 * i + 2] * v.w; }
  const cm = align(XYZ, q).s, D = clamp(-v.m[14], 18, 120) * cm;
  for (let i = 0; i < NV; i++) { const k = 1 - q[3 * i + 2] / D; q[3 * i] *= k; q[3 * i + 1] *= k; }
  return q;
}
/** how far the head is turned (yaw + = towards the right of the picture) and nodded, in degrees */
export const turned = (m: ArrayLike<number>) => ({ yaw: (Math.atan2(m[8], m[10]) * 180) / Math.PI, pitch: (Math.asin(clamp(-m[9], -1, 1)) * 180) / Math.PI });

/** all views → one set of points, in canonical centimetres */
export function solve(views: View[]) {
  const Q = views.map(points); let P = new Float32Array(XYZ);
  { const a = align(XYZ, Q[0]); const o = new Float32Array(NV * 3); for (let i = 0; i < NV; i++) { const d = [0, 1, 2].map((c) => (Q[0][3 * i + c] - a.t[c]) / a.s); for (let c = 0; c < 3; c++) o[3 * i + c] = a.R[c] * d[0] + a.R[3 + c] * d[1] + a.R[6 + c] * d[2]; } P = o; }
  let fits = Q.map((q) => align(P, q)); let seen: Float32Array[] = [];
  for (let round = 0; round < 3; round++) {
    const n = normals(P);
    seen = fits.map(({ R }) => { const w = new Float32Array(NV); for (let i = 0; i < NV; i++) w[i] = clamp((WIND * (R[6] * n[3 * i] + R[7] * n[3 * i + 1] + R[8] * n[3 * i + 2]) - 0.05) / 0.5); return w; });
    const o = new Float32Array(NV * 3);
    for (let i = 0; i < NV; i++) {
      const A = new THREE.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0), e = new Float64Array(9), b = [0, 0, 0];
      fits.forEach(({ R, s, t }, k) => {
        for (let r = 0; r < 3; r++) {
          const w = (r < 2 ? 1 : 0.12) * (k ? seen[k][i] * 0.8 + 0.01 : 0.35 + seen[0][i]), u = (Q[k][3 * i + r] - t[r]) / s;
          for (let c = 0; c < 3; c++) { b[c] += w * R[r * 3 + c] * u; for (let d = 0; d < 3; d++) e[c * 3 + d] += w * R[r * 3 + c] * R[r * 3 + d]; }
        }
      });
      A.set(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8]).invert(); const v = new THREE.Vector3(...(b as V3)).applyMatrix3(A); o[3 * i] = v.x; o[3 * i + 1] = v.y; o[3 * i + 2] = v.z;
    }
    P = o; fits = Q.map((q, k) => align(P, q, seen[k]));
  }
  return { P, fits, seen };
}

const pick = (v: View, x: number, y: number, out: number[]) => {
  x = clamp(x, 0, 1) * (v.w - 1.001); y = clamp(y, 0, 1) * (v.h - 1.001); const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = (y0 * v.w + x0) * 4, j = i + v.w * 4, p = v.px;
  for (let c = 0; c < 3; c++) out[c] = (p[i + c] * (1 - fx) + p[i + 4 + c] * fx) * (1 - fy) + (p[j + c] * (1 - fx) + p[j + 4 + c] * fx) * fy;
};
const lum = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const median = (a: number[]) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
const hex = (c: number[]) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');

/** views → texture pixels (TEX x TEX RGBA), skin colour, colour along the outline */
export function bake(views: View[], P: Float32Array, seen: Float32Array[]) {
  const N = normals(P), nz = (i: number) => WIND * N[3 * i + 2];
  /** a small average round a landmark */
  const dab = (v: View, i: number) => { const o = [0, 0, 0], t = [0, 0, 0]; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { pick(v, v.lm[3 * i] + (a * 3) / v.w, v.lm[3 * i + 1] + (b * 3) / v.h, t); for (let c = 0; c < 3; c++) o[c] += t[c] / 9; } return o; };
  const col = views.map((v) => Array.from({ length: NV }, (_, i) => dab(v, i)));
  // side pictures are brought to the colour of the front one where both see the same skin
  const gain = views.map((_, k) => { if (!k) return [1, 1, 1]; const r: number[][] = [[], [], []]; for (const i of SKIN) if (seen[k][i] > 0.35 && seen[0][i] > 0.35) for (let c = 0; c < 3; c++) r[c].push((col[0][i][c] + 4) / (col[k][i][c] + 4)); return r.map((x) => (x.length ? clamp(median(x), 0.6, 1.7) : 1)); });
  const weight = (k: number, i: number) => { const mid = clamp((4.3 - Math.abs(XYZ[3 * i])) / 1.5); return k ? seen[k][i] ** 2 * (1 - 0.97 * mid) : 0.02 + seen[0][i] ** 2 * (1 + 2 * mid); };
  const at = Array.from({ length: NV }, (_, i) => { const o = [0, 0, 0]; let W = 0; views.forEach((_, k) => { const w = weight(k, i); W += w; for (let c = 0; c < 3; c++) o[c] += col[k][i][c] * gain[k][c] * w; }); return o.map((v) => v / W); });
  let skin = [0, 1, 2].map((c) => median(SKIN.map((i) => at[i][c])));
  // light from one side: fit brightness = a + b·nx + c·ny over the skin and take most of it out
  const use = SKIN.filter((i) => { const l = lum(at[i]) / lum(skin); return l > 0.5 && l < 1.6; }), A = new THREE.Matrix3(), e = new Float64Array(9), y = [0, 0, 0];
  for (const i of use) { const r = [1, WIND * N[3 * i], WIND * N[3 * i + 1]], l = Math.log(lum(at[i]) + 1); for (let a = 0; a < 3; a++) { y[a] += r[a] * l; for (let b = 0; b < 3; b++) e[a * 3 + b] += r[a] * r[b] + (a === b && a ? 0.15 : 0); } }
  A.set(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8]).invert(); const fit = new THREE.Vector3(...(y as V3)).applyMatrix3(A);
  const even = Array.from({ length: NV }, (_, i) => clamp(Math.exp(-0.75 * (fit.y * WIND * N[3 * i] + fit.z * WIND * N[3 * i + 1])), 0.6, 1.6));
  for (let i = 0; i < NV; i++) at[i] = at[i].map((v) => v * even[i]); skin = [0, 1, 2].map((c) => median(SKIN.map((i) => at[i][c])));
  // colour along the outline: from a little inside it, never hair or background
  const S = lum(skin); let ring = OVAL.map((i) => { const inner = near[i].filter((j) => depth[j] === 1), o = [0, 0, 0]; for (const j of inner) for (let c = 0; c < 3; c++) o[c] += at[j][c] / inner.length; const off = Math.hypot(o[0] - skin[0], o[1] - skin[1], o[2] - skin[2]) / (S + 1), k = clamp((off - 0.14) / 0.16); return o.map((v, c) => v + (skin[c] - v) * (0.35 + 0.65 * k)); });
  for (let n = 0; n < 4; n++) ring = ring.map((v, i) => v.map((x, c) => x * 0.5 + (ring[(i + 1) % 36][c] + ring[(i + 35) % 36][c]) * 0.25));
  // every point knows the outline colour nearest to it; the picture fades into it over two rings
  const edge: number[][] = Array.from({ length: NV }, () => skin.slice()); OVAL.forEach((i, k) => (edge[i] = ring[k]));
  for (let n = 0; n < 40; n++) for (let i = 0; i < NV; i++) if (depth[i]) edge[i] = [0, 1, 2].map((c) => near[i].reduce((s, j) => s + edge[j][c], 0) / near[i].length);
  const keep = depth.map((d, i) => (d === 0 ? 0 : d > 3 || BROW.has(i) ? 1 : (d === 1 ? 0.62 : 1) * (1 - clamp((0.74 - lum(at[i]) / S) / 0.2) * (d === 3 ? 0.5 : 1)))); // and hair hanging into it is left out
  const out = new Uint8ClampedArray(TEX * TEX * 4), t = [0, 0, 0]; for (let i = 0; i < TEX * TEX; i++) { out[4 * i] = skin[0]; out[4 * i + 1] = skin[1]; out[4 * i + 2] = skin[2]; out[4 * i + 3] = 255; }
  const W = views.map((_, k) => Array.from({ length: NV }, (_, i) => weight(k, i)));
  for (let f = 0; f < TRI.length; f += 3) {
    const v = [TRI[f], TRI[f + 1], TRI[f + 2]], X = v.map((i) => UV[2 * i] * TEX), Y = v.map((i) => UV[2 * i + 1] * TEX), area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(area) < 1e-6) continue;
    for (let py = Math.max(0, Math.floor(Math.min(...Y)) - 1); py <= Math.min(TEX - 1, Math.ceil(Math.max(...Y)) + 1); py++) for (let px = Math.max(0, Math.floor(Math.min(...X)) - 1); px <= Math.min(TEX - 1, Math.ceil(Math.max(...X)) + 1); px++) {
      const x = px + 0.5, yy = py + 0.5; let b = ((x - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (yy - Y[0])) / area, c = ((X[1] - X[0]) * (yy - Y[0]) - (x - X[0]) * (Y[1] - Y[0])) / area, a = 1 - b - c; const m = Math.min(a, b, c); if (m < -0.08) continue;
      if (m < 0) { a = Math.max(0, a); b = Math.max(0, b); c = Math.max(0, c); const q = a + b + c; a /= q; b /= q; c /= q; }
      const B = [a, b, c], mix = (g: (i: number) => number) => g(v[0]) * B[0] + g(v[1]) * B[1] + g(v[2]) * B[2], o = [0, 0, 0]; let w = 0;
      for (let k = 0; k < views.length; k++) { const q = mix((i) => W[k][i]); if (q < 0.004) continue; const V = views[k]; pick(V, mix((i) => V.lm[3 * i]), mix((i) => V.lm[3 * i + 1]), t); w += q; for (let ch = 0; ch < 3; ch++) o[ch] += t[ch] * gain[k][ch] * q; }
      const k = mix((i) => keep[i]), l = mix((i) => even[i]), i = (py * TEX + px) * 4; for (let ch = 0; ch < 3; ch++) { const g = mix((n) => edge[n][ch]); out[i + ch] = g + ((o[ch] / (w || 1)) * l - g) * k; }
    }
  }
  return { px: out, skin: hex(skin), ring: Uint8Array.from(ring.flat().map((v) => clamp(v, 0, 255))), nz };
}

/** canonical points → inside the character's skull */
export function seat(P: Float32Array) {
  const y = (i: number) => P[3 * i + 1], eye = [33, 133, 362, 263], mean = (a: number[], c: number) => a.reduce((s, i) => s + P[3 * i + c], 0) / a.length;
  const ey = mean(eye, 1), k = -HEAD.chin / (ey - y(152)), cx = (P[3 * 234] + P[3 * 454]) / 2, half = (P[3 * 454] - P[3 * 234]) / 2, kx = clamp(0.298 / half, k * 0.94, k * 1.16), ez = mean([33, 263], 2);
  const o = new Float32Array(NV * 3), d = new THREE.Vector3();
  for (let i = 0; i < NV; i++) {
    d.set((P[3 * i] - cx) * kx, (P[3 * i + 1] - ey) * k, (P[3 * i + 2] - ez) * k + 0.2);
    const t = clamp((d.y - 0.1) / 0.12), r = d.length(), lim = skullR(d.x, d.y, d.z); if (t) d.multiplyScalar(1 + (lim / r - 1) * t); // the forehead lies on the skull, under the hair
    o[3 * i] = d.x; o[3 * i + 1] = d.y; o[3 * i + 2] = d.z;
  }
  return o;
}
/** distance to the skull in a direction; under the eyes the back pulls in towards the nape */
function skullR(x: number, y: number, z: number) {
  const l = Math.hypot(x, y, z) || 1, n = 2.5, q = (v: number, a: number) => Math.abs(v / l / a) ** n, low = y < 0 ? -y / l : 0, back = z < 0 ? -z / l : 0;
  return Math.pow(q(x, HEAD.half * 0.985) + q(y, HEAD.top * 0.985) + q(z, (z > 0 ? HEAD.front : HEAD.back) * 0.985), -1 / n) * (1 - 0.16 * low * (0.4 + back));
}

const ROWS = 14;
const DARK = new THREE.MeshLambertMaterial({ color: '#3b1719' });
export interface Worn { mesh: THREE.Mesh; skin: string; blink(k: number): void; talk(k: number): void; dispose(): void }
/** data → a head to put on a character */
export function wear(f: FaceData, done?: () => void): Worn {
  const q = new Int16Array(unb64(f.p).buffer), ring = unb64(f.e), pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], mouth: number[] = [], c = new THREE.Color();
  for (let i = 0; i < NV; i++) { pos.push(q[3 * i] / 20000, q[3 * i + 1] / 20000, q[3 * i + 2] / 20000); uv.push(UV[2 * i], 1 - UV[2 * i + 1]); col.push(1, 1, 1); }
  for (let i = 0; i < TRI.length; i += 3) { const t = WIND > 0 ? [TRI[i], TRI[i + 1], TRI[i + 2]] : [TRI[i], TRI[i + 2], TRI[i + 1]]; (t.every((v) => LIPS.has(v)) ? mouth : idx).push(...t); }
  // the rest of the head: from the outline round to one point at the back
  const at = (k: number) => new THREE.Vector3(pos[3 * OVAL[k]], pos[3 * OVAL[k] + 1], pos[3 * OVAL[k] + 2]), pole = new THREE.Vector3(0, -0.06, -1).normalize(), first = NV, tone = new THREE.Color(f.s);
  for (let r = 0; r <= ROWS; r++) for (let k = 0; k < 36; k++) {
    const b = at(k), t = r / ROWS, d = b.clone().normalize(), a = d.angleTo(pole), s = Math.sin(a), e = d.clone().multiplyScalar(Math.sin((1 - t) * a) / s).addScaledVector(pole, Math.sin(t * a) / s), g = clamp(t / 0.34), n = g * g * (3 - 2 * g);
    e.multiplyScalar(b.length() + (skullR(e.x, e.y, e.z) - b.length()) * n); pos.push(e.x, e.y, e.z); uv.push(0.004, 0.996);
    c.setRGB(ring[3 * k] / 255, ring[3 * k + 1] / 255, ring[3 * k + 2] / 255, THREE.SRGBColorSpace).lerp(tone, clamp(t / 0.3)); col.push(c.r, c.g, c.b);
  }
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < 36; k++) { const a = first + r * 36 + k, b = first + r * 36 + ((k + 1) % 36); idx.push(a, b, a + 36, b, b + 36, a + 36); }
  const g = new THREE.BufferGeometry(), P = new THREE.Float32BufferAttribute(pos, 3), all = pos.length / 3; g.setAttribute('position', P).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const cut = idx.length; g.setIndex([...idx, ...mouth]); g.addGroup(0, cut, 0); g.addGroup(cut, mouth.length, 1); g.computeVertexNormals();
  // the seam and the pole are several points in one place: give them one normal
  const N = g.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
  OVAL.forEach((i, k) => { v.fromBufferAttribute(N, i).add(w.fromBufferAttribute(N, first + k)).normalize(); N.setXYZ(i, v.x, v.y, v.z); N.setXYZ(first + k, v.x, v.y, v.z); });
  for (let k = 0; k < 36; k++) N.setXYZ(first + ROWS * 36 + k, pole.x, pole.y, pole.z);
  // two shapes to blend to: eyes shut, mouth open
  const shut = new Float32Array(all * 3), open = new Float32Array(all * 3), p = (i: number, a: number) => pos[3 * i + a];
  for (const [u, l] of LID) for (let a = 0; a < 3; a++) shut[3 * u + a] = (p(l, a) - p(u, a)) * 0.94 + (a === 2 ? 0.006 : 0);
  for (const [o, u] of FOLD) for (let a = 0; a < 3; a++) shut[3 * o + a] = shut[3 * u + a] * 0.3;
  const lipY = p(13, 1), chinY = p(152, 1), wide = Math.abs(p(308, 0) - p(78, 0)) / 2 || 0.1;
  for (let i = 0; i < NV; i++) { if (!LOWER_LIP.has(i) && (p(i, 1) > lipY - 0.004 || LIPS.has(i))) continue; const x = (p(i, 0) - p(13, 0)) / (wide * 1.15), k = clamp(1 - x * x) * clamp((p(i, 1) - chinY) / (lipY - chinY) * 1.6) * (depth[i] ? 1 : 0); open[3 * i + 1] = -0.055 * k; open[3 * i + 2] = -0.012 * k; }
  g.morphAttributes.position = [new THREE.Float32BufferAttribute(shut, 3), new THREE.Float32BufferAttribute(open, 3)]; g.morphTargetsRelative = true;
  const tex = new THREE.Texture(); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const im = new Image(); im.onload = () => { // a white corner for the parts that only use their own colour
    const cv = document.createElement('canvas'); cv.width = cv.height = TEX; const x = cv.getContext('2d')!; x.drawImage(im, 0, 0, TEX, TEX); x.fillStyle = '#fff'; x.fillRect(0, 0, 6, 6); tex.image = cv; tex.needsUpdate = true; mat.needsUpdate = true; mat.map = tex; done?.(); }; im.src = f.t;
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), mesh = new THREE.Mesh(g, [mat, mat]); mesh.castShadow = mesh.receiveShadow = true; mesh.updateMorphTargets(); const m = mesh.morphTargetInfluences!;
  return {
    mesh, skin: f.s, blink: (k) => { m[0] = k; },
    talk: (k) => { m[1] = k; (mesh.material as THREE.Material[])[1] = k > 0.12 ? DARK : mat; },
    dispose: () => { g.dispose(); tex.dispose(); mat.dispose(); },
  };
}

/** the whole scan: pictures in, a head out. `hair` comes from the hair model */
export async function make(views: View[], hair: { style: number; color: string }): Promise<FaceData> {
  const { P, seen } = solve(views), b = bake(views, P, seen), h = seat(P), cv = document.createElement('canvas'); cv.width = cv.height = TEX;
  cv.getContext('2d')!.putImageData(new ImageData(b.px, TEX, TEX), 0, 0);
  const q = new Int16Array(NV * 3); for (let i = 0; i < q.length; i++) q[i] = Math.round(clamp(h[i], -1.5, 1.5) * 20000);
  let t = ''; for (const k of [0.86, 0.78, 0.68, 0.55, 0.4]) { t = cv.toDataURL('image/jpeg', k); if (t.length < 46000) break; }
  return { v: 1, p: b64(new Uint8Array(q.buffer)), t, s: b.skin, e: b64(b.ring), hair: hair.style, hc: hair.color };
}
/** a face from storage or from someone else: exactly the right shape and size, or nothing */
export function cleanFace(o: unknown): FaceData | null {
  const f = o as FaceData; if (!f || typeof f !== 'object' || f.v !== 1) return null;
  const ok = typeof f.p === 'string' && f.p.length === 3744 && typeof f.e === 'string' && f.e.length === 144 && /^[A-Za-z0-9+/=]+$/.test(f.p + f.e) && typeof f.t === 'string' && f.t.length < 60000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f.t) && /^#[0-9a-f]{6}$/.test(f.s) && /^#[0-9a-f]{6}$/.test(f.hc) && Number.isInteger(f.hair) && f.hair >= 0 && f.hair < 8;
  if (!ok) return null;
  try { const q = new Int16Array(unb64(f.p).buffer); if (q.length !== NV * 3 || unb64(f.e).length !== 108) return null; for (let i = 0; i < NV; i++) if (Math.hypot(q[3 * i], q[3 * i + 1], q[3 * i + 2]) > 14000) return null; } catch { return null; }
  return { v: 1, p: f.p, t: f.t, s: f.s, e: f.e, hair: f.hair, hc: f.hc };
}
