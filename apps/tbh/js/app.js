// TBH: tbh.eunupark.com/user/<handle>. 누구나 익명으로 의견 카드를 줄에 매달고, 주인만 프로필을 고치고 답글·지우기를 한다.
import { createFab, createFsButton, mountProfile } from '/wae/wae-shell.js';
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
let who = null; // 아바타를 그려 둔 사람
function setSession(v) {
  if (v === undefined) return; // 인증 서버 장애: 지금 상태 그대로
  const key = v ? v.user.uid || 'me' : '';
  if (v && key !== who) mountProfile($('account'), { user: v.user, fullscreen: false, onSignOut: async () => { try { await store.logout(); } catch {} location.reload(); } });
  who = key; owner = !!v?.mine;
  $('login').hidden = !!v; $('account').hidden = !v; $('edit').hidden = !owner;
  if (!owner && editing) setEditing(false); if (viewId) paintView();
}
{ const fs = createFsButton(); if (fs) $('login').before(fs.el); } // 로그인·프로필 버튼 바로 왼쪽
$('login').onclick = () => store.login(location.origin + location.pathname);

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
const kind = (c) => 'c' + c; // 편지지 색 6
const sticker = (img) => !/^data:image\/jpeg/.test(img); // 배경이 투명한 그림은 사진 틀 없이 스티커처럼
const els = new Map(); // id → 편지 노드(다시 배치해도 같은 노드)

function cardEl(n) {
  const key = JSON.stringify([n.text, n.c, n.reply, (n.img || '').length]);
  const old = els.get(n.id);
  if (old && old.key === key) return old.el;
  const el = mk('button', 'hang'); el.type = 'button'; el.dataset.id = n.id;
  const card = mk('span', 'paper ' + kind(colorOf(n)) + (n.reply ? ' rep' : ''));
  const body = mk('span', 'body');
  if (n.text) body.append(mk('span', 'txt' + (n.text.length <= 12 ? ' short' : ''), n.text));
  if (IMG_RE.test(n.img || '')) {
    const f = mk('span', 'photo' + (sticker(n.img) ? ' sticker' : '')), im = mk('img'); im.src = n.img; im.alt = n.text ? '' : '사진 의견'; f.append(im); body.append(f);
    if (n.text) card.classList.add('both');
  }
  card.append(body);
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
// 휴대폰: 스크롤 없이 한 화면에 다 들어오게 의견 수에 맞춰 열 수(3~5)와 카드 크기를 고른다. 5열로도 넘치면 그때만 스크롤.
const PHONE = matchMedia('(max-width: 560px), (max-width: 960px) and (max-height: 500px)'); // tbh.css 와 같은 조건
function phoneFit(W, room) {
  const pad = 10, gap = 7, least = Math.max(3, Math.floor(W / 125)), most = Math.max(5, Math.floor(W / 74));
  for (let per = least; ; per++) {
    const cw = (W - pad * 2 - gap * (per - 1)) / per, need = Math.round(cw * 0.8) + 36; // 36 = 줄 처짐 + 집게
    const rows = Math.max(1, Math.floor(room / need)), fits = notes.length < rows * per; // 오른쪽 아래 한 칸은 + 자리
    if (!fits && per < most) continue;
    const rh = fits ? room / rows : need;
    return { pad, gap, per, cw, rh, ch: Math.round(Math.min(rh - 36, cw)) };
  }
}
function layout() {
  const board = $('board'), W = document.documentElement.clientWidth, small = PHONE.matches;
  const room = small ? innerHeight - board.offsetTop - 6 : Math.max(320, innerHeight - board.offsetTop - 60), fit = small && phoneFit(W, room);
  const pad = small ? fit.pad : Math.max(24, W * 0.022), gap = small ? fit.gap : 34;
  const cw = small ? fit.cw : W < 1000 ? 220 : 244;
  const per = small ? fit.per : Math.max(2, Math.floor((W - pad * 2 + gap) / (cw + gap)));
  const slot = (W - pad * 2) / per;
  board.style.setProperty('--cw', cw + 'px');
  board.classList.toggle('tiny', small && cw < 100);
  if (small) {
    const fs = cw >= 105 ? 12 : cw >= 82 ? 11 : 10, lh = Math.round(fs * 1.4), inner = fit.ch - 21;
    for (const [k, v] of Object.entries({ '--ch': fit.ch + 'px', '--fs': fs + 'px', '--clh': lh + 'px', '--pin': Math.round(Math.max(9, Math.min(14, cw * 0.12))) + 'px', '--ln': Math.max(1, Math.floor(inner / lh)), '--lnr': Math.max(1, Math.floor((inner - lh - 3) / lh)) })) board.style.setProperty(k, v);
  }
  const ids = new Set(notes.map((n) => n.id));
  for (const id of els.keys()) if (!ids.has(id)) els.delete(id);
  const focus = document.activeElement?.dataset?.id;
  board.textContent = '';
  const amp = small ? Math.min(W, 500) * 0.45 : Math.min(W, 1900), sag = small ? 6 : Math.min(34, 8 + W * 0.014), top0 = small ? 21 : 50;
  let total = 0;
  for (let r = 0; r * per < notes.length || total < room - (small ? fit.rh * 0.6 : 0); r++) {
    const list = notes.slice(r * per, r * per + per), row = mk('div', 'row'), [a, b] = TILT[r % TILT.length];
    const y0 = top0 + a * amp, y1 = top0 + b * amp;
    const y = (x) => { const t = x / W; return y0 + (y1 - y0) * t + 4 * sag * t * (1 - t); };
    const d = `M-12 ${y(-12)} Q${W / 2} ${(y0 + y1) / 2 + 2 * sag} ${W + 12} ${y(W + 12)}`;
    row.innerHTML = `<svg class="rope" height="10" aria-hidden="true"><path d="${d}" stroke="#3a2512" stroke-width="5.6"/><path d="${d}" stroke="#9a7347" stroke-width="4"/><path d="${d}" stroke="#d9b886" stroke-width="2.6" stroke-dasharray="3 3.4" opacity=".75"/></svg>`;
    board.append(row);
    let bottom = small ? fit.rh : 280;
    list.forEach((n, i) => {
      const el = cardEl(n), jig = small ? 0 : ((hash(n.id + 'x') % 100) / 100 - 0.5) * Math.min(26, slot - cw);
      const x = pad + slot * (i + 0.5) + jig, top = y(x);
      el.style.setProperty('--r', (((hash(n.id) % 100) / 10 - 5) * (small ? 0.5 : 1)).toFixed(1) + 'deg');
      el.style.left = x + 'px'; el.style.top = top + 'px'; row.append(el);
      if (!small) bottom = Math.max(bottom, top + el.offsetHeight + 24);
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
    // 다 들어와서 스크롤이 없으면 다음 묶음을 바로 더 받는다
    if (list.length >= limit && document.documentElement.scrollHeight <= innerHeight + 4) setTimeout(more, 0);
    if (viewId) { if (list.some((n) => n.id === viewId)) paintView(); else $('view').close(); }
  }, (e) => { console.warn('tbh: notes', e); toast('의견을 불러오지 못했어요'); });
  old && old();
}
const more = () => { limit += STEP; seen = null; watchNotes(); };
addEventListener('scroll', () => {
  if (!store || notes.length < limit || scrollY + innerHeight < document.documentElement.scrollHeight - 700) return;
  more();
}, { passive: true });

/* ───────── 창 ───────── */
for (const d of document.querySelectorAll('.dlg')) {
  let down = false; // 글자를 끌다가 바깥에서 놓은 것은 닫지 않는다
  d.addEventListener('pointerdown', (e) => { down = e.target === d; });
  d.addEventListener('click', (e) => { if ((e.target === d && down) || e.target.closest('[data-close]')) d.close(); });
}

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
  $('wPaper').className = 'paper ' + kind(wColor);
  $('write').showModal(); paintWrite(); $('wText').focus();
}
$('wText').oninput = paintWrite;
$('wText').onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); $('wPaper').requestSubmit($('wGo')); } };
const NOTE_IMG = { edge: 900, max: 230000 };
$('wPick').onclick = async () => { const d = await pickImage(NOTE_IMG); if (d) { wImg = d; paintWrite(); } };
$('wPicX').onclick = () => { wImg = ''; paintWrite(); };
$('wText').onpaste = async (e) => {
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (!f) return;
  e.preventDefault();
  try { wImg = await shrink(f, NOTE_IMG); paintWrite(); } catch { toast('이 사진은 열 수 없어요'); }
};
$('wPaper').onsubmit = async (e) => {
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
  $('vPaper').className = 'paper ' + kind(colorOf(n));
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
    // 바로 로그인하러 가는 주소(화면의 로그인 버튼과 같다)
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
  const check = async () => { try { setSession(await store.session()); } catch (e) { console.warn('tbh: session', e); } };
  await check();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !editing) check(); });
}
boot();
