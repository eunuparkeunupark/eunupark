'use strict';
/* MIDI: Standard MIDI File export (song or pattern) and import (a new pattern), and Web MIDI keyboard input
   (plays the current channel). One step (a 16th note) = 24 ticks at 96 PPQ. */

const PPQ = 96, TPS = PPQ / 4;

/* ---------- export ---------- */
const vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const str = (s) => [...new TextEncoder().encode(s)];
function midiTrack(events) { // events: [{tick, data:[...] }], sorted inside
  events.sort((a, b) => a.tick - b.tick || a.ord - b.ord);
  const out = []; let last = 0;
  for (const e of events) { out.push(...vlq(e.tick - last), ...e.data); last = e.tick; }
  out.push(0, 0xff, 0x2f, 0);
  return [...str('MTrk'), (out.length >>> 24) & 255, (out.length >>> 16) & 255, (out.length >>> 8) & 255, out.length & 255, ...out];
}
/* Notes per channel: { chId: [{t, len, key, vel}] } for the song (clips unrolled) or one pattern. */
function midiNotes(mode) {
  const by = {};
  const add = (id, n, t, len) => (by[id] || (by[id] = [])).push({ t, len, key: n.key, vel: n.vel ?? 100 });
  if (mode === 'pattern') { const pt = curPat(); for (const id in pt.notes) for (const n of pt.notes[id]) if (!n.mute) add(id, n, n.t, n.len); return by; }
  buildIndex();
  for (const c of P.clips) {
    if (!c.pattern || c.mute || !TRK_ON.has(c.track)) continue;
    const pt = patById(c.pattern); if (!pt) continue;
    const L = patLen(pt), off = c.off || 0;
    for (const id in pt.notes) for (const n of pt.notes[id]) {
      if (n.mute) continue;
      for (let o = -(off % L); o < c.len; o += L) {
        const x = o + n.t; if (x < 0 || x >= c.len) continue;
        add(id, n, c.start + x, Math.min(n.len, c.len - x));
      }
    }
  }
  return by;
}
function midiFile(mode) {
  const by = midiNotes(mode), chans = P.channels.filter((c) => by[c.id] && by[c.id].length);
  if (!chans.length) return null;
  const tempo = Math.round(60000000 / P.bpm);
  const meta = midiTrack([
    { tick: 0, ord: 0, data: [0xff, 0x03, ...vlq(str(P.name).length), ...str(P.name)] },
    { tick: 0, ord: 1, data: [0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] },
    { tick: 0, ord: 2, data: [0xff, 0x58, 4, 4, 2, 24, 8] },
  ]);
  let mc = 0;
  const tracks = chans.map((c) => {
    let ch = 9; // drums (unpitched sample channels) go on MIDI channel 10
    if (c.tonal) { ch = mc % 15; if (ch >= 9) ch++; mc++; }
    const ev = [{ tick: 0, ord: 0, data: [0xff, 0x03, ...vlq(str(c.name).length), ...str(c.name)] }];
    for (const n of by[c.id]) {
      const k = clamp(n.key, 0, 127), v = clamp(Math.round(n.vel), 1, 127);
      ev.push({ tick: Math.round(n.t * TPS), ord: 2, data: [0x90 | ch, k, v] }, { tick: Math.round((n.t + n.len) * TPS), ord: 1, data: [0x80 | ch, k, 0] });
    }
    return midiTrack(ev);
  });
  const n = tracks.length + 1;
  const head = [...str('MThd'), 0, 0, 0, 6, 0, 1, (n >> 8) & 255, n & 255, (PPQ >> 8) & 255, PPQ & 255];
  return new Blob([new Uint8Array([...head, ...meta, ...tracks.flat()])], { type: 'audio/midi' });
}
function exportMidi(mode) {
  const b = midiFile(mode); if (!b) { toast(mode === 'pattern' ? 'This pattern has no notes.' : 'Put a pattern in the playlist first.'); return null; }
  download(b, `${fileSafe(mode === 'pattern' ? curPat().name : P.name)}.mid`);
  toast('Downloaded MIDI.');
  return b;
}

/* ---------- import ---------- */
function parseMidi(buf) {
  const d = new DataView(buf); let p = 0;
  const u32 = () => { const v = d.getUint32(p); p += 4; return v; }, u16 = () => { const v = d.getUint16(p); p += 2; return v; }, u8 = () => d.getUint8(p++);
  const tag = () => String.fromCharCode(u8(), u8(), u8(), u8());
  if (tag() !== 'MThd') return null;
  const hl = u32(); u16(); const nt = u16(), div = u16(); p = 8 + hl;
  if (div & 0x8000) return null; // SMPTE time is not supported
  const tracks = [];
  for (let t = 0; t < nt && p + 8 <= d.byteLength; t++) {
    const id = tag(), len = u32(), end = Math.min(d.byteLength, p + len);
    if (id !== 'MTrk') { p = end; continue; }
    const tr = { name: '', notes: [], prog: {} }, open = new Map(); let tick = 0, run = 0;
    const vl = () => { let v = 0, b; do { b = u8(); v = (v << 7) | (b & 0x7f); } while (b & 0x80 && p < end); return v; };
    while (p < end) {
      tick += vl();
      let st = d.getUint8(p);
      if (st & 0x80) { p++; if (st < 0xf0) run = st; } else st = run;
      if (st === 0xff) { const ty = u8(), l = vl(); if (ty === 0x03 && !tr.name) tr.name = new TextDecoder().decode(new Uint8Array(buf, p, l)); p += l; continue; }
      if (st === 0xf0 || st === 0xf7) { p += vl(); continue; }
      const hi = st & 0xf0, ch = st & 0x0f;
      if (hi === 0xc0) { tr.prog[ch] = u8(); continue; }
      if (hi === 0xd0) { u8(); continue; }
      const a = u8(), b = u8();
      if (hi === 0x90 && b > 0) { const k = ch * 128 + a; if (!open.has(k)) open.set(k, []); open.get(k).push({ t: tick, vel: b }); }
      else if (hi === 0x80 || (hi === 0x90 && b === 0)) { const q = open.get(ch * 128 + a); const o = q && q.shift(); if (o) tr.notes.push({ ch, key: a, t: o.t, end: tick, vel: o.vel }); }
    }
    for (const [k, q] of open) for (const o of q) tr.notes.push({ ch: Math.floor(k / 128), key: k % 128, t: o.t, end: o.t + div, vel: o.vel });
    tracks.push(tr); p = end;
  }
  return { div, tracks };
}
/* General MIDI program → the nearest preset (js/presets.js). Each row: first program, last program, preset. */
const GM = [[0, 1, 'piano.studio-grand'], [2, 3, 'piano.saloon'], [4, 4, 'epiano.warm-tines'], [5, 5, 'epiano.ballad-digital'], [6, 7, 'synth.garage-organ'], [8, 9, 'orch.glockenspiel'], [10, 10, 'orch.music-box'], [11, 13, 'orch.marimba'], [14, 15, 'synth.ice-bell'],
  [16, 16, 'organ.soul-drawbars'], [17, 17, 'organ.jazz-percussion'], [18, 18, 'organ.rock-growl'], [19, 20, 'organ.church-pipes'], [21, 23, 'organ.soul-drawbars'], [24, 25, 'guitar.steel-strings'], [26, 28, 'guitar.clean-electric'], [29, 30, 'guitar.crunch-amp'], [31, 31, 'guitar.clean-electric'],
  [32, 32, 'bass.upright-bass'], [33, 35, 'bass.finger-bass'], [36, 37, 'bass.bright-slap'], [38, 39, 'synth.rubber-bass'], [40, 40, 'strings.solo-violin'], [41, 43, 'strings.full-section'], [44, 44, 'strings.horror-tremolo'], [45, 45, 'strings.pizz-room'], [46, 46, 'orch.orchestra-harp'], [47, 51, 'strings.full-section'], [52, 54, 'choir.ah-choir'],
  [56, 56, 'brass.solo-trumpet'], [57, 59, 'brass.big-section'], [60, 60, 'brass.heroic-horns'], [61, 61, 'brass.big-section'], [62, 63, 'synth.eighties-brass'], [64, 71, 'brass.solo-trumpet'], [72, 79, 'orch.concert-flute'], [80, 80, 'synth.grime-square'], [81, 87, 'synth.arena-saw'], [88, 95, 'synth.warm-dawn'], [96, 103, 'synth.space-dust'], [112, 113, 'synth.ice-bell']];
function gmPreset(prog, drum) { const r = drum ? [0, 0, 'synth.punch-808'] : GM.find(([a, b]) => prog >= a && prog <= b); return presetById(r ? r[2] : 'piano.studio-grand'); }
async function importMidiFile(f) {
  let m = null;
  try { m = parseMidi(await f.arrayBuffer()); } catch (e) { console.error(e); }
  if (!m) { toast(`${f.name} isn’t a MIDI file EP Music can read.`); return; }
  const spt = m.div / 4; // ticks per step
  const groups = new Map(); // track+channel -> { name, preset, notes }
  m.tracks.forEach((tr, ti) => {
    for (const n of tr.notes) {
      const id = `${ti}:${n.ch}`;
      if (!groups.has(id)) groups.set(id, { name: tr.name.trim() || (n.ch === 9 ? 'Drums' : `MIDI ${groups.size + 1}`), preset: gmPreset(tr.prog[n.ch], n.ch === 9), notes: [] });
      groups.get(id).notes.push(n);
    }
  });
  const list = [...groups.values()].filter((g) => g.notes.length);
  if (!list.length) { toast('That MIDI file has no notes.'); return; }
  edit(() => {
    const pt = { id: uid(), name: uniqueName(baseName(f.name).slice(0, 40) || 'MIDI', P.patterns), color: PALETTE[(P.patterns.length + 3) % PALETTE.length], notes: {} };
    for (const g of list) {
      const c = plugChan(g.preset.plugin, uniqueName(g.name.slice(0, 40), P.channels), PALETTE[P.channels.length % PALETTE.length]); c.plugin = withPreset(g.preset);
      P.channels.push(c);
      pt.notes[c.id] = g.notes.map((n) => ({ t: Math.max(0, tk(n.t / spt)), len: Math.max(0.125, tk((n.end - n.t) / spt)), key: clamp(n.key, 0, 127), vel: clamp(n.vel, 1, 127) }));
    }
    P.patterns.push(pt); S.pat = pt.id; S.ch = P.channels[P.channels.length - list.length].id; S.sel.clear();
  });
  IDX = null;
  toast(`Imported ${f.name} as a new pattern (${list.length} instrument${list.length > 1 ? 's' : ''}).`);
}
const isMidiName = (n) => /\.midi?$/i.test(n || '');

/* ---------- Web MIDI keyboard ---------- */
const MIDIIN = { access: null, held: new Map() };
const midiSupported = () => !!navigator.requestMIDIAccess;
async function setMidiInput(on) {
  UI.midi = !!on; saveUI();
  if (!on) { if (MIDIIN.access) for (const i of MIDIIN.access.inputs.values()) i.onmidimessage = null; return true; }
  try { MIDIIN.access = MIDIIN.access || await navigator.requestMIDIAccess(); } catch (e) { console.error(e); UI.midi = false; saveUI(); toast('MIDI access was blocked.'); return false; }
  const hook = () => { for (const i of MIDIIN.access.inputs.values()) i.onmidimessage = UI.midi ? midiMsg : null; };
  hook(); MIDIIN.access.onstatechange = hook;
  const n = MIDIIN.access.inputs.size;
  toast(n ? `MIDI keyboard on (${n} device${n > 1 ? 's' : ''}).` : 'MIDI on. Connect a keyboard.');
  return true;
}
function midiMsg(e) {
  if (!P || $('#editor').hidden) return;
  const [st, a, b] = e.data, hi = st & 0xf0;
  if (hi === 0x90 && b > 0) midiOn(a, b);
  else if (hi === 0x80 || (hi === 0x90 && b === 0)) midiOff(a);
}
/* A note that sounds while a key is held: MIDI keyboard, computer keyboard, the keys next to the notes. */
function midiOn(key, vel) {
  const ch = curCh(); if (!ch) return;
  midiOff(key); if (ch.plugin && plugParams(ch).mono) for (const k of [...MIDIIN.held.keys()]) midiOff(k);
  const ctx = actx(); if (ch.sample) loadSample(ch.sample.key);
  const g = ctx.createGain(); g.connect(chanIn(ctx, AU.master, ch));
  voice(ctx, g, ch, { key, vel }, ctx.currentTime + 0.005, 8);
  notePlayed(key, vel); MIDIIN.held.set(key, { g, rel: ch.plugin ? clamp((+plugParams(ch).release || 0.18) / 3, 0.02, 0.8) : ch.tonal ? 0.05 : 0 }); litKey(key, true);
}
function midiOff(key) {
  const h = MIDIIN.held.get(key); if (!h) return;
  MIDIIN.held.delete(key); dimKey(key); noteLet(key);
  if (h.rel) h.g.gain.setTargetAtTime(0, h.g.context.currentTime, h.rel); // a drum rings out, everything else fades the way the instrument lets go
  setTimeout(() => h.g.disconnect(), h.rel ? 500 + h.rel * 7000 : 6000);
}
