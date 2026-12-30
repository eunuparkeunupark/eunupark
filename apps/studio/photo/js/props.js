'use strict';
// 오른쪽 패널: 탭(프리셋 · 보정 · 마스크 · 기록), 보정 탭의 섹션(Lightroom Develop 순서).
let pTab = 'presets';
const openSecs = new Set(JSON.parse(localStorage.getItem('epimage-open') || '["basic"]'));
let curveCh = 'm', mixTab = 'h';
const TABS = [['presets', '프리셋'], ['basic', '보정'], ['masks', '마스크'], ['history', '기록']];
const ROWS = Object.fromEntries(SECTIONS.flatMap((s) => s.groups.flatMap((g) => (g.rows || []).map((r) => [r[0], r]))));
const fmtV = (k, v) => k === 'exposure' ? (v > 0 ? '+' : '') + v.toFixed(2) : String(Math.round(v));

function renderTabs() {
  $('#pTabs').innerHTML = TABS.map(([id, l]) => `<button data-tab="${id}" class="${pTab === id ? 'on' : ''}">${l}</button>`).join('');
}
// 마스크 탭을 드나들면 사진 위의 손잡이·빨간 표시도 바뀐다
function setTab(id) { const mk = pTab === 'masks' || id === 'masks'; pTab = id; MK.pend = null; renderPanel(); if (mk) draw(); }
function renderPanel() {
  $('#histInfo').textContent = IMG ? `${IMG.w} × ${IMG.h}` : '';
  renderTabs();
  const b = $('#pBody'); const top = b.scrollTop; peekLook(null);
  if (stBar.phone) phoneTabs();
  const chips = $('.ph-chips', b), cats = $('.p-cats', b), px = cats ? cats.scrollLeft : 0, cx = chips ? chips.scrollLeft : 0;
  if (pTab === 'basic') b.innerHTML = stBar.phone ? phoneChips() : basicHTML();
  else if (pTab === 'presets') b.innerHTML = presetsHTML();
  else if (pTab === 'history') b.innerHTML = historyHTML();
  else b.innerHTML = masksHTML();
  b.scrollTop = top; const row = $('.ph-chips', b);
  if (row) { const on = $('.on', row); row.scrollLeft = chips ? cx : on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; }
  if (pTab === 'basic') { drawCurve(); drawWheels(); }
  if (pTab === 'presets') { catScroll(cats ? px : null); presetThumbs(); }
}

/* ---------- 기본 탭 ---------- */
const slider = ([k, label, mn, mx, st, trk], val = S[k], key = k) =>
  `<div class="row"><label title="${esc(label)}">${esc(label)}</label><input type="range" data-k="${key}" min="${mn}" max="${mx}" step="${st}" value="${val}"${trk ? ` style="--trk:${trk}"` : ''}><input class="v" data-v="${key}" value="${fmtV(k, val)}" aria-label="${esc(label)}"></div>`;
function basicHTML() {
  let h = '';
  for (const sec of SECTIONS) {
    const open = openSecs.has(sec.id), changed = sectionChanged(S, sec.id), isOff = off.has(sec.id);
    h += `<div class="sec${open ? ' open' : ''}${isOff ? ' off' : ''}" data-sec="${sec.id}"><div class="sec-h"><button class="t" data-toggle="${sec.id}">${sec.label}${changed ? '<span class="dot"></span>' : ''}</button>`
      + `<button class="ib" data-eye="${sec.id}" title="${isOff ? '켜기' : '잠시 끄기'}">${isOff ? IC.eyeOff : IC.eye}</button><button class="ib" data-reset="${sec.id}" title="초기화">${IC.reset}</button></div>`;
    if (open) h += `<div class="sec-b">${secBody(sec)}</div>`;
    h += '</div>';
  }
  return h;
}
function secBody(sec) {
  let h = '';
  if (sec.id === 'basic') {
    h += `<div class="sel-row"><label>프로필</label><div class="seg">${[['color', '컬러'], ['mono', '흑백']].map(([v, l]) => `<button data-profile="${v}" class="${S.profile === v ? 'on' : ''}">${l}</button>`).join('')}</div><span></span></div>`;
    h += `<div class="sel-row"><label>화이트 밸런스</label><select data-wb>${WB_PRESETS.map(([v, l]) => `<option value="${v}"${S.wb === v ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="ib pick${V.pick ? ' on' : ''}" data-act="pickwb" title="스포이드 (W)">${IC.picker}</button></div>`;
  }
  for (const g of sec.groups) {
    if (g.curve) { h += curveHTML(); continue; }
    if (g.mixer) { h += mixerHTML(); continue; }
    if (g.wheels) { h += wheelsHTML(); continue; }
    if (g.film) h += filmHTML();
    if (g.grain) h += `<div class="seg" style="margin:4px 0 6px">${GRAINS.map(([v, l]) => `<button data-grain="${v}" class="${S.grainType === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (g.label) h += `<div class="grp">${g.label}${g.auto ? '<button data-act="auto" title="자동 톤">자동</button>' : ''}${g.reseed ? '<button data-act="reseed">자리 바꾸기</button>' : ''}</div>`;
    h += g.rows.map((r) => slider(r)).join('');
  }
  return h;
}
function filmHTML() {
  const opt = ([id, f]) => `<option value="${id}"${S.film === id ? ' selected' : ''}>${esc(f.label)}</option>`, all = Object.entries(FILMS);
  return `<div class="sel-row"><label>필름</label><select data-film><option value="">없음</option><optgroup label="컬러">${all.filter(([, f]) => !f.bw).map(opt).join('')}</optgroup><optgroup label="흑백">${all.filter(([, f]) => f.bw).map(opt).join('')}</optgroup></select><span></span></div>`;
}
function curveHTML() {
  return `<div class="curve-wrap"><div class="ctabs">${[['m', 'RGB'], ['r', 'R'], ['g', 'G'], ['b', 'B']].map(([k, l]) => `<button data-curve="${k}" class="c-${k}${curveCh === k ? ' on' : ''}">${l}</button>`).join('')}</div><canvas id="curve" width="560" height="560" aria-label="톤 곡선"></canvas><p class="note" style="margin:4px 0 0;font-size:11.5px">누르면 점 추가 · 드래그 · 더블클릭으로 삭제</p></div>`;
}
function mixerHTML() {
  if (S.profile === 'mono') return `<div class="grp">흑백 혼합</div>` + HSL_COLORS.map(([id, l, col], i) => slider([`bw`, l, -100, 100, 1, `linear-gradient(90deg,#111,${col},#fff)`], S.bw[i], `bw.${i}`)).join('');
  const tabs = [['h', '색조'], ['s', '채도'], ['l', '광도']];
  const arr = { h: 'mixH', s: 'mixS', l: 'mixL' }[mixTab];
  return `<div class="seg" style="margin:6px 0">${tabs.map(([v, l]) => `<button data-mix="${v}" class="${mixTab === v ? 'on' : ''}">${l}</button>`).join('')}</div>`
    + HSL_COLORS.map(([id, l, col, deg], i) => {
      const trk = mixTab === 'h' ? `linear-gradient(90deg,hsl(${deg - 30},80%,55%),${col},hsl(${deg + 30},80%,55%))` : mixTab === 's' ? `linear-gradient(90deg,#999,${col})` : `linear-gradient(90deg,#111,${col},#fff)`;
      return slider([arr, l, -100, 100, 1, trk], S[arr][i], `${arr}.${i}`);
    }).join('');
}
const WHEELS = [['sh', '어두운 영역'], ['mid', '중간 톤'], ['hi', '밝은 영역'], ['gl', '전체']];
function wheelsHTML() {
  return `<div class="wheels">${WHEELS.map(([k, l]) => `<div class="wheel"><span class="wl">${l}</span><canvas data-wheel="${k}" width="236" height="236"></canvas><span class="wv" id="wv-${k}">${Math.round(S[k + 'H'])}° · ${Math.round(S[k + 'S'])}</span><input type="range" data-k="${k}L" min="-100" max="100" step="1" value="${S[k + 'L']}" title="광도"></div>`).join('')}</div>`;
}

/* ---------- 값 바꾸기 ---------- */
function getK(key) { const [k, i] = key.split('.'); return i == null ? S[k] : S[k][+i]; }
function setK(key, v) { const [k, i] = key.split('.'); if (i == null) S[k] = v; else S[k][+i] = v; if (k === 'temp' || k === 'tint') S.wb = 'custom'; presetState = null; }
function labelOf(key) {
  const [k, i] = key.split('.');
  if (i != null) { const c = HSL_COLORS[+i][1]; return `${{ mixH: '색조', mixS: '채도', mixL: '광도', bw: '흑백' }[k]} ${c}`; }
  const r = ROWS[k]; if (r) return r[1];
  const w = WHEELS.find(([p]) => k.startsWith(p)); return w ? `${w[1]} ${k.endsWith('L') ? '광도' : '색'}` : k;
}
function histLabel(key) { const v = getK(key); return `${labelOf(key)} ${typeof v === 'number' ? fmtV(key, v) : ''}`.trim(); }
function onSliderInput(t) {
  const key = t.dataset.k; let v = +t.value; setK(key, v);
  const vEl = t.parentElement.querySelector(`[data-v="${key}"]`); if (vEl) vEl.value = fmtV(key.split('.')[0], v);
  draw(); markDots();
}
function markDots() {
  for (const sec of SECTIONS) { const t = $(`#pBody [data-toggle="${sec.id}"]`); if (!t) continue; const has = !!t.querySelector('.dot'), ch = sectionChanged(S, sec.id); if (has !== ch) t.innerHTML = sec.label + (ch ? '<span class="dot"></span>' : ''); }
}
function resetKey(key) {
  const [k, i] = key.split('.'); setK(key, i == null ? clone(DEFAULT[k]) : DEFAULT[k][+i]);
  commit(`${labelOf(key)} 초기화`); renderPanel();
}

/* ---------- 톤 곡선 ---------- */
const CURVE_COL = { m: '#222', r: '#d33', g: '#2a2', b: '#36d' };
const curvePts = (ch) => (S.curve && S.curve[ch]) || IDENTITY_CURVE;
function drawCurve() {
  const cv = $('#curve'); if (!cv) return; const x = cv.getContext('2d'); const W = cv.width, pd = 16, E = W - pd * 2;
  const X = (v) => pd + v * E, Y = (v) => pd + (1 - v) * E;
  x.clearRect(0, 0, W, W);
  // 히스토그램 배경
  if (ENG && IMG) { const { r, g, b } = ENG.histogram(); let mx = 1; const l = new Array(256); for (let i = 0; i < 256; i++) { l[i] = r[i] + g[i] + b[i]; if (i > 1 && i < 254) mx = Math.max(mx, l[i]); } x.fillStyle = '#e2e2e2'; x.beginPath(); x.moveTo(X(0), Y(0)); for (let i = 0; i < 256; i++) x.lineTo(X(i / 255), Y(Math.min(1, l[i] / mx) * 0.9)); x.lineTo(X(1), Y(0)); x.fill(); }
  x.strokeStyle = '#d0d0d0'; x.lineWidth = 1;
  for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(X(i / 4), Y(0)); x.lineTo(X(i / 4), Y(1)); x.moveTo(X(0), Y(i / 4)); x.lineTo(X(1), Y(i / 4)); x.stroke(); }
  x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(1), Y(1)); x.stroke();
  const fp = paramFn(S);
  const plot = (ch, a, w) => { const f = curveFn(curvePts(ch)); const fn = ch === 'm' ? (v) => f(fp(v)) : f; x.strokeStyle = CURVE_COL[ch]; x.globalAlpha = a; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 96; i++) { const v = i / 96; i ? x.lineTo(X(v), Y(fn(v))) : x.moveTo(X(v), Y(fn(v))); } x.stroke(); x.globalAlpha = 1; };
  for (const ch of ['m', 'r', 'g', 'b']) if (ch !== curveCh && curvePts(ch) !== IDENTITY_CURVE) plot(ch, 0.35, 2);
  plot(curveCh, 1, 3.5);
  x.fillStyle = '#fff'; x.strokeStyle = CURVE_COL[curveCh]; x.lineWidth = 3;
  for (const [a, b] of curvePts(curveCh)) { x.beginPath(); x.arc(X(a), Y(b), 8, 0, Math.PI * 2); x.fill(); x.stroke(); }
}
function curveHit(cv, e) { const r = cv.getBoundingClientRect(); const k = cv.width / r.width, pd = 16, E = cv.width - pd * 2; const px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k; return { v: [clamp((px - pd) / E, 0, 1), clamp(1 - (py - pd) / E, 0, 1)], px, py, X: (v) => pd + v * E, Y: (v) => pd + (1 - v) * E }; }
function nearestPt(h) { let best = -1, bd = 22; curvePts(curveCh).forEach(([a, b], i) => { const d = Math.hypot(h.X(a) - h.px, h.Y(b) - h.py); if (d < bd) { bd = d; best = i; } }); return best; }
function ensureCurve() { const o = S.curve || {}; S.curve = Object.fromEntries(['m', 'r', 'g', 'b'].map((k) => [k, clone(o[k] || IDENTITY_CURVE)])); }
function curveDown(e) {
  const cv = e.target; e.preventDefault(); const h = curveHit(cv, e); let idx = nearestPt(h);
  ensureCurve(); const pts = S.curve[curveCh];
  if (e.button === 2 || e.detail === 2) { if (idx > 0 && idx < pts.length - 1) { pts.splice(idx, 1); presetState = null; draw(); drawCurve(); commit('톤 곡선 점 삭제'); } return; }
  if (idx < 0) { pts.push(h.v); pts.sort((a, b) => a[0] - b[0]); idx = pts.indexOf(h.v); }
  presetState = null; cv.setPointerCapture(e.pointerId);
  const move = (ev) => {
    const q = curveHit(cv, ev).v; const lo = idx > 0 ? pts[idx - 1][0] + 0.01 : 0, hi = idx < pts.length - 1 ? pts[idx + 1][0] - 0.01 : 1;
    pts[idx] = [idx === 0 ? 0 : idx === pts.length - 1 ? 1 : clamp(q[0], lo, hi), q[1]]; draw(); drawCurve();
  };
  const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); commit('톤 곡선'); markDots(); };
  cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); move(e);
}

/* ---------- 색 보정 휠 ---------- */
function drawWheels() {
  for (const cv of $$('#pBody [data-wheel]')) {
    const k = cv.dataset.wheel, x = cv.getContext('2d'), W = cv.width, R = W / 2 - 6, c = W / 2;
    x.clearRect(0, 0, W, W);
    const img = x.createImageData(W, W);
    for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
      const dx = px - c, dy = py - c, d = Math.hypot(dx, dy); if (d > R) continue;
      const hue = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360, s = d / R;
      const f = (n) => { const kk = (n + hue / 60) % 6; return 1 - s * 0.85 * Math.max(0, Math.min(kk, 4 - kk, 1)); };
      const i = (py * W + px) * 4; img.data[i] = f(5) * 235; img.data[i + 1] = f(3) * 235; img.data[i + 2] = f(1) * 235; img.data[i + 3] = d > R - 1 ? (R - d) * 255 : 255;
    }
    x.putImageData(img, 0, 0);
    x.strokeStyle = 'rgba(0,0,0,.15)'; x.lineWidth = 2; x.beginPath(); x.arc(c, c, R, 0, Math.PI * 2); x.stroke();
    const a = S[k + 'H'] * Math.PI / 180, r = S[k + 'S'] / 100 * R;
    const hx = c + Math.cos(a) * r, hy = c - Math.sin(a) * r;
    x.fillStyle = '#fff'; x.strokeStyle = '#222'; x.lineWidth = 3; x.beginPath(); x.arc(hx, hy, 9, 0, Math.PI * 2); x.fill(); x.stroke();
  }
}
function wheelDown(e) {
  const cv = e.target, k = cv.dataset.wheel; e.preventDefault(); cv.setPointerCapture(e.pointerId);
  if (e.detail === 2) { S[k + 'S'] = 0; presetState = null; draw(); drawWheels(); commit(`${labelOf(k + 'H')} 초기화`); return; }
  const move = (ev) => {
    const r = cv.getBoundingClientRect(); const dx = ev.clientX - r.left - r.width / 2, dy = ev.clientY - r.top - r.height / 2;
    const R = r.width / 2 - 3; S[k + 'H'] = Math.round((Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360); S[k + 'S'] = Math.round(clamp(Math.hypot(dx, dy) / R, 0, 1) * 100);
    presetState = null; const wv = $('#wv-' + k); if (wv) wv.textContent = `${S[k + 'H']}° · ${S[k + 'S']}`;
    draw(); drawWheels();
  };
  const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); commit(labelOf(k + 'H')); markDots(); };
  cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); move(e);
}

/* ---------- 기록 탭 ---------- */
function historyHTML() {
  if (!P) return '';
  const snaps = P.snaps || [];
  return `<div class="grp">스냅숏<button data-act="snap">+ 만들기</button></div>`
    + (snaps.length ? `<ul class="hl">${snaps.map((s, i) => `<li><button data-snap="${i}"><span>${esc(s.l)}</span><span class="x" data-snapdel="${i}" title="삭제">✕</span></button></li>`).join('')}</ul>` : '<p class="note">지금 보정 상태를 이름 붙여 남겨 두고 언제든 돌아올 수 있어요.</p>')
    + `<div class="grp" style="margin-top:18px">작업 내역<button data-act="histclear">지우기</button></div>`
    + `<ul class="hl">${P.hist.map((h, i) => ({ h, i })).reverse().map(({ h, i }) => `<li class="${i === P.hi ? 'cur' : i > P.hi ? 'fut' : ''}"><button data-hist="${i}"><span>${esc(h.l)}</span></button></li>`).join('')}</ul>`;
}

/* ---------- 이벤트 ---------- */
function propsInit() {
  const pb = $('#pBody');
  $('#pTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  pb.addEventListener('input', (e) => { const t = e.target; if (t.matches('input[type=range][data-k]')) onSliderInput(t); if (t.matches('#pAmt')) presetAmount(+t.value); });
  pb.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('input[type=range][data-k]')) { commit(histLabel(t.dataset.k)); return; }
    if (t.matches('input.v[data-v]')) {
      const key = t.dataset.v, [k] = key.split('.'); const r = ROWS[k] || [k, '', -100, 100]; let v = parseFloat(t.value);
      if (!isFinite(v)) v = getK(key); v = clamp(v, r[2], r[3]); setK(key, v); commit(histLabel(key)); renderPanel(); draw(); return;
    }
    if (t.matches('[data-wb]')) { applyWB(t.value); return; }
    if (t.matches('[data-film]')) { S.film = t.value; presetState = null; commit(`필름: ${S.film ? FILMS[S.film].label : '없음'}`); renderPanel(); return; }
    if (t.matches('#pAmt')) { const c = curLook(); if (c) commit(`${c.label} ${t.value}%`); }
  });
  // 마우스를 대면 그 프리셋을 큰 사진에 미리 보여 준다
  pb.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') peekLook(e.target.closest('.pcard')); });
  pb.addEventListener('pointerleave', () => peekLook(null));
  pb.addEventListener('dblclick', (e) => { const t = e.target.closest('input[type=range][data-k]'); if (t) resetKey(t.dataset.k); });
  pb.addEventListener('pointerdown', (e) => { if (e.target.id === 'curve') curveDown(e); else if (e.target.dataset.wheel) wheelDown(e); });
  pb.addEventListener('contextmenu', (e) => { if (e.target.id === 'curve') e.preventDefault(); });
  pb.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.chip) { pickChip(d.chip); return; }
    if (d.toggle) { openSecs.has(d.toggle) ? openSecs.delete(d.toggle) : openSecs.add(d.toggle); localStorage.setItem('epimage-open', JSON.stringify([...openSecs])); renderPanel(); return; }
    if (d.eye) { off.has(d.eye) ? off.delete(d.eye) : off.add(d.eye); renderPanel(); draw(); return; }
    if (d.reset) { const sec = SECTIONS.find((x) => x.id === d.reset); for (const k of sec.keys) S[k] = clone(DEFAULT[k]); presetState = null; commit(`${sec.label} 초기화`); renderPanel(); return; }
    if (pTab === 'masks' && mkClick(t)) return;
    if (d.grain) { S.grainType = d.grain; if (!S.grain) S.grain = 40; presetState = null; commit(`그레인: ${GRAINS.find(([k]) => k === d.grain)[1]}`); renderPanel(); return; } // 0 이면 눌러도 안 보이므로 바로 보이게
    if (d.profile) { S.profile = d.profile; presetState = null; commit(d.profile === 'mono' ? '흑백' : '컬러'); renderPanel(); return; }
    if (d.curve) { curveCh = d.curve; renderPanel(); return; }
    if (d.mix) { mixTab = d.mix; renderPanel(); return; }
    if (d.hist) { goHist(+d.hist); return; }
    if (e.target.dataset.snapdel) { P.snaps.splice(+e.target.dataset.snapdel, 1); scheduleSave(); renderPanel(); return; }
    if (d.snap) { const s = P.snaps[+d.snap]; S = normalize(s.s); presetState = null; commit(`스냅숏: ${s.l}`, 'copy'); renderPanel(); return; }
    if (e.target.dataset.updel) { presetDelete(e.target.dataset.updel); return; }
    if (d.look != null) { pickLook(d.look); return; }
    if (d.cat) { pickCat(d.cat); return; }
    switch (d.act) {
      case 'auto': applyAuto(); return;
      case 'pickwb': V.pick ? stopPick() : startPick('wb', (wb) => { S.temp = wb.temp; S.tint = wb.tint; S.wb = 'custom'; presetState = null; commit('화이트 밸런스: 스포이드'); renderPanel(); }); renderPanel(); return;
      case 'snap': { const n = prompt('스냅숏 이름', `스냅숏 ${(P.snaps || []).length + 1}`); if (!n) return; (P.snaps = P.snaps || []).push({ l: n.slice(0, 60), s: clone(S) }); scheduleSave(); renderPanel(); return; }
      case 'histclear': P.hist = [{ l: '내역 지움', s: clone(S) }]; P.hi = 0; scheduleSave(); renderPanel(); return;
      case 'reseed': S.dustSeed = (S.dustSeed + 1) % 100; if (!S.dust && !S.scratch) S.dust = S.scratch = 40; presetState = null; commit('필름 손상: 자리 바꾸기'); renderPanel(); return;
      case 'savepreset': openPresetDialog(); return;
      case 'copy': copySettings(); return;
      case 'paste': pasteSettings(); return;
    }
  });
}
function applyWB(v) {
  const p = WB_PRESETS.find((x) => x[0] === v); S.wb = v; presetState = null;
  if (v === 'shot') { S.temp = 0; S.tint = 0; }
  else if (v === 'auto') { const a = autoTone(IMG.src)._wb; S.temp = a.temp; S.tint = a.tint; }
  else if (p && p[2] != null) { S.temp = p[2]; S.tint = p[3]; }
  commit(`화이트 밸런스: ${p ? p[1] : v}`, v === 'auto' ? 'wb' : ''); renderPanel();
}
// 자동 보정: 고른 프리셋은 그대로 두고 그 밑의 밝기만 맞춘다
function applyAuto() {
  if (!IMG) return; const a = autoTone(IMG.src); delete a._wb;
  const c = curLook();
  if (c && !c.own) { Object.assign(c.base, a); setLook(c); } else { Object.assign(S, a); presetState = null; }
  commit('자동 보정', 'auto'); renderPanel();
}
function toggleClip() { V.clip = !V.clip; $('#bClip').classList.toggle('on', V.clip); draw(); }
