// Village(apps/games/village/source/src/three/tex.ts)에서 타입만 벗겨 옮긴 것. 그림체를 맞추려면 Village 쪽과 같이 고친다.
import * as THREE from "three";
import * as CUT from '../cut.js';
import { rng } from "./kit.js";
const base = /* @__PURE__ */ new Map();
const mats = /* @__PURE__ */ new Map();
function canvas(key, w, h, draw) {
  let c = base.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d"), w, h, rng(key.length * 31 + 7));
    base.set(key, c);
  }
  return c;
}
const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
};
const planks = (color, boards = 6) => (x, w, h, r) => {
  const bw = w / boards;
  for (let i = 0; i < boards; i++) {
    x.fillStyle = shade(color, 0.86 + r() * 0.26);
    x.fillRect(i * bw, 0, bw, h);
    x.globalAlpha = 0.18;
    for (let g = 0; g < 7; g++) {
      x.strokeStyle = r() > 0.5 ? "#000" : "#fff";
      x.lineWidth = 1 + r();
      const gx = i * bw + 4 + r() * (bw - 8);
      x.beginPath();
      x.moveTo(gx, 0);
      x.bezierCurveTo(gx + (r() - 0.5) * 8, h * 0.3, gx + (r() - 0.5) * 8, h * 0.7, gx + (r() - 0.5) * 6, h);
      x.stroke();
    }
    x.globalAlpha = 1;
    if (r() > 0.55) {
      x.fillStyle = "rgba(40,20,10,.45)";
      x.beginPath();
      x.ellipse(i * bw + bw / 2, r() * h, 3, 6, 0, 0, 7);
      x.fill();
    }
    x.fillStyle = "rgba(20,10,5,.75)";
    x.fillRect(i * bw, 0, 2, h);
    x.fillStyle = "rgba(255,255,255,.12)";
    x.fillRect(i * bw + 2, 0, 2, h);
  }
};
const bricks = (color, mortar = "#D8CDBD") => (x, w, h, r) => {
  x.fillStyle = mortar;
  x.fillRect(0, 0, w, h);
  const rows = 8, bh = h / rows, bw = w / 4;
  for (let j = 0; j < rows; j++) for (let i = -1; i < 5; i++) {
    const ox = j % 2 * bw / 2;
    x.fillStyle = shade(color, 0.8 + r() * 0.35);
    x.fillRect(i * bw + ox + 2, j * bh + 2, bw - 4, bh - 4);
    x.fillStyle = "rgba(255,255,255,.1)";
    x.fillRect(i * bw + ox + 2, j * bh + 2, bw - 4, 2);
  }
};
const stone = (color) => (x, w, h, r) => {
  x.fillStyle = "#4A4744";
  x.fillRect(0, 0, w, h);
  const rows = 5, bh = h / rows;
  for (let j = 0; j < rows; j++) {
    let cx = -(r() * 30);
    while (cx < w) {
      const bw = 34 + r() * 40;
      x.fillStyle = shade(color, 0.78 + r() * 0.4);
      x.beginPath();
      x.roundRect(cx + 2, j * bh + 2, bw - 4, bh - 4, 6);
      x.fill();
      x.fillStyle = "rgba(255,255,255,.12)";
      x.fillRect(cx + 5, j * bh + 4, bw - 12, 3);
      cx += bw;
    }
  }
};
const shingles = (color) => (x, w, h, r) => {
  x.fillStyle = shade(color, 0.55);
  x.fillRect(0, 0, w, h);
  const rows = 8, sh = h / rows, sw = w / 6;
  for (let j = 0; j < rows; j++) for (let i = -1; i < 7; i++) {
    const ox = j % 2 * sw / 2;
    x.fillStyle = shade(color, 0.82 + r() * 0.3);
    x.beginPath();
    x.roundRect(i * sw + ox + 1, j * sh, sw - 2, sh + 4, [0, 0, 8, 8]);
    x.fill();
    x.fillStyle = "rgba(0,0,0,.25)";
    x.fillRect(i * sw + ox + 1, j * sh, sw - 2, 3);
  }
};
const stucco = (color) => (x, w, h, r) => {
  x.fillStyle = color;
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = r() > 0.5 ? "rgba(0,0,0,.05)" : "rgba(255,255,255,.12)";
    x.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
  }
};
const metal = (color) => (x, w, h) => {
  const ribs = 10, rw = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const g = x.createLinearGradient(i * rw, 0, (i + 1) * rw, 0);
    g.addColorStop(0, shade(color, 0.72));
    g.addColorStop(0.45, shade(color, 1.15));
    g.addColorStop(1, shade(color, 0.8));
    x.fillStyle = g;
    x.fillRect(i * rw, 0, rw, h);
  }
};
const crateDraw = (color) => (x, w, h, r) => {
  planks(color, 4)(x, w, h, r);
  x.save();
  x.translate(w / 2, h / 2);
  x.rotate(Math.atan2(h, w));
  x.fillStyle = shade(color, 0.78);
  x.fillRect(-w * 0.75, -10, w * 1.5, 20);
  x.fillStyle = "rgba(0,0,0,.35)";
  x.fillRect(-w * 0.75, 8, w * 1.5, 3);
  x.restore();
  x.strokeStyle = shade(color, 0.7);
  x.lineWidth = 22;
  x.strokeRect(11, 11, w - 22, h - 22);
  x.strokeStyle = "rgba(0,0,0,.35)";
  x.lineWidth = 3;
  x.strokeRect(22, 22, w - 44, h - 44);
  x.fillStyle = "#3A3A3A";
  for (const [a, b] of [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]]) {
    x.beginPath();
    x.arc(a, b, 4, 0, 7);
    x.fill();
  }
};
const grass = (color, rim) => (x, w, h, r) => {
  x.fillStyle = color;
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    x.fillStyle = r() > 0.5 ? `rgba(20,60,15,${0.06 + r() * 0.08})` : `rgba(200,210,110,${0.04 + r() * 0.06})`;
    x.beginPath();
    x.ellipse(r() * w, r() * h, 20 + r() * 60, 14 + r() * 40, r() * 3, 0, 7);
    x.fill();
  }
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(90,70,40,${0.08 + r() * 0.1})`;
    x.beginPath();
    x.arc(r() * w, r() * h, 1 + r() * 2.5, 0, 7);
    x.fill();
  }
  for (let i = 0; i < 5200; i++) {
    const gx = r() * w, gy = r() * h, l = 4 + r() * 9, lean = (r() - 0.5) * 5;
    const k = r();
    x.strokeStyle = k < 0.45 ? shade(color, 0.62 + r() * 0.18) : k < 0.9 ? shade(color, 1.05 + r() * 0.25) : "rgba(190,205,120,.8)";
    x.lineWidth = 0.8 + r() * 1.1;
    x.beginPath();
    x.moveTo(gx, gy);
    x.quadraticCurveTo(gx + lean * 0.3, gy - l * 0.6, gx + lean, gy - l);
    x.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const cx = r() * w, cy = r() * h;
    for (let j = 0; j < 3; j++) {
      x.fillStyle = shade(color, 0.85 + r() * 0.2);
      x.beginPath();
      x.arc(cx + Math.cos(j * 2.1) * 2.6, cy + Math.sin(j * 2.1) * 2.6, 2.6, 0, 7);
      x.fill();
    }
  }
  if (rim) {
    const g = x.createLinearGradient(0, 0, 14, 0);
    g.addColorStop(0, "rgba(20,50,20,.35)");
    g.addColorStop(1, "rgba(20,50,20,0)");
    for (let k = 0; k < 4; k++) {
      x.save();
      x.translate(w / 2, h / 2);
      x.rotate(k * Math.PI / 2);
      x.translate(-w / 2, -h / 2);
      x.fillStyle = g;
      x.fillRect(0, 0, 14, h);
      x.restore();
    }
  }
};
const dirt = (x, w, h, r) => {
  const bands = ["#5E8F3A", "#7A5434", "#6B4A2E", "#5C3F27", "#4E3421"];
  const hs = [0.12, 0.3, 0.25, 0.18, 0.15];
  let y = 0;
  bands.forEach((c, i) => {
    x.fillStyle = c;
    x.fillRect(0, y, w, hs[i] * h + 2);
    y += hs[i] * h;
  });
  for (let i = 0; i < 90; i++) {
    x.fillStyle = r() > 0.5 ? "rgba(0,0,0,.18)" : "rgba(255,230,190,.12)";
    x.beginPath();
    x.ellipse(r() * w, h * 0.15 + r() * h * 0.85, 2 + r() * 6, 1.5 + r() * 3, 0, 0, 7);
    x.fill();
  }
};
const KINDS = {
  barn: [256, 256, CUT.paint(CUT.planks, "#b5482f", 6)],
  wood: [256, 256, CUT.paint(CUT.planks, "#b9824c", 5)],
  darkwood: [256, 256, CUT.paint(CUT.planks, "#6b472b", 4)],
  door: [128, 256, CUT.paint(CUT.planks, "#96603a", 4)],
  brick: [256, 256, CUT.paint(CUT.bricks, "#b5654a", { rows: 6, cols: 3 })],
  stone: [256, 256, CUT.paint(CUT.slabs, ["#a39b8f", "#b0a89b", "#978f84"], { nx: 3, ny: 4, jitter: 0.6 })],
  roofRed: [256, 256, CUT.paint(CUT.bricks, "#c8503a", { rows: 6, cols: 4, amp: 0.08 })],
  roofBlue: [256, 256, CUT.paint(CUT.bricks, "#3f76b5", { rows: 6, cols: 4, amp: 0.08 })],
  roofSlate: [256, 256, CUT.paint(CUT.bricks, "#6c727b", { rows: 6, cols: 4, amp: 0.08 })],
  stucco: [256, 256, CUT.paint(CUT.shards, ["#f3e2b3"], 5, 3, 0.025)],
  metal: [256, 128, metal("#AEB6BE")],
  crate: [256, 256, crateDraw("#C4975C")],
  grass: [512, 512, grass("#3E8A37", true)],
  meadow: [512, 512, grass("#357C31", false)],
  dirt: [128, 128, dirt]
};
// 노멀·거칠기 맵은 three 가 GPU 로 올릴 때(source.data 를 읽을 때) 처음 계산한다: Lambert 로 바꾸는 휴대폰 '중'·'하'는
// 이 맵을 안 쓰므로 픽셀마다 도는 이 계산을 아예 건너뛴다(색 캔버스는 만든 뒤 바뀌지 않음)
function surfaceMaps(src) {
  const w = src.width, h = src.height;
  const nc = document.createElement("canvas"), rc = document.createElement("canvas");
  nc.width = rc.width = w; nc.height = rc.height = h;
  let done = false;
  const run = () => { if (!done) { done = true; surfaceDraw(src, nc, rc); } };
  const out = [new THREE.CanvasTexture(nc), new THREE.CanvasTexture(rc)];
  for (const [t, c] of [[out[0], nc], [out[1], rc]]) Object.defineProperty(t.source, "data", { configurable: true, get() { run(); return c; }, set() {} });
  return out;
}
function surfaceDraw(src, nc, rc) {
  const w = src.width, h = src.height;
  const d = src.getContext("2d").getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const at = (x, y) => L[(y + h) % h * w + (x + w) % w];
  const ni = nc.getContext("2d").createImageData(w, h), ri = rc.getContext("2d").createImageData(w, h);
  const k = 3.2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -dx * k, ny = dy * k, nz = 1;
    const l = Math.hypot(nx, ny, nz);
    nx /= l;
    ny /= l;
    nz /= l;
    const i = (y * w + x) * 4;
    ni.data[i] = (nx * 0.5 + 0.5) * 255;
    ni.data[i + 1] = (ny * 0.5 + 0.5) * 255;
    ni.data[i + 2] = (nz * 0.5 + 0.5) * 255;
    ni.data[i + 3] = 255;
    const rough = 0.92 - Math.max(0, L[y * w + x] - 0.3) * 0.9;
    ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = Math.max(0.45, rough) * 255;
    ri.data[i + 3] = 255;
  }
  nc.getContext("2d").putImageData(ni, 0, 0);
  rc.getContext("2d").putImageData(ri, 0, 0);
}
function tmat(kind, rx = 1, ry = 1, opts = {}) {
  const key = `${kind}|${rx}|${ry}|${opts.rough ?? ""}|${opts.metal ?? ""}`;
  let m = mats.get(key);
  if (!m) {
    const [w, h, draw] = KINDS[kind];
    const t = new THREE.CanvasTexture(canvas(kind, w, h, draw));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    m = new THREE.MeshStandardMaterial({ map: t, roughness: opts.rough ?? 0.88, metalness: opts.metal ?? 0 });
    if (kind === "grass" || kind === "meadow") {
      const sm = m;
      const [nm, rm] = surfaceMaps(canvas(kind, w, h, draw));
      for (const tx of [nm, rm]) {
        tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
        tx.repeat.set(rx, ry);
        tx.anisotropy = 4;
      }
      sm.normalMap = nm;
      sm.normalScale.set(0.9, 0.9);
      sm.roughnessMap = rm;
      sm.roughness = 1;
      sm.envMapIntensity = 0.7;
    }
    mats.set(key, m);
  }
  return m;
}
function mbox(w, h, d, m, at, rot = [0, 0, 0]) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(at[0], at[1] + h / 2, at[2]);
  o.rotation.set(...rot);
  o.castShadow = o.receiveShadow = true;
  return o;
}
function gable(w, d, rise, m, wall, at, alongZ = false, over = 0.05) {
  const g = new THREE.Group();
  const half = d / 2, slope = Math.atan2(rise, half), len = Math.hypot(half, rise) + over;
  for (const s of [-1, 1]) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + over * 2, 0.028, len), m);
    slab.position.set(0, rise / 2 + 0.012, s * (half / 2 + over * 0.35));
    slab.rotation.x = s * slope;
    slab.castShadow = slab.receiveShadow = true;
    g.add(slab);
  }
  const cap = new THREE.Mesh(new THREE.BoxGeometry(w + over * 2 + 0.01, 0.035, 0.05), m);
  cap.position.y = rise + 0.02;
  cap.castShadow = true;
  g.add(cap);
  if (wall) {
    const s = new THREE.Shape();
    s.moveTo(-half, 0);
    s.lineTo(half, 0);
    s.lineTo(0, rise);
    s.closePath();
    const geo = new THREE.ShapeGeometry(s);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i));
    for (const sx of [-1, 1]) {
      const tri = new THREE.Mesh(geo, wall);
      tri.rotation.y = sx * Math.PI / 2;
      tri.position.x = sx * (w / 2 - 1e-3);
      tri.receiveShadow = true;
      tri.castShadow = true;
      if (wall instanceof THREE.MeshStandardMaterial) wall.side = THREE.DoubleSide;
      g.add(tri);
    }
  }
  if (alongZ) g.rotation.y = Math.PI / 2;
  g.position.set(...at);
  return g;
}
function boardTex(lines, bg, fg, border, w = 512, h = 160, font = "900 {px}px Georgia, 'Noto Sans KR', serif") {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, bg);
  g.addColorStop(1, shade(bg.length === 7 ? bg : "#333333", 0.7));
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = border;
  x.lineWidth = 10;
  x.strokeRect(12, 12, w - 24, h - 24);
  x.strokeStyle = "rgba(0,0,0,.35)";
  x.lineWidth = 2;
  x.strokeRect(20, 20, w - 40, h - 40);
  const px = Math.floor((h - 50) / lines.length * 0.78);
  x.font = font.replace("{px}", String(px));
  x.textAlign = "center";
  x.textBaseline = "middle";
  lines.forEach((l, i) => {
    const y = 25 + (h - 50) / lines.length * (i + 0.5) + px * 0.05;
    x.fillStyle = "rgba(0,0,0,.45)";
    x.fillText(l, w / 2 + 2, y + 3, w * 0.86);
    x.fillStyle = fg;
    x.fillText(l, w / 2, y, w * 0.86);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function board(w, h, d, tex, frame, at) {
  const side = new THREE.MeshStandardMaterial({ color: frame, roughness: 0.7 });
  const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  return mbox(w, h, d, [side, side, side, side, front, side], at);
}
const glass = () => new THREE.MeshStandardMaterial({ color: "#9CC8E8", roughness: 0.08, metalness: 0.3, emissive: "#1E3A55", emissiveIntensity: 0.25 });
const glow = (c, k = 1.6) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k });
const iron = (c = "#4A4E54") => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.6 });
export {
  surfaceMaps,
  board,
  boardTex,
  gable,
  glass,
  glow,
  iron,
  mbox,
  tmat
};
