// 캠 보정·필터: 내 캠을 고쳐 그린 영상을 모두에게 보낸다(내 칸도 같은 영상).
// 얼굴 보정(retouch.js, 프리미엄): 찾은 얼굴 점으로 화장을 얹고 눈·코·입·얼굴 모양을 바꾼 장을 만든 뒤, 피부·필터는 그 장 위에.
// 피부 0~3: WebGL 셰이더(피부색 범위 안에서만 결을 살린 블러 + 살짝 밝게). 0 이고 필터도 없으면 원래 캠 그대로.
// 얼굴 따라가기(facetrack.js): 얼굴 찾기는 Worker 에서 돌고, 찾은 "바로 그 장"에 필터를 입혀 내보낸다(필터가 얼굴에 붙어 있음).
//   기기가 느려 찾는 데 오래 걸리면(GLUE_MS) 영상은 멈추지 않고 새 장을 바로 그리며 얼굴이 움직인 빠르기로 자리를 내다본다.
//  - 선글라스는 진짜 3D 모델(shades.js): 머리 자세에 맞춰 돌고 얼굴·머리에 가리고 테·렌즈에 방 안 빛이 비친다. 얼굴에 그림자는 만들지 않는다.
//  - 수염·마스크는 표준 얼굴 UV(facemesh.js) 위에 한 번 그려 둔 텍스처를 얼굴 메시(+ 얼굴 둘레로 늘린 고리)에 입혀
//    얼굴을 따라 휘고, 밑에 있는 내 얼굴 밝기로 명암을 준다. 수염 색은 내 눈썹 색을 따른다.
//  - 얼굴 바꾸기는 통화 중 캠을 켠 친구 한 명(무작위)의 얼굴을 따로 찾아 그 얼굴을 내 얼굴 메시에 입힌다. 살갗 점 36곳의
//    밝기·색 비율(나 ÷ 친구)을 얼굴 전체로 부드럽게 퍼뜨려 곱하므로 친구 이목구비는 또렷하고 피부색·빛은 내 것이 된다.
//    친구가 옆을 보거나 눈을 감은 장은 쓰지 않고 마지막 좋은 장을 계속 쓴다.
//  - 머리는 MediaPipe 머리카락 분할 모델로 찾은 내 머리카락만 염색한다(밝기·결은 그대로).
// 새 장이 올 때마다 그린다(requestVideoFrameCallback, 숨긴 탭에서는 Worker 타이머 30Hz). 설정은 localStorage 'chill.fx'.
import { UV, TRI } from './facemesh.js';
import { offscreen } from './call.js';
import { vision as visP_, makeLM, SKIN, FOREHEAD, NV } from './facecore.js';
import { finder, filterLm, poseOf } from './facetrack.js';
import { RT, cleanRt, oldRt, WARP, NOPS, warpOf, moveTo, paintMakeup } from './retouch.js';
import { buildShades, paintEnv, SHADES, VS_G, FS_G } from './shades.js';

const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const KEY = 'chill.fx';
export const FILTERS = ['shades', 'swap', 'beard', 'mask', 'hair', 'none'];
export const FX = (() => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { skin: Math.max(0, Math.min(3, v.skin | 0)), f: FILTERS.includes(v.f) ? v.f : 'none', hc: Math.abs(v.hc | 0), sh: Math.abs(v.sh | 0), mk: Math.abs(v.mk | 0), rt: v.rv === 2 ? cleanRt(v.rt) : oldRt(v.rt), rv: 2 }; } catch { return { skin: 0, f: 'none', hc: 0, sh: 0, mk: 0, rt: cleanRt(), rv: 2 }; } })();
const subs = new Set();
export const onFx = (fn) => subs.add(fn);
export function setFx(o) { Object.assign(FX, o); try { localStorage.setItem(KEY, JSON.stringify(FX)); } catch {} for (const fn of subs) fn(FX); }
// 머리 염색 색(카드를 다시 누르면 다음 색)
// c 색, c2 가 있으면 뿌리 → 끝 그라디언트, m 2 무지개, g 반짝이, plus = Plus 만
export const HAIR = [
  { n: '핑크', c: [1, 0.42, 0.68] }, { n: '금발', c: [1, 0.8, 0.45] }, { n: '애쉬', c: [0.7, 0.78, 0.9] }, { n: '블루', c: [0.32, 0.55, 1] }, { n: '레드', c: [1, 0.24, 0.18] },
  { n: '바이올렛', c: [0.66, 0.36, 1], plus: true }, { n: '민트', c: [0.38, 0.95, 0.8], plus: true }, { n: '핑크 블루', c: [1, 0.4, 0.72], c2: [0.3, 0.55, 1], plus: true },
  { n: '선셋', c: [1, 0.78, 0.3], c2: [1, 0.2, 0.42], plus: true }, { n: '레인보우', c: [1, 1, 1], m: 2, plus: true }, { n: '골드 글리터', c: [1, 0.76, 0.34], g: 1, plus: true }, { n: '실버 글리터', c: [0.86, 0.9, 1], g: 1, plus: true },
];
const css = (c) => `rgb(${c.map((x) => Math.round(x * 235))})`;
for (const h of HAIR) h.sw = h.m ? 'linear-gradient(180deg,#ff5a5a,#ffc93c,#4cd47a,#4a90ff,#b05cff)' : h.c2 ? `linear-gradient(180deg,${css(h.c)},${css(h.c2)})` : h.g ? `radial-gradient(circle at 30% 30%,#fff 0 7%,transparent 9%),radial-gradient(circle at 68% 52%,#fff 0 6%,transparent 8%),radial-gradient(circle at 42% 76%,#fff 0 6%,transparent 8%),${css(h.c)}` : css(h.c);
const LEO_SW = 'radial-gradient(circle at 30% 32%,#8a4b16 0 9%,#1b0f06 10% 17%,transparent 18%),radial-gradient(circle at 70% 40%,#8a4b16 0 8%,#1b0f06 9% 16%,transparent 17%),radial-gradient(circle at 46% 74%,#8a4b16 0 9%,#1b0f06 10% 17%,transparent 18%),#d99a4e';
export const MASKS = [
  { n: '화이트', sw: '#fff', hi: '#ffffff', mid: '#f1f2f4', lo: '#dfe2e7', cord: ['#c9ced5', '#f3f4f6'] },
  { n: '블랙', sw: '#1d1d1f', hi: '#3a3a3e', mid: '#232326', lo: '#141416', cord: ['#000', '#2a2a2d'], dark: true, plus: true },
  { n: '호피', sw: LEO_SW, hi: '#e8b06a', mid: '#d6984d', lo: '#b87a35', cord: ['#3a220f', '#7a4d22'], leo: true, plus: true },
  { n: '핑크 새틴', sw: 'linear-gradient(135deg,#ffc6dc,#f07aa8 45%,#ffdcea 60%,#ea6d9f)', hi: '#ffd3e4', mid: '#f59cc0', lo: '#dd6f9d', cord: ['#c9588a', '#f7a9c8'], satin: true, plus: true },
  { n: '블랙 큐빅', sw: 'radial-gradient(circle at 30% 34%,#fff 0 6%,transparent 8%),radial-gradient(circle at 62% 28%,#fff 0 6%,transparent 8%),radial-gradient(circle at 50% 58%,#fff 0 6%,transparent 8%),radial-gradient(circle at 74% 66%,#fff 0 6%,transparent 8%),radial-gradient(circle at 28% 72%,#fff 0 6%,transparent 8%),#18181a', hi: '#333337', mid: '#1f1f22', lo: '#111113', cord: ['#000', '#2a2a2d'], dark: true, gem: true, plus: true },
];
// 필터마다 종류: 저장 이름 [목록, FX 칸]. Plus 가 아니면 무료인 것만(저장된 게 Plus 것이면 첫 번째로)
export const STYLES = { shades: [SHADES, 'sh'], mask: [MASKS, 'mk'], hair: [HAIR, 'hc'] };
let plusOn = false, MAXPX = MOBILE ? 640 : 960; // app.js 가 plus.js 상태를 알려 줌
export function setPlus(on) { const was = active(); plusOn = !!on; MAXPX = MOBILE ? (on ? 720 : 640) : on ? 1280 : 960; if (active() !== was) for (const fn of subs) fn(FX); }
// 얼굴 보정(retouch.js): Plus 일 때만
const retouch = () => plusOn && RT.some(([k]) => FX.rt[k] !== 0);
export const styleOf = (f) => { const [l, k] = STYLES[f], i = FX[k] || 0; return l[i] && (plusOn || !l[i].plus) ? i : 0; };
export const stylesFor = (f) => (STYLES[f] ? STYLES[f][0].map((s, i) => ({ ...s, i })).filter((s) => plusOn || !s.plus) : []);
export const active = () => FX.skin > 0 || FX.f !== 'none' || retouch();
// 얼굴 바꾸기 상대: () => MediaStream | null (fxui 가 무작위로 골라 줌)
let swapSrc = () => null;
export const setSwapSource = (fn) => { swapSrc = fn; };

// ── 머리카락 분할·표정 점수(MediaPipe) ──
const M_HAIR = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite';
let segP = null;
const segmenter = () => (segP ||= (async () => {
  const { V, fs } = await visP_();
  const make = (delegate) => V.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: M_HAIR, delegate }, runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true });
  try { return await make('GPU'); } catch { return await make('CPU'); }
})().catch((e) => { segP = null; throw e; }));
// 표정 따라하기: 표정 점수(blendshape 52개)를 내는 Landmarker(필터와 따로)
let bsP = null;
export const faceScorer = () => (bsP ||= makeLM({ outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.4, minTrackingConfidence: 0.4 }).catch((e) => { bsP = null; throw e; }));

// ── 얼굴 메시: 점 468 + 얼굴 둘레(OVAL)를 바깥으로 늘린 고리 3겹(머리·마스크 아래·귀걸이 자리) ──
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const INNER_LIPS = new Set([78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]);
const NO = OVAL.length, RINGS = 3, NT = NV + NO * RINGS;
const U = (i) => ({ x: UV[2 * i], y: UV[2 * i + 1] });
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const cenOf = (G) => mix(G(168), G(1), 0.5);
const CU = cenOf(U);
// 고리를 얼마나 늘릴지: 위(정수리)는 크게, 옆·아래는 조금
const COS = OVAL.map((i) => { const p = U(i); return Math.cos(Math.atan2(p.x - CU.x, -(p.y - CU.y))); });
const EXT = COS.map((c) => 0.32 + 0.72 * Math.pow(Math.max(0, c), 1.2)); // 고리 바깥 끝(얼굴 가운데에서 둘레까지를 1 로)
const ringIdx = (r, j) => (r === 0 ? OVAL[j] : NV + (r - 1) * NO + j);
const IDX_ALL = (() => {
  const a = Array.from(TRI);
  for (let r = 0; r < RINGS; r++) for (let j = 0; j < NO; j++) {
    const k = (j + 1) % NO, A = ringIdx(r, j), B = ringIdx(r, k), C = ringIdx(r + 1, j), D = ringIdx(r + 1, k);
    a.push(A, B, C, B, D, C);
  }
  return new Uint16Array(a);
})();
const IDX_FACE = (() => { const a = []; for (let i = 0; i < TRI.length; i += 3) if (!(INNER_LIPS.has(TRI[i]) && INNER_LIPS.has(TRI[i + 1]) && INNER_LIPS.has(TRI[i + 2]))) a.push(TRI[i], TRI[i + 1], TRI[i + 2]); return new Uint16Array(a); })();
// 텍스처 자리: 표준 UV 를 가운데 0.6 칸에(둘레 고리가 들어갈 여백)
const T0 = 0.2, TK = 0.6;
const UV_PAINT = (() => {
  const a = new Float32Array(NT * 2);
  for (let i = 0; i < NV; i++) { a[2 * i] = T0 + TK * UV[2 * i]; a[2 * i + 1] = T0 + TK * UV[2 * i + 1]; }
  for (let r = 1; r <= RINGS; r++) for (let j = 0; j < NO; j++) {
    const p = U(OVAL[j]), e = 1 + EXT[j] * r / RINGS, q = { x: CU.x + (p.x - CU.x) * e, y: CU.y + (p.y - CU.y) * e }, n = ringIdx(r, j);
    a[2 * n] = T0 + TK * q.x; a[2 * n + 1] = T0 + TK * q.y;
  }
  return a;
})();
const A_ONE = new Float32Array(NT).fill(1);
// 얼굴 바꾸기: 둘레에서만 살짝 투명하게(이마 위쪽은 머리선이 자연스럽게 더 넓게)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const A_SWAP = (() => {
  const a = new Float32Array(NT), poly = OVAL.map(U);
  const segD = (p, s, t) => { const dx = t.x - s.x, dy = t.y - s.y, l = dx * dx + dy * dy, u = Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / l)); return Math.hypot(p.x - s.x - dx * u, p.y - s.y - dy * u); };
  for (let i = 0; i < NV; i++) { let d = 1; const p = U(i); for (let j = 0; j < NO; j++) d = Math.min(d, segD(p, poly[j], poly[(j + 1) % NO])); a[i] = smooth(0.03, 0.1 + 0.07 * smooth(0.3, 0.12, p.y), d); }
  return a;
})();
// 친구 얼굴에서 옆으로 돌아가 거의 안 보이는 곳(배경이 묻어남)은 투명하게: 삼각형 넓이를 표준 얼굴과 견줌
const T_AREA = (() => { const a = new Float32Array(TRI.length / 3); for (let t = 0; t < a.length; t++) { const p = U(TRI[3 * t]), q = U(TRI[3 * t + 1]), r = U(TRI[3 * t + 2]); a[t] = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); } return a; })();
function seenOf(uv, w, h) {
  const n = T_AREA.length, r = new Float32Array(n), out = new Float32Array(NV).fill(1);
  for (let t = 0; t < n; t++) { const a = 2 * TRI[3 * t], b = 2 * TRI[3 * t + 1], c = 2 * TRI[3 * t + 2]; r[t] = ((uv[b] - uv[a]) * (uv[c + 1] - uv[a + 1]) - (uv[b + 1] - uv[a + 1]) * (uv[c] - uv[a])) * w * h / (T_AREA[t] || 1e-9); }
  const m = Array.from(r).sort((x, y) => x - y)[n >> 1] || 1;
  for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const i = TRI[3 * t + k]; if (A_SWAP[i] < 1) out[i] = Math.min(out[i], smooth(0.2, 0.65, r[t] / m)); }
  return out;
}
// 살갗 점 색을 얼굴 메시 점마다 퍼뜨리는 무게(가까운 점일수록 크게)
const NK = SKIN.length;
const SPREAD = (() => { const a = new Float32Array(NV * NK); for (let i = 0; i < NV; i++) { const p = U(i); for (let k = 0; k < NK; k++) { const q = U(SKIN[k]), d = Math.hypot(p.x - q.x, p.y - q.y); a[i * NK + k] = Math.exp(-d * d / (2 * 0.085 * 0.085)) + 0.004; } } return a; })();
const IS_TOP = new Float32Array(NV).map((_, i) => smooth(0.3, 0.2, UV[2 * i + 1]));

// ── WebGL ──
const VS_Q = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FS_COPY = 'precision mediump float;uniform sampler2D t;varying vec2 uv;void main(){gl_FragColor=vec4(texture2D(t,uv).rgb,1.);}';
const FS_SKIN = `precision mediump float;uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 uv;
void main(){vec3 c=texture2D(t,uv).rgb;vec3 s=c;float w=1.;
for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 o=vec2(float(i),float(j));vec3 q=texture2D(t,uv+o*px*(1.4+k*1.3)).rgb;vec3 d=q-c;float g=exp(-dot(d,d)*28.-dot(o,o)*.15);s+=q*g;w+=g;}
vec3 b=s/w;float Y=dot(c,vec3(.299,.587,.114));float cb=(c.b-Y)*.564+.5,cr=(c.r-Y)*.713+.5;
float m=smoothstep(.5,.535,cr)*(1.-smoothstep(.66,.7,cr))*smoothstep(.29,.33,cb)*(1.-smoothstep(.51,.55,cb))*smoothstep(.12,.25,Y);
float a=clamp(k*.33,0.,1.)*m;vec3 o2=mix(c,b,a);o2+=vec3(.035,.03,.03)*a;gl_FragColor=vec4(o2,1.);}`;
const HI = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
const VS_W = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}'; // 텍스처에 그릴 때: v=0 이 영상 위쪽
const FS_W = `${HI}uniform sampler2D t;uniform float fl;varying vec2 uv;${WARP}
void main(){vec2 q=wsrc(uv);if(fl>.5)q.y=1.-q.y;gl_FragColor=vec4(texture2D(t,q).rgb,1.);}`;
const FS_DYE = `${HI}${WARP}uniform sampler2D t;uniform sampler2D m;uniform vec3 dye;uniform vec3 dye2;uniform vec3 md;uniform vec2 yr;uniform vec2 res;varying vec2 uv;
float hs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec3 c=texture2D(t,uv).rgb;float L=dot(c,vec3(.299,.587,.114));float a=smoothstep(.3,.8,texture2D(m,wsrc(uv)).r);
float y=clamp((uv.y-yr.x)/max(yr.y-yr.x,.05),0.,1.);vec3 d=mix(dye,dye2,smoothstep(.25,.85,y));
if(md.x>1.5)d=.62+.5*cos(6.2832*(y*.9+uv.x*.35+vec3(0.,.33,.67)));
vec3 o=d*(.22+1.55*L)+vec3(max(0.,L-.45))*.7;
if(md.y>.5){vec2 g=uv*res/3.2,c0=floor(g);float r=hs(c0),tw=.5+.5*sin(md.z*5.+r*60.);o+=vec3(1.,.97,.9)*step(.93,r)*tw*(1.-smoothstep(.15,.5,length(fract(g)-.5)))*1.5;}
gl_FragColor=vec4(clamp(o,0.,1.),a*.88);}`;
const VS_M = 'attribute vec3 p;attribute vec2 t;attribute vec4 a;uniform vec2 res;uniform float zr;uniform float zb;varying vec2 vt;varying vec4 va;varying vec2 vs;void main(){vt=t;va=a;vs=p.xy/res;gl_Position=vec4(vs.x*2.-1.,1.-vs.y*2.,-(p.z-zb)/zr,1.);}';
// mode 0 그린 텍스처(마스크·그림자), 1 수염(텍스처는 밝기만, 색은 tint), 2 얼굴 바꾸기(va.rgb = 색 비율의 로그 ÷ 1.5, a = 진하기)
const FS_M = `precision mediump float;uniform sampler2D tex;uniform sampler2D base;uniform vec2 px;uniform float mode;uniform float shade;uniform float refL;uniform vec3 tint;
varying vec2 vt;varying vec4 va;varying vec2 vs;
float lum(vec2 q){return dot(texture2D(base,q).rgb,vec3(.299,.587,.114));}
void main(){
if(mode>2.5){vec3 m=texture2D(tex,vt).rgb*tint,c=texture2D(base,vs).rgb;
vec3 b=vec3(0.);for(int i=0;i<4;i++){float t=float(i)*1.5708;b+=texture2D(base,vs+px*vec2(cos(t),sin(t))*4.).rgb;}b*=.25;
c=mix(c,mix(c,b,.45)*1.16+vec3(.035,.022,.012),m.b*.85);
float Y0=dot(c,vec3(.299,.587,.114)),cr=(c.r-Y0)*.713;c=mix(c,c*vec3(1.02,.77,.8)+vec3(.045,.004,.02),m.r*.75*smoothstep(.015,.05,cr));
float Y=dot(c,vec3(.299,.587,.114));c=mix(c,vec3(.98,.2,.27)*(.14+1.05*Y)+vec3(max(0.,Y-.55))*.8,m.g*.72);
gl_FragColor=vec4(c,1.);return;}
if(mode>1.5){vec3 f=texture2D(tex,vt).rgb;float mx=max(f.r,max(f.g,f.b)),sat=(mx-min(f.r,min(f.g,f.b)))/max(mx,.02);vec3 g=va.rgb*1.5;g=mix(vec3(dot(g,vec3(.299,.587,.114))),g,smoothstep(.06,.24,sat));vec3 c=f*exp(g);float Y=dot(c,vec3(.299,.587,.114));c=mix(c,vec3(Y),smoothstep(.95,1.4,max(c.r,max(c.g,c.b)))*.25);gl_FragColor=vec4(min(c,1.)*va.a,va.a);return;}
float L=0.;for(int i=0;i<4;i++){float t=float(i)*1.5708;vec2 d=vec2(cos(t),sin(t));L+=lum(vs+px*d*5.)+lum(vs+px*d.yx*12.)+lum(vs+px*(d+d.yx*vec2(-1.,1.))*6.);}L/=12.;
float s=clamp(L/max(refL,.05),.4,1.5);vec4 c=texture2D(tex,vt,mode>.5?-.8:0.);
if(mode>.5){vec3 o=tint*(c.rgb*2.2)+vec3(.9,.95,1.)*max(vec3(0.),c.rgb-vec3(.5)*c.a)*.35*refL;gl_FragColor=vec4(o*mix(1.,s,shade),c.a)*va.a;return;}
gl_FragColor=vec4(c.rgb*mix(1.,s,shade),c.a)*va.a;}`;
function makeGL(cv) {
  const gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: true, alpha: false, depth: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null; };
  const pSkin = prog(VS_Q, FS_SKIN), pCopy = prog(VS_Q, FS_COPY), pMesh = prog(VS_M, FS_M), pDye = prog(VS_Q, FS_DYE), pGls = prog(VS_G, FS_G);
  if (!pSkin || !pCopy || !pMesh || !pDye) return null;
  const buf = (target, data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; };
  const bQuad = buf(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const bPos = buf(gl.ARRAY_BUFFER, new Float32Array(NT * 3), gl.DYNAMIC_DRAW), bUV = buf(gl.ARRAY_BUFFER, new Float32Array(NT * 2), gl.DYNAMIC_DRAW), bA = buf(gl.ARRAY_BUFFER, new Float32Array(NT * 4), gl.DYNAMIC_DRAW);
  const iAll = buf(gl.ELEMENT_ARRAY_BUFFER, IDX_ALL, gl.STATIC_DRAW), iFace = buf(gl.ELEMENT_ARRAY_BUFFER, IDX_FACE, gl.STATIC_DRAW);
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const tRaw = texture(), tOv = texture(), tMask = texture();
  let tCam = tRaw; // 지금 장: 보통 올린 그대로, 얼굴 보정을 켜면 보정한 장
  const pW = prog(VS_W, FS_W), held = {}; let fbo = null; // held = 한 번 그려 둔 텍스처들(필터·화장)
  const loc = (p, n) => gl.getAttribLocation(p, n), uni = (p, n) => gl.getUniformLocation(p, n);
  const attr = (b, l, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); };
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const off = () => { for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); };
  const names = (p, l) => Object.fromEntries(l.split(' ').map((n) => [n, uni(p, n)]));
  const M = { p: loc(pMesh, 'p'), t: loc(pMesh, 't'), a: loc(pMesh, 'a'), ...names(pMesh, 'res zr zb px mode shade refL tint tex base') };
  const glassOf = {}; // 선글라스 모양마다 처음 쓸 때 만듦
  let ops = null; const wArr = new Float32Array(NOPS * 4), wK = new Float32Array(NOPS * 3);
  const warpU = (p, w, h) => { // 보정 값을 셰이더에. 없으면 그대로
    wK.fill(0); wArr.fill(1); if (ops) ops.ops.forEach((o, i) => { wArr.set(o.slice(0, 4), 4 * i); wK.set(o.slice(4), 3 * i); });
    gl.uniform4fv(uni(p, 'wa'), wArr); gl.uniform3fv(uni(p, 'wk'), wK); gl.uniform2f(uni(p, 'wr'), ops ? ops.r[0] : 1, ops ? ops.r[1] : 0); gl.uniform2f(uni(p, 'ws'), w, h);
  };
  const target = (w, h) => { // 화장·모양을 그릴 텍스처 둘 + 깊이
    if (!fbo) fbo = { a: texture(), b: texture(), f: gl.createFramebuffer(), d: gl.createRenderbuffer(), w: 0, h: 0 };
    if (fbo.w !== w || fbo.h !== h) {
      fbo.w = w; fbo.h = h; gl.activeTexture(gl.TEXTURE0);
      for (const t of [fbo.a, fbo.b]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
      gl.bindRenderbuffer(gl.RENDERBUFFER, fbo.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, fbo.d);
  };
  let ovKey = null, uvKey = null, aKey = null;
  return {
    // 캠 한 장을 올려 둠(찾는 동안 들고 있다가 그 장에 그림)
    upload(src) { tCam = tRaw; ops = null; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); },
    // 얼굴 보정: 올린 장에 화장(원래 얼굴 점 자리)을 얹고 → 모양을 바꿔 → 그 장을 이제부터 '지금 장'으로
    retouch(w, h, pos, warp, amt, tex, rad) {
      if (!pW) return false;
      tCam = tRaw;
      const make = amt.some((x) => x > 0.004); target(w, h); gl.viewport(0, 0, w, h);
      if (make) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fbo.a, 0);
        this.base(w, h, 0); this.mesh(w, h, pos, { ov: tex, ovKey: 'makeup', mip: true, uv: UV_PAINT, uvKey: 'paint', alpha: ALPHA_ONE, aKey: 'one', mode: 3, tint: amt, rad, face: true });
      }
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fbo.b, 0);
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(pW); off(); attr(bQuad, loc(pW, 'p'), 2);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, make ? fbo.a : tRaw); ops = warp; warpU(pW, w, h); gl.uniform1i(uni(pW, 't'), 0); gl.uniform1f(uni(pW, 'fl'), make ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); tCam = fbo.b; return true;
    },
    // 올려 둔 장 + 피부 보정
    base(w, h, k) {
      gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam);
      const p = k > 0 ? pSkin : pCopy; gl.useProgram(p); off(); attr(bQuad, loc(p, 'p'), 2);
      gl.uniform1i(uni(p, 't'), 0);
      if (k > 0) { gl.uniform2f(uni(p, 'px'), 1 / w, 1 / h); gl.uniform1f(uni(p, 'k'), k); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // 머리 염색: mask = 머리카락 확률(0~255, mw×mh)
    dye(w, h, mask, mw, mh, st, y0, y1) {
      const col = st.c, c2 = st.c2 || st.c;
      gl.useProgram(pDye); off(); attr(bQuad, loc(pDye, 'p'), 2);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tMask);
      if (mask) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, mw, mh, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam);
      gl.uniform1i(uni(pDye, 't'), 0); gl.uniform1i(uni(pDye, 'm'), 2); gl.uniform3f(uni(pDye, 'dye'), col[0], col[1], col[2]);
      gl.uniform3f(uni(pDye, 'dye2'), c2[0], c2[1], c2[2]); gl.uniform3f(uni(pDye, 'md'), st.m || 0, st.g || 0, (performance.now() / 1000) % 1000); gl.uniform2f(uni(pDye, 'yr'), y0, y1); gl.uniform2f(uni(pDye, 'res'), w, h);
      warpU(pDye, w, h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // 얼굴 메시에 텍스처 입히기(고개를 돌려 가려진 쪽은 안 보이게 깊이를 먼저 그림). ov·uv·alpha 는 key 가 바뀔 때만 올림
    mesh(w, h, pos, { ov, ovKey: ok, mip, uv, uvKey: uk, alpha, aKey: ak, mode = 0, shade = 0.7, refL = 0.5, tint = [1, 1, 1], rad = 5, face }) {
      gl.useProgram(pMesh); off();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const own = mode !== 2; // 친구 얼굴만 매번 바뀜
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, own ? (held[ok] || tOv) : tOv);
      if (own ? !held[ok] : ok !== ovKey) {
        if (own) { held[ok] = texture(); gl.bindTexture(gl.TEXTURE_2D, held[ok]); }
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, mode < 2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ov); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        if (mip) gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, mip ? 4 : 1);
        if (!own) ovKey = ok;
      }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam);
      gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos); attr(bPos, M.p, 3);
      if (uk !== uvKey) { gl.bindBuffer(gl.ARRAY_BUFFER, bUV); gl.bufferSubData(gl.ARRAY_BUFFER, 0, uv); uvKey = uk; } attr(bUV, M.t, 2);
      if (ak !== aKey) { gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferSubData(gl.ARRAY_BUFFER, 0, alpha); aKey = ak; } attr(bA, M.a, 4);
      gl.uniform2f(M.res, w, h); gl.uniform1f(M.zr, w * 3); gl.uniform1f(M.zb, 0); gl.uniform2f(M.px, rad / 5 / w, rad / 5 / h); gl.uniform1f(M.mode, mode); gl.uniform1f(M.shade, shade); gl.uniform1f(M.refL, refL); gl.uniform3f(M.tint, tint[0], tint[1], tint[2]);
      gl.uniform1i(M.tex, 1); gl.uniform1i(M.base, 0);
      const cnt = (face ? IDX_FACE : IDX_ALL).length; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, face ? iFace : iAll);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LEQUAL);
      gl.colorMask(false, false, false, false); gl.drawElements(gl.TRIANGLES, cnt, gl.UNSIGNED_SHORT, 0);
      gl.colorMask(true, true, true, true); gl.depthMask(false); gl.drawElements(gl.TRIANGLES, cnt, gl.UNSIGNED_SHORT, 0);
      gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    },
    // 선글라스. pos = 얼굴 점(가림용 깊이), pose = poseOf(), k = [폭 비율, 자리 고침 x, y], ex = 빛의 세기, lx = 빛이 오는 쪽
    shades(w, h, pos, pose, k, ex, lx, st) {
      if (!pGls) return;
      if (!glassOf[st.shape]) { const g = buildShades(MOBILE ? 6 : 9, st.shape); glassOf[st.shape] = { ...g, vb: buf(gl.ARRAY_BUFFER, g.v, gl.STATIC_DRAW), ib: buf(gl.ELEMENT_ARRAY_BUFFER, g.i, gl.STATIC_DRAW), a: ['p', 'n', 'm'].map((n) => loc(pGls, n)), u: names(pGls, 'R s t res D zr k base env ex lx px fcol pat lt0 lt1 coat') }; }
      const g = glassOf[st.shape], u = g.u, us = gl.UNSIGNED_SHORT, R = pose.R;
      gl.activeTexture(gl.TEXTURE3);
      if (!held.env) { // 방 안 반사(거칠기는 밉맵으로)
        held.env = texture(); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintEnv()); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      }
      gl.bindTexture(gl.TEXTURE_2D, held.env); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam);
      // 깊이만: 얼굴(살짝 뒤로 물림) + 머리통
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false);
      gl.useProgram(pMesh); off(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos); attr(bPos, M.p, 3); attr(bUV, M.t, 2); attr(bA, M.a, 4);
      gl.uniform2f(M.res, w, h); gl.uniform1f(M.zr, w * 3); gl.uniform1f(M.zb, pose.s * 0.55); gl.uniform1i(M.tex, 1); gl.uniform1i(M.base, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iFace); gl.drawElements(gl.TRIANGLES, IDX_FACE.length, us, 0);
      gl.useProgram(pGls); off(); gl.bindBuffer(gl.ARRAY_BUFFER, g.vb);
      [3, 3, 2].forEach((n, i) => { if (g.a[i] >= 0) { gl.enableVertexAttribArray(g.a[i]); gl.vertexAttribPointer(g.a[i], n, gl.FLOAT, false, g.stride, [0, 12, 24][i]); } });
      gl.uniformMatrix3fv(u.R, false, [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]]);
      gl.uniform1f(u.s, pose.s); gl.uniform3f(u.t, pose.t[0], pose.t[1], pose.t[2]); gl.uniform2f(u.res, w, h); gl.uniform1f(u.D, pose.s * 58); gl.uniform1f(u.zr, w * 3); gl.uniform3f(u.k, k[0], k[1], k[2]); gl.uniform1f(u.ex, ex); gl.uniform1f(u.lx, lx); gl.uniform2f(u.px, 1 / w, 1 / h); gl.uniform1i(u.base, 0); gl.uniform1i(u.env, 3);
      gl.uniform3f(u.fcol, ...st.col); gl.uniform1f(u.pat, st.pat); gl.uniform3f(u.lt0, ...st.lens[0]); gl.uniform3f(u.lt1, ...st.lens[1]); gl.uniform3f(u.coat, ...st.coat);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib);
      gl.drawElements(gl.TRIANGLES, g.nHead, us, (g.nFrame + g.nLens) * 2);
      gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
      gl.drawElements(gl.TRIANGLES, g.nFrame, us, 0);
      gl.drawElements(gl.TRIANGLES, g.nLens, us, g.nFrame * 2);
      gl.disable(gl.DEPTH_TEST);
    },
  };
}

// ── 필터 텍스처(표준 얼굴 UV 자리에 한 번 그림) ──
const TS = 1024;
const tp = (i) => ({ x: (T0 + TK * UV[2 * i]) * TS, y: (T0 + TK * UV[2 * i + 1]) * TS });
const tC = { x: (T0 + TK * CU.x) * TS, y: (T0 + TK * CU.y) * TS };
const th = (j, e0) => { const p = tp(OVAL[j]), e = 1 + e0; return { x: tC.x + (p.x - tC.x) * e, y: tC.y + (p.y - tC.y) * e }; };
function rng(s) { return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const canvas = (w = TS, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function curve(c, pts, close) { // 점을 지나는 부드러운 곡선(Catmull-Rom)
  const n = pts.length, P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    c.bezierCurveTo(p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6, p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6, p2.x, p2.y);
  }
  if (close) c.closePath();
}
function soft(src, k) { // 가장자리 흐리게(줄였다 키우기)
  const s = canvas(TS / k), o = canvas(); const a = s.getContext('2d'); a.drawImage(src, 0, 0, TS / k, TS / k);
  const b = o.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(s, 0, 0, TS, TS); return o;
}
const OUTER_LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
// 부드러운 잡음(털 뭉침·밝기 얼룩)
function noise(seed, cell) { const R = rng(seed), n = Math.ceil(TS / cell) + 2, g = Float32Array.from({ length: n * n }, R), S = (t) => t * t * (3 - 2 * t); return (x, y) => { const X = Math.max(0, x / cell), Y = Math.max(0, y / cell), i = Math.min(n - 2, X | 0), j = Math.min(n - 2, Y | 0), a = S(X - i), b = S(Y - j); return (g[j * n + i] * (1 - a) + g[j * n + i + 1] * a) * (1 - b) + (g[(j + 1) * n + i] * (1 - a) + g[(j + 1) * n + i + 1] * a) * b; }; }

// 수염 텍스처: 밝기만 그림(색은 셰이더가 내 눈썹 색으로). 끝이 뾰족한 털을 뿌리 쪽 어두운 겹부터 밝은 겹까지 쌓는다
function paintBeard() {
  const R = rng(7), m = canvas(), mc = m.getContext('2d');
  // 위 경계: 구레나룻 → 볼 아래로 오목하게 → 입꼬리 옆 → 콧수염(코 밑) → 반대쪽
  const upper = [
    th(7, 0.02), mix(tp(356), tp(425), 0.3), mix(tp(454), tp(425), 0.62), mix(tp(425), tp(291), 0.5), mix(tp(327), tp(291), 0.34), mix(tp(2), tp(0), 0.1),
    mix(tp(98), tp(61), 0.34), mix(tp(205), tp(61), 0.5), mix(tp(234), tp(205), 0.62), mix(tp(127), tp(205), 0.3), th(29, 0.02),
  ];
  const lower = []; for (let j = 28; j >= 8; j--) lower.push(th(j, 0.035 + 0.035 * Math.max(0, -COS[j])));
  mc.fillStyle = '#000'; mc.beginPath(); curve(mc, upper.concat(lower), true); mc.fill();
  mc.globalCompositeOperation = 'destination-out'; mc.lineWidth = 7; mc.beginPath(); curve(mc, OUTER_LIPS.map(tp), true); mc.fill(); mc.stroke();
  // 아랫입술 바로 옆(입꼬리 아래)은 성기게
  mc.globalAlpha = 0.45; for (const [a, b] of [[61, 172], [291, 397]]) { const p = mix(tp(a), tp(b), 0.2); mc.beginPath(); mc.ellipse(p.x + (a === 61 ? 26 : -26), p.y + 22, 20, 13, 0, 0, 7); mc.fill(); } mc.globalAlpha = 1;
  const read = (cv) => { const d = cv.getContext('2d').getImageData(0, 0, TS, TS).data, a = new Float32Array(TS * TS); for (let i = 0; i < a.length; i++) a[i] = d[4 * i + 3] / 255; return a; };
  const near = read(soft(m, 14)), wide = read(soft(m, 48)), hard = read(m);
  const Q = MOBILE ? 1 : 2, o = canvas(TS * Q), c = o.getContext('2d'); c.scale(Q, Q);
  const mouth = mix(tp(13), tp(14), 0.5), lipTop = tp(0), nose = tp(2), chin = tp(152), clump = noise(3, 15), tone = noise(5, 34), fine = noise(9, 7), faceW = tp(454).x - tp(234).x;
  // 바탕 그늘(살갗이 비치는 뿌리 쪽)
  { const b = canvas(), bc = b.getContext('2d'); bc.drawImage(soft(m, 24), 0, 0); bc.globalCompositeOperation = 'destination-in'; bc.drawImage(soft(m, 5), 0, 0); c.globalAlpha = 0.6; c.drawImage(b, 0, 0); c.globalAlpha = 1; }
  // 털이 자라는 쪽: 콧수염은 가운데에서 옆·아래로, 볼은 아래 + 살짝 앞으로, 턱은 아래로 모임
  const dir = (p) => {
    const sx = p.x - mouth.x, side = Math.abs(sx) / (faceW / 2);
    if (p.y < mouth.y - 4 && side < 0.42) { const t = Math.min(1, Math.abs(sx) / 60); return Math.atan2(1.05 - 0.45 * t, Math.sign(sx) * (0.25 + 1.1 * t)); }
    const under = smooth(mouth.y, chin.y + 10, p.y);
    return Math.atan2(1, -Math.sign(sx) * (0.42 * smooth(0.25, 0.9, side) * (1 - under) + 0.18 * under * Math.min(1, side * 3)));
  };
  // 겹마다 같은 밝기끼리 한 번에 칠함(빠르게). [가닥 수, 밝기 폭, 길이, 굵기, 진하기]
  const LAY = [[15000, 0.1, 0.2, 13, 20, 2.0, 0.85], [15000, 0.18, 0.36, 12, 19, 1.7, 0.8], [9000, 0.3, 0.56, 11, 18, 1.35, 0.75], [2600, 0.55, 0.8, 10, 17, 1.0, 0.6]];
  const [x0, x1, y0, y1] = [th(29, 0.12).x, th(7, 0.12).x, Math.min(nose.y, tp(127).y) - 10, th(18, 0.14).y];
  for (const [cnt, l0, l1, len0, len1, wid, al] of LAY) {
    const B = 6, paths = Array.from({ length: B }, () => new Path2D());
    for (let n = 0; n < cnt; n++) {
      const p = { x: x0 + R() * (x1 - x0), y: y0 + R() * (y1 - y0) }, q = (p.y | 0) * TS + (p.x | 0), d = near[q] || 0, e = wide[q] || 0;
      if (hard[q] < 0.5 && R() > 0.12 * d) continue; // 가장자리 밖에도 몇 가닥
      const lipZone = p.y < mouth.y + 10 && Math.abs(p.x - mouth.x) < faceW * 0.24;
      if (R() > smooth(0.12, 0.8, lipZone ? Math.min(1, e * 2.2) : e) * (0.55 + 0.6 * clump(p.x, p.y))) continue; // 볼 위로 갈수록 듬성
      const cl = clump(p.x, p.y), up = p.y < mouth.y - 4 && Math.abs(p.x - mouth.x) < faceW * 0.21;
      const a = dir(p) + (fine(p.x, p.y) - 0.5) * 0.9 + (cl - 0.5) * 0.7 + (R() - 0.5) * 0.35, len = (len0 + R() * (len1 - len0)) * (0.6 + 0.4 * smooth(0.2, 0.8, e)) * (up ? 0.85 : 1) * (0.9 + 0.5 * smooth(mouth.y, chin.y, p.y));
      const tx = p.x + Math.cos(a) * len, ty = p.y + Math.sin(a) * len, bend = (R() - 0.5) * 7, mx = (p.x + tx) / 2 - Math.sin(a) * bend, my = (p.y + ty) / 2 + Math.cos(a) * bend;
      if (up && ty > lipTop.y + 14 && Math.abs(p.x - mouth.x) < 40) continue; // 윗입술을 덮지 않게
      const w = wid * (0.7 + R() * 0.7), nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
      const P = paths[Math.min(B - 1, (Math.max(0, Math.min(0.999, tone(p.x, p.y) * 0.5 + cl * 0.3 + R() * 0.35 - 0.08)) * B) | 0)];
      P.moveTo(p.x + nx, p.y + ny); P.quadraticCurveTo(mx + nx * 0.7, my + ny * 0.7, tx, ty); P.quadraticCurveTo(mx - nx * 0.7, my - ny * 0.7, p.x - nx, p.y - ny); P.closePath();
    }
    // 입 바로 아래·턱 밑은 그늘
    paths.forEach((P, i) => { const l = Math.round((l0 + (l1 - l0) * (i / (B - 1))) * 255); c.globalAlpha = al; c.fillStyle = `rgb(${l},${l},${l})`; c.fill(P); });
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, chin.y - 40, 0, chin.y + 40); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.42)'); c.fillStyle = g; c.fillRect(0, 0, TS, TS);
  const lb = tp(17), g2 = c.createRadialGradient(lb.x, lb.y + 12, 4, lb.x, lb.y + 12, 60); g2.addColorStop(0, 'rgba(0,0,0,.45)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g2; c.fillRect(0, 0, TS, TS);
  // 입술 안으로 들어온 털은 지움
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); curve(c, OUTER_LIPS.map((i) => mix(tp(i), mouth, 0.1)), true); c.fill();
  return o;
}

function paintMask(k) {
  const S = MASKS[k];
  const o = canvas(), c = o.getContext('2d');
  const peak = mix(tp(6), tp(195), 0.62), L = mix(th(28, 0.01), tp(93), 0.25), Rr = mix(th(8, 0.01), tp(323), 0.25);
  const top = [L, mix(tp(234), tp(118), 0.55), mix(tp(118), tp(195), 0.45), peak, mix(tp(347), tp(195), 0.45), mix(tp(454), tp(347), 0.55), Rr];
  const bottom = []; for (let j = 8; j <= 28; j++) bottom.push(th(j, 0.05 + 0.07 * Math.max(0, -COS[j])));
  const outline = top.concat(bottom.slice(1, -1));
  const shape = (cc) => { cc.beginPath(); curve(cc, outline, true); };
  // 귀걸이 끈(먼저: 마스크 아래로)
  c.lineCap = 'round';
  for (const [jt, jb, js] of [[28, 26, 29], [8, 10, 7]]) {
    const a = jt === 28 ? L : Rr, b = th(jb, 0.03), q = th(js, 0.15), q2 = th(jt, 0.16);
    for (const [w, col] of [[11, S.cord[0]], [7, S.cord[1]]]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(a.x, a.y); c.bezierCurveTo(q.x, q.y, q2.x, q2.y, b.x, b.y); c.stroke(); }
  }
  // 몸통: 천 + 가운데로 밝게
  c.save(); shape(c);
  const g = c.createRadialGradient(peak.x, peak.y + 120, 30, peak.x, peak.y + 160, 420); g.addColorStop(0, S.hi); g.addColorStop(0.7, S.mid); g.addColorStop(1, S.lo);
  c.fillStyle = g; c.fill(); c.clip();
  // 천 결
  const R = rng(3);
  if (S.leo) paintLeo(c, R);
  if (S.satin) for (let i = 0; i < 9; i++) { const x = L.x + (Rr.x - L.x) * (i + 0.3 + R() * 0.5) / 9, w = 14 + R() * 26, sg = c.createLinearGradient(x - w, 0, x + w, 0); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, `rgba(255,255,255,${0.25 + R() * 0.3})`); sg.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = sg; c.fillRect(x - w, 0, w * 2, TS); }
  for (let n = 0; n < 9000; n++) { c.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.035)' : `rgba(255,255,255,${S.dark ? 0.03 : S === MASKS[0] ? 0.5 : 0.08})`; c.fillRect(R() * TS, R() * TS, 1.5, 1.5); }
  // 가운데 세로 접힘(KF94 처럼): 한쪽은 그늘, 한쪽은 빛
  const chin = th(18, 0.1);
  for (const [dx, col, w] of [[-3, 'rgba(0,0,0,.13)', 5], [3, S === MASKS[0] ? 'rgba(255,255,255,.9)' : `rgba(255,255,255,${S.dark ? 0.16 : 0.4})`, 3]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(peak.x + dx, peak.y); c.quadraticCurveTo(peak.x + dx, (peak.y + chin.y) / 2, chin.x + dx, chin.y); c.stroke(); }
  // 위 코 철사 자국
  c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 3; c.beginPath(); curve(c, top.slice(1, -1).map((p) => ({ x: p.x, y: p.y + 18 }))); c.stroke();
  // 테두리 박음질
  c.lineWidth = 22; c.strokeStyle = S === MASKS[0] ? 'rgba(200,205,212,.65)' : 'rgba(0,0,0,.22)'; shape(c); c.stroke();
  c.lineWidth = 2; c.setLineDash([6, 6]); c.strokeStyle = S.dark ? 'rgba(255,255,255,.22)' : 'rgba(150,156,165,.55)'; c.beginPath(); curve(c, outline.map((p) => mix(p, tC, 0.03)), true); c.stroke();
  c.setLineDash([]); if (S.gem) paintGems(c, R, outline, peak, chin);
  c.restore();
  return o;
}

// 호피 무늬: 찌그러진 갈색 점 둘레에 끊긴 검은 고리
function paintLeo(c, R) {
  for (let y = 0; y < TS; y += 46) for (let x = 0; x < TS; x += 46) {
    const cx = x + (R() - 0.3) * 34 + ((y / 46) % 2) * 23, cy = y + (R() - 0.5) * 30, r = 11 + R() * 7, sq = 0.7 + R() * 0.35, rot = R() * 3.1;
    c.save(); c.translate(cx, cy); c.rotate(rot); c.scale(1, sq);
    c.fillStyle = 'rgba(122,68,24,.9)'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.strokeStyle = '#1d1007'; c.lineCap = 'round';
    let a = R() * 6.28; for (let k = 0; k < 3; k++) { const l = 1.2 + R() * 0.6; c.lineWidth = 6 + R() * 4; c.beginPath(); c.arc(0, 0, r + 3, a, a + l); c.stroke(); a += l + 0.45 + R() * 0.3; }
    c.restore();
    if (R() < 0.6) { c.fillStyle = '#1d1007'; c.beginPath(); c.ellipse(cx + 26, cy + 16 * (R() - 0.5), 4 + R() * 3, 3 + R() * 2, R() * 3, 0, 7); c.fill(); }
  }
}
// 큐빅: 위 테두리와 가운데 접힌 줄을 따라 두 줄, 나머지는 드문드문
function paintGems(c, R, outline, peak, chin) {
  const gem = (x, y, r) => {
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#dfe9f5'); g.addColorStop(0.75, '#8fa0b5'); g.addColorStop(1, '#49525f');
    c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x + 1, y + 2, r, 0, 7); c.fill(); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1; for (let k = 0; k < 3; k++) { const a = k * 1.05 + 0.3; c.beginPath(); c.moveTo(x - Math.cos(a) * r * 0.7, y - Math.sin(a) * r * 0.7); c.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); c.stroke(); }
  };
  for (const inset of [0.09, 0.15]) { let left = 0; const P = outline.map((p) => mix(p, tC, inset)); for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], d = Math.hypot(b.x - a.x, b.y - a.y); let t = left; for (; t < d; t += 17) gem(a.x + (b.x - a.x) * t / d, a.y + (b.y - a.y) * t / d, inset < 0.1 ? 5.5 : 4); left = t - d; } }
  for (let t = 0.12; t < 0.86; t += 0.05) gem(peak.x + (chin.x - peak.x) * t, peak.y + (chin.y - peak.y) * t, 5.5);
  for (let y = peak.y + 40; y < chin.y; y += 40) for (let x = tC.x - 330; x < tC.x + 330; x += 44) gem(x + ((y / 40 | 0) % 2) * 22 + (R() - 0.5) * 4, y + (R() - 0.5) * 4, 3.4);
}

const PAINT = { beard: paintBeard, mask: paintMask };
const SHADE = { beard: 0.75, mask: 0.7 };
const BLUR = { beard: 0.02, mask: 0.085 }; // 밑 얼굴 밝기를 얼마나 넓게 볼지(얼굴 폭 = 1): 마스크에 입술·콧구멍이 비치지 않게
const painted = {}; let makeup = null;
const texKey = (f) => (STYLES[f] ? f + styleOf(f) : f);
const texOf = (f) => (painted[texKey(f)] ||= PAINT[f](STYLES[f] ? styleOf(f) : 0));

// ── 타이머(Worker: 숨긴 탭에서도 30Hz) ──
function ticker(fn) {
  try {
    const w = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${MOBILE ? 42 : 33})`], { type: 'text/javascript' })));
    w.onmessage = fn; return () => w.terminate();
  } catch { const id = setInterval(fn, MOBILE ? 42 : 33); return () => clearInterval(id); }
}
const HOLD_MS = 130; // 한 장을 이보다 오래 붙들고 있지 않음(모델 준비·잠깐 느려질 때 영상이 멈추지 않게)
const GLUE_MS = 60; // 얼굴 찾기가 이보다 빠르면 찾은 장에 그대로 그림(필터가 딱 붙음), 느리면 새 장에 내다본 자리로
const ALPHA_ONE = new Float32Array(NT * 4).fill(1);
const FACE = new Set(['shades', 'swap', 'beard', 'mask']);
const L3 = (a, o = 0) => 0.299 * a[o] + 0.587 * a[o + 1] + 0.114 * a[o + 2];

// 원래 캠 스트림 → 고친 스트림 { stream, stop }
export function wrap(raw) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = raw; v.play().catch(() => {});
  const out = document.createElement('canvas'), c = out.getContext('2d');
  const glc = document.createElement('canvas'), G = makeGL(glc);
  const s0 = raw.getVideoTracks()[0]?.getSettings?.() || {};
  let W = 0, H = 0, lastT = -1, nextAt = 0, dead = false, n = 0;
  // 내 얼굴: lm = 거른 점(그린 장 기준), lmT = 그 장을 찍은 때, vel = 점마다 빠르기(px 아님, 0~1/ms)
  let lm = null, lmT = 0, seenAt = -1e9, vel = null, glue = true, held = null, wasF = '';
  let myCol = null, refL = 0.5, lightX = 0, tint = [0.12, 0.1, 0.09];
  const pos = new Float32Array(NT * 3); let rk = 0; // rk = 보정이 켜진 정도(얼굴을 놓치거나 찾을 때 부드럽게)
  // 얼굴 바꾸기 상대: fv 영상 → fp(찾는 중인 장) → fc(마지막 좋은 장)
  const fv = document.createElement('video'); fv.muted = true; fv.playsInline = true; fv.autoplay = true; offscreen.add(fv); // 친구 영상을 받고 있다고 알림(call.js viewTick)
  let fc = canvas(1, 1), fp = canvas(1, 1), fStream = null, fOk = false, fFace = [0, 0, 1], fGoodAt = 0, fAt = 0, fCol = null, fKey = 0, fT = -1;
  const fUV = new Float32Array(NT * 2), swapA = new Float32Array(NT * 4); let gain = null, aKey = 0, fSee = null;
  // 머리 염색: 머리카락 확률 지도(부드럽게 이어 붙임)
  let hy0 = 0, hy1 = 1; // 머리카락 위·아래 끝(그라디언트 자리)
  let hm = null, hmNew = false, hmW = 0, hmH = 0, hAt = 0, hBusy = false, hSeen = 0;
  const size = () => {
    const vw = v.videoWidth || s0.width || 640, vh = v.videoHeight || s0.height || 480, k = Math.min(1, MAXPX / Math.max(vw, vh));
    const w = Math.round(vw * k), h = Math.round(vh * k);
    if (w !== W || h !== H) { W = out.width = glc.width = w; H = out.height = glc.height = h; }
  };
  size(); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const stream = out.captureStream(); // 그릴 때마다 바로 내보냄
  const detectHair = () => {
    if (hBusy || performance.now() < hAt) return;
    hBusy = true;
    segmenter().then((S) => {
      const t0 = performance.now(), r = S.segmentForVideo(v, t0), ms = r.confidenceMasks, mk = ms && ms[ms.length - 1];
      if (mk) {
        const a = mk.getAsFloat32Array(), w = mk.width, h = mk.height;
        if (!hm || hm.length !== w * h) { hm = new Uint8Array(w * h); hmW = w; hmH = h; }
        for (let i = 0; i < a.length; i++) hm[i] = (hm[i] * 0.35 + a[i] * 255 * 0.65) | 0;
        let y0 = -1, y1 = 0; for (let y = 0; y < h; y += 4) { let c = 0; for (let x = 0; x < w; x += 4) if (hm[y * w + x] > 140) c++; if (c > w / 80) { if (y0 < 0) y0 = y; y1 = y; } }
        if (y0 >= 0) { hy0 += (y0 / h - hy0) * 0.2; hy1 += (y1 / h - hy1) * 0.2; }
        hmNew = true; hSeen = Date.now();
      }
      if (ms) for (const m of ms) m.close?.();
      hAt = performance.now() + Math.max(33, (performance.now() - t0) * 1.5);
    }).catch(() => {}).finally(() => { hBusy = false; });
  };
  // ── 친구 얼굴: 정면에 가깝고 눈을 뜨고 입을 다문 장만 받아 둠(나쁜 장이면 마지막 좋은 장을 그대로) ──
  const at3 = (q, w, h) => (i) => ({ x: q[3 * i] * w, y: h - q[3 * i + 1] * h, z: -q[3 * i + 2] * w });
  const detectFriend = () => {
    const st = swapSrc();
    if (st !== fStream) { fStream = st; fOk = false; fCol = null; gain = null; fv.srcObject = st || null; if (st) fv.play().catch(() => {}); }
    const F = finder(1); F.tick();
    if (!st || F.busy || !F.ready || fv.readyState < 2 || performance.now() < fAt || fv.currentTime === fT) return;
    const vw = fv.videoWidth, vh = fv.videoHeight; if (!vw) return;
    fT = fv.currentTime;
    const k = Math.min(1, 720 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
    if (fp.width !== w || fp.height !== h) { fp.width = w; fp.height = h; }
    fp.getContext('2d').drawImage(fv, 0, 0, w, h);
    const p = F.find(fp, w, h, true); if (!p) return;
    p.then((r) => {
      const now = performance.now(); fAt = now + Math.max(MOBILE ? 80 : 40, F.ms * 1.5);
      if (dead || st !== fStream || !r || !r.lm || !r.col) return;
      const q = r.lm, P = at3(q, w, h), d = (a, b) => { const x = P(a), y = P(b); return Math.hypot(x.x - y.x, x.y - y.y, x.z - y.z); };
      const R = poseOf(P).R, front = R[8], eye = Math.min(d(159, 145) / d(33, 133), d(386, 374) / d(362, 263)), mouth = d(13, 14) / d(78, 308);
      const good = front > 0.88 && eye > 0.16 && mouth < 0.22;
      if (fOk && !good && (front < 0.7 || now - fGoodAt < 2500)) return;
      if (good) fGoodAt = now;
      [fc, fp] = [fp, fc]; fOk = true; fKey++; fFace = [R[6], R[7], R[8]];
      for (let i = 0; i < NV; i++) { fUV[2 * i] = q[3 * i]; fUV[2 * i + 1] = q[3 * i + 1]; }
      fSee = seenOf(fUV, w, h);
      fCol = fCol ? fCol.map((x, i) => x + (r.col[i] - x) * 0.5) : r.col;
    });
  };
  // 얼굴 바꾸기 색: 살갗 점마다 나 ÷ 친구 비율(로그). 색(피부 톤)은 얼굴 전체를 거의 하나로, 밝기(빛)는 자리마다 다르게.
  // 옆으로 돌아간 점(배경이 섞임)과 튀는 점(앞머리·그늘)은 뺀다
  const facing = (F, i) => { const x = Math.max(-0.95, Math.min(0.95, (UV[2 * SKIN[i]] - 0.5) * 2.1)); return smooth(0.12, 0.5, x * F[0] + Math.sqrt(1 - x * x) * F[2]); };
  const matchSwap = () => {
    const lg = new Float32Array(NK * 3), ll = new Float32Array(NK), wt = new Float32Array(NK), see = new Float32Array(NK), P = at3(lm, W, H), Rm = poseOf(P).R, Fm = [Rm[6], Rm[7], Rm[8]];
    for (let i = 0; i < NK; i++) {
      const j = 3 * i; see[i] = Math.min(facing(Fm, i), facing(fFace, i));
      ll[i] = Math.log((L3(myCol, j) + 0.03) / (L3(fCol, j) + 0.03)); for (let k = 0; k < 3; k++) lg[j + k] = Math.log((myCol[j + k] + 0.03) / (fCol[j + k] + 0.03)) - ll[i];
    }
    const med = (get) => { const a = []; for (let i = 0; i < NK; i++) if (see[i] > 0.4) a.push(get(i)); a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0; };
    const ml = med((i) => ll[i]), mc = [0, 1, 2].map((k) => med((i) => lg[3 * i + k]));
    for (let i = 0; i < NK; i++) { const d = Math.abs(ll[i] - ml) + Math.abs(lg[3 * i] - mc[0]) + Math.abs(lg[3 * i + 2] - mc[2]); wt[i] = see[i] * Math.exp(-(d * d) / (2 * (i < FOREHEAD ? 0.35 : 0.5) ** 2)) + 0.003; }
    const e = gain ? 0.35 : 1; gain ||= new Float32Array(NV * 4);
    for (let i = 0; i < NV; i++) {
      let s = 0, sw = 0, l = 0; const q = [0, 0, 0], o = i * NK, j = 4 * i;
      for (let k = 0; k < NK; k++) { const u = SPREAD[o + k], w = u * wt[k]; s += u * (0.05 + see[k]); sw += w; l += w * ll[k]; for (let c = 0; c < 3; c++) q[c] += w * lg[3 * k + c]; }
      const g = l / sw, a = 1 - IS_TOP[i] * (1 - smooth(0.2, 0.55, sw / s));
      for (let k = 0; k < 3; k++) gain[j + k] += (Math.max(-1.4, Math.min(1.4, g + mc[k] + (q[k] / sw - mc[k]) * 0.6)) / 1.5 - gain[j + k]) * e;
      gain[j + 3] += (a - gain[j + 3]) * e;
      swapA[j] = gain[j]; swapA[j + 1] = gain[j + 1]; swapA[j + 2] = gain[j + 2]; swapA[j + 3] = gain[j + 3] * A_SWAP[i] * fSee[i];
    }
    aKey++;
  };
  // 찾은 결과 받기: 점을 거르고 빠르기·색을 갱신
  const take = (r, t) => {
    if (!r || !r.lm) return;
    const old = performance.now() - seenAt < 400 + finder(0).ms * 2 ? lm : null, dt = t - lmT; lm = filterLm(old, r.lm, W, H);
    if (old && dt > 5 && dt < 300) { vel ||= new Float32Array(lm.length); for (let i = 0; i < lm.length; i++) vel[i] = vel[i] * 0.35 + (lm[i] - old[i]) / dt * 0.65; } else vel = null;
    lmT = t; seenAt = performance.now();
    if (r.col) {
      const first = !myCol; myCol = first ? r.col : myCol.map((x, i) => x + (r.col[i] - x) * 0.3);
      let l = 0; for (let i = FOREHEAD; i < NK; i++) l += L3(myCol, 3 * i); refL = l / (NK - FOREHEAD);
      // 왼쪽·오른쪽 볼 밝기 차이로 빛이 오는 쪽(선글라스 반사)
      let lo = 0, hi = 0; for (let i = FOREHEAD; i < NK; i++) { const u = UV[2 * SKIN[i]] - 0.5, y = L3(myCol, 3 * i); if (u > 0) hi += y * u; else lo -= y * u; } lightX += (Math.max(-1, Math.min(1, (hi - lo) / (hi + lo + 1e-3) * 4)) - lightX) * (first ? 1 : 0.2);
      // 수염 색 = 눈썹 색(밝기는 살갗의 절반을 넘지 않게, 색기는 반쯤만)
      const o = NK * 3, bl = Math.max(0.02, L3(myCol, o)), k = Math.max(0.05, Math.min(0.32, bl * 0.75, refL * 0.5)); tint = [0, 1, 2].map((q) => k * (0.45 + 0.55 * Math.min(1.8, myCol[o + q] / bl)));
      if (FX.f === 'swap' && fCol) matchSwap();
    }
  };
  // 얼굴 점 → 화면 px(pos), 둘레 고리
  const rings = () => {
    const C = cenOf((i) => ({ x: pos[3 * i], y: pos[3 * i + 1] })), back = Math.hypot(pos[1362] - pos[702], pos[1363] - pos[703]) * 0.16;
    for (let r = 1; r <= RINGS; r++) for (let j = 0; j < NO; j++) { const o = 3 * OVAL[j], e = 1 + EXT[j] * r / RINGS, q = 3 * ringIdx(r, j); pos[q] = C.x + (pos[o] - C.x) * e; pos[q + 1] = C.y + (pos[o + 1] - C.y) * e; pos[q + 2] = pos[o + 2] - back * r; }
    return back;
  };
  const place = (ahead) => {
    const k = vel ? Math.max(0, Math.min(140, ahead)) * 0.85 : 0;
    for (let i = 0; i < NV; i++) for (let a = 0; a < 3; a++) { const j = 3 * i + a; pos[j] = (lm[j] + (k ? vel[j] * k : 0)) * (a === 1 ? H : a ? -W : W); }
    rings();
  };
  // 올려 둔 장(tCam)에 그리기. ahead = 점을 얼마나 앞으로 내다볼지(ms)
  const render = (ahead) => {
    const f = FX.f, got = lm && performance.now() - seenAt < 350 + finder(0).ms * 2.5, seen = FACE.has(f) && got, rt = retouch(), dye = f === 'hair' && hm && Date.now() - hSeen < 800;
    rk = rt && lm ? Math.max(0, Math.min(1, rk + (got ? 0.2 : -0.12))) : 0;
    if (rk > 0) {
      place(ahead);
      const P = (i) => ({ x: pos[3 * i], y: pos[3 * i + 1] }), R = poseOf((i) => ({ x: pos[3 * i], y: H - pos[3 * i + 1], z: pos[3 * i + 2] })).R, w = warpOf(P, FX.rt, R[8], rk);
      if (G.retouch(W, H, pos, w, ['blush', 'lip', 'dark'].map((k) => FX.rt[k] / 100 * rk), makeup ||= paintMakeup(tp, TS), Math.hypot(pos[1362] - pos[702], pos[1363] - pos[703]) * 0.05)) {
        for (let i = 0; i < NV; i++) { const q = moveTo(w, pos[3 * i], pos[3 * i + 1]); pos[3 * i] = q[0]; pos[3 * i + 1] = q[1]; } // 필터는 바뀐 얼굴 위에
      }
    }
    G.base(W, H, FX.skin);
    if (dye) { G.dye(W, H, hmNew ? hm : null, hmW, hmH, HAIR[styleOf('hair')], hy0, hy1); hmNew = false; }
    if (seen && (f !== 'swap' || (fOk && gain))) {
      if (!(rk > 0)) place(ahead);
      const back = rings();
      if (f === 'swap') G.mesh(W, H, pos, { ov: fc, ovKey: 'f' + fKey, uv: fUV, uvKey: 'f' + fKey, alpha: swapA, aKey: 's' + aKey, mode: 2, face: true });
      else if (f !== 'shades') G.mesh(W, H, pos, { ov: texOf(f), ovKey: texKey(f), mip: true, uv: UV_PAINT, uvKey: 'paint', alpha: ALPHA_ONE, aKey: 'one', mode: f === 'beard' ? 1 : 0, shade: SHADE[f], refL, tint, rad: BLUR[f] * back / 0.16 });
      else {
        const P = (i) => ({ x: pos[3 * i], y: H - pos[3 * i + 1], z: pos[3 * i + 2] }), T = poseOf(P), R = T.R, D = T.s * 58;
        // 눈·코다리 둘레가 딱 맞게 자리를 고치고, 관자놀이 사이 폭에 맞춰 안경 폭을 조금 늘이거나 줄임
        let dx = 0, dy = 0; const A = [[168, 0, 3.27, 5.24], [33, -4.45, 2.66, 3.17], [263, 4.45, 2.66, 3.17], [6, 0, 2.47, 5.79]];
        for (const [i, x, y, z] of A) { const q = [0, 1, 2].map((a) => T.s * (R[3 * a] * x + R[3 * a + 1] * y + R[3 * a + 2] * z)), g = D / (D - q[2]), p = P(i); dx += (p.x - (q[0] * g + T.t[0])) / 4; dy += (p.y - (q[1] * g + T.t[1])) / 4; }
        const a = P(127), b = P(356), wide = (R[0] * (b.x - a.x) + R[3] * (b.y - a.y) + R[6] * (b.z - a.z)) / T.s / 15.48;
        G.shades(W, H, pos, T, [Math.max(0.92, Math.min(1.12, wide)), dx, dy], Math.max(0.12, Math.min(1.5, (refL / 0.62) ** 2.2)), lightX, SHADES[styleOf('shades')]);
      }
    }
    c.drawImage(glc, 0, 0, W, H);
  };
  const needFace = () => FACE.has(FX.f) || retouch();
  const frame = () => {
    // 새 장이 왔을 때만. 느린 기기에서 그리는 데 오래 걸리면 그만큼 건너뛰어 화면(main thread)이 멈추지 않게
    const t0 = performance.now(), f = FX.f;
    if (dead || t0 < nextAt || v.readyState < 2 || v.currentTime === lastT) return;
    if (f !== wasF) { wasF = f; if (!needFace()) lm = null; }
    if (!G) { lastT = v.currentTime; size(); c.drawImage(v, 0, 0, W, H); return; }
    const cost = () => { const d = performance.now() - t0; nextAt = t0 + Math.max(0, d * 2.5 - 33); };
    if (f === 'hair') detectHair(); else if (f === 'swap') detectFriend();
    const F = needFace() ? finder(0) : null;
    if (F) { F.tick(); if (F.ms > GLUE_MS) glue = false; else if (F.ms < GLUE_MS * 0.7) glue = true; }
    if (held && !held.late) { if (t0 - held.t < HOLD_MS) return; held.late = true; } // 앞 장을 찾는 중: 끝나는 대로 가장 새 장을 이어서
    if (F && F.ready && glue && !F.busy) {
      lastT = v.currentTime; size(); G.upload(v); n++; const h = held = { t: t0, late: false };
      const p = F.find(v, v.videoWidth, v.videoHeight, n % 3 === 1);
      if (!p) { held = null; render(0); cost(); return; }
      p.then((r) => { if (held === h) held = null; if (dead) return; take(r, t0); if (!h.late) render(0); frame(); });
      cost(); return;
    }
    lastT = v.currentTime; size(); G.upload(v); n++;
    if (F && F.ready && !F.busy) { const p = F.find(v, v.videoWidth, v.videoHeight, true); if (p) p.then((r) => { if (!dead) take(r, t0); }); }
    render(t0 - lmT); cost();
  };
  const stopT = ticker(frame);
  // 새 장이 오는 순간 바로(타이머보다 최대 33ms 빠름). 숨긴 탭에서는 안 불리므로 위 타이머가 대신함
  const onF = () => { if (dead) return; v.requestVideoFrameCallback(onF); frame(); };
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(onF);
  return { stream, stop() { dead = true; stopT(); stream.getTracks().forEach((t) => t.stop()); v.srcObject = null; fv.srcObject = null; offscreen.delete(fv); } };
}
// 필터를 고르면 모델을 미리 받아 둔다(얼굴 바꾸기는 친구 얼굴용도 하나 더)
export const preload = (f) => { if (f === 'hair') { segmenter().catch(() => {}); return; } finder(0); if (f === 'swap') finder(1); if (PAINT[f]) setTimeout(() => texOf(f), 0); };
