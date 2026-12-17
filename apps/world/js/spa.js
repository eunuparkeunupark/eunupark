// KOREAN SPA(찜질방·목욕탕, 북쪽 줄 lots 'spa', 앞면이 공원(남쪽)). 슬라이드 58~60 그림대로.
// 바깥: 베이지(#ECD698) 앞면 4단 띠(띠마다 그림자 홈), 맨 윗단 원목 글자 KOREAN SPA(JetBrains Mono, #BC9062 나뭇결),
//   둘째 단 원목 루버 띠, 맨 아랫단 가운데 회전문(하늘색 #D3E9FD 유리 날개 4장·검은 테, 사람이 다가가면 돈다).
// 안(앞 → 뒤): 로비(신발장·카운터·직원) → 벽의 Male 입구(왼쪽 절반)·Female 입구(오른쪽 절반) → 어두운 복도(#434343)
//   → 모텔 입구 같은 줄 커튼(지나가면 갈라짐) → 탈의실(#CFB191: 사물함·드라이기와 수건이 놓인 카운터·사우나복 옷걸이·벤치)
//   → 유리 미닫이문 → 목욕탕(어두운 타일 바닥, 바깥 벽·가운데 벽 따라 앉아서 씻는 샤워 8칸씩 + 안쪽 벽 6칸, 탕 둘: 온탕(김)·냉탕)
//   → 안쪽 벽 유리문 → 남녀 공용 나무 마룻바닥 홀(매트·목침·TV·불가마·식혜 매대).
// 남탕·여탕 사이 빨간 벽: 서로 목소리가 안 들린다(zone → main.js mixAudio).
// 옷걸이 클릭 = 사우나복으로 갈아입기(남 주황·여 분홍 티 + 반바지, 저장 안 함, 다시 클릭하거나 건물을 나가면 원래 옷),
// 드라이기 클릭 = 몸 말리기, 샤워 칸에 서거나 앉으면 물이 나와 젖고, 탕에 들어가면 물속(젖음·느리게), 탕 안 자리에 Shift 로 앉음.
// 좌표: bkit frame(rot 0): 세계 = (x + lx, Z0 + lz), 안쪽이 -lz. 왼쪽(lx<0) = 남, 오른쪽(lx>0) = 여.
import * as THREE from 'three';
import { PARK } from './map.js';
import { flatten } from './aquarium.js';
import { lotMid } from './lots.js';
import { Q } from './quality.js';
import { tex, M, box, cyl, plane, frame, rng, glowTex, rbox } from './bkit.js';
import { fontTex } from './rides.js';
import { makeAvatar } from './avatar.js';
import { NOW } from './daytime.js';

const W = 12, D = 42, H = 14, CEIL = 4, IW = W - 0.42;
export const SPA = { x: lotMid('spa'), Z0: -(PARK.z1 + 24.5), W, D };
const Fm = frame({ x: SPA.x, Z0: SPA.Z0, W, D, doors: [{ lx: 0, hw: 1.6 }], ceil: CEIL - 0.3 });
// 구역(lz): 로비 -0.42..-6.3 | 벽 -6.3..-6.9 | 복도 -6.9..-9.0 | 벽(커튼) -9.0..-9.5 | 탈의실 -9.5..-14.1 | 벽(유리문) -14.1..-14.6 | 목욕탕 -14.6..-30.6 | 벽(유리문) -30.6..-31.1 | 홀 -31.1..-41.58
const Z = { lob: -6.3, cor0: -6.9, cor1: -9.0, lk0: -9.5, lk1: -14.1, bt0: -14.6, bt1: -30.6, hl0: -31.1, back: -(D - 0.42) };
const DX = 6; // 남녀 입구·커튼·유리문·홀 문 가운데 |lx|
const DIV = 0.25; // 가운데 벽 반 두께
const TUBS = [{ z: -18.9, hot: true }, { z: -25.7, hot: false }]; // 탕 가운데 lz(양쪽 같음), lx = side * DX
const TH = { x: 2.5, z: 2.9, rim: 0.35, rimH: 0.3, water: 0.12, floor: -0.6 };
const SHOWER_R = 0.6;
const TAU = Math.PI * 2;
const LOW = Q.touch || Q.tier === 'low';

// ── 텍스처 ──
const tileTex = (base, grout, n = 8, rep = [1, 1], jit = 0.04) => tex(256, 256, (x, w, h) => {
  x.fillStyle = grout; x.fillRect(0, 0, w, h); const s = w / n, r = rng(n * 31 + base.length);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const c = new THREE.Color(base); c.offsetHSL(0, 0, (r() - 0.5) * jit); x.fillStyle = '#' + c.getHexString(); x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); }
}, rep);
// 실제 원목: 판재마다 색·결이 다르고, 늦은재(어두운 결)·물관 점·가끔 옹이, 판 이음 홈
// 그리기가 무거워(결 선 수천 줄) 512 캔버스에 한 번 그려 캐시하고, 쓰는 곳 크기로 늘려 붙인다
const WOOD = new Map();
function woodDraw(x, w, h, c0, plank, seed, grainK = 1) {
  const key = `${c0}|${plank}|${seed}|${grainK}`; let cv = WOOD.get(key);
  if (!cv) { cv = document.createElement('canvas'); cv.width = cv.height = 512; woodPaint(cv.getContext('2d'), 512, 512, c0, plank, seed, grainK); WOOD.set(key, cv); }
  x.drawImage(cv, 0, 0, w, h);
}
function woodPaint(x, w, h, c0, plank, seed, grainK = 1) {
  const r = rng(seed), ph = h / plank;
  for (let i = 0; i < plank; i++) {
    const y0 = i * ph, base = new THREE.Color(c0); base.offsetHSL((r() - 0.5) * 0.025, (r() - 0.5) * 0.1, (r() - 0.5) * 0.09);
    const g = x.createLinearGradient(0, y0, 0, y0 + ph); const hi = base.clone().offsetHSL(0, 0, 0.04), lo = base.clone().offsetHSL(0, 0.02, -0.05);
    g.addColorStop(0, '#' + lo.getHexString()); g.addColorStop(0.5, '#' + hi.getHexString()); g.addColorStop(1, '#' + lo.getHexString()); x.fillStyle = g; x.fillRect(0, y0, w, ph);
    x.save(); x.beginPath(); x.rect(0, y0, w, ph); x.clip();
    const dark = base.clone().offsetHSL(0.005, 0.08, -0.22), light = base.clone().offsetHSL(0, -0.05, 0.12);
    const f1 = 0.004 + r() * 0.006, f2 = 0.015 + r() * 0.02, ph1 = r() * 9, cy = y0 + ph * (0.3 + r() * 0.4), arch = r() < 0.5;
    const nL = Math.round(22 * grainK) + 10;
    for (let k = 0; k < nL; k++) { // 결
      const off = (k / nL - 0.5) * ph * 1.6, late = k % 3 === 0;
      x.strokeStyle = '#' + (late ? dark : light).getHexString(); x.globalAlpha = late ? 0.22 + r() * 0.2 : 0.08 + r() * 0.08; x.lineWidth = late ? 0.8 + r() * 1.8 : 0.6 + r();
      x.beginPath();
      for (let xx = -8; xx <= w + 8; xx += 8) {
        const u = xx / w, archY = arch ? Math.pow(Math.abs(u - 0.5) * 2, 2) * ph * 0.5 * Math.sign(off || 1) : 0;
        const y = cy + off * (1 + (arch ? 0.6 * (1 - Math.abs(u - 0.5) * 2) : 0)) + archY * 0.4 + Math.sin(xx * f1 + ph1 + k * 0.15) * ph * 0.12 + Math.sin(xx * f2 + k) * 1.2;
        xx < 0 ? x.moveTo(xx, y) : x.lineTo(xx, y);
      }
      x.stroke();
    }
    x.globalAlpha = 0.16; x.fillStyle = '#' + dark.getHexString(); // 물관 점
    for (let k = 0; k < w * ph / 90; k++) x.fillRect(r() * w, y0 + r() * ph, 1.5 + r() * 4, 0.8);
    if (r() < 0.22) { // 옹이
      const kx = r() * w, ky = y0 + ph * (0.3 + r() * 0.4), kr = ph * (0.08 + r() * 0.1);
      for (let q = 6; q >= 0; q--) { x.globalAlpha = 0.18 + (6 - q) * 0.06; x.fillStyle = '#' + dark.clone().offsetHSL(0, 0, -q * 0.01).getHexString(); x.beginPath(); x.ellipse(kx, ky, kr * (1 + q * 0.5), kr * 0.55 * (1 + q * 0.35), 0, 0, TAU); x.fill(); }
    }
    x.restore(); x.globalAlpha = 1;
    x.fillStyle = 'rgba(30,16,4,.55)'; x.fillRect(0, y0, w, 1.6); // 판 이음
    x.fillStyle = 'rgba(255,240,215,.12)'; x.fillRect(0, y0 + 1.6, w, 1);
    const cut = r() * w; x.fillStyle = 'rgba(30,16,4,.45)'; x.fillRect(cut, y0, 1.6, ph);
  }
  // 바니시 광택 얼룩
  const r2 = rng(seed + 7); x.globalAlpha = 0.05; for (let k = 0; k < 24; k++) { const gx = r2() * w, gy = r2() * h, rr = 20 + r2() * 80, gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, '#fff'); gg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); } x.globalAlpha = 1;
}
const woodTex = (c0, rep, plank = 8, grainK = 1, seed = 3) => tex(512, 512, (x, w, h) => woodDraw(x, w, h, c0, plank, plank * 7 + seed, grainK), rep);
// 대리석: 구름 같은 바탕 + 흐릿한 굵은 결 + 또렷한 가는 결(갈라지며 흐름), 판 이음(tiles 칸)
function marbleTex(base, vein, { rep = [1, 1], tiles = 0, seed = 1, cloud = 0.12, veins = 14, gold = null } = {}) {
  return tex(1024, 1024, (x, w, h) => {
    const r = rng(seed * 97 + 13), b = new THREE.Color(base);
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 220; k++) { const gx = r() * w, gy = r() * h, rr = 60 + r() * 260, c = b.clone().offsetHSL(0, 0, (r() - 0.5) * cloud * 2), gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},.35)`); gg.addColorStop(1, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},0)`); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
    const path = (lw, a, col, blur) => {
      x.filter = blur ? `blur(${blur}px)` : 'none';
      for (let k = 0; k < veins; k++) {
        let px = r() * w, py = r() * h, ang = -0.6 + (r() - 0.5) * 0.9, len = 300 + r() * 900;
        x.strokeStyle = col; x.globalAlpha = a * (0.5 + r() * 0.6); x.lineWidth = lw * (0.4 + r());
        x.beginPath(); x.moveTo(px, py);
        for (let s = 0; s < len; s += 8) {
          ang += (r() - 0.5) * 0.35; px += Math.cos(ang) * 8; py += Math.sin(ang) * 8; x.lineTo(px, py);
          if (r() < 0.012) { x.stroke(); x.lineWidth *= 0.6; x.beginPath(); x.moveTo(px, py); ang += (r() - 0.5) * 1.4; }
        }
        x.stroke();
      }
      x.filter = 'none'; x.globalAlpha = 1;
    };
    path(10, 0.18, vein, 6); path(2.2, 0.55, vein, 0.6); path(0.8, 0.7, vein, 0);
    if (gold) path(1.4, 0.7, gold, 0);
    if (tiles) { const s = w / tiles; x.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i <= tiles; i++) { x.fillRect(i * s - 1, 0, 2, h); x.fillRect(0, i * s - 1, w, 2); } x.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i <= tiles; i++) { x.fillRect(i * s + 1, 0, 1, h); x.fillRect(0, i * s + 1, w, 1); } }
  }, rep);
}
// 원목 결(글자 칠하기)
function grainFill(x, w, h) { woodDraw(x, w, h, '#BC9062', 1, 41, 2.2); }
// 온천 표시(♨): 글꼴에 없을 수 있어 직접 그림 — 접시 + 김 세 줄
function onsen(x, cx, cy, sz, col) {
  x.save(); x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = sz * 0.09;
  x.beginPath(); x.ellipse(cx, cy + sz * 0.22, sz * 0.42, sz * 0.2, 0, Math.PI * 0.05, Math.PI * 0.95); x.stroke();
  for (let i = -1; i <= 1; i++) { x.beginPath(); const bx = cx + i * sz * 0.2; x.moveTo(bx, cy + sz * 0.1); x.bezierCurveTo(bx - sz * 0.12, cy - sz * 0.05, bx + sz * 0.12, cy - sz * 0.2, bx, cy - sz * 0.38); x.stroke(); }
  x.restore();
}
const SIGN_FONT = '800 100px "JetBrains Mono"';
const signTex = (txt, w, h, px, fill = 'wood', dark = false) => fontTex(w, h, (x) => {
  x.font = `800 ${px}px "JetBrains Mono", ui-monospace, monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (dark) { x.fillStyle = '#5c3d1e'; x.fillText(txt, w / 2, h / 2 + 4); return; }
  x.fillStyle = '#000'; x.fillText(txt, w / 2, h / 2 + 4);
  x.globalCompositeOperation = 'source-in'; if (fill === 'wood') grainFill(x, w, h); else { x.fillStyle = fill; x.fillRect(0, 0, w, h); }
  x.globalCompositeOperation = 'source-over';
}, SIGN_FONT);
const labelTex = (lines, { w = 512, h = 256, bg = '#fff', fg = '#222', font = '700 64px Inter, "Asta Sans", sans-serif', border = null } = {}) => tex(w, h, (x) => {
  x.fillStyle = bg; x.fillRect(0, 0, w, h); if (border) { x.strokeStyle = border; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10); }
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font;
  lines.forEach((t, i) => x.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * (h / (lines.length + 0.6))));
});
const streakTex = () => { const t = tex(64, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(160,210,255,.32)'; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 26; i++) { const xx = r() * w, y = r() * h, l = 20 + r() * 60; const g = x.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(235,248,255,${0.5 + r() * 0.5})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(xx, y, 1.5 + r() * 2, l); x.fillRect(xx, y - h, 1.5, l); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// ── 재질 ──
let MT = null;
function mats() {
  if (MT) return MT;
  const beige = '#ECD698';
  const walnut = woodTex('#6b4428', [2, 1], 6, 1.2, 5), oak = woodTex('#CFB191', [3, 3], 10, 0.9, 8), teak = woodTex('#BC9062', [4, 4], 10, 1, 2);
  const slat = woodTex('#BC9062', [1, 1], 3, 1.4, 21);
  MT = {
    beige: M(beige, { map: marbleTex('#ECD698', '#c9ae6a', { seed: 2, cloud: 0.05, veins: 6, rep: [3, 3] }), rough: 0.55 }), beigeD: M('#d4bd7f', { rough: 0.6 }), groove: M('#8a7746', { rough: 0.9 }),
    wood: M('#ffffff', { map: slat, rough: 0.42 }), woodD: M('#ffffff', { map: walnut, rough: 0.35 }), walnut: M('#ffffff', { map: walnut, rough: 0.3 }),
    black: M('#151515', { rough: 0.3, metal: 0.6 }), steel: M('#b9bec4', { rough: 0.25, metal: 0.85 }), chrome: M('#e4e7ea', { rough: 0.12, metal: 0.95 }), brass: M('#c9a24a', { rough: 0.25, metal: 0.9 }),
    glass: M('#D3E9FD', { transparent: true, opacity: 0.38, rough: 0.05, side: THREE.DoubleSide }), glassB: M('#D3E9FD', { transparent: true, opacity: 0.55, rough: 0.05, side: THREE.DoubleSide }),
    lobbyF: M('#ffffff', { map: marbleTex('#f3ead6', '#b39b72', { rep: [6, 2.5], tiles: 2, seed: 4, gold: 'rgba(196,160,80,.9)' }), rough: 0.14, metal: 0.05 }),
    cream: M('#f7efd9', { rough: 0.85 }), marbleW: M('#ffffff', { map: marbleTex('#f4f1ea', '#9a9590', { rep: [2, 1], seed: 6 }), rough: 0.12 }),
    dark: M('#ffffff', { emissive: '#2c2824', ei: 0.7, map: marbleTex('#454545', '#6d6d6d', { rep: [2, 1], seed: 9, cloud: 0.05, veins: 8 }), rough: 0.35 }),
    darkF: M('#ffffff', { emissive: '#1e1c1a', ei: 0.6, map: marbleTex('#3c3c3c', '#7a7a7a', { rep: [6, 2], tiles: 2, seed: 10, veins: 10 }), rough: 0.2 }), ceilD: M('#ffffff', { map: walnut, rough: 0.6, emissive: '#3a2a1c', ei: 0.6 }),
    locker: M('#ffffff', { map: oak, rough: 0.45 }), lockerF: M('#ffffff', { map: woodTex('#CFB191', [3, 3], 9, 1, 13), rough: 0.35 }),
    bathF: M('#ffffff', { map: marbleTex('#454545', '#8b8b8b', { rep: [6, 8], tiles: 2, seed: 12, veins: 10 }), rough: 0.25 }),
    bathW: M('#ffffff', { map: marbleTex('#f2f1ee', '#a7a39c', { rep: [6, 1.5], tiles: 2, seed: 14 }), rough: 0.1 }),
    red: M('#ffffff', { map: marbleTex('#b80c0c', '#f0d6d0', { rep: [10, 1.5], tiles: 2, seed: 15, cloud: 0.1, veins: 18 }), rough: 0.1 }),
    rim: M('#ffffff', { map: marbleTex('#6a6a6a', '#cfcfcf', { rep: [3, 1], seed: 16, veins: 12 }), rough: 0.12 }), tubIn: M('#ffffff', { map: marbleTex('#7fb3df', '#e8f3fb', { rep: [3, 3], tiles: 3, seed: 17, veins: 8 }), rough: 0.15 }),
    water: M('#5fa6e0', { transparent: true, opacity: 0.5, rough: 0.12, emissive: '#2f6fa8', ei: 0.25 }), waterC: M('#7cc2ee', { transparent: true, opacity: 0.45, rough: 0.12, emissive: '#3a86b8', ei: 0.2 }),
    hallF: M('#ffffff', { map: teak, rough: 0.32 }), hallW: M('#ffffff', { map: woodTex('#c9a676', [5, 1], 12, 0.9, 30), rough: 0.5 }),
    ceil: M('#fbf8ef', { rough: 0.95, emissive: '#fbf8ef', ei: 0.55 }),
    lamp: M('#fff7e0', { emissive: '#fff1c8', ei: 1.1 }), lampW: M('#ffffff', { emissive: '#f3f8ff', ei: 1.0 }), glow: M('#ffd08a', { emissive: '#ffb860', ei: 1.4 }),
    rack: M('#999999', { rough: 0.25, metal: 0.8 }), mirror: M('#dfe9ef', { rough: 0.06, metal: 0.25, emissive: '#8a98a2', ei: 0.35 }),
    towelW: M('#fbfbf7', { rough: 1 }), towelP: M('#f6b9c9', { rough: 1 }), towelY: M('#f4e3a1', { rough: 1 }),
    orange: M('#E69138', { rough: 0.9 }), pink: M('#F4A6C8', { rough: 0.9 }),
    stool: M('#f08a24', { rough: 0.5 }), basin: M('#f6c71c', { rough: 0.45 }), stoolP: M('#e86a9a', { rough: 0.5 }), basinP: M('#8fd0f0', { rough: 0.45 }),
    blue: M('#1F5FD6', { rough: 0.5 }), redS: M('#CC0000', { rough: 0.5 }), plant: M('#4e8a3a', { rough: 0.8 }), pot: M('#2b2b2b', { rough: 0.6 }),
    mat: M('#6a8f5a', { rough: 0.9 }), mat2: M('#b88a4a', { rough: 0.9 }), kiln: M('#8a6a52', { map: tileTex('#8f6c50', '#5f4632', 6, [4, 2], 0.1), rough: 0.95 }),
    fire: M('#ff8a2a', { emissive: '#ff6a00', ei: 1.6 }), tv: M('#101010', { rough: 0.2 }),
  };
  return MT;
}

// ── 바깥 ──
function exterior(g, m) {
  // 껍데기: 옆·뒤 벽, 지붕, 앞면 4단 띠
  box(g, 0.42, H, D, m.beige, -W + 0.21, H / 2, -D / 2); box(g, 0.42, H, D, m.beige, W - 0.21, H / 2, -D / 2);
  box(g, 2 * W, H, 0.42, m.beige, 0, H / 2, -D + 0.21);
  box(g, 2 * W, 0.3, D, m.beigeD, 0, H + 0.15, -D / 2);
  box(g, 2 * W + 0.3, 0.5, 0.5, m.beigeD, 0, H + 0.25, 0.05); // 처마 턱
  const BH = H / 4, DH = 3.2; // 띠 높이, 문 높이
  // 앞면: 맨 아랫단은 문 자리(가운데 폭 3.2)를 비움
  box(g, W - 1.6, BH, 0.42, m.beige, -(W + 1.6) / 2, BH / 2, -0.21); box(g, W - 1.6, BH, 0.42, m.beige, (W + 1.6) / 2, BH / 2, -0.21);
  box(g, 3.2, BH - DH, 0.42, m.beige, 0, DH + (BH - DH) / 2, -0.21);
  for (let i = 1; i < 4; i++) box(g, 2 * W, BH, 0.42, m.beige, 0, i * BH + BH / 2, -0.21);
  for (let i = 1; i < 4; i++) { box(g, 2 * W + 0.02, 0.07, 0.05, m.groove, 0, i * BH, 0.01); box(g, 2 * W + 0.1, 0.12, 0.12, m.beigeD, 0, i * BH + 0.1, 0.05); } // 띠 사이 그림자 홈 + 턱
  for (const s of [-1, 1]) box(g, 0.05, H, 0.06, m.groove, s * (W - 0.02), H / 2, 0.01); // 모서리 선
  // 맨 윗단: 원목 글자 KOREAN SPA(앞에 나무 글자, 뒤에 짙은 그림자 판으로 두께)
  const tW = 20.5, tH = 2.6, y = 3 * BH + BH / 2 + 0.05;
  const front = new THREE.MeshStandardMaterial({ map: signTex('KOREAN SPA', 2048, 260, 210), transparent: true, roughness: 0.65, alphaTest: 0.4 });
  const back = new THREE.MeshStandardMaterial({ map: signTex('KOREAN SPA', 2048, 260, 210, 'wood', true), transparent: true, roughness: 0.8, alphaTest: 0.4 });
  for (let k = 0; k < 4; k++) plane(g, tW, tH, back, 0.012 * k, y - 0.012 * k, 0.03 + k * 0.025);
  plane(g, tW, tH, front, 0, y, 0.14);
  // 둘째 단: 나무 원목 루버 띠
  const ly = 2 * BH + BH / 2;
  box(g, 2 * W - 1.2, BH - 0.9, 0.12, m.woodD, 0, ly, 0.02);
  const n = 46; for (let i = 0; i < n; i++) box(g, 0.28, BH - 1.1, 0.16, m.wood, -W + 0.9 + (i + 0.5) * ((2 * W - 1.8) / n), ly, 0.14);
  // 셋째 단: 작은 ♨ 판 두 개(문 위 양옆)
  const hm = new THREE.MeshStandardMaterial({ map: tex(256, 256, (x, w, h) => { onsen(x, w / 2, h / 2, w * 0.8, '#000'); x.globalCompositeOperation = 'source-in'; woodDraw(x, w, h, '#BC9062', 1, 41, 2); }), transparent: true, alphaTest: 0.4, roughness: 0.6 });
  for (const s of [-1, 1]) plane(g, 1.6, 1.6, hm, s * 7.5, BH + BH / 2, 0.03);
  // 회전문 둘레: 위 덮개·바닥 원판(회전하는 날개는 dyn)
  const RD = { r: 1.5, z: -0.9 };
  cyl(g, RD.r + 0.12, RD.r + 0.12, 0.3, m.black, 0, DH - 0.15 + 0.15, RD.z, 40);
  cyl(g, RD.r + 0.02, RD.r + 0.02, 0.04, m.steel, 0, 0.02, RD.z, 40);
  for (const s of [-1, 1]) { // 양옆 굽은 유리벽(앞뒤는 뚫림) + 검은 테
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RD.r, RD.r, DH, 24, 1, true, s > 0 ? Math.PI / 4 : Math.PI * 5 / 4, Math.PI / 2), m.glass); wall.position.set(0, DH / 2, RD.z); g.add(wall);
    for (const a of [Math.PI / 4, Math.PI * 3 / 4]) { const aa = s > 0 ? a : a + Math.PI; cyl(g, 0.05, 0.05, DH, m.black, Math.sin(aa) * RD.r, DH / 2, RD.z + Math.cos(aa) * RD.r, 8); }
  }
  // 문 양옆 화분·벽등
  for (const s of [-1, 1]) {
    cyl(g, 0.38, 0.3, 0.7, m.pot, s * 3, 0.35, 0.9, 16);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), m.plant); p.scale.set(1, 1.4, 1); p.position.set(s * 3, 1.3, 0.9); g.add(p);
    box(g, 0.18, 0.4, 0.14, m.lamp, s * 2.2, 2.6, 0.08);
  }
  return RD;
}

// 회전문 날개(움직임)
function revolving(dyn, m, RD) {
  const rot = new THREE.Group(); rot.position.set(0, 0, RD.z); dyn.add(rot);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, w = new THREE.Group(); w.rotation.y = a; rot.add(w);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(RD.r - 0.1, 2.7), m.glassB); gl.position.set((RD.r - 0.1) / 2 + 0.05, 1.45, 0); w.add(gl);
    for (const [x0, y0, ww, hh] of [[0.05, 0.08, RD.r - 0.1, 0.08], [0.05, 2.82, RD.r - 0.1, 0.08], [RD.r - 0.05, 1.45, 0.08, 2.8], [0.07, 1.45, 0.08, 2.8], [0.05, 1.0, RD.r - 0.1, 0.06]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, 0.06), m.black); b.position.set(x0 + (ww > 0.2 ? ww / 2 : 0), y0, 0); w.add(b);
    }
  }
  cyl(rot, 0.08, 0.08, 2.9, m.black, 0, 1.45, 0, 10);
  return rot;
}

// ── 안 ──
function interior(g, m) {
  const rects = [], seats = [], picks = [], showers = [], strips = [], doors = [];
  const R = (lx0, lx1, lz0, lz1, o) => rects.push({ ...Fm.rectW(Math.min(lx0, lx1), Math.max(lx0, lx1), Math.min(lz0, lz1), Math.max(lz0, lz1)), ...(o || {}) });
  const seat = (id, lx, lz, fx, fz, out = -0.55) => seats.push({ id, ...Fm.toW(lx, lz), ry: Math.atan2(fx, fz), out });
  // 벽 하나(lz 고정, lx 구간들, 두께 0.3·높이 CEIL) + 충돌
  const wallX = (z0, z1, segs, mat, mat2) => { for (const [a, b] of segs) { const w = Math.abs(b - a); box(g, w, CEIL, z0 - z1, mat, (a + b) / 2, CEIL / 2, (z0 + z1) / 2); if (mat2) box(g, w, CEIL, 0.01, mat2, (a + b) / 2, CEIL / 2, z1 - 0.006); R(a, b, z0, z1); } };
  // 바닥·천장
  const floor = (lx0, lx1, lz0, lz1, mat, y = 0.005) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(lx1 - lx0, lz0 - lz1), mat); p.rotation.x = -Math.PI / 2; p.position.set((lx0 + lx1) / 2, y, (lz0 + lz1) / 2); g.add(p); return p; };
  const ceil = (lx0, lx1, lz0, lz1, mat, y = CEIL) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(lx1 - lx0, lz0 - lz1), mat); p.rotation.x = Math.PI / 2; p.position.set((lx0 + lx1) / 2, y, (lz0 + lz1) / 2); g.add(p); };
  const lining = (lx, lz0, lz1, mat, s) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(lz0 - lz1, CEIL), mat); p.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; p.position.set(lx, CEIL / 2, (lz0 + lz1) / 2); g.add(p); };
  // 앞뒤 벽 안감(lz): doors = [[가운데 lx, 반폭, 문 높이]] 자리는 비움
  const liningZ = (lz, lx0, lx1, mat, faceIn, doors = []) => {
    const pc = (a, b, y0, y1) => { if (b - a < 0.01 || y1 - y0 < 0.01) return; const p = new THREE.Mesh(new THREE.PlaneGeometry(b - a, y1 - y0), mat); p.rotation.y = faceIn ? 0 : Math.PI; p.position.set((a + b) / 2, (y0 + y1) / 2, lz); g.add(p); };
    let a = lx0; for (const [c, hw, h] of [...doors].sort((p, q) => p[0] - q[0])) { pc(a, c - hw, 0, CEIL); pc(c - hw, c + hw, h, CEIL); a = c + hw; } pc(a, lx1, 0, CEIL);
  };
  const ceilLamps = (lx0, lx1, lz0, lz1, nx, nz, y = CEIL - 0.02, mat = m.lamp) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box(g, 0.9, 0.04, 0.9, mat, lx0 + (i + 0.5) * (lx1 - lx0) / nx, y, lz0 + (j + 0.5) * (lz1 - lz0) / nz); };

  // 로비
  floor(-IW, IW, -0.42, Z.lob, m.lobbyF); ceil(-IW, IW, -0.42, Z.lob, m.ceil); ceilLamps(-10, 10, -1.2, -5.6, 5, 2);
  liningZ(-0.43, -IW, -1.6, m.marbleW, true); liningZ(-0.43, 1.6, IW, m.marbleW, true);
  lining(-IW, -0.42, Z.lob, m.marbleW, -1); lining(IW, -0.42, Z.lob, m.marbleW, 1);
  for (const s of [-1, 1]) { box(g, 0.04, 0.12, -0.42 - Z.lob, m.walnut, s * (IW - 0.02), 0.06, (Z.lob - 0.42) / 2); box(g, 0.03, 0.03, -0.42 - Z.lob, m.brass, s * (IW - 0.02), 1.0, (Z.lob - 0.42) / 2); }
  // 로비 뒷벽(남녀 입구)
  wallX(Z.lob, Z.cor0, [[-W, -DX - 1], [-DX + 1, DX - 1], [DX + 1, W]], m.cream);
  liningZ(Z.lob - 0.006, -IW, IW, m.marbleW, true, [[-DX, 1.0, 2.6], [DX, 1.0, 2.6]]);
  // 카운터 뒤 원목 루버 벽 + 아래 따뜻한 빛 줄
  for (let i = 0; i < 26; i++) box(g, 0.12, CEIL - 0.3, 0.12, m.wood, -3.25 + (i + 0.5) * 0.25, (CEIL - 0.3) / 2, Z.lob + 0.07);
  box(g, 6.6, 0.04, 0.06, m.glow, 0, 0.05, Z.lob + 0.18); box(g, 6.6, 0.04, 0.06, m.glow, 0, CEIL - 0.32, Z.lob + 0.18);
  for (const e of [-1, 1]) box(g, 0.08, CEIL, 0.2, m.brass, e * 3.35, CEIL / 2, Z.lob + 0.08);
  for (const s of [-1, 1]) { // 입구 위 간판: 남 파랑·여 빨강
    const t = labelTex(s < 0 ? ['남탕  MALE'] : ['여탕  FEMALE'], { w: 512, h: 128, bg: s < 0 ? '#1F5FD6' : '#CC0000', fg: '#fff', font: '800 62px Inter, "Asta Sans", sans-serif' });
    plane(g, 2.6, 0.65, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25 }), s * DX, 3.15, Z.lob + 0.02);
    box(g, 2.1, 0.1, 0.32, m.woodD, s * DX, 2.6, Z.lob - 0.3); // 문틀 위
    for (const e of [-1, 1]) box(g, 0.1, 2.6, 0.32, m.woodD, s * DX + e * 1.0, 1.3, Z.lob - 0.3);
  }
  // 신발장(앞벽 양옆): 작은 나무 문 격자
  const shoeT = tex(512, 512, (x, w, h) => { woodDraw(x, w, h, '#8a5a34', 4, 61, 1.1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.strokeStyle = 'rgba(25,12,4,.85)'; x.lineWidth = 4; x.strokeRect(i * 128 + 2, j * 128 + 2, 124, 124); x.fillStyle = '#d8b25a'; x.fillRect(i * 128 + 54, j * 128 + 92, 22, 7); x.font = '700 20px Inter'; x.fillStyle = '#f1d9a0'; x.fillText(String(j * 4 + i + 101), i * 128 + 46, j * 128 + 36); } }, [3, 1]);
  const shoeM = M('#ffffff', { map: shoeT, rough: 0.4 });
  for (const s of [-1, 1]) { box(g, 7.2, 1.9, 0.5, shoeM, s * 7.4, 0.95, -0.72); R(s * 3.7, s * 11.2, -0.42, -1.0); }
  // 카운터 + 직원 자리
  box(g, 5.2, 1.05, 0.7, m.walnut, 0, 0.52, -4.4); box(g, 5.45, 0.07, 0.9, m.marbleW, 0, 1.085, -4.4); box(g, 5.2, 0.03, 0.02, m.brass, 0, 0.92, -4.04); box(g, 5.0, 0.03, 0.03, m.glow, 0, 0.04, -4.03); R(-2.7, 2.7, -4.0, -4.8);
  for (const s of [-1, 1]) { box(g, 0.25, 1.05, 1.6, m.walnut, s * 2.6, 0.52, -5.2); R(s * 2.47, s * 2.73, -4.4, -6.0); }
  const priceT = labelTex(['사우나 · 찜질방', '목욕 9,000   찜질 13,000', '24시간'], { w: 1024, h: 384, bg: '#3b2a1a', fg: '#f3dfb4', font: '700 64px "Asta Sans", Inter, sans-serif' });
  plane(g, 4.2, 1.6, new THREE.MeshStandardMaterial({ map: priceT, emissive: '#ffffff', emissiveMap: priceT, emissiveIntensity: 0.25, roughness: 0.7 }), 0, 2.6, Z.lob + 0.2);
  // 계산대 위 수건 더미·열쇠 바구니
  for (let i = 0; i < 4; i++) box(g, 0.42, 0.08, 0.3, i % 2 ? m.towelP : m.towelW, -1.8, 1.15 + i * 0.085, -4.4);
  box(g, 0.5, 0.18, 0.35, m.woodD, 1.6, 1.2, -4.4);
  // 로비 대기 벤치(앉기)
  for (const s of [-1, 1]) { box(g, 0.5, 0.45, 2.4, m.woodD, s * 10.9, 0.23, -3.6); R(s * 10.6, s * 11.2, -2.3, -4.9); for (const k of [-1, 1]) seat(`spa:lb:${s}:${k}`, s * 10.9, -3.6 + k * 0.6, -s, 0, 0.6); }
  // 화분
  for (const s of [-1, 1]) { cyl(g, 0.3, 0.25, 0.5, m.pot, s * 3.4, 0.25, -5.7, 12); const p = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), m.plant); p.scale.set(1, 1.5, 1); p.position.set(s * 3.4, 1.05, -5.7); g.add(p); }

  // 가운데 벽(복도~목욕탕): 앞쪽은 크림, 목욕탕 구간은 빨강
  box(g, DIV * 2, CEIL, Z.cor0 - Z.bt0, m.cream, 0, CEIL / 2, (Z.cor0 + Z.bt0) / 2); R(-DIV, DIV, Z.cor0, Z.bt0);
  box(g, DIV * 2, CEIL, Z.bt0 - Z.bt1, m.red, 0, CEIL / 2, (Z.bt0 + Z.bt1) / 2); R(-DIV, DIV, Z.bt0, Z.bt1);

  for (const s of [-1, 1]) {
    const S = s < 0 ? 'm' : 'f', x0 = s * DIV, x1 = s * IW, lo = Math.min(x0, x1), hi = Math.max(x0, x1), cx = s * DX;
    const sideCol = s < 0 ? m.blue : m.redS;
    // ── 복도(어두움, 천장 낮음) ──
    floor(lo, hi, Z.cor0, Z.cor1, m.darkF); ceil(lo, hi, Z.cor0, Z.cor1, m.ceilD, 3.0);
    lining(x1, Z.cor0, Z.cor1, m.dark, s); liningZ(Z.cor0 - 0.006, lo, hi, m.dark, false, [[cx, 1.0, 2.6]]);
    box(g, hi - lo, CEIL - 3.0, 0.02, m.ceilD, cx - s * 0 + 0, 3.0 + (CEIL - 3) / 2, Z.cor0 - 0.01); box(g, hi - lo, CEIL - 3.0, 0.02, m.ceilD, (lo + hi) / 2, 3.0 + (CEIL - 3) / 2, Z.cor1 + 0.01);
    for (let i = 0; i < 4; i++) cyl(g, 0.09, 0.09, 0.03, m.lamp, lo + (i + 0.5) * (hi - lo) / 4, 2.98, (Z.cor0 + Z.cor1) / 2, 12); // 작은 다운라이트
    for (const zz of [Z.cor0 - 0.08, Z.cor1 + 0.08]) box(g, hi - lo - 0.2, 0.04, 0.05, m.glow, (lo + hi) / 2, 2.96, zz); // 천장 가장자리 따뜻한 빛 줄
    box(g, hi - lo - 0.2, 0.03, 0.05, m.glow, (lo + hi) / 2, 0.04, Z.cor1 + 0.1);
    // 복도 ↔ 탈의실 벽(가운데 커튼 자리)
    wallX(Z.cor1, Z.lk0, s < 0 ? [[-W, cx - 0.9], [cx + 0.9, -DIV]] : [[DIV, cx - 0.9], [cx + 0.9, W]], m.dark);
    liningZ(Z.cor1 + 0.006, lo, hi, m.dark, true, [[cx, 0.9, 2.4]]); liningZ(Z.lk0 - 0.006, lo, hi, m.marbleW, false, [[cx, 0.9, 2.4]]); liningZ(Z.lk1 + 0.006, lo, hi, m.marbleW, true, [[cx, 1.0, 2.5]]);
    box(g, 1.9, CEIL - 2.4, Z.cor1 - Z.lk0, m.dark, cx, 2.4 + (CEIL - 2.4) / 2, (Z.cor1 + Z.lk0) / 2);
    // 커튼 위 간판(♨ 남탕/여탕)
    const ct = labelTex([s < 0 ? '남탕' : '여탕'], { w: 512, h: 128, bg: '#1a1a1a', fg: s < 0 ? '#7fb0ff' : '#ff8a8a', font: '800 70px "Asta Sans", Inter, sans-serif' });
    plane(g, 1.7, 0.42, new THREE.MeshStandardMaterial({ map: ct, emissive: '#ffffff', emissiveMap: ct, emissiveIntensity: 0.6 }), cx, 2.68, Z.cor1 + 0.012);
    // 줄 커튼(모텔 입구처럼): 세로 띠 10장, 사람이 지나가면 갈라짐 → live
    const cT = tex(512, 512, (x, w, h) => { x.fillStyle = s < 0 ? '#16336e' : '#7a1020'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '800 150px "Asta Sans", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s < 0 ? '男' : '女', w / 2, h * 0.42); onsen(x, w / 2, h * 0.74, 110, 'rgba(255,255,255,.9)'); });
    const NS = 10, sw = 1.8 / NS;
    for (let i = 0; i < NS; i++) {
      const gm = new THREE.PlaneGeometry(sw - 0.01, 2.25); const uv = gm.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / NS);
      const st = new THREE.Mesh(gm, new THREE.MeshStandardMaterial({ map: cT, side: THREE.DoubleSide, roughness: 0.85 })); st.geometry.translate(0, -1.125, 0);
      strips.push({ m: st, lx: cx - 0.9 + (i + 0.5) * sw, lz: (Z.cor1 + Z.lk0) / 2, side: s, a: 0 }); st.position.set(cx - 0.9 + (i + 0.5) * sw, 2.38, (Z.cor1 + Z.lk0) / 2);
    }

    // ── 탈의실 ──
    floor(lo, hi, Z.lk0, Z.lk1, m.lockerF); ceil(lo, hi, Z.lk0, Z.lk1, m.ceil, CEIL); ceilLamps(lo + 0.5, hi - 0.5, Z.lk0 - 0.6, Z.lk1 + 0.6, 3, 2);
    lining(x1, Z.lk0, Z.lk1, m.marbleW, s); lining(x0 + s * 0.006, Z.lk0, Z.lk1, m.marbleW, -s);
    // 사물함(앞뒤 벽, 문 자리 빼고)
    const lockT = tex(512, 512, (x, w, h) => { woodDraw(x, w, h, '#CFB191', 4, 70 + (s < 0 ? 0 : 5), 1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.strokeStyle = 'rgba(60,40,20,.8)'; x.lineWidth = 4; x.strokeRect(i * 128 + 2, j * 128 + 2, 124, 124); x.fillStyle = '#c9a24a'; x.beginPath(); x.arc(i * 128 + 100, j * 128 + 64, 8, 0, TAU); x.fill(); x.fillStyle = '#3b2a1a'; x.font = '700 22px Inter'; x.fillText(String((j * 4 + i + 1) + (s < 0 ? 0 : 200)), i * 128 + 16, j * 128 + 34); } }, [2, 1]);
    const lockM = M('#ffffff', { map: lockT, rough: 0.4 });
    for (const [z, dz] of [[Z.lk0 - 0.3, 1], [Z.lk1 + 0.3, -1]]) for (const [a, b] of [[s * 1.4, s * 4.9], [s * 7.1, s * 10.3]]) {
      box(g, Math.abs(b - a), 2.1, 0.55, lockM, (a + b) / 2, 1.05, z); box(g, Math.abs(b - a) + 0.05, 0.05, 0.6, m.woodD, (a + b) / 2, 2.12, z); R(a, b, z + 0.3 * dz, z - 0.3 * dz);
    }
    // 드라이기·수건 카운터(바깥 벽, #CFB191 + 검은 테두리), 위에 거울
    const kx = s * (IW - 0.35), kz = (Z.lk0 + Z.lk1) / 2;
    box(g, 0.7, 0.85, 3.4, m.locker, kx, 0.425, kz); box(g, 0.74, 0.05, 3.44, m.black, kx, 0.87, kz); box(g, 0.72, 0.86, 0.04, m.black, kx, 0.43, kz - 1.72); box(g, 0.72, 0.86, 0.04, m.black, kx, 0.43, kz + 1.72);
    R(s * (IW - 0.75), s * IW, kz - 1.75, kz + 1.75);
    box(g, 0.03, 1.2, 3.2, m.mirror, s * (IW - 0.02), 1.65, kz); box(g, 0.05, 1.3, 3.3, m.black, s * (IW - 0.005), 1.65, kz);
    const dryers = [];
    for (const k of [-1, 1]) { // 드라이기(받침에 꽂힘)
      const dz = kz + k * 0.8, dr = new THREE.Group(); dr.position.set(kx - s * 0.05, 0.95, dz);
      box(dr, 0.1, 0.14, 0.1, m.black, 0, 0, 0);
      const body = new THREE.Group(); body.position.set(0, 0.16, 0); dr.add(body);
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.24, 14), M(s < 0 ? '#2c2c2c' : '#f2f2f2', { rough: 0.35 })); b1.rotation.z = Math.PI / 2; b1.position.set(-s * 0.06, 0.06, 0); body.add(b1);
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 10), m.black); h1.position.set(0, -0.04, 0); body.add(h1);
      g.add(dr); dryers.push({ g: dr, body, z: dz });
    }
    // 수건 더미(흰·노랑), 면봉 통·스킨 병
    for (let i = 0; i < 6; i++) box(g, 0.42, 0.075, 0.3, i % 3 === 1 ? m.towelY : m.towelW, kx - s * 0.05, 0.92 + i * 0.078, kz);
    for (let i = 0; i < 3; i++) cyl(g, 0.035, 0.035, 0.18, M(['#7fc6a4', '#f4a6c8', '#ffffff'][i]), kx - s * 0.05, 0.98, kz - 1.4 + i * 0.12, 10);
    cyl(g, 0.06, 0.06, 0.1, m.steel, kx - s * 0.05, 0.94, kz + 1.4, 12);
    picks.push({ kind: 'dryer', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(kx, kz).x, 1.1, Fm.toW(kx, kz).z), new THREE.Vector3(0.9, 1.0, 3.5)), dryers });
    // 사우나복 옷걸이(#999999 가운데 벽 쪽): 봉 + 걸린 티·반바지, 아래 칸 개어 둔 옷
    const rx = s * (DIV + 0.45), cloth = s < 0 ? m.orange : m.pink;
    box(g, 0.05, 0.05, 3.2, m.rack, rx, 1.75, kz); for (const e of [-1, 1]) { cyl(g, 0.025, 0.025, 1.75, m.rack, rx, 0.875, kz + e * 1.58, 8); box(g, 0.5, 0.03, 0.05, m.rack, rx, 0.02, kz + e * 1.58); }
    box(g, 0.45, 0.03, 3.1, m.rack, rx, 0.35, kz);
    for (let i = 0; i < 8; i++) {
      const z = kz - 1.35 + i * 0.385, hg = new THREE.Group(); hg.position.set(rx, 1.75, z); hg.rotation.y = Math.PI / 2;
      const hk = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 4, 10, Math.PI), m.chrome); hk.position.y = 0.02; hg.add(hk);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.012), m.chrome); sh.position.y = -0.06; hg.add(sh);
      const isTop = i % 2 === 0;
      if (isTop) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.04), cloth); t.position.y = -0.36; hg.add(t); for (const e of [-1, 1]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.04), cloth); sl.position.set(e * 0.27, -0.14, 0); sl.rotation.z = e * 0.6; hg.add(sl); } }
      else for (const e of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.045), cloth); l.position.set(e * 0.11, -0.33, 0); hg.add(l); }
      g.add(hg);
    }
    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) box(g, 0.34, 0.06, 0.28, cloth, rx, 0.4 + k * 0.065, kz - 1.2 + i * 0.6);
    const rk = labelTex(['사우나복', 'Click to change'], { w: 512, h: 220, bg: '#ffffff', fg: '#333', font: '700 56px "Asta Sans", Inter, sans-serif', border: s < 0 ? '#E69138' : '#F4A6C8' });
    { const p = plane(g, 0.9, 0.39, new THREE.MeshStandardMaterial({ map: rk, roughness: 0.8 }), s * (DIV + 0.02), 2.25, kz, s < 0 ? Math.PI / 2 : -Math.PI / 2); p.position.x = s * (DIV + 0.012); }
    R(s * DIV, s * (DIV + 0.75), kz - 1.65, kz + 1.65);
    picks.push({ kind: 'rack', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(rx, kz).x, 1.1, Fm.toW(rx, kz).z), new THREE.Vector3(0.9, 2.0, 3.4)) });
    // 벤치(가운데)
    for (const bx of [s * 3.1, s * 8.9]) { rbox(g, 2.6, 0.1, 0.45, 0.03, m.wood, bx, 0.45, kz); for (const e of [-1, 1]) box(g, 0.08, 0.4, 0.35, m.woodD, bx + e * 1.1, 0.2, kz); R(bx - 1.3, bx + 1.3, kz - 0.25, kz + 0.25); for (const k of [-1, 1]) seat(`spa:lk:${S}:${bx > 0 ? 1 : 0}:${k}`, bx + k * 0.65, kz + 0.02, 0, 1, 0.6); }
    // 탈의실 ↔ 목욕탕 벽(유리문 자리) + 유리 미닫이 두 짝
    wallX(Z.lk1, Z.bt0, s < 0 ? [[-W, cx - 1.0], [cx + 1.0, -DIV]] : [[DIV, cx - 1.0], [cx + 1.0, W]], m.cream, null);
    box(g, 2.0, CEIL - 2.5, Z.lk1 - Z.bt0, m.cream, cx, 2.5 + (CEIL - 2.5) / 2, (Z.lk1 + Z.bt0) / 2);
    doors.push(slide(g, m, cx, (Z.lk1 + Z.bt0) / 2, 1.0, 2.5));
    const bs = labelTex([s < 0 ? '욕실  BATH' : '욕실  BATH'], { w: 512, h: 128, bg: '#ffffff', fg: '#333', font: '800 60px Inter, "Asta Sans", sans-serif' });
    plane(g, 1.5, 0.37, new THREE.MeshStandardMaterial({ map: bs, roughness: 0.8 }), cx, 2.8, Z.lk1 + 0.012);

    // ── 목욕탕 ──
    { // 바닥: 탕 자리는 뚫음
      const ta = cx - TH.x, tb = cx + TH.x; floor(lo, ta, Z.bt0, Z.bt1, m.bathF); floor(tb, hi, Z.bt0, Z.bt1, m.bathF);
      let zz = Z.bt0; for (const T of TUBS) { floor(ta, tb, zz, T.z + TH.z, m.bathF); zz = T.z - TH.z; } floor(ta, tb, zz, Z.bt1, m.bathF); }
     ceil(lo, hi, Z.bt0, Z.bt1, m.ceil, CEIL); ceilLamps(lo + 0.6, hi - 0.6, Z.bt0 - 0.8, Z.bt1 + 0.8, 3, 5, CEIL - 0.02, m.lampW);
    lining(x1, Z.bt0, Z.bt1, m.bathW, s); liningZ(Z.bt0 - 0.006, lo, hi, m.bathW, false, [[cx, 1.0, 2.5]]); liningZ(Z.bt1 + 0.006, lo, hi, m.bathW, true, [[cx, 0.9, 2.5]]);
    // 탕 둘
    for (const T of TUBS) {
      const tx = cx, tz = T.z, ox = TH.x, oz = TH.z, r = TH.rim;
      // 테두리(4변) + 안쪽 벽·바닥 + 물
      box(g, 2 * ox, TH.rimH, r, m.rim, tx, TH.rimH / 2, tz + oz - r / 2); box(g, 2 * ox, TH.rimH, r, m.rim, tx, TH.rimH / 2, tz - oz + r / 2);
      box(g, r, TH.rimH, 2 * oz - 2 * r, m.rim, tx - ox + r / 2, TH.rimH / 2, tz); box(g, r, TH.rimH, 2 * oz - 2 * r, m.rim, tx + ox - r / 2, TH.rimH / 2, tz);
      const ix = ox - r, iz = oz - r, dep = -TH.floor;
      for (const [w, d, x, z] of [[2 * ix, 0.02, tx, tz + iz], [2 * ix, 0.02, tx, tz - iz], [0.02, 2 * iz, tx - ix, tz], [0.02, 2 * iz, tx + ix, tz]]) box(g, w, dep, d, m.tubIn, x, TH.floor / 2, z);
      floor(tx - ix, tx + ix, tz + iz, tz - iz, m.tubIn, TH.floor + 0.005);
      floor(tx - ix, tx + ix, tz + iz, tz - iz, T.hot ? m.water : m.waterC, TH.water);
      // 바닥 구멍 가리기: 탕 자리 주변 바닥 판은 위 floor 가 덮음(목욕탕 바닥은 y 0.005, 물속 바닥은 -0.6) → 탕 바깥 바닥 판만 따로
      // 안내판
      const sgn = labelTex(T.hot ? ['온탕  40°C'] : ['냉탕  18°C'], { w: 512, h: 128, bg: T.hot ? '#CC0000' : '#1F5FD6', fg: '#fff', font: '800 64px "Asta Sans", Inter, sans-serif' });
      const sp = plane(g, 1.1, 0.28, new THREE.MeshStandardMaterial({ map: sgn, roughness: 0.6 }), tx, 1.05, tz + oz - 0.02);
      cyl(g, 0.02, 0.02, 0.9, m.chrome, tx, 0.45, tz + oz - 0.04, 8); sp.position.y = 1.0;
      // 탕 안 자리(가장자리를 따라, 가운데를 봄): 긴 변 둘에 3자리씩
      let k = 0; for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { const sx = tx + e * (ix - 0.4), sz = tz - 1.6 + i * 1.6; seat(`spa:tb:${S}:${T.hot ? 'h' : 'c'}:${k++}`, sx, sz, -e, 0, 0.7); }
      // 테두리 충돌은 없음(밟고 넘어감: ground 가 높이를 줌)
    }
    // 목욕탕 바닥 구멍: 탕 자리를 뚫은 바닥은 floor 하나로 이미 덮였으니(물이 위), 탕 안이 보이도록 바닥 판을 탕 바깥 4조각으로 다시 깐다
    // 샤워(앉아서 씻는 칸): 바깥 벽·가운데 벽 8칸씩, 홀 쪽 벽 6칸(문 양옆 3칸씩)
    const col = (wallLx, face) => { for (let i = 0; i < 8; i++) showers.push(showerUnit(g, m, s, wallLx, -15.5 - i * 1.9, face, 0)); };
    col(s * IW, -s); col(s * DIV, s);
    for (const lx of [1.35, 2.6, 3.85, 8.15, 9.4, 10.65 - 0.95]) showers.push(showerUnit(g, m, s, s * lx, Z.bt1 + 0.02, 0, 1));
    // 목욕탕 ↔ 홀 벽(유리문)
    wallX(Z.bt1, Z.hl0, s < 0 ? [[-W, cx - 0.9], [cx + 0.9, -DIV]] : [[DIV, cx - 0.9], [cx + 0.9, W]], m.bathW, null);
    box(g, 1.8, CEIL - 2.5, Z.bt1 - Z.hl0, m.bathW, cx, 2.5 + (CEIL - 2.5) / 2, (Z.bt1 + Z.hl0) / 2);
    doors.push(slide(g, m, cx, (Z.bt1 + Z.hl0) / 2, 0.9, 2.5));
    const hs = labelTex(['찜질방  HALL  →'], { w: 512, h: 128, bg: '#BC9062', fg: '#fff', font: '800 54px "Asta Sans", Inter, sans-serif' });
    plane(g, 1.5, 0.37, new THREE.MeshStandardMaterial({ map: hs, roughness: 0.8 }), cx, 2.8, Z.bt1 + 0.012);
  }
  for (const sh of showers) { for (const r of sh.rects) R(...r); seat(sh.id, sh.lx, sh.lz, sh.fx, sh.fz, -0.5); }

  // ── 공용 홀(나무 마룻바닥) ──
  floor(-IW, IW, Z.hl0, Z.back, m.hallF); ceil(-IW, IW, Z.hl0, Z.back, m.ceil, CEIL); ceilLamps(-10, 10, Z.hl0 - 1, Z.back + 1, 5, 3);
  lining(-IW, Z.hl0, Z.back, m.hallW, -1); lining(IW, Z.hl0, Z.back, m.hallW, 1); liningZ(Z.back + 0.006, -IW, IW, m.hallW, true); liningZ(Z.hl0 - 0.006, -IW, IW, m.hallW, false, [[-DX, 0.9, 2.5], [DX, 0.9, 2.5]]);
  // 매트 + 목침
  const r = rng(9);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    const mx = -5.2 + i * 3.4, mz = -34.4 - j * 2.6; box(g, 2.2, 0.03, 1.0, (i + j) % 2 ? m.mat : m.mat2, mx, 0.015, mz);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 6), m.wood); p.rotation.z = Math.PI / 2; p.position.set(mx - 0.85, 0.11, mz + (r() - 0.5) * 0.2); g.add(p);
  }
  // TV(뒷벽)
  box(g, 3.6, 2.1, 0.12, m.tv, 0, 2.3, Z.back + 0.08);
  const tvT = labelTex(['드라마 재방송', '24시 KOREAN SPA'], { w: 512, h: 300, bg: '#28405e', fg: '#e8f0ff', font: '700 46px "Asta Sans", Inter, sans-serif' });
  plane(g, 3.4, 1.9, new THREE.MeshStandardMaterial({ map: tvT, emissive: '#ffffff', emissiveMap: tvT, emissiveIntensity: 0.8 }), 0, 2.3, Z.back + 0.15);
  // 불가마(왼쪽 뒤 모서리): 돔 + 불빛 입구 + 안내판
  { const kx = -9.0, kz = -38.6;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(2.4, 20, 12, 0, TAU, 0, Math.PI / 2), m.kiln); dome.position.set(kx, 0, kz); dome.scale.y = 1.05; g.add(dome);
    box(g, 1.0, 1.4, 0.1, m.fire, kx + 0.6, 0.7, kz + 2.3); box(g, 1.2, 0.12, 0.3, m.woodD, kx + 0.6, 1.45, kz + 2.3);
    const kt = labelTex(['불가마  88°C'], { w: 512, h: 128, bg: '#3b2414', fg: '#ffb66b', font: '800 60px "Asta Sans", Inter, sans-serif' });
    plane(g, 1.4, 0.35, new THREE.MeshStandardMaterial({ map: kt, emissive: '#ffffff', emissiveMap: kt, emissiveIntensity: 0.4 }), kx + 0.6, 1.8, kz + 2.36);
    R(kx - 2.4, kx + 2.4, kz - 2.4, kz + 2.2); }
  // 식혜·맥반석 계란 매대(오른쪽 뒤)
  { const sx = 9.6, sz = -38.4;
    box(g, 3.2, 0.95, 0.8, m.wood, sx, 0.475, sz); box(g, 3.3, 0.05, 0.9, m.woodD, sx, 0.97, sz); R(sx - 1.65, sx + 1.65, sz - 0.45, sz + 0.45);
    for (let i = 0; i < 5; i++) { cyl(g, 0.05, 0.045, 0.16, M('#f4ead2', { rough: 0.4 }), sx - 1.2 + i * 0.16, 1.07, sz + 0.15, 10); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M('#a8743e', { rough: 0.6 })); e.scale.y = 1.3; e.position.set(sx + 0.3 + j * 0.09, 1.04, sz - 0.1 + i * 0.09); g.add(e); }
    box(g, 0.5, 0.05, 0.35, m.basin, sx + 0.43, 1.0, sz);
    const st = labelTex(['식혜 · 맥반석 계란'], { w: 512, h: 128, bg: '#fff7e6', fg: '#6b3e14', font: '800 54px "Asta Sans", Inter, sans-serif' });
    plane(g, 2.6, 0.65, new THREE.MeshStandardMaterial({ map: st, roughness: 0.8 }), sx, 2.4, Z.back + 0.03); }
  // 홀 벽쪽 낮은 등받이 쿠션 자리(앉기)
  for (let i = 0; i < 5; i++) { const cx = -7.5 + i * 3.4; box(g, 1.1, 0.25, 0.7, M(['#c96a4a', '#7a9a5a', '#d9a441', '#5a7ab0', '#b56a9a'][i], { rough: 0.95 }), cx, 0.125, Z.hl0 - 0.55); seat(`spa:hl:${i}`, cx, Z.hl0 - 0.6, 0, -1, 0.7); R(cx - 0.55, cx + 0.55, Z.hl0 - 0.2, Z.hl0 - 0.9); }
  return { rects, seats, picks, showers, strips, doors };
}

// 유리 미닫이 두 짝(가운데 lx, lz, 반폭, 높이): open 0..1
function slide(g, m, lx, lz, hw, h) {
  const L = new THREE.Group(), Rr = new THREE.Group(); g.add(L); g.add(Rr);
  for (const [grp, e] of [[L, -1], [Rr, 1]]) {
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(hw, h - 0.1), m.glassB); gl.position.set(e * hw / 2, h / 2, 0); grp.add(gl);
    for (const [x, y, w, hh] of [[e * hw / 2, 0.04, hw, 0.06], [e * hw / 2, h - 0.04, hw, 0.06], [e * (hw - 0.03), h / 2, 0.05, h], [e * 0.03, h / 2, 0.05, h]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.05), m.black); b.position.set(x, y, 0); grp.add(b); }
    const hd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.4, 0.06), m.chrome); hd.position.set(e * 0.12, 1.05, 0.04); grp.add(hd);
  }
  L.position.set(lx, 0, lz); Rr.position.set(lx, 0, lz);
  return { L, R: Rr, lx, lz, hw, open: 0 };
}

// 샤워 칸 하나: 벽 앞(face = 벽에서 사람 쪽 lx 방향, 또는 east 줄은 faceZ = +1): 칸막이·거울·수도꼭지·샤워기·선반·의자·대야
function showerUnit(g, m, s, wl, wz, fx, fz) {
  const u = new THREE.Group(); u.position.set(wl, 0, wz); u.rotation.y = Math.atan2(fx, fz); g.add(u); // u 의 +z 가 사람 쪽
  const pink = s > 0;
  box(u, 0.04, 1.6, 0.75, M('#e2e2e2', { rough: 0.3 }), -0.55, 0.8, 0.38); // 칸막이(왼쪽)
  box(u, 0.9, 0.06, 0.18, M('#f6f6f6', { rough: 0.3 }), 0, 0.82, 0.12); // 선반
  box(u, 0.55, 0.65, 0.02, m.mirror, 0, 1.3, 0.04);
  cyl(u, 0.02, 0.02, 1.2, m.chrome, 0.3, 1.45, 0.05, 8); // 샤워 봉
  const head = new THREE.Group(); head.position.set(0, 2.05, 0.42); u.add(head);
  const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 0.05, 16), m.chrome); head.add(hd);
  box(u, 0.03, 0.03, 0.42, m.chrome, 0, 2.08, 0.21); // 해바라기 샤워 팔
  box(u, 0.12, 0.05, 0.08, m.chrome, -0.12, 0.65, 0.07); box(u, 0.03, 0.03, 0.14, m.chrome, -0.12, 0.62, 0.14); // 수도꼭지
  for (let i = 0; i < 3; i++) cyl(u, 0.03, 0.03, 0.15, M(['#2a7de1', '#ffffff', '#f2a541'][i], { rough: 0.4 }), -0.35 + i * 0.09, 0.93, 0.12, 8);
  // 의자·대야
  cyl(u, 0.17, 0.14, 0.36, pink ? m.stoolP : m.stool, 0, 0.18, 0.55, 14);
  const bs = cyl(u, 0.2, 0.15, 0.12, pink ? m.basinP : m.basin, 0.42, 0.06, 0.5, 16);
  u.updateMatrixWorld(true);
  const toL = (x, z) => new THREE.Vector3(x, 0, z).applyMatrix4(u.matrix);
  const c = toL(0, 0.55), p = toL(-0.55, 0.38); // 의자 자리, 칸막이
  const id = `spa:sh:${s < 0 ? 'm' : 'f'}:${Math.round(wl * 10)}:${Math.round(wz * 10)}`;
  const rects = [[p.x - 0.05, p.x + 0.05, p.z - 0.4, p.z + 0.4]];
  if (fz) rects[0] = [p.x - 0.05, p.x + 0.05, p.z - 0.4, p.z + 0.4];
  // 칸막이가 세로(lz 방향)인 경우: 벽이 x 쪽이면 칸막이는 z 축 위 얇은 판
  if (fx) { const q = toL(-0.55, 0.0), q2 = toL(-0.55, 0.75); rects[0] = [Math.min(q.x, q2.x), Math.max(q.x, q2.x), q.z - 0.04, q.z + 0.04]; }
  else { const q = toL(-0.55, 0.0), q2 = toL(-0.55, 0.75); rects[0] = [q.x - 0.04, q.x + 0.04, Math.min(q.z, q2.z), Math.max(q.z, q2.z)]; }
  const hp = toL(0, 0.42);
  return { lx: c.x, lz: c.z, head: { x: hp.x, y: 2.03, z: hp.z }, rects, id, fx: -fx, fz: -fz, on: 0 };
}

export function buildSpa(statics, scene) {
  const m = mats();
  const ext = new THREE.Group(); ext.position.set(SPA.x, 0, SPA.Z0); statics.add(ext);
  const RD = exterior(ext, m);
  const dyn = new THREE.Group(); dyn.name = 'live-spa'; dyn.position.copy(ext.position); scene.add(dyn);
  const door = revolving(dyn, m, RD);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'spa'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner, m);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  // 움직이는 것(줄 커튼·미닫이·드라이기·샤워 물줄기·김)은 flatten 밖으로
  const live = new THREE.Group(); room.add(live);
  for (const st of inn.strips) live.add(st.m);
  for (const d of inn.doors) { live.add(d.L); live.add(d.R); }
  for (const p of inn.picks) if (p.dryers) for (const d of p.dryers) live.add(d.g);
  // 샤워 물줄기: 원뿔(흐르는 줄무늬 텍스처), 켜진 것만 보임
  const sTex = streakTex(); sTex.repeat.set(2, 1.5);
  const sMat = new THREE.MeshBasicMaterial({ map: sTex, color: '#d6ecff', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const sGeo = new THREE.CylinderGeometry(0.09, 0.46, 1.9, 16, 1, true); sGeo.translate(0, -0.95, 0);
  for (const sh of inn.showers) { const c = new THREE.Mesh(sGeo, sMat); c.position.set(sh.head.x, sh.head.y - 0.02, sh.head.z); c.visible = false; c.renderOrder = 3; live.add(c); sh.mesh = c; }
  // 샤워 물방울: 켜진 칸 머리에서 떨어지는 작은 점들(가까운 칸 4개까지)
  const ND = 240, dG = new THREE.BufferGeometry(), dPos = new Float32Array(ND * 3).fill(-99), dV = new Float32Array(ND), dOwn = new Int16Array(ND).fill(-1);
  dG.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const drops = new THREE.Points(dG, new THREE.PointsMaterial({ map: glowTex(), color: '#cfe8ff', size: 0.06, transparent: true, opacity: 0.9, depthWrite: false })); drops.frustumCulled = false; live.add(drops);
  // 온탕 김: 부드러운 점들이 천천히 올라감
  const NST = LOW ? 14 : 30, stG = new THREE.BufferGeometry(), stPos = new Float32Array(NST * 2 * 3);
  stG.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
  const steam = new THREE.Points(stG, new THREE.PointsMaterial({ map: glowTex(), size: 1.6, color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false, sizeAttenuation: true }));
  steam.frustumCulled = false; live.add(steam);
  const seeds = Array.from({ length: NST * 2 }, (_, i) => ({ s: i < NST ? -1 : 1, x: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 4.6, p: Math.random() }));
  // 직원(로비 카운터 뒤): 흰 티 + 주황 조끼, 머리 수건 양머리
  const staff = makeAvatar({ seed: 'sp-staff', look: { hs: 1, hc: 4, top: 0, tc: 5, bot: 5, bc: 13, bd: 0, ow: 0, ew: 0 } });
  { const sheep = new THREE.Group(); staff.head.add(sheep); sheep.position.set(0, 0.07, 0);
    for (const e of [-1, 1]) { const roll = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.045, 8, 16), m.towelW); roll.rotation.y = Math.PI / 2; roll.position.set(e * 0.2, 0.08, 0); sheep.add(roll); }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 24), m.towelW); band.rotation.x = Math.PI / 2 - 0.15; band.position.y = 0.04; sheep.add(band); }
  { const w = Fm.toW(0, -5.3); staff.g.position.set(w.x, 0, w.z); staff.g.rotation.y = 0; scene.add(staff.g); }

  const out = { seats: inn.seats, colliders: [], labels: [{ n: '사우나', ...Fm.toW(0, -D / 2) }], rooms: [room], Fm };
  out.rects = [...Fm.wallRects(), ...inn.rects,
    // 회전문 양옆 굽은 벽
    Fm.rectW(-RD.r - 0.1, -RD.r + 0.35, RD.z - 1.1, 0.2), Fm.rectW(RD.r - 0.35, RD.r + 0.1, RD.z - 1.1, 0.2)];
  // 걷기: 앞 인도 + 안(문으로만)
  out.clampWalk = (P) => Fm.clampWalk(P);
  out.inside = (x, z) => { const L = Fm.toL(x, z); return L.lz < -0.3 && L.lz > -D && Math.abs(L.lx) < W; };
  // 카메라 상자: 지금 있는 방
  const ROOMS = [
    { x0: -IW + 0.15, x1: IW - 0.15, z0: Z.lob + 0.2, z1: -0.6, c: CEIL - 0.3 },
    { x0: -IW + 0.15, x1: IW - 0.15, z0: Z.back + 0.2, z1: Z.hl0 - 0.2, c: CEIL - 0.3 },
  ];
  for (const s of [-1, 1]) {
    const a = s < 0 ? -IW + 0.15 : DIV + 0.15, b = s < 0 ? -DIV - 0.15 : IW - 0.15;
    ROOMS.push({ x0: a, x1: b, z0: Z.cor1 + 0.15, z1: Z.cor0 - 0.15, c: 2.7 }, { x0: a, x1: b, z0: Z.lk1 + 0.2, z1: Z.lk0 - 0.2, c: CEIL - 0.3 }, { x0: a, x1: b, z0: Z.bt1 + 0.2, z1: Z.bt0 - 0.2, c: CEIL - 0.3 });
  }
  out.camBox = (wx, wz) => {
    if (!out.inside(wx, wz)) return null;
    const L = Fm.toL(wx, wz); let best = null, bd = 1e9;
    for (const r of ROOMS) { const dx = Math.max(r.x0 - L.lx, 0, L.lx - r.x1), dz = Math.max(r.z0 - L.lz, 0, L.lz - r.z1), d = dx + dz; if (d < bd) { bd = d; best = r; } }
    return { ...Fm.rectW(best.x0, best.x1, best.z0, best.z1), ceil: best.c };
  };
  // 높이: 탕 테두리 +0.3, 탕 안 -0.6
  const tubAt = (x, z) => { const L = Fm.toL(x, z); if (L.lz > Z.bt0 || L.lz < Z.bt1 || Math.abs(L.lx) < 1) return null;
    const s = L.lx < 0 ? -1 : 1; for (const T of TUBS) { const dx = Math.abs(L.lx - s * DX), dz = Math.abs(L.lz - T.z); if (dx < TH.x && dz < TH.z) return { T, inner: dx < TH.x - TH.rim && dz < TH.z - TH.rim, s }; } return null; };
  out.ground = (x, z) => { const t = tubAt(x, z); return !t ? 0 : t.inner ? TH.floor : TH.rimH; };
  // 탕 물: 물 높이(세계 y) 또는 null
  out.waterAt = (x, z) => { const t = tubAt(x, z); return t && t.inner ? TH.water : null; };
  out.isHot = (x, z) => { const t = tubAt(x, z); return !!(t && t.inner && t.T.hot); };
  // 남녀 구역(목소리 막기): 복도·탈의실·목욕탕
  out.zone = (x, z) => { const L = Fm.toL(x, z); if (L.lz > Z.cor0 + 0.05 || L.lz < Z.bt1 - 0.25 || Math.abs(L.lx) > W) return null; return L.lx < 0 ? 'm' : 'f'; };
  out.sideAt = (x, z) => { const L = Fm.toL(x, z); return L.lx < 0 ? -1 : 1; };
  // 샤워: 켜진 칸 아래면 true(사람이 서 있거나 앉은 칸이 켜짐)
  const shW = inn.showers.map((sh) => ({ sh, ...Fm.toW(sh.lx, sh.lz) }));
  out.showers = shW; // 테스트용
  out.showerAt = (x, z) => shW.some((q) => q.sh.on > 0.5 && Math.hypot(q.x - x, q.z - z) < SHOWER_R);
  out.anyShowerNear = (x, z, r) => { let k = 0; for (const q of shW) if (q.sh.on > 0.05) k = Math.max(k, q.sh.on * Math.max(0, 1 - Math.hypot(q.x - x, q.z - z) / r)); return k; };
  out.people = null; // main: 다른 사람 위치(Map → {x,z})
  // 클릭 대상(조준 광선): 옷걸이·드라이기
  const _v = new THREE.Vector3();
  out.target = (ray, P) => {
    if (!room.visible || !out.inside(P.x, P.z)) return null;
    let best = null, bd = 2.8;
    for (const p of inn.picks) { const hit = ray.intersectBox(p.box, _v); if (!hit) continue; const d = Math.hypot(hit.x - P.x, hit.z - P.z); if (d < bd) { bd = d; best = p; } }
    return best;
  };
  let dryT = 0, drySide = 0;
  out.dry = (t) => { dryT = 2.2; drySide = t.side; };
  out.hint = (t) => (t.kind === 'rack' ? 'Click  사우나복 갈아입기' : 'Click  드라이기로 말리기');
  out.showNear = (cx, cz) => { const v = Math.hypot(cx - SPA.x, cz - (SPA.Z0 - D / 2)) < 90; room.visible = v; staff.g.visible = v; };
  out.staffHead = (o) => staff.head.getWorldPosition(o);
  out.staffShown = () => room.visible;
  out.say = null;
  out.showerLevel = 0;
  let greetAt = 0, waveT = 0, doorSpin = 0;
  const near = [];
  out.update = (t, dt, P) => {
    // 근처 사람(나 + 남)
    near.length = 0; if (P) near.push(P);
    if (out.people) for (const o of out.people.values()) if (o && Number.isFinite(o.x)) near.push(o);
    // 회전문: 누가 가까우면 돈다
    let want = 0; for (const p of near) { const L = Fm.toL(p.x, p.z); if (Math.hypot(L.lx, L.lz - RD.z) < 3.2) want = 1; }
    doorSpin += (want * 1.1 - doorSpin) * Math.min(1, dt * 1.5); door.rotation.y += doorSpin * dt;
    if (!room.visible) return;
    // 줄 커튼: 가까이 지나가는 사람 쪽으로 밀려 갈라짐
    for (const st of inn.strips) {
      let a = 0, sx = 0;
      for (const p of near) { const L = Fm.toL(p.x, p.z), dx = L.lx - st.lx, dz = L.lz - st.lz; if (Math.abs(dz) < 0.9 && Math.abs(dx) < 0.55) { const k = (1 - Math.abs(dx) / 0.55); a += -Math.sign(dz || 1) * 0.9 * k * (1 - Math.abs(dz) / 0.9 * 0.5); sx += Math.sign(st.lx - L.lx) * k; } }
      st.a += (Math.max(-1.1, Math.min(1.1, a)) - st.a) * Math.min(1, dt * 7);
      st.m.rotation.x = st.a; st.m.rotation.z = Math.max(-0.5, Math.min(0.5, sx * 0.35)) * Math.abs(st.a);
    }
    // 유리 미닫이
    for (const d of inn.doors) {
      let w = 0; for (const p of near) { const L = Fm.toL(p.x, p.z); if (Math.abs(L.lx - d.lx) < 2 && Math.abs(L.lz - d.lz) < 2.2) w = 1; }
      d.open += (w - d.open) * Math.min(1, dt * 4); d.L.position.x = d.lx - d.open * (d.hw - 0.1); d.R.position.x = d.lx + d.open * (d.hw - 0.1);
    }
    // 샤워: 칸에 사람이 있으면 켬
    sTex.offset.y -= dt * 2.4; let lvl = 0;
    for (const q of shW) {
      let occ = 0; for (const p of near) if (Math.hypot(p.x - q.x, p.z - q.z) < SHOWER_R) occ = 1;
      q.sh.on += (occ - q.sh.on) * Math.min(1, dt * 6); q.sh.mesh.visible = q.sh.on > 0.05; q.sh.mesh.scale.set(q.sh.on, 1, q.sh.on);
      if (P && q.sh.on > 0.05) lvl = Math.max(lvl, q.sh.on * Math.max(0, 1 - Math.hypot(q.x - P.x, q.z - P.z) / 9));
    }
    out.showerLevel = lvl;
    { const act = []; for (let i = 0; i < shW.length; i++) if (shW[i].sh.on > 0.3) act.push(i);
      if (P && act.length > 4) act.sort((a, b) => Math.hypot(shW[a].x - P.x, shW[a].z - P.z) - Math.hypot(shW[b].x - P.x, shW[b].z - P.z)).length = 4;
      for (let i = 0; i < ND; i++) {
        let o = dOwn[i];
        if (o >= 0 && shW[o].sh.on > 0.3 && dPos[i * 3 + 1] > 0.02) { dV[i] += 9.8 * dt; dPos[i * 3 + 1] -= dV[i] * dt; dPos[i * 3] += (dPos[i * 3] - shW[o].sh.head.x) * dt * 0.8; dPos[i * 3 + 2] += (dPos[i * 3 + 2] - shW[o].sh.head.z) * dt * 0.8; continue; }
        if (!act.length) { dPos[i * 3 + 1] = -99; dOwn[i] = -1; continue; }
        o = act[i % act.length]; const h = shW[o].sh.head, a = Math.random() * TAU, rr = Math.random() * 0.07;
        dOwn[i] = o; dV[i] = 1 + Math.random() * 1.5; dPos[i * 3] = h.x + Math.cos(a) * rr; dPos[i * 3 + 1] = h.y - Math.random() * 1.9; dPos[i * 3 + 2] = h.z + Math.sin(a) * rr;
      }
      dG.attributes.position.needsUpdate = true; }
    // 온탕 김
    for (let i = 0; i < seeds.length; i++) {
      const e = seeds[i]; e.p += dt * 0.12; if (e.p > 1) { e.p -= 1; e.x = (Math.random() - 0.5) * 4; e.z = (Math.random() - 0.5) * 4.6; }
      const T = TUBS[0]; stPos[i * 3] = e.s * DX + e.x + Math.sin(t * 0.7 + i) * 0.15 * e.p; stPos[i * 3 + 1] = TH.water + e.p * 2.2; stPos[i * 3 + 2] = T.z + e.z;
    }
    stG.attributes.position.needsUpdate = true;
    // 드라이기: 말리는 중이면 손잡이가 들려 떨림
    dryT = Math.max(0, dryT - dt);
    for (const p of inn.picks) if (p.dryers) for (const d of p.dryers) { const on = dryT > 0 && p.side === drySide; d.body.position.y = 0.16 + (on ? 0.25 : 0); d.body.rotation.z = on ? Math.sin(t * 40) * 0.03 : 0; }
    // 직원
    if (P) {
      const w = staff.g.position, ins = out.inside(P.x, P.z), a = ins ? Math.atan2(P.x - w.x, P.z - w.z) : 0;
      let dd = a - staff.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); staff.g.rotation.y += dd * Math.min(1, dt * 3);
      const tt = performance.now() / 1000;
      if (ins && Math.hypot(P.x - w.x, P.z - w.z) < 5.5 && tt > greetAt) { greetAt = tt + 25; waveT = 2.5; out.say?.('sp-staff', '어서 오세요~ 남탕은 왼쪽, 여탕은 오른쪽이에요'); }
    }
    waveT = Math.max(0, waveT - dt);
    staff.update(dt, { moving: false, pose: waveT > 0 ? 'emo:hello' : null });
  };
  void NOW;
  return out;
}
