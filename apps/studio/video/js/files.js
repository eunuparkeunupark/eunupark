'use strict';
// Video Edit — files panel. Classic scripts share one global scope (loaded in order from index.html).
/* ================= files panel ================= */
const canPick = 'showDirectoryPicker' in window;
const FP = { mode: canPick ? 'folder' : 'project', root: null, pendingRoot: null, stack: [], entries: [], sel: null, drag: null, gen: 0, urls: [] };
async function initFolder() {
  if (!canPick || FP.root) return;
  let h = null; try { h = await idb.get('handles', 'root'); } catch {}
  if (!h) return;
  try { if ((await h.queryPermission({ mode: 'read' })) === 'granted') { FP.root = h; FP.stack = [h]; await loadDir(); return; } } catch {}
  FP.pendingRoot = h; renderFiles();
}
async function openFolder() {
  try {
    const h = await window.showDirectoryPicker({ id: 'epvideo', mode: 'read' });
    FP.root = h; FP.pendingRoot = null; FP.stack = [h]; FP.mode = 'folder';
    idb.put('handles', 'root', h).catch(() => {});
    await loadDir();
  } catch (e) { if (e && e.name !== 'AbortError') toast('Couldn’t open that folder.'); }
}
async function reconnect() {
  const h = FP.pendingRoot; if (!h) return;
  try { if ((await h.requestPermission({ mode: 'read' })) === 'granted') { FP.root = h; FP.pendingRoot = null; FP.stack = [h]; await loadDir(); } } catch { toast('Couldn’t open that folder.'); }
}
async function loadDir() {
  const h = FP.stack[FP.stack.length - 1]; const gen = ++FP.gen;
  FP.urls.forEach((u) => URL.revokeObjectURL(u)); FP.urls = [];
  const out = [];
  try {
    for await (const [name, e] of h.entries()) {
      if (name.startsWith('.')) continue;
      if (e.kind === 'directory') out.push({ id: uid(), kind: 'dir', name, handle: e });
      else { const k = kindByExt(name); if (k) out.push({ id: uid(), kind: k, name, handle: e }); }
    }
  } catch { toast('Couldn’t read that folder.'); }
  if (gen !== FP.gen) return;
  out.sort((a, b) => (a.kind === 'dir') === (b.kind === 'dir') ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.kind === 'dir' ? -1 : 1);
  FP.entries = out; FP.sel = null; renderFiles(); loadThumbs(gen);
}
async function loadThumbs(gen) {
  for (const en of FP.entries.slice(0, 120)) {
    if (gen !== FP.gen) return;
    if (en.kind !== 'image' && en.kind !== 'video') continue;
    try {
      if (en.kind === 'image') { const f = await en.handle.getFile(); const u = URL.createObjectURL(f); FP.urls.push(u); en.thumb = u; }
      else { const m = await entryMedia(en); en.thumb = m && m.thumb; }
    } catch {}
    if (gen !== FP.gen) return;
    const img = $(`#fp .ft[data-id="${en.id}"] img`); if (img && en.thumb) { img.src = en.thumb; img.hidden = false; }
  }
}
async function entryMedia(en) {
  if (en.m) return en.m;
  if (en.handle) { try { const f = await en.handle.getFile(); en.m = await probe(f); } catch { return null; } }
  return en.m || null;
}
function projectEntries() {
  const keys = new Set([...(P ? P.clips.filter((c) => c.media).map((c) => c.media.key) : []), ...SESSION]);
  return [...keys].map((k) => MEDIA.get(k)).filter((m) => m && !m.missing && !m.live).map((m) => ({ id: 'm:' + m.key, kind: m.kind, name: m.name, m, thumb: m.thumb }));
}
function tileHTML(en) {
  let th;
  if (en.kind === 'dir') th = FOLDER_TILE;
  else if (en.kind === 'audio') th = `<span class="note">${IC.note}</span>`;
  else th = `<img alt=""${en.thumb ? ` src="${esc(en.thumb)}"` : ' hidden'}>${en.kind === 'video' ? `<span class="play">${PLAYTRI}</span>` : ''}`;
  return `<div class="ft k-${en.kind}${FP.sel === en.id ? ' sel' : ''}" data-id="${esc(en.id)}"${en.kind !== 'dir' ? ' draggable="true"' : ''} title="${esc(en.name)}"><div class="th">${th}</div><span class="nm">${esc(en.name)}</span></div>`;
}
function renderFiles() {
  const box = $('#fpBody'); if (!P || !LAY.files || !box || (UI.rail !== 'media' && UI.rail !== 'audio')) return;
  const inFolder = FP.mode === 'folder';
  let entries = inFolder ? FP.entries : projectEntries();
  if (UI.rail === 'audio') entries = entries.filter((en) => en.kind === 'audio' || en.kind === 'dir');
  let top = `<div class="fp-top"><div class="fp-tabs">${canPick ? `<button data-fmode="folder" class="${inFolder ? 'on' : ''}">Folder</button>` : ''}<button data-fmode="project" class="${!inFolder ? 'on' : ''}">Project</button></div>`;
  if (canPick) top += `<button class="fp-ib" data-fa="open" title="Open folder" aria-label="Open folder">${IC.openDir}</button>`;
  top += `<button class="fp-ib" data-fa="add" title="Add files" aria-label="Add files">${IC.plus}</button></div>`;
  let path = '';
  if (inFolder && FP.root) path = `<div class="fp-path">${FP.stack.length > 1 ? `<button data-fa="up" aria-label="Back">${IC.back}</button>` : ''}<span>${esc(FP.stack.map((h) => h.name).join('/'))}</span><button data-fa="reload" aria-label="Refresh" title="Refresh">${IC.refresh}</button></div>`;
  let grid;
  if (inFolder && !FP.root) {
    grid = FP.pendingRoot
      ? `<div class="fp-msg"><button class="w-btn w-in w-sm" data-fa="reconnect">Open ${esc(FP.pendingRoot.name)}</button></div>`
      : `<div class="fp-msg"><button class="w-btn w-in w-sm" data-fa="open">Open folder</button></div>`;
  } else if (!entries.length) grid = `<div class="fp-msg">${inFolder ? (UI.rail === 'audio' ? 'No audio here' : 'No media here') : `<button class="w-btn w-in w-sm" data-fa="add">Add files</button>`}</div>`;
  else grid = entries.map(tileHTML).join('');
  box.innerHTML = top + path + `<div class="fp-grid">${grid}</div><div class="fp-info" id="fpInfo" hidden></div>`;
  renderInfo();
}
const findEntry = (id) => (FP.mode === 'folder' ? FP.entries : projectEntries()).find((e) => e.id === id);
async function renderInfo() {
  const box = $('#fpInfo'); if (!box) return;
  const en = FP.sel && findEntry(FP.sel); if (!en || en.kind === 'dir') { box.hidden = true; return; }
  const m = await entryMedia(en); if (!m || FP.sel !== en.id) return;
  let pvw;
  if (m.kind === 'image') pvw = `<div class="pvw"><img src="${esc(m.url)}" alt=""></div>`;
  else if (m.kind === 'video') pvw = `<div class="pvw" data-fa="pv"><video src="${esc(m.url)}" playsinline preload="metadata"${m.thumb ? ` poster="${esc(m.thumb)}"` : ''}></video><span class="play">${PLAYTRI}</span></div>`;
  else pvw = `<div class="pvw audio" data-fa="pv"><audio src="${esc(m.url)}" preload="metadata"></audio>${IC.note}<span class="play" style="display:none"></span></div>`;
  box.innerHTML = `${pvw}<b title="${esc(m.name)}">${esc(m.name)}</b><small>${fmtDate(m.lastModified)}</small>${m.duration ? `<small>${fmt(m.duration)}</small>` : m.w ? `<small>${m.w}×${m.h}</small>` : ''}<small>${fmtSize(m.size)}</small>${m.error ? '<small style="color:#a33">Can’t play here</small>' : `<button class="w-btn w-in w-sm add" data-fa="place">Add to timeline</button>`}`;
  box.hidden = false;
}
$('#fp').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-fmode],[data-fa]');
  if (b && b.dataset.fmode) { FP.mode = b.dataset.fmode; FP.sel = null; renderFiles(); if (FP.mode === 'folder' && FP.root && !FP.entries.length) loadDir(); return; }
  if (b) {
    const a = b.dataset.fa;
    if (a === 'open') return openFolder();
    if (a === 'reconnect') return reconnect();
    if (a === 'add') return $('#fileIn').click();
    if (a === 'up') { FP.stack.pop(); return loadDir(); }
    if (a === 'reload') return loadDir();
    if (a === 'place') { const en = findEntry(FP.sel); const m = en && await entryMedia(en); if (m) placeAtPlayhead(m); return; }
    if (a === 'pv') { const el = $('video,audio', b); if (el) { if (el.paused) { el.play().catch(() => {}); $('.play', b).style.visibility = 'hidden'; el.onpause = el.onended = () => { $('.play', b).style.visibility = ''; }; } else el.pause(); } return; }
  }
  const t = e.target.closest('.ft'); if (!t) return;
  const en = findEntry(t.dataset.id); if (!en) return;
  if (stBar.phone) { // one tap: open the folder, or put the file on the timeline
    if (en.kind === 'dir') { FP.stack.push(en.handle); return loadDir(); }
    const m = await entryMedia(en); if (m) { closeSheet(); placeAtPlayhead(m); } return;
  }
  if (en.kind === 'dir') return;
  FP.sel = en.id; $$('#fp .ft').forEach((x) => x.classList.toggle('sel', x === t)); renderInfo();
});
$('#fp').addEventListener('dblclick', async (e) => {
  if (stBar.phone) return;
  const t = e.target.closest('.ft'); if (!t) return;
  const en = findEntry(t.dataset.id); if (!en) return;
  if (en.kind === 'dir') { FP.stack.push(en.handle); return loadDir(); }
  const m = await entryMedia(en); if (m) placeAtPlayhead(m);
});
$('#fp').addEventListener('dragstart', (e) => {
  if (e.target.closest && e.target.closest('[data-fav]')) { e.preventDefault(); return; }
  const ac = e.target.closest('.ac');
  if (ac) { FP.drag = { asset: ac.dataset.asset, id: ac.dataset.id }; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', ac.title || ac.dataset.id); return; }
  const t = e.target.closest('.ft'); if (!t) return;
  const en = findEntry(t.dataset.id); if (!en || en.kind === 'dir') { e.preventDefault(); return; }
  FP.drag = en; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', en.name);
  entryMedia(en);
});
$('#fp').addEventListener('dragend', () => { setTimeout(() => { FP.drag = null; }, 0); $$('.tl-lane.drop').forEach((l) => l.classList.remove('drop')); });
function placeAtPlayhead(m) { placeMedia(m, prefTrack(m.kind), T); }
$('#fileIn').addEventListener('change', async (e) => {
  const files = [...e.target.files]; e.target.value = '';
  const got = [];
  for (const f of files) { if (!kindOf(f.type, f.name)) continue; const m = await probe(f); SESSION.add(m.key); got.push(m); }
  if (stBar.phone && got.length) { // picked from the phone: straight onto the timeline, one after another
    closeSheet(); let t = T; for (const m of got) { const c = placeMedia(m, prefTrack(m.kind), t); if (c) t = c.start + c.dur; }
  }
  FP.mode = 'project'; if (UI.rail !== 'media' && UI.rail !== 'audio') UI.rail = 'media'; renderAssets();
});
// don't let the browser open files dropped outside the timeline
addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
addEventListener('drop', (e) => { if (!e.target.closest || !e.target.closest('.tl-lane')) e.preventDefault(); });

/* ================= asset rail (미디어 · 텍스트 · 오디오 · 효과 · 전환 · 필터) ================= */
const RAIL = [['media', IC.media, '미디어'], ['text', IC.text, '텍스트'], ['audio', IC.note, '오디오'], ['fx', IC.sparkle, '효과'], ['trans', IC.trans, '전환'], ['filter', IC.filter, '필터']];
function renderAssets() {
  if (!P || !LAY.files) return;
  $('#rail').innerHTML = RAIL.map(([k, ic, l]) => `<button data-rail="${k}" class="${UI.rail === k ? 'on' : ''}" title="${l}" aria-label="${l}" aria-pressed="${UI.rail === k}">${ic}<span>${l}</span></button>`).join('');
  const box = $('#fpBody');
  if (UI.rail === 'media' || UI.rail === 'audio') { renderFiles(); return; }
  const card = (asset, id, label, th, d) => `<button class="ac" draggable="true" data-asset="${asset}" data-id="${esc(id)}" title="${esc(d ? `${label} · ${d}` : label)}"><canvas width="${TW}" height="${TH}" data-th="${th}"></canvas>${favStar(th)}<span>${esc(label)}</span></button>`;
  let h = '', hint = '';
  if (UI.rail === 'text') { h = favWrap('tx', TEXT_PRESETS.map((p) => [p.id, card('text', p.id, p.label, 'tx:' + p.id)]), 'ac-grid'); hint = '클릭하면 재생 위치에 추가 · 트랙으로 끌어 놓기'; }
  else if (UI.rail === 'fx') { h = favWrap('fx', EFFECTS_UI.map((d) => [d.id, card('fx', d.id, d.label, 'fx:' + d.id)]), 'ac-grid'); hint = '선택한 클립에 적용 · 없으면 조정 레이어'; }
  else if (UI.rail === 'trans') { h = favWrap('tr', TRANSITIONS.map(([id, l]) => [id, card('trans', id, l, 'tr:' + id)]), 'ac-grid'); hint = '재생 위치에 가까운 컷에 적용 · 컷으로 끌어 놓기'; }
  else { h = lookGrid((l) => card('look', l.id, l.label, 'look:' + l.id, l.d), 'ac-grid'); hint = '선택한 클립에 적용 · 없으면 조정 레이어'; }
  box.innerHTML = (UI.rail === 'text' ? '<button class="fp-auto" data-autosub>자동 자막 (음성 인식)</button>' : '') + `<p class="fp-hint">${hint}</p><div class="ac-scroll">${h}</div>`;
  requestAnimationFrame(() => $$('#fpBody canvas[data-th]').forEach(paintAssetThumb));
}
// 카드 그림: 샘플 장면에 룩·효과·전환·텍스트를 입힌다
let sample2 = null;
function sampleImage2() {
  if (sample2) return sample2;
  sample2 = document.createElement('canvas'); sample2.width = TW; sample2.height = TH; const x = sample2.getContext('2d');
  const g = x.createLinearGradient(0, 0, TW, TH); g.addColorStop(0, '#2b1055'); g.addColorStop(1, '#d53369'); x.fillStyle = g; x.fillRect(0, 0, TW, TH);
  x.fillStyle = '#ffd56b'; x.beginPath(); x.arc(TW * 0.3, TH * 0.42, TH * 0.18, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#16181d'; x.fillRect(0, TH * 0.72, TW, TH * 0.28);
  return sample2;
}
// 필터 카드의 바탕: 재생 위치에 보이는 영상이나 사진, 없으면 샘플 장면
function lookBase() {
  const s = selClip(), has = (c) => c && (c.kind === 'video' || c.kind === 'image') && activeAt(c, T) && srcOf(c);
  const c = has(s) ? s : P && P.clips.find(has); if (!c) return sampleImage();
  makeThumbBase(c); return thumbBase;
}
function paintAssetThumb(cv) {
  const [kind, id] = cv.dataset.th.split(':'); const x = cv.getContext('2d'); const W = cv.width, H = cv.height;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, W, H);
  const opt = { time: 0.5, ppu: TW / 480 };
  if (kind === 'look' || kind === 'fx') {
    let out = null;
    if (GR.ok) { if (kind === 'look') { const l = LOOKS.find((q) => q.id === id); if (l) out = GR.render(lookBase(), TW, TH, l.g, lookFx(l), { ...opt, key: 'th:' + id }); } else out = GR.render(sampleImage(), TW, TH, {}, [newEffect(id)], thumbOpt(opt, id)); }
    x.drawImage(out || (kind === 'look' ? lookBase() : sampleImage()), 0, 0, W, H);
  } else if (kind === 'tr') {
    composeTrans(x, id, sampleImage(), sampleImage2(), 0.5, W, H, 3);
  } else if (kind === 'tx') {
    x.fillStyle = '#2a2c33'; x.fillRect(0, 0, W, H);
    const pr = TEXT_PRESETS.find((q) => q.id === id); if (!pr) return;
    const q = pr.p || {}; const fake = { kind: 'text', text: pr.text || pr.label, start: 0, dur: 10, fadeIn: 0, fadeOut: 0, anim: null, props: { ...TEXT_DEFAULT, x: W / 2, y: H / 2, scale: 100, opacity: 100, rot: 0 } };
    for (const [k, v] of Object.entries(q)) if (k === 'sizeK') fake.props.size = Math.round(H * v * 2.6); else if (k !== 'x' && k !== 'y') fake.props[k] = v;
    if (!fake.props.size) fake.props.size = Math.round(H * 0.06 * 2.6);
    fake.props.size = Math.min(fake.props.size, H * 0.34);
    if (fake.props.align === 'left') fake.props.x = W * 0.42;
    drawClip(x, fake, 1, 1);
  }
}
$('#fp').addEventListener('click', (e) => {
  const r = e.target.closest('[data-rail]');
  if (r) { UI.rail = r.dataset.rail; saveUI(); renderAssets(); if ((UI.rail === 'media' || UI.rail === 'audio') && FP.mode === 'folder' && FP.root && !FP.entries.length) loadDir(); return; }
  const lg = e.target.closest('[data-lookg]'); if (lg) return setLookGroup(lg.dataset.lookg);
  const fv = e.target.closest('[data-fav]'); if (fv) { e.preventDefault(); const [k, id] = fv.dataset.fav.split(':'); toggleFav(k, id); return; }
  if (e.target.closest('[data-autosub]')) { SUBS.open(); return; }
  const ac = e.target.closest('.ac'); if (!ac || !P) return;
  useAsset(ac.dataset.asset, ac.dataset.id);
});
function useAsset(asset, id) {
  const vis = selClips().filter(VISUAL);
  if (asset === 'text') { addTextAt(Math.max(0, P.tracks.findIndex((t) => t.kind !== 'audio' && !t.lock)), T, id); return; }
  if (asset === 'trans') { if (!addTransition(id, null, T)) toast('Put two clips back to back on a track first.'); return; }
  if (asset === 'fx') {
    if (vis.length) { const on = vis.every((c) => (c.fx || []).some((f) => f.type === id)); edit(() => { for (const c of vis) { c.fx = (c.fx || []).filter((f) => f.type !== id); if (!on) c.fx.push(newEffect(id)); } }); if (ppTab === 'basic') ppTab = 'vst'; renderProps(); }
    else addAdjust(0, T, (c) => { c.fx = [newEffect(id)]; });
    return;
  }
  if (asset === 'look') {
    if (vis.length) { const sv = SELS; applyLook(id); SELS = sv; if (ppTab === 'basic' || ppTab === 'vst') ppTab = 'preset'; renderProps(); }
    else { const l = LOOKS.find((q) => q.id === id); if (l) addAdjust(0, T, (c) => putLook(c, l, 100)); }
  }
}
// 별(즐겨찾기)은 span 이라 Enter/Space 를 직접 받는다. 카드 버튼까지 눌리지 않게 막는다.
addEventListener('keydown', (e) => {
  const fv = e.target.closest && e.target.closest('[data-fav]'); if (!fv || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); e.stopPropagation(); const [k, id] = fv.dataset.fav.split(':'); toggleFav(k, id);
}, true);
