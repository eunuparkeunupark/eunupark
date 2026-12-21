// House — 홈 / 편집기, 저장(계정 Firestore 또는 이 브라우저), 되돌리기, 단축키
import { $, $$, esc, uid, ymd, clone, toast, isTyping } from './util.js';
import { emptyPlan, fixPlan, template, deleteWall, deleteRoom, wallAt, clampOpen, syncRooms } from './plan.js';
import { ITEMS, OPENINGS } from './catalog.js';
import { createView2D } from './view2d.js';
import { createPanels, IC } from './panel.js';

const LS = (k, d) => { const v = localStorage.getItem('ephouse-' + k); return v == null ? d : v === '1'; };
const app = {
  plan: emptyPlan(), sel: null, tool: 'item', placing: null, mode: '2d',
  gridOn: LS('gridOn', true), dimsOn: LS('dimsOn', true), snap: LS('snap', true), wallsOn: LS('wallsOn', false),
};
let P = null; // 열린 프로젝트 { id, name, updated, thumb, plan }
let v2 = null, v3 = null, panels = null;

/* ================= 저장소 ================= */
const LKEY = 'ephouse-projects';
const toDoc = (p) => ({ name: p.name, updated: p.updated || Date.now(), thumb: p.thumb || '', data: JSON.stringify(p.plan) });
const fromDoc = (id, d) => { let plan = null; try { plan = JSON.parse(d.data || 'null'); } catch {} return { id, name: d.name || 'No name', updated: +d.updated || 0, thumb: d.thumb || '', plan: fixPlan(plan) }; };
const store = {
  mode: 'local', col: null, list: [],
  localList() { try { return JSON.parse(localStorage.getItem(LKEY) || '[]').map((p) => ({ ...p, plan: fixPlan(p.plan) })); } catch { return []; } },
  async init(auth) {
    if (!auth) { this.list = this.localList(); return; }
    this.mode = 'db'; this.col = auth.col('projects');
    try {
      const snap = await this.col.get(); this.list = snap.docs.map((d) => fromDoc(d.id, d.data()));
      const local = this.localList();
      for (const p of local) if (!this.list.find((x) => x.id === p.id)) { await this.col.doc(p.id).set(toDoc(p)); this.list.push(p); }
      if (local.length) localStorage.removeItem(LKEY);
    } catch (e) { console.error('load', e); this.mode = 'local'; this.list = this.localList(); toast('Couldn’t reach your account. Saving in this browser.'); }
  },
  saveLocal() { try { localStorage.setItem(LKEY, JSON.stringify(this.list)); } catch { toast('Couldn’t save in this browser.'); } },
  async save(p) {
    const i = this.list.findIndex((x) => x.id === p.id); if (i >= 0) this.list[i] = p; else this.list.push(p);
    if (this.mode === 'db') { try { await this.col.doc(p.id).set(toDoc(p)); } catch (e) { console.error('save', e); toast('Save failed. Check your connection.'); } } else this.saveLocal();
  },
  async remove(id) { this.list = this.list.filter((x) => x.id !== id); if (this.mode === 'db') { try { await this.col.doc(id).delete(); } catch (e) { console.error(e); } } else this.saveLocal(); },
};

/* ================= 기록(되돌리기) ================= */
let hist = [], hi = -1, lastLabel = '', lastT = 0, saveT = null;
function histReset() { hist = [JSON.stringify(app.plan)]; hi = 0; lastLabel = ''; updUndo(); }
app.commit = (label = 'Edit', merge = false, live = false) => {
  const s = JSON.stringify(app.plan); const now = Date.now();
  if (s !== hist[hi]) {
    if (merge && label === lastLabel && now - lastT < 1200 && hi > 0) hist[hi] = s;
    else { hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 120) hist.shift(); hi = hist.length - 1; }
    lastLabel = label; lastT = now;
  }
  refresh(live); scheduleSave(); updUndo();
};
function goHist(i) {
  if (i < 0 || i >= hist.length) return; hi = i; app.plan = fixPlan(JSON.parse(hist[i])); lastLabel = '';
  if (app.sel && !exists(app.sel)) app.sel = null;
  refresh(); scheduleSave(); updUndo();
}
const undo = () => goHist(hi - 1), redo = () => goHist(hi + 1);
function updUndo() { const u = $('#bUndo'), r = $('#bRedo'); if (u) u.disabled = hi <= 0; if (r) r.disabled = hi >= hist.length - 1; }
const exists = (s) => ({ wall: 'walls', room: 'rooms', open: 'opens', item: 'items' }[s.kind] && app.plan[{ wall: 'walls', room: 'rooms', open: 'opens', item: 'items' }[s.kind]].some((x) => x.id === s.id));

function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); setSaved('Editing…'); }
async function saveNow() {
  clearTimeout(saveT); saveT = null; if (!P) return;
  P.plan = app.plan; P.updated = Date.now();
  try { const c = v2.snapshot(320, true); const t = document.createElement('canvas'); t.width = 320; t.height = 200; const x = t.getContext('2d'); x.fillStyle = '#fafafa'; x.fillRect(0, 0, 320, 200); const k = Math.min(300 / c.width, 186 / c.height); x.drawImage(c, (320 - c.width * k) / 2, (200 - c.height * k) / 2, c.width * k, c.height * k); P.thumb = t.toDataURL('image/jpeg', 0.72); } catch (e) { console.warn('thumb', e); }
  setSaved('Saving…'); await store.save({ ...P, plan: clone(app.plan) }); setSaved(store.mode === 'db' ? 'Saved' : 'Saved in this browser');
}
function setSaved(t) { const e = $('#saveState'); if (e) e.textContent = t; }

/* ================= 화면 갱신 ================= */
let rebuild3 = 0;
function refresh(live) {
  v2.render();
  if (!live) { panels.renderRight(); if (app.tool === 'room' || app.tool === 'wall') panels.renderLeft(); }
  if (app.mode === '3d') { cancelAnimationFrame(rebuild3); rebuild3 = requestAnimationFrame(() => v3.build(app.plan)); } else v3dDirty = true;
}
let v3dDirty = true;
app.live = () => { if (app.sel) panels.renderRight(); };
app.redraw = () => v2.render();
app.select = (s) => { app.sel = s; v2.render(); panels.renderRight(); if (app.tool === 'room' || app.tool === 'wall') panels.renderLeft(); v3?.select(s); };
app.setTool = (t) => { if (t !== 'wall') v2.finishWall(); app.tool = t; app.placing = null; panels.renderLeft(); updTools(); v2.render(); $('#hintBar').textContent = HINTS[t] || ''; if (app.mode === '3d' && (t === 'room' || t === 'wall')) setMode('2d'); };
app.place = (pl) => { app.placing = pl; panels.renderLeft(); v2.render(); $('#stage').classList.toggle('placing', !!pl); if (pl && app.mode === '3d') setMode('2d'); $('#hintBar').textContent = pl ? (pl.kind === 'item' ? 'Click on the plan to place it · R rotate · Esc cancel' : 'Click on a wall to put it there · Esc cancel') : HINTS[app.tool] || ''; };
app.focus2d = () => {};
app.deleteSel = () => {
  const s = app.sel, p = app.plan; if (!s) return;
  if (s.kind === 'item') p.items = p.items.filter((x) => x.id !== s.id);
  if (s.kind === 'open') p.opens = p.opens.filter((x) => x.id !== s.id);
  if (s.kind === 'wall') deleteWall(p, s.id);
  if (s.kind === 'room') deleteRoom(p, s.id);
  app.sel = null; app.commit('Delete');
};
app.duplicate = () => {
  const s = app.sel, p = app.plan; if (!s) return;
  if (s.kind === 'item') { const it = p.items.find((x) => x.id === s.id); const c = { ...clone(it), id: uid(), x: it.x + 30, y: it.y + 30 }; p.items.push(c); app.sel = { kind: 'item', id: c.id }; app.commit('Duplicate'); }
  if (s.kind === 'open') { const o = p.opens.find((x) => x.id === s.id); const c = { ...clone(o), id: uid(), at: Math.min(0.95, o.at + 0.2) }; clampOpen(p, c); p.opens.push(c); app.sel = { kind: 'open', id: c.id }; app.commit('Duplicate'); }
};
function updTools() { for (const b of $$('#toolbar [data-tool]')) { const on = b.dataset.tool === app.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
function updViewBtns() {
  const m = $('#bMode'), w = $('#bWall'); m.textContent = app.mode === '3d' ? '3D' : '2D';
  w.disabled = app.mode !== '3d'; w.setAttribute('aria-pressed', app.mode === '3d' && app.wallsOn);
}
const HINTS = { item: 'Pick furniture on the left, then click the plan · drag to move · drag the round handle to rotate', door: 'Pick a door or window, then click a wall', room: 'Drag on the plan to draw a room', wall: 'Click to place corners · double-click or Esc to finish' };

/* ================= 2D / 3D ================= */
let view3dMod = null;
async function setMode(m) {
  if (m === app.mode && (m === '2d' || v3)) return;
  app.mode = m; $('#stage').dataset.mode = m; $('#editor').dataset.mode = m; updViewBtns(); updZoom();
  if (m === '3d') {
    if (!v3) { if (!view3dMod) view3dMod = await import('./view3d.js'); v3 = view3dMod.createView3D($('#v3d'), { onPick: (u) => { if (!u || !u.kind) { app.select(null); return; } app.select({ kind: u.kind, id: u.id }); } }); v3.setWalls(app.wallsOn); v3dDirty = true; }
    if (app.mode !== '3d') return;
    if (v3dDirty) { v3.build(app.plan); v3dDirty = false; }
    v3.select(app.sel); v3.show(true); app.place(null); v2.cancel(); $('#hintBar').textContent = 'Drag to look around 360° · right-drag to move · scroll to zoom · click to select';
  } else { v3?.show(false); if (v3?.S.walk) toggleWalk(false); v2.render(); $('#hintBar').textContent = HINTS[app.tool] || ''; }
}
function toggleWalk(on) { if (!v3) return; on = on ?? !v3.S.walk; v3.walk(on); $('#bWalk').classList.toggle('on', on); $('#hintBar').textContent = on ? 'W A S D to walk · drag to look around · Shift to go faster · Esc to stop' : 'Drag to look around 360° · right-drag to move · scroll to zoom · click to select'; }

/* ================= 위 막대 메뉴(Design 과 같은 모양) ================= */
let popEl = null;
function closePop() { if (popEl) popEl.remove(); popEl = null; }
function menu(anchor, items, current, onPick) {
  if (popEl && popEl.anchor === anchor) { closePop(); return; }
  closePop();
  const m = document.createElement('div'); m.className = 'pop menu'; m.anchor = anchor;
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.value === current ? 'on' : ''}">${it.icon || ''}<span>${esc(it.label)}</span></button>`).join('');
  m.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; closePop(); onPick(items[+b.dataset.i].value); });
  document.body.appendChild(m); popEl = m;
  const r = anchor.getBoundingClientRect(); m.style.top = r.bottom + 4 + 'px'; m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6)) + 'px';
}
addEventListener('pointerdown', (e) => { if (popEl && !popEl.contains(e.target) && !popEl.anchor.contains(e.target)) closePop(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && popEl) { closePop(); e.stopImmediatePropagation(); } }, true);
function updZoom() { const l = $('#zoomLbl'); if (l) l.textContent = app.mode === '3d' ? '3D' : Math.round((v2?.V.s || 1) * 100) + '%'; }

/* ================= 홈 ================= */
function renderHome() {
  const list = store.list.slice().sort((a, b) => b.updated - a.updated);
  $('#recRow').innerHTML = list.length ? list.map((p) => `<div class="sh-old"><button class="sh-th" data-open="${esc(p.id)}" aria-label="Open ${esc(p.name)}">${p.thumb ? `<img class="cover" src="${esc(p.thumb)}" alt="">` : `<span class="sh-ph" style="--c:#007AE6"><b>${p.plan.rooms.length} rooms</b></span>`}</button><div class="sh-nm" title="${esc(p.name)}">${esc(p.name)}</div><div class="sh-dt">${ymd(p.updated)}</div><button class="sh-del" data-del="${esc(p.id)}" title="Delete" aria-label="Delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg></button></div>`).join('') : '<div class="sh-empty">No houses yet. Start one above.</div>';
}
function furnish(p) {
  const it = (type, x, y, r = 0, o = {}) => { const d = ITEMS[type]; p.items.push({ id: uid(), type, x, y, r, w: d.w, d: d.d, h: d.h, z: d.z, c: d.c, ...o }); };
  const op = (type, q, o = {}) => { const hit = wallAt(p, q, 2); if (!hit) return; const d = OPENINGS[type]; const x = { id: uid(), wall: hit.w.id, kind: d.kind, type, at: hit.t, w: d.w, h: d.h, s: d.s, flip: false, hinge: false, c: d.c, ...o }; clampOpen(p, x); p.opens.push(x); };
  it('rug', 300, 290, 0, { w: 240, d: 170 }); it('sofa', 300, 396, 180); it('coffee_table', 300, 285); it('tv_stand', 300, 29); it('tv', 300, 29, 0); it('armchair', 75, 230, 90); it('plant', 560, 48); it('floor_lamp', 120, 400);
  it('bed_double', 775, 113); it('nightstand', 670, 28); it('nightstand', 880, 28); it('wardrobe', 912, 330, 90); it('rug_round', 775, 300, 0, { w: 140, d: 140, c: '#c9b6a0' });
  it('toilet', 60, 708, 180); it('bathtub', 285, 705, 180); it('vanity', 32, 560, 270);
  it('counter', 470, 712, 180); it('sink', 570, 712, 180); it('stove', 640, 712, 180); it('counter', 730, 712, 180, { w: 120 }); it('fridge', 907, 707, 180);
  it('dining_table', 660, 570, 0, { w: 160 }); for (const [x, y, r] of [[620, 517, 0], [700, 517, 0], [620, 623, 180], [700, 623, 180]]) it('chair', x, y, r);
  op('door', [600, 330], { flip: true }); op('door', [0, 330], { flip: true }); op('door', [250, 450], { flip: false }); op('door_open', [490, 450], { w: 120 });
  op('window_wide', [300, 0]); op('window', [950, 160]); op('window', [950, 600]); op('window', [180, 750], { w: 80, h: 70, s: 130 });
}
async function newProject(kind) {
  const plan = template(kind, furnish);
  const names = { empty: 'My House', room: 'One Room', apt: 'Apartment' };
  const p = { id: uid(), name: names[kind] || 'My House', updated: Date.now(), thumb: '', plan };
  await store.save(p); location.hash = '#/p/' + p.id;
}
async function deleteProject(id) {
  const p = store.list.find((x) => x.id === id); if (!p || !confirm(`Delete "${p.name}"?`)) return;
  await store.remove(id); if (P && P.id === id) location.hash = ''; else renderHome();
}

/* ================= 편집기 ================= */
function openProject(id) {
  const p = store.list.find((x) => x.id === id); if (!p) { location.hash = ''; return; }
  P = { ...p }; app.plan = fixPlan(clone(p.plan)); syncRooms(app.plan); app.sel = null; app.placing = null;
  $('#home').hidden = true; $('#editor').hidden = false; $('#pName').value = p.name; document.title = `${p.name} · House · EP Studio`;
  histReset(); setSaved(store.mode === 'db' ? 'Saved' : 'Saved in this browser'); updTools(); panels.renderLeft(); panels.renderRight(); $('#hintBar').textContent = HINTS[app.tool];
  requestAnimationFrame(() => { v2.fit(); v3dDirty = true; if (app.mode === '3d') { app.mode = '2d'; setMode('3d'); } });
  if (!p.thumb) scheduleSave(); // 새 도면은 열린 뒤 썸네일을 한 번 만든다
}
function closeEditor() { if (saveT) saveNow().then(renderHome); P = null; if (app.mode === '3d') setMode('2d'); $('#editor').hidden = true; $('#home').hidden = false; document.title = 'House · EP Studio'; renderHome(); }
function route() { const m = location.hash.match(/^#\/p\/([\w-]+)/); if (m) openProject(m[1]); else if (!$('#editor').hidden || $('#home').hidden) closeEditor(); }

/* ================= 내보내기 ================= */
function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
const fname = () => (P?.name || 'house').replace(/[\\/:*?"<>|]/g, '_');
app.action = async (act) => {
  if (act === 'png2d') { const c = v2.snapshot(2400); c.toBlob((b) => { const u = URL.createObjectURL(b); download(u, fname() + ' plan.png'); setTimeout(() => URL.revokeObjectURL(u), 4000); }); }
  if (act === 'png3d') { if (app.mode !== '3d') await setMode('3d'); requestAnimationFrame(() => download(v3.shot(), fname() + ' 3D.png')); }
  if (act === 'json') { const b = new Blob([JSON.stringify({ app: 'ep-house', v: 1, name: P.name, plan: app.plan }, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(b); download(u, fname() + '.ephouse'); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  if (act === 'import') $('#fileIn').click();
  if (act === 'keys') $('#dlgKeys').showModal();
};
async function importFile(f) {
  try { const j = JSON.parse(await f.text()); if (!j.plan) throw 0; app.plan = fixPlan(j.plan); syncRooms(app.plan); app.sel = null; app.commit('Open plan file'); v2.fit(); toast('Plan opened'); }
  catch { toast('That isn’t a House plan file'); }
}

/* ================= 시작 ================= */
(async () => {
  // 위 막대 아이콘
  $('#bHome').innerHTML = IC.home; $('#bUndo').innerHTML = IC.undo; $('#bRedo').innerHTML = IC.redo; $('#bKeys').innerHTML = IC.key;
  $('#bExport').insertAdjacentHTML('afterbegin', IC.download); $('#bZoom').insertAdjacentHTML('afterbegin', IC.zoom);
  $('#bWalk').innerHTML = IC.walk; $('#bTop').innerHTML = IC.top; $('#bOrbit').innerHTML = IC.orbit;
  for (const b of $$('#toolbar [data-tool]')) b.innerHTML = { room: IC.room, wall: IC.wall, door: IC.door, item: IC.sofa }[b.dataset.tool];
  app.zoomed = updZoom; window.__house = { app, get v2() { return v2; } }; // 브라우저 테스트용
  v2 = createView2D($('#c2d'), app); panels = createPanels(app); updTools(); updViewBtns();
  $('#toolbar').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) app.setTool(b.dataset.tool); });
  $('#toolbar').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('#bKeys').addEventListener('click', () => $('#dlgKeys').showModal());
  $('#bExport').addEventListener('click', (e) => menu(e.currentTarget, [
    { label: '2D plan image (PNG)', value: 'png2d', icon: IC.image }, { label: '3D view image (PNG)', value: 'png3d', icon: IC.image }, '-',
    { label: 'Save plan file (.ephouse)', value: 'json', icon: IC.file }, { label: 'Open plan file…', value: 'import', icon: IC.open },
  ], null, (v) => app.action(v)));
  $('#bZoom').addEventListener('click', (e) => {
    if (app.mode === '3d') { menu(e.currentTarget, [{ label: 'Reset view', value: 'orbit' }, { label: 'From above', value: 'top' }], null, (v) => { if (v3?.S.walk) toggleWalk(false); v3?.view(v); }); return; }
    const cur = Math.round(v2.V.s * 100) / 100;
    menu(e.currentTarget, [{ label: 'Fit (0)', value: 'fit' }, { label: 'Zoom in (+)', value: 'in' }, { label: 'Zoom out (−)', value: 'out' }, '-', ...[0.25, 0.5, 0.75, 1, 1.5, 2, 4].map((z) => ({ label: z * 100 + '%', value: z }))], cur,
      (v) => { if (v === 'fit') v2.fit(); else if (v === 'in') v2.zoomAt(1.25); else if (v === 'out') v2.zoomAt(0.8); else v2.zoomAt(v / v2.V.s); });
  });

  $('#newRow').addEventListener('click', (e) => { const b = e.target.closest('[data-new]'); if (b) newProject(b.dataset.new); });
  $('#recRow').addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { deleteProject(d.dataset.del); return; } const o = e.target.closest('[data-open]'); if (o) location.hash = '#/p/' + o.dataset.open; });
  $('#bHome').addEventListener('click', () => { location.hash = ''; });
  $('#bUndo').addEventListener('click', undo); $('#bRedo').addEventListener('click', redo);
  $('#bMode').addEventListener('click', () => setMode(app.mode === '3d' ? '2d' : '3d'));
  $('#bWall').addEventListener('click', () => { if (app.mode !== '3d') return; app.wallsOn = !app.wallsOn; localStorage.setItem('ephouse-wallsOn', app.wallsOn ? '1' : '0'); v3?.setWalls(app.wallsOn); updViewBtns(); });
  $('#bWalk').addEventListener('click', () => toggleWalk());
  $('#bTop').addEventListener('click', () => { if (v3?.S.walk) toggleWalk(false); v3?.view('top'); });
  $('#bOrbit').addEventListener('click', () => { if (v3?.S.walk) toggleWalk(false); v3?.view('orbit'); });
  $('#pName').addEventListener('change', () => { const n = $('#pName').value.trim().slice(0, 80); if (n && P) { P.name = n; document.title = `${n} · House · EP Studio`; scheduleSave(); } else $('#pName').value = P?.name || ''; });
  $('#pName').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
  for (const d of $$('dialog')) d.addEventListener('click', (e) => { if (e.target.matches('[data-close]') || e.target === d) d.close(); });
  // 목록에서 끌어 놓기
  const stage = $('#stage');
  stage.addEventListener('dragover', (e) => { if (app.placing) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; v2.hoverAt(e.clientX, e.clientY); } });
  stage.addEventListener('drop', (e) => { if (!app.placing) return; e.preventDefault(); v2.dropAt(e.clientX, e.clientY, e); });

  document.addEventListener('keydown', (e) => {
    if ($('#editor').hidden || isTyping(e.target) || document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y') { e.preventDefault(); redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); app.duplicate(); return; }
    if (mod && k === 's') { e.preventDefault(); saveNow().then(() => toast('Saved')); return; }
    if (mod) return;
    if (v3?.S.walk && app.mode === '3d') { if (k === 'escape') toggleWalk(false); return; }
    if (k === 'escape') { if (app.placing) app.place(null); else if (v2.busy()) v2.cancel(); else app.select(null); return; }
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); app.deleteSel(); return; }
    if (k === 'r') {
      if (app.placing?.kind === 'item') { app.placing.r = ((app.placing.r || 0) + 90) % 360; v2.render(); return; }
      if (app.sel?.kind === 'item') { const it = app.plan.items.find((x) => x.id === app.sel.id); it.r = (it.r + (e.shiftKey ? 345 : 90)) % 360; app.commit('Rotate'); return; }
      app.setTool('room'); return;
    }
    if (k === 'f' && app.sel?.kind === 'open') { const o = app.plan.opens.find((x) => x.id === app.sel.id); o.flip = !o.flip; app.commit('Flip door'); return; }
    if (k === 'w') { app.setTool('wall'); return; }
    if (k === 'd') { app.setTool('door'); return; }
    if (k === 'f') { app.setTool('item'); return; }
    if (k === 'v' || k === '3') { setMode(app.mode === '3d' ? '2d' : '3d'); return; }
    if (k === '2') { setMode('2d'); return; }
    if ((k === '+' || k === '=') && app.mode !== '3d') { v2.zoomAt(1.25); return; }
    if ((k === '-' || k === '_') && app.mode !== '3d') { v2.zoomAt(0.8); return; }
    if (k === '0') { app.mode === '3d' ? v3.view('orbit') : v2.fit(); return; }
    if (k === '?' ) { $('#dlgKeys').showModal(); return; }
    if (k.startsWith('arrow') && app.sel?.kind === 'item') {
      e.preventDefault(); const it = app.plan.items.find((x) => x.id === app.sel.id); const st = e.shiftKey ? 10 : 0.5;
      if (k === 'arrowleft') it.x -= st; if (k === 'arrowright') it.x += st; if (k === 'arrowup') it.y -= st; if (k === 'arrowdown') it.y += st;
      app.commit('Nudge', true); return;
    }
  });
  addEventListener('beforeunload', () => { if (saveT) saveNow(); });
  addEventListener('hashchange', route);

  const auth = await window.__houseAuth;
  await store.init(auth);
  $('#home').hidden = false; renderHome(); route();
})();
