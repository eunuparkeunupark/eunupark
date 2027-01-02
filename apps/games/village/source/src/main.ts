// Village: a low-poly lobby and an island in the sky to walk around, with trees to fell, a workshop, a shop, a mine and a farm you work yourself.
// The old management game (buying land, production) is set aside in main-full.ts; its saves are never touched.
import * as THREE from 'three';
import './low/ui.css';
import './low/shards.css';
import { damp, clamp } from './low/kit';
import { DEEP, HOUSES, MINE, PLAZA, POND, canStand, edge, floor as level, ground, headroom, onTop, swims } from './low/land';
import type { Animal } from './low/beasts';
import { BEASTS, LIFE, hurtOf, levelOf, powersOf, wearCode, wearOf } from './low/species';
import { FARM } from './low/farm';
import { ORES } from './low/mine';
import { SORTS, TREE } from './low/woods';
import { doorOf } from './low/places';
import { cleanLook, makePerson, packLook, type Look } from './low/person';
import { makeTitle } from './low/title';
import { buildVillage, type Seat } from './low/village';
import { createNet } from './net/net.js';
import { openSession, type Session } from './net/session';
import { makeList, makeMap, makePhoto, makeSettings, makeWheel, panel } from './play/hud';
import { makeGuide } from './play/guide';
import { FIST, GOODS, TIER, TOOLS, armorLv, isKind, loadBag, put, type Good, type Kind } from './play/bag';
import { BLOW, MOVES, blowIn, hitAt, toolIn } from './play/moves';
import { code } from './low/tools';
import { hpBar, makePeople, paintHp } from './play/people';
import { makeBeat, makeShade, pixelScale } from './play/gfx';
import { onPrefs, prefs } from './play/prefs';
import { sound } from './play/sound';
import { heart, talk, toolIcon } from './play/icons';
import { makeOutline, partsOf } from './play/outline';
import { makeStore } from './play/store';
import { makeCare } from './play/care';
import { makeWardrobe } from './play/wardrobe';
import { createChat } from '../../../../world/js/chat.js';
import { packFace } from '../../../../world/js/low/facelook.js';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const mem = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const canvas = $<HTMLCanvasElement>('view'), nameIn = $<HTMLInputElement>('lbName'), lobby = $('lobby'), edit = $('lbEdit'), tag = $('tag'), stick = $('stick'), jump = $('jump');
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)');

let look: Look = cleanLook((() => { try { return JSON.parse(mem.get('village.look') ?? 'null'); } catch { return null; } })());
// the face scan is gone: whatever it left in this browser goes too
try { localStorage.removeItem('village.face'); localStorage.removeItem('village.faceOn'); } catch { /* private window */ }
nameIn.value = (mem.get('village.name') ?? '').slice(0, 16);
let noteT = 0;
const note = (t: string) => { const n = $('note'); n.textContent = t; n.classList.add('on'); clearTimeout(noteT); noteT = window.setTimeout(() => n.classList.remove('on'), 3200); };

// same full-screen button as every other service
import(/* @vite-ignore */ new URL('../wae/wae-fullscreen.js', location.href).href).then((m) => { const b = m.createFsButton(); if (b) { b.el.dataset.key = 'F'; $('bIn').before(b.el); } }, () => {});

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: prefs.aa });
  renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.CustomToneMapping; // the colour grading, low/light.ts
  const V = buildVillage({ light: touch }), cam = new THREE.PerspectiveCamera(40, 1, 0.2, 600), me = makePerson(look);
  V.scene.add(me.root, cam);
  /** the height feet stand on, holes you have dug included */
  const floor = (x: number, z: number) => level(x, z) - V.turf.depth(x, z);
  /** where I stand: up to the chest in the pond, on the mountain when I came down on it */
  const stand = (x: number, z: number) => { const f = floor(x, z); if (!canStand(x, z)) return Math.max(f, POND.y - DEEP); const m = lofty() ? onTop(x, z) : 0, top = ground(MINE.x, MINE.z) + m; return m && P.y > top - 1.2 ? top : f; };
  /** high enough, in this armour, to pass over things */
  const lofty = () => own.worn === 'pigeon' || own.worn === 'frog' || own.worn === 'rabbit';
  const beat = makeBeat(), shade = makeShade(renderer, V.scene, V.sun, V.wide, V.still);
  const title = makeTitle(); cam.add(title.mesh);

  // ---------- who and where ----------
  const HOME = { x: 0, z: 6.3 };
  const P = { x: HOME.x, z: HOME.z, y: floor(HOME.x, HOME.z), vy: 0, air: false, ry: 0, speed: 0, twice: false };
  const view = { yaw: 0, pitch: 0.3, dist: 6.5 };
  /** 0 behind, 1 in front, 2 through my own eyes (Tab, as in EP World) */
  let eye: 0 | 1 | 2 = 0, act: { k: string; at: number; end: number; seat: Seat | null } | null = null, clock = 0;
  let mode: 'lobby' | 'play' = 'lobby', editing = false, spin = 0, spinV = 0, blend = 1, shift = 0;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };

  const size = { w: 1, h: 1 };
  const scale = (res = prefs.res) => pixelScale(size.w, size.h, devicePixelRatio, touch, res);
  const resize = () => {
    size.w = innerWidth; size.h = innerHeight;
    renderer.setPixelRatio(scale()); renderer.setSize(size.w, size.h, false); beat.now();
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
  const hear = (uid: string, m: any) => {
    if (m?.t === 'snap') { const r = net?.remote.get(uid); if (r) { const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < 20) sound.shutter(d / 20); } }
  };
  const join = () => {
    if (net || mode !== 'play' || !S.store) return; S.store.me.name = nameIn.value.trim() || S.name; known = null; joined = performance.now();
    net = createNet({ store: S.store, getState: () => ({ x: P.x, y: P.y, z: P.z, ry: P.ry, moving: P.speed > 0.3, air: P.air, act: act?.k ?? null, since: act ? clock - act.at : 0, look: packLook(look), fc: packFace(look.face), hd: inHand, ar: coat(), hp: Math.ceil(life.hp) }), onChange: () => {}, onMessage: hear });
    net.setAudio({ voice: prefs.voice, micVol: prefs.mic, micId: prefs.micId, nr: prefs.nr }); document.body.classList.add('net'); S.store.visitStart(S.store.me.name);
    chat ??= createChat({ root: $('chat'), store: S.store, onNew: (m: any) => { if (mode !== 'play') return; people.say(m.uid, String(m.text)); if (m.uid !== S.store.me.uid) sound.pop(); }, onSay: undefined, onCommand: undefined, onLog: undefined, onClose: () => relock() });
    if (wantMic) mic(true);
  };
  const part = () => { if (!net) return; S.store.visitTouch?.(); net.leave(); net = null; people.clear(); document.body.classList.remove('net'); $('people').hidden = true; $('bMic').classList.remove('on'); };
  const mic = async (on: boolean) => { wantMic = on; if (!net) return; const n = net, ok = await n.setMic(on); if (n !== net) return; if (on && ok === false) { wantMic = false; note('마이크를 열지 못했어요. 브라우저에서 마이크를 허용해 주세요.'); } $('bMic').classList.toggle('on', !!n.micOn); $('bMic').setAttribute('aria-pressed', String(!!n.micOn)); };
  onPrefs(() => { net?.setAudio({ voice: prefs.voice, micVol: prefs.mic, micId: prefs.micId, nr: prefs.nr }); lens(); shade.set(prefs.shadow); if (Math.abs(renderer.getPixelRatio() - scale()) > 1e-4) { renderer.setPixelRatio(scale()); beat.now(); } $('perf').hidden = !prefs.perf; });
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
  const doAct = (k: string, seat: Seat | null = null) => { if (P.air || life.down > 0) return; if (act?.seat && !seat) stop(); act = { k, at: clock, end: MOVES.get(k)?.d || Infinity, seat }; P.speed = 0; claps = 0; };
  let claps = 0, steps = 0;
  /** Shift: the nearest free seat, or the ground, then lie down, then up again */
  const sit = () => {
    if (mode !== 'play' || P.air || life.down > 0 || afloat()) return; if (act?.seat || act?.k === 'lie') { stop(); return; } if (act?.k === 'ground') { doAct('lie'); return; }
    const free = V.seats.filter((s) => Math.hypot(s.x - P.x, s.z - P.z) < 1.7 && ![...people.all.values()].some((o) => o.act === 'sit' && Math.hypot(o.x - s.x, o.z - s.z) < 0.4)).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
    if (!free) { doAct('ground'); return; } doAct('sit', free); P.x = free.x; P.z = free.z; P.y = free.y - 0.24; P.ry = free.ry; if (eye) view.yaw = P.ry + Math.PI;
  };
  let back = 7, cut = false;
  const nextView = () => { if (mode !== 'play') return; eye = ((eye + 1) % 3) as 0 | 1 | 2; if (eye === 1) { view.yaw = P.ry + Math.PI; view.pitch = 0.12; } else if (eye === 2) view.pitch = 0; else view.pitch = 0.3; lens(); blend = 1; cut = true; }; // straight to it, like EP World
  // the mouse looks around once you have clicked into the village; windows hand it back and take it again when they close
  let held = false;
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => { if (!matchMedia('(pointer: fine)').matches || !canvas.requestPointerLock) return; try { (canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not allowed here */ } };
  const unlock = () => { held = locked(); if (held) document.exitPointerLock(); keys.clear(); dropStick(); };
  const relock = () => { if (held && mode === 'play') lock(); held = false; if (mode === 'play') canvas.focus({ preventScroll: true }); };
  const openPanel = (f: () => void) => { if (mode !== 'play') return; const was = panel.open; if (!was) unlock(); f(); };
  const wheel = makeWheel((m) => { if (mode === 'play') doAct(m.k); }, relock);
  const photo = makePhoto(canvas, () => { title.mesh.visible = false; outline.draw([], 1, 1); renderer.setPixelRatio(scale(1)); renderer.render(V.scene, cam); return () => { renderer.setPixelRatio(scale()); renderer.render(V.scene, cam); }; }, relock, () => net?.broadcast({ t: 'snap' }));
  const settings = makeSettings({ closed: relock, lobby: () => { held = false; toLobby(); }, photo: () => openPanel(() => photo.shoot()), blocked: () => S.store ? S.store.safety.openList() : note('로그인하면 볼 수 있어요'), size: () => `${canvas.width}×${canvas.height}`, restart: () => restart(), guide: () => guide.again() });
  /** smoothing edges is fixed when the 3D view is made: open the page again and carry on from the same spot */
  const restart = () => { try { sessionStorage.setItem('village.back', JSON.stringify({ x: P.x, z: P.z, ry: P.ry, yaw: view.yaw, at: Date.now() })); } catch { /* private window */ } location.reload(); };
  const talkTo = () => { if (!chat || !net) { if (S.login) note('로그인하면 채팅할 수 있어요'); return; } if (!chat.open) unlock(); chat.toggle(); };
  $('bView').addEventListener('click', nextView); $('bMic').addEventListener('click', () => mic(!net?.micOn)); $('bChat').addEventListener('click', talkTo); $('bEmo').addEventListener('click', () => openPanel(() => wheel.toggle('e'))); $('bDance').addEventListener('click', () => openPanel(() => wheel.toggle('d'))); $('bSnap').addEventListener('click', () => openPanel(() => photo.shoot())); $('bSet').addEventListener('click', () => openPanel(() => settings.toggle()));
  $('purse').addEventListener('click', () => openPanel(() => store.bag())); $('worn').addEventListener('click', () => openPanel(() => store.bag('armor')));
  $('sit').addEventListener('pointerdown', (e) => { e.preventDefault(); sit(); });
  $('bar').addEventListener('click', (e) => { if (mode === 'play') (e.target as HTMLElement).closest('button')?.blur(); });

  // ---------- the three who work here, the mine, the trees, the farm and the ground: a click for whatever the cross in the middle rests on ----------
  type Vein = (typeof V.mine.veins)[number]; type Tree = (typeof V.woods.trees)[number]; type Bed = (typeof V.farm.beds)[number];
  type At = 'shop' | 'maker' | 'smith' | 'vein' | 'tree' | 'bed' | 'turf' | 'beast';
  const own = loadBag(), use = $('use'), swinging = () => !!blowIn(act?.k);
  let using = false, again = false, struck = false, beast: Animal | null = null, prey: Animal | null = null, at: At | null = null, vein: Vein | null = null, wood: Tree | null = null, plot: ReturnType<typeof V.turf.near> = null, told = -9, inHand = 0, aimed: ReturnType<typeof V.turf.near> = null, bed: Bed | null = null, full = -1, can = false, what = '';
  let job: { vein: Vein | null; bed: Bed | null; wood: Tree | null } | null = null; const cross = $('aim'), outline = makeOutline(V.scene);
  const store = makeStore(own, { closed: relock, changed: () => hold(), sold: () => guide.tell({ sold: true }) });
  /** in my hand: whatever is in the chosen slot */
  const sel = () => own.bar[own.on];
  const hold = () => { const i = sel(); inHand = mode !== 'play' || (act && !swinging()) || !i ? 0 : code(i, isKind(i) ? own[i] : 1); me.tool(swinging() ? toolIn(act!.k) : inHand); };
  const pick = (n: number) => { if (mode !== 'play' || panel.open) return; if (swinging()) act = null; store.pick(n); };
  const staff = (l: object, more: object, place: 'shop' | 'armory' | 'workshop', name: string, x: number, out: number) => { const p = makePerson(cleanLook(l), more), s = doorOf(place, HOUSES, x, out); V.scene.add(p.root); p.root.rotation.y = s.ry; p.root.position.set(s.x, ground(s.x, s.z), s.z); V.walls.add({ x: s.x, z: s.z, r: 0.3, h: 1.6 }); const tag = document.createElement('div'); tag.className = 'tag npc'; tag.textContent = name; tag.hidden = true; $('tags').append(tag); return { p, tag, up: 2.35, y: ground(s.x, s.z), ...s }; };
  const clerk = staff({ hair: 4, skin: 2, eye: 1 }, { apron: '#3f8f6b', glove: '#f2849e' }, 'shop', '상점 주인', -0.95, 0.75), smith = staff({ hair: 8, skin: 2, eye: 2, face: { jc: 2, bt: 7, bh: 9, jw: 7 } }, { bd: 3, hc: '#3a2a20', apron: '#6b472b' }, 'armory', '대장장이', 0.95, 0.72), maker = staff({ hair: 9, skin: 1, eye: 2, face: { jc: 1, bt: 5 } }, { bd: 1, hc: '#8a5a33', apron: '#c98f45' }, 'workshop', '목수', -1.35, 0.72);
  const crew = [clerk, maker, smith], ASK = { shop: () => store.open(), maker: () => store.craft(), smith: () => store.forge() }, guide = makeGuide(V, P, own, { clerk, maker, smith }, touch);
  const near = (p: { x: number; z: number }) => Math.hypot(P.x - p.x, P.z - p.z);
  /** the line through the cross: where it starts and which way it goes */
  const sight = { o: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1) }, hitAt1 = new THREE.Vector3();
  /** by how much it misses an upright body, and how far off that is */
  const miss = (x: number, y: number, z: number, r: number, h: number): [number, number] => {
    const { o, d } = sight, ox = x - o.x, oz = z - o.z, flat = d.x * d.x + d.z * d.z; let t = flat > 1e-4 ? (ox * d.x + oz * d.z) / flat : 0, py = y; for (let i = 0; i < 2; i++) { py = clamp(o.y + d.y * t, y, y + h); t = ox * d.x + (py - o.y) * d.y + oz * d.z; }
    return [Math.max(0, Math.hypot(o.x + d.x * t - x, o.y + d.y * t - py, o.z + d.z * t - z) - r), t];
  };
  /** where it meets the ground: how far from me, and which way */
  const meets = () => { const p = hitAt1; for (let t = 0.2; t < 24; t += 0.1) { p.copy(sight.o).addScaledVector(sight.d, t); if (p.y <= ground(p.x, p.z)) return p; } return p; };
  const look1 = () => {
    const free = mode === 'play' && !panel.open && !act?.seat && !life.down, tool = sel(), digs = tool === 'shovel'; beast = null; vein = null; bed = null; wood = null; plot = null; let who: At | null = null, npc: (typeof crew)[number] | null = null;
    if (eye === 1) { sight.o.set(P.x, P.y + 0.9, P.z); sight.d.set(Math.sin(P.ry), -0.12, Math.cos(P.ry)).normalize(); } // seen from the front: whatever I face
    if (free) {
      let best = Infinity, take = () => {}; const slack = eye === 1 ? 0.9 : touch ? 0.6 : 0.28, fx = sight.d.x, fz = sight.d.z;
      const offer = (x: number, y: number, z: number, r: number, h: number, more: number, k: number, f: () => void) => { if ((x - P.x) * fx + (z - P.z) * fz < -0.15) return; const [gap, t] = miss(x, y, z, r, h); if (gap > slack + more) return; const s = k + gap * 4 + t * 0.15; if (s < best) { best = s; take = f; } };
      if (!P.air) for (const a of V.beasts.list) if (V.beasts.reach(a, P.x, P.y, P.z)) offer(a.x, a.y + a.up, a.z, BEASTS[a.k].r, BEASTS[a.k].tall, a.mad ? 0.5 : 0, tool === 'sword' ? 0 : 9, () => { beast = a; });
      crew.forEach((c, i) => { if (near(c) < 3.2) offer(c.x, c.y, c.z, 0.36, 1.55, 0, 0, () => { who = (['shop', 'maker', 'smith'] as const)[i]; npc = c; }); });
      for (const v of V.mine.veins) if (!v.back && near(v) - v.r < 1.9) offer(v.x, v.y, v.z, v.r, 0.9, 0, 0, () => { vein = v; });
      if (!digs) { for (const t of V.woods.trees) if (!t.back && near(t) - t.r < 1.9) offer(t.x, t.y, t.z, t.r + 0.1, 3.4 * t.s, 0, 0, () => { wood = t; }); if (!P.air) for (const b of V.farm.beds) if (!(b.grown > 0 && b.grown < 1) && near(b) < 2.6) offer(b.x, b.y, b.z, 0.5, 0.5, 0, 0, () => { bed = b; }); }
      take(); if (best === Infinity && digs && !P.air) { const g = meets(); plot = V.turf.near(P.x, P.z, Math.atan2(g.x - P.x, g.z - P.z), clamp(near(g), 0.4, 2.1)); }
    }
    const B = beast as Animal | null, v = vein as Vein | null, w = wood as Tree | null, b = bed as Bed | null, now: At | null = B ? 'beast' : v ? 'vein' : who ?? (b ? 'bed' : w ? 'tree' : plot ? 'turf' : null);
    const need: Kind | null = B ? 'sword' : v ? 'pick' : b ? 'hoe' : w ? 'axe' : plot ? 'shovel' : null; what = !now ? '' : B ? BEASTS[B.k].name + ' 때리기' : v ? ORES[v.kind].name + ' 캐기' : b ? (b.grown ? GOODS[b.crop].name + ' 캐기' : '밭 갈기') : w ? '나무 캐기' : plot ? (plot.gone ? '흙 파기' : '잔디 파기') : '말 걸기';
    can = !!now && (!need || tool === need || (need === 'axe' && !own.axe)); // the line says: this will work
    const p = B ? 0 : v ? 1 - v.left / ORES[v.kind].hits : w ? 1 - w.left / TREE.hits : b ? 1 - b.left / (b.grown ? FARM.lift : FARM.till) : 0; if (p !== full) { full = p; cross.style.setProperty('--p', p.toFixed(3)); use.style.setProperty('--p', p.toFixed(3)); (cross.firstElementChild as HTMLElement).hidden = p <= 0; } // how far along it is
    if (what && use.getAttribute('aria-label') !== what) { use.setAttribute('aria-label', what); use.innerHTML = need ? toolIcon(need, own[need] || 1) : talk; } if (now !== at) { at = now; use.hidden = !at; } cross.hidden = !free || eye === 1; cross.classList.toggle('on', can);
    V.turf.mark(plot); V.beasts.mark(can ? B : null); outline.draw(!can ? [] : B ? V.beasts.shape : v ? partsOf(v.m) : w ? V.woods.shape(w) : b ? V.farm.shape(b) : npc ? partsOf((npc as (typeof crew)[number]).p.root) : [], size.w, size.h); hold();
  };
  const say1 = (t: string) => { if (clock - told > 2.5) { told = clock; note(t); } };
  /** is the right tool in my hand? if not, say where it is */
  const ready = (k: Kind) => { if (sel() === k) return true; using = false; const t = TOOLS[k], n = own.bar.indexOf(k); say1(!own[k] ? `${t.name}${t.s} 없어요. 공방에서 나무 ${t.wood}개로 만들 수 있어요` : n >= 0 ? `${t.name}${t.o} 손에 들어 주세요. ${n + 1}번 칸` : `E를 눌러 ${t.name}${t.o} 아래 칸에 넣어 주세요`); return false; };
  const press = () => {
    if (mode !== 'play' || P.air || panel.open || life.down > 0) return; if (at === 'shop' || at === 'maker' || at === 'smith') { using = false; openPanel(ASK[at]); return; } if (swinging()) { again = true; return; }
    const swing = (k: string, to: { x: number; z: number } | null) => { P.ry = to ? Math.atan2(to.x - P.x, to.z - P.z) : view.yaw + Math.PI; doAct(k); struck = false; hold(); }; prey = null; job = null; aimed = null;
    if (beast) { if (ready('sword')) { prey = beast; swing(BLOW.sword + own.sword, beast); } return; } // animals: nothing but a sword will do
    const it = vein ?? bed ?? wood ?? plot; if (!it) { if (sel() === 'sword') swing(BLOW.sword + own.sword, null); return; } // a click during a blow counts as the next one
    const k: Kind = vein ? 'pick' : bed ? 'hoe' : wood ? 'axe' : 'shovel', bare = k === 'axe' && !own.axe; if (!bare && !ready(k)) return; // no axe yet: fists will do
    job = { vein, bed, wood }; aimed = plot; swing(bare ? 'punch' : BLOW[k] + own[k], it);
  };
  const gain = (g: Good, n: number, from: 'tree' | 'mine' | 'farm' | 'turf' | 'animal', loud = true) => { guide.tell({ got: g, n, from }); put(own, g, n); if (loud) sound.crack(); store.got(g, n); store.after(); };
  /** the blow lands part-way through the swing */
  const mining = () => {
    if (!swinging()) { const go = (using || again) && work(); again = false; if (go) press(); return; } if (struck || clock - act!.at < hitAt(act!.k)) return; struck = true; const { kind, tier } = blowIn(act!.k)!, power = tier ? TIER[tier - 1].power : FIST;
    if (prey) { const a = prey; if (!a.gone && Math.hypot(a.x - P.x, a.z - P.z) < BEASTS[a.k].r + 2.2 && Math.abs(a.y - P.y) < 1.8) { V.beasts.hit(a, hurtOf(power), P); sound.hit(); } return; }
    if (kind === 'sword') return; if (kind === 'shovel') { if (!aimed) return; const sod = !aimed.gone, off = V.turf.hit(aimed, power, P); sound.dig(sod); if (off) gain(off, 1, 'turf', false); return; }
    if (kind === 'hoe') { const b = job?.bed; if (!b) return; const off = V.farm.hit(b, power, P); sound.dig(true); if (off) gain(off, FARM.n, 'farm', false); return; }
    if (kind !== 'pick') { const t = job?.wood; if (!t || t.back) return; if (!V.woods.hit(t, P, power)) { sound.chop(); return; } const { drop, fruit } = SORTS[t.sort]; gain('wood', TREE.n, 'tree'); gain(drop, TREE.leaves, 'tree', false); if (fruit) gain(fruit, 2, 'tree', false); return; }
    const v = job?.vein; if (!v || v.back) return; if (V.mine.hit(v, power, P)) gain(v.kind, ORES[v.kind].n, 'mine'); else sound.pick();
  };
  const work = () => at !== 'shop' && at !== 'maker' && at !== 'smith';
  // ---------- life: animals take it, rest gives it back; with none left I wake up in the square ----------
  const coat = () => wearCode(own.worn, own.worn ? armorLv(own, own.worn) : 1), afloat = () => !P.air && swims(P.x, P.y, P.z);
  /** what the armour I wear does for me, and how long its wings still carry me */
  let gear = powersOf(own.worn, own.worn ? armorLv(own, own.worn) : 1), geared = coat(); const wing = { left: gear.fly, rest: 0, on: false }, backs: [Animal, number][] = [];
  const suit = () => { if (coat() === geared) return; geared = coat(); gear = powersOf(own.worn, own.worn ? armorLv(own, own.worn) : 1); wing.on = false; wing.left = wing.rest > 0 ? 0 : gear.fly; };
  const fold = () => { if (!wing.on) return; wing.on = false; wing.left = 0; wing.rest = gear.rest; };
  const life = { hp: gear.life, calm: 0, down: 0, seen: '' }, mine5 = $('hp'), over = hpBar(), bars = new Map<Animal, HTMLElement>(); $('tags').append(over); mine5.innerHTML = heart + mine5.innerHTML; const gauge = mine5.querySelector<HTMLElement>('u')!;
  const wound = (n: number, from: { x: number; z: number }) => {
    if (mode !== 'play' || life.down > 0) return; life.hp = Math.max(0, life.hp - Math.max(1, Math.round(n * (1 - gear.defence / 100)))); life.calm = 0; if (gear.back && 'k' in from) backs.push([from as Animal, Math.max(1, Math.round((n * gear.back) / 100))]); sound.hurt(); const h = $('hurt'); h.classList.remove('on'); void h.offsetWidth; h.classList.add('on');
    const d = Math.hypot(P.x - from.x, P.z - from.z) || 1; push.x = ((P.x - from.x) / d) * 5; push.z = ((P.z - from.z) / d) * 5; if (act && !swinging() && !act.seat) act = null;
    if (life.hp <= 0) { act = null; using = false; if (!P.air) doAct('lie'); life.down = 2.4; note('쓰러졌어요. 광장에서 다시 일어나요'); }
  };
  const push = { x: 0, z: 0 };
  /** a wolf's armour does good to everyone round whoever wears it: each of us works out our own share, from what the others say they wear. The strongest one counts */
  const care = makeCare(V.scene), cured: { x: number; y: number; z: number }[] = [];
  const tend = (dt: number) => {
    cured.length = 0; const packs = [{ x: P.x, y: P.y, z: P.z, aura: gear.aura, round: gear.round }], all = [...(net?.remote ?? [])].flatMap(([uid, r]: [string, any]) => { const o = people.all.get(uid); return o && r.ar !== undefined ? [{ o, r, g: powersOf(wearOf(r.ar), levelOf(r.ar)) }] : []; });
    for (const { o, g } of all) if (g.aura) packs.push({ x: o.x, y: o.y, z: o.z, aura: g.aura, round: g.round }); const much = (p: { x: number; y: number; z: number }) => Math.max(0, ...packs.map((w) => (Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z) < w.round ? w.aura : 0)));
    const mine = much(P); if (mine && life.hp < gear.life) { life.hp += mine * dt; cured.push(P); } for (const { o, r, g } of all) if (r.hp > 0 && r.hp < g.life && much(o)) cured.push(o);
  };
  const live = (dt: number) => {
    const max = gear.life; if (mode !== 'play') return; for (const [a, n] of backs.splice(0)) if (!a.gone) { V.beasts.hit(a, n, P); sound.hit(); } // the crocodile's hide gives some of it back
    if (wing.rest > 0 && (wing.rest -= dt) <= 0) { wing.rest = 0; wing.left = gear.fly; }
    if (life.down > 0) { if ((life.down -= dt) <= 0) { life.down = 0; act = null; life.hp = max; Object.assign(P, { ...HOME, y: floor(HOME.x, HOME.z), vy: 0, air: false, speed: 0, ry: 0 }); view.yaw = 0; cut = true; } } else { life.calm += dt; if (life.calm > LIFE.calm) life.hp += LIFE.heal * gear.heal * dt; tend(dt); }
    life.hp = Math.min(max, life.hp); const n = `${Math.ceil(life.hp)}/${max}`; if (n !== life.seen) { life.seen = n; paintHp(mine5, life.hp, max, true); paintHp(over, life.hp, max); }
    gauge.hidden = !gear.fly; if (gear.fly) { gauge.classList.toggle('rest', wing.rest > 0); gauge.style.setProperty('--fly', (wing.rest > 0 ? 1 - wing.rest / gear.rest : wing.left / gear.fly).toFixed(2)); }
  };
  /** the bars over animals that were hit just now */
  const marks = () => {
    for (const a of V.beasts.list) { let el = bars.get(a); if (a.shown <= 0 || a.gone || mode !== 'play') { if (el) { el.remove(); bars.delete(a); } continue; } if (!el) { el = hpBar(); bars.set(a, el); $('tags').append(el); } paintHp(el, a.hp, BEASTS[a.k].hp); people.pin(el, people.spot(cam, a.x, a.y + a.up + BEASTS[a.k].tall, a.z, 24)); }
  };
  const calls = () => { for (const s of V.beasts.said) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (mode === 'play' && d < 24) sound.animal(s.k, s.why, d / 24); } };
  use.addEventListener('pointerdown', (e) => { e.preventDefault(); using = work(); press(); }); use.addEventListener('click', (e) => { if (!e.detail) press(); });
  for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { using = false; });

  // ---------- lobby ----------
  const enter = () => {
    mem.set('village.name', nameIn.value.trim()); tag.textContent = nameIn.value.trim(); tag.hidden = !tag.textContent;
    nameIn.blur(); setEdit(false); mode = 'play'; document.body.classList.add('play'); title.mesh.visible = false;
    P.ry = spin; spin = spinV = 0; eye = 0; lens(); view.yaw = 0; view.pitch = 0.3; view.dist = back = size.h > size.w ? 8.5 : 6.5; glide(); canvas.focus(); join();
  };
  const toLobby = () => {
    act = null; using = false; life.down = 0; life.hp = gear.life; wing.on = false; wing.rest = 0; wing.left = gear.fly; life.seen = ''; push.x = push.z = 0; panel.close(); part(); if (locked()) document.exitPointerLock(); eye = 0;
    mode = 'lobby'; lens(); document.body.classList.remove('play'); title.mesh.visible = true; keys.clear(); dropStick();
    Object.assign(P, { ...HOME, y: floor(HOME.x, HOME.z), vy: 0, air: false, ry: 0, speed: 0 }); blend = 1;
  };
  const glide = () => { from.p.copy(cam.position); from.q.copy(cam.quaternion); blend = calm.matches ? 1 : 0; };
  const setEdit = (on: boolean) => {
    editing = on; lobby.classList.toggle('editing', on); edit.hidden = !on; if (!on) wardrobe.close(); title.mesh.visible = !on && mode === 'lobby'; spin = spinV = 0;
    if (on) { wardrobe.open(); $('lkBack').focus(); } else if (mode === 'lobby') $('lbLook').focus({ preventScroll: true });
  };
  $('lbForm').addEventListener('submit', (e) => { e.preventDefault(); enter(); });
  $('lbLook').addEventListener('click', () => setEdit(true)); $('lkBack').addEventListener('click', () => setEdit(false));

  // ---------- wardrobe ----------
  const wardrobe = makeWardrobe(renderer, () => look, (l, done) => { look = l; me.set(l); beat.now(); if (done) mem.set('village.look', JSON.stringify(l)); });

  // ---------- input ----------
  const keys = new Set<string>(), joy = { id: -1, x: 0, y: 0, ox: 0, oy: 0 }, drag = { id: -1, x: 0, y: 0, x0: 0, y0: 0, t: 0 };
  const typing = (e: Event) => e.target instanceof HTMLInputElement;
  const hop = () => { if (mode !== 'play' || life.down > 0) return; held1 = true; if (act?.seat || act?.k === 'ground' || act?.k === 'lie') { stop(); return; } if (!P.air) { act = null; P.vy = gear.jump; P.air = true; P.twice = false; sound.jump(); } else if (gear.again && !P.twice) { P.twice = true; P.vy = gear.again + Math.max(0, P.vy) * 0.5; sound.jump(); } };
  /** the jump button, or Space, is down: wings carry me while it is, for as long as they can */
  let held1 = false; const rising = () => held1 && gear.fly > 0 && !panel.open; for (const k of ['pointerup', 'pointercancel', 'blur']) addEventListener(k, () => { if (!keys.has('Space')) held1 = false; });
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape') { if (panel.close()) return; if (editing) setEdit(false); return; }
    if (editing && (e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); wardrobe.undo(); return; }
    if (typing(e) || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'lobby') { if (e.code === 'Enter' && !editing && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLAnchorElement)) enter(); return; }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (!e.repeat) {
      if (wheel.open && wheel.key(e.code)) return;
      if (e.code === 'KeyE') { openPanel(() => store.bag()); return; } if (e.code === 'KeyR') { openPanel(() => wheel.toggle('e')); return; } if (e.code === 'KeyT') { openPanel(() => wheel.toggle('d')); return; }
      if (e.code === 'KeyI') { openPanel(() => settings.toggle()); return; } if (e.code === 'KeyC') { openPanel(() => photo.shoot()); return; }
      if (e.code === 'KeyF') { document.querySelector<HTMLElement>('.w-fs')?.click(); return; }
      if (e.code === 'KeyM') { mic(!net?.micOn); return; }
    }
    const slot = /^(?:Digit|Numpad)([1-5])$/.exec(e.code); if (slot && !e.repeat) { if (panel.open) store.key(+slot[1] - 1); else pick(+slot[1] - 1); return; }
    if (panel.open) return;
    if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat) nextView(); return; }
    if (e.code === 'Enter') { e.preventDefault(); if (!e.repeat) talkTo(); return; }
    if (e.code.startsWith('Shift')) { if (!e.repeat) sit(); return; }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) hop(); }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') held1 = false; }); addEventListener('blur', () => { keys.clear(); held1 = false; });
  const roll0 = { d: 0, t: 0 };
  const dropStick = () => { joy.id = -1; joy.x = joy.y = 0; stick.hidden = true; };
  canvas.addEventListener('pointerdown', (e) => {
    if (document.activeElement instanceof HTMLElement && document.activeElement !== canvas) document.activeElement.blur();
    if (!locked()) canvas.setPointerCapture(e.pointerId); // throws while the mouse is locked, and every click after that was lost
    if (mode === 'play' && e.pointerType !== 'mouse' && joy.id < 0 && e.clientX < size.w * 0.45) { Object.assign(joy, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); stick.hidden = false; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; (stick.firstElementChild as HTMLElement).style.translate = '0 0'; return; }
    if (mode === 'play' && e.pointerType === 'mouse' && e.button === 0 && (at || P.air || sel() === 'sword')) { using = work(); press(); if (panel.open) return; } // held in the air: it starts on landing
    if (mode === 'play' && e.pointerType === 'mouse' && !locked()) lock();
    if (drag.id < 0) Object.assign(drag, { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp });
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
  // a quick tap on the village does what the button says
  canvas.addEventListener('pointerup', (e) => { const tap = e.pointerId === drag.id && e.pointerType !== 'mouse' && e.timeStamp - drag.t < 260 && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 10; up(e); if (tap && (at || sel() === 'sword')) press(); }); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (mode !== 'play') return;
    if (e.ctrlKey || e.altKey) { view.dist = clamp(view.dist * Math.exp(clamp(e.deltaY, -120, 120) * 0.0012), 3, 16); return; } // closer, farther
    if (e.timeStamp - roll0.t > 250) roll0.d = 0; roll0.t = e.timeStamp; roll0.d += e.deltaY * (e.deltaMode === 1 ? 33 : 1); if (Math.abs(roll0.d) >= 50) { pick(own.on + Math.sign(roll0.d)); roll0.d = 0; } // the next slot, like Minecraft
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  jump.addEventListener('pointerdown', (e) => { e.preventDefault(); hop(); }); jump.hidden = $('sit').hidden = !touch; if (touch) document.body.classList.add('touchy');
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { jump.hidden = $('sit').hidden = false; document.body.classList.add('touchy'); } }, { capture: true });

  // ---------- every frame ----------
  const want = new THREE.Vector3(), aim = new THREE.Vector3(), look0 = new THREE.Object3D(), head = new THREE.Vector3(), q = new THREE.Quaternion();
  let flaps = 0;
  const walk = (dt: number) => {
    const on = (...k: string[]) => (k.some((c) => keys.has(c)) ? 1 : 0);
    let mx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + joy.x, mz = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + joy.y;
    if (panel.open || life.down > 0) mx = mz = 0; const m = Math.hypot(mx, mz); if (act) { if (m > 0.2 || (clock - act.at > act.end && !life.down)) { if (swinging()) mining(); stop(); } else { P.speed = 0; if (act.seat) return; } } if (m > 1) { mx /= m; mz /= m; }
    const s = Math.sin(view.yaw), c = Math.cos(view.yaw), dx = mx * c + mz * s, dz = mz * c - mx * s, v = m > 0.08 ? Math.min(1, m) * (wing.on ? 8.5 : afloat() ? gear.swim : gear.walk) : 0, high = lofty();
    const ok = (x: number, z: number) => stand(x, z) - P.y < 0.75 && P.y < headroom(x, P.y, z) + 0.3;
    const step1 = (ux: number, uz: number, step: number) => { for (const [x, z] of [[P.x + ux * step, P.z + uz * step], [P.x + ux * step, P.z], [P.x, P.z + uz * step]]) { const [a, b] = V.walls.push(x, z, high ? P.y : undefined); if (ok(a, b)) { P.x = a; P.z = b; break; } } };
    if (prey && swinging() && !struck && !prey.gone) { const ex = prey.x - P.x, ez = prey.z - P.z, e = Math.hypot(ex, ez) || 1; P.ry = Math.atan2(ex, ez); if (e > BEASTS[prey.k].r + 0.8) step1(ex / e, ez / e, Math.min(5 * dt, e - BEASTS[prey.k].r - 0.7)); } // after it, while I swing
    if (Math.abs(push.x) + Math.abs(push.z) > 0.1) { const e = Math.hypot(push.x, push.z); step1(push.x / e, push.z / e, e * dt); push.x *= Math.exp(-9 * dt); push.z *= Math.exp(-9 * dt); }
    P.speed += (v - P.speed) * damp(14, dt);
    if (v) {
      const d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, step = P.speed * dt, go = Math.atan2(ux, uz); P.ry += Math.atan2(Math.sin(go - P.ry), Math.cos(go - P.ry)) * damp(13, dt);
      step1(ux, uz, step);
    }
    if (eye === 2 || (eye === 1 && !v && !act)) { const go = view.yaw + Math.PI; P.ry += Math.atan2(Math.sin(go - P.ry), Math.cos(go - P.ry)) * (eye === 2 ? 1 : damp(9, dt)); }
    if (v && !P.air && !afloat() && (steps += P.speed * dt) > 1.5) { steps = 0; sound.step(0, Math.hypot(P.x, P.z) < PLAZA); }
    const f = stand(P.x, P.z);
    const lift = P.air && rising() && wing.left > 0 && (wing.on || P.vy < 2.5); if (P.air && rising() && wing.rest > 0 && !wing.on && P.vy < 0) say1(`날개가 쉬고 있어요. ${Math.ceil(wing.rest)}초 남았어요`);
    if (lift) { wing.on = true; if ((wing.left -= dt) <= 0) { wing.left = 0; wing.rest = gear.rest; } P.vy = Math.min(P.y > 36 ? 0 : 5.5, Math.max(P.vy, -1) + 26 * dt); if ((flaps += dt) > 0.56) { flaps = 0; sound.flap(); } } else if (P.air) { P.vy = Math.max(P.vy - 15 * dt, -gear.fall); }
    if (P.air && high && P.vy <= 0) { const u = V.walls.under(P.x, P.y, P.z); if (u) { P.y = Math.max(P.y, u.top); P.vy = 0; const ex = u.x - P.x, ez = u.z - P.z, e = Math.hypot(ex, ez) || 1, q = Math.min(e + 0.01, 5 * dt); P.x += (ex / e) * q; P.z += (ez / e) * q; } } // a roof: I slide down off it
    if (P.air) { P.y += P.vy * dt; const h = headroom(P.x, P.y, P.z); if (P.y > h) { P.y = h; P.vy = Math.min(P.vy, 0); } if (P.y <= f && P.vy < 0) { P.y = f; P.air = false; P.vy = 0; sound.land(); } } else if (P.y - f > 0.5) { P.air = true; P.vy = 0; } else P.y += (f - P.y) * damp(22, dt);
    if (!P.air && wing.on) { if (wing.rest > 0) wing.on = false; else fold(); }
    if (P.y < -60) { Object.assign(P, { ...HOME, y: floor(HOME.x, HOME.z) + 7, vy: 0, air: true, speed: 0 }); view.yaw = 0; view.pitch = 0.3; blend = 1; } // fell off: drop back into the square
  };
  const lobbyCam = (t: number) => {
    const tall = size.h > size.w, k = shift * shift * (3 - 2 * shift), d = (tall ? 8.2 : 6.7) * (1 - k) + (tall ? 3.7 : 3.1) * k, sway = calm.matches ? 0 : Math.sin(t * 0.25) * 0.1, y = P.y;
    want.set(P.x + Math.sin(sway) * d, y + 2.15 - 0.93 * k, P.z + Math.cos(sway) * d); aim.set(P.x, y + (tall ? 1.3 : 1.42) * (1 - k) + (tall ? 1.05 : 1.08) * k, P.z); // dressing up, it comes close to the face
  };
  let falling = false, side1 = 0.7; const SHOULDER = 0.7;
  const playCam = (dt: number) => {
    const low = act?.k === 'lie' ? 0.45 : act?.k === 'ground' ? 1.1 : 1.5, c = Math.cos(view.pitch), side = eye === 1 ? -1 : 1, dx = Math.sin(view.yaw) * c * side, dy = Math.sin(view.pitch), dz = Math.cos(view.yaw) * c * side; aim.set(P.x, P.y + low, P.z);
    if (eye === 0) { let off = SHOULDER; const rx = Math.cos(view.yaw), rz = -Math.sin(view.yaw); while (off > 0 && V.walls.inside(P.x + rx * off, aim.y, P.z + rz * off, 0.3)) off -= 0.15; side1 += (Math.max(0, off) - side1) * (cut ? 1 : damp(8, dt)); aim.x += rx * side1; aim.z += rz * side1; } // over my shoulder, so that I do not stand in front of the cross
    if (eye === 2 && !(P.air && P.y < -1.5)) { const b = calm.matches ? 0 : Math.sin(clock * 11) * 0.02 * Math.min(1, P.speed / 4); want.set(P.x, P.y + (act?.k === 'lie' ? 0.5 : act?.k === 'ground' ? 1.14 : 1.24) + b, P.z); aim.set(want.x - dx, want.y - dy, want.z - dz); falling = false; return; }
    let d = 0.6; for (; d < view.dist; d += 0.25) if (V.walls.inside(aim.x + dx * d, aim.y + dy * d, aim.z + dz * d, 0.3)) break;
    d = Math.max(1, Math.min(d, view.dist)); if (cut) { back = d; cut = false; } back += (d - back) * damp(d < back ? 16 : 4, dt); d = back; want.set(aim.x + dx * d, aim.y + dy * d, aim.z + dz * d); if (edge(want.x, want.z) < 1) want.y = Math.max(want.y, ground(want.x, want.z) + 0.35);
    if (P.air && P.y < -1.5 && own.worn !== 'pigeon') { // over the edge: swing out and look back at the cliff as you drop past it
      if (!falling) { falling = true; glide(); } const k = 1 + 11 / (Math.hypot(P.x, P.z) || 1); want.set(P.x * k, P.y + 5, P.z * k); aim.y = P.y + 2;
    } else falling = false;
  };
  let rollT = 0;
  const frame = (t: number, dt: number) => {
    clock = t; suit();
    if (mode === 'play') walk(dt); else if (drag.id < 0) { spin += spinV * dt; spinV *= Math.exp(-3 * dt); if (Math.abs(spinV) < 0.3) { spin = Math.atan2(Math.sin(spin), Math.cos(spin)); spin *= Math.exp(-1.2 * dt); } }
    me.root.position.set(P.x, P.y, P.z); me.root.rotation.y = mode === 'play' ? P.ry : spin; me.swim(mode === 'play' && afloat()); me.pose(t, mode === 'play' ? P.speed : 0, P.air, dt, act?.k, act ? t - act.at : 0); me.blink(t); me.talk(net?.level ?? 0, dt); if (mode === 'play' && eye === 2 && !falling) me.inside(view.pitch);
    if (act?.k === 'clap') { const n = Math.floor((t - act.at) / 0.26); if (n !== claps) { claps = n; sound.clap(); } }
    V.update(t, dt, P); me.armor(mode === 'play' ? coat() : 0); V.beasts.update(t, dt, { x: P.x, y: P.y, z: P.z, safe: mode !== 'play' || panel.open || life.down > 0 }, (n, a) => wound(n, a), (g, n) => gain(g, n, 'animal')); calls(); cured.length = 0; live(dt); care(t, view.yaw, cured); if (mode === 'play') mining(); look1(); for (const [i, c] of crew.entries()) { const u = (t + i * 3) % 7; c.p.pose(t + i, 0, false, dt, near(c) < 7 && u < 2.4 && mode === 'play' ? 'hello' : null, u); c.p.blink(t + 1.7 + i); }
    if (mode === 'play') { playCam(dt); sight.o.copy(want); sight.d.subVectors(aim, want).normalize(); V.woods.veil(cam.position, head.set(P.x, P.y + 1.1, P.z)); } else lobbyCam(t);
    look0.position.copy(want); look0.up.set(0, 1, 0); q.setFromRotationMatrix(new THREE.Matrix4().lookAt(want, aim, look0.up));
    if (blend < 1) { blend = Math.min(1, blend + dt / 0.9); const k = blend * blend * (3 - 2 * blend); cam.position.lerpVectors(from.p, want, k); cam.quaternion.slerpQuaternions(from.q, q, k); } else { cam.position.copy(want); cam.quaternion.copy(q); }
    // while dressing up, the character moves out from under the panel
    shift += ((editing ? 1 : 0) - shift) * (calm.matches ? 1 : damp(9, dt));
    if (shift > 0.002) { const tall = size.h > size.w; cam.setViewOffset(size.w, size.h, tall ? 0 : size.w * 0.21 * shift, tall ? size.h * 0.26 * shift : 0, size.w, size.h); } else if (cam.view?.enabled) cam.clearViewOffset();
    if (title.mesh.visible) { title.mesh.rotation.set(calm.matches ? 0 : Math.sin(t * 0.8) * 0.02, calm.matches ? 0 : Math.sin(t * 0.55) * 0.07, 0); }
    if (net) { cam.updateMatrixWorld(); people.update(net, t, dt, cam, P); net.mixAudio(P.x, P.z); if (t > rollT) { rollT = t + 0.5; roll(); } }
    for (const c of crew) people.pin(c.tag, mode === 'play' && prefs.tags && (cam.position.x - c.x) * Math.sin(c.ry) + (cam.position.z - c.z) * Math.cos(c.ry) > 0 ? people.spot(cam, c.x, c.y + 1.7, c.z, 24) : null); guide.update(t, mode === 'play', view.yaw);
    shade.follow(P.x, P.z, mode === 'lobby'); if (+V.woods.changed | +V.turf.changed | +V.farm.changed) shade.redraw(); renderer.render(V.scene, cam);
    if (mode === 'play') { map(P, view.yaw, people.all.values(), guide.spot); people.bubbles(cam, (u) => { const o = u === S.store?.me.uid ? (eye === 2 ? null : P) : people.all.get(u); return o ? { x: o.x, y: o.y + (o === P ? 1.83 : 1.66), z: o.z } : null; }); }
    marks(); over.hidden = mode !== 'play' || eye === 2; if (mode === 'play') {
      tag.style.visibility = eye === 2 || !prefs.tags ? 'hidden' : ''; tag.classList.toggle('loud', (net?.level ?? 0) > 0.12);
      head.set(P.x, P.y + (act?.k === 'lie' ? 1.1 : afloat() && P.speed > 1 ? 1.25 : 1.83), P.z).project(cam); const x = ((head.x + 1) / 2) * size.w, y = ((1 - head.y) / 2) * size.h; over.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; tag.style.transform = `translate(${x}px, ${y - 19}px) translate(-50%, -100%)`;
    }
  };
  resize();
  let last = performance.now(), drawn = 0, since = last;
  renderer.setAnimationLoop((now: number) => {
    // the lobby hardly moves: 30 is plenty until you turn the character (unless the limit is off)
    if (!beat.due(now, mode === 'lobby' && prefs.fps && drag.id < 0 && Math.abs(spinV) < 0.3 ? 30 : prefs.fps)) return;
    drawn++; if (now - since > 1000) { if (prefs.perf) $('perf').textContent = `${Math.round((drawn * 1000) / (now - since))} fps · 화면 갱신 ${Math.round(beat.hz)} Hz · ${canvas.width}×${canvas.height} · 삼각형 ${Math.round(renderer.info.render.triangles / 1000)}k`; drawn = 0; since = now; }
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; frame(now / 1000, dt); if (document.body.classList.contains('boot')) document.body.classList.remove('boot'); });
  document.fonts?.ready.then(resize);
  if (new URLSearchParams(location.search).has('enter')) { enter(); blend = 1; }
  try { const b = JSON.parse(sessionStorage.getItem('village.back') ?? 'null'); sessionStorage.removeItem('village.back'); if (b && Date.now() - b.at < 30000 && canStand(b.x, b.z)) { enter(); Object.assign(P, { x: b.x, z: b.z, y: floor(b.x, b.z), ry: b.ry }); view.yaw = b.yaw; blend = 1; } } catch { /* private window */ }
  (window as unknown as Record<string, unknown>).village = { P, view, me, enter, toLobby, setEdit, renderer, people, doAct, sit, nextView, get act() { return act; }, get eye() { return eye; }, get net() { return net; }, get safety() { return S.store?.safety; }, get mode() { return mode; }, own, ground: floor, press, get at() { return at; }, get what() { return what; }, get can() { return can; }, outline,
    /** turn the view until the cross rests on this point */
    aimAt(x: number, y: number, z: number) { for (let i = 0; i < 12; i++) { const k = eye === 0 ? SHOULDER : 0, dx = x - P.x - Math.cos(view.yaw) * k, dz = z - P.z + Math.sin(view.yaw) * k; view.yaw = Math.atan2(-dx, -dz); view.pitch = clamp(Math.atan2(P.y + (eye === 2 ? 1.24 : 1.5) - y, Math.hypot(dx, dz)), -1.2, 1.25); } P.ry = Math.atan2(x - P.x, z - P.z); }, mine: V.mine, woods: V.woods, turf: V.turf, farm: V.farm, beasts: V.beasts, life, wing, wound, get gear() { return gear; }, guide, crew, pick, store, cam, sun: V.sun, shade, beat, get look() { return look; } };
}

canvas.tabIndex = -1;
// let the loading screen paint first: building the island takes a moment
requestAnimationFrame(() => setTimeout(() => {
  try { start(); } catch (e) { console.error(e); const p = document.createElement('p'); p.textContent = '3D 화면을 열 수 없어요. 브라우저의 하드웨어 가속을 켜 주세요.'; $('load').replaceChildren(p); }
}));
