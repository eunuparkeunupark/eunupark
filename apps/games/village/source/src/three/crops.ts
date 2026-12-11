// Growing plants for the farm (map model and the work yard) and ore heaps for the mine.
// One plant is about 0.3–0.7 units tall at scale 1; callers scale them to fit a row or a plot.
import * as THREE from 'three';
import type { ItemId } from '../core/data';
import { ball, box, cyl, group, itemMesh, mat, rng, shadowy } from './kit';

const leafMats = new Map<string, THREE.Material>();
const leafMat = (c: string) => { let m = leafMats.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }); leafMats.set(c, m); } return m; };
const bladeGeos = new Map<string, THREE.BufferGeometry>();
function blade(w: number, h: number, c: string, bend = 0.3) {
  // a curved leaf: thin tapered strip bent outwards
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${bend}`;
  let g = bladeGeos.get(key);
  if (!g) {
    g = new THREE.PlaneGeometry(w, h, 1, 4);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + h / 2, k = y / h;
      p.setX(i, p.getX(i) * (1 - k * 0.85));
      p.setZ(i, k * k * bend * h);
      p.setY(i, y);
    }
    g.computeVertexNormals();
    bladeGeos.set(key, g);
  }
  const m = new THREE.Mesh(g, leafMat(c));
  return shadowy(m);
}
/** a tuft of leaves fanning out of one point */
function fan(n: number, w: number, h: number, c: string[], r: () => number, bend = 0.4, tilt = 0.35) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const b = blade(w, h * (0.75 + r() * 0.4), c[i % c.length], bend);
    const holder = new THREE.Group(); holder.add(b);
    holder.rotation.y = (i / n) * Math.PI * 2 + r() * 0.4; b.rotation.x = -tilt - r() * 0.2;
    g.add(holder);
  }
  return g;
}

/** one plant of a crop. The returned group's userData.sway marks the parts that move in the wind */
export function cropMesh(item: ItemId, seed: number): THREE.Group {
  const r = rng(seed);
  const g = new THREE.Group();
  const sway: THREE.Object3D[] = [];
  const top = (o: THREE.Object3D) => { g.add(o); sway.push(o); o.userData.ph = r() * 6; return o; };
  switch (item) {
    case 'carrot': {
      top(fan(7, 0.05, 0.28, ['#4E9A3A', '#5DAE45'], r, 0.5, 0.25));
      g.add(cyl(0.035, 0.03, 0.03, '#E8822A', [0, -0.01, 0], 8));
      break;
    }
    case 'potato': {
      top(fan(6, 0.09, 0.2, ['#5A9A40', '#4E8A3A'], r, 0.6, 0.6));
      for (let i = 0; i < 3; i++) g.add(ball(0.025, '#F5F0E6', [(r() - 0.5) * 0.12, 0.17, (r() - 0.5) * 0.12], 0));
      break;
    }
    case 'onion': {
      g.add(ball(0.05, '#D9A060', [0, 0.03, 0], 1, [1, 0.8, 1]));
      for (let i = 0; i < 5; i++) { const s = cyl(0.008, 0.012, 0.32, '#5DAE45', [0, 0.04, 0], 5); s.rotation.set((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5); top(s); }
      break;
    }
    case 'beet': {
      g.add(ball(0.05, '#8E1E45', [0, 0.03, 0], 1));
      const f = fan(6, 0.09, 0.24, ['#4E8A3A', '#3F7A30'], r, 0.5, 0.35); top(f);
      f.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.add(box(0.006, 0.2, 0.006, '#B02A5A', [0, 0, 0.002])); });
      break;
    }
    case 'wheat': case 'rice': {
      const gold = item === 'wheat' ? '#E2BE5E' : '#C9C26A', stem = item === 'wheat' ? '#C9A64A' : '#7FA84A';
      for (let i = 0; i < 6; i++) {
        const st = new THREE.Group(); st.position.set((r() - 0.5) * 0.1, 0, (r() - 0.5) * 0.1);
        st.add(cyl(0.005, 0.006, 0.42, stem, [0, 0, 0], 4));
        const head = ball(0.018, gold, [0, 0.46, 0], 0, [0.9, 3, 0.9]);
        if (item === 'rice') { head.rotation.z = 0.7; head.position.set(0.04, 0.42, 0); }
        st.add(head); st.rotation.set((r() - 0.5) * 0.25, 0, (r() - 0.5) * 0.25);
        top(st);
      }
      if (item === 'rice') top(fan(4, 0.025, 0.3, ['#6FA53E'], r, 0.3, 0.2));
      break;
    }
    case 'corn': {
      const stalk = new THREE.Group();
      stalk.add(cyl(0.018, 0.025, 0.85, '#7FA84A', [0, 0, 0], 6));
      for (let i = 0; i < 6; i++) { const l = blade(0.06, 0.38, i % 2 ? '#6FA53E' : '#5D9636', 0.6); const h = new THREE.Group(); h.add(l); h.position.y = 0.15 + i * 0.11; h.rotation.y = i * 2.3; l.rotation.x = -0.7; stalk.add(h); }
      const cob = ball(0.035, '#F2C230', [0.04, 0.5, 0], 1, [1, 2.4, 1]); cob.rotation.z = -0.3; stalk.add(cob);
      stalk.add(ball(0.03, '#9DC25A', [0.045, 0.48, 0.005], 0, [1, 2.6, 1.2]));
      stalk.add(cyl(0.004, 0.01, 0.14, '#D9B45A', [0, 0.85, 0], 4));
      top(stalk);
      break;
    }
    case 'sugarcane': {
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Group(); c.position.set((r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12);
        for (let k = 0; k < 6; k++) c.add(cyl(0.014, 0.014, 0.12, k % 2 ? '#A8C25A' : '#94B24C', [0, k * 0.125, 0], 6), cyl(0.017, 0.017, 0.01, '#6E7E3A', [0, k * 0.125 + 0.115, 0], 6));
        const f = fan(4, 0.035, 0.3, ['#6FA53E', '#5D9636'], r, 0.7, 0.5); f.position.y = 0.75; c.add(f);
        c.rotation.set((r() - 0.5) * 0.15, 0, (r() - 0.5) * 0.15);
        top(c);
      }
      break;
    }
    case 'tomato': {
      g.add(cyl(0.006, 0.006, 0.62, '#A8865A', [0.04, 0, 0], 4));
      const v = new THREE.Group();
      for (let i = 0; i < 9; i++) v.add(ball(0.05 + r() * 0.03, i % 2 ? '#3F8A3A' : '#4E9A40', [(r() - 0.5) * 0.14, 0.12 + i * 0.05, (r() - 0.5) * 0.14], 1));
      for (let i = 0; i < 5; i++) v.add(ball(0.03, r() > 0.25 ? '#E0301E' : '#F2A030', [(r() - 0.5) * 0.18, 0.15 + r() * 0.35, 0.05 + (r() - 0.5) * 0.12], 1));
      top(v);
      break;
    }
    case 'cabbage': {
      g.add(ball(0.08, '#BFE08F', [0, 0.08, 0], 1));
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28; const l = ball(0.07, i % 2 ? '#7FB55A' : '#6FA54E', [Math.cos(a) * 0.08, 0.05, Math.sin(a) * 0.08], 1, [1, 0.5, 1.3]); l.rotation.y = -a; l.rotation.z = 0.4; g.add(l); }
      break;
    }
    case 'pumpkin': {
      const v = new THREE.Group();
      for (let i = 0; i < 5; i++) { const a = r() * 6.28; const leaf = ball(0.06, '#4E8A3A', [Math.cos(a) * 0.15, 0.03, Math.sin(a) * 0.15], 0, [1.3, 0.3, 1.3]); v.add(leaf); }
      top(v);
      const p = itemMesh('pumpkin', 0.95); p.position.set(0, 0, 0); g.add(p);
      break;
    }
    case 'strawberry': {
      top(fan(7, 0.07, 0.13, ['#3F8A3A', '#4E9A40'], r, 0.5, 0.9));
      for (let i = 0; i < 4; i++) { const b = itemMesh('strawberry', 0.32); b.position.set((r() - 0.5) * 0.14, 0, (r() - 0.5) * 0.14); g.add(b); }
      break;
    }
    case 'apple': {
      g.add(cyl(0.03, 0.045, 0.32, '#6B4A2B', [0, 0, 0], 6));
      const crown = new THREE.Group();
      for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = i ? 0.1 : 0; crown.add(ball(0.16 + r() * 0.05, i % 2 ? '#3F8F3F' : '#4E9F45', [Math.cos(a) * d, 0.45 + r() * 0.08, Math.sin(a) * d], 1)); }
      for (let i = 0; i < 7; i++) { const a = r() * 6.28; crown.add(ball(0.03, '#D02020', [Math.cos(a) * 0.17, 0.36 + r() * 0.2, Math.sin(a) * 0.17], 1)); }
      top(crown);
      break;
    }
    default: g.add(itemMesh(item, 0.8));
  }
  g.userData.sway = sway;
  return g;
}

/** bend the plants of a field in the wind (call per frame; cheap: only the listed parts move) */
export function swayField(root: THREE.Object3D, t: number) {
  const list = root.userData.swayAll as THREE.Object3D[] | undefined;
  if (!list) return;
  for (const o of list) { const ph = o.userData.ph as number; o.rotation.z = Math.sin(t * 1.7 + ph) * 0.07; o.rotation.x = Math.sin(t * 1.3 + ph * 1.3) * 0.04; }
}
/** gather the sway parts of every plant under root (call once after building) */
export function collectSway(root: THREE.Object3D) {
  const all: THREE.Object3D[] = [];
  root.traverse((o) => { const s = o.userData.sway as THREE.Object3D[] | undefined; if (s) all.push(...s); });
  root.userData.swayAll = all;
  return root;
}

/** a field patch of one crop: rows of plants on soil (rice sits in a flooded paddy) */
export function cropPatch(item: ItemId, w: number, d: number, rows: number, perRow: number, scale: number, seed: number) {
  const g = new THREE.Group();
  const r = rng(seed);
  if (item === 'rice') {
    const water = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), new THREE.MeshStandardMaterial({ color: '#5E8FA0', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 }));
    water.position.y = 0.012; water.receiveShadow = true; g.add(water);
  } else {
    for (let i = 0; i < rows; i++) { const ridge = box(w * 0.94, 0.03, (d / rows) * 0.55, '#7A4A22', [0, 0, -d / 2 + (i + 0.5) * (d / rows)]); ridge.castShadow = false; g.add(ridge); }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < perRow; j++) {
    const p = cropMesh(item, seed * 97 + i * 13 + j);
    p.scale.setScalar(scale * (0.85 + r() * 0.3));
    p.position.set(-w / 2 + (j + 0.5) * (w / perRow) + (r() - 0.5) * 0.02, item === 'rice' ? 0.01 : 0.03, -d / 2 + (i + 0.5) * (d / rows));
    p.rotation.y = r() * 6.28;
    g.add(p);
  }
  return collectSway(g);
}

/** a heap / site for a mined material (work yard plots and the mine model) */
export function orePile(item: ItemId, size: number, seed: number) {
  const g = new THREE.Group(); const r = rng(seed);
  if (item === 'oil') { // pump jack
    const m = new THREE.MeshStandardMaterial({ color: '#2B2B30', roughness: 0.4, metalness: 0.6 });
    const y = new THREE.MeshStandardMaterial({ color: '#E8B030', roughness: 0.5, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.3), m); base.position.y = 0.03;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.06), y); post.position.set(0, 0.3, 0);
    const beam = new THREE.Group(); beam.name = 'pumpbeam'; beam.position.set(0, 0.58, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.08), y); beam.add(bar);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.1), y); head.position.set(-0.48, -0.06, 0); beam.add(head);
    g.add(shadowy(base), shadowy(post), shadowy(beam), shadowy(group(cyl(0.05, 0.05, 0.25, '#555', [-0.48, 0, 0], 8))));
    g.scale.setScalar(size); return g;
  }
  const colors: Partial<Record<ItemId, string[]>> = {
    stone: ['#9A9A9A', '#B5B5B5', '#808080'], sand: ['#E6CF92', '#D9BE7A'], gravel: ['#8E8B86', '#A8A39C', '#76736E'],
    clay: ['#B9673E', '#A85A34'], limestone: ['#E8E2D0', '#D9D2BE'], coal: ['#2A2A2E', '#3A3A40'],
    ore: ['#5E5E66', '#6E6E76'], copper: ['#6B6B6B', '#7A6A5E'], gold: ['#6E6658', '#7A7262'],
  };
  const c = colors[item] ?? ['#999'];
  const fine = item === 'sand' || item === 'clay';
  if (fine) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.32, 14), mat(c[0])); m.position.y = 0.16; g.add(shadowy(m)); }
  for (let i = 0; i < (fine ? 10 : 22); i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.45, h = (1 - d / 0.45) * 0.25;
    const rad = fine ? 0.04 : 0.06 + r() * 0.06;
    g.add(ball(rad, c[i % c.length], [Math.cos(a) * d, h + rad * 0.5, Math.sin(a) * d], 0, [1, 0.75, 1]));
  }
  if (item === 'ore' || item === 'copper' || item === 'gold') {
    const gem = item === 'gold' ? '#F2C230' : item === 'copper' ? '#D9824A' : '#F08A24';
    const gm = new THREE.MeshStandardMaterial({ color: gem, roughness: 0.25, metalness: 0.8, emissive: gem, emissiveIntensity: 0.15 });
    for (let i = 0; i < 8; i++) { const a = r() * 6.28, d = r() * 0.35; const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.035 + r() * 0.025), gm); o.position.set(Math.cos(a) * d, 0.1 + (1 - d / 0.35) * 0.18, Math.sin(a) * d); g.add(shadowy(o)); }
  }
  g.scale.setScalar(size);
  return g;
}
