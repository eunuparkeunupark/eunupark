// 캠 게임용 재기: 내 원래 캠(call.rawCam, 보정·필터 전)에서 얼굴 표정·고개 방향·입 자리(MediaPipe Face Landmarker)와
// 몸 움직임(작은 흑백 그림의 차이)을 잰다. 화면은 camui.js, 규칙은 games/{stare,cham,mugung,yum,parts,orange}.js.
// 줄넘기는 같은 Pose 로 몸이 위로 뜬 순간(readJump, 폰을 들고 뛰면 jumpui.js 의 움직임 센서)을 잰다.
// 오렌지 게임은 어깨·두 손 자리(MediaPipe Pose Landmarker)로 두 손 사이 거리를 cm 로 셈한다.
import { faceScorer } from './beauty.js';
import { makePose } from './facecore.js';

// a = blendshape, lm = 얼굴 점 468(0~1, 원래 영상 기준), seen = 마지막으로 얼굴이 보인 시각
export const C = { a: null, lm: null, seen: 0, yaw: 0, roll: 0, smile: 0, blink: 0, open: 0, mouth: null, fw: 0, cm: 0, orb: null, hAt: 0, motion: 0, frames: 0, fail: false, on: false, w: 0, h: 0 };
let PL = null, pLoad = false;
// 그래픽이 느린 기기는 GPU 로 몸을 찾을 때마다 화면이 멈춘다(줄넘기에서 제때 뛰어도 걸림): 연달아 SLOW ms 를 넘기면 CPU 로도 재서 빠른 쪽을 쓴다
const SLOW = 60; let slow = [], tried = false;
function pace(ms) {
  if (tried) return; if (ms < SLOW) { slow = []; return; } slow.push(ms); if (slow.length < 3) return; tried = true;
  const gpu = Math.min(...slow), old = PL; makePose('VIDEO', 'CPU').then((l) => {
    let cpu = Infinity; for (let i = 0; i < 3 && video(); i++) { const t = performance.now(); ts = Math.max(ts + 1, t); l.detectForVideo(v, ts); cpu = Math.min(cpu, performance.now() - t); }
    if (cpu < gpu) { PL = l; old.close(); } else l.close();
  }).catch(() => {});
}
let v = null, src = null, L = null, loading = false, ts = 0, at = 0, want = null, call = null, onFrame = null;
const cl = (x) => Math.max(0, Math.min(1, x));

export function sense(c, kind, cb) { // kind: null 끔 · 'face' · 'move' · 'hands' · 'jump'
  call = c; onFrame = cb; if (kind === want) return;
  want = kind;
  if (kind === 'face' && !L && !loading) { loading = true; C.fail = false; faceScorer().then((l) => { L = l; }).catch(() => { C.fail = true; }).finally(() => { loading = false; }); }
  hist = []; hop(false);
  if ((kind === 'hands' || kind === 'jump') && !PL && !pLoad) { pLoad = true; C.fail = false; makePose().then((l) => { PL = l; }).catch(() => { C.fail = true; }).finally(() => { pLoad = false; }); }
  if (!kind) { C.orb = null; C.hAt = 0; C.lm = null; C.a = null; C.seen = 0; C.frames = 0; prev = null; if (v) v.srcObject = null; src = null; }
}
export const loadingFace = () => !C.fail && ((want === 'face' && !L) || ((want === 'hands' || want === 'jump') && !PL));
export const video = () => (v && v.readyState >= 2 && v.videoWidth ? v : null);

const dist = (a, b) => Math.hypot((a.x - b.x) * C.w, (a.y - b.y) * C.h);
export function read(lm, a) { // 점·표정 → 게임이 쓰는 값(테스트에서도 부름)
  C.lm = lm; C.a = a; C.seen = Date.now();
  // 고개: 코끝이 두 볼 가운데 중 어느 볼에 가까운지. + = 원래 영상의 오른쪽
  const l = dist(lm[1], lm[234]), r = dist(lm[1], lm[454]); C.yaw = (l - r) / Math.max(1e-6, l + r);
  C.roll = Math.atan2((lm[33].y - lm[263].y) * C.h, (lm[263].x - lm[33].x) * C.w); // 고개 기울임(라디안): + = 본인의 오른쪽 어깨 쪽으로
  C.fw = Math.abs(lm[454].x - lm[234].x) || 0.2;
  C.fh = dist(lm[10], lm[152]);
  C.mouth = { x: (lm[13].x + lm[14].x) / 2, y: (lm[13].y + lm[14].y) / 2 };
  C.open = dist(lm[13], lm[14]) / Math.max(1, C.fh);
  C.smile = cl((a.mouthSmileLeft + a.mouthSmileRight) / 2);
  C.blink = Math.min(a.eyeBlinkLeft, a.eyeBlinkRight);
}

// 두 손: 손바닥 자리(손목과 검지 사이)끼리의 거리 ÷ 어깨 폭 × 38cm. 옆으로 서서 어깨를 좁게 보여도 커지지 않게 귀 사이 거리로도 잰다.
// C.orb = 오렌지 자리(0~1, 원래 영상 기준) { x, y, d(영상 폭 기준 지름) }, C.seen = 어깨가 보인 시각, C.hAt = 두 손이 다 보인 시각
export function readPose(lm) {
  const now = Date.now(), vis = (i) => (lm[i].visibility ?? 1) > 0.45 && lm[i].x > -0.03 && lm[i].x < 1.03 && lm[i].y > -0.03 && lm[i].y < 1.03;
  const W = Math.max(dist(lm[11], lm[12]), dist(lm[7], lm[8]) * 2.1); if (W < C.w * 0.04 || (lm[11].visibility ?? 1) < 0.4 || (lm[12].visibility ?? 1) < 0.4) return;
  C.seen = now; if (!vis(15) || !vis(16)) return;
  const palm = (w, f) => ({ x: lm[w].x * 0.4 + lm[f].x * 0.6, y: lm[w].y * 0.4 + lm[f].y * 0.6 }), a = palm(15, 19), b = palm(16, 20), d = dist(a, b), cm = (d / W) * 38;
  const f = now - C.hAt < 400 ? 0.45 : 1, mixv = (p, q) => p + (q - p) * f, o = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: d / C.w };
  C.cm = mixv(C.cm, cm); C.orb = C.orb && f < 1 ? { x: mixv(C.orb.x, o.x), y: mixv(C.orb.y, o.y), d: mixv(C.orb.d, o.d) } : o; C.hAt = now;
}

// ── 뛰기: 머리·어깨 높이를 cm(어깨 폭 38cm)로, 최근 1.6초 가운데 낮은 쪽(= 바닥에 서 있을 때)보다 뜬 만큼이 C.up ──
// C.hops = 뛴 것들 { on 뜬 시각, off 내려온 시각(떠 있으면 0) }, C.hopN = 지금까지 뛴 수
C.up = 0; C.hops = []; C.hopN = 0;
let hist = [], scale = 0;
export function hop(air, now = Date.now()) { // 떴다·내려왔다
  const h = C.hops[C.hops.length - 1], in_ = h && !h.off; if (air && !in_) { C.hops.push({ on: now, off: 0 }); if (C.hops.length > 6) C.hops.shift(); C.hopN++; } else if (!air && in_) h.off = now;
}
export function readJump(lm, now = Date.now()) {
  const W = Math.max(dist(lm[11], lm[12]), dist(lm[7], lm[8]) * 2.1), y = (lm[0].y + lm[11].y + lm[12].y) / 3; if (W < C.w * 0.03 || Math.min(lm[11].visibility ?? 1, lm[12].visibility ?? 1) < 0.4 || y > 1.05) return;
  C.seen = now; scale = scale ? scale + (W - scale) * 0.08 : W; const v = (y * C.h * 38) / scale; hist.push({ v, t: now }); while (hist.length && now - hist[0].t > 1600) hist.shift();
  if (hist.length < 5) { C.up = 0; return; }
  const s = hist.map((h) => h.v).sort((a, b) => a - b), up = s[Math.floor(s.length * 0.7)] - v; C.up = Math.max(0, Math.min(90, up)); const h = C.hops[C.hops.length - 1], air = h && !h.off;
  if (!air && up > 5.5) hop(true, now); else if (air && (up < 3 || now - h.on > 650)) { if (up >= 3) hist = []; hop(false, now); } // 오래 떠 있으면 뛴 게 아니라 자리를 옮긴 것: 바닥부터 다시
}

// ── 몸 움직임: 48×36 흑백 그림을 0.1초마다 비교(전체 밝기 변화는 뺌) ──
let mc = null, mx = null, prev = null, mAt = 0;
function move() {
  const now = performance.now(); if (now - mAt < 100) return false;
  if (!mc) { mc = document.createElement('canvas'); mc.width = 48; mc.height = 36; mx = mc.getContext('2d', { willReadFrequently: true }); }
  mx.drawImage(v, 0, 0, 48, 36);
  const d = mx.getImageData(0, 0, 48, 36).data, n = 48 * 36, g = new Float32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { g[i] = d[4 * i] * 0.3 + d[4 * i + 1] * 0.59 + d[4 * i + 2] * 0.11; m += g[i] / n; }
  if (prev && now - mAt < 600) { let s = 0; const dm = m - prev.m; for (let i = 0; i < n; i++) s += Math.max(0, Math.abs(g[i] - prev.g[i] - dm) - 5); C.motion = s / n; C.frames++; }
  prev = { g, m }; mAt = now; return true;
}

setInterval(() => {
  C.on = false;
  if (!want || !call) return;
  const raw = call.rawCam; if (!raw) return;
  if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; }
  if (src !== raw) { src = raw; v.srcObject = raw; v.play().catch(() => {}); prev = null; }
  if (v.readyState < 2 || !v.videoWidth) return;
  C.on = true; C.w = v.videoWidth; C.h = v.videoHeight;
  if (want === 'move') { if (move() && onFrame) onFrame(); return; }
  const now = performance.now();
  if (want === 'hands' || want === 'jump') {
    if (!PL || now < at) return; let r = null;
    try { ts = Math.max(ts + 1, now); r = PL.detectForVideo(v, ts); } catch { return; }
    const dt = performance.now() - now; at = performance.now() + Math.max(12, dt * 0.7); pace(dt);
    if (r && r.landmarks && r.landmarks[0]) { if (want === 'jump') readJump(r.landmarks[0], Date.now() - dt); else readPose(r.landmarks[0]); } // 뛴 시각 = 찾기 시작할 때의 장면
    if (onFrame) onFrame(); return;
  }
  if (!L || now < at) return;
  let res = null;
  try { ts = Math.max(ts + 1, now); res = L.detectForVideo(v, ts); } catch { return; }
  const dt = performance.now() - now; at = performance.now() + Math.max(8, dt * 0.7); // 느린 기기에서 화면이 멈추지 않게
  const cats = res && res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories, lm = res && res.faceLandmarks && res.faceLandmarks[0];
  if (cats && lm) { const a = {}; for (const c of cats) a[c.categoryName] = c.score; read(lm, a); }
  if (onFrame) onFrame();
}, 30);

// 지금 장면(거울처럼) JPEG
export function grab(px = 260) {
  if (!video()) return '';
  const w = v.videoWidth, h = v.videoHeight, k = px / Math.max(w, h), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const x = c.getContext('2d'); x.setTransform(-1, 0, 0, 1, c.width, 0); x.drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.74);
}
// 눈·코·입 조각: 두 눈이 수평이 되게 돌려서, 얼굴 폭을 1 로 본 자리에서 잘라 JPEG 셋 [눈, 코, 입]
export const CUT = [{ cy: -0.03, w: 0.96, h: 0.36 }, { cy: 0.27, w: 0.44, h: 0.38 }, { cy: 0.57, w: 0.66, h: 0.34 }]; // cy = 두 눈 가운데에서 아래로(얼굴 폭 기준)
export function cut() {
  if (!video() || !C.lm || Date.now() - C.seen > 700) return null;
  const P = (i) => ({ x: C.lm[i].x * C.w, y: C.lm[i].y * C.h }), a = P(33), b = P(263), l = P(234), r = P(454);
  const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, ang = Math.atan2(b.y - a.y, b.x - a.x), fw = Math.hypot(r.x - l.x, r.y - l.y);
  const mid = [null, 1, 13], out = [];
  CUT.forEach((q, i) => {
    const W = Math.round(q.w * 300), H = Math.round(q.h * 300), k = 300 / fw, c = document.createElement('canvas'); c.width = W; c.height = H;
    // 코·입은 그 자리의 실제 점을 가운데로(얼굴이 길거나 입을 벌려도 잘리지 않게)
    let ox = cx, oy = cy; if (mid[i]) { const m = i === 2 ? { x: (P(13).x + P(14).x) / 2, y: (P(13).y + P(14).y) / 2 } : P(1), dy = i === 1 ? -0.05 * fw : 0; ox = m.x - Math.sin(ang) * dy; oy = m.y + Math.cos(ang) * dy; }
    const x = c.getContext('2d'); x.translate(W / 2, H / 2 - (i ? 0 : q.cy * 300)); x.scale(k, k); x.rotate(-ang); x.translate(-ox, -oy); x.drawImage(v, 0, 0, C.w, C.h);
    out.push(c.toDataURL('image/jpeg', 0.8));
  });
  return out;
}
