// Village: a low-poly lobby and an island in the sky to walk around.
// The old management game (shops, mines, production) is set aside in main-full.ts; its saves are never touched.
import * as THREE from 'three';
import './low/ui.css';
import { damp, clamp } from './low/kit';
import { PLAZA, canStand, edge, floor, ground } from './low/land';
import { cleanFace, type FaceData } from './face/build';
import { scanFace } from './face/scan';
import { HAIRS, HAIR_COLORS, HATS, MY_HAIR, PANTS, TOPS, WEARS, cleanLook, makePerson, packLook, type Look } from './low/person';
import { makeTitle } from './low/title';
import { buildVillage, type Seat } from './low/village';
import { faceId, faceMail } from './net/faces';
import { createNet } from './net/net.js';
import { openSession, type Session } from './net/session';
import { makeList, makeMap, makePhoto, makeSettings, makeWheel, panel } from './play/hud';
import { MOVES } from './play/moves';
import { makePeople } from './play/people';
import { onPrefs, prefs } from './play/prefs';
import { sound } from './play/sound';
import { createChat } from '../../../../world/js/chat.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mem = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const canvas = $<HTMLCanvasElement>('view'), nameIn = $<HTMLInputElement>('lbName'), lobby = $('lobby'), edit = $('lbEdit'), tag = $('tag'), stick = $('stick'), jump = $('jump');
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)');

let look: Look = cleanLook((() => { try { return JSON.parse(mem.get('village.look') ?? 'null'); } catch { return null; } })());
let face: FaceData | null = cleanFace((() => { try { return JSON.parse(mem.get('village.face') ?? 'null'); } catch { return null; } })()), faceOn = mem.get('village.faceOn') !== '0';
const worn = () => (faceOn ? face : null);
nameIn.value = (mem.get('village.name') ?? '').slice(0, 16);
let noteT = 0;
const note = (t: string) => { const n = $('note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteT); noteT = window.setTimeout(() => n.classList.remove('on'), 3200); };

// same full-screen button as every other service
import(/* @vite-ignore */ new URL('../wae/wae-fullscreen.js', location.href).href).then((m) => { const b = m.createFsButton(); if (b) $('barR').append(b.el); }, () => {});

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const V = buildVillage({ light: touch }), cam = new THREE.PerspectiveCamera(40, 1, 0.2, 600), me = makePerson(look, worn());
  V.scene.add(me.root, cam);
  const title = makeTitle(); cam.add(title.mesh);

  // ---------- who and where ----------
  const HOME = { x: 0, z: 6.3 };
  const P = { x: HOME.x, z: HOME.z, y: floor(HOME.x, HOME.z), vy: 0, air: false, ry: 0, speed: 0 };
  const view = { yaw: 0, pitch: 0.3, dist: 7 };
  /** 0 behind, 1 in front, 2 through my own eyes (Tab, as in EP World) */
  let eye: 0 | 1 | 2 = 0, act: { k: string; at: number; end: number; seat: Seat | null } | null = null, clock = 0;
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
  const lens = () => { const f = mode === 'lobby' ? 40 : eye === 2 ? prefs.fov + 8 : prefs.fov * 0.667; const n = eye === 2 && mode === 'play' ? 0.04 : 0.2; if (cam.fov !== f || cam.near !== n) { cam.fov = f; cam.near = n; cam.updateProjectionMatrix(); if (mode === 'lobby') placeTitle(); } };

  // ---------- everyone else (EP World's people, voice and chat) ----------
  const people = makePeople(V.scene, $('tags')), list = makeList({ report: (uid, name) => S.store?.safety.open({ target: uid, name }) }), map = makeMap();
  let S: Session = { store: null, name: '', login: null }, net: any = null, chat: any = null, bad = false, wantMic = false, known: Set<string> | null = null, joined = 0;
  const mine = () => { const f = worn(); return f ? { id: faceId(f), face: f } : null; };
  let my = mine(); const mail = faceMail((uid, m) => !!net?.send(uid, m), () => my);
  const hear = (uid: string, m: any) => {
    if (m?.t === 'face' || m?.t === 'face?') mail.on(uid, m);
    else if (m?.t === 'snap') { const r = net?.remote.get(uid); if (r) { const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < 20) sound.shutter(d / 20); } }
  };
  const join = () => {
    if (net || mode !== 'play' || !S.store) return; S.store.me.name = nameIn.value.trim() || S.name; known = null; joined = performance.now();
    net = createNet({ store: S.store, getState: () => ({ x: P.x, y: P.y, z: P.z, ry: P.ry, moving: P.speed > 0.3, air: P.air, act: act?.k ?? null, since: act ? clock - act.at : 0, look: packLook(look), face: my?.id ?? null }), onChange: () => {}, onMessage: hear });
    net.setAudio({ voice: prefs.voice, micVol: prefs.mic, micId: prefs.micId, nr: prefs.nr }); document.body.classList.add('net'); S.store.visitStart(S.store.me.name);
    chat ??= createChat({ root: $('chat'), store: S.store, onNew: (m: any) => { if (mode !== 'play') return; people.say(m.uid, String(m.text)); if (m.uid !== S.store.me.uid) sound.pop(); }, onSay: undefined, onCommand: undefined, onLog: undefined, onClose: () => relock() });
    if (wantMic) mic(true);
  };
  const part = () => { if (!net) return; S.store.visitTouch?.(); net.leave(); net = null; people.clear(); document.body.classList.remove('net'); $('people').hidden = true; $('bMic').classList.remove('on'); };
  const mic = async (on: boolean) => { wantMic = on; if (!net) return; const n = net, ok = await n.setMic(on); if (n !== net) return; if (on && ok === false) { wantMic = false; note('마이크를 열지 못했어요. 브라우저에서 마이크를 허용해 주세요.'); } $('bMic').classList.toggle('on', !!n.micOn); $('bMic').setAttribute('aria-pressed', String(!!n.micOn)); };
  onPrefs(() => { net?.setAudio({ voice: prefs.voice, micVol: prefs.mic, micId: prefs.micId, nr: prefs.nr }); lens(); });
  setInterval(() => { if (net && !document.hidden) S.store.visitTouch?.(); }, 60000);
  openSession($('me')).then((s) => {
    S = s; s.store?.health?.((b: unknown) => { bad = !!b; }); if (!nameIn.value && s.name) nameIn.value = s.name.slice(0, 16);
    const b = $('bIn'); b.hidden = !s.login; if (s.login) { b.title = '로그인하면 다른 사람을 만나고 말할 수 있어요'; b.addEventListener('click', s.login); } join();
  }, (e) => console.warn('village: session', e));
  /** once in a while: who is here, arrivals and departures */
  const roll = () => {
    if (!net) return; const rows = [...net.remote].map(([uid, r]: [string, any]) => ({ uid, name: r.name || '', loud: Math.max(r.lvl || 0, r.heard || 0) > 0.12 })); list(rows, S.store.me.name, bad);
    const now = new Set(rows.map((r) => r.uid)); if (known) { if (rows.some((r) => !known!.has(r.uid))) sound.join(); else if ([...known].some((u) => !now.has(u))) sound.leave(); } if (known || performance.now() - joined > 3000) known = now;
  };

  // ---------- sitting, gestures, views ----------
  const stop = () => { if (!act) return; const s = act.seat; act = null; if (s) { P.x = s.x + Math.sin(s.ry) * 0.75; P.z = s.z + Math.cos(s.ry) * 0.75; P.y = floor(P.x, P.z); } };
  const doAct = (k: string, seat: Seat | null = null) => { if (P.air) return; if (act?.seat && !seat) stop(); act = { k, at: clock, end: MOVES.get(k)?.d || Infinity, seat }; P.speed = 0; claps = 0; };
  let claps = 0, steps = 0;
  /** Shift: the nearest free seat, or the ground, then lie down, then up again */
  const sit = () => {
    if (mode !== 'play' || P.air) return; if (act?.seat || act?.k === 'lie') { stop(); return; } if (act?.k === 'ground') { doAct('lie'); return; }
    const free = V.seats.filter((s) => Math.hypot(s.x - P.x, s.z - P.z) < 1.7 && ![...people.all.values()].some((o) => o.act === 'sit' && Math.hypot(o.x - s.x, o.z - s.z) < 0.4)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
    if (!free) { doAct('ground'); return; } doAct('sit', free); P.x = free.x; P.z = free.z; P.y = free.y - 0.24; P.ry = free.ry; if (eye) view.yaw = P.ry + Math.PI;
  };
  const nextView = () => { if (mode !== 'play') return; eye = ((eye + 1) % 3) as 0 | 1 | 2; if (eye === 1) { view.yaw = P.ry + Math.PI; view.pitch = 0.12; } else if (eye === 2) view.pitch = 0; else view.pitch = 0.3; lens(); glide(); blend = Math.max(blend, 0.45); };
  // the mouse looks around once you have clicked into the village; windows hand it back and take it again when they close
  let held = false;
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => { if (!matchMedia('(pointer: fine)').matches || !canvas.requestPointerLock) return; try { (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed here */ } };
  const unlock = () => { held = locked(); if (held) document.exitPointerLock(); keys.clear(); dropStick(); };
  const relock = () => { if (held && mode === 'play') lock(); held = false; if (mode === 'play') canvas.focus({ preventScroll: true }); };
  const openPanel = (f: () => void) => { if (mode !== 'play') return; const was = panel.open; if (!was) unlock(); f(); };
  const wheel = makeWheel((m) => { if (mode === 'play') doAct(m.k); }, relock);
  const photo = makePhoto(canvas, () => { title.mesh.visible = false; renderer.render(V.scene, cam); }, relock, () => net?.broadcast({ t: 'snap' }));
  const settings = makeSettings({ closed: relock, lobby: () => { held = false; toLobby(); }, photo: () => openPanel(() => photo.shoot()), blocked: () => S.store ? S.store.safety.openList() : note('로그인하면 볼 수 있어요') });
  const talkTo = () => { if (!chat || !net) { if (S.login) note('로그인하면 채팅할 수 있어요'); return; } if (!chat.open) unlock(); chat.toggle(); };
  $('bView').addEventListener('click', nextView); $('bMic').addEventListener('click', () => mic(!net?.micOn)); $('bChat').addEventListener('click', talkTo); $('bEmo').addEventListener('click', () => openPanel(() => wheel.toggle('e'))); $('bSet').addEventListener('click', () => openPanel(() => settings.toggle()));
  $('sit').addEventListener('pointerdown', (e) => { e.preventDefault(); sit(); });
  $('bar').addEventListener('click', (e) => { if (mode === 'play') (e.target as HTMLElement).closest('button')?.blur(); });

  // ---------- lobby ----------
  const enter = () => {
    mem.set('village.name', nameIn.value.trim()); tag.textContent = nameIn.value.trim(); tag.hidden = !tag.textContent;
    nameIn.blur(); setEdit(false); mode = 'play'; document.body.classList.add('play'); title.mesh.visible = false;
    P.ry = spin; spin = spinV = 0; eye = 0; lens(); view.yaw = 0; view.pitch = 0.3; view.dist = back = size.h > size.w ? 9 : 7; glide(); canvas.focus(); join();
  };
  const toLobby = () => {
    act = null; panel.close(); part(); if (locked()) document.exitPointerLock(); eye = 0;
    mode = 'lobby'; lens(); document.body.classList.remove('play'); title.mesh.visible = true; keys.clear(); dropStick();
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
  const shot = (l: Look, key: string, done: (url: string) => void) => {
    const f = worn(), had = shots.get((key += f ? faceId(f) : '')); if (had) { done(had); return; }
    const who = makePerson(l); if (f) who.set(l, f, () => snap(who, key, done)); else snap(who, key, done);
  };
  const snap = (who: ReturnType<typeof makePerson>, key: string, done: (url: string) => void) => {
    const N = 168, rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }), sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 20); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const d = new THREE.DirectionalLight('#fff1d2', 2.4); d.position.set(2, 4, 5); sc.add(d, new THREE.HemisphereLight('#e6f2ff', '#b9b4a4', 1.7), who.root); who.root.rotation.y = 0.45;
    if (key.startsWith('wear')) { c.position.set(0, 1, 3.5); c.lookAt(0, 0.62, 0); } else { c.position.set(0, 1.4, 3.5); c.lookAt(0, 1.24, 0); }
    const a = renderer.getClearAlpha(); renderer.setClearAlpha(0); renderer.setRenderTarget(rt); renderer.render(sc, c);
    const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(null); renderer.setClearAlpha(a); rt.dispose();
    who.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !g.userData.shared) g.dispose(); }); who.dispose();
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!, im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) im.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
    g.putImageData(im, 0, 0); const url = cv.toDataURL(); shots.set(key, url); done(url);
  };
  const SECTIONS: { key: keyof Look; name: string; cards?: string[]; colors?: string[] }[] = [
    { key: 'hair', name: '머리', cards: HAIRS }, { key: 'hc', name: '머리색', colors: HAIR_COLORS }, { key: 'hat', name: '모자', cards: HATS }, { key: 'wear', name: '옷', cards: WEARS }, { key: 'top', name: '상의 색', colors: TOPS }, { key: 'pants', name: '하의 색', colors: PANTS },
  ];
  const save = () => { mem.set('village.look', JSON.stringify(look)); mem.set('village.faceOn', faceOn ? '1' : '0'); my = mine(); me.set(look, worn()); buildEditor(); };
  const scan = async () => {
    const f = await scanFace(); if (!f) return; face = f; faceOn = true; if (!look.hair || look.hc === MY_HAIR) look = { ...look, hair: f.hair }; look = { ...look, hc: MY_HAIR, hat: 0 };
    mem.set('village.face', JSON.stringify(f)); save(); if (mem.get('village.face') !== JSON.stringify(f)) note('이 브라우저에는 저장되지 않아서 새로고침하면 사라져요');
  };
  const buildEditor = () => {
    const box = $('lkBody'), at = box.scrollTop; box.replaceChildren();
    const fh = document.createElement('h2'), fb = document.createElement('div'), act2 = document.createElement('div'); fh.textContent = '얼굴'; fb.className = 'lk-face'; act2.className = 'do'; box.append(fh, fb);
    for (const [on, n] of [[false, '기본'], [true, '내 얼굴']] as [boolean, string][]) { if (on && !face) continue; const b = document.createElement('button'), im = new Image(), is = on === !!worn(), was = faceOn; b.type = 'button'; b.className = 'lk-card' + (is ? ' on' : ''); b.setAttribute('aria-pressed', String(is)); im.alt = ''; faceOn = on; shot({ ...look, hc: !on && look.hc === MY_HAIR ? 0 : look.hc, hat: 0 }, 'face' + JSON.stringify(look), (u) => { im.src = u; }); faceOn = was; b.append(im, n); b.addEventListener('click', () => { faceOn = on; save(); }); fb.append(b); }
    const go = document.createElement('button'); go.type = 'button'; go.className = 'w-btn w-primary'; go.id = 'lkScan'; go.textContent = face ? '다시 스캔' : '내 얼굴 스캔'; go.addEventListener('click', scan); act2.append(go);
    if (face) { const x = document.createElement('button'); x.type = 'button'; x.className = 'w-btn'; x.textContent = '스캔 지우기'; x.addEventListener('click', () => { face = null; if (look.hc === MY_HAIR) look = { ...look, hc: 0 }; try { localStorage.removeItem('village.face'); } catch { /* private window */ } save(); }); act2.append(x); } fb.append(act2);
    for (const s of SECTIONS) {
      const h = document.createElement('h2'), list = document.createElement('div'); h.textContent = s.name; list.className = s.cards ? 'lk-grid' : 'lk-chips'; box.append(h, list);
      (s.cards ?? (s.key === 'hc' && face ? [...HAIR_COLORS, face.hc] : s.colors!)).forEach((v, i) => {
        const b = document.createElement('button'), on = look[s.key] === i; b.type = 'button'; b.className = (s.cards ? 'lk-card' : 'lk-chip') + (on ? ' on' : ''); b.setAttribute('aria-pressed', String(on));
        if (s.cards) {
          const l: Look = s.key === 'hair' ? { ...look, hair: i, hat: 0 } : { ...look, [s.key]: i }, im = new Image(); im.alt = ''; shot(l, s.key + JSON.stringify(l), (u) => { im.src = u; }); b.append(im, v);
        } else { b.style.setProperty('--c', v); b.setAttribute('aria-label', `${s.name} ${i + 1}`); }
        b.addEventListener('click', () => { look = { ...look, [s.key]: i }; me.set(look, worn()); mem.set('village.look', JSON.stringify(look)); buildEditor(); (($('lkBody').querySelectorAll('.lk-grid,.lk-chips')[SECTIONS.indexOf(s)]).children[i] as HTMLElement).focus({ preventScroll: true }); });
        list.append(b);
      });
    }
    box.scrollTop = at;
  };

  // ---------- input ----------
  const keys = new Set<string>(), joy = { id: -1, x: 0, y: 0, ox: 0, oy: 0 }, drag = { id: -1, x: 0, y: 0 };
  const typing = (e: Event) => e.target instanceof HTMLInputElement;
  const hop = () => { if (mode !== 'play') return; if (act?.seat || act?.k === 'ground' || act?.k === 'lie') { stop(); return; } if (!P.air) { act = null; P.vy = 5.4; P.air = true; sound.jump(); } };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { if (panel.close()) return; if (editing) setEdit(false); return; }
    if (typing(e) || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'lobby') { if (e.code === 'Enter' && !editing && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLAnchorElement)) enter(); return; }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (!e.repeat) {
      if (wheel.open && wheel.key(e.code)) return;
      if (e.code === 'KeyE') { openPanel(() => wheel.toggle('e')); return; } if (e.code === 'KeyR') { openPanel(() => wheel.toggle('d')); return; }
      if (e.code === 'KeyI') { openPanel(() => settings.toggle()); return; } if (e.code === 'KeyC') { openPanel(() => photo.shoot()); return; }
      if (e.code === 'KeyF') { document.querySelector<HTMLElement>('.w-fs')?.click(); return; }
      if (e.code === 'KeyM') { mic(!net?.micOn); return; }
    }
    if (panel.open) return;
    if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) nextView(); return; }
    if (e.code === 'Enter') { e.preventDefault(); if (!e.repeat) talkTo(); return; }
    if (e.code.startsWith('Shift')) { if (!e.repeat) sit(); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) hop(); }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const dropStick = () => { joy.id = -1; joy.x = joy.y = 0; stick.hidden = true; };
  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== canvas) document.activeElement.blur();
    canvas.setPointerCapture(e.pointerId);
    if (mode === 'play' && e.pointerType !== 'mouse' && joy.id < 0 && e.clientX < size.w * 0.45) { Object.assign(joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; (stick.firstElementChild as HTMLElement).style.translate = '0 0'; return; }
    if (mode === 'play' && e.pointerType === 'mouse' && !locked()) lock();
    if (drag.id < 0) Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY });
  });
  const turn = (dx: number, dy: number, k: number) => { k *= prefs.sens; view.yaw -= dx * 0.0055 * k; view.pitch = clamp(view.pitch + dy * 0.004 * k * (prefs.invY ? -1 : 1), eye === 2 ? -1.35 : -0.12, eye === 2 ? 1.35 : 1.25); };
  addEventListener('mousemove', (e) => { if (mode === 'play' && locked()) turn(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160), 0.5); });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && locked()) return;
    if (e.pointerId === joy.id) {
      const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, d = Math.hypot(dx, dy) || 1, k = Math.min(d, 46) / d; joy.x = (dx * k) / 46; joy.y = (dy * k) / 46;
      (stick.firstElementChild as HTMLElement).style.translate = `${dx * k}px ${dy * k}px`;
    } else if (e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
      if (mode === 'lobby') { spin += dx * 0.012; spinV = dx * 0.5; } else turn(dx, dy, 1);
    }
  });
  const up = (e: PointerEvent) => { if (e.pointerId === joy.id) dropStick(); if (e.pointerId === drag.id) drag.id = -1; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (mode === 'play') view.dist = clamp(view.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), 3, 16); }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  jump.addEventListener('pointerdown', (e) => { e.preventDefault(); hop(); }); jump.hidden = $('sit').hidden = !touch; if (touch) document.body.classList.add('touchy');
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') jump.hidden = $('sit').hidden = false; }, { capture: true });

  // ---------- every frame ----------
  const want = new THREE.Vector3(), aim = new THREE.Vector3(), look0 = new THREE.Object3D(), head = new THREE.Vector3(), q = new THREE.Quaternion();
  const walk = (dt: number) => {
    const on = (...k: string[]) => (k.some((c) => keys.has(c)) ? 1 : 0);
    let mx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + joy.x, mz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + joy.y;
    if (panel.open) mx = mz = 0; const m = Math.hypot(mx, mz); if (act) { if (m > 0.2 || clock - act.at > act.end) { stop(); } else { P.speed = 0; if (act.seat) return; } } if (m > 1) { mx /= m; mz /= m; }
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw), dx = mx * c + mz * s, dz = mz * c - mx * s, v = m > 0.08 ? Math.min(1, m) * 5.4 : 0;
    P.speed += (v - P.speed) * damp(14, dt);
    if (v) {
      const d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, step = P.speed * dt, go = Math.atan2(ux, uz); P.ry += Math.atan2(Math.sin(go - P.ry), Math.cos(go - P.ry)) * damp(13, dt);
      const ok = (x: number, z: number) => canStand(x, z) && floor(x, z) - P.y < 0.75;
      for (const [x, z] of [[P.x + ux * step, P.z + uz * step], [P.x + ux * step, P.z], [P.x, P.z + uz * step]]) { const [a, b] = V.walls.push(x, z); if (ok(a, b)) { P.x = a; P.z = b; break; } }
    }
    if (eye === 2 || (eye === 1 && !v && !act)) { const go = view.yaw + Math.PI; P.ry += Math.atan2(Math.sin(go - P.ry), Math.cos(go - P.ry)) * (eye === 2 ? 1 : damp(9, dt)); }
    if (v && !P.air && (steps += P.speed * dt) > 1.5) { steps = 0; sound.step(0, Math.hypot(P.x, P.z) < PLAZA); }
    const f = floor(P.x, P.z);
    if (P.air) { P.vy -= 15 * dt; P.y += P.vy * dt; if (P.y <= f && P.vy < 0) { P.y = f; P.air = false; P.vy = 0; sound.land(); } } else if (P.y - f > 0.5) { P.air = true; P.vy = 0; } else P.y += (f - P.y) * damp(22, dt);
    if (P.y < -60) { Object.assign(P, { ...HOME, y: floor(HOME.x, HOME.z) + 7, vy: 0, air: true, speed: 0 }); view.yaw = 0; view.pitch = 0.3; blend = 1; } // fell off: drop back into the square
  };
  const lobbyCam = (t: number) => {
    const tall = size.h > size.w, d = tall ? 8.2 : 6.7, sway = calm.matches ? 0 : Math.sin(t * 0.25) * 0.1, y = P.y;
    want.set(P.x + Math.sin(sway) * d, y + 2.15, P.z + Math.cos(sway) * d); aim.set(P.x, y + (tall ? 1.3 : 1.42), P.z);
  };
  let back = 7, falling = false;
  const playCam = (dt: number) => {
    const low = act?.k === 'lie' ? 0.45 : act?.k === 'ground' ? 1.1 : 1.35, c = Math.cos(view.pitch), side = eye === 1 ? -1 : 1, dx = Math.sin(view.yaw) * c * side, dy = Math.sin(view.pitch), dz = Math.cos(view.yaw) * c * side; aim.set(P.x, P.y + low, P.z);
    if (eye === 2 && !(P.air && P.y < -1.5)) { const b = calm.matches ? 0 : Math.sin(clock * 11) * 0.02 * Math.min(1, P.speed / 4); want.set(P.x, P.y + (act?.k === 'lie' ? 0.5 : act?.k === 'ground' ? 1.14 : 1.24) + b, P.z); aim.set(want.x - dx, want.y - dy, want.z - dz); falling = false; return; }
    let d = 0.6; for (; d < view.dist; d += 0.25) if (V.walls.inside(aim.x + dx * d, aim.y + dy * d, aim.z + dz * d, 0.3)) break;
    d = Math.max(1, Math.min(d, view.dist)); back += (d - back) * damp(d < back ? 16 : 4, dt); d = back; want.set(aim.x + dx * d, aim.y + dy * d, aim.z + dz * d); if (edge(want.x, want.z) < 1) want.y = Math.max(want.y, ground(want.x, want.z) + 0.35);
    if (P.air && P.y < -1.5) { // over the edge: swing out and look back at the cliff as you drop past it
      if (!falling) { falling = true; glide(); } const k = 1 + 11 / (Math.hypot(P.x, P.z) || 1); want.set(P.x * k, P.y + 5, P.z * k); aim.y = P.y + 2;
    } else falling = false;
  };
  let rollT = 0;
  const frame = (t: number, dt: number) => {
    clock = t;
    if (mode === 'play') walk(dt); else if (drag.id < 0) { spin += spinV * dt; spinV *= Math.exp(-3 * dt); if (Math.abs(spinV) < 0.3) { spin = Math.atan2(Math.sin(spin), Math.cos(spin)); spin *= Math.exp(-1.2 * dt); } }
    me.root.position.set(P.x, P.y, P.z); me.root.rotation.y = mode === 'play' ? P.ry : spin; me.pose(t, mode === 'play' ? P.speed : 0, P.air, dt, act?.k, act ? t - act.at : 0); me.blink(t); me.talk(net?.level ?? 0, dt); if (mode === 'play' && eye === 2 && !falling) me.inside(view.pitch);
    if (act?.k === 'clap') { const n = Math.floor((t - act.at) / 0.26); if (n !== claps) { claps = n; sound.clap(); } }
    V.update(t, dt, P);
    if (mode === 'play') playCam(dt); else lobbyCam(t);
    look0.position.copy(want); look0.up.set(0, 1, 0); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(want, aim, look0.up));
    if (blend < 1) { blend = Math.min(1, blend + dt / 0.9); const k = blend * blend * (3 - 2 * blend); cam.position.lerpVectors(from.p, want, k); cam.quaternion.slerpQuaternions(from.q, q, k); } else { cam.position.copy(want); cam.quaternion.copy(q); }
    // while dressing up, the character moves out from under the panel
    shift += ((editing ? 1 : 0) - shift) * (calm.matches ? 1 : damp(9, dt));
    if (shift > 0.002) { const tall = size.h > size.w; cam.setViewOffset(size.w, size.h, tall ? 0 : size.w * 0.21 * shift, tall ? size.h * 0.26 * shift : 0, size.w, size.h); } else if (cam.view?.enabled) cam.clearViewOffset();
    if (title.mesh.visible) { title.mesh.rotation.set(calm.matches ? 0 : Math.sin(t * 0.8) * 0.02, calm.matches ? 0 : Math.sin(t * 0.55) * 0.07, 0); }
    if (net) { cam.updateMatrixWorld(); people.update(net, mail, t, dt, cam, P); net.mixAudio(P.x, P.z); if (t > rollT) { rollT = t + 0.5; roll(); } }
    renderer.render(V.scene, cam);
    if (mode === 'play') { map(P, view.yaw, people.all.values()); people.bubbles(cam, (u) => { const o = u === S.store?.me.uid ? (eye === 2 ? null : P) : people.all.get(u); return o ? { x: o.x, y: o.y + (o === P ? 1.95 : 1.78), z: o.z } : null; }); }
    if (mode === 'play' && !tag.hidden) {
      tag.style.visibility = eye === 2 || !prefs.tags ? 'hidden' : ''; tag.classList.toggle('loud', (net?.level ?? 0) > 0.12);
      head.set(P.x, P.y + (act?.k === 'lie' ? 1.1 : 1.95), P.z).project(cam); tag.style.transform = `translate(${((head.x + 1) / 2) * size.w}px, ${((1 - head.y) / 2) * size.h}px) translate(-50%, -100%)`;
    }
  };
  resize();
  let last = performance.now();
  renderer.setAnimationLoop((now: number) => { const dt = clamp((now - last) / 1000, 0, 0.05); last = now; frame(now / 1000, dt); if (document.body.classList.contains('boot')) document.body.classList.remove('boot'); });
  document.fonts?.ready.then(resize);
  if (new URLSearchParams(location.search).has('enter')) { enter(); blend = 1; }
  (window as unknown as Record<string, unknown>).village = { P, view, me, enter, toLobby, setEdit, renderer, people, doAct, sit, nextView, get act() { return act; }, get eye() { return eye; }, get net() { return net; }, get face() { return worn(); }, get safety() { return S.store?.safety; }, get mode() { return mode; }, get look() { return look; } };
}

canvas.tabIndex = -1;
// let the loading screen paint first: building the island takes a moment
requestAnimationFrame(() => setTimeout(() => {
  try { start(); } catch (e) { console.error(e); const p = document.createElement('p'); p.textContent = '3D 화면을 열 수 없어요. 브라우저의 하드웨어 가속을 켜 주세요.'; $('load').replaceChildren(p); }
}));
