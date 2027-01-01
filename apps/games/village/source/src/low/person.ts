// The Village character: two heads tall, plain white hands and feet, a detailed low-poly face (face.ts), and a small wardrobe.
import * as THREE from 'three';
import { HEAD, features, head as drawHead, makeEye, wrap } from './face';
import { Lump } from './kit';

export const HAIRS = ['빡빡이', '버즈컷', '뾰족머리', '단발', '똥머리', '포니테일', '뽀글머리', '가르마'];
export const HATS = ['없음', '밀짚모자', '캡모자', '비니', '고깔모자'];
export const HAIR_COLORS = ['#2a2320', '#6b4226', '#c08a3e', '#a8432c', '#d9d9d6'];
export const TOPS = ['#6aa84f', '#3d78b8', '#c9483b', '#e0a13a', '#8b5aa8', '#16181d', '#f2f0ea', '#e58fa5'];
export const PANTS = ['#3b4a63', '#6b5340', '#2b2d33', '#8d9097', '#5d7450', '#d8c7a4'];
export const WEARS = ['체크무늬 멜빵', '티셔츠'];
export interface Look { wear: number; hair: number; hc: number; hat: number; top: number; pants: number }
export const PARTS: { key: keyof Look; n: number }[] = [
  { key: 'hair', n: HAIRS.length }, { key: 'hc', n: HAIR_COLORS.length }, { key: 'hat', n: HATS.length }, { key: 'wear', n: WEARS.length }, { key: 'top', n: TOPS.length }, { key: 'pants', n: PANTS.length },
];
export const DEFAULT_LOOK: Look = { wear: 0, hair: 0, hc: 0, hat: 0, top: 2, pants: 0 };
/** whatever was stored, as a look we can draw */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out = { ...DEFAULT_LOOK };
  for (const { key, n } of PARTS) { const x = o[key]; if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[key] = x; }
  return out;
}

const WHITE = '#f7f5f0', R = 0.43;
/** hair tuft: a fat cone growing out of the head in direction (a around, e up) */
const tuft = (L: Lump, a: number, e: number, len: number, r: number, c: string, seg = 5) => {
  const d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d));
  L.cyl(0, r, len, seg, c, { at: [d.x * R * 0.82, d.y * R * 0.82, d.z * R * 0.82], rot: [q.x, q.y, q.z], tint: 0.1 });
};
/** a shell over the skull, open in front of the face below `brow` and ending at `hem` */
const shell = (L: Lump, k: number, hem: number, brow: number, c: string, top = 2) => {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    let y = 0, z = 0, x = 0;
    for (let j = 0; j < 3; j++) { x += p.getX(i + j) / 3; y += p.getY(i + j) / 3; z += p.getZ(i + j) / 3; }
    if (y < hem || y > top || (z > 0.28 && Math.abs(x) < 0.86 && y < brow)) continue;
    for (let j = 0; j < 3; j++) keep.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j));
  }
  // both sides, so the rim never shows a hole
  const inner: number[] = [];
  for (let i = 0; i < keep.length; i += 9) for (const j of [0, 2, 1]) inner.push(keep[i + j * 3] * 0.9, keep[i + j * 3 + 1] * 0.9, keep[i + j * 3 + 2] * 0.9);
  const B = (a: number[]) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  L.add(B(keep), c, { s: R * k, tint: 0.1 }).add(B(inner), c, { s: R * k, tint: 0.1 });
};
function hair(L: Lump, kind: number, c: string, hat: number) {
  if (!kind) return;
  const low = hat > 0, top = low ? 0.42 : 2; // under a hat only the part below it
  if (kind === 1) { shell(L, 1.09, 0.1, 0.52, c, top); return; }
  if (kind === 2) {
    shell(L, 1.05, 0, 0.5, c, top);
    if (low) return;
    for (let i = 0; i < 9; i++) tuft(L, (i / 9) * Math.PI * 2, 0.62, 0.3, 0.15, c);
    for (let i = 0; i < 5; i++) tuft(L, (i / 5) * Math.PI * 2 + 0.3, 1.1, 0.32, 0.16, c);
    tuft(L, 0, Math.PI / 2, 0.34, 0.16, c); return;
  }
  if (kind === 3) { shell(L, 1.13, -0.62, 0.46, c, top); return; }
  if (kind === 4) { shell(L, 1.07, -0.25, 0.5, c, top); if (!low) L.ico(0.2, 1, c, { at: [0, R * 1.22, -0.08], tint: 0.1 }); return; }
  if (kind === 5) {
    shell(L, 1.07, -0.25, 0.5, c, top);
    L.ico(0.1, 0, '#c9483b', { at: [0, 0.12, -R * 1.1] });
    L.ico(0.16, 1, c, { at: [0, 0.02, -R * 1.34], s: [0.9, 1.15, 0.9], tint: 0.1 });
    L.cyl(0.14, 0, 0.44, 6, c, { at: [0, -0.48, -R * 1.42], rot: [0.12, 0, 0], tint: 0.1 }); return;
  }
  if (kind === 6) {
    const n = low ? 9 : 22;
    for (let i = 0; i < n; i++) {
      const y = low ? 0.06 : 1 - (i / (n - 1)) * 1.05, a = i * (low ? (Math.PI * 2) / n : 2.4), r = Math.sqrt(Math.max(0, 1 - y * y));
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (z > 0.35 && y < 0.5) continue;
      L.ico(0.19, 0, c, { at: [x * R * 0.98, y * R * 0.98, z * R * 0.98], rot: [a, y * 3, 0], tint: 0.1 });
    }
    return;
  }
  shell(L, 1.07, -0.3, 0.62, c, top); // parted hair: two swept wedges
  if (low) return;
  L.ico(0.27, 1, c, { at: [-0.13, 0.34, 0.16], s: [1.15, 0.5, 0.9], rot: [0.5, 0, 0.5], tint: 0.1 });
  L.ico(0.22, 1, c, { at: [0.2, 0.33, 0.16], s: [1, 0.5, 0.9], rot: [0.5, 0, -0.6], tint: 0.1 });
}
function hat(L: Lump, kind: number) {
  // a dome that hugs the skull all round, so nothing pokes through
  const dome = (k: number, from: number, c: string) => {
    const g = new THREE.SphereGeometry(R, 14, 4, 0, Math.PI * 2, 0, Math.acos(from)).toNonIndexed(), p = g.attributes.position, back = g.clone(), q = back.attributes.position;
    for (let i = 0; i < p.count; i += 3) for (let j = 0; j < 3; j++) q.setXYZ(i + j, p.getX(i + 2 - j), p.getY(i + 2 - j), p.getZ(i + 2 - j));
    L.add(g, c, { s: k, tint: 0.07 }).add(back, c, { s: k * 0.95, tint: 0.04 });
  };
  if (kind === 1) {
    L.cyl(0.6, 0.7, 0.06, 10, '#dfb75f', { at: [0, 0.22, 0], tint: 0.09 }).cyl(0.31, 0.46, 0.27, 10, '#e7c26d', { at: [0, 0.27, 0], tint: 0.09 }).cyl(0.462, 0.485, 0.08, 10, '#c9483b', { at: [0, 0.275, 0] });
  } else if (kind === 2) {
    dome(1.13, 0.43, '#3d78b8'); L.box(0.46, 0.045, 0.3, '#2c5b90', { at: [0, 0.235, 0.56], rot: [0.14, 0, 0] }).ico(0.045, 0, '#f2f0ea', { at: [0, 0.49, 0] });
  } else if (kind === 3) {
    dome(1.15, 0.5, '#c9483b'); L.cyl(0.47, 0.5, 0.12, 12, '#f2f0ea', { at: [0, 0.2, 0] }).ico(0.11, 0, '#f2f0ea', { at: [0, 0.57, 0] });
  } else if (kind === 4) {
    dome(1.1, 0.4, '#5b4a9c'); L.cyl(0, 0.42, 0.72, 8, '#5b4a9c', { at: [0, 0.34, -0.02], rot: [-0.1, 0, 0] }).cyl(0.62, 0.68, 0.05, 10, '#4a3c82', { at: [0, 0.21, 0] });
  }
}

/** the torso from the sheet: a cone from the jaw down to the feet, a little flat front to back */
const TORSO = { y0: 0.1, y1: 0.84, r0: 0.325, r1: 0.2, flat: 0.82 };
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
    c.set(color).multiplyScalar(tone * (1 + ((i * 7 + j * 3) % 5) * 0.012)); L.tri(A, B, C, c); L.tri(A, C, D, c);
  }
}
function torso(L: Lump, wear: number, top: string, pants: string) {
  const N = 16, T = Math.PI * 2, { y0, y1 } = TORSO, waist = 0.34, rows = 8, c = new THREE.Color();
  // trousers and the underside
  patch(L, 0, T, y0, waist, wear ? 0 : 0.012, pants, 1, N, 2);
  for (let i = 0; i < N; i++) { c.set(pants).multiplyScalar(0.7); const o = wear ? 0 : 0.012; L.tri(new THREE.Vector3(0, y0, 0), skin(((i + 1) / N) * T, y0, o), skin((i / N) * T, y0, o), c); }
  if (wear) { patch(L, 0, T, waist, y1, 0, top, 1, N, 4); return; }
  // gingham shirt: every cell is its own facet pair
  for (let i = 0; i < N; i++) for (let j = 0; j < rows; j++) {
    const a = i % 2, b = j % 2, h = (y1 - waist) / rows;
    c.set(top).lerp(new THREE.Color('#fbf7ee'), a && b ? 0.86 : a || b ? 0.42 : 0); patch(L, (i / N) * T, ((i + 1) / N) * T, waist + h * j, waist + h * (j + 1), 0, '#' + c.getHexString());
  }
  // bib, pocket, waistband, straps front and back, brass buttons
  const o = 0.02;
  patch(L, 0, T, waist - 0.05, waist + 0.012, 0.013, pants, 0.8, N, 1);
  patch(L, -0.62, 0.62, waist, 0.6, o, pants, 1.06, 4, 2); patch(L, -0.62, 0.62, 0.575, 0.6, o + 0.01, pants, 0.8, 4, 1); patch(L, -0.3, 0.3, 0.42, 0.54, o + 0.012, pants, 0.86, 2, 1); patch(L, -0.3, 0.3, 0.52, 0.54, o + 0.02, pants, 1.15, 2, 1);
  for (const s of [-1, 1]) {
    patch(L, s * 0.52 - 0.13, s * 0.52 + 0.13, 0.57, y1, o + 0.004, pants, 0.92, 1, 3);
    patch(L, Math.PI + s * 0.42 - 0.13, Math.PI + s * 0.42 + 0.13, waist, y1, o, pants, 0.92, 1, 4);
    const p = skin(s * 0.52, 0.59, o + 0.022); L.ico(0.024, 0, '#e8b93c', { at: [p.x, p.y, p.z] });
  }
}

export interface Person { root: THREE.Group; head: THREE.Group; set(l: Look): void; pose(t: number, speed: number, air: boolean, dt: number): void; blink(t: number): void }

export function makePerson(look: Look): Person {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), feet: THREE.Group[] = [], hands: THREE.Group[] = [];
  root.add(body); body.add(head); head.position.y = HEAD.eyeY;
  const f = new Lump(3); drawHead(f); features(f); head.add(f.mesh());
  const eyes = [1, -1].map((s) => { const e = makeEye(s); head.add(e.g); return e; });
  for (const s of [-1, 1]) {
    const foot = new THREE.Group(); foot.position.set(s * 0.2, 0.34, 0); root.add(foot); feet.push(foot);
    foot.add(new Lump(11).ico(1, 1, WHITE, { at: [0, -0.27, 0.09], s: [0.19, 0.075, 0.26], tint: 0.02 }).mesh());
    const hand = new THREE.Group(); hand.position.set(s * 0.26, 0.76, 0); body.add(hand); hands.push(hand);
    hand.add(new Lump(13).ico(0.118, 1, WHITE, { at: [s * 0.085, -0.17, 0.03], tint: 0.02 }).mesh());
  }
  let dress: THREE.Mesh[] = [];
  const put = (p: THREE.Object3D, m: THREE.Mesh) => { p.add(m); dress.push(m); };
  const set = (l: Look) => {
    for (const m of dress) { m.removeFromParent(); m.geometry.dispose(); } dress = [];
    const t = new Lump(7); torso(t, l.wear, TOPS[l.top], PANTS[l.pants]); put(body, t.mesh());
    const h = new Lump(9); h.warp = wrap(R); hair(h, l.hair, HAIR_COLORS[l.hc], l.hat); hat(h, l.hat); if (l.hair || l.hat) put(head, h.mesh());
  };
  set(look); for (const e of eyes) e.lid.rotation.x = -0.78;
  let phase = 0, swing = 0;
  return {
    root, head, set,
    pose(t, speed, air, dt) {
      const k = Math.min(1, speed / 4.5); swing += (k - swing) * (1 - Math.exp(-12 * dt)); phase += dt * (5 + speed * 1.3);
      const s = Math.sin(phase) * swing;
      if (air) { feet[0].rotation.x = -0.45; feet[1].rotation.x = 0.4; hands[0].rotation.set(-0.3, 0, -1.9); hands[1].rotation.set(-0.3, 0, 1.9); }
      else {
        feet[0].rotation.x = -s * 0.75; feet[1].rotation.x = s * 0.75; const rest = Math.sin(t * 1.9) * 0.06 * (1 - swing);
        hands[0].rotation.set(s * 1.1, 0, -rest); hands[1].rotation.set(-s * 1.1, 0, rest);
      }
      body.position.y = Math.abs(Math.cos(phase)) * 0.05 * swing + Math.sin(t * 1.9) * 0.008 * (1 - swing);
      body.rotation.set(swing * 0.07, 0, Math.sin(phase) * 0.035 * swing); head.rotation.z = Math.sin(t * 0.9) * 0.015 * (1 - swing);
    },
    // lids rest just over the eye for a calm, serious look and close for a blink
    blink(t) { const b = t % 3.9, shut = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0; for (const e of eyes) e.lid.rotation.x = -0.78 + shut * 1.6; },
  };
}
