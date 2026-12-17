// KOREAN SPA(찜질방·목욕탕, 북쪽 줄 lots 'spa', 앞면이 공원(남쪽)). 슬라이드 58~60 그림대로.
// 바깥: 베이지(#ECD698) 앞면 4단 띠(띠마다 그림자 홈), 맨 윗단 원목 글자 KOREAN SPA(JetBrains Mono, #BC9062 나뭇결),
//   둘째 단 원목 루버 띠, 맨 아랫단 가운데 회전문(하늘색 #D3E9FD 유리 날개 4장·검은 테, 사람이 다가가면 돈다).
// 안(앞 → 뒤): 로비 → 남(왼쪽)·여(오른쪽) 복도 → 줄 커튼 → 탈의실(들어서면 다 벗음) → 유리 미닫이 → 목욕탕(회색 화강암 바닥·탕,
//   사방 이음새 없는 흰 대리석, 샤워 칸: 비누 = 거품, 샤워기 = 씻기, 씻어야 탕에 들어감) → 유리 미닫이 → 원목방(드라이기·사우나복·양머리)
//   → 문틀 → 남녀 공용 홀(요·TV·식혜, 왼쪽 벽 불가마·황토방·얼음방, 오른쪽 벽 출구 → 회전문 앞).
// 남탕·여탕 사이 가운데 벽: 서로 목소리가 안 들린다(zone → main.js mixAudio).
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

const W = 18, D = 78, H = 14, CEIL = 4, HCEIL = 5;
const SHL = 0.06, IN = W - SHL - 0.42, IW = IN - 0.03; // 바깥 껍데기는 옆 건물과 겹치지 않게 0.06 안쪽, 안감은 껍데기 안쪽 면에서 0.03 띄움(겹쳐 깜빡이지 않게)
export const SPA = { x: lotMid('spa'), Z0: -(PARK.z1 + 24.5), W, D };
const RD = { r: 1.5, z: -0.21 }; // 회전문: 가운데가 앞벽 안(두께 가운데), 반지름
const Fm = frame({ x: SPA.x, Z0: SPA.Z0, W, D, doors: [{ lx: 0, hw: RD.r + 0.05 }], ceil: CEIL - 0.3 });
// 구역(lz): 로비 -0.42..-9.5 | 벽 | 복도 -10.1..-12.2 | 벽(줄 커튼) | 탈의실(사물함, 들어서면 다 벗음) -12.7..-19.6 | 벽(유리문) | 목욕탕 -20.1..-44.1 | 벽(유리문)
//   | 원목방(드라이기·사우나복·양머리) -44.6..-50.6 | 벽(문틀) | 홀 -51.1..-77.58(왼쪽 벽 따라 불가마·황토방·얼음방, 오른쪽 벽 출구 → 회전문 앞)
const Z = { lob: -9.5, cor0: -10.1, cor1: -12.2, lk0: -12.7, lk1: -19.6, bt0: -20.1, bt1: -44.1, wd0: -44.6, wd1: -50.6, hl0: -51.1, back: -(D - 0.42) };
const DX = 9; // 남녀 입구·커튼·문·홀 문 가운데 |lx|
const DIV = 0.25; // 가운데 벽 반 두께
const TUBS = [{ z: -27.7, hot: true }, { z: -36.9, hot: false }]; // 탕 가운데 lz(양쪽 같음), lx = side * DX
const TH = { x: 3.1, z: 3.4, rim: 0.38, rimH: 0.3, water: 0.12, floor: -0.6 };
const SHOWER_R = 0.6;
const RX = -10.5, RT = 0.3, RH = 3.2; // 홀 왼쪽 방 셋: 앞벽 lx, 벽 두께, 방 천장
const ROOM_DEF = [['kiln', '불가마', '88°C'], ['clay', '황토방', '65°C'], ['ice', '얼음방', '-5°C']];
const EXZ = -71.5; // 홀 오른쪽 벽 출구 lz
const MAT = { w: 2.1, d: 0.95, lie: 0.62 }; // 홀 요(눕기): 길이·폭, 가운데에서 발 쪽으로 서는 자리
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

// 요(이불 깔개): 바탕 + 작은 꽃무늬 + 누빔 선 + 가장자리 띠
function futonM(bg, fg, seed) {
  const t = tex(256, 512, (x, w, h) => {
    x.fillStyle = bg; x.fillRect(0, 0, w, h); const r = rng(seed * 11);
    x.fillStyle = fg; x.globalAlpha = 0.55;
    for (let i = 0; i < 70; i++) { const cx = r() * w, cy = r() * h, rr = 4 + r() * 5; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; x.beginPath(); x.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, rr * 0.6, 0, TAU); x.fill(); } }
    x.globalAlpha = 0.35; x.strokeStyle = '#ffffff'; x.lineWidth = 2; for (let y = 32; y < h; y += 64) { x.setLineDash([6, 6]); x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    x.setLineDash([]); x.globalAlpha = 1; x.strokeStyle = fg; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14);
  });
  return M('#ffffff', { map: t, rough: 0.95 });
}
// 이음새 없이 이어지는 흰 대리석: 결을 위·아래·옆으로 겹쳐 그려 가장자리가 맞물림(세계 m 단위 UV 로 붙여 벽 전체가 한 판처럼)
function marbleSeam(base, vein, seed = 1, veins = 9) {
  return tex(1024, 1024, (x, w, h) => {
    const r = rng(seed * 131 + 7), b = new THREE.Color(base);
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    const wrap = (fn) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
    const blobs = []; for (let k = 0; k < 120; k++) blobs.push([r() * w, r() * h, 80 + r() * 260, (r() - 0.5) * 0.06]);
    wrap(() => { for (const [gx, gy, rr, l] of blobs) { const c = b.clone().offsetHSL(0, 0, l), gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr), s = `${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0}`; gg.addColorStop(0, `rgba(${s},.4)`); gg.addColorStop(1, `rgba(${s},0)`); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); } });
    const paths = []; for (let k = 0; k < veins; k++) { const pts = []; let px = r() * w, py = r() * h, ang = -0.5 + (r() - 0.5) * 0.8; const len = 500 + r() * 900; for (let t = 0; t < len; t += 8) { ang += (r() - 0.5) * 0.3; px += Math.cos(ang) * 8; py += Math.sin(ang) * 8; pts.push(px, py); } paths.push({ pts, a: 0.5 + r() * 0.6, lw: 0.5 + r() }); }
    const draw = (lw, a, blur) => { x.filter = blur ? `blur(${blur}px)` : 'none'; x.strokeStyle = vein; wrap(() => { for (const q of paths) { x.globalAlpha = a * q.a; x.lineWidth = lw * q.lw; x.beginPath(); x.moveTo(q.pts[0], q.pts[1]); for (let i = 2; i < q.pts.length; i += 2) x.lineTo(q.pts[i], q.pts[i + 1]); x.stroke(); } }); x.filter = 'none'; x.globalAlpha = 1; };
    draw(9, 0.12, 6); draw(1.8, 0.4, 0.6); draw(0.7, 0.55, 0);
  }, [1, 1]);
}
// 회색 화강암(물갈기): 작은 알갱이 네 가지 색 + 흐릿한 구름, tiles 칸마다 얇은 줄눈
function graniteTex(base, { seed = 1, tiles = 0, dots = 26000, polish = false } = {}) {
  return tex(1024, 1024, (x, w, h) => {
    const r = rng(seed * 53 + 3), b = new THREE.Color(base); x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let k = 0; k < 60; k++) { const gx = r() * w, gy = r() * h, rr = 60 + r() * 200, c = b.clone().offsetHSL(0, 0, (r() - 0.5) * 0.08), s = `${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0}`, gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, `rgba(${s},.5)`); gg.addColorStop(1, `rgba(${s},0)`); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
    const cols = [b.clone().offsetHSL(0, 0, -0.32), b.clone().offsetHSL(0, 0, -0.18), b.clone().offsetHSL(0, 0, 0.14), b.clone().offsetHSL(0.02, 0.05, 0.05)].map((c) => '#' + c.getHexString());
    for (let k = 0; k < dots; k++) { const q = r(); x.globalAlpha = 0.5 + r() * 0.5; x.fillStyle = cols[q < 0.35 ? 0 : q < 0.6 ? 1 : q < 0.9 ? 2 : 3]; const sz = 1 + r() * (q < 0.35 ? 3.2 : 2.2); x.fillRect(r() * w, r() * h, sz, sz * (0.6 + r() * 0.8)); }
    x.globalAlpha = 1;
    if (polish) { x.globalAlpha = 0.06; for (let k = 0; k < 10; k++) { const gx = r() * w, gy = r() * h, rr = 100 + r() * 200, gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, '#fff'); gg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); } x.globalAlpha = 1; }
    if (tiles) { const s = w / tiles; x.fillStyle = 'rgba(40,40,40,.55)'; for (let i = 0; i <= tiles; i++) { x.fillRect(i * s - 1.5, 0, 3, h); x.fillRect(0, i * s - 1.5, w, 3); } }
  }, [1, 1]);
}
// 황토 미장: 황토색 얼룩 + 지푸라기 결
const clayTex = () => tex(512, 512, (x, w, h) => {
  const r = rng(77); x.fillStyle = '#c98a4e'; x.fillRect(0, 0, w, h);
  for (let k = 0; k < 90; k++) { const gx = r() * w, gy = r() * h, rr = 20 + r() * 90, c = new THREE.Color('#c98a4e').offsetHSL((r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.12), s = `${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0}`, gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, `rgba(${s},.6)`); gg.addColorStop(1, `rgba(${s},0)`); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
  for (let k = 0; k < 700; k++) { const a = r() * TAU, l = 4 + r() * 14, px = r() * w, py = r() * h; x.strokeStyle = r() < 0.5 ? 'rgba(236,206,140,.75)' : 'rgba(120,80,40,.45)'; x.lineWidth = 0.8 + r() * 0.8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
}, [1, 1]);
// 불가마 벽돌: 그을린 붉은 내화 벽돌 + 검은 그을음
const kilnTex = () => tex(512, 512, (x, w, h) => {
  const r = rng(88); x.fillStyle = '#3a2418'; x.fillRect(0, 0, w, h); const bw = 64, bh = 28;
  for (let j = 0; j < h / bh; j++) for (let i = -1; i < w / bw + 1; i++) { const c = new THREE.Color('#8a4a2a').offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.2, (r() - 0.5) * 0.18); x.fillStyle = '#' + c.getHexString(); x.fillRect(i * bw + (j % 2) * bw / 2 + 2, j * bh + 2, bw - 4, bh - 4); }
  for (let k = 0; k < 40; k++) { const gx = r() * w, gy = r() * h * 0.7, rr = 30 + r() * 120, gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, 'rgba(10,6,4,.55)'); gg.addColorStop(1, 'rgba(10,6,4,0)'); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
}, [1, 1]);
// 가마니(짚 돗자리)
const burlapTex = () => tex(256, 256, (x, w, h) => { x.fillStyle = '#b08a52'; x.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < w; i += 4) { x.fillStyle = `rgba(${90 + r() * 60 | 0},${60 + r() * 40 | 0},20,.35)`; x.fillRect(i, 0, 2, h); } for (let j = 0; j < h; j += 4) { x.fillStyle = `rgba(240,210,150,${0.15 + r() * 0.2})`; x.fillRect(0, j, w, 2); } }, [1, 1]);
// 얼음 블록: 연한 하늘색 + 블록 줄눈 + 금
const iceTex = () => tex(512, 512, (x, w, h) => {
  const r = rng(99), g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d8f0fb'); g.addColorStop(1, '#a9d6f0'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let k = 0; k < 50; k++) { const gx = r() * w, gy = r() * h, rr = 20 + r() * 80, gg = x.createRadialGradient(gx, gy, 0, gx, gy, rr); gg.addColorStop(0, 'rgba(255,255,255,.5)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gg; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
  x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; for (let k = 0; k < 40; k++) { let px = r() * w, py = r() * h; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 6; s++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); }
  x.fillStyle = 'rgba(120,170,200,.6)'; for (let j = 0; j <= 4; j++) x.fillRect(0, j * h / 4 - 2, w, 4); for (let j = 0; j < 4; j++) for (let i = 0; i <= 2; i++) x.fillRect(i * w / 2 + (j % 2) * w / 4 - 2, j * h / 4, 4, h / 4);
}, [1, 1]);
const mU = (mat, uvm) => { mat.userData.uvm = uvm; return mat; };
// 세계(방) m 단위 UV: 면 방향(법선)으로 축을 골라 칸마다 같은 무늬가 이어짐
const _fp = new THREE.Vector3(), _fn = new THREE.Vector3(), _nm = new THREE.Matrix3();
function fitUV(o, T) {
  o.updateMatrix(); const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; if (!uv || !n) return; _nm.getNormalMatrix(o.matrix);
  for (let i = 0; i < p.count; i++) {
    _fp.fromBufferAttribute(p, i).applyMatrix4(o.matrix); _fn.fromBufferAttribute(n, i).applyMatrix3(_nm);
    const ax = Math.abs(_fn.x), ay = Math.abs(_fn.y), az = Math.abs(_fn.z);
    if (ay >= ax && ay >= az) uv.setXY(i, _fp.x / T, _fp.z / T); else if (ax >= az) uv.setXY(i, _fp.z / T, _fp.y / T); else uv.setXY(i, _fp.x / T, _fp.y / T);
  }
  uv.needsUpdate = true;
}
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
    cream: M('#f7efd9', { rough: 0.85 }), marbleW: mU(M('#ffffff', { map: marbleSeam('#f4f1ea', '#9a9590', 6, 9), rough: 0.12 }), 3.4),
    dark: M('#ffffff', { emissive: '#2c2824', ei: 0.7, map: marbleTex('#454545', '#6d6d6d', { rep: [2, 1], seed: 9, cloud: 0.05, veins: 8 }), rough: 0.35 }),
    darkF: M('#ffffff', { emissive: '#1e1c1a', ei: 0.6, map: marbleTex('#3c3c3c', '#7a7a7a', { rep: [6, 2], tiles: 2, seed: 10, veins: 10 }), rough: 0.2 }), ceilD: M('#ffffff', { map: walnut, rough: 0.6, emissive: '#3a2a1c', ei: 0.6 }),
    locker: M('#ffffff', { map: oak, rough: 0.45 }), lockerF: M('#ffffff', { map: woodTex('#CFB191', [3, 3], 9, 1, 13), rough: 0.35 }),
    bathF: mU(M('#ffffff', { map: graniteTex('#8f9295', { seed: 12, tiles: 2, polish: false }), rough: 0.42 }), 2.4),
    bathW: mU(M('#ffffff', { map: marbleSeam('#f5f3ee', '#a9a49c', 14, 10), rough: 0.12 }), 3.6),
    rim: mU(M('#ffffff', { map: graniteTex('#a2a5a8', { seed: 16, polish: true }), rough: 0.18 }), 1.6), tubIn: mU(M('#ffffff', { map: graniteTex('#8fa1ab', { seed: 17, tiles: 4 }), rough: 0.3 }), 1.4),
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
    clay: mU(M('#ffffff', { map: clayTex(), rough: 0.95 }), 2.2), kilnB: mU(M('#ffffff', { map: kilnTex(), rough: 0.95, emissive: '#5a1a06', ei: 0.35 }), 1.8), burlap: mU(M('#ffffff', { map: burlapTex(), rough: 1 }), 0.9),
    ember: M('#ff7a1a', { emissive: '#ff4a00', ei: 2.2 }), iron: M('#2a2624', { rough: 0.6, metal: 0.5 }), log: M('#7a5232', { map: woodTex('#7a5232', [1, 1], 3, 1.5, 61), rough: 0.8 }),
    ice: mU(M('#ffffff', { map: iceTex(), rough: 0.06, emissive: '#9fd4f2', ei: 0.35 }), 2.4), iceC: M('#dff4ff', { transparent: true, opacity: 0.78, rough: 0.04, emissive: '#bfe6ff', ei: 0.4 }), snow: M('#f6fbff', { rough: 0.95, emissive: '#dfefff', ei: 0.2 }),
    soap: [M('#fff3c4', { rough: 0.3 }), M('#cdeccd', { rough: 0.3 }), M('#ffd1dc', { rough: 0.3 })], exit: M('#ffffff', { emissive: '#1fbf4a', ei: 1.2 }),
    // 바깥 원목(안과 같은 나무): 옆·뒤 벽 가로 판재, 앞면 띠는 진한 호두나무 / 밝은 티크
    extW: M('#ffffff', { map: woodTex('#8a5a34', [10, 4], 10, 1.1, 51), rough: 0.5 }), extL: M('#ffffff', { map: woodTex('#c69862', [6, 1], 5, 1.1, 52), rough: 0.4 }),
    extD: M('#ffffff', { map: woodTex('#5a3820', [6, 1], 5, 1.2, 53), rough: 0.38 }), extS: M('#ffffff', { map: woodTex('#a77446', [1, 3], 3, 1.2, 54), rough: 0.4 }),
    cedar: M('#ffffff', { map: woodTex('#b98352', [3, 2], 12, 1, 55), rough: 0.5 }), cedarC: M('#ffffff', { map: woodTex('#9a6a40', [4, 3], 14, 1, 56), rough: 0.6, emissive: '#3a2412', ei: 0.35 }),
    futon: [futonM('#f2e6c9', '#c9694a', 1), futonM('#e3eef5', '#4a7ab0', 2), futonM('#f5e1e6', '#c45a7c', 3), futonM('#e9f0df', '#5f8a4a', 4)],
  };
  return MT;
}

// ── 바깥 ──
// 안처럼 원목: 옆·뒤 벽은 가로 판재, 앞면은 4단 띠(맨 아래 진한 호두나무 + 회전문, 둘째 밝은 티크 + ♨, 셋째 원목 루버, 맨 위 원목 글자 KOREAN SPA)
function exterior(g, m) {
  const X0 = W - SHL, T = 0.42;
  // 껍데기: 옆·뒤 벽, 지붕(옆 건물과 면이 겹치지 않게 SHL 만큼 안쪽)
  for (const s of [-1, 1]) box(g, T, H, D - T, m.extW, s * (X0 - T / 2), H / 2, -(D + T) / 2);
  box(g, 2 * X0, H, T, m.extW, 0, H / 2, -D + T / 2);
  box(g, 2 * X0, 0.3, D, m.walnut, 0, H + 0.15, -D / 2);
  box(g, 2 * X0 + 0.24, 0.55, 0.7, m.extD, 0, H + 0.2, 0.12); // 처마
  box(g, 2 * X0 + 0.1, 0.05, 0.08, m.glow, 0, H - 0.1, 0.44); // 처마 아래 따뜻한 빛 줄
  const BH = H / 4, DH = 3.2, OW = RD.r + 0.05; // 띠 높이, 문 높이, 문 자리 반폭
  // 맨 아랫단: 회전문 자리(가운데 2·OW)를 비우고, 문 위 상인방은 문 덮개 위부터
  for (const s of [-1, 1]) box(g, X0 - OW, BH, T, m.extD, s * (X0 + OW) / 2, BH / 2, -T / 2);
  box(g, 2 * OW, BH - DH - 0.29, T, m.extD, 0, DH + 0.29 + (BH - DH - 0.29) / 2, -T / 2);
  box(g, 2 * X0, BH, T, m.extL, 0, BH + BH / 2, -T / 2);
  box(g, 2 * X0, BH, T, m.extD, 0, 2 * BH + BH / 2, -T / 2);
  box(g, 2 * X0, BH, T, m.extD, 0, 3 * BH + BH / 2, -T / 2);
  for (let i = 1; i < 4; i++) { box(g, 2 * X0 + 0.16, 0.16, 0.3, m.walnut, 0, i * BH + 0.02, 0.15); box(g, 2 * X0, 0.04, 0.05, m.glow, 0, i * BH - 0.08, 0.27); } // 띠 사이 나무 턱 + 아래 빛 줄
  for (const s of [-1, 1]) box(g, 0.3, H, 0.3, m.walnut, s * (X0 - 0.15), H / 2, 0.15); // 모서리 기둥
  // 맨 아랫단 양옆: 세로 원목 루버(문 양옆 2m 는 비움) + 아래 빛
  { const n = 28; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const lx = s * (OW + 2.4 + (i + 0.5) * ((X0 - OW - 3.2) / n)); box(g, 0.14, BH - 0.7, 0.14, m.extS, lx, (BH - 0.7) / 2 + 0.15, 0.08); } }
  // 맨 윗단: 원목 글자 KOREAN SPA(앞에 나무 글자, 뒤에 짙은 그림자 판으로 두께)
  const tW = 30, tH = 3.8, y = 3 * BH + BH / 2 + 0.1;
  const front = new THREE.MeshStandardMaterial({ map: signTex('KOREAN SPA', 2048, 260, 210), transparent: true, roughness: 0.6, alphaTest: 0.4 });
  const back = new THREE.MeshStandardMaterial({ map: signTex('KOREAN SPA', 2048, 260, 210, 'wood', true), transparent: true, roughness: 0.8, alphaTest: 0.4 });
  for (let k = 0; k < 4; k++) plane(g, tW, tH, back, 0.015 * k, y - 0.015 * k, 0.03 + k * 0.03);
  plane(g, tW, tH, front, 0, y, 0.16);
  // 셋째 단: 밝은 원목 가로 루버 띠
  const ly = 2 * BH + BH / 2, n = 70;
  for (let i = 0; i < n; i++) box(g, 0.3, BH - 1.0, 0.18, m.extS, -X0 + 0.8 + (i + 0.5) * ((2 * X0 - 1.6) / n), ly, 0.1);
  // 둘째 단: ♨ 판 두 개(문 위 양옆) + 가운데 작은 SINCE 판
  const hm = new THREE.MeshStandardMaterial({ map: tex(256, 256, (x, w, h) => { onsen(x, w / 2, h / 2, w * 0.8, '#000'); x.globalCompositeOperation = 'source-in'; woodDraw(x, w, h, '#5a3820', 1, 43, 2); }), transparent: true, alphaTest: 0.4, roughness: 0.6 });
  for (const s of [-1, 1]) plane(g, 2.0, 2.0, hm, s * 9, BH + BH / 2, 0.02);
  const sub = new THREE.MeshStandardMaterial({ map: signTex('SAUNA · JJIMJILBANG · 24H', 2048, 200, 120, '#5a3820'), transparent: true, alphaTest: 0.4, roughness: 0.7 });
  plane(g, 13, 1.27, sub, 0, BH + BH / 2, 0.02);
  // 회전문: 덮개(앞벽 두께를 가로지름)·바닥 원판·양옆 굽은 유리벽(회전하는 날개는 dyn)
  cyl(g, RD.r + 0.12, RD.r + 0.12, 0.29, m.black, 0, DH + 0.145, RD.z, 40);
  cyl(g, RD.r + 0.13, RD.r + 0.13, 0.05, m.brass, 0, DH + 0.02, RD.z, 40);
  cyl(g, RD.r + 0.02, RD.r + 0.02, 0.02, m.steel, 0, 0.01, RD.z, 40);
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RD.r + 0.03, RD.r + 0.03, DH, 24, 1, true, s > 0 ? Math.PI / 4 : Math.PI * 5 / 4, Math.PI / 2), m.glass); wall.position.set(0, DH / 2, RD.z); g.add(wall);
    for (const a of [Math.PI / 4, Math.PI * 3 / 4]) { const aa = s > 0 ? a : a + Math.PI; cyl(g, 0.05, 0.05, DH, m.black, Math.sin(aa) * (RD.r + 0.03), DH / 2, RD.z + Math.cos(aa) * (RD.r + 0.03), 8); }
    box(g, 0.1, DH + 0.3, T + 0.06, m.brass, s * (OW + 0.05), (DH + 0.3) / 2, -T / 2); // 문틀(벽 끝 면을 덮음)
  }
  // 문 양옆 화분·벽등
  for (const s of [-1, 1]) {
    cyl(g, 0.42, 0.32, 0.75, m.pot, s * 3.2, 0.375, 1.0, 16);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), m.plant); p.scale.set(1, 1.45, 1); p.position.set(s * 3.2, 1.4, 1.0); g.add(p);
    box(g, 0.2, 0.5, 0.16, m.lamp, s * 2.3, 2.6, 0.1);
  }
}

// 회전문 날개(움직임): 날개 끝은 굽은 유리벽보다 안쪽
function revolving(dyn, m) {
  const rot = new THREE.Group(); rot.position.set(0, 0, RD.z); dyn.add(rot);
  const L = RD.r - 0.12;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, w = new THREE.Group(); w.rotation.y = a; rot.add(w);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.1, 2.72), m.glassB); gl.position.set(0.08 + L / 2, 1.46, 0); w.add(gl);
    for (const [x0, y0, ww, hh] of [[0.06, 0.1, L, 0.08], [0.06, 2.84, L, 0.08], [0.06 + L - 0.04, 1.47, 0.08, 2.8], [0.1, 1.47, 0.08, 2.8], [0.06, 1.0, L, 0.06]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, 0.06), m.black); b.position.set(x0 + (ww > 0.2 ? ww / 2 : 0), y0, 0); w.add(b);
    }
  }
  cyl(rot, 0.09, 0.09, DH_ROT, m.black, 0, DH_ROT / 2 + 0.02, 0, 12);
  return rot;
}
const DH_ROT = 3.16;

// ── 안 ──
function interior(g, m) {
  const rects = [], seats = [], picks = [], showers = [], strips = [], doors = [], mats = [], ROOMS_SIDE = [];
  const embers = M('#ff7a1a', { emissive: '#ff4a00', ei: 2.2 }); embers.userData.keep = true;
  const U = (o) => { const T = o.material?.userData?.uvm; if (T) fitUV(o, T); return o; };
  const R = (lx0, lx1, lz0, lz1, o) => rects.push({ ...Fm.rectW(Math.min(lx0, lx1), Math.max(lx0, lx1), Math.min(lz0, lz1), Math.max(lz0, lz1)), ...(o || {}) });
  const seat = (id, lx, lz, fx, fz, out = -0.55) => seats.push({ id, ...Fm.toW(lx, lz), ry: Math.atan2(fx, fz), out });
  // 벽 하나(lz 구간, lx 구간들, 높이 h) + 충돌
  const wallX = (z0, z1, segs, mat, h = CEIL) => { for (const [a, b] of segs) { const w = Math.abs(b - a); U(box(g, w, h, z0 - z1, mat, (a + b) / 2, h / 2, (z0 + z1) / 2)); R(a, b, z0, z1); } };
  // 바닥·천장
  const floor = (lx0, lx1, lz0, lz1, mat, y = 0.005) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(lx1 - lx0, lz0 - lz1), mat); p.rotation.x = -Math.PI / 2; p.position.set((lx0 + lx1) / 2, y, (lz0 + lz1) / 2); g.add(p); return U(p); };
  const ceil = (lx0, lx1, lz0, lz1, mat, y = CEIL) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(lx1 - lx0, lz0 - lz1), mat); p.rotation.x = Math.PI / 2; p.position.set((lx0 + lx1) / 2, y, (lz0 + lz1) / 2); g.add(p); U(p); };
  const lining = (lx, lz0, lz1, mat, s, h = CEIL) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(lz0 - lz1, h), mat); p.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; p.position.set(lx, h / 2, (lz0 + lz1) / 2); g.add(p); U(p); };
  // 앞뒤 벽 안감(lz): doors = [[가운데 lx, 반폭, 문 높이]] 자리는 비움
  const liningZ = (lz, lx0, lx1, mat, faceIn, doors = [], H0 = CEIL) => {
    const pc = (a, b, y0, y1) => { if (b - a < 0.01 || y1 - y0 < 0.01) return; const p = new THREE.Mesh(new THREE.PlaneGeometry(b - a, y1 - y0), mat); p.rotation.y = faceIn ? 0 : Math.PI; p.position.set((a + b) / 2, (y0 + y1) / 2, lz); g.add(p); U(p); };
    let a = lx0; for (const [c, hw, h] of [...doors].sort((p, q) => p[0] - q[0])) { pc(a, c - hw, 0, H0); pc(c - hw, c + hw, h, H0); a = c + hw; } pc(a, lx1, 0, H0);
  };
  const ceilLamps = (lx0, lx1, lz0, lz1, nx, nz, y = CEIL - 0.02, mat = m.lamp) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) box(g, 0.9, 0.04, 0.9, mat, lx0 + (i + 0.5) * (lx1 - lx0) / nx, y, lz0 + (j + 0.5) * (lz1 - lz0) / nz); };
  const plant = (lx, lz, k = 1) => { cyl(g, 0.3 * k, 0.25 * k, 0.5 * k, m.pot, lx, 0.25 * k, lz, 12); const p = new THREE.Mesh(new THREE.SphereGeometry(0.45 * k, 10, 8), m.plant); p.scale.set(1, 1.5, 1); p.position.set(lx, 1.05 * k, lz); g.add(p); R(lx - 0.32 * k, lx + 0.32 * k, lz - 0.32 * k, lz + 0.32 * k); };
  const sign = (lines, w, h, opt, lx, y, lz, ry = 0, ei = 0) => { const t = labelTex(lines, opt); const p = plane(g, w, h, new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, ...(ei ? { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: ei } : {}) }), lx, y, lz, ry); return p; };

  // ── 로비(35 × 9m) ──
  floor(-IW, IW, -0.42, Z.lob, m.lobbyF); ceil(-IW, IW, -0.42, Z.lob, m.ceil); ceilLamps(-15, 15, -1.6, -8.4, 8, 3);
  liningZ(-0.45, -IW, -RD.r - 0.05, m.marbleW, true); liningZ(-0.45, RD.r + 0.05, IW, m.marbleW, true);
  lining(-IW, -0.42, Z.lob, m.marbleW, -1); lining(IW, -0.42, Z.lob, m.marbleW, 1);
  for (const s of [-1, 1]) { box(g, 0.04, 0.12, -0.42 - Z.lob, m.walnut, s * (IW - 0.02), 0.06, (Z.lob - 0.42) / 2); box(g, 0.03, 0.03, -0.42 - Z.lob, m.brass, s * (IW - 0.02), 1.0, (Z.lob - 0.42) / 2); }
  // 로비 옆벽 원목 루버 판(바깥처럼)
  for (const s of [-1, 1]) for (let i = 0; i < 30; i++) box(g, 0.12, CEIL - 0.4, 0.12, m.wood, s * (IW - 0.08), (CEIL - 0.4) / 2 + 0.1, -2.4 - i * 0.2);
  // 로비 뒷벽(남녀 입구)
  wallX(Z.lob, Z.cor0, [[-W, -DX - 1.1], [-DX + 1.1, DX - 1.1], [DX + 1.1, W]], m.cream);
  liningZ(Z.lob - 0.006, -IW, IW, m.marbleW, true, [[-DX, 1.1, 2.7], [DX, 1.1, 2.7]]);
  // 카운터 뒤 원목 루버 벽 + 위아래 따뜻한 빛 줄
  for (let i = 0; i < 36; i++) box(g, 0.12, CEIL - 0.3, 0.12, m.wood, -4.5 + (i + 0.5) * 0.25, (CEIL - 0.3) / 2, Z.lob + 0.07);
  box(g, 9, 0.04, 0.06, m.glow, 0, 0.05, Z.lob + 0.18); box(g, 9, 0.04, 0.06, m.glow, 0, CEIL - 0.32, Z.lob + 0.18);
  for (const e of [-1, 1]) box(g, 0.08, CEIL, 0.2, m.brass, e * 4.6, CEIL / 2, Z.lob + 0.08);
  for (const s of [-1, 1]) { // 입구 위 간판: 남 파랑·여 빨강
    sign(s < 0 ? ['남탕  MALE'] : ['여탕  FEMALE'], 2.8, 0.7, { w: 512, h: 128, bg: s < 0 ? '#1F5FD6' : '#CC0000', fg: '#fff', font: '800 62px Inter, "Asta Sans", sans-serif' }, s * DX, 3.25, Z.lob + 0.02, 0, 0.25);
    box(g, 2.3, 0.1, 0.32, m.woodD, s * DX, 2.7, Z.lob - 0.3);
    for (const e of [-1, 1]) box(g, 0.1, 2.7, 0.32, m.woodD, s * DX + e * 1.1, 1.35, Z.lob - 0.3);
  }
  // 신발장(앞벽 양옆): 작은 나무 문 격자
  const shoeT = tex(512, 512, (x, w, h) => { woodDraw(x, w, h, '#8a5a34', 4, 61, 1.1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.strokeStyle = 'rgba(25,12,4,.85)'; x.lineWidth = 4; x.strokeRect(i * 128 + 2, j * 128 + 2, 124, 124); x.fillStyle = '#d8b25a'; x.fillRect(i * 128 + 54, j * 128 + 92, 22, 7); x.font = '700 20px Inter'; x.fillStyle = '#f1d9a0'; x.fillText(String(j * 4 + i + 101), i * 128 + 46, j * 128 + 36); } }, [4, 1]);
  const shoeM = M('#ffffff', { map: shoeT, rough: 0.4 });
  for (const s of [-1, 1]) { box(g, 10, 1.9, 0.5, shoeM, s * 9, 0.95, -0.72); box(g, 10.1, 0.05, 0.55, m.walnut, s * 9, 1.92, -0.72); R(s * 4, s * 14, -0.42, -1.0); }
  // 카운터 + 직원 자리
  const CZ = -6.6;
  box(g, 7, 1.05, 0.7, m.walnut, 0, 0.52, CZ); box(g, 7.25, 0.07, 0.9, m.marbleW, 0, 1.085, CZ); box(g, 7, 0.03, 0.02, m.brass, 0, 0.92, CZ + 0.36); box(g, 6.8, 0.03, 0.03, m.glow, 0, 0.04, CZ + 0.37); R(-3.6, 3.6, CZ + 0.4, CZ - 0.4);
  for (const s of [-1, 1]) { box(g, 0.25, 1.05, 2.0, m.walnut, s * 3.5, 0.52, CZ - 1.3); R(s * 3.37, s * 3.63, CZ, Z.lob); }
  sign(['사우나 · 찜질방', '목욕 9,000   찜질 13,000', '24시간'], 5.2, 1.95, { w: 1024, h: 384, bg: '#3b2a1a', fg: '#f3dfb4', font: '700 64px "Asta Sans", Inter, sans-serif' }, 0, 2.65, Z.lob + 0.2, 0, 0.25);
  for (let i = 0; i < 4; i++) box(g, 0.42, 0.08, 0.3, i % 2 ? m.towelP : m.towelW, -2.6, 1.15 + i * 0.085, CZ);
  box(g, 0.5, 0.18, 0.35, m.woodD, 2.4, 1.2, CZ);
  // 로비 대기 벤치(앉기)·화분·정수기
  for (const s of [-1, 1]) for (const bz of [-3.2, -6.6]) { box(g, 0.5, 0.45, 2.4, m.woodD, s * (IW - 0.7), 0.23, bz); R(s * (IW - 1.0), s * (IW - 0.4), bz - 1.2, bz + 1.2); for (const k of [-1, 1]) seat(`spa:lb:${s}:${bz}:${k}`, s * (IW - 0.7), bz + k * 0.6, -s, 0, 0.6); }
  for (const s of [-1, 1]) { plant(s * 4.9, Z.lob + 0.5); plant(s * 13, Z.lob + 0.5); }
  { box(g, 0.45, 1.2, 0.45, m.steel, -IW + 0.4, 0.6, -8.6); cyl(g, 0.16, 0.16, 0.45, M('#9fd3f2', { transparent: true, opacity: 0.6 }), -IW + 0.4, 1.42, -8.6, 14); R(-IW, -IW + 0.65, -8.35, -8.85); }

  // 가운데 벽(복도~원목방): 원목 심, 방마다 안감(탈의실·목욕탕은 흰 대리석)
  box(g, DIV * 2, CEIL, Z.cor0 - Z.hl0, m.cedar, 0, CEIL / 2, (Z.cor0 + Z.hl0) / 2); R(-DIV, DIV, Z.cor0, Z.hl0);

  for (const s of [-1, 1]) {
    const S = s < 0 ? 'm' : 'f', x0 = s * DIV, x1 = s * IW, lo = Math.min(x0, x1), hi = Math.max(x0, x1), cx = s * DX, mid = (lo + hi) / 2;
    const cloth = s < 0 ? m.orange : m.pink;
    const segs = (hw) => (s < 0 ? [[-W, cx - hw], [cx + hw, -DIV]] : [[DIV, cx - hw], [cx + hw, W]]);
    // ── 복도(어두움, 천장 낮음) ──
    floor(lo, hi, Z.cor0, Z.cor1, m.darkF); ceil(lo, hi, Z.cor0, Z.cor1, m.ceilD, 3.0);
    lining(x1, Z.cor0, Z.cor1, m.dark, s); lining(x0 + s * 0.006, Z.cor0, Z.cor1, m.dark, -s); liningZ(Z.cor0 - 0.006, lo, hi, m.dark, false, [[cx, 1.1, 2.7]]);
    box(g, hi - lo, CEIL - 3.0, 0.02, m.ceilD, mid, 3.0 + (CEIL - 3) / 2, Z.cor0 - 0.012); box(g, hi - lo, CEIL - 3.0, 0.02, m.ceilD, mid, 3.0 + (CEIL - 3) / 2, Z.cor1 + 0.012);
    for (let i = 0; i < 6; i++) cyl(g, 0.09, 0.09, 0.03, m.lamp, lo + (i + 0.5) * (hi - lo) / 6, 2.98, (Z.cor0 + Z.cor1) / 2, 12);
    for (const zz of [Z.cor0 - 0.08, Z.cor1 + 0.08]) box(g, hi - lo - 0.2, 0.04, 0.05, m.glow, mid, 2.96, zz);
    box(g, hi - lo - 0.2, 0.03, 0.05, m.glow, mid, 0.04, Z.cor1 + 0.1);
    // 복도 ↔ 탈의실 벽(가운데 줄 커튼): 지나가면 다 벗음
    wallX(Z.cor1, Z.lk0, segs(0.9), m.dark);
    liningZ(Z.cor1 + 0.006, lo, hi, m.dark, true, [[cx, 0.9, 2.4]]);
    box(g, 1.8, CEIL - 2.4, Z.cor1 - Z.lk0, m.dark, cx, 2.4 + (CEIL - 2.4) / 2, (Z.cor1 + Z.lk0) / 2);
    sign([s < 0 ? '남탕' : '여탕'], 1.7, 0.42, { w: 512, h: 128, bg: '#1a1a1a', fg: s < 0 ? '#7fb0ff' : '#ff8a8a', font: '800 70px "Asta Sans", Inter, sans-serif' }, cx, 2.68, Z.cor1 + 0.012, 0, 0.6);
    const cT = tex(512, 512, (x, w, h) => { x.fillStyle = s < 0 ? '#16336e' : '#7a1020'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '800 150px "Asta Sans", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s < 0 ? '男' : '女', w / 2, h * 0.42); onsen(x, w / 2, h * 0.74, 110, 'rgba(255,255,255,.9)'); });
    const NS = 10, sw = 1.8 / NS, cz = (Z.cor1 + Z.lk0) / 2;
    for (let i = 0; i < NS; i++) {
      const gm = new THREE.PlaneGeometry(sw - 0.01, 2.25); const uv = gm.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / NS);
      const st = new THREE.Mesh(gm, new THREE.MeshStandardMaterial({ map: cT, side: THREE.DoubleSide, roughness: 0.85 })); st.geometry.translate(0, -1.125, 0);
      strips.push({ m: st, lx: cx - 0.9 + (i + 0.5) * sw, lz: cz, side: s, a: 0 }); st.position.set(cx - 0.9 + (i + 0.5) * sw, 2.38, cz);
    }

    // ── 탈의실(사물함): 커튼을 지나 들어서면 옷·장신구를 다 벗음 ──
    floor(lo, hi, Z.lk0, Z.lk1, m.lockerF); ceil(lo, hi, Z.lk0, Z.lk1, m.ceil, CEIL); ceilLamps(lo + 0.6, hi - 0.6, Z.lk0 - 0.8, Z.lk1 + 0.8, 5, 3);
    lining(x1, Z.lk0, Z.lk1, m.marbleW, s); lining(x0 + s * 0.006, Z.lk0, Z.lk1, m.marbleW, -s);
    liningZ(Z.lk0 - 0.006, lo, hi, m.marbleW, false, [[cx, 0.9, 2.4]]); liningZ(Z.lk1 + 0.006, lo, hi, m.marbleW, true, [[cx, 1.0, 2.5]]);
    const lockT = tex(512, 512, (x, w, h) => { woodDraw(x, w, h, '#CFB191', 4, 70 + (s < 0 ? 0 : 5), 1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.strokeStyle = 'rgba(60,40,20,.8)'; x.lineWidth = 4; x.strokeRect(i * 128 + 2, j * 128 + 2, 124, 124); x.fillStyle = '#c9a24a'; x.beginPath(); x.arc(i * 128 + 100, j * 128 + 64, 8, 0, TAU); x.fill(); x.fillStyle = '#3b2a1a'; x.font = '700 22px Inter'; x.fillText(String((j * 4 + i + 1) + (s < 0 ? 0 : 200)), i * 128 + 16, j * 128 + 34); } }, [2, 1]);
    const lockM = M('#ffffff', { map: lockT, rough: 0.4 });
    for (const [z, dz] of [[Z.lk0 - 0.3, 1], [Z.lk1 + 0.3, -1]]) for (const [a, b] of [[s * 1.0, s * (DX - 1.4)], [s * (DX + 1.4), s * (IW - 0.05)]]) {
      box(g, Math.abs(b - a), 2.1, 0.55, lockM, (a + b) / 2, 1.05, z); box(g, Math.abs(b - a) + 0.05, 0.05, 0.6, m.woodD, (a + b) / 2, 2.12, z); R(a, b, z + 0.3 * dz, z - 0.3 * dz);
    }
    { const z0 = Z.lk0 - 0.62, z1 = Z.lk1 + 0.62, lx = s * (IW - 0.28); box(g, 0.55, 2.1, z0 - z1, lockM, lx, 1.05, (z0 + z1) / 2); box(g, 0.6, 0.05, z0 - z1, m.woodD, lx, 2.12, (z0 + z1) / 2); R(s * (IW - 0.58), s * IW, z0, z1); }
    { const ax = s * 4.8, bx = s * 13.2, z = (Z.lk0 + Z.lk1) / 2;
      for (const lx of [ax, bx]) { box(g, 0.9, 1.5, 3.4, lockM, lx, 0.75, z); box(g, 0.95, 0.05, 3.45, m.woodD, lx, 1.52, z); R(lx - 0.45, lx + 0.45, z - 1.7, z + 1.7);
        for (const e of [-1, 1]) { const bxx = lx + e * 1.25; rbox(g, 0.45, 0.1, 3.0, 0.03, m.wood, bxx, 0.45, z); for (const q of [-1, 1]) box(g, 0.35, 0.4, 0.08, m.woodD, bxx, 0.2, z + q * 1.3); R(bxx - 0.23, bxx + 0.23, z - 1.5, z + 1.5); for (const q of [-1, 0, 1]) seat(`spa:lk:${S}:${lx === ax ? 0 : 1}:${e}:${q}`, bxx, z + q * 0.9, -e, 0, 0.6); } } }
    sign(['탈의실  LOCKER'], 2.0, 0.42, { w: 640, h: 128, bg: '#ffffff', fg: '#3b2a1a', font: '800 60px "Asta Sans", Inter, sans-serif' }, cx, 2.95, Z.lk0 - 0.012, Math.PI);
    // 탈의실 ↔ 목욕탕 벽(유리문)
    wallX(Z.lk1, Z.bt0, segs(1.0), m.cream);
    box(g, 2.0, CEIL - 2.5, Z.lk1 - Z.bt0, m.cream, cx, 2.5 + (CEIL - 2.5) / 2, (Z.lk1 + Z.bt0) / 2);
    doors.push(slide(g, m, cx, (Z.lk1 + Z.bt0) / 2, 1.0, 2.5));
    sign(['욕실  BATH'], 1.5, 0.37, { w: 512, h: 128, bg: '#ffffff', fg: '#333', font: '800 60px Inter, "Asta Sans", sans-serif' }, cx, 2.8, Z.lk1 + 0.012);

    // ── 목욕탕(17 × 24m): 회색 화강암 바닥·탕, 사방 흰 대리석 한 판 ──
    { const ta = cx - TH.x, tb = cx + TH.x; floor(lo, ta, Z.bt0, Z.bt1, m.bathF); floor(tb, hi, Z.bt0, Z.bt1, m.bathF);
      let zz = Z.bt0; for (const T of TUBS) { floor(ta, tb, zz, T.z + TH.z, m.bathF); zz = T.z - TH.z; } floor(ta, tb, zz, Z.bt1, m.bathF); }
    ceil(lo, hi, Z.bt0, Z.bt1, m.ceil, CEIL);
    ceilLamps(lo + 0.5, hi - 0.5, Z.bt0 - 0.6, Z.bt1 + 0.6, 6, 12, CEIL - 0.02, m.lampW); // 조명 더 촘촘히
    lining(x1, Z.bt0, Z.bt1, m.bathW, s); lining(x0 + s * 0.006, Z.bt0, Z.bt1, m.bathW, -s);
    liningZ(Z.bt0 - 0.006, lo, hi, m.bathW, false, [[cx, 1.0, 2.5]]); liningZ(Z.bt1 + 0.006, lo, hi, m.bathW, true, [[cx, 0.9, 2.5]]);
    for (const lx of [x1 - s * 0.03, x0 + s * 0.03]) { box(g, 0.04, 0.04, Z.bt0 - Z.bt1 - 0.2, m.lampW, lx, CEIL - 0.12, (Z.bt0 + Z.bt1) / 2); box(g, 0.04, 0.03, Z.bt0 - Z.bt1 - 0.2, m.lampW, lx, 0.06, (Z.bt0 + Z.bt1) / 2); } // 벽 위·아래 LED 줄
    for (const T of TUBS) {
      const tx = cx, tz = T.z, ox = TH.x, oz = TH.z, r = TH.rim;
      rbox(g, 2 * ox, TH.rimH, r, 0.04, m.rim, tx, TH.rimH / 2, tz + oz - r / 2); rbox(g, 2 * ox, TH.rimH, r, 0.04, m.rim, tx, TH.rimH / 2, tz - oz + r / 2);
      rbox(g, r, TH.rimH, 2 * oz - 2 * r + 0.02, 0.04, m.rim, tx - ox + r / 2, TH.rimH / 2, tz); rbox(g, r, TH.rimH, 2 * oz - 2 * r + 0.02, 0.04, m.rim, tx + ox - r / 2, TH.rimH / 2, tz);
      const ix = ox - r, iz = oz - r, dep = -TH.floor;
      for (const [w, d, x, z] of [[2 * ix, 0.02, tx, tz + iz], [2 * ix, 0.02, tx, tz - iz], [0.02, 2 * iz, tx - ix, tz], [0.02, 2 * iz, tx + ix, tz]]) box(g, w, dep, d, m.tubIn, x, TH.floor / 2, z);
      floor(tx - ix, tx + ix, tz + iz, tz - iz, m.tubIn, TH.floor + 0.005);
      floor(tx - ix, tx + ix, tz + iz, tz - iz, T.hot ? m.water : m.waterC, TH.water);
      // 탕 안 계단 턱(앉는 단)
      for (const e of [-1, 1]) box(g, 0.45, 0.32, 2 * iz - 0.1, m.rim, tx + e * (ix - 0.23), TH.floor + 0.16, tz);
      sign(T.hot ? ['온탕  40°C'] : ['냉탕  18°C'], 1.2, 0.3, { w: 512, h: 128, bg: T.hot ? '#CC0000' : '#1F5FD6', fg: '#fff', font: '800 64px "Asta Sans", Inter, sans-serif' }, tx, 1.0, tz + oz - 0.02);
      cyl(g, 0.02, 0.02, 0.9, m.chrome, tx, 0.45, tz + oz - 0.04, 8);
      let k = 0; for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const sx = tx + e * (ix - 0.4), sz = tz - 2.25 + i * 1.5; seat(`spa:tb:${S}:${T.hot ? 'h' : 'c'}:${k++}`, sx, sz, -e, 0, 0.7); }
    }
    // 샤워(앉아서 씻는 칸): 바깥 벽·가운데 벽 12칸씩, 원목방 쪽 벽은 문 양옆
    const NSH = LOW ? 9 : 12;
    const col = (wallLx, face) => { for (let i = 0; i < NSH; i++) showers.push(showerUnit(g, m, s, wallLx, Z.bt0 - 0.95 - i * (21.8 / (NSH - 1)), face, 0)); };
    col(s * IW, -s); col(s * DIV, s);
    for (const lx of [1.6, 2.9, 4.2, 5.5, 6.8, 11.2, 12.5, 13.8, 15.1]) showers.push(showerUnit(g, m, s, s * lx, Z.bt1 + 0.02, 0, 1));
    // 목욕탕 ↔ 원목방 벽(유리문)
    wallX(Z.bt1, Z.wd0, segs(0.9), m.bathW);
    U(box(g, 1.8, CEIL - 2.5, Z.bt1 - Z.wd0, m.bathW, cx, 2.5 + (CEIL - 2.5) / 2, (Z.bt1 + Z.wd0) / 2));
    doors.push(slide(g, m, cx, (Z.bt1 + Z.wd0) / 2, 0.9, 2.5));
    sign(['원목방 · 드라이  →'], 1.6, 0.37, { w: 512, h: 128, bg: '#BC9062', fg: '#fff', font: '800 50px "Asta Sans", Inter, sans-serif' }, cx, 2.8, Z.bt1 + 0.012);

    // ── 원목방(목욕탕 다음, 홀 앞): 사방이 원목, 드라이기 화장대·탈의 칸·사우나복과 양머리 수건 선반 ──
    floor(lo, hi, Z.wd0, Z.wd1, m.hallF); ceil(lo, hi, Z.wd0, Z.wd1, m.cedarC, CEIL);
    lining(x1, Z.wd0, Z.wd1, m.cedar, s); lining(x0 + s * 0.006, Z.wd0, Z.wd1, m.cedar, -s);
    liningZ(Z.wd0 - 0.006, lo, hi, m.cedar, false, [[cx, 0.9, 2.5]]); liningZ(Z.wd1 + 0.006, lo, hi, m.cedar, true, [[cx, 1.1, 2.6]]);
    for (let i = 0; i < 4; i++) box(g, hi - lo, 0.18, 0.14, m.woodD, mid, CEIL - 0.09, Z.wd0 - 0.8 - i * 1.5);
    for (let i = 0; i < 4; i++) { const px = lo + (i + 0.5) * (hi - lo) / 4; cyl(g, 0.008, 0.008, 0.9, m.black, px, CEIL - 0.45, (Z.wd0 + Z.wd1) / 2, 4); cyl(g, 0.22, 0.12, 0.22, m.woodD, px, CEIL - 0.98, (Z.wd0 + Z.wd1) / 2, 14); cyl(g, 0.1, 0.1, 0.03, m.lamp, px, CEIL - 1.1, (Z.wd0 + Z.wd1) / 2, 12); }
    for (const zz of [Z.wd0 - 0.08, Z.wd1 + 0.08]) box(g, hi - lo - 0.3, 0.035, 0.05, m.glow, mid, CEIL - 0.06, zz);
    const kx = s * (IW - 0.35), kz = (Z.wd0 + Z.wd1) / 2, KL = 4.6;
    box(g, 0.7, 0.85, KL, m.walnut, kx, 0.425, kz); box(g, 0.76, 0.06, KL + 0.06, m.marbleW, kx, 0.88, kz);
    R(s * (IW - 0.75), s * IW, kz - KL / 2, kz + KL / 2);
    box(g, 0.03, 1.4, KL - 0.3, m.mirror, s * (IW - 0.02), 1.75, kz); box(g, 0.05, 1.55, KL - 0.15, m.walnut, s * (IW - 0.004), 1.75, kz);
    box(g, 0.05, 0.04, KL - 0.3, m.glow, s * (IW - 0.06), 2.55, kz);
    const dryers = [];
    for (const k of [-1, 0, 1]) {
      const dz = kz + k * 1.4, dr = new THREE.Group(); dr.position.set(kx - s * 0.05, 0.96, dz);
      box(dr, 0.1, 0.14, 0.1, m.black, 0, 0, 0);
      const body = new THREE.Group(); body.position.set(0, 0.16, 0); dr.add(body);
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.24, 14), M(s < 0 ? '#2c2c2c' : '#f2f2f2', { rough: 0.35 })); b1.rotation.z = Math.PI / 2; b1.position.set(-s * 0.06, 0.06, 0); body.add(b1);
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 10), m.black); h1.position.set(0, -0.04, 0); body.add(h1);
      g.add(dr); dryers.push({ g: dr, body, z: dz });
      cyl(g, 0.2, 0.18, 0.05, m.wood, kx - s * 0.95, 0.5, dz, 16); cyl(g, 0.04, 0.04, 0.48, m.chrome, kx - s * 0.95, 0.24, dz, 8);
      seat(`spa:dr:${S}:${k + 1}`, kx - s * 0.95, dz, s, 0, 0.6);
    }
    for (let i = 0; i < 3; i++) cyl(g, 0.035, 0.035, 0.18, M(['#7fc6a4', '#f4a6c8', '#ffffff'][i]), kx - s * 0.05, 1.0, kz - 2.0 + i * 0.12, 10);
    picks.push({ kind: 'dryer', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(kx, kz).x, 1.1, Fm.toW(kx, kz).z), new THREE.Vector3(1.0, 1.1, KL)), dryers });
    const rx = s * (DIV + 0.35), rz = kz;
    box(g, 0.04, 2.2, 2.4, m.walnut, rx - s * 0.29, 1.1, rz - 0.9);
    for (const e of [-1, 1]) box(g, 0.6, 2.2, 0.05, m.walnut, rx, 1.1, rz - 0.9 + e * 1.2);
    for (let i = 1; i < 4; i++) box(g, 0.56, 2.0, 0.03, m.walnut, rx, 1.1, rz - 2.1 + i * 0.6);
    for (let k = 0; k < 5; k++) box(g, 0.6, 0.04, 2.4, m.wood, rx, 0.1 + k * 0.5, rz - 0.9);
    for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) for (let q = 0; q < 3; q++) box(g, 0.42, 0.06, 0.4, k === 3 ? m.towelW : cloth, rx + s * 0.02, 0.155 + k * 0.5 + q * 0.065, rz - 1.8 + i * 0.6 - 0.04 * (q % 2));
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Group(); sh.position.set(rx + s * 0.02, 2.22, rz - 1.8 + i * 0.6); g.add(sh);
      const bd = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 18), m.towelW); bd.rotation.x = Math.PI / 2; bd.position.y = 0.04; sh.add(bd);
      for (const e of [-1, 1]) { const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.045, 8, 14), m.towelW); r2.position.set(0, 0.13, e * 0.12); sh.add(r2); }
    }
    box(g, 0.05, 0.05, 2.2, m.rack, rx, 1.85, rz + 1.35); for (const e of [-1, 1]) { cyl(g, 0.025, 0.025, 1.85, m.rack, rx, 0.925, rz + 1.35 + e * 1.08, 8); box(g, 0.5, 0.03, 0.05, m.rack, rx, 0.02, rz + 1.35 + e * 1.08); }
    for (let i = 0; i < 6; i++) {
      const z = rz + 0.45 + i * 0.36, hg = new THREE.Group(); hg.position.set(rx, 1.85, z); hg.rotation.y = Math.PI / 2;
      const hk = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 4, 10, Math.PI), m.chrome); hk.position.y = 0.02; hg.add(hk);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.012), m.chrome); sh.position.y = -0.06; hg.add(sh);
      if (i % 2 === 0) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.58, 0.04), cloth); t.position.y = -0.36; hg.add(t); for (const e of [-1, 1]) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.04), cloth); sl.position.set(e * 0.27, -0.14, 0); sl.rotation.z = e * 0.6; hg.add(sl); } }
      else for (const e of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.5, 0.045), cloth); l.position.set(e * 0.11, -0.33, 0); hg.add(l); }
      g.add(hg);
    }
    sign(['사우나복 + 양머리', 'Click'], 1.3, 0.56, { w: 512, h: 220, bg: '#fff8ec', fg: '#5a3820', font: '800 56px "Asta Sans", Inter, sans-serif', border: s < 0 ? '#E69138' : '#F4A6C8' }, s * (DIV + 0.012), 2.85, rz, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    R(s * DIV, s * (DIV + 0.7), rz - 2.15, rz + 2.5);
    picks.push({ kind: 'rack', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(rx, rz).x, 1.3, Fm.toW(rx, rz).z), new THREE.Vector3(1.0, 2.6, 4.8)) });
    for (let i = 0; i < 3; i++) { // 탈의 칸(목욕탕 쪽 벽)
      const bx = s * (DX + 2.2 + i * 1.7), bz = Z.wd0 - 0.75;
      for (const e of [-1, 1]) { box(g, 0.06, 2.3, 1.5, m.walnut, bx + e * 0.83, 1.15, bz); R(bx + e * 0.83 - 0.04, bx + e * 0.83 + 0.04, bz - 0.75, bz + 0.75); }
      box(g, 1.72, 0.05, 0.05, m.brass, bx, 2.28, bz - 0.74);
      const ct = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.1), M(s < 0 ? '#e9e2d0' : '#f2dce4', { rough: 1, side: THREE.DoubleSide })); ct.position.set(bx - s * 0.45, 1.2, bz - 0.74); g.add(ct);
      box(g, 0.05, 0.25, 0.05, m.brass, bx, 1.9, bz + 0.7);
      cyl(g, 0.17, 0.15, 0.4, m.wood, bx + s * 0.4, 0.2, bz + 0.35, 12);
    }
    { const bx = s * 5.6; rbox(g, 3.2, 0.1, 0.5, 0.03, m.wood, bx, 0.45, kz + 0.6); for (const e of [-1, 1]) box(g, 0.08, 0.4, 0.4, m.woodD, bx + e * 1.4, 0.2, kz + 0.6); R(bx - 1.6, bx + 1.6, kz + 0.33, kz + 0.87); for (const k of [-1, 1]) seat(`spa:wd:${S}:${k}`, bx + k * 0.7, kz + 0.62, 0, 1, 0.6); }
    sign(['원목방 · 드라이 & 사우나복'], 2.6, 0.5, { w: 768, h: 150, bg: '#5a3820', fg: '#f3dfb4', font: '800 56px "Asta Sans", Inter, sans-serif' }, s * (IW - 0.04), 3.3, kz, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0.2);
    // 원목방 ↔ 홀 벽(가운데 문틀만)
    wallX(Z.wd1, Z.hl0, segs(1.1), m.cedar);
    box(g, 2.2, CEIL - 2.6, Z.wd1 - Z.hl0, m.cedar, cx, 2.6 + (CEIL - 2.6) / 2, (Z.wd1 + Z.hl0) / 2);
    for (const e of [-1, 1]) box(g, 0.12, 2.66, Z.wd1 - Z.hl0 + 0.1, m.walnut, cx + e * 1.1, 1.33, (Z.wd1 + Z.hl0) / 2);
    box(g, 2.34, 0.12, Z.wd1 - Z.hl0 + 0.1, m.walnut, cx, 2.66, (Z.wd1 + Z.hl0) / 2);
    sign(['찜질방  HALL'], 1.5, 0.37, { w: 512, h: 128, bg: '#BC9062', fg: '#fff', font: '800 54px "Asta Sans", Inter, sans-serif' }, cx, 2.95, Z.wd1 + 0.012);
  }
  for (const sh of showers) {
    for (const r of sh.rects) R(...r); seat(sh.id, sh.lx, sh.lz, sh.fx, sh.fz, -0.5);
    const sp = Fm.toW(sh.soap.x, sh.soap.z), hp = Fm.toW(sh.rod.x, sh.rod.z);
    picks.push({ kind: 'soap', sh, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(sp.x, sh.soap.y, sp.z), new THREE.Vector3(0.36, 0.3, 0.36)) });
    picks.push({ kind: 'shower', sh, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(hp.x, 1.9, hp.z), new THREE.Vector3(0.4, 1.4, 0.4)) });
  }

  // ── 공용 홀(나무 마룻바닥, 천장 높음): 왼쪽 벽 따라 불가마·황토방·얼음방, 오른쪽 벽에 출구 ──
  box(g, 2 * IN, HCEIL - CEIL, Z.wd1 - Z.hl0, m.hallW, 0, CEIL + (HCEIL - CEIL) / 2, (Z.wd1 + Z.hl0) / 2);
  floor(RX, IW, Z.hl0, Z.back, m.hallF); ceil(RX, IW, Z.hl0, Z.back, m.cedarC, HCEIL);
  for (let i = 0; i < 8; i++) box(g, IW - RX, 0.22, 0.16, m.woodD, (IW + RX) / 2, HCEIL - 0.11, Z.hl0 - 1.6 - i * 3.3);
  ceilLamps(RX + 1, 16, Z.hl0 - 1.5, Z.back + 1.5, 7, 7, HCEIL - 0.24);
  lining(IW, Z.hl0, Z.back, m.hallW, 1, HCEIL); liningZ(Z.back + 0.006, RX, IW, m.hallW, true, [], HCEIL); liningZ(Z.hl0 - 0.006, RX, IW, m.hallW, false, [[DX, 1.1, 2.6]], HCEIL);
  box(g, 0.05, 0.05, Z.hl0 - Z.back, m.glow, IW - 0.05, HCEIL - 0.3, (Z.hl0 + Z.back) / 2);
  const r = rng(9);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const mx = -7.4 + i * 4.3 + (r() - 0.5) * 0.3, mz = Z.hl0 - 5.2 - j * 3.6 + (r() - 0.5) * 0.3;
    rbox(g, MAT.w, 0.07, MAT.d, 0.03, m.futon[(i + j * 2) % 4], mx, 0.035, mz);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 6), m.wood); p.position.set(mx - MAT.w / 2 + 0.2, 0.15, mz); p.rotation.set(Math.PI / 2, 0, 0); g.add(p);
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.42), m.towelW); tw.position.set(mx + 0.55, 0.085, mz + (r() - 0.5) * 0.1); tw.rotation.y = (r() - 0.5) * 0.4; g.add(tw);
    mats.push({ id: `spa:mt:${i}:${j}`, ...Fm.toW(mx + MAT.lie, mz), ry: Math.PI / 2, cx: mx, cz: mz });
  }
  box(g, 5.2, 3.0, 0.12, m.tv, 2, 2.6, Z.back + 0.08);
  sign(['드라마 재방송', '24시 KOREAN SPA'], 4.9, 2.75, { w: 512, h: 300, bg: '#28405e', fg: '#e8f0ff', font: '700 46px "Asta Sans", Inter, sans-serif' }, 2, 2.6, Z.back + 0.15, 0, 0.8);
  for (const tx of [-1.5, 2, 5.5]) { box(g, 1.6, 0.06, 0.8, m.walnut, tx, 0.33, Z.back + 4.2); for (const e of [-1, 1]) for (const q of [-1, 1]) box(g, 0.06, 0.3, 0.06, m.walnut, tx + e * 0.7, 0.15, Z.back + 4.2 + q * 0.32); R(tx - 0.8, tx + 0.8, Z.back + 3.8, Z.back + 4.6); for (let k = 0; k < 2; k++) cyl(g, 0.05, 0.045, 0.14, M('#f4ead2', { rough: 0.4 }), tx - 0.3 + k * 0.6, 0.43, Z.back + 4.2, 10); for (const e of [-1, 1]) { box(g, 0.7, 0.12, 0.6, M(['#c96a4a', '#5a7ab0'][e > 0 ? 1 : 0], { rough: 0.95 }), tx + e * 0.45, 0.06, Z.back + 5.0); seat(`spa:tv:${tx}:${e}`, tx + e * 0.45, Z.back + 5.0, 0, -1, 0.7); } }
  // 식혜·맥반석 계란 매대(오른쪽 뒤)
  { const sx = 12.4, sz = Z.back + 1.6;
    box(g, 4.4, 0.95, 0.8, m.wood, sx, 0.475, sz); box(g, 4.5, 0.05, 0.9, m.woodD, sx, 0.97, sz); R(sx - 2.25, sx + 2.25, sz - 0.45, sz + 0.45);
    for (let i = 0; i < 8; i++) cyl(g, 0.05, 0.045, 0.16, M('#f4ead2', { rough: 0.4 }), sx - 1.8 + i * 0.16, 1.07, sz + 0.15, 10);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M('#a8743e', { rough: 0.6 })); e.scale.y = 1.3; e.position.set(sx + 0.5 + j * 0.09, 1.04, sz - 0.1 + i * 0.09); g.add(e); }
    box(g, 0.6, 0.05, 0.35, m.basin, sx + 0.68, 1.0, sz);
    sign(['식혜 · 맥반석 계란'], 3.2, 0.8, { w: 512, h: 128, bg: '#fff7e6', fg: '#6b3e14', font: '800 54px "Asta Sans", Inter, sans-serif' }, sx, 2.6, Z.back + 0.03); }
  const CC = ['#c96a4a', '#7a9a5a', '#d9a441', '#5a7ab0', '#b56a9a'];
  for (let i = 0; i < 9; i++) { const cx = -6.5 + i * 2.7; if (Math.abs(cx - DX) < 1.5) continue; box(g, 1.1, 0.25, 0.7, M(CC[i % 5], { rough: 0.95 }), cx, 0.125, Z.hl0 - 0.55); seat(`spa:hl:${i}`, cx, Z.hl0 - 0.6, 0, -1, 0.7); R(cx - 0.55, cx + 0.55, Z.hl0 - 0.2, Z.hl0 - 0.9); }
  for (let i = 0; i < 4; i++) { const cz = Z.hl0 - 4 - i * 4; box(g, 0.7, 0.25, 1.1, M(CC[(i + 2) % 5], { rough: 0.95 }), IW - 0.4, 0.125, cz); seat(`spa:hs:1:${i}`, IW - 0.45, cz, -1, 0, 0.7); R(IW - 0.75, IW, cz - 0.55, cz + 0.55); }
  plant(IW - 0.6, Z.hl0 - 0.8, 1.2);
  // 출구(오른쪽 벽): 짙은 나무 양문 + 초록 EXIT 등, 앞에 서면 회전문 앞으로 나감
  { const ez = EXZ, ex = IW - 0.03;
    box(g, 0.1, 2.7, 2.1, m.walnut, ex, 1.35, ez); box(g, 0.08, 0.14, 2.3, m.brass, ex - 0.02, 2.72, ez);
    for (const e of [-1, 1]) { box(g, 0.06, 2.42, 0.88, m.woodD, ex - 0.06, 1.25, ez + e * 0.46); box(g, 0.05, 0.05, 0.6, m.chrome, ex - 0.13, 1.05, ez + e * 0.42); }
    sign(['출구  EXIT  →'], 1.6, 0.42, { w: 512, h: 128, bg: '#0f7a33', fg: '#ffffff', font: '800 60px Inter, "Asta Sans", sans-serif' }, ex - 0.02, 3.05, ez, -Math.PI / 2, 1.0);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), M('#2f8a4a', { rough: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.position.set(IW - 0.6, 0.012, ez); g.add(fl);
  }
  sideRooms();
  for (const o of g.children) if (o.isMesh) U(o); // m 단위 UV(대리석·화강암·황토·얼음)
  return { rects, seats, picks, showers, strips, doors, mats, embers, rooms: ROOMS_SIDE };

  // ── 왼쪽 벽 방 셋(앞 → 뒤): 불가마 88°C · 황토방 65°C · 얼음방 -5°C ──
  function sideRooms() {
    const L = (Z.hl0 - Z.back) / 3, xa = -IW, xb = RX - RT / 2, wx = (xa + xb) / 2, ww = xb - xa;
    ROOM_DEF.forEach(([k, name, temp], i) => {
      const z0 = Z.hl0 - i * L, z1 = z0 - L, zc = (z0 + z1) / 2, wm = k === 'kiln' ? m.kilnB : k === 'clay' ? m.clay : m.ice;
      const zt = i === 0 ? z0 - 0.006 : z0 - RT / 2 - 0.012, zb = i === 2 ? z1 + 0.006 : z1 + RT / 2 + 0.012; // 방 안쪽 앞·뒤 면
      // 앞벽(홀 쪽, 문 1.4 × 2.3) + 방 사이 벽
      for (const [a, b] of [[z0, zc + 0.7], [zc - 0.7, z1]]) { U(box(g, RT, HCEIL, a - b, wm, RX, HCEIL / 2, (a + b) / 2)); R(RX - RT / 2, RX + RT / 2, a, b); }
      U(box(g, RT, HCEIL - 2.3, 1.4, wm, RX, 2.3 + (HCEIL - 2.3) / 2, zc));
      if (i > 0) { U(box(g, ww + RT, HCEIL, RT, wm, wx + RT / 2, HCEIL / 2, z0)); R(xa, RX, z0 + RT / 2, z0 - RT / 2); }
      lining(xa, z0, z1, wm, -1, RH); liningZ(zt, xa, xb, wm, false, [], RH); liningZ(zb, xa, xb, wm, true, [], RH);
      // 문틀
      const fm = k === 'ice' ? m.iceC : m.log;
      for (const e of [-1, 1]) box(g, RT + 0.16, 2.4, 0.16, fm, RX, 1.2, zc + e * 0.78); box(g, RT + 0.16, 0.18, 1.72, fm, RX, 2.39, zc);
      sign([`${name}  ${temp}`], 2.0, 0.5, { w: 640, h: 160, bg: k === 'kiln' ? '#2a1208' : k === 'clay' ? '#5a3820' : '#e8f6ff', fg: k === 'kiln' ? '#ff9a4a' : k === 'clay' ? '#f3dfb4' : '#1d5f9a', font: '800 74px "Asta Sans", Inter, sans-serif', border: k === 'kiln' ? '#ff6a1a' : k === 'clay' ? '#c98a4e' : '#7cc2ee' }, RX + RT / 2 + 0.02, 2.95, zc, Math.PI / 2, 0.5);
      ROOMS_SIDE.push({ k, x0: xa, x1: xb, z0: zt, z1: zb, zc });
      if (k === 'kiln') kilnRoom(xa, xb, z0, z1, zc, zt, zb, i); else if (k === 'clay') clayRoom(xa, xb, z0, z1, zc, zt, zb); else iceRoom(xa, xb, z0, z1, zc, zt, zb);
    });
  }
  // 미친 불가마: 그을린 내화 벽돌 돔, 가운데 쇠창살 뒤 이글거리는 숯, 가마니 바닥, 벽돌 단 위 자리
  function kilnRoom(xa, xb, z0, z1, zc, zt, zb) {
    const cxr = (xa + xb) / 2, hw = (xb - xa) / 2, hd = (zt - zb) / 2;
    floor(xa, xb, zt, zb, m.burlap, 0.006);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI / 2), m.kilnB); dome.material = m.kilnB; dome.geometry.scale(-1, 1, 1); // 안에서 보이게 면 뒤집기
    dome.scale.set(hw * 1.42, 2.4, hd * 1.42); dome.position.set(cxr, 1.15, (zt + zb) / 2); g.add(dome);
    ceil(xa, xb, zt, zb, m.kilnB, 3.6);
    box(g, xb - xa, 0.12, 0.12, m.iron, cxr, 1.15, zt - 0.08); box(g, xb - xa, 0.12, 0.12, m.iron, cxr, 1.15, zb + 0.08);
    // 숯 더미 + 쇠창살(뒤 벽 가운데)
    const fx = xa + 0.9;
    box(g, 1.1, 0.5, 2.6, m.kilnB, fx, 0.25, zc); R(xa, fx + 0.75, zc - 1.4, zc + 1.4);
    for (let q = 0; q < (LOW ? 18 : 40); q++) { const a = q * 2.4, rr = (q % 7) / 7; const e = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (q % 3) * 0.03, 0), embers); e.position.set(fx + Math.cos(a) * 0.4 * rr, 0.56 + (q % 4) * 0.05, zc + Math.sin(a) * 1.1 * rr); e.rotation.set(q, q * 0.7, 0); g.add(e); }
    for (let q = 0; q < 9; q++) box(g, 0.04, 1.0, 0.04, m.iron, fx + 0.6, 0.95, zc - 1.2 + q * 0.3);
    box(g, 0.05, 0.05, 2.6, m.iron, fx + 0.6, 1.45, zc); box(g, 0.05, 0.05, 2.6, m.iron, fx + 0.6, 0.5, zc);
    // 벽돌 단(앞·뒤 벽 따라) + 목침
    for (const [zz, f] of [[zt - 0.45, -1], [zb + 0.45, 1]]) {
      box(g, xb - xa - 2.2, 0.4, 0.8, m.kilnB, cxr + 1.1, 0.2, zz); R(xa + 2.2, xb, zz - 0.4, zz + 0.4);
      for (let q = 0; q < 3; q++) { const sx = xa + 2.9 + q * 1.3; box(g, 0.7, 0.03, 0.7, m.burlap, sx, 0.415, zz); seat(`spa:kiln:${f}:${q}`, sx, zz, 0, -f, 0.65); }
    }
    for (let q = 0; q < 3; q++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 6), m.log); p.rotation.z = Math.PI / 2; p.position.set(xb - 1.2, 0.1, zc - 1 + q); g.add(p); }
    sign(['88°C', '오래 있으면 위험!'], 1.1, 0.55, { w: 400, h: 200, bg: '#1a0a04', fg: '#ff7a2a', font: '800 56px "Asta Sans", Inter, sans-serif' }, xb - 0.02, 2.2, zc + 2.1, -Math.PI / 2, 0.8);
    // 앞면 위 불가마 아치(홀 쪽 장식)
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.12, 8, 18, Math.PI), m.kilnB); arch.rotation.y = Math.PI / 2; arch.position.set(RX + RT / 2 + 0.06, 2.3, zc); g.add(arch);
    const glowP = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.18), embers); glowP.rotation.y = Math.PI / 2; glowP.position.set(RX + RT / 2 + 0.03, 0.09, zc); g.add(glowP);
  }
  // 황토방: 황토 미장 벽·통나무 들보·서까래, 바닥에 황토볼 자리, 은은한 갓등
  function clayRoom(xa, xb, z0, z1, zc, zt, zb) {
    const cxr = (xa + xb) / 2;
    floor(xa, xb, zt, zb, m.clay, 0.006); ceil(xa, xb, zt, zb, m.clay, RH);
    for (let q = 0; q < 4; q++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, zt - zb, 10), m.log); b.rotation.x = Math.PI / 2; b.position.set(xa + 0.9 + q * 1.7, RH - 0.15, (zt + zb) / 2); g.add(b); }
    for (let q = 0; q < 7; q++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, xb - xa, 8), m.log); b.rotation.z = Math.PI / 2; b.position.set(cxr, RH - 0.34, zt - 0.6 - q * ((zt - zb - 1.2) / 6)); g.add(b); }
    // 황토볼 바닥(나무 틀 안 동글동글한 공)
    const bx0 = xa + 0.4, bx1 = xb - 1.6, bz0 = zt - 0.5, bz1 = zb + 0.5;
    for (const [w, d, x, z] of [[bx1 - bx0, 0.1, (bx0 + bx1) / 2, bz0], [bx1 - bx0, 0.1, (bx0 + bx1) / 2, bz1], [0.1, bz0 - bz1, bx0, (bz0 + bz1) / 2], [0.1, bz0 - bz1, bx1, (bz0 + bz1) / 2]]) box(g, w, 0.14, d, m.log, x, 0.07, z);
    const NB = LOW ? 500 : 1600, ballG = new THREE.SphereGeometry(0.045, 7, 5), im = new THREE.InstancedMesh(ballG, M('#b8743c', { rough: 0.9 }), NB), mt = new THREE.Matrix4(), cl = new THREE.Color(), rr = rng(31);
    for (let q = 0; q < NB; q++) { mt.makeTranslation(bx0 + 0.08 + rr() * (bx1 - bx0 - 0.16), 0.05 + rr() * 0.05, bz1 + 0.08 + rr() * (bz0 - bz1 - 0.16)); im.setMatrixAt(q, mt); im.setColorAt(q, cl.set('#b8743c').offsetHSL((rr() - 0.5) * 0.03, 0, (rr() - 0.5) * 0.12)); }
    g.add(im);
    for (let q = 0; q < 6; q++) { const sz = zt - 1.0 - q * ((zt - zb - 2) / 5); box(g, 0.9, 0.02, 0.6, m.burlap, cxr - 0.3, 0.11, sz); seat(`spa:clay:${q}`, cxr - 0.3, sz, 1, 0, 0.7); }
    for (const zz of [zt - 1.5, zb + 1.5]) { cyl(g, 0.008, 0.008, 0.6, m.black, cxr, RH - 0.5, zz, 4); cyl(g, 0.26, 0.12, 0.2, m.burlap, cxr, RH - 0.85, zz, 14); cyl(g, 0.1, 0.1, 0.03, m.lamp, cxr, RH - 0.95, zz, 12); }
    for (let q = 0; q < 5; q++) { const hz = zt - 1.2 - q * 1.4; for (let k2 = 0; k2 < 4; k2++) cyl(g, 0.02, 0.005, 0.35, M('#7a8a3a', { rough: 0.9 }), xa + 0.18 + k2 * 0.06, 2.4, hz, 5); } // 말린 약초
    box(g, 1.2, 0.5, 1.6, m.log, xb - 0.9, 0.25, zt - 1.2); R(xb - 1.5, xb - 0.3, zt - 0.4, zt - 2.0);
    for (let q = 0; q < 6; q++) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M('#a8743e', { rough: 0.6 })); e.scale.y = 1.3; e.position.set(xb - 1.1 + (q % 3) * 0.12, 0.55, zt - 1.0 - (q / 3 | 0) * 0.12); g.add(e); }
    sign(['65°C'], 0.8, 0.36, { w: 300, h: 140, bg: '#5a3820', fg: '#f3dfb4', font: '800 70px "Asta Sans", Inter, sans-serif' }, xb - 0.02, 2.2, zc + 2.1, -Math.PI / 2, 0.4);
  }
  // 얼음방: 얼음 블록 벽, 고드름, 눈 바닥, 얼음 조각상·얼음 벤치
  function iceRoom(xa, xb, z0, z1, zc, zt, zb) {
    const cxr = (xa + xb) / 2;
    floor(xa, xb, zt, zb, m.snow, 0.006); ceil(xa, xb, zt, zb, m.ice, RH);
    const NI = LOW ? 40 : 110, icG = new THREE.ConeGeometry(0.05, 1, 6), im = new THREE.InstancedMesh(icG, m.iceC, NI), mt = new THREE.Matrix4(), rr = rng(17);
    const qd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let q = 0; q < NI; q++) { const L = 0.15 + rr() * 0.6; v.set(xa + 0.2 + rr() * (xb - xa - 0.4), RH - L / 2, zb + 0.2 + rr() * (zt - zb - 0.4)); sc.set(0.6 + rr(), L, 0.6 + rr()); mt.compose(v, qd, sc); im.setMatrixAt(q, mt); }
    g.add(im);
    // 얼음 벤치(앞·뒤) + 자리
    for (const [zz, f] of [[zt - 0.5, -1], [zb + 0.5, 1]]) { box(g, xb - xa - 1.6, 0.45, 0.7, m.ice, cxr + 0.4, 0.225, zz); R(xa + 1.2, xb - 0.4, zz - 0.35, zz + 0.35); for (let q = 0; q < 3; q++) seat(`spa:ice:${f}:${q}`, xa + 2.0 + q * 1.4, zz, 0, -f, 0.6); }
    // 얼음 조각: 결정 덩어리 + 곰
    { const sx = xa + 0.9, sz = zc; box(g, 1.0, 0.4, 1.0, m.ice, sx, 0.2, sz); R(sx - 0.6, sx + 0.6, sz - 0.6, sz + 0.6); const rq = rng(4);
      for (let q = 0; q < 9; q++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 + rq() * 0.2, 0), m.iceC); c.scale.y = 2.2; c.position.set(sx + (rq() - 0.5) * 0.6, 0.6 + rq() * 0.5, sz + (rq() - 0.5) * 0.6); c.rotation.set((rq() - 0.5) * 0.6, rq() * 3, (rq() - 0.5) * 0.6); g.add(c); } }
    { const bxp = xb - 1.0, bzp = zc - 2.2, bear = new THREE.Group(); bear.position.set(bxp, 0, bzp); g.add(bear);
      const sp = (r1, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r1, 14, 10), m.iceC); o.position.set(x, y, z); o.scale.set(sx, sy, sz); bear.add(o); };
      sp(0.42, 0, 0.55, 0, 1, 1.1, 0.85); sp(0.27, 0, 1.15, 0.05); sp(0.1, -0.18, 1.36, 0.02); sp(0.1, 0.18, 1.36, 0.02); sp(0.11, 0, 1.08, 0.28, 1, 0.8, 1); for (const e of [-1, 1]) { sp(0.14, e * 0.32, 0.75, 0.2, 0.8, 1.3, 0.8); sp(0.16, e * 0.22, 0.15, 0.1, 1, 0.8, 1.2); }
      R(bxp - 0.5, bxp + 0.5, bzp - 0.5, bzp + 0.5); }
    for (const zz of [zt - 2, zb + 2]) { box(g, 1.2, 0.04, 1.2, M('#e6f6ff', { emissive: '#cdeeff', ei: 1.0 }), cxr, RH - 0.03, zz); }
    sign(['-5°C'], 0.8, 0.36, { w: 300, h: 140, bg: '#e8f6ff', fg: '#1d5f9a', font: '800 70px "Asta Sans", Inter, sans-serif' }, xb - 0.02, 2.2, zc + 2.1, -Math.PI / 2, 0.4);
  }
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
  box(u, 0.05, 2.15, 0.85, M('#e9e9e9', { rough: 0.25 }), -0.55, 1.075, 0.43); // 칸막이(사람 키보다 높게)
  box(u, 0.07, 0.06, 0.87, m.chrome, -0.55, 2.16, 0.43);
  box(u, 0.9, 0.05, 0.2, M('#f6f6f6', { rough: 0.3 }), 0, 0.92, 0.12); // 선반
  box(u, 0.62, 0.85, 0.02, m.mirror, 0, 1.52, 0.04); box(u, 0.66, 0.89, 0.015, m.chrome, 0, 1.52, 0.03);
  cyl(u, 0.02, 0.02, 1.7, m.chrome, 0.32, 1.75, 0.05, 8); // 샤워 봉(손 샤워기 걸이)
  const hh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.22, 10), m.chrome); hh.position.set(0.32, 1.95, 0.1); hh.rotation.x = 0.3; u.add(hh); // 손 샤워기
  const head = new THREE.Group(); head.position.set(0, 2.5, 0.42); u.add(head);
  head.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.08, 0.05, 20), m.chrome)); // 해바라기 샤워
  box(u, 0.03, 0.03, 0.42, m.chrome, 0, 2.53, 0.21); cyl(u, 0.015, 0.015, 0.6, m.chrome, 0, 2.25, 0.02, 8);
  box(u, 0.14, 0.06, 0.08, m.chrome, -0.12, 0.72, 0.07); box(u, 0.03, 0.03, 0.14, m.chrome, -0.12, 0.69, 0.14); // 수도꼭지
  for (let i = 0; i < 3; i++) cyl(u, 0.03, 0.03, 0.16, M(['#2a7de1', '#ffffff', '#f2a541'][i], { rough: 0.4 }), -0.36 + i * 0.09, 1.03, 0.12, 8);
  // 비누 받침 + 비누(클릭)
  box(u, 0.16, 0.02, 0.11, m.chrome, 0.24, 0.955, 0.13);
  rbox(u, 0.11, 0.04, 0.07, 0.015, m.soap[Math.abs(Math.round(wz * 7 + wl)) % 3], 0.24, 0.985, 0.13);
  cyl(u, 0.17, 0.14, 0.36, pink ? m.stoolP : m.stool, 0, 0.18, 0.55, 14);
  cyl(u, 0.2, 0.15, 0.12, pink ? m.basinP : m.basin, 0.42, 0.06, 0.5, 16);
  u.updateMatrixWorld(true);
  const toL = (x, z) => new THREE.Vector3(x, 0, z).applyMatrix4(u.matrix);
  const c = toL(0, 0.55);
  const id = `spa:sh:${s < 0 ? 'm' : 'f'}:${Math.round(wl * 10)}:${Math.round(wz * 10)}`;
  const q = toL(-0.55, 0.0), q2 = toL(-0.55, 0.85);
  const rects = fx ? [[Math.min(q.x, q2.x), Math.max(q.x, q2.x), q.z - 0.04, q.z + 0.04]] : [[q.x - 0.04, q.x + 0.04, Math.min(q.z, q2.z), Math.max(q.z, q2.z)]];
  const hp = toL(0, 0.42), sp = toL(0.24, 0.13), rp = toL(0.2, 0.15);
  return { lx: c.x, lz: c.z, head: { x: hp.x, y: 2.48, z: hp.z }, soap: { x: sp.x, y: 0.99, z: sp.z }, rod: { x: rp.x, z: rp.z }, rects, id, fx: -fx, fz: -fz, on: 0 };
}

export function buildSpa(statics, scene) {
  const m = mats();
  const ext = new THREE.Group(); ext.position.set(SPA.x, 0, SPA.Z0); statics.add(ext);
  exterior(ext, m);
  const dyn = new THREE.Group(); dyn.name = 'live-spa'; dyn.position.copy(ext.position); scene.add(dyn);
  const door = revolving(dyn, m);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'spa'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner, m);
  // 움직이는 것(줄 커튼·미닫이·드라이기)은 합치기 전에 떼어 live 로(두 번 그려지지 않게)
  const movers = [];
  for (const st of inn.strips) movers.push(st.m);
  for (const d of inn.doors) movers.push(d.L, d.R);
  for (const p of inn.picks) if (p.dryers) for (const d of p.dryers) movers.push(d.g);
  for (const o of movers) o.parent?.remove(o);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  const live = new THREE.Group(); room.add(live);
  for (const o of movers) live.add(o);
  // 샤워 물줄기: 원뿔(흐르는 줄무늬 텍스처), 켜진 것만 보임
  const sTex = streakTex(); sTex.repeat.set(2, 1.5);
  const sMat = new THREE.MeshBasicMaterial({ map: sTex, color: '#d6ecff', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const sGeo = new THREE.CylinderGeometry(0.11, 0.5, 2.4, 16, 1, true); sGeo.translate(0, -1.2, 0);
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
  const seeds = Array.from({ length: NST * 2 }, (_, i) => ({ s: i < NST ? -1 : 1, x: (Math.random() - 0.5) * 2 * (TH.x - 0.5), z: (Math.random() - 0.5) * 2 * (TH.z - 0.5), p: Math.random() }));
  // 직원(로비 카운터 뒤): 흰 티 + 주황 반바지, 양머리 수건
  const staff = makeAvatar({ seed: 'sp-staff', look: { hs: 1, hc: 4, top: 0, tc: 13, bot: 5, bc: 13, bd: 0, ow: 0, ew: 5 } });
  { const w = Fm.toW(0, -7.6); staff.g.position.set(w.x, 0, w.z); staff.g.rotation.y = 0; scene.add(staff.g); }

  // 실내 채움 빛(밤에 얼굴이 새까매지지 않게): 처음부터 장면에 두고 세기만 바꿈(빛 개수가 바뀌면 재질이 다시 컴파일됨)
  const fill = new THREE.HemisphereLight('#fff6e8', '#b8a890', 0); fill.name = 'live-spalight'; scene.add(fill);
  const out = { seats: inn.seats, colliders: [], labels: [{ n: '사우나', ...Fm.toW(0, -D / 2) }], rooms: [room], Fm };
  out.rects = [...Fm.wallRects(), ...inn.rects];
  // 걷기: 앞 인도 + 안(문으로만) + 회전문 통 안에서는 날개 사이 칸을 따라 돎
  out.clampWalk = (P) => {
    if (!Fm.clampWalk(P)) return false;
    if (out.blockTub && P.y < 0.9) { const t = tubAt(P.x, P.z); if (t && out.blockTub()) {
      const L = Fm.toL(P.x, P.z), dx = L.lx - t.s * DX, dz = L.lz - t.T.z, ex = TH.x + 0.12 - Math.abs(dx), ez = TH.z + 0.12 - Math.abs(dz);
      const w = ex < ez ? Fm.toW(t.s * DX + Math.sign(dx || 1) * (TH.x + 0.12), L.lz) : Fm.toW(L.lx, t.T.z + Math.sign(dz || 1) * (TH.z + 0.12)); P.x = w.x; P.z = w.z; out.onBlock?.(); } }
    const L = Fm.toL(P.x, P.z), dx = L.lx, dz = L.lz - RD.z, d = Math.hypot(dx, dz);
    if (d < RD.r + 0.3) {
      let nx = dx, nz = dz;
      if (d < 0.45) { const ex = Math.abs(dx) < 0.12 ? (dx < 0 ? -0.12 : 0.12) : dx, e = Math.hypot(ex, dz), k = 0.45 / e; nx = ex * k; nz = dz * k; } // 가운데 기둥: 옆으로 비켜 돎
      if (Math.abs(dx) > Math.abs(dz) && d > RD.r - 0.32) { const k = (RD.r - 0.32) / d; nx = dx * k; nz = dz * k; } // 옆 유리
      if (nx !== dx || nz !== dz) { const w = Fm.toW(nx, RD.z + nz); P.x = w.x; P.z = w.z; }
    }
    return true;
  };
  out.inDoor = (x, z) => { const L = Fm.toL(x, z); return Math.hypot(L.lx, L.lz - RD.z) < RD.r + 0.1; };
  // 요(바닥 매트): 가장 가까운 요 자리
  out.mat = (x, z) => { const L = Fm.toL(x, z); let best = null, bd = 1.3;
    for (const q of inn.mats) { const d = Math.hypot(L.lx - q.cx, L.lz - q.cz); if (d < bd) { bd = d; best = q; } } return best; };
  out.inside = (x, z) => { const L = Fm.toL(x, z); return L.lz < -0.3 && L.lz > -D && Math.abs(L.lx) < W; };
  // 카메라 상자: 지금 있는 방
  const ROOMS = [];
  for (const q of inn.rooms) ROOMS.push({ x0: q.x0 + 0.15, x1: q.x1 - 0.15, z0: q.z1 + 0.15, z1: q.z0 - 0.15, c: RH - 0.25 }); // 방 셋이 먼저(홀보다 우선)
  ROOMS.push({ x0: -IW + 0.15, x1: IW - 0.15, z0: Z.lob + 0.2, z1: -0.6, c: CEIL - 0.3 }, { x0: RX + 0.3, x1: IW - 0.15, z0: Z.back + 0.2, z1: Z.hl0 - 0.2, c: HCEIL - 0.3 });
  for (const s of [-1, 1]) {
    const a = s < 0 ? -IW + 0.15 : DIV + 0.15, b = s < 0 ? -DIV - 0.15 : IW - 0.15;
    ROOMS.push({ x0: a, x1: b, z0: Z.cor1 + 0.15, z1: Z.cor0 - 0.15, c: 2.7 }, { x0: a, x1: b, z0: Z.lk1 + 0.2, z1: Z.lk0 - 0.2, c: CEIL - 0.3 }, { x0: a, x1: b, z0: Z.bt1 + 0.2, z1: Z.bt0 - 0.2, c: CEIL - 0.3 }, { x0: a, x1: b, z0: Z.wd1 + 0.2, z1: Z.wd0 - 0.2, c: CEIL - 0.3 });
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
  out.zone = (x, z) => { const L = Fm.toL(x, z); if (L.lz > Z.cor0 + 0.05 || L.lz < Z.wd1 - 0.25 || Math.abs(L.lx) > W) return null; return L.lx < 0 ? 'm' : 'f'; };
  // 구역 이름: lob 로비 · cor 복도 · lk 탈의실 · bt 목욕탕 · wd 원목방 · hall 홀(방 셋 포함) · null 밖
  out.area = (x, z) => { const L = Fm.toL(x, z); if (L.lz > -0.3 || L.lz < -D || Math.abs(L.lx) > W) return null;
    if (L.lz > Z.lob) return 'lob'; if (L.lz > Z.cor1) return 'cor'; if (L.lz > Z.lk1 + 0.1) return 'lk'; if (L.lz > Z.bt1) return 'bt'; if (L.lz > Z.wd1) return 'wd'; return 'hall'; };
  out.roomAt = (x, z) => { const L = Fm.toL(x, z); for (const q of inn.rooms) if (L.lx > q.x0 && L.lx < q.x1 + 0.1 && L.lz < q.z0 && L.lz > q.z1) return q.k; return null; };
  out.exitAt = (x, z) => { const L = Fm.toL(x, z); return L.lx > IW - 1.0 && Math.abs(L.lz - EXZ) < 1.0; };
  out.exitPos = { ...Fm.toW(0, 2.8), ry: 0 };
  // 탕 막기: main 이 정함(씻었는지). 막히면 탕 밖 가장 가까운 테두리 밖으로 밀어내고 onBlock
  out.blockTub = null; out.onBlock = null;
  out.sideAt = (x, z) => { const L = Fm.toL(x, z); return L.lx < 0 ? -1 : 1; };
  // 샤워: 켜진 칸 아래면 true(사람이 서 있거나 앉은 칸이 켜짐)
  const shW = inn.showers.map((sh) => ({ sh, ...Fm.toW(sh.lx, sh.lz) }));
  out.showers = shW; // 테스트용
  out.showerAt = (x, z) => shW.some((q) => q.sh.on > 0.5 && Math.hypot(q.x - x, q.z - z) < SHOWER_R + 0.25);
  out.showerSpot = (x, z) => shW.some((q) => Math.hypot(q.x - x, q.z - z) < SHOWER_R + 0.6);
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
  out.hint = (t) => ({ rack: 'Click  사우나복 + 양머리', dryer: 'Click  드라이기로 말리기', soap: 'Click  비누칠하기', shower: 'Click  샤워기 틀기' })[t.kind];
  out.showNear = (cx, cz) => { const v = Math.hypot(cx - SPA.x, cz - (SPA.Z0 - D / 2)) < 110; room.visible = v; staff.g.visible = v; };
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
    let held = false;
    if (P) { const L = Fm.toL(P.x, P.z), dx = L.lx, dz = L.lz - RD.z;
      if (Math.hypot(dx, dz) < RD.r) { // 내가 통 안: 날개가 내 앞뒤에 오도록 내 각도를 따라감
        const phi = Math.atan2(dx, dz), Q = Math.PI / 2; let tgt = phi - Math.PI / 4;
        let dd = tgt - door.rotation.y; dd -= Math.round(dd / Q) * Q; door.rotation.y += dd * Math.min(1, dt * 10); doorSpin = 0; held = true; } }
    if (!held) { doorSpin += (want * 1.1 - doorSpin) * Math.min(1, dt * 1.5); door.rotation.y += doorSpin * dt; }
    fill.intensity = P && out.inside(P.x, P.z) ? 0.55 + NOW.lamp * 1.4 : 0;
    if (!room.visible) return;
    inn.embers.emissiveIntensity = 1.8 + Math.sin(t * 7.3) * 0.35 + Math.sin(t * 2.1) * 0.3;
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
      let occ = 0; for (const p of near) if ((p.showerT > 0 || p.sw) && Math.hypot(p.x - q.x, p.z - q.z) < SHOWER_R + 0.25) occ = 1;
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
        dOwn[i] = o; dV[i] = 1 + Math.random() * 1.5; dPos[i * 3] = h.x + Math.cos(a) * rr; dPos[i * 3 + 1] = h.y - Math.random() * 2.4; dPos[i * 3 + 2] = h.z + Math.sin(a) * rr;
      }
      dG.attributes.position.needsUpdate = true; }
    // 온탕 김
    for (let i = 0; i < seeds.length; i++) {
      const e = seeds[i]; e.p += dt * 0.12; if (e.p > 1) { e.p -= 1; e.x = (Math.random() - 0.5) * 2 * (TH.x - 0.5); e.z = (Math.random() - 0.5) * 2 * (TH.z - 0.5); }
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
