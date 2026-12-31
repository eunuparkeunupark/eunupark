'use strict';
/* Notes made ahead. A synth note is dozens of oscillators and filters; many instruments at once were more than the sound card's thread could
   follow, and it crackled. So every different note (sound + key + velocity + length) is rendered once in the background and kept, and playing it
   again costs next to nothing. What isn't ready yet plays live, as before. Only the note itself is kept: effects, mixer and knobs of the strip stay live.
   Mono channels (808s that slide) stay live too, because a note there depends on the one before. */

const BNC = {
  map: new Map(),       // note id -> { b: batch, at, len }
  batches: new Set(),   // { buf, ids, size, used }, the least used goes first
  size: 0, max: matchMedia('(pointer: coarse)').matches ? 48e6 : 200e6, lanes: (navigator.hardwareConcurrency || 4) > 4 ? 2 : 1,
  jobs: [], busy: 0, timer: 0, sig: new Map(), share: true, off: false,
};
/* What a channel sounds like right now, in short. Kept for one round of the scheduler. */
function bounceSig(ch) {
  let s = BNC.sig.get(ch.id);
  if (s === undefined) { const p = ch.plugin && ch.plugin.params, d = p && p.v && plugDef(ch.plugin); s = d && !plugParams(ch).mono && instReady(ch) ? `${ch.plugin.id}|${P.bpm}|${JSON.stringify(p)}` : null; BNC.sig.set(ch.id, s); }
  return s;
}
const bounceId = (sig, n, dur) => `${n.key}|${n.vel ?? 100}|${dur.toFixed(4)}|${sig}`;
/* Plays the kept note. false: not there. */
function playBounced(ctx, out, ch, n, t, dur) {
  if (ctx !== AU.ctx || BNC.off) return false;
  const sig = bounceSig(ch), x = sig && BNC.map.get(bounceId(sig, n, dur)); if (!x) return false;
  x.b.used = performance.now();
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = x.b.buf; s.connect(g); g.connect(out); s.start(t, x.at, x.len);
  trackVoice(ctx, voiceRec(g, [s], t, t + x.len, 0.3)); return true;
}
/* The notes to come, soonest first, a few of one channel together. */
function bouncePlan() {
  const sd = stepSec(), jobs = [], seen = new Set(); let room = BNC.max; BNC.sig.clear();
  const pats = PB.on && PB.pm === 'song' || !PB.on && PB.mode === 'song' ? (() => { const at = PB.on ? PB.step : PB.cursor, cs = P.clips.filter((c) => c.pattern && !c.mute); return [curPat().id, ...[...cs.filter((c) => c.start + c.len > at), ...cs].sort((a, b) => (a.start + a.len > at ? a.start : 1e9 + a.start) - (b.start + b.len > at ? b.start : 1e9 + b.start)).map((c) => c.pattern)]; })() : [curPat().id];
  for (const pid of new Set(pats)) {
    const pt = patById(pid); if (!pt) continue;
    for (const ch of P.channels) {
      if (ch.mute || !(pt.notes[ch.id] || []).length) continue;
      const sig = bounceSig(ch); if (!sig) continue;
      const p = plugParams(ch); let job = null;
      for (const n of [...pt.notes[ch.id]].sort((a, b) => a.t - b.t)) {
        const dur = n.len * sd, id = bounceId(sig, n, dur), len = Math.max(dur, (p.attack || 0) + (p.hold || 0)) + (p.release || 0) * 4 + 0.4;
        if (n.mute || seen.has(id) || len > 16) continue; seen.add(id);
        room -= len * 384e3; if (room < 0) return jobs;
        const have = BNC.map.get(id); if (have) { have.b.used = performance.now(); continue; }
        if (!job || job.notes.length >= 8 || job.sec + len > 24) jobs.push(job = { plugin: JSON.parse(JSON.stringify(ch.plugin)), bpm: P.bpm, notes: [], sec: 0 });
        job.notes.push({ id, key: n.key, vel: n.vel ?? 100, dur, len }); job.sec += len;
      }
    }
  }
  return jobs;
}
async function bounceRun(job) {
  const sr = AU.ctx.sampleRate, off = new OfflineAudioContext(2, Math.ceil((job.sec + 0.1) * sr), sr), pl = plugDef(job.plugin), p = plugParams({ plugin: job.plugin }), got = [];
  off.destination.channelInterpretation = 'discrete'; // a mono voice stays on the left only, so it can be told apart and kept mono (the pan law differs)
  if (BNC.share && WTC.get(AU.ctx)) WTC.set(off, WTC.get(AU.ctx)); // the wave tables are the same: no need to work them out again
  let at = 0;
  for (const n of job.notes) {
    const t = Math.ceil(at * sr) / sr, g = off.createGain(); g.connect(off.destination); LASTREC = null;
    try { pl.voice(off, g, n.key, t, n.dur, n.vel / 127, p); } catch (e) { if (BNC.share) { BNC.share = false; return bounceRun(job); } throw e; }
    if (LASTREC && LASTREC.end <= t + n.len) got.push({ id: n.id, at: t, len: LASTREC.end - t }); else g.disconnect();
    at = t + n.len;
  }
  let buf = await off.startRendering(); const R = buf.getChannelData(1); let two = 0;
  for (const x of got) { const a = Math.round(x.at * sr), b = Math.round((x.at + x.len) * sr); let s = false; for (let i = a; i < b; i++) if (R[i]) { s = true; break; } x.st = s; two += s ? 1 : 0; }
  if (!two) { const m = new AudioBuffer({ length: buf.length, sampleRate: sr, numberOfChannels: 1 }); m.copyToChannel(buf.getChannelData(0), 0); buf = m; }
  const b = { buf, ids: [], size: buf.length * buf.numberOfChannels * 4, used: performance.now() };
  for (const x of got) if (!two || x.st) { BNC.map.set(x.id, { b, at: x.at, len: x.len }); b.ids.push(x.id); }
  BNC.batches.add(b); BNC.size += b.size;
  while (BNC.size > BNC.max && BNC.batches.size > 1) { let o = null; for (const y of BNC.batches) if (y !== b && (!o || y.used < o.used)) o = y; for (const id of o.ids) if (BNC.map.get(id)?.b === o) BNC.map.delete(id); BNC.batches.delete(o); BNC.size -= o.size; }
}
function bouncePump() {
  while (BNC.busy < BNC.lanes && BNC.jobs.length) {
    const job = BNC.jobs.shift(); if (!P || job.bpm !== P.bpm) continue; // LFOs and delays follow the tempo
    BNC.busy++; bounceRun(job).catch((e) => { console.warn('bounce', e); BNC.off = true; BNC.jobs = []; }).finally(() => { BNC.busy--; setTimeout(bouncePump, 0); });
  }
}
/* Call after anything changed; waits until it stays the same for a moment. */
function bounceSoon(ms = 600) {
  clearTimeout(BNC.timer); if (BNC.off) return;
  BNC.timer = setTimeout(() => { if (!P || !AU.ctx || document.hidden) return; if (pendingSnap) { bounceSoon(); return; } BNC.jobs = bouncePlan(); bouncePump(); }, ms);
}
