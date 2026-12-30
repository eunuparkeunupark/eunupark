// House — 2D 도면 편집 캔버스. 화면 = 세계(cm) × s + (ox, oy).
import { sub, add, mul, dot, cross, dist, norm, perp, key, rnd, segDist, inPoly, interiorPoint, fmtM, fmtA, clamp, uid } from './util.js';
import { wallGeo, addWall, addRectWalls, movePoints, wallPoints, roomPoints, tidy, syncRooms, opensOf, openPos, clampOpen, wallAt, wallById, wlen, roomArea, splitWall } from './plan.js';
import { ITEMS, OPENINGS, floorCanvasOf, FLOORS, restZ, ridersOf } from './catalog.js';
import { topView } from './thumbs.js';
import { toast } from './util.js';

const BLUE = '#007AE6';
export function createView2D(cv, app) {
  let x = cv.getContext('2d');
  const V = { s: 0.8, ox: 0, oy: 0, w: 0, h: 0, dpr: 1 };
  let G = new Map(); // 벽 모양 캐시
  let hover = null, drag = null, draw = null, cursor = null, spaceDown = false;
  const pointers = new Map(); let pinch = null;
  const toS = (q) => [q[0] * V.s + V.ox, q[1] * V.s + V.oy];
  const toW = (px, py) => [(px - V.ox) / V.s, (py - V.oy) / V.s];
  const evW = (e) => { const r = cv.getBoundingClientRect(); return toW(e.clientX - r.left, e.clientY - r.top); };
  const evS = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function size() {
    const r = cv.getBoundingClientRect(); V.dpr = Math.min(2, devicePixelRatio || 1);
    const first = !V.w; if (!first && r.width) { V.ox += (r.width - V.w) / 2; V.oy += (r.height - V.h) / 2; } // 패널이 열고 닫혀도 도면 가운데 그대로
    V.w = r.width; V.h = r.height;
    cv.width = Math.round(r.width * V.dpr); cv.height = Math.round(r.height * V.dpr);
    if (first) fit(); render();
  }
  new ResizeObserver(size).observe(cv);

  function bounds(p) {
    const pts = p.walls.flatMap((w) => [w.a, w.b]).concat(p.items.flatMap((i) => [[i.x - i.w / 2, i.y - i.d / 2], [i.x + i.w / 2, i.y + i.d / 2]]));
    if (!pts.length) return null;
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  function fit() {
    if (!V.w) return; const b = bounds(app.plan);
    if (!b) { V.s = 0.8; V.ox = V.w / 2 - 250 * V.s; V.oy = V.h / 2 - 200 * V.s; render(); return; }
    const pad = Math.min(110, Math.max(44, Math.min(V.w, V.h) * 0.16)), bw = Math.max(100, b[2] - b[0]), bh = Math.max(100, b[3] - b[1]);
    V.s = clamp(Math.min((V.w - pad * 2) / bw, (V.h - pad * 2) / bh), 0.08, 4);
    V.ox = V.w / 2 - (b[0] + b[2]) / 2 * V.s; V.oy = V.h / 2 - (b[1] + b[3]) / 2 * V.s; render();
  }
  function zoomAt(px, py, k) { const w = toW(px, py); V.s = clamp(V.s * k, 0.05, 6); V.ox = px - w[0] * V.s; V.oy = py - w[1] * V.s; render(); }

  /* ---------- 그리기 ---------- */
  let raf = 0;
  function render() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); app.zoomed?.(); }); }
  const pat = new Map();
  function floorPattern(id) {
    if (!pat.has(id)) pat.set(id, x.createPattern(floorCanvasOf(id, 512), 'repeat'));
    const p = pat.get(id), f = FLOORS[id] || FLOORS.oak, k = (f.cm * V.s) / 512;
    p.setTransform(new DOMMatrix([k, 0, 0, k, V.ox, V.oy])); return p;
  }
  function poly(pts, close = true) { x.beginPath(); pts.forEach((q, i) => { const s = toS(q); i ? x.lineTo(s[0], s[1]) : x.moveTo(s[0], s[1]); }); if (close) x.closePath(); }
  function grid() {
    const steps = [10, 50, 100, 500, 1000]; let st = steps.find((s) => s * V.s >= 18) || 1000;
    const big = st * 5;
    const [wx0, wy0] = toW(0, 0), [wx1, wy1] = toW(V.w, V.h);
    for (const [step, col] of [[st, '#f0f0f0'], [big, '#e6e6e6']]) {
      x.strokeStyle = col; x.lineWidth = 1; x.beginPath();
      for (let gx = Math.floor(wx0 / step) * step; gx <= wx1; gx += step) { const sx = Math.round(gx * V.s + V.ox) + 0.5; x.moveTo(sx, 0); x.lineTo(sx, V.h); }
      for (let gy = Math.floor(wy0 / step) * step; gy <= wy1; gy += step) { const sy = Math.round(gy * V.s + V.oy) + 0.5; x.moveTo(0, sy); x.lineTo(V.w, sy); }
      x.stroke();
    }
  }
  function label(text, sx, sy, size, opt = {}) {
    x.font = `${opt.w || 700} ${size}px Inter, "Asta Sans", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    if (opt.outline !== false) { x.lineJoin = 'round'; x.lineWidth = Math.max(2, size / 8.5); x.strokeStyle = opt.stroke || '#000'; x.strokeText(text, sx, sy); }
    x.fillStyle = opt.fill || '#fff'; x.fillText(text, sx, sy);
  }
  function itemShape(it, fn) {
    const c = toS([it.x, it.y]); x.save(); x.translate(c[0], c[1]); x.rotate(it.r * Math.PI / 180); fn(it.w * V.s, it.d * V.s); x.restore();
  }
  const isSel = (k, id) => app.sel && app.sel.kind === k && app.sel.id === id;
  const isHov = (k, id) => hover && hover.kind === k && hover.id === id;

  function paint() {
    const p = app.plan; G = wallGeo(p);
    x.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    x.fillStyle = '#f5f5f5'; x.fillRect(0, 0, V.w, V.h);
    if (app.gridOn !== false) grid();
    // 방 바닥
    for (const r of p.rooms) { poly(r.pts); x.fillStyle = floorPattern(r.floor); x.fill(); }
    // 따라 그리기 그림(도면 사진)
    const bg = app.bg; if (bg && !bg.off && bg.img?.complete && bg.img.naturalWidth && !V.noBg) {
      const a = toS([bg.x, bg.y]), w = bg.w * V.s, h = w * bg.img.naturalHeight / bg.img.naturalWidth;
      x.save(); x.globalAlpha = bg.op ?? 0.5; x.drawImage(bg.img, a[0], a[1], w, h); x.restore();
      if (app.bgMove) { x.save(); x.strokeStyle = BLUE; x.lineWidth = 2; x.setLineDash([6, 4]); x.strokeRect(a[0], a[1], w, h); x.restore(); }
    }
    // 가구(바닥에 닿는 것 먼저)
    const items = p.items.slice().sort((a, b) => (a.z || 0) - (b.z || 0) || (a.h - b.h));
    for (const it of items) {
      const img = topView(it);
      itemShape(it, (w, d) => {
        if (it.mx) { x.save(); x.scale(-1, 1); }
        if (img) x.drawImage(img, -w / 2, -d / 2, w, d); else { x.fillStyle = '#ddd'; x.fillRect(-w / 2, -d / 2, w, d); }
        if (it.mx) x.restore();
        if (isHov('item', it.id) && !isSel('item', it.id)) { x.strokeStyle = 'rgba(0,122,230,.55)'; x.lineWidth = 1.5; x.strokeRect(-w / 2, -d / 2, w, d); }
      });
    }
    // 벽
    for (const [id, g] of G) {
      poly(g.poly); x.fillStyle = isSel('wall', id) ? BLUE : isHov('wall', id) ? '#2b4f73' : '#111';
      if (isSel('wall', id)) { x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 4; x.shadowOffsetX = 2; x.shadowOffsetY = 4; x.fill(); x.restore(); } else x.fill();
    }
    // 문·창
    for (const o of p.opens) drawOpen(o, isSel('open', o.id) ? BLUE : isHov('open', o.id) ? '#4a7fb0' : '#333');
    // 방 이름 + 선택 테두리
    for (const r of p.rooms) {
      if (isSel('room', r.id)) { x.save(); poly(r.pts); x.clip(); poly(r.pts); x.strokeStyle = BLUE; x.lineWidth = 12; x.stroke(); x.restore(); }
      else if (isHov('room', r.id) && !drag) { x.save(); poly(r.pts); x.clip(); poly(r.pts); x.strokeStyle = 'rgba(0,122,230,.4)'; x.lineWidth = 6; x.stroke(); x.restore(); }
    }
    for (const r of p.rooms) {
      const c = toS(r.lc || (r.lc = interiorPoint(r.pts))); const fs = clamp(V.s * 26, 11, 34);
      if (r.name && app.namesOn !== false) label(r.name, c[0], c[1] - fs * 0.35, fs);
      if (app.dimsOn !== false) label(fmtA(roomArea(r)), c[0], c[1] + fs * (app.namesOn !== false ? 0.75 : 0), Math.max(11, fs * 0.52), { w: 600, fill: '#111', stroke: 'rgba(255,255,255,.92)' });
    }
    // 벽 길이
    if (app.dimsOn !== false && V.s > 0.25) for (const [id, g] of G) if (!isSel('wall', id)) wallDim(g, false);
    // 치수선
    for (const d of p.dims || []) dimLine(d, isSel('dim', d.id) ? BLUE : isHov('dim', d.id) ? '#4a7fb0' : '#111');
    // 선택된 것
    const sel = app.sel;
    if (sel?.kind === 'wall' && G.get(sel.id)) {
      const g = G.get(sel.id); wallDim(g, true);
      for (const q of [g.w.a, g.w.b]) handleDot(toS(q));
    }
    if (sel?.kind === 'item') { const it = p.items.find((i) => i.id === sel.id); if (it) itemHandles(it); }
    if (sel?.kind === 'dim') { const d = (p.dims || []).find((i) => i.id === sel.id); if (d) for (const q of [d.a, d.b]) handleDot(toS(q), 6); }
    if (app.calib) { const c = app.calib; for (const q of c.pts) handleDot(toS(q), 5); if (c.pts.length === 1 && cursor) { const a = toS(c.pts[0]), b = toS(cursor); x.save(); x.strokeStyle = '#e5484d'; x.lineWidth = 2; x.setLineDash([6, 4]); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); x.restore(); } }
    // 그리는 중
    if (draw) paintDraw();
    // 놓기 미리보기
    if (app.placing && cursor && !drag) paintGhost();
    if (app.snapAt) { const s = toS(app.snapAt); x.strokeStyle = BLUE; x.lineWidth = 2; x.beginPath(); x.arc(s[0], s[1], 7, 0, Math.PI * 2); x.stroke(); }
  }
  function handleDot(s, r = 7) { x.beginPath(); x.arc(s[0], s[1], r, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = BLUE; x.lineWidth = 2.5; x.stroke(); }
  function wallDim(g, big) {
    const L = g.L; if (L < 20) return;
    // 바깥쪽(방이 없는 쪽)에 표시: 왼쪽 법선 쪽 점이 방 안이면 오른쪽에
    const mid = mul(add(g.w.a, g.w.b), 0.5);
    let side = 1; const probe = add(mid, mul(g.n, g.hl + 12));
    if (app.plan.rooms.some((r) => inPoly(probe, r.pts))) side = -1;
    const off = (side > 0 ? g.hl : g.hr) + (big ? 46 / V.s : 14 / V.s);
    const a = add(g.w.a, mul(g.n, side * off)), b = add(g.w.b, mul(g.n, side * off));
    const sa = toS(a), sb = toS(b), sm = toS(mul(add(a, b), 0.5));
    let ang = Math.atan2(sb[1] - sa[1], sb[0] - sa[0]); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
    if (big) {
      x.save(); x.strokeStyle = '#111'; x.lineWidth = 4; x.lineCap = 'round'; x.setLineDash([0.1, 14]);
      x.beginPath(); x.moveTo(sa[0], sa[1]); x.lineTo(sb[0], sb[1]); x.stroke(); x.restore();
      x.save(); x.translate(sm[0], sm[1]); x.rotate(ang);
      const t = fmtM(L), fs = 30; x.font = `400 ${fs}px Inter, system-ui, sans-serif`; const tw = x.measureText(t).width;
      x.fillStyle = '#f5f5f5'; x.fillRect(-tw / 2 - 10, -fs * 0.7, tw + 20, fs * 1.4);
      x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 1); x.restore();
    } else {
      if (dist(sa, sb) < 46) return;
      x.save(); x.translate(sm[0], sm[1]); x.rotate(ang); x.font = '600 11px Inter, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#8a8d93'; x.fillText(fmtM(L), 0, 0); x.restore();
    }
  }
  function drawOpen(o, col, ghostWall) {
    const pos = openPos(app.plan, o, G); if (!pos) return;
    const g = pos.g, d = g.d, n = g.n, c = pos.c, hw = o.w / 2;
    const t = g.w.t; const A = add(c, mul(d, -hw)), B = add(c, mul(d, hw));
    const L1 = add(A, mul(n, t / 2 + 0.5)), L2 = add(B, mul(n, t / 2 + 0.5)), R1 = sub(A, mul(n, t / 2 + 0.5)), R2 = sub(B, mul(n, t / 2 + 0.5));
    poly([L1, L2, R2, R1]); x.fillStyle = '#fff'; x.fill();
    x.strokeStyle = col; x.lineWidth = 1.6; x.lineCap = 'butt';
    const line = (p1, p2) => { const a = toS(p1), b = toS(p2); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); };
    // 문설주
    line(L1, R1); line(L2, R2);
    if (o.kind === 'window') {
      line(add(A, mul(n, t / 6)), add(B, mul(n, t / 6))); line(sub(A, mul(n, t / 6)), sub(B, mul(n, t / 6)));
      x.lineWidth = 1; line(L1, L2); line(R1, R2);
    } else if (leafOf(o) === 'slide') {
      x.lineWidth = 2.4; line(add(A, mul(n, t / 7)), add(c, mul(d, 8)).map((v, i) => v + n[i] * t / 7)); line(sub(B, mul(n, t / 7)), sub(add(c, mul(d, -8)), mul(n, t / 7)));
    } else if (leafOf(o) === 'barn') {
      const sw = o.flip ? -1 : 1, hs = o.hinge ? 1 : -1, off = mul(n, sw * (t / 2 + 6)); x.lineWidth = 3; line(add(sub(c, mul(d, hw + 4)), off), add(add(c, mul(d, hw + 4)), off)); x.lineWidth = 1; x.setLineDash([4, 3]); line(add(add(c, mul(d, hs * hw)), off), add(add(c, mul(d, hs * (hw + o.w))), off)); x.setLineDash([]);
    } else if (leafOf(o) === 'up') {
      x.lineWidth = 2.4; line(A, B); x.lineWidth = 1; x.setLineDash([5, 4]); const e = mul(n, (o.flip ? -1 : 1) * Math.min(o.h, 200)); line(A, add(A, e)); line(B, add(B, e)); line(add(A, e), add(B, e)); x.setLineDash([]);
    } else if (leafOf(o) === 'fold') {
      const f = mul(n, (o.flip ? -1 : 1) * (t / 2 + hw * 0.42)), q = hw / 4; x.lineWidth = 2; for (const [P, e] of [[A, 1], [B, -1]]) { const m1 = add(add(P, mul(d, e * q)), f), m2 = add(P, mul(d, e * q * 2)); line(P, m1); line(m1, m2); }
    } else if (leafOf(o) !== 'none') {
      const sw = o.flip ? -1 : 1, face = sw > 0 ? t / 2 : -t / 2;
      const leaves = leafOf(o) === 'double' ? [[A, hw, 1], [B, hw, -1]] : [[o.hinge ? B : A, o.w, o.hinge ? -1 : 1]];
      for (const [hp, lw, dirSign] of leaves) {
        const piv = add(hp, mul(n, face)); const tip = add(piv, mul(n, sw * lw)); const end = add(piv, mul(d, dirSign * lw));
        x.lineWidth = 2.2; line(piv, tip);
        const sp = toS(piv); const a0 = Math.atan2(toS(tip)[1] - sp[1], toS(tip)[0] - sp[0]), a1 = Math.atan2(toS(end)[1] - sp[1], toS(end)[0] - sp[0]);
        let da = a1 - a0; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        x.lineWidth = 1; x.setLineDash([4, 3]); x.beginPath(); x.arc(sp[0], sp[1], lw * V.s, a0, a1, da < 0); x.stroke(); x.setLineDash([]);
      }
    }
    if (isSel('open', o.id)) { poly([L1, L2, R2, R1]); x.strokeStyle = BLUE; x.lineWidth = 2.5; x.stroke(); }
  }
  function dimLine(d, col) {
    const a = toS(d.a), b = toS(d.b), L = dist(a, b); if (L < 2) return;
    const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-u[1], u[0]];
    x.save(); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 1.5;
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]);
    for (const q of [a, b]) { x.moveTo(q[0] - n[0] * 7, q[1] - n[1] * 7); x.lineTo(q[0] + n[0] * 7, q[1] + n[1] * 7); x.moveTo(q[0] - (u[0] + n[0]) * 4, q[1] - (u[1] + n[1]) * 4); x.lineTo(q[0] + (u[0] + n[0]) * 4, q[1] + (u[1] + n[1]) * 4); }
    x.stroke();
    let ang = Math.atan2(u[1], u[0]); if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], t = fmtM(dist(d.a, d.b));
    x.translate(m[0], m[1]); x.rotate(ang); x.font = '600 13px Inter, system-ui, sans-serif'; const tw = x.measureText(t).width;
    x.fillStyle = '#f5f5f5'; x.fillRect(-tw / 2 - 5, -9, tw + 10, 18); x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 1);
    x.restore();
  }
  function itemHandles(it) {
    if (it.lock) { // 잠근 가구: 테두리와 자물쇠만
      itemShape(it, (w, d) => { x.strokeStyle = BLUE; x.lineWidth = 2; x.setLineDash([5, 4]); x.strokeRect(-w / 2, -d / 2, w, d); x.setLineDash([]); });
      const c = toS([it.x, it.y]); x.save(); x.fillStyle = '#fff'; x.strokeStyle = BLUE; x.lineWidth = 1.6; x.beginPath(); x.arc(c[0], c[1], 13, 0, Math.PI * 2); x.fill(); x.stroke();
      x.strokeRect(c[0] - 5, c[1] - 1, 10, 7); x.beginPath(); x.arc(c[0], c[1] - 2, 3.4, Math.PI, 0); x.stroke(); x.restore(); return;
    }
    itemShape(it, (w, d) => {
      x.strokeStyle = BLUE; x.lineWidth = 2; x.strokeRect(-w / 2, -d / 2, w, d);
      x.beginPath(); x.moveTo(0, -d / 2); x.lineTo(0, -d / 2 - 26); x.stroke();
      for (const [hx, hy] of [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]) { x.fillStyle = '#fff'; x.fillRect(hx - 5, hy - 5, 10, 10); x.strokeRect(hx - 5, hy - 5, 10, 10); }
      x.beginPath(); x.arc(0, -d / 2 - 32, 7, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill(); x.stroke();
      x.beginPath(); x.arc(0, -d / 2 - 32, 3.2, -Math.PI * 0.9, Math.PI * 0.45); x.lineWidth = 1.4; x.stroke();
    });
    const c = toS([it.x, it.y]);
    label(`${it.w} × ${it.d}`, c[0], c[1] + Math.max(it.w, it.d) * V.s / 2 + 22, 11, { w: 600, fill: BLUE, stroke: 'rgba(255,255,255,.95)' });
  }
  function paintDraw() {
    if (draw.kind === 'rect' && draw.b) {
      const [a, b] = [draw.a, draw.b]; const pts = [a, [b[0], a[1]], b, [a[0], b[1]]];
      poly(pts); x.fillStyle = 'rgba(0,122,230,.08)'; x.fill(); x.strokeStyle = '#111'; x.lineWidth = Math.max(3, app.plan.def.t * V.s); x.stroke();
      const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
      const top = toS([(a[0] + b[0]) / 2, Math.min(a[1], b[1])]), side = toS([Math.max(a[0], b[0]), (a[1] + b[1]) / 2]);
      label(fmtM(w), top[0], top[1] - 22, 15, { fill: '#000', outline: false, w: 600 }); label(fmtM(h), side[0] + 34, side[1], 15, { fill: '#000', outline: false, w: 600 });
    }
    if (draw.kind === 'wall') {
      const pts = draw.pts.concat(draw.b ? [draw.b] : []);
      if (pts.length > 1) { poly(pts, false); x.strokeStyle = '#111'; x.lineWidth = Math.max(3, app.plan.def.t * V.s); x.lineJoin = 'miter'; x.stroke(); }
      for (const q of draw.pts) handleDot(toS(q), 5);
      if (draw.b) { const a = draw.pts[draw.pts.length - 1]; const m = toS(mul(add(a, draw.b), 0.5)); label(fmtM(dist(a, draw.b)), m[0], m[1] - 20, 14, { fill: '#000', outline: false, w: 600 }); }
    }
    if (draw.kind === 'dim' && draw.b) { dimLine({ a: draw.a, b: draw.b }, BLUE);
    }
  }
  function paintGhost() {
    const pl = app.placing;
    if (pl.kind === 'item') {
      const it = ghostItem(); const img = topView(it);
      x.globalAlpha = 0.65; itemShape(it, (w, d) => { if (img) x.drawImage(img, -w / 2, -d / 2, w, d); x.strokeStyle = BLUE; x.lineWidth = 1.5; x.setLineDash([5, 4]); x.strokeRect(-w / 2, -d / 2, w, d); x.setLineDash([]); }); x.globalAlpha = 1;
    } else {
      const o = ghostOpen();
      if (o) { const keepOpens = app.plan.opens; app.plan.opens = [...keepOpens, o]; x.globalAlpha = 0.75; drawOpen(o, BLUE); x.globalAlpha = 1; app.plan.opens = keepOpens; }
      else { const s = toS(cursor); x.fillStyle = 'rgba(0,122,230,.15)'; x.strokeStyle = BLUE; x.lineWidth = 1.5; x.setLineDash([4, 3]); x.fillRect(s[0] - 20, s[1] - 8, 40, 16); x.strokeRect(s[0] - 20, s[1] - 8, 40, 16); x.setLineDash([]); }
    }
  }

  /* ---------- 맞추기(스냅) ---------- */
  function snapPt(q, e, skip = new Set()) {
    app.snapAt = null;
    if (e && e.altKey) return rnd(q);
    let best = null, bd = 12 / V.s;
    for (const w of app.plan.walls) for (const v of [w.a, w.b]) { if (skip.has(key(v))) continue; const d = dist(q, v); if (d < bd) { bd = d; best = v; } }
    if (best) { app.snapAt = best; return best.slice(); }
    const st = app.snap === false ? 1 : 5; return [Math.round(q[0] / st) * st, Math.round(q[1] / st) * st];
  }
  function snapDir(a, b, e) {
    const d = sub(b, a), L = Math.hypot(d[0], d[1]); if (L < 1) return b;
    let ang = Math.atan2(d[1], d[0]); const step = e && e.shiftKey ? Math.PI / 12 : Math.PI / 4;
    const snapped = Math.round(ang / step) * step;
    if (e && e.shiftKey || Math.abs(snapped - ang) < 0.09) ang = snapped; else return b;
    const st = app.snap === false ? 1 : 5; const Ls = Math.round(L / st) * st;
    return rnd([a[0] + Math.cos(ang) * Ls, a[1] + Math.sin(ang) * Ls]);
  }

  function leafOf(o) { return OPENINGS[o.type]?.leaf || 'swing'; }
  // 작은 물건은 그 자리의 가구 윗면에 올라앉는다
  const rest = (it) => { if (ITEMS[it.type]?.on) it.z = restZ(it, app.plan.items); };

  /* ---------- 고르기 ---------- */
  function hitAt(q) {
    const p = app.plan, tol = 6 / V.s;
    const items = p.items.slice().sort((a, b) => (b.z || 0) - (a.z || 0) || (b.h - a.h));
    // 작은 가구가 큰 가구(러그 등) 위에 있으면 작은 것 먼저
    items.sort((a, b) => (a.type.startsWith('rug') ? 1 : 0) - (b.type.startsWith('rug') ? 1 : 0));
    for (const o of p.opens) { const pos = openPos(p, o, G); if (!pos) continue; const lq = sub(q, pos.c); if (Math.abs(dot(lq, pos.g.d)) < o.w / 2 && Math.abs(dot(lq, pos.g.n)) < pos.g.w.t / 2 + tol) return { kind: 'open', id: o.id }; }
    for (const d of p.dims || []) if (segDist(q, d.a, d.b).d < 7 / V.s) return { kind: 'dim', id: d.id };
    for (const it of items) { const l = local(it, q); if (Math.abs(l[0]) <= it.w / 2 + tol && Math.abs(l[1]) <= it.d / 2 + tol) return { kind: 'item', id: it.id }; }
    for (const [id, g] of G) if (inPoly(q, g.poly) || segDist(q, g.w.a, g.w.b).d < g.w.t / 2 + tol) return { kind: 'wall', id };
    for (const r of p.rooms) if (inPoly(q, r.pts)) return { kind: 'room', id: r.id };
    return null;
  }
  const local = (it, q) => { const a = -it.r * Math.PI / 180, d = sub(q, [it.x, it.y]); return [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)]; };
  const world = (it, l) => { const a = it.r * Math.PI / 180; return [it.x + l[0] * Math.cos(a) - l[1] * Math.sin(a), it.y + l[0] * Math.sin(a) + l[1] * Math.cos(a)]; };
  function handleAt(s) {
    const sel = app.sel; if (!sel) return null; const p = app.plan;
    if (sel.kind === 'wall') { const w = wallById(p, sel.id); if (w) for (const e of ['a', 'b']) if (dist(toS(w[e]), s) < 11) return { h: 'end', e, w }; }
    if (sel.kind === 'dim') { const d = (p.dims || []).find((i) => i.id === sel.id); if (d) for (const e of ['a', 'b']) if (dist(toS(d[e]), s) < 10) return { h: 'dimend', e, d }; }
    if (sel.kind === 'item') {
      const it = p.items.find((i) => i.id === sel.id); if (!it || it.lock) return null;
      const rot = toS(world(it, [0, -it.d / 2 - 32 / V.s])); if (dist(rot, s) < 11) return { h: 'rot', it };
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (dist(toS(world(it, [sx * it.w / 2, sy * it.d / 2])), s) < 9) return { h: 'size', it, sx, sy };
    }
    return null;
  }

  /* ---------- 놓기 ---------- */
  function ghostItem() {
    const def = ITEMS[app.placing.type]; const q = cursor || [0, 0];
    const it = { id: 'ghost', type: def.id, x: Math.round(q[0] * 2) / 2, y: Math.round(q[1] * 2) / 2, r: app.placing.r || 0, w: def.w, d: def.d, h: def.h, z: def.z, c: def.c };
    rest(it); hug(it); rest(it); return it;
  }
  // 붙이기: 가구 둘레(돌린 모양 그대로)가 벽 면이나 다른 가구 옆면에서 몇 cm(화면 8px, 4~10cm) 안이면 딱 붙인다.
  // 처음 붙은 면과 거의 수직인 면도 가까우면 같이 붙여 방 모서리·가구 사이에 꼭 맞추고,
  // 다른 가구에 붙었으면 그 가구의 앞·뒤(또는 옆) 끝선과도 맞춘다. Alt 를 누르면 안 붙음.
  const H5 = (v) => Math.round(v * 2) / 2;
  const snapTh = () => Math.max(4, Math.min(10, 8 / V.s));
  const axes = (o) => { const a = o.r * Math.PI / 180; return [[Math.cos(a), Math.sin(a)], [-Math.sin(a), Math.cos(a)]]; };
  const zr = (o) => [o.z || 0, (o.z || 0) + (o.h || 0)];
  const flat0 = (o) => /^rug|mat$/.test(o.type);
  function faceHits(it) {
    const [ax, ay] = axes(it), TH = snapTh();
    const ext = (u) => it.w / 2 * Math.abs(dot(u, ax)) + it.d / 2 * Math.abs(dot(u, ay));
    const c = [it.x, it.y], out = [];
    for (const [, g] of G) {
      const side = Math.sign(cross(g.d, sub(c, g.w.a))) || 1;
      const face = side > 0 ? g.hl : g.hr, nn = mul(g.n, side), rng = side > 0 ? g.left : g.right;
      const along = dot(sub(c, g.w.a), g.d), ea = ext(g.d);
      if (along + ea < Math.min(...rng) + 1 || along - ea > Math.max(...rng) - 1) continue; // 이 벽 면 앞에 있지 않음
      const gap = dot(sub(c, g.w.a), nn) - face - ext(nn);
      if (gap > -ext(nn) - face && gap < TH) out.push({ g, nn, gap }); // 벽을 파고든 것도 밀어냄
    }
    if (flat0(it)) return out.sort((p, q) => Math.abs(p.gap) - Math.abs(q.gap));
    const [z0, z1] = zr(it);
    for (const o of app.plan.items) {
      if (o.id === it.id || flat0(o)) continue;
      const [o0, o1] = zr(o); if (Math.min(z1, o1) - Math.max(z0, o0) < 1) continue; // 높이가 겹치지 않으면(벽장 아래 조리대 등) 안 붙음
      const [bx, by] = axes(o);
      if (Math.abs(dot(ax, bx)) > 0.035 && Math.abs(dot(ax, bx)) < 0.9994) continue; // 나란하지 않으면 안 붙음
      const d = sub(c, [o.x, o.y]);
      for (const [u, h, t, ht] of [[bx, o.w / 2, by, o.d / 2], [mul(bx, -1), o.w / 2, by, o.d / 2], [by, o.d / 2, bx, o.w / 2], [mul(by, -1), o.d / 2, bx, o.w / 2]]) {
        const along = dot(d, t), et = ext(t);
        if (Math.abs(along) > ht + et - 1) continue; // 옆으로 비껴 있음
        const gap = dot(d, u) - h - ext(u);
        if (gap > -Math.min(ext(u), h) && gap < TH) out.push({ o, nn: u, gap, t, ht, along, et });
      }
    }
    return out.sort((p, q) => Math.abs(p.gap) - Math.abs(q.gap));
  }
  function hug(it, e) {
    if (e && e.altKey) return;
    let hits = faceHits(it); if (!hits.length) return;
    const A = hits[0];
    // 벽: 앞(+y 로컬)이 벽 반대쪽을 보도록(거의 그쪽일 때만, 놓을 때는 늘)
    if (A.g) {
      const ang = Math.atan2(A.nn[1], A.nn[0]) * 180 / Math.PI - 90; const r = ((Math.round(ang) % 360) + 360) % 360;
      const diff = Math.abs(((it.r - r) % 360 + 540) % 360 - 180);
      if (diff < 30 || app.placing) { it.r = r; hits = faceHits(it); if (!hits.length) return; }
    }
    const a = hits.find((h) => (A.g ? h.g === A.g : h.o === A.o && dot(h.nn, A.nn) > 0.99)) || hits[0];
    it.x -= a.nn[0] * a.gap; it.y -= a.nn[1] * a.gap;
    const B = faceHits(it).find((h) => (h.g ? h.g !== a.g : h.o !== a.o) && Math.abs(dot(h.nn, a.nn)) < 0.2);
    if (B) { it.x -= B.nn[0] * B.gap; it.y -= B.nn[1] * B.gap; }
    else if (a.o) {
      // 붙은 가구와 끝선 맞추기(양 끝·가운데 중 가까운 것)
      const TH = snapTh(), d = dot(sub([it.x, it.y], [a.o.x, a.o.y]), a.t), et = a.et, ht = a.ht;
      let best = null;
      for (const want of [ht - et, -ht + et, 0]) { const m = want - d; if (Math.abs(m) < TH && (!best || Math.abs(m) < Math.abs(best))) best = m; }
      if (best != null) { it.x += a.t[0] * best; it.y += a.t[1] * best; }
    }
    it.x = H5(it.x); it.y = H5(it.y);
  }
  function ghostOpen() {
    const def = OPENINGS[app.placing.type]; if (!cursor) return null;
    const hit = wallAt(app.plan, cursor, 30 / V.s); if (!hit) return null;
    const o = { id: 'ghost', wall: hit.w.id, kind: def.kind, type: def.id, at: hit.t, w: def.w, h: def.h, s: def.s, flip: false, hinge: false, c: def.c };
    const side = Math.sign(cross(sub(hit.w.b, hit.w.a), sub(cursor, hit.w.a))); o.flip = side < 0;
    clampOpen(app.plan, o); return o;
  }

  /* ---------- 입력 ---------- */
  function placeNow(e) {
    const p = app.plan;
    if (app.placing.kind === 'item') { const it = { ...ghostItem(), id: uid() }; p.items.push(it); app.commit('Add ' + ITEMS[it.type].name); if (!e.shiftKey) app.place(null); app.select({ kind: 'item', id: it.id }); }
    else { const o = ghostOpen(); if (o) { o.id = uid(); p.opens.push(o); app.commit('Add ' + OPENINGS[o.type].name); if (!e.shiftKey) app.place(null); app.select({ kind: 'open', id: o.id }); } else toast('Drop doors and windows on a wall'); }
    render();
  }
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId); pointers.set(e.pointerId, evS(e));
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: dist(a, b), m: mul(add(a, b), 0.5), s: V.s, ox: V.ox, oy: V.oy }; drag = null; draw = draw && draw.kind === 'rect' ? null : draw; return; }
    const q = evW(e), s = evS(e); cursor = q;
    if (e.button === 1 || e.button === 2 || spaceDown) { drag = { kind: 'pan', s, ox: V.ox, oy: V.oy }; return; }
    const p = app.plan;
    if (app.placing) { placeNow(e); return; }
    if (app.calib) { app.calib.pts.push(q); if (app.calib.pts.length === 2) { const c = app.calib; app.calib = null; c.done(c.pts[0], c.pts[1]); } render(); return; }
    if (app.bgMove && app.bg) { drag = { kind: 'bg', q0: q, x0: app.bg.x, y0: app.bg.y }; return; }
    if (app.tool === 'look') { drag = { kind: 'pan', s, ox: V.ox, oy: V.oy }; cv.style.cursor = 'grabbing'; return; } // 둘러보기: 아무것도 고르거나 옮기지 않는다
    if (app.tool === 'dim' && !handleAt(s)) { const hit = hitAt(q); if (hit?.kind === 'dim') { app.select(hit); drag = null; return; } draw = { kind: 'dim', a: snapPt(q, e), b: null, q0: q }; return; }
    if (app.tool === 'wall') {
      const sp = draw && draw.kind === 'wall' && draw.pts.length ? snapDir(draw.pts[draw.pts.length - 1], snapPt(q, e), e) : snapPt(q, e);
      if (!draw) draw = { kind: 'wall', pts: [sp], b: null };
      else {
        const last = draw.pts[draw.pts.length - 1];
        if (dist(last, sp) > 5) { addWall(p, last, sp); draw.pts.push(sp); draw.added = true; }
        if (dist(sp, draw.pts[0]) < 1 && draw.pts.length > 2 || (e.detail >= 2)) finishWall();
      }
      render(); return;
    }
    const h = handleAt(s);
    if (h) {
      if (h.h === 'end') drag = { kind: 'end', w: h.w, e: h.e, from: h.w[h.e].slice() };
      if (h.h === 'dimend') drag = { kind: 'dimend', d: h.d, e: h.e };
      if (h.h === 'rot') drag = { kind: 'rot', it: h.it };
      if (h.h === 'size') drag = { kind: 'size', it: h.it, sx: h.sx, sy: h.sy, fix: world(h.it, [-h.sx * h.it.w / 2, -h.sy * h.it.d / 2]) };
      drag.q0 = q; return;
    }
    const hit = hitAt(q);
    if (app.tool === 'room' && (!hit || hit.kind === 'room' || hit.kind === 'wall')) { draw = { kind: 'rect', a: snapPt(q, e), b: null, q0: q, hit }; return; }
    if (!hit) { app.select(null); drag = { kind: 'pan', s, ox: V.ox, oy: V.oy }; return; }
    if (!isSel(hit.kind, hit.id)) app.select(hit);
    if (hit.kind === 'item') { const it = p.items.find((i) => i.id === hit.id); drag = it.lock ? { kind: 'pan', s, ox: V.ox, oy: V.oy } : { kind: 'item', it, off: sub([it.x, it.y], q), q0: q, ride: ridersOf(it, p.items) }; }
    if (hit.kind === 'dim') { const d = p.dims.find((i) => i.id === hit.id); drag = { kind: 'dimmove', d, a0: d.a.slice(), b0: d.b.slice(), q0: q }; }
    if (hit.kind === 'open') drag = { kind: 'open', o: p.opens.find((o) => o.id === hit.id), q0: q };
    if (hit.kind === 'wall') { const w = wallById(p, hit.id); drag = { kind: 'wall', w, pts: wallPoints(p, w).map((v) => v.slice()), q0: q, moved: [0, 0] }; }
    if (hit.kind === 'room') { const r = p.rooms.find((x) => x.id === hit.id); drag = { kind: 'room', r, pts: roomPoints(p, r).map((v) => v.slice()), q0: q, moved: [0, 0] }; }
    render();
  });
  cv.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, evS(e));
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()]; const m = mul(add(a, b), 0.5); const k = dist(a, b) / pinch.d;
      const w = [(pinch.m[0] - pinch.ox) / pinch.s, (pinch.m[1] - pinch.oy) / pinch.s];
      V.s = clamp(pinch.s * k, 0.05, 6); V.ox = m[0] - w[0] * V.s; V.oy = m[1] - w[1] * V.s; render(); return;
    }
    const q = evW(e), s = evS(e); cursor = q; const p = app.plan;
    if (draw) {
      if (draw.kind === 'rect' && (draw.b || dist(q, draw.q0) * V.s > 6)) draw.b = snapPt(q, e);
      if (draw.kind === 'wall') draw.b = snapDir(draw.pts[draw.pts.length - 1], snapPt(q, e), e);
      if (draw.kind === 'dim' && (draw.b || dist(q, draw.q0) * V.s > 4)) draw.b = snapDir(draw.a, snapPt(q, e), e);
      render(); return;
    }
    if (!drag) {
      if (app.placing || app.calib) { render(); return; }
      if (app.tool === 'look') { cv.style.cursor = 'grab'; if (hover) { hover = null; render(); } return; }
      const h = handleAt(s); const hit = h ? null : hitAt(q);
      const nh = hit && (hit.kind !== 'room' || app.tool !== 'room') ? hit : null;
      if (JSON.stringify(nh) !== JSON.stringify(hover)) { hover = nh; render(); }
      cv.style.cursor = h ? (h.h === 'rot' ? 'grab' : 'pointer') : app.tool === 'wall' || app.tool === 'room' && !hit?.kind?.match(/item|wall|open/) ? 'crosshair' : hit ? (hit.kind === 'wall' ? 'move' : 'move') : 'default';
      if (app.tool === 'wall') render();
      return;
    }
    if (drag.kind === 'pan') { V.ox = drag.ox + s[0] - drag.s[0]; V.oy = drag.oy + s[1] - drag.s[1]; render(); return; }
    drag.moving = drag.moving || dist(q, drag.q0) * V.s > 3; if (!drag.moving) return;
    if (drag.kind === 'item') { const it = drag.it, b = [it.x, it.y]; const t = add(q, drag.off); it.x = H5(t[0]); it.y = H5(t[1]); rest(it); hug(it, e); rest(it); const m = sub([it.x, it.y], b); for (const o of drag.ride) { o.x += m[0]; o.y += m[1]; } }
    if (drag.kind === 'bg') { app.bg.x = Math.round(drag.x0 + q[0] - drag.q0[0]); app.bg.y = Math.round(drag.y0 + q[1] - drag.q0[1]); render(); return; }
    if (drag.kind === 'dimend') { const o = drag.d[drag.e === 'a' ? 'b' : 'a']; drag.d[drag.e] = snapDir(o, snapPt(q, e), e); }
    if (drag.kind === 'dimmove') { const mv = sub(q, drag.q0); drag.d.a = add(drag.a0, mv).map(H5); drag.d.b = add(drag.b0, mv).map(H5); }
    if (drag.kind === 'rot') { const it = drag.it; let a = Math.atan2(q[1] - it.y, q[0] - it.x) * 180 / Math.PI + 90; a = e.shiftKey ? a : Math.round(a / 15) * 15; it.r = ((Math.round(a) % 360) + 360) % 360; }
    if (drag.kind === 'size') {
      const it = drag.it; const a = -it.r * Math.PI / 180, dd = sub(q, drag.fix); const l = [dd[0] * Math.cos(a) - dd[1] * Math.sin(a), dd[0] * Math.sin(a) + dd[1] * Math.cos(a)];
      it.w = Math.max(10, H5(Math.abs(l[0]))); it.d = Math.max(10, H5(Math.abs(l[1])));
      const c = add(drag.fix, (() => { const ra = it.r * Math.PI / 180, lx = drag.sx * it.w / 2, ly = drag.sy * it.d / 2; return [lx * Math.cos(ra) - ly * Math.sin(ra), lx * Math.sin(ra) + ly * Math.cos(ra)]; })());
      it.x = Math.round(c[0]); it.y = Math.round(c[1]);
    }
    if (drag.kind === 'open') {
      const hit = wallAt(p, q, 40 / V.s); if (hit) { drag.o.wall = hit.w.id; drag.o.at = hit.t; clampOpen(p, drag.o); }
    }
    if (drag.kind === 'end') {
      const skip = new Set([key(drag.w[drag.e])]); const other = drag.w[drag.e === 'a' ? 'b' : 'a'];
      const np = snapDir(other, snapPt(q, e, skip), e); const cur = drag.w[drag.e].slice();
      movePoints(p, [cur], sub(np, cur)); syncRooms(p);
    }
    if (drag.kind === 'wall' || drag.kind === 'room') {
      let mv = sub(q, drag.q0);
      if (drag.kind === 'wall') { const n = perp(norm(sub(drag.w.b, drag.w.a))); mv = mul(n, dot(mv, n)); }
      const st = e.altKey || app.snap === false ? 1 : 5; mv = [Math.round(mv[0] / st) * st, Math.round(mv[1] / st) * st];
      const delta = sub(mv, drag.moved); if (delta[0] || delta[1]) {
        movePoints(p, drag.pts.map((v) => add(v, drag.moved)), delta); drag.moved = mv; syncRooms(p); p.rooms.forEach((r) => delete r.lc);
      }
    }
    app.live(); render();
  });
  const up = (e) => {
    pointers.delete(e.pointerId); if (pinch) { if (pointers.size < 2) pinch = null; return; }
    if (draw && draw.kind === 'dim') {
      const p = app.plan;
      if (draw.b && dist(draw.a, draw.b) > 4) { const d = { id: uid(), a: draw.a.map(H5), b: draw.b.map(H5) }; (p.dims ||= []).push(d); app.commit('Add measurement'); app.select({ kind: 'dim', id: d.id }); }
      draw = null; app.snapAt = null; render(); return;
    }
    if (draw && draw.kind === 'rect') {
      const p = app.plan;
      if (draw.b && Math.abs(draw.b[0] - draw.a[0]) >= 40 && Math.abs(draw.b[1] - draw.a[1]) >= 40) {
        addRectWalls(p, draw.a[0], draw.a[1], draw.b[0], draw.b[1]); tidy(p);
        const c = [(draw.a[0] + draw.b[0]) / 2, (draw.a[1] + draw.b[1]) / 2];
        const r = p.rooms.find((r) => inPoly(c, r.pts)); app.commit('Add room'); if (r) app.select({ kind: 'room', id: r.id });
      } else if (!draw.b) { app.select(draw.hit); }
      draw = null; app.snapAt = null; render(); return;
    }
    if (!drag) return;
    const d = drag; drag = null; app.snapAt = null; if (app.tool === 'look') cv.style.cursor = 'grab';
    if (d.kind === 'bg') { app.bgMoved?.(); render(); return; }
    if (d.moving && d.kind !== 'pan') {
      if (d.kind === 'end' || d.kind === 'wall' || d.kind === 'room') tidy(app.plan);
      app.plan.rooms.forEach((r) => delete r.lc);
      app.commit({ item: 'Move', rot: 'Rotate', size: 'Resize', open: 'Move', end: 'Edit wall', wall: 'Move wall', room: 'Move room', dimend: 'Edit measurement', dimmove: 'Move measurement' }[d.kind]);
    }
    render();
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { if (!drag && !draw) { cursor = null; if (hover) { hover = null; } render(); } });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  cv.addEventListener('wheel', (e) => {
    e.preventDefault(); const s = evS(e);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 40 && !e.deltaX) zoomAt(s[0], s[1], Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)));
    else { V.ox -= e.deltaX; V.oy -= e.deltaY; render(); }
  }, { passive: false });
  cv.addEventListener('dblclick', (e) => {
    if (app.tool === 'wall' || app.tool === 'look' || app.placing) return;
    const q = evW(e); const hit = hitAt(q);
    if (hit?.kind === 'wall') { const w = wallById(app.plan, hit.id); const r = segDist(q, w.a, w.b); const pt = add(w.a, mul(sub(w.b, w.a), r.t)); if (splitWall(app.plan, w, rnd(pt))) { tidy(app.plan); app.commit('Split wall'); } }
  });
  function finishWall() { if (draw && draw.kind === 'wall') { const added = draw.added; draw = null; tidy(app.plan); if (added) app.commit('Add wall'); } render(); }
  addEventListener('keydown', (e) => { if (e.code === 'Space' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { spaceDown = true; } });
  addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });

  return {
    V, render, fit, zoomAt: (k) => zoomAt(V.w / 2, V.h / 2, k),
    cancel() { if (draw && draw.kind === 'wall') finishWall(); draw = null; drag = null; render(); },
    finishWall,
    busy: () => !!(draw || drag),
    cursorW: () => cursor,
    planBounds: () => bounds(app.plan),
    fitBg() { // 그림 전체가 보이게
      const bg = app.bg; if (!bg?.img?.naturalWidth) return; const h = bg.w * bg.img.naturalHeight / bg.img.naturalWidth;
      const k = Math.min((V.w - 80) / bg.w, (V.h - 80) / h); V.s = clamp(k, 0.05, 6); V.ox = V.w / 2 - (bg.x + bg.w / 2) * V.s; V.oy = V.h / 2 - (bg.y + h / 2) * V.s; render();
    },
    dropAt(cx, cy, e) { const r = cv.getBoundingClientRect(); cursor = toW(cx - r.left, cy - r.top); if (app.placing) placeNow(e || {}); },
    hoverAt(cx, cy) { const r = cv.getBoundingClientRect(); cursor = toW(cx - r.left, cy - r.top); render(); },
    // 내보내기·썸네일: 도면 전체를 다른 캔버스에 그린다
    snapshot(px = 2000, thumbMode = false) {
      const b = bounds(app.plan) || [0, 0, 400, 300]; const pad = thumbMode ? 40 : 90;
      const bw = b[2] - b[0] + pad * 2, bh = b[3] - b[1] + pad * 2; const k = px / Math.max(bw, bh);
      const old = { ...V }, sel = app.sel, hv = hover, pl = app.placing, grid0 = app.gridOn, dims0 = app.dimsOn, keep = x;
      const c = document.createElement('canvas'); c.width = Math.round(bw * k); c.height = Math.round(bh * k);
      Object.assign(V, { s: k, ox: (-b[0] + pad) * k, oy: (-b[1] + pad) * k, w: c.width, h: c.height, dpr: 1 });
      app.sel = null; hover = null; app.placing = null; app.gridOn = false; V.noBg = true; if (thumbMode) app.dimsOn = false;
      x = c.getContext('2d'); pat.clear();
      try { paint(); } finally { x = keep; pat.clear(); Object.assign(V, old); V.noBg = false; app.sel = sel; hover = hv; app.placing = pl; app.gridOn = grid0; app.dimsOn = dims0; render(); }
      return c;
    },
  };
}
