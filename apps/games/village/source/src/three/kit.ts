// Small helpers for building low-poly models out of primitives.
import * as THREE from 'three';
import type { ItemId } from '../core/data';

const mats = new Map<string, THREE.Material>();
/** lit material (the original smooth look) */
export function toon(p: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...p });
}
/** cached flat-shaded material per color */
export function mat(color: string | number, opts: { rough?: number; emissive?: string; flat?: boolean } = {}) {
  const key = `${color}|${opts.rough ?? ''}|${opts.emissive ?? ''}|${opts.flat ?? true}`;
  let m = mats.get(key);
  if (!m) {
    m = toon({ color, roughness: opts.rough ?? 0.85, flatShading: opts.flat ?? true, emissive: opts.emissive ?? '#000000' });
    mats.set(key, m);
  }
  return m;
}

export function shadowy<T extends THREE.Object3D>(o: T, cast = true, receive = true): T {
  o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = cast; c.receiveShadow = receive; } });
  return o;
}

type V3 = [number, number, number];
/** box positioned by its bottom-center */
export function box(w: number, h: number, d: number, color: string, at: V3 = [0, 0, 0], rotY = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(at[0], at[1] + h / 2, at[2]);
  m.rotation.y = rotY;
  return shadowy(m);
}
export function cyl(rt: number, rb: number, h: number, color: string, at: V3 = [0, 0, 0], seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(at[0], at[1] + h / 2, at[2]);
  return shadowy(m);
}
export function ball(r: number, color: string, at: V3 = [0, 0, 0], detail = 1, scale: V3 = [1, 1, 1]) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, detail), mat(color));
  m.position.set(...at);
  m.scale.set(...scale);
  return shadowy(m);
}
/** triangular prism roof (gable along x) sitting on y */
export function roof(w: number, h: number, d: number, color: string, at: V3 = [0, 0, 0]) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(...at);
  return shadowy(m);
}
export function group(...kids: THREE.Object3D[]) {
  const g = new THREE.Group();
  for (const k of kids) g.add(k);
  return g;
}

// deterministic pseudo random so models look the same every reload
export function rng(seed: number) {
  let x = seed * 9301 + 49297;
  return () => ((x = (x * 9301 + 49297) % 233280) / 233280);
}

// ---------- items (used in the center pile, in workers' hands and as crops) ----------
export function itemMesh(item: ItemId, s = 1): THREE.Object3D {
  let g: THREE.Group;
  switch (item) {
    case 'carrot': {
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 7), mat('#E69138'));
      body.rotation.x = Math.PI; body.position.y = 0.15;
      const l1 = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 4), mat('#6AA84F'));
      l1.position.set(0.02, 0.36, 0); l1.rotation.z = -0.4;
      const l2 = l1.clone(); l2.position.x = -0.02; l2.rotation.z = 0.4;
      g = group(body, l1, l2);
      break;
    }
    case 'potato': g = group(ball(0.11, '#E8C766', [0, 0.09, 0], 1, [1.15, 0.8, 0.95])); break;
    case 'apple': {
      g = group(ball(0.1, '#CC0000', [0, 0.1, 0], 2), box(0.02, 0.06, 0.02, '#603F24', [0, 0.18, 0]));
      break;
    }
    case 'stone': g = group(ball(0.11, '#9A9A9A', [0, 0.08, 0], 0, [1.1, 0.75, 1])); break;
    case 'ore': {
      g = group(ball(0.11, '#5E5E66', [0, 0.08, 0], 0, [1, 0.8, 1]),
        ball(0.04, '#F08A24', [0.06, 0.13, 0.03], 0), ball(0.035, '#F08A24', [-0.05, 0.1, 0.06], 0));
      break;
    }
    case 'gear': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.03, 6, 12), mat('#8E9AA6'));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.04;
      g = group(ring);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        g.add(box(0.04, 0.05, 0.04, '#8E9AA6', [Math.cos(a) * 0.12, 0.015, Math.sin(a) * 0.12], -a));
      }
      break;
    }
    case 'sword': {
      g = group(
        box(0.045, 0.3, 0.012, '#DCE2E8', [0, 0.11, 0]),
        box(0.15, 0.028, 0.04, '#D4A72C', [0, 0.1, 0]),
        cyl(0.017, 0.017, 0.09, '#6B4A2B', [0, 0.01, 0], 6),
        ball(0.024, '#D4A72C', [0, 0.005, 0], 0),
      );
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.06, 4), mat('#DCE2E8'));
      tip.position.y = 0.44; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.3; g.add(tip);
      break;
    }
    case 'spear': {
      g = group(cyl(0.012, 0.012, 0.42, '#8B5E3C', [0, 0, 0], 6), cyl(0.022, 0.022, 0.03, '#C93A2A', [0, 0.36, 0], 8));
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 4), mat('#DCE2E8'));
      head.position.y = 0.48; g.add(head);
      break;
    }
    case 'helmet': {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#A9B3BC', { rough: 0.45 }));
      dome.position.y = 0.04;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 5, 16), mat('#7E8891'));
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.045;
      g = group(dome, rim, box(0.025, 0.09, 0.02, '#7E8891', [0, -0.03, 0.12]), box(0.03, 0.06, 0.16, '#C93A2A', [0, 0.15, -0.01]));
      break;
    }
    case 'shield': {
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 16), mat('#A16045'));
      face.rotation.x = Math.PI / 2; face.position.y = 0.15;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.017, 5, 18), mat('#8E9AA6'));
      rim.position.set(0, 0.15, 0);
      g = group(face, rim,
        box(0.05, 0.22, 0.012, '#0B5394', [0, 0.04, 0.016]), box(0.22, 0.05, 0.012, '#0B5394', [0, 0.125, 0.016]),
        ball(0.035, '#D4A72C', [0, 0.15, 0.025], 1));
      break;
    }
    case 'armor': {
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.22, 10), mat('#A9B3BC', { rough: 0.45 }));
      chest.position.y = 0.13;
      g = group(chest, ball(0.055, '#7E8891', [-0.11, 0.22, 0], 1, [1, 0.7, 1]), ball(0.055, '#7E8891', [0.11, 0.22, 0], 1, [1, 0.7, 1]),
        box(0.2, 0.03, 0.2, '#6B4A2B', [0, 0.04, 0]), box(0.03, 0.12, 0.01, '#D4A72C', [0, 0.1, 0.1]));
      break;
    }
    default: g = moreItems(item);
  }
  g.scale.setScalar(s);
  return shadowy(g, true, false);
}

const cone = (r: number, h: number, c: string, at: V3, seg = 7) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(c)); m.position.set(...at); return m; };
const shiny = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.85 });
/** a little heap of pebbles */
function heap(cols: string[], n: number, r: number, seed: number) {
  const g = new THREE.Group(); const q = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = q() * 6.28, d = q() * 0.09, y = 0.02 + (1 - d / 0.09) * 0.07 * q();
    g.add(ball(r * (0.7 + q() * 0.6), cols[i % cols.length], [Math.cos(a) * d, y, Math.sin(a) * d], 0, [1, 0.8, 1]));
  }
  return g;
}
/** a sack tied at the top */
function sack(c: string, label?: string) {
  const g = group(ball(0.12, c, [0, 0.11, 0], 1, [1, 1.05, 0.8]), cyl(0.03, 0.05, 0.05, c, [0, 0.21, 0], 8), cyl(0.032, 0.032, 0.015, '#8A6A3A', [0, 0.215, 0], 8));
  if (label) g.add(box(0.11, 0.07, 0.01, label, [0, 0.07, 0.095]));
  return g;
}
function moreItems(item: ItemId): THREE.Group {
  switch (item) {
    // ---- crops ----
    case 'wheat': {
      const g = new THREE.Group();
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.28, x = Math.cos(a) * 0.03, z = Math.sin(a) * 0.03;
        const st = cyl(0.006, 0.006, 0.28, '#D9B45A', [x, 0, z], 4); st.rotation.z = x * 3; g.add(st);
        g.add(ball(0.025, '#E8C766', [x * 3, 0.3, z * 3], 0, [0.8, 2, 0.8])); }
      g.add(cyl(0.04, 0.04, 0.03, '#B5843A', [0, 0.1, 0], 8));
      return g;
    }
    case 'rice': return sack('#F3EEDD', '#7FB06A');
    case 'corn': {
      const g = group(ball(0.055, '#F2C230', [0, 0.14, 0], 1, [1, 2.3, 1]));
      for (const s of [-1, 1]) { const l = cone(0.045, 0.26, '#7FB04A', [s * 0.035, 0.12, 0.01], 5); l.rotation.z = s * 0.35; l.scale.z = 0.4; g.add(l); }
      return g;
    }
    case 'sugarcane': {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.045;
        for (let k = 0; k < 4; k++) g.add(cyl(0.017, 0.017, 0.075, k % 2 ? '#9BC25A' : '#8AB24C', [x, k * 0.078, 0], 7), cyl(0.02, 0.02, 0.008, '#6E8E3A', [x, k * 0.078 + 0.072, 0], 7));
        const l = cone(0.02, 0.12, '#6FA53E', [x, 0.36, 0], 4); l.rotation.z = (i - 1) * 0.5; g.add(l); }
      return g;
    }
    case 'onion': return group(ball(0.09, '#C9874A', [0, 0.09, 0], 1, [1, 0.9, 1]), cone(0.025, 0.09, '#B87A40', [0, 0.2, 0], 6), cone(0.01, 0.12, '#6FA53E', [0, 0.28, 0], 4));
    case 'beet': {
      const g = group(ball(0.085, '#8E1E45', [0, 0.1, 0], 1, [1, 1, 1]), cone(0.03, 0.08, '#8E1E45', [0, 0.0, 0], 6));
      (g.children[1] as THREE.Mesh).rotation.x = Math.PI;
      for (const a of [-0.5, 0, 0.5]) { const l = cone(0.03, 0.16, '#4E8A3A', [a * 0.08, 0.26, 0], 4); l.rotation.z = -a; l.scale.z = 0.3; g.add(l); }
      return g;
    }
    case 'tomato': return group(ball(0.1, '#E0301E', [0, 0.1, 0], 2, [1, 0.85, 1]), cone(0.04, 0.02, '#3F8A3A', [0, 0.19, 0], 5), box(0.012, 0.04, 0.012, '#3F6A2A', [0, 0.19, 0]));
    case 'cabbage': {
      const g = group(ball(0.11, '#A8D27A', [0, 0.11, 0], 1));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; const l = ball(0.07, '#7FB55A', [Math.cos(a) * 0.08, 0.08, Math.sin(a) * 0.08], 1, [1, 1.2, 0.5]); l.rotation.y = -a; g.add(l); }
      return g;
    }
    case 'pumpkin': {
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; g.add(ball(0.08, '#E8822A', [Math.cos(a) * 0.055, 0.09, Math.sin(a) * 0.055], 1, [0.8, 1, 0.8])); }
      g.add(cyl(0.015, 0.02, 0.06, '#5A6A2A', [0, 0.16, 0], 6));
      return g;
    }
    case 'strawberry': {
      const b = cone(0.08, 0.15, '#E0283A', [0, 0.08, 0], 10); b.rotation.x = Math.PI;
      const g = group(b, cone(0.05, 0.03, '#3F8A3A', [0, 0.17, 0], 6));
      for (let i = 0; i < 10; i++) g.add(ball(0.006, '#FFE07A', [Math.cos(i) * 0.05, 0.1 - (i % 3) * 0.03, Math.sin(i) * 0.05], 0));
      return g;
    }
    // ---- mine ----
    case 'sand': return group(cone(0.15, 0.12, '#E6CF92', [0, 0.06, 0], 12), heap(['#D9BE7A'], 6, 0.02, 3));
    case 'gravel': return heap(['#8E8B86', '#A8A39C', '#76736E'], 16, 0.035, 5);
    case 'clay': return group(ball(0.11, '#B9673E', [0, 0.08, 0], 1, [1.2, 0.7, 1]), ball(0.06, '#A85A34', [0.08, 0.12, 0.02], 1, [1, 0.7, 1]));
    case 'limestone': return group(box(0.18, 0.12, 0.13, '#E8E2D0', [0, 0, 0], 0.3), box(0.1, 0.07, 0.09, '#D9D2BE', [0.06, 0.12, 0.01], -0.2));
    case 'coal': return heap(['#2A2A2E', '#3A3A40', '#1E1E22'], 9, 0.05, 7);
    case 'oil': {
      const m = new THREE.MeshStandardMaterial({ color: '#2B5B8A', roughness: 0.4, metalness: 0.5 });
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.24, 16), m); d.position.y = 0.12;
      return group(d, cyl(0.093, 0.093, 0.012, '#1E3E60', [0, 0.06, 0], 16), cyl(0.093, 0.093, 0.012, '#1E3E60', [0, 0.17, 0], 16), ball(0.03, '#111', [0.03, 0.245, 0.02], 1, [1, 0.3, 1]));
    }
    case 'copper': {
      const g = group(ball(0.1, '#6B6B6B', [0, 0.08, 0], 0, [1.1, 0.8, 1]));
      for (const [x, y, z] of [[0.06, 0.12, 0.04], [-0.05, 0.1, 0.06], [0, 0.15, -0.03]]) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), shiny('#D9824A')); c.position.set(x, y, z); g.add(c); }
      return g;
    }
    case 'gold': {
      const g = group(ball(0.1, '#6E6658', [0, 0.08, 0], 0, [1.1, 0.8, 1]));
      for (const [x, y, z] of [[0.06, 0.12, 0.04], [-0.05, 0.11, 0.06], [0.01, 0.16, -0.02]]) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.038), shiny('#F2C230')); c.position.set(x, y, z); g.add(c); }
      return g;
    }
    // ---- goods ----
    case 'cement': return sack('#B8B5AE', '#5A7FB0');
    case 'concrete': return group(box(0.22, 0.12, 0.13, '#A9A7A2', [0, 0, 0]), box(0.05, 0.004, 0.05, '#8E8C88', [0.04, 0.12, 0.02]));
    case 'glass': {
      const m = new THREE.MeshStandardMaterial({ color: '#BFE3F2', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.6 });
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.015), m); p1.position.y = 0.12; p1.rotation.x = -0.15;
      const p2 = p1.clone(); p2.position.set(0.03, 0.12, 0.03);
      return group(p1, p2, box(0.22, 0.02, 0.06, '#8B5E3C', [0, 0, 0]));
    }
    case 'brick': return group(box(0.2, 0.07, 0.1, '#B5523A', [0, 0, -0.02]), box(0.2, 0.07, 0.1, '#A84A34', [0.02, 0.075, 0.02], 0.2));
    case 'steel': {
      const m = shiny('#9AA4AE');
      const ing = (y: number, r: number) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.07, 4), m); b.rotation.y = Math.PI / 4 + r; b.scale.set(1.8, 1, 0.8); b.position.y = y; return b; };
      return group(ing(0.035, 0), ing(0.105, 0.3));
    }
    case 'wire': {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 20), shiny('#D9824A')); t.position.y = 0.1;
      return group(t, cyl(0.06, 0.06, 0.08, '#6B4A2B', [0, 0.06, 0], 12));
    }
    case 'goldbar': {
      const m = shiny('#F2C230');
      const bar = (x: number, y: number, z: number, r = 0) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.05, 4), m); b.rotation.y = Math.PI / 4 + r; b.scale.set(1.9, 1, 0.8); b.position.set(x, y, z); return b; };
      return group(bar(-0.06, 0.025, 0), bar(0.07, 0.025, 0.02), bar(0, 0.075, 0.01, 0.2));
    }
    case 'plastic': {
      const m = new THREE.MeshStandardMaterial({ color: '#3FA9E0', roughness: 0.3 });
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.2, 14), m); b.position.y = 0.1;
      return group(b, cyl(0.03, 0.05, 0.05, '#3FA9E0', [0, 0.2, 0], 12), cyl(0.032, 0.032, 0.03, '#F2F2F2', [0, 0.25, 0], 12));
    }
    case 'flour': return sack('#F7F3EA', '#E8B640');
    case 'sugar': return group(box(0.13, 0.13, 0.13, '#FFFFFF', [0, 0, 0], 0.2), box(0.07, 0.07, 0.07, '#F4F4F4', [0.1, 0, 0.06], -0.4));
    case 'bread': return group(ball(0.12, '#C98A3E', [0, 0.06, 0], 1, [1.5, 0.7, 0.9]), box(0.015, 0.01, 0.12, '#E8C07A', [-0.05, 0.13, 0], 0.4), box(0.015, 0.01, 0.12, '#E8C07A', [0.05, 0.13, 0], 0.4));
    case 'cake': {
      const g = group(cyl(0.13, 0.13, 0.1, '#F6E3C8', [0, 0, 0], 16), cyl(0.135, 0.135, 0.03, '#FFFFFF', [0, 0.1, 0], 16), cyl(0.1, 0.1, 0.06, '#F7C9D4', [0, 0.13, 0], 16));
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; g.add(ball(0.022, '#E0283A', [Math.cos(a) * 0.06, 0.21, Math.sin(a) * 0.06], 1)); }
      return g;
    }
  }
  return group(ball(0.1, '#FF00FF', [0, 0.1, 0]));
}

/** canvas texture with centered text lines (signs) */
export function textTexture(lines: string[], bg: string, fg: string, w = 512, h = 128, font = "900 {px}px Outfit, 'Noto Sans KR', Inter, system-ui, sans-serif") {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  const px = Math.floor((h / lines.length) * 0.72);
  x.font = font.replace('{px}', String(px));
  lines.forEach((l, i) => x.fillText(l, w / 2, (h / lines.length) * (i + 0.5) + px * 0.04, w * 0.92));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/** a box whose front face shows a texture */
export function sign(w: number, h: number, d: number, color: string, tex: THREE.Texture, at: [number, number, number]) {
  const side = mat(color);
  const front = toon({ map: tex });
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, side, side, front, side]);
  m.position.set(at[0], at[1] + h / 2, at[2]);
  return shadowy(m);
}
/** red check pattern (the smith's overalls) */
export function checkTexture(a = '#CC0000', b = '#9E0000') {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d')!;
  x.fillStyle = a; x.fillRect(0, 0, 32, 32);
  x.fillStyle = b; x.globalAlpha = 0.8;
  for (let i = 0; i < 4; i++) { x.fillRect(i * 8, 0, 3, 32); x.fillRect(0, i * 8, 32, 3); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
  t.magFilter = THREE.NearestFilter;
  return t;
}
