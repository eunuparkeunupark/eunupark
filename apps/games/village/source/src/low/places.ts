// The village's places, rebuilt in low poly after the old game: market, workshop, estate agency, armoury, storehouse, factory, farm.
// Each is drawn facing +z round its own middle and turned to the square.
import * as THREE from 'three';
import { Lump } from './kit';
import { faceSquare, ground, type HouseDef, type PlaceId, type Walls } from './land';
import { thing, toolMesh, type Thing } from './tools';
import { DARK, STONE, WOOD, roof, windowAt } from './parts';
import { sign } from './signs';

const Y = 0.34, IRON = '#4a4e55', CREAM = '#fbf3df';
interface Out { smoke: THREE.Vector3[]; walls: Walls; group: THREE.Group }
type Sign = Exclude<PlaceId, 'box'>;
interface Ctx { L: Lump; h: HouseDef; r: () => number; /** front wall */ f: number; top: number; board(id: Sign, w: number, x: number, y: number, z: number): void; smoke(x: number, y: number, z: number): void; solid(x: number, z: number, w: number, d: number, h: number): void; put(o: THREE.Object3D, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number): void }

const crate = (L: Lump, x: number, z: number, s: number, ry = 0, y = 0) => L.at({ at: [x, y, z], rot: [0, ry, 0] }, () => { L.box(s, s, s, '#b98a57', { at: [0, s / 2, 0], tint: 0.08 }); for (const k of [-1, 1]) L.box(s * 1.05, s * 0.14, s * 1.05, WOOD, { at: [0, s / 2 + k * s * 0.44, 0] }); });
const barrel = (L: Lump, x: number, z: number, s = 1) => L.at({ at: [x, 0, z], s }, () => { L.cyl(0.34, 0.28, 0.45, 8, WOOD, { tint: 0.1 }).cyl(0.28, 0.34, 0.45, 8, WOOD, { at: [0, 0.45, 0], tint: 0.1 }); for (const y of [0.16, 0.7]) L.cyl(0.345, 0.345, 0.07, 8, IRON, { at: [0, y, 0] }); });
/** pitched roof with its gable walls; `turn` = ridge runs along x */
const pitched = (L: Lump, h: HouseDef, top: number, r: () => number, beam: string) => {
  const span = h.side ? h.d : h.w, len = h.side ? h.w : h.d, rise = span * 0.5;
  L.at({ at: [0, top, 0], rot: [0, h.side ? Math.PI / 2 : 0, 0] }, () => { L.prism(span, rise, len, h.wall, { tint: 0.02 }); for (const z of [-1, 1]) L.box(span * 0.98, 0.2, 0.2, beam, { at: [0, 0.02, z * (len / 2)] }); L.at({ at: [0, rise, 0] }, () => roof(L, span, len + 0.9, rise, h.roof, r)); });
  return rise;
};
const base = ({ L, h }: Ctx, stone = STONE) => { L.box(h.w + 0.36, 1, h.d + 0.36, stone, { at: [0, Y - 0.5, 0], tint: 0.06 }).box(h.w, h.h, h.d, h.wall, { at: [0, Y + h.h / 2, 0], tint: 0.03 }); };
const door = (L: Lump, x: number, z: number, c: string, frame = DARK) => L.box(1.34, 2, 0.22, frame, { at: [x, Y + 1, z] }).box(1.04, 1.8, 0.24, c, { at: [x, Y + 0.9, z + 0.05] }).ico(0.06, 0, '#f4c542', { at: [x + 0.36, Y + 0.9, z + 0.2] }).box(1.5, 0.22, 0.7, STONE, { at: [x, 0.08, z + 0.5] });
/** a board standing on the eave, clear of the roof */
const over = (c: Ctx, id: Sign, w: number, frame = DARK) => { const y = c.top + 0.52, z = c.f + 0.66; c.L.box(w + 0.16, w * 0.328 + 0.16, 0.12, frame, { at: [0, y, z] }); for (const s of [-1, 1]) c.L.box(0.1, 0.1, 0.5, frame, { at: [s * w * 0.4, y - 0.1, z - 0.26] }).box(0.1, 0.5, 0.1, frame, { at: [s * w * 0.4, y - 0.5, z - 0.05] }); c.board(id, w, 0, y, z + 0.075); };
const lampOn = (L: Lump, x: number, y: number, z: number) => L.box(0.08, 0.08, 0.3, IRON, { at: [x, y + 0.24, z + 0.12] }).cyl(0.13, 0.09, 0.26, 6, '#ffe39a', { at: [x, y - 0.06, z + 0.26], tint: 0.02 }).cyl(0, 0.19, 0.14, 6, IRON, { at: [x, y + 0.2, z + 0.26] });

const DRAW: Record<PlaceId, (c: Ctx) => void> = {
  // brick store, striped awning, full window, produce outside, a giant pickaxe over the sign
  shop(c) {
    const { L, h, f, top } = c; base(c);
    for (let i = 0; i < 26; i++) { const s = i % 13, row = Math.floor(i / 13); L.box(0.42, 0.16, 0.06, i % 3 ? '#c4745a' : '#9c5540', { at: [-h.w / 2 + 0.3 + s * 0.48, top - 0.62 - row * 0.3 - (s % 2) * 0.14, f] }); }
    L.box(h.w + 0.3, 0.28, h.d + 0.3, CREAM, { at: [0, top, 0] }).box(h.w + 0.05, 0.55, h.d + 0.05, h.wall, { at: [0, top + 0.38, 0], tint: 0.03 }).box(h.w + 0.3, 0.16, h.d + 0.3, CREAM, { at: [0, top + 0.72, 0] });
    L.box(3.5, 1.72, 0.16, DARK, { at: [1, Y + 1.06, f] }).box(3.24, 1.46, 0.12, '#9fdcf2', { at: [1, Y + 1.06, f + 0.05], tint: 0.08 }); for (const x of [-0.08, 1, 2.08]) L.box(0.09, 1.46, 0.1, DARK, { at: [x, Y + 1.06, f + 0.1] });
    door(L, -2.1, f, '#3f6b34');
    const n = 11, w = (h.w + 0.5) / n; L.at({ at: [0, Y + 2.32, f + 0.02], rot: [0.5, 0, 0] }, () => { for (let i = 0; i < n; i++) { const x = -(h.w + 0.5) / 2 + (i + 0.5) * w, col = i % 2 ? '#fff8ec' : '#c8342a'; L.box(w, 0.08, 1.5, col, { at: [x, 0, 0.75], tint: 0.02 }).cyl(0.001, w * 0.56, 0.3, 4, col, { at: [x, -0.02, 1.46], rot: [Math.PI - 0.5, Math.PI / 4, 0], tint: 0.02 }); } });
    c.board('shop', 2.9, 0, top + 0.72, f + 0.24); L.box(3.1, 1.12, 0.16, DARK, { at: [0, top + 0.72, f + 0.13] });
    lampOn(L, -2.85, Y + 2.5, f); lampOn(L, 2.85, Y + 2.5, f);
    L.at({ at: [0, top + 1.72, 0.9], s: 4.2, rot: [0, 0.5, 0] }, () => thing(L, 'apple')); L.cyl(0.5, 0.62, 0.34, 8, CREAM, { at: [0, top + 0.8, 0.9] });
    for (const [x, k] of [[0.1, 'apple'], [1.15, 'orange'], [2.2, 'strawberry']] as [number, Thing][]) { L.box(0.92, 0.5, 0.72, '#b98a57', { at: [x, 0.25, f + 1.1], rot: [0.18, 0, 0], tint: 0.08 }); for (let i = 0; i < 9; i++) L.at({ at: [x - 0.3 + (i % 3) * 0.3, 0.6 - Math.floor(i / 3) * 0.05, f + 0.9 + Math.floor(i / 3) * 0.22], rot: [0.2, i * 2.1, 0.2], s: 0.92 }, () => thing(L, k)); }
    for (const [x, k] of [[-0.3, 'corn'], [0.1, 'pumpkin'], [0.95, 'cabbage'], [1.4, 'carrot'], [2, 'cherry']] as [number, Thing][]) c.L.at({ at: [x + 0.15, Y + 0.56, f + 0.24], rot: [0, x, 0], s: 0.9 }, () => thing(L, k));
    c.solid(1.15, f + 1.1, 3.1, 0.8, 0.7); barrel(L, 3.35, f + 0.3); c.solid(3.35, f + 0.3, 0.6, 0.6, 1);
  },
  // half-timbered cottage with a big window and a carpenter's yard: wood goes in, tools come out
  workshop(c) {
    const { L, h, r, f, top } = c; base(c); pitched(L, h, top, r, DARK);
    for (const x of [-0.5, -0.17, 0.17, 0.5]) L.box(0.2, h.h, 0.12, DARK, { at: [x * (h.w - 0.1), Y + h.h / 2, f + 0.02] }); for (const y of [0.1, 1.7, h.h - 0.1]) L.box(h.w, 0.16, 0.12, DARK, { at: [0, Y + y, f + 0.02] }); for (const s of [-1, 1]) L.box(0.14, 1.15, 0.1, DARK, { at: [s * 1.75, Y + 2.14, f + 0.03], rot: [0, 0, s * 0.95] });
    L.box(1.5, 1.1, 0.14, DARK, { at: [-1.78, Y + 0.95, f + 0.04] }).box(1.3, 0.9, 0.12, '#9fdcf2', { at: [-1.78, Y + 0.95, f + 0.08], tint: 0.08 }).box(0.07, 0.9, 0.1, DARK, { at: [-1.78, Y + 0.95, f + 0.12] }); door(L, 1.78, f + 0.03, '#a5542f');
    for (const s of [-1, 1]) windowAt(L, s * h.w / 2, Y + 1.5, 0, s * Math.PI / 2, '#a5542f', false);
    over(c, 'workshop', 2.5);
    // a crossed axe and pickaxe over the board; out front a bench with a half-made axe and a vice, a sawhorse with a log in it, planks, a pile of logs
    for (const k of [-1, 1]) { const big = toolMesh(k < 0 ? 11 : 21); big.scale.setScalar(2); c.put(big, k * -0.15, top + 1.62, f + 0.66 + k * 0.05, 0, k * Math.PI / 2, 0); big.rotation.set(0, 0, k * 0.75); }
    L.at({ at: [-1.35, 0, f + 1.55] }, () => {
      L.box(2, 0.12, 0.78, '#c9975f', { at: [0, 0.78, 0], tint: 0.06 }).box(1.7, 0.1, 0.5, '#a9713f', { at: [0, 0.28, 0], tint: 0.08 }); for (const x of [-0.85, 0.85]) for (const z of [-0.28, 0.28]) L.box(0.13, 0.76, 0.13, WOOD, { at: [x, 0.36, z] });
      L.box(0.2, 0.2, 0.22, IRON, { at: [0.82, 0.92, 0.2] }).cyl(0.03, 0.03, 0.34, 5, '#c3c9cf', { at: [0.82, 0.92, 0.28], rot: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 6; i++) L.ico(0.05, 0, '#e6c48f', { at: [-0.5 + r() * 1.1, 0.85, -0.2 + r() * 0.45], s: [1.3, 0.3, 0.8], rot: [0, i, 0] });
      for (let i = 0; i < 4; i++) L.cyl(0.055, 0.06, 0.7, 6, '#a9713f', { at: [-0.5 + i * 0.13, 0.4, -0.35], rot: [Math.PI / 2, 0, 0], tint: 0.1 });
    }); const half = toolMesh(21); half.scale.setScalar(0.85); c.put(half, -1.2, 0.87, f + 1.52, 0, 0, 0); half.rotation.set(0, 0, 1.35); c.solid(-1.35, f + 1.55, 2, 0.78, 1);
    L.at({ at: [2.55, 0, f + 1.5], rot: [0, -0.5, 0] }, () => { for (const x of [-0.42, 0.42]) for (const k of [-1, 1]) L.box(0.1, 1, 0.1, '#a9713f', { at: [x, 0.42, 0], rot: [k * 0.62, 0, 0] }); L.cyl(0.19, 0.2, 1.5, 7, WOOD, { at: [0.75, 0.66, 0], rot: [0, 0, Math.PI / 2], tint: 0.1 }).cyl(0.165, 0.165, 1.52, 7, '#e0b984', { at: [0.76, 0.66, 0], rot: [0, 0, Math.PI / 2], tint: 0.03 }); L.box(0.02, 0.24, 0.72, '#dfe5ea', { at: [0.05, 0.95, 0.16], rot: [0.35, 0, 0] }).box(0.05, 0.2, 0.16, '#a5542f', { at: [0.05, 1.1, 0.56], rot: [0.35, 0, 0] }); }); c.solid(2.55, f + 1.5, 1.5, 0.8, 1);
    for (const [x, y] of [[0, 0.17], [0.36, 0.17], [0.72, 0.17], [0.18, 0.47], [0.54, 0.47], [0.36, 0.77]]) L.cyl(0.18, 0.18, 1.9, 7, WOOD, { at: [-h.w / 2 - 1.1 + x, y, -0.9], rot: [Math.PI / 2, 0, 0], tint: 0.1 }).cyl(0.145, 0.145, 1.92, 7, '#e0b984', { at: [-h.w / 2 - 1.1 + x, y, -0.91], rot: [Math.PI / 2, 0, 0], tint: 0.04 }); c.solid(-h.w / 2 - 0.74, 0.05, 1.1, 1.9, 1);
    for (let i = 0; i < 3; i++) L.box(0.24, 2, 0.06, ['#d3a064', '#c9975f', '#dcb078'][i], { at: [h.w / 2 + 0.34, 0.95, -1.2 + i * 0.3], rot: [0, Math.PI / 2, 0.2], tint: 0.06 });
  },
  // stucco, blue roof, a plaque with two lamps, flower boxes, a SALE post in the yard
  realty(c) {
    const { L, h, r, f, top } = c, navy = '#1f4e85'; base(c); pitched(L, h, top, r, '#ffffff');
    for (const x of [-1, 1]) for (const z of [-1, 1]) L.box(0.26, h.h, 0.26, '#ffffff', { at: [x * (h.w / 2 - 0.04), Y + h.h / 2, z * (h.d / 2 - 0.04)] });
    door(L, 0, f, navy, '#ffffff'); for (const s of [-1, 1]) { windowAt(L, s * 1.72, Y + 1.25, f, 0, navy, true); windowAt(L, s * h.w / 2, Y + 1.4, 0, s * Math.PI / 2, navy, false); }
    over(c, 'realty', 2.6, '#c9a040');
    L.box(0.1, 1.5, 0.1, WOOD, { at: [-2.5, 0.7, f + 1.5] }).box(1, 0.1, 0.1, WOOD, { at: [-2.1, 1.4, f + 1.5] }).box(0.76, 0.5, 0.06, '#ffffff', { at: [-2.02, 1.05, f + 1.5] }).prism(0.44, 0.17, 0.07, '#c62828', { at: [-2.02, 1.07, f + 1.51] }).box(0.3, 0.16, 0.07, '#c62828', { at: [-2.02, 0.98, f + 1.51] });
    L.cyl(0.24, 0.18, 0.34, 7, '#b5653a', { at: [1.05, 0, f + 0.55] }).cyl(0.13, 0.15, 0.62, 6, '#4e8a3a', { at: [1.05, 0.32, f + 0.55] }).cyl(0.06, 0.07, 0.3, 5, '#4e8a3a', { at: [1.27, 0.55, f + 0.55] });
  },
  // stone smithy with an open front, glowing forge, anvil and a rack of blades
  armory(c) {
    const { L, h, r, f, top } = c; L.box(h.w + 0.36, 1, h.d + 0.36, STONE, { at: [0, Y - 0.5, 0], tint: 0.06 });
    const back = h.d - 1.5; L.box(h.w, h.h, back, h.wall, { at: [0, Y + h.h / 2, -0.75], tint: 0.04 }); for (let i = 0; i < 16; i++) L.box(0.5 + r() * 0.3, 0.26, 0.08, i % 2 ? '#b6b0a5' : '#948e84', { at: [-h.w / 2 + 0.4 + r() * (h.w - 0.8), Y + 0.3 + r() * (h.h - 0.6), f - 1.5] });
    for (const x of [-1, 1]) L.box(0.34, h.h, 0.34, DARK, { at: [x * (h.w / 2 - 0.15), Y + h.h / 2, f - 0.15] }); L.box(h.w, 0.3, 0.34, DARK, { at: [0, top - 0.1, f - 0.15] }); pitched(L, h, top, r, DARK);
    L.box(1.5, 1.05, 0.8, '#8a4a3a', { at: [1.6, Y + 0.5, f - 1.3], tint: 0.08 }).box(1.1, 0.16, 0.5, '#ff7a1e', { at: [1.6, Y + 1.06, f - 1.22], tint: 0.16 }).box(1.7, 0.16, 0.9, STONE, { at: [1.6, Y + 1.0, f - 1.32] });
    for (let i = 0; i < 5; i++) L.ico(0.1, 0, i % 2 ? '#ffc24a' : '#ff5a1a', { at: [1.25 + i * 0.17, Y + 1.16, f - 1.12 - (i % 2) * 0.14] });
    L.box(1.9, 0.12, 0.12, DARK, { at: [-1.5, Y + 2, f - 1.42] }).box(1.9, 0.12, 0.12, DARK, { at: [-1.5, Y + 1.1, f - 1.42] }); for (let i = 0; i < 4; i++) L.at({ at: [-2.2 + i * 0.47, Y + 0.72, f - 1.32], rot: [0, 0, i % 2 ? 0.06 : -0.06] }, () => { if (i === 3) L.cyl(0.05, 0.05, 1.8, 5, WOOD).cyl(0, 0.12, 0.34, 4, '#dfe5ea', { at: [0, 1.75, 0] }); else L.box(0.13, 1.25, 0.05, '#dfe5ea', { at: [0, 0.95, 0] }).cyl(0, 0.09, 0.2, 4, '#dfe5ea', { at: [0, 1.56, 0], s: [1, 1, 0.4] }).box(0.42, 0.09, 0.1, '#c9a040', { at: [0, 0.3, 0] }).box(0.09, 0.3, 0.09, DARK, { at: [0, 0.13, 0] }); });
    L.cyl(0.34, 0.38, 0.5, 8, WOOD, { at: [-0.1, Y, f - 0.5] }).box(0.42, 0.22, 0.34, IRON, { at: [-0.1, Y + 0.6, f - 0.5] }).box(1, 0.2, 0.42, '#3a3d42', { at: [-0.1, Y + 0.78, f - 0.5] }).cyl(0, 0.17, 0.46, 5, '#3a3d42', { at: [-0.56, Y + 0.78, f - 0.5], rot: [0, 0, Math.PI / 2] });
    over(c, 'armory', 2.5);
    for (const s of [-1, 1]) L.at({ at: [s * (h.w / 2 - 0.15), Y + 1.5, f + 0.06] }, () => L.cyl(0.36, 0.36, 0.1, 8, s > 0 ? '#3d78b8' : '#c9483b', { rot: [Math.PI / 2, 0, 0] }).ico(0.12, 0, '#f4c542', { at: [0, 0, 0.1] }));
    L.box(0.9, 2.6, 0.9, '#8f877b', { at: [1.6, top + 0.9, -0.9], tint: 0.08 }).box(1.1, 0.22, 1.1, '#6f685e', { at: [1.6, top + 2.2, -0.9] }); c.smoke(1.6, top + 2.5, -0.9);
  },
  // red plank barn with white braces, loft hoist, crates and barrels
  box(c) {
    const { L, h, r, f, top } = c, W = '#f4efe6'; base(c); const rise = pitched(L, h, top, r, W);
    for (let i = 0; i < 9; i++) L.box(0.05, h.h, 0.06, '#8c3129', { at: [-h.w / 2 + 0.45 + i * 0.54, Y + h.h / 2, f + 0.01] }); for (const x of [-1, 1]) for (const z of [-1, 1]) L.box(0.28, h.h, 0.28, W, { at: [x * (h.w / 2 - 0.04), Y + h.h / 2, z * (h.d / 2 - 0.04)] });
    L.box(2.7, 2.3, 0.12, '#2a1c15', { at: [0, Y + 1.12, f] }); for (const s of [-1, 1]) L.at({ at: [s * 0.95, Y + 1.1, f + 0.12] }, () => { L.box(1.24, 2.2, 0.1, '#b9483c', { tint: 0.04 }); for (const k of [-1, 1]) L.box(1.24, 0.16, 0.14, W, { at: [0, k * 1.02, 0] }).box(0.16, 2.2, 0.14, W, { at: [k * 0.54, 0, 0] }).box(0.15, 2.2, 0.13, W, { rot: [0, 0, k * 0.47] }); });
        L.box(0.95, 0.85, 0.12, W, { at: [0, top + rise * 0.36, f + 0.04] }).box(0.72, 0.62, 0.12, '#8c3129', { at: [0, top + rise * 0.36, f + 0.08] }).box(0.2, 0.2, 1.7, DARK, { at: [0, top + rise * 0.72, f + 0.7] }).box(0.04, 0.8, 0.04, '#c9b48a', { at: [0, top + rise * 0.72 - 0.45, f + 1.35] }); crate(L, 0, f + 1.35, 0.46, 0.3, top + rise * 0.72 - 1.3);
    crate(L, -2.1, f + 0.8, 0.8, 0.1); crate(L, -1.35, f + 1.15, 0.62, -0.3); crate(L, -2, f + 0.85, 0.55, 0.5, 0.8); barrel(L, 2, f + 0.6); barrel(L, 2.6, f + 1.05, 0.85); c.solid(-1.8, f + 0.9, 1.7, 1, 1.5); c.solid(2.25, f + 0.8, 1.2, 0.8, 1);
  },
  // metal hall with a saw-tooth roof, two stacks, pipes and a big gear
  factory(c) {
    const { L, h, f, top } = c; base(c, '#8d8d8d');
    for (let i = 0; i < 12; i++) for (const z of [-1, 1]) L.box(0.12, h.h, 0.08, '#86929c', { at: [-h.w / 2 + 0.3 + i * 0.58, Y + h.h / 2, z * f] });
    for (let i = 0; i < 3; i++) L.at({ at: [-h.w / 2 + (i + 0.5) * (h.w / 3), top, 0] }, () => { const q = h.w / 3, v = (x: number, y: number, z: number) => new THREE.Vector3(x * q, y, z * (h.d + 0.3)), col = new THREE.Color(h.roof), g = new THREE.Color('#9fdcf2'), A = [v(-.5, 0, .5), v(.5, 0, .5), v(.5, 1.15, .5)], B = [v(-.5, 0, -.5), v(.5, 0, -.5), v(.5, 1.15, -.5)]; L.tri(A[0], A[1], A[2], col); L.tri(B[1], B[0], B[2], col); L.tri(A[0], A[2], B[2], col); L.tri(A[0], B[2], B[0], col); L.tri(A[1], B[1], B[2], g); L.tri(A[1], B[2], A[2], g); });
    L.box(h.w + 0.24, 0.2, h.d + 0.24, '#6c757e', { at: [0, top, 0] }); L.box(1.9, 2.1, 0.14, '#5d666f', { at: [-2.1, Y + 1.05, f + 0.04] }); for (let i = 0; i < 6; i++) L.box(1.7, 0.24, 0.1, i % 2 ? '#f2c230' : '#33363c', { at: [-2.1, Y + 0.22 + i * 0.34, f + 0.1] });
    for (const x of [-0.3, 1, 2.3]) for (const y of [0.9, 1.9]) L.box(1, 0.66, 0.12, '#5d666f', { at: [x, Y + y, f + 0.03] }).box(0.84, 0.5, 0.12, '#bfe9f7', { at: [x, Y + y, f + 0.06], tint: 0.1 });
    L.box(2.5, 0.9, 0.14, '#33363c', { at: [0.9, top + 0.15, f + 0.2] }); c.board('factory', 2.34, 0.9, top + 0.15, f + 0.285);
    for (const [x, k] of [[2.5, 1], [1.5, 0.8]] as const) { L.cyl(0.32 * k, 0.42 * k, 4 * k, 8, '#b0554a', { at: [x, top, -1.4], tint: 0.06 }).cyl(0.36 * k, 0.36 * k, 0.3, 8, '#f2f0ea', { at: [x, top + 3.3 * k, -1.4] }); c.smoke(x, top + 4.2 * k, -1.4); }
    L.cyl(0.14, 0.14, 2.6, 6, '#c98a1e', { at: [-h.w / 2 - 0.2, 0, 1.2] }).cyl(0.14, 0.14, 1.6, 6, '#c98a1e', { at: [-h.w / 2 - 0.2, 2.55, 1.2], rot: [Math.PI / 2, 0, Math.PI] });
    L.at({ at: [-3, 0.62, f + 0.75], rot: [-0.25, 0.3, 0] }, () => { L.cyl(0.46, 0.46, 0.18, 10, '#c3ccd6', { at: [0, 0, -0.09], rot: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; L.box(0.2, 0.2, 0.18, '#aab4be', { at: [Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0], rot: [0, 0, a] }); } L.cyl(0.16, 0.16, 0.2, 6, '#33363c', { at: [0, 0, -0.1], rot: [Math.PI / 2, 0, 0] }); });
    barrel(L, 3, f + 0.6); c.solid(3, f + 0.6, 0.7, 0.7, 1); c.solid(-3, f + 0.75, 1, 0.5, 1);
  },
  // a fenced field (what grows in it is farm.ts), a scarecrow and a little tool shed
  farm(c) {
    const { L, h, f } = c, hw = h.w / 2;
    const fence = (x: number, z: number, len: number, ry: number) => { L.at({ at: [x, 0, z], rot: [0, ry, 0] }, () => { for (const y of [0.42, 0.8]) L.box(len, 0.11, 0.09, '#a8763f', { at: [0, y, 0], tint: 0.08 }); const n = Math.max(1, Math.round(len / 1.3)); for (let i = 0; i <= n; i++) L.box(0.16, 1.05, 0.16, WOOD, { at: [-len / 2 + (i / n) * len, 0.5, 0] }); }); ry ? c.solid(x, z, 0.16, len, 1) : c.solid(x, z, len, 0.16, 1); };
    fence(0, -f, h.w, 0); fence(-hw, 0, h.d, Math.PI / 2); fence(hw, 0, h.d, Math.PI / 2); const gate = 2, side = (h.w - gate) / 2; fence(-hw + side / 2, f, side, 0); fence(hw - side / 2, f, side, 0);
    for (const s of [-1, 1]) L.box(0.2, 2.5, 0.2, DARK, { at: [s * (gate / 2 + 0.05), 1.2, f] }); L.box(2.5, 0.84, 0.14, DARK, { at: [0, 2.45, f] }); c.board('farm', 2.34, 0, 2.45, f + 0.085);
    L.at({ at: [-hw + 1.1, 0, -3.4] }, () => { L.box(1.3, 1.7, 1.8, '#c9a06a', { at: [0, 0.8, 0], tint: 0.06 }).prism(1.7, 0.7, 2.1, '#b8452f', { at: [0, 1.62, 0] }).box(0.1, 1.2, 0.7, DARK, { at: [0.66, 0.62, 0] }); }); c.solid(-hw + 1.1, -3.4, 1.3, 1.8, 2);
    crate(L, -hw + 0.85, -0.4, 0.6, 0.2); for (let i = 0; i < 4; i++) L.at({ at: [-hw + 0.72 + (i % 2) * 0.26, 0.66, -0.52 + Math.floor(i / 2) * 0.24], rot: [0, i, 0.4] }, () => thing(L, i % 2 ? 'cabbage' : 'carrot')); c.solid(-hw + 0.85, -0.4, 0.6, 0.6, 0.7); L.at({ at: [-hw + 1, 0, 2.4], rot: [0, 0.5, 0] }, () => { L.box(0.1, 1.9, 0.1, DARK, { at: [0, 0.95, 0] }).box(1.3, 0.1, 0.1, DARK, { at: [0, 1.35, 0] }).box(0.52, 0.62, 0.3, '#4e79b8', { at: [0, 1.18, 0] }); for (const s of [-1, 1]) L.box(0.44, 0.2, 0.22, '#4e79b8', { at: [s * 0.4, 1.36, 0] }); L.ico(0.25, 1, '#f1d9a6', { at: [0, 1.8, 0] }).cyl(0.42, 0.46, 0.05, 8, '#dfb75f', { at: [0, 1.95, 0] }).cyl(0.14, 0.24, 0.24, 7, '#dfb75f', { at: [0, 2, 0] }); });
  },
};

export function buildPlace(L: Lump, h: HouseDef, r: () => number, o: Out) {
  const ry = faceSquare(h.x, h.z), y = ground(h.x, h.z), cs = Math.cos(ry), sn = Math.sin(ry), at = (x: number, z: number): [number, number] => [h.x + x * cs + z * sn, h.z - x * sn + z * cs], g = new THREE.Group(); g.position.set(h.x, y, h.z); g.rotation.y = ry; o.group.add(g);
  const put: Ctx['put'] = (m, x, v, z, rx = 0, qy = 0, rz = 0) => { m.position.set(x, v, z); m.rotation.set(rx, qy, rz); g.add(m); };
  const solid: Ctx['solid'] = (x, z, w, d, tall) => { const [a, b] = at(x, z); o.walls.add({ x: a, z: b, w, d, ry, h: tall }); };
  L.at({ at: [h.x, y, h.z], rot: [0, ry, 0] }, () => DRAW[h.place!]({ L, h, r, f: h.d / 2, top: Y + h.h, put, solid, board: (id, w, x, v, z) => put(sign(id, w), x, v, z), smoke: (x, v, z) => { const [a, b] = at(x, z); o.smoke.push(new THREE.Vector3(a, y + v, b)); } }));
  if (h.place !== 'farm') solid(0, 0, h.w + 0.3, h.d + 0.3, h.h + 2.4);
}
/** where you stand to use a place, in front of its door */
export const doorOf = (id: PlaceId, houses: HouseDef[], x = 0, out = 1.2): { x: number; z: number; ry: number } => { const h = houses.find((v) => v.place === id)!, ry = faceSquare(h.x, h.z), d = h.d / 2 + out; return { x: h.x + x * Math.cos(ry) + d * Math.sin(ry), z: h.z - x * Math.sin(ry) + d * Math.cos(ry), ry }; };
