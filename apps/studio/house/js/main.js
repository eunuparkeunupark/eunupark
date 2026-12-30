// House — 홈 / 편집기, 저장(계정 Firestore 또는 이 브라우저), 되돌리기, 단축키
import { $, $$, esc, uid, ymd, clone, toast, isTyping, UNITS, fmtA } from './util.js';
import { emptyPlan, fixPlan, template, deleteWall, deleteRoom, wallAt, clampOpen, syncRooms, roomArea, roomSides, finishOf } from './plan.js';
import { ITEMS, OPENINGS, restZ, ridersOf, prefetch, prefetchView } from './catalog.js';
import { createView2D } from './view2d.js';
import { createPanels, IC } from './panel.js';
import { loadImage, shrink, readImage, toPlan } from './ai.js';
import { initAssist } from './assist.js';

const LS = (k, d) => { const v = localStorage.getItem('ephouse-' + k); return v == null ? d : v === '1'; };
const RATIOS = [1, 1.5, 2]; // 3D 선명도(기본 1)
const app = {
  plan: emptyPlan(), sel: null, tool: 'item', placing: null, mode: '2d',
  gridOn: LS('gridOn', true), dimsOn: LS('dimsOn', true), namesOn: LS('namesOn', true), snap: LS('snap', true), wallsOn: LS('wallsOn', false), height: 170, ratio3d: RATIOS.find((n) => n === +localStorage.getItem('ephouse-ratio3d')) || 1,
};
// 남이 준 파일을 읽을 때: 글자 값에서 태그·따옴표를 뺀다(색·이름이 그대로 HTML 속성에 들어가는 곳이 있음)
const noTags = (k, v) => (typeof v === 'string' ? v.replace(/[<>"`]/g, '') : v);
let P = null; // 열린 프로젝트 { id, name, updated, thumb, plan }
let v2 = null, v3 = null, panels = null;

/* ================= 저장소 ================= */
const LKEY = 'ephouse-projects';
// data = 도면 JSON. 따라 그리기 그림(bg)은 되돌리기 기록 밖이라 같은 JSON 안 'bg' 로 같이 저장한다
const toDoc = (p) => ({ name: p.name, updated: p.updated || Date.now(), thumb: p.thumb || '', data: JSON.stringify(p.bg ? { ...p.plan, bg: p.bg } : p.plan) });
const fromDoc = (id, d) => { let plan = null; try { plan = JSON.parse(d.data || 'null'); } catch {} const bg = plan?.bg || null; if (plan) delete plan.bg; return { id, name: d.name || 'No name', updated: +d.updated || 0, thumb: d.thumb || '', plan: fixPlan(plan), bg }; };
const store = {
  mode: 'local', col: null, list: [],
  localList() { try { return JSON.parse(localStorage.getItem(LKEY) || '[]').map((p) => ({ ...p, plan: fixPlan(p.plan) })); } catch { return []; } },
  auth: null,
  async init(auth) {
    this.auth = auth; if (!auth) { this.list = this.localList(); return; }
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
function updInfo() { const e = $('#planInfo'); if (!e) return; const p = app.plan; const a = p.rooms.reduce((s, r) => s + roomArea(r), 0); e.textContent = p.rooms.length ? `${fmtA(a)} · ${p.rooms.length} ${p.rooms.length === 1 ? 'room' : 'rooms'}` : ''; }
function goHist(i) {
  if (i < 0 || i >= hist.length) return; hi = i; app.plan = fixPlan(JSON.parse(hist[i])); lastLabel = '';
  if (app.sel && !exists(app.sel)) app.sel = null;
  refresh(); scheduleSave(); updUndo();
}
const undo = () => goHist(hi - 1), redo = () => goHist(hi + 1);
// AI 채팅용: 메시지 하나가 되돌리기 한 번이 되게 기록 한 줄을 갈아 끼운다
let aiMine = null;
const aiHist = {
  begin() { aiMine = null; }, can: () => aiMine !== null && hi > 0 && hist[hi] === aiMine, undo() { undo(); aiMine = null; },
  step(fn) {
    if (aiHist.can()) { hist.splice(hi); hi--; } const base = hist[hi];
    try { return fn(); } finally { if (app.sel && !exists(app.sel)) app.sel = null; app.commit('AI'); aiMine = hist[hi] !== base ? hist[hi] : null; } // 도중에 실패해도 바뀐 만큼은 되돌릴 수 있게
  },
};
// AI 가 보는 평면도: 바닥 재질까지 칠해진 그림이라 흰 바탕에 얹어 JPEG 로
function aiPicture() { const c = v2.snapshot(1000), t = document.createElement('canvas'), x = t.getContext('2d'); t.width = c.width; t.height = c.height; x.fillStyle = '#ffffff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(c, 0, 0); return t.toDataURL('image/jpeg', 0.85); }
function updUndo() { const u = $('#bUndo'), r = $('#bRedo'); if (u) u.disabled = hi <= 0; if (r) r.disabled = hi >= hist.length - 1; }
const COLS = { wall: 'walls', room: 'rooms', open: 'opens', item: 'items', dim: 'dims' };
const exists = (s) => COLS[s.kind] && (app.plan[COLS[s.kind]] || []).some((x) => x.id === s.id);

function scheduleSave() { clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); setSaved('Editing…'); }
async function saveNow() {
  clearTimeout(saveT); saveT = null; if (!P) return;
  P.plan = app.plan; P.updated = Date.now(); P.bg = app.bg ? { src: app.bg.src, x: app.bg.x, y: app.bg.y, w: app.bg.w, op: app.bg.op, off: !!app.bg.off } : null;
  try { const c = v2.snapshot(320, true); const t = document.createElement('canvas'); t.width = 320; t.height = 200; const x = t.getContext('2d'); x.fillStyle = '#f5f5f5'; x.fillRect(0, 0, 320, 200); const k = Math.min(300 / c.width, 186 / c.height); x.drawImage(c, (320 - c.width * k) / 2, (200 - c.height * k) / 2, c.width * k, c.height * k); P.thumb = t.toDataURL('image/jpeg', 0.72); } catch (e) { console.warn('thumb', e); }
  setSaved('Saving…'); await store.save({ ...P, plan: clone(app.plan) }); setSaved(store.mode === 'db' ? 'Saved' : 'Saved in this browser');
}
function setSaved(t) { const e = $('#saveState'); if (e) e.textContent = t; }

/* ================= 화면 갱신 ================= */
let rebuild3 = 0;
function refresh(live) {
  v2.render(); updInfo();
  if (!live) { panels.renderRight(); if (app.tool === 'room' || app.tool === 'wall' || app.tool === 'dim') panels.renderLeft(); }
  if (app.mode === '3d') { cancelAnimationFrame(rebuild3); rebuild3 = requestAnimationFrame(() => v3.build(app.plan)); } else { v3dDirty = true; fetchTex(); }
}
let v3dDirty = true;
app.live = () => { if (app.sel) panels.renderRight(); };
app.redraw = () => v2.render();
app.select = (s) => { if (s && app.tool === 'look') return; app.sel = s; v2.render(); panels.renderRight(); if (app.tool === 'room' || app.tool === 'wall' || app.tool === 'dim') panels.renderLeft(); v3?.select(s); };
app.setTool = (t) => { if (t !== 'wall') v2.finishWall(); app.tool = t; app.placing = null; if (t === 'look') { v2.cancel(); app.bgMove = false; app.calib = null; app.select(null); } document.body.classList.toggle('looking', t === 'look'); panels.renderLeft(); updTools(); v2.render(); if (app.mode === '3d') hint3d(); else $('#hintBar').textContent = HINTS[t] || ''; if (app.mode === '3d' && (t === 'room' || t === 'wall' || t === 'dim')) setMode('2d'); };
app.place = (pl) => { app.placing = pl; panels.renderLeft(); v2.render(); $('#stage').classList.toggle('placing', !!pl); if (pl && app.mode === '3d') setMode('2d'); $('#hintBar').textContent = pl ? (pl.kind === 'item' ? 'Click on the plan to place it · R rotate · Esc cancel' : 'Click on a wall to put it there · Esc cancel') : HINTS[app.tool] || ''; };
app.focus2d = () => {};
app.deleteSel = () => {
  const s = app.sel, p = app.plan; if (!s) return;
  if (s.kind === 'item') { const it = p.items.find((x) => x.id === s.id), ride = it ? ridersOf(it, p.items) : []; p.items = p.items.filter((x) => x.id !== s.id); for (const o of ride) o.z = restZ(o, p.items); }
  if (s.kind === 'open') p.opens = p.opens.filter((x) => x.id !== s.id);
  if (s.kind === 'wall') deleteWall(p, s.id);
  if (s.kind === 'room') deleteRoom(p, s.id);
  if (s.kind === 'dim') p.dims = (p.dims || []).filter((x) => x.id !== s.id);
  app.sel = null; app.commit('Delete');
};
app.duplicate = () => {
  const s = app.sel, p = app.plan; if (!s) return;
  if (s.kind === 'item') { const it = p.items.find((x) => x.id === s.id); const c = { ...clone(it), id: uid(), x: it.x + 30, y: it.y + 30 }; p.items.push(c); app.sel = { kind: 'item', id: c.id }; app.commit('Duplicate'); }
  if (s.kind === 'open') { const o = p.opens.find((x) => x.id === s.id); const c = { ...clone(o), id: uid(), at: Math.min(0.95, o.at + 0.2) }; clampOpen(p, c); p.opens.push(c); app.sel = { kind: 'open', id: c.id }; app.commit('Duplicate'); }
};
// 복사·붙여넣기(가구): 다른 도면에도 붙일 수 있게 localStorage 에
app.copy = () => { const s = app.sel; if (s?.kind !== 'item') return false; const it = app.plan.items.find((x) => x.id === s.id); if (!it) return false; localStorage.setItem('ephouse-clip', JSON.stringify(it)); toast('Copied'); return true; };
app.paste = () => {
  let it; try { it = JSON.parse(localStorage.getItem('ephouse-clip') || 'null'); } catch {} if (!it || !it.type) return false;
  const c = { ...it, id: uid(), x: it.x + 30, y: it.y + 30 }; delete c.lock;
  const cur = v2.cursorW?.(); if (cur) { c.x = Math.round(cur[0] * 2) / 2; c.y = Math.round(cur[1] * 2) / 2; }
  localStorage.setItem('ephouse-clip', JSON.stringify(c));
  app.plan.items.push(c); app.sel = { kind: 'item', id: c.id }; app.commit('Paste'); return true;
};
function updTools() { for (const b of $$('#toolbar [data-tool]')) { const on = b.dataset.tool === app.tool; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
function updViewBtns() {
  const m = $('#bMode'), w = $('#bWall'); m.textContent = app.mode === '3d' ? '3D' : '2D';
  w.setAttribute('aria-pressed', app.wallsOn);
  const eyes = app.mode === '3d' && !!v3?.S.walk, b = $('#bEyes'); b.textContent = eyes ? 'Eyes' : 'Sky'; b.setAttribute('aria-pressed', eyes); $('#tall').hidden = !eyes; $('#bWalk').classList.toggle('on', eyes);
}
// Eyes 에서 보는 사람의 키(cm, 5 단위)
function setHeight(cm) {
  app.height = Math.min(210, Math.max(100, Math.round(cm / 5) * 5)); $('#tallIn').value = app.height; v3?.setHeight(app.height);
  const inch = Math.round(app.height / 2.54); $('#tallV').textContent = UNITS.u === 'ft' ? `${Math.floor(inch / 12)}′${inch % 12}″` : app.height; $('#tallU').textContent = UNITS.u === 'ft' ? '' : 'cm';
}
const hint3d = () => { $('#hintBar').textContent = !v3?.ready ? 'Getting 3D ready…' : !v3.S.walk ? 'Drag to look around 360° · right-drag to move · scroll to zoom' + (app.tool === 'look' ? '' : ' · click to select') : v3.touching() ? 'Drag on the left to walk · drag on the right to look around' : 'W A S D to walk · right-drag or drag to look · scroll for height · Esc to go back to Sky'; };
const HINTS = { look: 'Drag to move around · scroll to zoom · nothing gets selected or changed', dim: 'Drag to measure · Shift 15° steps · Alt no snapping', item: 'Pick furniture on the left, then click the plan · drag to move · drag the round handle to rotate', door: 'Pick a door or window, then click a wall', room: 'Drag on the plan to draw a room', wall: 'Click to place corners · double-click or Esc to finish' };

/* ================= 2D / 3D ================= */
let making = null;
const ensure3d = () => making ||= import('./view3d.js').then((m) => {
  v3 = m.createView3D($('#v3d'), { onPick: (u) => { if (app.tool === 'look') return; if (!u || !u.kind) { app.select(null); return; } app.select({ kind: u.kind, id: u.id }); }, onHeight: setHeight, ratio: app.ratio3d }); v3.setHeight(app.height); v3.setWalls(app.wallsOn); v3dDirty = true; return v3;
}).catch((e) => { making = null; throw e; });
// 3D 를 누르면 바로 뜨게: 도면에 쓰인 무늬는 열자마자 Worker 가 그리고, 화면이 한가해지면 3D 를 뒤에서 한 번 만들어 둔다
const fetchTex = () => prefetch(new Set(app.plan.rooms.map((r) => r.floor)), new Set(app.plan.walls.flatMap((w) => [finishOf(w, 'sl').f, finishOf(w, 'sr').f])));
const whenIdle = (f, ms) => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: ms }) : setTimeout(f, 300));
function warm3d() {
  whenIdle(async () => {
    if (!P || app.mode === '3d') return; await ensure3d(); if (!P || app.mode === '3d') return;
    if (v3dDirty) { v3.build(app.plan); v3dDirty = false; } await v3.warm(); prefetchView();
  }, 1500);
}
async function setMode(m) {
  if (m === app.mode && (m === '2d' || v3)) return;
  app.mode = m; $('#stage').dataset.mode = m; $('#editor').dataset.mode = m; updViewBtns(); updZoom(); updBg();
  if (m === '3d') {
    await ensure3d();
    if (app.mode !== '3d') return;
    if (v3dDirty) { v3.build(app.plan); v3dDirty = false; }
    v3.select(app.sel); v3.show(true); app.place(null); v2.cancel(); hint3d(); if (!v3.ready) v3.warm().then(() => { if (app.mode === '3d') hint3d(); });
  } else { v3?.show(false); if (v3?.S.walk) toggleWalk(false, true); v2.render(); $('#hintBar').textContent = HINTS[app.tool] || ''; }
}
// Sky(밖에서 돌려 보기) ↔ Eyes(집 안 1인칭)
function toggleWalk(on, instant) {
  if (!v3) return; on = on ?? !v3.S.walk; if (on) { app.select(null); setHeight(app.height); }
  v3.walk(on, instant); updViewBtns(); hint3d(); document.activeElement?.blur?.();
}

/* ================= 위 막대 메뉴(Design 과 같은 모양) ================= */
let popEl = null;
function closePop() { if (popEl) popEl.remove(); popEl = null; }
function menu(anchor, items, current, onPick) {
  if (popEl && popEl.anchor === anchor) { closePop(); return; }
  closePop();
  const m = document.createElement('div'); m.className = 'pop menu'; m.anchor = anchor;
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.on || it.value === current ? 'on' : ''}${it.check !== undefined ? ' ck' : ''}"${it.dis ? ' disabled' : ''}>${it.check !== undefined ? `<i class="ckm">${it.check ? '✓' : ''}</i>` : it.icon || ''}<span>${esc(it.label)}</span></button>`).join('');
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
  it('rug_persian', 330, 270, 0, { w: 270, d: 190 }); it('sofa', 330, 396, 180, { c: '#8a9488' }); it('coffee_table', 330, 280); it('sideboard', 330, 31, 0, { w: 200 }); it('tv', 330, 29); it('wing_chair', 75, 250, 90); it('plant', 560, 52); it('floor_lamp', 205, 410); it('bookcase_wide', 90, 25, 0, { w: 160 }); it('book_stack', 300, 290, 20); it('flowers', 352, 268); it('coffee_cup', 332, 298); it('gallery_wall', 340, 441, 180); it('speaker', 420, 30);
  it('bed_double', 775, 113); it('nightstand', 670, 28); it('nightstand', 880, 28); it('table_lamp', 670, 28); it('table_lamp', 880, 28); it('wardrobe', 912, 345, 90); it('rug_moroccan', 775, 250, 0, { w: 200, d: 130 }); it('wall_art', 775, 9, 0, { w: 100, d: 3, h: 70, z: 145 }); it('teddy', 720, 120);
  it('toilet', 60, 708, 180); it('tub_free', 270, 700, 180); it('vanity', 32, 580, 270); it('hamper', 350, 480); it('snake_plant', 30, 480); it('bath_mat', 260, 625);
  it('counter', 470, 712, 180); it('sink', 570, 712, 180); it('stove', 640, 712, 180); it('counter', 730, 712, 180); it('fridge', 907, 707, 180); it('coffee_machine', 480, 725, 180); it('kettle', 440, 712, 200); it('toaster', 760, 722, 180); it('knife_block', 700, 728, 180); it('wall_cabinet', 470, 724, 180, { w: 120 }); it('range_hood', 640, 717, 180);
  it('dining_table', 660, 570, 0, { w: 160 }); for (const [x, y, r] of [[620, 517, 0], [700, 517, 0], [620, 623, 180], [700, 623, 180]]) it('chair', x, y, r); it('fruit_bowl', 660, 570); it('pendant_trio', 660, 570);
  for (const i of p.items) if (ITEMS[i.type].on) i.z = restZ(i, p.items);
  op('door', [600, 330], { flip: true }); op('door_front', [0, 380], { flip: true }); op('door', [110, 450], { flip: false }); op('door_open', [490, 450], { w: 120 });
  op('window_wide', [330, 0], { w: 180, h: 120, s: 130 }); op('window_grid', [950, 160]); op('window', [950, 600]); op('window_small', [180, 750]);
  const walls = (n, f, c, trim) => { const r = p.rooms.find((x) => x.name === n); if (!r) return; r.trim = trim; for (const [w, k] of roomSides(p, r)) w[k] = { f, c }; };
  walls('Living Room', 'paint', '#ece6da', { c: true }); walls('Bedroom', 'leaves', '#f4f1e8', { c: true }); walls('Bathroom', 'subway', '#ffffff', { b: false }); walls('Kitchen', 'paint', '#dfe4dc', {});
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
  P = { ...p }; app.plan = fixPlan(clone(p.plan)); syncRooms(app.plan); app.sel = null; app.placing = null; app.bgMove = false; app.calib = null; setBg(p.bg);
  $('#home').hidden = true; $('#editor').hidden = false; $('#pName').value = p.name; document.title = `${p.name} · House · EP Studio`;
  histReset(); updInfo(); setSaved(store.mode === 'db' ? 'Saved' : 'Saved in this browser'); updTools(); panels.renderLeft(); panels.renderRight(); $('#hintBar').textContent = HINTS[app.tool];
  requestAnimationFrame(() => { v2.fit(); v3dDirty = true; fetchTex(); if (app.mode === '3d') { app.mode = '2d'; setMode('3d'); } else warm3d(); });
  if (!p.thumb) scheduleSave(); // 새 도면은 열린 뒤 썸네일을 한 번 만든다
}
function closeEditor() { if (saveT) saveNow().then(renderHome); P = null; if (app.mode === '3d') setMode('2d'); $('#editor').hidden = true; $('#home').hidden = false; document.title = 'House · EP Studio'; renderHome(); }
function route() { const m = location.hash.match(/^#\/p\/([\w-]+)/); if (m) openProject(m[1]); else if (!$('#editor').hidden || $('#home').hidden) closeEditor(); }

/* ================= 내보내기 ================= */
function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
const fname = () => (P?.name || 'house').replace(/[\\/:*?"<>|]/g, '_');
app.action = async (act) => {
  if (act === 'png2d') { const c = v2.snapshot(2400); c.toBlob((b) => { const u = URL.createObjectURL(b); download(u, fname() + ' plan.png'); setTimeout(() => URL.revokeObjectURL(u), 4000); }); }
  if (act === 'png3d') { if (app.mode !== '3d') await setMode('3d'); requestAnimationFrame(async () => download(await v3.shot(), fname() + ' 3D.png')); }
  if (act === 'json') { const b = new Blob([JSON.stringify({ app: 'ep-house', v: 1, name: P.name, plan: app.plan }, null, 1)], { type: 'application/json' }); const u = URL.createObjectURL(b); download(u, fname() + '.ephouse'); setTimeout(() => URL.revokeObjectURL(u), 4000); }
  if (act === 'import') $('#fileIn').click();
  if (act === 'ai') openAI();
  if (act === 'trace') { pickImage((f) => traceFrom(f)); }
  if (act === 'keys') $('#dlgKeys').showModal();
};
async function importFile(f) {
  try { const j = JSON.parse(await f.text(), noTags); if (!j.plan) throw 0; app.plan = fixPlan(j.plan); syncRooms(app.plan); app.sel = null; app.commit('Open plan file'); v2.fit(); toast('Plan opened'); }
  catch { toast('That isn’t a House plan file'); }
}

/* ================= 따라 그리기 그림 ================= */
// 밑에 깐 그림 켜기·끄기: 그림이 있을 때만 도구 줄에 버튼이 보인다(끈 그림은 지워지지 않고 다시 켤 수 있음)
function updBg() {
  const b = $('#bBg'), bg = app.bg, on = !!bg && !bg.off; b.hidden = !bg || app.mode === '3d'; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  b.title = (on ? 'Hide' : 'Show') + ' the image under the plan (I)'; b.innerHTML = `${on ? IC.image : IC.imageOff}<span class="zl">Image ${on ? 'on' : 'off'}</span>`;
}
function showBg(on) { if (!app.bg) return; app.bg.off = !on; if (!on) { app.calib = null; app.bgMove = false; $('#hintBar').textContent = HINTS[app.tool] || ''; } updBg(); v2.render(); scheduleSave(); }
function setBg(b) {
  if (!b || !b.src) { app.bg = null; updBg(); v2?.render(); return; }
  const img = new Image(); img.onload = () => v2?.render(); img.src = b.src;
  app.bg = { src: b.src, x: +b.x || 0, y: +b.y || 0, w: +b.w || 1000, op: b.op ?? 0.5, off: b.off ?? b.op === 0.35, img }; // off = 숨김. 0.35 는 예전에 AI 가 바닥에 깔아 두던 그림이라 숨긴 채로 연다
  updBg();
}
function pickImage(cb) { const i = $('#imgIn'); i.onchange = () => { const f = i.files[0]; i.value = ''; if (f) cb(f); }; i.click(); }
async function traceFrom(file) {
  try {
    const im = await loadImage(file, 1200, 0.72); const b = v2.planBounds();
    const w = b ? Math.max(400, b[2] - b[0]) : 1000;
    setBg({ src: im.src, x: b ? b[0] : 0, y: b ? b[1] : 0, w, op: 0.5 }); scheduleSave();
    v2.fitBg?.(); setScale(true);
  } catch (e) { toast(e.message || 'Couldn’t open that image'); }
}
// 축척: 그림 위 두 점을 누르고 실제 길이를 넣으면 그림 크기를 맞춘다
function setScale(first) {
  if (!app.bg) return; showBg(true);
  app.setTool('wall'); app.select(null); app.bgMove = false;
  app.calib = { pts: [], done: (a, b) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]); $('#hintBar').textContent = HINTS[app.tool] || '';
    if (d < 5) return;
    const v = prompt(`How long is that in real life? (${UNITS.u === 'ft' ? 'inches' : 'cm'})`, String(Math.round(UNITS.u === 'ft' ? d / 2.54 : d)));
    const real = parseFloat(v) * (UNITS.u === 'ft' ? 2.54 : 1); if (!(real > 1)) return;
    const f = real / d, bg = app.bg; bg.x = a[0] - (a[0] - bg.x) * f; bg.y = a[1] - (a[1] - bg.y) * f; bg.w *= f;
    scheduleSave(); v2.fitBg?.(); toast('Scale set. Draw walls over the image.');
  } };
  $('#hintBar').textContent = 'Click two points on the image that you know the distance between · Esc to skip';
  if (first) toast('Set the scale: click two points a known distance apart');
}

/* ================= AI 로 다시 그리기 ================= */
let aiImg = null;
function openAI() {
  aiImg = null; const d = $('#dlgAI');
  $('#aiPrev').innerHTML = `<span>${IC.image}<b>Choose a floor plan or a room photo</b><small>JPG, PNG or WebP · or drop it here</small></span>`;
  $('#aiGo').disabled = true; $('#aiMsg').textContent = ''; d.classList.remove('busy'); d.showModal();
}
async function aiFile(f) {
  try { aiImg = await loadImage(f, 0, 0, true); $('#aiPrev').innerHTML = `<img src="${aiImg.src}" alt="">`; $('#aiGo').disabled = false; $('#aiMsg').textContent = ''; }
  catch (e) { $('#aiMsg').textContent = e.message; }
}
async function runAI() {
  if (!aiImg) return;
  const auth = store.auth; const d = $('#dlgAI');
  if (!auth?.token) { $('#aiMsg').textContent = 'Sign in on studio.eunupark.com to use AI.'; return; }
  const kw = parseFloat($('#aiWidth').value) * (UNITS.u === 'ft' ? 30.48 : 100) || 0;
  d.classList.add('busy'); $('#aiGo').disabled = true; const t0 = Date.now(); let line = ''; const show = () => { const s = Math.round((Date.now() - t0) / 1000); $('#aiMsg').textContent = `${line} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, tick = setInterval(show, 1000);
  try {
    const ai = await readImage(aiImg, { token: () => auth.token(), knownWidthCm: kw, furnish: $('#aiFurnish').checked, say: (t) => { line = t; show(); } });
    const r = toPlan(ai, aiImg, kw);
    if (!r.plan.walls.length) throw new Error('No walls were found in that image');
    app.plan = r.plan; app.sel = null;
    setBg(r.bg ? { src: await shrink(aiImg.src), ...r.bg, op: 0.5, off: true } : null); // 원본 그림(글씨 포함)은 바닥에 깔지 않는다. 도구 줄의 Image 버튼으로만 겹쳐 봄
    app.commit('Recreate from image'); v2.fit(); d.close();
    toast(`${r.plan.rooms.length} rooms, ${r.plan.opens.length} doors and windows, ${r.plan.items.length} items · Ctrl+Z to undo`);
  } catch (e) { $('#aiMsg').textContent = e.message || 'Something went wrong'; $('#aiGo').disabled = false; }
  finally { clearInterval(tick); d.classList.remove('busy'); }
}

/* ================= 보기 메뉴 ================= */
function viewMenu(anchor) {
  const t = (k, label) => ({ label, value: 't:' + k, check: app[k] !== false });
  const bg = app.bg;
  menu(anchor, [
    t('gridOn', 'Grid'), t('dimsOn', 'Measurements'), t('namesOn', 'Room names'), t('snap', 'Snap to grid'), '-',
    { label: 'Metric (m)', value: 'u:m', check: UNITS.u === 'm' }, { label: 'Imperial (ft)', value: 'u:ft', check: UNITS.u === 'ft' }, '-',
    ...RATIOS.map((n) => ({ label: `3D resolution ${n}×`, value: 'r:' + n, check: app.ratio3d === n })), '-',
    ...(bg ? [
      { label: 'Show image under the plan', value: 'bgshow', check: !bg.off },
      { label: 'Image 25%', value: 'op:0.25', check: Math.abs(bg.op - 0.25) < 0.01 }, { label: 'Image 50%', value: 'op:0.5', check: Math.abs(bg.op - 0.5) < 0.01 }, { label: 'Image 80%', value: 'op:0.8', check: Math.abs(bg.op - 0.8) < 0.01 },
      { label: 'Move image', value: 'bgmove', check: !!app.bgMove }, { label: 'Set image scale…', value: 'scale', icon: IC.ruler }, { label: 'Remove image', value: 'bgdel', icon: IC.trash },
    ] : [{ label: 'Trace over an image…', value: 'trace', icon: IC.trace }]),
  ], null, (v) => {
    if (v.startsWith('t:')) { const k = v.slice(2); app[k] = app[k] === false; localStorage.setItem('ephouse-' + k, app[k] ? '1' : '0'); v2.render(); }
    else if (v.startsWith('u:')) { UNITS.u = v.slice(2); localStorage.setItem('ephouse-units', UNITS.u); refresh(); panels.renderLeft(); }
    else if (v.startsWith('r:')) { app.ratio3d = +v.slice(2); localStorage.setItem('ephouse-ratio3d', app.ratio3d); v3?.setRatio(app.ratio3d); }
    else if (v.startsWith('op:')) { app.bg.op = +v.slice(3); showBg(true); }
    else if (v === 'bgshow') showBg(bg.off);
    else if (v === 'bgmove') { showBg(true); if (app.tool === 'look') app.setTool('item'); app.bgMove = !app.bgMove; $('#hintBar').textContent = app.bgMove ? 'Drag to move the image · Esc when done' : HINTS[app.tool] || ''; v2.render(); }
    else if (v === 'scale') setScale();
    else if (v === 'bgdel') { setBg(null); app.bgMove = false; scheduleSave(); }
    else if (v === 'trace') pickImage((f) => traceFrom(f));
  });
}

/* ================= 시작 ================= */
(async () => {
  // 위 막대 아이콘
  $('#bHome').innerHTML = IC.home; $('#bUndo').innerHTML = IC.undo; $('#bRedo').innerHTML = IC.redo; $('#bKeys').innerHTML = IC.key;
  $('#bExport').insertAdjacentHTML('afterbegin', IC.download); $('#bZoom').insertAdjacentHTML('afterbegin', IC.zoom);
  $('#bUpload').insertAdjacentHTML('afterbegin', IC.upload); $('#bView').insertAdjacentHTML('afterbegin', IC.view);
  app.bgMoved = () => scheduleSave();
  $('#bWalk').innerHTML = IC.walk; $('#bTop').innerHTML = IC.top; $('#bOrbit').innerHTML = IC.orbit;
  for (const b of $$('#toolbar [data-tool]')) b.innerHTML = { look: IC.hand, room: IC.room, wall: IC.wall, door: IC.door, item: IC.sofa, dim: IC.ruler }[b.dataset.tool];
  app.zoomed = updZoom; window.__house = { app, store, get v2() { return v2; }, get v3() { return v3; } }; // 브라우저 테스트용
  v2 = createView2D($('#c2d'), app); panels = createPanels(app); updTools(); updViewBtns();
  $('#toolbar').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) app.setTool(b.dataset.tool); });
  $('#toolbar').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  $('#bKeys').addEventListener('click', () => $('#dlgKeys').showModal());
  $('#bExport').addEventListener('click', (e) => menu(e.currentTarget, [
    { label: '2D plan image (PNG)', value: 'png2d', icon: IC.image }, { label: '3D view image (PNG)', value: 'png3d', icon: IC.image }, '-',
    { label: 'Save plan file (.ephouse)', value: 'json', icon: IC.file },
  ], null, (v) => app.action(v)));
  $('#bUpload').addEventListener('click', (e) => menu(e.currentTarget, [
    { label: 'Recreate from image with AI…', value: 'ai', icon: IC.ai }, { label: 'Trace over an image…', value: 'trace', icon: IC.trace }, '-',
    { label: 'Open plan file (.ephouse)…', value: 'import', icon: IC.open },
  ], null, (v) => app.action(v)));
  $('#bView').addEventListener('click', (e) => viewMenu(e.currentTarget));
  $('#bBg').addEventListener('click', () => showBg(app.bg?.off));
  $('#aiPick').addEventListener('click', () => pickImage(aiFile));
  $('#aiPrev').addEventListener('click', () => { if (!$('#dlgAI').classList.contains('busy')) pickImage(aiFile); });
  $('#aiGo').addEventListener('click', runAI);
  $('#aiPrev').addEventListener('dragover', (e) => e.preventDefault());
  $('#aiPrev').addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) aiFile(f); });
  $('#aiWidthU').textContent = UNITS.u === 'ft' ? 'ft' : 'm';
  $('#dlgAI').addEventListener('cancel', (e) => { if ($('#dlgAI').classList.contains('busy')) e.preventDefault(); });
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
  $('#bWalk').addEventListener('click', () => toggleWalk()); $('#bEyes').addEventListener('click', () => toggleWalk());
  $('#tallIn').addEventListener('input', (e) => setHeight(+e.target.value)); $('#tallIn').addEventListener('pointerup', (e) => e.target.blur());
  $('#bTop').addEventListener('click', () => { if (v3?.S.walk) toggleWalk(false); v3?.view('top'); });
  $('#bOrbit').addEventListener('click', () => { if (v3?.S.walk) toggleWalk(false); v3?.view('orbit'); });
  $('#pName').addEventListener('change', () => { const n = $('#pName').value.trim().slice(0, 80); if (n && P) { P.name = n; document.title = `${n} · House · EP Studio`; scheduleSave(); } else $('#pName').value = P?.name || ''; });
  $('#pName').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFile(f); });
  for (const d of $$('dialog')) d.addEventListener('click', (e) => { if (d.classList.contains('busy')) return; if (e.target.matches('[data-close]') || e.target === d) d.close(); });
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
    if (mod && k === 'c') { if (app.copy()) e.preventDefault(); return; }
    if (mod && k === 'v') { if (app.tool === 'look') return; if (app.paste()) e.preventDefault(); return; }
    if (mod && k === 'x') { if (app.copy()) { e.preventDefault(); app.deleteSel(); } return; }
    if (mod && k === 's') { e.preventDefault(); saveNow().then(() => toast('Saved')); return; }
    if (mod) return;
    if (v3?.S.walk && app.mode === '3d') { if (k === 'escape') toggleWalk(false); else if (k === 'v') setMode('2d'); return; }
    if (k === 'e' && app.mode === '3d') { toggleWalk(true); return; }
    if (k === 'escape') { if (app.calib) { app.calib = null; $('#hintBar').textContent = HINTS[app.tool] || ''; v2.render(); } else if (app.bgMove) { app.bgMove = false; $('#hintBar').textContent = HINTS[app.tool] || ''; v2.render(); } else if (app.placing) app.place(null); else if (v2.busy()) v2.cancel(); else app.select(null); return; }
    if (k === 'delete' || k === 'backspace') { e.preventDefault(); app.deleteSel(); return; }
    if (k === 'r') {
      if (app.placing?.kind === 'item') { app.placing.r = ((app.placing.r || 0) + 90) % 360; v2.render(); return; }
      if (app.sel?.kind === 'item') { const it = app.plan.items.find((x) => x.id === app.sel.id); it.r = (it.r + (e.shiftKey ? 345 : 90)) % 360; app.commit('Rotate'); return; }
      app.setTool('room'); return;
    }
    if (k === 'f' && app.sel?.kind === 'open') { const o = app.plan.opens.find((x) => x.id === app.sel.id); o.flip = !o.flip; app.commit('Flip door'); return; }
    if (k === 'i' && app.bg && app.mode === '2d') { showBg(app.bg.off); return; }
    if (k === 'h') { app.setTool('look'); return; }
    if (k === 'w') { app.setTool('wall'); return; }
    if (k === 'm') { app.setTool('dim'); return; }
    if (k === 'l' && app.sel?.kind === 'item') { const it = app.plan.items.find((x) => x.id === app.sel.id); if (it.lock) delete it.lock; else it.lock = true; app.commit(it.lock ? 'Lock' : 'Unlock'); return; }
    if (k === 'd') { app.setTool('door'); return; }
    if (k === 'f') { app.setTool('item'); return; }
    if (k === 'v' || k === '3') { setMode(app.mode === '3d' ? '2d' : '3d'); return; }
    if (k === '2') { setMode('2d'); return; }
    if ((k === '+' || k === '=') && app.mode !== '3d') { v2.zoomAt(1.25); return; }
    if ((k === '-' || k === '_') && app.mode !== '3d') { v2.zoomAt(0.8); return; }
    if (k === '0') { app.mode === '3d' ? v3.view('orbit') : v2.fit(); return; }
    if (k === '?' ) { $('#dlgKeys').showModal(); return; }
    if (k.startsWith('arrow') && app.sel?.kind === 'item') {
      e.preventDefault(); const it = app.plan.items.find((x) => x.id === app.sel.id); if (it.lock) return; const st = e.shiftKey ? 10 : 0.5;
      if (k === 'arrowleft') it.x -= st; if (k === 'arrowright') it.x += st; if (k === 'arrowup') it.y -= st; if (k === 'arrowdown') it.y += st;
      app.commit('Nudge', true); return;
    }
  });
  addEventListener('beforeunload', () => { if (saveT) saveNow(); });
  addEventListener('hashchange', route);

  initAssist({ app, hist: aiHist, project: () => P, setMode, fit: () => v2.fit(), snapshot: aiPicture });
  const auth = await window.__houseAuth;
  await store.init(auth);
  $('#home').hidden = false; renderHome(); route();
})();
