// 공원 소리: 발소리(바닥마다 다르게), 지나가는 차 엔진과 경적, 바람·새·귀뚜라미·분수·먼 도시 소리, 오리 꽥, 애벌레 톡.
// 모두 Web Audio 로 합성한다(파일 없음). 소리마다 PannerNode 로 위치를 주고, 듣는 위치는 카메라.
// 브라우저는 사용자 동작 전에 소리를 막으므로 첫 클릭·키에서 깨운다. 탭이 숨겨지면 조용히.
import { NOW } from './daytime.js';

const VOL = 0.55;
export const STATS = { steps: 0, chirps: 0, crickets: 0 }; // 테스트용 셈
window.__sound = STATS;
let AC = null, master = null, root = null, bgmBus = null, noiseBuf = null, duckG = null, duckV = 1;
// 소리 크기(설정 창 settings.js): 전체·효과음·BGM. 효과음은 모두 master(=효과음 버스)를 지나고, BGM 은 따로
const LV = { master: 1, sfx: 1, bgm: 0.5 };
let bgmNear = 0; // 콘서트장 가까이: 1 이면 BGM 이 완전히 꺼진다
const bgmGain = () => LV.bgm * 0.3 * (1 - bgmNear);
const rootGain = () => (document.hidden ? 0 : VOL * LV.master);
export function setVolumes(v) {
  Object.assign(LV, v);
  if (!AC) return;
  const t = AC.currentTime; master.gain.setTargetAtTime(LV.sfx, t, 0.05); root.gain.setTargetAtTime(rootGain(), t, 0.05); bgmBus.gain.setTargetAtTime(bgmGain(), t, 0.05);
}
export function ac() {
  try {
    if (!AC) {
      // 'balanced': 버퍼를 조금 크게 잡아 화면이 무거울 때(도로·건물 많은 곳) 효과음이 지직거리지 않게
      try { AC = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' }); } catch { AC = new (window.AudioContext || window.webkitAudioContext)(); }
      duckG = AC.createGain(); duckG.connect(AC.destination);
      root = AC.createGain(); root.gain.value = rootGain(); root.connect(duckG);
      master = AC.createGain(); master.gain.value = LV.sfx; master.connect(root);
      bgmBus = AC.createGain(); bgmBus.gain.value = bgmGain(); bgmBus.connect(root);
    }
    if (AC.state === 'suspended') AC.resume();
  } catch { AC = null; }
  return AC;
}
export const out = () => (ac() ? master : null);
// 목소리 우선(덕킹): 누가 말하면 효과음·BGM 을 잠깐 줄인다. k 0~1 = 말소리 크기, self = 내가 말하는 중
// 내가 말할 때 더 많이 줄인다: 스피커로 나간 차 소리·BGM 이 내 마이크로 다시 들어가 상대에게 내 목소리가 뭉개지는 것을 막는다
export function duck(k, self = false) {
  if (!AC || !duckG) return;
  const v = 1 - Math.max(0, Math.min(1, k)) * (self ? 0.7 : 0.5);
  if (Math.abs(v - duckV) < 0.01) return;
  const t = AC.currentTime; duckG.gain.cancelScheduledValues(t); duckG.gain.setTargetAtTime(v, t, v < duckV ? 0.04 : 0.45); duckV = v;
}
export const duckLevel = () => duckV; // 테스트용
const wake = () => { ac(); startAmbient(); startBgm(); };
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
document.addEventListener('visibilitychange', () => { if (root) root.gain.setTargetAtTime(rootGain(), AC.currentTime, 0.1); });

// ── BGM(data/bgm.mp3, 반복). 첫 클릭·키 뒤에 시작한다 ──
let bgmEl = null;
export function startBgm() {
  if (bgmEl || !ac()) return;
  bgmEl = new Audio(new URL('../data/bgm.mp3', import.meta.url).href); bgmEl.loop = true; bgmEl.crossOrigin = 'anonymous';
  try { AC.createMediaElementSource(bgmEl).connect(bgmBus); } catch { bgmEl.volume = bgmGain(); }
  bgmEl.play().catch(() => { bgmEl = null; });
}

// 콘서트장과의 거리로 main 이 매 프레임 준다(0 = 평소, 1 = 꺼짐)
export function setBgmNear(k) {
  k = Math.max(0, Math.min(1, k)); if (Math.abs(k - bgmNear) < 0.005) return; bgmNear = k;
  if (AC && bgmBus) bgmBus.gain.setTargetAtTime(bgmGain(), AC.currentTime, 0.15);
  else if (bgmEl) bgmEl.volume = bgmGain();
}
export const bgmLevel = () => bgmGain(); // 테스트용
export const bgmOn = () => !!(bgmEl && !bgmEl.paused); // 테스트용

function noise() {
  if (noiseBuf) return noiseBuf;
  const n = AC.sampleRate * 2, b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuf = b);
}
function panner(x, y, z, ref = 2, max = 80, roll = 1) {
  const p = AC.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = max; p.rolloffFactor = roll;
  setPos(p, x, y, z); p.connect(master); return p;
}
function setPos(p, x, y, z) {
  if (p.positionX) { const t = AC.currentTime; p.positionX.setTargetAtTime(x, t, 0.03); p.positionY.setTargetAtTime(y, t, 0.03); p.positionZ.setTargetAtTime(z, t, 0.03); }
  else p.setPosition(x, y, z);
}
const live = () => !!(AC && AC.state === 'running' && master);

// 듣는 사람 = 카메라(매 프레임)
export function listen(cam) {
  if (!live()) return;
  const L = AC.listener, p = cam.position, e = cam.matrixWorld.elements, t = AC.currentTime;
  if (L.positionX) {
    L.positionX.setTargetAtTime(p.x, t, 0.02); L.positionY.setTargetAtTime(p.y, t, 0.02); L.positionZ.setTargetAtTime(p.z, t, 0.02);
    L.forwardX.setTargetAtTime(-e[8], t, 0.02); L.forwardY.setTargetAtTime(-e[9], t, 0.02); L.forwardZ.setTargetAtTime(-e[10], t, 0.02);
    L.upX.setTargetAtTime(e[4], t, 0.02); L.upY.setTargetAtTime(e[5], t, 0.02); L.upZ.setTargetAtTime(e[6], t, 0.02);
  } else { L.setPosition(p.x, p.y, p.z); L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); }
  ambientAt(p.x, p.z);
}

// ── 발소리: kind = grass | stone | wood | water ──
const STEP = {
  grass: { type: 'lowpass', f: 700, q: 0.7, len: 0.09, g: 0.3, thump: 78 },
  stone: { type: 'bandpass', f: 1100, q: 0.8, len: 0.06, g: 0.32, thump: 105 },
  wood: { type: 'bandpass', f: 380, q: 3, len: 0.07, g: 0.5, thump: 150 },
  water: { type: 'bandpass', f: 1300, q: 1.2, len: 0.14, g: 0.3 },
};
export function step(x, y, z, kind = 'grass', vol = 1) {
  if (!live()) return;
  STATS.steps++; STATS.last = kind;
  const k = STEP[kind] || STEP.grass, t = AC.currentTime + Math.random() * 0.01, p = panner(x, y, z, 1.5, 30, 1.4);
  const s = AC.createBufferSource(); s.buffer = noise(); s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = AC.createBiquadFilter(); f.type = k.type; f.frequency.value = k.f * (0.85 + Math.random() * 0.3); f.Q.value = k.q;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k.g * vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + k.len);
  s.connect(f).connect(g).connect(p); s.start(t, Math.random() * 1.5); s.stop(t + k.len + 0.02);
  if (k.thump) { // 터벅: 뒤꿈치 쿵(낮게 떨어지는 음) + 앞꿈치 툭(조금 뒤)
    for (const [dt, f, gv] of [[0, k.thump, 0.5], [0.055, k.thump * 1.35, 0.22]]) {
      const o = AC.createOscillator(), og = AC.createGain(), tt = t + dt; o.frequency.setValueAtTime(f, tt); o.frequency.exponentialRampToValueAtTime(f * 0.45, tt + 0.08);
      og.gain.setValueAtTime(0.0001, tt); og.gain.exponentialRampToValueAtTime(gv * vol, tt + 0.005); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.1);
      o.connect(og).connect(p); o.start(tt); o.stop(tt + 0.12);
    }
  }
}

// ── 차: 가까운 몇 대에만 엔진 소리를 붙인다(slot 재사용) ──
export function engine() {
  if (!ac()) return null;
  const p = panner(0, 0.6, 0, 4, 120, 1.1), o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 50; o2.frequency.value = 25.5;
  const s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  const nf = AC.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 500; nf.Q.value = 0.6; const ng = AC.createGain(); ng.gain.value = 0.25;
  f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0;
  const og2 = AC.createGain(); og2.gain.value = 0.4;
  o.connect(f); o2.connect(og2).connect(f); s.connect(nf).connect(ng).connect(f); f.connect(g).connect(p);
  o.start(); o2.start(); s.start(0, Math.random());
  let last = null;
  return {
    // speed m/s, toward: 듣는 사람 쪽으로 다가오는 속도(도플러)
    set(x, z, speed, toward, on) {
      if (!live()) return;
      const t = AC.currentTime, hz = 38 + speed * 5.5, dop = 1 + Math.max(-0.12, Math.min(0.12, toward / 340 * 2.5));
      o.frequency.setTargetAtTime(hz * dop, t, 0.15); o2.frequency.setTargetAtTime(hz * 0.51 * dop, t, 0.15);
      f.frequency.setTargetAtTime(220 + speed * 30, t, 0.2);
      g.gain.setTargetAtTime(on ? 0.08 + speed * 0.008 : 0, t, 0.25);
      if (!last || Math.abs(last.x - x) + Math.abs(last.z - z) > 0.05) { setPos(p, x, 0.6, z); last = { x, z }; }
    },
  };
}
// ── 짧은 소리들 ──
// 박수: 짧은 잡음 두세 겹(손바닥이 맞는 소리), 위치 소리
export function clap(x, y, z, vol = 1) {
  if (!live()) return;
  STATS.claps = (STATS.claps || 0) + 1;
  const p = panner(x, y, z, 2.5, 60, 1), t0 = AC.currentTime;
  for (const d of [0, 0.011, 0.024]) {
    const t = t0 + d + Math.random() * 0.004, s = AC.createBufferSource(); s.buffer = noise();
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 500; f.Q.value = 1.1;
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f).connect(g).connect(p); s.start(t, Math.random() * 1.5); s.stop(t + 0.1);
  }
}
export function quack(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 50), t = AC.currentTime;
  for (const d of [0, 0.17]) {
    const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(330, t + d); o.frequency.linearRampToValueAtTime(260, t + d + 0.12);
    f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 3;
    g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.35, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.13);
    o.connect(f).connect(g).connect(p); o.start(t + d); o.stop(t + d + 0.14);
  }
}
export function tap(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 20, 1.5), t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.05);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(p); o.start(t); o.stop(t + 0.08);
}

// 자전거: 프리휠 '틱'(짧은 금속 딸깍), 브레이크 '끽'(좁은 대역 소음 + 떨리는 높은 음)
export function chain(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 18, 1.6), t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = 'square'; o.frequency.setValueAtTime(2600 + Math.random() * 500, t);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035 * vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
  o.connect(g).connect(p); o.start(t); o.stop(t + 0.03);
}
export function squeal(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 40, 1.2), t = AC.currentTime, d = 0.35 + vol * 0.4;
  const o = AC.createOscillator(), lfo = AC.createOscillator(), lg = AC.createGain(), g = AC.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(2300, t); o.frequency.linearRampToValueAtTime(2050, t + d);
  lfo.frequency.value = 38; lg.gain.value = 60; lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * vol, t + 0.04); g.gain.setValueAtTime(0.06 * vol, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  const n = AC.createBufferSource(), f = AC.createBiquadFilter(), ng = AC.createGain(); n.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 6;
  ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.05 * vol, t + 0.03); ng.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(p); n.connect(f).connect(ng).connect(p);
  o.start(t); lfo.start(t); n.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05); n.stop(t + d + 0.05);
}

// 책상 게임: 탁상 종(맑은 '띵', 배음 몇 개가 길게 사라짐)·카드 놓는 소리(짧은 종이 스침)·오목알 딱
export function bell(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 40, 1.2), t = AC.currentTime;
  for (const [f, v, d] of [[2093, 0.22, 1.4], [4186 * 1.19, 0.08, 0.7], [2093 * 2.76, 0.06, 0.5], [1046, 0.05, 0.9]]) {
    const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(p); o.start(t); o.stop(t + d + 0.05);
  }
}
// 끝말잇기 실패: 화면 소리(위치 없음) 사각파 '삐-삐'
// 끝말잇기 성공: 짧은 두 음 '띵동'
export function ding() {
  if (!live()) return;
  const t = AC.currentTime;
  [[880, 0], [1320, 0.09]].forEach(([f, k]) => {
    const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + k); g.gain.exponentialRampToValueAtTime(0.09, t + k + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + k + 0.3);
    o.connect(g).connect(master); o.start(t + k); o.stop(t + k + 0.32);
  });
}
export function beep() {
  if (!live()) return;
  const t = AC.currentTime;
  for (const k of [0, 0.22]) {
    const o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = 1180;
    g.gain.setValueAtTime(0.0001, t + k); g.gain.exponentialRampToValueAtTime(0.12, t + k + 0.01); g.gain.setValueAtTime(0.12, t + k + 0.14); g.gain.exponentialRampToValueAtTime(0.0001, t + k + 0.17);
    o.connect(g).connect(master); o.start(t + k); o.stop(t + k + 0.2);
  }
}
export function card(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 20, 1.5), t = AC.currentTime, n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  n.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 0.8;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  n.connect(f).connect(g).connect(p); n.start(t, Math.random()); n.stop(t + 0.1);
}
export function stone(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 20, 1.5), t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.04);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g).connect(p); o.start(t); o.stop(t + 0.1);
}

// 주먹·발차기 맞는 소리: 낮은 쿵(사인 스윕) + 짧은 짝(노이즈 크랙). power 0..1, 막히면 둔탁하게
// 펀치(Games 복싱 sfx.hit·block 과 같은 합성): 얼굴은 퍽(밝은 노이즈 + 230→70Hz), 몸은 퍼억(낮은 노이즈 + 120→38Hz), 막으면 탁
function nz(p, t, dur, type, freq, gain, q = 1, sweep) {
  const s = AC.createBufferSource(); s.buffer = noise(); const f = AC.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(p); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function tn(p, t, f0, f1, dur, gain, type = 'sine') {
  const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(p); o.start(t); o.stop(t + dur + 0.02);
}
export function punch(x, y, z, power = 0.5, blocked = false, head = false) {
  if (!live()) return;
  const p = panner(x, y, z, 3, 60, 1.1), t = AC.currentTime, big = power > 0.4, k = 1.4;
  if (blocked) { nz(p, t, 0.06, 'bandpass', 2200, 0.35 * k, 2); tn(p, t, 420, 260, 0.05, 0.12 * k, 'triangle'); return; }
  if (head) { nz(p, t, big ? 0.16 : 0.1, 'bandpass', 1900, (big ? 0.8 : 0.55) * k, 1.2); tn(p, t, big ? 170 : 230, 70, big ? 0.14 : 0.08, (big ? 0.55 : 0.4) * k); }
  else { nz(p, t, big ? 0.24 : 0.15, 'lowpass', 700, (big ? 1 : 0.7) * k); tn(p, t, big ? 95 : 120, 38, big ? 0.22 : 0.14, (big ? 0.85 : 0.6) * k); }
}
// 휘두르는 바람 소리(Games sfx.whoosh)
export function whoosh(x, y, z, heavy = false) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 30, 1.3); nz(p, AC.currentTime, heavy ? 0.2 : 0.13, 'bandpass', 500, 0.16, 1.2, heavy ? 1400 : 1800);
}
// 다운(Games sfx.thump)
export function koThump(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 3, 60, 1), t = AC.currentTime; tn(p, t, 90, 40, 0.35, 1.0); nz(p, t, 0.3, 'lowpass', 300, 0.8);
}
// 고양이 골골: 낮은 노이즈를 초당 24번 떨게 한다(dur 초)
export function purr(x, y, z, dur = 3) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 12, 1.6), t = AC.currentTime, s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
  const g = AC.createGain(), am = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
  lfo.frequency.value = 24; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg).connect(am.gain);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.3); g.gain.setValueAtTime(0.5, t + dur - 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(am).connect(g).connect(p); s.start(t, Math.random()); lfo.start(t); s.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
}
// 나무를 치는 둔탁한 소리 + 잎 바스락
export function thud(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 40), t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.6, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(p); o.start(t); o.stop(t + 0.22);
  const s = AC.createBufferSource(); s.buffer = noise(); const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500; const g2 = AC.createGain();
  g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  s.connect(f).connect(g2).connect(p); s.start(t, Math.random()); s.stop(t + 0.75);
}
// 과일 한 입: 와삭
export function crunch(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 15, 1.5), t = AC.currentTime;
  for (const d of [0, 0.05, 0.11]) {
    const s = AC.createBufferSource(); s.buffer = noise(); const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200 + Math.random() * 1500; f.Q.value = 1.5; const g = AC.createGain();
    g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.4, t + d + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
    s.connect(f).connect(g).connect(p); s.start(t + d, Math.random()); s.stop(t + d + 0.06);
  }
}
// 화난 벌 윙: 위치를 따라가는 높은 웅웅(set 으로 움직이고 stop 으로 끈다)
export function buzz() {
  if (!ac()) return null;
  const p = panner(0, 1, 0, 0.8, 15, 1.8), o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.value = 230; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 2; g.gain.value = 0;
  o.connect(f).connect(g).connect(p); o.start();
  return {
    set(x, y, z, on) { if (!live()) return; const t = AC.currentTime; setPos(p, x, y, z); g.gain.setTargetAtTime(on ? 0.12 : 0, t, 0.1); o.frequency.setTargetAtTime(220 + Math.sin(t * 9) * 25, t, 0.05); },
    stop() { try { g.gain.value = 0; o.stop(); p.disconnect(); } catch {} },
  };
}
// 쏘임: 짧은 찌르는 소리
export function sting(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 1, 20), t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(500, t + 0.15);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g).connect(p); o.start(t); o.stop(t + 0.2);
}
// 물 첨벙
export function splash(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 40), t = AC.currentTime, s = AC.createBufferSource(); s.buffer = noise();
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1800, t + 0.3); f.Q.value = 0.8;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
  s.connect(f).connect(g).connect(p); s.start(t, Math.random()); s.stop(t + 0.55);
}

// ── 배경: 바람·새(낮)·귀뚜라미(밤)·분수·먼 도시 ──
let amb = null, birdsAt = 0, crickAt = 0;
const AMB = { trees: [], fountain: null, park: null };
let AQK = 0, bloopAt = 0;
// 아쿠아리움 안(0..1, main 이 매 프레임)
export function setAquarium(k) { AQK = Math.max(0, Math.min(1, k)); }
function bloop(x, y, z, k) { // 기포 터지는 '뽁': 아래에서 위로 휘는 짧은 사인
  const p = panner(x, y, z, 2, 25, 1.2), t = AC.currentTime, f = 380 + Math.random() * 700;
  tn(p, t, f, f * (1.8 + Math.random()), 0.05 + Math.random() * 0.05, 0.05 * k);
}
export function setScene({ trees, fountain, park }) { AMB.trees = trees || []; AMB.fountain = fountain; AMB.park = park; startAmbient(); }
function loopNoise(type, f, q, gain, dest) {
  const s = AC.createBufferSource(); s.buffer = noise(); s.loop = true; s.playbackRate.value = 0.5 + Math.random() * 0.2;
  const bf = AC.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q;
  const g = AC.createGain(); g.gain.value = gain; s.connect(bf).connect(g).connect(dest); s.start(0, Math.random() * 1.5);
  return g;
}
function startAmbient() {
  if (amb || !live() || !AMB.park) return;
  amb = {};
  amb.wind = loopNoise('lowpass', 420, 0.5, 0.05, master); // 바람(방향 없음, 천천히 출렁)
  amb.city = loopNoise('lowpass', 160, 0.7, 0.04, master); // 먼 도시 웅웅
  if (AMB.fountain) { const p = panner(AMB.fountain.x, 1, AMB.fountain.z, 2, 16, 1); p.distanceModel = 'linear'; amb.fount = loopNoise('bandpass', 1400, 0.5, 0.0875, p); } // 분수 광장 안에서만 들림
}
function ambientAt(x, z) {
  if (!amb) return;
  const t = AC.currentTime, n = NOW.night, P = AMB.park;
  const edge = P ? Math.min(x - P.x0, P.x1 - x, z - P.z0, P.z1 - z) : 30;
  const aq = AQK; // 아쿠아리움 안: 바깥 소리는 줄고 물속 웅웅 + 보글보글
  amb.wind.gain.setTargetAtTime((0.035 + 0.03 * (0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.13))) * (1 - aq * 0.85), t, 0.6);
  amb.city.gain.setTargetAtTime((0.03 + 0.09 * Math.max(0, Math.min(1, 1 - edge / 30)) * (1 - n * 0.5)) * (1 - aq * 0.8), t, 0.8);
  if (aq > 0.01 || amb.aq) {
    amb.aq ||= loopNoise('lowpass', 260, 0.8, 0, master);
    amb.aq.gain.setTargetAtTime(0.11 * aq, t, 0.5);
    if (aq > 0.3 && t > bloopAt) { bloopAt = t + 0.15 + Math.random() * 0.7; bloop(x + (Math.random() - 0.5) * 14, 1 + Math.random() * 3, z + (Math.random() - 0.5) * 14, aq); }
  }
  // 새: 낮에 가까운 나무에서 몇 초마다 짹짹
  if (n < 0.5 && t > birdsAt && AMB.trees.length) {
    birdsAt = t + 1.5 + Math.random() * 4;
    let best = null, bd = 1e9;
    for (let i = 0; i < 6; i++) { const tr = AMB.trees[Math.floor(Math.random() * AMB.trees.length)], p = tr.position || tr, d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    if (best && bd < 40) chirp(best.x, 3 + Math.random() * 2, best.z);
  }
  // 귀뚜라미: 밤에 내 주변 풀밭 여기저기
  if (n > 0.6 && t > crickAt) { crickAt = t + 0.4 + Math.random() * 1.2; cricket(x + (Math.random() - 0.5) * 16, z + (Math.random() - 0.5) * 16); }
}
function chirp(x, y, z) {
  STATS.chirps++;
  const p = panner(x, y, z, 4, 60, 1), t0 = AC.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 1800;
  for (let i = 0; i < n; i++) {
    const t = t0 + i * (0.09 + Math.random() * 0.05), o = AC.createOscillator(), g = AC.createGain();
    o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), t); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g).connect(p); o.start(t); o.stop(t + 0.08);
  }
}
function cricket(x, z) {
  STATS.crickets++;
  const p = panner(x, 0.2, z, 3, 40, 1.2), t0 = AC.currentTime, o = AC.createOscillator(), am = AC.createOscillator(), amg = AC.createGain(), g = AC.createGain();
  o.frequency.value = 4300 + Math.random() * 600; am.frequency.value = 28 + Math.random() * 8; amg.gain.value = 0.5;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.03); g.gain.setValueAtTime(0.035, t0 + 0.28); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
  const mix = AC.createGain(); mix.gain.value = 0.5; am.connect(amg).connect(mix.gain);
  o.connect(mix).connect(g).connect(p); o.start(t0); am.start(t0); o.stop(t0 + 0.36); am.stop(t0 + 0.36);
}
// 카메라 셔터 찰칵: 짧은 기계음 두 번(앞 막·뒤 막) + 작은 금속 울림
export function shutter(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 2.5, 30, 1.2), t = AC.currentTime;
  nz(p, t, 0.035, 'highpass', 2600, 0.7 * vol, 0.8); tn(p, t, 1800, 900, 0.03, 0.12 * vol, 'square');
  nz(p, t + 0.075, 0.05, 'bandpass', 1500, 0.55 * vol, 1.4); tn(p, t + 0.075, 1100, 600, 0.04, 0.1 * vol, 'square');
}
// 흐느낌(우는 이모트): 숨을 들이켜는 짧은 노이즈 + 떨리는 낮은 목소리
export function sob(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 25, 1.2), t = AC.currentTime;
  nz(p, t, 0.18, 'bandpass', 1200, 0.18, 1.5, 2200);
  const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(330, t + 0.2); o.frequency.exponentialRampToValueAtTime(240, t + 0.65);
  const v = AC.createOscillator(), vg = AC.createGain(); v.frequency.value = 9; vg.gain.value = 18; v.connect(vg).connect(o.frequency);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t + 0.2); g.gain.exponentialRampToValueAtTime(0.09, t + 0.28); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  o.connect(f).connect(g).connect(p); o.start(t + 0.2); v.start(t + 0.2); o.stop(t + 0.75); v.stop(t + 0.75);
}
// 승리 빵빠레(win.js): 금관 화음 "빠-바-밤 빠바밤~" (톱니파 + 저역 통과, 살짝 비브라토) + 팀파니 쿵 + 심벌 + 박수. draw 면 짧고 낮게
export function fanfare(draw = false) {
  if (!live()) return;
  const t0 = AC.currentTime + 0.02, out = AC.createGain(); out.gain.value = 0.55; out.connect(master);
  const brass = (f, t, d, g = 0.12) => {
    for (const det of [-6, 0, 7]) {
      const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      const v = AC.createOscillator(), vg = AC.createGain(); v.frequency.value = 5.5; vg.gain.value = f * 0.006; v.connect(vg).connect(o.frequency);
      const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.06); lp.Q.value = 1.2;
      const e = AC.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g / 3, t + 0.03); e.gain.setValueAtTime(g / 3, t + d - 0.06); e.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12);
      o.connect(lp).connect(e).connect(out); o.start(t); v.start(t); o.stop(t + d + 0.15); v.stop(t + d + 0.15);
    }
  };
  const chord = (fs, t, d, g) => fs.forEach((f) => brass(f, t, d, g));
  const timp = (t, f = 70) => tn(out, t, f * 1.6, f, 0.5, 0.5);
  if (draw) { chord([392, 494, 587], t0, 0.25, 0.08); chord([349, 440, 523], t0 + 0.3, 0.5, 0.08); timp(t0); return; }
  const C = [523, 659, 784], F = [698, 880, 1047], G = [784, 988, 1175], C2 = [1047, 1319, 1568];
  chord(C, t0, 0.14, 0.1); chord(C, t0 + 0.17, 0.14, 0.1); chord(C, t0 + 0.34, 0.14, 0.1); chord(C, t0 + 0.51, 0.42, 0.11);
  chord(F, t0 + 0.98, 0.32, 0.1); chord(G, t0 + 1.34, 0.32, 0.1); chord(C2, t0 + 1.7, 1.1, 0.12);
  for (const t of [t0, t0 + 0.51, t0 + 1.7]) timp(t, t === t0 + 1.7 ? 55 : 70);
  nz(out, t0 + 1.7, 1.4, 'highpass', 5200, 0.35, 0.6); // 심벌
  for (let i = 0; i < 26; i++) { const t = t0 + 1.9 + Math.random() * 1.6, s = AC.createBufferSource(); s.buffer = noise(); const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100 + Math.random() * 600; const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + 0.1); } // 박수
}
// 볼링: 레인을 굴러가는 낮은 우르릉(dur 초), 핀이 쓰러지는 나무 딸그락 다발(k 0..1 = 쓰러진 핀 비율)
export function bowlRoll(x, y, z, dur = 2.5) {
  if (!live()) return;
  const p = panner(x, y, z, 3, 40, 1), t = AC.currentTime, s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180; f.Q.value = 2; const g = AC.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.15); g.gain.setValueAtTime(0.9, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(p); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
export function pins(x, y, z, k = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 3, 45, 1), t = AC.currentTime, n = 3 + Math.round(k * 14);
  for (let i = 0; i < n; i++) {
    const d = (i / n) * (0.25 + k * 0.45) + Math.random() * 0.06, o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter();
    o.type = 'triangle'; o.frequency.setValueAtTime(700 + Math.random() * 900, t + d); o.frequency.exponentialRampToValueAtTime(260 + Math.random() * 120, t + d + 0.07);
    f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.32 * (0.5 + Math.random() * 0.5), t + d + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.11);
    o.connect(f).connect(g).connect(p); o.start(t + d); o.stop(t + d + 0.12);
  }
  const s = AC.createBufferSource(); s.buffer = noise(); const hf = AC.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 900; const g2 = AC.createGain();
  g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.5 * k + 0.1, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.5 + k * 0.4);
  s.connect(hf).connect(g2).connect(p); s.start(t, Math.random()); s.stop(t + 1);
}

// ── 놀이공원 ──
// 롤러코스터 덜컹·바람: 낮은 노이즈 + 바퀴 덜컹 떨림. set(x,y,z,k) k 0..1 = 세기(속도)
export function rumble() {
  if (!ac()) return null;
  const p = panner(0, 1, 0, 4, 90, 1), s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 1.5;
  const w = AC.createBufferSource(); w.buffer = noise(); w.loop = true; const wf = AC.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 900; wf.Q.value = 0.6; const wg = AC.createGain(); wg.gain.value = 0;
  const g = AC.createGain(), am = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain(); g.gain.value = 0;
  lfo.type = 'square'; lfo.frequency.value = 9; lg.gain.value = 0.35; am.gain.value = 0.65; lfo.connect(lg).connect(am.gain);
  s.connect(f).connect(am).connect(g).connect(p); w.connect(wf).connect(wg).connect(p); s.start(0, Math.random()); w.start(0, Math.random()); lfo.start();
  return {
    set(x, y, z, k) { if (!live()) return; const t = AC.currentTime; setPos(p, x, y, z); g.gain.setTargetAtTime(k * 0.9, t, 0.15); wg.gain.setTargetAtTime(k * k * 0.35, t, 0.2); lfo.frequency.setTargetAtTime(5 + k * 14, t, 0.2); },
    stop() { try { s.stop(); w.stop(); lfo.stop(); p.disconnect(); } catch {} },
  };
}
// 회전목마 오르골: 3박자 왈츠 한 음씩(beat = 몇 번째 박)
const WALTZ = [72, 76, 79, 84, 79, 76, 74, 77, 81, 86, 81, 77, 72, 76, 79, 84, 83, 81, 79, 77, 76, 74, 71, 72];
const BASS = [48, 43, 41, 43, 48, 43, 41, 43];
export function musicBox(x, y, z, beat) {
  if (!live()) return;
  const p = panner(x, y, z, 6, 45, 1.2), t = AC.currentTime, hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const note = (n, v, d, type = 'triangle') => { const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = hz(n); o2.type = 'sine'; o2.frequency.value = hz(n) * 2.01; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); o2.connect(g); g.connect(p); o.start(t); o2.start(t); o.stop(t + d + 0.02); o2.stop(t + d + 0.02); };
  note(WALTZ[beat % WALTZ.length], 0.07, 0.6);
  if (beat % 3 === 0) note(BASS[Math.floor(beat / 3) % BASS.length], 0.09, 0.9, 'sine');
}
// 롤러코스터 LSM 발사: 위로 치솟는 전기 위잉 + 쿵
export function launch(x, y, z, dur = 2.6) {
  if (!live()) return;
  const p = panner(x, y, z, 6, 120, 1), t = AC.currentTime, o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(900, t + dur); o2.frequency.setValueAtTime(140, t); o2.frequency.exponentialRampToValueAtTime(1800, t + dur);
  const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3000, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.15); g.gain.setValueAtTime(0.25, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.4);
  o.connect(f); o2.connect(f); f.connect(g).connect(p); o.start(t); o2.start(t); o.stop(t + dur + 0.5); o2.stop(t + dur + 0.5);
  tn(p, t, 70, 30, 0.4, 0.9); nz(p, t, 0.5, 'lowpass', 500, 0.6);
}
// 후룹라이드 큰 물보라: 낮은 쿵 + 길게 쏟아지는 물소리
export function bigSplash(x, y, z, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 5, 90, 1), t = AC.currentTime; tn(p, t, 80, 35, 0.5, 0.8 * vol);
  const s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2200, t + 0.4); f.frequency.linearRampToValueAtTime(1200, t + 2.2); f.Q.value = 0.6;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * vol, t + 0.04); g.gain.exponentialRampToValueAtTime(0.25 * vol, t + 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
  s.connect(f).connect(g).connect(p); s.start(t, Math.random()); s.stop(t + 2.7);
}
// 사람들 비명(멀리서 들리는 "꺄아"): 높은 톤 여러 개가 흔들림
export function screams(x, y, z, n = 4, vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 6, 120, 1), t = AC.currentTime;
  for (let i = 0; i < n; i++) {
    const o = AC.createOscillator(), g = AC.createGain(), v = AC.createOscillator(), vg = AC.createGain(), f0 = 700 + Math.random() * 600, d = 1.2 + Math.random() * 1.2, t0 = t + Math.random() * 0.4;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * 1.25, t0 + 0.2); o.frequency.linearRampToValueAtTime(f0 * 0.9, t0 + d);
    v.frequency.value = 6 + Math.random() * 3; vg.gain.value = 25; v.connect(vg).connect(o.frequency);
    const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.05 * vol, t0 + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(f).connect(g).connect(p); o.start(t0); v.start(t0); o.stop(t0 + d + 0.05); v.stop(t0 + d + 0.05);
  }
}
// 범퍼카 쿵: 고무 퉁 + 천장 그물 불꽃 지직
export function bump(x, y, z, k = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 2, 50, 1.2), t = AC.currentTime; tn(p, t, 160, 55, 0.22, 0.7 * k, 'triangle'); nz(p, t, 0.12, 'lowpass', 600, 0.5 * k);
  nz(p, t + 0.02, 0.09, 'highpass', 5000, 0.18 * k, 0.7);
}
// 폭죽: 펑(낮은 쿵, 거리만큼 늦게 오는 건 부르는 쪽이 정함) + 지지직 꼬리
export function boom(x, y, z, big = 1, crackle = false) {
  if (!live()) return;
  const p = panner(x, y, z, 30, 900, 0.6), t = AC.currentTime;
  tn(p, t, 110, 32, 0.9, 0.9 * big); nz(p, t, 0.7, 'lowpass', 420, 0.8 * big);
  if (crackle) for (let i = 0; i < 14; i++) nz(p, t + 0.25 + Math.random() * 1.2, 0.03, 'highpass', 3000 + Math.random() * 3000, 0.12 * big, 1);
}
// 폭죽 쏘아 올림: 휘이익
export function whistle(x, y, z) {
  if (!live()) return;
  const p = panner(x, y, z, 20, 600, 0.7), t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(700, t + 1.4);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  o.connect(g).connect(p); o.start(t); o.stop(t + 1.45); nz(p, t, 1.3, 'bandpass', 2500, 0.05, 2);
}
// 귀신의 집: kind = 'scream' 귀신 비명 | 'slam' 문 쾅 | 'creak' 삐걱 | 'heart' 심장 | 'laugh' 낮은 웃음 | 'sting' 깜짝 화음
export function scare(x, y, z, kind = 'sting', vol = 1) {
  if (!live()) return;
  const p = panner(x, y, z, 1.5, 40, 1.2), t = AC.currentTime;
  if (kind === 'slam') { tn(p, t, 90, 35, 0.5, 1.0 * vol); nz(p, t, 0.4, 'lowpass', 900, 1.0 * vol); nz(p, t + 0.02, 0.6, 'bandpass', 300, 0.4 * vol, 3); return; }
  if (kind === 'heart') { for (const d of [0, 0.28, 0.9, 1.18]) tn(p, t + d, 70, 38, 0.18, 0.9 * vol); return; }
  if (kind === 'creak') { const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(120, t); o.frequency.linearRampToValueAtTime(260, t + 0.6); o.frequency.linearRampToValueAtTime(90, t + 1.3); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * vol, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); o.connect(f).connect(g).connect(p); o.start(t); o.stop(t + 1.35); return; }
  if (kind === 'laugh') { for (let i = 0; i < 6; i++) { const t0 = t + i * 0.22; const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(140 - i * 6, t0); o.frequency.exponentialRampToValueAtTime(90, t0 + 0.18); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.2 * vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.19); const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; o.connect(f).connect(g).connect(p); o.start(t0); o.stop(t0 + 0.2); } return; }
  if (kind === 'scream') { const o = AC.createOscillator(), v = AC.createOscillator(), vg = AC.createGain(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(900, t); o.frequency.linearRampToValueAtTime(1500, t + 0.15); o.frequency.exponentialRampToValueAtTime(500, t + 1.1); v.frequency.value = 9; vg.gain.value = 60; v.connect(vg).connect(o.frequency); f.type = 'bandpass'; f.frequency.value = 1600; f.Q.value = 1.5; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1); o.connect(f).connect(g).connect(p); o.start(t); v.start(t); o.stop(t + 1.15); v.stop(t + 1.15); nz(p, t, 0.9, 'bandpass', 2500, 0.25 * vol, 0.8); return; }
  // sting: 날카로운 불협 화음 + 쿵
  for (const f0 of [311, 330, 466, 622]) { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.value = f0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); o.connect(g).connect(p); o.start(t); o.stop(t + 1.25); }
  tn(p, t, 80, 30, 0.5, 0.9 * vol);
}
// 귀신의 집 안 웅웅(낮은 드론): set(k) 0..1 로 크기, 계속 켜 둠
let droneN = null;
export function drone(k) {
  if (!AC || !master) return;
  if (!droneN) { if (k <= 0.001) return; const o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = 55; o2.frequency.value = 55.7; f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(master); o.start(); o2.start(); droneN = g; }
  droneN.gain.setTargetAtTime(0.09 * k, AC.currentTime, 0.4);
}
// 바람(놀이기구 탄 사람, main.js rideFeel 이 매 프레임): k 0..1 = 바람 세기(속도²), fl 0..1 = 펄럭임(속도)
//  높은 쉬익(대역 노이즈, 빠를수록 높고 크게) + 귀를 때리는 낮은 웅웅(저역 노이즈) + 옷·머리카락 펄럭임(저역을 빠른 LFO 로 떨게)
let windN = null;
export function rush(k, fl = k) {
  if (!AC || !master) return;
  if (!windN) {
    if (k <= 0.001) return;
    const mk = (type, f, q) => { const s = AC.createBufferSource(); s.buffer = noise(); s.loop = true; const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(master); s.start(0, Math.random()); return { g, f: b }; };
    const hi = mk('bandpass', 700, 0.5), lo = mk('lowpass', 160, 0.9), fla = mk('bandpass', 260, 1.2);
    const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.type = 'triangle'; lfo.frequency.value = 9; lg.gain.value = 0; lfo.connect(lg).connect(fla.g.gain); lfo.start();
    windN = { hi, lo, fla, lfo, lg };
  }
  const t = AC.currentTime, W = windN;
  W.hi.g.gain.setTargetAtTime(0.32 * k, t, 0.08); W.hi.f.frequency.setTargetAtTime(500 + 1700 * k, t, 0.1);
  W.lo.g.gain.setTargetAtTime(0.5 * k * k, t, 0.1);
  const f2 = fl * fl; W.fla.g.gain.setTargetAtTime(0.12 * f2, t, 0.1); W.lg.gain.setTargetAtTime(0.1 * f2, t, 0.1); W.lfo.frequency.setTargetAtTime(6 + 22 * fl, t, 0.2);
}
// 사우나(spa.js): 샤워 물소리 set(k) 0..1(가까운 켜진 샤워), 드라이기 윙(2초)
let showerN = null;
export function shower(k) {
  if (!AC || !master) return;
  if (!showerN) { if (k <= 0.001) return; const s = AC.createBufferSource(); s.buffer = noise(); s.loop = true; const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800; const f2 = AC.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 4200; f2.gain.value = 6; const g = AC.createGain(); g.gain.value = 0; s.connect(f).connect(f2).connect(g).connect(master); s.start(0, Math.random()); showerN = g; }
  showerN.gain.setTargetAtTime(0.16 * k, AC.currentTime, 0.12);
}
export function dryer(dur = 2) {
  if (!ac()) return;
  const t = AC.currentTime, s = AC.createBufferSource(); s.buffer = noise(); s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.7;
  const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(180, t); o.frequency.linearRampToValueAtTime(240, t + 0.3); const og = AC.createGain(); og.gain.value = 0.04;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.2); g.gain.setValueAtTime(0.22, t + dur - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g); o.connect(og).connect(g); g.connect(master); s.start(t, Math.random()); o.start(t); s.stop(t + dur + 0.05); o.stop(t + dur + 0.05);
}
