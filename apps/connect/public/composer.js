// 쓰기/수정 화면 (#/new, #/e/:id/edit).
// 기본 모양은 옛 Diary 작성기(#N · 날짜 · 제목 · 사진 칸 · 본문), 위의 종류 칸에서 Post / Photo / Video / Music / Article 을 고른다.
// Article 은 옛 Connect 작성기(큰 제목 · 서식 도구 막대 · 사진+글 줄 · + 로 줄 추가 · → 로 사진 위치 바꾸기)를 그대로 쓴다.
import { h, icon, moodFace, toast, seqLabel, fmtDate, fmtDur } from './ui.js';
import { compressPhoto, compressCover, videoPoster, audioDuration, safeImg } from './image.js';
import { createToolbar, sanitizeHtml, plainText } from './richtext.js';

export const TYPE_LABEL = { post: 'Post', photo: 'Photo', video: 'Video', music: 'Music', article: 'Article' };
const MAX_PHOTOS = { post: 3, photo: 10, article: 6 };
const OK_VIDEO = /^video\/(mp4|webm|quicktime)$/;
const OK_AUDIO = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg|webm|flac|x-flac)$/;
const MB = (n) => `${Math.round(n / 1024 / 1024)}MB`;

class UserError extends Error {}

export function renderComposer({ app, me, entry, next, data, go, pageOf }) {
  const editing = !!entry;
  let type = entry?.type || 'post';
  let mood = entry?.mood || 0;
  let changedPhotos = false;
  let busy = false;

  // 사진 칸: { photo, thumb, w, h } | null. 수정이면 저장된 것으로 채운다.
  const photos = (entry && entry.type !== 'video' && entry.type !== 'music' && entry.type !== 'article'
    ? entry.thumbs.map((t, i) => ({ photo: entry.photos?.[i] || t, thumb: t, w: entry.w, h: entry.h })) : []);
  // 영상·음악
  const media = { file: null, url: null, dur: entry?.media?.dur || 0 };
  let cover = entry?.type === 'video' || entry?.type === 'music' ? (entry.thumbs[0] || null) : null; // 영상 포스터·음악 커버
  let coverChanged = false;
  let vw = entry?.w || 0; let vh = entry?.h || 0;

  const title = h('input', { class: 'c-title', placeholder: 'Title', maxlength: 100, value: entry?.title || '', 'aria-label': 'Title' });
  const body = h('textarea', { class: 'c-body', maxlength: 5000, 'aria-label': 'Write your thoughts' }, entry?.type !== 'article' ? (entry?.body || '') : '');
  const err = h('p', { class: 'form-error' });
  const bar = h('i');
  const progress = h('div', { class: 'progress', hidden: true }, bar);
  const onProgress = (f) => { bar.style.width = `${Math.round(f * 100)}%`; };

  /* ----- 종류 고르기 (Diary 의 둥근 분할 버튼) ----- */
  const typeSeg = h('div', { class: 'seg c-types', role: 'radiogroup', 'aria-label': 'What are you posting?' });
  const paintTypes = () => typeSeg.replaceChildren(...Object.entries(TYPE_LABEL).map(([k, label]) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(k === type), onClick: () => setType(k),
  }, label)));
  function setType(k) {
    if (k === type || busy) return;
    type = k;
    err.textContent = '';
    while (photos.length > (MAX_PHOTOS[type] || 0)) photos.pop();
    paint();
  }

  /* ----- 기분 (Post) ----- */
  const moods = h('div', { class: 'c-moods', role: 'radiogroup', 'aria-label': 'Mood' });
  const paintMoods = () => moods.replaceChildren(...[1, 2, 3, 4, 5].map((m) => h('button', {
    type: 'button', role: 'radio', class: 'c-mood', 'aria-checked': String(m === mood), 'aria-label': `Mood ${m} of 5`,
    onClick: () => { mood = m; paintMoods(); },
  }, moodFace(m, m === mood))));
  paintMoods();

  /* ----- 사진 칸 (Post 3칸, Photo 최대 10칸) ----- */
  const slotBox = h('div', { class: 'c-slots' });
  async function addFiles(files) {
    const max = MAX_PHOTOS[type];
    for (const f of [...files].slice(0, max - photos.length)) {
      try { photos.push(await compressPhoto(f)); changedPhotos = true; } catch (ex) { toast(ex.message); }
      paintSlots();
    }
  }
  function paintSlots() {
    const max = MAX_PHOTOS[type];
    const n = type === 'post' ? 3 : Math.min(max, photos.length + 1);
    slotBox.className = `c-slots${type === 'photo' ? ' many' : ''}`;
    slotBox.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const s = photos[i];
      const file = h('input', { type: 'file', accept: 'image/*', class: 'sr', multiple: !s });
      file.addEventListener('change', async () => {
        if (!file.files.length) return;
        slot.classList.add('loading');
        if (s) {
          try { photos[i] = await compressPhoto(file.files[0]); changedPhotos = true; } catch (ex) { toast(ex.message); }
          paintSlots();
        } else await addFiles(file.files);
      });
      const src = s && safeImg(s.thumb);
      const slot = h('div', { class: `c-slot${src ? ' filled' : ''}` },
        file,
        src
          ? [h('img', { src, alt: '' }),
            i === 0 && type === 'photo' && photos.length > 1 && h('span', { class: 'c-cover' }, 'Cover'),
            h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove photo', onClick: () => { photos.splice(i, 1); changedPhotos = true; paintSlots(); } }, '✕')]
          : h('button', { type: 'button', class: 'c-add', onClick: () => file.click() }, icon('photo'), h('span', {}, i === 0 || type === 'post' ? 'Add photo' : 'Add more')));
      if (src) slot.addEventListener('click', (e) => { if (e.target.tagName === 'IMG') file.click(); });
      ['dragenter', 'dragover'].forEach((t) => slot.addEventListener(t, (e) => { e.preventDefault(); slot.classList.add('over'); }));
      ['dragleave', 'drop'].forEach((t) => slot.addEventListener(t, (e) => { e.preventDefault(); slot.classList.remove('over'); }));
      slot.addEventListener('drop', (e) => addFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'))));
      return slot;
    }));
  }

  /* ----- 영상 / 음악 칸 ----- */
  const mediaBox = h('div', { class: 'c-media-wrap' });
  async function pickMedia(f) {
    if (!f) return;
    err.textContent = '';
    const ok = type === 'video' ? OK_VIDEO.test(f.type) : (OK_AUDIO.test(f.type) || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name));
    if (!ok) { err.textContent = type === 'video' ? 'Choose an MP4, WebM or MOV video.' : 'Choose an MP3, M4A, WAV, OGG or FLAC file.'; return; }
    if (f.size > data.MAX_MEDIA[type]) { err.textContent = `This file is too large (max ${MB(data.MAX_MEDIA[type])}).`; return; }
    mediaBox.classList.add('loading');
    try {
      if (type === 'video') {
        const v = await videoPoster(f);
        cover = v.poster; coverChanged = true; vw = v.w; vh = v.h; media.dur = v.dur;
      } else media.dur = await audioDuration(f);
      if (media.url) URL.revokeObjectURL(media.url);
      media.file = f.type ? f : new File([f], f.name, { type: 'audio/mpeg' });
      media.url = URL.createObjectURL(f);
      if (!title.value) title.value = f.name.replace(/\.[^.]+$/, '').slice(0, 100);
    } catch (ex) { err.textContent = ex.message; }
    mediaBox.classList.remove('loading');
    paintMedia();
  }
  function paintMedia() {
    const input = h('input', { type: 'file', class: 'sr', accept: type === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'audio/*' });
    input.addEventListener('change', () => pickMedia(input.files[0]));
    const has = media.url || (editing && entry.media && entry.type === type);
    let main;
    if (type === 'video') {
      main = h('div', { class: `c-media video${has ? ' has' : ''}`, tabindex: '0', role: 'button', 'aria-label': 'Choose a video',
        onClick: (e) => { if (e.target.tagName !== 'VIDEO') input.click(); },
        onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      media.url ? h('video', { src: media.url, controls: true, muted: true, playsinline: true })
        : has && safeImg(cover) ? [h('img', { src: cover, alt: '' }), h('span', { class: 'c-replace' }, 'Replace video')]
          : h('div', { class: 'c-add' }, icon('video'), h('span', {}, 'Add video'), h('small', {}, `MP4 · WebM · MOV, up to ${MB(data.MAX_MEDIA.video)}`)));
    } else {
      const coverIn = h('input', { type: 'file', class: 'sr', accept: 'image/*' });
      coverIn.addEventListener('change', async () => {
        if (!coverIn.files[0]) return;
        try { cover = await compressCover(coverIn.files[0]); coverChanged = true; paintMedia(); } catch (ex) { toast(ex.message); }
      });
      const c = safeImg(cover);
      main = h('div', { class: 'c-music' },
        h('div', { class: `c-slot c-coverslot${c ? ' filled' : ''}` }, coverIn,
          c ? [h('img', { src: c, alt: '', onClick: () => coverIn.click() }),
            h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove cover', onClick: () => { cover = null; coverChanged = true; paintMedia(); } }, '✕')]
            : h('button', { type: 'button', class: 'c-add', onClick: () => coverIn.click() }, icon('photo'), h('span', {}, 'Cover'))),
        h('div', { class: `c-media audio${has ? ' has' : ''}`, tabindex: '0', role: 'button', 'aria-label': 'Choose a music file',
          onClick: (e) => { if (e.target.tagName !== 'AUDIO') input.click(); },
          onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
        has
          ? h('div', { class: 'c-track' }, icon('music'),
            h('b', {}, media.file ? media.file.name : 'Current track'),
            h('small', {}, [media.file && MB(media.file.size), media.dur && fmtDur(media.dur), 'Click to replace'].filter(Boolean).join(' · ')),
            media.url && h('audio', { src: media.url, controls: true }))
          : h('div', { class: 'c-add' }, icon('music'), h('span', {}, 'Add music'), h('small', {}, `MP3 · M4A · WAV · OGG · FLAC, up to ${MB(data.MAX_MEDIA.music)}`))));
    }
    ['dragenter', 'dragover'].forEach((t) => mediaBox.addEventListener(t, (e) => { e.preventDefault(); mediaBox.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => mediaBox.addEventListener(t, (e) => { e.preventDefault(); mediaBox.classList.remove('over'); }));
    mediaBox.ondrop = (e) => { if (e.dataTransfer.files[0] && !e.target.closest('.c-coverslot')) pickMedia(e.dataTransfer.files[0]); };
    mediaBox.replaceChildren(input, main);
  }

  /* ----- Article: 옛 Connect 작성기 ----- */
  const toolbar = createToolbar();
  const rows = [];
  const articleTitle = h('input', { type: 'text', class: 'title-big', maxlength: 100, placeholder: 'Show your best title', 'aria-label': 'Title', autocomplete: 'off', value: entry?.type === 'article' ? entry.title : '' });
  function makeRow(side, init) {
    const row = { side, pic: init?.pic || null, changed: false, editor: toolbar.makeEditor('Write your thoughts') };
    if (init?.html) row.editor.append(init.html);
    const input = h('input', { type: 'file', class: 'sr', accept: 'image/*' });
    const box = h('button', { type: 'button', class: 'mediabox', 'aria-label': 'Add photo', onClick: () => input.click() });
    const swap = h('button', { type: 'button', class: 'row-btn', 'aria-label': 'Move the photo to the other side', title: 'Switch side',
      onClick: () => { row.side = row.side === 'left' ? 'right' : 'left'; sync(); } });
    const del = h('button', { type: 'button', class: 'row-btn del', 'aria-label': 'Remove this row', title: 'Remove row', onClick: () => removeRow(row) }, '✕');
    row.el = h('div', { class: 'row-edit' }, h('div', { class: 'media-col' }, box, h('div', { class: 'row-ctl' }, swap, del), input), row.editor);
    const sync = () => { row.el.classList.toggle('right', row.side === 'right'); swap.textContent = row.side === 'left' ? '→' : '←'; };
    row.paint = () => {
      const src = row.pic && safeImg(row.pic.thumb);
      box.classList.toggle('has', !!src);
      box.replaceChildren(src ? h('img', { src, alt: '' }) : h('div', {}, 'ADD', h('br'), 'Image'));
    };
    input.addEventListener('change', async () => {
      const f = input.files[0];
      input.value = '';
      if (!f) return;
      if (!row.pic && rows.filter((r) => r.pic).length >= MAX_PHOTOS.article) { toast(`Up to ${MAX_PHOTOS.article} photos in one article`); return; }
      try { row.pic = await compressPhoto(f); changedPhotos = true; row.paint(); } catch (ex) { toast(ex.message); }
    });
    sync(); row.paint();
    return row;
  }
  function removeRow(row) {
    if (rows.length === 1) { row.pic = null; row.paint(); row.editor.replaceChildren(); changedPhotos = true; return; }
    if (row.pic) changedPhotos = true;
    rows.splice(rows.indexOf(row), 1);
    row.el.remove();
  }
  const rowsWrap = h('div', { class: 'rows' });
  const addBtn = h('button', { type: 'button', class: 'add-row', 'aria-label': 'Add another row', onClick: () => {
    const row = makeRow(rows.at(-1)?.side === 'left' ? 'right' : 'left');
    rows.push(row); rowsWrap.append(row.el); row.editor.focus();
  } }, '+');
  if (entry?.type === 'article' && entry.blocks.length) {
    entry.blocks.forEach((b) => {
      const i = Number.isInteger(b.photo) ? b.photo : -1;
      const pic = i >= 0 && entry.thumbs[i] ? { photo: entry.photos?.[i] || entry.thumbs[i], thumb: entry.thumbs[i] } : null;
      const html = document.createRange().createContextualFragment(sanitizeHtml(b.html));
      rows.push(makeRow(b.side === 'right' ? 'right' : 'left', { pic, html }));
    });
  } else rows.push(makeRow('left'));
  rowsWrap.append(...rows.map((r) => r.el));

  /* ----- 화면 ----- */
  const save = h('button', { class: 'btn', type: 'submit' }, editing ? 'Save' : 'Post');
  const head = h('div', { class: 'c-head' },
    h('div', { class: 'c-day e-day' }, h('b', {}, seqLabel(editing ? entry : next)), h('span', { class: 'e-date' }, fmtDate((editing ? entry : next).date))),
    editing ? h('span', { class: 'badge' }, TYPE_LABEL[type]) : typeSeg);
  const fields = h('div', { class: 'c-fields' });
  const form = h('form', { class: 'composer', onSubmit: submit }, head, fields, err, progress,
    h('div', { class: 'row' }, h('button', { class: 'btn secondary', type: 'button', onClick: () => history.back() }, 'Cancel'), save));

  function paint() {
    paintTypes();
    form.classList.toggle('is-article', type === 'article');
    wrap.classList.toggle('wide', type === 'article');
    body.placeholder = { post: 'Write your thoughts', photo: 'Write a caption', video: 'Write a caption', music: 'Tell us about this track' }[type] || '';
    title.placeholder = { post: 'Title of your day', photo: 'Title', video: 'Title of your video', music: 'Track title' }[type] || 'Title';
    if (type === 'article') {
      if (!articleTitle.value && title.value) articleTitle.value = title.value;
      fields.replaceChildren(articleTitle, toolbar.el, rowsWrap, addBtn);
      return;
    }
    if (articleTitle.value && !title.value) title.value = articleTitle.value;
    const top = h('div', { class: 'c-top' }, title, type === 'post' && moods);
    if (type === 'post' || type === 'photo') { paintSlots(); fields.replaceChildren(top, slotBox, body); return; }
    paintMedia();
    fields.replaceChildren(top, mediaBox, body);
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    err.textContent = '';
    try {
      const t = (type === 'article' ? articleTitle : title).value.trim();
      if (!t) throw new UserError('Please add a title.');
      const out = { type, title: t, mood: 0, body: '', onProgress };
      if (type === 'post') {
        if (!mood) throw new UserError('How was your day? Pick a face.');
        Object.assign(out, { mood, body: body.value.trim(), photos: changedPhotos || !editing ? photos : null, w: photos[0]?.w, h: photos[0]?.h });
      } else if (type === 'photo') {
        if (!photos.length) throw new UserError('Add at least one photo.');
        Object.assign(out, { body: body.value.trim(), photos: changedPhotos || !editing ? photos : null, w: photos[0].w, h: photos[0].h });
      } else if (type === 'video' || type === 'music') {
        if (!media.file && !(editing && entry.media)) throw new UserError(type === 'video' ? 'Choose a video first.' : 'Choose a music file first.');
        Object.assign(out, { body: body.value.trim(), media: media.file ? { file: media.file, dur: media.dur } : null });
        if (!editing || coverChanged) out.cover = cover || null;
        if (type === 'video') { out.w = vw; out.h = vh; }
      } else {
        const blocks = []; const pics = [];
        for (const r of rows) {
          const html = sanitizeHtml(r.editor.innerHTML);
          const text = plainText(html).trim();
          if (!text && !r.pic) continue;
          if (html.length > 20000) throw new UserError('One of the text blocks is too long.');
          blocks.push({ side: r.side, html, photo: r.pic ? pics.push(r.pic) - 1 : null });
        }
        if (!blocks.length) throw new UserError('Add a photo or some text first.');
        if (blocks.reduce((n, b) => n + b.html.length, 0) > 200000) throw new UserError('This article is too long.');
        const text = rows.map((r) => r.editor.innerText.trim()).filter(Boolean).join('\n\n');
        Object.assign(out, { blocks, body: text.slice(0, 5000), photos: changedPhotos || !editing ? pics : null });
        if (pics[0]) { out.w = pics[0].w; out.h = pics[0].h; }
      }
      busy = true; save.disabled = true; save.textContent = 'Saving…';
      if (out.media) { progress.hidden = false; onProgress(0); }
      if (editing) {
        if (type === 'article' && !out.photos) {
          // 사진은 그대로지만 줄 순서가 바뀌었을 수 있다 → 번호를 지금 줄 기준으로 다시 맞춘다
          out.photos = rows.filter((r) => r.pic).map((r) => r.pic);
        }
        await data.updateEntry(entry, out);
        toast('Saved');
        go(`#/e/${entry.id}`);
      } else {
        const r = await data.createEntry(out);
        toast(`${seqLabel(r)} posted`);
        go(`#/e/${r.id}`);
      }
    } catch (ex) {
      err.textContent = ex instanceof UserError ? ex.message
        : ex.code === 'permission-denied' ? 'Could not save (permission denied). Please reload and try again.' : ex.message;
      busy = false; save.disabled = false; save.textContent = editing ? 'Save' : 'Post'; progress.hidden = true;
    }
  }

  const wrap = h('div', { class: 'feed' },
    h('a', { class: 'back', href: `#/u/${me.username}` }, icon('back'), `Go back to ${pageOf(me)}`),
    form);
  app.replaceChildren(wrap);
  paint();
  if (!editing) title.focus();
  document.title = editing ? 'Edit · Connect' : 'New post · Connect';

  const dirty = () => title.value || body.value || articleTitle.value || photos.length || media.file || rows.some((r) => r.pic || r.editor.textContent.trim());
  const warn = (e) => { if (!busy && dirty()) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  return () => {
    window.removeEventListener('beforeunload', warn);
    toolbar.destroy();
    if (media.url) URL.revokeObjectURL(media.url);
  };
}
