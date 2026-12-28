// 채팅(1대1): 왼쪽 대화 목록 + 오른쪽 대화창(휴대폰은 한 화면씩). 데이터·규칙은 data.js 의 connect_chats / connect_blocks.
import { h, icon, avatarEl, fmtClock, localDate, toast } from './ui.js';

const PAGE = 50;
const DENIED = 'Chat is not available yet.'; // 규칙이 아직 게시되지 않았을 때

/* ---------- 내 채팅 목록: 로그인 동안 구독 하나를 툴바(안 읽음 점)와 화면이 같이 쓴다 ---------- */
let stop = null; let owner = null; let chats = null; let failed = null;
const subs = new Set();
const tell = () => subs.forEach((f) => f());
export function startChats(data, uid) {
  if (uid === owner) return;
  stop?.(); stop = null; owner = uid; chats = null; failed = null; tell();
  if (!uid) return;
  stop = data.watchChats((list) => { chats = list; failed = null; tell(); }, (e) => { console.warn('chats', e); failed = e; owner = null; tell(); });
}
export const hasUnread = () => (chats || []).some((c) => c.unread);
export const onChats = (f) => { subs.add(f); return () => subs.delete(f); };

/* ---------- 작은 도우미 ---------- */
const DAY = 86400_000;
function dayLabel(t) {
  const d = localDate(t);
  if (d === localDate()) return 'Today';
  if (d === localDate(Date.now() - DAY)) return 'Yesterday';
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: d.slice(0, 4) === localDate().slice(0, 4) ? undefined : 'numeric' });
}
const shortTime = (t) => (localDate(t) === localDate() ? fmtClock(t) : dayLabel(t));

export function viewChat({ app, me, data, errText, report }, username) {
  let alive = true;
  const listBox = h('div', { class: 'chat-rows' });
  const room = h('section', { class: 'chat-room', 'aria-label': 'Conversation' });
  const root = h('div', { class: `chat${username ? ' open' : ''}` },
    h('aside', { class: 'chat-list' }, h('h1', {}, 'Chat'), listBox), room);
  app.replaceChildren(root);
  document.body.classList.toggle('in-room', !!username);

  /* 목록 */
  let paintNo = 0;
  async function paintList() {
    const no = ++paintNo;
    if (failed) { listBox.replaceChildren(h('p', { class: 'chat-note' }, failed.code === 'permission-denied' ? DENIED : errText(failed))); return; }
    if (!chats) { listBox.replaceChildren(h('p', { class: 'chat-note' }, 'Loading…')); return; }
    const rows = (await Promise.all(chats.map(async (c) => ({ c, user: await data.getUserById(c.other).catch(() => null) }))))
      .filter((r) => r.user && r.user.username !== 'deleted');
    if (!alive || no !== paintNo) return;
    if (!rows.length) { listBox.replaceChildren(h('p', { class: 'chat-note' }, 'No chats yet. Open someone’s profile and press Chat.')); return; }
    listBox.replaceChildren(...rows.map(({ c, user }) => h('a', {
      class: `chat-row${c.unread ? ' unread' : ''}`, href: `#/chat/${user.username}`, 'aria-current': user.username === username ? 'true' : null,
    },
    avatarEl(user, 48),
    h('span', { class: 'chat-row-text' }, h('b', {}, user.name), h('span', {}, `${c.mine ? 'You: ' : ''}${c.text || 'Message deleted'}`)),
    h('span', { class: 'chat-row-side' }, h('small', {}, shortTime(c.at)), c.unread && h('i', { class: 'dot', 'aria-label': 'Unread' })))));
  }

  /* 대화창 */
  let closeRoom = () => {};
  async function openRoom() {
    if (!username) { room.replaceChildren(h('p', { class: 'chat-note' }, 'Pick a chat.')); return; }
    room.replaceChildren(h('p', { class: 'chat-note' }, 'Loading…'));
    let user = null;
    try { user = await data.getUserByUsername(username); } catch (e) { if (alive) room.replaceChildren(h('p', { class: 'chat-note' }, errText(e))); return; }
    if (!alive) return;
    if (!user || user.id === me.id) { room.replaceChildren(h('p', { class: 'chat-note' }, 'User not found')); return; }

    let list = []; let n = PAGE; let off = null; let loaded = false; let picked = null; let blocked = false; let markedAt = 0;
    const body = h('div', { class: 'chat-body', role: 'log', 'aria-label': `Chat with ${user.name}`, tabindex: '0' });
    const input = h('textarea', { rows: 1, maxlength: data.MSG_MAX, placeholder: 'Message', 'aria-label': 'Message', enterkeyhint: 'send' });
    const send = h('button', { class: 'icon-btn primary', type: 'submit', 'aria-label': 'Send', title: 'Send', disabled: true }, icon('send'));
    const form = h('form', { class: 'chat-form' }, input, send);
    const blockBtn = h('button', { type: 'button', onClick: async () => {
      menu.hidden = true;
      if (!blocked && !confirm(`Block ${user.name}? They won’t be able to message you.`)) return;
      try { await data.setBlocked(user.id, !blocked); blocked = !blocked; paintBlock(); } catch (e) { toast(errText(e)); }
    } });
    // 신고에는 상대가 보낸 최근 말만 붙인다
    const reportBtn = h('button', { type: 'button', onClick: () => { menu.hidden = true; report(user, { ref: `chat/${user.username}`, sample: list.filter((m) => !m.mine).slice(-15).map((m) => m.text).join('\n'), after: () => { blocked = true; paintBlock(); } }); } }, 'Report');
    const menu = h('div', { class: 'menu', hidden: true }, reportBtn, blockBtn);
    const foot = h('div', { class: 'chat-foot' }, form);
    function paintBlock() {
      blockBtn.textContent = blocked ? 'Unblock' : 'Block';
      blockBtn.classList.toggle('danger', !blocked);
      foot.replaceChildren(blocked ? h('p', { class: 'chat-note' }, `You blocked ${user.name}.`) : form);
    }
    paintBlock();
    room.replaceChildren(
      h('header', { class: 'chat-head' },
        h('a', { class: 'icon-btn chat-back', href: '#/chat', 'aria-label': 'Back to chats' }, icon('back')),
        h('a', { class: 'chat-who', href: `#/u/${user.username}` }, avatarEl(user, 36), h('b', {}, user.name)),
        h('div', { class: 'chat-more' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', onClick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; } }, icon('more')), menu)),
      body, foot);
    data.isBlocked(user.id).then((v) => { blocked = v; if (alive) paintBlock(); }).catch(() => {});

    const nearEnd = () => body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    function paint() {
      const rows = []; let day = '';
      list.forEach((m, i) => {
        const d = dayLabel(m.at);
        if (d !== day) { day = d; rows.push(h('div', { class: 'chat-day' }, d)); }
        const next = list[i + 1];
        const tail = !next || next.mine !== m.mine || next.at - m.at > 300_000 || dayLabel(next.at) !== d; // 이어 쓴 말은 마지막에만 시각
        rows.push(h('div', { class: `msg${m.mine ? ' mine' : ''}${tail ? ' tail' : ''}${m.id === picked ? ' picked' : ''}` },
          h('div', { class: 'bubble', onClick: m.mine ? () => { picked = picked === m.id ? null : m.id; paint(); } : null }, m.text),
          tail && h('small', {}, fmtClock(m.at)),
          m.mine && h('button', { class: 'msg-del', type: 'button', onClick: async () => {
            if (!confirm('Delete this message?')) return;
            try { await data.deleteMessage(user.id, m.id, i === list.length - 1); } catch (e) { toast(errText(e)); }
          } }, 'Delete')));
      });
      const keep = nearEnd() ? null : body.scrollHeight - body.scrollTop;
      if (!rows.length) rows.push(h('p', { class: 'chat-note' }, `Say hi to ${user.name}.`));
      body.replaceChildren(...rows);
      body.scrollTop = keep === null ? body.scrollHeight : body.scrollHeight - keep;
    }
    function listen() {
      off?.();
      loaded = false;
      off = data.watchMessages(user.id, n, (ms) => {
        const mineNew = ms.length && ms[ms.length - 1].mine && ms[ms.length - 1].id !== list[list.length - 1]?.id;
        list = ms; loaded = true; paint();
        if (mineNew) body.scrollTop = body.scrollHeight;
        markRead();
      }, (e) => { console.warn('messages', e); body.replaceChildren(h('p', { class: 'chat-note' }, e.code === 'permission-denied' ? DENIED : errText(e))); });
    }
    // 보고 있는 동안 온 말은 읽은 것으로. 같은 말에 두 번 쓰지 않는다.
    function markRead() {
      const c = (chats || []).find((x) => x.other === user.id);
      if (!c?.unread || document.hidden || c.at === markedAt) return;
      markedAt = c.at;
      data.markChatRead(user.id).catch((e) => console.warn('read', e));
    }
    body.addEventListener('scroll', () => { if (loaded && body.scrollTop < 60 && list.length >= n) { n += PAGE; listen(); } }, { passive: true });

    const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 140)}px`; send.disabled = !input.value.trim(); };
    input.addEventListener('input', grow);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return; // 한글 조합 중 Enter 는 글자 확정
      e.preventDefault(); form.requestSubmit();
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      input.value = ''; grow(); input.focus();
      try { await data.sendMessage(user.id, text); } catch (ex) {
        if (!input.value) { input.value = text; grow(); }
        toast(ex.code === 'permission-denied' ? 'You can’t message this person.' : errText(ex));
      }
    });

    const offChats = onChats(markRead);
    const onShow = () => markRead();
    document.addEventListener('visibilitychange', onShow);
    // 휴대폰 키보드가 올라오면 그만큼 대화창을 줄인다
    const vv = window.visualViewport;
    const fit = () => { if (window.innerWidth <= 760) window.scrollTo(0, 0); root.style.setProperty('--vvh', `${Math.round(vv.height)}px`); if (nearEnd()) body.scrollTop = body.scrollHeight; };
    vv?.addEventListener('resize', fit); if (vv) fit();
    listen();
    if (window.matchMedia('(hover: hover)').matches) input.focus();
    closeRoom = () => { off?.(); offChats(); document.removeEventListener('visibilitychange', onShow); vv?.removeEventListener('resize', fit); };
  }

  startChats(data, me.id); // 앞서 실패해서 끊겼으면 다시
  const offList = onChats(paintList);
  paintList();
  openRoom();
  return () => { alive = false; offList(); closeRoom(); document.body.classList.remove('in-room'); };
}
