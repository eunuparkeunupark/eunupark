// 손가락 이모트(뻐큐·따봉·역따봉) 동안만 잠깐 보이는 손: 각진 손바닥 + 굽힌 손가락 넷·편 손가락·엄지를 면으로 깎은 한 덩어리(몸과 같은 로우폴리).
// 손 단위는 Folk(키 0.9). 기본 틀: 손등이 +z, 손목→손가락 마디가 +y, 검지가 +x*sx 쪽(sx=1 왼손, -1 오른손).
// gesture: middle(가운데 손가락만 폄)·thumb(주먹 + 엄지 폄). 방향은 쓰는 쪽에서 돌린다(orient).
import * as THREE from 'three';
import { Lump } from './low/kit.js';
import { skinTone } from './low/face.js';

const cache = {}, UP = new THREE.Vector3(0, 1, 0);
export function fistGeo(gesture, sx = 1, skin = '#f3dcc8') {
  const key = gesture + sx + skin; if (cache[key]) return cache[key];
  const L = new Lump(3), c = skinTone(skin, '#eed5c0'), dark = skinTone(skin, '#dfc0aa');
  // 마디 하나: a → b, 끝이 살짝 가는 육각 기둥 + 마디 덩이
  const bone = (a, b, r, k = c) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), l = d.length(), m = p.clone().lerp(q, 0.5); L.cyl(r * 0.86, r, l, 6, k, { at: [m.x, m.y, m.z], q: new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), tint: 0.03 }); L.ico(r * 0.98, 0, k, { at: [q.x, q.y, q.z], tint: 0.03 }); };
  L.cyl(0.047, 0.037, 0.078, 8, c, { at: [0, -0.006, -0.004], s: [1, 1, 0.62], tint: 0.03 });
  [{ x: 0.033, r: 0.0165, s: 1 }, { x: 0.0112, r: 0.0172, s: 1.04 }, { x: -0.0108, r: 0.0166, s: 1 }, { x: -0.032, r: 0.015, s: 0.9 }].forEach((f, i) => { // 검지 → 새끼
    const x = f.x * sx; if (gesture === 'middle' && i === 1) { bone([x, 0.02, 0], [x, 0.075, 0.003], f.r); bone([x, 0.075, 0.003], [x, 0.122, 0], f.r * 0.92); return; }
    bone([x, 0.022, 0.006], [x, 0.046 * f.s, -0.016], f.r, i % 2 ? c : dark); bone([x, 0.046 * f.s, -0.016], [x, 0.018, -0.038], f.r * 0.95, dark);
  });
  if (gesture === 'thumb') { bone([0.03 * sx, -0.02, -0.012], [0.066 * sx, -0.004, -0.02], 0.019); bone([0.066 * sx, -0.004, -0.02], [0.104 * sx, 0.004, -0.02], 0.0175); }
  else { bone([0.042 * sx, -0.022, -0.01], [0.036 * sx, -0.002, -0.046], 0.018); bone([0.036 * sx, -0.002, -0.046], [0.004 * sx, 0.01, -0.054], 0.0165); }
  const g = L.geometry(); g.userData.shared = true; return (cache[key] = g);
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// 기본 틀 → 보이는 방향(부모 g·카메라 기준 쿼터니언). 열 = 기본 틀의 x·y·z 가 가는 곳
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...x), V(...y), V(...z)));
export const ORIENT = {
  // 3인칭(아바타 +x 쪽 손, 몸이 +z 를 봄, sx=1)
  avatar: {
    middle: basis([1, 0, 0], [0, 1, 0], [0, 0, 1]), // 손등이 앞사람 쪽, 가운데 손가락 위
    up: basis([0, 1, 0], [0, 0, 1], [1, 0, 0]), // 손가락 마디가 앞, 엄지 위, 손등 바깥
    down: basis([0, -1, 0], [0, 0, 1], [-1, 0, 0]),
  },
  // 1인칭(카메라 오른쪽 손, 앞이 -z, sx=-1)
  first: {
    middle: basis([-1, 0, 0], [0, 1, 0], [0, 0, -1]), // 손등이 앞(내게는 손바닥 쪽)
    up: basis([0, -1, 0], [0, 0, -1], [1, 0, 0]),
    down: basis([0, 1, 0], [0, 0, -1], [-1, 0, 0]),
  },
};
export const gestureOf = (em) => (em === 'middle' ? 'middle' : em === 'up' || em === 'down' ? 'thumb' : '');
