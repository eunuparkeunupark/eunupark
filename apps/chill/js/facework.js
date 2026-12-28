// 얼굴 찾기 Worker: 화면 스레드(통화·게임 화면)가 멈추지 않게 따로 돈다. 그림 한 장(ImageBitmap)을 받으면 얼굴 점 + 색을 돌려준다.
import { makeLM, sampleColors, flat, SAMPLE_N } from './facecore.js';
const cx = new OffscreenCanvas(SAMPLE_N, SAMPLE_N).getContext('2d', { willReadFrequently: true });
let L = null;
// 빈 그림을 한 번 찾아 준비(첫 번째는 훨씬 오래 걸림)를 미리 끝내 둠
const warm = (l) => { try { l.detectForVideo(new OffscreenCanvas(64, 64).transferToImageBitmap(), performance.now()); } catch {} return l; };
makeLM({}, true).then((l) => { L = warm(l); postMessage({ ready: true }); }, (e) => postMessage({ fail: String(e && e.message || e) }));
// GPU 로 찾는 게 느린 기기(약한 GPU·소프트웨어 GPU)는 CPU 로도 재 보고 빠른 쪽을 쓴다
const SLOW = 30, T = { n: 0, sum: 0, gpu: 0, old: null, done: false };
function race(ms) {
  if (T.done || ++T.n <= 3) return; // 처음 몇 장은 준비 시간이 섞임
  T.sum += ms; if (T.n < 13) return;
  const avg = T.sum / (T.n - 3); T.n = T.sum = 0;
  if (T.old) { T.done = true; if (avg > T.gpu) { const c = L; L = T.old; T.old = c; } try { T.old.close(); } catch {} T.old = null; return; }
  if (avg < SLOW) { T.done = true; return; }
  T.gpu = avg; T.done = true; // CPU 쪽을 다 만들 때까지는 재지 않음
  makeLM({}, true, 'CPU').then((l) => { T.old = L; L = warm(l); T.done = false; }, () => {});
}
onmessage = (e) => {
  const { id, bmp, col } = e.data, t0 = performance.now();
  let lm = null, c = null, err = null;
  try {
    const r = L.detectForVideo(bmp, t0), f = r.faceLandmarks && r.faceLandmarks[0];
    if (f) { race(performance.now() - t0); lm = flat(f); if (col) c = sampleColors(cx, bmp, bmp.width, bmp.height, lm); }
  } catch (x) { err = String(x && x.message || x); }
  bmp.close();
  postMessage({ id, lm, col: c, ms: performance.now() - t0, err }, lm ? [lm.buffer] : []);
};
