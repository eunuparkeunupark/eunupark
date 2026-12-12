// 오토튠(AudioWorklet): 목소리 음높이를 찾아(YIN) 가장 가까운 음(스케일)으로 끌어당긴다.
// 세기 1~10: 끌어당기는 양과 빠르기. 10 은 즉시(딱딱 끊기는 로봇 소리), 1 은 살짝·느리게.
// 음 옮기기는 지연선 두 갈래를 엇갈려 크로스페이드하는 방식(가볍고 지연이 짧다).
// 메인 스레드: port.postMessage({ strength, scale:[0..11 음 이름 번호] }) / 받는 쪽 { f, r } (음높이, 옮긴 비율)
const N = 8192, MASK = N - 1;
const DS = 2;                  // 음 찾기는 절반 표본으로
const HOP = 512;               // 이만큼마다 음을 다시 찾는다
const WIN = 1600;              // 음 찾기 창(원래 표본 수)
const FMIN = 80, FMAX = 1000;
const L = 1024;                // 갈래 창 길이
const DMIN = 48;               // 가장 짧은 지연

class AutoTune extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(N); this.w = 0; this.acc = 0;
    this.ds = new Float32Array(WIN / DS);
    this.dif = new Float32Array(WIN / DS);
    this.strength = 5; this.scale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.ratio = 1; this.want = 1; this.wet = 0; this.f = 0;
    this.d = DMIN + L / 2; // 첫 갈래의 지연(두 번째는 +L/2)
    this.post = 0;
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.strength != null) this.strength = Math.max(1, Math.min(10, +m.strength || 1));
      if (Array.isArray(m.scale) && m.scale.length) this.scale = m.scale.map((v) => ((v % 12) + 12) % 12);
    };
  }
  // YIN: 절반 표본에서 주기(표본 수)를 찾는다. 확신이 낮으면 0
  detect() {
    const sr = sampleRate / DS, n = WIN / DS, x = this.ds;
    for (let i = 0; i < n; i++) { const j = (this.w - WIN + i * DS) & MASK; x[i] = (this.buf[j] + this.buf[(j + 1) & MASK]) * 0.5; }
    const tMin = Math.max(2, Math.floor(sr / FMAX)), tMax = Math.min(Math.floor(sr / FMIN), n >> 1), I = n - tMax, d = this.dif;
    let e = 0; for (let i = 0; i < I; i++) e += x[i] * x[i];
    if (e / I < 1e-5) return 0; // 조용하다
    d[0] = 1; let run = 0;
    for (let t = 1; t <= tMax; t++) {
      let s = 0; for (let i = 0; i < I; i++) { const v = x[i] - x[i + t]; s += v * v; }
      run += s; d[t] = run > 0 ? (s * t) / run : 1;
    }
    let tau = -1;
    for (let t = tMin; t <= tMax; t++) {
      if (d[t] < 0.15) { while (t + 1 <= tMax && d[t + 1] < d[t]) t++; tau = t; break; }
    }
    if (tau < 0) return 0;
    // 포물선 보간
    const a = d[tau - 1], b = d[tau], c = tau + 1 <= tMax ? d[tau + 1] : b, den = a + c - 2 * b;
    const sh = den > 1e-9 ? (a - c) / (2 * den) : 0;
    return sr / (tau + Math.max(-0.5, Math.min(0.5, sh)));
  }
  target(f) {
    const midi = 69 + 12 * Math.log2(f / 440);
    let best = Math.round(midi), bd = 99;
    for (let m = Math.floor(midi) - 2; m <= Math.ceil(midi) + 2; m++) {
      if (!this.scale.includes(((m % 12) + 12) % 12)) continue;
      const dd = Math.abs(m - midi); if (dd < bd) { bd = dd; best = m; }
    }
    return best - midi; // 반음 단위로 옮길 양
  }
  process(inputs, outputs) {
    const inp = inputs[0] && inputs[0][0], out = outputs[0];
    if (!out || !out[0]) return true;
    const n = out[0].length, o = out[0], buf = this.buf;
    const S = this.strength, amount = 0.25 + 0.75 * (S - 1) / 9, glide = 0.15 * (1 - (S - 1) / 9); // 초
    for (let i = 0; i < n; i++) {
      buf[this.w] = inp ? inp[i] : 0; this.w = (this.w + 1) & MASK;
      if (++this.acc >= HOP) {
        this.acc = 0;
        const f = this.detect(); this.f = f;
        this.want = f > 0 ? 2 ** ((this.target(f) * amount) / 12) : 1;
        const k = glide < 0.004 ? 1 : 1 - Math.exp(-(HOP / sampleRate) / glide);
        this.ratio += (this.want - this.ratio) * (f > 0 ? k : 0.2);
      }
      // 거의 안 옮길 때는 원음(같은 지연)으로 — 두 갈래를 섞으면 생기는 울림을 피한다
      const wetTo = Math.abs(this.ratio - 1) > 0.0008 ? 1 : 0;
      this.wet += (wetTo - this.wet) * 0.002;
      const r = this.ratio;
      this.d -= r - 1;
      if (this.d < DMIN) this.d += L; else if (this.d >= DMIN + L) this.d -= L;
      let y = 0;
      for (let k = 0; k < 2; k++) {
        let dd = this.d + k * (L / 2); if (dd >= DMIN + L) dd -= L;
        const ph = (dd - DMIN) / L, win = Math.sin(Math.PI * ph) ** 2;
        const p = this.w - 1 - dd, p0 = Math.floor(p), fr = p - p0;
        y += win * (buf[p0 & MASK] * (1 - fr) + buf[(p0 + 1) & MASK] * fr);
      }
      const dry = buf[(this.w - 1 - DMIN - L / 2) & MASK];
      const v = y * this.wet + dry * (1 - this.wet);
      for (let c = 0; c < out.length; c++) out[c][i] = v;
    }
    if ((this.post += n) > sampleRate / 5) { this.post = 0; this.port.postMessage({ f: this.f, r: this.ratio }); }
    return true;
  }
}
registerProcessor('ep-autotune', AutoTune);
