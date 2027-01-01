// The Village character: two heads tall, a simple body with sleeves, white hands and feet, a smooth long face (face.ts), and a small wardrobe.
import * as THREE from 'three';
import { HEAD, LID_OPEN, ears, features, headMesh, makeEye, soft, wrap } from './face';
import { Lump } from './kit';
import { wear, type FaceData, type Worn } from '../face/build';
import { play, rest, type Rig } from '../play/moves';

export const HAIRS = ['빡빡이', '버즈컷', '뾰족머리', '단발', '똥머리', '포니테일', '뽀글머리', '가르마'];
export const HATS = ['없음', '밀짚모자', '캡모자', '비니', '고깔모자'];
export const HAIR_COLORS = ['#2a2320', '#6b4226', '#c08a3e', '#a8432c', '#d9d9d6'];
/** hair colour taken from the face scan */
export const MY_HAIR = HAIR_COLORS.length;
export const TOPS = ['#6aa84f', '#3d78b8', '#c9483b', '#e0a13a', '#8b5aa8', '#16181d', '#f2f0ea', '#e58fa5'];
export const PANTS = ['#3b4a63', '#6b5340', '#2b2d33', '#8d9097', '#5d7450', '#d8c7a4'];
export const WEARS = ['체크무늬 멜빵', '티셔츠'];
export interface Look { wear: number; hair: number; hc: number; hat: number; top: number; pants: number }
export const PARTS: { key: keyof Look; n: number }[] = [
  { key: 'hair', n: HAIRS.length }, { key: 'hc', n: HAIR_COLORS.length + 1 }, { key: 'hat', n: HATS.length }, { key: 'wear', n: WEARS.length }, { key: 'top', n: TOPS.length }, { key: 'pants', n: PANTS.length },
];
export const DEFAULT_LOOK: Look = { wear: 0, hair: 0, hc: 0, hat: 0, top: 2, pants: 0 };
/** whatever was stored, as a look we can draw */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out = { ...DEFAULT_LOOK };
  for (const { key, n } of PARTS) { const x = o[key]; if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[key] = x; }
  return out;
}
/** six digits, to send along with where I am */
const KEYS: (keyof Look)[] = ['wear', 'hair', 'hc', 'hat', 'top', 'pants'];
export const packLook = (l: Look) => KEYS.map((k) => l[k]).join('');
export const openLook = (s: string | null) => cleanLook(s && s.length === 6 ? Object.fromEntries(KEYS.map((k, i) => [k, +s[i]])) : null);

const WHITE = '#f7f5f0', R = 0.43;
/** hair tuft: a fat cone growing out of the head in direction (a around, e up) */
const tuft = (L: Lump, a: number, e: number, len: number, r: number, c: string, seg = 8) => {
  const d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
  L.cyl(0, r, len, seg, c, { at: [d.x * R * 0.82, d.y * R * 0.82, d.z * R * 0.82], rot: [q.x, q.y, q.z], tint: 0.03 });
};
/** a cap of hair over the skull: ends at `brow` over the face and at `hem` round the sides and back (heights on a unit ball) */
const shell = (L: Lump, k: number, hem: number, brow: number, c: string, top = 1) => {
  const n = 44, rows = 9, c0 = new THREE.Color(c), at = (i: number, j: number, q: number) => {
    const a = (i / n) * Math.PI * 2, f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), t = Math.min(1, Math.max(0, (f - 0.98) / 0.24)), ear = hem < 0 && hem > -0.5 ? Math.max(0, 1 - ((f - 1.72) / 0.42) ** 2) : 0, end = brow + (hem + (0.16 - hem) * Math.sqrt(ear) - brow) * t * t * (3 - 2 * t); // goes round the ear
    const e = Math.asin(top) + (Math.asin(Math.min(end, top)) - Math.asin(top)) * (j / rows), v = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(R * q); L.warp?.(v); return v;
  };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => { L.tri(a, b, d, c0); L.tri(b, e, d, c0); };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < rows; j++) { quad(at(i, j, k), at(i, j + 1, k), at(i + 1, j, k), at(i + 1, j + 1, k)); quad(at(i + 1, j, k * 0.94), at(i + 1, j + 1, k * 0.94), at(i, j, k * 0.94), at(i, j + 1, k * 0.94)); }
    quad(at(i, rows, k), at(i, rows, k * 0.94), at(i + 1, rows, k), at(i + 1, rows, k * 0.94));
  }
};
function hair(L: Lump, kind: number, c: string, hat: number) {
  if (!kind) return;
  const low = hat > 0, top = low ? 0.5 : 1, fit = low ? 1.035 : 0; // under a hat only the part below it, close to the head
  if (kind === 1) { shell(L, fit || 1.09, 0.1, 0.55, c, top); return; }
  if (kind === 2) {
    shell(L, fit || 1.09, -0.05, 0.5, c, top);
    if (low) return;
    for (let i = 0; i < 9; i++) tuft(L, (i / 9) * Math.PI * 2, 0.62, 0.3, 0.15, c);
    for (let i = 0; i < 5; i++) tuft(L, (i / 5) * Math.PI * 2 + 0.3, 1.1, 0.32, 0.16, c);
    tuft(L, 0, Math.PI / 2, 0.34, 0.16, c); return;
  }
  if (kind === 3) { shell(L, low ? 1.05 : 1.13, -0.62, 0.46, c, top); return; }
  if (kind === 4) { shell(L, fit || 1.09, -0.25, 0.5, c, top); if (!low) L.ico(0.2, 3, c, { at: [0, R * 1.22, -0.08], tint: 0.03 }); return; }
  if (kind === 5) {
    shell(L, fit || 1.09, -0.25, 0.5, c, top);
    L.ico(0.1, 2, '#c9483b', { at: [0, 0.12, -R * 1.1] });
    L.ico(0.16, 3, c, { at: [0, 0.02, -R * 1.34], s: [0.9, 1.15, 0.9], tint: 0.03 });
    L.cyl(0.14, 0, 0.44, 14, c, { at: [0, -0.48, -R * 1.42], rot: [0.12, 0, 0], tint: 0.03 }); return;
  }
  if (kind === 6) {
    const n = low ? 9 : 22;
    for (let i = 0; i < n; i++) {
      const y = low ? 0.06 : 1 - (i / (n - 1)) * 1.05, a = i * (low ? (Math.PI * 2) / n : 2.4), r = Math.sqrt(Math.max(0, 1 - y * y));
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (z > 0.35 && y < 0.5) continue;
      L.ico(low ? 0.14 : 0.19, 2, c, { at: [x * R * 0.98, y * R * 0.98, z * R * 0.98], rot: [a, y * 3, 0], tint: 0.03 });
    }
    return;
  }
  shell(L, fit || 1.09, -0.3, 0.62, c, top); // parted hair: two swept wedges
  if (low) return;
  L.ico(0.27, 3, c, { at: [-0.13, 0.36, 0.14], s: [1.15, 0.5, 0.9], rot: [0.5, 0, 0.5], tint: 0.03 });
  L.ico(0.22, 3, c, { at: [0.2, 0.33, 0.16], s: [1, 0.5, 0.9], rot: [0.5, 0, -0.6], tint: 0.03 });
}
function hat(L: Lump, kind: number) {
  // a dome that hugs the skull all round, so nothing pokes through
  const dome = (k: number, from: number, c: string) => shell(L, k, from, from, c);
  if (kind === 1) {
    L.cyl(0.6, 0.7, 0.06, 28, '#dfb75f', { at: [0, 0.22, 0], tint: 0.09 }).cyl(0.31, 0.46, 0.27, 28, '#e7c26d', { at: [0, 0.27, 0], tint: 0.09 }).cyl(0.462, 0.485, 0.08, 28, '#c9483b', { at: [0, 0.275, 0] });
  } else if (kind === 2) {
    dome(1.13, 0.43, '#3d78b8'); L.box(0.46, 0.045, 0.3, '#2c5b90', { at: [0, 0.235, 0.56], rot: [0.14, 0, 0] }).ico(0.045, 2, '#f2f0ea', { at: [0, 0.49, 0] });
  } else if (kind === 3) {
    dome(1.15, 0.5, '#c9483b'); L.cyl(0.47, 0.5, 0.12, 28, '#f2f0ea', { at: [0, 0.2, 0] }).ico(0.11, 2, '#f2f0ea', { at: [0, 0.57, 0] });
  } else if (kind === 4) {
    dome(1.1, 0.4, '#5b4a9c'); L.cyl(0, 0.42, 0.72, 24, '#5b4a9c', { at: [0, 0.34, -0.02], rot: [-0.1, 0, 0] }).cyl(0.62, 0.68, 0.05, 28, '#4a3c82', { at: [0, 0.21, 0] });
  }
}

/** the torso from the sheet: a cone from the jaw down to the feet, a little flat front to back */
const TORSO = { y0: 0.1, y1: 0.84, r0: 0.315, r1: 0.18, flat: 0.84 };
const skin = (a: number, y: number, out = 0) => {
  const t = (y - TORSO.y0) / (TORSO.y1 - TORSO.y0), r = TORSO.r0 + (TORSO.r1 - TORSO.r0) * t + out;
  return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r * TORSO.flat);
};
/** a patch that lies on the torso between angles a0..a1 and heights y0..y1 */
function patch(L: Lump, a0: number, a1: number, y0: number, y1: number, out: number, color: string, tone = 1, cols = 1, rows = 1) {
  const c = new THREE.Color();
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const u0 = a0 + ((a1 - a0) * i) / cols, u1 = a0 + ((a1 - a0) * (i + 1)) / cols, v0 = y0 + ((y1 - y0) * j) / rows, v1 = y0 + ((y1 - y0) * (j + 1)) / rows;
    const A = skin(u0, v0, out), B = skin(u1, v0, out), C = skin(u1, v1, out), D = skin(u0, v1, out);
    c.set(color).multiplyScalar(tone); L.tri(A, B, C, c); L.tri(A, C, D, c);
    if (!out) continue; // cloth has an edge: close the gap down to the shirt
    const edge = (p: THREE.Vector3, q: THREE.Vector3, pu: number, pv: number, qu: number, qv: number) => { const e = skin(pu, pv), f = skin(qu, qv); L.tri(p, e, f, c); L.tri(p, f, q, c); };
    if (j === 0) edge(A, B, u0, v0, u1, v0); if (j === rows - 1) edge(C, D, u1, v1, u0, v1);
    if (a1 - a0 < 6) { if (i === 0) edge(D, A, u0, v1, u0, v0); if (i === cols - 1) edge(B, C, u1, v0, u1, v1); }
  }
}
function torso(L: Lump, wear: number, top: string, pants: string) {
  const N = 40, T = Math.PI * 2, { y0, y1 } = TORSO, waist = 0.34, rows = 8, c = new THREE.Color();
  // trousers and the underside
  patch(L, 0, T, y0, waist, wear ? 0 : 0.012, pants, 1, N, 2);
  for (let i = 0; i < N; i++) { c.set(pants).multiplyScalar(0.7); const o = wear ? 0 : 0.012; L.tri(new THREE.Vector3(0, y0, 0), skin(((i + 1) / N) * T, y0, o), skin((i / N) * T, y0, o), c); }
  if (wear) { patch(L, 0, T, waist, y1, 0, top, 1, N, 4); return; }
  // gingham shirt: every cell is its own facet pair
  for (let i = 0; i < N; i++) for (let j = 0; j < rows; j++) {
    const a = (i >> 1) % 2, b = j % 2, h = (y1 - waist) / rows;
    c.set(top).lerp(new THREE.Color('#fbf7ee'), a && b ? 0.86 : a || b ? 0.42 : 0); patch(L, (i / N) * T, ((i + 1) / N) * T, waist + h * j, waist + h * (j + 1), 0, '#' + c.getHexString());
  }
  // bib, pocket, waistband, straps front and back, brass buttons
  const o = 0.02;
  patch(L, 0, T, waist - 0.05, waist + 0.012, 0.013, pants, 0.8, N, 1);
  patch(L, -0.62, 0.62, waist, 0.6, o, pants, 1.06, 10, 2); patch(L, -0.62, 0.62, 0.575, 0.6, o + 0.01, pants, 0.8, 10, 1); patch(L, -0.3, 0.3, 0.42, 0.54, o + 0.012, pants, 0.86, 5, 1); patch(L, -0.3, 0.3, 0.52, 0.54, o + 0.02, pants, 1.15, 5, 1);
  for (const s of [-1, 1]) {
    patch(L, s * 0.52 - 0.13, s * 0.52 + 0.13, 0.57, y1, o + 0.004, pants, 0.92, 3, 3);
    patch(L, Math.PI + s * 0.42 - 0.13, Math.PI + s * 0.42 + 0.13, waist, y1, o, pants, 0.92, 3, 4);
    const p = skin(s * 0.52, 0.59, o + 0.022); L.ico(0.024, 2, '#e8b93c', { at: [p.x, p.y, p.z] });
  }
}

/** a bent sleeve with a hand at the end; drawn hanging from the shoulder at 0,0,0. s = side */
function arm(L: Lump, s: number, wear: number, top: string, WHITE: string) {
  const path = new THREE.CatmullRomCurve3([[-0.05, 0.03, 0], [0.045, -0.06, 0], [0.105, -0.19, 0.005], [0.13, -0.3, 0.045]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z))), rows = 10, seg = 16, cuff = 8, c = new THREE.Color(), white = new THREE.Color('#fbf7ee');
  const ring = (j: number, r: number) => { const t = j / rows, p = path.getPoint(t), d = path.getTangent(t), u = new THREE.Vector3(0, 0, 1).cross(d).normalize(), w = d.clone().cross(u); return Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); }); };
  const band = (A: THREE.Vector3[], B: THREE.Vector3[], col: (i: number) => void) => { for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; col(i); L.tri(A[i], A[k], B[i], c); L.tri(A[k], B[k], B[i], c); } };
  const size = (j: number) => 0.082 - (j / rows) * 0.016;
  for (let j = 0; j < cuff; j++) band(ring(j, size(j)), ring(j + 1, size(j + 1)), (i) => { c.set(top); if (!wear) { const a = (i >> 1) % 2, b = j % 2; c.lerp(white, a && b ? 0.86 : a || b ? 0.42 : 0); } });
  band(ring(cuff - 0.5, size(cuff) + 0.012), ring(cuff + 0.25, size(cuff) + 0.012), () => c.set(top).multiplyScalar(0.86)); band(ring(cuff + 0.25, size(cuff) + 0.012), ring(cuff + 0.25, 0.04), () => c.set(top).multiplyScalar(0.7));
  band(ring(cuff, 0.05), ring(rows, 0.048), () => c.set(WHITE));
  const e = path.getPoint(1); // a mitten: palm and thumb
  L.ico(1, 3, WHITE, { at: [e.x + s * 0.008, e.y - 0.045, e.z + 0.008], s: [0.074, 0.09, 0.08], tint: 0 }).ico(1, 2, WHITE, { at: [e.x - s * 0.035, e.y - 0.025, e.z + 0.072], rot: [0.5, 0, s * 0.3], s: [0.029, 0.045, 0.031], tint: 0 });
}

export interface Person {
  root: THREE.Group; head: THREE.Group; feetY: number;
  /** face = a scanned face to wear instead of the built-in one */
  set(l: Look, face?: FaceData | null, done?: () => void): void;
  /** act = a move from play/moves.ts that began `since` seconds ago */
  pose(t: number, speed: number, air: boolean, dt: number, act?: string | null, since?: number): void;
  /** seen from its own eyes: no head, hands held up in front */
  inside(pitch: number): void;
  blink(t: number): void;
  /** how loud this one is talking, 0..1 */
  talk(level: number, dt: number): void;
  dispose(): void;
}

export function makePerson(look: Look, face: FaceData | null = null): Person {
  const root = new THREE.Group(), all = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), feet: THREE.Group[] = [], arms: THREE.Group[] = [], plain = new THREE.Group();
  root.add(all); all.add(body); body.add(head); head.position.y = HEAD.eyeY; head.add(plain); plain.add(headMesh(), features());
  const eyes = [1, -1].map((s) => { const e = makeEye(s); plain.add(e.g); return e; }), mouth = soft(new Lump(3).ico(1, 2, '#3b1719', { at: [0, 0, 0], tint: 0 }), 1.3, false); mouth.position.set(0, -0.283, 0.322); mouth.visible = false; plain.add(mouth);
  for (const s of [-1, 1]) {
    const foot = new THREE.Group(); foot.position.set(s * 0.17, 0.34, 0); all.add(foot); feet.push(foot);
    foot.add(soft(new Lump(11).ico(1, 3, WHITE, { at: [0, -0.27, 0.08], s: [0.15, 0.078, 0.24], tint: 0 })));
    const a = new THREE.Group(); a.position.set(s * 0.18, 0.72, 0); body.add(a); arms.push(a);
  }
  const rig: Rig = { body, head, arms, feet, all };
  let dress: THREE.Mesh[] = [], worn: Worn | null = null, wears: FaceData | null = null;
  const put = (p: THREE.Object3D, L: Lump, crease = 0.7) => { const m = soft(L, crease); p.add(m); dress.push(m); };
  const set = (l: Look, f: FaceData | null = wears, done?: () => void) => {
    for (const m of dress) { m.removeFromParent(); m.geometry.dispose(); } dress = [];
    if (f !== wears || (f && !worn)) { if (worn) { worn.mesh.removeFromParent(); worn.dispose(); worn = null; } wears = f; if (f) { worn = wear(f, done); head.add(worn.mesh); } plain.visible = !f; }
    const tone = f ? f.s : null;
    const t = new Lump(7); torso(t, l.wear, TOPS[l.top], PANTS[l.pants]); put(body, t);
    arms.forEach((g, i) => { const a = new Lump(13); arm(a, i ? 1 : -1, l.wear, TOPS[l.top], tone ?? WHITE); put(g, a); });
    if (l.hair !== 3 && l.hair !== 6) { const e = ears(tone); head.add(e); dress.push(e); }
    const h = new Lump(9), hue = HAIR_COLORS[l.hc] ?? f?.hc ?? HAIR_COLORS[0]; h.warp = wrap(R); hair(h, l.hair, hue, l.hat); hat(h, l.hat); if (l.hair || l.hat) put(head, h);
  };
  set(look, face); for (const e of eyes) e.lid.rotation.x = LID_OPEN;
  let acting = false, phase = 0, swing = 0, said = 0;
  return {
    root, head, set, feetY: 0,
    pose(t, speed, air, dt, act = null, since = 0) {
      head.visible = dress[0].visible = true; acting = !!act; rest(rig); if (act) { swing = 0; play(rig, act, since); return; }
      const k = Math.min(1, speed / 4.5); swing += (k - swing) * (1 - Math.exp(-12 * dt)); phase += dt * (5 + speed * 1.3);
      const s = Math.sin(phase) * swing;
      if (air) { feet[0].rotation.x = -0.45; feet[1].rotation.x = 0.4; arms[0].rotation.set(-0.3, 0, -1.9); arms[1].rotation.set(-0.3, 0, 1.9); }
      else {
        feet[0].rotation.x = -s * 0.75; feet[1].rotation.x = s * 0.75; const calm = Math.sin(t * 1.9) * 0.05 * (1 - swing);
        arms[0].rotation.set(s * 0.95, 0, -calm); arms[1].rotation.set(-s * 0.95, 0, calm);
      }
      body.position.y = Math.abs(Math.cos(phase)) * 0.05 * swing + Math.sin(t * 1.9) * 0.008 * (1 - swing);
      body.rotation.set(swing * 0.07, 0, Math.sin(phase) * 0.035 * swing); head.rotation.z = Math.sin(t * 0.9) * 0.015 * (1 - swing);
    },
    inside(pitch) {
      head.visible = dress[0].visible = false;
      const c = Math.cos(pitch), n = Math.sin(pitch), y = 0.31 - 1.24, z = 0.16; body.rotation.set(pitch, 0, 0); body.position.set(0, 1.24 + y * c - z * n, y * n + z * c); // the arms turn with the view, about the eyes
      if (!acting) for (const [i, a] of arms.entries()) a.rotation.set(-1.28 + a.rotation.x * 0.22, (i ? 1 : -1) * -0.1, (i ? 1 : -1) * -0.06);
    },
    blink(t) { const b = t % 3.9, shut = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0; if (worn) worn.blink(shut); else for (const e of eyes) e.lid.rotation.x = LID_OPEN + shut * 0.62; },
    talk(level, dt) { // the head swells a little, as in EP World, and the mouth opens
      said += (Math.min(1, level) - said) * (1 - Math.exp(-(level > said ? 26 : 12) * dt)); if (said < 0.01) said = 0;
      head.scale.setScalar(1 + said * 0.14); if (worn) worn.talk(said); else { mouth.visible = said > 0.06; mouth.scale.set(0.052 - said * 0.012, 0.008 + said * 0.036, 0.022); }
    },
    dispose() { for (const m of dress) m.geometry.dispose(); worn?.dispose(); root.removeFromParent(); },
  };
}
