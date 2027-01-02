// 실내 화분(도서관 등): 팔각 화분 + 줄기 셋 + 큼직한 마름모 잎. 메시 하나(정점 색). 지오메트리는 seed 마다 한 번 만든다
import { Block, BLOCK } from './block.js';
import * as THREE from 'three';
const cache = new Map(), LEAF = ['#4f8f3f', '#5fa349', '#3f7a38', '#74b257'];
function build(seed) {
  const B = new Block(seed * 97 + 5), r = B.r;
  B.cyl(0.25, 0.17, 0.44, 8, '#efe6d6', 0, 0, 0, { top: false }).cyl(0.28, 0.28, 0.08, 8, '#fbf6ea', 0, 0.42, 0).cyl(0.2, 0.2, 0.02, 8, '#5a3b26', 0, 0.5, 0);
  for (let s = 0; s < 3; s++) {
    const H = [1.15, 0.85, 0.6][s] * (0.9 + r() * 0.2), a = s * 2.1 + r(), lx = Math.sin(a) * 0.16 * (s ? 1 : 0.4), lz = Math.cos(a) * 0.16 * (s ? 1 : 0.4);
    B.poly([[-0.025, 0.5, 0], [0.025, 0.5, 0], [lx + 0.02, 0.5 + H, lz]], '#7a5536').poly([[0.025, 0.5, 0], [-0.025, 0.5, 0.03], [lx + 0.02, 0.5 + H, lz]], '#7a5536').poly([[-0.025, 0.5, 0.03], [-0.025, 0.5, 0], [lx + 0.02, 0.5 + H, lz]], '#7a5536');
    const n = 7 - s; for (let i = 0; i < n; i++) { const t = 0.35 + 0.65 * (i / (n - 1)), L = 0.46 - t * 0.14, w = L * 0.3, c = LEAF[Math.floor(r() * 4)];
      B.at(lx * t, 0.5 + H * t, lz * t, i * 2.4 + s + r() * 0.5, () => { const k = [0, 0.02, 0.03], e = [0, 0.1, L], l = [-w, 0.13, L * 0.55], q = [w, 0.13, L * 0.55], m = [0, 0.05, L * 0.55]; for (const [x, y, z] of [[k, m, l], [k, q, m], [l, m, e], [m, q, e]]) { B.poly([x, y, z], c, 0.05); B.poly([x, z, y], c, 0.05); } }, -0.25 - t * 0.5 + r() * 0.2); }
  }
  return B.geometry();
}
export function fiddlePlant(seed = 0, scale = 1) { seed %= 6; if (!cache.has(seed)) cache.set(seed, build(seed)); const m = new THREE.Mesh(cache.get(seed).clone(), BLOCK), g = new THREE.Group(); m.castShadow = m.receiveShadow = true; g.add(m); g.scale.setScalar(scale); return g; }
