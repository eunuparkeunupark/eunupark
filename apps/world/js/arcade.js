// 오락실 ARCADE(서쪽 줄 lots 'arcade', 도서관 옆 모퉁이, 앞면이 공원(동쪽)). bkit frame rot 2: 세계 = (X0 + lz, Z0 - lx).
// 바깥: 보라 #674EA7 벽(위 전구 띠·양옆 네온 관)·흰 네온 ARCADE 간판(분홍 빛무리)·통유리 미닫이 2짝·큰 창 둘,
//   인도 왼쪽에 인형뽑기 2대, 오른쪽에 가챠 6대(3×2 쌓음).
// 안: 우주 무늬 네온 카펫·보라 벽 네온 줄·검은 천장 LED 고리.
//   왼쪽 벽 = 가챠 5 + 인형뽑기 4 / 뒷벽 = 레이싱 2(앉는 의자·핸들)·펀치 머신·댄스 머신(발판 4화살표) /
//   오른쪽 벽 = 대전 격투 2·핀볼 2·분홍 네컷 사진기 / 가운데 에어하키 2(퍽이 혼자 오감)·경품 카운터(인형 선반·직원)·코인 교환기.
// 놀이: 인형뽑기(WASD 로 집게, 클릭·Space 내리기 → 잡으면 인형이 손에 dl:)·가챠(손잡이 돌리기 → 캡슐 → 피규어 gc:)·
//   펀치(클릭 → 점수판)·레이싱/격투/댄스(arcadegames.js 화면 게임, 기계 화면에도 그대로)·네컷(사진기 안에서 클릭 → 4장 찍어 세로 사진 띠).
// 다른 사람에게는 P2P {t:'arc'}: 집게 위치(cl)·가챠 손잡이(gc)·펀치 점수(bx)·누가 하는 중(play).
import * as THREE from 'three';
import { flattenSteps } from './aquarium.js';
import { lotMid, FRONT_X } from './lots.js';
import { tex, M, box, cyl, plane, frame, rng, glowTex, roomSeen } from './bkit.js';
import { makeAvatar } from './avatar.js';
import { NOW } from './daytime.js';
import { DOLL_KEYS, TOY_KEYS, TOY_ODDS, TOYS, DOLLS, dollMesh, toyMesh } from './prizes.js';
import { createArcadeGames } from './arcadegames.js';

const W = 15, D = 26, H = 9.5, GH = 5.6, DOOR = 1.7, IW = W - 0.45;
const AR = { x: -FRONT_X, Z0: lotMid('arcade') };
const Fm = frame({ x: AR.x, Z0: AR.Z0, rot: 2, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: GH - 0.3 });
const HP = Math.PI / 2, TAU = Math.PI * 2;
const PURPLE = '#674EA7';
const MC = {};
const mat = (k, f) => MC[k] || (MC[k] = f());
const basic = (c) => mat('b' + c, () => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
const glassM = () => mat('glass', () => new THREE.MeshStandardMaterial({ color: '#d8eef8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }));
const chrome = () => mat('chrome', () => M('#d9dde2', { rough: 0.15, metal: 0.9 }));
const blackM = () => mat('black', () => M('#121218', { rough: 0.45, metal: 0.3 }));
const whiteM = () => mat('white', () => M('#f6f6f8', { rough: 0.35 }));
const neonMat = (map, op = 1) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: op, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
// 기계 local(앞 +z) → 건물 local
const toB = (m, lx, lz) => { const c = Math.cos(m.ry), s = Math.sin(m.ry); return { x: m.x + lx * c + lz * s, z: m.z - lx * s + lz * c }; };
const footRect = (m, hw, hd, oz = 0) => { const a = toB(m, -hw, -hd + oz), b = toB(m, hw, hd + oz); return Fm.rectW(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)); };
const rectB = (m, x0, x1, z0, z1) => { const a = toB(m, x0, z0), b = toB(m, x1, z1); return Fm.rectW(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.z, b.z), Math.max(a.z, b.z)); };
const grp = (p, m) => { const g = new THREE.Group(); g.position.set(m.x, 0, m.z); g.rotation.y = m.ry; p.add(g); return g; };

// 글자(네온/LED) 텍스처
const label = (t, { w = 512, h = 128, font = '900 84px Impact, "Arial Black", sans-serif', fg = '#fff', glow = '#ff2fd6', bg = null, sx = 1 } = {}) => tex(w, h, (x) => {
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.save(); x.translate(w / 2, h / 2 + 4); x.scale(sx, 1); x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (glow) { x.shadowColor = glow; x.shadowBlur = 18; x.fillStyle = glow; x.fillText(t, 0, 0); x.shadowBlur = 8; }
  x.fillStyle = fg; x.fillText(t, 0, 0); x.restore();
});
const signPlane = (p, t, w, h, x, y, z, o = {}) => { const m = plane(p, w, h, new THREE.MeshBasicMaterial({ map: label(t, o), transparent: true, toneMapped: false, depthWrite: false }), x, y, z, o.ry || 0); m.renderOrder = 3; return m; };

// ── 텍스처 ──
const carpetTex = () => tex(1024, 1024, (x, w, h) => {
  const r = rng(11); x.fillStyle = '#120c2c'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 14000; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '120,100,200'},${0.12 * r()})`; x.fillRect(r() * w, r() * h, 2, 2); }
  const C = ['#ff2fd6', '#00e5ff', '#ffe600', '#39ff14', '#ff7a1a'];
  x.lineWidth = 7; x.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const c = C[i % 5], cx = r() * w, cy = r() * h, s = 18 + r() * 26, k = Math.floor(r() * 5); x.strokeStyle = c; x.fillStyle = c; x.save(); x.translate(cx, cy); x.rotate(r() * TAU);
    if (k === 0) { x.beginPath(); x.moveTo(-s, s); x.lineTo(0, -s); x.lineTo(s, s); x.closePath(); x.stroke(); }
    else if (k === 1) { x.beginPath(); x.arc(0, 0, s * 0.8, 0, TAU); x.stroke(); }
    else if (k === 2) { x.beginPath(); for (let j = 0; j < 5; j++) x.lineTo(-s * 1.4 + j * s * 0.7, (j % 2 ? -1 : 1) * s * 0.5); x.stroke(); }
    else if (k === 3) { x.beginPath(); for (let j = 0; j <= 10; j++) { const a = j * Math.PI / 5 - HP, rr = j % 2 ? s * 0.4 : s; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.fill(); }
    else { x.fillRect(-s * 0.15, -s, s * 0.3, s * 2); x.fillRect(-s, -s * 0.15, s * 2, s * 0.3); }
    x.restore();
  }
}, [5, 5]);
const wallTex = (c0, rep) => tex(256, 256, (x, w, h) => { x.fillStyle = c0; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 3000; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.06 * r()})` : `rgba(255,255,255,${0.05 * r()})`; x.fillRect(r() * w, r() * h, 2, 2); } }, rep);

// ── 기계: 인형뽑기 ──
const CLAW_COLS = ['#ff4fa3', '#3ec8ff', '#ffd23e', '#7c5cff', '#39d98a', '#ff7a1a'];
function buildClaw(sp, lp, m, i) {
  const g = grp(sp, m), L = grp(lp, m), col = CLAW_COLS[i % CLAW_COLS.length], cM = mat('cl' + col, () => M(col, { rough: 0.35 })), r = rng(100 + i);
  box(g, 1.0, 0.86, 1.0, whiteM(), 0, 0.43, 0); box(g, 0.94, 0.5, 0.02, cM, 0, 0.42, 0.505);
  box(g, 0.28, 0.26, 0.03, blackM(), -0.26, 0.2, 0.51); box(g, 0.24, 0.1, 0.04, mat('flap', () => M('#2a2a30', { rough: 0.3 })), -0.26, 0.25, 0.525); // 경품 나오는 문
  const cp = box(g, 0.96, 0.1, 0.34, blackM(), 0, 0.88, 0.62); cp.rotation.x = 0.12; // 조작판
  cyl(g, 0.012, 0.012, 0.14, chrome(), -0.16, 0.99, 0.62, 8); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), mat('red', () => M('#e53935', { rough: 0.25 }))); ball.position.set(-0.16, 1.07, 0.62); g.add(ball);
  cyl(g, 0.055, 0.06, 0.04, mat('btn', () => M('#20c8ff', { emissive: '#1090ff', ei: 0.8 })), 0.18, 0.95, 0.62, 16);
  box(g, 0.08, 0.12, 0.02, mat('coin', () => M('#c9a227', { metal: 0.7, rough: 0.3 })), 0.38, 0.6, 0.512);
  // 유리 상자
  for (const [x, z] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) box(g, 0.05, 1.12, 0.05, blackM(), x, 1.42, z);
  box(g, 0.9, 0.03, 0.9, mat('pit', () => M('#3a2d5c', { rough: 0.9 })), 0, 0.88, 0);
  for (const [x, z, ry] of [[0, 0.48, 0], [0, -0.48, 0], [-0.48, 0, HP], [0.48, 0, HP]]) plane(g, 0.92, 1.1, glassM(), x, 1.43, z, ry).renderOrder = 4;
  // 경품 구멍(앞 왼쪽) 투명 칸막이
  for (const [x, z, w, ry] of [[-0.18, 0.31, 0.34, HP], [-0.31, 0.16, 0.34, 0]]) plane(g, w, 0.26, glassM(), x, 1.02, z, ry).renderOrder = 4;
  box(g, 0.3, 0.02, 0.3, blackM(), -0.31, 0.89, 0.31);
  // 머리판(색 + CLAW 글자 + 전구)
  box(g, 1.04, 0.32, 1.04, cM, 0, 2.14, 0); box(g, 1.06, 0.04, 1.06, whiteM(), 0, 1.98, 0);
  signPlane(g, 'CLAW', 0.9, 0.24, 0, 2.15, 0.525, { glow: '#ffffff', fg: '#ffffff', w: 256, h: 64, font: '900 52px Impact, sans-serif' });
  for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), basic('#fff3b0')); b.position.set(-0.46 + k * 0.115, 2.31, 0.525); g.add(b); }
  plane(g, 0.86, 0.86, basic('#f4f0ff'), 0, 1.95, 0, 0).rotation.x = HP; // 위 LED 판
  // 인형 더미(정적)
  for (let k = 0; k < 16; k++) { const dx = (r() - 0.5) * 0.72, dz = (r() - 0.5) * 0.72; if (dx < -0.12 && dz > 0.12) continue; const d = dollMesh(DOLL_KEYS[Math.floor(r() * DOLL_KEYS.length)]); d.scale.setScalar(0.72); d.position.set(dx, 0.86 + r() * 0.08, dz); d.rotation.set((r() - 0.5) * 1.6, r() * TAU, (r() - 0.5) * 1.6); g.add(d); }
  // 움직이는 것: 가로 막대·집게
  const rail = box(L, 0.9, 0.03, 0.03, chrome(), 0, 1.9, 0);
  const car = new THREE.Group(); L.add(car); box(car, 0.1, 0.06, 0.1, blackM(), 0, 1.88, 0);
  const rod = cyl(car, 0.006, 0.006, 1, chrome(), 0, 1.6, 0, 6);
  const head = new THREE.Group(); car.add(head); cyl(head, 0.035, 0.045, 0.06, chrome(), 0, 0, 0, 12);
  const prongs = []; for (let k = 0; k < 3; k++) { const p = new THREE.Group(); p.rotation.y = k * TAU / 3; head.add(p); const a = new THREE.Group(); a.position.set(0, -0.02, 0.035); p.add(a); box(a, 0.012, 0.12, 0.01, chrome(), 0, -0.06, 0); const t = box(a, 0.012, 0.05, 0.01, chrome(), 0, -0.13, -0.015); t.rotation.x = 0.6; prongs.push(a); }
  // 위에 놓인 인형(집을 수 있는 것)
  const loose = []; for (let k = 0; k < 5; k++) { const kind = DOLL_KEYS[(i * 3 + k) % DOLL_KEYS.length], d = dollMesh(kind); d.scale.setScalar(0.72); let dx, dz; do { dx = (r() - 0.5) * 0.66; dz = (r() - 0.5) * 0.66; } while (dx < -0.08 && dz > 0.08); d.position.set(dx, 0.97, dz); d.rotation.y = r() * TAU; L.add(d); loose.push({ d, kind, x: dx, z: dz, ry: d.rotation.y, gone: 0 }); }
  return { k: 'claw', m, col, rail, car, rod, head, prongs, loose, st: { x: 0.3, z: -0.3, d: 0, o: 1 }, tgt: null };
}
function setClaw(c, s) { // s: {x,z,d(내려간 정도 0..1),o(벌림 0..1)}
  c.rail.position.z = s.z; c.car.position.set(s.x, 0, s.z); const y = 1.82 - s.d * 0.78; c.head.position.y = y; c.rod.scale.y = 1.86 - y; c.rod.position.y = (1.86 + y) / 2;
  for (const p of c.prongs) p.rotation.x = -0.15 - s.o * 0.55;
}

// ── 가챠 ──
const GACHA_COLS = ['#ff6fae', '#5ad1ff', '#ffd23e', '#9b7bff', '#59e39a', '#ff8a4c'];
function gachaArt(i) {
  return tex(256, 128, (x, w, h) => { const c = GACHA_COLS[i % 6]; x.fillStyle = c; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.25)'; for (let k = 0; k < 8; k++) { x.beginPath(); x.arc(k * 40, 110, 26, 0, TAU); x.fill(); }
    x.fillStyle = '#fff'; x.font = '900 42px Impact, sans-serif'; x.textAlign = 'center'; x.fillText('GACHA', w / 2, 56); x.font = '800 20px Inter, sans-serif'; x.fillText(['EP 친구들', '우주 시리즈', '럭키 캣', '꿈의 동물', '공룡 시대', '유령 파티'][i % 6], w / 2, 92); });
}
function buildGacha(sp, lp, m, i) {
  const g = grp(sp, m), L = grp(lp, m), y0 = m.y0 || 0, r = rng(300 + i), col = GACHA_COLS[i % 6];
  box(g, 0.62, 0.56, 0.5, whiteM(), 0, y0 + 0.28, 0); box(g, 0.64, 0.03, 0.52, mat('gc' + col, () => M(col, { rough: 0.4 })), 0, y0 + 0.565, 0);
  // 위 창 안 캡슐
  box(g, 0.52, 0.22, 0.02, blackM(), 0, y0 + 0.43, 0.24); plane(g, 0.48, 0.18, glassM(), 0, y0 + 0.43, 0.256).renderOrder = 4;
  const capG = new THREE.SphereGeometry(0.04, 10, 8);
  for (let k = 0; k < 14; k++) { const c = new THREE.Mesh(capG, mat('cap' + (k % 6), () => M(GACHA_COLS[k % 6], { rough: 0.25 }))); c.position.set(-0.2 + (k % 7) * 0.066 + (r() - 0.5) * 0.01, y0 + 0.37 + Math.floor(k / 7) * 0.07, 0.17 + (r() - 0.5) * 0.04); g.add(c); }
  plane(g, 0.5, 0.25, new THREE.MeshBasicMaterial({ map: gachaArt(i), toneMapped: false }), 0, y0 + 0.7, 0.01).visible = false;
  // 손잡이(둥근 흰 판 + 막대) · 캡슐 나오는 곳
  box(g, 0.14, 0.1, 0.03, blackM(), 0.17, y0 + 0.1, 0.25); box(g, 0.13, 0.03, 0.05, mat('flapW', () => M('#dcdce4', { rough: 0.3 })), 0.17, y0 + 0.07, 0.265);
  box(g, 0.13, 0.05, 0.02, mat('price', () => M('#ffe24d', { emissive: '#7a6a00', ei: 0.3 })), -0.18, y0 + 0.1, 0.252);
  const knob = new THREE.Group(); knob.position.set(-0.02, y0 + 0.2, 0.26); L.add(knob);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 24), whiteM()); disc.rotation.x = HP; knob.add(disc);
  box(knob, 0.13, 0.03, 0.035, mat('knobbar', () => M('#e8e8ee', { rough: 0.3 })), 0, 0, 0.03);
  const cap = new THREE.Group(); cap.visible = false; L.add(cap);
  const half = (c, s) => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8, 0, TAU, 0, HP), c); h.rotation.x = s > 0 ? 0 : Math.PI; cap.add(h); return h; };
  const top = half(mat('capT', () => M('#ffffff', { rough: 0.2, transparent: true, opacity: 0.6 })), 1), bot = half(M(col, { rough: 0.25 }), -1);
  return { k: 'gacha', m, knob, cap, top, bot, y0, col, spin: 0, capT: -1 };
}
// 가챠 판(위 그림 판): 3열 2단 묶음에 하나
function gachaTop(sp, m, n, i) {
  const g = grp(sp, m); box(g, n * 0.66, 0.36, 0.08, whiteM(), 0, m.y, -0.2);
  plane(g, n * 0.66 - 0.06, 0.3, new THREE.MeshBasicMaterial({ map: gachaArt(i), toneMapped: false }), 0, m.y, -0.155);
}

// ── 화면 달린 기계(레이싱·격투·댄스) 화면: 기본은 데모 화면, 하는 중이면 게임 화면 ──
function screen(p, w, h, x, y, z, rx = 0) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = plane(p, w, h, new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), x, y, z); s.rotation.x = rx; return { cv, t, mesh: s };
}
function attract(sc, kind, t, who) {
  const x = sc.cv.getContext('2d'), w = 256, h = 192;
  if (kind === 'race') { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b1446'); g.addColorStop(0.5, '#ff5e8a'); g.addColorStop(0.5, '#368a41'); g.addColorStop(1, '#2d7536'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#555'; x.beginPath(); x.moveTo(w / 2 - 6, h / 2); x.lineTo(w / 2 + 6, h / 2); x.lineTo(w * 0.95, h); x.lineTo(w * 0.05, h); x.fill();
    x.fillStyle = '#fff'; for (let k = 0; k < 6; k++) { const v = ((k + t * 3) % 6) / 6, y = h / 2 + v * v * h / 2; x.fillRect(w / 2 - 1 - v * 4, y, 2 + v * 8, 4 + v * 10); }
    x.fillStyle = '#0b5394'; x.fillRect(w / 2 - 26 + Math.sin(t * 1.3) * 20, h - 36, 52, 26); }
  else if (kind === 'fight') { x.fillStyle = '#20103d'; x.fillRect(0, 0, w, h); x.fillStyle = '#5a4a6e'; x.fillRect(0, 150, w, 42);
    for (const [cx, c, s] of [[90 + Math.sin(t * 2) * 14, '#1e88e5', 1], [170 - Math.sin(t * 2.3) * 14, '#e53935', -1]]) { x.fillStyle = c; x.fillRect(cx - 12, 100, 24, 34); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, 88, 13, 0, TAU); x.fill(); x.fillStyle = '#111'; x.fillRect(cx - 8, 134, 6, 18); x.fillRect(cx + 2, 134, 6, 18); x.fillStyle = c; x.fillRect(cx + s * 8, 108, s * 22, 7); }
    x.fillStyle = '#ffe24d'; x.fillRect(10, 10, 100, 8); x.fillRect(146, 10, 100, 8); }
  else { x.fillStyle = '#0d0221'; x.fillRect(0, 0, w, h); const C = ['#ff3ea5', '#3ec8ff', '#3eff8b', '#ffd23e'];
    for (let l = 0; l < 4; l++) { x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 2; x.strokeRect(58 + l * 38, 16, 26, 26); for (let k = 0; k < 3; k++) { const y = ((t * 60 + k * 70 + l * 37) % 190); x.fillStyle = C[l]; x.fillRect(60 + l * 38, 190 - y, 22, 22); } } }
  x.textAlign = 'center'; x.font = '900 22px Impact, sans-serif'; x.fillStyle = '#ffe24d'; x.strokeStyle = '#000'; x.lineWidth = 4;
  const T = who ? 'PLAYING' : (Math.floor(t * 2) % 2 ? 'PRESS START' : { race: 'EP RACING 3D', fight: 'EP FIGHTERS', dance: 'EP DANCE' }[kind]);
  x.strokeText(T, w / 2, h / 2 + 10); x.fillText(T, w / 2, h / 2 + 10); sc.t.needsUpdate = true;
}

// 레이싱(앉는 의자 + 핸들)
function buildRacer(sp, lp, m, i) {
  const g = grp(sp, m), col = i % 2 ? '#1e66d6' : '#d62a2a', cM = mat('rc' + col, () => M(col, { rough: 0.3, metal: 0.2 }));
  box(g, 1.3, 2.0, 0.8, blackM(), 0, 1.0, -0.6); box(g, 1.34, 0.36, 0.84, cM, 0, 2.18, -0.6); for (const s of [-1, 1]) box(g, 0.06, 2.0, 0.82, cM, s * 0.66, 1.0, -0.6);
  signPlane(g, 'EP RACING 3D', 1.2, 0.3, 0, 2.18, -0.175, { glow: '#ffe600', fg: '#fff', w: 512, h: 128, font: 'italic 900 70px Impact, sans-serif' });
  const sc = screen(g, 1.04, 0.78, 0, 1.38, -0.19, -0.08);
  box(g, 1.1, 0.5, 0.5, cM, 0, 0.7, 0.05); const dash = box(g, 1.1, 0.08, 0.55, blackM(), 0, 0.97, 0.05); dash.rotation.x = -0.15;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 8, 24), blackM()); wheel.position.set(0, 1.08, 0.3); wheel.rotation.x = -0.5; g.add(wheel); box(g, 0.3, 0.03, 0.02, blackM(), 0, 1.08, 0.3).rotation.x = -0.5;
  for (const s of [-1, 1]) box(g, 0.1, 0.03, 0.18, chrome(), s * 0.12, 0.12, 0.5).rotation.x = -0.4;
  box(g, 1.1, 0.12, 1.4, blackM(), 0, 0.06, 0.9); // 받침
  const seat = new THREE.Group(); seat.position.set(0, 0, 1.15); g.add(seat);
  box(seat, 0.56, 0.16, 0.56, cM, 0, 0.5, 0); const back = box(seat, 0.56, 0.75, 0.14, cM, 0, 0.9, 0.3); back.rotation.x = -0.2; box(seat, 0.6, 0.34, 0.6, blackM(), 0, 0.26, 0);
  for (const s of [-1, 1]) box(seat, 0.06, 0.18, 0.5, cM, s * 0.3, 0.64, 0.02);
  return { k: 'race', m, sc, seatL: { lx: 0, lz: 1.12 } };
}
// 대전 격투(서서 하는 업라이트)
function sideArt(c1) { return tex(256, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, c1); g.addColorStop(1, '#1b0f33'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = '#ffe24d'; x.lineWidth = 6; for (let k = 0; k < 5; k++) { x.beginPath(); x.moveTo(0, 120 + k * 70); x.lineTo(w, 60 + k * 70); x.stroke(); } x.save(); x.translate(w / 2, h / 2); x.rotate(-HP); x.font = '900 64px Impact, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.fillText('EP FIGHTERS', 0, 20); x.restore(); }); }
function buildFighter(sp, lp, m, i) {
  const g = grp(sp, m), col = i % 2 ? '#ff2f6d' : '#7c5cff', cM = mat('ft' + col, () => M(col, { rough: 0.35 })), art = mat('fta' + col, () => new THREE.MeshStandardMaterial({ map: sideArt(col), roughness: 0.5 }));
  for (const s of [-1, 1]) box(g, 0.05, 1.95, 0.8, art, s * 0.43, 0.975, -0.1);
  box(g, 0.82, 1.95, 0.05, blackM(), 0, 0.975, -0.48); box(g, 0.82, 0.8, 0.4, blackM(), 0, 0.4, -0.05); box(g, 0.82, 0.04, 0.36, cM, 0, 0.82, 0.02);
  const cp = box(g, 0.86, 0.08, 0.34, blackM(), 0, 0.9, 0.18); cp.rotation.x = 0.18;
  for (const s of [-1, 1]) { cyl(g, 0.01, 0.01, 0.08, chrome(), s * 0.24 - 0.08, 0.98, 0.17, 6); const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), mat('red', () => M('#e53935', { rough: 0.25 }))); b.position.set(s * 0.24 - 0.08, 1.03, 0.17); g.add(b);
    for (let k = 0; k < 6; k++) cyl(g, 0.018, 0.018, 0.02, mat('fb' + k, () => M(['#ffe24d', '#20c8ff', '#ff4fa3'][k % 3], { emissive: ['#7a6a00', '#005a7a', '#7a0040'][k % 3], ei: 0.6 })), s * 0.24 + 0.02 + (k % 3) * 0.05, 0.97 + Math.floor(k / 3) * 0.0, 0.14 + Math.floor(k / 3) * 0.06, 10); }
  const sc = screen(g, 0.66, 0.5, 0, 1.33, -0.02, -0.25); box(g, 0.78, 0.66, 0.04, blackM(), 0, 1.33, -0.05).rotation.x = -0.25;
  box(g, 0.86, 0.32, 0.5, cM, 0, 1.8, -0.2); signPlane(g, 'EP FIGHTERS', 0.78, 0.22, 0, 1.8, 0.052, { glow: '#ff2fd6', w: 512, h: 128, font: '900 74px Impact, sans-serif' });
  return { k: 'fight', m, sc };
}
// 댄스(뒤에 화면·스피커, 앞에 발판)
function arrowTex(dir, c) { return tex(128, 128, (x, w, h) => { x.fillStyle = '#1a1030'; x.fillRect(0, 0, w, h); x.translate(64, 64); x.rotate([HP, Math.PI, 0, -HP][dir]); x.beginPath(); x.moveTo(0, -44); x.lineTo(40, -2); x.lineTo(17, -2); x.lineTo(17, 40); x.lineTo(-17, 40); x.lineTo(-17, -2); x.lineTo(-40, -2); x.closePath(); x.shadowColor = c; x.shadowBlur = 16; x.fillStyle = c; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke(); }); }
function buildDance(sp, lp, m, i) {
  const g = grp(sp, m), L = grp(lp, m);
  box(g, 2.0, 2.3, 0.7, blackM(), 0, 1.15, -0.5); box(g, 2.04, 0.4, 0.74, mat('dnc', () => M('#ff2fd6', { rough: 0.3, emissive: '#5a0050', ei: 0.4 })), 0, 2.45, -0.5);
  signPlane(g, 'EP DANCE', 1.8, 0.36, 0, 2.45, -0.125, { glow: '#00e5ff', w: 512, h: 128, font: '900 84px Impact, sans-serif' });
  const sc = screen(g, 1.1, 0.82, 0, 1.55, -0.14);
  for (const s of [-1, 1]) { box(g, 0.4, 0.9, 0.4, blackM(), s * 0.78, 0.65, -0.1); for (const y of [0.4, 0.85]) { const sp2 = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), mat('spk', () => M('#2a2a2a', { rough: 0.9 }))); sp2.position.set(s * 0.78, y, 0.105); g.add(sp2); } }
  // 발판 2.0×2.0(높이 0.15): 4화살표 + 모서리 + 뒤 안전 손잡이
  box(g, 2.0, 0.15, 2.0, mat('stage', () => M('#c0c4cc', { rough: 0.3, metal: 0.6 })), 0, 0.075, 1.15);
  const pads = [];
  [[0, -1, 2], [-1, 0, 0], [1, 0, 3], [0, 1, 1]].forEach(([cx, cz, dir]) => { const c = ['#ff3ea5', '#3ec8ff', '#3eff8b', '#ffd23e'][dir]; const p = plane(L, 0.58, 0.58, new THREE.MeshBasicMaterial({ map: arrowTex(dir, c), toneMapped: false }), cx * 0.62, 0.155, 1.15 + cz * 0.62); p.rotation.x = -HP; pads.push(p); });
  for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const p = plane(g, 0.56, 0.56, mat('padc', () => M('#2a2440', { rough: 0.5 })), cx * 0.62, 0.153, 1.15 + cz * 0.62); p.rotation.x = -HP; }
  for (const s of [-1, 1]) cyl(g, 0.025, 0.025, 1.0, chrome(), s * 0.95, 0.65, 2.05, 8); const bar = cyl(g, 0.025, 0.025, 1.9, chrome(), 0, 1.15, 2.05, 8); bar.rotation.z = HP;
  return { k: 'dance', m, sc, pads, stand: { lx: 0, lz: 1.15 } };
}
// 펀치 머신(점수판 + 앞으로 튀어나오는 빨간 패드)
function buildBoxer(sp, lp, m, i) {
  const g = grp(sp, m), L = grp(lp, m), red = mat('bxr', () => M('#e02424', { rough: 0.35 }));
  box(g, 0.9, 2.3, 0.6, blackM(), 0, 1.15, -0.2); for (const s of [-1, 1]) box(g, 0.05, 2.3, 0.62, red, s * 0.46, 1.15, -0.2);
  box(g, 0.94, 0.42, 0.64, red, 0, 2.5, -0.2); signPlane(g, 'BOXER', 0.86, 0.3, 0, 2.5, 0.125, { glow: '#ffe600', w: 512, h: 128, font: '900 90px Impact, sans-serif' });
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  plane(g, 0.72, 0.27, new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), 0, 2.02, 0.105);
  box(g, 0.9, 0.1, 0.8, chrome(), 0, 0.05, 0.45); // 발판
  const arm = new THREE.Group(); arm.position.set(0, 1.95, 0.12); L.add(arm); // 위 경첩에서 매달린 패드
  box(arm, 0.06, 0.5, 0.06, chrome(), 0, -0.25, 0);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 24), red); pad.rotation.x = HP; pad.position.set(0, -0.56, 0.02); arm.add(pad);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), mat('bxf', () => M('#ffffff', { rough: 0.5 }))); face.position.set(0, -0.56, 0.081); arm.add(face);
  const out = { k: 'boxer', m, arm, cv, t, score: 0, shown: 0, hiT: 0, swing: 0 }; drawBox(out, 0); return out;
}
function drawBox(b, v) { const x = b.cv.getContext('2d'); x.fillStyle = '#100'; x.fillRect(0, 0, 256, 96); x.font = '900 76px "Courier New", monospace'; x.textAlign = 'right'; x.fillStyle = 'rgba(255,60,20,.15)'; x.fillText('888', 240, 78); x.fillStyle = '#ff4a1a'; x.shadowColor = '#ff4a1a'; x.shadowBlur = 10; x.fillText(String(Math.round(v)).padStart(3, ' '), 240, 78); x.shadowBlur = 0; b.t.needsUpdate = true; }
// 핀볼(장식: 빛나는 판 + 뒤판)
function pinArt(i) { return tex(256, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ['#2b0b52', '#062a52'][i % 2]); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, w, h); const r = rng(9 + i);
  for (let k = 0; k < 7; k++) { x.strokeStyle = ['#ff2fd6', '#00e5ff', '#ffe600'][k % 3]; x.lineWidth = 6; x.beginPath(); x.arc(40 + r() * 176, 60 + r() * 300, 16 + r() * 20, 0, TAU); x.stroke(); }
  x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.moveTo(30, 420); x.lineTo(110, 470); x.moveTo(226, 420); x.lineTo(146, 470); x.stroke(); x.font = '900 44px Impact'; x.fillStyle = '#ffe600'; x.textAlign = 'center'; x.fillText(['GALAXY', 'TURBO'][i % 2], w / 2, 250); }); }
function buildPinball(sp, m, i) {
  const g = grp(sp, m), col = ['#ff2fd6', '#00b8ff'][i % 2], cM = mat('pb' + col, () => M(col, { rough: 0.35, metal: 0.3 }));
  const top = box(g, 0.72, 0.14, 1.38, cM, 0, 0.92, 0.1); top.rotation.x = 0.1;
  const pf = plane(g, 0.64, 1.3, new THREE.MeshBasicMaterial({ map: pinArt(i), toneMapped: false }), 0, 1.0, 0.1); pf.rotation.x = -HP + 0.1;
  for (const [x, z] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.7], [0.3, 0.7]]) box(g, 0.06, 0.86, 0.06, chrome(), x, 0.43, z);
  box(g, 0.72, 0.9, 0.16, cM, 0, 1.45, -0.62); plane(g, 0.62, 0.7, new THREE.MeshBasicMaterial({ map: pinArt(i + 1), toneMapped: false }), 0, 1.45, -0.538);
}
// 에어하키(퍽이 혼자 오감)
function buildHockey(sp, lp, m) {
  const g = grp(sp, m), L = grp(lp, m);
  box(g, 1.3, 0.7, 2.3, mat('hkb', () => M('#1e3a8a', { rough: 0.4 })), 0, 0.4, 0);
  const t = plane(g, 1.2, 2.2, mat('hkt', () => new THREE.MeshStandardMaterial({ map: tex(128, 256, (x, w, h) => { x.fillStyle = '#f4f8ff'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 400; i++) x.fillRect((i % 16) * 8 + 4, Math.floor(i / 16) * 10 + 4, 2, 2); x.strokeStyle = '#e53935'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke(); x.strokeStyle = '#1e66d6'; x.beginPath(); x.arc(w / 2, h / 2, 26, 0, TAU); x.stroke(); x.beginPath(); x.arc(w / 2, 0, 34, 0, Math.PI); x.stroke(); x.beginPath(); x.arc(w / 2, h, 34, Math.PI, TAU); x.stroke(); }), roughness: 0.2 })), 0, 0.76, 0); t.rotation.x = -HP;
  for (const s of [-1, 1]) { box(g, 0.06, 0.1, 2.3, mat('hkr', () => M('#e8edf5', { rough: 0.3 })), s * 0.63, 0.8, 0); box(g, 1.3, 0.1, 0.06, mat('hkr', () => M('#e8edf5', { rough: 0.3 })), 0, 0.8, s * 1.13); box(g, 0.3, 0.04, 0.08, blackM(), 0, 0.76, s * 1.12); }
  const puck = cyl(L, 0.04, 0.04, 0.015, mat('puck', () => M('#ff2b2b', { emissive: '#600', ei: 0.5 })), 0, 0.775, 0, 16);
  const mal = [-1, 1].map((s) => { const q = cyl(L, 0.06, 0.06, 0.03, mat('mal' + s, () => M(s < 0 ? '#e53935' : '#1e66d6', { rough: 0.3 })), 0, 0.785, s * 0.85, 16); cyl(q, 0.025, 0.03, 0.06, q.material, 0, 0.04, 0, 12); return q; });
  return { k: 'hockey', m, puck, mal };
}
// 네컷 사진기(분홍 부스): 앞이 열려 있고 안쪽 벽에 카메라·링 조명·화면
function buildBooth(sp, lp, m) {
  const g = grp(sp, m), pink = mat('booth', () => M('#ff8fc8', { rough: 0.45 })), pinkD = mat('boothD', () => M('#e0609f', { rough: 0.5 }));
  const BW = 2.0, BD = 1.8, BH = 2.4;
  box(g, BW, BH, 0.08, pink, 0, BH / 2, -BD / 2); for (const s of [-1, 1]) box(g, 0.08, BH, BD, pink, s * BW / 2, BH / 2, 0); box(g, BW + 0.08, 0.12, BD + 0.08, pinkD, 0, BH + 0.06, 0);
  box(g, BW, 0.4, 0.08, pinkD, 0, BH - 0.2, BD / 2); // 앞 윗판
  signPlane(g, 'PHOTO 4CUT', 1.7, 0.32, 0, BH - 0.2, BD / 2 + 0.045, { glow: '#ff2fd6', fg: '#fff', w: 512, h: 96, font: '900 64px Impact, sans-serif' });
  // 반쯤 걷은 커튼(앞 왼쪽)
  const cur = mat('curt', () => new THREE.MeshStandardMaterial({ map: tex(256, 64, (x, w, h) => { const g2 = x.createLinearGradient(0, 0, w, 0); for (let k = 0; k <= 16; k++) g2.addColorStop(k / 16, k % 2 ? '#b02a6e' : '#d8478c'); x.fillStyle = g2; x.fillRect(0, 0, w, h); }), roughness: 0.9, side: THREE.DoubleSide }));
  plane(g, 0.7, 1.95, cur, -BW / 2 + 0.38, 1.02, BD / 2 - 0.05);
  cyl(g, 0.012, 0.012, BW, chrome(), 0, 2.0, BD / 2 - 0.05, 6).rotation.z = HP;
  // 안쪽: 뒷벽 = 배경(분홍 별 무늬), 카메라는 앞 윗판 안쪽에서 의자를 봄 → 사진 배경이 뒷벽
  const bg = plane(g, BW - 0.1, BH - 0.4, new THREE.MeshStandardMaterial({ map: tex(256, 256, (x, w, h) => { x.fillStyle = '#ffe3f1'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffb3d6'; for (let i = 0; i < 40; i++) { const cx = (i * 53) % w, cy = (i * 97) % h; x.beginPath(); for (let j = 0; j <= 10; j++) { const a = j * Math.PI / 5 - HP, rr = j % 2 ? 4 : 10; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.fill(); } }), roughness: 0.9 }), 0, BH / 2 - 0.1, -BD / 2 + 0.05);
  bg.material.emissive = new THREE.Color('#ffd0e6'); bg.material.emissiveIntensity = 0.35;
  box(g, 1.2, 0.42, 0.24, pinkD, 0, 0.21, -BD / 2 + 0.16); // 뒤 낮은 단
  // 카메라 판(앞 윗판 안쪽, 의자를 향함): 링 조명 + 렌즈 + 작은 화면
  const cam = new THREE.Group(); cam.position.set(0, 1.55, BD / 2 - 0.12); cam.rotation.y = Math.PI; g.add(cam);
  box(cam, 0.6, 0.5, 0.06, blackM(), 0, 0, 0); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 32), basic('#fff6fb')); ring.position.z = 0.04; cam.add(ring);
  cyl(cam, 0.04, 0.04, 0.05, mat('lens', () => M('#0a0a12', { rough: 0.1, metal: 0.6 })), 0, 0, 0.05, 16).rotation.x = HP;
  return { k: 'booth', m, BW, BD, camL: { lx: 0, y: 1.5, lz: BD / 2 - 0.18 } };
}

// ── 바깥 ──
function* exterior(g, dyn) {
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex(PURPLE, [8, 3]), roughness: 0.75 }), deep = M('#3d2a6e', { rough: 0.6 }), E = W - 0.03;
  const WX0 = 3.1, WX1 = 13.4, WY0 = 0.9, WY1 = 3.7;
  for (const s of [-1, 1]) { const seg = (a, b, y0, y1) => box(g, b - a, y1 - y0, 0.4, wallM, s * (a + b) / 2, (y0 + y1) / 2, -0.2); seg(DOOR + 0.1, WX0, 0, H); seg(WX1, E, 0, H); seg(WX0, WX1, 0, WY0); seg(WX0, WX1, WY1, H); yield; } yield;
  box(g, 2 * DOOR + 0.2, H - 3.2, 0.4, wallM, 0, 3.2 + (H - 3.2) / 2, -0.2);
  box(g, 0.4, H, D - 0.4, wallM, -E + 0.2, H / 2, -D / 2 - 0.2); box(g, 0.4, H, D - 0.4, wallM, E - 0.2, H / 2, -D / 2 - 0.2); box(g, 2 * E - 0.8, H, 0.4, wallM, 0, H / 2, -D + 0.2);
  box(g, 2 * E - 0.02, 0.3, D - 0.42, M('#2a1d48'), 0, H + 0.15, -D / 2 - 0.21);
  box(g, 2 * E + 0.04, 0.5, 0.5, deep, 0, H + 0.0, 0.05); for (const sd of [-1, 1]) { const a = DOOR + 0.14, b = E + 0.02; box(g, b - a, 0.45, 0.46, deep, sd * (a + b) / 2, 0.225, 0.03); yield; } yield; // 위 처마·아래 밑단(문 자리는 비움: 턱 없음)
  // 전구 띠(위) + 양옆 세로 네온 관(분홍·하늘)
  const bulbs = [], bm = new THREE.MeshBasicMaterial({ color: '#fff1b0', toneMapped: false }), bm2 = new THREE.MeshBasicMaterial({ color: '#6b5a30', toneMapped: false }), bg = new THREE.SphereGeometry(0.07, 8, 6);
  for (let i = 0; i < 48; i++) { const b = new THREE.Mesh(bg, i % 2 ? bm : bm2); b.position.set(-E + 0.3 + i * (2 * E - 0.6) / 47, H - 0.32, 0.32); dyn.add(b); bulbs.push(b); yield; } yield;
  for (const s of [-1, 1]) for (const [dx, c] of [[0, '#ff2fd6'], [0.28, '#00e5ff']]) { box(dyn, 0.07, H - 1.2, 0.07, basic(c), s * (E - 0.35 - dx), (H - 0.6) / 2, 0.06); } yield;
  // 큰 흰 네온 ARCADE(굵은 세로로 긴 글자: Bebas 느낌으로 가로를 줄임)
  const neon = (glow) => tex(1024, 256, (x, w, h) => {
    x.translate(w / 2, h / 2 + 8); x.scale(0.78, 1); x.font = '900 230px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (glow) { x.shadowColor = '#ff2fd6'; x.shadowBlur = 60; x.strokeStyle = 'rgba(255,70,220,.9)'; x.lineWidth = 34; x.strokeText('ARCADE', 0, 0); x.shadowBlur = 30; x.lineWidth = 18; x.strokeText('ARCADE', 0, 0); return; }
    x.shadowColor = '#ff7ae6'; x.shadowBlur = 18; x.fillStyle = '#ffffff'; x.fillText('ARCADE', 0, 0); x.shadowBlur = 0; x.strokeStyle = 'rgba(255,190,245,.9)'; x.lineWidth = 3; x.strokeText('ARCADE', 0, 0);
  });
  const halo = plane(dyn, 21, 5.25, neonMat(neon(true), 0.55), 0, 6.3, 0.18); yield; halo.renderOrder = 3;
  plane(dyn, 19, 4.75, new THREE.MeshBasicMaterial({ map: neon(false), transparent: true, toneMapped: false, depthWrite: false }), 0, 6.3, 0.2).renderOrder = 4;
  for (let i = 0; i < 12; i++) { box(g, 0.05, 0.05, 0.16, chrome(), -8 + i * 16 / 11, 6.3 + (i % 2 ? 1.4 : -1.4), 0.1); yield; } yield;
  // 양옆 네온 그림: 조이스틱·별
  const art = (k) => tex(256, 256, (x, w, h) => { x.lineCap = 'round'; x.lineJoin = 'round'; const tube = (c, lw, f) => { x.shadowColor = c; x.shadowBlur = 20; x.strokeStyle = c; x.lineWidth = lw; f(); x.stroke(); x.shadowBlur = 0; x.strokeStyle = '#fff'; x.lineWidth = lw * 0.35; f(); x.stroke(); };
    if (k === 0) { tube('#00e5ff', 10, () => { x.beginPath(); x.roundRect(50, 150, 156, 60, 14); }); tube('#ff2fd6', 10, () => { x.beginPath(); x.moveTo(100, 150); x.lineTo(100, 80); }); tube('#ffe600', 10, () => { x.beginPath(); x.arc(100, 66, 22, 0, TAU); }); tube('#39ff14', 8, () => { x.beginPath(); x.arc(160, 180, 12, 0, TAU); }); }
    else tube('#ffe600', 10, () => { x.beginPath(); for (let j = 0; j <= 10; j++) { const a = j * Math.PI / 5 - HP, rr = j % 2 ? 40 : 95; x.lineTo(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr); } }); });
  for (const [s, k] of [[-1, 0], [1, 1]]) { plane(dyn, 2.6, 2.6, neonMat(art(k)), s * 12.4, 6.3, 0.18).renderOrder = 3; yield; } yield;
  // 문: 크롬 틀 + 통유리 미닫이 2짝 + 위 OPEN 네온
  for (const s of [-1, 1]) { box(g, 0.16, 3.2, 0.3, chrome(), s * (DOOR + 0.06), 1.6, 0.02); yield; } yield; box(g, 2 * DOOR + 0.3, 0.16, 0.3, chrome(), 0, 3.2, 0.02);
  signPlane(dyn, 'OPEN  24H', 2.4, 0.42, 0, 3.6, 0.2, { glow: '#39ff14', fg: '#eaffea', w: 512, h: 96, font: '900 60px Impact, sans-serif' });
  const leaves = [];
  for (const s of [-1, 1]) { const lf = new THREE.Group(); lf.position.set(s * DOOR / 2, 0, -0.2); dyn.add(lf); leaves.push({ g: lf, s }); box(lf, DOOR, 3.0, 0.06, glassM(), 0, 1.5, 0).renderOrder = 4; for (const y of [0.05, 2.95]) box(lf, DOOR, 0.1, 0.08, blackM(), 0, y, 0); for (const x of [-DOOR / 2 + 0.05, DOOR / 2 - 0.05]) box(lf, 0.1, 3.0, 0.08, blackM(), x, 1.5, 0); box(lf, 0.04, 0.9, 0.06, chrome(), -s * (DOOR / 2 - 0.18), 1.2, 0.07); yield; } yield;
  for (const s of [-1, 1]) { const cx = s * (WX0 + WX1) / 2; plane(g, WX1 - WX0, WY1 - WY0, glassM(), cx, (WY0 + WY1) / 2, -0.05).renderOrder = 4; for (const y of [WY0, WY1]) box(g, WX1 - WX0 + 0.1, 0.12, 0.16, chrome(), cx, y, 0.06); for (const k of [-1, 0, 1]) box(g, 0.08, WY1 - WY0, 0.14, chrome(), cx + k * (WX1 - WX0) / 3, (WY0 + WY1) / 2, 0.06); yield; } yield;
  // 바닥 앞 깔판(보라·흰 줄)
  const mt = plane(g, 4.2, 1.2, M('#3d2a6e', { rough: 0.9 }), 0, 0.015, 0.75); mt.rotation.x = -HP;
  return { leaves, bulbs, halo };
}

// ── 안 ──
function* interior(g, L, M2) {
  const rects = [], seats = [], mach = [];
  const fl = plane(g, 2 * IW, D - 0.8, new THREE.MeshStandardMaterial({ map: carpetTex(), roughness: 0.95 }), 0, 0.02, -D / 2 - 0.2); fl.rotation.x = -HP;
  const ce = plane(g, 2 * IW, D - 0.8, M('#0b0816', { rough: 0.9 }), 0, GH, -D / 2 - 0.2); ce.rotation.x = HP;
  const wM = new THREE.MeshStandardMaterial({ map: wallTex('#3a2566', [6, 2]), roughness: 0.8, emissive: '#1a0f33', emissiveIntensity: 0.6 });
  plane(g, D - 0.8, GH, wM, -IW, GH / 2, -D / 2 - 0.2, HP); plane(g, D - 0.8, GH, wM, IW, GH / 2, -D / 2 - 0.2, -HP); yield; plane(g, 2 * IW, GH, wM, 0, GH / 2, -D + 0.45);
  for (const s of [-1, 1]) { box(g, 0.25, GH, 0.2, wM, s * (DOOR + 0.2), GH / 2, -0.5); yield; } yield;
  plane(g, 2 * IW, GH - 3.3, wM, 0, 3.3 + (GH - 3.3) / 2, -0.42);
  // 벽 네온 줄(두 줄) + 천장 LED 고리
  const NC = ['#ff2fd6', '#00e5ff'];
  NC.forEach((c, k) => { const y = 3.4 + k * 0.35; box(g, 0.05, 0.05, D - 1, basic(c), -IW + 0.03, y, -D / 2 - 0.2); box(g, 0.05, 0.05, D - 1, basic(c), IW - 0.03, y, -D / 2 - 0.2); box(g, 2 * IW - 0.1, 0.05, 0.05, basic(c), 0, y, -D + 0.48); });
  const ringG = new THREE.TorusGeometry(0.7, 0.05, 6, 32);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const r = new THREE.Mesh(ringG, basic(['#f2eaff', '#ffd0f5', '#cff6ff'][(i + j) % 3])); r.rotation.x = HP; r.position.set(-9 + i * 6, GH - 0.06, -4 - j * 5.6); g.add(r); } yield;
  // 벽 네온 그림
  const neonArt = (t, c) => tex(512, 160, (x, w, h) => { x.font = 'italic 900 96px Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = c; x.shadowBlur = 24; x.strokeStyle = c; x.lineWidth = 10; x.strokeText(t, w / 2, h / 2); x.shadowBlur = 0; x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeText(t, w / 2, h / 2); });
  plane(g, 5, 1.56, neonMat(neonArt('GAME ON', '#00e5ff')), 0, 4.3, -D + 0.5).renderOrder = 3;
  plane(g, 4, 1.25, neonMat(neonArt('PLAY!', '#ff2fd6')), -IW + 0.06, 4.4, -15, HP).renderOrder = 3; yield;
  plane(g, 4, 1.25, neonMat(neonArt('HIGH SCORE', '#ffe600')), IW - 0.06, 4.4, -10, -HP).renderOrder = 3;
  const add = (o, fr) => { mach.push(o); if (fr) rects.push(fr); return o; };
  // 왼쪽 벽: 가챠 5(앞) + 인형뽑기 4(뒤), 오른쪽(+x)을 봄
  for (let k = 0; k < 5; k++) { const m = { x: -IW + 0.3, z: -2.0 - k * 0.68, ry: HP }; add(buildGacha(g, L, m, k + 6), footRect(m, 0.33, 0.28)); yield; } yield;
  for (let k = 0; k < 4; k++) { const m = { x: -IW + 0.55, z: -6.6 - k * 1.25, ry: HP }; add(buildClaw(g, L, m, k + 2), footRect(m, 0.52, 0.52, 0.06)); yield; } yield;
  // 뒷벽(앞(+z)을 봄): 레이싱 2·펀치·댄스
  for (let k = 0; k < 2; k++) { const m = { x: -9.6 + k * 1.6, z: -D + 1.4, ry: 0 }; const o = add(buildRacer(g, L, m, k), footRect(m, 0.68, 0.45, -0.55)); rects.push(footRect(m, 0.58, 0.32, 1.15));
    const w = toB(m, 0, 1.12); seats.push({ id: 'ar:rc:' + k, ...Fm.toW(w.x, w.z), ry: Fm.ryW(m.ry + Math.PI), y: 0.1 }); o.seat = 'ar:rc:' + k; yield; } yield;
  { const m = { x: -4.4, z: -D + 1.05, ry: 0 }; add(buildBoxer(g, L, m, 0), footRect(m, 0.47, 0.32, -0.2)); }
  { const m = { x: 1.0, z: -D + 1.4, ry: 0 }; const o = add(buildDance(g, L, m, 0), footRect(m, 1.0, 0.38, -0.5)); o.plat = rectB(m, -1, 1, 0.15, 2.15); }
  // 오른쪽 벽(왼쪽 -x 를 봄): 대전 격투 2 · 핀볼 2 · 네컷 부스(앞)
  for (let k = 0; k < 2; k++) { const m = { x: IW - 0.55, z: -21.5 + k * 1.0, ry: -HP }; add(buildFighter(g, L, m, k), footRect(m, 0.46, 0.5, -0.1)); yield; } yield;
  for (let k = 0; k < 2; k++) { const m = { x: IW - 0.85, z: -17.2 + k * 0.95, ry: -HP }; buildPinball(g, m, k); rects.push(footRect(m, 0.38, 0.75)); yield; } yield;
  let booth; { const m = { x: IW - 1.0, z: -4.0, ry: -HP }; booth = add(buildBooth(g, L, m)); // 부스 벽(앞은 열림)
    for (const [hw, hd, oz, ox] of [[1.04, 0.07, -0.9, 0], [0.05, 0.95, 0, -1.0], [0.05, 0.95, 0, 1.0]]) { rects.push(rectB(m, ox - hw, ox + hw, oz - hd, oz + hd)); yield; } yield;
    rects.push(rectB(m, -0.6, 0.6, -0.9, -0.62)); booth.inner = rectB(m, -0.9, 0.9, -0.62, 0.85); }
  // 가운데: 에어하키 2
  for (let k = 0; k < 2; k++) { const m = { x: -4.2 + k * 4.4, z: -15.5, ry: 0 }; add(buildHockey(g, L, m), footRect(m, 0.66, 1.16)); yield; } yield;
  // 경품 카운터(오른쪽 앞쪽, 입구를 봄) + 뒤 인형 선반 + 코인 교환기
  const PC = { x: 6.6, z: -10.6 };
  { const gm = M('#2a1d48', { rough: 0.4 }); box(g, 3.4, 1.0, 0.7, gm, PC.x, 0.5, PC.z); box(g, 3.5, 0.05, 0.8, M('#f0eaff', { rough: 0.2 }), PC.x, 1.02, PC.z);
    plane(g, 3.3, 0.7, glassM(), PC.x, 0.6, PC.z + 0.36).renderOrder = 4; box(g, 3.4, 0.06, 0.06, basic('#ff2fd6'), PC.x, 0.98, PC.z + 0.37);
    const r = rng(77); for (let k = 0; k < 7; k++) { const t = toyMesh(TOY_KEYS[k]); t.position.set(PC.x - 1.4 + k * 0.45, 0.5, PC.z + 0.05); t.scale.setScalar(1.6); g.add(t); yield; } yield;
    const SZ = PC.z - 1.7; for (const y of [0.55, 1.25, 1.95]) { box(g, 3.6, 0.05, 0.5, M('#f6f2ff', { rough: 0.4 }), PC.x, y, SZ); yield; } yield; for (const x of [-1.8, 1.8]) { box(g, 0.06, 2.4, 0.5, M('#f6f2ff'), PC.x + x, 1.2, SZ); yield; } yield;
    for (const y of [0.58, 1.28, 1.98]) for (let k = 0; k < 7; k++) { const d = dollMesh(DOLL_KEYS[Math.floor(r() * DOLL_KEYS.length)]); d.scale.setScalar(1.0); d.position.set(PC.x - 1.5 + k * 0.5, y, SZ); d.rotation.y = (r() - 0.5) * 0.5; g.add(d); } yield;
    // 맨 위 큰 곰 인형
    const big = dollMesh('bear'); big.scale.setScalar(2.4); big.position.set(PC.x, 2.42, SZ); g.add(big);
    signPlane(g, 'PRIZE', 2.4, 0.6, PC.x, 3.25, SZ, { glow: '#ffe600', fg: '#fff', w: 512, h: 128, font: '900 96px Impact, sans-serif' });
    rects.push(Fm.rectW(PC.x - 1.75, PC.x + 1.75, PC.z - 0.4, PC.z + 0.4), Fm.rectW(PC.x - 1.85, PC.x + 1.85, SZ - 0.3, SZ + 0.3));
    // 코인 교환기
    const cm = { x: 3.0, z: -1.2, ry: Math.PI }; const cg = grp(g, cm); box(cg, 0.6, 1.7, 0.45, M('#ffcf33', { rough: 0.35, metal: 0.3 }), 0, 0.85, 0); yield; signPlane(cg, 'TOKEN', 0.5, 0.16, 0, 1.5, 0.23, { glow: '#ff7a1a', w: 256, h: 64, font: '900 50px Impact, sans-serif' }); box(cg, 0.3, 0.2, 0.03, blackM(), 0, 1.05, 0.23); box(cg, 0.2, 0.1, 0.06, chrome(), 0, 0.6, 0.24); rects.push(footRect(cm, 0.32, 0.25));
  }
  return { rects, seats, mach, booth, staffL: { lx: PC.x, lz: PC.z - 0.95 }, counterL: PC };
}

export function* buildArcade(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(AR.x, 0, AR.Z0); ext.rotation.y = Fm.ang; statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); dyn.rotation.y = Fm.ang; scene.add(dyn);
  const ex = yield* exterior(ext, dyn);
  // 인도 기계: 왼쪽 인형뽑기 2·오른쪽 가챠 6(3×2), 앞(공원)을 봄
  const outside = [], orects = [];
  for (let k = 0; k < 2; k++) { const m = { x: -11.2 + k * 1.3, z: 0.62, ry: 0 }; outside.push(buildClaw(ext, dyn, m, k)); orects.push(footRect(m, 0.52, 0.52, 0.06)); yield; } yield;
  for (let k = 0; k < 6; k++) { const m = { x: 8.6 + (k % 3) * 0.68, z: 0.42, ry: 0, y0: k < 3 ? 0.1 : 0.72 }; outside.push(buildGacha(ext, dyn, m, k)); yield; } yield;
  box(ext, 2.1, 0.1, 0.56, blackM(), 9.28, 0.05, 0.42); gachaTop(ext, { x: 9.28, z: 0.62, ry: 0, y: 1.55 }, 3, 2);
  orects.push(Fm.rectW(8.2, 10.4, 0.1, 0.75));
  const room = new THREE.Group(); room.position.copy(ext.position); room.rotation.y = Fm.ang; room.name = 'arcade'; scene.add(room);
  const inner = new THREE.Group(), live = new THREE.Group(); room.add(inner); room.add(live);
  const inn = yield* interior(inner, live);
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat);
  const staff = makeAvatar({ seed: 'ar-staff', look: { hs: 3, hc: 1, top: 3, tc: 7, bot: 1, bc: 2, bd: 0, ow: 0, ew: 0 } }); yield;
  { const w = Fm.toW(inn.staffL.lx, inn.staffL.lz); staff.g.position.set(w.x, 0, w.z); staff.g.rotation.y = Fm.ryW(0); scene.add(staff.g); }
  const mach = [...outside, ...inn.mach].map((o, i) => { o.i = i; const f = toB(o.m, 0, o.k === 'dance' ? 2.4 : o.k === 'race' ? 1.6 : o.k === 'booth' ? 0 : 0.9), c = toB(o.m, 0, 0); o.face = Fm.toW(f.x, f.z); o.c = { ...Fm.toW(c.x, c.z), y: o.k === 'gacha' ? (o.y0 || 0) + 0.25 : o.k === 'hockey' ? 0.8 : 1.15 }; o.ryW = Fm.ryW(o.m.ry); o.out = i < outside.length; return o; }); yield;
  const out = { seats: inn.seats, colliders: [], rects: [...Fm.wallRects(), ...inn.rects, ...orects, Fm.rectW(-W, -DOOR - 0.15, 0.2, 0.3), Fm.rectW(DOOR + 0.15, W, 0.2, 0.3)].filter(Boolean), labels: [{ n: '오락실', ...Fm.toW(0, -D / 2) }], rooms: [room], Fm, mach, staff, booth: inn.booth };
  out.clampWalk = (P) => { const L = Fm.toL(P.x, P.z); if (L.lz > 0.3 && L.lz < 1.6 && Math.abs(L.lx) < W) return false; return Fm.clampWalk(P); };
  out.inside = Fm.inside; out.camBox = (x, z) => { const b = Fm.camBox(x, z); if (!b) return null; const bt = inn.booth.inner; if (x > bt.x0 && x < bt.x1 && z > bt.z0 && z < bt.z1) return { ...b, ...bt, ceil: 2.3 }; return b; }; yield;
  out.ground = (x, z) => { for (const m of mach) if (m.plat && x > m.plat.x0 && x < m.plat.x1 && z > m.plat.z0 && z < m.plat.z1) return 0.15; return 0; };
  out.near = (x, z) => Math.hypot(x - (AR.x - D / 2), z - AR.Z0) < 26;
  let vis = true, open = 0;
  out.showNear = (cx, cz) => { vis = roomSeen(Fm.box, cx, cz, Math.hypot(cx - (AR.x - D / 2), cz - AR.Z0) < 85, 40); room.visible = vis; staff.g.visible = vis; };
  out.vis = () => vis;
  out.staffHead = (o) => staff.head.getWorldPosition(o); out.staffShown = () => vis; yield;
  out.say = null; let greetAt = 0, waveT = 0;
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.4 && Math.abs(L.lz) < 2.4 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 4); for (const lf of ex.leaves) lf.g.position.x = lf.s * (DOOR / 2 + open * (DOOR - 0.1));
    ex.halo.material.opacity = 0.35 + 0.5 * NOW.night;
    const ph = Math.floor(performance.now() / 220) % 2; if (ph !== ex.ph) { ex.ph = ph; ex.bulbs.forEach((b, i) => { b.visible = (i + ph) % 2 === 0; }); }
    if (!vis || !P) return;
    const w = staff.g.position, ins = Fm.inside(P.x, P.z), a = ins ? Math.atan2(P.x - w.x, P.z - w.z) : Fm.ryW(0);
    let d = a - staff.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); staff.g.rotation.y += d * Math.min(1, dt * 3);
    const tt = performance.now() / 1000;
    if (ins && Math.hypot(P.x - w.x, P.z - w.z) < 5.5 && tt > greetAt) { greetAt = tt + 30; waveT = 2.5; out.say?.('ar-staff', '어서 와요! 기계 앞에서 클릭하면 바로 할 수 있어요'); }
    waveT = Math.max(0, waveT - dt); staff.update(dt, { moving: false, pose: waveT > 0 ? 'emo:hello' : null });
    // 에어하키: 퍽이 혼자 튕기고 두 채가 따라감
    for (const m of mach) if (m.k === 'hockey') { const q = tt * 0.9 + m.i; const px = Math.sin(q * 2.3) * 0.5, pz = Math.sin(q * 1.1) * 0.95; m.puck.position.set(px, 0.775, pz); m.mal[0].position.set(px * 0.7, 0.785, -0.85 + Math.max(0, -pz) * 0.2); m.mal[1].position.set(px * 0.7, 0.785, 0.85 - Math.max(0, pz) * 0.2); }
  };
  return out;
}

// ── 놀이 ──
export function createArcade({ shop, P, me, net, sound, controls, fruit, toast, aimRay, place, shoot, sitAt }) {
  const v = new THREE.Vector3(); const mach = shop.mach;
  const playing = new Map(); // 다른 사람이 하는 중: i → 끝나는 시각
  let claw = null; // 내가 하는 인형뽑기 {o, t, phase, ...}
  let cardT = 0, booth = null, sendT = 0;
  const games = createArcadeGames({ controls, onStart: () => {}, onEnd: (k, sc, hi) => { if (sc == null) { cur = null; net.broadcast({ t: 'arc', a: 'play', i: curI, on: 0 }); curI = -1; return; } if (sc > 0) toast?.(`${{ race: '레이싱', fight: '격투', dance: '댄스' }[k]} ${sc}점${hi ? ' — 최고 기록!' : ''}`); } });
  let cur = null, curI = -1;
  const card = document.createElement('div');
  card.style.cssText = 'position:fixed;left:50%;top:20%;transform:translateX(-50%);background:#fff;border-radius:16px;padding:16px 28px;box-shadow:0 8px 30px rgba(0,0,0,.2);font:600 15px Inter,"Asta Sans",system-ui,sans-serif;color:#222;text-align:center;pointer-events:none;opacity:0;transition:opacity .3s;z-index:40';
  document.body.appendChild(card);
  function showCard(top, name, sub) { card.innerHTML = `<div style="font:900 13px Impact,Inter,sans-serif;letter-spacing:.12em;color:#674EA7">${top}</div><div style="font-size:21px;margin:6px 0 4px">${name}</div>${sub ? `<div style="color:#777">${sub}</div>` : ''}`; card.style.opacity = '1'; cardT = 4; }
  const keys = {};
  addEventListener('keydown', (e) => { if (!claw) return; if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) { keys[e.code] = 1; e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Space') drop(); } if (e.code === 'Escape') { endClaw(); } }, true);
  addEventListener('keyup', (e) => { keys[e.code] = 0; }, true);

  function target() {
    if (claw || cur || booth || !shop.vis() || !shop.near(P.x, P.z) || P.bike != null) return null;
    if (P.sit?.startsWith('ar:rc:')) { const m = mach.find((o) => o.seat === P.sit); return m ? { m, k: 'race' } : null; }
    if (P.sit) return null;
    const bt = shop.booth.inner; if (P.x > bt.x0 && P.x < bt.x1 && P.z > bt.z0 && P.z < bt.z1) return { m: shop.booth, k: 'booth' };
    const ray = aimRay(); let best = null, ba = 0.42;
    for (const m of mach) {
      if (m.k === 'hockey' || m.k === 'booth' || m.k === 'race') continue;
      if (Math.hypot(m.face.x - P.x, m.face.z - P.z) > (m.k === 'dance' ? 1.3 : 1.5)) continue;
      v.set(m.c.x, m.c.y, m.c.z).sub(ray.origin); const L = v.length(); if (L < 0.1) continue;
      const a = Math.acos(Math.min(1, v.dot(ray.direction) / L)); if (a < ba) { ba = a; best = m; }
    }
    // 레이싱은 의자 근처면
    if (!best) for (const m of mach) if (m.k === 'race' && Math.hypot(m.face.x - P.x, m.face.z - P.z) < 1.1) return { m, k: 'race' };
    return best ? { m: best, k: best.k } : null;
  }
  const busyBy = (m) => playing.has(m.i) && playing.get(m.i) > performance.now();
  function hint(t) {
    if (busyBy(t.m)) return '다른 사람이 하는 중';
    return { claw: 'Click  인형뽑기', gacha: 'Click  가챠 돌리기', boxer: 'Click  펀치!', race: P.sit ? 'Click  레이싱 시작' : 'Shift  앉기   Click  레이싱', fight: 'Click  대전 격투', dance: 'Click  댄스', booth: 'Click  네컷 찍기' }[t.k];
  }
  function click(t) {
    if (busyBy(t.m)) { toast?.('다른 사람이 하는 중이에요'); return true; }
    const m = t.m;
    if (t.k === 'claw') startClaw(m);
    else if (t.k === 'gacha') spinGacha(m, true);
    else if (t.k === 'boxer') punch(m, true);
    else if (t.k === 'booth') startBooth();
    else {
      if (t.k === 'race' && !P.sit) sitAt?.(m.seat);
      if (t.k === 'dance') { const s = toB(m.m, 0, 1.15), w = Fm.toW(s.x, s.z); place(w.x, w.z, m.ryW + Math.PI, -0.05); }
      cur = t.k; curI = m.i; net.broadcast({ t: 'arc', a: 'play', i: m.i, on: 1 }); games.open(t.k);
    }
    return true;
  }
  // 인형뽑기
  function startClaw(m) {
    const s = toB(m.m, 0, 1.4), w = Fm.toW(s.x, s.z); place(w.x, w.z, m.ryW + Math.PI, -0.38);
    claw = { m, t: 20, phase: 'move', ph: 0, grab: null, st: { x: 0.28, z: -0.28, d: 0, o: 1 } };
    net.broadcast({ t: 'arc', a: 'play', i: m.i, on: 1 }); toast?.('WASD 로 집게를 옮기고 클릭(또는 Space)으로 내려요');
  }
  function drop() { if (claw && claw.phase === 'move') { claw.phase = 'down'; claw.ph = 0; sound.tap?.(claw.m.c.x, 1.5, claw.m.c.z, 0.5); } }
  function endClaw() { if (!claw) return; for (const k in keys) keys[k] = 0; net.broadcast({ t: 'arc', a: 'play', i: claw.m.i, on: 0 }); claw = null; }
  function stepClaw(dt) {
    const c = claw, s = c.st, m = c.m; c.ph += dt;
    if (c.phase === 'move') {
      c.t -= dt; const sp = 0.32 * dt;
      s.x = Math.max(-0.38, Math.min(0.38, s.x + ((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)) * sp));
      s.z = Math.max(-0.38, Math.min(0.38, s.z + ((keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0)) * sp));
      if (c.t <= 0) drop();
    } else if (c.phase === 'down') { s.d = Math.min(1, c.ph / 1.3); if (c.ph > 1.3) { c.phase = 'close'; c.ph = 0; } }
    else if (c.phase === 'close') { s.o = Math.max(0, 1 - c.ph / 0.5); if (c.ph > 0.5) {
        let best = null, bd = 0.13; for (const l of m.loose) { if (l.gone > performance.now()) continue; const d = Math.hypot(l.x - s.x, l.z - s.z); if (d < bd) { bd = d; best = l; } }
        const p = best ? Math.max(0, 0.95 - bd * 5) : 0; c.grab = best && Math.random() < p ? best : null; c.slip = c.grab && Math.random() < 0.22; c.phase = 'up'; c.ph = 0; } }
    else if (c.phase === 'up') { s.d = Math.max(0, 1 - c.ph / 1.3); if (c.slip && c.ph > 0.6) { c.slip = false; c.grab = null; toast?.('앗, 떨어졌어요!'); } if (c.ph > 1.3) { c.phase = 'home'; c.ph = 0; c.fx = s.x; c.fz = s.z; } }
    else if (c.phase === 'home') { const k = Math.min(1, c.ph / 1.4); s.x = c.fx + (-0.3 - c.fx) * k; s.z = c.fz + (0.3 - c.fz) * k; if (k >= 1) { c.phase = 'open'; c.ph = 0; } }
    else if (c.phase === 'open') { s.o = Math.min(1, c.ph / 0.4); if (c.ph > 0.6) {
        if (c.grab) { const g = c.grab; g.gone = performance.now() + 25000; fruit.give('dl:' + g.kind, [P.x, 1.2, P.z]); showCard('YOU GOT IT!', DOLLS[g.kind].n, '꾹 눌러 던지면 선물할 수 있어요'); sound.fanfare?.(m.c.x, 1.5, m.c.z, 0.4); net.broadcast({ t: 'arc', a: 'got', i: m.i, g: m.loose.indexOf(g) }); }
        else toast?.('아깝다! 다시 해 보세요');
        endClaw(); return; } }
    // 잡은 인형은 집게 아래
    if (c.grab) { c.grab.d.position.set(s.x, 1.82 - s.d * 0.78 - 0.17, s.z); }
    setClaw(m, s);
    sendT -= dt; if (sendT <= 0) { sendT = 0.12; net.broadcast({ t: 'arc', a: 'cl', i: m.i, s: [s.x, s.z, s.d, s.o].map((q) => Math.round(q * 100) / 100), g: c.grab ? m.loose.indexOf(c.grab) : -1 }); }
  }
  // 가챠: 손잡이 한 바퀴 → 캡슐 툭 → 열림
  function spinGacha(m, mine) {
    if (m.spin > 0 || m.capT >= 0) return; m.spin = 1.1; m.capT = 0; m.mine = mine; sound.tap?.(m.c.x, 1, m.c.z, 0.6);
    if (mine) { let r = Math.random(), k = 0; for (; k < TOY_ODDS.length - 1 && r > TOY_ODDS[k]; k++) r -= TOY_ODDS[k]; m.prize = TOY_KEYS[k]; net.broadcast({ t: 'arc', a: 'gc', i: m.i }); }
  }
  // 펀치: 점수(세게 칠수록… 여기선 운 + 연속 보너스)
  function punch(m, mine, sc) {
    if (m.swing > 0) return; m.swing = 1;
    if (mine) { sc = Math.round(380 + Math.random() * 420 + Math.random() * Math.random() * 199); net.broadcast({ t: 'arc', a: 'bx', i: m.i, s: sc }); }
    m.score = sc; m.shown = 0; setTimeout(() => sound.thud?.(m.c.x, 1.5, m.c.z, 1), 120);
    if (mine) setTimeout(() => { const best = +(localStorage.getItem('epw.arc.boxer') || 0); if (sc > best) localStorage.setItem('epw.arc.boxer', sc); toast?.(`펀치 ${sc}점${sc > best ? ' — 최고 기록!' : ''}`); }, 1300);
  }
  // 네컷
  function startBooth() {
    const b = shop.booth, cp = toB(b.m, b.camL.lx, b.camL.lz), cw = Fm.toW(cp.x, cp.z);
    booth = { n: 0, t: 3.2, shots: [], cam: { x: cw.x, y: b.camL.y, z: cw.z } };
    { const sp = toB(b.m, 0, -0.38), sw = Fm.toW(sp.x, sp.z); place(sw.x, sw.z, Math.atan2(cw.x - sw.x, cw.z - sw.z), 0); } // 뒷벽 앞에 서서 카메라를 봄
    showCount('3');
  }
  const cnt = document.createElement('div'); cnt.style.cssText = 'position:fixed;inset:0;display:none;align-items:center;justify-content:center;font:900 120px Impact,Inter,sans-serif;color:#fff;text-shadow:0 0 24px #ff2fd6;z-index:45;pointer-events:none'; document.body.appendChild(cnt);
  const flash = document.createElement('div'); flash.style.cssText = 'position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:46;transition:opacity .4s'; document.body.appendChild(flash);
  function showCount(t) { cnt.style.display = t ? 'flex' : 'none'; cnt.textContent = t; }
  function stepBooth(dt) {
    booth.t -= dt; const tleft = Math.ceil(booth.t);
    showCount(tleft > 0 ? `${booth.n + 1}/4  ${tleft}` : '');
    if (booth.t <= 0) {
      const look = { x: P.x, y: P.y + 1.22, z: P.z }; const c = shoot(booth.cam, look); booth.shots.push(c); booth.n++;
      flash.style.transition = 'none'; flash.style.opacity = '0.9'; requestAnimationFrame(() => { flash.style.transition = 'opacity .4s'; flash.style.opacity = '0'; });
      sound.shutter?.(P.x, P.y + 1.4, P.z);
      if (booth.n >= 4) { const shots = booth.shots; booth = null; showCount(''); strip(shots); } else booth.t = 2.6;
    }
  }
  const sv = document.createElement('div'); sv.style.cssText = 'position:fixed;inset:0;z-index:58;display:none;align-items:center;justify-content:center;gap:24px;background:rgba(20,8,30,.55)'; document.body.appendChild(sv);
  function strip(shots) {
    const PW = 360, PH = 270, pad = 22, gap = 14, head = 0, foot = 90, c = document.createElement('canvas'); c.width = PW + pad * 2; c.height = pad + head + 4 * PH + 3 * gap + foot;
    const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#ffb3d6'); g.addColorStop(1, '#c9a6ff'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    shots.forEach((s, i) => { const sw = s.width, sh = s.height, r = PW / PH; let w = sw, h = sw / r; if (h > sh) { h = sh; w = sh * r; } x.drawImage(s, (sw - w) / 2, (sh - h) / 2, w, h, pad, pad + head + i * (PH + gap), PW, PH); });
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '900 34px Impact, sans-serif'; x.fillText('EP WORLD ARCADE', c.width / 2, c.height - foot + 44);
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0'); x.font = '700 16px Inter, sans-serif'; x.fillText(`${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}  ·  PHOTO 4CUT`, c.width / 2, c.height - foot + 72);
    c.style.cssText = 'height:min(86vh,1240px);width:auto;box-shadow:0 12px 40px rgba(0,0,0,.4);border-radius:6px;transform:rotate(-2deg)';
    sv.innerHTML = ''; sv.appendChild(c);
    const col = document.createElement('div'); col.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    const btn = (t, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'font:700 15px Inter,"Asta Sans",sans-serif;padding:10px 22px;border-radius:999px;border:0;background:#fff;color:#222;cursor:pointer'; b.onclick = (e) => { e.stopPropagation(); f(); }; col.appendChild(b); };
    btn('다운로드', () => c.toBlob((bl) => { if (!bl) return; const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = `ep-4cut-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }, 'image/png'));
    btn('닫기', closeStrip); sv.appendChild(col); sv.style.display = 'flex'; controls.unlock?.();
  }
  function closeStrip() { if (sv.style.display === 'none') return; sv.style.display = 'none'; controls.relock?.(); }
  sv.addEventListener('pointerdown', (e) => { if (e.target === sv) closeStrip(); });
  addEventListener('keydown', (e) => { if (sv.style.display !== 'none' && e.code === 'Escape') { e.stopImmediatePropagation(); closeStrip(); } }, true);

  let attractT = 0;
  return {
    target, hint, click,
    busy: () => !!claw || !!booth,
    lock: () => !!claw || !!booth || !!cur,
    firstPerson: () => !!claw || !!booth,
    press() { if (claw) drop(); else if (cur === 'fight') games.click(); },
    pose: () => cur === 'dance' ? 'emo:dance' : null,
    playing: () => cur,
    onMessage(uid, m) {
      const o = mach[m.i | 0]; if (!o) return;
      if (m.a === 'play') { if (m.on) playing.set(o.i, performance.now() + 120000); else playing.delete(o.i); }
      else if (m.a === 'cl' && o.k === 'claw' && Array.isArray(m.s)) { playing.set(o.i, performance.now() + 4000); o.tgt = { x: +m.s[0] || 0, z: +m.s[1] || 0, d: +m.s[2] || 0, o: +m.s[3] || 0 }; o.rg = m.g; }
      else if (m.a === 'got' && o.k === 'claw') { const l = o.loose[m.g | 0]; if (l) l.gone = performance.now() + 25000; o.rg = -1; }
      else if (m.a === 'gc' && o.k === 'gacha') spinGacha(o, false);
      else if (m.a === 'bx' && o.k === 'boxer') punch(o, false, Math.max(0, Math.min(999, m.s | 0)));
    },
    update(dt0) {
      const nowW = performance.now(), dt = Math.min(0.25, (nowW - (this.lastW || nowW)) / 1000) || dt0; this.lastW = nowW; // 벽시계(느린 화면에서도 같은 속도)
      if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.style.opacity = '0'; }
      if (claw) stepClaw(dt);
      if (booth) { const bt = shop.booth.inner; if (!(P.x > bt.x0 && P.x < bt.x1 && P.z > bt.z0 && P.z < bt.z1)) { booth = null; showCount(''); } else stepBooth(dt); }
      if (!shop.vis()) return;
      const now = performance.now();
      for (const o of mach) {
        if (o.k === 'claw') {
          if (o.tgt && (!claw || claw.m !== o)) { const s = o.st; for (const k of ['x', 'z', 'd', 'o']) s[k] += (o.tgt[k] - s[k]) * Math.min(1, dt * 10); setClaw(o, s); const l = o.loose[o.rg]; if (l) l.d.position.set(s.x, 1.82 - s.d * 0.78 - 0.17, s.z); if (!busyBy(o)) { o.tgt = { x: 0.28, z: -0.28, d: 0, o: 1 }; o.rg = -1; } }
          else if (!o.inited) { o.inited = true; setClaw(o, o.st); }
          for (const l of o.loose) { const show = l.gone < now; if (show && !l.d.visible) l.d.position.set(l.x, 0.97, l.z); if (claw?.grab !== l && o.rg !== o.loose.indexOf(l)) l.d.visible = show; else l.d.visible = true; }
        } else if (o.k === 'gacha' && (o.spin > 0 || o.capT >= 0)) {
          o.spin = Math.max(0, o.spin - dt); o.knob.rotation.z = -(1.1 - o.spin) / 1.1 * TAU;
          o.capT += dt; o.cap.visible = o.capT > 0.8 && o.capT < 3.2;
          if (o.cap.visible) { const k = Math.min(1, (o.capT - 0.8) / 0.4); o.cap.position.set(0.17, (o.y0 || 0) + 0.1 + (1 - k) * 0.1 + (o.capT > 1.6 ? Math.min(0.35, (o.capT - 1.6) * 0.6) : 0), 0.3 + k * 0.12); o.top.position.y = o.capT > 2 ? Math.min(0.08, (o.capT - 2) * 0.2) : 0; o.cap.rotation.y += dt * 4; }
          if (o.mine && o.capT > 2.2) { o.mine = false; fruit.give('gc:' + o.prize, [P.x, 1.2, P.z]); const T = TOYS[o.prize]; showCard(T.r === '보통' ? 'GACHA' : T.r === '레어' ? '★ RARE ★' : '★★★ LEGEND ★★★', T.n, T.r + ' 등급'); if (T.r !== '보통') sound.fanfare?.(o.c.x, 1.3, o.c.z, 0.35); }
          if (o.capT > 3.4) { o.capT = -1; o.cap.visible = false; o.knob.rotation.z = 0; }
        } else if (o.k === 'boxer') {
          if (o.swing > 0) { o.swing = Math.max(0, o.swing - dt * 1.6); const k = o.swing; o.arm.rotation.x = Math.sin((1 - k) * Math.PI) * 1.1; }
          if (o.shown < o.score) { o.shown = Math.min(o.score, o.shown + dt * 700); drawBox(o, o.shown); }
        }
      }
      // 기계 화면: 하는 중이면 게임 화면, 아니면 데모(6fps)
      attractT -= dt; const tt = now / 1000;
      for (const o of mach) if (o.sc) {
        if (o.i === curI && games.playing) { const x = o.sc.cv.getContext('2d'); x.drawImage(games.canvas, 0, 0, 256, 192); o.sc.t.needsUpdate = true; }
        else if (attractT <= 0) attract(o.sc, o.k, tt + o.i, busyBy(o));
      }
      if (attractT <= 0) attractT = 0.16;
      // 댄스 발판 깜빡임
      for (const o of mach) if (o.pads) o.pads.forEach((p, k) => { p.material.color.setScalar(o.i === curI || busyBy(o) ? 0.6 + 0.4 * Math.max(0, Math.sin(tt * 8 + k * 1.7)) : 0.85); });
    },
  };
}
