// 더빙 녹음: 마이크 소리를 그대로 모아 한 번에 약 40ms 씩 넘긴다. t = 그 묶음 첫 샘플의 AudioContext 시각(초)
class Cap extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; this.t = 0; }
  process(inp) {
    const d = inp[0] && inp[0][0]; if (!d) return true;
    if (!this.n) this.t = currentFrame / sampleRate;
    this.b.set(d, this.n); this.n += d.length;
    if (this.n >= this.b.length) { this.port.postMessage({ t: this.t, d: this.b.slice() }); this.n = 0; }
    return true;
  }
}
registerProcessor('chill-cap', Cap);
