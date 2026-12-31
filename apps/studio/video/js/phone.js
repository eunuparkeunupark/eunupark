'use strict';
/* Phone layout (body.phone, ../studio-bar.js), CapCut-like: one tool row, the picture, then the timeline over the whole
   lower half. Assets and properties open as a sheet over that lower half (PHS), so the picture stays in sight. */
let PHS = null; // 'files' | 'props' | null

/* Share of the upper half: what was dragged, or just as tall as the picture needs so the timeline gets the rest. */
function phoneSplit() {
  if (UI.phr) return clamp(+UI.phr, 0.15, 0.85);
  const b = $('#edBody'), w = b.clientWidth, h = b.clientHeight - 14;
  return stBar.land || !(h > 0) ? 0.44 : clamp(((w - 16) * P.h / P.w + 18) / h, 0.25, 0.46);
}
function openSheet(k) {
  PHS = PHS === k ? null : k;
  applyLayout(); if (PHS === 'files') renderAssets(); if (PHS === 'props') renderProps(); phoneBar();
}
const closeSheet = () => { if (PHS) openSheet(PHS); };
/* Properties of what is picked: the right panel, or the sheet on a phone. */
function showProps() {
  if (LAY.props) return;
  if (stBar.phone) PHS = 'props'; else UI.props = true;
  applyLayout();
}
function openRail(k) {
  const same = PHS === 'files' && UI.rail === k;
  if (same) return closeSheet();
  UI.rail = k; saveUI(); PHS = 'files'; applyLayout(); renderAssets(); $('#fpT').textContent = RAIL.find((r) => r[0] === k)[2]; phoneBar();
  if ((k === 'media' || k === 'audio') && FP.mode === 'folder' && FP.root && !FP.entries.length) loadDir();
}

/* The tool row: the asset kinds, or the tools of the picked clip. */
const phBtns = [];
function phoneBar() {
  if (!stBar.phone || !P) return;
  for (const b of phBtns) b.classList.toggle('on', PHS === 'files' && UI.rail === b.dataset.rail);
  const c = selClip(), tr = TRSEL && P.transitions.find((x) => x.id === TRSEL);
  if (!c && !tr) { if (PHS === 'props') closeSheet(); return stBar.ctx(null); }
  const edit1 = { t: '편집', ic: IC.sliders, on: PHS === 'props', run: () => openSheet('props') };
  if (tr) return stBar.ctx([edit1, { t: '삭제', ic: IC.trash, run: delTrans }], () => select(null));
  const canSplit = selClips().some((x) => T > x.start + 0.05 && T < x.start + x.dur - 0.05);
  const rail = (k, t, ic) => ({ t, ic, on: PHS === 'files' && UI.rail === k, run: () => openRail(k) });
  stBar.ctx([
    { t: '분할', ic: IC.split, dis: !canSplit, run: splitSel }, edit1,
    ...(VISUAL(c) ? [rail('fx', '효과', IC.sparkle), rail('filter', '필터', IC.filter)] : [{ t: '복제', ic: IC.dup, run: dupSel }]),
    { t: '삭제', ic: IC.trash, run: delSel },
    { t: '더보기', ic: IC.dots, run: (b) => stBar.menu(b, clipMenu().map((m) => (m.sep ? null : { t: esc(m.label), dis: m.disabled, del: m.del, run: m.fn }))) },
  ], () => { if (PHS) closeSheet(); setSel([]); });
}
function phoneMore() {
  return [
    { t: '녹화', ic: IC.rec, on: REC.on, run: () => $('#bRec').click() },
    { t: '마커 추가', ic: IC.marker, run: () => addMarker() },
    { t: '붙여넣기', ic: IC.dup, dis: !readClipboard(), run: () => pasteClips(readClipboard()) },
    { t: '자석 (Snap)', ic: IC.magnet, on: UI.snap, run: () => { UI.snap = !UI.snap; saveUI(); updateBar(); } },
    null,
    { t: '격자 · 안전 영역', ic: IC.grid, on: UI.guides, run: () => { UI.guides = !UI.guides; saveUI(); renderPvTools(); requestRender(); } },
    ...(document.fullscreenEnabled ? [{ t: '전체 화면', ic: IC.expand, run: toggleFullscreen }] : []),
    ...(stAI.allowed ? [{ t: 'AI 채팅', ic: stAI.icon, on: stAI.on, run: () => stAI.toggle() }] : []),
    { t: '설정', ic: IC.gear, run: () => $('#bSettings').click() },
  ];
}

/* The short head of a track opens its menu. */
function headMenu(el) {
  const ti = +el.dataset.ti, tr = P.tracks[ti]; if (!tr) return;
  const flip = (k) => ({ t: TK_BTN[k][2], ic: k === 'solo' ? IC.speaker : TK_BTN[k][1], on: tr[k], run: () => { edit(() => { tr[k] = !tr[k]; }); if (playing) syncPlaying(T, false, rate); } });
  stBar.menu(el, [
    ...(tr.kind === 'audio' ? ['mute', 'solo', 'lock'] : ['hide', 'mute', 'lock']).map(flip), null,
    { t: '이름 바꾸기', ic: IC.text, run: () => { const v = prompt('트랙 이름', tr.name || ''); if (v !== null) edit(() => { tr.name = v.trim().slice(0, 20); }); } },
    { t: '트랙 삭제', ic: IC.trash, del: true, dis: P.tracks.length <= 1, run: () => delTrack(ti) },
  ]);
}

function initPhone() {
  for (const [k, ic, l] of RAIL) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tb'; b.dataset.rail = k; b.dataset.l = l; b.title = l; b.setAttribute('aria-label', l); b.innerHTML = ic;
    b.addEventListener('click', () => openRail(k)); phBtns.push(b);
  }
  $('#fpX').innerHTML = $('#ppX').innerHTML = IC.x;
  $('#fpX').addEventListener('click', closeSheet); $('#ppX').addEventListener('click', closeSheet);
  stBar.split($('#edRow'), (r) => { if (r == null) delete UI.phr; else UI.phr = +r.toFixed(3); applyLayout(); });
  let p0 = 0;
  stBar.pinch(tlScroll, { start() { p0 = pps; }, move(k, cx) { setZoom(p0 * k, cx); } });
  // two fingers on the picture: size of the picked clip
  let z = null;
  stBar.pinch($('#pv'), {
    start() { const c = handleClip(); z = c && 'scale' in c.props ? { c, s: evalClip(c, T).props.scale, before: snap() } : null; },
    move(k) { if (!z) return; kset(z.c, 'p.scale', clamp(Math.round(z.s * k), 5, 1000)); requestRender(); updatePropInputs(); },
    end() { if (z && snap() !== z.before) { pushUndo(z.before); scheduleSave(); } z = null; },
  });
  stBar.mobile({
    title: ['bUndo', 'bRedo', 'bExport'], keep: ['bPlay', 'edTime'], row: phBtns, more: phoneMore,
    change() {
      const ph = stBar.phone;
      HW = ph ? 44 : 96; RULER_H = ph ? 28 : 18; ADD_H = ph ? 32 : 24;
      PHS = null; if (ph) UI.tool = 'select';
      $('.menu') && $('.menu').remove();
      if (P) { applyLayout(); renderAssets(); renderProps(); placePlayhead(); phoneBar(); }
    },
  });
}
