/* Guided tour of the editor: the ? button in the toolbar highlights one part at a time with a short note.
   Steps whose part is hidden are skipped; a step may first open the panel or tab it talks about. */
const TOUR = [
  { el: '#bHome', t: 'Home', d: 'Back to your projects. Everything saves on its own.' },
  { el: '#bExport', t: 'Download', d: 'WAV of the whole song, stems (one WAV per channel in a .zip) or MIDI. The button fills up while it renders.' },
  { el: '#bSettings', t: 'Settings', d: 'Project name, tempo and swing.' },
  { el: '#bPlay', t: 'Play', d: 'Play or stop. Space does the same.', p: 'Play or stop.' },
  { el: '#bRec', t: 'Record', d: 'Record from the microphone into a new channel, pattern and clip.' },
  { el: '#bBpm', t: 'Tempo', d: 'Drag up or down to change the BPM, or click to type it.', p: 'Slide up or down to change the BPM, or tap to type it.' },
  { el: '#bMode', t: 'Song / Pattern', d: 'SONG plays the PlayTable. PAT loops only the pattern you are editing.' },
  { el: '#bMetro', t: 'Metronome', d: 'Clicks on every beat while playing. When it is on, recording starts after a one-bar count-in.' },
  { el: '#bLoop', t: 'Loop', d: 'Plays the loop range over and over. Drag the PlayTable ruler to set the range, double-click it to turn it off.', p: 'Plays the loop range over and over. Drag the numbers above the PlayTable to set the range.' },
  { el: '#bUndo', t: 'Undo / Redo', d: 'Ctrl+Z and Ctrl+Y work too.', p: 'Take back the last change, or bring it back.', to: '#bRedo' },
  { el: '.st-panels', t: 'Panels', d: 'Show or hide the PlayTable, the piano panel, the Files panel and the AI chat.' },
  { el: '#fp', t: 'Files', d: 'Open a folder on your computer, or search it. The arrow keys play one sound after another, Enter adds it. Drag sounds onto the channel list, the piano roll or the PlayTable.', p: null, ui: 'files' },
  { el: '#pl', t: 'PlayTable', p: 'Arrange the song here. Tap to place the current pattern. Tap a clip to pick it, then drag it, pull either end, or use the tools on top. Pinch to zoom.', d: 'Arrange the song here. Click to place the current pattern, drag clips to move them, pull either end to change the length, Shift+drag to copy, Ctrl+drag to select. Drop audio files here to make audio clips.', ui: 'pl' },
  { el: '#plHeads', t: 'Tracks', p: 'Tap a number to mute that track.', d: 'M mutes and S solos a track. Drag a name up or down to move the track, double-click to rename, right-click for more.', ui: 'pl' },
  { el: '#pats', t: 'Patterns', p: 'Each pattern is a block of notes for all channels. + adds one. Tap the picked one again to rename, clone or delete it.', d: 'Each pattern is a block of notes for all channels. + adds one. Drag one onto the PlayTable to place it, or up and down to reorder. Right-click for more.', ui: 'pr', tab: 'piano' },
  { el: '#chs', t: 'Channels', p: 'Your drums and instruments. + adds one or searches every preset. Tap the picked one again to open, rename, mute or delete it.', d: 'Your drums and instruments. + adds one or searches every preset, double-click opens its window and sounds, right-click for more. Drag to reorder, Delete removes the selected one.', ui: 'pr', tab: 'piano' },
  { el: '#prScroll', t: 'Piano roll', p: 'Tap to add a note. Tap a note to pick it, then drag it or pull its end. Pinch to zoom.', d: 'Click to add a note, drag either end to change its length, Shift+drag to copy, double-click to delete. Ctrl+drag to select. Arrows move notes (Ctrl+Up/Down: one octave). Ctrl+wheel zooms.', ui: 'pr', tab: 'piano' },
  { el: '#bTool', t: 'Mouse tools', d: 'Draw (P), paint (B), delete (D), mute (T), slip (S), slice (C) and select (E), for notes and clips. With any tool, Ctrl+drag picks several.', p: null },
  { el: '#bPlSnap', t: 'Playlist snap and zoom', d: 'How freely clips move and resize. Auto gets finer as you zoom in, None is completely free. Holding Alt ignores it.', ui: 'pl', to: '#bPlIn' },
  { el: '#bKeys', t: 'Keyboard and scale', d: 'Play with your computer keyboard. Pick a scale and the keys change to it: Z, A, Q and 1 are the root, the keys next to them the notes that follow. Snap keeps new notes in the scale.', ui: 'pr', tab: 'piano' },
  { el: '#bCopyMel', t: 'Melody files', d: 'Copy or download a pattern or one instrument’s melody as .epmn. Drop .epmn files on the piano panel to bring them back.', ui: 'pr', tab: 'piano', to: '#bSaveMel' },
  { el: '#bSnap', t: 'Snap, chords and tools', d: 'Snap sets the grid for notes. Chord stamps a whole chord with one click. Tools: strum (Alt+S), arpeggiate (Alt+A), articulate (Alt+L), quantize (Alt+Q), chop (Alt+U) and more.', ui: 'pr', tab: 'piano', to: '#bNoteTools' },
  { el: '#prVel', t: 'Velocity', d: 'How hard each note is played. Drag across the bars to draw velocities. Brighter notes are louder.', ui: 'pr', tab: 'piano' },
  { el: '#pr [data-tab="each"]', t: 'Each', d: 'A step sequencer: one row per channel, click the steps to turn them on, pull a step to make it longer, right-click to delete.', p: 'A step sequencer: one row per channel, tap the steps to turn them on.', ui: 'pr', tab: 'each' },
  { el: '#pr [data-tab="mixer"]', t: 'Mixer', d: 'EQ, reverb, pan, mute/solo and volume for every channel, plus 10 effect slots per strip. Right-click a knob or fader to automate it: you draw its line in the PlayTable.', p: 'EQ, reverb, pan, mute/solo and volume for every channel, plus 10 effect slots per strip. Hold a knob or fader to automate it: you draw its line in the PlayTable.', ui: 'pr', tab: 'mixer' },
];
let TOURI = -1, TOURUI = null; // the panels/tab before the tour, put back when it ends
const tourOn = () => TOURI >= 0;
function tourVisible(el) { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[hidden]'); }
function tourPrep(s) {
  if (s.ui && !UI[s.ui]) { UI[s.ui] = true; saveUI(); applyLayout(); renderAll(); }
  if (s.tab && UI.tab !== s.tab) { const b = $(`#pr [data-tab="${s.tab}"]`); if (b) b.click(); }
}
function tourShow(i, dir = 1) {
  while (i >= 0 && i < TOUR.length) {
    if (stBar.phone && TOUR[i].p === null) { i += dir; continue; }
    tourPrep(TOUR[i]);
    if (tourVisible($(TOUR[i].el))) break;
    i += dir;
  }
  if (i < 0 || i >= TOUR.length) { tourEnd(); return; }
  TOURI = i; tourDraw();
}
function tourDraw() {
  if (!tourOn()) return;
  const s = TOUR[TOURI], el = $(s.el); if (!el) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = el.getBoundingClientRect(), z = s.to ? $(s.to).getBoundingClientRect() : r, m = 5; // `to`: the last button of a group
  const box = { l: r.left - m, t: r.top - m, w: z.right - r.left + 2 * m, h: r.height + 2 * m };
  const hole = $('#tourHole'), card = $('#tourCard');
  Object.assign(hole.style, { left: box.l + 'px', top: box.t + 'px', width: box.w + 'px', height: box.h + 'px' });
  const n = TOUR.length;
  card.innerHTML = `<div class="tc-n">${TOURI + 1} / ${n}</div><h3>${s.t}</h3><p>${(stBar.phone && s.p) || s.d}</p>`
    + `<div class="tc-b"><button class="tc-skip" data-tour="end">${TOURI === n - 1 ? '' : 'Skip'}</button><span></span>`
    + `${TOURI > 0 ? '<button data-tour="back">Back</button>' : ''}<button class="pri" data-tour="next">${TOURI === n - 1 ? 'Done' : 'Next'}</button></div>`;
  // place the card below the part, else above, else beside it; always on screen
  const cw = card.offsetWidth, ch = card.offsetHeight, g = 12;
  let x = box.l, y = box.t + box.h + g;
  if (y + ch > innerHeight - 8) y = box.t - ch - g;
  if (y < 8) { y = clamp(box.t, 8, innerHeight - ch - 8); x = box.l + box.w + g; if (x + cw > innerWidth - 8) x = box.l - cw - g; }
  card.style.left = clamp(x, 8, innerWidth - cw - 8) + 'px'; card.style.top = clamp(y, 8, innerHeight - ch - 8) + 'px';
  card.querySelector('.pri').focus({ preventScroll: true });
}
function tourStart() {
  if (!P) return;
  if (PB.on) stop();
  closeKeysMenu(); closePlugMenu();
  if (!$('#tour')) {
    const t = document.createElement('div'); t.id = 'tour'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Tutorial');
    t.innerHTML = '<div id="tourHole"></div><div id="tourCard" aria-live="polite"></div>';
    document.body.appendChild(t);
    t.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tour]'); if (!b) return;
      const a = b.dataset.tour;
      if (a === 'end') tourEnd(); else if (a === 'back') tourShow(TOURI - 1, -1); else if (TOURI === TOUR.length - 1) tourEnd(); else tourShow(TOURI + 1, 1);
    });
  }
  $('#tour').hidden = false;
  TOURUI = { pl: UI.pl, pr: UI.pr, files: UI.files, tab: UI.tab };
  tourShow(0, 1);
}
function tourEnd() {
  if (!tourOn()) return;
  TOURI = -1; const t = $('#tour'); if (t) t.hidden = true;
  const o = TOURUI; TOURUI = null; if (!o || !P) return;
  if (o.tab !== UI.tab) { const b = $(`#pr [data-tab="${o.tab}"]`); if (b) b.click(); }
  if (o.pl !== UI.pl || o.pr !== UI.pr || o.files !== UI.files) { Object.assign(UI, { pl: o.pl, pr: o.pr, files: o.files }); saveUI(); applyLayout(); renderAll(); }
}
/* keys while the tour is open: arrows / Enter step through it, Esc closes it; nothing reaches the editor */
addEventListener('keydown', (e) => {
  if (!tourOn()) return;
  e.stopImmediatePropagation();
  if (e.key === 'Escape') { e.preventDefault(); tourEnd(); }
  else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); TOURI === TOUR.length - 1 ? tourEnd() : tourShow(TOURI + 1, 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); if (TOURI > 0) tourShow(TOURI - 1, -1); }
}, true);
addEventListener('resize', () => tourDraw());
function initTutorial() { $('#bTour').addEventListener('click', tourStart); }
