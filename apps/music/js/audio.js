'use strict';
/* Audio engine: plugin voices (plugins.js) and sample voices (files the user dragged in), look-ahead scheduler, WAV export. */

const AU = { ctx: null, master: null, bufs: new Map(), missing: new Set(), loading: new Map() };
function actx() {
  if (!AU.ctx) {
    AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    AU.master = AU.ctx.createGain(); AU.master.gain.value = 0.85;
    const comp = AU.ctx.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4;
    AU.master.connect(comp); comp.connect(AU.ctx.destination);
  }
  if (AU.ctx.state === 'suspended') AU.ctx.resume();
  return AU.ctx;
}
/* ---------- uploaded samples ---------- */
async function loadSample(key) {
  if (AU.bufs.has(key)) return AU.bufs.get(key);
  if (AU.loading.has(key)) return AU.loading.get(key);
  const pr = (async () => {
    try {
      const rec = await idb.get('samples', key);
      if (!rec) { AU.missing.add(key); return null; }
      const buf = await actx().decodeAudioData(await rec.blob.arrayBuffer());
      AU.bufs.set(key, buf); AU.missing.delete(key); return buf;
    } catch (e) { console.error('sample', key, e); AU.missing.add(key); return null; } finally { AU.loading.delete(key); }
  })();
  AU.loading.set(key, pr); return pr;
}
async function ensureSamples() {
  if (!P) return;
  const keys = [...new Set(P.channels.map((c) => c.sample && c.sample.key).filter(Boolean))];
  const before = AU.missing.size;
  await Promise.all(keys.map(loadSample));
  if (AU.missing.size && AU.missing.size !== before) { toast('Some sounds aren’t in this browser. Drag them onto their channels again.'); renderChannels(); }
}

/* Play one note of a channel at time t on ctx → out. A channel without a sound file is silent.
   Key 60 (C4) plays the file at its own pitch. Pitched channels stop at the end of the note. */
function voice(ctx, out, ch, n, t, dur) {
  if (ch.plugin) {
    const pl = PLUGINS[ch.plugin.id]; if (!pl) return;
    pl.voice(ctx, out, n.key, t, dur, (n.vel ?? 100) / 127, plugParams(ch)); return;
  }
  const buf = ch.sample && AU.bufs.get(ch.sample.key); if (!buf) return;
  const g = ctx.createGain(); g.gain.value = ((n.vel ?? 100) / 127) * 1.2; g.connect(out);
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 2 ** ((n.key - 60) / 12);
  s.connect(g); s.start(t);
  if (ch.tonal) { g.gain.setValueAtTime(g.gain.value, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.05); s.stop(t + dur + 0.4); }
}
const hasSound = () => P.channels.some((c) => (c.plugin && PLUGINS[c.plugin.id]) || (c.sample && AU.bufs.has(c.sample.key)));
const NO_SOUND = 'Add a plugin with + or drag sounds onto the channel list.';
function preview(ch, key, len = 2) { if (!ch) return; const ctx = actx(); if (ch.sample) loadSample(ch.sample.key); voice(ctx, chanIn(ctx, AU.master, ch), ch, { key, vel: 100 }, ctx.currentTime + 0.01, len * stepSec()); }

/* ---------- scheduling ---------- */
let IDX = null; // patternId -> { len, at: Map(localStep -> [[ch, note]]) }
function buildIndex() {
  IDX = new Map();
  for (const pt of P.patterns) {
    const at = new Map();
    for (const ch of P.channels) for (const n of pt.notes[ch.id] || []) { const a = at.get(n.t) || []; a.push([ch, n]); at.set(n.t, a); }
    IDX.set(pt.id, { len: patLen(pt), at });
  }
}
/* Audio clip: the channel's whole sample from offset (seconds), cut at the clip end. */
function playAudioClip(ctx, out, c, t, offset, sd) {
  const ch = chById(c.audio), buf = ch && ch.sample && AU.bufs.get(ch.sample.key); if (!buf || offset >= buf.duration) return;
  const g = ctx.createGain(); g.gain.value = (100 / 127) * 1.2; g.connect(chanIn(ctx, out, ch));
  const s = ctx.createBufferSource(); s.buffer = buf; s.connect(g); s.start(t, offset);
  const end = t + c.len * sd - offset; g.gain.setValueAtTime(g.gain.value, end - 0.01); g.gain.linearRampToValueAtTime(0, end); s.stop(end + 0.01);
}
function fireStep(ctx, out, mode, step, t, sd) {
  if (!IDX) buildIndex();
  const fire = (pid, local) => { const ix = IDX.get(pid); if (!ix) return; for (const [ch, n] of ix.at.get(local) || []) voice(ctx, chanIn(ctx, out, ch), ch, n, t, n.len * sd); };
  if (mode === 'pattern') { fire(curPat().id, step); return; }
  for (const c of P.clips) {
    if (step < c.start || step >= c.start + c.len) continue;
    if (c.audio) { if (step === c.start || PB.first) playAudioClip(ctx, out, c, t, (step - c.start) * sd, sd); continue; }
    const ix = IDX.get(c.pattern); if (!ix) continue;
    fire(c.pattern, (step - c.start) % ix.len);
  }
}

const PB = { on: false, mode: 'song', pm: 'song', step: 0, next: 0, timer: 0, raf: 0, bus: null, anchors: [], cursor: 0 };
function loopEnd() {
  if (PB.pm === 'pattern') return patLen(curPat());
  return Math.max(16, Math.ceil(songEnd() / 16) * 16);
}
async function play() {
  if (PB.on) return;
  const ctx = actx(); await ensureSamples(); buildIndex();
  if (!hasSound()) toast(NO_SOUND);
  PB.pm = PB.mode === 'song' && !songEnd() ? 'pattern' : PB.mode; // nothing in the playlist yet → loop the pattern
  PB.on = true; PB.bus = ctx.createGain(); PB.bus.connect(AU.master); syncMixer();
  PB.step = PB.pm === 'song' ? Math.min(PB.cursor, loopEnd() - 1) : 0;
  PB.next = ctx.currentTime + 0.06; PB.t0 = PB.next; PB.first = true; PB.anchors = [];
  tick(); PB.timer = setInterval(tick, 25);
  const frame = () => { if (!PB.on) return; drawPlayhead(); PB.raf = requestAnimationFrame(frame); };
  frame(); renderTransport();
}
function tick() {
  const ctx = AU.ctx, sd = stepSec();
  while (PB.next < ctx.currentTime + 0.12) {
    if (PB.step >= loopEnd()) PB.step = 0;
    fireStep(ctx, PB.bus, PB.pm, PB.step, PB.next, sd); PB.first = false;
    PB.anchors.push({ step: PB.step, time: PB.next, sd }); if (PB.anchors.length > 48) PB.anchors.shift();
    PB.next += sd; PB.step++;
  }
}
function stop() {
  if (!PB.on) return;
  PB.on = false; clearInterval(PB.timer); cancelAnimationFrame(PB.raf);
  const b = PB.bus, ctx = AU.ctx; dropLiveGraph(b); b.gain.setTargetAtTime(0, ctx.currentTime, 0.015); setTimeout(() => b.disconnect(), 300);
  drawPlayhead(); renderTransport();
  if (typeof REC !== 'undefined' && REC.on) stopRec();
}
/* Current playing position in steps (fractional), or null when stopped. */
function playPos() {
  if (!PB.on || !AU.ctx) return null;
  const now = AU.ctx.currentTime; let a = null;
  for (const x of PB.anchors) if (x.time <= now) a = x; else break;
  if (!a) return PB.anchors[0] ? PB.anchors[0].step : null;
  return a.step + clamp((now - a.time) / a.sd, 0, 1);
}

/* ---------- export ---------- */
async function exportWav() {
  const steps = songEnd();
  if (!steps) { toast('Put a pattern in the playlist first.'); return; }
  const btn = $('#bExport'); if (btn.classList.contains('prog')) return;
  btnProg(btn, 0);
  try {
  await ensureSamples(); buildIndex();
  if (!hasSound()) { toast(NO_SOUND); return; }
  const sd = stepSec(), sr = 44100, len = Math.ceil((steps * sd + 2) * sr);
  const off = new OfflineAudioContext(2, len, sr);
  const m = off.createGain(); m.gain.value = masterGain();
  const comp = off.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4; m.connect(comp); comp.connect(off.destination);
  for (let s = 0; s < steps; s++) fireStep(off, m, 'song', s, 0.02 + s * sd, sd);
  // progress: pause the render at checkpoints and fill the button
  const dur = len / sr, N = 40;
  for (let i = 1; i < N; i++) { const t = Math.floor((dur * i / N) * sr / 128) * 128 / sr; off.suspend(t).then(() => { btnProg(btn, i / N); off.resume(); }).catch(() => {}); }
  const buf = await off.startRendering();
  btnProg(btn, 1);
  const blob = wavBlob(buf);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `${(P.name || 'music').replace(/[\\/:*?"<>|]+/g, '_')}.wav`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Downloaded WAV.');
  return blob;
  } finally { setTimeout(() => btnProg(btn, null), 250); }
}
function wavBlob(buf) {
  const ch = buf.numberOfChannels, n = buf.length, bytes = n * ch * 2;
  const v = new DataView(new ArrayBuffer(44 + bytes));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, ch, true); v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, bytes, true);
  const data = Array.from({ length: ch }, (_, i) => buf.getChannelData(i)); let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const s = clamp(data[c][i], -1, 1); v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); o += 2; }
  return new Blob([v], { type: 'audio/wav' });
}
