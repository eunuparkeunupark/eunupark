// 왼쪽 아래 채팅창(검정 30% 투명). Tab(또는 Enter, 모바일은 창을 탭)으로 입력을 열고 닫는다.
// 닫혀 있을 때는 최근 메시지만 잠깐 보이고 흐려진다.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createChat({ root, store, onSay, onCommand }) {
  const log = root.querySelector('.chat-log'), form = root.querySelector('form'), input = root.querySelector('input');
  let open = false, rows = [], fadeT = 0;
  const paint = () => {
    log.innerHTML = rows.map((m) => `<div class="msg"><b>${esc(m.name || 'Guest')}:</b> ${esc(m.text)}</div>`).join('');
    log.scrollTop = log.scrollHeight;
  };
  const wake = () => { root.classList.add('lively'); clearTimeout(fadeT); fadeT = setTimeout(() => root.classList.remove('lively'), 12000); };
  let first = true;
  store.chat((list) => {
    const grew = list.length && (!rows.length || list[list.length - 1].id !== rows[rows.length - 1].id);
    rows = list; paint();
    if (grew && !first) wake();
    first = false;
  });
  const setOpen = (v) => {
    open = v; root.classList.toggle('open', v);
    if (v) { input.focus(); wake(); } else { input.blur(); }
    log.scrollTop = log.scrollHeight;
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = input.value.trim().slice(0, 300);
    if (t && !(t[0] === '/' && onCommand && onCommand(t))) { store.say(t).catch((err) => console.warn('world chat', err)); onSay && onSay(t); }
    input.value = '';
    setOpen(false);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } });
  root.addEventListener('pointerdown', (e) => { if (!open) { e.preventDefault(); setOpen(true); } });
  return { toggle: () => setOpen(!open), get open() { return open; } };
}
