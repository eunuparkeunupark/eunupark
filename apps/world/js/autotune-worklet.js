// 오토튠(AudioWorklet): 목소리 음높이를 찾아(YIN) 스케일 안 가장 가까운 음으로 옮긴다(TD-PSOLA).
// 세기 1~10 = 리튠 속도: 10 은 즉시(딱딱 끊기는 로봇 소리), 1 은 약 0.18초에 걸쳐 자연스럽게(비브라토가 남는다).
// 음 옮기기: 주기마다 파형 꼭짓점에 분석 마크를 찍고, 그 마크를 중심으로 두 주기 길이 한 창 그레인을 잘라
// 합성 간격 T/ratio 로 겹쳐 더한다(창 합으로 나눠 크기 일정). 포먼트가 그대로라 목소리가 변조되지 않는다.
// 무성(자음·숨)은 같은 지연으로 그대로 이어 붙여 원음이 된다. 고정 지연 LAT(약 31ms).
// 메인 스레드: port.postMessage({ strength, scale:[0..11 음 이름 번호] }) / 받는 쪽 { f, r } (음높이, 옮긴 비율)
const R = 1 << 15, RM = R - 1;
const FMIN = 75, FMAX = 900;
const HOP = 256;               // 이만큼마다 음을 다시 찾는다
const DSR = 16000;             // 음 찾기 표본률(대략)

class AutoTune extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate;
    this.D = Math.max(1, Math.round(sr / DSR)); this.dsr = sr / this.D;
    this.W = Math.round(0.05 * this.dsr);                      // 음 찾기 창(50ms)
    this.tMin = Math.max(2, Math.floor(this.dsr / FMAX)); this.tMax = Math.ceil(this.dsr / FMIN);
    this.Tmax = sr / FMIN;
    this.LAT = Math.ceil(2.35 * this.Tmax);                    // 그레인 하나 + 마크 찾기 여유
    this.U = Math.round(0.006 * sr);                           // 무성 그레인 반 길이
    this.inb = new Float32Array(R); this.lpb = new Float32Array(R);
    this.acc = new Float32Array(R); this.wsum = new Float32Array(R);
    this.ds = new Float32Array(4096); this.dsN = 0;
    this.x = new Float32Array(this.W); this.d = new Float32Array(this.tMax + 2);
    this.n = 0;                                                // 지금까지 들어온(=나간) 표본 수
    // 저역 통과 1100Hz 2차(음 찾기·마크용)
    const w0 = 2 * Math.PI * 1100 / sr, al = Math.sin(w0) / (2 * Math.SQRT1_2), cs = Math.cos(w0), a0 = 1 + al;
    this.bq = { b0: (1 - cs) / 2 / a0, b1: (1 - cs) / a0, b2: (1 - cs) / 2 / a0, a1: -2 * cs / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
    // 음 찾기 상태
    this.f = 0; this.voiced = false; this.vCnt = 0; this.uCnt = 0; this.hist = [0, 0, 0];
    this.held = null; this.shift = 0; this.ratio = 1;
    this.shiftAt = new Float32Array(R >> 8); this.vAt = new Uint8Array(R >> 8); this.hopN = -1; // 홉 칸마다 옮길 양·유성
    // 분석 마크(절대 위치·주기)
    this.mk = new Float64Array(512); this.mp = new Float32Array(512); this.m0 = 0; this.m1 = 0; this.lastMark = -1;
    this.syn = this.LAT + this.U;                              // 다음 합성 마크(절대 위치)
    this.strength = 5; this.scale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.post = 0;
    this.port.onmessage = (e) => {
      const m = e.data || {};
      if (m.strength != null) this.strength = Math.max(1, Math.min(10, +m.strength || 1));
      if (Array.isArray(m.scale) && m.scale.length) { this.scale = [...new Set(m.scale.map((v) => ((Math.round(v) % 12) + 12) % 12))]; this.held = null; }
    };
  }
  // YIN(누적 평균 정규화 차이). 주기(음 찾기 표본 수) 또는 0
  yin() {
    const W = this.W, x = this.x, d = this.d, tMax = this.tMax, I = W - tMax;
    for (let i = 0; i < W; i++) x[i] = this.ds[(this.dsN - W + i) & 4095];
    let e = 0; for (let i = 0; i < W; i++) e += x[i] * x[i];
    if (e / W < 2e-5) return 0;                                // 조용하다(약 -47dBFS)
    d[0] = 1; let run = 0;
    for (let t = 1; t <= tMax; t++) {
      let s = 0; for (let i = 0; i < I; i++) { const v = x[i] - x[i + t]; s += v * v; }
      run += s; d[t] = run > 0 ? (s * t) / run : 1;
    }
    let tau = -1;
    for (let t = this.tMin; t <= tMax; t++) if (d[t] < 0.12) { while (t + 1 <= tMax && d[t + 1] < d[t]) t++; tau = t; break; }
    if (tau < 0) { let bv = 0.3; for (let t = this.tMin; t <= tMax; t++) if (d[t] < bv) { bv = d[t]; tau = t; } }
    if (tau < 0) return 0;
    const a = d[tau - 1], b = d[tau], c = tau < tMax ? d[tau + 1] : b, den = a + c - 2 * b;
    const sh = den > 1e-9 ? (a - c) / (2 * den) : 0;
    return this.dsr / (tau + Math.max(-0.5, Math.min(0.5, sh)));
  }
  nearest(midi) {
    let best = Math.round(midi), bd = 99;
    for (let m = Math.floor(midi) - 2; m <= Math.ceil(midi) + 2; m++) {
      if (!this.scale.includes(((m % 12) + 12) % 12)) continue;
      const dd = Math.abs(m - midi); if (dd < bd) { bd = dd; best = m; }
    }
    return best;
  }
  analyze() {
    let f = this.yin();
    // 유성/무성 히스테리시스(두 번 연속)
    if (f > 0) { this.uCnt = 0; if (!this.voiced && ++this.vCnt >= 2) this.voiced = true; }
    else { this.vCnt = 0; if (this.voiced && ++this.uCnt >= 2) { this.voiced = false; this.held = null; this.hist.fill(0); } }
    if (f > 0) {
      // 옥타브 튐 막기: 앞 값의 두 배·반이면 앞 값 쪽으로
      const p = this.f;
      if (p > 0) { const q = f / p; if (Math.abs(q - 2) < 0.08) f /= 2; else if (Math.abs(q - 0.5) < 0.04) f *= 2; }
      this.hist.shift(); this.hist.push(f);
      const h = this.hist.filter((v) => v > 0).sort((a, b) => a - b);
      this.f = h[h.length >> 1];
    }
    let want = 0;
    if (this.voiced && this.f > 0) {
      const midi = 69 + 12 * Math.log2(this.f / 440), c = this.nearest(midi);
      if (this.held == null || Math.abs(midi - c) + 0.15 < Math.abs(midi - this.held)) this.held = c; // 음 사이에서 떨지 않게
      want = Math.max(-2, Math.min(2, this.held - midi));
    }
    const S = this.strength, tau = 0.18 * Math.pow((10 - S) / 9, 1.5);
    const k = tau < 0.002 ? 1 : 1 - Math.exp(-(HOP / sampleRate) / tau);
    this.shift += (want - this.shift) * (this.voiced ? k : 1);
    this.ratio = 2 ** (this.shift / 12);
    // 이 결과는 창 가운데 시각의 것
    const at = this.n - (this.W * this.D) / 2, hi = Math.floor(at / HOP);
    for (let j = Math.max(this.hopN + 1, hi - 8); j <= hi; j++) { this.shiftAt[j & (this.shiftAt.length - 1)] = this.ratio; this.vAt[j & (this.vAt.length - 1)] = this.voiced ? 1 : 0; }
    this.hopN = Math.max(this.hopN, hi);
  }
  peak(a, b) { let bi = a, bv = -1e9; for (let i = Math.floor(a); i <= b; i++) { const v = this.lpb[i & RM]; if (v > bv) { bv = v; bi = i; } } return bi; }
  marks() {
    // 유성이면 주기마다 꼭짓점에 마크, 데이터가 주기 1.25 배만큼 앞서 있어야 찍는다
    if (!this.voiced || !(this.f > 0)) { this.lastMark = -1; return; }
    const T = sampleRate / this.f, lim = this.n - 1.25 * T;
    if (this.lastMark < 0 || this.lastMark < this.n - 4 * this.Tmax) { if (lim - T < 0) return; this.lastMark = this.peak(lim - T, lim); this.push(this.lastMark, T); }
    while (this.lastMark + T <= lim) {
      const c = this.lastMark + T, p = this.peak(c - T * 0.25, c + T * 0.25);
      this.lastMark = p > this.lastMark + T * 0.5 ? p : c; this.push(this.lastMark, T);
    }
  }
  push(pos, T) { const i = this.m1 & 511; this.mk[i] = pos; this.mp[i] = T; this.m1++; if (this.m1 - this.m0 > 500) this.m0 = this.m1 - 500; }
  grain(c, h, s, gain) { // 입력 c 를 중심으로 반 길이 h 그레인 → 출력 s 중심
    const H = Math.floor(h), j0 = Math.max(-H, Math.ceil(this.n - 1 - s)); // 이미 내보낸 자리는 건너뛴다
    for (let j = j0; j <= H; j++) {
      const w = 0.5 + 0.5 * Math.cos((Math.PI * j) / h), o = (s + j) & RM;
      const p = c + j, p0 = Math.floor(p), fr = p - p0;
      this.acc[o] += w * gain * (this.inb[p0 & RM] * (1 - fr) + this.inb[(p0 + 1) & RM] * fr); this.wsum[o] += w;
    }
  }
  synth() {
    // 합성 마크 s 의 그레인이 시작될 때가 되면 놓는다
    for (;;) {
      const s = this.syn, ta = s - this.LAT, hi = Math.floor(ta / HOP), hm = this.shiftAt.length - 1;
      const known = hi <= this.hopN, ratio = known ? this.shiftAt[hi & hm] : this.ratio, voiced = known ? this.vAt[hi & hm] : this.voiced ? 1 : 0;
      // ta 에 가장 가까운 마크
      while (this.m1 - this.m0 > 1 && this.mk[(this.m0 + 1) & 511] <= ta) this.m0++;
      let mi = -1;
      if (this.m1 > this.m0) {
        const a = this.mk[this.m0 & 511], b = this.m1 - this.m0 > 1 ? this.mk[(this.m0 + 1) & 511] : Infinity;
        mi = Math.abs(b - ta) < Math.abs(a - ta) ? this.m0 + 1 : this.m0;
      }
      const T = mi >= 0 ? this.mp[mi & 511] : 0, useMark = voiced && mi >= 0 && Math.abs(this.mk[mi & 511] - ta) < T && Math.abs(ratio - 1) > 1e-4;
      const h = useMark ? T : this.U;
      if (s - h > this.n + 1) return;                           // 아직 이르다
      if (useMark) { this.grain(this.mk[mi & 511], T, s, 1); this.syn = s + T / ratio; }
      else { this.grain(ta, this.U, s, 1); this.syn = s + this.U; }
    }
  }
  process(inputs, outputs) {
    const inp = inputs[0] && inputs[0][0], out = outputs[0];
    if (!out || !out[0]) return true;
    const len = out[0].length, o = out[0], q = this.bq;
    for (let i = 0; i < len; i++) {
      const v = inp ? inp[i] : 0, w = this.n & RM;
      this.inb[w] = v;
      const y = q.b0 * v + q.b1 * q.x1 + q.b2 * q.x2 - q.a1 * q.y1 - q.a2 * q.y2; q.x2 = q.x1; q.x1 = v; q.y2 = q.y1; q.y1 = y;
      this.lpb[w] = y;
      if (this.n % this.D === 0) this.ds[this.dsN++ & 4095] = y;
      this.n++;
      if (this.n % HOP === 0 && this.dsN >= this.W) { this.analyze(); this.marks(); }
      this.synth();
      const r = (this.n - 1) & RM, ws = this.wsum[r];
      o[i] = ws > 1e-4 ? this.acc[r] / Math.max(ws, 0.5) : 0;
      this.acc[r] = 0; this.wsum[r] = 0;
    }
    for (let c = 1; c < out.length; c++) out[c].set(o);
    if ((this.post += len) > sampleRate / 5) { this.post = 0; this.port.postMessage({ f: this.voiced ? this.f : 0, r: this.ratio }); }
    return true;
  }
}
registerProcessor('ep-autotune', AutoTune);
