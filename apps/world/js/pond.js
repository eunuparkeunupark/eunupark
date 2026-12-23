// 연못(map.js 의 POND): 물·진흙 바닥·회색 테두리 돌·연잎·갈대. 오리는 map.js.
//  · 물: 가장자리→가운데 깊이(aEdge)로 얕은 녹갈색 → 짙은 청록, 잔물결 노멀맵 두 장을 서로 다른 방향·속도로 흘려 섞고,
//    비스듬히 볼수록 지금 하늘색(uSky, daytime.skyAt)을 비추며(프레넬), 물가에 얇은 물결 띠
//  · 돌: 노이즈로 울퉁불퉁하게 민 회색 돌(큰 판석 + 사이 작은 돌), 판정(pondDist, rim 0.75·top 0.3)은 그대로
import * as THREE from 'three';
import { Q } from './quality.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeVertices } from 'three/addons/BufferGeometryUtils.js';
import { mk, lit, at, rng, floor, whenShown } from './gfx.js';
import { skyAt } from './daytime.js';

// 이어지는(타일) 잔물결 높이장 → 노멀맵. freq 는 정수라 가장자리가 맞물린다
function rippleNormal(seed, waves, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const paint = () => {
  const r = rng(seed), H = new Float32Array(size * size), W = [];
  for (let i = 0; i < waves; i++) {
    const fx = Math.round((r() - 0.5) * 2 * (2 + i * 0.6)), fy = Math.round((r() - 0.5) * 2 * (2 + i * 0.6)) || 1;
    W.push([fx, fy, r() * 6.28, 1 / (1 + Math.hypot(fx, fy) * 0.35)]);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0; const u = (x / size) * 6.2832, v = (y / size) * 6.2832;
    for (const [fx, fy, p, a] of W) h += Math.sin(fx * u + fy * v + p) * a;
    H[y * size + x] = h;
  }
  const g = c.getContext('2d'), img = g.createImageData(size, size), at2 = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at2(x + 1, y) - at2(x - 1, y)) * 0.9, dy = (at2(x, y + 1) - at2(x, y - 1)) * 0.9, l = Math.hypot(dx, dy, 1), o = (y * size + x) * 4;
    img.data[o] = (-dx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  };
  const t = new THREE.CanvasTexture(c); whenShown(t, c, paint); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}

// 타원 원판(가장자리 0 → 가운데 1 의 aEdge, uv = 월드 m × 0.22)
function pondDisc(P, rings = 12, seg = 128) {
  const pos = [], edge = [], uv = [], idx = [];
  for (let k = 0; k <= rings; k++) {
    const f = 1 - k / rings; // 1 = 가장자리
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, x = Math.cos(a) * P.rx * f, z = Math.sin(a) * P.rz * f;
      pos.push(x, 0, z); edge.push(1 - f); uv.push((P.x + x) * 0.22, (P.z + z) * 0.22);
      if (k === rings) break;
    }
  }
  for (let k = 0; k < rings - 1; k++) for (let i = 0; i < seg; i++) {
    const a = k * seg + i, b = k * seg + ((i + 1) % seg), c2 = (k + 1) * seg + i, d = (k + 1) * seg + ((i + 1) % seg);
    idx.push(a, c2, b, b, c2, d);
  }
  const ctr = rings * seg; for (let i = 0; i < seg; i++) idx.push((rings - 1) * seg + i, ctr, (rings - 1) * seg + ((i + 1) % seg));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// 울퉁불퉁한 돌 모양(정점 위치로 정한 노이즈라 같은 자리 정점은 같이 움직여 틈이 안 생김)
function rockGeo(seed) {
  const r = rng(seed), K = Array.from({ length: 5 }, () => [r() * 6, r() * 6, r() * 6, 1.5 + r() * 3]);
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let n = 0; for (const [a, b, c, f] of K) n += Math.sin(v.x * f + a) * Math.sin(v.y * f + b) * Math.sin(v.z * f + c) / f;
    const flat = v.y < -0.2 ? 0.6 : 1; // 밑은 납작
    v.multiplyScalar(1 + n * 0.55); v.y *= flat;
    if (v.y > 0.55) v.y = 0.55 + (v.y - 0.55) * 0.35; // 윗면은 판판하게(밟는 돌)
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export function buildPond({ POND, pondR, depth, add, live, updaters }) {
  const R = rng(77);
  // ── 물 ──
  const n1 = rippleNormal(5, 14), n2 = rippleNormal(9, 9);
  const U = { uT: { value: 0 }, uSky: { value: new THREE.Color('#bcd6ea') }, uN2: { value: n2 }, uRefl: { value: null }, uRM: { value: new THREE.Matrix4() } };
  const REFL = Q.reflect; // 상(PC): 수면 아래 Reflector 가 거꾸로 비친 장면을 그려 두고 물 셰이더가 물결로 흔들어 섞는다
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0, transparent: true, depthWrite: false, normalMap: n1, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.22 });
  mat.name = 'pond-water';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge;\nvarying float vEdge;\nvarying vec2 vWuv;')
      .replace('#include <common>', REFL ? '#include <common>\nvarying vec3 vWP;' : '#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vWuv = uv;' + (REFL ? '\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;' : ''));
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uT; uniform vec3 uSky; uniform sampler2D uN2;\nvarying float vEdge;\nvarying vec2 vWuv;' + (REFL ? '\nuniform sampler2D uRefl; uniform mat4 uRM; varying vec3 vWP;' : ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dp = smoothstep(0.0, 0.4, vEdge);
        diffuseColor.rgb = mix(vec3(0.12, 0.16, 0.10), vec3(0.012, 0.06, 0.075), dp);
        diffuseColor.a = mix(0.58, 0.93, dp);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 nA = texture2D(normalMap, vWuv + vec2(uT * 0.021, uT * 0.013)).xyz * 2.0 - 1.0;
        vec3 nB = texture2D(uN2, vWuv * 0.37 + vec2(-uT * 0.009, uT * 0.016)).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3((nA.xy + nB.xy * 1.3) * normalScale, 1.0));
        normal = normalize(tbn * mapN);`)
      .replace('#include <opaque_fragment>', `
        float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
        ${REFL ? `vec4 rc = uRM * vec4(vWP, 1.0); rc.xy += mapN.xy * 0.025 * rc.w;
        vec3 rf = texture2DProj(uRefl, rc).rgb;
        outgoingLight = mix(outgoingLight, rf, 0.35 + fr * 0.55);` : 'outgoingLight = mix(outgoingLight, uSky, 0.12 + fr * 0.55);'}
        diffuseColor.a = mix(diffuseColor.a, 1.0, fr * 0.7);
        float rim = 1.0 - smoothstep(0.0, 0.045, vEdge);
        rim *= 0.55 + 0.45 * sin(uT * 1.7 + vWuv.x * 9.0 + vWuv.y * 7.0);
        outgoingLight = mix(outgoingLight, uSky * 0.8 + 0.05, rim * 0.3);
        #include <opaque_fragment>`);
  };
  const disc = pondDisc(POND);
  // 노멀맵은 탄젠트 공간: 바닥(xz) 원판이라 uv 방향 = 월드 x·z
  const w = new THREE.Mesh(disc, mat); w.position.set(POND.x, 0.05, POND.z); w.receiveShadow = true; w.name = 'live-pond'; w.renderOrder = 2;
  live(w);
  updaters.push((t) => { U.uT.value = t; });
  if (REFL) {
    const shape0 = new THREE.Shape(); shape0.absellipse(0, 0, POND.rx + 0.6, POND.rz + 0.6, 0, Math.PI * 2);
    const rf = new Reflector(new THREE.ShapeGeometry(shape0, 48), { textureWidth: 512, textureHeight: 512, clipBias: 0.003, multisample: 0 });
    rf.rotation.x = -Math.PI / 2; rf.position.set(POND.x, 0.045, POND.z); rf.name = 'live-pond-refl';
    rf.material.colorWrite = false; rf.material.depthWrite = false; // 화면에는 안 그리고 반사 그림만 만든다
    U.uRefl.value = rf.getRenderTarget().texture;
    const inv = new THREE.Matrix4(), tm = rf.material.uniforms.textureMatrix.value, base = rf.onBeforeRender;
    rf.onBeforeRender = (renderer, scene, camera, ...a) => {
      if (scene.overrideMaterial) return; // AO 노멀 패스 같은 덧그리기에서는 다시 찍지 않는다
      w.visible = false; base.call(rf, renderer, scene, camera, ...a); w.visible = true;
      rf.updateMatrixWorld(); U.uRM.value.copy(tm).multiply(inv.copy(rf.matrixWorld).invert());
    };
    live(rf);
  }

  // ── 물 아래: 진흙 바닥 + 둘레 벽 ──
  const shape = new THREE.Shape(); shape.absellipse(0, 0, POND.rx, POND.rz, 0, Math.PI * 2);
  const bed = floor(new THREE.ShapeGeometry(shape, 64), lit('#2a3127', { rough: 1 }), depth); bed.position.x = POND.x; bed.position.z = POND.z; add(bed);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, -depth, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#333a2c', roughness: 1, side: THREE.BackSide }));
  wall.scale.set(POND.rx, 1, POND.rz); wall.position.set(POND.x, depth / 2, POND.z); add(wall);

  // ── 테두리 돌(회색) ──
  const greys = ['#7d7d78', '#8f8e88', '#696a63', '#a09e97', '#737869'].map((c) => lit(c, { flat: false, rough: 0.92 }));
  const shapes = Array.from({ length: 7 }, (_, i) => rockGeo(101 + i * 13));
  const per = 2 * Math.PI * Math.sqrt((POND.rx ** 2 + POND.rz ** 2) / 2);
  const rock = (a, off, sx, sy, sz, y, tilt) => {
    const c = Math.cos(a), s = Math.sin(a), rr = pondR(c, s) + off;
    const m = mk(shapes[Math.floor(R() * shapes.length)], greys[Math.floor(R() * greys.length)]);
    m.scale.set(sx, sy, sz);
    m.rotation.order = 'YXZ'; m.rotation.y = -a + Math.PI / 2 + (R() - 0.5) * 0.5; m.rotation.x = tilt; m.rotation.z = (R() - 0.5) * 0.12;
    add(at(m, POND.x + c * rr, y, POND.z + s * rr));
  };
  // 큰 판석: 둘레를 따라 0.55m 마다, 물 쪽으로 살짝 기움(꼭대기 ≈ 0.3m)
  const n = Math.round(per / 0.55);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.01; rock(a, 0.42 + R() * 0.1, 0.36 + R() * 0.12, 0.22 + R() * 0.05, 0.3 + R() * 0.1, 0.06, -0.08 - R() * 0.08); }
  // 물가 작은 돌(반쯤 잠김) + 바깥 잔돌
  for (let i = 0; i < n * 1.2; i++) { const a = R() * Math.PI * 2; rock(a, 0.05 + R() * 0.12, 0.14 + R() * 0.12, 0.12 + R() * 0.06, 0.12 + R() * 0.1, 0.02, (R() - 0.5) * 0.3); }
  for (let i = 0; i < n * 0.6; i++) { const a = R() * Math.PI * 2; rock(a, 0.85 + R() * 0.25, 0.1 + R() * 0.1, 0.07 + R() * 0.04, 0.1 + R() * 0.08, 0.0, (R() - 0.5) * 0.3); }

  // ── 연잎(몇 무더기, 일부 분홍 꽃) ──
  const padM = [lit('#3e7536', { flat: false, rough: 0.55 }), lit('#4f8a3c', { flat: false, rough: 0.55 }), lit('#5c8f45', { flat: false, rough: 0.55 })];
  const petal = lit('#f3b6c8', { flat: false, rough: 0.6 }), petal2 = lit('#fbe1ea', { flat: false, rough: 0.6 }), heart = lit('#f2c94c', { flat: false, rough: 0.6 });
  const padGeo = new THREE.CircleGeometry(1, 22, 0.22, Math.PI * 2 - 0.22), petalGeo = new THREE.SphereGeometry(1, 8, 6);
  for (const [fa, fr, cnt] of [[0.6, 0.62, 9], [2.2, 0.55, 7], [3.7, 0.7, 10], [5.1, 0.5, 6]]) {
    const cx = Math.cos(fa) * POND.rx * fr, cz = Math.sin(fa) * POND.rz * fr;
    for (let k = 0; k < cnt; k++) {
      const x = POND.x + cx + (R() - 0.5) * 3.2, z = POND.z + cz + (R() - 0.5) * 2.2, rad = 0.22 + R() * 0.22;
      const p = mk(padGeo, padM[k % 3], { cast: false }); p.rotation.set(-Math.PI / 2, 0, R() * 6.28); p.scale.setScalar(rad);
      add(at(p, x, 0.058 + R() * 0.004, z));
      if (R() < 0.3) { // 꽃
        const f = new THREE.Group(); f.position.set(x + (R() - 0.5) * rad * 0.6, 0.07, z + (R() - 0.5) * rad * 0.6);
        for (let j = 0; j < 8; j++) { const q = mk(petalGeo, j % 2 ? petal : petal2, { cast: false }); const b = (j / 8) * Math.PI * 2; q.scale.set(0.028, 0.02, 0.06); q.position.set(Math.cos(b) * 0.05, 0.03, Math.sin(b) * 0.05); q.rotation.set(0, -b + Math.PI / 2, 0); q.rotateX(-0.6); f.add(q); }
        const hc = mk(petalGeo, heart, { cast: false }); hc.scale.set(0.025, 0.02, 0.025); f.add(at(hc, 0, 0.05, 0));
        add(f);
      }
    }
  }

  // ── 갈대·부들(물가 안쪽 무더기) ──
  const reedM = [lit('#6f8a3f', { flat: false, rough: 0.8 }), lit('#86964a', { flat: false, rough: 0.8 }), lit('#5d7a37', { flat: false, rough: 0.8 })], tailM = lit('#5a3b22', { flat: false, rough: 0.9 });
  const blade = new THREE.ConeGeometry(0.018, 1, 4); blade.translate(0, 0.5, 0);
  const cat = new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6);
  for (const a0 of [0.25, 1.4, 2.75, 3.25, 4.4, 5.6]) {
    const c = Math.cos(a0), s = Math.sin(a0), rr = pondR(c, s) - 0.35, x0 = POND.x + c * rr, z0 = POND.z + s * rr;
    for (let k = 0; k < 16; k++) {
      const x = x0 + (R() - 0.5) * 1.4, z = z0 + (R() - 0.5) * 0.7, h = 0.8 + R() * 0.7;
      const b = mk(blade, reedM[k % 3], { cast: k % 3 === 0 }); b.scale.set(1, h, 1); b.rotation.set((R() - 0.5) * 0.35, 0, (R() - 0.5) * 0.35);
      add(at(b, x, -0.1, z));
      if (k % 4 === 0) { const t = mk(cat, tailM); t.rotation.copy(b.rotation); const up = new THREE.Vector3(0, h - 0.18, 0).applyEuler(b.rotation); add(at(t, x + up.x, -0.1 + up.y, z + up.z)); }
    }
  }

  return {
    // 밤낮: 비추는 하늘색
    night(N) { const S = skyAt(N.h); U.uSky.value.copy(S.mid).lerp(S.top, 0.6).multiplyScalar(0.75); },
  };
}
