// 도서관(2층, 남쪽 줄 lots 'library', 앞면이 공원(북쪽)). 폭 42m·깊이 30m·높이 14m.
// 바깥: 흰 벽 + 위 진갈색 띠(#51320D)에 흰 LIBRARY(Space Grotesk Bold) + 양옆 컬러 책등 묶음, 짙은 틀(#392413) 2중 창 두 줄,
//       가운데 아래 투명 2짝 유리문(틀 #A2C4C9, 다가가면 옆으로 열림).
// 안: 벽이란 벽은 모두 책장(호두나무 판·칸막이 + 실제로 꽂힌 입체 책: 두께·높이·깊이·색·띠 무늬가 다르고, 끝은 기울고, 가끔 눕혀 쌓음 — InstancedMesh).
//     1층 앞은 열람실(긴 열람 탁자·초록 갓 스탠드·의자, 사서 데스크, 라운지 암체어), 가운데는 뒤로 오르는 책장계단 4단(#AE9765, 앞면은 책장,
//     단마다 둥근 쿠션 소파 열: 노랑·초록·주황·파랑·검정·분홍), 가운데 통로 계단으로 올라 2층 뒤 복도로 이어짐.
//     2층: 흰 ㄷ자 복도(양옆·뒤) + 흰 난간, 벽 책장 위까지 + 바퀴 달린 사다리. 높은 천장 들보 + 큰 펜던트.
// 좌표: bkit frame(rot 1): local 앞면 z=0, 안쪽 -z, 세계 = (x - lx, Z0 - lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { flatten } from './aquarium.js';
import { NOW } from './daytime.js';
import { Q } from './quality.js';
import { lotMid } from './lots.js';
import { tex, M, box, cyl, plane, textTex, glowTex, frame, rng, rbox } from './bkit.js';

const W = 21, D = 30, H = 14, F2 = 5.0, IW = W - 0.46, IB = -D + 0.46, SW = 3.0, SIDE_Z = -4, CE = H - 1.4;
const TR = 1.25, TD = 2.6, T0 = -11, NT = 4; // 책장계단: 단 높이·깊이·첫 단 앞, 단 수(맨 위 = 2층 높이)
const TIERS = Array.from({ length: NT }, (_, i) => [T0 - i * TD, T0 - (i + 1) * TD, (i + 1) * TR]); // [앞 z, 뒤 z, 윗면 높이]
const TEND = T0 - NT * TD;
const AIS = 1.1, STEP_N = 20, STEP_R = F2 / STEP_N, STEP_RUN = (T0 - TEND) / STEP_N; // 가운데 통로 계단
const DOOR = 1.5, DH = 3.6;
const LIB = { x: lotMid('library'), Z0: PARK.z1 + 24.5 };
const Fm = frame({ x: LIB.x, Z0: LIB.Z0, rot: 1, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: CE - 0.2 });
const BOOK = ['#CC0000', '#0B5394', '#F1C232', '#F3F3F3', '#6AA84F', '#999999', '#E69138', '#3a2a1a'];
const LITE = Q.touch || Q.tier === 'low';

// 발밑 높이(local)
function groundL(lx, lz) {
  const ax = Math.abs(lx);
  if (lz > -0.3 || lz < -D || ax > W) return 0;
  if (ax > IW - SW) return lz < SIDE_Z ? F2 : 0;
  if (lz < TEND) return F2;
  if (ax < AIS && lz < T0) return Math.min(F2, (Math.floor((T0 - lz) / STEP_RUN) + 1) * STEP_R);
  for (const [z0, z1, h] of TIERS) if (lz <= z0 && lz > z1) return h;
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

// 사다리꼴 없이 둥근 쿠션 소파: 받침 + 앉는 방석 둘 + 등 쿠션 둘 + 팔걸이 + 나무 다리
function sofa(p, c, x, y, z) {
  const m = M(c, { rough: 0.85 }), dk = M(new THREE.Color(c).multiplyScalar(0.72), { rough: 0.85 }), leg = M('#3b2416', { rough: 0.5 });
  const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
  rbox(g, 1.7, 0.22, 0.86, 0.06, dk, 0, 0.21, 0);
  for (const s of [-1, 1]) { rbox(g, 0.68, 0.17, 0.66, 0.07, m, s * 0.36, 0.39, 0.06); const b = rbox(g, 0.68, 0.5, 0.2, 0.08, m, s * 0.36, 0.66, -0.3); b.rotation.x = -0.14; rbox(g, 0.18, 0.42, 0.84, 0.07, dk, s * 0.83, 0.43, 0); }
  rbox(g, 1.5, 0.42, 0.14, 0.05, dk, 0, 0.55, -0.38);
  for (const sx of [-0.74, 0.74]) for (const sz of [-0.32, 0.32]) cyl(g, 0.025, 0.018, 0.1, leg, sx, 0.05, sz, 8);
}
function armchair(p, c, x, z, ry) {
  const m = M(c, { rough: 0.8 }), dk = M(new THREE.Color(c).multiplyScalar(0.75), { rough: 0.8 }), leg = M('#3b2416', { rough: 0.5 });
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  rbox(g, 0.86, 0.24, 0.8, 0.06, dk, 0, 0.26, 0); rbox(g, 0.62, 0.15, 0.62, 0.06, m, 0, 0.44, 0.05);
  const b = rbox(g, 0.78, 0.62, 0.18, 0.08, m, 0, 0.72, -0.32); b.rotation.x = -0.12;
  for (const s of [-1, 1]) rbox(g, 0.14, 0.4, 0.78, 0.06, dk, s * 0.38, 0.5, 0);
  for (const sx of [-0.36, 0.36]) for (const sz of [-0.32, 0.32]) cyl(g, 0.025, 0.018, 0.14, leg, sx, 0.07, sz, 8);
}

function exterior(g, dyn) {
  const white = M('#ffffff', { rough: 0.6 }), band = M('#51320D', { rough: 0.7 }), fr = M('#392413', { rough: 0.6 }), dfr = M('#A2C4C9', { rough: 0.35, metal: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: '#bcd6e6', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
  const winGlass = M('#9ec1d6', { rough: 0.1, metal: 0.4 });
  const E = W - 0.03; // 겉벽을 구획 경계 안쪽으로
  // 벽(앞벽은 문 자리만 비움) + 지붕
  const sh = new THREE.Shape(); sh.moveTo(-E, 0); sh.lineTo(-DOOR - 0.15, 0); sh.lineTo(-DOOR - 0.15, DH + 0.15); sh.lineTo(DOOR + 0.15, DH + 0.15); sh.lineTo(DOOR + 0.15, 0); sh.lineTo(E, 0); sh.lineTo(E, H); sh.lineTo(-E, H); sh.closePath();
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false }), white); front.position.z = -0.4; front.castShadow = front.receiveShadow = true; g.add(front);
  box(g, 0.4, H, D - 0.4, white, -E + 0.2, H / 2, -D / 2 - 0.2); box(g, 0.4, H, D - 0.4, white, E - 0.2, H / 2, -D / 2 - 0.2); box(g, 2 * E - 0.8, H, 0.4, white, 0, H / 2, -D + 0.2);
  box(g, 2 * E - 0.02, 0.4, D - 0.42, M('#e9e6e1'), 0, H + 0.2, -D / 2 - 0.21);
  box(g, 2 * E + 0.02, 0.35, 0.5, white, 0, 0.17, 0.1); // 밑단
  // 위 진갈색 띠 + LIBRARY + 책등 묶음
  const BY = H - 1.6, BH = 2.6;
  box(g, 2 * E + 0.02, BH, 0.3, band, 0, BY, 0.12);
  const lt = textTex('LIBRARY', { w: 1024, h: 192, font: '700 150px "Space Grotesk", Inter, system-ui, sans-serif', color: '#ffffff' });
  plane(g, 11.6, 2.16, new THREE.MeshBasicMaterial({ map: lt, transparent: true, toneMapped: false }), 0, BY, 0.28);
  const r = rng(29);
  for (const side of [-1, 1]) for (const gi of [0, 1, 2]) {
    let bx = side * (8.0 + gi * 4.0); const n = 8;
    for (let i = 0; i < n; i++) {
      const bw = 0.26 + r() * 0.16, bh = 1.3 + r() * 0.7, c = BOOK[i % 7], tilt = i === n - 1 ? side * 0.22 : 0;
      const b = box(g, bw, bh, 0.16, M(c, { rough: 0.6 }), bx, BY - BH / 2 + 0.3 + bh / 2, 0.33); b.rotation.z = -tilt;
      box(g, bw * 0.8, 0.05, 0.02, M('#ffffff', { rough: 0.5, transparent: true, opacity: 0.6 }), bx, BY - BH / 2 + 0.3 + bh * 0.8, 0.42).rotation.z = -tilt;
      bx += side * (bw + 0.04);
    }
  }
  // 2중 창(짙은 틀) 두 줄
  const win = (cx, cy) => {
    for (const s of [-1, 1]) {
      const px = cx + s * 0.95;
      box(g, 1.8, 2.9, 0.12, fr, px, cy, 0.06); box(g, 1.5, 2.6, 0.05, winGlass, px, cy, 0.1);
      box(g, 0.08, 2.6, 0.08, fr, px, cy, 0.13); box(g, 1.5, 0.08, 0.08, fr, px, cy, 0.13);
    }
    box(g, 4.0, 0.16, 0.32, fr, cx, cy - 1.55, 0.16);
  };
  for (const s of [-1, 1]) for (const x of [6.2, 11.4, 16.6]) { win(s * x, 2.9); win(s * x, 8.4); }
  win(0, 8.4);
  // 유리문 2짝(틀 #A2C4C9) — 짝은 움직인다, 안팎 모두 보이게
  box(g, 2 * DOOR + 0.3, 0.15, 0.3, dfr, 0, DH + 0.07, 0.05); for (const s of [-1, 1]) box(g, 0.15, DH, 0.3, dfr, s * (DOOR + 0.07), DH / 2, 0.05);
  const leaves = [-1, 1].map((s) => {
    const L = new THREE.Group(); L.position.set(s * DOOR / 2, 0, -0.2); dyn.add(L);
    box(L, DOOR, 0.1, 0.07, dfr, 0, 0.05, 0); box(L, DOOR, 0.1, 0.07, dfr, 0, DH - 0.05, 0); box(L, 0.08, DH, 0.07, dfr, -DOOR / 2 + 0.04, DH / 2, 0); box(L, 0.08, DH, 0.07, dfr, DOOR / 2 - 0.04, DH / 2, 0);
    plane(L, DOOR - 0.16, DH - 0.2, glass, 0, DH / 2, 0).renderOrder = 4;
    for (const z of [0.05, -0.05]) box(L, 0.04, 1.0, 0.05, M('#d8dde0', { metal: 0.8, rough: 0.3 }), -s * (DOOR / 2 - 0.2), 1.1, z);
    return { L, s };
  });
  return { leaves };
}

function interior(g) {
  const seats = [], glows = [], rects = [], shelves = [];
  const wood = M('#4a2f1c', { rough: 0.6 }), woodD = M('#2c1a0c', { rough: 0.8 }), tan = M('#AE9765', { rough: 0.7 }), white = M('#ffffff', { rough: 0.55 });
  const floorM = new THREE.MeshStandardMaterial({ map: tex(1024, 1024, (x, w, h) => { // 참나무 헤링본
    const r = rng(41), s = 64, l = 256; x.fillStyle = '#b8955f'; x.fillRect(0, 0, w, h);
    for (let j = -4; j < 20; j++) for (let i = -4; i < 20; i++) for (const d of [0, 1]) {
      const c = 0.86 + r() * 0.2, cx = i * s * 2 + d * s, cy = j * s * 2 + i * s * 0; x.save(); x.translate(cx, cy + (d ? s : 0)); x.rotate(d ? -Math.PI / 4 : Math.PI / 4);
      x.fillStyle = `rgb(${190 * c | 0},${150 * c | 0},${98 * c | 0})`; x.fillRect(0, 0, l * 0.5, s * 0.62); x.strokeStyle = 'rgba(70,40,15,.35)'; x.lineWidth = 2; x.strokeRect(0, 0, l * 0.5, s * 0.62);
      for (let k = 0; k < 5; k++) { x.fillStyle = `rgba(90,55,20,${0.06 + r() * 0.06})`; x.fillRect(r() * l * 0.5, r() * s * 0.6, 20 + r() * 40, 1.2); } x.restore();
    }
  }, [10, 7]), roughness: 0.45 });
  // 바닥·천장(들보)·벽 바탕
  const fl = plane(g, 2 * IW, D - 0.9, floorM, 0, 0.02, -D / 2); fl.rotation.x = -Math.PI / 2;
  const ce = plane(g, 2 * IW, D - 0.9, M('#f2eee6', { rough: 0.9, emissive: '#8a8478', ei: 0.55 }), 0, CE, -D / 2); ce.rotation.x = Math.PI / 2;
  for (let z = -2.5; z > -D + 1; z -= 3.4) box(g, 2 * IW, 0.45, 0.3, wood, 0, CE - 0.22, z);
  for (const s of [-1, 1]) box(g, 0.3, 0.45, D - 0.9, wood, s * (IW - 0.15), CE - 0.22, -D / 2);
  // 앞벽 안쪽 면: 문 자리(문 + 문틀)는 비우고, 위에 그림 책장 대신 진갈색 판
  for (const s of [-1, 1]) { const w = IW - DOOR - 0.3; plane(g, w, CE, woodD, s * (DOOR + 0.3 + w / 2), CE / 2, -0.42, Math.PI); }
  plane(g, 2 * DOOR + 0.6, CE - DH - 0.3, woodD, 0, DH + 0.3 + (CE - DH - 0.3) / 2, -0.42, Math.PI);
  for (const s of [-1, 1]) box(g, 0.22, DH + 0.3, 0.12, wood, s * (DOOR + 0.19), (DH + 0.3) / 2, -0.47); box(g, 2 * DOOR + 0.6, 0.3, 0.12, wood, 0, DH + 0.15, -0.47);
  // 책장 한 벽: 시작점 o(local) 에서 u 방향(수평 단위)으로 len, 높이 y0..y1. 앞(방 쪽) = (-u.z, 0, u.x)
  const shelf = (ox, oz, ux, uz, len, y0, y1, real = true) => {
    const nx = -uz, nz = ux, cx = ox + ux * len / 2, cz = oz + uz * len / 2, DEP = 0.34, ry = Math.atan2(nx, nz);
    const at = (along, y, dep, w, h, d, m) => { const b = box(g, w, h, d, m, ox + ux * along + nx * dep, y, oz + uz * along + nz * dep); b.rotation.y = ry; return b; };
    at(len / 2, (y0 + y1) / 2, 0.01, len, y1 - y0, 0.02, woodD); // 뒤판
    const rowH = 0.42, nRow = Math.max(1, Math.floor((y1 - y0 - 0.1) / rowH));
    const bayN = Math.max(1, Math.round(len / 1.05)), bay = len / bayN;
    for (let k = 0; k <= bayN; k++) at(k * bay, (y0 + y1) / 2, DEP / 2, 0.05, y1 - y0, DEP, wood);
    for (let j = 0; j <= nRow; j++) at(len / 2, y0 + 0.05 + j * rowH, DEP / 2, len, 0.035, DEP, wood);
    at(len / 2, y0 + 0.03, DEP - 0.01, len, 0.08, 0.02, wood);
    if (!real) { const t = bookTex(4, Math.round(len * 13 + y0 * 7)); t.wrapS = THREE.RepeatWrapping; t.repeat.set(Math.max(1, len / 3), 1); const p = plane(g, len, nRow * rowH, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), cx + nx * 0.06, y0 + 0.07 + nRow * rowH / 2, cz + nz * 0.06); p.rotation.y = ry; return; }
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
    const mx = s * (IW - SW); if (s < 0) wall(mx, SIDE_Z, 0, -1, SIDE_Z - T0, 0, F2 - 0.1); else wall(mx, T0, 0, 1, SIDE_Z - T0, 0, F2 - 0.1);
  }
  wall(-IW, IB, 1, 0, 2 * IW, F2, CE - 0.25);
  // 2층 옆 복도 덩어리(아래는 나무) + 흰 바닥 판 + 앞 끝 판
  for (const s of [-1, 1]) {
    const cx = s * (IW - SW / 2), len = SIDE_Z - IB;
    box(g, SW, F2, len, woodD, cx, F2 / 2, (SIDE_Z + IB) / 2);
    box(g, SW + 0.04, 0.16, len + 0.04, white, cx, F2 - 0.06, (SIDE_Z + IB) / 2);
    box(g, SW, F2 - 0.2, 0.06, wood, cx, F2 / 2 - 0.1, SIDE_Z + 0.03);
    // 난간: 안쪽 가장자리(맨 위 단 앞까지) + 앞 끝
    const rx = s * (IW - SW), rz0 = SIDE_Z, rz1 = TIERS[NT - 1][0];
    box(g, 0.07, 0.07, rz0 - rz1, white, rx, F2 + 1.0, (rz0 + rz1) / 2); box(g, 0.08, 0.1, rz0 - rz1, white, rx, F2 + 0.05, (rz0 + rz1) / 2);
    for (let z = rz0; z >= rz1; z -= 0.45) box(g, 0.04, 1.0, 0.04, white, rx, F2 + 0.5, z);
    box(g, SW, 0.07, 0.07, white, cx, F2 + 1.0, SIDE_Z); for (let k = 0; k <= 6; k++) box(g, 0.04, 1.0, 0.04, white, s * (IW - SW + k * SW / 6), F2 + 0.5, SIDE_Z);
    rects.push({ ...Fm.rectW(rx - 0.12, rx + 0.12, rz1, rz0), yMin: F2 - 0.4 }, { ...Fm.rectW(Math.min(s * IW, s * (IW - SW)), Math.max(s * IW, s * (IW - SW)), SIDE_Z - 0.12, SIDE_Z + 0.12), yMin: F2 - 0.4 });
    // 아래층에서는 2층 덩어리가 벽(위로 튀어 오르지 않게)
    rects.push({ ...Fm.rectW(Math.min(s * IW, rx), Math.max(s * IW, rx), IB, SIDE_Z), yMax: F2 - 0.5 });
    // 바퀴 달린 사다리 둘(2층 벽 책장)
    for (const lz of [-9, -20]) { const lg = new THREE.Group(); lg.position.set(s * (IW - 0.75), F2, lz); lg.rotation.z = -s * 0.22; g.add(lg); for (const k of [-0.25, 0.25]) box(lg, 0.06, 4.6, 0.06, wood, 0, 2.3, k); for (let i = 1; i < 12; i++) box(lg, 0.04, 0.04, 0.5, wood, 0, i * 0.38, 0); }
  }
  // 2층 뒤 복도(나무 덩어리 + 흰 판)
  box(g, 2 * (IW - SW), F2, TEND - IB, woodD, 0, F2 / 2, (TEND + IB) / 2); box(g, 2 * IW, 0.16, TEND - IB + 0.02, white, 0, F2 - 0.06, (TEND + IB) / 2);
  // 책장계단: 윗면(나무) + 앞면(책장) + 소파
  const SOF = ['#E0A82E', '#6AA84F', '#E07B39', '#2F5C9E', '#2b2b2e', '#C9737A', '#3F7F6F', '#8A5A9E'];
  const nSofa = Math.floor((IW - SW - AIS - 0.6) / 3.1), sofaX = (s, k) => s * (AIS + 1.5 + k * ((IW - SW - AIS - 3.0) / Math.max(1, nSofa - 1)));
  let si = 0;
  TIERS.forEach(([z0, z1, h], ti) => {
    for (const s of [-1, 1]) {
      const x0 = s * AIS, x1 = s * (IW - SW), cx = (x0 + x1) / 2, w = Math.abs(x1 - x0);
      box(g, w, h, z0 - z1, tan, cx, h / 2, (z0 + z1) / 2);
      box(g, w + 0.02, 0.08, z0 - z1 + 0.02, tan, cx, h - 0.04, (z0 + z1) / 2);
      if (s < 0) shelf(x1, z0, 1, 0, w, h - TR, h - 0.08); else shelf(x0, z0, 1, 0, w, h - TR, h - 0.08);
      for (let k = 0; k < nSofa; k++) {
        const sx = sofaX(s, k), sz = z0 - 0.85;
        sofa(g, SOF[(si++) % SOF.length], sx, h, sz);
        seats.push({ id: `lib:${ti}:${s}:${k}`, ...Fm.toW(sx, sz + 0.05), ry: Fm.ryW(0), out: -0.6 });
      }
    }
  });
  // 맨 위(2층 뒤 복도 앞쪽)도 소파 한 줄
  for (const s of [-1, 1]) for (let k = 0; k < nSofa; k++) { const sx = sofaX(s, k), sz = TEND - 0.85; sofa(g, SOF[(si++) % SOF.length], sx, F2, sz); seats.push({ id: `lib:${NT}:${s}:${k}`, ...Fm.toW(sx, sz + 0.05), ry: Fm.ryW(0), out: -0.6 }); }
  // 가운데 통로 계단(흰 디딤판)
  for (let i = 0; i < STEP_N; i++) { const zf = T0 - i * STEP_RUN, h = (i + 1) * STEP_R; box(g, 2 * AIS, h, STEP_RUN, wood, 0, h / 2, zf - STEP_RUN / 2); box(g, 2 * AIS + 0.02, 0.05, STEP_RUN + 0.02, white, 0, h - 0.025, zf - STEP_RUN / 2); }
  // 1층 열람실: 긴 열람 탁자 둘(초록 갓 스탠드·의자 여섯씩) + 사서 데스크 + 라운지 암체어
  const green = M('#1f5a3a', { rough: 0.3, metal: 0.2 }), brass = M('#c9a23a', { rough: 0.3, metal: 0.8 }), chairM = M('#5a3b22', { rough: 0.6 });
  for (const s of [-1, 1]) {
    const tx = s * 8.5, tz = -6.6, tl = 5.2;
    rbox(g, tl, 0.07, 1.3, 0.02, wood, tx, 0.77, tz); for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.08, 0.74, 0.08, wood, tx + a * (tl / 2 - 0.2), 0.37, tz + b * 0.5);
    for (const lx of [-1.3, 1.3]) { cyl(g, 0.09, 0.11, 0.03, brass, tx + lx, 0.82, tz, 12); cyl(g, 0.015, 0.015, 0.36, brass, tx + lx, 0.99, tz, 6); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.16, 0.12, 16, 1, false, 0, Math.PI), green); sh.rotation.z = Math.PI / 2; sh.position.set(tx + lx, 1.17, tz); g.add(sh); glows.push({ x: tx + lx, y: 1.1, z: tz, c: 1 }); }
    rects.push(Fm.rectW(tx - tl / 2, tx + tl / 2, tz - 0.65, tz + 0.65));
    for (const side of [-1, 1]) for (const k of [-1, 0, 1]) {
      const cx = tx + k * 1.6, cz = tz + side * 1.0;
      const cg = new THREE.Group(); cg.position.set(cx, 0, cz); cg.rotation.y = side > 0 ? 0 : Math.PI; g.add(cg);
      rbox(cg, 0.48, 0.06, 0.46, 0.02, chairM, 0, 0.46, 0); rbox(cg, 0.46, 0.5, 0.05, 0.02, chairM, 0, 0.75, 0.21); for (const a of [-1, 1]) for (const b of [-1, 1]) box(cg, 0.04, 0.45, 0.04, chairM, a * 0.2, 0.22, b * 0.19);
      seats.push({ id: `lib:t:${s}:${side}:${k}`, ...Fm.toW(cx, cz), ry: Fm.ryW(side > 0 ? Math.PI : 0), out: -0.6 });
    }
  }
  // 사서 데스크(왼쪽 앞, 호두나무 + 흰 상판 + 초록 스탠드)
  rbox(g, 4.0, 1.05, 0.95, 0.03, wood, -14, 0.52, -3.2); rbox(g, 4.1, 0.06, 1.05, 0.02, M('#f3efe6'), -14, 1.08, -3.2); rects.push(Fm.rectW(-16.1, -11.9, -3.75, -2.65));
  for (let i = 0; i < 4; i++) box(g, 0.22 + i * 0.02, 0.06, 0.3, M(PAL[i * 3], { rough: 0.6 }), -15.2, 1.14 + i * 0.06, -3.1);
  // 라운지(오른쪽 앞): 암체어 넷 + 둥근 탁자 + 러그
  { const rx = 14, rz = -3.4; const rug = plane(g, 5.2, 3.4, M('#7a2a2a', { map: tex(256, 160, (x, w, h) => { x.fillStyle = '#6e2427'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9a23a'; x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20); x.strokeStyle = 'rgba(233,226,208,.6)'; x.lineWidth = 2; x.strokeRect(20, 20, w - 40, h - 40); }), rough: 0.95 }), rx, 0.03, rz); rug.rotation.x = -Math.PI / 2;
    cyl(g, 0.5, 0.5, 0.05, wood, rx, 0.48, rz, 28); cyl(g, 0.06, 0.12, 0.46, wood, rx, 0.23, rz, 12); rects.push(Fm.rectW(rx - 0.5, rx + 0.5, rz - 0.5, rz + 0.5));
    [[-1.3, 0, Math.PI / 2], [1.3, 0, -Math.PI / 2], [0, -1.15, 0], [0, 1.15, Math.PI]].forEach(([dx, dz, ry], k) => { armchair(g, ['#2F5C9E', '#3F7F6F', '#C9737A', '#E0A82E'][k], rx + dx, rz + dz, ry); seats.push({ id: `lib:a:${k}`, ...Fm.toW(rx + dx, rz + dz), ry: Fm.ryW(ry), out: -0.6 }); }); }
  // 천장 펜던트(큰 갓) — 1층 위·2층 위
  for (const [x, z, y] of [[-8.5, -6.6, CE - 4.5], [8.5, -6.6, CE - 4.5], [0, -6, CE - 3.5], [-9, -15, CE - 3.0], [9, -15, CE - 3.0], [0, -24, CE - 2.4], [-14, -24, CE - 2.4], [14, -24, CE - 2.4]]) {
    box(g, 0.02, CE - y, 0.02, M('#222'), x, (CE + y) / 2, z);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.5, 24, 1, true), M('#51320D', { side: THREE.DoubleSide })); sh.position.set(x, y - 0.2, z); g.add(sh);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), M('#fff3d0', { emissive: '#fff3d0', ei: 2, tm: false })); b.position.set(x, y - 0.42, z); g.add(b); glows.push({ x, y: y - 0.48, z });
  }
  return { seats, glows, rects, shelves };
}

// 책장 칸마다 책을 채운다: 두께·높이·깊이·색·무늬가 다르고, 끝은 기울고, 가끔 눕혀 쌓고, 가끔 빈 칸
function fillBooks(room, shelves) {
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
  }
  const meshes = [];
  per.forEach((list, k) => {
    const n = list.length / 2; if (!n) return;
    const mat = new THREE.MeshStandardMaterial({ map: SPINES[k], roughness: 0.75 });
    const im = new THREE.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) { im.setMatrixAt(i, list[i * 2]); im.setColorAt(i, list[i * 2 + 1]); }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); im.receiveShadow = false; im.castShadow = false;
    room.add(im); meshes.push(im);
  });
  return meshes.reduce((s, m) => s + m.count, 0);
}

export function buildLibrary(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(LIB.x, 0, LIB.Z0); ext.rotation.y = Math.PI; statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); dyn.rotation.y = Math.PI; scene.add(dyn);
  const ex = exterior(ext, dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.rotation.y = Math.PI; room.name = 'library'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  const nBooks = fillBooks(room, inn.shelves);
  const gm = new THREE.PointsMaterial({ map: glowTex(), size: 1.0, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#ffe3a8' });
  room.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(inn.glows.map((q) => new THREE.Vector3(q.x, q.y, q.z))), gm));
  const out = { seats: inn.seats, colliders: [], rects: [...Fm.wallRects(), ...inn.rects], labels: [{ n: '도서관', ...Fm.toW(0, -D / 2) }], rooms: [room], books: nBooks };
  out.clampWalk = Fm.clampWalk; out.inside = Fm.inside; out.camBox = Fm.camBox; out.ground = libGround;
  let open = 0;
  out.showNear = (cx, cz) => { room.visible = Math.hypot(cx - LIB.x, cz - (LIB.Z0 + D / 2)) < 100; };
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.8 && Math.abs(L.lz) < 2.8 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 5);
    for (const { L: lf, s } of ex.leaves) lf.position.x = s * (DOOR / 2 + open * (DOOR - 0.15));
    gm.opacity = 0.55 + 0.35 * (NOW.night || 0);
  };
  return out;
}
