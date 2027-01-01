// 보내는 목소리 다듬기(AudioWorklet, net.js 가 마이크 → 고역 통과 뒤에 넣는다).
// 말소리를 절대 자르지 않는 쪽으로 만든 부드러운 게이트:
//  - 잡음 바닥을 스스로 잰다(조용해지면 빨리 따라 내려가고, 올라가는 건 초당 몇 dB 까지만 → 계속 말해도 바닥이 말소리로 끌려 올라가지 않음).
//  - 바닥보다 openDb 넘게 크거나 소리 자체가 크면(-34 dBFS) 바로 열고, hold 동안 붙잡아 말끝·숨·작은 자음이 잘리지 않게 한다.
//  - 닫혀도 완전히 끄지 않고 floorDb 만큼만 줄인다(보통 -10 dB): 작은 말소리는 여전히 들린다.
//  - 8ms 앞보기 지연: 말이 시작되는 첫 소리(ㅂ·ㅍ·ㅅ)가 열리기 전에 지나가 버리지 않게.
// RBJ 2차 필터(Q 0.707)
function biquad(type, f, sr) {
  const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
  const b = type === 'hp' ? [(1 + c) / 2, -(1 + c), (1 + c) / 2] : [(1 - c) / 2, 1 - c, (1 - c) / 2];
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: -2 * c / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
}
function run(q, x) { const y = q.b0 * x + q.b1 * q.x1 + q.b2 * q.x2 - q.a1 * q.y1 - q.a2 * q.y2; q.x2 = q.x1; q.x1 = x; q.y2 = q.y1; q.y1 = y; return y; }
class VoiceGate extends AudioWorkletProcessor {
  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {};
    this.set(p);
    this.LA = Math.round(sampleRate * 0.008);
    this.ring = new Float32Array(this.LA + 1); this.w = 0;
    this.nf = -50; this.env = -90; this.open = true; this.hold = 0.5; this.g = 1;
    // 판단은 말소리 대역(250Hz~3.5kHz)만 본다: 웅웅·책상 울림(저역)과 쉬익 잡음(고역)이 '말'로 잘못 잡히지 않게, 소리 자체는 거르지 않음
    this.bq = [biquad('hp', 250, sampleRate), biquad('lp', 3500, sampleRate)];
    this.att = 1 - Math.exp(-1 / (sampleRate * 0.004)); this.rel = 1 - Math.exp(-1 / (sampleRate * 0.18));
    this.tick = 0;
    this.port.onmessage = (e) => this.set(e.data || {});
  }
  set(p) {
    if (p.floorDb != null) this.floor = Math.pow(10, p.floorDb / 20);
    else if (this.floor == null) this.floor = Math.pow(10, -10 / 20);
    this.openDb = p.openDb ?? this.openDb ?? 8;
    this.closeDb = p.closeDb ?? this.closeDb ?? 4;
    this.holdS = p.holdS ?? this.holdS ?? 0.35;
    this.loud = p.loud ?? this.loud ?? -34;
  }
  process(inputs, outputs) {
    const x = inputs[0] && inputs[0][0], out = outputs[0];
    if (!x) { for (const ch of out) ch.fill(0); return true; }
    const n = x.length, dt = n / sampleRate;
    let s = 0;
    const [f1, f2] = this.bq;
    for (let i = 0; i < n; i++) { const h = run(f2, run(f1, x[i])); s += h * h; }
    const db = 10 * Math.log10(s / n + 1e-12);
    // 판단용 크기: 10ms 로 빨리 오르고 80ms 로 천천히 내린다(블록마다 출렁이는 잡음 한 번에 열리지 않게)
    this.env += (db - this.env) * (1 - Math.exp(-dt / (db > this.env ? 0.01 : 0.08)));
    const e = this.env; if (e < this.nf) this.nf += (e - this.nf) * (1 - Math.exp(-dt / 0.25)); else this.nf += Math.min(e - this.nf, 2.5 * dt); // 바닥은 판단용 크기(env)의 아래쪽을 따라간다
    this.nf = Math.max(-90, Math.min(-28, this.nf));
    const over = this.env - this.nf;
    if (over > this.openDb || this.env > this.loud) { this.open = true; this.hold = this.holdS; }
    else { this.hold -= dt; if (this.hold <= 0 && over < this.closeDb) this.open = false; }
    const tgt = this.open ? 1 : this.floor, y0 = out[0];
    for (let i = 0; i < n; i++) {
      const r = this.ring; r[this.w] = x[i]; let rd = this.w + 1; if (rd > this.LA) rd = 0; this.w = rd;
      this.g += (tgt - this.g) * (tgt > this.g ? this.att : this.rel);
      y0[i] = r[rd] * this.g;
    }
    for (let c = 1; c < out.length; c++) out[c].set(y0);
    if ((this.tick += n) > sampleRate / 4) { this.tick = 0; this.port.postMessage({ nf: this.nf, env: this.env, open: this.open, g: this.g }); }
    return true;
  }
}
registerProcessor('voice-gate', VoiceGate);
