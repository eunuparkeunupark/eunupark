// 캐릭터 꾸미기 번호표: 저장·전송하는 숫자 ↔ 모양. 그리는 것은 js/low/(로우폴리 얼굴·머리·옷, EP Village 와 같이 씀), 번호를 모양으로 바꾸는 것은 맨 아래 wearOf.
// look = {hs 머리 모양, hc 머리 색, sk 피부색, ey 눈동자 색, top 상의, tc 상의 색, bot 하의, bc 하의 색, bd 수염, fr 앞머리·ln 길이(생머리·똥머리·포니테일만), ow 외투·oc 외투 색,
//   ew 안경·ec 테 색, ch 목걸이, wt 시계·wm 철/금·wb 가죽/금속 줄}
// 문자열로는 숫자 24자리(머리 모양·상의 색·하의 색·외투 색 2자리 + 나머지 한 자리씩 + 피부·눈 + 끝 = 판 7). 색 셋은 같은 목록 COLORS 번호.
// 옛 판: 22자리 끝 6(피부·눈 없음 → 0), 20자리 끝 5(외투 색 OC_OLD), 14자리 끝 4·12자리 끝 3(장신구 비트 acc), 10자리 끝 2 → V2, 끝 1 → V1 → V2, 옛 7·9자리 → OLD_HS. presence 행 `look`·P2P `lk` 로 남에게 보낸다.
import { BEARDS } from './low/hair.js';
import { IRISES, SKINS } from './low/face.js';
export { BEARDS, IRISES, SKINS };
export const EYEWEAR = [{ k: 'none', n: '없음' }, { k: 'aviator', n: '보잉 선글라스' }, { k: 'wayfarer', n: '뿔테 선글라스' }, { k: 'round', n: '동그란 안경' }, { k: 'square', n: '네모 안경' }, { k: 'sheep', n: '양머리 수건' }]; // 마지막(양머리)은 사우나(spa.js) 전용, 꾸미기에는 PICK_EYEWEAR 개만
export const PICK_EYEWEAR = 5;
// 테 색: 검정·호피(대모)·금·은·빨강·남색·흰색·분홍
export const EYE_COLORS = ['#151515', '#6B3E1E', '#C9A646', '#B9BEC6', '#A3262A', '#1F3A68', '#EDEDED', '#D98CA8'];
export const EYE_DEF = [0, 2, 0, 1, 0, 0]; // 고를 때 처음 테 색
export const CHAINS = [{ k: 'none', n: '없음' }, { k: 'thin', n: '얇은 체인' }, { k: 'thick', n: '굵은 체인' }];
export const WATCHES = [{ k: 'none', n: '없음' }, { k: 'digital', n: '디지털' }, { k: 'analog', n: '아날로그' }];
export const WMETALS = [{ k: 'steel', n: '철' }, { k: 'gold', n: '금' }];
export const WBANDS = [{ k: 'leather', n: '가죽' }, { k: 'metal', n: '금속' }];

export const HAIRS = [
  { k: 'bald', n: '빡빡이' }, { k: 'buzz', n: '버즈컷' }, { k: 'curly', n: '뽀글머리' }, { k: 'slick', n: '올빽' },
  { k: 'part', n: '가르마' }, { k: 'spiky', n: '뾰족머리' }, { k: 'straight', n: '생머리', opt: true }, { k: 'bun', n: '똥머리', opt: true }, { k: 'pony', n: '포니테일', opt: true },
  ...[['dandy', '댄디컷'], ['mush', '버섯머리'], ['wolf', '울프컷'], ['shag', '샤기컷'], ['bob', '보브컷'], ['midbang', '중단발'], ['longside', '긴 옆가르마'], ['hime', '히메컷'],
    ['fullbang', '일자 앞머리'], ['wave', '긴 웨이브'], ['curllong', '긴 곱슬'], ['curlmid', '중간 곱슬'], ['hipony', '하이 포니테일'], ['bangpony', '앞머리 포니테일'],
    ['twinwave', '양갈래 웨이브'], ['twinbun', '양쪽 똥머리'], ['topbun', '올림 똥머리'], ['braids', '양갈래 땋은머리'], ['sidebraid', '옆 땋은머리'], ['undercut', '투블럭'], ['hightop', '하이탑 페이드'], ['dread', '드레드'], ['corn', '콘로우']].map(([k, n]) => ({ k, n })),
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
/** 고르는 화면에서 보이는 머리 차례(번호는 저장된 look 과 맞아야 해서 뒤에만 붙인다) */
export const HAIR_ORDER = [1, 28, 9, 4, 3, 29, 5, 2, 11, 12, 10, 30, 31, 0, 6, 13, 14, 17, 16, 15, 18, 20, 19, 8, 21, 22, 7, 25, 24, 23, 26, 27];
// 상의·외투·하의가 같이 쓰는 색 13개: 옛 옷 색 8 + 옛 외투 색 중 겹치지 않는 5(커피·카멜·네이비·올리브·크림). 번호는 저장된 look 과 맞아야 해서 뒤에만 붙인다
export const COLORS = ['#CC0000', '#0B5394', '#674EA7', '#F1C232', '#6AA84F', '#FFFFFF', '#999999', '#000000', '#6F4E37', '#C8A97E', '#1F2A44', '#4B5320', '#EFE9DC', '#E69138', '#F4A6C8']; // 끝 둘(13 주황·14 분홍)은 사우나복(spa.js) 전용: 꾸미기에는 안 보임
export const PICK_COLORS = 13;
export const CLOTH = COLORS;
// 판 5 이전 외투 색(커피·베이지·빨강·네이비·카키·회색·검정·크림) → COLORS 번호
const OC_OLD = [8, 9, 0, 10, 11, 6, 7, 12];
/** 외투를 고를 때 처음 색 */
const OUTER_DEF = { trench: 8, puffer: 0, cardigan: 6, jumper: 11, blazer: 10, denim: 1, varsity: 0 };
/** 손목까지 오는 상의(1인칭 소매) */
export const LONG_TOPS = ['hoodie', 'shirt', 'sweat', 'turtle'];
export const outerDefColor = (ow) => OUTER_DEF[OUTERS[ow]?.k] ?? 8;

const clampI = (v, n) => { v = Math.floor(+v || 0); return v >= 0 && v < n ? v : 0; };
export function normLook(o) {
  o = o || {};
  if (o.acc != null && o.ew == null) o = { ...o, ew: o.acc & 1 ? 2 : 0, ch: o.acc & 2 ? 1 : 0, wt: o.acc & 4 ? 2 : 0 }; // 옛 장신구 비트
  if (o.ocOld != null) o = { ...o, oc: OC_OLD[o.ocOld] ?? 8 }; // 옛 외투 색 번호
  return { sk: clampI(o.sk, SKINS.length), ey: clampI(o.ey, IRISES.length), hs: clampI(o.hs, HAIRS.length), hc: clampI(o.hc, HAIR_COLORS.length), top: clampI(o.top, TOPS.length), tc: clampI(o.tc, COLORS.length), bot: clampI(o.bot, BOTTOMS.length), bc: clampI(o.bc, COLORS.length), bd: clampI(o.bd, BEARDS.length), fr: clampI(o.fr, FRINGES.length), ln: clampI(o.ln, LENGTHS.length), ow: clampI(o.ow, OUTERS.length), oc: clampI(o.oc, COLORS.length), ew: clampI(o.ew, EYEWEAR.length), ec: clampI(o.ec, EYE_COLORS.length), ch: clampI(o.ch, CHAINS.length), wt: clampI(o.wt, WATCHES.length), wm: clampI(o.wm, WMETALS.length), wb: clampI(o.wb, WBANDS.length) };
}
const p2 = (v) => String(v).padStart(2, '0');
export const encode = (l) => { l = normLook(l); return `${p2(l.hs)}${l.hc}${l.top}${p2(l.tc)}${l.bot}${p2(l.bc)}${l.bd}${l.fr}${l.ln}${l.ow}${p2(l.oc)}${l.ew}${l.ec}${l.ch}${l.wt}${l.wm}${l.wb}${l.sk}${l.ey}7`; }; // 끝 7 = 지금 판
export function decode(s) {
  if (typeof s !== 'string' || !/^([0-9]{7}|[0-9]{9}|[0-9]{10}|[0-9]{12}|[0-9]{14}|[0-9]{20}|[0-9]{22}|[0-9]{24})$/.test(s)) return null;
  const d = [...s].map(Number);
  if (s.length === 22 || s.length === 24) return d[s.length - 1] === (s.length === 24 ? 7 : 6) ? normLook({ ...(s.length === 24 ? { sk: d[21], ey: d[22] } : {}), hs: d[0] * 10 + d[1], hc: d[2], top: d[3], tc: d[4] * 10 + d[5], bot: d[6], bc: d[7] * 10 + d[8], bd: d[9], fr: d[10], ln: d[11], ow: d[12], oc: d[13] * 10 + d[14], ew: d[15], ec: d[16], ch: d[17], wt: d[18], wm: d[19], wb: d[20] }) : null;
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
  const g = hash(seed + '~'); // 피부·눈은 다른 자리에서
  return normLook({ sk: g % SKINS.length, ey: (g >> 6) % 4, hs: (h % HAIRS.length) || 1, hc: g % SKINS.length > 3 ? [2, 4, 4][(h >>> 4) % 3] : (h >>> 4) % HAIR_COLORS.length, top: (h >> 8) % 4, tc: (h >> 11) % PICK_COLORS, bot: (h >> 14) % 4 === 0 ? 1 : 0, bc: [1, 7, 6, 1, 7][(h >> 17) % 5], acc: (h >> 20) % 9 === 0 ? 1 : 0, bd: (h >> 23) % 5 === 0 ? 1 + ((h >> 26) % 3) : 0, fr: (h >>> 28) % 3, ln: (h >>> 30) % 2, ow: (h >>> 5) % 6 === 0 ? 1 + ((h >>> 9) % 4) : 0, ocOld: (h >>> 13) % 8 });
}
/** 처음 모습: 버즈컷 + 흰 반팔 티 + 검정 바지(로비 초기화·로딩 화면) */
export const BASE_LOOK = normLook({ hs: 1, hc: 4, top: 0, tc: 5, bot: 0, bc: 7 });
// 겉에 보이는 윗옷 색(외투 > 상의 > 맨몸 흰색): 사람 목록·미니맵 얼굴 테두리
export const topColor = (l) => { l = normLook(l); return l.ow ? COLORS[l.oc] : TOPS[l.top].k === 'none' ? '#FFFFFF' : COLORS[l.tc]; };

const named = (list, i) => { const k = list[i].k; return k === 'none' ? null : k; }, HAIR_KEY = { bun: 'bunopt', pony: 'ponyopt' };
/** 번호 look → js/low/folk.js 가 그리는 모양 */
export function wearOf(look) {
  const L = normLook(look), h = HAIRS[L.hs];
  return { hair: HAIR_KEY[h.k] ?? h.k, hc: HAIR_COLORS[L.hc], fr: h.opt ? L.fr : 0, ln: h.opt ? L.ln : 0, bd: L.bd, skin: SKINS[L.sk], iris: IRISES[L.ey], top: TOPS[L.top].k, tc: COLORS[L.tc], bot: BOTTOMS[L.bot].k, bc: COLORS[L.bc], ow: named(OUTERS, L.ow), oc: COLORS[L.oc], ew: named(EYEWEAR, L.ew), ec: EYE_COLORS[L.ec], ch: named(CHAINS, L.ch), wt: named(WATCHES, L.wt), wm: L.wm, wb: L.wb };
}
