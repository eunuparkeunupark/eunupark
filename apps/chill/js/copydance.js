// 따라해보세요!(js/games/copy.js)의 영상 쪽: 춤 리스트(data/dances/list.json + <id>.mp4), 차례인 사람의 캠 녹화(MediaRecorder),
// 녹화한 영상을 DataChannel 조각('cdc')으로 모두에게, 무대 패널 안 영상(보기·카운트다운·녹화·처음부터 다시 보기·원본 vs 마지막),
// 원본 음악, AI 점수(호스트 브라우저가 MediaPipe Pose 로 원본과 마지막 사람 춤의 팔다리 방향을 비교, 100점 만점).
// 춤 추가: data/dances/<id>.mp4 를 넣고 list.json 에 { "id", "name", "dur"(초, 20 까지 씀) } 한 줄.
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const base = new URL('../data/dances/', import.meta.url).href;
export const danceURL = (id) => `${base}${encodeURIComponent(id)}.mp4`;

// ── 춤 리스트 ──
let list = null, listP = null;
export function loadDances() {
  return (listP ||= fetch(`${base}list.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : [])).catch(() => [])
    .then((a) => { list = (Array.isArray(a) ? a : []).filter((d) => d && /^[\w-]{1,40}$/.test(d.id)); return list; }));
}
export const danceById = (id) => (list || []).find((d) => d.id === id) || null;
loadDances();

let A = null; // { call, games, me, nameOf, toast }
const clips = new Map(); // `${game id}:${i}` → { url, blob }
const parts = new Map();
const done = new Set(); // 이번 판에서 이미 한 일(`${id}:${i}:watching` …)

export function initCopy(o) { A = o; }

// ── 영상 주고받기 ──
// 머리 'cdh' {k, id, n, ty}(JSON) 뒤에 바이너리 조각 n 개: 앞 4바이트 = id, 나머지 = 영상 바이트(16KB). 예전 글자 조각 'cdc' 도 받음.
const CH = 16000, BIN = 16 * 1024;
async function sendClip(key, blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const id = (Math.random() * 0xffffffff) >>> 0, n = Math.max(1, Math.ceil(buf.length / BIN));
  A.call.broadcast({ t: 'cdh', k: key, id, n, ty: blob.type || 'video/webm' });
  for (let i = 0; i < n; i++) {
    const part = buf.subarray(i * BIN, (i + 1) * BIN), msg = new Uint8Array(4 + part.length);
    new DataView(msg.buffer).setUint32(0, id); msg.set(part, 4);
    A.call.broadcastBin(msg.buffer);
    if (i % 16 === 15) await A.call.drain();
  }
  await A.call.drain(0);
}
const bins = new Map(); // `${uid}:${id}` → { k, n, ty, got: [] }
export function onClipData(uid, m) {
  if (m.t === 'cdh') {
    if (typeof m.k !== 'string' || clips.has(m.k) || !(m.n > 0 && m.n < 4000) || !/^video\/(webm|mp4|x-matroska)/.test(m.ty || '')) return;
    bins.set(`${uid}:${m.id >>> 0}`, { k: m.k, n: m.n, ty: m.ty, got: [] });
    return;
  }
  if (m.t === 'bin') {
    if (!(m.b instanceof ArrayBuffer) || m.b.byteLength < 4) return;
    const key = `${uid}:${new DataView(m.b).getUint32(0)}`, B = bins.get(key); if (!B) return;
    B.got.push(new Uint8Array(m.b, 4)); // 한 사람이 보낸 조각은 순서대로 온다(ordered DataChannel)
    if (B.got.length < B.n) return;
    bins.delete(key);
    if (clips.has(B.k)) return;
    const b = new Blob(B.got, { type: B.ty });
    clips.set(B.k, { blob: b, url: URL.createObjectURL(b) });
    return;
  }
  if (m.t !== 'cdc' || typeof m.k !== 'string' || clips.has(m.k)) return;
  const P = parts.get(m.k) || { n: m.n, got: new Array(m.n), c: 0 };
  if (!P.got[m.i]) { P.got[m.i] = m.d; P.c++; } parts.set(m.k, P);
  if (P.c < P.n) return;
  parts.delete(m.k);
  const url = P.got.join('');
  if (!/^data:video\/(webm|mp4|x-matroska)[;,]/.test(url)) return;
  fetch(url).then((r) => r.blob()).then((b) => { clips.set(m.k, { blob: b, url: URL.createObjectURL(b) }); });
}
function forget(id) { for (const [k, c] of clips) if (!k.startsWith(id + ':')) { URL.revokeObjectURL(c.url); clips.delete(k); } }

// ── 녹화 ──
const MIMES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'];
async function record(stream, ms) {
  const mime = MIMES.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  const rec = new MediaRecorder(new MediaStream(stream.getVideoTracks()), { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 700000 });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  rec.start(500);
  await new Promise((r) => setTimeout(r, ms));
  rec.stop(); await stopped;
  return new Blob(chunks, { type: (rec.mimeType || mime || 'video/webm').split(';')[0] });
}

// ── AI 점수: MediaPipe Pose(처음 쓸 때 CDN 에서) ──
const VER = '1.3.0';
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}`;
const M_POSE = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task';
let lmP = null;
function landmarker() {
  return (lmP ||= (async () => {
    const V = await import(`${CDN}/vision_bundle.mjs`);
    const fs = await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
    const make = (delegate) => V.PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: M_POSE, delegate }, runningMode: 'IMAGE', numPoses: 1, minPoseDetectionConfidence: 0.4, minPosePresenceConfidence: 0.4 });
    try { return await make('GPU'); } catch { return await make('CPU'); }
  })().catch((e) => { lmP = null; throw e; }));
}
// 팔·다리 8개 + 어깨선·몸통 2개: 2D 방향(단위 벡터). 보이지 않는 마디는 null
const LIMBS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28], [11, 12], [11, 23], [12, 24]];
const MIRROR = { 11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 23: 24, 24: 23, 25: 26, 26: 25, 27: 28, 28: 27 };
function feat(lm, mirror) {
  if (!lm) return null;
  const P = (i) => { const q = lm[mirror ? MIRROR[i] ?? i : i]; return q && (q.visibility ?? 1) > 0.45 ? { x: mirror ? 1 - q.x : q.x, y: q.y } : null; };
  return LIMBS.map(([a, b]) => { const p = P(a), q = P(b); if (!p || !q) return null; const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; });
}
// 영상을 소리 없이 1배속으로 틀며 0.1초마다 자세를 찾는다
async function track(url, dur) {
  const lm = await landmarker();
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  Object.assign(v.style, { position: 'fixed', left: '-10px', top: '-10px', width: '4px', height: '4px', opacity: '0', pointerEvents: 'none' });
  document.body.appendChild(v);
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  const out = [];
  try {
    await v.play();
    await new Promise((res) => {
      let last = -1;
      const step = () => {
        if (v.ended || v.currentTime >= dur || v.error) return res();
        if (v.currentTime !== last && v.videoWidth) {
          last = v.currentTime;
          const k = Math.min(1, 384 / Math.max(v.videoWidth, v.videoHeight));
          cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
          g.drawImage(v, 0, 0, cv.width, cv.height);
          try { const r = lm.detect(cv); out.push({ t: last, lm: r.landmarks && r.landmarks[0] ? r.landmarks[0].map((q) => ({ x: q.x, y: q.y, visibility: q.visibility })) : null }); } catch {}
        }
        setTimeout(step, 100);
      };
      step();
      setTimeout(res, (dur + 8) * 1000);
    });
  } finally { v.pause(); v.remove(); }
  return out;
}
// 원본 A 와 춤 B: 0.1초 칸으로 맞추고 ±1.2초 안에서 가장 잘 맞는 시차, B 는 거울 모습도 비교(따라 출 때 좌우가 바뀌기 쉬움)
export function compare(A0, B0, dur) {
  const N = Math.max(1, Math.round(dur * 10));
  const grid = (seq, mirror) => { const g = new Array(N).fill(null); for (const f of seq) { const k = Math.round(f.t * 10); if (k >= 0 && k < N && !g[k]) g[k] = feat(f.lm, mirror); } for (let k = 1; k < N; k++) if (!g[k] && g[k - 1]) g[k] = g[k - 1]; return g; };
  const a = grid(A0, false);
  const have = a.filter(Boolean).length; if (!have) return null;
  let best = 0;
  for (const mirror of [false, true]) {
    const b = grid(B0, mirror);
    for (let lag = -12; lag <= 12; lag++) {
      let sum = 0, cnt = 0;
      for (let k = 0; k < N; k++) {
        const fa = a[k]; if (!fa) continue;
        const fb = b[k + lag]; cnt++;
        if (!fb) continue; // 사람이 안 보이면 0점 칸
        let s = 0, n = 0;
        for (let j = 0; j < fa.length; j++) { if (!fa[j] || !fb[j]) continue; const c = fa[j][0] * fb[j][0] + fa[j][1] * fb[j][1]; s += Math.max(0, c) ** 2; n++; }
        if (n) sum += s / n;
      }
      if (cnt) best = Math.max(best, sum / cnt);
    }
  }
  // 아무렇게나 서 있어도 0.35 쯤 나와서 0.35 → 0점, 0.95 → 100점으로 편다
  return Math.round(Math.max(0, Math.min(1, (best - 0.35) / 0.6)) * 100);
}
async function score(s) {
  const last = clips.get(`${s.id}:${s.clips[s.clips.length - 1]}`);
  if (!last) throw new Error('no clip');
  const dur = s.dance.dur;
  const a = await track(danceURL(s.dance.id), dur);
  const b = await track(last.url, dur);
  return compare(a, b, dur);
}

// ── 무대 패널 ──
const node = document.createElement('div');
node.className = 'cp-media';
node.innerHTML = '<video class="cp-a" playsinline muted></video><video class="cp-b" playsinline muted></video><div class="cp-cap"></div><div class="cp-over"></div>';
const vA = node.querySelector('.cp-a'), vB = node.querySelector('.cp-b'), cap = node.querySelector('.cp-cap'), over = node.querySelector('.cp-over');
const music = new Audio(); music.preload = 'auto';
let mode = '';

export function pickHTML() {
  if (!list) return '<div class="g-load">Loading…</div>';
  if (!list.length) return '<div class="cp-empty">No dances yet</div>';
  return `<div class="cp-list">${list.map((d) => `<button class="cp-dance" data-a="dance" data-v="${esc(d.id)}"><b>${esc(d.name || d.id)}</b><span>${Math.min(20, Math.round(d.dur || 10))}s</span></button>`).join('')}</div>`;
}
// copy.view: 단계·역할마다 같은 HTML(영상은 mount 가 붙임)
export function viewHTML(s, me, nm) {
  if (s.ph === 'pick') return `<div class="g-panel g-p-copy cp-pick"><b class="cp-h">따라해보세요!</b>${pickHTML()}</div>`;
  const mine = s.cur === me;
  const media = mine || s.ph === 'reveal' || s.ph === 'score' || s.ph === 'final';
  if (media) return `<div class="g-panel g-p-copy cp-m"><div class="cp-slot"></div></div>`;
  const what = { load: '준비 중', watch: '보는 중', count: '준비 중', rec: '녹화 중', send: '보내는 중' }[s.ph] || '';
  return `<div class="g-panel g-p-copy cp-t"><b>${esc(nm(s.cur))}</b><span>${what}</span></div>`;
}
const play = (v, src, loop) => {
  if (typeof src === 'string') { if (v.srcObject) v.srcObject = null; if (v.getAttribute('src') !== src) v.src = src; }
  else if (v.srcObject !== src) { v.removeAttribute('src'); v.srcObject = src; }
  v.loop = !!loop; v.currentTime = 0;
  v.play().catch(() => {});
};
const stopMusic = () => { try { music.pause(); } catch {} };
function playMusic(s) { const u = danceURL(s.dance.id); if (music.getAttribute('src') !== u) music.src = u; music.currentTime = 0; music.play().catch(() => {}); }

// 렌더마다: 패널 칸에 영상 붙이기 + 단계가 바뀌면 영상·음악을 그 단계에 맞게
export function mount(root, p) {
  const s = p && p.game === 'copy' && p.s ? p.s : null;
  const slot = root && root.querySelector('.cp-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  if (!s) { if (mode) { mode = ''; stopMusic(); vA.pause(); vB.pause(); vA.srcObject = null; } return; }
  sync(s, p.phase === 'over');
}

let recording = '', scoring = '';
function sync(s, isOver) {
  if (!A) return;
  forget(s.id);
  const me = A.me.uid, mine = s.cur === me, key = `${s.id}:${s.i}`;
  const srcKey = s.src >= 0 ? `${s.id}:${s.src}` : null;
  const srcURL = s.dance ? (srcKey ? clips.get(srcKey)?.url : danceURL(s.dance.id)) : null;
  // 차례인 사람: 캠을 켜고, 앞 영상이 오면 보기 시작
  if (mine && s.ph === 'load' && !done.has(key + ':load')) {
    done.add(key + ':load');
    (async () => {
      if (!A.call.S.cam && !(await A.call.toggleCam())) { A.toast('Camera is needed to dance'); A.games.send({ a: 'fail' }); }
    })();
  }
  if (mine && s.ph === 'load' && srcURL && !done.has(key + ':watching')) { done.add(key + ':watching'); A.games.send({ a: 'watching' }); }
  if (mine && s.ph === 'rec' && recording !== key) {
    recording = key;
    const cam = A.call.localVideo;
    if (!cam) A.games.send({ a: 'fail' });
    else record(cam, s.dance.dur * 1000).then(async (blob) => {
      const k = key; clips.set(k, { blob, url: URL.createObjectURL(blob) });
      await sendClip(k, blob); A.games.send({ a: 'sent' });
    }).catch((e) => { console.warn('copy: record', e); A.games.send({ a: 'fail' }); });
  }
  // 호스트: AI 채점 모델은 판이 시작되면 미리 받아 둔다(점수 화면에서 기다리지 않게)
  if (A.games.amHost() && s.ph !== 'pick') landmarker().catch(() => {});
  // 호스트: 처음부터 다시 보기 동안 AI 점수
  if ((s.ph === 'reveal' || s.ph === 'score') && A.games.amHost() && scoring !== s.id) {
    scoring = s.id;
    const tryScore = (n) => score(s).then((v) => A.games.send({ a: 'score', v: v ?? 0 })).catch((e) => { if (n > 0 && /no clip/.test(e.message)) setTimeout(() => tryScore(n - 1), 1500); else console.warn('copy: score', e); });
    tryScore(10);
  }

  // 화면
  const seg = s.ph === 'reveal' ? Math.max(0, Math.min(s.segs.length - 1, Math.floor((Date.now() - (s.until - s.segs.length * s.seg)) / s.seg))) : -1;
  const m = `${s.id}:${s.ph}:${s.i}:${seg}:${mine}:${srcURL ? 1 : 0}`;
  node.classList.toggle('two', s.ph === 'final' || s.ph === 'score');
  if (m === mode) return;
  mode = m;
  vA.classList.remove('mirror'); over.innerHTML = ''; cap.textContent = ''; vB.pause();
  if (mine && (s.ph === 'load' || s.ph === 'watch')) {
    if (s.ph === 'watch' && srcURL) { play(vA, srcURL); playMusic(s); }
    else { vA.pause(); over.innerHTML = '<span class="cp-msg">Loading…</span>'; }
    cap.textContent = srcKey ? '앞 사람 춤' : '원본';
  } else if (mine && (s.ph === 'count' || s.ph === 'rec' || s.ph === 'send')) {
    const cam = A.call.localVideo;
    if (cam) play(vA, cam); vA.classList.add('mirror');
    if (s.ph === 'count') { stopMusic(); over.innerHTML = `<span class="cp-msg">내가 출 차례</span><b class="cp-big" data-until="${s.until}"></b>`; }
    else if (s.ph === 'rec') { playMusic(s); over.innerHTML = `<i class="cp-rec"></i><b class="cp-sec" data-until="${s.until}"></b>`; }
    else { stopMusic(); over.innerHTML = '<span class="cp-msg">보내는 중…</span>'; }
  } else if (s.ph === 'reveal') {
    const k = s.segs[seg], url = k < 0 ? danceURL(s.dance.id) : clips.get(`${s.id}:${k}`)?.url;
    if (url) play(vA, url); else { vA.pause(); vA.removeAttribute('src'); over.innerHTML = '<span class="cp-msg">No video</span>'; }
    playMusic(s); vA.muted = true;
    cap.textContent = k < 0 ? '원본' : `${k + 1}. ${A.nameOf(s.order[k])}`;
  } else if (s.ph === 'score' || s.ph === 'final') {
    stopMusic();
    const lastK = s.clips[s.clips.length - 1];
    play(vA, danceURL(s.dance.id), true);
    const lu = clips.get(`${s.id}:${lastK}`)?.url; if (lu) play(vB, lu, true);
    cap.innerHTML = `<span>원본</span><span>${esc(lastK != null ? `${lastK + 1}. ${A.nameOf(s.order[lastK])}` : '')}</span>`;
    over.innerHTML = s.ph === 'final' && s.score != null ? `<b class="cp-score">${s.score}<small>점</small></b>` : `<span class="cp-msg">${s.ph === 'final' ? '채점하지 못했어요' : 'AI 채점 중…'}</span>`;
  } else { vA.pause(); stopMusic(); }
  if (isOver && s.ph !== 'final') stopMusic();
}
