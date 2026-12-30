// EP World 집(로비의 '집으로 가기', 공원의 초록 원): 같은 렌더러·캔버스에 아파트 장면을 띄운다. 네트워크(P2P)는 쓰지 않아 집에서는 혼자다.
// A.visit = { uid, row } 이면 남의 집: 둘러보기만(꾸미기·저장 없음), 왼쪽 위에 집주인 얼굴·이름·소개. 찾기·아이디는 who.js, 창은 door.js.
// 걷기: WASD·방향키, 끌어서 둘러보기, Shift 앉기/눕기, Tab 시점. 꾸미기(B)는 EP House 처럼 공중에서 각도를 돌려 보는 3D(edit.js)이고, 그동안에도 WASD 로 캐릭터가 걷는다. 집 모양 plan.js·shell.js, 창밖 view.js, 가구는 EP Studio House 것(js/house, scripts/sync-furniture.sh).
// 저장: Firestore world_homes/{uid} { uid, data(글자), ts, + 프로필(who.js) } + 이 브라우저(localStorage epw.home.<uid>)
import * as THREE from 'three';
import { Q } from '../quality.js';
import { lambertize, sortFrontToBack } from '../gfx.js';
import { tick as dayTick, skyAt } from '../daytime.js';
import { prefs } from '../settings.js';
import { ITEMS, buildItem, prefetch } from '../house/catalog.js';
import { opensOf } from '../house/plan.js';
import { buildPlan, emptyHome, pack, unpack, ENTRY, W, H, CEIL } from './plan.js';
import { buildShell } from './shell.js';
import { createView } from './view.js';
import { seatsOf } from './seats.js';
import { createEdit } from './edit.js';
import { css, sheet, settingsForm } from './door.js';
import { profileOf, saveProfile } from './who.js';
import { encode } from '../look.js';
import { paintHead, faceicon } from '../faceicon.js';

const BODY = 0.27, SPEED = 2.9, HEAD = 1.3, NAME = 'world_homes';
const ls = { get: (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 셰이더를 미리 만든다(최대 4초). three 의 compileAsync 는 그사이 지운 재질(추천으로 바꾼 벽, 금방 나간 집)을 계속 들여다보다 에러가 나서 직접 기다린다
async function warmShaders(R, scene, camera) {
  const mats = R.compile(scene, camera), end = performance.now() + 4000;
  while (performance.now() < end && [...mats].some((m) => { const p = R.properties.get(m).currentProgram; return p && !p.isReady(); })) await new Promise((r) => setTimeout(r, 20));
}

// 저장된 집. 서버를 못 읽었으면(인터넷 끊김) 던진다: 새 집을 보여 주고 덮어쓰면 안 되므로. 규칙이 막은 것(permission-denied)은 이 브라우저 것만 쓴다
async function load(store, uid) {
  const mine = ls.get('epw.home.' + uid); let row = null, local = false;
  try { row = await Promise.race([store.read(NAME, uid), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]); }
  catch (e) { if (e?.code !== 'permission-denied') throw e; console.warn('world home: rules', e); local = true; }
  const a = row && unpack(row.data), b = mine && unpack(mine.data), useB = b && (!a || mine.ts > row.ts);
  return { st: useB ? b : a, push: !!useB && !local, local, row };
}

// A: { renderer, scene(공원), camera(공원), gfx, mine, me, store, sound, prep, streamer, map, visit, from }. from 'park' = 공원에서 옴(로비로 안 감). 'lobby' | 'park' 로 끝난다
export async function runHome(A) {
  const { renderer: R, mine, me, store, sound } = A, canvas = R.domElement, de = document.documentElement, key = 'epw.home.' + me.uid;
  const visit = A.visit || null, got = visit ? { st: unpack(visit.row.data), row: visit.row } : await load(store, me.uid); await css();
  const st = got.st || emptyHome(); let row = got.row;
  de.classList.add('home'); if (Q.touch) de.classList.add('touch');
  const ui = document.createElement('div'); ui.id = 'home';
  ui.innerHTML = `<div class="hm-load"><b></b><i><em></em></i></div>
    <div class="hm-top"><button type="button" class="hm-b" data-h="back">← ${A.from === 'park' ? '공원' : '로비'}</button><button type="button" class="hm-b" data-h="view">시점<kbd>Tab</kbd></button>${visit ? '' : '<button type="button" class="hm-b go" data-h="edit">꾸미기<kbd>B</kbd></button><button type="button" class="hm-b" data-h="set">설정</button>'}</div>
    <button type="button" class="hm-act" hidden></button><div class="hm-joy" hidden><i></i></div><div class="hm-joy2"><i></i></div><div class="hm-toast" role="status"></div>`;
  ui.classList.toggle('visit', !!visit); document.body.append(ui);
  const $ = (s) => ui.querySelector(s), who = visit && createWho(ui, visit.uid, profileOf(row), () => store.safety?.open({ target: visit.uid, name: profileOf(row).name || '집주인', ref: 'home', lang: 'ko', sample: profileOf(row).bio }));
  $('.hm-load b').textContent = visit ? `${profileOf(row).name || '@' + profileOf(row).id} 님 집으로 가는 중` : '집으로 가는 중'; const bar = $('.hm-load em');
  let toastT = 0; const say = (t) => { const e = $('.hm-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); };
  const breathe = (p) => { bar.style.width = Math.round(p * 100) + '%'; return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };

  /* ---------- 장면 ---------- */
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.06, 80);
  const saved = { exp: R.toneMappingExposure, auto: R.shadowMap.autoUpdate, parent: mine.g.parent, pos: mine.g.position.clone(), ry: mine.g.rotation.y };
  scene.environment = A.scene.environment;
  const hemi = new THREE.HemisphereLight('#ffffff', '#cdbfae', 1), sun = new THREE.DirectionalLight('#fff3e2', 2.4); scene.add(hemi, sun, sun.target);
  sun.castShadow = Q.shadow > 0; sun.shadow.mapSize.setScalar(Math.max(256, Math.min(2048, Q.shadow))); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  { const c = sun.shadow.camera; c.left = c.bottom = -7.5; c.right = c.top = 7.5; c.near = 1; c.far = 40; }
  const lamps = Array.from({ length: Math.min(4, Q.lights) }, () => { const l = new THREE.PointLight('#ffdcae', 0, 7, 1.5); scene.add(l); return l; });
  const plain = new THREE.Color('#e9e8e4'), world = new THREE.Group(); scene.add(world);
  const items = new Map(); // id → 메시 묶음
  let shell = null, plan = null, solids = [], seats = [], lights = [];
  const fit = () => { camera.aspect = innerWidth / innerHeight; camera.fov = editing ? 42 : (first ? prefs.fov : 58) + (camera.aspect < 1 ? 16 : 0); camera.updateProjectionMatrix(); edit?.resize(); };
  const poseItem = (g, it) => { g.position.set(it.x / 100, (it.z || 0) / 100 + (it.h < 4 && !ITEMS[it.type].on ? 0.002 : 0), it.y / 100); g.rotation.y = -it.r * Math.PI / 180; g.scale.x = it.mx ? -1 : 1; };
  function drop(id) { const g = items.get(id); if (!g) return; items.delete(id); g.removeFromParent(); g.traverse((o) => o.geometry?.dispose()); }
  function draw(it) { drop(it.id); const g = buildItem(it); if (Q.lambert) lambertize(g); g.userData.id = it.id; poseItem(g, it); world.add(g); items.set(it.id, g); }
  function build(prev) { shell?.dispose(); plan = buildPlan(st, prev); shell = buildShell(plan); world.add(shell.g); }
  // 가구 목록이 바뀐 뒤: 부딪힘·앉을 자리·불빛을 다시
  function settle() { plan.items = st.items; solids = solidsOf(); if (free(P.x, P.z) < BODY - 0.02) stand(P.x, P.z); /* 캐릭터 자리에 가구를 놓으면 옆으로 비켜 선다 */ seats = st.items.flatMap(seatsOf); lights = st.items.filter((i) => ITEMS[i.type].cat === 'Light'); }

  /* ---------- 부딪힘: 돌아간 직사각형 { x, z, ux, uz, hw, hd, y1, wall } ---------- */
  function solidsOf() {
    const out = [];
    for (const [id, f] of shell.geo) {
      let parts = [[-f.w.t / 2, f.L + f.w.t / 2]];
      for (const o of opensOf(plan, id)) if (o.kind === 'door' && o.type !== 'door_front') { const c = o.at * f.L, a = c - o.w / 2 + 4, b = c + o.w / 2 - 4; parts = parts.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]])); }
      for (const [s, e] of parts) { const u = (s + e) / 2; out.push({ x: (f.w.a[0] + f.d[0] * u) / 100, z: (f.w.a[1] + f.d[1] * u) / 100, ux: f.d[0], uz: f.d[1], hw: (e - s) / 200, hd: f.w.t / 200, y1: CEIL / 100, wall: true }); }
    }
    for (const it of st.items) {
      const z = it.z || 0, d = ITEMS[it.type]; if (z + it.h <= 22 || z >= 120 || d.on || d.cat === 'Windows' || d.cat === 'Rugs') continue;
      const r = it.r * Math.PI / 180; out.push({ x: it.x / 100, z: it.y / 100, ux: Math.cos(r), uz: Math.sin(r), hw: it.w / 200, hd: it.d / 200, y1: (z + it.h) / 100 });
    }
    return out;
  }
  function gap(o, x, z) { // 점에서 직사각형까지 거리(안이면 음수)와 밀어낼 방향
    const dx = x - o.x, dz = z - o.z, u = dx * o.ux + dz * o.uz, v = -dx * o.uz + dz * o.ux, qx = Math.abs(u) - o.hw, qz = Math.abs(v) - o.hd, su = u < 0 ? -1 : 1, sv = v < 0 ? -1 : 1; let d, nu, nv;
    if (qx > 0 && qz > 0) { d = Math.hypot(qx, qz); nu = su * qx / d; nv = sv * qz / d; } else if (qx > qz) { d = qx; nu = su; nv = 0; } else { d = qz; nu = 0; nv = sv; }
    return { d, x: nu * o.ux - nv * o.uz, z: nu * o.uz + nv * o.ux };
  }
  const free = (x, z) => solids.reduce((m, o) => Math.min(m, gap(o, x, z).d), 9);
  const inside = (x, z) => x > 0.1 && z > 0.1 && x < W / 100 - 0.1 && z < H / 100 - 0.1;
  function step(dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08));
    for (let j = 0; j < n; j++) {
      let x = P.x + dx / n, z = P.z + dz / n;
      for (let i = 0; i < 4; i++) for (const o of solids) { const g = gap(o, x, z); if (g.d < BODY) { x += g.x * (BODY - g.d); z += g.z * (BODY - g.d); } }
      if (!inside(x, z) || (free(x, z) < BODY - 0.02 && free(x, z) < free(P.x, P.z))) return;
      P.x = x; P.z = z;
    }
  }
  // (x,z) 에서 가장 가까운 설 수 있는 자리(가구를 옮겨 몸이 끼었거나 자리에서 일어날 때)
  function stand(x, z) {
    let best = null;
    for (let r = 0; r < 7 && !best; r += 0.12) for (let k = 0; k < (r ? 20 : 1); k++) { const a = k / 20 * Math.PI * 2, u = x + Math.cos(a) * r, v = z + Math.sin(a) * r; if (inside(u, v) && free(u, v) >= BODY - 0.01) { best = [u, v]; break; } }
    if (best) [P.x, P.z] = best;
  }

  /* ---------- 걷기 ---------- */
  const P = { x: 6.75, z: 3.0, y: 0, vy: 0, ry: -1.0, yaw: Math.PI - 1.0, pitch: -0.2, seat: null, moving: false, dist: 2.6 };
  let first = false, editing = false, edit = null, end = null, over = false, near = null, stepT = 0;
  const keys = new Set(), joy = { on: null, x: 0, y: 0, cx: 0, cy: 0 }, look = { id: null, x: 0, y: 0 };
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  const setView = (v) => { first = v; fit(); };
  function getUp() { if (!P.seat) return; const s = P.seat; P.seat = null; P.y = 0; stand(s.x + Math.sin(s.ry) * 0.6, s.z + Math.cos(s.ry) * 0.6); }
  function act() {
    if (P.seat) return getUp();
    if (near?.seat) { P.seat = near.seat; P.ry = near.seat.ry; P.vy = P.y = 0; if (first) { P.yaw = P.ry + Math.PI; P.pitch = near.seat.lie ? 0.1 : -0.1; } else if (near.seat.lie) { P.yaw = P.ry + 0.35; P.pitch = -0.75; } } else if (near?.exit) finish('park');
  }
  function setEdit(v) {
    if (editing === v) return; getUp(); keys.clear(); joy.on = look.id = null; joy.x = joy.y = 0; editing = v; ui.classList.toggle('editing', v); mine.g.visible = true; shell.ceil.visible = !v; $('.hm-joy').hidden = true;
    if (v) edit.open(); else { edit.close(); for (const w of shell.walls) w.g.visible = true; settle(); }
    fit(); $('[data-h=edit]').innerHTML = v ? '완료<kbd>B</kbd>' : '꾸미기<kbd>B</kbd>';
  }
  const KM = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
  // 공원에서 왔으면 공원 단축키(controls.js 등)도 살아 있다: 먼저(capture) 받고 거기서 멈춘다
  const onKey = (e) => { if (over || typing() || document.querySelector('.hd-over,.w-report')) return; e.stopPropagation(); press(e); };
  const press = (e) => {
    const c = e.code;
    if (c === 'Tab' || c === 'Space' || c.startsWith('Arrow')) e.preventDefault();
    if (editing && edit.key(e)) return; if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (c === 'KeyB' && !visit && !e.repeat) return setEdit(!editing);
    if (editing) { if (c === 'Space') { if (!P.y) P.vy = 3.4; } else keys.add(KM[c] || c); return; }
    if (c === 'Tab' && !e.repeat) setView(!first);
    else if (/^Shift/.test(c) && !e.repeat) act();
    else if (c === 'Space') { if (P.seat) getUp(); else if (!P.y) P.vy = 3.4; } else keys.add(KM[c] || c);
  };
  const onUp = (e) => keys.delete(KM[e.code] || e.code), onBlur = () => keys.clear();
  const pDown = (e) => {
    if (editing || over) return; if (e.pointerType !== 'mouse') de.classList.add('touch');
    document.activeElement?.blur?.();
    if (e.pointerType === 'touch' && joy.on == null && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.35) { Object.assign(joy, { on: e.pointerId, cx: e.clientX, cy: e.clientY, x: 0, y: 0 }); const j = $('.hm-joy'); j.hidden = false; j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; joy.el = j.firstChild; joy.el.style.transform = ''; }
    else if (look.id == null) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  };
  // 꾸미기에서 쓰는 고정 조이스틱(터치): 빈 곳 끌기는 돌려 보기라 자리를 따로 둔다
  const jDown = (e) => { const b = e.target.closest('.hm-joy2'); if (!b) return; e.preventDefault(); e.stopPropagation(); const q = b.getBoundingClientRect(); b.setPointerCapture(e.pointerId); Object.assign(joy, { on: e.pointerId, cx: q.left + q.width / 2, cy: q.top + q.height / 2, x: 0, y: 0, el: b.firstChild }); pMove(e); };
  ui.addEventListener('pointerdown', jDown); for (const k of ['pointermove', 'pointerup', 'pointercancel']) ui.addEventListener(k, (e) => { if (e.target.closest('.hm-joy2')) (k === 'pointermove' ? pMove : pUp)(e); });
  const pMove = (e) => {
    if (e.pointerId === joy.on) { const dx = e.clientX - joy.cx, dy = e.clientY - joy.cy, l = Math.hypot(dx, dy), k = l > 46 ? 46 / l : 1; joy.x = dx * k / 46; joy.y = dy * k / 46; joy.el.style.transform = `translate(${dx * k}px,${dy * k}px)`; }
    else if (e.pointerId === look.id) { const s = 0.0045 * prefs.sens; P.yaw -= (e.clientX - look.x) * s; P.pitch = clamp(P.pitch - (e.clientY - look.y) * s * (prefs.invY ? -1 : 1), -1.1, 0.9); look.x = e.clientX; look.y = e.clientY; }
  };
  const pUp = (e) => { if (e.pointerId === joy.on) { joy.on = null; joy.x = joy.y = 0; joy.el.style.transform = ''; $('.hm-joy').hidden = true; } else if (e.pointerId === look.id) look.id = null; };
  const onWheel = (e) => { if (!editing) P.dist = clamp(P.dist + Math.sign(e.deltaY) * 0.25, 1.4, 3.6); };
  addEventListener('keydown', onKey, true); addEventListener('keyup', onUp); addEventListener('blur', onBlur); addEventListener('resize', fitLate);
  canvas.addEventListener('pointerdown', pDown); canvas.addEventListener('pointermove', pMove); canvas.addEventListener('pointerup', pUp); canvas.addEventListener('pointercancel', pUp); canvas.addEventListener('wheel', onWheel, { passive: true });
  function fitLate() { setTimeout(() => { if (!over) fit(); }, 0); }

  function walk(dt) {
    let mx = 0, mz = 0; const k = (c) => (keys.has(c) ? 1 : 0);
    mx = k('KeyD') - k('KeyA') + joy.x; mz = k('KeyW') - k('KeyS') - joy.y; const yaw = editing ? edit.D.yaw : P.yaw; const l = Math.hypot(mx, mz), go = l > 0.15;
    if (go && P.seat) getUp();
    P.moving = go && !P.seat;
    if (P.moving) {
      const v = Math.min(1, l) * SPEED * dt / l, s = Math.sin(yaw), c = Math.cos(yaw), x0 = P.x, z0 = P.z, dx = (mx * c - mz * s) * v, dz = (-mx * s - mz * c) * v;
      step(dx, dz); if (editing) edit.walked(P.x - x0, P.z - z0); P.ry += wrap(Math.atan2(dx, dz) - P.ry) * Math.min(1, dt * 12);
      if (!P.y && (stepT -= dt) <= 0) { stepT = 0.36; try { sound?.step(0, 0, 0, 'wood', 0.5); } catch {} }
    } else if (first && !P.seat && !editing) P.ry = P.yaw + Math.PI;
    if (P.vy || P.y) { P.vy -= 13 * dt; P.y += P.vy * dt; if (P.y <= 0) P.y = P.vy = 0; }
    // 할 수 있는 것: 가까운 자리, 현관문
    near = null;
    if (editing) return;
    if (!P.seat) {
      let bd = 0.95; for (const s of seats) { const d = Math.hypot(s.x - P.x, s.z - P.z) - (s.lie ? 0.45 : 0); if (d < bd && !blocked(P.x, P.z, s.x, s.z)) { bd = d; near = { seat: s, t: s.lie ? '눕기' : '앉기' }; } }
      if (Math.hypot(ENTRY.x / 100 - P.x, ENTRY.y / 100 - P.z) < 0.7) near = { exit: 1, t: '공원으로 나가기' };
    } else near = { t: '일어나기' };
    const b = $('.hm-act'), t = near?.t || ''; if (b.dataset.t !== t) { b.dataset.t = t; b.hidden = !t; b.innerHTML = t && `<kbd>Shift</kbd>${t}`; }
  }
  // 벽 너머 자리에는 못 앉게
  const blocked = (x0, z0, x1, z1) => { for (let i = 1; i < 8; i++) { const x = x0 + (x1 - x0) * i / 8, z = z0 + (z1 - z0) * i / 8; for (const o of solids) if (o.wall && gap(o, x, z).d < 0) return true; } return false; };

  const tgt = new THREE.Vector3(), dir = new THREE.Vector3(); let camD = 2.6;
  function follow(dt) {
    const s = P.seat, hy = s ? (s.lie ? s.y + 0.25 : s.y + 0.82) : HEAD + P.y;
    tgt.set(P.x, hy, P.z); if (s) tgt.set(s.x, hy, s.z);
    if (s?.lie) { const b = first ? 1.25 : 0.5; tgt.x -= Math.sin(s.ry) * b; tgt.z -= Math.cos(s.ry) * b; } // 누우면 1인칭은 머리, 3인칭은 몸 가운데를 본다
    const cp = Math.cos(P.pitch); dir.set(Math.sin(P.yaw) * cp, -Math.sin(P.pitch), Math.cos(P.yaw) * cp); // 몸에서 카메라 쪽
    if (first) { camera.position.copy(tgt); if (s?.lie) camera.position.y += 0.1; mine.g.visible = false; }
    else {
      // 3인칭: 벽·키 큰 가구·천장에 닿기 전까지만 물러난다
      let d = 0.1; for (; d < P.dist; d += 0.06) { const x = tgt.x + dir.x * d, y = tgt.y + dir.y * d, z = tgt.z + dir.z * d; if (y > CEIL / 100 - 0.12 || y < 0.15 || !inside(x, z) || solids.some((o) => (o.wall || o.y1 > 1.5) && y < o.y1 && gap(o, x, z).d < 0.12)) break; }
      camD = d < camD ? d : camD + (d - camD) * Math.min(1, dt * 6); camera.position.copy(tgt).addScaledVector(dir, camD); mine.g.visible = camD > 0.95; // 너무 가까우면(벽에 등을 댔을 때) 머리가 화면을 가리지 않게 숨긴다
    }
    camera.lookAt(camera.position.x - dir.x, camera.position.y - dir.y, camera.position.z - dir.z);
  }

  /* ---------- 저장: 바뀌고 1.2초 뒤, 나갈 때 ---------- */
  let dirty = !visit && got.push, saveT = 0, chain = Promise.resolve(), warned = false;
  function flush() {
    clearTimeout(saveT); saveT = 0; if (!dirty || visit) return chain; dirty = false; const data = pack(st); ls.set(key, { data, ts: Date.now() });
    if (got.local) return chain;
    return (chain = chain.then(() => store.patch(NAME, me.uid, { uid: me.uid, data, ts: Date.now() })).catch((e) => { console.warn('world home: save', e?.code || e); if (!warned) { warned = true; say('서버에 저장하지 못했어요. 이 브라우저에는 남아 있어요.'); } }));
  }
  const changed = () => { dirty = true; clearTimeout(saveT); saveT = setTimeout(flush, 1200); };
  const onHide = () => { if (document.hidden) flush(); };
  document.addEventListener('visibilitychange', onHide); addEventListener('pagehide', flush);

  /* ---------- 빛 ---------- */
  const view = createView({ renderer: R, park: A.scene, gfx: A.gfx, streamer: A.streamer, map: A.map, prep: A.prep });
  function light() {
    const N = dayTick(), k = skyAt(N.h), n = N.night, sh = Q.shadow > 0;
    sun.color.copy(k.lCol); hemi.color.set('#ffffff').lerp(warm, n * 0.7); hemi.groundColor.set('#cdbfae');
    if (editing) { sun.color.set('#fff3e2'); sun.intensity = sh ? 2 : 1.3; sun.position.set(W / 200 + 6, 14, H / 200 + 7); hemi.intensity = 1.25; R.toneMappingExposure = 1; }
    else { // 해는 남서쪽 창으로만 들어온다(그림자가 없는 단계에서는 천장이 못 막으니 약하게)
      sun.intensity = sh ? k.lI * 0.95 : 0.5; sun.position.set(W / 200 - 8 * Math.max(0.15, Math.abs(k.dir.x)), 6 + k.dir.y * 6, H / 200 + 11); hemi.intensity = (sh ? 1.5 : 2.1) - n * 0.55; R.toneMappingExposure = 1.02;
    }
    sun.target.position.set(W / 200, 0, H / 200);
    scene.background = editing ? plain : view.texture; scene.backgroundIntensity = editing ? 1 : k.exp;
    // 실제 빛은 몇 개만: 가까운 조명부터
    if (lamps.length) { const L = lights.map((i) => [Math.hypot(i.x / 100 - P.x, i.y / 100 - P.z), i]).sort((a, b) => a[0] - b[0]); lamps.forEach((l, i) => { const q = L[i]?.[1]; l.intensity = q ? (editing ? 0.6 : 1.1 + n * 1.9) : 0; if (q) l.position.set(q.x / 100, Math.min((q.z + q.h * (q.z > 100 ? 0.05 : 0.8)) / 100, 2.45), q.y / 100); }); }
  }
  const warm = new THREE.Color('#ffe3bd');

  /* ---------- 들어오기 ---------- */
  const flo = new Set(), wal = new Set(); for (const f of Object.values(st.fin)) { flo.add(f.fl); wal.add(f.wf); } if (!Q.lambert) prefetch(flo, wal);
  await breathe(0.1); build(); await breathe(0.25);
  let t0 = performance.now(); for (let i = 0; i < st.items.length; i++) { draw(st.items[i]); if (performance.now() - t0 > 24) { await breathe(0.25 + 0.55 * (i + 1) / st.items.length); t0 = performance.now(); } }
  settle(); dayTick(); view.all(); await breathe(0.88);
  scene.add(mine.g); mine.label.style.display = 'none'; R.shadowMap.autoUpdate = true; sortFrontToBack(R, camera);
  if (!visit) edit = createEdit({ ui, canvas, camera, st, R, scene, world, items, draw, drop, poseItem, rebuild: build, pose: (it) => { const g = items.get(it.id); if (g) poseItem(g, it); }, settle, changed, say, sound, get shell() { return shell; }, get plan() { return plan; } });
  fit(); light(); await warmShaders(R, scene, camera);
  const wasPlaying = A.prep.playing; A.prep.playing = true; // 집에 있는 동안에도 공원은 뒤에서 조금씩 짓는다
  await breathe(1); ui.classList.add('ready'); if (got.local) say('집을 이 브라우저에만 저장해요.'); if (dirty) flush();
  if (!visit && !got.st) setEdit(true); // 처음 온 집은 빈 방 하나: 추천부터 보여 준다
  // 이름·캐릭터가 바뀌었으면 놀러 온 사람에게도 새 얼굴로
  if (!visit && row?.vis && !got.local) { const p = profileOf(row), look = encode(mine.look); if (me.name && (p.name !== me.name || p.look !== look)) saveProfile(store, me, row, { ...p, look }).then((r) => { if (r.row) row = r.row; }); }

  function finish(to) { if (!end) return; const f = end; end = null; f(to); }
  const loop = new Promise((ok) => { end = ok; });
  ui.addEventListener('click', (e) => { const b = e.target.closest('[data-h],.hm-act'); if (!b) return; b.blur(); const h = b.dataset.h; if (h === 'back') finish(A.from === 'park' ? 'park' : 'lobby'); else if (h === 'set') openSet(); else if (h === 'view') setView(!first); else if (h === 'edit') setEdit(!editing); else act(); });
  // 남의 집: 집주인이 소개를 고치면 바로 바뀌고, 문을 닫거나(나만·차단) 내가 차단하면 나간다
  const offs = []; if (visit) {
    let bye = false; const leave = (t) => { if (bye || over) return; bye = true; say(t); setTimeout(() => finish(A.from === 'park' ? 'park' : 'lobby'), 1800); };
    offs.push(store.watch(NAME, visit.uid, (r) => { if (!r || (store.local && r.vis !== 'all')) return leave('집주인이 문을 닫았어요'); row = { ...r, id: row.id }; who.paint(profileOf(row)); }));
    if (store.safety) offs.push(store.safety.on(() => { if (store.safety.has(visit.uid)) leave('차단했어요'); }));
  }
  function openSet() {
    if (document.querySelector('.hd-over')) return; keys.clear(); if (got.local) return say('지금은 집 설정을 바꿀 수 없어요. 잠시 뒤 다시 해 주세요.');
    const close = sheet(settingsForm({ store, me, look: () => encode(mine.look), row, back: () => close(), done: (r) => { row = r; close(); say(r.vis === 'only' ? '나만 들어올 수 있어요' : `@${me.epId || '내 아이디'} 로 놀러 올 수 있어요`); } }));
  }
  let last = performance.now(), raf = 0;
  function frame(now) {
    if (over) return; raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    view.update();
    walk(dt); if (editing) edit.frame(dt); else follow(dt);
    {
      const s = P.seat;
      if (s) { mine.g.position.set(s.x, s.lie ? s.y : s.y - 0.5, s.z); mine.g.rotation.y = s.ry; } else { mine.g.position.set(P.x, P.y, P.z); mine.g.rotation.y = P.ry; }
      mine.update(dt, { moving: P.moving, sit: !!s && !s.lie, y: P.y, hit: 0, level: 0, pose: s?.lie ? 'lie' : null, pitch: 0 });
      for (const d of shell.doors) { if (d.entry) continue; const k = Math.hypot(d.x - P.x, d.z - P.z) < 1.25 ? 1 : 0; if (Math.abs(d.k - k) < 0.002) continue; d.k += (k - d.k) * Math.min(1, dt * 5); for (const [g, ax, v] of d.leaves) if (ax === 'x') g.position.x = v * d.k; else g.rotation.y = v * d.k; }
    }
    light(); R.render(scene, camera);
  }
  raf = requestAnimationFrame(frame);
  if (/[?&]hometest\b/.test(location.search)) window.__home = { P, st, scene, camera, items, setEdit, setView, get edit() { return edit; }, get near() { return near; }, act, flush, free, get editing() { return editing; } };

  /* ---------- 나가기 ---------- */
  const to = await loop;
  if (edit) setEdit(false); over = true; offs.forEach((f) => f?.()); who?.dispose(); document.querySelector('.hd-over')?.remove(); cancelAnimationFrame(raf); ui.classList.remove('ready'); flush();
  removeEventListener('keydown', onKey, true); removeEventListener('keyup', onUp); removeEventListener('blur', onBlur); removeEventListener('resize', fitLate); removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', onHide);
  canvas.removeEventListener('pointerdown', pDown); canvas.removeEventListener('pointermove', pMove); canvas.removeEventListener('pointerup', pUp); canvas.removeEventListener('pointercancel', pUp); canvas.removeEventListener('wheel', onWheel);
  edit?.dispose(); saved.parent?.add(mine.g);
  const used = new Set(); scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) used.add(m); }); mine.g.position.copy(saved.pos); mine.g.rotation.y = saved.ry; mine.g.visible = true;
  for (const id of [...items.keys()]) drop(id); shell.dispose(); view.dispose(); sun.shadow.map?.dispose();
  // 이 장면에서만 쓴 재질·무늬를 GPU 에서 내린다(다시 들어오면 저절로 다시 올라간다)
  for (const m of used) { for (const k of ['map', 'bumpMap', 'emissiveMap']) m[k]?.dispose(); m.dispose(); }
  R.toneMappingExposure = saved.exp; R.shadowMap.autoUpdate = saved.auto; R.shadowMap.needsUpdate = true; sortFrontToBack(R, A.camera); A.streamer.update(0, 0); A.prep.playing = wasPlaying;
  de.classList.remove('home'); setTimeout(() => ui.remove(), 250);
  if (window.__home) delete window.__home;
  return to;
}

// 왼쪽 위 집주인: 캐릭터 얼굴·이름·아이디·소개, ⋯ = 신고·차단
function createWho(ui, uid, p, report) {
  const box = document.createElement('div'); box.className = 'hm-who';
  box.innerHTML = '<canvas></canvas><div><b></b><small></small><p></p></div><button type="button" aria-label="신고·차단" title="신고·차단"><svg viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/></svg></button>';
  const cv = box.firstChild; cv.width = cv.height = Math.round(58 * Math.min(3, devicePixelRatio || 1)); ui.append(box);
  const face = () => paintHead(cv, p.look, uid);
  const paint = (q) => { p = q; box.querySelector('b').textContent = p.name || '@' + p.id; box.querySelector('small').textContent = '@' + p.id; box.querySelector('p').textContent = p.bio; face(); ui.style.setProperty('--who', box.offsetHeight + 'px'); };
  box.querySelector('button').onclick = (e) => { e.currentTarget.blur(); report(); };
  const off = faceicon.onReady(face); paint(p); requestAnimationFrame(() => paint(p));
  return { paint, dispose: off };
}
