// Village: a low-poly lobby and an island in the sky to walk around.
// The old management game (shops, mines, production) is set aside in main-full.ts; its saves are never touched.
import * as THREE from 'three';
import './low/ui.css';
import { damp, clamp } from './low/kit';
import { canStand, edge, floor, ground } from './low/land';
import { HAIRS, HAIR_COLORS, HATS, PANTS, TOPS, WEARS, cleanLook, makePerson, type Look } from './low/person';
import { makeTitle } from './low/title';
import { buildVillage } from './low/village';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mem = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const canvas = $<HTMLCanvasElement>('view'), nameIn = $<HTMLInputElement>('lbName'), lobby = $('lobby'), edit = $('lbEdit'), tag = $('tag'), stick = $('stick'), jump = $('jump');
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)');

let look: Look = cleanLook((() => { try { return JSON.parse(mem.get('village.look') ?? 'null'); } catch { return null; } })());
nameIn.value = (mem.get('village.name') ?? '').slice(0, 16);

// same full-screen button as every other service
import(/* @vite-ignore */ new URL('../wae/wae-fullscreen.js', location.href).href).then((m) => { const b = m.createFsButton(); if (b) $('barR').append(b.el); }, () => {});

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const V = buildVillage({ light: touch }), cam = new THREE.PerspectiveCamera(40, 1, 0.2, 600), me = makePerson(look);
  V.scene.add(me.root, cam);
  const title = makeTitle(); cam.add(title.mesh);

  // ---------- who and where ----------
  const HOME = { x: 0, z: 6.3 };
  const P = { x: HOME.x, z: HOME.z, y: floor(HOME.x, HOME.z), vy: 0, air: false, ry: 0, speed: 0 };
  const view = { yaw: 0, pitch: 0.3, dist: 7 };
  let mode: 'lobby' | 'play' = 'lobby', editing = false, spin = 0, spinV = 0, blend = 1, shift = 0;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };

  const size = { w: 1, h: 1 };
  const resize = () => {
    size.w = innerWidth; size.h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touch ? 1.75 : 2)); renderer.setSize(size.w, size.h, false);
    cam.aspect = size.w / size.h; cam.updateProjectionMatrix(); placeTitle();
  };
  /** the 3D sign hangs in front of the camera exactly where the EP World lobby has its title */
  const placeTitle = () => {
    const em = parseFloat(getComputedStyle(probe).width) || 50, D = 3, px = (2 * D * Math.tan((cam.fov * Math.PI) / 360)) / size.h, tall = size.h > size.w;
    const top = tall ? headerH() + size.h * 0.03 : size.h <= 500 ? size.h * 0.05 : size.h * 0.065;
    title.mesh.scale.setScalar(em * px); title.mesh.position.set(0, (size.h / 2 - top) * px, -D);
  };
  const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:var(--em);height:0;visibility:hidden'; lobby.append(probe);
  const headerH = () => $('bar').offsetHeight || 64;
  addEventListener('resize', resize);

  // ---------- lobby ----------
  const enter = () => {
    mem.set('village.name', nameIn.value.trim()); tag.textContent = nameIn.value.trim(); tag.hidden = !tag.textContent;
    nameIn.blur(); setEdit(false); mode = 'play'; document.body.classList.add('play'); title.mesh.visible = false;
    P.ry = spin; spin = spinV = 0; view.yaw = 0; view.pitch = 0.3; view.dist = back = size.h > size.w ? 9 : 7; glide(); canvas.focus();
  };
  const toLobby = () => {
    mode = 'lobby'; document.body.classList.remove('play'); title.mesh.visible = true; keys.clear(); dropStick();
    Object.assign(P, { ...HOME, y: floor(HOME.x, HOME.z), vy: 0, air: false, ry: 0, speed: 0 }); blend = 1;
  };
  const glide = () => { from.p.copy(cam.position); from.q.copy(cam.quaternion); blend = calm.matches ? 1 : 0; };
  const setEdit = (on: boolean) => {
    editing = on; lobby.classList.toggle('editing', on); edit.hidden = !on; title.mesh.visible = !on && mode === 'lobby'; spin = spinV = 0;
    if (on) { buildEditor(); $('lkBack').focus(); } else if (mode === 'lobby') $('lbLook').focus({ preventScroll: true });
  };
  $('lbForm').addEventListener('submit', (e) => { e.preventDefault(); enter(); });
  $('lbLook').addEventListener('click', () => setEdit(true)); $('lkBack').addEventListener('click', () => setEdit(false)); $('toLobby').addEventListener('click', toLobby);

  // ---------- wardrobe ----------
  const shots = new Map<string, string>();
  const shot = (l: Look, key: string) => {
    let url = shots.get(key); if (url) return url;
    const N = 168, rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }), sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 20), who = makePerson(l); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const d = new THREE.DirectionalLight('#fff1d2', 2.4); d.position.set(2, 4, 5); sc.add(d, new THREE.HemisphereLight('#e6f2ff', '#b9b4a4', 1.7), who.root); who.root.rotation.y = 0.45;
    if (key.startsWith('wear')) { c.position.set(0, 1, 3.5); c.lookAt(0, 0.62, 0); } else { c.position.set(0, 1.4, 3.5); c.lookAt(0, 1.24, 0); }
    const a = renderer.getClearAlpha(); renderer.setClearAlpha(0); renderer.setRenderTarget(rt); renderer.render(sc, c);
    const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(null); renderer.setClearAlpha(a); rt.dispose();
    who.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); });
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!, im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) im.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
    g.putImageData(im, 0, 0); url = cv.toDataURL(); shots.set(key, url); return url;
  };
  const SECTIONS: { key: keyof Look; name: string; cards?: string[]; colors?: string[] }[] = [
    { key: 'hair', name: '머리', cards: HAIRS }, { key: 'hc', name: '머리색', colors: HAIR_COLORS }, { key: 'hat', name: '모자', cards: HATS }, { key: 'wear', name: '옷', cards: WEARS }, { key: 'top', name: '상의 색', colors: TOPS }, { key: 'pants', name: '하의 색', colors: PANTS },
  ];
  const buildEditor = () => {
    const box = $('lkBody'), at = box.scrollTop; box.replaceChildren();
    for (const s of SECTIONS) {
      const h = document.createElement('h2'), list = document.createElement('div'); h.textContent = s.name; list.className = s.cards ? 'lk-grid' : 'lk-chips'; box.append(h, list);
      (s.cards ?? s.colors!).forEach((v, i) => {
        const b = document.createElement('button'), on = look[s.key] === i; b.type = 'button'; b.className = (s.cards ? 'lk-card' : 'lk-chip') + (on ? ' on' : ''); b.setAttribute('aria-pressed', String(on));
        if (s.cards) {
          const l: Look = s.key === 'hair' ? { ...look, hair: i, hat: 0 } : { ...look, [s.key]: i }, im = new Image(); im.alt = ''; im.src = shot(l, s.key + JSON.stringify(l)); b.append(im, v);
        } else { b.style.setProperty('--c', v); b.setAttribute('aria-label', `${s.name} ${i + 1}`); }
        b.addEventListener('click', () => { look = { ...look, [s.key]: i }; me.set(look); mem.set('village.look', JSON.stringify(look)); buildEditor(); (($('lkBody').querySelectorAll('.lk-grid,.lk-chips')[SECTIONS.indexOf(s)]).children[i] as HTMLElement).focus({ preventScroll: true }); });
        list.append(b);
      });
    }
    box.scrollTop = at;
  };

  // ---------- input ----------
  const keys = new Set<string>(), joy = { id: -1, x: 0, y: 0, ox: 0, oy: 0 }, drag = { id: -1, x: 0, y: 0 };
  const typing = (e: Event) => e.target instanceof HTMLInputElement;
  const hop = () => { if (mode === 'play' && !P.air) { P.vy = 5.4; P.air = true; } };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { if (editing) setEdit(false); return; }
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'lobby') { if (e.code === 'Enter' && !editing && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLAnchorElement)) enter(); return; }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (e.code === 'Space') { e.preventDefault(); hop(); }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const dropStick = () => { joy.id = -1; joy.x = joy.y = 0; stick.hidden = true; };
  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== canvas) document.activeElement.blur();
    canvas.setPointerCapture(e.pointerId);
    if (mode === 'play' && e.pointerType !== 'mouse' && joy.id < 0 && e.clientX < size.w * 0.45) { Object.assign(joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; (stick.firstElementChild as HTMLElement).style.translate = '0 0'; return; }
    if (drag.id < 0) Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) {
      const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, d = Math.hypot(dx, dy) || 1, k = Math.min(d, 46) / d; joy.x = (dx * k) / 46; joy.y = (dy * k) / 46;
      (stick.firstElementChild as HTMLElement).style.translate = `${dx * k}px ${dy * k}px`;
    } else if (e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (mode === 'lobby') { spin += dx * 0.012; spinV = dx * 0.5; } else { view.yaw -= dx * 0.0055; view.pitch = clamp(view.pitch + dy * 0.004, -0.12, 1.25); }
    }
  });
  const up = (e: PointerEvent) => { if (e.pointerId === joy.id) dropStick(); if (e.pointerId === drag.id) drag.id = -1; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (mode === 'play') view.dist = clamp(view.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), 3, 16); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  jump.addEventListener('pointerdown', (e) => { e.preventDefault(); hop(); }); jump.hidden = !touch;
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') jump.hidden = false; }, { capture: true });

  // ---------- every frame ----------
  const want = new THREE.Vector3(), aim = new THREE.Vector3(), look0 = new THREE.Object3D(), head = new THREE.Vector3(), q = new THREE.Quaternion();
  const walk = (dt: number) => {
    const on = (...k: string[]) => (k.some((c) => keys.has(c)) ? 1 : 0);
    let mx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + joy.x, mz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + joy.y;
    const m = Math.hypot(mx, mz), run = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.6 : 1; if (m > 1) { mx /= m; mz /= m; }
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw), dx = mx * c + mz * s, dz = mz * c - mx * s, v = m > 0.08 ? Math.min(1, m) * 4.6 * run : 0;
    P.speed += (v - P.speed) * damp(14, dt);
    if (v) {
      const d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, step = P.speed * dt, go = Math.atan2(ux, uz); P.ry += Math.atan2(Math.sin(go - P.ry), Math.cos(go - P.ry)) * damp(13, dt);
      const ok = (x: number, z: number) => canStand(x, z) && floor(x, z) - P.y < 0.75;
      for (const [x, z] of [[P.x + ux * step, P.z + uz * step], [P.x + ux * step, P.z], [P.x, P.z + uz * step]]) { const [a, b] = V.walls.push(x, z); if (ok(a, b)) { P.x = a; P.z = b; break; } }
    }
    const f = floor(P.x, P.z);
    if (P.air) { P.vy -= 15 * dt; P.y += P.vy * dt; if (P.y <= f && P.vy < 0) { P.y = f; P.air = false; P.vy = 0; } } else if (P.y - f > 0.5) { P.air = true; P.vy = 0; } else P.y += (f - P.y) * damp(22, dt);
    if (P.y < -60) { Object.assign(P, { ...HOME, y: floor(HOME.x, HOME.z) + 7, vy: 0, air: true, speed: 0 }); view.yaw = 0; view.pitch = 0.3; blend = 1; } // fell off: drop back into the square
  };
  const lobbyCam = (t: number) => {
    const tall = size.h > size.w, d = tall ? 8.2 : 6.7, sway = calm.matches ? 0 : Math.sin(t * 0.25) * 0.1, y = P.y;
    want.set(P.x + Math.sin(sway) * d, y + 2.15, P.z + Math.cos(sway) * d); aim.set(P.x, y + (tall ? 1.3 : 1.42), P.z);
  };
  let back = 7, falling = false;
  const playCam = (dt: number) => {
    aim.set(P.x, P.y + 1.35, P.z); const c = Math.cos(view.pitch), dx = Math.sin(view.yaw) * c, dy = Math.sin(view.pitch), dz = Math.cos(view.yaw) * c;
    let d = 0.6; for (; d < view.dist; d += 0.25) if (V.walls.inside(aim.x + dx * d, aim.y + dy * d, aim.z + dz * d, 0.3)) break;
    d = Math.max(1, Math.min(d, view.dist)); back += (d - back) * damp(d < back ? 16 : 4, dt); d = back; want.set(aim.x + dx * d, aim.y + dy * d, aim.z + dz * d); if (edge(want.x, want.z) < 1) want.y = Math.max(want.y, ground(want.x, want.z) + 0.35);
    if (P.air && P.y < -1.5) { // over the edge: swing out and look back at the cliff as you drop past it
      if (!falling) { falling = true; glide(); } const k = 1 + 11 / (Math.hypot(P.x, P.z) || 1); want.set(P.x * k, P.y + 5, P.z * k); aim.y = P.y + 2;
    } else falling = false;
  };
  const frame = (t: number, dt: number) => {
    if (mode === 'play') walk(dt); else if (drag.id < 0) { spin += spinV * dt; spinV *= Math.exp(-3 * dt); if (Math.abs(spinV) < 0.3) { spin = Math.atan2(Math.sin(spin), Math.cos(spin)); spin *= Math.exp(-1.2 * dt); } }
    me.root.position.set(P.x, P.y, P.z); me.root.rotation.y = mode === 'play' ? P.ry : spin; me.pose(t, mode === 'play' ? P.speed : 0, P.air, dt); me.blink(t);
    V.update(t, dt, P);
    if (mode === 'play') playCam(dt); else lobbyCam(t);
    look0.position.copy(want); look0.up.set(0, 1, 0); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(want, aim, look0.up));
    if (blend < 1) { blend = Math.min(1, blend + dt / 0.9); const k = blend * blend * (3 - 2 * blend); cam.position.lerpVectors(from.p, want, k); cam.quaternion.slerpQuaternions(from.q, q, k); } else { cam.position.copy(want); cam.quaternion.copy(q); }
    // while dressing up, the character moves out from under the panel
    shift += ((editing ? 1 : 0) - shift) * (calm.matches ? 1 : damp(9, dt));
    if (shift > 0.002) { const tall = size.h > size.w; cam.setViewOffset(size.w, size.h, tall ? 0 : size.w * 0.21 * shift, tall ? size.h * 0.26 * shift : 0, size.w, size.h); } else if (cam.view?.enabled) cam.clearViewOffset();
    if (title.mesh.visible) { title.mesh.rotation.set(calm.matches ? 0 : Math.sin(t * 0.8) * 0.02, calm.matches ? 0 : Math.sin(t * 0.55) * 0.07, 0); }
    renderer.render(V.scene, cam);
    if (mode === 'play' && !tag.hidden) {
      head.set(P.x, P.y + 2, P.z).project(cam); tag.style.transform = `translate(${((head.x + 1) / 2) * size.w}px, ${((1 - head.y) / 2) * size.h}px) translate(-50%, -100%)`;
    }
  };
  resize();
  let last = performance.now();
  renderer.setAnimationLoop((now: number) => { const dt = clamp((now - last) / 1000, 0, 0.05); last = now; frame(now / 1000, dt); if (document.body.classList.contains('boot')) document.body.classList.remove('boot'); });
  document.fonts?.ready.then(resize);
  if (new URLSearchParams(location.search).has('enter')) { enter(); blend = 1; }
  (window as unknown as Record<string, unknown>).village = { P, view, me, enter, toLobby, setEdit, renderer, get mode() { return mode; }, get look() { return look; } };
}

canvas.tabIndex = -1;
// let the loading screen paint first: building the island takes a moment
requestAnimationFrame(() => setTimeout(() => {
  try { start(); } catch (e) { console.error(e); const p = document.createElement('p'); p.textContent = '3D 화면을 열 수 없어요. 브라우저의 하드웨어 가속을 켜 주세요.'; $('load').replaceChildren(p); }
}));
