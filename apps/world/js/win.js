// 승리 빵빠레: 경기(arena)·책상 게임·골프에서 승자가 정해지면 화면 가운데에 "<이름> WIN!" 배너(EP 배너처럼 검정 이름 + 초록 리본 WIN!),
// 화면 가득 색종이·폭죽(캔버스 파티클), 금관 빵빠레(sound.fanfare). 무승부는 작은 DRAW. 참가자와 근처 구경꾼 모두.
import * as sound from './sound.js';

const COLS = ['#6AA84F', '#f1c232', '#cc0000', '#0b5394', '#ffffff', '#e69138', '#8e7cc3', '#45c4b0'];
export function createWin() {
  const root = document.createElement('div'); root.id = 'win'; root.hidden = true;
  root.innerHTML = '<canvas></canvas><div class="wn-ban"><span class="wn-name"></span><span class="wn-rib">WIN!</span></div>';
  document.body.appendChild(root);
  const cv = root.querySelector('canvas'), cx = cv.getContext('2d'), ban = root.querySelector('.wn-ban'), nameEl = root.querySelector('.wn-name'), rib = root.querySelector('.wn-rib');
  let parts = [], raf = 0, until = 0, last = 0, lastKey = '';
  function burst(x, y, n, sp) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.35 + Math.random() * 0.75);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.35, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, c: COLS[(Math.random() * COLS.length) | 0], t: 0, life: 2.6 + Math.random() * 1.6, star: Math.random() < 0.18 });
    }
  }
  function tick(ts) {
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    const W = cv.width = innerWidth, H = cv.height = innerHeight;
    cx.clearRect(0, 0, W, H);
    if (performance.now() < until - 2400 && Math.random() < dt * 5) burst(W * (0.15 + Math.random() * 0.7), H * (0.12 + Math.random() * 0.35), 46, 520); // 폭죽이 이어서 터짐
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.t += dt; if (p.t > p.life || p.y > H + 40) { parts.splice(i, 1); continue; }
      p.vy += 620 * dt; p.vx *= 1 - dt * 1.4; p.vy *= 1 - dt * 0.9; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      cx.save(); cx.globalAlpha = Math.min(1, (p.life - p.t) * 1.5); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c;
      if (p.star) { cx.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? 3 : 7, a = (k / 10) * Math.PI * 2; cx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } cx.fill(); }
      else cx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.r * 1.7)), p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1);
      cx.restore();
    }
    if (performance.now() < until || parts.length) raf = requestAnimationFrame(tick);
    else { root.hidden = true; raf = 0; }
  }
  // name: 승자 이름(없으면 DRAW), key: 같은 경기 끝을 두 번 알리지 않게
  function show(name, key = '') {
    if (key && key === lastKey) return; lastKey = key;
    const draw = !name;
    nameEl.textContent = draw ? '' : name; nameEl.hidden = draw; rib.textContent = draw ? 'DRAW' : 'WIN!';
    root.hidden = false; root.classList.toggle('draw', draw);
    ban.classList.remove('go'); void ban.offsetWidth; ban.classList.add('go');
    until = performance.now() + 4200; parts = [];
    if (!draw) { burst(innerWidth * 0.5, innerHeight * 0.42, 160, 760); burst(innerWidth * 0.2, innerHeight * 0.6, 60, 600); burst(innerWidth * 0.8, innerHeight * 0.6, 60, 600); }
    sound.fanfare(draw);
    if (!raf) { last = 0; raf = requestAnimationFrame(tick); }
  }
  return { show };
}
