'use strict';
/* Video cards on the Studio home and the Video home: the small sped-up preview that plays while the pointer is on a card.
   The Video home makes it (video/js/peek.js) and keeps it in this browser: IndexedDB 'epvideo' › media › 'peek:<project id>'
   = { updated, thumb, blob }. It is only used while `updated` still matches the project.
   stPeek.hover(row, { info(card), wait(id, th), leave() })  plays on hover or keyboard focus of a .sh-old card in row */
const stPeek = (() => {
  let dbp = null;
  // 이름·버전·저장칸은 video/js/core.js 의 idb 와 같아야 한다
  const open = () => dbp || (dbp = new Promise((ok, bad) => {
    const r = indexedDB.open('epvideo', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('media'); r.result.createObjectStore('handles'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; bad(r.error); };
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, bad) => {
      const t = db.transaction('media', mode), q = fn(t.objectStore('media'));
      t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => bad(t.error);
    });
  };
  const get = (id) => run('readonly', (s) => s.get('peek:' + id)).catch(() => null);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  function hover(row, o) {
    let cur = null, vid = null, tm = 0;
    const clear = () => { if (!vid) return; vid.pause(); const u = vid.src; vid.removeAttribute('src'); vid.load(); vid.remove(); URL.revokeObjectURL(u); vid = null; };
    const off = () => { clearTimeout(tm); if (!cur) return; cur = null; clear(); if (o.leave) o.leave(); };
    async function play(card) {
      const i = o.info(card); if (!i) return;
      const rec = await get(i.id); if (cur !== card) return;
      const th = card.querySelector('.sh-th');
      if (rec && rec.blob && rec.updated === i.updated) {
        clear(); vid = document.createElement('video'); vid.muted = vid.loop = vid.playsInline = true; vid.className = 'sh-play';
        vid.src = URL.createObjectURL(rec.blob); th.appendChild(vid); vid.play().catch(() => {});
      } else if (o.wait) o.wait(i.id, th);
    }
    const on = (card) => { if (card === cur) return; off(); if (!card || still.matches) return; cur = card; tm = setTimeout(play, 120, card); };
    row.addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') on(e.target.closest('.sh-old')); });
    row.addEventListener('pointerleave', off);
    row.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) on(e.target.closest('.sh-old')); });
    row.addEventListener('focusout', off);
    return { off, again() { if (cur) play(cur); } };
  }
  return {
    get, hover,
    put: (id, rec) => run('readwrite', (s) => s.put(rec, 'peek:' + id)),
    del: (id) => run('readwrite', (s) => s.delete('peek:' + id)).catch(() => {}),
    img: (u) => typeof u === 'string' && /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i.test(u) ? u : '',
  };
})();
