// State House 안(백악관풍) + 걸어 오르는 앞 계단. 바깥 껍데기는 city.js 의 stateHouse().
// 앞 계단(화강암 3단, 0.3m씩) → 아치 회랑(1.2m) → 가운데 아치 문 → 현관 홀(흑백 체크 대리석·레드 카펫·흰 이오니아 기둥·크림 벽 몰딩·
// 금빛 샹들리에·양옆 대계단(장식)·초상화) → 안쪽 문 → 타원형 집무실(크림 곡면 벽·파란 타원 카펫과 문장·큰 나무 책상·소파 둘·탁자·깃발·커튼 창).
// 좌표: 건물 local(앞면 z=0 이 공원(남쪽)을 봄, 안쪽 -z), 세계 = (lx, Z0 + lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { flatten } from './aquarium.js';
import { NOW } from './daytime.js';
import { tex, M, box, cyl, plane, glowTex, frame } from './bkit.js';

export const SH = { x: 0, Z0: -(PARK.z1 + 24.5), B: 1.2 };
const B = SH.B, IW = 12.6, ID = 23.6, CROSS = -11, DOOR = 1.2, CEIL = B + 9;
const F = frame({ x: SH.x, Z0: SH.Z0, W: 13, D: 24, ceil: CEIL - 0.4 });

// 발밑 높이: 계단(|lx|<11) 0.3·0.6·0.9 → 회랑·안 1.2
export function stateGround(x, z) {
  const lx = x - SH.x, lz = z - SH.Z0;
  if (lz > 6.25 || lz < -24.5 || Math.abs(lx) > 23) return 0;
  if (lz <= 0.5) return Math.abs(lx) < 13 ? B : 0;
  if (Math.abs(lx) < 10.35 && lz <= 3.0) return B;
  if (Math.abs(lx) >= 11) return 0;
  return lz <= 4.65 ? 0.9 : lz <= 5.45 ? 0.6 : 0.3;
}

function checkerTex() {
  return tex(512, 512, (x, w, h) => {
    const n = 8, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#1c1b1d' : '#efebe3'; x.fillRect(i * s, j * s, s, s); }
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  }, [IW / 2, 5.5]);
}
function sealTex() {
  return tex(1024, 768, (x, w, h) => {
    x.fillStyle = '#16326b'; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, 7); x.fill();
    x.strokeStyle = '#d8b25a'; x.lineWidth = 10; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2 - 40, h / 2 - 40, 0, 0, 7); x.stroke();
    for (let i = 0; i < 50; i++) { const a = (i / 50) * Math.PI * 2; x.fillStyle = '#e8d6a0'; x.beginPath(); x.arc(w / 2 + Math.cos(a) * (w / 2 - 80), h / 2 + Math.sin(a) * (h / 2 - 80), 9, 0, 7); x.fill(); }
    x.fillStyle = '#e9d9a8'; x.beginPath(); x.arc(w / 2, h / 2, 150, 0, 7); x.fill();
    x.fillStyle = '#8a5a24'; x.beginPath(); x.moveTo(w / 2, h / 2 - 95); x.lineTo(w / 2 + 120, h / 2 - 20); x.lineTo(w / 2 + 40, h / 2 - 5); x.lineTo(w / 2 + 60, h / 2 + 90); x.lineTo(w / 2, h / 2 + 50); x.lineTo(w / 2 - 60, h / 2 + 90); x.lineTo(w / 2 - 40, h / 2 - 5); x.lineTo(w / 2 - 120, h / 2 - 20); x.closePath(); x.fill();
    x.fillStyle = '#b8322c'; x.fillRect(w / 2 - 22, h / 2 - 10, 44, 56); x.fillStyle = '#fff'; for (let k = 0; k < 3; k++) x.fillRect(w / 2 - 22 + 6 + k * 14, h / 2 - 10, 6, 56);
    x.fillStyle = '#16326b'; x.fillRect(w / 2 - 22, h / 2 - 10, 44, 16);
  });
}
const portraitTex = (seed) => tex(256, 320, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ['#3a3226', '#2d3440', '#3d2a2a'][seed % 3]); g.addColorStop(1, '#14110e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1c1a18'; x.beginPath(); x.ellipse(w / 2, h * 0.92, 95, 110, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#d6b496'; x.beginPath(); x.ellipse(w / 2, h * 0.42, 46, 58, 0, 0, 7); x.fill();
  x.fillStyle = ['#ece9e1', '#5a4030', '#8a8580'][seed % 3]; x.beginPath(); x.ellipse(w / 2, h * 0.32, 50, 34, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#f4f1ea'; x.beginPath(); x.moveTo(w / 2 - 22, h * 0.6); x.lineTo(w / 2 + 22, h * 0.6); x.lineTo(w / 2, h * 0.75); x.closePath(); x.fill();
});

function interior(g, T) {
  const seats = [], glows = [], rects = [];
  const y0 = B;
  // 바닥(홀 체크, 집무실 나무), 천장, 벽 안감
  const fl = plane(g, IW * 2, -CROSS, T.check, 0, y0 + 0.01, CROSS / 2); fl.rotation.x = -Math.PI / 2;
  const fo = plane(g, IW * 2, ID + CROSS, T.oak, 0, y0 + 0.01, (CROSS - ID) / 2); fo.rotation.x = -Math.PI / 2;
  const ce = plane(g, IW * 2, ID, T.ceil, 0, CEIL, -ID / 2); ce.rotation.x = Math.PI / 2;
  // 벽: 크림 + 흰 징두리·몰딩 띠·패널
  const wall = (w, cx, cz, ry) => {
    plane(g, w, CEIL - y0, T.cream, cx, y0 + (CEIL - y0) / 2, cz, ry);
    const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const bx = (ww, hh, y) => { const b = box(g, ry % Math.PI ? 0.06 : ww, hh, ry % Math.PI ? ww : 0.06, T.white, cx + n.x * 0.03, y, cz + n.z * 0.03); return b; };
    bx(w, 1.0, y0 + 0.5); bx(w, 0.12, y0 + 1.06); bx(w, 0.25, CEIL - 0.3); bx(w, 0.08, CEIL - 0.9);
    const np = Math.floor(w / 2.6);
    for (let i = 0; i < np; i++) { const t = -w / 2 + (i + 0.5) * (w / np), px = cx + (ry % Math.PI ? 0 : t), pz = cz + (ry % Math.PI ? -t * Math.sign(Math.sin(ry)) : 0);
      for (const [yy, hh] of [[y0 + 3.3, 3.6]]) { for (const s of [-1, 1]) { box(g, ry % Math.PI ? 0.05 : 0.05, hh, ry % Math.PI ? 0.05 : 0.05, T.white, px + (ry % Math.PI ? n.x * 0.04 : s * (w / np) * 0.35), yy, pz + (ry % Math.PI ? s * (w / np) * 0.35 : n.z * 0.04)); }
        for (const s of [-1, 1]) box(g, ry % Math.PI ? 0.05 : (w / np) * 0.7, 0.05, ry % Math.PI ? (w / np) * 0.7 : 0.05, T.white, px + n.x * 0.04, yy + s * hh / 2, pz + n.z * 0.04); }
    }
  };
  { const OD = 1.2, OH = 3.6, ww = IW - OD; for (const sx of [-1, 1]) wall(ww, sx * (OD + ww / 2), -0.44, Math.PI); // 앞벽 안쪽 면: 문 자리(2.4×3.6)는 비움
    plane(g, 2 * OD, CEIL - y0 - OH, T.cream, 0, y0 + OH + (CEIL - y0 - OH) / 2, -0.44, Math.PI);
    for (const sx of [-1, 1]) box(g, 0.22, OH + 0.2, 0.12, T.white, sx * (OD + 0.11), y0 + (OH + 0.2) / 2, -0.47); box(g, 2 * OD + 0.44, 0.24, 0.12, T.white, 0, y0 + OH + 0.12, -0.47); }
  wall(-CROSS - 0.4, -IW + 0.02, CROSS / 2, Math.PI / 2); wall(-CROSS - 0.4, IW - 0.02, CROSS / 2, -Math.PI / 2); // 바깥 벽 안쪽 면에서 2cm 띄움(겹쳐 깜빡이지 않게)
  // 홀 뒤 가로벽(가운데 문) — 앞면(홀 쪽)
  for (const s of [-1, 1]) { const w = IW - DOOR; plane(g, w, CEIL - y0, T.cream, s * (DOOR + w / 2), y0 + (CEIL - y0) / 2, CROSS + 0.21, 0); box(g, w, 1.0, 0.06, T.white, s * (DOOR + w / 2), y0 + 0.5, CROSS + 0.245); }
  box(g, IW * 2, CEIL - y0 - 3.8, 0.4, T.creamS, 0, y0 + 3.8 + (CEIL - y0 - 3.8) / 2, CROSS);
  for (const s of [-1, 1]) box(g, IW - DOOR, CEIL - y0, 0.4, T.creamS, s * (DOOR + (IW - DOOR) / 2), y0 + (CEIL - y0) / 2, CROSS);
  // 안쪽 문틀(흰 기둥 + 박공)
  for (const s of [-1, 1]) box(g, 0.3, 3.9, 0.6, T.white, s * (DOOR + 0.15), y0 + 1.95, CROSS);
  box(g, DOOR * 2 + 1.0, 0.4, 0.6, T.white, 0, y0 + 4.0, CROSS + 0.05);
  rects.push(F.rectW(-IW, -DOOR, CROSS - 0.25, CROSS + 0.25), F.rectW(DOOR, IW, CROSS - 0.25, CROSS + 0.25));
  // 레드 카펫(문 → 안쪽 문) + 금 테두리
  { const c = plane(g, 2.4, -CROSS - 0.5, T.red, 0, y0 + 0.02, CROSS / 2); c.rotation.x = -Math.PI / 2; for (const s of [-1, 1]) { const e = plane(g, 0.08, -CROSS - 0.5, T.gold, s * 1.2, y0 + 0.025, CROSS / 2); e.rotation.x = -Math.PI / 2; } }
  // 이오니아 기둥 줄(양쪽 4개)
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const cx = s * 4.2, cz = -2.2 - i * 2.4, h = CEIL - y0 - 0.9;
    box(g, 0.8, 0.3, 0.8, T.white, cx, y0 + 0.15, cz); cyl(g, 0.3, 0.34, h, T.white, cx, y0 + 0.3 + h / 2, cz, 18);
    box(g, 0.9, 0.22, 0.6, T.white, cx, y0 + 0.4 + h, cz); for (const k of [-1, 1]) { const v = cyl(g, 0.14, 0.14, 0.62, T.white, cx + k * 0.42, y0 + 0.36 + h, cz, 12); v.rotation.x = Math.PI / 2; }
    box(g, 0.95, 0.3, 0.95, T.white, cx, CEIL - 0.15, cz);
    F && rects.push(F.rectW(cx - 0.4, cx + 0.4, cz - 0.4, cz + 0.4));
  }
  // 양옆 대계단(벽 따라 뒤로 오르는 장식 계단 + 난간), 위 층계참
  for (const s of [-1, 1]) {
    const x0 = s * (IW - 1.1);
    for (let k = 0; k < 14; k++) box(g, 2.0, 0.26 * (k + 1), 0.45, T.marble, x0, y0 + 0.13 * (k + 1), -2.6 - k * 0.45);
    box(g, 2.0, 0.2, 2.2, T.marble, x0, y0 + 3.75, -9.4);
    const rl = box(g, 0.08, 0.08, 6.6, T.gold, x0 - s * 1.0, y0 + 2.6, -5.7); rl.rotation.x = Math.atan2(3.64, 6.3);
    for (let k = 0; k < 14; k += 2) box(g, 0.05, 0.9, 0.05, T.gold, x0 - s * 1.0, y0 + 0.26 * (k + 1) + 0.45, -2.6 - k * 0.45);
    rects.push(F.rectW(x0 - 1.0, x0 + 1.0, -10.6, -2.3));
  }
  // 초상화(옆벽 윗단)
  [[-IW + 0.05, -5.0, Math.PI / 2, 0], [IW - 0.05, -5.0, -Math.PI / 2, 1], [-IW + 0.05, -8.0, Math.PI / 2, 2], [IW - 0.05, -8.0, -Math.PI / 2, 0]].forEach(([x, z, ry, k], i) => {
    const fr = new THREE.Group(); fr.position.set(x, y0 + 6.0, z); fr.rotation.y = ry; g.add(fr);
    box(fr, 1.5, 1.9, 0.08, T.gold, 0, 0, 0.02); plane(fr, 1.25, 1.6, new THREE.MeshStandardMaterial({ map: portraitTex(i + k), roughness: 0.8 }), 0, 0, 0.07);
  });
  // 샹들리에(금 고리 + 촛불)
  const chand = (x, z, r) => {
    const y = CEIL - 1.6; cyl(g, 0.02, 0.02, 1.4, T.gold, x, CEIL - 0.7, z, 6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 28), T.gold); ring.rotation.x = Math.PI / 2; ring.position.set(x, y, z); g.add(ring);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.55, 0.04, 8, 20), T.gold); r2.rotation.x = Math.PI / 2; r2.position.set(x, y + 0.45, z); g.add(r2);
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), T.crystal); drop.position.set(x, y - 0.35, z); g.add(drop);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; cyl(g, 0.025, 0.025, 0.16, T.white, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, 6); glows.push({ x: x + Math.cos(a) * r, y: y + 0.24, z: z + Math.sin(a) * r }); }
  };
  chand(0, -3.6, 1.1); chand(0, -8.2, 1.1);
  // ── 타원형 집무실 ──
  const OZ = (CROSS - ID) / 2 - 0.2, RX = 6.2, RZ = (ID + CROSS) / 2 - 0.3;
  {
    const gap = 0.32; // 문 자리(앞쪽)
    const cg = new THREE.CylinderGeometry(1, 1, CEIL - y0 - 0.6, 64, 1, true, gap / 2, Math.PI * 2 - gap); // 각 0 = +z
    const ow = new THREE.Mesh(cg, T.creamB); ow.scale.set(RX, 1, RZ); ow.position.set(0, y0 + (CEIL - y0 - 0.6) / 2, OZ); g.add(ow);
    const mold = new THREE.Mesh(new THREE.CylinderGeometry(1.002, 1.002, 0.9, 64, 1, true, gap / 2, Math.PI * 2 - gap), T.whiteB); mold.scale.set(RX, 1, RZ); mold.position.set(0, y0 + 0.45, OZ); g.add(mold);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.002, 1.002, 0.3, 64, 1, true, gap / 2, Math.PI * 2 - gap), T.whiteB); top.scale.set(RX, 1, RZ); top.position.set(0, CEIL - 0.75, OZ); g.add(top);
    const oc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), T.ceilO); oc.scale.set(RX, RZ, 1); oc.rotation.x = Math.PI / 2; oc.position.set(0, CEIL - 0.6, OZ); g.add(oc);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 48), T.seal); rug.scale.set(RX * 0.72, RZ * 0.72, 1); rug.rotation.x = -Math.PI / 2; rug.position.set(0, y0 + 0.03, OZ); g.add(rug);
    // 둘레 벽을 막는 rects(타원을 작은 상자들로)
    for (let i = 0; i < 28; i++) { const a = (i + 0.5) / 28 * Math.PI * 2; if (Math.abs(((a + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.3) continue; const px = Math.sin(a) * (RX + 0.2), pz = OZ + Math.cos(a) * (RZ + 0.2); rects.push(F.rectW(px - 0.35, px + 0.35, pz - 0.35, pz + 0.35)); }
    // 뒤 커튼 창 셋
    for (const a of [-0.55, 0, 0.55]) {
      const px = Math.sin(Math.PI + a) * (RX - 0.05), pz = OZ + Math.cos(Math.PI + a) * (RZ - 0.05), ry = a;
      const wg = new THREE.Group(); wg.position.set(px, y0 + 3.1, pz); wg.rotation.y = ry; g.add(wg);
      plane(wg, 1.5, 3.2, T.sky, 0, 0, 0.02); box(wg, 1.7, 0.12, 0.1, T.white, 0, 1.65, 0.05); box(wg, 0.08, 3.2, 0.06, T.white, 0, 0, 0.05); box(wg, 1.5, 0.06, 0.06, T.white, 0, 0.4, 0.05);
      for (const s of [-1, 1]) { const c = box(wg, 0.5, 3.8, 0.12, T.curtain, s * 1.0, -0.1, 0.15); c.scale.x = 1; }
      box(wg, 2.4, 0.35, 0.2, T.curtain, 0, 1.95, 0.16);
    }
    // 책상(뒤쪽) + 의자 + 깃발 둘
    const dz = OZ - RZ + 2.2;
    box(g, 2.6, 0.08, 1.2, T.desk, 0, y0 + 0.8, dz); box(g, 2.5, 0.72, 1.1, T.deskD, 0, y0 + 0.4, dz);
    for (const s of [-1, 1]) box(g, 0.7, 0.4, 0.02, T.gold, s * 0.7, y0 + 0.45, dz + 0.56);
    rects.push(F.rectW(-1.35, 1.35, dz - 0.65, dz + 0.65));
    box(g, 0.7, 0.12, 0.7, T.leather, 0, y0 + 0.5, dz - 1.0); box(g, 0.7, 1.0, 0.14, T.leather, 0, y0 + 1.0, dz - 1.35); cyl(g, 0.05, 0.05, 0.4, T.gold, 0, y0 + 0.25, dz - 1.0, 6);
    seats.push({ id: 'sh:desk', ...F.toW(0, dz - 1.0), ry: 0, out: -0.8 });
    for (const [s, cA, cB] of [[-1, '#16326b', '#ffffff'], [1, '#b8322c', '#f4f1ea']]) {
      const fx = s * 2.4, fz = dz - 0.9; cyl(g, 0.03, 0.03, 2.6, T.gold, fx, y0 + 1.3, fz, 8); const fin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), T.gold); fin.position.set(fx, y0 + 2.65, fz); g.add(fin);
      const fT = tex(128, 96, (x, w, h) => { for (let i = 0; i < 7; i++) { x.fillStyle = i % 2 ? cB : cA; x.fillRect(0, i * h / 7, w, h / 7); } x.fillStyle = cA; x.fillRect(0, 0, w * 0.45, h * 0.55); x.fillStyle = cB; for (let i = 0; i < 9; i++) x.fillRect(6 + (i % 3) * 18, 6 + Math.floor(i / 3) * 14, 5, 5); });
      const fm = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.1, 8, 1), new THREE.MeshStandardMaterial({ map: fT, side: THREE.DoubleSide, roughness: 0.9 }));
      const p = fm.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7) * 0.05); fm.geometry.computeVertexNormals();
      fm.position.set(fx + s * 0.38, y0 + 2.05, fz); g.add(fm);
    }
    // 소파 둘(마주 봄) + 낮은 탁자
    for (const s of [-1, 1]) {
      const sx = s * 2.3, sz = OZ + 0.6;
      box(g, 0.9, 0.42, 2.4, T.sofa, sx, y0 + 0.21, sz); box(g, 0.25, 0.85, 2.4, T.sofa, sx + s * 0.4, y0 + 0.5, sz);
      for (const k of [-1, 1]) box(g, 0.9, 0.6, 0.22, T.sofa, sx, y0 + 0.33, sz + k * 1.2);
      rects.push(F.rectW(sx - 0.5, sx + 0.5, sz - 1.3, sz + 1.3));
      for (const k of [-0.6, 0.6]) seats.push({ id: `sh:sofa:${s}:${k}`, ...F.toW(sx - s * 0.05, sz + k), ry: s < 0 ? Math.PI / 2 : -Math.PI / 2, out: 0.8 });
    }
    box(g, 1.0, 0.06, 1.8, T.desk, 0, y0 + 0.42, OZ + 0.6); for (const [a, b] of [[-0.4, -0.8], [0.4, -0.8], [-0.4, 0.8], [0.4, 0.8]]) box(g, 0.06, 0.4, 0.06, T.deskD, a, y0 + 0.2, OZ + 0.6 + b);
    rects.push(F.rectW(-0.55, 0.55, OZ - 0.35, OZ + 1.55));
    // 홀 소파(벽 쪽 긴 의자 둘)
    for (const s of [-1, 1]) { const sx = s * (IW - 0.5), sz = -1.4; box(g, 0.7, 0.45, 1.6, T.sofa, sx, y0 + 0.22, sz); box(g, 0.2, 0.8, 1.6, T.sofa, sx + s * 0.3, y0 + 0.45, sz); seats.push({ id: `sh:hall:${s}`, ...F.toW(sx - s * 0.05, sz), ry: s < 0 ? Math.PI / 2 : -Math.PI / 2, out: 0.8 }); }
    chand(0, OZ, 0.8);
  }
  return { seats, glows, rects };
}

export function buildStateHouse(statics, scene) {
  const s = (o) => o;
  const T = {
    check: new THREE.MeshStandardMaterial({ map: checkerTex(), roughness: 0.25 }),
    oak: new THREE.MeshStandardMaterial({ map: tex(512, 512, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = ['#7a4a26', '#83522b', '#6f4221'][i % 3]; x.fillRect(0, i * h / 16, w, h / 16); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, i * h / 16, w, 2); } }, [3, 3]), roughness: 0.45 }),
    ceil: M('#f6f2e8', { rough: 0.9 }), ceilO: M('#f8f4ea', { rough: 0.9, side: THREE.DoubleSide }),
    cream: M('#efe4cc', { rough: 0.85 }), creamS: M('#efe4cc', { rough: 0.85 }), creamB: M('#f0e3c4', { rough: 0.85, side: THREE.BackSide }),
    white: M('#fbf9f4', { rough: 0.5 }), whiteB: M('#fbf9f4', { rough: 0.5, side: THREE.BackSide }),
    red: M('#9e1b22', { rough: 0.95 }), gold: M('#d4a62a', { rough: 0.3, metal: 0.85 }), marble: M('#e9e4da', { rough: 0.3 }),
    crystal: M('#ffffff', { rough: 0.05, metal: 0.2, emissive: '#fff4d8', ei: 0.6 }),
    seal: new THREE.MeshStandardMaterial({ map: sealTex(), roughness: 0.95 }),
    sky: M('#cfe6ff', { emissive: '#cfe6ff', ei: 0.7, rough: 0.2 }), curtain: M('#c99a3c', { rough: 0.85 }),
    desk: M('#6b3e1f', { rough: 0.4 }), deskD: M('#4f2c14', { rough: 0.5 }), leather: M('#3b2418', { rough: 0.6 }), sofa: M('#efe3c4', { rough: 0.9 }),
  };
  const room = new THREE.Group(); room.position.set(SH.x, 0, SH.Z0); room.name = 'statehouse'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner, T);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  const gm = new THREE.PointsMaterial({ map: glowTex(), size: 0.5, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#ffd9a0' });
  const gg = new THREE.BufferGeometry().setFromPoints(inn.glows.map((q) => new THREE.Vector3(q.x, q.y, q.z))); room.add(new THREE.Points(gg, gm));
  const out = { seats: inn.seats, colliders: [], rects: [...inn.rects], labels: [{ n: 'State House', x: SH.x, z: SH.Z0 - 12 }], rooms: [room] };
  // 아치 회랑 기둥(8개)
  for (let i = 0; i <= 7; i++) { const px = -10 + i * (20 / 7); out.rects.push(F.rectW(px - 0.35, px + 0.35, 0.05, 2.95)); }
  // 걷기: 계단·회랑(앞)과 안. 문은 가운데 아치
  out.clampWalk = (P) => {
    const L = F.toL(P.x, P.z);
    if (L.lz >= 1.6 || Math.abs(L.lx) > 13.6 || L.lz < -25) return false;
    let { lx, lz } = L; const inD = Math.abs(lx) < DOOR - 0.3;
    if (lz > -0.4 + 0.0 && lz < 0.55 && !inD) lz = Math.abs(lx) < 10.35 ? 0.55 : Math.max(lz, 0.55);
    if (lz <= -0.4) { lx = Math.max(-(IW - 0.4), Math.min(IW - 0.4, lx)); lz = Math.max(-(ID - 0.4), Math.min(lz, inD ? 0.6 : -0.75)); }
    const w = F.toW(lx, lz); P.x = w.x; P.z = w.z; return true;
  };
  out.inside = (x, z) => { const L = F.toL(x, z); return L.lz < -0.6 && L.lz > -24 && Math.abs(L.lx) < 13; };
  out.camBox = (x, z) => out.inside(x, z) ? { ...F.rectW(-(IW - 0.4), IW - 0.4, -(ID - 0.4), -0.8), ceil: CEIL - 0.4 } : null;
  out.showNear = (cx, cz) => { room.visible = Math.hypot(cx - SH.x, cz - (SH.Z0 - 12)) < 90; };
  out.update = () => { gm.opacity = 0.6 + 0.35 * (NOW.night || 0); };
  out.ground = stateGround;
  return out;
}
