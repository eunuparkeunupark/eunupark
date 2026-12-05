// Video Edit — Record 창. 웹캠으로 녹화 → 창 안에서 자르기 · 룩 · VST(AI 포함) → 타임라인에 추가.
// 녹화는 카메라 원본 그대로, 창에서 고른 색보정·효과는 추가되는 클립의 grade / fx 로 붙는다(나중에도 VST 탭에서 조절).
const REC = (() => {
  const RES = { 720: [1280, 720], 1080: [1920, 1080] };
  const MIMES = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const dlg = $('#dlgRec'), cv = $('#rcCv'), ctx = cv.getContext('2d');
  const vLive = document.createElement('video'); vLive.muted = true; vLive.playsInline = true;
  const vRev = document.createElement('video'); vRev.playsInline = true; vRev.preload = 'auto';
  // 창 안의 가짜 클립: 미리보기·AI 인식이 이걸 기준으로 돈다
  const rc = { id: 'rec', kind: 'video', live: true, grade: {}, fx: [], props: { flipX: false } };
  let stream = null, rec = null, chunks = [], recT0 = 0, liveT0 = 0, phase = 'off', take = null, raf = 0, audio = null, picking = null, tab = 'cam', starting = null;
  const trim = { in: 0, out: 0 };
  const fmt = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60); return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`; };
  const status = (s) => { $('#rcStatus').textContent = s || ''; };
  const err = (s) => { const e = $('#rcErr'); e.hidden = !s; e.textContent = s || ''; };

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
    else if (UI.recCam && cams.some((d) => d.deviceId === UI.recCam)) $('#rcDev').value = UI.recCam;
    $('#rcMic').innerHTML = '<option value="off">끄기</option>' + mics.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || '마이크 ' + (i + 1))}</option>`).join('');
    $('#rcMic').value = UI.recMic === 'off' ? 'off' : mt && mt.getSettings().deviceId ? mt.getSettings().deviceId : mics.length ? mics[0].deviceId : 'off';
  }
  async function start() {
    if (starting) return starting;
    starting = (async () => {
      stopStream(); err('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { err('이 브라우저는 카메라를 쓸 수 없어'); return; }
      const [w, h] = RES[UI.recRes || 720] || RES[720];
      const cam = UI.recCam, mic = UI.recMic;
      const video = { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 }, ...(cam ? { deviceId: { exact: cam } } : {}) };
      const aud = mic === 'off' ? false : { echoCancellation: true, noiseSuppression: true, ...(mic ? { deviceId: { exact: mic } } : {}) };
      try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: aud }); }
      catch (e) {
        // 고른 장치가 사라졌으면 기본 장치로 한 번 더
        try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: w }, height: { ideal: h } }, audio: mic !== 'off' }); }
        catch (e2) { err(e2.name === 'NotAllowedError' ? '카메라 권한이 막혀 있어. 주소창 왼쪽에서 카메라를 허용해 줘' : e2.name === 'NotFoundError' ? '카메라를 찾지 못했어' : '카메라를 켜지 못했어 (' + (e2.message || e2.name) + ')'); return; }
      }
      if (!dlg.open) { stopStream(); return; }
      vLive.srcObject = stream; await vLive.play().catch(() => {});
      liveT0 = performance.now();
      const at = stream.getAudioTracks()[0];
      if (at) { try { const ac = new AudioContext(); const an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(new MediaStream([at])).connect(an); audio = { ctx: ac, an, buf: new Float32Array(an.fftSize) }; } catch { audio = null; } }
      await listDevices();
    })();
    try { await starting; } finally { starting = null; }
  }

  /* ---------- 미리보기 ---------- */
  function src() { return phase === 'review' ? vRev : vLive; }
  function draw() {
    raf = dlg.open ? requestAnimationFrame(draw) : 0;
    const v = src(); const vw = v.videoWidth, vh = v.videoHeight;
    if (phase === 'review') clampPlay();
    if (vw && vh) {
      const k = Math.min(1, 1280 / vw), w = Math.round(vw * k), h = Math.round(vh * k);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      let out = v;
      if (GR.ok && needsGrade(rc.grade, rc.fx)) {
        const t = phase === 'review' ? vRev.currentTime : (performance.now() - liveT0) / 1000;
        const r = GR.render(v, w, h, rc.grade, rc.fx, { time: t, ppu: P ? w / P.w : 1, key: 'rec', mask: AIX.maskFor(rc, v, t) });
        if (r) out = r;
      }
      ctx.save(); if (rc.props.flipX) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      ctx.drawImage(out, 0, 0, w, h); ctx.restore();
    }
    if (phase === 'recording') $('#rcTime span').textContent = fmt((performance.now() - recT0) / 1000);
    if (audio) { audio.an.getFloatTimeDomainData(audio.buf); let p = 0; for (const x of audio.buf) p = Math.max(p, Math.abs(x)); $('#rcLvl').style.width = Math.min(100, p * 140) + '%'; }
    else $('#rcLvl').style.width = '0';
    if (phase === 'review') updateTrimUI();
  }

  /* ---------- 녹화 ---------- */
  function startRec() {
    if (!stream || phase === 'recording') return;
    const mime = MIMES.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!mime) { status('이 브라우저는 녹화를 지원하지 않아'); return; }
    chunks = [];
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8e6 }); } catch (e) { status('녹화를 시작하지 못했어: ' + e.message); return; }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => finish(mime);
    rec.start(250); recT0 = performance.now(); phase = 'recording';
    setUI();
  }
  function stopRec() { if (rec && rec.state !== 'inactive') { take = { dur: (performance.now() - recT0) / 1000 }; rec.stop(); } }
  async function finish(mime) {
    const recorder = rec; rec = null;
    if (phase !== 'recording' || !chunks.length) { phase = stream ? 'live' : 'off'; setUI(); return; }
    const blob = new Blob(chunks, { type: (recorder && recorder.mimeType) || mime.split(';')[0] }); chunks = [];
    take = { blob, url: URL.createObjectURL(blob), dur: take ? take.dur : 0, ext: /mp4/.test(blob.type) ? 'mp4' : 'webm' };
    phase = 'review'; vRev.src = take.url;
    await waitEv(vRev, 'loadedmetadata', 5000).catch(() => {});
    if (!isFinite(vRev.duration)) { vRev.currentTime = 1e9; await waitEv(vRev, 'seeked', 5000).catch(() => {}); }
    if (isFinite(vRev.duration) && vRev.duration > 0) take.dur = vRev.duration;
    trim.in = 0; trim.out = take.dur; vRev.currentTime = 0;
    stopStream(); // 확인하는 동안 카메라는 끈다
    setUI();
  }
  function discard() {
    if (take && take.url) URL.revokeObjectURL(take.url);
    take = null; vRev.pause(); vRev.removeAttribute('src'); vRev.load();
  }
  async function retake() { discard(); phase = 'live'; setUI(); await start(); }

  /* ---------- 자르기 ---------- */
  function clampPlay() {
    if (vRev.paused) return;
    if (vRev.currentTime >= trim.out - 0.03 || vRev.currentTime < trim.in - 0.2) vRev.currentTime = trim.in;
  }
  function updateTrimUI() {
    if (!take || !take.dur) return;
    const d = take.dur, a = trim.in / d * 100, b = trim.out / d * 100;
    $('#rcSel').style.left = a + '%'; $('#rcSel').style.width = (b - a) + '%';
    $('#rcPh').style.left = Math.min(100, vRev.currentTime / d * 100) + '%';
    $('#rcLen').textContent = `선택 ${(trim.out - trim.in).toFixed(1)}s / 전체 ${d.toFixed(1)}s`;
    $('#rcTime span').textContent = fmt(vRev.currentTime);
    $('#rcPlay').innerHTML = vRev.paused ? IC.play : IC.pause;
  }
  let drag = null;
  $('#rcBar').addEventListener('pointerdown', (e) => {
    if (!take) return;
    const r = $('#rcBar').getBoundingClientRect(), h = e.target.dataset.h;
    drag = { h: h || 'ph', r }; $('#rcBar').setPointerCapture(e.pointerId); moveDrag(e);
  });
  function moveDrag(e) {
    if (!drag || !take) return;
    const t = clamp((e.clientX - drag.r.left) / drag.r.width, 0, 1) * take.dur, gap = Math.min(0.2, take.dur);
    if (drag.h === 'in') { trim.in = clamp(t, 0, trim.out - gap); vRev.currentTime = trim.in; }
    else if (drag.h === 'out') { trim.out = clamp(t, trim.in + gap, take.dur); vRev.currentTime = Math.max(trim.in, trim.out - 0.05); }
    else vRev.currentTime = clamp(t, trim.in, trim.out);
  }
  $('#rcBar').addEventListener('pointermove', moveDrag);
  $('#rcBar').addEventListener('pointerup', () => { drag = null; });
  $('#rcPlay').addEventListener('click', () => { if (vRev.paused) { if (vRev.currentTime >= trim.out - 0.05) vRev.currentTime = trim.in; vRev.play().catch(() => {}); } else vRev.pause(); });

  /* ---------- 효과 ---------- */
  function fxHTML() {
    const look = rc.grade._p || 'original';
    let h = '<p class="rec-h4">룩</p><div class="rec-chips">' + LOOKS.map((l) => `<button data-rlook="${l.id}" class="${l.id === look ? 'on' : ''}">${esc(l.label)}</button>`).join('') + '</div>';
    if (look !== 'original') h += recSlider('look', '룩 강도', rc.grade.mix ?? 100, 0, 100);
    const own = rc.fx.filter((f) => !f._look);
    rc.fx.forEach((f, i) => {
      const d = EFFECTS[EFFECT_INDEX[f.type]]; if (!d) return;
      const off = f.on === false;
      h += `<div class="pp-fx${off ? ' off' : ''}"><div class="pp-fxh"><span>${esc(d.label)}${f._look ? ' · 룩' : ''}</span><button data-ron="${i}" aria-label="${esc(d.label)} ${off ? '켜기' : '끄기'}">${off ? IC.eyeOff : IC.eye}</button><button data-rdel="${i}" aria-label="${esc(d.label)} 삭제">${IC.x}</button></div>`;
      h += recSlider(`${i}.amount`, '강도', f.amount ?? d.amount, 0, 100);
      if (d.ai) {
        const pk = f.target === 'pick', wait = picking === f.id;
        h += `<div class="pp-row"><label>대상</label><div class="pp-flip"><button data-rtgt="${i}:all" class="${pk ? '' : 'on'}">모든 사람</button><button data-rtgt="${i}:pick" class="${pk || wait ? 'on' : ''}">${wait ? '화면을 누르세요' : pk ? '다시 고르기' : '한 사람 고르기'}</button></div></div>`;
        if (AIX.state === 'error') h += '<p class="pp-note err">사람 인식 모델을 불러오지 못했어</p>'; else if (AIX.state !== 'ready') h += '<p class="pp-note">사람 인식 모델을 받는 중</p>';
      }
      for (const [k, l, mn, mx, def] of d.p) {
        const modes = EFFECT_MODES[d.id], v = f[k] ?? def;
        if (modes && k === 'a') { h += `<div class="pp-row"><label>${l}</label><select data-rk="${i}.${k}">${modes.map((m, j) => `<option value="${j}"${j === Math.round(v) ? ' selected' : ''}>${m}</option>`).join('')}</select><span></span><span></span></div>`; continue; }
        h += recSlider(`${i}.${k}`, l, v, mn, mx);
      }
      for (const [k, l, def] of d.colors || []) h += `<div class="pp-row"><label>${l}</label><input type="color" data-rk="${i}.${k}" value="${esc(f[k] || def)}" aria-label="${l}"><span></span><span></span></div>`;
      h += '</div>';
    });
    h += `<p class="rec-h4">VST${own.length ? ` · ${own.length}` : ''}</p><div class="rec-chips">` + EFFECTS.map((d) => `<button data-rfx="${d.id}" class="${own.some((f) => f.type === d.id) ? 'on' : ''}">${esc(d.label)}${d.ai ? '<b>AI</b>' : ''}</button>`).join('') + '</div>';
    return h;
  }
  const recSlider = (k, label, v, min, max) => `<div class="pp-row"><label title="${label}">${label}</label><input type="range" data-rk="${k}" min="${min}" max="${max}" step="1" value="${v}" aria-label="${label}"><output>${fmtV(+v)}</output><span></span></div>`;
  function renderFx() { const box = $('#rcFx'), y = box.scrollTop; box.innerHTML = fxHTML(); box.scrollTop = y; }
  AIX.onChange(() => { if (dlg.open && tab === 'fx') renderFx(); });
  $('#rcFx').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const ds = b.dataset;
    if (ds.rlook) {
      const l = LOOKS.find((x) => x.id === ds.rlook); if (!l) return;
      rc.grade = { ...clone(l.g), mix: rc.grade.mix ?? 100 }; if (l.id !== 'original') rc.grade._p = l.id;
      rc.fx = rc.fx.filter((f) => !f._look).concat(lookFx(l));
    } else if (ds.rfx) {
      const has = rc.fx.some((f) => f.type === ds.rfx && !f._look);
      rc.fx = has ? rc.fx.filter((f) => f.type !== ds.rfx || f._look) : rc.fx.concat(newEffect(ds.rfx));
      if (!has && EFFECTS[EFFECT_INDEX[ds.rfx]].ai) AIX.load().catch(() => {});
    } else if (ds.ron !== undefined) { const f = rc.fx[+ds.ron]; f.on = f.on === false; }
    else if (ds.rdel !== undefined) rc.fx.splice(+ds.rdel, 1);
    else if (ds.rtgt) {
      const [i, m] = ds.rtgt.split(':'); const f = rc.fx[+i];
      if (m === 'all') { f.target = 'all'; picking = null; } else { picking = f.id; $('#rcStage').classList.add('pick'); }
    } else return;
    renderFx();
  });
  $('#rcFx').addEventListener('input', (e) => {
    const k = e.target.dataset.rk; if (!k) return;
    const val = e.target.type === 'color' ? e.target.value : +e.target.value;
    if (k === 'look') rc.grade.mix = val;
    else { const [i, p] = k.split('.'); rc.fx[+i][p] = val; }
    const o = e.target.parentElement.querySelector('output'); if (o) o.textContent = fmtV(val);
  });
  // 한 사람 고르기: 미리보기 화면을 누른다
  cv.addEventListener('click', (e) => {
    if (!picking) return; const f = rc.fx.find((x) => x.id === picking); picking = null; $('#rcStage').classList.remove('pick');
    if (!f) return;
    const r = cv.getBoundingClientRect(); let u = clamp((e.clientX - r.left) / r.width, 0, 1); const v = clamp((e.clientY - r.top) / r.height, 0, 1);
    if (rc.props.flipX) u = 1 - u;
    f.target = 'pick'; f.px = u; f.py = v; renderFx();
  });

  /* ---------- 화면 상태 ---------- */
  function setUI() {
    const recg = phase === 'recording', rev = phase === 'review';
    $('#rcRec').classList.toggle('on', recg); $('#rcRec').setAttribute('aria-label', recg ? '녹화 정지' : '녹화 시작');
    $('#rcRec').hidden = rev; $('#rcRec').disabled = !recg && !stream;
    $('#rcRetake').hidden = !rev; $('#rcTrim').hidden = !rev; $('#rcAdd').disabled = !rev;
    $('#rcTime').classList.toggle('on', recg); $('#dlgRec .rec-lvl').hidden = rev;
    if (!recg && !rev) $('#rcTime span').textContent = '0:00.0';
    for (const id of ['#rcDev', '#rcMic', '#rcRes']) $(id).disabled = recg || rev;
    status(recg ? '녹화 중' : rev ? '구간을 고르고 타임라인에 추가해' : '');
  }
  $('#rcRec').addEventListener('click', () => { if (phase === 'recording') stopRec(); else startRec(); });
  $('#rcRetake').addEventListener('click', retake);
  $$('#dlgRec [data-rtab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.rtab; $$('#dlgRec [data-rtab]').forEach((x) => x.classList.toggle('on', x === b));
    $('#rcCam').hidden = tab !== 'cam'; $('#rcFx').hidden = tab !== 'fx'; if (tab === 'fx') renderFx();
  }));
  const pref = (k, v) => { UI[k] = v; saveUI(); };
  $('#rcDev').addEventListener('change', (e) => { pref('recCam', e.target.value); start(); });
  $('#rcMic').addEventListener('change', (e) => { pref('recMic', e.target.value); start(); });
  $('#rcRes').addEventListener('change', (e) => { pref('recRes', +e.target.value); start(); });
  $('#rcMirror').addEventListener('change', (e) => { rc.props.flipX = e.target.checked; pref('recMirror', e.target.checked); });

  /* ---------- 열기 · 닫기 · 추가 ---------- */
  function open() {
    if (!P) return;
    if (playing) stop();
    phase = 'live'; picking = null; rc.props.flipX = !!UI.recMirror;
    $('#rcMirror').checked = rc.props.flipX; $('#rcRes').value = String(UI.recRes || 720);
    $('#rcStage').classList.remove('pick');
    dlg.showModal(); setUI(); if (tab === 'fx') renderFx();
    if (!raf) raf = requestAnimationFrame(draw);
    start().then(setUI);
  }
  function close(force) {
    if (!force && (phase === 'recording' || phase === 'review') && !confirm(phase === 'recording' ? '녹화를 멈추고 버릴까?' : '찍은 영상을 버릴까?')) return false;
    if (rec && rec.state !== 'inactive') { phase = 'off'; rec.onstop = null; rec.stop(); rec = null; }
    discard(); stopStream(); phase = 'off'; picking = null;
    if (dlg.open) dlg.close();
    cancelAnimationFrame(raf); raf = 0; GR.resetHistory && GR.resetHistory();
    requestRender(); return true;
  }
  async function add() {
    if (phase !== 'review' || !take) return;
    $('#rcAdd').disabled = true; status('추가하는 중…');
    try {
      const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
      const name = `Record ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.${take.ext}`;
      const file = new File([take.blob], name, { type: take.blob.type, lastModified: Date.now() });
      const m = await probe(file);
      if (!m || m.error) throw new Error('녹화 파일을 열지 못했어');
      if (!m.duration) { m.duration = take.dur; }
      SESSION.add(m.key); ensureSaved(m);
      const inP = clamp(trim.in, 0, m.duration), outP = clamp(trim.out, inP + 0.1, m.duration);
      let c;
      edit(() => {
        c = addClip('video', prefTrack('video'), T, m);
        c.in = +inP.toFixed(3); c.dur = +(outP - inP).toFixed(3);
        c.grade = clone(rc.grade); c.fx = rc.fx.map((f) => ({ ...clone(f), id: uid() }));
        if (rc.props.flipX) c.props.flipX = true;
      });
      close(true);
      select(c.id); renderTimeline(); renderAssets(); requestRender();
      toast(`녹화 ${(outP - inP).toFixed(1)}초를 추가했어`);
      api.lastClip = c.id;
    } catch (e) { console.error(e); status('추가 실패: ' + (e.message || e)); $('#rcAdd').disabled = false; }
  }
  $('#rcAdd').addEventListener('click', add);
  $('#rcClose').addEventListener('click', () => close());
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  $('#bRec').innerHTML = IC.rec;
  $('#bRec').addEventListener('click', open);

  const api = { open, close, add, rc, trim, get phase() { return phase; }, get take() { return take; }, startRec, stopRec, lastClip: null };
  return api;
})();
