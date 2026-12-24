// House — 가구·문·창 목록과 3D 모델(코드로 만든 모양), 바닥 재질 텍스처.
// 모델은 미터 단위, 원점 = 바닥 가운데, x = 폭, z = 깊이(+z 가 앞), y = 위.
import * as THREE from '../vendor/three.module.min.js';

/* ---------- 재질 ---------- */
const matCache = new Map();
export function M(c, o = {}) {
  const k = c + JSON.stringify(o);
  if (!matCache.has(k)) {
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.72, metalness: o.m ?? 0, transparent: o.op != null, opacity: o.op ?? 1, side: o.ds ? THREE.DoubleSide : THREE.FrontSide, envMapIntensity: o.env ?? 1 });
    if (o.op != null) m.depthWrite = false;
    matCache.set(k, m);
  }
  return matCache.get(k);
}
const shade = (hex, k) => { const c = new THREE.Color(hex); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, Math.max(0, Math.min(1, h.l + k))); return '#' + c.getHexString(); };
const WOOD = '#8a5a3b', WALNUT = '#4a2b1c', OAK = '#c9a273', METAL = '#c8c8cc', BLACK = '#26262a', WHITE = '#f4f4f2', CHROME = '#e6e6ea';
const metal = (c = METAL) => M(c, { r: 0.28, m: 0.85 });
const glass = () => M('#cfe6f0', { r: 0.05, m: 0.1, op: 0.32, env: 1.5 });

/* ---------- 모양 도우미 ---------- */
function add(g, geo, m, x, y, z, ry = 0) { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.y = ry; me.castShadow = true; me.receiveShadow = true; g.add(me); return me; }
// 상자(가운데 기준)
const bx = (g, m, w, h, d, x, y, z, ry) => add(g, new THREE.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001)), m, x, y, z, ry);
// 모서리가 둥근 상자(쿠션·매트리스)
function rb(g, m, w, h, d, x, y, z, r = 0.04, ry = 0) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r;
  s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, -b);
  const geo = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * r), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 4, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, -h / 2 + r, 0);
  geo.computeVertexNormals();
  return add(g, geo, m, x, y, z, ry);
}
const cy = (g, m, r1, r2, h, x, y, z, seg = 24) => add(g, new THREE.CylinderGeometry(r1, r2, h, seg), m, x, y, z);
const sp = (g, m, r, x, y, z, sx = 1, sy = 1, sz = 1) => { const me = add(g, new THREE.SphereGeometry(r, 24, 16), m, x, y, z); me.scale.set(sx, sy, sz); return me; };
// 다리 넷(가늘어지는 다리)
function legs(g, m, w, d, h, ins = 0.04, r = 0.02, r2) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(g, m, r, r2 ?? r, h, sx * (w / 2 - ins), h / 2, sz * (d / 2 - ins), 10); }
// 손잡이 막대
const handle = (g, x, y, z, wl = 0.12, vert = false) => vert ? bx(g, metal(), 0.012, wl, 0.02, x, y, z) : bx(g, metal(), wl, 0.012, 0.02, x, y, z);
// 앞면에서 본 서랍장 서랍 줄
function drawers(g, m, w, h0, h1, z, cols = 1, rows = 3) {
  const gap = 0.006, cw = w / cols, rh = (h1 - h0) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + cw * (i + 0.5), y = h0 + rh * (j + 0.5);
    bx(g, m, cw - gap * 2, rh - gap * 2, 0.018, x, y, z);
    handle(g, x, y + rh * 0.18, z + 0.016, Math.min(0.14, cw * 0.35));
  }
}

/* ---------- 가구 모델 ---------- */
// P(부분, 기본색) = 그 부분 색(사용자가 바꿨으면 그 색). 고르지 않은 부분은 기본색
const pd = (k, def) => def;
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
  legs(g, M(P('legs', WALNUT)), w - 0.1, sd - 0.1, 0.08, 0.05, 0.015);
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
function bookshelf(g, w, d, h, c) {
  const m = M(c, { r: 0.6 }), t = 0.02;
  bx(g, m, t, h, d, -w / 2 + t / 2, h / 2, 0); bx(g, m, t, h, d, w / 2 - t / 2, h / 2, 0);
  bx(g, M(shade(c, -0.06)), w, h, 0.008, 0, h / 2, -d / 2 + 0.004);
  const n = Math.max(2, Math.round(h / 0.36));
  const cols = ['#b84a3a', '#2f5d8a', '#e0b84a', '#3f7d5a', '#efe9df', '#6a4a7a', '#d9734a', '#333'];
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i <= n; i++) {
    const y = i * (h - t) / n + t / 2; bx(g, m, w - 2 * t, t, d, 0, y, 0);
    if (i < n && i > 0 || (i === 0 && n > 1)) {
      let x = -w / 2 + t + 0.02; const shelfH = (h - t) / n - t;
      while (x < w / 2 - t - 0.06 && rnd() < 0.93) {
        const bw = 0.02 + rnd() * 0.03, bh = shelfH * (0.55 + rnd() * 0.35);
        if (rnd() < 0.12) { x += 0.05; continue; }
        bx(g, M(cols[Math.floor(rnd() * cols.length)], { r: 0.8 }), bw, bh, d * 0.75, x + bw / 2, y + t / 2 + bh / 2, 0.01);
        x += bw + 0.003;
      }
    }
  }
}
function diningTable(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.5 }), lm = M(P('legs', c), { r: 0.5 }); rb(g, m, w, 0.04, d, 0, h - 0.02, 0, 0.012); bx(g, lm, w - 0.16, 0.08, d - 0.16, 0, h - 0.08, 0); legs(g, lm, w, d, h - 0.04, 0.08, 0.03, 0.022); }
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
  const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.08, d, 0, 0.08 + (h - 0.08) / 2, 0); bx(g, M(shade(c, -0.15)), w - 0.04, 0.08, d - 0.04, 0, 0.04, 0);
  const n = Math.max(2, Math.round(w / 0.5)), dw = w / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); bx(g, M(shade(c, 0.03), { r: 0.55 }), dw - 0.008, h - 0.1, 0.015, x, 0.08 + (h - 0.08) / 2, d / 2 + 0.006); handle(g, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), 0.08 + (h - 0.08) * 0.55, d / 2 + 0.022, 0.3, true); }
  bx(g, m, w + 0.02, 0.03, d + 0.02, 0, h - 0.015, 0);
}
function dresser(g, w, d, h, c, P = pd, rows = 3) { const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.1, d, 0, 0.1 + (h - 0.1) / 2, 0); legs(g, M(P('legs', WALNUT)), w - 0.04, d - 0.04, 0.1, 0.04, 0.015, 0.01); drawers(g, M(P('front', shade(c, 0.04)), { r: 0.55 }), w - 0.04, 0.12, h - 0.02, d / 2 + 0.002, w > 0.9 ? 2 : 1, rows); }
function tvStand(g, w, d, h, c, P = pd) { const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0); legs(g, M(P('legs', BLACK), { r: 0.4, m: 0.6 }), w - 0.06, d - 0.06, 0.12, 0.04, 0.012); const n = Math.max(2, Math.round(w / 0.45)), dw = (w - 0.04) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.02 + dw * (i + 0.5); bx(g, M(i % 2 ? shade(c, 0.05) : shade(c, -0.04), { r: 0.6 }), dw - 0.01, h - 0.16, 0.015, x, 0.12 + (h - 0.12) / 2, d / 2 + 0.002); } }
function cubeShelf(g, w, d, h, c) { const m = M(c, { r: 0.6 }), t = 0.02; const nx = Math.max(1, Math.round(w / 0.36)), ny = Math.max(1, Math.round(h / 0.36)); for (let i = 0; i <= nx; i++) bx(g, m, t, h, d, -w / 2 + t / 2 + i * (w - t) / nx, h / 2, 0); for (let j = 0; j <= ny; j++) bx(g, m, w, t, d, 0, t / 2 + j * (h - t) / ny, 0); bx(g, M(shade(c, -0.05)), w, h, 0.006, 0, h / 2, -d / 2 + 0.003); const cols = ['#c9b79c', '#8aa39b', '#d8c3a5', '#6b7f99']; let k = 0; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j * 2) % 3 === 0) { const cw = (w - t) / nx - t, ch = (h - t) / ny - t; rb(g, M(cols[k++ % 4], { r: 0.9 }), cw * 0.9, ch * 0.85, d * 0.85, -w / 2 + t + (i + 0.5) * (w - t) / nx - t / 2, t + j * (h - t) / ny + ch * 0.43, 0.01, 0.01); } }

function counter(g, w, d, h, c, P = pd, o = {}) {
  const m = M(c, { r: 0.5 }), top = M(P('top', o.top || '#e9e6e1'), { r: 0.25 });
  bx(g, M('#2b2b2b'), w - 0.04, 0.1, d - 0.08, 0, 0.05, -0.02);
  bx(g, m, w, h - 0.14, d - 0.03, 0, 0.1 + (h - 0.14) / 2, -0.015);
  bx(g, top, w, 0.04, d, 0, h - 0.02, 0);
  if (!o.noDoors) { const n = Math.max(1, Math.round(w / 0.6)), dw = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); bx(g, M(shade(c, 0.04), { r: 0.5 }), dw - 0.008, 0.14, 0.015, x, h - 0.13, d / 2 - 0.025); bx(g, M(shade(c, 0.04), { r: 0.5 }), dw - 0.008, h - 0.36, 0.015, x, 0.1 + (h - 0.36) / 2 + 0.01, d / 2 - 0.025); handle(g, x, h - 0.13, d / 2 - 0.01, Math.min(0.2, dw * 0.4)); } }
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
function island(g, w, d, h, c, P) { counter(g, w, d, h, c, P, { top: '#f1efea' }); const b = M(shade(c, 0.04), { r: 0.5 }); bx(g, b, w - 0.04, h - 0.18, 0.015, 0, 0.1 + (h - 0.18) / 2, -d / 2 + 0.03); }
function wallCabinet(g, w, d, h, c) { const m = M(c, { r: 0.5 }); bx(g, m, w, h, d - 0.02, 0, h / 2, -0.01); const n = Math.max(1, Math.round(w / 0.5)), dw = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); bx(g, M(shade(c, 0.04), { r: 0.5 }), dw - 0.008, h - 0.01, 0.015, x, h / 2, d / 2 - 0.01); handle(g, x + (i % 2 ? 1 : -1) * (dw / 2 - 0.05), 0.07, d / 2 + 0.004, 0.1, true); } }

function toilet(g, w, d, h, c) {
  const m = M(c, { r: 0.18 });
  rb(g, m, w * 0.95, h - 0.38, 0.2, 0, 0.38 + (h - 0.38) / 2, -d / 2 + 0.1, 0.03);
  const bowl = cy(g, m, w * 0.42, w * 0.26, 0.4, 0, 0.2, 0.06, 28); bowl.scale.z = 1.35;
  const seat = new THREE.Mesh(new THREE.TorusGeometry(w * 0.33, 0.035, 10, 28), m); seat.rotation.x = Math.PI / 2; seat.scale.y = 1.35; seat.position.set(0, 0.41, 0.06); seat.castShadow = true; g.add(seat);
  const lid = cy(g, m, w * 0.42, w * 0.42, 0.02, 0, 0.44, 0.06, 28); lid.scale.z = 1.3;
}
function bathtub(g, w, d, h, c) {
  const m = M(c, { r: 0.15 });
  rb(g, m, w, h, d, 0, h / 2, 0, 0.04);
  const inner = rb(g, M('#dfe9ee', { r: 0.12 }), w - 0.14, 0.02, d - 0.14, 0, h - 0.005, 0, 0.008); inner.castShadow = false;
  const tap = M(CHROME, { r: 0.12, m: 0.95 }); cy(g, tap, 0.015, 0.015, 0.12, -w / 2 + 0.06, h + 0.06, 0, 10); bx(g, tap, 0.1, 0.02, 0.025, -w / 2 + 0.1, h + 0.11, 0);
}
function vanity(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.5 });
  bx(g, m, w, h - 0.2, d, 0, 0.2 + (h - 0.2) / 2, 0); bx(g, M('#2a2a2a'), w - 0.06, 0.2, d - 0.06, 0, 0.1, -0.02);
  drawers(g, M(shade(c, 0.04), { r: 0.5 }), w - 0.04, 0.22, h - 0.06, d / 2 + 0.002, w > 0.9 ? 2 : 1, 2);
  bx(g, M(P('top', '#f6f4f0'), { r: 0.2 }), w, 0.04, d, 0, h - 0.02, 0);
  const basin = cy(g, M('#ffffff', { r: 0.15 }), 0.2, 0.15, 0.12, 0, h + 0.06, 0.02, 28); basin.scale.z = 0.8;
  const tap = M(CHROME, { r: 0.12, m: 0.95 }); cy(g, tap, 0.012, 0.014, 0.2, 0, h + 0.1, -d / 2 + 0.07, 10); bx(g, tap, 0.02, 0.02, 0.1, 0, h + 0.19, -d / 2 + 0.11);
  bx(g, M('#dde6ea', { r: 0.02, m: 0.9 }), w * 0.8, 0.7, 0.02, 0, h + 0.65, -d / 2 + 0.01);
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
function plant(g, w, d, h, c, P = pd) {
  const potH = Math.min(0.4, h * 0.3), r = Math.min(w, d) / 2;
  cy(g, M(c, { r: 0.8 }), r * 0.62, r * 0.48, potH, 0, potH / 2, 0, 24);
  cy(g, M('#3b2a1f', { r: 1 }), r * 0.58, r * 0.58, 0.01, 0, potH - 0.01, 0, 20);
  const lc = P('leaf', '#3f7d45'), leaf = M(lc, { r: 0.7, ds: true }), leaf2 = M(shade(lc, 0.1), { r: 0.7, ds: true });
  cy(g, M('#5a4030'), 0.012, 0.016, h - potH - 0.1, 0, potH + (h - potH - 0.1) / 2, 0, 6);
  let seed = 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, y = potH + 0.1 + rnd() * (h - potH - 0.15), rr = r * (0.3 + rnd() * 0.7) * (1 - (y - potH) / (h - potH) * 0.4);
    const geo = new THREE.SphereGeometry(0.11 + rnd() * 0.05, 8, 6); geo.scale(1, 0.32, 0.55);
    const m = add(g, geo, rnd() < 0.5 ? leaf : leaf2, Math.cos(a) * rr, y, Math.sin(a) * rr); m.rotation.set(rnd() - 0.5, -a, 0.5 - rnd());
  }
}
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
  const cols = ['#b84a3a', '#2f5d8a', '#e0b84a', '#3f7d5a', '#efe9df']; let x = -w / 2 + 0.05;
  for (let i = 0; i < 9 && x < 0.05; i++) { const bw = 0.025 + (i % 3) * 0.008, bh = h * (0.7 + (i % 4) * 0.08); bx(g, M(cols[i % cols.length], { r: 0.8 }), bw, bh, d * 0.75, x + bw / 2, 0.025 + bh / 2, 0); x += bw + 0.004; }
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
function mirror(g, w, d, h, c) { rb(g, M(c, { r: 0.4, m: 0.5 }), w, h, d, 0, h / 2, 0, 0.01); bx(g, M('#dfe8ec', { r: 0.02, m: 1, env: 1.6 }), w - 0.04, h - 0.04, 0.004, 0, h / 2, d / 2 + 0.001); }
let artSeed = 1;
function wallArt(g, w, d, h, c, P = pd) {
  bx(g, M(c, { r: 0.5 }), w, h, d, 0, h / 2, 0);
  const iw = w - 0.06, ih = h - 0.06; bx(g, M('#f6f3ec', { r: 0.9 }), iw, ih, 0.004, 0, h / 2, d / 2 + 0.001);
  const pal = [P('art', '#c9774b'), '#2f5d8a', '#e3c16f', '#7c9a83', '#1f2328'];
  for (let i = 0; i < 4; i++) { const pw = iw * (0.25 + ((i * 37) % 30) / 100), ph = ih * (0.25 + ((i * 53) % 35) / 100); bx(g, M(pal[i], { r: 0.9 }), pw, ph, 0.006, -iw / 2 + pw / 2 + (iw - pw) * ((i * 0.37) % 1), h / 2 - ih / 2 + ph / 2 + (ih - ph) * ((i * 0.61 + 0.2) % 1), d / 2 + 0.002 + i * 0.0005); }
}
function pendant(g, w, d, h, c) { cy(g, M('#222'), 0.003, 0.003, h - 0.2, 0, 0.2 + (h - 0.2) / 2, 0, 6); const s = new THREE.Mesh(new THREE.SphereGeometry(w / 2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide })); s.scale.y = 0.7; s.position.y = 0.02; g.add(s); sp(g, new THREE.MeshStandardMaterial({ color: '#fff7e0', emissive: '#ffe0a0', emissiveIntensity: 1.2 }), 0.05, 0, 0.04, 0); }
function ceilingLight(g, w, d, h, c) { const m = cy(g, new THREE.MeshStandardMaterial({ color: c, emissive: '#fff4dc', emissiveIntensity: 0.7, roughness: 0.4 }), w / 2, w / 2 * 0.9, h, 0, h / 2, 0, 40); m.scale.z = d / w; m.castShadow = false; }
function fireplace(g, w, d, h, c, P = pd) {
  const m = M(c, { r: 0.85 }); bx(g, m, w, h - 0.06, d, 0, (h - 0.06) / 2, 0); bx(g, M(P('mantel', '#7a5236'), { r: 0.5 }), w + 0.08, 0.06, d + 0.06, 0, h - 0.03, 0.03);
  bx(g, M('#141414', { r: 0.9 }), w * 0.56, h * 0.55, 0.02, 0, h * 0.3, d / 2 + 0.001);
  bx(g, M('#2b2b2b', { r: 0.9 }), w * 0.6, 0.04, 0.18, 0, 0.02, d / 2 + 0.09);
  for (let i = 0; i < 3; i++) { const lg = cy(g, M('#5b3a26', { r: 0.9 }), 0.04, 0.04, w * 0.35, -0.02 + i * 0.03, 0.08 + (i === 2 ? 0.06 : 0), d / 2 - 0.02 - i * 0.03, 10); lg.rotation.z = Math.PI / 2; lg.rotation.y = (i - 1) * 0.25; }
  sp(g, new THREE.MeshStandardMaterial({ color: '#ff9a3c', emissive: '#ff7a1a', emissiveIntensity: 1.6, transparent: true, opacity: 0.85 }), 0.1, 0, 0.17, d / 2 - 0.04, 1.8, 1.3, 0.5);
}
function curtain(g, w, d, h, c) {
  const m = M(c, { r: 0.95, ds: true }), rod = metal('#9a948a');
  const r2 = cy(g, rod, 0.012, 0.012, w + 0.1, 0, h - 0.02, 0, 8); r2.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) {
    const pw = w * 0.3, n = 8, geo = new THREE.PlaneGeometry(pw, h - 0.06, n * 4, 1); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setZ(k, Math.sin((x / pw + 0.5) * n * Math.PI) * d * 0.35); }
    geo.computeVertexNormals(); add(g, geo, m, s * (w / 2 - pw / 2), (h - 0.06) / 2, 0);
  }
}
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

/* ---------- 문·창 모델 ---------- */
// 원점 = 벽 가운데·바닥, x = 벽 방향, z = 벽 두께 방향(+z 가 벽의 왼쪽). t = 벽 두께(m)
function doorModel(g, o, t) {
  const w = o.w / 100, h = o.h / 100, fr = M('#f3f1ec', { r: 0.5 }), fw = 0.05;
  for (const s of [-1, 1]) bx(g, fr, fw, h, t + 0.02, s * (w / 2 - fw / 2), h / 2, 0);
  bx(g, fr, w, fw, t + 0.02, 0, h - fw / 2, 0);
  if (o.type === 'door_open') return;
  const leaf = M(o.c || '#efece6', { r: 0.55 }), sw = o.flip ? -1 : 1, hs = o.hinge ? 1 : -1; // 경첩은 기본이 벽 시작 쪽(2D 도면과 같다)
  const inner = w - fw * 2;
  g.leaves = []; // 걷기(Eyes)에서 여는 문짝 [그룹, 'ry'|'x', 다 열린 값]
  if (o.type === 'door_slide') {
    const gl = glass(), ff = M('#2e2e30', { r: 0.4, m: 0.5 });
    for (const [x, z] of [[-inner / 4, -0.02], [inner / 4, 0.02]]) { const p = new THREE.Group(); g.add(p); if (x > 0) g.leaves.push([p, 'x', -inner / 2 + 0.03]); bx(p, gl, inner / 2, h - fw - 0.04, 0.012, x, (h - fw) / 2, z).castShadow = false; for (const s of [-1, 1]) bx(p, ff, 0.035, h - fw, 0.03, x + s * (inner / 4 - 0.017), (h - fw) / 2, z); bx(p, ff, inner / 2, 0.035, 0.03, x, h - fw - 0.017, z); bx(p, ff, inner / 2, 0.035, 0.03, x, 0.017, z); }
    return;
  }
  const leaves = o.type === 'door_double' ? [[-inner / 4, inner / 2, -1], [inner / 4, inner / 2, 1]] : [[0, inner, hs]];
  for (const [x, lw, hh] of leaves) {
    const px = x + hh * lw / 2, p = new THREE.Group(); p.position.x = px; g.add(p); g.leaves.push([p, 'ry', hh * sw * 1.5]);
    const L = bx(p, leaf, lw - 0.006, h - fw - 0.01, 0.04, x - px, (h - fw) / 2, 0);
    for (const yy of [0.3, 0.65]) bx(p, M(shade(o.c || '#efece6', -0.04), { r: 0.55 }), lw * 0.7, (h - fw) * 0.28, 0.006, x - px, (h - fw) * yy, sw * 0.022);
    const hx = x - px - hh * (lw / 2 - 0.07);
    for (const s of [-1, 1]) { cy(p, metal('#b9b4ab'), 0.025, 0.025, 0.01, hx, 1.0, s * 0.026, 16).rotation.x = Math.PI / 2; bx(p, metal('#b9b4ab'), 0.12, 0.018, 0.018, hx + hh * 0.05, 1.0, s * 0.045); }
    L.castShadow = true;
  }
}
function windowModel(g, o, t) {
  const w = o.w / 100, h = o.h / 100, y0 = o.s / 100, fr = M(o.c || '#f6f5f2', { r: 0.45 }), fw = 0.06;
  for (const s of [-1, 1]) bx(g, fr, fw, h, t * 0.5, s * (w / 2 - fw / 2), y0 + h / 2, 0);
  bx(g, fr, w, fw, t * 0.5, 0, y0 + h - fw / 2, 0); bx(g, fr, w, fw, t * 0.5, 0, y0 + fw / 2, 0);
  bx(g, M('#f6f5f2', { r: 0.4 }), w + 0.06, 0.03, t + 0.06, 0, y0 - 0.015, 0.03);
  const n = o.type === 'window_wide' ? 3 : o.type === 'window_tall' ? 2 : 2;
  for (let i = 1; i < n; i++) bx(g, fr, 0.04, h - fw * 2, t * 0.4, -w / 2 + w * i / n, y0 + h / 2, 0);
  if (o.type === 'window_tall') bx(g, fr, w - fw * 2, 0.04, t * 0.4, 0, y0 + h * 0.72, 0);
  const gl = bx(g, glass(), w - fw * 2, h - fw * 2, 0.008, 0, y0 + h / 2, 0); gl.castShadow = false; gl.renderOrder = 2;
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
export const ITEMS = Object.fromEntries(Object.entries(RAW).map(([id, [name, cat, w, d, h, c, build, z]]) => { const pt = PARTS_OF[id]; return [id, { id, name, cat, w, d, h, c, build, z: z || 0, parts: typeof pt === 'string' ? PARTS[pt] : pt || null }]; }));
export const CATS = ['Sofa', 'Bed', 'Desk', 'Table', 'Storage', 'Kitchen', 'Bath', 'Light', 'Decor'];
// 부분 색의 지금 값: 사용자가 고른 색(it.cs) → 기본색('=' 이면 본 색, '' 이면 모델이 정하는 색 = null)
export function partColor(it, key, def) { const c = it.cs && it.cs[key]; return c || (def === '=' ? (it.c || ITEMS[it.type]?.c) : def || null); }
export const OPENINGS = {
  door: { id: 'door', name: 'Door', kind: 'door', w: 90, h: 210, s: 0, c: '#efece6' },
  door_double: { id: 'door_double', name: 'Double Door', kind: 'door', w: 150, h: 210, s: 0, c: '#efece6' },
  door_slide: { id: 'door_slide', name: 'Sliding Door', kind: 'door', w: 180, h: 215, s: 0 },
  door_open: { id: 'door_open', name: 'Opening', kind: 'door', w: 90, h: 210, s: 0 },
  window: { id: 'window', name: 'Window', kind: 'window', w: 120, h: 120, s: 90, c: '#f6f5f2' },
  window_wide: { id: 'window_wide', name: 'Wide Window', kind: 'window', w: 200, h: 140, s: 80, c: '#f6f5f2' },
  window_tall: { id: 'window_tall', name: 'Tall Window', kind: 'window', w: 100, h: 220, s: 10, c: '#2e2e30' },
};

export function buildItem(it) {
  const def = ITEMS[it.type]; const g = new THREE.Group();
  if (!def) { bx(g, M('#ccc'), it.w / 100, it.h / 100, it.d / 100, 0, it.h / 200, 0); return g; }
  const c = it.c || def.c, cs = it.cs || {};
  const P = (k, d) => cs[k] || d; // 모델이 정한 기본색 d (부분 목록의 기본색과 같다)
  def.build(g, it.w / 100, it.d / 100, it.h / 100, c, P);
  return g;
}
export function buildOpening(o, tCm) { const g = new THREE.Group(); (o.kind === 'door' ? doorModel : windowModel)(g, o, tCm / 100); return g; }

/* ---------- 바닥 재질: 픽셀마다 계산하는 반복 무늬(2D 무늬·3D 색·3D 요철 공용) ---------- */
// 반복되는(주기 있는) 값 노이즈와 fbm. 좌표는 칸 단위, px·py 칸마다 처음과 이어진다.
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, px, py, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, px, py, s, oct = 4) { let t = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { t += a * vnoise(x, y, px, py, s + i * 101); n += a; x *= 2; y *= 2; px *= 2; py *= 2; a *= 0.5; } return t / n; }
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hx = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

// 마루: R 줄, 줄마다 판자 길이·이음 위치가 다르고 판자마다 톤·결·옹이가 다르다
function planks(o) {
  const R = o.rows || 7, r = rng(o.seed), L0 = hx(o.light), D0 = hx(o.dark), rows = [];
  for (let i = 0; i < R; i++) {
    const n = 1 + (r() < 0.55 ? 1 : 0), cuts = []; let p = r();
    for (let k = 0; k < n; k++) { cuts.push(p % 1); p += (1 / n) * (0.7 + r() * 0.6); }
    cuts.sort((a, b) => a - b);
    rows.push({ cuts, tone: cuts.map(() => [0.86 + r() * 0.24, r()]), knot: cuts.map(() => r() < 0.3 ? [r(), 0.3 + r() * 0.4, 0.006 + r() * 0.008] : null) });
  }
  return (u, v, S) => {
    const i = Math.min(R - 1, Math.floor(v * R)), fv = v * R - i, row = rows[i], c = row.cuts;
    let j = c.length - 1; for (let k = 0; k < c.length; k++) if (u >= c[k]) j = k;
    const a = c[j], b = j + 1 < c.length ? c[j + 1] : c[0] + 1, uu = u < a ? u + 1 : u, du = Math.min(uu - a, b - uu);
    const [tk, sd] = row.tone[j], pid = i * 7 + j + o.seed;
    let g = fbm(u * 3, v * R * 7, 3, R * 7, pid, 4);
    const kn = row.knot[j]; let kd = 9;
    if (kn) { const ku = a + (b - a) * kn[0], dx = (uu - ku) / 2.2, dy = (fv - kn[1]) / R; kd = Math.hypot(dx, dy) / kn[2]; g += 0.45 / (1 + kd * kd * 0.15); }
    const ring = Math.abs(((g * (o.rings || 9)) % 1) - 0.5) * 2, fine = vnoise(u * 160, v * R * 900 / R, 160, 900, pid);
    let col = mix(L0, D0, Math.min(1, Math.pow(ring, 3) * 0.55 + (fbm(u * 2, v * R * 2, 2, R * 2, pid + 9, 3) - 0.3) * 0.5 + fine * 0.12));
    if (kn && kd < 0.8) col = mix(col, mul(D0, 0.55), sst(0.8, 0.2, kd) * 0.85);
    col = mul(col, tk);
    const pw = S / R, e = Math.min(fv * pw, (1 - fv) * pw, du * S);
    return [col, sst(0, o.bevel || 2.2, e) * 0.9 + fine * 0.1, (sd - 0.5) * 0.04];
  };
}
// 타일: nx × ny 칸(stagger = 줄마다 밀기), 줄눈, 가장자리 둥근 높이. face(u,v,id,lu,lv) → 색
function tiles(o) {
  const nx = o.nx, ny = o.ny, G = hx(o.grout), r = rng(o.seed || 3), ids = Array.from({ length: nx * ny * 2 }, () => r());
  return (u, v, S) => {
    const j = Math.floor(v * ny), sh = o.stagger ? (j % 2) * o.stagger : 0, uu = (u + sh / nx) % 1, i = Math.floor(uu * nx);
    const lu = uu * nx - i, lv = v * ny - j, e = Math.min(lu * S / nx, (1 - lu) * S / nx, lv * S / ny, (1 - lv) * S / ny);
    const gw = o.gw || 2.2, id = ids[(j * nx + i) % ids.length];
    const gn = fbm(u * 64, v * 64, 64, 64, 77, 2);
    if (e < gw) return [mul(G, 0.85 + gn * 0.3), 0.05 + gn * 0.1, 0];
    const col = o.face(u, v, id, lu, lv, i, j);
    return [col, 0.35 + 0.65 * sst(gw, gw + (o.bevel || 3), e), 0];
  };
}
const speck = (u, v, s, k) => (vnoise(u * 300, v * 300, 300, 300, s) - 0.5) * k;
function marbleAt(u, v, s, base, vein, sc = 2) {
  // 굵은 결 하나 + 가는 결 둘, 흐릿한 구름 무늬
  const n = fbm(u * sc, v * sc, sc, sc, s, 3), n2 = fbm(u * sc * 2, v * sc * 2, sc * 2, sc * 2, s + 5, 4);
  const t1 = Math.abs(Math.sin((u * 2 + v + n * 2.4) * Math.PI)), t2 = Math.abs(Math.sin((u * 3 - v * 2 + n2 * 3) * Math.PI)), t3 = Math.abs(Math.sin((v * 4 + u + n2 * 2.2 + n) * Math.PI));
  const vv = (1 - sst(0, 0.06, t1)) * 0.55 + Math.pow(1 - t1, 6) * 0.25 + (1 - sst(0, 0.03, t2)) * 0.22 + Math.pow(1 - t2, 10) * 0.12 + (1 - sst(0, 0.015, t3)) * 0.1;
  const cl = (fbm(u * 3, v * 3, 3, 3, s + 9, 5) - 0.5) * 0.1;
  return mix(mul(base, 1 + cl), vein, Math.min(1, vv));
}
// 판 하나 안의 나뭇결(판 좌표 a = 길이 0..1, b = 폭 0..1, 판 비율 len)
const PQ_L = hx('#cfac82'), PQ_D = hx('#946a45'), HB_L = hx('#cba57b'), HB_D = hx('#8c623f');
function woodAt(a, b, id, L0, D0, len) {
  const g = fbm(a * len * 1.2 + id * 3.1, b * 6 + id * 1.7, 997, 997, id, 4), ring = Math.abs(((g * 8) % 1) - 0.5) * 2;
  const fine = vnoise(a * len * 60, b * 300, 99991, 99991, id);
  return mix(L0, D0, Math.min(1, Math.pow(ring, 3) * 0.55 + (fbm(a * 2, b * 2, 997, 997, id + 9, 3) - 0.3) * 0.45 + fine * 0.12));
}
export const FLOORS = {
  oak: { name: 'Light Oak', cm: 260, c: '#d8c4a3', gen: planks({ seed: 11, light: '#dcc8a6', dark: '#a8865f', rows: 12 }), rough: 0.55 },
  smoked: { name: 'Smoked Oak', cm: 260, c: '#8d7660', gen: planks({ seed: 41, light: '#9c8670', dark: '#5f4b3a', rows: 12 }), rough: 0.6 },
  walnut: { name: 'Walnut', cm: 260, c: '#7b5a41', gen: planks({ seed: 21, light: '#8a6548', dark: '#4e3423', rows: 12, rings: 7 }), rough: 0.5 },
  ash: { name: 'Gray Ash', cm: 260, c: '#b9b2a7', gen: planks({ seed: 31, light: '#c4bdb2', dark: '#8f877c', rows: 12, rings: 11 }), rough: 0.6 },
  parquet: { name: 'Parquet', cm: 120, c: '#c6a27a', rough: 0.5, gen: (u, v, S) => {
    // 바구니 짜임: 4×4 칸, 칸마다 판 셋, 칸마다 방향이 바뀜
    const n = 4, i = Math.floor(u * n), j = Math.floor(v * n), lu = u * n - i, lv = v * n - j, flip = (i + j) % 2;
    const [a, b] = flip ? [lv, lu] : [lu, lv], k = Math.min(2, Math.floor(b * 3)), lb = b * 3 - k, id = (j * n + i) * 3 + k;
    const col = woodAt(a, lb, id + 50, PQ_L, PQ_D, 3);
    const e = Math.min(Math.min(lb, 1 - lb) * S / n / 3, Math.min(a, 1 - a) * S / n);
    return [mul(col, 0.9 + hash(id, 1, 5) * 0.2), sst(0, 1.8, e), 0];
  } },
  herring: { name: 'Herringbone', cm: 80, c: '#c09a70', rough: 0.5, gen: (u, v, S) => {
    // 90° 헤링본, 판 1 × 4: 칸 (x,y) 에서 k = (x - y) mod 8, k < 4 면 가로 판, 아니면 세로 판(주기 8 칸)
    const N = 8, n = 4, X = u * N, Y = v * N, x = Math.floor(X), y = Math.floor(Y), k = (((x - y) % (2 * n)) + 2 * n) % (2 * n);
    let lu, lv, id;
    if (k < n) { const x0 = x - k; lu = (X - x0) / n; lv = Y - y; id = ((x0 % N) + N) % N * 13 + y; }
    else { const y0 = y - (2 * n - 1 - k); lu = (Y - y0) / n; lv = X - x; id = 500 + x * 13 + ((y0 % N) + N) % N; }
    const col = woodAt(lu, lv, id + 90, HB_L, HB_D, 4), pw = S / N;
    const e = Math.min(Math.min(lv, 1 - lv) * pw, Math.min(lu, 1 - lu) * pw * n);
    return [mul(col, 0.88 + hash(id, 2, 9) * 0.22), sst(0, 1.8, e), 0];
  } },
  tile: { name: 'White Tile', cm: 120, c: '#eeeeec', rough: 0.25, gen: tiles({ nx: 2, ny: 2, grout: '#cfcdc8', face: (u, v, id) => mul(hx('#f1f0ec'), 0.97 + id * 0.04 + speck(u, v, 3, 0.05) + (fbm(u * 6, v * 6, 6, 6, 5, 3) - 0.5) * 0.04) }) },
  gray_tile: { name: 'Large Gray Tile', cm: 240, c: '#9d9c99', rough: 0.4, gen: tiles({ nx: 2, ny: 4, grout: '#7f7d79', stagger: 0.5, gw: 1.6, face: (u, v, id) => mul(hx('#a3a29e'), 0.93 + id * 0.1 + (fbm(u * 8, v * 8, 8, 8, 13, 5) - 0.5) * 0.22 + speck(u, v, 9, 0.08)) }) },
  marble: { name: 'Marble', cm: 240, c: '#ecebe8', rough: 0.18, gen: tiles({ nx: 2, ny: 2, grout: '#dcdad5', gw: 1, bevel: 1.5, face: (u, v) => marbleAt(u, v, 17, hx('#f2f1ee'), hx('#8e8f96')) }) },
  black_marble: { name: 'Nero Marble', cm: 240, c: '#2a2a2c', rough: 0.15, gen: tiles({ nx: 2, ny: 2, grout: '#1a1a1a', gw: 1, bevel: 1.5, face: (u, v) => marbleAt(u, v, 29, hx('#2a2a2d'), hx('#d9d6cf'), 3) }) },
  checker: { name: 'Checker', cm: 80, c: '#9a9a9a', rough: 0.3, gen: tiles({ nx: 4, ny: 4, grout: '#bdbab4', gw: 1.4, face: (u, v, id, lu, lv, i, j) => (i + j) % 2 ? mul(hx('#2b2b2d'), 1 + speck(u, v, 4, 0.2) + id * 0.08) : mul(hx('#f1f0ec'), 0.97 + speck(u, v, 4, 0.04) + id * 0.03) }) },
  terracotta: { name: 'Terracotta', cm: 120, c: '#c0714f', rough: 0.85, gen: tiles({ nx: 4, ny: 4, grout: '#d9cfc1', gw: 3, bevel: 6, seed: 13, face: (u, v, id, lu, lv) => {
    const e = Math.min(lu, 1 - lu, lv, 1 - lv), base = mix(hx('#c4704a'), hx('#a95a3a'), id);
    return mul(base, 0.88 + (fbm(u * 10, v * 10, 10, 10, 23, 5) - 0.5) * 0.35 + speck(u, v, 6, 0.1) - (1 - sst(0, 0.12, e)) * 0.1);
  } }) },
  brick: { name: 'Brick Pavers', cm: 120, c: '#a65a42', rough: 0.9, gen: tiles({ nx: 3, ny: 6, grout: '#b9b0a3', gw: 2.6, bevel: 5, stagger: 0.5, seed: 19, face: (u, v, id) => mul(mix(hx('#b2644a'), hx('#7f3f2d'), id * 0.7), 0.9 + (fbm(u * 18, v * 18, 18, 18, 31, 4) - 0.5) * 0.4 + speck(u, v, 8, 0.16)) }) },
  slate: { name: 'Slate', cm: 160, c: '#55595c', rough: 0.75, gen: tiles({ nx: 2, ny: 2, grout: '#3c3d3e', gw: 2, bevel: 2, seed: 37, face: (u, v, id) => {
    const l = fbm(u * 3 + v * 9, v * 3, 3, 3, 41 + Math.floor(id * 9), 6);
    return mul(mix(hx('#5d6266'), hx('#454a4f'), id), 0.8 + l * 0.45 + speck(u, v, 2, 0.1));
  } }) },
  concrete: { name: 'Concrete', cm: 300, c: '#b7b5b1', rough: 0.8, gen: (u, v, S) => {
    const b = fbm(u * 5, v * 5, 5, 5, 23, 6), p = hash(Math.floor(u * 700), Math.floor(v * 700), 4), e = Math.min(u, 1 - u, v, 1 - v) * S;
    let col = mul(hx('#b9b7b2'), 0.86 + b * 0.26 + speck(u, v, 1, 0.07));
    let h = 0.6 + b * 0.3;
    if (p > 0.997) { col = mul(col, 0.7); h = 0.2; }
    if (e < 1.6) { col = mul(col, 0.7); h = 0.1; }
    return [col, h, 0];
  } },
  carpet: { name: 'Carpet', cm: 80, c: '#a9a59f', rough: 1, gen: (u, v) => {
    const f = hash(Math.floor(u * 512), Math.floor(v * 512), 9), l = fbm(u * 12, v * 12, 12, 12, 29, 4);
    return [mul(hx('#a8a49d'), 0.82 + f * 0.26 + (l - 0.5) * 0.18), f, 0];
  } },
  carpet_blue: { name: 'Navy Carpet', cm: 80, c: '#3d4a5e', rough: 1, gen: (u, v) => {
    const f = hash(Math.floor(u * 512), Math.floor(v * 512), 19), l = fbm(u * 12, v * 12, 12, 12, 39, 4);
    return [mul(hx('#3e4b60'), 0.8 + f * 0.32 + (l - 0.5) * 0.2), f, 0];
  } },
};
// 계산한 무늬를 해상도마다 한 번만: 색 캔버스 + 높이 캔버스(3D 요철). 높이의 기울기로 홈 그늘·모서리 빛도 색에 굽는다
const floorCache = new Map();
function floorMaps(id, S) {
  const k = id + '|' + S; if (floorCache.has(k)) return floorCache.get(k);
  const f = FLOORS[id] || FLOORS.oak, col = new Float32Array(S * S * 3), H = new Float32Array(S * S), ps = S / 1024;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const [c, h, t] = f.gen((x + 0.5) / S, (y + 0.5) / S, S); const i = y * S + x;
    col[i * 3] = c[0] * (1 + t); col[i * 3 + 1] = c[1] * (1 + t); col[i * 3 + 2] = c[2] * (1 + t); H[i] = h;
  }
  const cv = document.createElement('canvas'), hv = document.createElement('canvas'); cv.width = cv.height = hv.width = hv.height = S;
  const cx = cv.getContext('2d'), hxx = hv.getContext('2d'), ci = cx.createImageData(S, S), hi = hxx.createImageData(S, S);
  const kd = 0.9 / Math.max(0.5, ps);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, l = H[y * S + (x + S - 1) % S], r = H[y * S + (x + 1) % S], u = H[((y + S - 1) % S) * S + x], d = H[((y + 1) % S) * S + x];
    const lit = 1 + ((l - r) + (u - d)) * 0.35 * Math.min(1, kd) - (1 - H[i]) * 0.35;
    for (let c = 0; c < 3; c++) ci.data[i * 4 + c] = Math.max(0, Math.min(255, col[i * 3 + c] * lit));
    ci.data[i * 4 + 3] = 255; const hv8 = H[i] * 255; hi.data[i * 4] = hi.data[i * 4 + 1] = hi.data[i * 4 + 2] = hv8; hi.data[i * 4 + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); hxx.putImageData(hi, 0, 0);
  const out = { col: cv, h: hv }; floorCache.set(k, out); return out;
}
export const FLOOR_S = 1024;
export function floorCanvasOf(id, S = FLOOR_S) { return floorMaps(id, S).col; }
const floorTex = new Map();
function canvasTex(c, srgb) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
export function floorTexture(id) { if (!floorTex.has(id)) floorTex.set(id, canvasTex(floorCanvasOf(id), true)); return floorTex.get(id); }
export function floorBump(id) { const k = id + ':h'; if (!floorTex.has(k)) floorTex.set(k, canvasTex(floorMaps(id, FLOOR_S).h, false)); return floorTex.get(k); }
export const WALL_COLORS = ['#ffffff', '#f3efe7', '#e9e4da', '#dfe5e8', '#e6ece4', '#f1e1dc', '#cfd6dc', '#9aa5ad', '#5b6670', '#2f3338', '#c98f6b', '#a8b89a'];
export const ITEM_COLORS = ['#f4f4f2', '#efede8', '#d8c4a8', '#c9a273', '#8a5a3b', '#4a2b1c', '#26262a', '#8d939a', '#9bb0c4', '#3f5466', '#6f8a7d', '#b86b4b', '#d99aa0', '#e6c35c'];
