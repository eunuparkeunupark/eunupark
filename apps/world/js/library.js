// 도서관(2층, 남쪽 줄 lots 'library', 앞면이 공원(북쪽)). 폭 42m·깊이 30m·높이 14m.
// 바깥: 흰 벽 + 위 진갈색 띠(#51320D)에 흰 LIBRARY(Space Grotesk Bold) + 양옆 컬러 책등 묶음, 짙은 틀(#392413) 2중 창 두 줄,
//       가운데 아래 투명 2짝 유리문(틀 #A2C4C9, 다가가면 옆으로 열림).
// 안: 벽이란 벽은 모두 책장(호두나무 판·칸막이 + 실제로 꽂힌 입체 책: 두께·높이·깊이·색·띠 무늬가 다르고, 끝은 기울고, 가끔 눕혀 쌓음 — InstancedMesh).
//     1층 앞은 열람실(긴 열람 탁자·초록 갓 스탠드·의자, 사서 데스크, 라운지 암체어), 가운데는 뒤로 오르는 책장계단 4단(#AE9765, 앞면은 책장,
//     단마다 둥근 쿠션 소파 열: 노랑·초록·주황·파랑·검정·분홍), 가운데 통로 계단으로 올라 2층 뒤 복도로 이어짐.
//     2층: 흰 ㄷ자 복도(양옆·뒤) + 흰 난간, 벽 책장 위까지 + 바퀴 달린 사다리. 높은 천장 들보 + 큰 펜던트.
// 좌표: bkit frame(rot 0, 북쪽 줄): local 앞면 z=0, 안쪽 -z, 세계 = (x + lx, Z0 + lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { flattenSteps } from './aquarium.js';
import { NOW } from './daytime.js';
import { Q } from './quality.js';
import { lotMid } from './lots.js';
import { tex, M, box, cyl, plane, textTex, glowTex, frame, rng, rbox, roomSeen } from './bkit.js';
import { mesh as sdfMesh, smin, ss, ellipsoid } from './sdf.js';
import { offer, withdraw } from './lightpool.js';
import { chandelier, ashlarTex, fit, lathe, ext, column, pilaster, balustrade, entab, lamp } from './statehouse.js';
import { fiddlePlant } from './plant.js';

const W = 21, D = 25, H = 14, F2 = 5.0, IW = W - 0.46, IB = -D + 0.46, SW = 3.0, SIDE_Z = -4, CE = H - 1.4;
const TR = 1.25, TD = 2.6, T0 = -11, NT = 4; // 책장계단: 단 높이·깊이·첫 단 앞, 단 수(맨 위 = 2층 높이)
const TIERS = Array.from({ length: NT }, (_, i) => [T0 - i * TD, T0 - (i + 1) * TD, (i + 1) * TR]); // [앞 z, 뒤 z, 윗면 높이]
const TEND = T0 - NT * TD, CAPF = 0.36; // 단 앞 책장이 단 앞 z 보다 튀어나온 만큼
const AIS = 1.1, STEP_N = 20, STEP_R = F2 / STEP_N, STEP_RUN = (T0 - TEND) / STEP_N; // 가운데 통로 계단
const DOOR = 1.5, DH = 3.6;
const LIB = { x: lotMid('library'), Z0: -(PARK.z1 + 24.5) }; // 북쪽 줄(앞면이 공원 +z)
const Fm = frame({ x: LIB.x, Z0: LIB.Z0, rot: 0, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: CE - 0.2 });
const LIBC = Fm.toW(0, -D / 2);
const BOOK = ['#CC0000', '#0B5394', '#F1C232', '#F3F3F3', '#6AA84F', '#999999', '#E69138', '#3a2a1a'];
const LITE = Q.touch || Q.tier === 'low';

// 발밑 높이(local)
function groundL(lx, lz) {
  const ax = Math.abs(lx);
  if (lz > -0.3 || lz < -D || ax > W) return 0;
  if (ax > IW - SW) return lz < SIDE_Z ? F2 : 0;
  if (lz < TEND) return F2;
  if (ax < AIS && lz < T0) return Math.min(F2, (Math.floor((T0 - lz) / STEP_RUN) + 1) * STEP_R);
  for (let i = NT - 1; i >= 0; i--) { const [z0, z1, h] = TIERS[i]; if (lz <= z0 + CAPF && lz > z1) return h; } // 앞 책장 윗판(CAPF)까지 그 단
  return 0;
}
export const libGround = (x, z) => { const L = Fm.toL(x, z); return groundL(L.lx, L.lz); };

// 멀리 있는 높은 칸(낮은 그래픽 단계)만 그림 책장으로
function bookTex(rows, seed, w = 512, h = 512) {
  return tex(w, h, (x) => {
    const r = rng(seed); x.fillStyle = '#2c1a0c'; x.fillRect(0, 0, w, h);
    const rh = h / rows;
    for (let j = 0; j < rows; j++) {
      const y = j * rh; x.fillStyle = '#4a2f1c'; x.fillRect(0, y + rh - 8, w, 8); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, y, w, 6);
      let cx = 6;
      while (cx < w - 8) {
        const bw = 7 + r() * 11, bh = rh * (0.6 + r() * 0.28); if (r() < 0.06) { cx += 10; continue; }
        x.fillStyle = PAL[Math.floor(r() * PAL.length)]; x.fillRect(cx, y + rh - 8 - bh, bw - 1.5, bh);
        x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(cx + 1, y + rh - 8 - bh + bh * 0.15, bw - 4, 2); x.fillRect(cx + 1, y + rh - 8 - bh + bh * 0.82, bw - 4, 2);
        x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(cx + bw - 3, y + rh - 8 - bh, 1.5, bh);
        cx += bw;
      }
    }
  });
}
// 책 색(천 장정 느낌의 차분한 색 + 가끔 밝은 색)
const PAL = ['#7a1e24', '#8b2a1f', '#1f3a66', '#24406e', '#2d5e3a', '#3f6b3a', '#c9a23a', '#b8832a', '#e9e2d0', '#d8cdb4', '#3a2a1a', '#5a3b22', '#1c1c1e', '#6b4e8a', '#9a3a5a', '#2f6f73', '#cc5a2a', '#f1c232', '#0b5394', '#6aa84f', '#c0c4c8'];
// 책등 무늬 4가지(색과 곱해짐: 흰색 = 밝은 띠·이름표, 회색 = 바탕)
const SPINES = [0, 1, 2, 3].map((k) => tex(64, 256, (x, w, h) => {
  x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, 0, 4, h); x.fillRect(w - 4, 0, 4, h);
  x.fillStyle = '#ffffff';
  if (k === 0) { for (const y of [0.1, 0.13, 0.86, 0.89]) x.fillRect(4, y * h, w - 8, 3); x.fillRect(12, 0.3 * h, w - 24, 0.25 * h); x.fillStyle = '#9a9a9a'; for (let i = 0; i < 6; i++) x.fillRect(18, 0.33 * h + i * 9, w - 36, 3); }
  else if (k === 1) { x.fillRect(8, 0.18 * h, w - 16, 0.16 * h); x.fillStyle = '#8a8a8a'; x.fillRect(16, 0.22 * h, w - 32, 4); x.fillRect(16, 0.27 * h, w - 40, 4); x.fillStyle = '#ffffff'; x.fillRect(4, 0.92 * h, w - 8, 5); }
  else if (k === 2) { for (let i = 0; i < 5; i++) x.fillRect(4, (0.08 + i * 0.045) * h, w - 8, 2); for (let i = 0; i < 3; i++) x.fillRect(4, (0.8 + i * 0.045) * h, w - 8, 2); }
  else { x.fillStyle = '#dcdcdc'; x.fillRect(0, 0.06 * h, w, 0.08 * h); x.fillRect(0, 0.84 * h, w, 0.08 * h); }
  x.fillStyle = '#c4c4c4'; x.fillRect(0, h - 6, w, 6); // 옆·윗면이 쓰는 바탕 자리
}));
// 책 한 권 도형: 밑면 가운데·뒷면이 원점, 앞(+z)이 책등. 뒷면·밑면 없음(8 삼각형)
function bookGeo() {
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0.5);
  const uv = g.attributes.uv, idx = g.index.array, keep = [];
  for (let f = 0; f < 6; f++) { if (f === 3 || f === 5) continue; for (let k = 0; k < 6; k++) keep.push(idx[f * 6 + k]); }
  for (let i = 0; i < uv.count; i++) if (i < 16 || i >= 20) uv.setXY(i, 0.5, 0.012); // 책등(+z, 정점 16..19)만 무늬
  g.setIndex(keep); g.clearGroups(); return g;
}

// 콩주머니 소파(가죽 빈백): SDF 로 한 덩어리 — 세로 솔기 홈이 있는 둥근 통 몸통 + 뒤를 감싸는 등받이(누빔 칸마다 볼록, 칸 사이 홈)
// + 가운데 홈이 있는 푹신한 방석을 부드럽게 녹여 붙이고, 가죽 주름 잔물결. 앞이 +z. 모양은 한 번 만들고 InstancedMesh 로(색은 인스턴스 색)
let BB = null;
function bbGeo() {
  if (BB) return BB;
  const rr = (x, y) => Math.hypot(x, y);
  const f = (x, y, z) => {
    const r = rr(x, z), th = Math.atan2(x, -z); // th 0 = 바로 뒤
    // 몸통: 둥근 원통(반지름 0.5, 높이 0~0.52, 모서리 0.15) + 세로 솔기 8개 홈
    const ra = 0.5 - 0.035 * Math.max(0, 0.12 - y) / 0.12, hb = 0.26, rb = 0.15;
    const qx = r - ra + rb, qy = Math.abs(y - hb) - hb + rb;
    let body = Math.min(Math.max(qx, qy), 0) + rr(Math.max(qx, 0), Math.max(qy, 0)) - rb;
    const sa = Math.sin(th * 4); body += 0.014 * Math.exp(-sa * sa * 60) * ss(0.05, 0.2, y) * (1 - ss(0.42, 0.52, y));
    // 등받이: 뒤 ±2.2 rad 호, 두께 0.15, 위로 갈수록 옆이 낮아짐, 칸 5개 볼록 + 칸 사이 홈
    const TH = 2.25, at = Math.abs(th), top = 0.86 - 0.2 * Math.pow(at / TH, 2);
    const seg = Math.sin(th * (Math.PI / (2 * TH / 5)) + Math.PI / 2);
    let dr = Math.abs(r - 0.37) - 0.115 - 0.035 * (1 - seg * seg) * ss(0.5, 0.75, y) + 0.018 * Math.exp(-seg * seg * 18) * 0;
    const groove = Math.cos(th * (5 / (2 * TH)) * Math.PI); dr += 0.016 * Math.exp(-groove * groove * 40) * ss(0.48, 0.6, y);
    const dy = y - top, da = (at - TH) * 0.4, rb2 = 0.08;
    const qa = dr + rb2, qb = dy + rb2, qc = da + rb2;
    const back = Math.min(Math.max(qa, qb, qc), 0) + Math.sqrt(Math.max(qa, 0) ** 2 + Math.max(qb, 0) ** 2 + Math.max(qc, 0) ** 2) - rb2;
    // 방석: 납작한 타원체 + 가운데 앞뒤 홈
    let seat = ellipsoid(0, 0.49, 0.07, 0.34, 0.1, 0.33)(x, y, z); seat += 0.02 * Math.exp(-x * x * 500) * ss(0.5, 0.58, y);
    let d = smin(smin(body, back, 0.1), seat, 0.09);
    d += 0.0016 * Math.sin(x * 47 + z * 19) * Math.sin(y * 41 + x * 13) * ss(0.45, 0.7, y); // 가죽 잔주름
    return d;
  };
  const geo = sdfMesh(f, [-0.6, -0.02, -0.6, 0.6, 0.95, 0.62], Q.touch ? 0.06 : 0.022, { ring: 0.22, ao: 1.1 });
  geo.computeBoundingSphere();
  return (BB = geo);
}
const BAGS = []; // {x,y,z,ry,c} (room local)
function beanbag(p, c, x, y, z, ry = 0) { BAGS.push({ x, y, z, ry, c }); }
function bagMesh() {
  const geo = bbGeo(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.04 });
  const im = new THREE.InstancedMesh(geo, mat, BAGS.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3();
  BAGS.forEach((b, i) => { const k = 0.82 + ((i * 37) % 7) * 0.012; sc.set(k, k * (0.96 + ((i * 13) % 5) * 0.015), k); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(up, b.ry), sc); im.setMatrixAt(i, m4); im.setColorAt(i, col.set(b.c)); });
  im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true;
  return im;
}
// 판자 바닥(길이·색이 다른 참나무 판, 나뭇결·옹이·틈)
function plankTex() {
  return tex(1024, 1024, (x, w, h) => {
    const r = rng(53), rows = 8, ph = h / rows; x.fillStyle = '#a77a4a'; x.fillRect(0, 0, w, h);
    for (let j = 0; j < rows; j++) {
      let cx = -r() * 300;
      while (cx < w) {
        const L = 260 + r() * 420, t = 0.82 + r() * 0.3, hue = r();
        x.fillStyle = `rgb(${(176 + hue * 24) * t | 0},${(126 + hue * 14) * t | 0},${(78 + hue * 6) * t | 0})`; x.fillRect(cx, j * ph, L, ph);
        for (let k = 0; k < 26; k++) { const yy = j * ph + r() * ph; x.strokeStyle = `rgba(${70 + r() * 40 | 0},${40 + r() * 20 | 0},15,${0.1 + r() * 0.18})`; x.lineWidth = 0.6 + r() * 1.4; x.beginPath(); x.moveTo(cx, yy); for (let q = 1; q <= 6; q++) x.lineTo(cx + L * q / 6, yy + Math.sin(q * 1.3 + k) * (2 + r() * 3)); x.stroke(); }
        if (r() < 0.45) { const kx = cx + 30 + r() * (L - 60), ky = j * ph + ph * (0.3 + r() * 0.4); x.fillStyle = 'rgba(70,40,15,.55)'; x.beginPath(); x.ellipse(kx, ky, 5 + r() * 6, 3 + r() * 2, 0, 0, Math.PI * 2); x.fill(); x.strokeStyle = 'rgba(80,45,15,.3)'; x.lineWidth = 1; for (let q = 1; q < 4; q++) { x.beginPath(); x.ellipse(kx, ky, 6 + q * 6, 3 + q * 3, 0, 0, Math.PI * 2); x.stroke(); } }
        const sh = x.createLinearGradient(0, j * ph, 0, j * ph + ph); sh.addColorStop(0, 'rgba(255,240,210,.10)'); sh.addColorStop(0.5, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = sh; x.fillRect(cx, j * ph, L, ph);
        x.fillStyle = 'rgba(40,22,8,.75)'; x.fillRect(cx, j * ph, 2, ph); cx += L;
      }
      x.fillStyle = 'rgba(40,22,8,.8)'; x.fillRect(0, j * ph, w, 2);
    }
  }, [5, 9]);
}

function armchair(p, c, x, z, ry) {
  const m = M(c, { rough: 0.8 }), dk = M(new THREE.Color(c).multiplyScalar(0.75), { rough: 0.8 }), leg = M('#3b2416', { rough: 0.5 });
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  rbox(g, 0.86, 0.24, 0.8, 0.06, dk, 0, 0.26, 0); rbox(g, 0.62, 0.15, 0.62, 0.06, m, 0, 0.44, 0.05);
  const b = rbox(g, 0.78, 0.62, 0.18, 0.08, m, 0, 0.72, -0.32); b.rotation.x = -0.12;
  for (const s of [-1, 1]) rbox(g, 0.14, 0.4, 0.78, 0.06, dk, s * 0.38, 0.5, 0);
  for (const sx of [-0.36, 0.36]) for (const sz of [-0.32, 0.32]) cyl(g, 0.025, 0.018, 0.14, leg, sx, 0.07, sz, 8);
}

// 바깥: 보자르 양식 석조 도서관 — 화강암 밑단, 1층은 가로 홈 러스티케이션 + 아치 창(쐐기돌), 2층은 매끈한 석회암 + 붙은 기둥 사이 큰 아치 창(작은 난간),
// 처마(치형) 위 다락 벽에 호두나무 간판(금 테·금 LIBRARY) + 양옆 빼곡한 책꽂이(거대한 입체 책), 꼭대기 코니스 + 지붕 난간·항아리.
// 가운데는 코린트 기둥 넷 현관(받침대, 위 처마·난간) + 아치 청동 유리문(부채꼴 채광창), 양옆 청동 등.
const rustTex = () => tex(512, 512, (x, w, h) => { // 4m × 4m: 0.5m 줄마다 깊은 가로 홈
  const r = rng(5); x.fillStyle = '#ddd2bc'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < 3; i++) { const off = j % 2 ? 85 : 0; x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '110,95,75'},${0.04 + r() * 0.06})`; x.fillRect(i * 171 + off, j * 64, 171, 64); x.fillRect(i * 171 + off - w, j * 64, 171, 64); }
    const g = x.createLinearGradient(0, j * 64, 0, j * 64 + 12); g.addColorStop(0, 'rgba(60,50,38,.75)'); g.addColorStop(1, 'rgba(60,50,38,0)'); x.fillStyle = g; x.fillRect(0, j * 64, w, 12);
    x.fillStyle = 'rgba(255,250,240,.35)'; x.fillRect(0, j * 64 + 60, w, 4);
    x.fillStyle = 'rgba(90,75,55,.25)'; for (let i = 0; i < 3; i++) x.fillRect((i * 171 + (j % 2 ? 85 : 0)) % w, j * 64, 2, 64);
  }
  for (let k = 0; k < 3000; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '80,70,55'},${r() * 0.07})`; x.fillRect(r() * w, r() * h, 2, 2); }
}, [1, 1]);
const signTex = () => tex(1024, 192, (x, w, h) => { // 호두나무 판 + 금 글자
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a2414'); g.addColorStop(0.5, '#4d311b'); g.addColorStop(1, '#2e1c0f'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  const r = rng(3); for (let i = 0; i < 90; i++) { x.strokeStyle = `rgba(${r() < 0.5 ? '20,10,4' : '120,80,45'},${0.15 + r() * 0.2})`; x.lineWidth = 1 + r() * 2; x.beginPath(); const y = r() * h; x.moveTo(0, y); x.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 30, w * 0.7, y + (r() - 0.5) * 30, w, y + (r() - 0.5) * 20); x.stroke(); }
  x.font = '600 132px "Cormorant Garamond", Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillText('L I B R A R Y', w / 2 + 4, h / 2 + 10);
  const gg = x.createLinearGradient(0, 40, 0, 150); gg.addColorStop(0, '#fff0b8'); gg.addColorStop(0.45, '#e4b23a'); gg.addColorStop(1, '#9a6a14'); x.fillStyle = gg; x.fillText('L I B R A R Y', w / 2, h / 2 + 6);
});
const archShape = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.absarc(0, h, w / 2, 0, Math.PI, false); s.closePath(); return s; };
const archRing = (w, h, t) => { const s = archShape(w + 2 * t, h); const hole = new THREE.Path(); hole.moveTo(-w / 2, 0); hole.lineTo(-w / 2, h); hole.absarc(0, h, w / 2, Math.PI, 0, true); hole.lineTo(w / 2, 0); hole.closePath(); s.holes.push(hole); return s; };
// 아치 창(앞면 +z, 벽 면 z): 유리 + 청동 살(세로·가로·부채꼴) + 돌 테 + 쐐기돌 + 창턱
function archWin(g, cx, yb, w, h, T, z = 0) {
  ext(g, archShape(w, h), 0.04, T.glass, cx, yb, z);
  const bar = (bw, bh, x, y, rz = 0) => { const o = box(g, bw, bh, 0.05, T.bronze, x, y, z + 0.06); o.rotation.z = rz; };
  bar(0.06, h + w / 2, cx, yb + (h + w / 2) / 2);
  for (let k = 1; k <= 3; k++) bar(w, 0.05, cx, yb + k * h / 3);
  for (const a of [Math.PI / 4, 3 * Math.PI / 4]) bar(0.05, w / 2, cx + Math.cos(a) * w / 4, yb + h + Math.sin(a) * w / 4, a - Math.PI / 2);
  ext(g, archRing(w, h, 0.26), 0.2, T.trim, cx, yb, z);
  box(g, 0.42, 0.62, 0.34, T.trim, cx, yb + h + w / 2 + 0.16, z + 0.08); // 쐐기돌
  box(g, w + 0.74, 0.16, 0.34, T.trim, cx, yb - 0.08, z + 0.1); for (const s of [-1, 1]) box(g, 0.16, 0.26, 0.26, T.trim, cx + s * (w / 2 + 0.2), yb - 0.28, z + 0.08);
}
function urn(g, x, y, z, m) { lathe(g, [[0, 0], [0.26, 0], [0.26, 0.08], [0.12, 0.16], [0.1, 0.24], [0.3, 0.42], [0.34, 0.6], [0.24, 0.8], [0.14, 0.86], [0.2, 0.92], [0, 0.98]], m, x, y, z, 14); }

function* exterior(g, dyn) {
  const T = {
    wall: M('#ffffff', { map: ashlarTex('#ece2cd', 'rgba(150,130,105,.4)', 11), rough: 0.75 }),
    rust: M('#ffffff', { map: rustTex(), rough: 0.85 }),
    gran: M('#ffffff', { map: ashlarTex('#9d978d', 'rgba(50,45,40,.5)', 13), rough: 0.8 }),
    trim: M('#f1e9d8', { rough: 0.6 }), bronze: M('#4a3820', { rough: 0.4, metal: 0.65 }), goldE: M('#e4b23a', { rough: 0.3, metal: 0.7, emissive: '#6b4a10', ei: 0.35 }),
    glass: M('#26303a', { rough: 0.1, metal: 0.4, emissive: '#ffbf73', ei: 0 }), lampG: M('#fff1cf', { emissive: '#ffd58a', ei: 0.3, rough: 0.3 }),
    walnut: M('#3b2412', { rough: 0.55 }), walnutD: M('#1e120a', { rough: 0.8 }),
  }; yield;
  T.glass.userData.keep = true; T.lampG.userData.keep = true;
  const glass = new THREE.MeshStandardMaterial({ color: '#bcd6e6', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const E = W - 0.03, G1 = 5.2, AR = 3.3; // 1층 높이, 문 아치 시작
  // 앞벽: 1층(러스티케이션, 아치 문 자리 비움) + 위층(석회암)
  const sh = new THREE.Shape(); sh.moveTo(-E, 0); sh.lineTo(-DOOR - 0.15, 0); sh.lineTo(-DOOR - 0.15, AR); sh.absarc(0, AR, DOOR + 0.15, Math.PI, 0, true); sh.lineTo(DOOR + 0.15, 0); sh.lineTo(E, 0); sh.lineTo(E, G1); sh.lineTo(-E, G1); sh.closePath(); yield;
  fit(ext(g, sh, 0.4, T.rust, 0, 0, -0.4), 4);
  fit(box(g, 2 * E, H - G1, 0.4, T.wall, 0, G1 + (H - G1) / 2, -0.2), 4);
  for (const s of [-1, 1]) { fit(box(g, 0.4, H, D - 0.4, T.wall, s * (E - 0.2), H / 2, -D / 2 - 0.2), 4); yield; } yield;
  fit(box(g, 2 * E - 0.8, H, 0.4, T.wall, 0, H / 2, -D + 0.2), 4);
  box(g, 2 * E - 0.02, 0.4, D - 0.42, M('#6f747a', { rough: 0.85 }), 0, H + 0.2, -D / 2 - 0.21);
  for (const sd of [-1, 1]) { const a = DOOR + 0.3, b = E + 0.15; fit(box(g, b - a, 0.7, 0.6, T.gran, sd * (a + b) / 2, 0.35, 0.1), 4); yield; } yield; // 화강암 밑단(문 자리는 비움: 턱 없음)
  fit(box(g, 0.6, 0.7, D - 0.2, T.gran, -E - 0.1, 0.35, -D / 2), 4); fit(box(g, 0.6, 0.7, D - 0.2, T.gran, E + 0.1, 0.35, -D / 2), 4);
  // 1층 위 띠(벨트 코스)
  box(g, 2 * E + 0.3, 0.34, 0.5, T.trim, 0, G1 + 0.17, 0.05); box(g, 2 * E + 0.4, 0.1, 0.58, T.trim, 0, G1 + 0.37, 0.07);
  // 1층 아치 창 + 2층 큰 아치 창(작은 난간) + 붙은 기둥
  const BAYS = [6.2, 11.4, 16.6];
  for (const s of [-1, 1]) for (const x of BAYS) { archWin(g, s * x, 1.35, 1.8, 2.1, T); archWin(g, s * x, 6.2, 2.1, 2.2, T); balustrade(g, s * x - 1.25, 0.32, s * x + 1.25, 0.32, 5.6, T.trim, 2.5); } yield;
  archWin(g, 0, 6.2, 2.1, 2.2, T); balustrade(g, -1.25, 0.32, 1.25, 0.32, 5.6, T.trim, 2.5);
  for (const s of [-1, 1]) for (const x of [3.6, 8.8, 14.0, 19.3]) pilaster(g, s * x, G1 + 0.45, 0, 4.0, 0.7, T.trim, T.trim); yield;
  entab(g, -E - 0.1, E + 0.1, 0.1, 11.25, T, 0.6); // 처마(치형·모딜리온)
  // 다락: 간판(호두나무 판 + 금 테 + 금 LIBRARY) + 양옆 책꽂이
  const SY = 12.5, SH2 = 1.9;
  box(g, 12.6, SH2 + 0.3, 0.2, T.goldE, 0, SY, 0.1); box(g, 12.2, SH2, 0.12, T.walnut, 0, SY, 0.24);
  plane(g, 12.0, 2.25, new THREE.MeshBasicMaterial({ map: signTex(), toneMapped: false, color: '#e8e0d6' }), 0, SY, 0.305);
  for (const s of [-1, 1]) for (const [a, b] of [[6.9, 12.9], [13.5, 19.6]]) {
    const cx = s * (a + b) / 2, w = b - a;
    box(g, w + 0.3, SH2 + 0.3, 0.1, T.goldE, cx, SY, 0.03); // 금 테
    box(g, w, SH2, 0.06, T.walnutD, cx, SY, 0.1); // 뒤판
    for (const e of [-1, 1]) box(g, 0.16, SH2, 0.62, T.walnut, cx + e * (w / 2 - 0.08), SY, 0.4);
    box(g, w, 0.16, 0.62, T.walnut, cx, SY + SH2 / 2 - 0.08, 0.4); box(g, w, 0.18, 0.66, T.walnut, cx, SY - SH2 / 2 + 0.09, 0.42); box(g, w, 0.04, 0.02, T.goldE, cx, SY - SH2 / 2 + 0.1, 0.76);
    const rh = (SH2 - 0.34 - 0.1) / 2; // 두 칸
    box(g, w, 0.1, 0.62, T.walnut, cx, SY - SH2 / 2 + 0.18 + rh + 0.05, 0.4); box(g, w, 0.03, 0.02, T.goldE, cx, SY - SH2 / 2 + 0.18 + rh + 0.05, 0.72);
    for (const j of [0, 1]) { const d = (s > 0) === (j === 0) ? 1 : -1; SIGN_SHELVES.push({ x0: cx - d * (w / 2 - 0.16), dir: d, len: w - 0.32, y0: SY - SH2 / 2 + 0.18 + j * (rh + 0.1), hgt: rh }); }
  } yield;
  // 꼭대기 코니스 + 지붕 난간 + 항아리
  box(g, 2 * E + 0.5, 0.26, 0.9, T.trim, 0, H - 0.13, 0.2); box(g, 2 * E + 0.3, 0.14, 0.7, T.trim, 0, H - 0.33, 0.1);
  balustrade(g, -E + 0.2, -0.05, E - 0.2, -0.05, H, T.trim, 4.2);
  for (const x of [-E + 0.2, -12.9, -6.9, 6.9, 12.9, E - 0.2]) urn(g, x, H + 1.0, -0.05, T.trim); yield;
  for (const s of [-1, 1]) { fit(box(g, 0.8, 1.3, 0.8, T.gran, s * 7.9, 0.65, 1.4), 4); lamp(g, s * 7.9, 1.3, 1.4, T); yield; } yield;
  // 문: 돌 테(아치) + 쐐기돌 + 부채꼴 채광창 + 청동 유리문 2짝(움직임)
  ext(g, archRing(2 * DOOR + 0.3, AR, 0.3), 0.22, T.trim, 0, 0, 0);
  box(g, 0.5, 0.7, 0.4, T.trim, 0, AR + DOOR + 0.15 + 0.4, 0.12);
  const fan = new THREE.Shape(); fan.moveTo(-DOOR - 0.15, 0); fan.lineTo(DOOR + 0.15, 0); fan.absarc(0, 0, DOOR + 0.15, 0, Math.PI, false); fan.closePath();
  ext(g, fan, 0.03, T.glass, 0, AR, -0.25);
  box(g, 2 * DOOR + 0.3, 0.14, 0.2, T.bronze, 0, AR + 0.02, -0.2);
  for (let k = 1; k < 6; k++) { const a = k * Math.PI / 6, o = box(g, 0.05, DOOR + 0.1, 0.06, T.bronze, Math.cos(a) * (DOOR + 0.1) / 2, AR + Math.sin(a) * (DOOR + 0.1) / 2, -0.2); o.rotation.z = a - Math.PI / 2; yield; } yield;
  for (const s of [-1, 1]) { box(g, 0.15, AR, 0.3, T.bronze, s * (DOOR + 0.07), AR / 2, -0.2); yield; } yield;
  const leaves = [-1, 1].map((s) => {
    const L = new THREE.Group(); L.position.set(s * DOOR / 2, 0, -0.25); dyn.add(L);
    box(L, DOOR, 0.14, 0.07, T.bronze, 0, 0.07, 0); box(L, DOOR, 0.1, 0.07, T.bronze, 0, AR - 0.05, 0); box(L, 0.1, AR, 0.07, T.bronze, -DOOR / 2 + 0.05, AR / 2, 0); box(L, 0.1, AR, 0.07, T.bronze, DOOR / 2 - 0.05, AR / 2, 0);
    box(L, DOOR, 0.06, 0.06, T.bronze, 0, 0.95, 0); box(L, DOOR, 0.06, 0.06, T.bronze, 0, 2.3, 0);
    plane(L, DOOR - 0.2, AR - 0.2, glass, 0, AR / 2, 0).renderOrder = 4;
    for (const z of [0.06, -0.06]) box(L, 0.05, 1.1, 0.05, T.goldE, -s * (DOOR / 2 - 0.22), 1.15, z);
    return { L, s };
  }); yield;
  const cols = [-1, 1].map((s) => ({ ...Fm.toW(s * 7.9, 1.4), r: 0.55 }));
  return { leaves, glassM: T.glass, cols };
}
const SIGN_SHELVES = []; // 간판 책꽂이(바깥 local): 거대한 입체 책을 빼곡히

function* interior(g) {
  const seats = [], glows = [], rects = [], shelves = [];
  const warmLED = M('#ff9a48', { emissive: '#ff8a30', ei: 1.1 });
  const warmGold = M('#c9a23a', { rough: 0.3, metal: 0.8 }), wood = M('#7a4e2c', { rough: 0.55, emissive: '#3a1c08', ei: 0.35 }), woodD = M('#4a2e19', { rough: 0.75, emissive: '#26120a', ei: 0.3 }), tan = M('#AE9765', { rough: 0.7 }), white = M('#ffffff', { rough: 0.55 });
  const floorM = new THREE.MeshStandardMaterial({ map: plankTex(), roughness: 0.55 });
  // 바닥·천장(들보)·벽 바탕
  const fl = plane(g, 2 * IW, D - 0.9, floorM, 0, 0.02, -D / 2); yield; fl.rotation.x = -Math.PI / 2;
  // 천장: 호두나무 격자 들보(가로·세로) 사이 우물 반자(크림 판 + 몰딩 + 금 로제트), 샹들리에 자리엔 둥근 메달리온
  const NCX = 12, NCZ = 7, cwx = 2 * IW / NCX, cwz = (D - 0.9) / NCZ;
  const cofT = tex(256, 256, (x, w, h) => {
    x.fillStyle = '#6a4226'; x.fillRect(0, 0, w, h);
    const fr = (i, c) => { x.fillStyle = c; x.fillRect(i, i, w - 2 * i, h - 2 * i); };
    fr(10, '#c9a46a'); fr(16, '#8a5a32'); fr(22, '#f1e2c4'); fr(30, '#e6d2ac'); fr(36, '#f6ead2');
    x.strokeStyle = '#c9a23a'; x.lineWidth = 3; x.strokeRect(46, 46, w - 92, h - 92); x.lineWidth = 1; x.strokeRect(54, 54, w - 108, h - 108);
    x.fillStyle = '#c9a23a'; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 9 : 20; x.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } x.fill();
    x.fillStyle = '#f6ead2'; x.beginPath(); x.arc(128, 128, 6, 0, Math.PI * 2); x.fill();
  }); yield;
  cofT.wrapS = cofT.wrapT = THREE.RepeatWrapping; cofT.repeat.set(NCX, NCZ);
  const ceM = new THREE.MeshStandardMaterial({ map: cofT, roughness: 0.85, emissive: '#ffe2b0', emissiveMap: cofT, emissiveIntensity: 0.5 });
  const ce = plane(g, 2 * IW, D - 0.9, ceM, 0, CE, -D / 2); ce.rotation.x = Math.PI / 2;
  for (let k = 0; k <= NCZ; k++) { box(g, 2 * IW, 0.42, 0.34, wood, 0, CE - 0.21, -0.45 - k * cwz); yield; } yield;
  for (let k = 0; k <= NCX; k++) { box(g, 0.34, 0.42, D - 0.9, wood, -IW + k * cwx, CE - 0.21, -D / 2); yield; } yield;
  for (let k = 0; k <= NCZ; k++) { box(g, 2 * IW, 0.06, 0.4, warmGold, 0, CE - 0.43, -0.45 - k * cwz); yield; } yield; // 들보 밑 금줄
  // 앞벽 안쪽 면: 문 자리(문 + 문틀)는 비우고, 위에 그림 책장 대신 진갈색 판
  for (const s of [-1, 1]) { const w = IW - DOOR - 0.3; plane(g, w, CE, woodD, s * (DOOR + 0.3 + w / 2), CE / 2, -0.42, Math.PI); yield; } yield;
  plane(g, 2 * DOOR + 0.6, CE - DH - 0.3, woodD, 0, DH + 0.3 + (CE - DH - 0.3) / 2, -0.42, Math.PI);
  for (const s of [-1, 1]) { box(g, 0.22, DH + 0.3, 0.12, wood, s * (DOOR + 0.19), (DH + 0.3) / 2, -0.47); yield; } yield; box(g, 2 * DOOR + 0.6, 0.3, 0.12, wood, 0, DH + 0.15, -0.47);
  // 책장 한 벽: 시작점 o(local) 에서 u 방향(수평 단위)으로 len, 높이 y0..y1. 앞(방 쪽) = (-u.z, 0, u.x)
  const shelf = (ox, oz, ux, uz, len, y0, y1, real = true, led = true) => {
    const nx = -uz, nz = ux, cx = ox + ux * len / 2, cz = oz + uz * len / 2, DEP = 0.34, ry = Math.atan2(nx, nz);
    const at = (along, y, dep, w, h, d, m) => { const b = box(g, w, h, d, m, ox + ux * along + nx * dep, y, oz + uz * along + nz * dep); b.rotation.y = ry; return b; };
    at(len / 2, (y0 + y1) / 2, 0.01, len, y1 - y0, 0.02, woodD); // 뒤판
    const nRow = Math.max(1, Math.round((y1 - y0 - 0.1) / 0.42)), rowH = (y1 - y0 - 0.1) / nRow;
    const bayN = Math.max(1, Math.round(len / 1.05)), bay = len / bayN;
    for (let k = 0; k <= bayN; k++) at(k * bay, (y0 + y1) / 2, DEP / 2, 0.05, y1 - y0, DEP, wood);
    for (let j = 0; j <= nRow; j++) at(len / 2, y0 + 0.05 + j * rowH, DEP / 2, len, 0.035, DEP, wood);
    at(len / 2, y0 + 0.03, DEP - 0.01, len, 0.08, 0.02, wood);
    if (!real) { const t = bookTex(4, Math.round(len * 13 + y0 * 7)); t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(1, len / 3), 1); const p = plane(g, len, nRow * rowH, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), cx + nx * 0.06, y0 + 0.07 + nRow * rowH / 2, cz + nz * 0.06); p.rotation.y = ry; return; }
    if (led) at(len / 2, y1 - 0.04, DEP + 0.01, len, 0.03, 0.03, warmLED); // 책장 윗단 주황 조명 띠
    shelves.push({ ox, oz, ux, uz, nx, nz, ry, y0, nRow, rowH, bayN, bay });
  };
  // 높이 5m 위는 낮은 단계에서 그림 책장
  const wall = (ox, oz, ux, uz, len, y0, y1) => { if (LITE && y1 > F2 + 0.5) { if (y0 < F2) { shelf(ox, oz, ux, uz, len, y0, F2); shelf(ox, oz, ux, uz, len, F2, y1, false); } else shelf(ox, oz, ux, uz, len, y0, y1, false); } else shelf(ox, oz, ux, uz, len, y0, y1); };
  // 앞벽 안쪽(문 양옆) · 옆벽 앞쪽 · 2층 옆벽 · 2층 뒷벽 · 2층 덩어리 안쪽 면
  for (const s of [-1, 1]) {
    const a = DOOR + 0.45, b = IW - 0.05; // 앞벽: 방 쪽이 -z → u = (-1,0,0)
    if (s > 0) wall(b, -0.45, -1, 0, b - a, 0, CE - 0.25); else wall(-a, -0.45, -1, 0, b - a, 0, CE - 0.25);
    if (s < 0) wall(-IW, -0.8, 0, -1, -SIDE_Z - 0.8, 0, CE - 0.25); else wall(IW, SIDE_Z, 0, 1, -SIDE_Z - 0.8, 0, CE - 0.25);
    if (s < 0) wall(-IW, SIDE_Z, 0, -1, SIDE_Z - IB - 0.36, F2, CE - 0.25); else wall(IW, IB + 0.36, 0, 1, SIDE_Z - IB - 0.36, F2, CE - 0.25);
    const mx = s * (IW - SW); if (s < 0) wall(mx, SIDE_Z, 0, -1, SIDE_Z - T0, 0, F2 - 0.1); else wall(mx, T0, 0, 1, SIDE_Z - T0, 0, F2 - 0.1); yield;
  } yield;
  wall(-IW, IB, 1, 0, 2 * IW, F2, CE - 0.25);
  // 2층 옆 복도 덩어리(아래는 나무) + 흰 바닥 판 + 앞 끝 판
  for (const s of [-1, 1]) {
    const cx = s * (IW - SW / 2), len = SIDE_Z - IB;
    box(g, SW, F2, len, woodD, cx, F2 / 2, (SIDE_Z + IB) / 2);
    box(g, SW + 0.04, 0.16, len + 0.04, tan, cx, F2 - 0.06, (SIDE_Z + IB) / 2);
    box(g, SW, F2 - 0.2, 0.06, wood, cx, F2 / 2 - 0.1, SIDE_Z + 0.03);
    // 언어 표지판: 왼쪽 벽 책장 = 한국 책, 오른쪽 = 영어 책(책장을 누르면 그 탭부터)
    { const sg = plane(g, 2.4, 0.62, new THREE.MeshStandardMaterial({ map: textTex(s < 0 ? 'KOREAN · 한국' : 'ENGLISH', { w: 768, h: 200, font: '700 92px "Cormorant Garamond", Georgia, "Gowun Batang", serif', color: '#f3dc9a', bg: '#2a1a0e' }), roughness: 0.5, emissive: '#3a2410', emissiveIntensity: 0.3 }), cx, 2.9, SIDE_Z + 0.075); sg.renderOrder = 1;
      box(g, 2.56, 0.78, 0.04, warmGold, cx, 2.9, SIDE_Z + 0.05); } yield;
    // 난간: 안쪽 가장자리(맨 위 단 앞까지) + 앞 끝
    const rx = s * (IW - SW), rz0 = SIDE_Z, rz1 = TIERS[NT - 1][0];
    box(g, 0.09, 0.08, rz0 - rz1, wood, rx, F2 + 1.0, (rz0 + rz1) / 2); box(g, 0.08, 0.1, rz0 - rz1, wood, rx, F2 + 0.05, (rz0 + rz1) / 2);
    for (let z = rz0; z >= rz1; z -= 0.45) box(g, 0.04, 1.0, 0.04, warmGold, rx, F2 + 0.5, z); yield;
    box(g, SW, 0.08, 0.09, wood, cx, F2 + 1.0, SIDE_Z); for (let k = 0; k <= 6; k++) box(g, 0.04, 1.0, 0.04, warmGold, s * (IW - SW + k * SW / 6), F2 + 0.5, SIDE_Z); yield;
    rects.push({ ...Fm.rectW(rx - 0.12, rx + 0.12, rz1, rz0), yMin: F2 - 0.4 }, { ...Fm.rectW(Math.min(s * IW, s * (IW - SW)), Math.max(s * IW, s * (IW - SW)), SIDE_Z - 0.12, SIDE_Z + 0.12), yMin: F2 - 0.4 });
    // 아래층에서는 2층 덩어리가 벽(위로 튀어 오르지 않게)
    rects.push({ ...Fm.rectW(Math.min(s * IW, rx), Math.max(s * IW, rx), IB, SIDE_Z), yMax: F2 - 0.5 });
    // 바퀴 달린 사다리 둘(2층 벽 책장)
    for (const lz of [-9, -20]) { const lg = new THREE.Group(); lg.position.set(s * (IW - 0.75), F2, lz); lg.rotation.z = -s * 0.22; g.add(lg); for (const k of [-0.25, 0.25]) box(lg, 0.06, 4.6, 0.06, wood, 0, 2.3, k); for (let i = 1; i < 12; i++) box(lg, 0.04, 0.04, 0.5, wood, 0, i * 0.38, 0); } yield;
  } yield;
  // 2층 뒤 복도(나무 덩어리 + 흰 판)
  box(g, 2 * (IW - SW), F2, TEND - IB, woodD, 0, F2 / 2, (TEND + IB) / 2); box(g, 2 * IW, 0.16, TEND - IB + 0.02, tan, 0, F2 - 0.06, (TEND + IB) / 2);
  // 책장계단: 윗면(나무) + 앞면(책장) + 소파
  const SOF = ['#D9692B', '#C08A4E', '#E6D7BC', '#8C8A45', '#B5523B', '#D4A23A', '#7A4A2E', '#9CAF88'];
  const nSofa = Math.floor((IW - SW - AIS - 0.6) / 3.1), sofaX = (s, k) => s * (AIS + 1.5 + k * ((IW - SW - AIS - 3.0) / Math.max(1, nSofa - 1)));
  let si = 0;
  TIERS.forEach(([z0, z1, h], ti) => {
    for (const s of [-1, 1]) {
      const x0 = s * AIS, x1 = s * (IW - SW), cx = (x0 + x1) / 2, w = Math.abs(x1 - x0);
      box(g, w, h, z0 - z1, tan, cx, h / 2, (z0 + z1) / 2);
      // 단 앞 책장·옆은 벽: 그 단 윗면보다 발이 낮으면 막는다(점프하면 0.97m 까지 올라감, 통로 계단에서 옆으로는 올라섬)
      rects.push({ ...Fm.rectW(Math.min(x0, x1), Math.max(x0, x1), z1, z0 + CAPF), yMax: h - 0.35 }); // 튀어나온 앞 책장까지
      // 윗판 하나: 소파 아래 판이 앞 책장 위까지 그대로 이어져 책장 윗면이 평평한 한 판(같은 색·같은 길이)
      const CAP = 0.105, zf = z0 + CAPF;
      box(g, w + 0.02, CAP, zf - z1, tan, cx, h + 0.035 - CAP / 2, (zf + z1) / 2);
      if (s < 0) shelf(x1, z0, 1, 0, w, h - TR, h - 0.02, true, false); else shelf(x0, z0, 1, 0, w, h - TR, h - 0.02, true, false);
      for (let k = 0; k < nSofa; k++) {
        const sx = sofaX(s, k), sz = z0 - 0.85;
        for (const b of [-1, 1]) { beanbag(g, SOF[(si++) % SOF.length], sx + b * 0.6, h + 0.03, sz, b * 0.12); seats.push({ id: `lib:${ti}:${s}:${k}:${b}`, ...Fm.toW(sx + b * 0.6, sz + 0.08), ry: Fm.ryW(b * 0.12), out: -0.7 }); }
      }
    }
  }); yield;
  // 맨 위(2층 뒤 복도 앞쪽)도 소파 한 줄
  for (const s of [-1, 1]) for (let k = 0; k < nSofa; k++) { const sx = sofaX(s, k), sz = TEND - 0.85; for (const b of [-1, 1]) { beanbag(g, SOF[(si++) % SOF.length], sx + b * 0.6, F2 + 0.03, sz, b * 0.12); seats.push({ id: `lib:${NT}:${s}:${k}:${b}`, ...Fm.toW(sx + b * 0.6, sz + 0.08), ry: Fm.ryW(b * 0.12), out: -0.7 }); } } yield;
  // 가운데 통로 계단(흰 디딤판)
  for (let i = 0; i < STEP_N; i++) { const zf = T0 - i * STEP_RUN, h = (i + 1) * STEP_R; box(g, 2 * AIS - 0.06, h, STEP_RUN, wood, 0, h / 2, zf - STEP_RUN / 2); box(g, 2 * AIS - 0.08, 0.04, STEP_RUN + 0.03, tan, 0, h + 0.012, zf - STEP_RUN / 2 + 0.015); yield; } yield;
  const rugT = (seed, c1, c2) => tex(256, 256, (x, w, h) => { const r = rng(seed); x.fillStyle = c1; x.fillRect(0, 0, w, h); x.strokeStyle = c2; x.lineWidth = 6; x.strokeRect(12, 12, w - 24, h - 24); x.lineWidth = 2; for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(40, 40 + i * 30); for (let k = 0; k <= 8; k++) x.lineTo(40 + k * 22, 40 + i * 30 + (k % 2 ? 10 : -10)); x.stroke(); } for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.06})`; x.fillRect(r() * w, r() * h, 2, 2); } });
  const rug = (x, y, z, w, d, t) => { const p = plane(g, w, d, M('#ffffff', { map: t, rough: 1 }), x, y + 0.025, z); p.rotation.x = -Math.PI / 2; };
  const rt1 = rugT(3, '#7d4f30', '#e2c690'), rt2 = rugT(9, '#9a5a3a', '#e8d3a8'); yield;
  const stackAt = [];
  // 1층 열람 구역(양옆 큰 러그 존): 호두나무 탁자 넷씩(2×2), 탁자마다 마주 보는 가죽 2인 소파 둘 + 초록 갓 뱅커 램프
  const green = M('#1f5a3a', { rough: 0.3, metal: 0.2 }), brass = M('#c9a23a', { rough: 0.3, metal: 0.8 });
  const LEATH = ['#6b3a22', '#3f5a3a', '#7a2a2a', '#5a4030', '#2f4a5e', '#8a5a2a'];
  const sofa2 = (c, x, z, ry) => { // 2인 체스터필드 소파(앞이 +z 로 놓고 ry 로 돌림)
    const m = M(c, { rough: 0.55 }), dk = M(new THREE.Color(c).multiplyScalar(0.72), { rough: 0.6 }), leg = M('#2a1a10', { rough: 0.4 });
    const sg = new THREE.Group(); sg.position.set(x, 0, z); sg.rotation.y = ry; g.add(sg);
    rbox(sg, 1.9, 0.26, 0.82, 0.06, dk, 0, 0.27, 0);
    for (const k of [-0.42, 0.42]) rbox(sg, 0.82, 0.14, 0.66, 0.07, m, k, 0.47, 0.06);
    const bk = rbox(sg, 1.86, 0.5, 0.2, 0.09, m, 0, 0.72, -0.32); bk.rotation.x = -0.1;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) cyl(sg, 0.018, 0.018, 0.02, brass, -0.72 + i * 0.24, 0.63 + j * 0.16, -0.21 + j * 0.015, 6).rotation.x = Math.PI / 2;
    for (const k of [-1, 1]) { rbox(sg, 0.18, 0.46, 0.84, 0.08, m, k * 0.97, 0.52, 0); const ar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.84, 14), m); ar.rotation.x = Math.PI / 2; ar.position.set(k * 0.99, 0.76, 0); sg.add(ar); }
    for (const a of [-0.85, 0.85]) for (const b of [-0.33, 0.33]) cyl(sg, 0.03, 0.022, 0.14, leg, a, 0.07, b, 8);
  };
  let li = 0; yield;
  for (const s of [-1, 1]) {
    const zx = s * 9.4, zz = -5.85;
    rug(zx, 0, zz, 12.2, 9.2, rt1);
    for (const tx of [s * 6.0, s * 12.4]) for (const tz of [-3.35, -8.35]) {
      const tl = 2.4;
      rbox(g, tl, 0.07, 1.05, 0.03, wood, tx, 0.74, tz); rbox(g, tl - 0.14, 0.62, 0.9, 0.02, woodD, tx, 0.4, tz);
      for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.08, 0.7, 0.08, wood, tx + a * (tl / 2 - 0.12), 0.35, tz + b * 0.42);
      cyl(g, 0.08, 0.1, 0.03, brass, tx, 0.79, tz, 12); cyl(g, 0.015, 0.015, 0.34, brass, tx, 0.95, tz, 6);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.17, 0.12, 16, 1, false, 0, Math.PI), green); sh.rotation.z = Math.PI / 2; sh.position.set(tx, 1.12, tz); g.add(sh); glows.push({ x: tx, y: 1.05, z: tz, c: 1 });
      stackAt.push([tx + 0.7, 0.775, tz + 0.1]);
      rects.push(Fm.rectW(tx - tl / 2, tx + tl / 2, tz - 0.53, tz + 0.53));
      for (const side of [-1, 1]) {
        const sz = tz + side * 1.12, ry = side > 0 ? Math.PI : 0;
        sofa2(LEATH[(li++) % LEATH.length], tx, sz, ry);
        rects.push(Fm.rectW(tx - 1.05, tx + 1.05, sz - 0.12 + side * 0.28, sz + 0.12 + side * 0.28));
        for (const k of [-0.42, 0.42]) seats.push({ id: `lib:t:${Math.round(tx)}:${Math.round(-tz)}:${side}:${k > 0 ? 1 : 0}`, ...Fm.toW(tx + k, sz - side * 0.06), ry: Fm.ryW(side > 0 ? Math.PI : 0), out: -1.0 });
      }
    } yield;
  } yield;
  // 천장 펜던트(놋쇠 갓 + 주황 전구) — 1층 위·계단 위·2층 위, 많이
  const shadeM = M('#8a5a2a', { side: THREE.DoubleSide, rough: 0.35, metal: 0.6 }), bulbM = M('#ffd7a0', { emissive: '#ffb060', ei: 2.6, tm: false }), cordM = M('#222');
  // 샹들리에(놋쇠 고리 두 겹 + 촛불 + 크리스털 방울, 위에 금 메달리온): 열람 구역 위 큰 것 셋 + 책장계단 위 둘
  const medM = M('#ecd9a4', { rough: 0.5, emissive: '#c99a3a', ei: 0.35 });
  const chT = { gold: M('#d9ad38', { rough: 0.28, metal: 0.9 }), candle: M('#fffaf0', { rough: 0.6, emissive: '#fff3d6', ei: 0.6 }), crystal: M('#ffffff', { rough: 0.05, metal: 0.2, emissive: '#ffe9c0', ei: 0.7 }) };
  for (const [x, z, sc] of [[-9.4, -5.85, 1.7], [9.4, -5.85, 1.7], [0, -5.3, 1.35], [-8.4, -16.5, 1.35], [8.4, -16.5, 1.35]]) {
    chandelier(g, x, CE - 0.45, z, sc, chT, glows);
    const md = new THREE.Mesh(new THREE.CylinderGeometry(0.9 * sc, 0.75 * sc, 0.08, 40), medM); md.position.set(x, CE - 0.47, z); g.add(md);
    yield;
  } yield;
  const PEND = [
    [-5, -15.5, CE - 2.8], [5, -15.5, CE - 2.8], [0, -12, CE - 3.2], [0, -18, CE - 2.6],
    [0, -23, CE - 2.4], [-7, -23, CE - 2.4], [7, -23, CE - 2.4], [-14, -23, CE - 2.4], [14, -23, CE - 2.4], [-IW + SW / 2, -9, CE - 2.4], [IW - SW / 2, -9, CE - 2.4], [-IW + SW / 2, -17, CE - 2.4], [IW - SW / 2, -17, CE - 2.4]];
  for (const [x, z, y] of PEND) {
    box(g, 0.015, CE - y, 0.015, cordM, x, (CE + y) / 2, z);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.36, 24, 1, true), shadeM); sh.position.set(x, y - 0.14, z); g.add(sh);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), bulbM); b.position.set(x, y - 0.3, z); g.add(b); glows.push({ x, y: y - 0.36, z });
    yield;
  } yield;
  // 플로어 스탠드(빈백 옆, 크림 갓) + 러그 + 화분
  const lampShade = M('#fbe3b8', { emissive: '#ffb468', ei: 1.4, side: THREE.DoubleSide }), stand = M('#3a2a1a', { rough: 0.4, metal: 0.5 });
  const floorLamp = (x, y, z) => { cyl(g, 0.16, 0.18, 0.03, stand, x, y + 0.015, z, 16); cyl(g, 0.015, 0.015, 1.45, stand, x, y + 0.75, z, 6); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.3, 20, 1, true), lampShade); sh.position.set(x, y + 1.5, z); g.add(sh); glows.push({ x, y: y + 1.45, z }); };
  TIERS.forEach(([z0, , h]) => { for (const s of [-1, 1]) floorLamp(s * (IW - SW - 0.35), h, z0 - 0.5); }); yield;
  for (const s of [-1, 1]) { floorLamp(s * (IW - SW - 0.35), F2, TEND - 0.5); yield; } yield;
  rug(0, 0, -5.4, 3.4, 8.2, rt2);
  let pSeed = 0; const plant = (x, y, z, k = 1) => { const p = fiddlePlant(pSeed++, k * 1.05); p.position.set(x, y, z); g.add(p); }; // 떡갈고무나무 화분(plant.js)
  for (const [x, z] of [[-3.2, -1.2], [3.2, -1.2], [-17.0, -1.6], [17.0, -1.6], [-2.6, -10.3], [2.6, -10.3]]) plant(x, 0, z, 1.2); yield;
  for (const s of [-1, 1]) { plant(s * (AIS + 0.35), F2, TEND - 0.4, 0.9); yield; } yield;
  // 바닥에 쌓은 책 무더기
  const stack = (x, y, z, n, seed) => { const r = rng(seed); let yy = y; for (let i = 0; i < n; i++) { const t = 0.04 + r() * 0.03; const b = box(g, 0.3 + r() * 0.1, t, 0.22 + r() * 0.06, M(PAL[Math.floor(r() * PAL.length)], { rough: 0.7 }), x + (r() - 0.5) * 0.05, yy + t / 2, z + (r() - 0.5) * 0.05); b.rotation.y = (r() - 0.5) * 0.5; yy += t; } };
  stackAt.forEach(([x, y, z], i) => stack(x, y, z, 2 + (i % 4), 11 + i));
  return { seats, glows, rects, shelves };
}

// 간판 책꽂이의 거대한 책(바깥): 틈 없이 빼곡히, 높이·두께·깊이·색이 다르고 가끔 눕혀 쌓고 끝은 기댐
function* signBooks(g) {
  const r = rng(404), geo = bookGeo(), per = [[], [], [], []], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const put = (x, y, w, h, d, lean, lying) => {
    v.set(x, y, 0.14); if (lying) { e.set(0, 0, 0); sc.set(h, w, d); } else { e.set(0, 0, lean); sc.set(w, h, d); }
    q.setFromEuler(e); m4.compose(v, q, sc); col.set(PAL[Math.floor(r() * PAL.length)]); col.offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08);
    per[Math.floor(r() * 4)].push(m4.clone(), col.clone());
  };
  for (const S of SIGN_SHELVES) {
    let a = 0; const L = S.len, at = (t) => S.x0 + S.dir * t;
    while (a < L - 0.1) {
      if (r() < 0.035 && L - a > 1.2) { // 눕혀 쌓은 책 더미
        const n = 4 + Math.floor(r() * 3), hh = 0.55 + r() * 0.15; let y = S.y0;
        for (let i = 0; i < n; i++) { const t = Math.min(0.12, (S.hgt - 0.04) / n) * (0.7 + r() * 0.3); put(at(a + hh / 2 + (r() - 0.5) * 0.06), y, t, hh, 0.42 + r() * 0.1, 0, true); y += t; }
        a += hh + 0.02; continue;
      }
      const w = 0.06 + r() * 0.1 + (r() < 0.1 ? 0.07 : 0), h = S.hgt * (0.8 + r() * 0.19), d = 0.4 + r() * 0.14;
      const last = a + w > L - 0.25, lean = last ? -S.dir * (0.18 + r() * 0.12) : 0;
      put(at(a + w / 2) + (last ? S.dir * h * Math.sin(Math.abs(lean)) * 0.5 : 0), S.y0, w, h, d, lean, false);
      a += w + 0.002 + r() * 0.005; if (last) break;
    } yield;
  } yield;
  per.forEach((list, k) => {
    const n = list.length / 2; if (!n) return;
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: SPINES[k], roughness: 0.7 }), n);
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, list[i * 2]); im.setColorAt(i, list[i * 2 + 1]); }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); g.add(im);
  });
}
// 책장 칸마다 책을 채운다: 두께·높이·깊이·색·무늬가 다르고, 끝은 기울고, 가끔 눕혀 쌓고, 가끔 빈 칸
function* fillBooks(room, shelves) {
  const r = rng(77), geo = bookGeo(), per = [[], [], [], []], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
  const put = (S, along, y, dep, w, h, d, lean, lying) => {
    const k = Math.floor(r() * 4);
    v.set(S.ox + S.ux * along + S.nx * dep, y, S.oz + S.uz * along + S.nz * dep);
    if (lying) { e.set(0, S.ry, 0, 'YXZ'); sc.set(h, w, d); } else { e.set(0, S.ry, lean, 'YXZ'); sc.set(w, h, d); }
    q.setFromEuler(e); m4.compose(v, q, sc);
    col.set(PAL[Math.floor(r() * PAL.length)]); col.offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.1, (r() - 0.5) * 0.08);
    per[k].push(m4.clone(), col.clone());
  };
  for (const S of shelves) for (let j = 0; j < S.nRow; j++) {
    const yb = S.y0 + 0.068 + j * S.rowH, clear = S.rowH - 0.05;
    for (let b = 0; b < S.bayN; b++) {
      const a0 = b * S.bay + 0.04, a1 = (b + 1) * S.bay - 0.04; let a = a0;
      if (r() < 0.04) continue; // 빈 칸
      while (a < a1 - 0.03) {
        const roll = r();
        if (roll < 0.035 && a1 - a > 0.3) { // 눕혀 쌓은 책
          const n = 2 + Math.floor(r() * 4), hh = 0.2 + r() * 0.08; let y = yb;
          for (let i = 0; i < n; i++) { const t = 0.03 + r() * 0.025; put(S, a + hh / 2 + (r() - 0.5) * 0.02, y, 0.04, t, hh, 0.18 + r() * 0.05, 0, true); y += t; }
          a += hh + 0.03; continue;
        }
        if (roll < 0.06) { a += 0.05 + r() * 0.12; continue; } // 틈
        const w = 0.022 + r() * 0.05 + (r() < 0.15 ? 0.03 : 0), h = Math.min(clear, clear * (0.6 + r() * 0.36)), d = 0.16 + r() * 0.1;
        const lean = a + w > a1 - 0.08 && r() < 0.5 ? 0.12 + r() * 0.2 : 0;
        put(S, a + w / 2, yb, 0.3 - d + 0.02 * r(), w, h, d, lean, false);
        a += w + 0.002 + r() * 0.004;
      }
    }
  } yield;
  const meshes = [];
  for (const [k, list] of per.entries()) {
    const n = list.length / 2; if (!n) continue;
    const mat = new THREE.MeshStandardMaterial({ map: SPINES[k], roughness: 0.75 });
    const im = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, list[i * 2]); im.setColorAt(i, list[i * 2 + 1]); }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.receiveShadow = false; im.castShadow = false;
    room.add(im); meshes.push(im);
    yield;
  }
  return meshes.reduce((s, m) => s + m.count, 0);
}

export function* buildLibrary(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(LIB.x, 0, LIB.Z0); ext.rotation.y = Fm.ryW(0); statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); dyn.rotation.y = Fm.ryW(0); scene.add(dyn);
  const ex = yield* exterior(ext, dyn); yield* signBooks(dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.rotation.y = Fm.ryW(0); room.name = 'library'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = yield* interior(inner);
  const flat = yield* flattenSteps(inner); room.remove(inner); yield; room.add(flat);
  const nBooks = yield* fillBooks(room, inn.shelves);
  if (BAGS.length) room.add(bagMesh());
  const gm = new THREE.PointsMaterial({ map: glowTex(), size: 1.3, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#ffe3a8' });
  room.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(inn.glows.map((q) => new THREE.Vector3(q.x, q.y, q.z))), gm));
  const out = { seats: inn.seats, colliders: ex.cols, rects: [...Fm.wallRects(), ...inn.rects], labels: [{ n: '도서관', ...Fm.toW(0, -D / 2) }], rooms: [room], books: nBooks }; yield;
  // 책장 조준(책 고르기): 실제 책이 꽂힌 책장 면마다 세계 상자
  const shelfBoxes = inn.shelves.map((S) => { const len = S.bayN * S.bay, bx = new THREE.Box3(), v = new THREE.Vector3();
    for (const al of [0, len]) for (const dp of [0, 0.36]) for (const y of [S.y0, S.y0 + S.nRow * S.rowH + 0.1]) { const w = Fm.toW(S.ox + S.ux * al + S.nx * dp, S.oz + S.uz * al + S.nz * dp); bx.expandByPoint(v.set(w.x, y, w.z)); } return bx; });
  const _h = new THREE.Vector3();
  out.shelf = (ray, P) => {
    if (!room.visible || !Fm.inside(P.x, P.z)) return null;
    let best = null, bd = P.sit ? 7 : 2.6; // 앉아 있으면(소파·빈백) 좀 멀어도 조준한 책장을 고를 수 있다
    for (const bx of shelfBoxes) { if (!ray.intersectBox(bx, _h)) continue; const d = _h.distanceTo(ray.origin); if (d < bd + 2.5 && Math.hypot(_h.x - P.x, _h.z - P.z) < bd) { bd = Math.hypot(_h.x - P.x, _h.z - P.z); best = { kind: 'shelf', side: Fm.toL(_h.x, _h.z).lx < 0 ? 'ko' : 'en' }; } }
    return best;
  }; yield;
  out.clampWalk = Fm.clampWalk; out.inside = Fm.inside; out.camBox = Fm.camBox; out.ground = libGround; out.Fm = Fm;
  // 가까울 때만 켜는 주황 실제 빛(개수는 늘 같게, 세기만)
  const lights = [[-8, 4.2, -6.5], [8, 4.2, -6.5], [0, 7.5, -17]].map(([lx, y, lz]) => { const w = Fm.toW(lx, lz); return { x: w.x, y, z: w.z }; }); // lightpool.js 후보
  let open = 0;
  out.showNear = (cx, cz) => { room.visible = roomSeen(Fm.box, cx, cz, Math.hypot(cx - LIB.x, cz - LIBC.z) < 100); };
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.8 && Math.abs(L.lz) < 2.8 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 5);
    for (const { L: lf, s } of ex.leaves) lf.position.x = s * (DOOR / 2 + open * (DOOR - 0.15));
    gm.opacity = 0.7 + 0.3 * (NOW.night || 0); ex.glassM.emissiveIntensity = 0.05 + 0.75 * (NOW.lamp ?? NOW.night ?? 0);
    const near = room.visible && P && Math.hypot(P.x - LIB.x, P.z - LIBC.z) < 30; lights.forEach((l, i) => offer('lib:' + i, l.x, l.y, l.z, '#ffa654', near ? 16 : 0, 22, 1.5, 3));
  };
  return out;
}
