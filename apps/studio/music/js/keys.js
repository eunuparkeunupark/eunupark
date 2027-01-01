'use strict';
/* Mouse tools (FL Studio: Draw, Paint, Delete, Mute, Slip, Slice, Select) and every keyboard shortcut of the editor, with FL's keys.
   Letters are read from the key's place (e.code), so they also work while the keyboard types Hangul, and Alt works on a Mac. */

const TOOLS = [
  { id: 'draw', letter: 'P', name: 'Draw', desc: 'Click to add, drag to move', ic: svg('<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/>') },
  { id: 'paint', letter: 'B', name: 'Paint', desc: 'Drag to add a row', ic: svg('<path d="M20 4L10.5 13.5"/><path d="M10 13a3.6 3.6 0 0 0-5 3.2c0 1.8-1 2.6-2 3 3.5 1.2 8.5.3 9-3.7"/>') },
  { id: 'delete', letter: 'D', name: 'Delete', desc: 'Click or drag over', ic: svg('<path d="M4 15.500L13 6.5a2 2 0 0 1 2.8 0l2.7 2.7a2 2 0 0 1 0 2.800L11 19.500H8z"/><path d="M8.5 11l5.5 5.500M11 19.500h9"/>') },
  { id: 'mute', letter: 'T', name: 'Mute', desc: 'Silence notes and clips', ic: IC.mute },
  { id: 'slip', letter: 'S', name: 'Slip', desc: 'Playlist: move what is inside a clip', ic: IC.stretch },
  { id: 'slice', letter: 'C', name: 'Slice', desc: 'Click or draw a line to cut', ic: IC.cut },
  { id: 'select', letter: 'E', name: 'Select', desc: 'Drag a box (Ctrl+drag with any tool)', ic: IC.selAll },
];
const TOUCHY = { delete: 1, mute: 1, slice: 1 }; // tools a tap of a finger uses on what it hits
let TOOL = 'draw';
const tool = () => TOOL;
function setTool(id) { TOOL = id; $('#editor').dataset.tool = id; const t = TOOLS.find((x) => x.id === id), b = $('#bTool'); b.innerHTML = `${t.ic}<span>${t.name}</span><span class="caret"></span>`; b.classList.toggle('on', id !== 'draw'); }

/* The letter of a key: what is typed, or the key's place when that is no Latin letter (Hangul, Alt on a Mac). */
function keyOf(e) { const k = (e.key || '').toLowerCase(), m = /^Key([A-Z])$/.exec(e.code || ''); return m && (e.altKey || !/^[a-z]$/.test(k)) ? m[1].toLowerCase() : k; }

const showTab = (tab) => { const same = UI.pr && UI.tab === tab; if (same && !stBar.phone) UI.pr = false; else { UI.pr = true; UI.tab = tab; } saveUI(); applyLayout(); renderAll(); };
const togglePanel = (k) => { UI[k] = !UI[k]; saveUI(); applyLayout(); renderAll(); };
const stepPat = (d) => { const p = P.patterns[P.patterns.findIndex((x) => x.id === S.pat) + d]; if (p) { S.pat = p.id; S.sel.clear(); renderPlaylist(); renderPiano(); } };
const seek = (at) => { PB.cursor = Math.max(0, at); if (PB.on && PB.pm === 'song') { stop(); play(); } else drawPlayhead(); };
const zoomKey = (f) => { const pl = S.focus === 'pl' || !UI.pr, box = $(pl ? '#plScroll' : '#prScroll'), r = box.getBoundingClientRect(), x = box.clientWidth / 2; if (pl) plZoom(PL.sw * f, (box.scrollLeft + x) / PL.sw, x); else if (UI.tab !== 'mixer') zoomRoll({ clientX: r.left + x, clientY: r.top, deltaY: f > 1 ? -100 : 100 }); };
const FKEYS = {
  F1: () => $('#dlgHelp').showModal(), F2: () => (S.focus === 'ch' && S.ch ? openItem('channel', S.ch) : openItem('pattern', S.pat)), F4: () => $('#bAddPat').click(),
  F5: () => togglePanel('pl'), F6: () => showTab('each'), F7: () => showTab('piano'), F8: (e) => (e.altKey ? togglePanel('files') : (UI.pr || togglePanel('pr'), UI.tab === 'mixer' && showTab('each'), togglePlugMenu($('#bAddPlug')))), F9: () => showTab('mixer'), F10: () => openSettings(false),
};
const ALT = { e: 'riff', a: 'arp', s: 'strum', f: 'flam', l: 'artic', q: 'quant', u: 'chop', w: 'claw', k: 'limit', y: 'flip', r: 'random', x: 'levels', o: 'lfo' };
function altKey(e, k) {
  if (ALT[k] && !e.shiftKey) { openNoteWin(ALT[k]); return true; }
  if (k === 'c') { if (S.ch) cloneChannel(S.ch); return true; }
  if (k === 'g') { groupNotes(false); return true; }
  if (k === 'v') { UI.ghost = UI.ghost === false; saveUI(); renderNotes(); toast(UI.ghost === false ? 'Ghost notes off.' : 'Ghost notes on.'); return true; }
  if (k === 'm') { // Alt+M mutes what is picked, Alt+Shift+M brings it back
    if (S.focus === 'pl' && S.clips.size) { const on = !e.shiftKey; edit(() => selClips().forEach((c) => { if (on) c.mute = true; else delete c.mute; })); } else { const ns = selNotes(); if (ns.length) edit(() => flipMute(ns, !e.shiftKey)); else toast('Pick notes or clips first.'); }
    return true;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') { if (S.ch) deleteChannel(S.ch); return true; }
  return false;
}
function editorKey(e) {
  const k = keyOf(e), mod = e.ctrlKey || e.metaKey, up = e.shiftKey;
  if (filesKey(e)) return true;
  if (FKEYS[e.key] && !mod && !up) { FKEYS[e.key](e); return true; }
  if (e.altKey && !mod && altKey(e, k)) return true;
  if (mod && k === 'z') { if (up) redo(); else undo(); return true; } // Ctrl+Alt+Z too
  if (mod && k === 'y') { redo(); return true; }
  if (mod && k === 's' && !up) { if (saveT) saveNow(); toast('Saved.'); return true; }
  if (mod && k === 'm') { if (up) exportMidi(PB.mode === 'song' && songEnd() ? 'song' : 'pattern'); else $('#bMetro').click(); return true; }
  if (playlistKey(e) || toolsKey(e) || (S.focus !== 'pl' && pianoKey(e))) return true;
  if (mod || e.altKey) return false;
  if (e.code === 'Space') { PB.on ? stop() : play(); return true; }
  if (e.key === '?') { $('#dlgHelp').showModal(); return true; }
  if (e.code === 'NumpadAdd' || e.code === 'NumpadSubtract') { stepPat(e.code === 'NumpadAdd' ? 1 : -1); return true; }
  if (e.code === 'NumpadMultiply' || e.code === 'NumpadDivide') { seek(Math.floor((PB.on ? playPos() ?? 0 : PB.cursor) / 16 + (e.code === 'NumpadMultiply' ? 1 : -1)) * 16); return true; }
  if (e.key === 'Home') { seek(0); $('#plScroll').scrollLeft = 0; return true; }
  if (e.key === 'PageUp' || e.key === 'PageDown') { zoomKey(e.key === 'PageUp' ? 1.35 : 1 / 1.35); return true; }
  if (up || e.repeat) return false;
  const t = TOOLS.find((x) => x.letter.toLowerCase() === k); if (t) { setTool(t.id); return true; }
  if (k === 'l') { $('#bMode').click(); return true; }
  if (k === 'r') { toggleRec(); return true; }
  return false;
}
addEventListener('keydown', (e) => {
  if (!P || $('#editor').hidden) return;
  const own = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable, dlg = $('dialog[open]');
  if (dlg) { if (dlg.id === 'dlgPlug' && !own && typingKey(e)) e.preventDefault(); return; } // an open instrument can be played with the keyboard
  const w = noteWinKey(e); if (w) { e.preventDefault(); return; } if (w === null) return;
  if (own && !e.target.closest('#nw')) return;
  if (e.key === 'Alt') { e.preventDefault(); return; } // or Windows moves to the browser's menu
  if (typingKey(e)) { e.preventDefault(); return; }
  if (editorKey(e)) e.preventDefault();
});
function initKeys() {
  setTool('draw');
  $('#bTool').addEventListener('click', (e) => { if ($('#plugMenu')) { closePlugMenu(); return; } popMenu(e.currentTarget, 'Mouse tool', TOOLS, setTool); });
}
