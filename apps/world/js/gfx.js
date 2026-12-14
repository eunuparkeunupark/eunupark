// 그림체 도우미: Village(apps/games/village)와 같은 빛 받는 저폴리 + 실제 그림자.
// 해(DirectionalLight) 그림자는 내 캐릭터를 따라다니고, 멀리는 안개로 흐려진다.
import * as THREE from 'three';
import { Q } from './quality.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { mat } from './v/kit.js';
import { skyAt } from './daytime.js';

export { mat };
export const C = {
  sky: '#9cc8ea', haze: '#c9dce8', grass: '#4d8c3a', path: '#d9cbb3', brick: '#a65a3e', plaza: '#e7dcc8',
  wood: '#7a5230', woodDark: '#4e321c', iron: '#24272b', bench: '#2f5d3a', court: '#cc0000',
  body: '#ffffff', black: '#111111', cat: '#e69138', catDark: '#c97a26', stone: '#d8d2c6', water: '#5b9fd0',
};

// 색 하나짜리 재질(캐시). smooth 는 매끈한 음영, 아니면 Village 처럼 각진 음영
export const lit = (color, o = {}) => mat(color, { flat: o.flat ?? true, rough: o.rough ?? 0.85, emissive: o.emissive });
export function mk(geo, color, o = {}) {
  const m = new THREE.Mesh(geo, typeof color === 'object' && color && color.isMaterial ? color : lit(color, o));
  m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true;
  return m;
}
export const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export function roundedBox(w, h, d, r) {
  const x = -w / 2, y = -h / 2, s = new THREE.Shape();
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 });
  g.center(); return g;
}

// 글자를 그린 캔버스 텍스처
export function textTexture(lines, { w = 512, h = 256, bg = null, color = '#fff', font = 800, size = 64, align = 'center' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((ln, i) => {
    const s = typeof ln === 'string' ? { t: ln } : ln;
    x.font = `${s.font || font} ${s.size || size}px Inter, "Asta Sans", system-ui, sans-serif`;
    if (s.color) x.fillStyle = s.color;
    x.fillText(s.t, align === 'center' ? w / 2 : 24, h / 2 + (i - (L.length - 1) / 2) * (s.size || size) * 1.25);
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 캔버스로 그린 바닥 텍스처(평면 메시용)
export function canvasTex(w, h, draw, { repeat = null, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// 바닥에 눕힌 평면(살짝 띄우고 polygonOffset 으로 겹침을 정리)
export function floor(geo, material, y = 0.01, layer = 0) {
  const m = new THREE.Mesh(geo, material);
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true;
  if (layer) { material.polygonOffset = true; material.polygonOffsetFactor = -layer; material.polygonOffsetUnits = -layer * 4; }
  return m;
}

// 움직이지 않는 물체를 재질별로 한 덩어리로 합쳐 그리기 횟수를 줄인다(그림자 패스도 같이 줄어든다).
// name 이 'live' 로 시작하는 것(움직이는 부품)은 그대로 둔다.
const CELL = 80;
export function bake(root, scene) {
  root.updateMatrixWorld(true);
  const groups = new Map(); const keep = [];
  root.traverse((o) => {
    if (o === root) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.name && p.name.startsWith('live') || keep.includes(p)) return;
    if (o.name && o.name.startsWith('live')) { keep.push(o); return; }
    if (o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite || (o.isMesh && Array.isArray(o.material))) { keep.push(o); return; }
    if (!o.isMesh) return;
    // 공간 칸(CELL m)마다 따로 합쳐서 화면 밖·그림자 범위 밖 칸은 통째로 건너뛴다(프러스텀 컬링)
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.material.transparent ? 't' : '') + ':' + Math.floor(c.x / CELL) + ',' + Math.floor(c.z / CELL);
    let g = groups.get(key); if (!g) groups.set(key, (g = { m: o.material, cast: o.castShadow, list: [] }));
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (o.matrixWorld.determinant() < 0) { // 거울(음수 배율)이면 삼각형 방향을 뒤집어 둔다(합치면 three 가 더 이상 보정하지 않는다)
      for (const n of Object.keys(geo.attributes)) { const at = geo.attributes[n], k = at.itemSize, arr = at.array; for (let t = 0; t < at.count; t += 3) for (let c = 0; c < k; c++) { const i1 = (t + 1) * k + c, i2 = (t + 2) * k + c, v = arr[i1]; arr[i1] = arr[i2]; arr[i2] = v; } }
    }
    for (const n of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'aTree'].includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.morphAttributes = {};
    geo.applyMatrix4(o.matrixWorld);
    g.list.push(geo);
  });
  const out = new THREE.Group(); out.name = 'baked';
  for (const g of groups.values()) {
    // 나무 번호(aTree, 흔들기 셰이더용)가 섞인 묶음은 없는 쪽에 0 을 채운다
    if (g.list.some((x) => x.attributes.aTree)) for (const x of g.list) if (!x.attributes.aTree) x.setAttribute('aTree', new THREE.Float32BufferAttribute(new Float32Array(x.attributes.position.count), 1));
    const merged = mergeGeometries(g.list, false); if (!merged) continue;
    const m = new THREE.Mesh(merged, g.m); m.castShadow = g.cast; m.receiveShadow = true; m.matrixAutoUpdate = false;
    out.add(m);
    for (const x of g.list) x.dispose();
  }
  for (const o of keep) { const wp = new THREE.Matrix4().copy(o.matrixWorld); o.parent.remove(o); wp.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  scene.add(out);
  return out;
}

// 하늘·빛·안개 (Village world.ts 와 같은 값에서 출발, 공원이 넓어서 그림자 범위만 다르다)
export function setupLook(renderer, scene) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose();
  // 하늘: 세 가지 색 그라데이션 캔버스를 시간에 맞춰 다시 그린다(daytime.js)
  const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256; const skyX = skyC.getContext('2d');
  const skyT = new THREE.CanvasTexture(skyC); skyT.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyT;
  scene.fog = new THREE.Fog(C.haze, Q.fogNear, Q.fogFar);
  const hemi = new THREE.HemisphereLight('#e4f0ff', '#3e5a2e', 0.95); scene.add(hemi);
  // 해(낮)·달(밤)은 같은 DirectionalLight 하나. 그림자는 늘 빛 반대쪽으로 진다
  const sun = new THREE.DirectionalLight('#ffe6be', 3.9);
  const DIR = new THREE.Vector3(-0.55, 0.56, 0.62).normalize();
  sun.castShadow = true;
  const mobile = Q.touch;
  const sm = Q.shadow; sun.shadow.mapSize.set(sm, sm);
  const S = Q.shadowS, c = sun.shadow.camera;
  c.left = -S; c.right = S; c.top = S; c.bottom = -S; c.near = 1; c.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3;
  scene.add(sun); scene.add(sun.target);
  const texel = (2 * S) / sm;
  // 하늘의 해·달: 빛나는 원반 + 둘레의 빛무리. 안개·톤매핑을 받지 않고 늘 카메라에서 같은 거리(하늘 끝)에 그린다
  const glowTex = (core, halo) => canvasTex(256, 256, (x) => {
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, core); g.addColorStop(0.16, core); g.addColorStop(0.2, halo(0.75));
    g.addColorStop(0.4, halo(0.28)); g.addColorStop(0.7, halo(0.08)); g.addColorStop(1, halo(0));
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  }, { aniso: 1 });
  const sunTex = glowTex('rgba(255,253,244,1)', (a) => `rgba(255,232,180,${a})`), moonTex = glowTex('rgba(246,248,255,1)', (a) => `rgba(190,205,255,${a * 0.5})`);
  const disc = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, fog: false, toneMapped: false, depthWrite: false, transparent: true }));
  disc.scale.setScalar(150); disc.renderOrder = -1; disc.frustumCulled = false;
  scene.add(disc);
  // 별: 카메라를 둘러싼 큰 구 위의 점들, 밤에만 보인다
  const NS = Q.stars, sp = new Float32Array(NS * 3);
  let seed = 99; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < NS; i++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, y = Math.abs(u) * 0.95 + 0.05, q = Math.sqrt(1 - y * y); sp.set([Math.cos(a) * q * 500, y * 500, Math.sin(a) * q * 500], i * 3); }
  const starG = new THREE.BufferGeometry(); starG.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: '#ffffff', size: mobile ? 1.6 : 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  stars.frustumCulled = false; stars.renderOrder = -2; scene.add(stars);
  let lastH = -1, cx = 0, cz = 0;
  const setTime = (h) => {
    if (Math.abs(h - lastH) < 0.004) return; lastH = h;
    const k = skyAt(h);
    const g = skyX.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#' + k.top.getHexString()); g.addColorStop(0.5, '#' + k.mid.getHexString()); g.addColorStop(1, '#' + k.bot.getHexString());
    skyX.fillStyle = g; skyX.fillRect(0, 0, 4, 256); skyT.needsUpdate = true;
    scene.fog.color.copy(k.fog);
    hemi.color.copy(k.hSky); hemi.groundColor.copy(k.hGnd); hemi.intensity = k.hI;
    sun.color.copy(k.lCol); sun.intensity = k.lI; DIR.copy(k.dir);
    renderer.toneMappingExposure = k.exp;
    disc.material.map = k.moon ? moonTex : sunTex; disc.scale.setScalar(k.moon ? 70 : 150);
    disc.material.opacity = k.moon ? 0.95 : Math.min(1, 0.35 + k.lI / 3);
    stars.material.opacity = Math.max(0, k.night - 0.25) / 0.75 * 0.9;
    stars.visible = stars.material.opacity > 0.01;
    look.follow(cx, cz);
  };
  const look = {
    sun, disc, hemi, setTime,
    // 해 원반을 카메라 기준 하늘 끝(600m)에. 건물·나무 뒤로는 가려진다
    sky(camera) { disc.position.copy(camera.position).addScaledVector(DIR, 600); stars.position.copy(camera.position); },
    // 그림자 상자를 (x,z) 중심으로. 텍셀 단위로 맞춰서 움직일 때 그림자 가장자리가 떨리지 않게
    follow(x, z) {
      cx = x; cz = z;
      const sx = Math.round(x / texel) * texel, sz = Math.round(z / texel) * texel;
      sun.target.position.set(sx, 0, sz);
      sun.position.set(sx + DIR.x * 120, DIR.y * 120, sz + DIR.z * 120);
    },
  };
  setTime(12);
  return look;
}

// 밤에는 환경맵(RoomEnvironment) 반사도 어둡게: 장면의 재질마다 원래 값을 기억해 두고 비율을 곱한다
const envBase = new WeakMap();
export function envScale(scene, k) {
  scene.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null; if (!ms) return;
    for (const m of ms) { if (m.envMapIntensity === undefined) continue; if (!envBase.has(m)) envBase.set(m, m.envMapIntensity); m.envMapIntensity = envBase.get(m) * k; }
  });
}
