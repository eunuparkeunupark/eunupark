// 얼굴 따라가기: 얼굴 찾기(Worker, 안 되면 화면 스레드) + 떨림 거르기 + 머리 자세.
import { makeLM, sampleColors, flat, SAMPLE_N, NV } from './facecore.js';

// ── 찾기: k = 0 내 얼굴, 1 친구 얼굴(따로 추적해야 VIDEO 모드가 안 섞임) ──
const slots = [null, null];
export const finder = (k = 0) => (slots[k] ||= makeFinder());
function makeFinder() {
  const F = { ready: false, busy: false, ms: 0, worker: false };
  let w = null, L = null, seq = 0, cnt = 0, wait = null, timer = 0, retryAt = 0, sx = null;
  const done = (r) => { const f = wait; wait = null; clearTimeout(timer); F.busy = false; if (f) f(r); };
  // 화면 스레드에서(Worker 를 못 쓰는 브라우저)
  const local = () => {
    if (w) { w.terminate(); w = null; }
    F.ready = F.worker = false; done(null);
    makeLM().then((l) => { L = l; F.ready = true; }, () => { retryAt = performance.now() + 5000; });
  };
  const start = () => {
    retryAt = Infinity;
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') { local(); return; }
    try { w = new Worker(new URL('./facework.js', import.meta.url), { type: 'module' }); } catch { w = null; local(); return; }
    const slow = setTimeout(() => { if (!F.ready) local(); }, 25000); // 모델을 너무 오래 못 받으면
    w.onerror = () => { clearTimeout(slow); local(); };
    w.onmessage = (e) => {
      const d = e.data;
      if (d.fail) { clearTimeout(slow); local(); return; }
      if (d.ready) { clearTimeout(slow); F.ready = F.worker = true; return; }
      if (d.id !== seq) return;
      if (d.err) { F.errs = (F.errs || 0) + 1; if (F.errs > 5) { local(); return; } } else F.errs = 0;
      done(d);
    };
  };
  // src = video·canvas(지금 보이는 그 장을 찾는다). 결과 { lm: Float32Array(468×3) | null, col, ms } 또는 null(실패)
  F.find = (src, sw, sh, col) => {
    if (!F.ready || F.busy) return null;
    F.busy = true; const id = ++seq, t0 = performance.now();
    const p = new Promise((r) => { wait = r; });
    if (w) {
      const k = Math.min(1, 640 / Math.max(sw, sh)), opt = k < 1 ? { resizeWidth: Math.round(sw * k), resizeHeight: Math.round(sh * k) } : undefined;
      (opt ? createImageBitmap(src, opt) : createImageBitmap(src)).then((bmp) => { if (id === seq && w) w.postMessage({ id, bmp, col }, [bmp]); else bmp.close(); }, () => { if (id === seq) done(null); });
      timer = setTimeout(() => { if (id === seq && F.busy) local(); }, cnt < 3 ? 20000 : 5000); // Worker 가 멈추면 화면 스레드로
    } else {
      let r = null;
      try {
        const q = L.detectForVideo(src, t0), f = q.faceLandmarks && q.faceLandmarks[0], lm = f ? flat(f) : null;
        if (lm && col && !sx) { const c = document.createElement('canvas'); c.width = c.height = SAMPLE_N; sx = c.getContext('2d', { willReadFrequently: true }); }
        r = { lm, col: lm && col ? sampleColors(sx, src, sw, sh, lm) : null };
      } catch {}
      done(r);
    }
    return p.then((r) => { if (r && ++cnt > 2) { const d = performance.now() - t0; F.ms = F.ms ? F.ms * 0.85 + Math.min(d, F.ms * 3) * 0.15 : d; } return r; });
  };
  F.tick = () => { if (!F.ready && performance.now() > retryAt) start(); };
  start();
  return F;
}

// ── 떨림 거르기: 가만히 있으면 부드럽게(떨림 없음), 움직이면 바로 따라감(늦지 않음) ──
export function filterLm(old, f, W, H) {
  if (!old) return f;
  const fw = Math.hypot((f[3 * 454] - f[3 * 234]) * W, (f[3 * 454 + 1] - f[3 * 234 + 1]) * H, (f[3 * 454 + 2] - f[3 * 234 + 2]) * W) || 1;
  let g = 0; for (let i = 0; i < NV; i += 4) g += Math.hypot((f[3 * i] - old[3 * i]) * W, (f[3 * i + 1] - old[3 * i + 1]) * H);
  g /= (NV / 4) * fw; // 얼굴 전체가 움직인 정도(얼굴 폭 = 1)
  if (g > 0.6) return f; // 다른 사람·순간이동
  const ga = 0.3 + g * 75, out = new Float32Array(f.length);
  for (let i = 0; i < NV; i++) {
    const j = 3 * i, d = Math.hypot((f[j] - old[j]) * W, (f[j + 1] - old[j + 1]) * H) / fw, a = Math.min(1, Math.max(ga, 0.3 + d * 45));
    out[j] = old[j] + (f[j] - old[j]) * a; out[j + 1] = old[j + 1] + (f[j + 1] - old[j + 1]) * a; out[j + 2] = old[j + 2] + (f[j + 2] - old[j + 2]) * Math.min(1, a * 0.8);
  }
  return out;
}

// ── 머리 자세: 표준 얼굴(cm, x 화면 오른쪽·y 위·z 카메라 쪽)의 점 33개를 찾은 점에 맞춤(회전·크기·자리) ──
// MediaPipe canonical face 의 [점 번호, x, y, z, 무게]
const BASIS = [4,0.0,-0.46,7.59,0.071,6,0.0,2.47,5.79,0.032,10,0.0,8.26,4.48,0.008,33,-4.45,2.66,3.17,0.059,54,-6.28,6.62,1.43,0.008,67,-3.52,8.01,3.73,0.009,117,-5.26,0.95,2.97,0.01,119,-3.3,0.86,3.87,0.015,121,-1.82,1.47,4.22,0.019,127,-7.74,2.36,-2.01,0.005,129,-1.79,-0.98,4.85,0.121,132,-7.27,-2.89,-2.25,0.006,133,-1.86,2.59,3.76,0.053,136,-5.09,-7.18,0.71,0.067,143,-6.41,2.24,1.56,0.015,147,-6.23,-1.94,1.66,0.014,198,-1.25,0.23,5.68,0.025,205,-3.83,-1.54,4.14,0.047,263,4.45,2.66,3.17,0.059,284,6.28,6.62,1.43,0.008,297,3.52,8.01,3.73,0.009,346,5.26,0.95,2.97,0.01,348,3.3,0.86,3.87,0.015,350,1.82,1.47,4.22,0.019,356,7.74,2.36,-2.01,0.005,358,1.79,-0.98,4.85,0.121,361,7.27,-2.89,-2.25,0.006,362,1.86,2.59,3.76,0.053,365,5.09,-7.18,0.71,0.067,372,6.41,2.24,1.56,0.015,376,6.23,-1.94,1.66,0.014,420,1.25,0.23,5.68,0.025,425,3.83,-1.54,4.14,0.047];
const NB = BASIS.length / 5;
export function poseOf(P) { // P(i) → { x, y, z } 화면 px, y 위로, z 카메라 쪽
  let sw = 0; const cp = [0, 0, 0], cq = [0, 0, 0], q = [];
  for (let k = 0; k < NB; k++) { const o = 5 * k, w = BASIS[o + 4], v = P(BASIS[o]), p = [v.x, v.y, v.z]; q.push(p); sw += w; for (let a = 0; a < 3; a++) { cp[a] += w * BASIS[o + 1 + a]; cq[a] += w * p[a]; } }
  for (let a = 0; a < 3; a++) { cp[a] /= sw; cq[a] /= sw; }
  const S = [0, 0, 0, 0, 0, 0, 0, 0, 0]; let pp = 0;
  for (let k = 0; k < NB; k++) { const o = 5 * k, w = BASIS[o + 4]; for (let a = 0; a < 3; a++) { const u = BASIS[o + 1 + a] - cp[a]; pp += w * u * u; for (let b = 0; b < 3; b++) S[3 * a + b] += w * u * (q[k][b] - cq[b]); } }
  // Horn: 4×4 대칭 행렬의 가장 큰 고유벡터 = 회전 사원수(행렬을 거듭 제곱해 구함)
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = S;
  let M = [xx + yy + zz, yz - zy, zx - xz, xy - yx, yz - zy, xx - yy - zz, xy + yx, zx + xz, zx - xz, xy + yx, yy - xx - zz, yz + zy, xy - yx, zx + xz, yz + zy, zz - xx - yy];
  const c = Math.hypot(...S) * 2 || 1; for (let i = 0; i < 4; i++) M[5 * i] += c;
  for (let n = 0; n < 9; n++) { const R = new Array(16).fill(0); let m = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += M[4 * i + k] * M[4 * k + j]; R[4 * i + j] = s; m = Math.max(m, Math.abs(s)); } M = R.map((v) => v / m); }
  let bi = 0; for (let i = 1; i < 4; i++) if (M[5 * i] > M[5 * bi]) bi = i;
  let [w, x, y, z] = [M[bi], M[4 + bi], M[8 + bi], M[12 + bi]]; const l = Math.hypot(w, x, y, z); w /= l; x /= l; y /= l; z /= l;
  const R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  let num = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) num += R[3 * b + a] * S[3 * a + b];
  const s = num / pp, t = [0, 1, 2].map((a) => cq[a] - s * (R[3 * a] * cp[0] + R[3 * a + 1] * cp[1] + R[3 * a + 2] * cp[2]));
  return { R, s, t }; // 화면 px = s·R·p + t
}
