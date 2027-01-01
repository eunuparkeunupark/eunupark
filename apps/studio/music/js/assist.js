'use strict';
/* AI chat (studio-ai.js): what the AI can do in a song. Tool names and inputs match api/_lib/assist-tools.js. */
(() => {
  const { bad, num, str, arr } = stAI;
  const st = stAI.stepper({ snap, push: pushUndo, undo: () => undoS, redo: () => redoS, changed, run: undo });
  const step = (fn) => st.step(() => { const r = fn(); IDX = null; return r; });
  const find = (list, v) => { const q = str(v).trim(); return q ? list.find((x) => x.id === q) || list.find((x) => x.name === q) || list.find((x) => x.name.toLowerCase() === q.toLowerCase()) : null; };
  const chOf = (v) => find(P.channels, v) || bad(`No channel "${str(v, 60)}". Channels: ${P.channels.map((c) => c.name).join(', ') || 'none'}.`);
  const patOf = (v) => (v == null || v === '' ? curPat() : find(P.patterns, v) || bad(`No pattern "${str(v, 60)}". Patterns: ${P.patterns.map((p) => p.name).join(', ')}.`));
  const freeName = (name, list) => { const have = new Set(list.map((x) => x.name)); let n = name; for (let i = 2; have.has(n); i++) n = `${name} ${i}`; return n; };
  const color = (list) => PALETTE[list.length % PALETTE.length];
  const newPat = (name, notes = {}) => { const p = { id: uid(), name: freeName(name, P.patterns), color: color(P.patterns), notes }; P.patterns.push(p); return p; };

  /* sounds from find_sounds: id → saved sample { key, name } */
  async function sampleOf(id) {
    if (!FP.ready) await refreshLib();
    const en = FP.lib.find((x) => x.id === id && x.kind === 'audio') || bad('No such sound. Use an id from find_sounds.');
    if (en.key) return (await loadSample(en.key)) ? { key: en.key, name: en.name } : bad('That sound could not be loaded.');
    let f; try { f = await en.handle.getFile(); } catch (e) { console.warn(e); bad('That sound could not be loaded.'); }
    return (await saveSampleFile(f)) || bad('That sound could not be read.');
  }
  const instOf = (v) => { const q = str(v).toLowerCase(); return Object.keys(PLUGINS).find((k) => k === q || PLUGINS[k].name.toLowerCase() === q) || bad(`No such instrument. Instruments: ${Object.keys(PLUGINS).join(', ')}.`); };
  /* what a tool call asks for: a preset (id or name, optionally of one instrument), or an instrument's own first preset */
  const soundOf = (i) => {
    const q = str(i.preset, 80).trim().toLowerCase(), only = i.instrument ? instOf(i.instrument) : null; if (!q) return only;
    return allPresets(only).find((x) => x.id.toLowerCase() === q) || allPresets(only).find((x) => x.name.toLowerCase() === q) || bad('No such preset. Use an id from "presets" in the catalog.');
  };
  const setSound = (c, inst, smp) => {
    if (inst) { c.plugin = typeof inst === 'string' ? newPlugin(inst) : withPreset(inst); c.sample = null; c.drum = null; c.tonal = true; }
    if (smp) { c.sample = smp; if (c.plugin) { c.plugin = null; c.tonal = false; } if (!c.drum) c.drum = sampleChan(smp).drum; }
  };

  /* lines that turn a knob: the tool's names for the knobs, and points as [step of the song, value in the knob's units] */
  const KNOB = { vol: 'volume', pan: 'pan', rev: 'reverb', lo: 'eq_low', mid: 'eq_mid', hi: 'eq_high', filter: 'filter' };
  const autoRead = (c) => { const d = autoDef(c.auto); return d ? c.pts.slice(0, 200).map(([t, f]) => { const v = knobAt(d.x, f); return [tk(c.start - (c.off || 0) + t), c.auto.fx && c.auto.k === 'cut' ? Math.round(LF(v)) : +v.toFixed(1)]; }) : []; };

  const state = (lite) => ({
    name: P.name, bpm: P.bpm, swing: P.swing, master_volume: P.master.vol,
    open_pattern: curPat().id, open_channel: curCh()?.id || null,
    channels: P.channels.map((c) => ({ id: c.id, name: c.name, ...(c.plugin ? { instrument: c.plugin.id, ...(c.plugin.preset && { preset: c.plugin.preset.id }) } : { sound: c.sample ? c.sample.name : null }), volume: c.vol, ...(c.pan && { pan: c.pan }), ...(c.rev && { reverb: c.rev }), ...(c.mute && { mute: true }), ...(c.solo && { solo: true }), ...((c.eq.lo || c.eq.mid || c.eq.hi) && { eq: [c.eq.lo, c.eq.mid, c.eq.hi] }) })),
    patterns: P.patterns.map((p) => ({ id: p.id, name: p.name, length: patLen(p), notes: Object.fromEntries(P.channels.filter((c) => (p.notes[c.id] || []).length).map((c) => {
      const ns = [...p.notes[c.id]].sort((a, b) => a.t - b.t || a.key - b.key);
      return [c.id, lite && p.id !== curPat().id ? `${ns.length} notes` : ns.slice(0, 1500).map((n) => [n.t, n.len, n.key, n.vel ?? 100, ...(n.mute ? [1] : [])])];
    })) })),
    tracks: P.tracks.map((t, i) => ({ track: i + 1, name: t.name, ...(t.mute && { mute: true }) })),
    playlist: P.clips.slice(0, lite ? 150 : 600).map((c) => ({ id: c.id, ...(c.auto ? { automation: c.auto.ch === 'master' ? 'master' : c.auto.ch, knob: KNOB[c.auto.fx ? (c.auto.k === 'cut' ? 'filter' : '') : c.auto.k] || c.auto.k, points: autoRead(c) } : c.audio ? { sound_of_channel: c.audio } : { pattern: c.pattern }), track: trackNo(c), start: c.start, length: c.len, ...(c.off && { offset: c.off }), ...(c.mute && { mute: true }) })),
  });
  const trackNo = (c) => P.tracks.findIndex((t) => t.id === c.track) + 1;

  const run = {
    get_project: () => state(false),
    set_notes(i) {
      const ch = chOf(i.channel), given = str(i.pattern, 60).trim(), old = given ? find(P.patterns, given) : curPat();
      const from = Math.round(num(i.from, 0, 1e5, 0)), to = Math.round(num(i.to, 0, 1e5, 1e6));
      const ns = arr(i.notes, 4000).map((n) => (Array.isArray(n) ? n : n && typeof n === 'object' ? [n.start, n.length, n.midi, n.velocity] : []))
        .map(([t, l, k, v, m]) => ({ ...(m === 1 && { mute: true }), t: tk(num(t, -1, 4095, -1)), len: Math.max(0.125, tk(num(l, 0.125, 1024, 1))), key: Math.round(num(k, 0, 127, 60)), vel: Math.round(num(v, 1, 127, 100)) })).filter((n) => n.t >= 0);
      let p;
      step(() => {
        p = old || newPat(given); S.sel.clear();
        const keep = (p.notes[ch.id] || []).filter((n) => i.mode === 'add' || n.t < from || n.t >= to);
        const had = new Set(keep.map((n) => `${n.t}|${n.key}`)); // the same key twice at one step only makes it louder
        p.notes[ch.id] = [...keep, ...ns.filter((n) => { const k = `${n.t}|${n.key}`; return !had.has(k) && had.add(k); })];
        S.pat = p.id; S.ch = ch.id;
      });
      PR.scrolled = false; if (UI.tab === 'mixer') { UI.tab = 'piano'; saveUI(); } renderPiano();
      return { pattern: p.id, notes: p.notes[ch.id].length, pattern_length: patLen(p), ...(!ch.plugin && !ch.sample && { warning: 'This channel has no sound yet, so it is silent. Give it one with set_channel.' }) };
    },
    transform_notes(i) {
      const ch = chOf(i.channel), p = patOf(i.pattern), id = { strum: 'strum', arpeggiate: 'arp', articulate: 'artic', quantize: 'quant', chop: 'chop', flam: 'flam', randomize: 'random' }[i.tool] || bad('No such tool.');
      const from = num(i.from, 0, 1e5, 0), to = num(i.to, 0, 1e5, 1e6), all = p.notes[ch.id] || [], use = all.filter((n) => n.t >= from && n.t < to); if (!use.length) bad('There are no notes there.');
      const w = NWIN[id], o = Object.fromEntries(w.params().map((d) => [d.key, d.def])), a = i.amount == null ? null : num(i.amount, 0, 400, 0), g = i.grid == null ? 0 : num(i.grid, 0.25, 16, 1), d = str(i.direction);
      if (g && 'time' in o && id !== 'strum' && id !== 'flam') o.time = g;
      if (a != null) { if (id === 'strum') o.time = Math.min(400, a * 100); else if (id === 'flam') o.time = clamp(a * 100, 4, 100); else if (id === 'artic') o.len = clamp(a, 5, 150); else if (id === 'quant') o.amt = Math.min(100, a); else if (id === 'random') o.vel = Math.min(100, a); }
      if (id === 'arp' && ARPS.some(([x]) => x === d)) o.mode = d; if (id === 'strum' && d) o.dir = d === 'down' ? 'down' : d === 'alternate' ? 'alt' : 'up';
      const out = w.run(use.map((n) => ({ ...n, vel: n.vel ?? 100 })).sort((x, y) => x.t - y.t || x.key - y.key), o).slice(0, 4000);
      step(() => { p.notes[ch.id] = [...all.filter((n) => !use.includes(n)), ...out]; S.pat = p.id; S.ch = ch.id; S.sel.clear(); });
      return { pattern: p.id, notes: p.notes[ch.id].length };
    },
    async add_channel(i) {
      const smp = i.sound_id ? await sampleOf(i.sound_id) : null, inst = smp ? null : soundOf(i) || 'piano';
      const name = freeName(str(i.name, 40).trim() || (smp ? baseName(smp.name) : inst.name || PLUGINS[inst].name), P.channels); let c;
      step(() => { c = chan(name, color(P.channels)); setSound(c, inst, smp); P.channels.push(c); S.ch = c.id; S.sel.clear(); });
      return { channel: c.id, name };
    },
    async find_sounds(i) {
      if (!FP.ready) await refreshLib();
      const words = str(i.query).toLowerCase().split(/\s+/).filter(Boolean), cat = str(i.category), all = FP.lib.filter((e) => e.kind === 'audio' && (!cat || (e.cat === HERE ? soundCat(e.name) : e.cat) === cat));
      const hit = words.length ? all.filter((e) => words.every((w) => e.name.toLowerCase().includes(w))) : all, max = Math.round(num(i.limit, 1, 60, 25));
      // spread over the whole list instead of only its first names
      const pick = hit.length <= max ? hit : Array.from({ length: max }, (_, k) => hit[Math.floor(k * hit.length / max)]);
      return { found: hit.length, sounds: pick.map((e) => ({ id: e.id, name: e.name })), ...(!FP.lib.length && { note: 'There are no sound files here yet.' }) };
    },
    async set_channel(i) {
      const c = chOf(i.channel), smp = i.sound_id ? await sampleOf(i.sound_id) : null, inst = smp ? null : soundOf(i);
      if (i.delete === true) {
        step(() => { P.channels = P.channels.filter((x) => x !== c); for (const p of P.patterns) delete p.notes[c.id]; P.clips = P.clips.filter((x) => x.audio !== c.id); S.sel.clear(); });
        syncMixer(); return { deleted: c.name };
      }
      step(() => {
        if (str(i.name).trim()) c.name = str(i.name, 40).trim();
        c.vol = Math.round(num(i.volume, 0, 100, c.vol)); c.pan = Math.round(num(i.pan, -100, 100, c.pan)); c.rev = Math.round(num(i.reverb, 0, 100, c.rev));
        c.eq = { ...c.eq, lo: num(i.eq_low, -12, 12, c.eq.lo), mid: num(i.eq_mid, -12, 12, c.eq.mid), hi: num(i.eq_high, -12, 12, c.eq.hi) };
        if (typeof i.mute === 'boolean') c.mute = i.mute; if (typeof i.solo === 'boolean') c.solo = i.solo;
        setSound(c, inst, smp);
      });
      syncMixer(); return { ok: true };
    },
    edit_patterns(i) {
      const copy = arr(i.copy, 50).map((x) => [patOf(x && x.pattern), str(x && x.name, 60).trim()]), ren = arr(i.rename, 100).map((x) => [patOf(x && x.pattern), str(x && x.name, 60).trim()]), del = arr(i.delete, 100).map((v) => (v ? patOf(v) : bad('Name the pattern to delete.')));
      const made = [];
      step(() => {
        for (const [p, name] of copy) { const n = newPat(name || p.name, JSON.parse(JSON.stringify(p.notes))); made.push({ id: n.id, name: n.name }); S.pat = n.id; }
        for (const [p, name] of ren) if (name) p.name = name;
        for (const p of del) { P.patterns = P.patterns.filter((x) => x !== p); P.clips = P.clips.filter((c) => c.pattern !== p.id); }
        if (!P.patterns.length) newPat('Pattern 1'); S.sel.clear();
      });
      return { made, patterns: P.patterns.map((p) => p.name) };
    },
    edit_playlist(i) {
      const put = arr(i.place, 600).map((x) => { const p = patOf(x && x.pattern || bad('Every clip needs a pattern.')); return { p, track: Math.round(num(x.track, 1, 60, 1)), start: tk(num(x.start, 0, 16000, 0)), len: Math.max(0.25, tk(num(x.length, 0.25, 4096, patLen(p)))), ...(x.offset > 0 && { off: tk(num(x.offset, 0, 4096, 0)) }) }; });
      const rm = new Set(arr(i.remove, 2000).map((v) => str(v))), before = P.clips.length; let gone = 0;
      step(() => {
        P.clips = i.clear === true ? [] : P.clips.filter((c) => !rm.has(c.id)); gone = before - P.clips.length;
        if (put.length) ensureTracks(Math.max(...put.map((x) => x.track)));
        for (const x of put) P.clips.push({ id: uid(), track: P.tracks[x.track - 1].id, pattern: x.p.id, start: x.start, len: x.len, ...(x.off && { off: x.off }) });
        S.clips = new Set(); S.clip = null;
      });
      restartIfPlaying(); return { placed: put.length, removed: gone, song_length: songEnd() };
    },
    automate(i) {
      const m = str(i.channel).trim().toLowerCase() === 'master', c = m ? null : chOf(i.channel), ch = m ? 'master' : c.id, k = Object.keys(KNOB).find((x) => KNOB[x] === i.knob) || bad('No such knob.');
      if (m && k !== 'vol' && k !== 'filter') bad('The master has only volume and filter.');
      const pts = arr(i.points, 1000).filter((q) => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])).map((q) => [tk(num(q[0], 0, 16000, 0)), +q[1]]).sort((a, b) => a[0] - b[0]);
      if (!pts.length && i.delete !== true) bad('Give points as [step, value], or delete: true.');
      let id = null, gone = 0;
      step(() => {
        let slot = k === 'filter' ? fxList(ch).find((x) => x.type === 'filter') : null;
        if (k === 'filter' && !slot && pts.length) { if (fxList(ch).length >= FX_MAX) bad('This channel has no free effect slot.'); slot = newFx('filter'); fxList(ch).push(slot); }
        if (slot && !slot.id) slot.id = uid();
        const a = k === 'filter' ? (slot ? { ch, k: 'cut', fx: slot.id } : null) : { ch, k }; if (!a) return;
        const n = P.clips.length; P.clips = P.clips.filter((x) => !x.auto || autoKey(x.auto) !== autoKey(a)); gone = n - P.clips.length; if (!pts.length) return;
        const d = autoDef(a), start = pts[0][0], len = Math.max(0.25, tk(pts.at(-1)[0] - start)), busy = new Set(P.clips.map((x) => x.track)), last = P.tracks.reduce((q, t, j) => (busy.has(t.id) ? j : q), -1);
        ensureTracks(last + 2); const t = P.tracks[last + 1]; if (/^Track \d+$/.test(t.name)) t.name = uniqueName(d.name.slice(0, 40), P.tracks);
        P.clips.push({ id: id = uid(), track: t.id, start, len, off: 0, auto: a, pts: pts.map(([s, v]) => [tk(s - start), knob01(d.x, k === 'filter' ? hzX(clamp(v, 20, 20000)) : v)]) });
      });
      syncMixer(); restartIfPlaying(); return { clip: id, ...(gone && { replaced: gone }) };
    },
    set_song(i) {
      const was = PB.on; if (was) stop();
      step(() => { P.bpm = Math.round(num(i.bpm, 40, 300, P.bpm)); P.swing = Math.round(num(i.swing, 0, 100, P.swing)); P.master.vol = Math.round(num(i.master_volume, 0, 100, P.master.vol)); });
      syncMixer(); if (was) play(); return { bpm: P.bpm, swing: P.swing };
    },
    async play(i) {
      stop(); if (i.what === 'stop') return { ok: true };
      if (i.pattern) { S.pat = patOf(i.pattern).id; S.sel.clear(); renderAll(); }
      PB.cursor = 0; setMode(i.what === 'song' ? 'song' : 'pattern'); await play(); return { playing: PB.pm };
    },
  };

  stAI.init({
    app: 'music', hint: 'Write a melody in A major', auth: window.__musicAuth, project: () => (P ? P.id : null), state,
    catalog: () => ({ instruments: Object.entries(PLUGINS).map(([id, p]) => ({ id, name: p.name, about: p.desc })), presets: Object.fromEntries(PLUGIN_ORDER.map((id) => [id, allPresets(id).map((x) => `${x.id}${x.mine ? ` “${x.name}”, saved by the person` : ''} (${x.cat}: ${x.tags.join(', ')})`)])) }),
    run, begin: st.begin, undo: st.undo,
    doing: { set_notes: 'Writing notes…', add_channel: 'Adding a channel…', find_sounds: 'Looking for sounds…', set_channel: 'Setting the sound…', edit_patterns: 'Editing patterns…', edit_playlist: 'Arranging…', automate: 'Drawing automation…', set_song: 'Setting the song…' },
  });
})();
