// 꽃집 FLOWER.(북쪽 줄 lots 'florist', 앞면이 공원(남쪽)).
// 바깥: 크림 회벽 위 짙은 녹색 간판판에 금 세리프 FLOWER. + 코니스, 아래는 짙은 녹색 칠 목재 가게 앞(기둥·창 아래 판넬·3분할 창살·채광창),
//   문 위 반원 창·녹색 유리문(놋쇠 손잡이)·녹색/크림 줄무늬 차양·놋쇠 벽등·걸이 바구니, 창 앞 양쪽 3단 나무 진열대에 꽃 양동이가 수북하다.
// 안: 테라코타 타일 바닥·흰 벽돌 벽·나무 들보 천장·펜던트 등·행잉 플랜트·드라이플라워, 가운데 2단 원목 테이블, 벽 따라 바닥 양동이 줄,
//   뒷벽 3단 선반(화분·꽃병), 왼쪽 뒤 유리 냉장 쇼케이스, 창 안쪽 진열 단, 오른쪽 녹색 판넬 + 대리석 카운터와 포장지 걸이, 점원.
// 꽃은 flora(): 단위 도형(구·꽃잎·원통)을 정점 색으로 칠해 한 메시로 합친다(장미·작약·튤립·카네이션·해바라기·거베라·데이지·백합·수국·라벤더·안개꽃·유칼립투스·선인장).
//   bake·flatten 을 거치지 않고(정점 색을 지우거나 인덱스를 풀어 메모리가 커진다) 바깥은 scene 그룹, 안은 room 에 바로 붙인다.
// 화분·양동이에 마우스를 대면 꽃 이름·꽃말, 클릭으로 고르고 카운터 앞 Shift 로 주문하면 투명 비닐에 싼 꽃다발이 손에.
// 꽃다발은 fruit.js 의 던지기 물건(kind 'bq:<꽃>')이라 꾹 눌러 던지고, 받은 사람이 클릭으로 주우면 꽃말 카드가 뜬다.
// 좌표: bkit frame(rot 0): 세계 = (x + lx, Z0 + lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { flattenSteps } from './aquarium.js';
import { lotMid } from './lots.js';
import { Q } from './quality.js';
import { tex, M, box, cyl, plane, textTex, frame, rng, roomSeen } from './bkit.js';
import { makeAvatar } from './avatar.js';
import { simplifySteps } from './gfx.js';

export const FLOWERS = {
  rose: { n: '장미', lang: '사랑해요', c: '#d81e3a', c2: '#a3122a' },
  peony: { n: '작약', lang: '수줍음, 행복한 결혼', c: '#f48fb1', c2: '#fde2e4' },
  tulip: { n: '튤립', lang: '사랑의 고백', c: '#ff7a2f', c2: '#ffb36b' },
  pink: { n: '카네이션', lang: '감사, 따뜻한 사랑', c: '#e04fb0', c2: '#f7a8d8' },
  sunflower: { n: '해바라기', lang: '당신만을 바라봅니다', c: '#ffd21f', c2: '#6b3e14' },
  gerbera: { n: '거베라', lang: '신비, 희망', c: '#ff5722', c2: '#ffeb3b' },
  daisy: { n: '데이지', lang: '순수한 마음', c: '#ffffff', c2: '#ffd21f' },
  lily: { n: '백합', lang: '순결, 변함없는 사랑', c: '#ffffff', c2: '#ffb36b' },
  hydrangea: { n: '수국', lang: '진심', c: '#6aa6e8', c2: '#b7d4f7' },
  lavender: { n: '라벤더', lang: '당신을 기다립니다', c: '#8e6bd6', c2: '#b9a0ec' },
  babys: { n: '안개꽃', lang: '맑은 마음, 영원한 사랑', c: '#ffffff', c2: '#f2f2f2' },
  eucalyptus: { n: '유칼립투스', lang: '추억, 보호', c: '#8fa89a', c2: '#6f8f7e' },
  cactus: { n: '선인장', lang: '불타는 마음, 굳은 의지', c: '#5f9e4a', c2: '#f25c8a' },
};
const FK = Object.keys(FLOWERS);
const PAL = {
  rose: ['#c8102e', '#e0245e', '#f48fb1', '#fff1ec', '#ffb38a', '#f7d046', '#9e1030', '#ff6f91'],
  peony: ['#f7b6c8', '#f48fb1', '#fde2e4', '#ff8a80', '#e75480', '#fff6f2'],
  tulip: ['#e53935', '#ff7a2f', '#ffd21f', '#f06292', '#8e44ad', '#fff8f0', '#ff4f6d'],
  pink: ['#e04fb0', '#f7a8d8', '#d81e3a', '#ffffff', '#ff9ec4', '#c2185b'],
  sunflower: ['#ffd21f', '#ffc107', '#ffb300'],
  gerbera: ['#ff5722', '#ffeb3b', '#e91e63', '#ff9800', '#f44336', '#ff80ab', '#ffffff'],
  daisy: ['#ffffff', '#fffbe6'],
  lily: ['#ffffff', '#ffd1dc', '#ff9e5e', '#fff3c4', '#f48fb1'],
  hydrangea: ['#6aa6e8', '#8e7cc3', '#b7d4f7', '#f4a6c8', '#ffffff', '#5c7fd6'],
  lavender: ['#8e6bd6', '#7a5cc0', '#a58be0'],
  babys: ['#ffffff'],
  eucalyptus: ['#8fa89a', '#9db8a8'],
  cactus: ['#5f9e4a'],
};
const MAIN = ['rose', 'peony', 'tulip', 'pink', 'sunflower', 'gerbera', 'daisy', 'lily', 'hydrangea', 'lavender'];
const W = 6, D = 12, H = 6.6, GH = 4.5, DOOR = 0.8, LI = 0.03, E = W - LI, IW = W - 0.46;
const FL = { x: lotMid('florist'), Z0: -(PARK.z1 + 24.5) };
const Fm = frame({ x: FL.x, Z0: FL.Z0, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: GH - 0.3 });
const DENS = Q.touch ? 0.45 : Q.tier === 'low' ? 0.6 : 1;
const TAU = Math.PI * 2, HP = Math.PI / 2;

// ── 꽃 빌더 ──
const strip = (g) => { g.deleteAttribute('uv'); return g; };
const UG = { s: strip(new THREE.SphereGeometry(1, 7, 5)), p: strip(new THREE.SphereGeometry(1, 5, 3)), c: strip(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true)) };
const FMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _u = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
function flora() {
  // 조각마다 geometry 를 복제·합치면 느려서(수만 조각) 위치·노멀·색·인덱스 배열에 바로 쓴다
  let pos = [], nor = [], colA = [], idx = []; const st = [new THREE.Matrix4()], _n3 = new THREE.Matrix3();
  const put = (k, col, m) => {
    const src = UG[k], sp = src.attributes.position.array, sn = src.attributes.normal.array, si = src.index.array, base = pos.length / 3, e = m.elements;
    _n3.getNormalMatrix(m); const ne = _n3.elements; _c.set(col);
    for (let i = 0; i < sp.length; i += 3) {
      const x = sp[i], y = sp[i + 1], z = sp[i + 2];
      pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const a = sn[i], b = sn[i + 1], c = sn[i + 2], nx = ne[0] * a + ne[3] * b + ne[6] * c, ny = ne[1] * a + ne[4] * b + ne[7] * c, nz = ne[2] * a + ne[5] * b + ne[8] * c, l = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / l, ny / l, nz / l);
      const sh = k === 'c' ? 1 : 0.72 + 0.28 * (y + 1) / 2; colA.push(_c.r * sh, _c.g * sh, _c.b * sh);
    }
    for (let i = 0; i < si.length; i++) idx.push(base + si[i]);
  };
  return {
    push(x, y, z, rx = 0, ry = 0, rz = 0, sc = 1) { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.setScalar(sc)); st.push(st.at(-1).clone().multiply(_m)); },
    pushQ(pos, q, sc) { _m.compose(pos, q, _s.setScalar(sc)); st.push(st.at(-1).clone().multiply(_m)); },
    pop() { st.pop(); },
    add(k, col, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) { _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)); put(k, col, st.at(-1).clone().multiply(_m)); },
    seg(a, b, r, col) { _d.subVectors(b, a); const L = _d.length(); if (L < 1e-4) return; _q.setFromUnitVectors(_u, _d.normalize()); _m.compose(_p.addVectors(a, b).multiplyScalar(0.5), _q, _s.set(r, L, r)); put('c', col, st.at(-1).clone().multiply(_m)); },
    geo() {
      if (!pos.length) return null; const g = new THREE.BufferGeometry(), n = pos.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
      g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
      pos = []; nor = []; colA = []; idx = []; g.computeBoundingSphere(); return g;
    },
    mesh() { const g = this.geo(); if (!g) return new THREE.Group(); const o = new THREE.Mesh(g, FMAT); o.receiveShadow = true; o.matrixAutoUpdate = false; return o; },
  };
}
const tint = (c, k) => { _c.set(c); const o = new THREE.Color(c); o.lerp(k > 0 ? new THREE.Color('#ffffff') : new THREE.Color('#000000'), Math.abs(k)); return '#' + o.getHexString(); };
const any = (a, r) => a[Math.floor(r() * a.length) % a.length];

// 꽃 머리(머리 자리가 원점, 위 +y, 1 = 실제 m)
const HEAD = {
  rose(F, c, r) {
    F.add('s', tint(c, -0.3), 0, 0.012, 0, 0.016, 0.022, 0.016);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r() * 0.3; F.add('p', tint(c, -0.1), Math.cos(a) * 0.014, 0.014, Math.sin(a) * 0.014, 0.022, 0.03, 0.009, 0.3, HP - a); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r() * 0.4; F.add('p', c, Math.cos(a) * 0.03, 0.006, Math.sin(a) * 0.03, 0.03, 0.03, 0.009, 0.85, HP - a); }
  },
  peony(F, c, r) {
    F.add('s', '#f6d36b', 0, 0.02, 0, 0.014, 0.01, 0.014);
    [[5, 0.012, 0.25, 0.022, 0.03], [7, 0.032, 0.75, 0.032, 0.02], [9, 0.058, 1.25, 0.04, 0.006]].forEach(([n, rr, tl, sz, y], j) => {
      for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.5; F.add('p', tint(c, 0.25 - j * 0.1), Math.cos(a) * rr, y, Math.sin(a) * rr, sz, sz * 0.9, 0.009, tl + r() * 0.2, HP - a); }
    });
  },
  tulip(F, c, r) {
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + (i % 2) * 0.5, rr = i % 2 ? 0.009 : 0.015; F.add('p', i % 2 ? tint(c, -0.12) : c, Math.cos(a) * rr, 0.034, Math.sin(a) * rr, 0.021, 0.045, 0.009, 0.1 + r() * 0.1, HP - a); }
  },
  pink(F, c, r) {
    for (let i = 0; i < 11; i++) { const a = r() * TAU, el = r() * 1.2, rr = 0.026; F.add('p', i % 3 ? c : tint(c, 0.2), Math.cos(a) * Math.cos(el) * rr, 0.006 + Math.sin(el) * rr * 0.8, Math.sin(a) * Math.cos(el) * rr, 0.022, 0.015, 0.019, r() * 1.4, r() * TAU, r() * 0.8); }
    F.add('s', '#6f9e57', 0, -0.012, 0, 0.012, 0.016, 0.012);
  },
  sunflower(F, c, r) {
    F.add('s', '#5a3412', 0, 0, 0, 0.05, 0.014, 0.05); F.add('s', '#3b2410', 0, 0.006, 0, 0.032, 0.01, 0.032);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 12; i++) { const a = (i + j * 0.5) / 12 * TAU; F.add('p', j ? tint(c, -0.1) : c, Math.cos(a) * 0.072, -0.002 * j, Math.sin(a) * 0.072, 0.016, 0.005, 0.036, -0.18 + j * 0.15, HP - a); }
  },
  gerbera(F, c, r) {
    F.add('s', '#3a2a10', 0, 0.004, 0, 0.02, 0.01, 0.02); F.add('s', tint(c, 0.4), 0, 0.001, 0, 0.026, 0.008, 0.026);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; F.add('p', c, Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, 0.0095, 0.003, 0.03, -0.06, HP - a); }
  },
  daisy(F, c, r) {
    F.add('s', '#ffcc1a', 0, 0.004, 0, 0.012, 0.008, 0.012);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; F.add('p', c, Math.cos(a) * 0.028, 0, Math.sin(a) * 0.028, 0.006, 0.003, 0.022, -0.1, HP - a); }
  },
  lily(F, c, r) {
    F.add('s', '#b9d48a', 0, 0, 0, 0.012, 0.02, 0.012);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + (i % 2) * 0.1; F.add('p', i % 2 ? c : tint(c, -0.06), Math.cos(a) * 0.032, 0.028, Math.sin(a) * 0.032, 0.017, 0.005, 0.06, -0.75 - (i % 2) * 0.2, HP - a); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, tip = new THREE.Vector3(Math.cos(a) * 0.022, 0.07, Math.sin(a) * 0.022); F.seg(new THREE.Vector3(0, 0.01, 0), tip, 0.0018, '#d9e7b0'); F.add('s', '#c4501a', tip.x, tip.y, tip.z, 0.004, 0.007, 0.004); }
  },
  hydrangea(F, c, r) {
    F.add('p', tint(c, -0.35), 0, 0.01, 0, 0.055, 0.04, 0.055);
    for (let i = 0; i < 17; i++) { const a = r() * TAU, el = -0.2 + r() * 1.7, rr = 0.058; F.add('p', r() < 0.35 ? tint(c, 0.3) : r() < 0.5 ? tint(c, -0.1) : c, Math.cos(a) * Math.cos(el) * rr, 0.01 + Math.sin(el) * rr * 0.75, Math.sin(a) * Math.cos(el) * rr, 0.022, 0.013, 0.022, r(), r() * TAU); }
  },
  lavender(F, c, r) {
    for (let i = 0; i < 13; i++) { const a = i * 2.4, y = i * 0.011, rr = 0.006 * (1 - i / 16); F.add('p', i % 2 ? c : tint(c, 0.2), Math.cos(a) * rr, y, Math.sin(a) * rr, 0.0075 * (1 - i / 20), 0.011, 0.0075 * (1 - i / 20)); }
  },
  babys(F, c, r) {
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r(), tip = new THREE.Vector3(Math.cos(a) * 0.04, 0.03 + r() * 0.03, Math.sin(a) * 0.04); F.seg(new THREE.Vector3(0, -0.02, 0), tip, 0.0015, '#7ea06a'); for (let j = 0; j < 5; j++) F.add('p', c, tip.x + (r() - 0.5) * 0.03, tip.y + (r() - 0.3) * 0.02, tip.z + (r() - 0.5) * 0.03, 0.0055, 0.0055, 0.0055); }
  },
  eucalyptus(F, c, r) {
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, y = -0.06 + i * 0.022, sz = 0.02 * (1 - i / 14); F.push(0, y, 0, 0, i * 1.9, 0); F.add('p', i % 3 ? c : tint(c, 0.15), s * 0.018, 0, 0, sz, sz, 0.003, 0, HP); F.pop(); }
  },
  cactus(F, c, r) {
    F.add('s', c, 0, 0.12, 0, 0.055, 0.14, 0.055);
    for (const sd of [-1, 1]) { F.add('s', c, sd * 0.07, 0.12 + sd * 0.02, 0, 0.03, 0.018, 0.018); F.add('s', c, sd * 0.09, 0.17 + sd * 0.02, 0, 0.022, 0.05, 0.022); }
    F.add('p', '#f25c8a', 0, 0.27, 0, 0.022, 0.014, 0.022); F.add('p', '#ffd1e3', 0, 0.282, 0, 0.01, 0.008, 0.01);
  },
  fern(F, c, r) {
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + r() * 0.4; F.push(0, 0, 0, -0.4 - r() * 0.7, HP - a, 0); F.add('p', i % 2 ? c : tint(c, -0.15), 0, 0, 0.12, 0.022, 0.004, 0.12); F.pop(); }
  },
};
const ball = (p, r, c, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), M(c, { rough: 0.6 })); o.position.set(x, y, z); o.scale.set(sx, sy, sz); p.add(o); return o; };
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
// 줄기 + 잎 + 머리. base·head 는 F 의 현재 좌표계
function flower(F, k, base, head, s, col, r, from) {
  const stemC = k === 'eucalyptus' ? '#6f8f7e' : k === 'lavender' ? '#7f9a6a' : '#4c8f3a';
  const mid = base.clone().lerp(head, 0.55); mid.x += (r() - 0.5) * 0.05; mid.z += (r() - 0.5) * 0.05;
  const sr = (k === 'lavender' || k === 'babys' ? 0.0035 : 0.0055) * Math.min(s, 1.6);
  F.seg(base, mid, sr, stemC); F.seg(mid, head, sr, stemC);
  if (k !== 'babys' && k !== 'eucalyptus' && k !== 'lavender') { F.push(mid.x, mid.y, mid.z, -0.5 - r() * 0.4, r() * TAU, 0, s); F.add('p', '#3f7f33', 0, 0, 0.04, 0.013, 0.004, 0.042); F.pop(); }
  _d.subVectors(head, from || base).normalize(); if (k === 'sunflower') _d.lerp(v3(0, 0, 1), 0.5).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_u, _d.lerp(_u, k === 'lavender' || k === 'eucalyptus' ? 0.5 : 0.25).normalize());
  F.pushQ(head, q, s); HEAD[k](F, col, r); F.pop();
}
// 양동이·꽃병 하나에 돔 모양으로 꽂기. 주 종류 + 안개꽃·유칼립투스·다른 꽃 섞음
function bunch(F, k, cx, cy, cz, { n = 11, rb = 0.08, R = 0.2, h0 = 0.3, h1 = 0.55, s0 = 1.5, s1 = 2.1, mix = 0.3 } = {}, r) {
  n = Math.max(3, Math.round(n * DENS * 1.1)); s0 *= 1.45; s1 *= 1.45; R *= 1.2;
  const main = any(PAL[k], r), from = v3(cx, cy - 0.35, cz);
  for (let i = 0; i < n; i++) {
    let kk = k, col = r() < 0.75 ? main : any(PAL[k], r);
    if (i > 2 && r() < mix) { kk = r() < 0.5 ? 'babys' : r() < 0.6 ? 'eucalyptus' : any(MAIN, r); col = any(PAL[kk], r); }
    const a = (i / n) * TAU * 2.618 + r() * 0.5, d = i === 0 ? 0 : Math.sqrt((i + r() * 0.5) / n);
    const base = v3(cx + Math.cos(a) * d * rb, cy, cz + Math.sin(a) * d * rb);
    const head = v3(cx + Math.cos(a) * d * R, cy + h0 + (h1 - h0) * (1 - d * d * 0.8) * (0.85 + r() * 0.15), cz + Math.sin(a) * d * R);
    flower(F, kk, base, head, s0 + r() * (s1 - s0), col, r, from);
  }
}
// 함석 양동이(+ 꽃). 반환: 고르기 자리
const ZINC = () => M('#a9b2b6', { metal: 0.6, rough: 0.38 });
let zinc = null;
function bucket(g, F, k, x, y, z, r, sz = 1, opt = {}) {
  zinc ??= ZINC();
  cyl(g, 0.15 * sz, 0.12 * sz, 0.3 * sz, zinc, x, y + 0.15 * sz, z, 12);
  cyl(g, 0.158 * sz, 0.158 * sz, 0.025 * sz, zinc, x, y + 0.29 * sz, z, 12);
  bunch(F, k, x, y + 0.28 * sz, z, { R: 0.2 * sz, rb: 0.08 * sz, ...opt }, r);
  return { k, x, z, y: y + 0.3 * sz + (opt.h1 ?? 0.55) * 0.9 };
}
// 테라코타 화분(+ 식물)
let terra = null;
function pot(g, F, k, x, y, z, r, sz = 1) {
  terra ??= [M('#b35a36', { rough: 0.85 }), M('#a14e2e', { rough: 0.85 }), M('#3b2414', { rough: 1 })];
  cyl(g, 0.13 * sz, 0.095 * sz, 0.22 * sz, terra[0], x, y + 0.11 * sz, z, 12);
  cyl(g, 0.142 * sz, 0.142 * sz, 0.045 * sz, terra[1], x, y + 0.21 * sz, z, 12);
  if (k === 'cactus' || k === 'fern') { F.push(x, y + 0.22 * sz, z, 0, r() * TAU, 0, sz * 1.3); HEAD[k](F, k === 'fern' ? '#4f8a3c' : any(PAL.cactus, r), r); F.pop(); return { k: k === 'fern' ? 'eucalyptus' : k, x, z, y: y + 0.4 * sz }; }
  bunch(F, k, x, y + 0.21 * sz, z, { R: 0.15 * sz, rb: 0.06 * sz, h0: 0.15, h1: 0.32, s0: 1.3, s1: 1.8, n: 7, mix: 0.15 }, r);
  return { k, x, z, y: y + 0.45 * sz };
}

// 투명 비닐에 싼 꽃다발(손에 드는 크기). fruit.js 가 kind 'bq:<꽃>' 로 쓴다
const BQ = new Map();
export function makeBouquet(k, wrapped = true) { // wrapped false = 계산 전, 비닐·리본 없이 꽃만(kind 'fs:<꽃>')
  const kk = HEAD[k] && k !== 'cactus' && k !== 'fern' ? k : 'rose';
  if (!BQ.has(kk)) {
    const F = flora(), r = rng(kk.length * 31 + 7), col = FLOWERS[kk].c, from = v3(0, -0.15, 0);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, d = i ? Math.sqrt(i / 9) : 0, kind = i > 6 ? (i === 7 ? 'babys' : 'eucalyptus') : kk;
      flower(F, kind, v3(Math.cos(a) * d * 0.025, 0, Math.sin(a) * d * 0.025), v3(Math.cos(a) * d * 0.075, 0.22 + (1 - d * d) * 0.05, Math.sin(a) * d * 0.075), 0.85, kind === kk ? col : FLOWERS[kind].c, r, from);
    }
    BQ.set(kk, F.geo());
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(BQ.get(kk), FMAT));
  if (!wrapped) { g.position.y = -0.1; const o = new THREE.Group(); o.add(g); o.scale.setScalar(0.9); return o; }
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.025, 0.26, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#eef6ff', roughness: 0.15, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }));
  wrap.position.y = 0.12; wrap.renderOrder = 4; g.add(wrap);
  const rib = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 14), new THREE.MeshStandardMaterial({ color: FLOWERS[kk].c2 === '#ffffff' ? '#e04fb0' : FLOWERS[kk].c2, roughness: 0.5 })); rib.rotation.x = Math.PI / 2; rib.position.y = 0.05; g.add(rib);
  g.position.y = -0.1; const o = new THREE.Group(); o.add(g); o.scale.setScalar(0.9);
  return o;
}

// 꽃 종류 순서(양동이마다 돌려 씀)
const order = (seed) => { const r = rng(seed), a = [...MAIN]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function* exterior(g, dyn, F) {
  const cream = M('#efe7d8', { rough: 0.85 }), cream2 = M('#e4dac6', { rough: 0.8 }), green = M('#1f3b2c', { rough: 0.45 }), green2 = M('#2d5240', { rough: 0.5 });
  const gold = M('#c9a45a', { metal: 0.85, rough: 0.3 }), wood = M('#8a6440', { rough: 0.7 }), wood2 = M('#6d4c2e', { rough: 0.75 });
  const glass = new THREE.MeshStandardMaterial({ color: '#d8ecf5', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  const picks = [];
  // 껍데기: 옆·뒤 벽(lot 경계에서 LI 안쪽)·지붕·위 회벽
  for (const s of [-1, 1]) { box(g, 0.4, H, D - 0.4, cream, s * (E - 0.2), H / 2, -(D + 0.4) / 2); yield; } yield;
  box(g, 2 * E - 0.8, H, 0.4, cream, 0, H / 2, -D + 0.2);
  box(g, 2 * W - 0.06, 0.3, D, cream2, 0, H + 0.15, -D / 2);
  box(g, 2 * E, H - GH, 0.4, cream, 0, (H + GH) / 2, -0.2);
  box(g, 2 * E - 0.04, 0.25, 0.62, cream2, 0, H - 0.115, 0.05);
  box(g, 2 * E - 0.2, 0.1, 0.5, cream2, 0, H - 0.29, 0.03);
  for (let x = -E + 0.3; x < E - 0.2; x += 0.32) { box(g, 0.12, 0.1, 0.1, cream2, x, H - 0.39, 0.23); yield; } yield;
  // 간판: 녹색 판 + 금 테 + 금 세리프 FLOWER.
  const SW = 2 * E - 1.8, SH = 1.15, SY = GH + 0.92;
  box(g, SW, SH, 0.1, green, 0, SY, 0.05);
  box(g, SW, 0.05, 0.04, gold, 0, SY + SH / 2 - 0.06, 0.11); box(g, SW, 0.05, 0.04, gold, 0, SY - SH / 2 + 0.06, 0.11);
  for (const s of [-1, 1]) { box(g, 0.05, SH - 0.08, 0.04, gold, s * (SW / 2 - 0.06), SY, 0.11); yield; } yield;
  const t = textTex('FLOWER.', { w: 1024, h: 200, font: 'italic 800 150px "Playfair Display", "Bodoni 72", Didot, Georgia, serif', color: '#e2c27a' });
  plane(g, SW - 0.6, (SW - 0.6) * 200 / 1024, new THREE.MeshBasicMaterial({ map: t, transparent: true }), 0, SY, 0.106);
  // 가게 앞 아래 띠(간판 아래)
  box(g, 2 * E, 0.35, 0.3, green, 0, GH - 0.175, 0); box(g, 2 * E - 1.0, 0.03, 0.02, gold, 0, GH - 0.2, 0.16);
  // 양끝 기둥
  for (const s of [-1, 1]) { box(g, 0.4, GH, 0.36, green, s * (E - 0.2), GH / 2, 0.03); box(g, 0.5, 0.2, 0.44, green2, s * (E - 0.2), GH - 0.45, 0.05); box(g, 0.48, 0.32, 0.42, green2, s * (E - 0.2), 0.16, 0.04); box(g, 0.24, GH - 1.2, 0.04, green2, s * (E - 0.2), GH / 2 - 0.1, 0.22); yield; } yield;
  // 창(양쪽): 아래 판넬·창턱·통유리·창살·채광창
  const xa = DOOR + 0.22, xb = E - 0.4, ws = xb - xa;
  for (const s of [-1, 1]) {
    const xc = s * (xa + xb) / 2;
    box(g, ws, 0.6, 0.3, green, xc, 0.3, 0);
    for (let i = 0; i < 3; i++) box(g, ws / 3 - 0.16, 0.36, 0.04, green2, xc - ws / 3 + i * ws / 3, 0.3, 0.16); yield;
    box(g, ws + 0.06, 0.07, 0.38, green2, xc, 0.635, 0.03);
    plane(g, ws, 2.82, glass, xc, 0.67 + 1.41, 0).renderOrder = 4;
    for (let i = 1; i < 3; i++) box(g, 0.07, 2.82, 0.12, green, xc - ws / 2 + i * ws / 3, 0.67 + 1.41, 0); yield;
    box(g, ws, 0.12, 0.3, green, xc, 3.55, 0);
    const th = GH - 0.35 - 3.61; plane(g, ws, th, glass, xc, 3.61 + th / 2, 0).renderOrder = 4;
    for (let x = -ws / 2 + 0.4; x < ws / 2 - 0.1; x += 0.4) box(g, 0.035, th, 0.08, green, xc + x, 3.61 + th / 2, 0); yield;
    box(g, 0.22, GH, 0.3, green, s * (DOOR + 0.11), GH / 2, 0);
  } yield;
  // 문 위: 가로대 + 반원 창(둘레 판)
  box(g, 2 * DOOR, 0.15, 0.3, green, 0, 3.0, 0);
  { const hh = GH - 0.35 - 3.075, sh = new THREE.Shape(); sh.moveTo(-DOOR, 0); sh.lineTo(DOOR, 0); sh.lineTo(DOOR, hh); sh.lineTo(-DOOR, hh); sh.lineTo(-DOOR, 0);
    const hole = new THREE.Path(); hole.absarc(0, 0.04, 0.7, 0, Math.PI, false); sh.holes.push(hole);
    const sp = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: false, curveSegments: 18 }), green); sp.position.set(0, 3.075, -0.12); g.add(sp);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(0.7, 20, 0, Math.PI), glass); fan.position.set(0, 3.115, 0); yield; fan.renderOrder = 4; g.add(fan);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 6, 20, Math.PI), gold); arc.position.set(0, 3.115, 0.13); g.add(arc);
    for (let i = 1; i < 4; i++) { const a = i / 4 * Math.PI, b = box(g, 0.03, 0.7, 0.05, green, Math.cos(a) * 0.35, 3.115 + Math.sin(a) * 0.35, 0); b.rotation.z = a - HP; yield; } yield; } yield;
  // 문짝(돌아 열림): 녹색 틀 + 유리 + 놋쇠 손잡이
  const leaf = new THREE.Group(); leaf.position.set(-DOOR, 0, 0.02); dyn.add(leaf);
  { const lw = 2 * DOOR; box(leaf, 0.12, 2.92, 0.07, green, 0.06, 1.46, 0); box(leaf, 0.12, 2.92, 0.07, green, lw - 0.06, 1.46, 0); box(leaf, lw, 0.14, 0.07, green, lw / 2, 2.85, 0); box(leaf, lw, 0.45, 0.07, green, lw / 2, 0.225, 0); box(leaf, lw, 0.08, 0.07, green, lw / 2, 1.2, 0);
    box(leaf, lw - 0.24, 2.3, 0.015, glass, lw / 2, 1.6, 0);
    const bar = cyl(leaf, 0.018, 0.018, 0.55, gold, lw - 0.2, 1.2, 0.09, 8); for (const y of [0.95, 1.45]) { box(leaf, 0.03, 0.03, 0.07, gold, lw - 0.2, y, 0.05); yield; } yield; bar.castShadow = false;
    box(leaf, lw - 0.3, 0.04, 0.02, gold, lw / 2, 0.45, 0.045); } yield;
  // 줄무늬 차양 + 놋쇠 팔
  const stripe = tex(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f3ecd9' : '#24513b'; x.fillRect(i * w / 8, 0, w / 8, h); } }, [Math.round(ws * 1.2), 1]);
  const awM = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.85, side: THREE.DoubleSide });
  const val = tex(256, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f3ecd9' : '#24513b'; x.beginPath(); x.moveTo(i * w / 8, 0); x.lineTo((i + 1) * w / 8, 0); x.lineTo((i + 1) * w / 8, h * 0.55); x.arc((i + 0.5) * w / 8, h * 0.55, w / 16, 0, Math.PI); x.closePath(); x.fill(); } }, [Math.round(ws * 1.2), 1]); yield;
  const valM = new THREE.MeshStandardMaterial({ map: val, roughness: 0.85, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 });
  for (const s of [-1, 1]) {
    const xc = s * (xa + xb) / 2, L = Math.hypot(0.97, 0.55);
    const aw = plane(g, ws + 0.1, L, awM, xc, 3.27, 0.67); aw.rotation.x = -Math.atan2(0.97, 0.55);
    plane(g, ws + 0.1, 0.24, valM, xc, 2.88, 1.16);
    for (const e of [-1, 1]) { const arm = box(g, 0.025, 0.025, 1.1, gold, xc + e * (ws / 2 - 0.05), 3.27, 0.62); arm.rotation.x = Math.atan2(0.55, 0.97); }
    yield;
  } yield;
  // 문 옆 놋쇠 벽등 + 기둥의 걸이 바구니
  const bulb = M('#fff1c8', { emissive: '#ffd27a', ei: 1.4 });
  for (const s of [-1, 1]) {
    const lx = s * (DOOR + 0.11); box(g, 0.1, 0.18, 0.08, gold, lx, 2.45, 0.19); cyl(g, 0.07, 0.05, 0.26, glass, lx, 2.6, 0.3, 10); cyl(g, 0.03, 0.03, 0.12, bulb, lx, 2.58, 0.3, 8); cyl(g, 0.085, 0.03, 0.07, green, lx, 2.76, 0.3, 10);
    const hx = s * (E - 0.2); box(g, 0.03, 0.03, 0.55, gold, hx, 3.25, 0.45);
    F.seg(v3(hx, 3.25, 0.7), v3(hx, 2.85, 0.7), 0.004, '#3b3b3b');
    cyl(g, 0.2, 0.13, 0.18, M('#6b5233', { rough: 1 }), hx, 2.78, 0.7, 12);
    const r = rng(s + 90);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x0 = hx + Math.cos(a) * 0.17, z0 = 0.7 + Math.sin(a) * 0.17; let px = x0, py = 2.84, pz = z0;
      for (let j = 0; j < 6; j++) { const nx = x0 + Math.cos(a) * j * 0.03, ny = 2.84 - j * 0.09, nz = z0 + Math.sin(a) * j * 0.03; F.seg(v3(px, py, pz), v3(nx, ny, nz), 0.003, '#4c8f3a'); F.add('p', j % 2 ? '#4f8a3c' : '#5fa04a', nx, ny, nz, 0.022, 0.006, 0.022, r(), r() * TAU); if (j % 2 === 0) F.add('p', any(['#f06292', '#ffffff', '#8e6bd6', '#ff7a2f'], r), nx + 0.01, ny, nz, 0.016, 0.012, 0.016); px = nx; py = ny; pz = nz; } yield; } yield;
    bunch(F, s < 0 ? 'pink' : 'gerbera', hx, 2.86, 0.7, { n: 7, R: 0.16, rb: 0.1, h0: 0.06, h1: 0.16, s0: 1.2, s1: 1.6, mix: 0.1 }, r);
  } yield;
  // 창 앞 3단 진열대 + 꽃 양동이
  const ks = order(5); let n = 0;
  for (const s of [-1, 1]) {
    const x0 = DOOR + 0.35, x1 = E - 0.45, sp = x1 - x0, xc = s * (x0 + x1) / 2, cnt = Math.floor(sp / 0.54);
    for (const [ti, [yt, zc, dp]] of [[0.32, 1.0, 0.34], [0.62, 0.68, 0.32], [0.92, 0.37, 0.3]].entries()) {
      box(g, sp, yt, dp, ti % 2 ? wood2 : wood, xc, yt / 2, zc);
      box(g, sp + 0.02, 0.04, dp + 0.02, wood2, xc, yt - 0.012, zc);
      const r = rng(100 + ti * 7 + s * 31);
      for (let i = 0; i < cnt; i++, n++) {
        const x = s * (x0 + (i + 0.5) * sp / cnt), z = zc + (r() - 0.5) * 0.04;
        const p = bucket(g, F, ks[n % ks.length], x, yt, z, r, 0.92, { n: 12, R: 0.23, h0: 0.3 + ti * 0.04, h1: 0.62 - ti * 0.04, s0: 1.6, s1: 2.3, mix: 0.22 });
        picks.push({ ...p, ...Fm.toW(p.x, p.z) });
        yield;
      }
    }
  }
  return { leaf, picks };
}

function* interior(g, F) {
  const picks = [], rects = [];
  const oak = M('#9a7246', { rough: 0.6 }), oakD = M('#6e4d2c', { rough: 0.65 }), green = M('#2d5240', { rough: 0.5 }), black = M('#1b1b1b', { rough: 0.5 }), brass = M('#c9a45a', { metal: 0.85, rough: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: '#e6f3f8', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const DZ = D - 0.43;
  // 바닥: 테라코타 타일 + 줄눈
  const tile = tex(512, 512, (x, w, h) => { const n = 4, t = w / n, r = rng(9); x.fillStyle = '#d8cfc0'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = r(); x.fillStyle = ['#b86a45', '#c4774f', '#ad6140', '#bf7350', '#b26745'][Math.floor(v * 5)]; x.fillRect(i * t + 4, j * t + 4, t - 8, t - 8);
      const gr = x.createRadialGradient(i * t + t * r(), j * t + t * r(), 2, i * t + t / 2, j * t + t / 2, t * 0.8); gr.addColorStop(0, 'rgba(255,230,200,.12)'); gr.addColorStop(1, 'rgba(60,20,0,.12)'); x.fillStyle = gr; x.fillRect(i * t + 4, j * t + 4, t - 8, t - 8); } }, [7, 7]); yield;
  const fl = plane(g, 2 * IW, DZ - 0.3, new THREE.MeshStandardMaterial({ map: tile, roughness: 0.55 }), 0, 0.02, -(DZ + 0.3) / 2); fl.rotation.x = -HP;
  const mat = plane(g, 1.4, 0.8, M('#3a2f27', { rough: 1 }), 0, 0.025, -0.9); mat.rotation.x = -HP;
  // 천장 + 들보
  const ce = plane(g, 2 * IW, DZ - 0.3, M('#fbf8f2', { emissive: '#bcb5a8', ei: 0.7 }), 0, GH - 0.1, -(DZ + 0.3) / 2); ce.rotation.x = HP;
  for (let z = -1.4; z > -DZ + 0.4; z -= 1.7) { box(g, 2 * IW, 0.2, 0.22, oakD, 0, GH - 0.2, z); yield; } yield;
  // 흰 벽돌 벽
  const brick = (rw) => tex(512, 512, (x, w, h) => { x.fillStyle = '#d9d5cf'; x.fillRect(0, 0, w, h); const r = rng(3), bh = h / 16, bw = w / 6;
    for (let j = 0; j < 16; j++) for (let i = -1; i < 7; i++) { const v = 238 + Math.floor(r() * 14); x.fillStyle = `rgb(${v},${v - 3},${v - 8})`; x.fillRect(i * bw + (j % 2) * bw / 2 + 3, j * bh + 3, bw - 6, bh - 6); } }, [rw, GH / 2]);
  const wallS = new THREE.MeshStandardMaterial({ map: brick(D / 2), roughness: 0.9 }), wallB = new THREE.MeshStandardMaterial({ map: brick(W), roughness: 0.9 }); yield;
  plane(g, DZ - 0.15, GH, wallS, -IW, GH / 2, -(DZ + 0.15) / 2, HP); plane(g, DZ - 0.15, GH, wallS, IW, GH / 2, -(DZ + 0.15) / 2, -HP);
  plane(g, 2 * IW, GH, wallB, 0, GH / 2, -DZ);
  // 창 안쪽 진열 단(밖에서 보임)
  const xa = DOOR + 0.3, xb = IW - 0.05;
  let r = rng(41), n = 0; const ks = order(17);
  for (const s of [-1, 1]) {
    box(g, xb - xa, 0.55, 0.6, oak, s * (xa + xb) / 2, 0.275, -0.55);
    for (let x = xa + 0.3; x < xb - 0.15; x += 0.55, n++) { const p = bucket(g, F, ks[n % ks.length], s * x, 0.55, -0.55 + (n % 2 ? 0.08 : -0.08), r, 0.85, { n: 11, h0: 0.3, h1: 0.6 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); }
    rects.push(Fm.rectW(Math.min(s * xa, s * xb), Math.max(s * xa, s * xb), -0.9, -0.2));
    yield;
  } yield;
  // 가운데 2단 원목 테이블
  { const tx = -1.7, tz = -5.3;
    box(g, 3.0, 0.06, 1.3, oak, tx, 0.82, tz); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.08, 0.8, 0.08, oakD, tx + sx * 1.4, 0.4, tz + sz * 0.58); yield; box(g, 2.8, 0.04, 1.1, oakD, tx, 0.2, tz);
    box(g, 2.0, 0.32, 0.5, oakD, tx, 1.01, tz);
    for (let i = 0; i < 5; i++, n++) for (const sz of [-1, 1]) { if (i === 2 && sz > 0) continue; const p = bucket(g, F, ks[n++ % ks.length], tx - 1.2 + i * 0.6, 0.85, tz + sz * 0.42, r, 0.8, { n: 11, h0: 0.28, h1: 0.5 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); } yield;
    for (let i = 0; i < 3; i++, n++) { const p = bucket(g, F, ks[n % ks.length], tx - 0.65 + i * 0.65, 1.17, tz, r, 0.85, { n: 13, h0: 0.35, h1: 0.65 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); yield; } yield;
    rects.push(Fm.rectW(tx - 1.55, tx + 1.55, tz - 0.7, tz + 0.7)); } yield;
  // 왼쪽 벽: 낮은 단 위 큰 양동이 줄 + 위 선반 화분 + 드라이플라워
  { const x = -IW + 0.32; box(g, 0.6, 0.22, 7.2, oakD, x, 0.11, -5.2);
    for (let z = -1.9; z > -8.6; z -= 0.6, n++) { const p = bucket(g, F, ks[n % ks.length], x, 0.22, z, r, 1.0, { n: 13, h0: 0.45, h1: 0.85 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); yield; } yield;
    rects.push(Fm.rectW(-IW - 0.1, -IW + 0.65, -8.9, -1.5));
    box(g, 0.32, 0.05, 6.4, oak, -IW + 0.16, 2.35, -5.2);
    for (let z = -2.3; z > -8.2; z -= 0.75, n++) { const k = n % 3 === 0 ? 'fern' : n % 5 === 0 ? 'cactus' : MAIN[n % MAIN.length], p = pot(g, F, k, -IW + 0.17, 2.375, z, r, 0.95); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); yield; } yield;
    box(g, 0.03, 0.03, 6.0, brass, -IW + 0.22, 3.55, -5.2);
    for (let z = -2.4; z > -8.1; z -= 0.55) { const col = any(['#b3475c', '#d9a441', '#8e6bd6', '#c98a6b', '#a8b38a', '#e8d8b0'], r), cx = -IW + 0.24; F.seg(v3(cx, 3.55, z), v3(cx, 3.42, z), 0.004, '#8a6a40');
      for (let i = 0; i < 9; i++) { const a = i * 0.7, top = v3(cx + Math.cos(a) * 0.015, 3.42, z + Math.sin(a) * 0.015), tip = v3(cx + Math.cos(a) * 0.08, 3.0 - r() * 0.12, z + Math.sin(a) * 0.08); F.seg(top, tip, 0.003, '#8c8a52'); F.add('p', col, tip.x, tip.y, tip.z, 0.02, 0.026, 0.02); } yield; } yield;
  } yield;
  // 오른쪽 벽: 바닥 양동이 줄(카운터 앞까지)
  { const x = IW - 0.32; box(g, 0.6, 0.22, 4.4, oakD, x, 0.11, -3.6);
    for (let z = -1.7; z > -5.6; z -= 0.6, n++) { const p = bucket(g, F, ks[n % ks.length], x, 0.22, z, r, 1.0, { n: 13, h0: 0.45, h1: 0.85 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); yield; } yield;
    rects.push(Fm.rectW(IW - 0.65, IW + 0.1, -5.9, -1.3)); }
  // 뒷벽: 3단 오크 선반(화분·꽃병) + 바닥 양동이 줄
  { const x0 = -2.9, x1 = IW - 0.2, cx = (x0 + x1) / 2, z = -DZ + 0.24;
    for (const y of [0.95, 1.7, 2.45]) { box(g, x1 - x0, 0.05, 0.42, oak, cx, y, z); yield; } yield;
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 5) { box(g, 0.06, 2.6, 0.42, oakD, x, 1.3, z); yield; } yield;
    [0.975, 1.725, 2.475].forEach((y, row) => { for (let x = x0 + 0.35; x < x1 - 0.2; x += 0.62, n++) {
      if ((n + row) % 2) { const k = n % 4 === 0 ? 'fern' : n % 7 === 0 ? 'cactus' : MAIN[n % MAIN.length], p = pot(g, F, k, x, y, z, r, 0.95); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); }
      else { const k = ks[n % ks.length]; cyl(g, 0.07, 0.055, 0.26, glass, x, y + 0.13, z, 10); bunch(F, k, x, y + 0.2, z, { n: 7, rb: 0.035, R: 0.13, h0: 0.18, h1: 0.32, s0: 1.3, s1: 1.8, mix: 0.2 }, r); picks.push({ k, ...Fm.toW(x, z), y: y + 0.45 }); } } }); yield;
    for (let x = x0 + 0.3; x < 1.9; x += 0.6, n++) { const p = bucket(g, F, ks[n % ks.length], x, 0, z + 0.48, r, 1.05, { n: 12, h0: 0.45, h1: 0.8 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); yield; } yield;
    rects.push(Fm.rectW(x0 - 0.1, x1 + 0.3, -DZ - 0.1, z + 0.8)); } yield;
  // 왼쪽 뒤 유리 냉장 쇼케이스
  { const cx = -IW + 1.3, cz = -DZ + 0.5, cw = 2.3, ch = 2.35, cd = 0.9;
    const white = M('#f4f4f2', { rough: 0.4 });
    box(g, cw, ch, 0.05, white, cx, ch / 2, cz - cd / 2); for (const s of [-1, 1]) { box(g, 0.06, ch, cd, black, cx + s * cw / 2, ch / 2, cz); yield; } yield; box(g, cw, 0.25, cd, black, cx, ch - 0.125, cz); box(g, cw, 0.2, cd, black, cx, 0.1, cz);
    plane(g, cw - 0.3, 0.12, M('#ffffff', { emissive: '#eaf6ff', ei: 1.2 }), cx, ch - 0.28, cz, 0).rotation.x = HP;
    box(g, cw - 0.1, 0.12, 0.03, M('#1f3b2c'), cx, ch - 0.12, cz + cd / 2 + 0.005);
    for (const y of [0.2, 1.2]) { box(g, cw - 0.12, 0.03, cd - 0.1, white, cx, y, cz); for (let i = 0; i < 4; i++, n++) { const p = bucket(g, F, ks[n % ks.length], cx - 0.82 + i * 0.55, y + 0.015, cz, r, 0.7, { n: 9, h0: 0.22, h1: 0.4, s0: 1.3, s1: 1.8 }); picks.push({ ...p, ...Fm.toW(p.x, p.z) }); } yield; } yield;
    plane(g, cw - 0.12, ch - 0.45, glass, cx, ch / 2, cz + cd / 2).renderOrder = 4; box(g, 0.04, ch - 0.45, 0.04, black, cx, ch / 2, cz + cd / 2); box(g, 0.03, 0.5, 0.05, M('#c0c6c9', { metal: 0.8, rough: 0.3 }), cx - 0.1, 1.2, cz + cd / 2 + 0.04);
    rects.push(Fm.rectW(cx - cw / 2 - 0.1, cx + cw / 2 + 0.05, -DZ - 0.1, cz + cd / 2 + 0.1)); } yield;
  // 오른쪽 카운터: 녹색 판넬 몸 + 대리석 상판 + 계산대·포장지·리본·꽃병
  const CX = 3.6, CZ = -7.4;
  { const bead = tex(256, 128, (x, w, h) => { x.fillStyle = '#2d5240'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 16) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(i, 0, 2, h); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(i + 2, 0, 2, h); } }, [3, 1]);
    box(g, 2.6, 0.92, 1.0, new THREE.MeshStandardMaterial({ map: bead, roughness: 0.5 }), CX, 0.46, CZ);
    const marble = tex(256, 128, (x, w, h) => { x.fillStyle = '#f3f1ec'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(120,120,120,.25)'; const rr = rng(4); for (let i = 0; i < 9; i++) { x.lineWidth = 1 + rr() * 1.5; x.beginPath(); x.moveTo(rr() * w, 0); for (let j = 1; j < 6; j++) x.lineTo(rr() * w, j * h / 5); x.stroke(); } }); yield;
    box(g, 2.72, 0.05, 1.1, new THREE.MeshStandardMaterial({ map: marble, roughness: 0.25 }), CX, 0.945, CZ);
    box(g, 2.64, 0.08, 1.04, oakD, CX, 0.04, CZ);
    box(g, 0.34, 0.16, 0.3, black, CX + 0.8, 1.05, CZ - 0.1); const scr = box(g, 0.3, 0.2, 0.02, M('#111', { emissive: '#3c6e8c', ei: 0.6 }), CX + 0.8, 1.22, CZ - 0.05); scr.rotation.x = -0.3;
    const roll = cyl(g, 0.07, 0.07, 0.8, M('#c7a27a', { rough: 0.8 }), CX - 0.55, 1.04, CZ - 0.25, 12); roll.rotation.z = HP;
    for (const s of [-1, 1]) { box(g, 0.03, 0.14, 0.1, black, CX - 0.55 + s * 0.42, 1.0, CZ - 0.25); yield; } yield;
    ['#d81e3a', '#f2d6e3', '#c9a45a', '#ffffff'].forEach((c, i) => { const sp = cyl(g, 0.045, 0.045, 0.05, M(c, { rough: 0.6 }), CX + 0.1 + i * 0.12, 1.0, CZ + 0.3, 12); sp.rotation.x = HP; });
    cyl(g, 0.08, 0.06, 0.3, glass, CX - 0.1, 1.12, CZ + 0.2, 12); bunch(F, 'peony', CX - 0.1, 1.2, CZ + 0.2, { n: 9, rb: 0.04, R: 0.16, h0: 0.25, h1: 0.4, s0: 1.4, s1: 1.9 }, r);
    // 뒤 벽 포장지 걸이
    const wx = IW - 0.12; for (const y of [1.5, 2.05]) { cyl(g, 0.015, 0.015, 1.8, brass, wx, y, CZ, 6).rotation.x = HP; yield; } yield;
    ['#f2d6e3', '#c7a27a', '#ffffff', '#cfe3d4', '#1f3b2c', '#e9c9a8'].forEach((c, i) => { const rl = cyl(g, 0.06, 0.06, 0.26, M(c, { rough: 0.8 }), wx - 0.06, i % 2 ? 2.05 : 1.5, CZ - 0.65 + Math.floor(i / 2) * 0.62, 12); rl.rotation.x = HP; rl.rotation.z = 0; rl.rotation.set(HP, 0, 0); });
    rects.push(Fm.rectW(CX - 1.35, CX + 1.35, CZ - 0.55, CZ + 0.55), Fm.rectW(CX - 1.35, W, CZ - 2.2, CZ - 0.55)); } yield;
  // 행잉 플랜트 + 펜던트
  { const bulb = M('#fff3d6', { emissive: '#ffd68a', ei: 1.6 });
    for (const [x, z] of [[-3.6, -2.4], [0.9, -2.6], [3.2, -2.4], [-4.2, -8.3], [0.4, -8.7], [-0.4, -6.9]]) {
      const y = 2.95; F.seg(v3(x, GH - 0.3, z), v3(x, y + 0.16, z), 0.003, '#5b4a36');
      cyl(g, 0.13, 0.09, 0.16, M('#f2efe8', { rough: 0.6 }), x, y + 0.08, z, 12);
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r(), x0 = x + Math.cos(a) * 0.12, z0 = z + Math.sin(a) * 0.12, L = 5 + Math.floor(r() * 6); let pp = v3(x0, y + 0.14, z0);
        for (let j = 0; j < L; j++) { const q = v3(x0 + Math.cos(a) * j * 0.02 + (r() - 0.5) * 0.02, y + 0.1 - j * 0.11, z0 + Math.sin(a) * j * 0.02 + (r() - 0.5) * 0.02); F.seg(pp, q, 0.003, '#4c7a35'); F.add('p', j % 2 ? '#5b9a44' : '#78b85a', q.x, q.y, q.z, 0.028, 0.006, 0.022, 0.6 + r(), r() * TAU); pp = q; } } yield;
    } yield;
    for (const [x, z] of [[-1.7, -4.2], [-1.7, -6.4], [2.0, -3.5], [3.6, -6.4], [-3.6, -9.3]]) {
      F.seg(v3(x, GH - 0.3, z), v3(x, 3.05, z), 0.004, '#222');
      cyl(g, 0.04, 0.26, 0.24, black, x, 2.93, z, 16); cyl(g, 0.255, 0.255, 0.012, brass, x, 2.81, z, 16); cyl(g, 0.06, 0.06, 0.09, bulb, x, 2.82, z, 10);
      yield;
    } yield;
  }
  return { picks, rects, counter: Fm.toW(CX - 0.2, CZ + 1.2), clerk: { lx: CX, lz: CZ - 0.85 } };
}

export function* buildFlorist(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(FL.x, 0, FL.Z0); statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); scene.add(dyn);
  const FO = flora(), ex = yield* exterior(ext, dyn, FO), foM = FO.mesh(); dyn.add(foM);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'florist'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const FI = flora(), inn = yield* interior(inner, FI);
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat); const fiM = FI.mesh(); yield; room.add(fiM);
  // 점원: 갈색 똥머리 + 해바라기 핀 + 파랑 앞치마
  let staff = null;
  {
    staff = makeAvatar({ seed: 'fl-staff', look: { hs: 7, hc: 3, top: 0, tc: 5, bot: 0, bc: 7, bd: 0, ow: 0, ew: 0 } });
    const b = staff.folk.body, aM = M('#0B5394', { rough: 0.75 });
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.3, 0.02), aM); bib.position.set(0, 0.28, 0.135); bib.rotation.x = -0.1; b.add(bib);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.26), aM); st.position.set(s * 0.06, 0.445, 0); b.add(st); yield; } yield;
    const pin = new THREE.Group(); pin.position.set(0.09, 0.2, 0.05); staff.head.add(pin); pin.rotation.y = 0.6;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; ball(pin, 0.012, '#ffd21f', Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0, 1.6, 0.6, 0.4).rotation.z = a; yield; } yield;
    ball(pin, 0.014, '#6b3e14', 0, 0, 0.004, 1, 1, 0.5);
    const w = Fm.toW(inn.clerk.lx, inn.clerk.lz); staff.g.position.set(w.x, 0, w.z); staff.g.rotation.y = 0; scene.add(staff.g);
  } yield;
  const out = { seats: [], colliders: [], rects: [...Fm.wallRects(), ...inn.rects, Fm.rectW(-W, -DOOR - 0.2, 0.2, 1.22), Fm.rectW(DOOR + 0.2, W, 0.2, 1.22)], labels: [{ n: '꽃집', ...Fm.toW(0, -D / 2) }], rooms: [room], picks: [...ex.picks, ...inn.picks] };
  out.tris = () => [foM, fiM].map((m) => (m.geometry?.index?.count || 0) / 3);
  out.near = (x, z) => Math.hypot(x - FL.x, z - (FL.Z0 - D / 2 + 2)) < 11;
  out.clampWalk = (P) => { const L = Fm.toL(P.x, P.z); if (L.lz > 1.15 && L.lz < 1.6 && Math.abs(L.lx) < W) return false; return Fm.clampWalk(P); }; yield;
  out.inside = Fm.inside; out.camBox = Fm.camBox;
  out.counter = inn.counter; out.Fm = Fm;
  let open = 0;
  // 바깥 진열대 꽃(수십만 삼각형)은 35m 밖이면 칸 묶기로 줄인 것(꽃 무더기 색 덩어리)으로
  const foHi = foM.geometry, foLo = foHi ? yield* simplifySteps(foHi, 0.035) : null;
  out.showNear = (cx, cz) => {
    const d = Math.hypot(cx - FL.x, cz - (FL.Z0 - D / 2)), v = roomSeen(Fm.box, cx, cz, d < 80, 28); room.visible = v; if (staff) staff.g.visible = v;
    if (foLo) foM.geometry = d > (Q.touch ? 20 : 35) ? foLo : foHi; // d 는 건물 가운데까지(진열대는 그보다 12m 앞): 휴대폰은 약 8m 부터 줄인 것
  };
  let greetAt = 0, waveT = 0;
  out.say = null; yield; // main 이 말풍선 함수를 넣는다
  out.staffHead = (o) => staff.head.getWorldPosition(o);
  out.staffShown = () => room.visible;
  out.wave = () => { waveT = 2.5; };
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 1.6 && Math.abs(L.lz) < 1.8 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 5); ex.leaf.rotation.y = -open * 1.45;
    if (!room.visible || !P) return;
    const w = staff.g.position, ins = Fm.inside(P.x, P.z), a = ins ? Math.atan2(P.x - w.x, P.z - w.z) : 0;
    let d = a - staff.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); staff.g.rotation.y += d * Math.min(1, dt * 3);
    const tt = performance.now() / 1000;
    if (ins && Math.hypot(P.x - w.x, P.z - w.z) < 5.5 && tt > greetAt) { greetAt = tt + 25; waveT = 2.5; out.say?.('fl-staff', '어서 오세요! 꽃에 마우스를 대 보세요'); }
    waveT = Math.max(0, waveT - dt);
    staff.update(dt, { moving: false, pose: waveT > 0 ? 'emo:hello' : null });
  };
  return out;
}

// 상호작용: 조준한 화분(꽃말 안내) → 클릭하면 그 꽃이 손에(계산 전 'fs:<꽃>') → 들고 카운터 앞에서 Shift = 계산 → 비닐에 싼 꽃다발('bq:<꽃>')
// 계산 안 한 꽃을 들고 꽃집을 나가면 내려놓고 나옴
export function createFlorist({ shop, P, aimRay, fruit, toast }) {
  const v = new THREE.Vector3();
  const card = document.createElement('div');
  card.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);background:#fff;border-radius:14px;padding:16px 26px;box-shadow:0 8px 30px rgba(0,0,0,.18);font:600 15px Inter,"Asta Sans",system-ui,sans-serif;color:#222;text-align:center;pointer-events:none;opacity:0;transition:opacity .3s;z-index:40';
  document.body.appendChild(card);
  let cardT = 0;
  function showCard(k, from) {
    const F = FLOWERS[k]; if (!F) return;
    card.innerHTML = `<div style="font:italic 900 13px Georgia,serif;letter-spacing:.08em;color:#888">FLOWER.</div><div style="font-size:20px;margin:6px 0 4px">${F.n}</div><div style="color:#555;font-weight:500">꽃말 · ${F.lang}</div>${from ? `<div style="margin-top:8px;color:#999;font-size:12px">${from}</div>` : ''}`;
    card.style.opacity = '1'; cardT = 4.5;
  }
  function target() {
    if (P.sit || !shop.near(P.x, P.z)) return null;
    const ray = aimRay(); let best = null, ba = 0.13;
    for (const p of shop.picks) {
      if (Math.hypot(p.x - P.x, p.z - P.z) > 3.2) continue;
      v.set(p.x, p.y, p.z).sub(ray.origin); const L = v.length(); if (L < 0.2) continue;
      const a = Math.acos(Math.min(1, v.dot(ray.direction) / L)); if (a < ba) { ba = a; best = p; }
    }
    return best;
  }
  const hint = (t) => `${FLOWERS[t.k].n} · ${FLOWERS[t.k].lang}   Click 손에 들기`;
  const held = () => fruit.heldBy(fruit.me);
  const unpaid = () => { const f = held(); return f && f.kind.startsWith('fs:') ? f : null; };
  // 고르기: 손이 비었거나 계산 전 꽃을 들고 있으면 바꿔 듦
  const canChoose = () => !held() || !!unpaid();
  function choose(t) {
    if (!canChoose()) { toast?.('손에 든 걸 먼저 내려놓아 주세요'); return; }
    const u = unpaid(); if (u) { if (u.kind === 'fs:' + t.k) return; fruit.discard(u.id); }
    fruit.give('fs:' + t.k, [P.x, 1.2, P.z]); toast?.(`${FLOWERS[t.k].n} — 들고 카운터에서 Shift 로 계산`);
  }
  const canOrder = () => !!unpaid() && !P.sit && Math.hypot(P.x - shop.counter.x, P.z - shop.counter.z) < 1.6;
  function order() { const u = unpaid(); if (!u || !canOrder()) return false; const k = u.kind.slice(3); fruit.discard(u.id); fruit.give('bq:' + k, [P.x, 1.2, P.z]); showCard(k, '계산하고 포장했어요. 꾹 눌러 던지면 선물할 수 있어요'); return true; }
  return {
    target, hint, choose, canChoose, canOrder, order, showCard,
    update(dt) { if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.style.opacity = '0'; } const u = unpaid(); if (u && !shop.near(P.x, P.z)) { fruit.discard(u.id); toast?.('계산 안 한 꽃은 꽃집에 두고 나왔어요'); } },
    get pick() { const u = unpaid(); return u ? u.kind.slice(3) : null; },
  };
}
