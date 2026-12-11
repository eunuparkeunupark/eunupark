// 잔디: 내 주변(한 변 tile m)에만 풀잎을 깔고, 카메라를 따라 격자 단위로 감싸며 옮긴다(셰이더에서).
// 길·광장·연못·코트처럼 풀이 없어야 하는 곳은 마스크 텍스처(공원 전체, cell m 해상도)를 정점 셰이더에서 읽어 접는다.
// 그래서 공원 어디에 서 있어도 풀 개수는 같고, 멀리는 바닥 텍스처만 보인다(가장자리는 서서히 작아진다).
// 자연스럽게: 월드 좌표 노이즈로 듬성듬성한 곳·수북한 덤불을 나누고, 풀잎 높이도 제각각이다.
import * as THREE from 'three';
import { wind } from './v/sway.js';

function bladeGeometry() {
  const seg = 2, pos = [], col = [], nor = [], idx = [];
  const root = new THREE.Color('#2f6a24'), tip = new THREE.Color('#9cc95a');
  for (let i = 0; i <= seg; i++) {
    const v = i / seg, w = 0.5 * (1 - v) ** 0.85 + 0.03, bend = v * v * 0.45;
    const c = root.clone().lerp(tip, Math.pow(v, 1.2));
    for (const s of [-1, 1]) {
      pos.push(s * w, v, bend); col.push(c.r, c.g, c.b);
      const n = new THREE.Vector3(0, 1.6, -0.4 - bend).normalize(); nor.push(n.x, n.y, n.z);
    }
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// park: {x0,x1,z0,z1}, keep(x,z) → 풀이 나도 되는지
export function meadow({ park, keep, count, tile, cell = 0.4, height = 0.1, seed = 7 }) {
  // 마스크
  const mw = Math.ceil((park.x1 - park.x0) / cell), mh = Math.ceil((park.z1 - park.z0) / cell);
  const data = new Uint8Array(mw * mh);
  for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) data[j * mw + i] = keep(park.x0 + (i + 0.5) * cell, park.z0 + (j + 0.5) * cell) ? 255 : 0;
  const mask = new THREE.DataTexture(data, mw, mh, THREE.RedFormat, THREE.UnsignedByteType);
  mask.magFilter = mask.minFilter = THREE.LinearFilter; mask.needsUpdate = true;

  const geo = bladeGeometry();
  const off = new Float32Array(count * 2);
  const mesh = new THREE.InstancedMesh(geo, null, count);
  let s = seed >>> 0; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), zero = new THREE.Vector3();
  const tints = ['#ffffff', '#eef6dc', '#dcebc2', '#f4f1cf', '#d2e6c4', '#e6f0c8', '#c4dba8', '#f6edb8', '#b9d4a0'].map((c) => new THREE.Color(c));
  for (let n = 0; n < count; n++) {
    off[n * 2] = r() * tile; off[n * 2 + 1] = r() * tile;
    const h = height * (0.5 + r() ** 1.6 * 1.1);
    e.set((r() - 0.5) * 0.4, r() * Math.PI * 2, (r() - 0.5) * 0.4); q.setFromEuler(e);
    sc.set(0.03 + r() * 0.018, h, h); // 잎 폭 3~5cm
    m.compose(zero, q, sc); mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, tints[Math.floor(r() * tints.length)]);
  }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));

  const U = { uWind: wind, uCam: { value: new THREE.Vector2() }, uTile: { value: tile }, uMask: { value: mask }, uPark: { value: new THREE.Vector4(park.x0, park.z0, park.x1 - park.x0, park.z1 - park.z0) } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform float uWind; uniform vec2 uCam; uniform float uTile; uniform sampler2D uMask; uniform vec4 uPark;
attribute vec2 aOff;
float mhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mhash(i), mhash(i + vec2(1, 0)), f.x), mix(mhash(i + vec2(0, 1)), mhash(i + vec2(1, 1)), f.x), f.y); }
` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  // 카메라에 가장 가까운 칸으로 옮긴다
  vec2 gw = aOff + uTile * floor((uCam - aOff) / uTile + 0.5);
  vec2 muv = (gw - uPark.xy) / uPark.zw;
  float keep = (muv.x < 0.0 || muv.y < 0.0 || muv.x > 1.0 || muv.y > 1.0) ? 0.0 : smoothstep(0.35, 0.8, texture2D(uMask, muv).r);
  float edge = 1.0 - smoothstep(uTile * 0.32, uTile * 0.5, length(gw - uCam));
  // 덤불(큰 노이즈) + 잔 얼룩(작은 노이즈): 밀도와 높이를 함께 바꾼다
  float clump = mnoise(gw * 0.16) * 0.7 + mnoise(gw * 0.85 + 17.0) * 0.3;
  float dens = smoothstep(0.18, 0.62, clump);
  float alive = step(mhash(aOff * 7.31), 0.25 + 0.75 * dens);
  float k = keep * edge * alive * mix(0.45, 1.45, smoothstep(0.3, 0.85, clump));
  transformed *= k;
  float hh = position.y * position.y;
  float gust = sin(uWind * 0.7 + gw.x * 0.35 - gw.y * 0.2) * 0.5 + 0.5;
  float ph = uWind * 2.6 + gw.x * 4.1 + gw.y * 3.3;
  transformed.x += (sin(ph) * 0.1 + gust * 0.18) * hh * k;
  transformed.z += cos(ph * 0.83) * 0.07 * hh * k;`)
      .replace('#include <project_vertex>', THREE.ShaderChunk.project_vertex.replace('mvPosition = instanceMatrix * mvPosition;', 'mvPosition = instanceMatrix * mvPosition; mvPosition.xz += gw;'))
      .replace('#include <worldpos_vertex>', THREE.ShaderChunk.worldpos_vertex.replace('worldPosition = instanceMatrix * worldPosition;', 'worldPosition = instanceMatrix * worldPosition; worldPosition.xz += gw;'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  mat.customProgramCacheKey = () => 'epmeadow';
  mesh.material = mat;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'live-grass';
  mesh.onBeforeRender = (_r, _s, cam) => U.uCam.value.set(cam.position.x, cam.position.z);
  return mesh;
}
