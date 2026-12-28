// House — 왼쪽(도구·목록)과 오른쪽(속성) 패널
import { $, $$, esc, clamp, fmtM, fmtA, dist, sub, add, mul, norm, centroid } from './util.js';
import { ITEMS, CATS, OPENINGS, FLOORS, WALLS, floorCanvasOf, wallCanvasOf, WALL_COLORS, ITEM_COLORS, partColor } from './catalog.js';
import { thumb } from './thumbs.js';
import { wallById, wlen, roomArea, movePoints, syncRooms, clampOpen, deleteWall, deleteRoom, splitWall, tidy, finishOf, sideRoom, roomSides, ROOM_NAMES } from './plan.js';

const SVG = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${extra}>${d}</svg>`;
export const IC = {
  hand: SVG('<path d="M8 13V5.8a1.6 1.6 0 0 1 3.2 0V11M11.2 11V4.2a1.6 1.6 0 0 1 3.2 0V11M14.4 11V5.8a1.6 1.6 0 0 1 3.2 0v8.4a6.3 6.3 0 0 1-6.3 6.3c-2.6 0-4-1-5.3-3L3.6 13.4a1.6 1.6 0 0 1 2.7-1.7L8 14"/>'),
  room: SVG('<rect x="4.5" y="4.5" width="15" height="15" rx="1"/>'),
  wall: SVG('<path d="M5 19L19 5"/>'),
  door: SVG('<rect x="6" y="3.5" width="12" height="17" rx="1" fill="currentColor" stroke="none"/><circle cx="15" cy="12.5" r="1.1" fill="#fff" stroke="none"/>'),
  sofa: SVG('<path d="M5.5 10V8.5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2V10" fill="none"/><path d="M3.5 11.5a1.6 1.6 0 0 1 3.2 0V14h10.6v-2.5a1.6 1.6 0 0 1 3.2 0V17a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" fill="currentColor"/><path d="M6 18v1.5M18 18v1.5"/>'),
  home: SVG('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
  zoom: SVG('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20M10.5 8v5M8 10.5h5"/>'),
  image: SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8.5"/>'),
  imageOff: SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M20.5 16l-5-5-8 8.5M3 3l18 18"/>'),
  file: SVG('<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5"/>'),
  open: SVG('<path d="M4 19.5V6a2 2 0 0 1 2-2h4l2 2.5h6a2 2 0 0 1 2 2V10"/><path d="M4 19.5l3-8h15l-3 8z"/>'),
  undo: SVG('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
  redo: SVG('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
  trash: SVG('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  copy: SVG('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  rot: SVG('<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>'),
  flip: SVG('<path d="M12 3v18M8 7l-4 5 4 5M16 7l4 5-4 5"/>'),
  plus: SVG('<path d="M12 5v14M5 12h14"/>'), minus: SVG('<path d="M5 12h14"/>'),
  fit: SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  download: SVG('<path d="M12 3.5v11.5M7 10l5 5 5-5M4.5 20h15"/>'),
  walk: SVG('<circle cx="13" cy="4.5" r="2"/><path d="M10 21l2-6 3 3v3M8 12l3-4 3 1 2 3M12 15l1-5"/>'),
  top: SVG('<rect x="5" y="5" width="14" height="14" rx="1"/><path d="M5 12h14M12 5v14"/>'),
  orbit: SVG('<ellipse cx="12" cy="12" rx="9" ry="4"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>'),
  key: SVG('<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'),
  split: SVG('<path d="M4 12h6M14 12h6"/><circle cx="12" cy="12" r="2"/>'),
  upload: SVG('<path d="M12 20.5V9M7 14l5-5 5 5M4.5 4h15"/>'),
  lock: SVG('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  unlock: SVG('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.7-1.5"/>'),
  ruler: SVG('<path d="M3.5 16.5l13-13 4 4-13 13z"/><path d="M7.5 12.5l2 2M10.5 9.5l1.5 1.5M13.5 6.5l2 2"/>'),
  view: SVG('<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  ai: SVG('<path d="M12 3l1.7 4.6L18.5 9l-4.8 1.4L12 15l-1.7-4.6L5.5 9l4.8-1.4z"/><path d="M18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>'),
  trace: SVG('<rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke-dasharray="3 2.5"/><path d="M8 16V8h8"/>'),
};

export function createPanels(app) {
  const L = $('#left'), Rt = $('#right');
  let cat = CATS.includes(localStorage.getItem('ephouse-cat')) ? localStorage.getItem('ephouse-cat') : 'Sofa', opKind = 'door', find = '';

  /* ---------- 왼쪽 ---------- */
  function renderLeft() {
    const t = app.tool;
    let html = '';
    if (t === 'item') {
      html += `<label class="pill"><select id="catSel" aria-label="Category">${CATS.map((c) => `<option${c === cat ? ' selected' : ''}>${c}</option>`).join('')}</select></label>`;
      html += `<input class="txt find" id="find" type="search" placeholder="Search ${Object.keys(ITEMS).length} items" value="${esc(find)}" aria-label="Search items">`;
      html += `<div class="cards">${Object.values(ITEMS).filter((d) => find ? (d.name + ' ' + d.cat).toLowerCase().includes(find.toLowerCase()) : d.cat === cat).map((d) => card(d.id, d.name, `${d.w}×${d.d}`)).join('')}</div>`;
    } else if (t === 'door') {
      html += `<label class="pill"><select id="opSel" aria-label="Type"><option value="door"${opKind === 'door' ? ' selected' : ''}>Doors</option><option value="window"${opKind === 'window' ? ' selected' : ''}>Windows</option></select></label>`;
      html += `<div class="cards">${Object.values(OPENINGS).filter((d) => d.kind === opKind).map((d) => card(d.id, d.name, `${d.w}×${d.h}`)).join('')}</div>`;
      html += `<p class="hint">Pick one, then click a wall. Drag it along the wall to move it.</p>`;
    } else if (t === 'dim') {
      html += `<p class="hint" style="margin-top:0"><b>Drag</b> on the plan to measure. Measurements stay on the plan until you delete them.<br><br><b>Shift</b> 15° steps · <b>Alt</b> no snapping</p>`;
      const ds = app.plan.dims || [];
      if (ds.length) html += `<div class="rlist"><div class="sec-t">Measurements</div>${ds.map((d, i) => `<button class="rrow${app.sel?.kind === 'dim' && app.sel.id === d.id ? ' on' : ''}" data-dim="${d.id}"><span>${i + 1}</span><small>${fmtM(dist(d.a, d.b))}</small></button>`).join('')}</div>`;
    } else if (t === 'room') {
      html += `<p class="hint" style="margin-top:0"><b>Drag</b> on the plan to draw a room. Rooms next to each other share their walls.</p>`;
      html += newWalls() + roomList();
    } else if (t === 'wall') {
      html += `<p class="hint" style="margin-top:0"><b>Click</b> to start a wall and click again for every corner. <b>Double-click</b> or <b>Esc</b> to finish.<br><br><b>Shift</b> 15° steps · <b>Alt</b> no snapping<br><b>Double-click a wall</b> to add a corner.</p>`;
      html += newWalls() + roomList();
    }
    L.innerHTML = html;
    if (t === 'item' || t === 'door') requestAnimationFrame(fillThumbs);
  }
  function newWalls() {
    const p = app.plan;
    return `<div class="sec-t">New walls</div><div class="grid2">`
      + LF('dt', 'Thickness', 'cm', () => p.def.t, (v) => { p.def.t = v; }, { min: 2, max: 100 })
      + LF('dh', 'Wall Height', 'cm', () => p.def.h, (v) => { p.def.h = v; }, { min: 10, max: 1000 }) + `</div>`;
  }
  const card = (id, name, sub) => `<button class="card${app.placing?.type === id ? ' on' : ''}" data-place="${id}" draggable="true" title="${esc(name)} · ${sub} cm"><span class="ci" data-th="${id}"></span><span class="cn">${esc(name)}</span></button>`;
  function roomList() {
    const rs = app.plan.rooms; if (!rs.length) return '';
    return `<div class="rlist"><div class="sec-t">Rooms</div>${rs.map((r) => `<button class="rrow${app.sel?.kind === 'room' && app.sel.id === r.id ? ' on' : ''}" data-room="${r.id}"><span class="sw" style="background-image:url(${floorThumb(r.floor)})"></span><span>${esc(r.name || 'Room')}</span><small>${fmtA(roomArea(r))}</small></button>`).join('')}</div>`;
  }
  function fillThumbs() { // 썸네일은 한 장씩 나눠 만들어 화면이 멈추지 않게
    const els = $$('[data-th]', L).filter((e) => !e.firstChild); let i = 0;
    const step = () => { const t0 = performance.now(); while (i < els.length && performance.now() - t0 < 24) { const e = els[i++]; const u = thumb(e.dataset.th); if (u) e.innerHTML = `<img src="${u}" alt="">`; } if (i < els.length) requestAnimationFrame(step); };
    step();
  }
  const fthumbs = new Map();
  function floorThumb(id) { if (!fthumbs.has(id)) { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').drawImage(floorCanvasOf(id, 128), 0, 0, 64, 64); fthumbs.set(id, c.toDataURL()); } return fthumbs.get(id); }

  function wallThumb(id) { const k = 'w:' + id; if (!fthumbs.has(k)) { const c = document.createElement('canvas'), S = 192, x = c.getContext('2d'); c.width = c.height = 72; const m = Math.min(1, 60 / WALLS[id].cm); x.drawImage(wallCanvasOf(id, S), 0, 0, S * m, S * m, 0, 0, 72, 72); fthumbs.set(k, c.toDataURL()); } return fthumbs.get(k); }
  // 벽 마감 고르기(벽지·벽돌·타일…) + 색
  const finishes = (cur, multi) => `<div class="sec-t">Wallpaper & finish</div><div class="floors">${Object.entries(WALLS).map(([id, f]) => `<button class="fl${!multi && cur.f === id ? ' on' : ''}" data-finish="${id}" title="${f.name}"><span style="background-color:${cur.c};background-blend-mode:multiply;background-image:url(${wallThumb(id)})"></span><small>${f.name}</small></button>`).join('')}</div><div class="sec-t">Wall color</div>` + swatches('finish', WALL_COLORS, cur.c, multi);
  let sideSel = 'both'; // 벽 하나를 골랐을 때 칠할 면
  // 지금 고른 벽 면들: 방이면 방을 두른 면 전부, 벽이면 고른 면
  function targets() { const p = app.plan, s = app.sel; if (s?.kind === 'room') { const r = p.rooms.find((x) => x.id === s.id); return r ? roomSides(p, r) : []; } const w = s?.kind === 'wall' && wallById(p, s.id); return w ? (sideSel === 'both' ? ['sl', 'sr'] : [sideSel]).map((k) => [w, k]) : []; }
  function curFinish() { const F = targets().map(([w, k]) => finishOf(w, k)); return { cur: F[0] || { f: 'paint', c: '#ffffff' }, multi: F.some((q) => q.f !== F[0].f || q.c !== F[0].c) }; }
  function setFinish(o, live) { for (const [w, k] of targets()) { w[k] = { ...finishOf(w, k), ...o }; } app.commit('Wall finish', true, live); }

  L.addEventListener('click', (e) => {
    const pc = e.target.closest('[data-place]'); if (pc) { const id = pc.dataset.place; app.place(app.placing?.type === id ? null : { kind: ITEMS[id] ? 'item' : 'open', type: id, r: 0 }); return; }
    const rr = e.target.closest('[data-room]'); if (rr) { app.select({ kind: 'room', id: rr.dataset.room }); app.focus2d?.(); }
    const dm = e.target.closest('[data-dim]'); if (dm) app.select({ kind: 'dim', id: dm.dataset.dim });
  });
  L.addEventListener('input', (e) => { if (e.target.id !== 'find') return; find = e.target.value.trimStart(); const c = e.target.selectionStart; renderLeft(); const f = $('#find'); f.focus(); f.setSelectionRange(c, c); });
  L.addEventListener('change', (e) => {
    if (e.target.id === 'catSel') { cat = e.target.value; find = ''; localStorage.setItem('ephouse-cat', cat); renderLeft(); }
    if (e.target.id === 'opSel') { opKind = e.target.value; renderLeft(); }
  });
  // 목록에서 도면으로 끌어 놓기
  L.addEventListener('dragstart', (e) => { const pc = e.target.closest('[data-place]'); if (!pc) return; e.dataTransfer.setData('text/x-ephouse', pc.dataset.place); e.dataTransfer.effectAllowed = 'copy'; app.place({ kind: ITEMS[pc.dataset.place] ? 'item' : 'open', type: pc.dataset.place, r: 0 }); });

  /* ---------- 오른쪽 ---------- */
  const stepper = (id, label, v, unit, opt = {}) => `<div class="stp"><label for="f-${id}">${label}</label><div class="box"><button data-step="${id}" data-d="-1" aria-label="Less">${IC.minus}</button><input id="f-${id}" data-f="${id}" value="${esc(v)}" inputmode="decimal"${opt.ro ? ' readonly' : ''}><span class="u">${unit}</span><button data-step="${id}" data-d="1" aria-label="More">${IC.plus}</button></div></div>`;
  const swatches = (id, list, cur, none) => `<div class="sws">${list.map((c) => `<button class="swc${!none && c.toLowerCase() === String(cur).toLowerCase() ? ' on' : ''}" data-color="${id}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}<label class="swc pick" title="Custom color" style="background:${none ? '' : cur}"><input type="color" data-colorin="${id}" value="${cur}"></label></div>`;
  const btn = (act, ic, label, cls = '') => `<button class="act ${cls}" data-act="${act}">${ic}<span>${label}</span></button>`;

  const fields = {}, rightIds = new Set(); // id → { get, set, step, min, max }
  const reg = (id, get, set, o) => { fields[id] = { get, set, step: o.step || 1, min: o.min ?? 0, max: o.max ?? 99999, q: o.q || 1 }; };
  const LF = (id, label, unit, get, set, o = {}) => { reg(id, get, set, o); return stepper(id, label, get(), unit, o); };
  function renderRight() {
    const p = app.plan, s = app.sel; for (const k of rightIds) delete fields[k]; rightIds.clear();
    let title = '', html = '';
    const F = (id, label, unit, get, set, o = {}) => { reg(id, get, set, o); rightIds.add(id); return stepper(id, label, get(), unit, o); };
    if (s?.kind === 'wall') {
      const w = wallById(p, s.id); if (!w) { app.select(null); return; }
      title = 'Wall';
      html += `<div class="sec-t">Layout</div><div class="grid2">`
        + F('t', 'Thickness', 'cm', () => w.t, (v) => { w.t = v; }, { min: 2, max: 100 })
        + F('h', 'Wall Height', 'cm', () => w.h, (v) => { w.h = v; }, { min: 10, max: 1000 })
        + F('z', 'Raise From Floor', 'cm', () => w.z, (v) => { w.z = v; }, { max: 500 })
        + F('al', 'Move Wall Across Axis', '%', () => w.al, (v) => { w.al = v; }, { step: 5, max: 100 })
        + F('len', 'Length', 'cm', () => Math.round(wlen(w)), (v) => { const d = norm(sub(w.b, w.a)); const nb = add(w.a, mul(d, v)); movePoints(p, [w.b], sub(nb, w.b)); syncRooms(p); }, { min: 10, step: 5 })
        + `</div><div class="sec-t">Side</div><div class="chips">${[['both', 'Both sides'], ['sl', sideRoom(p, w, 'sl')?.name || 'Outside'], ['sr', sideRoom(p, w, 'sr')?.name || 'Outside']].map(([k, n]) => `<button class="chip${sideSel === k ? ' on' : ''}" data-side="${k}">${esc(n)}</button>`).join('')}</div>`
        + (() => { const { cur, multi } = curFinish(); return finishes(cur, multi); })()
        + `<div class="acts">${btn('split', IC.split, 'Split')}${btn('allwalls', IC.copy, 'Apply to all walls')}${btn('del', IC.trash, 'Delete', 'danger')}</div>`;
    } else if (s?.kind === 'room') {
      const r = p.rooms.find((x) => x.id === s.id); if (!r) { app.select(null); return; }
      title = r.name || 'Room';
      html += `<div class="sec-t">Name</div><input class="txt" id="roomName" value="${esc(r.name)}" maxlength="40" list="roomNames"><datalist id="roomNames">${ROOM_NAMES.map((n) => `<option value="${n}">`).join('')}</datalist>`
        + `<div class="chips">${ROOM_NAMES.slice(1, 9).map((n) => `<button class="chip${r.name === n ? ' on' : ''}" data-rname="${n}">${n}</button>`).join('')}</div>`
        + `<div class="sec-t">Floor</div><div class="floors">${Object.entries(FLOORS).map(([id, f]) => `<button class="fl${r.floor === id ? ' on' : ''}" data-floor="${id}" title="${f.name}"><span style="background-image:url(${floorThumb(id)})"></span><small>${f.name}</small></button>`).join('')}</div>`
        + (() => { const { cur, multi } = curFinish(); return finishes(cur, multi); })()
        + `<div class="sec-t">Trim</div><div class="chips">${[['b', 'Baseboard'], ['c', 'Crown molding'], ['w', 'Wainscot']].map(([k, n]) => `<button class="chip${(k === 'b' ? r.trim?.b !== false : r.trim?.[k]) ? ' on' : ''}" data-trim="${k}">${n}</button>`).join('')}</div>`
        + `<div class="sec-t">Size</div><div class="info"><div><b>${fmtA(roomArea(r), 2)}</b></div><div><b>${perimeter(r.pts)}</b> around</div></div>`
        + `<div class="acts">${btn('delroom', IC.trash, 'Delete room', 'danger')}</div>`;
    } else if (s?.kind === 'open') {
      const o = p.opens.find((x) => x.id === s.id); if (!o) { app.select(null); return; }
      const w = wallById(p, o.wall), Lw = wlen(w);
      title = OPENINGS[o.type]?.name || 'Door';
      html += `<div class="sec-t">Layout</div><div class="grid2">`
        + F('ow', 'Width', 'cm', () => o.w, (v) => { o.w = v; clampOpen(p, o); }, { min: 30, max: 600 })
        + F('oh', 'Height', 'cm', () => o.h, (v) => { o.h = v; }, { min: 30, max: 400 })
        + (o.kind === 'window' ? F('os', 'From Floor', 'cm', () => o.s, (v) => { o.s = v; }, { max: 300 }) : '')
        + F('oat', 'From Wall Start', 'cm', () => Math.round(o.at * Lw - o.w / 2), (v) => { o.at = (v + o.w / 2) / Lw; clampOpen(p, o); }, { step: 5 })
        + `</div><div class="sec-t">Type</div><div class="chips">${Object.values(OPENINGS).filter((d) => d.kind === o.kind).map((d) => `<button class="chip${o.type === d.id ? ' on' : ''}" data-otype="${d.id}">${d.name}</button>`).join('')}</div>`
        + (o.kind === 'door' && !['none', 'slide'].includes(OPENINGS[o.type]?.leaf) ? `<div class="acts">${btn('flip', IC.flip, 'Flip side')}${['swing', 'barn'].includes(OPENINGS[o.type]?.leaf) ? btn('hinge', IC.rot, 'Hinge side') : ''}</div>` : '')
        + `<div class="sec-t">Color</div>` + swatches('open', ['#f6f5f2', '#f1eee8', '#d9cbb5', '#c9a273', '#b98a5c', '#8a5a3b', '#4a2b1c', '#2e2e30', '#5b6670'], o.c || '#efece6')
        + `<div class="acts">${btn('del', IC.trash, 'Delete', 'danger')}</div>`;
    } else if (s?.kind === 'item') {
      const it = p.items.find((x) => x.id === s.id); if (!it) { app.select(null); return; }
      const def = ITEMS[it.type] || {};
      title = def.name || 'Item';
      html += `<div class="sec-t">Layout</div><div class="grid2">`
        + F('ix', 'X', 'cm', () => it.x, (v) => { it.x = v; }, { step: 0.5, q: 0.5, min: -99999 })
        + F('iy', 'Y', 'cm', () => it.y, (v) => { it.y = v; }, { step: 0.5, q: 0.5, min: -99999 })
        + F('w', 'Width', 'cm', () => it.w, (v) => { it.w = v; }, { min: 5, max: 1000, step: 0.5, q: 0.5 })
        + F('d', 'Depth', 'cm', () => it.d, (v) => { it.d = v; }, { min: 5, max: 1000, step: 0.5, q: 0.5 })
        + F('ih', 'Height', 'cm', () => it.h, (v) => { it.h = v; }, { min: 1, max: 500 })
        + F('iz', 'Raise From Floor', 'cm', () => it.z || 0, (v) => { it.z = v; }, { max: 400 })
        + F('r', 'Rotation', '°', () => it.r, (v) => { it.r = ((v % 360) + 360) % 360; }, { step: 15, min: -360, max: 720 })
        + `</div>` + itemColors(it, def)
        + `<div class="acts">${btn('rot90', IC.rot, 'Rotate 90°')}${btn('mirror', IC.flip, 'Mirror')}${btn('dup', IC.copy, 'Duplicate')}${btn('lock', it.lock ? IC.lock : IC.unlock, it.lock ? 'Unlock' : 'Lock', it.lock ? 'on' : '')}${btn('reset', IC.fit, 'Reset size')}${btn('del', IC.trash, 'Delete', 'danger')}</div>`;
    } else if (s?.kind === 'dim') {
      const d = (p.dims || []).find((x) => x.id === s.id); if (!d) { app.select(null); return; }
      title = 'Measurement';
      html += `<div class="info big"><div><b>${fmtM(dist(d.a, d.b))}</b></div></div>`
        + `<div class="acts">${btn('del', IC.trash, 'Delete', 'danger')}</div>`;
    }
    // 아무것도 안 고르면 오른쪽 패널을 닫는다(도면 정보·보기·내보내기는 위 막대에)
    const had = document.body.classList.contains('has-sel');
    Rt.innerHTML = s ? `<div class="rt-h"><h2>${esc(title)}</h2><button class="x" data-act="desel" aria-label="Close">${SVG('<path d="M6 6l12 12M18 6L6 18"/>')}</button></div>${html}` : '';
    document.body.classList.toggle('has-sel', !!s);
    if (had !== !!s) app.panelResized?.();
  }
  const perimeter = (pts) => fmtM(Math.round(pts.reduce((s, q, i) => s + dist(q, pts[(i + 1) % pts.length]), 0)));
  // 색: 여러 색을 쓰는 가구는 부분마다(침대 = 이불·프레임·헤드보드·시트·베개)
  function itemColors(it, def) {
    const base = ITEM_COLORS.includes(def.c) ? ITEM_COLORS : [def.c, ...ITEM_COLORS];
    if (!def.parts) return `<div class="sec-t">Color</div>` + swatches('item', base, it.c || def.c);
    return `<div class="sec-t">Colors</div>` + def.parts.map(([k, label, d]) => {
      const cur = k === 'c' ? (it.c || def.c) : partColor(it, k, d), list = cur && !ITEM_COLORS.includes(cur) && k !== 'c' ? [cur, ...ITEM_COLORS] : base;
      const reset = k !== 'c' && it.cs?.[k] ? `<button class="prt-x" data-partx="${k}" title="Back to default">Reset</button>` : '';
      return `<div class="prt"><div class="prt-h"><span>${esc(label)}</span>${reset}</div>${swatches(k === 'c' ? 'item' : 'item:' + k, list, cur || '#cccccc', !cur)}</div>`;
    }).join('');
  }

  // 값 바꾸기: 입력·+/− (누르고 있으면 반복)
  function setField(id, v, label) {
    const f = fields[id]; if (!f) return; v = clamp(Math.round(+v / f.q) * f.q, f.min, f.max); if (!isFinite(v)) return;
    f.set(v); app.commit(label || 'Edit', true); const inp = $(`#f-${id}`); if (inp && document.activeElement !== inp) inp.value = f.get();
  }
  let rep = null;
  for (const el of [L, Rt]) el.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-step]'); if (!b) return; e.preventDefault();
    const id = b.dataset.step, d = +b.dataset.d; const go = () => { const f = fields[id]; if (f) setField(id, +f.get() + d * f.step); };
    go(); clearTimeout(rep); rep = setTimeout(function r() { go(); rep = setTimeout(r, 60); }, 380);
  });
  addEventListener('pointerup', () => { clearTimeout(rep); rep = null; });
  for (const el of [L, Rt]) el.addEventListener('change', (e) => { const f = e.target.dataset.f; if (f) { setField(f, parseFloat(e.target.value)); e.target.value = fields[f]?.get() ?? e.target.value; } });
  Rt.addEventListener('change', (e) => {
    if (e.target.dataset.f) return;
    if (e.target.id === 'roomName') { const r = app.plan.rooms.find((x) => x.id === app.sel?.id); if (r) { r.name = e.target.value.trim().slice(0, 40); app.commit('Rename room'); } return; }
    const ci = e.target.dataset.colorin; if (ci) applyColor(ci, e.target.value);
  });
  for (const el of [L, Rt]) el.addEventListener('keydown', (e) => {
    const f = e.target.dataset.f; if (!f) return;
    if (e.key === 'Enter') { e.target.blur(); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const fl = fields[f]; setField(f, +fl.get() + (e.key === 'ArrowUp' ? 1 : -1) * fl.step * (e.shiftKey ? 10 : 1)); e.target.value = fl.get(); }
  });
  Rt.addEventListener('input', (e) => { if (e.target.dataset.colorin) applyColor(e.target.dataset.colorin, e.target.value, true); });
  function applyColor(kind, c, live) {
    const p = app.plan, s = app.sel; if (!s) return;
    const [k0, part] = kind.split(':'); if (k0 === 'finish') { setFinish({ c }, live); if (!live) renderRight(); return; }
    const obj = k0 === 'wall' ? wallById(p, s.id) : k0 === 'item' ? p.items.find((x) => x.id === s.id) : p.opens.find((x) => x.id === s.id);
    if (!obj) return;
    if (part) { obj.cs = { ...(obj.cs || {}), [part]: c }; } else obj.c = c;
    app.commit('Color', true, live);
    if (!live) renderRight();
  }
  Rt.addEventListener('click', (e) => {
    const p = app.plan, s = app.sel;
    const col = e.target.closest('[data-color]'); if (col) { applyColor(col.dataset.color, col.dataset.c); return; }
    const px = e.target.closest('[data-partx]'); if (px) { const it = p.items.find((x) => x.id === s.id); if (it?.cs) { delete it.cs[px.dataset.partx]; if (!Object.keys(it.cs).length) delete it.cs; app.commit('Color'); } return; }
    const fl = e.target.closest('[data-floor]'); if (fl) { const r = p.rooms.find((x) => x.id === s.id); r.floor = fl.dataset.floor; app.commit('Floor'); return; }
    const fi = e.target.closest('[data-finish]'); if (fi) { setFinish({ f: fi.dataset.finish }); return; }
    const sd = e.target.closest('[data-side]'); if (sd) { sideSel = sd.dataset.side; renderRight(); return; }
    const tr = e.target.closest('[data-trim]'); if (tr) { const r = p.rooms.find((x) => x.id === s.id), k = tr.dataset.trim, t = { ...(r.trim || {}) }; t[k] = k === 'b' ? t.b === false : !t[k]; r.trim = t; app.commit('Trim'); return; }
    const rn = e.target.closest('[data-rname]'); if (rn) { const r = p.rooms.find((x) => x.id === s.id); r.name = rn.dataset.rname; app.commit('Rename room'); return; }
    const ot = e.target.closest('[data-otype]'); if (ot) { const o = p.opens.find((x) => x.id === s.id); const d = OPENINGS[ot.dataset.otype]; Object.assign(o, { type: d.id, w: d.w, h: d.h, s: d.s, c: d.c || o.c }); clampOpen(p, o); app.commit('Change type'); return; }
    const rr = e.target.closest('[data-room]'); if (rr) { app.select({ kind: 'room', id: rr.dataset.room }); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    const act = a.dataset.act;
    if (act === 'desel') app.select(null);
    if (act === 'del') app.deleteSel();
    if (act === 'delroom') { deleteRoom(p, s.id); app.select(null); app.commit('Delete room'); }
    if (act === 'split') { const w = wallById(p, s.id); if (splitWall(p, w, mul(add(w.a, w.b), 0.5))) { tidy(p); app.commit('Split wall'); } }
    if (act === 'allwalls') { const w = wallById(p, s.id); for (const o of p.walls) { o.t = w.t; o.h = w.h; o.z = w.z; o.al = w.al; if (w.sl) o.sl = { ...w.sl }; if (w.sr) o.sr = { ...w.sr }; } p.def.t = w.t; p.def.h = w.h; app.commit('Apply to all walls'); }
    if (act === 'flip') { const o = p.opens.find((x) => x.id === s.id); o.flip = !o.flip; app.commit('Flip door'); }
    if (act === 'hinge') { const o = p.opens.find((x) => x.id === s.id); o.hinge = !o.hinge; app.commit('Flip door'); }
    if (act === 'rot90') { const it = p.items.find((x) => x.id === s.id); it.r = (it.r + 90) % 360; app.commit('Rotate'); }
    if (act === 'dup') app.duplicate();
    if (act === 'mirror') { const it = p.items.find((x) => x.id === s.id); if (it.mx) delete it.mx; else it.mx = true; app.commit('Mirror'); }
    if (act === 'lock') { const it = p.items.find((x) => x.id === s.id); if (it.lock) delete it.lock; else it.lock = true; app.commit(it.lock ? 'Lock' : 'Unlock'); }
    if (act === 'reset') { const it = p.items.find((x) => x.id === s.id); const d = ITEMS[it.type]; if (d) Object.assign(it, { w: d.w, d: d.d, h: d.h, z: d.z }); app.commit('Reset size'); }
  });
  return { renderLeft, renderRight };
}
