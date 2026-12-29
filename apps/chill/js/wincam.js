// 승리캠: 판이 끝나고 이긴 사람이 있으면 그 사람 캠이 가운데 크게 뜨고, 양쪽 아래에서 폭죽이 푸슝 터지며 팡파레가 울린다.
// 캠이 꺼져 있으면 프사·이름 첫 글자. 화면을 누르거나 7초가 지나면 닫힌다.
import { L } from './i18n.js';
import { esc, initial } from './util.js';
import { sound } from './sound.js';

const COL = ['#c00', '#ffd21f', '#4a90d9', '#2f9e44', '#ff7eb0', '#ff8a00', '#fff'];
let el = null, timer = 0, raf = 0;
export function closeWin() { clearTimeout(timer); cancelAnimationFrame(raf); if (!el) return; for (const v of el.querySelectorAll('video')) v.srcObject = null; el.remove(); el = null; }
export function showWin(us, { word = L('승리!', us.length === 1 ? 'wins!' : 'Winners!'), nameOf, photoOf, streamOf, me }) {
  closeWin(); if (!us.length) return;
  el = document.createElement('div'); el.className = 'wincam'; el.id = 'win'; const n = Math.min(us.length, 9);
  el.style.setProperty('--n', n <= 2 ? n : n <= 4 ? 2 : 3); el.style.setProperty('--r', Math.ceil(n / (n <= 2 ? n : n <= 4 ? 2 : 3)));
  el.innerHTML = `<i class="win-ray"></i><div class="win-in"><h2>${us.length === 1 ? `<b>${esc(nameOf(us[0]))}</b> ${word}` : word}</h2><div class="win-tiles">${us.slice(0, 9).map((u, i) => `<div class="win-t" style="--i:${i}"><video autoplay playsinline muted></video><span class="ox-av"></span>${us.length > 1 ? `<b class="ox-nm">${esc(nameOf(u))}</b>` : ''}</div>`).join('')}</div></div><canvas></canvas>`;
  us.slice(0, 9).forEach((u, i) => {
    const t = el.querySelectorAll('.win-t')[i], v = t.querySelector('video'), bot = String(u).startsWith('bot:'), s = bot ? null : streamOf(u), ph = bot ? '' : photoOf(u);
    if (s) { v.srcObject = s; v.play().catch(() => {}); t.classList.add('vid'); if (u === me) v.classList.add('mirror'); }
    t.querySelector('.ox-av').innerHTML = ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(bot ? 'B' : initial(nameOf(u)));
  });
  document.body.appendChild(el); el.onclick = closeWin;
  sound.win();
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) confetti(el.querySelector('canvas'));
  timer = setTimeout(closeWin, 7000);
}
// 색종이·리본: 양쪽 아래 구석에서 위 가운데로 쏘고, 공기 저항으로 느려졌다가 팔랑이며 떨어진다
function confetti(c) {
  const x = c.getContext('2d'), d = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * d; c.height = H * d; x.scale(d, d);
  const N = W < 600 ? 60 : 110, ps = [], t0 = performance.now(), fire = [[200, 0], [200, 1], [650, 0], [650, 1], [1550, 0], [1550, 1]]; let pt = t0;
  const shoot = (right) => {
    for (let i = 0; i < N; i++) {
      const a = (-Math.PI / 2) + (right ? -1 : 1) * (0.12 + Math.random() * 0.62), v = H * (1.5 + Math.random() * 1.9);
      ps.push({ x: right ? W + 6 : -6, y: H * 0.98, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, w: 7 + Math.random() * 7, h: 4 + Math.random() * 6, c: COL[(Math.random() * COL.length) | 0], rib: Math.random() < 0.14, f: Math.random() * 6 });
    }
  };
  const step = (now) => {
    const dt = Math.min(0.04, (now - pt) / 1000); pt = now; x.clearRect(0, 0, W, H);
    while (fire.length && now - t0 > fire[0][0]) shoot(fire.shift()[1]);
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i], k = Math.exp(-2.5 * dt); p.vx *= k; p.vy = p.vy * k + H * 0.85 * dt; p.f += dt * 7;
      p.x += (p.vx + Math.sin(p.f) * 34) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      if (p.y > H + 30 && p.vy > 0) { ps.splice(i, 1); continue; }
      x.save(); x.translate(p.x, p.y); x.rotate(p.r);
      if (p.rib) { x.strokeStyle = p.c; x.lineWidth = 3; x.beginPath(); for (let j = 0; j <= 8; j++) x.lineTo(j * 5 - 20, Math.sin(p.f + j) * 5); x.stroke(); }
      else { x.scale(1, Math.cos(p.f * 1.4)); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      x.restore();
    }
    if (fire.length || ps.length) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
