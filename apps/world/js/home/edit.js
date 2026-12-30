// 집 꾸미기: EP House 의 3D(Sky) 처럼 공중에서 각도를 돌려 보며 가구를 고르고(아래 목록) 끌어서 놓는다. 목록 그림은 같은 렌더러로 한 프레임에 하나씩 찍는다.
// '추천' = 다 되어 있는 집(presets.js) 입히기, '벽' = 벽 세우고 문 달기(walltool.js), '바닥·벽지' = 방마다 마감.
// 빈 곳 끌기 = 돌려 보기, 휠·두 손가락 = 확대, 오른쪽 버튼·두 손가락 끌기 = 옮겨 보기. R 돌리기 · Delete · Ctrl+Z/Y/D · 화살표.
import * as THREE from 'three';
import { Q } from '../quality.js';
import { lambertize } from '../gfx.js';
import { ITEMS, CATS, FLOORS, WALLS, WALL_COLORS, ITEM_COLORS, OPENINGS, buildOpening, restZ, ridersOf, buildItem, floorCanvasOf, wallCanvasOf } from '../house/catalog.js';
import { cross, sub } from '../house/util.js';
import { CAT, ITEM, FLOOR, WALL, DOOR } from './names.js';
import { IN, W, H, TI, CEIL, SKIP, DOORS, MAX_ITEMS, MAX_DATA, makeItem, emptyHome, fromPreset, pack, roomAt, roomNames } from './plan.js';
import { PRESETS } from './presets.js';
import { createWallTool, CUT } from './walltool.js';
import { length } from './walls.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), RAD = Math.PI / 180;
export const nameOf = (type) => ITEM[type] || ITEMS[type].name;
// 벽에 붙는 것: 끌면 가까운 벽을 따라 움직이고 저절로 벽을 등진다
const WALLED = new Set(['whiteboard', 'wall_shelf', 'wall_cabinet', 'range_hood', 'mirror', 'towel_rail', 'paper_holder', 'sconce', 'string_lights', 'wall_art', 'ac_wall', 'mirror_round', 'gallery_wall', 'wall_clock', 'tv_wall', 'radiator']);
const onWall = (t) => WALLED.has(t) || ITEMS[t].cat === 'Windows';
const flatItem = (it) => ITEMS[it.type].cat === 'Rugs' || it.h < 4;
const ICON = { rot: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V5a1 1 0 0 1 1-1h11"/>', del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', flip: '<path d="M12 3v18M8 7 3 17h5zM16 7l5 10h-5z"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', undo: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>' };
Object.assign(ICON, { spin: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5"/>', pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14 7l3 3"/>', wh: '<path d="M3 9h18v6H3zM9 9v6M15 9v6"/>', wv: '<path d="M9 3h6v18H9zM9 9h6M9 15h6"/>', door: '<path d="M6 21V3h12v18M3 21h18M14.5 12v.5"/>' });
const ic = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

export function createEdit(A) {
  const { ui, canvas, camera, st, R, scene, world, items, draw, drop, poseItem, rebuild, settle, changed, say, sound } = A;
  const box = document.createElement('div'); box.className = 'hm-edit'; box.hidden = true;
  box.innerHTML = `<div class="hm-sel" hidden></div><div class="hm-hist"><button type="button" class="hm-b" data-e="undo" title="되돌리기 (Ctrl+Z)">${ic('undo')}</button><button type="button" class="hm-b" data-e="redo" title="다시 하기 (Ctrl+Y)">${ic('redo')}</button></div>
    <div class="hm-panel"><div class="hm-cats"></div><div class="hm-list"></div></div>`;
  ui.append(box);
  const $ = (s) => box.querySelector(s), listEl = $('.hm-list'), selEl = $('.hm-sel');
  let on = false, cat = 'preset', query = '', room = 0, part = 'fl', sel = null, look = null; // look = 지금 입힌 추천 집
  const D = { x: W / 200, z: H / 200 - 0.25, yaw: 0, pitch: 1.0, dist: 15 }, E = { ...D };

  const FARV = 25; // 가장 멀리 본 거리

  /* ---------- 되돌리기 ---------- */
  const past = [], future = []; const snap = () => JSON.stringify({ walls: st.walls, doors: st.doors, fin: st.fin, items: st.items }), shape = (o) => JSON.stringify([o.walls, o.doors, o.fin]); let cur = snap();
  function commit() { const s = snap(); if (s === cur) return; past.push(cur); if (past.length > 60) past.shift(); future.length = 0; cur = s; settle(); changed(); paintHist(); }
  function restore(s) {
    const o = JSON.parse(s), re = shape(st) !== shape(o); Object.assign(st, { walls: o.walls, doors: o.doors, fin: o.fin, items: o.items }); if (re) { rebuild(); room = Math.min(room, st.fin.length - 1); tool.clear(); } cur = snap();
    for (const id of [...items.keys()]) drop(id); for (const it of st.items) draw(it);
    if (sel && !st.items.some((i) => i.id === sel)) sel = null; settle(); changed(); paintHist(); paintSel(); mark(); if (cat === 'room') paintList();
  }
  const undo = () => { if (past.length) { future.push(cur); restore(past.pop()); } }, redo = () => { if (future.length) { past.push(cur); restore(future.pop()); } };
  const paintHist = () => { $('[data-e=undo]').disabled = !past.length; $('[data-e=redo]').disabled = !future.length; };

  /* ---------- 놓는 자리 ---------- */
  const byId = (id) => st.items.find((i) => i.id === id);
  const half = (it) => { const c = Math.abs(Math.cos(it.r * RAD)), s = Math.abs(Math.sin(it.r * RAD)); return [(c * it.w + s * it.d) / 2, (s * it.w + c * it.d) / 2]; };
  // 벽마다 네모(cm): 안벽은 가구를 밀어내고, 바깥벽은 IN 으로 막는다
  const inner = () => [...A.shell.geo.values()].filter((f) => f.w.t <= TI).map((f) => { const { a, b, t } = f.w; return { x0: Math.min(a[0], b[0]) - t / 2, x1: Math.max(a[0], b[0]) + t / 2, y0: Math.min(a[1], b[1]) - t / 2, y1: Math.max(a[1], b[1]) + t / 2 }; });
  // (x, y) 로 옮긴다: 벽 붙이기, 벽·옆 가구에 가까우면 딱 붙음
  function place(it, x, y) {
    if (onWall(it.type)) {
      let best = null;
      for (const f of A.shell.geo.values()) for (const s of [1, -1]) {
        const [u0, u1] = (s > 0 ? f.left : f.right).slice().sort((a, b) => a - b), n = [f.n[0] * s, f.n[1] * s], off = s > 0 ? f.hl : f.hr;
        const fx = f.w.a[0] + n[0] * off, fy = f.w.a[1] + n[1] * off; if (fx + n[0] < IN.x0 || fy + n[1] < IN.y0 || fx + n[0] > IN.x1 || fy + n[1] > IN.y1) continue;
        const dx = x - fx, dy = y - fy, v = dx * n[0] + dy * n[1], q = dx * f.d[0] + dy * f.d[1], pad = Math.min(it.w, u1 - u0) / 2, u = clamp(q, u0 + pad, u1 - pad), dd = Math.hypot(q - u, v < 0 ? v * 1.6 : v);
        if (!best || dd < best.dd) best = { dd, n, x: fx + f.d[0] * u + n[0] * (it.d / 2 + 0.4), y: fy + f.d[1] * u + n[1] * (it.d / 2 + 0.4) };
      }
      it.r = Math.round(-Math.atan2(best.n[0], best.n[1]) / RAD); it.x = Math.round(best.x * 10) / 10; it.y = Math.round(best.y * 10) / 10; return;
    }
    const [hx, hy] = half(it), g = 0.3, small = ITEMS[it.type].on, flat = flatItem(it);
    x = clamp(x, IN.x0 + hx + g, Math.max(IN.x0 + hx + g, IN.x1 - hx - g)); y = clamp(y, IN.y0 + hy + g, Math.max(IN.y0 + hy + g, IN.y1 - hy - g));
    if (!small) {
      const near = 9; if (!flat) { if (x - hx - IN.x0 < near) x = IN.x0 + hx + g; if (IN.x1 - x - hx < near) x = IN.x1 - hx - g; if (y - hy - IN.y0 < near) y = IN.y0 + hy + g; if (IN.y1 - y - hy < near) y = IN.y1 - hy - g; }
      const N = flat ? 0 : near;
      if ((it.z || 0) < CEIL - 20) for (let k = 0; k < 2; k++) for (const b of inner()) {
        if (y + hy <= b.y0 || y - hy >= b.y1 || x + hx <= b.x0 || x - hx >= b.x1) { // 안 겹침: 가까우면 붙임
          if (y + hy > b.y0 && y - hy < b.y1) { if (x < b.x0 && b.x0 - x - hx < N) x = b.x0 - hx - g; else if (x > b.x1 && x - hx - b.x1 < N) x = b.x1 + hx + g; }
          if (x + hx > b.x0 && x - hx < b.x1) { if (y < b.y0 && b.y0 - y - hy < N) y = b.y0 - hy - g; else if (y > b.y1 && y - hy - b.y1 < N) y = b.y1 + hy + g; }
          continue;
        }
        const c = [[b.x0 - hx - g - x, 0], [b.x1 + hx + g - x, 0], [0, b.y0 - hy - g - y], [0, b.y1 + hy + g - y]].sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]))[0]; x += c[0]; y += c[1];
      }
      // 옆 가구: 변끼리 맞닿게, 맞닿으면 뒷선도 나란히
      if (!flat) for (const o of st.items) {
        if (o.id === it.id || ITEMS[o.type].on || flatItem(o) || onWall(o.type) || (o.z || 0) >= (it.z || 0) + it.h || (it.z || 0) >= (o.z || 0) + o.h) continue; const [ox, oy] = half(o), T = 6;
        if (Math.abs(y - o.y) < hy + oy - 1) for (const s of [-1, 1]) if (Math.abs(x - (o.x + s * (ox + hx))) < T) { x = o.x + s * (ox + hx + 0.2); for (const q of [-1, 1]) if (Math.abs(y + q * hy - o.y - q * oy) < T) { y = o.y + q * (oy - hy); break; } }
        if (Math.abs(x - o.x) < hx + ox - 1) for (const s of [-1, 1]) if (Math.abs(y - (o.y + s * (oy + hy))) < T) { y = o.y + s * (oy + hy + 0.2); for (const q of [-1, 1]) if (Math.abs(x + q * hx - o.x - q * ox) < T) { x = o.x + q * (ox - hx); break; } }
      }
    }
    it.x = Math.round(x * 10) / 10; it.y = Math.round(y * 10) / 10; if (small) it.z = restZ(it, st.items);
  }
  const pose = (it) => { const g = items.get(it.id); if (g) poseItem(g, it); };
  function move(it, x, y, riders) {
    const x0 = it.x, y0 = it.y, r0 = it.r; place(it, x, y); pose(it); const a = (it.r - r0) * RAD, c = Math.cos(a), s = Math.sin(a);
    for (const o of riders || []) { const dx = o.x - x0, dy = o.y - y0; o.x = it.x + dx * c - dy * s; o.y = it.y + dx * s + dy * c; o.r += it.r - r0; pose(o); }
  }
  function turn(it, deg) {
    if (onWall(it.type)) return say('벽에 붙는 물건은 끌면 방향이 저절로 맞아요'); const rd = ridersOf(it, st.items), x = it.x, y = it.y, a = deg * RAD, c = Math.cos(a), s = Math.sin(a);
    it.r = ((it.r + deg) % 360 + 360) % 360; for (const o of rd) { const dx = o.x - x, dy = o.y - y; o.x = x + dx * c - dy * s; o.y = y + dx * s + dy * c; o.r = (o.r + deg) % 360; pose(o); }
    move(it, x, y, rd); commit(); mark();
  }
  function room4(n = 1) { if (st.items.length + n <= MAX_ITEMS && pack(st).length < MAX_DATA - 400) return true; say(`가구는 ${MAX_ITEMS}개까지 놓을 수 있어요`); return false; }
  function add(type, x, y) {
    if (!room4()) return null; const it = makeItem(type, x ?? D.x * 100, y ?? D.z * 100, 0); st.items.push(it); place(it, it.x, it.y); draw(it); sel = it.id; paintSel(); mark(); return it;
  }
  function remove(id) { const it = byId(id); if (!it) return; const rd = ridersOf(it, st.items); st.items.splice(st.items.indexOf(it), 1); drop(id); for (const o of rd) { o.z = restZ(o, st.items); pose(o); } if (sel === id) sel = null; commit(); paintSel(); mark(); try { sound?.tap?.(0, 0, 0, 0.5); } catch {} }
  function dup() { const it = byId(sel); if (!it || !room4()) return; const c = { ...it, id: makeItem(it.type, 0, 0).id }; st.items.push(c); const [hx] = half(it); place(c, it.x + (it.x + hx * 3 < IN.x1 ? 1 : -1) * (hx * 2 + 8), it.y); draw(c); sel = c.id; commit(); paintSel(); mark(); }

  /* ---------- 고른 것 표시: 바닥 테두리 + 상자 ---------- */
  const edgeG = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), edge = new THREE.LineSegments(edgeG, new THREE.LineBasicMaterial({ color: '#16181d', depthTest: false, transparent: true, opacity: 0.85 })); edge.renderOrder = 9; edge.visible = false; scene.add(edge);
  function mark() { const it = on && byId(sel); edge.visible = !!it; if (!it) return; edge.scale.set(it.w / 100 + 0.03, it.h / 100 + 0.02, it.d / 100 + 0.03); edge.position.set(it.x / 100, ((it.z || 0) + it.h / 2) / 100, it.y / 100); edge.rotation.y = -it.r * RAD; }
  function paintSel() {
    const w0 = walling() && tool.sel; if (w0?.v) return paintWall(w0);
    const it = byId(sel); selEl.hidden = !it; box.classList.toggle('has', !!it); ui.classList.toggle('has', !!it); if (!it) return; const w = onWall(it.type), d = ITEMS[it.type], lift = w && d.cat !== 'Windows' || d.cat === 'Light' && it.z > 100;
    selEl.innerHTML = `<div class="r"><b>${nameOf(it.type)}</b>${w ? '' : `<button type="button" data-e="rot" title="돌리기 (R)">${ic('rot')}</button><button type="button" class="tx" data-e="rot15" title="조금 돌리기 (Shift+R)">15°</button>`}<button type="button" data-e="flip" title="뒤집기">${ic('flip')}</button>${lift ? `<button type="button" data-e="up" title="위로">${ic('up')}</button><button type="button" data-e="down" title="아래로">${ic('down')}</button>` : ''}<button type="button" data-e="dup" title="복사 (Ctrl+D)">${ic('copy')}</button><button type="button" class="red" data-e="del" title="지우기 (Delete)">${ic('del')}</button></div>
      <div class="c">${[...new Set([d.c, ...ITEM_COLORS])].map((c) => `<button type="button" data-c="${c}" style="--c:${c}" aria-label="${c}"${c.toLowerCase() === (it.c || d.c).toLowerCase() ? ' class="on"' : ''}></button>`).join('')}</div>`;
  }

  // 고른 벽·문
  function paintWall({ k, v }) {
    selEl.hidden = false; box.classList.add('has'); ui.classList.add('has'); const b = (e, t, i, c = '') => `<button type="button" data-w="${e}" title="${t}"${c}>${i}</button>`;
    selEl.innerHTML = k === 'wall' ? `<div class="r"><b>벽 <small>${tool.len(length(v))}</small></b>${b('door', '문 달기', ic('door'))}${b('del', '지우기 (Delete)', ic('del'), ' class="red"')}</div>`
      : `<div class="r"><b>${DOOR[v.type]}</b>${b('flip', '여는 쪽 바꾸기 (R)', ic('spin'))}${b('hinge', '손잡이 쪽 바꾸기', ic('flip'))}${b('del', '지우기 (Delete)', ic('del'), ' class="red"')}</div>
      <div class="c">${[...new Set([OPENINGS[v.type].c, '#ffffff', '#8a5a3b', '#4a2b1c', '#26262a', '#6f8a7d', '#3f5466', '#b86b4b'])].map((c) => `<button type="button" data-dc="${c}" style="--c:${c}" aria-label="${c}"${c === (v.c || OPENINGS[v.type].c) ? ' class="on"' : ''}></button>`).join('')}</div>`;
  }

  /* ---------- 목록 ---------- */
  const walling = () => on && cat === 'wall' && !query;
  const cats = CATS.filter((c) => c !== 'Structure'), all = Object.keys(ITEMS).filter((t) => !SKIP.has(t));
  function paintCats() {
    $('.hm-cats').innerHTML = `<label class="hm-find"><input type="search" placeholder="가구 찾기" value="" maxlength="20" autocomplete="off"></label>${[['preset', '추천'], ['wall', '벽'], ['room', '바닥·벽지']].map(([k, n]) => `<button type="button" data-cat="${k}"${cat === k ? ' class="on"' : ''}>${n}</button>`).join('')}` + cats.map((c) => `<button type="button" data-cat="${c}"${c === cat ? ' class="on"' : ''}>${CAT[c] || c}</button>`).join('');
    $('.hm-find input').value = query;
  }
  const shots = new Map(); let queue = [];
  function paintList() {
    listEl.scrollLeft = 0; queue = []; listEl.classList.toggle('fin', cat === 'room' && !query); queueMicrotask(resize); tool.set(walling()); if (walling()) { sel = null; mark(); } paintSel();
    if (cat === 'preset' && !query) {
      listEl.innerHTML = `<button type="button" class="hm-card big" data-spin>${ic('spin')}<span>다른 추천</span></button>` + [{ id: 'empty', name: '빈 큰 방' }, ...PRESETS].map((q) => `<button type="button" class="hm-card${q.id === look ? ' on' : ''}" data-look="${q.id}"><canvas width="200" height="150"></canvas><span>${q.name}</span></button>`).join('');
      for (const b of listEl.querySelectorAll('[data-look]')) planShot(b.querySelector('canvas'), PRESETS.find((q) => q.id === b.dataset.look)); return;
    }
    if (walling()) {
      const c = (a, i, n, q = '') => `<button type="button" class="hm-card big${q}" data-w="${a}">${ic(i)}<span>${n}</span></button>`;
      listEl.innerHTML = c('draw', 'pen', '벽 그리기', tool.draw ? ' on' : '') + c('h', 'wh', '가로 벽') + c('v', 'wv', '세로 벽') + DOORS.map((t) => `<button type="button" class="hm-card" data-door="${t}"><canvas width="200" height="150"></canvas><span>${DOOR[t]}</span></button>`).join('') + c('wipe', 'del', '벽 모두 치우기');
      seen.disconnect(); for (const b of listEl.children) if (b.dataset.door) seen.observe(b); return;
    }
    if (cat === 'room' && !query) {
      if (!st.fin[room]) room = 0; const f = st.fin[room], names = roomNames(A.plan);
      listEl.innerHTML = `<div class="hm-row"><span class="seg">${names.map((n, k) => `<button type="button" data-room="${k}"${k === room ? ' class="on"' : ''}>${n}</button>`).reverse().join('')}</span><span class="seg"><button type="button" data-part="fl"${part === 'fl' ? ' class="on"' : ''}>바닥</button><button type="button" data-part="wf"${part === 'wf' ? ' class="on"' : ''}>벽</button></span>
        <button type="button" class="tx" data-e="clear">가구 모두 치우기</button></div>
        <div class="hm-sw">${Object.entries(part === 'fl' ? FLOORS : WALLS).map(([k, v]) => `<button type="button" data-fin="${k}"${f[part] === k ? ' class="on"' : ''}><canvas width="64" height="64"></canvas><span>${(part === 'fl' ? FLOOR : WALL)[k] || v.name}</span></button>`).join('')}</div>
        ${part === 'wf' ? `<div class="hm-cols">${WALL_COLORS.map((c) => `<button type="button" data-wc="${c}" style="--c:${c}" aria-label="${c}"${c === f.wc ? ' class="on"' : ''}></button>`).join('')}</div>` : ''}`;
      queue = [...listEl.querySelectorAll('[data-fin]')].map((b) => () => { const c = part === 'fl' ? floorCanvasOf(b.dataset.fin, 128) : wallCanvasOf(b.dataset.fin, 128), x = b.querySelector('canvas')?.getContext('2d'); if (!x) return; x.drawImage(c, 0, 0, 64, 64); if (part === 'wf') { x.globalCompositeOperation = 'multiply'; x.fillStyle = st.fin[room].wc; x.fillRect(0, 0, 64, 64); } });
      return;
    }
    const q = query.trim().toLowerCase().replace(/\s/g, ''), L = q ? all.filter((t) => (nameOf(t) + ITEMS[t].name + (CAT[ITEMS[t].cat] || '')).toLowerCase().replace(/\s/g, '').includes(q)) : all.filter((t) => ITEMS[t].cat === cat || (cat === 'Decor' && ITEMS[t].cat === 'Structure'));
    listEl.innerHTML = L.map((t) => `<button type="button" class="hm-card" data-type="${t}"><canvas width="200" height="150"></canvas><span>${nameOf(t)}</span></button>`).join('') || '<p>찾는 가구가 없어요</p>';
    seen.disconnect(); for (const c of listEl.children) if (c.dataset.type) seen.observe(c);
  }
  const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); queue.push(() => shot(e.target)); } }, { root: listEl, rootMargin: '0px 200px' });
  // 카드 그림: 지금 캔버스 한 귀퉁이에 그 가구만 그려서 옮겨 담는다(곧바로 이어지는 본 그림이 덮는다). 장면의 빛을 그대로 써서 셰이더를 새로 만들지 않는다
  const tcam = new THREE.PerspectiveCamera(30, 4 / 3, 0.01, 60), tbg = new THREE.Color('#ffffff'), FAR = 500;
  function shot(card) {
    const door = card.dataset.door, type = card.dataset.type || door, cv = card.querySelector('canvas'); if (!card.isConnected) return;
    if (!shots.has(type)) {
      const d = door ? OPENINGS[type] : ITEMS[type], g = door ? new THREE.Group().add(buildOpening({ type, kind: 'door', w: d.w, h: d.h, s: 0, c: d.c }, TI)) : buildItem({ type, w: d.w, d: d.d, h: d.h, c: d.c }); if (Q.lambert) lambertize(g);
      const b = new THREE.Box3().setFromObject(g), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z) * 0.62 + 0.05;
      g.position.x = FAR; c.x += FAR; tcam.position.copy(c).addScaledVector(new THREE.Vector3(0.75, 0.62, 1.15).normalize(), r / Math.tan(15 * RAD) * 0.9); tcam.lookAt(c);
      const bg = scene.background, sh = R.shadowMap.autoUpdate, pr = R.getPixelRatio(), w = Math.min(200, R.domElement.width), h = Math.round(w * 0.75), e = edge.visible;
      scene.add(g); scene.background = tbg; world.visible = false; edge.visible = false; R.shadowMap.autoUpdate = false; R.setViewport(0, 0, w / pr, h / pr); R.setScissor(0, 0, w / pr, h / pr); R.setScissorTest(true); R.render(scene, tcam);
      const o = document.createElement('canvas'); o.width = 200; o.height = 150; o.getContext('2d').drawImage(R.domElement, 0, R.domElement.height - h, w, h, 0, 0, 200, 150); shots.set(type, o);
      R.setScissorTest(false); R.setViewport(0, 0, R.domElement.width / pr, R.domElement.height / pr); scene.background = bg; world.visible = true; edge.visible = e; R.shadowMap.autoUpdate = sh; g.removeFromParent(); g.traverse((q) => q.geometry?.dispose());
    }
    cv.getContext('2d').drawImage(shots.get(type), 0, 0);
  }
  // 추천 집 그림: 위에서 본 도면
  function planShot(cv, q) {
    const x = cv.getContext('2d'), k = 0.212, X = (v) => 7 + v * k, Y = (v) => 5 + v * k; x.fillStyle = '#efe6d6'; x.fillRect(X(0), Y(0), W * k, H * k);
    const items = q ? q.items.map(([type, a, b, r, o]) => ({ ...ITEMS[type], ...o, type, x: a, y: b, r })).filter((i) => !onWall(i.type) && (i.z || 0) < 150 && !i.on) : []; items.sort((a, b) => a.h - b.h);
    for (const i of items) { x.save(); x.translate(X(i.x), Y(i.y)); x.rotate(i.r * RAD); x.fillStyle = i.c; x.fillRect(-i.w * k / 2, -i.d * k / 2, i.w * k, i.d * k); x.strokeStyle = 'rgba(0,0,0,.28)'; x.lineWidth = 1; x.strokeRect(-i.w * k / 2, -i.d * k / 2, i.w * k, i.d * k); x.restore(); }
    x.strokeStyle = '#16181d'; x.lineCap = 'square'; x.lineWidth = 5; x.strokeRect(X(0), Y(0), W * k, H * k); x.lineWidth = 4; for (const [a, b, c, d] of q?.walls || []) { x.beginPath(); x.moveTo(X(a), Y(b)); x.lineTo(X(c), Y(d)); x.stroke(); }
    x.strokeStyle = '#efe6d6'; x.lineCap = 'butt'; for (const [t, a, b, o] of q?.doors || []) { const v = q.walls.some((w) => w[0] === w[2] && w[0] === a && b > Math.min(w[1], w[3]) && b < Math.max(w[1], w[3])), h = (o?.w || OPENINGS[t].w) / 2; x.beginPath(); x.moveTo(X(a - (v ? 0 : h)), Y(b - (v ? h : 0))); x.lineTo(X(a + (v ? 0 : h)), Y(b + (v ? h : 0))); x.stroke(); }
  }
  function wear(id) {
    const q = PRESETS.find((p) => p.id === id); sel = null; look = id; const s = q ? fromPreset(q, restZ) : emptyHome(); past.push(cur); if (past.length > 60) past.shift(); future.length = 0; restore(JSON.stringify(s));
    for (const b of listEl.querySelectorAll('[data-look]')) { b.classList.toggle('on', b.dataset.look === id); if (b.dataset.look === id) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } say((q ? q.name : '빈 큰 방') + ' · 되돌리기로 취소할 수 있어요');
  }
  function finish(patch) { Object.assign(st.fin[room], patch); rebuild(); cutaway(); commit(); }

  /* ---------- 누르기 ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), pl = new THREE.Plane(), hitV = new THREE.Vector3();
  const aim = (e) => { ndc.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ray.setFromCamera(ndc, camera); };
  const at = (y) => { pl.set(new THREE.Vector3(0, 1, 0), -y); return ray.ray.intersectPlane(pl, hitV) ? [hitV.x * 100, hitV.z * 100] : null; };
  function pick(e) {
    aim(e); const h = ray.intersectObjects([...items.values()].filter((g) => g.visible), true)[0]; if (!h) return null;
    const w = ray.intersectObjects(A.shell.walls.filter((q) => q.g.visible).map((q) => q.g), true)[0]; if (w && w.distance < h.distance - 0.05) return null;
    let o = h.object; while (o && !o.userData.id) o = o.parent; return o ? { it: byId(o.userData.id), y: h.point.y } : null;
  }
  const tool = createWallTool({ A, scene, onWall, place, move, ridersOf, half, commit, say, at, repaint: () => { if (on) { paintSel(); if (cat === 'room') paintList(); } } });
  const screen = (v) => { const q = hitV.copy(v).project(camera); return [(q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight]; };
  const pts = new Map(); let drag = null, pinch = null, card = null;
  const grab = (it, e, y) => { aim(e); const q = at(y); drag = { it, y, id: e.pointerId, ox: q ? it.x - q[0] : 0, oy: q ? it.y - q[1] : 0, x: e.clientX, py: e.clientY, moved: false, riders: ridersOf(it, st.items) }; };
  function down(e) {
    if (!on) return; if (e.pointerType !== 'mouse') document.documentElement.classList.add('touch'); document.activeElement?.blur?.(); try { canvas.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { if (drag?.moved) commit(); drag = null; tool.end(); const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return; }
    if (walling()) { aim(e); if (e.button === 0 && tool.down(e, ray.ray, screen)) return; drag = { cam: e.button === 1 || e.shiftKey ? 'pan' : 'turn', id: e.pointerId, x: e.clientX, py: e.clientY, moved: false }; return; }
    const h = e.button === 0 ? pick(e) : null;
    if (h?.it) { if (sel !== h.it.id) { sel = h.it.id; paintSel(); mark(); } grab(h.it, e, h.y); }
    else drag = { cam: e.button === 0 && !e.shiftKey ? 'turn' : 'pan', id: e.pointerId, x: e.clientX, py: e.clientY, moved: false };
  }
  const pan = (dx, dy) => { const k = D.dist * 0.0011, s = Math.sin(D.yaw), c = Math.cos(D.yaw); D.x = clamp(D.x - (dx * c + dy * s) * k, 0, W / 100); D.z = clamp(D.z - (-dx * s + dy * c) * k, 0, H / 100); };
  function moveP(e) {
    if (!on) return; const p = pts.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; D.dist = clamp(D.dist * pinch.d / Math.max(20, d), 3, FARV); pan(x - pinch.x, y - pinch.y); pinch = { d, x, y }; return; }
    if (tool.busy) { aim(e); return tool.move(e); }
    if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.py; if (!drag.moved && Math.hypot(dx, dy) < 5) return; drag.moved = true;
    if (drag.cam) { if (drag.cam === 'turn') { D.yaw -= dx * 0.006; D.pitch = clamp(D.pitch + dy * 0.005, 0.35, 1.5); } else pan(dx, dy); drag.x = e.clientX; drag.py = e.clientY; }
    else { aim(e); const q = at(drag.y); if (q) { move(drag.it, q[0] + drag.ox, q[1] + drag.oy, drag.riders); mark(); } }
  }
  function up(e) {
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (tool.busy) return e.type === 'pointercancel' ? tool.end() : tool.up(e); if (!drag || drag.id !== e.pointerId) return; const d = drag; drag = null;
    if (d.cam) { if (d.moved || d.cam !== 'turn') return; if (walling()) tool.clear(); else if (sel) { sel = null; paintSel(); mark(); } else if (cat === 'room' && !query) { aim(e); const q = at(0), i = q ? roomAt(A.plan, ...q) : -1; if (i >= 0 && i !== room) { room = i; paintList(); } } } else if (d.moved || d.fresh) { commit(); try { sound?.tap?.(0, 0, 0, 0.7); } catch {} }
  }
  const wheel = (e) => { if (!on) return; e.preventDefault(); D.dist = clamp(D.dist * Math.exp(e.deltaY * 0.001), 3, FARV); };
  const menu = (e) => { if (on) e.preventDefault(); };
  canvas.addEventListener('pointerdown', down); canvas.addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('contextmenu', menu);
  addEventListener('pointermove', moveP); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  // 목록의 카드: 누르면 가운데에 놓고, 목록 밖으로 끌면 그 자리에 놓는다
  listEl.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-type]'); card = b && e.button === 0 ? { type: b.dataset.type, id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
  const cardMove = (e) => { if (!card || card.id !== e.pointerId || !on || card.y - e.clientY < 24 || e.clientY > listEl.parentElement.getBoundingClientRect().top) return; const c = card; card = null; aim(e); const q = at(0) || []; const it = add(c.type, q[0], q[1]); if (it) { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { it, y: (it.z || 0) / 100, id: e.pointerId, ox: 0, oy: 0, x: e.clientX, py: e.clientY, moved: true, fresh: true, riders: [] }; dragged = true; } };
  let dragged = false; addEventListener('pointermove', cardMove);
  listEl.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { listEl.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  box.addEventListener('pointerdown', () => { dragged = false; });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur(); const d = b.dataset, it = byId(sel);
    if (d.type) { card = null; if (dragged) return; const n = add(d.type); if (n) { commit(); try { sound?.tap?.(0, 0, 0, 0.7); } catch {} } }
    else if (d.cat) { cat = d.cat; query = ''; if (cat === 'wall') D.pitch = Math.max(D.pitch, 1.25); paintCats(); paintList(); }
    else if (d.look) wear(d.look); else if ('spin' in d) wear(PRESETS[(PRESETS.findIndex((p) => p.id === look) + 1) % PRESETS.length].id);
    else if (d.door) tool.door(d.door, D.x * 100, D.z * 100); else if (d.dc) tool.change({ c: d.dc });
    else if (d.w === 'draw') { tool.toggle(); b.classList.toggle('on', tool.draw); } else if (d.w === 'h' || d.w === 'v') tool.line(d.w === 'v' ? 1 : 0, D.x * 100, D.z * 100); else if (d.w === 'wipe') tool.wipe(); else if (d.w === 'del') tool.del(); else if (d.w === 'door') tool.door('door', 0, 0); else if (d.w === 'flip' || d.w === 'hinge') tool.change({ [d.w]: tool.sel?.v[d.w] ? 0 : 1 });
    else if (d.room) { room = +d.room; paintList(); } else if (d.part) { part = d.part; paintList(); }
    else if (d.fin) { finish({ [part]: d.fin }); for (const q of listEl.querySelectorAll('[data-fin]')) q.classList.toggle('on', q === b); }
    else if (d.wc) { finish({ wc: d.wc }); const x = listEl.querySelector('.hm-sw')?.scrollLeft; paintList(); if (x) listEl.querySelector('.hm-sw').scrollLeft = x; }
    else if (d.c && it) { it.c = d.c; draw(it); commit(); paintSel(); }
    else if (d.e === 'undo') undo(); else if (d.e === 'redo') redo();
    else if (d.e === 'clear') { sel = null; past.push(cur); future.length = 0; restore(JSON.stringify({ ...st, items: [] })); say('가구를 모두 치웠어요. 되돌리기로 취소할 수 있어요.'); }
    else if (it) { if (d.e === 'rot') turn(it, 90); else if (d.e === 'rot15') turn(it, 15); else if (d.e === 'flip') { it.mx = it.mx ? 0 : 1; pose(it); commit(); } else if (d.e === 'dup') dup(); else if (d.e === 'del') remove(it.id); else if (d.e === 'up' || d.e === 'down') { it.z = clamp((it.z || 0) + (d.e === 'up' ? 10 : -10), 0, CEIL - it.h); pose(it); mark(); commit(); } }
  });
  box.addEventListener('input', (e) => { if (e.target.closest('.hm-find')) { query = e.target.value; paintList(); } });
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Enter') e.target.blur(); });

  function key(e) { // 꾸미기에서 쓴 키면 true
    const c = e.code, it = byId(sel), ctrl = e.ctrlKey || e.metaKey;
    if (ctrl) { if (c === 'KeyZ') { e.shiftKey ? redo() : undo(); } else if (c === 'KeyY') redo(); else if (c === 'KeyD') dup(); else return false; e.preventDefault(); return true; }
    if (walling() && tool.sel?.v) { const s = tool.sel; if (c === 'Escape') tool.clear(); else if (c === 'Delete' || c === 'Backspace') tool.del(); else if (c === 'KeyR' && s.k === 'door') tool.change({ flip: s.v.flip ? 0 : 1 }); else if (c.startsWith('Arrow')) tool.nudge((c === 'ArrowRight') - (c === 'ArrowLeft'), (c === 'ArrowDown') - (c === 'ArrowUp')); else return false; e.preventDefault(); return true; }
    if (c === 'Escape') { if (sel) { sel = null; paintSel(); mark(); } return true; }
    if (!it) return false;
    if (c === 'KeyR') turn(it, e.shiftKey ? 15 : 90); else if (c === 'Delete' || c === 'Backspace') remove(it.id);
    else if (c.startsWith('Arrow')) { const k = e.shiftKey ? 20 : 5, dx = (c === 'ArrowRight') - (c === 'ArrowLeft'), dy = (c === 'ArrowDown') - (c === 'ArrowUp'); const rd = ridersOf(it, st.items); const x0 = it.x, y0 = it.y; move(it, it.x + dx * k, it.y + dy * k, rd); if (it.x === x0 && it.y === y0) move(it, it.x + dx * 12, it.y + dy * 12, rd); mark(); commit(); }
    else return false; e.preventDefault(); return true;
  }

  // 카메라와 집 가운데 사이를 막는 벽은 숨긴다
  let wasCut = false;
  function cutaway() {
    const cut = walling(); for (const w of A.shell.walls) w.g.scale.y = cut ? CUT : 1;
    if (cut) { for (const w of A.shell.walls) w.g.visible = true; A.shell.ceil.visible = false; for (const it of st.items) { const g = items.get(it.id); if (g) g.visible = (it.z || 0) < 80; } wasCut = true; return; } // 벽 칸: 벽을 낮게 잘라 한눈에, 벽에 높이 걸린 것·천장등은 숨긴다
    if (wasCut) for (const g of items.values()) g.visible = true; wasCut = false;
    const c = [camera.position.x * 100, camera.position.z * 100], t = [D.x * 100, D.z * 100];
    for (const w of A.shell.walls) { const d = sub(w.b, w.a), sa = Math.sign(cross(d, sub(c, w.a))), sb = Math.sign(cross(d, sub(t, w.a))); w.g.visible = !(sa !== sb && sa !== 0); }
    A.shell.ceil.visible = false;
    // 숨긴 벽에 붙은 것(커튼·액자)도 같이 숨긴다(고른 것은 그대로)
    for (const it of st.items) { if (!onWall(it.type)) continue; const g = items.get(it.id); if (!g) continue; let b = null; for (const w of A.shell.walls) { const d = sub(w.b, w.a), l = Math.hypot(d[0], d[1]), p = sub([it.x, it.y], w.a), u = (p[0] * d[0] + p[1] * d[1]) / l, v = Math.abs(cross(d, p)) / l; if (u > -5 && u < l + 5 && v < 45 && (!b || v < b.v)) b = { v, w }; } g.visible = it.id === sel || !b || b.w.g.visible; }
  }
  function resize() {
    camera.clearViewOffset(); if (!on) return; const p = $('.hm-panel').offsetHeight || 0; ui.style.setProperty('--ph', p + 'px'); camera.setViewOffset(innerWidth, innerHeight, 0, Math.round(p / 2 - 20), innerWidth, innerHeight);
  }
  return {
    key, resize, add, commit, place, undo, wear, tool, get cat() { return cat; }, set cat(v) { cat = v; }, get sel() { return byId(sel); }, get D() { return D; },
    open() { on = true; box.hidden = false; cur = snap(); const a = innerWidth / innerHeight; D.dist = a < 1 ? clamp(10.8 / a, 14, 24) : 15; if (a < 1) D.yaw = Math.PI / 2; Object.assign(E, D); paintCats(); paintList(); paintHist(); paintSel(); mark(); },
    close() { if (drag && !drag.cam) commit(); on = false; tool.set(false); for (const w of A.shell.walls) w.g.scale.y = 1; box.hidden = true; for (const g of items.values()) g.visible = true; drag = pinch = card = null; pts.clear(); sel = null; mark(); queue = []; camera.clearViewOffset(); },
    frame(dt) {
      const k = Math.min(1, dt * 12); for (const q of ['x', 'z', 'yaw', 'pitch', 'dist']) E[q] += (D[q] - E[q]) * k;
      const cp = Math.cos(E.pitch); camera.position.set(E.x + Math.sin(E.yaw) * cp * E.dist, Math.sin(E.pitch) * E.dist, E.z + Math.cos(E.yaw) * cp * E.dist); camera.lookAt(E.x, 0.4, E.z); camera.updateMatrixWorld(); cutaway();
      if (queue.length && !drag) { const t = performance.now(); do { try { queue.shift()(); } catch (e) { console.warn('world home: card', e); } } while (queue.length && performance.now() - t < 6); }
    },
    walked(dx, dz) { if (D.dist < 10) { D.x = clamp(D.x + dx, 0, W / 100); D.z = clamp(D.z + dz, 0, H / 100); } }, // 가까이 보고 있으면 걷는 캐릭터를 따라간다
    dispose() { on = false; tool.dispose(); seen.disconnect(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('wheel', wheel); canvas.removeEventListener('contextmenu', menu); removeEventListener('pointermove', moveP); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('pointermove', cardMove); edgeG.dispose(); edge.material.dispose(); edge.removeFromParent(); },
  };
}
