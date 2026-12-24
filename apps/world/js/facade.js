// 거리 건물 부품: 벽돌·석재 재질(노멀·거칠기), 입체 창문, 현관, 1층 상점(유리 너머 가게 안).
// 모두 statics 에 넣어 재질별로 합쳐진다(bake). 움직이는 문짝만 'live-door' 로 남긴다.
import * as THREE from 'three';
import { rng, textTexture, boxGeo, icoGeo, whenShown } from './gfx.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { surfaceMaps } from './v/tex.js';
import { Q } from './quality.js';

const mats = new Map();
const once = (key, make) => { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); };
const hsl = (hex) => { const c = new THREE.Color(hex), o = {}; c.getHSL(o); return o; };
const col = (h, s, l) => `hsl(${(h * 360).toFixed(0)},${(s * 100).toFixed(0)}%,${(l * 100).toFixed(0)}%)`;

// 실제 크기(m)로 UV 를 펴서 벽돌 크기가 건물마다 같게
export function worldUV(geo, tu, tv) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
    let a, b;
    if (ax > 0.5) { a = p.getZ(i); b = p.getY(i); } else if (ay > 0.5) { a = p.getX(i); b = p.getZ(i); } else { a = p.getX(i); b = p.getY(i); }
    uv.setXY(i, a / tu, b / tv);
  }
  uv.needsUpdate = true;
  return geo;
}

export function texMat(key, w, h, draw, { tu = 1, tv = 1, rough = 0.9, bump = 1 } = {}) {
  return once(key, () => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const paint = () => draw(c.getContext('2d'), w, h);
    const map = new THREE.CanvasTexture(c); if (Q.lambert) whenShown(map, c, paint); else paint(); // Lambert 단계는 노멀·거칠기를 안 읽으니 벽 그림도 처음 보일 때 그린다
    map.colorSpace = THREE.SRGBColorSpace;
    const [nm, rm] = surfaceMaps(c);
    for (const t of [map, nm, rm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    const m = new THREE.MeshStandardMaterial({ map, normalMap: nm, roughnessMap: rm, roughness: rough });
    m.normalScale.set(bump, bump);
    m.userData.tile = [tu, tv];
    return m;
  });
}
// 벽돌(플랑드르 쌓기 느낌: 줄마다 반 장 어긋남, 장마다 색·밝기 차이, 가끔 그을린 벽돌)
export function brick(color, mortar = '#cdbfae') {
  return texMat('brick' + color + mortar, 512, 512, (x, w, h) => {
    const r = rng(color.length * 31 + color.charCodeAt(2)), b = hsl(color);
    x.fillStyle = mortar; x.fillRect(0, 0, w, h);
    const rows = 16, bh = h / rows, bw = w / 6;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 7; i++) {
      const ox = (j % 2) * bw / 2, burnt = r() < 0.06;
      x.fillStyle = col(b.h + (r() - 0.5) * 0.02, b.s * (0.85 + r() * 0.3), b.l * (burnt ? 0.62 : 0.82 + r() * 0.3));
      x.fillRect(i * bw + ox + 3, j * bh + 3, bw - 6, bh - 5);
      x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(i * bw + ox + 3, j * bh + 3, bw - 6, 3);
      x.fillStyle = 'rgba(0,0,0,.12)'; x.fillRect(i * bw + ox + 3, j * bh + bh - 5, bw - 6, 2);
      for (let k = 0; k < 6; k++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.06)'; x.fillRect(i * bw + ox + 4 + r() * (bw - 10), j * bh + 4 + r() * (bh - 9), 3, 2); }
    }
  }, { tu: 1.3, tv: 1.0, rough: 0.92, bump: 0.9 });
}
// 석재(브라운스톤·석회암): 큰 블록, 옅은 줄눈, 얼룩
export function stone(color, rows = 4) {
  return texMat('stone' + color + rows, 512, 512, (x, w, h) => {
    const r = rng(color.charCodeAt(1) * 7 + rows), b = hsl(color);
    x.fillStyle = col(b.h, b.s, b.l * 0.8); x.fillRect(0, 0, w, h);
    const bh = h / rows;
    for (let j = 0; j < rows; j++) {
      let cx = -r() * 120;
      while (cx < w) { const bw = 150 + r() * 120; x.fillStyle = col(b.h + (r() - 0.5) * 0.015, b.s * (0.9 + r() * 0.2), b.l * (0.93 + r() * 0.12)); x.fillRect(cx + 2, j * bh + 2, bw - 4, bh - 4); cx += bw; }
    }
    for (let i = 0; i < 1400; i++) { x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'; x.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3); }
  }, { tu: 2.4, tv: rows * 0.45, rough: 0.85, bump: 0.5 });
}
export const plain = (c, rough = 0.7, metal = 0) => once('p' + c + rough + metal, () => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }));
export const glassDark = (k) => once('gl' + k, () => new THREE.MeshStandardMaterial({ color: ['#26323d', '#2e3a44', '#1f2a33'][k], roughness: 0.18, metalness: 0.15, envMapIntensity: 1.0 }));
// 창 유리 아틀라스: 4×2 칸(맨유리 2·양쪽 커튼 3·블라인드 2·얇은 커튼 1). 유리와 커튼을 평면 하나로 그려 겹치는 면이 없고 재질도 하나
const WIN_N = 8;
const winGlass = () => once('winAtlas', () => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'), r = rng(77), cw = 128, ch = 256;
  const curtains = ['#efe6d2', '#b9504a', '#5b6f8a', '#d8c7a8', '#f2f0ea'];
  for (let i = 0; i < WIN_N; i++) {
    const ox = (i % 4) * cw, oy = Math.floor(i / 4) * ch;
    const g = x.createLinearGradient(ox, oy, ox + cw, oy + ch); g.addColorStop(0, '#3c4a57'); g.addColorStop(0.55, '#26323d'); g.addColorStop(1, '#1c252d');
    x.fillStyle = g; x.fillRect(ox, oy, cw, ch);
    x.fillStyle = 'rgba(200,220,235,.16)'; x.beginPath(); x.moveTo(ox + cw * 0.15, oy); x.lineTo(ox + cw * 0.5, oy); x.lineTo(ox + cw * 0.1, oy + ch * 0.7); x.lineTo(ox, oy + ch * 0.7); x.lineTo(ox, oy + ch * 0.3); x.fill();
    const cc = curtains[i % curtains.length];
    if (i >= 2 && i <= 4) { // 양쪽 커튼(주름)
      for (const sx of [0, 1]) for (let k = 0; k < 4; k++) { x.fillStyle = k % 2 ? cc : shade(cc, -0.08); x.fillRect(ox + (sx ? cw * 0.72 : 0) + k * cw * 0.07, oy + 6, cw * 0.07, ch - 12); }
    } else if (i === 5 || i === 6) { // 블라인드(위쪽)
      const hh = ch * (i === 5 ? 0.35 : 0.55);
      for (let y = 0; y < hh; y += 8) { x.fillStyle = y % 16 ? '#e9e4d8' : '#d6d0c2'; x.fillRect(ox, oy + y, cw, 8); }
    } else if (i === 7) { x.fillStyle = 'rgba(245,242,232,.55)'; x.fillRect(ox, oy, cw, ch); }
    void r;
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  // 밤에 켜지는 창: 같은 칸 배치의 발광 맵(켜진 칸은 따뜻한 노랑, 커튼 칸은 커튼 너머로 은은하게, 꺼진 칸은 검정)
  const e = document.createElement('canvas'); e.width = 512; e.height = 512; const ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 512, 512);
  const LIT = [1, 0, 0.8, 0, 0.6, 1, 0, 0.9];
  for (let i = 0; i < WIN_N; i++) {
    if (!LIT[i]) continue;
    const ox = (i % 4) * cw, oy = Math.floor(i / 4) * ch, gg = ex.createLinearGradient(ox, oy, ox, oy + ch);
    gg.addColorStop(0, `rgba(255,214,150,${LIT[i] * 0.75})`); gg.addColorStop(1, `rgba(255,190,110,${LIT[i]})`);
    ex.fillStyle = gg; ex.fillRect(ox + 4, oy + 4, cw - 8, ch - 8);
  }
  const emissiveMap = new THREE.CanvasTexture(e); emissiveMap.colorSpace = THREE.SRGBColorSpace; emissiveMap.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map, emissiveMap, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.2, metalness: 0.12, envMapIntensity: 0.9 });
});
// 밤에 창 불 켜기(0~1)
export function windowsLit(k) { winGlass().emissiveIntensity = k * 2.6; }
export function shade(hex, d) { const o = hsl(hex); return col(o.h, o.s, Math.max(0, o.l + d)); }
// 아틀라스의 i 번째 칸을 쓰는 유리 평면(칸 가장자리 4px 안쪽만 써서 밉맵 번짐을 막는다)
export function glassPane(g, w, h, i, x, y, z) {
  const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv, cx = i % 4, cy = Math.floor(i / 4), iu = 4 / 512, iv = 4 / 512;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + (uv.getX(k) ? 1 : 0)) / 4 + (uv.getX(k) ? -iu : iu), 1 - (cy + (uv.getY(k) ? 0 : 1)) / 2 + (uv.getY(k) ? -iv : iv));
  const o = new THREE.Mesh(geo, winGlass()); o.position.set(x, y, z); o.receiveShadow = true; g.add(o); return o;
}
const shopGlass = () => once('sg', () => new THREE.MeshStandardMaterial({ color: '#cfe6f2', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 1.4 }));
const glow = (c, k = 0.6) => once('gw' + c + k, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.6 }));

// 움직이는 문짝: 자식 메시를 재질별로 하나씩 합쳐 그리기 횟수를 줄인다
function mergeKids(L) {
  const by = new Map();
  for (const o of [...L.children]) { o.updateMatrix(); const gg = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); gg.applyMatrix4(o.matrix); if (!by.has(o.material)) by.set(o.material, []); by.get(o.material).push(gg); L.remove(o); }
  for (const [m, list] of by) { const mm = new THREE.Mesh(mergeGeometries(list), m); mm.castShadow = true; mm.renderOrder = m.transparent ? 2 : 0; L.add(mm); }
}
export const box = (g, w, h, d, m, x, y, z, cast = false) => {
  const geo = boxGeo(w, h, d); if (m.userData.tile) worldUV(geo, m.userData.tile[0], m.userData.tile[1]);
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o;
};
const plane = (g, w, h, m, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.receiveShadow = true; g.add(o); return o; };

// ── 창문 한 칸(앞면 z=0 위, 바깥 +z) ──
// st: {trim, sill, shutter, lintel:'flat'|'key'|'hood'|'arch', muntin}
export function windowUnit(g, x, y, w, h, st, r, lite) {
  const trim = plain(st.trim, 0.55), sill = plain(st.sill || '#b9b2a4', 0.8), F = 0.09;
  // 창틀: 테두리 막대 넷(가운데는 비어 있고 유리가 벽 앞 2cm 에 들어가 있다. 같은 높이에서 겹치는 면이 없다)
  box(g, w + 2 * F, F, 0.08, trim, x, y + h / 2 + F / 2, 0.04); box(g, w + 2 * F, F, 0.08, trim, x, y - h / 2 - F / 2, 0.04);
  box(g, F, h, 0.08, trim, x - w / 2 - F / 2, y, 0.04); box(g, F, h, 0.08, trim, x + w / 2 + F / 2, y, 0.04);
  const v = Math.floor(r() * WIN_N);
  glassPane(g, w, h, lite ? v % 2 : v, x, y, 0.03);                         // 유리(+커튼·블라인드), 벽 앞 3cm
  if (!lite) {
    box(g, 0.05, h, 0.03, trim, x, y, 0.06);                                 // 창살(세로)
    box(g, w, 0.06, 0.04, trim, x, y + h * 0.08, 0.06);                       // 위아래 창 사이
    if (st.muntin) { box(g, w, 0.03, 0.025, trim, x, y + h * 0.33, 0.05); box(g, w, 0.03, 0.025, trim, x, y - h * 0.2, 0.05); }
  }
  box(g, w + 0.36, 0.09, 0.2, sill, x, y - h / 2 - 0.13, 0.1);              // 창턱
  const lt = st.lintel;
  if (lt === 'hood') { box(g, w + 0.5, 0.16, 0.22, sill, x, y + h / 2 + 0.2, 0.11); box(g, w + 0.34, 0.1, 0.14, sill, x, y + h / 2 + 0.07, 0.07); }
  else if (lt === 'key') { box(g, w + 0.3, 0.22, 0.07, sill, x, y + h / 2 + 0.2, 0.035); box(g, 0.2, 0.32, 0.1, sill, x, y + h / 2 + 0.21, 0.06); }
  else if (lt === 'arch') { const a = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 + 0.14, w / 2 + 0.14, 0.1, 18, 1, false, -Math.PI / 2, Math.PI), sill); a.rotation.x = Math.PI / 2; a.position.set(x, y + h / 2 + 0.04, 0.05); g.add(a); }
  else box(g, w + 0.24, 0.14, 0.06, sill, x, y + h / 2 + 0.16, 0.03);
  if (st.shutter && !lite) for (const s of [-1, 1]) {
    const sh = box(g, w * 0.5, h + 0.1, 0.05, plain(st.shutter, 0.6), x + s * (w * 0.75 + 0.1), y, 0.06);
    if (r() < 0.15) { sh.rotation.y = s * 1.2; sh.position.x += s * 0.12; sh.position.z += w * 0.2; }
  }
  if (!lite && r() < 0.12) { // 화분 상자
    box(g, w * 0.9, 0.22, 0.26, plain('#5a3d2b', 0.8), x, y - h / 2 - 0.0, 0.28);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(icoGeo(0.13, 0), plain(r() < 0.5 ? '#3f8a3a' : ['#d9534f', '#f0ad4e', '#e8e3ff'][Math.floor(r() * 3)], 0.9)); f.position.set(x - w * 0.36 + i * w * 0.24, y - h / 2 + 0.15, 0.28); g.add(f); }
  }
}

// ── 현관: 문틀 기둥·처마·반원 채광창·패널 문·계단(+난간) ──
// 반환: 문짝 중심(로컬)과 문짝 그룹(live 일 때)
export function doorway(g, x, st, { steps = 3, live = false, w = 1.15, h = 2.35, base = 0.6 } = {}) {
  const trim = plain(st.trim, 0.55), dm = plain(st.door, 0.45), y0 = base;
  for (const s of [-1, 1]) box(g, 0.22, h + 0.5, 0.18, trim, x + s * (w / 2 + 0.2), y0 + (h + 0.5) / 2, 0.09);       // 기둥
  box(g, w + 0.95, 0.26, 0.3, trim, x, y0 + h + 0.66, 0.15);                                                          // 처마
  if (st.pediment) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.01, (w + 0.9) / 2, 0.45, 3, 1), trim); p.rotation.set(Math.PI / 2, 0, 0); p.scale.set(1, 1, 0.5); p.position.set(x, y0 + h + 0.98, 0.14); g.add(p); }
  const fan = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 16, 0, Math.PI), glassDark(1)); fan.position.set(x, y0 + h + 0.02, 0.03); g.add(fan);
  box(g, w + 0.1, 0.08, 0.06, trim, x, y0 + h + 0.0, 0.05);
  box(g, w + 0.12, h + 0.06, 0.06, plain('#20262c', 0.8), x, y0 + h / 2, 0.01);                                        // 문 안쪽 그늘
  // 문짝: 패널 4개 + 손잡이
  const leaf = new THREE.Group(); leaf.position.set(x - w / 2, y0, 0.06);
  const L = new THREE.Group(); leaf.add(L);
  box(L, w, h, 0.07, dm, w / 2, h / 2, 0, true);
  const pm = plain(st.door, 0.35);
  for (const [px, py] of [[0.27, 0.62], [0.73, 0.62], [0.27, 0.27], [0.73, 0.27]]) box(L, w * 0.36, h * (py > 0.5 ? 0.42 : 0.26), 0.03, pm, w * px, h * py, 0.045);
  box(L, 0.06, 0.06, 0.08, plain('#d4af37', 0.3, 0.8), w - 0.14, h * 0.46, 0.07);
  if (live) { leaf.name = 'live-door'; mergeKids(L); }
  g.add(leaf);
  // 계단 + 철 난간
  if (steps > 0) {
    const sm = plain(st.step || '#a39c90', 0.85), th = y0 / steps;
    for (let i = 0; i < steps; i++) box(g, w + 0.9, th, 0.36 * (steps - i), sm, x, th * (i + 0.5), 0.18 * (steps - i) + 0.02);
    if (steps >= 4) {
      const ir = plain('#1d2024', 0.4, 0.5), run = 0.36 * steps, ang = Math.atan2(y0, run);
      for (const s of [-1, 1]) {
        const rail = box(g, 0.05, 0.05, Math.hypot(run, y0) + 0.1, ir, x + s * (w / 2 + 0.38), y0 / 2 + 0.95, run / 2 + 0.05); rail.rotation.x = ang;
        for (let k = 0; k <= 3; k++) box(g, 0.03, 0.95, 0.03, ir, x + s * (w / 2 + 0.38), y0 * (1 - k / 3) + 0.5, run * (k / 3) + 0.05);
      }
    }
  }
  return { leaf: L, pivot: leaf, x, y: y0, w };
}

// ── 1층 상점: 쇼윈도·문·간판·차양 + 유리 너머 가게 안(바닥·벽·천장 조명·카운터·진열대·테이블) ──
const SHOPS = {
  cafe: { sign: 'Cafe', color: '#2f5d50', awn: ['#2f5d50', '#f3efe4'], wall: '#efe3cf', floor: '#8a6440', tables: true },
  books: { sign: 'Books', color: '#5a2d2d', awn: ['#5a2d2d', '#e9dfc9'], wall: '#e8dcc6', floor: '#6d4a2e', shelves: 'books' },
  bakery: { sign: 'Bakery', color: '#b5652b', awn: ['#c9773a', '#fff4e2'], wall: '#fbeedd', floor: '#c9b49a', shelves: 'bread', tables: true },
  market: { sign: 'Market', color: '#3b6e2f', awn: ['#3b6e2f', '#ffffff'], wall: '#f4f4ef', floor: '#bfc3c4', shelves: 'goods' },
  pharmacy: { sign: 'Pharmacy', color: '#1f5f8b', awn: ['#1f5f8b', '#ffffff'], wall: '#f6fafc', floor: '#d9dde0', shelves: 'goods' },
  florist: { sign: 'Florist', color: '#8a3a6b', awn: ['#8a3a6b', '#fbeaf3'], wall: '#f7efe9', floor: '#a88e72', shelves: 'flowers' },
  deli: { sign: 'Deli', color: '#8c2f1e', awn: ['#8c2f1e', '#f6e7cf'], wall: '#f3e6d0', floor: '#7d6a58', shelves: 'goods', tables: true },
  barber: { sign: 'Barber', color: '#24324a', awn: ['#c0392b', '#ffffff'], wall: '#eef1f4', floor: '#2c2f33', shelves: null },
};
export const SHOP_KINDS = Object.keys(SHOPS);
function awningTex(a, b) {
  return once('aw' + a + b, () => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect(i * 32, 0, 32, 64); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide });
  });
}
const shelfTex = (kind) => once('sh' + kind, () => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), r = rng(kind.length * 13);
  x.fillStyle = '#6b4d33'; x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) {
    const y = j * 64; x.fillStyle = '#4a3523'; x.fillRect(0, y + 58, 256, 6);
    let cx = 4;
    while (cx < 250) {
      const bw = kind === 'books' ? 6 + r() * 8 : 14 + r() * 18, bh = kind === 'books' ? 34 + r() * 18 : 18 + r() * 30;
      const pal = kind === 'books' ? ['#7a2e2e', '#2e4a7a', '#2f6b3a', '#c9a227', '#5b3a6b', '#d9d2c3', '#3a3a3a'] : kind === 'bread' ? ['#c98b45', '#a8672c', '#e0b26e', '#8d5524'] : kind === 'flowers' ? ['#d9534f', '#f0ad4e', '#f7f2ff', '#e86fb0', '#7fbf4d', '#ffd84d'] : ['#d9534f', '#2e86c1', '#f1c40f', '#27ae60', '#ecf0f1', '#e67e22', '#8e44ad'];
      x.fillStyle = pal[Math.floor(r() * pal.length)];
      if (kind === 'bread' || kind === 'flowers') { x.beginPath(); x.ellipse(cx + bw / 2, y + 58 - bh / 3, bw / 2, bh / 3, 0, 0, 7); x.fill(); }
      else x.fillRect(cx, y + 58 - bh, bw - 2, bh);
      cx += bw + (kind === 'books' ? 1 : 4);
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
});
// 앞면 z=0, 폭 w, 높이 H(1층), 안쪽 깊이 D. 반환: 가게 안 걸어 다닐 점들(로컬)·문 위치
export function storefront(g, w, kind, { H = 4.2, D = 5.2, live = false, frame = '#1d2b24' } = {}) {
  const S = SHOPS[kind], fm = plain(S.color, 0.5), dark = plain(frame, 0.5);
  // 가게 안(벽·바닥·천장)
  box(g, w - 0.34, 0.1, D, plain(S.floor, 0.7), 0, 0.05, -D / 2);
  box(g, w - 0.34, H - 0.4, 0.1, plain(S.wall, 0.9), 0, (H - 0.4) / 2, -D + 0.05);
  for (const s of [-1, 1]) box(g, 0.1, H - 0.4, D, plain(S.wall, 0.9), s * (w / 2 - 0.2), (H - 0.4) / 2, -D / 2);
  box(g, w - 0.34, 0.1, D - 0.02, plain('#f2efe8', 0.9), 0, H - 0.36, -D / 2);
  for (let i = 0; i < Math.max(2, Math.floor(w / 2.4)); i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6), glow('#fff2cf', 1.2)); l.position.set(-w / 2 + 1.2 + i * ((w - 2.4) / Math.max(1, Math.floor(w / 2.4) - 1)), H - 0.75, -D * 0.45); g.add(l); box(g, 0.02, 0.3, 0.02, dark, l.position.x, H - 0.55, l.position.z); }
  // 카운터(뒤쪽 왼편) + 진열대(뒷벽) + 테이블
  const counterX = -w / 2 + 1.6;
  box(g, 2.0, 1.0, 0.6, plain('#5b4330', 0.6), counterX, 0.6, -D + 1.3, true);
  box(g, 2.1, 0.06, 0.7, plain('#e9e4da', 0.4), counterX, 1.12, -D + 1.3);
  if (S.shelves) { box(g, w - 1.2, 2.4, 0.4, shelfTex(S.shelves), 0.6, 1.3, -D + 0.3); if (w > 7) box(g, 0.4, 1.5, 2.4, shelfTex(S.shelves), w / 2 - 1.6, 0.85, -D / 2 - 0.2, true); }
  else box(g, w - 1.2, 1.2, 0.06, plain('#cfd8dc', 0.05, 0.6), 0.6, 1.8, -D + 0.12); // 거울(이발소)
  const seats = [];
  if (S.tables) for (let i = 0; i < Math.max(1, Math.floor(w / 3.2)); i++) {
    const tx = -w / 2 + 1.8 + i * 2.6 + (w > 7 ? 1.2 : 0), tz = -1.6;
    if (tx > w / 2 - 1) break;
    box(g, 0.08, 0.72, 0.08, dark, tx, 0.42, tz); const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14), plain('#f3efe6', 0.5)); top.position.set(tx, 0.8, tz); g.add(top);
    for (const s of [-1, 1]) { box(g, 0.36, 0.05, 0.36, dark, tx + s * 0.62, 0.5, tz); box(g, 0.36, 0.42, 0.04, dark, tx + s * 0.62, 0.72, tz + 0.18 * 0); seats.push({ x: tx + s * 0.62, z: tz, ry: s < 0 ? Math.PI / 2 : -Math.PI / 2 }); }
  }
  // 앞면: 아래 판(굽도리) + 쇼윈도 + 문 + 기둥 + 간판 + 차양
  const doorX = w / 2 - 1.0, dw = 1.1;
  box(g, w - 0.02, 0.55, 0.16, fm, 0, 0.3, 0.06);
  for (const s of [-1, 1]) box(g, 0.3, H, 0.26, fm, s * (w / 2 - 0.16), H / 2, 0.1, true);
  box(g, 0.12, H - 1.0, 0.16, fm, doorX - dw / 2 - 0.1, (H - 1.0) / 2 + 0.05, 0.08);
  box(g, w, 0.16, 0.2, fm, 0, H - 1.05, 0.08);
  const gw = doorX - dw / 2 - 0.16 - (-w / 2 + 0.32);
  plane(g, gw, H - 1.75, shopGlass(), -w / 2 + 0.32 + gw / 2, 0.58 + (H - 1.75) / 2, 0.06).renderOrder = 2;
  for (let i = 1; i < Math.round(gw / 1.6); i++) box(g, 0.05, H - 1.75, 0.06, fm, -w / 2 + 0.32 + (gw / Math.round(gw / 1.6)) * i, 0.58 + (H - 1.75) / 2, 0.07);
  // 문: 유리 패널 문(문짝은 live 일 때 움직인다)
  const leaf = new THREE.Group(); leaf.position.set(doorX - dw / 2, 0.06, 0.05); const L = new THREE.Group(); leaf.add(L);
  box(L, dw, 0.12, 0.06, fm, dw / 2, 0.06, 0); box(L, dw, 0.12, 0.06, fm, dw / 2, 2.4, 0);
  box(L, 0.1, 2.46, 0.06, fm, 0.05, 1.23, 0); box(L, 0.1, 2.46, 0.06, fm, dw - 0.05, 1.23, 0);
  plane(L, dw - 0.2, 2.2, shopGlass(), dw / 2, 1.23, 0).renderOrder = 2;
  box(L, 0.04, 0.4, 0.06, plain('#c9ccd0', 0.3, 0.8), dw - 0.2, 1.1, 0.05);
  if (live) { leaf.name = 'live-door'; mergeKids(L); }
  g.add(leaf);
  box(g, dw + 0.1, H - 3.1, 0.08, plain('#1c242b', 0.6), doorX, 2.55 + (H - 3.1) / 2, 0.02);
  // 간판(앞면 위 띠) + 돌출 간판
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.7, 0.72), once('sign' + kind + w.toFixed(1), () => new THREE.MeshStandardMaterial({ map: textTexture({ t: S.sign.toUpperCase(), size: 92, font: 800 }, { w: 1024, h: 160, bg: S.color, color: '#f6f1e3' }), roughness: 0.6 })));
  sign.position.set(0, H - 0.55, 0.22); g.add(sign);
  box(g, w, 0.12, 0.34, dark, 0, H - 0.12, 0.16);
  const bm = once('bl' + kind, () => new THREE.MeshStandardMaterial({ map: textTexture({ t: S.sign, size: 70, font: 800 }, { w: 384, h: 256, bg: S.color, color: '#ffffff' }) }));
  const blade = new THREE.Mesh(boxGeo(0.06, 0.62, 0.9), [fm, fm, fm, fm, bm, bm]);
  blade.rotation.y = Math.PI / 2; blade.position.set(-w / 2 + 0.6, H + 0.55, 0.65); blade.castShadow = true; g.add(blade);
  box(g, 0.04, 0.04, 0.9, dark, -w / 2 + 0.6, H + 0.9, 0.5);
  // 차양: 앞으로 기운 줄무늬 천 + 옆면
  const aw = new THREE.Mesh(new THREE.PlaneGeometry(gw + 0.4, 1.25), awningTex(...S.awn));
  aw.material.map.repeat.set(Math.max(2, Math.round(gw / 1.2)), 1);
  aw.rotation.x = -1.05; aw.position.set(-w / 2 + 0.32 + gw / 2, H - 1.4, 0.55); aw.castShadow = true; g.add(aw);
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(gw + 0.4, 0.22), plain(S.awn[0], 0.9)); fr.material.side = THREE.DoubleSide; fr.position.set(aw.position.x, H - 1.98, 1.1); g.add(fr);
  // 가게 안 걸어 다닐 점(로컬)
  const spots = [{ x: counterX + 0.3, z: -D + 2.0 }, { x: 0.4, z: -D + 1.0 }, { x: w / 2 - 2.2, z: -D / 2 }, { x: -w / 2 + 1.4, z: -1.2 }, { x: doorX - 0.4, z: -1.6 }];
  return { door: { x: doorX, z: 0, leaf: L, pivot: leaf, w: dw }, spots, seats, clerk: { x: counterX, z: -D + 0.75 }, D };
}
