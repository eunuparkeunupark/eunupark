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
function sofa(g, w, d, h, c, o = {}) {
  const fab = M(c, { r: 0.92 }), dark = M(shade(c, -0.12), { r: 0.92 });
  const arm = o.arms === false ? 0 : Math.min(0.18, w * 0.12), legH = 0.08, seatH = Math.min(0.46, h * 0.55), back = Math.min(0.22, d * 0.26);
  legs(g, M(WALNUT, { r: 0.5 }), w - 0.06, d - 0.08, legH, 0.06, 0.018, 0.012);
  rb(g, dark, w, seatH - legH - 0.12, d, 0, legH + (seatH - legH - 0.12) / 2, 0, 0.03);
  if (arm) for (const s of [-1, 1]) rb(g, fab, arm, h * 0.78 - legH, d, s * (w / 2 - arm / 2), legH + (h * 0.78 - legH) / 2, 0, 0.06);
  rb(g, fab, w - 2 * arm + 0.02, h - legH, back, 0, legH + (h - legH) / 2, -d / 2 + back / 2, 0.06);
  const n = Math.max(1, Math.round((w - 2 * arm) / 0.75)), cw = (w - 2 * arm) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + arm + cw * (i + 0.5);
    rb(g, fab, cw - 0.012, 0.14, d - back - 0.02, x, seatH - 0.06, back / 2 + 0.01, 0.05);
    rb(g, fab, cw - 0.05, h * 0.5, 0.16, x, seatH + h * 0.2, -d / 2 + back + 0.05, 0.07).rotation.x = -0.12;
  }
}
function sectional(g, w, d, h, c) {
  const fab = M(c, { r: 0.92 }), dark = M(shade(c, -0.12), { r: 0.92 });
  const sd = Math.min(0.95, d * 0.55), back = 0.2, seatH = 0.44, arm = 0.16;
  legs(g, M(WALNUT), w - 0.1, sd - 0.1, 0.08, 0.05, 0.015);
  rb(g, dark, w, 0.24, sd, 0, 0.2, -d / 2 + sd / 2, 0.03);
  rb(g, dark, sd, 0.24, d - sd, w / 2 - sd / 2, 0.2, sd / 2, 0.03);
  rb(g, fab, w, h - 0.08, back, 0, 0.08 + (h - 0.08) / 2, -d / 2 + back / 2, 0.06);
  rb(g, fab, arm, h * 0.72, sd, -w / 2 + arm / 2, h * 0.36 + 0.04, -d / 2 + sd / 2, 0.06);
  rb(g, fab, sd, h * 0.72, arm, w / 2 - sd / 2, h * 0.36 + 0.04, d / 2 - arm / 2, 0.06);
  const n = Math.max(1, Math.round((w - arm - sd) / 0.75)), cw = (w - arm - sd) / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + arm + cw * (i + 0.5); rb(g, fab, cw - 0.012, 0.14, sd - back - 0.02, x, seatH - 0.06, -d / 2 + back + (sd - back) / 2, 0.05); rb(g, fab, cw - 0.05, h * 0.5, 0.16, x, seatH + h * 0.2, -d / 2 + back + 0.05, 0.07).rotation.x = -0.12; }
  rb(g, fab, sd - 0.03, 0.14, d - back - arm - 0.02, w / 2 - sd / 2, seatH - 0.06, (back - arm) / 2, 0.05);
}
function armchair(g, w, d, h, c) { sofa(g, w, d, h, c); }
function pouf(g, w, d, h, c) { const r = Math.min(w, d) / 2; const m = cy(g, M(c, { r: 0.95 }), r, r * 0.92, h - 0.02, 0, (h - 0.02) / 2 + 0.01, 0, 32); m.scale.z = d / w; sp(g, M(c, { r: 0.95 }), r * 0.98, 0, h - 0.05, 0, 1, 0.12, d / w); }

function bed(g, w, d, h, c) {
  const frame = M(OAK, { r: 0.6 }), sheet = M('#fbfbf9', { r: 0.95 }), duvet = M(c, { r: 0.95 });
  const fh = 0.3, mh = 0.22, head = 0.08;
  bx(g, frame, w, fh - 0.06, d - head, 0, 0.06 + (fh - 0.06) / 2, head / 2);
  legs(g, frame, w - 0.02, d - head - 0.02, 0.06, 0.06, 0.03);
  rb(g, M(shade(OAK, -0.08), { r: 0.6 }), w + 0.02, h, head, 0, h / 2, -d / 2 + head / 2, 0.025);
  rb(g, sheet, w - 0.06, mh, d - head - 0.06, 0, fh + mh / 2, head / 2, 0.05);
  rb(g, duvet, w - 0.02, 0.07, (d - head) * 0.68, 0, fh + mh + 0.01, d / 2 - (d - head) * 0.34 - 0.01, 0.035);
  rb(g, M(shade(c, -0.08), { r: 0.95 }), w - 0.02, 0.075, 0.16, 0, fh + mh + 0.015, d / 2 - (d - head) * 0.68, 0.035);
  const np = w > 1.3 ? 2 : 1, pw = (w - 0.2) / np;
  for (let i = 0; i < np; i++) rb(g, sheet, pw - 0.06, 0.13, 0.42, -w / 2 + 0.1 + pw * (i + 0.5), fh + mh + 0.06, -d / 2 + head + 0.27, 0.06).rotation.x = -0.25;
}
function nightstand(g, w, d, h, c) {
  const m = M(c, { r: 0.6 });
  bx(g, m, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cy(g, M(WALNUT), 0.015, 0.01, 0.12, sx * (w / 2 - 0.04), 0.06, sz * (d / 2 - 0.04), 8);
  drawers(g, M(shade(c, 0.04), { r: 0.6 }), w - 0.04, 0.14, h - 0.02, d / 2 + 0.002, 1, 2);
}
function desk(g, w, d, h, c) {
  const m = M(c, { r: 0.45 }), top = 0.035;
  bx(g, m, w, top, d, 0, h - top / 2, 0);
  bx(g, m, w - 0.1, 0.1, d - 0.08, 0, h - top - 0.05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = cy(g, m, 0.022, 0.012, h - top, sx * (w / 2 - 0.05), (h - top) / 2, sz * (d / 2 - 0.05), 8);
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
function cornerDesk(g, w, d, h, c) {
  const m = M(c, { r: 0.45 }), t = 0.03, dw = Math.min(0.7, d * 0.5);
  bx(g, m, w, t, dw, 0, h - t / 2, -d / 2 + dw / 2);
  bx(g, m, dw, t, d - dw, -w / 2 + dw / 2, h - t / 2, dw / 2);
  const leg = M(BLACK, { r: 0.4, m: 0.6 });
  for (const [x, z] of [[w / 2 - 0.04, -d / 2 + 0.04], [w / 2 - 0.04, -d / 2 + dw - 0.04], [-w / 2 + 0.04, -d / 2 + 0.04], [-w / 2 + 0.04, d / 2 - 0.04], [-w / 2 + dw - 0.04, d / 2 - 0.04]]) bx(g, leg, 0.04, h - t, 0.04, x, (h - t) / 2, z);
}
function officeChair(g, w, d, h, c) {
  const k = M(BLACK, { r: 0.4, m: 0.5 }), f = M(c, { r: 0.85 });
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
function diningTable(g, w, d, h, c) { const m = M(c, { r: 0.5 }); rb(g, m, w, 0.04, d, 0, h - 0.02, 0, 0.012); bx(g, m, w - 0.16, 0.08, d - 0.16, 0, h - 0.08, 0); legs(g, m, w, d, h - 0.04, 0.08, 0.03, 0.022); }
function roundTable(g, w, d, h, c) { const m = M(c, { r: 0.5 }); const t = cy(g, m, w / 2, w / 2, 0.035, 0, h - 0.0175, 0, 48); t.scale.z = d / w; cy(g, m, 0.04, 0.05, h - 0.035, 0, (h - 0.035) / 2, 0, 16); const b = cy(g, m, w * 0.22, w * 0.25, 0.03, 0, 0.015, 0, 32); b.scale.z = d / w; }
function coffeeTable(g, w, d, h, c) { const m = M(c, { r: 0.45 }); rb(g, m, w, 0.04, d, 0, h - 0.02, 0, 0.015); bx(g, m, w - 0.06, 0.02, d - 0.06, 0, 0.12, 0); legs(g, m, w, d, h - 0.04, 0.04, 0.02); }
function sideTable(g, w, d, h, c) { const m = M(c, { r: 0.45 }); const t = cy(g, m, w / 2, w / 2, 0.03, 0, h - 0.015, 0, 32); t.scale.z = d / w; for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; const l = cy(g, M(BLACK, { r: 0.4, m: 0.6 }), 0.012, 0.012, h - 0.03, Math.sin(a) * w * 0.32, (h - 0.03) / 2, Math.cos(a) * d * 0.32, 8); l.rotation.z = Math.sin(a) * 0.08; l.rotation.x = -Math.cos(a) * 0.08; } }
function chair(g, w, d, h, c) {
  const m = M(c, { r: 0.55 }), seat = 0.46;
  legs(g, m, w, d, seat - 0.03, 0.03, 0.018, 0.014);
  rb(g, M(shade(c, 0.05), { r: 0.7 }), w, 0.05, d, 0, seat - 0.02, 0, 0.015);
  for (const s of [-1, 1]) bx(g, m, 0.03, h - seat, 0.03, s * (w / 2 - 0.03), seat + (h - seat) / 2, -d / 2 + 0.03);
  rb(g, m, w - 0.02, 0.16, 0.025, 0, h - 0.1, -d / 2 + 0.03, 0.01).rotation.x = 0.08;
  bx(g, m, w - 0.06, 0.03, 0.02, 0, seat + 0.12, -d / 2 + 0.03);
}
function stool(g, w, d, h, c) { const m = M(c, { r: 0.5 }); const t = cy(g, m, w / 2, w / 2 * 0.95, 0.04, 0, h - 0.02, 0, 28); t.scale.z = d / w; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; const l = cy(g, M(BLACK, { r: 0.4, m: 0.6 }), 0.012, 0.014, h - 0.04, Math.sin(a) * w * 0.32, (h - 0.04) / 2, Math.cos(a) * d * 0.32, 8); l.rotation.z = -Math.sin(a) * 0.1; l.rotation.x = Math.cos(a) * 0.1; } const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 0.3, 0.008, 6, 24), M(BLACK, { r: 0.4, m: 0.6 })); ring.rotation.x = Math.PI / 2; ring.position.y = h * 0.32; g.add(ring); }
function wardrobe(g, w, d, h, c) {
  const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.08, d, 0, 0.08 + (h - 0.08) / 2, 0); bx(g, M(shade(c, -0.15)), w - 0.04, 0.08, d - 0.04, 0, 0.04, 0);
  const n = Math.max(2, Math.round(w / 0.5)), dw = w / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); bx(g, M(shade(c, 0.03), { r: 0.55 }), dw - 0.008, h - 0.1, 0.015, x, 0.08 + (h - 0.08) / 2, d / 2 + 0.006); handle(g, x + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), 0.08 + (h - 0.08) * 0.55, d / 2 + 0.022, 0.3, true); }
  bx(g, m, w + 0.02, 0.03, d + 0.02, 0, h - 0.015, 0);
}
function dresser(g, w, d, h, c) { const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.1, d, 0, 0.1 + (h - 0.1) / 2, 0); legs(g, M(WALNUT), w - 0.04, d - 0.04, 0.1, 0.04, 0.015, 0.01); drawers(g, M(shade(c, 0.04), { r: 0.55 }), w - 0.04, 0.12, h - 0.02, d / 2 + 0.002, w > 0.9 ? 2 : 1, 3); }
function tvStand(g, w, d, h, c) { const m = M(c, { r: 0.55 }); bx(g, m, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0); legs(g, M(BLACK, { r: 0.4, m: 0.6 }), w - 0.06, d - 0.06, 0.12, 0.04, 0.012); const n = Math.max(2, Math.round(w / 0.45)), dw = (w - 0.04) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.02 + dw * (i + 0.5); bx(g, M(i % 2 ? shade(c, 0.05) : shade(c, -0.04), { r: 0.6 }), dw - 0.01, h - 0.16, 0.015, x, 0.12 + (h - 0.12) / 2, d / 2 + 0.002); } }
function cubeShelf(g, w, d, h, c) { const m = M(c, { r: 0.6 }), t = 0.02; const nx = Math.max(1, Math.round(w / 0.36)), ny = Math.max(1, Math.round(h / 0.36)); for (let i = 0; i <= nx; i++) bx(g, m, t, h, d, -w / 2 + t / 2 + i * (w - t) / nx, h / 2, 0); for (let j = 0; j <= ny; j++) bx(g, m, w, t, d, 0, t / 2 + j * (h - t) / ny, 0); bx(g, M(shade(c, -0.05)), w, h, 0.006, 0, h / 2, -d / 2 + 0.003); const cols = ['#c9b79c', '#8aa39b', '#d8c3a5', '#6b7f99']; let k = 0; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if ((i + j * 2) % 3 === 0) { const cw = (w - t) / nx - t, ch = (h - t) / ny - t; rb(g, M(cols[k++ % 4], { r: 0.9 }), cw * 0.9, ch * 0.85, d * 0.85, -w / 2 + t + (i + 0.5) * (w - t) / nx - t / 2, t + j * (h - t) / ny + ch * 0.43, 0.01, 0.01); } }

function counter(g, w, d, h, c, o = {}) {
  const m = M(c, { r: 0.5 }), top = M(o.top || '#e9e6e1', { r: 0.25 });
  bx(g, M('#2b2b2b'), w - 0.04, 0.1, d - 0.08, 0, 0.05, -0.02);
  bx(g, m, w, h - 0.14, d - 0.03, 0, 0.1 + (h - 0.14) / 2, -0.015);
  bx(g, top, w, 0.04, d, 0, h - 0.02, 0);
  if (!o.noDoors) { const n = Math.max(1, Math.round(w / 0.6)), dw = w / n; for (let i = 0; i < n; i++) { const x = -w / 2 + dw * (i + 0.5); bx(g, M(shade(c, 0.04), { r: 0.5 }), dw - 0.008, 0.14, 0.015, x, h - 0.13, d / 2 - 0.025); bx(g, M(shade(c, 0.04), { r: 0.5 }), dw - 0.008, h - 0.36, 0.015, x, 0.1 + (h - 0.36) / 2 + 0.01, d / 2 - 0.025); handle(g, x, h - 0.13, d / 2 - 0.01, Math.min(0.2, dw * 0.4)); } }
}
function sinkCounter(g, w, d, h, c) {
  counter(g, w, d, h, c);
  const s = bx(g, M(CHROME, { r: 0.15, m: 0.9 }), Math.min(0.6, w - 0.1), 0.012, d * 0.6, 0, h + 0.001, 0.02); s.castShadow = false;
  bx(g, M('#9aa0a6', { r: 0.2, m: 0.85 }), Math.min(0.56, w - 0.14), 0.01, d * 0.54, 0, h + 0.004, 0.02);
  const tap = M(CHROME, { r: 0.12, m: 0.95 }); cy(g, tap, 0.015, 0.018, 0.26, 0, h + 0.13, -d / 2 + 0.08, 12);
  const sp2 = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.013, 8, 16, Math.PI), tap); sp2.position.set(0, h + 0.26, -d / 2 + 0.16); sp2.rotation.y = Math.PI / 2; g.add(sp2);
}
function stove(g, w, d, h, c) {
  counter(g, w, d, h, c, { noDoors: true, top: '#1d1d1f' });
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
function island(g, w, d, h, c) { counter(g, w, d, h, c, { top: '#f1efea' }); const b = M(shade(c, 0.04), { r: 0.5 }); bx(g, b, w - 0.04, h - 0.18, 0.015, 0, 0.1 + (h - 0.18) / 2, -d / 2 + 0.03); }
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
function vanity(g, w, d, h, c) {
  const m = M(c, { r: 0.5 });
  bx(g, m, w, h - 0.2, d, 0, 0.2 + (h - 0.2) / 2, 0); bx(g, M('#2a2a2a'), w - 0.06, 0.2, d - 0.06, 0, 0.1, -0.02);
  drawers(g, M(shade(c, 0.04), { r: 0.5 }), w - 0.04, 0.22, h - 0.06, d / 2 + 0.002, w > 0.9 ? 2 : 1, 2);
  bx(g, M('#f6f4f0', { r: 0.2 }), w, 0.04, d, 0, h - 0.02, 0);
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

function rug(g, w, d, h, c) { const m = M(c, { r: 1 }); const r = rb(g, m, w, Math.max(0.01, h), d, 0, Math.max(0.01, h) / 2, 0, 0.004); r.castShadow = false; const b = rb(g, M(shade(c, -0.12), { r: 1 }), w * 0.86, Math.max(0.01, h) + 0.002, d * 0.8, 0, Math.max(0.01, h) / 2 + 0.001, 0, 0.003); b.castShadow = false; const ci = rb(g, M(c, { r: 1 }), w * 0.8, Math.max(0.01, h) + 0.004, d * 0.72, 0, Math.max(0.01, h) / 2 + 0.002, 0, 0.003); ci.castShadow = false; }
function roundRug(g, w, d, h, c) { const t = Math.max(0.01, h); const a = cy(g, M(c, { r: 1 }), w / 2, w / 2, t, 0, t / 2, 0, 48); a.scale.z = d / w; a.castShadow = false; const b = cy(g, M(shade(c, -0.12), { r: 1 }), w * 0.4, w * 0.4, t + 0.002, 0, t / 2 + 0.001, 0, 48); b.scale.z = d / w; b.castShadow = false; }
function plant(g, w, d, h, c) {
  const potH = Math.min(0.4, h * 0.3), r = Math.min(w, d) / 2;
  cy(g, M(c, { r: 0.8 }), r * 0.62, r * 0.48, potH, 0, potH / 2, 0, 24);
  cy(g, M('#3b2a1f', { r: 1 }), r * 0.58, r * 0.58, 0.01, 0, potH - 0.01, 0, 20);
  const leaf = M('#3f7d45', { r: 0.7, ds: true }), leaf2 = M('#5c9a52', { r: 0.7, ds: true });
  cy(g, M('#5a4030'), 0.012, 0.016, h - potH - 0.1, 0, potH + (h - potH - 0.1) / 2, 0, 6);
  let seed = 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, y = potH + 0.1 + rnd() * (h - potH - 0.15), rr = r * (0.3 + rnd() * 0.7) * (1 - (y - potH) / (h - potH) * 0.4);
    const geo = new THREE.SphereGeometry(0.11 + rnd() * 0.05, 8, 6); geo.scale(1, 0.32, 0.55);
    const m = add(g, geo, rnd() < 0.5 ? leaf : leaf2, Math.cos(a) * rr, y, Math.sin(a) * rr); m.rotation.set(rnd() - 0.5, -a, 0.5 - rnd());
  }
}
function floorLamp(g, w, d, h, c) {
  const k = M(BLACK, { r: 0.35, m: 0.6 });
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
function bench(g, w, d, h, c) { const m = M(c, { r: 0.6 }); rb(g, M(shade(c, 0.05), { r: 0.85 }), w, 0.08, d, 0, h - 0.04, 0, 0.02); legs(g, M(WALNUT), w, d, h - 0.08, 0.05, 0.02, 0.015); bx(g, m, w - 0.1, 0.02, d - 0.06, 0, 0.12, 0); }

/* ---------- 문·창 모델 ---------- */
// 원점 = 벽 가운데·바닥, x = 벽 방향, z = 벽 두께 방향(+z 가 벽의 왼쪽). t = 벽 두께(m)
function doorModel(g, o, t) {
  const w = o.w / 100, h = o.h / 100, fr = M('#f3f1ec', { r: 0.5 }), fw = 0.05;
  for (const s of [-1, 1]) bx(g, fr, fw, h, t + 0.02, s * (w / 2 - fw / 2), h / 2, 0);
  bx(g, fr, w, fw, t + 0.02, 0, h - fw / 2, 0);
  if (o.type === 'door_open') return;
  const leaf = M(o.c || '#efece6', { r: 0.55 }), sw = o.flip ? -1 : 1, hs = o.hinge ? -1 : 1;
  const inner = w - fw * 2;
  if (o.type === 'door_slide') {
    const gl = glass(), ff = M('#2e2e30', { r: 0.4, m: 0.5 });
    for (const [x, z] of [[-inner / 4, -0.02], [inner / 4, 0.02]]) { bx(g, gl, inner / 2, h - fw - 0.04, 0.012, x, (h - fw) / 2, z).castShadow = false; for (const s of [-1, 1]) bx(g, ff, 0.035, h - fw, 0.03, x + s * (inner / 4 - 0.017), (h - fw) / 2, z); bx(g, ff, inner / 2, 0.035, 0.03, x, h - fw - 0.017, z); bx(g, ff, inner / 2, 0.035, 0.03, x, 0.017, z); }
    return;
  }
  const leaves = o.type === 'door_double' ? [[-inner / 4, inner / 2, -1], [inner / 4, inner / 2, 1]] : [[0, inner, hs]];
  for (const [x, lw, hh] of leaves) {
    const L = bx(g, leaf, lw - 0.006, h - fw - 0.01, 0.04, x, (h - fw) / 2, 0);
    for (const yy of [0.3, 0.65]) bx(g, M(shade(o.c || '#efece6', -0.04), { r: 0.55 }), lw * 0.7, (h - fw) * 0.28, 0.006, x, (h - fw) * yy, sw * 0.022);
    const hx = x - hh * (lw / 2 - 0.07);
    for (const s of [-1, 1]) { cy(g, metal('#b9b4ab'), 0.025, 0.025, 0.01, hx, 1.0, s * 0.026, 16).rotation.x = Math.PI / 2; bx(g, metal('#b9b4ab'), 0.12, 0.018, 0.018, hx + hh * 0.05, 1.0, s * 0.045); }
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
  armchair: ['Armchair', 'Sofa', 88, 86, 82, '#6f8a7d', armchair],
  pouf: ['Pouf', 'Sofa', 55, 55, 42, '#d8c4a8', pouf],
  bench: ['Bench', 'Sofa', 120, 40, 46, '#8a5a3b', bench],
  bed_double: ['Double Bed', 'Bed', 160, 210, 100, '#9bb0c4', bed],
  bed_queen: ['Queen Bed', 'Bed', 180, 215, 105, '#d7cbbd', bed],
  bed_single: ['Single Bed', 'Bed', 100, 205, 90, '#c7d6c4', bed],
  nightstand: ['Nightstand', 'Bed', 50, 40, 55, '#c9a273', nightstand],
  desk: ['Desk', 'Desk', 140, 65, 76, '#4a2b1c', desk],
  desk_curved: ['Curved Desk', 'Desk', 150, 75, 76, '#4a2b1c', curvedDesk],
  desk_corner: ['Corner Desk', 'Desk', 160, 140, 75, '#e8e2d6', cornerDesk],
  office_chair: ['Office Chair', 'Desk', 64, 64, 105, '#3b3d42', officeChair],
  bookshelf: ['Bookshelf', 'Desk', 90, 32, 190, '#e9e3d8', bookshelf],
  dining_table: ['Dining Table', 'Table', 180, 90, 75, '#a8794f', diningTable],
  round_table: ['Round Table', 'Table', 110, 110, 75, '#d9c3a0', roundTable],
  coffee_table: ['Coffee Table', 'Table', 110, 60, 42, '#7a5236', coffeeTable],
  side_table: ['Side Table', 'Table', 45, 45, 55, '#c9a273', sideTable],
  chair: ['Chair', 'Table', 46, 52, 88, '#8a5a3b', chair],
  stool: ['Bar Stool', 'Table', 38, 38, 70, '#c9a273', stool],
  wardrobe: ['Wardrobe', 'Storage', 120, 60, 210, '#ece7de', wardrobe],
  dresser: ['Dresser', 'Storage', 120, 48, 82, '#c9a273', dresser],
  tv_stand: ['TV Stand', 'Storage', 180, 42, 48, '#7a5236', tvStand],
  cube_shelf: ['Cube Shelf', 'Storage', 110, 35, 110, '#f0ece4', cubeShelf],
  counter: ['Base Cabinet', 'Kitchen', 120, 60, 90, '#e9e5dd', counter],
  sink: ['Sink', 'Kitchen', 80, 60, 90, '#e9e5dd', sinkCounter],
  stove: ['Stove', 'Kitchen', 60, 60, 90, '#cfd2d6', stove],
  fridge: ['Fridge', 'Kitchen', 70, 70, 185, '#d9dcdf', fridge],
  island: ['Island', 'Kitchen', 180, 90, 92, '#3f5466', island],
  wall_cabinet: ['Wall Cabinet', 'Kitchen', 120, 35, 70, '#e9e5dd', wallCabinet, 145],
  toilet: ['Toilet', 'Bath', 40, 68, 78, '#ffffff', toilet],
  bathtub: ['Bathtub', 'Bath', 170, 75, 58, '#ffffff', bathtub],
  vanity: ['Vanity', 'Bath', 80, 48, 85, '#5b6d78', vanity],
  shower: ['Shower', 'Bath', 90, 90, 200, '#ffffff', shower],
  washer: ['Washer', 'Bath', 60, 60, 85, '#f4f4f4', washer],
  rug: ['Rug', 'Decor', 200, 140, 1, '#c8b7a2', rug],
  rug_round: ['Round Rug', 'Decor', 160, 160, 1, '#8ca0a8', roundRug],
  plant: ['Plant', 'Decor', 50, 50, 130, '#e8e2d8', plant],
  floor_lamp: ['Floor Lamp', 'Decor', 40, 40, 160, '#f2ead8', floorLamp],
  tv: ['TV', 'Decor', 140, 22, 85, '#1a1a1c', tv, 48],
  piano: ['Piano', 'Decor', 150, 60, 125, '#16161a', piano],
};
export const ITEMS = Object.fromEntries(Object.entries(RAW).map(([id, [name, cat, w, d, h, c, build, z]]) => [id, { id, name, cat, w, d, h, c, build, z: z || 0 }]));
export const CATS = ['Sofa', 'Bed', 'Desk', 'Table', 'Storage', 'Kitchen', 'Bath', 'Decor'];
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
  def.build(g, it.w / 100, it.d / 100, it.h / 100, it.c || def.c);
  return g;
}
export function buildOpening(o, tCm) { const g = new THREE.Group(); (o.kind === 'door' ? doorModel : windowModel)(g, o, tCm / 100); return g; }

/* ---------- 바닥 재질(캔버스 텍스처, 2D 무늬와 3D 공용) ---------- */
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function planks(x, S, base, seed, rows = 8) {
  const r = rng(seed), rh = S / rows; const c0 = new THREE.Color(base);
  for (let i = 0; i < rows; i++) {
    let px = r() * S * 0.5; const start = px;
    while (px < start + S - 1) {
      const L = Math.min(S * (0.35 + r() * 0.45), start + S - px), c = c0.clone(); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s * (0.9 + r() * 0.2), h.l * (0.88 + r() * 0.2));
      const grain = Array.from({ length: 6 }, () => [r() * rh, (r() - 0.5) * 6, (r() - 0.5) * 6, (r() - 0.5) * 4]);
      for (const off of [0, -S]) { // 오른쪽으로 넘친 판자는 왼쪽에 다시 그려 이음새 없이 반복
        const qx = px + off; if (qx > S || qx + L < 0) continue;
        x.fillStyle = '#' + c.getHexString(); x.fillRect(qx, i * rh, L, rh);
        x.globalAlpha = 0.09; x.strokeStyle = '#000'; x.lineWidth = 1;
        for (const [gy, a1, a2, a3] of grain) { const yy = i * rh + gy; x.beginPath(); x.moveTo(qx, yy); x.bezierCurveTo(qx + L * 0.3, yy + a1, qx + L * 0.7, yy + a2, qx + L, yy + a3); x.stroke(); }
        x.globalAlpha = 0.35; x.fillStyle = '#000'; x.fillRect(qx, i * rh, 1.5, rh); x.globalAlpha = 1;
      }
      px += L;
    }
    x.globalAlpha = 0.3; x.fillStyle = '#000'; x.fillRect(0, i * rh, S, 1.5); x.globalAlpha = 1;
  }
}
export const FLOORS = {
  oak: { name: 'Light Oak', cm: 160, c: '#d8c4a3', draw: (x, S) => planks(x, S, '#d6c2a0', 11) },
  walnut: { name: 'Walnut', cm: 160, c: '#7b5a41', draw: (x, S) => planks(x, S, '#7c5a40', 21) },
  ash: { name: 'Gray Ash', cm: 160, c: '#b9b2a7', draw: (x, S) => planks(x, S, '#bab3a8', 31) },
  parquet: { name: 'Parquet', cm: 120, c: '#c6a27a', draw: (x, S) => {
    const r = rng(5), n = 4, u = S / n, c0 = new THREE.Color('#c39d74');
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < 3; k++) {
      const c = c0.clone(); const h = {}; c.getHSL(h); c.setHSL(h.h, h.s, h.l * (0.86 + r() * 0.22)); x.fillStyle = '#' + c.getHexString();
      const t = u / 3; if ((i + j) % 2) x.fillRect(i * u + 1, j * u + k * t + 1, u - 2, t - 1.5); else x.fillRect(i * u + k * t + 1, j * u + 1, t - 1.5, u - 2);
    }
    x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#8c6a4a'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'source-over';
  } },
  tile: { name: 'White Tile', cm: 120, c: '#eeeeec', draw: (x, S) => { const n = 4, u = S / n, r = rng(9); x.fillStyle = '#c8c8c6'; x.fillRect(0, 0, S, S); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const l = 92 + r() * 4; x.fillStyle = `hsl(40 6% ${l}%)`; x.fillRect(i * u + 1.5, j * u + 1.5, u - 3, u - 3); } } },
  marble: { name: 'Marble', cm: 200, c: '#ecebe8', draw: (x, S) => { const r = rng(17); x.fillStyle = '#efeeeb'; x.fillRect(0, 0, S, S); x.lineCap = 'round'; for (let k = 0; k < 26; k++) { x.strokeStyle = `rgba(110,110,120,${0.04 + r() * 0.12})`; x.lineWidth = 0.6 + r() * 2.2; x.beginPath(); let px = r() * S, py = r() * S; x.moveTo(px, py); for (let s = 0; s < 8; s++) { px += (r() - 0.3) * S * 0.18; py += (r() - 0.5) * S * 0.12; x.lineTo(px, py); } x.stroke(); } x.strokeStyle = 'rgba(0,0,0,.12)'; x.lineWidth = 1.5; x.strokeRect(0, 0, S, S); x.beginPath(); x.moveTo(S / 2, 0); x.lineTo(S / 2, S); x.moveTo(0, S / 2); x.lineTo(S, S / 2); x.stroke(); } },
  checker: { name: 'Checker', cm: 80, c: '#9a9a9a', draw: (x, S) => { const n = 4, u = S / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#2b2b2d' : '#f1f0ec'; x.fillRect(i * u, j * u, u, u); } } },
  terracotta: { name: 'Terracotta', cm: 100, c: '#c0714f', draw: (x, S) => { const n = 4, u = S / n, r = rng(13); x.fillStyle = '#d9cfc1'; x.fillRect(0, 0, S, S); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = `hsl(${16 + r() * 6} ${45 + r() * 12}% ${48 + r() * 8}%)`; x.fillRect(i * u + 2, j * u + 2, u - 4, u - 4); } } },
  concrete: { name: 'Concrete', cm: 240, c: '#b7b5b1', draw: (x, S) => { const r = rng(23); x.fillStyle = '#b8b6b2'; x.fillRect(0, 0, S, S); for (let k = 0; k < 2600; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.06})`; const s = 1 + r() * 5; x.fillRect(r() * S, r() * S, s, s); } x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 1.5; x.strokeRect(0, 0, S, S); } },
  carpet: { name: 'Carpet', cm: 60, c: '#a9a59f', draw: (x, S) => { const r = rng(29); x.fillStyle = '#a7a39c'; x.fillRect(0, 0, S, S); for (let k = 0; k < 9000; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '40,40,40' : '255,255,255'},${r() * 0.12})`; x.fillRect(r() * S, r() * S, 1.4, 1.4); } } },
};
const floorCanvas = new Map();
export function floorCanvasOf(id) {
  const f = FLOORS[id] || FLOORS.oak;
  if (!floorCanvas.has(id)) {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'); f.draw(x, S); floorCanvas.set(id, c);
  }
  return floorCanvas.get(id);
}
const floorTex = new Map();
export function floorTexture(id) {
  if (!floorTex.has(id)) {
    const t = new THREE.CanvasTexture(floorCanvasOf(id)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    floorTex.set(id, t);
  }
  return floorTex.get(id);
}
export const WALL_COLORS = ['#ffffff', '#f3efe7', '#e9e4da', '#dfe5e8', '#e6ece4', '#f1e1dc', '#cfd6dc', '#9aa5ad', '#5b6670', '#2f3338', '#c98f6b', '#a8b89a'];
export const ITEM_COLORS = ['#f4f4f2', '#efede8', '#d8c4a8', '#c9a273', '#8a5a3b', '#4a2b1c', '#26262a', '#8d939a', '#9bb0c4', '#3f5466', '#6f8a7d', '#b86b4b', '#d99aa0', '#e6c35c'];
