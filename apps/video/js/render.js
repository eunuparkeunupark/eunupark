'use strict';
// EPVIDEO — rendering + playback. Classic scripts share one global scope (loaded in order from index.html).
/* ================= rendering ================= */
const GR = createGrader();
const mctx = document.createElement('canvas').getContext('2d');
const fsOf = (c) => Math.max(1, c.props.size * c.props.scale / 100);
const fontOf = (c) => { const p = c.props; return `${p.italic ? 'italic ' : ''}${p.bold ? 800 : 400} ${fsOf(c)}px '${p.font || 'Asta Sans'}','Asta Sans','Inter',sans-serif`; };
const hexA = (hex, a) => { const n = parseInt(String(hex || '#000').slice(1), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${clamp(a, 0, 1)})`; };
function textMetrics(c) {
  const p = c.props, fs = fsOf(c); mctx.font = fontOf(c); mctx.letterSpacing = (p.spacing || 0) * fs / 100 + 'px';
  const lines = String(c.text || '').split('\n'); const lh = fs * (p.lineH || 125) / 100;
  const ws = lines.map((l) => mctx.measureText(l).width);
  return { fs, lines, lh, ws, w: Math.max(fs * 0.5, ...ws), h: lh * lines.length };
}
function clipBox(c) {
  const p = c.props;
  if (c.kind === 'adjust') return { x: 0, y: 0, w: P.w, h: P.h };
  if (c.kind === 'text') {
    const m = textMetrics(c); const pd = p.box ? m.fs * 0.4 : 0;
    return { x: p.x - m.w / 2 - pd, y: p.y - m.h / 2 - pd * 0.6, w: m.w + pd * 2, h: m.h + pd * 1.2 };
  }
  const m = mediaOf(c); const mw = (m && m.w) || (c.media && c.media.w) || P.w, mh = (m && m.h) || (c.media && c.media.h) || P.h;
  const k = Math.min(P.w / mw, P.h / mh) * p.scale / 100;
  return { x: p.x - mw * k / 2, y: p.y - mh * k / 2, w: mw * k, h: mh * k };
}
function srcOf(c) {
  const m = mediaOf(c);
  if (c.kind === 'image') return m && m.img ? m.img : null;
  if (c.kind === 'video') { const el = mediaEl(c); return el && el.readyState >= 2 ? el : null; }
  return null;
}
const filterOf = (g) => { g = g || {}; const f = []; if (g.bright) f.push(`brightness(${100 + g.bright}%)`); if (g.sat !== undefined && g.sat !== 100) f.push(`saturate(${g.sat}%)`); return f.length ? f.join(' ') : 'none'; };
function xform(ctx, p) {
  const r = (p.rot || 0) * Math.PI / 180, fx = p.flipX ? -1 : 1, fy = p.flipY ? -1 : 1;
  if (r || fx < 0 || fy < 0) { ctx.translate(p.x, p.y); ctx.rotate(r); ctx.scale(fx, fy); ctx.translate(-p.x, -p.y); }
}
// 등장/퇴장 애니메이션: 투명도·크기·이동·글자 수
const easeO = (x) => 1 - Math.pow(1 - x, 3);
const easeBack = (x) => { const k = 1.70158; return 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2); };
function animAt(c, t) {
  const r = { a: 1, sc: 1, dx: 0, dy: 0, chars: Infinity }; const an = c.anim; if (!an) return r;
  const rel = t - c.start;
  const one = (type, x, out) => {
    if (type === 'none' || x >= 1) return; const e = easeO(clamp(x, 0, 1));
    if (type === 'fade') r.a *= e;
    else if (type === 'pop') { r.sc *= out ? e : Math.max(0, easeBack(clamp(x, 0, 1))); r.a *= Math.min(1, x * 3); }
    else if (type === 'zoom') { r.sc *= out ? 1 + (1 - e) * 0.5 : 0.6 + 0.4 * e; r.a *= e; }
    else if (type === 'slideUp') { r.dy += (1 - e) * P.h * 0.08; r.a *= e; }
    else if (type === 'slideDown') { r.dy += (1 - e) * P.h * 0.08; r.a *= e; }
    else if (type === 'slideLeft') { r.dx += (1 - e) * P.w * 0.12 * (out ? -1 : 1); r.a *= e; }
    else if (type === 'typewriter') r.chars = Math.floor(String(c.text || '').length * clamp(x, 0, 1));
  };
  if (an.in && an.in !== 'none') one(an.in, rel / Math.max(0.05, an.inD || 0.5), false);
  if (an.out && an.out !== 'none') one(an.out, (c.dur - rel) / Math.max(0.05, an.outD || 0.5), true);
  return r;
}
function drawText(ctx, c) {
  const p = c.props, m = textMetrics(c); let left = Infinity;
  const L = m.lines.length, b = clipBox(c), pd = p.box ? m.fs * 0.4 : 0;
  ctx.font = fontOf(c); ctx.letterSpacing = (p.spacing || 0) * m.fs / 100 + 'px'; ctx.textBaseline = 'middle';
  const al = p.align || 'center'; ctx.textAlign = al;
  const x = al === 'left' ? b.x + pd : al === 'right' ? b.x + b.w - pd : p.x;
  if (p.box) {
    ctx.fillStyle = hexA(p.boxColor || '#000', (p.boxOpacity ?? 60) / 100);
    ctx.beginPath(); (ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, m.fs * 0.25) : ctx.rect(b.x, b.y, b.w, b.h)); ctx.fill();
  }
  let lines = m.lines;
  if (c._chars !== undefined && c._chars !== Infinity) { left = c._chars; lines = lines.map((l) => { const s = l.slice(0, Math.max(0, left)); left -= l.length + 1; return s; }); }
  const sh = (p.shadow || 0) / 100;
  if (sh > 0) { ctx.shadowColor = hexA(p.shadowColor || '#000', Math.min(1, sh * 1.6)); ctx.shadowBlur = m.fs * (0.08 + 0.35 * sh); ctx.shadowOffsetY = p.shadowColor && p.shadowColor !== '#000000' ? 0 : m.fs * 0.04 * sh; }
  const ys = (i) => p.y + (i - (L - 1) / 2) * m.lh;
  if (p.stroke > 0) {
    ctx.lineJoin = 'round'; ctx.miterLimit = 2; ctx.strokeStyle = p.strokeColor || '#000'; ctx.lineWidth = m.fs * p.stroke / 100 * 2;
    lines.forEach((l, i) => ctx.strokeText(l, x, ys(i)));
    ctx.shadowColor = 'transparent';
  }
  ctx.fillStyle = p.color || '#fff';
  lines.forEach((l, i) => ctx.fillText(l, x, ys(i)));
}
function drawClip(ctx, c, t, s) {
  const p = c.props, an = animAt(c, t);
  ctx.save();
  ctx.globalAlpha = clamp((p.opacity ?? 100) / 100 * fadeK(c, t) * an.a, 0, 1);
  if (an.dx || an.dy) ctx.translate(an.dx, an.dy);
  if (an.sc !== 1) { ctx.translate(p.x, p.y); ctx.scale(an.sc, an.sc); ctx.translate(-p.x, -p.y); }
  xform(ctx, p);
  if (c.kind === 'text') { c._chars = an.chars; drawText(ctx, c); delete c._chars; }
  else {
    let src = srcOf(c);
    if (src) {
      const b = clipBox(c);
      if (needsGrade(c.grade, c.fx)) {
        if (GR.ok) {
          const ow = Math.min(4096, b.w * s * an.sc), oh = Math.min(4096, b.h * s * an.sc);
          const out = GR.render(src, ow, oh, c.grade, c.fx, { time: t - c.start, ppu: Math.round(ow) / b.w });
          if (out) src = out;
        } else ctx.filter = filterOf(c.grade);
      }
      ctx.drawImage(src, b.x, b.y, b.w, b.h);
    }
  }
  ctx.restore();
}
// 조정 레이어: 지금까지 그린 화면 전체에 색보정·효과
let adjTmp = null;
function applyAdjust(ctx, c, t, s) {
  if (!needsGrade(c.grade, c.fx)) return;
  const cv = ctx.canvas; let out = null;
  if (GR.ok) out = GR.render(cv, cv.width, cv.height, c.grade, c.fx, { time: t - c.start, ppu: s });
  else {
    adjTmp = adjTmp || document.createElement('canvas'); adjTmp.width = cv.width; adjTmp.height = cv.height;
    const x = adjTmp.getContext('2d'); x.filter = filterOf(c.grade); x.drawImage(cv, 0, 0); out = adjTmp;
  }
  if (!out) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = clamp((c.props.opacity ?? 100) / 100 * fadeK(c, t), 0, 1);
  ctx.drawImage(out, 0, 0, cv.width, cv.height); ctx.restore();
}

// 전환: 두 클립을 각각 투명 캔버스에 그린 뒤 합성
const layerCv = [document.createElement('canvas'), document.createElement('canvas')];
const smooth = (x) => x * x * (3 - 2 * x);
function hash(n) { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
function composeTrans(ctx, type, A, B, k, W, H, seed = 0) {
  const e = smooth(clamp(k, 0, 1));
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  const dr = (cv, a = 1, x = 0, y = 0, sc = 1) => { ctx.globalAlpha = a; const w = W * sc, h = H * sc; ctx.drawImage(cv, x + (W - w) / 2, y + (H - h) / 2, w, h); };
  switch (type) {
    case 'dipBlack': case 'dipWhite':
      dr(e < 0.5 ? A : B); ctx.globalAlpha = 1 - Math.abs(e - 0.5) * 2; ctx.fillStyle = type === 'dipBlack' ? '#000' : '#fff'; ctx.fillRect(0, 0, W, H); break;
    case 'slide': dr(A); dr(B, 1, W * (1 - e)); break;
    case 'push': dr(A, 1, -W * e); dr(B, 1, W * (1 - e)); break;
    case 'wipe': dr(A); ctx.beginPath(); ctx.rect(0, 0, W * e, H); ctx.clip(); dr(B); break;
    case 'circle': dr(A); ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.hypot(W, H) / 2 * e, 0, Math.PI * 2); ctx.clip(); dr(B); break;
    case 'zoom': dr(A, 1, 0, 0, 1 + e); dr(B, e, 0, 0, 1.5 - 0.5 * e); break;
    case 'blur': { const bl = Math.sin(Math.PI * e) * Math.max(W, H) * 0.012; ctx.filter = `blur(${bl.toFixed(1)}px)`; dr(A); dr(B, e); ctx.filter = 'none'; break; }
    case 'glitch': {
      const base = e < 0.5 ? A : B, amt = Math.sin(Math.PI * e); dr(base);
      const n = 7; for (let i = 0; i < n; i++) {
        const y = hash(seed + i * 3.1) * H, h = H * (0.02 + hash(seed + i) * 0.08), dx = (hash(seed + i * 7.7) - 0.5) * W * 0.18 * amt;
        ctx.globalAlpha = 1; ctx.drawImage(i % 2 ? A : B, 0, y, W, h, dx, y, W, h);
      }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * amt; ctx.drawImage(base, W * 0.012 * amt, 0); ctx.globalCompositeOperation = 'source-over';
      break;
    }
    default: dr(A); dr(B, e);
  }
  ctx.restore();
}
function drawTransition(ctx, tr, v, t, s) {
  const cv = ctx.canvas, W = cv.width, H = cv.height;
  const [A, B] = layerCv.map((l, i) => {
    if (l.width !== W || l.height !== H) { l.width = W; l.height = H; }
    const x = l.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.setTransform(s, 0, 0, s, 0, 0);
    drawClip(x, i ? v.b : v.a, t, s); return l;
  });
  composeTrans(ctx, tr.type, A, B, (t - (v.cut - v.d / 2)) / v.d, W, H, Math.floor(t * 24));
}
function drawScene(ctx, t, s, skip) {
  ctx.setTransform(s, 0, 0, s, 0, 0); ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, P.w, P.h);
  for (let i = P.tracks.length - 1; i >= 0; i--) {
    const tk = P.tracks[i]; if (tk.hide || tk.kind === 'audio') continue;
    const done = new Set();
    for (const tr of P.transitions) {
      const v = transValid(tr); if (!v || v.a.track !== tk.id || v.a.id === skip || v.b.id === skip) continue;
      if (t >= v.cut - v.d / 2 && t < v.cut + v.d / 2) { drawTransition(ctx, tr, v, t, s); done.add(v.a.id); done.add(v.b.id); ctx.setTransform(s, 0, 0, s, 0, 0); }
    }
    for (const c of P.clips) {
      if (c.track !== tk.id || c.kind === 'audio' || c.id === skip || done.has(c.id) || !activeAt(c, t)) continue;
      if (c.kind === 'adjust') applyAdjust(ctx, c, t, s); else drawClip(ctx, c, t, s);
    }
  }
}
let thumbsStale = false;
const pv = $('#pvCanvas'); const pctx = pv.getContext('2d');
let rq = false;
function requestRender() { if (rq) return; rq = true; requestAnimationFrame(() => { rq = false; renderPreview(); }); }
// 선택한 클립의 변형 손잡이 (모서리 = 크기, 위 원 = 회전)
function handleClip() { const c = selClip(); return c && c.kind !== 'audio' && c.kind !== 'adjust' && activeAt(c, T) && !trackOf(c).lock ? c : null; }
function handlePts(c) {
  const b = clipBox(c), p = c.props, r = (p.rot || 0) * Math.PI / 180, fx = p.flipX ? -1 : 1, fy = p.flipY ? -1 : 1;
  const tf = (x, y) => { const dx = (x - p.x) * fx, dy = (y - p.y) * fy; return { x: p.x + dx * Math.cos(r) - dy * Math.sin(r), y: p.y + dx * Math.sin(r) + dy * Math.cos(r) }; };
  const k = P.w / pv.getBoundingClientRect().width || 1; const knob = 26 * k;
  const top = { x: p.x + Math.sin(r) * (b.h / 2 + knob), y: p.y - Math.cos(r) * (b.h / 2 + knob) };
  return { corners: [tf(b.x, b.y), tf(b.x + b.w, b.y), tf(b.x + b.w, b.y + b.h), tf(b.x, b.y + b.h)], top, edgeTop: { x: p.x + Math.sin(r) * b.h / 2, y: p.y - Math.cos(r) * b.h / 2 }, k };
}
function renderPreview() {
  if (!P || !LAY.preview) return;
  const s = pv.width / P.w; drawScene(pctx, T, s);
  pctx.setTransform(s, 0, 0, s, 0, 0); pctx.globalAlpha = 1;
  if (UI.guides) {
    pctx.lineWidth = 1 / s; pctx.strokeStyle = 'rgba(255,255,255,.35)'; pctx.beginPath();
    for (const f of [1 / 3, 2 / 3]) { pctx.moveTo(P.w * f, 0); pctx.lineTo(P.w * f, P.h); pctx.moveTo(0, P.h * f); pctx.lineTo(P.w, P.h * f); }
    pctx.stroke(); pctx.setLineDash([6 / s, 4 / s]); pctx.strokeStyle = 'rgba(255,214,0,.55)';
    pctx.strokeRect(P.w * 0.05, P.h * 0.05, P.w * 0.9, P.h * 0.9); pctx.strokeRect(P.w * 0.1, P.h * 0.1, P.w * 0.8, P.h * 0.8); pctx.setLineDash([]);
  }
  pctx.lineWidth = 2 / s; pctx.setLineDash([8 / s, 5 / s]); pctx.strokeStyle = '#6aa1d8';
  for (const c of selClips()) {
    if (c.kind === 'audio' || c.kind === 'adjust' || !activeAt(c, T)) continue;
    const b = clipBox(c); pctx.save(); xform(pctx, c.props); pctx.strokeRect(b.x, b.y, b.w, b.h); pctx.restore();
  }
  pctx.setLineDash([]);
  const hc = !playing && handleClip();
  if (hc) {
    const h = handlePts(hc), r = 5 * h.k;
    pctx.fillStyle = '#fff'; pctx.strokeStyle = '#3d85c6'; pctx.lineWidth = 1.5 * h.k;
    pctx.beginPath(); pctx.moveTo(h.edgeTop.x, h.edgeTop.y); pctx.lineTo(h.top.x, h.top.y); pctx.stroke();
    for (const q of h.corners) { pctx.fillRect(q.x - r, q.y - r, r * 2, r * 2); pctx.strokeRect(q.x - r, q.y - r, r * 2, r * 2); }
    pctx.beginPath(); pctx.arc(h.top.x, h.top.y, r * 1.1, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
  }
  if (thumbsStale && !playing) refreshThumbs();
  if (ppTab === 'color' && LAY.props && UI.page !== 'export') drawHisto();
}
function fitPreview() {
  if (!P || !LAY.preview) return;
  const r = $('#pv').getBoundingClientRect(); const padd = 4;
  const k = Math.min((r.width - padd * 2) / P.w, (r.height - padd * 2) / P.h);
  if (!(k > 0)) return;
  const cw = Math.max(10, Math.floor(P.w * k)), ch = Math.max(10, Math.floor(P.h * k));
  pv.style.width = cw + 'px'; pv.style.height = ch + 'px';
  pv.style.borderRadius = Math.min(22, cw * 0.05, ch * 0.05) + 'px';
  const dpr = devicePixelRatio || 1; const w = Math.max(16, Math.min(P.w, Math.round(cw * dpr * (UI.pq || 1))));
  if (pv.width !== w) { pv.width = w; pv.height = Math.max(1, Math.round(w * P.h / P.w)); }
  requestRender();
}
document.fonts && document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { if (P) requestRender(); });

/* ================= playback ================= */
// rate: J/K/L 셔틀 (−8 … 8). 1 = 보통 재생
let t0 = 0, p0 = 0, rate = 1;
function setPlayIcon() { const b = $('#bPlay'); b.innerHTML = playing ? IC.pause : IC.play; b.title = playing ? 'Pause (Space)' : 'Play (Space)'; }
function play(r = 1) {
  const d = duration(); if (!P || d <= 0) return;
  if (r > 0 && T >= d - 0.02) T = 0;
  if (r < 0 && T <= 0.02) return;
  rate = r; playing = true; p0 = T; t0 = performance.now(); setPlayIcon(); syncPlaying(T, false, rate); requestAnimationFrame(tick);
}
function stop() { if (!playing) return; playing = false; rate = 1; setPlayIcon(); syncPaused(); requestRender(); }
function togglePlay() { playing ? stop() : play(); }
function tick() {
  if (!playing || !P) return;
  const d = duration(); T = p0 + (performance.now() - t0) / 1000 * rate;
  if (T >= d) { T = d; placePlayhead(); stop(); return; }
  if (T <= 0) { T = 0; placePlayhead(); stop(); return; }
  syncPlaying(T, false, rate); renderPreview(); placePlayhead(true);
  requestAnimationFrame(tick);
}
function setT(t) { T = clamp(t, 0, Math.max(duration(), 0)); if (ppTab !== 'basic') thumbsStale = true; if (playing) { p0 = T; t0 = performance.now(); syncPlaying(T, false, rate); } else syncPaused(); placePlayhead(); requestRender(); }
function placePlayhead(follow) {
  const x = HW + T * pps; $('#tlPh').style.left = x + 'px';
  $('#edTime').textContent = `${fmtT(T)} / ${fmt(duration())}`;
  if (follow && LAY.timeline) { const sc = $('#tlScroll'); if (x > sc.scrollLeft + sc.clientWidth - 40 || x < sc.scrollLeft + HW) sc.scrollLeft = x - HW - 20; }
}
