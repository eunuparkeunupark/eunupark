// 미니맵(오른쪽 아래, N 키·오른쪽 위 지도 버튼). 내가 가운데, 내가 보는 방향이 위(heading-up).
// 바탕(공원·길·연못·광장·코트·무대·차도·건물·나무)은 처음 한 번 큰 캔버스에 그려 두고, 매번 돌려서 붙인다.
// 사람은 얼굴(피부 + 머리색 + 옷색 테두리)로. invisible(iv) 인 사람은 그리지 않는다.
import { decode, defaultLook, HAIR_COLORS, CLOTH } from './look.js';
import { CONCERT } from './concert.js';

const PPM = 3;             // 바탕 캔버스: 1m = 3px
const VIEW_M = 45;         // 미니맵 반지름(m)
const SKIN = '#f2c9a0';
const KEY = 'epw.map';

export function createMinimap({ root, btn, map, extra = [] }) {
  const park = map.park, EX = 172, EZ = 150; // 그릴 범위(울타리 밖 건물까지)
  const bg = document.createElement('canvas'); bg.width = EX * 2 * PPM; bg.height = EZ * 2 * PPM;
  const b = bg.getContext('2d');
  const X = (x) => (x + EX) * PPM, Z = (z) => (z + EZ) * PPM;
  // 건물 → 인도 → 차도 → 인도 → 공원
  b.fillStyle = '#c9bfb2'; b.fillRect(0, 0, bg.width, bg.height);
  const band = (m, c) => { b.fillStyle = c; b.fillRect(X(park.x0 - m), Z(park.z0 - m), (park.x1 - park.x0 + 2 * m) * PPM, (park.z1 - park.z0 + 2 * m) * PPM); };
  band(24, '#dcd6cc'); band(19, '#55595f'); band(5, '#dcd6cc');
  // 차선(흰 점선)
  b.strokeStyle = 'rgba(255,255,255,.55)'; b.lineWidth = 1.2; b.setLineDash([6, 6]);
  b.strokeRect(X(park.x0 - 12), Z(park.z0 - 12), (park.x1 - park.x0 + 24) * PPM, (park.z1 - park.z0 + 24) * PPM); b.setLineDash([]);
  band(0, '#6aa84f');
  b.strokeStyle = '#2d3a26'; b.lineWidth = 2; b.strokeRect(X(park.x0), Z(park.z0), (park.x1 - park.x0) * PPM, (park.z1 - park.z0) * PPM);
  // 길
  b.lineCap = 'round'; b.lineJoin = 'round'; b.strokeStyle = '#e3d3a6';
  for (const p of map.paths || []) { b.lineWidth = Math.max(4, p.w * PPM); b.beginPath(); p.pts.forEach(([x, z], i) => (i ? b.lineTo(X(x), Z(z)) : b.moveTo(X(x), Z(z)))); b.stroke(); }
  // 광장(분수·책상)
  const disc = (x, z, r, c, line) => { b.beginPath(); b.arc(X(x), Z(z), r * PPM, 0, Math.PI * 2); b.fillStyle = c; b.fill(); if (line) { b.strokeStyle = line; b.lineWidth = 1.5; b.stroke(); } };
  if (map.plaza) disc(map.plaza.x, map.plaza.z, map.plaza.r, '#d2bd98');
  if (map.deskArea) disc(map.deskArea.x, map.deskArea.z, map.deskArea.r, '#d2bd98');
  disc(map.fountain.x, map.fountain.z, map.fountain.rim, '#8fbfdc', '#9a9a9a');
  for (const d of map.desks || []) disc(d.x, d.z, 1.1, '#8a5a32');
  // 연못
  const pd = map.pond; b.beginPath(); b.ellipse(X(pd.x), Z(pd.z), pd.rx * PPM, pd.rz * PPM, 0, 0, Math.PI * 2); b.fillStyle = '#4f93c4'; b.fill(); b.strokeStyle = '#8d8a82'; b.lineWidth = 2.5; b.stroke();
  // 코트·펜스 상자
  for (const r of map.rects || []) { b.fillStyle = 'rgba(160,110,70,.55)'; b.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * PPM, (r.z1 - r.z0) * PPM); }
  // 무대
  b.fillStyle = '#2b2b30'; b.fillRect(X(CONCERT.x - CONCERT.w / 2), Z(CONCERT.z - CONCERT.d / 2), CONCERT.w * PPM, CONCERT.d * PPM);
  // 그네·흔들의자 등(작은 갈색 점)
  for (const e of extra) disc(e.x, e.z, e.r || 1.2, e.c || '#8a5a32');
  // 나무
  b.fillStyle = 'rgba(38,92,30,.85)';
  for (const t of map.trees || []) { b.beginPath(); b.arc(X(t.position.x), Z(t.position.z), Math.max(2.5, (t.userData.r || 1.8) * PPM * 0.8), 0, Math.PI * 2); b.fill(); }

  const cv = root.querySelector('canvas'), c = cv.getContext('2d');
  let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })(), last = 0;
  const paint = () => { root.hidden = !on; btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', String(on)); };
  paint();
  btn.addEventListener('click', (e) => { e.preventDefault(); api.toggle(); });

  function face(x, y, r, lk, me, uid) {
    const L = decode(lk) || defaultLook(uid || '');
    c.beginPath(); c.arc(x, y, r + 2, 0, Math.PI * 2); c.fillStyle = me ? '#fff' : CLOTH[L.tc] || '#fff'; c.fill();
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = SKIN; c.fill();
    if (L.hs) { c.save(); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.clip(); c.fillStyle = HAIR_COLORS[L.hc] || '#452A0D'; c.fillRect(x - r, y - r, 2 * r, r * 0.75); c.restore(); }
    c.fillStyle = '#16181d'; c.fillRect(x - r * 0.42 - 1, y - r * 0.05, 2, 2.6); c.fillRect(x + r * 0.42 - 1, y - r * 0.05, 2, 2.6);
  }

  const api = {
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {} paint(); last = 0; },
    // me: {x, z, look}, fx·fz: 내가 보는 방향(카메라), people: [{x, z, look}]
    update(now, me, fx, fz, people) {
      if (!on || now - last < 100) return; last = now;
      const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(cv.clientWidth * dpr);
      if (!W) return;
      if (cv.width !== W) { cv.width = W; cv.height = W; }
      const R = W / 2, s = R / (VIEW_M * PPM), rot = -Math.PI / 2 - Math.atan2(fz, fx);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, W);
      c.save(); c.beginPath(); c.arc(R, R, R, 0, Math.PI * 2); c.clip();
      c.fillStyle = '#c9bfb2'; c.fillRect(0, 0, W, W);
      c.translate(R, R); c.rotate(rot); c.scale(s, s); c.translate(-X(me.x), -Z(me.z));
      c.drawImage(bg, 0, 0);
      c.restore();
      // 사람(얼굴은 돌리지 않는다). 범위 밖이면 가장자리에 작게
      const cs = Math.cos(rot), sn = Math.sin(rot), k = R / VIEW_M, fr = Math.max(6 * dpr, R * 0.075);
      for (const p of people) {
        const dx = p.x - me.x, dz = p.z - me.z;
        let x = (dx * cs - dz * sn) * k, y = (dx * sn + dz * cs) * k; const d = Math.hypot(x, y), lim = R - fr - 3;
        let r = fr; if (d > lim) { x *= lim / d; y *= lim / d; r = fr * 0.7; }
        face(R + x, R + y, r, p.look, false, p.uid);
      }
      // 나: 가운데, 위쪽 삼각형이 보는 방향
      c.beginPath(); c.moveTo(R, R - fr * 2.1); c.lineTo(R - fr * 0.7, R - fr * 1.2); c.lineTo(R + fr * 0.7, R - fr * 1.2); c.closePath(); c.fillStyle = '#fff'; c.fill();
      face(R, R, fr * 1.1, me.look, true, me.uid);
      // 북쪽 N(가장자리를 따라 돈다)
      const na = rot - Math.PI / 2, nx = R + Math.cos(na) * (R - 10 * dpr), ny = R + Math.sin(na) * (R - 10 * dpr);
      c.beginPath(); c.arc(nx, ny, 8 * dpr, 0, Math.PI * 2); c.fillStyle = 'rgba(22,24,29,.8)'; c.fill();
      c.fillStyle = '#fff'; c.font = `800 ${10 * dpr}px Inter,system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 0.5);
    },
  };
  return api;
}
