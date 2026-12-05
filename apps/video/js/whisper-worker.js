// Video Edit — 음성 인식 워커. transformers.js + Whisper(ONNX)를 브라우저 안에서 돌린다(처음 한 번 모델을 받는다).
// 받는 것: { type:'run', audio: Float32Array(16kHz mono), model, language }
// 보내는 것: {type:'load', progress} · {type:'chunk', i, n, segments:[{start,end,text}]} · {type:'done'} · {type:'error', message}
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

env.allowLocalModels = false;
let asr = null, asrModel = '';
const SR = 16000, WIN = 28 * SR, LOOK = 3 * SR;

async function getAsr(model) {
  if (asr && asrModel === model) return asr;
  const files = {};
  const progress_callback = (p) => {
    if (p.status === 'progress' && p.file) { files[p.file] = [p.loaded || 0, p.total || 0]; }
    if (p.status === 'progress' || p.status === 'done') {
      const v = Object.values(files); const tot = v.reduce((s, x) => s + x[1], 0), got = v.reduce((s, x) => s + x[0], 0);
      postMessage({ type: 'load', progress: tot ? got / tot : 0 });
    }
  };
  let gpu = false;
  try { gpu = !!(self.navigator.gpu && await self.navigator.gpu.requestAdapter()); } catch { gpu = false; }
  try {
    asr = gpu ? await pipeline('automatic-speech-recognition', model, { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' }, progress_callback })
      : await pipeline('automatic-speech-recognition', model, { dtype: 'q8', progress_callback });
  } catch (e) {
    if (!gpu) throw e;
    asr = await pipeline('automatic-speech-recognition', model, { dtype: 'q8', progress_callback });
  }
  asrModel = model; return asr;
}

// 28초 창으로 자르되, 끝 3초 안에서 가장 조용한 곳에서 자른다(말이 잘리지 않게).
function windows(a) {
  const out = []; let s = 0;
  while (s < a.length) {
    let e = Math.min(a.length, s + WIN);
    if (e < a.length) {
      let best = e, be = Infinity; const step = SR / 50;
      for (let p = e - LOOK; p < e; p += step) { let en = 0; for (let k = p; k < p + step; k++) en += a[k] * a[k]; if (en < be) { be = en; best = p; } }
      e = best;
    }
    out.push([s, e]); s = e;
  }
  return out;
}

self.onmessage = async (ev) => {
  const m = ev.data; if (!m || m.type !== 'run') return;
  try {
    const run = await getAsr(m.model || 'onnx-community/whisper-base');
    postMessage({ type: 'load', progress: 1 });
    const ws = windows(m.audio);
    for (let i = 0; i < ws.length; i++) {
      const [s, e] = ws[i], part = m.audio.subarray(s, e), off = s / SR, len = (e - s) / SR;
      let quiet = true; for (let k = 0; k < part.length; k += 160) if (Math.abs(part[k]) > 0.01) { quiet = false; break; }
      let segments = [];
      if (!quiet) {
        const opt = { return_timestamps: true, task: 'transcribe' }; if (m.language) opt.language = m.language;
        const r = await run(part, opt);
        segments = (r.chunks || []).map((c) => {
          const [a, b] = c.timestamp || [0, null];
          return { start: +(off + Math.max(0, a || 0)).toFixed(2), end: +(off + Math.min(len, b == null ? len : b)).toFixed(2), text: String(c.text || '').trim() };
        }).filter((x) => x.text && x.end > x.start);
        if (!segments.length && r.text && r.text.trim()) segments = [{ start: +off.toFixed(2), end: +(off + len).toFixed(2), text: r.text.trim() }];
      }
      postMessage({ type: 'chunk', i, n: ws.length, segments });
    }
    postMessage({ type: 'done' });
  } catch (e) {
    postMessage({ type: 'error', message: String(e && e.message || e) });
  }
};
