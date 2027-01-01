// The Village character: two heads tall, cut from flat planes like a low-poly game figure: sleeved arms, white hands and feet, a square-jawed face (face.ts), a small wardrobe.
// In the mine a pickaxe is in the right hand (`tool`).
import * as THREE from 'three';
import { HEAD, SKIN, ears, features, headMesh, makeEye, wrap } from './face';
import { COVERED, HAIRS, drawHair } from './hair';
import { Lump } from './kit';
import { pickaxe } from './mine';
import { play, rest, type Rig } from '../play/moves';

export { HAIRS };
export const HATS = ['없음', '밀짚모자', '캡모자', '비니', '고깔모자'];
export const HAIR_COLORS = ['#2a2320', '#6b4226', '#c08a3e', '#a8432c', '#d9d9d6'];
export const TOPS = ['#6aa84f', '#3d78b8', '#c9483b', '#e0a13a', '#8b5aa8', '#16181d', '#f2f0ea', '#e58fa5'];
export const PANTS = ['#3b4a63', '#6b5340', '#1b1d22', '#8d9097', '#5d7450', '#d8c7a4'];
export const WEARS = ['체크무늬 멜빵', '티셔츠'];
export interface Look { wear: number; hair: number; hc: number; hat: number; top: number; pants: number }
export const PARTS: { key: keyof Look; n: number }[] = [
  { key: 'hair', n: HAIRS.length }, { key: 'hc', n: HAIR_COLORS.length }, { key: 'hat', n: HATS.length }, { key: 'wear', n: WEARS.length }, { key: 'top', n: TOPS.length }, { key: 'pants', n: PANTS.length },
];
export const DEFAULT_LOOK: Look = { wear: 1, hair: 0, hc: 0, hat: 0, top: 6, pants: 2 };
/** whatever was stored, as a look we can draw */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out = { ...DEFAULT_LOOK };
  for (const { key, n } of PARTS) { const x = o[key]; if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[key] = x; }
  return out;
}
/** what this browser kept; looks from before the plain start begin again in the white T-shirt and black trousers */
export const savedLook = (v: unknown): Look => { const l = cleanLook(v); return (v as { v?: number } | null)?.v === 2 ? l : { ...l, wear: DEFAULT_LOOK.wear, top: DEFAULT_LOOK.top, pants: DEFAULT_LOOK.pants }; };
/** six digits, to send along with where I am; the hair colour's digit also says whether the style is past the tenth */
const KEYS: (keyof Look)[] = ['wear', 'hair', 'hc', 'hat', 'top', 'pants'];
const MANY = HAIR_COLORS.length;
export const packLook = (l: Look) => KEYS.map((k) => (k === 'hair' ? l.hair % 10 : k === 'hc' ? l.hc + (l.hair > 9 ? MANY : 0) : l[k])).join('');
export const openLook = (s: string | null) => { if (!s || !/^\d{6}$/.test(s)) return cleanLook(null); const o = Object.fromEntries(KEYS.map((k, i) => [k, +s[i]])); if (o.hc >= MANY) { o.hc -= MANY; o.hair += 10; } return cleanLook(o); };

const WHITE = '#f7f5f0', R = 0.43;
/** a dome over the skull: ends at `brow` over the face and at `hem` round the sides and back (heights on a unit ball) */
const shell = (L: Lump, k: number, hem: number, brow: number, c: string, top = 1) => {
  const n = 18, rows = 4, c0 = new THREE.Color(c), at = (i: number, j: number, q: number) => {
    const a = (i / n) * Math.PI * 2, f = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), t = Math.min(1, Math.max(0, (f - 0.98) / 0.24)), ear = hem < 0 && hem > -0.5 ? Math.max(0, 1 - ((f - 1.72) / 0.42) ** 2) : 0, end = brow + (hem + (0.16 - hem) * Math.sqrt(ear) - brow) * t * t * (3 - 2 * t); // goes round the ear
    const e = Math.asin(top) + (Math.asin(Math.min(end, top)) - Math.asin(top)) * (j / rows), v = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(R * q); L.warp?.(v); return v;
  };
  let q = 0; const c1 = c0.clone(), quad = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3) => { for (const t of [[a, b, d], [b, e, d]]) { c1.copy(c0).multiplyScalar(0.9 + ((q++ * 7) % 5) * 0.05); L.tri(t[0], t[1], t[2], c1); } };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < rows; j++) { quad(at(i, j, k), at(i, j + 1, k), at(i + 1, j, k), at(i + 1, j + 1, k)); quad(at(i + 1, j, k * 0.94), at(i + 1, j + 1, k * 0.94), at(i, j, k * 0.94), at(i, j + 1, k * 0.94)); }
    quad(at(i, rows, k), at(i, rows, k * 0.94), at(i + 1, rows, k), at(i + 1, rows, k * 0.94));
  }
};
function hat(L: Lump, kind: number) {
  // a dome that hugs the skull all round, so nothing pokes through
  const dome = (k: number, from: number, c: string) => shell(L, k, from, from, c);
  if (kind === 1) {
    L.cyl(0.6, 0.7, 0.06, 9, '#dfb75f', { at: [0, 0.22, 0], tint: 0.09 }).cyl(0.31, 0.46, 0.27, 9, '#e7c26d', { at: [0, 0.27, 0], tint: 0.09 }).cyl(0.462, 0.485, 0.08, 9, '#c9483b', { at: [0, 0.275, 0] });
  } else if (kind === 2) {
    dome(1.13, 0.43, '#3d78b8'); L.box(0.46, 0.045, 0.3, '#2c5b90', { at: [0, 0.235, 0.56], rot: [0.14, 0, 0] }).ico(0.045, 0, '#f2f0ea', { at: [0, 0.49, 0] });
  } else if (kind === 3) {
    dome(1.15, 0.5, '#c9483b'); L.cyl(0.47, 0.5, 0.12, 10, '#f2f0ea', { at: [0, 0.2, 0] }).ico(0.11, 0, '#f2f0ea', { at: [0, 0.57, 0] });
  } else if (kind === 4) {
    dome(1.1, 0.4, '#5b4a9c'); L.cyl(0, 0.42, 0.72, 8, '#5b4a9c', { at: [0, 0.34, -0.02], rot: [-0.1, 0, 0] }).cyl(0.62, 0.68, 0.05, 9, '#4a3c82', { at: [0, 0.21, 0] });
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
  const N = 16, T = Math.PI * 2, { y0, y1 } = TORSO, waist = 0.34, rows = 5, c = new THREE.Color();
  // trousers and the underside
  patch(L, 0, T, y0, waist, wear ? 0 : 0.012, pants, 1, N, 2);
  for (let i = 0; i < N; i++) { c.set(pants).multiplyScalar(0.7); const o = wear ? 0 : 0.012; L.tri(new THREE.Vector3(0, y0, 0), skin(((i + 1) / N) * T, y0, o), skin((i / N) * T, y0, o), c); }
  if (wear) { patch(L, 0, T, waist, y1, 0, top, 1, N, 4); patch(L, 0, T, waist - 0.05, waist + 0.02, 0.014, top, 0.93, N, 1); patch(L, 0, T, y1 - 0.075, y1 - 0.035, 0.01, top, 0.88, N, 1); return; } // a T-shirt: hem over the trousers, a ribbed neck
  // gingham shirt: every cell is its own facet pair
  for (let i = 0; i < N; i++) for (let j = 0; j < rows; j++) {
    const a = i % 2, b = j % 2, h = (y1 - waist) / rows;
    c.set(top).lerp(new THREE.Color('#fbf7ee'), a && b ? 0.86 : a || b ? 0.42 : 0); patch(L, (i / N) * T, ((i + 1) / N) * T, waist + h * j, waist + h * (j + 1), 0, '#' + c.getHexString());
  }
  // bib, pocket, waistband, straps front and back, brass buttons
  const o = 0.02;
  patch(L, 0, T, waist - 0.05, waist + 0.012, 0.013, pants, 0.8, N, 1);
  patch(L, -0.62, 0.62, waist, 0.6, o, pants, 1.06, 10, 2); patch(L, -0.62, 0.62, 0.575, 0.6, o + 0.01, pants, 0.8, 10, 1); patch(L, -0.3, 0.3, 0.42, 0.54, o + 0.012, pants, 0.86, 5, 1); patch(L, -0.3, 0.3, 0.52, 0.54, o + 0.02, pants, 1.15, 5, 1);
  for (const s of [-1, 1]) {
    patch(L, s * 0.52 - 0.13, s * 0.52 + 0.13, 0.57, y1, o + 0.004, pants, 0.92, 3, 3);
    patch(L, Math.PI + s * 0.42 - 0.13, Math.PI + s * 0.42 + 0.13, waist, y1, o, pants, 0.92, 3, 4);
    const p = skin(s * 0.52, 0.59, o + 0.022); L.ico(0.026, 0, '#e8b93c', { at: [p.x, p.y, p.z] });
  }
}

/** a bent sleeve with a hand at the end; drawn hanging from the shoulder at 0,0,0. s = side */
function arm(L: Lump, s: number, wear: number, top: string) {
  const path = new THREE.CatmullRomCurve3([[-0.05, 0.03, 0], [0.045, -0.06, 0], [0.105, -0.19, 0.005], [0.13, -0.3, 0.045]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z))), rows = 5, seg = 7, cuff = wear ? 3 : 4, hand = wear ? '#' + SKIN.clone().multiplyScalar(0.97).getHexString() : WHITE, c = new THREE.Color(), white = new THREE.Color('#fbf7ee');
  const ring = (j: number, r: number) => { const t = j / rows, p = path.getPoint(t), d = path.getTangent(t), u = new THREE.Vector3(0, 0, 1).cross(d).normalize(), w = d.clone().cross(u); return Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return p.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r); }); };
  const band = (A: THREE.Vector3[], B: THREE.Vector3[], col: (i: number) => void) => { for (let i = 0; i < seg; i++) { const k = (i + 1) % seg; col(i); L.tri(A[i], A[k], B[i], c); L.tri(A[k], B[k], B[i], c); } };
  const size = (j: number) => 0.082 - (j / rows) * 0.016;
  for (let j = 0; j < cuff; j++) band(ring(j, size(j)), ring(j + 1, size(j + 1)), (i) => { c.set(top); if (!wear) { const a = i % 2, b = j % 2; c.lerp(white, a && b ? 0.86 : a || b ? 0.42 : 0); } });
  band(ring(cuff - 0.5, size(cuff) + 0.012), ring(cuff + 0.25, size(cuff) + 0.012), () => c.set(top).multiplyScalar(0.86)); band(ring(cuff + 0.25, size(cuff) + 0.012), ring(cuff + 0.25, 0.04), () => c.set(top).multiplyScalar(0.7));
  for (let j = cuff; j < rows; j++) band(ring(j, wear ? 0.056 : 0.05), ring(j + 1, wear ? 0.052 : 0.048), () => c.set(hand));
  const e = path.getPoint(1); // a mitten: palm and thumb
  L.ico(1, 1, hand, { at: [e.x + s * 0.008, e.y - 0.045, e.z + 0.008], s: [0.078, 0.095, 0.084], tint: 0.02 }).ico(1, 0, hand, { at: [e.x - s * 0.035, e.y - 0.025, e.z + 0.072], rot: [0.5, 0, s * 0.3], s: [0.029, 0.045, 0.031], tint: 0 });
}

export interface Person {
  root: THREE.Group; head: THREE.Group; feetY: number;
  set(l: Look): void;
  /** act = a move from play/moves.ts that began `since` seconds ago */
  pose(t: number, speed: number, air: boolean, dt: number, act?: string | null, since?: number): void;
  /** seen from its own eyes: no head, hands held up in front */
  inside(pitch: number): void;
  blink(t: number): void;
  /** how loud this one is talking, 0..1 */
  talk(level: number, dt: number): void;
  /** the pickaxe in the right hand: 0 none, 1.. which one */
  tool(n: number): void;
  dispose(): void;
}

export function makePerson(look: Look): Person {
  const root = new THREE.Group(), all = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), feet: THREE.Group[] = [], arms: THREE.Group[] = [];
  root.add(all); all.add(body); body.add(head); head.position.y = HEAD.eyeY; head.add(headMesh(), features());
  const eyes = [1, -1].map((s) => { const e = makeEye(s); head.add(e.g); return e; }), mouth = new Lump(3).ico(1, 1, '#3b1719', { tint: 0 }).mesh(false, false); mouth.position.set(0, -0.283, 0.335); mouth.visible = false; head.add(mouth);
  for (const s of [-1, 1]) {
    const foot = new THREE.Group(); foot.position.set(s * 0.17, 0.34, 0); all.add(foot); feet.push(foot);
    foot.add(new Lump(11).ico(1, 1, WHITE, { at: [0, -0.262, 0.08], s: [0.155, 0.086, 0.245], tint: 0.02 }).mesh());
    const a = new THREE.Group(); a.position.set(s * 0.18, 0.72, 0); body.add(a); arms.push(a);
  }
  const rig: Rig = { body, head, arms, feet, all };
  let dress: THREE.Mesh[] = [], held: THREE.Mesh | null = null, has = 0;
  const put = (p: THREE.Object3D, L: Lump) => { const m = L.mesh(); p.add(m); dress.push(m); };
  const set = (l: Look) => {
    for (const m of dress) { m.removeFromParent(); m.geometry.dispose(); } dress = [];
    const t = new Lump(7); torso(t, l.wear, TOPS[l.top], PANTS[l.pants]); put(body, t);
    arms.forEach((g, i) => { const a = new Lump(13); arm(a, i ? 1 : -1, l.wear, TOPS[l.top]); put(g, a); });
    if (!COVERED.has(l.hair)) { const e = ears(); head.add(e); dress.push(e); }
    const h = new Lump(9), hue = HAIR_COLORS[l.hc]; drawHair(h, l.hair, hue, !!l.hat); h.warp = wrap(R); hat(h, l.hat); put(head, h);
  };
  set(look);
  let acting = false, phase = 0, swing = 0, said = 0;
  return {
    root, head, set, feetY: 0,
    pose(t, speed, air, dt, act = null, since = 0) {
      if (held) { if (act?.startsWith('mine')) held.rotation.set(1.35, 0, 0); else held.rotation.set(-0.25, 0, 0.5); } // carried, or swung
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
    blink(t) { const b = t % 3.9, shut = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0; for (const e of eyes) e.shut(shut); },
    talk(level, dt) { // the head swells a little, as in EP World, and the mouth opens
      said += (Math.min(1, level) - said) * (1 - Math.exp(-(level > said ? 26 : 12) * dt)); if (said < 0.01) said = 0;
      head.scale.setScalar(1 + said * 0.14); mouth.visible = said > 0.06; mouth.scale.set(0.052 - said * 0.012, 0.008 + said * 0.036, 0.024);
    },
    tool(n) { if (n === has) return; has = n; held?.removeFromParent(); held = n ? pickaxe(n) : null; if (held) { held.scale.setScalar(1.2); held.position.set(-0.15, -0.35, 0.06); arms[0].add(held); } },
    dispose() { for (const m of dress) m.geometry.dispose(); root.removeFromParent(); },
  };
}
