// 옛 Article(옛 Connect 작성기: 서식 도구 막대 · 사진+글 줄) 고치기. 새로 쓰지는 않고 예전 글을 고칠 때만 composer.js 가 연다.
import { h, icon, toast } from './ui.js';
import { compressPhoto, safeImg } from './image.js';
import { createToolbar, sanitizeHtml, plainText } from './richtext.js';

const MAX_PHOTOS = 6;

/** 고치기 칸. collect() 는 data.updateEntry 에 넘길 값(잘못되면 fail(문구) 을 던짐) */
export function articleFields(entry, fail) {
  const toolbar = createToolbar();
  const rows = [];
  const title = h('input', { type: 'text', class: 'title-big', maxlength: 100, placeholder: 'Show your best title', 'aria-label': 'Title', autocomplete: 'off', value: entry.title });
  function makeRow(side, init) {
    const row = { side, pic: init?.pic || null, editor: toolbar.makeEditor('Write your thoughts') };
    if (init?.html) row.editor.append(init.html);
    const input = h('input', { type: 'file', class: 'sr', accept: 'image/*' });
    const box = h('button', { type: 'button', class: 'mediabox', 'aria-label': 'Add photo', onClick: () => input.click() });
    const swap = h('button', { type: 'button', class: 'row-btn', 'aria-label': 'Move the photo to the other side', title: 'Switch side',
      onClick: () => { row.side = row.side === 'left' ? 'right' : 'left'; sync(); } });
    const del = h('button', { type: 'button', class: 'row-btn del', 'aria-label': 'Remove this row', title: 'Remove row', onClick: () => removeRow(row) }, icon('close'));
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
      if (!row.pic && rows.filter((r) => r.pic).length >= MAX_PHOTOS) { toast(`Up to ${MAX_PHOTOS} photos in one article`); return; }
      try { row.pic = await compressPhoto(f); row.paint(); } catch (ex) { toast(ex.message); }
    });
    sync(); row.paint();
    return row;
  }
  function removeRow(row) {
    if (rows.length === 1) { row.pic = null; row.paint(); row.editor.replaceChildren(); return; }
    rows.splice(rows.indexOf(row), 1);
    row.el.remove();
  }
  const wrap = h('div', { class: 'rows' });
  const add = h('button', { type: 'button', class: 'add-row', 'aria-label': 'Add another row', onClick: () => {
    const row = makeRow(rows.at(-1)?.side === 'left' ? 'right' : 'left');
    rows.push(row); wrap.append(row.el); row.editor.focus();
  } }, '+');
  entry.blocks.forEach((b) => {
    const i = Number.isInteger(b.photo) ? b.photo : -1;
    const pic = i >= 0 && entry.thumbs[i] ? { photo: entry.photos?.[i] || entry.thumbs[i], thumb: entry.thumbs[i] } : null;
    const html = document.createRange().createContextualFragment(sanitizeHtml(b.html));
    rows.push(makeRow(b.side === 'right' ? 'right' : 'left', { pic, html }));
  });
  if (!rows.length) rows.push(makeRow('left'));
  wrap.append(...rows.map((r) => r.el));

  return {
    els: [title, toolbar.el, wrap, add],
    collect() {
      const t = title.value.trim();
      if (!t) fail('Please add a title.');
      const blocks = []; const pics = [];
      for (const r of rows) {
        const html = sanitizeHtml(r.editor.innerHTML);
        if (!plainText(html).trim() && !r.pic) continue;
        if (html.length > 20000) fail('One of the text blocks is too long.');
        blocks.push({ side: r.side, html, photo: r.pic ? pics.push(r.pic) - 1 : null });
      }
      if (!blocks.length) fail('Add a photo or some text first.');
      if (blocks.reduce((n, b) => n + b.html.length, 0) > 200000) fail('This article is too long.');
      const text = rows.map((r) => r.editor.innerText.trim()).filter(Boolean).join('\n\n');
      return { title: t, body: text.slice(0, 5000), blocks, photos: pics, w: pics[0]?.w, h: pics[0]?.h };
    },
    destroy: () => toolbar.destroy(),
  };
}
