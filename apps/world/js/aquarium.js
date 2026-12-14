// 아쿠아리움(서쪽 건물 줄, 서문 건너편 횡단보도 바로 앞): 앞면이 공원(+x)을 본다.
// 안은 사용자 그림대로 ㄷ자 유리 수조: 왼쪽 벽 전체 = 바다 수조(돌고래·상어·거북·가오리·정어리 떼),
// 안쪽 벽 = 산호초 수조(그림의 물고기들·흰동가리·복어·곰치·게·해마…), 오른쪽 안쪽 = 해파리 수조(해파리·문어·해마).
// 오른쪽 입구 옆 카운터에 물고기 모자를 쓴 직원. 생물은 sealife.js(Date.now() 기준이라 모두에게 같음).
// 좌표: 건물 local(앞면 +z, 입구 z=0, 안쪽 -z), 건물은 y 축으로 π/2 돌아 local +z = 세계 +x.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { PARK } from './map.js';
import { Q } from './quality.js';
import { mk, lit, rng } from './gfx.js';
import { makeAvatar } from './avatar.js';
import * as S from './sealife.js';

const BX = PARK.x1 + 24; // city.js 의 빌딩 앞면(인도 5 + 차도 14 + 인도 5)
export const AQ = { x: -(BX + 0.5), z: 0, ry: Math.PI / 2, W: 17, D: 26, H: 8.5 };
export const aqLocal = (x, z) => ({ lx: AQ.z - z, lz: x - AQ.x });
export const aqWorld = (lx, lz) => ({ x: AQ.x + lz, z: AQ.z - lx });
const L2W = (x0, x1, z0, z1) => ({ x0: AQ.x + z0, x1: AQ.x + z1, z0: AQ.z - x1, z1: AQ.z - x0 });
export const AQ_HALF = 17.5;
const BZ = PARK.z1 + 24;
// 공원 밖에서 걸을 수 있는 곳: 건물 앞면까지(울타리는 map.js 의 문 틈 있는 rects)
export const CITY_WALK = { x0: -(BX - 0.6), x1: BX - 0.6, z0: -(BZ - 0.6), z1: BZ - 0.6 }; // 세계 z 로 이 안이면 건물 자리(city.js 가 이 줄을 비운다)

const Y0 = 0.5, YT = 5.6, YW = 5.2, CEIL = 6.2, DOOR = 2.2;
const TANKS = {
  ocean: { x0: -16, x1: -10.6, z0: -25, z1: -1, gx: 'x1', name: 'OCEAN', top: '#a7dcf7', bot: '#2a6cae' },
  reef: { x0: -10.6, x1: 10.6, z0: -25, z1: -19.4, gx: 'z1', name: 'CORAL REEF', top: '#9fe8f2', bot: '#2a8bb4' },
  jelly: { x0: 10.6, x1: 16, z0: -25, z1: -9, gx: 'x0', name: 'JELLYFISH', top: '#26306f', bot: '#080d26' },
};
const STAFF = { lx: 13.9, lz: -4.7 };
const LINES = ['어서 오세요! EP 아쿠아리움입니다.', '돌고래는 왼쪽 큰 수조에 있어요.', '복어는 가끔 빵빵하게 부풀어요.', '콧수염 난 물고기를 찾아보세요!', '해파리 수조는 오른쪽 안쪽이에요.', '유리를 톡 치면 물고기가 놀라요.', '문어는 색이 천천히 바뀌어요.', '곰치가 바위 구멍에서 빼꼼 나와요.'];

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const box = (w, h, d, m, x, y, z) => { const o = mk(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const plane = (w, h, m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.castShadow = false; o.receiveShadow = false; return o; };
const textTex = (t, { w = 1024, h = 160, size = 120, color = '#fff', bg = null, font = '900' } = {}) => tex(w, h, (x) => {
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${font} ${size}px Montserrat, Inter, system-ui, sans-serif`; x.fillText(t, w / 2, h / 2 + size * 0.04);
});
// 실내 정적 부품을 재질별로 한 덩어리로(그림자 받지 않음)
function flatten(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), by = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g);
  });
  const out = new THREE.Group();
  for (const [m, list] of by) { const me = new THREE.Mesh(mergeGeometries(list, false), m); me.castShadow = false; me.receiveShadow = false; out.add(me); }
  // 셰이더가 붙은 것·투명한 것은 그대로 옮긴다
  const keep = []; group.traverse((o) => { if (o.isMesh && o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) keep.push(o); });
  for (const o of keep) { const wp = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); o.parent.remove(o); wp.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  return out;
}

// 물고기 모자: 그림처럼 파란 물고기 위에 초록 해초 조각
function fishHat() {
  const g = new THREE.Group(), blue = lit('#1e8cff', { flat: false, rough: 0.5 }), green = lit('#5c9136', { flat: false, rough: 0.7 });
  const b = mk(new THREE.SphereGeometry(1, 20, 14), blue); b.scale.set(0.26, 0.12, 0.17); g.add(b);
  const ts = new THREE.Shape(); ts.moveTo(0, 0); ts.lineTo(0.16, 0.11); ts.quadraticCurveTo(0.13, 0, 0.16, -0.11); ts.lineTo(0, 0);
  const t = mk(new THREE.ExtrudeGeometry(ts, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -0.02), blue); t.position.x = 0.21; g.add(t);
  for (const [x, rz] of [[-0.12, 0.25], [0.0, -0.1], [0.12, 0.2]]) { const c = mk(new THREE.CapsuleGeometry(0.035, 0.07, 4, 8), green); c.position.set(x, 0.12, 0.03); c.rotation.z = rz; g.add(c); }
  g.position.y = 0.17;
  return g;
}

export function buildAquarium(statics, scene) {
  const few = Q.tier === 'low' || Q.touch;
  // ── 겉(정적, bake) ──
  const ext = new THREE.Group(); ext.position.set(AQ.x, 0, AQ.z); ext.rotation.y = AQ.ry; statics.add(ext);
  const W = AQ.W, D = AQ.D, H = AQ.H;
  const wallM = lit('#0b5394', { rough: 0.7 }), darkM = lit('#083a69', { rough: 0.8 }), whiteM = lit('#f4f7fb', { rough: 0.5 });
  ext.add(box(W - DOOR, H, 0.4, wallM, -(W + DOOR) / 2, H / 2, -0.2), box(W - DOOR, H, 0.4, wallM, (W + DOOR) / 2, H / 2, -0.2)); // 앞벽(문 틈)
  ext.add(box(DOOR * 2, H - 3.4, 0.4, wallM, 0, 3.4 + (H - 3.4) / 2, -0.2));
  ext.add(box(0.4, H, D, wallM, -W + 0.2, H / 2, -D / 2), box(0.4, H, D, wallM, W - 0.2, H / 2, -D / 2), box(2 * W, H, 0.4, wallM, 0, H / 2, -D + 0.2));
  ext.add(box(2 * W + 0.3, 0.4, D + 0.3, darkM, 0, H + 0.2, -D / 2)); // 지붕
  ext.add(box(2 * W + 0.1, 0.7, 0.5, darkM, 0, 0.35, 0.05)); // 밑단
  // 위 흰 물결 띠
  const waveTx = tex(1024, 64, (x, w, h) => { x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 4) x.lineTo(i, h * 0.45 + Math.sin(i / 40) * h * 0.25); x.lineTo(w, h); x.fill(); });
  const waveM = new THREE.MeshStandardMaterial({ map: waveTx, transparent: true, alphaTest: 0.5, roughness: 0.6 });
  { const p = plane(2 * W, 0.9, waveM); p.position.set(0, H - 0.75, 0.03); p.castShadow = false; ext.add(p); }
  // 큰 간판: 물고기 로고 + AQUARIUM
  const signT = tex(2048, 320, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '900 230px Montserrat, Inter, system-ui, sans-serif';
    const tw = x.measureText('AQUARIUM').width, x0 = (w - tw) / 2 + 150;
    x.fillText('AQUARIUM', x0, h / 2 + 10);
    // 로고: 그림체 물고기(타원 + 삼각 꼬리 + 검은 눈)
    const fx = x0 - 230, fy = h / 2; x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(fx, fy, 105, 75, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(fx + 70, fy); x.lineTo(fx + 175, fy - 75); x.lineTo(fx + 175, fy + 75); x.fill();
    x.fillStyle = '#0b5394'; x.beginPath(); x.arc(fx - 50, fy - 15, 16, 0, 7); x.fill();
  });
  const signM = new THREE.MeshStandardMaterial({ map: signT, transparent: true, alphaTest: 0.4, roughness: 0.5, emissive: '#ffffff', emissiveMap: signT, emissiveIntensity: 0.35 });
  { const p = plane(17, 2.65, signM); p.position.set(0, 5.35, 0.05); ext.add(p); }
  // 입구 차양
  ext.add(box(7.2, 0.25, 2.4, whiteM, 0, 3.75, 1.1), box(7.2, 0.12, 0.12, lit('#2b78bf'), 0, 3.62, 2.28));
  // 둥근 창(물고기 그림자가 비치는 푸른 유리)
  const portT = tex(256, 256, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); g.addColorStop(0, '#7cc7f0'); g.addColorStop(1, '#2b78bf'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = rng(12); x.fillStyle = 'rgba(11,40,80,.55)';
    for (let i = 0; i < 5; i++) { const fx = 40 + r() * 170, fy = 50 + r() * 150, s = 14 + r() * 16, d = r() < 0.5 ? 1 : -1; x.beginPath(); x.ellipse(fx, fy, s * 1.4, s, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(fx - d * s, fy); x.lineTo(fx - d * s * 2.3, fy - s * 0.9); x.lineTo(fx - d * s * 2.3, fy + s * 0.9); x.fill(); }
  });
  const portM = new THREE.MeshStandardMaterial({ map: portT, emissive: '#ffffff', emissiveMap: portT, emissiveIntensity: 0.55, roughness: 0.15 });
  const ringM = lit('#f4f7fb', { flat: false, rough: 0.4 });
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) {
    const x = s * (5.4 + k * 3.7), p = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), portM); p.position.set(x, 2.3, 0.04); ext.add(p);
    const rr = mk(new THREE.TorusGeometry(1.05, 0.12, 8, 32), ringM); rr.position.set(x, 2.3, 0.06); ext.add(rr);
  }
  // 지붕 위 큰 파란 물고기(직원 모자와 같은 물고기)
  { const f = S.makeFish({ c: '#1e8cff', s: '#ffffff', n: 0, L: 4.2, H: 0.62, T: 0.36, tail: '#1e8cff', eye: 0.06, ei: 0.15 }); f.position.set(0, H + 1.9, -2.5); f.rotation.y = Math.PI / 2; f.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); ext.add(f);
    const gm = lit('#5c9136', { flat: false }); for (const [x, rz] of [[-1.0, 0.3], [0, -0.1], [1.0, 0.25]]) { const c = mk(new THREE.CapsuleGeometry(0.22, 0.5, 4, 8), gm); c.position.set(x, H + 3.1, -2.5); c.rotation.z = rz; ext.add(c); } }

  // ── 안(움직이는 쪽 그룹: 직접 그림, 멀면 숨김) ──
  const room = new THREE.Group(); room.position.set(AQ.x, 0, AQ.z); room.rotation.y = AQ.ry; room.name = 'aquarium'; scene.add(room);
  const inner = new THREE.Group();
  const floorT = tex(64, 64, (x, w, h) => { x.fillStyle = '#1b2f4a'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,.05)'; x.strokeRect(0, 0, w, h); }); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(16, 12);
  const floorM = new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.35, metalness: 0.1 });
  { const f = plane(2 * W - 0.3, D - 0.3, floorM); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.055, -D / 2); inner.add(f); }
  const ceilM = new THREE.MeshBasicMaterial({ color: '#14304f' });
  { const c = plane(2 * W - 0.8, D - 0.8, ceilM); c.rotation.x = Math.PI / 2; c.position.set(0, CEIL, -D / 2); inner.add(c); }
  const liningM = new THREE.MeshStandardMaterial({ color: '#142a45', roughness: 0.85 });
  for (const s of [-1, 1]) { const p = plane(W - DOOR - 0.4, CEIL, liningM); p.rotation.y = Math.PI; p.position.set(s * (W + DOOR - 0.4) / 2, CEIL / 2, -0.41); inner.add(p); }
  { const p = plane(DOOR * 2, CEIL - 3.4, liningM); p.rotation.y = Math.PI; p.position.set(0, 3.4 + (CEIL - 3.4) / 2, -0.41); inner.add(p); }
  { const p = plane(8.6, CEIL, liningM); p.rotation.y = -Math.PI / 2; p.position.set(16.59, CEIL / 2, -4.7); inner.add(p); }
  { const p = plane(0.8, CEIL, liningM); p.rotation.y = Math.PI / 2; p.position.set(-16.59, CEIL / 2, -0.8); inner.add(p); }
  // 천장 작은 조명(점)
  const dotM = new THREE.MeshBasicMaterial({ color: '#cfe8ff' });
  for (let x = -8; x <= 8; x += 4) for (let z = -17; z <= -3; z += 3.5) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.09, 10), dotM); d.rotation.x = Math.PI / 2; d.position.set(x, CEIL - 0.01, z); inner.add(d); }
  // 의자 둘(산호초 수조를 봄)
  const benchM = lit('#3a2a1e', { rough: 0.7 }), legM = lit('#1b1f24');
  for (const x of [-3.2, 3.2]) { inner.add(box(3.2, 0.12, 0.7, benchM, x, 0.46, -12)); for (const s of [-1, 1]) inner.add(box(0.12, 0.42, 0.6, legM, x + s * 1.4, 0.21, -12)); }
  // 카운터(그림의 파란 AQUARIUM 상자) + 직원 뒤 벽 포스터
  inner.add(box(0.9, 1.1, 6.0, lit('#0b5394', { rough: 0.6 }), 11.7, 0.55, -4.6), box(1.1, 0.08, 6.2, whiteM, 11.7, 1.14, -4.6));
  { const p = plane(5.6, 0.9, new THREE.MeshBasicMaterial({ map: textTex('AQUARIUM', { size: 118 }), transparent: true, alphaTest: 0.4 })); p.rotation.y = -Math.PI / 2; p.position.set(11.24, 0.58, -4.6); inner.add(p); }
  { const p = plane(3.4, 2.2, new THREE.MeshBasicMaterial({ map: portT })); p.rotation.y = -Math.PI / 2; p.position.set(16.55, 2.6, -4.6); inner.add(p); }

  // ── 수조 ──
  const glassM = new THREE.MeshStandardMaterial({ color: '#cdeeff', transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.1, depthWrite: false });
  const frameM = lit('#2b78bf', { flat: false, rough: 0.4 }), plinthM = lit('#14365e', { rough: 0.7 });
  const sandT = tex(128, 128, (x, w, h) => { x.fillStyle = '#e9d9a8'; x.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? 'rgba(160,130,80,.25)' : 'rgba(255,255,255,.3)'; x.fillRect(r() * w, r() * h, 2, 2); } }); sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(6, 6);
  const caus = S.causticTex();
  const causM = [0, 1].map((i) => { const t = caus.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(i ? 2.2 : 3.1, i ? 2.2 : 3.1); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }); });
    const surfM = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  const rayT = tex(32, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const rayM = new THREE.MeshBasicMaterial({ map: rayT, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const backs = {}, rays = [];
  for (const [k, T] of Object.entries(TANKS)) {
    const w = T.x1 - T.x0, d = T.z1 - T.z0, cx = (T.x0 + T.x1) / 2, cz = (T.z0 + T.z1) / 2;
    // 물 배경: 안쪽 면만 그리는 상자(위가 밝은 그라데이션)
    const gT = tex(16, 256, (x, ww, hh) => { const g = x.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, T.top); g.addColorStop(1, T.bot); x.fillStyle = g; x.fillRect(0, 0, ww, hh); });
    const bm = new THREE.MeshBasicMaterial({ map: gT, side: THREE.BackSide }); backs[k] = bm;
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, YT - Y0, d), bm); back.position.set(cx, (Y0 + YT) / 2, cz); room.add(back);
    // 모래·빛 무늬·수면
    const sand = plane(w, d, new THREE.MeshStandardMaterial({ map: sandT, roughness: 1, emissive: '#ffffff', emissiveMap: sandT, emissiveIntensity: k === 'jelly' ? 0.08 : 0.25, color: k === 'jelly' ? '#6a6f8a' : '#ffffff' })); sand.rotation.x = -Math.PI / 2; sand.position.set(cx, Y0 + 0.05, cz); inner.add(sand);
    if (k !== 'jelly') for (const [i, m] of causM.entries()) { const c = plane(w, d, m); c.rotation.x = -Math.PI / 2; c.position.set(cx, Y0 + 0.06 + i * 0.005, cz); c.renderOrder = 2; room.add(c); }
    const surf = plane(w, d, surfM); surf.rotation.x = Math.PI / 2; surf.position.set(cx, YW, cz); room.add(surf);
    // 유리 + 파란 틀(그림의 테두리) + 아래 받침·위 머리
    const along = T.gx === 'z1' ? 'x' : 'z', L = along === 'x' ? w : d, gp = T.gx === 'x1' ? T.x1 : T.gx === 'x0' ? T.x0 : T.z1;
    const put = (o, a, y) => { if (along === 'x') o.position.set(a, y, gp); else { o.position.set(gp, y, a); o.rotation.y = Math.PI / 2; } inner.add(o); return o; };
    const mid = along === 'x' ? cx : cz;
    const gl = plane(L, YT - Y0, glassM); gl.renderOrder = 5; put(gl, mid, (Y0 + YT) / 2); room.add(gl);
    put(box(L, Y0, 0.3, plinthM, 0, 0, 0), mid, Y0 / 2); put(box(L, CEIL - YT, 0.3, plinthM, 0, 0, 0), mid, (YT + CEIL) / 2);
    put(box(L + 0.1, 0.16, 0.36, frameM, 0, 0, 0), mid, Y0); put(box(L + 0.1, 0.16, 0.36, frameM, 0, 0, 0), mid, YT);
    const nb = Math.max(1, Math.round(L / 4.2));
    for (let i = 0; i <= nb; i++) put(box(0.16, YT - Y0, 0.36, frameM, 0, 0, 0), mid - L / 2 + (L * i) / nb, (Y0 + YT) / 2);
    // 이름판
    const np = plane(Math.min(5.5, L * 0.6), 0.5, new THREE.MeshBasicMaterial({ map: textTex(T.name, { size: 96, w: 1024, h: 128 }), transparent: true, alphaTest: 0.3 }));
    const off = T.gx === 'x1' ? 0.16 : T.gx === 'x0' ? -0.16 : 0.16;
    if (along === 'x') { np.position.set(cx, (YT + CEIL) / 2, gp + off); } else { np.position.set(gp + off, (YT + CEIL) / 2, cz); np.rotation.y = T.gx === 'x1' ? Math.PI / 2 : -Math.PI / 2; }
    inner.add(np);
    // 빛줄기
    if (!few && k !== 'jelly') for (let i = 0; i < (k === 'reef' ? 6 : 5); i++) {
      const r = plane(0.7 + (i % 3) * 0.35, YW - 1.2, rayM), a = mid - L / 2 + (L * (i + 0.5)) / (k === 'reef' ? 6 : 5);
      if (along === 'x') r.position.set(a, (YW + 1.2) / 2, cz - 0.6); else { r.position.set(cx - 0.6 * Math.sign(cx), (YW + 1.2) / 2, a); r.rotation.y = Math.PI / 2; }
      r.rotation.z = 0.18; r.renderOrder = 3; room.add(r); rays.push({ r, p: i * 1.7 });
    }
  }
  const tankBox = (k, m = 0.15) => { const T = TANKS[k]; return { x0: T.x0 + 0.2 + m, x1: T.x1 - 0.2 - m, y0: Y0 + 0.2 + m * 0.5, y1: YW - 0.25 - m * 0.5, z0: T.z0 + 0.2 + m, z1: T.z1 - 0.2 - m }; };
  const shrink = (b, s) => ({ x0: b.x0 + s, x1: b.x1 - s, y0: b.y0 + s * 0.4, y1: b.y1 - s * 0.4, z0: b.z0 + s, z1: b.z1 - s });

  // ── 바닥 장식(바위·해초·산호) ──
  const R = rng(404), sea = new THREE.Group();
  const onSand = (o, x, z, y = Y0 + 0.05) => { o.position.set(x, y, z); sea.add(o); return o; };
  const inTank = (k, fx, fz) => { const T = TANKS[k]; return [T.x0 + 0.4 + (T.x1 - T.x0 - 0.8) * fx, T.z0 + 0.4 + (T.z1 - T.z0 - 0.8) * fz]; };
  // 바다 수조: 큰 바위·키 큰 다시마
  for (let i = 0; i < 7; i++) { const [x, z] = inTank('ocean', 0.15 + R() * 0.4, (i + 0.5) / 7); onSand(S.makeRock(i + 1, 0.5 + R() * 0.5, '#5f6a73'), x, z, Y0); }
  for (let i = 0; i < (few ? 6 : 11); i++) { const [x, z] = inTank('ocean', 0.05 + R() * 0.35, (i + 0.3) / (few ? 6 : 11)); onSand(S.makeWeed(100 + i, { h: 3.0, w: 0.26, n: 5, color: i % 2 ? '#3e964e' : '#5c9136' }), x, z); }
  // 산호초 수조
  const coralC = ['#ff7f6a', '#ff5fa2', '#b06ef5', '#ffb14a', '#f05d5d'];
  for (let i = 0; i < 9; i++) { const [x, z] = inTank('reef', (i + 0.5) / 9, 0.1 + R() * 0.35); onSand(S.makeRock(30 + i, 0.4 + R() * 0.4, '#8b7f72'), x, z, Y0); }
  for (let i = 0; i < 8; i++) { const [x, z] = inTank('reef', (i + 0.3 + R() * 0.4) / 8, 0.15 + R() * 0.5); onSand(S.makeCoral(50 + i, 'branch', coralC[i % 5]), x, z).scale.setScalar(1.2 + R()); }
  for (let i = 0; i < 4; i++) { const [x, z] = inTank('reef', (i + 0.5) / 4 + 0.08, 0.6 + R() * 0.25); onSand(S.makeCoral(70 + i, 'brain', ['#c9b36a', '#7fc98a', '#d98f6a', '#a68fd9'][i]), x, z); }
  for (let i = 0; i < 4; i++) { const [x, z] = inTank('reef', (i + 0.2) / 4, 0.08); const f = onSand(S.makeCoral(80 + i, 'fan', ['#b06ef5', '#ff5fa2', '#ff8f3a', '#e04a8a'][i]), x, z); f.scale.setScalar(1.6); }
  for (let i = 0; i < (few ? 7 : 14); i++) { const [x, z] = inTank('reef', R(), 0.05 + R() * 0.75); onSand(S.makeWeed(200 + i, { h: 1.1 + R() * 0.9, w: 0.22, n: 4, color: ['#3e964e', '#5c9136', '#2f7a3d'][i % 3] }), x, z); }
  const anemones = [inTank('reef', 0.22, 0.55), inTank('reef', 0.7, 0.5)];
  anemones.forEach(([x, z], i) => onSand(S.makeAnemone(11 + i * 7, '#ff9fc0'), x, z));
  for (let i = 0; i < 5; i++) { const [x, z] = inTank('reef', R(), 0.6 + R() * 0.3); const s = onSand(S.makeStar(['#ff7a3d', '#ff4f6d', '#ffb03a'][i % 3], 0.13 + R() * 0.06), x, z, Y0 + 0.08); s.rotation.y = R() * 6; }
  { const s = S.makeStar('#ff7a3d', 0.16); s.rotation.set(Math.PI / 2, 0, 0.4); s.position.set(-6, 3.2, TANKS.reef.z0 + 0.22); sea.add(s); } // 뒷벽에 붙은 불가사리
  for (let i = 0; i < 3; i++) { const [x, z] = inTank('reef', 0.35 + i * 0.2, 0.3 + R() * 0.3); onSand(S.makeUrchin(), x, z, Y0 + 0.08); }
  // 곰치 바위 굴(뒤 가운데 큰 바위, 앞쪽으로 구멍)
  const cave = { x: 2.6, z: TANKS.reef.z0 + 1.2 };
  onSand(S.makeRock(99, 1.1, '#7a6f63'), cave.x, cave.z, Y0 + 0.3).scale.set(1.3, 1.1, 1.0);
  // 해파리 수조: 어두운 바닥에 바위 몇 개·해초
  for (let i = 0; i < 4; i++) { const [x, z] = inTank('jelly', 0.3 + R() * 0.5, (i + 0.5) / 4); onSand(S.makeRock(120 + i, 0.5 + R() * 0.4, '#3d4560'), x, z, Y0); }
  for (let i = 0; i < (few ? 3 : 6); i++) { const [x, z] = inTank('jelly', R(), (i + 0.5) / (few ? 3 : 6)); onSand(S.makeWeed(300 + i, { h: 1.6, w: 0.18, n: 3, color: '#2f7a5a' }), x, z); }
  room.add(sea);
  const bub = S.makeBubbles([[...inTank('ocean', 0.2, 0.1)], [...inTank('ocean', 0.3, 0.8)], [...inTank('reef', 0.15, 0.3)], [...inTank('reef', 0.62, 0.25)], [...inTank('reef', 0.9, 0.4)], [...inTank('jelly', 0.8, 0.3)]].map(([x, z]) => ({ x, y: Y0 + 0.1, z })), YW - 0.05, few ? 10 : 22);
  room.add(bub.mesh);

  // ── 생물 ──
  const live = []; // { obj, upd(t, dt) }
  const swimmers = []; // 겁주기 대상 { S, tank }
  const addSwim = (k, obj, seed, sp, o = {}) => {
    const b = o.box || shrink(tankBox(k), o.m || 0);
    const sw = S.swimmer(obj, S.swimPath(b, seed, sp), b, o); room.add(obj);
    live.push({ obj, upd: (t, dt) => { sw.update(t, dt); obj.userData.anim(t, sw.spd); } }); swimmers.push({ S: sw, tank: k });
    return sw;
  };
  // 그림의 물고기들
  const SKETCH = [
    { c: '#cc0000', s: '#cc0000', n: 0, L: 0.42, eye: 0.08 },                       // 빨강
    { c: '#ffe599', s: '#ffffff', n: 5, L: 0.46 },                                  // 크림 + 흰 줄
    { c: '#0b5394', s: '#ffffff', n: 5, L: 0.46 },                                  // 파랑 + 흰 줄
    { c: '#111111', s: '#ffffff', n: 5, L: 0.46, ring: 1, ei: 0.1 },                // 검정 + 흰 줄 + 흰 눈테
    { c: '#e69138', s: '#e69138', n: 0, L: 0.5, mus: 1, eye: 0.085 },               // 주황 콧수염
  ];
  let seed = 1;
  for (const [k, per] of [['reef', few ? 1 : 2], ['ocean', 1]]) for (const sp of SKETCH) for (let i = 0; i < per; i++) addSwim(k, S.makeFish({ ...sp, ph: seed }), seed++, 0.9 + (seed % 3) * 0.15, { m: 0.3 });
  // 더: 블루탱·노랑탱·엔젤피시·흰동가리·복어
  const MORE = [
    { c: '#1f5fd6', tail: '#ffd21f', s: '#0a1f55', bands: [[0.45, 0.55, '#0a2a66']], L: 0.36, H: 0.8, dorsal: 0.25, fin: '#ffd21f' },
    { c: '#ffd400', s: '#ffd400', n: 0, L: 0.32, H: 0.95, dorsal: 0.35 },
    { c: '#e8e8e8', s: '#1a1a1a', n: 3, L: 0.34, H: 1.25, dorsal: 0.5, T: 0.2 },
    { c: '#7a3fbf', s: '#ffd400', bands: [[0.0, 0.5, '#7a3fbf'], [0.5, 1, '#ffd400']], L: 0.3, H: 0.7 }, // 로얄 그라마
  ];
  for (const sp of MORE) for (let i = 0; i < (few ? 1 : 2); i++) addSwim('reef', S.makeFish({ ...sp, ph: seed }), seed++, 1.0, { m: 0.25 });
  for (const [ax, az] of anemones) for (let i = 0; i < (few ? 1 : 2); i++) { // 흰동가리: 말미잘 둘레만
    const b = { x0: ax - 0.7, x1: ax + 0.7, y0: Y0 + 0.25, y1: Y0 + 1.0, z0: az - 0.6, z1: Math.min(az + 0.6, TANKS.reef.z1 - 0.4) };
    addSwim('reef', S.makeFish({ c: '#ff7a1a', s: '#ffffff', bands: [[0.2, 0.3, '#ffffff', '#111'], [0.5, 0.6, '#ffffff', '#111'], [0.82, 0.9, '#ffffff', '#111']], L: 0.2, H: 0.62, fin: '#ff7a1a', ph: seed }), seed++, 0.6, { box: b, margin: 0.05 });
  }
  const puffer = S.makePuffer();
  addSwim('reef', puffer, seed++, 0.5, { m: 0.4 });
  // 바다 수조: 돌고래·상어·거북·가오리·떼
  const oc = tankBox('ocean');
  addSwim('ocean', S.makeDolphin(), 501, 1.4, { box: { ...oc, x0: oc.x0 + 1.0, x1: oc.x1 - 1.0, y0: oc.y0 + 0.5, y1: YW - 0.35, z0: oc.z0 + 1.2, z1: oc.z1 - 1.2 }, flat: true, bank: 1.2 });
  addSwim('ocean', S.makeShark(), 502, 1.1, { box: { ...oc, x0: oc.x0 + 0.9, x1: oc.x1 - 0.9, y0: oc.y0 + 0.3, y1: oc.y0 + 2.0, z0: oc.z0 + 1.1, z1: oc.z1 - 1.1 }, flat: true });
  addSwim('ocean', S.makeTurtle(), 503, 0.45, { box: { ...oc, x0: oc.x0 + 0.7, x1: oc.x1 - 0.7, z0: oc.z0 + 0.8, z1: oc.z1 - 0.8 } });
  if (!few) addSwim('ocean', S.makeRay(), 504, 0.55, { box: { ...oc, x0: oc.x0 + 1.3, x1: oc.x1 - 1.3, y0: oc.y0 + 0.4, y1: oc.y0 + 2.6, z0: oc.z0 + 1.2, z1: oc.z1 - 1.2 }, flat: true, bank: 0.6 });
  const schools = [S.makeSchool(few ? 16 : 40, '#c9d6e0', 0.2, oc, 77), S.makeSchool(few ? 10 : 24, '#3aa0ff', 0.12, tankBox('reef'), 78)];
  for (const s of schools) { for (const m of s.meshes) room.add(m); }
  // 해파리 수조: 분홍 해파리(그림) + 작은 파랑·보라 해파리, 문어, 해마
  const jb = tankBox('jelly'), jellies = [];
  const JN = few ? 4 : 6, jr = rng(31);
  for (let i = 0; i < JN + (few ? 3 : 6); i++) {
    const big = i < JN, j = big ? S.makeJelly('#ffc3d3', 1, '#ff8fb8') : S.makeJelly(i % 2 ? '#bcd6ff' : '#d7b8ff', 0.5, i % 2 ? '#7fb2ff' : '#b07cff');
    const o = { j, x: jb.x0 + 0.5 + jr() * (jb.x1 - jb.x0 - 1), z: jb.z0 + 0.6 + jr() * (jb.z1 - jb.z0 - 1.2), y0: big ? 2.6 + jr() * 1.4 : 1.6 + jr() * 2.4, per: 2.4 + jr() * 1.6, p: jr(), w: 0.04 + jr() * 0.05 };
    room.add(j); jellies.push(o);
  }
  if (!few) for (let i = 0; i < 2; i++) { const j = S.makeJelly('#ffe3c3', 0.7, '#ffc78f'); room.add(j); jellies.push({ j, x: oc.x0 + 1 + i * 2.2, z: -6 - i * 9, y0: 3.4, per: 3.2, p: i * 0.4, w: 0.05, ocean: true }); }
  const octo = S.makeOctopus(); room.add(octo);
  const octoAt = inTank('jelly', 0.5, 0.15);
  const horses = [{ h: S.makeSeahorse('#ffb500'), x: inTank('jelly', 0.3, 0.6)[0], z: inTank('jelly', 0.3, 0.6)[1], y: 2.0, p: 0 },
    { h: S.makeSeahorse('#ff8fb3', 1.3), x: inTank('jelly', 0.7, 0.85)[0], z: inTank('jelly', 0.7, 0.85)[1], y: 1.4, p: 2 },
    { h: S.makeSeahorse('#ffb500', 1.4), x: inTank('reef', 0.85, 0.6)[0], z: inTank('reef', 0.85, 0.6)[1], y: 1.5, p: 4 }];
  for (const hs of horses) room.add(hs.h);
  const crab = S.makeCrab(), crabAt = inTank('reef', 0.45, 0.75); room.add(crab);
  const hermit = S.makeHermit(), hermitAt = inTank('reef', 0.12, 0.7); room.add(hermit);
  const eel = S.makeEel(); room.add(eel);
  // 직원
  const staff = makeAvatar({ seed: 'aq-staff', look: { hs: 1, hc: 4, top: 7, tc: 1, bot: 3, bc: 7, bd: 0, ow: 0, ew: 0 } });
  staff.head.add(fishHat());
  staff.g.position.set(STAFF.lx, 0, STAFF.lz); staff.g.rotation.y = -Math.PI / 2; room.add(staff.g);
  const flat = flatten(inner); room.add(flat);

  // ── 문(자동 유리문) ──
  const doorM = new THREE.MeshStandardMaterial({ color: '#d8f0ff', transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false });
  const doors = [-1, 1].map((s) => { const g = new THREE.Group(); const p = new THREE.Mesh(new THREE.BoxGeometry(DOOR, 3.3, 0.05), doorM); g.add(p); g.add(box(DOOR, 0.08, 0.08, frameM, 0, 1.65, 0), box(0.08, 3.3, 0.08, frameM, s * -DOOR / 2, 0, 0)); g.position.set(s * DOOR / 2, 1.68, -0.1); room.add(g); return { g, s }; });
  let doorK = 0;

  // ── 충돌(세계 좌표 상자) ──
  const rects = [
    L2W(-16.8, TANKS.ocean.x1 + 0.12, -25.8, -0.3), L2W(-10.6, 10.6, -25.8, TANKS.reef.z1 + 0.12), L2W(TANKS.jelly.x0 - 0.12, 16.8, -25.8, -8.9),
    L2W(11.15, 16.8, -8.9, -0.3), L2W(-17.6, -DOOR, -0.45, 0.3), L2W(DOOR, 17.6, -0.45, 0.3),
    L2W(-4.8, -1.6, -12.35, -11.65), L2W(1.6, 4.8, -12.35, -11.65),
  ];
  const camBox = L2W(-10.3, 10.3, -19.0, -0.6);
  const insideL = (lx, lz) => lz < -0.3 && lz > -25.8 && Math.abs(lx) < 16.8;

  // ── 상태 ──
  let greetAt = 0, waveT = 0, k = 0, shown = true, lastSay = -1;
  const v = new THREE.Vector3(), tmpL = new THREE.Vector3();
  const say = { fn: null };
  function staffSay(i) { lastSay = i ?? ((lastSay + 1 + Math.floor(Math.random() * (LINES.length - 1))) % LINES.length); say.fn?.('aq-staff', LINES[lastSay]); waveT = 2.5; }
  // 유리 앞에서 바라보는 곳: 바라보는 수조 이름 또는 직원
  function target(x, z, ry) {
    const L = aqLocal(x, z); if (!insideL(L.lx, L.lz) && !(L.lz < 1 && Math.abs(L.lx) < DOOR)) return null;
    // 세계 바라보는 방향(sin ry, cos ry) → local
    const fx = Math.sin(ry), fz = Math.cos(ry), lfx = -fz, lfz = fx;
    const sx = STAFF.lx - L.lx, sz = STAFF.lz - L.lz, sd = Math.hypot(sx, sz);
    if (sd < 3.6 && (sx * lfx + sz * lfz) / sd > 0.5) return { kind: 'staff' };
    for (const [name, T] of Object.entries(TANKS)) {
      const px = L.lx + lfx * 1.0, pz = L.lz + lfz * 1.0;
      const near = T.gx === 'x1' ? L.lx - T.x1 < 1.4 && L.lz > T.z0 && L.lz < T.z1 && lfx < -0.3 : T.gx === 'x0' ? T.x0 - L.lx < 1.4 && L.lz > T.z0 && L.lz < T.z1 && lfx > 0.3 : L.lz - T.z1 < 1.4 && L.lx > T.x0 && L.lx < T.x1 && lfz < -0.3;
      if (near) return { kind: 'glass', tank: name, p: new THREE.Vector3(T.gx === 'x1' ? T.x1 - 0.6 : T.gx === 'x0' ? T.x0 + 0.6 : px, 1.8, T.gx === 'z1' ? T.z1 - 0.6 : pz) };
    }
    return null;
  }

  return {
    rects, room,
    // 걸을 수 있는 곳: 건물 앞·안이면 여기서 잡는다(true), 아니면 main 이 도시 범위로
    clampWalk(P) {
      const L = aqLocal(P.x, P.z);
      if (!(L.lz < 1.6 && Math.abs(L.lx) < 17.6)) return false;
      let { lx, lz } = L;
      if (lz < 0.2) { lx = Math.max(-16.4, Math.min(16.4, lx)); lz = Math.max(-25.4, lz); }
      const w = aqWorld(lx, lz); P.x = w.x; P.z = w.z; return true;
    },
    inside: (x, z) => { const L = aqLocal(x, z); return insideL(L.lx, L.lz); },
    camBox: (x, z) => { const L = aqLocal(x, z); return insideL(L.lx, L.lz) ? camBox : null; },
    ceil: CEIL - 0.3,
    label: { n: '아쿠아리움', ...aqWorld(0, -12) },
    zoneK: () => k,
    set onSay(fn) { say.fn = fn; },
    staffHead: (out) => staff.head.getWorldPosition(out),
    target,
    hint: (tg) => (tg.kind === 'staff' ? 'Click  Talk' : 'Click  Tap glass'),
    click(tg, sound) {
      if (tg.kind === 'staff') { staffSay(); return; }
      for (const s of swimmers) if (s.tank === tg.tank) s.S.scare(tg.p, 1);
      for (const s of schools) s.scare(tg.p);
      const w = aqWorld(tg.p.x, tg.p.z); sound?.tap?.(w.x, 1.6, w.z, 1.2);
    },
    update(t, dt, people, cam, me) {
      // 멀면 안을 통째로 숨김
      const c = aqWorld(0, -12), far = Math.hypot(cam.x - c.x, cam.z - c.z);
      shown = far < 75; room.visible = shown;
      const L = me ? aqLocal(me.x, me.z) : { lx: 99, lz: 99 };
      k = Math.abs(L.lx) < 16.8 ? Math.max(0, Math.min(1, (-L.lz + 0.6) / 2.5)) : 0;
      // 문: 누가 문 앞 3.2m 안이면 열림
      let open = false; for (const p of people) { const q = aqLocal(p.x, p.z); if (Math.hypot(q.lx, q.lz) < 3.4) { open = true; break; } }
      doorK += ((open ? 1 : 0) - doorK) * Math.min(1, dt * 4);
      for (const d of doors) d.g.position.x = d.s * (DOOR / 2 + doorK * (DOOR - 0.15));
      if (!shown) return;
      const T = S.nowS(); S.U.uT.value = T % S.TP;
      for (const l of live) l.upd(T, dt);
      for (const s of schools) s.update(T, dt);
      bub.update(T);
      for (const o of jellies) {
        const ph = (((T / o.per) + o.p) % 1 + 1) % 1, cc = ph < 0.22 ? Math.sin((ph / 0.22) * Math.PI / 2) : Math.cos(((ph - 0.22) / 0.78) * Math.PI / 2);
        o.j.position.set(o.x + Math.sin(T * o.w + o.p * 6) * 0.5, o.y0 + Math.sin(T * 0.07 + o.p * 9) * 0.7 + cc * 0.22, o.z + Math.cos(T * o.w * 0.8 + o.p * 4) * 0.8);
        o.j.rotation.set(Math.sin(T * 0.3 + o.p * 5) * 0.15, T * 0.1 + o.p, Math.cos(T * 0.25 + o.p * 3) * 0.15);
        o.j.userData.anim(T, ph);
      }
      octo.position.set(octoAt[0] + Math.sin(T * 0.05) * 1.1, Y0 + 0.1, octoAt[1] + Math.sin(T * 0.037) * 0.4); octo.rotation.y = Math.PI / 2 + Math.sin(T * 0.05) * 0.4; octo.userData.anim(T);
      for (const hs of horses) { hs.h.position.set(hs.x + Math.sin(T * 0.13 + hs.p) * 0.35, hs.y + Math.sin(T * 0.9 + hs.p) * 0.22, hs.z + Math.cos(T * 0.11 + hs.p) * 0.2); hs.h.rotation.set(Math.sin(T * 0.7 + hs.p) * 0.08, (hs.z > TANKS.reef.z0 && hs.z < TANKS.reef.z1 && hs.x > -10 && hs.x < 10 ? 0 : -Math.PI / 2) + Math.sin(T * 0.1 + hs.p) * 0.5, 0); hs.h.userData.anim(T); }
      { const cx = crabAt[0] + Math.sin(T * 0.2) * 1.6, spd = Math.abs(Math.cos(T * 0.2) * 0.32); crab.position.set(cx, Y0 + 0.05, crabAt[1]); crab.userData.anim(T, spd); }
      { const hz = hermitAt[1] + Math.sin(T * 0.06) * 0.5, dz = Math.cos(T * 0.06); hermit.position.set(hermitAt[0] + Math.sin(T * 0.045) * 1.2, Y0 + 0.05, hz); hermit.rotation.y = Math.atan2(Math.cos(T * 0.045) * 0.054, dz * 0.03); hermit.userData.anim(T, 0.05); }
      { const f = ((T / 14) % 1 + 1) % 1, out = f < 0.15 ? f / 0.15 : f < 0.55 ? 1 : f < 0.7 ? 1 - (f - 0.55) / 0.15 : 0, e = out * out * (3 - 2 * out);
        eel.position.set(cave.x + 0.1, Y0 + 0.55, cave.z - 0.2 + e * 0.75); eel.rotation.y = Math.sin(T * 0.8) * 0.25 * e; eel.userData.anim(T); }
      rayM.opacity = 0.12 + Math.sin(T * 0.5) * 0.05;
      causM[0].map.offset.set(T * 0.02, T * 0.013); causM[1].map.offset.set(-T * 0.015, T * 0.021);
      backs.jelly.color.setHSL((0.62 + Math.sin(T * 0.05) * 0.1 + 1) % 1, 0.7, 0.62);
      // 직원: 가까운 사람을 바라보고, 처음 다가오면 인사
      let best = null, bd = 9;
      for (const p of people) { const q = aqLocal(p.x, p.z), d = Math.hypot(q.lx - STAFF.lx, q.lz - STAFF.lz); if (d < bd) { bd = d; best = q; } }
      const want = best ? Math.atan2(best.lx - STAFF.lx, best.lz - STAFF.lz) : -Math.PI / 2;
      let dd = want - staff.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); staff.g.rotation.y += dd * Math.min(1, dt * 3);
      const myD = Math.hypot(L.lx - STAFF.lx, L.lz - STAFF.lz);
      if (myD < 5.5 && t > greetAt) { greetAt = t + 25; staffSay(0); }
      waveT = Math.max(0, waveT - dt);
      staff.update(dt, { moving: false, pose: waveT > 0 ? 'emo:hello' : null });
    },
  };
}
