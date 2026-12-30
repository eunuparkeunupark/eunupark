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
  return h('button', { type: 'button', class: 'st-edit', 'aria-label': label, title: label, onClick: () => open(it, tool, { load, max, done }) }, icon('edit'));
}
function open(it, tool, { load, max, done }) {
  const win = window.open(`${ORIGIN}/${tool[0]}/?connect`, '_blank');
  if (!win) { toast('Allow pop-ups to edit in EP Studio.'); return; }
  const say = (m) => win.postMessage({ ep: 'connect', ...m }, ORIGIN);
  const file = fileOf(it, load); file.catch(() => {});
  const stop = () => { removeEventListener('message', on); clearInterval(t); };
  const t = setInterval(() => { if (win.closed) stop(); }, 3000);
  async function on(e) {
    if (e.source !== win || e.origin !== ORIGIN || e.data?.ep !== 'studio') return;
    if (e.data.t === 'ready') { // 로그인하고 돌아왔거나 새로고침하면 다시 온다
      try { say({ t: 'file', file: await file, max: max() }); } catch (ex) { console.warn('studio', ex); toast('Couldn’t open this file.'); }
    } else if (e.data.t === 'done' && e.data.file instanceof File) {
      try {
        const next = await readItem(e.data.file, max());
        if (next.k !== it.k) throw new Error('Connect couldn’t read this file.');
        if (done(next) === false) throw new Error('This item is no longer in Connect. Use Export to save it.');
        stop(); say({ t: 'got' }); toast('Updated from EP Studio');
      } catch (ex) { say({ t: 'no', msg: ex.message }); }
    }
  }
  addEventListener('message', on);
}
