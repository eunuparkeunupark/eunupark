'use strict';
/* Files that come from Connect (a post being written, or a chat): Photo, Video and Music open them as a new project and
   send the finished file back. The other side is apps/connect/public/studio.js. Loaded before each tool's own scripts.
   stLink.init({ open(file), render(max, prog) })   called once the tool's store is ready
     open     makes a project from the file and opens it
     render   returns the finished File, not larger than max bytes; prog(0..1). An Error's message is shown to the person
   Connect opens the tool with ?connect in a new tab; both sides check the origin and the window, and the file itself
   travels by postMessage, so nothing is stored on a server until the post or message is sent. */
const stLink = (() => {
  const FROM = ['https://connect.eunupark.com', 'https://whyconnect.eunupark.com'];
  const on = new URLSearchParams(location.search).has('connect') && !!window.opener;
  let T = null, peer = '', max = 0, btn = null, busy = false, got = false, wait = 0;
  const say = (m) => { const f = window.toast || (typeof toast === 'function' ? toast : null); if (f) f(m); };
  const post = (m) => { try { window.opener.postMessage({ ep: 'studio', ...m }, peer); } catch {} };

  function addButton() {
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'bConnect'; btn.className = 'st-link'; btn.innerHTML = 'Send<span> to Connect</span>'; btn.setAttribute('aria-label', 'Send to Connect');
    btn.addEventListener('click', send);
    document.querySelector('.st-bar .save-state').after(btn);
  }
  async function send() {
    if (busy) return;
    busy = true; btn.disabled = true;
    const prog = (f) => btn.style.setProperty('--p', `${Math.round(f * 100)}%`);
    try {
      const file = await T.render(max, prog);
      if (!file || !file.size) throw new Error('There is nothing to send yet.');
      if (file.size > max) throw new Error('This is too large to send. Make it shorter.');
      if (!window.opener || window.opener.closed) throw new Error('Connect is closed. Use Export to save it.');
      post({ t: 'done', file });
      clearTimeout(wait); wait = setTimeout(() => { done(); say('Connect didn’t answer. Use Export to save it.'); }, 15000);
      return;
    } catch (e) { console.error(e); say(e.message || 'Couldn’t send it.'); }
    done();
  }
  function done() { busy = false; if (btn) { btn.disabled = false; btn.style.removeProperty('--p'); } }

  addEventListener('message', async (e) => {
    const m = e.data;
    if (!on || !T || e.source !== window.opener || !FROM.includes(e.origin) || !m || m.ep !== 'connect') return;
    if (m.t === 'file' && m.file instanceof File && !peer) {
      peer = e.origin; max = Math.max(1, Math.min(+m.max || 0, 30 * 1024 * 1024));
      addButton();
      // a reload keeps the project in the address: go on with it instead of making another one
      if (!got && !/^#\/p\//.test(location.hash)) { try { await T.open(m.file); } catch (err) { console.error(err); say('Couldn’t open the file from Connect.'); } }
      got = true;
    } else if (m.t === 'got' && e.origin === peer) { clearTimeout(wait); done(); say('Sent to Connect.'); setTimeout(() => window.close(), 300); }
    else if (m.t === 'no' && e.origin === peer) { clearTimeout(wait); done(); say(String(m.msg || 'Connect couldn’t take this file.').slice(0, 200)); }
  });
  return {
    on,
    init(tool) {
      T = tool; if (!on) return;
      for (const o of FROM) { try { window.opener.postMessage({ ep: 'studio', t: 'ready' }, o); } catch {} }
    },
  };
})();
