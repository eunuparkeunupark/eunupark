// 캐릭터 꾸미기: 머리 모양·머리 색·상의·하의·장신구를 진짜 3D 메시로 Folk(js/v/folk.js) 위에 입힌다.
// look = {hs 머리 모양, hc 머리 색, top 상의, tc 상의 색, bot 하의, bc 하의 색, acc 장신구 비트(1 선글라스·2 금목걸이·4 시계)}
// bd 수염, fr 앞머리·ln 길이(생머리·똥머리·포니테일만), ow 외투·oc 외투 색. 문자열로는 숫자 14자리(머리 모양 2자리 + 나머지 한 자리씩 + 끝 = 판 4).
// 옛 판: 12자리 끝 3 은 외투 없음, 10자리 끝 2 → V2, 끝 1(Long Buzz Cut 이 있던 목록) → V1 → V2, 옛 7·9자리는 OLD_HS → V1 → V2. presence 행 `look`·P2P `lk` 로 남에게 보낸다.
// 상의·외투 몸통과 소매는 js/clothes.js(거리 함수로 만든 매끈한 메시, 어깨 공과 소매가 같은 회전축이라 이음새가 없다).
// 좌표는 Folk 기준(키 0.9, avatar.js 가 2배): 몸통 원기둥 y 0.06~0.44(반지름 0.16→0.1), 머리 중심 y 0.62·두개골 r 0.21, 팔 회전축 (±0.11, 0.4).
import * as THREE from 'three';
import { hairMeshes, beardMeshes, BEARDS } from './hair.js';
import { topMeshes, outerMeshes, OUTER_DEF, rAt } from './clothes.js';
export { BEARDS };

export const HAIRS = [
  { k: 'bald', n: '빡빡이' }, { k: 'buzz', n: 'Buzz Cut' }, { k: 'curly', n: '뽀글머리' }, { k: 'slick', n: '올빽' },
  { k: 'part', n: '가르마' }, { k: 'spiky', n: '뾰족머리' }, { k: 'straight', n: '생머리', opt: true }, { k: 'bun', n: '똥머리', opt: true }, { k: 'pony', n: '포니테일', opt: true },
  // 받은 머리 메시 그대로(hair.js 의 loadLib, data/hair/<key>.bin)
  ...[['dandy', '댄디컷'], ['mush', '버섯머리'], ['wolf', '울프컷'], ['shag', '샤기컷'], ['bob', '보브컷'], ['midbang', '중단발'], ['longside', '긴 옆가르마'], ['hime', '히메컷'],
    ['fullbang', '일자 앞머리'], ['wave', '긴 웨이브'], ['curllong', '긴 곱슬'], ['curlmid', '중간 곱슬'], ['hipony', '하이 포니테일'], ['bangpony', '앞머리 포니테일'],
    ['twinwave', '양갈래 웨이브'], ['twinbun', '양쪽 똥머리'], ['topbun', '올림 똥머리'], ['braids', '양갈래 땋은머리'], ['sidebraid', '옆 땋은머리']].map(([k, n]) => ({ k: 'lib:' + k, n })),
];
// 생머리·똥머리·포니테일(opt)만 고르는 앞머리·머리 길이
export const FRINGES = [{ k: 'mussel', n: '홍합머리' }, { k: 'three', n: '앞머리' }, { k: 'swept', n: '깐머리' }];
export const LENGTHS = [{ k: 'short', n: '단발' }, { k: 'long', n: '긴머리' }];
// 판 2 목록 번호 → [지금 번호, 앞머리, 길이]: 단발 앞머리·긴 단발 앞머리 → 생머리 + 홍합, 긴 똥머리 → 똥머리 긴머리, 포니테일 → 깐머리 긴머리
const V2 = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0], [5, 0, 0], [7, 0, 0], [7, 0, 1], [6, 0, 0], [6, 0, 1], [8, 2, 1]];
// 판 1 목록(Long Buzz Cut 포함) 번호 → 판 2 번호. Long Buzz Cut 은 Buzz Cut
const V1 = [0, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// 옛 목록(7·9자리 look) 번호 → 판 1 번호. 없어진 머리(땋은·긴·덮머리·레이어드·울프·펌)는 빡빡이
const OLD_HS = [3, 1, 0, 0, 0, 5, 4, 0, 0, 0, 0, 9, 11];
export const HAIR_COLORS = ['#F7DDB1', '#F1C232', '#452A0D', '#AB7C49', '#000000'];
// 목록 번호는 저장된 look 과 맞아야 해서 새 것은 뒤에 붙이고, 화면 순서는 ORDER 로(없음이 맨 앞)
export const TOPS = [{ k: 'tee', n: '티셔츠' }, { k: 'tank', n: '난닝' }, { k: 'hoodie', n: '후드티' }, { k: 'shirt', n: '셔츠' }, { k: 'none', n: '없음' }];
export const BOTTOMS = [{ k: 'pants', n: '바지' }, { k: 'skirt', n: '치마' }, { k: 'none', n: '없음' }];
export const OUTERS = [{ k: 'none', n: '없음' }, { k: 'trench', n: '트렌치코트' }, { k: 'puffer', n: '패딩' }, { k: 'cardigan', n: '가디건' }, { k: 'jumper', n: '점퍼' }];
export const ORDER = { top: [4, 0, 1, 2, 3], bot: [2, 0, 1], ow: [0, 1, 2, 3, 4] };
// 외투 색: 커피(트렌치)·베이지·빨강·네이비·카키·회색·검정·크림
export const OUTER_COLORS = ['#6F4E37', '#C8A97E', '#C62828', '#1F2A44', '#4B5320', '#9A9A9A', '#1A1A1A', '#EFE9DC'];
export const outerDefColor = (ow) => OUTER_DEF[OUTERS[ow]?.k] ?? 0;
export const CLOTH = ['#CC0000', '#0B5394', '#674EA7', '#F1C232', '#6AA84F', '#FFFFFF', '#999999', '#000000'];
export const ACCS = [{ k: 'shades', n: '선글라스', bit: 1 }, { k: 'chain', n: '금목걸이', bit: 2 }, { k: 'watch', n: '시계', bit: 4 }];

const clampI = (v, n) => { v = Math.floor(+v || 0); return v >= 0 && v < n ? v : 0; };
export function normLook(o) {
  o = o || {};
  return { hs: clampI(o.hs, HAIRS.length), hc: clampI(o.hc, HAIR_COLORS.length), top: clampI(o.top, TOPS.length), tc: clampI(o.tc, CLOTH.length), bot: clampI(o.bot, BOTTOMS.length), bc: clampI(o.bc, CLOTH.length), acc: clampI(o.acc, 8), bd: clampI(o.bd, BEARDS.length), fr: clampI(o.fr, FRINGES.length), ln: clampI(o.ln, LENGTHS.length), ow: clampI(o.ow, OUTERS.length), oc: clampI(o.oc, OUTER_COLORS.length) };
}
export const encode = (l) => { l = normLook(l); return `${String(l.hs).padStart(2, '0')}${l.hc}${l.top}${l.tc}${l.bot}${l.bc}${l.acc}${l.bd}${l.fr}${l.ln}${l.ow}${l.oc}4`; }; // 끝 4 = 지금 판
export function decode(s) {
  if (typeof s !== 'string' || !/^([0-9]{7}|[0-9]{9}|[0-9]{10}|[0-9]{12}|[0-9]{14})$/.test(s)) return null;
  const d = [...s].map(Number);
  if (s.length === 14) return d[13] === 4 ? normLook({ hs: d[0] * 10 + d[1], hc: d[2], top: d[3], tc: d[4], bot: d[5], bc: d[6], acc: d[7], bd: d[8], fr: d[9], ln: d[10], ow: d[11], oc: d[12] }) : null;
  if (s.length === 12 && d[11] === 3) return normLook({ hs: d[0] * 10 + d[1], hc: d[2], top: d[3], tc: d[4], bot: d[5], bc: d[6], acc: d[7], bd: d[8], fr: d[9], ln: d[10] });
  if (s.length === 12) return null;
  // 판 2 번호로 맞춘 뒤 V2 로
  const v2 = s.length === 7 ? V1[OLD_HS[d[0]] ?? 0] : s.length === 9 ? V1[OLD_HS[d[0] * 10 + d[1]] ?? 0] : d[9] === 2 ? d[0] * 10 + d[1] : V1[d[0] * 10 + d[1]];
  const [hs, fr, ln] = V2[v2] ?? V2[0];
  if (s.length === 7) return normLook({ hs, fr, ln, hc: d[1], top: d[2], tc: d[3], bot: d[4], bc: d[5], acc: d[6], bd: 0 });
  return normLook({ hs, fr, ln, hc: d[2], top: d[3], tc: d[4], bot: d[5], bc: d[6], acc: d[7], bd: d[8] });
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// 꾸민 적 없는 사람·로봇: uid 로 정해지는 기본 모양
export function defaultLook(seed) {
  const h = hash(seed);
  return normLook({ hs: (h % HAIRS.length), hc: (h >> 4) % HAIR_COLORS.length, top: (h >> 8) % 4, tc: (h >> 11) % CLOTH.length, bot: (h >> 14) % 4 === 0 ? 1 : 0, bc: [1, 7, 6, 1, 7][(h >> 17) % 5], acc: (h >> 20) % 9 === 0 ? 1 : 0, bd: (h >> 23) % 5 === 0 ? 1 + ((h >> 26) % 3) : 0, fr: (h >>> 28) % 3, ln: (h >>> 30) % 2, ow: (h >>> 5) % 6 === 0 ? 1 + ((h >>> 9) % 4) : 0, oc: (h >>> 13) % OUTER_COLORS.length });
}
// 겉에 보이는 윗옷 색(외투 > 상의 > 맨몸 흰색): 사람 목록·미니맵 얼굴 테두리
export const topColor = (l) => { l = normLook(l); return l.ow ? OUTER_COLORS[l.oc] : TOPS[l.top].k === 'none' ? '#FFFFFF' : CLOTH[l.tc]; };

// ── 재질·도움 ──
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.62, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide });
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const lift = (c, k) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString();
const YW = 0.2; // 허리

// 모양마다 만든 기하는 한 번만(사람이 많아도 같은 것을 같이 쓴다). 재질은 사람마다 새로(젖음·붉어짐을 따로 바꾸므로)
const GEO = new Map();
const geo = (key, make) => { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; };
const sph = (r, ws = 18, hs = 12, ...a) => new THREE.SphereGeometry(r, ws, hs, ...a);

// ── 부품 만들기 ──
// 상의: 몸통·소매는 clothes.js, 여기서는 다른 색 작은 부품(후드 끈·셔츠 깃·단추)
function topParts(k, color, f) {
  const P = { body: f.body, armL: f.armL, armR: f.armR }, out = topMeshes(k, color).map(([p, o]) => [P[p], o]);
  const add = (g, m, p, r) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); out.push([f.body, o]); return o; };
  if (k === 'hoodie') {
    const cm = M('#f4f4f4', { r: 0.6 });
    for (const x of [-0.03, 0.03]) {
      add(geo('cord', () => new THREE.CylinderGeometry(0.004, 0.004, 0.085, 6)), cm, [x, 0.385, rAt(0.385) + 0.014], [-0.16, 0, 0]);
      add(geo('aglet', () => new THREE.CylinderGeometry(0.0055, 0.0055, 0.014, 6)), M('#cfcfcf', { r: 0.4, m: 0.5 }), [x, 0.338, rAt(0.338) + 0.02], [-0.16, 0, 0]);
    }
  }
  if (k === 'shirt') {
    const col = M(lift(color, 0.12), { r: 0.7 });
    for (const sd of [-1, 1]) add(geo('flap', () => new THREE.BoxGeometry(0.07, 0.04, 0.012)), col, [sd * 0.034, 0.433, 0.088], [-0.55, 0, sd * 0.55]);
    add(geo('placket', () => new THREE.BoxGeometry(0.014, 0.21, 0.006)), M(shade(color, 0.86), { r: 0.75 }), [0, 0.315, rAt(0.315) + 0.008], [-0.157, 0, 0]);
    const bt = M(color === '#FFFFFF' ? '#9a9a9a' : '#f6f6f6', { r: 0.4 });
    for (const y of [0.395, 0.345, 0.295, 0.245]) add(geo('button', () => sph(0.0075, 8, 6)), bt, [0, y, rAt(y) + 0.012]);
  }
  return out;
}
const outerParts = (k, color, f) => { const P = { body: f.body, armL: f.armL, armR: f.armR }; return outerMeshes(k, color).map(([p, o]) => [P[p], o]); };

// covered: 상의(후드티)·외투가 허리를 덮으면 벨트·치마 허리띠는 숨긴다
function bottomParts(k, color, f, covered) {
  const out = [], m = M(color, { r: 0.8 });
  if (k === 'none') return out;
  const add = (g, mm = m, p, r) => { const o = new THREE.Mesh(g, mm); if (p) o.position.set(...p); if (r) o.rotation.set(...r); out.push([f.body, o]); return o; };
  if (k === 'skirt') {
    add(geo('skirt', () => new THREE.CylinderGeometry(rAt(YW) + 0.006, 0.205, 0.155, 30, 1, true)), M(color, { r: 0.8, side: THREE.DoubleSide }), [0, YW - 0.0775, 0]);
    if (!covered) add(geo('band', () => new THREE.TorusGeometry(rAt(YW) + 0.006, 0.01, 8, 28)), M(shade(color, 0.8), { r: 0.7 }), [0, YW, 0], [Math.PI / 2, 0, 0]);
    return out;
  }
  const y0 = 0.045;
  add(geo('pants', () => new THREE.CylinderGeometry(rAt(YW) + 0.004, rAt(y0) + 0.004, YW - y0, 28)), m, [0, (YW + y0) / 2, 0]);
  for (const z of [1, -1]) add(geo('seam', () => new THREE.BoxGeometry(0.007, 0.1, 0.005)), M(shade(color, 0.55), { r: 0.9 }), [0, 0.1, z * (rAt(0.1) + 0.005)], [z * 0.157, 0, 0]);
  if (covered) return out;
  add(geo('belt', () => new THREE.TorusGeometry(rAt(YW) + 0.006, 0.011, 8, 28)), M(color === '#000000' ? '#6b4423' : '#262626', { r: 0.5 }), [0, YW, 0], [Math.PI / 2, 0, 0]);
  add(geo('buckle', () => new THREE.BoxGeometry(0.03, 0.022, 0.01)), M('#cfc7b0', { r: 0.3, m: 0.8 }), [0, YW, rAt(YW) + 0.016]);
  return out;
}

function shadesG(side) {
  return geo('lens' + side, () => {
    const pts = [[-0.062, 0.032], [0.058, 0.036], [0.056, -0.012], [0.02, -0.04], [-0.05, -0.032]].map(([x, y]) => new THREE.Vector2(x * side, y));
    if (side < 0) pts.reverse();
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.012, bevelEnabled: false });
    g.translate(0, 0, -0.006); return g;
  });
}
function accParts(acc, f, handL) {
  const out = [];
  if (acc & 1) {
    const lm = M('#0b0b0d', { r: 0.12, m: 0.45 }), fm = M('#161618', { r: 0.35, m: 0.3 });
    for (const sd of [-1, 1]) {
      const l = new THREE.Mesh(shadesG(-sd), lm); l.position.set(sd * 0.078, 0.028, 0.205); l.rotation.y = sd * 0.3; out.push([f.head, l]);
      const t = new THREE.Mesh(geo('temple', () => new THREE.BoxGeometry(0.008, 0.009, 0.17)), fm); t.position.set(sd * 0.152, 0.045, 0.12); t.rotation.y = sd * -0.35; out.push([f.head, t]);
    }
    const b = new THREE.Mesh(geo('bridge', () => new THREE.BoxGeometry(0.045, 0.011, 0.01)), fm); b.position.set(0, 0.052, 0.222); out.push([f.head, b]);
  }
  if (acc & 2) {
    const gm = M('#E2B13C', { r: 0.25, m: 0.9 });
    const c = new THREE.Mesh(geo('chain', () => new THREE.TorusGeometry(0.118, 0.0065, 8, 40)), gm); c.position.set(0, 0.43, 0); c.rotation.x = Math.PI / 2 + 0.25; out.push([f.body, c]);
    const p = new THREE.Mesh(geo('pendant', () => new THREE.CylinderGeometry(0.019, 0.019, 0.006, 16)), gm); p.position.set(0, 0.388, 0.12); p.rotation.x = Math.PI / 2 - 0.16; out.push([f.body, p]);
  }
  if (acc & 4) {
    const w = new THREE.Group(); w.position.set(0, 0.045, -0.02); w.rotation.x = -2.0;
    w.add(new THREE.Mesh(geo('wband', () => new THREE.TorusGeometry(0.058, 0.013, 8, 22)), M('#2a2a2e', { r: 0.6 })));
    const face = new THREE.Mesh(geo('wface', () => new THREE.CylinderGeometry(0.03, 0.03, 0.016, 18)), M('#b8bcc4', { r: 0.25, m: 0.85 }));
    face.position.set(-0.066, 0, 0); face.rotation.z = Math.PI / 2; w.add(face);
    const dial = new THREE.Mesh(geo('dial', () => new THREE.CircleGeometry(0.023, 18)), M('#f8f8f8', { r: 0.3 }));
    dial.position.set(-0.0745, 0, 0); dial.rotation.y = -Math.PI / 2; w.add(dial);
    out.push([handL, w]);
  }
  return out;
}

// Folk(f)에 look 을 입힌다. 돌려준 함수로 벗긴다(기하는 공용이라 재질만 지운다)
export function dress(f, look) {
  const L = normLook(look), all = [];
  for (const o of hairMeshes(HAIRS[L.hs].k, HAIR_COLORS[L.hc], L.fr, L.ln)) all.push([f.head, o]);
  for (const o of beardMeshes(L.bd, HAIR_COLORS[L.hc])) all.push([f.head, o]);
  all.push(...topParts(TOPS[L.top].k, CLOTH[L.tc], f), ...bottomParts(BOTTOMS[L.bot].k, CLOTH[L.bc], f, TOPS[L.top].k === 'hoodie' || L.ow > 0), ...outerParts(OUTERS[L.ow].k, OUTER_COLORS[L.oc], f), ...accParts(L.acc, f, f.armL.children[0]));
  for (const [p, o] of all) { o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; q.userData.outfit = true; } }); p.add(o); }
  return () => {
    for (const [p, o] of all) {
      p.remove(o);
      o.traverse((q) => { if (!q.isMesh) return; q.material.dispose(); if (!q.geometry.userData.shared) q.geometry.dispose(); });
    }
  };
}
