// Interiors of the shop, armory, real-estate office and warehouse, in 3D (the same low-poly kit as the
// village). The furniture is rendered once into a background image; the people and plants are drawn live
// every frame on a transparent canvas on top (with depth-only copies of the counters so they stand behind
// them). The camera is a fixed one-point view, and furniture is placed with screen-pixel helpers so it
// lines up with the HTML controls drawn above (the layout of the design slides).
import * as THREE from 'three';
import { ball, box, cyl, group, itemMesh, mat, rng, shadowy, sign, textTexture, toon } from './kit';
import { makeFolk } from './folk';
import { buildingModel } from './models';
import { stride, type Folk } from './folk';

export type RoomKind = 'shop' | 'armory' | 'realty' | 'box' | 'workshop';
/** how far each menu's HTML is shifted vertically (the `.scene` top offset in main.ts) */
export const ROOM_OFF: Record<RoomKind, number> = { shop: -15, armory: 0, realty: -40, box: 0, workshop: 0 };

const W = 1920, H = 1080, ASP = W / H;
const FOV = 50, TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const CAM_Y = 1.7;
const BACK_FLOOR_SY = 715; // screen y where the floor meets the back wall
const CAM_Z = CAM_Y / ((BACK_FLOOR_SY / (H / 2) - 1) * TAN);
const halfH = (z: number) => (CAM_Z - z) * TAN;
const ROOM_W = 12.6, ROOM_D = CAM_Z + 1;
let ROOM_H = 5.6;

// ---------- screen <-> world helpers ----------
let OFF = 0;
/** world point at screen pixel (sx, sy) (slide coordinates) on the plane at depth z */
function P(sx: number, sy: number, z: number): THREE.Vector3 {
  const h = halfH(z), y = sy + OFF;
  return new THREE.Vector3((sx / (W / 2) - 1) * h * ASP, CAM_Y + (1 - y / (H / 2)) * h, z);
}
/** depth z at which the floor (y = 0) shows at screen y (slide coordinates) */
function zFloor(sy: number) { return CAM_Z - CAM_Y / (((sy + OFF) / (H / 2) - 1) * TAN); }
/** world rect for a screen rect on depth z: returns centre-bottom, width, height */
function rect(x: number, y: number, w: number, h: number, z: number) {
  const a = P(x, y, z), b = P(x + w, y + h, z);
  return { x: (a.x + b.x) / 2, y: b.y, top: a.y, w: b.x - a.x, h: a.y - b.y, l: a.x, r: b.x };
}

// ---------- procedural textures ----------
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, rep: [number, number] = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8;
  return t;
}
function shade(hex: string, k: number) {
  const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString();
}
function noise(x: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, r: () => number) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`;
    x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}
const planks = (base: string, rep: [number, number], seed = 3, vertical = false) => canvasTex(512, 512, (x) => {
  const r = rng(seed), rows = 8, rh = 512 / rows;
  for (let i = 0; i < rows; i++) {
    const off = r() * 512;
    for (let k = -1; k < 2; k++) {
      const len = 512;
      x.fillStyle = shade(base, 0.82 + r() * 0.3);
      const px = off + k * len;
      if (vertical) x.fillRect(i * rh, px, rh, len); else x.fillRect(px, i * rh, len, rh);
      // grain
      x.strokeStyle = 'rgba(40,20,5,.18)'; x.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        x.beginPath();
        const yy = i * rh + 4 + r() * (rh - 8);
        if (vertical) { x.moveTo(yy, px); x.bezierCurveTo(yy + 4, px + 150, yy - 4, px + 350, yy, px + len); }
        else { x.moveTo(px, yy); x.bezierCurveTo(px + 150, yy + 4, px + 350, yy - 4, px + len, yy); }
        x.stroke();
      }
      x.fillStyle = 'rgba(20,10,0,.55)';
      if (vertical) x.fillRect(i * rh, px, rh, 3); else x.fillRect(px, i * rh, 3, rh);
    }
    x.fillStyle = 'rgba(20,10,0,.5)';
    if (vertical) x.fillRect(i * rh, 0, 2, 512); else x.fillRect(0, i * rh, 512, 2);
  }
  noise(x, 512, 512, 3000, 0.08, r);
}, rep);
const bricks = (base: string, mortar: string, rep: [number, number]) => canvasTex(512, 512, (x) => {
  const r = rng(7);
  x.fillStyle = mortar; x.fillRect(0, 0, 512, 512);
  const bh = 32, bw = 96;
  for (let row = 0; row < 512 / bh; row++) {
    const o = (row % 2) * bw / 2;
    for (let c = -1; c < 512 / bw + 1; c++) {
      x.fillStyle = shade(base, 0.75 + r() * 0.4);
      x.fillRect(o + c * bw + 3, row * bh + 3, bw - 6, bh - 6);
      x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(o + c * bw + 3, row * bh + 3, bw - 6, 4);
    }
  }
  noise(x, 512, 512, 6000, 0.12, r);
}, rep);
const plaster = (base: string, rep: [number, number]) => canvasTex(256, 256, (x) => {
  x.fillStyle = base; x.fillRect(0, 0, 256, 256); noise(x, 256, 256, 4000, 0.06, rng(11));
}, rep);
const stripes = (a: string, b: string, rep: [number, number]) => canvasTex(256, 256, (x) => {
  x.fillStyle = a; x.fillRect(0, 0, 256, 256);
  x.fillStyle = b; for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 20, 0, 24, 256);
  x.fillStyle = 'rgba(255,229,153,.35)'; for (let i = 0; i < 4; i++) x.fillRect(i * 64 + 18, 0, 2, 256);
  noise(x, 256, 256, 2000, 0.05, rng(5));
}, rep);
const tiles = (a: string, b: string, rep: [number, number]) => canvasTex(256, 256, (x) => {
  const r = rng(9);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    x.fillStyle = shade((i + j) % 2 ? a : b, 0.93 + r() * 0.12); x.fillRect(i * 128, j * 128, 128, 128);
  }
  x.strokeStyle = 'rgba(60,40,30,.45)'; x.lineWidth = 4;
  for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, 256); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(256, i * 128); x.stroke(); }
  noise(x, 256, 256, 2500, 0.07, r);
}, rep);
const cork = () => canvasTex(256, 256, (x) => {
  const r = rng(13);
  x.fillStyle = '#B98A55'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) { x.fillStyle = r() < 0.5 ? '#8E6236' : '#D2A673'; x.fillRect(r() * 256, r() * 256, 2 + r() * 3, 2 + r() * 3); }
}, [3, 1]);
const rugTex = () => canvasTex(512, 256, (x) => {
  x.fillStyle = '#7A1F1F'; x.fillRect(0, 0, 512, 256);
  x.strokeStyle = '#E8C766'; x.lineWidth = 10; x.strokeRect(18, 18, 476, 220);
  x.strokeStyle = '#1E3F66'; x.lineWidth = 6; x.strokeRect(38, 38, 436, 180);
  x.fillStyle = '#E8C766';
  for (let i = 0; i < 5; i++) { x.save(); x.translate(96 + i * 80, 128); x.rotate(Math.PI / 4); x.fillRect(-18, -18, 36, 36); x.restore(); }
  noise(x, 512, 256, 3000, 0.12, rng(17));
});
const skyTex = (night = false) => canvasTex(256, 256, (x) => {
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, night ? '#F6C27A' : '#8CC8F0'); g.addColorStop(1, night ? '#FBE3B0' : '#E4F3FB');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#7DB46C'; x.beginPath(); x.moveTo(0, 190); x.quadraticCurveTo(80, 150, 150, 180); x.quadraticCurveTo(210, 200, 256, 170); x.lineTo(256, 256); x.lineTo(0, 256); x.fill();
  x.fillStyle = '#5E9A52'; x.beginPath(); x.moveTo(0, 220); x.quadraticCurveTo(120, 190, 256, 225); x.lineTo(256, 256); x.lineTo(0, 256); x.fill();
  x.fillStyle = 'rgba(255,255,255,.9)';
  for (const [cx, cy] of [[60, 60], [180, 90]]) { x.beginPath(); x.ellipse(cx, cy, 30, 10, 0, 0, Math.PI * 2); x.ellipse(cx + 18, cy - 6, 18, 10, 0, 0, Math.PI * 2); x.fill(); }
});

/** a hand-made wooden sign: three planks, nails, and the text burned in (dark, with a carved highlight) */
const woodSignTex = (lines: string[], font: string, w = 1024, h = 320) => canvasTex(w, h, (x) => {
  const r = rng(21), n = 3, ph = h / n;
  for (let i = 0; i < n; i++) {
    const g = x.createLinearGradient(0, i * ph, 0, (i + 1) * ph);
    const base = ['#B9834F', '#A8743F', '#C08A55'][i];
    g.addColorStop(0, shade(base, 1.08)); g.addColorStop(1, shade(base, 0.86));
    x.fillStyle = g; x.fillRect(0, i * ph, w, ph);
    x.strokeStyle = 'rgba(70,35,10,.22)'; x.lineWidth = 1.5;
    for (let k = 0; k < 14; k++) {
      const y = i * ph + 6 + r() * (ph - 12);
      x.beginPath(); x.moveTo(0, y);
      for (let px = 0; px <= w; px += 64) x.lineTo(px, y + Math.sin(px * 0.01 + k) * 3 + (r() - 0.5) * 2);
      x.stroke();
    }
    for (let k = 0; k < 2; k++) { // knots
      const kx = r() * w, ky = i * ph + ph / 2 + (r() - 0.5) * ph * 0.4;
      x.strokeStyle = 'rgba(70,35,10,.35)';
      for (let q = 1; q < 4; q++) { x.beginPath(); x.ellipse(kx, ky, 6 * q, 3 * q, 0, 0, 7); x.stroke(); }
    }
    x.fillStyle = 'rgba(40,18,4,.65)'; x.fillRect(0, i * ph, w, 3); // plank gap
  }
  noise(x, w, h, 5000, 0.1, r);
  // nails
  for (const nx of [26, w - 26]) for (let i = 0; i < n; i++) {
    x.fillStyle = '#4A4038'; x.beginPath(); x.arc(nx, i * ph + ph / 2, 7, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(nx - 2, i * ph + ph / 2 - 2, 2.5, 0, 7); x.fill();
  }
  // burned-in text
  const px = Math.floor((h / lines.length) * 0.62);
  x.font = font.replace('{px}', String(px)); x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const y = (h / lines.length) * (i + 0.5) + px * 0.05;
    x.fillStyle = 'rgba(255,230,190,.45)'; x.fillText(l, w / 2 + 2, y + 3, w * 0.86); // lower carved edge catches light
    x.shadowColor = 'rgba(60,25,5,.8)'; x.shadowBlur = 6;
    x.fillStyle = '#3A1E0C'; x.fillText(l, w / 2, y, w * 0.86);
    x.shadowBlur = 0;
  });
}, [1, 1]);
/** painted navy board with gilded, embossed letters, a gold inlay line and brass screws */
const plaqueTex = (lines: string[], w = 1024, h = 300) => canvasTex(w, h, (x) => {
  const r = rng(41);
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16467A'); g.addColorStop(1, '#0B2E55');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 2;
  for (let k = 0; k < 40; k++) { const y = r() * h; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + 4, w * 0.6, y - 4, w, y + (r() - 0.5) * 6); x.stroke(); }
  noise(x, w, h, 4000, 0.06, r);
  const gold = x.createLinearGradient(0, 0, 0, h); gold.addColorStop(0, '#FFF1B8'); gold.addColorStop(0.45, '#E2B84A'); gold.addColorStop(0.55, '#B8892A'); gold.addColorStop(1, '#F3D57A');
  x.strokeStyle = gold; x.lineWidth = 6; x.strokeRect(22, 22, w - 44, h - 44);
  x.lineWidth = 2; x.strokeRect(34, 34, w - 68, h - 68);
  for (const [sx, sy] of [[12, 12], [w - 12, 12], [12, h - 12], [w - 12, h - 12]]) {
    const sg = x.createRadialGradient(sx - 2, sy - 2, 1, sx, sy, 8); sg.addColorStop(0, '#FFF3C4'); sg.addColorStop(1, '#8A6A20');
    x.fillStyle = sg; x.beginPath(); x.arc(sx, sy, 8, 0, 7); x.fill();
    x.strokeStyle = 'rgba(60,40,10,.8)'; x.lineWidth = 2; x.beginPath(); x.moveTo(sx - 5, sy); x.lineTo(sx + 5, sy); x.stroke();
  }
  const px = Math.floor(((h - 70) / lines.length) * 0.72);
  x.font = `800 ${px}px Georgia, 'Times New Roman', serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  lines.forEach((l, i) => {
    const y = 35 + ((h - 70) / lines.length) * (i + 0.5) + px * 0.04;
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillText(l, w / 2 + 4, y + 5, w * 0.84); // cast shadow of the raised letters
    x.fillStyle = '#7A5A16'; x.fillText(l, w / 2 + 1.5, y + 2, w * 0.84); // bevel
    x.fillStyle = gold; x.fillText(l, w / 2, y, w * 0.84);
  });
});
const darkPlanks = (rep: [number, number]) => planks('#7A5636', rep, 31, true);
const blobTex = canvasTex(64, 64, (x) => {
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
});

// ---------- the scene being built: S = baked once, L = drawn live ----------
let S: THREE.Scene, L: THREE.Scene;
let ticks: ((t: number, dt: number) => void)[] = [];
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });
/** add to the baked scene, and a depth-only copy to the live one so live actors hide behind it */
function solid<T extends THREE.Object3D>(o: T): T {
  S.add(o);
  const c = o.clone(true);
  c.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = depthOnly; });
  c.renderOrder = -1;
  L.add(c);
  return o;
}
function blob(r: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.01; L.add(m);
  return m;
}
const camAngle = (x: number, z: number) => Math.atan2(-x, CAM_Z - z);

// ---------- shared pieces ----------
function plane(w: number, h: number, m: THREE.Material) {
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.receiveShadow = true; return p;
}
function texMat(t: THREE.Texture, rough = 0.85, extra: THREE.MeshStandardMaterialParameters = {}) { return toon({ map: t, roughness: rough, ...extra }); }
const metal = (c: string, rough = 0.42, metalness = 0.55) => toon({ color: c, roughness: rough, metalness, flatShading: true });

interface Shell { back: THREE.Material; side?: THREE.Material; floor: THREE.Material; ceil: THREE.Material; wainscot?: THREE.Material; wainH?: number }
function shell(s: Shell) {
  const g = new THREE.Group();
  const back = plane(ROOM_W, ROOM_H, s.back); back.position.set(0, ROOM_H / 2, 0); g.add(back);
  for (const side of [-1, 1]) {
    const w = plane(ROOM_D, ROOM_H, s.side ?? s.back); w.rotation.y = -side * Math.PI / 2; w.position.set(side * ROOM_W / 2, ROOM_H / 2, ROOM_D / 2); g.add(w);
  }
  const fl = plane(ROOM_W, ROOM_D, s.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, ROOM_D / 2); g.add(fl);
  const ce = plane(ROOM_W, ROOM_D, s.ceil); ce.rotation.x = Math.PI / 2; ce.position.set(0, ROOM_H, ROOM_D / 2); g.add(ce);
  if (s.wainscot) {
    const wh = s.wainH ?? 1.1;
    const wb = box(ROOM_W, wh, 0.06, '#000', [0, 0, 0.03]); wb.material = s.wainscot; g.add(wb);
    for (const side of [-1, 1]) {
      const ws = box(0.06, wh, ROOM_D, '#000', [side * (ROOM_W / 2 - 0.03), 0, ROOM_D / 2]); ws.material = s.wainscot; g.add(ws);
    }
    g.add(box(ROOM_W, 0.06, 0.12, '#5A3A22', [0, wh, 0.06]));
    for (const side of [-1, 1]) g.add(box(0.12, 0.06, ROOM_D, '#5A3A22', [side * (ROOM_W / 2 - 0.06), wh, ROOM_D / 2]));
  }
  g.add(box(ROOM_W, 0.14, 0.05, '#4A2F1C', [0, 0, 0.07]));
  for (const side of [-1, 1]) g.add(box(0.14, ROOM_H, 0.14, '#4A2F1C', [side * (ROOM_W / 2 - 0.07), 0, 0.07]));
  g.add(box(ROOM_W, 0.16, 0.16, '#4A2F1C', [0, ROOM_H - 0.16, 0.08]));
  return g;
}
function beams(color: string, n = 4) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) g.add(box(ROOM_W, 0.28, 0.3, color, [0, ROOM_H - 0.28, 0.6 + i * 2.6]));
  return g;
}
function windowOnSide(side: -1 | 1, z0: number, z1: number, y0: number, y1: number, frame = '#F3EDE2', night = false) {
  const g = new THREE.Group(), x = side * (ROOM_W / 2 - 0.02), w = z1 - z0, h = y1 - y0;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: skyTex(night) }));
  sky.rotation.y = -side * Math.PI / 2; sky.position.set(x - side * 0.01, (y0 + y1) / 2, (z0 + z1) / 2); g.add(sky);
  const fx = x - side * 0.06;
  g.add(box(0.12, 0.12, w + 0.2, frame, [fx, y0 - 0.1, (z0 + z1) / 2]), box(0.12, 0.12, w + 0.2, frame, [fx, y1, (z0 + z1) / 2]));
  g.add(box(0.12, h, 0.12, frame, [fx, y0, z0 - 0.04]), box(0.12, h, 0.12, frame, [fx, y0, z1 + 0.04]));
  g.add(box(0.08, h, 0.06, frame, [fx, y0, (z0 + z1) / 2]), box(0.08, 0.06, w, frame, [fx, (y0 + y1) / 2, (z0 + z1) / 2]));
  g.add(box(0.3, 0.06, w + 0.4, frame, [x - side * 0.15, y0 - 0.16, (z0 + z1) / 2]));
  return g;
}
function pendant(x: number, z: number, drop: number, shade0 = '#2E4D3A') {
  const g = new THREE.Group();
  g.add(cyl(0.012, 0.012, drop, '#222', [x, ROOM_H - drop, z], 4));
  const sh = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 16, 1, true), toon({ color: shade0, side: THREE.DoubleSide, roughness: 0.5 }));
  sh.position.set(x, ROOM_H - drop - 0.1, z); g.add(sh);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#FFF4D2' }));
  bulb.position.set(x, ROOM_H - drop - 0.22, z); g.add(bulb);
  const pl = new THREE.PointLight('#FFD9A0', 9, 9, 1.6); pl.position.set(x, ROOM_H - drop - 0.35, z); g.add(pl);
  return g;
}
function pot(s: number, color = '#B5643C') {
  return group(cyl(0.22 * s, 0.15 * s, 0.38 * s, color, [0, 0, 0], 16), cyl(0.245 * s, 0.245 * s, 0.07 * s, shade(color, 0.85), [0, 0.36 * s, 0], 16), cyl(0.21 * s, 0.21 * s, 0.02 * s, '#3E2B1E', [0, 0.41 * s, 0], 16));
}
/** potted leafy plant, swaying live */
function plant(at: THREE.Vector3, s = 1, seed = 2) {
  const r = rng(seed);
  const p = pot(s); p.position.copy(at); solid(p);
  const leaves = new THREE.Group(); leaves.position.set(at.x, at.y + 0.42 * s, at.z); L.add(leaves);
  const lm = [mat('#3E8A3E', { flat: false, rough: 0.6 }), mat('#58A84A', { flat: false, rough: 0.6 }), mat('#2F7234', { flat: false, rough: 0.6 })];
  const stems: THREE.Object3D[] = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + r() * 0.4, tilt = 0.25 + r() * 0.75, len = (0.55 + r() * 0.45) * s;
    const stem = new THREE.Group(); stem.rotation.set(0, -a, 0);
    const arm = new THREE.Group(); arm.rotation.z = -tilt; stem.add(arm);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), lm[i % 3]);
    leaf.scale.set(0.13 * s, len, 0.04 * s); leaf.position.y = len * 0.5; leaf.rotation.x = 0.15;
    arm.add(leaf); leaves.add(stem); stem.userData.k = r() * 6; stems.push(arm);
  }
  ticks.push((t) => {
    leaves.rotation.z = Math.sin(t * 0.9 + seed) * 0.05; leaves.rotation.x = Math.sin(t * 0.7 + seed) * 0.035;
    stems.forEach((a, i) => (a.rotation.x = Math.sin(t * 1.6 + i) * 0.06));
  });
  return leaves;
}
/** potted cactus with arms and a flower, wobbling live */
function cactus(at: THREE.Vector3, s = 1) {
  const p = pot(s, '#C77B4A'); p.position.copy(at); solid(p);
  const g = new THREE.Group(); g.position.set(at.x, at.y + 0.42 * s, at.z); L.add(g);
  const cm = mat('#4E9A4A', { flat: false, rough: 0.55 });
  const seg = (rad: number, h: number) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, h, 6, 12), cm);
    return m;
  };
  const trunk = seg(0.12 * s, 0.7 * s); trunk.position.y = 0.45 * s; g.add(trunk);
  const armL = new THREE.Group(); armL.position.set(-0.12 * s, 0.4 * s, 0); g.add(armL);
  const a1 = seg(0.065 * s, 0.14 * s); a1.rotation.z = Math.PI / 2; a1.position.x = -0.08 * s; armL.add(a1);
  const a2 = seg(0.065 * s, 0.22 * s); a2.position.set(-0.17 * s, 0.13 * s, 0); armL.add(a2);
  const armR = new THREE.Group(); armR.position.set(0.12 * s, 0.6 * s, 0); g.add(armR);
  const b1 = seg(0.06 * s, 0.1 * s); b1.rotation.z = Math.PI / 2; b1.position.x = 0.07 * s; armR.add(b1);
  const b2 = seg(0.06 * s, 0.16 * s); b2.position.set(0.14 * s, 0.1 * s, 0); armR.add(b2);
  // ribs + spines
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (let k = 0; k < 6; k++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.008 * s, 0.05 * s, 3), mat('#F3EBC8'));
      sp.position.set(Math.cos(a) * 0.125 * s, (0.18 + k * 0.12) * s, Math.sin(a) * 0.125 * s);
      sp.rotation.set(Math.sin(a) * 1.4, 0, -Math.cos(a) * 1.4); g.add(sp);
    }
  }
  const fl = new THREE.Group(); fl.position.y = 0.94 * s; g.add(fl);
  for (let i = 0; i < 6; i++) { const pe = ball(0.04 * s, '#FF6F91', [Math.cos(i) * 0.04 * s, 0, Math.sin(i) * 0.04 * s], 1, [1, 0.5, 1]); fl.add(pe); }
  fl.add(ball(0.025 * s, '#FFD966', [0, 0.02 * s, 0], 1));
  ticks.push((t) => {
    g.rotation.z = Math.sin(t * 1.3) * 0.06; g.rotation.x = Math.sin(t * 0.9 + 1) * 0.03;
    armL.rotation.z = Math.sin(t * 1.7) * 0.12; armR.rotation.z = -Math.sin(t * 1.5 + 0.5) * 0.12;
    fl.rotation.y = t * 0.4;
  });
}
function frame(w: number, h: number, inner: THREE.Material, color = '#6B4A2B') {
  const g = group(box(w, h, 0.06, color));
  const p = plane(w - 0.14, h - 0.14, inner); p.position.set(0, h / 2, 0.035); g.add(p);
  return g;
}
function crate(w: number, h: number, d: number, item: Parameters<typeof itemMesh>[0] | null, seed: number, color = '#A8774A') {
  const g = new THREE.Group(), r = rng(seed);
  for (const y of [0, h * 0.55]) g.add(box(w, h * 0.4, d, color, [0, y, 0]));
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) g.add(box(0.06, h, d + 0.02, shade(color, 0.82), [x, 0, 0]));
  if (item) for (let i = 0; i < 10; i++) {
    const m = itemMesh(item, 1.6 + r() * 0.3);
    m.position.set((r() - 0.5) * (w - 0.2), h - 0.05 + r() * 0.06, (r() - 0.5) * (d - 0.15));
    m.rotation.set((r() - 0.5) * 1.2, r() * 6, (r() - 0.5) * 1.2);
    if (item === 'carrot') m.rotation.z = Math.PI / 2 * (r() < 0.5 ? 1 : -1);
    g.add(m);
  }
  return g;
}
/** a person who lives in the live layer; returns the folk + its blob shadow */
function person(opts: Parameters<typeof makeFolk>[0], x: number, z: number, topY: number) {
  const f = makeFolk(opts);
  f.root.scale.setScalar(topY / 0.92);
  f.root.position.set(x, 0, z);
  f.root.rotation.y = camAngle(x, z);
  L.add(f.root);
  const sh = blob(0.42 * topY / 0.92 * 0.9); sh.position.set(x, 0.01, z);
  return { f, sh };
}
const ease = (k: number) => k * k * (3 - 2 * k);

// ---------- rooms ----------
function shopRoom() {
  S.add(shell({
    back: texMat(plaster('#F4ECDC', [4, 2])), floor: texMat(tiles('#F1E6CF', '#B5553A', [9, 9]), 0.6),
    ceil: texMat(planks('#C79A6B', [3, 4], 4)), wainscot: texMat(planks('#8A5A36', [3, 0.5], 6, true)), wainH: 1.2,
  }));
  S.add(beams('#6E4A2D'));
  S.add(windowOnSide(-1, 2.2, 5.2, 1.4, 3.6));
  const zs = 0.65, l = P(600, 0, zs).x, r = P(1310, 0, zs).x, top = P(0, 255, zs).y, w = r - l, cx = (l + r) / 2;
  const wood = '#7A4E2E';
  S.add(box(w, top, 0.06, '#5E3B22', [cx, 0, 0.12]));
  for (const x of [l + 0.06, r - 0.06]) S.add(box(0.12, top, zs, wood, [x, 0, zs / 2]));
  S.add(box(w + 0.2, 0.12, zs + 0.1, wood, [cx, top, zs / 2]));
  for (const sy of [428, 573, 700]) {
    const y = P(0, sy + 4, zs).y;
    S.add(box(w - 0.1, 0.07, zs, '#8E5D36', [cx, y - 0.035, zs / 2]), box(w - 0.1, 0.1, 0.03, '#6A4226', [cx, y - 0.1, zs]));
  }
  const fz = zFloor(860), lc = P(355, 0, fz).x;
  for (const [i, it] of (['carrot', 'potato', 'apple'] as const).entries()) {
    const c = crate(0.75, 0.42, 0.55, it, 20 + i); c.position.set(lc + i * 0.1, i * 0.45, fz - 0.4 - i * 0.05); S.add(c);
  }
  plant(new THREE.Vector3(ROOM_W / 2 - 0.7, 0, 1.4), 1.4, 4);
  const cb = rect(330, 250, 240, 170, 0.05);
  S.add(sign(cb.w, cb.h, 0.06, '#6B4A2B', textTexture(['오늘의', '신선 채소!'], '#2F3B33', '#F3F0E6', 512, 360, "700 {px}px 'Noto Sans KR', Inter, system-ui, sans-serif"), [cb.x, cb.y, 0.05]));
  // counter (solid: the clerk stands behind it) + register
  const kz = zFloor(866), k = rect(1322, 697, 223, 169, kz);
  solid(box(k.w, k.h, 0.8, '#7A4E2E', [k.x, 0, kz - 0.4]));
  solid(box(k.w + 0.16, 0.08, 0.9, '#B08155', [k.x, k.h, kz - 0.42]));
  for (let i = 0; i < 4; i++) S.add(box(k.w - 0.1, 0.03, 0.02, '#5E3B22', [k.x, 0.12 + i * (k.h - 0.2) / 3, kz + 0.005]));
  const reg = group(box(0.5, 0.18, 0.4, '#3B3B3B'), box(0.42, 0.22, 0.06, '#2A2A2A', [0, 0.18, -0.12]), box(0.36, 0.08, 0.3, '#C9C9C9', [0, 0.18, 0.05]));
  reg.scale.setScalar(0.8); reg.position.set(k.r - 0.25, k.h + 0.08, kz - 0.5); solid(reg);
  // the clerk: busies herself behind the counter, steps aside, looks around, waves now and then
  const cz = kz - 1.15, x0 = P(1420, 0, cz).x;
  const { f, sh } = person({ torso: '#E87373', hair: 'bob' }, x0, cz, P(0, 470, cz).y);
  ticks.push((t) => {
    const T = 11, q = t % T;
    // 0-3 idle · 3-4.2 step left · 4.2-7 tidy shelf behind · 7-8.2 step back · rest idle
    const off = q < 3 ? 0 : q < 4.2 ? ease((q - 3) / 1.2) : q < 7 ? 1 : q < 8.2 ? 1 - ease((q - 7) / 1.2) : 0;
    const walking = (q > 3 && q < 4.2) || (q > 7 && q < 8.2);
    f.root.position.x = x0 - off * 0.55;
    sh.position.x = f.root.position.x;
    const face = camAngle(f.root.position.x, cz);
    const want = walking ? (q < 5 ? -Math.PI / 2 : Math.PI / 2) : q > 4.6 && q < 6.6 ? Math.PI : face + Math.sin(t * 0.6) * 0.3;
    let d = want - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    f.root.rotation.y += d * 0.12;
    stride(f, t * 9, walking, t);
    if (q > 4.8 && q < 6.4) { f.armR.rotation.x = -2.2 + Math.sin(t * 6) * 0.2; f.armL.rotation.x = -1.8 + Math.cos(t * 6) * 0.2; }
    else if (q > 9 && q < 10.4) f.armR.rotation.z = -2.3 + Math.sin(t * 11) * 0.35;
    else f.armR.rotation.z = 0;
    f.head.rotation.y = Math.sin(t * 0.8) * 0.25;
  });
  S.add(pendant(P(800, 0, 2.5).x, 2.5, 1.2), pendant(P(1420, 0, 3).x, 3, 1.1));
  const tz = zFloor(990), t = rect(600, 880, 548, 110, tz);
  S.add(box(t.w, 0.08, 1.0, '#9A6A42', [t.x, P(0, 878, tz).y - 0.08, tz - 0.5]));
}

function armoryRoom() {
  S.add(shell({
    back: texMat(bricks('#8E4A33', '#5C4A3E', [5, 3])), floor: texMat(planks('#6A4429', [5, 6], 8)),
    ceil: texMat(planks('#4A3020', [3, 4], 9)),
  }));
  S.add(beams('#3A2516'));
  S.add(windowOnSide(-1, 3.2, 5.0, 2.4, 3.8, '#4A3020'));
  // the shop sign: real planks with the name burned in, hanging on two chains
  const sg = rect(300, 128, 440, 140, 0.6);
  const board = sign(sg.w, sg.h, 0.12, '#8A5A32', woodSignTex(["Brandon's Armory"], "italic 800 {px}px Georgia, 'Times New Roman', serif"), [sg.x, sg.y, 0.6]);
  board.rotation.z = -0.015; S.add(board);
  for (const x of [sg.l + 0.45, sg.r - 0.45]) {
    for (let y = sg.top; y < ROOM_H; y += 0.09) {
      const link = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.01, 6, 10), metal('#4A4A4A'));
      link.position.set(x, y + 0.04, 0.6); link.rotation.y = (Math.round((y - sg.top) / 0.09) % 2) * Math.PI / 2; S.add(link);
    }
  }
  // weapon rack: a pegboard with a hook for each recipe (the HTML items hang on it)
  const rz = zFloor(800), rk = rect(383, 314, 218, 486, rz);
  S.add(box(rk.w, rk.h, 0.12, '#6E4429', [rk.x, rk.y, rz - 0.1]));
  for (const x of [rk.l + 0.05, rk.r - 0.05]) S.add(box(0.12, rk.top + 0.1, 0.2, '#4A2F1C', [x, 0, rz - 0.1]));
  S.add(box(rk.w + 0.2, 0.12, 0.26, '#4A2F1C', [rk.x, rk.top, rz - 0.1]));
  for (let k = 0; k < 5; k++) {
    const hp = P(405 + (k % 2) * 92 + 43, 324 + Math.floor(k / 2) * 144 + 22, rz);
    const hook = group(cyl(0.02, 0.02, 0.12, '#5A5F66', [0, 0, 0], 6));
    hook.rotation.x = Math.PI / 2; hook.position.set(hp.x, hp.y, rz - 0.04); S.add(hook);
  }
  // work board behind the material slots
  const wb = rect(790, 262, 406, 340, 0.05);
  S.add(box(wb.w, wb.h, 0.08, '#7A4E2E', [wb.x, wb.y, 0.04]));
  S.add(box(wb.w + 0.12, 0.1, 0.14, '#4A2F1C', [wb.x, wb.top, 0.07]), box(wb.w + 0.12, 0.1, 0.14, '#4A2F1C', [wb.x, wb.y - 0.1, 0.07]));
  for (const [sx, it, rot] of [[640, 'sword', 0.3], [735, 'spear', -0.15]] as const) {
    const m = itemMesh(it, 3.2); const p = P(sx, 520, 0.1); m.position.set(p.x, p.y, 0.1); m.rotation.z = rot; S.add(m);
  }
  const sh = itemMesh('shield', 2.6); const sp = P(690, 340, 0.12); sh.position.set(sp.x, sp.y - 0.4, 0.12); S.add(sh);
  // anvil on a stump
  const az = zFloor(821), an = rect(651, 655, 255, 166, az);
  const anvil = group(
    cyl(an.w * 0.28, an.w * 0.3, an.h * 0.35, '#6A4429', [0, 0, 0], 12),
    box(an.w * 0.5, an.h * 0.18, 0.5, '#000', [0, an.h * 0.35, 0]),
    box(an.w * 0.28, an.h * 0.22, 0.3, '#000', [0, an.h * 0.53, 0]),
    box(an.w * 0.78, an.h * 0.25, 0.42, '#000', [0, an.h * 0.75, 0]),
  );
  for (const c of anvil.children.slice(1)) (c as THREE.Mesh).material = metal('#3C4248');
  const horn = new THREE.Mesh(new THREE.ConeGeometry(an.h * 0.12, an.w * 0.35, 10), metal('#3C4248'));
  horn.rotation.z = Math.PI / 2; horn.position.set(-an.w * 0.55, an.h * 0.88, 0); anvil.add(shadowy(horn));
  anvil.position.set(an.x, 0, az - 0.3); solid(anvil);
  // chimney + furnace with glowing lava
  const fz = zFloor(785), fu = rect(1337, 621, 280, 164, fz);
  const brick = texMat(bricks('#7A3E2A', '#3E3430', [1.5, 1]));
  const fb = box(fu.w, fu.h, 1.3, '#000', [fu.x, 0, fz - 0.65]); fb.material = brick; solid(fb);
  const ch = rect(1384, 153, 187, 468, fz - 0.9);
  const cbx = box(ch.w, ROOM_H - ch.y, 0.9, '#000', [ch.x, ch.y, fz - 0.9 - 0.2]);
  cbx.material = texMat(bricks('#7A3E2A', '#3E3430', [1, 4])); S.add(cbx);
  S.add(box(ch.w + 0.3, 0.16, 1.1, '#3E3430', [ch.x, ch.y - 0.08, fz - 1.1]));
  const lv = rect(1384, 705, 187, 70, fz + 0.01);
  const mouth = plane(lv.w, lv.h, new THREE.MeshBasicMaterial({ color: '#1A0E08' })); mouth.position.set(lv.x, lv.y + lv.h / 2, fz + 0.005); S.add(mouth);
  const lava = plane(lv.w * 0.9, lv.h * 0.55, new THREE.MeshBasicMaterial({ map: canvasTex(128, 64, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, '#FFE08A'); g.addColorStop(0.5, '#FF8A1E'); g.addColorStop(1, '#C93A12');
    x.fillStyle = g; x.fillRect(0, 0, 128, 64);
    const r = rng(3); for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,240,180,.6)'; x.beginPath(); x.arc(r() * 128, r() * 64, 2 + r() * 5, 0, 7); x.fill(); }
  }) }));
  lava.position.set(lv.x, lv.y + lv.h * 0.3, fz + 0.01); S.add(lava);
  const glow = new THREE.PointLight('#FF8A2A', 22, 9, 1.4); glow.position.set(lv.x, lv.y + 0.5, fz + 0.7); glow.castShadow = true; glow.shadow.mapSize.set(1024, 1024); S.add(glow);
  const lglow = new THREE.PointLight('#FF8A2A', 14, 7, 1.4); lglow.position.copy(glow.position); L.add(lglow);
  // live fire in the furnace mouth: flickering flame tongues + rising embers + a light that breathes
  const fire = new THREE.Group(); fire.position.set(lv.x, lv.y + 0.02, fz + 0.04); L.add(fire);
  const fireMats = ['#FFF3B0', '#FFC23A', '#FF7A1A', '#E8400C'].map((c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  const tongues: THREE.Mesh[] = [];
  const fr = rng(17);
  for (let i = 0; i < 22; i++) {
    const layer = i % 4;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.07 + (3 - layer) * 0.02, 0.4, 7, 1, true), fireMats[3 - layer]);
    m.position.set((fr() - 0.5) * lv.w * 0.85, 0, -0.02 - layer * 0.005);
    m.userData = { ph: fr() * 6.28, sp: 5 + fr() * 6, h: 0.18 + (3 - layer) * 0.06 + fr() * 0.12 };
    fire.add(m); tongues.push(m);
  }
  const embers: THREE.Mesh[] = [];
  const emMat = new THREE.MeshBasicMaterial({ color: '#FFB347', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let i = 0; i < 16; i++) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 4), emMat.clone());
    e.userData = { x: (fr() - 0.5) * lv.w * 0.8, k: fr(), sp: 0.35 + fr() * 0.4 };
    fire.add(e); embers.push(e);
  }
  ticks.push((t) => {
    for (const m of tongues) {
      const u = m.userData as { ph: number; sp: number; h: number };
      const f = 0.65 + 0.35 * Math.sin(t * u.sp + u.ph) + 0.15 * Math.sin(t * u.sp * 2.3 + u.ph * 2);
      m.scale.set(1 + 0.15 * Math.sin(t * 7 + u.ph), (u.h / 0.4) * f, 1);
      m.position.y = (u.h * f) / 2;
      m.rotation.z = Math.sin(t * 3 + u.ph) * 0.12;
    }
    for (const e of embers) {
      const u = e.userData as { x: number; k: number; sp: number };
      const k = (t * u.sp + u.k) % 1;
      e.position.set(u.x + Math.sin(k * 9 + u.k * 20) * 0.08, k * 1.1, 0.05);
      (e.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    }
    lglow.intensity = 14 + Math.sin(t * 9) * 3 + Math.sin(t * 23) * 2;
  });
  // the smith walks between the anvil (hammering) and the forge (stoking the fire)
  const zA = zFloor(845), zB = zFloor(800);
  const A = new THREE.Vector3(P(985, 0, zA).x, 0, zA), B = new THREE.Vector3(P(1245, 0, zB).x, 0, zB);
  const smTop = P(0, 600, zA).y;
  const { f, sh: ssh } = person({ check: true, hair: 'bandana', beard: true }, A.x, A.z, smTop);
  const hammer = group(box(0.035, 0.26, 0.035, '#8B5E3C', [0, -0.26, 0]), box(0.15, 0.08, 0.08, '#555555', [0, -0.3, 0]));
  hammer.position.set(0.07, -0.14, 0.02); hammer.rotation.x = Math.PI / 2; f.armR.add(hammer);
  const toAnvil = Math.atan2(-1, 0.15), toForge = Math.atan2(0.9, -0.5);
  ticks.push((t) => {
    const T = 14, q = t % T;
    // 0-5 hammer at the anvil · 5-6.6 walk to the forge · 6.6-10.4 stoke · 10.4-12 walk back · 12-14 look around
    const k = q < 5 ? 0 : q < 6.6 ? ease((q - 5) / 1.6) : q < 10.4 ? 1 : q < 12 ? 1 - ease((q - 10.4) / 1.6) : 0;
    const walking = (q > 5 && q < 6.6) || (q > 10.4 && q < 12);
    f.root.position.lerpVectors(A, B, k); ssh.position.set(f.root.position.x, 0.01, f.root.position.z);
    let want: number;
    if (walking) want = q < 8 ? Math.atan2(B.x - A.x, B.z - A.z) : Math.atan2(A.x - B.x, A.z - B.z);
    else if (q < 5) want = toAnvil; else if (q < 10.4) want = toForge; else want = camAngle(f.root.position.x, f.root.position.z) + Math.sin(t * 0.8) * 0.4;
    let d = want - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    f.root.rotation.y += d * 0.12;
    stride(f, t * 9, walking, t);
    f.body.rotation.x = 0;
    if (q < 5) { // raise slowly, strike fast
      const ph = (q % 0.85) / 0.85, lift = ph < 0.72 ? ph / 0.72 : 1 - (ph - 0.72) / 0.1;
      f.armR.rotation.x = -0.2 - Math.max(0, lift) * 2.1;
      if (ph > 0.72 && ph < 0.86) f.body.rotation.x = 0.12;
    } else if (q > 6.6 && q < 10.4) { // poke the coals
      f.armR.rotation.x = -1.2 + Math.sin(t * 5) * 0.35; f.armL.rotation.x = -0.9 + Math.sin(t * 5 + 1) * 0.3;
      f.body.rotation.x = 0.15;
    }
    f.head.rotation.y = walking ? 0 : Math.sin(t * 1.1) * 0.2;
  });
  const bz = zFloor(760) - 2.5, bxp = P(1240, 0, bz).x;
  S.add(Object.assign(group(cyl(0.38, 0.34, 0.95, '#7A4E2E', [0, 0, 0], 14), cyl(0.395, 0.395, 0.05, '#3C4248', [0, 0.2, 0], 14), cyl(0.395, 0.395, 0.05, '#3C4248', [0, 0.72, 0], 14)), {}).translateX(bxp).translateZ(bz));
  S.add(pendant(P(960, 0, 3).x, 3, 1.4, '#2A2A2A'));
}

function realtyRoom() {
  S.add(shell({
    back: texMat(stripes('#1F5E9E', '#2A6DB0', [6, 3])), floor: texMat(planks('#9A6A42', [5, 6], 12)),
    ceil: texMat(plaster('#F1EEE6', [3, 3])), wainscot: texMat(planks('#5E3B22', [3, 0.5], 14, true)), wainH: 1.0,
  }));
  S.add(windowOnSide(-1, 2.0, 5.0, 1.3, 3.6, '#F3EDE2'));
  // the agency sign: a painted board bolted flat to the wall, in a moulded frame, lit by two brass lamps
  const sg = rect(330, 120, 548, 164, 0.1);
  S.add(sign(sg.w, sg.h, 0.08, '#0B2E55', plaqueTex(['REAL ESTATE', 'AGENCY']), [sg.x, sg.y, 0.1]));
  const mould = '#C9A23A';
  S.add(box(sg.w + 0.2, 0.1, 0.16, mould, [sg.x, sg.top, 0.1]), box(sg.w + 0.2, 0.1, 0.16, mould, [sg.x, sg.y - 0.1, 0.1]));
  for (const x of [sg.l - 0.05, sg.r + 0.05]) S.add(box(0.1, sg.h + 0.2, 0.16, mould, [x, sg.y - 0.1, 0.1]));
  for (const x of [sg.l + sg.w * 0.22, sg.r - sg.w * 0.22]) {
    const arm = group(box(0.14, 0.14, 0.06, '#B8892A', [0, 0, 0]), cyl(0.018, 0.018, 0.5, '#B8892A', [0, 0.05, 0.25], 6));
    (arm.children[1] as THREE.Mesh).rotation.x = Math.PI / 2;
    const shadeM = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 12, 1, true), metal('#2E4D3A', 0.4, 0.4));
    shadeM.position.set(0, 0.02, 0.5); shadeM.rotation.x = -0.6; arm.add(shadeM);
    arm.position.set(x, sg.top + 0.16, 0.12); S.add(arm);
    const spot = new THREE.SpotLight('#FFE6B0', 6, 3, 0.7, 0.6, 1.5); spot.position.set(x, sg.top + 0.1, 0.62); spot.target.position.set(x, sg.y + sg.h / 2, 0.1); S.add(spot, spot.target);
  }
  const cb = rect(420, 325, 1110, 365, 0.05);
  const board = plane(cb.w, cb.h, texMat(cork(), 0.95)); board.position.set(cb.x, cb.y + cb.h / 2, 0.06); S.add(board);
  const fr = '#6B4A2B';
  S.add(box(cb.w + 0.2, 0.1, 0.1, fr, [cb.x, cb.top, 0.06]), box(cb.w + 0.2, 0.1, 0.1, fr, [cb.x, cb.y - 0.1, 0.06]));
  for (const x of [cb.l - 0.05, cb.r + 0.05]) S.add(box(0.1, cb.h + 0.2, 0.1, fr, [x, cb.y - 0.1, 0.06]));
  // desk (solid) + things on it
  const dz = zFloor(870), dk = rect(1352, 702, 223, 168, dz);
  solid(box(dk.w + 0.3, 0.08, 1.0, '#8A5634', [dk.x, dk.h - 0.08, dz - 0.5]));
  solid(box(dk.w + 0.1, dk.h - 0.08, 0.06, '#6E4429', [dk.x, 0, dz - 0.04]));
  for (const x of [dk.l + 0.05, dk.r - 0.05]) solid(box(0.14, dk.h - 0.08, 0.9, '#5E3B22', [x, 0, dz - 0.5]));
  const lamp = group(cyl(0.12, 0.14, 0.04, '#2E4D3A'), cyl(0.015, 0.015, 0.45, '#C9A23A', [0, 0.04, 0], 6));
  const lshade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.18, 14, 1, true), toon({ color: '#2E7D4F', side: THREE.DoubleSide }));
  lshade.position.y = 0.5; lamp.add(lshade);
  const lb = new THREE.PointLight('#FFE0A8', 3, 3, 1.5); lb.position.y = 0.4; lamp.add(lb);
  lamp.position.set(dk.l + 0.3, dk.h, dz - 0.6); solid(lamp);
  const papers = group(box(0.42, 0.02, 0.3, '#FAFAF5'), box(0.4, 0.02, 0.3, '#F0EBDD', [0.03, 0.02, 0.02]));
  papers.position.set(dk.x + 0.1, dk.h, dz - 0.35); papers.rotation.y = 0.2; S.add(papers);
  const house = buildingModel('realty', 5); house.scale.setScalar(0.22);
  for (const n of ['agent', 'sparks']) { const o = house.getObjectByName(n); if (o) o.visible = false; }
  house.position.set(dk.r - 0.4, dk.h, dz - 0.55); house.rotation.y = -0.5; S.add(house);
  // the agent paces behind the desk, stops to face you, adjusts his glasses
  const az = dz - 1.0, xa = P(1395, 0, az).x, xb = P(1515, 0, az).x;
  const { f, sh } = person({ torso: '#6AA84F', glasses: true, hair: 'side' }, xb, az, P(0, 575, az).y);
  ticks.push((t) => {
    const T = 12, q = t % T;
    // walk a→b, pause, walk b→a, pause
    const k = q < 3 ? ease(q / 3) : q < 6 ? 1 : q < 9 ? 1 - ease((q - 6) / 3) : 0;
    const walking = (q > 0.1 && q < 2.9) || (q > 6.1 && q < 8.9);
    const x = xb + (xa - xb) * k;
    f.root.position.x = x; sh.position.x = x;
    const want = walking ? (q < 3 ? -Math.PI / 2 : Math.PI / 2) : camAngle(x, az) + Math.sin(t * 0.7) * 0.25;
    let d = want - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    f.root.rotation.y += d * 0.1;
    stride(f, t * 8, walking, t);
    if (!walking && ((q > 3.8 && q < 4.8) || (q > 9.8 && q < 10.6))) { f.armR.rotation.x = -2.6; f.armR.rotation.z = 0.5; } // push up the glasses
    else { f.armR.rotation.z = 0; }
    f.head.rotation.y = walking ? 0 : Math.sin(t * 1.1) * 0.2;
  });
  const rug = plane(5.5, 2.6, texMat(rugTex(), 0.95)); rug.rotation.x = -Math.PI / 2; rug.position.set(-0.6, 0.01, zFloor(900) - 0.6); S.add(rug);
  const cz = 1.4, cx = P(340, 0, cz).x + 0.5;
  const cab = group(box(0.9, 1.5, 0.7, '#7E8891'));
  for (let i = 0; i < 3; i++) cab.add(box(0.8, 0.42, 0.02, '#9AA3AA', [0, 0.08 + i * 0.47, 0.36]), box(0.2, 0.04, 0.03, '#3C4248', [0, 0.32 + i * 0.47, 0.38]));
  (cab.children as THREE.Mesh[]).forEach((c) => { c.material = metal((c.material as THREE.MeshStandardMaterial).color.getStyle(), 0.5, 0.3); });
  cab.position.set(cx, 0, cz); solid(cab);
  cactus(new THREE.Vector3(cx, 1.5, cz), 0.75);
  const pic = frame(1.6, 1.1, new THREE.MeshBasicMaterial({ map: skyTex(true) }), '#C9A23A');
  pic.rotation.y = -Math.PI / 2; pic.position.set(ROOM_W / 2 - 0.05, 2.2, 3.5); S.add(pic);
  cactus(new THREE.Vector3(ROOM_W / 2 - 0.7, 0, zFloor(830) - 0.4), 1.5);
  S.add(pendant(P(1000, 0, 4).x, 4, 0.8, '#E8E2D2'), pendant(P(1350, 0, 4).x, 4, 0.8, '#E8E2D2'));
}

/** warehouse: plank walls, sacks, barrels, and a big 3×3 crate rack whose cubbies hold the stored items */
export const BOX_CELL = { x0: 600, y0: 150, w: 230, h: 200, gap: 18 };
function boxRoom() {
  S.add(shell({
    back: texMat(darkPlanks([4, 2])), side: texMat(darkPlanks([6, 2])), floor: texMat(planks('#8A6440', [5, 6], 33)),
    ceil: texMat(planks('#5A4028', [3, 4], 34)),
  }));
  S.add(beams('#4A3220', 5));
  for (let i = 0; i < 4; i++) S.add(box(0.26, ROOM_H, 0.26, '#4A3220', [-ROOM_W / 2 + 1.2 + i * 3.4, 0, 0.13]));
  S.add(windowOnSide(1, 2.6, 4.6, 2.6, 3.9, '#4A3220'));
  // the rack: outer frame + dividers, each cubby a dark box-inside
  const { x0, y0, w, h, gap } = BOX_CELL;
  const z = zFloor(y0 + 3 * h + 2 * gap + 40) - 0.2;
  const outer = rect(x0 - 28, y0 - 28, 3 * w + 2 * gap + 56, 3 * h + 2 * gap + 56, z);
  const depth = 1.0, frameC = '#9A6A3E';
  S.add(box(outer.w, outer.h, 0.08, '#3A2616', [outer.x, outer.y, z - depth]));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const c = rect(x0 + j * (w + gap), y0 + i * (h + gap), w, h, z);
    // floor plank of the cubby + inner back (darker)
    const inner = box(c.w, 0.04, depth, '#B58A57', [c.x, c.y, z - depth / 2]); S.add(inner);
    const back = box(c.w, c.h, 0.04, '#6E4A2C', [c.x, c.y, z - depth + 0.06]); S.add(back);
    for (let k = 1; k < 3; k++) S.add(box(c.w, 0.015, 0.02, '#5A3A20', [c.x, c.y + (c.h * k) / 3, z - depth + 0.09]));
  }
  // frame: verticals + horizontals on the front
  const xs = [0, 1, 2, 3].map((j) => P(x0 + j * (w + gap) - gap / 2, 0, z).x);
  xs[0] = outer.l + 0.06; xs[3] = outer.r - 0.06;
  for (const x of xs) S.add(box(0.14, outer.h, depth, frameC, [x, outer.y, z - depth / 2]));
  const ys = [0, 1, 2, 3].map((i) => P(0, y0 + i * (h + gap) - gap / 2, z).y);
  ys[0] = outer.top - 0.07; ys[3] = outer.y;
  for (const y of ys) S.add(box(outer.w, 0.14, depth, frameC, [outer.x, y, z - depth / 2]));
  for (const x of [outer.l - 0.02, outer.r + 0.02]) S.add(box(0.2, 0.2, depth + 0.05, '#7A5432', [x, 0, z - depth / 2]));
  // stencilled label on top
  const lb = rect(x0 + w, y0 - 92, w + gap * 2, 56, z - 0.1);
  S.add(sign(lb.w, lb.h, 0.05, '#7A5432', woodSignTex(['창고 STORAGE'], "800 {px}px 'Noto Sans KR', Inter, system-ui, sans-serif", 1024, 220), [lb.x, lb.y, z - 0.1]));
  // clutter: barrels, sacks, stacked crates, a ladder, a lantern
  const fz = zFloor(880);
  const barrel = (x: number, zz: number, s = 1) => group(cyl(0.38 * s, 0.34 * s, 0.95 * s, '#7A4E2E', [0, 0, 0], 14), cyl(0.395 * s, 0.395 * s, 0.05 * s, '#3C4248', [0, 0.2 * s, 0], 14), cyl(0.395 * s, 0.395 * s, 0.05 * s, '#3C4248', [0, 0.72 * s, 0], 14)).translateX(x).translateZ(zz);
  S.add(barrel(P(330, 0, fz - 0.6).x, fz - 0.6), barrel(P(330, 0, fz - 0.6).x + 0.85, fz - 1.0, 0.9));
  const sack = (x: number, zz: number, c = '#D9C39A') => { const s0 = ball(0.36, c, [x, 0.3, zz], 1, [1, 0.85, 0.8]); s0.add(ball(0.12, c, [0, 0.38, 0], 1, [1, 0.8, 1])); return s0; };
  S.add(sack(P(1560, 0, fz - 0.4).x, fz - 0.4), sack(P(1560, 0, fz - 0.4).x + 0.75, fz - 0.7, '#CDB07E'));
  for (const [i, it] of (['potato', 'stone', 'gear'] as const).entries()) {
    const c = crate(0.8, 0.5, 0.6, it, 40 + i, '#B88A55'); c.position.set(P(1680, 0, 2.5).x - 0.2 + (i % 2) * 0.1, i * 0.52, 2.5 - i * 0.05); S.add(c);
  }
  const ladder = new THREE.Group();
  for (const x of [-0.25, 0.25]) ladder.add(box(0.07, 3.4, 0.07, '#8A6440', [x, 0, 0]));
  for (let i = 0; i < 9; i++) ladder.add(box(0.5, 0.05, 0.05, '#8A6440', [0, 0.3 + i * 0.36, 0]));
  ladder.rotation.x = -0.2; ladder.position.set(-ROOM_W / 2 + 0.9, 0, 0.6); S.add(ladder);
  S.add(pendant(P(960, 0, 2).x, 2, 0.8, '#3A3A3A'));
  plant(new THREE.Vector3(ROOM_W / 2 - 0.6, 0, 1.0), 1.1, 6);
}

// ---------- the workshop: ochre plaster, dark floor, painted sign + palette, recipe board, desk, easel, artist, a mouse ----------
function workshopRoom() {
  S.add(shell({
    back: texMat(plaster('#C6A153', [3, 2])), side: texMat(plaster('#B8944A', [4, 2])),
    floor: texMat(planks('#5A5550', [5, 6], 41)), ceil: texMat(planks('#6E5236', [3, 4], 42)),
    wainscot: texMat(planks('#5E3B22', [3, 0.5], 43, true)), wainH: 0.9,
  }));
  S.add(beams('#5A3A22', 4));
  S.add(windowOnSide(-1, 1.6, 4.4, 1.5, 3.7, '#5A3A22'));
  // paint splatters on the wall
  const spl = canvasTex(512, 256, (x) => {
    const r = rng(77);
    for (let i = 0; i < 40; i++) { x.fillStyle = ['rgba(224,48,30,.5)', 'rgba(47,127,208,.5)', 'rgba(242,194,48,.55)', 'rgba(63,174,74,.5)'][i % 4]; x.beginPath(); x.arc(r() * 512, r() * 256, 1 + r() * 5, 0, 7); x.fill(); }
  });
  const sp = plane(ROOM_W - 1, 2.4, new THREE.MeshStandardMaterial({ map: spl, transparent: true, roughness: 0.9 })); sp.position.set(0, 1.6, 0.012); S.add(sp);
  // the WorkShop sign: painted wooden board
  const sg = rect(380, 140, 490, 155, 0.1);
  S.add(sign(sg.w, sg.h, 0.08, '#6B4A2B', woodSignTex(['WorkShop'], "italic 900 {px}px Georgia, 'Noto Sans KR', serif", 1024, 320), [sg.x, sg.y, 0.1]));
  // the artist's palette hung on the wall, dabbed with paint
  {
    const pr = rect(195, 135, 200, 180, 0.2);
    const sh = new THREE.Shape(); sh.absellipse(0, 0, pr.w / 2, pr.h / 2, 0, Math.PI * 2, false, 0);
    const hole = new THREE.Path(); hole.absellipse(-pr.w * 0.22, -pr.h * 0.16, pr.w * 0.07, pr.h * 0.08, 0, Math.PI * 2, true, 0); sh.holes.push(hole);
    const pg = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 32 });
    const pm = new THREE.Mesh(pg, toon({ map: planks('#D9B07A', [1, 1], 51), roughness: 0.6 }));
    pm.position.set(pr.x, pr.y + pr.h / 2, 0.2); pm.rotation.z = 0.25; pm.castShadow = true; S.add(pm);
    const r = rng(9);
    ['#E0301E', '#2F7FD0', '#F2C230', '#3FAE4A', '#FFFFFF', '#8E3FC0', '#1A1A1A'].forEach((c, i) => {
      const a = 0.4 + i * 0.75, d = 0.62 + r() * 0.15;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.09 + r() * 0.04, 12, 8), toon({ color: c, roughness: 0.25 }));
      b.scale.set(1, 0.85, 0.35);
      b.position.set(Math.cos(a) * pr.w / 2 * d, Math.sin(a) * pr.h / 2 * d, 0.09); pm.add(b);
    });
    const brush = group(cyl(0.02, 0.02, 0.9, '#C8141C', [0, 0, 0], 8), cyl(0.026, 0.02, 0.1, '#B8BEC4', [0, 0.9, 0], 8), cyl(0.012, 0.028, 0.14, '#2A1A10', [0, 1.0, 0], 8));
    brush.position.set(pr.x + 0.35, pr.y + 0.2, 0.32); brush.rotation.z = -0.9; S.add(brush);
  }
  // recipe board: planks nailed in a frame (the list itself is HTML)
  const rb = rect(448, 320, 254, 338, 0.06);
  const rbm = plane(rb.w, rb.h, texMat(planks('#7A4F2A', [1, 1.5], 52, true))); rbm.position.set(rb.x, rb.y + rb.h / 2, 0.07); S.add(rbm);
  S.add(box(rb.w + 0.16, 0.1, 0.12, '#4A2F1C', [rb.x, rb.top, 0.07]), box(rb.w + 0.16, 0.1, 0.12, '#4A2F1C', [rb.x, rb.y - 0.1, 0.07]));
  for (const x of [rb.l - 0.04, rb.r + 0.04]) S.add(box(0.1, rb.h + 0.2, 0.12, '#4A2F1C', [x, rb.y - 0.1, 0.07]));
  // work board behind the material slots + price tag
  const wb = rect(830, 330, 400, 300, 0.05);
  const wbm = plane(wb.w, wb.h, texMat(cork(), 0.95)); wbm.position.set(wb.x, wb.y + wb.h / 2, 0.06); S.add(wbm);
  S.add(box(wb.w + 0.14, 0.08, 0.1, '#6B4A2B', [wb.x, wb.top, 0.06]), box(wb.w + 0.14, 0.08, 0.1, '#6B4A2B', [wb.x, wb.y - 0.08, 0.06]));
  for (const x of [wb.l - 0.035, wb.r + 0.035]) S.add(box(0.08, wb.h + 0.16, 0.1, '#6B4A2B', [x, wb.y - 0.08, 0.06]));
  // shelf with paint jars over the work board's right
  const shz = 0.25, sh0 = rect(1250, 300, 300, 20, shz);
  S.add(box(sh0.w, 0.06, 0.4, '#6B4A2B', [sh0.x, sh0.y, shz]));
  ['#E0301E', '#2F7FD0', '#F2C230', '#3FAE4A', '#8E3FC0', '#E8822A'].forEach((c, i) => {
    const x = sh0.l + 0.2 + i * (sh0.w - 0.4) / 5;
    S.add(group(cyl(0.1, 0.1, 0.26, '#E8EEF2', [0, 0, 0], 12), cyl(0.09, 0.09, 0.18, c, [0, 0.02, 0], 12), cyl(0.105, 0.105, 0.04, '#5A5A5A', [0, 0.26, 0], 12)).translateX(x).translateY(sh0.y + 0.06).translateZ(shz));
  });
  // desk (solid) with brushes, tubes and sketches
  const dz = zFloor(880), dk = rect(470, 723, 490, 157, dz);
  solid(box(dk.w + 0.2, 0.1, 1.1, '#A16045', [dk.x, dk.h - 0.1, dz - 0.55]));
  for (const x of [dk.l + 0.12, dk.r - 0.12]) for (const zz of [dz - 0.1, dz - 1.0]) solid(box(0.16, dk.h - 0.1, 0.16, '#7A4630', [x, 0, zz]));
  solid(box(dk.w - 0.1, 0.08, 0.06, '#7A4630', [dk.x, dk.h - 0.26, dz - 0.08]));
  const jar = group(cyl(0.11, 0.1, 0.28, '#9CC8E8', [0, 0, 0], 14));
  for (let i = 0; i < 5; i++) { const b = group(cyl(0.012, 0.012, 0.5, ['#C8141C', '#2F7FD0', '#F2C230', '#6B4A2B', '#3FAE4A'][i], [0, 0, 0], 6), cyl(0.02, 0.014, 0.08, '#2A1A10', [0, 0.5, 0], 6)); b.position.set((i - 2) * 0.025, 0.05, 0); b.rotation.z = (i - 2) * 0.12; jar.add(b); }
  jar.position.set(dk.l + 0.45, dk.h, dz - 0.6); S.add(jar);
  ['#E0301E', '#2F7FD0', '#F2C230'].forEach((c, i) => { const t = group(cyl(0.04, 0.04, 0.28, '#E8EEF2', [0, 0, 0], 10), cyl(0.041, 0.041, 0.1, c, [0, 0.06, 0], 10), cyl(0.02, 0.03, 0.05, '#555', [0, 0.28, 0], 8)); t.rotation.z = Math.PI / 2; t.rotation.y = 0.3 + i * 0.4; t.position.set(dk.x - 0.1 + i * 0.22, dk.h + 0.04, dz - 0.35); S.add(t); });
  const papers = group(box(0.6, 0.015, 0.45, '#FBF7EE'), box(0.55, 0.015, 0.42, '#F3EAD4', [0.05, 0.015, 0.03]));
  papers.position.set(dk.r - 0.6, dk.h, dz - 0.55); papers.rotation.y = -0.25; S.add(papers);
  S.add(group(box(0.18, 0.18, 0.18, '#E8E2D0'), ball(0.14, '#E8E2D0', [0, 0.32, 0], 1)).translateX(dk.r - 0.35).translateY(dk.h).translateZ(dz - 0.8));
  // easel with a half-painted canvas, by the artist
  const ez = zFloor(800) - 0.3, ex = P(1290, 0, ez).x;
  const easel = new THREE.Group();
  for (const sx of [-1, 1]) { const l = box(0.06, 2.2, 0.06, '#8A6440', [sx * 0.4, 0, 0]); l.rotation.z = sx * -0.12; easel.add(l); }
  const back = box(0.06, 2.1, 0.06, '#8A6440', [0, 0, -0.5]); back.rotation.x = 0.25; easel.add(back);
  easel.add(box(1.0, 0.06, 0.12, '#8A6440', [0, 0.8, 0.05]));
  const cv = canvasTex(256, 200, (x) => {
    x.fillStyle = '#FBF7EE'; x.fillRect(0, 0, 256, 200);
    const g = x.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, '#8FC3EA'); g.addColorStop(1, '#F3D9A8'); x.fillStyle = g; x.fillRect(10, 10, 236, 110);
    x.fillStyle = '#4E9A4A'; x.beginPath(); x.moveTo(10, 120); x.quadraticCurveTo(90, 70, 160, 115); x.quadraticCurveTo(210, 90, 246, 110); x.lineTo(246, 190); x.lineTo(10, 190); x.fill();
    x.fillStyle = '#F2C230'; x.beginPath(); x.arc(190, 45, 18, 0, 7); x.fill();
    x.fillStyle = 'rgba(251,247,238,1)'; x.fillRect(150, 130, 96, 60); // still unpainted corner
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; x.strokeRect(150, 130, 96, 60);
  });
  const canv = box(1.0, 0.8, 0.05, '#F3EAD4', [0, 0.86, 0.1]); (canv as unknown as { material: THREE.Material[] }).material = [mat('#E8DCC0'), mat('#E8DCC0'), mat('#E8DCC0'), mat('#E8DCC0'), toon({ map: cv, roughness: 0.8 }), mat('#E8DCC0')];
  canv.rotation.x = -0.12; easel.add(canv);
  easel.position.set(ex, 0, ez); easel.rotation.y = 0.55; solid(easel);
  // stool + leaning canvases + plant
  S.add(group(cyl(0.32, 0.32, 0.08, '#7A4630', [0, 0.72, 0], 16), ...[0, 1, 2].map((i) => { const l = box(0.06, 0.74, 0.06, '#5E3B22', [Math.cos(i * 2.1) * 0.22, 0, Math.sin(i * 2.1) * 0.22]); return l; })).translateX(P(1120, 0, zFloor(800)).x).translateZ(zFloor(800) - 0.6));
  for (let i = 0; i < 3; i++) { const f = frame(1.0 - i * 0.12, 1.3 - i * 0.15, mat(['#F3EAD4', '#DCE8F0', '#F0D9C8'][i]), '#8A6440'); f.position.set(ROOM_W / 2 - 0.5, 0, 0.6 + i * 0.25); f.rotation.y = -Math.PI / 2 + 0.15; f.rotation.z = 0.08; S.add(f); }
  plant(new THREE.Vector3(-ROOM_W / 2 + 0.8, 0, 1.0), 1.0, 8);
  S.add(pendant(P(720, 0, 2.2).x, 2.2, 1.2, '#7A2A1E'), pendant(P(1280, 0, 2.2).x, 2.2, 1.2, '#7A2A1E'));

  // the artist: beret, waxed mustache, black turtleneck. paints · steps back · admires · strokes the mustache
  const az = zFloor(782), axA = P(1410, 0, az).x, axB = P(1520, 0, az).x;
  const { f, sh } = person({ torso: '#1E1E1E', hair: 'beret', mustache: true }, axA, az, P(0, 586, az).y);
  const brush = group(cyl(0.02, 0.02, 0.4, '#C8141C', [0, -0.4, 0], 6), cyl(0.028, 0.012, 0.08, '#2A1A10', [0, -0.48, 0], 6));
  brush.position.set(0.0, -0.12, 0.02); f.armR.add(brush);
  ticks.push((t) => {
    const T = 15, q = t % T;
    const k = q < 5 ? 0 : q < 6.4 ? ease((q - 5) / 1.4) : q < 11 ? 1 : q < 12.4 ? 1 - ease((q - 11) / 1.4) : 0;
    const walking = (q > 5.05 && q < 6.35) || (q > 11.05 && q < 12.35);
    const x = axA + (axB - axA) * k;
    f.root.position.x = x; sh.position.x = x;
    const toEasel = Math.atan2(ex - x, ez - az);
    const want = walking ? (q < 8 ? Math.PI / 2 : -Math.PI / 2) : q < 5 || q > 12.4 ? toEasel : q < 8.6 ? toEasel * 0.6 : camAngle(x, az);
    let d = want - f.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.root.rotation.y += d * 0.1;
    stride(f, t * 9, walking, t);
    f.armR.rotation.z = 0; f.armL.rotation.x = 0;
    if (q < 5 || q > 12.6) { f.armR.rotation.x = -1.5 + Math.sin(t * 7) * 0.25; f.armR.rotation.z = Math.sin(t * 3.5) * 0.2; } // dabbing at the canvas
    else if (q > 6.6 && q < 8.6) { f.armR.rotation.x = -2.3; f.armR.rotation.z = 0.6; f.head.rotation.z = Math.sin(t * 1.5) * 0.12; } // hand on chin, head tilted
    else if (q > 8.8 && q < 10.8) { f.armR.rotation.x = -2.5 + Math.sin(t * 9) * 0.12; f.armR.rotation.z = 0.75; f.head.rotation.z = 0; } // twirls the mustache
    else f.armR.rotation.x = 0;
  });

  // a little mouse scurrying about the floor: dash → stop → sniff → dash, sometimes under the desk
  const mouse = new THREE.Group();
  const fur = mat('#8A8580', { flat: false, rough: 0.9 }), pink = mat('#F2A7B0', { flat: false });
  mouse.add(ball(0.13, '#8A8580', [0, 0.11, 0], 2, [0.8, 0.75, 1.3]));
  const mh = new THREE.Group(); mh.position.set(0, 0.13, 0.15); mouse.add(mh);
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 12), fur); snout.rotation.x = Math.PI / 2; snout.position.z = 0.06; mh.add(snout);
  mh.add(Object.assign(new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), pink), {}).translateZ(0.14));
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), pink); ear.scale.set(1, 1, 0.3); ear.position.set(sx * 0.06, 0.07, -0.02); mh.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), mat('#111', { flat: false })); eye.position.set(sx * 0.035, 0.03, 0.06); mh.add(eye);
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.07, -0.16); mouse.add(tail);
  let seg: THREE.Object3D = tail;
  for (let i = 0; i < 6; i++) { const sgm = new THREE.Group(); sgm.position.z = i ? -0.06 : 0; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.06, 5), pink); c.rotation.x = Math.PI / 2; c.position.z = -0.03; sgm.add(c); seg.add(sgm); seg = sgm; }
  const feet: THREE.Mesh[] = [];
  for (const [x, z] of [[-0.07, 0.08], [0.07, 0.08], [-0.07, -0.08], [0.07, -0.08]]) { const ft = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), pink); ft.position.set(x, 0.02, z); mouse.add(ft); feet.push(ft); }
  mouse.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  mouse.scale.setScalar(1.25);
  L.add(mouse);
  const msh = blob(0.22);
  const pts = [[1090, 845], [1180, 900], [1010, 905], [760, 860], [620, 900], [1060, 820], [1230, 860]].map(([sx, sy]) => { const z = zFloor(sy); return new THREE.Vector3(P(sx, 0, z).x, 0, z); });
  let leg = 0, from = pts[0].clone(), to = pts[1].clone(), tt = 0, dur = 1, rest = 0;
  mouse.position.copy(from);
  ticks.push((t, dt) => {
    if (rest > 0) { // sniffing
      rest -= dt;
      mh.rotation.x = Math.sin(t * 22) * 0.12; mh.rotation.y = Math.sin(t * 3) * 0.4;
      feet.forEach((ft) => (ft.position.y = 0.02));
      if (rest <= 0) { leg = (leg + 1) % pts.length; from = mouse.position.clone(); to = pts[(leg + 1) % pts.length].clone(); tt = 0; dur = from.distanceTo(to) / 1.8 + 0.2; }
    } else {
      tt += dt; const k = Math.min(1, tt / dur), e = ease(k);
      mouse.position.lerpVectors(from, to, e);
      const dir = to.clone().sub(from); mouse.rotation.y = Math.atan2(dir.x, dir.z);
      mh.rotation.set(0, 0, 0);
      feet.forEach((ft, i) => (ft.position.y = 0.02 + Math.max(0, Math.sin(t * 40 + i * 1.6)) * 0.03));
      mouse.position.y = Math.abs(Math.sin(t * 40)) * 0.015;
      if (k >= 1) rest = 0.8 + ((leg * 37) % 10) / 10 * 1.6;
    }
    let o: THREE.Object3D | undefined = tail.children[0]; let i = 0;
    while (o) { o.rotation.y = Math.sin(t * 6 - i * 0.7) * 0.35; o = o.children.find((c) => c.type === 'Group'); i++; }
    msh.position.set(mouse.position.x, 0.01, mouse.position.z);
  });
}

const BUILD: Record<RoomKind, () => void> = { shop: shopRoom, armory: armoryRoom, realty: realtyRoom, box: boxRoom, workshop: workshopRoom };
const LIGHT: Record<RoomKind, { hemi: number; sun: number; tint: string; exp: number; h: number }> = {
  shop: { hemi: 1.0, sun: 2.6, tint: '#FFF1DC', exp: 1.05, h: 5.6 },
  armory: { hemi: 0.45, sun: 1.2, tint: '#FFD2A6', exp: 1.0, h: 6 },
  realty: { hemi: 0.95, sun: 2.4, tint: '#FFF6E8', exp: 1.05, h: 6.6 },
  box: { hemi: 0.75, sun: 2.2, tint: '#FFE8C8', exp: 1.05, h: 5.6 },
  workshop: { hemi: 0.85, sun: 2.3, tint: '#FFE6C0', exp: 1.05, h: 5.8 },
};
function lightUp(scene: THREE.Scene, kind: RoomKind, shadows: boolean) {
  const c = LIGHT[kind];
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#6E5A48', c.hemi));
  scene.add(new THREE.AmbientLight('#FFF4E6', 0.25));
  const sun = new THREE.DirectionalLight(c.tint, c.sun);
  sun.position.set(kind === 'box' ? 14 : -14, 9, 6); sun.target.position.set(1, 0, 2);
  if (shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  }
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#DDE6FF', 0.5); fill.position.set(2, 3, CAM_Z + 4); scene.add(fill);
  if (!shadows) { const warm = new THREE.PointLight('#FFD9A0', 6, 10, 1.6); warm.position.set(1, 4, 3); scene.add(warm); }
}

interface Room { bake: THREE.Scene; live: THREE.Scene; ticks: ((t: number, dt: number) => void)[]; url: string }
const rooms: Partial<Record<RoomKind, Room>> = {};
const cam = new THREE.PerspectiveCamera(FOV, ASP, 0.1, 60);
cam.position.set(0, CAM_Y, CAM_Z); cam.lookAt(0, CAM_Y, 0);

function build(kind: RoomKind): Room {
  let r = rooms[kind];
  if (r) return r;
  OFF = ROOM_OFF[kind]; ROOM_H = LIGHT[kind].h;
  S = new THREE.Scene(); L = new THREE.Scene(); ticks = [];
  S.background = new THREE.Color('#222');
  lightUp(S, kind, true); lightUp(L, kind, false);
  BUILD[kind]();
  r = { bake: S, live: L, ticks, url: '' };
  OFF = 0;
  return (rooms[kind] = r);
}

/** the furniture of a room as an image URL (rendered once); '' when WebGL is unavailable */
export function roomImg(kind: RoomKind): string {
  const r = build(kind);
  if (r.url) return r.url;
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch { return ''; }
  try {
    renderer.setSize(W, H, false); renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = LIGHT[kind].exp;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.render(r.bake, cam);
    r.url = renderer.domElement.toDataURL('image/jpeg', 0.9);
  } catch (e) { console.warn('room bake failed', e); }
  finally { renderer.dispose(); renderer.forceContextLoss(); }
  return r.url;
}

/** the live layer: one transparent canvas that draws the people and plants of the open room */
export function createRoomLayer(parent: HTMLElement) {
  const wrap = document.createElement('div');
  wrap.id = 'room'; wrap.className = 'roomlayer hide';
  const img = document.createElement('img'); img.alt = ''; img.draggable = false;
  wrap.append(img);
  parent.append(wrap);
  let renderer: THREE.WebGLRenderer | null = null, kind: RoomKind | null = null, ratio = 1;
  const clock = new THREE.Clock();
  function ensure() {
    if (renderer) return renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(ratio); renderer.setSize(W, H);
      renderer.domElement.className = 'roomlive';
      wrap.append(renderer.domElement);
    } catch { renderer = null; }
    return renderer;
  }
  return {
    show(k: RoomKind | null) {
      if (k === kind) return;
      kind = k;
      wrap.classList.toggle('hide', !k);
      wrap.dataset.kind = k ?? '';
      if (!k) return;
      img.src = roomImg(k);
      const rr = ensure();
      if (rr) rr.toneMappingExposure = LIGHT[k].exp;
    },
    frame() {
      if (!kind || !renderer) return;
      const r = rooms[kind];
      if (!r) return;
      const dt = Math.min(0.1, clock.getDelta()), t = clock.elapsedTime;
      for (const f of r.ticks) f(t, dt);
      renderer.render(r.live, cam);
    },
    setPixelRatio(p: number) { ratio = p; if (renderer) { renderer.setPixelRatio(p); renderer.setSize(W, H); } },
    get kind() { return kind; },
  };
}
export type { Folk };
