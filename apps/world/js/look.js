// 캐릭터 꾸미기: 머리 모양·머리 색·상의·하의·장신구를 진짜 3D 메시로 Folk(js/v/folk.js) 위에 입힌다.
// look = {hs 머리 모양, hc 머리 색, top 상의, tc 상의 색, bot 하의, bc 하의 색, bd 수염, fr 앞머리·ln 길이(생머리·똥머리·포니테일만), ow 외투·oc 외투 색,
//   ew 안경(acc.js EYEWEAR)·ec 테 색, ch 목걸이(없음·얇은·굵은), wt 시계(없음·디지털·아날로그)·wm 철/금·wb 가죽/금속 줄}
// 문자열로는 숫자 22자리(머리 모양·상의 색·하의 색·외투 색 2자리 + 나머지 한 자리씩 + 끝 = 판 6). 색 셋은 같은 목록 COLORS 번호.
// 판 5(20자리)는 바지 길이 pl 을 버리고 외투 색을 옛 OUTER_COLORS 번호 → COLORS 번호(OC_OLD)로 읽는다. 옛 판의 장신구 비트 acc(1 선글라스·2 금목걸이·4 시계)는 ew 2·ch 1·wt 2 로 읽는다.
// 옛 판: 14자리 끝 4·12자리 끝 3(외투 없음), 10자리 끝 2 → V2, 끝 1(Long Buzz Cut 이 있던 목록) → V1 → V2, 옛 7·9자리는 OLD_HS → V1 → V2. presence 행 `look`·P2P `lk` 로 남에게 보낸다.
// 상의·외투 몸통과 소매는 js/clothes.js(거리 함수로 만든 매끈한 메시, 어깨 공과 소매가 같은 회전축이라 이음새가 없다).
// 좌표는 Folk 기준(키 0.9, avatar.js 가 2배): 몸통 원기둥 y 0.06~0.44(반지름 0.16→0.1), 머리 중심 y 0.62·두개골 r 0.21, 팔 회전축 (±0.11, 0.4).
import * as THREE from 'three';
import { hairMeshes, beardMeshes, BEARDS } from './hair.js';
import { topMeshes, outerMeshes, pantsMeshes, pantsWaist, OUTER_DEF, rAt, LONG_TOPS, COVER_HEM } from './clothes.js';
export { LONG_TOPS };
import { EYEWEAR, PICK_EYEWEAR, EYE_COLORS, EYE_DEF, CHAINS, WATCHES, WMETALS, WBANDS, eyewearMeshes, chainMeshes, watchGroup } from './acc.js';
export { BEARDS, EYEWEAR, PICK_EYEWEAR, EYE_COLORS, EYE_DEF, CHAINS, WATCHES, WMETALS, WBANDS };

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
export const TOPS = [{ k: 'tee', n: '티셔츠' }, { k: 'tank', n: '난닝' }, { k: 'hoodie', n: '후드티' }, { k: 'shirt', n: '셔츠' }, { k: 'none', n: '없음' }, { k: 'sweat', n: '맨투맨' }, { k: 'turtle', n: '터틀넥' }, { k: 'polo', n: '폴로' }];
export const BOTTOMS = [{ k: 'pants', n: '청바지' }, { k: 'skirt', n: '치마' }, { k: 'none', n: '없음' }, { k: 'slacks', n: '와이드 슬랙스' }, { k: 'jogger', n: '조거' }, { k: 'shorts', n: '반바지' }];
export const OUTERS = [{ k: 'none', n: '없음' }, { k: 'trench', n: '트렌치코트' }, { k: 'puffer', n: '패딩' }, { k: 'cardigan', n: '가디건' }, { k: 'jumper', n: '점퍼' }, { k: 'blazer', n: '블레이저' }, { k: 'denim', n: '데님 재킷' }, { k: 'varsity', n: '야구점퍼' }];
export const ORDER = { top: [4, 0, 1, 7, 3, 5, 2, 6], bot: [2, 0, 3, 4, 5, 1], ow: [0, 5, 1, 2, 3, 4, 6, 7] };
// 상의·외투·하의가 같이 쓰는 색 13개: 옛 옷 색 8 + 옛 외투 색 중 겹치지 않는 5(커피·카멜·네이비·올리브·크림). 번호는 저장된 look 과 맞아야 해서 뒤에만 붙인다
export const COLORS = ['#CC0000', '#0B5394', '#674EA7', '#F1C232', '#6AA84F', '#FFFFFF', '#999999', '#000000', '#6F4E37', '#C8A97E', '#1F2A44', '#4B5320', '#EFE9DC', '#E69138', '#F4A6C8']; // 끝 둘(13 주황·14 분홍)은 사우나복(spa.js) 전용: 꾸미기에는 안 보임
export const PICK_COLORS = 13;
export const CLOTH = COLORS;
// 판 5 이전 외투 색(커피·베이지·빨강·네이비·카키·회색·검정·크림) → COLORS 번호
const OC_OLD = [8, 9, 0, 10, 11, 6, 7, 12];
export const outerDefColor = (ow) => OUTER_DEF[OUTERS[ow]?.k] ?? 8;

const clampI = (v, n) => { v = Math.floor(+v || 0); return v >= 0 && v < n ? v : 0; };
export function normLook(o) {
  o = o || {};
  if (o.acc != null && o.ew == null) o = { ...o, ew: o.acc & 1 ? 2 : 0, ch: o.acc & 2 ? 1 : 0, wt: o.acc & 4 ? 2 : 0 }; // 옛 장신구 비트
  if (o.ocOld != null) o = { ...o, oc: OC_OLD[o.ocOld] ?? 8 }; // 옛 외투 색 번호
  return { hs: clampI(o.hs, HAIRS.length), hc: clampI(o.hc, HAIR_COLORS.length), top: clampI(o.top, TOPS.length), tc: clampI(o.tc, COLORS.length), bot: clampI(o.bot, BOTTOMS.length), bc: clampI(o.bc, COLORS.length), bd: clampI(o.bd, BEARDS.length), fr: clampI(o.fr, FRINGES.length), ln: clampI(o.ln, LENGTHS.length), ow: clampI(o.ow, OUTERS.length), oc: clampI(o.oc, COLORS.length), ew: clampI(o.ew, EYEWEAR.length), ec: clampI(o.ec, EYE_COLORS.length), ch: clampI(o.ch, CHAINS.length), wt: clampI(o.wt, WATCHES.length), wm: clampI(o.wm, WMETALS.length), wb: clampI(o.wb, WBANDS.length) };
}
const p2 = (v) => String(v).padStart(2, '0');
export const encode = (l) => { l = normLook(l); return `${p2(l.hs)}${l.hc}${l.top}${p2(l.tc)}${l.bot}${p2(l.bc)}${l.bd}${l.fr}${l.ln}${l.ow}${p2(l.oc)}${l.ew}${l.ec}${l.ch}${l.wt}${l.wm}${l.wb}6`; }; // 끝 6 = 지금 판
export function decode(s) {
  if (typeof s !== 'string' || !/^([0-9]{7}|[0-9]{9}|[0-9]{10}|[0-9]{12}|[0-9]{14}|[0-9]{20}|[0-9]{22})$/.test(s)) return null;
  const d = [...s].map(Number);
  if (s.length === 22) return d[21] === 6 ? normLook({ hs: d[0] * 10 + d[1], hc: d[2], top: d[3], tc: d[4] * 10 + d[5], bot: d[6], bc: d[7] * 10 + d[8], bd: d[9], fr: d[10], ln: d[11], ow: d[12], oc: d[13] * 10 + d[14], ew: d[15], ec: d[16], ch: d[17], wt: d[18], wm: d[19], wb: d[20] }) : null;
  if (s.length === 20) return d[19] === 5 ? normLook({ hs: d[0] * 10 + d[1], hc: d[2], top: d[3], tc: d[4], bot: d[5], bc: d[6], bd: d[7], fr: d[8], ln: d[9], ow: d[10], ocOld: d[11], ew: d[13], ec: d[14], ch: d[15], wt: d[16], wm: d[17], wb: d[18] }) : null;
  if (s.length === 14) return d[13] === 4 ? normLook({ hs: d[0] * 10 + d[1], hc: d[2], top: d[3], tc: d[4], bot: d[5], bc: d[6], acc: d[7], bd: d[8], fr: d[9], ln: d[10], ow: d[11], ocOld: d[12] }) : null;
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
  return normLook({ hs: (h % HAIRS.length), hc: (h >> 4) % HAIR_COLORS.length, top: (h >> 8) % 4, tc: (h >> 11) % PICK_COLORS, bot: (h >> 14) % 4 === 0 ? 1 : 0, bc: [1, 7, 6, 1, 7][(h >> 17) % 5], acc: (h >> 20) % 9 === 0 ? 1 : 0, bd: (h >> 23) % 5 === 0 ? 1 + ((h >> 26) % 3) : 0, fr: (h >>> 28) % 3, ln: (h >>> 30) % 2, ow: (h >>> 5) % 6 === 0 ? 1 + ((h >>> 9) % 4) : 0, ocOld: (h >>> 13) % 8 });
}
// 겉에 보이는 윗옷 색(외투 > 상의 > 맨몸 흰색): 사람 목록·미니맵 얼굴 테두리
export const topColor = (l) => { l = normLook(l); return l.ow ? COLORS[l.oc] : TOPS[l.top].k === 'none' ? '#FFFFFF' : COLORS[l.tc]; };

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
  if (k === 'polo') { // 깃 + 단추 둘 단
    const col = M(shade(color, 0.95), { r: 0.75 });
    for (const sd of [-1, 1]) add(geo('pflap', () => new THREE.BoxGeometry(0.068, 0.036, 0.01)), col, [sd * 0.036, 0.432, 0.09], [-0.65, 0, sd * 0.5]);
    add(geo('pplacket', () => new THREE.BoxGeometry(0.018, 0.075, 0.005)), M(shade(color, 0.88), { r: 0.75 }), [0, 0.39, rAt(0.39) + 0.009], [-0.157, 0, 0]);
    const bt = M(color === '#FFFFFF' ? '#9a9a9a' : '#f6f6f6', { r: 0.4 });
    for (const y of [0.405, 0.37]) add(geo('button', () => sph(0.0075, 8, 6)), bt, [0, y, rAt(y) + 0.013]);
  }
  return out;
}
const outerParts = (k, color, f) => { const P = { body: f.body, armL: f.armL, armR: f.armR }; return outerMeshes(k, color).map(([p, o]) => [P[p], o]); };

// covered: 상의(후드티)·외투가 허리를 덮으면 벨트·치마 허리띠는 숨긴다
function bottomParts(k, color, f, coverHem) {
  const covered = coverHem != null;
  const out = [], m = M(color, { r: 0.8 });
  if (k === 'none') return out;
  const add = (g, mm = m, p, r) => { const o = new THREE.Mesh(g, mm); if (p) o.position.set(...p); if (r) o.rotation.set(...r); out.push([f.body, o]); return o; };
  if (k === 'skirt') {
    // 덮는 옷이 있으면 그 밑단 바로 위에서 잘라 옷 안에서 치마가 뚫고 나오지 않게
    const top = covered ? Math.min(YW, coverHem + 0.006) : YW, rTop = rAt(YW) + 0.006 + (0.205 - rAt(YW) - 0.006) * (YW - top) / 0.155, hgt = top - 0.045;
    if (hgt > 0.01) add(geo('skirt' + top, () => new THREE.CylinderGeometry(rTop, 0.205, hgt, 30, 1, true)), M(color, { r: 0.8, side: THREE.DoubleSide }), [0, top - hgt / 2, 0]);
    if (!covered) add(geo('band', () => new THREE.TorusGeometry(rAt(YW) + 0.006, 0.01, 8, 28)), M(shade(color, 0.8), { r: 0.7 }), [0, YW, 0], [Math.PI / 2, 0, 0]);
    return out;
  }
  for (const [p, o] of pantsMeshes(color, k, coverHem)) out.push([f[p], o]);
  if (k === 'jogger') { // 벨트 대신 허리 끈
    const cm = M('#f4f4f4', { r: 0.6 });
    if (!covered) for (const x of [-0.018, 0.018]) add(geo('jcord', () => new THREE.CylinderGeometry(0.0035, 0.0035, 0.06, 6)), cm, [x, YW - 0.035, pantsWaist(YW - 0.035) + 0.006], [-0.15, 0, x * 4]);
    return out;
  }
  if (covered) return out;
  add(geo('belt', () => new THREE.TorusGeometry(pantsWaist(YW) + 0.006, 0.0105, 8, 36)), M(color === '#000000' ? '#6b4423' : '#262626', { r: 0.5 }), [0, YW, 0], [Math.PI / 2, 0, 0]);
  add(geo('buckle', () => new THREE.BoxGeometry(0.03, 0.022, 0.01)), M('#cfc7b0', { r: 0.3, m: 0.8 }), [0, YW, pantsWaist(YW) + 0.016]);
  return out;
}

// 장신구: 안경(머리), 목걸이(몸통, 입은 옷 두께만큼 바깥), 시계(왼손 손목). 모양은 acc.js
const CHAIN_OFF = { none: 0.003, tank: 0.008, tee: 0.009, hoodie: 0.014, shirt: 0.02, sweat: 0.013, turtle: 0.034, polo: 0.018 }, OUTER_OFF = { trench: 0.024, puffer: 0.04, cardigan: 0.016, jumper: 0.022, blazer: 0.022, denim: 0.022, varsity: 0.024 };
function accParts(L, f, handL) {
  const out = [];
  for (const o of eyewearMeshes(L.ew, L.ec)) out.push([f.head, o]);
  const off = L.ow ? OUTER_OFF[OUTERS[L.ow].k] : CHAIN_OFF[TOPS[L.top].k] ?? 0.008;
  for (const o of chainMeshes(L.ch, off)) out.push([f.body, o]);
  const w = watchGroup(L.wt, L.wm, L.wb);
  if (w) { w.position.set(0, 0.045, -0.02); w.rotation.x = -2.0; out.push([handL, w]); }
  return out;
}

// Folk(f)에 look 을 입힌다. 돌려준 함수로 벗긴다(기하는 공용이라 재질만 지운다)
export function dress(f, look) {
  const L = normLook(look), all = [];
  if (EYEWEAR[L.ew]?.k !== 'sheep') for (const o of hairMeshes(HAIRS[L.hs].k, HAIR_COLORS[L.hc], L.fr, L.ln)) all.push([f.head, o]); // 양머리 수건이면 머리카락은 수건 속
  for (const o of beardMeshes(L.bd, HAIR_COLORS[L.hc])) all.push([f.head, o]);
  all.push(...topParts(TOPS[L.top].k, COLORS[L.tc], f), ...bottomParts(BOTTOMS[L.bot].k, COLORS[L.bc], f, L.ow > 0 ? COVER_HEM[OUTERS[L.ow].k] : COVER_HEM[TOPS[L.top].k] ?? null), ...outerParts(OUTERS[L.ow].k, COLORS[L.oc], f), ...accParts(L, f, f.armL.children[0]));
  for (const [p, o] of all) { o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; q.userData.outfit = true; } }); p.add(o); }
  return () => {
    for (const [p, o] of all) {
      p.remove(o);
      o.traverse((q) => { if (!q.isMesh) return; q.material.dispose(); if (!q.geometry.userData.shared) q.geometry.dispose(); });
    }
  };
}
