// WhyDaily front-end: tiny hash router + vanilla DOM (no build step). Structure follows apps/connect.
import * as data from './data.js';
import { renderComposer } from './composer.js';
import { compressAvatar, safeImg } from './image.js';
import { h, icon, ICONS, moodFace, avatarEl, timeAgo, toast, dayLabel, dayShort, fmtDate, localDate } from './ui.js';

const $ = (sel, root = document) => root.querySelector(sel);

/* ---------- state ---------- */
let me = null;
let cleanup = () => {};
const app = $('#app');
const status = (cls, msg) => app.replaceChildren(h('div', { class: cls }, msg));
const pageOf = (user) => (me?.id === user.id ? 'your page' : `${user.name}'s page`);

/* ---------- account area + notifications ---------- */
function renderAccount() {
  const box = $('#account');
  box.replaceChildren();
  $('#bell').hidden = !me;
  if (!me) {
    box.append(h('button', { class: 'btn sm', onClick: () => openAuthModal() }, 'Log in'));
    return;
  }
  const menu = h('div', { class: 'menu', hidden: true },
    h('div', { class: 'who' }, `Signed in as @${me.username}`),
    h('a', { href: `#/u/${me.username}`, onClick: () => { menu.hidden = true; } }, 'My page'),
    h('button', { onClick: () => { menu.hidden = true; openSettings(); } }, 'Settings'),
    h('button', { onClick: logout }, 'Log out'));
  const btn = h('button', {
    class: 'avatar-btn', 'aria-label': 'Account menu', 'aria-haspopup': 'menu',
    onClick: (e) => { e.stopPropagation(); closePanels(menu); menu.hidden = !menu.hidden; },
  }, avatarEl(me, 36));
  box.append(btn, menu);
  refreshBell();
}

function closePanels(except) {
  document.querySelectorAll('.menu, .notif-panel').forEach((m) => { if (m !== except) m.hidden = true; });
}
document.addEventListener('click', (e) => {
  document.querySelectorAll('.menu, .notif-panel').forEach((m) => { if (!m.contains(e.target)) m.hidden = true; });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeModal(); closePanels(); }
});

async function refreshBell() {
  if (!me) return;
  try {
    const list = await data.listNotifs();
    $('#bell').classList.toggle('unread', list.some((n) => n.createdAt > me.notifSeenAt));
  } catch (e) { console.warn('notifications', e); }
}

const NOTIF_TEXT = { like: 'liked your diary', comment: 'commented on your diary', follow: 'started following you' };
$('#bell').addEventListener('click', async (e) => {
  e.stopPropagation();
  const panel = $('#notif-panel');
  closePanels(panel);
  if (!panel.hidden) { panel.hidden = true; return; }
  panel.hidden = false;
  panel.replaceChildren(h('div', { class: 'notif-empty' }, 'Loading…'));
  let list;
  try { list = await data.listNotifs(); } catch (ex) { panel.replaceChildren(h('div', { class: 'notif-empty' }, ex.message)); return; }
  const seen = me.notifSeenAt;
  panel.replaceChildren(
    h('div', { class: 'notif-title' }, 'Notifications'),
    ...(list.length ? list.map((n) => h('a', {
      class: `notif${n.createdAt > seen ? ' new' : ''}`,
      href: n.entryId ? `#/e/${n.entryId}` : `#/u/${n.from.username}`,
      onClick: () => { panel.hidden = true; },
    }, avatarEl(n.from, 34), h('span', {}, h('b', {}, n.from.name), ` ${NOTIF_TEXT[n.kind] || ''}`, h('small', {}, timeAgo(n.createdAt)))))
      : [h('div', { class: 'notif-empty' }, 'No notifications yet.')]));
  $('#bell').classList.remove('unread');
  data.markNotifsSeen().then(async () => { me = await data.refreshMe(); }).catch(() => {});
});

async function logout() {
  await data.logout();
  me = null;
  renderAccount();
  toast('Logged out');
  route();
}

/* ---------- modals ---------- */
let lastFocus = null;
function openModal(content, { cls = '' } = {}) {
  closeModal();
  lastFocus = document.activeElement;
  const overlay = h('div', { class: 'overlay', onMousedown: (e) => { if (e.target === overlay) closeModal(); } },
    h('div', { class: `modal ${cls}`, role: 'dialog', 'aria-modal': 'true' }, content));
  $('#modal-root').append(overlay);
  (overlay.querySelector('input, textarea') || overlay.querySelector('button'))?.focus();
  return overlay;
}
function closeModal() {
  const o = $('#modal-root .overlay');
  if (!o) return;
  o.remove();
  lastFocus?.focus?.();
}

const GOOGLE_G = '<svg viewBox="0 0 48 48" width="18" height="18"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';

const ERRORS = {
  'auth/popup-blocked': 'Please allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'This domain is not authorized in Firebase yet (Authentication → Settings → Authorized domains).',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'permission-denied': 'Not allowed. (If you are the site owner: make sure the Firestore rules are published.)',
};
const errText = (ex) => ERRORS[ex.code] || ex.message;

function openAuthModal(then) {
  const err = h('p', { class: 'form-error' });
  const btn = h('button', { type: 'button', class: 'google-btn' }, h('span', { html: GOOGLE_G, style: { display: 'contents' } }), 'Continue with Google');
  btn.addEventListener('click', async () => {
    err.textContent = ''; btn.disabled = true;
    try {
      me = await data.loginWithGoogle();
      closeModal(); renderAccount(); toast(`Welcome, ${me.name}!`);
      route(); then?.();
    } catch (ex) {
      if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(ex.code)) err.textContent = errText(ex);
    } finally { btn.disabled = false; }
  });
  openModal(h('div', {},
    h('h2', {}, 'Join WhyDaily'),
    h('p', { class: 'hint' }, 'Log in to write your diary, follow friends and comment.'),
    h('div', { class: 'google-slot' }, btn),
    err,
    h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Cancel'))));
}

function requireLogin(then) {
  if (me) return true;
  openAuthModal(then);
  return false;
}

/* ---------- settings (PDF p.4) ---------- */
function segmented(options, value) {
  let current = value;
  const wrap = h('div', { class: 'seg', role: 'radiogroup' });
  const btns = options.map(([v, label]) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(v === current),
    onClick: () => { current = v; btns.forEach((b, i) => b.setAttribute('aria-checked', String(options[i][0] === v))); },
  }, label));
  wrap.append(...btns);
  return { el: wrap, get value() { return current; } };
}

function openSettings() {
  let avatar; // undefined = 그대로
  const preview = h('div', { class: 'set-avatar' }, avatarEl(me, 72));
  const file = h('input', { type: 'file', class: 'sr', accept: 'image/*' });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      avatar = await compressAvatar(f);
      preview.replaceChildren(avatarEl({ name: me.name, avatar }, 72));
    } catch (ex) { toast(ex.message); }
  });
  const name = h('input', { value: me.name, maxlength: 40, required: true });
  const bio = h('textarea', { rows: 2, maxlength: 200 }, me.bio || '');
  const account = segmented([['anyone', 'Anyone'], ['friends', 'Friends'], ['only', 'Only Me']], me.accountType);
  const comment = segmented([['allowed', 'Allowed'], ['friends', 'Friends'], ['banned', 'Banned']], me.commentPolicy);
  const err = h('p', { class: 'form-error' });
  const submit = h('button', { class: 'btn', type: 'submit' }, 'Save');
  openModal(h('form', {
    class: 'settings',
    onSubmit: async (e) => {
      e.preventDefault(); submit.disabled = true; err.textContent = '';
      try {
        me = await data.updateProfile({
          name: name.value.trim(), bio: bio.value, avatar, accountType: account.value, commentPolicy: comment.value,
        });
        closeModal(); renderAccount(); toast('Saved'); route();
      } catch (ex) { err.textContent = errText(ex); submit.disabled = false; }
    },
  },
  h('h2', {}, 'Settings'),
  h('h3', {}, 'Profile Picture'),
  h('div', { class: 'set-row' }, preview, file,
    h('div', { class: 'set-actions' },
      h('button', { class: 'btn sm secondary', type: 'button', onClick: () => file.click() }, 'Change photo'),
      me.avatar && h('button', { class: 'btn sm text', type: 'button', onClick: () => { avatar = null; preview.replaceChildren(avatarEl({ name: me.name }, 72)); } }, 'Remove'))),
  h('label', { class: 'field' }, h('span', {}, 'Name'), name),
  h('label', { class: 'field' }, h('span', {}, 'Bio'), bio),
  h('h3', {}, 'Account Type'),
  account.el,
  h('p', { class: 'set-hint' }, 'Who can read your diary. Friends = people who follow you and you follow back.'),
  h('h3', {}, 'Comment'),
  comment.el,
  err,
  h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Cancel'), submit)), { cls: 'wide' });
}

/* ---------- photo viewer ---------- */
async function openViewer(entry, start) {
  let i = start;
  let photos = entry.thumbs.slice();
  const img = h('img', { alt: '' });
  const counter = h('span', { class: 'viewer-count' });
  const show = () => { img.src = safeImg(photos[i]) || ''; counter.textContent = photos.length > 1 ? `${i + 1} / ${photos.length}` : ''; };
  const step = (d) => { i = (i + d + photos.length) % photos.length; show(); };
  const ov = openModal(h('div', { class: 'viewer' },
    img,
    photos.length > 1 && h('button', { class: 'viewer-nav prev', 'aria-label': 'Previous', onClick: () => step(-1) }, '‹'),
    photos.length > 1 && h('button', { class: 'viewer-nav next', 'aria-label': 'Next', onClick: () => step(1) }, '›'),
    counter,
    h('button', { class: 'viewer-close', 'aria-label': 'Close', onClick: closeModal }, '✕')), { cls: 'viewer-modal' });
  show();
  const onKey = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
  document.addEventListener('keydown', onKey);
  new MutationObserver((_, obs) => { if (!ov.isConnected) { document.removeEventListener('keydown', onKey); obs.disconnect(); } })
    .observe($('#modal-root'), { childList: true });
  try { photos = await data.getPhotos(entry); if (ov.isConnected) show(); } catch (e) { console.warn(e); }
}

/* ---------- entry card (PDF p.1, p.5) ---------- */
function entryCard(entry) {
  const { author } = entry;
  let comments = null;
  let expanded = false;
  let replyTo = null;
  const commentsBox = h('div', { class: 'e-comments' });
  const more = h('button', { class: 'see-more', type: 'button' });
  const heartN = h('span', {}, entry.likes);
  const commentN = h('span', {}, entry.comments);
  const viewsN = h('span', {}, entry.views);

  const like = h('button', { class: 'like-btn', 'aria-pressed': 'false', 'aria-label': 'Like', onClick: async () => {
    if (!requireLogin()) return;
    try {
      const r = await data.toggleLike(entry);
      like.setAttribute('aria-pressed', String(r.liked)); heartN.textContent = r.likes; entry.likes = r.likes;
    } catch (e) { toast(errText(e)); }
  } }, icon('heart'), heartN);
  if (me) data.isLiked(entry.id).then((v) => like.setAttribute('aria-pressed', String(v))).catch(() => {});

  const canComment = !me ? true : me.id === author.id || author.commentPolicy !== 'banned';
  const input = h('input', { type: 'text', maxlength: 500, placeholder: 'Write a comment…', 'aria-label': 'Add a comment', autocomplete: 'off' });
  const replying = h('div', { class: 'replying', hidden: true });
  const setReply = (c) => {
    replyTo = c;
    replying.hidden = !c;
    replying.replaceChildren(h('span', {}, c ? `Replying to ${c.author.name}` : ''), h('button', { type: 'button', onClick: () => setReply(null) }, '✕'));
    if (c) input.focus();
  };
  input.addEventListener('focus', () => { if (!me) { input.blur(); requireLogin(); } });
  const compose = h('form', {
    class: 'compose',
    onSubmit: async (e) => {
      e.preventDefault();
      const body = input.value.trim();
      if (!body || !requireLogin()) return;
      input.disabled = true;
      try {
        comments.push(await data.addComment(entry, body, replyTo));
        input.value = ''; setReply(null); paint();
      } catch (ex) {
        toast(ex.code === 'permission-denied' && author.commentPolicy === 'friends' ? 'Only friends can comment on this diary.' : errText(ex));
      } finally { input.disabled = false; input.focus(); }
    },
  }, replying, input);

  const commentEl = (c, isReply) => h('div', { class: `comment${isReply ? ' reply' : ''}` },
    h('a', { href: `#/u/${c.author.username}`, class: 'c-avatar' }, avatarEl(c.author, 28)),
    h('div', {},
      h('div', { class: 'c-name' }, c.author.name, h('small', {}, timeAgo(c.createdAt))),
      h('div', { class: 'c-text' }, c.body),
      expanded && h('div', { class: 'c-actions' },
        canComment && h('button', { type: 'button', onClick: () => { if (requireLogin()) setReply(c); } }, 'Reply'),
        (me?.id === c.author.id || me?.id === author.id) && h('button', {
          type: 'button',
          onClick: async () => {
            const gone = comments.filter((x) => x.id === c.id || x.parentId === c.id).map((x) => x.id);
            try { await data.deleteComments(entry, gone); } catch (ex) { return toast(errText(ex)); }
            comments = comments.filter((x) => !gone.includes(x.id));
            paint();
          },
        }, 'Delete'))));

  function paint() {
    commentN.textContent = comments.length;
    const tops = comments.filter((c) => !c.parentId);
    if (!expanded) {
      commentsBox.replaceChildren(...tops.slice(0, 1).map((c) => commentEl(c, false)));
      more.hidden = !(comments.length > 1 || canComment);
      more.textContent = comments.length > 1 ? `View all ${comments.length} comments` : (comments.length ? 'Reply' : 'Add a comment');
      return;
    }
    const rows = [];
    for (const t of tops) {
      rows.push(commentEl(t, false));
      comments.filter((c) => c.parentId === t.id).forEach((r) => rows.push(commentEl(r, true)));
    }
    if (!rows.length) rows.push(h('p', { class: 'no-comments' }, canComment ? 'No comments yet.' : 'Comments are turned off.'));
    commentsBox.replaceChildren(...rows, canComment ? compose : '');
    more.textContent = 'Hide comments';
    more.hidden = false;
  }
  more.addEventListener('click', async () => {
    expanded = !expanded;
    if (!comments) comments = await data.getComments(entry.id).catch(() => []);
    paint();
  });
  if (entry.comments > 0) data.getComments(entry.id).then((c) => { comments = c; paint(); }).catch(() => { comments = []; paint(); });
  else { comments = []; paint(); }

  const thumbs = entry.thumbs.map(safeImg).filter(Boolean);
  const owner = me?.id === author.id;
  let ownerMenu = null;
  if (owner) {
    const menu = h('div', { class: 'menu e-menu', hidden: true },
      h('a', { href: `#/e/${entry.id}/edit` }, 'Edit'),
      h('button', {
        class: 'danger', type: 'button',
        onClick: async () => {
          menu.hidden = true;
          if (!confirm('Delete this diary?')) return;
          try { await data.deleteEntry(entry); } catch (e) { return toast(errText(e)); }
          toast('Deleted'); location.hash = `#/u/${me.username}`;
        },
      }, 'Delete'));
    ownerMenu = h('div', { class: 'e-more' },
      h('button', {
        class: 'icon-btn sm', type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu',
        onClick: (e) => { e.stopPropagation(); closePanels(menu); menu.hidden = !menu.hidden; },
      }, icon('more')),
      menu);
  }
  return h('article', { class: 'entry' },
    h('a', { class: 'e-author', href: `#/u/${author.username}` }, avatarEl(author, 48), h('span', {}, author.name)),
    h('div', { class: 'e-head' },
      h('div', { class: 'e-headtext' },
        h('a', { class: 'e-day', href: `#/e/${entry.id}` }, h('b', {}, dayLabel(entry)), h('span', { class: 'e-date' }, fmtDate(entry.date))),
        h('h2', { class: 'e-title' }, h('a', { href: `#/e/${entry.id}` }, entry.title))),
      h('span', { class: 'e-mood', title: `Mood ${entry.mood}/5` }, moodFace(entry.mood, true))),
    thumbs.length > 0 && h('div', { class: `e-photos n-${thumbs.length}` }, thumbs.map((t, i) => h('button', {
      type: 'button', class: 'e-photo', 'aria-label': `Photo ${i + 1}`, onClick: () => openViewer(entry, i),
    }, h('img', { src: t, alt: '', loading: 'lazy' })))),
    entry.body && h('p', { class: 'e-body' }, entry.body),
    h('div', { class: 'e-stats' },
      like,
      h('span', { class: 'stat' }, icon('eye'), viewsN),
      h('span', { class: 'stat' }, icon('chat'), commentN),
      ownerMenu),
    commentsBox,
    more);
}

/* ---------- home feed ---------- */
async function viewHome() {
  let res;
  try { res = await data.listHome(); } catch (e) { return status('error-box', errText(e)); }
  const { kind, entries } = res;
  app.replaceChildren(h('div', { class: 'feed' },
    kind === 'discover' && h('div', { class: 'feed-label' }, me ? 'Discover — follow people to see their diaries here' : 'Discover'),
    entries.length ? entries.map((e) => entryCard(e))
      : h('div', { class: 'empty' }, me ? 'No diaries yet — hit the + button to write your first one.' : 'No diaries yet.')));
}

/* ---------- profile (PDF p.2, p.3) ---------- */
function gridCard(e) {
  const t = safeImg(e.thumbs[0]);
  return h('a', { class: `tile mood-${e.mood}${t ? '' : ' no-photo'}`, href: `#/e/${e.id}`, 'aria-label': `${dayLabel(e)}: ${e.title}` },
    t && h('img', { src: t, alt: '', loading: 'lazy', draggable: 'false' }),
    h('span', { class: `tile-day${e.sub > 1 ? ' long' : ''}` }, dayShort(e)),
    h('span', { class: 'tile-title' }, e.title),
    h('span', { class: 'tile-stats' }, h('span', {}, icon('heart'), e.likes), h('span', {}, icon('eye'), e.views), h('span', {}, icon('chat'), e.comments)));
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function calendar(entries) {
  const latest = entries[0] ? new Date(entries[0].createdAt) : new Date();
  let y = latest.getFullYear(); let m = latest.getMonth();
  const byDay = new Map();
  for (const e of entries) { // 최신순이라 날짜별 첫 항목이 그날의 마지막 일기
    const [ey, em, ed] = e.date.split('-').map(Number);
    const k = `${ey}-${em - 1}-${ed}`;
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(e);
  }
  const box = h('div', { class: 'cal' });
  const paint = () => {
    const first = new Date(y, m, 1).getDay();
    const days = new Date(y, m + 1, 0).getDate();
    const today = new Date();
    const cells = [];
    for (let i = 0; i < first; i++) cells.push(h('div', { class: 'cal-cell blank' }));
    for (let d = 1; d <= days; d++) {
      const list = byDay.get(`${y}-${m}-${d}`) || [];
      const e = list[0];
      const t = e && safeImg(e.thumbs[0]);
      const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
      cells.push(e
        ? h('a', { class: `cal-cell has mood-${e.mood}${t ? '' : ' no-photo'}${isToday ? ' today' : ''}`, href: `#/e/${e.id}`, title: list.map((x) => `${dayLabel(x)}: ${x.title}`).join('\n') },
          t && h('img', { src: t, alt: '' }), h('span', { class: 'cal-d' }, d), h('span', { class: 'cal-n' }, dayShort(e)), list.length > 1 && h('span', { class: 'cal-more' }, `+${list.length - 1}`))
        : h('div', { class: `cal-cell${isToday ? ' today' : ''}` }, h('span', { class: 'cal-d' }, d)));
    }
    box.replaceChildren(
      h('div', { class: 'cal-head' },
        h('button', { type: 'button', 'aria-label': 'Previous month', onClick: () => { m -= 1; if (m < 0) { m = 11; y -= 1; } paint(); } }, '‹'),
        h('span', {}, `${MONTHS[m]} ${y}`),
        h('button', { type: 'button', 'aria-label': 'Next month', onClick: () => { m += 1; if (m > 11) { m = 0; y += 1; } paint(); } }, '›')),
      h('div', { class: 'cal-grid' }, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => h('div', { class: 'cal-wd' }, d)), cells));
  };
  paint();
  return box;
}

async function viewProfile(username) {
  let profile; let rel; let entries; let counts;
  try {
    profile = await data.getUserByUsername(username);
    if (!profile) return status('error-box', 'User not found');
    [rel, counts] = await Promise.all([data.relation(profile.id), data.followCounts(profile.id)]);
    entries = await data.listUserEntries(profile.id, rel);
  } catch (e) { return status('error-box', errText(e)); }
  document.title = `${profile.name} · WhyDaily`;

  let tab = 'photo';
  try { tab = sessionStorage.getItem('wd-tab') || 'photo'; } catch { /* noop */ }
  const body = h('div', { class: 'profile-body' });
  const tabs = [['photo', 'Photo'], ['calendar', 'Calendar']].map(([k, label]) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(k === tab),
    onClick: () => { tab = k; try { sessionStorage.setItem('wd-tab', k); } catch { /* noop */ } tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k))); paintBody(); },
    'data-k': k,
  }, label));
  function paintBody() {
    if (!entries.length) {
      let msg = rel.self ? 'No diaries yet — hit the + button to write Day 1.' : 'No diaries yet.';
      if (!rel.self && profile.accountType === 'only') msg = 'This diary is private.';
      if (!rel.self && profile.accountType === 'friends' && !rel.friends) msg = 'Only friends can read this diary. Follow each other to become friends.';
      return body.replaceChildren(h('div', { class: 'empty' }, msg));
    }
    body.replaceChildren(tab === 'calendar' ? calendar(entries) : h('div', { class: 'tiles' }, entries.map(gridCard)));
  }

  const followersN = h('b', {}, counts.followers);
  let followBtn = null;
  if (rel.self) {
    followBtn = h('button', { class: 'btn secondary follow-btn', onClick: openSettings }, 'Edit profile');
  } else {
    const label = () => (rel.following ? (rel.followedBy ? 'Friends' : 'Following') : (rel.followedBy ? 'Follow back' : 'Follow'));
    followBtn = h('button', { class: 'btn follow-btn', 'aria-pressed': String(rel.following) }, label());
    followBtn.addEventListener('click', async () => {
      if (!requireLogin()) return;
      followBtn.disabled = true;
      try {
        if (rel.following) { await data.unfollow(profile.id); counts.followers -= 1; } else { await data.follow(profile.id); counts.followers += 1; }
        rel.following = !rel.following; rel.friends = rel.following && rel.followedBy;
        followBtn.textContent = label(); followBtn.setAttribute('aria-pressed', String(rel.following)); followersN.textContent = counts.followers;
        entries = await data.listUserEntries(profile.id, rel); paintBody();
      } catch (e) { toast(errText(e)); } finally { followBtn.disabled = false; }
    });
  }

  app.replaceChildren(
    h('section', { class: 'profile' },
      h('div', { class: 'p-avatar' }, avatarEl(profile, 104), profile.entryCount > 0 && h('span', { class: 'p-badge', title: 'Days written' }, profile.entryCount)),
      h('h1', {}, profile.name),
      profile.bio && h('p', { class: 'bio' }, profile.bio),
      h('p', { class: 'p-counts' }, followersN, ' followers · ', h('b', {}, counts.following), ' following'),
      followBtn),
    h('div', { class: 'tabs-row' }, h('div', { class: 'seg tabs', role: 'group', 'aria-label': 'View' }, tabs)),
    body);
  paintBody();
}

/* ---------- single entry + the author's older ones ---------- */
async function viewEntry(id) {
  let entry;
  try { entry = await data.getEntry(id); } catch (e) {
    return status('error-box', e.code === 'permission-denied' ? 'You can’t see this diary.' : errText(e));
  }
  if (!entry) return status('error-box', 'Diary not found');
  document.title = `${dayLabel(entry)}: ${entry.title} · WhyDaily`;
  const rest = h('div', { class: 'feed rest' });
  app.replaceChildren(h('div', { class: 'feed' },
    h('a', { class: 'back', href: `#/u/${entry.author.username}` }, icon('back'), `Go back to ${pageOf(entry.author)}`),
    entryCard(entry)), rest);

  const seenKey = `wd-viewed-${entry.id}`;
  let seen = false;
  try { seen = !!sessionStorage.getItem(seenKey); sessionStorage.setItem(seenKey, '1'); } catch { /* noop */ }
  if (!seen && me?.id !== entry.uid) data.addView(entry.id).catch(() => {});

  try {
    const older = (await data.listUserEntries(entry.uid)).filter((e) => e.createdAt < entry.createdAt || (e.createdAt === entry.createdAt && e.id > entry.id));
    rest.replaceChildren(...older.slice(0, 20).map((e) => entryCard(e)));
  } catch (e) { console.warn(e); }
}

/* ---------- router ---------- */
let routeToken = 0;
async function route() {
  const token = ++routeToken;
  cleanup(); cleanup = () => {};
  closeModal(); closePanels();
  document.title = 'WhyDaily';
  window.scrollTo(0, 0);
  refreshBell();
  const hash = location.hash;
  const go = (to) => { location.hash = to; };
  const compose = hash === '#/new' || /^#\/e\/[^/]+\/edit$/.test(hash);
  if (compose) {
    if (!me) { go('#/'); openAuthModal(() => go(hash)); return; }
    me = await data.refreshMe();
    let entry = null;
    const editId = hash.match(/^#\/e\/([^/]+)\/edit$/)?.[1];
    if (editId) {
      try { entry = await data.getEntry(decodeURIComponent(editId)); } catch { entry = null; }
      if (!entry || entry.uid !== me.id) return status('error-box', 'You can only edit your own diary.');
      try { entry.photos = await data.getPhotos(entry); } catch { entry.photos = entry.thumbs.slice(); }
    }
    const next = entry ? null : await data.nextDay(me).catch(() => ({ day: me.entryCount + 1, sub: 1, date: localDate() }));
    if (token !== routeToken) return;
    cleanup = renderComposer({ app, me, entry, next, data, go, pageOf });
    return;
  }
  const [, kind, arg] = hash.match(/^#\/(u|e)\/([^/?#]+)/) || [];
  if (kind === 'e') await viewEntry(decodeURIComponent(arg));
  else if (kind === 'u') await viewProfile(decodeURIComponent(arg));
  else await viewHome();
}

window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); });
$('#new-post').addEventListener('click', () => {
  if (requireLogin(() => { location.hash = '#/new'; })) location.hash = '#/new';
});
$('#new-post').innerHTML = ICONS.plus;
const topbar = $('.topbar');
const onScroll = () => topbar.classList.toggle('scrolled', window.scrollY > 4);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

(async () => {
  me = await data.initAuth();
  if (!me && data.authError) {
    const code = data.authError.code || '';
    toast(code === 'permission-denied'
      ? 'Signed in, but your profile could not be loaded: Firestore rules are not published yet (permission-denied).'
      : `Signed in, but your profile could not be loaded${code ? ` (${code})` : ''}. Please reload.`);
  }
  renderAccount();
  route();
})();
