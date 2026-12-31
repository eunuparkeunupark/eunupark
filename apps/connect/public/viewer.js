// 사진 크게 보기: 누른 사진이 그 자리에서 커지고, 옆으로 밀어 넘기고(브라우저의 스크롤 물리 그대로), 아래로 끌어 닫으면 제자리로 돌아간다.
import { h, icon } from './ui.js';
import { safeImg } from './image.js';
import { calm, play, settle, project, speedometer } from './motion.js';

// 방금 누른 사진(열리는 자리). 키보드로 열었으면 없다
let press = null;
const FROM = '.e-photo, .film-pic, .bubble-file, .block-media';
document.addEventListener('pointerdown', (e) => { const el = e.target.closest?.(FROM) || e.target.closest?.('.card')?.querySelector('.film-pic'); press = el ? { el, at: Date.now() } : null; }, true);

/** 사진 img 가 el 자리에 있는 것처럼 보이는 모양. 잘려 보이던 사진(cover)은 같은 만큼 자른다 */
function lieOn(img, el) {
  const src = el.querySelector('img') || el; const s = src.getBoundingClientRect(); const t = img.getBoundingClientRect();
  if (!s.width || !t.width || s.bottom < 0 || s.top > innerHeight) return null;
  const cover = getComputedStyle(src).objectFit === 'cover';
  const k = Math[cover ? 'max' : 'min'](s.width / t.width, s.height / t.height);
  const cut = (a, b) => Math.max(0, (a - b / k) / 2);
  return { translate: `${s.left + s.width / 2 - t.left - t.width / 2}px ${s.top + s.height / 2 - t.top - t.height / 2}px`, scale: String(k),
    clipPath: cover ? `inset(${cut(t.height, s.height)}px ${cut(t.width, s.width)}px)` : 'inset(0px 0px)' };
}
const REST = { translate: '0px 0px', scale: '1', clipPath: 'inset(0px 0px)' };

/** list = [{ e: 글, f: 사진(data.filesOf) }]. link(e) 를 주면 캡션 옆에 그 글로 가는 버튼 */
export function openViewer(list, at, { data, openModal, closeModal, link }) {
  const n = list.length;
  let i = at; let goal = null; let width = 0; let landed = false;
  const from = press && Date.now() - press.at < 1500 ? press.el : null;
  const asked = new Set();
  const slides = list.map(() => h('div', { class: 'v-slide' }));
  const track = h('div', { class: 'v-track' }, slides);
  const counter = h('span', { class: 'viewer-count' });
  const caption = h('p', { class: 'viewer-cap' });
  const shape = (img) => { if (img.naturalWidth) img.style.setProperty('--ar', (img.naturalWidth / img.naturalHeight).toFixed(4)); };
  /** 앞뒤 한 장까지만 그리고, 원본은 보는 사진만 받는다(다 풀린 뒤에 바꿔 깜빡이지 않게) */
  const fill = (k) => {
    if (k < 0 || k >= n || slides[k].firstChild) return;
    const img = h('img', { src: safeImg(list[k].f.thumb) || '', alt: '', draggable: 'false' });
    img.addEventListener('load', () => shape(img)); slides[k].append(img);
  };
  const sharpen = (k) => {
    if (asked.has(k)) return;
    asked.add(k);
    data.getPhoto(list[k].e, list[k].f.i).then(async (src) => {
      if (!safeImg(src)) return;
      const big = new Image(); big.src = src; await big.decode().catch(() => {});
      slides[k].firstChild.src = src;
    }).catch((e) => console.warn(e));
  };
  const paint = () => {
    const cur = list[i];
    slides.forEach((s, k) => s.classList.toggle('on', k === i));
    counter.textContent = n > 1 ? `${i + 1} / ${n}` : '';
    caption.replaceChildren(cur.e.caps?.[cur.f.i] || '', link ? link(cur.e) : '');
    fill(i); fill(i - 1); fill(i + 1); sharpen(i);
  };
  const set = (k) => { if (k !== i) { i = k; paint(); } };
  const go = (k) => {
    const to = (k + n) % n;
    goal = to; set(to);
    track.scrollTo({ left: to * width, behavior: calm() || Math.abs(to * width - track.scrollLeft) > width * 1.5 ? 'instant' : 'smooth' });
  };
  track.addEventListener('scroll', () => {
    const w = track.getBoundingClientRect().width;
    if (!w || Math.abs(w - width) > 1 || (goal !== null && Math.abs(track.scrollLeft - goal * w) > 2)) return;
    goal = null; set(Math.min(n - 1, Math.max(0, Math.round(track.scrollLeft / w))));
  }, { passive: true });
  for (const t of ['pointerdown', 'wheel']) track.addEventListener(t, () => { goal = null; }, { passive: true });

  const ov = openModal(h('div', { class: 'viewer' }, track,
    n > 1 && h('button', { class: 'viewer-nav prev', type: 'button', 'aria-label': 'Previous', onClick: () => go(i - 1) }, icon('left')),
    n > 1 && h('button', { class: 'viewer-nav next', type: 'button', 'aria-label': 'Next', onClick: () => go(i + 1) }, icon('right')),
    counter,
    h('button', { class: 'viewer-close', type: 'button', 'aria-label': 'Close', onClick: closeModal }, icon('close')),
    caption), { cls: 'viewer-modal' });
  paint();
  const ro = new ResizeObserver(() => {
    width = track.getBoundingClientRect().width; goal = null;
    if (width) track.scrollTo({ left: i * width, behavior: 'instant' });
    if (landed || !width) return;
    landed = true;
    const img = slides[i].firstChild;
    img.decode().catch(() => {}).then(() => { shape(img); const f = from?.isConnected && lieOn(img, from); if (img.isConnected) play(img, f ? [f, REST] : [{ opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1 }], f ? 'spring' : 'snap'); });
  });
  ro.observe(track);
  track.addEventListener('click', (e) => { if (!e.target.closest('img')) closeModal(); });

  /* 아래(위)로 끌어 닫기: 사진이 손가락을 따라오고 뒤가 밝아진다. 옆으로 미는 것은 브라우저가 맡는다(touch-action: pan-x) */
  let drag = null;
  const place = (x, y) => { const k = Math.min(1, Math.abs(y) / 600); return { translate: `${x}px ${y}px`, scale: String(1 - k * 0.25) }; };
  const dim = (y) => ov.style.setProperty('--dim', String(Math.max(0, 1 - Math.abs(y) / 420)));
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || (visualViewport?.scale || 1) > 1.02) { drag = null; return; }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, sp: speedometer(), dy: 0, dx: 0 };
  });
  track.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    let dx = e.clientX - drag.x; let dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) < 10) return;
      if (Math.abs(dy) < Math.abs(dx) * 1.2) { drag = null; return; }
      drag.on = true; drag.x = e.clientX; drag.y = e.clientY; dx = 0; dy = 0; track.setPointerCapture(e.pointerId); ov.classList.add('dragging');
    }
    drag.dx = dx; drag.dy = dy; drag.sp.add(dy);
    Object.assign(slides[i].firstChild.style, place(dx, dy)); dim(dy);
  });
  const drop = () => {
    const d = drag; drag = null;
    if (!d?.on) return;
    ov.classList.remove('dragging');
    const img = slides[i].firstChild; const v = d.sp.v;
    if (Math.abs(d.dy + project(v)) > innerHeight * 0.3 && v * d.dy >= 0) { closeModal(); return; }
    settle(img, d.dy, 0, v, (y) => place(d.dy ? (d.dx * y) / d.dy : 0, y));
    Object.assign(img.style, { translate: '', scale: '' }); dim(0);
  };
  track.addEventListener('pointerup', drop); track.addEventListener('pointercancel', drop);

  const onKey = (e) => { if (e.key === 'ArrowLeft') go(i - 1); if (e.key === 'ArrowRight') go(i + 1); };
  document.addEventListener('keydown', onKey);
  /** 닫기(closeModal 이 부른다): 연 자리가 보이면 그리로, 아니면 작아지며 사라진다. 돌려주는 것 = 걸리는 ms */
  ov.leave = () => {
    document.removeEventListener('keydown', onKey); ro.disconnect(); ov.classList.remove('dragging');
    const img = slides[i].firstChild; ov.style.setProperty('--dim', '0');
    const now = { translate: img.style.translate || '0px 0px', scale: img.style.scale || '1', clipPath: 'inset(0px 0px)' };
    Object.assign(img.style, { translate: '', scale: '' });
    const to = i === at && from?.isConnected && lieOn(img, from);
    const a = play(img, to ? [now, to] : [{ ...now, opacity: 1 }, { ...now, scale: String(now.scale * 0.9), opacity: 0 }], 'sheet', { fill: 'forwards', ...(to ? {} : { duration: 200 }) });
    return a ? (to ? 320 : 180) : 0;
  };
}
