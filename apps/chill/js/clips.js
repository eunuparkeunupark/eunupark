// 큰 조각(영상·목소리)을 DataChannel 로 모두에게: 따라해보세요!(copydance.js)·더빙 게임(dubui.js) 공용. 서버 저장 없음.
// 머리 'cdh' {k, id, n, ty}(JSON) 뒤에 바이너리 조각 n 개: 앞 4바이트 = id, 나머지 = 바이트(16KB). k = `${판 id}:${번호}`
export const clips = new Map(); // k → { url, blob, from }
const BIN = 16 * 1024, MAXN = 4000, OK = /^(video\/(webm|mp4|x-matroska)|audio\/x-pcm)$/;
const kind = (t) => String(t || '').split(';')[0];
export function keep(k, blob, from) { if (!clips.has(k)) clips.set(k, { blob, url: URL.createObjectURL(blob), from }); }
export async function sendClip(call, key, blob, onUp) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const id = (Math.random() * 0xffffffff) >>> 0, n = Math.max(1, Math.ceil(buf.length / BIN));
  call.broadcast({ t: 'cdh', k: key, id, n, ty: kind(blob.type) || 'video/webm' });
  for (let i = 0; i < n; i++) {
    const part = buf.subarray(i * BIN, (i + 1) * BIN), msg = new Uint8Array(4 + part.length);
    new DataView(msg.buffer).setUint32(0, id); msg.set(part, 4);
    call.broadcastBin(msg.buffer);
    if (i % 16 === 15) { await call.drain(); if (onUp) onUp(i / n); }
  }
  await call.drain(0);
}
const bins = new Map(); // `${uid}:${id}` → { k, n, ty, got: [] }
export function onClipData(uid, m) {
  if (m.t === 'cdh') {
    if (typeof m.k !== 'string' || m.k.length > 40 || clips.has(m.k) || !(m.n > 0 && m.n < MAXN) || !OK.test(kind(m.ty))) return;
    for (const [k, B] of bins) if (k.startsWith(uid + ':') && B.k === m.k) bins.delete(k); // 다시 보낸 것
    bins.set(`${uid}:${m.id >>> 0}`, { k: m.k, n: m.n, ty: kind(m.ty), got: [] });
    return;
  }
  if (m.t !== 'bin' || !(m.b instanceof ArrayBuffer) || m.b.byteLength < 4) return;
  const key = `${uid}:${new DataView(m.b).getUint32(0)}`, B = bins.get(key); if (!B) return;
  B.got.push(new Uint8Array(m.b, 4)); // 한 사람이 보낸 조각은 순서대로 온다(ordered DataChannel)
  if (B.got.length < B.n) return;
  bins.delete(key); keep(B.k, new Blob(B.got, { type: B.ty }), uid);
}
export const arriving = (k) => { for (const B of bins.values()) if (B.k === k) return B.got.length / B.n; return 0; };
// 이번 판 것만 남긴다
export function forget(id) {
  for (const [k, c] of clips) if (!k.startsWith(id + ':')) { URL.revokeObjectURL(c.url); clips.delete(k); }
  for (const [k, B] of bins) if (!B.k.startsWith(id + ':')) bins.delete(k);
}

// ── 녹화: 스트림을 ms 동안(또는 stop() 할 때까지) ──
const MIMES = (a) => (a ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'] : ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']);
export function recorder(stream, bps) {
  const mime = MIMES(stream.getAudioTracks().length > 0).find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: bps }), chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((r) => { rec.onstop = () => r(new Blob(chunks, { type: kind(rec.mimeType || mime || 'video/webm') })); });
  rec.start(500);
  return { stop() { if (rec.state !== 'inactive') rec.stop(); return done; } };
}
export async function record(stream, ms, bps) { const r = recorder(stream, bps); await new Promise((q) => setTimeout(q, ms)); return r.stop(); }
