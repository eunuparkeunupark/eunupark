// Low-poly buildings and the ground each one lays on its tile. Tile footprint is 1×1, top surface at y = 0.
import * as THREE from 'three';
import type { BuildingType, ItemId } from '../core/data';
import type { Building } from '../core/state';
import { ball, box, cyl, group, itemMesh, mat, rng, roof, shadowy, sign, textTexture, toon } from './kit';
import { tufts, wheatField, wind } from './sway';
import { makeFolk, stride } from './folk';
import { collectSway, cropPatch, orePile, swayField } from './crops';
import { grassField } from './grass';
import { board, boardTex, gable, glass, glow, iron, mbox, tmat } from './tex';

export const GROUND_COLOR: Record<BuildingType | 'empty', string> = {
  empty: '#46984F', farm: '#C9973A', box: '#B58A57', cave: '#8E8B86', factory: '#AEB0B2',
  armory: '#5E5E5E', shop: '#B9B9B9', realty: '#D9D2C3', workshop: '#8E7A5E',
};

/** the surface layer a building puts on its tile (soil rows, paving, planks, gravel, concrete) */
export function groundTop(type: BuildingType | 'empty', seed: number): THREE.Object3D {
  const g = new THREE.Group();
  const top = type === 'empty' ? mbox(1, 0.04, 1, tmat('grass', 1, 1), [0, -0.04, 0]) : box(1, 0.04, 1, GROUND_COLOR[type], [0, -0.04, 0]);
  top.castShadow = false;
  g.add(top);
  const r = rng(seed);
  switch (type) {
    case 'empty':
      g.add(grassField(0.98, 0.98, 460, seed, 0.085));
      g.add(tufts(0.8, 3, seed, '#3F8E3A'));
      break;
    case 'farm': // furrows
      for (let i = 0; i < 6; i++) { const f = box(0.88, 0.025, 0.07, '#A87A2C', [0, 0, -0.38 + i * 0.152]); f.castShadow = false; g.add(f); }
      break;
    case 'realty': case 'shop': // paving stones
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const c = type === 'realty' ? ((i + j) % 2 ? '#CFC6B6' : '#E2DBCF') : ((i + j) % 2 ? '#A8A8A8' : '#C4C4C4');
        const p = box(0.2, 0.015, 0.2, c, [-0.33 + j * 0.22, 0, -0.33 + i * 0.22]);
        p.castShadow = false; g.add(p);
      }
      break;
    case 'armory': // dark cobbles
      for (let i = 0; i < 14; i++) { const p = box(0.12 + r() * 0.08, 0.015, 0.1 + r() * 0.08, r() > 0.5 ? '#4A4A4A' : '#6A6A6A', [(r() - 0.5) * 0.78, 0, (r() - 0.5) * 0.78], r()); p.castShadow = false; g.add(p); }
      break;
    case 'box': // deck planks
      for (let i = 0; i < 7; i++) { const p = box(0.12, 0.02, 0.9, i % 2 ? '#A47A49' : '#BD9461', [-0.39 + i * 0.13, 0, 0]); p.castShadow = false; g.add(p); }
      break;
    case 'cave': // gravel
      for (let i = 0; i < 10; i++) g.add(ball(0.03 + r() * 0.04, r() > 0.5 ? '#77736E' : '#A29E98', [(r() - 0.5) * 0.85, 0.01, (r() - 0.5) * 0.85], 0, [1, 0.6, 1]));
      break;
    case 'factory': { // hazard stripe at the front
      const s = box(0.9, 0.012, 0.06, '#E8C13A', [0, 0, 0.4]); s.castShadow = false; g.add(s);
      break;
    }
  }
  return g;
}

// ---------- the blacksmith's armory: stone forge-house, timber posts, tiled roof, chimney, smith at the anvil ----------
function armory() {
  const st = tmat('stone', 2, 1.2), dw = tmat('darkwood', 1, 1), roofM = tmat('roofSlate', 3, 2);
  const g = group(
    mbox(0.92, 0.035, 0.72, tmat('stone', 3, 0.15), [0, 0, -0.06]), // raised floor
    mbox(0.86, 0.5, 0.07, st, [0, 0.035, -0.38]), // back wall
    mbox(0.07, 0.5, 0.64, st, [-0.42, 0.035, -0.08]), // side walls
    mbox(0.07, 0.5, 0.64, st, [0.42, 0.035, -0.08]),
    mbox(0.09, 0.52, 0.09, dw, [-0.4, 0.035, 0.24]), // timber posts
    mbox(0.09, 0.52, 0.09, dw, [0.4, 0.035, 0.24]),
    mbox(0.92, 0.07, 0.09, dw, [0, 0.5, 0.24]), // lintel beam
    gable(0.98, 0.78, 0.2, roofM, st, [0, 0.555, -0.07]),
  );
  // chimney with smoke
  g.add(mbox(0.14, 0.5, 0.14, tmat('brick', 0.8, 1.6), [0.27, 0.45, -0.25]), mbox(0.17, 0.04, 0.17, tmat('stone', 0.5, 0.2), [0.27, 0.95, -0.25]));
  const smoke = new THREE.Group(); smoke.name = 'smoke'; smoke.position.set(0.25, 1.02, -0.25);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 1), toon({ color: '#D9D6D2', transparent: true, opacity: 0.8 }));
    p.userData.k = i / 4; smoke.add(p);
  }
  g.add(smoke);
  // hanging hammer sign on an iron bracket
  const br = group(mbox(0.012, 0.012, 0.16, iron(), [0, 0, 0.08]));
  br.position.set(-0.3, 0.46, 0.29); g.add(br);
  const hs = group(mbox(0.03, 0.17, 0.03, dw, [0, 0, 0]), mbox(0.13, 0.065, 0.065, iron('#7D838A'), [0, 0.15, 0]));
  hs.position.set(-0.3, 0.27, 0.4); hs.rotation.z = -0.5; hs.name = 'hsign'; g.add(hs);
  for (const dx of [-0.03, 0.03]) g.add(mbox(0.004, 0.06, 0.004, iron(), [-0.3 + dx, 0.41, 0.4]));
  // forge: stone hearth with glowing coals + light
  const forge = group(
    mbox(0.24, 0.17, 0.18, tmat('brick', 1, 0.7), [0, 0, 0]),
    mbox(0.17, 0.02, 0.12, glow('#FF6A10', 2.2), [0, 0.17, 0]),
    mbox(0.26, 0.03, 0.2, tmat('stone', 1, 0.2), [0, 0.19, 0]),
  );
  forge.position.set(0.27, 0.035, -0.26);
  (forge.children[1] as THREE.Mesh).name = 'coals';
  const fl = new THREE.PointLight('#FF8A3A', 1.4, 1.2, 2); fl.position.set(0, 0.3, 0.1); fl.name = 'forgelight'; forge.add(fl);
  g.add(forge);
  // weapon rack on the left wall
  const rack = group(mbox(0.03, 0.03, 0.34, dw, [0, 0.3, 0]), mbox(0.03, 0.03, 0.34, dw, [0, 0.12, 0]));
  rack.position.set(-0.36, 0.035, -0.12); g.add(rack);
  for (const [i, it] of (['sword', 'spear', 'sword'] as const).entries()) { const w = itemMesh(it, 0.7); w.position.set(-0.36, 0.06, -0.24 + i * 0.12); w.rotation.z = -0.15; g.add(w); }
  const sh = itemMesh('shield', 0.55); sh.position.set(0.38, 0.12, 0.05); sh.rotation.y = -Math.PI / 2; g.add(sh);
  // anvil on a stump
  const anvil = group(
    cyl(0.075, 0.085, 0.09, '#6B4A2B', [0, 0, 0], 10),
    mbox(0.08, 0.06, 0.07, iron(), [0, 0.09, 0]),
    mbox(0.24, 0.05, 0.1, iron('#3A3D42'), [0.01, 0.15, 0]),
  );
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 8), iron('#3A3D42'));
  horn.rotation.z = Math.PI / 2; horn.position.set(-0.16, 0.175, 0); anvil.add(shadowy(horn));
  anvil.position.set(-0.13, 0.035, 0.06);
  g.add(anvil);
  // the smith
  const smith = makeFolk({ check: true, hair: 'bandana', beard: true });
  smith.root.scale.setScalar(0.42);
  smith.root.position.set(0.17, 0.035, 0.0); smith.root.rotation.y = -1.05;
  const hammer = group(box(0.035, 0.26, 0.035, '#8B5E3C', [0, -0.26, 0]), box(0.15, 0.08, 0.08, '#555555', [0, -0.3, 0]));
  hammer.position.set(0.07, -0.14, 0.02); hammer.rotation.x = Math.PI / 2;
  smith.armR.add(hammer);
  smith.root.name = 'smith'; smith.root.userData.folk = smith;
  g.add(smith.root);
  // sparks
  const sparks = new THREE.Group(); sparks.name = 'sparks'; sparks.position.set(-0.11, 0.24, 0.06);
  const sm = new THREE.MeshBasicMaterial({ color: '#FFD23A', transparent: true });
  const r = rng(3);
  for (let i = 0; i < 12; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), sm);
    p.userData.v = new THREE.Vector3((r() - 0.5) * 0.9, 0.5 + r() * 0.7, (r() - 0.2) * 0.8);
    sparks.add(p);
  }
  g.add(sparks);
  return g;
}

// ---------- the market: brick store, framed MARKET board, shop window, striped awning that flutters ----------
let marketTex: THREE.Texture | null = null, realtyTex: THREE.Texture | null = null, boxTex: THREE.Texture | null = null, saleTex: THREE.Texture | null = null;
function market() {
  marketTex ??= boardTex(['MARKET'], '#3F6B34', '#FFF6DC', '#D9B45A', 512, 130);
  const br = tmat('brick', 2.5, 1.6), trim = mat('#EDE6D6'), wood = tmat('darkwood', 2, 0.3);
  const g = group(
    mbox(0.82, 0.5, 0.46, br, [0, 0, -0.17]), // building
    mbox(0.86, 0.04, 0.5, trim, [0, 0.5, -0.17]), // cornice
    mbox(0.84, 0.06, 0.48, br, [0, 0.54, -0.17]), // parapet
    mbox(0.76, 0.02, 0.4, tmat('roofSlate', 3, 2), [0, 0.55, -0.17]), // flat roof inside the parapet
    mbox(0.87, 0.02, 0.51, tmat('stone', 3, 0.2), [0, 0.6, -0.17]),
    mbox(0.58, 0.38, 0.02, wood, [0, 0, 0.065]), // shop front frame
    mbox(0.5, 0.3, 0.012, glass(), [0, 0.04, 0.075]), // window
    mbox(0.012, 0.3, 0.016, wood, [0, 0.04, 0.08]),
    board(0.7, 0.15, 0.04, marketTex, '#2E2116', [0, 0.47, 0.07]),
  );
  // goods inside the window
  for (const [i, it] of (['apple', 'carrot', 'potato', 'apple'] as const).entries()) { const m = itemMesh(it, 0.38); m.position.set(-0.17 + i * 0.11, 0.06, 0.03); g.add(m); }
  // awning: symmetric stripes, sloping forward
  const STRIPES = 9, W = 0.94;
  const aw = new THREE.Group(); aw.position.set(0, 0.42, 0.08); aw.rotation.x = 0.55;
  for (let i = 0; i < STRIPES; i++) {
    const s = box(W / STRIPES, 0.015, 0.3, i % 2 ? '#FFF8EC' : '#C8241C', [-W / 2 + (i + 0.5) * (W / STRIPES), 0, 0.15]);
    aw.add(s);
  }
  const val = new THREE.Group(); val.name = 'valance'; val.position.set(0, 0, 0.3);
  for (let i = 0; i < STRIPES; i++) {
    const flap = new THREE.Group(); flap.position.x = -W / 2 + (i + 0.5) * (W / STRIPES);
    const m = new THREE.Mesh(new THREE.CircleGeometry(W / STRIPES / 2, 10, Math.PI, Math.PI), toon({ color: i % 2 ? '#FFF8EC' : '#C8241C', side: THREE.DoubleSide }));
    const holder = new THREE.Group(); holder.add(shadowy(m)); holder.rotation.x = -0.55;
    flap.add(holder); flap.userData.k = i;
    val.add(flap);
  }
  aw.add(val);
  g.add(aw);
  // wooden produce crates on both sides
  const cm = tmat('crate', 1, 1);
  for (const [x, items] of [[-0.31, ['potato', 'potato', 'carrot']], [0.31, ['carrot', 'apple', 'apple']]] as const) {
    g.add(mbox(0.2, 0.12, 0.16, cm, [x, 0, 0.29]), mbox(0.18, 0.01, 0.14, mat('#5A3A22'), [x, 0.1, 0.29]));
    items.forEach((it, i) => { const m = itemMesh(it, 0.55); m.position.set(x - 0.06 + i * 0.06, 0.1, 0.29 + (i % 2 ? 0.03 : -0.03)); m.rotation.z = (i - 1) * 0.5; g.add(m); });
  }
  // wall lamps
  for (const x of [-0.36, 0.36]) g.add(mbox(0.03, 0.05, 0.03, iron(), [x, 0.36, 0.07]), mbox(0.035, 0.035, 0.035, glow('#FFD37A', 1.2), [x, 0.33, 0.08]));
  // clerk in the doorway
  const clerk = makeFolk({ torso: '#E87373', hair: 'bob' });
  clerk.root.scale.setScalar(0.36);
  clerk.root.position.set(0, 0, 0.14);
  clerk.root.name = 'clerk'; clerk.root.userData.folk = clerk;
  g.add(clerk.root);
  return g;
}

// ---------- the real estate agency: stucco house, blue shingle roof, mounted plaque, shuttered windows ----------
function realty() {
  realtyTex ??= boardTex(['REAL ESTATE', 'AGENCY'], '#163A66', '#F2CF6B', '#C9A040', 512, 190);
  saleTex ??= boardTex(['SALE'], '#FFFFFF', '#C62828', '#C62828', 256, 120, "900 {px}px 'Noto Sans KR', Inter, sans-serif");
  const wall = tmat('stucco', 2, 1), trim = mat('#FFFFFF'), navy = mat('#1F4E85');
  const g = group(
    mbox(0.82, 0.06, 0.48, tmat('stone', 3, 0.25), [0, 0, -0.17]), // stone base
    mbox(0.8, 0.46, 0.46, wall, [0, 0.06, -0.17]),
    mbox(0.84, 0.03, 0.5, trim, [0, 0.52, -0.17]),
    gable(0.86, 0.52, 0.2, tmat('roofBlue', 3, 2), wall, [0, 0.55, -0.17]),
    mbox(0.04, 0.46, 0.04, trim, [-0.4, 0.06, 0.06]), mbox(0.04, 0.46, 0.04, trim, [0.4, 0.06, 0.06]),
    board(0.5, 0.15, 0.03, realtyTex, '#C9A040', [0, 0.315, 0.075]),
  );
  // gooseneck lamps over the plaque
  for (const x of [-0.17, 0.17]) g.add(mbox(0.008, 0.008, 0.06, iron('#2A2A2A'), [x, 0.485, 0.11]), mbox(0.04, 0.02, 0.03, iron('#2A2A2A'), [x, 0.47, 0.14]), mbox(0.025, 0.006, 0.02, glow('#FFE7A0', 2), [x, 0.465, 0.14]));
  // windows: frame, glass, mullions, navy shutters, flower box
  for (const x of [-0.27, 0.27]) {
    g.add(mbox(0.15, 0.15, 0.02, trim, [x, 0.13, 0.065]), mbox(0.12, 0.12, 0.01, glass(), [x, 0.145, 0.075]),
      mbox(0.008, 0.12, 0.014, trim, [x, 0.145, 0.08]), mbox(0.12, 0.008, 0.014, trim, [x, 0.2, 0.08]),
      mbox(0.04, 0.15, 0.012, navy, [x - 0.1, 0.13, 0.07]), mbox(0.04, 0.15, 0.012, navy, [x + 0.1, 0.13, 0.07]),
      mbox(0.16, 0.035, 0.04, tmat('wood', 1, 0.3), [x, 0.1, 0.09]));
    for (let i = 0; i < 5; i++) g.add(ball(0.016, i % 2 ? '#E84A6B' : '#FFB3C7', [x - 0.06 + i * 0.03, 0.14, 0.095], 1));
  }
  // door (snipped top corners), hinged on its left edge, with a frame and step
  const shape = new THREE.Shape();
  const dw = 0.17, dh = 0.27, cut = 0.05;
  shape.moveTo(0, 0); shape.lineTo(dw, 0); shape.lineTo(dw, dh - cut); shape.lineTo(dw - cut, dh); shape.lineTo(cut, dh); shape.lineTo(0, dh - cut); shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.025, bevelEnabled: false });
  geo.computeBoundingBox();
  const uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / dw, uv.getY(i) / dh);
  const door = shadowy(new THREE.Mesh(geo, tmat('door', 1, 1)));
  const knob = ball(0.012, '#E2C26A', [dw - 0.03, 0.13, 0.03], 1);
  const hinge = new THREE.Group(); hinge.name = 'door'; hinge.position.set(-dw / 2, 0, 0.06);
  hinge.add(door, knob);
  g.add(box(dw, dh, 0.01, '#2A2A2A', [0, 0, 0.058]), mbox(dw + 0.04, 0.025, 0.02, trim, [0, dh, 0.065]));
  g.add(mbox(0.24, 0.025, 0.08, tmat('stone', 1, 0.2), [0, 0, 0.1]));
  g.add(hinge);
  // potted cactus by the door + a SALE sign in the yard
  g.add(cyl(0.035, 0.028, 0.05, '#B5653A', [0.15, 0, 0.12], 10));
  const cac = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.07, 4, 8), mat('#4E8A3A', { flat: false })); cac.position.set(0.15, 0.1, 0.12); g.add(shadowy(cac));
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.03, 3, 6), mat('#4E8A3A', { flat: false })); arm.position.set(0.175, 0.11, 0.12); arm.rotation.z = -0.5; g.add(shadowy(arm));
  g.add(mbox(0.012, 0.17, 0.012, tmat('wood', 0.2, 1), [-0.33, 0, 0.36]), mbox(0.12, 0.012, 0.012, tmat('wood', 1, 0.1), [-0.29, 0.17, 0.36]));
  const sale = board(0.1, 0.06, 0.008, saleTex, '#DDDDDD', [-0.29, 0.1, 0.36]); g.add(sale);
  // the agent who comes out now and then
  const agent = makeFolk({ torso: '#6AA84F', glasses: true, hair: 'side' });
  agent.root.scale.setScalar(0.34);
  agent.root.position.set(0, 0, -0.02);
  agent.root.name = 'agent'; agent.root.userData.folk = agent;
  g.add(agent.root);
  return g;
}

// ---------- the warehouse: red plank barn, shingled gable, sliding X-brace doors, loft hoist, crates & barrels ----------
function warehouse() {
  boxTex ??= boardTex(['STORAGE'], '#6B4A2B', '#FFF1D0', '#3A2716', 512, 120);
  const barn = tmat('barn', 2, 1.1), trim = mat('#F4EFE6'), roofM = tmat('roofSlate', 2.5, 2);
  const W = 0.7, H = 0.36, D = 0.5, Z = -0.12;
  const g = group(
    mbox(W + 0.02, 0.04, D + 0.02, tmat('stone', 3, 0.2), [0, 0, Z]), // foundation
    mbox(W, H, D, barn, [0, 0.04, Z]),
    gable(D, W, 0.24, roofM, tmat('barn', 2, 0.6), [0, 0.4, Z], true, 0.06),
  );
  // white corner trim
  for (const x of [-W / 2, W / 2]) for (const z of [Z - D / 2, Z + D / 2]) g.add(mbox(0.03, H, 0.03, trim, [x, 0.04, z]));
  g.add(mbox(W + 0.03, 0.025, 0.03, trim, [0, 0.39, Z + D / 2]));
  // doorway: dark inside + two plank doors with white X braces, the right one slid open
  const fz = Z + D / 2 + 0.005;
  g.add(mbox(0.3, 0.27, 0.01, mat('#1E1712'), [0, 0.04, fz]));
  g.add(mbox(0.32, 0.02, 0.03, iron('#3A3A3A'), [0.08, 0.31, fz + 0.012])); // rail
  const door = (x: number) => {
    const d = group(mbox(0.15, 0.26, 0.018, tmat('barn', 0.7, 1), [0, 0, 0]),
      mbox(0.15, 0.018, 0.022, trim, [0, 0, 0]), mbox(0.15, 0.018, 0.022, trim, [0, 0.242, 0]),
      mbox(0.018, 0.26, 0.022, trim, [-0.066, 0, 0]), mbox(0.018, 0.26, 0.022, trim, [0.066, 0, 0]));
    const diag = Math.hypot(0.13, 0.24);
    for (const s of [-1, 1]) { const b = mbox(0.016, diag, 0.022, trim, [0, 0.13 - diag / 2, 0]); b.rotation.z = s * Math.atan2(0.13, 0.24); b.position.y = 0.13; d.add(b); }
    d.position.set(x, 0.045, fz + 0.014); return d;
  };
  g.add(door(-0.075), door(0.2));
  // STORAGE board over the door
  g.add(board(0.3, 0.07, 0.02, boxTex, '#3A2716', [0, 0.32, fz + 0.012]));
  // loft door + hoist beam with a swaying crate
  const gz = Z + D / 2 + 0.01;
  g.add(mbox(0.12, 0.1, 0.012, tmat('barn', 0.5, 0.5), [0, 0.45, gz - 0.002]), mbox(0.14, 0.012, 0.02, trim, [0, 0.55, gz]), mbox(0.14, 0.012, 0.02, trim, [0, 0.445, gz]));
  g.add(mbox(0.035, 0.035, 0.24, tmat('darkwood', 0.2, 1), [0, 0.58, gz + 0.1]));
  const hoist = new THREE.Group(); hoist.name = 'hoist'; hoist.position.set(0, 0.59, gz + 0.2);
  hoist.add(mbox(0.004, 0.16, 0.004, mat('#C9B48A'), [0, -0.16, 0]), mbox(0.07, 0.06, 0.07, tmat('crate', 1, 1), [0, -0.22, 0]));
  g.add(hoist);
  // lantern by the door
  g.add(mbox(0.03, 0.045, 0.03, iron('#2A2A2A'), [-0.2, 0.25, fz + 0.02]), mbox(0.022, 0.03, 0.022, glow('#FFC86A', 1.8), [-0.2, 0.255, fz + 0.02]));
  // yard: wooden crates, barrels, a sack
  const cm = tmat('crate', 1, 1);
  const crate = (s: number, x: number, y: number, z: number, ry = 0) => g.add(mbox(s, s, s, cm, [x, y, z], [0, ry, 0]));
  crate(0.13, -0.3, 0, 0.27, 0.1); crate(0.12, -0.17, 0, 0.32, -0.15); crate(0.11, -0.25, 0.13, 0.28, 0.3);
  const barrel = (x: number, z: number) => {
    const b = group(cyl(0.05, 0.05, 0.13, '#8A5A33', [0, 0, 0], 14), cyl(0.053, 0.053, 0.012, '#3A3A3A', [0, 0.02, 0], 14), cyl(0.053, 0.053, 0.012, '#3A3A3A', [0, 0.1, 0], 14), cyl(0.045, 0.045, 0.004, '#6B4426', [0, 0.13, 0], 14));
    b.position.set(x, 0, z); g.add(b);
  };
  barrel(0.25, 0.27); barrel(0.36, 0.33);
  g.add(ball(0.05, '#D8C08C', [0.2, 0.045, 0.39], 1, [1.1, 0.9, 0.9]));
  return g;
}

function cave(ores: ItemId[] = []) {
  const r = rng(7);
  const hill = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.46, 0.5, 7, 2), mat('#A3A09B'));
  const pos = hill.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > -0.25) { pos.setX(i, pos.getX(i) * (0.9 + r() * 0.2)); pos.setZ(i, pos.getZ(i) * (0.9 + r() * 0.2)); }
  hill.geometry.computeVertexNormals();
  hill.position.y = 0.25;
  const g = group(shadowy(hill));
  // dark mouth + timber frame
  const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12, 0, Math.PI), mat('#232323'));
  mouth.position.set(0, 0.0, 0.37); mouth.rotation.x = -0.35;
  g.add(mouth);
  g.add(box(0.03, 0.18, 0.03, '#6B4A2B', [-0.15, 0, 0.36]), box(0.03, 0.18, 0.03, '#6B4A2B', [0.15, 0, 0.36]), box(0.34, 0.03, 0.04, '#6B4A2B', [0, 0.17, 0.36]));
  // rocks + snow cap
  g.add(ball(0.09, '#8A8782', [0.32, 0.05, 0.25], 0), ball(0.06, '#B3B0AA', [-0.33, 0.04, 0.28], 0), ball(0.12, '#E9E9E9', [0, 0.5, 0], 0, [1.4, 0.45, 1.4]));
  // rails
  for (const x of [-0.06, 0.06]) g.add(box(0.015, 0.012, 0.2, '#555', [x, 0, 0.42]));
  // heaps of what's being mined, and a mine cart
  ores.filter((o) => o !== 'oil').slice(0, 3).forEach((o, i) => { const p = orePile(o, 0.2, 11 + i); p.position.set([-0.32, 0.33, -0.33][i], 0, [0.33, 0.3, -0.05][i]); g.add(p); });
  if (ores.includes('oil')) { const j = orePile('oil', 0.32, 3); j.position.set(0.3, 0, -0.25); j.rotation.y = -0.6; g.add(j); }
  const cart = group(mbox(0.13, 0.06, 0.08, iron('#5A5048'), [0, 0.03, 0]), cyl(0.022, 0.022, 0.1, '#2A2A2A', [0, 0, 0], 8));
  (cart.children[1] as THREE.Mesh).rotation.x = Math.PI / 2; (cart.children[1] as THREE.Mesh).position.set(0, 0.022, 0);
  if (ores[0] && ores[0] !== 'oil') { const fill = orePile(ores[0], 0.11, 5); fill.position.y = 0.07; cart.add(fill); }
  cart.position.set(0.12, 0, 0.44); g.add(cart);
  return g;
}

function factory() {
  const g = group(
    mbox(0.74, 0.32, 0.5, tmat('metal', 3, 1), [0, 0, 0]),
    cyl(0.06, 0.07, 0.36, '#999999', [0.26, 0.32, -0.12], 10),
    box(0.16, 0.17, 0.02, '#7D8790', [-0.22, 0, 0.255]),
  );
  // saw-tooth roof
  for (let i = 0; i < 3; i++) {
    const t = roof(0.5, 0.1, 0.24, '#9EA4AA', [0, 0.32, 0]);
    t.rotation.y = 0; t.scale.set(1, 1, 1);
    t.position.set(-0.24 + i * 0.24, 0.32, 0);
    t.rotation.y = Math.PI / 2;
    g.add(t);
  }
  for (const [x, y] of [[0.02, 0.17], [0.16, 0.17], [0.3, 0.17], [-0.3, 0.2], [0.02, 0.06], [0.16, 0.06], [0.3, 0.06]] as const) g.add(box(0.1, 0.07, 0.02, '#FFFFFF', [x, y, 0.255]));
  const smoke = new THREE.Group(); smoke.name = 'smoke'; smoke.position.set(0.26, 0.7, -0.12);
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), toon({ color: '#EEEEEE', transparent: true, opacity: 0.8 }));
    p.userData.k = i / 4;
    smoke.add(p);
  }
  g.add(smoke);
  return g;
}

/** the farm shows what it grows: up to four patches, one per crop planted in its work yard */
function farm(seed: number, crops: ItemId[]) {
  const list = crops.length ? crops.slice(0, 4) : (['wheat'] as ItemId[]);
  const g = new THREE.Group();
  const n = list.length, cols = n === 1 ? 1 : 2, rowsN = n <= 2 ? 1 : 2;
  const W = 0.82, D = 0.78, pw = W / cols, pd = D / rowsN;
  list.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const tall = it === 'corn' || it === 'sugarcane' || it === 'apple';
    const per = it === 'apple' ? (cols === 1 ? 3 : 2) : it === 'pumpkin' || it === 'cabbage' ? 3 : Math.round(pw / 0.09);
    const rowsP = it === 'apple' ? (rowsN === 1 ? 3 : 2) : Math.max(2, Math.round(pd / 0.12));
    const patch = cropPatch(it, pw - 0.04, pd - 0.04, rowsP, per, tall ? 0.24 : it === 'pumpkin' || it === 'cabbage' ? 0.5 : 0.36, seed + i * 7);
    patch.position.set(-W / 2 + (c + 0.5) * pw, 0, -D / 2 + (r + 0.5) * pd);
    g.add(patch);
  });
  // split-rail fence on three sides
  const wood = tmat('wood', 1, 0.1);
  for (const [x, z, w, d] of [[0, -0.47, 0.94, 0.02], [-0.47, 0, 0.02, 0.94], [0.47, 0, 0.02, 0.94]] as const) {
    g.add(mbox(w, 0.02, d, wood, [x, 0.07, z]), mbox(w, 0.02, d, wood, [x, 0.13, z]));
    const steps = 5;
    for (let k = 0; k <= steps; k++) { const t = k / steps - 0.5; g.add(mbox(0.03, 0.17, 0.03, tmat('darkwood', 0.2, 1), [w > d ? t * w : x, 0, w > d ? z : t * d])); }
  }
  // scarecrow + a watering can
  const sc = group(
    box(0.015, 0.34, 0.015, '#6B4A2B', [0, 0, 0]),
    box(0.2, 0.015, 0.015, '#6B4A2B', [0, 0.24, 0]),
    box(0.08, 0.1, 0.05, '#4E79B8', [0, 0.18, 0]),
    ball(0.045, '#F1D9A6', [0, 0.32, 0], 1),
    cyl(0.02, 0.07, 0.04, '#C9A45A', [0, 0.35, 0], 8),
  );
  sc.position.set(0.36, 0.02, 0.38); sc.name = 'scarecrow';
  g.add(sc);
  const can = group(cyl(0.03, 0.035, 0.06, '#5A8FB0', [0, 0, 0], 10), box(0.008, 0.008, 0.06, '#5A8FB0', [0.03, 0.04, 0]));
  (can.children[1] as THREE.Mesh).rotation.z = -0.8; can.position.set(-0.38, 0, 0.4); g.add(can);
  return collectSway(g);
}

/** the workshop: half-timbered cottage, palette sign, easel by the door, artist pacing inside */
let wsTex: THREE.Texture | null = null;
function workshop() {
  wsTex ??= boardTex(['WORKSHOP'], '#6A4423', '#FFF1D0', '#3A2716', 512, 120);
  const plaster = tmat('stucco', 2, 1), beam = tmat('darkwood', 0.4, 1);
  const g = group(
    mbox(0.8, 0.05, 0.5, tmat('stone', 3, 0.2), [0, 0, -0.15]),
    mbox(0.76, 0.42, 0.46, plaster, [0, 0.05, -0.15]),
    gable(0.82, 0.54, 0.24, tmat('roofRed', 3, 2), plaster, [0, 0.47, -0.15]),
  );
  // timber frame on the front: posts, rails and braces
  const fz = 0.085;
  for (const x of [-0.37, -0.12, 0.12, 0.37]) g.add(mbox(0.035, 0.42, 0.02, beam, [x, 0.05, fz]));
  g.add(mbox(0.78, 0.035, 0.02, beam, [0, 0.27, fz]), mbox(0.78, 0.035, 0.02, beam, [0, 0.44, fz]));
  for (const x of [-0.245, 0.245]) { const b = mbox(0.025, 0.24, 0.02, beam, [x, 0.0, fz]); b.position.y = 0.36; b.rotation.z = x > 0 ? 0.9 : -0.9; g.add(b); }
  // big studio window (left) with the artist behind it, door (right)
  g.add(mbox(0.2, 0.17, 0.01, mat('#2A221C'), [-0.25, 0.07, fz - 0.005]));
  g.add(mbox(0.2, 0.17, 0.008, new THREE.MeshStandardMaterial({ color: '#BFE0F0', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 }), [-0.25, 0.07, fz + 0.004]));
  g.add(mbox(0.01, 0.17, 0.016, beam, [-0.25, 0.07, fz + 0.006]), mbox(0.2, 0.01, 0.016, beam, [-0.25, 0.155, fz + 0.006]));
  g.add(mbox(0.14, 0.21, 0.02, tmat('door', 1, 1), [0.2, 0.05, fz]), ball(0.01, '#E2C26A', [0.25, 0.15, fz + 0.015], 1));
  g.add(board(0.34, 0.08, 0.02, wsTex, '#3A2716', [0, 0.3, fz + 0.012]));
  // palette sign hanging from a bracket
  const pal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 18), mat('#D9B07A'));
  pal.rotation.x = Math.PI / 2; pal.scale.set(1.25, 1, 1);
  const ps = group(pal);
  ['#E0301E', '#2F7FD0', '#F2C230', '#3FAE4A', '#FFFFFF'].forEach((c, i) => { const a = 0.5 + i * 0.9; ps.add(ball(0.014, c, [Math.cos(a) * 0.06, Math.sin(a) * 0.045, 0.008], 1, [1, 1, 0.4])); });
  ps.add(cyl(0.012, 0.012, 0.014, '#5A3A22', [0.04, -0.01, -0.007], 10));
  ps.position.set(0.44, 0.32, 0.2); ps.name = 'palsign'; g.add(ps);
  g.add(mbox(0.012, 0.012, 0.14, iron(), [0.44, 0.42, 0.14]), mbox(0.004, 0.03, 0.004, iron(), [0.44, 0.39, 0.2]));
  // easel with a canvas + paint pots by the door
  const easel = group(
    mbox(0.012, 0.26, 0.012, tmat('wood', 0.1, 1), [-0.04, 0, 0]), mbox(0.012, 0.26, 0.012, tmat('wood', 0.1, 1), [0.04, 0, 0]),
    mbox(0.012, 0.24, 0.012, tmat('wood', 0.1, 1), [0, 0, -0.06]),
    mbox(0.14, 0.11, 0.01, mat('#FBF7EE'), [0, 0.12, 0.01]),
    mbox(0.05, 0.04, 0.012, mat('#3F8AD0'), [-0.02, 0.17, 0.012]), mbox(0.04, 0.03, 0.012, mat('#F2C230'), [0.03, 0.14, 0.012]),
  );
  easel.position.set(-0.3, 0, 0.3); easel.rotation.y = 0.4; g.add(easel);
  for (const [x, c] of [[-0.1, '#E0301E'], [-0.04, '#2F7FD0'], [0.02, '#3FAE4A']] as const) g.add(cyl(0.022, 0.02, 0.04, '#B8BEC4', [x, 0, 0.33], 10), cyl(0.02, 0.02, 0.004, c, [x, 0.04, 0.33], 10));
  // the artist strolling behind the window
  const artist = makeFolk({ torso: '#222222', hair: 'beret', mustache: true });
  artist.root.scale.setScalar(0.3);
  artist.root.position.set(-0.25, 0.05, -0.02);
  artist.root.name = 'artist'; artist.root.userData.folk = artist;
  g.add(artist.root);
  return g;
}

/** distinct items worked in a generator's yard, in slot order */
export const workedItems = (b?: Building | null) => [...new Set((b?.slots ?? []).filter(Boolean).map((w) => w!.item))];
export function buildingModel(type: BuildingType, seed: number, b?: Building | null): THREE.Object3D {
  switch (type) {
    case 'workshop': return workshop();
    case 'armory': return armory();
    case 'shop': return market();
    case 'realty': return realty();
    case 'box': return warehouse();
    case 'cave': return cave(workedItems(b));
    case 'factory': return factory();
    case 'farm': return farm(seed, workedItems(b));
  }
}

/** per-frame idle animation for a building group */
export function animateBuilding(o: THREE.Object3D, t: number) {
  const smith = o.getObjectByName('smith');
  if (smith) {
    const f = smith.userData.folk as ReturnType<typeof makeFolk>;
    const P = 0.95, ph = (t % P) / P; // raise slowly, strike fast
    const lift = ph < 0.75 ? ph / 0.75 : 1 - (ph - 0.75) / 0.08;
    f.armR.rotation.x = -0.2 - Math.max(0, lift) * 2.1;
    f.body.rotation.x = ph > 0.75 && ph < 0.88 ? 0.12 : 0;
    stride(f, 0, false, t);
    const sparks = o.getObjectByName('sparks')!;
    const since = ((ph - 0.83 + 1) % 1) * P; // seconds since the hit
    for (const p of sparks.children as THREE.Mesh[]) {
      const v = p.userData.v as THREE.Vector3;
      p.visible = since < 0.45;
      p.position.set(v.x * since * 0.6, v.y * since * 0.6 - 2.2 * since * since * 0.6, v.z * since * 0.6);
      (p.material as THREE.MeshBasicMaterial).opacity = 1 - since / 0.45;
    }
  }
  const clerk = o.getObjectByName('clerk');
  if (clerk) {
    const f = clerk.userData.folk as ReturnType<typeof makeFolk>;
    stride(f, 0, false, t);
    f.root.rotation.y = Math.sin(t * 0.7) * 0.35;
    f.armR.rotation.z = Math.sin(t * 1.6) > 0.85 ? -0.8 - Math.sin(t * 14) * 0.3 : 0; // occasional wave
  }
  const val = o.getObjectByName('valance');
  if (val) val.children.forEach((fl) => (fl.rotation.x = Math.sin(wind.value * 2.4 + fl.userData.k * 0.7) * 0.25 + 0.15));
  const door = o.getObjectByName('door');
  if (door) {
    const agent = o.getObjectByName('agent')!;
    const f = agent.userData.folk as ReturnType<typeof makeFolk>;
    const T = 9, k = (t + o.id * 1.7) % T; // open · step out · wave · step in · close · wait
    const open = k < 0.6 ? k / 0.6 : k < 4.6 ? 1 : k < 5.2 ? 1 - (k - 4.6) / 0.6 : 0;
    door.rotation.y = -open * 1.6;
    const out = k < 0.5 ? 0 : k < 1.4 ? (k - 0.5) / 0.9 : k < 3.6 ? 1 : k < 4.5 ? 1 - (k - 3.6) / 0.9 : 0;
    agent.visible = out > 0.02;
    agent.position.z = -0.02 + out * 0.3;
    agent.rotation.y = k > 3.5 && k < 4.6 ? Math.PI : 0;
    const walking = (k > 0.5 && k < 1.4) || (k > 3.6 && k < 4.5);
    stride(f, t * 12, walking, t);
    f.armR.rotation.z = k > 1.6 && k < 3.2 ? -2.4 + Math.sin(t * 12) * 0.35 : 0;
  }
  swayField(o, t);
  const pj = o.getObjectByName('pumpbeam');
  if (pj) pj.rotation.z = Math.sin(t * 1.6) * 0.3;
  const pal = o.getObjectByName('palsign');
  if (pal) pal.rotation.x = Math.sin(wind.value * 2 + o.id) * 0.1;
  const artist = o.getObjectByName('artist');
  if (artist) {
    const f = artist.userData.folk as ReturnType<typeof makeFolk>;
    const T = 10, k = (t + o.id) % T; // stroll across the window, pause, stroll back
    const x = k < 3 ? -0.33 + (k / 3) * 0.16 : k < 5 ? -0.17 : k < 8 ? -0.17 - ((k - 5) / 3) * 0.16 : -0.33;
    const walking = (k < 3) || (k > 5 && k < 8);
    f.root.position.x = x; f.root.rotation.y = walking ? (k < 3 ? Math.PI / 2 : -Math.PI / 2) : 0;
    stride(f, t * 10, walking, t);
    f.armR.rotation.x = !walking && k > 3.4 && k < 4.6 ? -1.6 + Math.sin(t * 10) * 0.2 : 0;
  }
  const hoist = o.getObjectByName('hoist');
  if (hoist) { hoist.rotation.x = Math.sin(t * 1.3 + o.id) * 0.12; hoist.rotation.z = Math.sin(t * 0.9 + o.id) * 0.06; }
  const fl = o.getObjectByName('forgelight') as THREE.PointLight | undefined;
  if (fl) fl.intensity = 1.2 + Math.sin(t * 13) * 0.25 + Math.sin(t * 7.3) * 0.2;
  const hsign = o.getObjectByName('hsign');
  if (hsign) hsign.rotation.x = Math.sin(wind.value * 2 + o.id) * 0.08;
  const smoke = o.getObjectByName('smoke');
  if (smoke) for (const p of smoke.children as THREE.Mesh[]) {
    const k = (t * 0.35 + p.userData.k) % 1;
    p.position.set(Math.sin(k * 5 + p.userData.k * 9) * 0.05 + k * 0.12, k * 0.55, 0);
    p.scale.setScalar(0.6 + k * 1.4);
    (p.material as THREE.MeshToonMaterial).opacity = 0.85 * (1 - k);
  }
}
