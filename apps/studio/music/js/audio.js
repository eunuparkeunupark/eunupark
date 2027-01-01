'use strict';
/* Audio engine: plugin voices (plugins.js) and sample voices (files the user dragged in), look-ahead scheduler, WAV export. */

const AU = { ctx: null, master: null, bufs: new Map(), missing: new Set(), loading: new Map() };
function actx() {
  if (!AU.ctx) {
    AU.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' }); // a little more room than 'interactive', so a busy moment doesn't tear the sound
    AU.master = AU.ctx.createGain(); AU.master.gain.value = 0.85;
    const comp = AU.ctx.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4;
    AU.out = AU.ctx.createGain(); AU.master.connect(comp); comp.connect(AU.out); AU.out.connect(AU.ctx.destination);
    if (AU.ctx.audioWorklet) AU.ctx.audioWorklet.addModule('js/limiter.js').then(() => { const l = new AudioWorkletNode(AU.ctx, 'ep-limiter', { outputChannelCount: [2] }); AU.out.connect(l); l.connect(AU.ctx.destination); AU.out.disconnect(AU.ctx.destination); AU.lim = l; }).catch((e) => console.warn('limiter', e));
    AU.an = AU.ctx.createAnalyser(); AU.an.fftSize = 512; comp.connect(AU.an);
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
      const rec = (await idb.get('samples', key)) || (await cloudSample(key));
      if (!rec) { AU.missing.add(key); return null; }
      const buf = await actx().decodeAudioData(await rec.blob.arrayBuffer());
      AU.bufs.set(key, buf); AU.missing.delete(key); return buf;
    } catch (e) { console.error('sample', key, e); AU.missing.add(key); return null; } finally { AU.loading.delete(key); }
  })();
  AU.loading.set(key, pr); return pr;
}
/* Loads what the song needs: sound files and recorded instruments. wait (ms): start without the instruments after that long. */
async function ensureSamples(wait) {
  if (!P) return;
  const inst = Promise.all(P.channels.map(instFor));
  await (wait ? Promise.race([inst, new Promise((r) => { setTimeout(r, wait); })]) : inst); if (!P) return;
  const keys = [...new Set(P.channels.map((c) => c.sample && c.sample.key).filter(Boolean))];
  const before = AU.missing.size;
  await Promise.all(keys.map(loadSample)); if (!P) return;
  for (const c of P.clips) if (c.audio && c.fit) clipBuf(c, chById(c.audio), stepSec());
  if (AU.missing.size && AU.missing.size !== before) { toast('Some sounds aren’t in this browser. Drag them onto their channels again.'); renderChannels(); }
}

/* Play one note of a channel at time t on ctx → out. A channel without a sound file is silent.
   Key 60 (C4) plays the file at its own pitch. Pitched channels stop at the end of the note. */
function voice(ctx, out, ch, n, t, dur) {
  if (ch.plugin) {
    const pl = plugDef(ch.plugin); if (!pl) return;
    if (!playBounced(ctx, out, ch, n, t, dur)) pl.voice(ctx, out, n.key, t, dur, (n.vel ?? 100) / 127, plugParams(ch)); return;
  }
  const buf = ch.sample && AU.bufs.get(ch.sample.key); if (!buf) return;
  const g = ctx.createGain(); g.gain.value = ((n.vel ?? 100) / 127) * 1.2; g.connect(out);
  const d = ch.drum, rate = 2 ** ((n.key - 60 + (d ? +d.tune || 0 : 0)) / 12);
  const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
  s.connect(g); s.start(t);
  if (d && d.att > 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(((n.vel ?? 100) / 127) * 1.2, t + d.att / 1000); }
  const cut = d && d.len < 100 ? Math.max(0.01, (buf.duration / rate) * (d.len / 100)) : Infinity; // Length: fades out over the last 40%
  if (cut < Infinity && !(ch.tonal && dur < cut)) { const v = ((n.vel ?? 100) / 127) * 1.2, a = Math.max(t + (d.att || 0) / 1000, t + cut * 0.6); g.gain.setValueAtTime(v, a); g.gain.linearRampToValueAtTime(0, Math.max(a + 0.005, t + cut)); s.stop(Math.max(a, t + cut) + 0.02); return; }
  if (ch.tonal) { g.gain.setValueAtTime(g.gain.value, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.05); s.stop(t + dur + 0.4); }
}
const hasSound = () => P.channels.some((c) => (c.plugin && PLUGINS[c.plugin.id]) || (c.sample && AU.bufs.has(c.sample.key)));
const NO_SOUND = 'Add drums or an instrument with +.';
function preview(ch, key, len = 2) { if (!ch) return; const ctx = actx(); if (ch.sample) loadSample(ch.sample.key); voice(ctx, chanIn(ctx, AU.master, ch), ch, { key, vel: 100 }, ctx.currentTime + 0.01, len * stepSec()); }

/* ---------- scheduling ---------- */
let IDX = null; // patternId -> { len, at: Map(whole step -> [[ch, note]] that start inside it) }
let TRK_ON = null; // track ids that play (mute / solo)
let ONLY = null;   // channel id while rendering one stem
function buildIndex() {
  IDX = new Map();
  for (const pt of P.patterns) {
    const at = new Map();
    for (const ch of P.channels) for (const n of pt.notes[ch.id] || []) { if (n.mute) continue; const k = Math.floor(n.t + EPS), a = at.get(k) || []; a.push([ch, n]); at.set(k, a); }
    IDX.set(pt.id, { len: patLen(pt), at });
  }
  const solo = P.tracks.some((t) => t.solo);
  TRK_ON = new Set(P.tracks.filter((t) => !t.mute && (!solo || t.solo)).map((t) => t.id));
  buildAuto();
}
/* Swing (FL / Ableton groove): every second 16th is pushed late, up to half a step. */
const swingAt = (x, sd) => { if (!P.swing) return 0; const m = x % 2; return sd * (P.swing / 100) * 0.5 * (m <= 1 ? m : 2 - m); };
/* ---------- audio clips that fit the tempo ----------
   clip.fit = how many steps the whole file lasts. The sound is stretched to that without changing its pitch (WSOLA: overlapping
   pieces laid closer or farther apart, each moved a little so its wave lines up with the one before). */
const FITS = new Map();
function stretch(buf, k) {
  const sr = buf.sampleRate, win = Math.round(sr * 0.05) & ~1, hop = win / 2, seek = Math.round(sr * 0.012), n = Math.max(1, Math.round(buf.length * k));
  const out = new AudioBuffer({ length: n, numberOfChannels: buf.numberOfChannels, sampleRate: sr });
  const src = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i)), dst = src.map((_, i) => out.getChannelData(i)), m = src[0], L = m.length;
  const w = Float32Array.from({ length: win }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win));
  let prev = 0;
  for (let o = 0; o < n; o += hop) {
    let p = Math.round(o / k);
    if (o) { // the piece that continues the last one best
      const want = prev + hop; let best = -Infinity, bp = p;
      for (let pass = 0, st = 8, mid = p, r = seek; pass < 2; pass++, st = 1, mid = bp, r = 8) for (let q = Math.max(0, mid - r); q <= mid + r; q += st) {
        let c = 0, e = 1e-9; for (let i = 0; i < hop; i += 6) { const x = m[q + i] || 0; c += x * (m[want + i] || 0); e += x * x; }
        c /= Math.sqrt(e); if (c > best) { best = c; bp = q; }
      }
      p = bp;
    }
    for (let ch = 0; ch < src.length; ch++) { const s = src[ch], d = dst[ch]; for (let i = 0; i < win && o + i < n; i++) if (p + i < L) d[o + i] += s[p + i] * (!o && i < hop ? 1 : w[i]); }
    prev = p;
  }
  return out;
}
/* What a clip plays at this tempo. */
function clipBuf(c, ch, sd) {
  const buf = ch && ch.sample && AU.bufs.get(ch.sample.key); if (!buf || !c.fit) return buf || null;
  const k = clamp((c.fit * sd) / buf.duration, 0.1, 10); if (Math.abs(k - 1) < 0.002) return buf;
  const id = `${ch.sample.key}|${k.toFixed(4)}`; let r = FITS.get(id);
  if (!r) { r = stretch(buf, k); FITS.set(id, r); if (FITS.size > 16) FITS.delete(FITS.keys().next().value); }
  return r;
}
/* Audio clip: the channel's whole sample from offset (seconds), cut at the clip end. */
function playAudioClip(ctx, out, c, t, offset, sd) {
  const ch = chById(c.audio), buf = clipBuf(c, ch, sd); if (!buf || offset >= buf.duration) return;
  if (ONLY && ch.id !== ONLY) return;
  const g = ctx.createGain(); g.gain.value = (100 / 127) * 1.2; g.connect(chanIn(ctx, out, ch));
  const s = ctx.createBufferSource(); s.buffer = buf; s.connect(g); s.start(t, offset);
  const end = t + c.len * sd - (offset - (c.off || 0) * sd); g.gain.setValueAtTime(g.gain.value, Math.max(t, end - 0.01)); g.gain.linearRampToValueAtTime(0, end); s.stop(end + 0.01);
}
/* Everything that starts in [step, step + 1). Notes and clips may start between two steps. first: also audio clips already under way. */
function fireStep(ctx, out, mode, step, t, sd, first) {
  if (!IDX) buildIndex();
  /* pattern steps [l0, l0 + n) sound at song position x0 */
  const fire = (ix, l0, n, x0, loop) => {
    for (let k = Math.floor(l0 + EPS); k < l0 + n - EPS; k++) for (const [ch, nt] of ix.at.get(loop ? k % ix.len : k) || []) {
      const l = k + nt.t - Math.floor(nt.t + EPS); if (l < l0 - EPS || l >= l0 + n - EPS || (ONLY && ch.id !== ONLY)) continue;
      const x = x0 + l - l0; voice(ctx, chanIn(ctx, out, ch), ch, nt, t + (x - step) * sd + swingAt(x, sd), nt.len * sd);
    }
  };
  if (mode === 'pattern') { const ix = IDX.get(curPat().id); if (ix) fire(ix, step, 1, step, false); return; }
  FIRE = step; try {
  for (const c of P.clips) {
    const a = Math.max(step, c.start), b = Math.min(step + 1, c.start + c.len);
    if (b - a < EPS || c.auto || c.mute || !TRK_ON.has(c.track)) continue;
    const off = c.off || 0;
    if (c.audio) { if (c.start > step - EPS || first) playAudioClip(ctx, out, c, t + (a - step) * sd, (a - c.start + off) * sd, sd); continue; }
    const ix = IDX.get(c.pattern); if (ix) fire(ix, (a - c.start + off) % ix.len, b - a, a, true);
  }
  fireAuto(out, step, t, sd, first);
  } finally { FIRE = null; }
}

const PB = { on: false, mode: 'song', pm: 'song', step: 0, next: 0, timer: 0, raf: 0, bus: null, anchors: [], cursor: 0 };
const loopOn = () => PB.pm === 'song' && P.loop && P.loop.on;
function loopStart() { return loopOn() ? P.loop.a : 0; }
function loopEnd() {
  if (PB.pm === 'pattern') return patLen(curPat());
  if (loopOn()) return P.loop.b;
  return Math.max(16, Math.ceil(songEnd() / 16) * 16);
}
/* Metronome click: higher on the first beat of a bar. Live only, never in the export. */
function click(ctx, t, accent) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.value = accent ? 1760 : 1175; o.type = 'sine';
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.32, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g); g.connect(AU.out); o.start(t); o.stop(t + 0.07);
}
/* countIn: one bar of clicks before the first step (used when recording with the metronome on). */
async function play(opts = {}) {
  if (PB.on || PB.wait) return;
  const ctx = actx(); PB.wait = true;
  try { await ensureSamples(4000); } finally { PB.wait = false; }
  if (!P || PB.on) return; buildIndex();
  if (!hasSound()) toast(NO_SOUND);
  PB.pm = PB.mode === 'song' && !songEnd() ? 'pattern' : PB.mode; // nothing in the playlist yet → loop the pattern
  PB.on = true; PB.bus = ctx.createGain(); PB.bus.connect(AU.master); syncMixer();
  const a = loopStart(), b = loopEnd();
  PB.step = PB.pm === 'song' ? (PB.cursor >= a && PB.cursor < b ? PB.cursor : a) : 0;
  for (const c of P.channels) chanIn(ctx, PB.bus, c); // the strips and their effects take a moment to build: before the clock is read, or the first notes come late
  PB.next = ctx.currentTime + 0.1;
  if (opts.countIn) { const sd = stepSec(); for (let i = 0; i < 4; i++) click(ctx, PB.next + i * 4 * sd, i === 0); PB.next += 16 * sd; }
  PB.t0 = PB.next; PB.first = true; PB.anchors = []; PL.free = PR.free = false; PL.sl = PR.sl = null;
  tick(); bounceSoon(0); PB.timer = setInterval(tick, 25);
  const frame = () => { if (!PB.on) return; drawPlayhead(); PB.raf = requestAnimationFrame(frame); };
  frame(); renderTransport();
}
const AHEAD = 0.3; // seconds handed over in advance: the page may be busy that long (a big redraw) before anything is heard
function tick() {
  const ctx = AU.ctx, sd = stepSec(); BNC.sig.clear();
  while (PB.next < ctx.currentTime + AHEAD) {
    const past = PB.next + sd < ctx.currentTime; // the page hung longer than that: skip what should already have sounded instead of playing it all at once
    if (PB.step >= loopEnd() || PB.step < loopStart() && loopOn()) { PB.step = loopStart(); PB.first = true; }
    if (past) PB.first = true; else { fireStep(ctx, PB.bus, PB.pm, PB.step, PB.next, sd, PB.first); PB.first = false; }
    if (!past && UI.metro && PB.step % 4 === 0) click(ctx, PB.next, PB.step % 16 === 0);
    PB.anchors.push({ step: PB.step, time: PB.next, sd }); if (PB.anchors.length > 48) PB.anchors.shift();
    PB.next += sd; PB.step++;
  }
}
function stop() {
  if (!PB.on) return;
  PB.on = false; clearInterval(PB.timer); cancelAnimationFrame(PB.raf);
  const b = PB.bus, ctx = AU.ctx; dropLiveGraph(b); b.gain.setTargetAtTime(0, ctx.currentTime, 0.015); setTimeout(() => b.disconnect(), 300);
  if (AUT.size) { syncMixer(); if (UI.tab === 'mixer' && UI.pr) renderMixer(); } // knobs go back to where they were set
  drawPlayhead(); renderTransport();
  if (typeof REC !== 'undefined' && REC.on) stopRec();
}
/* Current playing position in steps (fractional), or null when stopped. */
function playPos() {
  if (!PB.on || !AU.ctx) return null;
  const now = AU.ctx.currentTime; let a = null;
  for (const x of PB.anchors) if (x.time <= now) a = x; else break;
  if (!a) return PB.anchors[0] && PB.anchors[0].time <= now + 0.2 ? PB.anchors[0].step : null;
  return a.step + clamp((now - a.time) / a.sd, 0, 1);
}

/* ---------- export ---------- */
const fileSafe = (s) => String(s || 'music').replace(/[\\/:*?"<>|]+/g, '_');
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/* Render the song offline (the same schedule as playback). only = one channel id for a stem. prog(0..1). */
async function renderSong(only, prog) {
  const steps = songEnd();
  const sd = stepSec(), sr = 44100, len = Math.ceil((steps * sd + 2) * sr);
  const off = new OfflineAudioContext(2, len, sr);
  const m = off.createGain(); m.gain.value = masterGain();
  const comp = off.createDynamicsCompressor(); comp.threshold.value = -6; comp.ratio.value = 4; m.connect(comp); comp.connect(off.destination);
  buildIndex(); ONLY = only || null;
  try { for (let s = 0; s < steps; s++) fireStep(off, m, 'song', s, 0.02 + s * sd, sd, s === 0); } finally { ONLY = null; }
  // progress: pause the render at checkpoints
  const dur = len / sr, K = 40;
  if (prog) for (let i = 1; i < K; i++) { const t = Math.floor((dur * i / K) * sr / 128) * 128 / sr; off.suspend(t).then(() => { prog(i / K); off.resume(); }).catch(() => {}); }
  return limitBuffer(await off.startRendering());
}
async function exportWav() {
  if (!songEnd()) { toast('Put a pattern in the playlist first.'); return; }
  const btn = $('#bExport'); if (btn.classList.contains('prog')) return;
  btnProg(btn, 0);
  try {
    await ensureSamples(); buildIndex();
    if (!hasSound()) { toast(NO_SOUND); return; }
    const buf = await renderSong(null, (f) => btnProg(btn, f));
    btnProg(btn, 1);
    const blob = wavBlob(buf);
    download(blob, `${fileSafe(P.name)}.wav`);
    toast('Downloaded WAV.');
    return blob;
  } finally { setTimeout(() => btnProg(btn, null), 250); }
}
/* AudioBuffer → .m4a with WebCodecs (the muxer is Video's). null = this browser can't encode that codec. */
async function encodeAudio(buf, mux, codec, prog) {
  if (!('AudioEncoder' in window)) return null;
  if (mux === 'opus' && buf.sampleRate !== 48000) { const o = new OfflineAudioContext(2, Math.ceil(buf.duration * 48000), 48000), s = o.createBufferSource(); s.buffer = buf; s.connect(o.destination); s.start(); buf = await o.startRendering(); }
  const sr = buf.sampleRate, cfg = { codec, sampleRate: sr, numberOfChannels: 2, bitrate: 192000 };
  try { if (!(await AudioEncoder.isConfigSupported(cfg)).supported) return null; } catch { return null; }
  const { Muxer, ArrayBufferTarget } = await import('../../video/vendor/mp4-muxer.js');
  const m = new Muxer({ target: new ArrayBufferTarget(), audio: { codec: mux, numberOfChannels: 2, sampleRate: sr }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
  let err = null; const enc = new AudioEncoder({ output: (c, meta) => m.addAudioChunk(c, meta), error: (e) => { err = e; } }); enc.configure(cfg);
  const L = buf.getChannelData(0), R = buf.getChannelData(1), N = 4800;
  for (let i = 0; i < buf.length && !err; i += N) {
    const fr = Math.min(N, buf.length - i), data = new Float32Array(fr * 2); data.set(L.subarray(i, i + fr), 0); data.set(R.subarray(i, i + fr), fr);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: fr, numberOfChannels: 2, timestamp: Math.round((i / sr) * 1e6), data }); enc.encode(ad); ad.close();
    if (enc.encodeQueueSize > 40) await new Promise((r) => setTimeout(r)); prog && prog(i / buf.length);
  }
  if (!err) await enc.flush().catch((e) => { err = e; });
  try { enc.close(); } catch {}
  if (err) { console.warn('encode', codec, err); return null; }
  m.finalize(); return new Blob([m.target.buffer], { type: 'audio/mp4' });
}
/* Stems: one WAV per channel that sounds in the song, together in a .zip. */
async function exportStems() {
  if (!songEnd()) { toast('Put a pattern in the playlist first.'); return; }
  const btn = $('#bExport'); if (btn.classList.contains('prog')) return;
  btnProg(btn, 0);
  try {
    await ensureSamples(); buildIndex();
    const used = new Set();
    for (const c of P.clips) {
      if (c.auto || c.mute || !TRK_ON.has(c.track)) continue;
      if (c.audio) used.add(c.audio);
      else { const pt = patById(c.pattern); if (pt) for (const id in pt.notes) if (pt.notes[id].length) used.add(id); }
    }
    const chans = P.channels.filter((c) => used.has(c.id) && ((c.plugin && PLUGINS[c.plugin.id]) || (c.sample && AU.bufs.has(c.sample.key))));
    if (!chans.length) { toast(NO_SOUND); return; }
    const files = [], names = new Set();
    for (let i = 0; i < chans.length; i++) {
      const buf = await renderSong(chans[i].id, (f) => btnProg(btn, (i + f) / chans.length));
      let nm = `${String(i + 1).padStart(2, '0')} ${fileSafe(chans[i].name)}.wav`; while (names.has(nm)) nm = nm.replace(/\.wav$/, '_.wav'); names.add(nm);
      files.push({ name: nm, data: new Uint8Array(await wavBlob(buf).arrayBuffer()) });
    }
    btnProg(btn, 1);
    const blob = zipStore(files);
    download(blob, `${fileSafe(P.name)} stems.zip`);
    toast(files.length > 1 ? `Downloaded ${files.length} stems.` : 'Downloaded 1 stem. Channels without a sound are left out.');
    return blob;
  } finally { setTimeout(() => btnProg(btn, null), 250); }
}
/* Minimal .zip (no compression) for the stems. */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(d) { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, nm.length, true);
    parts.push(h, nm, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    cen.push(c, nm);
    off += 30 + nm.length + f.data.length;
  }
  const size = cen.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e], { type: 'application/zip' });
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
