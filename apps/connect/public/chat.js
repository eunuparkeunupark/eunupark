// 채팅(1대1): 왼쪽 대화 목록 + 오른쪽 대화창(휴대폰은 한 화면씩). 데이터·규칙은 data.js 의 connect_chats / connect_blocks.
import { h, icon, avatarEl, fmtClock, localDate, toast, fmtDur, fmtSize } from './ui.js';
import { readItem, KIND_ICON } from './attach.js';
import { placeCall } from './call.js';
import { pushRow } from './push.js';
import { studioBtn } from './studio.js';
import { bones, play } from './motion.js';

const PAGE = 50;
const MAX_ATTACH = 20; // 한 번에 고를 수 있는 파일 수(메시지는 파일마다 하나)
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

export function viewChat({ app, me, data, errText, report, mediaEl, openViewer }, username) {
  let alive = true;
  const listBox = h('div', { class: 'chat-rows' });
  const room = h('section', { class: 'chat-room', 'aria-label': 'Conversation' });
  const root = h('div', { class: `chat${username ? ' open' : ''}` },
    h('aside', { class: 'chat-list' }, h('h1', {}, 'Chat'), pushRow({ hint: true }), listBox), room);
  app.replaceChildren(root);
  document.body.classList.toggle('in-room', !!username);

  /* 목록 */
  let paintNo = 0;
  async function paintList() {
    const no = ++paintNo;
    if (failed) { listBox.replaceChildren(h('p', { class: 'chat-note' }, failed.code === 'permission-denied' ? DENIED : errText(failed))); return; }
    if (!chats) { listBox.replaceChildren(bones('people', 4)); return; }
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
    const slow = setTimeout(() => { if (alive) room.replaceChildren(bones('people', 1)); }, 140);
    let user = null;
    try { user = await data.getUserByUsername(username); clearTimeout(slow); } catch (e) { clearTimeout(slow); if (alive) room.replaceChildren(h('p', { class: 'chat-note' }, errText(e))); return; }
    if (!alive) return;
    if (!user || user.id === me.id) { room.replaceChildren(h('p', { class: 'chat-note' }, 'User not found')); return; }

    let list = []; let n = PAGE; let off = null; let loaded = false; let picked = null; let blocked = false; let markedAt = 0;
    const body = h('div', { class: 'chat-body', role: 'log', 'aria-label': `Chat with ${user.name}`, tabindex: '0' });
    const input = h('textarea', { rows: 1, maxlength: data.MSG_MAX, placeholder: 'Message', 'aria-label': 'Message', enterkeyhint: 'send' });
    const send = h('button', { class: 'icon-btn primary', type: 'submit', 'aria-label': 'Send', title: 'Send', disabled: true }, icon('send'));
    const picker = h('input', { type: 'file', class: 'sr', multiple: true, tabindex: '-1', 'aria-hidden': 'true' });
    const plus = h('button', { class: 'icon-btn chat-add', type: 'button', 'aria-label': 'Add photo, video, music or file', title: 'Add photo, video, music or file', onClick: () => picker.click() }, icon('plus'));
    const bar = h('i');
    const prog = h('div', { class: 'progress', hidden: true }, bar);
    const tray = h('div', { class: 'chat-tray', hidden: true });
    const row = h('form', { class: 'chat-form' }, picker, plus, input, send);
    const form = h('div', {}, tray, prog, row);
    const blockBtn = h('button', { type: 'button', onClick: async () => {
      menu.hidden = true;
      if (!blocked && !confirm(`Block ${user.name}? They won’t be able to message you.`)) return;
      try { await data.setBlocked(user.id, !blocked); blocked = !blocked; paintBlock(); } catch (e) { toast(errText(e)); }
    } });
    // 신고에는 상대가 보낸 최근 말만 붙인다
    const reportBtn = h('button', { type: 'button', onClick: () => { menu.hidden = true; report(user, { ref: `chat/${user.username}`, sample: list.filter((m) => !m.mine).slice(-15).map((m) => (m.file ? `[${KIND_ICON[m.file.k]}] ${m.file.m.name}`.trim() : m.call ? `[${data.callLabel(m.call)}]` : m.text)).join('\n'), after: () => { blocked = true; paintBlock(); } }); } }, 'Report');
    const menu = h('div', { class: 'menu', hidden: true }, reportBtn, blockBtn);
    const foot = h('div', { class: 'chat-foot' }, form);
    const callBtn = (kind, ic, label) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': `${label} ${user.name}`, title: label, onClick: () => placeCall(user, kind) }, icon(ic));
    const callBtns = h('div', { class: 'chat-call' }, callBtn('a', 'phone', 'Call'), callBtn('v', 'video', 'Video call'));
    function paintBlock() {
      blockBtn.textContent = blocked ? 'Unblock' : 'Block';
      blockBtn.classList.toggle('danger', !blocked);
      callBtns.hidden = blocked;
      foot.replaceChildren(blocked ? h('p', { class: 'chat-note' }, `You blocked ${user.name}.`) : form);
    }
    paintBlock();
    room.replaceChildren(
      h('header', { class: 'chat-head' },
        h('a', { class: 'icon-btn chat-back', href: '#/chat', 'aria-label': 'Back to chats' }, icon('back')),
        h('a', { class: 'chat-who', href: `#/u/${user.username}` }, avatarEl(user, 36), h('b', {}, user.name)),
        callBtns,
        h('div', { class: 'chat-more' },
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', onClick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; } }, icon('more')), menu)),
      body, foot);
    data.isBlocked(user.id).then((v) => { blocked = v; if (alive) paintBlock(); }).catch(() => {});

    const nearEnd = () => body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    /* 첨부: 사진은 말풍선 그림(누르면 크게, 대화 속 사진끼리 넘김), 영상·음악은 그 자리 재생, 그 밖은 받기 */
    const asEntry = (m) => ({ id: m.id, base: m.base, title: '', thumbs: [m.file.thumb], author: { name: m.mine ? me.name : user.name } });
    function fileBubble(m) {
      const { k, thumb, m: meta } = m.file;
      if (k !== 'p') return h('div', { class: `bubble-file k-${k}` }, mediaEl(asEntry(m), m.file, () => {}));
      return h('button', { type: 'button', class: 'bubble-file k-p', 'aria-label': 'Open photo', onClick: () => {
        const photos = list.filter((x) => x.file?.k === 'p');
        openViewer(photos.map((x) => ({ e: asEntry(x), f: x.file })), photos.findIndex((x) => x.id === m.id));
      } }, thumb && h('img', { src: thumb, alt: '', width: meta.w || null, height: meta.h || null }));
    }
    // 통화 기록: 누르면 다시 건다
    const callBubble = (m) => h('button', { type: 'button', class: 'bubble bubble-call', title: 'Call again', onClick: () => { if (!blocked) placeCall(user, m.call.k); } },
      icon(m.call.k === 'v' ? 'video' : 'phone'), h('span', {}, m.call.s ? `${data.callLabel(m.call)} · ${fmtDur(m.call.s)}` : m.mine ? 'No answer' : data.callLabel(m.call)));
    // 줄은 한 번 만들어 계속 쓴다: 새 말이 와도 재생 중인 영상·음악이 끊기지 않게
    const made = new Map();
    const pick = (id) => { picked = picked === id ? null : id; paint(); };
    function msgRow(m) {
      let r = made.get(m.id);
      if (!r) {
        const time = h('small');
        const el = h('div', {},
          m.file ? fileBubble(m) : m.call ? callBubble(m) : h('div', { class: 'bubble', onClick: m.mine ? () => pick(m.id) : null }, m.text),
          time,
          m.mine && (m.file || m.call) && h('button', { class: 'msg-more', type: 'button', 'aria-label': 'Message options', onClick: () => pick(m.id) }, icon('more')),
          m.mine && h('button', { class: 'msg-del', type: 'button', onClick: async () => {
            if (!confirm('Delete this message?')) return;
            try { await data.deleteMessage(user.id, m.id, list[list.length - 1]?.id === m.id, m.file?.m.parts); } catch (e) { toast(errText(e)); }
          } }, 'Delete'));
        r = { el, time }; made.set(m.id, r);
      }
      return r;
    }
    let shown = null; // 지난번에 그린 말들(처음 열 때는 움직이지 않는다)
    function paint() {
      const rows = []; let day = '';
      list.forEach((m, i) => {
        const d = dayLabel(m.at);
        if (d !== day) { day = d; rows.push(h('div', { class: 'chat-day' }, d)); }
        const next = list[i + 1];
        const tail = !next || next.mine !== m.mine || next.at - m.at > 300_000 || dayLabel(next.at) !== d; // 이어 쓴 말은 마지막에만 시각
        const r = msgRow(m);
        r.el.className = `msg${m.mine ? ' mine' : ''}${tail ? ' tail' : ''}${m.id === picked ? ' picked' : ''}`;
        r.time.textContent = fmtClock(m.at); r.time.hidden = !tail;
        rows.push(r.el);
      });
      const keep = nearEnd() ? null : body.scrollHeight - body.scrollTop; const was = body.scrollHeight;
      if (!rows.length) rows.push(h('p', { class: 'chat-note' }, `Say hi to ${user.name}.`));
      const now = new Set(rows);
      [...body.childNodes].forEach((n2) => { if (!now.has(n2)) n2.remove(); });
      let at = body.firstChild; // 이미 제자리인 줄은 건드리지 않는다(떼었다 붙이면 재생이 멈춘다)
      for (const el of rows) { if (el === at) at = at.nextSibling; else body.insertBefore(el, at); }
      const ids = new Set(list.map((m) => m.id));
      for (const id of made.keys()) if (!ids.has(id)) made.delete(id);
      const grew = shown?.size && list.length && !shown.has(list[list.length - 1].id);
      body.scrollTop = keep === null ? body.scrollHeight : body.scrollHeight - keep;
      // 새 말: 앞의 말들이 그만큼 밀려 올라가고, 새 말풍선은 보낸 쪽 아래 모서리에서 자라난다
      if (grew && keep === null) {
        const fresh = list.filter((m) => !shown.has(m.id)).slice(-3).map((m) => made.get(m.id).el);
        const push = Math.min(160, body.scrollHeight - was);
        if (push > 0) [...body.children].slice(-24).forEach((el) => { if (!fresh.includes(el)) play(el, [{ translate: `0 ${push}px` }, { translate: '0 0' }]); });
        fresh.forEach((el) => play(el, [{ opacity: 0, scale: 0.86, translate: `0 ${push}px`, transformOrigin: el.classList.contains('mine') ? '100% 100%' : '0% 100%' }, { opacity: 1, offset: 0.3 }, { opacity: 1, scale: 1, translate: '0 0', transformOrigin: el.classList.contains('mine') ? '100% 100%' : '0% 100%' }], 'snap'));
      }
      shown = new Set(list.map((m) => m.id));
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

    /* 보내기 전 첨부 칸 */
    let items = []; let reading = 0; let sending = false;
    const ready = () => { send.disabled = sending || reading > 0 || !(input.value.trim() || items.length); plus.disabled = sending; };
    function paintTray() {
      tray.hidden = !items.length && !reading;
      tray.replaceChildren(...items.map((it) => h('div', { class: 'tray-item' },
        it.thumb ? h('img', { src: it.thumb, alt: '' }) : h('span', { class: 'tray-name' }, icon(KIND_ICON[it.k]), h('small', {}, it.file.name)),
        it.k !== 'p' && h('span', { class: 'tray-len' }, fmtDur(it.dur) || fmtSize(it.file.size)),
        !sending && studioBtn(it, { max: () => data.MAX_FILE, done: (next) => { const at = items.indexOf(it); if (at < 0 || sending || !row.isConnected) return false; items[at] = next; paintTray(); return true; } }),
        !sending && h('button', { type: 'button', class: 'tray-x', 'aria-label': 'Remove', onClick: () => { items = items.filter((x) => x !== it); paintTray(); } }, icon('close')))),
      ...(reading ? [h('div', { class: 'tray-item wait', 'aria-label': 'Loading' })] : []));
      ready();
    }
    picker.addEventListener('change', async () => {
      const files = [...picker.files]; picker.value = '';
      reading += 1; paintTray();
      for (const f of files) {
        if (items.length >= MAX_ATTACH) { toast(`Up to ${MAX_ATTACH} at once`); break; }
        try { items.push(await readItem(f, data.MAX_FILE)); } catch (ex) { toast(ex.message); }
        paintTray();
      }
      reading -= 1; paintTray();
    });
    const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 140)}px`; ready(); };
    input.addEventListener('input', grow);
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return; // 한글 조합 중 Enter 는 글자 확정
      e.preventDefault(); row.requestSubmit();
    });
    row.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (send.disabled) return;
      const text = input.value.trim();
      input.value = ''; sending = items.length > 0; grow(); input.focus();
      try {
        if (sending) { // 고른 순서대로 하나씩. 중간에 실패하면 남은 것은 그대로 둔다
          paintTray(); prog.hidden = false;
          const all = items.length;
          while (items.length) {
            const done = all - items.length;
            await data.sendMessage(user.id, '', items[0], (f) => { bar.style.width = `${Math.round(((done + f) / all) * 100)}%`; });
            items.shift(); paintTray();
          }
        }
        if (text) await data.sendMessage(user.id, text);
      } catch (ex) {
        if (text && !input.value) input.value = text;
        toast(ex.code === 'permission-denied' ? 'You can’t message this person.' : errText(ex));
      }
      sending = false; prog.hidden = true; bar.style.width = '0'; paintTray(); grow();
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
