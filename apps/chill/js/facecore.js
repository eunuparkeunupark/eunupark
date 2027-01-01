// 얼굴 찾기 공용(화면 쪽 facetrack.js·Worker facework.js 둘 다 씀. DOM 을 쓰지 말 것):
// MediaPipe Face Landmarker 만들기 + 얼굴 살갗·눈썹 색 재기(얼굴 바꾸기 색 맞춤·수염 색).
export const VER = '1.3.0';
export const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const M_FACE = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
let visP = null, factory = null;
// useModule: 모듈 Worker 안에서는 모듈용 wasm 로더를 써야 한다
export const vision = (useModule = false) => (visP ||= (async () => { const V = await import(`${CDN}/vision_bundle.mjs`); return { V, fs: await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`, useModule) }; })().catch((e) => { visP = null; throw e; }));
export async function makeLM(opt = {}, useModule = false, only = null) { // only = 'CPU' 면 CPU 로만
  const { V, fs } = await vision(useModule);
  // 모듈 Worker 에서는 wasm 로더가 import 로 한 번만 실행돼 두 번째부터 ModuleFactory 가 비므로 챙겨 뒀다가 다시 넣는다
  if (useModule) { if (!factory) { await import(fs.wasmLoaderPath); factory = self.ModuleFactory; } self.ModuleFactory = factory; }
  const make = (delegate) => V.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_FACE, delegate }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.5, minTrackingConfidence: 0.5, ...opt });
  if (only) return make(only);
  try { return await make('GPU'); } catch { if (useModule) self.ModuleFactory = factory; return make('CPU'); }
}
// 몸(어깨·손) 찾기: 따라해보세요! 채점(IMAGE)·오렌지 게임(VIDEO)
const M_POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
export async function makePose(runningMode = 'VIDEO', only = null) { // only = 'CPU' 면 CPU 로만
  const { V, fs } = await vision();
  const make = (delegate) => V.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_POSE, delegate }, runningMode, numPoses: 1, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4 });
  if (only) return make(only);
  try { return await make('GPU'); } catch { return await make('CPU'); }
}
export const NV = 468; // 얼굴 점(눈동자 10개는 안 씀)
// 색을 잴 살갗 점: 이마 → 관자놀이 → 볼 → 턱 → 가운데
export const SKIN = [151, 108, 337, 69, 299, 104, 333, 68, 298, 71, 301, 116, 345, 123, 352, 147, 376, 213, 433, 192, 416, 135, 364, 169, 394, 140, 369, 199, 50, 280, 101, 330, 205, 425, 9, 195];
export const FOREHEAD = 11; // SKIN 앞쪽 11개는 이마(앞머리에 가릴 수 있음)
const BROW = [105, 334, 63, 293, 66, 296];
const N = 72;
// src(그림)에서 얼굴 칸만 72×72 로 줄여 점마다 3×3 평균. 돌려주는 값 = 살갗 K×3 + 눈썹(가장 어두운 곳 평균) 3, 0~1
export function sampleColors(cx, src, sw, sh, lm) {
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
  for (const i of [10, 152, 234, 454, 127, 356, 172, 397, 54, 284]) { const x = lm[3 * i], y = lm[3 * i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0, h = y1 - y0; if (!(w > 0.01 && h > 0.01)) return null;
  cx.fillStyle = '#888'; cx.fillRect(0, 0, N, N);
  cx.drawImage(src, x0 * sw, y0 * sh, w * sw, h * sh, 0, 0, N, N);
  const d = cx.getImageData(0, 0, N, N).data, out = new Float32Array(SKIN.length * 3 + 3);
  const at = (i) => [Math.max(1, Math.min(N - 2, Math.round((lm[3 * i] - x0) / w * N))), Math.max(1, Math.min(N - 2, Math.round((lm[3 * i + 1] - y0) / h * N)))];
  SKIN.forEach((i, k) => { const [x, y] = at(i); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = ((y + a) * N + x + b) * 4; for (let c = 0; c < 3; c++) out[3 * k + c] += d[q + c] / 2295; } });
  const o = SKIN.length * 3;
  for (const i of BROW) { const [x, y] = at(i); let best = 1e9, bq = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = ((y + a) * N + x + b) * 4, l = d[q] + d[q + 1] + d[q + 2]; if (l < best) { best = l; bq = q; } } for (let c = 0; c < 3; c++) out[o + c] += d[bq + c] / 255 / BROW.length; }
  return out;
}
export const SAMPLE_N = N;
// 결과를 옮기기 쉬운 숫자 배열로: x·y(0~1)·z(x 와 같은 자)
export function flat(f) { const a = new Float32Array(NV * 3); for (let i = 0; i < NV; i++) { a[3 * i] = f[i].x; a[3 * i + 1] = f[i].y; a[3 * i + 2] = f[i].z; } return a; }
