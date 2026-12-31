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

// 색깔 카드 내기: 손에서 던져 돌며 날아가 더미에 탁 놓인다. 떠 있는 만큼 커지고 그림자는 멀어져 옅어졌다가 놓이면서 몸에 붙는다.
// front·back: 카드 그림, from: 출발 자리, to: 놓일 자리(DOMRect, 크기 = 카드 크기)
// o: { r0, r1, s0 출발 크기, s1, flip: 0 앞면 그대로 · 1 뒷면에서 앞면으로 · -1 뒷면 그대로, lift 뜨는 정도, dur, delay, hide, start, done }
export function toss(front, back, from, to, o = {}) {
  const hide = o.hide;
  if (!from || !to || !to.width || reduce()) { o.done && o.done(); return; }
  const w = o.w || to.width, h = w * 172 / 116, a = mid(from), b = mid(to), el = document.createElement('div'); el.className = 'fly-toss';
  Object.assign(el.style, { left: `${b.x - w / 2}px`, top: `${b.y - h / 2}px`, width: `${w}px`, height: `${h}px` });
  const flip = o.flip || 0; el.innerHTML = `<i class="sh"></i><div class="cd3">${flip >= 0 ? `<b>${front}</b>` : ''}${flip ? `<b class="bk">${back}</b>` : ''}</div>`; host().appendChild(el);
  if (hide) hide.style.visibility = 'hidden';
  const dx = a.x - b.x, dy = a.y - b.y, s0 = o.s0 ?? 1, s1 = o.s1 ?? 1, r0 = o.r0 ?? 0, r1 = o.r1 ?? 0, lift = o.lift ?? 1, N = 18, card = [], shade = [], side = Math.max(-60, Math.min(60, dx * 0.12));
  for (let i = 0; i <= N; i++) {
    const t = i / N, e = 1 - (1 - t) ** 2.4, up = Math.sin(Math.PI * Math.min(1, t ** 0.72)) * lift, x = dx * (1 - e) + side * Math.sin(Math.PI * e), y = dy * (1 - e) - up * 18, s = (s0 + (s1 - s0) * e) * (1 + up * 0.2), r = r0 + (r1 - r0) * (1 - (1 - t) ** 1.8);
    const yaw = flip === 1 ? 180 * (1 - Math.min(1, Math.max(0, (t - 0.12) / 0.5)) ** 0.9) : flip < 0 ? 180 : 0;
    card.push({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(3)}) rotate(${r.toFixed(1)}deg) perspective(900px) rotateX(${(up * 16).toFixed(1)}deg) rotateY(${yaw.toFixed(1)}deg)`, offset: t });
    shade.push({ transform: `translate(${(x + up * 10).toFixed(1)}px,${(y + up * 18 + 4 + up * 44).toFixed(1)}px) scale(${(s * (1 + up * 0.1)).toFixed(3)}) rotate(${r.toFixed(1)}deg)`, opacity: (0.42 - up * 0.2).toFixed(2), offset: t });
  }
  const op = { duration: o.dur ?? 460, delay: o.delay ?? 0, easing: 'linear', fill: 'both' };
  el.style.visibility = 'hidden'; setTimeout(() => { el.style.visibility = ''; o.start && o.start(); }, op.delay);
  el.firstChild.animate(shade, op); const an = el.lastChild.animate(card, op);
  const end = () => { el.remove(); if (hide && hide.isConnected) { hide.style.visibility = ''; try { hide.animate([{ scale: '1.035' }, { scale: '.985' }, { scale: '1' }], { duration: 190, easing: 'ease-out' }); } catch {} } o.done && o.done(); };
  an.onfinish = end; an.oncancel = end;
}
// 기능 카드가 놓인 자리에서 퍼지는 고리
export function pulse(r, color) {
  if (!r || reduce()) return; const el = document.createElement('i'), m = mid(r), d = r.height * 1.1; el.className = 'fly-ring';
  Object.assign(el.style, { left: `${m.x - d / 2}px`, top: `${m.y - d / 2}px`, width: `${d}px`, height: `${d}px`, borderColor: color }); host().appendChild(el);
  el.animate([{ transform: 'scale(.6)', opacity: 0.9 }, { transform: 'scale(1.7)', opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => el.remove();
}
// 자리가 바뀐 카드가 미끄러져 모이기(was = 옛 자리)
export function slide(el, was) {
  if (!was || reduce()) return; const r = el.getBoundingClientRect(), x = was.left + was.width / 2 - r.left - r.width / 2, y = was.top + was.height / 2 - r.top - r.height / 2;
  if (Math.abs(x) + Math.abs(y) < 2) return; try { el.animate({ translate: [`${x}px ${y}px`, '0px 0px'] }, { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)', composite: 'add' }); } catch {}
}
