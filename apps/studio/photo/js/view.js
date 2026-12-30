'use strict';
// 미리보기: WebGL 엔진, 맞춤/확대/이동, 전후 비교, 클리핑, 히스토그램, 스포이드.
let ENG = null;         // 미리보기 엔진 (#pvCanvas)
const V = { zoom: 'fit', scale: 1, x: 0, y: 0, compare: false, split: 0.5, hold: false, clip: false, pick: null, peek: null };
let previewMax = +(localStorage.getItem('epimage-pq') || 2048);
let renderQ = false;

function viewInit() {
  try { ENG = createEngine($('#pvCanvas')); }
  catch (e) { console.error(e); $('#pvMsg').hidden = false; $('#pvMsg').textContent = '이 브라우저는 WebGL 을 쓸 수 없어 미리보기를 못 그려요.'; }
  new ResizeObserver(() => layout()).observe($('#pv'));
  const pv = $('#pv');
  // 휠: 확대/축소 (커서 기준)
  pv.addEventListener('wheel', (e) => {
    if (!IMG) return; e.preventDefault();
    const r = pv.getBoundingClientRect(); const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018));
    zoomAt(curScale() * k, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  // 드래그: 이동 / 비교선 / 스포이드
  pv.addEventListener('pointerdown', (e) => {
    if (!IMG || e.button !== 0) return;
    if (V.pick) { pickAt(e); return; }
    if (maskDown(e)) return;
    const sp = e.target.closest('.pv-split');
    pv.setPointerCapture(e.pointerId);
    const sx = e.clientX, sy = e.clientY, ox = V.x, oy = V.y;
    if (!sp) pv.classList.add('pan');
    let two = false; // a second finger zooms (phone.js); what is left of the touch then does nothing
    const move = (ev) => {
      if (two || (two = stBar.multi())) return;
      if (sp) { const c = $('#pvCanvas').getBoundingClientRect(); V.split = clamp((ev.clientX - c.left) / c.width, 0, 1); draw(); return; }
      if (V.zoom === 'fit') { if (stBar.finger(e)) return; V.scale = curScale(); V.zoom = 'free'; }
      V.x = ox + ev.clientX - sx; V.y = oy + ev.clientY - sy; layout();
    };
    const up = () => { pv.classList.remove('pan'); pv.removeEventListener('pointermove', move); pv.removeEventListener('pointerup', up); pv.removeEventListener('pointercancel', up); };
    pv.addEventListener('pointermove', move); pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up);
  });
  pv.addEventListener('dblclick', (e) => { if (!e.target.closest('.pv-split, [data-mh]') && !mkBrushing() && !MK.pend) toggleZoom(e); });
}
// 화면에서 미리보기 캔버스 1px 이 차지하는 CSS px
const fitScale = () => { const r = $('#pv').getBoundingClientRect(); return ENG && ENG.width ? Math.min((r.width - 24) / ENG.width, (r.height - 24) / ENG.height) : 1; };
const curScale = () => V.zoom === 'fit' ? fitScale() : V.scale;
function zoomAt(s, cx, cy) {
  const old = curScale(); s = clamp(s, fitScale() * 0.25, (IMG ? IMG.w / ENG.width : 1) * 8);
  const L = canvasPos();
  V.x = cx - (cx - L.x) * s / old - (($('#pv').clientWidth - ENG.width * s) / 2);
  V.y = cy - (cy - L.y) * s / old - (($('#pv').clientHeight - ENG.height * s) / 2);
  V.zoom = 'free'; V.scale = s; layout();
}
function toggleZoom(e) {
  if (!IMG || !ENG) return;
  if (V.zoom === 'fit') {
    const r = $('#pv').getBoundingClientRect();
    const cx = e && e.clientX ? e.clientX - r.left : r.width / 2, cy = e && e.clientY ? e.clientY - r.top : r.height / 2;
    zoomAt(IMG.w / ENG.width / (window.devicePixelRatio || 1), cx, cy); // 100% = 원본 픽셀 1:1
  } else { V.zoom = 'fit'; V.x = V.y = 0; layout(); }
}
function canvasPos() {
  const pv = $('#pv'); const s = curScale();
  const w = ENG.width * s, h = ENG.height * s;
  const base = { x: (pv.clientWidth - w) / 2, y: (pv.clientHeight - h) / 2 };
  return V.zoom === 'fit' ? base : { x: base.x + V.x, y: base.y + V.y };
}
function layout() {
  if (!ENG || !ENG.width || !IMG) return;
  const c = $('#pvCanvas'); const s = curScale(); const L = canvasPos();
  c.style.width = ENG.width + 'px'; c.style.height = ENG.height + 'px';
  c.style.transform = `translate(${L.x}px,${L.y}px) scale(${s})`;
  const pct = Math.round(s * ENG.width / IMG.w * (window.devicePixelRatio || 1) * 100);
  $('#pvZoom').textContent = V.zoom === 'fit' ? `Fit · ${pct}%` : `${pct}%`;
  $('#bZoom').textContent = V.zoom === 'fit' ? 'Fit' : `${pct}%`;
  // 비교선 위치
  let sp = $('.pv-split'), lb = $$('.pv-lbl');
  if (V.compare && !V.hold) {
    if (!sp) { $('#pv').insertAdjacentHTML('beforeend', '<div class="pv-split" title="드래그"></div><span class="pv-lbl">전</span><span class="pv-lbl">후</span>'); sp = $('.pv-split'); lb = $$('.pv-lbl'); }
    const x = L.x + ENG.width * s * V.split; sp.style.left = x + 'px';
    lb[0].style.left = Math.max(8, x - 40) + 'px'; lb[1].style.left = (x + 10) + 'px';
  } else { sp?.remove(); lb.forEach((e) => e.remove()); }
  maskLayout();
}
async function viewSetImage() {
  if (!ENG) return;
  const c = scaled(IMG.src, IMG.w, IMG.h, Math.min(previewMax, ENG.maxTex));
  ENG.setImage(c, c.width, c.height);
  V.zoom = 'fit'; V.x = V.y = 0;
  layout(); draw();
}
// 다음 프레임에 한 번만 그린다
function draw() {
  if (renderQ) return; renderQ = true;
  requestAnimationFrame(() => {
    renderQ = false; if (!ENG || !IMG) return;
    const s = V.peek || effective(); if (!filmReady(s.film)) needFilm(s.film); if (!masksReady(s.masks)) loadMasks(s.masks).then(draw);
    const mk = maskView(); ENG.render(s, { split: V.hold ? 1.01 : V.compare ? V.split : null, clip: V.clip, ...mk });
    layout(); if (!mk.overlay) histDraw(); // 빨간 표시는 히스토그램에 넣지 않는다
  });
}
// 필름 색 표를 받은 다음 다시 그린다
function needFilm(id) { loadFilm(id).then(draw, (e) => { console.error(e); toast('필름 색을 불러오지 못했어요. 인터넷 연결을 확인해 주세요'); }); }
let histT = 0;
const histClear = () => { const cv = $('#hist'); cv.width = cv.width; };
function histDraw() {
  const cv = $('#hist'); if (!cv.clientWidth || !ENG || !ENG.width || !IMG) return;
  const now = performance.now(); if (now - histT < 80) { clearTimeout(histDraw.t); histDraw.t = setTimeout(histDraw, 90); return; } histT = now;
  const { r, g, b } = ENG.histogram();
  const W = cv.width = cv.clientWidth * 2, H = cv.height = cv.clientHeight * 2; const x = cv.getContext('2d');
  x.clearRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
  let mx = 1; for (let i = 2; i < 254; i++) mx = Math.max(mx, r[i], g[i], b[i]);
  for (const [a, col] of [[r, 'rgba(230,60,60,.75)'], [g, 'rgba(60,200,80,.75)'], [b, 'rgba(70,110,240,.75)']]) {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i < 256; i++) x.lineTo(i / 255 * W, H - Math.min(1, a[i] / mx) * (H - 4));
    x.lineTo(W, H); x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  // 클리핑 삼각형
  const tot = r.reduce((s, v) => s + v, 0) || 1;
  const lo = (r[0] + g[0] + b[0]) / tot / 3 > 0.002, hi = (r[255] + g[255] + b[255]) / tot / 3 > 0.002;
  x.fillStyle = lo ? '#3b7bff' : '#555'; x.beginPath(); x.moveTo(6, 6); x.lineTo(26, 6); x.lineTo(6, 26); x.fill();
  x.fillStyle = hi ? '#ff3b3b' : '#555'; x.beginPath(); x.moveTo(W - 6, 6); x.lineTo(W - 26, 6); x.lineTo(W - 6, 26); x.fill();
}
// 프로젝트 카드용 썸네일 (보정이 적용된 화면)
function makeThumb() {
  const c = $('#pvCanvas'); if (!c.width) return P.thumb || '';
  const s = 240 / Math.max(c.width, c.height);
  const t = document.createElement('canvas'); t.width = Math.round(c.width * s); t.height = Math.round(c.height * s);
  ENG.render(S, {}); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); draw();
  return t.toDataURL('image/jpeg', 0.72);
}
// 스포이드: 원본 픽셀을 회색으로 만드는 색온도·색조를 찾는다
let pickSrc = null;
function startPick(kind, done) {
  V.pick = { kind, done }; $('#pv').classList.add('pick'); toast('사진에서 회색이어야 할 곳을 누르세요');
}
function stopPick() { V.pick = null; $('#pv').classList.remove('pick'); }
function pickAt(e) {
  const c = $('#pvCanvas').getBoundingClientRect();
  const u = (e.clientX - c.left) / c.width, v = (e.clientY - c.top) / c.height;
  if (u < 0 || v < 0 || u > 1 || v > 1) { stopPick(); return; }
  if (!pickSrc || pickSrc.w !== IMG.w) { pickSrc = scaled(IMG.src, IMG.w, IMG.h, 800); pickSrc.w = IMG.w; }
  const x = pickSrc.getContext('2d'); const px = Math.floor(u * pickSrc.width), py = Math.floor(v * pickSrc.height);
  const d = x.getImageData(clamp(px - 2, 0, pickSrc.width - 5), clamp(py - 2, 0, pickSrc.height - 5), 5, 5).data;
  let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
  const best = neutralWB(r, g, b); const cb = V.pick.done; stopPick(); cb(best);
}
function neutralWB(r, g, b) {
  let best = { temp: 0, tint: 0 }, bd = Infinity;
  for (let t = -100; t <= 100; t += 2) for (let n = -100; n <= 100; n += 2) {
    const [a, bb, c] = wbGains(t, n); const R = r * a, G = g * bb, B = b * c; const m = (R + G + B) / 3 || 1;
    const d = ((R - m) ** 2 + (G - m) ** 2 + (B - m) ** 2) / (m * m);
    if (d < bd) { bd = d; best = { temp: t, tint: n }; }
  }
  return best;
}
