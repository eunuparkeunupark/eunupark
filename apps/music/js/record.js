'use strict';
/* Microphone recording. Rec starts playback and records the mic with MediaRecorder; Rec again, or Stop,
   ends it. The take is trimmed by the time between the recorder starting and the first beat (plus the
   output latency), saved as a WAV sample in IndexedDB and placed as a new sample channel:
   SONG mode: a new "Rec n" pattern holding one note, clipped into the playlist where recording started.
   PAT mode: one note at step 0 of the current pattern. One undo step. */

const REC = { on: false, busy: false, stream: null, mr: null, chunks: [], t0: 0, start: 0, mode: 'song', an: null, src: null, raf: 0 };

async function toggleRec() {
  if (REC.busy) return;
  if (REC.on) { stopRec(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast('Recording isn’t supported in this browser.'); return; }
  REC.busy = true;
  try {
    REC.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    REC.busy = false; console.error(e);
    toast(e && e.name === 'NotAllowedError' ? 'Allow the microphone to record.' : 'No microphone found.');
    return;
  }
  if (PB.on) stop();
  const ctx = actx();
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  REC.mr = new MediaRecorder(REC.stream, type ? { mimeType: type } : undefined);
  REC.chunks = [];
  REC.mr.ondataavailable = (e) => { if (e.data && e.data.size) REC.chunks.push(e.data); };
  REC.mr.onstop = () => finishRec().catch((e) => { console.error(e); toast('Couldn’t save the recording.'); }).finally(() => { REC.busy = false; renderRec(); });
  REC.mode = PB.mode; REC.start = PB.mode === 'song' ? PB.cursor : 0;
  await new Promise((res) => { REC.mr.onstart = res; REC.mr.start(); });
  REC.t0 = ctx.currentTime;
  REC.on = true; REC.busy = false;
  // level on the button
  REC.src = ctx.createMediaStreamSource(REC.stream); REC.an = ctx.createAnalyser(); REC.an.fftSize = 512; REC.src.connect(REC.an);
  await play({ countIn: !!UI.metro });
  REC.first = PB.t0 || REC.t0; // when the first step sounds
  renderRec(); recLevel();
}
function stopRec() {
  if (!REC.on) return;
  REC.on = false; REC.busy = true;
  cancelAnimationFrame(REC.raf);
  if (PB.on) stop();
  try { REC.mr.stop(); } catch (e) { console.error(e); REC.busy = false; }
  for (const t of REC.stream.getTracks()) t.stop();
  try { REC.src.disconnect(); } catch { /* gone */ }
  renderRec();
}
function recLevel() {
  const b = $('#bRec'), buf = new Float32Array(512);
  const step = () => {
    if (!REC.on) { b.style.removeProperty('--lv'); return; }
    REC.an.getFloatTimeDomainData(buf); let pk = 0; for (let i = 0; i < buf.length; i++) pk = Math.max(pk, Math.abs(buf[i]));
    b.style.setProperty('--lv', `${Math.round(Math.min(1, pk * 1.5) * 6)}px`);
    REC.raf = requestAnimationFrame(step);
  };
  step();
}
function renderRec() {
  const b = $('#bRec'); if (!b) return;
  b.classList.toggle('recording', REC.on); b.classList.toggle('busy', REC.busy && !REC.on);
  b.setAttribute('aria-pressed', String(REC.on)); b.title = REC.on ? 'Stop recording' : 'Record from the microphone';
}
async function finishRec() {
  const blob = new Blob(REC.chunks, { type: REC.mr.mimeType || 'audio/webm' });
  if (!blob.size || !P) return;
  const ctx = actx(), raw = await ctx.decodeAudioData(await blob.arrayBuffer());
  // trim the lead-in so the take lines up with the first beat
  const lead = Math.max(0, (REC.first - REC.t0) + (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
  const from = Math.min(raw.length - 1, Math.round(lead * raw.sampleRate)), len = raw.length - from;
  if (len < raw.sampleRate * 0.1) { toast('The recording was too short.'); return; }
  const buf = new AudioBuffer({ length: len, sampleRate: raw.sampleRate, numberOfChannels: raw.numberOfChannels });
  for (let c = 0; c < raw.numberOfChannels; c++) buf.copyToChannel(raw.getChannelData(c).subarray(from), c);
  const n = P.channels.filter((c) => /^Rec \d+$/.test(c.name)).length + 1, name = `Rec ${n}`;
  const file = new File([wavBlob(buf)], `${name}.wav`, { type: 'audio/wav' });
  const sample = await saveSampleFile(file); if (!sample) return;
  const steps = Math.max(1, Math.ceil(buf.duration / stepSec()));
  edit(() => {
    const ch = chan(name, '#e5534b', { sample }); P.channels.push(ch); S.ch = ch.id;
    if (REC.mode === 'song') {
      const pt = { id: uid(), name, color: '#e5534b', notes: { [ch.id]: [{ t: 0, len: steps, key: 60, vel: 100 }] } };
      P.patterns.push(pt);
      const len = patLen(pt), free = P.tracks.find((t) => !P.clips.some((c) => c.track === t.id && c.start < REC.start + len && REC.start < c.start + c.len)) || P.tracks[P.tracks.length - 1];
      P.clips.push({ id: uid(), track: free.id, pattern: pt.id, start: REC.start, len });
    } else {
      const pt = curPat(); pt.notes[ch.id] = [{ t: 0, len: steps, key: 60, vel: 100 }];
    }
  });
  normMix(P); IDX = null; syncMixer();
  toast(`Saved ${name}.`);
}
