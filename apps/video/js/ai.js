// Video Edit — AI 사람 인식. MediaPipe tasks-vision(처음 쓸 때만 CDN 에서 받는다)으로
// 사람 영역(셀피 세그멘터)과 사람별 관절(포즈)을 찾아, 셰이더에 넘길 마스크 캔버스(R 사람, G 뼈대)를 만든다.
const AIX = (() => {
  const VER = '1.3.0';
  const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
  const M_SEG = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
  const M_POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
  const MAXS = 384; // 인식에 쓰는 이미지 긴 변
  let state = 'idle', loading = null, detector = null, err = '';
  const subs = new Set();
  const notify = () => subs.forEach((f) => { try { f(state); } catch {} });

  function load() {
    if (detector) return Promise.resolve();
    if (loading) return loading;
    state = 'loading'; err = ''; notify();
    loading = (async () => {
      const V = await import(`${CDN}/vision_bundle.mjs`);
      const fs = await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      const make = (delegate) => Promise.all([
        V.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetPath: M_SEG, delegate }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false }),
        V.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_POSE, delegate }, runningMode: 'IMAGE', numPoses: 4, outputSegmentationMasks: true, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4 }),
      ]);
      let seg, pose;
      try { [seg, pose] = await make('GPU'); } catch { [seg, pose] = await make('CPU'); }
      const grab = (m) => { const o = { d: m.getAsFloat32Array().slice(), w: m.width, h: m.height }; m.close(); return o; };
      detector = (img) => {
        const out = { person: null, people: [] };
        const sr = seg.segment(img);
        if (sr.confidenceMasks && sr.confidenceMasks.length) {
          const bg = grab(sr.confidenceMasks[0]); for (let i = 0; i < bg.d.length; i++) bg.d[i] = 1 - bg.d[i];
          out.person = bg; for (const m of sr.confidenceMasks.slice(1)) m.close();
        }
        const pr = pose.detect(img);
        (pr.landmarks || []).forEach((lm, i) => { const m = pr.segmentationMasks && pr.segmentationMasks[i]; out.people.push({ lm: lm.map((q) => ({ x: q.x, y: q.y, v: q.visibility ?? 1 })), mask: m ? grab(m) : null }); });
        for (const m of (pr.segmentationMasks || []).slice(out.people.length)) m.close();
        return out;
      };
    })().then(() => { state = 'ready'; notify(); }, (e) => { console.error('AI', e); state = 'error'; err = String(e && e.message || e); loading = null; notify(); throw e; });
    return loading;
  }

  // ---- 프레임별 인식 결과 캐시 ----
  const cache = new Map(), last = new Map(), lastAt = new Map();
  const inCv = document.createElement('canvas');
  function frameKey(c, t) {
    if (c.live) return `l${c.id}|${Math.floor(performance.now() / 70)}`; // Record 창 미리보기: 70ms 마다 새로 인식
    if (c.kind === 'adjust') return `a${c.id}|${Math.round(t * 30)}`;
    if (c.kind === 'image') return `i${c.media && c.media.key}`;
    return `v${c.media && c.media.key}|${Math.round(mediaTime(c, t) * 30)}`;
  }
  function detect(src) {
    const sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height;
    if (!sw || !sh) return null;
    const k = Math.min(1, MAXS / Math.max(sw, sh)), w = Math.max(8, Math.round(sw * k)), h = Math.max(8, Math.round(sh * k));
    if (inCv.width !== w || inCv.height !== h) { inCv.width = w; inCv.height = h; }
    const x = inCv.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, w, h); x.drawImage(src, 0, 0, w, h);
    const r = detector(inCv); if (!r) return null;
    r.w = w; r.h = h;
    for (const p of r.people) { const vis = p.lm.filter((q) => q.v > 0.3); const ps = vis.length ? vis : p.lm; p.cx = ps.reduce((s, q) => s + q.x, 0) / ps.length; p.cy = ps.reduce((s, q) => s + q.y, 0) / ps.length; }
    return r;
  }
  function resultFor(c, src, t) {
    const key = frameKey(c, t);
    if (cache.has(key)) { const r = cache.get(key); cache.delete(key); cache.set(key, r); last.set(c.id, r); return r; }
    // 재생 중 미리보기는 너무 자주 인식하지 않는다(직전 결과를 쓴다). 내보내기·정지 화면은 매 프레임 정확히.
    const now = performance.now();
    if (!api.exact && typeof playing !== 'undefined' && playing && last.has(c.id) && now - (lastAt.get(c.id) || 0) < 70) return last.get(c.id);
    let r = null; try { r = detect(src); } catch (e) { console.warn('AI detect', e); }
    if (!r) return last.get(c.id) || null;
    cache.set(key, r); if (cache.size > 180) cache.delete(cache.keys().next().value);
    last.set(c.id, r); lastAt.set(c.id, now); return r;
  }

  // ---- 대상 사람 고르기 (가장 가까운 사람을 따라간다) ----
  const track = new Map();
  function targetOf(c, fx, r, t) {
    if (fx.target !== 'pick' || fx.px === undefined) return null;
    let tr = track.get(c.id + fx.id);
    if (!tr || Math.abs(t - tr.t) > 0.5 || tr.px !== fx.px || tr.py !== fx.py) tr = { x: fx.px, y: fx.py, px: fx.px, py: fx.py };
    let best = null, bd = Infinity;
    for (const p of r.people) { const d = Math.hypot(p.cx - tr.x, p.cy - tr.y); if (d < bd) { bd = d; best = p; } }
    if (best && bd < 0.35) { tr.x = best.cx; tr.y = best.cy; } else best = null;
    tr.t = t; track.set(c.id + fx.id, tr); return best || 'none';
  }

  // ---- 마스크 캔버스: R 사람, G 뼈대 ----
  const outs = new Map(), skCv = document.createElement('canvas');
  const V = (p, i) => p.lm[i] && p.lm[i].v > 0.3 ? p.lm[i] : null;
  const mid = (a, b) => a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: 1 } : null;
  function drawSkeleton(x, p, w, h) {
    const P = (i) => { const q = V(p, i); return q ? [q.x * w, q.y * h] : null; };
    const ls = P(11), rs = P(12), lh = P(23), rh = P(24);
    const sw = ls && rs ? Math.hypot(ls[0] - rs[0], ls[1] - rs[1]) : (lh && rh ? Math.hypot(lh[0] - rh[0], lh[1] - rh[1]) * 1.4 : h * 0.15);
    const lw = Math.max(1.2, sw * 0.055);
    x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = lw; x.shadowColor = '#fff'; x.shadowBlur = lw * 2.5;
    const line = (a, b, wk = 1) => { if (!a || !b) return; x.lineWidth = lw * wk; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
    const twin = (a, b) => { if (!a || !b) return; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, o = lw * 0.6; const nx = -dy / L * o, ny = dx / L * o; line([a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], 0.6); line([a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], 0.6); };
    const joint = (a, r = 0.8) => { if (!a) return; x.beginPath(); x.arc(a[0], a[1], lw * r, 0, Math.PI * 2); x.fill(); };
    const sm = ls && rs ? [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2] : null, hm = lh && rh ? [(lh[0] + rh[0]) / 2, (lh[1] + rh[1]) / 2] : null;
    // 두개골
    const le = P(2) || P(1), re = P(5) || P(4), lear = P(7), rear = P(8), nose = P(0);
    const eyes = le && re ? [(le[0] + re[0]) / 2, (le[1] + re[1]) / 2] : nose;
    if (eyes) {
      const ed = le && re ? Math.hypot(le[0] - re[0], le[1] - re[1]) : sw * 0.2;
      const hw = lear && rear ? Math.hypot(lear[0] - rear[0], lear[1] - rear[1]) * 0.62 : ed * 1.6;
      const up = sm ? Math.atan2(eyes[1] - sm[1], eyes[0] - sm[0]) + Math.PI / 2 : 0;
      x.save(); x.translate(eyes[0], eyes[1]); x.rotate(up);
      x.lineWidth = lw * 0.9;
      x.beginPath(); x.ellipse(0, -hw * 0.35, hw, hw * 1.12, 0, Math.PI * 0.85, Math.PI * 2.15); x.stroke(); // 머리뼈
      x.beginPath(); x.moveTo(-hw * 0.82, hw * 0.25); x.quadraticCurveTo(-hw * 0.75, hw * 0.95, 0, hw * 1.05); x.quadraticCurveTo(hw * 0.75, hw * 0.95, hw * 0.82, hw * 0.25); x.stroke(); // 턱
      x.globalAlpha = 0.35; x.beginPath(); x.ellipse(0, -hw * 0.2, hw * 0.95, hw * 1.05, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
      x.globalCompositeOperation = 'destination-out'; x.shadowBlur = 0;
      for (const sx of [-1, 1]) { x.beginPath(); x.ellipse(sx * ed * 0.55, 0, ed * 0.36, ed * 0.3, 0, 0, Math.PI * 2); x.fill(); }
      x.beginPath(); x.moveTo(0, ed * 0.25); x.lineTo(-ed * 0.16, ed * 0.6); x.lineTo(ed * 0.16, ed * 0.6); x.closePath(); x.fill();
      x.globalCompositeOperation = 'source-over'; x.shadowBlur = lw * 2.5;
      for (const sx of [-1, 1]) { x.beginPath(); x.ellipse(sx * ed * 0.55, 0, ed * 0.36, ed * 0.3, 0, 0, Math.PI * 2); x.lineWidth = lw * 0.5; x.stroke(); }
      x.lineWidth = lw * 0.35; for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(i * ed * 0.14, hw * 0.62); x.lineTo(i * ed * 0.14, hw * 0.82); x.stroke(); }
      x.beginPath(); x.moveTo(-ed * 0.5, hw * 0.72); x.lineTo(ed * 0.5, hw * 0.72); x.stroke();
      x.restore();
      if (sm) { const nb = [eyes[0] + (sm[0] - eyes[0]) * 0.55, eyes[1] + (sm[1] - eyes[1]) * 0.55]; for (let k = 0; k <= 3; k++) joint([nb[0] + (sm[0] - nb[0]) * k / 3, nb[1] + (sm[1] - nb[1]) * k / 3], 0.7); }
    }
    // 척추 · 갈비뼈 · 골반
    if (sm && hm) {
      for (let k = 0; k <= 10; k++) joint([sm[0] + (hm[0] - sm[0]) * k / 10, sm[1] + (hm[1] - sm[1]) * k / 10], 0.65);
      const dx = hm[0] - sm[0], dy = hm[1] - sm[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      for (let k = 1; k <= 6; k++) {
        const f = 0.08 + k * 0.085, cx = sm[0] + dx * f, cy = sm[1] + dy * f, rw = sw * (0.42 - Math.abs(k - 2.5) * 0.03);
        for (const s of [-1, 1]) { x.lineWidth = lw * 0.55; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + nx * rw * s * 1.05 + dx * 0.02, cy + ny * rw * s * 1.05 + dy * 0.02, cx + nx * rw * s * 0.8 + dx * 0.09, cy + ny * rw * s * 0.8 + dy * 0.09); x.stroke(); }
      }
      if (lh && rh) { x.lineWidth = lw * 0.8; x.beginPath(); x.moveTo(lh[0], lh[1]); x.quadraticCurveTo(hm[0] - dx * 0.25, hm[1] - dy * 0.25, rh[0], rh[1]); x.quadraticCurveTo(hm[0] + dx * 0.2, hm[1] + dy * 0.2, lh[0], lh[1]); x.stroke(); }
    }
    if (sm) { line(ls, sm, 0.8); line(rs, sm, 0.8); }
    // 팔다리
    line(ls, P(13)); line(rs, P(14)); twin(P(13), P(15)); twin(P(14), P(16));
    for (const [w0, ...fs] of [[15, 17, 19, 21], [16, 18, 20, 22]]) for (const f of fs) line(P(w0), P(f), 0.45);
    line(lh, P(25), 1.15); line(rh, P(26), 1.15); twin(P(25), P(27)); twin(P(26), P(28));
    line(P(27), P(29), 0.6); line(P(29), P(31), 0.6); line(P(28), P(30), 0.6); line(P(30), P(32), 0.6);
    for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) joint(P(i), 0.9);
    x.shadowBlur = 0;
  }
  function compose(c, r, fx, t) {
    const w = r.w, h = r.h;
    let o = outs.get(c.id); if (!o) { o = document.createElement('canvas'); outs.set(c.id, o); }
    if (o.width !== w || o.height !== h) { o.width = w; o.height = h; }
    const tgt = targetOf(c, fx, r, t);
    const people = tgt === null ? r.people : tgt === 'none' ? [] : [tgt];
    if (skCv.width !== w || skCv.height !== h) { skCv.width = w; skCv.height = h; }
    const sx = skCv.getContext('2d', { willReadFrequently: true }); sx.clearRect(0, 0, w, h);
    if (fx.type === 'xray' || api.allBones) for (const p of people) drawSkeleton(sx, p, w, h);
    const sk = sx.getImageData(0, 0, w, h).data;
    const ox = o.getContext('2d', { willReadFrequently: true }); const im = ox.createImageData(w, h), d = im.data;
    const masks = tgt === null ? (r.person ? [r.person] : r.people.map((p) => p.mask).filter(Boolean)) : people.map((p) => p.mask).filter(Boolean);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 0;
      for (const mk of masks) { const v = mk.d[Math.min(mk.h - 1, (y * mk.h / h) | 0) * mk.w + Math.min(mk.w - 1, (x * mk.w / w) | 0)]; if (v > m) m = v; }
      const i = (y * w + x) * 4; d[i] = Math.min(255, Math.max(0, Math.round((m - 0.15) / 0.7 * 255))); d[i + 1] = sk[i + 3]; d[i + 2] = 0; d[i + 3] = 255;
    }
    ox.putImageData(im, 0, 0);
    return o;
  }

  const api = {
    exact: false, picking: null, allBones: false,
    get state() { return state; }, get error() { return err; },
    load, onChange: (f) => subs.add(f),
    // 테스트·다른 인식기 주입: fn(canvas) → { person:{d,w,h}|null, people:[{lm:[{x,y,v}], mask:{d,w,h}}] }
    useDetector(fn) { detector = fn; state = 'ready'; loading = Promise.resolve(); cache.clear(); last.clear(); notify(); },
    fxOf: (c) => (c.fx || []).find((f) => f.on !== false && f.amount > 0 && EFFECTS[EFFECT_INDEX[f.type]] && EFFECTS[EFFECT_INDEX[f.type]].ai),
    // 클립 c 를 src 로 그릴 때 쓸 마스크 (없으면 null: 모델을 받는 중이거나 AI 효과가 없다)
    maskFor(c, src, t) {
      const fx = api.fxOf(c); if (!fx || !src) return null;
      if (!detector) { if (state === 'idle') load().catch(() => {}); return null; }
      const r = resultFor(c, src, t); if (!r) return null;
      return compose(c, r, fx, t);
    },
    resultFor,
    clearCache() { cache.clear(); last.clear(); track.clear(); },
    // 썸네일용 가짜 사람(타원 + 뼈대)
    demoMask(w, h) {
      const o = document.createElement('canvas'); o.width = w; o.height = h; const x = o.getContext('2d');
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#f00';
      x.beginPath(); x.ellipse(w * 0.5, h * 0.3, h * 0.11, h * 0.14, 0, 0, Math.PI * 2); x.fill();
      x.beginPath(); x.ellipse(w * 0.5, h * 0.72, h * 0.2, h * 0.36, 0, 0, Math.PI * 2); x.fill();
      x.globalCompositeOperation = 'lighter'; x.strokeStyle = '#0f0'; x.lineWidth = Math.max(1, h * 0.02); x.lineCap = 'round';
      x.beginPath(); x.arc(w * 0.5, h * 0.29, h * 0.08, 0, Math.PI * 2); x.moveTo(w * 0.5, h * 0.42); x.lineTo(w * 0.5, h * 0.85);
      for (let k = 0; k < 4; k++) { const y = h * (0.5 + k * 0.06); x.moveTo(w * 0.5 - h * 0.13, y); x.lineTo(w * 0.5 + h * 0.13, y); }
      x.stroke(); return o;
    },
  };
  return api;
})();
