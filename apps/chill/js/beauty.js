// 캠 보정·필터: 내 캠을 캔버스에서 고쳐 그린 영상을 모두에게 보낸다(내 칸도 같은 영상).
// 피부 0~3: WebGL 셰이더(피부색 범위 안에서만 결을 살린 블러 + 살짝 밝게). 0 이고 필터도 없으면 원래 캠 그대로.
// 필터: 선글라스·수염·마스크·머리. MediaPipe Face Landmarker(처음 쓸 때 CDN 에서)로 얼굴 점 468개를 찾아 그 위에 그린다.
// 그리기는 작은 Worker 타이머(30Hz)로 돌려 다른 탭에 가 있어도 멈추지 않는다. 설정은 localStorage 'chill.fx'.
const KEY = 'chill.fx';
export const FILTERS = ['shades', 'none', 'beard', 'mask', 'hair'];
export const FX = (() => { try { const v = JSON.parse(localStorage.getItem(KEY)); return { skin: Math.max(0, Math.min(3, v.skin | 0)), f: FILTERS.includes(v.f) ? v.f : 'none' }; } catch { return { skin: 0, f: 'none' }; } })();
const subs = new Set();
export const onFx = (fn) => subs.add(fn);
export function setFx(o) { Object.assign(FX, o); try { localStorage.setItem(KEY, JSON.stringify(FX)); } catch {} for (const fn of subs) fn(FX); }
export const active = () => FX.skin > 0 || FX.f !== 'none';

// ── 얼굴 점(MediaPipe) ──
const VER = '1.3.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const M_FACE = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let lmP = null;
function landmarker() {
  return (lmP ||= (async () => {
    const V = await import(`${CDN}/vision_bundle.mjs`);
    const fs = await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
    const make = (delegate) => V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_FACE, delegate }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { return await make('GPU'); } catch { return await make('CPU'); }
  })().catch((e) => { lmP = null; throw e; }));
}

// ── 피부 셰이더 ──
const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
const FS = `precision mediump float;uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 uv;
void main(){vec3 c=texture2D(t,uv).rgb;vec3 s=c;float w=1.;
for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){vec2 o=vec2(float(i),float(j));vec3 q=texture2D(t,uv+o*px*(1.4+k*1.3)).rgb;vec3 d=q-c;float g=exp(-dot(d,d)*28.-dot(o,o)*.15);s+=q*g;w+=g;}
vec3 b=s/w;float Y=dot(c,vec3(.299,.587,.114));float cb=(c.b-Y)*.564+.5,cr=(c.r-Y)*.713+.5;
float m=smoothstep(.5,.535,cr)*(1.-smoothstep(.66,.7,cr))*smoothstep(.29,.33,cb)*(1.-smoothstep(.51,.55,cb))*smoothstep(.12,.25,Y);
float a=clamp(k*.33,0.,1.)*m;vec3 o2=mix(c,b,a);o2+=vec3(.035,.03,.03)*a;gl_FragColor=vec4(o2,1.);}`;
function makeGL(cv) {
  const gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const uPx = gl.getUniformLocation(pr, 'px'), uK = gl.getUniformLocation(pr, 'k');
  return (src, w, h, k) => {
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.uniform2f(uPx, 1 / w, 1 / h); gl.uniform1f(uK, k);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

// ── 필터 그리기(얼굴 점 P(i) → 캔버스 px) ──
const OVAL_LOW = [93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323];
const OVAL_TOP = [234, 127, 162, 21, 54, 103, 67, 109, 10, 338, 297, 332, 284, 251, 389, 356, 454];
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function smoothPath(c, pts, close) {
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) { const m = mix(pts[i], pts[i + 1], 0.5); c.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y); }
  const l = pts[pts.length - 1]; c.lineTo(l.x, l.y); if (close) c.closePath();
}
function drawFilter(c, f, P) {
  const L = P(33), R = P(263), ang = Math.atan2(R.y - L.y, R.x - L.x), ew = dist(L, R);
  c.save();
  if (f === 'shades') {
    const m = mix(P(33), P(263), 0.5), mid = mix(m, P(168), 0.35);
    c.translate(mid.x, mid.y); c.rotate(ang);
    const W = ew * 1.5, lw = W * 0.44, top = -ew * 0.17, bot = ew * 0.2;
    c.fillStyle = '#0b0b0b'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = ew * 0.06; c.shadowOffsetY = ew * 0.03;
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -W / 2 : W / 2 - lw, x1 = x0 + lw;
      c.beginPath(); c.moveTo(x0, top); c.lineTo(x1, top); c.lineTo(x1 - lw * 0.1, bot); c.lineTo(x0 + lw * 0.1, bot); c.closePath(); c.fill();
    }
    c.fillRect(-W / 2, top, W, ew * 0.07);
    c.shadowColor = 'transparent'; c.fillStyle = 'rgba(255,255,255,.18)';
    for (const s of [-1, 1]) { const x0 = s < 0 ? -W / 2 : W / 2 - lw; c.beginPath(); c.moveTo(x0 + lw * 0.12, top + ew * 0.1); c.lineTo(x0 + lw * 0.3, top + ew * 0.1); c.lineTo(x0 + lw * 0.2, bot - ew * 0.06); c.lineTo(x0 + lw * 0.06, bot - ew * 0.06); c.closePath(); c.fill(); }
  } else if (f === 'beard') {
    c.strokeStyle = 'rgba(18,14,12,.9)'; c.lineCap = 'round'; c.lineJoin = 'round';
    // 콧수염: 코 밑과 윗입술 사이
    const n = P(2), u = P(0), ml = P(61), mr = P(291), mm = mix(n, u, 0.55);
    c.lineWidth = ew * 0.11;
    c.beginPath(); c.moveTo(mix(ml, n, 0.25).x, mix(ml, n, 0.25).y); c.quadraticCurveTo(mix(ml, mm, 0.5).x, mix(ml, mm, 0.5).y - ew * 0.05, mm.x, mm.y);
    c.quadraticCurveTo(mix(mr, mm, 0.5).x, mix(mr, mm, 0.5).y - ew * 0.05, mix(mr, n, 0.25).x, mix(mr, n, 0.25).y); c.stroke();
    // 턱수염: 턱선을 따라 굵게 + 아랫입술 밑 작은 수염
    const jaw = [58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288].map(P);
    c.lineWidth = ew * 0.16; c.beginPath(); smoothPath(c, jaw); c.stroke();
    const lp = mix(P(17), P(152), 0.45); c.lineWidth = ew * 0.09; c.beginPath(); c.moveTo(lp.x - ew * 0.06, lp.y); c.lineTo(lp.x + ew * 0.06, lp.y); c.stroke();
    // 수염 결: 턱선 둘레 짧은 털
    c.lineWidth = Math.max(1, ew * 0.018); c.strokeStyle = 'rgba(18,14,12,.6)';
    for (let i = 0; i < jaw.length - 1; i++) for (let k = 0; k < 4; k++) {
      const p = mix(jaw[i], jaw[i + 1], k / 4), o = mix(p, P(1), -0.08 - ((i * 7 + k * 3) % 5) * 0.01);
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(o.x, o.y); c.stroke();
    }
  } else if (f === 'mask') {
    const low = OVAL_LOW.map(P), nose = P(195), up = { x: nose.x + (P(168).x - nose.x) * 0.3, y: nose.y + (P(168).y - nose.y) * 0.3 };
    const lt = low[0], rt = low[low.length - 1];
    c.beginPath(); smoothPath(c, low); c.quadraticCurveTo(mix(rt, up, 0.55).x, mix(rt, up, 0.55).y - ew * 0.08, up.x, up.y);
    c.quadraticCurveTo(mix(lt, up, 0.55).x, mix(lt, up, 0.55).y - ew * 0.08, lt.x, lt.y); c.closePath();
    c.fillStyle = '#f7f7f7'; c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = ew * 0.08; c.shadowOffsetY = ew * 0.03; c.fill();
    c.shadowColor = 'transparent'; c.save(); c.clip();
    // 주름 세 줄
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = Math.max(1, ew * 0.025);
    const ch = P(152);
    for (const t of [0.3, 0.52, 0.74]) { const a = mix(mix(lt, ch, 0.1), up, 0), y = mix(up, ch, t); c.beginPath(); c.moveTo(a.x - ew, y.y + (lt.y - up.y) * 0.1); c.quadraticCurveTo(y.x, y.y + ew * 0.06, rt.x + ew, y.y + (rt.y - up.y) * 0.1); c.stroke(); }
    c.restore();
    c.strokeStyle = 'rgba(235,235,235,.95)'; c.lineWidth = Math.max(1.5, ew * 0.03);
    for (const [a, b] of [[93, 127], [323, 356]]) { const p = P(a), q = P(b); c.beginPath(); c.moveTo(p.x, p.y); c.quadraticCurveTo(q.x + (q.x - P(1).x) * 0.12, (p.y + q.y) / 2, q.x, q.y); c.stroke(); }
  } else if (f === 'hair') {
    const top = [93, ...OVAL_TOP, 323].map(P), ctr = mix(P(168), P(1), 0.2), up = { x: Math.sin(ang) * ew, y: -Math.cos(ang) * ew }, N = top.length - 1;
    // 머리선: 이마를 덮게 눈썹 쪽으로 내림(옆은 구레나룻). 바깥: 머리 둘레를 키우고 위로 크게 부풀림
    const line = top.map((p, i) => { const t = Math.sin((i / N) * Math.PI); return mix(p, P(9), 0.3 * t * t); });
    // 바깥: 머리 위를 덮는 둥근 돔(오른쪽 귀 → 정수리 → 왼쪽 귀)
    const rt = { x: Math.cos(ang), y: Math.sin(ang) }, uu = { x: Math.sin(ang), y: -Math.cos(ang) }, hc = { x: ctr.x + up.x * 0.42, y: ctr.y + up.y * 0.42 };
    const rx = dist(P(234), P(454)) * 0.74, ry = ew * 1.12, out = [];
    for (let i = 0; i <= 24; i++) { const a = (-1 + i / 12) * 1.95; out.push({ x: hc.x + rt.x * Math.sin(a) * rx + uu.x * Math.cos(a) * ry, y: hc.y + rt.y * Math.sin(a) * rx + uu.y * Math.cos(a) * ry }); }
    out[0] = mix(out[0], top[0], 0.5); out[24] = mix(out[24], top[N], 0.5);
    const M = N >> 1, g = c.createLinearGradient(out[12].x, out[12].y, line[M].x, line[M].y); g.addColorStop(0, '#3a2c24'); g.addColorStop(0.6, '#2a1f19'); g.addColorStop(1, '#1d1511');
    c.fillStyle = g; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = ew * 0.08; c.shadowOffsetY = ew * 0.03;
    c.beginPath(); smoothPath(c, line); smoothPath2(c, out.slice().reverse()); c.closePath(); c.fill();
    // 윤기: 정수리 왼쪽 위에 흐린 밝은 띠
    c.shadowColor = 'transparent'; c.save(); c.clip();
    const sh = mix(out[9], line[M], 0.35), rg = c.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, ew * 0.7);
    rg.addColorStop(0, 'rgba(255,240,225,.16)'); rg.addColorStop(1, 'rgba(255,240,225,0)'); c.fillStyle = rg; c.fillRect(sh.x - ew, sh.y - ew, ew * 2, ew * 2); c.restore();
  }
  c.restore();
}
function smoothPath2(c, pts) { // 이어 그리기(moveTo 없이)
  c.lineTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) { const m = mix(pts[i], pts[i + 1], 0.5); c.quadraticCurveTo(pts[i].x, pts[i].y, m.x, m.y); }
  const l = pts[pts.length - 1]; c.lineTo(l.x, l.y);
}

// ── 타이머(Worker: 숨긴 탭에서도 30Hz) ──
function ticker(fn) {
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)'], { type: 'text/javascript' })));
    w.onmessage = fn; return () => w.terminate();
  } catch { const id = setInterval(fn, 33); return () => clearInterval(id); }
}

// 원래 캠 스트림 → 고친 스트림 { stream, stop }
export function wrap(raw) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = raw; v.play().catch(() => {});
  const out = document.createElement('canvas'), c = out.getContext('2d');
  const glc = document.createElement('canvas'); const smooth = makeGL(glc);
  const s0 = raw.getVideoTracks()[0]?.getSettings?.() || {};
  let W = 0, H = 0, lastT = -1, nextAt = 0, lm = null, lmAt = 0, busy = false, slow = 0, n = 0;
  const size = () => {
    const vw = v.videoWidth || s0.width || 640, vh = v.videoHeight || s0.height || 480, k = Math.min(1, 640 / Math.max(vw, vh));
    const w = Math.round(vw * k), h = Math.round(vh * k);
    if (w !== W || h !== H) { W = out.width = glc.width = w; H = out.height = glc.height = h; }
  };
  size(); c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const stream = out.captureStream(30);
  const P = (i) => ({ x: lm[i].x * W, y: lm[i].y * H });
  const frame = () => {
    // 느린 기기: 한 장 그리는 데 오래 걸리면 그만큼 건너뛰어 화면(main thread)이 멈추지 않게
    const t0 = performance.now();
    if (t0 < nextAt || v.readyState < 2 || v.currentTime === lastT) return;
    lastT = v.currentTime; size(); n++;
    if (FX.skin > 0 && smooth) { smooth(v, W, H, FX.skin); c.drawImage(glc, 0, 0, W, H); } else c.drawImage(v, 0, 0, W, H);
    if (FX.f !== 'none') {
      // 얼굴 찾기: 느린 기기는 두 프레임에 한 번. 0.6초 넘게 못 찾으면 필터를 안 그림
      if (!busy && (slow < 28 || n % 2 === 0)) {
        busy = true;
        landmarker().then((L) => {
          const t0 = performance.now(), r = L.detectForVideo(v, t0), f = r.faceLandmarks && r.faceLandmarks[0];
          slow = slow * 0.8 + (performance.now() - t0) * 0.2;
          if (f) { lm = lm && lm.length === f.length ? f.map((q, i) => ({ x: lm[i].x + (q.x - lm[i].x) * 0.6, y: lm[i].y + (q.y - lm[i].y) * 0.6 })) : f.map((q) => ({ x: q.x, y: q.y })); lmAt = Date.now(); }
        }).catch(() => {}).finally(() => { busy = false; });
      }
      if (lm && Date.now() - lmAt < 600) drawFilter(c, FX.f, P);
    }
    const cost = performance.now() - t0; nextAt = t0 + Math.max(0, cost * 2.5 - 33);
  };
  const stopT = ticker(frame);
  return { stream, stop() { stopT(); stream.getTracks().forEach((t) => t.stop()); v.srcObject = null; } };
}
// 필터를 고르면 모델을 미리 받아 둔다
export const preload = () => landmarker().catch(() => {});
