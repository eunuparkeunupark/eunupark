// 도서관(2층, 남쪽 줄 lots 'library', 앞면이 공원(북쪽)). 디자인 시안 그대로:
// 바깥: 흰 벽 + 위 진갈색 띠(#51320D)에 흰 LIBRARY(Space Grotesk Bold) + 양옆 컬러 책등 묶음 둘씩, 짙은 틀(#392413) 2중 창 다섯 쌍,
//       가운데 아래 투명 2짝 유리문(틀 #A2C4C9, 다가가면 옆으로 열림).
// 1층: 양옆·뒤 진갈색 책장, 가운데는 뒤로 오르는 책장계단 3단(#AE9765, 앞면은 책장, 단마다 사다리꼴 소파 여섯: 노랑·초록·주황 둘·파랑·검정),
//      가운데 통로 계단으로 올라 2층 뒤 복도로 이어짐. 앞쪽은 비어 있음(사서 데스크).
// 2층: 흰 ㄷ자 복도(양옆·뒤) + 흰 난간, 가운데는 뚫려 1층 책장계단을 내려다봄. 벽은 모두 책장.
// 좌표: bkit frame(rot 1): local 앞면 z=0, 안쪽 -z, 세계 = (x - lx, Z0 - lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { flatten } from './aquarium.js';
import { NOW } from './daytime.js';
import { lotMid } from './lots.js';
import { tex, M, box, plane, textTex, glowTex, frame, rng } from './bkit.js';

const W = 13, D = 20, H = 10, F2 = 4.2, IW = 12.6, IB = -19.6, SW = 2.4, SIDE_Z = -3;
const TIERS = [[-9, -11.6, 1.4], [-11.6, -14.2, 2.8], [-14.2, -16.6, 4.2]]; // [앞 z, 뒤 z, 윗면 높이]
const AIS = 0.9, STEP_R = 0.35, STEP_N = 12, STEP_RUN = (16.6 - 9) / STEP_N; // 가운데 통로 계단
const DOOR = 1.4, DH = 3.2;
const LIB = { x: lotMid('library'), Z0: PARK.z1 + 24.5 };
const Fm = frame({ x: LIB.x, Z0: LIB.Z0, rot: 1, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: H - 1.6 });
const BOOK = ['#CC0000', '#0B5394', '#F1C232', '#F3F3F3', '#6AA84F', '#999999', '#E69138', '#3a2a1a'];

// 발밑 높이(local)
function groundL(lx, lz) {
  const ax = Math.abs(lx);
  if (lz > -0.3 || lz < -D || ax > W) return 0;
  if (ax > IW - SW && ax <= W) return lz < SIDE_Z ? F2 : 0;
  if (lz < TIERS[2][1]) return F2;
  if (ax < AIS && lz < TIERS[0][0]) return Math.min(F2, (Math.floor((TIERS[0][0] - lz) / STEP_RUN) + 1) * STEP_R);
  for (const [z0, z1, h] of TIERS) if (lz <= z0 && lz > z1) return h;
  return 0;
}
export const libGround = (x, z) => { const L = Fm.toL(x, z); return groundL(L.lx, L.lz); };

function bookTex(rows, seed, w = 512, h = 512) {
  return tex(w, h, (x) => {
    const r = rng(seed); x.fillStyle = '#51320D'; x.fillRect(0, 0, w, h);
    const rh = h / rows;
    for (let j = 0; j < rows; j++) {
      const y = j * rh; x.fillStyle = '#3d2509'; x.fillRect(0, y + rh - 8, w, 8); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, y, w, 6);
      let cx = 6;
      while (cx < w - 8) {
        const bw = 7 + r() * 11, bh = rh * (0.6 + r() * 0.28); if (r() < 0.06) { cx += 10; continue; }
        x.fillStyle = BOOK[Math.floor(r() * BOOK.length)]; x.fillRect(cx, y + rh - 8 - bh, bw - 1.5, bh);
        x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(cx + 1, y + rh - 8 - bh + bh * 0.2, bw - 4, 2); x.fillRect(cx + 1, y + rh - 8 - bh + bh * 0.75, bw - 4, 2);
        x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(cx + bw - 3, y + rh - 8 - bh, 1.5, bh);
        cx += bw;
      }
    }
  });
}
const shelfMat = (rows, seed, rx, ry) => { const t = bookTex(rows, seed); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }); };
// 사다리꼴 소파(앞이 좁고 뒤가 넓음): 앉는 판 + 등받이
function sofa(p, c, x, y, z) {
  const m = M(c, { rough: 0.85 }), s = new THREE.Shape(); s.moveTo(-0.55, 0.32); s.lineTo(0.55, 0.32); s.lineTo(0.7, -0.38); s.lineTo(-0.7, -0.38); s.closePath();
  const seat = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), m);
  seat.rotation.x = -Math.PI / 2; seat.position.set(x, y, z); p.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.55, 0.22), m); back.position.set(x, y + 0.65, z - 0.32); back.rotation.x = -0.12; p.add(back);
}

function exterior(g, dyn) {
  const white = M('#ffffff', { rough: 0.6 }), band = M('#51320D', { rough: 0.7 }), fr = M('#392413', { rough: 0.6 }), dfr = M('#A2C4C9', { rough: 0.35, metal: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: '#bcd6e6', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false });
  const winGlass = M('#9ec1d6', { rough: 0.1, metal: 0.4 });
  // 벽(앞벽은 문 자리만 비움) + 지붕
  const sh = new THREE.Shape(); sh.moveTo(-W, 0); sh.lineTo(-DOOR - 0.15, 0); sh.lineTo(-DOOR - 0.15, DH + 0.15); sh.lineTo(DOOR + 0.15, DH + 0.15); sh.lineTo(DOOR + 0.15, 0); sh.lineTo(W, 0); sh.lineTo(W, H); sh.lineTo(-W, H); sh.closePath();
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false }), white); front.position.z = -0.4; front.castShadow = front.receiveShadow = true; g.add(front);
  box(g, 0.4, H, D, white, -W + 0.2, H / 2, -D / 2); box(g, 0.4, H, D, white, W - 0.2, H / 2, -D / 2); box(g, 2 * W, H, 0.4, white, 0, H / 2, -D + 0.2);
  box(g, 2 * W + 0.4, 0.4, D + 0.4, M('#e9e6e1'), 0, H + 0.2, -D / 2);
  box(g, 2 * W + 0.3, 0.35, 0.5, white, 0, 0.17, 0.1); // 밑단
  // 위 진갈색 띠 + LIBRARY + 책등 묶음
  const BY = H - 1.25, BH = 2.0;
  box(g, 2 * W + 0.3, BH, 0.3, band, 0, BY, 0.12);
  const lt = textTex('LIBRARY', { w: 1024, h: 192, font: '700 150px "Space Grotesk", Inter, system-ui, sans-serif', color: '#ffffff' });
  plane(g, 8.6, 1.6, new THREE.MeshBasicMaterial({ map: lt, transparent: true, toneMapped: false }), 0, BY, 0.28);
  const r = rng(29);
  for (const side of [-1, 1]) for (const gi of [0, 1]) {
    let bx = side * (5.6 + gi * 3.3), n = 7;
    for (let i = 0; i < n; i++) {
      const bw = 0.2 + r() * 0.14, bh = 1.0 + r() * 0.55, c = BOOK[i % 6], tilt = i === n - 1 ? side * 0.22 : 0;
      const b = box(g, bw, bh, 0.16, M(c, { rough: 0.6 }), bx, BY - BH / 2 + 0.25 + bh / 2, 0.33); b.rotation.z = -tilt;
      box(g, bw * 0.8, 0.04, 0.02, M('#ffffff', { rough: 0.5, transparent: true, opacity: 0.6 }), bx, BY - BH / 2 + 0.25 + bh * 0.8, 0.42).rotation.z = -tilt;
      bx += side * (bw + 0.03);
    }
  }
  // 2중 창(짙은 틀): 왼쪽·오른쪽 위아래 + 가운데 위
  const win = (cx, cy) => {
    for (const s of [-1, 1]) {
      const px = cx + s * 0.78;
      box(g, 1.5, 2.3, 0.12, fr, px, cy, 0.06); box(g, 1.2, 2.0, 0.05, winGlass, px, cy, 0.1);
      box(g, 0.07, 2.0, 0.08, fr, px, cy, 0.13); box(g, 1.2, 0.07, 0.08, fr, px, cy, 0.13);
    }
    box(g, 3.3, 0.15, 0.3, fr, cx, cy - 1.22, 0.16);
  };
  for (const s of [-1, 1]) { win(s * 8.4, 2.3); win(s * 8.4, 6.0); }
  win(0, 6.0);
  // 유리문 2짝(틀 #A2C4C9) — 짝은 움직인다
  box(g, 2 * DOOR + 0.3, 0.15, 0.3, dfr, 0, DH + 0.07, 0.05); for (const s of [-1, 1]) box(g, 0.15, DH, 0.3, dfr, s * (DOOR + 0.07), DH / 2, 0.05);
  const leaves = [-1, 1].map((s) => {
    const L = new THREE.Group(); L.position.set(s * DOOR / 2, 0, 0.02); dyn.add(L);
    box(L, DOOR, 0.1, 0.06, dfr, 0, 0.05, 0); box(L, DOOR, 0.1, 0.06, dfr, 0, DH - 0.05, 0); box(L, 0.08, DH, 0.06, dfr, -DOOR / 2 + 0.04, DH / 2, 0); box(L, 0.08, DH, 0.06, dfr, DOOR / 2 - 0.04, DH / 2, 0);
    plane(L, DOOR - 0.16, DH - 0.2, glass, 0, DH / 2, 0).renderOrder = 4;
    box(L, 0.04, 0.9, 0.05, M('#d8dde0', { metal: 0.8, rough: 0.3 }), -s * (DOOR / 2 - 0.2), 1.1, 0.05);
    return { L, s };
  });
  return { leaves };
}

function interior(g) {
  const seats = [], glows = [], rects = [];
  const shelf2 = shelfMat(4, 3, 3, 1), shelfB = shelfMat(3, 7, 6, 1), shelfT = shelfMat(2, 11, 4, 1), shelfS = shelfMat(4, 13, 4, 1);
  const wood = M('#51320D', { rough: 0.7 }), tan = M('#AE9765', { rough: 0.7 }), white = M('#ffffff', { rough: 0.55 }), floorM = new THREE.MeshStandardMaterial({ map: tex(512, 512, (x, w, h) => { for (let i = 0; i < 12; i++) { x.fillStyle = ['#cdb48c', '#c4a982', '#d3bb94'][i % 3]; x.fillRect(0, i * h / 12, w, h / 12); x.fillStyle = 'rgba(80,50,20,.25)'; x.fillRect(0, i * h / 12, w, 2); } }, [4, 6]), roughness: 0.5 });
  // 바닥·천장·안 벽
  const fl = plane(g, 2 * IW, D - 0.4, floorM, 0, 0.02, -D / 2); fl.rotation.x = -Math.PI / 2;
  const ce = plane(g, 2 * IW, D - 0.4, M('#f6f4ef', { rough: 0.9, emissive: '#8a8478', ei: 0.6 }), 0, H - 1.4, -D / 2); ce.rotation.x = Math.PI / 2;
  plane(g, 2 * IW, H - 1.4, M('#f3efe6', { rough: 0.9 }), 0, (H - 1.4) / 2, -0.41, Math.PI);
  // 2층 복도(흰 판, 아래는 1층 책장 덩어리)
  for (const s of [-1, 1]) {
    const cx = s * (IW - SW / 2), len = -SIDE_Z + IB;
    box(g, SW, F2, -len, wood, cx, F2 / 2, (SIDE_Z + IB) / 2);
    box(g, SW + 0.04, 0.16, -len + 0.04, white, cx, F2 - 0.06, (SIDE_Z + IB) / 2);
    // 1층 쪽 책장 면(안쪽을 봄)과 앞 끝 책장
    plane(g, -len, F2 - 0.2, shelfS, s * (IW - SW) + -s * 0.005, F2 / 2 - 0.1, (SIDE_Z + IB) / 2, -s * Math.PI / 2);
    plane(g, SW, F2 - 0.2, shelfMat(4, 21 + s, 1, 1), cx, F2 / 2 - 0.1, SIDE_Z + 0.005);
    // 2층 벽 책장(옆벽)
    plane(g, -IB - 0.4, H - 1.4 - F2 - 0.1, shelf2, s * (IW - 0.02), F2 + (H - 1.4 - F2) / 2, -D / 2, -s * Math.PI / 2);
    // 난간: 안쪽 가장자리 + 앞 끝
    const rx = s * (IW - SW), rz0 = SIDE_Z, rz1 = TIERS[2][0];
    box(g, 0.06, 0.06, rz0 - rz1, white, rx, F2 + 1.0, (rz0 + rz1) / 2); box(g, 0.08, 0.1, rz0 - rz1, white, rx, F2 + 0.05, (rz0 + rz1) / 2);
    for (let z = rz0; z >= rz1; z -= 0.5) box(g, 0.04, 1.0, 0.04, white, rx, F2 + 0.5, z);
    box(g, SW, 0.06, 0.06, white, cx, F2 + 1.0, SIDE_Z); for (let k = 0; k <= 4; k++) box(g, 0.04, 1.0, 0.04, white, s * (IW - SW + k * SW / 4), F2 + 0.5, SIDE_Z);
    rects.push({ ...Fm.rectW(rx - 0.12, rx + 0.12, rz1, rz0), yMin: F2 - 0.4 }, { ...Fm.rectW(Math.min(s * IW, s * (IW - SW)), Math.max(s * IW, s * (IW - SW)), SIDE_Z - 0.12, SIDE_Z + 0.12), yMin: F2 - 0.4 });
  }
  // 2층 뒤 복도 + 뒷벽 위 책장 3줄
  { const z0 = TIERS[2][1]; box(g, 2 * (IW - SW), F2, IB - z0 + 0.01, wood, 0, F2 / 2, (z0 + IB) / 2); box(g, 2 * IW, 0.16, z0 - IB, white, 0, F2 - 0.06, (z0 + IB) / 2); }
  plane(g, 2 * IW, H - 1.4 - F2 - 0.1, shelfB, 0, F2 + (H - 1.4 - F2) / 2, IB + 0.02);
  // 책장계단 3단: 윗면(나무) + 앞면(책장) + 소파
  const SOF = ['#F1C232', '#6AA84F', '#E69138', '#E69138', '#0B5394', '#1c1c1c'];
  TIERS.forEach(([z0, z1, h], ti) => {
    for (const s of [-1, 1]) {
      const x0 = s * AIS, x1 = s * (IW - SW), cx = (x0 + x1) / 2, w = Math.abs(x1 - x0);
      box(g, w, h, z0 - z1, tan, cx, h / 2, (z0 + z1) / 2);
      box(g, w + 0.02, 0.1, z0 - z1 + 0.02, tan, cx, h - 0.05, (z0 + z1) / 2);
      plane(g, w - 0.1, 1.3, shelfT, cx, h - 0.72, z0 + 0.006);
      if (ti < 2) for (let k = 0; k < 3; k++) {
        const sx = s * (AIS + 1.2 + k * 3.0), sz = z0 - 0.75;
        sofa(g, SOF[(s < 0 ? 0 : 3) + k], sx, h, sz);
        seats.push({ id: `lib:${ti}:${s}:${k}`, ...Fm.toW(sx, sz - 0.05), ry: Fm.ryW(0), out: -0.6 });
      }
    }
  });
  // 맨 위 단(2층 높이)도 소파 여섯(뒤 복도 앞쪽)
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const sx = s * (AIS + 1.2 + k * 3.0), sz = TIERS[2][0] - 0.75; sofa(g, SOF[(s < 0 ? 0 : 3) + k], sx, F2, sz); seats.push({ id: `lib:2:${s}:${k}`, ...Fm.toW(sx, sz - 0.05), ry: Fm.ryW(0), out: -0.6 }); }
  // 가운데 통로 계단(흰 디딤판) + 양옆 낮은 난간
  for (let i = 0; i < STEP_N; i++) { const zf = TIERS[0][0] - i * STEP_RUN, h = (i + 1) * STEP_R; box(g, 2 * AIS, h, STEP_RUN, wood, 0, h / 2, zf - STEP_RUN / 2); box(g, 2 * AIS + 0.02, 0.06, STEP_RUN + 0.02, white, 0, h - 0.03, zf - STEP_RUN / 2); }
  // 사서 데스크(왼쪽 앞) + 독서 탁자 둘
  box(g, 3.2, 1.05, 0.9, wood, -8.2, 0.52, -4.4); box(g, 3.3, 0.06, 1.0, M('#f3efe6'), -8.2, 1.08, -4.4); rects.push(Fm.rectW(-9.9, -6.5, -4.95, -3.85));
  for (const tx of [5.0, 8.5]) { box(g, 2.2, 0.06, 1.1, wood, tx, 0.76, -5.6); for (const [a, b] of [[-1, -0.45], [1, -0.45], [-1, 0.45], [1, 0.45]]) box(g, 0.06, 0.74, 0.06, wood, tx + a, 0.37, -5.6 + b); rects.push(Fm.rectW(tx - 1.15, tx + 1.15, -6.2, -5.0)); }
  // 천장 펜던트 조명
  for (const [x, z] of [[-6, -6], [0, -6], [6, -6], [-6, -13], [0, -13], [6, -13]]) {
    box(g, 0.02, 1.2, 0.02, M('#222'), x, H - 2.0, z); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.35, 20, 1, true), M('#51320D', { side: THREE.DoubleSide })); sh.position.set(x, H - 2.75, z); g.add(sh);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M('#fff3d0', { emissive: '#fff3d0', ei: 2, tm: false })); b.position.set(x, H - 2.9, z); g.add(b); glows.push({ x, y: H - 2.95, z });
  }
  return { seats, glows, rects };
}

export function buildLibrary(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(LIB.x, 0, LIB.Z0); ext.rotation.y = Math.PI; statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); dyn.rotation.y = Math.PI; scene.add(dyn);
  const ex = exterior(ext, dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.rotation.y = Math.PI; room.name = 'library'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  const gm = new THREE.PointsMaterial({ map: glowTex(), size: 0.9, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#ffe3a8' });
  room.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(inn.glows.map((q) => new THREE.Vector3(q.x, q.y, q.z))), gm));
  const out = { seats: inn.seats, colliders: [], rects: [...Fm.wallRects(), ...inn.rects], labels: [{ n: '도서관', ...Fm.toW(0, -D / 2) }], rooms: [room] };
  out.clampWalk = Fm.clampWalk; out.inside = Fm.inside; out.camBox = Fm.camBox; out.ground = libGround;
  let open = 0;
  out.showNear = (cx, cz) => { room.visible = Math.hypot(cx - LIB.x, cz - (LIB.Z0 + D / 2)) < 90; };
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.6 && Math.abs(L.lz) < 2.6 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 5);
    for (const { L: lf, s } of ex.leaves) lf.position.x = s * (DOOR / 2 + open * (DOOR - 0.15));
    gm.opacity = 0.55 + 0.35 * (NOW.night || 0);
  };
  return out;
}
