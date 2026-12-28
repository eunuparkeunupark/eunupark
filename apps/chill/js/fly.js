// 카드·돌·기물이 실제로 오가는 것처럼 보이게 하는 날아가기 애니메이션(Web Animations API).
// 화면 위 고정 층(#fly)에 복제본을 띄워 출발 자리(그 사람 캠 칸·더미)에서 도착 자리까지 옮긴 뒤 지운다.
let layer = null;
function host() {
  if (!layer) { layer = document.createElement('div'); layer.id = 'fly'; document.body.appendChild(layer); }
  return layer;
}
const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const mid = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

// html: 도착 자리 크기(to.width×to.height)로 그릴 카드. from·to: DOMRect.
// o: { delay, dur, s0(출발 크기 배율), s1, r0, r1(도는 각도), arc(위로 휘는 정도 px), vars(CSS 변수), hide(도착 요소: 끝날 때까지 숨김), done }
export function fly(html, from, to, o = {}) {
  if (!from || !to || !to.width) { o.done && o.done(); return; }
  if (reduce()) { o.done && o.done(); return; }
  const el = document.createElement('div');
  el.className = 'fly-card ' + (o.cls || '');
  el.innerHTML = html;
  Object.assign(el.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
  for (const k in o.vars || {}) el.style.setProperty(k, o.vars[k]);
  host().appendChild(el);
  const a = mid(from), b = mid(to), dx = a.x - b.x, dy = a.y - b.y;
  const s0 = o.s0 ?? 0.45, s1 = o.s1 ?? 1, r0 = o.r0 ?? 0, r1 = o.r1 ?? 0, arc = o.arc ?? 60;
  const hide = o.hide; if (hide) hide.style.visibility = 'hidden';
  const dur = o.dur ?? 520, delay = o.delay ?? 0;
  el.style.opacity = '0';
  const anim = el.animate([
    { transform: `translate(${dx}px,${dy}px) scale(${s0}) rotate(${r0}deg)`, opacity: 1, offset: 0 },
    { transform: `translate(${dx * 0.45}px,${dy * 0.45 - arc}px) scale(${(s0 + s1) / 2 + 0.12}) rotate(${(r0 + r1) / 2}deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(0,0) scale(${s1}) rotate(${r1}deg)`, opacity: 1, offset: 1 },
  ], { duration: dur, delay, easing: 'cubic-bezier(.3,.7,.35,1)', fill: 'both' });
  if (o.start) setTimeout(o.start, delay);
  const end = () => {
    el.remove();
    if (hide && hide.isConnected) {
      hide.style.visibility = '';
      // 내려앉는 느낌: 살짝 눌렸다 돌아옴
      try { hide.animate([{ scale: '1.08' }, { scale: '.97' }, { scale: '1' }], { duration: 180, easing: 'ease-out' }); } catch {}
    }
    o.done && o.done();
  };
  anim.onfinish = end; anim.oncancel = end;
}

// 요소 흔들기(벨)
export function shake(el, k = 1) {
  if (!el || reduce()) return;
  el.animate([
    { transform: 'rotate(0) scale(1)' }, { transform: `rotate(${-14 * k}deg) scale(1.08)` }, { transform: `rotate(${12 * k}deg) scale(1.08)` },
    { transform: `rotate(${-8 * k}deg) scale(1.04)` }, { transform: `rotate(${5 * k}deg)` }, { transform: 'rotate(0) scale(1)' },
  ], { duration: 520, easing: 'ease-out' });
}

// 위에서 떨어져 내려앉기(오목 돌)
export function drop(el) {
  if (!el || reduce()) return;
  el.animate([{ transform: 'translateY(-38%) scale(1.45)', opacity: 0.2, filter: 'drop-shadow(0 14px 6px rgba(0,0,0,.25))' }, { transform: 'translateY(0) scale(.94)', opacity: 1, offset: 0.8 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.5,0,.75,1)' });
}

// 사목 동전: 판 맨 위에서 그 칸까지 떨어지고 두 번 튐. hit(세기) 는 닿을 때마다
export function coin(el, hit) {
  if (!el) return;
  if (reduce()) { hit && hit(1); return; }
  const rows = (+el.style.getPropertyValue('--y') || 0) + 1, up = rows * 100, b1 = Math.min(26, rows * 5), b2 = b1 * 0.25;
  const f = 210 * Math.sqrt(rows), j1 = 2 * 210 * Math.sqrt(b1 / 100), j2 = 2 * 210 * Math.sqrt(b2 / 100), T = f + j1 + j2, y = (v) => `translateY(${-v}%)`;
  const down = 'cubic-bezier(.33,0,.67,.33)', rise = 'cubic-bezier(.33,.67,.67,1)'; // y = t² 와 그 반대
  el.animate([
    { transform: y(up), offset: 0, easing: down }, { transform: y(0), offset: f / T, easing: rise },
    { transform: y(b1), offset: (f + j1 / 2) / T, easing: down }, { transform: y(0), offset: (f + j1) / T, easing: rise },
    { transform: y(b2), offset: (f + j1 + j2 / 2) / T, easing: down }, { transform: y(0), offset: 1 },
  ], { duration: T });
  if (hit) { setTimeout(hit, f, 1); setTimeout(hit, f + j1, 0.35); }
}
