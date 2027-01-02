// Pieces shared by houses and the village's places.
import * as THREE from 'three';
import { Lump } from './kit';
import { glowing } from './light';

export const WOOD = '#8a5f3b', DARK = '#6b472b', STONE = '#b9b3a8', ROCK = '#a39b8f';
export function roof(L: Lump, span: number, len: number, rise: number, color: string, r: () => number) {
  const ang = Math.atan2(rise, span / 2), S = Math.hypot(rise, span / 2) + 0.55, rows = Math.max(3, Math.round(S / 0.75)), c = new THREE.Color();
  for (const side of [-1, 1]) L.at({ rot: [0, 0, -side * ang] }, () => {
    for (let i = 0; i < rows; i++) {
      const cuts = 3 + Math.floor(r() * 3); let z = -len / 2;
      for (let k = 0; k < cuts; k++) {
        const w = k === cuts - 1 ? len / 2 - z : (len / cuts) * (0.8 + r() * 0.4);
        c.set(color).multiplyScalar(0.9 + r() * 0.2);
        L.box((S / rows) * 1.2, 0.13, w, c, { at: [side * ((i + 0.52) * (S / rows)), 0.16 + r() * 0.02, z + w / 2], rot: [0, 0, side * 0.11], tint: 0.02 });
        z += w;
      }
    }
  });
  L.cyl(0.17, 0.17, len + 0.12, 6, new THREE.Color(color).multiplyScalar(0.72), { at: [0, 0.2, -len / 2 - 0.06], rot: [Math.PI / 2, 0, 0] });
}
let panes = 0; const LIT = glowing('#ffc06e', 1.9); // somebody is home behind two windows out of three
export function windowAt(L: Lump, x: number, y: number, z: number, ry: number, shutter: string, box: boolean) {
  L.at({ at: [x, y, z], rot: [0, ry, 0] }, () => {
    L.box(0.86, 0.96, 0.14, '#fbf7ee').box(0.68, 0.78, 0.1, panes++ % 3 ? LIT : '#8fd0ee', { at: [0, 0, 0.06], tint: 0.1 }).box(0.07, 0.78, 0.08, '#fbf7ee', { at: [0, 0, 0.1] }).box(0.68, 0.07, 0.06, '#fbf7ee', { at: [0, 0, 0.1] });
    for (const s of [-1, 1]) L.box(0.32, 0.94, 0.1, shutter, { at: [s * 0.61, 0, 0.03] });
    if (!box) return;
    L.box(0.98, 0.22, 0.3, WOOD, { at: [0, -0.62, 0.16] });
    ['#e5484d', '#f4c542', '#f2f0ea', '#e58fa5'].forEach((c, i) => L.ico(0.13, 0, '#5c9a41', { at: [-0.36 + i * 0.24, -0.47, 0.17], tint: 0.1 }).ico(0.085, 0, c, { at: [-0.36 + i * 0.24, -0.37, 0.2] }));
  });
}
