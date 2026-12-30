// 칸을 끌어 순서 바꾸기(글쓰기·고치기의 파일 칸). 손가락은 꾹 눌러서, 마우스는 누른 채 바로 끈다.
// 끄는 동안에는 DOM 을 옮기지 않고 자리만 밀어 보여 준다(누르고 있는 칸을 떼면 터치가 끊긴다). 놓을 때 onMove(from, to) 한 번.
const HOLD = 280; // 꾹 누르는 시간(ms). 안드로이드의 길게 누르기 메뉴(약 500ms)보다 먼저
const SLOP = 10; // 그 전에 이만큼 움직이면 화면을 넘기는 손짓
const EDGE = 96; // 화면 위아래 끝에서 이만큼 안이면 저절로 넘어간다

// box 는 그대로 있고 안의 칸만 다시 그려진다. sel = 끌 수 있는 칸, ready() 가 거짓이면 못 끈다.
export function reorder(box, { sel, ready, onMove }) {
  let press = null; // 눌렀지만 아직 안 든 칸
  let drag = null;

  const tiles = () => [...box.querySelectorAll(sel)];
  const listen = (on) => {
    const f = on ? window.addEventListener : window.removeEventListener;
    f('pointermove', move); f('pointerup', up); f('pointercancel', cancel); f('blur', cancel); f('keydown', key, true);
  };

  function down(e) {
    if (press || drag) { if (drag) cancel(); return; } // 두 번째 손가락
    if (e.button || !ready() || e.target.closest('input, textarea')) return;
    const el = e.target.closest(sel);
    if (!el || tiles().length < 2) return;
    press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
    if (press.touch) press.timer = setTimeout(lift, HOLD);
    listen(true);
  }

  function lift() {
    const p = press; press = null;
    if (!p.el.isConnected || !ready()) { listen(false); return; }
    clearTimeout(p.timer);
    const els = tiles(), grid = p.el.parentElement, g = grid.getBoundingClientRect();
    const at = els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left - g.left, y: r.top - g.top, w: r.width, h: r.height }; });
    const from = els.indexOf(p.el);
    drag = { ...p, els, grid, wide: g.width, at, from, to: from, gx: p.x - g.left, gy: p.y - g.top, px: p.x, py: p.y, moved: false };
    grid.classList.add('sorting'); p.el.classList.add('drag');
    if (p.touch) navigator.vibrate?.(12);
    drag.raf = requestAnimationFrame(scroll); place();
  }

  function move(e) {
    if (press && e.pointerId === press.id) {
      const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (press.touch) { if (far > SLOP) end(); return; }
      if (far < 5) return;
      lift();
    }
    if (!drag || e.pointerId !== drag.id) return;
    drag.px = e.clientX; drag.py = e.clientY;
    if (Math.hypot(drag.px - drag.x, drag.py - drag.y) > 4) drag.moved = true;
    place();
  }

  // 끄는 칸은 손끝을 따라가고, 나머지는 놓을 자리를 비켜 준다
  function place() {
    const d = drag, g = d.grid.getBoundingClientRect(), a = d.at[d.from];
    if (Math.abs(g.width - d.wide) > 1) { end(); return; } // 끄는 중에 화면을 돌림
    const dx = d.px - g.left - d.gx, dy = d.py - g.top - d.gy;
    const cx = a.x + a.w / 2 + dx, cy = a.y + a.h / 2 + dy;
    let best = Infinity;
    d.at.forEach((s, i) => { const n = Math.hypot(s.x + s.w / 2 - cx, s.y + s.h / 2 - cy); if (n < best) { best = n; d.to = i; } });
    d.els.forEach((el, i) => {
      if (i === d.from) { el.style.transform = `translate(${dx}px, ${dy}px) scale(1.05)`; return; }
      const n = d.from < i && i <= d.to ? i - 1 : d.to <= i && i < d.from ? i + 1 : i;
      el.style.transform = n === i ? '' : `translate(${d.at[n].x - d.at[i].x}px, ${d.at[n].y - d.at[i].y}px)`;
    });
  }

  function scroll() {
    if (!drag) return;
    const over = drag.moved ? Math.min(0, drag.py - EDGE) || Math.max(0, drag.py - (innerHeight - EDGE)) : 0;
    if (over) { const y = scrollY; scrollBy({ top: Math.max(-1, Math.min(1, over / EDGE)) * 14, behavior: 'instant' }); if (scrollY !== y) place(); }
    if (drag) drag.raf = requestAnimationFrame(scroll);
  }

  function up(e) {
    if (e.pointerId !== (drag || press)?.id) return;
    const d = drag;
    if (!d) { end(); return; }
    const was = d.el.getBoundingClientRect();
    end();
    if (d.moved) { // 놓은 자리의 버튼(✕ 등)이 눌리지 않게
      const stop = (c) => { c.preventDefault(); c.stopPropagation(); };
      window.addEventListener('click', stop, true); setTimeout(() => window.removeEventListener('click', stop, true), 60);
    }
    if (d.to !== d.from) onMove(d.from, d.to);
    const el = tiles()[d.to]; if (!el) return;
    const now = el.getBoundingClientRect();
    el.animate?.([{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 160, easing: 'ease-out' });
  }

  function end() {
    if (press) clearTimeout(press.timer);
    if (drag) {
      cancelAnimationFrame(drag.raf);
      drag.grid.classList.remove('sorting'); drag.el.classList.remove('drag');
      drag.els.forEach((el) => { el.style.transform = ''; });
    }
    press = drag = null; listen(false);
  }
  function cancel(e) { if (e?.pointerId === undefined || e.pointerId === (drag || press)?.id) end(); }
  function key(e) { if (drag && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); } }

  box.addEventListener('pointerdown', down);
  box.addEventListener('touchmove', (e) => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false }); // 든 뒤에는 화면이 안 넘어가게
  box.addEventListener('contextmenu', (e) => { if ((drag || press)?.touch) e.preventDefault(); }); // 안드로이드 길게 누르기 메뉴
  box.addEventListener('dragstart', (e) => e.preventDefault());
  return { cancel: end };
}
