// Image Edit 현상 엔진. Lightroom 의 Develop 패널을 WebGL 셰이더 하나로 처리한다.
// 미리보기와 내보내기가 같은 render() 를 쓴다. 흐림 텍스처 두 장(작은 반경 = 텍스처·선명도, 큰 반경 = 부분 대비·디헤이즈)을 먼저 만든다.

import { normalizeMasks, createMaskLayer, LKEYS } from './masks.js';
export * from './masks.js';

/* ---------------- 기본값 ---------------- */
export const HSL_COLORS = [
  ['red', '빨강', '#e5412f', 0], ['orange', '주황', '#f08a24', 30], ['yellow', '노랑', '#e8d02a', 60], ['green', '초록', '#3fb345', 120],
  ['aqua', '아쿠아', '#2cc6c4', 180], ['blue', '파랑', '#2f6fe0', 240], ['purple', '보라', '#8a4fd8', 275], ['magenta', '마젠타', '#d93fb6', 315],
];
const Z8 = () => [0, 0, 0, 0, 0, 0, 0, 0];
export const DEFAULT = {
  profile: 'color',
  wb: 'shot', temp: 0, tint: 0,
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0,
  texture: 0, clarity: 0, dehaze: 0, vibrance: 0, saturation: 0,
  pcH: 0, pcL: 0, pcD: 0, pcS: 0, curve: null,
  mixH: Z8(), mixS: Z8(), mixL: Z8(), bw: Z8(),
  shH: 220, shS: 0, shL: 0, midH: 40, midS: 0, midL: 0, hiH: 40, hiS: 0, hiL: 0, glH: 0, glS: 0, glL: 0, blend: 50, balance: 0,
  sharpen: 0, sharpR: 10, sharpD: 25, sharpM: 0, nrL: 0, nrC: 0,
  lensVig: 0, defringe: 0,
  vig: 0, vigMid: 50, vigRound: 0, vigFeather: 50, vigHi: 0, halation: 0, glow: 0, grainType: 'soft', grain: 0, grainSize: 25, grainRough: 50, dust: 0, scratch: 0, dustSeed: 0,
  film: '', filmAmt: 100, look: null, // film: 필름 색 표(FILMS), look: { id, amt } 마지막으로 고른 프리셋
  masks: [], // 부분 보정 (masks.js)
};
// 그레인 종류: 차례가 셰이더의 u_gk. soft 는 처음부터 있던 것이라 모양을 바꾸지 않는다(저장된 사진·프리셋이 달라진다)
export const GRAINS = [['soft', '고운'], ['film', '필름'], ['rough', '깨진']];
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const fresh = () => clone(DEFAULT);
// 저장된 값 + 빠진 키를 기본값으로 채움
export const normalize = (s) => {
  const o = fresh(); if (s) for (const k of Object.keys(o)) if (s[k] !== undefined) o[k] = clone(s[k]);
  if (o.film && !FILMS[o.film]) o.film = '';
  if (!GRAINS.some(([k]) => k === o.grainType)) o.grainType = 'soft';
  o.masks = normalizeMasks(o.masks);
  o.look = o.look && typeof o.look.id === 'string' ? { id: o.look.id, amt: Number.isFinite(+o.look.amt) ? Math.min(2, Math.max(0, +o.look.amt)) : 1 } : null;
  return o;
};

// 섹션: rows = [키, 이름, 최소, 최대, 단계, 트랙 그라디언트]
const G = {
  temp: 'linear-gradient(90deg,#3a7bd5,#ddd,#f2b13a)', tint: 'linear-gradient(90deg,#3cb043,#ddd,#d23fb6)',
  sat: 'linear-gradient(90deg,#888,#e5412f,#e8d02a,#3fb345,#2f6fe0)', lum: 'linear-gradient(90deg,#111,#fff)',
};
export const SECTIONS = [
  { id: 'basic', label: '기본', keys: ['profile', 'wb', 'temp', 'tint', 'exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'texture', 'clarity', 'dehaze', 'vibrance', 'saturation'],
    groups: [
      { label: '화이트 밸런스', rows: [['temp', '색온도', -100, 100, 1, G.temp], ['tint', '색조', -100, 100, 1, G.tint]] },
      { label: '톤', auto: true, rows: [['exposure', '노출', -5, 5, 0.01, G.lum], ['contrast', '대비', -100, 100, 1], ['highlights', '밝은 영역', -100, 100, 1], ['shadows', '어두운 영역', -100, 100, 1], ['whites', '흰색 계열', -100, 100, 1], ['blacks', '검정 계열', -100, 100, 1]] },
      { label: '외관', rows: [['texture', '텍스처', -100, 100, 1], ['clarity', '부분 대비', -100, 100, 1], ['dehaze', '디헤이즈', -100, 100, 1], ['vibrance', '생동감', -100, 100, 1, G.sat], ['saturation', '채도', -100, 100, 1, G.sat]] },
    ] },
  { id: 'film', label: '필름', keys: ['film', 'filmAmt'], groups: [{ film: true, rows: [['filmAmt', '강도', 0, 200, 1]] }] },
  { id: 'grain', label: '그레인', keys: ['grainType', 'grain', 'grainSize', 'grainRough', 'dust', 'scratch', 'dustSeed'],
    groups: [
      { grain: true, rows: [['grain', '양', 0, 100, 1], ['grainSize', '크기', 0, 100, 1], ['grainRough', '거칠기', 0, 100, 1]] },
      { label: '필름 손상', reseed: true, rows: [['dust', '먼지', 0, 100, 1], ['scratch', '긁힘', 0, 100, 1]] },
    ] },
  { id: 'curve', label: '톤 곡선', keys: ['pcH', 'pcL', 'pcD', 'pcS', 'curve'],
    groups: [{ curve: true }, { label: '영역', rows: [['pcH', '밝은 영역', -100, 100, 1], ['pcL', '밝음', -100, 100, 1], ['pcD', '어두움', -100, 100, 1], ['pcS', '어두운 영역', -100, 100, 1]] }] },
  { id: 'mixer', label: '색상 혼합', keys: ['mixH', 'mixS', 'mixL', 'bw'], groups: [{ mixer: true }] },
  { id: 'grading', label: '색 보정', keys: ['shH', 'shS', 'shL', 'midH', 'midS', 'midL', 'hiH', 'hiS', 'hiL', 'glH', 'glS', 'glL', 'blend', 'balance'],
    groups: [{ wheels: true }, { rows: [['blend', '혼합', 0, 100, 1], ['balance', '균형', -100, 100, 1]] }] },
  { id: 'detail', label: '세부', keys: ['sharpen', 'sharpR', 'sharpD', 'sharpM', 'nrL', 'nrC'],
    groups: [
      { label: '선명하게 하기', rows: [['sharpen', '양', 0, 150, 1], ['sharpR', '반경', 5, 30, 1], ['sharpD', '세부', 0, 100, 1], ['sharpM', '마스킹', 0, 100, 1]] },
      { label: '노이즈 감소', rows: [['nrL', '광도', 0, 100, 1], ['nrC', '색상', 0, 100, 1]] },
    ] },
  { id: 'optics', label: '광학', keys: ['lensVig', 'defringe'],
    groups: [{ rows: [['lensVig', '비네팅 보정', -100, 100, 1], ['defringe', '색수차 제거', 0, 100, 1]] }] },
  { id: 'effects', label: '효과', keys: ['vig', 'vigMid', 'vigRound', 'vigFeather', 'vigHi', 'halation', 'glow'],
    groups: [
      { label: '자른 후 비네팅', rows: [['vig', '양', -100, 100, 1, 'linear-gradient(90deg,#111,#ddd,#fff)'], ['vigMid', '중간점', 0, 100, 1], ['vigRound', '원형률', -100, 100, 1], ['vigFeather', '페더', 0, 100, 1], ['vigHi', '밝은 영역', 0, 100, 1]] },
      { label: '빛 번짐', rows: [['halation', '할레이션', 0, 100, 1, 'linear-gradient(90deg,#ddd,#ff5a2a)'], ['glow', '글로우', 0, 100, 1]] },
    ] },
];
export const WB_PRESETS = [['shot', '촬영 시 설정'], ['auto', '자동'], ['daylight', '일광', 0, 0], ['cloudy', '흐림', 18, 4], ['shade', '그늘', 32, 8], ['tungsten', '텅스텐', -55, 6], ['fluorescent', '형광등', -30, 28], ['custom', '사용자 정의']];
export const IDENTITY_CURVE = [[0, 0], [1, 1]];
const isId = (p) => !p || (p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1);
export const curveIsId = (cv) => !cv || ['m', 'r', 'g', 'b'].every((k) => isId(cv[k]));
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const sectionChanged = (s, id) => SECTIONS.find((x) => x.id === id).keys.some((k) => k === 'curve' ? !curveIsId(s.curve) : (k === 'wb' ? false : !eq(s[k], DEFAULT[k])));
export const isDefault = (s) => SECTIONS.every((x) => !sectionChanged(s, x.id));

// 단조 큐빅(Fritsch–Carlson) 보간 (Video Edit 와 같은 곡선)
export function curveFn(pts) {
  const p = (pts && pts.length >= 2 ? pts : IDENTITY_CURVE).slice().sort((a, b) => a[0] - b[0]);
  const n = p.length, xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    return Math.min(1, Math.max(0, y));
  };
}
// 파라메트릭 곡선(영역 4개, 분할점 25/50/75) + 포인트 곡선 → 256 LUT
export function paramFn(s) {
  const amt = [s.pcS, s.pcD, s.pcL, s.pcH].map((v) => v / 100 * 0.18);
  const ctr = [0.125, 0.375, 0.625, 0.875];
  return (x) => { let y = x; for (let i = 0; i < 4; i++) { const w = Math.max(0, 1 - Math.abs(x - ctr[i]) / 0.25); y += amt[i] * w * w * (3 - 2 * w) * Math.sin(Math.PI * x); } return Math.min(1, Math.max(0, y)); };
}
function buildLut(s) {
  const cv = s.curve || {}; const fp = paramFn(s), fm = curveFn(cv.m), f = [curveFn(cv.r), curveFn(cv.g), curveFn(cv.b)];
  const a = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) { const x = fm(fp(i / 255)); for (let c = 0; c < 3; c++) a[i * 4 + c] = Math.round(f[c](x) * 255); a[i * 4 + 3] = 255; }
  return a;
}

/* ---------------- 필름 ---------------- */
// 색 표는 films/<id>.bin. calc = 실측 표가 없어 데이터시트로 계산한 필름, bw = 흑백
export const FILMS = {
  portra160: { label: 'Kodak Portra 160' }, portra400: { label: 'Kodak Portra 400' }, portra800: { label: 'Kodak Portra 800' },
  gold200: { label: 'Kodak Gold 200', calc: 1 }, ultramax400: { label: 'Kodak UltraMax 400', calc: 1 }, ektar100: { label: 'Kodak Ektar 100' },
  kodachrome64: { label: 'Kodak Kodachrome 64' }, ektachrome: { label: 'Kodak Ektachrome 100' },
  fuji400h: { label: 'Fujifilm Pro 400H' }, fuji160c: { label: 'Fujifilm Pro 160C' }, superia400: { label: 'Fujifilm Superia 400' }, superia1600: { label: 'Fujifilm Superia 1600' },
  c200: { label: 'Fujifilm C200', calc: 1 }, velvia50: { label: 'Fujifilm Velvia 50' }, provia100f: { label: 'Fujifilm Provia 100F' }, astia100f: { label: 'Fujifilm Astia 100F' },
  vista200: { label: 'Agfa Vista 200' }, xpro200: { label: 'Lomography X-Pro 200' },
  '800t': { label: '800T (Vision3 500T)', calc: 1 }, v250d: { label: 'Vision3 250D + 2383', calc: 1 }, v500t: { label: 'Vision3 500T + 2383', calc: 1 },
  tealorange: { label: 'Teal Orange' }, tealbrown: { label: 'Teal Brown' }, bleach: { label: 'Bleach Bypass' }, crispwarm: { label: 'Crisp Warm' }, fall: { label: 'Fall Colors' }, pinkgold: { label: 'Teal Magenta Gold' },
  px70: { label: 'Polaroid SX-70 (PX-70)' }, px680: { label: 'Polaroid 600 (PX-680)' }, pola669: { label: 'Polaroid 669' }, pola690: { label: 'Polaroid 690' }, fp100c: { label: 'Fujifilm FP-100C' },
  trix400: { label: 'Kodak Tri-X 400', bw: 1 }, trix1600: { label: 'Kodak Tri-X 400 (+)', bw: 1 }, hp5: { label: 'Ilford HP5', bw: 1 }, delta3200: { label: 'Ilford Delta 3200', bw: 1 },
  acros100: { label: 'Fujifilm Acros 100', bw: 1 }, tmax100: { label: 'Kodak T-Max 100', bw: 1 }, pola665: { label: 'Polaroid 665', bw: 1 },
};

/* ---------------- 프리셋 ---------------- */
// 필름 색 표 + 그 필름의 알갱이(감도 순)·할레이션(뒷면 반사 막이가 약한 필름) + 기본값과 다른 보정값. d = 고르면 보이는 한 줄.
const K = [
  { id: 'portra400', label: 'Portra 400', d: '부드럽고 따뜻한 피부, 인물의 기본', s: { film: 'portra400', grain: 12, grainSize: 22, halation: 3 } },
  { id: 'portra400o', label: 'Portra 400 밝게', d: '한 스톱 밝게 찍은 듯 맑고 여린 색', s: { film: 'portra400', exposure: 0.35, contrast: -14, highlights: -30, shadows: 16, grain: 10, grainSize: 22, halation: 3 } },
  { id: 'portra160', label: 'Portra 160', d: '차분하고 고운 피부색', s: { film: 'portra160', grain: 7, grainSize: 18, halation: 2 } },
  { id: 'portra800', label: 'Portra 800', d: '실내·저녁에 어울리는 진한 색', s: { film: 'portra800', grain: 20, grainSize: 28, halation: 5 } },
  { id: 'gold200', label: 'Gold 200', d: '노랗게 물든 여름 햇빛', s: { film: 'gold200', temp: 5, grain: 15, grainSize: 26, halation: 12 } },
  { id: 'ultramax400', label: 'UltraMax 400', d: '일상을 또렷하게, 살짝 따뜻하게', s: { film: 'ultramax400', contrast: 5, grain: 20, grainSize: 28, halation: 12 } },
  { id: 'ektar100', label: 'Ektar 100', d: '고운 입자, 진한 빨강과 파랑', s: { film: 'ektar100', vibrance: 10, grain: 5, grainSize: 15 } },
  { id: 'kodachrome64', label: 'Kodachrome 64', d: '옛 잡지 사진 같은 깊은 색', s: { film: 'kodachrome64', grain: 6, grainSize: 18, halation: 6 } },
  { id: 'ektachrome', label: 'Ektachrome 100', d: '맑고 차가운 슬라이드', s: { film: 'ektachrome', grain: 6, grainSize: 18 } },
];
const F = [
  { id: 'fuji400h', label: 'Pro 400H', d: '밝고 깨끗한 웨딩·인물', s: { film: 'fuji400h', exposure: 0.15, highlights: -12, grain: 12, grainSize: 22, halation: 2 } },
  { id: 'fuji160c', label: 'Pro 160C', d: '또렷하지만 자연스러운 색', s: { film: 'fuji160c', grain: 7, grainSize: 18 } },
  { id: 'superia400', label: 'Superia 400', d: '초록이 살아나는 동네 사진관 필름', s: { film: 'superia400', grain: 20, grainSize: 28, halation: 10 } },
  { id: 'superia1600', label: 'Superia 1600', d: '밤거리, 굵은 입자', s: { film: 'superia1600', grain: 34, grainSize: 38, halation: 12 } },
  { id: 'c200', label: 'C200', d: '진한 초록과 주황', s: { film: 'c200', filmAmt: 85, grain: 16, grainSize: 26, halation: 12 } },
  { id: 'velvia50', label: 'Velvia 50', d: '풍경을 위한 가장 진한 색', s: { film: 'velvia50', exposure: 0.12, vibrance: 8, grain: 4, grainSize: 14 } },
  { id: 'provia100f', label: 'Provia 100F', d: '있는 그대로의 슬라이드', s: { film: 'provia100f', grain: 5, grainSize: 15 } },
  { id: 'astia100f', label: 'Astia 100F', d: '부드러운 슬라이드, 분홍빛 피부', s: { film: 'astia100f', exposure: 0.1, grain: 5, grainSize: 15 } },
];
const E = [
  { id: 'vista200', label: 'Agfa Vista 200', d: '선명한 빨강, 진한 그림자', s: { film: 'vista200', exposure: 0.12, grain: 16, grainSize: 26, halation: 10 } },
  { id: 'xpro200', label: 'X-Pro 200', d: '교차 현상한 슬라이드', s: { film: 'xpro200', contrast: 10, saturation: 8, vig: -18, grain: 16, grainSize: 26 } },
  { id: 'px70', label: 'Polaroid SX-70', d: '노란 하이라이트, 청록 그림자', s: { film: 'px70', filmAmt: 80, exposure: 0.15, shadows: 12, vig: -12, glow: 10, grain: 8, grainSize: 30 } },
  { id: 'px680', label: 'Polaroid 600', d: '바랜 듯 따뜻한 즉석 사진', s: { film: 'px680', exposure: 0.12, vig: -10, glow: 10, grain: 8, grainSize: 30 } },
  { id: 'pola669', label: 'Polaroid 669', d: '서늘하고 빛바랜 색', s: { film: 'pola669', exposure: 0.15, glow: 8, grain: 8, grainSize: 28 } },
  { id: 'pola690', label: 'Polaroid 690', d: '강한 빨강의 즉석 필름', s: { film: 'pola690', filmAmt: 80, grain: 8, grainSize: 28 } },
  { id: 'fp100c', label: 'FP-100C', d: '맑은 즉석 필름', s: { film: 'fp100c', grain: 6, grainSize: 22 } },
];
const CI = [
  { id: '800t', label: 'CineStill 800T', d: '네온과 가로등 둘레의 붉은 빛, 밤에 가장 좋아요', s: { film: '800t', grain: 22, grainSize: 30, halation: 62 } },
  { id: 'v250d', label: '영화 필름 · 낮', d: 'Vision3 250D 를 2383 상영 필름에', s: { film: 'v250d', grain: 10, grainSize: 24, halation: 4 } },
  { id: 'v500t', label: '영화 필름 · 밤', d: 'Vision3 500T 를 2383 상영 필름에', s: { film: 'v500t', contrast: 6, grain: 16, grainSize: 26, halation: 8 } },
  { id: 'tealorange', label: 'Teal & Orange', d: '청록 그림자, 주황 피부', s: { film: 'tealorange', filmAmt: 75, shadows: 14, grain: 6 } },
  { id: 'tealbrown', label: 'Teal & Brown', d: '빨강까지 갈색으로 눌러 차분하게', s: { film: 'tealbrown', filmAmt: 85, grain: 8 } },
  { id: 'bleach', label: 'Bleach Bypass', d: '은을 남긴 현상, 거친 무채색', s: { film: 'bleach', contrast: 32, clarity: 18, grain: 14 } },
  { id: 'mist', label: 'Black Mist', d: '불빛이 부드럽게 번지는 렌즈 필터', s: { film: 'v250d', filmAmt: 60, glow: 55, halation: 8, contrast: -6, grain: 6 } },
];
const M = [
  { id: 'digicam', label: '디카', d: '2000년대 CCD 디지털카메라', s: { exposure: 0.18, contrast: 22, highlights: 14, whites: 12, blacks: -6, temp: -7, tint: 5, saturation: 10, mixH: [-6, 0, 0, 8, 0, -8, 0, 0], mixS: [6, 4, 0, 0, 10, 14, 0, 6], clarity: 8, sharpen: 45, glow: 8, grain: 7, grainSize: 4, grainRough: 80 } },
  { id: 'disposable', label: '일회용 카메라', d: '플래시 터진 여행 사진', s: { film: 'superia400', exposure: 0.2, contrast: 14, temp: 6, vig: -34, vigMid: 42, vigFeather: 70, shL: 8, halation: 16, glow: 8, grain: 30, grainSize: 36 } },
  { id: 'cream', label: '크림', d: '노란기 도는 카페 색감', s: { film: 'gold200', filmAmt: 70, exposure: 0.22, contrast: -16, highlights: -22, shadows: 16, saturation: -12, temp: 6, shL: 8, grain: 8 } },
  { id: 'airy', label: '맑게', d: '밝고 투명하게', s: { film: 'fuji400h', filmAmt: 70, exposure: 0.4, contrast: -14, highlights: -35, shadows: 28, saturation: -6, temp: -3 } },
  { id: 'moody', label: '무디', d: '어둡고 차분한 갈색', s: { film: 'tealbrown', filmAmt: 45, exposure: -0.12, contrast: 8, highlights: -28, saturation: -10, temp: 9, tint: 7, mixS: [0, 0, -14, -40, 0, -10, 0, 0], shL: 7, vig: -14, grain: 10 } },
  { id: 'faded', label: '빛바랜', d: '오래 걸어 둔 사진', s: { film: 'px680', filmAmt: 55, contrast: -18, saturation: -20, temp: 8, shL: 18, hiH: 45, hiS: 10, grain: 16 } },
  { id: 'pinkgold', label: '핑크 골드', d: '분홍 노을빛', s: { film: 'pinkgold', filmAmt: 75, contrast: -6, grain: 6 } },
  { id: 'fall', label: '가을', d: '초록을 단풍 쪽으로', s: { film: 'fall', temp: 5, mixH: [0, -4, -12, -26, 0, 0, 0, 0], grain: 6 } },
  { id: 'golden', label: '골든 아워', d: '해 지기 직전의 빛', s: { film: 'crispwarm', filmAmt: 70, temp: 16, tint: 4, highlights: -22, shadows: 14, hiH: 38, hiS: 12, glow: 14 } },
  { id: 'soft', label: '뽀얀 피부', d: '피부 결을 부드럽게', s: { film: 'astia100f', filmAmt: 60, exposure: 0.22, texture: -28, clarity: -10, highlights: -14, shadows: 14, mixS: [0, -8, 0, 0, 0, 0, 0, 0], mixL: [0, 10, 4, 0, 0, 0, 0, 0], glow: 12 } },
  { id: 'neon', label: '네온', d: '보라와 청록의 밤', s: { film: 'v500t', filmAmt: 60, contrast: 14, tint: 14, vibrance: 28, shH: 258, shS: 26, hiH: 190, hiS: 16, halation: 20, glow: 14 } },
  { id: 'gritty', label: '거친 필름', d: '입자가 굵게 깨지는 고감도 필름', s: { film: 'superia1600', contrast: 10, vig: -12, grainType: 'rough', grain: 46, grainSize: 34, halation: 10 } },
  { id: 'wornfilm', label: '낡은 필름', d: '먼지와 긁힌 자국이 남은 옛날 필름', s: { film: 'gold200', filmAmt: 90, contrast: -8, shL: 8, vig: -16, grainType: 'film', grain: 42, grainSize: 34, dust: 45, scratch: 40, halation: 10 } },
  { id: 'vivid', label: '선명한 풍경', d: '하늘과 숲을 또렷하게', s: { film: 'velvia50', filmAmt: 55, highlights: -30, shadows: 24, clarity: 14, dehaze: 10, vibrance: 14 } },
];
const W = [
  { id: 'trix400', label: 'Tri-X 400', d: '다큐멘터리의 표준', s: { film: 'trix400', contrast: 8, grain: 26, grainSize: 30 } },
  { id: 'trix1600', label: 'Tri-X 푸시', d: '검정이 깊고 거친 거리 사진', s: { film: 'trix1600', contrast: 14, grain: 38, grainSize: 36 } },
  { id: 'hp5', label: 'HP5 Plus', d: '회색이 풍부한 흑백', s: { film: 'hp5', grain: 24, grainSize: 30 } },
  { id: 'delta3200', label: 'Delta 3200', d: '굵은 입자의 밤', s: { film: 'delta3200', contrast: 6, grain: 48, grainSize: 46 } },
  { id: 'acros100', label: 'Acros 100', d: '매끈하고 고운 흑백', s: { film: 'acros100', exposure: 0.1, grain: 7, grainSize: 18 } },
  { id: 'tmax100', label: 'T-Max 100', d: '또렷하고 깨끗한 흑백', s: { film: 'tmax100', exposure: 0.1, clarity: 8, grain: 6, grainSize: 16 } },
  { id: 'pola665', label: 'Polaroid 665', d: '부드러운 즉석 흑백', s: { film: 'pola665', glow: 14, grain: 8, grainSize: 26 } },
  { id: 'sepia', label: '세피아', d: '갈색 톤 인화', s: { film: 'hp5', midH: 32, midS: 44, shH: 26, shS: 36, hiH: 42, hiS: 26, grain: 16 } },
];
const pick = (...ids) => ids.map((id) => [...K, ...F, ...CI, ...M, ...W, ...E].find((p) => p.id === id));
export const PRESET_GROUPS = [
  { id: 'best', label: '추천', items: pick('portra400', 'gold200', 'fuji400h', '800t', 'digicam', 'disposable', 'kodachrome64', 'airy', 'cream', 'moody', 'v250d', 'trix400') },
  { id: 'kodak', label: 'Kodak', items: K }, { id: 'fuji', label: 'Fujifilm', items: F }, { id: 'cinema', label: '영화', items: CI },
  { id: 'mood', label: '감성', items: M }, { id: 'mono', label: '흑백', items: W }, { id: 'etc', label: '폴라로이드 · 기타', items: E },
];
export const PRESETS = PRESET_GROUPS.slice(1).flatMap((g) => g.items);
const LIM = Object.fromEntries(SECTIONS.flatMap((x) => x.groups.flatMap((g) => (g.rows || []).map((r) => [r[0], [r[2], r[3]]]))));
const lim = (k, v) => { const [a, b] = LIM[k] || [/^(sh|mid|hi|gl)S$/.test(k) ? 0 : -100, 100]; return Math.min(b, Math.max(a, v)); };
const ABS = /^(gl|sh|mid|hi)H$|^(blend|balance|grainSize|grainRough|sharpR|sharpD|vigMid|vigFeather)$/; // 더할 수 없는 값(색 각도·모양)은 프리셋 값으로
// 기준(base = 직접 만진 보정) 위에 프리셋을 amount(0~2) 만큼 더한다. 그래서 프리셋을 바꿔도 내가 맞춘 밝기·색온도는 남는다.
export function applyPreset(base, ps, amount = 1) {
  const o = clone(base);
  for (const [k, v] of Object.entries(ps || {})) {
    const d = DEFAULT[k];
    if (d === undefined || k === 'look') continue;
    if (k === 'film') { if (FILMS[v]) { o.film = v; o.filmAmt = Math.round((ps.filmAmt ?? 100) * amount); } }
    else if (k === 'filmAmt') continue;
    else if (typeof d === 'number') o[k] = ABS.test(k) ? v : lim(k, o[k] + (v - d) * amount);
    else if (Array.isArray(d)) o[k] = d.map((x, i) => lim(k, o[k][i] + ((v[i] ?? x) - x) * amount));
    else if (amount >= 0.5) o[k] = clone(v);
  }
  return o;
}
// 거꾸로: 프리셋이 더한 만큼 빼서 직접 만진 보정만 남긴다(다시 열었거나 되돌린 뒤 다른 프리셋을 고를 때)
export function removePreset(s, ps, amount = 1) {
  const o = clone(s);
  for (const [k, v] of Object.entries(ps || {})) {
    const d = DEFAULT[k];
    if (d === undefined || k === 'look') continue;
    if (k === 'film' || k === 'filmAmt') { o.film = ''; o.filmAmt = 100; }
    else if (typeof d === 'number') o[k] = ABS.test(k) || o[k] === d ? d : lim(k, o[k] - (v - d) * amount); // 기본값으로 되돌려 둔 것은 그대로
    else if (Array.isArray(d)) o[k] = d.map((x, i) => o[k][i] === x ? x : lim(k, o[k][i] - ((v[i] ?? x) - x) * amount));
    else if (JSON.stringify(o[k]) === JSON.stringify(v)) o[k] = clone(d);
  }
  return o;
}

/* ---------------- 필름 색 표 ---------------- */
// films/<id>.bin (tools/make-films.py): 33³ 표. 실측 LUT 가 있는 필름은 그것을, 없는 필름(calc)은 데이터시트의 분광 곡선으로 계산한 것.
const FN = 33, filmData = {}, filmWait = {};
export const filmReady = (id) => !id || !FILMS[id] || !!filmData[id];
export function loadFilm(id) {
  if (filmReady(id)) return Promise.resolve();
  return filmWait[id] || (filmWait[id] = (async () => {
    const r = await fetch(new URL(`films/${id}.bin`, import.meta.url)); if (!r.ok) throw new Error('film ' + r.status);
    let d = new Uint8Array(await r.arrayBuffer());
    if (d[0] === 0x1f && d[1] === 0x8b) d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    if (d.length !== FN * FN * FN * 3) throw new Error('film size');
    for (let i = 3; i < d.length; i++) d[i] += d[i - 3];
    // 파랑 단계 33장을 옆으로 늘어놓은 그림(1089×33)
    const t = new Uint8Array(FN * FN * FN * 4);
    for (let b = 0, i = 0; b < FN; b++) for (let g = 0; g < FN; g++) for (let x = 0; x < FN; x++, i += 3) { const o = ((g * FN * FN) + b * FN + x) * 4; t[o] = d[i]; t[o + 1] = d[i + 1]; t[o + 2] = d[i + 2]; t[o + 3] = 255; }
    filmData[id] = t;
  })().catch((e) => { delete filmWait[id]; throw e; }));
}

/* ---------------- 셰이더 ---------------- */
const VS = `attribute vec2 a_pos; varying vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;
// 가우시안: u_r = 시그마의 3배(px)
const BLUR = `precision highp float; varying vec2 v_uv; uniform sampler2D u_t; uniform vec2 u_dir; uniform float u_r;
void main(){ vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -12; i <= 12; i++) { float x = float(i); float k = exp(-x * x / 32.0); s += texture2D(u_t, v_uv + u_dir * x * u_r / 12.0) * k; w += k; }
  gl_FragColor = s / w; }`;
const FS = `precision highp float;
varying vec2 v_uv;
uniform sampler2D u_src, u_bh, u_bl, u_lut, u_film, u_h1, u_h2;
uniform float u_famt, u_hal, u_glow, u_gcol, u_long;
uniform vec2 u_px; uniform vec2 u_size;
uniform vec3 u_wb; uniform float u_exp, u_con, u_hi, u_sh, u_wh, u_bk, u_tex, u_cla, u_dhz, u_vib, u_sat;
uniform float u_mixH[8], u_mixS[8], u_mixL[8], u_bw[8];
uniform float u_mono;
uniform vec3 u_gsh, u_gmid, u_ghi, u_ggl; uniform vec4 u_gl; // 휠 색(이미 채도 반영), 광도(sh,mid,hi,gl)
uniform float u_blend, u_bal;
uniform float u_shp, u_shpD, u_shpM, u_nrL, u_nrC;
uniform float u_lv, u_dfr;
uniform float u_vig, u_vmid, u_vround, u_vfe, u_vhi; uniform float u_gr, u_grs, u_grr;
uniform float u_split; uniform float u_clip;
uniform float u_gk, u_dust, u_scr, u_seed; // 그레인 종류, 먼지, 긁힘
uniform float u_lon; uniform sampler2D u_m1; uniform vec4 u_la[16], u_ov1; // 마스크: 세기 그림(채널마다 한 장)과 보정값(LKEYS 차례)
#ifdef TWO
uniform sampler2D u_m2; uniform vec4 u_lb[16], u_ov2;
#endif
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x); }
vec3 hsv2rgb(vec3 c){ vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0); vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www); return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
// 8색 가중치(색상환 거리, 이웃끼리 겹침)
float hueW(float h, float c, float span){ float d = abs(h - c); d = min(d, 360.0 - d); return clamp(1.0 - d / span, 0.0, 1.0); }
// 필름 색 표: 사면체 보간(회색 축이 어긋나지 않는다)
vec3 fAt(vec3 i){ return texture2D(u_film, vec2((i.b * 33.0 + i.r + 0.5) / 1089.0, (i.g + 0.5) / 33.0)).rgb; }
vec3 filmMap(vec3 c){
  vec3 p = clamp(c, 0.0, 1.0) * 32.0, i = min(floor(p), 31.0), f = p - i;
  vec3 g = step(f.yzx, f.xyz), l = 1.0 - g, a = min(g.xyz, l.zxy), b = max(g.xyz, l.zxy);
  float hi = max(f.x, max(f.y, f.z)), lo = min(f.x, min(f.y, f.z)), md = f.x + f.y + f.z - hi - lo;
  return fAt(i) * (1.0 - hi) + fAt(i + a) * (hi - md) + fAt(i + b) * (md - lo) + fAt(i + 1.0) * lo;
}
float nz(vec2 p, float a){ float s = sin(a), k = cos(a); return vnoise(mat2(k, s, -s, k) * p + a * 17.0); }
// 먼지(점·실오라기)와 긁힘. x = 흰 자국, y = 검은 자국. 긴 변 = 1 이라 저장한 사진에서도 같은 자리
vec2 damage(vec2 uv){
  vec2 g = uv * u_size / u_long, o = vec2(0.0); float px = 1.0 / u_long;
  if (u_dust > 0.0) {
    for (int i = 0; i < 3; i++) { // 점: 큰 칸부터 작은 칸까지
      float N = i == 0 ? 9.0 : i == 1 ? 21.0 : 43.0; vec2 q = g * N + u_seed * 7.3 + float(i) * 31.0, ic = floor(q), f = fract(q) - 0.5; float h = hash(ic + 0.7);
      if (h > u_dust * 0.42) continue; float r = 0.022 + 0.055 * pow(hash(ic + 5.1), 3.0); f -= (vec2(hash(ic + 1.3), hash(ic + 2.9)) - 0.5) * 0.7;
      float d = length(f * vec2(1.0, 0.65 + hash(ic + 8.8) * 0.7)) + (vnoise(f * 26.0 / (r * 14.0) + ic * 3.0) - 0.5) * r * 0.75, a = (1.0 - smoothstep(r * 0.6, r * 0.6 + max(r * 0.35, px * N), d)) * (0.55 + 0.45 * hash(ic + 4.4));
      if (hash(ic + 6.6) < 0.86) o.x = max(o.x, a); else o.y = max(o.y, a); }
    vec2 q = g * 5.0 + u_seed * 3.7 + 11.0, ic = floor(q), f = fract(q) - 0.5; // 실오라기
    if (hash(ic + 0.3) < u_dust * 0.5) { float an = hash(ic + 1.1) * 6.283; f = mat2(cos(an), sin(an), -sin(an), cos(an)) * f; float len = 0.1 + 0.22 * hash(ic + 2.2), y = sin(f.x * (7.0 + 9.0 * hash(ic + 3.3)) + an) * 0.07;
      o.x = max(o.x, (1.0 - smoothstep(0.004, 0.004 + max(0.004, px * 6.0), abs(f.y - y) * 0.8)) * (1.0 - smoothstep(len * 0.8, len, abs(f.x))) * 0.8); }
  }
  if (u_scr > 0.0) { // 긁힘: 필름이 지나가는 긴 쪽으로 가늘게, 군데군데 끊긴다
    vec2 q = u_size.x >= u_size.y ? g : g.yx;
    for (int i = 0; i < 2; i++) { float N = i == 0 ? 13.0 : 47.0, v = q.y * N + u_seed * 5.1 + float(i) * 9.0, id = floor(v), h = hash(vec2(id, 3.3 + float(i)));
      if (h > u_scr * 0.6) continue; float x = 0.5 + (hash(vec2(id, 7.7)) - 0.5) * 0.6 + (vnoise(vec2(q.x * 2.5, id * 3.1)) - 0.5) * 0.10 * (N / 13.0) + (vnoise(vec2(q.x * 60.0, id)) - 0.5) * 0.02, wd = (0.00035 + 0.0007 * hash(vec2(id, 1.9))) * N;
      float on = smoothstep(0.42, 0.62, vnoise(vec2(q.x * (i == 0 ? 3.0 : 7.0) + id * 13.0, id))) * (0.55 + 0.45 * vnoise(vec2(q.x * 220.0, id * 5.0)));
      float a = (1.0 - smoothstep(wd * 0.5, wd * 0.5 + max(wd * 0.5, px * N * 0.9), abs(fract(v) - x))) * on * (0.45 + 0.5 * hash(vec2(id, 4.2)));
      if (hash(vec2(id, 9.4)) < 0.8) o.x = max(o.x, a); else o.y = max(o.y, a); }
  }
  return o;
}
vec4 M1, M2;
#ifdef TWO
#define lv(i) (dot(M1, u_la[i]) + dot(M2, u_lb[i]))
#else
#define lv(i) dot(M1, u_la[i])
#endif
#define add1(g, i) clamp(g + lv(i), -1.0, 1.0)
vec3 develop(vec2 uv){
  // 전체 보정값 + 이 자리의 마스크 보정값
  float EX = u_exp, CO = u_con, HL = u_hi, SD = u_sh, WH = u_wh, BK = u_bk, TX = u_tex, CL = u_cla, DH = u_dhz, SA = u_sat, SP2 = u_shp, NR = u_nrL, GR = u_gr, HU = 0.0, SF = 0.0; vec3 WB = u_wb;
  if (u_lon > 0.5) {
    M1 = texture2D(u_m1, uv); M2 = vec4(0.0);
#ifdef TWO
    M2 = texture2D(u_m2, uv);
#endif
    EX += lv(0); CO = add1(CO, 1); HL = add1(HL, 2); SD = add1(SD, 3); WH = add1(WH, 4); BK = add1(BK, 5);
    float t = clamp(lv(6), -1.0, 1.0), n = clamp(lv(7), -1.0, 1.0); WB *= vec3(1.0 + t * 0.32 + n * 0.08, 1.0 - n * 0.22, 1.0 - t * 0.32 + n * 0.08);
    SA = add1(SA, 8); HU = lv(9); TX = add1(TX, 10); CL = add1(CL, 11); DH = add1(DH, 12);
    float sp = lv(13); SP2 = max(0.0, SP2 + max(sp, 0.0)); SF = clamp(-sp, 0.0, 1.0); NR = clamp(NR + lv(14), 0.0, 1.0); GR = clamp(GR + lv(15), 0.0, 1.0);
  }
  float cell = (0.8 + u_grs * 3.0) * u_long / 2048.0; vec2 suv = uv;
  if (u_gk > 1.5 && GR > 0.0) { cell *= 1.35; vec2 ic = floor(uv * u_size / cell); suv += (vec2(hash(ic + 3.1), hash(ic + 7.7)) - 0.5) * cell * 1.5 * GR * (0.4 + u_grr) / u_size; } // 깨진 입자: 사진이 알갱이 단위로 부서진다
  vec3 src = texture2D(u_src, suv).rgb;
  vec3 c = src;
  vec3 bh = texture2D(u_bh, suv).rgb, bl = texture2D(u_bl, uv).rgb;
  // 노이즈 감소: 광도는 작은 흐림 쪽으로(가장자리 보존), 색상은 흐린 색차를 쓴다
  if (SF > 0.0) c = mix(c, bh, SF);
  if (NR > 0.0) { float e = abs(luma(c) - luma(bh)); c = mix(c, bh, NR * (1.0 - smoothstep(0.02, 0.12, e))); }
  if (u_nrC > 0.0) { float l = luma(c); vec3 ch = bh - vec3(luma(bh)); c = mix(c, vec3(l) + ch, u_nrC); }
  // 색수차 제거: 보라·초록 가장자리 채도 줄이기
  if (u_dfr > 0.0) { vec3 hv = rgb2hsv(c); float e = abs(luma(c) - luma(bh)) * 8.0; float fr = max(hueW(hv.x * 360.0, 285.0, 45.0), hueW(hv.x * 360.0, 110.0, 40.0)); c = mix(c, vec3(luma(c)), clamp(e * fr * u_dfr, 0.0, 1.0)); }
  // 렌즈 비네팅 보정
  if (u_lv != 0.0) { vec2 d = (uv - 0.5) * vec2(u_size.x / max(u_size.x, u_size.y), u_size.y / max(u_size.x, u_size.y)) * 1.414; c *= 1.0 + u_lv * dot(d, d) * 0.9; }
  // 화이트 밸런스, 노출
  c *= WB; c *= exp2(EX);
  float lb = luma(bl * WB * exp2(EX)), lh = luma(bh * WB * exp2(EX));
  // 디헤이즈: 넓은 영역의 밝은 바닥(안개)을 빼고 대비를 늘림
  if (DH != 0.0) { float haze = clamp(lb, 0.0, 1.0) * 0.5 * DH; c = (c - haze) / max(0.2, 1.0 - haze); if (DH > 0.0) c = mix(vec3(luma(c)), c, 1.0 + DH * 0.25); }
  // 부분 대비(큰 반경), 텍스처(작은 반경). 중간톤에 더 강하게
  float L = luma(c);
  float mid = 1.0 - abs(L - 0.5) * 1.6;
  if (CL != 0.0) { float dl = L - lb; c += dl * CL * 0.8 * clamp(mid, 0.15, 1.0) / (1.0 + abs(dl) * 4.0); }
  if (TX != 0.0) c += (L - lh) * TX * 2.0;
  // 톤: 밝은/어두운 영역, 흰색/검정 계열, 대비
  L = clamp(luma(c), 0.0, 1.0);
  float hm = smoothstep(0.35, 1.0, L), sm = 1.0 - smoothstep(0.0, 0.6, L);
  c += c * (HL * 0.6 * hm) * (HL < 0.0 ? 1.0 : 0.6);
  c += (SD * 0.45 * sm) * (SD > 0.0 ? (1.0 - L) : max(L, 0.1));
  float wp = 1.0 - WH * 0.25, bp = -BK * 0.12;
  c = (c - bp) / max(0.05, wp - bp);
  if (CO != 0.0) { vec3 x = clamp(c, 0.0, 1.0); vec3 sc = x * x * (3.0 - 2.0 * x); c = CO > 0.0 ? mix(c, sc + (c - x), CO * 0.9) : mix(c, vec3(0.5) + (c - 0.5) * 0.6, -CO * 0.8); }
  c = clamp(c, 0.0, 1.0);
  // 곡선 LUT
  c = vec3(texture2D(u_lut, vec2(c.r * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).r, texture2D(u_lut, vec2(c.g * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).g, texture2D(u_lut, vec2(c.b * 255.0 / 256.0 + 0.5 / 256.0, 0.5)).b);
  // 색상 혼합 / 흑백 혼합
  vec3 hv = rgb2hsv(c); float hdeg = hv.x * 360.0;
  float C[8]; C[0] = 0.0; C[1] = 30.0; C[2] = 60.0; C[3] = 120.0; C[4] = 180.0; C[5] = 240.0; C[6] = 275.0; C[7] = 315.0;
  float SP[8]; SP[0] = 30.0; SP[1] = 30.0; SP[2] = 45.0; SP[3] = 60.0; SP[4] = 60.0; SP[5] = 50.0; SP[6] = 40.0; SP[7] = 45.0;
  if (u_mono > 0.5) {
    float g = luma(c); float adj = 0.0;
    for (int i = 0; i < 8; i++) adj += hueW(hdeg, C[i], SP[i]) * u_bw[i];
    g = clamp(g * (1.0 + adj * hv.y * 0.9), 0.0, 1.0); c = vec3(g);
  } else {
    float dh = 0.0, ds = 0.0, dl = 0.0;
    for (int i = 0; i < 8; i++) { float w = hueW(hdeg, C[i], SP[i]); dh += w * u_mixH[i]; ds += w * u_mixS[i]; dl += w * u_mixL[i]; }
    hv.x = fract(hv.x + dh * 30.0 / 360.0 + HU + 1.0);
    hv.y = clamp(hv.y * (1.0 + ds), 0.0, 1.0);
    hv.z = clamp(hv.z * (1.0 + dl * 0.5 * hv.y), 0.0, 1.0);
    c = hsv2rgb(hv);
    // 생동감(채도 낮은 색·피부색 보호), 채도
    float l = luma(c), s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    float skin = hueW(hdeg, 25.0, 30.0);
    float vk = u_vib > 0.0 ? u_vib * (1.0 - s) * (1.0 - skin * 0.6) : u_vib;
    c = vec3(l) + (c - vec3(l)) * (1.0 + vk) * (1.0 + SA);
  }
  // 빛 번짐: 필름 뒤에서 되비친 붉은 빛(할레이션)과 렌즈 앞 확산(글로우). 필름에 닿는 빛에 더한다
  if (u_hal + u_glow > 0.0) {
    vec3 lin = pow(max(c, 0.0), vec3(2.2));
    if (u_mono > 0.5) lin += luma(texture2D(u_h1, uv).rgb) * u_hal * 0.5; else lin += luma(texture2D(u_h1, uv).rgb) * u_hal * vec3(1.0, 0.24, 0.05);
    vec3 g2 = texture2D(u_h2, uv).rgb; if (u_mono > 0.5) g2 = vec3(luma(g2));
    lin = lin * (1.0 - u_glow * 0.08) + (g2 * 0.75 + texture2D(u_h1, uv).rgb * 0.15) * u_glow;
    c = pow(max(lin, 0.0), vec3(1.0 / 2.2));
  }
  // 필름
  if (u_famt > 0.0) { vec3 q = clamp(c, 0.0, 1.0); c = clamp(mix(q, filmMap(q), u_famt), 0.0, 1.0); }
  // 색 보정 휠 (섀도·미드톤·하이라이트·전체)
  float l2 = clamp(luma(c), 0.0, 1.0);
  float b = u_bal * 0.25; float bw = 0.25 + u_blend * 0.35;
  float ws = 1.0 - smoothstep(0.0, 0.5 + b + bw * 0.3, l2);
  float wh = smoothstep(0.5 + b - bw * 0.3, 1.0, l2);
  float wm = clamp(1.0 - ws - wh, 0.0, 1.0);
  c += u_gsh * ws + u_gmid * wm + u_ghi * wh + u_ggl;
  c += vec3(u_gl.x * ws + u_gl.y * wm + u_gl.z * wh + u_gl.w) * 0.25;
  if (u_mono > 0.5 && u_famt == 0.0 && length(u_gsh + u_gmid + u_ghi + u_ggl) == 0.0) c = vec3(luma(c));
  // 선명하게 하기: 작은 반경 언샤프 마스크, 마스킹은 평탄한 곳을 제외
  if (SP2 > 0.0) { vec3 d = (texture2D(u_src, uv).rgb - bh) * WB * exp2(EX); float e = length(d); float m = smoothstep(u_shpM * 0.08, u_shpM * 0.08 + 0.02, e); c += d * SP2 * (0.5 + u_shpD) * m; }
  // 자른 후 비네팅
  if (u_vig != 0.0) {
    vec2 q = (uv - 0.5) * 2.0; float asp = u_size.x / u_size.y;
    vec2 qc = q * (asp > 1.0 ? vec2(1.0, 1.0 / asp) : vec2(asp, 1.0));
    float r = length(mix(q, qc, u_vround * 0.5 + 0.5));
    float st = mix(1.4, 0.3, u_vmid); float v = smoothstep(st, st + 0.05 + u_vfe * 1.2, r);
    if (u_vig < 0.0) { float keep = 1.0 - u_vhi * smoothstep(0.7, 1.0, luma(c)); c *= 1.0 + u_vig * v * keep; }
    else c = mix(c, vec3(1.0), u_vig * v);
  }
  if (u_dust + u_scr > 0.0) { vec2 d = damage(uv); c = mix(c, vec3(0.05, 0.045, 0.04), d.y * 0.85); c = mix(c, u_mono > 0.5 ? vec3(0.95) : vec3(0.97, 0.95, 0.89), d.x * 0.92); }
  // 그레인: 크기는 사진 크기에 비례(미리보기와 저장한 사진이 같게), 컬러 필름은 층마다 조금씩 다른 알갱이
  if (GR > 0.0) {
    vec2 p = uv * u_size / cell; float l3 = luma(c);
    if (u_gk < 0.5) { // 고운
      float n = mix(vnoise(p), hash(floor(p)), u_grr * 0.6) - 0.5;
      n += (vnoise(p * 2.13 + 17.0) - 0.5) * u_grr * 0.5;
      vec3 n3 = vec3(n);
      if (u_gcol > 0.0) n3 = mix(n3, vec3(vnoise(p + 31.7), vnoise(p + 71.3), vnoise(p + 113.9)) * 1.3 - 0.65, u_gcol);
      c += n3 * GR * 0.22 * (1.0 - abs(l3 - 0.5)) * min(1.0, cell / 0.8);
    } else if (u_gk < 1.5) { // 필름: 크기가 다른 은 알갱이가 뭉친다. 격자가 안 보이게 돌려 겹치고, 어두운 중간톤에서 가장 잘 보인다
      vec3 n3 = vec3((nz(p, 0.6) - 0.5) + (nz(p * 1.9, 1.9) - 0.5) * (0.5 + u_grr * 0.6) + (nz(p * 0.42, 2.7) - 0.5) * u_grr * 0.8);
      if (u_gcol > 0.0) n3 = mix(n3, (vec3(nz(p + 31.7, 0.9), nz(p + 71.3, 1.4), nz(p + 113.9, 2.3)) - 0.5) * 1.9, u_gcol);
      c += n3 * GR * 0.68 * smoothstep(-0.05, 0.22, l3) * (1.0 - 0.7 * l3) * min(1.0, cell / 0.8);
    } else { // 깨진: 알갱이 하나하나가 빛을 받았거나 안 받았거나. 그 자리 밝기가 확률이라 밝기는 그대로고 결만 부서진다
      float s = 0.34 - u_grr * 0.24; vec3 q = vec3(nz(p, 0.6) * 0.6 + hash(floor(p) + 9.0) * 0.4);
      if (u_gcol > 0.0) q = mix(q, vec3(nz(p + 31.7, 0.9) * 0.6 + hash(floor(p) + 21.0) * 0.4, nz(p + 71.3, 1.4) * 0.6 + hash(floor(p) + 33.0) * 0.4, nz(p + 113.9, 2.3) * 0.6 + hash(floor(p) + 45.0) * 0.4), u_gcol);
      q = smoothstep(0.14, 0.86, q); vec3 lo = clamp(c, 0.0, 1.0);
      float l = luma(lo), g = luma(q); // 색마다 따로 부수면 색 점이 튀니, 대부분은 밝기로 부순다
      c += mix(vec3(smoothstep(g - s, g + s, l) - l), smoothstep(q - s, q + s, lo) - lo, 0.35) * GR * 0.66 * (1.0 - 0.5 * l * l);
    }
  }
  if (u_famt + u_glow + u_hal + u_lon > 0.0) c += (hash(uv * u_size + 0.37) - 0.5) / 255.0; // 하늘 같은 곳의 띠를 막는다
  return clamp(c, 0.0, 1.0);
}
void main(){
  vec2 uv = v_uv;
  vec3 c = (u_split >= 0.0 && uv.x < u_split) ? texture2D(u_src, uv).rgb : develop(uv);
  if (u_split >= 0.0 && abs(uv.x - u_split) < u_px.x * 1.5) c = vec3(1.0);
  if (u_clip > 0.5) { if (max(c.r, max(c.g, c.b)) >= 0.999) c = vec3(1.0, 0.0, 0.0); else if (min(c.r, min(c.g, c.b)) <= 0.001) c = vec3(0.0, 0.3, 1.0); }
  float ov = dot(texture2D(u_m1, uv), u_ov1); // 고른 영역 표시
#ifdef TWO
  ov += dot(texture2D(u_m2, uv), u_ov2);
#endif
  c = mix(c, vec3(0.92, 0.10, 0.12), ov * 0.55);
  gl_FragColor = vec4(c, 1.0);
}`;

// 빛 번짐용: 밝은 곳만 선형 빛으로 (작게 줄이며 16번 읽어 평균)
const HI = `precision highp float; varying vec2 v_uv; uniform sampler2D u_t; uniform vec2 u_st; uniform vec3 u_g;
void main(){ vec3 s = vec3(0.0);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 c = clamp(texture2D(u_t, v_uv + (vec2(float(x), float(y)) - 1.5) / 4.0 * u_st).rgb * u_g, 0.0, 1.0); float m = max(c.r, max(c.g, c.b)); s += pow(c, vec3(2.2)) * smoothstep(0.62, 0.98, m); }
  gl_FragColor = vec4(s / 16.0, 1.0); }`;

const hsvRgb = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
// 휠 색 → 더할 RGB(평균 0)
const wheel = (h, s) => { const [r, g, b] = hsvRgb(((h % 360) + 360) % 360, 1, 1); const m = (r + g + b) / 3; const k = s / 100 * 0.22; return [(r - m) * k, (g - m) * k, (b - m) * k]; };
// 색온도·틴트 → RGB 배율
export function wbGains(temp, tint) {
  const t = temp / 100, g = tint / 100;
  return [1 + t * 0.32 + g * 0.08, 1 - g * 0.22, 1 - t * 0.32 + g * 0.08];
}

export function createEngine(canvas) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false, antialias: false });
  if (!gl) throw new Error('WebGL 을 쓸 수 없어요');
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (fs, vs = VS) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'a_pos'); if (vs !== VS) gl.bindAttribLocation(p, 1, 'a_seg'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const two = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) > 8; // 그림을 8장만 쓸 수 있는 기기는 마스크 4개까지
  const pMain = prog(two ? '#define TWO\n' + FS : FS), pBlur = prog(BLUR), pHi = prog(HI);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const quad = () => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); };
  gl.enableVertexAttribArray(0); quad();
  const tex = (w, h, data, src) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (src) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null);
    return t;
  };
  // 빛 번짐은 아주 어두운 데까지 부드럽게 퍼지므로 16비트로(안 되는 기기는 8비트)
  const hf = gl.getExtension('OES_texture_half_float'), hfOk = hf && gl.getExtension('OES_texture_half_float_linear') && gl.getExtension('EXT_color_buffer_half_float');
  const fbo = (w, h, deep) => { const t = tex(w, h); if (deep && hfOk) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, hf.HALF_FLOAT_OES, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    if (deep && hfOk && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f, w, h }; };
  const U = {}; const loc = (n) => U[n] || (U[n] = gl.getUniformLocation(pMain, n));
  let W = 0, H = 0, src = null, bh = null, bl = null, tmpH = null, tmpL = null, h1 = null, h2 = null, tmpB = null, tmpG = null, hiT = null, lut = tex(256, 1);
  const films = {}; const blank = tex(1, 1, new Uint8Array([0, 0, 0, 255]));
  const filmTex = (id) => films[id] || (films[id] = (() => { const t = tex(FN * FN, FN, filmData[id]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; })());
  const layer = createMaskLayer(gl, { prog, tex, fbo, quad, two });
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  function blur(from, tmp, to, r) {
    gl.useProgram(pBlur); gl.uniform1i(gl.getUniformLocation(pBlur, 'u_t'), 0); gl.uniform1f(gl.getUniformLocation(pBlur, 'u_r'), r);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, tmp.f); gl.viewport(0, 0, tmp.w, tmp.h); gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform2f(gl.getUniformLocation(pBlur, 'u_dir'), 1 / tmp.w, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.bindTexture(gl.TEXTURE_2D, tmp.t); gl.uniform2f(gl.getUniformLocation(pBlur, 'u_dir'), 0, 1 / to.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  let lastR = -1;
  function prepBlur(r) {
    if (r === lastR) return; lastR = r;
    blur(src, tmpH, bh, r * 3); // 작은 반경(시그마 1~3 px, 긴 변 2048 기준)
    blur(src, tmpL, bl, 8.4 * Math.max(bl.w, bl.h) / 256); // 큰 반경: 시그마가 긴 변의 약 1.1%
  }
  function prepBloom(s) {
    const g = wbGains(s.temp, s.tint).map((v) => v * 2 ** s.exposure);
    gl.useProgram(pHi); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(gl.getUniformLocation(pHi, 'u_t'), 0);
    gl.uniform2f(gl.getUniformLocation(pHi, 'u_st'), 1 / hiT.w, 1 / hiT.h); gl.uniform3fv(gl.getUniformLocation(pHi, 'u_g'), g);
    gl.bindFramebuffer(gl.FRAMEBUFFER, hiT.f); gl.viewport(0, 0, hiT.w, hiT.h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const L = Math.max(hiT.w, hiT.h), M = Math.max(h2.w, h2.h); blur(hiT.t, tmpB, h1, L * 0.0135); blur(h1.t, tmpG, h2, M * 0.036); blur(h2.t, tmpG, h2, M * 0.17); // 시그마: 긴 변의 0.45%, 5.7%(먼저 조금 흐려서 작은 불빛에 줄무늬가 안 생기게)
  }
  return {
    gl, maxTex, maskMax: layer.max,
    get width() { return W; }, get height() { return H; },
    setImage(img, w, h) {
      [src, bh, bl, tmpH, tmpL, h1, h2, tmpB, tmpG, hiT].forEach((x) => { if (x) { if (x.t) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } else gl.deleteTexture(x); } });
      layer.reset(); W = w; H = h; canvas.width = w; canvas.height = h;
      src = tex(w, h, null, img);
      bh = fbo(w, h); tmpH = fbo(w, h);
      const at = (n) => { const k = Math.min(1, n / Math.max(w, h)); return [Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))]; }; // 긴 변 n: 저장할 때도 미리보기와 같은 넓이로 흐려진다
      bl = fbo(...at(256)); tmpL = fbo(...at(256)); lastR = -1;
      hiT = fbo(...at(512), true); tmpB = fbo(...at(512), true); h1 = fbo(...at(512), true); h2 = fbo(...at(128), true); tmpG = fbo(...at(128), true);
    },
    render(s, opt = {}) {
      if (!src) return;
      prepBlur(s.sharpR / 10 * Math.max(0.5, Math.max(W, H) / 2048));
      const film = s.film && s.filmAmt > 0 && filmData[s.film] ? s.film : ''; // 아직 못 받은 필름은 loadFilm 뒤에 다시 그린다
      const bloom = s.halation > 0 || s.glow > 0; if (bloom) prepBloom(s);
      const masks = (s.masks || []).slice(0, layer.max), ov = masks.findIndex((m) => m.id === opt.overlay), live = opt.live, lon = masks.some((m) => m.on && LKEYS.some((k) => m.adj[k]));
      const mt = lon || ov >= 0 ? layer.prepare(masks, src, W, H, live) : [];
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lut); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildLut(s));
      gl.useProgram(pMain); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      [[src, 'u_src'], [bh.t, 'u_bh'], [bl.t, 'u_bl'], [lut, 'u_lut'], [film ? filmTex(film) : blank, 'u_film'], [h1.t, 'u_h1'], [h2.t, 'u_h2'], [mt[0] || blank, 'u_m1'], ...(two ? [[mt[1] || blank, 'u_m2']] : [])].forEach(([t, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc(n), i); });
      gl.activeTexture(gl.TEXTURE0);
      const f = (n, v) => gl.uniform1f(loc(n), v);
      gl.uniform2f(loc('u_px'), 1 / W, 1 / H); gl.uniform2f(loc('u_size'), W, H);
      gl.uniform3fv(loc('u_wb'), wbGains(s.temp, s.tint));
      f('u_exp', s.exposure); f('u_con', s.contrast / 100); f('u_hi', s.highlights / 100); f('u_sh', s.shadows / 100); f('u_wh', s.whites / 100); f('u_bk', s.blacks / 100);
      f('u_tex', s.texture / 100); f('u_cla', s.clarity / 100); f('u_dhz', s.dehaze / 100); f('u_vib', s.vibrance / 100); f('u_sat', s.saturation / 100);
      gl.uniform1fv(loc('u_mixH'), s.mixH.map((v) => v / 100)); gl.uniform1fv(loc('u_mixS'), s.mixS.map((v) => v / 100)); gl.uniform1fv(loc('u_mixL'), s.mixL.map((v) => v / 100)); gl.uniform1fv(loc('u_bw'), s.bw.map((v) => v / 100));
      f('u_mono', s.profile === 'mono' ? 1 : 0);
      gl.uniform3fv(loc('u_gsh'), wheel(s.shH, s.shS)); gl.uniform3fv(loc('u_gmid'), wheel(s.midH, s.midS)); gl.uniform3fv(loc('u_ghi'), wheel(s.hiH, s.hiS)); gl.uniform3fv(loc('u_ggl'), wheel(s.glH, s.glS));
      gl.uniform4f(loc('u_gl'), s.shL / 100, s.midL / 100, s.hiL / 100, s.glL / 100);
      f('u_blend', s.blend / 100); f('u_bal', s.balance / 100);
      f('u_shp', s.sharpen / 100); f('u_shpD', s.sharpD / 100); f('u_shpM', s.sharpM / 100); f('u_nrL', s.nrL / 100); f('u_nrC', s.nrC / 100);
      f('u_lv', s.lensVig / 100); f('u_dfr', s.defringe / 100);
      f('u_vig', s.vig / 100); f('u_vmid', s.vigMid / 100); f('u_vround', s.vigRound / 100); f('u_vfe', s.vigFeather / 100); f('u_vhi', s.vigHi / 100);
      f('u_gr', s.grain / 100); f('u_grs', s.grainSize / 100); f('u_grr', s.grainRough / 100);
      f('u_famt', film ? s.filmAmt / 100 : 0); f('u_gcol', film && !FILMS[film].bw && s.profile !== 'mono' ? 0.45 : 0); f('u_long', Math.max(W, H));
      const gk = Math.max(0, GRAINS.findIndex(([k]) => k === s.grainType)); if (gk) f('u_gcol', s.profile === 'mono' || (film && FILMS[film].bw) ? 0 : gk === 2 ? 0.14 : 0.32); // 깨진 입자는 거의 흑백이라야 디지털 노이즈처럼 안 보인다
      f('u_gk', gk); f('u_dust', s.dust / 100); f('u_scr', s.scratch / 100); f('u_seed', s.dustSeed);
      f('u_lon', lon ? 1 : 0);
      for (let n = 0; n < (two ? 2 : 1); n++) {
        const a = new Float32Array(64); masks.slice(n * 4, n * 4 + 4).forEach((m, i) => { if (m.on) LKEYS.forEach((k, j) => { a[j * 4 + i] = (m.adj[k] || 0) / (k === 'exposure' ? 1 : k === 'hue' ? 360 : 100); }); });
        gl.uniform4fv(loc(n ? 'u_lb' : 'u_la'), a); gl.uniform4fv(loc(n ? 'u_ov2' : 'u_ov1'), [0, 1, 2, 3].map((i) => (ov === n * 4 + i ? 1 : 0)));
      }
      f('u_hal', s.halation / 100); f('u_glow', s.glow / 100);
      f('u_split', opt.split == null ? -1 : opt.split); f('u_clip', opt.clip ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // 현재 화면 → 256단계 RGB 히스토그램 (작게 다시 그려 읽는다)
    histogram() {
      const w = Math.min(W, 256), h = Math.max(1, Math.round(H * w / W));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(canvas, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data; const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256);
      for (let i = 0; i < d.length; i += 4) { r[d[i]]++; g[d[i + 1]]++; b[d[i + 2]]++; }
      return { r, g, b };
    },
    dispose() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
  };
}

// 원본 히스토그램으로 자동 톤 (Lightroom 의 자동처럼 노출·대비·밝은/어두운 영역·흰색/검정을 정한다)
export function autoTone(img) {
  const w = 200, h = Math.max(1, Math.round(200 * (img.naturalHeight || img.height) / (img.naturalWidth || img.width)));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data; const hist = new Uint32Array(256); let rs = 0, gs = 0, bs = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { const l = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); hist[l]++; rs += d[i]; gs += d[i + 1]; bs += d[i + 2]; n++; }
  const pct = (p) => { let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= n * p) return i / 255; } return 1; };
  const lo = pct(0.005), hi = pct(0.995), med = pct(0.5);
  const exposure = Math.max(-2, Math.min(2, Math.log2(0.46 / Math.max(0.03, med)) * 0.8));
  const r = (v) => Math.round(Math.max(-100, Math.min(100, v)));
  // 회색 세계 가정으로 색온도·틴트
  const ra = rs / n, ga = gs / n, ba = bs / n;
  return {
    exposure: Math.round(exposure * 100) / 100, contrast: r((0.75 - (hi - lo)) * 60),
    highlights: r(-(hi > 0.9 ? (hi - 0.9) * 400 : 0) - 10), shadows: r(lo < 0.1 ? (0.1 - lo) * 300 + 10 : 5),
    whites: r((0.97 - hi) * 150), blacks: r(-(lo) * 150), vibrance: 10,
    _wb: { temp: r((ba - ra) / 255 * 160), tint: r(((ra + ba) / 2 - ga) / 255 * 160) },
  };
}
