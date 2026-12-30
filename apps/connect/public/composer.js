// 쓰기/수정 화면 (#/new, #/e/:id/edit). 종류를 고르지 않는다: 파일 칸 하나(사진·영상·음악·아무 파일, 섞어 최대 10개) + 글 칸 하나.
// 글만 쓰면 짧은 글, 사진만 올리면 사진 글이 된다. 프로필의 Photo·Video·Music·File 은 글 안의 파일을 골라 보여 준다(data.filesOf).
// 옛 글(Photo·Video·Music·Post)도 같은 칸으로 고친다. 옛 글에 있던 제목·사진마다의 캡션 칸은 그 글을 고칠 때만 보인다. 옛 Article 은 article.js.
import { h, icon, toast, seqLabel, fmtDate, fmtDur, fmtSize } from './ui.js';
import { compressPhoto, videoPoster, audioDuration, safeImg } from './image.js';
import { articleFields } from './article.js';

const MAX_ITEMS = 10;
const OK_VIDEO = /^video\/(mp4|webm|quicktime)$/;
const OK_AUDIO = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg|webm|flac|x-flac)$/;
const isAudio = (f) => OK_AUDIO.test(f.type) || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name);
const KIND_ICON = { v: 'video', a: 'music', f: 'file' };

class UserError extends Error {}
const fail = (msg) => { throw new UserError(msg); };

export function renderComposer({ app, me, entry, next, data, go, pageOf }) {
  const editing = !!entry;
  const article = entry?.type === 'article' ? articleFields(entry, fail) : null;
  const maxText = fmtSize(data.MAX_FILE);
  let busy = false;
  let adding = 0; // 아직 읽고 있는 파일 묶음(다 읽기 전에는 올리지 않는다)
  let typed = false;

  const err = h('p', { class: 'form-error' });
  const bar = h('i');
  const progress = h('div', { class: 'progress', hidden: true }, bar);
  const onProgress = (f) => { bar.style.width = `${Math.round(f * 100)}%`; };
  const save = h('button', { class: 'btn', type: 'submit' }, editing ? 'Save' : 'Post');

  const title = entry?.title ? h('input', { class: 'c-title', placeholder: 'Title', maxlength: 100, value: entry.title, 'aria-label': 'Title' }) : null;
  const caps = !!entry?.caps?.some(Boolean); // 옛 글의 사진마다 캡션
  const body = h('textarea', { class: 'c-body', maxlength: 5000, placeholder: 'Write something', 'aria-label': 'Write something' });
  body.value = entry?.body || '';

  /* ----- 파일 칸 ----- */
  // 항목: { k:'p'|'v'|'a'|'f', photo, thumb, w, h, file, dur, meta(저장된 파일), cap }
  const items = entry && !article ? data.filesOf(entry).map(({ k, i, thumb, m }) => ({
    k, meta: m, thumb, photo: k === 'p' ? (entry.photos?.[i] || thumb) : null, w: m?.w || entry.w, h: m?.h || entry.h, cap: entry.caps?.[i] || '',
  })) : [];
  let changed = false;
  const total = () => items.reduce((n, it) => n + (it.file?.size || it.meta?.size || 0), 0);

  async function itemOf(f) {
    if (!f.size) fail(`${f.name} is empty.`);
    if (f.type.startsWith('image/')) {
      try { return { k: 'p', ...(await compressPhoto(f)) }; } catch { /* 못 여는 그림은 그냥 파일로 */ }
    }
    if (total() + f.size > data.MAX_FILE) fail(f.size > data.MAX_FILE ? `${f.name} is too large (max ${maxText}).` : `Files in one post can be up to ${maxText} together.`);
    if (OK_VIDEO.test(f.type)) {
      try { const v = await videoPoster(f); return { k: 'v', file: f, dur: v.dur, thumb: v.poster, w: v.w, h: v.h }; } catch { /* 이 브라우저가 못 여는 영상도 파일로 */ }
    }
    if (isAudio(f)) return { k: 'a', file: f.type ? f : new File([f], f.name, { type: 'audio/mpeg' }), dur: await audioDuration(f) };
    return { k: 'f', file: f };
  }
  const input = h('input', { type: 'file', class: 'sr', multiple: true, tabindex: '-1', 'aria-hidden': 'true' });
  input.addEventListener('change', () => { const files = [...input.files]; input.value = ''; addItems(files); });
  const box = h('div', { class: 'c-tiles-wrap' });
  async function addItems(files) {
    adding += 1; save.disabled = true; box.classList.add('loading'); err.textContent = '';
    for (const f of files) {
      if (items.length >= MAX_ITEMS) { toast(`Up to ${MAX_ITEMS} in one post`); break; }
      try { items.push(await itemOf(f)); changed = true; } catch (ex) { toast(ex.message); }
      paint();
    }
    adding -= 1;
    if (!adding) { save.disabled = busy; box.classList.remove('loading'); }
  }
  ['dragenter', 'dragover'].forEach((t) => box.addEventListener(t, (e) => { e.preventDefault(); box.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => box.addEventListener(t, (e) => { e.preventDefault(); box.classList.remove('over'); }));
  box.addEventListener('drop', (e) => { if (e.dataTransfer.files.length && !adding) addItems([...e.dataTransfer.files]); });

  function paint() {
    if (!items.length) {
      box.replaceChildren(input, h('button', { type: 'button', class: 'c-addfile', onClick: () => input.click() },
        icon('files'), h('span', {}, 'Add file'), h('small', {}, 'Photos, videos, music, anything')));
      return;
    }
    const tiles = items.map((it, i) => {
      const src = safeImg(it.thumb);
      const m = it.file || it.meta;
      const cap = caps && h('input', { type: 'text', class: 'c-itemcap', maxlength: 500, placeholder: 'Caption', value: it.cap || '', 'aria-label': `Caption ${i + 1}`, onInput: (e) => { it.cap = e.target.value; } });
      const move = (d) => { const j = i + d; [items[i], items[j]] = [items[j], items[i]]; changed = true; paint(); };
      return h('figure', { class: 'c-tile' },
        h('div', { class: `c-slot filled k-${it.k}` },
          src ? h('img', { src, alt: '' }) : h('div', { class: 'c-tile-name' }, icon(KIND_ICON[it.k] || 'photo'), h('small', {}, m?.name || 'File')),
          it.k !== 'p' && h('span', { class: 'c-kind' }, icon(KIND_ICON[it.k]), fmtDur(it.dur || it.meta?.dur) || fmtSize(m?.size)),
          items.length > 1 && h('div', { class: 'c-order' },
            i > 0 && h('button', { type: 'button', 'aria-label': 'Move earlier', onClick: () => move(-1) }, '‹'),
            i < items.length - 1 && h('button', { type: 'button', 'aria-label': 'Move later', onClick: () => move(1) }, '›')),
          h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove', onClick: () => { items.splice(i, 1); changed = true; paint(); } }, '✕')),
        cap);
    });
    if (items.length < MAX_ITEMS) {
      tiles.push(h('figure', { class: 'c-tile' }, h('div', { class: 'c-slot' },
        h('button', { type: 'button', class: 'c-add', 'aria-label': 'Add file', onClick: () => input.click() }, icon('plus'), h('span', {}, 'Add file')))));
    }
    box.replaceChildren(input, h('div', { class: 'c-tiles' }, tiles));
  }

  /* ----- 화면 ----- */
  const now = editing ? entry : next;
  const fields = article ? article.els : [title, box, caps ? null : body].filter(Boolean);
  const form = h('form', { class: `composer${article ? ' is-article' : ''}`, onSubmit: submit, onInput: () => { typed = true; } },
    h('div', { class: 'c-head' }, h('div', { class: 'c-day e-day' }, h('b', {}, seqLabel(now)), h('span', { class: 'e-date' }, fmtDate(now.date)))),
    h('div', { class: 'c-fields' }, fields), err, progress,
    h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: () => history.back() }, 'Cancel'), save));

  function collect() {
    if (article) return article.collect();
    const out = { title: title ? title.value.trim() : '', body: body.value.trim(), items, changed };
    if (caps) {
      out.caps = items.map((it) => String(it.cap || '').trim().slice(0, 500));
      out.body = out.caps.filter(Boolean).join('\n').slice(0, 5000);
    } else if (entry?.caps) out.caps = null;
    if (!out.title && !out.body && !items.length) fail('Write something or add a file.');
    const first = items.find((it) => it.w && it.h);
    if (first) { out.w = first.w; out.h = first.h; }
    return out;
  }

  async function submit(e) {
    e.preventDefault();
    if (busy || adding) return;
    err.textContent = '';
    try {
      const out = { ...collect(), onProgress };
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
  if (!editing) body.focus();
  document.title = editing ? 'Edit · Connect' : 'New post · Connect';

  const warn = (e) => { if (!busy && (typed || changed)) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  return () => { window.removeEventListener('beforeunload', warn); article?.destroy(); };
}
