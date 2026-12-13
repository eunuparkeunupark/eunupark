// 손가락 이모트(뻐큐·따봉·역따봉) 동안만 잠깐 보이는 손: 손바닥(둥근 상자)·굽힌 손가락 넷·편 손가락·엄지를 거리 함수로 녹여 붙인 한 덩어리.
// 손 공(반지름 0.06) 크기에 맞춘 단위. 기본 틀: 손등이 +z, 손목→손가락 마디가 +y, 검지가 +x*sx 쪽(sx=1 왼손, -1 오른손).
// gesture: middle(가운데 손가락만 폄)·thumb(주먹 + 엄지 폄). 방향은 쓰는 쪽에서 돌린다(orient).
import * as THREE from 'three';
import { smin, mesh } from './sdf.js';

// 거리 함수 하나로 손바닥·손가락·엄지를 부드럽게 녹여 붙인 한 덩어리(마디가 손에서 끊기지 않게), 손가락은 굵고 짧게(만화 손)
const capD = (px, py, pz, a, b, r) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], ax = px - a[0], ay = py - a[1], az = pz - a[2];
  const t = Math.max(0, Math.min(1, (ax * bx + ay * by + az * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(ax - bx * t, ay - by * t, az - bz * t) - r;
};
const rboxD = (x, y, z, w, h, d, r) => { const qx = Math.abs(x) - w / 2 + r, qy = Math.abs(y) - h / 2 + r, qz = Math.abs(z) - d / 2 + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r; };

const cache = {};
export function fistGeo(gesture, sx = 1) {
  const key = gesture + sx; if (cache[key]) return cache[key];
  const caps = []; // [a, b, r, 녹임 k]
  // 손가락 넷: 검지(+x*sx)→새끼. 굽힌 손가락은 손등 위 마디에서 손바닥 쪽으로 말려 내려온 굵은 두 마디
  const F = [{ x: 0.031, r: 0.0168, s: 1 }, { x: 0.01, r: 0.0172, s: 1.04 }, { x: -0.011, r: 0.0166, s: 1 }, { x: -0.031, r: 0.015, s: 0.9 }];
  F.forEach((f, i) => {
    const x = f.x * sx, s = f.s;
    if (gesture === 'middle' && i === 1) { caps.push([[x, 0.02, 0.002], [x, 0.122, 0.0], f.r, 0.016]); return; }
    caps.push([[x, 0.025, 0.004], [x, 0.046 * s, -0.018], f.r, 0.014], [[x, 0.046 * s, -0.018], [x, 0.02, -0.04], f.r * 0.97, 0.01]);
  });
  if (gesture === 'thumb') caps.push([[0.03 * sx, -0.02, -0.012], [0.066 * sx, -0.004, -0.02], 0.019, 0.018], [[0.066 * sx, -0.004, -0.02], [0.1 * sx, 0.002, -0.02], 0.0175, 0.012]);
  else caps.push([[0.04 * sx, -0.02, -0.01], [0.034 * sx, 0.0, -0.048], 0.018, 0.016], [[0.034 * sx, 0.0, -0.048], [0.004 * sx, 0.012, -0.056], 0.0165, 0.012]);
  const f = (x, y, z) => {
    let d = rboxD(x, y + 0.004, z + 0.004, 0.096, 0.075, 0.056, 0.024);
    for (const [a, b, r, k] of caps) d = smin(d, capD(x, y, z, a, b, r), k);
    return d;
  };
  const g = mesh(f, [-0.14, -0.07, -0.1, 0.14, 0.15, 0.06], 0.0028, { ring: 0, ao: 0 });
  g.deleteAttribute('color'); g.computeBoundingSphere();
  g.userData.shared = true;
  return (cache[key] = g);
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
// 처음 이모트 때 끊기지 않게(한 개 0.1초쯤) 들어오고 조금 뒤 쉬는 틈에 하나씩 미리 만든다
if (typeof window !== 'undefined') {
  const todo = [['middle', 1], ['thumb', 1], ['middle', -1], ['thumb', -1]];
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 50));
  const next = () => { const t = todo.shift(); if (!t) return; fistGeo(...t); setTimeout(() => idle(next), 1500); };
  setTimeout(() => idle(next), 8000);
}
