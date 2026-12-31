/* AI chat of every EP Studio tool: a long pill in its own row at the bottom of #editor (looks in studio.css, .st-ai).
   The person types what they want, /api/assist answers with tool calls, and the tool's own code runs them here.
   Loaded before the tool's scripts (classic script, works for module tools too: window.stAI).

   stAI.init({
     app       'music' | 'video' | 'photo' | 'design' | 'house' (tool definitions live in api/_lib/assist-tools.js)
     hint      placeholder of the pill
     ko        true: the few fixed words in Korean (Photo)
     auth      promise of { token() } or null (null: this browser only, no account)
     project() id of the open project, or null
     state(lite)  the project as plain data; lite = shorter, used when it gets too long
     catalog()    data that never changes (instruments, presets …), sent once per chat
     pictures()   optional: data URLs to show with the first message
     run       { tool: async (input) => plain data, or { images: [{ url, label }], …data } }; throw = error for the AI
     doing     { tool: 'Writing notes…' }
     begin()   a message starts; end() it is done
     undo      { can(), run() }: the one undo step of the last message
   })
   Changes must go through stAI.stepper (one undo step per message) or the tool's own version of it. */
window.stAI = (() => {
  const API = '/api/assist', ROUNDS = 16, MAX_TURNS = 12, FRESH_AT = 6e5, FULL_AT = 3.2e6, LITE_AT = 60000;
  const EN = { sw: 'AI chat', think: 'Thinking…', work: 'Working…', undo: 'Undo', undone: 'Undone', send: 'Send', stop: 'Stop', close: 'Close', chat: 'Ask AI', stopped: 'Stopped.', done: 'Done.', no: 'I can’t help with that.', long: 'That was too much at once. Try it in smaller steps.', many: 'I stopped here because it took many steps. Tell me to go on if something is missing.', net: 'Couldn’t reach the server. Check your connection and try again.', fail: 'AI couldn’t answer. Try again.', sign: 'Sign in first.', later: 'You changed something after that. Use undo in the toolbar.' };
  const KO = { sw: 'AI 채팅', think: '생각하는 중…', work: '작업하는 중…', undo: '되돌리기', undone: '되돌렸어요', send: '보내기', stop: '멈추기', close: '닫기', chat: 'AI 에게 말하기', stopped: '멈췄어요.', done: '다 됐어요.', no: '그건 도와줄 수 없어요.', long: '한 번에 하기에는 너무 많아요. 나눠서 말해 주세요.', many: '단계가 많아서 여기서 멈췄어요. 더 할 게 있으면 말해 주세요.', net: '서버에 연결하지 못했어요. 인터넷을 확인하고 다시 해 주세요.', fail: 'AI 가 답하지 못했어요. 다시 해 주세요.', sign: '먼저 로그인해 주세요.', later: '그 뒤에 바뀐 게 있어요. 위의 되돌리기를 써 주세요.' };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const IC = {
    chat: svg('<path d="M20 11.5a7.5 7.5 0 0 1-7.8 7.5c-1.2 0-2.3-.2-3.3-.7L4 20l1.5-4.3A7.2 7.2 0 0 1 4.5 11.5 7.5 7.5 0 0 1 12.2 4 7.5 7.5 0 0 1 20 11.5z"/>'),
    up: svg('<path d="M12 19V5.5M6 11.5l6-6 6 6"/>'), stop: svg('<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  };
  let C, W, bar, card, list, box, btn, sw, token = null;
  let msgs = [], log = [], turns = 0, seen = '', pid = null, ctl = null, status = '';

  const mk = (tag, cls, label) => { const n = document.createElement(tag); n.className = cls; if (label) { n.setAttribute('aria-label', label); n.title = label; } if (tag === 'button') n.type = 'button'; return n; };
  const short = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
  const size = () => JSON.stringify(msgs).length;

  /* ---------- looks ---------- */
  function build() {
    bar = mk('div', 'st-ai'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', W.chat);
    card = mk('div', 'st-ai-card'); card.hidden = true;
    const x = mk('button', 'st-ai-x', W.close); x.innerHTML = IC.x; x.onclick = () => show(false);
    list = mk('div', 'st-ai-log'); list.setAttribute('role', 'log'); list.setAttribute('aria-live', 'polite');
    card.append(x, list);
    const pill = mk('form', 'st-ai-pill'), ic = mk('span', 'st-ai-ic'); ic.innerHTML = IC.chat;
    box = document.createElement('textarea'); box.rows = 1; box.maxLength = 4000; box.setAttribute('aria-label', W.chat); box.placeholder = C.hint; box.enterKeyHint = 'send'; box.autocomplete = 'off';
    btn = mk('button', 'st-ai-go', W.send); btn.type = 'submit'; btn.innerHTML = IC.up;
    pill.append(ic, box, btn); bar.append(card, pill);
    document.getElementById('editor').append(bar);
    pill.addEventListener('submit', (e) => { e.preventDefault(); ctl ? stop() : send(box.value); });
    pill.addEventListener('pointerdown', (e) => { if (e.target !== box && !e.target.closest('button')) { e.preventDefault(); box.focus(); } });
    box.addEventListener('input', grow);
    box.addEventListener('focus', () => { if (log.length) show(true); lift(); });
    box.addEventListener('blur', lift);
    // keys typed here never reach the tool's shortcuts; Enter while composing Hangul only ends the letter
    for (const t of ['keydown', 'keyup', 'keypress']) bar.addEventListener(t, (e) => { if (e.target === box || e.key === ' ' || e.key === 'Enter') e.stopPropagation(); });
    for (const t of ['copy', 'cut', 'paste']) bar.addEventListener(t, (e) => e.stopPropagation());
    box.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!ctl) send(box.value); }
      else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && !box.value && !ctl) { const l = log[log.length - 1]; if (l && l.undo === 'on') { e.preventDefault(); back(l); } }
      else if (e.key === 'Escape') { if (!card.hidden) show(false); else box.blur(); }
    });
    document.addEventListener('pointerdown', (e) => { if (!card.hidden && !bar.contains(e.target)) show(false); }, true);
    if (window.visualViewport) for (const t of ['resize', 'scroll']) visualViewport.addEventListener(t, lift);
    paint();
  }
  function grow() { box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, 112) + 'px'; paint(); }
  /* on a phone the keyboard covers the bottom of the page: sit on top of it */
  function lift() {
    const v = window.visualViewport, up = v && document.activeElement === box ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0;
    bar.style.transform = up > 60 ? `translateY(${-up}px)` : '';
    bar.classList.toggle('up', up > 60);
  }
  /* The switch next to the panel switches at the top right: the chat row can be put away, in every tool alike. */
  const away = () => { try { return localStorage.getItem('studio-ai-off') === '1'; } catch { return false; } };
  const allowed = () => mem.get() !== '0';
  function place() {
    const was = bar.hidden; bar.hidden = !allowed() || away();
    sw.hidden = !allowed(); sw.classList.toggle('on', !away()); sw.setAttribute('aria-pressed', String(!away()));
    if (bar.hidden) { show(false); if (document.activeElement === box) box.blur(); }
    if (was !== bar.hidden) dispatchEvent(new Event('resize'));
  }
  function toggle(on = away()) { try { localStorage.setItem('studio-ai-off', on ? '0' : '1'); } catch {} place(); if (on) box.focus(); }
  function makeSwitch() {
    sw = mk('button', 'tb st-ai-sw', W.sw); sw.innerHTML = IC.chat; sw.firstChild.classList.add('i'); sw.onclick = () => toggle();
    const group = document.querySelector('#editor .st-panels'), row = document.querySelector('#editor .title-row'); if (group) group.append(sw); else if (row) row.append(sw);
  }
  function show(on) { card.hidden = !on || !log.length; if (!card.hidden) list.scrollTop = list.scrollHeight; }
  function paint() {
    const busy = !!ctl;
    bar.classList.toggle('busy', busy);
    btn.innerHTML = busy ? IC.stop : IC.up; btn.title = busy ? W.stop : W.send; btn.setAttribute('aria-label', btn.title);
    btn.disabled = !busy && !box.value.trim();
    box.placeholder = busy ? status : C.hint;
  }
  function render() {
    list.textContent = '';
    for (const l of log) {
      const row = mk('div', `st-ai-m ${l.me ? 'me' : 'ai'}`);
      const p = mk('div', 'st-ai-t' + (l.busy ? ' wait' : '')); p.textContent = l.busy ? status : l.text; row.append(p);
      if (l.undo) {
        const u = mk('button', 'st-ai-undo'); u.textContent = l.undo === 'done' ? W.undone : W.undo; u.disabled = l.undo === 'done';
        u.onclick = () => back(l);
        row.append(u);
      }
      list.append(row);
    }
    list.scrollTop = list.scrollHeight;
  }
  function back(l) { if (!C.undo.can()) { l.undo = null; l.text += `\n${W.later}`; } else { C.undo.run(); l.undo = 'done'; seen = ''; } render(); }
  function say(s) { status = s; paint(); const w = list.querySelector('.wait'); if (w) w.textContent = s; }

  /* ---------- the chat ---------- */
  const fresh = () => { msgs = []; turns = 0; seen = ''; };
  function stop() { if (ctl) ctl.abort(); }
  const stopped = () => { const e = new Error(W.stopped); e.stop = true; return e; };

  async function post(messages, signal) {
    const headers = { 'Content-Type': 'application/json' };
    for (let n = 0; ; n++) {
      let r;
      try {
        const t = token && await token(); if (t) headers.Authorization = `Bearer ${t}`;
        r = await fetch(API, { method: 'POST', headers, signal, body: JSON.stringify({ app: C.app, messages }) });
      } catch (e) { if (signal.aborted) throw stopped(); console.error('ai', e); throw new Error(W.net); }
      const d = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(d.content)) return d;
      if (r.status === 503 && !n) { await new Promise((ok) => setTimeout(ok, 2500)); if (signal.aborted) throw stopped(); continue; }
      if (r.status === 403) access(false);
      throw new Error(r.status === 401 ? W.sign : typeof d.error === 'string' ? d.error : W.fail);
    }
  }
  const picture = (url) => { const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(url || ''); return m && { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }; };

  async function runTool(u) {
    const out = { type: 'tool_result', tool_use_id: u.id };
    try {
      const fn = Object.hasOwn(C.run, u.name) && C.run[u.name]; if (!fn) throw new Error('There is no such tool here.');
      if (u.name === 'look' && size() > FULL_AT) throw new Error('No more pictures in this chat. Go on without looking.');
      const v = await fn(u.input && typeof u.input === 'object' ? u.input : {});
      if (v && v.images) {
        const { images, ...rest } = v; out.content = [];
        for (const im of images) { const p = picture(im.url); if (!p) continue; if (im.label) out.content.push({ type: 'text', text: im.label }); out.content.push(p); }
        if (Object.keys(rest).length || !out.content.length) out.content.push({ type: 'text', text: JSON.stringify(rest) });
      } else out.content = [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v ?? { ok: true }) }];
    } catch (e) { if (!(e instanceof Bad)) console.warn('ai tool', u.name, e); out.is_error = true; out.content = [{ type: 'text', text: `Error: ${e.message}` }]; }
    return out;
  }

  async function firstBlocks(text) {
    const c = [];
    if (!msgs.length) {
      const cat = C.catalog && C.catalog(); if (cat) c.push({ type: 'text', text: `<catalog>\n${JSON.stringify(cat)}\n</catalog>` });
      const old = log.filter((l) => !l.busy && l.text).slice(-9, -1); // the chat before this one, in short
      if (old.length) c.push({ type: 'text', text: `<earlier_chat>\n${old.map((l) => `${l.me ? 'Person' : 'You'}: ${short(l.text, 300)}`).join('\n')}\n</earlier_chat>` });
      for (const url of (C.pictures && await C.pictures()) || []) { const p = picture(url); if (p) c.push(p); }
    }
    let st = JSON.stringify(C.state(false)); if (st.length > LITE_AT) st = JSON.stringify(C.state(true));
    if (st !== seen) { c.push({ type: 'text', text: `<project>\n${st}\n</project>` }); seen = st; }
    c.push({ type: 'text', text });
    return c;
  }

  async function send(raw) {
    const text = raw.trim(); if (!text || ctl) return;
    const id = C.project(); if (!id) return;
    if (id !== pid) { fresh(); log = []; pid = id; }
    if (turns >= MAX_TURNS || size() > FRESH_AT) fresh();
    ctl = new AbortController(); const { signal } = ctl, mark = msgs.length, me = { busy: true, text: '' };
    for (const l of log) if (l.undo !== 'done') l.undo = null; // only the last message can be undone from here
    log.push({ me: true, text }, me); if (log.length > 60) log = log.slice(-60);
    box.value = ''; grow(); say(W.think); render(); show(true);
    let answer = '', keep = false;
    try {
      C.begin();
      msgs.push({ role: 'user', content: await firstBlocks(text) });
      for (let n = 0; ; n++) {
        const d = await post(msgs, signal);
        if (signal.aborted || C.project() !== id) throw stopped();
        const said = d.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
        if (d.stop_reason === 'refusal') throw new Error(W.no);
        if (d.stop_reason === 'max_tokens') throw new Error(W.long);
        const uses = d.stop_reason === 'tool_use' ? d.content.filter((b) => b.type === 'tool_use') : [];
        if (d.content.length) msgs.push({ role: 'assistant', content: d.content });
        if (!uses.length) { answer = said || W.done; keep = true; break; }
        const results = [];
        for (const u of uses) {
          if (signal.aborted || C.project() !== id) throw stopped();
          say(C.doing[u.name] || W.work); results.push(await runTool(u));
        }
        msgs.push({ role: 'user', content: results });
        if (signal.aborted || C.project() !== id) throw stopped();
        if (n + 1 >= ROUNDS) { answer = W.many; keep = true; break; }
        say(W.think);
      }
      turns++;
    } catch (e) { if (!e.stop) console.warn('ai', e.message); answer = e.message; }
    if (!keep) { msgs.length = mark; seen = ''; } // an unfinished turn leaves no trace in the chat, the next one sends the project again
    try { C.end && C.end(); } catch (e) { console.error(e); }
    ctl = null; me.busy = false; me.text = answer;
    if (C.project() !== id) { log = []; fresh(); pid = null; show(false); }
    else if (C.undo.can()) me.undo = 'on';
    status = ''; paint(); render();
  }

  /* ---------- who may use it ---------- */
  const mem = { get: () => { try { return localStorage.getItem('studio-ai'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('studio-ai', v); } catch {} } };
  function access(on) { mem.set(on ? '1' : '0'); place(); }
  async function check() {
    const a = await C.auth; if (!a || !a.token) return;
    token = a.token; if (mem.get() === '1') return;
    try {
      const r = await fetch(API, { headers: { Authorization: `Bearer ${await token()}` } });
      if (r.ok) access(true); else if (r.status === 403) access(false);
    } catch (e) { console.warn('ai access', e); }
  }

  /* ---------- for the tools ---------- */
  class Bad extends Error {} // a wrong input: told to the AI, not a fault of the page
  const bad = (m) => { throw new Bad(m); };
  const num = (v, a, b, d) => { v = typeof v === 'string' && v.trim() ? +v : v; return typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  const str = (v, n = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, n) : typeof v === 'number' ? String(v) : '');
  const hex = (v, d) => { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(typeof v === 'string' ? v.trim() : ''); if (!m) return d; const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]; return '#' + h.toLowerCase(); };
  const arr = (v, n = 500) => (Array.isArray(v) ? v.slice(0, n) : v == null ? [] : [v]);
  const r2 = (v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  /* One undo step per message for tools that keep "before" snapshots (Music, Video).
     o = { snap(), undo() → stack, redo() → stack, changed(), run() = the tool's undo } */
  function stepper(o) {
    let mine = null;
    const top = () => { const u = o.undo(); return u[u.length - 1]; };
    return {
      begin() { mine = null; },
      step(fn) {
        const before = o.snap();
        try { return fn(); } finally { // also when it fails halfway: what did change can be undone
          if (o.snap() !== before) { if (mine !== null && top() === mine) o.redo().length = 0; else { o.push(before); mine = top(); } o.changed(); }
        }
      },
      undo: { can: () => mine !== null && top() === mine, run: () => { o.run(); mine = null; } },
    };
  }
  function init(cfg) {
    C = cfg; W = cfg.ko ? KO : EN; build(); makeSwitch(); place();
    check();
  }
  return { init, toggle, get allowed() { return !!bar && allowed(); }, get on() { return !!bar && !bar.hidden; }, get icon() { return IC.chat.replace('<svg', '<svg class="i"'); }, stepper, bad, num, str, hex, arr, r2, send, get busy() { return !!ctl; }, get messages() { return msgs; } };
})();
