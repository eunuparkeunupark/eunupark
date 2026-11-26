// 일기 쓰기/수정 화면 (PDF p.6): Day N · 제목 · 기분 5단계 · 사진 3칸 · 본문
import { h, icon, moodFace, toast, seqLabel, fmtDate } from './ui.js';
import { compressPhoto, safeImg } from './image.js';

export function renderComposer({ app, me, entry, next, data, go, pageOf }) {
  const editing = !!entry;
  let mood = entry?.mood || 0;
  let changedPhotos = false;
  let busy = false;
  // 슬롯 3칸: { photo, thumb } | null
  const slots = [0, 1, 2].map((i) => (entry?.thumbs[i] ? { photo: entry.photos?.[i] || entry.thumbs[i], thumb: entry.thumbs[i] } : null));

  const title = h('input', { class: 'c-title', placeholder: 'Title of your day', maxlength: 100, value: entry?.title || '', 'aria-label': 'Title' });
  const body = h('textarea', { class: 'c-body', placeholder: 'Write your thoughts', maxlength: 5000, 'aria-label': 'Write your thoughts' }, entry?.body || '');
  const err = h('p', { class: 'form-error' });

  const moods = h('div', { class: 'c-moods', role: 'radiogroup', 'aria-label': 'Mood' });
  const paintMoods = () => moods.replaceChildren(...[1, 2, 3, 4, 5].map((m) => h('button', {
    type: 'button', role: 'radio', class: 'c-mood', 'aria-checked': String(m === mood), 'aria-label': `Mood ${m} of 5`,
    onClick: () => { mood = m; paintMoods(); },
  }, moodFace(m, m === mood))));
  paintMoods();

  const slotBox = h('div', { class: 'c-slots' });
  const paintSlots = () => slotBox.replaceChildren(...slots.map((s, i) => {
    const file = h('input', { type: 'file', accept: 'image/*', class: 'sr' });
    file.addEventListener('change', async () => {
      const f = file.files[0];
      if (!f) return;
      slot.classList.add('loading');
      try {
        slots[i] = await compressPhoto(f);
        changedPhotos = true;
      } catch (ex) { toast(ex.message); }
      paintSlots();
    });
    const src = s && safeImg(s.thumb);
    const slot = h('div', { class: `c-slot${src ? ' filled' : ''}` },
      file,
      src
        ? [h('img', { src, alt: '' }),
          h('button', { type: 'button', class: 'c-remove', 'aria-label': 'Remove photo', onClick: () => { slots[i] = null; changedPhotos = true; paintSlots(); } }, '✕')]
        : h('button', { type: 'button', class: 'c-add', onClick: () => file.click() }, icon('photo'), h('span', {}, 'Add photo')));
    if (src) slot.addEventListener('click', (e) => { if (e.target.tagName === 'IMG') file.click(); });
    return slot;
  }));
  paintSlots();

  const save = h('button', { class: 'btn', type: 'submit' }, editing ? 'Save' : 'Post');
  const form = h('form', {
    class: 'composer',
    onSubmit: async (e) => {
      e.preventDefault();
      if (busy) return;
      err.textContent = '';
      const t = title.value.trim();
      if (!t) { err.textContent = 'Give your day a title.'; title.focus(); return; }
      if (!mood) { err.textContent = 'How was your day? Pick a face.'; return; }
      busy = true; save.disabled = true; save.textContent = 'Saving…';
      const photos = slots.filter(Boolean);
      try {
        if (editing) {
          await data.updateEntry(entry, { title: t, mood, body: body.value.trim(), photos: changedPhotos ? photos : null });
          toast('Saved');
          go(`#/e/${entry.id}`);
        } else {
          const r = await data.createEntry({ title: t, mood, body: body.value.trim(), photos });
          toast(`${seqLabel(r)} saved`);
          go(`#/e/${r.id}`);
        }
      } catch (ex) {
        err.textContent = ex.code === 'permission-denied' ? 'Could not save (permission denied). Please reload and try again.' : ex.message;
        busy = false; save.disabled = false; save.textContent = editing ? 'Save' : 'Post';
      }
    },
  },
  h('div', { class: 'c-day e-day' }, h('b', {}, seqLabel(editing ? entry : next)), h('span', { class: 'e-date' }, fmtDate((editing ? entry : next).date))),
  h('div', { class: 'c-top' }, title, moods),
  slotBox,
  body,
  err,
  h('div', { class: 'row' },
    h('button', { class: 'btn secondary', type: 'button', onClick: () => history.back() }, 'Cancel'),
    save));

  app.replaceChildren(h('div', { class: 'feed' },
    h('a', { class: 'back', href: `#/u/${me.username}` }, icon('back'), `Go back to ${pageOf(me)}`),
    form));
  if (!editing) title.focus();

  const warn = (e) => { if (!busy && (title.value || body.value || slots.some(Boolean))) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', warn);
  return () => window.removeEventListener('beforeunload', warn);
}
