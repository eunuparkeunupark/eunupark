// Video Edit — 자동 자막. 소리 → 글자(타임코드)는 브라우저 안 Whisper(js/whisper-worker.js),
// 오타·띄어쓰기·줄 나누기는 Claude(/api/subs, Haiku). Claude 를 못 쓰면 Whisper 결과를 그대로 줄로 나눈다.
const SUBS = (() => {
  const LANGS = [['', '자동'], ['korean', '한국어'], ['english', 'English'], ['japanese', '日本語'], ['chinese', '中文'], ['spanish', 'Español'], ['french', 'Français'], ['german', 'Deutsch']];
  const MODELS = [['onnx-community/whisper-base', '빠르게 (base)'], ['onnx-community/whisper-small', '정확하게 (small)']];
  const STYLES = ['basic', 'box', 'outline', 'yellow'];
  const LENS = [['short', '짧게'], ['mid', '보통'], ['long', '길게']];
  const maxCharsFor = (len, lang) => { const cjk = !lang || /korean|japanese|chinese/.test(lang); return ({ short: cjk ? 12 : 32, mid: cjk ? 18 : 42, long: cjk ? 24 : 56 })[len] || 18; };
  let job = null, worker = null;

  const dlg = () => $('#dlgSubs');
  function open() {
    if (!P) return; stop();
    const sel = selClip(), hasIO = P.range && P.range.out > P.range.in;
    $('#suRange').innerHTML = [['all', '전체'], ...(hasIO ? [['io', 'I/O 구간']] : []), ...(sel ? [['sel', '선택한 클립 구간']] : [])].map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    if (sel) $('#suRange').value = 'sel';
    $('#suLang').innerHTML = LANGS.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); $('#suLang').value = UI.subLang ?? 'korean';
    $('#suModel').innerHTML = MODELS.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); $('#suModel').value = UI.subModel || MODELS[0][0];
    $('#suLen').innerHTML = LENS.map(([v, l]) => `<option value="${v}">${l}</option>`).join(''); $('#suLen').value = UI.subLen || 'mid';
    $('#suStyle').innerHTML = STYLES.map((id) => `<option value="${id}">${esc(TEXT_PRESETS.find((p) => p.id === id).label)}</option>`).join(''); $('#suStyle').value = UI.subStyle || 'outline';
    $('#suAi').checked = UI.subAi !== false;
    $('#suBar').style.width = '0%'; $('#suStatus').textContent = ''; $('#suGo').hidden = false; $('#suClose').textContent = 'Close';
    dlg().showModal();
  }
  function rangeOf(v) {
    if (v === 'io' && P.range) return [P.range.in, P.range.out];
    if (v === 'sel') { const c = selClip(); if (c) return [c.start, c.start + c.dur]; }
    return [0, duration()];
  }
  // 16kHz mono 로 바꾼다
  async function to16k(buf) {
    const n = Math.max(1, Math.ceil(buf.duration * 16000)); const oac = new OfflineAudioContext(1, n, 16000);
    const s = oac.createBufferSource(); s.buffer = buf; s.connect(oac.destination); s.start(); const r = await oac.startRendering();
    return r.getChannelData(0);
  }
  // 기본 인식기: 워커. onProgress(kind, f) kind = 'load' | 'run'
  function whisper(audio, opt, onProgress) {
    return new Promise((resolve, reject) => {
      if (!worker) worker = new Worker('js/whisper-worker.js', { type: 'module' });
      const segs = [];
      worker.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'load') onProgress('load', m.progress);
        else if (m.type === 'chunk') { segs.push(...m.segments); onProgress('run', (m.i + 1) / m.n); }
        else if (m.type === 'done') resolve(segs);
        else if (m.type === 'error') reject(new Error(m.message));
      };
      worker.onerror = (e) => reject(new Error(e.message || '음성 인식을 시작하지 못했어'));
      const copy = new Float32Array(audio); worker.postMessage({ type: 'run', audio: copy, model: opt.model, language: opt.language || null }, [copy.buffer]);
    });
  }
  // Claude 없이: 문장을 줄 길이에 맞게 나누고 시간은 글자 수 비율로
  function localSplit(segs, maxChars) {
    const out = [];
    for (const s of segs) {
      const words = String(s.text).replace(/\s+/g, ' ').trim().split(' '); const lines = []; let cur = '';
      for (const w of words) { if (cur && (cur + ' ' + w).length > maxChars) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
      if (cur) lines.push(cur);
      const cues = []; for (let i = 0; i < lines.length; i += 2) cues.push(lines.slice(i, i + 2).join('\n'));
      const tot = cues.reduce((n, q) => n + q.length, 0) || 1; let t = s.start;
      for (const q of cues) { const d = (s.end - s.start) * q.length / tot; out.push({ start: t, end: t + d, text: q }); t += d; }
    }
    return out;
  }
  async function polish(segs, maxChars, lang, onProgress) {
    const getTok = window.EPV_TOKEN; if (!getTok) throw new Error('로그인 정보가 없어');
    const tok = await getTok(); const out = [];
    for (let i = 0; i < segs.length; i += 120) {
      const part = segs.slice(i, i + 120);
      const r = await fetch('/api/subs', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ segments: part, maxChars, lang: lang || 'auto' }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `서버 오류 ${r.status}`);
      out.push(...(j.cues || [])); onProgress(Math.min(1, (i + 120) / segs.length));
    }
    return out;
  }
  // 새 자막 트랙(맨 위)에 텍스트 클립으로 넣는다. undo 한 번.
  function insert(cues, style) {
    const list = cues.filter((q) => q.text && q.end - q.start > 0.05).sort((a, b) => a.start - b.start);
    for (let i = 0; i < list.length - 1; i++) if (list[i].end > list[i + 1].start) list[i].end = list[i + 1].start;
    let ids = [];
    edit(() => {
      const tk = { id: uid(), name: '자막', color: TRACK_COLORS[P.tracks.length % TRACK_COLORS.length], kind: 'video' };
      P.tracks.unshift(tk);
      for (const q of list) {
        if (q.end - q.start < 0.05) continue;
        const c = addClip('text', 0, q.start); applyTextPreset(c, style);
        c.track = tk.id; c.start = +q.start.toFixed(3); c.dur = +(q.end - q.start).toFixed(3); c.text = q.text; c.sub = true; ids.push(c.id);
      }
    });
    renderTimeline(); requestRender(); return ids;
  }
  async function run() {
    if (job) return;
    const ui = job = { cancelled: false };
    const st = (s) => { $('#suStatus').textContent = s; }, bar = (f) => { $('#suBar').style.width = (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%'; };
    const lang = $('#suLang').value, model = $('#suModel').value, len = $('#suLen').value, style = $('#suStyle').value, ai = $('#suAi').checked;
    Object.assign(UI, { subLang: lang, subModel: model, subLen: len, subStyle: style, subAi: ai }); saveUI();
    $('#suGo').hidden = true; $('#suClose').textContent = 'Cancel';
    try {
      const [t0, t1] = rangeOf($('#suRange').value);
      st('소리 모으는 중…'); bar(0.02);
      const mix = await renderMix(t0, t1); if (ui.cancelled) return;
      if (!mix) throw new Error('이 구간에 소리가 없어');
      const audio = await to16k(mix); if (ui.cancelled) return;
      st('음성 인식 모델 받는 중…');
      const segs0 = await api.transcriber(audio, { model, language: lang }, (k, f) => {
        if (ui.cancelled) return;
        if (k === 'load') { st(`음성 인식 모델 받는 중… ${Math.round(f * 100)}%`); bar(0.05 + f * 0.25); }
        else { st(`음성 인식 중… ${Math.round(f * 100)}%`); bar(0.3 + f * 0.55); }
      });
      if (ui.cancelled) return;
      const segs = segs0.map((s) => ({ start: +(s.start + t0).toFixed(2), end: +(s.end + t0).toFixed(2), text: s.text })).filter((s) => s.text.trim());
      if (!segs.length) throw new Error('알아들은 말이 없어');
      const maxChars = maxCharsFor(len, lang);
      let cues = null, note = '';
      if (ai) {
        st('Claude 가 자막 다듬는 중…'); bar(0.87);
        try { cues = await polish(segs, maxChars, lang, (f) => bar(0.87 + f * 0.1)); }
        catch (e) { console.warn('subs polish', e); note = ` · 다듬기 실패(${e.message}), 인식 결과 그대로`; }
        if (ui.cancelled) return;
      }
      if (!cues || !cues.length) cues = localSplit(segs, maxChars);
      const ids = insert(cues, style);
      bar(1); st(`자막 ${ids.length}개를 넣었어${note}`);
      api.last = { segs, cues, ids };
    } catch (e) { console.error(e); st('자동 자막 실패: ' + (e && e.message || e)); }
    finally {
      if (ui.cancelled) { st('취소했어'); if (worker) { worker.terminate(); worker = null; } }
      job = null; $('#suGo').hidden = false; $('#suClose').textContent = 'Close';
    }
  }
  $('#suGo').addEventListener('click', run);
  $('#suClose').addEventListener('click', () => { if (job) job.cancelled = true; else dlg().close(); });
  dlg().addEventListener('cancel', (e) => { if (job) { e.preventDefault(); job.cancelled = true; } });
  const api = { open, run, transcriber: whisper, localSplit, insert, last: null };
  return api;
})();
