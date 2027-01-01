// 미니맵(오른쪽 아래, N 키·오른쪽 위 지도 버튼). 누를 때마다 끔 → 작은 미니맵 → 화면 가득 전체 지도(북쪽 위) → 끔.
// 작은 미니맵은 내가 가운데, 내가 보는 방향이 위(heading-up).
// 바탕은 실제 3D 공원(합친 정적 물체·물·바닥)을 바로 위에서 정사영으로 한 번 찍어(낮 조명 고정, 사람·차·구름 빼고) 큰 캔버스에 두고,
// 매번 돌려서 붙인다(찍기 전에는 단순 도형 바탕). 그 위에 울타리 선, 장소 이름(늘 똑바로), 내 시야 부채꼴.
// 사람은 faceicon.js 얼굴(머리 모양·머리색 + 겉옷 색 테두리, 파티원 초록) + 위에 이름(겹치면 생략). invisible(iv) 인 사람은 그리지 않는다.
import { drawHead, PARTY_RING } from './faceicon.js';
import * as THREE from 'three';
import { CONCERT } from './concert.js';

const MOB = navigator.maxTouchPoints > 0;
const PPM = MOB ? 3 : 5;   // 바탕 캔버스: 1m = PPM px
const VIEW_M = 32;         // 미니맵 반지름(m)
const KEY = 'epw.map';

/* 둥근 지도 대신 깎은 돌 모양(shards.css 의 --round 와 같은 꼴) */
const CUT = [[50, 1], [73, 5], [92, 22], [99, 47], [94, 71], [77, 92], [52, 99], [27, 94], [8, 77], [1, 53], [5, 29], [24, 8]];
const cutPath = (c, R) => { c.beginPath(); for (const [a, b] of CUT) c.lineTo(a * R / 50, b * R / 50); c.closePath(); };
export function createMinimap({ root, btn, map, extra = [], renderer = null, scene = null, labels = [], streamer = null, ready = () => true, onBig = null, isAdmin = null, onTeleport = null }) {
  const park = map.park, X0 = -200, X1 = 200, Z0 = -205, Z1 = 380; // 그릴 범위(북쪽 건물 줄 ~ 남쪽 놀이공원 끝)
  const bg = document.createElement('canvas'); bg.width = (X1 - X0) * PPM; bg.height = (Z1 - Z0) * PPM;
  const b = bg.getContext('2d');
  const X = (x) => (x - X0) * PPM, Z = (z) => (z - Z0) * PPM;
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
    const hx = (X1 - X0) / 2, hz = (Z1 - Z0) / 2, mx = (X0 + X1) / 2, mz = (Z0 + Z1) / 2;
    const cam = new THREE.OrthographicCamera(-hx, hx, hz, -hz, 1, 400); cam.position.set(mx, 200, mz); cam.up.set(0, 0, -1); cam.lookAt(mx, 0, mz); cam.updateMatrixWorld();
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
  // 전체 지도: 어두운 바탕 위 가운데 큰 원(미니맵과 같은 방향·같은 그림, 반지름만 크게). 원 밖을 누르면 닫음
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

  // 둥근 지도 한 장: 내가 가운데, 보는 방향이 위(미니맵과 전체 지도가 같은 그림, 전체 지도는 반지름만 크게)
  // c 의 원점이 원의 왼쪽 위, R = 반지름(px), viewM = 반지름(m). 더블클릭 → 세계 좌표 역변환용으로 xf 에 남긴다
  function drawRound(c, R, me, fx, fz, people, viewM, dpr, xf, ctr) {
    const o = ctr || me; // 지도의 가운데(큰 지도는 공원 가운데, 작은 지도는 나)
    const s = R / (viewM * PPM), rot = -Math.PI / 2 - Math.atan2(fz, fx), U = Math.min(R, 110 * dpr); // U: 글자·얼굴 크기 기준(큰 지도에서 너무 커지지 않게)
    c.save(); cutPath(c, R); c.clip();
    c.fillStyle = '#c9bfb2'; c.fillRect(0, 0, 2 * R, 2 * R);
    c.translate(R, R); c.rotate(rot); c.scale(s, s); c.translate(-X(o.x), -Z(o.z));
    c.drawImage(bg, 0, 0);
    c.restore();
    const cs = Math.cos(rot), sn = Math.sin(rot), k = R / viewM, fr = Math.max(7 * dpr, U * 0.085);
    let MX = R, MY = R; { const dx = me.x - o.x, dz = me.z - o.z; let x = (dx * cs - dz * sn) * k, y = (dx * sn + dz * cs) * k; const d = Math.hypot(x, y), lim = R - fr * 2.4; if (d > lim) { x *= lim / d; y *= lim / d; } MX = R + x; MY = R + y; }
    { const g = c.createRadialGradient(MX, MY, 0, MX, MY, R * 0.75); g.addColorStop(0, 'rgba(255,255,255,.38)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      const fr0 = Math.min(R * 0.75, U * 1.6); c.beginPath(); c.moveTo(MX, MY); c.arc(MX, MY, fr0, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); c.closePath(); c.fillStyle = g; c.fill(); }
    if (xf) Object.assign(xf, { R, k, cs, sn, mx: o.x, mz: o.z });
    c.font = `700 ${Math.max(9, U * 0.085)}px Inter,'Asta Sans',system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const l of labels) {
      const dx = l.x - o.x, dz = l.z - o.z, x = (dx * cs - dz * sn) * k, y = (dx * sn + dz * cs) * k;
      if (Math.hypot(x, y) > R * 0.86) continue;
      c.lineWidth = 3 * dpr; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText(l.n, R + x, R + y); c.fillStyle = '#1d2024'; c.fillText(l.n, R + x, R + y);
    }
    const pts = people.map((p) => {
      const dx = p.x - o.x, dz = p.z - o.z;
      let x = (dx * cs - dz * sn) * k, y = (dx * sn + dz * cs) * k; const d = Math.hypot(x, y), lim = R - fr - 3, out = d > lim;
      if (out) { x *= lim / d; y *= lim / d; }
      return { p, x: R + x, y: R + y, d, r: out ? fr * 0.7 : fr, out };
    }).sort((a, b) => b.d - a.d);
    for (const q of pts) drawHead(c, q.x, q.y, q.r, q.p.look, q.p.uid, q.p.party ? { ring: PARTY_RING, ringW: Math.max(2.5, q.r * 0.24) } : {});
    c.beginPath(); c.moveTo(MX, MY - fr * 2.1); c.lineTo(MX - fr * 0.7, MY - fr * 1.2); c.lineTo(MX + fr * 0.7, MY - fr * 1.2); c.closePath(); c.fillStyle = '#fff'; c.fill();
    drawHead(c, MX, MY, fr * 1.1, me.look, me.uid, { ring: '#ffffff' });
    const fs = Math.max(9, Math.round(U * 0.072)), boxes = [{ x0: MX - fr * 1.2, y0: MY - fr * 2.2, x1: MX + fr * 1.2, y1: MY + fr * 1.2 }];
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
    const na = rot - Math.PI / 2, nr = Math.min(10 * dpr, R * 0.05) + 2 * dpr, nx = R + Math.cos(na) * (R - nr - 2 * dpr), ny = R + Math.sin(na) * (R - nr - 2 * dpr);
    { const g = c.createRadialGradient(R, R, R * 0.8, R, R, R); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = g; c.beginPath(); c.arc(R, R, R, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5 * dpr; const n = R > 200 ? 64 : 16;
      for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2, l = i % (n / 4) === 0 ? 10 : i % (n / 16) ? 3 : 6; c.beginPath(); c.moveTo(R + Math.cos(a) * (R - 1), R + Math.sin(a) * (R - 1)); c.lineTo(R + Math.cos(a) * (R - l * dpr), R + Math.sin(a) * (R - l * dpr)); c.stroke(); } }
    c.beginPath(); c.arc(nx, ny, nr, 0, Math.PI * 2); c.fillStyle = 'rgba(22,24,29,.8)'; c.fill();
    c.fillStyle = '#fff'; c.font = `800 ${Math.round(nr * 1.2)}px Inter,system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', nx, ny + 0.5);
  }
  // 전체 지도: 화면 가운데 큰 원, 반지름 bigM(m)(휠로 60~200)
  let bigM = 160; const BIG_C = { x: 0, z: 0 }; // 큰 지도는 공원 가운데 고정(방향만 내가 보는 쪽이 위)
  const bigXf = {}, smallXf = {};
  function drawBig(me, fx, fz, people) {
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(bcv.clientWidth * dpr), H = Math.round(bcv.clientHeight * dpr);
    if (!W || !H) return;
    if (bcv.width !== W || bcv.height !== H) { bcv.width = W; bcv.height = H; }
    const R = Math.floor(Math.min(W, H) / 2) - 4 * dpr;
    bc.setTransform(1, 0, 0, 1, 0, 0); bc.clearRect(0, 0, W, H);
    bc.translate(W / 2 - R, H / 2 - R);
    drawRound(bc, R, me, fx, fz, people, bigM, dpr, bigXf, BIG_C); bigXf.ox = (W / 2 - R) / dpr; bigXf.oy = (H / 2 - R) / dpr; bigXf.dpr = dpr;
    bc.lineWidth = 3 * dpr; bc.strokeStyle = 'rgba(255,255,255,.92)'; cutPath(bc, R); bc.stroke();
  }
  bcv.addEventListener('wheel', (e) => { e.preventDefault(); bigM = Math.max(60, Math.min(320, bigM * Math.exp(e.deltaY * 0.0012))); lastBig = 0; }, { passive: false });
  // 관리자: 지도 더블클릭 = 그 자리로 순간이동
  const toWorld = (xf, px, py) => { if (!xf.k) return null; const x = px - xf.R, y = py - xf.R; if (Math.hypot(x, y) > xf.R) return null; return { x: xf.mx + (x * xf.cs + y * xf.sn) / xf.k, z: xf.mz + (-x * xf.sn + y * xf.cs) / xf.k }; };
  bcv.addEventListener('dblclick', (e) => { if (!isAdmin?.() || !onTeleport) return; const r = bcv.getBoundingClientRect(), d = bigXf.dpr || 1; const w = toWorld(bigXf, (e.clientX - r.left - bigXf.ox) * d, (e.clientY - r.top - bigXf.oy) * d); if (w) { e.preventDefault(); onTeleport(w.x, w.z); lastBig = 0; } });
  root.addEventListener('dblclick', (e) => { if (!isAdmin?.() || !onTeleport) return; const r = cv.getBoundingClientRect(), d = cv.width / r.width; const w = toWorld(smallXf, (e.clientX - r.left) * d, (e.clientY - r.top) * d); if (w) { e.preventDefault(); onTeleport(w.x, w.z); } });
  bcv.addEventListener('click', (e) => { if (!bigXf.k) return; const r = bcv.getBoundingClientRect(), d = bigXf.dpr || 1, x = (e.clientX - r.left - bigXf.ox) * d - bigXf.R, y = (e.clientY - r.top - bigXf.oy) * d - bigXf.R; if (Math.hypot(x, y) > bigXf.R) api.setMode(0); });
  const adminPtr = () => { root.style.pointerEvents = isAdmin?.() && onTeleport ? 'auto' : ''; };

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
      if (ready() && ((shots === 0 && now - born > 1500) || (shots === 1 && now - born > 9000))) { shots++; shoot(); }
      if (mode === 2) { if (now - lastBig > 190) { lastBig = now; drawBig(me, fx, fz, people); } return; }
      const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(cv.clientWidth * dpr);
      if (!W) return;
      if (cv.width !== W) { cv.width = W; cv.height = W; }
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, W); adminPtr();
      drawRound(c, W / 2, me, fx, fz, people, VIEW_M, dpr, smallXf);
    },
  };
  return api;
}
