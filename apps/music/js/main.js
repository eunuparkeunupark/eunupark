'use strict';
/* Home, routing, top bar, dialogs, keyboard. */

const UI = (() => { try { return { pl: true, pr: true, files: false, tab: 'piano', ...JSON.parse(localStorage.getItem('epmusic-ui') || '{}') }; } catch { return { pl: true, pr: true, tab: 'piano' }; } })();
delete UI.pats; // the pattern list is always shown
if (UI.tab !== 'piano' && UI.tab !== 'each') UI.tab = 'piano';
const saveUI = () => { try { localStorage.setItem('epmusic-ui', JSON.stringify(UI)); } catch {} };

function applyLayout() {
  $('#pl').hidden = !UI.pl; $('#pr').hidden = !UI.pr; $('#fp').hidden = !UI.files;
  if (UI.files) initFolder();
  $('#pl').style.flex = '1 1 0'; $('#pr').style.flex = UI.pl ? '1.25 1 0' : '1 1 0';
  $$('.ed-top [data-ui]').forEach((b) => b.classList.toggle('on', !!UI[b.dataset.ui]));
}
function setMode(m) { PB.mode = m; renderTransport(); }

function renderTransport() {
  if (!P) return;
  const b = $('#bPlay'); b.innerHTML = PB.on ? IC.stop : IC.play; b.title = PB.on ? 'Stop (Space)' : 'Play (Space)'; b.classList.toggle('on', PB.on);
  $('#bBpm').innerHTML = `${P.bpm}<br>BPM`;
  $('#bMode').textContent = PB.mode === 'song' ? 'SONG' : 'PAT';
  $('#edName').textContent = P.name;
  $('#edTime').textContent = fmtTime(songEnd() * stepSec());
}
function drawPlayhead() { if (!P) return; drawPlaylistHead(); drawPianoHead(); }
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
    const pl = d.plugin && PLUGINS[d.plugin.id];
    $('#iSmp').hidden = !!d.plugin; $('#iPlug').hidden = !d.plugin;
    if (d.plugin) {
      d.plugin.params = plugParams(d);
      $('#iPlugName').textContent = pl ? pl.name : `${d.plugin.id} (not available)`;
      $('#iKnobs').innerHTML = (pl ? pl.params : []).map((x) => `<div class="dl-row"><label for="k_${x.key}">${esc(x.label)}</label><input type="range" id="k_${x.key}" data-k="${x.key}" min="${x.min}" max="${x.max}" step="${x.step}" value="${d.plugin.params[x.key]}"><span class="kv">${esc(String(x.fmt(d.plugin.params[x.key])))}</span></div>`).join('');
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
  $('#iKnobs').addEventListener('input', (e) => {
    const k = e.target.dataset.k, d = ITEM.draft; if (!k || !d.plugin) return;
    const x = PLUGINS[d.plugin.id].params.find((q) => q.key === k);
    d.plugin.params[k] = +e.target.value; e.target.nextElementSibling.textContent = x.fmt(+e.target.value);
  });
  $('#iKnobs').addEventListener('change', () => preview(ITEM.draft, 60, 4));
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
  $('#bExport').innerHTML = IC.download; $('#bSettings').innerHTML = IC.gear;
  $$('.ed-top [data-ui]').forEach((b) => b.addEventListener('click', () => {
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
  $('#bExport').addEventListener('click', () => { if (PB.on) stop(); exportWav().catch((e) => { console.error(e); toast('Export failed.'); }); });
  $('#bSettings').addEventListener('click', () => openSettings(false));
  $('#sOk').addEventListener('click', () => {
    const name = $('#sName').value.trim() || P.name, bpm = clamp(Math.round(+$('#sBpm').value || P.bpm), 40, 300);
    edit(() => { P.name = name; P.bpm = bpm; }); $('#dlgSettings').close();
  });
  $('#sHome').addEventListener('click', () => { $('#dlgSettings').close(); location.hash = ''; });
  $$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
}
function openSettings(bpm) { $('#sName').value = P.name; $('#sBpm').value = P.bpm; $('#dlgSettings').showModal(); if (bpm) { $('#sBpm').focus(); $('#sBpm').select(); } }

addEventListener('keydown', (e) => {
  if (!P || $('#editor').hidden || document.querySelector('dialog[open]')) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.code === 'Space') { e.preventDefault(); PB.on ? stop() : play(); }
  else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (S.note != null && UI.pr) { e.preventDefault(); deleteNote(S.note); }
    else if (S.clip) { e.preventDefault(); const id = S.clip; S.clip = null; edit(() => { P.clips = P.clips.filter((c) => c.id !== id); }); }
  }
});

/* ---------- home ---------- */
function renderHome() {
  $('#newRow').innerHTML = [['nothing', 'Nothing'], ['preset1', 'Preset 1'], ['preset2', 'Preset 2']]
    .map(([k, n]) => `<button class="tile" data-new="${k}"><span class="ar">${n}</span></button>`).join('');
  const list = [...store.list].sort((a, b) => (b.updated || 0) - (a.updated || 0));
  $('#recRow').innerHTML = list.length ? list.map((p) => `<div class="tile" role="button" tabindex="0" data-open="${p.id}"><span class="nm">${esc(p.name)}</span><span class="du">${p.bpm}bpm | ${fmtTime(p.duration || 0)}</span><button class="x" data-del="${p.id}" title="Delete" aria-label="Delete">${IC.x}</button></div>`).join('')
    : '<div class="empty">Your projects show up here.</div>';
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
  $('#recRow').addEventListener('keydown', (e) => { const t = e.target.closest('[data-open]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); location.hash = `#/p/${t.dataset.open}`; } });
}

/* ---------- routing ---------- */
function openEditor(p) {
  P = normalize(JSON.parse(JSON.stringify(p)));
  S.pat = P.patterns[0].id; S.ch = P.channels[0]?.id || null; S.clip = null; S.note = null;
  undoS = []; redoS = []; pendingSnap = null; PB.cursor = 0; PB.mode = 'song'; PR.scrolled = false;
  $('#prScroll').dataset.view = '';
  if (!P.channels.some((c) => c.sample || c.plugin)) { UI.files = true; saveUI(); } // start by bringing sounds in
  $('#home').hidden = true; $('#editor').hidden = false;
  applyLayout(); renderAll(); ensureSamples();
}
function closeEditor() { stop(); stopListen(); closePlugMenu(); if (saveT) saveNow(); P = null; $('#editor').hidden = true; }
function route() {
  const m = location.hash.match(/^#\/p\/([\w-]+)/);
  const p = m && store.list.find((x) => x.id === m[1]);
  if (p) { if (!P || P.id !== p.id) { if (P) closeEditor(); openEditor(p); } return; }
  if (P) closeEditor();
  if (m) history.replaceState(null, '', location.pathname);
  $('#editor').hidden = true; $('#home').hidden = false; renderHome();
}

initTopBar(); initItemDialog(); initHome(); initPlaylist(); initPiano(); initFiles();
addEventListener('hashchange', route);
window.__epm = { get P() { return P; }, S, PB, AU, UI, store, play, stop, exportWav, wavBlob, songEnd };
window.__musicAuth.then(async (auth) => { await store.init(auth); route(); });
