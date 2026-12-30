'use strict';
/* Home, routing, top bar, dialogs, keyboard. */

const UI = (() => { try { return { pl: true, pr: true, files: false, tab: 'piano', ...JSON.parse(localStorage.getItem('epmusic-ui') || '{}') }; } catch { return { pl: true, pr: true, tab: 'piano' }; } })();
delete UI.pats; // the pattern list is always shown
if (!['piano', 'each', 'mixer'].includes(UI.tab)) UI.tab = 'piano';
if (UI.zsw) PR.sw = clamp(+UI.zsw, 6, 64);
if (UI.zkh) PR.kh = clamp(+UI.zkh, 9, 28);
if (UI.zpl) PL.sw = clamp(+UI.zpl, 2, 24);
const saveUI = () => { try { localStorage.setItem('epmusic-ui', JSON.stringify(UI)); } catch {} };

function applyLayout() {
  $('#pl').hidden = !UI.pl; $('#pr').hidden = !UI.pr; $('#fp').hidden = !UI.files;
  if (UI.files) initFolder();
  const r = stBar.phone ? clamp(+UI.phr || 0.42, 0.15, 0.85) : clamp(+UI.plr || 0.44, 0.12, 0.88);
  $('#pl').style.flex = UI.pr ? `${r} 1 0` : '1 1 0'; $('#pr').style.flex = UI.pl ? `${1 - r} 1 0` : '1 1 0';
  $('#fp').style.width = UI.fpW && innerWidth > 760 ? `${UI.fpW}px` : '';
  $$('#edBar [data-ui]').forEach((b) => { b.classList.toggle('on', !!UI[b.dataset.ui]); b.setAttribute('aria-pressed', String(!!UI[b.dataset.ui])); });
  toolState();
}
/* Tools in the bar that work on the piano panel sleep while it is off or shows a tab they do not fit. */
function toolState() {
  $('#prTools').inert = !UI.pr || UI.tab === 'mixer';
  $('#noteTools').inert = !UI.pr || UI.tab !== 'piano';
}
/* Drag the gaps: Files | (Playlist / Piano roll). Double-click resets. */
function initGutters() {
  gutter($('#edBody'), (g, pos) => { if (g.its[g.i].id !== 'fp') return; const half = (g.b.left - g.a.right) / 2; UI.fpW = Math.round(clamp(pos - g.a.left - half, 180, 560)); applyLayout(); saveUI(); },
    () => { delete UI.fpW; applyLayout(); saveUI(); });
  gutter($('#edBody .ed-col'), (g, pos) => { const half = (g.b.top - g.a.bottom) / 2, tot = g.b.bottom - g.a.top - half * 2; UI.plr = +clamp((pos - g.a.top - half) / tot, 0.12, 0.88).toFixed(3); applyLayout(); saveUI(); },
    () => { delete UI.plr; applyLayout(); saveUI(); });
}
function setMode(m) { PB.mode = m; renderTransport(); }

function renderTransport() {
  if (!P) return;
  const b = $('#bPlay'); b.innerHTML = PB.on ? IC.stop : IC.play; b.title = PB.on ? 'Stop (Space)' : 'Play (Space)'; b.classList.toggle('on', PB.on);
  $('#bBpm').innerHTML = `${P.bpm}<small>BPM</small>`;
  phoneCtx();
  $('#bMode').textContent = PB.mode === 'song' ? 'SONG' : 'PAT';
  drawTime();
  $('#bUndo').disabled = !undoS.length && !pendingSnap; $('#bRedo').disabled = !redoS.length;
  const mt = $('#bMetro'); mt.classList.toggle('on', !!UI.metro); mt.setAttribute('aria-pressed', String(!!UI.metro));
  const lp = $('#bLoop'), lon = !!(P.loop && P.loop.on); lp.classList.toggle('on', lon); lp.setAttribute('aria-pressed', String(lon));
}
/* Toolbar clock: current position / whole length (song, or the pattern in PAT mode). */
function drawTime() {
  const pm = PB.on ? PB.pm : PB.mode, end = pm === 'pattern' ? patLen(curPat()) : songEnd();
  const pos = PB.on ? (playPos() ?? 0) : (pm === 'song' ? Math.min(PB.cursor || 0, end) : 0), sd = stepSec();
  const t = fmtTime(Math.floor(pos * sd)) + (stBar.phone ? '' : ` / ${fmtTime(end * sd)}`), el = $('#edTime');
  if (el.textContent !== t) el.textContent = t;
}
function drawPlayhead() { if (!P) return; drawPlaylistHead(); drawPianoHead(); drawTime(); }
function renderAll() { if (!P) return; IDX = null; renderTransport(); renderPlaylist(); renderPiano(); renderFiles(); }

/* ---------- samples ---------- */
async function saveSampleFile(f) {
  try {
    const key = sampleKey(f);
    await idb.put('samples', key, { blob: f, name: f.name, type: f.type, size: f.size });
    AU.bufs.delete(key); AU.missing.delete(key);
    if (!(await loadSample(key))) { toast(`Couldn’t read ${f.name}.`); return null; }
    return { key, name: f.name };
  } catch (e) { console.error(e); toast('Couldn’t save the file in this browser.'); return null; }
}

/* ---------- channel / pattern dialog ---------- */
let ITEM = null; // { kind, id, draft }
async function openItem(kind, id) {
  const src = kind === 'channel' ? chById(id) : patById(id); if (!src) return;
  ITEM = { kind, id, draft: JSON.parse(JSON.stringify(src)) };
  const d = ITEM.draft;
  $('#iTitle').textContent = kind === 'channel' ? 'Channel' : 'Pattern';
  $('#iName').value = d.name;
  $('#iCh').hidden = kind !== 'channel';
  if (kind === 'channel') {
    $('#iVol').value = d.vol ?? 80;
    const pl = plugDef(d.plugin);
    $('#iSmp').hidden = !!d.plugin; $('#iPlug').hidden = !d.plugin;
    if (d.plugin) {
      $('#iPlugName').textContent = pl ? `${pl.name} · ${presetLabel(d.plugin)}` : `${d.plugin.id} (not available)`;
      $('#iOpenPlug').hidden = !pl;
    } else { $('#iPitch').checked = !!d.tonal; await renderLib(); }
  }
  renderSwatches();
  $('#dlgItem').showModal();
}
function renderSwatches() { const d = ITEM.draft; $('#iColors').innerHTML = PALETTE.map((c) => `<button style="background:${c}" data-color="${c}" class="${c === d.color ? 'on' : ''}" aria-label="${c}"></button>`).join(''); }
async function renderLib() {
  const d = ITEM.draft; let keys = [];
  try { keys = await idb.keys('samples'); } catch {}
  $('#iSample').textContent = d.sample ? d.sample.name + (AU.missing.has(d.sample.key) ? ' (not in this browser)' : '') : 'None — drop a file on the channel';
  $('#iLib').innerHTML = `<button data-key=""${d.sample ? '' : ' class="on"'}>No sound</button>`
    + (keys.length ? keys.map((k) => `<button data-key="${esc(k)}" class="${d.sample && d.sample.key === k ? 'on' : ''}">${esc(sampleName(k))}</button>`).join('') : '<div class="none">Sounds you drag in show up here.</div>');
}
function initItemDialog() {
  const dlg = $('#dlgItem');
  $('#iColors').addEventListener('click', (e) => { const b = e.target.closest('[data-color]'); if (b) { ITEM.draft.color = b.dataset.color; renderSwatches(); } });
  $('#iPitch').addEventListener('change', (e) => { ITEM.draft.tonal = e.target.checked; });
  $('#iVol').addEventListener('input', (e) => { ITEM.draft.vol = +e.target.value; });
  $('#iOpenPlug').addEventListener('click', () => { const id = ITEM.id; dlg.close(); openPlug(id); });
  $('#iLib').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    const d = ITEM.draft, k = b.dataset.key;
    d.sample = k ? { key: k, name: sampleName(k) } : null;
    if (k) await loadSample(k);
    renderLib(); preview(d, 60);
  });
  $('#iLoad').addEventListener('click', () => $('#fileIn').click());
  $('#fileIn').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f || !ITEM) return;
    const s = await saveSampleFile(f); if (!s) return;
    ITEM.draft.sample = s; renderLib(); preview(ITEM.draft, 60); refreshLib();
  });
  $('#iOk').addEventListener('click', () => {
    const { kind, id, draft } = ITEM; draft.name = $('#iName').value.trim() || draft.name;
    edit(() => {
      const list = kind === 'channel' ? P.channels : P.patterns, i = list.findIndex((x) => x.id === id);
      if (i >= 0) list[i] = draft;
    });
    dlg.close();
  });
  $('#iDel').addEventListener('click', () => {
    const { kind, id } = ITEM;
    if (kind === 'pattern' && P.patterns.length < 2) { toast('A project needs at least one pattern.'); return; }
    if (!confirm(kind === 'channel' ? 'Delete this channel and its notes?' : 'Delete this pattern and its clips?')) return;
    edit(() => {
      if (kind === 'channel') { P.channels = P.channels.filter((c) => c.id !== id); for (const pt of P.patterns) delete pt.notes[id]; }
      else { P.patterns = P.patterns.filter((p) => p.id !== id); P.clips = P.clips.filter((c) => c.pattern !== id); }
    });
    dlg.close();
  });
}

/* ---------- top bar ---------- */
function initTopBar() {
  $('[data-ui="pl"]').innerHTML = IC.wave; $('[data-ui="pr"]').innerHTML = IC.piano; $('[data-ui="files"]').innerHTML = IC.folder;
  $('#bExport').innerHTML = `${IC.download}<span class="caret"></span>`; $('#bSettings').innerHTML = IC.gear;
  $('#bRec').innerHTML = IC.rec; $('#bUndo').innerHTML = IC.undo; $('#bRedo').innerHTML = IC.redo;
  $('#bHelp').innerHTML = IC.keys; $('#bTour').innerHTML = IC.help;
  stBar.init((name) => { P.name = name; scheduleSave(); });
  $('#bMetro').innerHTML = IC.metro; $('#bLoop').innerHTML = IC.loop;
  $('#bMetro').addEventListener('click', () => { UI.metro = !UI.metro; saveUI(); renderTransport(); });
  $('#bLoop').addEventListener('click', () => {
    const fresh = !P.loop;
    edit(() => {
      if (P.loop) P.loop.on = !P.loop.on;
      else { const a = Math.floor((PB.cursor || 0) / 16) * 16; P.loop = { a, b: a + 64, on: true }; }
    });
    if (fresh) toast('Looping 4 bars. Drag the playlist ruler to change it.');
    restartIfPlaying();
  });
  $('#bHelp').addEventListener('click', () => $('#dlgHelp').showModal());
  $('#sSwing').addEventListener('input', (e) => { $('#sSwingV').textContent = `${e.target.value}%`; });
  $('#bHome').addEventListener('click', () => { if (PB.on) stop(); location.hash = ''; });
  $('#bRec').addEventListener('click', () => toggleRec());
  $('#bUndo').addEventListener('click', () => undo());
  $('#bRedo').addEventListener('click', () => redo());
  $$('#edBar [data-ui]').forEach((b) => b.addEventListener('click', () => {
    if (b.disabled) return;
    UI[b.dataset.ui] = !UI[b.dataset.ui]; saveUI(); applyLayout(); renderAll();
  }));
  $('#bPlay').addEventListener('click', () => (PB.on ? stop() : play()));
  $('#bMode').addEventListener('click', () => { const was = PB.on; if (was) stop(); setMode(PB.mode === 'song' ? 'pattern' : 'song'); if (was) play(); });
  $('#bBpm').addEventListener('pointerdown', (e) => {
    const b0 = P.bpm;
    drag(e, (dx, dy) => { P.bpm = clamp(Math.round(b0 - dy / 3), 40, 300); renderTransport(); }, (moved) => {
      if (!moved) { openSettings(true); return; }
      if (P.bpm !== b0) { const v = P.bpm; P.bpm = b0; edit(() => { P.bpm = v; }); }
    });
  });
  $('#bExport').addEventListener('click', (e) => {
    if ($('#plugMenu')) { closePlugMenu(); return; }
    if ($('#bExport').classList.contains('prog')) return;
    popMenu(e.currentTarget, 'Download', [
      { id: 'wav', letter: 'W', name: 'WAV', desc: 'The whole song, 16-bit' },
      { id: 'stems', letter: 'St', name: 'Stems', desc: 'One WAV per channel (.zip)' },
      { id: 'midi', letter: 'MI', name: 'MIDI', desc: 'The song’s notes (.mid)' },
    ], (k) => {
      if (PB.on) stop();
      const run = k === 'wav' ? exportWav : k === 'stems' ? exportStems : async () => exportMidi('song');
      run().catch((err) => { console.error(err); toast('Export failed.'); });
    });
  });
  $('#bSettings').addEventListener('click', () => openSettings(false));
  $('#sOk').addEventListener('click', () => {
    const name = $('#sName').value.trim() || P.name, bpm = clamp(Math.round(+$('#sBpm').value || P.bpm), 40, 300), swing = clamp(Math.round(+$('#sSwing').value || 0), 0, 100);
    edit(() => { P.name = name; P.bpm = bpm; P.swing = swing; }); stBar.name(name); $('#dlgSettings').close();
  });
  $('#sHome').addEventListener('click', () => { $('#dlgSettings').close(); location.hash = ''; });
  $$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
}
function openSettings(bpm) { $('#sName').value = P.name; $('#sBpm').value = P.bpm; $('#sSwing').value = P.swing || 0; $('#sSwingV').textContent = `${P.swing || 0}%`; $('#dlgSettings').showModal(); if (bpm) { $('#sBpm').focus(); $('#sBpm').select(); } }

addEventListener('keydown', (e) => {
  if (!P || $('#editor').hidden || document.querySelector('dialog[open]')) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  if (typingKey(e)) { e.preventDefault(); return; }
  const mod = e.ctrlKey || e.metaKey;
  if (!(mod && /^[zy]$/i.test(e.key)) && (playlistKey(e) || toolsKey(e) || (S.focus !== 'pl' && pianoKey(e)))) { e.preventDefault(); return; }
  if (e.code === 'Space') { e.preventDefault(); PB.on ? stop() : play(); }
  else if (e.key === '?') { e.preventDefault(); $('#dlgHelp').showModal(); }
  else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});

/* ---------- home ---------- */
function renderHome() {
  // EP Studio 공용 홈 모양(studio.css 의 sh-*): Design 과 같은 카드
  $('#newRow').innerHTML = [['nothing', 'Nothing'], ['preset1', 'Preset 1'], ['preset2', 'Preset 2']]
    .map(([k, n]) => `<button class="sh-new" data-new="${k}"><span class="px">${n}</span></button>`).join('')
    + `<div class="sh-new" aria-disabled="true" title="Coming soon"><span class="sh-soon">Soon</span><span class="px">Upload</span><small>.EPMS</small></div>`;
  const list = [...store.list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const p2 = (n) => String(n).padStart(2, '0');
  const ymd = (ms) => { if (!ms) return ''; const d = new Date(ms); return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`; };
  $('#recRow').innerHTML = list.length ? list.map((p) => `<div class="sh-old"><button class="sh-th" data-open="${esc(p.id)}" aria-label="Open ${esc(p.name)}"><span class="sh-ph" style="--c:#5b3fd6"><b>${p.bpm} BPM</b><span>${fmtTime(p.duration || 0)}</span></span></button><div class="sh-nm" title="${esc(p.name)}">${esc(p.name)}</div><div class="sh-dt">${ymd(p.updated)}</div><button class="sh-del" data-del="${esc(p.id)}" title="Delete" aria-label="Delete ${esc(p.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div>`).join('')
    : '<div class="sh-empty">Your projects show up here.</div>';
}
function initHome() {
  $('#newRow').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-new]'); if (!b) return;
    const p = newProject(b.dataset.new);
    if (b.dataset.new === 'nothing') { const n = store.list.filter((x) => /^No name/.test(x.name)).length; p.name = n ? `No name ${n + 1}` : 'No name'; }
    await store.save(p); location.hash = `#/p/${p.id}`;
  });
  $('#recRow').addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (del) { e.stopPropagation(); const p = store.list.find((x) => x.id === del.dataset.del); if (p && confirm(`Delete “${p.name}”?`)) { await store.remove(p.id); renderHome(); } return; }
    const t = e.target.closest('[data-open]'); if (t) location.hash = `#/p/${t.dataset.open}`;
  });
}

/* ---------- routing ---------- */
function openEditor(p) {
  P = normalize(JSON.parse(JSON.stringify(p)));
  S.pat = P.patterns[0].id; S.ch = P.channels[0]?.id || null; S.clip = null; S.sel.clear();
  undoS = []; redoS = []; pendingSnap = null; PB.cursor = 0; PB.mode = 'song'; PR.scrolled = false;
  $('#prScroll').dataset.view = '';
  if (!P.channels.some((c) => c.sample || c.plugin)) { if (!stBar.phone) { UI.files = true; saveUI(); } } // start by bringing sounds in
  $('#home').hidden = true; $('#editor').hidden = false;
  stBar.name(P.name); stBar.state('');
  applyLayout(); renderAll(); ensureSamples();
}
function closeEditor() { tourEnd(); stop(); stopListen(); closePlugMenu(); if ($('#dlgPlug').open) $('#dlgPlug').close(); if (saveT) saveNow(); P = null; $('#editor').hidden = true; }
function route() {
  const m = location.hash.match(/^#\/p\/([\w-]+)/);
  const p = m && store.list.find((x) => x.id === m[1]);
  if (p) { if (!P || P.id !== p.id) { if (P) closeEditor(); openEditor(p); } return; }
  if (P) closeEditor();
  if (m) history.replaceState(null, '', location.pathname);
  $('#editor').hidden = true; $('#home').hidden = false; renderHome();
}

initTopBar(); initItemDialog(); initHome(); initPlaylist(); initPiano(); initNoteTools(); initFiles(); initPlugWin(); initPresets(); initMixer(); initTools(); initTutorial(); initGutters(); initPhone();
addEventListener('hashchange', route);
window.__epm = { get P() { return P; }, S, PB, AU, UI, store, play, stop, exportWav, exportStems, exportMidi, midiFile, parseMidi, importMidiFile, wavBlob, songEnd, splitClips, noteTool, fireStep, buildIndex };
/* ---------- Connect (../studio-link.js) ---------- */
async function openFromConnect(file) {
  const smp = await saveSampleFile(file); if (!smp) return;
  const p = newProject('nothing'), buf = AU.bufs.get(smp.key); p.name = baseName(file.name).slice(0, 80) || p.name;
  await store.save(p); history.replaceState(null, '', location.pathname + location.search + '#/p/' + p.id); if (P) closeEditor(); openEditor(p);
  edit(() => {
    const ch = chan(baseName(file.name), PALETTE[0], { sample: smp }); P.channels.push(ch); S.ch = ch.id;
    P.clips.push({ id: uid(), track: P.tracks[0].id, audio: ch.id, start: 0, len: Math.max(PL.snap, Math.ceil(buf.duration / stepSec() / PL.snap) * PL.snap) });
  });
  IDX = null; saveNow();
}
/* The song as one file: m4a, or a WAV when this browser can't make one and it still fits, or Opus in mp4. */
async function renderForConnect(max, prog) {
  if (!P || !songEnd()) throw new Error('Put something in the playlist first.');
  await ensureSamples(); buildIndex(); if (!hasSound()) throw new Error(NO_SOUND);
  const buf = await renderSong(null, (f) => prog(f * 0.8));
  // the render adds a silent tail for reverbs: keep only what sounds
  const L = buf.getChannelData(0), R = buf.getChannelData(1); let n = buf.length; while (n > 1 && Math.abs(L[n - 1]) < 1e-4 && Math.abs(R[n - 1]) < 1e-4) n--;
  n = Math.min(buf.length, n + Math.round(buf.sampleRate * 0.05));
  const cut = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: buf.sampleRate }); cut.copyToChannel(L.subarray(0, n), 0); cut.copyToChannel(R.subarray(0, n), 1);
  const name = fileSafe(P.name), m4a = async (mux, codec) => { const b = await encodeAudio(cut, mux, codec, (f) => prog(0.8 + f * 0.2)); return b && new File([b], `${name}.m4a`, { type: 'audio/mp4' }); };
  const aac = await m4a('aac', 'mp4a.40.2'); if (aac) return aac;
  if (44 + n * 4 <= max) return new File([wavBlob(cut)], `${name}.wav`, { type: 'audio/wav' });
  return (await m4a('opus', 'opus')) || new File([wavBlob(cut)], `${name}.wav`, { type: 'audio/wav' });
}
window.__musicAuth.then(async (auth) => { await store.init(auth); route(); myPresets.init(auth); stLink.init({ open: openFromConnect, render: renderForConnect }); });
