// 사진·영상·음악을 EP Studio(Photo·Video·Music)에서 고쳐 오기. 받는 쪽은 apps/studio/studio-link.js.
// 새 탭으로 열고 파일은 postMessage 로 주고받는다(서버에 안 올림). 온 파일도 고른 파일과 같이 readItem 을 거친다.
import { h, icon, toast } from './ui.js';
import { readItem } from './attach.js';

const ORIGIN = 'https://studio.eunupark.com';
const TOOL = { p: ['photo', 'Photo'], v: ['video', 'Video'], a: ['music', 'Music'] };
const extOf = (type) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/ogg': 'ogg' })[type] || (type.startsWith('audio/') ? 'm4a' : 'bin');

/** 항목 → 스튜디오로 보낼 파일. 방금 고른 사진은 줄이기 전 원본(src) */
async function fileOf(it, load) {
  if (it.file || it.src) return it.file || it.src;
  const b = await (await fetch(it.k === 'p' ? it.photo : await load(it))).blob();
  return new File([b], it.meta?.name || `${TOOL[it.k][1]}.${extOf(b.type)}`, { type: b.type });
}
/**
 * 사진·영상·음악 칸의 '고치기' 버튼. o: load(it) = 저장된 파일의 blob 주소, max() = 돌려받을 수 있는 크기, done(새 항목) = 칸 바꾸기(false 면 칸이 이미 없음)
 */
export function studioBtn(it, { load, max, done }) {
  const tool = TOOL[it.k];
  if (!tool) return null;
  const label = `Edit in EP Studio ${tool[1]}`;
  return h('button', { type: 'button', class: 'st-edit', 'aria-label': label, title: label, onClick: () => link(tool[0], {
    pack: async () => ({ t: 'file', file: await fileOf(it, load), max: max() }),
    take: async ({ file }) => {
      if (!(file instanceof File)) return false;
      const next = await readItem(file, max());
      if (next.k !== it.k) throw new Error('Connect couldn’t read this file.');
      if (done(next) === false) throw new Error('This item is no longer in Connect. Use Export to save it.');
      toast('Updated from EP Studio');
      return true;
    },
  }) }, icon('edit'));
}

/** 한 글의 사진을 모두 EP Studio Photo 에서 한꺼번에. list = 사진 항목들, done([[항목, 새 항목], …]) = 바꾼 수(글을 이미 떠났으면 0). 고친 사진만 돌아온다 */
export function studioAll(list, { max, done }) {
  link('photo', {
    pack: async () => ({ t: 'files', files: await Promise.all(list.map(async (it, i) => ({ id: String(i), file: await fileOf(it) }))), max }),
    take: async ({ files }) => {
      if (!Array.isArray(files) || !files.length || files.length > list.length) return false;
      const pairs = new Map();
      for (const f of files) {
        const it = /^\d{1,2}$/.test(f?.id) && list[+f.id];
        if (!it || pairs.has(it) || !(f.file instanceof File)) throw new Error('Connect couldn’t read these photos.');
        const next = await readItem(f.file, max);
        if (next.k !== 'p') throw new Error('Connect couldn’t read these photos.');
        pairs.set(it, next);
      }
      const n = done([...pairs]);
      if (!n) throw new Error('These photos are no longer in Connect. Use Export to save them.');
      toast(n > 1 ? `${n} photos updated from EP Studio` : 'Photo updated from EP Studio');
      return true;
    },
  });
}

/** 도구를 새 탭으로 열고 기다린다. pack() = 보낼 것, take(온 것) = 받았으면 true, 모르는 것이면 false, 못 받으면 화면에 보일 말로 throw */
function link(tool, { pack, take }) {
  const win = window.open(`${ORIGIN}/${tool}/?connect`, '_blank');
  if (!win) { toast('Allow pop-ups to edit in EP Studio.'); return; }
  const say = (m) => win.postMessage({ ep: 'connect', ...m }, ORIGIN);
  const first = pack(); first.catch(() => {});
  const stop = () => { removeEventListener('message', on); clearInterval(t); };
  const t = setInterval(() => { if (win.closed) stop(); }, 3000);
  async function on(e) {
    if (e.source !== win || e.origin !== ORIGIN || e.data?.ep !== 'studio') return;
    if (e.data.t === 'ready') { // 로그인하고 돌아왔거나 새로고침하면 다시 온다
      try { say(await first); } catch (ex) { console.warn('studio', ex); toast('Couldn’t open this in EP Studio.'); }
    } else if (e.data.t === 'done') {
      try { if (await take(e.data)) { stop(); say({ t: 'got' }); } } catch (ex) { say({ t: 'no', msg: ex.message }); }
    }
  }
  addEventListener('message', on);
}
