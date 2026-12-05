'use strict';
/* Audio engine: built-in synth voices, uploaded samples, look-ahead scheduler, WAV export. */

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
const mtof = (k) => 440 * 2 ** ((k - 69) / 12);
function noise(ctx) {
  if (ctx.__noise) return ctx.__noise;
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return (ctx.__noise = b);
}
function env(ctx, out, t, peak, decay) { const g = ctx.createGain(); g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0008, t + decay); g.connect(out); return g; }
function noiseSrc(ctx, t, dur) { const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.start(t, Math.random() * 0.5); s.stop(t + dur); return s; }
function filt(ctx, type, f, q = 0.7) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }

/* Each synth voice: (ctx, out, t, dur, key). Drum voices treat key 60 as their normal pitch. */
const SYN = {
  kick(ctx, out, t, d, k) {
    const r = 2 ** ((k - 60) / 12), o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160 * r, t); o.frequency.exponentialRampToValueAtTime(44 * r, t + 0.12);
    o.connect(env(ctx, out, t, 1, 0.45)); o.start(t); o.stop(t + 0.5);
    const c = noiseSrc(ctx, t, 0.02), f = filt(ctx, 'highpass', 2500); c.connect(f); f.connect(env(ctx, out, t, 0.25, 0.02));
  },
  snare(ctx, out, t, d, k) {
    const r = 2 ** ((k - 60) / 12);
    const n = noiseSrc(ctx, t, 0.25), f = filt(ctx, 'highpass', 1300 * r); n.connect(f); f.connect(env(ctx, out, t, 0.7, 0.2));
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(220 * r, t); o.frequency.exponentialRampToValueAtTime(160 * r, t + 0.08);
    o.connect(env(ctx, out, t, 0.6, 0.12)); o.start(t); o.stop(t + 0.15);
  },
  clap(ctx, out, t, d, k) {
    const r = 2 ** ((k - 60) / 12), f = filt(ctx, 'bandpass', 1500 * r, 1.2); const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    for (const o of [0, 0.011, 0.022]) { g.gain.setValueAtTime(0.9, t + o); g.gain.exponentialRampToValueAtTime(0.08, t + o + 0.009); }
    g.gain.setValueAtTime(0.7, t + 0.031); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
    const n = noiseSrc(ctx, t, 0.25); n.connect(f); f.connect(g); g.connect(out);
  },
  hat(ctx, out, t, d, k) { const r = 2 ** ((k - 60) / 12), n = noiseSrc(ctx, t, 0.08), f = filt(ctx, 'highpass', 7500 * r); n.connect(f); f.connect(env(ctx, out, t, 0.35, 0.05)); },
  openhat(ctx, out, t, d, k) { const r = 2 ** ((k - 60) / 12), n = noiseSrc(ctx, t, 0.4), f = filt(ctx, 'highpass', 6800 * r); n.connect(f); f.connect(env(ctx, out, t, 0.3, 0.32)); },
  b808(ctx, out, t, d, k) {
    const f0 = mtof(k), o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f0 * 2.2, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.05);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.95, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.35, t + Math.max(0.1, d)); g.gain.setTargetAtTime(0, t + Math.max(0.1, d), 0.06);
    const sh = ctx.createWaveShaper(); sh.curve = SHAPE; o.connect(g); g.connect(sh); sh.connect(out); o.start(t); o.stop(t + d + 0.5);
  },
  keys(ctx, out, t, d, k) {
    const f0 = mtof(k), lp = filt(ctx, 'lowpass', 1800); lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(1100, t + 0.4);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.35); g.gain.setTargetAtTime(0, t + d, 0.07);
    lp.connect(g); g.connect(out);
    for (const [type, det, lv] of [['sawtooth', -7, 0.5], ['sawtooth', 7, 0.5], ['triangle', 0, 0.8]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f0; o.detune.value = det;
      const m = ctx.createGain(); m.gain.value = lv; o.connect(m); m.connect(lp); o.start(t); o.stop(t + d + 0.5);
    }
  },
  pluck(ctx, out, t, d, k) {
    const f0 = mtof(k), lp = filt(ctx, 'lowpass', 900, 4); lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(600, t + 0.18);
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f0;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.0008, t + Math.min(0.5, d + 0.25));
    o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 0.6);
  },
  pad(ctx, out, t, d, k) {
    const f0 = mtof(k), lp = filt(ctx, 'lowpass', 1400);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18, t + 0.25); g.gain.setTargetAtTime(0, t + d, 0.25);
    lp.connect(g); g.connect(out);
    for (const det of [-12, -4, 5, 12]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f0; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + d + 1.5); }
  },
};
const SHAPE = (() => { const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 1.6); } return c; })();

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
  if (AU.missing.size && AU.missing.size !== before) { toast('Some samples aren’t in this browser. Using the built-in sound.'); renderChannels(); }
}

/* Play one note of a channel at time t on ctx → out. */
function voice(ctx, out, ch, n, t, dur) {
  const g = ctx.createGain(); g.gain.value = ((n.vel ?? 100) / 127) * ((ch.vol ?? 80) / 100) * 1.2; g.connect(out);
  const buf = ch.sample && AU.bufs.get(ch.sample.key);
  if (buf) {
    const s = ctx.createBufferSource(); s.buffer = buf;
    s.playbackRate.value = 2 ** ((n.key - 60) / 12); // key 60 = the file's own pitch
    s.connect(g); s.start(t);
    if (ch.tonal) { g.gain.setValueAtTime(g.gain.value, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.05); s.stop(t + dur + 0.4); }
    return;
  }
  (SYN[ch.sound] || SYN.keys)(ctx, g, t, dur, n.key);
}
function preview(ch, key, len = 2) { if (!ch) return; const ctx = actx(); if (ch.sample) loadSample(ch.sample.key); voice(ctx, AU.master, ch, { key, vel: 100 }, ctx.currentTime + 0.01, len * stepSec()); }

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
function fireStep(ctx, out, mode, step, t, sd) {
  if (!IDX) buildIndex();
  const fire = (pid, local) => { const ix = IDX.get(pid); if (!ix) return; for (const [ch, n] of ix.at.get(local) || []) voice(ctx, out, ch, n, t, n.len * sd); };
  if (mode === 'pattern') { fire(curPat().id, step); return; }
  for (const c of P.clips) {
    if (step < c.start || step >= c.start + c.len) continue;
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
  PB.pm = PB.mode === 'song' && !songEnd() ? 'pattern' : PB.mode; // nothing in the playlist yet → loop the pattern
  PB.on = true; PB.bus = ctx.createGain(); PB.bus.connect(AU.master);
  PB.step = PB.pm === 'song' ? Math.min(PB.cursor, loopEnd() - 1) : 0;
  PB.next = ctx.currentTime + 0.06; PB.anchors = [];
  tick(); PB.timer = setInterval(tick, 25);
  const frame = () => { if (!PB.on) return; drawPlayhead(); PB.raf = requestAnimationFrame(frame); };
  frame(); renderTransport();
}
function tick() {
  const ctx = AU.ctx, sd = stepSec();
  while (PB.next < ctx.currentTime + 0.12) {
    if (PB.step >= loopEnd()) PB.step = 0;
    fireStep(ctx, PB.bus, PB.pm, PB.step, PB.next, sd);
    PB.anchors.push({ step: PB.step, time: PB.next, sd }); if (PB.anchors.length > 48) PB.anchors.shift();
    PB.next += sd; PB.step++;
  }
}
function stop() {
  if (!PB.on) return;
  PB.on = false; clearInterval(PB.timer); cancelAnimationFrame(PB.raf);
  const b = PB.bus, ctx = AU.ctx; b.gain.setTargetAtTime(0, ctx.currentTime, 0.015); setTimeout(() => b.disconnect(), 300);
  drawPlayhead(); renderTransport();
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
  toast('Rendering…');
  await ensureSamples(); buildIndex();
  const sd = stepSec(), sr = 44100, len = Math.ceil((steps * sd + 2) * sr);
  const off = new OfflineAudioContext(2, len, sr);
  const m = off.createGain(); m.gain.value = 0.85;
  const comp = off.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4; m.connect(comp); comp.connect(off.destination);
  for (let s = 0; s < steps; s++) fireStep(off, m, 'song', s, 0.02 + s * sd, sd);
  const buf = await off.startRendering();
  const blob = wavBlob(buf);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `${(P.name || 'music').replace(/[\\/:*?"<>|]+/g, '_')}.wav`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Downloaded WAV.');
  return blob;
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
