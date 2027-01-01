'use strict';
/* Phone layout (body.phone, ../studio-bar.js): one tool row on top, the PlayTable, then patterns with steps or notes. */

function showFiles(on) { UI.files = on; saveUI(); applyLayout(); renderFiles(); }

/* What is picked decides the tool row: a clip or notes bring their own tools, otherwise play, tempo and so on. */
function phoneCtx() {
  if (!stBar.phone || !P) return;
  if (S.clips.size) {
    return stBar.ctx([
      { t: 'Split', ic: IC.cut, run: phoneSplit },
      { t: 'Duplicate', ic: IC.copy, run: () => { if (copyClips()) pasteClips(tk(PLCLIP.from + PLCLIP.span), PLCLIP.ti0); } },
      ...(selClips().every((c) => c.auto) ? [] : selClips().some((c) => c.audio) ? [{ t: selClips().some((c) => c.fit) ? 'Original' : 'Fit tempo', ic: IC.stretch, run: () => (selClips().some((c) => c.fit) ? unfitClips() : fitClips()) }] : [{ t: 'Unique', ic: IC.notes, run: uniqueClips }]),
      { t: 'Mute', ic: IC.mute, run: muteClips },
      { t: 'Loop', ic: IC.loop, run: () => { const c = selClips(); edit(() => { P.loop = { a: Math.min(...c.map((x) => x.start)), b: Math.max(...c.map((x) => x.start + x.len)), on: true }; }); restartIfPlaying(); } },
      { t: 'Delete', ic: IC.trash, run: () => deleteClips([...S.clips]) },
    ], () => { S.clips = new Set(); S.clip = null; renderPlaylist(); });
  }
  if (S.sel.size && UI.tab === 'piano') {
    const key = (k) => () => pianoKey({ key: k, shiftKey: false });
    return stBar.ctx([
      { t: 'Up', ic: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'), run: key('ArrowUp') },
      { t: 'Down', ic: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'), run: key('ArrowDown') },
      { t: 'All', ic: IC.selAll, run: () => { S.sel = new Set(notesOf(curCh()).map((_, i) => i)); renderNotes(); } },
      { t: 'Duplicate', ic: IC.copy, run: () => { if (copySel()) pasteAt(CLIP.from + Math.ceil(CLIP.span / 4) * 4); } },
      { t: 'Tools', ic: IC.tools, run: () => $('#bNoteTools').click() },
      { t: 'Delete', ic: IC.trash, run: () => deleteNotes([...S.sel]) },
    ], () => { S.sel.clear(); renderNotes(); });
  }
  stBar.ctx(null);
}
/* Cut at the play cursor, or in the middle when it is not on the clip. */
function phoneSplit() {
  const c = selClips()[0]; if (!c) return;
  const was = PB.cursor, on = selClips().some((x) => x.start < was && was < x.start + x.len);
  PL.mouse = null;
  if (!on) { if (c.len <= PL.snap) { toast('This clip is too short to split.'); return; } PB.cursor = c.start + Math.max(PL.snap, toGrid(c.len / 2, PL.snap)); }
  splitClips(); PB.cursor = was; drawPlayhead();
}

function phoneMore() {
  const click = (id) => () => $(id).click(), piano = UI.tab === 'piano', mix = UI.tab === 'mixer';
  return [
    { t: 'Tool', ic: TOOLS.find((x) => x.id === tool()).ic, on: tool() !== 'draw', dis: mix, run: click('#bTool') },
    { t: 'Sounds', ic: IC.folder, on: UI.files, run: () => showFiles(!UI.files) },
    { t: 'Keyboard and scale', ic: IC.piano, dis: mix, run: click('#bKeys') },
    { t: 'Playlist snap', ic: IC.wave, run: click('#bPlSnap') },
    { t: 'Note snap', ic: IC.grid, dis: !piano, run: click('#bSnap') },
    { t: 'Chord stamp', ic: IC.chord, dis: !piano, run: click('#bStamp') },
    { t: 'Note tools', ic: IC.tools, dis: !piano, run: click('#bNoteTools') },
    { t: 'Copy melody', ic: IC.copy, dis: mix, run: click('#bCopyMel') },
    { t: 'Download melody', ic: IC.notes, dis: mix, run: click('#bSaveMel') },
    null,
    ...(stAI.allowed ? [{ t: 'AI chat', ic: stAI.icon, on: stAI.on, run: () => stAI.toggle() }] : []),
    { t: 'Settings', ic: IC.gear, run: click('#bSettings') },
    { t: 'Tutorial', ic: IC.help, run: click('#bTour') },
  ];
}

function initPhone() {
  const stored = (() => { try { return JSON.parse(localStorage.getItem('epmusic-ui') || '{}'); } catch { return {}; } })();
  stBar.split($('#pl'), (r) => { if (r == null) delete UI.phr; else UI.phr = +r.toFixed(3); applyLayout(); saveUI(); });
  stBar.pinch($('#plScroll'), zoomer($('#plScroll'), plHW, () => PL.sw, (sw) => { PL.sw = +clamp(sw, PL.min, PL.max).toFixed(3); UI.zpl = PL.sw; renderPlaylist(); }));
  stBar.pinch($('#prScroll'), zoomer($('#prScroll'), () => (UI.tab === 'piano' ? 40 : 0), () => PR.sw, (sw) => {
    if (UI.tab === 'mixer') return;
    PR.sw = +clamp(sw, PR.min, PR.max).toFixed(3); UI.zsw = PR.sw;
    if (UI.tab === 'piano') { $('#prGrid').style.setProperty('--sw', PR.sw + 'px'); renderRoll(); } else renderEach();
  }));
  stBar.mobile({
    title: ['bUndo', 'bRedo', 'bExport'], keep: ['bPlay'], row: ['bRec', 'edTime', 'bBpm', 'bMode', 'bMetro', 'bLoop'], more: phoneMore,
    change() {
      const ph = stBar.phone;
      closePlugMenu(); closeKeysMenu();
      if (ph) {
        $('.pr-head').append($('#pats'));
        Object.assign(UI, { pl: true, pr: true, files: false });
        if (!stored.tab) UI.tab = 'each';
        PL.th = 44; PR.kh = 18; if (!UI.zsw) PR.sw = 24;
      } else {
        $('.pr-body').prepend($('#pats'));
        PL.th = UI.thpl ? clamp(+UI.thpl, 24, 120) : 56; PR.kh = UI.zkh ? clamp(+UI.zkh, 9, 28) : 14; if (!UI.zsw) PR.sw = 20;
      }
      if (!P) return;
      $('#prScroll').dataset.view = ''; PR.scrolled = false; applyLayout(); renderAll();
    },
  });
}
/* Pinch: change the width of a step and keep what is between the fingers in place. */
function zoomer(box, headW, get, set) {
  let sw0 = 1, step = 0, left = 0;
  return {
    start(cx) { sw0 = get(); left = box.getBoundingClientRect().left + headW(); step = (cx - left + box.scrollLeft) / sw0; },
    move(k, cx) { set(sw0 * k); box.scrollLeft = step * get() - (cx - left); },
    end: saveUI,
  };
}
