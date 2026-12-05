// Video Edit — Record. 위 Record 버튼을 누르면 가운데 미리보기가 웹캠 화면이 된다.
// 카메라는 맨 위 임시 트랙의 LIVE 클립으로 그려져서 색보정·룩·VST(AI 포함)·변형이 그대로 먹는다(저장·실행취소에는 안 들어간다).
// 가운데 녹화 버튼 = 녹화 + 재생. 재생이 멈추면 녹화도 멈추고, 그 구간 길이만큼 Record 트랙에 영상 클립으로 들어간다.
const REC = (() => {
  const MIMES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const vLive = document.createElement('video'); vLive.muted = true; vLive.playsInline = true;
  const LIVE_KEY = '__live';
  let on = false, stream = null, rec = null, chunks = [], recStart = 0, recT0 = 0, raf = 0, audio = null, starting = null, busy = false;
  let live = null, track = null;
  const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };
  const err = (s) => { const e = $('#rcErr'); e.hidden = !s; e.textContent = s || ''; };
  const recording = () => !!rec && rec.state === 'recording';

  /* ---------- 카메라 ---------- */
  function stopStream() {
    if (stream) for (const t of stream.getTracks()) t.stop();
    stream = null; vLive.srcObject = null;
    if (audio) { audio.ctx.close().catch(() => {}); audio = null; }
  }
  async function listDevices() {
    let ds = []; try { ds = await navigator.mediaDevices.enumerateDevices(); } catch { /* 없음 */ }
    const cams = ds.filter((d) => d.kind === 'videoinput'), mics = ds.filter((d) => d.kind === 'audioinput');
    const cur = (k) => stream && stream.getTracks().find((t) => t.kind === k);
    const ct = cur('video'), mt = cur('audio');
    $('#rcDev').innerHTML = cams.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || '카메라 ' + (i + 1))}</option>`).join('');
    if (ct && ct.getSettings().deviceId) $('#rcDev').value = ct.getSettings().deviceId;
    $('#rcMic').innerHTML = '<option value="off">마이크 끄기</option>' + mics.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || '마이크 ' + (i + 1))}</option>`).join('');
    $('#rcMic').value = UI.recMic === 'off' || !mt ? 'off' : (mt.getSettings().deviceId || (mics[0] && mics[0].deviceId) || 'off');
  }
  async function start() {
    if (starting) return starting;
    starting = (async () => {
      stopStream(); err('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { err('이 브라우저는 카메라를 쓸 수 없어'); return; }
      const big = P && Math.max(P.w, P.h) > 1300;
      const cam = UI.recCam, mic = UI.recMic;
      const base = { width: { ideal: big ? 1920 : 1280 }, height: { ideal: big ? 1080 : 720 }, frameRate: { ideal: 30 } };
      const aud = mic === 'off' ? false : { echoCancellation: true, noiseSuppression: true, ...(mic ? { deviceId: { exact: mic } } : {}) };
      let s = null;
      try { s = await navigator.mediaDevices.getUserMedia({ video: { ...base, ...(cam ? { deviceId: { exact: cam } } : {}) }, audio: aud }); }
      catch {
        try { s = await navigator.mediaDevices.getUserMedia({ video: base, audio: mic !== 'off' }); }
        catch (e) { err(e.name === 'NotAllowedError' ? '카메라 권한이 막혀 있어. 주소창 왼쪽에서 카메라를 허용해 줘' : e.name === 'NotFoundError' ? '카메라를 찾지 못했어' : '카메라를 켜지 못했어 (' + (e.message || e.name) + ')'); return; }
      }
      if (!on) { for (const t of s.getTracks()) t.stop(); return; }
      stream = s; vLive.srcObject = stream; await vLive.play().catch(() => {});
      if (vLive.readyState < 2) await waitEv(vLive, 'loadeddata', 3000).catch(() => {});
      sizeLive();
      const at = stream.getAudioTracks()[0];
      if (at) { try { const ac = new AudioContext(); const an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(new MediaStream([at])).connect(an); audio = { ctx: ac, an, buf: new Float32Array(an.fftSize) }; } catch { audio = null; } }
      await listDevices();
    })();
    try { await starting; } finally { starting = null; setUI(); }
  }

  /* ---------- LIVE 클립 (맨 위 잠긴 임시 트랙) ---------- */
  function sizeLive() {
    const w = vLive.videoWidth || 1280, h = vLive.videoHeight || 720;
    MEDIA.set(LIVE_KEY, { key: LIVE_KEY, name: 'Camera', kind: 'video', w, h, live: true, duration: 0 });
    if (live) { live.media.w = w; live.media.h = h; }
  }
  function makeLive() {
    sizeLive();
    track = { id: 'rec-live', name: 'Camera', color: '#c62828', kind: 'video', lock: true, _temp: true };
    const m = MEDIA.get(LIVE_KEY);
    live = { id: 'live', track: track.id, kind: 'video', live: true, start: T, dur: 3, in: 0, media: { key: LIVE_KEY, name: 'Camera', kind: 'video', w: m.w, h: m.h }, color: '#c62828', props: defaultProps('video'), grade: {}, fx: [] };
    migrateClip(live);
    if (UI.recMirror !== false) live.props.flipX = true; // 셀카처럼 거울 모드로 시작
  }
  // 실행취소 등으로 프로젝트가 다시 읽혀도 LIVE 클립·트랙을 되살리고, 자리를 맞춘다
  function ensureLive() {
    if (!P || !live) return false;
    let dirty = 0;
    // 2 = 트랙·클립을 되살림(테이블 다시 그리기), 1 = 자리만 바뀜
    if (!P.tracks.includes(track)) { P.tracks = P.tracks.filter((t) => t.id !== track.id); P.tracks.unshift(track); dirty = 2; }
    if (!P.clips.includes(live)) { P.clips = P.clips.filter((c) => !c.live); P.clips.push(live); dirty = 2; }
    else if (P.clips.some((c) => c.live && c !== live)) { P.clips = P.clips.filter((c) => !c.live || c === live); dirty = 2; }
    if (recording()) { live.start = recStart; live.dur = Math.max(0.6, T - recStart + 0.6); dirty = dirty || 1; }
    else if (!busy && (Math.abs(live.start - T) > 1e-6 || live.dur !== 3)) { live.start = T; live.dur = 3; dirty = dirty || 1; }
    return dirty;
  }
  function source() { return vLive.readyState >= 2 ? vLive : null; }
  function label() { return recording() ? `REC ${fmt(T - recStart)}` : 'LIVE · Camera'; }

  /* ---------- 루프 ---------- */
  let lastLbl = '';
  function loop() {
    raf = on ? requestAnimationFrame(loop) : 0;
    if (!on || !P) return;
    const dirty = ensureLive();
    if (recording() && !playing) stopRec(); // 재생이 멈추면(Space·재생 버튼·끝) 녹화도 끝
    if (recording()) $('#rcTime span').textContent = fmt((performance.now() - recT0) / 1000);
    if (audio) { audio.an.getFloatTimeDomainData(audio.buf); let p = 0; for (const x of audio.buf) p = Math.max(p, Math.abs(x)); $('#rcLvl').style.width = Math.min(100, p * 140) + '%'; }
    else $('#rcLvl').style.width = '0';
    const lbl = label();
    if (live && (dirty || lbl !== lastLbl)) {
      lastLbl = lbl;
      const el = document.querySelector(`#tl .clip[data-id="${live.id}"]`);
      if (dirty === 2 || !el) renderTimeline();
      else { el.style.left = live.start * pps + 'px'; el.style.width = Math.max(4, live.dur * pps) + 'px'; const l = el.querySelector('.lbl'); if (l) l.textContent = lbl; }
    }
    // 녹화 막대는 미리보기 화면(캔버스) 아래쪽 안에, 가운데 맞춰서
    const cvs = $('#pvCanvas'), bar = $('#pvRec');
    if (cvs.offsetWidth) { bar.style.left = (cvs.offsetLeft + cvs.offsetWidth / 2) + 'px'; bar.style.top = (cvs.offsetTop + cvs.offsetHeight - bar.offsetHeight - 12) + 'px'; bar.style.bottom = 'auto'; bar.style.width = `min(520px, ${cvs.offsetWidth - 16}px)`; }
    if (!playing) requestRender();
  }

  /* ---------- 녹화 ---------- */
  function startRec() {
    if (!stream || recording() || busy) return;
    const mime = MIMES.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!mime) { toast('이 브라우저는 녹화를 지원하지 않아'); return; }
    chunks = [];
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }); } catch (e) { toast('녹화를 시작하지 못했어: ' + e.message); rec = null; return; }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const r = rec, t0 = T; r.onstop = () => finish(r, mime, t0, (performance.now() - recT0) / 1000);
    recStart = T; live.start = T; live.dur = 0.6;
    rec.start(250); recT0 = performance.now();
    if (!playing) play();
    setUI();
  }
  function stopRec() {
    if (!recording()) return;
    busy = true; const r = rec; rec = null; r.stop();
    if (playing) stop();
    setUI();
  }
  async function finish(r, mime, t0, secs) {
    try {
      const parts = chunks; chunks = [];
      if (!parts.length) return;
      const blob = new Blob(parts, { type: r.mimeType || mime.split(';')[0] });
      const ext = /mp4/.test(blob.type) ? 'mp4' : 'webm';
      const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
      const name = `Record ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.${ext}`;
      const m = await probe(new File([blob], name, { type: blob.type, lastModified: Date.now() }));
      if (!m || m.error) throw new Error('녹화 파일을 열지 못했어');
      if (!m.duration) m.duration = secs;
      if (!P) return;
      SESSION.add(m.key); ensureSaved(m);
      const dur = Math.max(0.1, m.duration), end = t0 + dur;
      const src = live || { grade: {}, fx: [], props: defaultProps('video') };
      let c;
      edit(() => {
        const free = (t) => !P.clips.some((x) => x.track === t.id && x.start < end - 1e-3 && x.start + x.dur > t0 + 1e-3);
        let tk = P.tracks.find((t) => t.name === 'Record' && !t._temp && !t.lock && free(t));
        if (!tk) { tk = { id: uid(), name: 'Record', color: TRACK_COLORS[P.tracks.length % TRACK_COLORS.length], kind: 'video' }; const i = P.tracks.findIndex((t) => !t._temp); P.tracks.splice(i >= 0 ? i : P.tracks.length, 0, tk); }
        c = addClip('video', P.tracks.indexOf(tk), t0, m);
        c.track = tk.id; c.start = +t0.toFixed(3); c.dur = +dur.toFixed(3);
        c.grade = clone(src.grade || {}); c.fx = (src.fx || []).map((f) => ({ ...clone(f), id: uid() }));
        c.props = clone(src.props);
      });
      renderTimeline(); renderAssets(); requestRender();
      toast(`녹화 ${dur.toFixed(1)}초를 넣었어`);
      api.lastClip = c.id;
    } catch (e) { console.error(e); toast('녹화 저장 실패: ' + (e.message || e)); }
    finally { busy = false; setUI(); }
  }

  /* ---------- 켜기 · 끄기 ---------- */
  function setUI() {
    const r = recording();
    $('#bRec').classList.toggle('on', on); $('#bRec').setAttribute('aria-pressed', String(on));
    $('#pvRec').hidden = !on;
    $('#rcRec').classList.toggle('on', r); $('#rcRec').setAttribute('aria-label', r ? '녹화 정지' : '녹화 시작');
    $('#rcRec').disabled = !stream || busy;
    $('#rcTime').classList.toggle('on', r);
    if (!r) $('#rcTime span').textContent = busy ? '저장 중' : '0:00.0';
    $('#rcDev').disabled = $('#rcMic').disabled = r;
  }
  function turnOn() {
    if (!P || on) return;
    on = true; makeLive(); ensureLive();
    select(live.id); renderTimeline(); setUI();
    if (!raf) raf = requestAnimationFrame(loop);
    start();
  }
  function off() {
    if (!on) return;
    if (recording()) stopRec();
    on = false; stopStream(); err('');
    cancelAnimationFrame(raf); raf = 0;
    if (P) { P.clips = P.clips.filter((c) => !c.live); P.tracks = P.tracks.filter((t) => !t._temp); pruneSel(); }
    live = null; track = null; MEDIA.delete(LIVE_KEY);
    setUI(); if (P) { renderTimeline(); renderProps(); requestRender(); }
  }
  $('#bRec').innerHTML = IC.rec;
  $('#bRec').addEventListener('click', () => (on ? off() : turnOn()));
  $('#rcRec').addEventListener('click', () => (recording() ? stopRec() : startRec()));
  $('#rcDev').addEventListener('change', (e) => { UI.recCam = e.target.value; saveUI(); start(); });
  $('#rcMic').addEventListener('change', (e) => { UI.recMic = e.target.value; saveUI(); start(); });
  // 프로젝트를 떠나면 카메라도 끈다
  addEventListener('hashchange', () => off());

  const api = { off, turnOn, source, label, startRec, stopRec, get on() { return on; }, get recording() { return recording(); }, get busy() { return busy; }, get live() { return live; }, lastClip: null };
  return api;
})();
