'use strict';
/* Mixer effects. Every mixer strip (and Master) has up to FX_MAX slots: [{ type, on, p }].
   FX[type].build(ctx) returns { in, out, set(p, now), kill?() }; mixer.js chains the slots that are on.
   Params use the same K()/SW() shapes as the instruments (plugins.js), so the plugin window edits both. */

const FX_MAX = 10;
const LF = (x) => 20 * 1000 ** (x / 100); // 0..100 -> 20 Hz .. 20 kHz
const fmtHz = (x) => { const f = LF(x); return f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 1 : 2)} kHz` : `${Math.round(f)} Hz`; };
const fmtDb = (v) => `${v > 0 ? '+' : ''}${(+v).toFixed(1)} dB`;
const fmtMs = (v) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`);
const hzX = (f) => (100 * Math.log(f / 20)) / Math.log(1000);

/* Param setter: straight away while building, smoothly while playing. */
function fxSet(ctx, now) { return (param, v) => { if (FX_AT) param.setTargetAtTime(v, FX_AT.t, FX_AT.tau); else if (now) param.value = v; else param.setTargetAtTime(v, ctx.currentTime, 0.015); }; }
/* Dry/wet mixer: in -> dry -> out, and whatever is connected to .wet -> out. */
function wetDry(ctx) {
  const i = ctx.createGain(), o = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain();
  i.connect(dry); dry.connect(o); wet.connect(o);
  return { i, o, dry, wet, mix(m, sv) { sv(dry.gain, Math.cos((m / 100) * Math.PI / 2)); sv(wet.gain, Math.sin((m / 100) * Math.PI / 2)); } };
}
const EQ_MAX = 24;
const EQ_TYPES = ['Bell', 'Low shelf', 'High shelf', 'Low cut', 'High cut'];
const EQ_BIQ = ['peaking', 'lowshelf', 'highshelf', 'highpass', 'lowpass'];
/* Bell: Q as is. Cuts: Q is resonance in dB, 0.707 = flat (Butterworth). Shelves ignore it. */
const eqQ = (x) => (x.t >= 3 ? 20 * Math.log10(x.q / 0.7071) : x.q);
const DELAY_NOTES = ['1/2', '1/4 dotted', '1/4', '1/8 dotted', '1/8', '1/16'];
const DELAY_BEATS = [2, 1.5, 1, 0.75, 0.5, 0.25];
function distCurve(drive) {
  const n = 1024, c = new Float32Array(n), k = 1 + drive * 0.6, m = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / m; }
  return c;
}

const FX = {
  eq: {
    name: 'EQ', letter: 'EQ', desc: 'Parametric EQ, click to add points',
    // stored: { pts: [{ t, f, g, q }], out }. t indexes EQ_TYPES; the window edits the selected point
    // through the virtual knobs pt/pf/pg/pq (plugwin.js eqParams).
    params: [K('out', 'Output', -18, 18, 0.1, 0, fmtDb)],
    vparams: [
      SW('pt', 'Type', EQ_TYPES, 0), K('pf', 'Freq', 0, 100, 0.25, hzX(1000), fmtHz),
      K('pg', 'Gain', -18, 18, 0.1, 0, fmtDb), K('pq', 'Q', 0.2, 12, 0.05, 1, (v) => v.toFixed(2)),
    ],
    ui: [
      { title: 'Curve', span: 12, display: 'fxeq', keys: [] },
      { title: 'Point', span: 9, keys: ['pt', 'pf', 'pg', 'pq'], when: (t) => t.sel >= 0 },
      { title: 'Out', span: 3, keys: ['out'] },
    ],
    extra: () => ({ pts: [] }),
    norm(p) {
      if (!Array.isArray(p.pts)) { // old 4-band saves: keep the bands that did something
        const old = [[1, 'f1', 'g1', null], [0, 'f2', 'g2', 'q2'], [0, 'f3', 'g3', 'q3'], [2, 'f4', 'g4', null]];
        p.pts = old.filter(([, f, g]) => typeof p[f] === 'number' && Math.abs(p[g] || 0) > 0.05)
          .map(([t, f, g, q]) => ({ t, f: LF(p[f]), g: p[g], q: q ? p[q] : 0.7 }));
      }
      for (const k of ['f1', 'g1', 'f2', 'g2', 'q2', 'f3', 'g3', 'q3', 'f4', 'g4']) delete p[k];
      p.pts = p.pts.filter((x) => x && typeof x === 'object').slice(0, EQ_MAX).map((x) => ({
        t: clamp(Math.round(+x.t || 0), 0, EQ_TYPES.length - 1), f: clamp(+x.f || 1000, 20, 20000),
        g: clamp(+x.g || 0, -18, 18), q: clamp(+x.q || 1, 0.2, 12),
      }));
      return p;
    },
    bands: (p) => p.pts.map((x) => [EQ_BIQ[x.t], x.f, x.t >= 3 ? 0 : x.g, eqQ(x)]),
    build(ctx) {
      const i = ctx.createGain(), o = ctx.createGain(); let bs = [], sig = null;
      return {
        in: i, out: o,
        set(p, now) {
          const s = p.pts.map((x) => x.t).join(',');
          if (s !== sig) { // number or kind of points changed: rebuild the chain
            i.disconnect(); for (const b of bs) b.disconnect();
            bs = p.pts.map(() => ctx.createBiquadFilter()); let cur = i;
            for (const b of bs) { cur.connect(b); cur = b; }
            cur.connect(o); sig = s; now = true;
          }
          const sv = fxSet(ctx, now);
          FX.eq.bands(p).forEach(([type, f, g, q], k) => { const b = bs[k]; b.type = type; sv(b.frequency, f); sv(b.gain, g); sv(b.Q, q); });
          sv(o.gain, 10 ** (p.out / 20));
        },
      };
    },
  },
  comp: {
    name: 'Compressor', letter: 'Co', desc: 'Evens out loud and quiet parts',
    params: [
      K('thr', 'Threshold', -60, 0, 0.5, -18, fmtDb), K('ratio', 'Ratio', 1, 20, 0.1, 4, (v) => `${v.toFixed(1)}:1`),
      K('knee', 'Knee', 0, 30, 0.5, 6, fmtDb), K('att', 'Attack', 0.001, 0.3, 0.001, 0.01, fmtMs),
      K('rel', 'Release', 0.02, 1, 0.01, 0.2, fmtMs), K('gain', 'Makeup', 0, 24, 0.1, 3, fmtDb),
    ],
    ui: [{ title: 'Transfer', span: 4, display: 'fxcomp', keys: [] }, { title: 'Compressor', span: 8, keys: ['thr', 'ratio', 'knee', 'att', 'rel', 'gain'] }],
    build(ctx) {
      const c = ctx.createDynamicsCompressor(), o = ctx.createGain(); c.connect(o);
      return {
        in: c, out: o,
        set(p, now) {
          const sv = fxSet(ctx, now);
          sv(c.threshold, p.thr); sv(c.ratio, p.ratio); sv(c.knee, p.knee); sv(c.attack, p.att); sv(c.release, p.rel); sv(o.gain, 10 ** (p.gain / 20));
        },
      };
    },
  },
  reverb: {
    name: 'Reverb', letter: 'Rv', desc: 'Room and hall space',
    params: [K('size', 'Size', 0, 100, 1, 40, (v) => `${revSec(v).toFixed(1)} s`), K('pre', 'Pre-delay', 0, 0.2, 0.001, 0.01, fmtMs), K('tone', 'Tone', 0, 100, 0.5, 70, fmtHz), K('mix', 'Mix', 0, 100, 1, 30)],
    ui: [{ title: 'Reverb', span: 12, keys: ['size', 'pre', 'tone', 'mix'] }],
    build(ctx) {
      const w = wetDry(ctx), pre = ctx.createDelay(1), cv = ctx.createConvolver(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; w.i.connect(pre); pre.connect(cv); cv.connect(lp); lp.connect(w.wet);
      let size = -1;
      return {
        in: w.i, out: w.o,
        set(p, now) {
          const sv = fxSet(ctx, now);
          if (Math.round(p.size) !== size) { size = Math.round(p.size); cv.buffer = impulse(ctx.sampleRate, size); }
          sv(pre.delayTime, p.pre); sv(lp.frequency, LF(p.tone)); w.mix(p.mix, sv);
        },
      };
    },
  },
  delay: {
    name: 'Delay', letter: 'De', desc: 'Tempo-synced echo',
    params: [SW('time', 'Time', DELAY_NOTES, 3), K('fb', 'Feedback', 0, 90, 1, 35), K('tone', 'Tone', 0, 100, 0.5, 75, fmtHz), SW('ping', 'Ping-pong', ['Off', 'On'], 1), K('mix', 'Mix', 0, 100, 1, 30)],
    ui: [{ title: 'Delay', span: 12, keys: ['time', 'ping', 'fb', 'tone', 'mix'] }],
    build(ctx) {
      const w = wetDry(ctx), lp = ctx.createBiquadFilter(), dL = ctx.createDelay(4), dR = ctx.createDelay(4);
      const self = ctx.createGain(), lr = ctx.createGain(), rl = ctx.createGain(), pL = ctx.createStereoPanner(), pR = ctx.createStereoPanner(), rOn = ctx.createGain();
      lp.type = 'lowpass';
      w.i.connect(lp); lp.connect(dL);
      dL.connect(self); self.connect(dL);
      dL.connect(lr); lr.connect(dR); dR.connect(rl); rl.connect(dL);
      dL.connect(pL); pL.connect(w.wet); dR.connect(rOn); rOn.connect(pR); pR.connect(w.wet);
      return {
        in: w.i, out: w.o,
        set(p, now) {
          const sv = fxSet(ctx, now), t = (60 / curBpm()) * DELAY_BEATS[p.time], fb = p.fb / 100, ping = !!p.ping;
          sv(dL.delayTime, t); sv(dR.delayTime, t); sv(lp.frequency, LF(p.tone));
          sv(self.gain, ping ? 0 : fb); sv(lr.gain, ping ? Math.sqrt(fb) : 0); sv(rl.gain, ping ? Math.sqrt(fb) : 0);
          sv(pL.pan, ping ? -0.8 : 0); sv(pR.pan, 0.8); sv(rOn.gain, ping ? 1 : 0); w.mix(p.mix, sv);
        },
      };
    },
  },
  dist: {
    name: 'Distortion', letter: 'Di', desc: 'Warm drive to heavy fuzz',
    params: [K('drive', 'Drive', 0, 100, 1, 30), K('tone', 'Tone', 0, 100, 0.5, 75, fmtHz), K('out', 'Output', -24, 6, 0.1, -3, fmtDb), K('mix', 'Mix', 0, 100, 1, 100)],
    ui: [{ title: 'Distortion', span: 12, keys: ['drive', 'tone', 'out', 'mix'] }],
    build(ctx) {
      const w = wetDry(ctx), ws = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), o = ctx.createGain();
      ws.oversample = '4x'; lp.type = 'lowpass';
      w.i.connect(ws); ws.connect(lp); lp.connect(o); o.connect(w.wet);
      let drive = -1;
      return {
        in: w.i, out: w.o,
        set(p, now) {
          const sv = fxSet(ctx, now);
          if (p.drive !== drive) { drive = p.drive; ws.curve = distCurve(drive); }
          sv(lp.frequency, LF(p.tone)); sv(o.gain, 10 ** (p.out / 20) / (1 + p.drive / 60)); w.mix(p.mix, sv);
        },
      };
    },
  },
  chorus: {
    name: 'Chorus', letter: 'Ch', desc: 'Wide, shimmering doubling',
    params: [K('rate', 'Rate', 0.05, 5, 0.01, 0.8, (v) => `${v.toFixed(2)} Hz`), K('depth', 'Depth', 0, 100, 1, 40), K('width', 'Width', 0, 100, 1, 80), K('mix', 'Mix', 0, 100, 1, 50)],
    ui: [{ title: 'Chorus', span: 12, keys: ['rate', 'depth', 'width', 'mix'] }],
    build(ctx) {
      const w = wetDry(ctx), oscs = [], parts = [];
      for (const [base, ph, side] of [[0.014, 0, -1], [0.021, 0.5, 1]]) {
        const d = ctx.createDelay(0.1), l = ctx.createOscillator(), g = ctx.createGain(), pn = ctx.createStereoPanner();
        d.delayTime.value = base; l.frequency.value = 0.8; l.connect(g); g.connect(d.delayTime); l.start(ctx.currentTime + ph * 0.1);
        w.i.connect(d); d.connect(pn); pn.connect(w.wet); oscs.push(l); parts.push({ l, g, pn, side });
      }
      return {
        in: w.i, out: w.o,
        set(p, now) {
          const sv = fxSet(ctx, now);
          for (const x of parts) { sv(x.l.frequency, p.rate * (x.side < 0 ? 1 : 1.13)); sv(x.g.gain, (p.depth / 100) * 0.006); sv(x.pn.pan, x.side * p.width / 100); }
          w.mix(p.mix, sv);
        },
        kill() { for (const o of oscs) { try { o.stop(); } catch (e) { /* already stopped */ } } },
      };
    },
  },
  filter: {
    name: 'Filter', letter: 'Fi', desc: 'Low-pass, high-pass, band-pass',
    params: [SW('type', 'Type', ['Low-pass', 'High-pass', 'Band-pass'], 0), K('cut', 'Cutoff', 0, 100, 0.5, 80, fmtHz), K('reso', 'Reso', 0, 20, 0.1, 1, (v) => v.toFixed(1)), K('mix', 'Mix', 0, 100, 1, 100)],
    ui: [{ title: 'Response', span: 12, display: 'fxfilter', keys: [] }, { title: 'Filter', span: 12, keys: ['type', 'cut', 'reso', 'mix'] }],
    btype: (i) => ['lowpass', 'highpass', 'bandpass'][i] || 'lowpass',
    build(ctx) {
      const w = wetDry(ctx), f = ctx.createBiquadFilter(); w.i.connect(f); f.connect(w.wet);
      return {
        in: w.i, out: w.o,
        set(p, now) { const sv = fxSet(ctx, now); f.type = FX.filter.btype(p.type); sv(f.frequency, LF(p.cut)); sv(f.Q, p.reso); w.mix(p.mix, sv); },
      };
    },
  },
  limit: {
    name: 'Limiter', letter: 'Li', desc: 'Keeps peaks under a ceiling',
    params: [K('gain', 'Gain', 0, 24, 0.1, 0, fmtDb), K('ceil', 'Ceiling', -24, 0, 0.1, -1, fmtDb), K('rel', 'Release', 0.01, 1, 0.01, 0.1, fmtMs)],
    ui: [{ title: 'Limiter', span: 12, keys: ['gain', 'ceil', 'rel'] }],
    build(ctx) {
      const g = ctx.createGain(), c = ctx.createDynamicsCompressor(), o = ctx.createGain();
      c.knee.value = 0; c.ratio.value = 20; c.attack.value = 0.001; g.connect(c); c.connect(o);
      return {
        in: g, out: o,
        set(p, now) { const sv = fxSet(ctx, now); sv(g.gain, 10 ** (p.gain / 20)); sv(c.threshold, p.ceil - 2); sv(c.release, p.rel); sv(o.gain, 10 ** (1.5 / 20)); },
      };
    },
  },
};
const FX_ORDER = ['eq', 'comp', 'reverb', 'delay', 'dist', 'chorus', 'filter', 'limit'];
function fxDefaults(type) { const d = FX[type], o = {}; for (const x of d.params) o[x.key] = x.def; return d.extra ? Object.assign(o, d.extra()) : o; }
function fxParams(slot) {
  const d = FX[slot.type], p = { ...fxDefaults(slot.type), ...JSON.parse(JSON.stringify(slot.p || {})) };
  for (const x of d.params) if (typeof p[x.key] !== 'number' || Number.isNaN(p[x.key])) p[x.key] = x.def;
  if (slot.p && !Array.isArray(slot.p.pts) && d.norm) delete p.pts; // let norm() migrate old saves
  return d.norm ? d.norm(p) : p;
}
/* Fill defaults, drop unknown effects, keep at most FX_MAX. */
function normFx(list) {
  return (Array.isArray(list) ? list : []).filter((s) => s && FX_ORDER.includes(s.type)).slice(0, FX_MAX)
    .map((s) => ({ type: s.type, on: s.on !== false, p: fxParams(s), ...(typeof s.id === 'string' && s.id && { id: s.id.slice(0, 80) }) })); // id: an automation line points at it
}
const newFx = (type) => ({ type, on: true, p: fxDefaults(type) });
