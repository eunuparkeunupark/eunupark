// The low-poly village island: ground, sea, houses, trees, animals. No shops, mines or production.
import * as THREE from 'three';
import { FLAT, Lump, clamp, rng, smooth } from './kit';
import { HOUSES, MILL, PIER, PLAZA, POND, PATHS, SEA, Walls, canStand, faceSquare, ground, pathDist, shore, type HouseDef } from './land';

export const SKY = { top: '#4f9fe0', low: '#cfeaf6' };
const GRASS = ['#7cb850', '#71ae49', '#88c159', '#68a445'], SAND = '#ecd9a0', DIRT = '#d5b37c', ROCK = '#a39b8f';
const WOOD = '#8a5f3b', DARK = '#6b472b', STONE = '#b9b3a8';

// ---------- ground ----------
function makeGround() {
  const L = new Lump(2), r = rng(5), step = 1.25, n = 88, half = (n * step) / 2, pts: THREE.Vector3[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = -half + i * step + (j % 2 ? step / 2 : 0) + (r() - 0.5) * step * 0.45, z = -half + j * step + (r() - 0.5) * step * 0.45;
    pts.push(new THREE.Vector3(x, ground(x, z), z));
  }
  const c = new THREE.Color(), mid = new THREE.Vector3(), N = new THREE.Vector3(), e = new THREE.Vector3();
  const face = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => {
    mid.copy(a).add(b).add(d).divideScalar(3);
    if (mid.y < -3.4) return; // deep sea floor is never seen
    N.subVectors(b, a).cross(e.subVectors(d, a)).normalize();
    const pd = pathDist(mid.x, mid.z), rr = Math.hypot(mid.x, mid.z), pond = Math.hypot(mid.x - POND.x, mid.z - POND.z);
    if (mid.y < 0.62 && shore(mid.x, mid.z) > 0.8) c.set(SAND);
    else if (rr < PLAZA + 0.4) c.set('#b9a88a');
    else if (pond < POND.r + 0.5) c.set('#c9b27c');
    else if (pd < 1.25) c.set(DIRT);
    else if (Math.abs(N.y) < 0.55) c.set(ROCK);
    else c.set(GRASS[Math.min(3, Math.floor((Math.sin(mid.x * 0.21) * Math.cos(mid.z * 0.18) * 0.5 + 0.5) * 3 + r() * 1.3))]);
    c.multiplyScalar(0.96 + r() * 0.08); L.tri(a, b, d, c);
  };
  const w = n + 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = pts[j * w + i], b = pts[j * w + i + 1], d = pts[(j + 1) * w + i], f = pts[(j + 1) * w + i + 1];
    if (j % 2) { face(a, d, b); face(b, d, f); } else { face(a, d, f); face(a, f, b); }
  }
  return L.mesh(false, true);
}

function makeSea() {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color(), r = rng(8), rings = [0, 30, 38, 42, 46, 50, 55, 61, 69, 79, 92, 110, 135, 170, 220, 300], seg = 56;
  const P = rings.map((q, i) => Array.from({ length: seg }, (_, k) => { const a = ((k + (i % 2) / 2) / seg) * Math.PI * 2, d = q * (1 + (i && i < rings.length - 1 ? (r() - 0.5) * 0.06 : 0)); return [Math.cos(a) * d, 0, Math.sin(a) * d]; }));
  const tri = (...t: number[][]) => {
    const x = (t[0][0] + t[1][0] + t[2][0]) / 3, z = (t[0][2] + t[1][2] + t[2][2]) / 3, s = shore(x, z);
    c.set('#7fdcd6').lerp(new THREE.Color('#3fa9cf'), smooth(1.02, 1.5, s)).lerp(new THREE.Color('#3b93c6'), smooth(1.5, 3.5, s)).multiplyScalar(0.97 + r() * 0.06);
    for (const v of t) { pos.push(...v); col.push(c.r, c.g, c.b); }
  };
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < seg; k++) {
    const k1 = (k + 1) % seg, a = P[i - 1][k], b = P[i - 1][k1], d = P[i][k], e = P[i][k1];
    if (i % 2) { if (i > 1) tri(a, b, d); tri(b, e, d); } else { tri(a, e, d); tri(a, b, e); }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const time = { value: 0 }, m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position;\ntransformed.y += (sin(position.x*.35+uT*.9)+cos(position.z*.31-uT*.7+position.x*.12))*.085;');
  };
  const mesh = new THREE.Mesh(g, m); mesh.position.y = SEA; mesh.receiveShadow = true;
  return { mesh, time };
}

// ---------- buildings ----------
function roof(L: Lump, span: number, len: number, rise: number, color: string, r: () => number) {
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
function windowAt(L: Lump, x: number, y: number, z: number, ry: number, shutter: string, box: boolean) {
  L.at({ at: [x, y, z], rot: [0, ry, 0] }, () => {
    L.box(0.86, 0.96, 0.14, '#fbf7ee').box(0.68, 0.78, 0.1, '#8fd0ee', { at: [0, 0, 0.06], tint: 0.1 }).box(0.07, 0.78, 0.08, '#fbf7ee', { at: [0, 0, 0.1] }).box(0.68, 0.07, 0.06, '#fbf7ee', { at: [0, 0, 0.1] });
    for (const s of [-1, 1]) L.box(0.32, 0.94, 0.1, shutter, { at: [s * 0.61, 0, 0.03] });
    if (!box) return;
    L.box(0.98, 0.22, 0.3, WOOD, { at: [0, -0.62, 0.16] });
    ['#e5484d', '#f4c542', '#f2f0ea', '#e58fa5'].forEach((c, i) => L.ico(0.13, 0, '#5c9a41', { at: [-0.36 + i * 0.24, -0.47, 0.17], tint: 0.1 }).ico(0.085, 0, c, { at: [-0.36 + i * 0.24, -0.37, 0.2] }));
  });
}
function house(L: Lump, h: HouseDef, r: () => number, smoke: THREE.Vector3[]) {
  const span = h.side ? h.d : h.w, len = h.side ? h.w : h.d, rise = span * 0.52, y0 = 0.34, top = y0 + h.h, ry = faceSquare(h.x, h.z), gy = ground(h.x, h.z);
  const beam = new THREE.Color(WOOD).multiplyScalar(0.85), sh = new THREE.Color(h.roof).multiplyScalar(0.85).getStyle();
  L.at({ at: [h.x, gy, h.z], rot: [0, ry, 0] }, () => {
    L.box(h.w + 0.36, 1, h.d + 0.36, STONE, { at: [0, y0 - 0.5, 0], tint: 0.06 });
    L.box(h.w, h.h, h.d, h.wall, { at: [0, y0 + h.h / 2, 0], tint: 0.02 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) L.box(0.3, h.h, 0.3, beam, { at: [x * (h.w / 2 - 0.05), y0 + h.h / 2, z * (h.d / 2 - 0.05)] });
    if (h.tall) { L.box(h.w + 0.06, 0.2, h.d + 0.06, beam, { at: [0, y0 + h.h * 0.56, 0] }); }
    L.at({ at: [0, top, 0], rot: [0, h.side ? Math.PI / 2 : 0, 0] }, () => {
      L.prism(span, rise, len, h.wall, { tint: 0.02 });
      for (const z of [-1, 1]) { L.box(span * 0.98, 0.2, 0.2, beam, { at: [0, 0.02, z * (len / 2)] }); L.box(0.2, rise * 0.84, 0.18, beam, { at: [0, rise * 0.42, z * (len / 2)] }); }
      L.at({ at: [0, rise, 0] }, () => roof(L, span, len + 0.9, rise, h.roof, r));
    });
    // door
    const fz = h.d / 2, dx = h.tall ? 0 : -h.w * 0.2;
    L.box(1.34, 2, 0.22, beam, { at: [dx, y0 + 1, fz] }).box(1.04, 1.8, 0.24, sh, { at: [dx, y0 + 0.9, fz + 0.05] }).ico(0.06, 0, '#f4c542', { at: [dx + 0.36, y0 + 0.9, fz + 0.2] });
    L.box(1.5, 0.22, 0.7, STONE, { at: [dx, 0.08, fz + 0.5] });
    const wy = y0 + 1.5;
    if (h.tall) { for (const s of [-1, 1]) { windowAt(L, s * h.w * 0.32, wy - 0.25, fz, 0, sh, true); windowAt(L, s * h.w * 0.32, y0 + h.h * 0.8, fz, 0, sh, false); } windowAt(L, 0, y0 + h.h * 0.8, fz, 0, sh, false); }
    else windowAt(L, h.w * 0.24, wy, fz, 0, sh, true);
    for (const s of [-1, 1]) windowAt(L, s * h.w / 2, wy, 0, s * Math.PI / 2, sh, false);
    // chimney
    const cx = h.w * 0.24, cz = -h.d * 0.2, cy = top + rise * 0.55;
    L.box(0.62, 1.9, 0.62, '#a8887a', { at: [cx, cy + 0.35, cz], tint: 0.08 }).box(0.8, 0.2, 0.8, '#8d7063', { at: [cx, cy + 1.3, cz] });
    smoke.push(new THREE.Vector3(h.x + cx * Math.cos(ry) + cz * Math.sin(ry), gy + cy + 1.5, h.z - cx * Math.sin(ry) + cz * Math.cos(ry)));
    // a barrel and a crate by the wall
    L.cyl(0.3, 0.26, 0.72, 8, WOOD, { at: [h.w / 2 - 0.5, 0, fz + 0.55], tint: 0.1 }).cyl(0.315, 0.315, 0.08, 8, '#5b5f66', { at: [h.w / 2 - 0.5, 0.42, fz + 0.55] });
  });
}
function fountain(L: Lump) {
  L.cyl(3.44, 3.52, 0.55, 12, '#d9d2c4', { at: [0, 0, 0], tint: 0.05 }).cyl(0.34, 0.5, 2, 8, '#d9d2c4', { at: [0, 0.4, 0] });
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; L.box(1.84, 0.26, 0.56, '#e9e3d6', { at: [Math.sin(a) * 3.18, 0.68, Math.cos(a) * 3.18], rot: [0, a, 0], tint: 0.04 }); }
  L.cyl(1.5, 0.45, 0.42, 10, '#e9e3d6', { at: [0, 1.75, 0] }).cyl(0.2, 0.3, 0.7, 8, '#d9d2c4', { at: [0, 2.1, 0] }).cyl(0.72, 0.22, 0.28, 8, '#e9e3d6', { at: [0, 2.7, 0] }).ico(0.24, 0, '#e9e3d6', { at: [0, 3.12, 0] });
}
function plaza(L: Lump) {
  const r = rng(31), tones = ['#cdbb98', '#c2ae88', '#d8c8a8', '#b8a27c'];
  const rings = [3.72, 4.62, 5.52, 6.42, 7.32, 8.22, 9.0, PLAZA];
  for (let i = 1; i < rings.length; i++) {
    const a0 = rings[i - 1], a1 = rings[i] - 0.08, n = Math.round((a0 * Math.PI * 2) / 1.12), off = r() * 6;
    for (let k = 0; k < n; k++) {
      const s = new THREE.Shape(), t0 = off + (k / n) * Math.PI * 2 + 0.045 / a0, t1 = off + ((k + 1) / n) * Math.PI * 2 - 0.045 / a0;
      [[a0, t0], [a1, t0], [a1, t1], [a0, t1]].forEach(([q, t], j) => (j ? s.lineTo(Math.cos(t) * q, Math.sin(t) * q) : s.moveTo(Math.cos(t) * q, Math.sin(t) * q)));
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false }).toNonIndexed();
      L.add(g, i === rings.length - 1 ? '#a8936f' : tones[Math.floor(r() * 4)], { at: [0, ground(0, 0) + 0.1 + r() * 0.015, 0], rot: [Math.PI / 2, 0, 0], tint: 0.03 }); g.dispose();
    }
  }
}
function lamp(L: Lump, x: number, z: number) {
  L.at({ at: [x, ground(x, z), z] }, () => L.cyl(0.14, 0.2, 0.3, 6, '#2f3a36').cyl(0.06, 0.08, 2.5, 6, '#2f3a36', { at: [0, 0.3, 0] }).cyl(0.26, 0.15, 0.48, 6, '#ffe9a8', { at: [0, 2.8, 0], tint: 0.03 }).cyl(0, 0.36, 0.28, 6, '#2f3a36', { at: [0, 3.28, 0] }));
}
function bench(L: Lump, x: number, z: number, ry: number) {
  L.at({ at: [x, ground(x, z) + 0.1, z], rot: [0, ry, 0] }, () => {
    for (const s of [-1, 1]) L.box(0.14, 0.44, 0.5, '#3b403e', { at: [s * 0.72, 0.2, 0] });
    for (let i = 0; i < 3; i++) L.box(1.8, 0.08, 0.15, '#a9713f', { at: [0, 0.46, -0.17 + i * 0.18], tint: 0.08 });
    for (let i = 0; i < 2; i++) L.box(1.8, 0.16, 0.08, '#a9713f', { at: [0, 0.68 + i * 0.22, -0.29 - i * 0.05], tint: 0.08 });
  });
}

// ---------- plants ----------
export function tree(L: Lump, kind: number, s: number, r: () => number) {
  L.at({ s, rot: [0, r() * 6.3, 0] }, () => {
    if (kind === 1) { // pine
      L.cyl(0.14, 0.22, 0.9, 6, DARK, { at: [0, -0.2, 0] });
      const c = ['#3f8a4f', '#468f52', '#4f9a59'];
      for (let i = 0; i < 3; i++) L.cyl(0.02, 1.25 - i * 0.3, 1.5 - i * 0.15, 7, c[i], { at: [0, 0.6 + i * 0.85, 0], rot: [0, i * 0.5, (r() - 0.5) * 0.06], tint: 0.07 });
      return;
    }
    const top = ['#6fb04a', '', '#8cc152', '#f0a33c', '#f2a7bd', '#5b9e4a'][kind], dark = new THREE.Color(top).multiplyScalar(0.84), base = new THREE.Color(top), c = new THREE.Color();
    const leaf = (y: number) => c.copy(dark).lerp(base, clamp(y * 0.7 + 0.6, 0, 1));
    L.cyl(0.13, 0.24, 1.7, 6, WOOD, { at: [0, -0.2, 0], rot: [0, 0, (r() - 0.5) * 0.12] });
    if (kind === 2) { L.blob(1, 1, 0.1, leaf, { at: [0, 2.5, 0], s: [0.85, 1.5, 0.85] }); return; }
    L.blob(1.15, 1, 0.13, leaf, { at: [0, 2.35, 0], s: [1, 0.86, 1] }).blob(0.78, 1, 0.13, leaf, { at: [0.72, 1.95, 0.28] }).blob(0.72, 1, 0.13, leaf, { at: [-0.66, 2.05, -0.3] }).blob(0.66, 1, 0.13, leaf, { at: [-0.1, 2.95, -0.25] });
  });
}
const bush = (L: Lump, x: number, z: number, s: number, c = '#5f9f45') => { const y = ground(x, z); L.blob(0.62 * s, 1, 0.14, c, { at: [x, y + 0.22 * s, z], s: [1, 0.8, 1], tint: 0.08 }).blob(0.44 * s, 1, 0.14, c, { at: [x + 0.5 * s, y + 0.14 * s, z + 0.2 * s], tint: 0.08 }); };
const rock = (L: Lump, x: number, z: number, s: number) => L.blob(s, 0, 0.25, ROCK, { at: [x, ground(x, z) + s * 0.2, z], s: [1.1, 0.75, 1], rot: [0, x * 7, 0], tint: 0.08 });
function flowers(L: Lump, x: number, z: number, r: () => number) {
  const c = ['#e5484d', '#f4c542', '#f7f6f2', '#b583d6', '#f08fb0'][Math.floor(r() * 5)];
  for (let i = 0; i < 5; i++) {
    const a = r() * 6.3, d = r() * 0.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, y = ground(px, pz), h = 0.22 + r() * 0.16;
    L.cyl(0.02, 0.03, h + 0.1, 3, '#4f8f3c', { at: [px, y - 0.1, pz] }).ico(0.1, 0, c, { at: [px, y + h, pz], s: [1, 0.7, 1] });
  }
}
const grassTuft = (L: Lump, x: number, z: number, r: () => number) => { const y = ground(x, z); for (let i = 0; i < 3; i++) L.cyl(0, 0.07, 0.34 + r() * 0.2, 3, '#5c9a41', { at: [x + (r() - 0.5) * 0.22, y - 0.05, z + (r() - 0.5) * 0.22], rot: [(r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7], tint: 0.12 }); };

// ---------- animals ----------
function makeSheep(seed: number) {
  const g = new THREE.Group(), L = new Lump(seed), legs: THREE.Object3D[] = [];
  L.blob(0.46, 1, 0.09, '#f4efe4', { at: [0, 0.66, 0], s: [0.9, 0.86, 1.2] }).blob(0.22, 1, 0.1, '#f4efe4', { at: [0, 1.05, 0.5] });
  L.ico(0.22, 1, '#3d3a3a', { at: [0, 0.92, 0.64], s: [0.82, 0.95, 1.15] });
  for (const s of [-1, 1]) L.ico(0.1, 0, '#3d3a3a', { at: [s * 0.25, 1, 0.55], s: [1.3, 0.5, 0.7] }).ico(0.045, 0, '#ffffff', { at: [s * 0.13, 1, 0.82], tint: 0 }).ico(0.025, 0, '#16181d', { at: [s * 0.14, 1, 0.858], tint: 0 });
  g.add(L.mesh());
  for (const [x, z] of [[-.2, .3], [.2, .3], [-.2, -.3], [.2, -.3]]) { const m = new Lump(1).cyl(0.07, 0.06, 0.42, 5, '#3d3a3a', { at: [0, -0.4, 0] }).mesh(); m.position.set(x, 0.42, z); g.add(m); legs.push(m); }
  return { g, legs };
}
const makeDuck = () => new Lump(4).blob(0.26, 1, 0.05, '#fbf6e6', { s: [0.85, 0.7, 1.25] }).ico(0.15, 1, '#fbf6e6', { at: [0, 0.3, 0.2] }).cyl(0, 0.06, 0.16, 4, '#f0a33c', { at: [0, 0.28, 0.32], rot: [Math.PI / 2, 0, 0] })
  .cyl(0, 0.13, 0.26, 4, '#fbf6e6', { at: [0, 0.06, -0.26], rot: [-0.9, 0, 0] }).ico(0.025, 0, '#16181d', { at: [0.08, 0.34, 0.31], tint: 0 }).ico(0.025, 0, '#16181d', { at: [-0.08, 0.34, 0.31], tint: 0 }).mesh();
function makeBird() {
  const g = new THREE.Group(), wing = (s: number) => {
    const L = new Lump(3), c = new THREE.Color('#f7f6f2'), a = new THREE.Vector3(0, 0, 0.16), b = new THREE.Vector3(s * 0.75, 0.02, -0.1), d = new THREE.Vector3(0, 0, -0.16);
    L.tri(a, b, d, c); L.tri(a, d, b, c); return L.mesh(false, false);
  };
  const l = wing(-1), r = wing(1); g.add(new Lump(3).ico(0.12, 0, '#f7f6f2', { s: [0.7, 0.7, 2] }).mesh(false, false), l, r); return { g, l, r };
}

export function buildVillage(opts: { light: boolean }) {
  const scene = new THREE.Scene(), walls = new Walls(), r = rng(77), smokeAt: THREE.Vector3[] = [];
  scene.fog = new THREE.Fog(SKY.low, 75, 270);
  // sky: a faceted dome, pale at the horizon
  const dome = new THREE.Mesh(new Lump(6).add(new THREE.IcosahedronGeometry(1, 3), (y) => new THREE.Color(SKY.low).lerp(new THREE.Color(SKY.top), smooth(0.02, 0.62, y)), { tint: 0.008 }).geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.scale.setScalar(290); dome.renderOrder = -1; scene.add(dome);
  const sun = new THREE.DirectionalLight('#fff3dc', 2.35); sun.castShadow = true;
  sun.shadow.mapSize.setScalar(opts.light ? 1024 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 120 });
  scene.add(sun, sun.target, new THREE.HemisphereLight('#e9f3ff', '#c3c29a', 1.95));
  const sea = makeSea(); scene.add(makeGround(), sea.mesh);

  const L = new Lump(40);
  plaza(L);
  L.at({ at: [0, ground(0, 0) + 0.05, 0] }, () => fountain(L)); walls.add({ x: 0, z: 0, r: 3.5, h: 1.2 });
  for (const h of HOUSES) { house(L, h, r, smokeAt); walls.add({ x: h.x, z: h.z, w: h.w + 0.3, d: h.d + 0.3, ry: faceSquare(h.x, h.z), h: h.h + 2.4 }); }

  // windmill
  const my = ground(MILL.x, MILL.z), mry = Math.atan2(-MILL.x, -MILL.z), blades = new THREE.Group();
  L.at({ at: [MILL.x, my, MILL.z], rot: [0, mry, 0] }, () => {
    L.cyl(2.3, 2.5, 1.2, 8, STONE, { at: [0, -0.5, 0], tint: 0.07 }).cyl(1.45, 2.1, 5.4, 8, '#f4ead8', { at: [0, 0.7, 0], tint: 0.03 }).cyl(1.62, 1.62, 0.26, 8, DARK, { at: [0, 6, 0] }).cyl(0.1, 1.85, 1.9, 8, '#b8452f', { at: [0, 6.25, 0], tint: 0.08 });
    L.box(1.2, 2, 0.3, DARK, { at: [0, 1.5, 1.98], rot: [-0.1, 0, 0] }).box(0.92, 1.8, 0.3, '#b8452f', { at: [0, 1.42, 2.1], rot: [-0.1, 0, 0] });
    windowAt(L, 0, 4.3, 1.62, 0, '#b8452f', false);
    L.cyl(0.16, 0.16, 1.5, 6, DARK, { at: [0, 6.25, 1], rot: [Math.PI / 2, 0, 0] });
  });
  const bl = new Lump(41).ico(0.34, 0, DARK);
  for (let i = 0; i < 4; i++) bl.at({ rot: [0, 0, (i * Math.PI) / 2] }, () => {
    bl.box(0.16, 4.4, 0.14, DARK, { at: [0, 2.2, 0] });
    for (let k = 0; k < 4; k++) bl.box(0.95, 0.72, 0.06, '#f7f1e2', { at: [0.5, 1.15 + k * 0.84, 0.05], rot: [0, 0.16, 0], tint: 0.06 });
  });
  blades.add(bl.mesh()); blades.position.set(MILL.x + Math.sin(mry) * 2.5, my + 6.25, MILL.z + Math.cos(mry) * 2.5); blades.rotation.y = mry; scene.add(blades);
  walls.add({ x: MILL.x, z: MILL.z, r: 2.5, h: 8 });

  // pier and boat
  for (let z = PIER.z0; z < PIER.z1; z += 0.62) L.box(PIER.w + (r() - 0.5) * 0.24, 0.12, 0.54, '#b98a57', { at: [PIER.x + (r() - 0.5) * 0.06, PIER.y - 0.07, z + 0.3], tint: 0.12 });
  for (let z = PIER.z0 + 1; z <= PIER.z1; z += 4) for (const s of [-1, 1]) L.cyl(0.14, 0.17, 4, 6, DARK, { at: [PIER.x + s * (PIER.w / 2 + 0.05), -2.6, z - 0.3] });
  const boat = new THREE.Group(), bt = new Lump(42);
  for (const s of [-1, 1]) bt.box(0.1, 0.5, 2.5, '#c9483b', { at: [s * 0.6, 0.22, -0.1], rot: [0, 0, -s * 0.24] }).box(0.1, 0.5, 0.94, '#c9483b', { at: [s * 0.35, 0.24, 1.48], rot: [0, -s * 0.72, -s * 0.12] });
  bt.box(1.1, 0.1, 2.5, '#9c6b42', { at: [0, 0.02, -0.1] }).box(1.12, 0.48, 0.1, '#c9483b', { at: [0, 0.22, -1.34] }).prism(1.0, 0.7, 0.1, '#9c6b42', { at: [0, 0.02, 1.14], rot: [Math.PI / 2, 0, 0] });
  for (const z of [-0.7, 0.4]) bt.box(1.24, 0.08, 0.34, '#d5a871', { at: [0, 0.34, z] });
  bt.box(0.06, 0.06, 2, '#d5a871', { at: [0.3, 0.46, -0.1], rot: [0, 0.16, 0] }); boat.add(bt.mesh()); boat.position.set(PIER.x + 2.7, 0.04, 47); scene.add(boat);

  // signpost, well, campfire
  L.at({ at: [3.1, ground(3.1, 11.5), 11.5], rot: [0, -0.3, 0] }, () => L.cyl(0.09, 0.11, 2.1, 6, DARK).box(1.1, 0.3, 0.09, '#b98a57', { at: [0.32, 1.75, 0.08] }).box(1.0, 0.28, 0.09, '#a9713f', { at: [-0.3, 1.36, 0.08], rot: [0, 0.3, 0] })); walls.add({ x: 3.1, z: 11.5, r: 0.15, h: 2 });
  const wx = -8, wz = -16.5, wy = ground(wx, wz);
  L.at({ at: [wx, wy, wz], rot: [0, 0.5, 0] }, () => {
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; for (let k = 0; k < 3; k++) L.box(0.62, 0.3, 0.3, STONE, { at: [Math.sin(a + k * 0.3) * 0.95, 0.1 + k * 0.31, Math.cos(a + k * 0.3) * 0.95], rot: [0, a + k * 0.3, 0], tint: 0.1 }); }
    L.cyl(0.84, 0.84, 0.1, 10, '#3fa9cf', { at: [0, 0.45, 0] });
    for (const s of [-1, 1]) L.box(0.16, 2.2, 0.16, DARK, { at: [s * 1.05, 1.1, 0] });
    L.cyl(0.07, 0.07, 2.1, 6, WOOD, { at: [1.05, 1.7, 0], rot: [0, 0, Math.PI / 2] }).at({ at: [0, 2.85, 0] }, () => roof(L, 1.9, 2.7, 0.75, '#8a4a7a', r));
  }); walls.add({ x: wx, z: wz, r: 1.25, h: 1.6 });
  const fx = 9, fz = 26, fy = ground(fx, fz), flames: THREE.Mesh[] = [];
  L.at({ at: [fx, fy, fz] }, () => {
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; L.blob(0.24, 0, 0.2, ROCK, { at: [Math.sin(a) * 0.78, 0.08, Math.cos(a) * 0.78], tint: 0.1 }); }
    for (let i = 0; i < 4; i++) L.cyl(0.08, 0.1, 0.95, 5, DARK, { at: [Math.sin(i * 1.57) * 0.4, 0.05, Math.cos(i * 1.57) * 0.4], rot: [-Math.cos(i * 1.57) * 0.6, 0, Math.sin(i * 1.57) * 0.6] });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; L.cyl(0.27, 0.27, 1.7, 7, WOOD, { at: [Math.sin(a) * 2.3 - Math.cos(a) * 0.85, 0.24, Math.cos(a) * 2.3 + Math.sin(a) * 0.85], rot: [0, a, -Math.PI / 2], tint: 0.1 }); }
  }); walls.add({ x: fx, z: fz, r: 0.95, h: 0.5 });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; walls.add({ x: fx + Math.sin(a) * 2.3, z: fz + Math.cos(a) * 2.3, w: 1.8, d: 0.5, ry: a, h: 0.5 }); }
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  ['#f0642f', '#f7a536', '#ffe08a'].forEach((c, i) => { const m = new THREE.Mesh(new Lump(1).cyl(0, 0.34 - i * 0.09, 1 - i * 0.22, 5, c, { tint: 0.1 }).geometry(), glow); m.position.set(fx + (i - 1) * 0.07, fy + 0.12 + i * 0.02, fz + i * 0.1); flames.push(m); scene.add(m); });

  // plaza furniture
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39, x = Math.sin(a) * (PLAZA + 0.9), z = Math.cos(a) * (PLAZA + 0.9);
    if (i % 2) { lamp(L, x, z); walls.add({ x, z, r: 0.2, h: 3 }); } else { const k = PLAZA - 1.15, bx = Math.sin(a) * k, bz = Math.cos(a) * k; bench(L, bx, bz, a + Math.PI); walls.add({ x: bx, z: bz, w: 1.8, d: 0.7, ry: a + Math.PI, h: 1 }); }
    for (const s of [-1, 1]) { const b = a + s * 0.17, px = Math.sin(b) * (PLAZA + 0.9), pz = Math.cos(b) * (PLAZA + 0.9); bush(L, px, pz, 0.8 + r() * 0.3, r() < 0.5 ? '#5f9f45' : '#4f9246'); walls.add({ x: px, z: pz, r: 0.5, h: 0.6 }); }
  }
  for (const [x, z] of [[2.8, 19], [0.6, 28], [-12.5, -3], [13.5, 3.2], [-19.5, -12], [22, 8.8]]) { lamp(L, x, z); walls.add({ x, z, r: 0.2, h: 3 }); }

  // pond
  const pond = new Lump(43); pond.add(new THREE.CircleGeometry(POND.r + 0.4, 18).toNonIndexed(), '#57bcd8', { at: [POND.x, POND.y, POND.z], rot: [-Math.PI / 2, 0, 0], tint: 0.07 }); scene.add(pond.mesh(false, true));
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, d = POND.r + 0.2 + r() * 0.4, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d; if (i % 9 === 4) continue; L.blob(0.3 + r() * 0.28, 0, 0.2, ROCK, { at: [x, 1.02, z], s: [1.1, 0.75, 1.1], rot: [0, a, 0], tint: 0.1 }); }
  for (let i = 0; i < 9; i++) { const a = 2.4 + r() * 1.6, d = POND.r - 0.7 - r() * 0.7, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d; L.cyl(0.03, 0.04, 1.5 + r() * 0.5, 4, '#5c9a41', { at: [x, 0.3, z], rot: [(r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2] }).cyl(0.07, 0.07, 0.3, 5, DARK, { at: [x, 1.55, z] }); }
  for (let i = 0; i < 7; i++) { const a = r() * 6.3, d = 1.4 + r() * 2.6, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d; L.cyl(0.42, 0.42, 0.06, 7, '#5fae55', { at: [x, POND.y + 0.02, z], tint: 0.1 }); if (i % 2) L.ico(0.16, 0, '#f2a7bd', { at: [x, POND.y + 0.16, z] }); }

  // trees, bushes, rocks, flowers: seeded, kept off paths and buildings
  const taken: [number, number, number][] = [];
  const free = (x: number, z: number, pad: number) => shore(x, z) < 0.88 && pathDist(x, z) > 1.5 + pad && Math.hypot(x, z) > PLAZA + 2 + pad && Math.hypot(x - POND.x, z - POND.z) > POND.r + 1 + pad && Math.hypot(x - fx, z - fz) > 3.6 + pad
    && Math.hypot(x - wx, z - wz) > 2 + pad && HOUSES.every((h) => Math.hypot(x - h.x, z - h.z) > h.r - 0.4 + pad) && Math.hypot(x - MILL.x, z - MILL.z) > 4.5 + pad && taken.every((t) => Math.hypot(x - t[0], z - t[1]) > t[2] + pad);
  const spot = (pad: number): [number, number] | null => { for (let i = 0; i < 40; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 46, x = Math.cos(a) * d, z = Math.sin(a) * d; if (free(x, z, pad)) return [x, z]; } return null; };
  for (let i = 0; i < 118; i++) {
    const p = spot(1.3); if (!p) continue; const [x, z] = p, s = 0.95 + r() * 0.55, far = Math.hypot(x, z);
    const kind = z < -18 || (far > 34 && r() < 0.5) ? (r() < 0.75 ? 1 : 0) : [0, 0, 5, 2, 3, 4, 0, 2][Math.floor(r() * 8)];
    L.at({ at: [x, ground(x, z), z] }, () => tree(L, kind, s, r)); taken.push([x, z, 1.1]); walls.add({ x, z, r: 0.28 * s, h: 4.2 * s, leaf: 1.25 * s });
  }
  for (let i = 0; i < 46; i++) { const p = spot(0.3); if (p) { const s = 0.7 + r() * 0.5; bush(L, ...p, s, ['#5f9f45', '#4f9246', '#79b04c'][i % 3]); taken.push([...p, 0.9]); walls.add({ x: p[0], z: p[1], r: 0.5 * s, h: 0.6 }); } }
  for (let i = 0; i < 26; i++) { const p = spot(0.2); if (p) { const s = 0.3 + r() * 0.5; rock(L, ...p, s); taken.push([...p, 0.8]); walls.add({ x: p[0], z: p[1], r: s * 0.85, h: 0.6 }); } }
  for (let i = 0; i < 60; i++) { const p = spot(-0.6); if (p) flowers(L, ...p, r); }
  for (let i = 0; i < 240; i++) { const p = spot(-0.6); if (p) grassTuft(L, ...p, r); }
  for (let i = 0; i < 20; i++) { const a = r() * 6.3, d = 44 + r() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x - PIER.x) < 5 && z > 0) continue; L.blob(0.5 + r() * 1, 0, 0.25, '#8f8a84', { at: [x, ground(x, z) * 0.4, z], s: [1.2, 0.9, 1.1], tint: 0.1 }); }
  // fences along the two front gardens
  for (const h of HOUSES.slice(5)) L.at({ at: [h.x, ground(h.x, h.z), h.z], rot: [0, faceSquare(h.x, h.z), 0] }, () => {
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) L.box(0.16, 0.95, 0.1, '#fbf7ee', { at: [s * (1.5 + k * 0.62), 0.36, h.d / 2 + 2.3] });
    for (const s of [-1, 1]) for (const y of [0.3, 0.62]) L.box(2.2, 0.1, 0.05, '#fbf7ee', { at: [s * 2.42, y, h.d / 2 + 2.3] });
  });
  for (const h of HOUSES.slice(5)) { const ry = faceSquare(h.x, h.z), o = h.d / 2 + 2.3; for (const s of [-1, 1]) walls.add({ x: h.x + s * 2.42 * Math.cos(ry) + o * Math.sin(ry), z: h.z - s * 2.42 * Math.sin(ry) + o * Math.cos(ry), w: 2.2, d: 0.14, ry, h: 1 }); }
  scene.add(L.mesh());

  // far islands with snowy peaks
  const F = new Lump(44);
  for (const [a, d, s] of [[-2.1, 165, 1.25], [-1.35, 190, 1.7], [-0.75, 170, 1.1], [0.5, 180, 1.2], [1.9, 190, 1.3], [2.9, 175, 1.5]] as const) F.at({ at: [Math.cos(a) * d, -3, Math.sin(a) * d], s: [s, s, s], rot: [0, a * 5, 0] }, () => {
    F.blob(34, 1, 0.16, '#8cbf73', { at: [0, -2, 0], s: [1.25, 0.2, 1] });
    for (const [x, z, h, w] of [[0, 0, 36, 17], [-15, 5, 24, 13], [15, -3, 27, 14]]) { F.cyl(0.35 * w, w, h * 0.65, 7, '#9fa9b4', { at: [x, 0, z], rot: [0, x, 0], tint: 0.07 }).cyl(0, 0.35 * w, h * 0.35, 7, '#f4f8fb', { at: [x, h * 0.65, z], rot: [0, x, 0], tint: 0.03 }); }
  });
  scene.add(F.mesh(false, false));
  // clouds
  const clouds: THREE.Mesh[] = [], cm = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#8fa3b5', emissiveIntensity: 0.55, fog: false });
  for (let i = 0; i < 11; i++) {
    const c = new Lump(50 + i); for (let k = 0; k < 5; k++) c.blob(5 - Math.abs(k - 2) * 1.1 + r(), 1, 0.12, '#ffffff', { at: [(k - 2) * 4.6, r() * 1.4 - Math.abs(k - 2) * 0.5, (r() - 0.5) * 4], s: [1.1, 0.62, 1], tint: 0.01 });
    const m = new THREE.Mesh(c.geometry(), cm), a = (i / 11) * 6.28; m.position.set(Math.cos(a) * (95 + r() * 75), 36 + r() * 26, Math.sin(a) * (95 + r() * 75)); m.rotation.y = -a + 1.57; m.scale.setScalar(0.8 + r() * 0.7); clouds.push(m); scene.add(m);
  }

  // things that move
  const N = smokeAt.length * 5, smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 0), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#aab4bd', emissiveIntensity: 0.5, flatShading: true, transparent: true, opacity: 0.9 }), N);
  const drops = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshLambertMaterial({ color: '#c9f0fb', emissive: '#5bb5d6', emissiveIntensity: 0.35, flatShading: true }), 110);
  smoke.frustumCulled = drops.frustumCulled = false; scene.add(smoke, drops);
  const basin = new Lump(45); const y0 = ground(0, 0) + 0.05;
  basin.add(new THREE.CircleGeometry(3, 12).toNonIndexed(), '#6fd0e4', { at: [0, y0 + 0.66, 0], rot: [-Math.PI / 2, 0, 0], tint: 0.07 }).add(new THREE.CircleGeometry(1.36, 10).toNonIndexed(), '#8cdcec', { at: [0, y0 + 2.2, 0], rot: [-Math.PI / 2, 0, 0], tint: 0.06 }); scene.add(basin.mesh(false, true));
  const ducks = [0, 1, 2].map((i) => { const m = makeDuck(); m.scale.setScalar(i ? 0.75 : 1); scene.add(m); return m; });
  const birds = [0, 1, 2, 3, 4].map(() => { const b = makeBird(); scene.add(b.g); return b; });
  const flock = ([[-25, 12], [-28, 15], [-24, 17], [26, -14], [29, -11]] as [number, number][]).map(([x, z], i) => ({ ...makeSheep(60 + i), x, z, hx: x, hz: z, ry: i * 1.3, tx: x, tz: z, wait: 1 + i, step: 0 }));
  flock.forEach((s) => { s.g.scale.setScalar(0.92); scene.add(s.g); });

  const o = new THREE.Object3D();
  const update = (t: number, dt: number, me: { x: number; z: number }) => {
    sea.time.value = t % 4000; blades.rotation.z = -t * 0.55;
    clouds.forEach((c, i) => { const a = Math.atan2(c.position.z, c.position.x) + dt * 0.004 * (1 + (i % 3) * 0.4), d = Math.hypot(c.position.x, c.position.z); c.position.x = Math.cos(a) * d; c.position.z = Math.sin(a) * d; c.rotation.y = -a + 1.57; });
    boat.position.y = 0.05 + Math.sin(t * 1.1) * 0.05; boat.rotation.set(Math.sin(t * 0.8) * 0.03, 0.06, Math.sin(t * 1.3) * 0.05);
    flames.forEach((m, i) => { m.scale.set(1, 1 + Math.sin(t * (9 + i * 2.3) + i) * 0.18, 1); m.rotation.y = t * (1.5 + i); });
    smokeAt.forEach((p, h) => { for (let k = 0; k < 5; k++) { const a = (t * 0.16 + k / 5 + h * 0.13) % 1; o.position.set(p.x + Math.sin(a * 3 + h) * 0.3 + a * 1.3, p.y + a * 3.4, p.z); o.rotation.set(a * 2, h + k, 0); o.scale.setScalar(Math.sin(Math.min(1, a * 1.4) * Math.PI * 0.9) * (0.7 + a) + 0.001); o.updateMatrix(); smoke.setMatrixAt(h * 5 + k, o.matrix); } });
    smoke.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 110; i++) { // water arcs: top bowl -> middle bowl -> basin
      const up = i < 36, n = up ? 36 : 74, a = ((i * 7) % n) / n * Math.PI * 2, f = (t * (up ? 1.5 : 1.15) + i * 0.618) % 1, r0 = up ? 0.1 : 1.4, r1 = up ? 1.05 : 2.35;
      o.position.set(Math.sin(a) * (r0 + (r1 - r0) * f), y0 + (up ? 3.3 + f * 1.5 - f * f * 2.6 : 2.2 + f * 0.25 - f * f * 1.75), Math.cos(a) * (r0 + (r1 - r0) * f)); o.rotation.set(f * 3, a, 0); o.scale.set(1, 1.5, 1); o.updateMatrix(); drops.setMatrixAt(i, o.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
    ducks.forEach((d, i) => { const q = t * 0.22 - i * 0.28, k = 2.5 + Math.sin(q * 1.7) * 0.7; d.position.set(POND.x + Math.cos(q) * k, POND.y + 0.1 + Math.sin(t * 2 + i) * 0.02, POND.z + Math.sin(q) * k); d.rotation.y = -q; });
    birds.forEach((b, i) => { const q = t * 0.13 + i * 0.16 + (i % 2) * 0.05, k = 30 + i * 1.6; b.g.position.set(Math.cos(q) * k, 17 + Math.sin(t * 0.4 + i) * 1.2 + (i % 3), Math.sin(q) * k); b.g.rotation.y = -q; const w = Math.sin(t * 8 + i * 1.4) * 0.55; b.l.rotation.z = -w; b.r.rotation.z = w; });
    for (const s of flock) {
      const near = Math.hypot(me.x - s.x, me.z - s.z);
      if (near < 2 && s.wait > 0) { s.tx = s.x + ((s.x - me.x) / (near || 1)) * 3; s.tz = s.z + ((s.z - me.z) / (near || 1)) * 3; s.wait = 0; } // a little shy
      if ((s.wait -= dt) > 0) { s.legs.forEach((l) => (l.rotation.x *= 0.85)); continue; }
      const dx = s.tx - s.x, dz = s.tz - s.z, d = Math.hypot(dx, dz);
      const v = near < 2.6 ? 1.7 : 0.7, nx = s.x + (dx / (d || 1)) * v * dt, nz = s.z + (dz / (d || 1)) * v * dt, [px, pz] = walls.push(nx, nz);
      if (d < 0.15 || !canStand(px, pz) || Math.hypot(px - nx, pz - nz) > 0.001) { s.wait = 2 + r() * 5; const a = r() * 6.3, k = r() * 3.5; s.tx = s.hx + Math.cos(a) * k; s.tz = s.hz + Math.sin(a) * k; continue; }
      s.x = px; s.z = pz; s.step += dt * v * 7; const want = Math.atan2(dx, dz); s.ry += Math.atan2(Math.sin(want - s.ry), Math.cos(want - s.ry)) * Math.min(1, dt * 4);
      s.legs.forEach((l, i) => (l.rotation.x = Math.sin(s.step + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5));
    }
    for (const s of flock) { s.g.position.set(s.x, ground(s.x, s.z), s.z); s.g.rotation.y = s.ry; }
    // the sun's shadow box follows whoever we watch, in whole texels so edges don't crawl
    const q = 60 / sun.shadow.mapSize.x, fx2 = Math.round(me.x / q) * q, fz2 = Math.round(me.z / q) * q;
    sun.target.position.set(fx2, 0, fz2); sun.position.set(fx2 + 24, 46, fz2 + 30);
  };
  return { scene, walls, sun, update, FLAT, PATHS };
}
