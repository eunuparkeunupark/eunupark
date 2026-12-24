// 실내 화분(도서관 등): 떡갈고무나무(Fiddle-leaf fig) — 골 진 크림 도자기 화분 + 흙·자갈 + 살짝 휜 갈색 줄기 +
// 넓은 바이올린 모양 잎(가운데 잎맥이 접히고 가장자리가 물결, 잎맥은 밝게·가장자리는 짙게, 정점 색).
// 지오메트리는 seed 마다 한 번 만들어 캐시하고, 메시 셋(화분·흙/줄기·잎)만 돌려준다(flatten 으로 합쳐도 됨).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const cache = new Map();
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const potM = new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.32, metalness: 0.02 });
const woodM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, side: THREE.DoubleSide });

function colorize(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const strip = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };

// 잎 하나: 길이 L, 폭 Wd. 원점 = 잎자루 끝, +y = 잎 끝, 앞면 +z
function leafGeo(L, Wd, r) {
  const NT = 14, NS = 8, pos = [], col = [], idx = [];
  const dark = new THREE.Color('#24461d'), mid = new THREE.Color('#3f6f2c'), lite = new THREE.Color('#6f9a45'), rib = new THREE.Color('#a9c47a'), c = new THREE.Color();
  const wave = 0.6 + r() * 0.8, fold = 0.22 + r() * 0.12, curl = 0.1 + r() * 0.12;
  for (let i = 0; i <= NT; i++) {
    const t = i / NT, w = Wd * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), 0.75) * (0.5 + 0.62 * Math.pow(t, 0.9)) * (t > 0.92 ? 1 - (t - 0.92) * 4 : 1);
    for (let j = 0; j <= NS; j++) {
      const s = j / NS * 2 - 1, as = Math.abs(s);
      const x = s * w, y = t * L;
      let z = -fold * as * as * w - curl * L * t * t + 0.012 * L * Math.sin(t * 22 * wave + s) * as * as * as; // 잎맥 접힘 + 끝 처짐 + 가장자리 물결
      pos.push(x, y, z);
      c.copy(mid).lerp(dark, Math.pow(as, 1.6) * 0.8).lerp(lite, (1 - as) * 0.35 * (0.4 + t));
      if (as < 0.09) c.lerp(rib, 0.75 * (1 - t * 0.5));
      else if (Math.abs(((as * 5 + t * 3) % 1) - 0.5) < 0.05 && as < 0.85) c.lerp(rib, 0.22); // 곁맥
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NS; j++) { const a = i * (NS + 1) + j, b = a + NS + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function build(seed) {
  const r = rnd(seed * 7919 + 13);
  // 화분: 위가 넓은 도자기 + 두꺼운 테 + 세로 골(12) + 낮은 받침
  const prof = [[0, 0], [0.16, 0], [0.17, 0.02], [0.15, 0.04], [0.17, 0.06], [0.21, 0.3], [0.235, 0.47], [0.25, 0.49], [0.25, 0.52], [0.225, 0.52], [0.22, 0.48], [0, 0.48]].map(([a, b]) => new THREE.Vector2(a, b));
  const pot = new THREE.LatheGeometry(prof, 48), pp = pot.attributes.position;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i), y = pp.getY(i), a = Math.atan2(z, x); if (y > 0.07 && y < 0.46) { const k = 1 + 0.025 * Math.max(0, Math.cos(a * 12)); pp.setX(i, x * k); pp.setZ(i, z * k); } }
  pot.computeVertexNormals();
  // 흙 + 자갈 + 줄기(갈색 관) + 짧은 곁가지
  const parts = [];
  { const soil = new THREE.CircleGeometry(0.215, 28); soil.rotateX(-Math.PI / 2); soil.translate(0, 0.492, 0); parts.push(colorize(strip(soil), new THREE.Color('#2c1d12'))); }
  for (let i = 0; i < 14; i++) { const p = new THREE.IcosahedronGeometry(0.018 + r() * 0.012, 0), a = r() * 7, d = r() * 0.19; p.translate(Math.cos(a) * d, 0.497, Math.sin(a) * d); parts.push(colorize(strip(p), new THREE.Color().setHSL(0.08, 0.12, 0.28 + r() * 0.18))); }
  // 줄기 셋(키가 다름) — 잎은 줄기마다 위쪽 70% 에 나선으로(아래 큰 잎 → 위 작은 잎), 잎자루 + 잎몸
  const leaves = [], up = new THREE.Vector3(0, 1, 0);
  for (let st = 0; st < 3; st++) {
    const H = [1.15, 0.85, 0.62][st] * (0.9 + r() * 0.2), ba = st * 2.1 + r(), bx = Math.cos(ba) * 0.05 * (st ? 1 : 0.3), bz = Math.sin(ba) * 0.05 * (st ? 1 : 0.3), lean = st ? 0.16 : 0.05;
    const trunk = new THREE.CatmullRomCurve3([new THREE.Vector3(bx, 0.42, bz), new THREE.Vector3(bx * 1.6 + Math.cos(ba) * lean * 0.3, 0.42 + H * 0.4, bz * 1.6 + Math.sin(ba) * lean * 0.3), new THREE.Vector3(bx * 2 + Math.cos(ba) * lean * 0.7, 0.42 + H * 0.75, bz * 2 + Math.sin(ba) * lean * 0.7), new THREE.Vector3(bx * 2 + Math.cos(ba) * lean, 0.42 + H, bz * 2 + Math.sin(ba) * lean)]);
    const tg = new THREE.TubeGeometry(trunk, 20, 0.024 - st * 0.004, 7, false);
    parts.push(colorize(strip(tg), new THREE.Color('#6b4a30')));
    const N = [16, 12, 9][st] + Math.floor(r() * 3);
    for (let k = 0; k < N; k++) {
      const f = 0.3 + 0.7 * (k / (N - 1)), at = trunk.getPointAt(Math.min(1, f)), az = k * 2.39996 + st + r() * 0.4;
      const L = (0.44 - 0.16 * f) * (0.85 + r() * 0.3), Wd = L * (0.5 + r() * 0.08);
      const out = new THREE.Vector3(Math.cos(az), 0, Math.sin(az)), tilt = 0.75 + (1 - f) * 0.55 + r() * 0.25; // 위쪽 잎일수록 더 곧게 선다
      const dir = out.clone().multiplyScalar(Math.sin(tilt)).add(up.clone().multiplyScalar(Math.cos(tilt))).normalize();
      const pet = 0.04 + r() * 0.03, base = at.clone().addScaledVector(dir, pet);
      const pg = new THREE.CylinderGeometry(0.005, 0.007, pet, 5); pg.translate(0, pet / 2, 0); pg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir))); pg.translate(at.x, at.y, at.z);
      parts.push(colorize(strip(pg), new THREE.Color('#4d6b2a')));
      // 잎몸: +y 를 dir 로, 앞면(+z)이 위를 보게 하고 잎맥 축으로 조금 비틂
      const lg = leafGeo(L, Wd, r), q = new THREE.Quaternion().setFromUnitVectors(up, dir);
      const side = new THREE.Vector3(0, 0, 1).applyQuaternion(q), want = up.clone().sub(dir.clone().multiplyScalar(dir.dot(up))).normalize();
      const tw = Math.atan2(side.clone().cross(want).dot(dir), side.dot(want)) + (r() - 0.5) * 0.5;
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, tw));
      lg.applyMatrix4(new THREE.Matrix4().compose(base, q, new THREE.Vector3(1, 1, 1))); leaves.push(lg);
    }
  }
  return { pot, wood: mergeGeometries(parts), leaf: mergeGeometries(leaves) };
}

// (x,y,z) 에 높이 배율 k 로. seed 를 바꾸면 모양이 달라진다
export function fiddlePlant(seed = 1, k = 1) {
  const key = seed % 4; if (!cache.has(key)) cache.set(key, build(key + 1));
  const G = cache.get(key), g = new THREE.Group();
  for (const [geo, m] of [[G.pot, potM], [G.wood, woodM], [G.leaf, leafM]]) { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; g.add(o); }
  g.scale.setScalar(k); g.rotation.y = seed * 1.7;
  return g;
}
