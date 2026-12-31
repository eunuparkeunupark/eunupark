'use strict';
/* Preset browser: the list beside an instrument's knobs, "Search presets" in the channel list's + menu (every instrument at once),
   and the presets a person saves (account: music_users/{uid}/presets, or this browser until that is possible). */

/* ---------- my presets ---------- */
const PKEY = 'epmusic-presets', PMAX = 300;
const cleanPreset = (o) => {
  if (!o || typeof o.name !== 'string' || !PLUGINS[o.plugin] || !o.p || typeof o.p !== 'object') return null;
  const c = cleanPlugin({ id: o.plugin, params: o.p });
  return { id: String(o.id), plugin: o.plugin, name: o.name.slice(0, 40), cat: String(o.cat || 'Other').slice(0, 20), tags: (Array.isArray(o.tags) ? o.tags : []).filter((t) => GENRES.includes(t)), p: c.params, updated: +o.updated || 0, mine: true };
};
const myPresets = {
  col: null, list: [],
  local() { try { return JSON.parse(localStorage.getItem(PKEY) || '[]').map(cleanPreset).filter(Boolean); } catch { return []; } },
  keep(list) { try { list.length ? localStorage.setItem(PKEY, JSON.stringify(list)) : localStorage.removeItem(PKEY); return true; } catch { return false; } },
  doc: (x) => ({ name: x.name, plugin: x.plugin, cat: x.cat, tags: x.tags, data: JSON.stringify(x.p), updated: x.updated }),
  async init(auth) {
    this.list = this.local(); if (!auth) return;
    this.col = auth.col('presets');
    try {
      const mine = (await this.col.get()).docs.map((d) => { const v = d.data(); try { return cleanPreset({ ...v, id: d.id, p: JSON.parse(v.data) }); } catch { return null; } }).filter(Boolean);
      const left = []; // saved here before the account could take them
      for (const x of this.list) if (!mine.some((y) => y.id === x.id && y.updated >= x.updated)) { const i = mine.findIndex((y) => y.id === x.id); i >= 0 ? (mine[i] = x) : mine.push(x); await this.col.doc(x.id).set(this.doc(x)).catch(() => left.push(x)); }
      this.list = mine; this.keep(left);
    } catch (e) { console.warn('presets', e); }
    presetsChanged();
  },
  async save(x) {
    const i = this.list.findIndex((y) => y.id === x.id); if (i >= 0) this.list[i] = x; else this.list.push(x);
    if (this.col) try { await this.col.doc(x.id).set(this.doc(x)); this.keep(this.local().filter((y) => y.id !== x.id)); return 'saved'; } catch (e) { console.warn('preset', e); }
    return this.keep([...this.local().filter((y) => y.id !== x.id), x]) ? 'here' : null;
  },
  async remove(id) {
    if (this.col) try { await this.col.doc(id).delete(); } catch (e) { console.warn('preset', e); if (!this.local().some((y) => y.id === id)) { toast('Couldn’t delete that preset.'); return; } }
    this.list = this.list.filter((y) => y.id !== id); this.keep(this.local().filter((y) => y.id !== id));
  },
};
const allPresets = (plugin) => [...myPresets.list, ...PRESETS].filter((x) => !plugin || x.plugin === plugin);
const findPreset = (id) => presetById(id) || myPresets.list.find((x) => x.id === id) || null;
/* Changed since it was picked? */
function presetEdited(plug) {
  const x = plug.preset && findPreset(plug.preset.id); if (!x) return false;
  const want = presetParams(x); return plugDef(plug).params.some((k) => Math.abs((plug.params[k.key] ?? k.def) - (want[k.key] ?? k.def)) > 1e-6);
}
const presetLabel = (plug) => (!plug.params || !plug.params.v ? 'Classic' : plug.preset ? plug.preset.name : 'Custom');

/* ---------- search ---------- */
const KO = { Rage: '레이지', Trap: '트랩', Drill: '드릴', Pluggnb: '플러그앤비 플럭앤비', Hyperpop: '하이퍼팝', 'R&B': '알앤비 rnb', 'Lo-fi': '로파이 lofi', 'Neo Soul': '네오소울', Pop: '팝', House: '하우스', EDM: '이디엠', Cinematic: '시네마틱 영화', Ambient: '앰비언트', Classical: '클래식', Jazz: '재즈', Rock: '락 록',
  Lead: '리드', Pluck: '플럭', Bell: '벨 종', Pad: '패드', Keys: '건반 키', Bass: '베이스', 808: '팔공팔', Strings: '스트링 현악', Brass: '브라스 금관', Vox: '보컬 목소리', Guitar: '기타', Organ: '오르간', Piano: '피아노', FX: '효과음', Gate: '게이트' };
const PLKO = { synth: '신스', piano: '피아노', epiano: '일렉피아노 로즈', organ: '오르간', strings: '스트링 현악 바이올린', orch: '플루트 하프 마림바', choir: '합창 코러스', guitar: '기타', bass: '베이스', brass: '브라스 트럼펫' };
const hay = new WeakMap();
function hayOf(x) {
  let h = hay.get(x); if (!h) { h = [x.name, x.cat, ...x.tags, PLUGINS[x.plugin].name, KO[x.cat], ...x.tags.map((t) => KO[t]), PLKO[x.plugin]].join(' ').toLowerCase(); hay.set(x, h); } return h;
}
const isFav = (id) => (UI.fav || []).includes(id);

/* ---------- the list ----------
   o: { plugin() → only this instrument (null = all), current() → preset id, pick(x), done() } */
function presetBrowser(root, o) {
  const f = { q: '', set: 'all', genre: new Set(), cat: new Set(), plug: '' }; let shown = [];
  root.innerHTML = `<div class="pb-top"><input class="pb-q" type="search" placeholder="Search name or tag" aria-label="Search presets" autocomplete="off" spellcheck="false" maxlength="60">
    <div class="pb-set" role="tablist">${[['all', 'All'], ['fav', 'Favorites'], ['mine', 'Mine']].map(([k, n]) => `<button role="tab" data-set="${k}">${n}</button>`).join('')}</div>
    <div class="pb-chips pb-pl"></div><div class="pb-chips pb-ge"></div><div class="pb-chips pb-ca"></div></div><div class="pb-list" role="listbox" aria-label="Presets" tabindex="0"></div>`;
  const q = root.querySelector('.pb-q'), list = root.querySelector('.pb-list');
  const chips = (sel, attr, items, on) => { const el = root.querySelector(sel), sx = el.scrollLeft; el.hidden = items.length < 2; el.innerHTML = items.map(([k, n]) => `<button data-${attr}="${esc(k)}" aria-pressed="${on(k)}"${on(k) ? ' class="on"' : ''}>${esc(n)}</button>`).join(''); el.scrollLeft = sx; };
  function render(keepScroll) {
    const only = o.plugin(), pool = allPresets(only || f.plug || null), words = f.q.toLowerCase().split(/\s+/).filter(Boolean), st = list.scrollTop;
    root.querySelectorAll('[data-set]').forEach((b) => { const on = b.dataset.set === f.set; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
    chips('.pb-pl', 'pl', only ? [] : PLUGIN_ORDER.map((id) => [id, PLUGINS[id].name]), (k) => f.plug === k);
    chips('.pb-ge', 'ge', GENRES.filter((g) => pool.some((x) => x.tags.includes(g))).map((g) => [g, g]), (k) => f.genre.has(k));
    const cats = [...new Set(pool.map((x) => x.cat))]; for (const c of [...f.cat]) if (!cats.includes(c)) f.cat.delete(c);
    chips('.pb-ca', 'ca', cats.map((c) => [c, c]), (k) => f.cat.has(k));
    shown = pool.filter((x) => (f.set === 'all' || (f.set === 'fav' ? isFav(x.id) : x.mine)) && (!f.genre.size || x.tags.some((t) => f.genre.has(t))) && (!f.cat.size || f.cat.has(x.cat)) && words.every((w) => hayOf(x).includes(w)));
    const cur = o.current();
    list.innerHTML = shown.map((x) => `<div class="pb-row${x.id === cur ? ' on' : ''}" role="option" aria-selected="${x.id === cur}" data-pid="${esc(x.id)}"><span class="pb-n"><b>${esc(x.name)}</b><small>${esc([...(only ? [] : [PLUGINS[x.plugin].name]), x.cat, ...x.tags].filter((v, i, a) => a.indexOf(v) === i).join(' · '))}</small></span>${x.mine ? `<button class="pb-i" data-rm aria-label="Delete preset" title="Delete">${IC.trash}</button>` : ''}<button class="pb-i pb-s${isFav(x.id) ? ' on' : ''}" data-fav aria-label="Favorite" aria-pressed="${isFav(x.id)}">${STAR}</button></div>`).join('')
      || `<p class="pb-none">${f.set === 'mine' && !myPresets.list.length ? 'Save a sound and it shows up here.' : f.set === 'fav' && !(UI.fav || []).length ? 'Star a preset and it shows up here.' : 'No presets found.'}</p>`;
    list.scrollTop = keepScroll ? st : 0;
  }
  const mark = (scroll) => { const cur = o.current(); list.querySelectorAll('.pb-row').forEach((r) => { const on = r.dataset.pid === cur; r.classList.toggle('on', on); r.setAttribute('aria-selected', on); if (on && scroll) r.scrollIntoView({ block: 'nearest' }); }); };
  const step = (d) => { if (!shown.length) return; const i = shown.findIndex((x) => x.id === o.current()); o.pick(shown[i < 0 ? (d > 0 ? 0 : shown.length - 1) : (i + d + shown.length) % shown.length]); mark(true); };
  const flip = (s, k) => { s.has(k) ? s.delete(k) : s.add(k); render(); };
  q.addEventListener('input', () => { f.q = q.value; render(); });
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button, .pb-row'); if (!b) return; const d = b.dataset;
    if (d.set) { f.set = d.set; render(); } else if (d.ge) flip(f.genre, d.ge); else if (d.ca) flip(f.cat, d.ca); else if (d.pl) { f.plug = f.plug === d.pl ? '' : d.pl; render(); }
    else {
      const x = findPreset(b.closest('.pb-row').dataset.pid); if (!x) return;
      if ('fav' in d) { UI.fav = isFav(x.id) ? UI.fav.filter((v) => v !== x.id) : [...(UI.fav || []), x.id].slice(-500); saveUI(); render(true); }
      else if ('rm' in d) { if (confirm(`Delete the preset “${x.name}”?`)) { await myPresets.remove(x.id); presetsChanged(); } }
      else { o.pick(x); mark(); if (!stBar.phone) list.focus({ preventScroll: true }); }
    }
  });
  list.addEventListener('dblclick', (e) => { if (e.target.closest('.pb-n')) o.done(); });
  root.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); step(e.key === 'ArrowDown' ? 1 : -1); }
    else if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); o.done(); }
    else if (e.key === 'Escape' && e.target === q && q.value) { e.preventDefault(); q.value = f.q = ''; render(); }
    if (e.target === q) e.stopPropagation(); // letters go into the search box, not to the keyboard piano
  });
  return { render, mark, step, reset() { q.value = f.q = ''; f.set = 'all'; f.genre.clear(); f.cat.clear(); f.plug = ''; }, focus() { if (!stBar.phone) q.focus(); } };
}
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z"/></svg>';

/* ---------- hearing one ---------- */
const PHRASE = { 808: [[36, 0, 0.7], [36, 0.5, 0.4], [39, 0.75, 0.8]], Bass: [[36, 0, 0.35], [43, 0.36, 0.3], [48, 0.68, 0.5]], Pad: [[57, 0, 1.6], [60, 0, 1.6], [64, 0, 1.6]], Strings: [[57, 0, 1], [60, 0, 1], [64, 0, 1]], Brass: [[57, 0, 0.5], [60, 0, 0.5], [64, 0, 0.5]], Lead: [[69, 0, 0.26], [72, 0.24, 0.26], [76, 0.48, 0.6]], Bell: [[69, 0, 0.3], [76, 0.2, 0.3], [72, 0.4, 0.8]], Pluck: [[69, 0, 0.2], [72, 0.16, 0.2], [76, 0.32, 0.2], [81, 0.48, 0.4]], Vox: [[57, 0, 1], [64, 0, 1]], FX: [[48, 0, 2.4]], Gate: [[57, 0, 1.6], [60, 0, 1.6], [64, 0, 1.6]] };
const CHORD = [[57, 0, 0.9], [60, 0.02, 0.9], [64, 0.04, 0.9], [69, 0.3, 0.7]];
let HEAR = null; // the sound playing now: { bus }
function hush() { if (!HEAR) return; const { bus } = HEAR, ctx = AU.ctx; HEAR = null; bus.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => { dropLiveGraph(bus); bus.disconnect(); }, 200); }
/* ch: a channel, real or made up. Nothing while the song plays: the new sound is heard in the song. */
async function hearPreset(ch, x) {
  hush(); if (PB.on) return;
  const ctx = actx(), me = HEAR = { bus: ctx.createGain() }; me.bus.connect(AU.master);
  await instFor(ch); if (HEAR !== me || PB.on) return;
  const t = ctx.currentTime + 0.03, low = x.plugin === 'bass' ? 'Bass' : x.cat;
  for (const [k, at, d] of PHRASE[low] || CHORD) voice(ctx, chanIn(ctx, me.bus, ch), ch, { key: k, vel: 104 }, t + at, d);
  setTimeout(() => { if (HEAR === me) hush(); }, 7000);
}

/* ---------- in the instrument window ---------- */
let PBW = null;
const roomy = () => !stBar.phone && innerWidth > 1000; // the list fits beside the knobs; otherwise it covers them
function pickPreset(x) {
  const t = PW.t; if (!t || !t.ch) return;
  if (t.ch.plugin.id !== x.plugin) return;
  t.ch.plugin = withPreset(x); PW.t = plugTarget(t.ch);
  renderPlugBody(); drawPlug(); renderPreset(); syncMixer(); hearPreset(t.ch, x);
}
/* The preset bar in the window's head. */
function renderPreset() {
  const t = PW.t, bar = $('#pwPre'); if (!t || !t.ch) return;
  if (t.drum) { const open = !$('#pwDrums').hidden; $('#pwPreName').textContent = t.ch.sample ? baseName(shortDrum(t.ch.sample.name)) : 'Pick a sound'; bar.classList.toggle('open', open); $('#pwPreName').setAttribute('aria-expanded', open); bar.style.setProperty('--load', '0%'); return; }
  const plug = t.ch.plugin, ed = presetEdited(plug);
  $('#pwPreName').textContent = presetLabel(plug) + (ed ? ' *' : ''); bar.classList.toggle('open', !$('#pwBrowse').hidden); $('#pwPreName').setAttribute('aria-expanded', !$('#pwBrowse').hidden);
  $('#pwSave').disabled = !plug.params.v;
  const n = packOf(t.ch), s = n && INST.packs.get(n); bar.style.setProperty('--load', s && !s.zones ? `${Math.round(s.f * 100)}%` : '0%'); bar.classList.toggle('loading', !!(s && !s.zones));
}
function presetProgress() { if (PW.t && PW.t.ch) renderPreset(); }
const listOf = () => (PW.t && PW.t.drum ? DBW : PBW), listEl = () => (PW.t && PW.t.drum ? $('#pwDrums') : $('#pwBrowse'));
function showBrowse(on) {
  $('#pwBrowse').hidden = $('#pwDrums').hidden = true; listEl().hidden = !on; $('#dlgPlug').classList.toggle('browse', on); const l = listOf();
  if (on) l.render(); renderPreset(); if (PW.t) drawPlug(); if (on) l.mark(true);
}
/* openTarget calls this: instruments get the bar (and the list, if there is room and it was left open), effects don't. */
function presetTarget(t) {
  const on = !!t.ch; $('#pwPre').hidden = !on; $('#pwSave').hidden = !on || !!t.drum; PBW.reset();
  if (on) { showBrowse((roomy() && UI.pre !== false) || (!!t.drum && !t.ch.sample)); instFor(t.ch); } else { $('#pwBrowse').hidden = $('#pwDrums').hidden = true; $('#dlgPlug').classList.remove('browse'); }
}
function presetsChanged() { if (PBW && !$('#pwBrowse').hidden) PBW.render(true); if (PBA && $('#dlgPresets').open) PBA.render(true); if (PW.t && PW.t.ch) renderPreset(); }

/* ---------- + › Search presets ---------- */
let PBA = null, PICKED = null;
function openPresets() { PICKED = null; PBA.reset(); PBA.render(); $('#pbAdd').disabled = true; $('#dlgPresets').showModal(); PBA.focus(); }
function addPreset(x) {
  const names = new Set(P.channels.map((c) => c.name)); let name = x.name; for (let i = 2; names.has(name); i++) name = `${x.name} ${i}`;
  edit(() => { const c = plugChan(x.plugin, name, PALETTE[P.channels.length % PALETTE.length]); c.plugin = withPreset(x); P.channels.push(c); S.ch = c.id; S.sel.clear(); });
  instFor(curCh()); if (UI.tab !== 'piano') { UI.tab = 'piano'; saveUI(); renderPiano(); }
}

/* ---------- saving ---------- */
const PCATS = ['Lead', 'Pluck', 'Bell', 'Pad', 'Keys', 'Piano', 'Organ', 'Strings', 'Brass', 'Guitar', 'Vox', '808', 'Bass', 'Gate', 'FX'];
function openSavePreset() {
  const plug = PW.t.ch.plugin, x = plug.preset && findPreset(plug.preset.id);
  $('#psName').value = x && x.mine ? x.name : ''; $('#psCat').innerHTML = PCATS.map((c) => `<option${x && x.cat === c ? ' selected' : ''}>${c}</option>`).join('');
  $('#psTags').innerHTML = GENRES.map((g) => { const on = !!x && x.tags.includes(g); return `<button type="button" data-t="${esc(g)}" aria-pressed="${on}"${on ? ' class="on"' : ''}>${esc(g)}</button>`; }).join('');
  $('#dlgPreSave').showModal(); $('#psName').focus();
}
async function savePreset() {
  const name = $('#psName').value.trim(), ch = PW.t && PW.t.ch; if (!name || !ch) { $('#psName').focus(); return; }
  const same = myPresets.list.find((x) => x.plugin === ch.plugin.id && x.name.toLowerCase() === name.toLowerCase());
  if (same && !(ch.plugin.preset && ch.plugin.preset.id === same.id) && !confirm(`Replace your preset “${same.name}”?`)) return;
  if (!same && myPresets.list.length >= PMAX) { toast(`You can keep ${PMAX} presets. Delete some first.`); return; }
  const x = cleanPreset({ id: same ? same.id : 'my' + uid(), plugin: ch.plugin.id, name, cat: $('#psCat').value, tags: $$('#psTags .on').map((b) => b.dataset.t), p: plugParams(ch), updated: Date.now() });
  $('#dlgPreSave').close(); ch.plugin.preset = { id: x.id, name: x.name };
  const how = await myPresets.save(x); presetsChanged();
  toast(how === 'saved' || (how && !myPresets.col) ? 'Preset saved.' : how ? 'Preset saved in this browser.' : 'Couldn’t save the preset.');
}

/* Next / previous sound, also while the list is closed. */
function stepList(d) { const l = listOf(); if (listEl().hidden) l.render(); l.step(d); }
function initPresets() {
  PBW = presetBrowser($('#pwBrowse'), { plugin: () => PW.t && PW.t.ch && PW.t.ch.plugin.id, current: () => PW.t && PW.t.ch && PW.t.ch.plugin.preset && PW.t.ch.plugin.preset.id, pick: pickPreset, done: () => { if (!roomy()) showBrowse(false); else $('#dlgPlug').close(); } });
  const toggle = () => { const on = listEl().hidden; if (roomy()) { UI.pre = on; saveUI(); } showBrowse(on); if (on) listOf().focus(); };
  $('#pwPreName').addEventListener('click', toggle);
  $('#pwPrev').addEventListener('click', () => stepList(-1)); $('#pwNext').addEventListener('click', () => stepList(1));
  $('#pwSave').addEventListener('click', openSavePreset);
  $('#dlgPlug').addEventListener('close', hush);
  const ds = $('#dlgPreSave');
  $('#psTags').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) b.setAttribute('aria-pressed', b.classList.toggle('on')); });
  ds.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'psName' && !e.isComposing) { e.preventDefault(); savePreset(); } });
  $('#psOk').addEventListener('click', savePreset);
  const all = $('#dlgPresets'), add = () => { if (!PICKED) return; const x = PICKED; all.close(); addPreset(x); };
  PBA = presetBrowser($('#pbAll'), { plugin: () => null, current: () => PICKED && PICKED.id, pick: (x) => { PICKED = x; $('#pbAdd').disabled = false; hearPreset({ ...plugChan(x.plugin, x.name, '#999999'), plugin: withPreset(x) }, x); }, done: add });
  $('#pbAdd').addEventListener('click', add); all.addEventListener('close', hush);
}
