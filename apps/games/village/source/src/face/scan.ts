// The face scanner: front camera → look ahead → turn left → turn right → 3D head (build.ts).
// Live camera only, and the head has to turn: a photo of somebody else does not get through.
// The pictures stay in this tab and are dropped as soon as the head is built.
import { makeLM, vision } from '../../../../../chill/js/facecore.js';
import { NV, make, turned, type FaceData, type View } from './build';

const M_HAIR = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/1/hair_segmenter.tflite';
const STEPS = ['정면을 봐 주세요', '고개를 왼쪽으로 천천히 돌려 주세요', '이제 오른쪽으로 돌려 주세요'];
const el = <T extends HTMLElement>(html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as T; };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Shape = { categoryName: string; score: number };

let lmP: Promise<any> | null = null;
const landmarker = () => (lmP ||= makeLM({ outputFacialTransformationMatrixes: true, outputFaceBlendshapes: true }).catch((e: unknown) => { lmP = null; throw e; }));

/** which of our hairstyles is closest, and what colour it is */
async function hairOf(v: View): Promise<{ style: number; color: string }> {
  const none = { style: 1, color: '#2a2320' };
  try {
    const { V, fs } = await vision(), seg = await V.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: M_HAIR, delegate: 'CPU' }, runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false });
    const cv = document.createElement('canvas'); cv.width = v.w; cv.height = v.h; cv.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(v.px), v.w, v.h), 0, 0);
    const r = seg.segment(cv), m = r.categoryMask, mask: Uint8Array = m.getAsUint8Array().slice(), mw = m.width, mh = m.height; r.close?.(); seg.close();
    return readHair(v, mask, mw, mh);
  } catch (e) { console.warn('hair', e); return none; }
}
export function readHair(v: View, mask: Uint8Array, mw: number, mh: number) {
  const X = (i: number) => v.lm[3 * i], Y = (i: number) => v.lm[3 * i + 1], H = Y(152) - Y(10), ax = (H * v.h) / v.w; // one face height, in x units
  const on = (x: number, y: number) => x > 0 && y > 0 && x < 1 && y < 1 && mask[Math.floor(y * mh) * mw + Math.floor(x * mw)] > 0;
  const part = (x0: number, x1: number, y0: number, y1: number) => { let n = 0, h = 0; for (let a = 0; a < 20; a++) for (let b = 0; b < 20; b++) { const x = x0 + ((x1 - x0) * a) / 19, y = y0 + ((y1 - y0) * b) / 19; if (y < 0) continue; n++; if (on(x, y)) h++; } return n ? h / n : 0; };
  const top = part(X(10) - ax * 0.2, X(10) + ax * 0.2, Y(10) - H * 0.2, Y(10)), fringe = part(X(10) - ax * 0.2, X(10) + ax * 0.2, Y(10) + H * 0.03, Y(10) + H * 0.16);
  const low = Math.min(part(X(172) - ax * 0.2, X(172) - ax * 0.05, Y(172), Y(152)), part(X(397) + ax * 0.05, X(397) + ax * 0.2, Y(397), Y(152)));
  let high = 0; for (let k = 0; k < 24; k++) if (on(X(10), Y(10) - (H * 0.6 * k) / 24)) high = (0.6 * k) / 24;
  const c: number[][] = [[], [], []]; for (let y = 0; y < mh; y += 4) for (let x = 0; x < mw; x += 4) if (mask[y * mw + x] > 0) { const i = (Math.floor((y / mh) * v.h) * v.w + Math.floor((x / mw) * v.w)) * 4; for (let k = 0; k < 3; k++) c[k].push(v.px[i + k]); }
  const mid = c.map((a) => a.sort((p, q) => p - q)[a.length >> 1] ?? 40), color = '#' + mid.map((n) => Math.round(Math.min(250, n * 1.05 + 6)).toString(16).padStart(2, '0')).join('');
  return { style: top < 0.12 && low < 0.2 ? 0 : low > 0.4 ? 3 : fringe > 0.45 ? 1 : high > 0.22 ? 7 : 1, color };
}

/** opens the scanner; resolves with the finished head, or null when it was closed */
export function scanFace(): Promise<FaceData | null> {
  return new Promise((finish) => {
    const box = el(`<div id="scan" role="dialog" aria-modal="true" aria-label="얼굴 스캔"><div class="sc-card">
      <div class="sc-view"><video playsinline muted></video><svg viewBox="0 0 100 130" aria-hidden="true"><path class="bg" d="M50 4A42 56 0 0 1 50 126A42 56 0 0 1 50 4"/><path class="go" pathLength="100" d="M50 4A42 56 0 0 1 50 126A42 56 0 0 1 50 4"/></svg></div>
      <h2>내 얼굴 스캔</h2><p class="sc-msg" role="status">카메라로 얼굴을 찍어 3D로 만들어요. 찍은 사진은 이 기기 밖으로 나가지 않아요. 만든 얼굴은 이 브라우저에 저장되고, 쓰고 다니면 마을에 같이 있는 사람에게 보여요.</p>
      <div class="sc-acts"><button type="button" class="w-btn" data-a="close">취소</button><button type="button" class="w-btn w-primary" data-a="go">카메라 켜기</button></div></div></div>`);
    const video = box.querySelector('video')!, msg = box.querySelector<HTMLElement>('.sc-msg')!, ring = box.querySelector<SVGPathElement>('.go')!, go = box.querySelector<HTMLButtonElement>('[data-a=go]')!;
    let stream: MediaStream | null = null, dead = false; const before = document.activeElement as HTMLElement | null;
    const stop = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; };
    const close = (f: FaceData | null) => { if (dead) return; dead = true; stop(); removeEventListener('keydown', key, true); box.classList.add('w-leave'); box.inert = true; setTimeout(() => box.remove(), 150); before?.focus?.(); finish(f); };
    const key = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(null); } };
    const say = (t: string) => { if (msg.textContent !== t) msg.textContent = t; };
    const again = (t: string) => { stop(); box.classList.remove('live', 'busy'); say(t); go.hidden = false; go.disabled = false; go.textContent = '다시 하기'; go.focus(); };
    addEventListener('keydown', key, true); box.querySelector('[data-a=close]')!.addEventListener('click', () => close(null));
    go.addEventListener('click', () => { go.disabled = true; run().catch((e) => { console.warn('scan', e); if (!dead) again('얼굴을 만들지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.'); }); });
    document.body.append(box); go.focus();

    async function run() {
      say('준비하고 있어요'); ring.style.strokeDashoffset = '100'; const ready = landmarker(); ready.catch(() => {});
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } }); }
      catch (e) { const n = (e as Error).name; again(n === 'NotAllowedError' ? '카메라가 막혀 있어요. 주소창 옆에서 카메라를 허용하고 다시 해 주세요.' : n === 'NotReadableError' ? '다른 앱이 카메라를 쓰고 있어요. 닫고 다시 해 주세요.' : '카메라를 찾지 못했어요.'); return; }
      if (dead) { stop(); return; }
      video.srcObject = stream; await video.play(); box.classList.add('live'); go.hidden = true; const lm = await ready; if (dead) return;
      const views: View[] = [], cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true })!;
      let best: { score: number; v: View } | null = null, good = 0, last = -1, seenAt = performance.now();
      const grab = (f: { x: number; y: number; z: number }[], m: ArrayLike<number>): View => {
        const a = new Float32Array(NV * 3); for (let i = 0; i < NV; i++) { a[3 * i] = f[i].x; a[3 * i + 1] = f[i].y; a[3 * i + 2] = f[i].z; }
        return { lm: a, m: Array.from(m), w: cv.width, h: cv.height, px: cx.getImageData(0, 0, cv.width, cv.height).data };
      };
      while (!dead && views.length < 3) {
        await new Promise((r) => requestAnimationFrame(r)); if (dead) return;
        if (!stream?.active) { again('카메라가 꺼졌어요.'); return; }
        if (video.currentTime === last || !video.videoWidth) continue; last = video.currentTime;
        if (cv.width !== video.videoWidth || cv.height !== video.videoHeight) { cv.width = video.videoWidth; cv.height = video.videoHeight; } cx.drawImage(video, 0, 0);
        const r = lm.detectForVideo(cv, performance.now()), f = r.faceLandmarks?.[0], m = r.facialTransformationMatrixes?.[0]?.data as number[] | undefined, step = views.length;
        if (!f || !m) { good = 0; best = null; say(performance.now() - seenAt > 2500 ? '얼굴이 안 보여요. 밝은 곳에서 동그라미 안에 맞춰 주세요' : STEPS[step]); continue; }
        seenAt = performance.now(); const { yaw, pitch } = turned(m), b = new Map<string, number>((r.faceBlendshapes?.[0]?.categories ?? []).map((c: Shape) => [c.categoryName, c.score])), s = (k: string) => b.get(k) ?? 0;
        const tall = ((f[152].y - f[10].y) * cv.height) / Math.min(cv.width, cv.height), mid = Math.abs(f[1].x - 0.5) * (cv.width / cv.height) < 0.32 && f[10].y > 0.01 && f[152].y < 0.99;
        let hint = STEPS[step], fine = false, score = 0;
        if (tall < 0.3) hint = '조금 더 가까이 와 주세요'; else if (!mid) hint = '얼굴을 동그라미 안에 맞춰 주세요';
        else if (step === 0) { fine = Math.abs(yaw) < 9 && pitch > -16 && pitch < 14 && s('jawOpen') < 0.2 && Math.max(s('eyeBlinkLeft'), s('eyeBlinkRight')) < 0.5; score = Math.abs(yaw) + Math.abs(pitch) * 0.5 + (s('eyeBlinkLeft') + s('eyeBlinkRight')) * 12 + s('jawOpen') * 20; if (!fine && s('jawOpen') >= 0.2) hint = '입을 다물어 주세요'; }
        else { const a = step === 1 ? yaw : -yaw; fine = a > 22 && a < 48; score = Math.abs(a - 32) + Math.max(s('eyeBlinkLeft'), s('eyeBlinkRight')) * 10 + s('jawOpen') * 20; if (a >= 48) hint = '조금만 덜 돌려 주세요'; else ring.style.strokeDashoffset = String(100 - step * 33.3 - Math.max(0, Math.min(1, a / 26)) * 24); }
        say(hint); if (!fine) { good = Math.max(0, good - 1); continue; }
        if (!best || score < best.score) best = { score, v: grab(f, m) }; good++; if (step === 0) ring.style.strokeDashoffset = String(100 - Math.min(1, good / 14) * 33.3);
        if (good >= (step ? 5 : 14)) { views.push(best.v); best = null; good = 0; ring.style.strokeDashoffset = String(100 - views.length * 33.4); navigator.vibrate?.(30); }
      }
      stop(); box.classList.remove('live'); box.classList.add('busy'); say('3D로 만들고 있어요'); await wait(60);
      const hair = await hairOf(views[0]), f = await make(views, hair); views.length = 0; if (!dead) close(f);
    }
  });
}
