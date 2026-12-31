'use strict';
/* Drums: added from the + menu like an instrument. A drum channel is a sound file with a kind and a few knobs
   (core.js drumChan: drum { cat, tune, att, len }). The sounds are the official ones in Cloud (cloud.js) plus drum files
   this browser has. Cloud's own tab leaves them out, so there is one place to look for a kick. */

const DRUMS = ['Kick', '808', 'Snare', 'Clap', 'Hi Hat', 'Open Hat', 'Cymbal', 'Perc', 'FX'];
const PADS = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>';
const KITS = ['Kick', '808', 'Snare', 'Clap', 'Hi Hat', 'Open Hat'];
const DRUMKO = { Kick: '킥', 808: '팔공팔', Snare: '스네어', Clap: '클랩 박수', 'Hi Hat': '하이햇 햇 closed', 'Open Hat': '오픈햇 하이햇', Cymbal: '심벌 크래시 라이드', Perc: '퍼커션 림', FX: '효과음' };
const cleanDrum = (d) => (d && DRUMS.includes(d.cat) ? { cat: d.cat, tune: clamp(+d.tune || 0, -24, 24), att: clamp(+d.att || 0, 0, 200), len: clamp(d.len == null ? 100 : +d.len || 1, 1, 100) } : null);

/* ---------- the sounds ---------- */
const drumCat = (en) => (en.cat === HERE ? soundCat(en.name) : en.cat);
/* A Cloud file is known by name and size (cloudSample), so picking one stores only its key; it is downloaded when it plays. */
const drumKey = (en) => en.key || `${en.cloud.n}|${en.cloud.s}|${CLOUD_LM}`;
const drumName = (en) => baseName(shortDrum(en.short || en.name));
/* "Cymatics - Low Kick 1", "KICK - ONE": the maker or the bare kind in front is left off. */
const shortDrum = (n) => { const i = n.indexOf(' - '); if (i <= 0 || n.length <= i + 3) return n; const a = n.slice(0, i), b = n.slice(i + 3); return DRUMS.includes(kindOnly(a)) ? b : !catIn(a) && catIn(baseName(b)) ? shortDrum(b) : n; };
const drumSounds = () => FP.lib.filter((en) => en.kind === 'audio' && DRUMS.includes(drumCat(en)));
const drumSample = (en) => ({ key: drumKey(en), name: en.name });
const loadDrums = async () => { if (!FP.ready) await refreshLib(); return drumSounds(); };

/* Drum channels of a new project (Preset 1, 2) start with the first sound of their kind. Not an undo step: it is part of the project. */
async function startDrums(id) {
  const all = await loadDrums(); for (let i = 0; i < 40 && !(P && P.id === id); i++) await new Promise((r) => { setTimeout(r, 50); }); // the editor is opening
  if (!P || P.id !== id || !all.length) return;
  let n = 0; for (const c of P.channels) if (c.drum && !c.sample && c.drum.cat !== '808') { const en = all.find((x) => drumCat(x) === c.drum.cat); if (en) { c.sample = drumSample(en); n++; } }
  if (!n) return;
  IDX = null; renderAll(); scheduleSave(); ensureSamples();
}

/* ---------- hearing one ---------- */
async function hearDrum(ch) {
  hush(); if (!ch.sample || PB.on) return;
  const ctx = actx(), me = HEAR = { bus: ctx.createGain() }; me.bus.connect(AU.master);
  const buf = await loadSample(ch.sample.key); if (HEAR !== me) return;
  if (!buf) { hush(); toast('Couldn’t load that sound.'); return; }
  voice(ctx, chanIn(ctx, me.bus, ch), ch, { key: 60, vel: 104 }, ctx.currentTime + 0.01, 2);
  setTimeout(() => { if (HEAR === me) hush(); }, 7000);
}

/* ---------- the list ----------
   o: { current() → sample key, pick(en), done() } */
function drumBrowser(root, o) {
  const f = { q: '', fav: false, cat: 'Kick' }; let shown = [];
  root.innerHTML = `<div class="pb-top"><input class="pb-q" type="search" placeholder="Search drums" aria-label="Search drums" autocomplete="off" spellcheck="false" maxlength="60">
    <div class="pb-set two" role="tablist"><button role="tab" data-fv="0">All</button><button role="tab" data-fv="1">Favorites</button></div>
    <div class="pb-chips"></div></div><div class="pb-list" role="listbox" aria-label="Drum sounds" tabindex="0"></div>`;
  const q = root.querySelector('.pb-q'), list = root.querySelector('.pb-list'), fav = (en) => (UI.dfav || []).includes(drumKey(en));
  const row = (en) => { const key = drumKey(en), on = key === o.current(), cat = drumCat(en); return `<div class="pb-row${on ? ' on' : ''}" role="option" aria-selected="${on}" data-did="${esc(en.id)}"><span class="pb-n"><b>${esc(drumName(en))}</b>${f.q || f.fav ? `<small>${esc(cat)}</small>` : ''}</span>${en.cloud && CLOUD.admin ? `<button class="pb-i" data-rm aria-label="Delete from Cloud" title="Delete from Cloud">${IC.trash}</button>` : ''}<button class="pb-i pb-s${fav(en) ? ' on' : ''}" data-fav aria-label="Favorite" aria-pressed="${fav(en)}">${STAR}</button></div>`; };
  function render(keep) {
    const all = drumSounds(), st = list.scrollTop, words = f.q.toLowerCase().split(/\s+/).filter(Boolean), cats = DRUMS.filter((c) => all.some((x) => drumCat(x) === c));
    if (cats.length && !cats.includes(f.cat)) f.cat = cats[0];
    root.querySelectorAll('[data-fv]').forEach((b) => { const on = (b.dataset.fv === '1') === f.fav; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    const chips = root.querySelector('.pb-chips'), sx = chips.scrollLeft; chips.hidden = !cats.length || !!words.length || f.fav;
    chips.innerHTML = cats.map((c) => `<button data-dc="${c}" aria-pressed="${c === f.cat}"${c === f.cat ? ' class="on"' : ''}>${c}</button>`).join(''); chips.scrollLeft = sx;
    shown = all.filter((en) => (!f.fav || fav(en)) && (words.length ? words.every((w) => `${en.name} ${drumCat(en)} ${DRUMKO[drumCat(en)]}`.toLowerCase().includes(w)) : f.fav || drumCat(en) === f.cat));
    list.innerHTML = shown.map(row).join('') || `<p class="pb-none">${!FP.ready ? 'Loading' : f.fav && !(UI.dfav || []).length ? 'Star a sound and it shows up here.' : all.length ? 'No drums found.' : 'No drum sounds yet. Files with names like “Kick” or “Hi Hat” show up here.'}</p>`;
    list.scrollTop = keep ? st : 0;
  }
  const mark = (scroll) => { const cur = o.current(); list.querySelectorAll('.pb-row').forEach((r) => { const en = FP.byId.get(r.dataset.did) || shown.find((x) => x.id === r.dataset.did), on = !!en && drumKey(en) === cur; r.classList.toggle('on', on); r.setAttribute('aria-selected', on); if (on && scroll) r.scrollIntoView({ block: 'nearest' }); }); };
  const step = (d) => { if (!shown.length) return; const i = shown.findIndex((x) => drumKey(x) === o.current()); o.pick(shown[i < 0 ? (d > 0 ? 0 : shown.length - 1) : (i + d + shown.length) % shown.length]); mark(true); };
  q.addEventListener('input', () => { f.q = q.value; render(); });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button, .pb-row'); if (!b) return; const d = b.dataset;
    if (d.fv) { f.fav = d.fv === '1'; render(); return; }
    if (d.dc) { f.cat = d.dc; render(); return; }
    const en = shown.find((x) => x.id === b.closest('.pb-row').dataset.did); if (!en) return;
    if ('fav' in d) { const k = drumKey(en); UI.dfav = fav(en) ? UI.dfav.filter((v) => v !== k) : [...(UI.dfav || []), k].slice(-500); saveUI(); render(true); }
    else if ('rm' in d) cloudMenu(b, en);
    else { o.pick(en); mark(); if (!stBar.phone) list.focus({ preventScroll: true }); }
  });
  list.addEventListener('dblclick', (e) => { if (e.target.closest('.pb-n')) o.done(); });
  root.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); o.done(); }
    else if (e.key === 'Escape' && e.target === q && q.value) { e.preventDefault(); q.value = f.q = ''; render(); }
    if (e.target === q) e.stopPropagation(); // letters go into the search box, not to the keyboard piano
  });
  return { render, mark, step, reset(cat) { q.value = f.q = ''; f.fav = false; if (cat) f.cat = cat; }, focus() { if (!stBar.phone) q.focus(); }, get cat() { return f.cat; } };
}
let DBW = null, DBA = null, DPICK = null;
/* The list of sounds changed (Cloud loaded, a file added or deleted). */
function drumsChanged() { if (!DBW) return; if (!$('#pwDrums').hidden) DBW.render(true); if ($('#dlgDrums').open) { DBA.render(true); $('#dbKit').disabled = !drumSounds().length; } }

/* ---------- + › Drums ---------- */
function openDrums() {
  DPICK = null; DBA.reset(); DBA.render(); $('#dbAdd').disabled = true; $('#dbKit').disabled = !drumSounds().length;
  $('#dlgDrums').showModal(); DBA.focus();
  if (!FP.ready) refreshLib();
}
const newDrum = (en) => { const cat = drumCat(en); return drumChan(cat, PALETTE[P.channels.length % PALETTE.length], { name: uniqueName(cat, P.channels), sample: drumSample(en) }); };
function addDrums(list) {
  edit(() => { for (const en of list) { const c = newDrum(en); P.channels.push(c); S.ch = c.id; } S.sel.clear(); });
  IDX = null; ensureSamples();
  // drums are steps, an 808 plays notes
  const tab = list.some((en) => drumCat(en) !== '808') ? 'each' : 'piano'; if (UI.tab !== tab) { UI.tab = tab; saveUI(); renderPiano(); }
}
/* One of each main kind, picked at random. */
function addKit() {
  const all = drumSounds(), kit = KITS.map((c) => { const l = all.filter((x) => drumCat(x) === c); return l[Math.floor(Math.random() * l.length)]; }).filter(Boolean);
  if (kit.length) { $('#dlgDrums').close(); addDrums(kit); }
}

/* ---------- the drum window (the instrument window with this list) ---------- */
const DRUM_DEFS = [
  { key: 'tune', label: 'Tune', min: -24, max: 24, def: 0, step: 1, fmt: (v) => `${v > 0 ? '+' : ''}${v} st` },
  { key: 'att', label: 'Fade in', min: 0, max: 200, def: 0, step: 1, fmt: (v) => `${v} ms` },
  { key: 'len', label: 'Length', min: 1, max: 100, def: 100, step: 1, fmt: (v) => `${v}%` },
  { key: 'mel', label: 'Keys', min: 0, max: 1, def: 0, step: 1, opts: ['One pitch', 'Melody'] },
];
const DRUM_UI = [{ title: 'Sound', span: 12, display: 'drum', keys: ['tune', 'att', 'len', 'mel'] }];
function drumTarget(ch) {
  const d = ch.drum; // "Melody": notes end where they end on the piano roll (the channel's Pitched switch)
  const params = { get tune() { return d.tune; }, set tune(v) { d.tune = v; }, get att() { return d.att; }, set att(v) { d.att = v; }, get len() { return d.len; }, set len(v) { d.len = v; }, get mel() { return +!!ch.tonal; }, set mel(v) { ch.tonal = !!v; } };
  return { params, defs: DRUM_DEFS, ui: DRUM_UI, title: 'Drums', sub: ch.name, color: ch.color, keys: true, light: true, ch, drum: true, draw: drawDrum, onChange: () => { IDX = null; } };
}
function openDrum(id) {
  const ch = chById(id); if (!ch || !ch.drum) return;
  ch.drum = cleanDrum(ch.drum) || drumChan('Perc').drum; DBW.reset(ch.sample ? soundCat(ch.sample.name) : ch.drum.cat);
  openTarget(drumTarget(ch)); if (ch.sample) loadSample(ch.sample.key).then(() => PW.t && PW.t.drum && drawPlug());
  if (!FP.ready) refreshLib();
}
function pickDrum(en) {
  const t = PW.t, ch = t && t.drum && t.ch; if (!ch) return;
  const auto = ch.name.replace(/ \d+$/, '') === ch.drum.cat; ch.sample = drumSample(en); ch.drum.cat = drumCat(en); // the name follows the kind until someone names it
  if (auto && ch.name.replace(/ \d+$/, '') !== ch.drum.cat) { ch.name = uniqueName(ch.drum.cat, P.channels.filter((c) => c !== ch)); $('#pwName').textContent = ch.name; }
  IDX = null; renderPreset(); hearDrum(ch); loadSample(ch.sample.key).then(() => { if (PW.t && PW.t.ch === ch) drawPlug(); });
}
/* The sound's wave, with the part that plays (Fade in, Length) in full color. */
function drawDrum(cv) {
  const c = canvasCtx(cv), ch = PW.t.ch; if (!c) return; const [g, w, h] = c, d = ch.drum, th = TH(); grid(g, w, h, 8, 2);
  const pk = ch.sample && AU.bufs.has(ch.sample.key) && peaksOf(ch.sample.key); if (!pk) return;
  const n = pk.pk.length, end = d.len / 100, a = Math.min(end, d.att / 1000 * 2 ** (d.tune / 12) / pk.dur);
  const env = (x) => (x >= end ? 0 : Math.min(1, a ? x / a : 1) * (d.len < 100 && x > end * 0.6 ? 1 - (x - end * 0.6) / (end * 0.4) : 1));
  for (const [col, k] of [[th.off, () => 1], ['#16181d', env]]) {
    g.beginPath(); g.moveTo(0, h / 2);
    for (let i = 0; i < n; i++) g.lineTo((i / n) * w, h / 2 - pk.pk[i] * k(i / n) * (h / 2 - 6));
    for (let i = n - 1; i >= 0; i--) g.lineTo((i / n) * w, h / 2 + pk.pk[i] * k(i / n) * (h / 2 - 6));
    g.closePath(); g.fillStyle = col; g.fill();
  }
}

function initDrums() {
  DBW = drumBrowser($('#pwDrums'), { current: () => PW.t && PW.t.drum && PW.t.ch.sample && PW.t.ch.sample.key, pick: pickDrum, done: () => { if (!roomy()) showBrowse(false); else $('#dlgPlug').close(); } });
  const dlg = $('#dlgDrums'), btn = $('#dbAdd'); let t = 0;
  const add = () => { if (!DPICK) return; addDrums([DPICK]); btn.textContent = 'Added'; clearTimeout(t); t = setTimeout(() => { btn.textContent = 'Add'; }, 900); };
  DBA = drumBrowser($('#dbAll'), { current: () => DPICK && drumKey(DPICK), pick: (en) => { DPICK = en; btn.disabled = false; hearDrum(drumChan(drumCat(en), '#999999', { sample: drumSample(en) })); }, done: () => { add(); dlg.close(); } });
  btn.addEventListener('click', add); $('#dbKit').addEventListener('click', addKit); dlg.addEventListener('close', hush);
}
