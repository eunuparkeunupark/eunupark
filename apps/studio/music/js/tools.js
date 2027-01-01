'use strict';
/* Channel and pattern tools (FL-style): delete / clone / mute / reorder channels, pattern menu,
   and melody files (.epmn): copy or download a pattern or one instrument's notes, then drop the file back in. */

/* ---------- channels ---------- */
function deleteChannel(id) {
  const i = P.channels.findIndex((c) => c.id === id); if (i < 0) return;
  edit(() => {
    P.channels.splice(i, 1);
    for (const pt of P.patterns) delete pt.notes[id];
    P.clips = P.clips.filter((c) => c.audio !== id);
    S.ch = (P.channels[i] || P.channels[i - 1] || {}).id || null; S.sel.clear();
  });
}
function uniqueName(base, list) {
  const names = new Set(list.map((x) => x.name)); if (!names.has(base)) return base;
  const stem = base.replace(/ \d+$/, ''); for (let n = 2; ; n++) if (!names.has(`${stem} ${n}`)) return `${stem} ${n}`;
}
/* The same instrument once more, without notes (as in FL). */
function cloneChannel(id) {
  const i = P.channels.findIndex((c) => c.id === id); if (i < 0) return;
  edit(() => {
    const c = JSON.parse(JSON.stringify(P.channels[i])); c.id = uid(); c.name = uniqueName(c.name, P.channels);
    P.channels.splice(i + 1, 0, c);
    S.ch = c.id; S.sel.clear();
  });
}
function toggleMute(id) { const c = chById(id); if (c) edit(() => { c.mute = !c.mute; }); }

function channelMenu(btn, id) {
  const c = chById(id); if (!c) return;
  popMenu(btn, c.name, [
    { id: 'open', letter: 'O', name: c.plugin ? 'Open plugin' : c.drum ? 'Open drums' : 'Open', desc: 'Sound and settings' },
    { id: 'rename', letter: 'R', name: 'Rename / color', desc: 'Name and color' },
    { id: 'steps', letter: '▪▪', name: 'Steps', desc: 'Fill, shift, random' },
    { id: 'copy', letter: 'C', name: 'Copy instrument', desc: 'With its notes, also to another project' },
    ...(CHCLIP ? [{ id: 'paste', letter: 'V', name: `Paste ${CHCLIP.ch.name}`, desc: 'As a new channel' }] : []),
    { id: 'clone', letter: 'D', name: 'Clone', desc: 'Same sound, no notes (Alt+C)' },
    { id: 'mute', letter: 'M', name: c.mute ? 'Unmute' : 'Mute', desc: 'Silence this channel' },
    { id: 'up', letter: '↑', name: 'Move up', desc: 'Alt+↑' }, { id: 'down', letter: '↓', name: 'Move down', desc: 'Alt+↓' },
    { id: 'delete', letter: 'X', name: 'Delete', desc: 'Delete key' },
  ], (a) => {
    if (a === 'copy') copyChannel(id); else if (a === 'paste') { S.ch = id; pasteChannel(); }
    if (a === 'open') openChannel(id);
    else if (a === 'steps') stepsMenu($(`#chs [data-ch="${id}"]`) || btn, id);
    else if (a === 'up' || a === 'down') moveItem(P.channels, id, a === 'up' ? -1 : 1);
    else if (a === 'rename') openItem('channel', id);
    else if (a === 'copy' || a === 'paste') {}
    else if (a === 'clone') cloneChannel(id);
    else if (a === 'mute') toggleMute(id);
    else if (a === 'delete') deleteChannel(id);
  });
}

/* Copy a channel (sound, plugin, mixer settings and its notes in every pattern), paste it after the current one.
   Works across projects: notes of patterns that aren't in this project go into the current pattern. */
function copyChannel(id) {
  const c = chById(id); if (!c) return false;
  const notes = {}; for (const pt of P.patterns) if ((pt.notes[id] || []).length) notes[pt.id] = JSON.parse(JSON.stringify(pt.notes[id]));
  CHCLIP = { ch: JSON.parse(JSON.stringify(c)), notes, cur: S.pat }; CLIPKIND = 'ch';
  toast(`Copied ${c.name}. Paste it from a channel’s menu, or with Ctrl+V.`); return true;
}
function pasteChannel() {
  const src = CHCLIP; if (!src) return;
  edit(() => {
    const c = JSON.parse(JSON.stringify(src.ch)); c.id = uid(); c.name = uniqueName(c.name, P.channels);
    const at = P.channels.findIndex((x) => x.id === S.ch); P.channels.splice(at < 0 ? P.channels.length : at + 1, 0, c);
    let placed = false;
    for (const [pid, ns] of Object.entries(src.notes)) { const pt = patById(pid); if (pt) { pt.notes[c.id] = JSON.parse(JSON.stringify(ns)); placed = true; } }
    if (!placed && src.notes[src.cur]) curPat().notes[c.id] = JSON.parse(JSON.stringify(src.notes[src.cur]));
    S.ch = c.id; S.sel.clear();
  });
  IDX = null;
}

/* ---------- patterns ---------- */
/* Copy a pattern with the sounds it uses, paste it as a new pattern (channels matched like melody files). */
function copyPattern(id) {
  const pt = patById(id); if (!pt) return false;
  const chans = P.channels.filter((c) => (pt.notes[c.id] || []).length).map((c) => ({ id: c.id, ...chInfo(c) }));
  PATCLIP = { name: pt.name, color: pt.color, notes: JSON.parse(JSON.stringify(pt.notes)), chans }; CLIPKIND = 'pat';
  toast(`Copied ${pt.name}. Ctrl+V pastes it.`); return true;
}
function pastePattern() {
  const src = PATCLIP; if (!src) return;
  edit(() => {
    const pt = { id: uid(), name: uniqueName(src.name, P.patterns), color: src.color, notes: {} };
    for (const info of src.chans) { const c = chById(info.id) || chanFor(info); pt.notes[c.id] = (pt.notes[c.id] || []).concat(JSON.parse(JSON.stringify(src.notes[info.id] || []))); }
    const at = P.patterns.findIndex((x) => x.id === S.pat); P.patterns.splice(at < 0 ? P.patterns.length : at + 1, 0, pt);
    S.pat = pt.id; S.sel.clear();
  });
  IDX = null;
}
function copyOfPattern(id) {
  const i = P.patterns.findIndex((p) => p.id === id), pt = JSON.parse(JSON.stringify(P.patterns[i])); pt.id = uid(); pt.name = uniqueName(pt.name, P.patterns);
  pt.color = PALETTE[(P.patterns.length + 3) % PALETTE.length]; P.patterns.splice(i + 1, 0, pt); return pt;
}
function clonePattern(id) { if (patById(id)) edit(() => { S.pat = copyOfPattern(id).id; S.sel.clear(); }); }
/* One place up or down in the channel or pattern list. */
function moveItem(list, id, d) { const i = list.findIndex((x) => x.id === id), j = i + d; if (i < 0 || j < 0 || j >= list.length) return; edit(() => { const [x] = list.splice(i, 1); list.splice(j, 0, x); }); }
function deletePattern(id) {
  if (P.patterns.length < 2) { toast('A project needs at least one pattern.'); return; }
  const i = P.patterns.findIndex((p) => p.id === id); if (i < 0) return;
  edit(() => {
    P.patterns.splice(i, 1); P.clips = P.clips.filter((c) => c.pattern !== id);
    S.pat = (P.patterns[i] || P.patterns[i - 1]).id; S.sel.clear();
  });
}
function patternMenu(btn, id) {
  const pt = patById(id); if (!pt) return;
  popMenu(btn, pt.name, [
    { id: 'rename', letter: 'R', name: 'Rename / color', desc: 'Name and color' },
    { id: 'copy', letter: 'C', name: 'Copy', desc: 'Ctrl+C' },
    ...(PATCLIP ? [{ id: 'paste', letter: 'V', name: `Paste ${PATCLIP.name}`, desc: 'Ctrl+V' }] : []),
    { id: 'clone', letter: 'D', name: 'Clone', desc: 'Ctrl+D' },
    { id: 'up', letter: '↑', name: 'Move up', desc: 'Alt+↑' }, { id: 'down', letter: '↓', name: 'Move down', desc: 'Alt+↓' },
    { id: 'delete', letter: 'X', name: 'Delete', desc: 'Also removes its clips' },
  ], (a) => { if (a === 'up' || a === 'down') moveItem(P.patterns, id, a === 'up' ? -1 : 1); else if (a === 'copy') copyPattern(id); else if (a === 'paste') { S.pat = id; pastePattern(); } else if (a === 'rename') openItem('pattern', id); else if (a === 'clone') clonePattern(id); else if (a === 'delete') deletePattern(id); });
}

/* ---------- drag a channel or a pattern: up and down its list, or a pattern onto the PlayTable ---------- */
let LDRAG = null; // the drag that just ended: its click should not also pick
function listDrag(e, kind, list) {
  const b = e.target.closest(`[data-${kind}]`); if (!b || e.button !== 0) return;
  const id = b.dataset[kind], y0 = e.clientY, x0 = e.clientX, box = b.parentElement, btns = () => $$(`[data-${kind}]`, box);
  let on = false, to = -1, drop = null;
  const lift = () => { if (on) return; on = true; b.classList.add('lift'); document.body.style.cursor = 'grabbing'; };
  const hold = setTimeout(lift, 300);
  const mv = (ev) => {
    if (!on && Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 6) return;
    ev.preventDefault(); lift();
    const snd = kind === 'ch' && chById(id)?.sample, g = (kind === 'pat' || snd) && UI.pl && $('#plScroll').getBoundingClientRect(), over = g && ev.clientX > g.left + plHW() && ev.clientX < g.right && ev.clientY > g.top && ev.clientY < g.bottom, gh = $('#plGhost');
    if (over) { const p = plPoint(ev), pt = patById(id), buf = snd && AU.bufs.get(snd.key); drop = { ti: p.ti, start: gridDown(p.step, ev.altKey ? TICK : PL.place) }; Object.assign(gh.style, { left: drop.start * PL.sw + 'px', top: p.ti * PL.th + 1 + 'px', width: (pt ? patLen(pt) : buf ? audioLen(buf) : 16) * PL.sw + 'px', height: PL.th - 2 + 'px' }); to = -1; } else drop = null;
    gh.hidden = !over;
    const bs = btns(); if (!over) { to = bs.findIndex((x) => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }); if (to < 0) to = bs.length; }
    bs.forEach((x, i) => { x.classList.toggle('ins', !over && i === to); x.classList.toggle('ins-end', !over && to === bs.length && i === bs.length - 1); });
  };
  const end = (ev) => {
    clearTimeout(hold); removeEventListener('pointermove', mv); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    document.body.style.cursor = ''; btns().forEach((x) => x.classList.remove('ins', 'ins-end', 'lift')); $('#plGhost').hidden = true;
    if (!on || ev.type === 'pointercancel') return;
    const me = LDRAG = {}; setTimeout(() => { if (LDRAG === me) LDRAG = null; }, 50); // the click comes right after
    if (drop && kind === 'ch') { // a sound on the table plays by itself, as an audio clip
      const c = chById(id); loadSample(c.sample.key).then((buf) => { if (!P || !chById(id)) return; if (!buf) { toast('That sound isn’t in this browser.'); return; }
        edit(() => { const x = { id: uid(), track: P.tracks[drop.ti].id, audio: id, start: drop.start, len: audioLen(buf), off: 0 }; P.clips.push(x); S.clips = new Set([x.id]); S.clip = x.id; S.ch = id; S.sel.clear(); }); S.focus = 'pl'; }); return;
    }
    if (drop) { edit(() => { const c = { id: uid(), track: P.tracks[drop.ti].id, pattern: id, start: drop.start, len: patLen(patById(id)) }; P.clips.push(c); S.clips = new Set([c.id]); S.clip = c.id; S.pat = id; S.sel.clear(); }); S.focus = 'pl'; return; }
    const from = list.findIndex((c) => c.id === id); if (from < 0 || to < 0 || to === from || to === from + 1) return;
    edit(() => { const [c] = list.splice(from, 1); list.splice(to > from ? to - 1 : to, 0, c); if (kind === 'ch') S.ch = id; else S.pat = id; });
  };
  addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}

/* ---------- melody files (.epmn) ---------- */
let MELCLIP = null;
let CLIPKIND = null; // what Ctrl+V pastes: 'notes' | 'mel' | 'ch' | 'pat'
let CHCLIP = null, PATCLIP = null;
const chInfo = (c) => ({ name: c.name, color: c.color, tonal: !!c.tonal, vol: c.vol, plugin: c.plugin ? JSON.parse(JSON.stringify(c.plugin)) : null, sample: c.sample ? { ...c.sample } : null, ...(c.drum ? { drum: { ...c.drum } } : {}) });
function melData(kind) {
  const pt = curPat(), ch = curCh();
  const chans = kind === 'melody' ? (ch ? [ch] : []) : P.channels.filter((c) => (pt.notes[c.id] || []).length);
  return {
    app: 'ep-music', v: 1, kind, bpm: P.bpm, name: kind === 'melody' && ch ? ch.name : pt.name, len: patLen(pt),
    channels: chans.map((c) => ({ ...chInfo(c), notes: (pt.notes[c.id] || []).map((n) => ({ t: n.t, len: n.len, key: n.key, vel: n.vel ?? 100, ...(n.mute && { mute: true }) })) })),
  };
}
function parseMel(text) {
  try { const o = JSON.parse(text, (k, v) => (typeof v === 'string' ? v.replace(/[<>"`]/g, '') : v)); return o && o.app === 'ep-music' && Array.isArray(o.channels) ? o : null; } catch { return null; }
}
const cleanNotes = (ns) => (Array.isArray(ns) ? ns : []).filter((n) => n && isFinite(n.t) && isFinite(n.len) && isFinite(n.key))
  .map((n) => ({ t: Math.max(0, tk(+n.t)), len: Math.max(0.125, tk(+n.len)), key: clamp(Math.round(n.key), 0, 127), vel: clamp(Math.round(n.vel ?? 100), 1, 127), ...(n.mute && { mute: true }) }));
/* Find a channel for a file's channel: same name and same sound, then same plugin with the same preset, else make one. */
function chanFor(info) {
  const same = (c) => (info.plugin ? c.plugin && c.plugin.id === info.plugin.id : info.sample ? c.sample && c.sample.key === info.sample.key : !c.plugin && !c.sample);
  let c = P.channels.find((x) => x.name === info.name && same(x)) || (info.plugin && P.channels.find((x) => x.plugin && x.plugin.id === info.plugin.id && (x.plugin.preset || {}).id === (info.plugin.preset || {}).id));
  if (c) return c;
  const color = /^#[0-9a-f]{6}$/i.test(info.color || '') ? info.color : PALETTE[P.channels.length % PALETTE.length];
  const name = uniqueName(String(info.name || 'Channel').slice(0, 40), P.channels);
  if (info.plugin && PLUGINS[info.plugin.id]) { c = plugChan(info.plugin.id, name, color); c.plugin = cleanPlugin(info.plugin) || c.plugin; }
  else c = chan(name, color, { tonal: !!info.tonal, drum: cleanDrum(info.drum), sample: info.sample && info.sample.key ? { key: String(info.sample.key), name: String(info.sample.name || '') } : null });
  if (isFinite(info.vol)) c.vol = clamp(+info.vol, 0, 100);
  P.channels.push(c);
  return c;
}
/* asPattern: a single melody becomes a pattern of its own instead of going into the open one. */
function importMel(o, asPattern) {
  if (!P || !o) return;
  const list = o.channels.filter((x) => x && typeof x === 'object'); if (!list.length) { toast('That file has no notes.'); return; }
  edit(() => {
    if (o.kind === 'melody' && !asPattern) {
      const info = list[0], ch = curCh() || chanFor(info), pt = curPat(), ns = pt.notes[ch.id] || (pt.notes[ch.id] = []);
      const start = ns.length; for (const n of cleanNotes(info.notes)) ns.push(n);
      S.ch = ch.id; S.sel = new Set(Array.from({ length: ns.length - start }, (_, j) => start + j));
      toast(`Added ${ns.length - start} notes to ${ch.name}.`);
    } else {
      const pt = { id: uid(), name: uniqueName(String(o.name || 'Pattern').slice(0, 40), P.patterns), color: PALETTE[(P.patterns.length + 3) % PALETTE.length], notes: {} };
      for (const info of list) { const c = chanFor(info); pt.notes[c.id] = (pt.notes[c.id] || []).concat(cleanNotes(info.notes)); }
      P.patterns.push(pt); S.pat = pt.id; S.sel.clear();
      toast(`Added pattern ${pt.name}.`);
    }
  });
  IDX = null;
}
async function melCopy(kind) {
  const d = melData(kind); if (!d.channels.length) { toast('Nothing to copy yet.'); return; }
  MELCLIP = d; CLIPKIND = 'mel';
  try { await navigator.clipboard.writeText(JSON.stringify(d)); } catch {}
  toast(kind === 'melody' ? `Copied ${d.name}. Ctrl+V pastes it.` : `Copied ${d.name}. Ctrl+V pastes it as a new pattern.`);
}
function melSave(kind) {
  const d = melData(kind); if (!d.channels.length) { toast('Nothing to save yet.'); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }));
  a.download = `${d.name.replace(/[\\/:*?"<>|]+/g, '_')}.epmn`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function melMenu(btn, act) {
  if ($('#plugMenu')) { closePlugMenu(); return; }
  const pt = curPat(), ch = curCh();
  const items = [{ id: 'pattern', letter: 'P', name: 'Pattern', desc: `Every instrument in ${pt.name}` }];
  if (ch) items.push({ id: 'melody', letter: (ch.name[0] || 'M').toUpperCase(), name: `${ch.name} melody`, desc: 'Only this instrument' });
  if (act !== 'copy') items.push({ id: 'midi', letter: 'MI', name: 'Pattern as MIDI', desc: `${pt.name}.mid for other apps` });
  popMenu(btn, act === 'copy' ? 'Copy' : 'Download', items, (k) => (act === 'copy' ? melCopy(k) : k === 'midi' ? exportMidi('pattern') : melSave(k)));
}
const isMelName = (n) => /\.(epmn|midi?)$/i.test(n || '');
function dropHasMel(dt) {
  const ids = (dt.getData(FP_MIME) || '').split('\n').filter(Boolean);
  if (ids.some((id) => FP.byId.get(id)?.kind === 'mel')) return true;
  return [...(dt.files || [])].some((f) => isMelName(f.name));
}
async function melFromDrop(dt) {
  const files = [];
  for (const id of (dt.getData(FP_MIME) || '').split('\n').filter(Boolean)) { const en = FP.byId.get(id); if (en && en.kind === 'mel') try { files.push(await en.handle.getFile()); } catch {} }
  for (const f of dt.files || []) if (isMelName(f.name)) files.push(f);
  return files;
}
async function importMelFiles(files, asPattern) {
  for (const f of files) {
    if (isMidiName(f.name)) { await importMidiFile(f); continue; }
    const o = parseMel(await f.text()); if (o) importMel(o, asPattern); else toast(`${f.name} isn’t an EP Music melody file.`);
  }
}

/* Keys: Delete on a selected channel/pattern, Ctrl+V of a copied melody. Returns true when handled. */
function toolsKey(e) {
  const mod = e.ctrlKey || e.metaKey;
  const k = keyOf(e), list = (S.focus === 'ch' || S.focus === 'pat') && UI.pr && UI.tab !== 'mixer' && !S.sel.size, pat = list && S.focus === 'pat'; // picked notes always come first
  if (mod && pat && (k === 'c' || k === 'x')) { if (copyPattern(S.pat) && k === 'x') deletePattern(S.pat); return true; }
  if (mod && pat && k === 'd') { clonePattern(S.pat); return true; }
  if (mod && k === 'v' && S.focus !== 'pl' && UI.pr && UI.tab !== 'mixer') {
    if (CLIPKIND === 'ch' && CHCLIP) { pasteChannel(); return true; }
    if (CLIPKIND === 'pat' && PATCLIP) { pastePattern(); return true; }
    if (CLIPKIND === 'mel' && MELCLIP) { importMel(MELCLIP); return true; }
  }
  // ↑↓ picks the next channel or pattern, Alt+↑↓ moves it
  if (!mod && list && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    const ch = S.focus === 'ch', all = ch ? P.channels : P.patterns, d = e.key === 'ArrowUp' ? -1 : 1, id = ch ? S.ch : S.pat;
    if (e.altKey) { moveItem(all, id, d); return true; }
    const x = all[all.findIndex((y) => y.id === id) + d]; if (x) { if (ch) S.ch = x.id; else S.pat = x.id; S.sel.clear(); renderPiano(); }
    return true;
  }
  if (mod || !(e.key === 'Delete' || e.key === 'Backspace')) return false;
  if (list && !pat && S.ch) { deleteChannel(S.ch); return true; }
  if (pat && S.pat) { deletePattern(S.pat); return true; }
  return false;
}

/* ---------- computer keyboard as a piano + scale, laid out like FL Studio's typing keyboard ----------
   No scale: a piano, Z row and the row above it (white and black keys), Q row an octave up.
   With a scale every row starts on the root: Z X C V … are its notes one after another, A S D F … the same an octave up, then Q, then 1.
   Keys are read by their place, so it plays the same while the keyboard types Hangul. */
const PIANO_KEYS = [['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash'], ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP', 'BracketLeft', 'BracketRight']];
const SCALE_KEYS = [['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'], ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'], ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0']];
const KEYCAP = { Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']' }, keyCap = (c) => KEYCAP[c] || c.replace(/^(Key|Digit)/, '');
const SC = (name, ...iv) => ({ name, iv });
const SCALES = {
  major: SC('Major', 0, 2, 4, 5, 7, 9, 11), minor: SC('Minor', 0, 2, 3, 5, 7, 8, 10), harmonic: SC('Harmonic minor', 0, 2, 3, 5, 7, 8, 11), melodic: SC('Melodic minor', 0, 2, 3, 5, 7, 9, 11),
  majPent: SC('Major pentatonic', 0, 2, 4, 7, 9), minPent: SC('Minor pentatonic', 0, 3, 5, 7, 10), blues: SC('Blues', 0, 3, 5, 6, 7, 10),
  dorian: SC('Dorian', 0, 2, 3, 5, 7, 9, 10), phrygian: SC('Phrygian', 0, 1, 3, 5, 7, 8, 10), lydian: SC('Lydian', 0, 2, 4, 6, 7, 9, 11), mixolydian: SC('Mixolydian', 0, 2, 4, 5, 7, 9, 10), locrian: SC('Locrian', 0, 1, 3, 5, 6, 8, 10),
  phryDom: SC('Phrygian dominant', 0, 1, 4, 5, 7, 8, 10), hungarian: SC('Hungarian minor', 0, 2, 3, 6, 7, 8, 11), arabic: SC('Arabic', 0, 1, 4, 5, 7, 8, 11), japanese: SC('In-sen', 0, 1, 5, 7, 10), whole: SC('Whole tone', 0, 2, 4, 6, 8, 10),
};
const keysCfg = () => (UI.keys = { on: false, root: 0, mode: 'none', snap: false, oct: 0, ...(UI.keys || {}) });
const scaleOn = () => !!SCALES[keysCfg().mode];
const snapActive = () => scaleOn() && !!keysCfg().snap;
function inScale(k) { const c = keysCfg(), sc = SCALES[c.mode]; return !!sc && sc.iv.includes(((k - c.root) % 12 + 12) % 12); }
/* The note of a key, by its code. In a scale the A row is the octave around middle C. */
function typedKey(code) {
  const c = keysCfg(), sc = SCALES[c.mode]?.iv, rows = sc ? SCALE_KEYS : PIANO_KEYS, r = rows.findIndex((x) => x.includes(code)); if (r < 0) return null;
  const i = rows[r].indexOf(code), k = c.oct * 12 + r * 12 + (sc ? 48 + c.root - (c.root > 6 ? 12 : 0) + 12 * Math.floor(i / sc.length) + sc[i % sc.length] : 60 + i);
  return k >= 0 && k < 128 ? k : null;
}
/* nearest scale note (the lower one on a tie), kept in the roll's range */
function toScale(k) {
  if (!scaleOn() || inScale(k)) return k;
  for (let d = 1; d < 12; d++) {
    if (k - d >= PR.lo && inScale(k - d)) return k - d;
    if (k + d < PR.hi && inScale(k + d)) return k + d;
  }
  return k;
}
function scaleStep(k, dir) { let j = k + dir; while (j >= PR.lo && j < PR.hi && !inScale(j)) j += dir; return j; }
const TYPING = new Map(); // key held down -> the note it started
function litKey(k, held) {
  const el = $(`#prScroll .kbd [data-key="${k}"]`); if (!el) return;
  el.classList.add('on'); clearTimeout(el._t); if (!held) el._t = setTimeout(() => el.classList.remove('on'), 160);
}
const dimKey = (k) => { const el = $(`#prScroll .kbd [data-key="${k}"]`); if (el) el.classList.remove('on'); };
const letGo = (code) => { const k = TYPING.get(code); if (k == null) return; TYPING.delete(code); if (![...TYPING.values()].includes(k)) midiOff(k); };
/* Called first by the editor's keydown: while typing is on, keys play the current channel for as long as they are held. − and = change the octave. */
function typingKey(e) {
  if (!keysCfg().on || e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.code === 'Minus' || e.code === 'Equal') { const c = keysCfg(); c.oct = clamp(c.oct + (e.code === 'Equal' ? 1 : -1), -3, 3); saveUI(); toast(`Octave ${c.oct > 0 ? '+' : ''}${c.oct}`); if ($('#keysMenu')) $('#keysMenu').draw(); return true; }
  const k = typedKey(e.code); if (k == null) return /^(Key[A-Z]|Digit\d)$/.test(e.code || '');
  if (!e.repeat && !TYPING.has(e.code)) { TYPING.set(e.code, k); midiOn(k, 100); }
  return true;
}
addEventListener('keyup', (e) => { letGo(e.code); if (e.key === 'Alt') e.preventDefault(); });
addEventListener('blur', () => { for (const c of [...TYPING.keys()]) letGo(c); });
function renderKeysBtn() { const b = $('#bKeys'); if (b) { b.classList.toggle('on', !!keysCfg().on); b.setAttribute('aria-pressed', String(!!keysCfg().on)); } }
function closeKeysMenu() { const m = $('#keysMenu'); if (m) m.remove(); }
function keysMenu(btn) {
  if ($('#keysMenu')) { closeKeysMenu(); return; }
  closePlugMenu();
  const m = document.createElement('div'); m.id = 'keysMenu'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-label', 'Keyboard and scale');
  /* what each key plays, laid out like the keyboard */
  const board = (c) => {
    const rows = SCALES[c.mode] ? SCALE_KEYS.map((x) => [...x]).reverse() : [['Digit2', 'Digit3', null, 'Digit5', 'Digit6', 'Digit7', null, 'Digit9', 'Digit0'], PIANO_KEYS[1].filter((x) => !/Digit/.test(x)), ['KeyS', 'KeyD', null, 'KeyG', 'KeyH', 'KeyJ', null, 'KeyL', 'Semicolon'], PIANO_KEYS[0].filter((x) => /[ZXCVBNM]$|Comma|Period|Slash/.test(x))];
    return `<div class="km-kb pc">${rows.map((r, i) => `<div style="padding-left:${(SCALES[c.mode] ? [0, 10, 16, 26] : [15, 10, 31, 26])[i]}px">${r.map((x) => { if (!x) return '<i class="no"></i>'; const k = typedKey(x); return `<i class="${k == null ? 'no' : SCALES[c.mode] && k % 12 === c.root ? 'root' : ''}"><b>${esc(keyCap(x))}</b>${k == null ? '' : NOTE_NAMES[k % 12]}</i>`; }).join('')}</div>`).join('')}</div>`;
  };
  const draw = m.draw = () => {
    const c = keysCfg();
    m.innerHTML = `<label class="km-row pc"><span>Play with computer keyboard</span><button class="km-sw${c.on ? ' on' : ''}" data-km="on" role="switch" aria-checked="${c.on}"><i></i></button></label>`
      + board(c)
      + `<div class="km-row pc"><span>Octave</span><span class="km-oct"><button data-oct="-1" title="Octave down (−)" aria-label="Octave down">−</button><b>${c.oct > 0 ? '+' : ''}${c.oct}</b><button data-oct="1" title="Octave up (=)" aria-label="Octave up">+</button></span></div>`
      + `<h4>Scale</h4><select class="km-sel" data-scale aria-label="Scale"><option value="none">None</option>${Object.entries(SCALES).map(([id, x]) => `<option value="${id}"${c.mode === id ? ' selected' : ''}>${x.name}</option>`).join('')}</select>`
      + `<h4>Key</h4><div class="km-roots">${NOTE_NAMES.map((n, i) => `<button data-root="${i}" class="${c.root === i && c.mode !== 'none' ? 'on' : ''}${n.includes('#') ? ' b' : ''}"${c.mode === 'none' ? ' disabled' : ''}>${n}</button>`).join('')}</div>`
      + `<label class="km-row km-snap${c.mode === 'none' ? ' off' : ''}"><span>Snap notes to scale</span><button class="km-sw${c.snap && c.mode !== 'none' ? ' on' : ''}" data-km="snap" role="switch" aria-checked="${!!c.snap}"${c.mode === 'none' ? ' disabled' : ''}><i></i></button></label>`
      + (midiSupported() ? `<label class="km-row km-snap"><span>MIDI keyboard</span><button class="km-sw${UI.midi ? ' on' : ''}" data-km="midi" role="switch" aria-checked="${!!UI.midi}"><i></i></button></label><p class="km-hint">A connected MIDI keyboard plays the selected channel.</p>` : '');
  };
  const done = (roll) => { saveUI(); draw(); renderKeysBtn(); if (roll) { $('#prScroll').dataset.view = ''; if (UI.tab === 'piano') renderPiano(); } };
  draw(); document.body.appendChild(m);
  const r = stBar.at(btn).getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = (r.bottom + 6 + m.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - m.offsetHeight - 6) : r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => {
    const c = keysCfg(), t = e.target.closest('[data-km], [data-oct], [data-root]'); if (!t) return;
    e.preventDefault();
    if (t.disabled) return;
    if (t.dataset.km === 'midi') { setMidiInput(!UI.midi).then(draw); return; }
    if (t.dataset.km === 'on') c.on = !c.on;
    else if (t.dataset.km === 'snap') c.snap = !c.snap;
    else if (t.dataset.oct) c.oct = clamp(c.oct + +t.dataset.oct, -3, 3);
    else c.root = +t.dataset.root;
    done(t.dataset.km !== 'on' && !t.dataset.oct);
  });
  m.addEventListener('change', (e) => { if (!e.target.matches('[data-scale]')) return; keysCfg().mode = e.target.value; done(true); });
}
addEventListener('pointerdown', (e) => { if ($('#keysMenu') && !e.target.closest('#keysMenu, #bKeys')) closeKeysMenu(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#keysMenu')) { e.stopPropagation(); closeKeysMenu(); } }, true);

function initTools() {
  const chs = $('#chs'), pats = $('#pats'), pr = $('#pr');
  // where the last click was decides what Delete / Ctrl+V act on
  chs.addEventListener('pointerdown', (e) => { S.focus = 'ch'; if (!stBar.finger(e) && !e.target.closest('[data-mute]')) listDrag(e, 'ch', P.channels); });
  pats.addEventListener('pointerdown', (e) => { S.focus = 'pat'; if (!stBar.finger(e)) listDrag(e, 'pat', P.patterns); });
  $('#prScroll').addEventListener('pointerdown', () => { S.focus = 'notes'; }, true);
  // a drag that just reordered, or a mute LED, should not also select/open the channel
  chs.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mute]');
    if (m) { e.stopImmediatePropagation(); toggleMute(m.dataset.mute); return; }
    if (LDRAG) { e.stopImmediatePropagation(); LDRAG = null; }
  }, true);
  pats.addEventListener('click', (e) => { if (LDRAG) { e.stopImmediatePropagation(); LDRAG = null; } }, true);
  chs.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-ch]'); if (!b) return; e.preventDefault(); S.focus = 'ch'; S.ch = b.dataset.ch; renderPiano(); channelMenu($(`#chs [data-ch="${b.dataset.ch}"]`) || b, b.dataset.ch); });
  pats.addEventListener('contextmenu', (e) => { const b = e.target.closest('[data-pat]'); if (!b) return; e.preventDefault(); S.focus = 'pat'; S.pat = b.dataset.pat; renderPiano(); renderPlaylist(); patternMenu($(`#pats [data-pat="${b.dataset.pat}"]`) || b, b.dataset.pat); });

  $('#bKeys').innerHTML = IC.piano; renderKeysBtn();
  if (UI.midi && midiSupported()) setMidiInput(true);
  $('#bKeys').addEventListener('click', (e) => keysMenu(e.currentTarget));
  $('#bCopyMel').innerHTML = IC.copy; $('#bSaveMel').innerHTML = IC.notes;
  $('#bCopyMel').addEventListener('click', (e) => melMenu(e.currentTarget, 'copy'));
  $('#bSaveMel').addEventListener('click', (e) => melMenu(e.currentTarget, 'save'));

  // drop a .epmn (from the Files panel or the computer) anywhere on the piano panel; sounds dropped on the grid become channels
  const accepts = (dt) => [...dt.types].some((t) => t === 'Files' || t === FP_MIME);
  pr.addEventListener('dragover', (e) => { if (!accepts(e.dataTransfer) || UI.tab === 'mixer') return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; pr.classList.add('drop'); });
  pr.addEventListener('dragleave', (e) => { if (!pr.contains(e.relatedTarget)) pr.classList.remove('drop'); });
  pr.addEventListener('drop', async (e) => {
    pr.classList.remove('drop');
    if (UI.tab === 'mixer' || !accepts(e.dataTransfer)) return;
    e.preventDefault();
    const dt = e.dataTransfer;
    if (dropHasMel(dt)) { await importMelFiles(await melFromDrop(dt)); return; }
    if (e.target.closest('#chs')) return; // the channel list handles sounds itself
    const samples = await samplesFromDrop(dt);
    if (samples.length) dropSamples(samples, null); else toast('Drop sound files, .epmn melody files or .mid files.');
  });
}
