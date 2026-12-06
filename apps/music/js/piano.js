'use strict';
/* Piano roll panel: channel list + Piano (notes of one channel) / Each (all channels at once). */

const PR = { sw: 20, kh: 14, lo: 24, hi: 96, eachH: 28, lastLen: { }, scrolled: false };
const keyY = (k) => (PR.hi - 1 - k) * PR.kh;

function renderChannels() {
  const el = $('#chs');
  el.innerHTML = P.channels.map((c) => {
    const plug = !!c.plugin, miss = !plug && c.sample && AU.missing.has(c.sample.key), empty = !plug && !c.sample;
    const tip = plug ? `${PLUGINS[c.plugin.id]?.name || c.plugin.id} plugin` : empty ? 'Drop a sound file here' : miss ? `${c.sample.name} isn’t in this browser — drop it here again` : c.sample.name;
    return `<button class="c${c.id === S.ch ? ' sel' : ''}${miss ? ' miss' : ''}${empty ? ' empty' : ''}${plug ? ' plug' : ''}" data-ch="${c.id}" style="--cc:${c.color}" title="${esc(tip)} · double-click to edit">${esc(c.name)}</button>`;
  }).join('') + (P.channels.length ? '' : '<div class="chs-empty">Drag sounds here</div>')
    + '<button class="add" id="bAddPlug" title="Add a plugin" aria-label="Add a plugin" aria-haspopup="menu">+</button>';
  el.style.paddingTop = UI.tab === 'each' ? '21px' : '0';
}

function renderPiano() {
  if (!P) return;
  $$('#pr [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === UI.tab));
  const sel = $('#prPat');
  sel.innerHTML = P.patterns.map((pt) => `<option value="${pt.id}"${pt.id === S.pat ? ' selected' : ''}>${esc(pt.name)}</option>`).join('');
  renderChannels();
  const ch = curCh();
  $('#prHint').textContent = UI.tab === 'piano'
    ? (ch ? `${ch.name}: click to add · drag to move · drag the end to resize · right-click to delete` : 'Add a plugin with + or drag sounds onto the channel list')
    : 'Click steps to toggle drums · click a melody row to open it';
  if (UI.tab === 'each') renderEach(); else renderRoll();
}

function gridSteps() { return Math.max(patLen(curPat()) + 16, 64); }
function rulerHTML(W, steps) { return `<div class="ruler" style="width:${W}px">${Array.from({ length: Math.ceil(steps / 16) }, (_, i) => `<span style="left:${i * 16 * PR.sw}px">${i + 1}</span>`).join('')}</div>`; }

/* ---------- Piano ---------- */
function renderRoll() {
  const box = $('#prScroll'), steps = gridSteps(), W = steps * PR.sw;
  if (!$('.pr-grid', box) || box.dataset.view !== 'piano') {
    box.dataset.view = 'piano';
    let keys = '', rows = '';
    for (let k = PR.hi - 1; k >= PR.lo; k--) {
      const b = isBlack(k);
      keys += `<div class="${b ? 'b' : ''}${k === 60 ? ' c4' : ''}" data-key="${k}">${k % 12 === 0 ? noteName(k) : ''}</div>`;
      rows += `<div class="row${b ? ' b' : ''}"></div>`;
    }
    box.innerHTML = `<div class="pr-wrap" style="--kh:${PR.kh}px">
      <div class="keys"><div style="height:20px;position:sticky;top:0;background:#fff;z-index:2;border-bottom:1px solid #cfcfcf;cursor:default"></div>${keys}</div>
      <div><div id="prRuler"></div><div class="pr-grid gridbg" id="prGrid" style="--sw:${PR.sw}px;--kh:${PR.kh}px">${rows}<div id="prNotes"></div><div class="ph" id="prPh" hidden></div></div></div></div>`;
    if (!PR.scrolled) { PR.scrolled = true; requestAnimationFrame(() => { box.scrollTop = keyY(79); }); }
  }
  $('#prRuler').innerHTML = rulerHTML(W, steps);
  $('#prGrid').style.width = W + 'px';
  renderNotes();
}
function renderNotes() {
  const el = $('#prNotes'); if (!el) return;
  const ch = curCh(), pt = curPat(); IDX = null;
  if (!ch) { el.innerHTML = ''; return; }
  // other pitched channels' notes in this pattern, faint and not clickable, so chords line up
  const ghosts = P.channels.filter((c) => c.id !== ch.id && c.tonal).flatMap((c) => (pt.notes[c.id] || []).map((n) =>
    `<div class="note ghost" style="left:${n.t * PR.sw + 1}px;top:${keyY(n.key) + 1}px;width:${n.len * PR.sw - 2}px;background:${c.color}"></div>`)).join('');
  el.innerHTML = ghosts + (pt.notes[ch.id] || []).map((n, i) => `<div class="note${S.note === i ? ' sel' : ''}" data-n="${i}" style="left:${n.t * PR.sw + 1}px;top:${keyY(n.key) + 1}px;width:${n.len * PR.sw - 2}px;background:${ch.color}" title="${noteName(n.key)}"><i class="rs"></i></div>`).join('');
  drawPlayhead();
}
function notesOf(ch) { const pt = curPat(); return pt.notes[ch.id] || (pt.notes[ch.id] = []); }
function rollPoint(e) {
  const r = $('#prGrid').getBoundingClientRect();
  return { step: Math.max(0, Math.floor((e.clientX - r.left) / PR.sw)), key: clamp(PR.hi - 1 - Math.floor((e.clientY - r.top) / PR.kh), PR.lo, PR.hi - 1) };
}
function rollDown(e) {
  if (e.button !== 0) return;
  const ch = curCh(); if (!ch) { toast('Add a channel first.'); return; }
  const ns = notesOf(ch), el = e.target.closest('[data-n]');
  let n;
  if (el && dbl('note' + el.dataset.n)) { deleteNote(+el.dataset.n); return; }
  beginEdit();
  if (el) {
    n = ns[+el.dataset.n]; if (!n) { endEdit(); return; }
    if (e.target.classList.contains('rs')) {
      const l0 = n.len; S.note = ns.indexOf(n); renderNotes();
      drag(e, (dx) => { n.len = Math.max(1, Math.round(l0 + dx / PR.sw)); PR.lastLen[ch.id] = n.len; renderNotes(); }, () => { endEdit(); renderNotes(); });
      return;
    }
  } else {
    const { step, key } = rollPoint(e);
    n = N(step, PR.lastLen[ch.id] || (ch.tonal ? 2 : 1), key); ns.push(n);
  }
  S.note = ns.indexOf(n); S.clip = null; preview(ch, n.key, n.len); renderNotes();
  const t0 = n.t, k0 = n.key;
  drag(e, (dx, dy) => {
    const k = clamp(k0 - Math.round(dy / PR.kh), PR.lo, PR.hi - 1);
    if (k !== n.key) { n.key = k; preview(ch, k, n.len); }
    n.t = Math.max(0, t0 + Math.round(dx / PR.sw)); renderNotes();
  }, () => { endEdit(); renderAll(); });
}
function deleteNote(i) { const ch = curCh(); if (!ch) return; edit(() => { notesOf(ch).splice(i, 1); S.note = null; }); }

/* ---------- Each ---------- */
function renderEach() {
  const box = $('#prScroll'), steps = gridSteps(), W = steps * PR.sw, pt = curPat();
  box.dataset.view = 'each';
  let rows = '';
  for (const c of P.channels) {
    const ns = pt.notes[c.id] || [];
    let inner = '';
    if (c.tonal && ns.length) {
      const lo = Math.min(...ns.map((n) => n.key)), hi = Math.max(...ns.map((n) => n.key));
      for (const n of ns) { const y = hi > lo ? 4 + (1 - (n.key - lo) / (hi - lo)) * 15 : 11; inner += `<i class="ln" style="left:${n.t * PR.sw}px;width:${n.len * PR.sw}px;top:${y}px;background:${c.color}"></i>`; }
    } else for (const n of ns) inner += `<i class="st" style="left:${n.t * PR.sw + 2}px;width:${n.len * PR.sw - 4}px;background:${c.color}"></i>`;
    rows += `<div class="row" data-ch="${c.id}">${inner}</div>`;
  }
  box.innerHTML = `${rulerHTML(W, steps)}<div class="each gridbg" id="eachGrid" style="--sw:${PR.sw}px;width:${W}px">${rows}<div class="ph" id="prPh" hidden></div></div>`;
  drawPlayhead();
}
function eachDown(e) {
  if (e.button !== 0) return;
  const row = e.target.closest('.row[data-ch]'); if (!row) return;
  const ch = chById(row.dataset.ch); if (!ch) return;
  S.ch = ch.id;
  if (ch.tonal) { UI.tab = 'piano'; saveUI(); renderPiano(); return; }
  const r = $('#eachGrid').getBoundingClientRect(), stepAt = (ev) => Math.max(0, Math.floor((ev.clientX - r.left) / PR.sw));
  const ns = notesOf(ch), s0 = stepAt(e), on = !ns.some((n) => n.t === s0);
  const apply = (s) => {
    const i = ns.findIndex((n) => n.t <= s && s < n.t + n.len);
    if (on && i < 0) { ns.push(N(s)); preview(ch, 60, 1); } else if (!on && i >= 0) ns.splice(i, 1);
  };
  beginEdit(); apply(s0); IDX = null; renderEach(); renderChannels();
  let last = s0;
  drag(e, (dx, dy, ev) => { const s = stepAt(ev); if (s === last) return; last = s; apply(s); IDX = null; renderEach(); }, () => endEdit());
}

function drawPianoHead() {
  const ph = $('#prPh'); if (!ph) return;
  const pos = PB.on && PB.pm === 'pattern' ? playPos() : null;
  if (pos == null) { ph.hidden = true; return; }
  ph.hidden = false; ph.style.left = pos * PR.sw + 'px';
}

/* Files dropped on a channel replace its sound; anywhere else in the list they become new channels. */
async function samplesFromDrop(dt) {
  const ids = (dt.getData(FP_MIME) || '').split('\n').filter(Boolean);
  if (ids.length) return fpSamples(ids);
  const out = [];
  for (const f of [...dt.files].filter(isAudioFile)) { const s = await saveSampleFile(f); if (s) out.push(s); }
  return out;
}
function dropSamples(samples, chId) {
  if (!P || !samples.length) return;
  edit(() => {
    let list = samples;
    const ch = chId && chById(chId);
    if (ch) { if (ch.plugin) { ch.plugin = null; ch.tonal = false; } ch.sample = samples[0]; S.ch = ch.id; list = samples.slice(1); }
    for (const s of list) { const c = chan(baseName(s.name), PALETTE[P.channels.length % PALETTE.length], { sample: s }); P.channels.push(c); S.ch = c.id; }
  });
  IDX = null;
}

/* Channel list + : official plugin list. */
function addPlugin(id) {
  const pl = PLUGINS[id]; if (!pl || !P) return;
  const names = new Set(P.channels.map((c) => c.name));
  let name = pl.name; for (let i = 2; names.has(name); i++) name = `${pl.name} ${i}`;
  edit(() => { const c = plugChan(id, name, PALETTE[P.channels.length % PALETTE.length]); P.channels.push(c); S.ch = c.id; S.note = null; });
  if (UI.tab !== 'piano') { UI.tab = 'piano'; saveUI(); renderPiano(); }
}
function closePlugMenu() { const m = $('#plugMenu'); if (m) m.remove(); $('#bAddPlug')?.classList.remove('on'); }
function togglePlugMenu(btn) {
  if ($('#plugMenu')) { closePlugMenu(); return; }
  const m = document.createElement('div'); m.id = 'plugMenu'; m.setAttribute('role', 'menu');
  m.innerHTML = '<h4>Plugins</h4>' + PLUGIN_ORDER.map((id) => [id, PLUGINS[id]]).map(([id, pl]) => `<button role="menuitem" data-plug="${id}"><span class="pi">${pl.letter}</span><span><b>${esc(pl.name)}</b><small>${esc(pl.desc)}</small></span></button>`).join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(), h = m.offsetHeight;
  m.style.left = Math.min(r.left, innerWidth - m.offsetWidth - 8) + 'px';
  m.style.top = (r.bottom + 4 + h > innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
  btn.classList.add('on'); m.querySelector('button').focus();
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-plug]'); if (b) { closePlugMenu(); addPlugin(b.dataset.plug); } });
}
addEventListener('pointerdown', (e) => { if ($('#plugMenu') && !e.target.closest('#plugMenu, #bAddPlug')) closePlugMenu(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#plugMenu')) { e.stopPropagation(); closePlugMenu(); } }, true);

function initPiano() {
  $('#pr').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (!t || t.disabled) return;
    UI.tab = t.dataset.tab; saveUI(); renderPiano();
  });
  $('#prPat').addEventListener('change', (e) => { S.pat = e.target.value; S.note = null; renderAll(); });
  const chs = $('#chs');
  chs.addEventListener('click', (e) => {
    if (e.target.closest('#bAddPlug')) { togglePlugMenu(e.target.closest('#bAddPlug')); return; }
    const b = e.target.closest('[data-ch]'); if (!b) return;
    if (dbl('ch' + b.dataset.ch)) { const c = chById(b.dataset.ch); if (c && c.plugin) openPlug(c.id); else openItem('channel', b.dataset.ch); return; }
    S.ch = b.dataset.ch; S.note = null; renderPiano();
  });
  const accepts = (dt) => [...dt.types].some((t) => t === 'Files' || t === FP_MIME);
  const clearDrop = () => { chs.classList.remove('drop'); $$('#chs .c.drop').forEach((x) => x.classList.remove('drop')); };
  chs.addEventListener('dragover', (e) => {
    if (!accepts(e.dataTransfer)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const b = e.target.closest('[data-ch]');
    $$('#chs .c').forEach((x) => x.classList.toggle('drop', x === b));
    chs.classList.toggle('drop', !b);
  });
  chs.addEventListener('dragleave', (e) => { if (!chs.contains(e.relatedTarget)) clearDrop(); });
  chs.addEventListener('drop', async (e) => {
    e.preventDefault(); clearDrop();
    const b = e.target.closest('[data-ch]');
    const samples = await samplesFromDrop(e.dataTransfer);
    if (!samples.length) { toast('Drop sound files (wav, mp3…).'); return; }
    dropSamples(samples, b ? b.dataset.ch : null);
  });
  // keep the channel list next to the rows in Each
  $('#prScroll').addEventListener('scroll', () => { if (UI.tab === 'each') chs.scrollTop = $('#prScroll').scrollTop; });
  $('#prScroll').addEventListener('pointerdown', (e) => {
    if (UI.tab === 'each') return eachDown(e);
    const key = e.target.closest('.keys [data-key]'); if (key) { preview(curCh(), +key.dataset.key); return; }
    if (e.target.closest('#prGrid')) rollDown(e);
  });
  $('#prScroll').addEventListener('contextmenu', (e) => { const n = e.target.closest('[data-n]'); if (!n) return; e.preventDefault(); deleteNote(+n.dataset.n); });
}
