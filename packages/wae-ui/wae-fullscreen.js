// WAE 공통 전체화면 버튼. 정본: packages/wae-ui/wae-fullscreen.js — scripts/sync-ui.sh 로 각 앱에 복사한다.
// 프로필 바로 왼쪽에 둔다. 전체화면을 못 쓰는 브라우저(아이폰 사파리)에서는 만들지 않는다.
import { t, onWaeLang } from './wae-lang.js';

const root = () => document.documentElement;
export const fsActive = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
export const fsSupported = () => typeof document !== 'undefined' && !!(root().requestFullscreen || root().webkitRequestFullscreen)
  && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? true);

export async function toggleFs() {
  const d = document, el = root();
  try {
    if (fsActive()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    else await (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  } catch (e) { console.warn('fullscreen', e); }
}

/** 전체화면이 켜지고 꺼질 때 cb(). 반환값을 부르면 해제. */
export function onFs(cb) {
  const evs = ['fullscreenchange', 'webkitfullscreenchange'];
  evs.forEach((e) => document.addEventListener(e, cb));
  return () => evs.forEach((e) => document.removeEventListener(e, cb));
}

const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
export const fsIcon = (on) => svg(on ? 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' : 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
export const fsLabel = (on) => t(on ? 'exitFullscreen' : 'fullscreen');

/** 버튼 { el, destroy } 를 만든다. 못 쓰는 브라우저면 null. */
export function createFsButton() {
  if (!fsSupported()) return null;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'w-icon-btn w-fs';
  const paint = () => { const on = fsActive(); b.innerHTML = fsIcon(on); b.title = fsLabel(on); b.setAttribute('aria-label', b.title); };
  paint();
  b.addEventListener('click', toggleFs);
  const offs = [onFs(paint), onWaeLang(paint)];
  return { el: b, destroy() { offs.forEach((f) => f()); b.remove(); } };
}
