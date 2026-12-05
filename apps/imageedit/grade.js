// Image Edit 현상 엔진. Lightroom 의 Develop 패널을 WebGL 셰이더 하나로 처리한다.
// 미리보기와 내보내기가 같은 render() 를 쓴다. 흐림 텍스처 두 장(작은 반경 = 텍스처·선명도, 큰 반경 = 부분 대비·디헤이즈)을 먼저 만든다.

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
  vig: 0, vigMid: 50, vigRound: 0, vigFeather: 50, vigHi: 0, grain: 0, grainSize: 25, grainRough: 50,
};
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const fresh = () => clone(DEFAULT);
// 저장된 값 + 빠진 키를 기본값으로 채움
export const normalize = (s) => { const o = fresh(); if (s) for (const k of Object.keys(o)) if (s[k] !== undefined) o[k] = clone(s[k]); return o; };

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
  { id: 'effects', label: '효과', keys: ['vig', 'vigMid', 'vigRound', 'vigFeather', 'vigHi', 'grain', 'grainSize', 'grainRough'],
    groups: [
      { label: '자른 후 비네팅', rows: [['vig', '양', -100, 100, 1, 'linear-gradient(90deg,#111,#ddd,#fff)'], ['vigMid', '중간점', 0, 100, 1], ['vigRound', '원형률', -100, 100, 1], ['vigFeather', '페더', 0, 100, 1], ['vigHi', '밝은 영역', 0, 100, 1]] },
      { label: '그레인', rows: [['grain', '양', 0, 100, 1], ['grainSize', '크기', 0, 100, 1], ['grainRough', '거칠기', 0, 100, 1]] },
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

/* ---------------- 프리셋 ---------------- */
// 카테고리별. 값은 기본값과 다른 것만. 양(Amount) 슬라이더로 0~200% 섞는다.
export const PRESET_GROUPS = [
  { id: 'auto', label: '기본', items: [
    { id: 'auto', label: '자동', auto: true },
    { id: 'bw', label: '흑백', s: { profile: 'mono', contrast: 15, blacks: -8 } },
    { id: 'bwhigh', label: '흑백 하이 콘트라스트', s: { profile: 'mono', contrast: 45, whites: 20, blacks: -30, clarity: 20 } },
  ] },
  { id: 'portrait', label: '인물', items: [
    { id: 'softskin', label: '부드러운 피부', s: { texture: -25, clarity: -12, highlights: -10, shadows: 10, mixL: [0, 12, 4, 0, 0, 0, 0, 0], mixS: [0, -8, 0, 0, 0, 0, 0, 0], vibrance: 8 } },
    { id: 'warmport', label: '따뜻한 인물', s: { temp: 14, tint: 4, exposure: 0.1, texture: -10, highlights: -14, shadows: 12, mixL: [0, 10, 0, 0, 0, 0, 0, 0], midH: 35, midS: 10 } },
    { id: 'bright', label: '밝고 화사하게', s: { exposure: 0.35, contrast: -10, highlights: -30, shadows: 30, whites: 10, vibrance: 15, pcD: 8 } },
    { id: 'moody', label: '무디 인물', s: { exposure: -0.2, contrast: 18, highlights: -30, shadows: -6, clarity: 8, saturation: -20, shH: 210, shS: 18, hiH: 40, hiS: 10, vig: -20 } },
  ] },
  { id: 'landscape', label: '풍경', items: [
    { id: 'vivid', label: '선명한 풍경', s: { contrast: 15, highlights: -35, shadows: 25, clarity: 18, dehaze: 12, vibrance: 30, mixS: [0, 0, 0, 10, 10, 15, 0, 0] } },
    { id: 'sky', label: '파란 하늘', s: { highlights: -25, dehaze: 15, mixL: [0, 0, 0, 0, -10, -25, 0, 0], mixS: [0, 0, 0, 0, 10, 22, 0, 0], mixH: [0, 0, 0, 0, 0, -6, 0, 0] } },
    { id: 'autumn', label: '가을', s: { temp: 12, mixH: [0, -8, -18, -30, 0, 0, 0, 0], mixS: [10, 25, 15, -10, 0, 0, 0, 0], contrast: 10, vibrance: 10 } },
    { id: 'golden', label: '골든 아워', s: { temp: 30, tint: 6, highlights: -18, shadows: 10, vibrance: 15, hiH: 38, hiS: 30, shH: 25, shS: 8, vig: -12 } },
    { id: 'misty', label: '안개', s: { dehaze: -25, contrast: -18, highlights: 10, saturation: -15, pcS: 18, glH: 210, glS: 8 } },
  ] },
  { id: 'film', label: '필름', items: [
    { id: 'kodak', label: 'Kodak Portra', s: { temp: 8, contrast: -8, highlights: -20, shadows: 12, saturation: -6, mixH: [4, 6, -6, 18, 0, -8, 0, 0], mixS: [0, -6, -10, -18, 0, -10, 0, 0], pcS: 10, shH: 190, shS: 10, hiH: 40, hiS: 12, grain: 12 } },
    { id: 'fuji', label: 'Fuji 400H', s: { temp: -4, tint: -6, exposure: 0.1, contrast: -12, highlights: -15, pcS: 14, mixH: [0, 0, 8, 22, 0, -5, 0, 0], mixS: [0, -8, -5, -12, 10, 0, 0, 0], shH: 170, shS: 12, grain: 10 } },
    { id: 'gold200', label: 'Gold 200', s: { temp: 18, tint: 4, contrast: 10, highlights: -10, vibrance: 10, mixH: [0, -4, -8, 0, 0, 0, 0, 0], mixS: [6, 12, 15, -8, 0, -6, 0, 0], hiH: 45, hiS: 20, grain: 18 } },
    { id: 'trix', label: 'Tri-X 400', s: { profile: 'mono', contrast: 32, clarity: 12, blacks: -15, whites: 8, pcS: -6, grain: 32, grainSize: 30, bw: [10, 8, 0, -10, -8, -12, 0, 0] } },
    { id: 'cine', label: 'Cinestill 800T', s: { temp: -18, tint: 6, contrast: 12, highlights: -8, shH: 200, shS: 18, hiH: 15, hiS: 14, mixH: [6, 0, 0, 0, 0, -10, 0, 0], grain: 20 } },
  ] },
  { id: 'cinema', label: '시네마틱', items: [
    { id: 'tealorange', label: 'Teal & Orange', s: { contrast: 18, highlights: -15, shH: 190, shS: 35, hiH: 35, hiS: 30, mixH: [0, -6, 0, 30, 0, -12, 0, 0], mixS: [0, 10, 0, -30, 10, 10, 0, 0], vig: -15 } },
    { id: 'bleach', label: 'Bleach Bypass', s: { contrast: 35, saturation: -50, clarity: 25, blacks: -12, highlights: -10 } },
    { id: 'night', label: '야간 블루', s: { exposure: -0.35, temp: -30, contrast: 15, shH: 225, shS: 30, highlights: -20, vig: -25 } },
    { id: 'matte', label: '매트', s: { contrast: -10, pcS: 22, pcH: -8, saturation: -12, glH: 40, glS: 5 } },
  ] },
  { id: 'vintage', label: '빈티지', items: [
    { id: 'faded', label: '바랜 사진', s: { contrast: -18, pcS: 25, saturation: -25, temp: 10, hiH: 50, hiS: 16, shH: 280, shS: 10, grain: 20 } },
    { id: 'sepia', label: '세피아', s: { profile: 'mono', contrast: 10, glH: 35, glS: 30, pcS: 12, grain: 15 } },
    { id: 'retro', label: '70년대', s: { temp: 22, tint: 10, contrast: -6, pcS: 15, saturation: -10, mixH: [0, 0, -10, -25, 0, 15, 0, 0], hiH: 48, hiS: 22, vig: -18, grain: 22 } },
  ] },
  { id: 'creative', label: '크리에이티브', items: [
    { id: 'neon', label: '네온', s: { contrast: 22, vibrance: 35, tint: 18, shH: 260, shS: 35, hiH: 190, hiS: 25, clarity: 10 } },
    { id: 'cross', label: '크로스 프로세스', s: { contrast: 20, saturation: 15, curve: { m: [[0, 0], [1, 1]], r: [[0, 0], [0.25, 0.18], [0.75, 0.85], [1, 1]], g: [[0, 0], [0.25, 0.22], [0.75, 0.8], [1, 1]], b: [[0, 0.12], [1, 0.85]] } } },
    { id: 'pastel', label: '파스텔', s: { exposure: 0.3, contrast: -25, highlights: -20, saturation: -20, pcS: 20, glH: 320, glS: 8 } },
    { id: 'pop', label: '팝', s: { contrast: 25, vibrance: 45, saturation: 15, clarity: 15, mixS: [15, 10, 10, 10, 10, 15, 10, 10] } },
  ] },
];
export const PRESETS = PRESET_GROUPS.flatMap((g) => g.items);
// 기준(base) 위에 프리셋을 amount(0~2) 만큼. 숫자·배열은 보간, 나머지(프로필·곡선)는 50% 넘으면 적용.
export function applyPreset(base, ps, amount = 1) {
  const o = clone(base);
  for (const [k, v] of Object.entries(ps || {})) {
    const d = DEFAULT[k];
    if (typeof d === 'number') o[k] = d + (v - d) * amount;
    else if (Array.isArray(d)) o[k] = d.map((x, i) => x + ((v[i] ?? x) - x) * amount);
    else if (amount >= 0.5) o[k] = clone(v);
  }
  return o;
}

/* ---------------- 셰이더 ---------------- */
const VS = `attribute vec2 a_pos; varying vec2 v_uv;
void main(){ v_uv = a_pos * 0.5 + 0.5; gl_Position = vec4(a_pos, 0.0, 1.0); }`;
const BLUR = `precision highp float; varying vec2 v_uv; uniform sampler2D u_t; uniform vec2 u_dir; uniform float u_r;
void main(){ vec4 s = vec4(0.0); float w = 0.0;
  for (int i = -12; i <= 12; i++) { float x = float(i); float k = exp(-x * x / (2.0 * u_r * u_r / 9.0 + 0.0001)); s += texture2D(u_t, v_uv + u_dir * x * u_r / 12.0) * k; w += k; }
  gl_FragColor = s / w; }`;
const FS = `precision highp float;
varying vec2 v_uv;
uniform sampler2D u_src, u_bh, u_bl, u_lut;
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
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1.0e-10; return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x); }
vec3 hsv2rgb(vec3 c){ vec4 K = vec4(1.0, 2.0/3.0, 1.0/3.0, 3.0); vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www); return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
// 8색 가중치(색상환 거리, 이웃끼리 겹침)
float hueW(float h, float c, float span){ float d = abs(h - c); d = min(d, 360.0 - d); return clamp(1.0 - d / span, 0.0, 1.0); }
vec3 develop(vec2 uv){
  vec3 src = texture2D(u_src, uv).rgb;
  vec3 c = src;
  vec3 bh = texture2D(u_bh, uv).rgb, bl = texture2D(u_bl, uv).rgb;
  // 노이즈 감소: 광도는 작은 흐림 쪽으로(가장자리 보존), 색상은 흐린 색차를 쓴다
  if (u_nrL > 0.0) { float e = abs(luma(c) - luma(bh)); c = mix(c, bh, u_nrL * (1.0 - smoothstep(0.02, 0.12, e))); }
  if (u_nrC > 0.0) { float l = luma(c); vec3 ch = bh - vec3(luma(bh)); c = mix(c, vec3(l) + ch, u_nrC); }
  // 색수차 제거: 보라·초록 가장자리 채도 줄이기
  if (u_dfr > 0.0) { vec3 hv = rgb2hsv(c); float e = abs(luma(c) - luma(bh)) * 8.0; float fr = max(hueW(hv.x * 360.0, 285.0, 45.0), hueW(hv.x * 360.0, 110.0, 40.0)); c = mix(c, vec3(luma(c)), clamp(e * fr * u_dfr, 0.0, 1.0)); }
  // 렌즈 비네팅 보정
  if (u_lv != 0.0) { vec2 d = (uv - 0.5) * vec2(u_size.x / max(u_size.x, u_size.y), u_size.y / max(u_size.x, u_size.y)) * 1.414; c *= 1.0 + u_lv * dot(d, d) * 0.9; }
  // 화이트 밸런스, 노출
  c *= u_wb; c *= exp2(u_exp);
  float lb = luma(bl * u_wb * exp2(u_exp)), lh = luma(bh * u_wb * exp2(u_exp));
  // 디헤이즈: 넓은 영역의 밝은 바닥(안개)을 빼고 대비를 늘림
  if (u_dhz != 0.0) { float haze = clamp(lb, 0.0, 1.0) * 0.5 * u_dhz; c = (c - haze) / max(0.2, 1.0 - haze); if (u_dhz > 0.0) c = mix(vec3(luma(c)), c, 1.0 + u_dhz * 0.25); }
  // 부분 대비(큰 반경), 텍스처(작은 반경). 중간톤에 더 강하게
  float L = luma(c);
  float mid = 1.0 - abs(L - 0.5) * 1.6;
  if (u_cla != 0.0) { float dl = L - lb; c += dl * u_cla * 0.8 * clamp(mid, 0.15, 1.0) / (1.0 + abs(dl) * 4.0); }
  if (u_tex != 0.0) c += (L - lh) * u_tex * 2.0;
  // 톤: 밝은/어두운 영역, 흰색/검정 계열, 대비
  L = clamp(luma(c), 0.0, 1.0);
  float hm = smoothstep(0.35, 1.0, L), sm = 1.0 - smoothstep(0.0, 0.6, L);
  c += c * (u_hi * 0.6 * hm) * (u_hi < 0.0 ? 1.0 : 0.6);
  c += (u_sh * 0.45 * sm) * (u_sh > 0.0 ? (1.0 - L) : max(L, 0.1));
  float wp = 1.0 - u_wh * 0.25, bp = -u_bk * 0.12;
  c = (c - bp) / max(0.05, wp - bp);
  if (u_con != 0.0) { vec3 x = clamp(c, 0.0, 1.0); vec3 sc = x * x * (3.0 - 2.0 * x); c = u_con > 0.0 ? mix(c, sc + (c - x), u_con * 0.9) : mix(c, vec3(0.5) + (c - 0.5) * 0.6, -u_con * 0.8); }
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
    hv.x = fract(hv.x + dh * 30.0 / 360.0);
    hv.y = clamp(hv.y * (1.0 + ds), 0.0, 1.0);
    hv.z = clamp(hv.z * (1.0 + dl * 0.5 * hv.y), 0.0, 1.0);
    c = hsv2rgb(hv);
    // 생동감(채도 낮은 색·피부색 보호), 채도
    float l = luma(c), s = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    float skin = hueW(hdeg, 25.0, 30.0);
    float vk = u_vib > 0.0 ? u_vib * (1.0 - s) * (1.0 - skin * 0.6) : u_vib;
    c = vec3(l) + (c - vec3(l)) * (1.0 + vk) * (1.0 + u_sat);
  }
  // 색 보정 휠 (섀도·미드톤·하이라이트·전체)
  float l2 = clamp(luma(c), 0.0, 1.0);
  float b = u_bal * 0.25; float bw = 0.25 + u_blend * 0.35;
  float ws = 1.0 - smoothstep(0.0, 0.5 + b + bw * 0.3, l2);
  float wh = smoothstep(0.5 + b - bw * 0.3, 1.0, l2);
  float wm = clamp(1.0 - ws - wh, 0.0, 1.0);
  c += u_gsh * ws + u_gmid * wm + u_ghi * wh + u_ggl;
  c += vec3(u_gl.x * ws + u_gl.y * wm + u_gl.z * wh + u_gl.w) * 0.25;
  if (u_mono > 0.5 && length(u_gsh + u_gmid + u_ghi + u_ggl) == 0.0) c = vec3(luma(c));
  // 선명하게 하기: 작은 반경 언샤프 마스크, 마스킹은 평탄한 곳을 제외
  if (u_shp > 0.0) { vec3 d = (texture2D(u_src, uv).rgb - bh) * u_wb * exp2(u_exp); float e = length(d); float m = smoothstep(u_shpM * 0.08, u_shpM * 0.08 + 0.02, e); c += d * u_shp * (0.5 + u_shpD) * m; }
  // 자른 후 비네팅
  if (u_vig != 0.0) {
    vec2 q = (uv - 0.5) * 2.0; float asp = u_size.x / u_size.y;
    vec2 qc = q * (asp > 1.0 ? vec2(1.0, 1.0 / asp) : vec2(asp, 1.0));
    float r = length(mix(q, qc, u_vround * 0.5 + 0.5));
    float st = mix(1.4, 0.3, u_vmid); float v = smoothstep(st, st + 0.05 + u_vfe * 1.2, r);
    if (u_vig < 0.0) { float keep = 1.0 - u_vhi * smoothstep(0.7, 1.0, luma(c)); c *= 1.0 + u_vig * v * keep; }
    else c = mix(c, vec3(1.0), u_vig * v);
  }
  // 그레인
  if (u_gr > 0.0) {
    vec2 p = uv * u_size / (0.8 + u_grs * 3.0);
    float n = mix(vnoise(p), hash(floor(p)), u_grr * 0.6) - 0.5;
    n += (vnoise(p * 2.13 + 17.0) - 0.5) * u_grr * 0.5;
    float l3 = luma(c); c += n * u_gr * 0.22 * (1.0 - abs(l3 - 0.5));
  }
  return clamp(c, 0.0, 1.0);
}
void main(){
  vec2 uv = v_uv;
  vec3 c = (u_split >= 0.0 && uv.x < u_split) ? texture2D(u_src, uv).rgb : develop(uv);
  if (u_split >= 0.0 && abs(uv.x - u_split) < u_px.x * 1.5) c = vec3(1.0);
  if (u_clip > 0.5) { if (max(c.r, max(c.g, c.b)) >= 0.999) c = vec3(1.0, 0.0, 0.0); else if (min(c.r, min(c.g, c.b)) <= 0.001) c = vec3(0.0, 0.3, 1.0); }
  gl_FragColor = vec4(c, 1.0);
}`;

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
  const prog = (fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'a_pos'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const pMain = prog(FS), pBlur = prog(BLUR);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = (w, h, data, src) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (src) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null);
    return t;
  };
  const fbo = (w, h) => { const t = tex(w, h); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return { t, f, w, h }; };
  const U = {}; const loc = (n) => U[n] || (U[n] = gl.getUniformLocation(pMain, n));
  let W = 0, H = 0, src = null, bh = null, bl = null, tmpH = null, tmpL = null, lut = tex(256, 1);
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
    blur(src, tmpH, bh, r); // 작은 반경(1~3 px)
    blur(src, tmpL, bl, 10); // 큰 반경: 1/8 크기에서 10px ≈ 원본 80px
  }
  return {
    gl, maxTex,
    get width() { return W; }, get height() { return H; },
    setImage(img, w, h) {
      [src, bh, bl, tmpH, tmpL].forEach((x) => { if (x) { if (x.t) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } else gl.deleteTexture(x); } });
      W = w; H = h; canvas.width = w; canvas.height = h;
      src = tex(w, h, null, img);
      bh = fbo(w, h); tmpH = fbo(w, h);
      const lw = Math.max(8, Math.round(w / 8)), lh = Math.max(8, Math.round(h / 8));
      bl = fbo(lw, lh); tmpL = fbo(lw, lh); lastR = -1;
    },
    render(s, opt = {}) {
      if (!src) return;
      prepBlur(Math.max(1, s.sharpR / 10 * Math.max(1, W / 1600)));
      gl.bindTexture(gl.TEXTURE_2D, lut); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildLut(s));
      gl.useProgram(pMain); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      [[src, 'u_src'], [bh.t, 'u_bh'], [bl.t, 'u_bl'], [lut, 'u_lut']].forEach(([t, n], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc(n), i); });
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
