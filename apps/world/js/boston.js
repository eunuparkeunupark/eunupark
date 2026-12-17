// 보스턴 Back Bay·Beacon Hill 풍 타운하우스(사용자 사진 참고). city.js 의 building() 이 한 채씩 부른다.
//  'bow'  붉은 벽돌 + 둥근 보우프런트(바닥~처마, 창 셋) + 브라운스톤 기단·스툽(철 난간) + 슬레이트 망사드·도머
//  'bay'  브라운스톤 + 세 면 다각 베이 + 높은 스툽 + 콘솔 받친 현관 지붕
//  'flat' 평평한 벽돌 앞면(Beacon Hill): 덧창·석재 인방·1층 창 앞 철 발코넷
//  'lime' 석회암 보자르: 러스티케이션 1층 + 아치 창·아치 현관, 2층 발코니 난간·삼각/둥근 박공 창, 필라스터, 까치발 코니스 + 난간 파라펫, 구리 테 망사드·둥근 도머
// 앞면 local z=0(+z 가 거리), 안쪽 -z. 모두 statics(bake) 로 들어가 재질별로 합쳐진다.
import * as THREE from 'three';
import { box, plain, brick, stone, texMat, windowUnit, doorway, glassPane, glassDark, worldUV, storefront } from './facade.js';
import { rng } from './gfx.js';

const hsl = (hex) => { const c = new THREE.Color(hex), o = {}; c.getHSL(o); return o; };
const col = (h, s, l) => `hsl(${(h * 360).toFixed(0)},${(s * 100).toFixed(0)}%,${(Math.max(0, Math.min(1, l)) * 100).toFixed(0)}%)`;
const cache = new Map(), once = (k, f) => (cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k)));

// ── 재질 ──
// 슬레이트 지붕: 엇갈린 사각 슬레이트 + 네 줄마다 물고기 비늘 줄(Back Bay 망사드 무늬)
export const slate = (color = '#4b4f57') => texMat('slate' + color, 512, 512, (x, w, h) => {
  const r = rng(91), b = hsl(color), rows = 16, rh = h / rows, sw = w / 10;
  x.fillStyle = col(b.h, b.s, b.l * 0.55); x.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    const fish = j % 5 === 2, off = (j % 2) * sw / 2;
    for (let i = -1; i < 11; i++) {
      x.fillStyle = col(b.h + (r() - 0.5) * 0.03, b.s * (0.8 + r() * 0.4), b.l * (0.82 + r() * 0.32) * (fish ? 1.08 : 1));
      const X0 = i * sw + off + 1.5, Y0 = j * rh + 1;
      if (fish) { x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X0 + sw - 3, Y0); x.lineTo(X0 + sw - 3, Y0 + rh * 0.45); x.arc(X0 + (sw - 3) / 2, Y0 + rh * 0.45, (sw - 3) / 2, 0, Math.PI); x.closePath(); x.fill(); }
      else x.fillRect(X0, Y0, sw - 3, rh - 2.5);
      x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(X0, Y0, sw - 3, 2);
    }
  }
  for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.05)`; x.fillRect(r() * w, r() * h, 2, 2); }
}, { tu: 2.2, tv: 2.2, rough: 0.55, bump: 0.8 });
// 러스티케이션(석회암 1층): 깊은 가로 홈 + 성긴 세로 홈
export const rustic = (color = '#d8cdb6') => texMat('rustic' + color, 512, 512, (x, w, h) => {
  const r = rng(17), b = hsl(color), rows = 3, rh = h / rows;
  x.fillStyle = col(b.h, b.s, b.l * 0.45); x.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    let cx = j % 2 ? -w / 4 : 0;
    while (cx < w) {
      const bw = w / 2;
      const g = x.createLinearGradient(0, j * rh, 0, j * rh + rh); g.addColorStop(0, col(b.h, b.s, b.l * 1.04)); g.addColorStop(0.85, col(b.h, b.s, b.l * 0.96)); g.addColorStop(1, col(b.h, b.s, b.l * 0.8));
      x.fillStyle = g; x.fillRect(cx + 5, j * rh + 7, bw - 10, rh - 18);
      for (let k = 0; k < 220; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '60,50,40' : '255,255,255'},${0.03 + r() * 0.04})`; x.fillRect(cx + 5 + r() * (bw - 10), j * rh + 7 + r() * (rh - 18), 1 + r() * 3, 1 + r() * 2); }
      cx += bw;
    }
  }
}, { tu: 2.6, tv: 1.35, rough: 0.8, bump: 1.6 });
const ironM = () => plain('#15171a', 0.42, 0.55);
const copperM = () => plain('#5f9c84', 0.45, 0.35);
const flatRoofM = () => plain('#3d3f42', 0.9);
const lampM = () => once('lampGlow', () => new THREE.MeshStandardMaterial({ color: '#ffe2a6', emissive: '#ffcf7a', emissiveIntensity: 0.9, roughness: 0.4 }));
const leafM = (k) => once('bleaf' + k, () => new THREE.MeshStandardMaterial({ color: ['#2f5a2a', '#3c6e33', '#284d24'][k], roughness: 0.95, flatShading: true }));

// ── 모양 도구 ──
function mesh(g, geo, m, x, y, z, cast = false) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; }
// 옆에서 본 단면(u = +z 쪽 거리, v = 높이)을 x 방향으로 w 만큼 민 덩어리
function prism(g, pts, w, m, x = 0, cast = true) {
  const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(-u, v)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 6 });
  geo.rotateY(Math.PI / 2); geo.translate(x - w / 2, 0, 0);
  if (m.userData.tile) worldUV(geo, m.userData.tile[0], m.userData.tile[1]);
  return mesh(g, geo, m, 0, 0, 0, cast);
}
// 앞에서 본 모양(x, y)을 z 로 d 만큼 민 덩어리(앞면 z = z0)
function slab(g, pts, d, m, z0, cast = false) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }); geo.translate(0, 0, z0 - d);
  if (m.userData.tile) worldUV(geo, m.userData.tile[0], m.userData.tile[1]);
  return mesh(g, geo, m, 0, 0, 0, cast);
}
// 위에서 본 모양(x, z)을 y0 에서 h 만큼 세운 판
function plate(g, pts, y0, h, m, cast = false) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 12 }); geo.rotateX(-Math.PI / 2); geo.translate(0, y0, 0);
  return mesh(g, geo, m, 0, 0, 0, cast);
}
const tri = (g, x, y, w, h, d, m, z0) => slab(g, [[x - w / 2, y], [x + w / 2, y], [x, y + h]], d, m, z0, true);       // 삼각 박공
const seg = (g, x, y, w, h, d, m, z0) => { const pts = []; for (let i = 0; i <= 12; i++) { const t = Math.PI * (i / 12); pts.push([x - Math.cos(t) * w / 2, y + Math.sin(t) * h]); } return slab(g, pts, d, m, z0, true); }; // 둥근(활꼴) 박공

// 난간: 동자(회전체)가 줄지어 선 석재 난간. lite 면 막힌 판
const balG = once('balG', () => new THREE.LatheGeometry([[0, 0], [0.075, 0], [0.075, 0.05], [0.045, 0.09], [0.05, 0.2], [0.085, 0.34], [0.07, 0.44], [0.04, 0.5], [0.05, 0.54], [0.07, 0.56], [0.07, 0.6], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 8));
function balustrade(g, x0, x1, y, z, m, lite, h = 0.85) {
  const L = x1 - x0, cx = (x0 + x1) / 2;
  box(g, L, 0.12, 0.34, m, cx, y + 0.06, z, true);
  box(g, L + 0.04, 0.1, 0.38, m, cx, y + h - 0.05, z, true);
  if (lite) { box(g, L, h - 0.22, 0.18, m, cx, y + h / 2, z); return; }
  const n = Math.max(2, Math.floor(L / 0.19)), sc = (h - 0.22) / 0.6;
  for (let i = 0; i < n; i++) { const o = mesh(g, balG, m, x0 + (i + 0.5) * (L / n), y + 0.12, z); o.scale.set(1, sc, 1); }
  for (const x of [x0, x1]) box(g, 0.3, h + 0.04, 0.4, m, x, y + h / 2, z, true);
}
// 철 발코넷(창 앞 낮은 난간)
function balconet(g, x, y, w, lite) {
  const ir = ironM();
  box(g, w + 0.3, 0.05, 0.42, ironM(), x, y, 0.21);
  box(g, w + 0.3, 0.04, 0.04, ir, x, y + 0.62, 0.42);
  for (const s of [-1, 1]) box(g, 0.04, 0.04, 0.42, ir, x + s * (w / 2 + 0.13), y + 0.62, 0.21);
  if (!lite) for (let k = 0; k <= Math.round(w / 0.12); k++) box(g, 0.018, 0.6, 0.018, ir, x - w / 2 - 0.1 + k * ((w + 0.2) / Math.round(w / 0.12)), y + 0.32, 0.42);
}
// 아치 창: 직사각 유리 + 반원 부채 유리 + 석재 아치 몰딩·쐐기돌
function archWin(g, x, y, w, h, trim, stoneMat, r, lite) {
  const F = 0.08, top = y + h / 2;
  glassPane(g, w, h, Math.floor(r() * 8), x, y, 0.03);
  mesh(g, new THREE.CircleGeometry(w / 2, 18, 0, Math.PI), glassDark(1), x, top, 0.03);
  for (const s of [-1, 1]) box(g, F, h, 0.08, trim, x + s * (w / 2 + F / 2), y, 0.04);
  mesh(g, new THREE.TorusGeometry(w / 2 + F / 2, F / 2, 4, 18, Math.PI), trim, x, top, 0.04);
  box(g, w, 0.06, 0.05, trim, x, top, 0.05);
  if (!lite) { box(g, 0.05, h + w / 2 - 0.04, 0.03, trim, x, y + w / 4 - 0.02, 0.06); for (const a of [0.55, 1.57, 2.6]) { const b = box(g, 0.035, w / 2 - 0.05, 0.03, trim, x + Math.cos(a) * w / 4, top + Math.sin(a) * w / 4, 0.06); b.rotation.z = a - Math.PI / 2; } }
  const ar = mesh(g, new THREE.TorusGeometry(w / 2 + 0.2, 0.11, 5, 20, Math.PI), stoneMat, x, top, 0.07); ar.scale.z = 0.8;
  box(g, 0.26, 0.42, 0.16, stoneMat, x, top + w / 2 + 0.16, 0.09);
  box(g, w + 0.4, 0.1, 0.22, stoneMat, x, y - h / 2 - 0.08, 0.11);
}
// 둥근(소) 도머 창
function oculus(g, x, y, rad, trim, z0) {
  mesh(g, new THREE.CircleGeometry(rad, 20), glassDark(0), x, y, z0 + 0.01);
  mesh(g, new THREE.TorusGeometry(rad + 0.06, 0.07, 6, 22), trim, x, y, z0 + 0.03);
}

// ── 큰 부품 ──
// 처마 코니스: 프리즈·베드 몰딩·돌출 코로나·위 몰딩 + 까치발(브래킷) + 치형(덴틸)
function cornice(g, w, y, proj, m, lite, bracket = true) {
  box(g, w - 0.02, 0.5, 0.1, m, 0, y - 0.32, 0.05);
  box(g, w - 0.02, 0.13, 0.24, m, 0, y + 0.0, 0.12, true);
  box(g, w + 0.06, 0.2, proj, m, 0, y + 0.16, proj / 2, true);
  box(g, w + 0.1, 0.09, proj + 0.08, m, 0, y + 0.3, (proj + 0.08) / 2, true);
  if (bracket) {
    const n = Math.max(3, Math.round(w / 0.85));
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.28 + i * ((w - 0.56) / (n - 1));
      box(g, 0.13, 0.5, 0.18, m, x, y - 0.2, 0.18); box(g, 0.13, 0.13, proj - 0.2, m, x, y + 0.0, (proj - 0.2) / 2 + 0.1);
      if (!lite) box(g, 0.13, 0.12, 0.12, m, x, y - 0.42, 0.25);
    }
  }
  if (!lite) { const n = Math.floor((w - 0.1) / 0.15); for (let i = 0; i < n; i++) box(g, 0.07, 0.09, 0.07, m, -w / 2 + 0.1 + i * 0.15, y - 0.1, 0.27); }
}
// 둥근 보우프런트: 원통 일부(현 cw, 돌출 p). 반환: 원 중심·반지름·반각
function bowGeo(cw, p) { const r = (cw * cw / 4 + p * p) / (2 * p); return { r, a: Math.asin(cw / 2 / r), zc: p - r }; }
function bowPts(cw, p, e = 0) { const { r, a, zc } = bowGeo(cw, p), R = r + e, A = Math.asin(Math.min(0.999, (cw / 2 + e) / R)), pts = [[-(cw / 2 + e), 0]]; for (let i = 0; i <= 20; i++) { const t = -A + (2 * A * i) / 20; pts.push([R * Math.sin(t), zc + R * Math.cos(t)]); } pts.push([cw / 2 + e, 0]); return pts.map(([x, z]) => [x, z]); }
function bowWall(g, cx, cw, p, y0, y1, m) {
  const { r, a, zc } = bowGeo(cw, p), h = y1 - y0, geo = new THREE.CylinderGeometry(r, r, h, 28, 1, true, -a, 2 * a);
  const P = geo.attributes.position, uv = geo.attributes.uv, t = m.userData.tile || [1, 1];
  for (let i = 0; i < P.count; i++) uv.setXY(i, (Math.atan2(P.getX(i), P.getZ(i)) * r) / t[0], (P.getY(i) + h / 2 + y0) / t[1]);
  mesh(g, geo, m, cx, y0 + h / 2, zc, true);
  return { r, a, zc };
}
// 세 면 다각 베이(45°). 반환: 면들 [{x, z, ry, w}]
function polyBay(g, cx, cw, y0, y1, m) {
  const p = Math.min(1.05, cw / 4), bf = cw - 2 * p, h = y1 - y0, L = p * Math.SQRT2, T = 0.22;
  box(g, bf + 0.02, h, T, m, cx, y0 + h / 2, p - T / 2, true);
  const faces = [{ x: cx, z: p, ry: 0, w: bf }];
  for (const s of [-1, 1]) {
    const mx = cx + s * (bf / 2 + p / 2), mz = p / 2, o = box(g, L + 0.02, h, T, m, mx - s * (T / 2) * Math.SQRT1_2, y0 + h / 2, mz - (T / 2) * Math.SQRT1_2, true); o.rotation.y = s * Math.PI / 4;
    faces.push({ x: mx, z: mz, ry: s * Math.PI / 4, w: L });
  }
  return { faces, pts: [[cx - cw / 2, 0], [cx - bf / 2, p], [cx + bf / 2, p], [cx + cw / 2, 0]], p };
}
// 망사드 지붕(살짝 오목한 슬레이트 경사 + 구리 테 + 도머). zf: 경사 시작(앞) z
function mansard(g, w, H, D, cols, o) {
  const { lite, r, trim, roundDormer = false, zf = 0.1, MH = 3.1 } = o, sl = slate(o.slate || '#4b4f57');
  prism(g, [[zf + 0.12, 0], [zf - 0.12, 0.55], [zf - 0.42, 1.7], [zf - 0.9, MH], [-D + 0.7, MH], [-D + 0.7, 0]].map(([u, v]) => [u, H + v]), w - 0.03, sl);
  box(g, w - 0.03, 0.12, 0.28, copperM(), 0, H + MH + 0.05, zf - 0.88, true);          // 위 테(구리)
  box(g, w - 0.03, 0.06, D - 1.6, flatRoofM(), 0, H + MH + 0.03, (zf - 0.9 - D + 0.7) / 2);
  if (!lite) { const ir = ironM(); box(g, w - 0.1, 0.03, 0.03, ir, 0, H + MH + 0.42, zf - 0.86); for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += 0.32) { box(g, 0.02, 0.36, 0.02, ir, x, H + MH + 0.25, zf - 0.86); mesh(g, new THREE.ConeGeometry(0.035, 0.1, 4), ir, x, H + MH + 0.49, zf - 0.86); } }
  for (const cx of cols) {
    const dg = new THREE.Group(); dg.position.set(cx, H + 0.35, zf - 0.05); g.add(dg);
    const dw = 1.3, dh = 1.95;
    box(dg, dw, dh, 1.5, trim, 0, dh / 2, -0.75, true);
    if (roundDormer) { oculus(dg, 0, dh * 0.55, 0.45, plain('#efe8da', 0.5), 0); seg(dg, 0, dh, dw + 0.2, 0.55, 1.6, copperM(), 0.05); }
    else {
      windowUnit(dg, 0, dh * 0.5, 0.78, 1.25, { trim: '#f2ede2', sill: '#d9d1c1', lintel: 'flat', muntin: true }, r, lite);
      for (const s of [-1, 1]) box(dg, 0.14, dh, 0.16, plain('#efe8da', 0.55), s * (dw / 2 - 0.05), dh / 2, 0.07);
      (r() < 0.5 ? tri : seg)(dg, 0, dh + 0.02, dw + 0.32, 0.55, 1.62, plain('#efe8da', 0.55), 0.12);
    }
  }
}
// 스툽(높은 현관 계단) + 양옆 석재 볼 벽 + 철 난간(꼭대기 둥근 기둥). 반환: 앞으로 나온 길이
function stoop(g, x, wS, y0, stM, lite) {
  const n = Math.max(4, Math.round(y0 / 0.185)), th = y0 / n, run = 0.27, land = 1.0, out = land + (n - 1) * run;
  box(g, wS, y0, land, stM, x, y0 / 2, land / 2, true);
  for (let k = 1; k < n; k++) { box(g, wS, y0 - k * th, run, stM, x, (y0 - k * th) / 2, land + (k - 0.5) * run, true); box(g, wS + 0.02, 0.03, 0.05, stM, x, y0 - k * th, land + (k - 1) * run + 0.02); }
  const ct = (z) => (z <= land ? y0 + 0.4 : y0 + 0.4 - ((z - land) / (out - land)) * (y0 - 0.1));
  const ir = ironM();
  for (const s of [-1, 1]) {
    const cx = x + s * (wS / 2 + 0.12);
    prism(g, [[0, 0], [0, y0 + 0.4], [land, y0 + 0.4], [out, 0.5], [out + 0.1, 0.5], [out + 0.1, 0]], 0.24, stM, cx);
    box(g, 0.34, 0.9, 0.34, stM, cx, 0.45, out - 0.05, true);  // 아래 기둥(뉴얼)
    mesh(g, new THREE.SphereGeometry(0.15, 10, 8), stM, cx, 1.0, out - 0.05);
    // 철 난간: 수평 + 경사 손잡이, 살
    const rh = 0.88;
    box(g, 0.05, 0.05, land - 0.1, ir, cx, y0 + 0.4 + rh, land / 2 + 0.05);
    const dz = out - 0.3 - land, dy = ct(out - 0.3) - ct(land), L = Math.hypot(dz, dy), rl = box(g, 0.05, 0.05, L, ir, cx, (ct(land) + ct(out - 0.3)) / 2 + rh, land + dz / 2); rl.rotation.x = Math.atan2(-dy, dz);
    if (!lite) for (let z = 0.2; z < out - 0.35; z += 0.2) box(g, 0.022, rh, 0.022, ir, cx, ct(z) + rh / 2, z);
    else box(g, 0.02, rh, 0.02, ir, cx, ct(land) + rh / 2, land);
  }
  return out;
}
// 철 울타리(지하 앞 공간) + 화단 덤불
function areaway(g, x0, x1, z, r, lite) {
  if (lite || x1 - x0 < 0.8) return;
  const ir = ironM(), L = x1 - x0, cx = (x0 + x1) / 2;
  box(g, L, 0.04, 0.04, ir, cx, 0.92, z); box(g, L, 0.04, 0.04, ir, cx, 0.15, z);
  for (let x = x0 + 0.07; x < x1 - 0.03; x += 0.15) { box(g, 0.02, 0.95, 0.02, ir, x, 0.5, z); mesh(g, new THREE.ConeGeometry(0.028, 0.09, 4), ir, x, 1.02, z); }
  for (const x of [x0, x1]) { box(g, 0.07, 1.05, 0.07, ir, x, 0.52, z); mesh(g, new THREE.SphereGeometry(0.05, 8, 6), ir, x, 1.08, z); }
  for (const s of [-1, 1]) box(g, 0.04, 0.04, z, ir, s < 0 ? x0 : x1, 0.92, z / 2);
  const n = Math.max(1, Math.floor(L / 1.3));
  for (let i = 0; i < n; i++) { const b = mesh(g, new THREE.IcosahedronGeometry(0.34 + r() * 0.12, 0), leafM(i % 3), x0 + (i + 0.5) * (L / n), 0.3, z * 0.5); b.scale.y = 0.85; }
}
// 문 옆 가스등 벽등
function sconce(g, x, y) {
  const ir = ironM();
  box(g, 0.05, 0.05, 0.28, ir, x, y, 0.14);
  mesh(g, new THREE.CylinderGeometry(0.12, 0.08, 0.34, 6), lampM(), x, y - 0.05, 0.3);
  mesh(g, new THREE.ConeGeometry(0.17, 0.16, 6), ir, x, y + 0.2, 0.3);
}
function chimneys(g, w, H, D, wm, r) {
  for (const s of [-1, 1]) {
    if (r() < 0.25) continue;
    const x = s * (w / 2 - 0.5), z = -D * (0.3 + r() * 0.3), h = 1.6 + r() * 0.8;
    box(g, 0.9, h, 0.75, wm, x, H + h / 2, z, true);
    box(g, 1.02, 0.14, 0.87, plain('#8c8478', 0.8), x, H + h, z);
    for (const k of [-1, 1]) mesh(g, new THREE.CylinderGeometry(0.1, 0.12, 0.42, 8), plain('#a8573a', 0.8), x + k * 0.2, H + h + 0.28, z);
  }
}

// ── 스타일 고르기(결정적 rng r) ──
const BRICK = ['#9c4a32', '#a85a3e', '#8a3f2c', '#b0664a'];
const BROWN = ['#84604a', '#8d6750', '#7a5641'];
const LIME = ['#f3ede1', '#ebe2cf'];
const SASH = ['#1b1d1c', '#1b1d1c', '#f0ebe0', '#24342c'];
const DOOR = ['#1d2a24', '#3b1c1a', '#1d2430', '#141414', '#5a3a1e'];
export function pickBoston(r, side, w, shop) {
  const roll = r();
  let kind;
  if (shop) kind = roll < 0.45 ? 'lime' : 'flat';
  else if (side === 'W') kind = roll < 0.42 ? 'bay' : roll < 0.8 ? 'bow' : 'lime';
  else if (side === 'E') kind = roll < 0.35 ? 'lime' : roll < 0.7 ? 'bow' : roll < 0.85 ? 'bay' : 'flat';
  else if (side === 'N') kind = roll < 0.45 ? 'flat' : roll < 0.8 ? 'bow' : 'bay';
  else kind = roll < 0.3 ? 'lime' : roll < 0.6 ? 'bow' : roll < 0.8 ? 'bay' : 'flat';
  if (kind === 'lime' && w < 6.8) kind = 'bow';
  const pick = (a) => a[Math.floor(r() * a.length)];
  return {
    kind, brick: pick(BRICK), brown: pick(BROWN), lime: pick(LIME), sash: pick(SASH), door: pick(DOOR),
    trimStone: r() < 0.55 ? 'brown' : 'lime', shutter: r() < 0.5 ? '#1c2a22' : null,
    roof: kind === 'lime' ? 'mansard' : r() < (kind === 'flat' ? 0.55 : 0.75) ? 'mansard' : 'flat', slate: pick(['#4b4f57', '#55534f']),
  };
}

// ── 한 채 ──
// o = { w, n(층 수, 망사드 제외), st(pickBoston), shop, liveDoor }. 반환 { door:{lx, pivot, out, shop...}, solids:[{x,z,r}](로컬, 충돌용) }
export function townhouse(g, o, r, lite) {
  const { w, st } = o, D = 12, n = o.shop ? Math.max(1, o.n - 1) : Math.max(2, o.n);
  const brownM = stone(st.brown, 3), limeM = stone(st.lime, 4), wm = st.kind === 'bay' ? brownM : st.kind === 'lime' ? limeM : brick(st.brick, '#c9b9a5');
  const trimStoneM = st.kind === 'bay' ? brownM : st.kind === 'lime' ? limeM : st.trimStone === 'brown' ? brownM : limeM;
  const trimHex = st.kind === 'bay' ? st.brown : st.kind === 'lime' ? st.lime : st.trimStone === 'brown' ? st.brown : st.lime;
  const sillHex = shadeHex(trimHex, st.kind === 'bay' ? 0.05 : -0.02);
  const sash = st.kind === 'lime' ? '#1b1d1c' : st.sash;
  const wst = { trim: sash, sill: sillHex, lintel: st.kind === 'bay' ? 'hood' : st.kind === 'lime' ? 'key' : 'flat', muntin: false, shutter: st.kind === 'flat' ? st.shutter : null };
  const cornM = st.kind === 'lime' ? limeM : plain(st.kind === 'bay' ? shadeHex(st.brown, -0.04) : '#2c2a28', 0.6);
  const solids = [];
  const shop = o.shop, stoopy = !shop && st.kind !== 'lime';
  const yP = shop ? 4.2 : stoopy ? 1.3 : 0.45;                    // 1층(파라) 바닥 높이
  const F0 = shop ? 0 : st.kind === 'lime' ? 4.3 : 3.9, FH = 3.3;  // 파라 층 높이, 위층
  const floorsY = []; { let y = yP; for (let f = 0; f < n; f++) { const fh = f === 0 && !shop ? F0 : FH; floorsY.push([y, fh]); y += fh; } }
  const H = floorsY[n - 1][0] + floorsY[n - 1][1] + 0.2;           // 처마
  // 몸통(가게면 1층 앞 5.2m 비움)
  if (shop) { box(g, w, H - yP, D, wm, 0, yP + (H - yP) / 2, -D / 2, true); box(g, w, yP, D - 5.2, wm, 0, yP / 2, -5.2 - (D - 5.2) / 2, true); for (const s of [-1, 1]) box(g, 0.12, yP, 5.2, wm, s * (w / 2 - 0.06), yP / 2, -2.6); }
  else if (st.kind === 'lime') { const bt = yP + F0; box(g, w, bt, D, rustic(st.lime), 0, bt / 2, -D / 2, true); box(g, w, H - bt, D, wm, 0, bt + (H - bt) / 2, -D / 2, true); }
  else box(g, w, H, D, wm, 0, H / 2, -D / 2, true);
  const winY = (f, k = 0.5) => floorsY[f][0] + floorsY[f][1] * k;
  const winH = (f) => (f === 0 && !shop ? 2.55 : f === n - 1 ? 1.9 : 2.2);
  let door = null, cols = [];

  if (shop) {
    const sf = storefront(g, w, shop, { live: o.liveDoor });
    door = { lx: sf.door.x, pivot: sf.door.pivot, out: 1.4, shop, spots: sf.spots, seats: sf.seats, clerk: sf.clerk };
    box(g, w - 0.02, 0.32, 0.32, trimStoneM, 0, yP + 0.08, 0.16);
    const m = Math.max(2, Math.round(w / 2.5)); cols = Array.from({ length: m }, (_, i) => -w / 2 + (w / m) * (i + 0.5));
    for (let f = 0; f < n; f++) for (const x of cols) windowUnit(g, x, winY(f, 0.5), 1.05, winH(f), wst, r, lite);
    for (let f = 1; f < n; f++) box(g, w - 0.02, 0.16, 0.12, trimStoneM, 0, floorsY[f][0] - 0.05, 0.06);
  } else if (st.kind === 'lime') {
    // 석회암 보자르: 러스티케이션 1층 + 가운데 아치 현관
    const m = w >= 9.6 ? 5 : 3, cw = w / m; cols = Array.from({ length: m }, (_, i) => -w / 2 + cw * (i + 0.5));
    const baseTop = yP + F0;
    box(g, w - 0.02, 0.36, 0.36, limeM, 0, baseTop + 0.05, 0.18, true);            // 띠돌림
    const mid = Math.floor(m / 2);
    const dr = doorway(g, cols[mid], { trim: shadeHex(st.lime, 0.04), door: st.door, pediment: true }, { steps: 2, live: o.liveDoor, w: 1.45, h: 2.85, base: yP });
    door = { lx: cols[mid], pivot: dr.pivot, out: 1.4 };
    sconce(g, cols[mid] - 1.35, yP + 2.3); sconce(g, cols[mid] + 1.35, yP + 2.3);
    cols.forEach((x, i) => { if (i !== mid) archWin(g, x, yP + 1.55, Math.min(1.2, cw * 0.5), 1.9, plain(sash, 0.5), limeM, r, lite); });
    // 2층(피아노 노빌레): 박공 창 + 가운데 발코니
    const f2 = 1;
    if (n > 1) {
      const y = winY(f2, 0.44), h = 2.2;
      cols.forEach((x, i) => {
        windowUnit(g, x, y, 1.1, h, { ...wst, lintel: 'flat' }, r, lite);
        (i % 2 === mid % 2 ? tri : seg)(g, x, y + h / 2 + 0.24, 1.6, 0.42, 0.26, limeM, 0.3);
        box(g, 1.55, 0.14, 0.3, limeM, x, y + h / 2 + 0.17, 0.15);
        for (const s of [-1, 1]) box(g, 0.14, 0.4, 0.2, limeM, x + s * 0.74, y + h / 2 - 0.05, 0.12);
      });
      const bx0 = cols[m > 3 ? 1 : 0] - cw * 0.45, bx1 = cols[m > 3 ? m - 2 : m - 1] + cw * 0.45;
      box(g, bx1 - bx0, 0.22, 0.85, limeM, (bx0 + bx1) / 2, floorsY[f2][0] + 0.1, 0.43, true);
      for (const x of cols.slice(m > 3 ? 1 : 0, m > 3 ? m - 1 : m)) box(g, 0.22, 0.45, 0.6, limeM, x, floorsY[f2][0] - 0.2, 0.3);
      balustrade(g, bx0 + 0.15, bx1 - 0.15, floorsY[f2][0] + 0.2, 0.68, limeM, lite, 0.95);
    }
    for (let f = 2; f < n; f++) for (const x of cols) { windowUnit(g, x, winY(f, 0.5), 1.05, winH(f), wst, r, lite); }
    // 필라스터(2층~처마) + 주두
    if (n > 1) for (let i = 1; i < m; i++) { const x = -w / 2 + cw * i, y0 = floorsY[1][0], y1 = H - 0.6; box(g, 0.42, y1 - y0, 0.12, limeM, x, (y0 + y1) / 2, 0.06, true); box(g, 0.56, 0.26, 0.2, limeM, x, y1 + 0.1, 0.1); }
    for (let f = 2; f < n; f++) box(g, w - 0.02, 0.14, 0.12, limeM, 0, floorsY[f][0] - 0.05, 0.06);
  } else {
    // 벽돌·브라운스톤 줄집: 한쪽 끝 문 칸 + 나머지(보우·베이·평면)
    const s = r() < 0.5 ? -1 : 1, xd = s * (w / 2 - 1.1), A = w - 2.2, xa = -s * 1.1;
    // 기단(지하층): 브라운스톤·석회암 앞판
    box(g, w - 0.02, yP, 0.14, st.kind === 'bay' ? brownM : trimStoneM, 0, yP / 2, 0.07, true);
    box(g, w - 0.02, 0.18, 0.24, trimStoneM, 0, yP + 0.02, 0.12);
    const wS = 1.7, out = stoop(g, xd, wS, yP, st.kind === 'bay' ? brownM : trimStoneM, lite);
    for (let z = 1.3; z < out; z += 0.6) solids.push({ x: xd, z, r: wS / 2 + 0.2 });
    const dr = doorway(g, xd, { trim: st.kind === 'bay' ? shadeHex(st.brown, 0.02) : st.trimStone === 'brown' ? shadeHex(st.brown, 0.02) : '#efe8da', door: st.door, pediment: st.kind === 'flat' && r() < 0.4 }, { steps: 0, live: o.liveDoor, w: 1.25, h: 2.55, base: yP });
    if (st.kind !== 'flat') for (const k of [-1, 1]) { box(g, 0.18, 0.55, 0.34, trimStoneM, xd + k * (1.25 / 2 + 0.4), yP + 2.55 + 0.32, 0.17); box(g, 0.18, 0.18, 0.2, trimStoneM, xd + k * (1.25 / 2 + 0.4), yP + 2.55 + 0.02, 0.1); }
    sconce(g, xd + (s > 0 ? -1 : 1) * 1.05, yP + 2.2);
    door = { lx: xd, pivot: dr.pivot, out: out + 0.6, rise: { y: yP, land: 1.0, len: out } };
    // 지하 창(쇠창살)
    const bwin = (x) => { windowUnit(g, x, 0.85, 0.85, 0.75, { ...wst, shutter: null, lintel: 'flat' }, r, true); if (!lite) for (let k = -2; k <= 2; k++) box(g, 0.02, 0.75, 0.02, ironM(), x + k * 0.16, 0.85, 0.14); };
    // 문 칸 위층 창
    for (let f = 1; f < n; f++) windowUnit(g, xd, winY(f, 0.5), 0.95, winH(f), wst, r, lite);
    const yTop = H - 0.55;
    if (st.kind === 'bow') {
      const cw = A - 0.4, p = Math.min(1.05, Math.max(0.8, cw * 0.3)), B = bowWall(g, xa, cw, p, 0, yTop, wm);
      // 층마다 띠(브라운스톤) + 꼭대기 판
      plate(g, bowPts(cw, p, 0.06).map(([x, z]) => [xa + x, z]), yP - 0.12, 0.2, trimStoneM);
      plate(g, bowPts(cw, p, 0.22).map(([x, z]) => [xa + x, z]), yTop, 0.3, cornM, true);
      for (let f = 1; f < n; f++) plate(g, bowPts(cw, p, 0.04).map(([x, z]) => [xa + x, z]), floorsY[f][0] - 0.12, 0.14, trimStoneM);
      const k = cw > 3.4 ? [-0.66, 0, 0.66] : [-0.45, 0.45];
      for (const t of k) {
        const th = t * B.a, fg = new THREE.Group(); fg.position.set(xa + (B.r + 0.03) * Math.sin(th), 0, B.zc + (B.r + 0.03) * Math.cos(th)); fg.rotation.y = th; g.add(fg);
        for (let f = 0; f < n; f++) windowUnit(fg, 0, winY(f, 0.5), Math.min(1.0, (2 * B.a * B.r) / k.length * 0.55), winH(f), { ...wst, lintel: 'key' }, r, lite);
        bwin(0);
      }
    } else if (st.kind === 'bay') {
      const cw = A - 0.3, PB = polyBay(g, xa, cw, 0, yTop, wm);
      const pts = PB.pts.map(([x, z]) => [x, z]).concat([[xa + cw / 2, -0.01], [xa - cw / 2, -0.01]]);
      const ring = (e) => [[xa - cw / 2 - e, 0], [PB.pts[1][0] - e * 0.4, PB.p + e], [PB.pts[2][0] + e * 0.4, PB.p + e], [xa + cw / 2 + e, 0]];
      plate(g, ring(0.22), yTop, 0.3, cornM, true);
      for (let f = 1; f < n; f++) plate(g, ring(0.05), floorsY[f][0] - 0.12, 0.14, brownM);
      void pts;
      for (const fc of PB.faces) {
        const fg = new THREE.Group(); fg.position.set(fc.x, 0, fc.z); fg.rotation.y = fc.ry; g.add(fg);
        const ww = fc.ry === 0 ? Math.min(1.1, fc.w * 0.55) : Math.min(0.75, fc.w * 0.6);
        for (let f = 0; f < n; f++) windowUnit(fg, 0, winY(f, 0.5), ww, winH(f), wst, r, lite);
        bwin(0);
      }
    } else {
      // 평면(Beacon Hill): 덧창 + 파라 층 철 발코넷
      const m = Math.max(1, Math.round(A / 2.3)), cwid = A / m;
      for (let i = 0; i < m; i++) {
        const x = xa - A / 2 + cwid * (i + 0.5);
        for (let f = 0; f < n; f++) windowUnit(g, x, winY(f, 0.5), Math.min(1.1, cwid * 0.48), winH(f), wst, r, lite);
        balconet(g, x, floorsY[0][0] + 0.08, Math.min(1.1, cwid * 0.48), lite);
        bwin(x);
      }
      for (let f = 1; f < n; f++) box(g, w - 0.02, 0.14, 0.1, trimStoneM, 0, floorsY[f][0] - 0.05, 0.05);
    }
    if (st.kind === 'flat') areaway(g, s > 0 ? -w / 2 + 0.15 : xd + wS / 2 + 0.4, s > 0 ? xd - wS / 2 - 0.4 : w / 2 - 0.15, 1.0, r, lite);
    else if (!lite) for (const x of [xa - A / 2 + 0.5, xa + A / 2 - 0.5]) { const b = mesh(g, new THREE.IcosahedronGeometry(0.42, 0), leafM(Math.floor(r() * 3)), x, 0.32, 0.55); b.scale.set(1.2, 0.8, 0.7); }
    cols = [xa - A / 4, xa + A / 4, xd];
    if (A < 3.6) cols = [xa, xd];
  }
  // 처마 코니스
  cornice(g, w, H - 0.05, st.kind === 'lime' ? 0.75 : 0.62, cornM, lite);
  // 지붕
  if (st.kind === 'lime') {
    balustrade(g, -w / 2 + 0.2, w / 2 - 0.2, H + 0.3, 0.25, limeM, lite, 0.9);
    mansard(g, w, H + 0.3, D, cols.length > 3 ? cols.filter((_, i) => i % 2 === 0) : cols, { lite, r, trim: copperM(), roundDormer: true, zf: -0.6, slate: st.slate });
  } else if (st.roof === 'mansard') mansard(g, w, H + 0.3, D, cols, { lite, r, trim: plain('#e9e2d4', 0.55), zf: 0.05, slate: st.slate });
  else { box(g, w - 0.02, 0.7, 0.3, wm, 0, H + 0.62, -0.15, true); box(g, w - 0.02, 0.1, 0.36, cornM, 0, H + 1.0, -0.15); }
  chimneys(g, w, H + (st.roof === 'mansard' || st.kind === 'lime' ? 3.4 : 0.6), D, brick(st.brick, '#c9b9a5'), r);
  if (!lite && r() < 0.3) box(g, 1.5, 1.0, 1.5, plain('#8f9499', 0.5, 0.4), (r() - 0.5) * w * 0.4, H + 0.5, -D * 0.7, true);
  return { door, solids, H };
}
function shadeHex(hex, d) { const o = hsl(hex); return '#' + new THREE.Color().setHSL(o.h, o.s, Math.max(0, Math.min(1, o.l + d))).getHexString(); }

// ── Back Bay 교회(Arlington Street Church 풍): 붉은 벽돌 본당·브라운스톤 테·아치 창, 기둥 현관, 시계 첨탑 ──
export function bostonChurch(g, r, lite) {
  const bm = brick('#9a4630', '#d8ccbb'), bs = stone('#8a6650', 3), wt = plain('#f3efe6', 0.55), dk = plain('#2a2420', 0.6), cu = copperM();
  const W = 13, D = 22, H = 12.5;
  box(g, W, H, D, bm, 0, H / 2, -D / 2 - 1.2, true);
  box(g, W + 0.1, 0.9, 0.3, bs, 0, 0.45, -1.05);                                    // 기단
  slab(g, [[-W / 2 - 0.3, H], [W / 2 + 0.3, H], [0, H + 4.2]], D + 0.4, slate('#4a4b55'), -1.0, true); // 박공 지붕
  tri(g, 0, H - 0.05, W + 0.6, 4.3, 0.4, bs, -0.8);                                 // 앞 박공 테
  tri(g, 0, H + 0.35, W - 1.4, 3.3, 0.2, bm, -0.6);
  oculus(g, 0, H + 1.6, 0.9, bs, -0.4);
  cornice(g, W, H - 0.15, 0.6, bs, lite, false);
  // 앞면(z=-1.2): 양옆 큰 아치 창
  const fr = new THREE.Group(); fr.position.z = -1.2; g.add(fr);
  for (const s of [-1, 1]) { archWin(fr, s * 4.4, 6.4, 1.5, 4.6, plain('#2e2a26', 0.5), bs, r, lite); box(fr, 0.7, H - 1, 0.3, bs, s * (W / 2 - 0.3), H / 2, 0.15, true); }
  // 기둥 현관(주랑): 기둥 4 + 엔타블러처 + 박공, 계단 셋
  const pw = 6.4, pd = 2.6, ph = 6.2;
  for (let i = 0; i < 3; i++) box(g, pw + 1.6 - i * 0.4, 0.18, pd + 0.9 - i * 0.3, plain('#b9b2a6', 0.85), 0, 0.09 + i * 0.18, -1.2 + (pd + 0.9 - i * 0.3) / 2);
  for (let i = 0; i < 4; i++) {
    const x = -pw / 2 + 0.35 + i * ((pw - 0.7) / 3);
    mesh(g, new THREE.CylinderGeometry(0.26, 0.3, ph - 0.9, 14), wt, x, 0.54 + (ph - 0.9) / 2, -1.2 + pd - 0.35, true);
    box(g, 0.7, 0.2, 0.7, wt, x, 0.64, -1.2 + pd - 0.35); box(g, 0.66, 0.22, 0.66, wt, x, ph - 0.25, -1.2 + pd - 0.35);
  }
  box(g, pw + 0.4, 0.75, pd + 0.2, wt, 0, ph + 0.2, -1.2 + pd / 2, true);
  tri(g, 0, ph + 0.55, pw + 0.8, 1.6, pd + 0.4, wt, -1.2 + pd + 0.3);
  box(g, 2.0, 3.6, 0.1, dk, 0, 2.34, -1.13); mesh(g, new THREE.CircleGeometry(1.0, 16, 0, Math.PI), glassDark(1), 0, 4.14, -1.12);
  // 첨탑: 벽돌 몸통(본당 위로) → 흰 종탑(아치 구멍·기둥) → 시계 → 팔각 랜턴 → 첨탑
  const tx = 0, tz = -4.6, T = 5.4;
  box(g, T, 20, T, bm, tx, 10, tz, true);
  for (const y of [H, 16.5]) box(g, T + 0.3, 0.35, T + 0.3, bs, tx, y, tz);
  for (const s of [0, 1, 2, 3]) {
    const a = (s * Math.PI) / 2, fg = new THREE.Group(); fg.position.set(tx + Math.sin(a) * (T / 2), 0, tz + Math.cos(a) * (T / 2)); fg.rotation.y = a; g.add(fg);
    mesh(fg, new THREE.CircleGeometry(1.05, 28), plain('#f6f1e2', 0.5), 0, 18.3, 0.03);               // 시계
    mesh(fg, new THREE.TorusGeometry(1.1, 0.09, 6, 28), plain('#c9a646', 0.35, 0.7), 0, 18.3, 0.05);
    box(fg, 0.07, 0.75, 0.03, dk, 0, 18.6, 0.06); const hh = box(fg, 0.08, 0.55, 0.03, dk, 0.18, 18.45, 0.07); hh.rotation.z = -1.0;
    box(fg, 1.1, 2.6, 0.1, dk, 0, 22.1, 0.06); mesh(fg, new THREE.CircleGeometry(0.55, 14, 0, Math.PI), dk, 0, 23.4, 0.06);  // 종탑 아치 구멍
    for (const k of [-1, 1]) mesh(fg, new THREE.CylinderGeometry(0.16, 0.18, 3.0, 10), wt, k * 1.6, 22.1, 0.2);
  }
  box(g, T - 0.2, 0.6, T - 0.2, wt, tx, 20.3, tz); box(g, T + 0.2, 4.4, T + 0.2, wt, tx, 22.6, tz, true); box(g, T + 0.7, 0.5, T + 0.7, wt, tx, 25.0, tz);
  balustrade(g, tx - T / 2, tx + T / 2, 25.25, tz + T / 2 + 0.15, wt, true, 0.8);
  mesh(g, new THREE.CylinderGeometry(1.9, 2.1, 3.2, 8), wt, tx, 26.9, tz, true);
  mesh(g, new THREE.CylinderGeometry(1.25, 1.35, 2.2, 8), wt, tx, 29.6, tz, true);
  mesh(g, new THREE.ConeGeometry(1.25, 9.5, 8), cu, tx, 35.4, tz, true);
  mesh(g, new THREE.SphereGeometry(0.22, 10, 8), plain('#d4af37', 0.3, 0.9), tx, 40.3, tz);
  box(g, 0.06, 1.4, 0.06, plain('#d4af37', 0.3, 0.9), tx, 41.1, tz);
}
