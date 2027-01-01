// The EP character (white round head, black eyes) in low poly, with a small wardrobe.
import * as THREE from 'three';
import { Lump } from './kit';

export const HAIRS = ['빡빡이', '버즈컷', '뾰족머리', '단발', '똥머리', '포니테일', '뽀글머리', '가르마'];
export const HATS = ['없음', '밀짚모자', '캡모자', '비니', '고깔모자'];
export const HAIR_COLORS = ['#2a2320', '#6b4226', '#c08a3e', '#a8432c', '#d9d9d6'];
export const TOPS = ['#6aa84f', '#3d78b8', '#c9483b', '#e0a13a', '#8b5aa8', '#16181d', '#f2f0ea', '#e58fa5'];
export const PANTS = ['#3b4a63', '#6b5340', '#2b2d33', '#8d9097', '#5d7450', '#d8c7a4'];
export interface Look { hair: number; hc: number; hat: number; top: number; pants: number }
export const PARTS: { key: keyof Look; n: number }[] = [
  { key: 'hair', n: HAIRS.length }, { key: 'hc', n: HAIR_COLORS.length }, { key: 'hat', n: HATS.length }, { key: 'top', n: TOPS.length }, { key: 'pants', n: PANTS.length },
];
export const DEFAULT_LOOK: Look = { hair: 7, hc: 1, hat: 0, top: 0, pants: 0 };
/** whatever was stored, as a look we can draw */
export function cleanLook(v: unknown): Look {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>, out = { ...DEFAULT_LOOK };
  for (const { key, n } of PARTS) { const x = o[key]; if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < n) out[key] = x; }
  return out;
}

const WHITE = '#f7f6f2', R = 0.43, HEAD = 1.2;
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
  if (kind === 1) { shell(L, 1.06, 0.1, 0.52, c, top); return; }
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
  L.ico(0.27, 1, c, { at: [-0.13, 0.27, 0.2], s: [1.15, 0.62, 0.95], rot: [0.5, 0, 0.5], tint: 0.1 });
  L.ico(0.22, 1, c, { at: [0.2, 0.25, 0.2], s: [1, 0.62, 0.95], rot: [0.5, 0, -0.6], tint: 0.1 });
}
function hat(L: Lump, kind: number) {
  if (kind === 1) {
    L.cyl(0.6, 0.7, 0.06, 10, '#dfb75f', { at: [0, 0.17, 0], tint: 0.09 }).cyl(0.3, 0.45, 0.28, 10, '#e7c26d', { at: [0, 0.22, 0], tint: 0.09 }).cyl(0.452, 0.475, 0.09, 10, '#c9483b', { at: [0, 0.225, 0] });
  } else if (kind === 2) {
    L.cyl(0.2, 0.475, 0.32, 9, '#3d78b8', { at: [0, 0.15, 0] }).box(0.5, 0.05, 0.36, '#2c5b90', { at: [0, 0.18, 0.56], rot: [0.12, 0, 0] }).ico(0.05, 0, '#f2f0ea', { at: [0, 0.48, 0] });
  } else if (kind === 3) {
    L.cyl(0.24, 0.47, 0.34, 9, '#c9483b', { at: [0, 0.2, 0] }).cyl(0.49, 0.49, 0.13, 9, '#f2f0ea', { at: [0, 0.1, 0] }).ico(0.12, 0, '#f2f0ea', { at: [0, 0.6, 0] });
  } else if (kind === 4) {
    L.cyl(0, 0.44, 0.85, 7, '#5b4a9c', { at: [0, 0.2, -0.02], rot: [-0.1, 0, 0] }).cyl(0.62, 0.68, 0.05, 9, '#4a3c82', { at: [0, 0.16, 0] });
  }
}

export interface Person { root: THREE.Group; head: THREE.Group; set(l: Look): void; pose(t: number, speed: number, air: boolean, dt: number): void; blink(t: number): void }

export function makePerson(look: Look): Person {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), legs: THREE.Group[] = [], arms: THREE.Group[] = [];
  root.add(body); body.add(head); head.position.y = HEAD;
  const skull = new Lump(3).ico(R, 2, WHITE, { s: [1, 0.96, 0.98], tint: 0.018 }).mesh(); head.add(skull);
  const eyes = new THREE.Group(); head.add(eyes);
  const eye = new Lump(5);
  for (const s of [-1, 1]) eye.ico(0.066, 1, '#16181d', { at: [s * 0.15, 0.0, R * 0.9], s: [1, 1.05, 0.55], tint: 0 }).ico(0.02, 0, '#ffffff', { at: [s * 0.15 - 0.022, 0.026, R * 0.9 + 0.034], tint: 0 });
  eyes.add(eye.mesh(false, false));
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.14, 0.3, 0); body.add(leg); legs.push(leg);
    const arm = new THREE.Group(); arm.position.set(s * 0.25, 0.76, 0); body.add(arm); arms.push(arm);
  }
  let dress: THREE.Mesh[] = [];
  const put = (p: THREE.Object3D, m: THREE.Mesh) => { p.add(m); dress.push(m); };
  const set = (l: Look) => {
    for (const m of dress) { m.removeFromParent(); m.geometry.dispose(); } dress = [];
    const top = TOPS[l.top], pants = PANTS[l.pants];
    put(body, new Lump(7).cyl(0.2, 0.3, 0.52, 8, top, { at: [0, 0.34, 0] }).cyl(0.305, 0.27, 0.16, 8, pants, { at: [0, 0.2, 0] }).cyl(0.16, 0.22, 0.07, 8, top, { at: [0, 0.84, 0] }).mesh());
    const h = new Lump(9); hair(h, l.hair, HAIR_COLORS[l.hc], l.hat); hat(h, l.hat); if (l.hair || l.hat) put(head, h.mesh());
    legs.forEach((g) => put(g, new Lump(11).cyl(0.11, 0.1, 0.22, 6, pants, { at: [0, -0.2, 0] }).ico(0.13, 1, WHITE, { at: [0, -0.22, 0.05], s: [0.95, 0.62, 1.35], tint: 0.02 }).mesh()));
    arms.forEach((g, i) => put(g, new Lump(13).at({ rot: [0, 0, i ? 0.34 : -0.34] }, () => 0).cyl(0.1, 0.075, 0.3, 6, top, { at: [i ? 0.13 : -0.13, -0.27, 0], rot: [0, 0, i ? 0.38 : -0.38] }).ico(0.1, 1, WHITE, { at: [i ? 0.16 : -0.16, -0.33, 0], tint: 0.02 }).mesh()));
  };
  set(look);
  let phase = 0, swing = 0;
  return {
    root, head, set,
    pose(t, speed, air, dt) {
      const k = Math.min(1, speed / 4.5); swing += (k - swing) * (1 - Math.exp(-12 * dt)); phase += dt * (5 + speed * 1.3);
      const s = Math.sin(phase) * swing;
      if (air) { legs[0].rotation.x = -0.5; legs[1].rotation.x = 0.45; arms[0].rotation.x = arms[1].rotation.x = -0.3; arms[0].rotation.z = -1; arms[1].rotation.z = 1; }
      else {
        legs[0].rotation.x = -s * 0.85; legs[1].rotation.x = s * 0.85; arms[0].rotation.x = s * 0.9; arms[1].rotation.x = -s * 0.9;
        const rest = Math.sin(t * 1.9) * 0.05 * (1 - swing); arms[0].rotation.z = -rest; arms[1].rotation.z = rest;
      }
      body.position.y = Math.abs(Math.cos(phase)) * 0.06 * swing + Math.sin(t * 1.9) * 0.008 * (1 - swing);
      body.rotation.x = swing * 0.07; head.rotation.z = Math.sin(t * 0.9) * 0.02 * (1 - swing);
    },
    blink(t) { const b = t % 3.7; eyes.scale.y = b < 0.12 ? 0.12 : 1; },
  };
}
