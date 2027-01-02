// 그림체 도우미: Village(apps/games/village)와 같은 빛 받는 저폴리 + 실제 그림자.
// 해(DirectionalLight) 그림자는 내 캐릭터를 따라다니고, 멀리는 안개로 흐려진다.
import * as THREE from 'three';
import { Q } from './quality.js';
import { facet } from './cut.js';
import { mat } from './v/kit.js';
import { skyAt } from './daytime.js';
import { runAll } from './later.js';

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
// 상자·정이십면체는 수만 번 만들어져서, 단위 모양을 한 번만 계산하고 배열을 복사해 크기만 곱한다(BoxGeometry 의 약 5배 빠름, 결과는 같음)
const UNIT = new Map();
function fromUnit(key, make, sx, sy, sz) {
  let u = UNIT.get(key); if (!u) UNIT.set(key, (u = make()));
  const g = new THREE.BufferGeometry(), p = new Float32Array(u.attributes.position.array); for (let i = 0; i < p.length; i += 3) { p[i] *= sx; p[i + 1] *= sy; p[i + 2] *= sz; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); for (const n of ['normal', 'uv']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(u.attributes[n].array), n === 'uv' ? 2 : 3));
  if (u.index) g.setIndex(u.index); for (const q of u.groups) g.addGroup(q.start, q.count, q.materialIndex); return g;
}
export const boxGeo = (w, h, d) => fromUnit('box', () => new THREE.BoxGeometry(1, 1, 1), w, h, d);
export const icoGeo = (r = 1, detail = 0) => fromUnit('ico' + detail, () => new THREE.IcosahedronGeometry(1, detail), r, r, r);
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
  const t = new THREE.CanvasTexture(c); t.anisotropy = Math.min(4, Q.aniso); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 늦게 그리는 캔버스 텍스처: 그리기(draw)는 처음 화면에 올릴 때(three 가 source.data 를 읽을 때) 하거나, 로딩이 끝난 뒤 남는 시간에
// drainLazy 가 조금씩 한다. 건물 안 벽지·간판처럼 들어올 때 안 보이는 텍스처 수백 장을 로딩 중에 그리지 않으려고.
const LAZY = [];
// 반복되는 무늬는 모두 로우폴리 조각으로(cut.js). draw.cut = true 인 것(planks·bricks·slabs 로 이미 조각으로 그린 것)은 그대로
export const cells = (w) => (w >= 512 ? 11 : w >= 256 ? 8 : 6);
export const surface = (draw) => (draw.cut ? draw : (x, w, h) => { draw(x, w, h); facet(x, w, h, cells(w)); });
export const cut = (f) => { f.cut = true; return f; };
// 반복 무늬 그림 대신 그 그림의 평균색 하나(Village 처럼 면은 단색). 재질을 만들 때 three-low.js 가 색으로 바꾸고 그림은 뺀다 → 건물 벽·바닥이 모두 한 재질로 합쳐진다.
// 비치는 그림(쇠사슬·물결)은 null: 부르는 쪽이 원래대로 그린다
const TN = 20; let toneX = null;
export function toneTex(w, h, draw) {
  if (!toneX) { const c = document.createElement('canvas'); c.width = c.height = TN; toneX = c.getContext('2d', { willReadFrequently: true }); }
  const x = toneX; x.save(); x.clearRect(0, 0, TN, TN); x.scale(TN / w, TN / h); draw(x, w, h); x.restore(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.setLineDash([]);
  const d = x.getImageData(0, 0, TN, TN).data, n = TN * TN, s = [0, 0, 0]; let a = 255;
  for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; if (d[i + 3] < a) a = d[i + 3]; }
  if (a < 200) return null;
  const t = new THREE.Texture(); t.userData.tone = s.map((v) => v / n / 255); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function lazyTex(w, h, draw) {
  const k = Q.touch && w * h >= 131072 ? 0.5 : 1; // 휴대폰: 큰 것은 절반 해상도(canvasTex 와 같은 방식). 텍스처 메모리 약 520MB 의 대부분이 건물 안이었다
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const t = new THREE.CanvasTexture(c); whenShown(t, c, () => { const x = c.getContext('2d'); if (k !== 1) x.scale(k, k); draw(x, w, h); }); return t;
}
// t 의 그림(paint)을 처음 GPU 에 올릴 때로 미룬다
export function whenShown(t, c, paint) {
  let todo = paint; const run = () => { if (todo) { const d = todo; todo = null; d(); } };
  Object.defineProperty(t.source, 'data', { configurable: true, get() { run(); return c; }, set() {} });
  LAZY.push([run, t]); return run;
}
// 남은 늦은 텍스처를 ms 안에서 그린다. renderer 를 주면 그린 김에 GPU 로도 올린다(initTexture): 건물에 처음 들어갈 때
// 수십 장이 한꺼번에 올라가며 멈추던 것을, 한가한 프레임에 한 장씩 나눠서
// 안 움직이는 실내 묶음(aquarium.js flatten 결과, userData.flat)과 그 위 묶음들의 행렬을 굳힌다. three 는 위쪽이 자동 갱신이면 아래 전부를 매 프레임 다시 곱한다
export function freezeFlat(scene) {
  scene.traverse((o) => { if (!o.userData.flat) return; for (let g = o; g && g !== scene; g = g.parent) if (g.matrixAutoUpdate) { g.updateMatrix(); g.matrixAutoUpdate = false; } });
  scene.updateMatrixWorld(true);
}
export function drainLazy(ms = 4, renderer = null) {
  const t0 = performance.now();
  while (LAZY.length && performance.now() - t0 < ms) { const [run, t] = LAZY.pop(); run(); if (renderer) try { renderer.initTexture(t); } catch {} }
  return LAZY.length;
}

// 캔버스로 그린 바닥 텍스처(평면 메시용)
// 휴대폰: 큰 텍스처(256×256 이상)는 캔버스를 절반 크기로 만들고 좌표계만 0.5배로 줄여 같은 그림을 그린다(그리기·GPU 업로드 1/4).
// 그리는 함수는 원래 w·h 를 그대로 받으므로 고칠 필요 없음(픽셀 데이터 getImageData 를 쓰는 그림은 여기로 넘기지 말 것)
export function canvasTex(w, h, draw, { repeat = null, aniso = 8, lazy = false, raw = false } = {}) { // lazy: 처음 화면에 올릴 때 그린다(lazyTex 와 같음), raw: 반복해도 그림 그대로
  if ((repeat || draw.pat) && !raw) { const t = toneTex(w, h, draw); if (t) return t; }
  const k = Q.touch && w * h >= 65536 ? 0.5 : 1;
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const paint = () => { const ctx = c.getContext('2d'); if (k !== 1) ctx.scale(k, k); draw(ctx, w, h); if (repeat && !raw && !draw.cut) facet(ctx, w, h, cells(w)); };
  if (!lazy) paint();
  const t = new THREE.CanvasTexture(c); if (lazy) whenShown(t, c, paint); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(aniso, Q.aniso);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

// 발밑 그림자 원판(하 단계, 실그림자 대신): 가운데 진하고 가장자리로 사라지는 원 텍스처
let blobTex = null;
export function blobTexture() {
  return (blobTex ||= canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }, { aniso: 1 }));
}
let blobMat = null;
export function blobMesh(r = 0.42) {
  blobMat ||= new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), blobMat); m.renderOrder = 1; m.position.y = 0.025; return m;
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
// 휴대폰은 칸을 크게(그리기 호출이 GPU 보다 먼저 막힌다)
const CELL = Q.touch ? 64 : 40;
// 무늬 없는 단색 MeshStandard 재질은 색을 정점 색으로 옮기고 거칠기·금속감·면 음영·면 방향이 같은 것끼리 한 재질로 합친다
// (재질 수백 개 × 칸 → 그리기 호출이 크게 준다). 나중에 색을 바꾸는 재질은 userData.keep = true 로 빼 둔다
const PLAIN = new Map();
// vc = true: 정점 색이 있는 단색도 받고(실내 flatten), 나중에 켜질 수 있는 발광색 재질은 세기가 0이어도 뺀다
export const plainKey = (m, vc = false) => {
  if (!m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.map || (m.vertexColors && !vc) || m.transparent || m.alphaTest || m.userData.keep || m.normalMap || m.roughnessMap || m.aoMap || m.lightMap || m.alphaMap) return null;
  if (m.emissive.getHex() !== 0 && (!m.emissiveIntensity || m.emissiveIntensity > 0.6 || m.emissiveMap)) return null; // 은은한 발광(0.6 이하)은 색에 더해 단색으로 친다(tone). 나중에 밝기를 바꾸는 재질은 userData.keep
  if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile || m.envMapIntensity !== 1 || !m.depthWrite || m.polygonOffset || !m.fog || !m.toneMapped) return null;
  // 거칠기 4단계·금속 3단계로 묶는다(예전 20단계씩 → 단색 묶음이 60여 종이라 칸마다 그리기 호출이 많았다)
  if (Q.lambert) return `P|${m.side}`; // Lambert 는 거칠기·금속감을 쓰지 않는다(그림이 같다): 단색은 모두 한 묶음
  return `P${Math.round(m.roughness * RQ)}|${Math.round(m.metalness * MQ)}|${m.flatShading ? 1 : 0}|${m.side}`;
};
export const toned = (m) => (m.emissive?.getHex() ? m.color.clone().add(TMPE.copy(m.emissive).multiplyScalar(m.emissiveIntensity * 0.7)) : m.color), TMPE = new THREE.Color();
const RQ = 4, MQ = 2;
export const plainMat = (k, m) => { let p = PLAIN.get(k); if (!p) PLAIN.set(k, (p = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: Math.round(m.roughness * RQ) / RQ, metalness: Math.round(m.metalness * MQ) / MQ, flatShading: Q.lambert || m.flatShading, side: m.side }))); return p; };
// 합치고 난 원본 메시가 들고 있을 빈 지오메트리(원본 정점 배열을 놓아 메모리를 비운다. 메시·변환은 그대로 남아 위치 계산은 그대로)
export const EMPTY_GEO = new THREE.BufferGeometry();
// 단색 재질의 색을 정점 색으로. 이미 정점 색이 있으면 곱한다. uv 는 쓸 곳이 없으니 뺀다
export function tint(geo, color, vc = false) {
  const n = geo.attributes.position.count, old = vc ? geo.attributes.color : null, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = color.r * (old ? old.getX(i) : 1); a[i * 3 + 1] = color.g * (old ? old.getY(i) : 1); a[i * 3 + 2] = color.b * (old ? old.getZ(i) : 1); }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo;
}
// 정점 줄이기(meshoptimizer 가 권하는 형식): 위치 Int16·노멀 Int8·색 Uint16(8비트 선형은 어두운 색이 틀어짐, 모두 4바이트 배수로 맞춤), uv 는 0~1 안이면 Uint16.
// 위치는 상자 가운데·가장 긴 변 절반으로 나눠 담고 메시 행렬(이동 + 균일 배율)로 되돌린다: 64m 칸이면 오차 약 1mm.
// 휴대폰만. 셰이더가 position 을 직접 쓰는 재질(나무·잔디·물)과 아주 넓은 바닥은 그대로 둔다. 정점 44 → 20바이트로 준다(GPU 메모리·타일 분류가 가벼워짐)
// (src - c) × k 를 반올림해 4칸짜리 줄로. 정점 수십만 개라 콜백 없이 바로 돈다
const pack4 = (A, n, src, k, cx = 0, cy = 0, cz = 0) => {
  const out = new A(n * 4), o = A === Uint16Array ? 0.5 : 0; // 부호 있는 쪽은 Math.round, 색(0~65535)은 버림 + 0.5
  if (o) for (let i = 0, s = 0, d = 0; i < n; i++, s += 3, d += 4) { out[d] = src[s] * k + o; out[d + 1] = src[s + 1] * k + o; out[d + 2] = src[s + 2] * k + o; }
  else for (let i = 0, s = 0, d = 0; i < n; i++, s += 3, d += 4) { out[d] = Math.round((src[s] - cx) * k); out[d + 1] = Math.round((src[s + 1] - cy) * k); out[d + 2] = Math.round((src[s + 2] - cz) * k); }
  return new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(out, 4), 3, 0, true);
};
// 상자·구를 배열에서 바로(three 의 것은 정점마다 함수 여러 번)
function bounds(g) {
  const a = g.attributes.position.array; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < a.length; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const c = g.boundingBox.getCenter(new THREE.Vector3()); let m = 0;
  for (let i = 0; i < a.length; i += 3) { const x = a[i] - c.x, y = a[i + 1] - c.y, z = a[i + 2] - c.z, d = x * x + y * y + z * z; if (d > m) m = d; }
  g.boundingSphere = new THREE.Sphere(c, Math.sqrt(m));
}
export function quantize(mesh) {
  const g = mesh.geometry, m = mesh.material;
  if (!Q.touch || g.userData.packed || !m || Array.isArray(m) || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false;
  const p = g.attributes.position; if (!p || p.isInterleavedBufferAttribute || !(p.array instanceof Float32Array) || p.array.length !== p.count * 3 || p.array.length <= 3) return false;
  if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere();
  if (g.boundingSphere.radius > 70) return false;
  const b = g.boundingBox, c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()), s = Math.max(h.x, h.y, h.z) / 2 || 1, n = p.count;
  g.setAttribute('position', pack4(Int16Array, n, p.array, 32767 / s, c.x, c.y, c.z));
  const N = g.attributes.normal; if (N && N.array instanceof Float32Array && !N.isInterleavedBufferAttribute) g.setAttribute('normal', pack4(Int8Array, n, N.array, 127));
  const K = g.attributes.color; if (K && K.itemSize === 3 && K.array instanceof Float32Array && !K.isInterleavedBufferAttribute) {
    let ok = true; for (let i = 0; i < K.array.length && ok; i++) if (K.array[i] > 1 || K.array[i] < 0) ok = false; // 1 넘는 색(밝은 정점)은 담을 수 없다
    if (ok) g.setAttribute('color', pack4(Uint16Array, n, K.array, 65535));
  }
  const U = g.attributes.uv; if (U && U.array instanceof Float32Array && !U.isInterleavedBufferAttribute) {
    let lo = 0, hi = 1; for (let i = 0; i < U.array.length; i++) { const v = U.array[i]; if (v < lo) lo = v; else if (v > hi) hi = v; }
    if (lo >= 0 && hi <= 1) { const a = new Uint16Array(n * 2); for (let i = 0; i < a.length; i++) a[i] = Math.round(U.array[i] * 65535); g.setAttribute('uv', new THREE.BufferAttribute(a, 2, true)); }
  }
  g.boundingSphere = new THREE.Sphere(g.boundingSphere.center.clone().sub(c).divideScalar(s), g.boundingSphere.radius / s);
  g.boundingBox = new THREE.Box3(b.min.clone().sub(c).divideScalar(s), b.max.clone().sub(c).divideScalar(s));
  g.userData.packed = true;
  const back = new THREE.Matrix4().makeScale(s, s, s).setPosition(c);
  if (mesh.matrixAutoUpdate) mesh.updateMatrix(); mesh.matrix.multiply(back); mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale); mesh.matrixWorldNeedsUpdate = true;
  return true;
}
const IDENT = new THREE.Matrix4();
EMPTY_GEO.boundingSphere = new THREE.Sphere(); EMPTY_GEO.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3());
// 휴대폰: 합친 정적 메시는 GPU 에 올린 뒤 JS 쪽 정점 배열을 버린다(수백 MB). 컨텍스트가 끊기면 main.js 가 다시 불러온다.
const DROP_CPU = Q.touch;
export function dropCpu(geo, mesh = null) {
  if (!DROP_CPU || !geo) return;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  if (!geo.boundingBox) geo.computeBoundingBox();
  const free = function () { this.array = this.array instanceof Float32Array ? new Float32Array(this.itemSize) : new this.array.constructor(this.itemSize); };
  const drop = () => {
    for (const a of Object.values(geo.attributes)) if (a.isInterleavedBufferAttribute) a.data.onUpload(function () { this.array = new this.array.constructor(4); }); else a.onUpload(free);
    if (geo.index) geo.index.onUpload(free);
  };
  drop(); dropQ.set(geo, { mesh, drop });
}
// 아직 화면에 안 나온(먼 칸·숨긴 실내) 메시도 지금 GPU 에 올려 JS 배열을 바로 놓는다: 같은 지오메트리를 쓰는 대역 메시를 1×1 타깃에 한 번 그린다
let upM = null, upT = null;
const dropQ = new Map(); // 지오메트리 → { mesh: 나중에 quantize 할 메시(실내 flatten 결과), drop }
// max = 이번에 올릴 정점 자료의 한도(바이트). 남은 개수를 돌려준다(입장한 뒤에는 조금씩 여러 프레임에 나눠 부른다)
export function uploadDropped(renderer, camera, max = Infinity) {
  if (!dropQ.size) return 0;
  const tmp = new THREE.Scene(), m = (upM ||= new THREE.MeshBasicMaterial()), rt = (upT ||= new THREE.WebGLRenderTarget(1, 1)); // 셰이더를 다시 만들지 않게 계속 씀
  let sum = 0;
  for (const [g, { mesh, drop }] of dropQ) { if (sum >= max) break; dropQ.delete(g); if (g.attributes.position.array.length <= 4) continue; sum += g.attributes.position.count * 24; if (mesh && mesh.geometry === g && quantize(mesh)) drop(); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; tmp.add(o); }
  const prev = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  try { renderer.setRenderTarget(rt); renderer.render(tmp, camera); } catch (e) { console.warn('world upload', e); }
  renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = sh; return dropQ.size;
}
// 여러 메시를 한 덩어리로: 최종 배열을 처음부터 제 크기로 잡고 변환한 값을 바로 써 넣는다(예전: 메시마다 복사 → 변환 → 합치며 또 복사라 로딩의 큰 몫이었다).
// list = [{ g: 원본 지오메트리(건드리지 않음), m: 변환 행렬, c: 정점 색으로 옮길 단색 또는 null, v: 이 메시의 정점 색을 곱할지(기본 vc) }], uv = uv 를 넣을지, vc = 원래 정점 색을 쓸지. 인덱스는 살리고 나무 번호(aTree)는 없는 쪽에 0
const rawArr = (a) => { if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute) return a.array; const k = a.itemSize, o = new Float32Array(a.count * k), get = ['getX', 'getY', 'getZ', 'getW']; for (let i = 0; i < a.count; i++) for (let j = 0; j < k; j++) o[i * k + j] = a[get[j]](i); return o; };
const NM = new THREE.Matrix3();
// 합치기 전에 덜어 내기(무늬 없는 단색 묶음만): 손톱만 한 조각은 버리고, 작은 공·기둥은 크기에 맞는 면 수의 단위 모양으로 바꿔 끼운다
const SHAPE = {}; const unit = (k, f) => (SHAPE[k] ??= (() => { const g = f(); g.computeBoundingBox(); return g; })());
const SWAP = new THREE.Matrix4(), SC = new THREE.Vector3(), CE = new THREE.Vector3();
export function slim(list) {
  const out = [];
  for (const q of list) {
    const { g, m } = q; if (g.attributes.aTree) { out.push(q); continue; }
    if (!g.boundingBox) g.computeBoundingBox(); const e = m.elements, b = g.boundingBox; b.getSize(SC);
    const a = Math.hypot(e[0], e[1], e[2]) * SC.x, c = Math.hypot(e[4], e[5], e[6]) * SC.y, d = Math.hypot(e[8], e[9], e[10]) * SC.z, hi = Math.max(a, c, d), lo = Math.min(a, c, d), md = a + c + d - hi - lo;
    if (hi < 0.055 || (md < 0.02 && hi < 1)) continue;
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3; let u = null;
    if (g.type === 'SphereGeometry' && g.parameters.phiLength > 6.28 && g.parameters.thetaLength > 3.14 && !g.attributes.color) { if (hi < 0.16 && n > 8) u = unit('o', () => new THREE.OctahedronGeometry(0.62)); else if (hi < 0.5 && n > 20) u = unit('i', () => new THREE.IcosahedronGeometry(0.53, 0)); }
    else if (g.type === 'CylinderGeometry' && g.parameters.thetaLength > 6.28 && !g.parameters.openEnded && Math.max(a, d) < 0.14 && n > 8) u = Math.max(a, d) * 6 < c ? unit('p', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true)) : n > 16 ? unit('c', () => new THREE.CylinderGeometry(0.5, 0.5, 1, 4)) : null;
    if (!u) { out.push(q); continue; }
    b.getCenter(CE); SC.set(Math.max(SC.x, 1e-4), Math.max(SC.y, 1e-4), Math.max(SC.z, 1e-4));
    out.push({ ...q, g: u, m: new THREE.Matrix4().copy(m).multiply(SWAP.makeScale(SC.x, SC.y, SC.z).setPosition(CE.x, CE.y, CE.z)) });
  }
  return out;
}
export const fuse = (list, o) => mergeAll(list.some((x) => x.c) ? slim(list) : list, o);
function mergeAll(list, { uv = !list.some((x) => x.c), vc = false } = {}) {
  let n = 0, t = 0, tree = false, cs = 3; const plain = list.some((x) => x.c);
  for (const { g } of list) { const c = g.attributes.position.count; n += c; t += g.index ? g.index.count : c; if (g.attributes.aTree) tree = true; if (vc && g.attributes.color) cs = Math.max(cs, g.attributes.color.itemSize); }
  if (!n) return null;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = uv ? new Float32Array(n * 2) : null, C = plain || vc ? new Float32Array(n * cs) : null, T = tree ? new Float32Array(n) : null, I = n > 65535 ? new Uint32Array(t) : new Uint16Array(t);
  let v = 0, k = 0;
  for (const { g, m, c, v: ovc = vc } of list) {
    const a = g.attributes, cnt = a.position.count, p = rawArr(a.position), e = m.elements, mirror = m.determinant() < 0; let nr = a.normal;
    if (!nr) { const q = new THREE.BufferGeometry(); q.setAttribute('position', a.position); if (g.index) q.setIndex(g.index); q.computeVertexNormals(); nr = q.attributes.normal; }
    const q = rawArr(nr), f = NM.getNormalMatrix(m).elements;
    for (let i = 0, s = 0, d = v * 3; i < cnt; i++, s += 3, d += 3) {
      const x = p[s], y = p[s + 1], z = p[s + 2], a1 = q[s], b1 = q[s + 1], c1 = q[s + 2];
      P[d] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[d + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[d + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = f[0] * a1 + f[3] * b1 + f[6] * c1, ny = f[1] * a1 + f[4] * b1 + f[7] * c1, nz = f[2] * a1 + f[5] * b1 + f[8] * c1, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      N[d] = nx * l; N[d + 1] = ny * l; N[d + 2] = nz * l;
    }
    if (U && a.uv) U.set(rawArr(a.uv), v * 2);
    if (T && a.aTree) T.set(rawArr(a.aTree), v);
    if (C) {
      const o = ovc && a.color ? rawArr(a.color) : null, os = o ? a.color.itemSize : 0, R = c ? c.r : 1, G = c ? c.g : 1, B = c ? c.b : 1;
      for (let i = 0, d = v * cs; i < cnt; i++, d += cs) { C[d] = R * (o ? o[i * os] : 1); C[d + 1] = G * (o ? o[i * os + 1] : 1); C[d + 2] = B * (o ? o[i * os + 2] : 1); if (cs === 4) C[d + 3] = os === 4 ? o[i * 4 + 3] : 1; }
    }
    // 거울(음수 배율)이면 삼각형 방향을 뒤집어 둔다(합치면 three 가 더 이상 보정하지 않는다)
    const ix = g.index ? g.index.array : null, tn = ix ? g.index.count : cnt, k0 = k;
    if (ix) for (let i = 0; i < tn; i++) I[k++] = ix[i] + v; else for (let i = 0; i < tn; i++) I[k++] = i + v;
    if (mirror) for (let i = k0; i + 2 < k; i += 3) { const w = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = w; }
    v += cnt;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (U) out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); if (C) out.setAttribute('color', new THREE.BufferAttribute(C, cs)); if (T) out.setAttribute('aTree', new THREE.BufferAttribute(T, 1));
  out.setIndex(new THREE.BufferAttribute(I, 1)); bounds(out); return out;
}
export const bake = (root, scene) => runAll(bakeSteps(root, scene));
// 나눠 하기(later.js runSliced): 덩어리 하나를 합칠 때마다 쉰다
// 재질이 여럿인 상자(간판·스피커)는 재질마다 나눠 둔다: 한 상자가 여섯 번 그려지던 것
function explode(o) {
  const g = o.geometry.index ? o.geometry : null, by = new Map(); if (!g || !g.groups.length) return;
  for (const q of g.groups) { const m = o.material[q.materialIndex]; if (!by.has(m)) by.set(m, []); by.get(m).push(...g.index.array.subarray(q.start, q.start + q.count)); }
  for (const [m, ix] of by) { const s = new THREE.BufferGeometry(); for (const k in g.attributes) s.setAttribute(k, g.attributes[k]); s.setIndex(ix); const c = new THREE.Mesh(s, m); c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.renderOrder = o.renderOrder; o.add(c); }
  o.geometry = EMPTY_GEO; o.material = [...by.keys()][0];
}
export function* bakeSteps(root, scene) {
  { const l = []; root.traverse((o) => { if (o.isMesh && Array.isArray(o.material)) l.push(o); }); l.forEach(explode); }
  root.updateMatrixWorld(true); yield;
  const groups = new Map(); const keep = []; const used = [];
  const all = []; root.traverse((o) => { if (o !== root) all.push(o); }); let nn = 0;
  next: for (const o of all) {
    if (++nn % 200 === 0) yield;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.name && p.name.startsWith('live') || keep.includes(p)) continue next;
    if (o.name && o.name.startsWith('live')) { keep.push(o); continue; }
    if (o.isInstancedMesh && o.userData.still && !o.userData.far && plainKey(o.material, true)) { // 안 움직이는 단색 인스턴스(가스등·울타리): 따로 그리면 재질마다 한 번씩이라, 낱개를 칸에 나눠 같이 합친다
      const pk = plainKey(o.material, true), A = o.instanceMatrix.array, IC = o.instanceColor?.array;
      for (let i = 0; i < o.count; i++) {
        const m = new THREE.Matrix4().fromArray(A, i * 16).premultiply(o.matrixWorld), key = pk + ':' + Math.floor(m.elements[12] / 56) + ',' + Math.floor(m.elements[14] / 56);
        let g = groups.get(key); if (!g) groups.set(key, (g = { m: plainMat(pk, o.material), cast: false, list: [], plain: true })); g.cast ||= o.castShadow;
        g.list.push({ g: o.geometry, m, c: IC ? toned(o.material).clone().multiply(TMPC.fromArray(IC, i * 3)) : toned(o.material), v: o.material.vertexColors });
      }
      o.userData.melted = true; o.visible = false; continue;
    }
    if (o.isInstancedMesh || o.isPoints || o.isLine || o.isSprite || (o.isMesh && Array.isArray(o.material))) { keep.push(o); continue; }
    if (!o.isMesh || o.geometry === EMPTY_GEO) continue;
    // 공간 칸(CELL m)마다 따로 합쳐서 화면 밖·그림자 범위 밖 칸은 통째로 건너뛴다(프러스텀 컬링)
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const pk = plainKey(o.material, true); // 'b' = 큰 물체(반지름 14m 넘음)는 따로: 작은 것과 합치면 덩어리의 경계가 커져 늘 화면에 걸린다
    const cell = pk && Q.lambert ? 56 : CELL; // 단색 묶음은 정점이 많아 칸을 잘게(안 보이는 쪽을 더 건너뛴다)
    const key = (pk || o.material.uuid) + (!pk && o.castShadow && Q.shadow ? 'c' : '') + (o.material.transparent ? 't' : '') + (o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 14 ? 'b' : '') + ':' + Math.floor(c.x / cell) + ',' + Math.floor(c.z / cell);
    let g = groups.get(key); if (!g) groups.set(key, (g = { m: pk ? plainMat(pk, o.material) : o.material, cast: o.castShadow, list: [], plain: !!pk })); g.cast ||= o.castShadow;
    g.list.push({ g: o.geometry, m: o.matrixWorld, c: pk ? toned(o.material) : null, v: o.material.vertexColors }); used.push(o);
  }
  const out = new THREE.Group(); out.name = 'baked';
  for (const g of groups.values()) {
    const merged = fuse(g.list, { uv: !g.plain, vc: g.m.vertexColors && !g.plain }); if (!merged) continue;
    const m = new THREE.Mesh(merged, g.m); m.castShadow = g.cast; m.receiveShadow = true; m.matrixAutoUpdate = false;
    m.userData.cell = merged.boundingSphere.clone(); // 칸 스트리밍(stream)·앞뒤 정렬용 중심·반지름(세계 좌표)
    quantize(m); out.add(m); dropCpu(merged);
    g.list.length = 0; yield;
  }
  for (const o of all) if (o.userData.melted) { o.parent?.remove(o); o.dispose(); }
  for (const o of used) { dropQ.delete(o.geometry); o.geometry = EMPTY_GEO; } // 합쳐 사라진 것(예: flatten 결과)은 올리지 않는다
  for (const o of keep) { const wp = new THREE.Matrix4().copy(o.matrixWorld); o.parent.remove(o); wp.decompose(o.position, o.quaternion, o.scale); out.add(o); if (o.userData.still) splitStill(o); }
  // 원본 메시 수만 개를 루트에서 떼어 GC 가 치우게 한다(힙 객체 수가 줄어 GC 멈춤이 짧아짐). 루트는 원점이라 다른 코드가 붙잡고 있는 조각은 떼어 내도 월드 위치가 그대로다
  if (root.matrixWorld.equals(IDENT)) for (const c of [...root.children]) root.remove(c);
  scene.add(out);
  out.updateMatrixWorld(true); out.matrixAutoUpdate = false; // 합친 것은 안 움직인다: 매 프레임 행렬 계산에서 뺀다
  for (const c of out.children) if (c.userData.cell) c.matrixWorldAutoUpdate = false;
  return out;
}

// 넓게 퍼진 '안 움직이는' 묶음(울타리 살·선로·받침)을 칸으로 쪼갠다: 한 덩어리면 등 뒤·안개 너머까지 늘 다 그리게 된다.
// 만든 곳에서 userData.still = true. 정점 배열은 함께 쓰므로 메모리는 그대로. far = 이 거리까지는 보임(선로처럼 큰 것은 안개 끝까지)
export function splitStill(o, cell = CELL) {
  const par = o.parent; if (!par) return [];
  o.updateWorldMatrix(true, false);
  const g = o.geometry, far = o.userData.far || 0, by = new Map(), v = new THREE.Vector3(), out = [];
  const put = (i) => { const k = Math.floor(v.x / cell) + ',' + Math.floor(v.z / cell); let a = by.get(k); if (!a) by.set(k, (a = [])); a.push(i); };
  if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { const e = o.instanceMatrix.array, j = i * 16; v.set(e[j + 12], e[j + 13], e[j + 14]).applyMatrix4(o.matrixWorld); put(i); } }
  else { if (!g.index) return []; const ix = g.index.array, p = g.attributes.position; for (let t = 0; t < ix.length; t += 3) { v.fromBufferAttribute(p, ix[t]).applyMatrix4(o.matrixWorld); put(t); } }
  for (const list of by.values()) {
    let m;
    if (o.isInstancedMesh) {
      m = new THREE.InstancedMesh(g, o.material, list.length);
      list.forEach((i, k) => { m.instanceMatrix.array.set(o.instanceMatrix.array.subarray(i * 16, i * 16 + 16), k * 16); });
      if (o.instanceColor) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); list.forEach((i, k) => m.instanceColor.array.set(o.instanceColor.array.subarray(i * 3, i * 3 + 3), k * 3)); }
      m.computeBoundingSphere(); m.userData.cell = m.boundingSphere.clone();
    } else {
      const src = g.index.array, ix = new src.constructor(list.length * 3), sub = new THREE.BufferGeometry(), box = new THREE.Box3();
      list.forEach((t, k) => { for (let q = 0; q < 3; q++) { const i = src[t + q]; ix[k * 3 + q] = i; box.expandByPoint(v.fromBufferAttribute(g.attributes.position, i)); } });
      for (const [n, a] of Object.entries(g.attributes)) sub.setAttribute(n, a);
      sub.setIndex(new THREE.BufferAttribute(ix, 1)); sub.boundingBox = box; sub.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      m = new THREE.Mesh(sub, o.material); m.userData.cell = sub.boundingSphere.clone();
    }
    m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.updateMatrix(); m.matrixAutoUpdate = false;
    m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.name = o.name; m.renderOrder = o.renderOrder; m.userData.far = far; m.userData.noCull = true;
    m.userData.cell.applyMatrix4(o.matrixWorld); par.add(m); out.push(m);
  }
  par.remove(o); if (o.isInstancedMesh) o.dispose();
  return out;
}
// 장면에 바로 올라온 것(bake 를 거치지 않는 놀이공원 선로 등)도 같은 방식으로
// 단색은 칸마다 한 덩어리로 합친다(레일·침목·받침·난간이 저마다 재질이라 칸마다 대여섯 번씩 그리던 것 → 한 번)
export function* splitAllStill(root) {
  const l = [], by = new Map(), C = 40, v = new THREE.Vector3(); root.traverse((o) => { if (o.userData.still) l.push(o); }); root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  for (const o of l) {
    o.userData.still = false; const pk = plainKey(o.material, true); if (!pk || !(o.isInstancedMesh || o.geometry.index)) { splitStill(o); yield; continue; }
    const far = o.userData.far || 0, at = (x, z) => { const k = pk + ':' + far + ':' + Math.floor(x / C) + ',' + Math.floor(z / C); let g = by.get(k); if (!g) by.set(k, (g = { m: plainMat(pk, o.material), far, cast: false, list: [] })); g.cast ||= o.castShadow; return g.list; };
    if (o.isInstancedMesh) { const A = o.instanceMatrix.array, IC = o.instanceColor?.array; for (let i = 0; i < o.count; i++) { const m = new THREE.Matrix4().fromArray(A, i * 16).premultiply(o.matrixWorld); if (m.determinant() === 0) continue; at(m.elements[12], m.elements[14]).push({ g: o.geometry, m: m.premultiply(inv), c: IC ? toned(o.material).clone().multiply(TMPC.fromArray(IC, i * 3)) : toned(o.material), v: o.material.vertexColors }); } }
    else {
      const g = o.geometry, ix = g.index.array, p = g.attributes.position, parts = new Map(), M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      for (let t = 0; t < ix.length; t += 3) { v.fromBufferAttribute(p, ix[t]).applyMatrix4(o.matrixWorld); const list = at(v.x, v.z); let q = parts.get(list); if (!q) parts.set(list, (q = { map: new Map(), ix: [] })); for (let k = 0; k < 3; k++) { let n = q.map.get(ix[t + k]); if (n === undefined) q.map.set(ix[t + k], (n = q.map.size)); q.ix.push(n); } }
      for (const [list, q] of parts) { const sub = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const a = g.attributes[k]; if (!a) continue; const s = a.itemSize, d = new Float32Array(q.map.size * s); for (const [from, to] of q.map) for (let j = 0; j < s; j++) d[to * s + j] = a.array[from * s + j]; sub.setAttribute(k, new THREE.BufferAttribute(d, s)); } sub.setIndex(q.ix); list.push({ g: sub, m: M, c: toned(o.material), v: o.material.vertexColors }); }
    }
    o.parent.remove(o); if (o.isInstancedMesh) o.dispose(); yield;
  }
  for (const q of by.values()) {
    const geo = fuse(q.list, { uv: false }); if (!geo) continue; const m = new THREE.Mesh(geo, q.m); m.castShadow = q.cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'live-still'; m.userData.far = q.far; m.userData.noCull = true;
    m.userData.cell = geo.boundingSphere.clone().applyMatrix4(root.matrixWorld); root.add(m); q.list.length = 0; yield;
  }
}
const TMPC = new THREE.Color();
// 작은 움직이는 것(나비·벌)의 부품을 단색 한 메시로. keep 에 든 묶음(따로 움직이는 날개)은 건너뛴다
export const meltKids = (...gs) => { for (const g of gs) { const m = melt(g); if (m.geometry) g.add(m); } };
export function melt(root, keep = []) {
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), list = [], gone = [];
  const go = (o) => { if (keep.includes(o)) return; if (o.isMesh && plainKey(o.material, true)) { list.push({ g: o.geometry, m: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), c: toned(o.material), v: o.material.vertexColors }); gone.push(o); } for (const c of o.children) go(c); };
  go(root); for (const o of gone) if (o !== root) o.parent.remove(o);
  const g = mergeAll(list); if (!g) return {}; return new THREE.Mesh(g, MELT);
}
const MELT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });


// 불투명한 것을 앞에서 뒤로 그린다: 앞 것이 먼저 깊이를 채우면 뒤에 가려진 픽셀은 색 계산을 건너뛴다(겹쳐 칠하기 줄이기).
// three 기본은 재질 번호순이고, 합친 칸은 모두 원점에 있어 거리가 같았다. 12m 띠 안에서는 재질순(상태 바꿈을 줄임), 넓은 바닥은 맨 뒤
export function sortFrontToBack(renderer, camera) {
  const e = camera.matrixWorld.elements;
  const dist = (it) => {
    const o = it.object, c = o.userData.cell;
    if (c) return c.radius > 70 ? 1e4 : Math.max(0, Math.hypot(c.center.x - e[12], c.center.y - e[13], c.center.z - e[14]) - c.radius);
    const m = o.matrixWorld.elements; return Math.hypot(m[12] - e[12], m[13] - e[13], m[14] - e[14]);
  };
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || Math.floor(dist(a) / 12) - Math.floor(dist(b) / 12) || a.material.id - b.material.id || a.id - b.id);
}

// 칸(청크) 스트리밍: 내 위치에서 view(m) 안에 걸친 칸만 그린다(그림자 패스도 같이 줄어든다).
// 합친 정적 메시만 다룬다(따로 남긴 부품은 각자 visible 을 켜고 끄므로 건드리지 않는다). 반지름이 아주 큰 메시(바닥 판)는 늘 보인다. view 0 = 전부.
export function stream(groups, view) {
  const list = [];
  const addG = (g) => g.traverse((o) => { const c = o.userData.cell; if (c && c.radius < 70) list.push({ o, x: c.center.x, z: c.center.z, r: c.radius, far: o.userData.far || (c.center.y > 20 ? view * 1.7 : 0) }); }); // 높이 있는 칸(돔·종탑·지붕)은 더 멀리서도: 조각만 남아 떠 보이지 않게
  for (const g of groups) addG(g);
  let all = false, lx = 0, lz = 0;
  const api = {
    count: list.length, shown: list.length,
    // 나중에 합친 묶음(로비 동안 지은 건물)을 더한다
    add(g) { addG(g); api.count = list.length; api.update(lx, lz); },
    update(x, z) {
      lx = x; lz = z;
      if (!view || all) return;
      view = Q.view; // 자동 화질(main.js)이 보는 거리를 줄이고 늘린다
      let n = 0;
      for (const e of list) { const on = Math.hypot(e.x - x, e.z - z) - e.r < Math.max(view, e.far); if (e.o.visible !== on) e.o.visible = on; n += on; }
      api.shown = n;
    },
    // 미니맵 사진처럼 전체가 필요할 때 잠깐 모두 켠다
    all(on) { all = on; if (on) for (const e of list) e.o.visible = true; else api.update(lx, lz); },
  };
  return api;
}

// 하 단계: MeshStandard → MeshLambert(픽셀마다 PBR 계산을 하지 않는다). 셰이더를 고친 재질도 그 코드를 그대로 옮긴다.
const lamb = new WeakMap();
const STOCK = THREE.Material.prototype.onBeforeCompile;
const toLambert = (m) => {
  if (!m || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m;
  let l = lamb.get(m);
  if (!l) { // 셰이더 종류가 적을수록 첫 화면이 빨리 뜬다: 모두 각진 면(flat), 발광 그림(emissiveMap)은 쓰지 않는다 — 환한 간판은 빛 계산 없이 그림 그대로, 은은한 것은 색만 조금 밝게
    const E = m.emissiveMap && m.map, sign = E && m.emissiveIntensity >= 0.3 && m.onBeforeCompile === STOCK;
    l = new (sign ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ vertexColors: m.vertexColors, side: m.side, fog: m.fog, alphaTest: m.alphaTest, wireframe: m.wireframe,
      depthWrite: m.depthWrite, depthTest: m.depthTest, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits, blending: m.blending });
    l.name = m.name; l.userData = m.userData; l.color = m.color; // 같은 Color 객체를 써서 밤 창문·불빛 색 바꾸기가 그대로 보인다
    const keys = ['map', 'opacity', 'transparent', 'visible', 'alphaMap'];
    if (!sign) { l.flatShading = true; if (E) l.color = m.color.clone().multiplyScalar(1 + m.emissiveIntensity * 0.6); else { l.emissive = m.emissive; keys.push('emissiveIntensity'); } }
    for (const k of keys) Object.defineProperty(l, k, { get: () => m[k], set: (v) => { m[k] = v; }, configurable: true });
    if (m.onBeforeCompile !== STOCK) { l.onBeforeCompile = m.onBeforeCompile; l.customProgramCacheKey = m.customProgramCacheKey; }
    lamb.set(m, l);
  }
  return l;
};
export function lambertize(root) {
  root.traverse((o) => {
    if (!o.material || o.isPoints || o.isSprite || o.isLine) return;
    if (Array.isArray(o.material)) o.material = o.material.map(toLambert); else o.material = toLambert(o.material);
  });
}

// 그림자: 안 움직이는 것(합친 칸 userData.cell)은 해·상자가 옮겨 갈 때만 그려 두고(kept), 매 프레임은 그 사본에 움직이는 것만 더한다(Village play/gfx.ts makeShade 와 같은 방식)
function makeShade(renderer, sun) {
  const sm = renderer.shadowMap, gl = renderer.getContext(), sh = sun.shadow, draw = sm.render, clear = renderer.clear, still = new Set(); let kept = null, live = null, stale = true, n = 0;
  const fbo = (t) => renderer.properties.get(t).__webglFramebuffer, root = new THREE.Object3D();
  sm.render = (lights, scene, cam) => {
    if (!sm.enabled || lights.length !== 1 || lights[0] !== sun || (!sm.autoUpdate && !sm.needsUpdate)) { draw.call(sm, lights, scene, cam); return; }
    if (stale || !kept) { stale = false; n++; root.children = [...still]; sh.map = kept; for (const o of still) o.castShadow = true; try { draw.call(sm, lights, root, cam); } finally { for (const o of still) o.castShadow = false; } kept = sh.map; root.children = []; sm.needsUpdate = true; }
    sh.map = live;
    renderer.clear = (...a) => { const to = sh.map; if (renderer.getRenderTarget() !== to) { clear.apply(renderer, a); return; } gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(kept)); gl.blitFramebuffer(0, 0, to.width, to.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo(to)); };
    try { draw.call(sm, lights, scene, cam); } finally { renderer.clear = clear; live = sh.map; }
  };
  return { get redrawn() { return n; }, stale() { stale = true; }, add(g) { g.traverse((o) => { if (o.userData.cell && o.castShadow) { still.add(o); o.castShadow = false; } }); stale = true; } };
}
const AX = new THREE.Vector3(), AY = new THREE.Vector3(), BP = new THREE.Vector3(); let bu = NaN, bv = NaN;

// 하늘·빛·안개 (Village world.ts 와 같은 값에서 출발, 공원이 넓어서 그림자 범위만 다르다)
export function setupLook(renderer, scene) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // Village 와 같음: 칠한 색이 그대로(맑고 밝게) 보인다
  renderer.shadowMap.enabled = Q.shadow > 0; renderer.shadowMap.type = Q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  // 하늘: 세모 면으로 깎은 돔(Village 와 같음). 높이(aY)에 따라 시간별 세 가지 색을 섞고 면마다 밝기가 조금 다르다. 카메라를 따라다닌다
  const sky3 = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, bot: { value: new THREE.Color() } };
  const dome = (() => {
    const g = new THREE.IcosahedronGeometry(100, 3), p = g.attributes.position, a = new Float32Array(p.count * 2); let sd = 6; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 300, k = r(); for (let j = 0; j < 3; j++) { a[(i + j) * 2] = y; a[(i + j) * 2 + 1] = k; } }
    g.setAttribute('aY', new THREE.BufferAttribute(a, 2)); for (const k of ['normal', 'uv']) g.deleteAttribute(k);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: sky3, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'attribute vec2 aY; varying vec2 vY; void main(){ vY = aY; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 top, mid, bot; varying vec2 vY; void main(){ float y = vY.x; vec3 c = y < 0.22 ? mix(bot, mid, smoothstep(-0.12, 0.22, y)) : mix(mid, top, smoothstep(0.22, 0.75, y)); gl_FragColor = vec4(c * (0.985 + 0.03 * vY.y), 1.0);\n#include <colorspace_fragment>\n}' }));
    m.name = 'sky-dome'; m.frustumCulled = false; m.renderOrder = -10; m.userData.never = true; return m;
  })();
  scene.add(dome); scene.background = new THREE.Color();
  scene.fog = new THREE.Fog(C.haze, Q.fogNear, Q.fogFar);
  const hemi = new THREE.HemisphereLight('#e4f0ff', '#3e5a2e', 0.95);
  // 반구광은 장면에 하나만: 하늘빛과 건물 안 빛(live-indoor·amwarm·spalight·shlight)은 숨긴 묶음에 두고(이름으로 찾아 쓰던 코드는 그대로),
  // 그리기 직전에 색×세기를 더해 하나로 합친다. 방향이 모두 위쪽이라 결과는 수식상 같고, 픽셀마다 5번 하던 계산이 1번이 된다
  const hemiParts = new THREE.Group(); hemiParts.name = 'hemi-parts'; hemiParts.visible = false; hemiParts.userData.never = true; hemiParts.add(hemi); scene.add(hemiParts);
  const hemiSum = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemiSum);
  // inside(0~1): 건물 안이면 하늘빛·햇빛을 조금 줄인다(톤 매핑이 없어 흰 벽이 날아가지 않게)
  let inside = 0, sunI = 1;
  const mixHemi = () => { inside += ((look.inside ? 1 : 0) - inside) * 0.12; sun.intensity = sunI * (1 - 0.28 * inside); const a = hemiSum.color.setRGB(0, 0, 0), b = hemiSum.groundColor.setRGB(0, 0, 0); for (const l of hemiParts.children) if (l.intensity > 0) { const i = l.intensity * (l === hemi ? 1 - 0.08 * inside : 0.8); a.r += l.color.r * i; a.g += l.color.g * i; a.b += l.color.b * i; b.r += l.groundColor.r * i; b.g += l.groundColor.g * i; b.b += l.groundColor.b * i; } };
  scene.onBeforeRender = mixHemi; // 그리기 직전(어디서 그리든)
  // 해(낮)·달(밤)은 같은 DirectionalLight 하나. 그림자는 늘 빛 반대쪽으로 진다
  const sun = new THREE.DirectionalLight('#ffe6be', 3.9);
  const DIR = new THREE.Vector3(-0.55, 0.56, 0.62).normalize();
  sun.castShadow = Q.shadow > 0;
  const mobile = Q.touch;
  const sm = Math.max(256, Q.shadow); sun.shadow.mapSize.set(sm, sm);
  const S = Q.shadowS > 32 ? 64 : 32, c = sun.shadow.camera;
  c.left = -S; c.right = S; c.top = S; c.bottom = -S; c.near = 1; c.far = 260;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = Q.tier === 'high' ? 4 : 3;
  scene.add(sun); scene.add(sun.target);
  const shade = Q.shadow ? makeShade(renderer, sun) : { add() {}, stale() {} };
  // 하늘의 해·달: 각진 원반 + 둘레의 옅은 각진 테 두 겹. 안개·톤매핑을 받지 않고 늘 카메라에서 같은 거리(하늘 끝)에 그린다
  const gem = (core, halo) => canvasTex(256, 256, (x) => { for (const [n, r, c, o] of [[9, 126, halo(0.14), 0.2], [10, 80, halo(0.3), 0.5], [10, 46, core, 0]]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < n; i++) { const a = o + (i / n) * Math.PI * 2; x.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } x.closePath(); x.fill(); } }, { aniso: 1 });
  const sunTex = gem('rgba(255,250,228,1)', (a) => `rgba(255,240,196,${a})`), moonTex = gem('rgba(246,248,255,1)', (a) => `rgba(200,212,255,${a})`);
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
  let lastH = -1, dirH = -9, cx = 0, cz = 0; const LOW_GND = new THREE.Color('#56683a'), LOW_WARM = new THREE.Color('#ffd9a8');
  const setTime = (h) => {
    if (Math.abs(h - lastH) < 0.004) return; lastH = h;
    const k = skyAt(h);
    sky3.top.value.copy(k.top); sky3.mid.value.copy(k.mid); sky3.bot.value.copy(k.bot); scene.background.copy(k.bot);
    scene.fog.color.copy(k.fog);
    hemi.color.copy(k.hSky); hemi.groundColor.copy(k.hGnd); hemi.intensity = k.hI;
    sun.color.copy(k.lCol); sun.intensity = sunI = k.lI;
    if (Math.abs(h - dirH) > 0.05) { dirH = h; DIR.copy(k.dir); AX.set(0, 1, 0).cross(DIR).normalize(); AY.copy(DIR).cross(AX); bu = NaN; } // 해는 3초에 한 번만 옮긴다(그때만 안 움직이는 것의 그림자를 다시 그린다)
    // 실제 빛이 적은 단계(하·휴대폰): 밤에 가스등 빛 색으로 조금 더 밝힌다
    if (Q.warm && k.night > 0) { const n = k.night; hemi.color.lerp(LOW_WARM, n * 0.4); hemi.intensity += n * 0.5; hemi.groundColor.lerp(LOW_GND, n * 0.5); }
    disc.material.map = k.moon ? moonTex : sunTex; disc.scale.setScalar(k.moon ? 80 : 130);
    disc.material.opacity = k.moon ? 0.95 : Math.min(1, 0.35 + k.lI / 3);
    stars.material.opacity = Math.max(0, k.night - 0.25) / 0.75 * 0.9;
    stars.visible = stars.material.opacity > 0.01;
    look.follow(cx, cz);
  };
  const look = {
    sun, disc, hemi, shade, inside: false, setTime, addHemi: (l) => hemiParts.add(l),
    // 해 원반을 카메라 기준 하늘 끝(600m)에. 건물·나무 뒤로는 가려진다
    // 카메라 far 가 짧은 단계(하)에서는 하늘 끝을 far 안쪽으로 당기고 그만큼 작게
    sky(camera) { const d = Math.min(600, camera.far * 0.9), f = d / 600; disc.position.copy(camera.position).addScaledVector(DIR, d); disc.scale.setScalar((disc.material.map === moonTex ? 80 : 130) * f); dome.position.copy(camera.position); stars.position.copy(camera.position); stars.scale.setScalar(Math.min(1, d / 500)); },
    // 그림자 상자를 (x,z) 중심으로. 텍셀 단위로 맞춰서 움직일 때 그림자 가장자리가 떨리지 않게
    follow(x, z) {
      cx = x; cz = z;
      const q = BP.set(x, 0, z), a = q.dot(AX), b = q.dot(AY); if (Math.abs(a - bu) < 2.4 && Math.abs(b - bv) < 2.4) return; // 그림자 상자는 4m 씩(텍셀의 배수) 옮긴다
      bu = Math.round(a / 4) * 4; bv = Math.round(b / 4) * 4; shade.stale();
      sun.target.position.set(0, 0, 0).addScaledVector(AX, bu).addScaledVector(AY, bv).addScaledVector(DIR, q.dot(DIR)); sun.position.copy(sun.target.position).addScaledVector(DIR, 120);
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

// 메시 줄이기(정점 묶기): 칸 크기 cell 안의 정점을 하나로 모으고(위치·노멀·색 평균) 납작해진 삼각형을 버린다.
// 멀리서 보는 사람·소품처럼 촘촘한 SDF 메시를 몇 분의 일로 줄일 때. 같은 원본·칸이면 캐시를 돌려준다.
const SIMP = new WeakMap();
export const simplify = (g, cell) => runAll(simplifySteps(g, cell));
export function* simplifySteps(g, cell) {
  let byCell = SIMP.get(g); if (!byCell) SIMP.set(g, (byCell = new Map()));
  if (byCell.has(cell)) return byCell.get(cell);
  const P = g.attributes.position, N = g.attributes.normal, Cl = g.attributes.color, n = P.count;
  if (!g.boundingBox) g.computeBoundingBox();
  const lo = g.boundingBox.min, nx = Math.ceil((g.boundingBox.max.x - lo.x) / cell) + 1, ny = Math.ceil((g.boundingBox.max.y - lo.y) / cell) + 1;
  const key = new Map(), remap = new Int32Array(n), sum = [], cnt = [];
  for (let i = 0; i < n; i++) {
    if (i % 4000 === 3999) yield;
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const k = Math.floor((x - lo.x) / cell) + nx * (Math.floor((y - lo.y) / cell) + ny * Math.floor((z - lo.z) / cell));
    let j = key.get(k);
    if (j === undefined) { j = cnt.length; key.set(k, j); cnt.push(0); sum.push(0, 0, 0, 0, 0, 0, 0, 0, 0); }
    remap[i] = j; cnt[j]++; const s = j * 9;
    sum[s] += x; sum[s + 1] += y; sum[s + 2] += z;
    if (N) { sum[s + 3] += N.getX(i); sum[s + 4] += N.getY(i); sum[s + 5] += N.getZ(i); }
    if (Cl) { sum[s + 6] += Cl.getX(i); sum[s + 7] += Cl.getY(i); sum[s + 8] += Cl.getZ(i); }
  }
  const m = cnt.length, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), col = Cl ? new Float32Array(m * 3) : null;
  for (let j = 0; j < m; j++) {
    const s = j * 9, c = cnt[j];
    pos[j * 3] = sum[s] / c; pos[j * 3 + 1] = sum[s + 1] / c; pos[j * 3 + 2] = sum[s + 2] / c;
    const l = Math.hypot(sum[s + 3], sum[s + 4], sum[s + 5]) || 1; nor[j * 3] = sum[s + 3] / l; nor[j * 3 + 1] = sum[s + 4] / l; nor[j * 3 + 2] = sum[s + 5] / l;
    if (col) { col[j * 3] = sum[s + 6] / c; col[j * 3 + 1] = sum[s + 7] / c; col[j * 3 + 2] = sum[s + 8] / c; }
  }
  const src = g.index ? g.index.array : null, tn = src ? src.length : n, idx = [], seen = new Set();
  for (let t = 0; t < tn; t += 3) {
    if (t % 12000 === 0) yield;
    const a = remap[src ? src[t] : t], b = remap[src ? src[t + 1] : t + 1], c = remap[src ? src[t + 2] : t + 2];
    if (a === b || b === c || a === c) continue;
    const r = a < b ? (a < c ? [a, b, c] : [c, a, b]) : (b < c ? [b, c, a] : [c, a, b]), k = (r[0] * m + r[1]) * m + r[2]; // 같은 삼각형(같은 방향)은 한 번만
    if (seen.has(k)) continue; seen.add(k); idx.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(m > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  out.computeBoundingSphere(); byCell.set(cell, out);
  return out;
}
