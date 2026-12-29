'use strict';
/* Editor bar shared by Video, Music and Photo (looks in studio.css, .st-bar): the name in the title row and the
   save state. Loaded before each tool's own scripts.
   stBar.init(rename)  rename(name) stores a name typed in the bar
   stBar.name(name)    shows a name (project opened, or renamed in Settings)
   stBar.state(s)      '' | 'saving' | 'saved' | 'local' | 'failed'

   Phone layout (body.phone, CapCut-like: title row, one tool row, then two halves):
   stBar.phone         true while the phone layout is on; stBar.land = also held sideways (halves side by side)
   stBar.mobile(o)     o.title, o.keep, o.row = ids or elements: in the title row, always first in the tool row, and the
                       rest of the tool row (the other tools of the desktop bar stay hidden); o.more() = items of the
                       "more" menu; o.change() runs when the phone layout or its direction changes
   stBar.ctx(items, close)  shows tools for what is selected in place of o.row (null = back); close() runs on its X
   stBar.menu(btn, items)   a small menu; item = { t, ic, on, dis, run } or null for a line
   stBar.at(btn)       the button, or the "more" button when that one is hidden (to place a popup)
   stBar.multi()       true while two fingers are down (one-finger drags pause)
   stBar.finger(e)     a finger in the phone layout: one finger scrolls, so act with stBar.tap(e, fn)
   stBar.hold(e, fn, tap)   a finger that rests starts a drag (fn), a short one is a tap
   stBar.pinch(el, { start(cx,cy), move(scale,cx,cy), end() })
   stBar.split(first, set)  the handle after the first half */
const stBar = (() => {
  const TXT = { saving: 'Saving…', saved: 'Saved', local: 'Saved in this browser', failed: 'Not saved' };
  const name = () => document.getElementById('pName');
  let cur = '';

  const X = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const DOTS = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01" style="stroke-width:3.2!important"/></svg>';
  const mqs = [matchMedia('(max-width:760px)'), matchMedia('(pointer:coarse) and (max-height:500px)'), matchMedia('(orientation:landscape)')];
  const el = (x) => (typeof x === 'string' ? document.getElementById(x) : x);
  const mk = (cls, label) => { const b = document.createElement(label ? 'button' : 'div'); b.className = cls; if (label) { b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; } return b; };
  let O = null, row = null, base = null, ctxBox = null, more = null, menuEl = null, sig = '', items = null, onClose = null;
  const down = new Set(); // fingers on the screen
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { if (e.isPrimary) down.clear(); down.add(e.pointerId); } }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => down.delete(e.pointerId), true);
  const homes = []; // [marker, element]: where each moved tool lives on a wide screen

  const move = (x, to) => {
    const n = el(x); if (!n) return;
    if (n.parentNode && !homes.some((h) => h[1] === n)) { const m = document.createComment(''); n.before(m); homes.push([m, n]); }
    to.append(n);
  };
  const closeMenu = () => { if (!menuEl) return; menuEl.remove(); menuEl = null; document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onEsc, true); };
  const outside = (e) => { if (menuEl && !menuEl.contains(e.target)) { const b = menuEl._b; closeMenu(); if (b && b.contains(e.target)) b._skip = performance.now(); } };
  const onEsc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); } };

  function apply() {
    const land = (mqs[0].matches || mqs[1].matches) && mqs[2].matches && innerHeight < 500;
    const phone = !!O && (mqs[0].matches || mqs[1].matches);
    if (phone === api.phone && land === api.land) return;
    const was = api.phone;
    api.phone = phone; api.land = phone && land;
    document.body.classList.toggle('phone', phone);
    document.body.classList.toggle('land', api.land);
    closeMenu();
    if (phone && !was) {
      if (!row) {
        row = mk('toolbar ph-row'); base = mk('ph-base'); ctxBox = mk('ph-ctx'); ctxBox.hidden = true;
        more = mk('tb', 'More'); more.id = 'bMore'; more.innerHTML = DOTS; more.setAttribute('aria-haspopup', 'menu');
        more.addEventListener('click', () => { if (more._skip && performance.now() - more._skip < 400) { more._skip = 0; return; } api.menu(more, O.more()); });
        ctxBox.addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b || b.disabled) return;
          if (b.dataset.i === 'x') { const f = onClose; api.ctx(null); f && f(); } else items[+b.dataset.i].run(b);
        });
      }
      const title = document.querySelector('.st-bar .title-row');
      O.title.forEach((x) => move(x, title)); title.append(more);
      O.keep.forEach((x) => move(x, row));
      row.append(base, ctxBox);
      O.row.forEach((x) => move(x, base));
      document.querySelector('.st-bar').append(row);
    } else if (!phone && was) {
      while (homes.length) { const [m, n] = homes.pop(); m.replaceWith(n); }
      row.remove(); more.remove();
      [...base.children].forEach((n) => n.remove());
      sig = ''; ctxBox.hidden = true; base.hidden = false;
    }
    O && O.change && O.change();
  }

  const api = {
    phone: false, land: false,
    mobile(o) {
      O = o;
      mqs.forEach((m) => m.addEventListener('change', apply)); addEventListener('resize', apply);
      apply();
    },
    ctx(list, close) {
      if (!row) return;
      items = list; onClose = close || null;
      const s = list ? JSON.stringify(list.map((x) => [x.t, x.ic, !!x.on, !!x.dis])) : '';
      if (s === sig) return;
      sig = s; ctxBox.hidden = !list; base.hidden = !!list;
      if (list) ctxBox.innerHTML = list.map((x, i) => `<button type="button" class="tb${x.on ? ' on' : ''}" data-i="${i}" data-l="${x.t}" aria-label="${x.t}"${x.dis ? ' disabled' : ''}>${x.ic}</button>`).join('') + `<button type="button" class="tb ph-x" data-i="x" aria-label="Done">${X}</button>`;
    },
    menu(btn, list) {
      closeMenu();
      const b = api.at(btn), r = b.getBoundingClientRect();
      const m = menuEl = mk('st-menu'); m._b = b; m.setAttribute('role', 'menu');
      m.innerHTML = list.map((x, i) => (x ? `<button type="button" role="menuitem" data-i="${i}" class="${x.on ? 'on' : ''}${x.del ? ' del' : ''}"${x.dis ? ' disabled' : ''}>${x.ic || '<svg class="i"></svg>'}<span>${x.t}</span>${x.on ? '<svg class="i ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>` : '<hr>')).join('');
      m.addEventListener('click', (e) => { const k = e.target.closest('button'); if (!k || k.disabled) return; closeMenu(); list[+k.dataset.i].run(); });
      document.body.append(m);
      const w = m.offsetWidth, h = m.offsetHeight;
      m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
      m.style.top = Math.max(8, r.bottom + 6 + h > innerHeight - 8 && r.top - 6 - h > 8 ? r.top - 6 - h : Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px';
      document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onEsc, true);
    },
    at: (b) => (b && b.getClientRects().length ? b : more && more.isConnected ? more : b),
    finger: (e) => api.phone && e.pointerType !== 'mouse',
    multi: () => down.size > 1, // two fingers: a pinch, so nothing is dragged
    /* fn(e) when the finger lifts where it went down; a scroll (pointercancel) or a second finger does nothing */
    tap(e, fn) {
      const id = e.pointerId, x = e.clientX, y = e.clientY;
      const off = () => { removeEventListener('pointerup', up, true); removeEventListener('pointercancel', off, true); removeEventListener('pointerdown', off, true); };
      const up = (u) => { if (u.pointerId !== id) return; off(); if (Math.hypot(u.clientX - x, u.clientY - y) < 10) fn(u); };
      addEventListener('pointerup', up, true); addEventListener('pointercancel', off, true); setTimeout(() => addEventListener('pointerdown', off, true));
    },
    /* fn(e) when the finger rests: from then on it drags instead of scrolling; tap(e) when it lifts before that */
    hold(e, fn, tap) {
      const id = e.pointerId, x = e.clientX, y = e.clientY, t = e.target; let on = false;
      const keep = (ev) => { if (on && ev.cancelable) ev.preventDefault(); };
      const off = () => { clearTimeout(tm); t.removeEventListener('touchmove', keep); removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
      const mv = (ev) => { if (ev.pointerId === id && !on && Math.hypot(ev.clientX - x, ev.clientY - y) > 9) off(); };
      const up = (ev) => { if (ev.pointerId !== id) return; const was = on; off(); if (!was && ev.type === 'pointerup' && tap) tap(ev); };
      const tm = setTimeout(() => { if (down.size > 1) return off(); on = true; navigator.vibrate && navigator.vibrate(8); fn(e); }, 260);
      t.addEventListener('touchmove', keep, { passive: false });
      addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    },
    /* listens on the touched elements themselves: they may be redrawn (and gone from the page) while the fingers move */
    pinch(box, h) {
      const at = (t) => [Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY), (t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2];
      box.addEventListener('touchstart', (e) => {
        if (!api.phone || e.touches.length !== 2) return;
        const [d, x, y] = at(e.touches), d0 = Math.max(20, d), els = [...new Set([...e.touches].map((t) => t.target))];
        let q = 0, last = null;
        const step = () => { q = 0; h.move(...last); };
        const mv = (ev) => { if (ev.touches.length < 2) return; if (ev.cancelable) ev.preventDefault(); const [a, cx, cy] = at(ev.touches); last = [a / d0, cx, cy]; q = q || requestAnimationFrame(step); };
        const end = (ev) => { if (ev.touches.length > 1) return; cancelAnimationFrame(q); els.forEach((n) => { n.removeEventListener('touchmove', mv); n.removeEventListener('touchend', end); n.removeEventListener('touchcancel', end); }); h.end && h.end(); };
        els.forEach((n) => { n.addEventListener('touchmove', mv, { passive: false }); n.addEventListener('touchend', end); n.addEventListener('touchcancel', end); });
        h.start && h.start(x, y);
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
    },
    /* the handle between the two halves; set(r) gets the share of the first one, null = back to the start (double tap) */
    split(first, set) {
      const g = mk('ph-split'); g.setAttribute('role', 'separator'); g.setAttribute('aria-label', 'Resize'); first.after(g);
      g.addEventListener('pointerdown', (e) => {
        e.preventDefault(); g.setPointerCapture(e.pointerId);
        const b = first.parentNode.getBoundingClientRect(), a = first.getBoundingClientRect(), o = api.land ? e.clientX - a.right : e.clientY - a.bottom;
        const mv = (ev) => set(Math.max(0.15, Math.min(0.85, api.land ? (ev.clientX - o - a.left) / (b.right - a.left - 14) : (ev.clientY - o - a.top) / (b.bottom - a.top - 14))));
        const up = () => { g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up); };
        g.addEventListener('pointermove', mv); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
      });
      g.addEventListener('dblclick', () => set(null));
      g.addEventListener('click', () => {}); // Chrome moves a finger to the nearest thing that takes clicks: this must be one
      return g;
    },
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
  return api;
})();
