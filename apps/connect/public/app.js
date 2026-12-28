// Connect front-end: tiny hash router + vanilla DOM (no build step).
//   위 탭 Ancestry · Today · Lists · Recommendation = 함께 보낸 시간으로 쌓이는 관계(today.js·lists.js·recs.js·family.js).
//   프로필(#/u/…)·글(#/e/…)·글쓰기·검색(#/search?q=)은 옛 Diary + 옛 Connect(1:1 카드 그리드·달력·글 카드·댓글).
import * as data from './data.js';
import { renderComposer, TYPE_LABEL } from './composer.js';
import { compressAvatar, safeImg } from './image.js';
import { sanitizeToFragment } from './richtext.js';
import { h, icon, ICONS, avatarEl, timeAgo, toast, seqLabel, fmtDate, fmtDur, fmtSize, localDate, fmtSpent, levelOf } from './ui.js';
import { viewToday } from './today.js';
import { viewLists, listBody } from './lists.js';
import { viewRecs } from './recs.js';
import { viewFamily, familyReadOnly, acceptFamReq, syncFamReqs } from './family.js';
import * as tracker from './tracker.js';
import { createGate, mountProfile, createFsButton } from './wae/wae-shell.js';

const $ = (sel, root = document) => root.querySelector(sel);

/* ---------- state ---------- */
let me = null;
let cleanup = () => {};
const app = $('#app');
const status = (cls, msg) => app.replaceChildren(h('div', { class: cls }, msg));
const pageOf = (user) => (me?.id === user.id ? 'your page' : `${user.name}'s page`);
/** 내 프로필이 바뀌면(공유 켬/끔 포함) 위치 보내기도 맞춘다. */
function setMe(m) {
  me = m;
  if (me?.share) tracker.start(data); else tracker.stop();
}

/* ---------- 위 탭 ---------- */
const TABS = [['family', 'Ancestry'], ['today', 'Today'], ['lists', 'Lists'], ['recs', 'Recommendation']];
const tabNav = h('nav', { class: 'tabs-top', 'aria-label': 'Sections' },
  TABS.map(([k, label]) => h('a', { href: `#/${k}`, 'data-k': k }, label)));
$('.w-header-center').append(tabNav);
function markTab(k) {
  tabNav.querySelectorAll('a').forEach((a) => {
    if (a.dataset.k === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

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
    const [list, reqs] = await Promise.all([data.listNotifs(), data.listFamReqs().catch(() => ({ incoming: [] }))]);
    $('#bell').classList.toggle('unread', reqs.incoming.length > 0 || list.some((n) => n.createdAt > me.notifSeenAt));
  } catch (e) { console.warn('notifications', e); }
}

/** 가족 연결 요청 한 줄: "Jisun Bae says you're their Mother" + Accept / Decline */
function famReqEl(r) {
  const row = h('div', { class: 'notif famreq' },
    avatarEl(r.fromUser, 34),
    h('span', {}, h('b', {}, r.fromUser.name), ` says you're their ${r.rel || 'relative'}`,
      h('small', {}, timeAgo(r.createdAt)),
      h('span', { class: 'famreq-actions' },
        h('button', { class: 'btn sm', type: 'button', onClick: async (e) => {
          e.stopPropagation(); row.querySelectorAll('button').forEach((b) => { b.disabled = true; });
          try { await acceptFamReq(data, me, r); row.replaceWith(h('div', { class: 'notif-empty' }, `Linked with ${r.fromUser.name}`)); if (location.hash === '#/family') route(); } catch (ex) { toast(errText(ex)); }
        } }, 'Accept'),
        h('button', { class: 'btn sm secondary', type: 'button', onClick: async (e) => {
          e.stopPropagation();
          try { await data.answerFamReq(r.id, 'declined'); row.remove(); } catch (ex) { toast(errText(ex)); }
        } }, 'Decline'))));
  return row;
}

const NOTIF_TEXT = { like: 'liked your post', comment: 'commented on your post', follow: 'started following you' };
$('#bell').addEventListener('click', async (e) => {
  e.stopPropagation();
  const panel = $('#notif-panel');
  closePanels(panel);
  if (!panel.hidden) { panel.hidden = true; return; }
  panel.hidden = false;
  panel.replaceChildren(h('div', { class: 'notif-empty' }, 'Loading…'));
  let list; let reqs;
  try {
    [list, reqs] = await Promise.all([data.listNotifs(), data.listFamReqs().catch(() => ({ incoming: [] }))]);
  } catch (ex) { panel.replaceChildren(h('div', { class: 'notif-empty' }, ex.message)); return; }
  const seen = me.notifSeenAt;
  panel.replaceChildren(
    h('div', { class: 'notif-title' }, 'Notifications'),
    ...reqs.incoming.map((r) => famReqEl(r)),
    ...(list.length ? list.map((n) => h('a', {
      class: `notif${n.createdAt > seen ? ' new' : ''}`,
      href: n.entryId ? `#/e/${n.entryId}` : `#/u/${n.from.username}`,
      onClick: () => { panel.hidden = true; },
    }, avatarEl(n.from, 34), h('span', {}, h('b', {}, n.from.name), ` ${NOTIF_TEXT[n.kind] || ''}`, h('small', {}, timeAgo(n.createdAt)))))
      : reqs.incoming.length ? [] : [h('div', { class: 'notif-empty' }, 'No notifications yet.')]));
  $('#bell').classList.remove('unread');
  data.markNotifsSeen().then(async () => { me = await data.refreshMe(); }).catch(() => {});
});

async function logout() {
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
        setMe(await data.updateProfile({
          name: name.value.trim(), bio: bio.value, avatar, accountType: account.value, commentPolicy: comment.value,
        }));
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
  h('label', { class: 'field' }, h('span', {}, 'Bio'), bio),
  h('h3', {}, 'Account Type'),
  account.el,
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
  err,
  h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: closeModal }, 'Cancel'), submit)), { cls: 'wide' });
}

/* ---------- photo viewer (Mixed 는 사진 항목만 넘겨 본다, 사진마다 캡션) ---------- */
async function openViewer(entry, start) {
  let i = start;
  let photos = entry.thumbs.slice();
  const order = entry.thumbs.map((_, k) => k).filter((k) => entry.type !== 'mixed' || entry.items[k]?.k === 'p');
  const img = h('img', { alt: '' });
  const counter = h('span', { class: 'viewer-count' });
  const caption = h('p', { class: 'viewer-cap' });
  const show = () => {
    img.src = safeImg(photos[i]) || '';
    counter.textContent = order.length > 1 ? `${order.indexOf(i) + 1} / ${order.length}` : '';
    caption.textContent = entry.caps?.[i] || '';
  };
  const step = (d) => { i = order[(order.indexOf(i) + d + order.length) % order.length]; show(); };
  const ov = openModal(h('div', { class: 'viewer' },
    img,
    order.length > 1 && h('button', { class: 'viewer-nav prev', 'aria-label': 'Previous', onClick: () => step(-1) }, '‹'),
    order.length > 1 && h('button', { class: 'viewer-nav next', 'aria-label': 'Next', onClick: () => step(1) }, '›'),
    counter,
    h('button', { class: 'viewer-close', 'aria-label': 'Close', onClick: closeModal }, '✕'),
    caption), { cls: 'viewer-modal' });
  show();
  const onKey = (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); };
  document.addEventListener('keydown', onKey);
  new MutationObserver((_, obs) => { if (!ov.isConnected) { document.removeEventListener('keydown', onKey); obs.disconnect(); } })
    .observe($('#modal-root'), { childList: true });
  try { photos = await data.getPhotos(entry); if (ov.isConnected) show(); } catch (e) { console.warn(e); }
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

/* ---------- 글 종류별 본문: 사진 / 영상 / 음악 / 파일 / Mixed / Article 줄 ---------- */
function photoGrid(entry) {
  const thumbs = entry.thumbs.map(safeImg).filter(Boolean);
  if (!thumbs.length) return null;
  const n = thumbs.length > 3 ? 'many' : thumbs.length;
  return h('div', { class: `e-photos n-${n}` }, thumbs.map((t, i) => h('button', {
    type: 'button', class: 'e-photo', 'aria-label': `Photo ${i + 1}`, onClick: () => openViewer(entry, i),
  }, h('img', { src: t, alt: '', loading: 'lazy' }))));
}

/**
 * 영상·음악: 처음엔 포스터/커버 + 재생 버튼. 누르면 파일 조각을 받아 재생한다(받는 동안 진행 막대).
 * m = 받을 파일(entry.media 또는 Mixed 항목), kind = 'video'|'music'
 */
function playerEl(entry, countView, { m = entry.media, kind = entry.type === 'video' ? 'video' : 'music', cover = entry.thumbs[0], name = entry.title } = {}) {
  const isVideo = kind === 'video';
  cover = safeImg(cover);
  const bar = h('i');
  const prog = h('div', { class: 'progress', hidden: true }, bar);
  const play = h('button', { type: 'button', class: 'e-play', 'aria-label': 'Play' }, h('span', { class: 'play-ico', html: ICONS.play }));
  const box = isVideo
    ? h('div', { class: 'e-video', style: m?.w && m?.h ? { aspectRatio: `${m.w} / ${m.h}` } : entry.w && entry.h && m === entry.media ? { aspectRatio: `${entry.w} / ${entry.h}` } : null },
      cover && h('img', { src: cover, alt: '' }), play, prog)
    : h('div', { class: 'e-music' },
      h('div', { class: `e-cover${cover ? '' : ' empty'}` }, cover ? h('img', { src: cover, alt: '' }) : h('span', { class: 'vinyl' }), play),
      h('div', { class: 'e-track' },
        h('b', {}, name || m?.name || 'Untitled track'),
        h('small', {}, [entry.author.name, fmtDur(m?.dur)].filter(Boolean).join(' · ')),
        h('div', { class: 'e-audio' }), prog));
  play.addEventListener('click', async () => {
    if (!m) return toast('No file');
    play.disabled = true; prog.hidden = false; bar.style.width = '0';
    let url;
    try { url = await data.loadMedia(entry, (f) => { bar.style.width = `${Math.round(f * 100)}%`; }, m); } catch (e) {
      play.disabled = false; prog.hidden = true; return toast(errText(e));
    }
    prog.hidden = true;
    const el = h(isVideo ? 'video' : 'audio', { src: url, controls: true, playsinline: true, autoplay: true, poster: isVideo ? cover : null });
    if (isVideo) box.replaceChildren(el);
    else { play.remove(); box.querySelector('.e-audio').replaceChildren(el); box.classList.add('playing'); }
    el.play().catch(() => {});
    if (me) countView();
  });
  return box;
}

/** Post 에 붙은 파일: 영상·음악이면 플레이어, 그 밖은 이름·크기 + 받기 */
function fileEl(entry, countView) {
  const m = entry.media;
  if (/^video\/(mp4|webm|quicktime)$/.test(m.mime)) return playerEl(entry, countView, { kind: 'video', name: m.name });
  if (/^audio\//.test(m.mime)) return playerEl(entry, countView, { kind: 'music', name: m.name || entry.title });
  const bar = h('i');
  const prog = h('div', { class: 'progress', hidden: true }, bar);
  const btn = h('button', { type: 'button', class: 'btn sm secondary' }, icon('download'), 'Download');
  btn.addEventListener('click', async () => {
    if (!me) { loginPrompt('Sign in to download'); return; }
    btn.disabled = true; prog.hidden = false;
    try {
      const url = await data.loadMedia(entry, (f) => { bar.style.width = `${Math.round(f * 100)}%`; });
      const a = h('a', { href: url, download: m.name || 'file' });
      document.body.append(a); a.click(); a.remove();
      countView();
    } catch (e) { toast(errText(e)); }
    btn.disabled = false; prog.hidden = true;
  });
  return h('div', { class: 'e-file' },
    h('span', { class: 'e-file-ico' }, icon('file')),
    h('div', { class: 'e-file-info' }, h('b', {}, m.name || 'File'), h('small', {}, fmtSize(m.size)), prog),
    btn);
}

/** 사진마다 캡션(Photo) / Mixed: 항목을 차례로, 아래에 각자의 캡션 */
function itemList(entry, countView) {
  const caps = entry.caps || [];
  const kinds = entry.type === 'mixed' ? entry.items.map((m) => m.k) : entry.thumbs.map(() => 'p');
  return h('div', { class: 'e-items' }, kinds.map((k, i) => {
    let el;
    if (k === 'p') {
      const src = safeImg(entry.thumbs[i]);
      el = src && h('button', { type: 'button', class: 'e-photo e-item-photo', 'aria-label': `Photo ${i + 1}`, onClick: () => openViewer(entry, i) },
        h('img', { src, alt: '', loading: 'lazy' }));
    } else {
      const m = entry.items[i];
      el = playerEl(entry, countView, { m, kind: k === 'v' ? 'video' : 'music', cover: entry.thumbs[i], name: m.name ? m.name.replace(/\.[^.]+$/, '') : '' });
    }
    return h('figure', { class: 'e-item' }, el, caps[i] && h('figcaption', {}, caps[i]));
  }));
}

function entryMedia(entry, countView) {
  if (entry.type === 'video' || entry.type === 'music') return playerEl(entry, countView);
  if (entry.type === 'article') return null; // 사진은 각 줄 안에
  if (entry.type === 'mixed' || (entry.type === 'photo' && entry.caps)) return itemList(entry, countView);
  if (entry.type === 'post' && entry.media) return fileEl(entry, countView);
  return photoGrid(entry);
}

/** Article 한 줄(옛 Connect): 사진(왼쪽/오른쪽) + 서식 있는 글. 저장된 HTML 은 늘 다시 거른다. */
function blockEl(entry, b) {
  const i = Number.isInteger(b.photo) ? b.photo : -1;
  const src = i >= 0 ? safeImg(entry.thumbs[i]) : null;
  const text = h('div', { class: 'block-text' });
  text.append(sanitizeToFragment(b.html));
  return h('section', { class: `block${b.side === 'right' ? ' right' : ''}${src ? '' : ' no-media'}` },
    src && h('button', { type: 'button', class: 'block-media', 'aria-label': 'Open photo', onClick: () => openViewer(entry, i) }, h('img', { src, alt: '', loading: 'lazy' })),
    text);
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
  const countView = async () => {
    try { if (await data.addView(entry)) { entry.views += 1; viewsN.textContent = entry.views; } } catch (e) { console.warn('view', e); }
  };
  const bodyEl = entry.type === 'article'
    ? h('div', { class: 'blocks clamp' }, entry.blocks.map((b) => blockEl(entry, b)))
    : entry.body && !entry.caps ? h('p', { class: 'e-body clamp' }, entry.body) : null; // 사진마다 캡션이면 각 사진 아래에
  const readMore = h('button', { class: 'read-more', type: 'button', hidden: true }, 'Read more');
  readMore.addEventListener('click', async () => {
    if (!me) { loginPrompt('Sign in to keep reading'); return; }
    bodyEl.classList.remove('clamp');
    readMore.hidden = true;
    countView();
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

  const owner = me?.id === author.id;
  let ownerMenu = null;
  if (owner) {
    const menu = h('div', { class: 'menu e-menu', hidden: true },
      h('a', { href: `#/e/${entry.id}/edit` }, 'Edit'),
      h('button', {
        class: 'danger', type: 'button',
        onClick: async () => {
          menu.hidden = true;
          if (!confirm('Delete this post?')) return;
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
  return h('article', { class: `entry t-${entry.type}` },
    h('a', { class: 'e-author', href: `#/u/${author.username}` }, avatarEl(author, 48), h('span', {}, author.name)),
    h('div', { class: 'e-head' },
      h('div', { class: 'e-headtext' },
        h('a', { class: 'e-day', href: `#/e/${entry.id}` }, h('b', {}, seqLabel(entry)), h('span', { class: 'e-date' }, fmtDate(entry.date))),
        entry.title && h('h2', { class: 'e-title' }, h('a', { href: `#/e/${entry.id}` }, entry.title))),
      h('span', { class: `badge t-${entry.type}` }, icon(entry.type), TYPE_LABEL[entry.type])),
    entryMedia(entry, countView),
    bodyEl,
    bodyEl && readMore,
    h('div', { class: 'e-stats' },
      likesStat,
      viewsStat,
      h('span', { class: 'stat' }, icon('chat'), commentN),
      ownerMenu),
    commentsBox,
    more);
}

/* ---------- 그리드 카드 (옛 Connect): 모두 1:1 정사각. 사진·영상은 그림, 글은 흰 카드. 마우스를 올리면 제목·숫자 ---------- */
const tint = (e) => `t-${e.type}`;
const coverOf = (e) => (e.type === 'mixed' ? safeImg(e.thumbs.find((t) => safeImg(t))) : safeImg(e.thumbs[0]));
function postCard(e, { showAuthor } = {}) {
  const t = coverOf(e);
  const stats = h('div', { class: 'stats' },
    h('span', { class: 'stat' }, icon('heart'), e.likes), h('span', { class: 'stat' }, icon('eye'), e.views), h('span', { class: 'stat' }, icon('chat'), e.comments));
  const over = h('div', { class: 'over' },
    h('div', { class: 'over-top' }, h('span', { class: 'over-seq' }, seqLabel(e)), h('span', { class: 'over-date' }, fmtDate(e.date))),
    h('div', { class: 't' }, e.title),
    h('div', { class: 'over-bottom' }, showAuthor && h('span', { class: 'over-author' }, avatarEl(e.author, 22), e.author.name), stats));
  const tag = h('span', { class: `tc-tag t-${e.type}` }, icon(e.type), TYPE_LABEL[e.type]);
  const label = e.title ? `${seqLabel(e)}: ${e.title}` : seqLabel(e);
  const href = `#/e/${e.id}`;
  if (e.type === 'music' || (e.type === 'mixed' && !t)) {
    const n = e.type === 'mixed' ? e.items.length : 0;
    return h('a', { class: `card music-card${t ? ' has-cover' : ''}`, href, 'aria-label': label },
      t && h('img', { class: 'mc-bg', src: t, alt: '', loading: 'lazy', draggable: 'false' }),
      h('div', { class: 'mc' },
        h('div', { class: 'mc-disc' }, t ? h('img', { src: t, alt: '', loading: 'lazy', draggable: 'false' }) : h('span', { class: 'vinyl' })),
        h('div', { class: 'mc-title' }, e.title || (e.items[0]?.name || '').replace(/\.[^.]+$/, '')),
        h('div', { class: 'mc-sub' }, [e.author.name, fmtDur((e.media || e.items[0])?.dur)].filter(Boolean).join(' · '))),
      tag, n > 1 && h('span', { class: 'multi' }, icon('mixed'), n), over);
  }
  if (!t) { // 글·파일만 있는 Post / Article: 흰 카드에 제목과 글 앞부분
    const file = e.type === 'post' && e.media;
    return h('a', { class: `card text-card ${tint(e)}`, href, 'aria-label': label },
      h('div', { class: 'tc' },
        h('div', { class: 'tc-head' }, tag),
        e.title && h('div', { class: 'tc-title' }, e.title),
        e.body && h('div', { class: 'tc-text' }, e.body),
        file && h('div', { class: 'tc-file' }, icon(/^audio\//.test(file.mime) ? 'music' : /^video\//.test(file.mime) ? 'video' : 'file'), h('span', {}, file.name || 'File')),
        showAuthor && h('div', { class: 'tc-author' }, avatarEl(e.author, 22), e.author.name)),
      over);
  }
  const n = e.type === 'photo' || e.type === 'post' || e.type === 'mixed' ? e.thumbs.length : 0;
  const video = e.type === 'video' || (e.type === 'post' && /^video\//.test(e.media?.mime || '')) || (e.type === 'mixed' && e.items[e.thumbs.indexOf(e.thumbs.find((x) => safeImg(x)))]?.k === 'v');
  const dur = e.type === 'video' || e.type === 'post' ? e.media?.dur : 0;
  return h('a', { class: `card media-card ${tint(e)}`, href, 'aria-label': label },
    h('img', { src: t, alt: '', loading: 'lazy', draggable: 'false' }),
    video && h('span', { class: 'play', html: ICONS.play }),
    dur ? h('span', { class: 'dur' }, fmtDur(dur)) : null,
    n > 1 && h('span', { class: 'multi' }, icon(e.type === 'mixed' ? 'mixed' : 'photo'), n),
    tag,
    over);
}

/** 정사각 카드 격자: 4·3·2칸(최신이 왼쪽 위부터) */
function masonry(entries, opts) {
  const grid = h('div', { class: 'grid' }, entries.map((e) => postCard(e, opts)));
  return { grid, stop: () => {} };
}

const FILTERS = [['', 'ALL'], ['mixed', 'Mixed'], ['photo', 'Photo'], ['video', 'Video'], ['music', 'Music'], ['post', 'Post']];
let filter = '';
try { filter = sessionStorage.getItem('wc-filter') || ''; } catch { /* noop */ }
if (!FILTERS.some(([k]) => k === filter)) filter = '';
/** ALL / Mixed / Photo / Video / Music / Post 칩 + 그리드(옛 Article 글은 ALL 에만). 비어 있으면 empty 문구. */
function filteredGrid(entries, { empty = 'No posts yet', showAuthor = false } = {}) {
  const box = h('div', { class: 'grid-box' });
  let m = null;
  const chips = FILTERS.map(([k, label]) => h('button', {
    class: 'chip', type: 'button', 'aria-pressed': String(k === filter), 'data-k': k,
    onClick: () => { filter = k; try { sessionStorage.setItem('wc-filter', k); } catch { /* noop */ } chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.k === k))); paint(); },
  }, label));
  function paint() {
    m?.stop(); m = null;
    const list = filter ? entries.filter((e) => e.type === filter) : entries;
    if (!list.length) return box.replaceChildren(h('div', { class: 'empty' }, filter ? `No ${FILTERS.find((f) => f[0] === filter)[1].toLowerCase()} posts yet` : empty));
    m = masonry(list, { showAuthor });
    box.replaceChildren(m.grid);
  }
  paint();
  const prev = cleanup;
  cleanup = () => { prev(); m?.stop(); };
  return { chips: h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter' }, chips), box };
}


/* ---------- profile (옛 Diary): 팔로워·팔로잉, Follow, 그리드 / 달력 ---------- */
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
      const list = (byDay.get(`${y}-${m}-${d}`) || []).slice().sort((a, b) => a.seq - b.seq);
      const cover = list.find((x) => coverOf(x));
      const t = cover && coverOf(cover);
      const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
      cells.push(list.length
        ? h('div', { class: `cal-cell has ${tint(list[0])}${t ? '' : ' no-photo'}${isToday ? ' today' : ''}${list.length > 2 ? ' many' : ''}` },
          t && h('img', { src: t, alt: '' }), h('span', { class: 'cal-d' }, d),
          h('span', { class: 'cal-n' }, list.map((x) => h('a', { href: `#/e/${x.id}`, title: x.title ? `${seqLabel(x)}: ${x.title}` : seqLabel(x) }, x.seq))))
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
  let profile; let rel; let entries; let together = null;
  try {
    profile = await data.getUserByUsername(username);
    if (!profile) return status('error-box', 'User not found');
    rel = await data.relation(profile.id);
    entries = await data.listUserEntries(profile.id, rel);
    if (me && !rel.self) together = await data.togetherWith(profile.id).catch(() => null);
  } catch (e) { return status('error-box', errText(e)); }
  document.title = `${profile.name} · Connect`;

  // 보기: 그리드 · 달력 + 공개했으면(또는 나) Lists · Ancestry (아이콘 버튼)
  const VIEWS = [['grid', 'Posts'], ['calendar', 'Calendar']];
  if (rel.self || profile.listPublic) VIEWS.push(['lists', 'Lists']);
  if (rel.self || profile.familyPublic) VIEWS.push(['family', 'Ancestry']);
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
        body.replaceChildren(h('div', { class: 'lists in-profile' }, listBody(rows, { empty: 'No one yet.' })));
      } catch { body.replaceChildren(h('div', { class: 'empty' }, 'This list is private.')); }
      return;
    }
    if (tab === 'family') {
      if (!me) { body.replaceChildren(h('div', { class: 'empty' }, 'Sign in to see this family tree.')); return; }
      return familyReadOnly(body, { owner: profile, data });
    }
    if (!entries.length) {
      let msg = 'No posts yet';
      if (!rel.self && profile.accountType === 'only') msg = 'This account is private.';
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

  app.replaceChildren(
    h('section', { class: 'profile' },
      h('div', { class: 'p-avatar' }, avatarEl(profile, 104)),
      h('h1', {}, profile.name),
      h('p', { class: 'p-handle' }, `@${profile.username}`),
      profile.bio && h('p', { class: 'bio' }, profile.bio),
      h('p', { class: 'p-counts' }, h('span', {}, h('b', {}, entries.length), entries.length === 1 ? ' post' : ' posts')),
      meta),
    h('div', { class: 'tabs-row' }, h('div', { class: 'view-tabs', role: 'group', 'aria-label': 'View' }, tabs)),
    chipsSlot,
    body);
  paintBody();
}

/* ---------- 글 하나(옛 Diary 글 카드) + 같은 사람의 다른 글(그리드) ---------- */
async function viewEntry(id) {
  let entry;
  try { entry = await data.getEntry(id); } catch (e) {
    return status('error-box', e.code === 'permission-denied' ? 'You can’t see this post.' : errText(e));
  }
  if (!entry) return status('error-box', 'Post not found');
  document.title = `${entry.title || `${entry.author.name} ${seqLabel(entry)}`} · Connect`;
  const rest = h('div', { class: 'more-from' });
  app.replaceChildren(h('div', { class: `feed${entry.type === 'article' || entry.type === 'video' || entry.type === 'mixed' ? ' wide' : ''}` },
    h('a', { class: 'back', href: `#/u/${entry.author.username}` }, icon('back'), `Go back to ${pageOf(entry.author)}`),
    entryCard(entry)), rest);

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
    body.replaceChildren(
      res.users.length ? h('section', { class: 'search-sec' }, h('h3', { class: 'more-title' }, 'Users'), peopleList(res.users.slice(0, 6)),
        res.users.length > 6 && h('button', { class: 'see-more center', type: 'button', onClick: () => tabs[1].click() }, `See all ${res.users.length}`)) : null,
      both.length ? h('section', { class: 'search-sec' }, h('h3', { class: 'more-title' }, 'Posts'), grid(both)) : null);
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
  $('#new-post').hidden = compose;
  if (compose) {
    if (!me) { history.replaceState(null, '', '#/'); await route(); loginPrompt('Sign in to post'); return; }
    me = await data.refreshMe();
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
    markTab(null); gate.hide();
    if (sq) { let q = sq[1]; try { q = decodeURIComponent(q); } catch { /* 그대로 */ } await viewSearch(q.trim()); }
    else if (kind === 'e') await viewEntry(decodeURIComponent(arg));
    else await viewProfile(decodeURIComponent(arg));
    return;
  }
  // 위 탭: 로그인해야 쓴다
  const k = (hash.match(/^#\/(family|today|lists|recs)\b/) || [, 'today'])[1];
  markTab(k);
  if (!me) { app.replaceChildren(); gate.login(); return; }
  gate.hide();
  const ctx = { app, me, data, setMe, go, openModal, closeModal, errText };
  document.title = `${TABS.find(([t]) => t === k)[1]} · Connect`;
  let done;
  if (k === 'today') done = viewToday(ctx);
  else if (k === 'lists') done = await viewLists(ctx);
  else if (k === 'recs') done = await viewRecs(ctx);
  else done = await viewFamily(ctx);
  if (token !== routeToken) { if (typeof done === 'function') done(); return; }
  if (typeof done === 'function') cleanup = done;
}

window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshBell(); });
$('#new-post').addEventListener('click', () => {
  if (requireLogin()) location.hash = '#/new';
});
const topbar = $('.topbar');
const onScroll = () => topbar.classList.toggle('scrolled', window.scrollY > 4);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

/** 로그인한 뒤 한 번: 보낸 가족 요청이 수락됐는지, 옛 글 가져오기 */
function afterLogin() {
  syncFamReqs(data, me).catch((e) => console.warn('family requests', e));
  // 임시: Daily 시절 일기와 통합 전 Connect 글 가져오기(한 번만 들어온다, 차례로)
  (async () => {
    let n = 0;
    try { n += await data.importFromDaily(); } catch (e) { console.warn('import from Daily', e); }
    try { n += await data.importFromConnect(); } catch (e) { console.warn('import from Connect', e); }
    if (n) toast(`Brought over ${n} earlier ${n === 1 ? 'post' : 'posts'}`);
  })();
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
