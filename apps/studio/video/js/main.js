'use strict';
// Video Edit — menu, keyboard, dialogs, export, home, routing. Classic scripts share one global scope (loaded in order from index.html).
/* ================= menu ================= */
function popMenu(x, y, items) {
  $$('.menu').forEach((m) => m.remove()); if (!items.length) return;
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
  for (const it of items) {
    if (it.sep) { m.appendChild(document.createElement('hr')); continue; }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem');
    b.innerHTML = `<span>${esc(it.label)}</span>${it.key ? `<kbd>${esc(it.key)}</kbd>` : ''}`;
    b.disabled = !!it.disabled; if (it.del) b.className = 'del'; b.onclick = () => { m.remove(); it.fn(); }; m.appendChild(b);
  }
  document.body.appendChild(m);
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px'; // 자라나는 중이라 getBoundingClientRect 는 작게 나온다
  setTimeout(() => { const off = (ev) => { if (!m.contains(ev.target)) { m.remove(); removeEventListener('pointerdown', off, true); } }; addEventListener('pointerdown', off, true); });
}

/* ================= keyboard + clipboard events ================= */
// Ctrl+C/X/V 는 브라우저 copy/cut/paste 이벤트로 처리(시스템 클립보드의 이미지·파일·글자도 붙여넣기). 이벤트가 안 오면 바로 뒤에 직접 처리.
let clipOp = null, pasteWait = false;
const edActive = () => P && !$('#editor').hidden && !document.querySelector('dialog[open]');
addEventListener('keydown', (e) => {
  if (!edActive() || isTyping(e.target)) return;
  const mod = e.metaKey || e.ctrlKey; const k = e.key.toLowerCase();
  const L = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : k; // 한글 입력 상태에서도
  if (mod && e.altKey && L === 'c') { e.preventDefault(); copyLook(); return; }
  if (mod && e.altKey && L === 'v') { e.preventDefault(); pasteLook(); return; }
  if (mod && !e.shiftKey && (L === 'c' || L === 'x')) {
    if (!SELS.size) return; clipOp = L;
    setTimeout(() => { if (clipOp === L) { clipOp = null; copySel(L === 'x'); } }, 40); return;
  }
  if (mod && !e.shiftKey && L === 'v') { pasteWait = true; setTimeout(() => { if (pasteWait) { pasteWait = false; pasteClips(readClipboard()); } }, 40); return; }
  if (mod && L === 'a') { e.preventDefault(); setSel(P.clips.map((c) => c.id), SEL); return; }
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (SELS.size || TRSEL) { e.preventDefault(); e.shiftKey && !TRSEL ? rippleDelete() : delSel(); } }
  else if (mod && L === 'b') { e.preventDefault(); splitSel(); }
  else if (mod && L === 'l') { e.preventDefault(); toggleLink(); }
  else if (e.altKey && !mod && L === 'x') { e.preventDefault(); edit(() => { P.range = null; }); }
  else if (!mod && !e.altKey && L === 'v') setTool('select');
  else if (!mod && !e.altKey && L === 'c') setTool('blade');
  else if (!mod && !e.altKey && L === 'n') { UI.snap = !UI.snap; saveUI(); updateBar(); toast(UI.snap ? 'Snap on' : 'Snap off'); }
  else if (!mod && !e.altKey && L === 'm') addMarker();
  else if (!mod && !e.altKey && (L === 'i' || L === 'o')) setRange(L === 'i' ? 'in' : 'out');
  else if (!mod && !e.altKey && (L === 'j' || L === 'k' || L === 'l')) shuttle(L);
  else if (!mod && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); jumpEdit(e.key === 'ArrowDown' ? 1 : -1); }
  else if (mod && L === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && L === 'y') { e.preventDefault(); redo(); }
  else if (mod && L === 'd') { e.preventDefault(); dupSel(); }
  else if (!mod && !e.altKey && L === 's') splitSel();
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setT(T + (e.shiftKey ? 1 : 1 / P.fps) * (e.key === 'ArrowLeft' ? -1 : 1)); }
  else if (e.key === 'Home') setT(0);
  else if (e.key === 'End') setT(duration());
  else if (!mod && (e.key === '=' || e.key === '+')) zoom(1.25);
  else if (!mod && e.key === '-') zoom(0.8);
  else if (e.key === 'Escape') { select(null); if (UI.tool !== 'select') setTool('select'); }
});
// J/K/L: 거꾸로 · 멈춤 · 앞으로 (누를 때마다 2배, 최대 8배)
function shuttle(k) {
  if (k === 'k') { stop(); return; }
  const dir = k === 'l' ? 1 : -1;
  if (!playing || Math.sign(rate) !== dir) { if (playing) stop(); play(dir); return; }
  rate = clamp(rate * 2, -8, 8); p0 = T; t0 = performance.now(); syncPlaying(T, false, rate); toast(`${rate > 0 ? '▶' : '◀'} ${Math.abs(rate)}×`);
}
function onCopy(e, cut) {
  if (!edActive() || isTyping(document.activeElement) || !SELS.size) return;
  clipOp = null; const d = copySel(cut); if (!d) return;
  try { e.clipboardData.setData('text/plain', 'EPVIDEO:' + d.id); } catch {}
  e.preventDefault();
}
document.addEventListener('copy', (e) => onCopy(e, false));
document.addEventListener('cut', (e) => onCopy(e, true));
document.addEventListener('paste', (e) => {
  if (!edActive() || isTyping(document.activeElement)) return;
  pasteWait = false; e.preventDefault();
  const dt = e.clipboardData; const files = dt ? [...dt.files].filter((f) => kindOf(f.type, f.name)) : [];
  if (files.length) { pasteFiles(files); return; }
  const txt = dt ? (dt.getData('text/plain') || '').trim() : '';
  if (!txt || txt.startsWith('EPVIDEO:')) { pasteClips(readClipboard(txt.slice(8) || undefined)); return; }
  pasteText(txt);
});

/* ================= dialogs ================= */
$$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
$('#cOk').addEventListener('click', () => { const w = even($('#cW').value), h = even($('#cH').value); $('#dlgCustom').close(); createProject(w, h); });
$('#bSettings').addEventListener('click', () => {
  $('#sName').value = P.name; $('#sW').value = P.w; $('#sH').value = P.h; $('#sFps').value = String(P.fps); $('#sBg').value = P.bg;
  $('#dlgSettings').showModal();
});
$('#sHome').addEventListener('click', () => { $('#dlgSettings').close(); location.hash = ''; });
$('#bHome').addEventListener('click', () => { if (playing) stop(); location.hash = ''; });
$('#sOk').addEventListener('click', () => {
  const name = $('#sName').value.trim() || P.name; const w = even($('#sW').value), h = even($('#sH').value);
  const fps = +$('#sFps').value || 30; const bg = $('#sBg').value;
  if (w !== P.w || h !== P.h) {
    const kx = w / P.w, ky = h / P.h;
    pushUndo(snap());
    for (const c of P.clips) if (c.props && 'x' in c.props) { c.props.x = Math.round(c.props.x * kx); c.props.y = Math.round(c.props.y * ky); if (c.kind === 'text') c.props.size = Math.max(1, Math.round(c.props.size * ky)); }
  }
  Object.assign(P, { name, w, h, fps, bg }); stBar.name(name); document.title = name + ' · Video · EP Studio';
  $('#dlgSettings').close(); fitPreview(); changed(); saveNow();
});

/* ================= export ================= */
const AUDIO_CACHE = new Map();
async function pickVideoCodec(w, h, fps, q = 0.11, floor = 1e6) {
  if (!('VideoEncoder' in window)) return null;
  const bitrate = Math.round(clamp(w * h * fps * q, floor, 50e6));
  const cands = [['avc', 'avc1.640034'], ['avc', 'avc1.640033'], ['avc', 'avc1.4d0034'], ['avc', 'avc1.42e034'], ['avc', 'avc1.42001f'], ['vp9', 'vp09.00.51.08'], ['vp9', 'vp09.00.41.08'], ['av1', 'av01.0.12M.08'], ['av1', 'av01.0.08M.08']];
  for (const [mux, codec] of cands) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps };
    if (mux === 'avc') cfg.avc = { format: 'avc' };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { mux, cfg }; } catch {}
  }
  return null;
}
async function pickAudioCodec() {
  if (!('AudioEncoder' in window)) return null;
  for (const [mux, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) {
    const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { mux, cfg }; } catch {}
  }
  return null;
}
// 오디오 믹스 (구간 t0~t1): 볼륨·페이드·속도(음 높이도 같이 바뀜)·역재생·음소거·솔로
async function decodeFor(m, rev, ctx) {
  const key = m.key + (rev ? ':rev' : '');
  if (AUDIO_CACHE.has(key)) return AUDIO_CACHE.get(key);
  let buf = AUDIO_CACHE.get(m.key);
  if (buf === undefined) { try { buf = await ctx.decodeAudioData(await m.blob.arrayBuffer()); } catch { buf = null; } AUDIO_CACHE.set(m.key, buf); }
  if (!rev || !buf) return buf;
  const r = new AudioBuffer({ length: buf.length, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch).slice(); d.reverse(); r.copyToChannel(d, ch); }
  AUDIO_CACHE.set(key, r); return r;
}
async function renderMix(t0 = 0, t1 = duration()) {
  const dur = t1 - t0;
  const items = P.clips.filter((c) => (c.kind === 'audio' || c.kind === 'video') && c.media && ((c.props.volume ?? 100) > 0 || kfOf(c, 'p.volume')) && audible(c) && c.start < t1 && c.start + c.dur > t0);
  if (!items.length || dur <= 0) return null;
  const SR = 48000; const oac = new OfflineAudioContext(2, Math.max(1, Math.ceil(dur * SR)), SR);
  let any = false;
  for (const c of items) {
    const m = mediaOf(c); if (!m || m.missing || !m.blob) continue;
    const buf = await decodeFor(m, c.reverse, oac); if (!buf) continue;
    const sp = c.speed || 1, off = Math.max(0, t0 - c.start), len = Math.min(c.start + c.dur, t1) - (c.start + off);
    if (len <= 0) continue;
    const when = Math.max(0, c.start - t0);
    let pos = c.reverse ? buf.duration - c.in - (c.dur - off) * sp : c.in + off * sp;
    let take = len * sp; if (pos < 0) { take += pos; pos = 0; } take = Math.min(take, buf.duration - pos); if (take <= 0) continue;
    const src = oac.createBufferSource(); src.buffer = buf; src.playbackRate.value = sp;
    const g = oac.createGain(); const vol = clamp((c.props.volume ?? 100) / 100, 0, 1);
    if (c.fadeIn > 0 || c.fadeOut > 0 || kfOf(c, 'p.volume')) {
      const n = Math.max(2, Math.ceil(len * 60)); const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) { const tt = c.start + off + i / (n - 1) * len; curve[i] = clamp(valueAt(c, 'p.volume', tt) / 100, 0, 1) * fadeK(c, tt); }
      g.gain.setValueCurveAtTime(curve, when, len);
    } else g.gain.value = vol;
    src.connect(g); g.connect(oac.destination);
    src.start(when, pos, take);
    any = true;
  }
  return any ? await oac.startRendering() : null;
}
function seekTo(el, target) {
  return new Promise((res) => {
    const finish = () => { clearTimeout(t); el.removeEventListener('seeked', finish); el.removeEventListener('loadeddata', finish); res(); };
    const t = setTimeout(finish, 4000);
    if (Math.abs(el.currentTime - target) < 1e-4) { if (el.readyState >= 2) return finish(); el.addEventListener('loadeddata', finish); return; }
    el.addEventListener('seeked', finish); el.currentTime = target;
  });
}
async function seekAll(t) {
  const jobs = [];
  for (const c of P.clips) if (c.kind === 'video' && liveAt(c, t) && !trackOf(c).hide) { const el = mediaEl(c); if (el) jobs.push(seekTo(el, mediaTime(c, t))); }
  await Promise.all(jobs);
}
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const safeName = () => (P.name || 'video').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'video';
// o: { w, h, fps, t0, t1, q, floor, keep } — 비우면 프로젝트 크기·fps, 전체 길이. keep = 내려받지 않고 blob 만 돌려줌(Connect 로 보내기)
const exportOpts = (o = {}) => { const t0 = clamp(o.t0 ?? 0, 0, duration()), t1 = clamp(o.t1 ?? duration(), t0, duration()); return { w: (o.w || P.w) & ~1, h: (o.h || P.h) & ~1, fps: o.fps || P.fps, t0, t1, q: o.q || 0.11, floor: o.floor || 1e6, keep: !!o.keep }; };
async function loadFonts() {
  const fams = [...new Set(P.clips.filter((c) => c.kind === 'text').map((c) => c.props.font || 'Asta Sans'))];
  await Promise.all(fams.flatMap((f) => [`400 40px '${f}'`, `800 40px '${f}'`].map((s) => document.fonts.load(s).catch(() => {}))));
  await document.fonts.ready;
}
// AI(사람 인식) 효과가 있으면 모델을 먼저 받고, 내보내기 동안은 매 프레임 정확히 인식한다. 잔상 효과는 처음부터.
async function exportMP4(ui, o) {
  if (REC.on) REC.off();
  try { await needFilms(P.clips); } catch (e) { throw new Error('프리셋 색을 불러오지 못했어. 인터넷을 확인하고 다시 해 줘'); }
  if (P.clips.some((c) => needsMask(c.fx))) {
    ui.status('사람 인식 모델 준비 중…');
    try { await AIX.load(); } catch (e) { throw new Error('사람 인식 모델을 불러오지 못했어'); }
  }
  AIX.exact = true; if (GR.resetHistory) GR.resetHistory();
  try { return await exportMP4Core(ui, o); } finally { AIX.exact = false; }
}
async function exportMP4Core(ui, o) {
  o = exportOpts(o); const { fps, t0, t1 } = o; const dur = t1 - t0, n = Math.max(1, Math.ceil(dur * fps));
  const W = o.w, H = o.h;
  const vc = await pickVideoCodec(W, H, fps, o.q, o.floor);
  if (!vc) return exportRealtime(ui, o);
  ui.status('Mixing audio…');
  const mix = await renderMix(t0, t1);
  const ac = mix ? await pickAudioCodec() : null;
  if (mix && !ac) return exportRealtime(ui, o);
  if (ui.cancelled) return;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: vc.mux, width: W, height: H, frameRate: fps }, audio: ac ? { codec: ac.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let err = null;
  const venc = new VideoEncoder({ output: (ch, meta) => muxer.addVideoChunk(ch, meta), error: (e) => { err = e; } });
  venc.configure(vc.cfg);
  let aenc = null;
  if (ac) {
    aenc = new AudioEncoder({ output: (ch, meta) => muxer.addAudioChunk(ch, meta), error: (e) => { err = e; } });
    aenc.configure(ac.cfg);
    const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L; const SR = 48000, CH = 4800;
    for (let i = 0; i < mix.length; i += CH) {
      const fr = Math.min(CH, mix.length - i); const data = new Float32Array(fr * 2);
      data.set(L.subarray(i, i + fr), 0); data.set(R.subarray(i, i + fr), fr);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: fr, numberOfChannels: 2, timestamp: Math.round(i / SR * 1e6), data });
      aenc.encode(ad); ad.close();
    }
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  const sx = W / P.w;
  for (let i = 0; i < n; i++) {
    if (ui.cancelled || err) break;
    const t = t0 + i / fps; await seekAll(t); drawScene(ctx, t, sx);
    const f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
    venc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close();
    while (venc.encodeQueueSize > 6) await sleep(2);
    ui.progress((i + 1) / n, `Frame ${i + 1} / ${n}`);
  }
  if (ui.cancelled) { try { venc.close(); aenc && aenc.close(); } catch {} return; }
  await venc.flush(); if (aenc) await aenc.flush();
  if (err) throw err;
  muxer.finalize();
  try { venc.close(); aenc && aenc.close(); } catch {}
  const blob = new Blob([muxer.target.buffer], { type: 'video/mp4' });
  if (!o.keep) download(blob, safeName() + '.mp4');
  return { blob, size: blob.size, codec: vc.cfg.codec, audio: ac ? ac.cfg.codec : null };
}
async function exportRealtime(ui, o) {
  if (!('MediaRecorder' in window) || !HTMLCanvasElement.prototype.captureStream) throw new Error('This browser can’t export video.');
  o = exportOpts(o); const { fps, t0, t1 } = o; const dur = t1 - t0;
  const mime = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error('This browser can’t export video.');
  ui.status('Mixing audio…');
  const mix = await renderMix(t0, t1);
  const cv = document.createElement('canvas'); cv.width = o.w; cv.height = o.h; const ctx = cv.getContext('2d');
  const stream = cv.captureStream(fps);
  let actx = null, src = null;
  if (mix) { actx = new AudioContext({ sampleRate: 48000 }); const dest = actx.createMediaStreamDestination(); src = actx.createBufferSource(); src.buffer = mix; src.connect(dest); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); }
  const chunks = []; const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(clamp(o.w * o.h * fps * o.q, o.floor, 25e6)) });
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  await seekAll(t0);
  rec.start(250); if (src) src.start();
  const start = performance.now();
  await new Promise((resolve) => {
    const loop = () => {
      const e = (performance.now() - start) / 1000, t = t0 + e;
      if (ui.cancelled || e >= dur) return resolve();
      syncPlaying(t, true); drawScene(ctx, t, cv.width / P.w); ui.progress(e / dur, `${fmt(e)} / ${fmt(dur)} (real time)`);
      requestAnimationFrame(loop);
    };
    loop();
  });
  for (const el of pool.values()) el.pause();
  rec.stop(); await stopped; if (actx) actx.close();
  if (ui.cancelled) return;
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  if (!o.keep) download(blob, safeName() + '.' + ext);
  return { blob, size: blob.size, codec: mime, audio: mix ? 'yes' : null };
}
let exporting = null;
// 내보내기 대화상자
function exportChoice() {
  const [w, h] = ($('#xRes').value || `${P.w}x${P.h}`).split('x').map(Number);
  const io = $('#xRange').value === 'io' && P.range;
  return { w, h, fps: +$('#xFps').value || P.fps, q: +$('#xQ').value || 0.11, t0: io ? P.range.in : 0, t1: io ? Math.min(P.range.out, duration()) : duration() };
}
function renderExport() {
  if (!P) return;
  const prev = $('#xRes').value; const sh = Math.min(P.w, P.h); const opts = [[P.w, P.h, 'Project']];
  for (const v of [2160, 1440, 1080, 720, 480]) if (v < sh) { const k = v / sh; opts.push([even(P.w * k), even(P.h * k), v + 'p']); }
  $('#xRes').innerHTML = opts.map(([w, h, l]) => `<option value="${w}x${h}">${w}×${h} · ${l}</option>`).join('');
  if (opts.some(([w, h]) => `${w}x${h}` === prev)) $('#xRes').value = prev;
  if (!exporting) { $('#xFps').value = String(P.fps); if (![...$('#xFps').options].some((o) => o.value === String(P.fps))) $('#xFps').insertAdjacentHTML('beforeend', `<option>${P.fps}</option>`), $('#xFps').value = String(P.fps); }
  const io = $('#xRange option[value=io]'); io.disabled = !P.range; io.textContent = P.range ? `I/O ${fmtT(P.range.in)} – ${fmtT(P.range.out)}` : 'I/O (I · O 키로 지정)';
  if (!P.range) $('#xRange').value = 'all'; else if (!exporting && !$('#xRange').dataset.touched) $('#xRange').value = 'io';
  exportMeta();
  if (!exporting) { $('#xBar').style.width = '0'; $('#xStatus').textContent = duration() > 0 ? '' : 'Add something to the timeline first.'; $('#xGo').disabled = duration() <= 0; $('#xGo').hidden = false; $('#xCancel').textContent = 'Close'; }
}
function exportMeta() {
  const o = exportChoice(); const miss = P.clips.some((c) => c.media && (!mediaOf(c) || mediaOf(c).missing));
  $("#xMeta").textContent = `${o.w}×${o.h} · ${o.fps}fps · ${fmtT(o.t1 - o.t0)}` + (miss ? ' · some files are missing' : '');
}
$('#dlgExport').addEventListener('change', (e) => { if (e.target.id === 'xRange') e.target.dataset.touched = '1'; exportMeta(); });
$('#bExport').addEventListener('click', () => { if (!P) return; stop(); renderExport(); $('#dlgExport').showModal(); });
$('#xGo').addEventListener('click', async () => {
  if (exporting) return; stop();
  const ui = { cancelled: false, status: (s) => { $('#xStatus').textContent = s; }, progress: (f, s) => { $('#xBar').style.width = (f * 100).toFixed(1) + '%'; btnProg($('#bExport'), f); if (s) $('#xStatus').textContent = s; } };
  exporting = ui; btnProg($('#bExport'), 0); $('#xGo').hidden = true; $('#xCancel').textContent = 'Cancel';
  try {
    await loadFonts();
    const r = await exportMP4(ui, exportChoice());
    if (ui.cancelled) { $('#xStatus').textContent = 'Cancelled'; }
    else { ui.progress(1, `Done · ${fmtSize(r.size)}`); window.__epvLastExport = r; }
  } catch (e) { console.error(e); $('#xStatus').textContent = 'Export failed: ' + (e && e.message || e); }
  finally { exporting = null; setTimeout(() => btnProg($('#bExport'), null), 400); $('#xGo').hidden = false; $('#xCancel').textContent = 'Close'; syncPaused(); requestRender(); }
});
$('#xCancel').addEventListener('click', () => { if (exporting) exporting.cancelled = true; else $('#dlgExport').close(); });
$('#dlgExport').addEventListener('cancel', (e) => { if (exporting) { e.preventDefault(); exporting.cancelled = true; } });

/* ================= home ================= */
function renderHome() {
  // EP Studio 공용 홈 모양(studio.css 의 sh-*): Design 과 같은 카드
  $('#newRow').innerHTML = PRESET_SIZES.map((s, i) => {
    const w = Math.min(260, Math.max(86, Math.round(110 * s.w / s.h)));
    return `<button class="sh-new${w < 120 ? ' narrow' : w < 160 ? ' mid' : ''}" data-new="${i}" style="width:${w}px" aria-label="New ${s.ar} ${s.w} by ${s.h}"><span class="px">${s.w} × ${s.h}</span><span class="ar">${s.ar}</span></button>`;
  }).join('') + `<button class="sh-new" data-new="custom"><span class="px">Custom</span></button>`
    + `<div class="sh-new" aria-disabled="true" title="Coming soon"><span class="sh-soon">Soon</span><span class="px">Upload</span><small>.EPVD</small></div>`;
  const list = [...store.list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const ymd = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
  $('#recRow').innerHTML = list.length ? list.map((p) => `<div class="sh-old" data-id="${esc(p.id)}"><button class="sh-th vid" data-open="${esc(p.id)}" aria-label="Open ${esc(p.name)}">${cardFace(p)}</button><div class="sh-nm" title="${esc(p.name)}">${esc(p.name)}</div><div class="sh-dt">${ymd(p.updated)}</div><button class="sh-del" data-del="${esc(p.id)}" title="Delete" aria-label="Delete ${esc(p.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div>`).join('') : '<div class="sh-empty">No projects yet</div>';
  PEEK.start();
}
// 카드 그림: 첫 화면(없으면 비율 틀) + 오른쪽 아래 길이
function cardFace(p) {
  const img = p.duration > 0 && stPeek.img(p.thumb), k = Math.min(64 / (p.w || 16), 40 / (p.h || 9));
  return (img ? `<img src="${img}" alt="">` : `<span class="sh-ph" style="--c:#7b52c4"><span class="fr" style="width:${Math.round((p.w || 16) * k)}px;height:${Math.round((p.h || 9) * k)}px"></span>${p.duration > 0 ? '' : `<b>${fmt(0)}</b>`}<span>${p.w}×${p.h}</span></span>`)
    + (p.duration > 0 ? `<span class="sh-len">${fmt(p.duration)}</span>` : '');
}
function paintCard(p) {
  const th = $(`#recRow .sh-old[data-id="${CSS.escape(p.id)}"] .sh-th`); if (!th) return;
  const live = $$('.sh-play', th); th.innerHTML = cardFace(p); th.append(...live);
}
const homePeek = stPeek.hover($('#recRow'), { info: (card) => { const p = store.list.find((x) => x.id === card.dataset.id); return p && p.duration > 0 ? { id: p.id, updated: p.updated } : null; }, wait: PEEK.hover, leave: PEEK.leave });
$('#newRow').addEventListener('click', (e) => {
  const b = e.target.closest('[data-new]'); if (!b) return;
  if (b.dataset.new === 'custom') { $('#dlgCustom').showModal(); return; }
  const s = PRESET_SIZES[+b.dataset.new]; createProject(s.w, s.h);
});
$('#recRow').addEventListener('click', async (e) => {
  const d = e.target.closest('[data-del]');
  if (d) { e.stopPropagation(); const p = store.list.find((x) => x.id === d.dataset.del); if (p && confirm(`Delete “${p.name}”?`)) { PEEK.stop(); await store.remove(p.id); await stPeek.del(p.id); renderHome(); } return; }
  const o = e.target.closest('[data-open]'); if (o) location.hash = '#/p/' + o.dataset.open;
});
async function createProject(w, h) {
  const p = newProject(w, h); await store.save(p); location.hash = '#/p/' + p.id;
}

/* ================= routing ================= */
async function openEditor(p) {
  P = normalize(p); SEL = null; SELS = new Set(); TRSEL = null; T = 0; undoS = []; redoS = []; pending = null; playing = false; rate = 1; pps = 60;
  $('#xRange').dataset.touched = '';
  $('#home').hidden = true; $('#editor').hidden = false; document.title = P.name + ' · Video · EP Studio';
  $('#bExport').innerHTML = IC.download; $('#bSettings').innerHTML = IC.gear; setPlayIcon();
  $('#bUndo').innerHTML = IC.undo; $('#bRedo').innerHTML = IC.redo; updUndo();
  const ics = { timeline: IC.timeline, preview: IC.monitor, props: IC.sliders, files: IC.folder };
  $$('[data-ui]').forEach((b) => { b.innerHTML = ics[b.dataset.ui]; });
  stBar.name(P.name); stBar.state('');
  renderBar(); renderPvTools(); applyLayout(); renderAssets();
  await loadProjectMedia();
  if (!P || P.id !== p.id) return;
  changedNoSave(); renderAssets(); initFolder();
}
function changedNoSave() { renderTimeline(); renderProps(); syncPaused(); requestRender(); }
function closeEditor() {
  if (!P) return; stop(); if (saveT) saveNow(); clearPool(); P = null; SEL = null; SELS = new Set();
}
function route() {
  PEEK.stop(); homePeek.off(); // 홈 카드 미리보기가 P 를 쓰고 있을 수 있다
  const m = location.hash.match(/^#\/p\/([\w-]+)/);
  const p = m && store.list.find((x) => x.id === m[1]);
  if (p) { if (!P || P.id !== p.id) { closeEditor(); openEditor(p); } return; }
  closeEditor(); document.title = 'Video · EP Studio';
  $('#editor').hidden = true; $('#home').hidden = false; renderHome();
  if (m) history.replaceState(null, '', location.pathname + location.search);
}
addEventListener('hashchange', route);
addEventListener('resize', () => { if (P && !$('#editor').hidden) applyLayout(); });

// test/debug handle
window.__epv = { get P() { return P; }, get T() { return T; }, get SELS() { return SELS; }, get TRSEL() { return TRSEL; }, get LAY() { return LAY; }, get rate() { return rate; }, get playing() { return playing; }, UI, MEDIA, store, setT, select, setSel, probe, placeMedia, duration, exportMP4, renderMix, copySel, pasteClips, readClipboard, addAdjust, applyLook, toggleFx, GR, LOOKS, EFFECTS,
  setTool, toggleFullscreen, splitSel, bladeAt, rippleDelete, closeGap, addMarker, setRange, addTransition, detachAudio, toggleLink, jumpEdit, useAsset, play, stop, shuttle, edit, undo, redo, mediaTime, liveAt, drawScene, renderTimeline };

/* ================= Connect (../studio-link.js) ================= */
async function openFromConnect(file) {
  const m = await probe(file); if (m.error || !m.w) throw new Error('unreadable');
  SESSION.add(m.key);
  const k = Math.min(1, 1920 / Math.max(m.w, m.h)); const p = newProject(m.w * k, m.h * k); p.name = file.name.replace(/\.[^.]+$/, '').slice(0, 80) || p.name;
  await store.save(p); history.replaceState(null, '', `#/p/${p.id}`); closeEditor();
  await openEditor(store.list.find((x) => x.id === p.id) || p);
  placeMedia(m, prefTrack(m.kind), 0); saveNow();
}
// 한도(max) 안에 들어가게: 길이에 맞춰 비트레이트를 정하고, 너무 낮아지면 크기를 줄인다
async function renderForConnect(max, prog) {
  const dur = P ? duration() : 0; if (dur <= 0) throw new Error('Add something to the timeline first.');
  if (exporting) throw new Error('An export is already running.');
  const bits = (max * 0.85 * 8) / dur - 200e3; if (bits < 250e3) throw new Error(`This video is too long to send. Keep it under ${Math.floor((max * 0.85 * 8) / 450e3 / 60) || 1} min.`);
  const k = Math.min(1, 1920 / Math.max(P.w, P.h), Math.sqrt(bits / (P.w * P.h * P.fps * 0.04)));
  const w = even(P.w * k), h = even(P.h * k), q = Math.min(0.11, bits / (w * h * P.fps));
  stop(); const ui = { cancelled: false, status() {}, progress: prog }; exporting = ui;
  try {
    await loadFonts();
    const r = await exportMP4(ui, { w, h, q, floor: 250e3, keep: true });
    return new File([r.blob], `${safeName()}.${r.blob.type === 'video/webm' ? 'webm' : 'mp4'}`, { type: r.blob.type });
  } finally { exporting = null; if (P) { syncPaused(); requestRender(); } }
}
window.__videoAuth.then(async (auth) => { await store.init(auth); route(); stLink.init({ open: openFromConnect, render: renderForConnect }); });

initPhone();
stBar.init((name) => { P.name = name; document.title = name + ' · Video · EP Studio'; renderProps(); scheduleSave(); });

/* Toolbar undo / redo */
function updUndo() { const u = $('#bUndo'), r = $('#bRedo'); if (!u) return; u.disabled = !undoS.length && !pending; r.disabled = !redoS.length; }
$('#bUndo').addEventListener('click', () => undo());
$('#bRedo').addEventListener('click', () => redo());
