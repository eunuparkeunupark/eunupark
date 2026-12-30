// 마스크: 피사체·배경·물체·하늘을 사진에서 찾는다. 사진은 이 브라우저 밖으로 나가지 않는다.
// DeepLab 으로 사람인지 동물·물건인지 보고, 사람 = 셀피 세그멘터, 그 밖 = Magic Touch 로 딴다, 누른 물체 = Magic Touch (처음 쓸 때만 받는다. 1.3.0 의 새 InteractiveSegmenter 는 모델이 30MB 라 Legacy 를 쓴다).
// 하늘은 맞는 공개 모델이 없어 직접 찾는다(findSky): 위쪽에서 내려오다 결이 갑자기 생기는 곳까지를 하늘 색으로 배우고, 그 색과 이어진 곳을 모은다.
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0', MODEL = 'https://storage.googleapis.com/mediapipe-models';
const SIDE = 512; // 찾은 그림의 긴 변. 가장자리는 masks.js 셰이더가 원본에 맞춘다

const wait = {};
const once = (k, f) => wait[k] || (wait[k] = f().catch((e) => { delete wait[k]; throw e; }));
const lib = () => once('lib', async () => { const V = await import(`${CDN}/vision_bundle.mjs`); return { V, fs: await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`) }; });
const model = (k, kind, path, opt) => once(k, async () => {
  const { V, fs } = await lib(), mk = (delegate) => V[kind].createFromOptions(fs, { baseOptions: { modelAssetPath: `${MODEL}/${path}`, delegate }, outputConfidenceMasks: true, outputCategoryMask: false, ...opt });
  try { return await mk('GPU'); } catch { return mk('CPU'); }
});
const facer = () => once('facer', async () => { const { V, fs } = await lib(); return V.FaceDetector.createFromOptions(fs, { baseOptions: { modelAssetPath: `${MODEL}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`, delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: 0.7 }); });
/** 얼굴들(자동 보정용) → [{ x, y 가운데, w, h }] 0~1 */
export async function findFaces(c) {
  const W = c.width, H = c.height; return (await facer()).detect(c).detections.map(({ boundingBox: b }) => ({ x: (b.originX + b.width / 2) / W, y: (b.originY + b.height / 2) / H, w: b.width / W, h: b.height / H }));
}
const people = () => model('people', 'ImageSegmenter', 'image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite', { runningMode: 'IMAGE' });
const things = () => model('things', 'ImageSegmenter', 'image_segmenter/deeplab_v3/float32/latest/deeplab_v3.tflite', { runningMode: 'IMAGE' });
const touch = () => model('touch', 'InteractiveSegmenterLegacy', 'interactive_segmenter/magic_touch/float32/latest/magic_touch.tflite', {});
const grab = (r, i) => { const a = r.confidenceMasks.map((m, j) => { const o = j === i ? { d: m.getAsFloat32Array().slice(), w: m.width, h: m.height } : null; m.close(); return o; }); return a[i]; };
const share = (m) => { let n = 0; for (const v of m.d) if (v > 0.5) n++; return n / m.d.length; };
const flip = (m) => { for (let i = 0; i < m.d.length; i++) m.d[i] = 1 - m.d[i]; return m; };
const byTouch = async (c, x, y) => { const r = (await touch()).segment(c, { keypoint: { x, y } }), n = r.confidenceMasks.length; return grab(r, n - 1); };

const PERSON = 15; // DeepLab 의 사람 번호
async function kinds(c) { // DeepLab: 사람과 그 밖의 것(동물·탈것·병…)이 저마다 얼마나, 어디에
  const r = (await things()).segment(c), all = r.confidenceMasks, w = all[0].width, h = all[0].height, ds = all.map((m) => m.getAsFloat32Array()), n = w * h, t = new Float32Array(n), cnt = new Int32Array(ds.length), top = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let b = 0; for (let k = 1; k < ds.length; k++) if (ds[k][i] > ds[b][i]) b = k; top[i] = b; cnt[b]++; }
  let best = 0, man = cnt[PERSON] / n; for (let k = 1; k < cnt.length; k++) if (k !== PERSON && (!best || cnt[k] > cnt[best])) best = k;
  for (let i = 0; i < n; i++) t[i] = top[i] === best ? 1 : 0;
  all.forEach((m) => m.close()); return { man, thing: cnt[best] / n, m: { d: t, w, h } };
}
// 무엇인지 모르는 피사체: 여러 곳을 짚어 보고, 가운데 있고 화면 끝에 덜 닿는 한 덩어리를 고른다
async function guess(c) {
  const sky = findSky(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height), up = (x, y) => sky && sky[Math.floor(y * c.height) * c.width + Math.floor(x * c.width)] > 0.5;
  let best = null, bs = 0, left = 6;
  for (const [x, y] of [[0.5, 0.5], [0.35, 0.5], [0.65, 0.5], [0.5, 0.68], [0.5, 0.34], [0.35, 0.68], [0.65, 0.68], [0.25, 0.4], [0.75, 0.4]]) {
    if (up(x, y)) continue; if (!left--) break;
    const m = await byTouch(c, x, y); let n = 0, sx = 0, sy = 0, e = 0, soft = 0;
    for (let i = 0; i < m.d.length; i++) { if (m.d[i] > 0.12 && m.d[i] < 0.88) soft++; if (m.d[i] <= 0.5) continue; const u = i % m.w, v = (i - u) / m.w; n++; sx += u; sy += v; if (!u || !v || u === m.w - 1 || v === m.h - 1) e++; }
    const a = n / m.d.length; if (a < 0.006 || a > 0.75) continue;
    const off = Math.hypot(sx / n / m.w - 0.5, sy / n / m.h - 0.5), sc = Math.min(1, a / 0.06) * (1 - Math.min(0.9, e / (m.w + m.h) * 1.6)) * (1.1 - off) * (1 - Math.min(0.9, soft / n * 1.2));
    if (sc > bs) { bs = sc; best = m; }
  }
  if (!best) return null;
  const again = await deep(c, best), a = again ? share(again) : 0, b = share(best); return a > b * 0.8 && a < b * 1.6 ? again : best; // 한가운데를 다시 짚으면 더 깨끗하다
}
async function deep(c, m) { const d = depth(m); let b = 0; for (let i = 1; i < d.length; i++) if (d[i] > d[b]) b = i; return byTouch(c, (b % m.w + 0.5) / m.w, (Math.floor(b / m.w) + 0.5) / m.h); }
async function subject(c) {
  const k = await kinds(c);
  if (k.thing > 0.02 && k.thing > k.man * 1.5) { // 동물·물건: 가장 깊은 안쪽(가장자리에서 먼 곳)을 짚는다
    const m = await deep(c, k.m), s = share(m); return s > k.thing * 0.4 && s < 0.95 ? m : k.m;
  }
  const p = flip(grab((await people()).segment(c), 0)), s = share(p); if (s > (k.man > 0.004 ? 0.004 : 0.05)) return p;
  return guess(c);
}
function depth({ d, w, h }) { // 바깥까지의 거리(두 번 훑기)
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = d[i] > 0.5 ? 1 + Math.min(x ? o[i - 1] : 0, y ? o[i - w] : 0) : 0; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; o[i] = Math.min(o[i], 1 + Math.min(x < w - 1 ? o[i + 1] : 0, y < h - 1 ? o[i + w] : 0)); }
  return o;
}

/* ---------------- 하늘 ---------------- */
const box = (a, w, h, r) => { // 상자 평균(적분 없이 두 번 훑기)
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += a[y * w + x + r]; n++; } if (x - r - 1 >= 0) { s -= a[y * w + x - r - 1]; n--; } if (x >= 0) t[y * w + x] = s / n; } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; n++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; n--; } if (y >= 0) o[y * w + x] = s / n; } }
  return o;
};
// 가이드 필터: 거친 그림을 사진의 밝기 경계에 맞춘다
export function refine(m, g, w, h, r = 6, eps = 4e-4) {
  const mul = (a, b) => a.map((v, i) => v * b[i]), mg = box(g, w, h, r), mm = box(m, w, h, r), cg = box(mul(g, g), w, h, r), cm = box(mul(g, m), w, h, r), a = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) { a[i] = (cm[i] - mg[i] * mm[i]) / (cg[i] - mg[i] * mg[i] + eps); b[i] = mm[i] - a[i] * mg[i]; }
  const A = box(a, w, h, r), B = box(b, w, h, r); return A.map((v, i) => Math.min(1, Math.max(0, v * g[i] + B[i])));
}
const SKY_ROUGH = 0.033;
// d = RGBA. 하늘이 없으면 null
export function findSky(d, w, h) {
  const n = w * h, ch = [0, 1, 2].map((k) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d[i * 4 + k] / 255; return box(a, w, h, 1); });
  const lum = ch[0].map((v, i) => v * 0.2126 + ch[1][i] * 0.7152 + ch[2][i] * 0.0722), gr = new Float32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; for (const a of ch) gr[i] = Math.max(gr[i], Math.hypot(a[i + 1] - a[i - 1], a[i + w] - a[i - w])); }
  // 결의 문턱을 바꿔 가며 줄마다 하늘 끝을 재고, 위·아래가 저마다 가장 고른 색이 되는 문턱을 고른다
  const stat = (pick) => { const s = [0, 0, 0], q = [0, 0, 0, 0, 0, 0]; let k = 0; for (let i = 0; i < n; i++) if (pick(i)) { const r = ch[0][i], g = ch[1][i], b = ch[2][i]; s[0] += r; s[1] += g; s[2] += b; q[0] += r * r; q[1] += g * g; q[2] += b * b; q[3] += r * g; q[4] += r * b; q[5] += g * b; k++; } if (k < 20) return null; const m = s.map((v) => v / k); return { k, m, c: [q[0] / k - m[0] ** 2, q[1] / k - m[1] ** 2, q[2] / k - m[2] ** 2, q[3] / k - m[0] * m[1], q[4] / k - m[0] * m[2], q[5] / k - m[1] * m[2]] }; };
  let best = null, bs = -Infinity;
  for (let t = 0.03; t < 0.5; t *= 1.22) {
    const e = new Int32Array(w); for (let x = 0; x < w; x++) { let y = 0; while (y < h && gr[y * w + x] < t) y++; e[x] = y; }
    let a = 0; for (const v of e) a += v; a /= w * h; if (a < 0.04 || a > 0.985) continue;
    const S = stat((i) => Math.floor(i / w) < e[i % w]), G = stat((i) => Math.floor(i / w) >= e[i % w]); if (!S || !G) continue;
    const far = Math.hypot(S.m[0] - G.m[0], S.m[1] - G.m[1], S.m[2] - G.m[2]), sp = (S.c[0] + S.c[1] + S.c[2]) * 2 + (G.c[0] + G.c[1] + G.c[2]) * 0.6, score = (far * far + 0.004) / (sp + 0.004) * Math.sqrt(a);
    if (score > bs) { bs = score; best = { e, S, G }; }
  }
  if (!best) return null; const { e, S, G } = best, L = (m) => m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722, blue = (m) => m[2] - m[0];
  if (L(S.m) < L(G.m) - 0.02 && blue(S.m) < blue(G.m) + 0.03) return null; // 땅보다 어둡고 파랗지도 않으면 하늘이 아니다
  // 높이에 따라 달라지는 하늘 색: 가로 띠마다 평균
  const B = 12, sum = Array.from({ length: B }, () => [0, 0, 0, 0]); for (let i = 0; i < n; i++) { const y = Math.floor(i / w); if (y < e[i % w]) { const b = sum[Math.min(B - 1, Math.floor(y / h * B))]; for (let k = 0; k < 3; k++) b[k] += ch[k][i]; b[3]++; } }
  const col = []; for (let b = 0; b < B; b++) col[b] = sum[b][3] > w * 0.3 ? sum[b].slice(0, 3).map((v) => v / sum[b][3]) : b ? col[b - 1] : S.m;
  const low = e.reduce((a, v) => Math.max(a, v), 0), sd = Math.sqrt((S.c[0] + S.c[1] + S.c[2]) / 3), tol = 0.07 + sd * 1.3, near = new Float32Array(n);
  for (let i = 0; i < n; i++) { const y = Math.floor(i / w), c = col[Math.min(B - 1, Math.floor(y / h * B))]; const far = Math.hypot(ch[0][i] - c[0], ch[1][i] - c[1], ch[2][i] - c[2]); near[i] = y < e[i % w] && far < 0.1 + sd * 1.9 ? 1 : y < low + h * 0.03 && far < tol && gr[i] < 0.22 ? 1 : 0; }
  // 위쪽과 이어진 큰 덩어리, 그리고 그 근처의 작은 틈(나뭇잎 사이)만
  const seen = new Uint8Array(n), out = new Float32Array(n), st = []; for (let x = 0; x < w; x++) if (near[x]) { seen[x] = 1; st.push(x); }
  while (st.length) { const i = st.pop(), x = i % w, y = (i - x) / w; out[i] = 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2]]) { const u = x + a, v = y + b; if (u < 0 || v < 0 || u >= w || v >= h) continue; const j = v * w + u; if (near[j] && !seen[j]) { seen[j] = 1; st.push(j); } } }
  // 하늘 같지 않으면(나뭇잎 초록, 어두운 갈색, 결이 많은 따뜻한 색 = 털·살갗) 없다고 한다
  const O = stat((i) => out[i] > 0); if (!O) return null; let rough = 0; for (let i = 0; i < n; i++) if (out[i]) rough += gr[i]; rough /= O.k;
  const [R, Gr, Bl] = O.m; if ((Gr > R + 0.08 && Gr >= Bl) || (R > Bl + 0.08 && (L(O.m) < 0.25 || rough > SKY_ROUGH))) return null;
  return refine(out, lum, w, h);
}

/* ---------------- 바깥에서 부르는 것 ---------------- */
// kind = subject · background · object(누른 자리 at) · sky → 회색 JPEG(data URL), 못 찾으면 ''
export async function findArea(kind, src, sw, sh, at) {
  const k = Math.min(1, SIDE / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, w, h); const px = x.getImageData(0, 0, w, h);
  let m;
  if (kind === 'sky') m = { d: findSky(px.data, w, h), w, h };
  else { m = kind === 'object' ? await byTouch(c, at[0], at[1]) : await subject(c); }
  if (!m || !m.d || share(m) < 0.002) return '';
  if (kind === 'background') flip(m);
  const o = document.createElement('canvas'); o.width = m.w; o.height = m.h; const y = o.getContext('2d'), im = y.createImageData(m.w, m.h);
  for (let i = 0; i < m.d.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = m.d[i] * 255; im.data[i * 4 + 3] = 255; }
  y.putImageData(im, 0, 0); return o.toDataURL('image/jpeg', 0.86);
}
