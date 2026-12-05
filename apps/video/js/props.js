'use strict';
// EPVIDEO — properties panel (기본 / 색보정 / 프리셋 / VST / 전환). Classic scripts share one global scope (loaded in order from index.html).
/* ================= properties panel ================= */
let ppTab = 'basic', curveCh = 'm';
const CHEV = SVG('<path d="M6 9l6 6 6-6"/>', ' style="stroke-width:2.2"');
const gv = (c, k) => (c.grade && c.grade[k] !== undefined && c.grade[k] !== null ? c.grade[k] : DEFAULT_GRADE[k]);
function getV(c, k) {
  if (k === 'text') return c.text; if (k === 'start') return c.start; if (k === 'dur') return c.dur;
  if (k === 'speed' || k === 'fadeIn' || k === 'fadeOut' || k === 'reverse') return c[k];
  const [a, b, d] = k.split('.');
  if (a === 'p') return c.props[b];
  if (a === 'g') return gv(c, b);
  if (a === 'a') return c.anim ? c.anim[b] : undefined;
  if (a === 'fx') { const f = c.fx && c.fx[+b]; return f ? f[d] : undefined; }
}
function setV(c, k, v) {
  if (k === 'text') { c.text = v; return; }
  if (k === 'start') { c.start = Math.max(0, v); return; }
  if (k === 'dur') { c.dur = clamp(v, 0.1, maxDurOf(c)); c.fadeIn = Math.min(c.fadeIn, c.dur); c.fadeOut = Math.min(c.fadeOut, c.dur - c.fadeIn); return; }
  if (k === 'speed') { const old = c.speed || 1; c.speed = clamp(v, 0.1, 10); c.dur = clamp(c.dur * old / c.speed, 0.1, maxDurOf(c)); return; }
  if (k === 'fadeIn') { c.fadeIn = clamp(v, 0, c.dur - c.fadeOut); return; }
  if (k === 'fadeOut') { c.fadeOut = clamp(v, 0, c.dur - c.fadeIn); return; }
  const [a, b, d] = k.split('.');
  if (a === 'p') c.props[b] = v;
  else if (a === 'a') { c.anim = c.anim || { in: 'none', out: 'none', inD: 0.5, outD: 0.5 }; c.anim[b] = v; }
  else if (a === 'g') { c.grade = c.grade || {}; c.grade[b] = v; if (b !== 'mix') delete c.grade._p; }
  else if (a === 'fx') { const f = c.fx && c.fx[+b]; if (f) f[d] = v; }
}
const fmtV = (v) => typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(+v.toFixed(2))) : '';
const slider = (k, label, v, min, max, def, step = 1) => `<div class="pp-row"><label title="${label}">${label}</label><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" data-def="${def}" aria-label="${label}"><output data-o="${k}">${fmtV(v)}</output></div>`;
const colorAmt = (label, ck, cv, ak, av, min, max, def) => `<div class="pp-row"><label>${label}</label><div class="pp-wc"><input type="color" data-k="${ck}" value="${esc(cv)}" aria-label="${label} 색"><input type="range" data-k="${ak}" min="${min}" max="${max}" step="1" value="${av}" data-def="${def}" aria-label="${label}"></div><output data-o="${ak}">${fmtV(av)}</output></div>`;
const selectRow = (k, label, v, opts) => `<div class="pp-row"><label>${label}</label><select class="pp-sel" data-k="${k}" aria-label="${label}">${opts.map(([val, l]) => `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><span></span></div>`;
const isOpen = (id) => UI.open.includes(id);
const sec = (id, label, body, mod) => `<div class="pp-sec${isOpen(id) ? ' open' : ''}"><button class="pp-sh" data-sec="${id}" aria-expanded="${isOpen(id)}">${CHEV}<span>${label}</span>${mod ? '<i></i>' : ''}</button>${mod ? `<button class="pp-rs" data-reset="${id}" title="초기화" aria-label="${label} 초기화">${IC.refresh}</button>` : ''}</div><div class="pp-sb">${body}</div>`;

function transformBody(c) {
  const p = c.props; let h = '';
  if (c.kind !== 'adjust') {
    h += `<div class="pp-row"><label>위치</label><div class="pp-xy"><span class="pp-pill">X<input type="number" data-k="p.x" value="${Math.round(p.x)}" aria-label="X"></span><span class="pp-pill">Y<input type="number" data-k="p.y" value="${Math.round(p.y)}" aria-label="Y"></span></div><span></span></div>`;
    h += slider('p.scale', '크기', p.scale, 5, 400, 100);
    h += slider('p.rot', '회전', p.rot || 0, -180, 180, 0);
    h += `<div class="pp-row"><label>반전</label><div class="pp-flip"><button data-act="flipX" class="${p.flipX ? 'on' : ''}" aria-pressed="${!!p.flipX}">좌우</button><button data-act="flipY" class="${p.flipY ? 'on' : ''}" aria-pressed="${!!p.flipY}">상하</button></div><span></span></div>`;
  }
  h += slider('p.opacity', '투명', p.opacity ?? 100, 0, 100, 100);
  return h;
}
function transformMod(c) {
  const p = c.props, d = defaultProps(c.kind);
  return ['x', 'y', 'scale', 'rot', 'flipX', 'flipY', 'opacity'].some((k) => k in d && (p[k] ?? d[k]) !== d[k]);
}
function styleBody(c) {
  const p = c.props; const fonts = FONTS.includes(p.font) ? FONTS : [p.font, ...FONTS];
  let h = selectRow('p.font', '글꼴', p.font, fonts.map((f) => [f, f]));
  h += slider('p.size', '글자', p.size, 8, Math.max(400, Math.round(P.h / 2)), Math.round(P.h * 0.06));
  h += `<div class="pp-row"><label>색</label><div class="pp-flip"><input type="color" data-k="p.color" value="${esc(p.color)}" aria-label="색"><button data-act="bold" class="${p.bold ? 'on' : ''}" aria-pressed="${!!p.bold}"><b>B</b></button><button data-act="italic" class="${p.italic ? 'on' : ''}" aria-pressed="${!!p.italic}"><i>I</i></button></div><span></span></div>`;
  h += `<div class="pp-row"><label>정렬</label><div class="pp-flip">${[['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']].map(([v, l]) => `<button data-align="${v}" class="${(p.align || 'center') === v ? 'on' : ''}" aria-pressed="${(p.align || 'center') === v}">${l}</button>`).join('')}</div><span></span></div>`;
  h += colorAmt('외곽선', 'p.strokeColor', p.strokeColor || '#000000', 'p.stroke', p.stroke || 0, 0, 30, 0);
  h += colorAmt('그림자', 'p.shadowColor', p.shadowColor || '#000000', 'p.shadow', p.shadow || 0, 0, 100, 35);
  h += `<label class="pp-check"><input type="checkbox" data-k="p.box"${p.box ? ' checked' : ''}> 배경 상자</label>`;
  if (p.box) h += colorAmt('상자', 'p.boxColor', p.boxColor || '#000000', 'p.boxOpacity', p.boxOpacity ?? 60, 0, 100, 60);
  h += slider('p.lineH', '줄 간격', p.lineH || 125, 80, 250, 125) + slider('p.spacing', '자간', p.spacing || 0, -10, 50, 0);
  return h;
}
function timingBody(c) {
  let h = '';
  if (timed(c)) {
    h += `<div class="pp-row"><label>속도</label><div class="pp-flip pp-speeds">${[0.25, 0.5, 1, 1.5, 2, 4].map((v) => `<button data-speed="${v}" class="${Math.abs(c.speed - v) < 1e-3 ? 'on' : ''}">${v}×</button>`).join('')}</div><span></span></div>`;
    h += slider('speed', '배속', c.speed, 0.1, 10, 1, 0.05);
    h += `<div class="pp-row"><label>역재생</label><div class="pp-flip"><button data-act="reverse" class="${c.reverse ? 'on' : ''}" aria-pressed="${!!c.reverse}">${c.reverse ? '켜짐' : '꺼짐'}</button></div><span></span></div>`;
  }
  const fmax = Math.max(0.1, Math.min(10, +c.dur.toFixed(1)));
  h += slider('fadeIn', '페이드 인', c.fadeIn, 0, fmax, 0, 0.1) + slider('fadeOut', '페이드 아웃', c.fadeOut, 0, fmax, 0, 0.1);
  return h;
}
const timingMod = (c) => c.speed !== 1 || c.reverse || c.fadeIn > 0 || c.fadeOut > 0;
function animBody(c) {
  const a = c.anim || {}; const ins = c.kind === 'text' ? ANIM_IN : ANIM_IN.filter((x) => x[0] !== 'typewriter');
  return selectRow('a.in', '등장', a.in || 'none', ins) + slider('a.inD', '길이', a.inD ?? 0.5, 0.1, 3, 0.5, 0.1) + selectRow('a.out', '퇴장', a.out || 'none', ANIM_OUT) + slider('a.outD', '길이', a.outD ?? 0.5, 0.1, 3, 0.5, 0.1);
}
const animMod = (c) => !!c.anim && (c.anim.in !== 'none' || c.anim.out !== 'none');
function gradeBody(c, s) {
  return s.rows.map((r) => {
    if (r === 'curves') return `<div class="pp-curve"><div class="pp-ctabs">${[['m', 'RGB'], ['r', 'R'], ['g', 'G'], ['b', 'B']].map(([k, l]) => `<button data-curve="${k}" class="c-${k}${curveCh === k ? ' on' : ''}">${l}</button>`).join('')}</div><canvas id="ppCurve" width="240" height="240" aria-label="커브"></canvas></div>`;
    if (Array.isArray(r)) { const [k, l, mn, mx] = r; return slider('g.' + k, l, gv(c, k), mn, mx, DEFAULT_GRADE[k]); }
    return colorAmt(r.label, 'g.' + r.color, gv(c, r.color), 'g.' + r.amt, gv(c, r.amt), 0, 100, 0);
  }).join('');
}
const secMod = (c, id) => SECTION_KEYS[id].some((k) => k === 'curves' ? !curvesIdentity(c.grade && c.grade.curves) : /C$/.test(k) ? false : gv(c, k) !== DEFAULT_GRADE[k]);

function basicHTML(c) {
  const p = c.props; let h = '';
  const m = mediaOf(c); const missing = c.media && (!m || m.missing);
  if (missing) h += `<p class="pp-warn">${esc(c.media.name)} isn’t in this browser.</p><div class="pp-actions" style="margin:0 0 16px"><button data-act="relink">파일 다시 연결</button></div>`;
  if (trackOf(c).lock) h += `<p class="pp-note">잠긴 트랙</p>`;
  if (c.kind === 'text') h += `<div style="margin:0 0 12px"><textarea class="pp-in" data-k="text" rows="2" aria-label="텍스트">${esc(c.text)}</textarea></div>`;
  if (c.kind !== 'audio') h += sec('transform', '변형', transformBody(c), transformMod(c));
  if (c.kind === 'text') h += sec('style', '텍스트 스타일', styleBody(c), false);
  h += sec('timing', timed(c) ? '속도 · 페이드' : '페이드', timingBody(c), timingMod(c));
  if (c.kind !== 'audio' && c.kind !== 'adjust') h += sec('anim', '애니메이션', animBody(c), animMod(c));
  if (c.kind === 'video' || c.kind === 'audio') h += `<div class="pp-sep"></div>` + slider('p.volume', '볼륨', p.volume ?? 100, 0, 100, 100);
  h += `<div class="pp-sep"></div><div class="pp-row"><label>시작</label><input class="pp-num" type="number" step="0.1" min="0" data-k="start" value="${c.start.toFixed(2)}" aria-label="시작"><span></span></div><div class="pp-row"><label>길이</label><input class="pp-num" type="number" step="0.1" min="0.1" data-k="dur" value="${c.dur.toFixed(2)}" aria-label="길이"><span></span></div>`;
  h += `<div class="pp-actions"><button data-act="split">분할</button><button data-act="dup">복제</button>${c.kind === 'video' && c.media ? '<button data-act="detach">오디오 분리</button>' : ''}<button data-act="del" class="del">삭제</button></div>`;
  return h;
}
function colorHTML(c) {
  let h = `<canvas id="ppHisto" width="240" height="84" aria-label="히스토그램"></canvas>`;
  for (const s of GRADE_SECTIONS) h += sec(s.id, s.label, gradeBody(c, s), secMod(c, s.id));
  return h;
}
const TW = 160, TH = 90;
const thumbBtn = (attr, th, label, on) => `<button class="pp-look${on ? ' on' : ''}" ${attr} aria-pressed="${on}" title="${esc(label)}"><canvas width="${TW}" height="${TH}" data-th="${th}"></canvas><span>${esc(label)}</span></button>`;
function presetHTML(c) {
  const cur = c.grade && c.grade._p;
  return slider('g.mix', '강도', gv(c, 'mix'), 0, 100, 100) + `<div class="pp-looks">${LOOKS.map((l) => thumbBtn(`data-look="${l.id}"`, 'look:' + l.id, l.label, cur ? cur === l.id : (l.id === 'original' && gradeIsDefault(c.grade)))).join('')}</div>`;
}
function vstHTML(c) {
  let h = '';
  (c.fx || []).forEach((f, i) => {
    const d = EFFECTS[EFFECT_INDEX[f.type]]; if (!d) return;
    h += `<div class="pp-fx"><div class="pp-fxh"><span>${esc(d.label)}</span><button data-fxdel="${i}" title="끄기" aria-label="${esc(d.label)} 끄기">${IC.x}</button></div>`;
    h += slider(`fx.${i}.amount`, '강도', f.amount, 0, 100, d.amount);
    for (const [k, l, mn, mx, def] of d.p) h += slider(`fx.${i}.${k}`, l, f[k] ?? def, mn, mx, def);
    for (const [k, l, def] of d.colors || []) h += `<div class="pp-row"><label>${l}</label><input type="color" data-k="fx.${i}.${k}" value="${esc(f[k] || def)}" aria-label="${l}"><span></span></div>`;
    h += '</div>';
  });
  return h + `<div class="pp-looks">${EFFECTS.map((d) => thumbBtn(`data-fxadd="${d.id}"`, 'fx:' + d.id, d.label, (c.fx || []).some((f) => f.type === d.id))).join('')}</div>`;
}
function transHTMLProps(tr) {
  const v = transValid(tr); const d = v ? v.d : tr.dur; const mx = v ? Math.max(0.2, +Math.min(3, v.a.dur, v.b.dur).toFixed(1)) : 3;
  return `<p class="pp-title">전환</p><p class="pp-note">${esc((TRANSITIONS.find((x) => x[0] === tr.type) || [, ''])[1])} · ${d.toFixed(1)}s</p>` + slider('tr.dur', '길이', +d.toFixed(2), 0.1, mx, 0.6, 0.1) +
    `<div class="pp-looks">${TRANSITIONS.map(([id, l]) => thumbBtn(`data-trtype="${id}"`, 'tr:' + id, l, tr.type === id)).join('')}</div><div class="pp-actions"><button data-act="trdel" class="del">전환 삭제</button></div>`;
}
const PP_TABS = [['basic', '기본'], ['color', '색보정'], ['preset', '프리셋'], ['vst', 'VST']];
function renderProps() {
  const box = $('#props'); if (!P || !LAY.props || UI.page === 'export') return;
  if (box.contains(document.activeElement) && document.activeElement.matches('input[type=range],textarea,input[type=number],input[type=text],input[type=color]') && pending) return;
  const tr = TRSEL && P.transitions.find((x) => x.id === TRSEL);
  if (tr) {
    const st = box.dataset.for === 'tr' + tr.id ? box.scrollTop : 0;
    box.innerHTML = transHTMLProps(tr); box.scrollTop = st; box.dataset.for = 'tr' + tr.id;
    $$('#props canvas[data-th]').forEach(paintAssetThumb); return;
  }
  TRSEL = null;
  const c = selClip();
  if (!c) {
    box.innerHTML = `<p class="pp-title">${esc(P.name)}</p><div class="pp-meta">${P.w}×${P.h} · ${P.fps}fps<br>${fmt(duration())} · ${P.clips.length} clips${P.markers.length ? ` · ${P.markers.length} markers` : ''}</div>`;
    box.dataset.for = ''; return;
  }
  const vis = VISUAL(c); const tab = vis ? ppTab : 'basic';
  let h = `<div class="pp-tabs" role="tablist">${PP_TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}"${k !== 'basic' && !vis ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
  if (SELS.size > 1) h += `<p class="pp-note">${SELS.size}개 선택${tab === 'preset' || tab === 'vst' ? ' · 모두에 적용' : ''}</p>`;
  h += tab === 'basic' ? basicHTML(c) : tab === 'color' ? colorHTML(c) : tab === 'preset' ? presetHTML(c) : vstHTML(c);
  const st = box.dataset.for === c.id + tab ? box.scrollTop : 0;
  box.innerHTML = h; box.scrollTop = st; box.dataset.for = c.id + tab;
  if (tab === 'color') { drawCurve(); histoAt = 0; drawHisto(); }
  else if (tab !== 'basic') { thumbsStale = true; requestRender(); if (!LAY.preview) requestAnimationFrame(refreshThumbs); }
}
// 히스토그램 (색보정 탭): 미리보기 화면에서 RGB 분포
let histoAt = 0; const histoCv = document.createElement('canvas');
function drawHisto() {
  const cv = $('#ppHisto'); if (!cv || !cv.offsetParent || !LAY.preview) return;
  const now = performance.now(); if (playing && now - histoAt < 150) return; histoAt = now;
  const w = 128, h = Math.max(1, Math.round(w * pv.height / pv.width)); histoCv.width = w; histoCv.height = h;
  const hx = histoCv.getContext('2d', { willReadFrequently: true }); hx.drawImage(pv, 0, 0, w, h);
  let d; try { d = hx.getImageData(0, 0, w, h).data; } catch { return; }
  const N = 64, bins = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let i = 0; i < d.length; i += 4) for (let ch = 0; ch < 3; ch++) bins[ch][d[i + ch] >> 2]++;
  let mx = 1; for (const b of bins) for (let i = 1; i < N - 1; i++) mx = Math.max(mx, b[i]);
  const x = cv.getContext('2d'), W = cv.width, H = cv.height;
  x.globalCompositeOperation = 'source-over'; x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
  ['rgba(255,70,70,.85)', 'rgba(60,220,90,.85)', 'rgba(70,120,255,.9)'].forEach((col, ch) => {
    x.fillStyle = col; x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i < N; i++) x.lineTo(i / (N - 1) * W, H - Math.min(1, bins[ch][i] / mx) * (H - 4));
    x.lineTo(W, H); x.closePath(); x.fill();
  });
  x.globalCompositeOperation = 'source-over';
}

// 커브 편집기: 클릭 = 점 추가·끌기, 더블클릭/우클릭 = 점 지우기
const CURVE_COL = { m: '#ffffff', r: '#ff5b5b', g: '#4cd964', b: '#4a90ff' };
const CPAD = 10;
const curvePts = (c, ch) => (c.grade && c.grade.curves && c.grade.curves[ch]) || IDENTITY_CURVE;
function drawCurve() {
  const cv = $('#ppCurve'); const c = selClip(); if (!cv || !c || !cv.offsetParent) return;
  const x = cv.getContext('2d'), W = cv.width, H = cv.height, iw = W - CPAD * 2, ih = H - CPAD * 2;
  const X = (v) => CPAD + v * iw, Y = (v) => CPAD + (1 - v) * ih;
  x.clearRect(0, 0, W, H); x.fillStyle = '#1d1d1f'; x.fillRect(0, 0, W, H);
  x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.09)';
  for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(X(i / 4), Y(0)); x.lineTo(X(i / 4), Y(1)); x.moveTo(X(0), Y(i / 4)); x.lineTo(X(1), Y(i / 4)); x.stroke(); }
  x.strokeStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(1), Y(1)); x.stroke();
  const plot = (ch, a, w) => { const f = curveFn(curvePts(c, ch)); x.strokeStyle = CURVE_COL[ch]; x.globalAlpha = a; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 64; i++) { const v = i / 64; i ? x.lineTo(X(v), Y(f(v))) : x.moveTo(X(v), Y(f(v))); } x.stroke(); x.globalAlpha = 1; };
  for (const ch of ['m', 'r', 'g', 'b']) if (ch !== curveCh && curvePts(c, ch) !== IDENTITY_CURVE) plot(ch, 0.35, 1.2);
  plot(curveCh, 1, 2);
  x.fillStyle = '#1d1d1f'; x.strokeStyle = CURVE_COL[curveCh]; x.lineWidth = 2;
  for (const [a, b] of curvePts(c, curveCh)) { x.beginPath(); x.arc(X(a), Y(b), 4.5, 0, Math.PI * 2); x.fill(); x.stroke(); }
}
function curveHit(cv, e) {
  const r = cv.getBoundingClientRect(), kx = cv.width / r.width, ky = cv.height / r.height;
  const px = (e.clientX - r.left) * kx, py = (e.clientY - r.top) * ky;
  return { v: [clamp((px - CPAD) / (cv.width - CPAD * 2), 0, 1), clamp(1 - (py - CPAD) / (cv.height - CPAD * 2), 0, 1)], px, py, X: (v) => CPAD + v * (cv.width - CPAD * 2), Y: (v) => CPAD + (1 - v) * (cv.height - CPAD * 2), k: kx };
}
function curveRemove(c, idx) {
  const pts = curvePts(c, curveCh); if (idx <= 0 || idx >= pts.length - 1) return;
  edit(() => { c.grade.curves[curveCh].splice(idx, 1); delete c.grade._p; });
}
function nearestPt(c, h) { const pts = curvePts(c, curveCh); let best = -1, bd = 12 * h.k; pts.forEach(([a, b], i) => { const d = Math.hypot(h.X(a) - h.px, h.Y(b) - h.py); if (d < bd) { bd = d; best = i; } }); return best; }
$('#props').addEventListener('pointerdown', (e) => {
  const cv = e.target.closest('#ppCurve'); const c = selClip(); if (!cv || !VISUAL(c)) return;
  e.preventDefault(); const h = curveHit(cv, e); let idx = nearestPt(c, h);
  if (e.button === 2) { curveRemove(c, idx); return; }
  if (e.button !== 0) return;
  beginEdit();
  c.grade = c.grade || {}; const old = c.grade.curves || {};
  c.grade.curves = Object.fromEntries(['m', 'r', 'g', 'b'].map((k) => [k, clone(old[k] || IDENTITY_CURVE)])); delete c.grade._p;
  const pts = c.grade.curves[curveCh];
  if (idx < 0) { idx = pts.findIndex((p) => p[0] > h.v[0]); if (idx <= 0) idx = idx === 0 ? 1 : pts.length - 1; pts.splice(idx, 0, [h.v[0], h.v[1]]); }
  const mv = (ev) => {
    const q = curveHit(cv, ev).v; const lo = idx > 0 ? pts[idx - 1][0] + 0.01 : 0, hi = idx < pts.length - 1 ? pts[idx + 1][0] - 0.01 : 1;
    pts[idx] = [clamp(q[0], lo, hi), q[1]]; drawCurve(); requestRender();
  };
  mv(e); cv.setPointerCapture(e.pointerId);
  cv.onpointermove = mv;
  cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = cv.onpointerup = cv.onpointercancel = null; endEdit(); changed(); };
});
$('#props').addEventListener('contextmenu', (e) => { if (e.target.closest('#ppCurve')) e.preventDefault(); });

// 프리셋·VST 썸네일: 선택한 클립의 지금 프레임에 각 룩/효과를 입혀서
let thumbBase = null, thumbScene = null, sampleCv = null;
function sampleImage() {
  if (sampleCv) return sampleCv;
  sampleCv = document.createElement('canvas'); sampleCv.width = TW; sampleCv.height = TH; const x = sampleCv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, '#6fa8dc'); g.addColorStop(0.55, '#f6c27a'); g.addColorStop(0.56, '#5b6b3a'); g.addColorStop(1, '#2a2a22');
  x.fillStyle = g; x.fillRect(0, 0, TW, TH);
  x.fillStyle = '#e8b48a'; x.beginPath(); x.arc(TW * 0.62, TH * 0.48, TH * 0.2, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#c0392b'; x.fillRect(TW * 0.18, TH * 0.4, TW * 0.16, TH * 0.4);
  return sampleCv;
}
function cover(x, src, sw, sh) { const k = Math.max(TW / sw, TH / sh); x.drawImage(src, (TW - sw * k) / 2, (TH - sh * k) / 2, sw * k, sh * k); }
function makeThumbBase(c) {
  thumbBase = thumbBase || document.createElement('canvas'); thumbBase.width = TW; thumbBase.height = TH;
  const x = thumbBase.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, TW, TH);
  if (c.kind === 'adjust') {
    const others = P.clips.some((o) => o.id !== c.id && o.kind !== 'audio' && o.kind !== 'adjust' && activeAt(o, T));
    if (!others) { x.drawImage(sampleImage(), 0, 0); return; }
    const s = Math.min(1, 320 / P.w); thumbScene = thumbScene || document.createElement('canvas');
    thumbScene.width = Math.max(1, Math.round(P.w * s)); thumbScene.height = Math.max(1, Math.round(P.h * s));
    drawScene(thumbScene.getContext('2d'), T, s, c.id); cover(x, thumbScene, thumbScene.width, thumbScene.height); return;
  }
  const src = srcOf(c);
  if (src) cover(x, src, src.videoWidth || src.naturalWidth || src.width, src.videoHeight || src.naturalHeight || src.height);
  else x.drawImage(sampleImage(), 0, 0);
}
function refreshThumbs() {
  thumbsStale = false;
  const c = selClip(); const cvs = $$('#props canvas[data-th]'); if (!c || !cvs.length || !VISUAL(c)) return;
  makeThumbBase(c);
  const opt = { time: Math.max(0, T - c.start), ppu: TW / 480 };
  for (const el of cvs) {
    const [kind, id] = el.dataset.th.split(':'); let out = null;
    if (GR.ok) {
      if (kind === 'look') { const l = LOOKS.find((q) => q.id === id); if (l) out = GR.render(thumbBase, TW, TH, l.g, [], opt); }
      else out = GR.render(thumbBase, TW, TH, c.grade, [newEffect(id)], opt);
    }
    const x = el.getContext('2d'); x.clearRect(0, 0, TW, TH); x.drawImage(out || thumbBase, 0, 0, TW, TH);
  }
}

function resetSec(c, id) {
  edit(() => {
    if (id === 'transform') { const d = defaultProps(c.kind); for (const k of ['x', 'y', 'scale', 'rot', 'flipX', 'flipY', 'opacity']) if (k in d) c.props[k] = d[k]; return; }
    if (id === 'timing') { setV(c, 'speed', 1); c.reverse = false; c.fadeIn = 0; c.fadeOut = 0; return; }
    if (id === 'anim') { c.anim = { in: 'none', out: 'none', inD: 0.5, outD: 0.5 }; return; }
    c.grade = c.grade || {};
    for (const k of SECTION_KEYS[id]) { if (k === 'curves') c.grade.curves = null; else delete c.grade[k]; }
    delete c.grade._p;
  });
}
function applyLook(id) {
  const l = LOOKS.find((x) => x.id === id); const cs = selClips().filter(VISUAL); if (!l || !cs.length) return;
  edit(() => { for (const c of cs) { const mix = gv(c, 'mix'); c.grade = { ...clone(l.g), mix }; if (id !== 'original') c.grade._p = id; } });
}
function toggleFx(id) {
  const c = selClip(); const cs = selClips().filter(VISUAL); if (!cs.length || !EFFECTS[EFFECT_INDEX[id]]) return;
  const on = VISUAL(c) && (c.fx || []).some((f) => f.type === id);
  edit(() => { for (const x of cs) { x.fx = (x.fx || []).filter((f) => f.type !== id); if (!on) x.fx.push(newEffect(id)); } });
}
function updatePropInputs() {
  const c = selClip(); if (!c) return;
  for (const el of $$('#props [data-k]')) {
    if (el === document.activeElement) continue; const k = el.dataset.k; const v = getV(c, k);
    if (el.type === 'checkbox') el.checked = !!v;
    else if (v !== undefined && v !== null) el.value = (k === 'start' || k === 'dur') ? v.toFixed(2) : typeof v === 'number' ? Math.round(v * 100) / 100 : v;
    const o = $(`#props [data-o="${k}"]`); if (o) o.textContent = fmtV(v);
  }
}
$('#props').addEventListener('input', (e) => {
  const el = e.target; const k = el.dataset.k;
  if (k === 'tr.dur') { const tr = P.transitions.find((x) => x.id === TRSEL); const v = parseFloat(el.value); if (!tr || !isFinite(v)) return; beginEdit(); tr.dur = v; const o = $('#props [data-o="tr.dur"]'); if (o) o.textContent = fmtV(v); requestRender(); scheduleSave(); return; }
  const c = selClip(); if (!k || !c || el.type === 'checkbox') return;
  const num = el.type === 'range' || el.type === 'number';
  const v = num ? parseFloat(el.value) : el.value; if (num && !isFinite(v)) return;
  beginEdit(); setV(c, k, v);
  const o = $(`#props [data-o="${k}"]`); if (o) o.textContent = fmtV(v);
  if (k === 'text' || k === 'start' || k === 'dur' || k === 'speed' || k === 'fadeIn' || k === 'fadeOut' || k === 'p.volume') { const ce = $(`.clip[data-id="${c.id}"]`, tlRows); if (ce) { ce.style.left = c.start * pps + 'px'; ce.style.width = c.dur * pps + 'px'; refreshClipEl(ce, c); } }
  if (!playing) syncPaused(); requestRender(); scheduleSave();
});
$('#props').addEventListener('change', (e) => {
  const el = e.target; const k = el.dataset.k;
  if (k === 'tr.dur') { endEdit(); changed(); return; }
  const c = selClip(); if (!k || !c) return;
  if (el.type === 'checkbox') { edit(() => setV(c, k, el.checked)); return; }
  if (el.tagName === 'SELECT') { beginEdit(); setV(c, k, el.value); endEdit(); changed(); return; }
  if (k === 'start' || k === 'dur' || k === 'speed') fixOverlap(c);
  const focused = document.activeElement === el;
  endEdit(); renderTimeline(); placePlayhead();
  if (k === 'text') { updatePropInputs(); return; }
  renderProps(); if (focused) { const again = $(`#props [data-k="${k}"]`); if (again) again.focus(); }
});
$('#props').addEventListener('dblclick', (e) => {
  const cv = e.target.closest('#ppCurve'); if (cv) { const cc = selClip(); if (VISUAL(cc)) curveRemove(cc, nearestPt(cc, curveHit(cv, e))); return; }
  const el = e.target.closest('input[type=range]'); if (!el || el.dataset.def === undefined) return;
  if (el.dataset.k === 'tr.dur') { const tr = P.transitions.find((x) => x.id === TRSEL); if (tr) edit(() => { tr.dur = parseFloat(el.dataset.def); }); return; }
  const c = selClip(); if (!c) return;
  edit(() => { setV(c, el.dataset.k, parseFloat(el.dataset.def)); if (el.dataset.k === 'speed') fixOverlap(c); });
});
$('#props').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t || t.disabled) return;
  if (t.dataset.tab) { ppTab = t.dataset.tab; renderProps(); return; }
  if (t.dataset.trtype) { const tr = P.transitions.find((x) => x.id === TRSEL); if (tr) edit(() => { tr.type = t.dataset.trtype; }); return; }
  if (t.dataset.act === 'trdel') return delTrans();
  if (t.dataset.sec) {
    const id = t.dataset.sec, i = UI.open.indexOf(id); if (i >= 0) UI.open.splice(i, 1); else UI.open.push(id); saveUI();
    t.parentElement.classList.toggle('open', i < 0); t.setAttribute('aria-expanded', String(i < 0)); if (id === 'rgb') drawCurve(); return;
  }
  const c = selClip(); if (!c) return;
  if (t.dataset.reset) return resetSec(c, t.dataset.reset);
  if (t.dataset.curve) { curveCh = t.dataset.curve; $$('#props [data-curve]').forEach((b) => b.classList.toggle('on', b === t)); drawCurve(); return; }
  if (t.dataset.look) return applyLook(t.dataset.look);
  if (t.dataset.fxadd) return toggleFx(t.dataset.fxadd);
  if (t.dataset.fxdel) { const i = +t.dataset.fxdel; edit(() => { c.fx.splice(i, 1); }); return; }
  const a = t.dataset.act;
  if (t.dataset.speed) { edit(() => { setV(c, 'speed', +t.dataset.speed); fixOverlap(c); }); return; }
  if (t.dataset.align) { edit(() => { c.props.align = t.dataset.align; }); return; }
  if (a === 'flipX' || a === 'flipY' || a === 'bold' || a === 'italic') edit(() => { c.props[a] = !c.props[a]; });
  else if (a === 'reverse') edit(() => { c.reverse = !c.reverse; });
  else if (a === 'split') splitSel(); else if (a === 'dup') dupSel(); else if (a === 'del') delSel(); else if (a === 'detach') detachAudio(c);
  else if (a === 'relink') $('#relinkIn').click();
});
$('#relinkIn').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; const c = selClip(); if (!f || !c || !c.media) return;
  const m = await probe(f); if (m.error) { toast('This file can’t be played in this browser.'); return; }
  if (m.kind !== c.kind) { toast(`Pick a ${c.kind} file.`); return; }
  ensureSaved(m); const old = c.media.key;
  edit(() => { for (const x of P.clips) if (x.media && x.media.key === old) { x.media = metaOf(m); if (x.in + x.dur > m.duration && m.duration) x.dur = Math.max(0.1, m.duration - x.in); } });
  SESSION.add(m.key); if (LAY.files) renderAssets();
});
function fixOverlap(c) { const ti = trackIndex(c.track); if (overlaps(ti, c.start, c.dur, c.id)) c.track = P.tracks[freeTrack(ti, c.start, c.dur, c.id, c.kind)].id; }
