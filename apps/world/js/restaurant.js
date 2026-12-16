// 고급 레스토랑(RESTAURANT · Fancy Life): 북쪽 건물 줄, State House 바로 오른쪽(x≈45), 앞면이 공원(남쪽).
// 앞면: 왼쪽 ¼ 은 호두나무 세로 판재 + 놋쇠 줄 + 문(뚫린 입구, 안쪽 위로 비추는 빛) + 뒤로 은은한 주황 빛무리가 비치는 RESTAURANT / Fancy Life,
//       오른쪽 ¾ 은 바닥부터 올라가는 통유리(가는 검은 멀리언) 위에 금빛 줄을 두른 검은 대리석 띠, 그 밑 LED 줄. 레드 카펫·놋쇠 기둥·벨벳 줄·토피어리.
// 안: 크림 대리석 바닥(검은 테두리 상감·가운데 메달리온), 왼쪽 흰 몰딩 벽 + 짙은 호두나무 띠(긴 가죽 벤치), 뒤는 벽돌 아치 셋(가운데 와인 벽, 양옆 빛나는 술병 선반),
//      오른쪽은 회벽 블라인드 아치·벽등, 천장은 짙은 나무 격자(코퍼) + 주황 코브 조명, 테이블마다 촛불 링 샹들리에 + 가운데 큰 크리스털 샹들리에.
//      둥근 호두나무 테이블 6개(3×2, 놋쇠 받침, 식기·와인잔·촛불·장미) + 테이블마다 갈색 벨벳 암체어 4개(앉기 id rs:<테이블>:<0..3>).
// 좌표: 건물 local(앞면 z=0, 안쪽 -z), 돌리지 않음: 세계 = (RS.x + lx, RS.Z0 + lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { mk, rng } from './gfx.js';
import { flatten } from './aquarium.js';
import { NOW } from './daytime.js';
import { Q } from './quality.js';

export const RS = { x: 45, Z0: -(PARK.z1 + 24.5), W: 15, D: 22, H: 8, CEIL: 7 };
export const REST_SPAN = [RS.x - 16, RS.x + 16]; // city.js 가 북쪽 줄에서 비우는 x 범위
const { W, D, H, CEIL } = RS;
const DX = -11.25, DWH = 1.2, DH = 3.6; // 문 가운데·반폭·높이
const TABLES = [[-5.5, -7.6], [2.75, -7.6], [11, -7.6], [-5.5, -15.4], [2.75, -15.4], [11, -15.4]];
const CH_R = 1.18; // 테이블 가운데 ~ 의자 거리

const toW = (lx, lz) => ({ x: RS.x + lx, z: RS.Z0 + lz });
const toL = (x, z) => ({ lx: x - RS.x, lz: z - RS.Z0 });
const rectW = (lx0, lx1, lz0, lz1) => ({ x0: RS.x + lx0, x1: RS.x + lx1, z0: RS.Z0 + lz0, z1: RS.Z0 + lz1 });

// ── 텍스처 ──
const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
const noise = (x, w, h, n, a, r) => { for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`; x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
function veins(x, w, h, r, col, n, wid) { // 대리석 결: 흔들리는 가는 선
  for (let i = 0; i < n; i++) {
    x.strokeStyle = col.replace('A', (0.12 + r() * 0.3).toFixed(2)); x.lineWidth = wid * (0.4 + r());
    let px = r() * w, py = r() * h, a = r() * 6.28; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 40; k++) { a += (r() - 0.5) * 0.7; px += Math.cos(a) * 14; py += Math.sin(a) * 14; x.lineTo(px, py); }
    x.stroke();
  }
}
const marbleTex = (base, vein, rep, seed, slabs = 2) => tex(1024, 1024, (x, w, h) => {
  const r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${0.04 * r()})`; x.beginPath(); x.ellipse(r() * w, r() * h, 60 + r() * 160, 20 + r() * 60, r() * 3, 0, 7); x.fill(); }
  veins(x, w, h, r, vein, 26, 2.2); noise(x, w, h, 6000, 0.035, r);
  if (slabs) { x.strokeStyle = 'rgba(60,45,30,.28)'; x.lineWidth = 2; const s = w / slabs; for (let i = 1; i < slabs; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); } }
}, rep);
const blackMarble = (rep, seed) => tex(1024, 512, (x, w, h) => {
  const r = rng(seed); x.fillStyle = '#121112'; x.fillRect(0, 0, w, h);
  veins(x, w, h, r, 'rgba(230,220,205,A)', 22, 1.4); veins(x, w, h, r, 'rgba(200,160,90,A)', 8, 1.0);
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(214,175,96,${0.3 + r() * 0.5})`; x.fillRect(r() * w, r() * h, 1.5, 1.5); } // 금빛 반짝이
  noise(x, w, h, 4000, 0.05, r);
}, rep);
const slats = (base, rep, seed) => tex(512, 512, (x, w, h) => { // 세로 판재
  const r = rng(seed), n = 16, s = w / n, b = new THREE.Color(base);
  for (let i = 0; i < n; i++) { const c = b.clone().multiplyScalar(0.85 + r() * 0.3); x.fillStyle = '#' + c.getHexString(); x.fillRect(i * s, 0, s, h);
    for (let k = 0; k < 10; k++) { x.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; x.lineWidth = 1; x.beginPath(); const xx = i * s + r() * s; x.moveTo(xx, 0); x.bezierCurveTo(xx + (r() - 0.5) * 8, h / 3, xx + (r() - 0.5) * 8, h * 2 / 3, xx + (r() - 0.5) * 6, h); x.stroke(); }
    x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(i * s + s - 3, 0, 3, h); x.fillStyle = 'rgba(255,220,170,.08)'; x.fillRect(i * s, 0, 2, h); }
  noise(x, w, h, 3000, 0.05, r);
}, rep);
const planks = (base, rep, seed) => tex(512, 512, (x, w, h) => {
  const r = rng(seed), rows = 8, rh = h / rows, b = new THREE.Color(base);
  for (let i = 0; i < rows; i++) { let off = r() * w; for (let k = -1; k < 3; k++) { const c = b.clone().multiplyScalar(0.85 + r() * 0.3); x.fillStyle = '#' + c.getHexString(); x.fillRect((off + k * 260) % w, i * rh, 200 + r() * 160, rh - 2); }
    x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, i * rh + rh - 2, w, 2); }
  noise(x, w, h, 3000, 0.06, r);
}, rep);
const bricks = (rep, seed) => tex(512, 512, (x, w, h) => {
  const r = rng(seed); x.fillStyle = '#d9c2a3'; x.fillRect(0, 0, w, h); const bw = 64, bh = 24;
  for (let yy = 0; yy < h; yy += bh) for (let xx = -bw; xx < w; xx += bw) { const o = (yy / bh) % 2 ? bw / 2 : 0; x.fillStyle = `hsl(${14 + r() * 14},${40 + r() * 18}%,${36 + r() * 14}%)`; x.fillRect(xx + o + 2, yy + 2, bw - 4, bh - 4); x.fillStyle = `rgba(0,0,0,${r() * 0.12})`; x.fillRect(xx + o + 2, yy + bh - 7, bw - 4, 5); }
  noise(x, w, h, 5000, 0.07, r);
}, rep);
const plaster = (c, rep, seed) => tex(256, 256, (x, w, h) => { x.fillStyle = c; x.fillRect(0, 0, w, h); const r = rng(seed); noise(x, w, h, 2600, 0.06, r); for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(255,255,255,${0.04 * r()})`; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 50, 8 + r() * 20, r() * 3, 0, 7); x.fill(); } }, rep);
const velvet = (c, rep) => tex(256, 256, (x, w, h) => { // 단추 누빔(체스터필드)
  x.fillStyle = c; x.fillRect(0, 0, w, h); const r = rng(77);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const cx = (i + (j % 2) * 0.5) * 64, cy = j * 64 + 32; const g = x.createRadialGradient(cx, cy, 2, cx, cy, 40); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.15, 'rgba(0,0,0,.1)'); g.addColorStop(0.7, 'rgba(255,230,200,.07)'); g.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = g; x.fillRect(cx - 40, cy - 40, 80, 80); }
  noise(x, w, h, 3000, 0.05, r);
}, rep);
const glowTex = tex(128, 128, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(0.25, 'rgba(255,170,80,.55)'); g.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
const signTex = () => tex(2048, 1024, (x, w, h) => {
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(255,150,40,.9)'; x.shadowBlur = 40;
  x.fillStyle = '#ffe6b8'; x.font = "900 250px 'Playfair Display', 'Didot', 'Bodoni 72', Georgia, 'Times New Roman', serif";
  x.fillText('RESTAURANT', w / 2, h * 0.42);
  x.shadowBlur = 24; x.font = "italic 400 120px 'Playfair Display', Georgia, 'Times New Roman', serif"; x.fillText('Fancy Life', w / 2, h * 0.76);
  x.shadowBlur = 0; x.strokeStyle = 'rgba(255,214,150,.85)'; x.lineWidth = 4; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(w / 2 + s * 230, h * 0.62); x.lineTo(w / 2 + s * 520, h * 0.62); x.stroke(); } // 가는 장식 줄
  x.fillStyle = 'rgba(255,214,150,.9)'; x.beginPath(); x.moveTo(w / 2, h * 0.6); x.lineTo(w / 2 + 14, h * 0.62); x.lineTo(w / 2, h * 0.64); x.lineTo(w / 2 - 14, h * 0.62); x.fill();
});

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, ...(o.map ? { map: o.map } : {}), ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}), ...(o.side ? { side: o.side } : {}), ...(o.transparent ? { transparent: true, opacity: o.opacity, depthWrite: false } : {}) });
const bx = (w, h, d, m, x, y, z, p) => { const o = mk(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
const cyl = (r0, r1, h, m, x, y, z, p, seg = 20) => { const o = mk(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
const lathe = (pts, m, x, y, z, p, seg = 24) => { const o = mk(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
// 아치가 뚫린 벽 판(가로 x0..x1, 높이 h, 아치 [{cx, w, h}])
function archWall(x0, x1, h, arches) {
  const s = new THREE.Shape(); s.moveTo(x0, 0);
  for (const a of [...arches].sort((p, q) => p.cx - q.cx)) {
    const r = a.w / 2; s.lineTo(a.cx - r, 0); s.lineTo(a.cx - r, a.h - r); s.absarc(a.cx, a.h - r, r, Math.PI, 0, true); s.lineTo(a.cx + r, 0);
  }
  s.lineTo(x1, 0); s.lineTo(x1, h); s.lineTo(x0, h); s.lineTo(x0, 0);
  return s;
}
const extrude = (shape, depth, m, uvk) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvk, uv.getY(i) * uvk); return mk(g, m); };

// ── 재질(한 번만) ──
let MAT = null;
function mats() {
  if (MAT) return MAT;
  const brass = M('#c9a14a', { rough: 0.28, metal: 0.9 }), gold = M('#e2b85c', { rough: 0.22, metal: 0.95 });
  MAT = {
    brass, gold,
    bronze: M('#3a2a1c', { rough: 0.35, metal: 0.7 }),
    walnut: M('#ffffff', { map: slats('#4a2c18', [3, 2], 5), rough: 0.45 }),
    walnutP: M('#ffffff', { map: planks('#4b2d1a', [1, 1], 7), rough: 0.35 }),
    tableTop: M('#ffffff', { map: planks('#6b3f22', [0.6, 0.6], 11), rough: 0.25 }),
    darkWood: M('#2a1a10', { rough: 0.5 }),
    ceilWood: M('#ffffff', { map: planks('#3a2416', [5, 4], 13), rough: 0.6 }),
    beam: M('#24160d', { rough: 0.55 }),
    blackStone: M('#ffffff', { map: blackMarble([3, 1], 21), rough: 0.18, metal: 0.25 }),
    sideStone: M('#ffffff', { map: blackMarble([6, 2], 23), rough: 0.3, metal: 0.15 }),
    granite: M('#2b2725', { rough: 0.45, metal: 0.1 }),
    floor: M('#d9c2a4', { map: marbleTex('#efe5d6', 'rgba(150,120,90,A)', [10, 7], 31, 2), rough: 0.2, metal: 0.1 }),
    floorDark: M('#ffffff', { map: blackMarble([12, 1], 33), rough: 0.15, metal: 0.2 }),
    whiteWall: M('#f2e4cf', { map: plaster('#f3ede3', [6, 3], 41), rough: 0.8, emissive: '#ff9a40', ei: 0.05 }),
    moulding: M('#fbf7ef', { rough: 0.5 }),
    brick: M('#ffffff', { map: bricks([1, 1], 51), rough: 0.85 }),
    plaster: M('#ffffff', { map: plaster('#d9b896', [5, 3], 43), rough: 0.85 }),
    glass: M('#3a2414', { rough: 0.04, metal: 0.7, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
    mullion: M('#0d0d0e', { rough: 0.35, metal: 0.6 }),
    velvet: M('#ffffff', { map: velvet('#5a3a26', [1, 1]), rough: 0.85 }),
    velvetD: M('#3e2618', { rough: 0.8 }),
    velvetIn: M('#4a2e1d', { rough: 0.85, side: THREE.BackSide }),
    leather: M('#ffffff', { map: velvet('#3b2416', [6, 1]), rough: 0.55 }),
    linen: M('#f7f3ea', { rough: 0.9 }),
    porcelain: M('#ffffff', { rough: 0.25 }),
    crystal: new THREE.MeshStandardMaterial({ color: '#fff4e0', roughness: 0.05, metalness: 0.95, emissive: '#ffb45e', emissiveIntensity: 0.35 }),
    wineGlass: M('#e8f0f4', { rough: 0.05, metal: 0.4, transparent: true, opacity: 0.35 }),
    candle: M('#fbf3df', { rough: 0.6 }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffcf7a', toneMapped: false }),
    bulb: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
    cove: new THREE.MeshBasicMaterial({ color: '#ff9b3d', toneMapped: false }),
    backlit: new THREE.MeshBasicMaterial({ map: tex(256, 512, (x, w, h) => { const g = x.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#ff8a2a'); g.addColorStop(0.6, '#ffb664'); g.addColorStop(1, '#5a2a10'); x.fillStyle = g; x.fillRect(0, 0, w, h); }), toneMapped: false }),
    bottle: [M('#2f5a2a', { rough: 0.1, metal: 0.3, emissive: '#331a05', ei: 0.4 }), M('#7a3a12', { rough: 0.1, metal: 0.3, emissive: '#4a1a02', ei: 0.5 }), M('#d9c9a0', { rough: 0.1, metal: 0.3, emissive: '#4a3010', ei: 0.4 }), M('#1d1d22', { rough: 0.15, metal: 0.3 })],
    rose: M('#9e0f22', { rough: 0.6 }), leaf: M('#2f5a2a', { rough: 0.7 }), olive: M('#6d7d4a', { rough: 0.8 }), pot: M('#1a1715', { rough: 0.4, metal: 0.3 }),
    carpet: M('#7d0f18', { rough: 0.95 }), rope: M('#8e1020', { rough: 0.7 }),
    curtain: M('#e9dcc4', { rough: 0.95 }),
    shade: M('#f6d7a8', { rough: 0.8, emissive: '#ff9a40', ei: 0.9 }),
  };
  MAT.flame.userData.flicker = true;
  return MAT;
}

// ── 가구·소품 ──
function armchair(p, lx, lz, ry, T) { // 갈색 벨벳 반원 등받이 암체어(앞이 +z 방향으로 ry)
  const g = new THREE.Group(); g.position.set(lx, 0, lz); g.rotation.y = ry; p.add(g);
  const seat = cyl(0.3, 0.29, 0.14, T.velvet, 0, 0.47, 0, g, 24); seat.scale.z = 0.95;
  cyl(0.3, 0.3, 0.12, T.velvetD, 0, 0.36, 0, g, 24);
  const back = mk(new THREE.CylinderGeometry(0.33, 0.31, 0.5, 24, 1, true, Math.PI - 1.75, 3.5), T.velvet); back.material = T.velvet; back.position.set(0, 0.76, 0); g.add(back);
  const backI = mk(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 24, 1, true, Math.PI - 1.75, 3.5), T.velvetD); backI.material = T.velvetIn; backI.position.set(0, 0.76, 0); g.add(backI);
  for (const sd of [-1, 1]) { const arm = cyl(0.045, 0.045, 0.42, T.velvetD, sd * 0.3, 0.68, 0.02, g, 10); arm.rotation.x = Math.PI / 2; } // 팔걸이
  { const top = mk(new THREE.TorusGeometry(0.305, 0.03, 8, 28, 3.5), T.velvetD); top.rotation.set(-Math.PI / 2, 0, Math.PI / 2 + 1.75 - 3.5 + Math.PI); top.position.y = 1.01; g.add(top); }
  for (const [sx, sz] of [[-0.21, 0.2], [0.21, 0.2], [-0.21, -0.2], [0.21, -0.2]]) { const l = cyl(0.022, 0.016, 0.3, T.darkWood, sx, 0.15, sz, g, 8); l.rotation.set(sz > 0 ? 0.12 : -0.12, 0, sx > 0 ? -0.1 : 0.1); cyl(0.02, 0.02, 0.03, T.brass, sx * 1.05, 0.015, sz * 1.05, g, 8); }
}
function wineGlassAt(p, x, y, z, T) { lathe([[0, 0], [0.032, 0], [0.032, 0.004], [0.004, 0.01], [0.004, 0.1], [0.03, 0.12], [0.04, 0.16], [0.036, 0.205], [0.034, 0.205]], T.wineGlass, x, y, z, p, 14); }
function tableSet(p, cx, cz, T, seed) {
  const r = rng(seed);
  // 놋쇠 받침 + 호두나무 기둥 + 원판
  lathe([[0, 0], [0.42, 0], [0.42, 0.03], [0.3, 0.05], [0.08, 0.1], [0.07, 0.6], [0.12, 0.66], [0.25, 0.7], [0, 0.7]], T.darkWood, cx, 0, cz, p, 28);
  cyl(0.43, 0.43, 0.02, T.brass, cx, 0.01, cz, p, 28);
  cyl(0.72, 0.72, 0.05, T.tableTop, cx, 0.745, cz, p, 40);
  const edge = mk(new THREE.TorusGeometry(0.72, 0.014, 6, 48), T.brass); edge.rotation.x = Math.PI / 2; edge.position.set(cx, 0.745, cz); p.add(edge);
  // 가운데 리넨 러너(십자) + 촛불 유리 + 장미 화병
  const run = bx(1.3, 0.004, 0.34, T.linen, cx, 0.772, cz, p);
  const can = cyl(0.04, 0.04, 0.14, T.candle, cx, 0.84, cz, p, 12);
  const fl = mk(new THREE.SphereGeometry(0.018, 8, 6), T.flame); fl.scale.y = 1.8; fl.position.set(cx, 0.94, cz); p.add(fl);
  lathe([[0, 0], [0.075, 0], [0.08, 0.02], [0.08, 0.22], [0.077, 0.22]], T.wineGlass, cx, 0.772, cz, p, 18);
  const vx = cx + 0.22, vz = cz - 0.08;
  lathe([[0, 0], [0.035, 0], [0.05, 0.05], [0.03, 0.12], [0.022, 0.16], [0.03, 0.17]], T.gold, vx, 0.772, vz, p, 14);
  for (let i = 0; i < 3; i++) { const a = i * 2.1, s = mk(new THREE.IcosahedronGeometry(0.03, 1), T.rose); s.position.set(vx + Math.cos(a) * 0.025, 0.97 + r() * 0.03, vz + Math.sin(a) * 0.025); p.add(s); }
  // 자리 4: 금테 접시 + 흰 접시 + 접은 냅킨 + 포크·나이프 + 와인잔 둘
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), px = cx + dx * 0.5, pz = cz + dz * 0.5, rx = Math.cos(a), rz = -Math.sin(a);
    cyl(0.155, 0.15, 0.012, T.gold, px, 0.776, pz, p, 28);
    lathe([[0, 0], [0.11, 0], [0.135, 0.012], [0.14, 0.016]], T.porcelain, px, 0.782, pz, p, 28);
    const nap = bx(0.12, 0.035, 0.07, T.linen, px, 0.81, pz, p); nap.rotation.y = a + 0.3;
    for (const s of [-1, 1]) { const c = bx(0.016, 0.006, 0.2, T.brass, px + rx * s * 0.2, 0.775, pz + rz * s * 0.2, p); c.rotation.y = a; }
    wineGlassAt(p, px - rx * 0.17 - dx * 0.17, 0.772, pz - rz * 0.17 - dz * 0.17, T);
    wineGlassAt(p, px - rx * 0.07 - dx * 0.21, 0.772, pz - rz * 0.07 - dz * 0.21, T);
  }
  void run; void can;
  return [{ x: cx, y: 0.95, z: cz, s: 0.5 }];
}
// 촛불 링 샹들리에(두 단 놋쇠 고리·초·크리스털 방울) — 빛무리 자리를 돌려준다
function chandelier(p, x, y, z, s, T, big = false) {
  const glows = [];
  const top = CEIL - 0.05;
  cyl(0.012 * s, 0.012 * s, top - (y + 0.55 * s), T.bronze, x, (top + y + 0.55 * s) / 2, z, p, 6); // 사슬
  cyl(0.12 * s, 0.04 * s, 0.06 * s, T.brass, x, top - 0.03, z, p, 16); // 천장 받침
  lathe([[0, -0.2], [0.05, -0.18], [0.03, -0.05], [0.06, 0.05], [0.03, 0.25], [0.05, 0.4], [0.02, 0.55], [0, 0.56]].map(([a, b]) => [a * s, b * s]), T.brass, x, y, z, p, 16);
  const tiers = big ? [[0.95, 0], [0.62, 0.42], [0.34, 0.8]] : [[0.62, 0], [0.38, 0.36]];
  for (const [R, dy] of tiers) {
    const rr = R * s, yy = y + dy * s, n = Math.max(6, Math.round(rr * 14));
    const ring = mk(new THREE.TorusGeometry(rr, 0.016 * s, 6, 48), T.brass); ring.rotation.x = Math.PI / 2; ring.position.set(x, yy, z); p.add(ring);
    for (let i = 0; i < n; i++) { // 팔은 한 단만 가운데로
      const a = (i / n) * Math.PI * 2, cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr;
      cyl(0.018 * s, 0.022 * s, 0.03 * s, T.brass, cx, yy + 0.02 * s, cz, p, 8);
      cyl(0.014 * s, 0.014 * s, 0.11 * s, T.candle, cx, yy + 0.09 * s, cz, p, 8);
      const b = mk(new THREE.SphereGeometry(0.016 * s, 6, 5), T.bulb); b.scale.y = 1.7; b.position.set(cx, yy + 0.165 * s, cz); p.add(b);
      glows.push({ x: cx, y: yy + 0.17 * s, z: cz, s: 0.32 * s });
      // 크리스털 방울 두 줄(고리 아래로 늘어짐)
      for (let k = 1; k <= (big ? 3 : 2); k++) { const ca = a + Math.PI / n; const c = mk(new THREE.OctahedronGeometry(0.022 * s * (1 - k * 0.12)), T.crystal); c.scale.y = 1.8; c.position.set(x + Math.cos(ca) * rr * (1 - k * 0.02), yy - k * 0.07 * s, z + Math.sin(ca) * rr * (1 - k * 0.02)); p.add(c); }
    }
    if (dy === 0) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const arm = bx(rr, 0.014 * s, 0.014 * s, T.brass, x + Math.cos(a) * rr / 2, yy, z + Math.sin(a) * rr / 2, p); arm.rotation.y = -a; }
  }
  // 아래로 늘어진 크리스털 줄기(가운데)
  for (let k = 0; k < (big ? 10 : 5); k++) { const c = mk(new THREE.OctahedronGeometry(0.03 * s), T.crystal); c.scale.y = 1.6; c.position.set(x, y - 0.24 * s - k * 0.075 * s, z); p.add(c); }
  return glows;
}
function sconce(p, x, y, z, ry, T) { // 벽등: 놋쇠 받침 + 크림 갓(주황 빛)
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  bx(0.12, 0.26, 0.03, T.brass, 0, 0, 0.015, g);
  const arm = cyl(0.012, 0.012, 0.22, T.brass, 0, 0.02, 0.12, g, 6); arm.rotation.x = Math.PI / 2;
  const sh = mk(new THREE.CylinderGeometry(0.08, 0.12, 0.18, 16, 1, true), T.shade); sh.material.side = THREE.DoubleSide; sh.position.set(0, 0.12, 0.23); g.add(sh);
  g.updateMatrixWorld(true); const v = new THREE.Vector3(0, 0.12, 0.23).applyMatrix4(g.matrix);
  return { x: v.x, y: v.y, z: v.z, s: 0.9 };
}
function oliveTree(p, x, z, T, seed) {
  const r = rng(seed);
  lathe([[0, 0], [0.32, 0], [0.38, 0.6], [0.4, 0.64], [0, 0.64]], T.pot, x, 0, z, p, 20);
  const tr = cyl(0.045, 0.07, 1.6, T.darkWood, x, 1.4, z, p, 8); tr.rotation.z = 0.05;
  for (let i = 0; i < 14; i++) { const l = mk(new THREE.IcosahedronGeometry(0.22 + r() * 0.15, 1), T.olive); l.position.set(x + (r() - 0.5) * 0.9, 2.1 + r() * 0.9, z + (r() - 0.5) * 0.9); l.scale.y = 0.7; p.add(l); }
}
function bottleAt(p, x, y, z, m) { lathe([[0, 0], [0.04, 0], [0.04, 0.2], [0.03, 0.24], [0.012, 0.27], [0.012, 0.32], [0, 0.32]], m, x, y, z, p, 10); }

// ── 바깥(정적, bake) ──
function exterior(ext, T) {
  // 옆·뒤 벽(검은 대리석) + 지붕판 + 난간
  ext.add(bx(0.4, H, D, T.sideStone, -W + 0.2, H / 2, -D / 2), bx(0.4, H, D, T.sideStone, W - 0.2, H / 2, -D / 2), bx(2 * W, H, 0.4, T.sideStone, 0, H / 2, -D + 0.2));
  const roof = bx(2 * W, 0.4, D, T.granite, 0, H + 0.2, -D / 2); roof.castShadow = true; ext.add(roof);
  ext.add(bx(2 * W + 0.3, 0.55, 0.5, T.blackStone, 0, H + 0.5, 0.05), bx(2 * W + 0.32, 0.05, 0.52, T.gold, 0, H + 0.2, 0.05));
  // 왼쪽 나무 칸(문 구멍) — 앞면 판
  const wx0 = -W, wx1 = -7.5;
  const s = new THREE.Shape(); s.moveTo(wx0, 0); s.lineTo(DX - DWH, 0); s.lineTo(DX - DWH, DH); s.lineTo(DX + DWH, DH); s.lineTo(DX + DWH, 0); s.lineTo(wx1, 0); s.lineTo(wx1, H); s.lineTo(wx0, H); s.lineTo(wx0, 0);
  const wood = extrude(s, 0.4, T.walnut, 0.35); wood.position.z = -0.4; ext.add(wood);
  // 놋쇠 줄(가로 둘·세로 가장자리)
  for (const y of [0.42, 7.2]) ext.add(bx(wx1 - wx0, 0.035, 0.04, T.brass, (wx0 + wx1) / 2, y, 0.02));
  ext.add(bx(0.05, H, 0.06, T.brass, wx1 + 0.02, H / 2, 0.02), bx(0.05, H, 0.06, T.brass, wx0 + 0.02, H / 2, 0.02));
  // 문틀(두꺼운 청동 포털) + 안쪽 위로 비추는 빛 줄
  const pz = 0.14;
  ext.add(bx(0.32, DH + 0.32, 0.55, T.bronze, DX - DWH - 0.16, (DH + 0.32) / 2, pz - 0.2), bx(0.32, DH + 0.32, 0.55, T.bronze, DX + DWH + 0.16, (DH + 0.32) / 2, pz - 0.2), bx(2 * DWH + 0.64, 0.32, 0.55, T.bronze, DX, DH + 0.16, pz - 0.2));
  for (const sx of [-1, 1]) ext.add(bx(0.03, DH - 0.1, 0.03, T.cove, DX + sx * (DWH - 0.02), DH / 2, -0.35));
  ext.add(bx(2 * DWH, 0.03, 0.03, T.cove, DX, DH - 0.03, -0.35));
  ext.add(bx(2 * DWH, 0.04, 0.9, T.brass, DX, 0.02, -0.1)); // 놋쇠 문턱
  // 간판 + 뒤 빛무리(가산)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.6), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.position.set(DX, 5.6, 0.03); halo.renderOrder = 2; ext.add(halo);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 3.5), new THREE.MeshBasicMaterial({ map: signTex(), transparent: true, depthWrite: false, toneMapped: false }));
  sign.position.set(DX, 5.6, 0.05); sign.renderOrder = 3; ext.add(sign);
  // 문 옆 놋쇠 벽등
  const glows = [];
  for (const sx of [-1, 1]) glows.push(sconce(ext, DX + sx * (DWH + 0.7), 2.5, 0.02, 0, T));
  // 오른쪽 통유리 칸: 검은 대리석 띠 + 금줄 + 아래 LED, 유리 + 멀리언
  const gx0 = -7.5, gx1 = W, gy1 = 5.6;
  ext.add(bx(gx1 - gx0, H - gy1, 0.6, T.blackStone, (gx0 + gx1) / 2, (H + gy1) / 2, -0.2));
  ext.add(bx(gx1 - gx0, 0.06, 0.62, T.gold, (gx0 + gx1) / 2, gy1 + 0.03, -0.2), bx(gx1 - gx0, 0.04, 0.62, T.gold, (gx0 + gx1) / 2, H - 0.25, -0.2));
  ext.add(bx(gx1 - gx0, 0.03, 0.05, T.cove, (gx0 + gx1) / 2, gy1 - 0.03, 0.06));
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(gx1 - gx0, gy1 - 0.35), T.glass); gl.position.set((gx0 + gx1) / 2, (gy1 + 0.35) / 2, -0.25); gl.renderOrder = 1; ext.add(gl);
  for (let x = gx0; x <= gx1 + 0.01; x += 3.75) ext.add(bx(0.07, gy1 - 0.35, 0.16, T.mullion, x, (gy1 + 0.35) / 2, -0.25));
  ext.add(bx(gx1 - gx0, 0.06, 0.16, T.mullion, (gx0 + gx1) / 2, 0.38, -0.25));
  // 화강암 밑단(문 자리 비움)
  for (const [a, b2] of [[-W, DX - DWH - 0.32], [DX + DWH + 0.32, W]]) ext.add(bx(b2 - a, 0.35, 0.5, T.granite, (a + b2) / 2, 0.175, -0.05));
  // 레드 카펫 + 놋쇠 기둥 + 벨벳 줄, 문 양옆 토피어리
  const cp = bx(2.0, 0.02, 2.8, T.carpet, DX, 0.07, 1.4); cp.receiveShadow = true; ext.add(cp);
  ext.add(bx(2.04, 0.025, 0.04, T.brass, DX, 0.075, 2.8));
  const posts = [];
  for (const sx of [-1, 1]) for (const z of [0.9, 2.6]) { const x = DX + sx * 1.25; lathe([[0, 0], [0.12, 0], [0.12, 0.03], [0.03, 0.06], [0.025, 0.9], [0.05, 0.95], [0.04, 1.0], [0, 1.02]], T.brass, x, 0.04, z, ext, 16); posts.push({ x, z }); }
  for (const sx of [-1, 1]) { const x = DX + sx * 1.25, rope = mk(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0.95, 0.9), new THREE.Vector3(x, 0.62, 1.75), new THREE.Vector3(x, 0.95, 2.6)), 16, 0.03, 8), T.rope); ext.add(rope); }
  for (const x of [DX - DWH - 1.25, DX + DWH + 1.25]) {
    lathe([[0, 0], [0.36, 0], [0.4, 0.7], [0.43, 0.74], [0, 0.74]], T.pot, x, 0.04, 0.55, ext, 20);
    ext.add(bx(0.86, 0.04, 0.04, T.gold, x, 0.79, 0.55 + 0.42));
    const cone = mk(new THREE.ConeGeometry(0.36, 1.6, 14), M('#2f5a2a', { rough: 0.85 })); cone.position.set(x, 1.6, 0.55); ext.add(cone);
    posts.push({ x, z: 0.55, r: 0.45 });
  }
  return { halo, sign, glows, posts };
}

// ── 안(flatten) ──
function interior(inner, T) {
  const glows = [];
  // 바닥: 크림 대리석 + 검은 대리석 테두리(금 줄) + 가운데 메달리온
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * W - 0.8, D - 0.4), T.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.05, -D / 2); inner.add(fl);
  const fd = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), T.floorDark); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.055, z); inner.add(m); };
  fd(2 * W - 3.6, 0.5, 1.2, -1.2); fd(2 * W - 3.6, 0.5, 1.2, -D + 1.2); fd(0.5, D - 2.4, 14.0, -D / 2); fd(0.5, D - 2.4, -11.6, -D / 2);
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.0, D - 1.0), T.floorDark); m.rotation.x = -Math.PI / 2; m.position.set(-13.4, 0.057, -D / 2 - 0.1); inner.add(m); } // 왼쪽 짙은 띠(그림의 진회색 띠)
  const med = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), M('#ffffff', { map: tex(1024, 1024, (x, w, h) => {
    const c = w / 2; x.fillStyle = '#efe5d6'; x.fillRect(0, 0, w, h);
    const rings = [[500, '#1b1816'], [470, '#c9a14a'], [455, '#efe5d6'], [330, '#7a4a2a'], [310, '#c9a14a'], [295, '#efe5d6'], [110, '#1b1816'], [96, '#c9a14a'], [84, '#efe5d6']];
    for (const [r, col] of rings) { x.fillStyle = col; x.beginPath(); x.arc(c, c, r, 0, 7); x.fill(); }
    x.fillStyle = '#1b1816'; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; x.beginPath(); x.moveTo(c + Math.cos(a) * 100, c + Math.sin(a) * 100); x.lineTo(c + Math.cos(a + 0.12) * 300, c + Math.sin(a + 0.12) * 300); x.lineTo(c + Math.cos(a) * 440, c + Math.sin(a) * 440); x.lineTo(c + Math.cos(a - 0.12) * 300, c + Math.sin(a - 0.12) * 300); x.fill(); }
    x.fillStyle = '#c9a14a'; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + Math.PI / 16; x.beginPath(); x.arc(c + Math.cos(a) * 390, c + Math.sin(a) * 390, 14, 0, 7); x.fill(); }
    noise(x, w, h, 5000, 0.03, rng(3));
  }), rough: 0.12, metal: 0.1 }));
  med.material.color.set('#d9c2a4'); med.rotation.x = -Math.PI / 2; med.position.set(2.75, 0.06, -11.5); inner.add(med);
  // 천장: 짙은 나무 + 격자 들보 + 두 개의 움푹한 코퍼에 주황 코브 조명
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, D), T.ceilWood); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, CEIL, -D / 2); inner.add(ceil);
  for (let x = -W + 3.75; x < W; x += 3.75) inner.add(bx(0.3, 0.35, D - 0.4, T.beam, x, CEIL - 0.175, -D / 2));
  for (let z = -3.8; z > -D; z -= 3.9) inner.add(bx(2 * W - 0.4, 0.35, 0.3, T.beam, 0, CEIL - 0.175, z));
  for (const [cx, cz, w, d] of [[2.75, -7.6, 20, 5.2], [2.75, -15.4, 20, 5.2]]) { // 내려온 천장 판 가장자리에 코브 빛 줄
    const y = CEIL - 0.6;
    for (const s of [-1, 1]) { inner.add(bx(w, 0.5, 0.25, T.beam, cx, y + 0.25, cz + s * d / 2)); inner.add(bx(0.25, 0.5, d, T.beam, cx + s * w / 2, y + 0.25, cz)); }
    for (const s of [-1, 1]) { inner.add(bx(w - 0.2, 0.04, 0.06, T.cove, cx, y + 0.52, cz + s * (d / 2 - 0.16))); inner.add(bx(0.06, 0.04, d - 0.2, T.cove, cx + s * (w / 2 - 0.16), y + 0.52, cz)); }
    const ins = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, d - 0.3), M('#5a3a22', { rough: 0.6, emissive: '#ff8a30', ei: 0.12 })); ins.rotation.x = Math.PI / 2; ins.position.set(cx, CEIL - 0.02, cz); inner.add(ins);
  }
  // 왼쪽 벽: 흰 판넬 + 몰딩 + 금 액자 + 벽등, 그 앞 짙은 호두나무 띠(긴 가죽 벤치)
  const LX = -W + 0.42;
  const lw = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.4, CEIL), T.whiteWall); lw.rotation.y = Math.PI / 2; lw.position.set(LX, CEIL / 2, -D / 2); inner.add(lw);
  inner.add(bx(0.06, 0.12, D - 0.4, T.moulding, LX + 0.03, 1.15, -D / 2), bx(0.08, 0.18, D - 0.4, T.moulding, LX + 0.04, CEIL - 0.3, -D / 2), bx(0.04, 0.02, D - 0.4, T.gold, LX + 0.06, CEIL - 0.42, -D / 2));
  for (let z = -3; z > -D + 2; z -= 3.6) { // 위 판넬 몰딩(사각 테두리) + 금 액자
    const pw = 2.6, ph = 3.4, y0 = 1.6;
    for (const [w, h, y, dz] of [[0.06, 0.06, y0, 0], [0.06, 0.06, y0 + ph, 0]]) inner.add(bx(w, h, pw, T.moulding, LX + 0.03, y, z - pw / 2 + dz));
    for (const dz of [0, -pw]) inner.add(bx(0.06, ph, 0.06, T.moulding, LX + 0.03, y0 + ph / 2, z + dz));
    if ((z | 0) % 2 === 0) { inner.add(bx(0.05, 1.3, 1.6, T.gold, LX + 0.06, 3.4, z - pw / 2)); inner.add(bx(0.03, 1.15, 1.45, M('#ffffff', { map: tex(256, 200, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a2a1e'); g.addColorStop(1, '#8a5a30'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,200,120,.35)'; x.beginPath(); x.ellipse(w * 0.6, h * 0.4, 50, 30, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(30,20,10,.6)'; x.fillRect(0, h * 0.7, w, h * 0.3); }), rough: 0.6 }), LX + 0.09, 3.4, z - pw / 2)); }
    else glows.push(sconce(inner, LX + 0.02, 3.3, z - pw / 2, Math.PI / 2, T));
  }
  // 짙은 띠: 벽 아래 호두나무 판 + 긴 가죽 벤치(장식)
  inner.add(bx(0.08, 1.15, D - 0.4, T.walnutP, LX + 0.04, 0.575, -D / 2));
  inner.add(bx(0.65, 0.42, D - 5, T.darkWood, LX + 0.4, 0.21, -D / 2 - 1.2), bx(0.62, 0.14, D - 5, T.leather, LX + 0.4, 0.49, -D / 2 - 1.2), bx(0.2, 0.62, D - 5, T.leather, LX + 0.12, 0.85, -D / 2 - 1.2));
  // 뒤 벽: 벽돌 아치 셋(양옆은 빛나는 술병 선반, 가운데는 와인 벽) + 뒤 빛판
  const BZ = -D + 0.42;
  const ARCH = [{ cx: -5.5, w: 4.6, h: 5.2 }, { cx: 2.75, w: 5.2, h: 5.6 }, { cx: 11, w: 4.6, h: 5.2 }];
  const aw = extrude(archWall(-W + 0.42, W - 0.42, CEIL, ARCH), 0.55, T.brick, 0.5); aw.position.set(0, 0, BZ + 0.75); inner.add(aw);
  for (const a of ARCH) { // 아치 테두리 띠(밝은 돌) + 안쪽 선반
    const r = a.w / 2, ring = mk(new THREE.TorusGeometry(r + 0.08, 0.09, 8, 40, Math.PI), T.moulding); ring.position.set(a.cx, a.h - r, BZ + 1.33); inner.add(ring);
    for (const s of [-1, 1]) inner.add(bx(0.18, a.h - r, 0.18, T.moulding, a.cx + s * (r + 0.08), (a.h - r) / 2, BZ + 1.33));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(a.w, a.h), T.backlit); back.position.set(a.cx, a.h / 2, BZ + 0.02); inner.add(back);
    if (a.cx === 2.75) { // 와인 벽: 짙은 격자 + 병 끝
      for (let i = 0; i < 9; i++) for (let j = 0; j < 12; j++) { const x = a.cx - 2.0 + i * 0.5, y = 0.5 + j * 0.36; if (Math.hypot(x - a.cx, Math.max(0, y - (a.h - r))) > r - 0.25) continue;
        const b = cyl(0.045, 0.045, 0.06, T.bottle[(i * 7 + j * 3) % 4], x, y, BZ + 0.5, inner, 10); b.rotation.x = Math.PI / 2; inner.add(bx(0.46, 0.03, 0.4, T.darkWood, x, y - 0.17, BZ + 0.3)); }
    } else {
      for (let k = 0; k < 4; k++) { const y = 0.9 + k * 0.95; inner.add(bx(a.w - 0.3, 0.05, 0.5, M('#e8d4b0', { rough: 0.1, metal: 0.3, transparent: true, opacity: 0.6 }), a.cx, y, BZ + 0.35));
        const rr = rng(k * 13 + a.cx * 7); for (let i = 0; i < 9; i++) { const x = a.cx - (a.w - 0.6) / 2 + i * (a.w - 0.6) / 8; if (Math.abs(x - a.cx) > Math.sqrt(Math.max(0, r * r - Math.max(0, y + 0.3 - (a.h - r)) ** 2)) - 0.25) continue; bottleAt(inner, x, y + 0.025, BZ + 0.35 + (rr() - 0.5) * 0.15, T.bottle[(i + k) % 4]); } }
    }
    inner.add(bx(a.w + 0.2, 1.05, 0.7, T.walnutP, a.cx, 0.525, BZ + 1.45), bx(a.w + 0.4, 0.06, 0.82, T.blackStone, a.cx, 1.08, BZ + 1.45)); // 아치 앞 낮은 바 장
  }
  // 오른쪽 벽: 회벽 + 블라인드 아치 셋 + 벽등
  const RX = W - 0.42;
  const rw = new THREE.Mesh(new THREE.PlaneGeometry(D - 0.4, CEIL), T.plaster); rw.rotation.y = -Math.PI / 2; rw.position.set(RX, CEIL / 2, -D / 2); inner.add(rw);
  const RA = [{ cx: -4.2, w: 3.4, h: 4.8 }, { cx: -11.2, w: 3.4, h: 4.8 }, { cx: -18.0, w: 3.4, h: 4.8 }];
  const ra = extrude(archWall(-D + 0.42, -0.42, CEIL, RA), 0.3, T.brick, 0.5);
  ra.rotation.y = -Math.PI / 2; ra.position.set(RX, 0, 0); inner.add(ra); // 모양 x = lz, 두께는 벽에서 안쪽으로
  for (const a of RA) { glows.push(sconce(inner, RX - 0.02, 3.0, a.cx, -Math.PI / 2, T)); const pl = new THREE.Mesh(new THREE.PlaneGeometry(a.w - 0.2, a.h - 0.4), M('#ffffff', { map: tex(256, 360, (x, w, h) => { x.fillStyle = '#c9a27c'; x.fillRect(0, 0, w, h); const g = x.createRadialGradient(w / 2, h * 0.55, 10, w / 2, h * 0.55, w); g.addColorStop(0, 'rgba(255,170,80,.7)'); g.addColorStop(1, 'rgba(90,50,20,.2)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }), rough: 0.9, emissive: '#ff8a30', ei: 0.15 })); pl.rotation.y = -Math.PI / 2; pl.position.set(RX - 0.03, (a.h - 0.4) / 2 + 0.1, a.cx); inner.add(pl); }
  inner.add(bx(0.1, 0.5, D - 0.4, T.walnutP, RX - 0.05, 0.25, -D / 2));
  // 앞(유리) 안쪽: 묶은 커튼 + 대리석 띠 안쪽면
  inner.add(bx(2 * W, H - 5.6, 0.1, T.blackStone, 0, (H + 5.6) / 2, -0.62));
  for (let x = -7.5; x <= W - 0.4; x += 3.75) for (const s of [-1, 1]) {
    if (x + s * 0.3 > W - 0.4 || x + s * 0.3 < -7.4) continue;
    const c = mk(new THREE.CylinderGeometry(0.12, 0.3, 5.2, 10), T.curtain); c.position.set(x + s * 0.32, 2.95, -0.75); c.scale.z = 0.5; inner.add(c);
    const tie = mk(new THREE.TorusGeometry(0.16, 0.025, 6, 16), T.gold); tie.position.set(x + s * 0.3, 1.6, -0.75); tie.rotation.x = Math.PI / 2; tie.scale.set(1, 0.55, 1); inner.add(tie);
  }
  // 입구 안쪽: 호스트 단 + 놋쇠 스탠드 등
  const hx = DX + 2.6, hz = -2.8;
  inner.add(bx(1.2, 1.1, 0.55, T.walnutP, hx, 0.55, hz), bx(1.3, 0.05, 0.65, T.blackStone, hx, 1.12, hz), bx(1.22, 0.03, 0.04, T.brass, hx, 0.95, hz + 0.29));
  cyl(0.015, 0.015, 0.4, T.brass, hx + 0.4, 1.35, hz, inner, 8); const sh = mk(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 14, 1, true), T.shade); sh.material.side = THREE.DoubleSide; sh.position.set(hx + 0.4, 1.58, hz); inner.add(sh);
  glows.push({ x: hx + 0.4, y: 1.55, z: hz, s: 0.6 });
  // 구석 올리브 나무
  for (const [x, z, sd] of [[W - 1.2, -1.6, 1], [W - 1.2, -D + 2.6, 2], [-W + 2.4, -D + 2.6, 3], [-7.0, -1.4, 4]]) oliveTree(inner, x, z, T, sd);
  // 테이블·의자·샹들리에
  const seats = [], colliders = [];
  TABLES.forEach(([cx, cz], ti) => {
    glows.push(...tableSet(inner, cx, cz, T, ti * 31 + 5));
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, lx = cx + Math.sin(a) * CH_R, lz = cz + Math.cos(a) * CH_R, ry = Math.atan2(cx - lx, cz - lz);
      armchair(inner, lx, lz, ry, T);
      const w = toW(lx, lz); seats.push({ id: `rs:${ti}:${k}`, x: w.x, z: w.z, ry, out: -0.75 });
      colliders.push({ x: w.x, z: w.z, r: 0.32, bench: true });
    }
    const tw = toW(cx, cz); colliders.push({ x: tw.x, z: tw.z, r: 0.78 });
    glows.push(...chandelier(inner, cx, 4.3, cz, 1.0, T));
  });
  glows.push(...chandelier(inner, 2.75, 4.6, -11.5, 1.6, T, true));
  for (const [x, z] of [[hx, hz], [W - 1.2, -1.6], [W - 1.2, -D + 2.6], [-W + 2.4, -D + 2.6], [-7.0, -1.4]]) { const w = toW(x, z); colliders.push({ x: w.x, z: w.z, r: 0.55 }); }
  return { glows, seats, colliders };
}

function glowPoints(list, size, opacity) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(list.length * 3);
  list.forEach((q, i) => { pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ map: glowTex, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true });
  const p = new THREE.Points(g, m); p.renderOrder = 5; return p;
}

export function buildRestaurant(statics, scene) {
  const T = mats();
  const ext = new THREE.Group(); ext.position.set(RS.x, 0, RS.Z0); statics.add(ext);
  const ex = exterior(ext, T);
  const room = new THREE.Group(); room.position.set(RS.x, 0, RS.Z0); room.name = 'restaurant'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner, T);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  const glow = glowPoints(inn.glows, 0.5, 0.75); room.add(glow);
  const outGlow = glowPoints(ex.glows, 1.4, 0.6); room.add(outGlow); outGlow.position.set(0, 0, 0);
  // 실제 빛(가까울 때만, 품질 예산 안에서): 주황 점광 둘
  const lights = [];
  if (Q.lamps > 0) for (const [x, z] of [[-1.5, -9], [8, -14]]) { const l = new THREE.PointLight('#ff9c4a', 0, 18, 1.6); l.position.set(RS.x + x, 4.2, RS.Z0 + z); scene.add(l); lights.push(l); }
  // 빛은 방(숨겨짐)이 아니라 장면에 두고 켜고 끄지 않는다: 빛 개수가 바뀌면 모든 재질 셰이더를 다시 컴파일해 몇 초씩 멈춘다
  const out = { seats: inn.seats, colliders: [...inn.colliders, ...ex.posts.map((p) => { const w = toW(p.x, p.z); return { x: w.x, z: w.z, r: p.r ?? 0.12 }; })], rects: [], labels: [], rooms: [room] };
  // 벽: 앞(문 자리 비움)·옆·뒤
  out.rects.push(rectW(-W - 0.1, DX - DWH, -0.42, 0.25), rectW(DX + DWH, W + 0.1, -0.42, 0.25), rectW(-W - 0.1, -W + 0.4, -D - 0.1, 0), rectW(W - 0.4, W + 0.1, -D - 0.1, 0), rectW(-W, W, -D - 0.1, -D + 1.9));
  out.rects.push(rectW(-W + 0.4, -W + 1.2, -D + 1.3, -3.6)); // 왼쪽 긴 벤치
  { const w = toW(0, -D / 2 - 2); out.labels.push({ n: '레스토랑', x: w.x, z: w.z }); }
  out.clampWalk = (P) => {
    const L = toL(P.x, P.z);
    if (L.lz >= 1.6 || Math.abs(L.lx) > W + 0.6) return false;
    let { lx, lz } = L; const inDoor = Math.abs(lx - DX) < DWH - 0.3;
    if (lz < 0.3) {
      if (inDoor || lz < -0.6) { lx = Math.max(-(W - 0.75), Math.min(W - 0.75, lx)); lz = Math.max(-(D - 0.8), Math.min(lz, inDoor ? 0.3 : -0.9)); }
      else lz = 0.3;
    }
    const w = toW(lx, lz); P.x = w.x; P.z = w.z; return true;
  };
  out.inside = (x, z) => { const L = toL(x, z); return L.lz < -0.6 && L.lz > -D && Math.abs(L.lx) < W; };
  out.camBox = (x, z) => out.inside(x, z) ? { ...rectW(-(W - 0.55), W - 0.55, -(D - 0.6), -0.8), ceil: CEIL - 0.5 } : null;
  let near = true, ft = 0;
  out.showNear = (cx, cz) => { const d = Math.hypot(cx - RS.x, cz - (RS.Z0 - D / 2)); near = d < 45; room.visible = d < 160; };
  out.update = (dt) => {
    ft += dt; const n = NOW.night;
    ex.halo.material.opacity = 0.35 + 0.45 * n;
    outGlow.material.opacity = 0.25 + 0.6 * n; glow.material.opacity = 0.55 + 0.35 * n + Math.sin(ft * 9) * 0.03 + Math.sin(ft * 23) * 0.02;
    for (const l of lights) { l.intensity = near ? (14 + 10 * n) * (1 + Math.sin(ft * 7 + l.position.x) * 0.03) : 0; }
  };
  return out;
}
