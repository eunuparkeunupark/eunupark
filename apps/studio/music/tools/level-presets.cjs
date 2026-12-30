#!/usr/bin/env node
/* Renders every factory preset in Chromium, checks it (sound, clipping, pitch, too alike) and makes them equally loud.
     node tools/level-presets.cjs           check only
     node tools/level-presets.cjs --write   also rewrite LEVELS in js/presets.js
   Needs Playwright. The numbers say nothing about taste: listen too. */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../..'), FILE = path.join(__dirname, '../js/presets.js'), WRITE = process.argv.includes('--write');
const TARGET = -19, LOW = 3; // LUFS of one note at velocity 100; basses a little more
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); }); });

async function lib() {
  window.LP = {
    async render(ch, notes, sec) {
      const sr = 44100, off = new OfflineAudioContext(2, sr * sec, sr), m = off.createGain(); m.connect(off.destination);
      for (const [k, at, d] of notes) voice(off, chanIn(off, m, ch), ch, { key: k, vel: 100 }, 0.02 + at, d);
      return off.startRendering();
    },
    async loud(buf) { // the loudest 200 ms, K-weighted
      const off = new OfflineAudioContext(2, buf.length, buf.sampleRate), s = off.createBufferSource(), a = off.createBiquadFilter(), b = off.createBiquadFilter();
      s.buffer = buf; a.type = 'highshelf'; a.frequency.value = 1500; a.gain.value = 4; b.type = 'highpass'; b.frequency.value = 38; b.Q.value = -6; s.connect(a); a.connect(b); b.connect(off.destination); s.start();
      const w = await off.startRendering(), L = w.getChannelData(0), R = w.getChannelData(1), n = Math.round(w.sampleRate * 0.2), h = n >> 2; let best = 0;
      for (let i = 0; i + n <= w.length; i += h) { let e = 0; for (let j = i; j < i + n; j++) e += L[j] * L[j] + R[j] * R[j]; best = Math.max(best, e / n); }
      return -0.691 + 10 * Math.log10(best + 1e-12);
    },
    peak(buf) { let m = 0, bad = 0; for (let c = 0; c < 2; c++) for (const v of buf.getChannelData(c)) { if (!Number.isFinite(v)) bad++; else m = Math.max(m, Math.abs(v)); } return bad ? NaN : m; },
    pitch(buf, key) { // autocorrelation near the expected period
      const d = buf.getChannelData(0), sr = buf.sampleRate, T = sr / (440 * 2 ** ((key - 69) / 12)), a = Math.round(sr * 0.12), n = Math.min(Math.round(sr * 0.25), d.length - a - Math.ceil(T * 2)); let e0 = 0, best = -1, at = 0;
      const r = (l) => { let s = 0, e = 0; for (let i = a; i < a + n; i++) { s += d[i] * d[i + l]; e += d[i + l] ** 2; } return s / Math.sqrt(e * e0 + 1e-20); };
      for (let i = a; i < a + n; i++) e0 += d[i] ** 2;
      const lo = Math.floor(T * 0.945), hi = Math.ceil(T * 1.06), v = []; for (let l = lo; l <= hi; l++) { v.push(r(l)); if (v[l - lo] > best) { best = v[l - lo]; at = l; } }
      const i = at - lo; let p = at; if (i > 0 && i < v.length - 1) p += (v[i - 1] - v[i + 1]) / (2 * (v[i - 1] - 2 * v[i] + v[i + 1]) || 1);
      return [Math.round(1200 * Math.log2(T / p)), +best.toFixed(2)];
    },
    fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } } for (let L = 2; L <= n; L <<= 1) { const a = (-2 * Math.PI) / L; for (let k = 0; k < L / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += L) { const m = i + L / 2, x = re[m] * c - im[m] * s, y = re[m] * s + im[m] * c; re[m] = re[i] - x; im[m] = im[i] - y; re[i] += x; im[i] += y; } } } },
    print(buf) { // energy in 18 half-octave bands at 5 moments, for "do two presets sound the same"
      const sr = buf.sampleRate, d = buf.getChannelData(0), N = 4096, out = [];
      for (const t of [0.02, 0.1, 0.3, 0.8, 1.35]) { const o = Math.round(t * sr), re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = d[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); LP.fft(re, im); for (let b = 0; b < 18; b++) { const f = 40 * 2 ** (b / 2); let e = 0; for (let i = Math.max(1, Math.round(f * N / sr)); i <= Math.round(f * 1.41 * N / sr); i++) e += re[i] ** 2 + im[i] ** 2; out.push(Math.max(-70, 10 * Math.log10(e / N / N + 1e-12))); } }
      return out;
    },
    async one(x, target, low) {
      const key = x.cat === '808' || x.cat === 'Bass' ? 36 : x.cat === 'Lead' || x.cat === 'Bell' ? 72 : 60, goal = target + (key === 36 ? low : 0);
      const ch = { ...plugChan(x.plugin, 'x', '#999999'), plugin: withPreset(x), id: 'lp' + Math.random() }; ch.vol = 80; await instFor(ch); const p = ch.plugin.params, was = p.vol; let buf, l, vol = p.vol, n = 0;
      const len = x.id === 'synth.riser' ? 4 : 1.2, mk = () => LP.render({ ...ch, id: 'lp' + Math.random(), plugin: { ...ch.plugin, params: { ...p } } }, [[key, 0, len]], len + 1);
      buf = await mk(); l = await LP.loud(buf); const before = l;
      while (Math.abs(goal - l) > 0.5 && n++ < 3) { const v = Math.max(1, Math.min(100, Math.round(p.vol * 10 ** ((goal - l) / 40)))); if (v === p.vol) break; p.vol = v; buf = await mk(); l = await LP.loud(buf); }
      vol = p.vol; const chord = await LP.render({ ...ch, id: 'c' }, key === 36 ? [[key, 0, 1]] : [[key, 0, 1], [key + 3, 0, 1], [key + 7, 0, 1]], 2);
      const dry = { ...p, xDist: 0, xCho: 0, xDly: 0, xRev: 0, wide: 0, lofi: 0, aUni: 1, bUni: 1, aFine: 0, l1Amt: 0, l2Amt: 0, noise: 0, ens: 0, vib: 0, breath: 0, trem: 0, pAmt: 0, spin: 0, click: 0, attack: 0.004 };
      const o = 12 * ((p.oct || 0) + (p.aOct || 0)), pt = LP.pitch(await LP.render({ ...ch, id: 'd', plugin: { ...ch.plugin, params: dry } }, [[key, 0, 1]], 1.4), key + o);
      return { id: x.id, cat: x.cat, was, vol, before: +before.toFixed(1), l: +l.toFixed(1), off: +(l - goal).toFixed(1), peak: +LP.peak(buf).toFixed(2), chord: +LP.peak(chord).toFixed(2), pitch: pt, print: LP.print(buf) };
    },
  };
}
(async () => {
  await new Promise((r) => srv.listen(0, r)); const url = `http://127.0.0.1:${srv.address().port}/music/`, br = await chromium.launch(), errs = [];
  const open = async () => { const pg = await (await br.newContext()).newPage(); pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errs.push(m.text())); await pg.route((u) => u.hostname !== '127.0.0.1', (r) => r.abort()); await pg.goto(url); await pg.click('#newRow [data-new="nothing"]'); await pg.waitForSelector('#editor:not([hidden])'); await pg.evaluate(lib); return pg; };
  const pages = await Promise.all(Array.from({ length: Math.min(8, Math.max(2, os.cpus().length)) }, open)), n = await pages[0].evaluate(() => PRESETS.length), out = []; let i = 0;
  await Promise.all(pages.map(async (pg) => { while (i < n) { const k = i++; out[k] = await pg.evaluate(([k, t, l]) => LP.one(PRESETS[k], t, l), [k, TARGET, LOW]); } }));
  await br.close(); srv.close();
  const bad = [];
  for (const r of out) {
    const w = []; if (!(r.peak > 0.01)) w.push('silent or NaN'); if (Math.abs(r.off) > 3) w.push('loudness'); if (r.chord > 1.6) w.push('hot chord'); if (r.cat !== 'FX' && (Math.abs(r.pitch[0]) > 20 || r.pitch[1] < 0.6)) w.push('pitch?');
    if (process.argv.includes('-v') || w.length) console.log(r.id.padEnd(30), `vol ${r.was}→${r.vol}`.padEnd(12), `${r.before} → ${r.l} LUFS (${r.off})`.padEnd(28), `peak ${r.peak} chord ${r.chord}`.padEnd(24), `pitch ${r.pitch[0]}c r=${r.pitch[1]}`, w.join(', ')); if (w.length) bad.push(r.id);
  }
  const near = []; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const A = out[a].print, B = out[b].print; const d = A.reduce((s, v, q) => s + Math.abs(v - B[q]), 0) / A.length; if (d < 2) near.push([d.toFixed(1), out[a].id, out[b].id]); }
  near.sort((a, b) => a[0] - b[0]); console.log(`${n} presets, ${bad.length} to look at, loudness ${Math.min(...out.map((r) => r.off))}..${Math.max(...out.map((r) => r.off))} dB from the target`); if (near.length) console.log('alike:', near.slice(0, 20).map((x) => x.join(' ')).join('\n       '));
  if (errs.length) { console.log('errors:', [...new Set(errs)].slice(0, 10)); process.exitCode = 1; }
  if (WRITE) { const s = fs.readFileSync(FILE, 'utf8'); fs.writeFileSync(FILE, s.replace(/\/\* levels:begin \*\/[\s\S]*?\/\* levels:end \*\//, () => `/* levels:begin */\nconst LEVELS = ${JSON.stringify(Object.fromEntries(out.map((r) => [r.id, r.vol])))};\n/* levels:end */`)); console.log('wrote LEVELS'); }
})();
