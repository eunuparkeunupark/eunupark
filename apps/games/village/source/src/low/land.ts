// The island's shape: pure numbers (no three.js), shared by the ground mesh and by walking.
import { clamp, smooth } from './kit';

export interface Spot { x: number; z: number; r: number }
/** houses face the square; w x d is the footprint */
export interface HouseDef extends Spot { w: number; d: number; h: number; roof: string; wall: string; side?: boolean; tall?: boolean; /** one of the village's places instead of a home */ place?: PlaceId }
export type PlaceId = 'shop' | 'workshop' | 'realty' | 'armory' | 'box' | 'factory' | 'farm';
export const PLACE_NAMES: Record<Exclude<PlaceId, 'box'> | 'mine', string> = { shop: '상점', workshop: '공방', realty: '부동산', armory: '무기고', factory: '공장', farm: '농장', mine: '광산' };
export const HOUSES: HouseDef[] = [
  { x: 0, z: -19, r: 6.6, w: 7.6, d: 5.6, h: 3.9, roof: '#b8452f', wall: '#f3e7cd', side: true, tall: true },
  { x: -13, z: -10.5, r: 5.2, w: 6.4, d: 4.4, h: 3.3, roof: '#c9483b', wall: '#b5654a', place: 'shop' },
  { x: 14.5, z: -13.5, r: 5.4, w: 5.4, d: 4.4, h: 2.6, roof: '#b8452f', wall: '#f6ead2', side: true, place: 'workshop' },
  { x: -20, z: 1, r: 5.2, w: 5, d: 4.4, h: 2.8, roof: '#2f6aa3', wall: '#f7f2e6', side: true, place: 'realty' },
  { x: 20, z: -1, r: 5, w: 5.4, d: 4.6, h: 2.9, roof: '#5d6470', wall: '#a7a197', side: true, place: 'armory' },
  { x: -15, z: 15, r: 5, w: 4.6, d: 4.4, h: 2.6, roof: '#c65a36', wall: '#f0e3c8' },
  { x: 14, z: 17, r: 5.4, w: 5.2, d: 5, h: 3, roof: '#5b6068', wall: '#a63d33', place: 'box' },
  // the outer ring
  { x: -38, z: 5, r: 9.6, w: 14.8, d: 11.6, h: 0.9, roof: '#a8763f', wall: '#a8763f', place: 'farm' },
  { x: 36.5, z: -14, r: 6, w: 7, d: 5, h: 3.2, roof: '#8b939c', wall: '#9aa6b0', side: true, place: 'factory' },
  { x: -13, z: 37, r: 5, w: 4.6, d: 4.6, h: 2.9, roof: '#4d8a5b', wall: '#f6efe0' },
  { x: 23, z: 36, r: 5.2, w: 5.2, d: 4.4, h: 2.6, roof: '#8a4a7a', wall: '#f0e3c8', side: true },
  { x: 18, z: -37, r: 5.4, w: 5, d: 4.8, h: 2.9, roof: '#3f6f9c', wall: '#f3e7cd' },
  // far out
  { x: -58, z: -20, r: 5.2, w: 5, d: 4.6, h: 2.8, roof: '#c65a36', wall: '#f7f2e6', side: true },
  { x: 53, z: 40, r: 5.2, w: 5.2, d: 4.6, h: 2.8, roof: '#2f6aa3', wall: '#f6ead2', side: true },
  { x: 65.5, z: 2, r: 5, w: 4.8, d: 4.6, h: 2.7, roof: '#4d8a5b', wall: '#f0e3c8' },
];
export const faceSquare = (x: number, z: number) => Math.atan2(-x, -z);
export const PLAZA = 9.6;
export const MILL = { x: -34, z: -30, r: 4.2 };
const POND_Y = 0.78;
export const POND = { x: 37, z: 14, r: 5.4, y: POND_Y }, LAKE = { x: -50, z: 37, r: 10.5, y: POND_Y };
/** all the water there is: the little pond and the big lake, both with their surface at POND.y */
export const WATERS = [POND, LAKE];
/** how far from the nearest shore; less than nothing in the water */
export const shore = (x: number, z: number) => Math.min(...WATERS.map((w) => Math.hypot(x - w.x, z - w.z) - w.r));
/** nothing under your feet: past the edge there is only air */
export const VOID = -1000;
export const PATHS: [number, number][][] = [
  [[0, 8], [1, 16], [-1, 26], [1, 38], [0, 51], [2, 62], [0, 72]],
  [[-7.4, -5.6], [-10, -7.9]], [[7, -6], [11, -10.5]], [[0, -9], [0, -15]],
  [[-9, 0], [-17, 1]], [[9, 0], [17, -1]], [[-6.5, 7], [-12.5, 12.5]], [[6.5, 7], [11.5, 14]],
  [[-9, -1.5], [-15, -4.6], [-20.5, -9.5], [-25, -15], [-31.5, -24.5]],
  [[8.8, 3], [17, 6], [25, 8], [30.5, 11.5]],
  [[-9, 3.5], [-16, 8], [-27, 8], [-31.7, 4.4]], [[9, -3], [15, -7], [25, -10.5], [31.5, -12.3]],
  [[-0.5, 28], [-5, 31], [-11, 34]], [[0.6, 35], [9, 36], [18.5, 34]], [[5.5, -8], [8.3, -17], [8.5, -27], [14, -34]],
  // out to the far side: round the lake, east past the pond, the wolves' wood, the west and the south-east
  [[-5, 31], [-12, 29.5], [-24, 31], [-37, 29]], [[25, 8], [30, 3.5], [42, 3], [54, 6], [61.5, 2.5]],
  [[25, -10.5], [29, -20], [38, -28], [46, -35], [53, -41]], [[-31.5, -24.5], [-41, -21], [-48, -18], [-54, -18.5]], [[9, 36], [14, 42.5], [26, 47], [40, 46], [49.5, 38]],
  // to the mine, round the town hall, and on inside
  [[-4.6, -8.4], [-6.4, -15], [-6.6, -24], [-4.5, -33], [-3, -42], [-3, -52]],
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
  return Math.hypot(x, z) / (80 + Math.sin(a * 3 + 0.6) * 2.6 + Math.sin(a * 5 + 2) * 1.8 + Math.sin(a * 2 - 1) * 1.8 + Math.sin(a * 11) * 0.7 + 7 * Math.exp(-(((a + Math.PI / 2 + 0.05) / 0.5) ** 4)));
};
// ---------- the mine: a mountain on the north headland with one big cavern in it ----------
/** mountain radius, cavern radius, half the width and the height of the way in (which faces the village, +z) */
export const MINE = { x: -3, z: -61, r: 19, cave: 12.4, w: 2.3, h: 3.5, top: 21, roof: 7.4 };
const mineAt = (x: number, z: number) => { const dx = x - MINE.x, dz = z - MINE.z; return { dx, dz, d: Math.hypot(dx, dz) }; };
/** how far inside the cavern or the way in (negative = inside) */
export const caveSd = (x: number, z: number) => { const { dx, dz, d } = mineAt(x, z), q = Math.hypot(Math.max(Math.abs(dx) - MINE.w, 0), Math.max(-dz, 0)); return Math.min(d - MINE.cave, dz > 0 ? (Math.abs(dx) > MINE.w ? q : Math.abs(dx) - MINE.w) : q || 0.01); };
export const inMine = (x: number, z: number) => mineAt(x, z).d < MINE.r + 0.4 && caveSd(x, z) < 1.3;
/** distance to solid rock, seen from wherever you may stand */
const rockSd = (x: number, z: number) => Math.max(mineAt(x, z).d - MINE.r, -caveSd(x, z));
export const mountTop = (x: number, z: number) => { const k = mineAt(x, z).d / MINE.r; return k >= 1 ? 0 : 4.2 + (MINE.top - 4.2) * Math.pow(1 - k, 0.8); };
export const caveTop = (x: number, z: number) => { const { dz, d } = mineAt(x, z); return d < MINE.cave ? MINE.roof - 2.2 * (d / MINE.cave) ** 2 : dz > 0 ? MINE.h : 0; };
/** the height of the mountain over the ground when you stand on it: a little under its peaks */
export const onTop = (x: number, z: number) => (mineAt(x, z).d < MINE.r - 0.2 ? mountTop(x, z) : 0);
/** as high as feet get in the cavern and its way in before the head meets the rock; no limit anywhere else, or up on the mountain */
export const headroom = (x: number, y: number, z: number) => { const g = ground(MINE.x, MINE.z), t = mountTop(x, z); return t && caveSd(x, z) < 0 && y < g + t - 1.2 ? g + caveTop(x, z) - 1.9 : Infinity; };
/** is this point inside the rock? (camera) */
export const inRock = (x: number, y: number, z: number, pad: number) => { const h = y - ground(MINE.x, MINE.z); return h < mountTop(x, z) + pad && !(caveSd(x, z) < -pad && h < caveTop(x, z) - pad) && mineAt(x, z).d < MINE.r + pad; };

const wave = (x: number, z: number) => Math.sin(x * 0.17 + 1.3) * Math.cos(z * 0.15 - 0.4) + Math.sin((x + z) * 0.09) * 0.8;

function raw(x: number, z: number) {
  const d = edge(x, z), r = Math.hypot(x, z);
  let h = 1.2 + wave(x, z) * 0.34 * smooth(PLAZA + 1, PLAZA + 9, r);
  h += 4.6 * smooth(13, 3.6, Math.hypot(x - MILL.x, z - MILL.z)) * smooth(1, 0.84, d); // windmill hill
  return h;
}
const base = new Map<Spot, number>();
const plate = (s: Spot) => { let v = base.get(s); if (v === undefined) base.set(s, (v = raw(s.x, s.z))); return v; };
const FLAT_SPOTS: Spot[] = [...HOUSES, MILL, MINE];

/** ground height (carries on past the edge; use floor() to know whether there is any) */
export function ground(x: number, z: number) {
  let h = raw(x, z);
  for (const s of FLAT_SPOTS) { // level ground under every building
    const k = smooth(s.r + 2.4, s.r, Math.hypot(x - s.x, z - s.z));
    if (k > 0) h += (plate(s) - h) * k;
  }
  const p = shore(x, z); if (p < 2.5) { h += (1.15 - h) * smooth(2.5, 0.6, p); h -= 1.3 * smooth(0, -1.6, p); }
  return h;
}
/** the height feet stand on */
export const floor = (x: number, z: number) => {
  return edge(x, z) > 1 ? VOID : ground(x, z) + (Math.hypot(x, z) < PLAZA ? 0.1 : 0);
};

/** things you bump into; h = how tall (the camera only cares about tall ones) */
export type Solid = { x: number; z: number; r: number; h: number } | { x: number; z: number; w: number; d: number; ry: number; h: number };
const BODY = 0.34;
export class Walls {
  private cells = new Map<string, Solid[]>();
  add(s: Solid) {
    const r = 'r' in s ? s.r : Math.hypot(s.w, s.d) / 2, c = 4;
    for (let i = Math.floor((s.x - r - 1) / c); i <= Math.floor((s.x + r + 1) / c); i++)
      for (let j = Math.floor((s.z - r - 1) / c); j <= Math.floor((s.z + r + 1) / c); j++) {
        const k = i + ',' + j, a = this.cells.get(k); if (a) a.push(s); else this.cells.set(k, [s]);
      }
  }
  near(x: number, z: number) { return this.cells.get(Math.floor(x / 4) + ',' + Math.floor(z / 4)) ?? []; }
  /** what is right under (or round) a body at this height, if its top is no higher: nothing stands on a roof for long */
  under(x: number, y: number, z: number): { top: number; x: number; z: number } | null {
    for (const s of this.near(x, z)) { const top = ground(s.x, s.z) + s.h; if (y > top + 0.12 || y < top - 1.2) continue; const [a, b] = this.out(s, x, z); if (a !== x || b !== z) return { top, x: a, z: b }; } return null;
  }
  /** push a round body out of everything solid; y = how high its feet are, when it may pass over things */
  push(x: number, z: number, y = -Infinity): [number, number] {
    for (let n = 0; n < 2; n++) for (const s of this.near(x, z)) if (y < ground(s.x, s.z) + s.h) [x, z] = this.out(s, x, z);
    if (y > -Infinity && onTop(x, z) && y > ground(MINE.x, MINE.z) + mountTop(x, z) - 1.2) return [x, z];
    for (let n = 0; n < 3; n++) { // the mountain: out along the shortest way
      const d = rockSd(x, z); if (d >= BODY - 1e-3) break; const e = 0.02, gx = rockSd(x + e, z) - rockSd(x - e, z), gz = rockSd(x, z + e) - rockSd(x, z - e), k = (BODY - d) / (Math.hypot(gx, gz) || 1e-6); x += gx * k; z += gz * k;
    }
    return [x, z];
  }
  private out(s: Solid, x: number, z: number): [number, number] {
    if ('r' in s) { const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz) || 1e-4, m = s.r + BODY; return d < m ? [s.x + (dx / d) * m, s.z + (dz / d) * m] : [x, z]; }
    const c = Math.cos(s.ry), q = Math.sin(s.ry), dx = x - s.x, dz = z - s.z, lx = dx * c - dz * q, lz = dx * q + dz * c, hw = s.w / 2 + BODY, hd = s.d / 2 + BODY; if (Math.abs(lx) >= hw || Math.abs(lz) >= hd) return [x, z];
    let nx = lx, nz = lz; if (hw - Math.abs(lx) < hd - Math.abs(lz)) nx = Math.sign(lx || 1) * hw; else nz = Math.sign(lz || 1) * hd; return [s.x + nx * c + nz * q, s.z - nx * q + nz * c];
  }
  /** is this point inside something tall? (camera; leaves turn see-through instead, see woods.ts) */
  inside(x: number, y: number, z: number, pad: number) {
    if (inRock(x, y, z, pad)) return true;
    for (const s of this.near(x, z)) {
      if (s.h < 2 || y > ground(s.x, s.z) + s.h) continue;
      if ('r' in s) { if (s.r > 1 && Math.hypot(x - s.x, z - s.z) < s.r + pad) return true; continue; }
      const c = Math.cos(s.ry), q = Math.sin(s.ry), dx = x - s.x, dz = z - s.z;
      if (Math.abs(dx * c - dz * q) < s.w / 2 + pad && Math.abs(dx * q + dz * c) < s.d / 2 + pad) return true;
    }
    return false;
  }
}
/** feet this far under the water when you swim */
export const DEEP = 0.7;
/** out of your depth in the pond or the lake */
export const swims = (x: number, y: number, z: number) => !canStand(x, z) && y < POND.y - 0.4;
/** dry land: nobody sets up or wanders into the pond, though people may swim in it */
export const canStand = (x: number, z: number) => shore(x, z) > 0.15;
