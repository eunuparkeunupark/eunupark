'use strict';
/* The last thing before the speakers (and the WAV): keeps many instruments together from going over full level, which would crackle.
   Looks 3 ms ahead and turns down only what is too loud; everything below the ceiling comes out exactly as it went in.
   Loaded twice: as a script (WAV export, limitBuffer) and as an audio worklet (live). */
class PeakLimiter {
  constructor(sr, ceil = 0.98) {
    const L = this.L = Math.max(8, Math.round(sr * 0.003)); this.ceil = ceil; this.rel = 1 - Math.exp(-1 / (sr * 0.09));
    this.dl = [new Float32Array(L), new Float32Array(L)]; this.env = new Float32Array(L).fill(1); this.sum = L; this.ones = L; this.e = 1; this.i = 0; this.n = 0;
    this.qv = new Float64Array(L + 1); this.qt = new Float64Array(L + 1); this.qh = 0; this.qs = 0; // sliding minimum of the wanted gain
  }
  /* inp / out: [left, right] (mono in is fine). The output is L - 1 samples late. */
  run(inp, out, len) {
    const { L, dl, env, qv, qt, ceil, rel } = this, Q = L + 1, a = inp[0], b = inp[1] || a, o0 = out[0], o1 = out[1];
    for (let s = 0; s < len; s++) {
      const x = a ? a[s] : 0, y = b ? b[s] : 0, pk = Math.max(Math.abs(x), Math.abs(y)), want = pk > ceil ? ceil / pk : 1, n = this.n++;
      if (this.qs && qt[this.qh] <= n - L) { this.qh = (this.qh + 1) % Q; this.qs--; }
      while (this.qs && qv[(this.qh + this.qs - 1) % Q] >= want) this.qs--;
      const at = (this.qh + this.qs) % Q; qv[at] = want; qt[at] = n; this.qs++;
      const low = qv[this.qh]; let e = Math.min(low, this.e + (1 - this.e) * rel); if (e > 0.99999) e = 1; this.e = e;
      const i = this.i; this.sum += e - env[i]; env[i] = e; this.ones = e === 1 ? this.ones + 1 : 0; if (this.ones >= L) this.sum = L;
      dl[0][i] = x; dl[1][i] = y; const j = this.i = (i + 1) % L, g = this.ones >= L ? 1 : this.sum / L;
      o0[s] = dl[0][j] * g; if (o1) o1[s] = dl[1][j] * g;
    }
  }
}
/* The same on a finished recording, without the delay. */
function limitBuffer(buf) {
  const chs = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i)), n = buf.length;
  let over = false; for (const d of chs) for (let i = 0; i < n && !over; i++) if (Math.abs(d[i]) > 0.98) over = true;
  if (!over) return buf;
  const lim = new PeakLimiter(buf.sampleRate), D = lim.L - 1, out = chs.map(() => new Float32Array(n + D)), pad = chs.map((d) => { const x = new Float32Array(n + D); x.set(d); return x; });
  lim.run(pad, out, n + D); chs.forEach((d, i) => d.set(out[i].subarray(D))); return buf;
}
if (typeof registerProcessor === 'function') {
  registerProcessor('ep-limiter', class extends AudioWorkletProcessor {
    constructor() { super(); this.lim = new PeakLimiter(sampleRate); }
    process(inputs, outputs) { this.lim.run(inputs[0], outputs[0], outputs[0][0].length); return true; }
  });
}
