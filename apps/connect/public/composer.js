// 쓰기/수정 화면 (#/new, #/e/:id/edit). 종류를 고르지 않는다: 제목(꼭 적음) + 파일 칸 하나(사진·영상·음악·아무 파일, 섞어 최대 20개, 파일마다 캡션) + 글 칸 하나.
// 글만 쓰면 짧은 글, 사진만 올리면 사진 글이 된다. 프로필의 Photo·Video·Music·File 아이콘은 글 안의 파일을 골라 보여 준다(data.filesOf).
// 옛 글(Photo·Video·Music·Post)도 같은 칸으로 고친다(제목이 없던 글은 고칠 때 적는다). 옛 Article 은 article.js.
import { h, icon, toast, seqLabel, fmtDur, fmtSize } from './ui.js';
import { safeImg } from './image.js';
import { readItem, KIND_ICON } from './attach.js';
import { studioBtn, studioAll } from './studio.js';
import { reorder } from './reorder.js';
import { articleFields } from './article.js';
import { visPicker } from './vis.js';


class UserError extends Error {}
const fail = (msg) => { throw new UserError(msg); };

export function renderComposer({ app, me, entry, next, data, go, pageOf }) {
  const editing = !!entry;
  const article = entry?.type === 'article' ? articleFields(entry, fail) : null;
  let busy = false;
  let adding = 0; // 아직 읽고 있는 파일 묶음(다 읽기 전에는 올리지 않는다)
  let typed = false;

  // 누가 볼 수 있나: null = 프로필 설정대로, 고르면 이 글만 따로
  const own0 = entry?.own ? entry.visibility : null;
  const vis = visPicker({ value: own0, profile: me.accountType });

  const err = h('p', { class: 'form-error' });
  const bar = h('i');
  const progress = h('div', { class: 'progress', hidden: true }, bar);
  const onProgress = (f) => { bar.style.width = `${Math.round(f * 100)}%`; };
  const save = h('button', { class: 'btn', type: 'submit' }, editing ? 'Save' : 'Post');

  const title = h('input', { class: 'c-title', placeholder: 'Title', maxlength: 100, value: entry?.title || '', 'aria-label': 'Title', 'aria-required': 'true', autocomplete: 'off' });
  title.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); body.focus(); } }); // 제목에서 Enter 로 올라가지 않게
  title.addEventListener('input', () => title.classList.remove('bad'));
  const body = h('textarea', { class: 'c-body', maxlength: 5000, placeholder: 'Write something', 'aria-label': 'Write something' });
  body.value = entry ? data.bodyOf(entry) : '';

  /* ----- 파일 칸 ----- */
  // 항목: { k:'p'|'v'|'a'|'f', photo, thumb, w, h, file, dur, meta(저장된 파일), cap }
  const items = entry && !article ? data.filesOf(entry).map(({ k, i, thumb, m }) => ({
    k, meta: m, thumb, photo: k === 'p' ? (entry.photos?.[i] || thumb) : null, w: m?.w || entry.w, h: m?.h || entry.h, cap: entry.caps?.[i] || '',
  })) : [];
  let changed = false;
  const total = () => items.reduce((n, it) => n + (it.file?.size || it.meta?.size || 0), 0);

  const input = h('input', { type: 'file', class: 'sr', multiple: true, tabindex: '-1', 'aria-hidden': 'true' });
  input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; addItems(files); });
  const box = h('div', { class: 'c-tiles-wrap' });
  async function addItems(files) {
    adding += 1; save.disabled = true; box.classList.add('loading'); err.textContent = '';
    for (const f of files) {
      if (items.length >= data.MAX_ITEMS) { toast(`Up to ${data.MAX_ITEMS} in one post`); break; }
      try { items.push(await readItem(f, data.MAX_FILE, total())); changed = true; } catch (ex) { toast(ex.message); }
      paint();
    }
    adding -= 1;
    if (!adding) { save.disabled = busy; box.classList.remove('loading'); }
  }
  ['dragenter', 'dragover'].forEach((t) => box.addEventListener(t, (e) => { e.preventDefault(); box.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => box.addEventListener(t, (e) => { e.preventDefault(); box.classList.remove('over'); }));
  box.addEventListener('drop', (e) => { if (e.dataTransfer.files.length && !adding) addItems([...e.dataTransfer.files]); });

  // 꾹 눌러(마우스는 바로) 끌면 순서가 바뀐다. ‹ › 버튼은 한 칸씩
  const grow = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }; // 캡션 칸은 글만큼 늘어난다
  const moveItem = (from, to) => { items.splice(to, 0, ...items.splice(from, 1)); changed = true; paint(); };
  const sort = reorder(box, { sel: '.c-tile.item', ready: () => !busy && !adding, onMove: moveItem });

  function paint() {
    sort.cancel();
    if (!items.length) {
      box.replaceChildren(input, h('button', { type: 'button', class: 'c-addfile', onClick: () => input.click() },
        icon('files'), h('span', {}, 'Add file'), h('small', {}, 'Photos, videos, music, anything')));
      return;
    }
    const tiles = items.map((it, i) => {
      const src = safeImg(it.thumb);
      const m = it.file || it.meta;
      const cap = h('textarea', { class: 'c-itemcap', rows: 1, maxlength: 500, placeholder: 'Caption', 'aria-label': `Caption ${i + 1}`, onInput: (e) => { it.cap = e.target.value; grow(e.target); } });
      cap.value = it.cap || '';
      return h('figure', { class: 'c-tile item' },
        h('div', { class: `c-slot filled k-${it.k}` },
          src ? h('img', { src, alt: '' }) : h('div', { class: 'c-tile-name' }, icon(KIND_ICON[it.k]), h('small', {}, m?.name || 'File')),
          it.k !== 'p' && h('span', { class: 'c-kind' }, icon(KIND_ICON[it.k]), fmtDur(it.dur || it.meta?.dur) || fmtSize(m?.size)),
          items.length > 1 && h('div', { class: 'c-order' },
            i > 0 && h('button', { type: 'button', 'aria-label': 'Move earlier', onClick: () => moveItem(i, i - 1) }, icon('left')),
            i < items.length - 1 && h('button', { type: 'button', 'aria-label': 'Move later', onClick: () => moveItem(i, i + 1) }, icon('right'))),
          studioBtn(it, { load: (x) => data.loadMedia(entry, x.meta), max: () => data.MAX_FILE - total() + (it.file?.size || it.meta?.size || 0), done: (next) => {
            const at = items.indexOf(it); if (at < 0 || busy || !form.isConnected) return false;
            items[at] = { ...next, cap: it.cap }; changed = true; paint(); return true;
          } }),
          h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove', onClick: () => { items.splice(i, 1); changed = true; paint(); } }, icon('close'))),
        cap);
    });
    if (items.length < data.MAX_ITEMS) {
      tiles.push(h('figure', { class: 'c-tile' }, h('div', { class: 'c-slot' },
        h('button', { type: 'button', class: 'c-add', 'aria-label': 'Add file', onClick: () => input.click() }, icon('plus'), h('span', {}, 'Add file')))));
    }
    const shots = items.filter((it) => it.k === 'p');
    box.replaceChildren(...[input, shots.length > 1 && h('button', { type: 'button', class: 'btn secondary sm c-all', onClick: () => studioAll(shots, { max: data.MAX_FILE, done: (pairs) => {
      if (busy || !form.isConnected) return 0;
      let n = 0;
      for (const [it, next] of pairs) { const at = items.indexOf(it); if (at >= 0) { items[at] = { ...next, cap: it.cap }; n += 1; } }
      if (n) { changed = true; paint(); }
      return n;
    } }) }, icon('edit'), `Edit all ${shots.length} photos in EP Studio`), h('div', { class: 'c-tiles' }, tiles)].filter(Boolean));
    box.querySelectorAll('.c-itemcap').forEach((t) => { if (t.value) grow(t); });
  }

  /* ----- 화면 ----- */
  const now = editing ? entry : next;
  // 글에 보일 날짜. 바꾸지 않으면 올리는 날. 진짜 올린 때(createdAt)는 서버가 적어서 바뀌지 않고, 글의 Original date 버튼으로 보인다(data.originalAt)
  const day = h('input', { type: 'date', class: 'c-date', value: now.date, min: '1900-01-01', max: '2100-12-31', required: true, 'aria-label': 'Post date', title: 'Post date' });
  day.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); }); // 날짜 칸에서 Enter 로 올라가지 않게
  const fields = article ? article.els : [title, box, body];
  const form = h('form', { class: `composer${article ? ' is-article' : ''}`, novalidate: true, onSubmit: submit, onInput: () => { typed = true; } },
    h('div', { class: 'c-head' }, h('div', { class: 'c-day e-day' }, h('b', {}, seqLabel(now)), day), vis.el),
    h('div', { class: 'c-fields' }, fields), err, progress,
    h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: () => history.back() }, 'Cancel'), save));

  function collect() {
    if (article) return article.collect();
    const out = { title: title.value.trim(), body: body.value.trim(), items, changed };
    const caps = items.map((it) => String(it.cap || '').trim().slice(0, 500));
    if (caps.some(Boolean)) out.caps = caps; else if (entry?.caps) out.caps = null;
    if (!out.title) { title.classList.add('bad'); title.focus(); fail('Add a title.'); }
    if (!out.body && !items.length) fail('Write something or add a file.');
    const first = items.find((it) => it.w && it.h);
    if (first) { out.w = first.w; out.h = first.h; }
    return out;
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || adding) return;
    sort.cancel();
    err.textContent = '';
    try {
      const out = { ...collect(), onProgress };
      if (!day.validity.valid) { day.focus(); fail('Check the date.'); }
      if (day.value !== now.date) out.date = day.value;
      if (!editing || vis.value !== own0) out.own = vis.value;
      busy = true; save.disabled = true; save.textContent = 'Saving…';
      if (out.items?.some((it) => it.file)) { progress.hidden = false; onProgress(0); }
      if (editing) {
        await data.updateEntry(entry, out);
        toast('Saved');
        go(`#/e/${entry.id}`);
      } else {
        const r = await data.createEntry(out);
        toast(`${seqLabel(r)} posted`);
        go(`#/e/${r.id}`);
      }
    } catch (ex) {
      err.textContent = ex.code === 'permission-denied' ? 'Could not save (permission denied). Please reload and try again.' : ex.message;
      busy = false; save.disabled = false; save.textContent = editing ? 'Save' : 'Post'; progress.hidden = true;
    }
  }

  app.replaceChildren(h('div', { class: `feed${article ? ' wide' : ''}` },
    h('a', { class: 'back', href: `#/u/${me.username}` }, icon('back'), `Go back to ${pageOf(me)}`),
    form));
  if (!article) paint();
  if (!editing) title.focus();
  document.title = editing ? 'Edit · Connect' : 'New post · Connect';

  const warn = (e) => { if (!busy && (typed || changed)) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  return () => { window.removeEventListener('beforeunload', warn); sort.cancel(); vis.destroy(); article?.destroy(); };
}
