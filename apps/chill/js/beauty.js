// 캠 보정·필터: 내 캠을 고쳐 그린 영상을 모두에게 보낸다(내 칸도 같은 영상).
// 피부 0~3: WebGL 셰이더(피부색 범위 안에서만 결을 살린 블러 + 살짝 밝게). 0 이고 필터도 없으면 원래 캠 그대로.
// 필터: MediaPipe Face Landmarker(처음 쓸 때 CDN 에서)로 얼굴 점 468개를 찾고,
//  - 머리는 MediaPipe 머리카락 분할 모델로 찾은 내 머리카락만 염색한다(밝기·결은 그대로).
//  - 수염·마스크는 표준 얼굴 UV(facemesh.js) 위에 한 번 그려 둔 텍스처를 얼굴 메시(+ 얼굴 둘레로 늘린 고리)에 입혀
//    얼굴을 따라 휘고, 밑에 있는 내 얼굴 밝기로 명암을 준다.
//  - 선글라스는 얼굴 점 3D(x,y,z)로 머리 방향을 구해 원근이 있는 안경을 그린다.
//  - 얼굴 바꾸기는 통화 중 캠을 켠 친구 한 명(무작위)의 얼굴을 따로 찾아 그 얼굴 텍스처를 내 얼굴 메시에 입히고 색을 맞춘다.
// 그리기는 작은 Worker 타이머(30Hz)로 돌려 다른 탭에 가 있어도 멈추지 않는다. 설정은 localStorage 'chill.fx'.
import { UV, TRI } from './facemesh.js';
import { offscreen } from './call.js';

const MOBILE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const KEY = 'chill.fx';
export const FILTERS = ['shades', 'swap', 'beard', 'mask', 'hair', 'none'];
export const FX = (() => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { skin: Math.max(0, Math.min(3, v.skin | 0)), f: FILTERS.includes(v.f) ? v.f : 'none', hc: Math.abs(v.hc | 0) % 5 }; } catch { return { skin: 0, f: 'none', hc: 0 }; } })();
const subs = new Set();
export const onFx = (fn) => subs.add(fn);
export function setFx(o) { Object.assign(FX, o); try { localStorage.setItem(KEY, JSON.stringify(FX)); } catch {} for (const fn of subs) fn(FX); }
// 머리 염색 색(카드를 다시 누르면 다음 색)
export const HAIR = [['핑크', [1, 0.42, 0.68]], ['금발', [1, 0.8, 0.45]], ['애쉬', [0.7, 0.78, 0.9]], ['블루', [0.32, 0.55, 1]], ['레드', [1, 0.24, 0.18]]];
export const active = () => FX.skin > 0 || FX.f !== 'none';
// 얼굴 바꾸기 상대: () => MediaStream | null (fxui 가 무작위로 골라 줌)
let swapSrc = () => null;
export const setSwapSource = (fn) => { swapSrc = fn; };

// ── 얼굴 점(MediaPipe) ──
const VER = '1.3.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const M_FACE = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let visP = null;
const visP_ = () => (visP ||= (async () => { const V = await import(`${CDN}/vision_bundle.mjs`); return { V, fs: await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`) }; })().catch((e) => { visP = null; throw e; }));
async function makeLM() {
  const { V, fs } = await visP_();
  const make = (delegate) => V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_FACE, delegate }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  try { return await make('GPU'); } catch { return await make('CPU'); }
}
const M_HAIR = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite';
let segP = null;
const segmenter = () => (segP ||= (async () => {
  const { V, fs } = await visP_();
  const make = (delegate) => V.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: M_HAIR, delegate }, runningMode: 'VIDEO', outputCategoryMask: false, outputConfidenceMasks: true });
  try { return await make('GPU'); } catch { return await make('CPU'); }
})().catch((e) => { segP = null; throw e; }));
// 표정 따라하기: 표정 점수(blendshape 52개)를 내는 Landmarker(필터와 따로)
let bsP = null;
export const faceScorer = () => (bsP ||= (async () => {
  const { V, fs } = await visP_();
  const make = (delegate) => V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_FACE, delegate }, runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.4, minTrackingConfidence: 0.4 });
  try { return await make('GPU'); } catch { return await make('CPU'); }
})().catch((e) => { bsP = null; throw e; }));
const lms = [null, null]; // 0 = 내 얼굴, 1 = 친구 얼굴(따로 추적해야 VIDEO 모드가 안 섞임)
const landmarker = (k = 0) => (lms[k] ||= makeLM().catch((e) => { lms[k] = null; throw e; }));

// ── 얼굴 메시: 점 468 + 얼굴 둘레(OVAL)를 바깥으로 늘린 고리 3겹(머리·마스크 아래·귀걸이 자리) ──
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const INNER_LIPS = new Set([78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]);
const NV = 468, NO = OVAL.length, RINGS = 3, NT = NV + NO * RINGS;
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
// 얼굴 바꾸기: 둘레로 갈수록 투명하게(얼굴 윤곽에서 0)
const A_SWAP = (() => {
  const a = new Float32Array(NT), poly = OVAL.map(U);
  const segD = (p, s, t) => { const dx = t.x - s.x, dy = t.y - s.y, l = dx * dx + dy * dy, u = Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / l)); return Math.hypot(p.x - s.x - dx * u, p.y - s.y - dy * u); };
  for (let i = 0; i < NV; i++) { let d = 1; const p = U(i); for (let j = 0; j < NO; j++) d = Math.min(d, segD(p, poly[j], poly[(j + 1) % NO])); const t = Math.max(0, Math.min(1, (d - 0.01) / 0.11)); a[i] = t * t * (3 - 2 * t); }
  return a;
})();

// ── WebGL ──
const VS_Q = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FS_COPY = 'precision mediump float;uniform sampler2D t;varying vec2 uv;void main(){gl_FragColor=vec4(texture2D(t,uv).rgb,1.);}';
const FS_SKIN = `precision mediump float;uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 uv;
void main(){vec3 c=texture2D(t,uv).rgb;vec3 s=c;float w=1.;
for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 o=vec2(float(i),float(j));vec3 q=texture2D(t,uv+o*px*(1.4+k*1.3)).rgb;vec3 d=q-c;float g=exp(-dot(d,d)*28.-dot(o,o)*.15);s+=q*g;w+=g;}
vec3 b=s/w;float Y=dot(c,vec3(.299,.587,.114));float cb=(c.b-Y)*.564+.5,cr=(c.r-Y)*.713+.5;
float m=smoothstep(.5,.535,cr)*(1.-smoothstep(.66,.7,cr))*smoothstep(.29,.33,cb)*(1.-smoothstep(.51,.55,cb))*smoothstep(.12,.25,Y);
float a=clamp(k*.33,0.,1.)*m;vec3 o2=mix(c,b,a);o2+=vec3(.035,.03,.03)*a;gl_FragColor=vec4(o2,1.);}`;
const FS_DYE = `precision mediump float;uniform sampler2D t;uniform sampler2D m;uniform vec3 dye;varying vec2 uv;
void main(){vec3 c=texture2D(t,uv).rgb;float L=dot(c,vec3(.299,.587,.114));float a=smoothstep(.3,.8,texture2D(m,uv).r);
vec3 o=dye*(.22+1.55*L)+vec3(max(0.,L-.45))*.7;gl_FragColor=vec4(clamp(o,0.,1.),a*.88);}`;
const VS_M = 'attribute vec2 p;attribute vec2 t;attribute float a;uniform vec2 res;varying vec2 vt;varying float va;varying vec2 vs;void main(){vt=t;va=a;vs=p/res;gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.);}';
const FS_M = `precision mediump float;uniform sampler2D tex;uniform sampler2D base;uniform vec2 px;uniform float mode;uniform float shade;uniform float refL;uniform vec3 gain;uniform vec2 rS;uniform vec2 rF;
varying vec2 vt;varying float va;varying vec2 vs;
vec3 blur(sampler2D s,vec2 p,vec2 r){vec3 a=texture2D(s,p).rgb;for(int i=0;i<10;i++){float t=float(i)*.6283;vec2 d=vec2(cos(t),sin(t));a+=texture2D(s,p+d*r).rgb+texture2D(s,p+vec2(cos(t+.314),sin(t+.314))*r*.66).rgb+texture2D(s,p+d*r*.33).rgb;}return a/31.;}
float lum(vec2 q){return dot(texture2D(base,q).rgb,vec3(.299,.587,.114));}
void main(){vec4 c=texture2D(tex,vt);
if(mode>.5){vec3 hi=c.rgb-blur(tex,vt,rF);float hl=dot(hi,vec3(.299,.587,.114));vec3 o=mix(c.rgb*gain,blur(base,vs,rS)+vec3(hl)*1.25+(hi-vec3(hl))*.35,.92);gl_FragColor=vec4(clamp(o,0.,1.),va);return;}
float L=(lum(vs+px*vec2(6.,0.))+lum(vs-px*vec2(6.,0.))+lum(vs+px*vec2(0.,6.))+lum(vs-px*vec2(0.,6.)))*.25;
float s=clamp(L/max(refL,.05),.45,1.5);gl_FragColor=vec4(c.rgb*mix(1.,s,shade),c.a*va);}`;
function makeGL(cv) {
  const gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false, alpha: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null; };
  const pSkin = prog(VS_Q, FS_SKIN), pCopy = prog(VS_Q, FS_COPY), pMesh = prog(VS_M, FS_M), pDye = prog(VS_Q, FS_DYE);
  if (!pSkin || !pCopy || !pMesh || !pDye) return null;
  const buf = (target, data, usage) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; };
  const bQuad = buf(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const bPos = buf(gl.ARRAY_BUFFER, new Float32Array(NT * 2), gl.DYNAMIC_DRAW), bUV = buf(gl.ARRAY_BUFFER, new Float32Array(NT * 2), gl.DYNAMIC_DRAW), bA = buf(gl.ARRAY_BUFFER, new Float32Array(NT), gl.DYNAMIC_DRAW);
  const iAll = buf(gl.ELEMENT_ARRAY_BUFFER, IDX_ALL, gl.STATIC_DRAW), iFace = buf(gl.ELEMENT_ARRAY_BUFFER, IDX_FACE, gl.STATIC_DRAW);
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const tCam = texture(), tOv = texture(), tMask = texture();
  const loc = (p, n) => gl.getAttribLocation(p, n), uni = (p, n) => gl.getUniformLocation(p, n);
  const attr = (b, l, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); };
  const off = () => { for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i); };
  const M = { p: loc(pMesh, 'p'), t: loc(pMesh, 't'), a: loc(pMesh, 'a'), res: uni(pMesh, 'res'), px: uni(pMesh, 'px'), mode: uni(pMesh, 'mode'), shade: uni(pMesh, 'shade'), refL: uni(pMesh, 'refL'), gain: uni(pMesh, 'gain'), rS: uni(pMesh, 'rS'), rF: uni(pMesh, 'rF'), tex: uni(pMesh, 'tex'), base: uni(pMesh, 'base') };
  let ovKey = null, uvKey = null, aKey = null;
  return {
    // 캠 한 장 + 피부 보정
    base(src, w, h, k) {
      gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
      const p = k > 0 ? pSkin : pCopy; gl.useProgram(p); off(); attr(bQuad, loc(p, 'p'), 2);
      gl.uniform1i(uni(p, 't'), 0);
      if (k > 0) { gl.uniform2f(uni(p, 'px'), 1 / w, 1 / h); gl.uniform1f(uni(p, 'k'), k); }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // 머리 염색: mask = 머리카락 확률(0~255, mw×mh)
    dye(w, h, mask, mw, mh, col) {
      gl.useProgram(pDye); off(); attr(bQuad, loc(pDye, 'p'), 2);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tMask);
      if (mask) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, mw, mh, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam);
      gl.uniform1i(uni(pDye, 't'), 0); gl.uniform1i(uni(pDye, 'm'), 2); gl.uniform3f(uni(pDye, 'dye'), col[0], col[1], col[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // 얼굴 메시에 텍스처 입히기. ov 는 key 가 바뀔 때만 올림
    mesh(w, h, pos, { ov, ovKey: ok, uv, uvKey: uk, alpha, aKey: ak, swap, shade = 0.7, refL = 0.5, gain = [1, 1, 1], rS = [0, 0], rF = [0, 0], face }) {
      gl.useProgram(pMesh); off();
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tOv);
      if (ok !== ovKey) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ov); ovKey = ok; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tCam);
      gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos); attr(bPos, M.p, 2);
      if (uk !== uvKey) { gl.bindBuffer(gl.ARRAY_BUFFER, bUV); gl.bufferSubData(gl.ARRAY_BUFFER, 0, uv); uvKey = uk; } attr(bUV, M.t, 2);
      if (ak !== aKey) { gl.bindBuffer(gl.ARRAY_BUFFER, bA); gl.bufferSubData(gl.ARRAY_BUFFER, 0, alpha); aKey = ak; } attr(bA, M.a, 1);
      gl.uniform2f(M.res, w, h); gl.uniform2f(M.px, 1 / w, 1 / h); gl.uniform1f(M.mode, swap ? 1 : 0); gl.uniform1f(M.shade, shade); gl.uniform1f(M.refL, refL); gl.uniform3f(M.gain, gain[0], gain[1], gain[2]); gl.uniform2f(M.rS, rS[0], rS[1]); gl.uniform2f(M.rF, rF[0], rF[1]);
      gl.uniform1i(M.tex, 1); gl.uniform1i(M.base, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, face ? iFace : iAll);
      gl.drawElements(gl.TRIANGLES, (face ? IDX_FACE : IDX_ALL).length, gl.UNSIGNED_SHORT, 0);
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
// 털 한 가닥: 끝으로 갈수록 가늘게(조각 셋)
function strand(c, a, ctl, b, w, col) {
  c.strokeStyle = col; c.lineCap = 'round';
  let prev = a;
  for (let k = 1; k <= 3; k++) {
    const t = k / 3, u = 1 - t, p = { x: u * u * a.x + 2 * u * t * ctl.x + t * t * b.x, y: u * u * a.y + 2 * u * t * ctl.y + t * t * b.y };
    c.lineWidth = Math.max(0.6, w * (1.15 - t * 0.75)); c.beginPath(); c.moveTo(prev.x, prev.y); c.lineTo(p.x, p.y); c.stroke(); prev = p;
  }
}
const along = (arr, u) => { const f = u * (arr.length - 1), i = Math.min(arr.length - 2, f | 0); return mix(arr[i], arr[i + 1], f - i); };

function paintBeard() {
  const R = rng(7), m = canvas(), mc = m.getContext('2d');
  // 위 경계: 구레나룻 → 광대 아래 → 입꼬리 옆 → 콧수염(코 밑) → 반대쪽
  const upper = [
    th(7, 0.02), mix(tp(356), tp(425), 0.42), mix(tp(425), tp(291), 0.5), mix(tp(327), tp(291), 0.55), mix(tp(2), tp(0), 0.28),
    mix(tp(98), tp(61), 0.55), mix(tp(205), tp(61), 0.5), mix(tp(127), tp(205), 0.42), th(29, 0.02),
  ];
  const lower = []; for (let j = 28; j >= 8; j--) lower.push(th(j, 0.055 + 0.03 * Math.max(0, -COS[j])));
  mc.fillStyle = '#000'; mc.beginPath(); curve(mc, upper.concat(lower), true); mc.fill();
  mc.globalCompositeOperation = 'destination-out'; mc.beginPath(); curve(mc, OUTER_LIPS.map(tp), true); mc.fill();
  const mask = soft(m, 10), wide = soft(m, 40), wd = wide.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, TS, TS).data;
  const o = canvas(), c = o.getContext('2d');
  // 바탕 그늘: 가장자리로 갈수록 옅게(넓게 흐린 모양)
  c.fillStyle = 'rgba(20,13,9,.72)'; c.fillRect(0, 0, TS, TS); c.globalCompositeOperation = 'destination-in'; c.drawImage(wide, 0, 0); c.globalCompositeOperation = 'source-over';
  const mouth = mix(tp(13), tp(14), 0.5), up = mix(tp(2), tp(0), 0.5), cols = ['#070504', '#0f0a07', '#17100b', '#21160f', '#2e2016', '#3d2b1e'];
  for (let n = 0; n < 15000; n++) {
    const p = { x: R() * TS, y: R() * TS }, dens = wd[((p.y | 0) * TS + (p.x | 0)) * 4 + 3] / 255;
    if (R() > dens * dens * 1.3) continue; // 턱·입가는 빽빽, 볼 위로 갈수록 듬성
    const sx = p.x - mouth.x, len = 12 + R() * 16;
    let d = p.y < up.y + (mouth.y - up.y) * 0.6 ? { x: Math.sign(sx) || 1, y: 0.7 } : { x: sx / 240 + (R() - 0.5) * 0.5, y: 1 };
    const l = Math.hypot(d.x, d.y); d = { x: d.x / l, y: d.y / l };
    const b = { x: p.x + d.x * len, y: p.y + d.y * len }, ctl = { x: (p.x + b.x) / 2 + (R() - 0.5) * 6, y: (p.y + b.y) / 2 + (R() - 0.5) * 6 };
    c.globalAlpha = 0.45 + R() * 0.5; strand(c, p, ctl, b, 2.2 + R() * 1.8, cols[(R() * cols.length) | 0]);
  }
  // 몇 가닥은 밝게(빛 받은 털)
  for (let n = 0; n < 2500; n++) {
    const p = { x: R() * TS, y: R() * TS }, dens = wd[((p.y | 0) * TS + (p.x | 0)) * 4 + 3] / 255;
    if (R() > dens) continue;
    const b = { x: p.x + (R() - 0.5) * 10, y: p.y + 10 + R() * 12 };
    c.globalAlpha = 0.3 + R() * 0.3; strand(c, p, mix(p, b, 0.5), b, 1.6 + R() * 1.2, R() < 0.5 ? '#5a4232' : '#6d5240');
  }
  c.globalAlpha = 1; c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0);
  return o;
}

function paintMask() {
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
    for (const [w, col] of [[11, '#c9ced5'], [7, '#f3f4f6']]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(a.x, a.y); c.bezierCurveTo(q.x, q.y, q2.x, q2.y, b.x, b.y); c.stroke(); }
  }
  // 몸통: 흰 천 + 가운데로 밝게
  c.save(); shape(c);
  const g = c.createRadialGradient(peak.x, peak.y + 120, 30, peak.x, peak.y + 160, 420); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#f1f2f4'); g.addColorStop(1, '#dfe2e7');
  c.fillStyle = g; c.fill(); c.clip();
  // 천 결
  const R = rng(3); for (let n = 0; n < 9000; n++) { c.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.035)' : 'rgba(255,255,255,.5)'; c.fillRect(R() * TS, R() * TS, 1.5, 1.5); }
  // 가운데 세로 접힘(KF94 처럼): 한쪽은 그늘, 한쪽은 빛
  const chin = th(18, 0.1);
  for (const [dx, col, w] of [[-3, 'rgba(0,0,0,.13)', 5], [3, 'rgba(255,255,255,.9)', 3]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(peak.x + dx, peak.y); c.quadraticCurveTo(peak.x + dx, (peak.y + chin.y) / 2, chin.x + dx, chin.y); c.stroke(); }
  // 위 코 철사 자국
  c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 3; c.beginPath(); curve(c, top.slice(1, -1).map((p) => ({ x: p.x, y: p.y + 18 }))); c.stroke();
  // 테두리 박음질
  c.lineWidth = 22; c.strokeStyle = 'rgba(200,205,212,.65)'; shape(c); c.stroke();
  c.lineWidth = 2; c.setLineDash([6, 6]); c.strokeStyle = 'rgba(150,156,165,.55)'; c.beginPath(); curve(c, outline.map((p) => mix(p, tC, 0.03)), true); c.stroke();
  c.restore();
  return o;
}

const PAINT = { beard: paintBeard, mask: paintMask };
const SHADE = { beard: 0.3, mask: 0.9 };
const painted = {};
const texOf = (f) => (painted[f] ||= PAINT[f]());

// ── 선글라스(얼굴 점 3D 로 머리 방향 → 원근 있는 안경) ──
const v3 = { sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }), k: (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s }), dot: (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, len: (a) => Math.hypot(a.x, a.y, a.z), cross: (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }) };
v3.n = (a) => v3.k(a, 1 / (v3.len(a) || 1));
function drawShades(c, P3) {
  const Lc = P3(33), Rc = P3(263), O = P3(168), Nb = P3(2), s = v3.len(v3.sub(Rc, Lc));
  const rx = v3.n(v3.sub(Rc, Lc)); let dn = v3.sub(Nb, O); dn = v3.n(v3.sub(dn, v3.k(rx, v3.dot(dn, rx))));
  let fw = v3.cross(rx, dn); if (fw.z > 0) fw = v3.k(fw, -1);
  // 안경 좌표(눈꼬리 사이 = 1): x 오른쪽, y 아래, z 얼굴 앞으로
  const M = (x, y, z = 0.12) => { const p = v3.add(v3.add(v3.add(O, v3.k(rx, x * s)), v3.k(dn, y * s)), v3.k(fw, z * s)); return { x: p.x, y: p.y }; };
  const o0 = M(0, 0, 0), o1 = M(1, 0, 0), sp = Math.hypot(o1.x - o0.x, o1.y - o0.y);
  // 렌즈(웨이페어러): 위는 곧고 바깥 위 모서리가 살짝 올라감, 아래는 코 쪽으로 좁아짐. sd = 1 오른쪽, -1 왼쪽
  const LENS = [[0.1, -0.16], [0.42, -0.2], [0.73, -0.22], [0.77, -0.08], [0.72, 0.12], [0.58, 0.24], [0.38, 0.27], [0.2, 0.22], [0.1, 0.1], [0.08, -0.05]];
  const lens = (sd) => LENS.map(([x, y]) => M(sd * x, y + 0.04));
  const shape = (pts) => { c.beginPath(); curve(c, pts, true); };
  c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
  // 다리: 머리 옆이 보이는 쪽만(관자놀이 → 귀 뒤)
  for (const sd of [-1, 1]) {
    if (sd * rx.z > -0.06) continue;
    const a = M(sd * 0.74, -0.15), b = M(sd * 0.8, -0.13, -0.5), e = M(sd * 0.8, -0.06, -1.0);
    c.strokeStyle = '#111'; c.lineWidth = sp * 0.05; c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(b.x, b.y, e.x, e.y); c.stroke();
  }
  // 얼굴에 지는 그림자
  c.fillStyle = 'rgba(0,0,0,.18)';
  for (const sd of [-1, 1]) { shape(LENS.map(([x, y]) => M(sd * x, y + 0.1, 0))); c.fill(); }
  // 렌즈 유리: 위가 짙고 아래로 갈수록 조금 비침(눈이 살짝 비치게)
  for (const sd of [-1, 1]) {
    const pts = lens(sd), top = M(sd * 0.4, -0.2), bot = M(sd * 0.4, 0.28);
    const g = c.createLinearGradient(top.x, top.y, bot.x, bot.y);
    g.addColorStop(0, 'rgba(10,11,13,.96)'); g.addColorStop(0.5, 'rgba(22,26,30,.9)'); g.addColorStop(1, 'rgba(55,62,68,.82)');
    c.save(); shape(pts); c.fillStyle = g; c.fill(); c.clip();
    // 비친 하늘 한 줄(대각선, 흐리게)
    const p0 = M(sd * 0.25, -0.3), p1 = M(sd * 0.52, -0.3), p2 = M(sd * 0.36, 0.35), p3 = M(sd * 0.12, 0.35);
    const rg = c.createLinearGradient(p0.x, p0.y, p3.x, p3.y); rg.addColorStop(0, 'rgba(255,255,255,.16)'); rg.addColorStop(1, 'rgba(255,255,255,.02)');
    c.fillStyle = rg; c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y); c.closePath(); c.fill();
    c.restore();
  }
  // 테: 굵은 검은 뿔테 + 위쪽(눈썹 테)을 더 두껍게
  c.strokeStyle = '#0b0b0c';
  for (const sd of [-1, 1]) {
    const pts = lens(sd);
    c.lineWidth = sp * 0.06; shape(pts); c.stroke();
    c.lineWidth = sp * 0.085; c.beginPath(); curve(c, pts.slice(0, 4)); c.stroke();
  }
  // 브리지(코 위로 이어지는 다리)
  const b0 = M(-0.11, -0.1), bm = M(0, -0.15), b1 = M(0.11, -0.1);
  c.lineWidth = sp * 0.085; c.beginPath(); c.moveTo(b0.x, b0.y); c.quadraticCurveTo(bm.x, bm.y, b1.x, b1.y); c.stroke();
  // 테 윤기: 위쪽 가는 밝은 줄 + 바깥 위 모서리 은색 리벳
  c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = Math.max(1, sp * 0.012);
  for (const sd of [-1, 1]) {
    c.beginPath(); curve(c, LENS.slice(0, 3).map(([x, y]) => M(sd * x, y + 0.04 - 0.04))); c.stroke();
    const r = M(sd * 0.68, -0.16); c.fillStyle = '#c8ccd1'; c.beginPath(); c.arc(r.x, r.y, Math.max(1, sp * 0.013), 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

// ── 타이머(Worker: 숨긴 탭에서도 30Hz) ──
function ticker(fn) {
  try {
    const w = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${MOBILE ? 42 : 33})`], { type: 'text/javascript' })));
    w.onmessage = fn; return () => w.terminate();
  } catch { const id = setInterval(fn, MOBILE ? 42 : 33); return () => clearInterval(id); }
}
// 얼굴 가운데(볼·코) 평균 색: 4×4 로 줄여 읽음
const meanC = canvas(4), meanX = meanC.getContext('2d', { willReadFrequently: true });
function faceMean(src, lm, w, h) {
  const a = lm[234], b = lm[454], t = lm[168], d = lm[0];
  const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), sx = (x0 + (x1 - x0) * 0.28) * w, sw = (x1 - x0) * 0.44 * w, sy = t.y * h, sh = (d.y - t.y) * h;
  if (!(sw > 2 && sh > 2)) return null;
  try { meanX.drawImage(src, sx, sy, sw, sh, 0, 0, 4, 4); } catch { return null; }
  const px = meanX.getImageData(0, 0, 4, 4).data, m = [0, 0, 0];
  for (let i = 0; i < 64; i += 4) { m[0] += px[i]; m[1] += px[i + 1]; m[2] += px[i + 2]; }
  return m.map((v) => v / 16 / 255);
}
const smoothLm = (old, f) => (old && old.length === f.length ? f.map((q, i) => ({ x: old[i].x + (q.x - old[i].x) * 0.6, y: old[i].y + (q.y - old[i].y) * 0.6, z: old[i].z + (q.z - old[i].z) * 0.6 })) : f.map((q) => ({ x: q.x, y: q.y, z: q.z })));

// 원래 캠 스트림 → 고친 스트림 { stream, stop }
export function wrap(raw) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = raw; v.play().catch(() => {});
  const out = document.createElement('canvas'), c = out.getContext('2d');
  const glc = document.createElement('canvas'), G = makeGL(glc);
  const s0 = raw.getVideoTracks()[0]?.getSettings?.() || {};
  let W = 0, H = 0, lastT = -1, nextAt = 0, lm = null, lmAt = 0, busy = false, slow = 0, meAt = 0, n = 0, refL = 0.5, myMean = null;
  const pos = new Float32Array(NT * 2);
  // 얼굴 바꾸기 상대
  const fv = document.createElement('video'); fv.muted = true; fv.playsInline = true; fv.autoplay = true; offscreen.add(fv); // 친구 영상을 받고 있다고 알림(call.js viewTick)
  const fc = canvas(1, 1), fx = fc.getContext('2d', { willReadFrequently: true });
  let fStream = null, flAt = 0, fAt = 0, fFace = 1, fBusy = false, fMean = null, fKey = 0;
  const fUV = new Float32Array(NT * 2), gain = [1, 1, 1];
  // 머리 염색: 머리카락 확률 지도(부드럽게 이어 붙임)
  let hm = null, hmNew = false, hmW = 0, hmH = 0, hAt = 0, hBusy = false, hSeen = 0;
  const size = () => {
    const vw = v.videoWidth || s0.width || 640, vh = v.videoHeight || s0.height || 480, k = Math.min(1, (MOBILE ? 480 : 640) / Math.max(vw, vh));
    const w = Math.round(vw * k), h = Math.round(vh * k);
    if (w !== W || h !== H) { W = out.width = glc.width = w; H = out.height = glc.height = h; }
  };
  size(); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const stream = out.captureStream(MOBILE ? 24 : 30);
  const detectMe = () => {
    // 얼굴 찾기는 한 번 걸린 시간만큼 쉬었다가(느린 기기에서도 화면 스레드를 절반 넘게 쓰지 않게)
    if (busy || performance.now() < meAt) return;
    busy = true;
    landmarker(0).then((L) => {
      const t0 = performance.now(), r = L.detectForVideo(v, t0), f = r.faceLandmarks && r.faceLandmarks[0];
      const dt = performance.now() - t0; slow = slow * 0.8 + dt * 0.2; meAt = performance.now() + Math.max(0, slow * 1.2 - 20);
      if (!f) return;
      lm = smoothLm(lm, f); lmAt = Date.now();
      if (n % 10 === 0 || !myMean) { const m = faceMean(v, lm, v.videoWidth, v.videoHeight); if (m) { myMean = m; refL = 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]; } }
    }).catch(() => {}).finally(() => { busy = false; });
  };
  const detectHair = () => {
    if (hBusy || performance.now() < hAt) return;
    hBusy = true;
    segmenter().then((S) => {
      const t0 = performance.now(), r = S.segmentForVideo(v, t0), ms = r.confidenceMasks, mk = ms && ms[ms.length - 1];
      if (mk) {
        const a = mk.getAsFloat32Array(), w = mk.width, h = mk.height;
        if (!hm || hm.length !== w * h) { hm = new Uint8Array(w * h); hmW = w; hmH = h; }
        for (let i = 0; i < a.length; i++) hm[i] = (hm[i] * 0.35 + a[i] * 255 * 0.65) | 0;
        hmNew = true; hSeen = Date.now();
      }
      if (ms) for (const m of ms) m.close?.();
      hAt = performance.now() + Math.max(33, (performance.now() - t0) * 1.5);
    }).catch(() => {}).finally(() => { hBusy = false; });
  };
  const detectFriend = () => {
    const st = swapSrc();
    if (st !== fStream) { fStream = st; flAt = 0; fv.srcObject = st || null; if (st) fv.play().catch(() => {}); }
    if (!st || fBusy || fv.readyState < 2 || performance.now() < fAt) return;
    fBusy = true;
    landmarker(1).then((L) => {
      const vw = fv.videoWidth, vh = fv.videoHeight; if (!vw) return;
      const k = Math.min(1, 480 / Math.max(vw, vh)), w = Math.round(vw * k), h = Math.round(vh * k);
      if (fc.width !== w || fc.height !== h) { fc.width = w; fc.height = h; }
      fx.drawImage(fv, 0, 0, w, h);
      const t0 = performance.now(), r = L.detectForVideo(fc, t0), f = r.faceLandmarks && r.faceLandmarks[0];
      fAt = performance.now() + Math.max(66, (performance.now() - t0) * 2.5);
      if (!f) return;
      flAt = Date.now(); fKey++; fFace = Math.hypot((f[454].x - f[234].x) * w, (f[454].y - f[234].y) * h);
      for (let i = 0; i < NV; i++) { fUV[2 * i] = f[i].x; fUV[2 * i + 1] = f[i].y; }
      const m = faceMean(fc, f, w, h); if (m) fMean = m;
    }).catch(() => {}).finally(() => { fBusy = false; });
  };
  const frame = () => {
    // 느린 기기: 한 장 그리는 데 오래 걸리면 그만큼 건너뛰어 화면(main thread)이 멈추지 않게
    const t0 = performance.now();
    if (t0 < nextAt || v.readyState < 2 || v.currentTime === lastT) return;
    lastT = v.currentTime; size(); n++;
    const f = FX.f;
    if (f === 'hair') detectHair(); else if (f !== 'none') { detectMe(); if (f === 'swap') detectFriend(); }
    const seen = f !== 'none' && lm && Date.now() - lmAt < 600, dye = f === 'hair' && hm && Date.now() - hSeen < 800;
    const mesh = seen && (PAINT[f] || (f === 'swap' && Date.now() - flAt < 1500));
    if (G && (FX.skin > 0 || mesh || dye)) {
      G.base(v, W, H, FX.skin);
      if (dye) { G.dye(W, H, hmNew ? hm : null, hmW, hmH, HAIR[FX.hc % HAIR.length][1]); hmNew = false; }
      if (mesh) {
        for (let i = 0; i < NV; i++) { pos[2 * i] = lm[i].x * W; pos[2 * i + 1] = lm[i].y * H; }
        if (PAINT[f]) {
          const C = cenOf((i) => ({ x: pos[2 * i], y: pos[2 * i + 1] }));
          for (let r = 1; r <= RINGS; r++) for (let j = 0; j < NO; j++) { const o = OVAL[j], e = 1 + EXT[j] * r / RINGS, q = ringIdx(r, j); pos[2 * q] = C.x + (pos[2 * o] - C.x) * e; pos[2 * q + 1] = C.y + (pos[2 * o + 1] - C.y) * e; }
          G.mesh(W, H, pos, { ov: texOf(f), ovKey: f, uv: UV_PAINT, uvKey: 'paint', alpha: A_ONE, aKey: 'one', shade: SHADE[f], refL });
        } else {
          if (myMean && fMean) for (let k = 0; k < 3; k++) gain[k] += (Math.max(0.6, Math.min(1.7, myMean[k] / Math.max(0.04, fMean[k]))) - gain[k]) * 0.2;
          const myFace = Math.hypot(pos[908] - pos[468], pos[909] - pos[469]), r = myFace * 0.15; // 234·454 사이(얼굴 폭)의 15% 반경으로 색·빛만 내 것으로
          G.mesh(W, H, pos, { ov: fc, ovKey: 'f' + fKey, uv: fUV, uvKey: 'f' + fKey, alpha: A_SWAP, aKey: 'swap', swap: true, gain, face: true, rS: [r / W, r / H], rF: [r * fFace / myFace / fc.width, r * fFace / myFace / fc.height] });
        }
      }
      c.drawImage(glc, 0, 0, W, H);
    } else c.drawImage(v, 0, 0, W, H);
    if (seen && f === 'shades') drawShades(c, (i) => ({ x: lm[i].x * W, y: lm[i].y * H, z: lm[i].z * W }));
        const cost = performance.now() - t0; nextAt = t0 + Math.max(0, cost * 2.5 - 33);
  };
  const stopT = ticker(frame);
  return { stream, stop() { stopT(); stream.getTracks().forEach((t) => t.stop()); v.srcObject = null; fv.srcObject = null; offscreen.delete(fv); } };
}
// 필터를 고르면 모델을 미리 받아 둔다(얼굴 바꾸기는 친구 얼굴용도 하나 더)
export const preload = (f) => { if (f === 'hair') { segmenter().catch(() => {}); return; } landmarker(0).catch(() => {}); if (f === 'swap') landmarker(1).catch(() => {}); if (PAINT[f]) setTimeout(() => texOf(f), 0); };
