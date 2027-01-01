// 로우폴리 사람(js/low/*)의 공용 도구: 면마다 단색·면마다 노멀 하나, 무늬 없음. 모두 한 덩어리(Lump)에 모아 메시 하나로 낸다.
// 여기 파일들은 Village(apps/games/village/source/src/low/person.ts)도 그대로 불러 쓴다: 사람 모양은 이 폴더 한 곳에서만 고친다.
// 단위는 Village 사람(키 1.57, 눈 높이 1.172). EP World 는 folk.js 에서 U 배로 줄여 쓴다.
import * as THREE from 'three';

export const vec = (x, y, z) => new THREE.Vector3(x, y, z);
export const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const cache = new Map();
const geo = (key, make) => { let g = cache.get(key); if (!g) { g = make(); g = g.index ? g.toNonIndexed() : g; cache.set(key, g); } return g; };
const E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), AB = new THREE.Vector3();

export class Lump {
  constructor(seed = 1) { this.pos = []; this.nor = []; this.col = []; this.r = rng(seed); }
  /** 세모 하나(바깥에서 봐서 반시계) */
  tri(a, b, c, color) {
    N.subVectors(c, b).cross(AB.subVectors(a, b)); if (N.lengthSq() < 1e-14) return; N.normalize();
    for (const v of [a, b, c]) { this.pos.push(v.x, v.y, v.z); this.nor.push(N.x, N.y, N.z); this.col.push(color.r, color.g, color.b); }
  }
  quad(a, b, c, d, color) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  add(g, color, o = {}) {
    const s = o.s ?? 1, tint = o.tint ?? 0.05, c = new THREE.Color(), p = g.attributes.position;
    P.set(...(o.at ?? [0, 0, 0])); if (o.q) Q.copy(o.q); else Q.setFromEuler(E.set(...(o.rot ?? [0, 0, 0]))); if (typeof s === 'number') S.setScalar(s); else S.set(...s);
    const M = new THREE.Matrix4().compose(P, Q, S);
    for (let i = 0; i < p.count; i += 3) {
      A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1); C.fromBufferAttribute(p, i + 2);
      c.set(color); if (tint) c.multiplyScalar(1 + (this.r() * 2 - 1) * tint);
      for (const v of [A, B, C]) v.applyMatrix4(M);
      this.tri(A, B, C, c);
    }
    return this;
  }
  box(w, h, d, color, o = {}) { return this.add(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), color, { ...o, s: [w, h, d] }); }
  /** y 0..h 에 선 기둥·뿔 */
  cyl(top, bottom, h, seg, color, o = {}) { return this.add(geo(`c${top}_${bottom}_${h}_${seg}`, () => new THREE.CylinderGeometry(top, bottom, h, seg).translate(0, h / 2, 0)), color, o); }
  ico(r, detail, color, o = {}) { const s = o.s ?? 1, k = typeof s === 'number' ? [s, s, s] : s; return this.add(geo('i' + detail, () => new THREE.IcosahedronGeometry(1, detail)), color, { ...o, s: [k[0] * r, k[1] * r, k[2] * r] }); }
  /** 울퉁불퉁한 공(같은 꼭짓점은 같이 움직여 벌어지지 않는다) */
  blob(r, detail, rough, color, o = {}) {
    const g = geo('i' + detail, () => new THREE.IcosahedronGeometry(1, detail)).clone(), p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; let m = seen.get(k);
      if (m === undefined) seen.set(k, (m = r * (1 + (this.r() * 2 - 1) * rough))); p.setXYZ(i, p.getX(i) * m, p.getY(i) * m, p.getZ(i) * m);
    }
    return this.add(g, color, o);
  }
  /** 다른 덩이를 행렬로 옮겨 붙인다 */
  join(o, M) { const c = new THREE.Color(); for (let i = 0; i < o.pos.length; i += 9) { const [a, b, d] = [A, B, C].map((v, k) => v.set(o.pos[i + k * 3], o.pos[i + k * 3 + 1], o.pos[i + k * 3 + 2]).applyMatrix4(M)); this.tri(a, b, d, c.setRGB(o.col[i], o.col[i + 1], o.col[i + 2])); } return this; }
  geometry(k = 1) {
    const p = new Float32Array(this.pos); if (k !== 1) for (let i = 0; i < p.length; i++) p[i] *= k;
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)).setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
  }
}
