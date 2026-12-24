// 고급 레스토랑(RESTAURANT · Fancy Life): 북쪽 건물 줄, State House 바로 오른쪽(x≈45), 앞면이 공원(남쪽).
// 앞면: 왼쪽 ¼ 은 호두나무 세로 판재 + 놋쇠 줄 + 청동 차양 아래 문 + RESTAURANT / Fancy Life 간판(뒤 주황 빛무리),
//       오른쪽 ¾ 은 통유리(검은 멀리언) 위 금줄 두른 검은 대리석 띠·LED 줄. 레드 카펫·놋쇠 기둥·벨벳 줄·토피어리.
// 홀: 크림 대리석 바닥(검은 다이아몬드 상감)·흰 몰딩 판넬 벽 + 금 액자 거울·크리스털 벽등, 오른쪽 에메랄드 실크 판넬,
//     흰 격자 천장(금 띠) + 가운데 움푹한 돔(코브 빛), 흰 테이블보 둥근 테이블 6개(금 차저 접시·크리스털 잔·꽃·촛대·금 종),
//     테이블마다 호두나무 다이닝 체어 4개(높은 등 단추 누빔 벨벳, 와인/크림 번갈아, 앉기 id rs:<테이블>:<0..3>), 크리스털 샹들리에.
// 뒤 벽 전체 = 오픈 키친(들어갈 수 없음): 대리석 패스 카운터 + 히트램프, 스테인리스 조리대·화구(불꽃)·장작 화덕·후드·흰 타일 벽,
//     요리사 3명이 Date.now() 일정으로 화구·도마·패스를 오가며 젓고 썬다.
// 주문: 앉아서 테이블의 금 종을 클릭 → 웨이터가 걸어와 메뉴 창(1~8, Enter 주문) → 실제 5분 뒤 웨이터가 요리를 가져와 내 앞에 놓음.
//     요리는 Shift 로 집어 든 채 Shift 마다 한 입(카페와 같이, 다 먹을 때까지 손에). 자리를 떠나면 1분 뒤 치움.
//     자리 주인이 P2P {t:'rsv', s, c, x, a, it, b, e, l} 로 상태를 보내고(바뀔 때 + 3초마다), 웨이터 움직임은 모두가 같은 상태로 똑같이 계산한다.
// 좌표: 건물 local(앞면 z=0, 안쪽 -z), 돌리지 않음: 세계 = (RS.x + lx, RS.Z0 + lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { mk, rng, lazyTex, boxGeo, icoGeo } from './gfx.js';
import { flattenSteps } from './aquarium.js';
import { NOW } from './daytime.js';
import { Q } from './quality.js';
import { makeAvatar } from './avatar.js';
import { h } from './panel.js';
import { offer, withdraw } from './lightpool.js';
import { lotMid } from './lots.js';
import { roomSeen } from './bkit.js';

export const RS = { x: lotMid('restaurant'), Z0: -(PARK.z1 + 24.5), W: 15, D: 22, H: 8, CEIL: 7 };
export const REST_SPAN = [RS.x - 15, RS.x + 15]; // city.js 가 북쪽 줄에서 비우는 x 범위
const { W, D, H, CEIL } = RS;
const LI = 0.03; // 겉벽을 구획 경계에서 안쪽으로(옆 건물과 같은 평면 겹침 방지)
const DX = -11.25, DWH = 1.2, DH = 3.6; // 문 가운데·반폭·높이
const KZ = -16.0; // 키친 앞(패스 카운터 앞면). 이보다 안쪽은 키친
const TABLES = [[-5.5, -5.0], [2.75, -5.0], [11, -5.0], [-5.5, -11.2], [2.75, -11.2], [11, -11.2]];
const CH_R = 1.22; // 테이블 가운데 ~ 의자 거리
const TOP = 0.78; // 테이블보 윗면

const toW = (lx, lz) => ({ x: RS.x + lx, z: RS.Z0 + lz });
const toL = (x, z) => ({ lx: x - RS.x, lz: z - RS.Z0 });
const rectW = (lx0, lx1, lz0, lz1) => ({ x0: RS.x + lx0, x1: RS.x + lx1, z0: RS.Z0 + lz0, z1: RS.Z0 + lz1 });

// ── 텍스처 ──
const tex = (w, h, draw, rep) => { const t = lazyTex(w, h, draw); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; };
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
const bx = (w, h, d, m, x, y, z, p) => { const o = mk(boxGeo(w, h, d), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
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

// 바닥 대리석: 1.2m 크림 타일(타일마다 밝기·결이 조금 다름) + 모서리마다 검은 다이아몬드 상감(금 테)
const floorTex = (seed) => tex(1024, 1024, (x, w, h) => {
  const r = rng(seed), n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 232 + (r() - 0.5) * 14; x.fillStyle = `rgb(${v},${v - 9},${v - 22})`; x.fillRect(i * s, j * s, s, s);
    x.save(); x.beginPath(); x.rect(i * s, j * s, s, s); x.clip(); veins(x, w, h, r, 'rgba(150,120,90,A)', 3, 1.6); x.restore();
  }
  noise(x, w, h, 5000, 0.03, r);
  x.strokeStyle = 'rgba(120,100,80,.35)'; x.lineWidth = 2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); }
  const dm = s * 0.17;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const cx = i * s, cy = j * s;
    x.fillStyle = '#c9a14a'; x.beginPath(); x.moveTo(cx, cy - dm - 5); x.lineTo(cx + dm + 5, cy); x.lineTo(cx, cy + dm + 5); x.lineTo(cx - dm - 5, cy); x.fill();
    x.fillStyle = '#16120f'; x.beginPath(); x.moveTo(cx, cy - dm); x.lineTo(cx + dm, cy); x.lineTo(cx, cy + dm); x.lineTo(cx - dm, cy); x.fill(); }
});
const tileTex = (base, grout, bw, bh, seed, rep) => tex(512, 512, (x, w, h) => { // 서브웨이 타일(엇갈림)
  const r = rng(seed); x.fillStyle = grout; x.fillRect(0, 0, w, h);
  for (let yy = 0, k = 0; yy < h; yy += bh, k++) for (let xx = -bw; xx < w + bw; xx += bw) { const o = k % 2 ? bw / 2 : 0, c = new THREE.Color(base).multiplyScalar(0.94 + r() * 0.08);
    x.fillStyle = '#' + c.getHexString(); x.fillRect(xx + o + 2, yy + 2, bw - 4, bh - 4); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(xx + o + 4, yy + 3, bw - 10, 3); }
}, rep);
const squareTile = (a, b, rep) => tex(256, 256, (x, w, h) => { const s = w / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * s, j * s, s, s); } x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); } noise(x, w, h, 1500, 0.06, rng(9)); }, rep);
const damask = (c, rep) => tex(256, 512, (x, w, h) => { // 실크 다마스크: 은은한 무늬 반복
  x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.07)';
  for (const [cx, cy] of [[w / 2, h / 4], [0, h * 3 / 4], [w, h * 3 / 4]]) { x.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; x.ellipse(cx + Math.cos(a) * 26, cy + Math.sin(a) * 40, 16, 34, a, 0, 7); } x.fill(); x.beginPath(); x.ellipse(cx, cy, 20, 54, 0, 0, 7); x.fill(); }
  noise(x, w, h, 2000, 0.04, rng(17));
}, rep);
const clothTex = () => tex(256, 64, (x, w, h) => { x.fillStyle = '#f8f5ee'; x.fillRect(0, 0, w, h); for (let i = 0; i < 24; i++) { const xx = (i / 24) * w; const g = x.createLinearGradient(xx, 0, xx + w / 24, 0); g.addColorStop(0, 'rgba(0,0,0,.0)'); g.addColorStop(0.5, 'rgba(0,0,0,.07)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(xx, 0, w / 24, h); } }, [1, 1]);

const sph = (r, m, x, y, z, p, ws = 12, hs = 8) => { const o = mk(new THREE.SphereGeometry(r, ws, hs), m); o.position.set(x, y, z); if (p) p.add(o); return o; };
const tube = (pts, r, m, p, seg = 24, rs = 8) => { const o = mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([a, b, c]) => new THREE.Vector3(a, b, c))), seg, r, rs), m); if (p) p.add(o); return o; };
// 모서리 둥근 판(가로 w·세로 d 의 둥근 사각형을 두께 t 로, 베벨로 부드럽게). 눕히면 방석, 세우면 등판
function roundSlab(w, d, t, r, m, bev = 0.02) {
  const s = new THREE.Shape(), x0 = -w / 2 + bev, x1 = w / 2 - bev, y0 = -d / 2 + bev, y1 = d / 2 - bev, rr = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  s.moveTo(x0 + rr, y0); s.lineTo(x1 - rr, y0); s.quadraticCurveTo(x1, y0, x1, y0 + rr); s.lineTo(x1, y1 - rr); s.quadraticCurveTo(x1, y1, x1 - rr, y1); s.lineTo(x0 + rr, y1); s.quadraticCurveTo(x0, y1, x0, y1 - rr); s.lineTo(x0, y0 + rr); s.quadraticCurveTo(x0, y0, x0 + rr, y0);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, t - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -(t - 2 * bev) / 2); return mk(g, m);
}
// 위가 둥근 아치 모양 등판(가로 w, 높이 hh, 위 반원)
function archSlab(w, hh, t, m, bev = 0.018) {
  const s = new THREE.Shape(), r = w / 2 - bev, y1 = hh - bev - r;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, y1); s.absarc(0, y1, r, 0, Math.PI, false); s.lineTo(-r, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, t - 2 * bev), bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 18 });
  g.translate(0, 0, -(t - 2 * bev) / 2); return mk(g, m);
}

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
    chairWood: M('#3b2314', { rough: 0.32, metal: 0.05 }),
    darkWood: M('#2a1a10', { rough: 0.45 }),
    blackStone: M('#ffffff', { map: blackMarble([3, 1], 21), rough: 0.18, metal: 0.25 }),
    sideStone: M('#ffffff', { map: blackMarble([6, 2], 23), rough: 0.3, metal: 0.15 }),
    granite: M('#2b2725', { rough: 0.45, metal: 0.1 }),
    floor: M('#ffffff', { map: floorTex(31), rough: 0.14, metal: 0.08 }),
    floorDark: M('#ffffff', { map: blackMarble([12, 1], 33), rough: 0.15, metal: 0.2 }),
    whiteMarble: M('#ffffff', { map: marbleTex('#f4efe6', 'rgba(140,130,120,A)', [3, 1], 35, 0), rough: 0.12, metal: 0.05 }),
    panel: M('#f3ece0', { map: plaster('#f5efe4', [6, 3], 41), rough: 0.75 }),
    moulding: M('#fbf8f1', { rough: 0.45 }),
    ceiling: M('#f7f3ea', { rough: 0.85, emissive: '#5a4a36', ei: 0.6 }),
    silk: M('#ffffff', { map: damask('#1f4a3a', [10, 3]), rough: 0.55 }),
    mirror: M('#ffffff', { map: tex(64, 256, (x, w, hh) => { const g = x.createLinearGradient(0, 0, w, hh); g.addColorStop(0, '#e9eef0'); g.addColorStop(0.45, '#b9c4c9'); g.addColorStop(0.55, '#dfe6e9'); g.addColorStop(1, '#a7b3b9'); x.fillStyle = g; x.fillRect(0, 0, w, hh); }), rough: 0.08, metal: 0.3 }),
    glass: M('#3a2414', { rough: 0.04, metal: 0.7, transparent: true, opacity: 0.38, side: THREE.DoubleSide }),
    mullion: M('#0d0d0e', { rough: 0.35, metal: 0.6 }),
    velvetW: M('#ffffff', { map: velvet('#6a1626', [1, 1]), rough: 0.78 }),
    velvetC: M('#ffffff', { map: velvet('#e6d6bb', [1, 1]), rough: 0.82 }),
    velvetWs: M('#5c1220', { rough: 0.8 }), velvetCs: M('#d8c6a6', { rough: 0.82 }),
    button: M('#2a0a10', { rough: 0.5 }), buttonC: M('#a8916c', { rough: 0.5 }),
    cloth: M('#ffffff', { map: clothTex(), rough: 0.92 }),
    linen: M('#f7f3ea', { rough: 0.9 }),
    porcelain: M('#ffffff', { rough: 0.22 }),
    silver: M('#dfe3e6', { rough: 0.18, metal: 0.95 }),
    crystal: new THREE.MeshStandardMaterial({ color: '#fff4e0', roughness: 0.05, metalness: 0.95, emissive: '#ffb45e', emissiveIntensity: 0.35 }),
    wineGlass: M('#e8f0f4', { rough: 0.05, metal: 0.4, transparent: true, opacity: 0.35 }),
    wine: M('#5a0a16', { rough: 0.1, metal: 0.2 }),
    candle: M('#fbf3df', { rough: 0.6 }),
    flame: new THREE.MeshBasicMaterial({ color: '#ffcf7a', toneMapped: false }),
    bulb: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
    cove: new THREE.MeshBasicMaterial({ color: '#ff9b3d', toneMapped: false }),
    coolBulb: new THREE.MeshBasicMaterial({ color: '#fff6e6', toneMapped: false }),
    heat: new THREE.MeshBasicMaterial({ color: '#ff7a1a', toneMapped: false }),
    fire: new THREE.MeshBasicMaterial({ color: '#ff8c2a', toneMapped: false }),
    blueFire: new THREE.MeshBasicMaterial({ color: '#5aa8ff', toneMapped: false }),
    rose: M('#9e0f22', { rough: 0.6 }), roseW: M('#f6efe6', { rough: 0.6 }), rosePk: M('#e8a2b0', { rough: 0.6 }), leaf: M('#2f5a2a', { rough: 0.7 }), olive: M('#6d7d4a', { rough: 0.8 }), pot: M('#1a1715', { rough: 0.4, metal: 0.3 }),
    carpet: M('#7d0f18', { rough: 0.95 }), rope: M('#8e1020', { rough: 0.7 }),
    curtain: M('#e9dcc4', { rough: 0.95 }), curtainD: M('#7a1a26', { rough: 0.9 }),
    shade: M('#f6d7a8', { rough: 0.8, emissive: '#ff9a40', ei: 0.9 }),
    steel: M('#c4c9ce', { rough: 0.3, metal: 0.75 }), steelD: M('#8d9399', { rough: 0.35, metal: 0.7 }), iron: M('#1d1d1f', { rough: 0.6, metal: 0.5 }),
    tile: M('#ffffff', { map: tileTex('#f4f4f1', '#b9bcbf', 64, 32, 61, [8, 4]), rough: 0.2 }),
    kfloor: M('#ffffff', { map: squareTile('#3b3d40', '#45484b', [12, 3]), rough: 0.7 }),
    brick: M('#ffffff', { map: bricks([2, 1], 51), rough: 0.85 }),
    copper: M('#b86b3c', { rough: 0.3, metal: 0.85 }),
    board: M('#c79b63', { rough: 0.6 }),
  };
  MAT.flame.userData.flicker = true;
  return MAT;
}

// ── 가구·소품 ──
// 다이닝 체어: 호두나무 뼈대(가늘게 깎은 앞다리, 뒤로 휜 뒷다리가 그대로 등받이 기둥), 높은 아치 등판에 단추 누빔 벨벳 + 금 테,
// 두툼한 방석(모서리 둥근 판). 앞이 +z(테이블 쪽).
function diningChair(p, lx, lz, ry, T, cream) {
  const g = new THREE.Group(); g.position.set(lx, 0, lz); g.rotation.y = ry; p.add(g);
  const vel = cream ? T.velvetC : T.velvetW, velS = cream ? T.velvetCs : T.velvetWs, btn = cream ? T.buttonC : T.button, wd = T.chairWood;
  // 앞다리(깎은 회전체) + 놋쇠 발굽
  for (const sx of [-0.2, 0.2]) { lathe([[0, 0], [0.022, 0], [0.024, 0.02], [0.018, 0.06], [0.02, 0.2], [0.026, 0.24], [0.02, 0.28], [0.024, 0.4], [0.028, 0.42], [0, 0.42]], wd, sx, 0, 0.19, g, 10); cyl(0.024, 0.024, 0.02, T.brass, sx, 0.01, 0.19, g, 10); }
  // 뒷다리 = 등받이 기둥(뒤로 휜 곡선 관)
  for (const sx of [-0.2, 0.2]) tube([[sx, 0, -0.27], [sx, 0.22, -0.21], [sx, 0.44, -0.19], [sx, 0.75, -0.24], [sx * 0.96, 1.04, -0.3]], 0.022, wd, g, 20, 8);
  // 좌판 틀(앞치마) + 방석
  bx(0.44, 0.07, 0.04, wd, 0, 0.4, 0.2, g); bx(0.44, 0.07, 0.04, wd, 0, 0.4, -0.2, g); for (const sx of [-0.21, 0.21]) bx(0.04, 0.07, 0.42, wd, sx, 0.4, 0, g);
  const seat = roundSlab(0.5, 0.48, 0.1, 0.07, vel, 0.03); seat.rotation.x = -Math.PI / 2; seat.position.set(0, 0.48, 0.0); g.add(seat);
  bx(0.46, 0.012, 0.012, T.gold, 0, 0.436, 0.245, g); // 방석 아래 금 띠
  // 등판: 호두나무 테 + 안쪽 벨벳(살짝 앞), 뒤로 기움
  const back = new THREE.Group(); back.position.set(0, 0.56, -0.235); back.rotation.x = -0.16; g.add(back);
  const fr = archSlab(0.44, 0.56, 0.05, wd); back.add(fr);
  const pad = archSlab(0.36, 0.48, 0.06, vel); pad.position.set(0, 0.035, 0.022); back.add(pad);
  const rim = archSlab(0.385, 0.505, 0.012, T.gold, 0.004); rim.position.set(0, 0.022, 0.02); back.add(rim);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { if (i === 1 && j === 2) continue; const bt = sph(0.011, btn, (j - 1) * 0.1 + (i % 2) * 0.05 - 0.025, 0.12 + i * 0.11, 0.056, back, 6, 5); bt.scale.z = 0.5; }
  sph(0.018, T.gold, 0, 0.57, 0.01, back, 8, 6); // 등 꼭대기 금 장식
  const sk = bx(0.4, 0.05, 0.02, velS, 0, 0.415, 0.215, g); void sk;
  g.userData.chair = true;
  return g;
}
function wineGlassAt(p, x, y, z, T, wine = false) { lathe([[0, 0], [0.032, 0], [0.032, 0.004], [0.004, 0.01], [0.004, 0.1], [0.03, 0.12], [0.04, 0.16], [0.036, 0.205], [0.034, 0.205]], T.wineGlass, x, y, z, p, 14); if (wine) { const wn = cyl(0.033, 0.026, 0.035, T.wine, x, y + 0.135, z, p, 14); void wn; } }
// 테이블: 바닥까지 늘어지는 흰 테이블보 + 금 차저·흰 접시·냅킨·은 식기·크리스털 잔 + 가운데 꽃 + 촛대 둘 + 금 종(주문 벨)
function tableSet(p, cx, cz, T, seed, ti) {
  const r = rng(seed);
  lathe([[0.95, 0.005], [0.93, 0.25], [0.9, 0.6], [0.885, 0.72], [0.875, TOP - 0.02], [0.85, TOP - 0.002], [0.8, TOP], [0, TOP]], T.cloth, cx, 0, cz, p, 48);
  // 자리 4: 금 차저 + 흰 접시(금테) + 냅킨 부채 + 포크·나이프·스푼 + 물잔·와인잔
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), px = cx + dx * 0.55, pz = cz + dz * 0.55, rx = Math.cos(a), rz = -Math.sin(a);
    cyl(0.165, 0.16, 0.01, T.gold, px, TOP + 0.005, pz, p, 32);
    lathe([[0, 0], [0.1, 0], [0.13, 0.012], [0.138, 0.017]], T.porcelain, px, TOP + 0.01, pz, p, 28);
    { const ring = mk(new THREE.TorusGeometry(0.126, 0.003, 4, 32), T.gold); ring.rotation.x = Math.PI / 2; ring.position.set(px, TOP + 0.024, pz); p.add(ring); }
    { const nap = bx(0.085, 0.014, 0.17, T.linen, px + rx * 0.37, TOP + 0.007, pz + rz * 0.37, p); nap.rotation.y = a; const nb = bx(0.087, 0.004, 0.025, T.gold, px + rx * 0.37, TOP + 0.015, pz + rz * 0.37, p); nb.rotation.y = a; } // 접은 냅킨(금 링) — 접시 자리는 비워 요리가 놓임
    for (const [s, l] of [[-1, 0.19], [1, 0.2], [1.25, 0.17]]) { const c = bx(0.012, 0.005, l, T.silver, px + rx * s * 0.2, TOP + 0.006, pz + rz * s * 0.2, p); c.rotation.y = a; }
    wineGlassAt(p, px - rx * 0.2 - dx * 0.2, TOP, pz - rz * 0.2 - dz * 0.2, T, k % 2 === 0);
    lathe([[0, 0], [0.03, 0], [0.034, 0.12], [0.032, 0.12]], T.wineGlass, px - rx * 0.1 - dx * 0.24, TOP, pz - rz * 0.1 - dz * 0.24, p, 14);
  }
  // 가운데: 낮은 금 그릇 꽃꽂이(장미 셋 색) + 은 촛대 둘
  lathe([[0, 0], [0.06, 0], [0.11, 0.06], [0.12, 0.08], [0.1, 0.08]], T.gold, cx, TOP, cz, p, 20);
  for (let i = 0; i < 13; i++) { const a = i * 2.39, rr = 0.03 + (i % 5) * 0.022, m = [T.rose, T.roseW, T.rosePk][i % 3]; const f = mk(icoGeo(0.034 + r() * 0.012, 1), m); f.position.set(cx + Math.cos(a) * rr, TOP + 0.11 + r() * 0.04, cz + Math.sin(a) * rr); p.add(f); }
  for (let i = 0; i < 8; i++) { const a = i * 0.8 + 0.3, l = mk(new THREE.SphereGeometry(0.03, 6, 4), T.leaf); l.scale.set(1.8, 0.3, 0.9); l.position.set(cx + Math.cos(a) * 0.13, TOP + 0.085, cz + Math.sin(a) * 0.13); l.rotation.y = -a; p.add(l); }
  const glows = [];
  for (const s of [-1, 1]) { const x = cx + s * 0.26, z = cz - s * 0.1;
    lathe([[0, 0], [0.05, 0], [0.05, 0.01], [0.015, 0.03], [0.012, 0.2], [0.03, 0.22], [0.02, 0.24], [0, 0.24]], T.silver, x, TOP, z, p, 14);
    cyl(0.013, 0.013, 0.12, T.candle, x, TOP + 0.3, z, p, 8);
    const fl = sph(0.012, T.flame, x, TOP + 0.375, z, p, 6, 5); fl.scale.y = 1.9; glows.push({ x, y: TOP + 0.38, z, s: 0.35 }); }
  // 금 종(손님 쪽 가장자리 아님: 꽃 옆) — 주문 벨
  const bell = new THREE.Group(); bell.position.set(cx + 0.2, TOP, cz + 0.22); p.add(bell);
  cyl(0.045, 0.05, 0.008, T.darkWood, 0, 0.004, 0, bell, 16); lathe([[0, 0.008], [0.042, 0.008], [0.04, 0.02], [0.03, 0.05], [0.016, 0.065], [0, 0.068]], T.gold, 0, 0, 0, bell, 16); sph(0.008, T.gold, 0, 0.074, 0, bell, 6, 5);
  void ti;
  return glows;
}
// 촛불 링 샹들리에(두 단 놋쇠 고리·초·크리스털 방울) — 빛무리 자리를 돌려준다
function chandelier(p, x, y, z, s, T, big = false) {
  const glows = [];
  const top = CEIL - 0.05;
  cyl(0.012 * s, 0.012 * s, top - (y + 0.55 * s), T.bronze, x, (top + y + 0.55 * s) / 2, z, p, 6); // 사슬
  cyl(0.12 * s, 0.04 * s, 0.06 * s, T.gold, x, top - 0.03, z, p, 16); // 천장 받침
  lathe([[0, -0.2], [0.05, -0.18], [0.03, -0.05], [0.06, 0.05], [0.03, 0.25], [0.05, 0.4], [0.02, 0.55], [0, 0.56]].map(([a, b]) => [a * s, b * s]), T.gold, x, y, z, p, 16);
  const tiers = big ? [[0.95, 0], [0.66, 0.4], [0.38, 0.76]] : [[0.6, 0], [0.36, 0.34]];
  for (const [R, dy] of tiers) {
    const rr = R * s, yy = y + dy * s, n = Math.max(6, Math.round(rr * 14));
    const ring = mk(new THREE.TorusGeometry(rr, 0.016 * s, 6, 48), T.gold); ring.rotation.x = Math.PI / 2; ring.position.set(x, yy, z); p.add(ring);
    // 고리 사이 크리스털 꽃줄(늘어진 방울 사슬)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr;
      cyl(0.018 * s, 0.022 * s, 0.03 * s, T.gold, cx, yy + 0.02 * s, cz, p, 8);
      cyl(0.014 * s, 0.014 * s, 0.11 * s, T.candle, cx, yy + 0.09 * s, cz, p, 8);
      const b = mk(new THREE.SphereGeometry(0.016 * s, 6, 5), T.bulb); b.scale.y = 1.7; b.position.set(cx, yy + 0.165 * s, cz); p.add(b);
      glows.push({ x: cx, y: yy + 0.17 * s, z: cz, s: 0.32 * s });
      for (let k = 1; k <= (big ? 4 : 3); k++) { const ca = a + Math.PI / n, sag = Math.sin((k / 4) * Math.PI) * 0.06 * s; const c = mk(new THREE.OctahedronGeometry(0.02 * s * (1 - k * 0.1)), T.crystal); c.scale.y = 1.8; c.position.set(x + Math.cos(ca) * rr * (1 - k * 0.015), yy - k * 0.06 * s - sag, z + Math.sin(ca) * rr * (1 - k * 0.015)); p.add(c); }
    }
    if (dy === 0) for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const arm = bx(rr, 0.014 * s, 0.014 * s, T.gold, x + Math.cos(a) * rr / 2, yy, z + Math.sin(a) * rr / 2, p); arm.rotation.y = -a; }
  }
  for (let k = 0; k < (big ? 12 : 6); k++) { const c = mk(new THREE.OctahedronGeometry(0.03 * s * (1 - k * 0.04)), T.crystal); c.scale.y = 1.6; c.position.set(x, y - 0.24 * s - k * 0.07 * s, z); p.add(c); }
  return glows;
}
function sconce(p, x, y, z, ry, T) { // 크리스털 벽등: 금 받침판 + 팔 둘 + 크림 갓
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  lathe([[0, 0], [0.07, 0], [0.07, 0.012], [0, 0.03]], T.gold, 0, 0, 0.0, g, 16).rotation.x = Math.PI / 2;
  const out = [];
  for (const s of [-1, 1]) {
    tube([[0, 0, 0.02], [s * 0.08, -0.03, 0.1], [s * 0.14, 0.04, 0.16]], 0.009, T.gold, g, 12, 6);
    const sh = mk(new THREE.CylinderGeometry(0.05, 0.08, 0.12, 16, 1, true), T.shade); sh.material.side = THREE.DoubleSide; sh.position.set(s * 0.14, 0.13, 0.16); g.add(sh);
    for (let k = 0; k < 3; k++) { const c = mk(new THREE.OctahedronGeometry(0.012), T.crystal); c.scale.y = 1.7; c.position.set(s * 0.14 + (k - 1) * 0.03, 0.04, 0.2); g.add(c); }
    out.push(new THREE.Vector3(s * 0.14, 0.13, 0.16));
  }
  g.updateMatrixWorld(true);
  return out.map((v) => { v.applyMatrix4(g.matrix); return { x: v.x, y: v.y, z: v.z, s: 0.7 }; });
}
function oliveTree(p, x, z, T, seed) {
  const r = rng(seed);
  lathe([[0, 0], [0.32, 0], [0.38, 0.6], [0.4, 0.64], [0, 0.64]], T.pot, x, 0, z, p, 20);
  { const band = mk(new THREE.TorusGeometry(0.39, 0.012, 6, 24), T.gold); band.rotation.x = Math.PI / 2; band.position.set(x, 0.62, z); p.add(band); }
  const tr = cyl(0.045, 0.07, 1.6, T.darkWood, x, 1.4, z, p, 8); tr.rotation.z = 0.05;
  for (let i = 0; i < 16; i++) { const l = mk(icoGeo(0.22 + r() * 0.15, 1), T.olive); l.position.set(x + (r() - 0.5) * 0.9, 2.1 + r() * 0.9, z + (r() - 0.5) * 0.9); l.scale.y = 0.7; p.add(l); }
}
// 큰 꽃 장식(입구 받침대 위)
function grandFlowers(p, x, z, T, seed) {
  const r = rng(seed);
  lathe([[0, 0], [0.26, 0], [0.26, 0.04], [0.12, 0.08], [0.1, 0.9], [0.2, 0.96], [0.22, 1.0], [0, 1.0]], T.blackStone, x, 0, z, p, 24);
  lathe([[0, 0], [0.1, 0], [0.18, 0.12], [0.2, 0.3], [0.16, 0.36]], T.gold, x, 1.0, z, p, 20);
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, rr = Math.sqrt(r()) * 0.45, y = 1.45 + r() * 0.5 - rr * 0.5; const f = mk(icoGeo(0.06 + r() * 0.03, 1), [T.rose, T.roseW, T.rosePk, T.roseW][i % 4]); f.position.set(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr); p.add(f); }
  for (let i = 0; i < 30; i++) { const a = r() * 6.28, rr = 0.2 + r() * 0.35, l = mk(new THREE.SphereGeometry(0.07, 6, 4), T.leaf); l.scale.set(1.8, 0.35, 0.8); l.position.set(x + Math.cos(a) * rr, 1.35 + r() * 0.45, z + Math.sin(a) * rr); l.rotation.set(r() - 0.5, -a, r() - 0.5); p.add(l); }
}

// ── 바깥(정적, bake) ──
function* exterior(ext, T) {
  const E = W - LI; // 겉벽 바깥 면(구획 경계 안쪽)
  // 옆벽은 앞벽(0.4) 뒤에서 시작, 뒷벽은 옆벽 사이: 모서리 끝면이 앞면과 같은 평면에서 겹치지 않게
  ext.add(bx(0.4, H, D - 0.4, T.sideStone, -E + 0.2, H / 2, -D / 2 - 0.2), bx(0.4, H, D - 0.4, T.sideStone, E - 0.2, H / 2, -D / 2 - 0.2), bx(2 * E - 0.8, H, 0.4, T.sideStone, 0, H / 2, -D + 0.2));
  const roof = bx(2 * E - 0.02, 0.4, D - 0.42, T.granite, 0, H + 0.2, -D / 2 - 0.21); roof.castShadow = true; ext.add(roof);
  ext.add(bx(2 * E, 0.55, 0.5, T.blackStone, 0, H + 0.5, 0.05), bx(2 * E + 0.02, 0.05, 0.52, T.gold, 0, H + 0.2, 0.05));
  // 왼쪽 나무 칸(문 구멍) — 앞면 판
  const wx0 = -E, wx1 = -7.5;
  const s = new THREE.Shape(); yield; s.moveTo(wx0, 0); s.lineTo(DX - DWH, 0); s.lineTo(DX - DWH, DH); s.lineTo(DX + DWH, DH); s.lineTo(DX + DWH, 0); s.lineTo(wx1, 0); s.lineTo(wx1, H); s.lineTo(wx0, H); s.lineTo(wx0, 0);
  const wood = extrude(s, 0.4, T.walnut, 0.35); wood.position.z = -0.4; ext.add(wood);
  for (const y of [0.42, 7.2]) { ext.add(bx(wx1 - wx0, 0.035, 0.04, T.brass, (wx0 + wx1) / 2, y, 0.02)); yield; } yield;
  ext.add(bx(0.05, H, 0.06, T.brass, wx1 + 0.02, H / 2, 0.02), bx(0.05, H, 0.06, T.brass, wx0 + 0.05, H / 2, 0.02));
  // 문틀(두꺼운 청동 포털) + 안쪽 빛 줄 + 놋쇠 문턱
  const pz = 0.14;
  ext.add(bx(0.32, DH + 0.32, 0.55, T.bronze, DX - DWH - 0.16, (DH + 0.32) / 2, pz - 0.2), bx(0.32, DH + 0.32, 0.55, T.bronze, DX + DWH + 0.16, (DH + 0.32) / 2, pz - 0.2), bx(2 * DWH + 0.64, 0.32, 0.55, T.bronze, DX, DH + 0.16, pz - 0.2));
  for (const sx of [-1, 1]) { ext.add(bx(0.03, DH - 0.1, 0.03, T.cove, DX + sx * (DWH - 0.02), DH / 2, -0.35)); yield; } yield;
  ext.add(bx(2 * DWH, 0.03, 0.03, T.cove, DX, DH - 0.03, -0.35));
  ext.add(bx(2 * DWH, 0.04, 0.9, T.brass, DX, 0.02, -0.1));
  // 청동 차양(문 위로 튀어나온 판 + 금 테 + 아래 다운라이트 셋)
  { const cz = 1.0; ext.add(bx(2 * DWH + 1.6, 0.16, 2.0, T.bronze, DX, DH + 0.5, cz - 0.1)); ext.add(bx(2 * DWH + 1.64, 0.035, 2.04, T.gold, DX, DH + 0.6, cz - 0.1), bx(2 * DWH + 1.64, 0.035, 0.04, T.gold, DX, DH + 0.45, cz + 0.92));
    for (const sx of [-1, 1]) { const rod = tube([[DX + sx * (DWH + 0.6), DH + 0.58, 0.86], [DX + sx * (DWH + 0.6), DH + 1.6, 0.05]], 0.02, T.bronze, null, 4, 6); ext.add(rod); yield; } yield;
    for (const sx of [-1, 0, 1]) { ext.add(cyl(0.06, 0.06, 0.02, T.coolBulb, DX + sx * 0.9, DH + 0.41, cz, null, 14)); yield; } yield; } yield;
  // 간판 + 뒤 빛무리(가산)
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 3.6), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  halo.position.set(DX, 5.9, 0.03); halo.renderOrder = 2; ext.add(halo);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 3.3), new THREE.MeshBasicMaterial({ map: signTex(), transparent: true, depthWrite: false, toneMapped: false }));
  sign.position.set(DX, 5.9, 0.05); sign.renderOrder = 3; yield; ext.add(sign);
  const glows = [];
  for (const sx of [-1, 1]) { lantern(ext, DX + sx * (DWH + 0.75), 2.4, 0.1, T); glows.push({ x: DX + sx * (DWH + 0.75), y: 2.3, z: 0.24, s: 1.0 }); yield; } yield;
  // 오른쪽 통유리 칸: 검은 대리석 띠 + 금줄 + 아래 LED, 유리 + 멀리언
  const gx0 = -7.5, gx1 = E, gy1 = 5.6;
  ext.add(bx(gx1 - gx0, H - gy1, 0.6, T.blackStone, (gx0 + gx1) / 2, (H + gy1) / 2, -0.2));
  ext.add(bx(gx1 - gx0, 0.06, 0.62, T.gold, (gx0 + gx1) / 2, gy1 + 0.03, -0.2), bx(gx1 - gx0, 0.04, 0.62, T.gold, (gx0 + gx1) / 2, H - 0.25, -0.2));
  ext.add(bx(gx1 - gx0, 0.03, 0.05, T.cove, (gx0 + gx1) / 2, gy1 - 0.03, 0.06));
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(gx1 - gx0, gy1 - 0.35), T.glass); gl.position.set((gx0 + gx1) / 2, (gy1 + 0.35) / 2, -0.25); gl.renderOrder = 1; yield; ext.add(gl);
  for (let x = gx0; x <= gx1 + 0.01; x += 3.75) { ext.add(bx(0.07, gy1 - 0.35, 0.16, T.mullion, Math.min(x, gx1 - 0.04), (gy1 + 0.35) / 2, -0.25)); yield; } yield;
  ext.add(bx(gx1 - gx0, 0.06, 0.16, T.mullion, (gx0 + gx1) / 2, 0.38, -0.25));
  // 창 앞 낮은 화단(회양목 + 흰 꽃) 둘
  for (const cx of [-3.5, 6.0]) { ext.add(bx(3.2, 0.5, 0.6, T.blackStone, cx, 0.25, 0.4), bx(3.24, 0.03, 0.64, T.gold, cx, 0.5, 0.4)); const rr = rng(cx * 10 | 0); for (let i = 0; i < 12; i++) { const b = sph(0.16, T.leaf, cx - 1.4 + i * 0.255, 0.62, 0.4, ext, 8, 6); b.scale.y = 0.8; if (i % 2) sph(0.05, T.roseW, cx - 1.4 + i * 0.255 + (rr() - 0.5) * 0.1, 0.76, 0.42, ext, 6, 5); } yield; } yield;
  // 화강암 밑단(문 자리 비움)
  for (const [a, b2] of [[-E, DX - DWH - 0.32], [DX + DWH + 0.32, E]]) { ext.add(bx(b2 - a, 0.35, 0.5, T.granite, (a + b2) / 2, 0.175, -0.05)); yield; } yield;
  // 레드 카펫 + 놋쇠 기둥 + 벨벳 줄, 문 양옆 토피어리
  const cp = bx(2.0, 0.02, 2.8, T.carpet, DX, 0.07, 1.4); cp.receiveShadow = true; ext.add(cp);
  ext.add(bx(2.04, 0.025, 0.04, T.brass, DX, 0.075, 2.8));
  const posts = [];
  for (const sx of [-1, 1]) for (const z of [0.9, 2.6]) { const x = DX + sx * 1.25; lathe([[0, 0], [0.12, 0], [0.12, 0.03], [0.03, 0.06], [0.025, 0.9], [0.05, 0.95], [0.04, 1.0], [0, 1.02]], T.brass, x, 0.04, z, ext, 16); posts.push({ x, z }); } yield;
  for (const sx of [-1, 1]) { const x = DX + sx * 1.25, rope = mk(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0.95, 0.9), new THREE.Vector3(x, 0.62, 1.75), new THREE.Vector3(x, 0.95, 2.6)), 16, 0.03, 8), T.rope); ext.add(rope); yield; } yield;
  for (const x of [DX - DWH - 1.25, DX + DWH + 1.25]) {
    lathe([[0, 0], [0.36, 0], [0.4, 0.7], [0.43, 0.74], [0, 0.74]], T.pot, x, 0.04, 0.55, ext, 20);
    { const band = mk(new THREE.TorusGeometry(0.42, 0.014, 6, 24), T.gold); band.rotation.x = Math.PI / 2; band.position.set(x, 0.75, 0.55); ext.add(band); }
    for (const [y, rr] of [[1.05, 0.34], [1.55, 0.27], [1.98, 0.18]]) { const b = sph(rr, M('#2f5a2a', { rough: 0.85 }), x, y, 0.55, ext, 14, 10); b.scale.y = 0.9; }
    posts.push({ x, z: 0.55, r: 0.45 });
    yield;
  }
  return { halo, sign, glows, posts };
}
function lantern(p, x, y, z, T) { // 벽 랜턴: 금 테 유리 상자 + 안 촛불
  const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
  bx(0.1, 0.2, 0.06, T.bronze, 0, 0.1, -0.03, g); tube([[0, 0.12, 0], [0, 0.18, 0.12], [0, 0.1, 0.2]], 0.012, T.bronze, g, 8, 6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(0.012, 0.36, 0.012, T.gold, sx * 0.09, -0.12, 0.2 + sz * 0.09, g);
  bx(0.22, 0.03, 0.22, T.bronze, 0, 0.07, 0.2, g); bx(0.2, 0.03, 0.2, T.bronze, 0, -0.3, 0.2, g); lathe([[0.13, 0], [0, 0.12]], T.bronze, 0, 0.085, 0.2, g, 4).rotation.y = Math.PI / 4;
  const gl = new THREE.Mesh(boxGeo(0.17, 0.34, 0.17), M('#ffe2b0', { rough: 0.1, transparent: true, opacity: 0.35, emissive: '#ff9a40', ei: 0.7 })); gl.position.set(0, -0.12, 0.2); g.add(gl);
  const f = sph(0.025, T.flame, 0, -0.12, 0.2, g, 8, 6); f.scale.y = 1.8;
}

// ── 안(flatten) ──
function* interior(inner, T) {
  const glows = [];
  const LX = -W + 0.45, RX = W - 0.45; // 실내 벽 면(구조 벽 안쪽에서 띄움)
  // 바닥: 다이아몬드 상감 대리석(홀) + 검은 대리석 테두리 + 가운데 메달리온, 키친은 짙은 타일
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(RX - LX, -KZ - 0.45), T.floor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.05, (KZ - 0.45) / 2); inner.add(fl);
  fl.material.map.wrapS = fl.material.map.wrapT = THREE.RepeatWrapping; fl.material.map.repeat.set((RX - LX) / 4.8, (-KZ - 0.45) / 4.8);
  const fd = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), T.floorDark); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.054, z); inner.add(m); };
  fd(RX - LX, 0.5, 0, -0.7); yield; fd(0.5, -KZ - 1.4, LX + 0.25, (KZ - 0.95) / 2); fd(0.5, -KZ - 1.4, RX - 0.25, (KZ - 0.95) / 2);
  const kf = new THREE.Mesh(new THREE.PlaneGeometry(RX - LX, D + KZ - 0.45), T.kfloor); kf.rotation.x = -Math.PI / 2; kf.position.set(0, 0.05, (KZ + (-D + 0.45)) / 2); inner.add(kf);
  const med = new THREE.Mesh(new THREE.CircleGeometry(2.4, 64), M('#ffffff', { map: tex(1024, 1024, (x, w, h) => {
    const c = w / 2; x.fillStyle = '#efe5d6'; x.fillRect(0, 0, w, h);
    const rings = [[500, '#1b1816'], [470, '#c9a14a'], [455, '#efe5d6'], [330, '#7a4a2a'], [310, '#c9a14a'], [295, '#efe5d6'], [110, '#1b1816'], [96, '#c9a14a'], [84, '#efe5d6']];
    for (const [r, col] of rings) { x.fillStyle = col; x.beginPath(); x.arc(c, c, r, 0, 7); x.fill(); }
    x.fillStyle = '#1b1816'; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; x.beginPath(); x.moveTo(c + Math.cos(a) * 100, c + Math.sin(a) * 100); x.lineTo(c + Math.cos(a + 0.12) * 300, c + Math.sin(a + 0.12) * 300); x.lineTo(c + Math.cos(a) * 440, c + Math.sin(a) * 440); x.lineTo(c + Math.cos(a - 0.12) * 300, c + Math.sin(a - 0.12) * 300); x.fill(); }
    x.fillStyle = '#c9a14a'; for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 + Math.PI / 16; x.beginPath(); x.arc(c + Math.cos(a) * 390, c + Math.sin(a) * 390, 14, 0, 7); x.fill(); }
    noise(x, w, h, 5000, 0.03, rng(3));
  }), rough: 0.12, metal: 0.1 })); yield;
  med.material.color.set('#e6d6be'); med.rotation.x = -Math.PI / 2; med.position.set(2.75, 0.058, -8.1); inner.add(med);

  // 천장: 흰 격자(코퍼) + 금 띠, 가운데 큰 샹들리에 위는 움푹한 원(코브 빛), 벽 위 크라운 몰딩
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RX - LX, D - 0.9), T.ceiling); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, CEIL, -D / 2); inner.add(ceil);
  for (let x = -11.25; x < RX - 0.5; x += 3.75) { inner.add(bx(0.32, 0.3, -KZ - 0.5, T.moulding, x, CEIL - 0.15, (KZ - 0.5) / 2)); inner.add(bx(0.06, 0.02, -KZ - 0.5, T.gold, x, CEIL - 0.31, (KZ - 0.5) / 2)); yield; } yield;
  for (let z = -3.1; z > KZ + 0.5; z -= 3.1) { inner.add(bx(RX - LX, 0.3, 0.32, T.moulding, 0, CEIL - 0.15, z)); inner.add(bx(RX - LX, 0.02, 0.06, T.gold, 0, CEIL - 0.31, z)); yield; } yield;
  { const dome = mk(new THREE.CylinderGeometry(2.6, 2.6, 0.32, 48, 1, true), T.moulding); dome.material.side = THREE.DoubleSide; dome.position.set(2.75, CEIL - 0.16, -8.1); inner.add(dome);
    const cv = mk(new THREE.TorusGeometry(2.5, 0.03, 6, 64), T.cove); cv.rotation.x = Math.PI / 2; cv.position.set(2.75, CEIL - 0.34, -8.1); inner.add(cv);
    const gr = mk(new THREE.TorusGeometry(2.62, 0.05, 6, 64), T.gold); gr.rotation.x = Math.PI / 2; gr.position.set(2.75, CEIL - 0.33, -8.1); inner.add(gr); } yield;
  for (const [w, x, z, ry] of [[-KZ, LX + 0.12, KZ / 2, 0], [-KZ, RX - 0.12, KZ / 2, 0]]) { inner.add(bx(0.24, 0.32, w - 0.4, T.moulding, x, CEIL - 0.16, z)); inner.add(bx(0.05, 0.03, w - 0.4, T.gold, x + (x < 0 ? 0.12 : -0.12), CEIL - 0.34, z)); void ry; yield; } yield;
  inner.add(bx(RX - LX, 0.32, 0.24, T.moulding, 0, CEIL - 0.16, -0.75));

  // 왼쪽 벽: 크림 판넬 + 징두리(돋을 판) + 의자 띠 + 금 액자 거울 + 크리스털 벽등
  { const lw = new THREE.Mesh(new THREE.PlaneGeometry(-KZ - 0.5, CEIL), T.panel); lw.rotation.y = Math.PI / 2; lw.position.set(LX, CEIL / 2, (KZ - 0.5) / 2); inner.add(lw); }
  { const rw = new THREE.Mesh(new THREE.PlaneGeometry(-KZ - 0.5, CEIL), T.panel); rw.rotation.y = -Math.PI / 2; rw.position.set(RX, CEIL / 2, (KZ - 0.5) / 2); inner.add(rw); }
  inner.add(bx(0.05, 0.12, -KZ - 0.6, T.moulding, LX + 0.025, 1.0, (KZ - 0.5) / 2), bx(0.04, 0.02, -KZ - 0.6, T.gold, LX + 0.05, 0.93, (KZ - 0.5) / 2)); yield;
  inner.add(bx(0.05, 0.12, -KZ - 0.6, T.moulding, RX - 0.025, 1.0, (KZ - 0.5) / 2), bx(0.04, 0.02, -KZ - 0.6, T.gold, RX - 0.05, 0.93, (KZ - 0.5) / 2));
  for (const [X, sd] of [[LX, 1], [RX, -1]]) {
    inner.add(bx(0.04, 0.14, -KZ - 0.6, T.moulding, X + sd * 0.02, 0.07, (KZ - 0.5) / 2)); // 걸레받이
    for (let z = -1.6; z > KZ + 1.2; z -= 2.2) { // 징두리 돋을 판
      inner.add(bx(0.03, 0.62, 1.8, T.moulding, X + sd * 0.015, 0.5, z - 0.9));
      for (const dy of [-0.26, 0.26]) inner.add(bx(0.03, 0.03, 1.6, T.gold, X + sd * 0.035, 0.5 + dy, z - 0.9));
    }
    yield;
  } yield;
  // 왼쪽 벽 위: 금 액자 큰 거울 넷 + 사이 벽등
  for (const z of [-3.6, -7.6, -11.6]) {
    const g = new THREE.Group(); g.position.set(LX + 0.02, 3.4, z); inner.add(g);
    bx(0.06, 3.0, 1.9, T.gold, 0.03, 0, 0, g); bx(0.03, 2.7, 1.6, T.mirror, 0.06, 0, 0, g); bx(0.08, 0.22, 0.5, T.gold, 0.05, 1.6, 0, g);
    sph(0.07, T.gold, 0.06, 1.75, 0, g, 10, 8);
    yield;
  } yield;
  for (const z of [-1.7, -5.6, -9.6, -13.6]) { glows.push(...sconce(inner, LX + 0.01, 3.1, z, Math.PI / 2, T)); yield; } yield;
  // 오른쪽 벽 위: 에메랄드 실크 판넬(금 액자) + 사이 벽등
  for (const z of [-3.6, -7.6, -11.6]) {
    const g = new THREE.Group(); g.position.set(RX - 0.02, 3.4, z); inner.add(g);
    bx(0.05, 3.0, 1.9, T.gold, -0.025, 0, 0, g); const pn = bx(0.03, 2.8, 1.7, T.silk, -0.05, 0, 0, g); void pn;
    yield;
  } yield;
  for (const z of [-1.7, -5.6, -9.6, -13.6]) { glows.push(...sconce(inner, RX - 0.01, 3.1, z, -Math.PI / 2, T)); yield; } yield;
  // 앞(유리) 안쪽: 대리석 띠 안쪽 면 + 유리 칸마다 와인색 벨벳 커튼(주름) + 위 발란스
  inner.add(bx(2 * W - 1, H - 5.6, 0.1, T.blackStone, 0, (H + 5.6) / 2, -0.62));
  for (let x = -7.5; x <= W - 0.4; x += 3.75) for (const s of [-1, 1]) {
    const xx = x + s * 0.45; if (xx > RX - 0.2 || xx < -7.3) continue;
    for (let k = 0; k < 4; k++) { const c = mk(new THREE.CylinderGeometry(0.07, 0.11, 5.4, 8), T.curtainD); c.position.set(xx + s * (k - 1.5) * 0.12, 2.75, -0.78 - (k % 2) * 0.04); c.rotation.z = -s * (0.02 + k * 0.006); inner.add(c); }
    const tie = mk(new THREE.TorusGeometry(0.2, 0.025, 6, 16), T.gold); tie.position.set(xx, 1.5, -0.8); tie.rotation.x = Math.PI / 2; tie.scale.set(1, 0.55, 1); inner.add(tie);
  } yield;
  inner.add(bx(W + 7.0, 0.5, 0.16, T.curtainD, (W - 7.5) / 2 - 0.2, 5.4, -0.82), bx(W + 7.0, 0.04, 0.18, T.gold, (W - 7.5) / 2 - 0.2, 5.13, -0.82));
  // 입구 안쪽: 호스트 단(대리석 상판·놋쇠 등·예약 장부) + 큰 꽃 장식
  const hx = DX + 2.4, hz = -2.4;
  inner.add(bx(1.3, 1.1, 0.6, T.walnutP, hx, 0.55, hz), bx(1.4, 0.05, 0.7, T.blackStone, hx, 1.12, hz), bx(1.32, 0.03, 0.04, T.brass, hx, 0.95, hz + 0.31));
  cyl(0.015, 0.015, 0.4, T.brass, hx + 0.45, 1.35, hz, inner, 8); { const sh = mk(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 14, 1, true), T.shade); sh.material.side = THREE.DoubleSide; sh.position.set(hx + 0.45, 1.58, hz); inner.add(sh); } yield;
  { const bk = bx(0.36, 0.04, 0.26, M('#5a1a22', { rough: 0.6 }), hx - 0.2, 1.165, hz); bk.rotation.y = 0.15; bx(0.33, 0.006, 0.24, T.linen, hx - 0.2, 1.19, hz).rotation.y = 0.15; }
  glows.push({ x: hx + 0.45, y: 1.55, z: hz, s: 0.6 });
  grandFlowers(inner, DX, -4.6, T, 7);
  // 구석 올리브 나무
  for (const [x, z, sd] of [[RX - 0.8, -1.6, 1], [-7.0, -1.4, 4], [LX + 0.9, KZ + 1.0, 2], [RX - 0.8, KZ + 1.0, 3]]) oliveTree(inner, x, z, T, sd); yield;
  // 테이블·의자·샹들리에
  const seats = [], colliders = [], bells = [];
  for (const [ti, [cx, cz]] of TABLES.entries()) {
    glows.push(...tableSet(inner, cx, cz, T, ti * 31 + 5, ti));
    bells.push({ ti, ...toW(cx + 0.2, cz + 0.22), y: TOP + 0.05 });
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, lx = cx + Math.sin(a) * CH_R, lz = cz + Math.cos(a) * CH_R, ry = Math.atan2(cx - lx, cz - lz);
      diningChair(inner, lx, lz, ry, T, ti % 2 === 1);
      const w = toW(lx, lz); seats.push({ id: `rs:${ti}:${k}`, x: w.x, z: w.z, ry, out: -0.75 });
      colliders.push({ x: w.x, z: w.z, r: 0.32, bench: true });
    }
    const tw = toW(cx, cz); colliders.push({ x: tw.x, z: tw.z, r: 0.9 });
    glows.push(...chandelier(inner, cx, 4.4, cz, 1.0, T));
    yield;
  } yield;
  glows.push(...chandelier(inner, 2.75, 4.5, -8.1, 1.6, T, true));
  for (const [x, z, r] of [[hx, hz, 0.7], [DX, -4.6, 0.4], [RX - 0.8, -1.6, 0.5], [-7.0, -1.4, 0.5], [LX + 0.9, KZ + 1.0, 0.5], [RX - 0.8, KZ + 1.0, 0.5]]) { const w = toW(x, z); colliders.push({ x: w.x, z: w.z, r }); yield; } yield;
  glows.push(...(yield* kitchen(inner, T, LX, RX)));
  return { glows, seats, colliders, bells };
}

// ── 오픈 키친(뒤 벽 전체): 앞 패스 카운터, 뒤 벽 따라 화구·화덕·조리대, 가운데 작업대 ──
const PASS = { z: KZ - 0.35, top: 1.08 }; // 패스 카운터 가운데 z·윗면
function* kitchen(p, T, LX, RX) {
  const glows = [], BZ = -D + 0.45;
  // 벽: 흰 서브웨이 타일(뒤·옆), 위는 짙은 띠
  { const bw = new THREE.Mesh(new THREE.PlaneGeometry(RX - LX, CEIL), T.tile); bw.position.set(0, CEIL / 2, BZ); p.add(bw); }
  for (const [X, ry] of [[LX, Math.PI / 2], [RX, -Math.PI / 2]]) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(KZ - BZ, CEIL), T.tile); sw.rotation.y = ry; sw.position.set(X, CEIL / 2, (KZ + BZ) / 2); p.add(sw); yield; } yield;
  // 키친 입구 위 짙은 호두나무 머리판 + 금 글씨 띠(장식)
  p.add(bx(RX - LX, 1.3, 0.3, T.walnutP, 0, CEIL - 0.65, KZ + 0.05), bx(RX - LX, 0.04, 0.32, T.gold, 0, CEIL - 1.3, KZ + 0.05));
  // 패스 카운터: 호두나무 판넬 몸통 + 흰 대리석 상판 + 금 모서리, 양 끝은 웨이터 통로(막힘은 rect)
  const pw = RX - LX - 1.2;
  p.add(bx(pw, PASS.top - 0.06, 0.7, T.walnut, 0, (PASS.top - 0.06) / 2, PASS.z));
  for (let x = -pw / 2 + 0.9; x < pw / 2 - 0.5; x += 1.8) { p.add(bx(1.4, 0.7, 0.03, T.gold, x, 0.55, PASS.z + 0.36), bx(1.36, 0.66, 0.04, T.darkWood, x, 0.55, PASS.z + 0.365)); yield; } yield;
  p.add(bx(pw + 0.1, 0.06, 0.8, T.whiteMarble, 0, PASS.top - 0.03, PASS.z), bx(pw + 0.12, 0.02, 0.02, T.gold, 0, PASS.top - 0.05, PASS.z + 0.41));
  // 히트램프 갠트리: 기둥 둘 + 가로 봉 + 갓 7개(주황 빛) + 아래 대기 접시
  for (const s of [-1, 1]) { p.add(cyl(0.03, 0.03, 1.0, T.steel, s * (pw / 2 - 0.3), PASS.top + 0.5, PASS.z - 0.1, null, 10)); yield; } yield;
  p.add(bx(pw - 0.5, 0.06, 0.12, T.steel, 0, PASS.top + 0.98, PASS.z - 0.1));
  for (let i = 0; i < 7; i++) { const x = -pw / 2 + 1.4 + i * (pw - 2.8) / 6; const sh = mk(new THREE.CylinderGeometry(0.06, 0.16, 0.16, 16, 1, true), T.steelD); sh.material.side = THREE.DoubleSide; sh.position.set(x, PASS.top + 0.85, PASS.z - 0.1); p.add(sh); p.add(cyl(0.1, 0.1, 0.012, T.heat, x, PASS.top + 0.775, PASS.z - 0.1, null, 16)); glows.push({ x, y: PASS.top + 0.7, z: PASS.z - 0.1, s: 0.9 }); yield; } yield;
  // 뒤 벽 따라 조리 라인(높이 0.92): 왼쪽 화구 6구(불꽃), 가운데 장작 화덕, 오른쪽 조리대(도마·채소)
  const LD = 0.8, lz = BZ + LD / 2 + 0.02;
  p.add(bx(RX - LX - 0.1, 0.88, LD, T.steelD, 0, 0.44, lz), bx(RX - LX - 0.06, 0.04, LD + 0.04, T.steel, 0, 0.9, lz));
  for (let x = LX + 0.8; x < RX - 0.6; x += 1.2) { p.add(bx(0.02, 0.7, 0.02, T.steel, x, 0.45, lz + LD / 2 + 0.005)); yield; } yield; // 문짝 이음
  const burners = [];
  for (let i = 0; i < 6; i++) { const x = LX + 1.1 + (i % 3) * 0.75 + (i >= 3 ? 2.6 : 0), z = lz + (i % 2 ? 0.17 : -0.12);
    p.add(cyl(0.16, 0.16, 0.02, T.iron, x, 0.93, z, null, 16)); for (let k = 0; k < 4; k++) { const g2 = bx(0.3, 0.015, 0.02, T.iron, x, 0.95, z); g2.rotation.y = k * Math.PI / 4; p.add(g2); } yield;
    p.add(cyl(0.07, 0.07, 0.008, T.blueFire, x, 0.945, z, null, 14)); burners.push([x, z]);
    if (i % 2 === 0) { p.add(cyl(0.18, 0.15, 0.22, T.steel, x, 1.07, z, null, 20)); p.add(cyl(0.17, 0.17, 0.01, M('#c9a06a', { rough: 0.3 }), x, 1.17, z, null, 20)); } // 냄비(수프)
    else { p.add(cyl(0.16, 0.12, 0.05, T.iron, x, 0.985, z, null, 20)); const hd = bx(0.32, 0.02, 0.03, T.iron, x + 0.3, 0.99, z); p.add(hd); } // 팬
  } yield;
  // 장작 화덕: 벽돌 돔 + 빛나는 아치 입구 + 연통
  { const ox = 0.6, oz = BZ + 0.9;
    p.add(bx(2.0, 0.95, 1.6, T.brick, ox, 0.475, oz));
    const dome = mk(new THREE.SphereGeometry(0.95, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), T.brick); dome.scale.set(1, 0.85, 0.8); dome.position.set(ox, 0.95, oz); p.add(dome);
    const mouth = new THREE.Shape(); mouth.moveTo(-0.35, 0); mouth.lineTo(0.35, 0); mouth.absarc(0, 0, 0.35, 0, Math.PI, false);
    const mo = mk(new THREE.ShapeGeometry(mouth, 16), T.fire); mo.position.set(ox, 0.97, oz + 0.77); p.add(mo);
    const arch = mk(new THREE.TorusGeometry(0.4, 0.06, 6, 20, Math.PI), T.blackStone); yield; arch.position.set(ox, 0.97, oz + 0.76); p.add(arch);
    p.add(cyl(0.18, 0.22, CEIL - 1.6, T.steelD, ox, 1.6 + (CEIL - 1.6) / 2, oz - 0.2, null, 16));
    glows.push({ x: ox, y: 1.1, z: oz + 0.85, s: 1.6 }, { x: ox, y: 1.05, z: oz + 0.6, s: 1.1 });
    for (let i = 0; i < 6; i++) { const lg = cyl(0.06, 0.06, 0.5, M('#5b3a22', { rough: 0.9 }), ox + 1.25, 0.08 + Math.floor(i / 3) * 0.12, oz + 0.5 + (i % 3) * 0.13, null, 8); lg.rotation.x = Math.PI / 2; p.add(lg); yield; } yield; } yield;
  // 오른쪽 조리대 위 도마·칼·채소
  for (const x of [5.0, 8.2, 11.4]) { p.add(bx(0.6, 0.035, 0.4, T.board, x, 0.94, lz + 0.05)); const kn = bx(0.24, 0.006, 0.035, T.silver, x + 0.1, 0.962, lz + 0.05); kn.rotation.y = 0.4; p.add(kn);
    for (let k = 0; k < 4; k++) { const v = sph(0.035, [M('#d23b2a', { rough: 0.4 }), M('#e9a23b', { rough: 0.5 }), T.leaf, M('#f1e6c8', { rough: 0.6 })][k], x - 0.2 + k * 0.09, 0.98, lz - 0.15, null, 8, 6); p.add(v); } yield; } yield;
  // 후드: 라인 전체 위 스테인리스(앞이 비스듬)
  p.add(bx(RX - LX - 0.3, 0.7, 1.1, T.steel, 0, 2.75, BZ + 0.55));
  { const sl = bx(RX - LX - 0.3, 0.05, 0.5, T.steel, 0, 2.3, BZ + 1.05); sl.rotation.x = -0.6; p.add(sl); }
  for (let x = LX + 1; x < RX - 0.5; x += 2.2) { p.add(cyl(0.05, 0.05, 0.01, T.coolBulb, x, 2.39, BZ + 0.75, null, 12)); glows.push({ x, y: 2.3, z: BZ + 0.8, s: 0.6 }); yield; } yield;
  // 걸어 둔 구리 냄비 봉 + 선반의 접시 더미
  p.add(bx(5.5, 0.03, 0.03, T.steel, -7.0, 2.05, BZ + 0.2));
  for (let i = 0; i < 6; i++) { const x = -9.4 + i * 0.95; p.add(cyl(0.004, 0.004, 0.18, T.steel, x, 1.95, BZ + 0.2, null, 4)); const pot = cyl(0.13 - (i % 3) * 0.02, 0.11 - (i % 3) * 0.02, 0.1, T.copper, x, 1.78, BZ + 0.2, null, 16); pot.rotation.x = Math.PI / 2; p.add(pot); yield; } yield;
  p.add(bx(5.5, 0.04, 0.38, T.steel, 8.2, 1.9, BZ + 0.2));
  for (let i = 0; i < 9; i++) for (let k = 0; k < 6; k++) p.add(cyl(0.12, 0.1, 0.012, T.porcelain, 6.0 + i * 0.56, 1.93 + k * 0.016, BZ + 0.2, null, 16)); yield;
  // 가운데 스테인리스 작업대(아래 선반) + 볼·쟁반
  const iz = (KZ + BZ) / 2 + 0.2;
  for (const x0 of [-5.5, 4.0]) { p.add(bx(3.6, 0.04, 0.9, T.steel, x0, 0.9, iz), bx(3.4, 0.03, 0.8, T.steelD, x0, 0.25, iz)); for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(cyl(0.025, 0.025, 0.9, T.steel, x0 + sx * 1.72, 0.45, iz + sz * 0.4, null, 8));
    for (let k = 0; k < 3; k++) p.add(lathe([[0, 0], [0.1, 0.0], [0.17, 0.09], [0.175, 0.1]], T.steel, x0 - 1.1 + k * 1.1, 0.92, iz + 0.1, null, 16)); yield; } yield;
  // 키친 천장 등(시원한 흰 빛)
  for (let x = -10.5; x <= 10.5; x += 3.5) { p.add(cyl(0.008, 0.008, 1.2, T.iron, x, CEIL - 0.6, iz, null, 4)); const sh = mk(new THREE.CylinderGeometry(0.08, 0.22, 0.2, 16, 1, true), T.iron); sh.material.side = THREE.DoubleSide; sh.position.set(x, CEIL - 1.25, iz); p.add(sh); p.add(sph(0.06, T.coolBulb, x, CEIL - 1.32, iz, null, 10, 8)); glows.push({ x, y: CEIL - 1.36, z: iz, s: 0.8 }); yield; }
  return glows;
}
const CHEF_SPOTS = (() => { // 요리사가 서는 자리(local)와 바라보는 쪽·포즈
  const BZ = -D + 0.45, lz = BZ + 1.25, iz = (KZ + BZ) / 2 + 0.2;
  return {
    burnL: { x: -12.2, z: lz, ry: Math.PI, pose: 'cook' }, burnR: { x: -9.6, z: lz, ry: Math.PI, pose: 'cook' }, burnM: { x: -7.0, z: lz, ry: Math.PI, pose: 'cook' },
    oven: { x: 0.6, z: BZ + 2.15, ry: Math.PI, pose: 'cook' }, prep1: { x: 5.0, z: lz, ry: Math.PI, pose: 'chop' }, prep2: { x: 8.2, z: lz, ry: Math.PI, pose: 'chop' }, prep3: { x: 11.4, z: lz, ry: Math.PI, pose: 'chop' },
    isl1: { x: -5.5, z: iz - 0.8, ry: 0, pose: 'chop' }, isl2: { x: 4.0, z: iz - 0.8, ry: 0, pose: 'chop' },
    passL: { x: -5.0, z: PASS.z - 0.75, ry: 0, pose: 'deal' }, passR: { x: 4.5, z: PASS.z - 0.75, ry: 0, pose: 'deal' },
  };
})();
const CHEF_ROUTES = [['burnL', 'burnR', 'passL', 'burnM', 'isl1', 'burnL'], ['oven', 'isl2', 'passR', 'oven', 'prep1', 'passL'], ['prep2', 'prep3', 'isl2', 'passR', 'prep1', 'prep2']];

// ── 직원(요리사 3·웨이터): room 안의 살아 있는 아바타 ──
function dressChef(av, T) {
  const W0 = M('#ffffff', { rough: 0.8 }), b = av.folk.body, hd = av.head;
  const band = cyl(0.205, 0.2, 0.08, W0, 0, 0.17, -0.01, hd, 24); void band;
  const tall = cyl(0.2, 0.205, 0.2, W0, 0, 0.3, -0.02, hd, 24); void tall;
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; sph(0.085, W0, Math.cos(a) * 0.12, 0.42, -0.02 + Math.sin(a) * 0.12, hd, 10, 8); }
  sph(0.12, W0, 0, 0.44, -0.02, hd, 12, 8);
  const ap = bx(0.27, 0.42, 0.015, W0, 0, 0.02, 0.14, b); ap.rotation.x = -0.05; // 긴 앞치마
  for (const s of [-1, 1]) sph(0.012, T.iron, s * 0.05, 0.3, 0.135, b, 6, 5);
}
function dressWaiter(av, T) {
  const b = av.folk.body, blk = M('#111114', { rough: 0.5 });
  const bow = new THREE.Group(); bow.position.set(0, 0.47, 0.13); b.add(bow);
  for (const s of [-1, 1]) { const w = mk(new THREE.ConeGeometry(0.028, 0.05, 4), blk); w.rotation.z = s * Math.PI / 2; w.position.x = s * 0.024; bow.add(w); }
  sph(0.012, blk, 0, 0, 0.004, bow, 6, 5);
  const apron = bx(0.3, 0.36, 0.012, blk, 0, -0.18, 0.13, b); apron.rotation.x = 0.04; // 허리 아래 긴 검정 앞치마(비스트로)
  const tray = new THREE.Group(); tray.visible = false; av.g.add(tray);
  cyl(0.24, 0.24, 0.012, T.silver, 0, 0, 0, tray, 28);
  lathe([[0, 0], [0.17, 0], [0.165, 0.05], [0.12, 0.11], [0.05, 0.135], [0, 0.14]], T.silver, 0, 0.006, 0, tray, 20); sph(0.016, T.silver, 0, 0.155, 0, tray, 8, 6);
  tray.position.set(0, 1.05, 0.38);
  return tray;
}

// ── 요리(접시 + 음식 조각): bite(n) 이면 조각이 줄어든다. food 묶음이 먹는 동안 손으로 간다 ──
export const DISHES = [
  { k: 'steak', n: '안심 스테이크', e: 'Beef Tenderloin', p: 68000, d: '드라이 에이징 한우 안심, 트러플 감자 퓌레·레드 와인 소스' },
  { k: 'pasta', n: '트러플 파스타', e: 'Truffle Tagliatelle', p: 32000, d: '생면 탈리아텔레, 파르미지아노·블랙 트러플' },
  { k: 'risotto', n: '포르치니 리소토', e: 'Porcini Risotto', p: 29000, d: '카르나롤리 쌀, 포르치니 버섯·버터' },
  { k: 'salmon', n: '연어 스테이크', e: 'Seared Salmon', p: 38000, d: '노르웨이 연어, 아스파라거스·레몬 뵈르 블랑' },
  { k: 'lobster', n: '랍스터 테르미도르', e: 'Lobster Thermidor', p: 89000, d: '반으로 가른 랍스터, 그뤼에르 치즈 그라탱' },
  { k: 'salad', n: '부라타 샐러드', e: 'Burrata Salad', p: 24000, d: '부라타 치즈, 에어룸 토마토·바질 오일' },
  { k: 'soup', n: '랍스터 비스크', e: 'Lobster Bisque', p: 19000, d: '진한 랍스터 크림 수프, 코냑 한 방울' },
  { k: 'tiramisu', n: '티라미수', e: 'Tiramisu', p: 16000, d: '마스카포네·에스프레소, 코코아 가루' },
];
const DK = new Map(DISHES.map((d) => [d.k, d]));
const BITES = 5, MAXN = 4;
const FM = new Map(); const FS = (c, r = 0.6, o = {}) => { const key = c + r + (o.metal || 0); if (!FM.has(key)) FM.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: o.metal || 0 })); return FM.get(key); };
const fsph = (r, c, x, y, z, s, p, rough) => { const o = mk(new THREE.SphereGeometry(r, 12, 8), FS(c, rough)); o.position.set(x, y, z); if (s) o.scale.set(...s); p.add(o); return o; };
const fbox = (w, hh, d, c, x, y, z, p, ry = 0, rough) => { const o = mk(boxGeo(w, hh, d), FS(c, rough)); o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o; };
function makeDish(k, T) {
  const g = new THREE.Group(), food = new THREE.Group(); g.add(food);
  const r = rng(k.length * 13 + k.charCodeAt(0));
  const bowl = k === 'soup' || k === 'risotto' || k === 'pasta';
  if (bowl) { lathe([[0, 0], [0.05, 0], [0.07, 0.01], [0.13, 0.05], [0.15, 0.055], [0.14, 0.05], [0.06, 0.02], [0, 0.02]], T.porcelain, 0, 0, 0, g, 28); }
  else { lathe([[0, 0], [0.1, 0], [0.135, 0.012], [0.145, 0.018], [0.14, 0.02], [0, 0.012]], T.porcelain, 0, 0, 0, g, 32); const rim = mk(new THREE.TorusGeometry(0.138, 0.002, 4, 40), T.gold); rim.rotation.x = Math.PI / 2; rim.position.y = 0.018; g.add(rim); }
  const pieces = [];
  const add = (o) => { pieces.push(o); return o; };
  if (k === 'steak') {
    for (let i = 0; i < 5; i++) { const s = fbox(0.034, 0.045, 0.085, '#5a2a1a', -0.05 + i * 0.036, 0.04, -0.01, food, 0.12, 0.7); s.rotation.z = -0.18; add(s); const pk = fbox(0.028, 0.035, 0.07, '#b54a4a', 0, 0, 0.0, s, 0, 0.5); pk.position.set(0.006, 0, 0); }
    for (let i = 0; i < 3; i++) add(fsph(0.026, '#f1e3b5', 0.05 - i * 0.045, 0.028, 0.055, [1, 0.6, 1], food, 0.4));
    for (let i = 0; i < 6; i++) { const d = fsph(0.012, '#4a0d12', -0.08 + i * 0.03, 0.019, -0.07 + (i % 2) * 0.01, [1, 0.25, 1], g, 0.2); void d; }
  } else if (k === 'pasta') {
    const nest = fsph(0.085, '#e8c77a', 0, 0.04, 0, [1, 0.45, 1], food, 0.6); add(nest);
    for (let i = 0; i < 10; i++) { const a = r() * 6.28, rr = r() * 0.07; const t = mk(new THREE.TorusGeometry(0.03, 0.006, 5, 12), FS('#efd08a', 0.5)); t.position.set(Math.cos(a) * rr, 0.06 + r() * 0.02, Math.sin(a) * rr); t.rotation.set(r() * 3, r() * 3, 0); food.add(t); add(t); }
    for (let i = 0; i < 8; i++) add(fsph(0.01, '#1a1612', (r() - 0.5) * 0.1, 0.085, (r() - 0.5) * 0.1, [1, 0.3, 1], food, 0.5));
  } else if (k === 'risotto') {
    for (let i = 0; i < 5; i++) add(fsph(0.06, '#efe2bc', (i % 3 - 1) * 0.04, 0.035, (Math.floor(i / 3) - 0.4) * 0.05, [1, 0.35, 1], food, 0.7));
    for (let i = 0; i < 5; i++) add(fsph(0.018, '#8a5a32', (r() - 0.5) * 0.12, 0.055, (r() - 0.5) * 0.12, [1.4, 0.5, 1], food, 0.5));
    add(fsph(0.012, '#3f7a30', 0.01, 0.07, 0.0, [1.6, 0.3, 1], food));
  } else if (k === 'salmon') {
    for (let i = 0; i < 3; i++) { const s = fbox(0.05, 0.04, 0.09, '#f08a5d', -0.045 + i * 0.05, 0.035, 0, food, 0, 0.5); add(s); fbox(0.05, 0.008, 0.09, '#5b3424', 0, 0.022, 0, s, 0, 0.4); }
    for (let i = 0; i < 5; i++) { const a = fbox(0.012, 0.012, 0.12, '#4f8a3a', -0.06 + i * 0.03, 0.02, 0.06, food, 0.4); a.rotation.y = 1.4; add(a); }
    add(fsph(0.03, '#f4e05a', 0.09, 0.03, -0.05, [1, 0.5, 1], food, 0.3));
  } else if (k === 'lobster') {
    for (let s of [-1, 1]) { const sh = fsph(0.05, '#d1381f', s * 0.035, 0.035, 0, [0.7, 0.5, 1.9], food, 0.45); add(sh); add(fsph(0.04, '#f0c070', s * 0.035, 0.05, 0, [0.6, 0.35, 1.7], food, 0.6)); }
    for (let s of [-1, 1]) add(fsph(0.03, '#c8321a', s * 0.07, 0.03, -0.1, [1, 0.6, 1.4], food, 0.45));
    add(fsph(0.025, '#f4e05a', 0.08, 0.025, 0.08, [1, 0.5, 1], food, 0.3));
  } else if (k === 'salad') {
    const bur = fsph(0.045, '#fbf8f0', 0, 0.045, 0, [1, 0.8, 1], food, 0.5); add(bur);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; add(fsph(0.024, i % 3 ? '#d23b2a' : '#e9a23b', Math.cos(a) * 0.085, 0.03, Math.sin(a) * 0.085, null, food, 0.3)); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.3; add(fsph(0.02, '#3f8a30', Math.cos(a) * 0.05, 0.075, Math.sin(a) * 0.05, [1.6, 0.25, 1], food, 0.6)); }
  } else if (k === 'soup') {
    const s = cyl(0.125, 0.125, 0.004, FS('#d9733a', 0.25), 0, 0.045, 0, food, 28); add(s); s.userData.soup = true;
    add(fsph(0.02, '#fbf3df', 0.02, 0.05, 0.01, [1.6, 0.2, 1], food, 0.3)); add(fsph(0.012, '#3f7a30', -0.03, 0.052, -0.02, [1.4, 0.3, 1], food));
  } else if (k === 'tiramisu') {
    for (let i = 0; i < 4; i++) { const sl = new THREE.Group(); sl.position.set(-0.045 + i * 0.03, 0, 0); food.add(sl); add(sl);
      fbox(0.03, 0.02, 0.09, '#6b4428', 0, 0.022, 0, sl, 0, 0.8); fbox(0.03, 0.022, 0.09, '#f4ead6', 0, 0.043, 0, sl, 0, 0.6); fbox(0.03, 0.016, 0.09, '#6b4428', 0, 0.062, 0, sl, 0, 0.8); fbox(0.03, 0.02, 0.09, '#f4ead6', 0, 0.08, 0, sl, 0, 0.6); fbox(0.031, 0.004, 0.091, '#4a2c18', 0, 0.092, 0, sl, 0, 0.9); }
    add(fsph(0.014, '#a3122a', 0.07, 0.03, 0.06, null, food, 0.3));
  }
  const n0 = pieces.length;
  food.userData.bite = (n) => {
    const left = 1 - n / BITES;
    if (k === 'soup') { const s = pieces[0]; s.position.y = 0.012 + 0.033 * left; s.scale.setScalar(0.7 + 0.3 * left); s.visible = left > 0; for (let i = 1; i < n0; i++) pieces[i].visible = left > 0.5; return; }
    const keep = Math.ceil(n0 * left); pieces.forEach((p, i) => { p.visible = i < keep; });
  };
  g.userData.food = food; g.userData.home = new THREE.Vector3();
  return g;
}

function glowPoints(list, size, opacity) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(list.length * 3);
  list.forEach((q, i) => { pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ map: glowTex, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true });
  const p = new THREE.Points(g, m); p.renderOrder = 5; return p;
}

// ── 웨이터 길: 대기 자리 → 뒤 통로 → 테이블 사이 세로 통로 → 테이블 대각선 자리 ──
const STATION = { x: 13.3, z: -15.2 }, LANE = -13.9, WSPD = 1.3;
const COOK = 0; // 주문하면 바로: 웨이터가 주문을 받고 돌아가자마자 패스에서 요리를 들고 옴
function wRoute(ti) {
  const [cx, cz] = TABLES[ti], sx = cx < 10 ? 1 : -1, ax = cx + sx * 4.125, stand = { x: cx + sx * 1.15, z: cz - 1.15 };
  const pts = [STATION, { x: STATION.x, z: LANE }, { x: ax, z: LANE }, { x: ax, z: stand.z }, stand];
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return { pts, len, face: Math.atan2(cx - stand.x, cz - stand.z) };
}
const ROUTES = TABLES.map((_, i) => wRoute(i));
function along(pts, d) { // 꺾은선 위 거리 d 의 자리·방향
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b.x - a.x, b.z - a.z); if (d <= L || i === pts.length - 1) { const f = L ? Math.min(1, d / L) : 1; return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, ry: Math.atan2(b.x - a.x, b.z - a.z) }; } d -= L; }
  return { ...pts[pts.length - 1], ry: 0 };
}
// 키친 안 길(작업대를 돌아서): 뒤 줄 z -19.6 / 앞 줄 z -17.4, 작업대 사이 틈으로 넘어감
function kPath(A, B) {
  const lane = (p) => (p.z > -18.6 ? -17.4 : -19.6), la = lane(A), lb = lane(B), pts = [A, { x: A.x, z: la }];
  if (la !== lb) { const m = (A.x + B.x) / 2, gx = [-9.6, -0.9, 9.0].reduce((q, g) => (Math.abs(g - m) < Math.abs(q - m) ? g : q)); pts.push({ x: gx, z: la }, { x: gx, z: lb }); }
  pts.push({ x: B.x, z: lb }, B); return pts;
}

export function* buildRestaurant(statics, scene) {
  const T = mats();
  const ext = new THREE.Group(); ext.position.set(RS.x, 0, RS.Z0); statics.add(ext);
  const ex = yield* exterior(ext, T);
  const room = new THREE.Group(); room.position.set(RS.x, 0, RS.Z0); room.name = 'restaurant'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = yield* interior(inner, T);
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat);
  const glow = glowPoints(inn.glows, 0.5, 0.75); room.add(glow);
  const outGlow = glowPoints(ex.glows, 1.4, 0.6); room.add(outGlow); yield;
  // 실제 빛(가까울 때만, 품질 예산 안에서): 홀 주황 둘 + 키친 흰 빛 하나. 장면에 두고 세기만 바꾼다(개수가 바뀌면 셰이더 재컴파일)
  const lights = [[-1.5, -6.5, '#ff9c4a'], [8, -11, '#ff9c4a'], [0, -18.6, '#fff1dc']].map(([x, z, c]) => ({ x: RS.x + x, y: 4.2, z: RS.Z0 + z, c })); // lightpool.js 후보
  // 요리사 3 + 웨이터
  const chefs = []; for (let i = 0; i < 3; i++) { const a = makeAvatar({ seed: 'rs-chef' + i, look: { hs: i === 1 ? 1 : 0, hc: 4, top: 3, tc: 5, bot: 3, bc: 7, bd: i === 2 ? 2 : 0, ow: 0, ew: 0 } }); dressChef(a, T); room.add(a.g); chefs.push(a); yield; }
  const waiter = makeAvatar({ seed: 'rs-waiter', look: { hs: 3, hc: 4, top: 3, tc: 5, bot: 3, bc: 7, bd: 0, ow: 5, oc: 7, ew: 0 } }); yield;
  const wTray = dressWaiter(waiter, T); room.add(waiter.g); waiter.g.position.set(STATION.x, 0, STATION.z);

  const out = { seats: inn.seats, colliders: [...inn.colliders, ...ex.posts.map((p) => { const w = toW(p.x, p.z); return { x: w.x, z: w.z, r: p.r ?? 0.12 }; })], rects: [], labels: [], rooms: [room] };
  // 벽: 앞(문 자리 비움)·옆 + 키친 전체(직원 공간)
  out.rects.push(rectW(-W - 0.1, DX - DWH, -0.42, 0.25), rectW(DX + DWH, W + 0.1, -0.42, 0.25), rectW(-W - 0.1, -W + 0.5, -D - 0.1, 0), rectW(W - 0.5, W + 0.1, -D - 0.1, 0), rectW(-W, W, -D - 0.1, KZ + 0.05)); yield;
  { const w = toW(0, -D / 2 - 2); out.labels.push({ n: '레스토랑', x: w.x, z: w.z }); }
  out.clampWalk = (P) => {
    const L = toL(P.x, P.z);
    if (L.lz >= 1.6 || Math.abs(L.lx) > W + 0.6) return false;
    let { lx, lz } = L; const inDoor = Math.abs(lx - DX) < DWH - 0.3;
    if (lz < 0.3) {
      if (inDoor || lz < -0.6) { lx = Math.max(-(W - 0.85), Math.min(W - 0.85, lx)); lz = Math.max(KZ + 0.35, Math.min(lz, inDoor ? 0.3 : -0.9)); }
      else lz = 0.3;
    }
    const w = toW(lx, lz); P.x = w.x; P.z = w.z; return true;
  }; yield;
  out.inside = (x, z) => { const L = toL(x, z); return L.lz < -0.6 && L.lz > -D && Math.abs(L.lx) < W; };
  out.camBox = (x, z) => out.inside(x, z) ? { ...rectW(-(W - 0.65), W - 0.65, -(D - 0.6), -0.8), ceil: CEIL - 0.5 } : null;
  let near = true, ft = 0;
  const BOX = rectW(-W, W, -D, 0);
  out.showNear = (cx, cz) => { const d = Math.hypot(cx - RS.x, cz - (RS.Z0 - D / 2)); near = d < 45; room.visible = roomSeen(BOX, cx, cz, d < (Q.view ? Math.min(Q.view, 100) : 160), 50); };
  // 요리사: Date.now() 9초 걸음마다 다음 자리로(걸어가서 젓기·썰기·접시 올리기)
  const SPOT = CHEF_SPOTS;
  function chefTick(dt, now) {
    chefs.forEach((c, i) => {
      const R = CHEF_ROUTES[i], step = 9000, tt = now + i * 3100, k = Math.floor(tt / step), f = (tt % step) / 1000;
      const A = SPOT[R[(k + R.length - 1) % R.length]], B = SPOT[R[k % R.length]];
      const pts = kPath(A, B); let len = 0; for (let j = 1; j < pts.length; j++) len += Math.hypot(pts[j].x - pts[j - 1].x, pts[j].z - pts[j - 1].z);
      const wt = Math.min(4.5, len / 1.4);
      if (f < wt && len > 0.05) { const q = along(pts, (f / wt) * len); c.g.position.set(q.x, 0, q.z); c.g.rotation.y = q.ry; c.update(dt, { moving: true, pose: null }); }
      else { c.g.position.set(B.x, 0, B.z); c.g.rotation.y = B.ry; c.update(dt, { moving: false, pose: B.pose }); }
    });
  }
  // 웨이터·주문: start() 전에는 대기 자리에 서 있기만
  out.eating = () => false; yield; out.canEat = () => false; out.click = () => false; out.hint = () => ''; out.onSit = () => {}; out.onMessage = () => {};
  out.waiterHead = (o) => waiter.head.getWorldPosition(o); out.waiterShown = () => room.visible;
  let live = null;
  out.update = (dt) => {
    ft += dt; const n = NOW.night;
    ex.halo.material.opacity = 0.35 + 0.45 * n;
    outGlow.material.opacity = 0.25 + 0.6 * n; glow.material.opacity = 0.55 + 0.35 * n + Math.sin(ft * 9) * 0.03 + Math.sin(ft * 23) * 0.02;
    lights.forEach((l, i) => offer('rs:' + i, l.x, l.y, l.z, l.c, near ? (14 + 10 * n) * (1 + Math.sin(ft * 7 + l.x) * 0.03) : 0, 18, 1.6, 3));
    const now = Date.now();
    if (near) chefTick(dt, now);
    if (live) live(dt, now, near); else if (near) waiter.update(dt, { moving: false, pose: null });
  }; yield;
  out.start = (ctx) => { live = dining(out, ctx, { T, room, waiter, wTray, bells: inn.bells }); };
  return out;
}

// ── 주문·서빙·식사(자리 주인이 상태를 갖고 P2P 'rsv' 로 보냄, 웨이터는 모두가 같은 상태로 똑같이 계산) ──
let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement('style');
  s.textContent = `#wpanel .rs-menu{background:#fbf7ee;border:2px solid #b8933f;outline:1px solid #b8933f;outline-offset:-8px;padding:30px 34px 24px;width:min(560px,92vw);max-height:86vh;overflow:auto;font-family:Georgia,'Asta Sans',serif;color:#2a1f16;border-radius:6px;box-shadow:0 20px 60px rgba(0,0,0,.45)}
#wpanel .rs-menu h2{margin:0;text-align:center;font:italic 700 30px Georgia,serif;letter-spacing:.06em;color:#3a2a1a}
#wpanel .rs-menu .rs-sub{text-align:center;font:600 11px Inter,sans-serif;letter-spacing:.3em;color:#a0823e;margin:4px 0 18px}
#wpanel .rs-row{display:flex;gap:12px;align-items:flex-start;padding:7px 6px;border-top:1px solid #e6dcc6;cursor:pointer}
#wpanel .rs-row:hover{background:#f3ecdc}
#wpanel .rs-row .rs-no{font:700 14px Inter,sans-serif;width:22px;height:22px;border:1px solid #b8933f;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#8a6d2c;flex:none;margin-top:1px}
#wpanel .rs-row .rs-t{flex:1}
#wpanel .rs-row b{font-size:16px}
#wpanel .rs-row i{font-size:12px;color:#8a7a64;margin-left:6px}
#wpanel .rs-row .rs-d{font:400 12px 'Asta Sans',sans-serif;color:#6c5e4c;margin-top:2px}
#wpanel .rs-row .rs-p{font:600 14px Georgia,serif;color:#3a2a1a;white-space:nowrap}
#wpanel .rs-row .rs-q{font:700 13px Inter,sans-serif;color:#fff;background:#8a1a26;border-radius:10px;padding:1px 7px;margin-left:6px}
#wpanel .rs-foot{display:flex;justify-content:space-between;align-items:center;margin-top:14px;border-top:2px solid #b8933f;padding-top:12px;font:600 14px Inter,sans-serif}
#wpanel .rs-foot button{background:#2a1f16;color:#f5e7c4;border:0;border-radius:4px;padding:9px 18px;font:700 13px Inter,sans-serif;letter-spacing:.08em;cursor:pointer}
#wpanel .rs-foot button:disabled{opacity:.35;cursor:default}
#wpanel .rs-keys{text-align:center;font:500 11px Inter,sans-serif;color:#9a8a72;margin-top:10px}
#rsWait{position:fixed;left:50%;top:64px;transform:translateX(-50%);background:rgba(28,20,14,.82);color:#f5e7c4;border:1px solid #b8933f;border-radius:20px;padding:6px 16px;font:600 13px Inter,'Asta Sans',sans-serif;z-index:30;pointer-events:none}
#rsWait.hide{display:none}`;
  document.head.appendChild(s);
}
const SEAT_RE = /^rs:(\d):(\d)$/;
const seatOf = (id) => { const m = SEAT_RE.exec(id || ''); return m ? { ti: +m[1], k: +m[2] } : null; };
function dining(out, ctx, { T, room, waiter, wTray, bells }) {
  const { net, me, P, aimRay, handPos, sound, bubble, panel, controls, toast, mobile } = ctx;
  css();
  const chip = document.createElement('div'); chip.id = 'rsWait'; chip.className = 'hide'; document.body.appendChild(chip);
  let st = null; // 내 자리 상태 { s, c, x, a, it, b, e, l }
  const remote = new Map(); // uid → { st, seen }
  const send = () => net.broadcast(st ? { t: 'rsv', ...st } : { t: 'rsv', s: null });
  const valid = (m) => {
    const so = seatOf(m.s); if (!so || so.ti >= TABLES.length || so.k > 3) return null;
    const it = Array.isArray(m.it) ? m.it.filter((k) => DK.has(k)).slice(0, MAXN) : [];
    const num = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
    return { s: m.s, c: num(m.c), x: num(m.x), a: num(m.a), it, b: it.map((_, i) => Math.max(0, Math.min(BITES, ((m.b || [])[i] | 0)))), e: Number.isInteger(m.e) && m.e < it.length ? m.e : -1, l: num(m.l) };
  };
  function onMessage(uid, m) {
    if (m.t !== 'rsv') return;
    if (!m.s) { remote.delete(uid); return; }
    const v = valid(m); if (!v) return;
    const old = remote.get(uid)?.st;
    if (v.c && (!old || old.c !== v.c) && Date.now() - v.c < 5000) { const bl = bells[seatOf(v.s).ti]; sound.bell?.(bl.x, bl.y, bl.z); }
    remote.set(uid, { st: v, seen: 0 });
  }
  // 웨이터 일정: 모든 자리 상태의 '받으러 가기'(벨)·'가져다주기'(주문 + 5분) 일을 시각 순으로 하나씩
  function schedule(now) {
    const all = []; if (st) all.push([me.uid, st]); for (const [u, r] of remote) all.push([u, r.st]);
    const tasks = [];
    for (const [u, s] of all) {
      const ti = seatOf(s.s).ti;
      if (s.c && now - s.c < 20 * 60000) tasks.push({ u, ti, kind: 'take', t: s.c, until: Math.min(s.a > s.c ? s.a : Infinity, s.x > s.c ? s.x : Infinity) });
      if (s.a && s.a + COOK > now - 10 * 60000) tasks.push({ u, ti, kind: 'serve', t: s.a + COOK });
    }
    tasks.sort((a, b) => a.t - b.t || (a.u < b.u ? -1 : 1));
    let free = -Infinity; const segs = [], times = new Map();
    for (const k of tasks) {
      const R = ROUTES[k.ti], dur = (R.len / WSPD) * 1000, start = Math.max(k.t, free), arrive = start + dur;
      const leave = k.kind === 'take' ? Math.max(arrive + 1500, Math.min(k.until, arrive + 45000)) : arrive + 2500;
      const back = leave + dur; free = back;
      segs.push({ ...k, R, start, arrive, leave, back, dur });
      const tm = times.get(k.u) || {}; tm[k.kind] = arrive; times.set(k.u, tm);
    }
    return { segs, times };
  }
  function waiterAt(segs, now) {
    for (const s of segs) {
      if (now < s.start || now >= s.back) continue;
      if (now < s.arrive) { const q = along(s.R.pts, ((now - s.start) / s.dur) * s.R.len); return { ...q, moving: true, tray: s.kind === 'serve' }; }
      if (now < s.leave) { const q = s.R.pts[s.R.pts.length - 1]; return { x: q.x, z: q.z, ry: s.R.face, moving: false, tray: s.kind === 'serve' && now < s.arrive + 1200, at: s }; }
      const back = [...s.R.pts].reverse(); const q = along(back, ((now - s.leave) / s.dur) * s.R.len); return { ...q, moving: true, tray: false };
    }
    return { x: STATION.x, z: STATION.z, ry: -Math.PI / 2 - 0.4, moving: false, tray: false };
  }

  // ── 메뉴 창 ──
  let menuFor = 0, cart = [], menuEl = null;
  function paintMenu() {
    if (!menuEl) return;
    const cnt = new Map(); for (const k of cart) cnt.set(k, (cnt.get(k) || 0) + 1);
    menuEl.querySelectorAll('.rs-row').forEach((r) => { const k = r.dataset.k, q = r.querySelector('.rs-q'); q.textContent = cnt.get(k) ? '×' + cnt.get(k) : ''; q.style.display = cnt.get(k) ? '' : 'none'; });
    const tot = cart.reduce((s, k) => s + DK.get(k).p, 0);
    menuEl.querySelector('.rs-tot').textContent = cart.length ? `${cart.length}개 · ₩${tot.toLocaleString()}` : '번호를 눌러 담아 주세요';
    menuEl.querySelector('.rs-go').disabled = !cart.length;
  }
  function addItem(k) { if (cart.length >= MAXN) { toast?.('한 번에 4가지까지 주문할 수 있어요'); return; } cart.push(k); sound.tap?.(P.x, 1.0, P.z, 0.5); paintMenu(); }
  function placeOrder() {
    if (!cart.length || !st) return;
    st.a = Date.now(); st.it = cart.slice(); st.b = st.it.map(() => 0); st.e = -1; st.x = 0; cart = [];
    send(); const done = menuEl; menuEl = null; if (done) panel.close();
    bubble?.('rs-waiter', `알겠습니다. ${COOK >= 60000 ? Math.round(COOK / 60000) + '분' : '잠시'} 뒤에 가져다 드릴게요`);
  }
  function openMenu() {
    cart = [];
    const rows = DISHES.map((d, i) => h('div', { class: 'rs-row', 'data-k': d.k, onclick: () => addItem(d.k) }, h('div', { class: 'rs-no' }, String(i + 1)), h('div', { class: 'rs-t' }, h('b', {}, d.n), h('i', {}, d.e), h('div', { class: 'rs-d' }, d.d)), h('span', { class: 'rs-q' }), h('div', { class: 'rs-p' }, '₩' + d.p.toLocaleString())));
    const go = h('button', { class: 'rs-go', onclick: () => placeOrder() }, 'ORDER');
    menuEl = h('div', { class: 'rs-menu' }, h('h2', {}, 'Fancy Life'), h('div', { class: 'rs-sub' }, 'MENU'), ...rows, h('div', { class: 'rs-foot' }, h('span', { class: 'rs-tot' }), go), h('div', { class: 'rs-keys' }, mobile ? '눌러서 담기 · ORDER' : '1–8 담기 · Backspace 빼기 · Enter 주문 · Esc 닫기'));
    paintMenu();
    panel.open(menuEl, () => { if (menuEl) { menuEl = null; if (st && !st.a) { st.x = Date.now(); send(); bubble?.('rs-waiter', '천천히 보시고 다시 불러 주세요'); } } });
  }
  addEventListener('keydown', (e) => {
    if (!menuEl || !panel.isOpen) return;
    const n = +e.key;
    if (n >= 1 && n <= DISHES.length) addItem(DISHES[n - 1].k);
    else if (e.key === 'Backspace') { cart.pop(); paintMenu(); }
    else if (e.key === 'Enter') placeOrder();
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);

  // ── 벨 ──
  const v = new THREE.Vector3();
  function bellTarget() {
    const so = P.sit && seatOf(P.sit); if (!so || !st || st.s !== P.sit) return null;
    const bl = bells[so.ti], ray = aimRay(); v.set(bl.x, bl.y, bl.z).sub(ray.origin); const L = v.length(); if (L > 2.6) return null;
    return Math.acos(Math.min(1, v.dot(ray.direction) / L)) < 0.3 ? bl : null;
  }
  function ring() {
    const bl = bellTarget(); if (!bl) return false;
    sound.bell?.(bl.x, bl.y, bl.z);
    const now = Date.now();
    if (st.a && (now < st.a + COOK || st.b.some((n) => n < BITES))) { if (now < st.a + COOK) toast?.('요리를 준비하고 있어요'); else toast?.('남은 요리를 다 드시면 더 주문할 수 있어요'); return true; }
    if (st.c && !st.x && !st.a) return true; // 이미 부름
    st = { s: st.s, c: now, x: 0, a: 0, it: [], b: [], e: -1, l: 0 }; menuFor = 0; send(); return true;
  }
  function onSit(id) {
    const so = seatOf(id);
    if (so) { if (!st || st.s !== id) st = { s: id, c: 0, x: 0, a: 0, it: [], b: [], e: -1, l: 0 }; else st.l = 0; send(); return; }
    if (st && !st.l) {
      if (menuEl) panel.close();
      if (!st.a) { st = null; send(); return; }
      st.l = Date.now(); st.e = -1; if (st.b.every((n) => n >= BITES) && Date.now() > st.a + COOK) { st = null; } send();
    }
  }
  // ── 요리 3D ──
  const plates = new Map(); // uid → { key, g:[dish], s }
  const slotPos = (s, i) => { const so = seatOf(s), [cx, cz] = TABLES[so.ti], a = so.k * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
    const L = [[0.5, 0], [0.3, -0.27], [0.3, 0.27], [0.25, 0]][i]; return { x: cx + dx * L[0] + rx * L[1], z: cz + dz * L[0] + rz * L[1] }; };
  function drop(p) { for (const d of p.g) { room.remove(d); d.traverse((o) => o.geometry?.dispose()); } }
  const hp = new THREE.Vector3();
  function syncPlates(now, times) {
    const want = new Map(); if (st) want.set(me.uid, st); for (const [u, r] of remote) want.set(u, r.st);
    for (const [u, p] of plates) if (!want.has(u)) { drop(p); plates.delete(u); }
    for (const [u, s] of want) {
      const served = s.a && (times.get(u)?.serve ?? s.a + COOK) <= now && (!s.l || now - s.l < 60000);
      let p = plates.get(u); const key = s.s + '|' + s.a + '|' + s.it.join(',');
      if (!served) { if (p) { drop(p); plates.delete(u); } continue; }
      if (!p || p.key !== key) { if (p) drop(p); p = { key, g: s.it.map((k, i) => { const d = makeDish(k, T), q = slotPos(s.s, i); d.position.set(q.x, TOP + 0.012, q.z); d.userData.home.set(q.x, TOP + 0.012, q.z); room.add(d); return d; }), b: [] }; plates.set(u, p); }
      s.it.forEach((k, i) => {
        const d = p.g[i], f = d.userData.food;
        if (p.b[i] !== s.b[i]) { if (p.b[i] != null && s.b[i] > p.b[i]) { f.getWorldPosition(v); (k === 'soup' ? sound.splash : sound.crunch)?.(v.x, v.y, v.z, 0.18); } p.b[i] = s.b[i]; f.userData.bite(s.b[i]); }
        f.position.set(0, 0, 0); f.rotation.set(0, 0, 0);
        if (s.e === i && P && handPos(u, hp)) { d.updateMatrixWorld(); d.worldToLocal(hp); f.position.copy(hp).add({ x: 0, y: -0.05, z: 0 }); f.scale.setScalar(0.75); } else f.scale.setScalar(1);
      });
    }
  }
  // ── 먹기(카페와 같은 들고 먹기) ──
  const served = () => !!(st && st.a && Date.now() >= (lastTimes.get(me.uid)?.serve ?? st.a + COOK));
  const nextMeal = () => (st ? st.b.findIndex((n) => n < BITES) : -1);
  const canEat = () => !!(st && P.sit === st.s && served() && nextMeal() >= 0);
  function eatStart() {
    if (!canEat()) return false;
    if (st.e >= 0 && st.b[st.e] < BITES) return 'bite';
    st.e = nextMeal(); send(); return 'pick';
  }
  function bite() {
    if (!st || st.e < 0) return false;
    const i = st.e; st.b[i] = Math.min(BITES, st.b[i] + 1); if (st.b[i] >= BITES) st.e = -1;
    send(); return st.b[i] < BITES;
  }
  // ── 매 프레임 ──
  let lastTimes = new Map(), sendT = 0, said = 0, wasMoving = false;
  function tick(dt, now, near) {
    for (const [u, r] of remote) { r.seen += dt; if (r.seen > 10 || !net.remote.has(u)) remote.delete(u); }
    if (st && st.l && now - st.l > 60000) { st = null; send(); }
    const { segs, times } = schedule(now); lastTimes = times;
    if (near || st) {
      const w = waiterAt(segs, now);
      waiter.g.position.set(w.x, 0, w.z);
      let dd = w.ry - waiter.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); waiter.g.rotation.y += dd * Math.min(1, dt * 8);
      wTray.visible = w.tray; waiter.update(dt, { moving: w.moving, pose: w.tray ? 'tray' : null });
      if (wasMoving && !w.moving && w.at && w.at.u === me.uid && w.at.kind === 'serve') bubble?.('rs-waiter', '주문하신 요리 나왔습니다. 맛있게 드세요');
      wasMoving = w.moving;
    }
    // 내 주문 받으러 도착 → 메뉴
    if (st && st.c && !st.a && !st.x && P.sit === st.s) {
      const ar = times.get(me.uid)?.take;
      if (ar && now >= ar && menuFor !== st.c) { menuFor = st.c; bubble?.('rs-waiter', '주문하시겠어요?'); openMenu(); }
    }
    // 기다리는 시간
    let txt = '';
    if (st && P.sit === st.s) {
      if (st.c && !st.a && !st.x) txt = menuEl || menuFor === st.c ? '' : '웨이터가 오고 있어요';
      else if (st.a) { const sv = times.get(me.uid)?.serve ?? st.a + COOK, left = sv - now; if (left > 0) { const s = Math.ceil(left / 1000); txt = now < st.a + COOK ? `Ready in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '웨이터가 요리를 가져오고 있어요'; } }
    }
    if (txt !== said) { said = txt; chip.textContent = txt; chip.classList.toggle('hide', !txt); }
    if (near || st) syncPlates(now, times);
    if (st) { sendT += dt; if (sendT > 3) { sendT = 0; send(); } }
  }
  Object.assign(out, {
    click: () => (P.sit && seatOf(P.sit) ? ring() : false),
    canEat, eatStart, bite, eatEnd() {}, eating: () => !!(st && st.e >= 0), onSit, onMessage,
    hint: () => { if (!P.sit || !seatOf(P.sit)) return ''; if (bellTarget()) return 'Click  Ring bell'; if (canEat()) return st.e >= 0 ? 'Shift  Bite   Space  Stand up' : 'Shift  Eat   Space  Stand up'; return ''; },
    resend: send,
  });
  window.__rest = { get st() { return st; }, remote, schedule, COOK, ring: () => { const so = seatOf(P.sit); if (!so) return false; st = { s: P.sit, c: Date.now(), x: 0, a: 0, it: [], b: [], e: -1, l: 0 }; send(); return true; }, order: (ks) => { cart = ks.slice(); placeOrder(); } };
  void controls;
  return tick;
}
