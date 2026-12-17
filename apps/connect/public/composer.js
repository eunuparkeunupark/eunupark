// 쓰기/수정 화면 (#/new, #/e/:id/edit).
// 위의 종류 칸에서 Mixed / Photo / Video / Music / Post 를 고른다.
//   Mixed = 사진·영상·음악을 섞어 최대 10개, Photo = 사진 최대 10장, Post = 글 + 파일 하나(아무 형식, 제목 없어도 됨).
//   Photo·Mixed 캡션은 All(모두 같은 캡션) 또는 Each(사진·항목마다).
// 옛 Article(옛 Connect 작성기: 서식 도구 막대 · 사진+글 줄)은 새로 쓰지 않고, 예전 글을 고칠 때만 쓴다.
import { h, icon, toast, seqLabel, fmtDate, fmtDur } from './ui.js';
import { compressPhoto, compressCover, videoPoster, audioDuration, safeImg } from './image.js';
import { createToolbar, sanitizeHtml, plainText } from './richtext.js';

export const TYPE_LABEL = { mixed: 'Mixed', photo: 'Photo', video: 'Video', music: 'Music', post: 'Post', article: 'Article' };
const COMPOSE_TYPES = ['mixed', 'photo', 'video', 'music', 'post'];
const MAX_ITEMS = 10;
const MAX_ARTICLE_PHOTOS = 6;
const OK_VIDEO = /^video\/(mp4|webm|quicktime)$/;
const OK_AUDIO = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg|webm|flac|x-flac)$/;
const isAudio = (f) => OK_AUDIO.test(f.type) || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name);
const MB = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);

class UserError extends Error {}

export function renderComposer({ app, me, entry, next, data, go, pageOf }) {
  const editing = !!entry;
  let type = entry?.type || 'mixed';
  let busy = false;
  const MAX_FILE = data.MAX_MEDIA.video; // Post 파일·Mixed 영상/음악 합계 한도

  const title = h('input', { class: 'c-title', placeholder: 'Title', maxlength: 100, value: entry?.type !== 'article' ? (entry?.title || '') : '', 'aria-label': 'Title' });
  const body = h('textarea', { class: 'c-body', maxlength: 5000, 'aria-label': 'Write your thoughts' }, entry?.type === 'post' ? (entry?.body || '') : '');
  const err = h('p', { class: 'form-error' });
  const bar = h('i');
  const progress = h('div', { class: 'progress', hidden: true }, bar);
  const onProgress = (f) => { bar.style.width = `${Math.round(f * 100)}%`; };

  /* ----- 종류 고르기 ----- */
  const typeSeg = h('div', { class: 'seg c-types', role: 'radiogroup', 'aria-label': 'What are you posting?' });
  const paintTypes = () => typeSeg.replaceChildren(...COMPOSE_TYPES.map((k) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(k === type), onClick: () => setType(k),
  }, TYPE_LABEL[k])));
  function setType(k) {
    if (k === type || busy) return;
    type = k;
    err.textContent = '';
    paint();
  }

  /* ----- 캡션: All(하나) / Each(사진·항목마다). Photo·Mixed·Video·Music 은 작은 캡션 칸 ----- */
  const capText = h('textarea', { class: 'c-body c-caption', maxlength: 5000, rows: 2, 'aria-label': 'Caption', placeholder: 'Write a caption' },
    entry && entry.type !== 'post' && entry.type !== 'article' && !entry.caps ? entry.body : '');
  let capMode = entry?.caps ? 'each' : 'all';
  const capSeg = h('div', { class: 'seg c-capseg', role: 'radiogroup', 'aria-label': 'Caption' });
  const paintCapSeg = () => capSeg.replaceChildren(...[['all', 'All'], ['each', 'Each']].map(([k, label]) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(k === capMode),
    onClick: () => { if (capMode === k) return; capMode = k; paint(); },
  }, label)));
  const capBlock = () => {
    paintCapSeg();
    return h('div', { class: 'c-capwrap' },
      h('div', { class: 'c-caphead' }, h('span', {}, 'Caption'), capSeg),
      capMode === 'all' ? capText : h('p', { class: 'c-caphint' }, 'Write a caption under each one.'));
  };

  /* ----- 사진 칸·항목 칸 (Photo: 사진만, Mixed: 사진·영상·음악) ----- */
  // 항목: { k:'p'|'v'|'a', photo, thumb, w, h, file, dur, url, meta(저장된 영상·음악), cap }
  const photoItems = entry?.type === 'photo'
    ? entry.thumbs.map((t, i) => ({ k: 'p', photo: entry.photos?.[i] || t, thumb: t, w: entry.w, h: entry.h, cap: entry.caps?.[i] || '' })) : [];
  const mixedItems = entry?.type === 'mixed'
    ? entry.items.map((m, i) => ({ k: m.k, meta: m.k === 'p' ? null : m, photo: m.k === 'p' ? (entry.photos?.[i] || entry.thumbs[i]) : null, thumb: entry.thumbs[i] || '', w: m.w || entry.w, h: m.h || entry.h, cap: entry.caps?.[i] || '' })) : [];
  let changedPhotos = false; let changedItems = false;
  const listOf = () => (type === 'photo' ? photoItems : mixedItems);
  const mark = () => { if (type === 'photo') changedPhotos = true; else changedItems = true; };
  const newMediaSize = () => mixedItems.reduce((n, it) => n + (it.file ? it.file.size : 0), 0);

  async function itemOf(f) {
    if (f.type.startsWith('image/')) return { k: 'p', ...(await compressPhoto(f)), cap: '' };
    if (type !== 'mixed') throw new UserError('Please choose an image file.');
    if (f.type.startsWith('video/')) {
      if (f.size > data.MAX_MEDIA.video) throw new UserError(`${f.name} is too large (max ${MB(data.MAX_MEDIA.video)}).`);
      const v = await videoPoster(f);
      return { k: 'v', file: f, dur: v.dur, thumb: v.poster, w: v.w, h: v.h, cap: '' };
    }
    if (isAudio(f)) {
      if (f.size > data.MAX_MEDIA.music) throw new UserError(`${f.name} is too large (max ${MB(data.MAX_MEDIA.music)}).`);
      return { k: 'a', file: f.type ? f : new File([f], f.name, { type: 'audio/mpeg' }), dur: await audioDuration(f), thumb: '', cap: '' };
    }
    throw new UserError(`${f.name}: choose photos, videos or music.`);
  }
  const tilesBox = h('div', { class: 'c-tiles-wrap' });
  async function addItems(files) {
    const list = listOf();
    tilesBox.classList.add('loading');
    for (const f of [...files]) {
      if (list.length >= MAX_ITEMS) { toast(`Up to ${MAX_ITEMS} in one post`); break; }
      try {
        const it = await itemOf(f);
        if (it.file && newMediaSize() + it.file.size > MAX_FILE) throw new UserError(`Videos and music together can be up to ${MB(MAX_FILE)}.`);
        list.push(it); mark();
      } catch (ex) { toast(ex.message); }
      paintTiles();
    }
    tilesBox.classList.remove('loading');
  }
  function dropZone(el, onFiles) {
    ['dragenter', 'dragover'].forEach((t) => el.addEventListener(t, (e) => { e.preventDefault(); el.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((t) => el.addEventListener(t, (e) => { e.preventDefault(); el.classList.remove('over'); }));
    el.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files, e); });
  }
  function paintTiles() {
    const list = listOf();
    const accept = type === 'photo' ? 'image/*' : 'image/*,video/*,audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac';
    const input = h('input', { type: 'file', class: 'sr', accept, multiple: true });
    input.addEventListener('change', () => { if (input.files.length) addItems(input.files); input.value = ''; });
    const what = type === 'photo' ? 'photos' : 'files';
    if (!list.length) { // 비어 있으면 영상 칸처럼 큰 칸 하나
      const big = h('div', { class: 'c-media big', tabindex: '0', role: 'button', 'aria-label': `Add ${what}`,
        onClick: () => input.click(), onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      h('div', { class: 'c-add' }, icon(type === 'photo' ? 'photo' : 'files'), h('span', {}, `Add ${what}`),
        h('small', {}, type === 'photo' ? `Up to ${MAX_ITEMS} photos` : `Photos, videos and music · up to ${MAX_ITEMS}`)));
      dropZone(big, (files) => addItems(files));
      return tilesBox.replaceChildren(input, big);
    }
    const tiles = list.map((it, i) => {
      const src = safeImg(it.thumb);
      const cap = h('input', { type: 'text', class: 'c-itemcap', maxlength: 500, placeholder: 'Caption', value: it.cap || '', 'aria-label': `Caption ${i + 1}` });
      cap.addEventListener('input', () => { it.cap = cap.value; });
      const move = (d) => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; mark(); paintTiles(); };
      return h('figure', { class: 'c-tile' },
        h('div', { class: `c-slot filled k-${it.k}` },
          src ? h('img', { src, alt: '' }) : h('div', { class: 'c-tile-audio' }, icon('music'), h('small', {}, it.file?.name || it.meta?.name || 'Music')),
          it.k !== 'p' && h('span', { class: 'c-kind' }, icon(it.k === 'v' ? 'video' : 'music'), fmtDur(it.dur || it.meta?.dur)),
          i === 0 && list.length > 1 && h('span', { class: 'c-cover' }, 'Cover'),
          list.length > 1 && h('div', { class: 'c-order' },
            i > 0 && h('button', { type: 'button', 'aria-label': 'Move earlier', onClick: () => move(-1) }, '‹'),
            i < list.length - 1 && h('button', { type: 'button', 'aria-label': 'Move later', onClick: () => move(1) }, '›')),
          h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove', onClick: () => { list.splice(i, 1); mark(); paintTiles(); } }, '✕')),
        capMode === 'each' && cap);
    });
    if (list.length < MAX_ITEMS) {
      const add = h('figure', { class: 'c-tile' }, h('div', { class: 'c-slot' },
        h('button', { type: 'button', class: 'c-add', onClick: () => input.click() }, icon('plus'), h('span', {}, 'Add more'))));
      dropZone(add, (files) => addItems(files));
      tiles.push(add);
    }
    tilesBox.replaceChildren(input, h('div', { class: 'c-tiles' }, tiles));
  }

  /* ----- Post: 파일 하나(아무 형식). 사진이면 사진으로, 그 밖은 파일 조각으로 ----- */
  const postPhotos = entry?.type === 'post' && !entry.media
    ? entry.thumbs.map((t, i) => ({ photo: entry.photos?.[i] || t, thumb: t, w: entry.w, h: entry.h })) : [];
  let postFile = null; // { file, dur, poster, w, h }
  let postMedia = entry?.type === 'post' ? entry.media : null; // 저장된 파일
  let postChanged = false;
  const fileBox = h('div', { class: 'c-file-wrap' });
  async function pickPostFile(f) {
    if (!f) return;
    err.textContent = '';
    if (f.size > MAX_FILE) { err.textContent = `This file is too large (max ${MB(MAX_FILE)}).`; return; }
    fileBox.classList.add('loading');
    try {
      let photo = null;
      if (f.type.startsWith('image/') && !/svg|gif/.test(f.type)) photo = await compressPhoto(f).catch(() => null);
      if (photo) { postPhotos.splice(0, postPhotos.length, photo); postFile = null; } else {
        const pf = { file: f, dur: 0, poster: null, w: 0, h: 0 };
        if (f.type.startsWith('video/')) {
          try { const v = await videoPoster(f); Object.assign(pf, { poster: v.poster, w: v.w, h: v.h, dur: v.dur }); } catch { /* 그냥 파일로 */ }
        } else if (isAudio(f)) pf.dur = await audioDuration(f);
        postFile = pf; postPhotos.length = 0;
      }
      postMedia = null; postChanged = true;
    } catch (ex) { err.textContent = ex.message; }
    fileBox.classList.remove('loading');
    paintFile();
  }
  function paintFile() {
    const input = h('input', { type: 'file', class: 'sr' });
    input.addEventListener('change', () => pickPostFile(input.files[0]));
    const clear = h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove file', onClick: (e) => {
      e.stopPropagation(); postPhotos.length = 0; postFile = null; postMedia = null; postChanged = true; paintFile();
    } }, '✕');
    let main;
    if (postPhotos.length) {
      main = h('div', { class: `c-postpics n-${postPhotos.length}` }, postPhotos.map((p, i) => h('div', { class: 'c-slot filled' },
        h('img', { src: safeImg(p.thumb) || '', alt: '', onClick: () => input.click() }),
        h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove photo', onClick: () => { postPhotos.splice(i, 1); postChanged = true; paintFile(); } }, '✕'))));
    } else if (postFile || postMedia) {
      const name = postFile ? postFile.file.name : (postMedia.name || 'Attached file');
      const size = postFile ? postFile.file.size : postMedia.size;
      const poster = postFile ? safeImg(postFile.poster) : (entry?.media && safeImg(entry.thumbs[0]));
      main = h('div', { class: 'c-media c-filecard has', tabindex: '0', role: 'button', 'aria-label': 'Replace file', onClick: () => input.click() },
        poster ? h('img', { src: poster, alt: '' }) : null,
        h('div', { class: 'c-fileinfo' }, icon('file'), h('b', {}, name), h('small', {}, `${MB(size)} · Click to replace`)),
        clear);
    } else {
      main = h('div', { class: 'c-media c-fileadd', tabindex: '0', role: 'button', 'aria-label': 'Add file',
        onClick: () => input.click(), onKeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      h('div', { class: 'c-add' }, icon('file'), h('span', {}, 'Add file'), h('small', {}, `Any file, up to ${MB(MAX_FILE)}`)));
    }
    fileBox.replaceChildren(input, main);
  }
  dropZone(fileBox, (files) => pickPostFile(files[0]));

  /* ----- 영상 / 음악 칸 ----- */
  const media = { file: null, url: null, dur: entry?.media?.dur || 0 };
  let cover = entry?.type === 'video' || entry?.type === 'music' ? (entry.thumbs[0] || null) : null; // 영상 포스터·음악 커버
  let coverChanged = false;
  let vw = entry?.w || 0; let vh = entry?.h || 0;
  const mediaBox = h('div', { class: 'c-media-wrap' });
  async function pickMedia(f) {
    if (!f) return;
    err.textContent = '';
    const ok = type === 'video' ? OK_VIDEO.test(f.type) : isAudio(f);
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
      media.kind = type;
      media.url = URL.createObjectURL(f);
      if (!title.value) title.value = f.name.replace(/\.[^.]+$/, '').slice(0, 100);
    } catch (ex) { err.textContent = ex.message; }
    mediaBox.classList.remove('loading');
    paintMedia();
  }
  function paintMedia() {
    if (media.kind && media.kind !== type) { // Video ↔ Music 을 바꾸면 고른 파일은 버린다
      if (media.url) URL.revokeObjectURL(media.url);
      Object.assign(media, { file: null, url: null, kind: null, dur: 0 });
      if (!editing) { cover = null; coverChanged = false; }
    }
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
    mediaBox.replaceChildren(input, main);
  }
  dropZone(mediaBox, (files, e) => { if (!e.target.closest('.c-coverslot')) pickMedia(files[0]); });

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
      if (!row.pic && rows.filter((r) => r.pic).length >= MAX_ARTICLE_PHOTOS) { toast(`Up to ${MAX_ARTICLE_PHOTOS} photos in one article`); return; }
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
    if (type === 'article') {
      if (!articleTitle.value && title.value) articleTitle.value = title.value;
      fields.replaceChildren(articleTitle, toolbar.el, rowsWrap, addBtn);
      return;
    }
    title.placeholder = { mixed: 'Title (optional)', post: 'Title (optional)', photo: 'Title', video: 'Title of your video', music: 'Track title' }[type];
    capText.placeholder = type === 'music' ? 'Tell us about this track' : 'Write a caption';
    body.placeholder = 'Write your thoughts';
    if (type === 'post') { paintFile(); fields.replaceChildren(title, fileBox, body); return; }
    if (type === 'photo' || type === 'mixed') { paintTiles(); fields.replaceChildren(title, tilesBox, capBlock()); return; }
    paintMedia();
    fields.replaceChildren(title, mediaBox, h('div', { class: 'c-capwrap' }, capText));
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    err.textContent = '';
    try {
      const t = (type === 'article' ? articleTitle : title).value.trim();
      if (!t && !['post', 'mixed'].includes(type)) throw new UserError('Please add a title.');
      const out = { type, title: t, body: '', onProgress };
      const capsOf = (list) => {
        if (capMode !== 'each') return { body: capText.value.trim(), caps: editing && entry.caps ? null : undefined };
        const caps = list.map((it) => String(it.cap || '').trim().slice(0, 500));
        return { body: caps.filter(Boolean).join('\n').slice(0, 5000), caps };
      };
      if (type === 'post') {
        const b = body.value.trim();
        if (!t && !b && !postPhotos.length && !postFile && !postMedia) throw new UserError('Write something or add a file.');
        out.body = b;
        if (!editing || postChanged) {
          out.photos = postPhotos;
          if (postPhotos[0]) { out.w = postPhotos[0].w; out.h = postPhotos[0].h; }
          if (postFile) {
            out.media = { file: postFile.file, dur: postFile.dur };
            out.cover = postFile.poster || null;
            if (postFile.w) { out.w = postFile.w; out.h = postFile.h; }
          } else if (editing && !postMedia && entry.media) out.media = false;
        } else out.photos = null;
      } else if (type === 'photo') {
        if (!photoItems.length) throw new UserError('Add at least one photo.');
        Object.assign(out, capsOf(photoItems), { photos: changedPhotos || !editing ? photoItems : null, w: photoItems[0].w, h: photoItems[0].h });
      } else if (type === 'mixed') {
        if (!mixedItems.length) throw new UserError('Add at least one photo, video or song.');
        Object.assign(out, capsOf(mixedItems));
        if (!editing || changedItems) out.items = mixedItems;
        const first = mixedItems.find((it) => it.w && it.h);
        if (first) { out.w = first.w; out.h = first.h; }
      } else if (type === 'video' || type === 'music') {
        if (!media.file && !(editing && entry.media)) throw new UserError(type === 'video' ? 'Choose a video first.' : 'Choose a music file first.');
        Object.assign(out, { body: capText.value.trim(), media: media.file ? { file: media.file, dur: media.dur } : null });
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
      if (out.media || (out.items || []).some((it) => it.file)) { progress.hidden = false; onProgress(0); }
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

  const dirty = () => title.value || body.value || capText.value || articleTitle.value || photoItems.length || mixedItems.length || postPhotos.length || postFile || media.file || rows.some((r) => r.pic || r.editor.textContent.trim());
  const warn = (e) => { if (!busy && dirty()) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  return () => {
    window.removeEventListener('beforeunload', warn);
    toolbar.destroy();
    if (media.url) URL.revokeObjectURL(media.url);
  };
}
