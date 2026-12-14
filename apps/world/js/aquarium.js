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
export const AQ = { x: -(BX + 0.5), z: 0, ry: Math.PI / 2, W: 17, D: 40, H: 9 };
export const aqLocal = (x, z) => ({ lx: AQ.z - z, lz: x - AQ.x });
export const aqWorld = (lx, lz) => ({ x: AQ.x + lz, z: AQ.z - lx });
const L2W = (x0, x1, z0, z1) => ({ x0: AQ.x + z0, x1: AQ.x + z1, z0: AQ.z - x1, z1: AQ.z - x0 });
export const AQ_HALF = 17.5;
const BZ = PARK.z1 + 24;
// 공원 밖에서 걸을 수 있는 곳: 건물 앞면까지(울타리는 map.js 의 문 틈 있는 rects)
export const CITY_WALK = { x0: -(BX - 0.6), x1: BX - 0.6, z0: -(BZ - 0.6), z1: BZ - 0.6 }; // 세계 z 로 이 안이면 건물 자리(city.js 가 이 줄을 비운다)

const Y0 = 0.5, YT = 5.6, YW = 5.2, CEIL = 6.2, DOOR = 2.2;
// 물은 ㄷ자 한 덩어리: 왼쪽 팔(바다)·안쪽(산호초)·오른쪽 팔(해파리)이 이어진다. 유리는 모서리를 둥글린 통유리 한 줄
// 구역(동물이 머무는 상자 x0..z1, 유리 위치 gx 와 유리 범위 g)
const HX = 9, BACK = -31, OUTX = 16.4, OUTZ = -39.4, NOOK = -4.2, LEFT_END = -1;
const TANKS = {
  ocean: { x0: -OUTX, x1: -HX, z0: BACK, z1: LEFT_END, gx: 'x1', g: [BACK, LEFT_END], name: 'OCEAN' },
  reef: { x0: -OUTX, x1: OUTX, z0: OUTZ, z1: BACK, gx: 'z1', g: [-HX, HX], name: 'CORAL REEF' },
  jelly: { x0: HX, x1: OUTX, z0: BACK, z1: NOOK, gx: 'x0', g: [BACK, NOOK], name: 'JELLYFISH' },
};
const STAFF = { lx: 13.6, lz: -2.3 };
const LINES = ['어서 오세요! EP 아쿠아리움입니다.', '돌고래는 ㄷ자 수조를 한 바퀴씩 돌아요.', '복어는 가끔 빵빵하게 부풀어요.', '콧수염 난 물고기를 찾아보세요!', '해파리는 오른쪽 수조에 있어요.', '유리를 톡 치면 물고기가 놀라요.', '문어는 색이 천천히 바뀌어요.', '곰치가 바위 구멍에서 빼꼼 나와요.', '상어는 바닥 가까이 천천히 다녀요.'];

const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const box = (w, h, d, m, x, y, z) => { const o = mk(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const plane = (w, h, m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.castShadow = false; o.receiveShadow = false; return o; };
const textTex = (t, { w = 1024, h = 160, size = 120, color = '#fff', bg = null, font = '900' } = {}) => tex(w, h, (x) => {
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${font} ${size}px Montserrat, Inter, system-ui, sans-serif`; x.fillText(t, w / 2, h / 2 + size * 0.04);
});
// 꺾은선의 모서리를 둥글려(2차 베지어) step 간격으로 촘촘히: [[x,z]...] → [[x,z]...]
function roundLine(pts, r, step = 0.3) {
  const out = [], seg = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let i = out.length ? 1 : 0; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); };
  let cur = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], a = pts[i - 1], b = pts[i + 1];
    const la = Math.hypot(p[0] - a[0], p[1] - a[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), rr = Math.min(r, la / 2, lb / 2);
    const A = [p[0] + (a[0] - p[0]) * rr / la, p[1] + (a[1] - p[1]) * rr / la], B = [p[0] + (b[0] - p[0]) * rr / lb, p[1] + (b[1] - p[1]) * rr / lb];
    seg(cur, A);
    const n = Math.max(4, Math.ceil(rr * 2.2 / step));
    for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
    cur = B;
  }
  seg(cur, pts[pts.length - 1]);
  return out;
}
// 각 점의 길이·진행 방향 왼쪽 법선(-dz, dx): ㄷ자를 따라가면 늘 홀(안쪽) 쪽
function lineInfo(pts) {
  const s = [0], n = [];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; n.push([-dz / l, dx / l]); }
  return { s, n, L: s[s.length - 1] };
}
// 세로 띠(y0..y1): 앞면이 법선 쪽. col(x, z, v) 가 있으면 정점 색
function ribbon(pts, y0, y1, { off = 0, uScale = 4, col = null } = {}) {
  const { s, n } = lineInfo(pts), pos = [], uv = [], cs = [], idx = [];
  pts.forEach(([x, z], i) => {
    const X = x + n[i][0] * off, Z = z + n[i][1] * off;
    pos.push(X, y0, Z, X, y1, Z); uv.push(s[i] / uScale, 0, s[i] / uScale, 1);
    if (col) { const a = col(x, z, 0), b = col(x, z, 1); cs.push(a.r, a.g, a.b, b.r, b.g, b.b); }
    if (i) { const k = 2 * i; idx.push(k - 2, k, k + 1, k - 2, k + 1, k - 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// 바닥에 눕힌 띠(법선 쪽으로 d0..d1 만큼): 홀 바닥 물빛
function flatStrip(pts, y, d0, d1, col) {
  const { s, n } = lineInfo(pts), pos = [], uv = [], cs = [], idx = [];
  pts.forEach(([x, z], i) => {
    pos.push(x + n[i][0] * d0, y, z + n[i][1] * d0, x + n[i][0] * d1, y, z + n[i][1] * d1);
    uv.push(s[i] / 3, d0 / 3, s[i] / 3, d1 / 3); cs.push(...col(0), ...col(1));
    if (i) { const k = 2 * i; idx.push(k - 2, k + 1, k, k - 2, k - 1, k + 1); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// ㄷ자 물 바닥·수면 모양(위에서 본 다각형): 바깥 벽 선 + 유리 선(거꾸로)
const OUT_LINE = roundLine([[-OUTX, LEFT_END], [-OUTX, OUTZ], [OUTX, OUTZ], [OUTX, NOOK]], 3.0);
const GLASS_LINE = roundLine([[-HX, LEFT_END], [-HX, BACK], [HX, BACK], [HX, NOOK]], 1.6);
const MID_LINE = roundLine([[-12.7, -2.6], [-12.7, -35.2], [12.7, -35.2], [12.7, -6.2]], 3.4, 0.5);
function uShape() {
  const sh = new THREE.Shape(), poly = [...OUT_LINE, ...[...GLASS_LINE].reverse()];
  poly.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
  return new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2); // (x, y) → (x, 0, -y) = (lx, 0, lz)
}
// 구역 색: 왼팔 바다 → 안쪽 산호초 → 오른팔 해파리(깊은 남색)
const ZC = { ocean: ['#8fd0f2', '#164f8c'], reef: ['#86dcea', '#1f7aa6'], jelly: ['#3b4aa0', '#0b1130'] };
const ZCc = Object.fromEntries(Object.entries(ZC).map(([k, [a, b]]) => [k, [new THREE.Color(a), new THREE.Color(b)]]));
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function zoneColor(x, z, v) { // v: 0 아래, 1 위
  const side = x < 0 ? ZCc.ocean : ZCc.jelly, k = smooth(-27, -35, z), c = new THREE.Color();
  const top = side[0].clone().lerp(ZCc.reef[0], k), bot = side[1].clone().lerp(ZCc.reef[1], k);
  return c.copy(bot).lerp(top, v * v * 0.85);
}
// 안내판 그림(간단한 실루엣)
function plaqueTex(kind, ko, en, color) {
  return tex(512, 320, (x, w, h) => {
    x.fillStyle = '#0d2a4a'; x.beginPath(); x.roundRect(0, 0, w, h, 26); x.fill();
    x.strokeStyle = '#2b78bf'; x.lineWidth = 8; x.beginPath(); x.roundRect(6, 6, w - 12, h - 12, 22); x.stroke();
    x.save(); x.translate(130, 160); x.fillStyle = color;
    const fish = (l, hh) => { x.beginPath(); x.ellipse(0, 0, l, hh, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(-l * 0.8, 0); x.lineTo(-l * 1.5, -hh * 0.9); x.lineTo(-l * 1.5, hh * 0.9); x.fill(); };
    if (kind === 'jelly') { x.beginPath(); x.arc(0, -10, 60, Math.PI, 0); x.fill(); x.strokeStyle = color; x.lineWidth = 7; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * 22, -10); x.quadraticCurveTo(i * 22 + 14, 40, i * 22 - 4, 90); x.stroke(); } }
    else if (kind === 'octo') { x.beginPath(); x.ellipse(0, -30, 52, 58, 0, 0, 7); x.fill(); x.strokeStyle = color; x.lineWidth = 12; x.lineCap = 'round'; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(i * 12, 10); x.quadraticCurveTo(i * 24, 60, i * 30 + 12, 80); x.stroke(); } }
    else if (kind === 'turtle') { x.beginPath(); x.ellipse(0, 0, 70, 50, 0, 0, 7); x.fill(); x.beginPath(); x.arc(80, -6, 20, 0, 7); x.fill(); for (const [a, b] of [[-45, -45], [45, -45], [-45, 45], [45, 45]]) { x.beginPath(); x.ellipse(a, b, 22, 11, a * b > 0 ? 0.6 : -0.6, 0, 7); x.fill(); } x.fillStyle = 'rgba(0,0,0,.18)'; x.beginPath(); x.ellipse(0, 0, 44, 30, 0, 0, 7); x.fill(); }
    else if (kind === 'dolphin' || kind === 'shark') { x.rotate(-0.12); fish(78, 28); x.beginPath(); x.moveTo(-10, -22); x.lineTo(kind === 'shark' ? 10 : 4, -64); x.lineTo(28, -22); x.fill(); }
    else if (kind === 'eel') { x.strokeStyle = color; x.lineWidth = 26; x.lineCap = 'round'; x.beginPath(); x.moveTo(-90, 30); x.bezierCurveTo(-40, -50, 20, 60, 80, -10); x.stroke(); }
    else fish(62, kind === 'puffer' ? 52 : 36);
    if (kind === 'clown') { x.fillStyle = '#fff'; for (const bx of [-30, 0, 30]) x.fillRect(bx - 6, -34, 12, 68); }
    if (kind !== 'jelly' && kind !== 'octo' && kind !== 'eel') { x.fillStyle = '#111'; x.beginPath(); x.arc(kind === 'turtle' ? 86 : 38, -8, 7, 0, 7); x.fill(); }
    x.restore();
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
    x.font = "800 58px 'Asta Sans', Inter, system-ui, sans-serif"; x.fillText(ko, 250, 150);
    x.font = '600 30px Inter, system-ui, sans-serif'; x.fillStyle = '#9fd3ff'; x.fillText(en, 252, 200);
  });
}
// 실내 정적 부품을 재질별로 한 덩어리로(그림자 받지 않음)
function flatten(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), by = new Map();
  group.traverse((o) => {
    if (!o.isMesh || o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(n)) g.deleteAttribute(n);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (o.material.vertexColors && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    if (!o.material.vertexColors) g.deleteAttribute('color');
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(g);
  });
  const out = new THREE.Group();
  for (const [m, list] of by) { const me = new THREE.Mesh(mergeGeometries(list, false), m); me.castShadow = false; me.receiveShadow = false; me.renderOrder = list[0].userData?.ro || 0; out.add(me); }
  // 셰이더가 붙은 것은 그대로 옮긴다
  const keep = []; group.traverse((o) => { if (o.isMesh && o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) keep.push(o); });
  for (const o of keep) { const wp = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); o.parent.remove(o); wp.decompose(o.position, o.quaternion, o.scale); out.add(o); }
  return out;
}

// 물고기 모자: 머리 위에 앉은 파란 물고기(입은 앞 이마 위, 갈라진 꼬리는 뒤통수 밖으로), 등·옆 지느러미, 앞쪽에 큰 동그란 눈
function fishHat() {
  const g = new THREE.Group(), blue = lit('#1e8cff', { flat: false, rough: 0.45 }), belly = lit('#bfe3ff', { flat: false, rough: 0.5 }), fin = lit('#1670d6', { flat: false, rough: 0.5 });
  const white = lit('#ffffff', { flat: false, rough: 0.3 }), black = lit('#111111', { flat: false, rough: 0.2 });
  const b = mk(new THREE.SphereGeometry(1, 24, 16), blue); b.scale.set(0.205, 0.135, 0.27); g.add(b);
  const bl = mk(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), belly); bl.scale.set(0.207, 0.137, 0.272); g.add(bl);
  // 꼬리(뒤, 위아래로 갈라짐): 옆에서 본 모양을 x 로 얇게
  const ts = new THREE.Shape(); ts.moveTo(0, 0); ts.lineTo(-0.17, 0.13); ts.quadraticCurveTo(-0.12, 0, -0.17, -0.11); ts.lineTo(0, 0);
  const tg = new THREE.ExtrudeGeometry(ts, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 8 }).translate(0, 0, -0.015).rotateY(Math.PI / 2);
  const t = mk(tg, fin); t.position.set(0, 0.02, -0.24); g.add(t);
  // 등지느러미
  const ds = new THREE.Shape(); ds.moveTo(-0.12, 0); ds.quadraticCurveTo(-0.02, 0.12, 0.1, 0); ds.lineTo(-0.12, 0);
  const d = mk(new THREE.ExtrudeGeometry(ds, { depth: 0.016, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }).translate(0, 0, -0.008).rotateY(Math.PI / 2), fin); d.position.set(0, 0.12, -0.02); g.add(d);
  // 옆지느러미
  for (const s of [-1, 1]) { const f = mk(new THREE.SphereGeometry(1, 12, 8), fin); f.scale.set(0.012, 0.045, 0.08); f.position.set(s * 0.2, -0.02, 0.02); f.rotation.set(0.3, s * 0.5, s * 0.5); g.add(f); }
  // 눈: 앞쪽 양옆 위에 큰 흰 눈 + 검은 눈동자(앞을 봄)
  for (const s of [-1, 1]) {
    const e = mk(new THREE.SphereGeometry(0.052, 18, 12), white); e.position.set(s * 0.12, 0.075, 0.19); g.add(e);
    const p = mk(new THREE.SphereGeometry(0.027, 14, 10), black); p.position.set(s * 0.13, 0.08, 0.232); g.add(p);
    const hl = mk(new THREE.SphereGeometry(0.008, 8, 6), white); hl.position.set(s * 0.12, 0.093, 0.255); g.add(hl);
  }
  // 입(앞 끝 작은 고리)
  const m = mk(new THREE.TorusGeometry(0.028, 0.009, 8, 16), lit('#0b4c99', { flat: false })); m.position.set(0, -0.01, 0.268); g.add(m);
  g.position.set(0, 0.17, -0.01);
  return g;
}

export function buildAquarium(statics, scene) {
  const few = Q.tier === 'low' || Q.touch;
  // ── 겉(정적, bake) ──
  const ext = new THREE.Group(); ext.position.set(AQ.x, 0, AQ.z); ext.rotation.y = AQ.ry; statics.add(ext);
  const W = AQ.W, D = AQ.D, H = AQ.H, AT = 5.0, ATH = 7.0; // 가운데 유리 아트리움 반폭·높이
  const wallM = lit('#0b5394', { rough: 0.7 }), darkM = lit('#083a69', { rough: 0.8 }), whiteM = lit('#f4f7fb', { rough: 0.5 });
  const granT = tex(256, 256, (x, w, h) => { x.fillStyle = '#8d9299'; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 2600; i++) { const v = 90 + r() * 110 | 0; x.fillStyle = `rgba(${v},${v},${v + 6},.55)`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } });
  granT.wrapS = granT.wrapT = THREE.RepeatWrapping; granT.repeat.set(8, 1);
  const granM = new THREE.MeshStandardMaterial({ map: granT, roughness: 0.55 });
  const brassM = new THREE.MeshStandardMaterial({ color: '#c99a3c', metalness: 0.85, roughness: 0.3 });
  // 벽: 앞벽은 아트리움 자리를 비우고, 옆·뒤·지붕
  for (const s of [-1, 1]) ext.add(box(W - AT, H, 0.4, wallM, s * (W + AT) / 2, H / 2, -0.2));
  ext.add(box(2 * AT, H - ATH, 0.4, wallM, 0, ATH + (H - ATH) / 2, -0.2));
  ext.add(box(0.4, H, D, wallM, -W + 0.2, H / 2, -D / 2), box(0.4, H, D, wallM, W - 0.2, H / 2, -D / 2), box(2 * W, H, 0.4, wallM, 0, H / 2, -D + 0.2));
  ext.add(box(2 * W + 0.3, 0.4, D + 0.3, darkM, 0, H + 0.2, -D / 2)); // 지붕
  // 앞면 패널: 세로 물결 부조 무늬(#0B5394 위 밝은 물결 줄)
  const reliefT = tex(512, 512, (x, w, h) => {
    x.fillStyle = '#0b5394'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { const cx = (i + 0.5) * w / 8; const g = x.createLinearGradient(cx - 24, 0, cx + 24, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.45, 'rgba(160,210,255,.28)'); g.addColorStop(0.55, 'rgba(0,20,60,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.strokeStyle = g; x.lineWidth = 34; x.beginPath(); for (let y = 0; y <= h; y += 8) { const xx = cx + Math.sin(y / 46 + i) * 12; y ? x.lineTo(xx, y) : x.moveTo(xx, y); } x.stroke(); }
  }); reliefT.wrapS = reliefT.wrapT = THREE.RepeatWrapping; reliefT.repeat.set(3, 2);
  const reliefM = new THREE.MeshStandardMaterial({ map: reliefT, roughness: 0.6 });
  for (const s of [-1, 1]) { const p = plane(W - AT, H - 0.6, reliefM); p.position.set(s * (W + AT) / 2, 0.6 + (H - 0.6) / 2, 0.01); ext.add(p); }
  // 아트리움: 안에서 빛나는 푸른 유리(가는 멀리언 + 물고기 그림자)
  const atT = tex(512, 512, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#bfe9ff'); g.addColorStop(0.55, '#5fb4ea'); g.addColorStop(1, '#2b78bf'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = rng(21); x.fillStyle = 'rgba(10,50,100,.35)';
    for (let i = 0; i < 9; i++) { const fx = 40 + r() * 430, fy = 40 + r() * 300, sz = 10 + r() * 18, d = r() < 0.5 ? 1 : -1; x.beginPath(); x.ellipse(fx, fy, sz * 1.5, sz, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(fx - d * sz, fy); x.lineTo(fx - d * sz * 2.4, fy - sz); x.lineTo(fx - d * sz * 2.4, fy + sz); x.fill(); }
    x.strokeStyle = 'rgba(230,245,255,.85)'; x.lineWidth = 6; for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(i * w / 5, 0); x.lineTo(i * w / 5, h); x.stroke(); } for (let j = 1; j < 4; j++) { x.beginPath(); x.moveTo(0, j * h / 4); x.lineTo(w, j * h / 4); x.stroke(); }
  });
  const atM = new THREE.MeshStandardMaterial({ map: atT, emissive: '#ffffff', emissiveMap: atT, emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.2 });
  for (const s of [-1, 1]) { const p = plane(AT - DOOR, ATH, atM); p.position.set(s * (AT + DOOR) / 2, ATH / 2, -0.15); ext.add(p); }
  { const p = plane(2 * DOOR, ATH - 3.4, atM); p.position.set(0, 3.4 + (ATH - 3.4) / 2, -0.15); ext.add(p); }
  for (const x of [-AT, -DOOR, DOOR, AT]) ext.add(box(0.22, ATH, 0.3, whiteM, x, ATH / 2, -0.05));
  ext.add(box(2 * AT + 0.2, 0.22, 0.32, whiteM, 0, ATH, -0.05), box(2 * DOOR, 0.16, 0.3, whiteM, 0, 3.42, -0.05));
  // 화강암 밑단·입구 계단(아주 낮게)
  ext.add(box(2 * W + 0.2, 0.6, 0.5, granM, 0, 0.3, 0.05));
  ext.add(box(2 * AT + 1.6, 0.06, 2.0, granM, 0, 0.03, 1.0), box(2 * AT - 0.4, 0.11, 1.0, granM, 0, 0.055, 0.5));
  // 물결 차양(앞 가장자리가 물결)
  { const sh = new THREE.Shape(), x0 = -AT - 0.6, x1 = AT + 0.6; sh.moveTo(x0, 0); for (let i = 0; i <= 40; i++) { const x = x0 + (x1 - x0) * i / 40; sh.lineTo(x, 2.3 + Math.sin(x * 1.15) * 0.32); } sh.lineTo(x1, 0); sh.lineTo(x0, 0);
    const c = mk(new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 4 }).rotateX(Math.PI / 2), whiteM); c.position.set(0, 4.05, 0); ext.add(c);
    const led = new THREE.MeshBasicMaterial({ color: '#7fd0ff' });
    for (let i = 0; i < 7; i++) { const x = -AT + 0.4 + i * (2 * AT - 0.8) / 6, d = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), led); d.rotation.x = Math.PI / 2; d.position.set(x, 3.84, 1.1); ext.add(d); } }
  // 둥근 창(놋쇠 테) — 양쪽 패널에 셋씩
  const portT = tex(256, 256, (x, w, h) => {
    const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); g.addColorStop(0, '#8fd3f5'); g.addColorStop(1, '#2b78bf'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = rng(12); x.fillStyle = 'rgba(11,40,80,.55)';
    for (let i = 0; i < 5; i++) { const fx = 40 + r() * 170, fy = 50 + r() * 150, s = 14 + r() * 16, d = r() < 0.5 ? 1 : -1; x.beginPath(); x.ellipse(fx, fy, s * 1.4, s, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(fx - d * s, fy); x.lineTo(fx - d * s * 2.3, fy - s * 0.9); x.lineTo(fx - d * s * 2.3, fy + s * 0.9); x.fill(); }
    const hl = x.createLinearGradient(0, 0, w, h); hl.addColorStop(0.2, 'rgba(255,255,255,.35)'); hl.addColorStop(0.35, 'rgba(255,255,255,0)'); x.fillStyle = hl; x.fillRect(0, 0, w, h);
  });
  const portM = new THREE.MeshStandardMaterial({ map: portT, emissive: '#ffffff', emissiveMap: portT, emissiveIntensity: 0.55, roughness: 0.15 });
  for (const s of [-1, 1]) for (const px of [8.9, 12.1, 15.2]) {
    const x = s * px, p = new THREE.Mesh(new THREE.CircleGeometry(1.0, 36), portM); p.position.set(x, 2.5, 0.05); ext.add(p);
    const rr = mk(new THREE.TorusGeometry(1.06, 0.13, 10, 40), brassM); rr.position.set(x, 2.5, 0.07); ext.add(rr);
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, b = mk(new THREE.SphereGeometry(0.045, 8, 6), brassM); b.position.set(x + Math.cos(a) * 1.06, 2.5 + Math.sin(a) * 1.06, 0.19); ext.add(b); }
  }
  // 세로 배너(돌고래·해파리)
  const banner = (kind) => tex(256, 640, (x, w, h) => {
    x.fillStyle = kind === 'dol' ? '#2b78bf' : '#3b2a7a'; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(255,255,255,.14)'; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(40 + (i * 53) % 200, 80 + i * 90, 10 + (i % 3) * 6, 0, 7); x.fill(); }
    x.fillStyle = '#fff';
    if (kind === 'dol') { x.save(); x.translate(w / 2, 280); x.rotate(-0.6); x.beginPath(); x.ellipse(0, 0, 95, 36, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(-80, 0); x.lineTo(-140, -40); x.lineTo(-130, 0); x.lineTo(-140, 40); x.fill(); x.beginPath(); x.moveTo(-10, -30); x.lineTo(10, -80); x.lineTo(35, -30); x.fill(); x.beginPath(); x.ellipse(98, 6, 26, 12, 0, 0, 7); x.fill(); x.fillStyle = '#2b78bf'; x.beginPath(); x.arc(62, -8, 7, 0, 7); x.fill(); x.restore(); }
    else { x.beginPath(); x.arc(w / 2, 250, 84, Math.PI, 0); x.quadraticCurveTo(w / 2, 280, w / 2 - 84, 250); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.lineCap = 'round'; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(w / 2 + i * 22, 262); x.bezierCurveTo(w / 2 + i * 22 + 26, 330, w / 2 + i * 22 - 26, 390, w / 2 + i * 26, 450); x.stroke(); } }
    x.font = '900 40px Montserrat, Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(kind === 'dol' ? 'DOLPHIN' : 'JELLYFISH', w / 2, 560);
    x.font = '700 22px Inter, system-ui, sans-serif'; x.fillText('EP AQUARIUM', w / 2, 600);
  });
  for (const [s, kind] of [[-1, 'dol'], [1, 'jel']]) {
    const p = plane(1.4, 3.5, new THREE.MeshStandardMaterial({ map: banner(kind), roughness: 0.7, side: THREE.DoubleSide })); p.position.set(s * 6.35, 4.6, 0.32); ext.add(p);
    ext.add(box(1.7, 0.07, 0.07, brassM, s * 6.35, 6.38, 0.32), box(1.7, 0.07, 0.07, brassM, s * 6.35, 2.83, 0.32));
    for (const dx of [-0.8, 0.8]) ext.add(box(0.06, 0.06, 0.34, brassM, s * 6.35 + dx, 6.38, 0.14));
  }
  // 빛나는 간판 상자(아트리움 위) + 물결 띠 + 난간 조명
  const signT = tex(2048, 320, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0e5fae'); g.addColorStop(1, '#083f7a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '900 210px Montserrat, Inter, system-ui, sans-serif';
    const tw = x.measureText('AQUARIUM').width, x0 = (w - tw) / 2 + 150; x.fillText('AQUARIUM', x0, h / 2 + 10);
    const fx = x0 - 230, fy = h / 2; x.beginPath(); x.ellipse(fx, fy, 100, 70, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(fx + 66, fy); x.lineTo(fx + 168, fy - 72); x.lineTo(fx + 168, fy + 72); x.fill();
    x.fillStyle = '#0b5394'; x.beginPath(); x.arc(fx - 48, fy - 14, 15, 0, 7); x.fill();
  });
  const signM = new THREE.MeshStandardMaterial({ map: signT, roughness: 0.4, emissive: '#ffffff', emissiveMap: signT, emissiveIntensity: 0.7 });
  ext.add(box(16.6, 1.95, 0.5, darkM, 0, 7.95, 0.2));
  { const p = plane(16.2, 1.6, signM); p.position.set(0, 7.95, 0.46); ext.add(p); }
  const waveTx = tex(1024, 64, (x, w, h) => { x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 4) x.lineTo(i, h * 0.45 + Math.sin(i / 40) * h * 0.25); x.lineTo(w, h); x.fill(); });
  const waveM = new THREE.MeshStandardMaterial({ map: waveTx, transparent: true, alphaTest: 0.5, roughness: 0.6 });
  for (const s of [-1, 1]) { const p = plane(W - 8.3, 0.8, waveM); p.position.set(s * (W + 8.3) / 2, H - 0.62, 0.03); ext.add(p); }
  ext.add(box(2 * W + 0.3, 0.55, 0.35, darkM, 0, H + 0.27, 0.0));
  ext.add(mk(new THREE.BoxGeometry(2 * W + 0.2, 0.07, 0.06), new THREE.MeshBasicMaterial({ color: '#8fd8ff' })).translateY(H + 0.05).translateZ(0.2));
  // 화분·볼라드
  const bushM = lit('#4f8a3a', { flat: false, rough: 0.9 });
  for (const s of [-1, 1]) {
    ext.add(box(2.2, 0.7, 0.9, granM, s * 7.2, 0.35, 1.35));
    for (let i = 0; i < 4; i++) { const b = mk(new THREE.SphereGeometry(0.38, 12, 8), bushM); b.position.set(s * 7.2 + (i - 1.5) * 0.48, 0.85, 1.35 + (i % 2 ? 0.1 : -0.1)); b.scale.y = 0.85; ext.add(b); }
    for (const bx of [3.1, 4.5]) { const b = mk(new THREE.CylinderGeometry(0.11, 0.13, 0.8, 12), lit('#1d2733', { flat: false })); b.position.set(s * bx, 0.4, 3.4); ext.add(b); const c = mk(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), brassM); c.position.set(s * bx, 0.8, 3.4); ext.add(c); }
  }
  // 지붕 위 큰 파란 물고기(직원 모자와 같은 물고기)
  { const f = S.makeFish({ c: '#1e8cff', s: '#ffffff', n: 0, L: 4.6, H: 0.62, T: 0.36, tail: '#1e8cff', eye: 0.06, ei: 0.15, dorsal: 0.3, fin: '#1670d6' }); f.position.set(0, H + 2.2, -2.5); f.rotation.y = Math.PI / 2; f.traverse((o) => { if (o.isMesh) o.castShadow = true; }); ext.add(f);
    ext.add(box(0.12, 1.6, 0.12, brassM, -0.6, H + 1.0, -2.5), box(0.12, 1.6, 0.12, brassM, 0.6, H + 1.0, -2.5)); }

  // ── 안(움직이는 쪽 그룹: 직접 그림, 멀면 숨김) ──
  const room = new THREE.Group(); room.position.set(AQ.x, 0, AQ.z); room.rotation.y = AQ.ry; room.name = 'aquarium'; scene.add(room);
  const inner = new THREE.Group();
  const floorT = tex(128, 128, (x, w, h) => { x.fillStyle = '#1a2d47'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 2; x.strokeRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.03)'; x.fillRect(0, 0, w / 2, h / 2); x.fillRect(w / 2, h / 2, w / 2, h / 2); }); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(17, 20);
  const floorM = new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.25, metalness: 0.15 });
  { const f = plane(2 * W - 0.3, D - 0.3, floorM); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.055, -D / 2); inner.add(f); }
  const ceilM = new THREE.MeshBasicMaterial({ color: '#0f2440' });
  { const c = plane(2 * W - 0.8, D - 0.8, ceilM); c.rotation.x = Math.PI / 2; c.position.set(0, CEIL, -D / 2); inner.add(c); }
  // 천장 물결 조명(홀 가운데 세 줄)
  const coveT = tex(64, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.strokeStyle = '#9fdcff'; x.lineWidth = 10; x.beginPath(); for (let y = 0; y <= h; y += 4) { const xx = w / 2 + Math.sin(y / 34) * w * 0.28; y ? x.lineTo(xx, y) : x.moveTo(xx, y); } x.stroke(); });
  coveT.wrapT = THREE.RepeatWrapping; coveT.repeat.set(1, 5);
  const coveM = new THREE.MeshBasicMaterial({ map: coveT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 });
  for (const x of [-4.5, 0, 4.5]) { const c = plane(0.9, 28, coveM); c.rotation.x = Math.PI / 2; c.position.set(x, CEIL - 0.02, -16.5); inner.add(c); }
  const liningM = new THREE.MeshStandardMaterial({ color: '#142a45', roughness: 0.85 });
  for (const s of [-1, 1]) { const p = plane(W - DOOR - 0.4, CEIL, liningM); p.rotation.y = Math.PI; p.position.set(s * (W + DOOR - 0.4) / 2, CEIL / 2, -0.41); inner.add(p); }
  { const p = plane(DOOR * 2, CEIL - 3.4, liningM); p.rotation.y = Math.PI; p.position.set(0, 3.4 + (CEIL - 3.4) / 2, -0.41); inner.add(p); }
  { const p = plane(-NOOK - 0.4, CEIL, liningM); p.rotation.y = -Math.PI / 2; p.position.set(16.59, CEIL / 2, (NOOK - 0.4) / 2); inner.add(p); } // 직원 칸 오른쪽 벽
  { const p = plane(OUTX + 0.4 - HX, CEIL, liningM); p.position.set((HX + OUTX + 0.4) / 2, CEIL / 2, NOOK + 0.02); inner.add(p); } // 직원 칸 뒤 벽
  { const p = plane(-LEFT_END - 0.4, CEIL, liningM); p.rotation.y = Math.PI / 2; p.position.set(-HX - 0.02, CEIL / 2, (LEFT_END - 0.4) / 2); inner.add(p); } // 왼팔 끝 벽
  // 의자(긴 벤치: 양 팔 쪽 둘씩 + 산호초 앞 하나)
  const benchM = lit('#3a2a1e', { rough: 0.7 }), legM = lit('#1b1f24');
  const BENCH = [[-4.2, -10, 'z'], [-4.2, -21, 'z'], [4.2, -10, 'z'], [4.2, -21, 'z'], [0, -26.5, 'x']];
  for (const [x, z, a] of BENCH) {
    const w = a === 'x' ? 3.4 : 0.7, d = a === 'x' ? 0.7 : 3.4; inner.add(box(w, 0.12, d, benchM, x, 0.46, z));
    for (const s of [-1, 1]) inner.add(box(a === 'x' ? 0.12 : 0.6, 0.42, a === 'x' ? 0.6 : 0.12, legM, x + (a === 'x' ? s * 1.5 : 0), 0.21, z + (a === 'x' ? 0 : s * 1.5)));
  }
  // 카운터(파란 AQUARIUM 상자) + 직원 뒤 선반의 물고기 인형
  inner.add(box(0.8, 1.1, 3.6, lit('#0b5394', { rough: 0.6 }), 10.6, 0.55, -2.4), box(1.0, 0.08, 3.8, whiteM, 10.6, 1.14, -2.4));
  { const p = plane(3.3, 0.6, new THREE.MeshBasicMaterial({ map: textTex('AQUARIUM', { size: 118 }), transparent: true, alphaTest: 0.4 })); p.rotation.y = -Math.PI / 2; p.position.set(10.18, 0.6, -2.4); inner.add(p); }
  const shelfM = lit('#e8eef5', { rough: 0.6 });
  for (const y of [1.3, 2.1]) {
    inner.add(box(0.42, 0.06, 3.2, shelfM, 16.15, y, -2.3));
    ['#ff8a3d', '#1e8cff', '#ffd400', '#ff6fa3', '#6ac2a8'].forEach((c, i) => { const f = S.makeFish({ c, s: '#ffffff', n: i % 2 ? 3 : 0, L: 0.36, H: 0.75, eye: 0.09 }); f.position.set(16.1, y + 0.17, -3.5 + i * 0.6); f.rotation.y = -Math.PI / 2 + (i % 2 ? 0.3 : -0.3); inner.add(f); });
  }
  { const p = plane(3.0, 1.0, new THREE.MeshBasicMaterial({ map: textTex('TICKETS · GIFTS', { size: 92, color: '#cfe8ff' }), transparent: true, alphaTest: 0.3 })); p.rotation.y = -Math.PI / 2; p.position.set(16.58, 3.1, -2.3); inner.add(p); }

  // ── 물: ㄷ자 한 덩어리(바깥 벽·끝 벽·모래·수면·뚜껑) + 둥근 모서리 통유리 ──
  const wallBM = new THREE.MeshBasicMaterial({ vertexColors: true });
  room.add(new THREE.Mesh(ribbon(OUT_LINE, Y0, YT, { col: zoneColor }), wallBM));
  room.add(new THREE.Mesh(ribbon([[-HX, LEFT_END], [-OUTX, LEFT_END]], Y0, YT, { col: zoneColor }), wallBM));
  room.add(new THREE.Mesh(ribbon([[OUTX, NOOK], [HX, NOOK]], Y0, YT, { col: zoneColor }), wallBM));
  const uGeo = uShape();
  { const lid = new THREE.Mesh(uGeo, new THREE.MeshBasicMaterial({ color: '#1d4f7d', side: THREE.DoubleSide })); lid.position.y = YT; room.add(lid); }
  const sandT = tex(128, 128, (x, w, h) => { x.fillStyle = '#e9d9a8'; x.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? 'rgba(160,130,80,.25)' : 'rgba(255,255,255,.3)'; x.fillRect(r() * w, r() * h, 2, 2); } }); sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(0.4, 0.4);
  { // 모래: 해파리 팔 쪽은 어둡게(정점 색)
    const g = uGeo.clone(), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = x > 0 ? (1 - smooth(-27, -35, z)) * smooth(2, 9, x) : 0, v = 1 - k * 0.62; c[i * 3] = v * (1 - k * 0.1); c[i * 3 + 1] = v; c[i * 3 + 2] = v + k * 0.1; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const sand = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: sandT, roughness: 1, vertexColors: true, emissive: '#ffffff', emissiveMap: sandT, emissiveIntensity: 0.22 })); sand.position.y = Y0 + 0.05; inner.add(sand);
  }
  const caus = S.causticTex();
  const causM = [0, 1].map((i) => { const t = caus.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(i ? 0.3 : 0.42, i ? 0.3 : 0.42); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }); });
  for (const [i, m] of causM.entries()) { const c = new THREE.Mesh(uGeo, m); c.position.y = Y0 + 0.06 + i * 0.005; c.renderOrder = 2; room.add(c); }
  const surfM = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  { const sf = new THREE.Mesh(uGeo, surfM); sf.position.y = YW; room.add(sf); }
  // 통유리(이음새 없음) + 위아래 레일 + 받침·머리 띠 + 바닥 LED
  const glassM = new THREE.MeshStandardMaterial({ color: '#cdeeff', transparent: true, opacity: 0.12, roughness: 0.04, metalness: 0.15, depthWrite: false });
  { const gl = new THREE.Mesh(ribbon(GLASS_LINE, Y0, YT), glassM); gl.renderOrder = 5; room.add(gl); }
  const frameM = lit('#2b78bf', { flat: false, rough: 0.35 }), plinthM = lit('#14365e', { rough: 0.7 });
  inner.add(new THREE.Mesh(ribbon(GLASS_LINE, 0, Y0, { off: 0.02 }), plinthM), new THREE.Mesh(ribbon(GLASS_LINE, YT, CEIL, { off: 0.02 }), plinthM));
  const gCurve = (y, off) => { const { n } = lineInfo(GLASS_LINE); return new THREE.CatmullRomCurve3(GLASS_LINE.map(([x, z], i) => new THREE.Vector3(x + n[i][0] * off, y, z + n[i][1] * off))); };
  for (const y of [Y0, YT]) inner.add(new THREE.Mesh(new THREE.TubeGeometry(gCurve(y, 0.07), 360, 0.085, 8), frameM));
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(gCurve(0.1, 0.12), 360, 0.03, 6), new THREE.MeshBasicMaterial({ color: '#4cc0ff' })));
  // 이름판(유리 위 머리 띠)
  const mid = (a) => (a[0] + a[1]) / 2;
  for (const [k, T] of Object.entries(TANKS)) {
    const np = plane(5.2, 0.5, new THREE.MeshBasicMaterial({ map: textTex(T.name, { size: 96, w: 1024, h: 128 }), transparent: true, alphaTest: 0.3 }));
    if (T.gx === 'z1') np.position.set(0, (YT + CEIL) / 2, BACK + 0.05);
    else { np.position.set(T.gx === 'x1' ? -HX + 0.05 : HX - 0.05, (YT + CEIL) / 2, mid(T.g)); np.rotation.y = T.gx === 'x1' ? Math.PI / 2 : -Math.PI / 2; }
    inner.add(np);
  }
  // 홀 바닥에 일렁이는 물빛(유리 앞, 멀어질수록 사라짐)
  const floorCaus = caus.clone(); floorCaus.needsUpdate = true; floorCaus.wrapS = floorCaus.wrapT = THREE.RepeatWrapping;
  const fcM = new THREE.MeshBasicMaterial({ map: floorCaus, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 });
  { const m = new THREE.Mesh(flatStrip(GLASS_LINE, 0.07, 0.15, 3.4, (v) => (v ? [0, 0, 0] : [0.1, 0.22, 0.32])), fcM); m.renderOrder = 2; room.add(m); }
  // 안내판(유리 앞, 그림 + 이름)
  const PLAQ = [['dolphin', '돌고래', 'Bottlenose Dolphin', '#9aa7b3', -HX, -7], ['turtle', '바다거북', 'Green Sea Turtle', '#6aa84f', -HX, -17], ['shark', '상어', 'Blacktip Reef Shark', '#7d8a96', -HX, -26],
    ['clown', '흰동가리', 'Clownfish', '#ff7a1a', -5, BACK], ['puffer', '복어', 'Pufferfish', '#e8c45a', 0.5, BACK], ['eel', '곰치', 'Moray Eel', '#8a7a3a', 5.5, BACK],
    ['jelly', '해파리', 'Moon Jellyfish', '#ffc3d3', HX, -11], ['octo', '문어', 'Octopus', '#e0704f', HX, -22]];
  const plaques = [];
  for (const [kind, ko, en, c, gx, gz] of PLAQ) {
    const nx = gz === BACK ? 0 : gx < 0 ? 1 : -1, nz = gz === BACK ? 1 : 0, x = gx + nx * 0.7, z = gz + nz * 0.7;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(nx, nz); inner.add(g);
    g.add(box(0.06, 0.95, 0.06, legM, 0, 0.47, 0), box(0.4, 0.04, 0.3, legM, 0, 0.02, 0));
    const p = plane(0.72, 0.45, new THREE.MeshBasicMaterial({ map: plaqueTex(kind, ko, en, c) })); p.position.set(0, 1.05, 0.02); p.rotation.x = -0.6; g.add(p);
    plaques.push([x, z]);
  }
  // 빛줄기(물속, 유리 따라)
  const rayT = tex(32, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const rayM = new THREE.MeshBasicMaterial({ map: rayT, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  if (!few) { const { s, n, L } = lineInfo(GLASS_LINE); for (let d = 2; d < L - 1; d += 4.2) {
    let i = s.findIndex((v) => v >= d); if (i < 0) i = s.length - 1; const [x, z] = GLASS_LINE[i];
    if (x > HX - 0.5 && z > BACK + 3) continue; // 해파리 쪽은 어둡게
    const r = plane(0.7 + (i % 3) * 0.35, YW - 1.2, rayM); r.position.set(x - n[i][0] * 1.4, (YW + 1.2) / 2, z - n[i][1] * 1.4); r.rotation.set(0, Math.atan2(n[i][0], n[i][1]), 0.18); r.renderOrder = 3; room.add(r); } }
  const tankBox = (k, m = 0.15) => { const T = TANKS[k]; return { x0: T.x0 + 0.2 + m, x1: T.x1 - 0.2 - m, y0: Y0 + 0.2 + m * 0.5, y1: YW - 0.25 - m * 0.5, z0: T.z0 + 0.2 + m, z1: T.z1 - 0.2 - m }; };
  const shrink = (b, s) => ({ x0: b.x0 + s, x1: b.x1 - s, y0: b.y0 + s * 0.4, y1: b.y1 - s * 0.4, z0: b.z0 + s, z1: b.z1 - s });

  // ── 바닥 장식(바위·해초·산호) ──
  const R = rng(404), sea = new THREE.Group();
  const onSand = (o, x, z, y = Y0 + 0.05) => { o.position.set(x, y, z); sea.add(o); return o; };
  const inTank = (k, fx, fz) => { const T = TANKS[k]; return [T.x0 + 0.4 + (T.x1 - T.x0 - 0.8) * fx, T.z0 + 0.4 + (T.z1 - T.z0 - 0.8) * fz]; };
  // 바다(왼팔): 큰 바위·키 큰 다시마(바깥 벽 쪽)
  for (let i = 0; i < 9; i++) { const [x, z] = inTank('ocean', 0.1 + R() * 0.35, (i + 0.5) / 9); onSand(S.makeRock(i + 1, 0.5 + R() * 0.55, '#5f6a73'), x, z, Y0); }
  for (let i = 0; i < (few ? 8 : 15); i++) { const [x, z] = inTank('ocean', 0.03 + R() * 0.3, (i + 0.3) / (few ? 8 : 15)); onSand(S.makeWeed(100 + i, { h: 3.0, w: 0.26, n: 5, color: i % 2 ? '#3e964e' : '#5c9136' }), x, z); }
  // 산호초(안쪽 띠, 바깥 벽 쪽에 높게·유리 쪽에 낮게)
  const coralC = ['#ff7f6a', '#ff5fa2', '#b06ef5', '#ffb14a', '#f05d5d'];
  for (let i = 0; i < 12; i++) { const [x, z] = inTank('reef', (i + 0.5) / 12, 0.1 + R() * 0.35); onSand(S.makeRock(30 + i, 0.4 + R() * 0.45, '#8b7f72'), x, z, Y0); }
  for (let i = 0; i < 12; i++) { const [x, z] = inTank('reef', (i + 0.3 + R() * 0.4) / 12, 0.15 + R() * 0.5); onSand(S.makeCoral(50 + i, 'branch', coralC[i % 5]), x, z).scale.setScalar(1.2 + R()); }
  for (let i = 0; i < 6; i++) { const [x, z] = inTank('reef', (i + 0.5) / 6 + 0.04, 0.6 + R() * 0.25); onSand(S.makeCoral(70 + i, 'brain', ['#c9b36a', '#7fc98a', '#d98f6a', '#a68fd9'][i % 4]), x, z); }
  for (let i = 0; i < 6; i++) { const [x, z] = inTank('reef', (i + 0.2) / 6, 0.06); const f = onSand(S.makeCoral(80 + i, 'fan', ['#b06ef5', '#ff5fa2', '#ff8f3a', '#e04a8a'][i % 4]), x, z); f.scale.setScalar(1.7); }
  for (let i = 0; i < (few ? 9 : 18); i++) { const [x, z] = inTank('reef', R(), 0.05 + R() * 0.75); onSand(S.makeWeed(200 + i, { h: 1.1 + R() * 0.9, w: 0.22, n: 4, color: ['#3e964e', '#5c9136', '#2f7a3d'][i % 3] }), x, z); }
  const anemones = [inTank('reef', 0.3, 0.55), inTank('reef', 0.62, 0.5)];
  anemones.forEach(([x, z], i) => onSand(S.makeAnemone(11 + i * 7, '#ff9fc0'), x, z));
  for (let i = 0; i < 6; i++) { const [x, z] = inTank('reef', R(), 0.6 + R() * 0.3); const s = onSand(S.makeStar(['#ff7a3d', '#ff4f6d', '#ffb03a'][i % 3], 0.13 + R() * 0.06), x, z, Y0 + 0.08); s.rotation.y = R() * 6; }
  { const s = S.makeStar('#ff7a3d', 0.16); s.rotation.set(Math.PI / 2, 0, 0.4); s.position.set(-6, 3.2, OUTZ + 0.22); sea.add(s); } // 뒷벽에 붙은 불가사리
  for (let i = 0; i < 3; i++) { const [x, z] = inTank('reef', 0.4 + i * 0.12, 0.3 + R() * 0.3); onSand(S.makeUrchin(), x, z, Y0 + 0.08); }
  // 곰치 바위 굴(뒤 가운데 큰 바위, 앞쪽으로 구멍)
  const cave = { x: 4.2, z: OUTZ + 1.4 };
  onSand(S.makeRock(99, 1.1, '#7a6f63'), cave.x, cave.z, Y0 + 0.3).scale.set(1.3, 1.1, 1.0);
  // 해파리(오른팔): 어두운 바닥에 바위 몇 개·해초
  for (let i = 0; i < 5; i++) { const [x, z] = inTank('jelly', 0.4 + R() * 0.5, (i + 0.5) / 5); onSand(S.makeRock(120 + i, 0.5 + R() * 0.4, '#3d4560'), x, z, Y0); }
  for (let i = 0; i < (few ? 4 : 8); i++) { const [x, z] = inTank('jelly', 0.3 + R() * 0.7, (i + 0.5) / (few ? 4 : 8)); onSand(S.makeWeed(300 + i, { h: 1.6, w: 0.18, n: 3, color: '#2f7a5a' }), x, z); }
  room.add(sea);
  const bub = S.makeBubbles([[...inTank('ocean', 0.15, 0.1)], [...inTank('ocean', 0.25, 0.55)], [...inTank('ocean', 0.2, 0.9)], [...inTank('reef', 0.15, 0.3)], [...inTank('reef', 0.45, 0.2)], [...inTank('reef', 0.8, 0.3)], [...inTank('jelly', 0.8, 0.3)], [...inTank('jelly', 0.75, 0.8)]].map(([x, z]) => ({ x, y: Y0 + 0.1, z })), YW - 0.05, few ? 10 : 22);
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
  for (const [k, per] of [['reef', few ? 2 : 3], ['ocean', 1], ['jelly', few ? 0 : 1]]) for (const sp of SKETCH) for (let i = 0; i < per; i++) addSwim(k, S.makeFish({ ...sp, ph: seed }), seed++, 0.9 + (seed % 3) * 0.15, { m: 0.3 });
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
  // 돌고래·상어: ㄷ자 물 전체를 가운데 선을 따라 끝까지 갔다 돌아옴(Date.now() 기준, 모두에게 같음)
  const mid0 = lineInfo(MID_LINE), allBox = { x0: -OUTX + 0.4, x1: OUTX - 0.4, y0: Y0 + 0.3, y1: YW - 0.3, z0: OUTZ + 0.4, z1: LEFT_END - 0.4 };
  const uPath = (v, off, yc, ya, ph) => (t, out) => {
    const u = (((t * v) / mid0.L + off) % 2 + 2) % 2, d = mid0.L * (0.5 - 0.5 * Math.cos(Math.PI * u));
    let i = 1; while (i < mid0.s.length - 1 && mid0.s[i] < d) i++;
    const a = MID_LINE[i - 1], b = MID_LINE[i], f = (d - mid0.s[i - 1]) / Math.max(1e-6, mid0.s[i] - mid0.s[i - 1]), n = mid0.n[i], lat = Math.sin(t * 0.23 + ph) * 1.1;
    return out.set(a[0] + (b[0] - a[0]) * f + n[0] * lat, yc + Math.sin(t * 0.31 + ph) * ya, a[1] + (b[1] - a[1]) * f + n[1] * lat);
  };
  for (const [obj, path, o] of [[S.makeDolphin(), uPath(1.5, 0, 3.3, 0.9, 1), { flat: true, bank: 1.2 }], [S.makeShark(), uPath(1.05, 1.0, 1.7, 0.4, 4), { flat: true }]]) {
    const sw = S.swimmer(obj, path, allBox, { ...o, margin: 0 }); room.add(obj);
    live.push({ obj, upd: (t, dt) => { sw.update(t, dt); obj.userData.anim(t, sw.spd); } });
  }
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
    L2W(-16.8, -HX + 0.12, -40.2, -0.3), L2W(-16.8, 16.8, -40.2, BACK + 0.12), L2W(HX - 0.12, 16.8, -40.2, NOOK + 0.12), // 물·유리
    L2W(16.4, 17.6, NOOK, -0.3), L2W(-17.6, -DOOR, -0.45, 0.3), L2W(DOOR, 17.6, -0.45, 0.3), // 직원 칸 벽·앞벽
    L2W(10.15, 16.8, NOOK, -0.45), // 카운터 + 직원 칸(손님은 못 들어감)
    ...BENCH.map(([x, z, a]) => (a === 'x' ? L2W(x - 1.7, x + 1.7, z - 0.35, z + 0.35) : L2W(x - 0.35, x + 0.35, z - 1.7, z + 1.7))),
    ...plaques.map(([x, z]) => L2W(x - 0.2, x + 0.2, z - 0.2, z + 0.2)),
    ...[-1, 1].map((sd) => L2W(sd * 7.2 - 1.1, sd * 7.2 + 1.1, 0.9, 1.8)), // 바깥 화분
  ];
  const hallBox = L2W(-HX + 0.3, HX - 0.3, BACK + 0.3, -0.6), nookBox = L2W(-HX + 0.3, 16.1, NOOK + 0.2, -0.6);
  const insideL = (lx, lz) => lz < -0.3 && lz > -40.2 && Math.abs(lx) < 16.8;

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
      const ga = T.g[0], gb = T.g[1];
      const near = T.gx === 'x1' ? L.lx - T.x1 < 1.4 && L.lz > ga && L.lz < gb && lfx < -0.3 : T.gx === 'x0' ? T.x0 - L.lx < 1.4 && L.lz > ga && L.lz < gb && lfx > 0.3 : L.lz - T.z1 < 1.4 && L.lx > ga && L.lx < gb && lfz < -0.3;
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
      if (lz < 0.2) { lx = Math.max(-16.4, Math.min(16.4, lx)); lz = Math.max(-39.6, lz); }
      const w = aqWorld(lx, lz); P.x = w.x; P.z = w.z; return true;
    },
    inside: (x, z) => { const L = aqLocal(x, z); return insideL(L.lx, L.lz); },
    camBox: (x, z) => { const L = aqLocal(x, z); return insideL(L.lx, L.lz) ? (L.lx > HX - 0.2 ? nookBox : hallBox) : null; },
    ceil: CEIL - 0.3,
    label: { n: '아쿠아리움', ...aqWorld(0, -16) },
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
      const c = aqWorld(0, -20), far = Math.hypot(cam.x - c.x, cam.z - c.z);
      shown = far < 85; room.visible = shown;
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
      for (const hs of horses) { hs.h.position.set(hs.x + Math.sin(T * 0.13 + hs.p) * 0.35, hs.y + Math.sin(T * 0.9 + hs.p) * 0.22, hs.z + Math.cos(T * 0.11 + hs.p) * 0.2); hs.h.rotation.set(Math.sin(T * 0.7 + hs.p) * 0.08, (hs.z < BACK ? 0 : hs.x > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.sin(T * 0.1 + hs.p) * 0.5, 0); hs.h.userData.anim(T); }
      { const cx = crabAt[0] + Math.sin(T * 0.2) * 1.6, spd = Math.abs(Math.cos(T * 0.2) * 0.32); crab.position.set(cx, Y0 + 0.05, crabAt[1]); crab.userData.anim(T, spd); }
      { const hz = hermitAt[1] + Math.sin(T * 0.06) * 0.5, dz = Math.cos(T * 0.06); hermit.position.set(hermitAt[0] + Math.sin(T * 0.045) * 1.2, Y0 + 0.05, hz); hermit.rotation.y = Math.atan2(Math.cos(T * 0.045) * 0.054, dz * 0.03); hermit.userData.anim(T, 0.05); }
      { const f = ((T / 14) % 1 + 1) % 1, out = f < 0.15 ? f / 0.15 : f < 0.55 ? 1 : f < 0.7 ? 1 - (f - 0.55) / 0.15 : 0, e = out * out * (3 - 2 * out);
        eel.position.set(cave.x + 0.1, Y0 + 0.55, cave.z - 0.2 + e * 0.75); eel.rotation.y = Math.sin(T * 0.8) * 0.25 * e; eel.userData.anim(T); }
      rayM.opacity = 0.12 + Math.sin(T * 0.5) * 0.05;
      causM[0].map.offset.set(T * 0.02, T * 0.013); causM[1].map.offset.set(-T * 0.015, T * 0.021); floorCaus.offset.set(T * 0.03, -T * 0.02);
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
