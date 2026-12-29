'use strict';
// Video Edit — layout, timeline (tools, tracks, markers, transitions), clip ops + clipboard, preview pick. Classic scripts share one global scope (loaded in order from index.html).
/* ================= layout (pages + toggles) ================= */
const UI_KEY = 'epvideo-ui';
const UI = (() => {
  let u = null; try { u = JSON.parse(localStorage.getItem(UI_KEY) || 'null'); } catch {}
  const o = Object.assign({ timeline: true, preview: true, props: true, files: true, split: 0.55, open: ['audio', 'transform', 'style', 'timing', 'light', 'color'], rail: 'media', tool: 'select', snap: true, link: true, guides: false, pq: 1 }, u || {});
  if (!o.v4) { o.v4 = 1; if (!o.open.includes('audio')) o.open.push('audio'); }
  return o;
})();
// LAY: 지금 실제로 보이는 칸 (위 토글)
let LAY = { timeline: true, preview: true, props: true, files: true };
const saveUI = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(UI)); } catch {} };
function applyLayout() {
  const ph = stBar.phone;
  LAY = ph ? { timeline: true, preview: true, props: PHS === 'props', files: PHS === 'files' } : { timeline: UI.timeline, preview: UI.preview, props: UI.props, files: UI.files };
  $$('[data-ui]').forEach((b) => { b.classList.toggle('on', !!UI[b.dataset.ui]); b.setAttribute('aria-pressed', String(!!UI[b.dataset.ui])); });
  $('#pvBar').inert = !LAY.preview; $('#tlBar').inert = !LAY.timeline; // tools of a panel that is off
  const sides = LAY.files || LAY.props;
  const row = $('#edRow'), tl = $('#tl');
  const showRow = !(LAY.timeline && !LAY.preview && !sides); // 위 칸을 다 끄면 타임라인만
  $('#fp').hidden = !LAY.files; $('#propsPanel').hidden = !LAY.props; $('#pv').hidden = !LAY.preview;
  $('#centerEmpty').hidden = LAY.preview || (!sides && LAY.timeline);
  row.hidden = !showRow; tl.hidden = !LAY.timeline;
  $('#edSplit').hidden = !showRow || tl.hidden || ph;
  const sp = ph ? phoneSplit() : clamp(+UI.split || 0.55, 0.2, 0.8);
  $('#edBody').style.setProperty('--sp', sp);
  row.style.flex = tl.hidden ? '1 1 0' : `${sp} 1 0`;
  tl.style.flex = !showRow ? '1 1 0' : `${1 - sp} 1 0`;
  row.style.setProperty('--cols', ph ? '1fr' : [LAY.files && (UI.fpW ? `${UI.fpW}px` : 'minmax(230px,.85fr)'), 'minmax(0,1.25fr)', LAY.props && (UI.propsW ? `${UI.propsW}px` : 'minmax(260px,.9fr)')].filter(Boolean).join(' '));
  saveUI();
  requestAnimationFrame(() => { fitPreview(); renderTimeline(); });
}
$$('[data-ui]').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.ui; UI[k] = !UI[k];
  applyLayout(); if (b.dataset.ui === 'files' && UI.files) renderAssets(); if (b.dataset.ui === 'props') renderProps(); }));
// 위 줄(파일·화면·속성)과 타임라인 사이 높이 조절
$('#edSplit').addEventListener('pointerdown', (e) => {
  const el = e.currentTarget; el.setPointerCapture(e.pointerId); el.classList.add('on');
  const body = $('#edBody').getBoundingClientRect();
  el.onpointermove = (ev) => { UI.split = clamp((ev.clientY - body.top) / body.height, 0.2, 0.8); $('#edRow').style.flex = `${UI.split} 1 0`; $('#tl').style.flex = `${1 - UI.split} 1 0`; };
  el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; el.classList.remove('on'); saveUI(); };
});
$('#edSplit').addEventListener('dblclick', () => { UI.split = 0.55; applyLayout(); });
// 파일 | 화면 | 속성 사이 틈을 끌어 폭 조절, 더블클릭하면 원래대로
gutter($('#edRow'), (g, pos) => {
  const half = (g.b.left - g.a.right) / 2, l = g.its[g.i], r = g.its[g.i + 1];
  if (l.id === 'fp') UI.fpW = Math.round(clamp(pos - g.a.left - half, 200, 640));
  else if (r.id === 'propsPanel') UI.propsW = Math.round(clamp(g.b.right - pos - half, 220, 640));
  else return;
  applyLayout();
}, (g) => { const l = g.its[g.i]; if (l.id === 'fp') delete UI.fpW; else delete UI.propsW; applyLayout(); });
new ResizeObserver(() => { fitPreview(); }).observe($('#pv'));
new ResizeObserver(() => { renderTimeline(); }).observe($('#tl'));
// 미리보기 도구: 격자·안전 영역, 미리보기 품질, 전체화면. 툴바(#pvBar)에 있고, 전체화면에서는 툴바가 안 보여 화면 위(#pvTools)에 재생과 함께 뜬다
function renderPvTools() {
  const q = { 1: 'Full', 0.5: '½', 0.25: '¼' }[UI.pq] || 'Full';
  const fs = document.fullscreenElement === $('#pv');
  const T3 = (c) => `<button data-pv="guides" class="${c}${UI.guides ? ' on' : ''}" title="격자 · 안전 영역" aria-label="격자 · 안전 영역" aria-pressed="${!!UI.guides}">${IC.grid}</button><button data-pv="pq" class="${c}" title="미리보기 품질">${q}</button><button data-pv="fs" class="${c}" title="${fs ? 'Exit full screen' : 'Full screen'}" aria-label="${fs ? 'Exit full screen' : 'Full screen'}">${fs ? IC.shrink : IC.expand}</button>`;
  $('#pvBar').innerHTML = T3('tb');
  $('#pvTools').innerHTML = `<button data-pv="play" title="${playing ? 'Pause' : 'Play'} (Space)" aria-label="${playing ? 'Pause' : 'Play'}">${playing ? IC.pause : IC.play}</button>${T3('')}`;
}
function toggleFullscreen() {
  const el = $('#pv');
  if (document.fullscreenElement === el) document.exitFullscreen().catch(() => {});
  else if (el.requestFullscreen) el.requestFullscreen().catch(() => toast('Full screen isn’t available here.'));
}
document.addEventListener('fullscreenchange', () => { if (P) { renderPvTools(); fitPreview(); } });
for (const box of ['#pvBar', '#pvTools']) $(box).addEventListener('click', (e) => {
  const b = e.target.closest('[data-pv]'); if (!b || !P) return;
  if (b.dataset.pv === 'play') { togglePlay(); return; }
  if (b.dataset.pv === 'fs') { toggleFullscreen(); return; }
  if (b.dataset.pv === 'guides') UI.guides = !UI.guides;
  else { const qs = [1, 0.5, 0.25]; UI.pq = qs[(qs.indexOf(+UI.pq) + 1) % qs.length]; }
  saveUI(); renderPvTools(); fitPreview(); requestRender();
});

/* ================= timeline ================= */
const tlScroll = $('#tlScroll'), tlInner = $('#tlInner'), tlRows = $('#tlRows'), tlTicks = $('#tlTicks'), tlMarks = $('#tlMarks');
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
let TRSEL = null; // 선택한 전환 id
function laneWidth() { return Math.max(tlScroll.clientWidth - HW - 2, (Math.max(duration(), 10) + 20) * pps); }
function tickStep() { return [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * pps >= 56) || 1200; }
const fxNames = (c) => (c.fx || []).map((f) => (EFFECTS[EFFECT_INDEX[f.type]] || {}).label).filter(Boolean);
let RH = 60;
function stripHTML(c, m, w) {
  const tw = Math.max(16, RH * (m.spriteAR || 16 / 9)); const n = Math.min(80, Math.max(1, Math.ceil(w / tw))); const step = w / n;
  let h = '';
  for (let i = 0; i < n; i++) {
    const mt = mediaTime(c, c.start + (i + 0.5) * step / pps); const idx = clamp(Math.floor(mt / (m.duration || 1) * STRIP_N), 0, STRIP_N - 1);
    h += `<i class="fs" style="left:${(i * step).toFixed(1)}px;width:${Math.ceil(step) + 1}px;background-image:url('${m.sprite}');background-size:${(tw * STRIP_N).toFixed(1)}px 100%;background-position:${(-idx * tw + (step - tw) / 2).toFixed(1)}px 0"></i>`;
  }
  return h;
}
function clipHTML(c) {
  const m = mediaOf(c); const missing = !!(c.media && (!m || m.missing));
  const w = Math.max(4, c.dur * pps);
  const strip = c.kind === 'video' && m && m.sprite && !missing;
  const thumb = !strip && (c.kind === 'video' || c.kind === 'image') && m && m.thumb && !missing;
  const bg = thumb ? `background-image:url('${m.thumb}');background-color:#222` : strip ? 'background-color:#222' : `background-color:${c.color}`;
  const label = c.live ? REC.label() : missing ? 'Missing · ' + c.media.name : c.kind === 'text' ? c.text : c.kind === 'audio' ? c.media.name : c.kind === 'adjust' ? ['Adjustment', ...fxNames(c)].join(' · ') : (thumb || strip ? '' : (c.media ? c.media.name : ''));
  const graded = c.kind !== 'adjust' && VISUAL(c) && needsGrade(c.grade, c.fx);
  const sel = SELS.has(c.id);
  let inner = strip ? stripHTML(c, m, w) : '';
  if (c.kind === 'audio' && m && !missing) inner += `<canvas class="wf" data-wf="${c.id}"></canvas>`;
  inner += `<span class="badge">${BADGE[c.kind]}</span>${label ? `<span class="lbl">${esc(label)}</span>` : ''}`;
  if (c.speed !== 1 || c.reverse) inner += `<span class="spd">${c.reverse ? '◀ ' : ''}${c.speed !== 1 ? +c.speed.toFixed(2) + '×' : ''}</span>`;
  if (c.fadeIn > 0) inner += `<i class="fade l" style="width:${c.fadeIn * pps}px"></i>`;
  if (c.fadeOut > 0) inner += `<i class="fade r" style="width:${c.fadeOut * pps}px"></i>`;
  if (!stBar.phone && c.kind !== 'adjust' && w > 30) inner += `<i class="fh l" style="left:${clamp(c.fadeIn * pps - 4.5, 0, w - 9)}px" title="페이드 인"></i><i class="fh r" style="right:${clamp(c.fadeOut * pps - 4.5, 0, w - 9)}px" title="페이드 아웃"></i>`;
  if (!stBar.phone && (c.kind === 'audio' || (c.kind === 'video' && sel))) inner += `<i class="gl" style="top:${(1 - clamp((c.props.volume ?? 100) / 100, 0, 1)) * 100}%" title="볼륨 ${Math.round(c.props.volume ?? 100)}"></i>`;
  if (sel && hasKf(c)) inner += `<div class="kfs">${kfTimes(c).filter((t) => t <= c.dur + 1e-3).map((t) => `<i class="kd" data-kt="${t}" style="left:${t * pps}px" title="키프레임 ${fmtT(c.start + t)}"></i>`).join('')}</div>`;
  inner += '<i class="h l"></i><i class="h r"></i>';
  return `<div class="clip k-${c.kind}${c.live ? ' live' : ''}${sel ? ' sel' : ''}${missing ? ' missing' : ''}${graded ? ' graded' : ''}${c.link ? ' linked' : ''}${w < tlScroll.clientWidth * 0.6 ? ' fit' : ''}" data-id="${c.id}" style="left:${c.start * pps}px;width:${w}px;${bg}">${inner}</div>`;
}
// 테이블의 키프레임 다이아: 클릭 = 그 시점으로, 끌기 = 그 시점의 키 전부 시간 이동
function kfDrag(e, c, el) {
  const t0 = +el.dataset.kt, x0 = e.clientX, base = clone(c.kf), before = snap(); let moved = false, nt = t0;
  if (trackOf(c).lock) { setT(c.start + t0); return; }
  el.setPointerCapture(e.pointerId);
  el.onpointermove = (ev) => {
    if (!moved && Math.abs(ev.clientX - x0) < 3) return; moved = true;
    nt = +clamp(t0 + (ev.clientX - x0) / pps, 0, c.dur).toFixed(4); if (UI.snap && Math.abs(c.start + nt - T) * pps < 6) nt = +(T - c.start).toFixed(4);
    c.kf = {}; for (const k in base) { c.kf[k] = base[k].filter((q) => Math.abs(q.t - t0) > 1e-3 && Math.abs(q.t - nt) > kfTol()).concat(base[k].filter((q) => Math.abs(q.t - t0) <= 1e-3).map((q) => ({ ...q, t: nt }))).sort((a, b) => a.t - b.t); }
    el.style.left = nt * pps + 'px'; requestRender();
  };
  el.onpointerup = el.onpointercancel = () => {
    el.onpointermove = el.onpointerup = el.onpointercancel = null;
    if (moved) { if (snap() !== before) pushUndo(before); changed(); } else setT(c.start + t0);
  };
}
function transHTML(tr) {
  const v = transValid(tr); if (!v) return '';
  const lab = (TRANSITIONS.find((x) => x[0] === tr.type) || [, ''])[1];
  return `<div class="tr${TRSEL === tr.id ? ' sel' : ''}" data-tr="${tr.id}" style="left:${(v.cut - v.d / 2) * pps}px;width:${Math.max(10, v.d * pps)}px" title="${esc(lab)} · ${v.d.toFixed(1)}s"><span>${esc(lab)}</span></div>`;
}
const TK_BTN = { hide: [IC.eye, IC.eyeOff, '숨기기'], mute: [IC.speaker, IC.muted, '음소거'], solo: ['S', 'S', '솔로'], lock: [IC.unlock, IC.lock, '잠금'] };
function headHTML(tr, i) {
  if (stBar.phone) { // short head: name and what is switched on; a tap opens its menu (headMenu)
    const st = ['hide', 'mute', 'solo', 'lock'].filter((k) => tr[k]).map((k) => TK_BTN[k][1]).join('');
    return `<div class="tl-head" role="button" style="--tc:${tr.color}" data-ti="${i}" aria-label="${esc(tr.name || '')}"><span class="tn">${esc(tr.name || (tr.kind === 'audio' ? 'A' : 'V'))}</span>${st ? `<span class="tbs">${st}</span>` : ''}</div>`;
  }
  const keys = tr.kind === 'audio' ? ['mute', 'solo', 'lock'] : ['hide', 'mute', 'lock'];
  const btns = keys.map((k) => `<button data-tk="${k}" class="${tr[k] ? 'on' : ''}${k === 'solo' ? ' solo' : ''}" title="${TK_BTN[k][2]}" aria-pressed="${!!tr[k]}">${tr[k] ? TK_BTN[k][1] : TK_BTN[k][0]}</button>`).join('');
  return `<div class="tl-head" style="--tc:${tr.color}" data-ti="${i}"><span class="tn" title="Double-click to rename">${esc(tr.name || (tr.kind === 'audio' ? 'Audio' : 'Video'))}</span><span class="tbs">${btns}</span></div>`;
}
function renderTimeline() {
  if (!P || !LAY.timeline) return;
  const lw = laneWidth();
  tlInner.style.width = HW + lw + 'px'; tlTicks.style.width = lw + 'px';
  const step = tickStep(); let th = '';
  for (let i = 0; i * step * pps < lw; i++) { const t = i * step; th += `<span style="left:${t * pps}px">${step < 1 && t % 1 ? t.toFixed(step < 0.5 ? 2 : 1) + 's' : fmt(t)}</span>`; }
  if (P.range) th += `<div class="rng" style="left:${P.range.in * pps}px;width:${(P.range.out - P.range.in) * pps}px"></div>`;
  th += P.markers.map((mk) => `<b class="mk" data-mk="${mk.id}" style="left:${mk.t * pps}px;--mc:${mk.color || '#f2a81d'}" title="${esc(mk.name || 'Marker')} · ${fmtT(mk.t)}">${mk.name ? `<em>${esc(mk.name)}</em>` : ''}</b>`).join('');
  tlTicks.innerHTML = th;
  const avail = tlScroll.clientHeight - RULER_H - ADD_H;
  RH = clamp(Math.floor(avail / P.tracks.length * 100) / 100, stBar.phone ? 40 : 38, 200); // the tracks fill the panel
  tlInner.style.setProperty('--rh', RH + 'px');
  tlRows.innerHTML = P.tracks.map((tr, i) => {
    const clips = P.clips.filter((c) => c.track === tr.id);
    const trs = tr.kind === 'audio' ? '' : P.transitions.filter((x) => { const c = clipById(x.a); return c && c.track === tr.id; }).map(transHTML).join('');
    return `<div class="tl-row k-${tr.kind}${tr.lock ? ' locked' : ''}${tr.hide ? ' hidden-tk' : ''}${tr.mute ? ' muted-tk' : ''}" data-ti="${i}">${headHTML(tr, i)}<div class="tl-lane" style="width:${lw}px">${clips.map(clipHTML).join('')}${trs}</div></div>`;
  }).join('');
  tlMarks.innerHTML = P.markers.map((mk) => `<i style="left:${HW + mk.t * pps}px;--mc:${mk.color || '#f2a81d'}"></i>`).join('') + (P.range ? `<b style="left:${HW + P.range.in * pps}px;width:${(P.range.out - P.range.in) * pps}px"></b>` : '');
  for (const c of P.clips) { const m = mediaOf(c); if (!m) continue; if (c.kind === 'video') needStrip(m); if (c.kind === 'audio') needPeaks(m); }
  drawWaves();
  placePlayhead(); updateBar();
}
function drawWaves() {
  for (const cv of $$('canvas.wf', tlRows)) {
    const c = clipById(cv.dataset.wf); const m = c && mediaOf(c); if (!m || !m.peaks || !m.peaks.length) continue;
    const r = cv.getBoundingClientRect(); const W = Math.max(1, Math.min(4000, Math.round(r.width))), H = Math.max(1, Math.round(r.height));
    cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.fillStyle = 'rgba(70,30,60,.42)';
    const vol = clamp((c.props.volume ?? 100) / 100, 0, 1), mid = H / 2;
    for (let i = 0; i < W; i++) {
      const t = c.start + (i + 0.5) / W * c.dur; const mt = mediaTime(c, t);
      const pk = m.peaks[Math.min(m.peaks.length - 1, Math.floor(mt * m.peakRate))] || 0;
      const a = Math.max(0.5, pk * vol * fadeK(c, t) * (H * 0.42)); x.fillRect(i, mid - a, 1, a * 2);
    }
  }
}
function markSel() {
  $$('.clip', tlRows).forEach((el) => el.classList.toggle('sel', SELS.has(el.dataset.id)));
  $$('.tr', tlRows).forEach((el) => el.classList.toggle('sel', el.dataset.tr === TRSEL));
  phoneBar();
}
function setSel(ids, primary) {
  endEdit(); TRSEL = null; SELS = new Set(ids); SEL = primary !== undefined && SELS.has(primary) ? primary : ([...SELS].pop() || null);
  const needGain = !stBar.phone && P && P.clips.some((c) => c.kind === 'video' && (SELS.has(c.id) !== !!$(`.clip[data-id="${c.id}"] .gl`, tlRows)));
  if (needGain) renderTimeline(); else markSel();
  renderProps(); requestRender();
}
const linkedIds = (ids) => { const s = new Set(ids); if (!UI.link) return s; const ls = new Set(P.clips.filter((c) => s.has(c.id) && c.link).map((c) => c.link)); for (const c of P.clips) if (c.link && ls.has(c.link)) s.add(c.id); return s; };
function select(id) { const ids = id ? [...linkedIds([id])] : []; if (SEL === id && SELS.size === ids.length && !TRSEL) return; setSel(ids, id); }
function toggleSel(id) { const s = new Set(SELS); const g = linkedIds([id]); const add = !s.has(id); for (const x of g) add ? s.add(x) : s.delete(x); setSel([...s], add ? id : undefined); }
function selectTrans(id) { endEdit(); SELS = new Set(); SEL = null; TRSEL = id; markSel(); renderProps(); requestRender(); }
const laneT = (lane, clientX) => (clientX - lane.getBoundingClientRect().left) / pps;
function rowAt(clientY) {
  const rows = $$('.tl-row', tlRows); if (!rows.length) return 0;
  for (let i = 0; i < rows.length; i++) { const r = rows[i].getBoundingClientRect(); if (clientY < r.bottom) return i; }
  return rows.length - 1;
}
function snapEdges(ex) {
  const e = [0, T]; for (const c of P.clips) if (!exHas(ex, c.id)) e.push(c.start, c.start + c.dur);
  for (const mk of P.markers) e.push(mk.t); if (P.range) e.push(P.range.in, P.range.out);
  return e;
}
function snapTo(v, edges) { if (!UI.snap) return v; const th = 8 / pps; let best = v, bd = th; for (const e of edges) { const d = Math.abs(e - v); if (d < bd) { bd = d; best = e; } } return best; }
const editPoints = () => [...new Set([0, ...P.clips.flatMap((c) => [c.start, c.start + c.dur]), ...P.markers.map((m) => m.t)])].sort((a, b) => a - b);
function jumpEdit(dir) { const pts = editPoints(); const t = dir > 0 ? pts.find((x) => x > T + 1e-3) : [...pts].reverse().find((x) => x < T - 1e-3); if (t !== undefined) setT(t); }

// ruler: playhead, markers (drag · double-click = rename · right-click = menu)
$('#tlRuler').addEventListener('pointerdown', (e) => {
  if (!P || e.button > 0) return; const el = e.currentTarget;
  const mkEl = e.target.closest('.mk');
  if (mkEl) {
    const mk = P.markers.find((m) => m.id === mkEl.dataset.mk); if (!mk) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId); const before = snap(), x0 = e.clientX, t0m = mk.t; let moved = false;
    el.onpointermove = (ev) => { if (!moved && Math.abs(ev.clientX - x0) < 3) return; moved = true; mk.t = Math.max(0, snapTo(t0m + (ev.clientX - x0) / pps, snapEdges(null).filter((v) => v !== t0m))); mkEl.style.left = mk.t * pps + 'px'; };
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; if (moved) { pushUndo(before); changed(); } else { lastMk = { id: mk.id, at: performance.now() }; setT(mk.t); } };
    return;
  }
  el.setPointerCapture(e.pointerId);
  const mv = (ev) => setT((ev.clientX - tlTicks.getBoundingClientRect().left) / pps);
  mv(e); el.onpointermove = mv; el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; };
});
let lastMk = null; // 포인터 캡처 때문에 dblclick 대상이 눈금자가 되므로 마지막으로 누른 마커를 기억
function renameMarker(mk) { const v = prompt('Marker name', mk.name || ''); if (v === null) return; edit(() => { mk.name = v.trim().slice(0, 40); }); }
$('#tlRuler').addEventListener('dblclick', (e) => {
  const el = e.target.closest('.mk'); const id = el ? el.dataset.mk : lastMk && performance.now() - lastMk.at < 700 ? lastMk.id : null;
  const mk = id && P.markers.find((m) => m.id === id); if (mk) renameMarker(mk);
});
const MK_COLORS = ['#f2a81d', '#e5484d', '#30a46c', '#3e63dd', '#8e4ec6'];
$('#tlRuler').addEventListener('contextmenu', (e) => {
  const el = e.target.closest('.mk'); if (!el || !P) return; e.preventDefault();
  const mk = P.markers.find((m) => m.id === el.dataset.mk); if (!mk) return;
  popMenu(e.clientX, e.clientY, [
    { label: 'Rename', fn: () => renameMarker(mk) },
    { label: 'Next color', fn: () => edit(() => { mk.color = MK_COLORS[(MK_COLORS.indexOf(mk.color) + 1) % MK_COLORS.length]; }) },
    { sep: true },
    { label: 'Delete marker', del: true, fn: () => edit(() => { P.markers = P.markers.filter((m) => m !== mk); }) },
  ]);
});
function addMarker(t = T) {
  if (P.markers.some((m) => Math.abs(m.t - t) < 0.5 / P.fps)) return;
  edit(() => { P.markers.push({ id: uid(), t, name: '', color: MK_COLORS[0] }); P.markers.sort((a, b) => a.t - b.t); });
}
function setRange(k) {
  const r = P.range ? { ...P.range } : { in: 0, out: duration() };
  r[k] = T; if (r.out <= r.in) { if (k === 'in') r.out = Math.max(duration(), r.in + 1); else r.in = 0; }
  edit(() => { P.range = r.out > r.in ? r : null; });
}

// 트랙 헤더 버튼: 숨김 · 음소거 · 솔로 · 잠금
tlRows.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tk]'); if (!b || !P) return;
  const tr = P.tracks[+b.closest('.tl-head').dataset.ti]; const k = b.dataset.tk;
  edit(() => { tr[k] = !tr[k]; });
  if (playing) syncPlaying(T, false, rate);
});
// 블레이드 도구: 마우스 위치 선
const tlBlade = $('#tlBlade');
tlRows.addEventListener('pointermove', (e) => {
  if (UI.tool !== 'blade' || !P) { tlBlade.hidden = true; return; }
  const lane = e.target.closest('.tl-lane'); if (!lane) { tlBlade.hidden = true; return; }
  let t = laneT(lane, e.clientX); if (UI.snap && Math.abs(t - T) * pps < 8) t = T;
  tlBlade.hidden = false; tlBlade.style.left = HW + t * pps + 'px';
});
tlRows.addEventListener('pointerleave', () => { tlBlade.hidden = true; });

// clips: select (Shift/Ctrl 클릭 = 추가·해제), move (선택 전체), trim, fade, gain; Alt = roll(가장자리)·slip(몸통)
tlRows.addEventListener('pointerdown', (e) => {
  if (!P || e.button > 0) return;
  const head = e.target.closest('.tl-head');
  if (!stBar.finger(e)) { if (!head) clipDown(e); return; }
  // finger: a swipe scrolls, a tap picks, resting on a clip (or a picked clip that fits the screen) drags it
  if (head) { stBar.tap(e, () => headMenu(head)); return; }
  const trEl = e.target.closest('.tr'), clipEl = e.target.closest('.clip'), lane = e.target.closest('.tl-lane');
  if (trEl) stBar.tap(e, () => selectTrans(trEl.dataset.tr));
  else if (!clipEl) { if (lane) stBar.tap(e, () => { select(null); setT(laneT(lane, e.clientX)); }); }
  else if (clipEl.classList.contains('sel') && (e.target.matches('.h') || clipEl.classList.contains('fit'))) clipDown(e);
  else stBar.hold(e, clipDown, () => { select(clipEl.dataset.id); renderTimeline(); });
});
function clipDown(e) {
  const trEl = e.target.closest('.tr'); if (trEl) { e.preventDefault(); selectTrans(trEl.dataset.tr); return; }
  let clipEl = e.target.closest('.clip');
  const lane = e.target.closest('.tl-lane');
  const addKey = e.shiftKey || e.ctrlKey || e.metaKey;
  if (!clipEl) { if (lane) { if (!addKey) select(null); setT(laneT(lane, e.clientX)); } return; }
  e.preventDefault();
  const c = P.clips.find((x) => x.id === clipEl.dataset.id); if (!c) return;
  const locked = !!trackOf(c).lock;
  if (UI.tool === 'blade' && !locked) { let t = laneT(lane, e.clientX); if (UI.snap && Math.abs(t - T) * pps < 8) t = T; bladeAt(c, t); return; }
  if (addKey) { toggleSel(c.id); return; }
  if (e.target.classList.contains('kd')) { kfDrag(e, c, e.target); return; }
  const cl = e.target.classList;
  const mode = cl.contains('h') ? (cl.contains('l') ? 'l' : 'r') : cl.contains('fh') ? (cl.contains('l') ? 'fi' : 'fo') : cl.contains('gl') ? 'gain' : 'move';
  const group = mode === 'move' && SELS.has(c.id) && SELS.size > 1;
  if (group) { if (SEL !== c.id) { SEL = c.id; renderProps(); } } else if (!(SELS.has(c.id) && mode !== 'move')) select(c.id);
  if (locked) return;
  if (!clipEl.isConnected) clipEl = $(`.clip[data-id="${c.id}"]`, tlRows); // 선택하면서 타임라인을 다시 그린 경우
  if (!clipEl) return;
  const before = snap(); const s0 = c.start, d0 = c.dur, i0 = c.in, x0 = e.clientX, y0 = e.clientY, sp = c.speed || 1, mdur = timed(c) && c.media.duration ? c.media.duration : Infinity;
  const alt = e.altKey;
  const moving = group ? selClips() : [c];
  const ex = new Set(moving.map((x) => x.id));
  const starts = new Map(moving.map((x) => [x.id, x.start])), rows0 = new Map(moving.map((x) => [x.id, trackIndex(x.track)]));
  const minStart = Math.min(...starts.values());
  const edges = snapEdges(ex); let moved = false;
  const ti0 = trackIndex(c.track); let dr = 0;
  clipEl.setPointerCapture(e.pointerId);
  const sameTrack = P.clips.filter((x) => x.id !== c.id && x.track === c.track);
  const lo = Math.max(0, ...sameTrack.filter((x) => x.start + x.dur <= s0 + 1e-6).map((x) => x.start + x.dur));
  const hi = Math.min(Infinity, ...sameTrack.filter((x) => x.start >= s0 + d0 - 1e-6).map((x) => x.start));
  // roll: 붙어 있는 이웃과 자르는 점을 함께 옮긴다
  const nb = alt && (mode === 'l' || mode === 'r') ? sameTrack.find((x) => mode === 'r' ? Math.abs(x.start - (s0 + d0)) < 0.002 : Math.abs(x.start + x.dur - s0) < 0.002) : null;
  const rollOk = nb && !nb.reverse && !c.reverse;
  const nb0 = nb && { start: nb.start, dur: nb.dur, in: nb.in };
  const nbEl = nb && $(`.clip[data-id="${nb.id}"]`, tlRows);
  const els = new Map(moving.map((x) => [x.id, x.id === c.id ? clipEl : $(`.clip[data-id="${x.id}"]`, tlRows)]));
  const box = clipEl.getBoundingClientRect(); const kf0 = hasKf(c) ? clone(c.kf) : null;
  const kindOK = (x, ti) => { const tk = P.tracks[ti]; return tk && !tk.lock && fitsTrack(x.kind, tk); };
  clipEl.onpointermove = (ev) => {
    if (stBar.multi()) return;
    const dx = ev.clientX - x0, dy = ev.clientY - y0;
    if (!moved && Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    moved = true; const dt = dx / pps;
    if (mode === 'move' && alt && timed(c)) { // slip
      c.in = clamp(i0 + (c.reverse ? dt : -dt) * sp, 0, Math.max(0, mdur - d0 * sp));
      refreshClipEl(clipEl, c);
    } else if (mode === 'move') {
      let s = s0 + dt; const se = snapTo(s, edges), ee = snapTo(s + d0, edges);
      if (se !== s) s = se; else if (ee !== s + d0) s = ee - d0;
      const shift = Math.max(s - s0, -minStart);
      const r = rowAt(ev.clientY) - ti0;
      const lanes = $$('.tl-lane', tlRows);
      for (const x of moving) {
        x.start = starts.get(x.id) + shift; const el = els.get(x.id); if (!el) continue;
        el.style.left = x.start * pps + 'px';
        if (r !== dr) { const ti = rows0.get(x.id) + r; lanes[kindOK(x, ti) ? ti : rows0.get(x.id)].appendChild(el); }
      }
      dr = r;
    } else if (mode === 'fi' || mode === 'fo') {
      const px = mode === 'fi' ? ev.clientX - box.left : box.right - ev.clientX;
      const v = clamp(Math.round(px / pps * 10) / 10, 0, c.dur - (mode === 'fi' ? c.fadeOut : c.fadeIn));
      if (mode === 'fi') c.fadeIn = v; else c.fadeOut = v;
      refreshClipEl(clipEl, c);
    } else if (mode === 'gain') {
      const vol = Math.round(clamp(100 * (1 - (ev.clientY - box.top) / box.height), 0, 100)); kset(c, 'p.volume', vol);
      const g = $('.gl', clipEl); if (g) { g.style.top = (100 - vol) + '%'; g.title = '볼륨 ' + vol; } drawWaves(); updatePropInputs();
    } else if (rollOk) {
      const cut0 = mode === 'r' ? s0 + d0 : s0; const a = mode === 'r' ? c : nb, b = mode === 'r' ? nb : c;
      const a0 = mode === 'r' ? { start: s0, dur: d0, in: i0 } : nb0, b0 = mode === 'r' ? nb0 : { start: s0, dur: d0, in: i0 };
      const amax = timed(a) && a.media.duration ? a0.start + (a.media.duration - a0.in) / (a.speed || 1) : Infinity;
      const bmin = timed(b) ? b0.start - b0.in / (b.speed || 1) : -Infinity;
      const cut = clamp(snapTo(cut0 + dt, edges), Math.max(a0.start + 0.1, bmin), Math.min(b0.start + b0.dur - 0.1, amax));
      a.dur = cut - a0.start; b.start = cut; b.dur = b0.start + b0.dur - cut; if (timed(b)) b.in = Math.max(0, b0.in + (cut - b0.start) * (b.speed || 1));
      for (const [x, el] of [[a, mode === 'r' ? clipEl : nbEl], [b, mode === 'r' ? nbEl : clipEl]]) if (el) { el.style.left = x.start * pps + 'px'; el.style.width = x.dur * pps + 'px'; }
    } else if (mode === 'l') {
      let s = snapTo(s0 + dt, edges);
      const minS = Math.max(lo, timed(c) ? (c.reverse ? s0 + d0 - (mdur - i0) / sp : s0 - i0 / sp) : 0);
      s = clamp(s, minS, s0 + d0 - 0.1);
      c.start = s; c.dur = s0 + d0 - s; if (timed(c) && !c.reverse) c.in = Math.max(0, i0 + (s - s0) * sp);
      if (kf0) shiftKeys(c, kf0, s0 - s);
      clipEl.style.left = c.start * pps + 'px'; clipEl.style.width = c.dur * pps + 'px';
    } else {
      let end = snapTo(s0 + d0 + dt, edges);
      const maxE = timed(c) ? (c.reverse ? s0 + d0 + i0 / sp : s0 + (mdur - i0) / sp) : Infinity;
      end = clamp(end, s0 + 0.1, Math.min(hi, maxE));
      c.dur = end - s0; if (timed(c) && c.reverse) c.in = Math.max(0, i0 + (d0 - c.dur) * sp);
      clipEl.style.width = c.dur * pps + 'px';
    }
    requestRender(); if (!playing) syncPaused();
  };
  clipEl.onpointerup = clipEl.onpointercancel = () => {
    clipEl.onpointermove = clipEl.onpointerup = clipEl.onpointercancel = null;
    if (!moved) return;
    if (mode === 'move' && !alt) {
      // 겹치지 않는 곳으로: 먼저 목표 트랙에 두고(종류가 맞고 잠기지 않은), 남과 겹치면 빈 트랙
      for (const x of moving) { const ti = rows0.get(x.id) + dr; if (kindOK(x, ti)) x.track = P.tracks[ti].id; }
      for (const x of moving) { const ti = trackIndex(x.track); const others = new Set([x.id]); if (overlaps(ti, x.start, x.dur, others)) x.track = P.tracks[freeTrack(ti, x.start, x.dur, others, x.kind)].id; }
    }
    if (snap() !== before) pushUndo(before);
    changed();
  };
}
function refreshClipEl(el, c) { const nc = document.createElement('div'); nc.innerHTML = clipHTML(c); el.replaceChildren(...nc.firstChild.childNodes); drawWaves(); }
tlRows.addEventListener('dblclick', (e) => {
  if (!P) return;
  const head = e.target.closest('.tl-head'); if (head) { if (!e.target.closest('[data-tk]')) renameTrack(+head.dataset.ti); return; }
  const clipEl = e.target.closest('.clip');
  if (clipEl) { const c = selClip(); if (c && c.kind === 'text') { showProps(); ppTab = 'basic'; renderProps(); const ta = $('#props [data-k=text]'); if (ta) { ta.focus(); ta.select(); } } return; }
  const lane = e.target.closest('.tl-lane'); if (!lane || UI.tool === 'blade' || stBar.phone) return;
  addTextAt(+lane.parentElement.dataset.ti, Math.max(0, laneT(lane, e.clientX)));
});
function addTextAt(ti, t, preset) {
  let c; edit(() => { c = addClip('text', ti, t); if (preset) applyTextPreset(c, preset); }); ppTab = 'basic'; select(c.id); if (stBar.phone) showProps();
  const ta = $('#props [data-k=text]'); if (ta) { ta.focus(); ta.select(); }
  return c;
}
function applyTextPreset(c, id) {
  const pr = TEXT_PRESETS.find((x) => x.id === id); if (!pr) return;
  const d = defaultProps('text'); const q = pr.p || {};
  Object.assign(c.props, { ...TEXT_DEFAULT, size: d.size, x: d.x, y: d.y });
  for (const [k, v] of Object.entries(q)) {
    if (k === 'sizeK') c.props.size = Math.round(P.h * v); else if (k === 'x') c.props.x = Math.round(P.w * v); else if (k === 'y') c.props.y = Math.round(P.h * v); else c.props[k] = v;
  }
  if (pr.text && (!c.text || c.text === 'Text')) c.text = pr.text;
  c.anim = { in: 'none', out: 'none', inD: 0.5, outD: 0.5, ...(pr.anim || {}) };
}
function addAdjust(ti = 0, t = T, setup) {
  let c; edit(() => { c = addClip('adjust', ti, t); if (setup) setup(c); });
  if (!stBar.phone) showProps(); // on a phone the effects stay open to try the next one
  if (ppTab === 'basic') ppTab = 'preset'; select(c.id); renderProps();
  return c;
}
tlRows.addEventListener('contextmenu', (e) => {
  if (!P) return; if (stBar.phone && e.pointerType !== 'mouse') { e.preventDefault(); return; } // a resting finger drags
  const head = e.target.closest('.tl-head');
  if (head) {
    e.preventDefault(); const ti = +head.dataset.ti;
    popMenu(e.clientX, e.clientY, [
      { label: 'Rename', fn: () => renameTrack(ti) },
      { label: 'Add video track', fn: () => edit(() => addTrack('video')) },
      { label: 'Add audio track', fn: () => edit(() => addTrack('audio')) },
      { sep: true },
      { label: 'Delete track', del: true, disabled: P.tracks.length <= 1, fn: () => delTrack(ti) },
    ]);
    return;
  }
  const trEl = e.target.closest('.tr');
  if (trEl) { e.preventDefault(); selectTrans(trEl.dataset.tr); popMenu(e.clientX, e.clientY, [{ label: 'Delete transition', key: 'Del', del: true, fn: delTrans }]); return; }
  const clipEl = e.target.closest('.clip');
  if (clipEl) {
    e.preventDefault(); if (!SELS.has(clipEl.dataset.id)) select(clipEl.dataset.id); else if (SEL !== clipEl.dataset.id) { SEL = clipEl.dataset.id; renderProps(); }
    popMenu(e.clientX, e.clientY, clipMenu());
    return;
  }
  const lane = e.target.closest('.tl-lane'); if (!lane) return;
  e.preventDefault();
  const ti = +lane.parentElement.dataset.ti, t = Math.max(0, laneT(lane, e.clientX));
  const gap = gapAt(ti, t);
  popMenu(e.clientX, e.clientY, [
    { label: 'Paste here', key: MOD + 'V', disabled: !readClipboard(), fn: () => pasteClips(readClipboard(), t, ti) },
    { label: 'Close gap', disabled: !gap, fn: () => closeGap(ti, t) },
    { sep: true },
    { label: 'Add text', fn: () => addTextAt(ti, t) },
    { label: 'Add adjustment layer', fn: () => addAdjust(ti, t) },
    { label: 'Add marker', key: 'M', fn: () => addMarker(t) },
  ]);
});
function clipMenu() {
  const c = selClip(); if (!c) return [];
  const cs = selClips(); const canSplit = cs.some((x) => T > x.start + 0.05 && T < x.start + x.dur - 0.05);
  const vis = cs.some(VISUAL);
  const allLinked = cs.length > 1 && cs.every((x) => x.link && x.link === cs[0].link);
  return [
    { label: 'Copy', key: MOD + 'C', fn: () => copySel(false) },
    { label: 'Cut', key: MOD + 'X', fn: () => copySel(true) },
    { label: 'Paste', key: MOD + 'V', disabled: !readClipboard(), fn: () => pasteClips(readClipboard()) },
    { sep: true },
    { label: 'Copy look', key: MOD + 'Alt+C', disabled: !VISUAL(c), fn: copyLook },
    { label: 'Paste look', key: MOD + 'Alt+V', disabled: !vis || !readLook(), fn: pasteLook },
    { sep: true },
    { label: 'Split at playhead', key: 'S', disabled: !canSplit, fn: splitSel },
    { label: 'Detach audio', disabled: c.kind !== 'video' || !c.media, fn: () => detachAudio(c) },
    { label: allLinked ? 'Unlink' : 'Link', key: MOD + 'L', disabled: cs.length < 2 && !c.link, fn: toggleLink },
    { label: 'Duplicate', key: MOD + 'D', fn: dupSel },
    { sep: true },
    { label: 'Ripple delete', key: 'Shift+Del', del: true, fn: rippleDelete },
    { label: cs.length > 1 ? `Delete ${cs.length} clips` : 'Delete', key: 'Del', del: true, fn: delSel },
  ];
}
function delTrack(ti) { edit(() => { const id = P.tracks[ti].id; P.clips = P.clips.filter((c) => c.track !== id); P.tracks.splice(ti, 1); pruneSel(); }); }
function renameTrack(ti) {
  const head = $$('.tl-head', tlRows)[ti]; if (!head) return;
  const tr = P.tracks[ti]; const tn = $('.tn', head); tn.innerHTML = `<input value="${esc(tr.name)}" maxlength="20" aria-label="Track name">`;
  const inp = tn.firstChild; inp.focus(); inp.select();
  let done = false;
  const fin = (ok) => { if (done) return; done = true; if (ok && inp.value !== tr.name) edit(() => { tr.name = inp.value.trim(); }); else renderTimeline(); };
  inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') fin(true); if (ev.key === 'Escape') fin(false); });
  inp.addEventListener('blur', () => fin(true));
}
$('#bAddTrack').addEventListener('click', (e) => { const r = e.currentTarget.getBoundingClientRect(); popMenu(r.left, r.bottom, [{ label: 'Video track', fn: () => edit(() => addTrack('video')) }, { label: 'Audio track', fn: () => edit(() => addTrack('audio')) }]); });
$('#bAddAdj').addEventListener('click', () => addAdjust(0, T));
// 파일·에셋을 트랙으로 끌어오기
tlRows.addEventListener('dragover', (e) => {
  const lane = e.target.closest('.tl-lane'); if (!lane) return;
  if (FP.drag || [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; $$('.tl-lane.drop').forEach((l) => l !== lane && l.classList.remove('drop')); lane.classList.add('drop'); }
});
tlRows.addEventListener('dragleave', (e) => { const lane = e.target.closest('.tl-lane'); if (lane && !lane.contains(e.relatedTarget)) lane.classList.remove('drop'); });
tlRows.addEventListener('drop', async (e) => {
  const lane = e.target.closest('.tl-lane'); if (!lane) return;
  e.preventDefault(); lane.classList.remove('drop');
  const ti = +lane.parentElement.dataset.ti; let t = Math.max(0, laneT(lane, e.clientX));
  if (FP.drag && FP.drag.asset) {
    const a = FP.drag; FP.drag = null; const ce = e.target.closest('.clip'); const onClip = ce && clipById(ce.dataset.id);
    dropAsset(a, ti, t, onClip); return;
  }
  const list = [];
  if (FP.drag) { const m = await entryMedia(FP.drag); if (m) list.push(m); FP.drag = null; }
  else for (const f of e.dataTransfer.files) { if (!kindOf(f.type, f.name)) continue; const m = await probe(f); SESSION.add(m.key); list.push(m); }
  for (const m of list) { const c = placeMedia(m, ti, t); if (c) t = c.start + c.dur; }
  if (LAY.files) renderAssets();
});
function dropAsset(a, ti, t, onClip) {
  if (a.asset === 'text') { addTextAt(ti, t, a.id); return; }
  if (a.asset === 'trans') { if (!addTransition(a.id, ti, t, 1.5)) toast('Drop it on a cut between two clips.'); return; }
  const vis = onClip && VISUAL(onClip) ? onClip : null;
  if (a.asset === 'fx') {
    if (vis) { edit(() => { vis.fx = (vis.fx || []).filter((f) => f.type !== a.id); vis.fx.push(newEffect(a.id)); }); select(vis.id); ppTab = 'vst'; renderProps(); }
    else addAdjust(ti, t, (c) => { c.fx = [newEffect(a.id)]; });
  } else if (a.asset === 'look') {
    const l = LOOKS.find((x) => x.id === a.id); if (!l) return;
    const set = (c) => { c.grade = { ...clone(l.g), mix: 100 }; if (a.id !== 'original') c.grade._p = a.id; };
    if (vis) { edit(() => set(vis)); select(vis.id); ppTab = 'preset'; renderProps(); } else addAdjust(ti, t, set);
  }
}
function placeMedia(m, ti, t) {
  if (!m || m.error) { toast('This file can’t be played in this browser.'); return null; }
  ensureSaved(m); let c;
  edit(() => { c = addClip(m.kind, ti, t, m); });
  select(c.id); return c;
}
// zoom (Ctrl/⌘ + wheel or pinch)
tlScroll.addEventListener('wheel', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0025), e.clientX);
}, { passive: false });
function zoom(f, clientX) { setZoom(pps * f, clientX); }
function setZoom(v, clientX) {
  const r = tlScroll.getBoundingClientRect(); const cx = clientX == null ? r.left + HW + (r.width - HW) / 2 : clientX;
  const tAt = (tlScroll.scrollLeft + cx - r.left - HW) / pps;
  pps = clamp(v, 4, 600); renderTimeline();
  tlScroll.scrollLeft = Math.max(0, tAt * pps - (cx - r.left - HW));
}

/* ================= edit toolbar ================= */
const TB = [
  ['select', IC.pointer, 'Select (V)'], ['blade', IC.blade, 'Blade (C)'], '|',
  ['split', IC.split, 'Split at playhead (S)'], ['ripple', IC.ripple, 'Ripple delete (Shift+Del)'], '|',
  ['snap', IC.magnet, 'Snap (N)'], ['link', IC.link, `Linked selection (${MOD}L links clips)`], '|',
  ['marker', IC.marker, 'Add marker (M)'], ['in', '<b>I</b>', 'Mark in (I)'], ['out', '<b>O</b>', 'Mark out (O)'],
];
function renderBar() {
  $('#tlBar').innerHTML = TB.map((b) => b === '|' ? '<i class="sep"></i>' : `<button class="tb" data-tb="${b[0]}" title="${b[2]}" aria-label="${b[2]}">${b[1]}</button>`).join('') +
    `<span class="grow"></span><span class="rng-t" id="tlRangeT"></span><button class="tb" data-tb="zout" title="Zoom out (-)" aria-label="Zoom out">−</button><input type="range" id="tlZoom" min="0" max="1000" aria-label="Zoom"><button class="tb" data-tb="zin" title="Zoom in (=)" aria-label="Zoom in">+</button>`;
  updateBar();
}
const zToV = (p) => Math.round(Math.log(p / 4) / Math.log(150) * 1000), vToZ = (v) => 4 * Math.pow(150, v / 1000);
function updateBar() {
  const bar = $('#tlBar'); if (!bar.firstChild || !P) return;
  for (const b of $$('[data-tb]', bar)) {
    const k = b.dataset.tb; const on = k === 'select' || k === 'blade' ? UI.tool === k : k === 'snap' ? UI.snap : k === 'link' ? UI.link : false;
    b.classList.toggle('on', on); if (k === 'select' || k === 'blade' || k === 'snap' || k === 'link') b.setAttribute('aria-pressed', String(on));
  }
  const z = $('#tlZoom'); if (z && document.activeElement !== z) z.value = zToV(pps);
  $('#tlRangeT').textContent = P.range ? `${fmtT(P.range.in)} – ${fmtT(P.range.out)}` : '';
  $('#tl').classList.toggle('blade', UI.tool === 'blade');
}
function setTool(t) { UI.tool = t; saveUI(); updateBar(); if (t !== 'blade') tlBlade.hidden = true; }
$('#tlBar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tb]'); if (!b || !P) return; const k = b.dataset.tb;
  if (k === 'select' || k === 'blade') setTool(k);
  else if (k === 'split') splitSel(); else if (k === 'ripple') rippleDelete();
  else if (k === 'snap' || k === 'link') { UI[k] = !UI[k]; saveUI(); updateBar(); }
  else if (k === 'marker') addMarker(); else if (k === 'in' || k === 'out') setRange(k);
  else if (k === 'zin') zoom(1.25); else if (k === 'zout') zoom(0.8);
});
$('#tlBar').addEventListener('input', (e) => { if (e.target.id === 'tlZoom') setZoom(vToZ(+e.target.value)); });

/* ================= clip ops + clipboard ================= */
const CB_KEY = 'epvideo-clipboard', LOOK_KEY = 'epvideo-look';
let CLIP = null, LOOK = null;
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
function clipData(cs) {
  const t0 = Math.min(...cs.map((c) => c.start));
  return { id: uid(), at: Date.now(), w: P.w, h: P.h, t0, end: Math.max(...cs.map((c) => c.start + c.dur)), items: cs.map((c) => ({ c: clone(c), ti: trackIndex(c.track) })) };
}
function copySel(cut) {
  const cs = selClips(); if (!cs.length) return null;
  const d = clipData(cs); CLIP = d; lsSet(CB_KEY, d);
  if (cut) edit(() => { const ids = new Set(cs.map((c) => c.id)); P.clips = P.clips.filter((c) => !ids.has(c.id)); SELS = new Set(); SEL = null; });
  toast(cut ? (cs.length > 1 ? `Cut ${cs.length} clips` : 'Cut') : (cs.length > 1 ? `Copied ${cs.length} clips` : 'Copied'));
  return d;
}
// 가장 최근 복사본 (이 탭 메모리 또는 다른 탭·프로젝트의 localStorage)
function readClipboard(id) {
  const ls = lsGet(CB_KEY);
  if (id) { if (CLIP && CLIP.id === id) return CLIP; if (ls && ls.id === id) return ls; }
  if (ls && ls.items && (!CLIP || ls.at > CLIP.at)) return ls;
  return CLIP;
}
async function pasteClips(d, at = T, tiBase = null) {
  if (!P || !d || !d.items || !d.items.length) return;
  const kx = P.w / (d.w || P.w), ky = P.h / (d.h || P.h);
  const minTi = Math.min(...d.items.map((i) => i.ti));
  const items = [...d.items].sort((a, b) => a.c.start - b.c.start);
  const relink = new Map();
  edit(() => {
    const ids = [];
    for (const it of items) {
      const c = migrateClip(clone(it.c)); c.id = uid();
      if (c.link) { if (!relink.has(c.link)) relink.set(c.link, uid()); c.link = relink.get(c.link); }
      c.start = Math.max(0, at + (c.start - d.t0));
      if (c.props && 'x' in c.props && (kx !== 1 || ky !== 1)) { c.props.x = Math.round(c.props.x * kx); c.props.y = Math.round(c.props.y * ky); if (c.kind === 'text') c.props.size = Math.max(1, Math.round(c.props.size * ky)); }
      const ti = clamp(tiBase == null ? it.ti : tiBase + (it.ti - minTi), 0, P.tracks.length - 1);
      c.track = P.tracks[freeTrack(ti, c.start, c.dur, null, c.kind)].id; P.clips.push(c); ids.push(c.id);
    }
    SELS = new Set(ids); SEL = ids[ids.length - 1];
  });
  if (P.clips.some((c) => c.media && !MEDIA.has(c.media.key))) { await loadProjectMedia(); renderTimeline(); syncPaused(); requestRender(); if (LAY.files) renderAssets(); }
}
const prefTrack = (kind) => { const i = P.tracks.findIndex((t) => fitsTrack(kind, t) && !t.lock && (kind === 'audio' || !/^text/i.test(t.name))); return i >= 0 ? i : 0; };
async function pasteFiles(files) {
  let t = T;
  for (const f of files) {
    const m = await probe(f); if (m.error) { toast('This file can’t be played in this browser.'); continue; }
    SESSION.add(m.key); const c = placeMedia(m, prefTrack(m.kind), t); if (c) t = c.start + c.dur;
  }
  if (LAY.files) renderAssets();
}
function pasteText(txt) {
  let c; edit(() => { c = addClip('text', 0, T); c.text = txt.slice(0, 2000); }); select(c.id);
}
function copyLook() {
  const c = selClip(); if (!VISUAL(c)) return;
  LOOK = { at: Date.now(), grade: clone(c.grade || {}), fx: clone(c.fx || []) }; lsSet(LOOK_KEY, LOOK); toast('Look copied');
}
function readLook() { const ls = lsGet(LOOK_KEY); return ls && (!LOOK || ls.at > LOOK.at) ? ls : LOOK; }
function pasteLook() {
  const lk = readLook(); const cs = selClips().filter(VISUAL); if (!lk || !cs.length) return;
  edit(() => { for (const c of cs) { c.grade = clone(lk.grade); c.fx = clone(lk.fx); } });
}
const unlocked = (c) => !trackOf(c).lock;
function delSel() {
  if (TRSEL) return delTrans();
  if (!SELS.size) return; const ids = new Set([...SELS].filter((id) => { const c = clipById(id); return c && unlocked(c); }));
  edit(() => { P.clips = P.clips.filter((x) => !ids.has(x.id)); SELS = new Set(); SEL = null; });
}
function delTrans() { const id = TRSEL; if (!id) return; edit(() => { P.transitions = P.transitions.filter((x) => x.id !== id); }); TRSEL = null; renderProps(); }
// 리플 삭제: 지우고 같은 트랙의 뒤 클립을 당겨 빈틈을 메운다
function rippleDelete() {
  const cs = selClips().filter(unlocked); if (!cs.length) return;
  edit(() => {
    const ids = new Set(cs.map((c) => c.id));
    for (const c of [...cs].sort((a, b) => b.start - a.start)) {
      P.clips = P.clips.filter((x) => x.id !== c.id);
      for (const x of P.clips) if (x.track === c.track && !ids.has(x.id) && x.start >= c.start + c.dur - 1e-6) x.start = Math.max(0, x.start - c.dur);
    }
    SELS = new Set(); SEL = null;
  });
}
function gapAt(ti, t) {
  const id = P.tracks[ti] && P.tracks[ti].id; if (!id) return null;
  const cs = P.clips.filter((c) => c.track === id);
  if (cs.some((c) => activeAt(c, t))) return null;
  const a = Math.max(0, ...cs.filter((c) => c.start + c.dur <= t + 1e-6).map((c) => c.start + c.dur));
  const b = Math.min(Infinity, ...cs.filter((c) => c.start > t - 1e-6).map((c) => c.start));
  return b < Infinity && b - a > 1e-3 ? { a, b } : null;
}
function closeGap(ti, t) {
  const g = gapAt(ti, t); if (!g || P.tracks[ti].lock) return; const id = P.tracks[ti].id;
  edit(() => { for (const c of P.clips) if (c.track === id && c.start >= g.b - 1e-6) c.start -= g.b - g.a; });
}
// 자르기 (속도·역재생·페이드·애니메이션·전환을 나눠 갖는다)
function splitClip(c, t) {
  const n = clone(c); n.id = uid(); const sp = c.speed || 1;
  n.start = t; n.dur = c.start + c.dur - t;
  if (timed(c)) { if (c.reverse) c.in = c.in + (c.start + c.dur - t) * sp; else n.in = c.in + (t - c.start) * sp; }
  c.dur = t - c.start;
  c.fadeOut = 0; n.fadeIn = 0; c.fadeIn = Math.min(c.fadeIn, c.dur); n.fadeOut = Math.min(n.fadeOut, n.dur);
  if (c.anim) { c.anim.out = 'none'; n.anim.in = 'none'; }
  splitKeys(c, n, t - c.start);
  for (const tr of P.transitions) if (tr.a === c.id) tr.a = n.id;
  P.clips.push(n); return n;
}
function splitAt(cs, t) {
  const targets = cs.filter((c) => unlocked(c) && t > c.start + 0.05 && t < c.start + c.dur - 0.05); if (!targets.length) return [];
  const relink = new Map(); const out = [];
  for (const c of targets) { const n = splitClip(c, t); if (c.link) { if (!relink.has(c.link)) relink.set(c.link, uid()); n.link = relink.get(c.link); } out.push(n); }
  return out;
}
function splitSel() {
  const cs = P.clips.filter((c) => linkedIds([...SELS]).has(c.id));
  if (!cs.some((c) => T > c.start + 0.05 && T < c.start + c.dur - 0.05)) return;
  edit(() => { const ns = splitAt(cs, T); const ids = ns.map((n) => n.id); SELS = new Set(ids); SEL = ids[ids.length - 1]; });
}
function bladeAt(c, t) {
  const cs = P.clips.filter((x) => linkedIds([c.id]).has(x.id));
  if (!(t > c.start + 0.05 && t < c.start + c.dur - 0.05)) return;
  edit(() => { splitAt(cs, t); });
}
function dupSel() { const cs = selClips(); if (!cs.length) return; const d = clipData(cs); pasteClips(d, d.end, null); }
// 영상의 소리를 오디오 트랙의 별도 클립으로 (서로 연결)
function detachAudio(c) {
  if (!c || c.kind !== 'video' || !c.media) return; let a;
  edit(() => {
    const ln = c.link || uid(); c.link = ln;
    const ti = freeTrack(P.tracks.findIndex((t) => t.kind === 'audio') >= 0 ? P.tracks.findIndex((t) => t.kind === 'audio') : 0, c.start, c.dur, null, 'audio');
    a = migrateClip({ id: uid(), track: P.tracks[ti].id, kind: 'audio', start: c.start, dur: c.dur, in: c.in, media: clone(c.media), props: { volume: c.props.volume ?? 100 }, color: TRACK_COLORS[3], text: '', speed: c.speed, reverse: c.reverse, fadeIn: c.fadeIn, fadeOut: c.fadeOut, link: ln });
    P.clips.push(a); c.props.volume = 0;
    SELS = new Set([c.id, a.id]); SEL = a.id;
  });
  return a;
}
function toggleLink() {
  const cs = selClips(); if (!cs.length) return;
  const all = cs.length > 1 && cs.every((x) => x.link && x.link === cs[0].link);
  edit(() => { if (all || cs.length < 2) for (const c of cs) c.link = null; else { const ln = uid(); for (const c of cs) c.link = ln; } });
  toast(all || cs.length < 2 ? 'Unlinked' : 'Linked');
}
// 전환: 트랙 ti(없으면 모든 트랙)에서 t 에 가장 가까운 자르는 점
function cutsOn(ti) {
  const out = [];
  for (const [i, tk] of P.tracks.entries()) {
    if ((ti != null && i !== ti) || tk.kind === 'audio' || tk.lock) continue;
    const cs = P.clips.filter((c) => c.track === tk.id && TRANS_OK(c)).sort((a, b) => a.start - b.start);
    for (let k = 1; k < cs.length; k++) if (Math.abs(cs[k - 1].start + cs[k - 1].dur - cs[k].start) < 0.002) out.push({ a: cs[k - 1], b: cs[k], t: cs[k].start });
  }
  return out;
}
function addTransition(type, ti, t, tol = Infinity) {
  let best = null; for (const cu of cutsOn(ti)) if (!best || Math.abs(cu.t - t) < Math.abs(best.t - t)) best = cu;
  if (!best || Math.abs(best.t - t) > tol) return null;
  let tr = P.transitions.find((x) => x.a === best.a.id && x.b === best.b.id);
  edit(() => {
    if (tr) tr.type = type;
    else { tr = { id: uid(), a: best.a.id, b: best.b.id, type, dur: Math.min(0.6, best.a.dur, best.b.dur) }; P.transitions.push(tr); }
  });
  selectTrans(tr.id); return tr;
}

/* ================= preview: pick + move + handles ================= */
const toProject = (e) => { const r = pv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * P.w, y: (e.clientY - r.top) / r.height * P.h }; };
function hitClip(c, pt) {
  c = evalClip(c, T); const p = c.props, b = clipBox(c), r = -(p.rot || 0) * Math.PI / 180;
  let dx = pt.x - p.x, dy = pt.y - p.y; const x = dx * Math.cos(r) - dy * Math.sin(r), y = dx * Math.sin(r) + dy * Math.cos(r);
  dx = x * (p.flipX ? -1 : 1) + p.x; dy = y * (p.flipY ? -1 : 1) + p.y;
  return dx >= b.x && dx <= b.x + b.w && dy >= b.y && dy <= b.y + b.h;
}
function handleDrag(e, c, pt) {
  const h = handlePts(c), th = (stBar.phone ? 22 : 11) * h.k, p = evalClip(c, T).props;
  const near = (q) => Math.hypot(q.x - pt.x, q.y - pt.y) < th;
  const mode = near(h.top) ? 'rot' : h.corners.some(near) ? 'scale' : null; if (!mode) return false;
  e.preventDefault(); pv.setPointerCapture(e.pointerId);
  const before = snap(), s0 = p.scale, d0 = Math.max(1, Math.hypot(pt.x - p.x, pt.y - p.y));
  let moved = false;
  pv.onpointermove = (ev) => {
    if (stBar.multi()) return; const q = toProject(ev); moved = true;
    if (mode === 'scale') kset(c, 'p.scale', clamp(Math.round(s0 * Math.hypot(q.x - p.x, q.y - p.y) / d0), 5, 1000));
    else { let a = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI + 90; if (a > 180) a -= 360; if (ev.shiftKey) a = Math.round(a / 15) * 15; kset(c, 'p.rot', Math.round(a)); }
    requestRender(); updatePropInputs();
  };
  pv.onpointerup = pv.onpointercancel = () => { pv.onpointermove = pv.onpointerup = pv.onpointercancel = null; if (moved && snap() !== before) { pushUndo(before); scheduleSave(); } requestRender(); };
  return true;
}
function maskPointer(e, c, pt) {
  const h = maskHandles(c), ev0 = h.e, k = P.w / pv.getBoundingClientRect().width || 1, th = (stBar.phone ? 22 : 10) * k;
  const near = (q) => Math.hypot(q.x - pt.x, q.y - pt.y) < th;
  const loc = (q) => projectToLocal(ev0, q);
  if (c.mask.type === 'pen' && penDraw) {
    e.preventDefault();
    if (h.pts.length >= 3 && near(h.pts[0])) { penDraw = false; renderProps(); requestRender(); return true; }
    const l = loc(pt); edit(() => { c.mask.pts = [...(c.mask.pts || []), [+l.u.toFixed(4), +l.v.toFixed(4)]]; }); return true;
  }
  let mode = null, idx = -1;
  if (c.mask.type === 'pen') { idx = h.pts.findIndex(near); if (idx >= 0) mode = 'pt'; }
  else { idx = h.corners.findIndex(near); if (idx >= 0) mode = 'corner'; else if (near(h.center)) mode = 'center'; }
  if (!mode) return false;
  e.preventDefault(); pv.setPointerCapture(e.pointerId);
  const before = snap(), m0 = { ...ev0.mask }, l0 = loc(pt); let moved = false;
  pv.onpointermove = (ev) => {
    const l = loc(toProject(ev)); moved = true;
    if (mode === 'pt') c.mask.pts[idx] = [+l.u.toFixed(4), +l.v.toFixed(4)];
    else if (mode === 'center') { kset(c, 'm.x', Math.round((m0.x + (l.u - l0.u) * 100) * 10) / 10); kset(c, 'm.y', Math.round((m0.y + (l.v - l0.v) * 100) * 10) / 10); }
    else { kset(c, 'm.w', Math.round(Math.abs(l.u * 100 - m0.x) * 20) / 10); kset(c, 'm.h', Math.round(Math.abs(l.v * 100 - m0.y) * 20) / 10); }
    requestRender(); updatePropInputs();
  };
  pv.onpointerup = pv.onpointercancel = () => { pv.onpointermove = pv.onpointerup = pv.onpointercancel = null; if (moved && snap() !== before) { pushUndo(before); scheduleSave(); } requestRender(); };
  return true;
}
pv.addEventListener('pointermove', (e) => {
  if (!P || pv.onpointermove) return;
  const mc = !playing && maskEditClip();
  if (mc) { if (mc.mask.type === 'pen' && penDraw) { pv.style.cursor = 'crosshair'; return; } const pt = toProject(e), h = maskHandles(mc), th = 10 * (P.w / pv.getBoundingClientRect().width || 1); const near = (q) => Math.hypot(q.x - pt.x, q.y - pt.y) < th; if ((h.pts || []).some(near) || (h.corners || []).some(near)) { pv.style.cursor = 'pointer'; return; } if (h.center && near(h.center)) { pv.style.cursor = 'move'; return; } } const hc = handleClip(); if (!hc) { pv.style.cursor = ''; return; }
  const pt = toProject(e), h = handlePts(hc), th = 11 * h.k; const near = (q) => Math.hypot(q.x - pt.x, q.y - pt.y) < th;
  pv.style.cursor = near(h.top) ? 'grab' : h.corners.some(near) ? 'nwse-resize' : '';
});
pv.addEventListener('pointerdown', (e) => {
  if (!P) return; const pt = toProject(e);
  if (AIX.picking) { // AI 효과의 대상 사람 고르기
    const pk = AIX.picking, c = P.clips.find((x) => x.id === pk.cid), f = c && (c.fx || []).find((x) => x.id === pk.fid); AIX.picking = null; e.preventDefault();
    if (c && f) { const l = projectToLocal(evalClip(c, T), pt); edit(() => { f.target = 'pick'; f.px = +clamp(l.u, 0, 1).toFixed(4); f.py = +clamp(l.v, 0, 1).toFixed(4); }); }
    renderProps(); return;
  }
  const mc = !playing && maskEditClip(); if (mc && maskPointer(e, mc, pt)) return;
  const hc = handleClip(); if (hc && handleDrag(e, hc, pt)) return;
  const pickable = (x) => x.kind !== 'audio' && x.kind !== 'adjust' && activeAt(x, T) && !trackOf(x).hide && hitClip(x, pt);
  let c = selClip(); if (!(c && pickable(c))) {
    c = null;
    for (let i = 0; i < P.tracks.length && !c; i++) { const id = P.tracks[i].id; const hits = P.clips.filter((x) => x.track === id && pickable(x)); if (hits.length) c = hits[hits.length - 1]; }
  }
  if (c && (e.shiftKey || e.ctrlKey || e.metaKey)) { toggleSel(c.id); return; }
  if (!c || !SELS.has(c.id) || SELS.size === 1) select(c ? c.id : null); else if (SEL !== c.id) { SEL = c.id; renderProps(); }
  if (!c || trackOf(c).lock) return;
  e.preventDefault(); pv.setPointerCapture(e.pointerId);
  const moving = selClips().filter((x) => x.props && 'x' in x.props && unlocked(x));
  const start = new Map(moving.map((x) => { const q = evalClip(x, T).props; return [x.id, [q.x, q.y]]; }));
  const before = snap(); const [x0, y0] = start.get(c.id); let moved = false;
  pv.onpointermove = (ev) => {
    if (stBar.multi()) return; const q = toProject(ev); let x = Math.round(x0 + q.x - pt.x), y = Math.round(y0 + q.y - pt.y);
    const th = 12 * P.w / pv.getBoundingClientRect().width;
    if (Math.abs(x - P.w / 2) < th) x = Math.round(P.w / 2); if (Math.abs(y - P.h / 2) < th) y = Math.round(P.h / 2);
    for (const m of moving) { const [a, b] = start.get(m.id); kset(m, 'p.x', a + x - x0); kset(m, 'p.y', b + y - y0); }
    moved = true; requestRender(); updatePropInputs();
  };
  pv.onpointerup = pv.onpointercancel = () => { pv.onpointermove = pv.onpointerup = pv.onpointercancel = null; if (moved) { pushUndo(before); scheduleSave(); } requestRender(); };
});
