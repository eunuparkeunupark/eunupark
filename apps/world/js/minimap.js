// 미니맵(오른쪽 아래, N 키·오른쪽 위 지도 버튼). 누를 때마다 끔 → 작은 미니맵 → 화면 가득 전체 지도(북쪽 위) → 끔.
// 작은 미니맵은 내가 가운데, 내가 보는 방향이 위(heading-up).
// 바탕은 실제 3D 공원(합친 정적 물체·물·바닥)을 바로 위에서 정사영으로 한 번 찍어(낮 조명 고정, 사람·차·구름 빼고) 큰 캔버스에 두고,
// 매번 돌려서 붙인다(찍기 전에는 단순 도형 바탕). 그 위에 울타리 선, 장소 이름(늘 똑바로), 내 시야 부채꼴.
// 사람은 faceicon.js 얼굴(머리 모양·머리색 + 겉옷 색 테두리, 파티원 초록) + 위에 이름(겹치면 생략). invisible(iv) 인 사람은 그리지 않는다.
import { drawHead, PARTY_RING } from './faceicon.js';
import * as THREE from 'three';
import { CONCERT } from './concert.js';

const MOB = navigator.maxTouchPoints > 0;
const PPM = MOB ? 3 : 6;   // 바탕 캔버스: 1m = PPM px
const VIEW_M = 32;         // 미니맵 반지름(m)
const KEY = 'epw.map';

export function createMinimap({ root, btn, map, extra = [], renderer = null, scene = null, labels = [], streamer = null, onBig = null }) {
  const park = map.park, EX = 196, EZ = 150; // 그릴 범위(울타리 밖 건물까지)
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

  const fence = () => { b.strokeStyle = 'rgba(20,22,24,.85)'; b.lineWidth = 1.6; b.strokeRect(X(park.x0), Z(park.z0), (park.x1 - park.x0) * PPM, (park.z1 - park.z0) * PPM); };

  // 위에서 찍기: 'baked'(합친 정적 물체)와 맨 위 단일 메시(바닥·물)만 보이게, 빛은 잠깐 낮 빛으로 바꾼다
  let shots = 0; const born = performance.now();
  // pre: 그리지 않고 이 상태의 셰이더만 미리 컴파일(compileAsync: 브라우저가 따로 컴파일해 화면이 멈추지 않음)
  function snapshot(pre) {
    if (!renderer || !scene) return Promise.resolve();
    let pr = null;
    const W = bg.width, H = bg.height, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace; // 이게 없으면 선형 값을 그대로 읽어 지도 전체가 어둡게 나온다
    const cam = new THREE.OrthographicCamera(-EX, EX, EZ, -EZ, 1, 400); cam.position.set(0, 200, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const saved = [];
    streamer?.all(true); // 칸 스트리밍으로 꺼 둔 먼 칸도 사진에는 다 나오게
    for (const o of scene.children) {
      const keep = o.name === 'baked' || (o.isMesh && !o.isInstancedMesh && !(o.material && o.material.isShaderMaterial) && o.position.y < 10);
      saved.push([o, o.visible]); if (o.isLight) o.visible = false; else o.visible = keep;
    }
    scene.traverse((o) => { if (o.isLight && o.visible && !saved.some(([q]) => q === o)) { saved.push([o, true]); o.visible = false; } });
    const hemi = new THREE.HemisphereLight('#ffffff', '#b9c4a8', 1.15), sun = new THREE.DirectionalLight('#fff6e8', 1.15); sun.position.set(-40, 120, -60);
    scene.add(hemi, sun);
    const fog = scene.fog, back = scene.background; scene.fog = null; scene.background = new THREE.Color('#c9bfb2');
    const prevRT = renderer.getRenderTarget(), prevSh = renderer.shadowMap.enabled, prevExp = renderer.toneMappingExposure; renderer.shadowMap.enabled = false; renderer.toneMappingExposure = 1;
    if (pre) { try { renderer.setRenderTarget(rt); pr = renderer.compileAsync ? renderer.compileAsync(scene, cam) : null; } catch {} }
    else try {
      renderer.setRenderTarget(rt); renderer.render(scene, cam);
      const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
      const img = b.createImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
      b.putImageData(img, 0, 0);
      // 물(위에서 보면 하늘빛 반사로 하얗게 나온다)은 물색으로 다시: 연못·분수
      const pd = map.pond, g = b.createRadialGradient(X(pd.x), Z(pd.z), 0, X(pd.x), Z(pd.z), pd.rx * PPM);
      g.addColorStop(0, '#2f6fa3'); g.addColorStop(1, '#5d9ccc');
      b.save(); b.translate(X(pd.x), Z(pd.z)); b.scale(1, pd.rz / pd.rx); b.beginPath(); b.arc(0, 0, pd.rx * PPM, 0, Math.PI * 2); b.restore(); b.fillStyle = g; b.fill();
      const ft = map.fountain; b.beginPath(); b.arc(X(ft.x), Z(ft.z), ft.rIn * PPM, 0, Math.PI * 2); b.fillStyle = '#4f93c4'; b.fill();
      b.beginPath(); b.arc(X(ft.x), Z(ft.z), 1.9 * PPM, 0, Math.PI * 2); b.fillStyle = '#d9d2c3'; b.fill(); b.beginPath(); b.arc(X(ft.x), Z(ft.z), 1.7 * PPM, 0, Math.PI * 2); b.fillStyle = '#6aa6d1'; b.fill();
      b.beginPath(); b.arc(X(ft.x), Z(ft.z), 0.4 * PPM, 0, Math.PI * 2); b.fillStyle = '#bfb6a4'; b.fill();
      fence();
    } catch { /* 읽기 실패면 도형 바탕 그대로 */ }
    renderer.setRenderTarget(prevRT); renderer.shadowMap.enabled = prevSh; renderer.toneMappingExposure = prevExp;
    scene.fog = fog; scene.background = back; scene.remove(hemi, sun); hemi.dispose(); sun.dispose(); rt.dispose();
    for (const [o, v] of saved) o.visible = v;
    streamer?.all(false);
    return pr ? pr.catch(() => {}) : Promise.resolve();
  }
  let snapBusy = false;
  const shoot = () => { if (snapBusy) return; snapBusy = true; snapshot(true).then(() => { snapBusy = false; snapshot(false); lastBig = 0; }); };

  const cv = root.querySelector('canvas'), c = cv.getContext('2d');
  // 전체 지도(화면 가득): 어두운 바탕 위에 북쪽이 위인 지도 한 장
  const big = document.createElement('div'); big.id = 'bigmap'; big.hidden = true;
  big.innerHTML = '<canvas></canvas><button type="button" class="bm-x" aria-label="Close map">×</button>';
  document.body.appendChild(big);
  const bcv = big.querySelector('canvas'), bc = bcv.getContext('2d');
  big.querySelector('.bm-x').addEventListener('click', (e) => { e.preventDefault(); api.setMode(0); });
  big.addEventListener('click', (e) => { if (e.target === big) api.setMode(0); });
  let mode = (() => { try { return localStorage.getItem(KEY) === '1' ? 1 : 0; } catch { return 0; } })(), last = 0, lastBig = 0;
  const paint = () => { root.hidden = mode !== 1; big.hidden = mode !== 2; btn.classList.toggle('on', mode > 0); btn.setAttribute('aria-pressed', String(mode > 0)); };
  paint();
  btn.addEventListener('click', (e) => { e.preventDefault(); api.toggle(); });
  addEventListener('keydown', (e) => { if (mode === 2 && e.key === 'Escape') api.setMode(0); });

  function drawBig(me, fx, fz, people) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(bcv.clientWidth * dpr), H = Math.round(bcv.clientHeight * dpr);
    if (!W || !H) return;
    if (bcv.width !== W || bcv.height !== H) { bcv.width = W; bcv.height = H; }
    const s = Math.min(W / bg.width, H / bg.height), ox = (W - bg.width * s) / 2, oy = (H - bg.height * s) / 2;
    const P = (x, z) => [ox + X(x) * s, oy + Z(z) * s], k = PPM * s;
    bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, W, H);
    bc.save(); bc.beginPath(); bc.roundRect(ox, oy, bg.width * s, bg.height * s, 14 * dpr); bc.clip();
    bc.drawImage(bg, ox, oy, bg.width * s, bg.height * s); bc.restore();
    bc.lineWidth = 2 * dpr; bc.strokeStyle = 'rgba(255,255,255,.85)'; bc.beginPath(); bc.roundRect(ox, oy, bg.width * s, bg.height * s, 14 * dpr); bc.stroke();
    // 장소 이름
    bc.font = `700 ${Math.round(Math.max(11, 13 * dpr))}px Inter,'Asta Sans',system-ui,sans-serif`; bc.textAlign = 'center'; bc.textBaseline = 'middle'; bc.lineJoin = 'round';
    for (const l of labels) { const [x, y] = P(l.x, l.z); bc.lineWidth = 3.5 * dpr; bc.strokeStyle = 'rgba(255,255,255,.92)'; bc.strokeText(l.n, x, y); bc.fillStyle = '#1d2024'; bc.fillText(l.n, x, y); }
    // 사람
    const fr = Math.max(8 * dpr, k * 1.6), fs = Math.round(Math.max(10, 11 * dpr));
    bc.font = `700 ${fs}px Inter,'Asta Sans',system-ui,sans-serif`; bc.textBaseline = 'bottom';
    for (const p of people) {
      const [x, y] = P(p.x, p.z);
      drawHead(bc, x, y, fr, p.look, p.uid, p.party ? { ring: PARTY_RING, ringW: Math.max(2.5, fr * 0.24) } : {});
      if (p.name) { const t = p.name.length > 14 ? p.name.slice(0, 13) + '…' : p.name; bc.lineWidth = 3 * dpr; bc.strokeStyle = 'rgba(16,18,22,.85)'; bc.strokeText(t, x, y - fr * 1.15); bc.fillStyle = p.party ? '#9ff0c0' : '#fff'; bc.fillText(t, x, y - fr * 1.15); }
    }
    // 나: 흰 테두리 얼굴 + 보는 방향 화살표
    const [mx, my] = P(me.x, me.z), a = Math.atan2(fz, fx), r = fr * 1.25;
    bc.save(); bc.translate(mx, my); bc.rotate(a);
    bc.beginPath(); bc.moveTo(r * 2.1, 0); bc.lineTo(r * 1.2, -r * 0.7); bc.lineTo(r * 1.2, r * 0.7); bc.closePath(); bc.fillStyle = '#fff'; bc.fill(); bc.lineWidth = 1.5 * dpr; bc.strokeStyle = 'rgba(0,0,0,.35)'; bc.stroke();
    bc.restore();
    drawHead(bc, mx, my, r, me.look, me.uid, { ring: '#ffffff' });
    bc.lineWidth = 3 * dpr; bc.strokeStyle = 'rgba(16,18,22,.85)'; bc.strokeText(me.name || 'Me', mx, my - r * 1.2); bc.fillStyle = '#fff'; bc.fillText(me.name || 'Me', mx, my - r * 1.2);
    // 북쪽
    bc.textBaseline = 'middle'; const nx = ox + bg.width * s - 26 * dpr, ny = oy + 26 * dpr;
    bc.beginPath(); bc.arc(nx, ny, 14 * dpr, 0, Math.PI * 2); bc.fillStyle = 'rgba(22,24,29,.85)'; bc.fill();
    bc.fillStyle = '#fff'; bc.font = `800 ${13 * dpr}px Inter,system-ui,sans-serif`; bc.fillText('N', nx, ny + 0.5);
  }

  const api = {
    get on() { return mode > 0; },
    get mode() { return mode; },
    setMode(m) {
      const was = mode; mode = m; if (m < 2) try { localStorage.setItem(KEY, m === 1 ? '1' : '0'); } catch {}
      paint(); last = 0; lastBig = 0;
      if ((was === 2) !== (m === 2)) onBig && onBig(m === 2);
    },
    toggle() { api.setMode((mode + 1) % 3); },
    // me: {x, z, look}, fx·fz: 내가 보는 방향(카메라), people: [{x, z, look}]
    update(now, me, fx, fz, people) {
      if (!mode || now - last < 100) return; last = now;
      // 3D 가 다 들어선 뒤 한 번, 늦게 읽힌 텍스처를 위해 한 번 더
      if ((shots === 0 && now - born > 1500) || (shots === 1 && now - born > 9000)) { shots++; shoot(); }
      if (mode === 2) { if (now - lastBig > 190) { lastBig = now; drawBig(me, fx, fz, people); } return; }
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
      // 내 시야 부채꼴(위쪽)
      { const g = c.createRadialGradient(R, R, 0, R, R, R * 0.75); g.addColorStop(0, 'rgba(255,255,255,.38)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.beginPath(); c.moveTo(R, R); c.arc(R, R, R * 0.75, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); c.closePath(); c.fillStyle = g; c.fill(); }
      // 사람(얼굴은 돌리지 않는다). 범위 밖이면 가장자리에 작게
      const cs = Math.cos(rot), sn = Math.sin(rot), k = R / VIEW_M, fr = Math.max(7 * dpr, R * 0.085);
      // 장소 이름(지도와 같이 돌지만 글자는 늘 똑바로)
      c.font = `700 ${Math.max(9, R * 0.085)}px Inter,'Asta Sans',system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const l of labels) {
        const dx = l.x - me.x, dz = l.z - me.z, x = (dx * cs - dz * sn) * k, y = (dx * sn + dz * cs) * k;
        if (Math.hypot(x, y) > R * 0.82) continue;
        c.lineWidth = 3 * dpr; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(l.n, R + x, R + y); c.fillStyle = '#1d2024'; c.fillText(l.n, R + x, R + y);
      }
      // 가까운 사람부터: 얼굴을 놓고, 이름표는 다른 이름표·얼굴과 겹치지 않을 때만(뭉쳐 있으면 생략)
      const pts = people.map((p) => {
        const dx = p.x - me.x, dz = p.z - me.z;
        let x = (dx * cs - dz * sn) * k, y = (dx * sn + dz * cs) * k; const d = Math.hypot(x, y), lim = R - fr - 3, out = d > lim;
        if (out) { x *= lim / d; y *= lim / d; }
        return { p, x: R + x, y: R + y, d, r: out ? fr * 0.7 : fr, out };
      }).sort((a, b) => b.d - a.d);
      for (const q of pts) drawHead(c, q.x, q.y, q.r, q.p.look, q.p.uid, q.p.party ? { ring: PARTY_RING, ringW: Math.max(2.5, q.r * 0.24) } : {});
      // 나: 가운데, 위쪽 삼각형이 보는 방향
      c.beginPath(); c.moveTo(R, R - fr * 2.1); c.lineTo(R - fr * 0.7, R - fr * 1.2); c.lineTo(R + fr * 0.7, R - fr * 1.2); c.closePath(); c.fillStyle = '#fff'; c.fill();
      drawHead(c, R, R, fr * 1.1, me.look, me.uid, { ring: '#ffffff' });
      const fs = Math.max(9, Math.round(R * 0.072)), boxes = [{ x0: R - fr * 1.2, y0: R - fr * 2.2, x1: R + fr * 1.2, y1: R + fr * 1.2 }];
      for (const q of pts) boxes.push({ x0: q.x - q.r, y0: q.y - q.r, x1: q.x + q.r, y1: q.y + q.r });
      c.font = `700 ${fs}px Inter,'Asta Sans',system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'bottom';
      const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
      for (const q of [...pts].reverse()) { // 가까운 사람이 먼저 자리를 잡는다
        const n = q.p.name; if (q.out || !n) continue;
        const t = n.length > 12 ? n.slice(0, 11) + '…' : n, w = c.measureText(t).width + 4, yb = q.y - q.r * 1.15;
        const box = { x0: q.x - w / 2, y0: yb - fs, x1: q.x + w / 2, y1: yb };
        if (box.y0 < 2 || Math.hypot(q.x - R, yb - fs / 2 - R) > R - 4) continue;
        if (boxes.some((b, i) => i !== pts.indexOf(q) + 1 && hit(box, b))) continue;
        boxes.push(box);
        c.lineWidth = 3 * dpr; c.strokeStyle = 'rgba(16,18,22,.85)'; c.lineJoin = 'round'; c.strokeText(t, q.x, yb);
        c.fillStyle = q.p.party ? '#9ff0c0' : '#fff'; c.fillText(t, q.x, yb);
      }
      // 북쪽 N(가장자리를 따라 돈다)
      const na = rot - Math.PI / 2, nx = R + Math.cos(na) * (R - 10 * dpr), ny = R + Math.sin(na) * (R - 10 * dpr);
      // 테두리: 안쪽 그늘 + 눈금
      { const g = c.createRadialGradient(R, R, R * 0.8, R, R, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g; c.beginPath(); c.arc(R, R, R, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5 * dpr;
        for (let i = 0; i < 16; i++) { const a = rot + (i / 16) * Math.PI * 2, l = i % 4 ? 4 : 8; c.beginPath(); c.moveTo(R + Math.cos(a) * (R - 1), R + Math.sin(a) * (R - 1)); c.lineTo(R + Math.cos(a) * (R - l * dpr), R + Math.sin(a) * (R - l * dpr)); c.stroke(); } }
      c.beginPath(); c.arc(nx, ny, 8 * dpr, 0, Math.PI * 2); c.fillStyle = 'rgba(22,24,29,.8)'; c.fill();
      c.fillStyle = '#fff'; c.font = `800 ${10 * dpr}px Inter,system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 0.5);
    },
  };
  return api;
}
