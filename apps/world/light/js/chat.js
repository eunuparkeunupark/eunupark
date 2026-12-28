// 왼쪽 아래 채팅창(배경 없음, 줄 수에 맞춰 위로 늘어나고 줄이 없으면 숨김). Enter 로 입력을 열고 Enter 로 보내고 Esc 로 닫는다. 모바일은 창을 탭.
// 서버(lightworld_chat)에는 1분만 남지만(store-fire.js), 이 창은 이번 접속에서 받은 줄을 최근 40줄까지 계속 보여 준다.
// apps/world/js/chat.js 를 바탕으로 했다.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEEP = 40;

export function createChat({ root, store, onNew, onOpen }) {
  const log = root.querySelector('.chat-log'), form = root.querySelector('form'), input = root.querySelector('input');
  let open = false, first = true;
  const lines = new Map(); // id → 줄(서버에서 지워져도 남김)
  const paint = () => {
    const L = [...lines.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-KEEP);
    log.innerHTML = L.map((m) => `<div class="msg${m.sys ? ' sys' : ''}">${m.sys ? '' : `<b>${esc(m.name || 'Guest')}:</b> `}${esc(m.text)}</div>`).join('');
    log.scrollTop = log.scrollHeight;
    root.classList.toggle('empty', !L.length);
  };
  paint();
  store.chat((list) => {
    for (const m of list) if (!lines.has(m.id)) { lines.set(m.id, m); if (!first && onNew) onNew(m); }
    while (lines.size > KEEP * 2) lines.delete(lines.keys().next().value);
    first = false; paint();
  });
  // 차단한 사람이 이미 한 말도 지운다(이 창은 서버에서 지워진 줄도 남겨 두므로 따로)
  store.safety?.on(() => { for (const [id, m] of lines) if (store.safety.has(m.uid)) lines.delete(id); paint(); });
  const setOpen = (v) => {
    open = v; root.classList.toggle('open', v);
    if (v) { input.focus(); onOpen && onOpen(true); } else { input.blur(); onOpen && onOpen(false); }
    log.scrollTop = log.scrollHeight;
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = input.value.trim().slice(0, 300);
    if (t) store.say(t).catch((err) => { console.warn('lightworld chat', err); note('메시지를 보내지 못했어요'); });
    input.value = '';
    setOpen(false);
  });
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } });
  input.addEventListener('keyup', (e) => e.stopPropagation());
  root.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (!open) { e.preventDefault(); setOpen(true); } });
  function note(text) { const id = 'n' + Date.now() + Math.random(); lines.set(id, { id, ts: Date.now(), text, sys: true }); paint(); }
  return { toggle: () => setOpen(!open), get open() { return open; }, note };
}
