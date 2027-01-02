// 로우폴리 건물을 짓는 벽돌 상자: Games Village 의 kit.ts(Lump)와 같은 생각 — 모든 면이 단색·무늬 그림 없음·한 덩어리.
// 건물 한 채에 메시 하나(정점 색)라 bake·flatten 이 모두 한 재질로 합친다. 좌표는 덩어리 기준, at() 으로 옮기고 돌린다.
import * as THREE from 'three';
import { seeded } from './parkkit.js';

// 단색 정점 색 재질(면마다 밝기가 조금씩 다른 것은 three-low.js 의 vFacet). plainKey 가 같아 다른 단색 재질과 한 덩어리로 합쳐진다
export const BLOCK = new THREE.MeshStandardMaterial({ vertexColors: true });
const HEX = new Map(), K = new THREE.Color();
const rgb = (c) => { let v = HEX.get(c); if (!v) { K.set(c); HEX.set(c, (v = [K.r, K.g, K.b])); } return v; };
// 상자 여섯 면: [이름, 네 꼭짓점(바깥에서 반시계)]
const FACE = [
  ['f', [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]], ['b', [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1], [0, 0, -1]],
  ['r', [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1], [1, 0, 0]], ['l', [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]],
  ['t', [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, 1, 0]], ['u', [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
];
const E = new THREE.Euler(), Qu = new THREE.Quaternion(), P0 = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);

export class Block {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.i = []; this.r = seeded(seed); this.m = null; }
  at(x, y, z, ry, f, rx = 0, rz = 0) { const old = this.m, m = new THREE.Matrix4().compose(P0.set(x, y, z), Qu.setFromEuler(E.set(rx, ry, rz)), S1); this.m = old ? old.clone().multiply(m) : m; f(this); this.m = old; return this; }
  v(x, y, z, a) { const e = this.m?.elements; if (e) this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); else this.p.push(x, y, z); this.c.push(a[0], a[1], a[2]); }
  nor(x, y, z, k) { const e = this.m?.elements; if (e) { const X = e[0] * x + e[4] * y + e[8] * z, Y = e[1] * x + e[5] * y + e[9] * z; z = e[2] * x + e[6] * y + e[10] * z; x = X; y = Y; } while (k--) this.n.push(x, y, z); }
  tone(color, t) { const a = rgb(color), k = 1 - t + this.r() * t * 2; return [a[0] * k, a[1] * k, a[2] * k]; }
  /** 바깥에서 봐서 반시계인 여러 각형(볼록) */
  poly(V, color, t = 0.02) {
    const a = V[0], b = V[1], d = V[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2];
    let x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const o = this.p.length / 3, c = this.tone(color, t); for (const q of V) this.v(q[0], q[1], q[2], c); this.nor(x, y, z, V.length); for (let k = 2; k < V.length; k++) this.i.push(o, o + k - 1, o + k); return this;
  }
  /** 가운데가 (x, y, z) 인 상자. no = 안 그릴 면 글자들(f 앞 b 뒤 l r t 위 u 밑) */
  box(w, h, d, color, x, y, z, no = '', t = 0.02) {
    w /= 2; h /= 2; d /= 2; const c = this.tone(color, t);
    for (const f of FACE) { if (no.includes(f[0])) continue; const o = this.p.length / 3; for (let k = 1; k < 5; k++) this.v(x + f[k][0] * w, y + f[k][1] * h, z + f[k][2] * d, c); this.nor(f[5][0], f[5][1], f[5][2], 4); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    return this;
  }
  /** 옆모습(z, y 여러 점, +x 에서 봐서 반시계)을 x 로 w 만큼 민 덩어리. 가운데 x */
  slab(pts, w, color, x = 0, caps = true, t = 0.02) {
    const a = x - w / 2, b = x + w / 2, n = pts.length;
    for (let i = 0; i < n; i++) { const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % n]; this.poly([[b, y0, z0], [b, y1, z1], [a, y1, z1], [a, y0, z0]].reverse(), color, t); }
    if (caps) { this.poly(pts.map(([z, y]) => [b, y, z]).reverse(), color, t); this.poly(pts.map(([z, y]) => [a, y, z]), color, t); } return this;
  }
  /** 앞에서 본 삼각 박공: 폭 w·높이 h·깊이 d, 밑변 y, 앞면 z */
  gable(w, h, d, color, x, y, z) {
    const a = [x - w / 2, y, z], b = [x + w / 2, y, z], c = [x, y + h, z], A = [a[0], y, z - d], B = [b[0], y, z - d], C = [x, y + h, z - d];
    return this.poly([a, b, c], color).poly([B, A, C], color).poly([b, B, C, c], color).poly([A, a, c, C], color).poly([A, B, b, a], color);
  }
  /** 바닥이 y 인 기둥·뿔(면 n) */
  cyl(rt, rb, h, n, color, x, y, z, { top = true, bottom = false, a0 = 0, t = 0.03 } = {}) {
    const q = (r, i, Y) => { const a = a0 + (i / n) * Math.PI * 2; return [x + Math.sin(a) * r, Y, z + Math.cos(a) * r]; };
    for (let i = 0; i < n; i++) { const a = q(rb, i, y), b = q(rb, i + 1, y), c = q(rt, i + 1, y + h), d = q(rt, i, y + h); this.poly(rt < 1e-3 ? [a, b, c] : rb < 1e-3 ? [a, c, d] : [a, b, c, d], color, t); }
    if (top && rt > 1e-3) this.poly(Array.from({ length: n }, (_, i) => q(rt, i, y + h)), color, t); if (bottom && rb > 1e-3) this.poly(Array.from({ length: n }, (_, i) => q(rb, n - i, y)), color, t); return this;
  }
  get tris() { return this.i.length / 3; }
  geometry() {
    const n = this.p.length / 3, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); return g;
  }
  mesh(mat = BLOCK, cast = true) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = cast; m.receiveShadow = true; return m; }
}
export const shadeOf = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
