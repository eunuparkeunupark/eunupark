// The island's shape: pure numbers (no three.js), shared by the ground mesh and by walking.
import { clamp, smooth } from './kit';

export interface Spot { x: number; z: number; r: number }
/** houses face the square; w x d is the footprint */
export interface HouseDef extends Spot { w: number; d: number; h: number; roof: string; wall: string; side?: boolean; tall?: boolean }
export const HOUSES: HouseDef[] = [
  { x: 0, z: -19, r: 6.6, w: 7.6, d: 5.6, h: 3.9, roof: '#b8452f', wall: '#f3e7cd', side: true, tall: true },
  { x: -14.5, z: -14, r: 5.2, w: 4.8, d: 4.6, h: 2.7, roof: '#3f6f9c', wall: '#f6efe0' },
  { x: 14.5, z: -13.5, r: 5.4, w: 5.4, d: 4.4, h: 2.6, roof: '#d08a35', wall: '#efe0c4', side: true },
  { x: -20, z: 1, r: 5.2, w: 5, d: 4.4, h: 2.6, roof: '#8a4a7a', wall: '#f4ead8', side: true },
  { x: 20, z: -1, r: 5, w: 4.4, d: 4.8, h: 2.9, roof: '#4d8a5b', wall: '#f6efe0' },
  { x: -15, z: 15, r: 5, w: 4.6, d: 4.4, h: 2.6, roof: '#c65a36', wall: '#f0e3c8' },
  { x: 14, z: 17, r: 5.2, w: 5.2, d: 4.4, h: 2.6, roof: '#4a7ba6', wall: '#f4ead8', side: true },
  // the outer ring
  { x: -37, z: 6, r: 5.2, w: 5, d: 4.6, h: 2.8, roof: '#d08a35', wall: '#f3e7cd' },
  { x: 36, z: -13, r: 5.4, w: 5.6, d: 4.4, h: 2.7, roof: '#b8452f', wall: '#f4ead8', side: true },
  { x: -13, z: 37, r: 5, w: 4.6, d: 4.6, h: 2.9, roof: '#4d8a5b', wall: '#f6efe0' },
  { x: 23, z: 36, r: 5.2, w: 5.2, d: 4.4, h: 2.6, roof: '#8a4a7a', wall: '#f0e3c8', side: true },
  { x: 11, z: -38, r: 5.4, w: 5, d: 4.8, h: 2.9, roof: '#3f6f9c', wall: '#f3e7cd' },
];
export const faceSquare = (x: number, z: number) => Math.atan2(-x, -z);
export const PLAZA = 9.6;
export const MILL = { x: -34, z: -30, r: 4.2 };
export const POND = { x: 37, z: 14, r: 5.4, y: 0.78 };
/** nothing under your feet: past the edge there is only air */
export const VOID = -1000;
export const PATHS: [number, number][][] = [
  [[0, 8], [1, 16], [-1, 26], [1, 38], [0, 51]],
  [[-7, -6], [-11, -10.5]], [[7, -6], [11, -10.5]], [[0, -9], [0, -15]],
  [[-9, 0], [-17, 1]], [[9, 0], [17, -1]], [[-6.5, 7], [-12.5, 12.5]], [[6.5, 7], [11.5, 14]],
  [[-8.6, -3.5], [-15.5, -6.5], [-24, -14], [-31.5, -24.5]],
  [[8.8, 3], [17, 6], [25, 8], [30.5, 11.5]],
  [[-9, 3.5], [-16, 8], [-27, 8], [-33, 7]], [[9, -3], [15, -7], [25, -10.5], [32.5, -12]],
  [[-0.5, 28], [-5, 31], [-11, 34]], [[0.6, 35], [9, 36], [18.5, 34]], [[5.5, -8], [8.3, -17], [8.5, -27], [10, -34.5]],
];

const seg = (x: number, z: number, a: [number, number], b: [number, number]) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
export const pathDist = (x: number, z: number) => {
  let d = Infinity;
  for (const p of PATHS) for (let i = 1; i < p.length; i++) d = Math.min(d, seg(x, z, p[i - 1], p[i]));
  return d;
};
/** 0 at the middle of the island, 1 at the cliff edge */
export const edge = (x: number, z: number) => {
  const a = Math.atan2(z, x);
  return Math.hypot(x, z) / (57 + Math.sin(a * 3 + 0.6) * 2.6 + Math.sin(a * 5 + 2) * 1.8 + Math.sin(a * 2 - 1) * 1.8 + Math.sin(a * 11) * 0.7);
};
const wave = (x: number, z: number) => Math.sin(x * 0.17 + 1.3) * Math.cos(z * 0.15 - 0.4) + Math.sin((x + z) * 0.09) * 0.8;

function raw(x: number, z: number) {
  const d = edge(x, z), r = Math.hypot(x, z);
  let h = 1.2 + wave(x, z) * 0.34 * smooth(PLAZA + 1, PLAZA + 9, r);
  h += 4.6 * smooth(13, 3.6, Math.hypot(x - MILL.x, z - MILL.z)) * smooth(1, 0.84, d); // windmill hill
  return h;
}
const base = new Map<Spot, number>();
const plate = (s: Spot) => { let v = base.get(s); if (v === undefined) base.set(s, (v = raw(s.x, s.z))); return v; };
const FLAT_SPOTS: Spot[] = [...HOUSES, MILL];

/** ground height (carries on past the edge; use floor() to know whether there is any) */
export function ground(x: number, z: number) {
  let h = raw(x, z);
  for (const s of FLAT_SPOTS) { // level ground under every building
    const k = smooth(s.r + 2.4, s.r, Math.hypot(x - s.x, z - s.z));
    if (k > 0) h += (plate(s) - h) * k;
  }
  const p = Math.hypot(x - POND.x, z - POND.z);
  if (p < POND.r + 2.5) { h += (1.15 - h) * smooth(POND.r + 2.5, POND.r + 0.6, p); h -= 1.3 * smooth(POND.r, POND.r - 1.6, p); }
  return h;
}
/** the height feet stand on */
export const floor = (x: number, z: number) => {
  return edge(x, z) > 1 ? VOID : ground(x, z) + (Math.hypot(x, z) < PLAZA ? 0.1 : 0);
};

/** things you bump into; h = how tall (the camera only cares about tall ones) */
export type Solid = { x: number; z: number; r: number; h: number; leaf?: number } | { x: number; z: number; w: number; d: number; ry: number; h: number };
const BODY = 0.34;
export class Walls {
  private cells = new Map<string, Solid[]>();
  add(s: Solid) {
    const r = 'r' in s ? Math.max(s.r, s.leaf ?? 0) : Math.hypot(s.w, s.d) / 2, c = 4;
    for (let i = Math.floor((s.x - r - 1) / c); i <= Math.floor((s.x + r + 1) / c); i++)
      for (let j = Math.floor((s.z - r - 1) / c); j <= Math.floor((s.z + r + 1) / c); j++) {
        const k = i + ',' + j, a = this.cells.get(k); if (a) a.push(s); else this.cells.set(k, [s]);
      }
  }
  near(x: number, z: number) { return this.cells.get(Math.floor(x / 4) + ',' + Math.floor(z / 4)) ?? []; }
  /** push a round body out of everything solid */
  push(x: number, z: number): [number, number] {
    for (let n = 0; n < 2; n++) for (const s of this.near(x, z)) {
      if ('r' in s) {
        const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1e-4, m = s.r + BODY;
        if (d < m) { x = s.x + (dx / d) * m; z = s.z + (dz / d) * m; }
      } else {
        const c = Math.cos(s.ry), q = Math.sin(s.ry), dx = x - s.x, dz = z - s.z;
        const lx = dx * c - dz * q, lz = dx * q + dz * c, hw = s.w / 2 + BODY, hd = s.d / 2 + BODY;
        if (Math.abs(lx) >= hw || Math.abs(lz) >= hd) continue;
        let nx = lx, nz = lz;
        if (hw - Math.abs(lx) < hd - Math.abs(lz)) nx = Math.sign(lx || 1) * hw; else nz = Math.sign(lz || 1) * hd;
        x = s.x + nx * c + nz * q; z = s.z - nx * q + nz * c;
      }
    }
    return [x, z];
  }
  /** is this point inside something tall? (camera) */
  /** leaf = the crown of a tree: in the way of the camera, not of feet */
  inside(x: number, y: number, z: number, pad: number) {
    for (const s of this.near(x, z)) {
      if (s.h < 2 || y > ground(s.x, s.z) + s.h) continue;
      if ('r' in s && s.leaf) { if (y > ground(s.x, s.z) + s.h * 0.3 && Math.hypot(x - s.x, z - s.z) < s.leaf) return true; continue; }
      if ('r' in s) { if (s.r > 1 && Math.hypot(x - s.x, z - s.z) < s.r + pad) return true; continue; }
      const c = Math.cos(s.ry), q = Math.sin(s.ry), dx = x - s.x, dz = z - s.z;
      if (Math.abs(dx * c - dz * q) < s.w / 2 + pad && Math.abs(dx * q + dz * c) < s.d / 2 + pad) return true;
    }
    return false;
  }
}
/** the pond stops you, the cliff does not */
export const canStand = (x: number, z: number) => Math.hypot(x - POND.x, z - POND.z) > POND.r + 0.15;
