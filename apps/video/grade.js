// EPVIDEO 색보정 + 효과(VST) 엔진. WebGL 우버 셰이더 하나로 클립(또는 조정 레이어 아래 화면 전체)을 처리한다.
// 미리보기와 MP4 내보내기가 같은 render() 를 쓴다. 크기 값은 프로젝트 픽셀 기준(ppu = 출력 픽셀 / 프로젝트 픽셀).

/* ---------------- 기본값 · 항목 ---------------- */
export const DEFAULT_GRADE = {
  exposure: 0, contrast: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, bright: 0,
  temp: 0, tint: 0, hue: 0, sat: 100, vibrance: 0,
  shC: '#2a7a8c', shA: 0, midC: '#c0a080', midA: 0, hiC: '#ffb060', hiA: 0, balance: 0,
  rGain: 100, gGain: 100, bGain: 100, curves: null,
  sharpen: 0, blur: 0, fade: 0, vignette: 0, vigSoft: 50,
  mix: 100,
};
// 기본 탭 섹션. [키, 이름, 최소, 최대] / {color:키, amt:키, label}
export const GRADE_SECTIONS = [
  { id: 'light', label: '라이트', rows: [['exposure', '노출', -100, 100], ['contrast', '대비', -100, 100], ['highlights', '하이라이트', -100, 100], ['shadows', '섀도', -100, 100], ['whites', '화이트', -100, 100], ['blacks', '블랙', -100, 100], ['bright', '밝기', -100, 100]] },
  { id: 'color', label: '색', rows: [['temp', '색온도', -100, 100], ['tint', '틴트', -100, 100], ['hue', '색조', -180, 180], ['sat', '채도', 0, 200], ['vibrance', '바이브런스', -100, 100]] },
  { id: 'wheels', label: '컬러 휠', rows: [{ color: 'shC', amt: 'shA', label: '섀도' }, { color: 'midC', amt: 'midA', label: '미드톤' }, { color: 'hiC', amt: 'hiA', label: '하이라이트' }, ['balance', '밸런스', -100, 100]] },
  { id: 'rgb', label: 'RGB · 커브', rows: [['rGain', 'R', 0, 200], ['gGain', 'G', 0, 200], ['bGain', 'B', 0, 200], 'curves'] },
  { id: 'detail', label: '디테일', rows: [['sharpen', '선명도', 0, 100], ['blur', '흐림', 0, 100], ['fade', '페이드', 0, 100], ['vignette', '비네트', -100, 100], ['vigSoft', '부드러움', 0, 100]] },
];
export const SECTION_KEYS = Object.fromEntries(GRADE_SECTIONS.map((s) => [s.id, s.rows.flatMap((r) => typeof r === 'string' ? [r] : Array.isArray(r) ? [r[0]] : [r.color, r.amt])]));

/* ---------------- 프리셋 (색보정) ---------------- */
export const LOOKS = [
  { id: 'original', label: '원본', g: {} },
  { id: 'bw', label: '흑백', g: { sat: 0, contrast: 15, blacks: -5 } },
  { id: 'cinematic', label: 'Cinematic', g: { contrast: 22, temp: 6, sat: 92, shC: '#008a8a', shA: 40, hiC: '#ff9a3c', hiA: 32, fade: 6, vignette: 25, highlights: -10 } },
  { id: 'streetsun', label: 'Street Sun', g: { exposure: 10, temp: 22, tint: -14, contrast: 6, highlights: 12, shadows: 22, fade: 32, sat: 84, vibrance: -10, hiC: '#e6d46a', hiA: 38, shC: '#2f5b4a', shA: 24, midC: '#d9b97a', midA: 10 } },
  { id: 'kodak', label: 'Kodak 2383', g: { contrast: 26, sat: 108, temp: 6, shC: '#0b6d77', shA: 28, hiC: '#ffbf7a', hiA: 26, fade: 8, blacks: -8 } },
  { id: 'eterna', label: 'Fuji Eterna', g: { contrast: -12, sat: 78, shC: '#1f6b5a', shA: 22, midC: '#7aa29a', midA: 12, fade: 16, highlights: -12 } },
  { id: 'bleach', label: 'Bleach Bypass', g: { sat: 38, contrast: 48, highlights: -12, sharpen: 25, blacks: -10 } },
  { id: 'drill', label: 'Drill Moody', g: { temp: -28, sat: 58, contrast: 32, exposure: -22, shC: '#1a2a55', shA: 45, hiC: '#cfdcff', hiA: 12, vignette: 45, fade: 10 } },
  { id: 'golden', label: 'Golden Hour', g: { temp: 42, tint: 6, hiC: '#ffb347', hiA: 38, sat: 115, highlights: 8, shadows: 8, vignette: 18 } },
  { id: 'vintage', label: 'Vintage 90s', g: { fade: 36, sat: 80, temp: 16, tint: 8, contrast: -14, hiC: '#ffe0a0', hiA: 22, shC: '#5a3a6a', shA: 22 } },
  { id: 'matte', label: 'Faded Matte', g: { fade: 55, contrast: -20, sat: 85, highlights: -10 } },
  { id: 'noir', label: 'Noir', g: { sat: 0, contrast: 58, blacks: -30, highlights: 10, vignette: 52 } },
  { id: 'sepia', label: 'Sepia', g: { sat: 22, temp: 55, midC: '#a0703c', midA: 55, hiC: '#ffe2b0', hiA: 25, fade: 16, contrast: 8 } },
  { id: 'cross', label: 'Cross Process', g: { contrast: 26, sat: 128, shC: '#2050a0', shA: 38, hiC: '#f0f060', hiA: 36, tint: -8 } },
  { id: 'neon', label: 'Neon Night', g: { tint: 30, temp: -22, sat: 135, shC: '#3a00a0', shA: 42, hiC: '#00e0ff', hiA: 26, contrast: 22, vignette: 20 } },
  { id: 'ice', label: 'Ice Cold', g: { temp: -52, sat: 74, highlights: 10, hiC: '#cfe8ff', hiA: 30, contrast: 10 } },
  { id: 'pastel', label: 'Pastel', g: { fade: 42, contrast: -26, sat: 72, exposure: 16, highlights: -16 } },
  { id: 'vivid', label: 'Vivid Pop', g: { vibrance: 50, sat: 125, contrast: 22, sharpen: 22 } },
];

/* ---------------- 효과 (VST) ---------------- */
// p: [키, 이름, 최소, 최대, 기본, 셰이더로 넘길 때 나누는 값]
export const EFFECTS = [
  { id: 'oldtv', label: 'Old TV', amount: 80, p: [['a', '스캔라인', 2, 40, 10, 1], ['b', '노이즈', 0, 100, 50, 100]] },
  { id: 'pixelate', label: 'Pixelate', amount: 100, p: [['a', '픽셀 크기', 2, 120, 16, 1]] },
  { id: 'vhs', label: 'VHS', amount: 70, p: [['a', '번짐', 0, 100, 50, 100], ['b', '트래킹', 0, 100, 40, 100]] },
  { id: 'crt', label: 'CRT', amount: 70, p: [['a', '휨', 0, 100, 50, 100]] },
  { id: 'glitch', label: 'Glitch', amount: 50, p: [['a', '속도', 0, 100, 50, 100]] },
  { id: 'rgbsplit', label: 'RGB Split', amount: 60, p: [['a', '거리', 1, 60, 12, 1]] },
  { id: 'grain', label: 'Film Grain', amount: 40, p: [['a', '입자 크기', 1, 8, 2, 1]] },
  { id: 'blur', label: 'Blur', amount: 100, p: [['a', '반경', 1, 60, 12, 1]] },
  { id: 'glow', label: 'Glow', amount: 60, p: [['a', '기준 밝기', 0, 95, 60, 100]] },
  { id: 'posterize', label: 'Posterize', amount: 100, p: [['a', '단계', 2, 16, 5, 1]] },
  { id: 'halftone', label: 'Halftone', amount: 100, p: [['a', '점 크기', 4, 60, 14, 1]] },
  { id: 'duotone', label: 'Duotone', amount: 100, p: [], colors: [['c1', '어두운 색', '#1b1b5e'], ['c2', '밝은 색', '#ffb347']] },
  { id: 'mirror', label: 'Mirror', amount: 100, p: [['a', '모드', 0, 2, 0, 1]] },
  { id: 'fisheye', label: 'Fisheye', amount: 50, p: [] },
  { id: 'shake', label: 'Shake', amount: 40, p: [['a', '속도', 0, 100, 50, 100]] },
  { id: 'lightleak', label: 'Light Leak', amount: 60, p: [['a', '속도', 0, 100, 40, 100]] },
  { id: 'letterbox', label: 'Letterbox', amount: 100, p: [] },
  { id: 'invert', label: 'Invert', amount: 100, p: [] },
  { id: 'chromakey', label: 'Chroma Key', amount: 100, p: [['a', '허용치', 0, 100, 30, 100], ['b', '부드러움', 0, 100, 20, 100], ['c', '스필 제거', 0, 100, 50, 100]], colors: [['key', '키 색', '#00ff00']] },
  { id: 'lumakey', label: 'Luma Key', amount: 100, p: [['a', '기준', 0, 100, 20, 100], ['b', '부드러움', 0, 100, 10, 100], ['c', '반전', 0, 1, 0, 1]] },
  { id: 'dirblur', label: 'Directional Blur', amount: 100, p: [['a', '거리', 1, 120, 30, 1], ['b', '각도', 0, 360, 0, 1]] },
  { id: 'zoomblur', label: 'Zoom Blur', amount: 100, p: [['a', '강도', 0, 100, 40, 100]] },
  { id: 'wave', label: 'Wave', amount: 100, p: [['a', '진폭', 0, 100, 30, 100], ['b', '주기', 1, 40, 8, 1], ['c', '속도', 0, 100, 40, 100]] },
  { id: 'twirl', label: 'Twirl', amount: 100, p: [['a', '각도', -360, 360, 180, 1], ['b', '반경', 5, 100, 50, 100]] },
  { id: 'kaleido', label: 'Kaleidoscope', amount: 100, p: [['a', '조각', 2, 16, 6, 1], ['b', '회전', 0, 360, 0, 1]] },
  { id: 'chromab', label: 'Chromatic Aberration', amount: 100, p: [['a', '거리', 0, 40, 8, 1]] },
  { id: 'edgeglow', label: 'Edge Glow', amount: 100, p: [['a', '두께', 1, 6, 2, 1]] },
  { id: 'filmburn', label: 'Film Burn', amount: 80, p: [['a', '속도', 0, 100, 40, 100]] },
  { id: 'dust', label: 'Dust & Scratches', amount: 70, p: [['a', '양', 0, 100, 50, 100]] },
  { id: 'strobe', label: 'Strobe', amount: 70, p: [['a', '속도', 1, 30, 8, 1]] },
  { id: 'lensflare', label: 'Lens Flare', amount: 80, p: [['a', 'X', 0, 100, 72, 100], ['b', 'Y', 0, 100, 25, 100]] },
];
export const EFFECT_INDEX = Object.fromEntries(EFFECTS.map((e, i) => [e.id, i]));
export function newEffect(id) {
  const d = EFFECTS[EFFECT_INDEX[id]]; const fx = { type: id, amount: d.amount };
  for (const [k, , , , def] of d.p) fx[k] = def;
  for (const [k, , def] of d.colors || []) fx[k] = def;
  return fx;
}

/* ---------------- 커브 ---------------- */
export const IDENTITY_CURVE = [[0, 0], [1, 1]];
const isIdentityCurve = (p) => !p || (p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1);
export const curvesIdentity = (cv) => !cv || ['m', 'r', 'g', 'b'].every((k) => isIdentityCurve(cv[k]));
// 단조 큐빅(Fritsch–Carlson) 보간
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
function buildLut(cv) {
  const fm = curveFn(cv.m), f = [curveFn(cv.r), curveFn(cv.g), curveFn(cv.b)];
  const a = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) { const x = fm(i / 255); for (let c = 0; c < 3; c++) a[i * 4 + c] = Math.round(f[c](x) * 255); a[i * 4 + 3] = 255; }
  return a;
}

/* ---------------- 셰이더 ---------------- */
const VS = `attribute vec2 a_pos; varying vec2 v_uv;
void main(){ v_uv = vec2((a_pos.x+1.0)*0.5, (1.0-a_pos.y)*0.5); gl_Position = vec4(a_pos,0.0,1.0); }`;
const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
uniform sampler2D u_tex; uniform sampler2D u_lut;
uniform vec2 u_res; uniform float u_ppu; uniform float u_time;
uniform vec4 u_g0, u_g1, u_g2, u_g3, u_g4, u_g5;
uniform vec3 u_shC, u_midC, u_hiC, u_duo1, u_duo2, u_key;
uniform float u_pm, u_flip;
uniform vec4 u_fx[${EFFECTS.length}];
vec2 g_off;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); float a=hash(i), b=hash(i+vec2(1.0,0.0)), c=hash(i+vec2(0.0,1.0)), d=hash(i+vec2(1.0,1.0)); vec2 u=f*f*(3.0-2.0*f); return mix(mix(a,b,u.x),mix(c,d,u.x),u.y); }
float luma(vec3 c){ return dot(c, vec3(0.2126,0.7152,0.0722)); }
bool inb(vec2 uv){ return uv.x>=0.0 && uv.x<=1.0 && uv.y>=0.0 && uv.y<=1.0; }
// 늘 premultiplied 로 돌려준다 (u_pm: 입력이 이미 premultiplied, u_flip: 프레임버퍼 입력)
vec4 tex(vec2 uv){ if(!inb(uv)) return vec4(0.0); vec4 c = texture2D(u_tex, u_flip>0.5 ? vec2(uv.x, 1.0-uv.y) : uv); if(u_pm<0.5) c.rgb *= c.a; return c; }
vec4 unpm(vec4 c){ return c.a>0.0001 ? vec4(c.rgb/c.a, c.a) : vec4(0.0); }
vec4 tap(vec2 uv){ vec4 c = tex(uv); if(g_off.x != 0.0 || g_off.y != 0.0){ c.r = tex(uv+g_off).r; c.b = tex(uv-g_off).b; } return c; }
vec4 blurTap(vec2 uv, float r){
  vec4 s = tap(uv); float n = 1.0;
  for(int i=0;i<12;i++){ float a = float(i)*0.5235988; vec2 d = vec2(cos(a),sin(a))*r/u_res; s += tap(uv+d); s += tap(uv+d*0.5); n += 2.0; }
  return s/n;
}
void main(){
  vec2 uv = v_uv; float t = u_time; vec4 f;
  // ---- 기하 ----
  f = u_fx[14]; if(f.x>0.0){ float tt=floor(t*(6.0+f.y*18.0)); vec2 o=vec2(hash(vec2(tt,1.3))-0.5, hash(vec2(tt,7.1))-0.5)*0.035*f.x; float z=1.0+0.06*f.x; uv=(uv-0.5)/z+0.5+o; }
  f = u_fx[22]; if(f.x>0.0){ float ph=t*f.w*10.0; uv += vec2(sin(uv.y*f.z*6.2831853+ph), cos(uv.x*f.z*6.2831853+ph*0.8))*f.y*0.04*f.x; }
  f = u_fx[23]; if(f.x>0.0){ vec2 asp=vec2(u_res.x/u_res.y,1.0); vec2 d=(uv-0.5)*asp; float r=length(d); float R=max(0.01,f.z*0.7);
    if(r<R){ float k=1.0-r/R; float ang=radians(f.y)*k*k*f.x; float cs=cos(ang), sn=sin(ang); d=vec2(d.x*cs-d.y*sn, d.x*sn+d.y*cs); uv=d/asp+0.5; } }
  f = u_fx[24]; if(f.x>0.0){ vec2 asp=vec2(u_res.x/u_res.y,1.0); vec2 d=(uv-0.5)*asp; float r=length(d); float seg=6.2831853/max(2.0,floor(f.y+0.5));
    float an=atan(d.y,d.x)+radians(f.z); an=mod(an,seg); an=abs(an-seg*0.5); uv=mix(uv, vec2(cos(an),sin(an))*r/asp+0.5, f.x); }
  f = u_fx[12]; if(f.x>0.0){ if(f.y<0.5 || f.y>1.5){ if(uv.x>0.5) uv.x=1.0-uv.x; } if(f.y>0.5){ if(uv.y>0.5) uv.y=1.0-uv.y; } }
  f = u_fx[13]; if(f.x>0.0){ vec2 c=uv-0.5; float r2=dot(c,c); float k=f.x*1.6; uv=0.5+c*(1.0+k*r2)/(1.0+k*0.5); }
  float curv = u_fx[3].x*u_fx[3].y + u_fx[0].x*0.25;
  if(curv>0.0){ vec2 c=uv*2.0-1.0; c += c*(c.yx*c.yx)*curv*0.18; uv=c*0.5+0.5; }
  bool outside = curv>0.0 && !inb(uv);
  f = u_fx[2]; if(f.x>0.0){
    uv.x += sin(uv.y*40.0+t*3.0)*0.0015*f.x + (vnoise(vec2(uv.y*120.0, t*8.0))-0.5)*0.004*f.x;
    float band = fract(t*0.15*(0.5+f.z)); if(abs(uv.y-(1.0-band)) < 0.03*f.z) uv.x += (hash(vec2(floor(uv.y*300.0), floor(t*30.0)))-0.5)*0.03*f.x;
  }
  f = u_fx[4]; if(f.x>0.0){ float tt=floor(t*(4.0+f.y*20.0)); float band=floor(uv.y*(8.0+hash(vec2(tt,3.0))*30.0)); if(hash(vec2(band,tt)) < f.x*0.35) uv.x += (hash(vec2(band*1.7,tt))-0.5)*0.15*f.x; }
  f = u_fx[0]; if(f.x>0.0){
    uv.x += (hash(vec2(floor(t*24.0),2.0))-0.5)*0.003*f.x;
    vec2 b = mix(vec2(1.0), vec2(max(1.0,f.y*u_ppu*0.9), max(1.0,f.y*u_ppu)), f.x); uv=(floor(uv*u_res/b)+0.5)*b/u_res;
  }
  f = u_fx[1]; if(f.x>0.0){ vec2 b = vec2(mix(1.0, max(1.0, f.y*u_ppu), f.x)); uv=(floor(uv*u_res/b)+0.5)*b/u_res; }
  // ---- 샘플링 (색 분리) ----
  g_off = vec2(0.0);
  f = u_fx[5]; if(f.x>0.0) g_off += vec2(f.y*u_ppu*f.x, 0.0)/u_res;
  f = u_fx[4]; if(f.x>0.0) g_off += vec2((hash(vec2(floor(t*12.0),9.0))-0.5)*0.02*f.x, 0.0);
  f = u_fx[2]; if(f.x>0.0) g_off += vec2(f.y*5.0*u_ppu*f.x, 0.0)/u_res;
  f = u_fx[0]; if(f.x>0.0) g_off += vec2(3.0*u_ppu*f.x, 0.0)/u_res;
  f = u_fx[25]; if(f.x>0.0) g_off += (uv-0.5)*2.0*f.y*u_ppu*f.x/u_res.x;
  vec4 s; float br = u_g4.y*24.0*u_ppu + u_fx[7].x*u_fx[7].y*u_ppu;
  if(br > 0.5) s = blurTap(uv, br); else s = tap(uv);
  f = u_fx[20]; if(f.x>0.0){ float an=radians(f.z); vec2 st=vec2(cos(an),sin(an))*f.y*u_ppu*f.x/u_res; vec4 acc=vec4(0.0); for(int i=0;i<16;i++) acc += tap(uv+st*(float(i)/15.0-0.5)); s = acc/16.0; }
  f = u_fx[21]; if(f.x>0.0){ vec4 acc=vec4(0.0); for(int i=0;i<16;i++){ float k=1.0-f.y*0.5*f.x*float(i)/15.0; acc += tap(0.5+(uv-0.5)*k); } s = acc/16.0; }
  float eg = 0.0;
  f = u_fx[26]; if(f.x>0.0){ vec2 o=vec2(f.y*u_ppu)/u_res;
    float a0=luma(tap(uv+vec2(-o.x,-o.y)).rgb), a1=luma(tap(uv+vec2(0.0,-o.y)).rgb), a2=luma(tap(uv+vec2(o.x,-o.y)).rgb);
    float b0=luma(tap(uv+vec2(-o.x,0.0)).rgb), b2=luma(tap(uv+vec2(o.x,0.0)).rgb);
    float c0=luma(tap(uv+vec2(-o.x,o.y)).rgb), c1=luma(tap(uv+vec2(0.0,o.y)).rgb), c2=luma(tap(uv+vec2(o.x,o.y)).rgb);
    float gx=(a2+2.0*b2+c2)-(a0+2.0*b0+c0), gy=(c0+2.0*c1+c2)-(a0+2.0*a1+a2); eg = clamp(length(vec2(gx,gy))*1.5, 0.0, 1.0); }
  if(u_g4.x > 0.0){ vec2 o = vec2(max(1.0,u_ppu))/u_res; vec4 nb=(tap(uv+vec2(o.x,0.0))+tap(uv-vec2(o.x,0.0))+tap(uv+vec2(0.0,o.y))+tap(uv-vec2(0.0,o.y)))*0.25; s.rgb += (s.rgb-nb.rgb)*u_g4.x*3.0; }
  f = u_fx[8]; if(f.x>0.0){ vec4 gw = blurTap(uv, 18.0*u_ppu); vec3 hi = max(gw.rgb-f.y, 0.0)/(1.0-f.y+0.001); s.rgb += hi*f.x*1.2; }
  s = unpm(s);
  if(outside) s = vec4(0.0,0.0,0.0,1.0);
  vec3 orig = clamp(s.rgb, 0.0, 1.0);
  // ---- 키잉 ----
  float ka = 1.0;
  f = u_fx[18]; if(f.x>0.0){
    vec2 cc = vec2(dot(orig,vec3(-0.1687,-0.3313,0.5)), dot(orig,vec3(0.5,-0.4187,-0.0813)));
    vec2 kc = vec2(dot(u_key,vec3(-0.1687,-0.3313,0.5)), dot(u_key,vec3(0.5,-0.4187,-0.0813)));
    float d = distance(cc, kc); float tol = f.y*0.35, sf = max(0.002, f.z*0.25);
    ka *= mix(1.0, smoothstep(tol, tol+sf, d), f.x);
    float sp = (1.0-smoothstep(tol, tol+sf+0.2, d))*f.w*f.x; orig = mix(orig, vec3(luma(orig)), sp); }
  f = u_fx[19]; if(f.x>0.0){ float k = smoothstep(f.y, f.y+max(0.002,f.z), luma(orig)); if(f.w>0.5) k = 1.0-k; ka *= mix(1.0, k, f.x); }
  vec3 c = orig;
  // ---- 색보정 ----
  c = pow(pow(c, vec3(2.2))*exp2(u_g0.x), vec3(1.0/2.2));
  c *= vec3(1.0+u_g1.w*0.16, 1.0-u_g2.x*0.12, 1.0-u_g1.w*0.16);
  c += u_g1.z*0.2;
  float bp = -u_g1.y*0.12, wp = 1.0-u_g1.x*0.25; c = (c-bp)/max(wp-bp, 0.05);
  float L = luma(clamp(c,0.0,1.0));
  c += u_g0.w*0.3*(1.0-L)*(1.0-L);
  c += u_g0.z*0.3*L*L;
  c = (c-0.45)*(1.0+u_g0.y)+0.45;
  L = clamp(luma(c),0.0,1.0); float bal = u_g5.y*0.25;
  float ws = 1.0-smoothstep(0.0, 0.55+bal, L), wh = smoothstep(0.45+bal, 1.0, L), wm = clamp(1.0-abs(L-(0.5+bal))*2.0, 0.0, 1.0);
  c += u_shC*ws + u_midC*wm + u_hiC*wh;
  c *= u_g3.xyz;
  if(u_g5.z > 0.5){ c = clamp(c,0.0,1.0)*(255.0/256.0)+0.5/256.0; c = vec3(texture2D(u_lut, vec2(c.r,0.5)).r, texture2D(u_lut, vec2(c.g,0.5)).g, texture2D(u_lut, vec2(c.b,0.5)).b); }
  if(u_g2.y != 0.0){ float cs=cos(u_g2.y), sn=sin(u_g2.y);
    vec3 q = vec3(dot(c,vec3(0.299,0.587,0.114)), dot(c,vec3(0.596,-0.274,-0.322)), dot(c,vec3(0.211,-0.523,0.312)));
    q.yz = vec2(q.y*cs-q.z*sn, q.y*sn+q.z*cs);
    c = vec3(dot(q,vec3(1.0,0.956,0.621)), dot(q,vec3(1.0,-0.272,-0.647)), dot(q,vec3(1.0,-1.106,1.703))); }
  L = luma(c); float sat = max(c.r,max(c.g,c.b)) - min(c.r,min(c.g,c.b));
  c = mix(vec3(L), c, u_g2.z*(1.0+u_g2.w*(1.0-clamp(sat,0.0,1.0))));
  c = c*(1.0-u_g4.z*0.3)+u_g4.z*0.12;
  c = mix(orig, clamp(c,0.0,1.0), u_g3.w);
  // ---- 스타일 ----
  vec2 p = v_uv*u_res; float fr = floor(t*24.0);
  f = u_fx[9]; if(f.x>0.0){ float lv=max(2.0,f.y)-1.0; c = mix(c, floor(c*lv+0.5)/lv, f.x); }
  f = u_fx[11]; if(f.x>0.0){ c = mix(c, mix(u_duo1, u_duo2, luma(c)), f.x); }
  f = u_fx[10]; if(f.x>0.0){ float cell=max(3.0, f.y*u_ppu); vec2 q=mat2(0.7071,-0.7071,0.7071,0.7071)*p; vec2 g=mod(q,cell)-cell*0.5;
    float rad=cell*0.5*sqrt(1.0-clamp(luma(c),0.0,1.0))*1.35; float dt=1.0-smoothstep(rad-1.0, rad+1.0, length(g)); c = mix(c, mix(vec3(0.97), c*0.55, dt), f.x); }
  f = u_fx[0]; if(f.x>0.0){
    float per=max(2.0, f.y*u_ppu); float sl=0.5+0.5*cos(6.2831853*p.y/per); c *= 1.0-f.x*0.7*(1.0-sl);
    c = mix(c, vec3(luma(c)), f.x*0.3); c = (c-0.5)*(1.0+0.35*f.x)+0.5;
    c += (hash(p*0.37+fr*0.173)-0.5)*0.25*f.x*f.z; c *= 1.0-f.x*0.1*hash(vec2(fr,5.0));
    c *= 1.0-f.x*0.9*smoothstep(0.3, 0.8, length((v_uv-0.5)*vec2(1.0,0.9)));
  }
  f = u_fx[3]; if(f.x>0.0){ float m=mod(floor(p.x/max(1.0,u_ppu*1.5)),3.0); vec3 mask = m<1.0 ? vec3(1.0,0.35,0.35) : (m<2.0 ? vec3(0.35,1.0,0.35) : vec3(0.35,0.35,1.0));
    c = mix(c, c*mask*1.6, f.x*0.6); float sl=0.5+0.5*cos(6.2831853*p.y/max(2.0,3.0*u_ppu)); c *= 1.0-f.x*0.35*(1.0-sl);
    c *= 1.0-f.x*0.6*smoothstep(0.45, 0.85, length(v_uv-0.5)); }
  f = u_fx[2]; if(f.x>0.0){ c = mix(c, vec3(luma(c)), 0.25*f.x); c.b += 0.03*f.x; c += (hash(vec2(floor(p.y*0.5), fr))-0.5)*0.08*f.x;
    float band = fract(t*0.15*(0.5+f.z)); if(abs(v_uv.y-(1.0-band)) < 0.02*f.z) c += hash(p+fr)*0.5*f.x; }
  f = u_fx[6]; if(f.x>0.0){ float sz=max(1.0, f.y*u_ppu); float n=vnoise(p/sz + vec2(fr*17.31, fr*9.73))-0.5; c += n*0.4*f.x*(1.0-abs(luma(c)-0.5)); }
  f = u_fx[15]; if(f.x>0.0){ float tt=t*(0.1+f.y*0.6); vec2 c1=vec2(0.5+0.45*sin(tt*1.3), 0.35+0.3*cos(tt)); float d=length((v_uv-c1)*vec2(1.0,0.7));
    vec3 lc=mix(vec3(1.0,0.45,0.1), vec3(1.0,0.15,0.35), 0.5+0.5*sin(tt*2.1)); c = 1.0-(1.0-c)*(1.0-lc*f.x*0.85*smoothstep(0.75,0.0,d)); }
  f = u_fx[26]; if(f.x>0.0){ c = mix(c, c*0.15 + eg*(orig*1.6+0.25), f.x); }
  f = u_fx[27]; if(f.x>0.0){ float sp=0.2+f.y*2.0; float n=vnoise(v_uv*vec2(2.5,1.8)+vec2(t*sp*0.7, t*sp*0.3));
    float e=smoothstep(0.25, 0.75, length(v_uv-0.5)*1.4+(n-0.5)*0.9); float fl=0.6+0.4*vnoise(vec2(t*sp*6.0, 2.0));
    vec3 bc=mix(vec3(1.0,0.35,0.05), vec3(1.0,0.85,0.5), n); c = 1.0-(1.0-c)*(1.0-bc*e*fl*f.x); }
  f = u_fx[28]; if(f.x>0.0){ float amt=f.y*f.x; float xs=hash(vec2(fr,11.0));
    if(hash(vec2(fr,13.0)) < 0.7*amt){ float sc=1.0-smoothstep(0.0, max(1.0,u_ppu), abs(p.x-xs*u_res.x)); c = mix(c, c*0.35, sc*0.8*f.x); }
    vec2 cell=floor(p/max(2.0,3.0*u_ppu)); if(hash(cell+fr*1.37) > 1.0-0.004*amt) c = mix(c, vec3(hash(cell+2.0) > 0.5 ? 0.95 : 0.05), f.x); }
  f = u_fx[29]; if(f.x>0.0){ c = mix(c, vec3(1.0), step(fract(t*f.y), 0.2)*f.x*0.9); }
  f = u_fx[30]; if(f.x>0.0){ vec2 asp=vec2(u_res.x/u_res.y,1.0); vec2 lp=vec2(f.y,f.z); float d=length((v_uv-lp)*asp);
    vec3 fl=vec3(1.0,0.92,0.75)*(0.012/(d*d+0.012))*0.9;
    fl += vec3(0.9,0.8,1.0)*exp(-abs(v_uv.y-lp.y)*u_res.y/(3.0*max(1.0,u_ppu)))*exp(-abs(v_uv.x-lp.x)*2.0)*0.35;
    for(int i=1;i<4;i++){ vec2 gp=mix(lp, vec2(1.0)-lp, float(i)*0.4); float rr=0.03+0.025*float(i); fl += vec3(0.4,0.7,1.0)*(1.0-smoothstep(rr*0.6, rr, length((v_uv-gp)*asp)))*0.12; }
    c = 1.0-(1.0-c)*(1.0-clamp(fl,0.0,1.0)*f.x); }
  if(u_g4.w != 0.0){ float d=length(v_uv-0.5)*1.4142; float v=smoothstep(0.85-u_g5.x*0.75, 1.2, d); if(u_g4.w>0.0) c *= 1.0-v*u_g4.w; else c = mix(c, vec3(1.0), -v*u_g4.w); }
  f = u_fx[17]; if(f.x>0.0) c = mix(c, 1.0-c, f.x);
  float a = s.a*ka;
  f = u_fx[16]; if(f.x>0.0){ float h = mix(1.0, min(1.0, (u_res.x/u_res.y)/2.39), f.x); if(abs(v_uv.y-0.5) > h*0.5){ c=vec3(0.0); a=1.0; } }
  c = clamp(c, 0.0, 1.0);
  gl_FragColor = vec4(c*a, a);
}`;

const hex = (h) => { const n = parseInt(String(h || '#808080').slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const chroma = (h, amt) => { const [r, g, b] = hex(h); const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; const k = (amt || 0) / 100 * 0.35; return [(r - l) * k, (g - l) * k, (b - l) * k]; };

export function gradeIsDefault(g) {
  if (!g) return true;
  for (const k in DEFAULT_GRADE) { if (k === 'curves') { if (!curvesIdentity(g.curves)) return false; continue; } if (/C$/.test(k)) continue; if (g[k] !== undefined && g[k] !== DEFAULT_GRADE[k]) return false; }
  return true;
}
export const needsGrade = (g, fx) => !gradeIsDefault(g) || (fx && fx.some((f) => f.on !== false && f.amount > 0));

export function createGrader() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2;
  const opts = { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, alpha: true };
  const gl = cv.getContext('webgl', opts) || cv.getContext('experimental-webgl', opts);
  if (!gl) return { ok: false, render: () => null };
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let prog;
  try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); }
  catch (e) { console.error('grade shader', e); return { ok: false, render: () => null }; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'a_pos'); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['u_tex', 'u_lut', 'u_res', 'u_ppu', 'u_time', 'u_g0', 'u_g1', 'u_g2', 'u_g3', 'u_g4', 'u_g5', 'u_shC', 'u_midC', 'u_hiC', 'u_duo1', 'u_duo2', 'u_key', 'u_pm', 'u_flip', 'u_fx']) U[n] = gl.getUniformLocation(prog, n);
  const mkTex = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const tex = mkTex(0), lut = mkTex(1);
  gl.uniform1i(U.u_tex, 0); gl.uniform1i(U.u_lut, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  let lutKey = '';
  const fxArr = new Float32Array(EFFECTS.length * 4);
  // 효과 순서를 지키려고 효과가 둘 이상이면 효과마다 한 번씩 그린다(프레임버퍼 핑퐁).
  const fbs = [0, 1].map(() => ({ t: mkTex(2), f: gl.createFramebuffer(), w: 0, h: 0 }));
  const ensureFb = (o, w, h) => {
    if (o.w === w && o.h === h) return;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    o.w = w; o.h = h;
  };
  function setGrade(g) {
    const useLut = !curvesIdentity(g.curves);
    if (useLut) { const k = JSON.stringify(g.curves); if (k !== lutKey) { lutKey = k; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lut); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildLut(g.curves)); } }
    gl.uniform4f(U.u_g0, g.exposure / 50, g.contrast / 100, g.highlights / 100, g.shadows / 100);
    gl.uniform4f(U.u_g1, g.whites / 100, g.blacks / 100, g.bright / 100, g.temp / 100);
    gl.uniform4f(U.u_g2, g.tint / 100, g.hue * Math.PI / 180, g.sat / 100, g.vibrance / 100);
    gl.uniform4f(U.u_g3, g.rGain / 100, g.gGain / 100, g.bGain / 100, g.mix / 100);
    gl.uniform4f(U.u_g4, g.sharpen / 100, g.blur / 100, g.fade / 100, g.vignette / 100);
    gl.uniform4f(U.u_g5, g.vigSoft / 100, g.balance / 100, useLut ? 1 : 0, 0);
    gl.uniform3fv(U.u_shC, chroma(g.shC, g.shA)); gl.uniform3fv(U.u_midC, chroma(g.midC, g.midA)); gl.uniform3fv(U.u_hiC, chroma(g.hiC, g.hiA));
  }
  function setFx(list) {
    fxArr.fill(0); let duo = null, key = null;
    for (const f of list) {
      const i = EFFECT_INDEX[f.type], d = EFFECTS[i];
      const pv = d.p.map(([k, , , , def, div]) => (f[k] ?? def) / div);
      fxArr.set([f.amount / 100, pv[0] ?? 0, pv[1] ?? 0, pv[2] ?? 0], i * 4);
      if (f.type === 'duotone') duo = f; if (f.type === 'chromakey') key = f;
    }
    gl.uniform4fv(U.u_fx, fxArr);
    gl.uniform3fv(U.u_duo1, hex(duo ? duo.c1 : '#1b1b5e')); gl.uniform3fv(U.u_duo2, hex(duo ? duo.c2 : '#ffb347'));
    gl.uniform3fv(U.u_key, hex(key ? key.key : '#00ff00'));
  }
  function render(src, outW, outH, grade, fx, { time = 0, ppu = 1 } = {}) {
    outW = Math.max(1, Math.min(4096, Math.round(outW))); outH = Math.max(1, Math.min(4096, Math.round(outH)));
    if (cv.width !== outW || cv.height !== outH) { cv.width = outW; cv.height = outH; }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch (e) { return null; }
    const g = { ...DEFAULT_GRADE, ...(grade || {}) };
    const act = (fx || []).filter((f) => f && f.on !== false && EFFECT_INDEX[f.type] !== undefined && f.amount > 0);
    const passes = act.length > 1 ? act.map((f) => [f]) : [act];
    gl.uniform2f(U.u_res, outW, outH); gl.uniform1f(U.u_ppu, ppu); gl.uniform1f(U.u_time, time);
    for (let i = 0; i < passes.length; i++) {
      setGrade(i === 0 ? g : DEFAULT_GRADE); setFx(passes[i]);
      gl.uniform1f(U.u_pm, i ? 1 : 0); gl.uniform1f(U.u_flip, i ? 1 : 0);
      if (i) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbs[(i - 1) % 2].t); }
      if (i === passes.length - 1) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      else { ensureFb(fbs[i % 2], outW, outH); gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[i % 2].f); }
      gl.viewport(0, 0, outW, outH);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    return cv;
  }
  return { ok: true, render, canvas: cv };
}
