'use strict';
/* Files panel: open a folder on this computer (File System Access) or use the sounds already in this
   browser (Library), then drag sound files onto the channel list. Double-click/tap a file to add it as a channel. */

const FP_MIME = 'application/x-epm-entry';
const canPick = 'showDirectoryPicker' in window;
const FP = { tab: canPick ? 'folder' : 'library', root: null, pending: null, stack: [], entries: [], lib: [], byId: new Map(), gen: 0, inited: false, src: null, playing: null };
const FOLDER_SVG = '<svg viewBox="0 0 52 40" aria-hidden="true"><path d="M2 6a3 3 0 0 1 3-3h13l4 4h25a3 3 0 0 1 3 3v3H2z" fill="#5f93c9"/><path d="M1 13h50l-3 24a3 3 0 0 1-3 2.6H7A3 3 0 0 1 4 37z" fill="#6fa8dc"/></svg>';

async function initFolder() {
  if (FP.inited) return; FP.inited = true;
  refreshLib();
  if (!canPick) return;
  let h = null; try { h = await idb.get('handles', 'root'); } catch {}
  if (!h) return;
  try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') { FP.root = h; FP.stack = [h]; await loadDir(); return; } } catch {}
  FP.pending = h; renderFiles();
}
async function openFolder() {
  try {
    const h = await window.showDirectoryPicker({ id: 'epmusic', mode: 'read' });
    FP.root = h; FP.pending = null; FP.stack = [h]; FP.tab = 'folder';
    idb.put('handles', 'root', h).catch(() => {});
    await loadDir();
  } catch (e) { if (e && e.name !== 'AbortError') toast('Couldn’t open that folder.'); }
}
async function reconnect() {
  const h = FP.pending; if (!h) return;
  try { if ((await h.requestPermission({ mode: 'read' })) === 'granted') { FP.root = h; FP.pending = null; FP.stack = [h]; await loadDir(); } }
  catch { toast('Couldn’t open that folder.'); }
}
async function loadDir() {
  const h = FP.stack[FP.stack.length - 1], gen = ++FP.gen, out = [];
  try {
    for await (const [name, e] of h.entries()) {
      if (name.startsWith('.')) continue;
      if (e.kind === 'directory') out.push({ id: 'f:' + uid(), kind: 'dir', name, handle: e });
      else if (AUDIO_EXT.test(name)) out.push({ id: 'f:' + uid(), kind: 'audio', name, handle: e });
      else if (/\.(epmn|midi?)$/i.test(name)) out.push({ id: 'f:' + uid(), kind: 'mel', name, handle: e });
    }
  } catch { toast('Couldn’t read that folder.'); }
  if (gen !== FP.gen) return;
  out.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.kind === 'dir' ? -1 : 1));
  FP.entries = out; renderFiles();
}
async function refreshLib() {
  let keys = []; try { keys = await idb.keys('samples'); } catch {}
  FP.lib = keys.map((k) => ({ id: 'l:' + k, kind: 'audio', name: sampleName(k), key: k }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (FP.tab === 'library') renderFiles();
}

function tileHTML(en) {
  const th = en.kind === 'dir' ? `<span class="th">${FOLDER_SVG}</span>` : en.kind === 'mel' ? `<span class="th au mel">${isMidiName(en.name) ? 'M' : 'N'}</span>` : '<span class="th au">&#9835;</span>';
  const tip = en.kind === 'audio' ? ' — click to listen, drag onto the channel list or the playlist' : en.kind === 'mel' ? ' — drag onto the piano panel or double-click to add the notes' : '';
  return `<div class="ft${FP.playing === en.id ? ' playing' : ''}" data-id="${esc(en.id)}"${en.kind !== 'dir' ? ' draggable="true"' : ''} title="${esc(en.name)}${tip}">${th}<span class="nm">${esc(en.name)}</span></div>`;
}
function renderFiles() {
  const box = $('#fpBody'); if (!box || !P || !UI.files) return;
  const folder = FP.tab === 'folder';
  let h = `<div class="fp-top"><div class="fp-tabs">${canPick ? `<button data-ft="folder" class="${folder ? 'on' : ''}">Folder</button>` : ''}<button data-ft="library" class="${folder ? '' : 'on'}">Library</button></div>`;
  if (canPick) h += `<button class="fp-ib" data-fa="open" title="Open folder" aria-label="Open folder">${IC.openDir}</button>`;
  h += `<button class="fp-ib" data-fa="add" title="Add files" aria-label="Add files">${IC.plus}</button></div>`;
  let entries = [];
  if (folder) {
    if (FP.root) {
      entries = FP.entries;
      h += `<div class="fp-path">${FP.stack.length > 1 ? `<button data-fa="up" aria-label="Back">${IC.back}</button>` : ''}<span>${esc(FP.stack.map((x) => x.name).join('/'))}</span><button data-fa="reload" title="Refresh" aria-label="Refresh">${IC.refresh}</button></div>`;
    }
  } else entries = FP.lib;
  FP.byId = new Map([...FP.entries, ...FP.lib].map((e) => [e.id, e]));
  let grid;
  if (folder && !FP.root) grid = `<div class="fp-msg"><button class="w-btn w-in small" data-fa="${FP.pending ? 'reconnect' : 'open'}">${FP.pending ? `Open ${esc(FP.pending.name)}` : 'Open folder'}</button></div>`;
  else if (!entries.length) grid = `<div class="fp-msg">${folder ? 'No sound files here' : `<button class="w-btn w-in small" data-fa="add">Add files</button>`}</div>`;
  else grid = entries.map(tileHTML).join('');
  box.innerHTML = h + `<div class="fp-grid">${grid}</div>`;
}

/* ---------- listen ---------- */
function stopListen() { if (FP.src) { try { FP.src.stop(); } catch {} FP.src = null; } const was = FP.playing; FP.playing = null; if (was) $$('#fp .ft.playing').forEach((x) => x.classList.remove('playing')); }
async function bufferOf(en) {
  if (en.key) return loadSample(en.key);
  if (en.buf) return en.buf;
  const f = await en.handle.getFile();
  return (en.buf = await actx().decodeAudioData(await f.arrayBuffer()));
}
async function listen(en) {
  if (FP.playing === en.id) { stopListen(); return; }
  stopListen(); FP.playing = en.id;
  $$('#fp .ft').forEach((x) => x.classList.toggle('playing', x.dataset.id === en.id));
  try {
    const buf = await bufferOf(en); if (FP.playing !== en.id || !buf) return;
    const ctx = actx(), s = ctx.createBufferSource(); s.buffer = buf; s.connect(AU.master); s.start();
    s.onended = () => { if (FP.src === s) stopListen(); };
    FP.src = s;
  } catch (e) { console.error(e); toast(`Couldn’t play ${en.name}.`); stopListen(); }
}

/* Turn panel entries (drag payload ids) into saved samples {key, name}. */
async function fpSamples(ids) {
  const out = [];
  for (const id of ids) {
    const en = FP.byId.get(id); if (!en || en.kind !== 'audio') continue;
    if (en.key) { if (await loadSample(en.key)) out.push({ key: en.key, name: en.name }); continue; }
    try { const s = await saveSampleFile(await en.handle.getFile()); if (s) out.push(s); } catch { toast(`Couldn’t read ${en.name}.`); }
  }
  refreshLib();
  return out;
}

function initFiles() {
  const fp = $('#fp');
  fp.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-ft]');
    if (t) { FP.tab = t.dataset.ft; stopListen(); renderFiles(); return; }
    const b = e.target.closest('[data-fa]');
    if (b) {
      const a = b.dataset.fa;
      if (a === 'open') return openFolder();
      if (a === 'reconnect') return reconnect();
      if (a === 'add') return $('#addIn').click();
      if (a === 'up') { FP.stack.pop(); return loadDir(); }
      if (a === 'reload') return loadDir();
      return;
    }
    const tile = e.target.closest('.ft'); if (!tile) return;
    const en = FP.byId.get(tile.dataset.id); if (!en) return;
    if (en.kind === 'dir') { stopListen(); FP.stack.push(en.handle); return loadDir(); }
    if (en.kind === 'mel') { if (dbl('fp' + en.id)) try { await importMelFiles([await en.handle.getFile()]); } catch { toast(`Couldn’t read ${en.name}.`); } return; }
    if (dbl('fp' + en.id)) { stopListen(); dropSamples(await fpSamples([en.id]), null); return; }
    listen(en);
  });
  fp.addEventListener('dragstart', (e) => {
    const tile = e.target.closest('.ft[draggable]'); if (!tile) return;
    e.dataTransfer.setData(FP_MIME, tile.dataset.id);
    e.dataTransfer.setData('text/plain', FP.byId.get(tile.dataset.id)?.name || '');
    e.dataTransfer.effectAllowed = 'copy';
  });
  $('#addIn').addEventListener('change', async (e) => {
    const mels = [...e.target.files].filter((f) => isMelName(f.name)); if (mels.length) await importMelFiles(mels);
    const files = [...e.target.files].filter(isAudioFile); e.target.value = '';
    if (!files.length) return;
    for (const f of files) await saveSampleFile(f);
    FP.tab = 'library'; await refreshLib(); renderFiles();
    toast(files.length === 1 ? 'Added to Library. Drag it onto the channel list.' : `Added ${files.length} files to Library. Drag them onto the channel list.`);
  });
}
