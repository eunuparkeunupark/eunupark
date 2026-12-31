// 사진 크게 보기: 누른 사진이 그 자리에서 커지고, 옆으로 밀어 넘기고(브라우저의 스크롤 물리 그대로), 아래로 끌어 닫으면 제자리로 돌아간다.
// 확대: 두 손가락 벌리기·두 번 두드리기, PC 는 휠·더블클릭·+/-/0. 확대한 동안은 한 손가락(마우스)으로 끌어서 둘러본다.
import { h, icon } from './ui.js';
import { safeImg } from './image.js';
import { calm, play, settle, project, rubber, speedometer } from './motion.js';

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
  const set = (k) => { if (k !== i) { reset(); i = k; paint(); } };
  const go = (k) => {
    const to = (k + n) % n;
    reset(); goal = to; set(to);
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
    width = track.getBoundingClientRect().width; goal = null; reset();
    if (width) track.scrollTo({ left: i * width, behavior: 'instant' });
    if (landed || !width) return;
    landed = true;
    const img = slides[i].firstChild;
    img.decode().catch(() => {}).then(() => { shape(img); const f = from?.isConnected && lieOn(img, from); if (img.isConnected) play(img, f ? [f, REST] : [{ opacity: 0, scale: 0.94 }, { opacity: 1, scale: 1 }], f ? 'spring' : 'snap'); });
  });
  ro.observe(track);
  track.addEventListener('click', (e) => { if (!e.target.closest('img') && Z.k === 1 && Date.now() - quiet > 350) closeModal(); });

  /* 확대. 사진은 제 가운데(C)를 기준으로 translate(x, y) scale(k): 화면의 점 = C + (x, y) + k × 사진 위의 점 */
  const TOP = 5; const TAP = 2.5;
  const Z = { k: 1, x: 0, y: 0 };
  let quiet = 0; // 확대·끌기를 마친 때: 바로 뒤에 오는 클릭으로 닫히지 않게
  const pic = () => slides[i].firstChild;
  const css = (z) => ({ translate: `${z.x}px ${z.y}px`, scale: String(z.k) });
  /** z 를 바로 그린다 */
  const put = (z) => { Object.assign(Z, z); Object.assign(pic().style, css(Z)); track.classList.toggle('zoomed', Z.k > 1); };
  function reset() { const img = slides[i]?.firstChild; Object.assign(Z, { k: 1, x: 0, y: 0 }); track.classList.remove('zoomed'); if (img) Object.assign(img.style, { translate: '', scale: '' }); }
  const middle = () => { const b = pic().getBoundingClientRect(); return { x: b.left + b.width / 2 - Z.x, y: b.top + b.height / 2 - Z.y }; };
  /** 배율이 k 일 때 사진이 화면 밖으로 비지 않는 자리 */
  const inside = ({ k, x, y }) => {
    const c = middle(); const img = pic(); const axis = (v, size, mid, view) => { const half = (size * k) / 2; return half * 2 <= view ? (view / 2 - mid) * Math.min(1, k - 1) : Math.min(half - mid, Math.max(view - mid - half, v)); };
    return k <= 1 ? { k: 1, x: 0, y: 0 } : { k, x: axis(x, img.offsetWidth, c.x, innerWidth), y: axis(y, img.offsetHeight, c.y, innerHeight) };
  };
  /** 화면의 점 at 이 가리키던 자리가 to 에 오도록 배율을 k 로 */
  const zoomed = (k, at, to = at, z = Z, c = middle()) => ({ k, x: to.x - c.x - (k * (at.x - c.x - z.x)) / z.k, y: to.y - c.y - (k * (at.y - c.y - z.y)) / z.k });
  /** 움직이는 중이면 지금 보이는 그 자리에서 붙잡는다 */
  const hold = () => {
    const img = pic(); const run = img.getAnimations(); if (!run.length) return;
    const c = getComputedStyle(img); const [x = 0, y = 0] = c.translate === 'none' ? [] : c.translate.split(' ').map(parseFloat); const k = c.scale === 'none' ? 1 : parseFloat(c.scale);
    run.forEach((a) => a.cancel()); put({ k, x, y });
  };
  const glide = (z, how = 'spring') => { hold(); const from = css(Z); if (z.k === 1) reset(); else put(z); play(pic(), [from, css(z)], how); };
  const toggle = (p) => { quiet = Date.now(); glide(Z.k > 1 ? { k: 1, x: 0, y: 0 } : inside(zoomed(TAP, p))); };
  const step = (f, p = { x: innerWidth / 2, y: innerHeight / 2 }) => inside(zoomed(Math.min(TOP, Math.max(1, Z.k * f)), p));

  const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
  let pinch = null; let pan = null; let tap = null;
  /** 한 손가락(마우스)으로 둘러보기: 끝을 넘으면 뻑뻑하고, 놓으면 조금 더 미끄러진다 */
  const panFrom = (x, y) => { hold(); pan = { x, y, z: { ...Z }, vx: speedometer(), vy: speedometer(), moved: false }; };
  const panTo = (x, y) => {
    const dx = x - pan.x; const dy = y - pan.y; if (Math.hypot(dx, dy) > 6) pan.moved = true;
    const want = { k: Z.k, x: pan.z.x + dx, y: pan.z.y + dy }; const ok = inside(want); const soft = (a, b, size) => b + Math.sign(a - b) * rubber(Math.abs(a - b), size);
    pan.vx.add(dx); pan.vy.add(dy); put({ k: Z.k, x: soft(want.x, ok.x, innerWidth), y: soft(want.y, ok.y, innerHeight) });
  };
  /** 손을 다 뗐다: 끌던 빠르기로 조금 더 가고, 너무 크거나 빈 자리가 보이면 제자리로 */
  const panEnd = () => {
    const p = pan; pan = null; if (!p) return;
    if (p.moved) quiet = Date.now();
    const c = middle(); const z = Z.k > TOP ? zoomed(TOP, { x: innerWidth / 2, y: innerHeight / 2 }, undefined, Z, c) : { ...Z };
    const to = inside({ k: z.k, x: z.x + (p.moved ? project(p.vx.v) * 0.4 : 0), y: z.y + (p.moved ? project(p.vy.v) * 0.4 : 0) });
    if (to.k !== Z.k || Math.hypot(to.x - Z.x, to.y - Z.y) > 0.5) glide(to, p.moved ? 'sheet' : 'spring');
  };

  track.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      if (e.cancelable) e.preventDefault();
      if (drag?.on) { ov.classList.remove('dragging'); dim(0); reset(); }
      drag = null; pan = null; tap = null; hold();
      pinch = { d: gap(e.touches), at: mid(e.touches), z: { ...Z }, c: middle() };
      return;
    }
    if (e.touches.length > 2) return;
    const t = e.touches[0]; const again = tap?.up && Date.now() - tap.up < 300 && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) < 40;
    tap = { x: t.clientX, y: t.clientY, on: !!e.target.closest('img'), again };
    if (Z.k > 1) { if (e.cancelable) e.preventDefault(); panFrom(t.clientX, t.clientY); }
  }, { passive: false });
  track.addEventListener('touchmove', (e) => {
    if (pinch && e.touches.length === 2) {
      if (e.cancelable) e.preventDefault();
      const raw = pinch.z.k * (gap(e.touches) / pinch.d); const k = raw > TOP ? TOP + rubber(raw - TOP, 2) : raw < 1 ? 1 - rubber(1 - raw, 1) : raw;
      put(zoomed(k, pinch.at, mid(e.touches), pinch.z, pinch.c)); return;
    }
    if (drag?.on && e.cancelable) e.preventDefault(); // 끌어 닫는 동안 브라우저의 스크롤 관성이 남으면 닫은 뒤 첫 누름이 먹힌다
    const t = e.touches[0];
    if (tap && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 10) tap = null;
    if (pan) { if (e.cancelable) e.preventDefault(); panTo(t.clientX, t.clientY); }
  }, { passive: false });
  const lift = (e) => {
    if (pinch) {
      if (e.touches.length > 1) return;
      const p = pinch; pinch = null; quiet = Date.now();
      if (Z.k < 0.75 && p.z.k === 1) { closeModal(); return; } // 오므리면 닫힌다
      if (Z.k < 1.05) { glide({ k: 1, x: 0, y: 0 }); return; }
      const t = e.touches[0]; panFrom(t?.clientX, t?.clientY); // 한 손가락이 남았으면 그대로 이어서 끈다
      if (!t) panEnd();
      return;
    }
    if (tap?.again && tap.on && e.type === 'touchend') { const p = tap; tap = null; pan = null; if (e.cancelable) e.preventDefault(); toggle(p); return; }
    if (tap) tap.up = Date.now();
    panEnd();
  };
  track.addEventListener('touchend', lift, { passive: false }); track.addEventListener('touchcancel', lift);
  track.addEventListener('gesturestart', (e) => e.preventDefault()); // 아이폰: 페이지째 확대되지 않게
  // PC: 휠은 마우스 자리로 확대(옆으로 미는 트랙패드는 넘기기 그대로), 더블클릭, 끌어서 둘러보기
  track.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && Math.abs(e.deltaX) >= Math.abs(e.deltaY)) { if (Z.k > 1) e.preventDefault(); return; }
    e.preventDefault(); hold();
    const z = step(Math.exp(-Math.max(-60, Math.min(60, e.deltaMode ? e.deltaY * 30 : e.deltaY)) * (e.ctrlKey ? 0.012 : 0.004)), { x: e.clientX, y: e.clientY });
    if (z.k < 1.01) reset(); else put(z);
  }, { passive: false });
  let byMouse = false;
  track.addEventListener('dblclick', (e) => { if (byMouse && (Z.k > 1 || e.target.closest('img'))) toggle({ x: e.clientX, y: e.clientY }); });
  track.addEventListener('pointerdown', (e) => {
    byMouse = e.pointerType === 'mouse';
    if (!byMouse || e.button || Z.k === 1) return;
    e.preventDefault(); track.setPointerCapture(e.pointerId); panFrom(e.clientX, e.clientY); track.classList.add('grabbing');
  });
  track.addEventListener('pointermove', (e) => { if (byMouse && pan) panTo(e.clientX, e.clientY); });
  for (const t of ['pointerup', 'pointercancel']) track.addEventListener(t, () => { if (byMouse) { track.classList.remove('grabbing'); panEnd(); } });

  /* 아래(위)로 끌어 닫기: 사진이 손가락을 따라오고 뒤가 밝아진다. 옆으로 미는 것은 브라우저가 맡는다(touch-action: pan-x) */
  let drag = null;
  const place = (x, y) => { const k = Math.min(1, Math.abs(y) / 600); return { translate: `${x}px ${y}px`, scale: String(1 - k * 0.25) }; };
  const dim = (y) => ov.style.setProperty('--dim', String(Math.max(0, 1 - Math.abs(y) / 420)));
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || !e.isPrimary || Z.k > 1 || pinch || (visualViewport?.scale || 1) > 1.02) { drag = null; return; }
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

  const onKey = (e) => { if (e.key === 'ArrowLeft') go(i - 1); if (e.key === 'ArrowRight') go(i + 1);
    if (e.key === '+' || e.key === '=') glide(step(1.5)); if (e.key === '-') glide(step(1 / 1.5)); if (e.key === '0') glide({ k: 1, x: 0, y: 0 }); };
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
