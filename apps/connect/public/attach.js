// 고른 파일 하나 → 올릴 항목(글쓰기 composer.js 와 채팅 chat.js 가 같이 쓴다): { k:'p'|'v'|'a'|'f', photo, thumb, w, h, file, dur, src(사진 원본, 스튜디오에서 고칠 때) }
import { compressPhoto, videoPoster, audioDuration } from './image.js';
import { fmtSize } from './ui.js';

const OK_VIDEO = /^video\/(mp4|webm|quicktime)$/;
const OK_AUDIO = /^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg|webm|flac|x-flac)$/;
const isAudio = (f) => OK_AUDIO.test(f.type) || /\.(mp3|m4a|wav|ogg|flac|aac)$/i.test(f.name);
export const KIND_ICON = { p: 'photo', v: 'video', a: 'music', f: 'file' };

/** max = 파일 하나의 한도, used = 한 글에 이미 담긴 바이트(채팅은 파일마다 따로라 0). 못 올리면 화면에 보일 말로 throw */
export async function readItem(f, max, used = 0) {
  if (!f.size) throw new Error(`${f.name} is empty.`);
  if (f.type.startsWith('image/')) {
    try { return { k: 'p', ...(await compressPhoto(f)), src: f }; } catch { /* 못 여는 그림은 그냥 파일로 */ }
  }
  if (used + f.size > max) throw new Error(f.size > max ? `${f.name} is too large (max ${fmtSize(max)}).` : `Files in one post can be up to ${fmtSize(max)} together.`);
  if (OK_VIDEO.test(f.type)) {
    try { const v = await videoPoster(f); return { k: 'v', file: f, dur: v.dur, thumb: v.poster, w: v.w, h: v.h }; } catch { /* 이 브라우저가 못 여는 영상도 파일로 */ }
  }
  if (isAudio(f)) return { k: 'a', file: f.type ? f : new File([f], f.name, { type: 'audio/mpeg' }), dur: await audioDuration(f) };
  return { k: 'f', file: f };
}
