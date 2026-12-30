'use strict';
/* Recorded instruments (data/inst/<name>.bin, made by tools/make-inst.py, credits in data/inst/CREDITS.md) and the new electric piano,
   organ and choir. A pack is downloaded the first time a channel needs it. Until then, or when it can't be loaded, the old synthesized voice plays. */

const INST = { packs: new Map(), failed: new Set() }; // name -> { zones, promise, f (0..1 downloaded) }
function instLoad(name) {
  let s = INST.packs.get(name); if (s) return s.promise;
  s = { zones: null, f: 0 }; INST.packs.set(name, s);
  s.promise = (async () => {
    try {
      const r = await fetch(`data/inst/${name}.bin`); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; s.f = total ? Math.min(0.9, (n / total) * 0.9) : 0.5; instTick(name); }
      const all = new Uint8Array(n); let o = 0; for (const x of parts) { all.set(x, o); o += x.length; }
      const hl = new DataView(all.buffer).getUint32(0, true), at = 4 + hl, head = JSON.parse(new TextDecoder().decode(all.subarray(4, at)));
      const zones = await Promise.all(head.zones.map(async (z) => {
        const buf = await actx().decodeAudioData(all.slice(at + z.o, at + z.o + z.n).buffer), d = buf.getChannelData(0); let m = 0, i = 0;
        for (let j = 0; j < d.length; j += 3) m = Math.max(m, Math.abs(d[j]));
        const lim = Math.min(d.length, buf.sampleRate * 0.08); while (i < lim && Math.abs(d[i]) < m * 0.012) i++; // silence the mp3 encoder put in front
        const off = i >= lim ? 0 : Math.max(0, i / buf.sampleRate - 0.002), late = off > 0.012 ? off : 0;
        return { k: z.k, c: z.c, l: z.l, buf, off, ls: z.le ? z.ls + late : 0, le: z.le ? Math.min(z.le + late, buf.duration) : 0 };
      }));
      s.zones = zones; s.f = 1; INST.failed.delete(name); instTick(name); return true;
    } catch (e) {
      console.error('instrument', name, e); INST.packs.delete(name); instTick(name);
      if (!INST.failed.has(name)) { INST.failed.add(name); toast('Couldn’t load this instrument. A simpler sound plays instead.'); }
      return false;
    }
  })();
  return s.promise;
}
/* The pack a channel needs now (null = none). */
function packOf(ch) { const d = ch && ch.plugin && plugDef(ch.plugin); return d && d.pack ? d.pack(plugParams(ch)) : null; }
const instFor = (ch) => { const n = packOf(ch); return n ? instLoad(n) : Promise.resolve(true); };
const instReady = (ch) => { const n = packOf(ch); return !n || !!(INST.packs.get(n) || {}).zones; };
function instTick(name) { if (typeof presetProgress === 'function') presetProgress(name); }

/* ---------- playing a pack ---------- */
const SAMP = [
  K('tone', 'Tone', 0, 100, 1, 60), K('low', 'Low', -12, 12, 0.5, 0, sgn(' dB')), K('dyn', 'Dynamics', 0, 100, 1, 60), K('wide', 'Double', 0, 100, 1, 0), K('lofi', 'Lo-fi', 0, 100, 1, 0),
  K('attack', 'Attack', 0, 3, 0.005, 0, sec), K('decay', 'Decay', 0.05, 10, 0.05, 10, (v) => (v >= 10 ? 'Natural' : sec(v))), K('release', 'Release', 0.02, 5, 0.01, 0.3, sec), K('oct', 'Octave', -2, 2, 1, 0, sgn('')),
  ...XFX, VOLK,
];
function sampVoice(zones, ctx, out, key, t, dur, amp, p, gain = 1) {
  key += p.oct * 12;
  const end = t + Math.max(dur, 0.02), stopAt = Math.max(end, t + p.attack) + p.release * 2.4 + 0.05, srcs = []; let near = 1e9;
  for (const z of zones) near = Math.min(near, Math.abs(z.k - key));
  const two = zones.some((z) => z.l === 0), hot = two ? clamp((amp - 0.45) / 0.4, 0, 1) : 1, k = 1 - p.dyn / 100;
  const vg = ctx.createGain(), eg = ctx.createGain(); vg.connect(out);
  const peak = (k + (1 - k) * amp ** 1.3) * 0.62 * gain, g = eg.gain;
  if (p.attack > 0.004) { g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + p.attack); } else g.setValueAtTime(peak, t);
  if (p.decay < 10 && end > t + p.attack) g.setTargetAtTime(0, t + p.attack, p.decay / 3);
  g.setTargetAtTime(0, Math.max(end, t + p.attack), p.release / 3); eg.connect(vg);
  // tone: 60 leaves the recording alone, below closes a low-pass, above lifts the top; soft notes are a little darker
  const lp = ctx.createBiquadFilter(), hs = ctx.createBiquadFilter(), ls = ctx.createBiquadFilter();
  const dark = p.tone < 60 ? cut2(46 + p.tone * 0.88) : 20000; lp.type = 'lowpass'; lp.Q.value = 0.3;
  lp.frequency.value = clamp(dark * (p.lofi ? 2 ** (-p.lofi / 38) * 0.6 : 1) * (0.55 + 0.45 * Math.min(1, amp + (1 - p.dyn / 100))), 120, 20000);
  hs.type = 'highshelf'; hs.frequency.value = clamp(hz(key) * 8, 900, 3200); hs.gain.value = p.tone > 60 ? (p.tone - 60) * 0.25 : 0; ls.type = 'lowshelf'; ls.frequency.value = 180; ls.gain.value = p.low + (p.lofi ? -p.lofi / 20 : 0);
  lp.connect(hs); hs.connect(ls); ls.connect(eg);
  let wow = null; if (p.lofi > 0) { wow = ctx.createGain(); for (const [r, c] of [[0.7, 0.16], [6.3, 0.04]]) { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = r; og.gain.value = p.lofi * c; o.connect(og); og.connect(wow); o.start(t); o.stop(stopAt); srcs.push(o); } }
  const add = (z, v, cents, pan, late) => {
    if (v <= 0.01) return; const s = ctx.createBufferSource(), sg = ctx.createGain(); s.buffer = z.buf; s.playbackRate.value = 2 ** ((key - z.k) / 12 + (z.c + cents) / 1200);
    if (z.le) { s.loop = true; s.loopStart = z.ls; s.loopEnd = z.le; } if (wow) wow.connect(s.detune);
    sg.gain.value = v; s.connect(sg); if (pan) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; sg.connect(pn); pn.connect(lp); } else sg.connect(lp);
    s.start(t + late, z.off); s.stop(stopAt); srcs.push(s);
  };
  const w = p.wide / 100, done = new Set();
  for (const z of zones) {
    if (Math.abs(z.k - key) !== near || done.has(z.l)) continue; done.add(z.l);
    const v = two ? Math.sqrt(z.l ? hot : 1 - hot) : 1;
    if (w > 0) { add(z, v * 0.8, -9 * w, -w, 0); add(z, v * 0.8, 9 * w, w, 0.004 + 0.012 * w); } else add(z, v, 0, 0, 0);
  }
  trackVoice(ctx, voiceRec(vg, srcs, t, stopAt, 2));
}
/* A plugin that plays recordings. srcs: [[label, pack, gain]]; synth: labels after them played by code: [label, voice, params]. */
function recorded(id, o) {
  const old = PLUGINS[id], names = o.srcs.map((s) => s[0]);
  PLUGINS[id] = {
    name: o.name || old.name, desc: o.desc, letter: o.letter || old.letter, classic: old,
    params: [SW('src', 'Sound', names, 0), ...SAMP], ui: [
      { title: 'Tone', span: 7, keys: ['src', 'tone', 'low', 'dyn', 'wide', 'lofi', 'oct'] }, { title: 'Env', span: 5, keys: ['attack', 'decay', 'release', 'vol'] }, XUI,
    ],
    pack: (p) => o.srcs[p.src][1],
    voice(ctx, out, key, t, dur, amp, p) {
      const [, pack, gain] = o.srcs[p.src], s = INST.packs.get(pack);
      if (s && s.zones) return sampVoice(s.zones, ctx, out, key, t, dur, amp, p, gain);
      if (ctx === AU.ctx && !INST.failed.has(pack)) instLoad(pack);
      const f = old || PLUGINS.epiano.classic; f.voice(ctx, out, key + p.oct * 12, t, dur, amp, Object.fromEntries(f.params.map((x) => [x.key, x.def])));
    },
  };
}
recorded('piano', { desc: 'Grand and upright, recorded', srcs: [['Grand', 'grand', 1], ['Upright', 'upright', 0.9]] });
recorded('strings', { desc: 'Orchestra strings, recorded', srcs: [['Section', 'strings', 0.8], ['Short', 'spiccato', 1], ['Pizzicato', 'pizz', 1], ['Tremolo', 'tremolo', 0.8], ['Solo violin', 'violin', 0.7]] });
recorded('brass', { desc: 'Brass section, trumpet and horn, recorded', srcs: [['Section', 'brass', 0.8], ['Stabs', 'stabs', 1], ['Trumpet', 'trumpet', 0.7], ['Horn', 'horn', 0.8]] });
recorded('guitar', { desc: 'Acoustic and electric guitar, recorded', srcs: [['Acoustic', 'acoustic', 1], ['Electric', 'electric', 0.9]] });
recorded('bass', { desc: 'Electric and upright bass, recorded', srcs: [['Finger', 'finger', 1], ['Upright', 'double', 1]] });
recorded('orch', { name: 'Flute & Mallets', letter: 'Fl', desc: 'Flute, harp, marimba, glockenspiel', srcs: [['Flute', 'flute', 0.7], ['Harp', 'harp', 1], ['Marimba', 'marimba', 1], ['Glockenspiel', 'glock', 0.8]] });

/* ---------- electric piano ----------
   Tine: a soft sine tone whose pickup curve adds the bark when it is hit hard, plus the ring of the tine. Reed: hollower and dirtier. Digital: 80s FM. */
const EPC = new Map();
function pickup(bark, reed) {
  const id = `${bark}|${reed}`; let c = EPC.get(id); if (c) return c;
  c = new Float32Array(1025); const b = bark / 100, off = reed ? 0.22 : 0.32; let m = 0;
  const f = (x) => (reed ? Math.tanh((1 + 4 * b) * (x + off * b)) : (x + off * b * 1.4) / Math.sqrt(1 + ((x + off * b * 1.4) * (1 + 3.4 * b)) ** 2));
  const z = f(0); for (let i = 0; i <= 1024; i++) { c[i] = f(i / 512 - 1) - z; m = Math.max(m, Math.abs(c[i])); } for (let i = 0; i <= 1024; i++) c[i] /= m;
  EPC.set(id, c); return c;
}
const epOld = PLUGINS.epiano;
PLUGINS.epiano = {
  name: 'E. Piano', desc: 'Tine, reed and digital keys', letter: 'EP', classic: epOld,
  params: [
    SW('model', 'Model', ['Tine', 'Reed', 'Digital'], 0), K('tone', 'Tone', 0, 100, 1, 55), K('bark', 'Bark', 0, 100, 1, 40), K('bell', 'Bell', 0, 100, 1, 35), K('hit', 'Hammer', 0, 100, 1, 25), K('dyn', 'Dynamics', 0, 100, 1, 60),
    K('attack', 'Attack', 0, 1, 0.005, 0, sec), K('decay', 'Decay', 0.3, 8, 0.05, 3.2, sec), K('release', 'Release', 0.02, 3, 0.01, 0.25, sec),
    K('tremHz', 'Rate', 0.5, 9, 0.1, 5, (v) => `${v.toFixed(1)} Hz`), K('trem', 'Depth', 0, 100, 1, 0), K('lofi', 'Lo-fi', 0, 100, 1, 0), ...XFX, VOLK,
  ],
  ui: [{ title: 'Keys', span: 7, keys: ['model', 'tone', 'bark', 'bell', 'hit', 'dyn', 'lofi'] }, { title: 'Env', span: 5, keys: ['attack', 'decay', 'release', 'vol'] }, { title: 'Stereo tremolo', span: 3, keys: ['tremHz', 'trem'] }, { ...XUI, span: 9 }],
  voice(ctx, out, key, t, dur, amp, p) {
    const f = hz(key), end = t + Math.max(dur, 0.02), a = 1 - p.dyn / 100 + (p.dyn / 100) * amp, ring = p.decay * clamp(2 ** (-(key - 60) / 26), 0.35, 1.7), stopAt = end + p.release * 2.4 + 0.05, srcs = [];
    const run = (s) => { s.start(t); s.stop(stopAt); srcs.push(s); return s; };
    const vg = ctx.createGain(), eg = ctx.createGain(), pk = 0.42 * (0.35 + 0.65 * a), A = Math.max(0.002, p.attack); let tail = vg;
    if (p.trem > 0) { const pn = ctx.createStereoPanner(), l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = p.tremHz; lg.gain.value = (p.trem / 100) * 0.9; l.connect(lg); lg.connect(pn.pan); run(l); pn.connect(vg); tail = pn; }
    vg.connect(out); eg.connect(tail);
    eg.gain.setValueAtTime(0, t); eg.gain.linearRampToValueAtTime(pk, t + A); eg.gain.setTargetAtTime(0, t + A, ring / 3); eg.gain.setTargetAtTime(0, Math.max(end, t + A), p.release / 3);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.value = clamp(cut2(50 + p.tone * 0.42) * (0.5 + 0.6 * a) * (p.lofi ? 2 ** (-p.lofi / 45) : 1), 200, 19000); lp.connect(eg);
    let wow = null; if (p.lofi > 0) { wow = ctx.createGain(); const o = ctx.createOscillator(); o.frequency.value = 0.8; wow.gain.value = p.lofi * 0.16; o.connect(wow); run(o); }
    const sine = (fr, g, dec, to, det = 0) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = fr; o.detune.value = det; kr(o.detune); if (wow) wow.connect(o.detune); og.gain.setValueAtTime(g, t); if (dec) og.gain.setTargetAtTime(0, t, dec / 3); o.connect(og); og.connect(to); run(o); return o; };
    if (p.model === 2) { // two FM pairs: a warm body and a glassy bell on top
      const b1 = sine(f, 0.62, 0, lp, -3), b2 = sine(f, 0.5, 0, lp, 4), m = ctx.createOscillator(), mg = ctx.createGain(), n = ctx.createOscillator(), ng = ctx.createGain();
      m.frequency.value = f; mg.gain.setValueAtTime(f * (0.3 + p.tone / 45) * a, t); mg.gain.setTargetAtTime(f * 0.12, t, ring / 5); m.connect(mg); mg.connect(b1.frequency);
      n.frequency.value = f * 14; ng.gain.setValueAtTime(f * (p.bell / 100) * 3.4 * a, t); ng.gain.setTargetAtTime(0, t, 0.13); n.connect(ng); ng.connect(b2.frequency); run(m); run(n);
    } else {
      const reed = p.model === 1, ws = ctx.createWaveShaper(), inn = ctx.createGain(), dc = ctx.createBiquadFilter(); ws.curve = pickup(Math.round(p.bark), reed); ws.oversample = '2x'; dc.type = 'highpass'; dc.frequency.value = 45;
      inn.gain.setValueAtTime(0.25 + 0.75 * a, t); inn.gain.setTargetAtTime(0.3 + 0.2 * a, t, ring / 5); // the bark fades before the note does
      inn.connect(ws); ws.connect(dc); dc.connect(lp); sine(f, 0.85, 0, inn); sine(f * 2, reed ? 0.12 : 0.06, ring * 0.6, inn, 2); if (reed) sine(f * 3, 0.13, ring * 0.5, inn, -2);
      const bl = p.bell / 100; if (bl) { const fr = Math.min(f * (reed ? 5.1 : 6.27), 9000); sine(fr, 0.2 * bl * a, reed ? 0.12 : 0.5, lp); if (!reed) sine(Math.min(f * 17.5, 14000), 0.06 * bl * a, 0.12, lp); }
    }
    if (p.hit > 0) { const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = noiseBuf(ctx); bp.type = 'bandpass'; bp.frequency.value = clamp(f * 3, 300, 2600); bp.Q.value = 0.8; ng.gain.setValueAtTime((p.hit / 100) * 0.5 * a, t); ng.gain.setTargetAtTime(0, t, 0.012); n.connect(bp); bp.connect(ng); ng.connect(eg); n.start(t); n.stop(t + 0.15); }
    trackVoice(ctx, voiceRec(vg, srcs, t, stopAt, 4));
  },
};

/* ---------- organ ---------- */
const BARS = [['b16', "16'", 0.5, 8], ['b513', "5 1/3'", 1.5, 0], ['b8', "8'", 1, 8], ['b4', "4'", 2, 6], ['b223', "2 2/3'", 3, 0], ['b2', "2'", 4, 0], ['b1', "1'", 8, 0]];
const orOld = PLUGINS.organ;
PLUGINS.organ = {
  name: 'Organ', desc: 'Drawbars with a rotary speaker, church pipes', letter: 'Or', classic: orOld,
  params: [SW('src', 'Sound', ['Drawbar', 'Pipes'], 0), ...BARS.map(([k, l, , d]) => K(k, l, 0, 8, 1, d)), K('perc', 'Percussion', 0, 100, 1, 0), K('click', 'Click', 0, 100, 1, 25), K('spin', 'Rotary', 0, 100, 1, 35), SW('fast', 'Speed', ['Slow', 'Fast'], 0),
    ...SAMP.filter((x) => ['tone', 'attack', 'release', 'oct', 'dyn', 'low', 'wide', 'lofi', 'decay'].includes(x.key)).map((x) => (x.key === 'dyn' ? { ...x, def: 20 } : x.key === 'release' ? { ...x, def: 0.08 } : x)), ...XFX, VOLK],
  ui: [{ title: 'Drawbars', span: 8, keys: ['src', ...BARS.map((b) => b[0])] }, { title: 'Rotary', span: 4, keys: ['spin', 'fast', 'perc', 'click'] }, { title: 'Tone', span: 12, keys: ['tone', 'low', 'attack', 'release', 'oct', 'wide', 'vol'] }, XUI],
  pack: (p) => (p.src ? 'pipes' : null),
  voice(ctx, out, key, t, dur, amp, p) {
    if (p.src) { const s = INST.packs.get('pipes'); if (s && s.zones) return sampVoice(s.zones, ctx, out, key, t, dur, amp, p, 0.7); if (ctx === AU.ctx && !INST.failed.has('pipes')) instLoad('pipes'); }
    const f = hz(key + p.oct * 12), end = t + Math.max(dur, 0.02), srcs = [], vg = ctx.createGain(), eg = ctx.createGain(); vg.connect(out);
    const sum = BARS.reduce((s, [k]) => s + p[k], 0) || 1, stopAt = adsr(eg.gain, t, end, (0.8 + 0.2 * amp) * 0.34 * Math.min(1, 12 / sum), Math.max(0.004, p.attack), 0, 0.1, 1, p.release);
    const run = (s) => { s.start(t); s.stop(stopAt); srcs.push(s); return s; }, lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.value = cut2(55 + p.tone * 0.45); lp.connect(eg);
    const bend = ctx.createGain(); let tail = vg; // rotary: pitch, level and side turn together
    if (p.spin > 0) {
      const l = ctx.createOscillator(), w = p.spin / 100, pn = ctx.createStereoPanner(), pg = ctx.createGain(), tr = ctx.createGain(), tg = ctx.createGain();
      l.frequency.value = p.fast ? 6.6 : 0.9; bend.gain.value = w * (p.fast ? 14 : 5); pg.gain.value = w * 0.7; tg.gain.value = w * 0.18; tr.gain.value = 1 - w * 0.18;
      l.connect(bend); l.connect(pg); pg.connect(pn.pan); l.connect(tg); tg.connect(tr.gain); run(l); eg.connect(tr); tr.connect(pn); pn.connect(vg); tail = null;
    }
    if (tail) eg.connect(tail);
    const tone = (r, g, dec) => { if (f * r > 14000) return; const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = f * r; kr(o.detune); if (p.spin > 0) bend.connect(o.detune); og.gain.setValueAtTime(g, t); if (dec) og.gain.setTargetAtTime(0, t, dec / 3); o.connect(og); og.connect(lp); run(o); };
    for (const [k, , r] of BARS) if (p[k]) tone(r, (p[k] / 8) ** 1.4);
    if (p.perc) tone(3, p.perc / 90, 0.28);
    if (p.click > 0) { const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = noiseBuf(ctx); bp.type = 'bandpass'; bp.frequency.value = 2600; ng.gain.setValueAtTime(p.click / 260, t); ng.gain.setTargetAtTime(0, t, 0.006); n.connect(bp); bp.connect(ng); ng.connect(eg); n.start(t, Math.random() * 0.9); n.stop(t + 0.05); }
    trackVoice(ctx, voiceRec(vg, srcs, t, stopAt, 5));
  },
};

/* ---------- choir ----------
   Eight singers, each with their own pitch drift and vibrato, through the resonances of a vowel. */
const VOW = [ // [frequency, width, gain] for a mixed choir
  [[730, 90, 1], [1090, 100, 0.55], [2600, 140, 0.22], [3300, 160, 0.14], [4400, 260, 0.05]], [[480, 70, 1], [820, 80, 0.45], [2600, 140, 0.1], [3300, 160, 0.07], [4300, 260, 0.03]],
  [[330, 60, 1], [700, 80, 0.22], [2400, 140, 0.05], [3300, 160, 0.03], [4200, 260, 0.01]], [[300, 60, 1], [2150, 120, 0.3], [2900, 140, 0.22], [3500, 180, 0.12], [4600, 260, 0.04]], [[530, 70, 1], [1800, 110, 0.38], [2550, 140, 0.24], [3450, 170, 0.12], [4500, 260, 0.04]],
];
const chOld = PLUGINS.choir;
PLUGINS.choir = {
  name: 'Choir', desc: 'Voices singing a vowel', letter: 'Ch', classic: chOld,
  params: [SW('vowel', 'Vowel', ['Ah', 'Oh', 'Oo', 'Ee', 'Eh'], 0), SW('to', 'Moves to', ['Stay', 'Ah', 'Oh', 'Oo', 'Ee', 'Eh'], 0), K('move', 'Move time', 0.05, 3, 0.05, 0.6, sec), K('size', 'Throat', -50, 50, 1, 0, sgn('')), K('breath', 'Breath', 0, 100, 1, 20), K('ens', 'Ensemble', 0, 100, 1, 55), K('vib', 'Vibrato', 0, 100, 1, 35), K('oct', 'Octave', -2, 2, 1, 0, sgn('')),
    K('attack', 'Attack', 0.005, 3, 0.005, 0.25, sec), K('decay', 'Decay', 0.05, 10, 0.05, 10, (v) => (v >= 10 ? 'Hold' : sec(v))), K('release', 'Release', 0.03, 5, 0.01, 0.6, sec), ...XFX, VOLK],
  ui: [{ title: 'Voices', span: 8, keys: ['vowel', 'to', 'move', 'size', 'breath', 'ens', 'vib', 'oct'] }, { title: 'Env', span: 4, keys: ['attack', 'decay', 'release', 'vol'] }, XUI],
  voice(ctx, out, key, t, dur, amp, p) {
    const f = hz(key + p.oct * 12), end = t + Math.max(dur, 0.02), srcs = [], vg = ctx.createGain(), eg = ctx.createGain(); vg.connect(out); eg.connect(vg);
    const stopAt = adsr(eg.gain, t, end, (0.35 + 0.65 * amp) * 1.25, p.attack, 0, p.decay >= 10 ? 1 : p.decay, p.decay >= 10 ? 1 : 0, p.release);
    const run = (s, at) => { s.start(t, ...(at ? [at] : [])); s.stop(stopAt); srcs.push(s); return s; }, src = ctx.createGain(), sc = 2 ** (p.size / 120), a = VOW[p.vowel], b = p.to ? VOW[p.to - 1] : a;
    a.forEach(([fr, w, g], i) => {
      const bq = ctx.createBiquadFilter(), bg = ctx.createGain(), F = Math.max(fr * sc, i ? 0 : f * 1.02); bq.type = 'bandpass'; kr(bq.frequency, bq.detune, bq.Q, bq.gain); bq.Q.value = Math.min(F / w, 14) * 0.8; bq.frequency.setValueAtTime(F, t); bg.gain.setValueAtTime(g, t);
      if (b !== a) { bq.frequency.linearRampToValueAtTime(Math.max(b[i][0] * sc, i ? 0 : f * 1.02), t + p.move); bg.gain.linearRampToValueAtTime(b[i][2], t + p.move); }
      src.connect(bq); bq.connect(bg); bg.connect(eg);
    });
    const N = 8, lfos = [0, 1, 2].map((i) => { const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = 4.7 + i * 0.45; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(p.vib * 0.38, t + 0.5 + i * 0.15); l.connect(g); run(l); return g; });
    const sides = [-0.8, 0, 0.8].map((v) => { const pn = ctx.createStereoPanner(), g = ctx.createGain(); pn.pan.value = v * (p.ens / 100); g.gain.value = 0.26; g.connect(pn); pn.connect(src); return g; });
    for (let i = 0; i < N; i++) {
      const o = ctx.createOscillator(); o.setPeriodicWave(waveOf(ctx, 6, (i * 3 + key) % PH)); o.frequency.value = f; const d = (((i * 5) % N) / (N - 1) - 0.5) * p.ens * 0.36, sc0 = (((i * 37 + key * 13) % 17) / 17) * 60 - 40;
      kr(o.detune); o.detune.setValueAtTime(d + (p.ens / 100) * sc0, t); o.detune.setTargetAtTime(d, t, 0.06 + (i % 3) * 0.03); lfos[i % 3].connect(o.detune); o.connect(sides[i % 3]); run(o); // every singer finds the note on their own
    }
    if (p.breath > 0) { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = noiseOf(ctx, 1); n.loop = true; g.gain.value = (p.breath / 100) * 0.35; n.connect(g); g.connect(src); run(n, Math.random() + 0.001); }
    trackVoice(ctx, voiceRec(vg, srcs, t, stopAt, 12));
  },
};
PLUGIN_ORDER.splice(0, PLUGIN_ORDER.length, 'synth', 'piano', 'epiano', 'organ', 'strings', 'orch', 'choir', 'guitar', 'bass', 'brass');
