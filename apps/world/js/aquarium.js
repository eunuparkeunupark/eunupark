// 아쿠아리움(서쪽 건물 줄, 서문 건너편 횡단보도 바로 앞): 앞면이 공원(+x)을 본다.
// 안은 사용자 그림대로 ㄷ자 유리 수조: 왼쪽 벽 전체 = 바다 수조(돌고래·상어·거북·가오리·정어리 떼),
// 안쪽 벽 = 산호초 수조(그림의 물고기들·흰동가리·복어·곰치·게·해마…), 오른쪽 안쪽 = 해파리 수조(해파리·문어·해마).
// 오른쪽 입구 옆 카운터에 물고기 모자를 쓴 직원. 생물은 sealife.js(Date.now() 기준이라 모두에게 같음).
// 좌표: 건물 local(앞면 +z, 입구 z=0, 안쪽 -z), 건물은 y 축으로 π/2 돌아 local +z = 세계 +x.
import * as THREE from 'three';
import { PARK } from './map.js';
import { lotMid } from './lots.js';
import { Q } from './quality.js';
import { mk, lit, rng, lazyTex, dropCpu, EMPTY_GEO, plainKey, plainMat, fuse, boxGeo } from './gfx.js';
import { makeAvatar } from './avatar.js';
import { roomSeen } from './bkit.js';
import * as S from './sealife.js';

const BX = PARK.x1 + 24; // city.js 의 빌딩 앞면(인도 5 + 차도 14 + 인도 5)
export const AQ = { x: lotMid('aquarium'), z: -(PARK.z1 + 24.5), ry: 0, W: 17, D: 52, H: 13.5 }; // 북쪽 줄(앞면이 공원 +z), lots.js
export const aqLocal = (x, z) => ({ lx: x - AQ.x, lz: z - AQ.z });
export const aqWorld = (lx, lz) => ({ x: AQ.x + lx, z: AQ.z + lz });
const L2W = (x0, x1, z0, z1) => ({ x0: AQ.x + x0, x1: AQ.x + x1, z0: AQ.z + z0, z1: AQ.z + z1 });
const BOX = L2W(-AQ.W, AQ.W, -AQ.D, 0);
export const AQ_HALF = 17.5;
const BZ = PARK.z1 + 24;
// 공원 밖에서 걸을 수 있는 곳: 건물 앞면까지(울타리는 map.js 의 문 틈 있는 rects)
export const CITY_WALK = { x0: -(BX - 0.6), x1: BX - 0.6, z0: -(BZ - 0.6), z1: BZ - 0.6 }; // 세계 z 로 이 안이면 건물 자리(city.js 가 이 줄을 비운다)

const Y0 = 0.5, YT = 8.4, YW = 7.8, CEIL = 9.3, DOOR = 2.2; // 층고 1.5배
// 물은 ㄷ자 한 덩어리: 왼쪽 팔(바다)·안쪽(산호초)·오른쪽 팔(해파리)이 이어진다. 유리는 모서리를 둥글린 통유리 한 줄
// 구역(동물이 머무는 상자 x0..z1, 유리 위치 gx 와 유리 범위 g)
const HX = 9, BACK = -43, OUTX = 16.4, OUTZ = -51.4, NOOK = -4.2, LEFT_END = -1;
const TANKS = {
  ocean: { x0: -OUTX, x1: -HX, z0: BACK, z1: LEFT_END, gx: 'x1', g: [BACK, LEFT_END], name: 'OCEAN' },
  reef: { x0: -OUTX, x1: OUTX, z0: OUTZ, z1: BACK, gx: 'z1', g: [-HX, HX], name: 'CORAL REEF' },
  jelly: { x0: HX, x1: OUTX, z0: BACK, z1: NOOK, gx: 'x0', g: [BACK, NOOK], name: 'JELLYFISH' },
};
const STAFF = { lx: 13.6, lz: -2.3 };
const LINES = ['어서 오세요! EP 아쿠아리움입니다.', '돌고래는 ㄷ자 수조를 한 바퀴씩 돌아요.', '복어는 가끔 빵빵하게 부풀어요.', '콧수염 난 물고기를 찾아보세요!', '해파리는 오른쪽 수조에 있어요.', '유리를 톡 치면 물고기가 놀라요.', '문어는 색이 천천히 바뀌어요.', '곰치가 바위 구멍에서 빼꼼 나와요.', '상어는 바닥 가까이 천천히 다녀요.'];

const tex = (w, h, draw) => { const t = lazyTex(w, h, draw); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const box = (w, h, d, m, x, y, z) => { const o = mk(boxGeo(w, h, d), m); o.position.set(x, y, z); return o; };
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
const MID_LINE = roundLine([[-12.7, -2.6], [-12.7, -47.2], [12.7, -47.2], [12.7, -6.2]], 3.4, 0.5);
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
  const side = x < 0 ? ZCc.ocean : ZCc.jelly, k = smooth(-39, -47, z), c = new THREE.Color();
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
export const flatten = (group) => runAll(flattenSteps(group));
export function* flattenSteps(group) { // 나눠 하기(later.js)
  group.updateMatrixWorld(true); yield;
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), by = new Map(), used = [];
  const all = []; group.traverse((o) => { if (o.isMesh) all.push(o); }); let nn = 0;
  for (const o of all) {
    if (++nn % 200 === 0) yield;
    if (o.isInstancedMesh || o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) continue;
    const src = o.geometry;
    used.push(o);
    const ro = src.userData?.ro || 0, pk = Q.lambert ? plainKey(o.material, true) : null; // (Lambert 단계만: 거칠기·금속감을 묶어도 티가 안 난다) 무늬 없는 단색은 색을 정점으로 옮겨 한 재질로(찜질방 안만 해도 그리기 호출 570번 → 수십 번)
    const mt = pk ? plainMat(pk, o.material) : o.material, key = mt.uuid + ':' + ro;
    if (!by.has(key)) by.set(key, { m: mt, list: [], ro }); by.get(key).list.push({ g: src, m: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), c: pk ? o.material.color : null, v: o.material.vertexColors });
  }
  const out = new THREE.Group(); out.userData.flat = true;
  for (const { m, list, ro } of by.values()) { const mg = fuse(list, { uv: !list[0].c, vc: m.vertexColors && !list[0].c }), me = new THREE.Mesh(mg, m); dropCpu(mg, me); me.castShadow = false; me.receiveShadow = false; me.renderOrder = ro; me.matrixAutoUpdate = false; out.add(me); yield; }
  for (const o of used) o.geometry = EMPTY_GEO; // 원본 정점 배열을 놓는다(메시·변환은 남김)
  // 셰이더가 붙은 것·인스턴스 메시(합치면 하나만 남음)는 그대로 옮긴다
  const keep = []; group.traverse((o) => { if (o.isMesh && (o.isInstancedMesh || o.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)) keep.push(o); });
  for (const o of keep) { const wp = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); o.parent.remove(o); wp.decompose(o.position, o.quaternion, o.scale); out.add(o); yield; }
  group.clear(); // 합친 원본 메시를 놓아 GC 가 치우게(대부분 장면 밖 그룹이라 월드 위치는 원래도 그룹 기준)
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

// 지붕 위 큰 물고기: 매끈한 회전체 몸(등 진파랑 → 배 하양 정점 색) + 갈라진 꼬리·등/뒷/가슴지느러미 + 눈·아가미·입
function roofFish() {
  const g = new THREE.Group(); g.name = 'liveRoofFish';
  const L = 5.0, R = 1.15, prof = (t) => Math.max(0.12, R * 1.9 * Math.pow(t, 0.62) * Math.pow(1 - t, 0.42)); // t: 0 꼬리 → 1 코
  const pts = []; for (let i = 0; i <= 48; i++) { const t = i / 48; pts.push(new THREE.Vector2(t >= 1 ? 0 : prof(t), (t - 0.5) * L)); }
  pts[0].x = 0.12; pts.unshift(new THREE.Vector2(0, -L / 2));
  const body = new THREE.LatheGeometry(pts, 56).rotateZ(-Math.PI / 2); // 축 y → x(코가 +x)
  body.scale(1, 1, 0.68);
  const pos = body.attributes.position, col = new Float32Array(pos.count * 3);
  const back = new THREE.Color('#0f4fa8'), mid = new THREE.Color('#1e8cff'), belly = new THREE.Color('#d6eeff'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getX(i) / L + 0.5)), r = prof(t) || 1, v = Math.max(-1, Math.min(1, pos.getY(i) / r));
    if (v > 0.1) c.copy(mid).lerp(back, Math.min(1, (v - 0.1) / 0.8)); else c.copy(mid).lerp(belly, Math.min(1, (0.1 - v) / 0.75));
    c.toArray(col, i * 3);
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); body.computeVertexNormals();
  const bm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 });
  const finM = new THREE.MeshStandardMaterial({ color: '#1670d6', roughness: 0.45, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: '#0b3f86', roughness: 0.5 });
  const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 }), black = new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.15 });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  add(body, bm);
  const ext = (sh, d) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: d * 0.45, bevelThickness: d * 0.45, bevelSegments: 3, curveSegments: 14 }).translate(0, 0, -d / 2);
  // 꼬리(위아래로 갈라진 V)
  { const s = new THREE.Shape(); s.moveTo(0.15, 0.12); s.quadraticCurveTo(-0.7, 0.5, -1.45, 1.35); s.quadraticCurveTo(-1.2, 0.55, -0.85, 0); s.quadraticCurveTo(-1.2, -0.5, -1.45, -1.25); s.quadraticCurveTo(-0.7, -0.45, 0.15, -0.12); s.lineTo(0.15, 0.12);
    add(ext(s, 0.09), finM, -L / 2 + 0.05, 0, 0); }
  // 등지느러미(뒤로 휜 돛)
  { const s = new THREE.Shape(); s.moveTo(0.9, 0); s.quadraticCurveTo(0.3, 0.95, -0.55, 0.85); s.quadraticCurveTo(-0.7, 0.4, -1.0, 0); s.lineTo(0.9, 0);
    add(ext(s, 0.07), finM, -0.1, prof(0.48) * 0.9, 0); }
  // 뒷지느러미(배 아래 꼬리 쪽)
  { const s = new THREE.Shape(); s.moveTo(0.35, 0); s.quadraticCurveTo(-0.1, -0.5, -0.6, -0.45); s.quadraticCurveTo(-0.55, -0.15, -0.7, 0); s.lineTo(0.35, 0);
    add(ext(s, 0.06), finM, -0.9, -prof(0.32) * 0.82, 0); }
  // 가슴지느러미(아가미 뒤, 뒤로 눕힘)
  for (const sd of [-1, 1]) { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(-0.35, 0.32, -0.85, 0.12); s.quadraticCurveTo(-0.55, -0.12, 0, 0);
    const o = add(ext(s, 0.05), finM, 0.75, -0.3, sd * prof(0.65) * 0.66); o.rotation.set(0, sd * 0.35, -0.35); }
  // 눈(흰자·눈동자·반짝임·눈꺼풀 테)
  { const t = 0.84, x = (t - 0.5) * L, r = prof(t);
    for (const sd of [-1, 1]) {
      const z = sd * r * 0.68 * 0.86, y = r * 0.36;
      add(new THREE.SphereGeometry(0.3, 22, 16), white, x, y, z).scale.set(1, 1, 0.55);
      add(new THREE.SphereGeometry(0.17, 18, 12), black, x + 0.05, y + 0.01, z + sd * 0.12).scale.set(1, 1, 0.6);
      add(new THREE.SphereGeometry(0.055, 10, 8), white, x + 0.1, y + 0.08, z + sd * 0.2);
      const lid = add(new THREE.TorusGeometry(0.3, 0.035, 8, 28), dark, x, y, z + sd * 0.02); lid.rotation.y = sd > 0 ? 0 : Math.PI;
    } }
  // 아가미 선(몸 옆 호)
  { const t = 0.7, r = prof(t) * 1.01;
    for (const sd of [-1, 1]) { const tg = new THREE.TorusGeometry(r, 0.035, 6, 24, 1.7).rotateZ(-0.85).rotateY(sd > 0 ? -Math.PI / 2 : Math.PI / 2); const o = add(tg, dark, (t - 0.5) * L, 0, 0); o.scale.z = 0.68; } }
  // 입(코끝 아래로 웃는 호)
  { const m = add(new THREE.TorusGeometry(0.2, 0.04, 6, 16, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2), dark, L / 2 - 0.12, -0.08, 0); m.scale.z = 0.9; }
  return g;
}

export function* buildAquarium(statics, scene) {
  const few = Q.tier === 'low' || Q.touch;
  // ── 겉(정적, bake) ──
  const ext = new THREE.Group(); ext.position.set(AQ.x, 0, AQ.z); ext.rotation.y = AQ.ry; statics.add(ext);
  const W = AQ.W, D = AQ.D, H = AQ.H;
  const wallM = lit('#0b5394', { rough: 0.7 }), darkM = lit('#083a69', { rough: 0.8 }), whiteM = lit('#f4f7fb', { rough: 0.5 });
  const granT = tex(256, 256, (x, w, h) => { x.fillStyle = '#8d9299'; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 2600; i++) { const v = 90 + r() * 110 | 0; x.fillStyle = `rgba(${v},${v},${v + 6},.55)`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } }); yield;
  granT.wrapS = granT.wrapT = THREE.RepeatWrapping; granT.repeat.set(8, 1);
  const granM = new THREE.MeshStandardMaterial({ map: granT, roughness: 0.55 });
  const brassM = new THREE.MeshStandardMaterial({ color: '#c99a3c', metalness: 0.85, roughness: 0.3 });
  // 벽: 앞벽은 문 자리만 비우고, 옆·뒤·지붕
  for (const s of [-1, 1]) { ext.add(box(W - DOOR, H, 0.4, wallM, s * (W + DOOR) / 2, H / 2, -0.2)); yield; } yield;
  ext.add(box(2 * DOOR, H - 3.4, 0.4, wallM, 0, 3.4 + (H - 3.4) / 2, -0.2));
  // 옆벽은 앞벽 뒤에서 시작, 뒷벽은 옆벽 사이(모서리 끝면이 앞면과 같은 평면에서 겹치지 않게). 지붕은 구획 밖으로 안 나감(옆 건물 지붕과 겹침)
  ext.add(box(0.4, H, D - 0.4, wallM, -W + 0.2, H / 2, -D / 2 - 0.2), box(0.4, H, D - 0.4, wallM, W - 0.2, H / 2, -D / 2 - 0.2), box(2 * W - 0.8, H, 0.4, wallM, 0, H / 2, -D + 0.2));
  ext.add(box(2 * W - 0.06, 0.4, D + 0.3, darkM, 0, H + 0.2, -D / 2)); // 지붕
  // 앞면: 위 하늘색 → 아래 남색 그라데이션 한 장(문 자리만 파냄) + 맨 위 물결 수면선 + 바닥 해초
  const frontT = tex(2048, 544, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9fdcf7'); g.addColorStop(0.45, '#3f8fd0'); g.addColorStop(1, '#0a2552'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const r = rng(77);
    // 위에서 비치는 빛줄기
    for (let i = 0; i < 9; i++) { const cx = r() * w, sp = 40 + r() * 70, lg = x.createLinearGradient(0, 0, 0, h * 0.8); lg.addColorStop(0, 'rgba(255,255,255,.16)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = lg; x.beginPath(); x.moveTo(cx - sp * 0.3, 0); x.lineTo(cx + sp * 0.3, 0); x.lineTo(cx + sp + 60, h * 0.8); x.lineTo(cx - sp + 60, h * 0.8); x.fill(); }
    // 수면 물결선(맨 위)
    x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 7; x.beginPath(); for (let i = 0; i <= w; i += 4) { const y = 22 + Math.sin(i / 38) * 7; i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= w; i += 4) { const y = 44 + Math.sin(i / 38 + 1.7) * 5; i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke();
    // 기포
    for (let i = 0; i < 46; i++) { const bx = r() * w, by = 70 + r() * h * 0.55, br = 2 + r() * 7; x.strokeStyle = 'rgba(220,245,255,.5)'; x.lineWidth = 2; x.beginPath(); x.arc(bx, by, br, 0, 7); x.stroke(); }
    // 해초(문 자리 u 0.41~0.59 는 비움)
    const cols = ['#1f7a4d', '#2f9a5a', '#17806e', '#4fae5c', '#0f5f4a'];
    const weed = (bx, hh, wd, c) => {
      const pts = []; const ph = r() * 6, amp = 10 + r() * 14;
      for (let k = 0; k <= 16; k++) { const t = k / 16; pts.push([bx + Math.sin(t * 5 + ph) * amp * t, h - t * hh]); }
      x.fillStyle = c; x.beginPath();
      pts.forEach(([px, py], k) => { const ww = wd * (1 - k / 17); k ? x.lineTo(px + ww, py) : x.moveTo(px + ww, py); });
      for (let k = pts.length - 1; k >= 0; k--) { const ww = wd * (1 - k / 17); x.lineTo(pts[k][0] - ww, pts[k][1]); }
      x.closePath(); x.fill();
      for (let k = 3; k < 15; k += 3) { const [px, py] = pts[k], s = k % 2 ? 1 : -1; x.beginPath(); x.ellipse(px + s * wd * 1.6, py, wd * 1.5, wd * 0.55, s * -0.5, 0, 7); x.fill(); }
    };
    for (let i = 0; i < 70; i++) {
      const u = r(); if (u > 0.4 && u < 0.6) continue;
      weed(u * w, h * (0.14 + r() * 0.22), 5 + r() * 6, cols[(r() * cols.length) | 0]);
    }
    // 바닥 모래 띠
    const sg = x.createLinearGradient(0, h - 26, 0, h); sg.addColorStop(0, 'rgba(10,37,82,0)'); sg.addColorStop(1, 'rgba(6,20,48,.85)'); x.fillStyle = sg; x.fillRect(0, h - 26, w, 26);
  }); yield;
  { const sh = new THREE.Shape(); sh.moveTo(-W, 0); sh.lineTo(-DOOR, 0); sh.lineTo(-DOOR, 3.4); sh.lineTo(DOOR, 3.4); sh.lineTo(DOOR, 0); sh.lineTo(W, 0); sh.lineTo(W, H); sh.lineTo(-W, H); sh.lineTo(-W, 0);
    const g = new THREE.ShapeGeometry(sh), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { uv.setXY(i, (p.getX(i) + W) / (2 * W), p.getY(i) / H); yield; } yield;
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: frontT, roughness: 0.6, emissive: '#ffffff', emissiveMap: frontT, emissiveIntensity: 0.22 }));
    m.position.z = 0.02; m.castShadow = false; m.receiveShadow = true; ext.add(m); } yield;
  // 문틀(흰 기둥·윗틀 + 파란 바깥 테)
  for (const x of [-DOOR, DOOR]) { ext.add(box(0.22, 3.5, 0.3, whiteM, x, 1.75, -0.05)); yield; } yield;
  ext.add(box(2 * DOOR + 0.22, 0.2, 0.3, whiteM, 0, 3.45, -0.05));
  const trimM = lit('#2b78bf', { flat: false, rough: 0.35 });
  for (const s of [-1, 1]) { ext.add(box(0.12, 3.68, 0.12, trimM, s * (DOOR + 0.17), 1.84, 0.06)); yield; } yield;
  ext.add(box(2 * DOOR + 0.46, 0.12, 0.12, trimM, 0, 3.62, 0.06));
  // 네온 간판: 배경 없이 흰 글자 + 번지는 빛
  const neon = (glow) => tex(2048, 320, (x, w, h) => {
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 220px Montserrat, Inter, system-ui, sans-serif';
    if (glow) { x.fillStyle = 'rgba(190,235,255,1)'; for (const [b, a] of [[70, 0.5], [40, 0.6], [18, 0.8]]) { x.shadowColor = `rgba(150,220,255,${a})`; x.shadowBlur = b; x.globalAlpha = a; x.fillText('AQUARIUM', w / 2, h / 2 + 8); } }
    else { x.fillStyle = '#ffffff'; x.fillText('AQUARIUM', w / 2, h / 2 + 8); }
  });
  { const sw = 15, sh = sw * 320 / 2048, y = 7.55;
    const gm = new THREE.MeshBasicMaterial({ map: neon(true), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.85 });
    const g = plane(sw * 1.04, sh * 1.25, gm); g.position.set(0, y, 0.06); ext.add(g);
    const cm = new THREE.MeshBasicMaterial({ map: neon(false), transparent: true, alphaTest: 0.5, toneMapped: false }); cm.color.setScalar(1.6);
    const c = plane(sw, sh, cm); c.position.set(0, y, 0.09); ext.add(c);
    } yield;
  ext.add(box(2 * W - 0.06, 0.55, 0.35, darkM, 0, H + 0.27, 0.0)); // 난간
  // 화분·볼라드
  const bushM = lit('#4f8a3a', { flat: false, rough: 0.9 });
  for (const s of [-1, 1]) {
    ext.add(box(2.2, 0.7, 0.9, granM, s * 7.2, 0.35, 1.35));
    for (let i = 0; i < 4; i++) { const b = mk(new THREE.SphereGeometry(0.38, 12, 8), bushM); b.position.set(s * 7.2 + (i - 1.5) * 0.48, 0.85, 1.35 + (i % 2 ? 0.1 : -0.1)); b.scale.y = 0.85; ext.add(b); } yield;
    for (const bx of [3.1, 4.5]) { const b = mk(new THREE.CylinderGeometry(0.11, 0.13, 0.8, 12), lit('#1d2733', { flat: false })); b.position.set(s * bx, 0.4, 3.4); ext.add(b); const c = mk(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), brassM); c.position.set(s * bx, 0.8, 3.4); ext.add(c); } yield;
  } yield;
  // 지붕 위 큰 파란 물고기(옆모습이 길 쪽)
  { const f = roofFish(); f.position.set(0, H + 2.3, -2.5); ext.add(f);
    ext.add(box(0.14, 1.7, 0.14, brassM, -0.7, H + 1.05, -2.5), box(0.14, 1.7, 0.14, brassM, 0.7, H + 1.05, -2.5)); }

  // ── 안(움직이는 쪽 그룹: 직접 그림, 멀면 숨김) ──
  const room = new THREE.Group(); room.position.set(AQ.x, 0, AQ.z); room.rotation.y = AQ.ry; room.name = 'aquarium'; scene.add(room);
  const inner = new THREE.Group();
  const floorT = tex(128, 128, (x, w, h) => { x.fillStyle = '#1a2d47'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 2; x.strokeRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.03)'; x.fillRect(0, 0, w / 2, h / 2); x.fillRect(w / 2, h / 2, w / 2, h / 2); }); yield; floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(17, 20);
  const floorM = new THREE.MeshStandardMaterial({ map: floorT, roughness: 0.25, metalness: 0.15 });
  { const f = plane(2 * W - 0.3, D - 0.3, floorM); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.055, -D / 2); inner.add(f); }
  const ceilM = new THREE.MeshBasicMaterial({ color: '#0f2440' });
  { const c = plane(2 * W - 0.8, D - 0.8, ceilM); c.rotation.x = Math.PI / 2; c.position.set(0, CEIL, -D / 2); inner.add(c); }
  // 천장 물결 조명(홀 가운데 세 줄)
  const coveT = tex(64, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.strokeStyle = '#9fdcff'; x.lineWidth = 10; x.beginPath(); for (let y = 0; y <= h; y += 4) { const xx = w / 2 + Math.sin(y / 34) * w * 0.28; y ? x.lineTo(xx, y) : x.moveTo(xx, y); } x.stroke(); }); yield;
  coveT.wrapT = THREE.RepeatWrapping; coveT.repeat.set(1, 5);
  const coveM = new THREE.MeshBasicMaterial({ map: coveT, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85 });
  for (const x of [-4.5, 0, 4.5]) { const c = plane(0.9, 40, coveM); c.rotation.x = Math.PI / 2; c.position.set(x, CEIL - 0.02, -22.5); inner.add(c); yield; } yield;
  const liningM = new THREE.MeshStandardMaterial({ color: '#142a45', roughness: 0.85 });
  for (const s of [-1, 1]) { const p = plane(W - DOOR - 0.4, CEIL, liningM); p.rotation.y = Math.PI; p.position.set(s * (W + DOOR - 0.4) / 2, CEIL / 2, -0.41); inner.add(p); yield; } yield;
  { const p = plane(DOOR * 2, CEIL - 3.4, liningM); p.rotation.y = Math.PI; p.position.set(0, 3.4 + (CEIL - 3.4) / 2, -0.41); inner.add(p); }
  { const p = plane(-NOOK - 0.4, CEIL, liningM); p.rotation.y = -Math.PI / 2; p.position.set(16.59, CEIL / 2, (NOOK - 0.4) / 2); inner.add(p); } // 직원 칸 오른쪽 벽
  { const p = plane(OUTX + 0.4 - HX, CEIL, liningM); p.position.set((HX + OUTX + 0.4) / 2, CEIL / 2, NOOK + 0.02); inner.add(p); } // 직원 칸 뒤 벽
  { const p = plane(-LEFT_END - 0.4, CEIL, liningM); p.rotation.y = Math.PI / 2; p.position.set(-HX - 0.02, CEIL / 2, (LEFT_END - 0.4) / 2); inner.add(p); } yield; // 왼팔 끝 벽
  // 의자(긴 벤치: 양 팔 쪽 둘씩 + 산호초 앞 하나)
  const benchM = lit('#3a2a1e', { rough: 0.7 }), legM = lit('#1b1f24');
  const BENCH = [[-4.2, -10, 'z'], [-4.2, -21, 'z'], [4.2, -10, 'z'], [4.2, -21, 'z'], [0, -26.5, 'x']];
  for (const [x, z, a] of BENCH) {
    const w = a === 'x' ? 3.4 : 0.7, d = a === 'x' ? 0.7 : 3.4; inner.add(box(w, 0.12, d, benchM, x, 0.46, z));
    for (const s of [-1, 1]) inner.add(box(a === 'x' ? 0.12 : 0.6, 0.42, a === 'x' ? 0.6 : 0.12, legM, x + (a === 'x' ? s * 1.5 : 0), 0.21, z + (a === 'x' ? 0 : s * 1.5)));
    yield;
  } yield;
  // 카운터(파란 AQUARIUM 상자) + 직원 뒤 선반의 물고기 인형
  inner.add(box(0.8, 1.1, 3.6, lit('#0b5394', { rough: 0.6 }), 10.6, 0.55, -2.4), box(1.0, 0.08, 3.8, whiteM, 10.6, 1.14, -2.4));
  { const p = plane(3.3, 0.6, new THREE.MeshBasicMaterial({ map: textTex('AQUARIUM', { size: 118 }), transparent: true, alphaTest: 0.4 })); p.rotation.y = -Math.PI / 2; p.position.set(10.18, 0.6, -2.4); inner.add(p); }
  const shelfM = lit('#e8eef5', { rough: 0.6 });
  for (const y of [1.3, 2.1]) {
    inner.add(box(0.42, 0.06, 3.2, shelfM, 16.15, y, -2.3));
    ['#ff8a3d', '#1e8cff', '#ffd400', '#ff6fa3', '#6ac2a8'].forEach((c, i) => { const f = S.makeFish({ c, s: '#ffffff', n: i % 2 ? 3 : 0, L: 0.36, H: 0.75, eye: 0.09 }); f.position.set(16.1, y + 0.17, -3.5 + i * 0.6); f.rotation.y = -Math.PI / 2 + (i % 2 ? 0.3 : -0.3); inner.add(f); });
    yield;
  } yield;
  { const p = plane(3.0, 1.0, new THREE.MeshBasicMaterial({ map: textTex('TICKETS · GIFTS', { size: 92, color: '#cfe8ff' }), transparent: true, alphaTest: 0.3 })); p.rotation.y = -Math.PI / 2; p.position.set(16.58, 3.1, -2.3); inner.add(p); }

  // ── 물: ㄷ자 한 덩어리(바깥 벽·끝 벽·모래·수면·뚜껑) + 둥근 모서리 통유리 ──
  const wallBM = new THREE.MeshBasicMaterial({ vertexColors: true });
  room.add(new THREE.Mesh(ribbon(OUT_LINE, Y0, YT, { col: zoneColor }), wallBM));
  room.add(new THREE.Mesh(ribbon([[-HX, LEFT_END], [-OUTX, LEFT_END]], Y0, YT, { col: zoneColor }), wallBM));
  room.add(new THREE.Mesh(ribbon([[OUTX, NOOK], [HX, NOOK]], Y0, YT, { col: zoneColor }), wallBM)); yield;
  const uGeo = uShape();
  { const lid = new THREE.Mesh(uGeo, new THREE.MeshBasicMaterial({ color: '#1d4f7d', side: THREE.DoubleSide })); lid.position.y = YT; room.add(lid); }
  const sandT = tex(128, 128, (x, w, h) => { x.fillStyle = '#e9d9a8'; x.fillRect(0, 0, w, h); const r = rng(8); for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? 'rgba(160,130,80,.25)' : 'rgba(255,255,255,.3)'; x.fillRect(r() * w, r() * h, 2, 2); } }); sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(0.4, 0.4); yield;
  { // 모래: 해파리 팔 쪽은 어둡게(정점 색)
    const g = uGeo.clone(), p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = x > 0 ? (1 - smooth(-39, -47, z)) * smooth(2, 9, x) : 0, v = 1 - k * 0.62; c[i * 3] = v * (1 - k * 0.1); c[i * 3 + 1] = v; c[i * 3 + 2] = v + k * 0.1; yield; } yield;
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const sand = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: sandT, roughness: 1, vertexColors: true, emissive: '#ffffff', emissiveMap: sandT, emissiveIntensity: 0.22 })); sand.position.y = Y0 + 0.05; inner.add(sand);
  } yield;
  const caus = S.causticTex();
  const causM = [0, 1].map((i) => { const t = caus.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(i ? 0.3 : 0.42, i ? 0.3 : 0.42); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }); });
  for (const [i, m] of causM.entries()) { const c = new THREE.Mesh(uGeo, m); c.position.y = Y0 + 0.06 + i * 0.005; c.renderOrder = 2; room.add(c); yield; } yield;
  const surfM = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  { const sf = new THREE.Mesh(uGeo, surfM); sf.position.y = YW; room.add(sf); }
  // 통유리(이음새 없음) + 위아래 레일 + 받침·머리 띠 + 바닥 LED
  const glassM = new THREE.MeshStandardMaterial({ color: '#cdeeff', transparent: true, opacity: 0.12, roughness: 0.04, metalness: 0.15, depthWrite: false });
  { const gl = new THREE.Mesh(ribbon(GLASS_LINE, Y0, YT), glassM); gl.renderOrder = 5; room.add(gl); }
  const frameM = lit('#2b78bf', { flat: false, rough: 0.35 }), plinthM = lit('#14365e', { rough: 0.7 }); yield;
  inner.add(new THREE.Mesh(ribbon(GLASS_LINE, 0, Y0, { off: 0.02 }), plinthM), new THREE.Mesh(ribbon(GLASS_LINE, YT, CEIL, { off: 0.02 }), plinthM));
  const gCurve = (y, off) => { const { n } = lineInfo(GLASS_LINE); return new THREE.CatmullRomCurve3(GLASS_LINE.map(([x, z], i) => new THREE.Vector3(x + n[i][0] * off, y, z + n[i][1] * off))); };
  for (const y of [Y0, YT]) { inner.add(new THREE.Mesh(new THREE.TubeGeometry(gCurve(y, 0.07), 360, 0.085, 8), frameM)); yield; } yield;
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(gCurve(0.1, 0.12), 360, 0.03, 6), new THREE.MeshBasicMaterial({ color: '#4cc0ff' })));
  // 이름판(유리 위 머리 띠)
  const mid = (a) => (a[0] + a[1]) / 2;
  for (const [k, T] of Object.entries(TANKS)) {
    const np = plane(5.2, 0.5, new THREE.MeshBasicMaterial({ map: textTex(T.name, { size: 96, w: 1024, h: 128 }), transparent: true, alphaTest: 0.3 }));
    if (T.gx === 'z1') np.position.set(0, (YT + CEIL) / 2, BACK + 0.05);
    else { np.position.set(T.gx === 'x1' ? -HX + 0.05 : HX - 0.05, (YT + CEIL) / 2, mid(T.g)); np.rotation.y = T.gx === 'x1' ? Math.PI / 2 : -Math.PI / 2; }
    inner.add(np);
    yield;
  } yield;
  // 홀 바닥에 일렁이는 물빛(유리 앞, 멀어질수록 사라짐)
  const floorCaus = caus.clone(); floorCaus.needsUpdate = true; floorCaus.wrapS = floorCaus.wrapT = THREE.RepeatWrapping;
  const fcM = new THREE.MeshBasicMaterial({ map: floorCaus, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 });
  { const m = new THREE.Mesh(flatStrip(GLASS_LINE, 0.07, 0.15, 3.4, (v) => (v ? [0, 0, 0] : [0.1, 0.22, 0.32])), fcM); m.renderOrder = 2; room.add(m); }
  // 안내판(유리 앞, 그림 + 이름)
  const PLAQ = [['dolphin', '돌고래', 'Bottlenose Dolphin', '#9aa7b3', -HX, -7], ['turtle', '바다거북', 'Green Sea Turtle', '#6aa84f', -HX, -17], ['shark', '상어', 'Blacktip Reef Shark', '#7d8a96', -HX, -26],
    ['clown', '흰동가리', 'Clownfish', '#ff7a1a', -5, BACK], ['puffer', '복어', 'Pufferfish', '#e8c45a', 0.5, BACK], ['eel', '곰치', 'Moray Eel', '#8a7a3a', 5.5, BACK],
    ['jelly', '해파리', 'Moon Jellyfish', '#ffc3d3', HX, -11], ['octo', '문어', 'Octopus', '#e0704f', HX, -22]]; yield;
  const plaques = [];
  for (const [kind, ko, en, c, gx, gz] of PLAQ) {
    const nx = gz === BACK ? 0 : gx < 0 ? 1 : -1, nz = gz === BACK ? 1 : 0, x = gx + nx * 0.7, z = gz + nz * 0.7;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(nx, nz); inner.add(g);
    g.add(box(0.06, 0.95, 0.06, legM, 0, 0.47, 0), box(0.4, 0.04, 0.3, legM, 0, 0.02, 0));
    const p = plane(0.72, 0.45, new THREE.MeshBasicMaterial({ map: plaqueTex(kind, ko, en, c) })); p.position.set(0, 1.05, 0.02); p.rotation.x = -0.6; g.add(p);
    plaques.push([x, z]);
    yield;
  } yield;
  // 빛줄기(물속, 유리 따라)
  const rayT = tex(32, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const rayM = new THREE.MeshBasicMaterial({ map: rayT, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  if (!few) { const { s, n, L } = lineInfo(GLASS_LINE); for (let d = 2; d < L - 1; d += 4.2) {
    let i = s.findIndex((v) => v >= d); if (i < 0) i = s.length - 1; const [x, z] = GLASS_LINE[i];
    if (x > HX - 0.5 && z > BACK + 3) continue; // 해파리 쪽은 어둡게
    const r = plane(0.7 + (i % 3) * 0.35, YW - 1.2, rayM); r.position.set(x - n[i][0] * 1.4, (YW + 1.2) / 2, z - n[i][1] * 1.4); r.rotation.set(0, Math.atan2(n[i][0], n[i][1]), 0.18); r.renderOrder = 3; room.add(r); yield; } } yield;
  const tankBox = (k, m = 0.15) => { const T = TANKS[k]; return { x0: T.x0 + 0.2 + m, x1: T.x1 - 0.2 - m, y0: Y0 + 0.2 + m * 0.5, y1: YW - 0.25 - m * 0.5, z0: T.z0 + 0.2 + m, z1: T.z1 - 0.2 - m }; };
  const shrink = (b, s) => ({ x0: b.x0 + s, x1: b.x1 - s, y0: b.y0 + s * 0.4, y1: b.y1 - s * 0.4, z0: b.z0 + s, z1: b.z1 - s });

  // ── 바닥 장식(바위·해초·산호) ──
  const R = rng(404), sea = new THREE.Group();
  const onSand = (o, x, z, y = Y0 + 0.05) => { o.position.set(x, y, z); sea.add(o); return o; };
  const inTank = (k, fx, fz) => { const T = TANKS[k]; return [T.x0 + 0.4 + (T.x1 - T.x0 - 0.8) * fx, T.z0 + 0.4 + (T.z1 - T.z0 - 0.8) * fz]; };
  // 바다(왼팔): 큰 바위·키 큰 다시마(바깥 벽 쪽)
  for (let i = 0; i < 9; i++) { const [x, z] = inTank('ocean', 0.1 + R() * 0.35, (i + 0.5) / 9); onSand(S.makeRock(i + 1, 0.5 + R() * 0.55, '#5f6a73'), x, z, Y0); yield; } yield;
  for (let i = 0; i < (few ? 8 : 15); i++) { const [x, z] = inTank('ocean', 0.03 + R() * 0.3, (i + 0.3) / (few ? 8 : 15)); onSand(S.makeWeed(100 + i, { h: 3.0, w: 0.26, n: 5, color: i % 2 ? '#3e964e' : '#5c9136' }), x, z); yield; } yield;
  // 산호초(안쪽 띠, 바깥 벽 쪽에 높게·유리 쪽에 낮게)
  const coralC = ['#ff7f6a', '#ff5fa2', '#b06ef5', '#ffb14a', '#f05d5d'];
  for (let i = 0; i < 12; i++) { const [x, z] = inTank('reef', (i + 0.5) / 12, 0.1 + R() * 0.35); onSand(S.makeRock(30 + i, 0.4 + R() * 0.45, '#8b7f72'), x, z, Y0); yield; } yield;
  for (let i = 0; i < 12; i++) { const [x, z] = inTank('reef', (i + 0.3 + R() * 0.4) / 12, 0.15 + R() * 0.5); onSand(S.makeCoral(50 + i, 'branch', coralC[i % 5]), x, z).scale.setScalar(1.2 + R()); yield; } yield;
  for (let i = 0; i < 6; i++) { const [x, z] = inTank('reef', (i + 0.5) / 6 + 0.04, 0.6 + R() * 0.25); onSand(S.makeCoral(70 + i, 'brain', ['#c9b36a', '#7fc98a', '#d98f6a', '#a68fd9'][i % 4]), x, z); yield; } yield;
  for (let i = 0; i < 6; i++) { const [x, z] = inTank('reef', (i + 0.2) / 6, 0.06); const f = onSand(S.makeCoral(80 + i, 'fan', ['#b06ef5', '#ff5fa2', '#ff8f3a', '#e04a8a'][i % 4]), x, z); f.scale.setScalar(1.7); yield; } yield;
  for (let i = 0; i < (few ? 9 : 18); i++) { const [x, z] = inTank('reef', R(), 0.05 + R() * 0.75); onSand(S.makeWeed(200 + i, { h: 1.1 + R() * 0.9, w: 0.22, n: 4, color: ['#3e964e', '#5c9136', '#2f7a3d'][i % 3] }), x, z); yield; } yield;
  const anemones = [inTank('reef', 0.3, 0.55), inTank('reef', 0.62, 0.5)];
  anemones.forEach(([x, z], i) => onSand(S.makeAnemone(11 + i * 7, '#ff9fc0'), x, z));
  for (let i = 0; i < 6; i++) { const [x, z] = inTank('reef', R(), 0.6 + R() * 0.3); const s = onSand(S.makeStar(['#ff7a3d', '#ff4f6d', '#ffb03a'][i % 3], 0.13 + R() * 0.06), x, z, Y0 + 0.08); s.rotation.y = R() * 6; yield; } yield;
  { const s = S.makeStar('#ff7a3d', 0.16); s.rotation.set(Math.PI / 2, 0, 0.4); s.position.set(-6, 3.2, OUTZ + 0.22); sea.add(s); } // 뒷벽에 붙은 불가사리
  for (let i = 0; i < 3; i++) { const [x, z] = inTank('reef', 0.4 + i * 0.12, 0.3 + R() * 0.3); onSand(S.makeUrchin(), x, z, Y0 + 0.08); yield; } yield;
  // 곰치 바위 굴(뒤 가운데 큰 바위, 앞쪽으로 구멍)
  const cave = { x: 4.2, z: OUTZ + 1.4 };
  onSand(S.makeRock(99, 1.1, '#7a6f63'), cave.x, cave.z, Y0 + 0.3).scale.set(1.3, 1.1, 1.0);
  // 해파리(오른팔): 어두운 바닥에 바위 몇 개·해초
  for (let i = 0; i < 5; i++) { const [x, z] = inTank('jelly', 0.4 + R() * 0.5, (i + 0.5) / 5); onSand(S.makeRock(120 + i, 0.5 + R() * 0.4, '#3d4560'), x, z, Y0); yield; } yield;
  for (let i = 0; i < (few ? 4 : 8); i++) { const [x, z] = inTank('jelly', 0.3 + R() * 0.7, (i + 0.5) / (few ? 4 : 8)); onSand(S.makeWeed(300 + i, { h: 1.6, w: 0.18, n: 3, color: '#2f7a5a' }), x, z); yield; } yield;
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
  ]; yield;
  let seed = 1;
  for (const [k, per] of [['reef', few ? 2 : 3], ['ocean', 1], ['jelly', few ? 0 : 1]]) for (const sp of SKETCH) for (let i = 0; i < per; i++) addSwim(k, S.makeFish({ ...sp, ph: seed }), seed++, 0.9 + (seed % 3) * 0.15, { m: 0.3 }); yield;
  // 더: 블루탱·노랑탱·엔젤피시·흰동가리·복어
  const MORE = [
    { c: '#1f5fd6', tail: '#ffd21f', s: '#0a1f55', bands: [[0.45, 0.55, '#0a2a66']], L: 0.36, H: 0.8, dorsal: 0.25, fin: '#ffd21f' },
    { c: '#ffd400', s: '#ffd400', n: 0, L: 0.32, H: 0.95, dorsal: 0.35 },
    { c: '#e8e8e8', s: '#1a1a1a', n: 3, L: 0.34, H: 1.25, dorsal: 0.5, T: 0.2 },
    { c: '#7a3fbf', s: '#ffd400', bands: [[0.0, 0.5, '#7a3fbf'], [0.5, 1, '#ffd400']], L: 0.3, H: 0.7 }, // 로얄 그라마
  ];
  for (const sp of MORE) for (let i = 0; i < (few ? 1 : 2); i++) addSwim('reef', S.makeFish({ ...sp, ph: seed }), seed++, 1.0, { m: 0.25 }); yield;
  for (const [ax, az] of anemones) for (let i = 0; i < (few ? 1 : 2); i++) { // 흰동가리: 말미잘 둘레만
    const b = { x0: ax - 0.7, x1: ax + 0.7, y0: Y0 + 0.25, y1: Y0 + 1.0, z0: az - 0.6, z1: Math.min(az + 0.6, TANKS.reef.z1 - 0.4) };
    addSwim('reef', S.makeFish({ c: '#ff7a1a', s: '#ffffff', bands: [[0.2, 0.3, '#ffffff', '#111'], [0.5, 0.6, '#ffffff', '#111'], [0.82, 0.9, '#ffffff', '#111']], L: 0.2, H: 0.62, fin: '#ff7a1a', ph: seed }), seed++, 0.6, { box: b, margin: 0.05 });
  } yield;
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
    yield;
  } yield;
  addSwim('ocean', S.makeTurtle(), 503, 0.45, { box: { ...oc, x0: oc.x0 + 0.7, x1: oc.x1 - 0.7, z0: oc.z0 + 0.8, z1: oc.z1 - 0.8 } });
  if (!few) addSwim('ocean', S.makeRay(), 504, 0.55, { box: { ...oc, x0: oc.x0 + 1.3, x1: oc.x1 - 1.3, y0: oc.y0 + 0.4, y1: oc.y0 + 2.6, z0: oc.z0 + 1.2, z1: oc.z1 - 1.2 }, flat: true, bank: 0.6 });
  const schools = [S.makeSchool(few ? 16 : 40, '#c9d6e0', 0.2, oc, 77), S.makeSchool(few ? 10 : 24, '#3aa0ff', 0.12, tankBox('reef'), 78)];
  for (const s of schools) { for (const m of s.meshes) room.add(m); yield; } yield;
  // 해파리 수조: 분홍 해파리(그림) + 작은 파랑·보라 해파리, 문어, 해마
  const jb = tankBox('jelly'), jellies = [];
  const JN = few ? 4 : 6, jr = rng(31);
  for (let i = 0; i < JN + (few ? 3 : 6); i++) {
    const big = i < JN, j = big ? S.makeJelly('#ffc3d3', 1, '#ff8fb8') : S.makeJelly(i % 2 ? '#bcd6ff' : '#d7b8ff', 0.5, i % 2 ? '#7fb2ff' : '#b07cff');
    const o = { j, x: jb.x0 + 0.5 + jr() * (jb.x1 - jb.x0 - 1), z: jb.z0 + 0.6 + jr() * (jb.z1 - jb.z0 - 1.2), y0: big ? 2.6 + jr() * 1.4 : 1.6 + jr() * 2.4, per: 2.4 + jr() * 1.6, p: jr(), w: 0.04 + jr() * 0.05 };
    room.add(j); jellies.push(o);
    yield;
  } yield;
  if (!few) for (let i = 0; i < 2; i++) { const j = S.makeJelly('#ffe3c3', 0.7, '#ffc78f'); room.add(j); jellies.push({ j, x: oc.x0 + 1 + i * 2.2, z: -6 - i * 9, y0: 3.4, per: 3.2, p: i * 0.4, w: 0.05, ocean: true }); yield; }
  const octo = S.makeOctopus(); room.add(octo); yield;
  const octoAt = inTank('jelly', 0.5, 0.15);
  const horses = [{ h: S.makeSeahorse('#ffb500'), x: inTank('jelly', 0.3, 0.6)[0], z: inTank('jelly', 0.3, 0.6)[1], y: 2.0, p: 0 },
    { h: S.makeSeahorse('#ff8fb3', 1.3), x: inTank('jelly', 0.7, 0.85)[0], z: inTank('jelly', 0.7, 0.85)[1], y: 1.4, p: 2 },
    { h: S.makeSeahorse('#ffb500', 1.4), x: inTank('reef', 0.85, 0.6)[0], z: inTank('reef', 0.85, 0.6)[1], y: 1.5, p: 4 }]; yield;
  for (const hs of horses) room.add(hs.h); yield;
  const crab = S.makeCrab(), crabAt = inTank('reef', 0.45, 0.75); room.add(crab);
  yield; const hermit = S.makeHermit(), hermitAt = inTank('reef', 0.12, 0.7); room.add(hermit);
  const eel = S.makeEel(); room.add(eel);
  // 직원
  yield; const staff = makeAvatar({ seed: 'aq-staff', look: { hs: 1, hc: 4, top: 7, tc: 1, bot: 3, bc: 7, bd: 0, ow: 0, ew: 0 } });
  staff.head.add(fishHat());
  staff.g.position.set(STAFF.lx, 0, STAFF.lz); staff.g.rotation.y = -Math.PI / 2; room.add(staff.g);
  const flat = yield* flattenSteps(inner); room.add(flat);

  // ── 문(자동 유리문) ──
  const doorM = new THREE.MeshStandardMaterial({ color: '#d8f0ff', transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }); yield;
  const doors = [-1, 1].map((s) => { const g = new THREE.Group(); const p = new THREE.Mesh(boxGeo(DOOR, 3.3, 0.05), doorM); g.add(p); g.add(box(DOOR, 0.08, 0.08, frameM, 0, 1.65, 0), box(0.08, 3.3, 0.08, frameM, s * -DOOR / 2, 0, 0)); g.position.set(s * DOOR / 2, 1.68, -0.1); room.add(g); return { g, s }; });
  let doorK = 0;

  // ── 충돌(세계 좌표 상자) ──
  const rects = [
    L2W(-16.8, -HX + 0.12, -52.2, -0.3), L2W(-16.8, 16.8, -52.2, BACK + 0.12), L2W(HX - 0.12, 16.8, -52.2, NOOK + 0.12), // 물·유리
    L2W(16.4, 17.6, NOOK, -0.3), L2W(-17.6, -DOOR, -0.45, 0.3), L2W(DOOR, 17.6, -0.45, 0.3), // 직원 칸 벽·앞벽
    L2W(10.15, 16.8, NOOK, -0.45), // 카운터 + 직원 칸(손님은 못 들어감)
    ...BENCH.map(([x, z, a]) => (a === 'x' ? L2W(x - 1.7, x + 1.7, z - 0.35, z + 0.35) : L2W(x - 0.35, x + 0.35, z - 1.7, z + 1.7))),
    ...plaques.map(([x, z]) => L2W(x - 0.2, x + 0.2, z - 0.2, z + 0.2)),
    ...[-1, 1].map((sd) => L2W(sd * 7.2 - 1.1, sd * 7.2 + 1.1, 0.9, 1.8)), // 바깥 화분
  ]; yield;
  const hallBox = L2W(-HX + 0.3, HX - 0.3, BACK + 0.3, -0.6), nookBox = L2W(-HX + 0.3, 16.1, NOOK + 0.2, -0.6);
  const insideL = (lx, lz) => lz < -0.3 && lz > -52.2 && Math.abs(lx) < 16.8;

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
      if (lz < 0.2) { lx = Math.max(-16.4, Math.min(16.4, lx)); lz = Math.max(-51.6, lz); }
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
      shown = roomSeen(BOX, cam.x, cam.z, far < 85, 40); room.visible = shown;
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
