// House — 가구·문·창 목록과 3D 모델(코드로 만든 모양), 바닥 재질 텍스처.
// 모델은 미터 단위, 원점 = 바닥 가운데, x = 폭, z = 깊이(+z 가 앞), y = 위.
import * as THREE from '../vendor/three.module.min.js';
import { M, shade, WOOD, WALNUT, OAK, METAL, BLACK, WHITE, CHROME, metal, glass, glow, add, bx, rb, cy, sp, legs, handle, drawers, shaker, rod, pd, fuse, rng, shelfBooks, booksMesh, mirrorM } from './kit.js';
import { PROPS, PROP_PARTS, PROP_CATS, bookcase, fig, curtains, framed } from './props.js';
import { OPENINGS, buildDoor, buildWindow } from './openings.js';
export { OPENINGS, M };
export { FLOORS, WALLS, floorCanvasOf, floorTexture, floorBump, wallCanvasOf, wallTexture, wallBump, lawnTexture, skyTexture, onTexture, prefetch, prefetchView } from './tex.js';

/* ---------- 가구 모델 ---------- */
// P(부분, 기본색) = 그 부분 색(사용자가 바꿨으면 그 색). 고르지 않은 부분은 기본색
function sofa(g, w, d, h, c, P = pd, o = {}) {
  const fab = M(c, { r: 0.92 }), dark = M(shade(c, -0.12), { r: 0.92 });
  const arm = o.arms === false ? 0 : Math.min(0.18, w * 0.12), legH = 0.08, seatH = Math.min(0.46, h * 0.55), back = Math.min(0.22, d * 0.26);
  legs(g, M(P('legs', WALNUT), { r: 0.5 }), w - 0.06, d - 0.08, legH, 0.06, 0.018, 0.012);
  rb(g, dark, w, seatH - legH - 0.12, d, 0, legH + (seatH - legH - 0.12) / 2, 0, 0.03);
  if (arm) for (const s of [-1, 1]) rb(g, fab, arm, h * 0.78 - legH, d, s * (w / 2 - arm / 2), legH + (h * 0.78 - legH) / 2, 0, 0.06);
  rb(g, fab, w - 2 * arm + 0.02, h - legH, back, 0, legH + (h - legH) / 2, -d / 2 + back / 2, 0.06);
  const n = Math.max(1, Math.round((w - 2 * arm) / 0.75)), cw = (w - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + arm + cw * (i + 0.5);
    rb(g, fab, cw - 0.012, 0.14, d - back - 0.02, x, seatH - 0.06, back / 2 + 0.01, 0.05);
    rb(g, fab, cw - 0.05, h * 0.5, 0.16, x, seatH + h * 0.2, -d / 2 + back + 0.05, 0.07).rotation.x = -0.12;
  }
  const pc = P('pillow', null); // 쿠션(고르면 생김)
  if (pc && w > 1.1) for (const s of [-1, 1]) rb(g, M(pc, { r: 0.95 }), 0.4, 0.38, 0.12, s * (w / 2 - arm - 0.28), seatH + 0.2, -d / 2 + back + 0.16, 0.06).rotation.set(-0.2, s * 0.25, s * 0.08);
}
function sectional(g, w, d, h, c, P = pd) {
  const fab = M(c, { r: 0.92 }), dark = M(shade(c, -0.12), { r: 0.92 });
  const sd = Math.min(0.95, d * 0.55), back = 0.2, seatH = 0.44, arm = 0.16;
  for (const [x, z] of [[-w / 2 + 0.08, -d / 2 + 0.08], [w / 2 - 0.08, -d / 2 + 0.08], [-w / 2 + 0.08, -d / 2 + sd - 0.08], [w / 2 - 0.08, d / 2 - 0.08], [w / 2 - sd + 0.08, d / 2 - 0.08]]) cy(g, M(P('legs', WALNUT)), 0.018, 0.014, 0.08, x, 0.04, z, 12);
  rb(g, dark, w, 0.24, sd, 0, 0.2, -d / 2 + sd / 2, 0.03);
  rb(g, dark, sd, 0.24, d - sd, w / 2 - sd / 2, 0.2, sd / 2, 0.03);
  rb(g, fab, w, h - 0.08, back, 0, 0.08 + (h - 0.08) / 2, -d / 2 + back / 2, 0.06);
  rb(g, fab, arm, h * 0.72, sd, -w / 2 + arm / 2, h * 0.36 + 0.04, -d / 2 + sd / 2, 0.06);
  rb(g, fab, sd, h * 0.72, arm, w / 2 - sd / 2, h * 0.36 + 0.04, d / 2 - arm / 2, 0.06);
  const n = Math.max(1, Math.round((w - arm - sd) / 0.75)), cw = (w - arm - sd) / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + arm + cw * (i + 0.5); rb(g, fab, cw - 0.012, 0.14, sd - back - 0.02, x, seatH - 0.06, -d / 2 + back + (sd - back) / 2, 0.05); rb(g, fab, cw - 0.05, h * 0.5, 0.16, x, seatH + h * 0.2, -d / 2 + back + 0.05, 0.07).rotation.x = -0.12; }
  rb(g, fab, sd - 0.03, 0.14, d - back - arm - 0.02, w / 2 - sd / 2, seatH - 0.06, (back - arm) / 2, 0.05);
}
function armchair(g, w, d, h, c, P) { sofa(g, w, d, h, c, P); }
function pouf(g, w, d, h, c) { const r = Math.min(w, d) / 2; const m = cy(g, M(c, { r: 0.95 }), r, r * 0.92, h - 0.02, 0, (h - 0.02) / 2 + 0.01, 0, 32); m.scale.z = d / w; sp(g, M(c, { r: 0.95 }), r * 0.98, 0, h - 0.05, 0, 1, 0.12, d / w); }

function bed(g, w, d, h, c, P = pd) {
  const fc = P('frame', OAK), frame = M(fc, { r: 0.6 }), sheet = M(P('sheet', '#fbfbf9'), { r: 0.95 }), duvet = M(c, { r: 0.95 }), pil = M(P('pillow', '#fbfbf9'), { r: 0.95 });
  const fh = 0.3, mh = 0.22, head = 0.08;
  bx(g, frame, w, fh - 0.06, d - head, 0, 0.06 + (fh - 0.06) / 2, head / 2);
  legs(g, frame, w - 0.02, d - head - 0.02, 0.06, 0.06, 0.03);
  rb(g, M(P('head', shade(fc, -0.08)), { r: 0.6 }), w + 0.02, h, head, 0, h / 2, -d / 2 + head / 2, 0.025);
  rb(g, sheet, w - 0.06, mh, d - head - 0.06, 0, fh + mh / 2, head / 2, 0.05);
  rb(g, duvet, w - 0.02, 0.07, (d - head) * 0.68, 0, fh + mh + 0.01, d / 2 - (d - head) * 0.34 - 0.01, 0.035);
  rb(g, M(shade(c, -0.08), { r: 0.95 }), w - 0.02, 0.075, 0.16, 0, fh + mh + 0.015, d / 2 - (d - head) * 0.68, 0.035);
  const np = w > 1.3 ? 2 : 1, pw = (w - 0.2) / np;
  for (let i = 0; i < np; i++) rb(g, pil, pw - 0.06, 0.13, 0.42, -w / 2 + 0.1 + pw * (i + 0.5), fh + mh + 0.06, -d / 2 + head + 0.27, 0.06).rotation.x = -0.25;
}
function nightstand(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.6 });
  bx(g, m, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(g, M(P('legs', WALNUT)), 0.015, 0.01, 0.12, sx * (w / 2 - 0.04), 0.06, sz * (d / 2 - 0.04), 8);
  drawers(g, M(shade(c, 0.04), { r: 0.6 }), w - 0.04, 0.14, h - 0.02, d / 2 + 0.002, 1, 2);
}
function desk(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.45 }), lm = M(P('legs', c), { r: 0.45 }), top = 0.035;
  bx(g, m, w, top, d, 0, h - top / 2, 0);
  bx(g, m, w - 0.1, 0.1, d - 0.08, 0, h - top - 0.05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = cy(g, lm, 0.022, 0.012, h - top, sx * (w / 2 - 0.05), (h - top) / 2, sz * (d / 2 - 0.05), 8);
    leg.rotation.z = sx * 0.03; leg.rotation.x = -sz * 0.03;
    cy(g, M('#b08d57', { r: 0.3, m: 0.8 }), 0.012, 0.012, 0.04, sx * (w / 2 - 0.05 - sx * 0.018), 0.02, sz * (d / 2 - 0.05 - sz * 0.018), 8);
  }
  for (const x of [-w / 4, w / 4]) { bx(g, M(shade(c, 0.04), { r: 0.45 }), w * 0.42, 0.075, 0.012, x, h - top - 0.05, d / 2 - 0.035); cy(g, M('#b08d57', { r: 0.3, m: 0.8 }), 0.008, 0.008, 0.02, x, h - top - 0.05, d / 2 - 0.02, 8).rotation.x = Math.PI / 2; }
}
function curvedDesk(g, w, d, h, c) {
  const m = M(c, { r: 0.45 }), top = 0.035;
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, d / 2 - d * 0.35);
  s.quadraticCurveTo(0, d / 2 + d * 0.25, -w / 2, d / 2 - d * 0.35); s.lineTo(-w / 2, -d / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: top, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 24 });
  geo.rotateX(Math.PI / 2); geo.translate(0, h, 0);
  add(g, geo, m, 0, 0, 0);
  const apr = new THREE.Shape(); const a = w / 2 - 0.05, b = d / 2 - 0.05;
  apr.moveTo(-a, -b); apr.lineTo(a, -b); apr.lineTo(a, b - d * 0.35); apr.quadraticCurveTo(0, b + d * 0.2, -a, b - d * 0.35); apr.lineTo(-a, -b);
  const g2 = new THREE.ExtrudeGeometry(apr, { depth: 0.09, bevelEnabled: false, curveSegments: 24 }); g2.rotateX(Math.PI / 2); g2.translate(0, h - top, 0); add(g, g2, m, 0, 0, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const leg = cy(g, m, 0.022, 0.012, h - top, sx * (w / 2 - 0.06), (h - top) / 2, sz * (d / 2 - 0.06) - (sz > 0 ? d * 0.12 : 0), 8); leg.rotation.z = sx * 0.03; }
  bx(g, M(shade(c, 0.04)), w * 0.4, 0.07, 0.01, 0, h - top - 0.05, d / 2 - 0.035 + d * 0.06);
}
function cornerDesk(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.45 }), t = 0.03, dw = Math.min(0.7, d * 0.5);
  bx(g, m, w, t, dw, 0, h - t / 2, -d / 2 + dw / 2);
  bx(g, m, dw, t, d - dw, -w / 2 + dw / 2, h - t / 2, dw / 2);
  const leg = M(P('legs', BLACK), { r: 0.4, m: 0.6 });
  for (const [x, z] of [[w / 2 - 0.04, -d / 2 + 0.04], [w / 2 - 0.04, -d / 2 + dw - 0.04], [-w / 2 + 0.04, -d / 2 + 0.04], [-w / 2 + 0.04, d / 2 - 0.04], [-w / 2 + dw - 0.04, d / 2 - 0.04]]) bx(g, leg, 0.04, h - t, 0.04, x, (h - t) / 2, z);
}
function officeChair(g, w, d, h, c, P = pd) {
  const k = M(P('frame', BLACK), { r: 0.4, m: 0.5 }), f = M(c, { r: 0.85 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const leg = bx(g, k, 0.035, 0.03, w * 0.46, Math.sin(a) * w * 0.22, 0.06, Math.cos(a) * w * 0.22); leg.rotation.y = a; sp(g, k, 0.025, Math.sin(a) * w * 0.44, 0.025, Math.cos(a) * w * 0.44); }
  cy(g, M(CHROME, { r: 0.2, m: 0.9 }), 0.025, 0.025, 0.34, 0, 0.24, 0, 12);
  rb(g, f, w * 0.82, 0.09, d * 0.78, 0, 0.46, 0.02, 0.035);
  const back = rb(g, f, w * 0.78, h - 0.56, 0.07, 0, 0.5 + (h - 0.56) / 2, -d * 0.36, 0.03); back.rotation.x = -0.1;
  for (const s of [-1, 1]) { bx(g, k, 0.03, 0.2, 0.03, s * w * 0.42, 0.58, 0.02); rb(g, k, 0.06, 0.03, 0.24, s * w * 0.42, 0.68, 0.02, 0.012); }
}
const bookshelf = bookcase({ seed: 97, bay: 1.3 });
function diningTable(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.5 }), lm = M(P('legs', c), { r: 0.5 }); rb(g, m, w, 0.04, d, 0, h - 0.02, 0, 0.008); bx(g, lm, w - 0.16, 0.08, d - 0.16, 0, h - 0.08, 0); legs(g, lm, w, d, h - 0.04, 0.08, 0.03, 0.022); }
function roundTable(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.5 }), lm = M(P('legs', c), { r: 0.5 }); const t = cy(g, m, w / 2, w / 2, 0.035, 0, h - 0.0175, 0, 48); t.scale.z = d / w; cy(g, lm, 0.04, 0.05, h - 0.035, 0, (h - 0.035) / 2, 0, 16); const b = cy(g, lm, w * 0.22, w * 0.25, 0.03, 0, 0.015, 0, 32); b.scale.z = d / w; }
function coffeeTable(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.45 }), lm = M(P('legs', c), { r: 0.45 }); rb(g, m, w, 0.04, d, 0, h - 0.02, 0, 0.015); bx(g, lm, w - 0.06, 0.02, d - 0.06, 0, 0.12, 0); legs(g, lm, w, d, h - 0.04, 0.04, 0.02); }
function sideTable(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.45 }); const t = cy(g, m, w / 2, w / 2, 0.03, 0, h - 0.015, 0, 32); t.scale.z = d / w; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const l = cy(g, M(P('legs', BLACK), { r: 0.4, m: 0.6 }), 0.012, 0.012, h - 0.03, Math.sin(a) * w * 0.32, (h - 0.03) / 2, Math.cos(a) * d * 0.32, 8); l.rotation.z = Math.sin(a) * 0.08; l.rotation.x = -Math.cos(a) * 0.08; } }
function chair(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.55 }), seat = 0.46;
  legs(g, m, w, d, seat - 0.03, 0.03, 0.018, 0.014);
  rb(g, M(P('seat', shade(c, 0.05)), { r: 0.7 }), w, 0.05, d, 0, seat - 0.02, 0, 0.015);
  for (const s of [-1, 1]) bx(g, m, 0.03, h - seat, 0.03, s * (w / 2 - 0.03), seat + (h - seat) / 2, -d / 2 + 0.03);
  rb(g, m, w - 0.02, 0.16, 0.025, 0, h - 0.1, -d / 2 + 0.03, 0.01).rotation.x = 0.08;
  bx(g, m, w - 0.06, 0.03, 0.02, 0, seat + 0.12, -d / 2 + 0.03);
}
function stool(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.5 }), lk = M(P('legs', BLACK), { r: 0.4, m: 0.6 }); const t = cy(g, m, w / 2, w / 2 * 0.95, 0.04, 0, h - 0.02, 0, 28); t.scale.z = d / w; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const l = cy(g, lk, 0.012, 0.014, h - 0.04, Math.sin(a) * w * 0.32, (h - 0.04) / 2, Math.cos(a) * d * 0.32, 8); l.rotation.z = -Math.sin(a) * 0.1; l.rotation.x = Math.cos(a) * 0.1; } const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.3, 0.008, 6, 24), lk); ring.rotation.x = Math.PI / 2; ring.position.y = h * 0.32; g.add(ring); }
function wardrobe(g, w, d, h, c) {
  const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.08, d - 0.02, 0, 0.08 + (h - 0.08) / 2, -0.01); bx(g, M(shade(c, -0.15)), w - 0.04, 0.08, d - 0.05, 0, 0.04, -0.01);
  const n = Math.max(2, Math.round(w / 0.5)), dw = w / n, f = M(shade(c, 0.02), { r: 0.55 });
  for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5), H = h - 0.12; shaker(g, f, dw - 0.005, H, x, 0.085 + H / 2, d / 2 - 0.008, 0.07); bx(g, f, dw - 0.13, 0.06, 0.018, x, 0.085 + H * 0.42, d / 2 - 0.0085); handle(g, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.035), 0.08 + (h - 0.08) * 0.5, d / 2 + 0.012, 0.26, true); }
  rb(g, m, w + 0.03, 0.035, d + 0.015, 0, h - 0.0175, 0, 0.01);
}
function dresser(g, w, d, h, c, P = pd, rows = 3) { const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.1, d, 0, 0.1 + (h - 0.1) / 2, 0); legs(g, M(P('legs', WALNUT)), w - 0.04, d - 0.04, 0.1, 0.04, 0.015, 0.01); drawers(g, M(P('front', shade(c, 0.04)), { r: 0.55 }), w - 0.04, 0.12, h - 0.02, d / 2 + 0.002, w > 0.9 ? 2 : 1, rows); }
function tvStand(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0); legs(g, M(P('legs', BLACK), { r: 0.4, m: 0.6 }), w - 0.06, d - 0.06, 0.12, 0.04, 0.012); const n = Math.max(2, Math.round(w / 0.45)), dw = (w - 0.04) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.02 + dw * (i + 0.5); bx(g, M(i % 2 ? shade(c, 0.05) : shade(c, -0.04), { r: 0.6 }), dw - 0.01, h - 0.16, 0.015, x, 0.12 + (h - 0.12) / 2, d / 2 + 0.002); } }
function cubeShelf(g, w, d, h, c) { const m = M(c, { r: 0.6 }), t = 0.02; const nx = Math.max(1, Math.round(w / 0.36)), ny = Math.max(1, Math.round(h / 0.36)); for (let i = 0; i <= nx; i++) bx(g, m, t, h, d, -w / 2 + t / 2 + i * (w - t) / nx, h / 2, 0); for (let j = 0; j <= ny; j++) bx(g, m, w, t, d, 0, t / 2 + j * (h - t) / ny, 0); bx(g, M(shade(c, -0.05)), w, h, 0.006, 0, h / 2, -d / 2 + 0.003); const cols = ['#c9b79c', '#8aa39b', '#d8c3a5', '#6b7f99']; let k = 0; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j * 2) % 3 === 0) { const cw = (w - t) / nx - t, ch = (h - t) / ny - t; rb(g, M(cols[k++ % 4], { r: 0.9 }), cw * 0.9, ch * 0.85, d * 0.85, -w / 2 + t + (i + 0.5) * (w - t) / nx - t / 2, t + j * (h - t) / ny + ch * 0.43, 0.01, 0.01); } }

function counter(g, w, d, h, c, P = pd, o = {}) {
  const m = M(c, { r: 0.5 }), top = M(P('top', o.top || '#efece6'), { r: 0.16, t: 'marble' });
  bx(g, M('#2b2b2b', { t: '' }), w - 0.04, 0.1, d - 0.08, 0, 0.05, -0.02);
  bx(g, m, w, h - 0.14, d - 0.045, 0, 0.1 + (h - 0.14) / 2, -0.0225);
  rb(g, top, w, 0.04, d, 0, h - 0.02, 0, 0.005);
  if (o.splash !== false) rb(g, top, w, 0.09, 0.016, 0, h + 0.045, -d / 2 + 0.008, 0.004);
  if (!o.noDoors) { const n = Math.max(1, Math.round(w / 0.6)), dw = w / n, f = M(shade(c, 0.03), { r: 0.5 }); for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); shaker(g, f, dw - 0.006, 0.15, x, h - 0.125, d / 2 - 0.034, 0.035); shaker(g, f, dw - 0.006, h - 0.31, x, 0.105 + (h - 0.31) / 2, d / 2 - 0.034); handle(g, x, h - 0.125, d / 2 - 0.014, Math.min(0.16, dw * 0.4)); handle(g, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.035), h - 0.32, d / 2 - 0.014, 0.12, true); } }
}
function sinkCounter(g, w, d, h, c, P) {
  counter(g, w, d, h, c, P);
  const s = bx(g, M(CHROME, { r: 0.15, m: 0.9 }), Math.min(0.6, w - 0.1), 0.012, d * 0.6, 0, h + 0.001, 0.02); s.castShadow = false;
  bx(g, M('#9aa0a6', { r: 0.2, m: 0.85 }), Math.min(0.56, w - 0.14), 0.01, d * 0.54, 0, h + 0.004, 0.02);
  const tap = M(CHROME, { r: 0.12, m: 0.95 }); cy(g, tap, 0.015, 0.018, 0.26, 0, h + 0.13, -d / 2 + 0.08, 12);
  const sp2 = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.013, 8, 16, Math.PI), tap); sp2.position.set(0, h + 0.26, -d / 2 + 0.16); sp2.rotation.y = Math.PI / 2; g.add(sp2);
}
function stove(g, w, d, h, c) {
  counter(g, w, d, h, c, pd, { noDoors: true, top: '#1d1d1f' });
  bx(g, M('#2a2a2c', { r: 0.3, m: 0.4 }), w - 0.04, h - 0.3, 0.02, 0, 0.12 + (h - 0.3) / 2, d / 2 - 0.02);
  bx(g, M('#111', { r: 0.05, op: 0.7 }), w - 0.16, h - 0.5, 0.01, 0, 0.18 + (h - 0.5) / 2, d / 2 - 0.006);
  handle(g, 0, h - 0.22, d / 2, w * 0.7);
  for (const [x, z, r] of [[-w / 4, -d / 6, 0.1], [w / 4, -d / 6, 0.08], [-w / 4, d / 5, 0.08], [w / 4, d / 5, 0.1]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 28), M('#555', { r: 0.4 })); ring.rotation.x = Math.PI / 2; ring.position.set(x, h + 0.002, z); g.add(ring); }
}
function fridge(g, w, d, h, c) {
  const m = M(c, { r: 0.25, m: 0.6 });
  rb(g, m, w, h, d - 0.03, 0, h / 2, -0.015, 0.025);
  rb(g, M(shade(c, 0.03), { r: 0.25, m: 0.6 }), w - 0.01, h * 0.62, 0.04, 0, h * 0.38 + 0.01, d / 2 - 0.03, 0.015);
  rb(g, M(shade(c, 0.03), { r: 0.25, m: 0.6 }), w - 0.01, h * 0.34, 0.04, 0, h * 0.84, d / 2 - 0.03, 0.015);
  handle(g, -w / 2 + 0.07, h * 0.55, d / 2 - 0.0, h * 0.3, true); handle(g, -w / 2 + 0.07, h * 0.78, d / 2 - 0.0, h * 0.12, true);
}
function island(g, w, d, h, c, P) { counter(g, w, d, h, c, P, { top: '#f6f4ef', splash: false }); const b = M(shade(c, 0.04), { r: 0.5 }); bx(g, b, w - 0.04, h - 0.18, 0.015, 0, 0.1 + (h - 0.18) / 2, -d / 2 + 0.03); }
function wallCabinet(g, w, d, h, c) { const m = M(c, { r: 0.5 }); bx(g, m, w, h, d - 0.022, 0, h / 2, -0.011); const n = Math.max(1, Math.round(w / 0.5)), dw = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); shaker(g, M(shade(c, 0.03), { r: 0.5 }), dw - 0.006, h - 0.006, x, h / 2, d / 2 - 0.011); handle(g, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.035), 0.12, d / 2 + 0.009, 0.12, true); } }

function toilet(g, w, d, h, c) {
  const m = M(c, { r: 0.18 });
  rb(g, m, w * 0.95, h - 0.38, 0.2, 0, 0.38 + (h - 0.38) / 2, -d / 2 + 0.1, 0.03);
  const bowl = cy(g, m, w * 0.42, w * 0.26, 0.4, 0, 0.2, 0.06, 28); bowl.scale.z = 1.35;
  const seat = new THREE.Mesh(new THREE.TorusGeometry(w * 0.33, 0.035, 10, 28), m); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.35; seat.position.set(0, 0.41, 0.06); seat.castShadow = true; g.add(seat);
  const lid = cy(g, m, w * 0.42, w * 0.42, 0.02, 0, 0.44, 0.06, 28); lid.scale.z = 1.3;
}
function bathtub(g, w, d, h, c) {
  const m = M(c, { r: 0.15 });
  const e = 0.07; rb(g, m, w - 0.02, h * 0.32, d - 0.02, 0, h * 0.16, 0, 0.03);
  for (const s of [-1, 1]) { rb(g, m, w, h, e, 0, h / 2, s * (d - e) / 2, 0.025); rb(g, m, e, h, d - 0.02, s * (w - e) / 2, h / 2, 0, 0.025); }
  cy(g, metal(), 0.022, 0.022, 0.004, -w / 2 + 0.24, h * 0.323, 0, 20);
  const tap = M(CHROME, { r: 0.12, m: 0.95 }); cy(g, tap, 0.015, 0.015, 0.12, -w / 2 + 0.06, h + 0.06, 0, 10); bx(g, tap, 0.1, 0.02, 0.025, -w / 2 + 0.1, h + 0.11, 0);
}
function vanity(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.5 });
  bx(g, m, w, h - 0.2, d, 0, 0.2 + (h - 0.2) / 2, 0); bx(g, M('#2a2a2a'), w - 0.06, 0.2, d - 0.06, 0, 0.1, -0.02);
  drawers(g, M(shade(c, 0.04), { r: 0.5 }), w - 0.04, 0.22, h - 0.06, d / 2 + 0.002, w > 0.9 ? 2 : 1, 2);
  bx(g, M(P('top', '#f6f4f0'), { r: 0.2 }), w, 0.04, d, 0, h - 0.02, 0);
  const basin = cy(g, M('#ffffff', { r: 0.15 }), 0.2, 0.15, 0.12, 0, h + 0.06, 0.02, 28); basin.scale.z = 0.8;
  const tap = M(CHROME, { r: 0.12, m: 0.95 }); cy(g, tap, 0.012, 0.014, 0.2, 0, h + 0.1, -d / 2 + 0.07, 10); bx(g, tap, 0.02, 0.02, 0.1, 0, h + 0.19, -d / 2 + 0.11);
  bx(g, mirrorM(), w * 0.8, 0.7, 0.02, 0, h + 0.65, -d / 2 + 0.01);
}
function shower(g, w, d, h, c) {
  rb(g, M('#ffffff', { r: 0.2 }), w, 0.06, d, 0, 0.03, 0, 0.01);
  const gl = glass(); const fr = M(CHROME, { r: 0.2, m: 0.9 });
  bx(g, gl, w, h - 0.06, 0.01, 0, 0.06 + (h - 0.06) / 2, d / 2 - 0.01).castShadow = false;
  bx(g, gl, 0.01, h - 0.06, d, w / 2 - 0.01, 0.06 + (h - 0.06) / 2, 0).castShadow = false;
  bx(g, fr, w, 0.02, 0.02, 0, h, d / 2 - 0.01); bx(g, fr, 0.02, 0.02, d, w / 2 - 0.01, h, 0); bx(g, fr, 0.02, h, 0.02, w / 2 - 0.01, h / 2, d / 2 - 0.01);
  cy(g, fr, 0.012, 0.012, 0.5, -w / 2 + 0.05, h - 0.35, -d / 2 + 0.05, 8); const head = cy(g, fr, 0.1, 0.1, 0.015, -w / 2 + 0.15, h - 0.12, -d / 2 + 0.15, 20);
  bx(g, fr, 0.15, 0.015, 0.015, -w / 2 + 0.1, h - 0.1, -d / 2 + 0.1).rotation.y = -Math.PI / 4; head.castShadow = false;
}
function washer(g, w, d, h, c) { const m = M(c, { r: 0.3 }); rb(g, m, w, h, d, 0, h / 2, 0, 0.02); const door = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, h) * 0.28, 0.03, 10, 32), M('#b9bcc2', { r: 0.2, m: 0.8 })); door.position.set(0, h * 0.45, d / 2 + 0.01); g.add(door); const gls = cy(g, M('#3a4a55', { r: 0.05, op: 0.8 }), Math.min(w, h) * 0.26, Math.min(w, h) * 0.26, 0.01, 0, h * 0.45, d / 2 + 0.005, 32); gls.rotation.x = Math.PI / 2; bx(g, M('#ddd', { r: 0.3 }), w - 0.04, 0.1, 0.01, 0, h - 0.07, d / 2 + 0.003); }

function rug(g, w, d, h, c, P = pd) { const m = M(c, { r: 1 }); const r = rb(g, m, w, Math.max(0.01, h), d, 0, Math.max(0.01, h) / 2, 0, 0.004); r.castShadow = false; const b = rb(g, M(P('border', shade(c, -0.12)), { r: 1 }), w * 0.86, Math.max(0.01, h) + 0.002, d * 0.8, 0, Math.max(0.01, h) / 2 + 0.001, 0, 0.003); b.castShadow = false; const ci = rb(g, M(c, { r: 1 }), w * 0.8, Math.max(0.01, h) + 0.004, d * 0.72, 0, Math.max(0.01, h) / 2 + 0.002, 0, 0.003); ci.castShadow = false; }
function roundRug(g, w, d, h, c, P = pd) { const t = Math.max(0.01, h); const a = cy(g, M(c, { r: 1 }), w / 2, w / 2, t, 0, t / 2, 0, 48); a.scale.z = d / w; a.castShadow = false; const b = cy(g, M(P('border', shade(c, -0.12)), { r: 1 }), w * 0.4, w * 0.4, t + 0.002, 0, t / 2 + 0.001, 0, 48); b.scale.z = d / w; b.castShadow = false; }
const plant = fig;
function floorLamp(g, w, d, h, c, P = pd) {
  const k = M(P('stand', BLACK), { r: 0.35, m: 0.6 });
  cy(g, k, w * 0.32, w * 0.36, 0.025, 0, 0.0125, 0, 24); cy(g, k, 0.012, 0.012, h - 0.3, 0, (h - 0.3) / 2, 0, 8);
  const sh = cy(g, M(c, { r: 0.9, ds: true }), w * 0.32, w * 0.48, 0.32, 0, h - 0.16, 0, 28); sh.material = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide, emissive: '#ffd9a0', emissiveIntensity: 0.25 });
}
function tv(g, w, d, h, c) {
  const k = M('#1a1a1c', { r: 0.3, m: 0.3 });
  rb(g, k, w, h - 0.06, 0.04, 0, 0.06 + (h - 0.06) / 2, 0, 0.008);
  const scr = bx(g, M('#0d1520', { r: 0.08, m: 0.2, env: 1.6 }), w - 0.03, h - 0.09, 0.005, 0, 0.06 + (h - 0.06) / 2, 0.021); scr.castShadow = false;
  for (const s of [-1, 1]) { const f = bx(g, k, 0.04, 0.06, 0.2, s * w * 0.38, 0.03, 0); f.rotation.x = 0; }
}
function piano(g, w, d, h, c) {
  const m = M(c, { r: 0.12, m: 0.1, env: 1.4 });
  bx(g, m, w, h - 0.3, d * 0.55, 0, 0.3 + (h - 0.3) / 2, -d / 2 + d * 0.275); bx(g, m, w, 0.08, d, 0, 0.72, 0);
  bx(g, M('#fafafa', { r: 0.3 }), w - 0.12, 0.02, 0.15, 0, 0.77, d / 2 - 0.1);
  for (let i = 0; i < 36; i++) if ([1, 3, 6, 8, 10].includes(i % 12)) bx(g, M('#111', { r: 0.3 }), 0.012, 0.02, 0.09, -w / 2 + 0.06 + (i + 0.5) * (w - 0.12) / 36, 0.785, d / 2 - 0.13);
  for (const s of [-1, 1]) bx(g, m, 0.05, 0.7, 0.06, s * (w / 2 - 0.05), 0.35, d / 2 - 0.05);
}
function bench(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.6 }); rb(g, M(P('seat', shade(c, 0.05)), { r: 0.85 }), w, 0.08, d, 0, h - 0.04, 0, 0.02); legs(g, m, w, d, h - 0.08, 0.05, 0.02, 0.015); bx(g, m, w - 0.1, 0.02, d - 0.06, 0, 0.12, 0); }

/* ---------- 더 많은 가구 ---------- */
function chaise(g, w, d, h, c, P = pd) {
  const fab = M(c, { r: 0.92 }), dark = M(shade(c, -0.12), { r: 0.92 });
  legs(g, M(P('legs', WALNUT), { r: 0.5 }), w - 0.08, d - 0.08, 0.1, 0.05, 0.016, 0.011);
  rb(g, dark, w, 0.2, d, 0, 0.2, 0, 0.03);
  rb(g, fab, w - 0.04, 0.12, d - 0.02, 0, 0.36, 0, 0.05);
  const bk = rb(g, fab, 0.5, h - 0.25, d, -w / 2 + 0.25, 0.25 + (h - 0.25) / 2, 0, 0.08); bk.rotation.z = -0.38; bk.position.x += 0.05;
  rb(g, fab, w * 0.55, h * 0.62 - 0.1, 0.14, -w / 2 + w * 0.3, 0.1 + (h * 0.62 - 0.1) / 2, -d / 2 + 0.07, 0.05);
}
function beanBag(g, w, d, h, c) {
  const m = M(c, { r: 0.95 });
  sp(g, m, Math.min(w, d) / 2, 0, h * 0.36, 0.02, w / Math.min(w, d), (h * 0.72) / Math.min(w, d), d / Math.min(w, d));
  sp(g, m, Math.min(w, d) * 0.34, 0, h * 0.72, -d * 0.2, 1.1, 0.9, 0.7);
}
function recliner(g, w, d, h, c, P = pd) {
  sofa(g, w, d * 0.82, h, c, P);
  rb(g, M(shade(c, -0.05), { r: 0.92 }), w - 0.3, 0.12, d * 0.2, 0, 0.3, d * 0.41 + 0.02, 0.04);
}
function bunkBed(g, w, d, h, c, P = pd) {
  const fr = M(P('frame', '#efece6'), { r: 0.55 }), mat = M(P('sheet', '#fbfbf9'), { r: 0.95 }), du = M(c, { r: 0.95 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, fr, 0.06, h, 0.06, sx * (w / 2 - 0.03), h / 2, sz * (d / 2 - 0.03));
  for (const y of [0.25, 1.15]) {
    for (const sz of [-1, 1]) bx(g, fr, w, 0.12, 0.04, 0, y, sz * (d / 2 - 0.03));
    for (const sx of [-1, 1]) bx(g, fr, 0.04, 0.12, d, sx * (w / 2 - 0.03), y, 0);
    rb(g, mat, w - 0.1, 0.16, d - 0.1, 0, y + 0.12, 0, 0.04);
    rb(g, du, w - 0.08, 0.05, (d - 0.1) * 0.65, 0, y + 0.22, d * 0.15, 0.025);
    rb(g, mat, w * 0.6, 0.1, 0.32, 0, y + 0.25, -d / 2 + 0.25, 0.04);
  }
  for (const sz of [-1, 1]) bx(g, fr, w, 0.05, 0.035, 0, 1.55, sz * (d / 2 - 0.03));
  for (const y of [0.45, 0.7, 0.95]) bx(g, fr, 0.035, 0.03, 0.04, w / 2 - 0.02, y, d / 2 - 0.3 + 0.0);
  for (const zz of [d / 2 - 0.12, d / 2 - 0.48]) bx(g, fr, 0.035, 1.6, 0.035, w / 2 + 0.01, 0.8, zz);
  for (const y of [0.45, 0.7, 0.95, 1.4]) bx(g, fr, 0.03, 0.03, 0.36, w / 2 + 0.01, y, d / 2 - 0.3);
}
function crib(g, w, d, h, c, P = pd) {
  const fr = M(c, { r: 0.55 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, fr, 0.045, h, 0.045, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02));
  for (const y of [0.25, h - 0.02]) { for (const sz of [-1, 1]) bx(g, fr, w, 0.04, 0.035, 0, y, sz * (d / 2 - 0.02)); for (const sx of [-1, 1]) bx(g, fr, 0.035, 0.04, d, sx * (w / 2 - 0.02), y, 0); }
  const n = Math.round(w / 0.08); for (let i = 1; i < n; i++) for (const sz of [-1, 1]) cy(g, fr, 0.01, 0.01, h - 0.29, -w / 2 + i * w / n, 0.25 + (h - 0.29) / 2, sz * (d / 2 - 0.02), 6);
  const m = Math.round(d / 0.08); for (let i = 1; i < m; i++) for (const sx of [-1, 1]) cy(g, fr, 0.01, 0.01, h - 0.29, sx * (w / 2 - 0.02), 0.25 + (h - 0.29) / 2, -d / 2 + i * d / m, 6);
  rb(g, M(P('sheet', '#f6f0e8'), { r: 0.95 }), w - 0.08, 0.1, d - 0.08, 0, 0.32, 0, 0.03);
}
function filing(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.35, m: 0.4 }); rb(g, m, w, h - 0.02, d, 0, (h - 0.02) / 2 + 0.02, 0, 0.01); drawers(g, M(P('front', shade(c, 0.05)), { r: 0.35, m: 0.4 }), w - 0.03, 0.04, h - 0.02, d / 2 + 0.002, 1, Math.max(2, Math.round(h / 0.33))); for (const s of [-1, 1]) cy(g, M('#222'), 0.02, 0.02, 0.02, s * (w / 2 - 0.05), 0.01, d / 2 - 0.05, 10); }
function monitor(g, w, d, h, c) {
  const k = M(c, { r: 0.35, m: 0.3 });
  cy(g, k, 0.1, 0.11, 0.015, 0, 0.0075, 0, 24).scale.z = 0.7;
  bx(g, k, 0.04, h * 0.45, 0.025, 0, h * 0.24, -0.02);
  rb(g, k, w, h * 0.62, 0.03, 0, h * 0.62, 0, 0.006);
  bx(g, M('#0d1520', { r: 0.08, m: 0.2, env: 1.6 }), w - 0.02, h * 0.62 - 0.03, 0.004, 0, h * 0.62 + 0.005, 0.016).castShadow = false;
}
function deskLamp(g, w, d, h, c) {
  const m = M(c, { r: 0.4, m: 0.3 });
  cy(g, m, w * 0.4, w * 0.45, 0.02, 0, 0.01, 0, 24);
  const a = cy(g, m, 0.008, 0.008, h * 0.55, 0, h * 0.27, 0, 8); a.rotation.z = 0.25;
  const b = cy(g, m, 0.008, 0.008, h * 0.45, w * 0.18, h * 0.68, 0, 8); b.rotation.z = -0.9;
  const sh = cy(g, M(c, { r: 0.4, m: 0.3, ds: true }), 0.03, w * 0.42, 0.11, w * 0.38, h - 0.08, 0, 20); sh.rotation.z = -0.5;
  sh.material = new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide, emissive: '#ffe2b0', emissiveIntensity: 0.15 });
}
function consoleTable(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.45 }), lm = M(P('legs', BLACK), { r: 0.35, m: 0.6 }); bx(g, m, w, 0.03, d, 0, h - 0.015, 0); bx(g, m, w - 0.06, 0.02, d - 0.04, 0, 0.18, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(g, lm, 0.025, h - 0.03, 0.025, sx * (w / 2 - 0.03), (h - 0.03) / 2, sz * (d / 2 - 0.03)); }
function shoeCabinet(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.06, d, 0, 0.06 + (h - 0.06) / 2, 0); bx(g, M('#2a2a2a'), w - 0.04, 0.06, d - 0.04, 0, 0.03, -0.01);
  const n = Math.max(1, Math.round(w / 0.45)), dw = w / n;
  for (let i = 0; i < n; i++) for (const [y0, y1] of [[0.07, 0.06 + (h - 0.06) / 2], [0.06 + (h - 0.06) / 2, h - 0.01]]) { const x = -w / 2 + dw * (i + 0.5); bx(g, M(P('front', shade(c, 0.04)), { r: 0.55 }), dw - 0.008, y1 - y0 - 0.008, 0.015, x, (y0 + y1) / 2, d / 2 + 0.006); handle(g, x, y1 - 0.04, d / 2 + 0.02, Math.min(0.14, dw * 0.4)); }
}
function wallShelf(g, w, d, h, c) {
  const m = M(c, { r: 0.55 }); bx(g, m, w, 0.025, d, 0, 0.0125, 0);
  for (const s of [-0.35, 0.35]) bx(g, M(BLACK, { r: 0.4, m: 0.6 }), 0.02, 0.12, 0.02, s * w, -0.05, -d / 2 + 0.01);
  const l = []; shelfBooks(l, -w / 2 + 0.04, w * 0.12, 0.025, h * 1.05, d, rng(23), 0.97); booksMesh(g, l);
  sp(g, M('#e8e2d8', { r: 0.6 }), 0.06, w / 2 - 0.15, 0.09, 0, 1, 1.2, 1);
}
function coatRack(g, w, d, h, c) {
  const m = M(c, { r: 0.5 });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const l = cy(g, m, 0.014, 0.014, 0.34, Math.sin(a) * w * 0.28, 0.12, Math.cos(a) * d * 0.28, 8); l.rotation.z = Math.sin(a) * 0.9; l.rotation.x = -Math.cos(a) * 0.9; }
  cy(g, m, 0.018, 0.022, h - 0.04, 0, (h - 0.04) / 2 + 0.02, 0, 10); sp(g, m, 0.03, 0, h - 0.02, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const hk = cy(g, m, 0.008, 0.008, 0.18, Math.sin(a) * 0.07, h - 0.16, Math.cos(a) * 0.07, 6); hk.rotation.z = Math.sin(a) * 0.8; hk.rotation.x = -Math.cos(a) * 0.8; }
  const coat = rb(g, M('#7a5a3f', { r: 0.95 }), 0.36, 0.75, 0.12, 0.05, h - 0.62, 0.14, 0.05); coat.rotation.x = 0.12;
}
function dishwasher(g, w, d, h, c) { counter(g, w, d, h, '#e9e5dd', pd, { noDoors: true }); rb(g, M(c, { r: 0.25, m: 0.6 }), w - 0.01, h - 0.16, 0.03, 0, 0.1 + (h - 0.16) / 2, d / 2 - 0.02, 0.008); handle(g, 0, h - 0.12, d / 2, w * 0.7); bx(g, M('#1d1d1f', { r: 0.3 }), w - 0.04, 0.05, 0.005, 0, h - 0.075, d / 2 - 0.004); }
function microwave(g, w, d, h, c) { const m = M(c, { r: 0.3, m: 0.5 }); rb(g, m, w, h, d, 0, h / 2, 0, 0.01); bx(g, M('#111', { r: 0.05, op: 0.82 }), w * 0.64, h * 0.7, 0.005, -w * 0.13, h / 2, d / 2 + 0.002); bx(g, M('#1d1d1f', { r: 0.3 }), w * 0.18, h * 0.7, 0.005, w * 0.36, h / 2, d / 2 + 0.002); }
function rangeHood(g, w, d, h, c) { const m = M(c, { r: 0.25, m: 0.8 }); const gb = new THREE.CylinderGeometry(0.22, 0.6, 0.2, 4, 1); gb.rotateY(Math.PI / 4); gb.scale(w / 0.85, 1, d / 0.85); add(g, gb, m, 0, 0.1, 0); bx(g, m, w * 0.35, h - 0.2, d * 0.45, 0, 0.2 + (h - 0.2) / 2, -d * 0.2); bx(g, M('#3a3a3c', { r: 0.5 }), w - 0.06, 0.01, d - 0.06, 0, 0.004, 0); }
function dryer(g, w, d, h, c) { washer(g, w, d, h, c); bx(g, M('#c9ccd1', { r: 0.3 }), w * 0.3, 0.03, 0.01, w * 0.25, h - 0.07, d / 2 + 0.006); }
function towelRadiator(g, w, d, h, c) { const m = M(c, { r: 0.25, m: 0.7 }); for (const s of [-1, 1]) cy(g, m, 0.014, 0.014, h, s * (w / 2 - 0.02), h / 2, 0, 10); const n = Math.round(h / 0.1); for (let i = 0; i < n; i++) { const r = cy(g, m, 0.01, 0.01, w - 0.04, 0, 0.05 + i * (h - 0.1) / (n - 1), 0, 8); r.rotation.z = Math.PI / 2; } rb(g, M('#e9e2d6', { r: 0.95 }), w * 0.7, h * 0.45, 0.025, 0, h * 0.62, 0.025, 0.01); }
function mirror(g, w, d, h, c) { rb(g, M(c, { r: 0.4, m: 0.5 }), w, h, d, 0, h / 2, 0, 0.01); bx(g, mirrorM(), w - 0.04, h - 0.04, 0.004, 0, h / 2, d / 2 + 0.001); }
function wallArt(g, w, d, h, c) { framed(g, w, h, d, c, w > h * 1.2 ? 1 : w < h * 0.8 ? 2 : 0); }
function pendant(g, w, d, h, c) { cy(g, M('#222'), 0.003, 0.003, h - 0.2, 0, 0.2 + (h - 0.2) / 2, 0, 6); const s = new THREE.Mesh(new THREE.SphereGeometry(w / 2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide })); s.scale.y = 0.7; s.position.y = 0.02; g.add(s); sp(g, new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#ffe0a0', emissiveIntensity: 1.2 }), 0.05, 0, 0.04, 0); }
function ceilingLight(g, w, d, h, c) { const m = cy(g, new THREE.MeshStandardMaterial({ color: c, emissive: '#fff4dc', emissiveIntensity: 0.7, roughness: 0.4 }), w / 2, w / 2 * 0.9, h, 0, h / 2, 0, 40); m.scale.z = d / w; m.castShadow = false; }
function fireplace(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.85 }); bx(g, m, w, h - 0.06, d, 0, (h - 0.06) / 2, 0); bx(g, M(P('mantel', '#7a5236'), { r: 0.5 }), w + 0.08, 0.06, d + 0.06, 0, h - 0.03, 0.03);
  bx(g, M('#141414', { r: 0.9 }), w * 0.56, h * 0.55, 0.02, 0, h * 0.3, d / 2 + 0.001);
  bx(g, M('#2b2b2b', { r: 0.9 }), w * 0.6, 0.04, 0.18, 0, 0.02, d / 2 + 0.09);
  for (let i = 0; i < 3; i++) { const lg = cy(g, M('#5b3a26', { r: 0.9 }), 0.04, 0.04, w * 0.35, -0.02 + i * 0.03, 0.08 + (i === 2 ? 0.06 : 0), d / 2 - 0.02 - i * 0.03, 10); lg.rotation.z = Math.PI / 2; lg.rotation.y = (i - 1) * 0.25; }
  sp(g, new THREE.MeshStandardMaterial({ color: '#ff9a3c', emissive: '#ff7a1a', emissiveIntensity: 1.6, transparent: true, opacity: 0.85 }), 0.1, 0, 0.17, d / 2 - 0.04, 1.8, 1.3, 0.5);
}
const curtain = curtains;
function airCon(g, w, d, h, c) { const m = M(c, { r: 0.35 }); rb(g, m, w, h, d, 0, h / 2, 0, 0.03); bx(g, M('#d9dce0', { r: 0.4 }), w - 0.06, 0.035, 0.01, 0, 0.04, d / 2 - 0.02); bx(g, M('#9aa0a6', { r: 0.4 }), 0.06, 0.012, 0.004, w / 2 - 0.08, h - 0.05, d / 2 + 0.001); }
function standAC(g, w, d, h, c) { const m = M(c, { r: 0.3 }); rb(g, m, w, h, d, 0, h / 2, 0, 0.04); bx(g, M('#2a2d33', { r: 0.2 }), w * 0.55, h * 0.12, 0.005, 0, h * 0.78, d / 2 + 0.001); for (let i = 0; i < 9; i++) bx(g, M('#d5d8dc', { r: 0.4 }), w * 0.7, 0.008, 0.004, 0, h * 0.35 + i * 0.03, d / 2 + 0.001); }
function grandPiano(g, w, d, h, c) {
  const m = M(c, { r: 0.12, m: 0.1, env: 1.4 });
  const s = new THREE.Shape(); s.moveTo(-w / 2, -d / 2); s.lineTo(w / 2, -d / 2); s.lineTo(w / 2, -d / 2 + d * 0.25); s.bezierCurveTo(w / 2, d * 0.3, w * 0.1, d / 2, -w * 0.15, d / 2); s.bezierCurveTo(-w * 0.4, d / 2, -w / 2, d * 0.2, -w / 2, -d / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false, curveSegments: 24 }); geo.rotateX(Math.PI / 2); geo.translate(0, 0.72 + 0.3, 0); add(g, geo, m, 0, 0, 0);
  for (const [x, z] of [[-w * 0.4, -d * 0.4], [w * 0.4, -d * 0.4], [-w * 0.1, d * 0.4]]) cy(g, m, 0.05, 0.04, 0.72, x, 0.36, z, 12);
  bx(g, M('#fafafa', { r: 0.3 }), w - 0.1, 0.02, 0.15, 0, 0.75, -d / 2 - 0.06); bx(g, m, w, 0.08, 0.2, 0, 0.7, -d / 2 - 0.05);
  const lid = bx(g, m, w * 0.85, 0.015, d * 0.8, -w * 0.05, 1.3, 0.04); lid.rotation.z = 0.45;
}

/* ---------- 목록 ---------- */
// id: [이름, 분류, 폭, 깊이, 높이(cm), 색, 모델, 띄움(cm)]
const RAW = {
  sofa: ['White Sofa', 'Sofa', 210, 92, 82, '#efede8', sofa],
  sofa_gray: ['Sofa', 'Sofa', 200, 92, 82, '#8d939a', sofa],
  loveseat: ['Loveseat', 'Sofa', 150, 88, 80, '#c9b6a0', sofa],
  sectional: ['L Sofa', 'Sofa', 280, 180, 82, '#b9bec4', sectional],
  chaise: ['Chaise Lounge', 'Sofa', 170, 75, 80, '#d8c4a8', chaise],
  armchair: ['Armchair', 'Sofa', 88, 86, 82, '#6f8a7d', armchair],
  recliner: ['Recliner', 'Sofa', 90, 100, 100, '#5a4a3f', recliner],
  pouf: ['Pouf', 'Sofa', 55, 55, 42, '#d8c4a8', pouf],
  bean_bag: ['Bean Bag', 'Sofa', 80, 80, 75, '#b86b4b', beanBag],
  bench: ['Bench', 'Sofa', 120, 40, 46, '#8a5a3b', bench],
  bed_double: ['Double Bed', 'Bed', 160, 210, 100, '#9bb0c4', bed],
  bed_queen: ['Queen Bed', 'Bed', 180, 215, 105, '#d7cbbd', bed],
  bed_king: ['King Bed', 'Bed', 200, 215, 110, '#3f5466', bed],
  bed_single: ['Single Bed', 'Bed', 100, 205, 90, '#c7d6c4', bed],
  bunk_bed: ['Bunk Bed', 'Bed', 100, 205, 165, '#9bb0c4', bunkBed],
  crib: ['Crib', 'Bed', 70, 130, 95, '#f4f4f2', crib],
  nightstand: ['Nightstand', 'Bed', 50, 40, 55, '#c9a273', nightstand],
  desk: ['Desk', 'Desk', 140, 65, 76, '#4a2b1c', desk],
  desk_curved: ['Curved Desk', 'Desk', 150, 75, 76, '#4a2b1c', curvedDesk],
  desk_corner: ['Corner Desk', 'Desk', 160, 140, 75, '#e8e2d6', cornerDesk],
  office_chair: ['Office Chair', 'Desk', 64, 64, 105, '#3b3d42', officeChair],
  bookshelf: ['Bookshelf', 'Desk', 90, 32, 190, '#e9e3d8', bookshelf],
  filing: ['Filing Cabinet', 'Desk', 45, 60, 100, '#9aa0a6', filing],
  monitor: ['Monitor', 'Desk', 60, 20, 50, '#1f2024', monitor, 76],
  dining_table: ['Dining Table', 'Table', 180, 90, 75, '#a8794f', diningTable],
  round_table: ['Round Table', 'Table', 110, 110, 75, '#d9c3a0', roundTable],
  bar_table: ['Bar Table', 'Table', 70, 70, 105, '#26262a', roundTable],
  coffee_table: ['Coffee Table', 'Table', 110, 60, 42, '#7a5236', coffeeTable],
  side_table: ['Side Table', 'Table', 45, 45, 55, '#c9a273', sideTable],
  console_table: ['Console Table', 'Table', 120, 35, 80, '#c9a273', consoleTable],
  chair: ['Chair', 'Table', 46, 52, 88, '#8a5a3b', chair],
  stool: ['Bar Stool', 'Table', 38, 38, 70, '#c9a273', stool],
  wardrobe: ['Wardrobe', 'Storage', 120, 60, 210, '#ece7de', wardrobe],
  dresser: ['Dresser', 'Storage', 120, 48, 82, '#c9a273', dresser],
  tall_dresser: ['Tall Dresser', 'Storage', 80, 45, 125, '#efede8', (g, w, d, h, c, P) => dresser(g, w, d, h, c, P, 5)],
  tv_stand: ['TV Stand', 'Storage', 180, 42, 48, '#7a5236', tvStand],
  cube_shelf: ['Cube Shelf', 'Storage', 110, 35, 110, '#f0ece4', cubeShelf],
  shoe_cabinet: ['Shoe Cabinet', 'Storage', 90, 35, 100, '#efede8', shoeCabinet],
  wall_shelf: ['Wall Shelf', 'Storage', 100, 22, 25, '#c9a273', wallShelf, 150],
  coat_rack: ['Coat Rack', 'Storage', 50, 50, 180, '#4a2b1c', coatRack],
  counter: ['Base Cabinet', 'Kitchen', 120, 60, 90, '#e9e5dd', counter],
  sink: ['Sink', 'Kitchen', 80, 60, 90, '#e9e5dd', sinkCounter],
  stove: ['Stove', 'Kitchen', 60, 60, 90, '#cfd2d6', stove],
  fridge: ['Fridge', 'Kitchen', 70, 70, 185, '#d9dcdf', fridge],
  dishwasher: ['Dishwasher', 'Kitchen', 60, 60, 90, '#cfd2d6', dishwasher],
  island: ['Island', 'Kitchen', 180, 90, 92, '#3f5466', island],
  wall_cabinet: ['Wall Cabinet', 'Kitchen', 120, 35, 70, '#e9e5dd', wallCabinet, 145],
  range_hood: ['Range Hood', 'Kitchen', 60, 50, 80, '#c8c8cc', rangeHood, 150],
  microwave: ['Microwave', 'Kitchen', 50, 38, 30, '#26262a', microwave, 90],
  toilet: ['Toilet', 'Bath', 40, 68, 78, '#ffffff', toilet],
  bathtub: ['Bathtub', 'Bath', 170, 75, 58, '#ffffff', bathtub],
  vanity: ['Vanity', 'Bath', 80, 48, 85, '#5b6d78', vanity],
  shower: ['Shower', 'Bath', 90, 90, 200, '#ffffff', shower],
  mirror: ['Mirror', 'Bath', 70, 3, 90, '#b08d57', mirror, 110],
  towel_rail: ['Towel Radiator', 'Bath', 50, 8, 110, '#e6e6ea', towelRadiator, 20],
  washer: ['Washer', 'Bath', 60, 60, 85, '#f4f4f4', washer],
  dryer: ['Dryer', 'Bath', 60, 60, 85, '#f4f4f4', dryer],
  floor_lamp: ['Floor Lamp', 'Light', 40, 40, 160, '#f2ead8', floorLamp],
  desk_lamp: ['Desk Lamp', 'Light', 25, 25, 45, '#26262a', deskLamp, 76],
  pendant: ['Pendant Light', 'Light', 45, 45, 70, '#26262a', pendant, 190],
  ceiling_light: ['Ceiling Light', 'Light', 50, 50, 8, '#ffffff', ceilingLight, 270],
  rug: ['Rug', 'Decor', 200, 140, 1, '#c8b7a2', rug],
  rug_round: ['Round Rug', 'Decor', 160, 160, 1, '#8ca0a8', roundRug],
  plant: ['Plant', 'Decor', 50, 50, 130, '#e8e2d8', plant],
  tv: ['TV', 'Decor', 140, 22, 85, '#1a1a1c', tv, 48],
  wall_art: ['Wall Art', 'Decor', 90, 3, 60, '#26262a', wallArt, 130],
  curtain: ['Curtains', 'Decor', 200, 15, 250, '#e8e0d2', curtain],
  fireplace: ['Fireplace', 'Decor', 140, 40, 110, '#e9e4da', fireplace],
  piano: ['Piano', 'Decor', 150, 60, 125, '#16161a', piano],
  grand_piano: ['Grand Piano', 'Decor', 150, 180, 100, '#16161a', grandPiano],
  ac_wall: ['Wall AC', 'Decor', 90, 25, 30, '#f4f4f2', airCon, 215],
  ac_stand: ['Stand AC', 'Decor', 38, 35, 180, '#f4f4f2', standAC],
};
// 여러 색을 쓰는 가구: 부분마다 색을 따로 고른다. [키, 이름, 기본색('=' = 본 색과 같음)]. 첫 줄 'c' 는 본 색(it.c)
const PARTS = {
  sofa: [['c', 'Fabric'], ['legs', 'Legs', WALNUT], ['pillow', 'Pillows', '']],
  bed: [['c', 'Blanket'], ['frame', 'Frame', OAK], ['head', 'Headboard', ''], ['sheet', 'Sheets', '#fbfbf9'], ['pillow', 'Pillows', '#fbfbf9']],
  bunk: [['c', 'Blanket'], ['frame', 'Frame', '#efece6'], ['sheet', 'Sheets', '#fbfbf9']],
  legsW: [['c', 'Body'], ['legs', 'Legs', WALNUT]],
  legsB: [['c', 'Top'], ['legs', 'Legs', BLACK]],
  legsC: [['c', 'Top'], ['legs', 'Legs', '=']],
};
const PARTS_OF = {
  sofa: 'sofa', sofa_gray: 'sofa', loveseat: 'sofa', armchair: 'sofa', recliner: 'sofa', sectional: [['c', 'Fabric'], ['legs', 'Legs', WALNUT]], chaise: [['c', 'Fabric'], ['legs', 'Legs', WALNUT]],
  bench: [['c', 'Frame'], ['seat', 'Cushion', '=']],
  bed_double: 'bed', bed_queen: 'bed', bed_king: 'bed', bed_single: 'bed', bunk_bed: 'bunk', crib: [['c', 'Frame'], ['sheet', 'Mattress', '#f6f0e8']],
  nightstand: 'legsW', dresser: [['c', 'Body'], ['front', 'Drawers', '='], ['legs', 'Legs', WALNUT]], tall_dresser: [['c', 'Body'], ['front', 'Drawers', '='], ['legs', 'Legs', WALNUT]],
  desk: 'legsC', dining_table: 'legsC', round_table: 'legsC', bar_table: 'legsC', coffee_table: 'legsC', side_table: 'legsB', console_table: 'legsB', desk_corner: 'legsB',
  office_chair: [['c', 'Fabric'], ['frame', 'Frame', BLACK]], chair: [['c', 'Frame'], ['seat', 'Seat', '=']], stool: [['c', 'Seat'], ['legs', 'Legs', BLACK]],
  tv_stand: [['c', 'Body'], ['legs', 'Legs', BLACK]], shoe_cabinet: [['c', 'Body'], ['front', 'Doors', '=']], filing: [['c', 'Body'], ['front', 'Drawers', '=']],
  counter: [['c', 'Cabinets'], ['top', 'Countertop', '#e9e6e1']], sink: [['c', 'Cabinets'], ['top', 'Countertop', '#e9e6e1']], island: [['c', 'Cabinets'], ['top', 'Countertop', '#f1efea']],
  vanity: [['c', 'Cabinet'], ['top', 'Top', '#f6f4f0']],
  rug: [['c', 'Rug'], ['border', 'Border', '']], rug_round: [['c', 'Rug'], ['border', 'Center', '']],
  plant: [['c', 'Pot'], ['leaf', 'Leaves', '#3f7d45']], floor_lamp: [['c', 'Shade'], ['stand', 'Stand', BLACK]],
  fireplace: [['c', 'Surround'], ['mantel', 'Mantel', '#7a5236']], wall_art: [['c', 'Frame'], ['art', 'Accent', '#c9774b']],
};
Object.assign(RAW, PROPS); Object.assign(PARTS_OF, PROP_PARTS);
for (const id of ['rug', 'rug_round']) RAW[id][1] = 'Rugs'; RAW.curtain[1] = 'Windows'; RAW.plant[0] = 'Fiddle Leaf Fig'; RAW.plant[1] = 'Plants'; RAW.monitor[1] = RAW.tv[1] = 'Electronics'; RAW.piano[1] = RAW.grand_piano[1] = 'Hobby'; RAW.bookshelf[1] = 'Books';
for (const id of ['monitor', 'desk_lamp', 'microwave', 'tv']) { RAW[id][7] = 0; RAW[id][8] = 1; }
export const ITEMS = Object.fromEntries(Object.entries(RAW).map(([id, [name, cat, w, d, h, c, build, z, on]]) => { const pt = PARTS_OF[id]; return [id, { id, name, cat, w, d, h, c, build, z: z || 0, on: !!on, parts: typeof pt === 'string' ? PARTS[pt] : pt || null }]; }));
export const CATS = ['Sofa', 'Bed', 'Desk', 'Table', 'Storage', 'Kitchen', 'Bath', 'Light', 'Decor', ...PROP_CATS];
// 물건을 올려놓을 수 있는 윗면 높이(cm, 없으면 null): 책상·수납장은 키, 소파·침대는 앉는 면
const SEAT = { Sofa: 47, Bed: 56 }, NOTOP = /^(office_chair|gaming_chair|bean_bag|bunk_bed|crib|coat_rack|clothes_rack|mirror|towel_rail|toilet|bathtub|shower|tub_|sink|stove|range_hood|futon|whiteboard|wall_art|curtain|hamper|paper_holder|bath_mat|trash)/;
export function topOf(it) {
  const d = ITEMS[it.type]; if (!d || d.on || NOTOP.test(it.type)) return null; const z = it.z || 0;
  if (it.type === 'chair') return z + 46; if (it.type === 'dressing_table') return z + 76; if (it.type === 'wall_shelf') return z + 2.5;
  if (it.type === 'nightstand' || it.type === 'bench' || it.type === 'pouf') return z + it.h;
  if (SEAT[d.cat]) return z + Math.min(SEAT[d.cat], it.h); return ['Desk', 'Table', 'Storage', 'Kitchen', 'Bath', 'Books'].includes(d.cat) || /^(piano|fireplace)$/.test(it.type) ? z + it.h : null;
}
const inside = (it, x, y) => { const a = it.r * Math.PI / 180, dx = x - it.x, dy = y - it.y; return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= it.w / 2 && Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)) <= it.d / 2; };
// 작은 물건이 놓일 높이: 그 자리에 있는 가구 가운데 가장 높은 윗면(없으면 바닥)
export function restZ(it, items) { let z = 0; for (const o of items) { if (o.id === it.id) continue; const t = topOf(o); if (t != null && t > z && t < 200 && inside(o, it.x, it.y)) z = t; } return z; }
// 이 가구 위에 놓인 작은 물건들(가구를 옮기면 같이 간다)
export function ridersOf(it, items) { const t = topOf(it); return t == null ? [] : items.filter((o) => o.id !== it.id && ITEMS[o.type]?.on && !o.lock && Math.abs((o.z || 0) - t) < 2 && inside(it, o.x, o.y)); }
// 부분 색의 지금 값: 사용자가 고른 색(it.cs) → 기본색('=' 이면 본 색, '' 이면 모델이 정하는 색 = null)
export function partColor(it, key, def) { const c = it.cs && it.cs[key]; return c || (def === '=' ? (it.c || ITEMS[it.type]?.c) : def || null); }
export function buildItem(it) {
  const def = ITEMS[it.type]; const g = new THREE.Group();
  if (!def) { bx(g, M('#ccc'), it.w / 100, it.h / 100, it.d / 100, 0, it.h / 200, 0); return g; }
  const c = it.c || def.c, cs = it.cs || {};
  const P = (k, d) => cs[k] || d; // 모델이 정한 기본색 d (부분 목록의 기본색과 같다)
  def.build(g, it.w / 100, it.d / 100, it.h / 100, c, P);
  return fuse(g);
}
export function buildOpening(o, tCm) {
  const g = new THREE.Group(); (o.kind === 'door' ? buildDoor : buildWindow)(g, o, tCm / 100); if (!g.leaves?.length) { const f = fuse(g); f.leaves = []; return f; }
  // 움직이는 문짝 그룹은 그대로 두고, 그룹마다 안의 메시만 합친다
  const LV = new Set(g.leaves.map((l) => l[0])), pack = (p) => { const own = new THREE.Group(); for (const c of [...p.children]) if (!LV.has(c)) own.add(c); for (const c of p.children) pack(c); if (own.children.length) p.add(...fuse(own).children.slice()); };
  pack(g); return g;
}

export const WALL_COLORS = ['#ffffff', '#f3efe7', '#d9d3c4', '#c9d3c0', '#b7c6cf', '#e8cfc0', '#6f8073', '#41566b', '#7a3f37', '#e9e4da', '#dfe5e8', '#e6ece4', '#f1e1dc', '#cfd6dc', '#9aa5ad', '#5b6670', '#2f3338', '#c98f6b', '#a8b89a'];
export const ITEM_COLORS = ['#f4f4f2', '#efede8', '#d8c4a8', '#c9a273', '#8a5a3b', '#4a2b1c', '#26262a', '#8d939a', '#9bb0c4', '#3f5466', '#6f8a7d', '#b86b4b', '#d99aa0', '#e6c35c'];
