// 콘서트 비트 목록. 파일은 data/beats/<id>.mp3 로 넣는다(없으면 그 BPM 의 간단한 합성 드럼으로 대신).
// key: 오토튠이 맞출 스케일(예: 'C minor', 'F# major'). null 이면 반음 전체.
// bpm 은 화면에 보이지 않는다(파일을 못 받았을 때 쓰는 합성 드럼 빠르기)
export const BEATS = [
  { id: 'someday', name: 'Someday', genre: 'R&B', bpm: 70, key: null },
  { id: 'call-me', name: 'Call Me', genre: 'Trap', bpm: 140, key: null },
  { id: 'shake', name: 'Shake your A55', genre: 'R&B', bpm: 70, key: null },
  { id: 'story', name: 'Story', genre: 'Trap', bpm: 140, key: null },
  { id: 'not-same', name: 'You will not be same', genre: 'Trap', bpm: 140, key: 'F major' },
  { id: 'next-time', name: 'Next time', genre: 'Plugnb + Rage', bpm: 130, key: null },
  { id: 'jaydes', name: 'Jaydes', genre: 'Plugnb', bpm: 140, key: null },
  { id: 'sacry', name: 'SacryShit', genre: 'Dark Trap', bpm: 140, key: null },
  { id: 'ten-dollars', name: '10$', genre: 'Trap', bpm: 140, key: null },
  { id: '4bass', name: '4Bass', genre: 'Trap', bpm: 140, key: null },
  { id: 'drrdrr', name: 'DRRDRR', genre: 'Rage', bpm: 140, key: null },
  { id: 'ower', name: 'Ower', genre: 'Trap', bpm: 140, key: null },
  { id: 'icannottalknomore', name: 'Icannottalknomore', genre: 'Trap', bpm: 140, key: null },
  { id: 'omfg', name: 'OMFG', genre: 'Trap, Jerk', bpm: 140, key: null },
  { id: 'cold-dream', name: 'Cold Dream', genre: 'Trap', bpm: 140, key: null },
  { id: 'weh', name: 'Weh', genre: 'House, Jersey club', bpm: 120, key: null },
];
export const beatById = (id) => BEATS.find((b) => b.id === id) || null;

const NOTES = { c: 0, 'c#': 1, db: 1, d: 2, 'd#': 3, eb: 3, e: 4, f: 5, 'f#': 6, gb: 6, g: 7, 'g#': 8, ab: 8, a: 9, 'a#': 10, bb: 10, b: 11 };
// 'C minor' → [0,2,3,5,7,8,10]. 모르면 반음 12개
export function scaleOf(key) {
  const m = /^\s*([a-g](?:#|b)?)\s*(major|minor|maj|min|m)?\s*$/i.exec(key || '');
  if (!m) return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const root = NOTES[m[1].toLowerCase()], minor = /^(minor|min|m)$/i.test(m[2] || '');
  return (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((v) => (v + root) % 12);
}

// 'F major' → { root: 5, minor: false }, 모르면 null(Chromatic)
export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function parseKey(key) {
  const m = /^\s*([a-g](?:#|b)?)\s*(major|minor|maj|min|m)?\s*$/i.exec(key || '');
  return m ? { root: NOTES[m[1].toLowerCase()], minor: /^(minor|min|m)$/i.test(m[2] || '') } : null;
}
export const keyName = (k) => (k ? `${NOTE_NAMES[k.root]} ${k.minor ? 'minor' : 'major'}` : null);

const cache = new Map(); // id → Promise<AudioBuffer>
export function loadBeat(ctx, beat) {
  if (!cache.has(beat.id)) {
    cache.set(beat.id, (async () => {
      try {
        const r = await fetch(new URL(`../data/beats/${beat.id}.mp3`, import.meta.url).href);
        if (r.ok && /audio|octet/.test(r.headers.get('content-type') || 'audio')) return await ctx.decodeAudioData(await r.arrayBuffer());
      } catch {}
      return synth(ctx.sampleRate, beat);
    })());
  }
  return cache.get(beat.id);
}

// 대신 쓰는 비트(1:32): 킥·스네어(클랩)·하이햇·808, 장르마다 조금 다른 무늬. 4마디만 만들어 1:32 로 이어 붙인다
async function synth(sr, beat) {
  const LEN = 92, bpm = beat.bpm < 60 ? beat.bpm * 2 : beat.bpm, sx = 60 / bpm / 4; // 16분음표 길이
  const LOOP = sx * 16 * 4, oc = new OfflineAudioContext(2, Math.ceil(sr * (LOOP + 0.5)), sr);
  const bus = oc.createDynamicsCompressor(); bus.connect(oc.destination);
  const nb = oc.createBuffer(1, sr, sr), nd = nb.getChannelData(0); for (let i = 0; i < sr; i++) nd[i] = Math.random() * 2 - 1;
  const g = (t, v, a, d) => { const x = oc.createGain(); x.gain.setValueAtTime(0.0001, t); x.gain.exponentialRampToValueAtTime(v, t + a); x.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return x; };
  const kick = (t) => { const o = oc.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); o.connect(g(t, 0.9, 0.003, 0.3)).connect(bus); o.start(t); o.stop(t + 0.35); };
  const noise = (t, type, f, v, d) => { const s = oc.createBufferSource(); s.buffer = nb; const fl = oc.createBiquadFilter(); fl.type = type; fl.frequency.value = f; s.connect(fl).connect(g(t, v, 0.002, d)).connect(bus); s.start(t); s.stop(t + d + 0.05); };
  const snare = (t) => { noise(t, 'bandpass', 1800, 0.5, 0.16); const o = oc.createOscillator(); o.frequency.value = 190; o.connect(g(t, 0.25, 0.002, 0.08)).connect(bus); o.start(t); o.stop(t + 0.12); };
  const hat = (t, v = 0.12) => noise(t, 'highpass', 8000, v, 0.04);
  const bass = (t, hz, d) => { const o = oc.createOscillator(); o.frequency.value = hz; const sh = oc.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.5); } sh.curve = c; o.connect(sh).connect(g(t, 0.45, 0.005, d)).connect(bus); o.start(t); o.stop(t + d + 0.05); };
  // 무늬(16칸): k 킥, s 스네어, 하이햇은 장르마다
  const P = {
    RAGE: { k: [0, 3, 6, 10, 11], s: [8], hat: 2, roll: true, bass: [36, 36, 39, 34] },
    'UK Drill': { k: [0, 7, 10], s: [6, 14], hat: 3, roll: false, bass: [37, 37, 40, 35] },
    Trap: { k: [0, 7, 10, 11], s: [8], hat: 2, roll: true, bass: [33, 33, 36, 31] },
    'R&B': { k: [0, 6, 9], s: [8], hat: 4, roll: false, bass: [41, 38, 36, 38] },
  }[beat.genre] || { k: [0, 8], s: [4, 12], hat: 2, roll: false, bass: [36, 36, 36, 36] };
  for (let b = 0; b < 4; b++) {
    const t0 = b * sx * 16, intro = false;
    for (let i = 0; i < 16; i++) {
      const t = t0 + i * sx;
      if (!intro && P.k.includes(i)) kick(t);
      if (!intro && P.s.includes(i)) snare(t);
      if (i % P.hat === 0) hat(t, i % 4 ? 0.08 : 0.13);
      if (P.roll && b % 2 && i >= 12) { hat(t + sx / 3, 0.06); hat(t + (2 * sx) / 3, 0.06); }
    }
    if (!intro) { const m = P.bass[b % 4]; bass(t0, 440 * 2 ** ((m - 69) / 12), sx * 6); }
  }
  const one = await oc.startRendering(), n = Math.round(sr * LOOP), total = Math.ceil(sr * LEN);
  const outB = new AudioBuffer({ numberOfChannels: 2, length: total, sampleRate: sr });
  for (let c = 0; c < 2; c++) {
    const src = one.getChannelData(c), dst = outB.getChannelData(c), tail = src.length - n;
    for (let i = 0; i < total; i++) { const k = i % n; dst[i] = src[k] + (i >= n && k < tail ? src[n + k] : 0); } // 마디 끝 울림을 다음 반복에 얹는다
  }
  return outB;
}
