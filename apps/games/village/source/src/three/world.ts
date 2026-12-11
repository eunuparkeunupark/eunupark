// The 3D world: the village map and the 3×3 work-yard inside a generator building.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { grassField } from './grass';
import { BUILDINGS, ITEMS, OUT_CAP, fmtNum, type BuildingType, type ItemId } from '../core/data';
import { findBuilding, outTotal, workerPhase } from '../core/rules';
import { makeFolk, stride } from './folk';
import { itemImg } from './icons3d';
import type { Building, GameState } from '../core/state';
import { ball, box, cyl, group, itemMesh, mat, rng, shadowy } from './kit';
import { animateBuilding, buildingModel, groundTop, workedItems } from './models';
import { tufts, wind } from './sway';
import { mbox, tmat } from './tex';
import { cropPatch, orePile, swayField } from './crops';
void tufts;
import { makeWorker, poseWorker, type Worker } from './worker';

export const STAGE_W = 1920, STAGE_H = 1080;
const STEP = 1.0; // tiles sit edge to edge
/** world position of tile idx on an n×n land (centered on the origin) */
export const tilePos = (idx: number, cols: number, rows: number) => new THREE.Vector3(((idx % cols) - (cols - 1) / 2) * STEP, 0, (Math.floor(idx / cols) - (rows - 1) / 2) * STEP);
/** world position of a (fractional) col/row */
export const cellPos3 = (c: number, r: number, cols: number, rows: number) => new THREE.Vector3((c - (cols - 1) / 2) * STEP, 0, (r - (rows - 1) / 2) * STEP);

export type Pick = { kind: 'tile'; idx: number } | { kind: 'plot'; k: number } | { kind: 'center' } | null;
export interface Highlights {
  selSlot: number; picker: number; drag: { from: number; over: number } | null;
  walkTo: number; // tile me is walking to (-1 none)
  placing: boolean; // realty contract: highlight empty tiles
  hint: string; // bubble over me ('' none)
}

const KIND_BAND = { place: '#F6B26B', other: '#FFD966', gen: '#FFFFFF' } as const;
const SKY = '#9FC5E8';

// ---------- renderer ----------
export function createWorld(parent: HTMLElement, getState: () => GameState) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.setSize(STAGE_W, STAGE_H);
  renderer.domElement.id = 'gl';
  parent.prepend(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(34, STAGE_W / STAGE_H, 1, 90);

  // image-based light: soft reflections on metal, glass, water and the glossy grass tips
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  function lights(scene: THREE.Scene, span: number) {
    scene.environment = envTex;
    scene.add(new THREE.HemisphereLight('#E4F0FF', '#3E5A2E', 0.95));
    const sun = new THREE.DirectionalLight('#FFE6BE', 3.4);
    sun.position.set(-7, 10, 8);
    sun.castShadow = true;
    const sm = navigator.maxTouchPoints > 0 ? 2048 : 4096; sun.shadow.mapSize.set(sm, sm);
    const c = sun.shadow.camera;
    c.left = -span; c.right = span; c.top = span; c.bottom = -span; c.near = 1; c.far = 40;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
    scene.add(sun);
    return sun;
  }

  // vertical sky gradient (zenith blue → hazy horizon)
  const skyTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const x = c.getContext('2d')!, g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#4F8FD0'); g.addColorStop(0.55, '#9CC8EA'); g.addColorStop(1, '#DCEBF2');
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const HAZE = '#C6DDEA';
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, flatShading: true, emissive: '#DDE8F2', emissiveIntensity: 0.35 });
  const leaf = ['#3E8E3E', '#4C9F45', '#5AAE4C', '#367F3B'];

  function tree(r: () => number) {
    if (r() < 0.35) { // pine
      const t = group(cyl(0.04, 0.06, 0.25, '#5A3B22', [0, 0, 0], 6));
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(0.34 - i * 0.08, 0.42, 7), mat(i % 2 ? '#2F7A3E' : '#28703A'));
        c.position.y = 0.38 + i * 0.24; c.rotation.y = r() * 3; t.add(shadowy(c));
      }
      return t;
    }
    const col = leaf[Math.floor(r() * leaf.length)];
    const t = group(cyl(0.05, 0.08, 0.4, '#6B4A2B', [0, 0, 0], 6));
    for (let i = 0; i < 3 + Math.floor(r() * 2); i++) {
      const a = r() * 6.28, d = i ? 0.14 + r() * 0.08 : 0;
      t.add(ball(0.22 + r() * 0.12, i ? col : leaf[(leaf.indexOf(col) + 1) % leaf.length], [Math.cos(a) * d, 0.55 + r() * 0.2 + (i ? 0 : 0.1), Math.sin(a) * d], 1, [1, 0.9, 1]));
    }
    return t;
  }

  function scenery(scene: THREE.Scene, seed: number, clearR: number, k = 1) {
    scene.background = skyTex;
    scene.fog = new THREE.Fog(HAZE, 13.5 * k, 22 * k);
    const root = new THREE.Group(); scene.add(root);
    scene = root as unknown as THREE.Scene;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), tmat('meadow', 60, 60));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.36; ground.receiveShadow = true;
    scene.add(ground);
    const r = rng(seed);
    // a skirt of real blades round the land, thinning into the textured meadow
    const lawn = grassField(30 * k, 18 * k, Math.round(14000 * k), seed + 3, 0.09, (x, z) => {
      const inside = Math.abs(x) < clearR * 1.02 && Math.abs(z + 0.1) < clearR * 0.98;
      const far = Math.hypot(x / (1.45 * k), (z + 1) / (0.9 * k));
      return !inside && r() < Math.max(0.08, 1.15 - far / 9);
    });
    lawn.position.y = -0.36; scene.add(lawn);
    // distant hills, two layers
    for (let i = 0; i < 16; i++) {
      const far = i % 2;
      const h = ball((2.5 + r() * 3) * k, far ? '#5E9E6A' : '#3F8F4A', [((i - 8) * 4.2 + r() * 2) * k, -1.2, (far ? -13 : -9 - r() * 3) * k], 1, [1.5, 0.55 + r() * 0.35, 1]);
      h.castShadow = false; scene.add(h);
    }
    // trees, bushes, rocks and flowers around the play area
    for (let i = 0; i < 80; i++) {
      const a = r() * Math.PI * 2, d = clearR + 0.5 + r() * 6;
      const x = Math.cos(a) * d * 1.45, z = Math.sin(a) * d * 0.9 - 1;
      if (z > 6 * k || (z > clearR * 0.55 && Math.abs(x) < clearR * 1.35)) continue; // keep the front edge of the land clear
      const t = tree(r); t.position.set(x, -0.36, z); t.scale.setScalar(0.7 + r() * 0.7); t.rotation.y = r() * 6;
      scene.add(t);
    }
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, d = clearR + 0.2 + r() * 3.2;
      const x = Math.cos(a) * d * 1.45, z = Math.sin(a) * d * 0.9 - 0.5;
      if (z > 5.5 * k) continue;
      const kind = r();
      if (kind < 0.35) scene.add(ball(0.12 + r() * 0.12, leaf[Math.floor(r() * 4)], [x, -0.3, z], 1, [1.3, 0.8, 1.1]));
      else if (kind < 0.5) scene.add(ball(0.06 + r() * 0.1, r() > 0.5 ? '#9A9690' : '#B5B0A8', [x, -0.33, z], 0, [1.3, 0.7, 1]));
      else {
        const c = ['#FFFFFF', '#FFD84A', '#FF7BA6', '#B98BFF', '#FF8A3D'][Math.floor(r() * 5)];
        for (let j = 0; j < 4; j++) {
          const fx = x + (r() - 0.5) * 0.3, fz = z + (r() - 0.5) * 0.3;
          const stem = box(0.012, 0.09, 0.012, '#3F8A3A', [fx, -0.36, fz]); stem.castShadow = false;
          const fl = ball(0.028, c, [fx, -0.26, fz], 0); fl.castShadow = false;
          scene.add(stem, fl);
        }
      }
    }
    // soft low-poly clouds that drift
    const clouds = new THREE.Group(); clouds.name = 'clouds';
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4 + Math.floor(r() * 3); j++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5 + r() * 0.45, 1), cloudMat);
        b.position.set((j - 2.5) * 0.55 + r() * 0.2, r() * 0.25, (r() - 0.5) * 0.4); b.scale.set(1, 0.62, 0.8);
        c.add(b);
      }
      c.position.set(((i / 7) * 34 - 17) * k, (1.6 + r() * 1.2) * k, (-7.5 - r() * 4) * k);
      c.scale.setScalar((0.9 + r() * 0.8) * k);
      c.userData.v = 0.15 + r() * 0.2; c.userData.span = 36 * k;
      clouds.add(c);
    }
    scene.add(clouds);
    return root;
  }
  function driftClouds(root: THREE.Object3D | null, dt: number) {
    const cl = root?.getObjectByName('clouds');
    if (cl) for (const c of cl.children) { c.position.x += c.userData.v * dt; if (c.position.x > c.userData.span / 2) c.position.x -= c.userData.span; }
  }

  // ---------- camera state ----------
  let mode: 'map' | 'yard' = 'map';
  let openId: number | null = null;
  let camT = 1; // 0→1 intro of current view
  const MAP_CAM = { pos: new THREE.Vector3(0, 7.4, 9.6), look: new THREE.Vector3(0, -0.3, -0.05) };
  const YARD_CAM = { pos: new THREE.Vector3(0, 10.6, 12.4), look: new THREE.Vector3(0, -0.4, 0.1) };
  let from = { pos: MAP_CAM.pos.clone(), look: MAP_CAM.look.clone() };
  const look = new THREE.Vector3();

  // =====================================================================
  // village map
  // =====================================================================
  const map = new THREE.Scene();
  const mapSun = lights(map, 9);
  let mapScenery: THREE.Object3D | null = null;
  const tileHits: THREE.Mesh[] = [];
  interface TileObj { key: string; top: THREE.Object3D; model: THREE.Object3D | null; band: THREE.Object3D | null; rise: number; base: THREE.Mesh; mark: THREE.Object3D }
  let tiles: TileObj[] = [];
  let cols = 0, rows = 0; // land size the tiles were built for
  const selRing = ring(0.98, 0.05, '#FFE14D'); selRing.visible = false; map.add(selRing);
  const hoverRing = ring(0.96, 0.03, '#FFFFFF'); hoverRing.visible = false; map.add(hoverRing);
  (hoverRing.children[0] as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.5 });
  hoverRing.children.forEach((c) => ((c as THREE.Mesh).material = (hoverRing.children[0] as THREE.Mesh).material));
  const placeMat = new THREE.MeshBasicMaterial({ color: '#B6F27A', transparent: true, opacity: 0.85 });

  // me: the design's white character, with a yellow ring so it's easy to spot
  const me = makeFolk();
  me.root.scale.setScalar(0.6);
  const meRing = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.2, 28), new THREE.MeshBasicMaterial({ color: '#FFD966', transparent: true, opacity: 0.9 }));
  meRing.rotation.x = -Math.PI / 2; meRing.position.y = 0.012;
  const meG = group(me.root, meRing);
  map.add(meG);
  const meLast = new THREE.Vector3(); let meFace = 0, meWalk = 0, meMoving = 0;
  // where I'm walking to
  const goal = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.15, 24), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.85 }));
  goal.rotation.x = -Math.PI / 2; goal.visible = false; map.add(goal);

  function ring(size: number, w: number, color: string) {
    const m = new THREE.MeshBasicMaterial({ color });
    const g = new THREE.Group();
    const h = size / 2;
    for (const [x, z, sx, sz] of [[0, -h, size + w, w], [0, h, size + w, w], [-h, 0, w, size], [h, 0, w, size]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.02, sz), m); b.position.set(x, 0, z); g.add(b);
    }
    return g;
  }

  /** (re)build the land for an n×n map: tile bases, scenery, camera, shadow box */
  const dirtM = tmat('dirt', 1, 1), grassTop = tmat('grass', 1, 1);
  function buildLand(nc: number, nr: number) {
    for (const o of tiles) { map.remove(o.base, o.top, o.mark); if (o.model) map.remove(o.model); if (o.band) map.remove(o.band); }
    tiles = []; tileHits.length = 0;
    cols = nc; rows = nr;
    for (let idx = 0; idx < nc * nr; idx++) {
      const p = tilePos(idx, nc, nr);
      const base = mbox(1, 0.3, 1, [dirtM, dirtM, grassTop, dirtM, dirtM, dirtM], [p.x, -0.34, p.z]);
      base.userData.idx = idx;
      map.add(base); tileHits.push(base);
      const mark = ring(0.8, 0.05, '#B6F27A'); mark.children.forEach((c) => ((c as THREE.Mesh).material = placeMat));
      mark.position.set(p.x, 0.02, p.z); mark.visible = false; map.add(mark);
      tiles.push({ key: '', top: new THREE.Group(), model: null, band: null, rise: 0, base, mark });
    }
    if (mapScenery) map.remove(mapScenery);
    const k = Math.max(nc, nr * 0.95) / 6;
    mapScenery = scenery(map, 11, Math.max(nc, nr) * 0.73, k);
    const c = mapSun.shadow.camera, span = 9 * k;
    c.left = -span; c.right = span; c.top = span; c.bottom = -span; c.far = 40 * k; c.updateProjectionMatrix();
    mapSun.position.set(-6 * k, 12 * k, 7 * k);
    MAP_CAM.pos.set(0, 7.4 * k, 9.6 * k); MAP_CAM.look.set(0, -0.3, -0.05 * k);
  }

  function syncMap(s: GameState, now: number) {
    if (s.cols !== cols || s.rows !== rows) {
      const grow = cols > 0;
      buildLand(s.cols, s.rows);
      if (grow) { from = { pos: camera.position.clone(), look: look.clone() }; camT = 0; }
    }
    s.tiles.forEach((b, idx) => {
      const o = tiles[idx];
      const key = b ? `${b.type}#${b.id}#${workedItems(b).join(',')}` : 'empty';
      if (o.key === key) return;
      const fresh = o.key !== '' && b && o.key.split('#')[1] !== String(b.id); // built while playing → rise animation
      o.key = key;
      const p = tilePos(idx, cols, rows);
      map.remove(o.top);
      o.top = groundTop(b ? b.type : 'empty', idx * 7 + 1); o.top.position.copy(p); map.add(o.top);
      if (o.model) map.remove(o.model);
      if (o.band) map.remove(o.band);
      o.model = null; o.band = null;
      if (b) {
        o.model = buildingModel(b.type, idx * 13 + 5, b); o.model.position.copy(p); map.add(o.model);
        o.band = ring(0.95, 0.03, KIND_BAND[BUILDINGS[b.type].kind]); o.band.position.set(p.x, -0.012, p.z); map.add(o.band);
        o.rise = fresh ? now : 0;
      }
    });
  }

  // =====================================================================
  // interior: 3×3 work yard
  // =====================================================================
  const yard = new THREE.Scene();
  lights(yard, 7);
  const yardScenery = scenery(yard, 23, 5.3);
  yard.fog = new THREE.Fog(HAZE, 19, 30); // the yard camera sits farther back than the map's
  const P = 2.5, YSTEP = 2.8;
  const BORDER = [0, 1, 2, 3, 5, 6, 7, 8];
  const cellPos = (ci: number) => new THREE.Vector3(((ci % 3) - 1) * YSTEP, 0, (Math.floor(ci / 3) - 1) * YSTEP);
  const yardBase = box(3 * YSTEP + 0.5, 0.3, 3 * YSTEP + 0.5, '#7A5A3A', [0, -0.36, 0]);
  yard.add(yardBase);
  const fence = new THREE.Group();
  {
    const h = (3 * YSTEP + 0.5) / 2;
    for (let i = -h; i <= h + 0.01; i += 0.62) for (const [x, z] of [[i, -h], [i, h], [-h, i], [h, i]]) fence.add(box(0.06, 0.3, 0.06, '#C9A06B', [x, -0.06, z]));
    for (const [x, z, sx, sz] of [[0, -h, 2 * h, 0.04], [0, h, 2 * h, 0.04], [-h, 0, 0.04, 2 * h], [h, 0, 0.04, 2 * h]]) fence.add(box(sx, 0.04, sz, '#B88D58', [x, 0.12, z]));
    yard.add(fence);
  }
  const plotHits: THREE.Mesh[] = [];
  for (let ci = 0; ci < 9; ci++) {
    const p = cellPos(ci);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(P, 0.6, P), new THREE.MeshBasicMaterial());
    hit.position.set(p.x, 0.2, p.z); hit.visible = false;
    hit.userData = ci === 4 ? { center: true } : { k: BORDER.indexOf(ci) };
    yard.add(hit); plotHits.push(hit);
  }
  const mat4 = group(
    box(P, 0.08, P, '#6FA3D2', [0, -0.08, 0]),
    box(P - 0.24, 0.02, P - 0.24, '#9FC5E8', [0, 0, 0]),
  );
  yard.add(mat4);
  const pile = new THREE.Group(); yard.add(pile);
  const yardSel = ring(P + 0.16, 0.08, '#2F6FD0'); yardSel.visible = false; yard.add(yardSel);
  const yardHover = ring(P + 0.1, 0.05, '#FFFFFF'); yardHover.visible = false; yard.add(yardHover);

  interface PlotObj { key: string; g: THREE.Object3D; workers: Worker[]; digs: THREE.Vector3[]; drops: THREE.Vector3[] }
  const plots: PlotObj[] = BORDER.map(() => ({ key: '', g: new THREE.Group(), workers: [], digs: [], drops: [] }));
  let yardFor = -1, pileKey = '';

  function plotModel(item: ItemId | null, seed: number): THREE.Object3D {
    const r = rng(seed);
    const g = new THREE.Group();
    const slab = (c: string) => { const s = box(P, 0.14, P, c, [0, -0.14, 0]); s.castShadow = false; g.add(s); };
    switch (item) {
      case null: {
        slab('#E7E7E7');
        g.add(box(0.7, 0.03, 0.16, '#C4C4C4', [0, 0, 0]), box(0.16, 0.03, 0.7, '#C4C4C4', [0, 0, 0]));
        break;
      }
      case 'gear': {
        slab('#B7B7B7');
        g.add(box(P - 0.4, 0.06, 0.5, '#3D4650', [0, 0.12, 0]), box(0.08, 0.14, 0.5, '#606B76', [-1, 0, 0]), box(0.08, 0.14, 0.5, '#606B76', [1, 0, 0]));
        for (let i = 0; i < 4; i++) { const m = itemMesh('gear', 1.2); m.position.set(-0.75 + i * 0.5, 0.18, 0); g.add(m); }
        for (const z of [-0.8, 0.8]) g.add(box(0.7, 0.3, 0.35, '#8B6A44', [0.3, 0, z]), box(0.12, 0.18, 0.12, '#5E6E7C', [0.25, 0.3, z]));
        break;
      }
      default: {
        if (BUILDINGS.farm.works!.some((w) => w.item === item)) { // a field of real plants
          slab(item === 'rice' ? '#6A5A3A' : item === 'apple' ? '#427A2A' : '#90551D');
          const big = item === 'apple', round = item === 'pumpkin' || item === 'cabbage', tall = item === 'corn' || item === 'sugarcane';
          const f = cropPatch(item, P - 0.2, P - 0.2, big ? 2 : round ? 3 : 4, big ? 2 : round ? 3 : 6, big ? 2.3 : round ? 2.1 : tall ? 1.1 : 1.35, seed);
          if (big) g.add(tufts(P - 0.2, 40, seed, '#5DA040'));
          g.add(f);
        } else { // a mining site: one big heap and a few loose lumps
          const ground: Partial<Record<ItemId, string>> = { sand: '#D9C08A', gravel: '#8A8680', clay: '#9A5A38', limestone: '#C9C2AE', coal: '#3A3A3E', oil: '#5A5048', copper: '#6A625A', gold: '#6E6658', ore: '#55535A', stone: '#8A8680' };
          slab(ground[item] ?? '#8A8680');
          const h = orePile(item, item === 'oil' ? 2.2 : 1.9, seed); h.position.set(item === 'oil' ? 0 : -0.2, 0, item === 'oil' ? 0 : -0.1); g.add(h);
          if (item !== 'oil') for (let i = 0; i < 3; i++) { const q = orePile(item, 0.55, seed + i + 1); q.position.set(0.7 - i * 0.2, 0, 0.75 - (i % 2) * 0.4); g.add(q); }
        }
      }
    }
    return g;
  }

  function syncYard(b: Building) {
    if (yardFor !== b.id) {
      yardFor = b.id;
      for (const pl of plots) { yard.remove(pl.g); for (const w of pl.workers) yard.remove(w.root); pl.key = ''; pl.workers = []; }
      pileKey = '';
    }
    const hat = b.type === 'farm' ? 'straw' : 'hard';
    b.slots!.forEach((slot, k) => {
      const pl = plots[k];
      const key = slot ? `${slot.item}x${slot.workers}` : 'none';
      if (pl.key === key) return;
      pl.key = key;
      yard.remove(pl.g); for (const w of pl.workers) yard.remove(w.root);
      const c = cellPos(BORDER[k]);
      pl.g = plotModel(slot?.item ?? null, b.id * 31 + k); pl.g.position.copy(c); yard.add(pl.g);
      pl.workers = []; pl.digs = []; pl.drops = [];
      if (!slot) return;
      const dir = c.clone().normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      for (let i = 0; i < slot.workers; i++) {
        const w = makeWorker(hat);
        yard.add(w.root); pl.workers.push(w);
        const gx = i % 2 ? 0.45 : -0.45, gz = i < 2 ? -0.45 : 0.45;
        pl.digs.push(new THREE.Vector3(c.x + gx, 0.02, c.z + gz));
        const spread = ((i + 0.5) / slot.workers - 0.5) * 1.3;
        pl.drops.push(dir.clone().multiplyScalar(P / 2 - 0.3).add(side.clone().multiplyScalar(spread)).setY(0.02));
      }
    });
    // the pile on the blue mat
    const out = Object.entries(b.out ?? {}).filter(([, n]) => (n ?? 0) > 0) as [ItemId, number][];
    const pk = out.map(([i, n]) => `${i}${Math.min(n, 30)}`).join(',');
    if (pk !== pileKey) {
      pileKey = pk;
      pile.clear();
      let j = 0;
      out.forEach(([item, n], gi) => {
        const a0 = (gi / Math.max(1, out.length)) * Math.PI * 2 + 0.6;
        const cx = out.length > 1 ? Math.cos(a0) * 0.55 : 0, cz = out.length > 1 ? Math.sin(a0) * 0.55 : 0;
        for (let i = 0; i < Math.min(n, 30); i++, j++) {
          const layer = Math.floor(Math.sqrt(i));
          const a = i * 2.4;
          const rr = Math.max(0, 0.34 - layer * 0.08) * ((i % 5) / 5 + 0.4);
          const m = itemMesh(item, 1.25);
          m.position.set(cx + Math.cos(a) * rr, layer * 0.11, cz + Math.sin(a) * rr);
          m.rotation.set(0, a, (i % 3 - 1) * 0.5);
          pile.add(m);
        }
      });
    }
  }

  // =====================================================================
  // camera + frame
  // =====================================================================

  function enter(b: Building, idx: number) {
    mode = 'yard'; openId = b.id; camT = 0;
    const p = tilePos(idx, cols, rows);
    from = { pos: new THREE.Vector3(p.x * 2, 4.5, p.z * 2 + 4), look: new THREE.Vector3(p.x, 0, p.z) };
    syncYard(b);
  }
  function exit(idx: number) {
    if (mode !== 'yard') return;
    mode = 'map'; openId = null; camT = 0;
    const p = tilePos(idx, cols, rows);
    from = { pos: new THREE.Vector3(p.x, 3.2, p.z + 3.2), look: new THREE.Vector3(p.x, 0, p.z) };
  }

  const hl: Highlights = { selSlot: -1, picker: -1, drag: null, walkTo: -1, placing: false, hint: '' };
  let hover: Pick = null;
  const clock = new THREE.Clock();

  function frame() {
    const dt = Math.min(0.1, clock.getDelta());
    const t = clock.elapsedTime;
    wind.value = t;
    const s = getState();
    camT = Math.min(1, camT + dt / 0.7);
    const e = 1 - Math.pow(1 - camT, 3);
    const to = mode === 'map' ? MAP_CAM : YARD_CAM;
    camera.position.lerpVectors(from.pos, to.pos, e);
    look.lerpVectors(from.look, to.look, e);
    camera.lookAt(look);

    if (mode === 'map') {
      syncMap(s, t);
      driftClouds(mapScenery, dt);
      tiles.forEach((o, idx) => {
        const p = tilePos(idx, cols, rows);
        o.base.position.y = -0.34 + 0.15;
        o.mark.visible = hl.placing && !s.tiles[idx];
        if (o.mark.visible) o.mark.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
        if (!o.model) return;
        animateBuilding(o.model, t);
        if (o.rise) {
          const k = Math.min(1, (t - o.rise) / 0.55);
          const back = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
          o.model.scale.set(1, Math.max(0.01, back), 1);
          if (k >= 1) { o.rise = 0; o.model.scale.set(1, 1, 1); }
        }
        o.model.position.set(p.x, 0, p.z);
        if (o.band) o.band.visible = true;
        if (hl.drag?.from === idx) { // picked up: float over the tile under the finger
          const q = tilePos(hl.drag.over, cols, rows);
          o.model.position.set(q.x, 0.4 + Math.sin(t * 6) * 0.04, q.z);
          o.model.rotation.z = Math.sin(t * 4) * 0.04;
          if (o.band) o.band.visible = false;
        } else o.model.rotation.z = 0;
      });
      selRing.visible = !!hl.drag;
      if (hl.drag) { selRing.position.copy(tilePos(hl.drag.over, cols, rows)); selRing.position.y = 0.02; }
      hoverRing.visible = !hl.drag && hover?.kind === 'tile';
      if (hover?.kind === 'tile') { hoverRing.position.copy(tilePos(hover.idx, cols, rows)); hoverRing.position.y = 0.015; }
      // me
      const mp = cellPos3(s.me.x, s.me.z, cols, rows);
      const d = mp.clone().sub(meLast); d.y = 0;
      const sp = d.length() / Math.max(dt, 1e-3);
      meMoving = sp > 0.2 ? 0.12 : Math.max(0, meMoving - dt); // keep the stride a moment so it doesn't flicker
      if (d.lengthSq() > 1e-7) meFace = Math.atan2(d.x, d.z);
      meWalk += dt * 13;
      meLast.copy(mp);
      meG.position.copy(mp);
      let dr = meFace - me.root.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      me.root.rotation.y += dr * Math.min(1, dt * 14);
      stride(me, meWalk, meMoving > 0, t);
      meRing.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
      goal.visible = hl.walkTo >= 0;
      if (goal.visible) { goal.position.copy(tilePos(hl.walkTo, cols, rows)).setY(0.02); goal.scale.setScalar(1 + Math.sin(t * 8) * 0.12); }
      renderer.render(map, camera);
    } else {
      driftClouds(yardScenery, dt);
      for (const pl of plots) { swayField(pl.g, t); const pj = pl.g.getObjectByName('pumpbeam'); if (pj) pj.rotation.z = Math.sin(t * 1.6) * 0.3; }
      const f = openId == null ? null : findBuilding(s, openId);
      if (f?.b.slots) {
        syncYard(f.b);
        f.b.slots.forEach((slot, k) => {
          if (!slot) return;
          plots[k].workers.forEach((w, i) => poseWorker(w, workerPhase(slot, i), plots[k].drops[i], plots[k].digs[i], slot.item, t));
        });
        const selK = hl.picker >= 0 ? hl.picker : hl.selSlot;
        yardSel.visible = selK >= 0;
        if (selK >= 0) yardSel.position.copy(cellPos(BORDER[selK])).setY(0.03);
        const hv = hover?.kind === 'plot' ? cellPos(BORDER[hover.k]) : hover?.kind === 'center' ? cellPos(4) : null;
        yardHover.visible = !!hv;
        if (hv) yardHover.position.copy(hv).setY(0.025);
      }
      renderer.render(yard, camera);
    }
  }

  // ---------- picking ----------
  const ray = new THREE.Raycaster();
  function pick(sx: number, sy: number, groundOnly = false): Pick {
    ray.setFromCamera(new THREE.Vector2((sx / STAGE_W) * 2 - 1, -(sy / STAGE_H) * 2 + 1), camera);
    if (mode === 'map' && groundOnly) {
      const h = ray.intersectObjects(tileHits, false)[0];
      return h ? { kind: 'tile', idx: h.object.userData.idx } : null;
    }
    if (mode === 'map') {
      const h = ray.intersectObjects((tileHits as THREE.Object3D[]).concat(tiles.flatMap((o) => (o.model ? [o.model] : []))), true)[0];
      if (!h) return null;
      let o: THREE.Object3D | null = h.object;
      while (o && o.userData.idx === undefined) {
        const ti = tiles.findIndex((x) => x.model === o);
        if (ti >= 0) return { kind: 'tile', idx: ti };
        o = o.parent;
      }
      return o ? { kind: 'tile', idx: o.userData.idx } : null;
    }
    const h = ray.intersectObjects(plotHits, false)[0];
    if (!h) return null;
    return h.object.userData.center ? { kind: 'center' } : { kind: 'plot', k: h.object.userData.k };
  }
  function setHover(p: Pick) { hover = p; }

  // ---------- labels (HTML on top of the canvas) ----------
  const v = new THREE.Vector3();
  function toStage(p: THREE.Vector3) { v.copy(p).project(camera); return [((v.x + 1) / 2) * STAGE_W, ((1 - v.y) / 2) * STAGE_H] as const; }
  function labels(s: GameState): string {
    if (camT < 1) return '';
    let h = '';
    if (mode === 'map') {
      s.tiles.forEach((b, idx) => {
        if (!b?.out || hl.drag?.from === idx) return;
        const out = (Object.entries(b.out) as [ItemId, number][]).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]);
        if (!out.length) return;
        const n = outTotal(b);
        const [x, y] = toStage(tilePos(idx, cols, rows).setY(0.9));
        h += `<div class="lbl" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px"><span class="pill${n >= OUT_CAP ? ' full' : ''}">` +
          out.slice(0, 3).map(([i, k]) => `${itemImg(i, 'pi')}<b>${fmtNum(k)}</b>`).join('') + '</span></div>';
      });
      if (hl.hint) {
        const [x, y] = toStage(cellPos3(s.me.x, s.me.z, cols, rows).setY(0.62));
        h += `<div class="lbl hint" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${hl.hint}</div>`;
      }
    } else {
      const f = openId == null ? null : findBuilding(s, openId);
      if (!f?.b.slots) return '';
      f.b.slots.forEach((slot, k) => {
        const c = cellPos(BORDER[k]);
        const [x, y] = toStage(c.clone().setZ(c.z - P / 2 + 0.02));
        const name = slot ? BUILDINGS[f.b.type].works!.find((w) => w.item === slot.item)!.name : '+ 비어 있음';
        h += `<div class="lbl plot${slot ? '' : ' empty'}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${slot ? itemImg(slot.item, 'pi') : ''}${name}${slot ? ` <small>👷${slot.workers}</small>` : ''}</div>`;
      });
      const [x, y] = toStage(new THREE.Vector3(0, 0, P / 2 - 0.2));
      const tot = outTotal(f.b);
      const items = (Object.entries(f.b.out ?? {}) as [ItemId, number][]).filter(([, n]) => n > 0).map(([i, n]) => `<span title="${ITEMS[i].name}">${itemImg(i, 'pi')}<b>${fmtNum(n)}</b></span>`).join('');
      h += `<div class="lbl center${tot >= OUT_CAP ? ' full' : ''}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px"><div class="row">${tot ? items : '일꾼들이 가져오는 중…'}</div>${tot ? '<small>눌러서 인벤토리로</small>' : ''}</div>`;
    }
    return h;
  }

  function setPixelRatio(r: number) { renderer.setPixelRatio(r); renderer.setSize(STAGE_W, STAGE_H); }

  return {
    frame, pick, setHover, labels, enter, exit, setPixelRatio, hl,
    /** stage px of a map tile / yard cell center (tests + popover placement) */
    tileAt: (idx: number) => toStage(tilePos(idx, cols, rows)),
    meAt: () => { const s = getState(); return toStage(cellPos3(s.me.x, s.me.z, cols, rows)); },
    cellAt: (ci: number) => toStage(cellPos(ci)),
    get mode() { return mode; },
    setShadows(on: boolean) { renderer.shadowMap.enabled = on; },
  };
}
export type World = ReturnType<typeof createWorld>;
export type { BuildingType };
