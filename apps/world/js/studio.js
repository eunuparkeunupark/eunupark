// 카페·공방(Village 의 Market·WorkShop 을 크게 다시 지음): 남서쪽 울타리 문(x=-108) 건너편 남쪽 건물 줄, 앞면이 공원(북쪽).
// 카페(옛 마켓): 갈색 톤(라떼 회벽·호두나무 징두리·오크 마루), 테이블·진열장·카운터·직원·주문은 cafe.js.
// 공방: 황토 회벽·어두운 마루·물감 튄 벽·WorkShop 간판·벽 팔레트, 서로 마주 보는 이젤 쌍(의자 + 이젤 + 옆 탁자의 물감 팔레트) 6쌍.
// 의자에 Shift 로 앉으면 1인칭으로 마주 앉은 사람을 보고, 오른쪽 그리기 패널(#easel)에서 상대를 그린다(색 10·굵기 3·지우개·전체 지우기).
// 획은 P2P stk {s, c, w, p}(70ms 묶음)로 모두에게 → 3D 이젤 캔버스에도 그려짐. 아래 교환 버튼: 둘 다 누르면 서로의 그림(JPEG)을
// P2P stx 로 주고받아 '상대가 그려 준 나'를 폴라로이드로 보여 주고 PNG 로 받을 수 있다. 서버에 남기지 않는다.
// 좌표: 건물 local(앞면 +z = 세계 -z(공원), 입구 z=0, 안쪽 -z), 건물은 y 축으로 π 돌아 있음: 세계 = (x0 - lx, Z0 - lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { mk, rng, lazyTex, boxGeo } from './gfx.js';
import { tmat } from './v/tex.js';
import { flattenSteps } from './aquarium.js';
import { makeAvatar } from './avatar.js';
import { cafeInside, CAFE } from './cafe.js';
import { lotMid } from './lots.js';
import { roomSeen } from './bkit.js';

const BZ = PARK.z1 + 24, Z0 = -(BZ + 0.5), SG = 1, RY = 0; // 북쪽 줄(앞면이 +z 공원): SG 1·RY 0 (남쪽 줄이면 Z0 = BZ + 0.5, SG -1, RY π)
const W = 10, D = 18, CEIL = 5.0, DW = 1.25, DH = 3.1;
// 겉벽은 구획 경계에서 LI 만큼 안쪽(옆 건물 벽과 같은 평면에서 겹치지 않게). 옆벽은 앞벽 뒤에서 시작하고 뒷벽은 옆벽 사이에 끼워 모서리 끝면이 앞면과 겹치지 않게
const LI = 0.03;
const shellWalls = (m, H) => [bx(0.35, H, D - 0.35, m, -W + LI + 0.175, H / 2, -(D + 0.35) / 2), bx(0.35, H, D - 0.35, m, W - LI - 0.175, H / 2, -(D + 0.35) / 2), bx(2 * (W - LI) - 0.7, H, 0.35, m, 0, H / 2, -D + 0.175)];
export const STUDIOS = [{ kind: 'cafe', x: lotMid('cafe'), open: true }, { kind: 'workshop', x: lotMid('workshop'), open: true }]; // 카페(cafe.js)·공방
export const STUDIO_SPAN = [-131, -85]; // city.js 가 남쪽 줄에서 비우는 x 범위
const PAIRS = [[-6.3, -6.0], [0, -6.0], [6.3, -6.0], [-6.3, -12.8], [0, -12.8], [6.3, -12.8]]; // 공방 이젤 쌍 6개
const COLORS = ['#1a1a1a', '#ffffff', '#e0301e', '#f28c28', '#f2c230', '#3fae4a', '#2f7fd0', '#8e3fc0', '#f2c9a5', '#8a5634'];
const SIZES = [0.008, 0.02, 0.045], ERASE = -1, PAPER = '#fbf8f1';
const CW3 = 288, CH3 = 360, CWD = 600, CHD = 750; // 3D 캔버스 / 패널 캔버스

const toW = (b, lx, lz) => ({ x: b.x + SG * lx, z: Z0 + SG * lz });
const toL = (b, x, z) => ({ lx: SG * (x - b.x), lz: SG * (z - Z0) });
const rectW = (b, lx0, lx1, lz0, lz1) => { const a = toW(b, lx0, lz0), c = toW(b, lx1, lz1); return { x0: Math.min(a.x, c.x), x1: Math.max(a.x, c.x), z0: Math.min(a.z, c.z), z1: Math.max(a.z, c.z) }; };

const tex = (w, h, draw, rep) => { const t = lazyTex(w, h, draw); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
const noise = (x, w, h, n, a, r) => { for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
const plaster = (c, rep, seed = 1) => tex(256, 256, (x, w, h) => { x.fillStyle = c; x.fillRect(0, 0, w, h); const r = rng(seed); noise(x, w, h, 2600, 0.07, r); for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,255,255,${0.03 * r()})`; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 50, 8 + r() * 20, r() * 3, 0, 7); x.fill(); } }, rep);
const planks = (c, rep, seed = 3, vert = false) => tex(512, 512, (x, w, h) => {
  const r = rng(seed), rows = 8, rh = h / rows; const base = new THREE.Color(c);
  x.fillStyle = '#' + base.clone().multiplyScalar(0.92).getHexString(); x.fillRect(0, 0, w, h);
  for (let i = 0; i < rows; i++) {
    let off = r() * w;
    for (let k = -1; k < 3; k++) {
      const len = 160 + r() * 200, sh = 0.85 + r() * 0.3, cc = base.clone().multiplyScalar(sh);
      x.fillStyle = '#' + cc.getHexString(); const xx = (off + k * 260) % w;
      if (vert) x.fillRect(i * rh, xx, rh - 3, len); else x.fillRect(xx, i * rh, len, rh - 3);
    }
    x.fillStyle = 'rgba(0,0,0,.35)'; if (vert) x.fillRect(i * rh + rh - 3, 0, 3, h); else x.fillRect(0, i * rh + rh - 3, w, 3);
    for (let k = 0; k < 14; k++) { x.strokeStyle = `rgba(0,0,0,${0.06 + r() * 0.08})`; x.lineWidth = 1; x.beginPath(); const y = i * rh + r() * rh; if (vert) { x.moveTo(y, 0); x.lineTo(y + (r() - 0.5) * 6, h); } else { x.moveTo(0, y); x.lineTo(w, y + (r() - 0.5) * 6); } x.stroke(); }
  }
  noise(x, w, h, 3000, 0.08, r);
}, rep);
const tiles = (a, b, rep) => tex(256, 256, (x, w, h) => { const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? b : a; x.fillRect(i * s, j * s, s, s); } x.strokeStyle = 'rgba(80,60,40,.35)'; x.lineWidth = 3; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); } noise(x, w, h, 2000, 0.07, rng(9)); }, rep);
const signTex = (text, { w = 1024, h = 256, bg, fg, border, font = "900 {px}px Georgia, 'Noto Sans KR', serif", size = 150 }) => tex(w, h, (x) => {
  if (bg) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.fillRect(0, 0, w, h); }
  if (border) { x.strokeStyle = border; x.lineWidth = 14; x.strokeRect(20, 20, w - 40, h - 40); x.lineWidth = 3; x.strokeRect(38, 38, w - 76, h - 76); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font.replace('{px}', size);
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowOffsetY = 5; x.shadowBlur = 6; x.fillText(text, w / 2, h / 2 + size * 0.05);
});
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.8, metalness: o.metal ?? 0, ...(o.map ? { map: o.map } : {}), ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.side ? { side: o.side } : {}), ...(o.transparent ? { transparent: true, opacity: o.opacity, depthWrite: false } : {}) });
const bx = (w, h, d, m, x, y, z, p) => { const o = mk(boxGeo(w, h, d), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
const cyl = (r0, r1, h, m, x, y, z, p, seg = 14) => { const o = mk(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
// 벽 한 장: 윤곽(아래 가장자리에 닿는 문은 윤곽 홈) + 창 구멍 → 두께 있는 벽
function wallShape(w0, w1, h, doors, wins) {
  const s = new THREE.Shape(); s.moveTo(w0, 0);
  for (const d of [...doors].sort((a, b) => a.x0 - b.x0)) { s.lineTo(d.x0, 0); s.lineTo(d.x0, d.y1); s.lineTo(d.x1, d.y1); s.lineTo(d.x1, 0); }
  s.lineTo(w1, 0); s.lineTo(w1, h); s.lineTo(w0, h); s.lineTo(w0, 0);
  for (const q of wins) { const p = new THREE.Path(); p.moveTo(q.x0, q.y0); p.lineTo(q.x0, q.y1); p.lineTo(q.x1, q.y1); p.lineTo(q.x1, q.y0); p.lineTo(q.x0, q.y0); s.holes.push(p); }
  return s;
}
const wallMesh = (shape, depth, m, uvk = 1) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvk, uv.getY(i) * uvk); return mk(g, m); };
const lining = (shape, m) => { const g = new THREE.ShapeGeometry(shape); const o = new THREE.Mesh(g, m); return o; };

// ── 가구 ──
function chair(p, lx, lz, ry, wood, dark) {
  const g = new THREE.Group(); g.position.set(lx, 0, lz); g.rotation.y = ry; p.add(g);
  bx(0.5, 0.06, 0.46, wood, 0, 0.46, 0, g);
  for (const sx of [-0.21, 0.21]) for (const sz of [-0.19, 0.19]) bx(0.05, 0.44, 0.05, dark, sx, 0.22, sz, g);
  for (const sx of [-0.21, 0.21]) bx(0.05, 0.56, 0.05, dark, sx, 0.76, -0.2, g);
  bx(0.48, 0.14, 0.04, wood, 0, 0.98, -0.21, g); bx(0.48, 0.08, 0.035, wood, 0, 0.74, -0.21, g);
  bx(0.44, 0.03, 0.03, dark, 0, 0.12, 0.19, g); bx(0.44, 0.03, 0.03, dark, 0, 0.12, -0.19, g);
}
function easelModel(p, lx, lz, ry, wood) {
  const g = new THREE.Group(); g.position.set(lx, 0, lz); g.rotation.y = ry; p.add(g);
  const leg = (x0, z0, x1, y1, z1) => { const a = new THREE.Vector3(x0, 0, z0), b = new THREE.Vector3(x1, y1, z1), L = a.distanceTo(b); const o = bx(0.045, L, 0.045, wood, (x0 + x1) / 2, y1 / 2, (z0 + z1) / 2, g); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); };
  leg(-0.36, 0.0, -0.12, 1.92, -0.09); leg(0.36, 0.0, 0.12, 1.92, -0.09); leg(0, -0.72, 0, 1.72, -0.14); // 다리는 모두 캔버스 뒤
  bx(0.86, 0.05, 0.14, wood, 0, 0.7, 0.03, g); bx(0.86, 0.03, 0.025, wood, 0, 0.735, 0.09, g); // 받침 + 턱(캔버스 아래)
  bx(0.5, 0.05, 0.05, wood, 0, 1.6, -0.06, g); // 위 가로대(캔버스 뒤)
  const board = bx(0.7, 0.86, 0.025, M('#efe6d2', { rough: 0.9 }), 0, 1.17, 0.0, g); board.rotation.x = -0.06;
  // 받침 위 붓 두 자루
  for (const [x, c] of [[-0.22, '#c8141c'], [0.18, '#2f5fd0']]) { const b = cyl(0.012, 0.012, 0.36, M(c, { rough: 0.4 }), x, 0.745, 0.06, g, 6); b.rotation.z = Math.PI / 2 + (x > 0 ? 0.08 : -0.06); }
  return g;
}
// 물감 팔레트(엄지 구멍 + 물감 방울) 를 올린 작은 탁자 + 붓 꽂은 병
function paletteTable(p, lx, lz, ry, wood, dark, seed) {
  const g = new THREE.Group(); g.position.set(lx, 0, lz); g.rotation.y = ry; p.add(g);
  cyl(0.24, 0.24, 0.04, wood, 0, 0.62, 0, g, 20); cyl(0.03, 0.04, 0.6, dark, 0, 0.3, 0, g, 8); cyl(0.16, 0.18, 0.03, dark, 0, 0.015, 0, g, 16);
  const sh = new THREE.Shape(); sh.absellipse(0, 0, 0.17, 0.12, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path(); hole.absellipse(-0.08, -0.03, 0.025, 0.022, 0, Math.PI * 2, true, 0); sh.holes.push(hole);
  const pal = mk(new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 20 }), M('#d9b07a', { rough: 0.55 }));
  pal.rotation.x = -Math.PI / 2; pal.position.set(0, 0.645, 0); pal.rotation.z = seed; g.add(pal);
  const r = rng(seed * 100 + 7);
  COLORS.slice(1, 8).forEach((c, i) => { const a = 0.4 + i * 0.72, d = 0.68 + r() * 0.12; const b = mk(new THREE.SphereGeometry(0.022 + r() * 0.01, 10, 6), M(c, { rough: 0.25 })); b.scale.set(1, 0.4, 1); const v = new THREE.Vector2(Math.cos(a) * 0.17 * d, Math.sin(a) * 0.12 * d).rotateAround(new THREE.Vector2(), seed); b.position.set(v.x, 0.665, -v.y); g.add(b); });
  const jar = cyl(0.05, 0.045, 0.14, M('#bfe0f0', { rough: 0.1, transparent: true, opacity: 0.55 }), 0.12, 0.71, 0.1, g, 12); jar.castShadow = false;
  for (let i = 0; i < 3; i++) { const b = cyl(0.008, 0.008, 0.3, M(['#c8141c', '#d9b07a', '#2a1a10'][i], { rough: 0.4 }), 0.12 + (i - 1) * 0.015, 0.82, 0.1, g, 5); b.rotation.z = (i - 1) * 0.18; }
}
function pendant(p, lx, lz, shadeM, bulbM, cordM, y = CEIL) {
  cyl(0.008, 0.008, 1.3, cordM, lx, y - 0.65, lz, p, 4);
  const s = mk(new THREE.CylinderGeometry(0.08, 0.32, 0.26, 18, 1, true), shadeM); s.position.set(lx, y - 1.4, lz); p.add(s);
  const b = mk(new THREE.SphereGeometry(0.075, 12, 8), bulbM); b.position.set(lx, y - 1.5, lz); p.add(b);
}
function plant(p, lx, lz, s, potM, leafM, seed) {
  const r = rng(seed);
  cyl(0.24 * s, 0.18 * s, 0.42 * s, potM, lx, 0.21 * s, lz, p, 14);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + r(), h = (0.5 + r() * 0.6) * s; const l = mk(new THREE.SphereGeometry(0.16 * s, 8, 6), leafM); l.scale.set(0.6, 1.8, 0.35); l.position.set(lx + Math.cos(a) * 0.14 * s, 0.42 * s + h * 0.5, lz + Math.sin(a) * 0.14 * s); l.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); p.add(l); }
}
// 벽에 거는 액자(추상화)
const artTex = (seed) => tex(256, 320, (x, w, h) => {
  const r = rng(seed); x.fillStyle = ['#f3ead8', '#e9eef2', '#f6e3d3'][seed % 3]; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { x.fillStyle = COLORS[2 + ((r() * 8) | 0)]; x.globalAlpha = 0.75; const k = r(); x.beginPath(); if (k < 0.4) x.arc(r() * w, r() * h, 20 + r() * 60, 0, 7); else if (k < 0.7) x.rect(r() * w * 0.7, r() * h * 0.7, 30 + r() * 90, 20 + r() * 90); else { x.moveTo(r() * w, r() * h); x.lineTo(r() * w, r() * h); x.lineTo(r() * w, r() * h); } x.fill(); }
  x.globalAlpha = 1; x.strokeStyle = '#1a1a1a'; x.lineWidth = 4; x.beginPath(); x.moveTo(r() * w, r() * h); x.bezierCurveTo(r() * w, r() * h, r() * w, r() * h, r() * w, r() * h); x.stroke();
});
function frameArt(p, lx, y, lz, ry, w, h, seed, frameM) {
  const g = new THREE.Group(); g.position.set(lx, y, lz); g.rotation.y = ry; p.add(g);
  bx(w + 0.12, h + 0.12, 0.05, frameM, 0, 0, 0, g);
  const a = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M('#ffffff', { map: artTex(seed), rough: 0.9 })); a.position.z = 0.03; g.add(a);
}
// 실내 장식 창(옆벽): 밝은 하늘 판 + 창틀 + 창턱
function fakeWindow(p, lx, y, lz, ry, w, h, frameM, skyM) {
  const g = new THREE.Group(); g.position.set(lx, y, lz); g.rotation.y = ry; p.add(g);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), skyM); s.position.z = 0.01; g.add(s);
  for (const sx of [-1, 1]) bx(0.08, h + 0.1, 0.08, frameM, sx * w / 2, 0, 0.03, g);
  for (const sy of [-1, 1]) bx(w + 0.1, 0.08, 0.08, frameM, 0, sy * h / 2, 0.03, g);
  bx(0.05, h, 0.05, frameM, 0, 0, 0.04, g); bx(w, 0.05, 0.05, frameM, 0, h * 0.1, 0.04, g);
  bx(w + 0.3, 0.06, 0.2, frameM, 0, -h / 2 - 0.06, 0.1, g);
}

// ── 겉모습 ──
function* cafeExterior(ext, b) {
  const H = 7.4;
  const brick = tmat('brick', 0.42, 0.42), trim = M('#e9dcc4', { rough: 0.6 }), stone = tmat('stone', 0.5, 0.5), wood = M('#3b2618', { rough: 0.6 });
  const wins = [{ x0: -8.0, x1: -2.6, y0: 0.75, y1: 3.15 }, { x0: 2.6, x1: 8.0, y0: 0.75, y1: 3.15 }];
  const door = { x0: -DW, x1: DW, y1: DH };
  const sh = wallShape(-W + LI, W - LI, H, [door], wins);
  const f = wallMesh(sh, 0.35, brick); f.position.z = -0.35; ext.add(f);
  ext.add(...shellWalls(brick, H));
  const roof = bx(2 * W - 0.1, 0.3, D - 0.06, M('#4b4f55', { rough: 0.9 }), 0, CEIL + 0.3, -D / 2); yield; roof.castShadow = false; ext.add(roof);
  // 돌 밑단(문 자리 비움) · 코니스 · 난간 갓돌
  for (const s of [-1, 1]) { ext.add(bx(W - DW - 0.1, 0.55, 0.12, stone, s * (W + DW + 0.1) / 2, 0.275, 0.05)); yield; } yield;
  ext.add(bx(2 * W + 0.3, 0.22, 0.4, trim, 0, 6.55, 0.08), bx(2 * W + 0.2, 0.1, 0.3, trim, 0, 6.38, 0.05), bx(2 * W + 0.4, 0.16, 0.5, trim, 0, H + 0.08, -0.05));
  for (let i = 0; i < 21; i++) { ext.add(bx(0.14, 0.16, 0.14, trim, -W + 0.5 + i * (2 * W - 1) / 20, 6.36, 0.17)); yield; } yield; // 치형 장식
  // 가게 앞 나무 틀: 기둥·문틀·창 사이 중간 기둥·창턱
  for (const x of [-W + 0.2, -8.1, -2.5, -DW - 0.08, DW + 0.08, 2.5, 8.1, W - 0.2]) { ext.add(bx(0.22, 3.45, 0.18, wood, x, 1.72, 0.06)); yield; } yield;
  ext.add(bx(2 * W, 0.26, 0.24, wood, 0, 3.47, 0.08));
  for (const q of wins) { const cx = (q.x0 + q.x1) / 2; ext.add(bx(q.x1 - q.x0 + 0.3, 0.1, 0.32, wood, cx, q.y0 - 0.05, 0.1), bx(0.08, q.y1 - q.y0, 0.1, wood, cx, (q.y0 + q.y1) / 2, -0.15));
    const g = new THREE.Mesh(new THREE.PlaneGeometry(q.x1 - q.x0, q.y1 - q.y0), M('#bcd8e8', { rough: 0.05, metal: 0.3, transparent: true, opacity: 0.22 })); g.position.set(cx, (q.y0 + q.y1) / 2, -0.17); ext.add(g);
    // 창 아래 꽃 상자
    ext.add(bx(q.x1 - q.x0 - 0.4, 0.34, 0.42, wood, cx, 0.4, 0.32));
    const r = rng(q.x0 * 10 | 0); for (let i = 0; i < 14; i++) { const fl = mk(new THREE.SphereGeometry(0.11, 8, 6), M(['#e0301e', '#f2c230', '#ffffff', '#e86ea0'][i % 4], { rough: 0.6 })); fl.position.set(q.x0 + 0.35 + r() * (q.x1 - q.x0 - 0.7), 0.64 + r() * 0.1, 0.25 + r() * 0.15); ext.add(fl); } yield;
    for (let i = 0; i < 9; i++) { const l = mk(new THREE.SphereGeometry(0.16, 8, 6), M('#3f7a34', { rough: 0.8 })); l.scale.y = 0.6; l.position.set(q.x0 + 0.35 + i * (q.x1 - q.x0 - 0.7) / 8, 0.58, 0.32); ext.add(l); } yield;
  } yield;
  // CAFÉ 간판(호두나무 판 + 놋쇠 테두리, 나무 틀) + 위 조명 셋
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.75), M('#ffffff', { map: signTex('CAFÉ', { bg: ['#5a3a22', '#3b2618'], fg: '#f3e2c4', border: '#c9a45a', size: 170 }), rough: 0.5 }));
  sg.position.set(0, 4.75, 0.17); ext.add(sg); ext.add(bx(8.9, 2.0, 0.22, wood, 0, 4.75, 0.05));
  const lampM = M('#3b2618', { rough: 0.4, metal: 0.5 }), bulb = new THREE.MeshBasicMaterial({ color: '#ffd38a' });
  for (const x of [-3, 0, 3]) { ext.add(bx(0.06, 0.06, 0.7, lampM, x, 5.95, 0.4)); const s = mk(new THREE.ConeGeometry(0.22, 0.24, 14, 1, true), lampM); s.position.set(x, 5.86, 0.75); ext.add(s); const bb = mk(new THREE.SphereGeometry(0.07, 8, 6), bulb); bb.position.set(x, 5.76, 0.75); ext.add(bb); yield; } yield;
  // 갈색·크림 줄무늬 차양(창 위 비스듬히) + 물결 가장자리
  const STR = 24, AW = 2 * W - 0.6, red = M('#6e4a2d', { rough: 0.7, side: THREE.DoubleSide }), cream = M('#f1e4cc', { rough: 0.7, side: THREE.DoubleSide });
  for (let i = 0; i < STR; i++) {
    const x = -AW / 2 + (i + 0.5) * AW / STR, m = i % 2 ? cream : red;
    const s = mk(new THREE.PlaneGeometry(AW / STR, 1.7), m); s.position.set(x, 3.25, 0.72); s.rotation.x = -Math.PI / 2 + 0.55; ext.add(s);
    const fl = mk(new THREE.CircleGeometry(AW / STR / 2, 12, Math.PI, Math.PI), m); fl.position.set(x, 2.84, 1.43); ext.add(fl);
    const fr = mk(new THREE.PlaneGeometry(AW / STR, 0.22), m); fr.position.set(x, 2.95, 1.43); ext.add(fr);
    yield;
  } yield;
  for (const s of [-1, 1]) { const a = bx(0.04, 0.04, 1.65, M('#2a2a2a', { metal: 0.6, rough: 0.4 }), s * (AW / 2), 3.25, 0.72); a.rotation.x = 0.55; ext.add(a); yield; } yield;
  // 문 옆 칠판 입간판
  const ab = new THREE.Group(); ab.position.set(3.3, 0, 1.8); ab.rotation.y = -0.3; ext.add(ab);
  const chalkT = tex(256, 320, (x, w, h) => { x.fillStyle = '#2f3b33'; x.fillRect(0, 0, w, h); x.fillStyle = '#f3f0e6'; x.textAlign = 'center'; x.font = "italic 700 46px Georgia, serif"; x.fillText('Bread', w / 2, 90); x.fillText('& Coffee', w / 2, 145); x.strokeStyle = '#f2c9a5'; x.lineWidth = 5; x.beginPath(); x.moveTo(w / 2 - 40, 195); x.lineTo(w / 2 - 32, 262); x.lineTo(w / 2 + 32, 262); x.lineTo(w / 2 + 40, 195); x.closePath(); x.stroke(); x.beginPath(); x.arc(w / 2 + 46, 225, 14, -1.4, 1.4); x.stroke(); for (const dx of [-14, 4]) { x.beginPath(); x.moveTo(w / 2 + dx, 185); x.bezierCurveTo(w / 2 + dx - 10, 170, w / 2 + dx + 10, 160, w / 2 + dx, 145 + 25); x.stroke(); } }); yield;
  for (const s of [-1, 1]) { const pnl = bx(0.62, 0.95, 0.04, M('#ffffff', { map: chalkT, rough: 0.9 }), 0, 0.55, s * 0.17, ab); pnl.rotation.x = s * 0.18; pnl.rotation.y = s > 0 ? 0 : Math.PI; yield; } yield;
  // 가게 앞 작은 비스트로 테이블 둘(의자 둘씩, 장식)
  const iron = M('#2a211b', { rough: 0.5, metal: 0.5 }), tw = M('#8a5a36', { rough: 0.55 });
  for (const tx of [-6.2, 6.2]) { cyl(0.36, 0.36, 0.04, tw, tx, 0.74, 2.1, ext, 24); cyl(0.03, 0.03, 0.72, iron, tx, 0.37, 2.1, ext, 8); cyl(0.2, 0.22, 0.03, iron, tx, 0.015, 2.1, ext, 16);
    for (const s of [-1, 1]) chair(ext, tx + s * 0.75, 2.1, -s * Math.PI / 2, tw, iron); yield; }
}
function* workshopExterior(ext, b) {
  const H = 5.4;
  const stucco = tmat('stucco', 0.35, 0.35), beam = M('#3a2716', { rough: 0.75 }), stone = tmat('stone', 0.5, 0.5), roofM = tmat('roofRed', 0.35, 0.35);
  const wins = [{ x0: -7.4, x1: -4.0, y0: 1.2, y1: 3.1 }, { x0: 4.0, x1: 7.4, y0: 1.2, y1: 3.1 }];
  const sh = wallShape(-W + LI, W - LI, H, [{ x0: -DW, x1: DW, y1: DH }], wins);
  const f = wallMesh(sh, 0.35, stucco); f.position.z = -0.35; ext.add(f);
  ext.add(...shellWalls(stucco, H));
  for (const s of [-1, 1]) { ext.add(bx(W - DW - 0.1, 0.6, 0.14, stone, s * (W + DW + 0.1) / 2, 0.3, 0.05)); yield; } yield;
  // 반목조: 세로 기둥·가로 들보·창 사이 X 가새
  const fz = 0.05;
  for (const x of [-W + 0.15, -7.65, -3.75, -DW - 0.12, DW + 0.12, 3.75, 7.65, W - 0.15]) { ext.add(bx(0.26, H - 0.6, 0.12, beam, x, 0.6 + (H - 0.6) / 2, fz)); yield; } yield;
  for (const s of [-1, 1]) { ext.add(bx(W - DW - 0.12, 0.26, 0.14, beam, s * (W + DW + 0.12) / 2, 0.66, fz)); yield; } yield; // 아래 들보는 문 자리를 비움(문 앞 턱 없음)
  ext.add(bx(2 * W, 0.24, 0.14, beam, 0, 3.4, fz), bx(2 * W, 0.28, 0.14, beam, 0, H - 0.14, fz));
  for (const [x0, x1] of [[-W + 0.15, -7.65], [-3.75, -DW - 0.12], [DW + 0.12, 3.75], [7.65, W - 0.15]]) for (const [y0, y1] of [[0.78, 3.28], [3.52, H - 0.28]]) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0);
    for (const s of [-1, 1]) { const o = bx(L, 0.16, 0.1, beam, cx, cy, fz - 0.01); o.rotation.z = s * a; ext.add(o); }
  } yield;
  for (const [x0, x1] of [[-7.65, -3.75], [3.75, 7.65]]) { const cx = (x0 + x1) / 2, L = Math.hypot(x1 - x0, H - 0.28 - 3.52), a = Math.atan2(H - 0.28 - 3.52, x1 - x0); for (const s of [-1, 1]) { const o = bx(L, 0.16, 0.1, beam, cx, (3.52 + H - 0.28) / 2, fz - 0.01); o.rotation.z = s * a; ext.add(o); } yield; } yield;
  // 창: 십자 창살 + 창턱 꽃 상자 + 덧창
  for (const q of wins) { const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, w = q.x1 - q.x0, h = q.y1 - q.y0;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M('#bcd8e8', { rough: 0.05, metal: 0.3, transparent: true, opacity: 0.22 })); g.position.set(cx, cy, -0.17); ext.add(g);
    ext.add(bx(0.08, h, 0.08, beam, cx, cy, -0.15), bx(w, 0.08, 0.08, beam, cx, cy, -0.15), bx(w + 0.3, 0.1, 0.3, beam, cx, q.y0 - 0.05, 0.1));
    for (const s of [-1, 1]) { const sht = bx(w / 2 - 0.05, h + 0.1, 0.06, M('#2f5d4a', { rough: 0.7 }), cx + s * (w / 2 + w / 4 + 0.05), cy, 0.14); ext.add(sht); for (let k = 0; k < 6; k++) ext.add(bx(w / 2 - 0.12, 0.03, 0.04, M('#244a3a', { rough: 0.7 }), cx + s * (w / 2 + w / 4 + 0.05), q.y0 + 0.12 + k * h / 6, 0.18)); } yield;
    ext.add(bx(w, 0.3, 0.36, M('#6b4a2b'), cx, q.y0 - 0.28, 0.3));
    const r = rng(q.x0 * 7 | 0); for (let i = 0; i < 12; i++) { const fl = mk(new THREE.SphereGeometry(0.1, 8, 6), M(['#e0301e', '#f2c230', '#8e3fc0', '#ffffff'][i % 4], { rough: 0.6 })); fl.position.set(q.x0 + 0.2 + r() * (w - 0.4), q.y0 - 0.05 + r() * 0.1, 0.3 + (r() - 0.5) * 0.2); ext.add(fl); } yield;
  } yield;
  // 문 위 WORKSHOP 판 + 문 양옆 등
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.85), M('#ffffff', { map: signTex('WORKSHOP', { bg: ['#6a4423', '#4b2f17'], fg: '#fff1d0', border: '#3a2716', size: 150 }), rough: 0.6 }));
  sg.position.set(0, 3.95, 0.2); ext.add(sg); ext.add(bx(4.4, 1.0, 0.12, beam, 0, 3.95, 0.12));
  const lampM = M('#1d1d1d', { rough: 0.4, metal: 0.6 }), glowM = new THREE.MeshBasicMaterial({ color: '#ffd98a' });
  for (const s of [-1, 1]) { const x = s * (DW + 0.65); ext.add(bx(0.06, 0.4, 0.3, lampM, x, 2.6, 0.18)); ext.add(bx(0.24, 0.36, 0.24, glowM, x, 2.45, 0.38), bx(0.3, 0.05, 0.3, lampM, x, 2.66, 0.38), bx(0.26, 0.04, 0.26, lampM, x, 2.25, 0.38)); yield; } yield;
  // 팔레트 간판: 오른쪽 모서리 철 팔에 매단 큰 팔레트
  const ps = new THREE.Group(); ps.position.set(W - 1.2, 4.2, 1.05); ext.add(ps);
  { const s = new THREE.Shape(); s.absellipse(0, 0, 0.75, 0.55, 0, Math.PI * 2, false, 0); const hole = new THREE.Path(); hole.absellipse(-0.36, -0.14, 0.1, 0.09, 0, Math.PI * 2, true, 0); s.holes.push(hole);
    const pg = mk(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 32 }), M('#d9b07a', { rough: 0.55 })); pg.rotation.y = Math.PI / 2; ps.add(pg);
    COLORS.slice(2, 9).forEach((c, i) => { const a = 0.5 + i * 0.75; for (const sd of [-1, 1]) { const bb = mk(new THREE.SphereGeometry(0.075, 10, 6), M(c, { rough: 0.25 })); bb.scale.set(0.35, 1, 1); bb.position.set(sd > 0 ? 0.1 : -0.04, Math.sin(a) * 0.38, Math.cos(a) * 0.52 * sd); ps.add(bb); } }); yield;
    ext.add(bx(0.06, 0.06, 1.5, lampM, W - 1.2, 4.95, 0.7)); ps.add(bx(0.02, 0.2, 0.02, lampM, 0, 0.62, -0.3), bx(0.02, 0.2, 0.02, lampM, 0, 0.62, 0.3)); } yield;
  // 박공 지붕(용마루가 앞면과 나란히) + 박공 벽 + 굴뚝
  { const rise = 3.2, half = D / 2 + 0.6, L = Math.hypot(half, rise) + 0.2, a = Math.atan2(rise, half);
    for (const s of [-1, 1]) { const sl = bx(2 * W - 0.08, 0.26, L, roofM, 0, H + rise / 2 + 0.1, -D / 2 + s * half / 2); sl.rotation.x = s * a; sl.castShadow = false; ext.add(sl); yield; } yield;
    ext.add(bx(2 * W + 0.9, 0.22, 0.36, beam, 0, H + rise + 0.15, -D / 2));
    const tri = new THREE.Shape(); tri.moveTo(-D / 2, 0); tri.lineTo(D / 2, 0); tri.lineTo(0, rise); tri.lineTo(-D / 2, 0);
    for (const s of [-1, 1]) { const t = mk(new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false }), stucco); t.rotation.y = Math.PI / 2; t.position.set(s * (W - 0.17) - 0.15, H, -D / 2); ext.add(t); yield; } yield;
    ext.add(bx(1.0, 3.2, 1.0, tmat('brick', 0.6, 0.6), -W + 3, H + 2.6, -D / 2 - 3), bx(1.15, 0.2, 1.15, stone, -W + 3, H + 4.25, -D / 2 - 3)); } yield;
  // 문 옆 이젤(작은 그림) + 물감통
  const e = new THREE.Group(); e.position.set(-3.1, 0, 1.6); e.rotation.y = 0.35; ext.add(e);
  const wd = M('#a87444', { rough: 0.7 });
  for (const s of [-1, 1]) { const l = bx(0.05, 1.8, 0.05, wd, s * 0.3, 0.88, 0, e); l.rotation.z = -s * 0.12; yield; } yield;
  { const l = bx(0.05, 1.7, 0.05, wd, 0, 0.8, -0.35, e); l.rotation.x = 0.25; }
  bx(0.7, 0.05, 0.1, wd, 0, 0.62, 0.05, e);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.82), M('#ffffff', { map: artTex(41), rough: 0.9 })); pic.position.set(0, 1.08, 0.06); pic.rotation.x = -0.05; e.add(pic);
  for (const [x, c] of [[-1.9, '#e0301e'], [-1.6, '#2f7fd0'], [-1.3, '#3fae4a']]) { ext.add(cyl(0.14, 0.13, 0.26, M('#b8bec4', { metal: 0.6, rough: 0.35 }), x, 0.13, 1.2)); ext.add(cyl(0.13, 0.13, 0.02, M(c, { rough: 0.3 }), x, 0.27, 1.2)); yield; }
}

// ── 실내 ──
function* interior(inner, kind) {
  const wd = 0.42, IW = W - 0.42, ID = D - 0.42; // 구조 벽(두께 0.35) 안쪽 면과 겹치지 않게 띄움
  const mats = kind === 'cafe'
    ? { wall: M('#ffffff', { map: plaster('#d9bd98', [5, 2], 3), rough: 0.9 }), floor: M('#ffffff', { map: planks('#8a5a36', [5, 6], 4), rough: 0.5 }), ceil: M('#ffffff', { map: planks('#5e3b22', [3, 4], 6), rough: 0.85 }), wain: M('#ffffff', { map: planks('#4a2f1c', [5, 0.5], 7, true), rough: 0.6 }), beam: M('#4a2f1c', { rough: 0.8 }), wainH: 1.1 }
    : { wall: M('#ffffff', { map: plaster('#c6a153', [5, 2], 5), rough: 0.9 }), floor: M('#ffffff', { map: planks('#5a5550', [5, 6], 41), rough: 0.6 }), ceil: M('#ffffff', { map: planks('#6e5236', [3, 4], 42), rough: 0.85 }), wain: M('#ffffff', { map: planks('#5e3b22', [5, 0.5], 43, true), rough: 0.7 }), beam: M('#5a3a22', { rough: 0.8 }), wainH: 0.9 }; yield;
  for (const m of Object.values(mats)) if (m.isMaterial) { m.emissive = new THREE.Color(m.map ? '#ffffff' : m.color); m.emissiveMap = m.map || null; m.emissiveIntensity = 0.12; } yield;
  // 바닥·천장·벽(앞벽 안쪽은 문·창 구멍 그대로)
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * IW, ID), mats.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.025, -D / 2); inner.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(2 * IW, ID), mats.ceil); ce.rotation.x = Math.PI / 2; ce.position.set(0, CEIL, -D / 2); inner.add(ce);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * IW, CEIL), mats.wall); back.position.set(0, CEIL / 2, -D + wd); inner.add(back);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(ID, CEIL), mats.wall); p.rotation.y = -s * Math.PI / 2; p.position.set(s * IW, CEIL / 2, -D / 2); inner.add(p); yield; } yield;
  const wins = kind === 'cafe' ? [{ x0: -8.0, x1: -2.6, y0: 0.75, y1: 3.15 }, { x0: 2.6, x1: 8.0, y0: 0.75, y1: 3.15 }] : [{ x0: -7.4, x1: -4.0, y0: 1.2, y1: 3.1 }, { x0: 4.0, x1: 7.4, y0: 1.2, y1: 3.1 }];
  { const sh = wallShape(-IW, IW, CEIL, [{ x0: -DW, x1: DW, y1: DH }], wins); const fw = new THREE.Mesh(new THREE.ShapeGeometry(sh), mats.wall.clone()); fw.material.side = THREE.BackSide; const uv = fw.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) { uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25); yield; } yield; fw.material.map = fw.material.map.clone(); fw.material.map.repeat.set(1, 1); fw.material.emissiveMap = fw.material.map; fw.position.z = -wd; inner.add(fw); } yield;
  // 징두리 판 + 몰딩(뒤·옆), 걸레받이
  const wh = mats.wainH;
  bx(2 * IW, wh, 0.05, mats.wain, 0, wh / 2, -D + wd + 0.03, inner); bx(2 * IW, 0.07, 0.1, mats.beam, 0, wh, -D + wd + 0.05, inner);
  for (const s of [-1, 1]) { bx(0.05, wh, ID - 0.4, mats.wain, s * (IW - 0.03), wh / 2, -D / 2 - 0.2, inner); bx(0.1, 0.07, ID - 0.4, mats.beam, s * (IW - 0.05), wh, -D / 2 - 0.2, inner); yield; } yield;
  // 들보 + 기둥
  for (let i = 1; i < 6; i++) { bx(2 * IW, 0.28, 0.24, mats.beam, 0, CEIL - 0.14, -i * D / 6, inner); yield; } yield;
  for (const s of [-1, 1]) { bx(0.3, CEIL, 0.3, mats.beam, s * (IW - 0.15), CEIL / 2, -D / 2, inner); yield; } yield;
  // 옆벽 장식 창(빛나는 하늘)
  const skyM = new THREE.MeshBasicMaterial({ map: tex(64, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#a9dcff'); g.addColorStop(1, '#e8f6ff'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.ellipse(20, 40, 18, 7, 0, 0, 7); x.fill(); }) });
  for (const s of kind === 'cafe' ? [-1] : [-1, 1]) for (const lz of [-5, -12.5]) fakeWindow(inner, s * (IW - 0.02), 2.6, lz, -s * Math.PI / 2, 2.4, 1.9, mats.beam, skyM); yield;
  // 펜던트(이젤 쌍마다)
  const shadeM = M('#7a3b1e', { rough: 0.45, metal: 0.3, side: THREE.DoubleSide }), bulbM = new THREE.MeshBasicMaterial({ color: '#fff1c4' }), cordM = M('#222222');
  if (kind === 'workshop') for (const [cx, cz] of PAIRS) { pendant(inner, cx - 0.9, cz, shadeM, bulbM, cordM); pendant(inner, cx + 0.9, cz, shadeM, bulbM, cordM); yield; }
  // 액자 + 화분
  const frameM = M('#6b4a2b', { rough: 0.6 });
  [-6.5, -2.2, 2.2, 6.5].forEach((x, i) => frameArt(inner, x, 2.75, -D + wd + 0.05, 0, 1.3, 1.6, 11 + i + (kind === 'cafe' ? 0 : 20), frameM)); yield;
  const potM = M('#b5643c', { rough: 0.8 }), leafM = M('#3f8a3a', { rough: 0.8 });
  plant(inner, -IW + 0.6, -D + wd + 0.6, 1.4, potM, leafM, 3); plant(inner, IW - 0.6, -D + wd + 0.6, 1.4, potM, leafM, 4); plant(inner, -IW + 0.6, -1.0, 1.1, potM, leafM, 5); plant(inner, IW - 0.6, -1.0, 1.1, potM, leafM, 6);
  if (kind === 'cafe') {
    // 뒤벽 가운데 나무 간판
    const cb = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.05), M('#ffffff', { map: signTex('Café', { bg: ['#5a3a22', '#3b2618'], fg: '#f3e2c4', border: '#c9a45a', font: "italic 900 {px}px Georgia, serif", size: 150 }), rough: 0.6 }));
    cb.position.set(0, 4.05, -D + wd + 0.08); inner.add(cb); bx(3.55, 1.2, 0.06, frameM, 0, 4.05, -D + wd + 0.03, inner);
  } else {
    // 물감 튄 벽 + WorkShop 간판 + 벽 팔레트(붓)
    const spl = tex(1024, 256, (x, w, h) => { const r = rng(77); for (let i = 0; i < 90; i++) { x.fillStyle = ['rgba(224,48,30,.5)', 'rgba(47,127,208,.5)', 'rgba(242,194,48,.55)', 'rgba(63,174,74,.5)'][i % 4]; x.beginPath(); x.arc(r() * w, r() * h, 1 + r() * 6, 0, 7); x.fill(); } });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(2 * IW - 1, 2.4), new THREE.MeshStandardMaterial({ map: spl, transparent: true, roughness: 0.9, depthWrite: false })); sp.position.set(0, 1.7, -D + wd + 0.012); inner.add(sp);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.05), M('#ffffff', { map: signTex('WorkShop', { bg: ['#6b4a2b', '#523822'], fg: '#fff1d0', font: "italic 900 {px}px Georgia, 'Noto Sans KR', serif", size: 150 }), rough: 0.6 }));
    sg.position.set(0, 4.05, -D + wd + 0.08); inner.add(sg); bx(3.55, 1.2, 0.06, frameM, 0, 4.05, -D + wd + 0.03, inner);
    const pal = new THREE.Group(); pal.position.set(-IW + 0.06, 3.0, -9); pal.rotation.y = Math.PI / 2; inner.add(pal);
    const s = new THREE.Shape(); s.absellipse(0, 0, 0.8, 0.6, 0, Math.PI * 2, false, 0); const hole = new THREE.Path(); hole.absellipse(-0.36, -0.15, 0.1, 0.09, 0, Math.PI * 2, true, 0); s.holes.push(hole);
    const pg = mk(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 32 }), M('#d9b07a', { rough: 0.55 })); pg.rotation.z = 0.25; pal.add(pg);
    COLORS.slice(2, 9).forEach((c, i) => { const a = 0.5 + i * 0.72; const bb = mk(new THREE.SphereGeometry(0.09, 12, 8), M(c, { rough: 0.25 })); bb.scale.set(1, 0.85, 0.35); bb.position.set(Math.cos(a) * 0.55, Math.sin(a) * 0.4, 0.08); pal.add(bb); });
    const br = cyl(0.025, 0.025, 1.0, M('#c8141c', { rough: 0.4 }), 0.25, -0.1, 0.12, pal, 8); br.rotation.z = -0.9;
  }
}

// ── 붓질 ──
function paint(x, w, h, c, sz, pts) {
  if (!pts.length) return;
  x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = c === ERASE ? PAPER : COLORS[c] || COLORS[0]; x.lineWidth = Math.max(1, SIZES[sz] * w);
  const P = pts.map(([u, v]) => [u * w, v * h]);
  if (P.length === 1) { x.beginPath(); x.arc(P[0][0], P[0][1], x.lineWidth / 2, 0, 7); x.fill(); return; }
  x.beginPath(); x.moveTo(P[0][0], P[0][1]);
  for (let i = 1; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2; x.quadraticCurveTo(P[i][0], P[i][1], mx, my); }
  x.lineTo(P[P.length - 1][0], P[P.length - 1][1]); x.stroke();
}
const blank = (x, w, h) => { x.fillStyle = PAPER; x.fillRect(0, 0, w, h); };

export function* buildStudios(statics, scene) {
  const out = { seats: [], rects: [], colliders: [], labels: [], easels: new Map() };
  const rooms = [];
  for (const [bi, b] of STUDIOS.entries()) {
    const ext = new THREE.Group(); ext.position.set(b.x, 0, Z0); ext.rotation.y = RY; statics.add(ext);
    if (b.kind === 'cafe') yield* cafeExterior(ext, b); else yield* workshopExterior(ext, b);
    // 안: 직접 만든 덩어리(그림자 받지 않음), 멀면 숨김
    const room = new THREE.Group(); room.position.set(b.x, 0, Z0); room.rotation.y = RY; room.name = 'studio-' + b.kind; scene.add(room);
    const inner = new THREE.Group(); room.add(inner);
    yield* interior(inner, b.kind);
    // 열린 문짝(안쪽으로 젖혀 벽에 붙음), 카페는 유리 달린 호두나무 문
    const doorM = b.kind === 'cafe' ? M('#3e2a1a', { rough: 0.6 }) : M('#7a5030', { rough: 0.75 });
    for (const s of [-1, 1]) { const d = new THREE.Group(); d.position.set(s * DW, 0, b.open ? -0.38 : -0.2); d.rotation.y = b.open ? s * 1.45 : 0; inner.add(d); bx(DW - 0.05, DH - 0.05, 0.07, doorM, -s * (DW - 0.05) / 2, (DH - 0.05) / 2, 0, d);
      if (b.kind === 'cafe') { const g = new THREE.Mesh(new THREE.PlaneGeometry(DW - 0.4, 1.6), M('#bcd8e8', { rough: 0.05, transparent: true, opacity: 0.35 })); g.position.set(-s * (DW - 0.05) / 2, 2.0, 0.04); d.add(g); } } yield;
    if (!b.open) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.34), M('#ffffff', { map: signTex('CLOSED', { w: 512, h: 192, bg: ['#7a4e2e', '#5e3b22'], fg: '#fff6dc', size: 110 }), rough: 0.6 })); t.position.set(0, 1.75, -0.12); inner.add(t); }
    const wood = M('#8a6a44', { rough: 0.7 }), dark = M('#3a2716', { rough: 0.7 }), easW = M('#b08155', { rough: 0.7 });
    let cafe = null;
    if (b.kind === 'cafe') {
      cafe = yield* cafeInside(inner, { W, IW: W - 0.42, bx, cyl, M, tex, toW: (lx, lz) => toW(b, lx, lz), RY, mkAvatar: makeAvatar });
      out.seats.push(...cafe.seats); out.colliders.push(...cafe.colliders);
      const c = toW(b, 0, -D / 2); cafe.near = (x, z) => Math.hypot(x - c.x, z - c.z) < 30;
      out.cafe = cafe;
    } yield;
    if (b.kind === 'workshop') for (const [pi, [cx, cz]] of PAIRS.entries()) {
      // 바닥 러그
      const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), M('#ffffff', { map: tex(256, 128, (x, w, h) => { x.fillStyle = '#2f4f6a'; x.fillRect(0, 0, w, h); x.strokeStyle = '#e8d2a8'; x.lineWidth = 6; x.strokeRect(10, 10, w - 20, h - 20); x.lineWidth = 2; x.strokeRect(22, 22, w - 44, h - 44); x.fillStyle = '#e8d2a8'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(60 + i * 34, 64); x.lineTo(77 + i * 34, 44); x.lineTo(94 + i * 34, 64); x.lineTo(77 + i * 34, 84); x.fill(); } }), rough: 0.95 }));
      rug.rotation.x = -Math.PI / 2; rug.position.set(cx, 0.03, cz); inner.add(rug);
      for (let si = 0; si < 2; si++) {
        const sd = si ? 1 : -1, lx = cx + sd * 1.8, lz = cz, ry = si ? -Math.PI / 2 : Math.PI / 2; // 서로 마주 봄
        const f = [Math.sin(ry), Math.cos(ry)], rt = [-Math.cos(ry), Math.sin(ry)];
        chair(inner, lx, lz, ry, wood, dark);
        const ex = lx + f[0] * 0.85 + rt[0] * 0.62, ez = lz + f[1] * 0.85 + rt[1] * 0.62, ery = Math.atan2(lx - ex, lz - ez);
        easelModel(inner, ex, ez, ery, easW);
        const tx = lx - rt[0] * 0.62 + f[0] * 0.05, tz = lz - rt[1] * 0.62 + f[1] * 0.05;
        paletteTable(inner, tx, tz, ry, wood, dark, pi * 2 + si + 1);
        // 이젤 캔버스(살아 있는 텍스처)
        const cv = document.createElement('canvas'); cv.width = CW3; cv.height = CH3; const cx2 = cv.getContext('2d'); blank(cx2, CW3, CH3);
        const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 4;
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.825), new THREE.MeshStandardMaterial({ map: ct, roughness: 0.95, emissive: '#ffffff', emissiveMap: ct, emissiveIntensity: 0.15 }));
        const holder = new THREE.Group(); holder.position.set(ex, 0, ez); holder.rotation.y = ery; room.add(holder);
        plane.position.set(0, 1.17, 0.016); plane.rotation.x = -0.06; holder.add(plane);
        const id = `st:${bi}:${pi}:${si}`, w = toW(b, lx, lz);
        out.seats.push({ id, x: w.x, z: w.z, ry: ry + RY, out: -0.8, studio: true });
        out.easels.set(id, { id, cv, x: cx2, tex: ct, partner: `st:${bi}:${pi}:${1 - si}`, b: bi, occ: null, wx: toW(b, ex, ez) });
        const cw = toW(b, lx - f[0] * 0.08, lz - f[1] * 0.08); out.colliders.push({ x: cw.x, z: cw.z, r: 0.3, bench: true });
        const ew = toW(b, ex, ez); out.colliders.push({ x: ew.x, z: ew.z, r: 0.32 });
        const tw = toW(b, tx, tz); out.colliders.push({ x: tw.x, z: tw.z, r: 0.26 });
      }
    yield;
  } yield;
    const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat);
    if (cafe) room.add(cafe.staff.g); // 직원은 합치지 않음(움직임)
    rooms.push(room);
    // 벽(문 자리 비움)
    out.rects.push(...(b.open ? [rectW(b, -W - 0.1, -DW, -0.42, 0.06), rectW(b, DW, W + 0.1, -0.42, 0.06)] : [rectW(b, -W - 0.1, W + 0.1, -0.42, 0.06)]), rectW(b, -W - 0.1, -W + 0.4, -D - 0.1, 0), rectW(b, W - 0.4, W + 0.1, -D - 0.1, 0), rectW(b, -W, W, -D - 0.1, -D + 0.4));
    if (cafe) out.rects.push(rectW(b, CAFE.CX - 0.05, W, CAFE.cas[1] - 0.15, -0.4)); // 카운터·진열장 뒤(직원 칸)는 못 들어감
    const mid = toW(b, 0, -D / 2 - 2); yield; out.labels.push({ n: b.kind === 'cafe' ? '카페' : '공방', x: mid.x, z: mid.z });
  } yield;
  out.rooms = rooms;
  // 걷기: 문으로만 드나듦(밖은 CITY_WALK 가 잡는다)
  out.clampWalk = (P) => {
    for (const b of STUDIOS) {
      const L = toL(b, P.x, P.z);
      if (L.lz >= 1.6 || Math.abs(L.lx) > W + 0.6) continue;
      let { lx, lz } = L;
      if (lz < 0.2) {
        if (b.open && (Math.abs(lx) < DW - 0.3 || lz < -0.45)) { lx = Math.max(-(W - 0.75), Math.min(W - 0.75, lx)); lz = Math.max(-(D - 0.8), Math.min(lz, Math.abs(lx) < DW - 0.3 ? 0.2 : -0.75)); }
        else lz = 0.2;
      }
      const w = toW(b, lx, lz); P.x = w.x; P.z = w.z; return true;
    }
    return false;
  }; yield;
  out.inside = (x, z) => STUDIOS.some((b) => { const L = toL(b, x, z); return L.lz < -0.45 && L.lz > -D && Math.abs(L.lx) < W; });
  out.camBox = (x, z) => {
    for (const b of STUDIOS) { const L = toL(b, x, z); if (b.open && L.lz < -0.45 && L.lz > -D && Math.abs(L.lx) < W) { const r = rectW(b, -(W - 0.55), W - 0.55, -(D - 0.6), -0.6); return { ...r, ceil: CEIL - 0.2 }; } }
    return null;
  };
  const BOX = STUDIOS.map((b) => rectW(b, -W, W, -D, 0));
  out.showNear = (cx, cz) => { for (const [i, r] of rooms.entries()) r.visible = roomSeen(BOX[i], cx, cz, Math.hypot(cx - STUDIOS[i].x, cz - (Z0 - SG * D / 2)) < 80, 40); };
  return out;
}

// ── 그리기·교환(사람 쪽) ──
export function createEasels({ studio, net, me, P, controls, nameOf, sound }) {
  const E = studio.easels;
  const ui = document.createElement('div'); ui.id = 'easel'; ui.className = 'hide';
  ui.innerHTML = `<div class="es-who"></div><canvas class="es-cv" width="${CWD}" height="${CHD}"></canvas>
    <div class="es-tools"><div class="es-cols">${COLORS.map((c, i) => `<button class="es-c${i === 0 ? ' on' : ''}" data-c="${i}" style="--c:${c}"></button>`).join('')}</div>
    <div class="es-row">${SIZES.map((s, i) => `<button class="es-s${i === 1 ? ' on' : ''}" data-s="${i}"><i style="--d:${[5, 10, 18][i]}px"></i></button>`).join('')}
    <button class="es-er" title="Eraser"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M16 3 21 8 10 19H5l-3-3L16 3Z M8.5 9.5l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button>
    <button class="es-clr" title="Clear"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button></div></div>
    <button class="es-swap">교환</button><div class="es-st"></div>`;
  document.body.appendChild(ui);
  const gift = document.createElement('div'); gift.id = 'easelGift'; gift.className = 'hide';
  gift.innerHTML = `<div class="eg-wrap"><div class="eg-pol eg-big"><img alt=""><div class="eg-cap"></div></div><div class="eg-pol eg-small"><img alt=""><div class="eg-cap"></div></div></div>
    <div class="eg-row"><button class="eg-dl">Download</button><button class="eg-x">Close</button></div>`;
  document.body.appendChild(gift);
  const cv = ui.querySelector('.es-cv'), cx = cv.getContext('2d'); blank(cx, CWD, CHD);
  const $ = (s) => ui.querySelector(s);
  let col = 0, size = 1, erase = false, mySeat = null, stroke = null, sent = 0, queue = null, ready = false, pReady = false, pImg = null, pName = '', partner = null;

  const setBtns = () => { ui.querySelectorAll('.es-c').forEach((b) => b.classList.toggle('on', !erase && +b.dataset.c === col)); ui.querySelectorAll('.es-s').forEach((b) => b.classList.toggle('on', +b.dataset.s === size)); $('.es-er').classList.toggle('on', erase); };
  ui.querySelectorAll('.es-c').forEach((b) => b.addEventListener('click', () => { col = +b.dataset.c; erase = false; setBtns(); }));
  ui.querySelectorAll('.es-s').forEach((b) => b.addEventListener('click', () => { size = +b.dataset.s; setBtns(); }));
  $('.es-er').addEventListener('click', () => { erase = !erase; setBtns(); });
  $('.es-clr').addEventListener('click', () => { if (!mySeat) return; clearAll(mySeat, true); });
  $('.es-swap').addEventListener('click', () => toggleReady());
  ui.addEventListener('click', () => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); });

  function clearAll(id, send) {
    const e = E.get(id); if (e) { blank(e.x, CW3, CH3); e.tex.needsUpdate = true; }
    if (id === mySeat) blank(cx, CWD, CHD);
    if (send) net.broadcast({ t: 'stk', s: id, x: 1 });
  }
  const norm = (ev) => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height))].map((v) => Math.round(v * 1000) / 1000); };
  function drawPts(pts, c, s) { paint(cx, CWD, CHD, c, s, pts); const e = E.get(mySeat); if (e) { paint(e.x, CW3, CH3, c, s, pts); e.tex.needsUpdate = true; } }
  cv.addEventListener('pointerdown', (ev) => { if (!mySeat) return; ev.preventDefault(); cv.setPointerCapture(ev.pointerId); const p = norm(ev); stroke = { c: erase ? ERASE : col, s: size, pts: [p] }; sent = 0; drawPts([p], stroke.c, stroke.s); });
  cv.addEventListener('pointermove', (ev) => { if (!stroke) return; const p = norm(ev), q = stroke.pts[stroke.pts.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.003) return; stroke.pts.push(p); drawPts(stroke.pts.slice(-3), stroke.c, stroke.s); });
  const up = () => { if (!stroke) return; flush(); stroke = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  function flush() {
    if (!stroke || !mySeat) return;
    if (stroke.pts.length === sent) return; const pts = stroke.pts.slice(Math.max(0, sent - 1));
    net.broadcast({ t: 'stk', s: mySeat, c: stroke.c, w: stroke.s, p: pts.flat() });
    sent = stroke.pts.length;
  }
  let flushT = 0;

  // 교환: 둘 다 누르면 그림을 주고받는다
  function myImage() { return cv.toDataURL('image/jpeg', 0.88); }
  function sendRetry(uid, msg, n = 0) { if (net.send(uid, msg)) return; if (n < 6) setTimeout(() => sendRetry(uid, msg, n + 1), 900); }
  function toggleReady() {
    if (!mySeat) return;
    if (!partner) { status('상대가 앉으면 교환할 수 있어요'); return; }
    ready = !ready;
    sendRetry(partner, ready ? { t: 'stx', s: mySeat, r: 1, img: myImage() } : { t: 'stx', s: mySeat, r: 0 });
    paintSwap(); if (ready && pReady) exchange();
  }
  function paintSwap() { const b = $('.es-swap'); b.classList.toggle('on', ready); b.textContent = ready ? '교환 기다리는 중…' : '교환'; status(pReady && !ready ? `${pName} 님이 교환을 기다려요` : ''); }
  function status(t) { $('.es-st').textContent = t || ''; }
  let lastGift = null;
  function exchange() {
    if (!pImg) return;
    const mine = myImage();
    lastGift = { img: pImg, by: pName };
    const [big, small] = gift.querySelectorAll('.eg-pol');
    big.querySelector('img').src = pImg; big.querySelector('.eg-cap').textContent = `${pName} → ${me.name || 'Me'}`;
    small.querySelector('img').src = mine; small.querySelector('.eg-cap').textContent = `${me.name || 'Me'} → ${pName}`;
    gift.classList.remove('hide');
    sound?.card?.(P.x, 1.2, P.z, 1.4);
    ready = false; pReady = false; pImg = null; paintSwap();
  }
  gift.querySelector('.eg-x').addEventListener('click', () => gift.classList.add('hide'));
  gift.querySelector('.eg-dl').addEventListener('click', () => {
    if (!lastGift) return;
    const im = new Image(); im.onload = () => {
      const pad = 40, bw = 600, bh = 750, c = document.createElement('canvas'); c.width = bw + pad * 2; c.height = bh + pad * 2 + 90;
      const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, pad, pad, bw, bh);
      x.fillStyle = '#222'; x.font = "italic 700 34px Georgia, serif"; x.textAlign = 'center'; x.fillText(`by ${lastGift.by}`, c.width / 2, bh + pad + 62);
      const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `ep-portrait-${Date.now()}.png`; a.click();
    }; im.src = lastGift.img;
  });

  function onMessage(uid, m) {
    if (m.t === 'stk') {
      const e = E.get(m.s); if (!e || m.s === mySeat) return;
      if (m.x) { blank(e.x, CW3, CH3); e.tex.needsUpdate = true; return; }
      const a = Array.isArray(m.p) ? m.p : []; const pts = []; for (let i = 0; i + 1 < a.length && pts.length < 400; i += 2) pts.push([+a[i] || 0, +a[i + 1] || 0]);
      paint(e.x, CW3, CH3, m.c === ERASE ? ERASE : Math.max(0, Math.min(COLORS.length - 1, m.c | 0)), Math.max(0, Math.min(2, m.w | 0)), pts); e.tex.needsUpdate = true;
      return;
    }
    if (m.t === 'stx') {
      if (!mySeat || uid !== partner || m.s !== E.get(mySeat)?.partner) return;
      pReady = !!m.r; pImg = pReady && typeof m.img === 'string' && m.img.startsWith('data:image/') ? m.img : null; if (!pImg) pReady = false;
      paintSwap(); if (ready && pReady) exchange();
    }
  }

  let open = false;
  function update(dt) {
    // 의자마다 앉은 사람이 바뀌면 그 이젤을 새 종이로
    const occ = new Map(); if (P.sit && E.has(P.sit)) occ.set(P.sit, me.uid);
    for (const [uid, r] of net.remote) if (r.sit && E.has(r.sit)) occ.set(r.sit, uid);
    for (const e of E.values()) { const o = occ.get(e.id) || null; if (o !== e.occ) { if (o && o !== me.uid) { blank(e.x, CW3, CH3); e.tex.needsUpdate = true; } e.occ = o; } }
    const seat = P.sit && E.has(P.sit) ? P.sit : null;
    if (seat !== mySeat) {
      mySeat = seat; ready = false; pReady = false; pImg = null; stroke = null;
      if (seat) { clearAll(seat, true); open = true; ui.classList.remove('hide'); controls.unlock(); }
      else { open = false; ui.classList.add('hide'); }
      paintSwap();
    }
    if (!mySeat) return;
    const np = occ.get(E.get(mySeat).partner) || null;
    if (np !== partner) { partner = np; pReady = false; pImg = null; if (ready && partner) sendRetry(partner, { t: 'stx', s: mySeat, r: 1, img: myImage() }); else ready = false; paintSwap(); }
    pName = partner ? nameOf(partner) : '';
    const who = $('.es-who'); const t = partner ? `${pName}` : '상대를 기다리는 중'; if (who.textContent !== t) who.textContent = t;
    $('.es-swap').disabled = !partner;
    flushT += dt; if (flushT > 0.07) { flushT = 0; flush(); }
  }
  return { update, onMessage, drawing: () => open, close: () => gift.classList.add('hide') };
}
