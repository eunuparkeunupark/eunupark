// 공원의 땅·포장돌·식물을 Games Village 와 같은 로우폴리로 만드는 도구. 무늬 그림 없이 면마다 단색(정점 색)·면마다 노멀 하나.
// 땅과 포장은 높이는 평평하게 두고(걷기·부딪힘은 그대로) 노멀만 살짝 기울여 면이 지게 보인다.
import * as THREE from 'three';
import { Lump } from './low/kit.js';
import { Q } from './quality.js';

export const GRASS = ['#7cb850', '#71ae49', '#88c159', '#68a445'], DIRT = '#d5b37c', STONES = ['#cdbb98', '#c2ae88', '#d8c8a8', '#b8a27c'], BRICKS = ['#c98562', '#bd7753', '#d39470', '#b36c4a'];
export const LEAF = { bark: '#8a5f3b', dark: '#6b472b', bush: '#5f9f45', stem: '#4f8f3c', tuft: '#5c9a41' };
// 정점 색 하나로 모두 그리는 재질(노멀이 이미 면마다 하나라 flatShading 이 필요 없다)
export const FLAT = new THREE.MeshLambertMaterial({ vertexColors: true });
const layered = new Map();
export const flatAt = (layer) => { let m = layered.get(layer); if (!m) layered.set(layer, (m = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4 }))); return m; };
export const seeded = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const c = new THREE.Color(), N = new THREE.Vector3();
// 위를 보는 면들. 세모마다 밝기·기울기가 조금씩 다르다
export class Flat {
  constructor(seed = 1, tilt = 0.09) { this.p = []; this.n = []; this.c = []; this.r = seeded(seed); this.tilt = tilt; }
  tri(ax, az, bx, bz, dx, dz, color, amp = 0.04, y = 0) {
    const a = (bx - ax) * (dz - az) - (bz - az) * (dx - ax); if (Math.abs(a) < 1e-5) return;
    if (a > 0) { let t = bx; bx = dx; dx = t; t = bz; bz = dz; dz = t; } // 위에서 봐서 반시계
    const r = this.r; N.set((r() - 0.5) * 2 * this.tilt, 1, (r() - 0.5) * 2 * this.tilt).normalize(); c.set(color).multiplyScalar(1 - amp + r() * amp * 2);
    this.p.push(ax, y, az, bx, y, bz, dx, y, dz); for (let i = 0; i < 3; i++) { this.n.push(N.x, N.y, N.z); this.c.push(c.r, c.g, c.b); }
  }
  quad(P, color, amp = 0.035, y = 0) { const [a, b, d, e] = this.r() > 0.5 ? P : [P[1], P[2], P[3], P[0]], k = new THREE.Color(color).multiplyScalar(1 - amp + this.r() * amp * 2); this.tri(...a, ...b, ...d, k, 0.022, y); this.tri(...a, ...d, ...e, k, 0.022, y); }
  mesh(mat = FLAT, y = 0) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)).setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat); m.position.y = y; m.receiveShadow = true; return m;
  }
}
// 세모 격자 땅. rect = {x0,x1,z0,z1}, snap(x, z) = 구멍·가장자리까지: { out: 밖으로 나간 거리(안이면 음수), x, z: 가장자리의 가장 가까운 점 } 또는 null
export function groundGrid(rect, { step = 2.2, seed = 5, color, snap = null, tilt = 0.09 } = {}) {
  const F = new Flat(seed, tilt), r = seeded(seed + 1), nx = Math.ceil((rect.x1 - rect.x0) / step), nz = Math.ceil((rect.z1 - rect.z0) / step), P = [], W = nx + 2;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx + 1; i++) {
    let x = rect.x0 + (i - (j % 2 ? 0.5 : 0)) * step + (r() - 0.5) * step * 0.5, z = rect.z0 + j * step + (r() - 0.5) * step * 0.5;
    if (i === 0) x = rect.x0; if (i >= nx) x = Math.min(x, rect.x1); if (i === nx + 1) x = rect.x1; if (j === 0) z = rect.z0; if (j === nz) z = rect.z1; x = cl(x, rect.x0, rect.x1); z = cl(z, rect.z0, rect.z1);
    if (snap) { const s = snap(x, z); if (s && s.out > -step * 0.3) { if (s.out > step * 1.7) { P.push(null); continue; } x = s.x; z = s.z; } }
    P.push([x, z]);
  }
  const face = (a, b, d) => { if (!a || !b || !d) return; const mx = (a[0] + b[0] + d[0]) / 3, mz = (a[1] + b[1] + d[1]) / 3; if (snap) { const s = snap(mx, mz); if (s && s.out > 0.02) return; } F.tri(...a, ...b, ...d, color(mx, mz, r)); };
  for (let j = 0; j < nz; j++) for (let i = 0; i <= nx; i++) { const a = P[j * W + i], b = P[j * W + i + 1], d = P[(j + 1) * W + i], e = P[(j + 1) * W + i + 1]; if (j % 2) { face(a, d, b); face(b, d, e); } else { face(a, d, e); face(a, e, b); } }
  return F;
}
export const grassTone = (x, z, r) => GRASS[Math.min(3, Math.floor((Math.sin(x * 0.1) * Math.cos(z * 0.085) * 0.5 + 0.5) * 3 + r() * 1.3))];
// 여러 각형까지의 거리(땅 모양용)
export const polySnap = (pts) => (x, z) => {
  let best = 1e18, bx = x, bz = z, inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, az] = pts[j], [cx, cz] = pts[i], dx = cx - ax, dz = cz - az, l = dx * dx + dz * dz; if (l > 1e-9) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), px = ax + dx * t, pz = az + dz * t, d = (px - x) ** 2 + (pz - z) ** 2; if (d < best) { best = d; bx = px; bz = pz; } }
    if (cz > z !== az > z && x < ((ax - cx) * (z - cz)) / (az - cz) + cx) inside = !inside;
  }
  return { out: inside ? -Math.sqrt(best) : Math.sqrt(best), x: bx, z: bz };
};
// 둥근 광장: 가운데를 도는 돌판 줄. skip(x, z) 면 그 돌은 비운다
export function ringStones(F, cx, cz, r0, r1, { row = 0.9, len = 1.15, gap = 0.07, tones = STONES, edge = '#a8936f', skip = null } = {}) {
  const r = F.r, n = Math.max(1, Math.round((r1 - r0) / row)), h = (r1 - r0) / n;
  for (let i = 0; i < n; i++) {
    const a = r0 + i * h + gap / 2, b = a + h - gap, k = Math.max(3, Math.round((a + b) * Math.PI / len)), off = r() * 6.28, T = Array.from({ length: k }, (_, j) => off + ((j + (r() - 0.5) * 0.28) / k) * Math.PI * 2);
    for (let j = 0; j < k; j++) {
      const t0 = T[j], t1 = j === k - 1 ? T[0] + Math.PI * 2 : T[j + 1], ga = gap / 2 / Math.max(a, 0.3), gb = gap / 2 / b, pt = (q, t) => [cx + Math.cos(t) * q, cz + Math.sin(t) * q], m = pt((a + b) / 2, (t0 + t1) / 2);
      if (skip && skip(m[0], m[1])) continue;
      F.quad([pt(a, t0 + ga), pt(b, t0 + gb), pt(b, t1 - gb), pt(a, t1 - ga)], edge && i === n - 1 ? edge : tones[Math.floor(r() * tones.length)]);
    }
  }
}
// 길: 곡선을 따라 폭 w 에 돌판을 줄줄이. skip(x, z) 면 비운다
export function pathStones(F, curve, w, { row = 0.95, gap = 0.07, tones = STONES, skip = null } = {}) {
  const r = F.r, L = curve.getLength(), sec = []; let d = 0;
  while (d < L) { sec.push(d); d += row * (0.8 + r() * 0.45); } if (L - sec[sec.length - 1] < 0.4) sec.pop(); sec.push(L);
  const S = sec.map((v) => { const u = Math.min(1, v / L), p = curve.getPointAt(u), t = curve.getTangentAt(u); return [p.x, p.z, -t.z, t.x, t.x, t.z]; });
  for (let i = 0; i + 1 < S.length; i++) {
    const A = S[i], B = S[i + 1], n = Math.max(2, Math.round(w / 1.05) + (r() > 0.6 ? 1 : 0) - (r() > 0.75 && w > 2.5 ? 1 : 0)), cut = [0]; for (let k = 1; k < n; k++) cut.push((k + (r() - 0.5) * 0.45) / n); cut.push(1);
    const pt = (q, v, g) => [q[0] + q[2] * (v - 0.5) * w + q[4] * g, q[1] + q[3] * (v - 0.5) * w + q[5] * g];
    for (let k = 0; k < n; k++) { const e = gap / 2 / w, a = cut[k] + e, b = cut[k + 1] - e, M = pt(A, (a + b) / 2, 0), M2 = pt(B, (a + b) / 2, 0); if (skip && skip((M[0] + M2[0]) / 2, (M[1] + M2[1]) / 2)) continue; F.quad([pt(A, a, gap / 2), pt(A, b, gap / 2), pt(B, b, -gap / 2), pt(B, a, -gap / 2)], tones[Math.floor(r() * tones.length)]); }
  }
}

// ── 식물·돌 ──
const star = new Map(); // 뾰족뾰족한 치마(소나무 층·꽃잎): 바깥 점이 번갈아 길고 짧다
const starGeo = (n, inner, drop) => {
  const k = n + '_' + inner + '_' + drop; let g = star.get(k);
  if (!g) { const p = [], v = (i) => { const a = (i / (n * 2)) * Math.PI * 2, q = i % 2 ? inner : 1; return [Math.cos(a) * q, i % 2 ? drop : 0, Math.sin(a) * q]; }; for (let i = 0; i < n * 2; i++) { const a = v(i), b = v(i + 1); p.push(0, 1, 0, ...b, ...a, 0, 0.3, 0, ...a, ...b); } g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); star.set(k, g); }
  return g;
};
const shadeC = new THREE.Color();
const bM = new THREE.Matrix4(), bP = new THREE.Vector3(), bQ = new THREE.Quaternion(), bE = new THREE.Euler(), bS = new THREE.Vector3(), bC = new THREE.Color(), bV = new Float64Array(9), BALLS = {};
function ball(d) { // 단위 공: 자리와 '같은 꼭짓점' 번호
  if (BALLS[d]) return BALLS[d];
  const a = new THREE.IcosahedronGeometry(1, d).attributes.position, seen = new Map(), id = new Uint16Array(a.count), f = (x) => x.toFixed(3);
  for (let i = 0; i < a.count; i++) { const k = f(a.getX(i)) + f(a.getY(i)) + f(a.getZ(i)); if (!seen.has(k)) seen.set(k, seen.size); id[i] = seen.get(k); }
  return (BALLS[d] = { p: a.array, id, n: seen.size });
}
export class Patch extends Lump {
  get n() { return this.col.length; }
  /** Lump.blob 과 같은 모양을 빠르게: 나무 잎이 천 덩이가 넘어 공원 짓는 시간의 3분의 1 이었다(꼭짓점 묶음을 한 번만 셈, 복사 없음) */
  blob(r, detail, rough, color, { at = [0, 0, 0], rot = [0, 0, 0], s = [1, 1, 1], tint = 0.05 } = {}) {
    const B = ball(detail), k = new Float64Array(B.n); for (let i = 0; i < B.n; i++) k[i] = r * (1 + (this.r() * 2 - 1) * rough);
    const e = bM.compose(bP.set(...at), bQ.setFromEuler(bE.set(...rot)), bS.set(...s)).elements, { p, id } = B, { pos, nor, col } = this, v = bV;
    bC.set(color); const { r: R, g: G, b: H } = bC;
    for (let i = 0; i < id.length; i += 3) {
      const c = 1 + (this.r() * 2 - 1) * tint;
      for (let j = 0; j < 3; j++) { const q = (i + j) * 3, m = k[id[i + j]], x = p[q] * m, y = p[q + 1] * m, z = p[q + 2] * m; for (let a = 0; a < 3; a++) v[j * 3 + a] = e[a] * x + e[4 + a] * y + e[8 + a] * z + e[12 + a]; }
      const ax = v[3] - v[0], ay = v[4] - v[1], az = v[5] - v[2], bx = v[6] - v[0], by = v[7] - v[1], bz = v[8] - v[2];
      const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz); if (l < 1e-7) continue;
      for (let j = 0; j < 9; j += 3) { pos.push(v[j], v[j + 1], v[j + 2]); nor.push(nx / l, ny / l, nz / l); col.push(R * c, G * c, H * c); }
    }
    return this;
  }
  /** from 부터 더한 것을 아래는 어둡게 위는 밝게 */
  grade(from, y0, y1, lo = 0.84, hi = 1.05) { for (let i = from; i < this.col.length; i += 9) { const y = (this.pos[i + 1] + this.pos[i + 4] + this.pos[i + 7]) / 3, k = lo + (hi - lo) * Math.max(0, Math.min(1, (y - y0) / (y1 - y0))); for (let j = 0; j < 9; j++) this.col[i + j] *= k; } return this; }
  /** 잎 덩이: 울퉁불퉁하고 뾰족한 공 */
  leaf(r, color, x, y, z, sy = 0.85, ry = 0) { const f = this.n; this.blob(r, 1, 0.15, color, { at: [x, y, z], s: [1, sy, 1], rot: [0, ry, 0], tint: 0.055 }); return this.grade(f, y - r * sy, y + r * sy); }
  skirt(r, h, color, x, y, z, ry = 0, n = 7, rz = 0) { const f = this.n; this.add(starGeo(n, 0.68, 0.12), color, { at: [x, y, z], rot: [0, ry, rz], s: [r, h, r], tint: 0.07 }); return this.grade(f, y, y + h, 0.88, 1.06); }
  /** 꽃 한 송이: 가는 줄기 + 별 모양 꽃잎 + 가운데 */
  bloom(x, z, h, color, { size = 0.085, mid = '#f4c542', ry = 0, rx = 0, rz = 0, n = 5, y = 0 } = {}) {
    this.cyl(0.008, 0.016, h, 3, LEAF.stem, { at: [x, y, z] });
    this.add(starGeo(n, 0.42, -0.1), color, { at: [x, y + h - 0.01, z], rot: [rx, ry, rz], s: [size, size * 0.42, size], tint: 0.06 });
    return this.ico(size * 0.3, 0, mid, { at: [x, y + h + size * 0.36, z] });
  }
  rock(r, color, x, y, z, s = [1.1, 0.75, 1], ry = 0) { const f = this.n; this.blob(r, 0, 0.24, color, { at: [x, y, z], s, rot: [0, ry, 0], tint: 0.06 }); return this.grade(f, y - r * s[1], y + r * s[1], 0.86, 1.06); }
  tuft(x, z, r) { for (let i = 0; i < 3; i++) this.cyl(0, 0.05, 0.22 + r() * 0.2, 3, LEAF.tuft, { at: [x + (r() - 0.5) * 0.2, -0.03, z + (r() - 0.5) * 0.2], rot: [(r() - 0.5) * 0.8, r() * 6, (r() - 0.5) * 0.8], tint: 0.12 }); return this; }
  mesh(mat = FLAT, cast = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
}
export const shade = (hex, k) => '#' + shadeC.set(hex).multiplyScalar(k).getHexString();

// ── 물 ── 세모 면으로 깎은 얕은 물결. 면마다 반짝임이 따로 돈다. disc 는 (x, z) 반지름 rx·rz 원판, edge 색 → mid 색
export const waterT = { value: 0 };
export function waterMat({ amp = 0.03, opacity = 0.86, glow = 0.1 } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.uT = waterT;
    s.vertexShader = 'uniform float uT; attribute float aF; varying float vF;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.y += (sin(position.x * 1.7 + uT * 1.3) + sin(position.z * 2.1 - uT * 1.1) + sin((position.x + position.z) * 0.9 + uT * 0.8)) * ${amp.toFixed(3)}; vF = aF;`);
    s.fragmentShader = 'uniform float uT; varying float vF;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb += ${glow.toFixed(3)} * pow(0.5 + 0.5 * sin(uT * 0.9 + vF * 6.2832), 6.0);`);
  };
  m.customProgramCacheKey = () => 'lowwater' + amp + glow; return m;
}
export function waterDisc(rx, rz, { rings = 5, seg = 24, edge = '#7fd3e6', mid = '#2f9fc8', seed = 3 } = {}) {
  const r = seeded(seed), P = [], V = [], col = [], f = [], A = new THREE.Color(edge), B = new THREE.Color(mid), C = new THREE.Color();
  for (let k = 0; k <= rings; k++) { const row = []; for (let i = 0; i < seg; i++) { const q = k === 0 ? 1 : k === rings ? 0 : 1 - (k + (r() - 0.5) * 0.5) / rings, a = ((i + (k % 2 ? 0.5 : 0) + (k ? (r() - 0.5) * 0.4 : 0)) / seg) * Math.PI * 2; row.push([Math.cos(a) * rx * q, Math.sin(a) * rz * q, q]); } V.push(row); }
  const tri = (a, b, c) => { const t = Math.min(1, (1 - (a[2] + b[2] + c[2]) / 3) * 2.2), k = 0.97 + r() * 0.06, g = r(); C.copy(A).lerp(B, t).multiplyScalar(k); for (const v of [a, b, c]) { P.push(v[0], 0, v[1]); col.push(C.r, C.g, C.b); f.push(g); } };
  for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) { const j = (i + 1) % seg, a = V[k][i], b = V[k][j], c = V[k + 1][i], d = V[k + 1][j]; if (k === rings - 1) { tri(a, c, b); continue; } if (k % 2) { tri(a, c, d); tri(a, d, b); } else { tri(a, c, b); tri(b, c, d); } }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setAttribute('aF', new THREE.Float32BufferAttribute(f, 1)); g.computeVertexNormals(); return g;
}
