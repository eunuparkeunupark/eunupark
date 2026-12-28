// 지도(N·지도 버튼): 끔 → 오른쪽 아래 작은 둥근 미니맵(내가 가운데, 반경 32m) → 화면 가운데 큰 지도(공원 전체) → 끔.
// 바탕은 공원 바닥 그림(park.miniMap) 한 장, 위는 북쪽(게임 화면과 같은 방향). 사람은 흰 점, 나는 보는 방향 화살표, 큰 지도엔 이름.
import { S, K } from './park.js';

const SC = 4; // 바탕 그림 1m 당 px
export function createMinimap(D, park, cv) {
  const g = cv.getContext('2d');
  let mode = (() => { try { return localStorage.getItem('lw.map') === '1' ? 1 : 0; } catch { return 0; } })();
  let base = null;
  const P0 = { x: D.park.x0 - 4, z: D.park.z0 - 4 };
  function set(m) { mode = m; cv.hidden = !mode; cv.classList.toggle('big', mode === 2); try { localStorage.setItem('lw.map', mode ? '1' : '0'); } catch {} }
  set(mode);
  cv.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (mode === 2) set(0); else set(2); });
  // me: {x,z(m), h 방향}, people: [{x,z,name}]
  function draw(me, people) {
    if (!mode) return;
    if (!base) base = park.miniMap(SC);
    const dpr = Math.min(2, devicePixelRatio || 1), rect = cv.getBoundingClientRect(), w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    const R = Math.min(w, h) / 2, cx = w / 2, cy = h / 2;
    g.save(); g.beginPath(); g.arc(cx, cy, R - 2 * dpr, 0, Math.PI * 2); g.fillStyle = '#e9e5dc'; g.fill(); g.clip();
    // k: 바탕 그림 px → 화면 px, (mx, mz) 가운데 m
    let k, mx, mz;
    if (mode === 1) { k = (R / 32) / SC; mx = me.x; mz = me.z; }
    else { const Wm = D.park.x1 - D.park.x0 + 8, Hm = (D.park.z1 - D.park.z0 + 8) * K; k = (R * 2 * 0.96) / (Math.max(Wm, Hm) * SC); mx = (D.park.x0 + D.park.x1) / 2; mz = (D.park.z0 + D.park.z1) / 2; }
    const toS = (x, z) => [cx + (x - mx) * SC * k, cy + (z - mz) * SC * K * k];
    const [bx, by] = toS(P0.x, P0.z); g.drawImage(base, bx, by, base.width * k, base.height * k);
    const big = mode === 2, fs = (big ? 12 : 10) * dpr;
    g.font = `600 ${fs}px Inter, "Asta Sans", sans-serif`; g.textAlign = 'center';
    for (const p of people) {
      const [x, y] = toS(p.x, p.z);
      g.beginPath(); g.arc(x, y, (big ? 4.5 : 4) * dpr, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5 * dpr; g.strokeStyle = '#555'; g.stroke();
      if (big && p.name) { g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(p.name, x, y - 8 * dpr); g.fillStyle = '#333'; g.fillText(p.name, x, y - 8 * dpr); }
    }
    { const [x, y] = toS(me.x, me.z), a = me.h, s = (big ? 9 : 8) * dpr; // 나: 보는 쪽 화살표
      g.beginPath(); g.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s * K); g.lineTo(x + Math.cos(a + 2.5) * s * 0.7, y + Math.sin(a + 2.5) * s * 0.7 * K); g.lineTo(x + Math.cos(a - 2.5) * s * 0.7, y + Math.sin(a - 2.5) * s * 0.7 * K); g.closePath();
      g.fillStyle = '#111'; g.fill(); g.lineWidth = 1.5 * dpr; g.strokeStyle = '#fff'; g.stroke(); }
    g.restore();
    g.beginPath(); g.arc(cx, cy, R - 2 * dpr, 0, Math.PI * 2); g.lineWidth = 3 * dpr; g.strokeStyle = '#fff'; g.stroke();
  }
  return { draw, cycle() { set((mode + 1) % 3); }, close() { set(0); }, get mode() { return mode; } };
}
