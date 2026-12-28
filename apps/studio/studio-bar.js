'use strict';
/* Editor bar shared by Video, Music and Photo (looks in studio.css, .st-bar): the name in the title row and the
   save state. Loaded before each tool's own scripts.
   stBar.init(rename)  rename(name) stores a name typed in the bar
   stBar.name(name)    shows a name (project opened, or renamed in Settings)
   stBar.state(s)      '' | 'saving' | 'saved' | 'local' | 'failed' */
const stBar = (() => {
  const TXT = { saving: 'Saving…', saved: 'Saved', local: 'Saved in this browser', failed: 'Not saved' };
  const name = () => document.getElementById('pName');
  let cur = '';
  return {
    init(rename) {
      const el = name();
      el.addEventListener('change', () => { const n = el.value.trim().slice(0, 80); if (n && n !== cur) { cur = n; rename(n); } el.value = cur; });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) el.blur(); else if (e.key === 'Escape') { el.value = cur; el.blur(); } });
      // canvases and timelines cancel the press, which would leave the name focused and the shortcuts off
      document.addEventListener('pointerdown', (e) => { if (e.target !== el && document.activeElement === el) el.blur(); }, true);
    },
    name(n) { cur = n || ''; name().value = cur; },
    state(s) { document.getElementById('saveState').textContent = TXT[s] || ''; },
  };
})();
