'use strict';
/* Files panel: open a folder on this computer (File System Access) or use the official EP Music sounds in Cloud (cloud.js, sorted by kind),
   then drag sound files onto the channel list. Double-click/tap a file to add it as a channel. */

const FP_MIME = 'application/x-epm-entry';
const canPick = 'showDirectoryPicker' in window;
const FP = { tab: canPick ? 'folder' : 'cloud', cat: 'All', html: '', ready: false, root: null, pending: null, stack: [], entries: [], lib: [], byId: new Map(), gen: 0, q: '', deep: null, cur: null, inited: false, src: null, playing: null };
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
  FP.deep = null; if (FP.q) scanDeep();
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
/* Search looks through the whole folder, also in folders inside it (the first 8,000 files). */
async function scanDeep() {
  const root = FP.root; if (!root || FP.deep) return; const out = FP.deep = []; let last = 0;
  const walk = async (h, path, d) => {
    try {
      for await (const [name, e] of h.entries()) {
        if (FP.deep !== out || out.length >= 8000) return; if (name.startsWith('.')) continue;
        if (e.kind === 'directory') { if (d < 8) await walk(e, `${path}${name}/`, d + 1); } else { const kind = AUDIO_EXT.test(name) ? 'audio' : isMelName(name) ? 'mel' : ''; if (kind) out.push({ id: 'f:' + uid(), kind, name, path, handle: e }); }
        if (performance.now() - last > 300) { last = performance.now(); renderFiles(); }
      }
    } catch { /* a folder that can't be read */ }
  };
  await walk(root, '', 0); if (FP.deep === out) { out.done = true; renderFiles(); }
}
const searchHit = (e, words) => { const t = `${e.path || ''}${e.name} ${e.cat || ''}`.toLowerCase(); return words.every((w) => t.includes(w)); };
/* The Cloud tab: files in Cloud, then sounds that are only in this browser (kind "This browser" while Cloud works). */
const HERE = 'This browser';
async function refreshLib() {
  await cloudLoad();
  let keys = []; try { keys = await idb.keys('samples'); } catch {}
  const up = CLOUD.on ? cloudEntries() : [], have = new Set(up.map((e) => `${e.name}|${e.cloud.s}`));
  const here = keys.filter((k) => !have.has(String(k).split('|').slice(0, 2).join('|')))
    .map((k) => ({ id: 'l:' + k, kind: 'audio', name: sampleName(k), key: k, cat: CLOUD.on ? HERE : soundCat(sampleName(k)) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  FP.lib = [...up, ...here]; FP.ready = true; drumsChanged();
  if (FP.tab === 'cloud') renderFiles();
}
/* Add files: the admin adds to Cloud (for everyone), anyone else to this browser. */
async function addFiles(list) {
  FP.tab = 'cloud'; await cloudLoad();
  if (CLOUD.admin) { await cloudAdd(list); await refreshLib(); return; }
  const files = list.map((x) => x.file), mels = files.filter((f) => isMelName(f.name)), sounds = files.filter(isAudioFile);
  if (mels.length) await importMelFiles(mels);
  let n = 0; for (const f of sounds) if (await saveSampleFile(f)) n++;
  if (n && CLOUD.on) FP.cat = HERE;
  await refreshLib(); renderFiles();
  if (n) toast(n === 1 ? 'Saved in this browser. Drag it onto the channel list.' : `Saved ${n} files in this browser. Drag them onto the channel list.`);
  else if (!mels.length) toast('No sound files there.');
}

/* Inside one kind every name starts the same ("HI HAT - "): show what comes after it. The tooltip keeps the full name. */
const shortName = (n) => { const i = n.indexOf(' - '); return i > 0 && kindOnly(n.slice(0, i)) === FP.cat && n.length > i + 3 ? n.slice(i + 3) : n; };
function tileHTML(en) {
  const th = en.kind === 'dir' ? `<span class="th">${FOLDER_SVG}</span>` : en.kind === 'mel' ? `<span class="th au mel">${isMidiName(en.name) ? 'M' : 'N'}</span>` : '<span class="th au">&#9835;</span>';
  const tip = en.kind === 'audio' ? ' — click to listen, drag onto the channel list or the playlist' : en.kind === 'mel' ? ' — drag onto the piano panel or double-click to add the notes' : '';
  const add = stBar.phone && en.kind !== 'dir' ? `<button class="ft-add" data-fadd aria-label="Add ${esc(en.name)}">${IC.plus}</button>` : '';
  return `<div class="ft" data-id="${esc(en.id)}"${en.kind !== 'dir' ? ' draggable="true"' : ''} title="${esc(en.name)}${tip}">${th}<span class="nm">${esc(FP.tab === 'cloud' ? shortName(en.short || en.name) : en.name)}</span>${add}</div>`;
}
function renderFiles() {
  const box = $('#fpBody'); if (!box || !P || !UI.files) return;
  const folder = FP.tab === 'folder';
  let h = `<div class="fp-top"><div class="fp-tabs">${canPick ? `<button data-ft="folder" class="${folder ? 'on' : ''}">Folder</button>` : ''}<button data-ft="cloud" class="${folder ? '' : 'on'}">Cloud</button></div>`;
  if (canPick) h += `<button class="fp-ib" data-fa="open" title="Open folder" aria-label="Open folder">${IC.openDir}</button>`;
  h += `<button class="fp-ib" data-fa="add" title="Add files" aria-label="Add files">${IC.plus}</button>${stBar.phone ? `<button class="fp-ib" data-fa="close" aria-label="Close">${IC.x}</button>` : ''}</div>`;
  let entries = [];
  if (folder) {
    if (FP.root) {
      entries = FP.entries;
      h += `<div class="fp-path">${FP.stack.length > 1 ? `<button data-fa="up" aria-label="Back">${IC.back}</button>` : ''}<span>${esc(FP.stack.map((x) => x.name).join('/'))}</span><button data-fa="reload" title="Refresh" aria-label="Refresh">${IC.refresh}</button></div>`;
    }
  } else {
    const all = FP.lib.filter((e) => e.cat !== HERE), main = all.filter((e) => !(e.cloud && DRUMS.includes(e.cat))), local = FP.lib.length > all.length, cats = [...CATS.filter((c) => main.some((e) => e.cat === c)), ...(local ? [HERE] : [])];
    if (FP.cat !== 'All' && !cats.includes(FP.cat)) FP.cat = 'All';
    entries = FP.cat === 'All' ? main : FP.lib.filter((e) => e.cat === FP.cat);
    if (CLOUD.up) h += `<div class="fp-up" id="fpUp"><span></span><button data-fa="stop" title="Stop" aria-label="Stop uploading">${IC.x}</button></div>`;
    if (cats.length > 1 || cats[0] === HERE) h += `<div class="fp-cats" role="group" aria-label="Kind">${['All', ...cats].map((c) => `<button data-fc="${c}" class="${c === FP.cat ? 'on' : ''}" aria-pressed="${c === FP.cat}">${c}</button>`).join('')}</div>`;
    if (all.length > main.length) h += `<button class="fp-drums" data-fa="drums">${PADS}<span>Drums</span><small>${(all.length - main.length).toLocaleString()}</small></button>`;
  }
  const words = FP.q.toLowerCase().split(/\s+/).filter(Boolean), pool = words.length ? (folder ? FP.deep || [] : FP.lib) : null; let more = 0;
  if (pool) { const hit = pool.filter((e) => searchHit(e, words)); entries = hit.slice(0, 300); more = hit.length - entries.length; }
  FP.byId = new Map([...FP.entries, ...(FP.deep || []), ...FP.lib].map((e) => [e.id, e]));
  let grid;
  if (folder && !FP.root) grid = `<div class="fp-msg"><button class="w-btn w-in small" data-fa="${FP.pending ? 'reconnect' : 'open'}">${FP.pending ? `Open ${esc(FP.pending.name)}` : 'Open folder'}</button></div>`;
  else if (!folder && !FP.ready) grid = '<div class="fp-msg">Loading</div>';
  else if (pool && !entries.length) grid = `<div class="fp-msg">${folder && !FP.deep?.done ? 'Searching' : 'Nothing found'}</div>`;
  else if (!folder && !entries.length && (CLOUD.up || FP.lib.some((e) => e.cloud))) grid = '';
  else if (!entries.length) grid = `<div class="fp-msg">${folder ? 'No sound files here' : `<button class="w-btn w-in small" data-fa="add">Add files</button>`}</div>`;
  else grid = entries.map(tileHTML).join('') + (more ? `<div class="fp-msg">${more.toLocaleString()} more. Type more to narrow it down.</div>` : '');
  h += `<div class="fp-grid">${grid}</div>`;
  // renderAll() runs after every edit: leave the list (and its scroll) alone when nothing here changed
  if (h !== FP.html || !box.firstChild) {
    const view = `${FP.tab}|${FP.cat}|${FP.stack.length}|${FP.q}`, top = FP.view === view ? $('.fp-grid', box)?.scrollTop || 0 : 0;
    box.innerHTML = FP.html = h; FP.view = view; $('.fp-grid', box).scrollTop = top;
  }
  $('#fpFind').hidden = folder && !FP.root;
  $$('.ft', box).forEach((x) => { x.classList.toggle('playing', x.dataset.id === FP.playing); x.classList.toggle('cur', x.dataset.id === FP.cur); });
  cloudProgress();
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

/* ---------- the list with the keyboard: arrows go through it and play each sound, Enter adds it ---------- */
function pickFile(el, play) { if (!el) return; FP.cur = el.dataset.id; S.focus = 'files'; $$('#fp .ft.cur').forEach((x) => x.classList.remove('cur')); el.classList.add('cur'); el.scrollIntoView({ block: 'nearest' }); const en = FP.byId.get(FP.cur); if (play && en) { if (en.kind === 'audio') { if (FP.playing !== en.id) listen(en); } else stopListen(); } }
async function useFile(en) {
  if (!en) return; stopListen(); if (en.kind === 'dir') { FP.stack.push(en.handle); await loadDir(); return; }
  if (en.kind === 'mel') { try { await importMelFiles([await en.handle.getFile()]); } catch { toast(`Couldn’t read ${en.name}.`); } return; }
  dropSamples(await fpSamples([en.id]), null); toast(`Added ${baseName(en.name)}.`);
}
function filesKey(e) {
  if (S.focus !== 'files' || !UI.files || e.ctrlKey || e.metaKey || e.altKey) return false;
  const all = $$('#fp .ft'), i = all.findIndex((x) => x.dataset.id === FP.cur); if (!all.length || i < 0) return false;
  if (e.key === 'Enter') { useFile(FP.byId.get(FP.cur)).then(() => { S.focus = 'files'; }); return true; }
  if (e.key === 'Escape') { S.focus = null; FP.cur = null; stopListen(); renderFiles(); return true; }
  const cols = Math.max(1, all.findIndex((x) => x.offsetTop > all[0].offsetTop) === -1 ? all.length : all.findIndex((x) => x.offsetTop > all[0].offsetTop)), d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key]; if (!d) return false;
  pickFile(all[clamp(i + d, 0, all.length - 1)], true); return true;
}
function initFiles() {
  const fp = $('#fp'), q = $('#fpQ');
  q.addEventListener('input', () => { FP.q = q.value.trim(); $('#fpQx').hidden = !q.value; if (FP.q && FP.tab === 'folder') scanDeep(); renderFiles(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; q.dispatchEvent(new Event('input')); q.blur(); } else if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); q.blur(); pickFile($('#fp .ft'), true); } });
  $('#fpQx').innerHTML = IC.x; $('#fpQx').addEventListener('click', () => { q.value = ''; q.dispatchEvent(new Event('input')); q.focus(); });
  document.addEventListener('pointerdown', (e) => { if (S.focus === 'files' && !e.target.closest('#fp')) S.focus = null; }, true);
  fp.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-ft]');
    if (t) { FP.tab = t.dataset.ft; stopListen(); if (FP.q && FP.tab === 'folder') scanDeep(); renderFiles(); return; }
    const c = e.target.closest('[data-fc]');
    if (c) { FP.cat = c.dataset.fc; stopListen(); renderFiles(); return; }
    const b = e.target.closest('[data-fa]');
    if (b) {
      const a = b.dataset.fa;
      if (a === 'close') { stopListen(); return showFiles(false); }
      if (a === 'open') return openFolder();
      if (a === 'reconnect') return reconnect();
      if (a === 'add') return $('#addIn').click();
      if (a === 'drums') { stopListen(); return openDrums(); }
      if (a === 'up') { FP.stack.pop(); return loadDir(); }
      if (a === 'reload') return loadDir();
      if (a === 'stop' && CLOUD.up) CLOUD.up.stop = true;
      return;
    }
    const tile = e.target.closest('.ft'); if (!tile) return;
    const en = FP.byId.get(tile.dataset.id); if (!en) return;
    if (en.kind === 'dir') { stopListen(); FP.stack.push(en.handle); return loadDir(); }
    const add = !!e.target.closest('[data-fadd]'); pickFile(tile);
    if (en.kind === 'mel') { if (add || dbl('fp' + en.id)) try { await importMelFiles([await en.handle.getFile()]); } catch { toast(`Couldn’t read ${en.name}.`); } return; }
    if (add) { stopListen(); dropSamples(await fpSamples([en.id]), null); toast(`Added ${baseName(en.name)}.`); return; }
    if (dbl('fp' + en.id)) { stopListen(); dropSamples(await fpSamples([en.id]), null); return; }
    listen(en);
  });
  fp.addEventListener('dragstart', (e) => {
    const tile = e.target.closest('.ft[draggable]'); if (!tile) return;
    e.dataTransfer.setData(FP_MIME, tile.dataset.id);
    e.dataTransfer.setData('text/plain', FP.byId.get(tile.dataset.id)?.name || '');
    e.dataTransfer.effectAllowed = 'copy';
  });
  fp.addEventListener('contextmenu', (e) => {
    const tile = e.target.closest('.ft'), en = tile && FP.byId.get(tile.dataset.id); if (!en || !en.cloud || !CLOUD.admin) return;
    e.preventDefault(); cloudMenu(tile, en);
  });
  // files, folders and .zip kits dropped on the panel are added
  const files = (dt) => [...dt.types].includes('Files');
  fp.addEventListener('dragover', (e) => { if (!files(e.dataTransfer)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; fp.classList.add('drop'); });
  fp.addEventListener('dragleave', (e) => { if (!fp.contains(e.relatedTarget)) fp.classList.remove('drop'); });
  fp.addEventListener('drop', async (e) => {
    fp.classList.remove('drop'); if (!files(e.dataTransfer)) return; e.preventDefault();
    addFiles(await droppedFiles(e.dataTransfer));
  });
  $('#addIn').addEventListener('change', (e) => {
    const list = [...e.target.files].map((file) => ({ file, dir: '' })); e.target.value = '';
    if (list.length) addFiles(list);
  });
}
