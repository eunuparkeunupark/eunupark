// 왼쪽 아래 채팅창(검정 30% 투명). Enter(모바일은 창을 탭)로 입력을 열고, Enter 로 보내고 Esc 로 닫는다.
// 닫혀 있을 때는 줄마다 도착한 뒤 12초만 보이고 그 줄만 흐려져 사라진다. 열면 최근 1분 기록이 보인다(1분 지나면 서버에서도 지워진다, store-fire.js).
// 줄 오른쪽에는 쓴 시각(HH:MM, 내 시계).
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LIVE = 12000, FADE = 1000, TTL = 60000;
const hhmm = (ts) => { const d = new Date(typeof ts === 'number' ? ts : ts && ts.toMillis ? ts.toMillis() : Date.now()); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

export function createChat({ root, store, onSay, onCommand, onClose, onNew, onLog }) {
  const log = root.querySelector('.chat-log'), form = root.querySelector('form'), input = root.querySelector('input');
  let open = false, rows = [], notes = [], first = true;
  const seen = new Map(); // id → 내가 처음 받은 시각(남의 시계가 틀려도 12초는 내 기준)
  const gone = (m) => Date.now() - (seen.get(m.id) || m.ts || 0) > TTL;
  const all = () => [...rows, ...notes].filter((m) => !gone(m)).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const age = (m) => Date.now() - (seen.get(m.id) || 0);
  const cls = (m) => { const a = age(m); return a > LIVE ? ' old' : a > LIVE - FADE ? ' fading' : ''; };
  const paint = () => {
    log.innerHTML = all().map((m) => `<div class="msg${cls(m)}${m.sys ? ' sys' : ''}" data-id="${esc(m.id)}"><span class="tx">${m.sys ? '' : `<b>${esc(m.name || 'Guest')}:</b> `}${esc(m.text)}</span><time>${hhmm(m.ts)}</time></div>`).join('');
    log.scrollTop = log.scrollHeight;
    tick();
  };
  // 1초마다 줄별 상태만 바꾼다
  function tick() {
    let live = false;
    for (const el of log.children) {
      const a = Date.now() - (seen.get(el.dataset.id) || 0);
      el.classList.toggle('fading', a > LIVE - FADE && a <= LIVE); el.classList.toggle('old', a > LIVE);
      if (a <= LIVE) live = true;
    }
    root.classList.toggle('lively', live);
    if ([...rows, ...notes].some((m) => gone(m) && log.querySelector(`[data-id="${CSS.escape(m.id)}"]`))) paint(); // 1분 지난 줄은 목록에서도 뺀다
  }
  const timer = setInterval(tick, 500), off = store.chat((list) => {
    for (const m of list) if (!seen.has(m.id)) { seen.set(m.id, first ? 0 : Date.now()); if (onLog) onLog(m); if (!first && onNew) onNew(m); } // onNew: 말풍선(bubbles.js)
    rows = list; first = false; paint();
  });
  const setOpen = (v) => {
    open = v; root.classList.toggle('open', v);
    if (v) input.focus(); else { input.blur(); onClose && onClose(); }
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
  return {
    dispose() { clearInterval(timer); off?.(); root.remove(); }, // 집(home/meet.js)은 갈 때마다 새로 만든다
    toggle: () => setOpen(!open), get open() { return open; },
    // 나에게만 보이는 알림 줄(관리자 명령 결과 등)
    note(text) { const id = 'n' + Date.now() + Math.random(); seen.set(id, Date.now()); notes.push({ id, ts: Date.now(), text, sys: true }); notes = notes.slice(-10); paint(); },
  };
}
