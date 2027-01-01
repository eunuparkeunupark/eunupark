// The mine: a mountain on the north headland with a cavern you walk into, veins to hit, and the pickaxes.
import * as THREE from 'three';
import { Lump, clamp, rng } from './kit';
import { MINE, ground, type Solid, type Walls } from './land';
import { DARK, ROCK, WOOD } from './parts';
import { sign } from './signs';

export type OreId = 'stone' | 'coal' | 'copper' | 'ore' | 'gold';
/** hits = swings with the smallest pickaxe, n = pieces it gives, back = seconds until it has grown back */
export const ORES: Record<OreId, { name: string; color: string; hits: number; n: number; back: number }> = {
  stone: { name: '돌', color: '#b7b0a6', hits: 3, n: 2, back: 25 }, coal: { name: '석탄', color: '#2b2b31', hits: 4, n: 2, back: 35 }, copper: { name: '구리', color: '#e08a4f', hits: 5, n: 2, back: 45 }, ore: { name: '철', color: '#dfe6ee', hits: 6, n: 2, back: 60 }, gold: { name: '금', color: '#ffcf3a', hits: 8, n: 1, back: 90 },
};
export interface Vein { kind: OreId; x: number; z: number; r: number; /** swings still needed, in hits of the smallest pickaxe */ left: number; /** clock time it comes back, 0 = here */ back: number }

// ---------- pickaxes, smallest first (shared meshes) ----------
const HEADS = [['#8f8a82', '#a9713f', 0.7], ['#c3ccd6', '#8a5f3b', 0.9], ['#f4c542', '#6b472b', 1]] as const;
const made = new Map<number, THREE.BufferGeometry>();
export function pickaxe(n: number) {
  const [c, wood, k] = HEADS[clamp(n, 1, HEADS.length) - 1], L = new Lump(30 + n);
  if (!made.has(n)) {
    L.at({ s: k }, () => {
      L.cyl(0.026, 0.032, 0.74, 5, wood, { at: [0, -0.16, 0], tint: 0.08 }).box(0.1, 0.11, 0.1, c, { at: [0, 0.53, 0], tint: 0.06 });
      for (const s of [-1, 1]) { L.box(0.2, 0.085, 0.07, c, { at: [0, 0.525, s * 0.13], rot: [s * 0.22, Math.PI / 2, 0], tint: 0.08 }); L.cyl(0, 0.05, 0.24, 4, c, { at: [0, 0.505, s * 0.2], rot: [s * (Math.PI / 2 + 0.42), 0, 0], tint: 0.1 }); }
    });
    const g = L.geometry(); g.userData.shared = true; made.set(n, g);
  }
  const m = new Lump().mesh(); m.geometry = made.get(n)!; return m;
}

// ---------- where things are ----------
const at = (a: number, d: number): [number, number] => [MINE.x + Math.sin(a) * d, MINE.z + Math.cos(a) * d];
/** lanterns: angle from the way in, distance, height */
const LAMPS: [number, number, number][] = [[0.5, 12, 2.5], [-0.5, 12, 2.5], [1.55, 12, 2.7], [-1.55, 12, 2.7], [2.6, 12, 2.7], [-2.6, 12, 2.7]];
export const VEINS: [OreId, number, number, number][] = [
  ['stone', 0.62, 9.6, 0.85], ['coal', 0.98, 10.9, 0.9], ['copper', 1.3, 10.6, 0.9], ['ore', 1.78, 10.8, 1], ['coal', 2.08, 10.8, 0.85], ['gold', 2.42, 10.9, 0.95], ['ore', 2.84, 10.7, 1], ['gold', 3.18, 10.8, 1.05],
  ['copper', -2.78, 10.8, 0.95], ['gold', -2.4, 10.9, 0.95], ['ore', -2.06, 10.8, 1], ['stone', -1.78, 10.7, 0.9], ['copper', -1.3, 10.8, 0.9], ['coal', -0.98, 10.8, 0.9], ['ore', -0.64, 9.7, 0.9],
  ['stone', 1.15, 6.2, 0.95], ['coal', 2.3, 6.4, 0.95], ['copper', -2.35, 6.3, 1], ['stone', -1.15, 6.1, 0.9], ['ore', 2.95, 5.4, 0.9],
  ['stone', 0.36, 21.6, 0.85], ['coal', -0.36, 21.4, 0.8], ['stone', -0.5, 22.4, 0.75], // by the way in
];
const lights = () => LAMPS.map(([a, d, y]) => { const [x, z] = at(a, d); return { x, y: ground(MINE.x, MINE.z) + y, z }; });
let lit: ReturnType<typeof lights> | null = null;
const WARM = new THREE.Color('#ffc98a'), mixed = new THREE.Color();
/** light painted onto the rock: dark, and warm round every lantern; daylight comes in through the mouth */
export function caveTone(x: number, y: number, z: number, c: THREE.Color) {
  lit ??= lights(); let g = 0; for (const l of lit) g += 1.7 / (1 + ((x - l.x) ** 2 + (y - l.y) ** 2 + (z - l.z) ** 2) / 9);
  const day = clamp((z - MINE.z - 9) / 9, 0, 1) * 0.5; g = Math.min(1.5, g); return c.lerp(mixed.copy(c).multiply(WARM), Math.min(1, g * 0.8)).multiplyScalar(0.72 + g * 0.72 + day);
}

// ---------- the mountain ----------
function shells(L: Lump) {
  const r = rng(63), c = new THREE.Color(), mid = new THREE.Vector3(), n0 = new THREE.Vector3(), e = new THREE.Vector3(), { x: X, z: Z } = MINE, G = ground(X, Z), V = (x: number, y: number, z: number) => new THREE.Vector3(X + x, G + y, Z + z);
  /** rings of corners round the mountain; the last cell of each ring is the way in, exactly as wide as the tunnel */
  const ring = (R: number, N: number, y: number, rough: number, tall: number) => { const d = Math.asin(MINE.w / R); return Array.from({ length: N }, (_, i) => { const a = d + ((Math.PI * 2 - 2 * d) * i) / (N - 1), by = i === 0 || i === N - 1, k = R * (by ? 1 : 1 + (r() - 0.5) * rough); return V(Math.sin(a) * k, y + (by ? 0 : (r() - 0.5) * tall), Math.cos(a) * k); }); };
  const put = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, paint: () => void) => { mid.copy(a).add(b).add(d).divideScalar(3); n0.subVectors(b, a).cross(e.subVectors(d, a)).normalize(); paint(); c.multiplyScalar(0.94 + r() * 0.12); L.tri(a, b, d, c); };
  const sheet = (rings: THREE.Vector3[][], open: number, out: boolean, paint: () => void, peak: THREE.Vector3) => {
    const N = rings[0].length, tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3) => (out ? put(a, b, d, paint) : put(a, d, b, paint));
    for (let j = 1; j < rings.length; j++) for (let i = 0; i < N; i++) { if (i === N - 1 && j <= open) continue; const k = (i + 1) % N, a = rings[j - 1][i], b = rings[j - 1][k], d = rings[j][i], f = rings[j][k]; if ((i + j) % 2) { tri(a, b, d); tri(b, f, d); } else { tri(a, b, f); tri(a, f, d); } }
    const t = rings[rings.length - 1]; for (let i = 0; i < N; i++) tri(t[i], t[(i + 1) % N], peak);
  };
  const H = MINE.h, R = MINE.r, rock = ['#9c948b', '#8f877e', '#a79e93', '#857d76'];
  const outer = [ring(R * 1.03, 30, -0.8, 0, 0), ring(R, 30, H, 0.03, 0), ring(R * 0.9, 30, 6.8, 0.07, 1.2), ring(R * 0.7, 30, 10.8, 0.14, 2), ring(R * 0.47, 30, 14.6, 0.2, 2.2), ring(R * 0.24, 30, 18.4, 0.24, 1.6)];
  // straight sides at the mouth, whatever the radius above it
  for (const j of [0, 1]) for (const i of [0, 29]) { const p = outer[j][i]; p.x = X + (i ? -1 : 1) * MINE.w; p.z = Z + Math.sqrt(R * R - MINE.w ** 2); }
  sheet(outer, 1, true, () => { const y = mid.y - G; if (y > 15.4 || (y > 13 && n0.y > 0.66)) c.set('#f3f6f8'); else if (n0.y > 0.66 && y < 11) c.set('#79ad4e'); else c.set(rock[Math.floor(r() * 4)]); }, V(0.6, MINE.top, -0.4));
  const C = MINE.cave, inner = [ring(C, 26, -0.3, 0, 0), ring(C * 1.01, 26, H, 0.05, 0.3), ring(C * 0.95, 26, 5.1, 0.06, 0.5), ring(C * 0.72, 26, 6.3, 0.1, 0.7), ring(C * 0.4, 26, 7, 0.16, 0.7)], stone = ['#83758f', '#776a84', '#8f8096'];
  for (const j of [0, 1]) for (const i of [0, 25]) { const p = inner[j][i]; p.x = X + (i ? -1 : 1) * MINE.w; p.z = Z + Math.sqrt(C * C - MINE.w ** 2); }
  const cave = () => { caveTone(mid.x, mid.y, mid.z, c.set(stone[Math.floor(r() * 3)])); };
  sheet(inner, 1, false, cave, V(0, MINE.roof, 0));
  // the tunnel between the two skins
  const z0 = inner[0][0].z, z1 = outer[0][0].z, n = 4, sec = Array.from({ length: n + 1 }, (_, i) => { const z = z0 + ((z1 - z0) * i) / n - Z, q = i % n ? 0.16 : 0; return [V(-MINE.w, -0.3, z), V(-MINE.w - r() * q, H * 0.55, z), V(-MINE.w, H, z), V(0, H + r() * q * 2, z), V(MINE.w, H, z), V(MINE.w + r() * q, H * 0.55, z), V(MINE.w, -0.3, z)]; });
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) { put(sec[i][k], sec[i][k + 1], sec[i + 1][k], cave); put(sec[i][k + 1], sec[i + 1][k + 1], sec[i + 1][k], cave); }
  return G;
}
function veinMesh(kind: OreId, seed: number) {
  const L = new Lump(seed), r = rng(seed), o = ORES[kind]; L.blob(1, 1, 0.16, kind === 'stone' ? '#a59d93' : '#7d7480', { at: [0, 0.42, 0], s: [1, 0.9, 0.95], tint: 0.1 }).blob(0.5, 0, 0.2, kind === 'stone' ? '#b7b0a6' : '#8a808c', { at: [0.68, 0.14, 0.36], tint: 0.1 });
  if (kind !== 'stone') for (let i = 0; i < 11; i++) { const a = i * 2.4, y = 0.05 + (i / 11) * 1.18, d = Math.sqrt(Math.max(0.05, 1 - (y - 0.42) ** 2 / 0.95)) * 0.93, s = 0.15 + r() * 0.14; L.ico(s, 0, o.color, { at: [Math.cos(a) * d, y, Math.sin(a) * d], rot: [r() * 6, r() * 6, 0], s: [1, 1.35, 1], tint: 0.14 }); }
  return L.mesh();
}

export function buildMine(L: Lump, walls: Walls) {
  const group = new THREE.Group(), G = shells(L), { x: X, z: Z } = MINE, front = Z + Math.sqrt(MINE.r ** 2 - MINE.w ** 2);
  // the timber mouth with its board, props down the tunnel
  for (const [z, k] of [[front + 0.12, 1], [front - 3.2, 0.72], [Z + MINE.cave + 0.1, 0.72]] as const) { const tone = (c: string) => { const q = new THREE.Color(c); return k === 1 ? q : caveTone(X, G + 2, z, q); }; for (const s of [-1, 1]) L.box(0.44 * k, MINE.h + 0.3, 0.44 * k, tone(WOOD), { at: [X + s * (MINE.w - 0.02), G + MINE.h / 2, z], rot: [0, 0, s * 0.03], tint: 0.06 }); L.box(MINE.w * 2 + (k === 1 ? 1.5 : 0.3), 0.46 * k, 0.5 * k, tone(DARK), { at: [X, G + MINE.h - (k === 1 ? -0.1 : 0.16), z] }); }
  L.box(3, 1.06, 0.18, DARK, { at: [X, G + MINE.h + 0.98, front + 0.3] }); const s = sign('mine', 2.84); s.position.set(X, G + MINE.h + 0.98, front + 0.4); group.add(s);
  for (const k of [-1, 1]) L.box(0.12, 0.5, 0.12, DARK, { at: [X + k * 1.2, G + MINE.h + 0.4, front + 0.25] }).box(0.5, 0.12, 0.12, DARK, { at: [X + k * (MINE.w + 0.85), G + 2.9, front + 0.3] }).cyl(0.16, 0.12, 0.34, 6, '#ffe39a', { at: [X + k * (MINE.w + 0.85), G + 2.4, front + 0.3], tint: 0.02 });
  // rails from the square's path to the middle of the cavern, and a loaded cart
  const r0 = Z - 1, r1 = front + 7, rail = (z: number, c: string) => (z < front ? caveTone(X, G, z, new THREE.Color(c)) : new THREE.Color(c));
  for (let z = r0; z < r1; z += 0.9) L.box(1.5, 0.1, 0.24, rail(z, DARK), { at: [X, ground(X, z) + 0.03, z], tint: 0.08 }); for (const k of [-0.5, 0.5]) for (let z = r0; z < r1; z += 1.8) L.box(0.1, 0.12, 1.84, rail(z, '#7c838b'), { at: [X + k, ground(X, z + 0.9) + 0.12, z + 0.9] });
  L.at({ at: [X, G + 0.18, r0 + 0.9] }, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) L.cyl(0.24, 0.24, 0.12, 8, '#2c2f34', { at: [a * 0.5 - 0.06, 0.24, b * 0.5], rot: [0, 0, -Math.PI / 2] }); L.box(1.14, 0.12, 1.7, '#3a3d42', { at: [0, 0.42, 0] }).cyl(0.95, 0.72, 0.72, 4, '#5f666e', { at: [0, 0.48, 0], rot: [0, Math.PI / 4, 0], s: [0.85, 1, 1.15] }); ['#ffcf3a', '#dfe6ee', '#e08a4f', '#8a808c', '#ffcf3a', '#dfe6ee', '#8a808c'].forEach((c, i) => L.ico(0.26, 0, c, { at: [Math.cos(i * 2.2) * 0.34, 1.16 + (i % 3) * 0.1, Math.sin(i * 2.2) * 0.5], rot: [i, i, 0], tint: 0.1 })); }); walls.add({ x: X, z: r0 + 0.9, w: 1.4, d: 1.9, ry: 0, h: 1.3 });
  // lanterns; rubble, and crates by the mouth
  const glow = new Lump(71); for (const [a, d, y] of LAMPS) { const [x, z] = at(a, d), ry = a + Math.PI; L.at({ at: [x, G + y, z], rot: [0, ry, 0] }, () => L.box(0.1, 0.1, 0.7, DARK, { at: [0, 0.3, 0.1] }).cyl(0.02, 0.2, 0.16, 6, '#33363c', { at: [0, 0.12, 0.36] })); glow.at({ at: [x, G + y, z], rot: [0, ry, 0] }, () => glow.cyl(0.14, 0.11, 0.3, 6, '#ffdf8e', { at: [0, -0.18, 0.36], tint: 0.05 })); }
  const g = new THREE.Mesh(glow.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })); group.add(g);
  const q = rng(91), c = new THREE.Color(); for (let i = 0; i < 26; i++) { const a = 0.45 + q() * 5.38, [x, z] = at(a, 11.6 + q() * 0.6), s1 = 0.3 + q() * 0.45; caveTone(x, G + 0.3, z, c.set('#7a6d7c')); L.blob(s1, 0, 0.25, c.clone(), { at: [x, G + s1 * 0.2, z], tint: 0.1 }); }
  for (let i = 0; i < 18; i++) { const a = 0.34 + q() * 5.6, [x, z] = at(a, MINE.r + 0.3 + q() * 1.2), s1 = 0.6 + q() * 0.9; L.blob(s1, 0, 0.25, ROCK, { at: [x, ground(x, z) + s1 * 0.15, z], s: [1.1, 0.8, 1], tint: 0.1 }); walls.add({ x, z, r: s1 * 0.9, h: 0.8 }); }

  // ---------- veins ----------
  const veins = VEINS.map(([kind, a, d, r], i) => {
    const [x, z] = at(a, d), m = veinMesh(kind, 200 + i), y = ground(x, z), solid: Solid = { x, z, r: r * 0.92, h: 1 }; m.position.set(x, y - 0.05, z); m.scale.setScalar(r); m.rotation.y = i * 1.3; group.add(m); walls.add(solid);
    return { kind, x, z, r, left: ORES[kind].hits, back: 0, m, y, solid, shake: 0, grow: 1 };
  });
  const chips = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.11, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 48), bits = Array.from({ length: 48 }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 9 })), o = new THREE.Object3D(); let next = 0; chips.frustumCulled = false; group.add(chips);
  const burst = (v: (typeof veins)[number], n: number, from: { x: number; z: number }) => { const d = Math.hypot(from.x - v.x, from.z - v.z) || 1, ux = (from.x - v.x) / d, uz = (from.z - v.z) / d; for (let i = 0; i < n; i++) { const b = bits[next], k = next; next = (next + 1) % 48; b.p.set(v.x + ux * v.r * 0.9, v.y + 0.75, v.z + uz * v.r * 0.9); b.v.set(ux * 1.6 + (Math.random() - 0.5) * 3.4, 2 + Math.random() * 2.6, uz * 1.6 + (Math.random() - 0.5) * 3.4); b.t = 0; chips.setColorAt(k, c.set(i % 2 ? ORES[v.kind].color : '#8a808c')); } if (chips.instanceColor) chips.instanceColor.needsUpdate = true; };
  let clock = 0;
  return {
    group, veins,
    /** the vein within reach: the nearest one roughly ahead */
    near(x: number, z: number, ry: number) { let best: (typeof veins)[number] | null = null, bd = 1e9; for (const v of veins) { if (v.back) continue; const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz), gap = d - v.r; if (gap > 1.35) continue; const k = gap + (1 - (dx * Math.sin(ry) + dz * Math.cos(ry)) / (d || 1)) * 0.9; if (k < bd) { bd = k; best = v; } } return bd < 2.3 ? best : null; },
    /** one blow of `power`; true when the vein breaks */
    hit(v: (typeof veins)[number], power: number, from: { x: number; z: number }) { if (v.back) return false; v.left -= power; v.shake = 1; const done = v.left <= 0; burst(v, done ? 16 : 6, from); if (done) { v.back = clock + ORES[v.kind].back; (v.solid as { r: number }).r = -9; v.m.visible = false; } return done; },
    update(t: number, dt: number) {
      clock = t;
      for (const v of veins) {
        if (v.back) { if (t > v.back) { v.back = 0; v.left = ORES[v.kind].hits; v.grow = 0; v.m.visible = true; } continue; }
        if (v.grow < 1) { v.grow = Math.min(1, v.grow + dt * 1.6); if (v.grow === 1) (v.solid as { r: number }).r = v.r * 0.92; }
        if (v.shake > 0 || v.grow < 1) { v.shake = Math.max(0, v.shake - dt * 5); const k = v.r * v.grow * (1 - v.shake * 0.06); v.m.scale.set(k * (1 + v.shake * 0.05), k, k); v.m.rotation.z = Math.sin(t * 60) * 0.05 * v.shake; }
      }
      bits.forEach((b, i) => { if (b.t < 1.2) { b.t += dt; b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); const f = ground(b.p.x, b.p.z) + 0.06; if (b.p.y < f) { b.p.y = f; b.v.multiplyScalar(0.4); b.v.y = Math.abs(b.v.y); } } o.position.copy(b.p); o.rotation.set(b.t * 9 + i, b.t * 7, i); o.scale.setScalar(b.t < 1.2 ? 1 - Math.max(0, b.t - 0.8) / 0.4 : 0.001); o.updateMatrix(); chips.setMatrixAt(i, o.matrix); }); chips.instanceMatrix.needsUpdate = true;
    },
  };
}
