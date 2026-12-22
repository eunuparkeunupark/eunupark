// TBH: tbh.eunupark.com/user/<handle>. 누구나 익명으로 의견 카드를 줄에 매달고, 주인만 프로필을 고치고 답글·지우기를 한다.
import { createFab, mountProfile } from '/wae/wae-shell.js';
import { fireStore, localStore } from './store.js';
import { shrink, IMG_RE } from './image.js';

const $ = (id) => document.getElementById(id);
const PAGES = { eunupark: { name: 'Eunu Park', photo: '/img/me.jpg', bg: '/img/bg.jpg' } }; // 지금 열려 있는 페이지와 아직 안 고쳤을 때의 모습
const COLORS = 6, STEP = 30;
const handle = (/^\/user\/([^/]+)\/?$/.exec(location.pathname) || [, 'eunupark'])[1].toLowerCase();
const live = /(^|\.)eunupark\.com$/i.test(location.hostname);
const base = PAGES[handle];

let store = null, page = null, notes = [], owner = false, editing = false, limit = STEP, unNotes = null, seen = null;
let draftPhoto = '', draftBg = '', wImg = '', wColor = 0, viewId = '';

/* ───────── 알림 ───────── */
let toastT = 0;
function toast(msg) {
  const t = $('toast'); t.textContent = msg;
  try { t.hidePopover(); } catch {}
  try { t.showPopover(); } catch {}
  clearTimeout(toastT); toastT = setTimeout(() => { try { t.hidePopover(); } catch {} }, 2600);
}
const pickFile = () => new Promise((ok) => { const f = $('file'); f.value = ''; f.onchange = () => ok(f.files[0] || null); f.click(); });
async function pickImage(opt) {
  const f = await pickFile(); if (!f) return '';
  try { return await shrink(f, opt); } catch { toast('이 사진은 열 수 없어요'); return ''; }
}

/* ───────── 프로필 ───────── */
const safe = (v, d) => (IMG_RE.test(v || '') ? v : d);
function paintPage() {
  const p = { name: page?.name || base.name, photo: safe(page?.photo, base.photo), bg: safe(page?.bg, base.bg) };
  if (!editing) $('name').textContent = p.name;
  document.title = `${p.name} · TBH`;
  const photo = editing && draftPhoto || p.photo, bg = editing && draftBg || p.bg;
  if ($('photo').getAttribute('src') !== photo) $('photo').src = photo;
  $('photo').alt = p.name; $('handle').textContent = '@' + handle;
  for (const im of document.querySelectorAll('.stamp img')) if (im.getAttribute('src') !== p.photo) im.src = p.photo;
  for (const t of document.querySelectorAll('.to')) t.textContent = 'To. ' + p.name;
  const el = $('bg');
  if (el.dataset.src !== bg.slice(-60) + bg.length) {
    el.dataset.src = bg.slice(-60) + bg.length;
    const im = new Image(); im.onload = im.onerror = () => { el.style.backgroundImage = `url("${bg}")`; el.classList.add('on'); }; im.src = bg;
  }
}
function setEditing(on) {
  editing = on; draftPhoto = draftBg = '';
  document.body.classList.toggle('editing', on);
  $('face').disabled = !on;
  $('name').hidden = on; $('nameIn').hidden = !on; $('acts').hidden = on; $('editActs').hidden = !on;
  if (on) $('nameIn').value = page?.name || base.name;
  paintPage(); layout();
}
function setOwner(v) {
  if (v && !owner) mountProfile($('account'), { user: v, onSignOut: async () => { try { await store.logout(); } catch {} location.reload(); } });
  owner = !!v; $('edit').hidden = $('account').hidden = !v; if (!v && editing) setEditing(false); if (viewId) paintView();
}

$('edit').onclick = () => setEditing(true);
$('cancel').onclick = () => setEditing(false);
$('face').onclick = async () => { const d = await pickImage({ edge: 480, max: 150000, square: true }); if (d && editing) { draftPhoto = d; paintPage(); } };
$('bgBtn').onclick = async () => { const d = await pickImage({ edge: 2200, max: 700000 }); if (d && editing) { draftBg = d; paintPage(); } };
$('nameIn').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) $('save').click(); };
$('save').onclick = async () => {
  const name = $('nameIn').value.trim();
  if (!name) { $('nameIn').focus(); return toast('이름을 써 주세요'); }
  const b = $('save'); b.disabled = true;
  try {
    const d = { name, photo: draftPhoto || page?.photo || '', bg: draftBg || page?.bg || '' };
    await store.savePage(d); page = d; setEditing(false); toast('저장했어요');
  } catch (e) { console.warn('tbh: save', e); toast('저장하지 못했어요. 다시 시도해 주세요'); }
  b.disabled = false;
};
$('share').onclick = async () => {
  const url = `${location.origin}/user/${handle}`;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: `${$('name').textContent}에게 솔직한 한마디`, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); } catch { toast(url); }
};

/* ───────── 줄과 카드 ───────── */
const hash = (s) => { let h = 7; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; return Math.imul(h, 2246822519) >>> 8; };
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const colorOf = (n) => (Number.isInteger(n.c) ? n.c : 0) % COLORS;
const kind = (id, c) => `c${c} f${hash(id) % 3}`; // 편지지 종류 6 + 접힌 자국 3
const sticker = (img) => !/^data:image\/jpeg/.test(img); // 배경이 투명한 그림은 사진 틀 없이 스티커처럼
const dateOf = (n) => { const t = n.createdAt, d = t?.toDate ? t.toDate() : new Date(typeof t === 'number' ? t : Date.now()); return `${d.getMonth() + 1}.${d.getDate()}`; };
const photoSrc = () => safe(page?.photo, base.photo);
// 우표(페이지 주인 사진) + 소인(날짜)
function postage(el, date) {
  el.innerHTML = `<span class="stamp"><img alt=""></span><svg class="mark" viewBox="0 0 120 64" aria-hidden="true"><use href="#mark"/><text x="32" y="35.500" text-anchor="middle">${date}</text></svg>`;
  el.querySelector('img').src = photoSrc();
}
const els = new Map(); // id → 편지 노드(다시 배치해도 같은 노드)

function cardEl(n) {
  const key = JSON.stringify([n.text, n.c, n.reply, (n.img || '').length, dateOf(n)]);
  const old = els.get(n.id);
  if (old && old.key === key) return old.el;
  const el = mk('button', 'hang'); el.type = 'button'; el.dataset.id = n.id;
  el.style.setProperty('--r', ((hash(n.id) % 100) / 10 - 5).toFixed(1) + 'deg');
  const card = mk('span', 'paper ' + kind(n.id, colorOf(n))), post = mk('span', 'post');
  postage(post, dateOf(n));
  card.append(post, mk('span', 'to', 'To. ' + (page?.name || base.name)));
  const body = mk('span', 'body');
  if (n.text) body.append(mk('span', 'txt' + (n.text.length <= 12 ? ' short' : ''), n.text));
  if (IMG_RE.test(n.img || '')) {
    const f = mk('span', 'photo' + (sticker(n.img) ? ' sticker' : '')), im = mk('img'); im.src = n.img; im.alt = n.text ? '' : '사진 의견'; f.append(im); body.append(f);
    if (n.text) card.classList.add('both');
  }
  card.append(body, mk('span', 'from', 'From. 익명'));
  if (n.reply) card.append(mk('span', 'slip', n.reply));
  el.append(card);
  el.insertAdjacentHTML('beforeend', '<svg class="pin" aria-hidden="true"><use href="#pin"/></svg>');
  el.onclick = () => openView(n.id);
  if (seen && !old && !seen.has(n.id)) { el.classList.add('new'); el.addEventListener('animationend', () => el.classList.remove('new'), { once: true }); }
  els.set(n.id, { key, el });
  return el;
}
// 한 줄 = 화면 폭을 가로지르는 처진 노끈. 카드는 그 자리의 줄 높이에 매단다. 빈 줄은 화면을 채울 만큼만 그린다.
const TILT = [[0.052, 0], [0.01, 0.018], [0, 0.046], [0.02, 0.006]];
function layout() {
  const board = $('board'), W = document.documentElement.clientWidth, small = W <= 560;
  const pad = small ? 14 : Math.max(24, W * 0.022), gap = small ? 14 : 34;
  const cw = small ? (W - pad * 2 - gap) / 2 : W < 1000 ? 220 : 244;
  const per = Math.max(2, Math.floor((W - pad * 2 + gap) / (cw + gap)));
  const slot = (W - pad * 2) / per;
  board.style.setProperty('--cw', cw + 'px');
  const ids = new Set(notes.map((n) => n.id));
  for (const id of els.keys()) if (!ids.has(id)) els.delete(id);
  const focus = document.activeElement?.dataset?.id;
  board.textContent = '';
  const amp = Math.min(W, 1900), sag = Math.min(34, 8 + W * 0.014);
  let total = 0; const room = Math.max(320, innerHeight - board.offsetTop - 60);
  for (let r = 0; r * per < notes.length || total < room; r++) {
    const list = notes.slice(r * per, r * per + per), row = mk('div', 'row'), [a, b] = TILT[r % TILT.length];
    const y0 = 50 + a * amp, y1 = 50 + b * amp;
    const y = (x) => { const t = x / W; return y0 + (y1 - y0) * t + 4 * sag * t * (1 - t); };
    const d = `M-12 ${y(-12)} Q${W / 2} ${(y0 + y1) / 2 + 2 * sag} ${W + 12} ${y(W + 12)}`;
    row.innerHTML = `<svg class="rope" height="10" aria-hidden="true"><path d="${d}" stroke="#3a2512" stroke-width="5.6"/><path d="${d}" stroke="#9a7347" stroke-width="4"/><path d="${d}" stroke="#d9b886" stroke-width="2.6" stroke-dasharray="3 3.4" opacity=".75"/></svg>`;
    board.append(row);
    let bottom = small ? 230 : 280;
    list.forEach((n, i) => {
      const el = cardEl(n), jig = small ? 0 : ((hash(n.id + 'x') % 100) / 100 - 0.5) * Math.min(26, slot - cw);
      const x = pad + slot * (i + 0.5) + jig, top = y(x);
      el.style.left = x + 'px'; el.style.top = top + 'px'; row.append(el);
      bottom = Math.max(bottom, top + el.offsetHeight + (small ? 14 : 24));
    });
    row.style.height = bottom + 'px'; total += bottom;
  }
  if (focus) els.get(focus)?.el.focus({ preventScroll: true });
}
let lastW = 0;
addEventListener('resize', () => { const w = document.documentElement.clientWidth; if (w !== lastW) { lastW = w; layout(); } });
document.fonts?.ready.then(() => layout());
document.fonts?.addEventListener?.('loadingdone', () => layout()); // 한글 글꼴은 처음 쓸 때 글자 묶음별로 받는다

function watchNotes() {
  const old = unNotes;
  unNotes = store.watchNotes(limit, (list) => {
    notes = list; layout();
    seen = new Set(list.map((n) => n.id));
    if (viewId) { if (list.some((n) => n.id === viewId)) paintView(); else $('view').close(); }
  }, (e) => { console.warn('tbh: notes', e); toast('의견을 불러오지 못했어요'); });
  old && old();
}
addEventListener('scroll', () => {
  if (!store || notes.length < limit || scrollY + innerHeight < document.documentElement.scrollHeight - 700) return;
  limit += STEP; seen = null; watchNotes();
}, { passive: true });

/* ───────── 창 ───────── */
for (const d of document.querySelectorAll('.dlg')) {
  let down = false; // 글자를 끌다가 바깥에서 놓은 것은 닫지 않는다
  d.addEventListener('pointerdown', (e) => { down = e.target === d; });
  d.addEventListener('click', (e) => { if ((e.target === d && down) || e.target.closest('[data-close]')) d.close(); });
}
const today = () => dateOf({});

// 쓰기: 닫아도 쓰던 글은 남아 있다
function fitText() { const t = $('wText'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
function paintWrite() {
  $('wPic').hidden = $('wPicX').hidden = !wImg; $('wPic').className = 'photo' + (wImg && sticker(wImg) ? ' sticker' : ''); if (wImg) $('wImg').src = wImg; else $('wImg').removeAttribute('src');
  const n = $('wText').value.length;
  $('wCnt').textContent = n ? `${n} / 300` : '';
  $('wGo').disabled = !store || (!$('wText').value.trim() && !wImg);
  fitText();
}
function openWrite() {
  if (!$('wText').value && !wImg) { const last = notes[0]?.c; do wColor = Math.floor(Math.random() * COLORS); while (wColor === last); }
  $('wPaper').className = 'paper ' + kind('w' + wColor, wColor); postage($('wPaper').querySelector('.post'), today());
  $('write').showModal(); paintWrite(); $('wText').focus();
}
$('wText').oninput = paintWrite;
$('wText').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); $('wForm').requestSubmit($('wGo')); } };
const NOTE_IMG = { edge: 900, max: 230000 };
$('wPick').onclick = async () => { const d = await pickImage(NOTE_IMG); if (d) { wImg = d; paintWrite(); } };
$('wPicX').onclick = () => { wImg = ''; paintWrite(); };
$('wText').onpaste = async (e) => {
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (!f) return;
  e.preventDefault();
  try { wImg = await shrink(f, NOTE_IMG); paintWrite(); } catch { toast('이 사진은 열 수 없어요'); }
};
$('wForm').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('wText').value.trim(); if ((!text && !wImg) || $('wGo').disabled) return;
  $('wGo').disabled = true;
  try {
    await store.add({ text, img: wImg, c: wColor });
    $('wText').value = ''; wImg = ''; $('write').close();
    scrollTo({ top: 0, behavior: 'smooth' }); toast('매달았어요. 누가 썼는지는 아무도 몰라요');
  } catch (err) { console.warn('tbh: add', err); toast('남기지 못했어요. 다시 시도해 주세요'); }
  paintWrite();
};

// 크게 보기 + (주인) 답글·지우기
let delT = 0;
function paintView() {
  const n = notes.find((x) => x.id === viewId); if (!n) return;
  $('vPaper').className = 'paper ' + kind(n.id, colorOf(n)); postage($('vPaper').querySelector('.post'), dateOf(n));
  const img = IMG_RE.test(n.img || '');
  $('vPic').hidden = !img; $('vPic').className = 'photo' + (img && sticker(n.img) ? ' sticker' : ''); if (img) $('vImg').src = n.img;
  $('vText').textContent = n.text || '';
  $('vReply').textContent = n.reply || ''; $('vReply').hidden = !n.reply;
  $('vOwn').hidden = !owner;
}
const resetDel = () => { clearTimeout(delT); $('vDel').textContent = '지우기'; delete $('vDel').dataset.sure; };
function openView(id) {
  viewId = id; paintView(); resetDel();
  $('vIn').value = notes.find((x) => x.id === id)?.reply || '';
  $('view').showModal(); $('vX').focus({ focusVisible: false });
}
$('view').addEventListener('close', () => { viewId = ''; });
$('vOwn').onsubmit = async (e) => {
  e.preventDefault();
  try { await store.reply(viewId, $('vIn').value.trim()); $('view').close(); } catch (err) { console.warn('tbh: reply', err); toast('답글을 달지 못했어요'); }
};
$('vDel').onclick = async () => {
  const b = $('vDel');
  if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '정말요?'; delT = setTimeout(resetDel, 3000); return; }
  try { await store.remove(viewId); } catch (err) { console.warn('tbh: remove', err); toast('지우지 못했어요'); }
  resetDel();
};

/* ───────── 시작 ───────── */
async function boot() {
  if (!base) {
    document.querySelector('.who').remove(); $('bg').style.backgroundImage = 'url("/img/bg.jpg")'; $('bg').classList.add('on');
    const p = mk('p', 'lost', '아직 없는 페이지예요'); $('board').replaceWith(p); return;
  }
  if (location.pathname === '/login') {
    // 주인이 로그인하는 길(화면에는 버튼이 없다)
    const to = location.origin + '/user/eunupark';
    (live ? await import('https://auth.eunupark.com/client.js').then((m) => m.goLogin(to)) : (location.href = to + '?owner')); return;
  }
  createFab(openWrite, { label: '의견 남기기', id: 'fab' });
  $('name').textContent = '\u00a0'; layout();
  // 프로필을 받기 전에는 기본 사진을 잠깐 보였다 바꾸지 않는다. 오래 걸리면 기본 모습으로.
  let got = false; const show = () => { got = true; paintPage(); };
  setTimeout(() => { if (!got) show(); }, 4000);
  try { store = live ? await fireStore(handle) : localStore(handle); }
  catch (e) { console.warn('tbh: store', e); show(); toast('연결하지 못했어요. 새로고침해 주세요'); return; }
  store.watchPage((p) => { page = p; show(); }, (e) => { console.warn('tbh: page', e); show(); });
  watchNotes();
  const check = async () => { try { setOwner(await store.owner()); } catch (e) { console.warn('tbh: owner', e); } };
  await check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !editing) check(); });
}
boot();
