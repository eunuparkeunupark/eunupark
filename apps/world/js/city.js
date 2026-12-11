// 공원 밖(보기만): 울타리 밖 인도 → 4차선 차도(차가 다님) → 건너편 인도 → 빌딩.
//  북: Beacon Hill 풍 벽돌 타운하우스 + 금색 돔 State House 풍 건물
//  동: Village 가게들(슈퍼마켓·부동산·공방·대장간·공장)을 키운 상가 줄 + 흰 교회 첨탑
//  남·서: 브라운스톤·석조 중층 건물, 멀리 유리 고층 빌딩(스카이라인)
import * as THREE from 'three';
import { mk, lit, at, rng, canvasTex, floor } from './gfx.js';
import { tmat, glass } from './v/tex.js';
import { buildingModel } from './v/models.js';
import { PARK } from './map.js';

const SW = 5, ROAD = 14, SW2 = 5;                  // 인도, 차도, 건너편 인도 폭
const RX = PARK.x1 + SW, RZ = PARK.z1 + SW;        // 차도 안쪽 가장자리(반폭)
const BX = RX + ROAD + SW2, BZ = RZ + ROAD + SW2;   // 빌딩 앞면

export function buildCity(scene, statics) {
  const add = (o) => (statics.add(o), o), live = (o) => (scene.add(o), o);
  const R = rng(21), updaters = [];

  // ── 바닥: 도시 콘크리트, 인도(벽돌), 차도 ──
  live(floor(new THREE.PlaneGeometry(900, 900), lit('#a9a49a', { rough: 0.95 }), -0.02));
  const brickWalk = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#7d4a36'; x.fillRect(0, 0, w, h); const r = rng(5), bw = 32, bh = 16;
    for (let yy = 0; yy < h; yy += bh) for (let xx = -bw; xx < w; xx += bw) { const o = (yy / bh) % 2 ? bw / 2 : 0; x.fillStyle = `hsl(${10 + r() * 8},${38 + r() * 12}%,${36 + r() * 10}%)`; x.fillRect(xx + o + 1, yy + 1, bw - 2, bh - 2); }
  }, { repeat: [60, 60] }), roughness: 0.9 });
  const ring = (x0, z0, x1, z1, m, y) => { // 직사각형 띠(바깥 x1,z1 / 안쪽 x0,z0)
    add(at(floor(new THREE.PlaneGeometry(2 * x1, z1 - z0), m, y), 0, y, -(z0 + z1) / 2));
    add(at(floor(new THREE.PlaneGeometry(2 * x1, z1 - z0), m, y), 0, y, (z0 + z1) / 2));
    add(at(floor(new THREE.PlaneGeometry(x1 - x0, 2 * z0), m, y), -(x0 + x1) / 2, y, 0));
    add(at(floor(new THREE.PlaneGeometry(x1 - x0, 2 * z0), m, y), (x0 + x1) / 2, y, 0));
  };
  ring(PARK.x1, PARK.z1, RX, RZ, brickWalk, 0.04);
  ring(RX + ROAD, RZ + ROAD, BX + 1, BZ + 1, brickWalk, 0.04);
  // 차도: 아스팔트 + 차선(가로 방향 텍스처, 길이 방향 반복)
  const roadTex = (len) => canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#3b3d40'; x.fillRect(0, 0, w, h);
    const r = rng(8); for (let i = 0; i < 4000; i++) { x.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; x.fillRect(r() * w, r() * h, 2, 2); }
    const L = (u) => u * h; // 세로 = 도로 폭 방향
    x.fillStyle = '#e8c547'; x.fillRect(0, L(0.5) - 7, w, 5); x.fillRect(0, L(0.5) + 2, w, 5);
    x.fillStyle = 'rgba(255,255,255,.85)'; for (const u of [0.25, 0.75]) for (let i = 0; i < 2; i++) x.fillRect(i * 256 + 40, L(u) - 3, 150, 6);
    x.fillRect(0, L(0.02), w, 5); x.fillRect(0, L(0.98) - 5, w, 5);
  }, { repeat: [len / 14, 1] });
  const roadStrip = (cx, cz, len, alongX) => {
    const m = floor(new THREE.PlaneGeometry(len, ROAD), new THREE.MeshStandardMaterial({ map: roadTex(len), roughness: 0.8 }), 0.03);
    m.position.x = cx; m.position.z = cz; if (!alongX) m.rotation.z = Math.PI / 2; add(m);
  };
  roadStrip(0, -(RZ + ROAD / 2), 2 * (RX + ROAD), true); roadStrip(0, RZ + ROAD / 2, 2 * (RX + ROAD), true);
  roadStrip(-(RX + ROAD / 2), 0, 2 * RZ, false); roadStrip(RX + ROAD / 2, 0, 2 * RZ, false);
  // 연석
  const curb = lit('#c9c4ba', { rough: 0.8 });
  for (const e of [0, ROAD]) for (const sg of [-1, 1]) {
    const X = RX + e, Z = RZ + e;
    add(at(mk(new THREE.BoxGeometry(0.25, 0.16, 2 * Z), curb), sg * X, 0.08, 0));
    add(at(mk(new THREE.BoxGeometry(2 * X, 0.16, 0.25), curb), 0, 0.08, sg * Z));
  }
  // 횡단보도(문 앞)
  const zebra = lit('#f2f2f0', { rough: 0.7 });
  const cross = (x, z, alongX) => { for (let i = -5; i <= 5; i++) { const m = floor(new THREE.PlaneGeometry(alongX ? 0.6 : ROAD - 1, alongX ? ROAD - 1 : 0.6), zebra, 0.04); m.position.x = x + (alongX ? i * 1.1 : 0); m.position.z = z + (alongX ? 0 : i * 1.1); add(m); } };
  cross(0, -(RZ + ROAD / 2), true); cross(0, RZ + ROAD / 2, true); cross(-(RX + ROAD / 2), 0, false); cross(RX + ROAD / 2, 0, false);

  // ── 가로수·가로등(건너편 인도) ──
  const leaf = lit('#4c9f45'), bark = lit('#6b4a2b'), post = lit('#1d2024', { flat: false, rough: 0.4 });
  const streetTree = (x, z) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(at(mk(new THREE.CylinderGeometry(0.16, 0.24, 2.6, 7), bark), 0, 1.3, 0));
    for (let i = 0; i < 4; i++) { const a = R() * 6.3, d = i ? 0.8 : 0; const b = mk(new THREE.IcosahedronGeometry(1.2 + R() * 0.5, 1), leaf); b.scale.y = 0.85; g.add(at(b, Math.cos(a) * d, 3.5 + R() * 0.6, Math.sin(a) * d)); }
    add(g);
  };
  const streetLamp = (x, z) => { add(at(mk(new THREE.CylinderGeometry(0.07, 0.1, 5.5, 8), post), x, 2.75, z)); add(at(mk(new THREE.BoxGeometry(0.3, 0.2, 0.5), post), x, 5.5, z)); };
  for (let t = -150; t <= 150; t += 12) {
    for (const s of [-1, 1]) {
      if (Math.abs(t) > 4) { streetTree(t, s * (BZ - 2.2)); if (Math.abs(t) < BX) streetTree(s * (BX - 2.2), t * 0.8); }
      if (t % 24 === 0) { streetLamp(t + 6, s * (RZ + ROAD + 0.8)); if (Math.abs(t) < 90) streetLamp(s * (RX + ROAD + 0.8), t * 0.6 + 3); }
    }
  }
  // 신호등(횡단보도 옆)
  for (const [x, z] of [[-6, -(RZ - 0.5)], [6, RZ - 0.5], [-(RX - 0.5), 6], [RX - 0.5, -6]]) {
    add(at(mk(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 8), post), x, 1.7, z));
    add(at(mk(new THREE.BoxGeometry(0.32, 0.9, 0.3), '#2b2d30'), x, 3.6, z));
    for (const [i, c] of [[0, '#d23b2c'], [1, '#e8b830'], [2, '#3faa4f']].values()) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i === 2 ? 1.4 : 0.15 })); add(at(l, x + 0.16 * Math.sign(-x || 1), 3.9 - i * 0.28, z)); }
  }

  // ── 빌딩 ──
  const facade = new Map();
  // 위층 한 층 무늬(창문 두 개) — 벽 색, 창틀 색, 셔터
  function floorTex(wall, trim, shutter) {
    const key = wall + trim + shutter; if (facade.has(key)) return facade.get(key);
    const t = canvasTex(256, 128, (x, w, h) => {
      x.fillStyle = wall; x.fillRect(0, 0, w, h);
      const r = rng(wall.length * 7);
      if (wall.startsWith('#a') || wall.startsWith('#8') || wall.startsWith('#9') || wall.startsWith('#b')) for (let yy = 0; yy < h; yy += 6) for (let xx = (yy / 6) % 2 ? -8 : 0; xx < w; xx += 16) { x.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.08})`; x.fillRect(xx, yy, 15, 5); }
      for (const cx of [64, 192]) {
        x.fillStyle = trim; x.fillRect(cx - 26, 22, 52, 84);
        x.fillStyle = '#2c3e50'; x.fillRect(cx - 21, 27, 42, 74);
        x.fillStyle = 'rgba(160,200,230,.35)'; x.fillRect(cx - 21, 27, 18, 74);
        x.fillStyle = trim; x.fillRect(cx - 21, 62, 42, 4); x.fillRect(cx - 2, 27, 4, 74);
        if (shutter) { x.fillStyle = shutter; x.fillRect(cx - 40, 22, 12, 84); x.fillRect(cx + 28, 22, 12, 84); }
        x.fillStyle = trim; x.fillRect(cx - 30, 104, 60, 6);
      }
    }, { repeat: null, aniso: 4 });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); facade.set(key, m); return m;
  }
  function doorTex(wall, trim, door) {
    const key = 'd' + wall + trim + door; if (facade.has(key)) return facade.get(key);
    const t = canvasTex(256, 128, (x, w, h) => {
      x.fillStyle = wall; x.fillRect(0, 0, w, h);
      x.fillStyle = trim; x.fillRect(36, 18, 60, 110); x.fillStyle = door; x.fillRect(44, 30, 44, 98);
      x.fillStyle = 'rgba(255,240,200,.6)'; x.beginPath(); x.arc(66, 30, 22, Math.PI, 0); x.fill();
      x.fillStyle = '#d4af37'; x.fillRect(80, 80, 4, 4);
      x.fillStyle = trim; x.fillRect(150, 22, 56, 84); x.fillStyle = '#2c3e50'; x.fillRect(155, 27, 46, 74);
      x.fillStyle = trim; x.fillRect(155, 62, 46, 4); x.fillRect(176, 27, 4, 74);
    }, { aniso: 4 });
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); facade.set(key, m); return m;
  }
  // 타운하우스 한 채: 폭 w, 층 n. 앞면이 local +z
  const STYLES = [
    { wall: '#a9573b', trim: '#f4f1ea', shutter: '#1d2a24', door: '#1d2a24' },
    { wall: '#8e4a34', trim: '#f4f1ea', shutter: '#1d2a24', door: '#5a1d1d' },
    { wall: '#7b5a45', trim: '#e9e1d2', shutter: null, door: '#2e3b2f' },       // 브라운스톤
    { wall: '#b5654a', trim: '#ffffff', shutter: '#253a5c', door: '#253a5c' },
    { wall: '#d9cdb4', trim: '#ffffff', shutter: '#3a4a3a', door: '#3a4a3a' },  // 크림 석조
  ];
  const wallMats = new Map(); const wallMat = (c) => { if (!wallMats.has(c)) wallMats.set(c, lit(c, { rough: 0.9 })); return wallMats.get(c); };
  function townhouse(x, z, ry, w, n, st) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const H = 3.3 * n + 0.6, D = 12;
    g.add(at(mk(new THREE.BoxGeometry(w, H, D), wallMat(st.wall)), 0, H / 2, -D / 2));
    // 앞면: 1층(문) + 위층 반복
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.3), doorTex(st.wall, st.trim, st.door)); ground.position.set(0, 1.65 + 0.6, 0.02); g.add(ground);
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.3 * (n - 1)), floorTex(st.wall, st.trim, st.shutter));
    upper.position.set(0, 0.6 + 3.3 + (3.3 * (n - 1)) / 2, 0.02); upper.material = upper.material.clone(); upper.material.map = upper.material.map.clone(); upper.material.map.needsUpdate = true; upper.material.map.repeat.set(1, n - 1); g.add(upper);
    // 기초·현관 계단·처마
    g.add(at(mk(new THREE.BoxGeometry(w + 0.05, 0.6, 0.3), '#8a847a'), 0, 0.3, 0.1));
    for (let i = 0; i < 3; i++) g.add(at(mk(new THREE.BoxGeometry(1.6, 0.2, 0.5), '#9a9488'), -w / 4, 0.1 + i * 0.2, 1.1 - i * 0.4));
    g.add(at(mk(new THREE.BoxGeometry(w + 0.4, 0.45, 0.6), st.trim), 0, H - 0.1, 0.1));
    if (n >= 4 && R() < 0.5) { // 지붕창(망사드)
      const roof = mk(new THREE.BoxGeometry(w, 1.6, 4), tmat('roofSlate', 2, 1)); roof.rotation.x = -0.35; g.add(at(roof, 0, H + 0.6, -1.4));
    }
    for (const sx of [-1, 1]) g.add(at(mk(new THREE.BoxGeometry(0.9, 1.6, 0.9), wallMat(st.wall)), sx * (w / 2 - 0.8), H + 0.8, -D / 2)); // 굴뚝
    add(g);
    return g;
  }
  // 한 줄(앞면이 공원을 향함). from..to 를 따라 폭을 섞어 채운다
  function row(axis, sgn, from, to, opts = {}) {
    let t = from;
    while (t < to) {
      const w = opts.w ? opts.w() : 6 + Math.floor(R() * 3) * 1.5, n = opts.n ? opts.n() : 3 + Math.floor(R() * 3);
      if (opts.skip && opts.skip(t + w / 2)) { t += w; continue; }
      const st = STYLES[Math.floor(R() * (opts.styles || STYLES.length))];
      const c = t + w / 2;
      if (axis === 'x') townhouse(c, sgn * (BZ + 0.5), sgn > 0 ? Math.PI : 0, w, n, st);
      else townhouse(sgn * (BX + 0.5), c, sgn > 0 ? -Math.PI / 2 : Math.PI / 2, w, n, st);
      t += w;
    }
  }
  // 북쪽: State House 자리를 비우고 타운하우스
  row('x', -1, -170, 170, { skip: (c) => Math.abs(c) < 24 });
  stateHouse(add, 0, -(BZ + 0.5));
  // 남쪽: 크림 석조·브라운스톤 중층
  row('x', 1, -170, 170, { n: () => 4 + Math.floor(R() * 4), w: () => 9 + Math.floor(R() * 3) * 2 });
  // 서쪽: 타운하우스
  row('z', -1, -BZ + 2, BZ - 2, { styles: 4 });
  // 동쪽: Village 가게(키워서) + 사이사이 타운하우스, 교회 첨탑
  {
    const types = ['shop', 'realty', 'workshop', 'armory', 'factory', 'shop', 'realty', 'box'];
    let z = -BZ + 4, i = 0;
    while (z < BZ - 4) {
      if (Math.abs(z + 46) < 9) { church(add, BX + 6, -46); z += 18; continue; }
      if (i % 2 === 0) {
        const m = buildingModel(types[(i / 2) % types.length], 7 + i);
        const s = 10; m.scale.setScalar(s); m.position.set(BX + 0.5 + 0.17 * s + 1.2, 0, z + 4.6); m.rotation.y = -Math.PI / 2;
        m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        add(m); z += 9.4;
      } else {
        const w = 7.5; townhouse(BX + 0.5, z + w / 2, -Math.PI / 2, w, 3 + (i % 3), STYLES[i % STYLES.length]); z += w;
      }
      i++;
    }
  }
  // 멀리 스카이라인(유리 고층)
  const towerTex = (c1, c2) => canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = c1; x.fillRect(0, 0, w, h);
    for (let yy = 0; yy < h; yy += 8) { x.fillStyle = c2; x.fillRect(0, yy, w, 2); }
    for (let xx = 0; xx < w; xx += 16) { x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(xx, 0, 2, h); }
  }, { aniso: 2 });
  const towers = [
    { x: -40, z: 200, w: 30, d: 14, h: 120, c: ['#7fa6c9', '#5d82a6'], ry: 0.5 },   // Hancock 풍
    { x: -95, z: 180, w: 26, d: 26, h: 105, c: ['#a6a59c', '#7f7e76'], top: true },  // Prudential 풍
    { x: 40, z: 210, w: 22, d: 22, h: 80, c: ['#8fb3cf', '#6c90ad'] },
    { x: 120, z: 160, w: 24, d: 20, h: 70, c: ['#b8b2a6', '#958f83'] },
    { x: 160, z: -40, w: 22, d: 22, h: 95, c: ['#86a8c4', '#6587a3'] },
    { x: 175, z: 40, w: 26, d: 18, h: 75, c: ['#9db7cc', '#7895ad'] },
    { x: -170, z: 60, w: 22, d: 22, h: 60, c: ['#a9a59a', '#86827a'] },
    { x: 100, z: -170, w: 20, d: 20, h: 55, c: ['#b5ae9f', '#928b7d'] },
  ];
  for (const t of towers) {
    const mat = new THREE.MeshStandardMaterial({ map: towerTex(...t.c), roughness: 0.25, metalness: 0.4 });
    mat.map.wrapS = mat.map.wrapT = THREE.RepeatWrapping; mat.map.repeat.set(Math.round(t.w / 4), Math.round(t.h / 16));
    const m = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), mat); m.position.set(t.x, t.h / 2, t.z); m.rotation.y = t.ry || 0; add(m);
    if (t.top) add(at(mk(new THREE.BoxGeometry(t.w * 0.6, 8, t.d * 0.6), '#8a897f'), t.x, t.h + 4, t.z));
  }

  // ── 차(장식) ──
  const carCols = ['#c0392b', '#f4f4f4', '#2c3e50', '#f1c40f', '#7f8c8d', '#2e86c1', '#1e8449', '#111111', '#e67e22'];
  const cars = [];
  const per = (X, Z, r) => 4 * (X - r) + 4 * (Z - r) + 2 * Math.PI * r;
  function rr(X, Z, r, s) { // 둥근 직사각형 둘레의 점(반시계, s 는 0..per)
    const L1 = 2 * (X - r), L2 = 2 * (Z - r), q = (Math.PI / 2) * r, P = per(X, Z, r);
    s = ((s % P) + P) % P;
    const segs = [[L1, (u) => [-X + r + u, -Z, 0]], [q, (u) => { const a = -Math.PI / 2 + u / r; return [X - r + Math.cos(a) * r, -Z + r + Math.sin(a) * r, a + Math.PI / 2]; }],
      [L2, (u) => [X, -Z + r + u, Math.PI / 2]], [q, (u) => { const a = u / r; return [X - r + Math.cos(a) * r, Z - r + Math.sin(a) * r, a + Math.PI / 2]; }],
      [L1, (u) => [X - r - u, Z, Math.PI]], [q, (u) => { const a = Math.PI / 2 + u / r; return [-X + r + Math.cos(a) * r, Z - r + Math.sin(a) * r, a + Math.PI / 2]; }],
      [L2, (u) => [-X, Z - r - u, -Math.PI / 2]], [q, (u) => { const a = Math.PI + u / r; return [-X + r + Math.cos(a) * r, -Z + r + Math.sin(a) * r, a + Math.PI / 2]; }]];
    for (const [len, f] of segs) { if (s <= len) return f(s); s -= len; }
    return segs[0][1](0);
  }
  function car(color) {
    const g = new THREE.Group();
    const body = mk(new THREE.BoxGeometry(1.8, 0.7, 4.2), lit(color, { flat: false, rough: 0.35 })); g.add(at(body, 0, 0.6, 0));
    const cab = mk(new THREE.BoxGeometry(1.6, 0.6, 2.2), glass()); g.add(at(cab, 0, 1.2, -0.2));
    const roof = mk(new THREE.BoxGeometry(1.62, 0.08, 1.9), lit(color, { flat: false, rough: 0.35 })); g.add(at(roof, 0, 1.52, -0.2));
    const wheelG = new THREE.CylinderGeometry(0.34, 0.34, 0.25, 14).rotateZ(Math.PI / 2), wm = lit('#1a1a1a', { flat: false });
    for (const sx of [-0.85, 0.85]) for (const sz of [-1.3, 1.3]) g.add(at(mk(wheelG, wm), sx, 0.34, sz));
    for (const sx of [-0.6, 0.6]) { g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fff2c0', emissiveIntensity: 0.6 })), sx, 0.7, 2.11)); g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: '#c0392b', emissive: '#a01010', emissiveIntensity: 0.5 })), sx, 0.72, -2.11)); }
    return g;
  }
  const lanes = [{ off: 1.9, dir: -1 }, { off: 5.2, dir: -1 }, { off: 8.8, dir: 1 }, { off: 12.1, dir: 1 }];
  lanes.forEach((ln, li) => {
    const X = RX + ln.off, Z = RZ + ln.off, r = 8 + ln.off, P = per(X, Z, r), n = 4;
    for (let i = 0; i < n; i++) {
      const c = car(carCols[(li * 3 + i) % carCols.length]); live(c);
      cars.push({ g: c, X, Z, r, P, s: (P / n) * i + R() * 20, v: (8 + R() * 3) * ln.dir });
    }
  });
  updaters.push((t, dt) => {
    for (const c of cars) {
      c.s += c.v * dt;
      const [x, z, a] = rr(c.X, c.Z, c.r, c.s);
      c.g.position.set(x, 0.04, z);
      c.g.rotation.y = Math.PI / 2 - a + (c.v < 0 ? Math.PI : 0);
    }
  });

  return { update(t, dt) { for (const u of updaters) u(t, dt); } };
}

// 금색 돔 건물(State House 풍): 붉은 벽돌 본관 + 흰 기둥 현관 + 금색 돔과 등탑
function stateHouse(add, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); // 앞면 +z
  const brick = lit('#a5482f', { rough: 0.85 }), white = lit('#f4f1ea', { flat: false, rough: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d4a62a', metalness: 0.9, roughness: 0.25 });
  g.add(at(mk(new THREE.BoxGeometry(44, 14, 24), brick), 0, 7, -12));
  g.add(at(mk(new THREE.BoxGeometry(46, 1, 25), white), 0, 14.4, -12));
  g.add(at(mk(new THREE.BoxGeometry(24, 4, 3), white), 0, 3.6, 1.5)); // 아치 1층
  for (let i = 0; i < 8; i++) g.add(at(mk(new THREE.CylinderGeometry(0.5, 0.55, 7, 12), white), -10.5 + i * 3, 9, 1.8));
  g.add(at(mk(new THREE.BoxGeometry(25, 1, 4), white), 0, 12.9, 1.5));
  const ped = new THREE.Shape(); ped.moveTo(-12.5, 0); ped.lineTo(12.5, 0); ped.lineTo(0, 3.2); ped.closePath();
  const pg = new THREE.ExtrudeGeometry(ped, { depth: 3, bevelEnabled: false }); g.add(at(mk(pg, white), 0, 13.4, 0));
  // 창
  const win = lit('#2c3e50', { rough: 0.3 });
  for (let i = 0; i < 12; i++) for (const y of [4.5, 9]) if (Math.abs(-16.5 + i * 3) > 12) g.add(at(mk(new THREE.BoxGeometry(1.2, 2.2, 0.1), win), -16.5 + i * 3, y, 0.02));
  // 돔
  g.add(at(mk(new THREE.CylinderGeometry(7.5, 7.5, 3, 32), white), 0, 16.5, -11));
  const dome = mk(new THREE.SphereGeometry(7, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), gold); g.add(at(dome, 0, 18, -11));
  g.add(at(mk(new THREE.CylinderGeometry(1.2, 1.4, 3, 16), white), 0, 26, -11));
  g.add(at(mk(new THREE.ConeGeometry(1.3, 1.6, 16), gold), 0, 28.3, -11));
  g.add(at(mk(new THREE.SphereGeometry(0.4, 12, 10), gold), 0, 29.4, -11));
  // 앞 계단
  for (let i = 0; i < 4; i++) g.add(at(mk(new THREE.BoxGeometry(26, 0.3, 1), '#b8b2a5'), 0, 0.15 + i * 0.3, 4.6 - i * 0.8));
  add(g);
}

// 흰 교회 첨탑(Park Street Church 풍)
function church(add, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
  const brick = lit('#9e4a33', { rough: 0.85 }), white = lit('#f6f3ec', { flat: false, rough: 0.6 });
  g.add(at(mk(new THREE.BoxGeometry(14, 12, 20), brick), 0, 6, -10));
  const roof = new THREE.Shape(); roof.moveTo(-7.4, 0); roof.lineTo(7.4, 0); roof.lineTo(0, 4); roof.closePath();
  g.add(at(mk(new THREE.ExtrudeGeometry(roof, { depth: 20, bevelEnabled: false }), tmat('roofSlate', 3, 2)), 0, 12, -20));
  g.add(at(mk(new THREE.BoxGeometry(6, 16, 6), brick), 0, 8, 1));
  g.add(at(mk(new THREE.BoxGeometry(5, 4, 5), white), 0, 18, 1));
  g.add(at(mk(new THREE.CylinderGeometry(2, 2.3, 4, 8), white), 0, 22, 1));
  g.add(at(mk(new THREE.CylinderGeometry(1.4, 1.6, 3, 8), white), 0, 25.5, 1));
  g.add(at(mk(new THREE.ConeGeometry(1.4, 9, 8), white), 0, 31.5, 1));
  const door = lit('#2a2420'); g.add(at(mk(new THREE.BoxGeometry(2, 3.4, 0.1), door), 0, 1.7, 4.02));
  for (const y of [7, 11]) g.add(at(mk(new THREE.BoxGeometry(1.2, 2.2, 0.1), lit('#2c3e50', { rough: 0.3 })), 0, y, 4.02));
  add(g);
}
