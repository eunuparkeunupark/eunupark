// Connect front-end: tiny hash router + vanilla DOM (no build step).
//   아래 툴바: 홈 #/ (글 피드) · Today #/today (today.js) · 채팅 #/chat (chat.js) · 내 프로필 #/u/<아이디>(글·달력·Lists).
//   Ancestry(family.js)·Recommendation(recs.js, /api/recs)은 잠시 화면에서 뺐다. 파일·데이터·규칙은 그대로 있다.
import * as data from './data.js';
import { renderComposer } from './composer.js';
import { compressAvatar, safeImg } from './image.js';
import { sanitizeToFragment } from './richtext.js';
import { h, icon, ICONS, avatarEl, timeAgo, toast, seqLabel, fmtDate, fmtWhen, fmtDur, fmtSize, localDate, fmtSpent, levelOf } from './ui.js';
import { viewToday } from './today.js';
import { friendBtn, listBody, ownLists } from './lists.js';
import { visList, visIcon, visLabel } from './vis.js';
import { openShare } from './share.js';
import { viewChat, startChats, hasUnread, onChats } from './chat.js';
import { startCalls } from './call.js';
import { startPush, pushSignOut, pushRow } from './push.js';
import * as tracker from './tracker.js';
import { startGuard } from './guard.js';
import { createGate, mountProfile, createFsButton } from './wae/wae-shell.js';
import { openReport } from './wae/wae-report.js';

const $ = (sel, root = document) => root.querySelector(sel);

/* ---------- state ---------- */
let me = null;
let cleanup = () => {};
const app = $('#app');
startGuard();
const status = (cls, msg) => app.replaceChildren(h('div', { class: cls }, msg));
const pageOf = (user) => (me?.id === user.id ? 'your page' : `${user.name}'s page`);
/** 내 프로필이 바뀌면(공유 켬/끔 포함) 위치 보내기도 맞춘다. */
function setMe(m) {
  me = m;
  if (me?.share) tracker.start(data); else tracker.stop();
  startChats(data, me?.id || null);
  startCalls(data, me);
  startPush(data, me?.id);
}

/* ---------- 아래 툴바 ---------- */
const BAR = [['home', 'Home', 'home'], ['today', 'Today', 'branch'], ['chat', 'Chat', 'chat'], ['me', 'Profile', 'user']];
const barHref = (k) => (k === 'home' ? '#/' : k === 'me' ? `#/u/${me?.username || ''}` : `#/${k}`);
const bar = $('#bar');
bar.append(...BAR.map(([k, label, ic]) => h('a', { href: barHref(k), 'data-k': k, 'aria-label': label, title: label,
  // 홈에서 홈을 누르면 새 글을 다시 받는다
  onClick: () => { if (k === 'home') { homeKept = null; if (location.hash === '#/') route(); } },
}, icon(ic))));
/** 켜진 칸(없으면 null). show = false 면 툴바를 숨긴다(로그인 전·글쓰기). */
function markBar(k, show = !!me) {
  bar.hidden = !show;
  document.body.classList.toggle('has-bar', show);
  bar.querySelectorAll('a').forEach((a) => {
    a.setAttribute('href', barHref(a.dataset.k));
    if (a.dataset.k === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}
onChats(() => {
  const a = bar.querySelector('[data-k="chat"]'); const un = hasUnread();
  a.classList.toggle('unread', un); a.setAttribute('aria-label', un ? 'Chat, unread messages' : 'Chat');
});

/* ---------- account area (공통 프로필) + notifications ---------- */
let profileUi = null; // 프로필, 로그아웃 상태면 전체화면 버튼
function renderAccount() {
  profileUi?.destroy(); profileUi = null;
  const box = $('#account');
  box.replaceChildren();
  $('#bell').hidden = !me;
  if (!me) { profileUi = createFsButton(); if (profileUi) box.append(profileUi.el); box.append(h('button', { class: 'w-btn w-sm w-primary', type: 'button', onClick: startLogin }, 'Sign in')); return; }
  profileUi = mountProfile(box, {
    user: { name: me.name, picture: me.avatar },
    items: [
      { label: 'My page', onClick: () => { location.hash = `#/u/${me.username}`; } },
      { label: 'Edit profile', onClick: openSettings },
    ],
    onSignOut: logout,
  });
  refreshBell();
}

/* ---------- 로그인: 로그인 전에도 피드는 볼 수 있고, 더 읽기·좋아요·댓글·쓰기는 로그인 필요 ---------- */
async function startLogin() {
  try {
    setMe(await data.loginWithGoogle());
    closeModal(); gate.hide(); renderAccount(); route(); afterLogin();
  } catch (ex) {
    if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(ex.code)) toast(errText(ex));
  }
}
const gate = createGate({ name: 'Connect', onLogin: startLogin });
gate.loading();

/** 로그인 안내 창(닫을 수 있음) */
function loginPrompt(title = 'Sign in to continue') {
  openModal(h('div', { class: 'login-prompt' },
    h('h2', {}, title),
    h('p', { class: 'muted' }, 'Sign in with Google to read whole posts, like and comment.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Not now'),
      h('button', { class: 'btn', type: 'button', onClick: startLogin }, 'Sign in with Google'))));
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

const NOTIF_TEXT = { like: 'liked your post', comment: 'commented on your post', follow: 'started following you',
  link: 'opened your link and is now your friend', link_close: 'opened your link and is now your close friend', shared: 'shared posts with you' };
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
    pushRow(),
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
  await pushSignOut();
  await data.logout();
  setMe(null);
  renderAccount();
  route();
}

/* ---------- modals ---------- */
let lastFocus = null;
function openModal(content, { cls = '' } = {}) {
  closeModal();
  lastFocus = document.activeElement;
  const overlay = h('div', { class: `overlay${cls === 'viewer-modal' ? ' dark' : ''}`, onMousedown: (e) => { if (e.target === overlay) closeModal(); } },
    h('div', { class: `modal ${cls}`, role: 'dialog', 'aria-modal': 'true' }, content));
  $('#modal-root').append(overlay);
  (overlay.querySelector('input, textarea') || overlay.querySelector('button'))?.focus();
  return overlay;
}
function closeModal() {
  const o = $('#modal-root .overlay:not(.w-leave)');
  if (!o) return;
  o.classList.add('w-leave'); o.inert = true; setTimeout(() => o.remove(), 150);
  lastFocus?.focus?.();
}

const ERRORS = {
  'auth/popup-blocked': 'Please allow pop-ups for this site and try again.',
  'auth/unauthorized-domain': 'This domain is not authorized in Firebase yet (Authentication → Settings → Authorized domains).',
  'auth/network-request-failed': 'Network error. Check your connection and try again.',
  'permission-denied': 'Not allowed. (If you are the site owner: make sure the Firestore rules are published.)',
};
const errText = (ex) => ERRORS[ex.code] || ex.message;

function requireLogin() {
  if (me) return true;
  loginPrompt();
  return false;
}

/* ---------- 신고 · 차단 ---------- */
function report(user, { kind = 'user', ref = `u/${user.username}`, sample = '', after } = {}) {
  if (!requireLogin()) return;
  openReport({ app: 'connect', from: me.id, target: user.id, name: user.name, kind, ref, sample, lang: 'en',
    send: data.sendReport, block: async () => { await data.setBlocked(user.id, true); homeKept = null; after?.(); } });
}
async function block(user, on, after) {
  if (!requireLogin()) return;
  if (on && !confirm(`Block ${user.name}? You won’t see their posts, comments or chats, and they can’t comment on yours or message you.`)) return;
  try { await data.setBlocked(user.id, on); homeKept = null; toast(on ? 'Blocked' : 'Unblocked'); after?.(); } catch (e) { toast(errText(e)); }
}
/** ⋯ 메뉴: Report / Block */
function safetyMenu(user, opts = {}) {
  const menu = h('div', { class: 'menu e-menu', hidden: true },
    h('button', { type: 'button', onClick: () => { menu.hidden = true; report(user, opts); } }, 'Report'),
    h('button', { type: 'button', class: opts.blocked ? '' : 'danger', onClick: () => { menu.hidden = true; block(user, !opts.blocked, opts.after); } }, opts.blocked ? 'Unblock' : 'Block'));
  return h('div', { class: 'e-more' },
    h('button', { class: 'icon-btn sm', type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu',
      onClick: (e) => { e.stopPropagation(); closePanels(menu); menu.hidden = !menu.hidden; } }, icon('more')), menu);
}

/* ---------- settings (PDF p.4) ---------- */
function segmented(options, value) {
  let current = value;
  const wrap = h('div', { class: 'seg w-slide', role: 'radiogroup' });
  const btns = options.map(([v, label]) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(v === current),
    onClick: () => { current = v; btns.forEach((b, i) => b.setAttribute('aria-checked', String(options[i][0] === v))); },
  }, label));
  wrap.append(...btns);
  return { el: wrap, get value() { return current; } };
}

/** 내 프로필의 Lists(친구·친한 친구를 고르는 곳) */
function openLists() {
  try { sessionStorage.setItem('wc-tab', 'lists'); } catch { /* noop */ }
  const to = `#/u/${me.username}`;
  if (location.hash === to) route(); else location.hash = to;
}

/** 글 하나의 공개범위 바꾸기(누르면 바로 저장) */
function openVis(entry, done) {
  const list = visList({ value: entry.own ? entry.visibility : null, profile: me.accountType, onPick: async (v) => {
    list.el.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      Object.assign(entry, await data.setVisibility(entry, v));
      closeModal(); done(); toast(visLabel(entry.visibility));
    } catch (ex) { closeModal(); toast(errText(ex)); }
  } });
  openModal(h('div', {}, h('h2', {}, 'Who can see this post'), list.el));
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
  const account = visList({ value: me.accountType });
  const comment = segmented([['allowed', 'Allowed'], ['friends', 'Friends'], ['banned', 'Banned']], me.commentPolicy);
  const blockedBox = h('div', { class: 'people' }, h('p', { class: 'muted small' }, 'Loading…'));
  const paintBlocked = async () => {
    const list = await data.listBlocked().catch(() => []);
    blockedBox.replaceChildren(...(list.length ? list.map((u) => h('div', { class: 'person' }, avatarEl(u, 32), h('span', { class: 'person-name' }, u.name),
      h('button', { type: 'button', class: 'btn sm secondary', onClick: () => block(u, false, paintBlocked) }, 'Unblock'))) : [h('p', { class: 'muted small' }, 'No one')]));
  };
  paintBlocked();
  const err = h('p', { class: 'form-error' });
  const submit = h('button', { class: 'btn', type: 'submit' }, 'Save');
  openModal(h('form', {
    class: 'settings',
    onSubmit: async (e) => {
      e.preventDefault(); submit.disabled = true; err.textContent = '';
      try {
        setMe(await data.updateProfile({
          name: name.value.trim(), bio: bio.value, avatar, accountType: account.value, commentPolicy: comment.value,
        }));
        homeKept = null; // 공개범위를 바꿨으면 글 카드의 아이콘도 새로
        closeModal(); renderAccount(); toast('Saved'); route();
      } catch (ex) { err.textContent = errText(ex); submit.disabled = false; }
    },
  },
  h('h2', {}, 'Edit profile'),
  h('h3', {}, 'Profile Picture'),
  h('div', { class: 'set-row' }, preview, file,
    h('div', { class: 'set-actions' },
      h('button', { class: 'btn sm secondary', type: 'button', onClick: () => file.click() }, 'Change photo'),
      me.avatar && h('button', { class: 'btn sm text', type: 'button', onClick: () => { avatar = null; preview.replaceChildren(avatarEl({ name: me.name }, 72)); } }, 'Remove'))),
  h('label', { class: 'field' }, h('span', {}, 'Name'), name),
  h('div', { class: 'field' }, h('span', {}, 'ID'), h('p', { class: 'set-id' }, `@${me.username}`, h('a', { href: 'https://eunupark.com/settings' }, 'Change'))),
  h('label', { class: 'field' }, h('span', {}, 'Bio'), bio),
  h('h3', {}, 'Who can see my posts'),
  account.el,
  h('p', { class: 'set-hint' }, 'Posts you set separately keep their own setting. ',
    h('button', { type: 'button', class: 'link-btn', onClick: () => { closeModal(); openLists(); } }, 'Choose friends')),
  h('h3', {}, 'Comment'),
  comment.el,
  h('h3', {}, 'Location'),
  h('p', { class: 'muted small' }, 'Your path and who you were near are kept for 31 days. Time spent together (Lists) is kept until you delete it.'),
  h('button', { class: 'btn sm secondary danger', type: 'button', onClick: async (e) => {
    const b = e.currentTarget;
    if (!confirm('Delete your location history, time spent together and stop sharing?')) return;
    b.disabled = true;
    try { setMe(await data.forgetLocation()); toast('Location history deleted'); } catch (ex) { toast(errText(ex)); b.disabled = false; }
  } }, 'Delete my location history'),
  h('h3', {}, 'Blocked'),
  blockedBox,
  err,
  h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Cancel'), submit)), { cls: 'wide' });
}

/* ---------- 사진 크게 보기: list = [{ e: 글, f: 사진(data.filesOf) }]. link 면 그 글로 가는 버튼도 ---------- */
function openViewer(list, at, { link = false } = {}) {
  let i = at;
  const full = new Map(); // 원본은 보는 사진만 받는다
  const img = h('img', { alt: '' });
  const counter = h('span', { class: 'viewer-count' });
  const caption = h('p', { class: 'viewer-cap' });
  const show = () => {
    const cur = list[i];
    img.src = safeImg(full.get(cur) || cur.f.thumb) || '';
    counter.textContent = list.length > 1 ? `${i + 1} / ${list.length}` : '';
    caption.replaceChildren(cur.e.caps?.[cur.f.i] || '', link ? postLink(cur.e) : '');
    if (!full.has(cur)) {
      data.getPhoto(cur.e, cur.f.i).then((src) => { if (!safeImg(src)) return; full.set(cur, src); if (list[i] === cur) img.src = src; }).catch((e) => console.warn(e));
    }
  };
  const step = (d) => { i = (i + d + list.length) % list.length; show(); };
  const ov = openModal(h('div', { class: 'viewer' },
    img,
    list.length > 1 && h('button', { class: 'viewer-nav prev', 'aria-label': 'Previous', onClick: () => step(-1) }, '‹'),
    list.length > 1 && h('button', { class: 'viewer-nav next', 'aria-label': 'Next', onClick: () => step(1) }, '›'),
    counter,
    h('button', { class: 'viewer-close', 'aria-label': 'Close', onClick: closeModal }, '✕'),
    caption), { cls: 'viewer-modal' });
  show();
  const onKey = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
  document.addEventListener('keydown', onKey);
  new MutationObserver((_, obs) => { if (!ov.isConnected) { document.removeEventListener('keydown', onKey); obs.disconnect(); } })
    .observe($('#modal-root'), { childList: true });
}
const postLink = (e) => h('a', { class: 'post-link', href: `#/e/${e.id}` }, 'View post');

/** 영상 하나 크게(프로필의 Video). 열자마자 받아서 재생한다. */
function openVideo(e, f) {
  const player = playerEl(e, f, () => countView(e));
  const { w, h: hh } = f.m;
  player.style.width = `min(94vw, 880px, ${Math.round(80 * (w && hh ? w / hh : 16 / 9))}vh)`;
  openModal(h('div', { class: 'viewer' }, player,
    h('button', { class: 'viewer-close', 'aria-label': 'Close', onClick: closeModal }, '✕'),
    h('p', { class: 'viewer-cap' }, postLink(e))), { cls: 'viewer-modal' });
  player.querySelector('.e-play').click();
}

/* ---------- who liked / who read (작성자만) ---------- */
async function openPeople(entry, kind) {
  const list = h('div', { class: 'people' }, h('p', { class: 'people-empty' }, 'Loading…'));
  openModal(h('div', {},
    h('h2', {}, kind === 'likes' ? 'Liked by' : 'Read by'),
    list,
    h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Close'))));
  let people;
  try { people = kind === 'likes' ? await data.listLikers(entry) : await data.listViewers(entry); } catch (e) {
    list.replaceChildren(h('p', { class: 'people-empty' }, errText(e))); return;
  }
  list.replaceChildren(...(people.length ? people.map((p) => h('a', {
    class: 'person', href: `#/u/${p.user.username}`, onClick: closeModal,
  }, avatarEl(p.user, 36), h('span', { class: 'person-name' }, p.user.name), h('small', {}, timeAgo(p.at))))
    : [h('p', { class: 'people-empty' }, kind === 'likes' ? 'No likes yet.' : 'No one has read this yet.')]));
}

/* ---------- 글 안의 파일(data.filesOf): 사진 / 영상 / 음악 / 그 밖의 파일 ---------- */
// 하나를 틀면 다른 영상·음악은 멈춘다
document.addEventListener('play', (e) => document.querySelectorAll('audio, video').forEach((m) => { if (m !== e.target) m.pause(); }), true);
/** 조회: Read more 를 누르거나 재생·받기를 했을 때 한 번. 셌으면 true */
async function countView(entry) {
  if (!me) return false;
  try { return await data.addView(entry); } catch (e) { console.warn('view', e); return false; }
}
const baseName = (n) => String(n || '').replace(/\.[^.]+$/, '');

/** 영상·음악: 처음엔 포스터/커버 + 재생 버튼. 누르면 파일 조각을 받아 재생한다(받는 동안 진행 막대). */
function playerEl(entry, { k, thumb, m }, onPlay) {
  const isVideo = k === 'v';
  const cover = safeImg(thumb);
  const bar = h('i');
  const prog = h('div', { class: 'progress', hidden: true }, bar);
  const play = h('button', { type: 'button', class: 'e-play', 'aria-label': 'Play' }, h('span', { class: 'play-ico', html: ICONS.play }));
  const box = isVideo
    ? h('div', { class: 'e-video', style: m.w && m.h ? { aspectRatio: `${m.w} / ${m.h}` } : null }, cover && h('img', { src: cover, alt: '' }), play, prog)
    : h('div', { class: 'e-music' },
      h('div', { class: `e-cover${cover ? '' : ' empty'}` }, cover ? h('img', { src: cover, alt: '' }) : h('span', { class: 'vinyl' }), play),
      h('div', { class: 'e-track' },
        h('b', {}, baseName(m.name) || entry.title || 'Untitled track'),
        h('small', {}, [entry.author.name, fmtDur(m.dur)].filter(Boolean).join(' · ')),
        h('div', { class: 'e-audio' }), prog));
  play.addEventListener('click', async () => {
    play.disabled = true; prog.hidden = false; bar.style.width = '0';
    let url;
    try { url = await data.loadMedia(entry, m, (f) => { bar.style.width = `${Math.round(f * 100)}%`; }); } catch (e) {
      play.disabled = false; prog.hidden = true; return toast(errText(e));
    }
    prog.hidden = true;
    if (!box.isConnected) return; // 받는 동안 닫았다
    const el = h(isVideo ? 'video' : 'audio', { src: url, controls: true, playsinline: true, autoplay: true, poster: isVideo ? cover : null, controlslist: isVideo ? 'nodownload' : null });
    if (isVideo) box.replaceChildren(el);
    else { play.remove(); box.querySelector('.e-audio').replaceChildren(el); box.classList.add('playing'); }
    el.play().catch(() => {});
    onPlay();
  });
  return box;
}

/** 그 밖의 파일: 이름·크기 + 받기 */
function fileEl(entry, { m }, onPlay) {
  const bar = h('i');
  const prog = h('div', { class: 'progress', hidden: true }, bar);
  const btn = h('button', { type: 'button', class: 'btn sm secondary' }, icon('download'), 'Download');
  btn.addEventListener('click', async () => {
    if (!me) { loginPrompt('Sign in to download'); return; }
    btn.disabled = true; prog.hidden = false;
    try {
      const url = await data.loadMedia(entry, m, (f) => { bar.style.width = `${Math.round(f * 100)}%`; });
      const a = h('a', { href: url, download: m.name || 'file' });
      document.body.append(a); a.click(); a.remove();
      onPlay();
    } catch (e) { toast(errText(e)); }
    btn.disabled = false; prog.hidden = true;
  });
  return h('div', { class: 'e-file' },
    h('span', { class: 'e-file-ico' }, icon('file')),
    h('div', { class: 'e-file-info' }, h('b', {}, m.name || 'File'), h('small', {}, fmtSize(m.size)), prog),
    btn);
}
const mediaEl = (entry, f, onPlay) => (f.k === 'f' ? fileEl : playerEl)(entry, f, onPlay);

/**
 * 사진·영상은 한 장씩 옆으로 넘겨 본다(사용자가 정함: 격자로 늘어놓지 말 것). 바로 밑은 지금 보는 것의 캡션.
 * 칸 모양은 첫 장을 따르고 모양이 다른 장도 자르지 않는다. 원본은 넘겨서 본 사진만(sharp 면 첫 장도) 받는다.
 */
function carousel(entry, list, onPlay, sharp) {
  const photos = list.filter((f) => f.k === 'p');
  const n = list.length;
  let i = 0; let goal = null; let width = 0;
  const shape = (w, hh) => { if (w > 0 && hh > 0) stage.style.setProperty('--ar', Math.min(1.91, Math.max(0.75, w / hh)).toFixed(4)); };
  const slides = list.map((f, k) => {
    if (f.k === 'v') return h('div', { class: 'e-slide' }, playerEl(entry, f, onPlay));
    const img = h('img', { src: safeImg(f.thumb), alt: entry.caps?.[f.i] || '', loading: k ? 'lazy' : null, draggable: 'false' });
    if (!k) img.addEventListener('load', () => shape(img.naturalWidth, img.naturalHeight), { once: true });
    return h('div', { class: 'e-slide' }, h('button', { type: 'button', class: 'e-photo', 'aria-label': `Photo ${k + 1} of ${n}`, onClick: () => openViewer(photos.map((x) => ({ e: entry, f: x })), photos.indexOf(f)) }, img));
  });
  const track = h('div', { class: 'e-track-x' }, slides);
  const prev = h('button', { type: 'button', class: 'e-nav prev', 'aria-label': 'Previous photo', onClick: () => go(i - 1) }, '‹');
  const next = h('button', { type: 'button', class: 'e-nav next', 'aria-label': 'Next photo', onClick: () => go(i + 1) }, '›');
  const count = h('span', { class: 'e-count' });
  const dots = list.map(() => h('i'));
  const cap = h('figcaption', { 'aria-live': 'polite' });
  const stage = h('div', { class: 'e-stage' }, track, n > 1 && [prev, next, count]);
  if (list[0].k === 'v') shape(list[0].m.w, list[0].m.h);
  const sharpen = (k) => {
    const f = list[k];
    if (f.k !== 'p' || f.asked) return;
    f.asked = true;
    data.getPhoto(entry, f.i).then((src) => { if (safeImg(src)) slides[k].querySelector('img').src = src; }).catch((e) => console.warn('photo', e));
  };
  const paint = () => {
    prev.hidden = i === 0; next.hidden = i === n - 1;
    count.textContent = `${i + 1} / ${n}`;
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    const t = entry.caps?.[list[i].i] || '';
    cap.textContent = t; cap.hidden = !t;
  };
  const set = (k) => {
    if (k === i) return;
    slides[i].querySelectorAll('video').forEach((v) => v.pause());
    i = k; paint(); sharpen(i);
  };
  function go(k) {
    if (k < 0 || k >= n) return;
    goal = k; set(k);
    track.scrollTo({ left: k * width, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  track.addEventListener('scroll', () => {
    const w = track.getBoundingClientRect().width;
    if (!w || Math.abs(w - width) > 1) return; // 크기가 바뀌거나 화면에 다시 붙은 직후: 아래에서 제자리로
    if (goal !== null && Math.abs(track.scrollLeft - goal * w) > 2) return;
    goal = null;
    set(Math.min(n - 1, Math.max(0, Math.round(track.scrollLeft / w))));
  }, { passive: true });
  for (const t of ['pointerdown', 'wheel']) track.addEventListener(t, () => { goal = null; }, { passive: true });
  new ResizeObserver(() => { width = track.getBoundingClientRect().width; goal = null; if (width) track.scrollTo({ left: i * width, behavior: 'instant' }); }).observe(track);
  stage.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d || n < 2 || e.target.closest('video')) return;
    e.preventDefault(); go(i + d);
  });
  paint();
  if (sharp) sharpen(0);
  return h('figure', { class: 'e-car' }, stage, n > 1 && h('div', { class: 'e-dots', 'aria-hidden': 'true' }, dots), cap);
}

/** 글의 파일들: 사진·영상은 넘겨 보기 하나로, 음악·파일은 그 아래에 올린 순서대로(캡션은 바로 밑). */
function entryMedia(entry, onPlay, sharp) {
  if (entry.type === 'article') return null; // 사진은 각 줄 안에
  const files = data.filesOf(entry).filter((f) => f.k !== 'p' || safeImg(f.thumb));
  const seen = files.filter((f) => f.k === 'p' || f.k === 'v');
  return [seen.length > 0 && carousel(entry, seen, onPlay, sharp), files.filter((f) => !seen.includes(f)).map((f) => {
    const t = entry.caps?.[f.i];
    return t ? h('figure', { class: 'e-item' }, mediaEl(entry, f, onPlay), h('figcaption', {}, t)) : mediaEl(entry, f, onPlay);
  })];
}

/** Article 한 줄(옛 Connect): 사진(왼쪽/오른쪽) + 서식 있는 글. 저장된 HTML 은 늘 다시 거른다. */
function blockEl(entry, b) {
  const i = Number.isInteger(b.photo) ? b.photo : -1;
  const src = i >= 0 ? safeImg(entry.thumbs[i]) : null;
  const text = h('div', { class: 'block-text' });
  text.append(sanitizeToFragment(b.html));
  return h('section', { class: `block${b.side === 'right' ? ' right' : ''}${src ? '' : ' no-media'}` },
    src && h('button', { type: 'button', class: 'block-media', 'aria-label': 'Open photo', onClick: () => {
      const photos = data.filesOf(entry).filter((f) => safeImg(f.thumb));
      openViewer(photos.map((f) => ({ e: entry, f })), photos.findIndex((f) => f.i === i));
    } }, h('img', { src, alt: '', loading: 'lazy' })),
    text);
}

/* ---------- entry card (PDF p.1, p.5) ---------- */
function entryCard(entry, { sharp = false } = {}) {
  const { author } = entry;
  let comments = null;
  let expanded = false;
  let replyTo = null;
  const commentsBox = h('div', { class: 'e-comments' });
  const more = h('button', { class: 'see-more', type: 'button' });
  const heartN = h('span', {}, entry.likes);
  const commentN = h('span', {}, entry.comments);
  const viewsN = h('span', {}, entry.views);

  const isAuthor = me?.id === author.id;
  const like = h('button', { class: 'like-btn', 'aria-pressed': 'false', 'aria-label': 'Like', onClick: async () => {
    if (!requireLogin()) return;
    try {
      const r = await data.toggleLike(entry);
      like.setAttribute('aria-pressed', String(r.liked)); heartN.textContent = r.likes; entry.likes = r.likes;
    } catch (e) { toast(errText(e)); }
  } }, icon('heart'), isAuthor ? null : heartN);
  // 작성자만: 숫자를 누르면 누가 좋아요/조회했는지 본다
  const likesStat = isAuthor
    ? h('span', { class: 'stat' }, like, h('button', { class: 'stat-btn', type: 'button', 'aria-label': 'Who liked this', onClick: () => openPeople(entry, 'likes') }, heartN))
    : like;
  const viewsStat = isAuthor
    ? h('button', { class: 'stat stat-btn', type: 'button', 'aria-label': 'Who read this', onClick: () => openPeople(entry, 'views') }, icon('eye'), viewsN)
    : h('span', { class: 'stat' }, icon('eye'), viewsN);

  // 긴 글은 몇 줄만 보여주고 Read more 로 펼친다. 조회는 Read more 를 눌렀을 때(영상·음악은 재생했을 때)만 기록한다.
  const seen = async () => { if (await countView(entry)) { entry.views += 1; viewsN.textContent = entry.views; } };
  const bodyEl = entry.type === 'article'
    ? h('div', { class: 'blocks clamp' }, entry.blocks.map((b) => blockEl(entry, b)))
    : data.bodyOf(entry) ? h('p', { class: 'e-body clamp' }, data.bodyOf(entry)) : null;
  const readMore = h('button', { class: 'read-more', type: 'button', hidden: true }, 'Read more');
  readMore.addEventListener('click', async () => {
    if (!me) { loginPrompt('Sign in to keep reading'); return; }
    bodyEl.classList.remove('clamp');
    readMore.hidden = true;
    seen();
  });
  if (bodyEl) {
    requestAnimationFrame(() => {
      if (bodyEl.isConnected && bodyEl.scrollHeight > bodyEl.clientHeight + 2) readMore.hidden = false;
      else bodyEl.classList.remove('clamp');
    });
  }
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
        toast(ex.code === 'permission-denied' && author.commentPolicy === 'friends' ? 'Only friends can comment on this post.' : errText(ex));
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
        }, 'Delete'),
        me && me.id !== c.author.id && h('button', { type: 'button', onClick: () => report(c.author, { kind: 'content', ref: `e/${entry.id}#${c.id}`, sample: c.body,
          after: () => { comments = comments.filter((x) => x.uid !== c.author.id); paint(); } }) }, 'Report'))));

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

  const owner = me?.id === author.id;
  // 내 글에만: 지금 누가 볼 수 있는지 작은 아이콘(누르면 바꾸기)
  const visBtn = owner && h('button', { type: 'button', class: 'vis-btn', onClick: () => changeVis() });
  const paintVis = () => { const l = `Who can see: ${visLabel(entry.visibility)}`; visBtn.replaceChildren(visIcon(entry.visibility)); visBtn.title = l; visBtn.setAttribute('aria-label', l); };
  if (owner) paintVis();
  const changeVis = () => openVis(entry, paintVis);
  // 날짜를 따로 정한 글: 누르면 진짜 올린 때가 보인다(누구에게나)
  const realAt = data.originalAt(entry);
  const orig = realAt > 0 && h('button', { type: 'button', class: 'orig-btn', 'aria-pressed': 'false', onClick: () => {
    const on = orig.getAttribute('aria-pressed') !== 'true';
    orig.setAttribute('aria-pressed', String(on)); orig.textContent = on ? `Posted ${fmtWhen(realAt)}` : 'Original date';
  } }, 'Original date');
  let ownerMenu = null;
  if (owner) {
    const menu = h('div', { class: 'menu e-menu', hidden: true },
      h('a', { href: `#/e/${entry.id}/edit` }, 'Edit'),
      h('button', { type: 'button', onClick: () => { menu.hidden = true; changeVis(); } }, 'Who can see'),
      h('button', {
        class: 'danger', type: 'button',
        onClick: async () => {
          menu.hidden = true;
          if (!confirm('Delete this post?')) return;
          try { await data.deleteEntry(entry); } catch (e) { return toast(errText(e)); }
          toast('Deleted'); homeKept = null; location.hash = `#/u/${me.username}`;
        },
      }, 'Delete'));
    ownerMenu = h('div', { class: 'e-more' },
      h('button', {
        class: 'icon-btn sm', type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu',
        onClick: (e) => { e.stopPropagation(); closePanels(menu); menu.hidden = !menu.hidden; },
      }, icon('more')),
      menu);
  } else if (me) {
    ownerMenu = safetyMenu(author, { kind: 'content', ref: `e/${entry.id}`, sample: [entry.title, entry.body, ...(entry.caps || [])].filter(Boolean).join('\n'), after: route });
  }
  return h('article', { class: `entry${entry.type === 'article' ? ' is-article' : ''}` },
    h('a', { class: 'e-author', href: `#/u/${author.username}` }, avatarEl(author, 48), h('span', {}, author.name)),
    h('div', { class: 'e-head' },
      h('div', { class: 'e-headtext' },
        h('div', { class: 'e-dayrow' }, h('a', { class: 'e-day', href: `#/e/${entry.id}` }, h('b', {}, seqLabel(entry)), h('span', { class: 'e-date' }, fmtDate(entry.date))), orig, visBtn),
        entry.title && h('h2', { class: 'e-title' }, h('a', { href: `#/e/${entry.id}` }, entry.title)))),
    bodyEl,
    bodyEl && readMore,
    entryMedia(entry, seen, sharp),
    h('div', { class: 'e-stats' },
      likesStat,
      viewsStat,
      h('button', { class: 'stat stat-btn', type: 'button', 'aria-label': 'Comments', onClick: () => { if (!expanded) more.click(); if (me && canComment) input.focus(); } }, icon('chat'), commentN),
      ownerMenu),
    commentsBox,
    more);
}

/* ---------- 그리드 카드 = 필름 사진(사용자가 정함): 얇은 흰 테두리 안에 1:1 정사각 그림, 굵은 아래쪽에 제목·날짜·좋아요·댓글 수.
   그림이 없으면 음악은 레코드, 글·파일은 글 앞부분. 그림·음악 위에 마우스를 올리면 흐린 회색 위에 제목만(사용자가 정함) ---------- */
/** 카드에 쓸 파일: 그림 있는 첫 사진·영상 */
const coverFile = (e) => data.filesOf(e).find((f) => f.k !== 'a' && safeImg(f.thumb));
const multi = (n) => n > 1 && h('span', { class: 'multi' }, icon('files'), n);
/** 필름 테두리: 위 그림 칸 + 굵은 아래쪽 글자 */
const film = (e, pic, { author } = {}) => [
  h('span', { class: 'film-pic' }, pic),
  h('span', { class: 'film-cap' },
    h('span', { class: 'film-title' }, e.title || seqLabel(e)),
    author && h('span', { class: 'film-by' }, avatarEl(e.author, 18), h('span', {}, e.author.name)),
    h('span', { class: 'film-meta' }, h('span', { class: 'film-date' }, fmtDate(e.date)),
      h('span', { class: 'film-n', title: 'Likes' }, icon('heart'), e.likes), h('span', { class: 'film-n', title: 'Comments' }, icon('chat'), e.comments))),
];
function postCard(e, { showAuthor } = {}) {
  const files = data.filesOf(e);
  const cover = coverFile(e);
  const track = files.find((f) => f.k === 'a');
  const over = e.title && h('span', { class: 'over' }, h('span', { class: 't' }, e.title)); // 제목이 없는 옛 글은 그림 그대로
  const label = `${e.title ? `${seqLabel(e)}: ${e.title}` : seqLabel(e)}, ${fmtDate(e.date)}, ${e.likes} likes, ${e.comments} comments`;
  const card = (cls, ...pic) => h('a', { class: `card ${cls}`, href: `#/e/${e.id}`, 'aria-label': label }, film(e, pic, { author: showAuthor }));
  if (cover) {
    return card('media-card',
      h('img', { src: safeImg(cover.thumb), alt: '', loading: 'lazy', draggable: 'false' }),
      cover.k === 'v' && h('span', { class: 'play', html: ICONS.play }),
      cover.k === 'v' && cover.m.dur ? h('span', { class: 'dur' }, fmtDur(cover.m.dur)) : null,
      multi(files.length), over);
  }
  if (track && !e.body) {
    const t = safeImg(track.thumb);
    return card(`music-card${t ? ' has-cover' : ''}`,
      t && h('img', { class: 'mc-bg', src: t, alt: '', loading: 'lazy', draggable: 'false' }),
      h('span', { class: 'mc' },
        h('span', { class: 'mc-disc' }, t ? h('img', { src: t, alt: '', loading: 'lazy', draggable: 'false' }) : h('span', { class: 'vinyl' })),
        h('span', { class: 'mc-sub' }, fmtDur(track.m.dur) || baseName(track.m.name))),
      multi(files.length), over);
  }
  const file = files[0]; // 글 + 음악·파일: 글 앞부분과 파일 이름. 제목만 있는 글은 제목을 크게
  const text = data.bodyOf(e);
  return card('text-card',
    h('span', { class: 'tc' },
      text && h('span', { class: 'tc-text' }, text),
      file && h('span', { class: 'tc-file' }, icon(file.k === 'a' ? 'music' : file.k === 'v' ? 'video' : 'file'), h('span', {}, file.m?.name || 'File')),
      !text && !file && h('span', { class: 'tc-title' }, e.title)),
    multi(files.length));
}

/** 정사각 카드 격자: 4·3·2칸(최신이 왼쪽 위부터) */
function masonry(entries, opts) {
  const grid = h('div', { class: 'grid' }, entries.map((e) => postCard(e, opts)));
  return { grid, stop: () => {} };
}

/** 글들에서 k 종류 파일만 뽑아 최신 글부터 */
const pick = (entries, k) => entries.flatMap((e) => data.filesOf(e).filter((f) => f.k === k && (k !== 'p' || safeImg(f.thumb))).map((f) => ({ e, f })));
/** 사진만·영상만 격자: 누르면 그 자리에서 크게 */
function thumbGrid(list, open) {
  return h('div', { class: 'grid' }, list.map(({ e, f }, i) => h('button', { type: 'button', class: 'card media-card', 'aria-label': `${f.k === 'v' ? 'Video' : 'Photo'} from ${seqLabel(e)}`, onClick: () => open(i) }, film(e, [
    safeImg(f.thumb) && h('img', { src: safeImg(f.thumb), alt: '', loading: 'lazy', draggable: 'false' }),
    f.k === 'v' && h('span', { class: 'play', html: ICONS.play }),
    f.k === 'v' && f.m.dur ? h('span', { class: 'dur' }, fmtDur(f.m.dur)) : null]))));
}
/** 음악만·파일만 목록: 그 자리에서 재생·받기 */
const mediaRows = (list) => h('div', { class: 'media-rows' }, list.map(({ e, f }) => h('div', { class: 'media-row' }, mediaEl(e, f, () => countView(e)), postLink(e))));

const FILTERS = [['', 'All', 'all'], ['p', 'Photo', 'photo'], ['v', 'Video', 'video'], ['a', 'Music', 'music'], ['f', 'File', 'file'], ['t', 'Text', 'text']];
const NONE = { p: 'No photos yet', v: 'No videos yet', a: 'No music yet', f: 'No files yet', t: 'No text posts yet' };
/** 파일 없이 글만 있는 글(옛 Article 은 사진이 있어도 글이 본문) */
const isText = (e) => e.type === 'article' || (!data.filesOf(e).length && !!(e.body || e.title));
let filter = '';
try { filter = sessionStorage.getItem('wc-filter') || ''; } catch { /* noop */ }
if (!FILTERS.some(([k]) => k === filter)) filter = '';
/** All = 글 카드 그리드, Photo·Video·Music·File = 글 안의 그 파일만 뽑아 보기, Text = 글만 있는 글 카드. 버튼은 아이콘만(이름은 aria-label·title) */
function filteredGrid(entries) {
  const box = h('div', { class: 'grid-box' });
  const chips = FILTERS.map(([k, label, ic]) => h('button', {
    class: 'chip chip-ico', type: 'button', 'aria-label': label, title: label, 'aria-pressed': String(k === filter), 'data-k': k,
    onClick: () => { filter = k; try { sessionStorage.setItem('wc-filter', k); } catch { /* noop */ } chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.k === k))); paint(); },
  }, icon(ic)));
  function paint() {
    if (!filter) return box.replaceChildren(masonry(entries).grid);
    const list = filter === 't' ? entries.filter(isText) : pick(entries, filter);
    if (!list.length) return box.replaceChildren(h('div', { class: 'empty' }, NONE[filter]));
    box.replaceChildren(filter === 't' ? masonry(list).grid : filter === 'p' ? thumbGrid(list, (i) => openViewer(list, i, { link: true }))
      : filter === 'v' ? thumbGrid(list, (i) => openVideo(list[i].e, list[i].f)) : mediaRows(list));
  }
  paint();
  return { chips: h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter' }, chips), box };
}


/* ---------- 홈: 사람들이 올린 글(글 카드) 최신순, 끝에 닿으면 10개씩 더 ---------- */
const HOME_KEEP = 5 * 60_000;
let homeKept = null; // 프로필·글을 보고 돌아오면 보던 자리 그대로 { uid, at, box, y, live(지금 보는 중이라 y 를 적음) }
function viewHome() {
  if (homeKept && homeKept.uid === me.id && Date.now() - homeKept.at < HOME_KEEP) {
    const kept = homeKept;
    app.replaceChildren(kept.box);
    const { y } = kept;
    requestAnimationFrame(() => { if (kept.box.isConnected) { window.scrollTo(0, y); kept.live = true; } });
    return () => { kept.live = false; };
  }
  const next = data.feedPager();
  const list = h('div', { class: 'feed' });
  const end = h('div', { class: 'feed-end' }, 'Loading…');
  const box = h('div', { class: 'home-feed' }, list, end);
  const kept = { uid: me.id, at: Date.now(), box, y: 0, live: true };
  homeKept = kept;
  let busy = false;
  const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(); }, { rootMargin: '800px' });
  async function more() {
    if (busy) return;
    busy = true;
    try {
      const got = await next(10);
      list.append(...got.map(entryCard));
      if (got.length < 10) { io.disconnect(); end.replaceChildren(list.childElementCount ? '' : 'No posts yet'); busy = false; return; }
    } catch (e) {
      io.disconnect(); if (homeKept === kept) homeKept = null;
      end.replaceChildren(errText(e)); busy = false; return;
    }
    busy = false;
    io.unobserve(end); io.observe(end); // 아직 화면 안이면 이어서
  }
  app.replaceChildren(box);
  io.observe(end);
  return () => { kept.live = false; };
}

/* ---------- profile: 함께한 시간 · Chat, 그리드 / 달력 / Lists ---------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function calendar(entries) {
  let [y, m] = (entries[0]?.date || localDate()).split('-').map(Number); m -= 1; // 마지막 글의 날짜가 있는 달부터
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
      const list = (byDay.get(`${y}-${m}-${d}`) || []).slice().sort((a, b) => a.seq - b.seq);
      const t = safeImg(list.map(coverFile).find(Boolean)?.thumb);
      const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
      cells.push(list.length
        ? h('div', { class: `cal-cell has${t ? '' : ' no-photo'}${isToday ? ' is-today' : ''}${list.length > 2 ? ' many' : ''}` },
          t && h('img', { src: t, alt: '' }), h('span', { class: 'cal-d' }, d),
          h('span', { class: 'cal-n' }, list.map((x) => h('a', { href: `#/e/${x.id}`, title: x.title ? `${seqLabel(x)}: ${x.title}` : seqLabel(x) }, x.seq))))
        : h('div', { class: `cal-cell${isToday ? ' is-today' : ''}` }, h('span', { class: 'cal-d' }, d)));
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



/** 공유 링크(?k=)를 열었다: 로그인했으면 그 사람의 친구로 들어가고, 주소에서 열쇠를 지운다. 못 열었으면 프로필에 남겨 보일 까닭 { text, retry } */
async function useLink(profile, k) {
  if (!me) return null; // 로그인하고 같은 주소로 돌아오면 그때
  const done = () => { if (location.hash.endsWith(`?k=${k}`)) history.replaceState(null, '', `#/u/${encodeURIComponent(profile.username)}`); };
  try {
    const r = await data.openLink(profile.id, k);
    done();
    if (r.level) { homeKept = null; toast(`You can now see ${profile.name}’s ${visLabel(r.level)} posts`); }
    return null;
  } catch (e) { // 서버가 잠깐 안 되면 열쇠를 남겨 다시 할 수 있게
    if (e.code !== 'link_off') return { text: `Couldn’t open this link. ${errText(e)}`, retry: true };
    done();
    return { text: `This link no longer works. Ask ${profile.name} for a new one.` };
  }
}

async function viewProfile(username, k) {
  let profile; let rel; let entries; let together = null; let off = null;
  try {
    profile = await data.getUserByUsername(username);
    if (!profile) return status('error-box', 'User not found');
    if (k) off = await useLink(profile, k);
    rel = await data.relation(profile.id);
    entries = await data.listUserEntries(profile.id, rel);
    if (me && !rel.self) together = await data.togetherWith(profile.id).catch(() => null);
  } catch (e) { return status('error-box', errText(e)); }
  document.title = `${profile.name} · Connect`;
  if (rel.blocked) entries = [];

  // 보기: 그리드 · 달력 + 공개했으면(또는 나) Lists (아이콘 버튼)
  const VIEWS = [['grid', 'Posts'], ['calendar', 'Calendar']];
  if (rel.self || profile.listPublic) VIEWS.push(['lists', 'Lists']);
  let tab = 'grid';
  try { tab = sessionStorage.getItem('wc-tab') || 'grid'; } catch { /* noop */ }
  if (!VIEWS.some(([k]) => k === tab)) tab = 'grid';
  const body = h('div', { class: 'profile-body' });
  const chipsSlot = h('div');
  const tabs = VIEWS.map(([k, label]) => h('button', {
    type: 'button', class: 'view-btn', 'aria-pressed': String(k === tab), 'data-k': k, 'aria-label': label, title: label,
    onClick: () => { tab = k; try { sessionStorage.setItem('wc-tab', k); } catch { /* noop */ } tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k))); paintBody(); },
  }, icon(k)));
  async function paintBody() {
    cleanup(); cleanup = () => {};
    chipsSlot.replaceChildren();
    if (tab === 'lists') {
      body.replaceChildren(h('p', { class: 'muted center' }, 'Loading…'));
      try {
        const rows = await data.getList(profile.id);
        body.replaceChildren(rel.self ? ownLists(rows, { me, data, setMe })
          : h('div', { class: 'lists in-profile' }, listBody(rows, { empty: 'No one yet.' })));
      } catch { body.replaceChildren(h('div', { class: 'empty' }, 'This list is private.')); }
      return;
    }
    if (!entries.length) {
      let msg = rel.blocked ? `You blocked ${profile.name}` : 'No posts yet';
      if (!rel.self && !me && profile.accountType !== 'anyone') {
        return body.replaceChildren(h('div', { class: 'empty' }, h('p', {}, 'Sign in to see posts'), h('button', { class: 'btn', type: 'button', onClick: startLogin }, 'Sign in')));
      }
      if (!rel.self && (profile.accountType === 'only' || (profile.accountType === 'close' && !rel.close))) msg = 'This account is private.';
      if (!rel.self && profile.accountType === 'friends' && !rel.friends) msg = 'Friends only';
      return body.replaceChildren(h('div', { class: 'empty' }, msg));
    }
    if (tab === 'calendar') return body.replaceChildren(calendar(entries));
    const g = filteredGrid(entries);
    chipsSlot.replaceChildren(g.chips);
    body.replaceChildren(g.box);
  }

  // 팔로우 대신 나와 함께한 시간
  let meta = null;
  if (rel.self) meta = h('button', { class: 'btn secondary follow-btn', onClick: openSettings }, 'Edit profile');
  else if (together && together.secs >= 60) {
    meta = h('p', { class: 'p-together' },
      h('b', {}, `Spent ${fmtSpent(together.secs)} together`),
      h('span', { class: `level lv-${levelOf(together.secs).toLowerCase()}` }, levelOf(together.secs)));
  }

  // 함께 10분 넘게 있었거나 이미 친구면: 친구공개 글을 보게 할지 내가 정한다
  const addFriend = me && !rel.self && !rel.blocked && (rel.mutual || rel.added || (together?.secs || 0) >= data.KNOWN)
    ? friendBtn(rel.added, (lv) => data.setFriend(profile.id, lv), rel.mutual) : null;
  const chatBtn = !rel.self && h('button', { class: 'btn p-chat', type: 'button', onClick: () => {
    if (me) location.hash = `#/chat/${profile.username}`; else loginPrompt('Sign in to chat');
  } }, icon('chat'), 'Chat');

  const shareBtn = h('button', { class: 'icon-btn p-share', type: 'button', 'aria-label': 'Share profile', title: 'Share profile',
    onClick: () => openShare(profile, { self: rel.self, data, openModal, errText }) }, icon('share'));

  app.replaceChildren(
    h('section', { class: 'profile' }, shareBtn,
      h('div', { class: 'p-avatar' }, avatarEl(profile, 104)),
      h('h1', {}, profile.name),
      h('p', { class: 'p-handle' }, `@${profile.username}`),
      profile.bio && h('p', { class: 'bio' }, profile.bio),
      h('p', { class: 'p-counts' }, h('span', {}, h('b', {}, entries.length), entries.length === 1 ? ' post' : ' posts')),
      k && !me && h('div', { class: 'p-invite' }, h('p', {}, `Sign in to see what ${profile.name} shared with you`), h('button', { class: 'btn', type: 'button', onClick: startLogin }, 'Sign in')),
      off && h('div', { class: 'p-invite', role: 'alert' }, h('p', {}, off.text), off.retry && h('button', { class: 'btn', type: 'button', onClick: route }, 'Try again')),
      meta, h('div', { class: 'p-actions' }, chatBtn, addFriend, me && !rel.self && safetyMenu(profile, { blocked: rel.blocked, after: route }))),
    h('div', { class: 'tabs-row' }, h('div', { class: 'view-tabs', role: 'group', 'aria-label': 'View' }, tabs)),
    chipsSlot,
    body);
  paintBody();
}

/* ---------- 글 하나(옛 Diary 글 카드) + 같은 사람의 다른 글(그리드) ---------- */
async function viewEntry(id) {
  let entry;
  try { entry = await data.getEntry(id); } catch (e) {
    if (e.code === 'permission-denied' && !me) {
      return app.replaceChildren(h('div', { class: 'error-box' }, h('p', {}, 'Sign in to see this post'), h('button', { class: 'btn', type: 'button', onClick: startLogin }, 'Sign in')));
    }
    return status('error-box', e.code === 'permission-denied' ? 'You can’t see this post.' : errText(e));
  }
  if (!entry) return status('error-box', 'Post not found');
  document.title = `${entry.title || `${entry.author.name} ${seqLabel(entry)}`} · Connect`;
  const rest = h('div', { class: 'more-from' });
  app.replaceChildren(h('div', { class: `feed${entry.type === 'article' || data.filesOf(entry).some((f) => f.k === 'v') ? ' wide' : ''}` },
    h('a', { class: 'back', href: `#/u/${entry.author.username}` }, icon('back'), `Go back to ${pageOf(entry.author)}`),
    entryCard(entry, { sharp: true })), rest);

  try {
    const others = (await data.listUserEntries(entry.uid)).filter((e) => e.id !== entry.id).slice(0, 24);
    if (!others.length) return;
    const m = masonry(others);
    const prev = cleanup;
    cleanup = () => { prev(); m.stop(); };
    rest.replaceChildren(h('h3', { class: 'more-title' }, `More from ${entry.author.name}`), m.grid);
  } catch (e) { console.warn(e); }
}

/* ---------- 검색: 전체 / 사용자 / 제목 / 내용 ---------- */
const SEARCH_TABS = [['all', 'All'], ['users', 'Users'], ['title', 'Title'], ['content', 'Content']];
let searchTab = 'all';
const searchInput = $('#search-q');
$('#search').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;
  searchInput.blur();
  const to = `#/search?q=${encodeURIComponent(q)}`;
  if (location.hash === to) route(); else location.hash = to;
});

function peopleList(users) {
  return h('div', { class: 'people search-people' }, users.map((u) => h('a', { class: 'person', href: `#/u/${u.username}` },
    avatarEl(u, 40), h('span', { class: 'person-name' }, u.name, h('small', {}, `@${u.username}`)))));
}

async function viewSearch(q) {
  searchInput.value = q;
  document.title = `${q} · Search · Connect`;
  app.replaceChildren(h('div', { class: 'empty' }, 'Searching…'));
  let res;
  try { res = await data.search(q); } catch (e) { return status('error-box', errText(e)); }
  const body = h('div', { class: 'search-body' });
  const both = [...new Map([...res.titles, ...res.contents].map((e) => [e.id, e])).values()].sort((a, b) => b.createdAt - a.createdAt);
  const count = { all: res.users.length + both.length, users: res.users.length, title: res.titles.length, content: res.contents.length };
  const tabs = SEARCH_TABS.map(([k, label]) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(k === searchTab), 'data-k': k,
    onClick: () => { searchTab = k; tabs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k))); paint(); },
  }, label, h('span', { class: 'chip-n' }, count[k])));
  function grid(list) {
    const m = masonry(list, { showAuthor: true });
    return m.grid;
  }
  function paint() {
    const none = (what) => h('div', { class: 'empty' }, `No ${what} for “${q}”`);
    if (searchTab === 'users') return body.replaceChildren(res.users.length ? peopleList(res.users) : none('people'));
    if (searchTab === 'title') return body.replaceChildren(res.titles.length ? grid(res.titles) : none('titles'));
    if (searchTab === 'content') return body.replaceChildren(res.contents.length ? grid(res.contents) : none('posts'));
    if (!count.all) return body.replaceChildren(none('results'));
    body.replaceChildren(...[
      res.users.length ? h('section', { class: 'search-sec' }, h('h3', { class: 'more-title' }, 'Users'), peopleList(res.users.slice(0, 6)),
        res.users.length > 6 && h('button', { class: 'see-more center', type: 'button', onClick: () => tabs[1].click() }, `See all ${res.users.length}`)) : null,
      both.length ? h('section', { class: 'search-sec' }, h('h3', { class: 'more-title' }, 'Posts'), grid(both)) : null].filter(Boolean));
  }
  paint();
  app.replaceChildren(h('div', { class: 'home' },
    h('div', { class: 'feed-label' }, `Results for “${q}”`),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Search in' }, tabs), body));
}

/* ---------- router ---------- */
let routeToken = 0;
async function route() {
  const token = ++routeToken;
  cleanup(); cleanup = () => {};
  closeModal(); closePanels();
  document.title = 'Connect';
  window.scrollTo(0, 0);
  refreshBell();
  const hash = location.hash;
  const go = (to) => { location.hash = to; };
  const compose = hash === '#/new' || /^#\/e\/[^/]+\/edit$/.test(hash);
  $('#new-post').hidden = true;
  if (compose) {
    homeKept = null; // 새 글·고친 글이 홈에 바로 보이게
    if (!me) { history.replaceState(null, '', '#/'); await route(); loginPrompt('Sign in to post'); return; }
    me = await data.refreshMe();
    markBar(null, false); gate.hide();
    let entry = null;
    const editId = hash.match(/^#\/e\/([^/]+)\/edit$/)?.[1];
    if (editId) {
      try { entry = await data.getEntry(decodeURIComponent(editId)); } catch { entry = null; }
      if (!entry || entry.uid !== me.id) return status('error-box', 'You can only edit your own posts.');
      try { entry.photos = await data.getPhotos(entry); } catch { entry.photos = entry.thumbs.slice(); }
    }
    const next = entry ? null : await data.nextSeq(me).catch(() => ({ seq: (me.postCount || 0) + 1, date: localDate() }));
    if (token !== routeToken) return;
    cleanup = renderComposer({ app, me, entry, next, data, go, pageOf });
    return;
  }
  const sq = hash.match(/^#\/search\?q=([^&#]*)/);
  if (!sq) searchInput.value = '';
  const [, kind, arg] = hash.match(/^#\/(u|e)\/([^/?#]+)/) || [];
  if (sq || kind) {
    const mine = kind === 'u' && !!me && decodeURIComponent(arg).toLowerCase() === me.username;
    markBar(mine ? 'me' : null); gate.hide();
    $('#new-post').hidden = !mine;
    if (sq) { let q = sq[1]; try { q = decodeURIComponent(q); } catch { /* 그대로 */ } await viewSearch(q.trim()); }
    else if (kind === 'e') await viewEntry(decodeURIComponent(arg));
    else await viewProfile(decodeURIComponent(arg), hash.match(/\?k=([\w-]{22})$/)?.[1]);
    return;
  }
  // 툴바 화면: 로그인해야 쓴다
  if (!me) { markBar(null, false); app.replaceChildren(); gate.login(); return; }
  if (/^#\/lists\b/.test(hash)) { // 옛 Lists 탭 → 내 프로필의 Lists
    try { sessionStorage.setItem('wc-tab', 'lists'); } catch { /* noop */ }
    history.replaceState(null, '', barHref('me')); return route();
  }
  if (/^#\/(family|recs)\b/.test(hash)) history.replaceState(null, '', '#/'); // 잠시 뺀 화면
  const [, k = 'home', who] = hash.match(/^#\/(today|chat)(?:\/([^/?#]+))?/) || [];
  markBar(k); gate.hide();
  $('#new-post').hidden = k !== 'home';
  const ctx = { mediaEl, openViewer, report, app, me, data, setMe, go, openModal, closeModal, errText };
  if (k !== 'home') document.title = `${k === 'today' ? 'Today' : 'Chat'} · Connect`;
  cleanup = (k === 'today' ? viewToday(ctx) : k === 'chat' ? viewChat(ctx, who && decodeURIComponent(who).toLowerCase()) : viewHome()) || (() => {});
}

history.scrollRestoration = 'manual'; // 자리는 homeKept 가 기억한다
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); });
$('#new-post').addEventListener('click', () => {
  if (requireLogin()) location.hash = '#/new';
});
const topbar = $('.topbar');
const onScroll = () => {
  topbar.classList.toggle('scrolled', window.scrollY > 4);
  if (homeKept?.live) homeKept.y = window.scrollY;
};
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/** 로그인한 뒤: 옛 글(Daily·통합 전 Connect)을 아직 안 가져온 사람만 한 번 */
function afterLogin() {
  data.importOld().then((r) => {
    if (r?.n) toast(`Brought over ${r.n} earlier ${r.n === 1 ? 'post' : 'posts'}`);
    if (r?.moved && /^#?\/?$/.test(location.hash)) { homeKept = null; route(); } // 홈에 옛 번호가 남지 않게
  }).catch((e) => console.warn('import', e));
}

(async () => {
  setMe(await data.initAuth());
  if (!me && data.authError) {
    const code = data.authError.code || '';
    toast(code === 'permission-denied'
      ? 'Signed in, but your profile could not be loaded: Firestore rules are not published yet (permission-denied).'
      : `Signed in, but your profile could not be loaded${code ? ` (${code})` : ''}. Please reload.`);
  }
  renderAccount();
  gate.hide();
  route();
  if (me) afterLogin();
})();
