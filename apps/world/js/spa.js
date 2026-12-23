// KOREAN SPA(찜질방·목욕탕, 북쪽 줄 lots 'spa', 앞면이 공원(남쪽)). 슬라이드 58~60 그림대로.
// 바깥: 베이지(#ECD698) 앞면 4단 띠(띠마다 그림자 홈), 맨 윗단 원목 글자 KOREAN SPA(JetBrains Mono, #BC9062 나뭇결),
//   둘째 단 원목 루버 띠, 맨 아랫단 가운데 회전문(하늘색 #D3E9FD 유리 날개 4장·검은 테, 사람이 다가가면 돈다).
// 안(앞 → 뒤): 로비 → 남(왼쪽)·여(오른쪽) 복도 → 줄 커튼 → 탈의실(들어서면 다 벗음) → 유리 미닫이 → 목욕탕(회색 화강암 바닥·탕,
//   사방 이음새 없는 흰 대리석, 샤워 칸: 비누 = 거품, 샤워기 = 씻기, 씻어야 탕에 들어감) → 유리 미닫이 → 원목방(드라이기·사우나복·양머리)
//   → 문틀(사우나복을 입어야 지나감, 홀에서 거꾸로는 못 감) → 남녀 공용 홀(요, 정면에 같은 폭 방 넷 불가마·황토방·얼음방·매점,
//   오른쪽 벽 출구: 초록 원에 3초 서 있으면 회전문 앞).
// 남탕·여탕 사이 가운데 벽: 서로 목소리가 안 들린다(zone → main.js mixAudio).
// 좌표: bkit frame(rot 0): 세계 = (x + lx, Z0 + lz), 안쪽이 -lz. 왼쪽(lx<0) = 남, 오른쪽(lx>0) = 여.
import * as THREE from 'three';
import { PARK } from './map.js';
import { flattenSteps } from './aquarium.js';
import { lotMid } from './lots.js';
import { Q } from './quality.js';
import { tex, M, box, cyl, plane, frame, rng, glowTex, rbox, roomSeen } from './bkit.js';
import { fontTex } from './rides.js';
import { makeAvatar } from './avatar.js';
import { NOW } from './daytime.js';

const W = 18, D = 78, H = 14, CEIL = 4, HCEIL = 5;
const SHL = 0.06, IN = W - SHL - 0.42, IW = IN - 0.03; // 바깥 껍데기는 옆 건물과 겹치지 않게 0.06 안쪽, 안감은 껍데기 안쪽 면에서 0.03 띄움(겹쳐 깜빡이지 않게)
export const SPA = { x: lotMid('spa'), Z0: -(PARK.z1 + 24.5), W, D };
const RD = { r: 1.5, z: -0.21 }; // 회전문: 가운데가 앞벽 안(두께 가운데), 반지름
const Fm = frame({ x: SPA.x, Z0: SPA.Z0, W, D, doors: [{ lx: 0, hw: RD.r + 0.05 }], ceil: CEIL - 0.3 });
// 구역(lz): 로비 -0.42..-9.5 | 벽 | 복도 -10.1..-12.2 | 벽(줄 커튼) | 탈의실(사물함, 들어서면 다 벗음) -12.7..-19.6 | 벽(유리문) | 목욕탕 -20.1..-44.1 | 벽(유리문)
//   | 원목방(드라이기·사우나복·양머리) -44.6..-50.6 | 벽(문틀) | 홀 -51.1..-77.58(정면 방 넷 lz -77.58..-71.38, 오른쪽 벽 출구 → 회전문 앞)
const Z = { lob: -9.5, cor0: -10.1, cor1: -12.2, lk0: -12.7, lk1: -19.6, bt0: -20.1, bt1: -44.1, wd0: -44.6, wd1: -50.6, hl0: -51.1, back: -(D - 0.42) };
const DX = 9; // 남녀 입구·커튼·문·홀 문 가운데 |lx|
const DIV = 0.25; // 가운데 벽 반 두께
const TUBS = [{ z: -27.7, hot: true }, { z: -36.9, hot: false }]; // 탕 가운데 lz(양쪽 같음), lx = side * DX
const TH = { x: 3.1, z: 3.4, rim: 0.38, rimH: 0.3, water: 0.12, floor: -0.6 };
const SHOWER_R = 0.6;
// 홀 정면(뒷벽) 방 넷(같은 폭): 불가마·황토방·얼음방·매점(작은 슈퍼)
const RIN = 0.2, RBK = 0.12; // 방 안 옆벽은 칸막이 면에서 0.1, 뒷벽은 건물 뒷벽 안쪽 면에서 0.12 띄움(겹치는 면 없음)
const ROOM = { hw: IW / 4, d: 6.2, t: 0.3, ch: 3.6, dw: 0.9, dh: 2.45 }; // 방 반폭(뒷벽 폭의 1/4 → 1:1:1:1)·깊이·앞벽 두께·천장·문 반폭·문 높이
const HALL_ROOMS = [{ kind: 'kiln', name: '불가마', sub: '88°C' }, { kind: 'clay', name: '황토방', sub: '65°C' }, { kind: 'ice', name: '얼음방', sub: '-5°C' }, { kind: 'snack', name: '매점', sub: '식혜 · 라면 · 맥반석 계란' }].map((r, i) => ({ ...r, x: -IW + (2 * i + 1) * (IW / 4) }));
const EXZ = -69.2; // 홀 오른쪽 벽 출구 lz
const PAD = { r: 0.75, x: IW - 1.3, hold: 3 }; // 출구 앞 초록 원(lx, lz = EXZ), 서 있어야 하는 초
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
function grainFill(x, w, h, c = '#BC9062') { woodDraw(x, w, h, c, 1, 41, 2.2); }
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
  if (dark) { x.fillStyle = typeof dark === 'string' ? dark : '#5c3d1e'; x.fillText(txt, w / 2, h / 2 + 4); return; }
  x.fillStyle = '#000'; x.fillText(txt, w / 2, h / 2 + 4);
  x.globalCompositeOperation = 'source-in'; if (fill === 'wood') grainFill(x, w, h); else if (fill === 'walnut') grainFill(x, w, h, '#4a2a12'); else { x.fillStyle = fill; x.fillRect(0, 0, w, h); }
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
    for (let k = 0; k < (Q.touch ? dots / 3 : dots); k++) { const q = r(); x.globalAlpha = 0.5 + r() * 0.5; x.fillStyle = cols[q < 0.35 ? 0 : q < 0.6 ? 1 : q < 0.9 ? 2 : 3]; const sz = 1 + r() * (q < 0.35 ? 3.2 : 2.2); x.fillRect(r() * w, r() * h, sz, sz * (0.6 + r() * 0.8)); }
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
function* exterior(g, m) {
  const X0 = W - SHL, T = 0.42;
  // 껍데기: 옆·뒤 벽, 지붕(옆 건물과 면이 겹치지 않게 SHL 만큼 안쪽)
  for (const s of [-1, 1]) { box(g, T, H, D - T, m.extW, s * (X0 - T / 2), H / 2, -(D + T) / 2); yield; } yield;
  box(g, 2 * X0, H, T, m.extW, 0, H / 2, -D + T / 2);
  box(g, 2 * X0, 0.3, D, m.walnut, 0, H + 0.15, -D / 2);
  box(g, 2 * X0 + 0.24, 0.55, 0.7, m.extD, 0, H + 0.2, 0.12); // 처마
  box(g, 2 * X0 + 0.1, 0.05, 0.08, m.glow, 0, H - 0.1, 0.44); // 처마 아래 따뜻한 빛 줄
  const BH = H / 4, DH = 3.2, OW = RD.r + 0.05; // 띠 높이, 문 높이, 문 자리 반폭
  // 맨 아랫단: 회전문 자리(가운데 2·OW)를 비우고, 문 위 상인방은 문 덮개 위부터
  for (const s of [-1, 1]) { box(g, X0 - OW, BH, T, m.extL, s * (X0 + OW) / 2, BH / 2, -T / 2); yield; } yield;
  box(g, 2 * OW, BH - DH - 0.29, T, m.extL, 0, DH + 0.29 + (BH - DH - 0.29) / 2, -T / 2);
  box(g, 2 * X0, BH, T, m.extL, 0, BH + BH / 2, -T / 2);
  box(g, 2 * X0, BH, T, m.extL, 0, 2 * BH + BH / 2, -T / 2);
  box(g, 2 * X0, BH, T, m.extL, 0, 3 * BH + BH / 2, -T / 2);
  for (let i = 1; i < 4; i++) { box(g, 2 * X0 + 0.16, 0.16, 0.3, m.walnut, 0, i * BH + 0.02, 0.15); box(g, 2 * X0, 0.04, 0.05, m.glow, 0, i * BH - 0.08, 0.27); yield; } yield; // 띠 사이 나무 턱 + 아래 빛 줄
  for (const s of [-1, 1]) { box(g, 0.3, H, 0.3, m.walnut, s * (X0 - 0.15), H / 2, 0.15); yield; } yield; // 모서리 기둥
  // 맨 윗단: 원목 글자 KOREAN SPA(앞에 나무 글자, 뒤에 짙은 그림자 판으로 두께)
  const tW = 30, tH = 3.8, y = 3 * BH + BH / 2 + 0.1;
  const front = new THREE.MeshStandardMaterial({ map: signTex('KOREAN SPA', 2048, 260, 210, 'walnut'), transparent: true, roughness: 0.6, alphaTest: 0.4 });
  const back = new THREE.MeshStandardMaterial({ map: signTex('KOREAN SPA', 2048, 260, 210, 'wood', '#22140a'), transparent: true, roughness: 0.8, alphaTest: 0.4 });
  for (let k = 0; k < 4; k++) { plane(g, tW, tH, back, 0.015 * k, y - 0.015 * k, 0.03 + k * 0.03); yield; } yield;
  plane(g, tW, tH, front, 0, y, 0.16);
  // 둘째 단: ♨ 판 두 개(문 위 양옆) + 가운데 작은 SINCE 판
  const hm = new THREE.MeshStandardMaterial({ map: tex(256, 256, (x, w, h) => { onsen(x, w / 2, h / 2, w * 0.8, '#000'); x.globalCompositeOperation = 'source-in'; woodDraw(x, w, h, '#5a3820', 1, 43, 2); }), transparent: true, alphaTest: 0.4, roughness: 0.6 });
  for (const s of [-1, 1]) { plane(g, 2.0, 2.0, hm, s * 9, BH + BH / 2, 0.02); yield; } yield;
  const sub = new THREE.MeshStandardMaterial({ map: signTex('SAUNA · JJIMJILBANG · 24H', 2048, 200, 120, '#5a3820'), transparent: true, alphaTest: 0.4, roughness: 0.7 });
  plane(g, 13, 1.27, sub, 0, BH + BH / 2, 0.02);
  // 회전문: 덮개(앞벽 두께를 가로지름)·바닥 원판·양옆 굽은 유리벽(회전하는 날개는 dyn)
  cyl(g, RD.r + 0.12, RD.r + 0.12, 0.29, m.black, 0, DH + 0.145, RD.z, 40);
  cyl(g, RD.r + 0.13, RD.r + 0.13, 0.05, m.brass, 0, DH + 0.02, RD.z, 40);
  cyl(g, RD.r + 0.02, RD.r + 0.02, 0.02, m.steel, 0, 0.01, RD.z, 40);
  for (const s of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(RD.r + 0.03, RD.r + 0.03, DH, 24, 1, true, s > 0 ? Math.PI / 4 : Math.PI * 5 / 4, Math.PI / 2), m.glass); wall.position.set(0, DH / 2, RD.z); g.add(wall);
    for (const a of [Math.PI / 4, Math.PI * 3 / 4]) { const aa = s > 0 ? a : a + Math.PI; cyl(g, 0.05, 0.05, DH, m.black, Math.sin(aa) * (RD.r + 0.03), DH / 2, RD.z + Math.cos(aa) * (RD.r + 0.03), 8); } yield;
    box(g, 0.1, DH + 0.3, T + 0.06, m.brass, s * (OW + 0.05), (DH + 0.3) / 2, -T / 2); // 문틀(벽 끝 면을 덮음)
  } yield;
  // 문 양옆 화분·벽등
  for (const s of [-1, 1]) {
    cyl(g, 0.42, 0.32, 0.75, m.pot, s * 3.2, 0.375, 1.0, 16);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), m.plant); p.scale.set(1, 1.45, 1); p.position.set(s * 3.2, 1.4, 1.0); g.add(p);
    box(g, 0.2, 0.5, 0.16, m.lamp, s * 2.3, 2.6, 0.1);
    yield;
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
function* interior(g, m) {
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
  floor(-IW, IW, -0.42, Z.lob, m.lobbyF); yield; ceil(-IW, IW, -0.42, Z.lob, m.ceil); ceilLamps(-15, 15, -1.6, -8.4, 8, 3);
  liningZ(-0.45, -IW, -RD.r - 0.05, m.marbleW, true); liningZ(-0.45, RD.r + 0.05, IW, m.marbleW, true);
  lining(-IW, -0.42, Z.lob, m.marbleW, -1); lining(IW, -0.42, Z.lob, m.marbleW, 1);
  for (const s of [-1, 1]) { box(g, 0.04, 0.12, -0.42 - Z.lob, m.walnut, s * (IW - 0.02), 0.06, (Z.lob - 0.42) / 2); box(g, 0.03, 0.03, -0.42 - Z.lob, m.brass, s * (IW - 0.02), 1.0, (Z.lob - 0.42) / 2); yield; } yield;
  // 로비 옆벽 원목 루버 판(바깥처럼)
  for (const s of [-1, 1]) for (let i = 0; i < 30; i++) box(g, 0.12, CEIL - 0.4, 0.12, m.wood, s * (IW - 0.08), (CEIL - 0.4) / 2 + 0.1, -2.4 - i * 0.2); yield;
  // 로비 뒷벽(남녀 입구)
  wallX(Z.lob, Z.cor0, [[-W, -DX - 1.1], [-DX + 1.1, DX - 1.1], [DX + 1.1, W]], m.cream);
  liningZ(Z.lob - 0.006, -IW, IW, m.marbleW, true, [[-DX, 1.1, 2.7], [DX, 1.1, 2.7]]);
  // 카운터 뒤 원목 루버 벽 + 위아래 따뜻한 빛 줄
  for (let i = 0; i < 36; i++) { box(g, 0.12, CEIL - 0.3, 0.12, m.wood, -4.5 + (i + 0.5) * 0.25, (CEIL - 0.3) / 2, Z.lob + 0.07); yield; } yield;
  box(g, 9, 0.04, 0.06, m.glow, 0, 0.05, Z.lob + 0.18); box(g, 9, 0.04, 0.06, m.glow, 0, CEIL - 0.32, Z.lob + 0.18);
  for (const e of [-1, 1]) { box(g, 0.08, CEIL, 0.2, m.brass, e * 4.6, CEIL / 2, Z.lob + 0.08); yield; } yield;
  for (const s of [-1, 1]) { // 입구 위 간판: 남 파랑·여 빨강
    sign(s < 0 ? ['남탕  MALE'] : ['여탕  FEMALE'], 2.8, 0.7, { w: 512, h: 128, bg: s < 0 ? '#1F5FD6' : '#CC0000', fg: '#fff', font: '800 62px Inter, "Asta Sans", sans-serif' }, s * DX, 3.25, Z.lob + 0.02, 0, 0.25);
    box(g, 2.3, 0.1, 0.32, m.woodD, s * DX, 2.7, Z.lob - 0.3);
    for (const e of [-1, 1]) box(g, 0.1, 2.7, 0.32, m.woodD, s * DX + e * 1.1, 1.35, Z.lob - 0.3);
    yield;
  } yield;
  // 신발장(앞벽 양옆): 작은 나무 문 격자
  const shoeT = tex(512, 512, (x, w, h) => { woodDraw(x, w, h, '#8a5a34', 4, 61, 1.1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.strokeStyle = 'rgba(25,12,4,.85)'; x.lineWidth = 4; x.strokeRect(i * 128 + 2, j * 128 + 2, 124, 124); x.fillStyle = '#d8b25a'; x.fillRect(i * 128 + 54, j * 128 + 92, 22, 7); x.font = '700 20px Inter'; x.fillStyle = '#f1d9a0'; x.fillText(String(j * 4 + i + 101), i * 128 + 46, j * 128 + 36); } }, [4, 1]);
  const shoeM = M('#ffffff', { map: shoeT, rough: 0.4 }); yield;
  for (const s of [-1, 1]) { box(g, 10, 1.9, 0.5, shoeM, s * 9, 0.95, -0.72); box(g, 10.1, 0.05, 0.55, m.walnut, s * 9, 1.92, -0.72); R(s * 4, s * 14, -0.42, -1.0); yield; } yield;
  // 카운터 + 직원 자리
  const CZ = -6.6;
  box(g, 7, 1.05, 0.7, m.walnut, 0, 0.52, CZ); box(g, 7.25, 0.07, 0.9, m.marbleW, 0, 1.085, CZ); box(g, 7, 0.03, 0.02, m.brass, 0, 0.92, CZ + 0.36); box(g, 6.8, 0.03, 0.03, m.glow, 0, 0.04, CZ + 0.37); R(-3.6, 3.6, CZ + 0.4, CZ - 0.4);
  for (const s of [-1, 1]) { box(g, 0.25, 1.05, 2.0, m.walnut, s * 3.5, 0.52, CZ - 1.3); R(s * 3.37, s * 3.63, CZ, Z.lob); yield; } yield;
  sign(['사우나 · 찜질방', '목욕 9,000   찜질 13,000', '24시간'], 5.2, 1.95, { w: 1024, h: 384, bg: '#3b2a1a', fg: '#f3dfb4', font: '700 64px "Asta Sans", Inter, sans-serif' }, 0, 2.65, Z.lob + 0.2, 0, 0.25);
  for (let i = 0; i < 4; i++) { box(g, 0.42, 0.08, 0.3, i % 2 ? m.towelP : m.towelW, -2.6, 1.15 + i * 0.085, CZ); yield; } yield;
  box(g, 0.5, 0.18, 0.35, m.woodD, 2.4, 1.2, CZ);
  // 로비 대기 벤치(앉기)·화분·정수기
  for (const s of [-1, 1]) for (const bz of [-3.2, -6.6]) { box(g, 0.5, 0.45, 2.4, m.woodD, s * (IW - 0.7), 0.23, bz); R(s * (IW - 1.0), s * (IW - 0.4), bz - 1.2, bz + 1.2); for (const k of [-1, 1]) seat(`spa:lb:${s}:${bz}:${k}`, s * (IW - 0.7), bz + k * 0.6, -s, 0, 0.6); } yield;
  for (const s of [-1, 1]) { plant(s * 4.9, Z.lob + 0.5); plant(s * 13, Z.lob + 0.5); yield; } yield;
  { box(g, 0.45, 1.2, 0.45, m.steel, -IW + 0.4, 0.6, -8.6); cyl(g, 0.16, 0.16, 0.45, M('#9fd3f2', { transparent: true, opacity: 0.6 }), -IW + 0.4, 1.42, -8.6, 14); R(-IW, -IW + 0.65, -8.35, -8.85); }

  // 가운데 벽(복도~원목방): 원목 심, 방마다 안감(탈의실·목욕탕은 흰 대리석)
  box(g, DIV * 2, CEIL, Z.cor0 - Z.hl0, m.cedar, 0, CEIL / 2, (Z.cor0 + Z.hl0) / 2); R(-DIV, DIV, Z.cor0, Z.hl0);

  for (const s of [-1, 1]) {
    const S = s < 0 ? 'm' : 'f', x0 = s * DIV, x1 = s * IW, lo = Math.min(x0, x1), hi = Math.max(x0, x1), cx = s * DX, mid = (lo + hi) / 2;
    const cloth = s < 0 ? m.orange : m.pink;
    const segs = (hw) => (s < 0 ? [[-W, cx - hw], [cx + hw, -DIV]] : [[DIV, cx - hw], [cx + hw, W]]);
    // ── 복도(어두움, 천장 낮음) ──
    floor(lo, hi, Z.cor0, Z.cor1, m.darkF); ceil(lo, hi, Z.cor0, Z.cor1, m.ceilD, 3.0);
    lining(x1, Z.cor0, Z.cor1, m.dark, s); lining(x0 + s * 0.006, Z.cor0, Z.cor1, m.dark, -s); liningZ(Z.cor0 - 0.006, lo, hi, m.dark, false, [[cx, 1.1, 2.7]]); yield;
    box(g, hi - lo, CEIL - 3.0, 0.02, m.ceilD, mid, 3.0 + (CEIL - 3) / 2, Z.cor0 - 0.012); box(g, hi - lo, CEIL - 3.0, 0.02, m.ceilD, mid, 3.0 + (CEIL - 3) / 2, Z.cor1 + 0.012);
    for (let i = 0; i < 6; i++) cyl(g, 0.09, 0.09, 0.03, m.lamp, lo + (i + 0.5) * (hi - lo) / 6, 2.98, (Z.cor0 + Z.cor1) / 2, 12); yield;
    for (const zz of [Z.cor0 - 0.08, Z.cor1 + 0.08]) box(g, hi - lo - 0.2, 0.04, 0.05, m.glow, mid, 2.96, zz); yield;
    box(g, hi - lo - 0.2, 0.03, 0.05, m.glow, mid, 0.04, Z.cor1 + 0.1);
    // 복도 ↔ 탈의실 벽(가운데 줄 커튼): 지나가면 다 벗음
    wallX(Z.cor1, Z.lk0, segs(0.9), m.dark);
    liningZ(Z.cor1 + 0.006, lo, hi, m.dark, true, [[cx, 0.9, 2.4]]);
    box(g, 1.8, CEIL - 2.4, Z.cor1 - Z.lk0, m.dark, cx, 2.4 + (CEIL - 2.4) / 2, (Z.cor1 + Z.lk0) / 2);
    sign([s < 0 ? '남탕' : '여탕'], 1.7, 0.42, { w: 512, h: 128, bg: '#1a1a1a', fg: s < 0 ? '#7fb0ff' : '#ff8a8a', font: '800 70px "Asta Sans", Inter, sans-serif' }, cx, 2.68, Z.cor1 + 0.012, 0, 0.6);
    const cT = tex(512, 512, (x, w, h) => { x.fillStyle = s < 0 ? '#16336e' : '#7a1020'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.9)'; x.font = '800 150px "Asta Sans", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s < 0 ? '男' : '女', w / 2, h * 0.42); onsen(x, w / 2, h * 0.74, 110, 'rgba(255,255,255,.9)'); }); yield;
    const NS = 10, sw = 1.8 / NS, cz = (Z.cor1 + Z.lk0) / 2;
    for (let i = 0; i < NS; i++) {
      const gm = new THREE.PlaneGeometry(sw - 0.01, 2.25); const uv = gm.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / NS);
      const st = new THREE.Mesh(gm, new THREE.MeshStandardMaterial({ map: cT, side: THREE.DoubleSide, roughness: 0.85 })); st.geometry.translate(0, -1.125, 0);
      strips.push({ m: st, lx: cx - 0.9 + (i + 0.5) * sw, lz: cz, side: s, a: 0 }); st.position.set(cx - 0.9 + (i + 0.5) * sw, 2.38, cz);
    } yield;

    // ── 탈의실(사물함): 커튼을 지나 들어서면 옷·장신구를 다 벗음 ──
    floor(lo, hi, Z.lk0, Z.lk1, m.lockerF); ceil(lo, hi, Z.lk0, Z.lk1, m.ceil, CEIL); ceilLamps(lo + 0.6, hi - 0.6, Z.lk0 - 0.8, Z.lk1 + 0.8, 5, 3);
    lining(x1, Z.lk0, Z.lk1, m.marbleW, s); lining(x0 + s * 0.006, Z.lk0, Z.lk1, m.marbleW, -s);
    liningZ(Z.lk0 - 0.006, lo, hi, m.marbleW, false, [[cx, 0.9, 2.4]]); liningZ(Z.lk1 + 0.006, lo, hi, m.marbleW, true, [[cx, 1.0, 2.5]]);
    const lockT = tex(512, 512, (x, w, h) => { woodDraw(x, w, h, '#CFB191', 4, 70 + (s < 0 ? 0 : 5), 1); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.strokeStyle = 'rgba(60,40,20,.8)'; x.lineWidth = 4; x.strokeRect(i * 128 + 2, j * 128 + 2, 124, 124); x.fillStyle = '#c9a24a'; x.beginPath(); x.arc(i * 128 + 100, j * 128 + 64, 8, 0, TAU); x.fill(); x.fillStyle = '#3b2a1a'; x.font = '700 22px Inter'; x.fillText(String((j * 4 + i + 1) + (s < 0 ? 0 : 200)), i * 128 + 16, j * 128 + 34); } }, [2, 1]); yield;
    const lockM = M('#ffffff', { map: lockT, rough: 0.4 });
    for (const [z, dz] of [[Z.lk0 - 0.3, 1], [Z.lk1 + 0.3, -1]]) for (const [a, b] of [[s * 1.0, s * (DX - 1.4)], [s * (DX + 1.4), s * (IW - 0.05)]]) {
      box(g, Math.abs(b - a), 2.1, 0.55, lockM, (a + b) / 2, 1.05, z); box(g, Math.abs(b - a) + 0.05, 0.05, 0.6, m.woodD, (a + b) / 2, 2.12, z); R(a, b, z + 0.3 * dz, z - 0.3 * dz);
    } yield;
    { const z0 = Z.lk0 - 0.62, z1 = Z.lk1 + 0.62, lx = s * (IW - 0.28); box(g, 0.55, 2.1, z0 - z1, lockM, lx, 1.05, (z0 + z1) / 2); box(g, 0.6, 0.05, z0 - z1, m.woodD, lx, 2.12, (z0 + z1) / 2); R(s * (IW - 0.58), s * IW, z0, z1); }
    { const ax = s * 4.8, bx = s * 13.2, z = (Z.lk0 + Z.lk1) / 2;
      for (const lx of [ax, bx]) { box(g, 0.9, 1.5, 3.4, lockM, lx, 0.75, z); box(g, 0.95, 0.05, 3.45, m.woodD, lx, 1.52, z); R(lx - 0.45, lx + 0.45, z - 1.7, z + 1.7);
        for (const e of [-1, 1]) { const bxx = lx + e * 1.25; rbox(g, 0.45, 0.1, 3.0, 0.03, m.wood, bxx, 0.45, z); for (const q of [-1, 1]) box(g, 0.35, 0.4, 0.08, m.woodD, bxx, 0.2, z + q * 1.3); R(bxx - 0.23, bxx + 0.23, z - 1.5, z + 1.5); for (const q of [-1, 0, 1]) seat(`spa:lk:${S}:${lx === ax ? 0 : 1}:${e}:${q}`, bxx, z + q * 0.9, -e, 0, 0.6); } } yield; } yield;
    sign(['탈의실  LOCKER'], 2.0, 0.42, { w: 640, h: 128, bg: '#ffffff', fg: '#3b2a1a', font: '800 60px "Asta Sans", Inter, sans-serif' }, cx, 2.95, Z.lk0 - 0.012, Math.PI);
    // 탈의실 ↔ 목욕탕 벽(유리문)
    wallX(Z.lk1, Z.bt0, segs(1.0), m.cream);
    box(g, 2.0, CEIL - 2.5, Z.lk1 - Z.bt0, m.cream, cx, 2.5 + (CEIL - 2.5) / 2, (Z.lk1 + Z.bt0) / 2);
    doors.push(slide(g, m, cx, (Z.lk1 + Z.bt0) / 2, 1.0, 2.5));
    sign(['욕실  BATH'], 1.5, 0.37, { w: 512, h: 128, bg: '#ffffff', fg: '#333', font: '800 60px Inter, "Asta Sans", sans-serif' }, cx, 2.8, Z.lk1 + 0.012); yield;

    // ── 목욕탕(17 × 24m): 회색 화강암 바닥·탕, 사방 흰 대리석 한 판 ──
    { const ta = cx - TH.x, tb = cx + TH.x; floor(lo, ta, Z.bt0, Z.bt1, m.bathF); floor(tb, hi, Z.bt0, Z.bt1, m.bathF);
      let zz = Z.bt0; for (const T of TUBS) { floor(ta, tb, zz, T.z + TH.z, m.bathF); zz = T.z - TH.z; } yield; floor(ta, tb, zz, Z.bt1, m.bathF); }
    ceil(lo, hi, Z.bt0, Z.bt1, m.ceil, CEIL);
    ceilLamps(lo + 0.5, hi - 0.5, Z.bt0 - 0.6, Z.bt1 + 0.6, 6, 12, CEIL - 0.02, m.lampW); // 조명 더 촘촘히
    lining(x1, Z.bt0, Z.bt1, m.bathW, s); lining(x0 + s * 0.006, Z.bt0, Z.bt1, m.bathW, -s);
    liningZ(Z.bt0 - 0.006, lo, hi, m.bathW, false, [[cx, 1.0, 2.5]]); yield; liningZ(Z.bt1 + 0.006, lo, hi, m.bathW, true, [[cx, 0.9, 2.5]]);
    for (const lx of [x1 - s * 0.03, x0 + s * 0.03]) { box(g, 0.04, 0.04, Z.bt0 - Z.bt1 - 0.2, m.lampW, lx, CEIL - 0.12, (Z.bt0 + Z.bt1) / 2); box(g, 0.04, 0.03, Z.bt0 - Z.bt1 - 0.2, m.lampW, lx, 0.06, (Z.bt0 + Z.bt1) / 2); } yield; // 벽 위·아래 LED 줄
    for (const T of TUBS) {
      const tx = cx, tz = T.z, ox = TH.x, oz = TH.z, r = TH.rim;
      rbox(g, 2 * ox, TH.rimH, r, 0.04, m.rim, tx, TH.rimH / 2, tz + oz - r / 2); rbox(g, 2 * ox, TH.rimH, r, 0.04, m.rim, tx, TH.rimH / 2, tz - oz + r / 2);
      rbox(g, r, TH.rimH, 2 * oz - 2 * r + 0.02, 0.04, m.rim, tx - ox + r / 2, TH.rimH / 2, tz); rbox(g, r, TH.rimH, 2 * oz - 2 * r + 0.02, 0.04, m.rim, tx + ox - r / 2, TH.rimH / 2, tz);
      const ix = ox - r, iz = oz - r, dep = -TH.floor;
      for (const [w, d, x, z] of [[2 * ix, 0.02, tx, tz + iz], [2 * ix, 0.02, tx, tz - iz], [0.02, 2 * iz, tx - ix, tz], [0.02, 2 * iz, tx + ix, tz]]) box(g, w, dep, d, m.tubIn, x, TH.floor / 2, z); yield;
      floor(tx - ix, tx + ix, tz + iz, tz - iz, m.tubIn, TH.floor + 0.005);
      floor(tx - ix, tx + ix, tz + iz, tz - iz, T.hot ? m.water : m.waterC, TH.water);
      // 탕 안 계단 턱(앉는 단)
      for (const e of [-1, 1]) box(g, 0.45, 0.32, 2 * iz - 0.1, m.rim, tx + e * (ix - 0.23), TH.floor + 0.16, tz); yield;
      sign(T.hot ? ['온탕  40°C'] : ['냉탕  18°C'], 1.2, 0.3, { w: 512, h: 128, bg: T.hot ? '#CC0000' : '#1F5FD6', fg: '#fff', font: '800 64px "Asta Sans", Inter, sans-serif' }, tx, 1.0, tz + oz - 0.02);
      cyl(g, 0.02, 0.02, 0.9, m.chrome, tx, 0.45, tz + oz - 0.04, 8);
      let k = 0; for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const sx = tx + e * (ix - 0.4), sz = tz - 2.25 + i * 1.5; seat(`spa:tb:${S}:${T.hot ? 'h' : 'c'}:${k++}`, sx, sz, -e, 0, 0.7); } yield;
    } yield;
    // 샤워(앉아서 씻는 칸): 바깥 벽·가운데 벽 12칸씩, 원목방 쪽 벽은 문 양옆
    const NSH = LOW ? 9 : 12;
    const col = function* (wallLx, face) { for (let i = 0; i < NSH; i++) { yield; showers.push(showerUnit(g, m, s, wallLx, Z.bt0 - 0.95 - i * (21.8 / (NSH - 1)), face, 0)); } };
    yield* col(s * IW, -s); yield* col(s * DIV, s);
    for (const lx of [1.6, 2.9, 4.2, 5.5, 6.8, 11.2, 12.5, 13.8, 15.1]) showers.push(showerUnit(g, m, s, s * lx, Z.bt1 + 0.02, 0, 1)); yield;
    // 목욕탕 ↔ 원목방 벽(유리문)
    wallX(Z.bt1, Z.wd0, segs(0.9), m.bathW);
    U(box(g, 1.8, CEIL - 2.5, Z.bt1 - Z.wd0, m.bathW, cx, 2.5 + (CEIL - 2.5) / 2, (Z.bt1 + Z.wd0) / 2));
    doors.push(slide(g, m, cx, (Z.bt1 + Z.wd0) / 2, 0.9, 2.5));
    sign(['원목방 · 드라이  →'], 1.6, 0.37, { w: 512, h: 128, bg: '#BC9062', fg: '#fff', font: '800 50px "Asta Sans", Inter, sans-serif' }, cx, 2.8, Z.bt1 + 0.012);

    // ── 원목방(목욕탕 다음, 홀 앞): 사방이 원목, 드라이기 화장대·탈의 칸·사우나복과 양머리 수건 선반 ──
    floor(lo, hi, Z.wd0, Z.wd1, m.hallF); ceil(lo, hi, Z.wd0, Z.wd1, m.cedarC, CEIL);
    lining(x1, Z.wd0, Z.wd1, m.cedar, s); lining(x0 + s * 0.006, Z.wd0, Z.wd1, m.cedar, -s); yield;
    liningZ(Z.wd0 - 0.006, lo, hi, m.cedar, false, [[cx, 0.9, 2.5]]); liningZ(Z.wd1 + 0.006, lo, hi, m.cedar, true, [[cx, 1.1, 2.6]]);
    for (let i = 0; i < 4; i++) box(g, hi - lo, 0.18, 0.14, m.woodD, mid, CEIL - 0.09, Z.wd0 - 0.8 - i * 1.5); yield;
    for (let i = 0; i < 4; i++) { const px = lo + (i + 0.5) * (hi - lo) / 4; cyl(g, 0.008, 0.008, 0.9, m.black, px, CEIL - 0.45, (Z.wd0 + Z.wd1) / 2, 4); cyl(g, 0.22, 0.12, 0.22, m.woodD, px, CEIL - 0.98, (Z.wd0 + Z.wd1) / 2, 14); cyl(g, 0.1, 0.1, 0.03, m.lamp, px, CEIL - 1.1, (Z.wd0 + Z.wd1) / 2, 12); } yield;
    for (const zz of [Z.wd0 - 0.08, Z.wd1 + 0.08]) box(g, hi - lo - 0.3, 0.035, 0.05, m.glow, mid, CEIL - 0.06, zz); yield;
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
      const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.16, 10), m.black); h1.position.set(0, -0.04, 0); yield; body.add(h1);
      g.add(dr); dryers.push({ g: dr, body, z: dz });
      cyl(g, 0.2, 0.18, 0.05, m.wood, kx - s * 0.95, 0.5, dz, 16); cyl(g, 0.04, 0.04, 0.48, m.chrome, kx - s * 0.95, 0.24, dz, 8);
      seat(`spa:dr:${S}:${k + 1}`, kx - s * 0.95, dz, s, 0, 0.6);
    } yield;
    for (let i = 0; i < 3; i++) cyl(g, 0.035, 0.035, 0.18, M(['#7fc6a4', '#f4a6c8', '#ffffff'][i]), kx - s * 0.05, 1.0, kz - 2.0 + i * 0.12, 10); yield;
    picks.push({ kind: 'dryer', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(kx, kz).x, 1.1, Fm.toW(kx, kz).z), new THREE.Vector3(1.0, 1.1, KL)), dryers });
    const rx = s * (DIV + 0.35), rz = kz;
    box(g, 0.04, 2.2, 2.4, m.walnut, rx - s * 0.29, 1.1, rz - 0.9);
    for (const e of [-1, 1]) box(g, 0.6, 2.2, 0.05, m.walnut, rx, 1.1, rz - 0.9 + e * 1.2); yield;
    for (let i = 1; i < 4; i++) box(g, 0.56, 2.0, 0.03, m.walnut, rx, 1.1, rz - 2.1 + i * 0.6); yield;
    for (let k = 0; k < 5; k++) box(g, 0.6, 0.04, 2.4, m.wood, rx, 0.1 + k * 0.5, rz - 0.9); yield;
    for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) for (let q = 0; q < 3; q++) box(g, 0.42, 0.06, 0.4, k === 3 ? m.towelW : cloth, rx + s * 0.02, 0.155 + k * 0.5 + q * 0.065, rz - 1.8 + i * 0.6 - 0.04 * (q % 2)); yield;
    for (let i = 0; i < 4; i++) {
      const sh = new THREE.Group(); sh.position.set(rx + s * 0.02, 2.22, rz - 1.8 + i * 0.6); g.add(sh);
      const bd = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 18), m.towelW); bd.rotation.x = Math.PI / 2; bd.position.y = 0.04; sh.add(bd);
      for (const e of [-1, 1]) { const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.045, 8, 14), m.towelW); r2.position.set(0, 0.13, e * 0.12); sh.add(r2); }
    } yield;
    garmentRack(g, m, cloth, rx, rz + 1.35, 2.3, 'z', 5 + s);
    sign(['사우나복 + 양머리', 'Click'], 1.3, 0.56, { w: 512, h: 220, bg: '#fff8ec', fg: '#5a3820', font: '800 56px "Asta Sans", Inter, sans-serif', border: s < 0 ? '#E69138' : '#F4A6C8' }, s * (DIV + 0.012), 2.85, rz, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    R(s * DIV, s * (DIV + 0.7), rz - 2.15, rz + 2.5);
    picks.push({ kind: 'rack', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(rx, rz).x, 1.3, Fm.toW(rx, rz).z), new THREE.Vector3(1.0, 2.6, 4.8)) }); yield;
    for (let i = 0; i < 3; i++) { // 탈의 칸(목욕탕 쪽 벽)
      const bx = s * (DX + 2.2 + i * 1.7), bz = Z.wd0 - 0.75;
      for (const e of [-1, 1]) { box(g, 0.06, 2.3, 1.5, m.walnut, bx + e * 0.83, 1.15, bz); R(bx + e * 0.83 - 0.04, bx + e * 0.83 + 0.04, bz - 0.75, bz + 0.75); } yield;
      box(g, 1.72, 0.05, 0.05, m.brass, bx, 2.28, bz - 0.74);
      const ct = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.1), M(s < 0 ? '#e9e2d0' : '#f2dce4', { rough: 1, side: THREE.DoubleSide })); ct.position.set(bx - s * 0.45, 1.2, bz - 0.74); g.add(ct);
      box(g, 0.05, 0.25, 0.05, m.brass, bx, 1.9, bz + 0.7);
      cyl(g, 0.17, 0.15, 0.4, m.wood, bx + s * 0.4, 0.2, bz + 0.35, 12);
    } yield;
    { const bx = s * 5.6; rbox(g, 3.2, 0.1, 0.5, 0.03, m.wood, bx, 0.45, kz + 0.6); for (const e of [-1, 1]) box(g, 0.08, 0.4, 0.4, m.woodD, bx + e * 1.4, 0.2, kz + 0.6); yield; R(bx - 1.6, bx + 1.6, kz + 0.33, kz + 0.87); for (const k of [-1, 1]) seat(`spa:wd:${S}:${k}`, bx + k * 0.7, kz + 0.62, 0, 1, 0.6); yield; }
    sign(['원목방 · 드라이 & 사우나복'], 2.6, 0.5, { w: 768, h: 150, bg: '#5a3820', fg: '#f3dfb4', font: '800 56px "Asta Sans", Inter, sans-serif' }, s * (IW - 0.04), 3.3, kz, s < 0 ? Math.PI / 2 : -Math.PI / 2, 0.2); yield;
    // 원목방 ↔ 홀 벽(가운데 문틀만)
    wallX(Z.wd1, Z.hl0, segs(1.1), m.cedar);
    box(g, 2.2, CEIL - 2.6, Z.wd1 - Z.hl0, m.cedar, cx, 2.6 + (CEIL - 2.6) / 2, (Z.wd1 + Z.hl0) / 2);
    for (const e of [-1, 1]) box(g, 0.12, 2.66, Z.wd1 - Z.hl0 + 0.1, m.walnut, cx + e * 1.1, 1.33, (Z.wd1 + Z.hl0) / 2); yield;
    box(g, 2.34, 0.12, Z.wd1 - Z.hl0 + 0.1, m.walnut, cx, 2.66, (Z.wd1 + Z.hl0) / 2);
    sign(['찜질방  HALL'], 1.5, 0.37, { w: 512, h: 128, bg: '#BC9062', fg: '#fff', font: '800 54px "Asta Sans", Inter, sans-serif' }, cx, 2.95, Z.wd1 + 0.012);
    // 홀 문 오른쪽 행거: 사우나복을 입어야 홀에 들어감(buildSpa clampWalk)
    { const hx = cx + 2.6, hz = Z.wd1 + 0.62;
      garmentRack(g, m, cloth, hx, hz, 2.3, 'x', 11 + s);
      sign(['사우나복 · 양머리', '입고 홀로 들어가요  Click'], 1.9, 0.62, { w: 640, h: 210, bg: '#fff8ec', fg: '#5a3820', font: '800 54px "Asta Sans", Inter, sans-serif', border: s < 0 ? '#E69138' : '#F4A6C8' }, hx, 2.55, Z.wd1 + 0.02, 0, 0.2);
      R(hx - 1.2, hx + 1.2, hz - 0.35, hz + 0.4);
      picks.push({ kind: 'rack', side: s, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(Fm.toW(hx, hz).x, 1.3, Fm.toW(hx, hz).z), new THREE.Vector3(2.4, 2.4, 0.9)) }); yield; } yield;
  } yield;
  for (const sh of showers) {
    for (const r of sh.rects) R(...r); seat(sh.id, sh.lx, sh.lz, sh.fx, sh.fz, -0.5);
    const sp = Fm.toW(sh.soap.x, sh.soap.z), hp = Fm.toW(sh.rod.x, sh.rod.z);
    picks.push({ kind: 'soap', sh, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(sp.x, sh.soap.y, sp.z), new THREE.Vector3(0.36, 0.3, 0.36)) });
    picks.push({ kind: 'shower', sh, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(hp.x, 1.9, hp.z), new THREE.Vector3(0.4, 1.4, 0.4)) });
    yield;
  } yield;

  // ── 공용 홀(나무 마룻바닥, 천장 높음): 정면(뒷벽)에 같은 폭 방 넷(불가마·황토방·얼음방·매점), 오른쪽 벽 출구(초록 원 3초) ──
  box(g, 2 * IN, HCEIL - CEIL, Z.wd1 - Z.hl0, m.hallW, 0, CEIL + (HCEIL - CEIL) / 2, (Z.wd1 + Z.hl0) / 2);
  floor(-IW, IW, Z.hl0, Z.back + ROOM.d - ROOM.t, m.hallF); ceil(-IW, IW, Z.hl0, Z.back + ROOM.d, m.cedarC, HCEIL); // 방 아래·위로는 깔지 않음(방 바닥·천장과 겹쳐 깜빡이지 않게)
  for (let i = 0; i < 7; i++) { box(g, 2 * IW, 0.22, 0.16, m.woodD, 0, HCEIL - 0.11, Z.hl0 - 1.6 - i * 3.0); yield; } yield;
  ceilLamps(-IW + 1, IW - 1, Z.hl0 - 1.2, Z.back + ROOM.d + 0.6, 8, 5, HCEIL - 0.24);
  lining(IW, Z.hl0, Z.back + ROOM.d, m.hallW, 1, HCEIL); lining(-IW, Z.hl0, Z.back + ROOM.d, m.hallW, -1, HCEIL); liningZ(Z.hl0 - 0.006, -IW, IW, m.hallW, false, [[-DX, 1.1, 2.6], [DX, 1.1, 2.6]], HCEIL);
  for (const s of [-1, 1]) { box(g, 0.05, 0.05, Z.hl0 - Z.back - ROOM.d, m.glow, s * (IW - 0.05), HCEIL - 0.3, (Z.hl0 + Z.back + ROOM.d) / 2); yield; } yield;
  const r = rng(9);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const mx = -10.75 + i * 4.3 + (r() - 0.5) * 0.3, mz = Z.hl0 - 5.2 - j * 3.4 + (r() - 0.5) * 0.3;
    rbox(g, MAT.w, 0.07, MAT.d, 0.03, m.futon[(i + j * 2) % 4], mx, 0.035, mz);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.36, 6), m.wood); p.position.set(mx - MAT.w / 2 + 0.2, 0.15, mz); p.rotation.set(Math.PI / 2, 0, 0); g.add(p);
    const tw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.42), m.towelW); tw.position.set(mx + 0.55, 0.085, mz + (r() - 0.5) * 0.1); tw.rotation.y = (r() - 0.5) * 0.4; g.add(tw);
    mats.push({ id: `spa:mt:${i}:${j}`, ...Fm.toW(mx + MAT.lie, mz), ry: Math.PI / 2, cx: mx, cz: mz });
  } yield;
  const CC = ['#c96a4a', '#7a9a5a', '#d9a441', '#5a7ab0', '#b56a9a'];
  for (let i = 0; i < 12; i++) { const cx = -15.5 + i * 2.7; if (Math.abs(Math.abs(cx) - DX) < 1.5) continue; box(g, 1.1, 0.25, 0.7, M(CC[i % 5], { rough: 0.95 }), cx, 0.125, Z.hl0 - 0.55); seat(`spa:hl:${i}`, cx, Z.hl0 - 0.6, 0, -1, 0.7); R(cx - 0.55, cx + 0.55, Z.hl0 - 0.2, Z.hl0 - 0.9); yield; } yield;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const cz = Z.hl0 - 4 - i * 4; box(g, 0.7, 0.25, 1.1, M(CC[(i + 2 + (s > 0 ? 0 : 1)) % 5], { rough: 0.95 }), s * (IW - 0.4), 0.125, cz); seat(`spa:hs:${s < 0 ? 0 : 1}:${i}`, s * (IW - 0.45), cz, -s, 0, 0.7); R(s * (IW - 0.75), s * IW, cz - 0.55, cz + 0.55); } yield;
  plant(IW - 0.6, Z.hl0 - 0.8, 1.2); plant(-IW + 0.6, Z.hl0 - 0.8, 1.2);
  // 출구(오른쪽 벽): 짙은 나무 양문 + 초록 EXIT 등, 문 앞 초록 원에 3초 서 있으면 회전문 앞으로 나감(buildSpa update)
  { const ez = EXZ, ex = IW - 0.03;
    box(g, 0.1, 2.7, 2.1, m.walnut, ex, 1.35, ez); box(g, 0.08, 0.14, 2.3, m.brass, ex - 0.02, 2.72, ez);
    for (const e of [-1, 1]) { box(g, 0.06, 2.42, 0.88, m.woodD, ex - 0.06, 1.25, ez + e * 0.46); box(g, 0.05, 0.05, 0.6, m.chrome, ex - 0.13, 1.05, ez + e * 0.42); yield; } yield;
    sign(['출구  EXIT  →'], 1.6, 0.42, { w: 512, h: 128, bg: '#0f7a33', fg: '#ffffff', font: '800 60px Inter, "Asta Sans", sans-serif' }, ex - 0.02, 3.05, ez, -Math.PI / 2, 1.0);
    sign(['초록 원에 3초 서 있으면 나가요'], 1.6, 0.26, { w: 640, h: 104, bg: '#ffffff', fg: '#0f7a33', font: '800 44px "Asta Sans", Inter, sans-serif' }, ex - 0.02, 3.42, ez, -Math.PI / 2, 0.4);
    const ring = new THREE.Mesh(new THREE.RingGeometry(PAD.r - 0.1, PAD.r, 48), M('#1fae55', { emissive: '#1fae55', ei: 0.7 })); ring.rotation.x = -Math.PI / 2; yield; ring.position.set(PAD.x, 0.012, ez); g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(PAD.r - 0.1, 48), M('#1fae55', { transparent: true, opacity: 0.22, emissive: '#1fae55', ei: 0.3 })); disc.rotation.x = -Math.PI / 2; disc.position.set(PAD.x, 0.01, ez); g.add(disc);
  } yield;
  // 정면 방 넷 + 방 사이 칸막이(뒷벽 폭을 똑같이 넷으로)
  const K = { R, seat, sign, U, picks, embers };
  for (const rm of HALL_ROOMS) { yield* hallRoom(g, m, rm, K); ROOMS_SIDE.push({ k: rm.kind, x0: rm.x - ROOM.hw + RIN, x1: rm.x + ROOM.hw - RIN, z0: Z.back + ROOM.d - ROOM.t, z1: Z.back + RBK, ch: ROOM.ch }); } yield;
  for (let i = 1; i < 4; i++) { const bx = -IW + i * 2 * ROOM.hw; box(g, 0.2, HCEIL, ROOM.d - ROOM.t, m.hallW, bx, HCEIL / 2, Z.back + (ROOM.d - ROOM.t) / 2); box(g, 0.2, HCEIL, ROOM.t + 0.01, m.walnut, bx, HCEIL / 2, Z.back + ROOM.d - ROOM.t / 2 + 0.005); R(bx - 0.1, bx + 0.1, Z.back, Z.back + ROOM.d); yield; } yield;
  const snk = HALL_ROOMS.find((q) => q.kind === 'snack');
  for (const o of g.children) if (o.isMesh) U(o); // m 단위 UV(대리석·화강암·황토·얼음)
  return { rects, seats, picks, showers, strips, doors, mats, embers, rooms: ROOMS_SIDE, clerk: snk.clerk };
}

// ── 옷걸이 행거: 크롬 봉(바퀴 달린 H 받침) + 나무 옷걸이에 걸린 사우나복(티셔츠·반바지, 모양대로 오린 천에 두께) ──
// 옷은 봉에 직각(옷장처럼)으로 촘촘히, 조금씩 비틀림. along = 봉 방향('x' | 'z')
let GR = null;
function garmentGeos() {
  if (GR) return GR;
  const ext = (pts, d = 0.018) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y)); const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -d / 2); return g; };
  // 티셔츠: 둥근 목 파임·어깨 경사·짧은 소매
  const tee = new THREE.Shape(); tee.moveTo(-0.085, 0); tee.quadraticCurveTo(0, -0.075, 0.085, 0);
  for (const [x, y] of [[0.2, -0.045], [0.32, -0.19], [0.25, -0.265], [0.19, -0.19], [0.205, -0.64], [0.0, -0.655], [-0.205, -0.64], [-0.19, -0.19], [-0.25, -0.265], [-0.32, -0.19], [-0.2, -0.045]]) tee.lineTo(x, y);
  const teeG = new THREE.ExtrudeGeometry(tee, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 8 }); teeG.translate(0, 0, -0.01);
  const shorts = ext([[-0.21, 0], [0.21, 0], [0.245, -0.43], [0.03, -0.45], [0.0, -0.2], [-0.03, -0.45], [-0.245, -0.43]]);
  const band = new THREE.BoxGeometry(0.43, 0.045, 0.05); band.translate(0, -0.02, 0);
  // 나무 옷걸이: 어깨 곡선 관 + 목 + 크롬 고리
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.22, -0.075, 0), new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(0.22, -0.075, 0));
  const hanger = new THREE.TubeGeometry(curve, 12, 0.011, 6, false);
  const bar = new THREE.CylinderGeometry(0.008, 0.008, 0.44, 6); bar.rotateZ(Math.PI / 2); bar.translate(0, -0.02, 0);
  const hook = new THREE.TorusGeometry(0.026, 0.004, 4, 12, Math.PI * 1.3); hook.rotateZ(-0.15); hook.translate(0, 0.075, 0);
  const neck = new THREE.CylinderGeometry(0.004, 0.004, 0.06, 5); neck.translate(0, 0.04, 0);
  const clip = new THREE.BoxGeometry(0.035, 0.05, 0.03);
  GR = { teeG, shorts, band, hanger, bar, hook, neck, clip };
  return GR;
}
function garmentRack(g, m, cloth, cx, cz, len, along = 'x', seed = 3) {
  const G = garmentGeos(), r = rng(seed), grp = new THREE.Group(); grp.position.set(cx, 0, cz); if (along === 'z') grp.rotation.y = Math.PI / 2; g.add(grp);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); grp.add(o); return o; };
  const Y = 1.74, tube = (l) => new THREE.CylinderGeometry(0.016, 0.016, l, 10);
  add(tube(len + 0.06), m.chrome, 0, Y, 0, 0, 0, Math.PI / 2); // 봉
  for (const e of [-1, 1]) {
    const x = e * len / 2;
    add(tube(Y), m.chrome, x, Y / 2, 0); add(new THREE.SphereGeometry(0.026, 10, 8), m.chrome, x, Y, 0);
    add(tube(0.6), m.chrome, x, 0.07, 0, Math.PI / 2); // 발
    for (const q of [-1, 1]) { add(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 12), m.black, x, 0.03, q * 0.28, 0, 0, Math.PI / 2); add(new THREE.BoxGeometry(0.03, 0.03, 0.04), m.chrome, x, 0.06, q * 0.28); }
  }
  const wood = m.walnut, n = Math.max(4, Math.floor((len - 0.2) / 0.12));
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.12 + i * ((len - 0.24) / (n - 1)), shirt = i % 3 !== 2;
    const h = new THREE.Group(); h.position.set(x, Y - 0.075, 0); h.rotation.y = Math.PI / 2 + (r() - 0.5) * 0.3; h.rotation.z = (r() - 0.5) * 0.05; grp.add(h);
    const put = (geo, mat, y = 0) => { const o = new THREE.Mesh(geo, mat); o.position.y = y; h.add(o); return o; };
    put(G.hook, m.chrome); put(G.neck, m.chrome);
    if (shirt) { put(G.hanger, wood); const t = put(G.teeG, cloth, -0.03); t.rotation.x = (r() - 0.5) * 0.04; }
    else { put(G.bar, m.chrome); for (const e of [-1, 1]) { const c = put(G.clip, m.black, -0.035); c.position.x = e * 0.17; } put(G.band, cloth, -0.05); put(G.shorts, cloth, -0.06); }
  }
  return grp;
}

// ── 홀 정면 방 넷(1:1:1:1, 뒷벽 전체 폭을 똑같이 나눔): 불가마·황토방·얼음방 + 매점(작은 슈퍼) ──
// 방마다 천장까지 닿는 앞벽(문은 아치, 호두나무 문틀·놋쇠 이름판·위 따뜻한 빛 줄) + 안은 방마다 다른 마감과 벤치
// 방 안 마감 텍스처: 불가마 벽돌·황토 미장·얼음 덩어리
const caveTex = (kind, rep = [1, 1]) => tex(512, 256, (x, w, h) => {
  const r = rng(kind.length * 17 + 3);
  if (kind === 'clay') { // 황토 미장: 얼룩 + 지푸라기 + 흙손 자국
    x.fillStyle = '#c98a45'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const gx = r() * w, gy = r() * h, rr = 30 + r() * 70, c = new THREE.Color('#c98a45').offsetHSL((r() - 0.5) * 0.01, 0, (r() - 0.5) * 0.022), g = x.createRadialGradient(gx, gy, 0, gx, gy, rr), cs = `${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0}`; g.addColorStop(0, `rgba(${cs},1)`); g.addColorStop(1, `rgba(${cs},0)`); x.fillStyle = g; x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2); }
    x.globalAlpha = 0.07; x.strokeStyle = '#7a4c1e'; x.lineWidth = 3; for (let i = 0; i < 30; i++) { x.beginPath(); const gx = r() * w, gy = r() * h; x.arc(gx, gy, 20 + r() * 30, r() * 6, r() * 6 + 1.4); x.stroke(); }
    x.globalAlpha = 0.2; x.lineWidth = 1; for (let i = 0; i < 200; i++) { x.strokeStyle = r() < 0.5 ? '#ecc983' : '#9a6a32'; const gx = r() * w, gy = r() * h, a = r() * 6, l = 5 + r() * 12; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + Math.cos(a) * l, gy + Math.sin(a) * l); x.stroke(); }
    x.globalAlpha = 1; return;
  }
  // 벽돌(불가마) · 얼음 덩어리(얼음방): 줄마다 엇갈린 블록
  const ice = kind === 'ice', rows = ice ? 6 : 10, rh = h / rows;
  x.fillStyle = ice ? '#9cc9e6' : '#2a201b'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    let bx = -(j % 2) * (ice ? 50 : 30);
    while (bx < w) {
      const bw = ice ? 80 + r() * 40 : 48 + r() * 22, y0 = j * rh;
      const c = new THREE.Color(ice ? '#e4f4ff' : ['#7b3a22', '#8a4528', '#6a2f1c', '#5c2a1a', '#93502c'][Math.floor(r() * 5)]); c.offsetHSL(0, 0, (r() - 0.5) * (ice ? 0.06 : 0.1));
      const g = x.createLinearGradient(0, y0, 0, y0 + rh); g.addColorStop(0, '#' + c.clone().offsetHSL(0, 0, 0.06).getHexString()); g.addColorStop(1, '#' + c.clone().offsetHSL(0, 0, ice ? -0.1 : -0.08).getHexString());
      x.fillStyle = g; const p = ice ? 3 : 2.5; x.fillRect(bx + p, y0 + p, bw - 2 * p, rh - 2 * p);
      if (ice) { x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1; x.beginPath(); x.moveTo(bx + 10 + r() * 20, y0 + 6); x.lineTo(bx + bw * (0.4 + r() * 0.4), y0 + rh * (0.5 + r() * 0.4)); x.stroke(); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(bx + 6, y0 + 5, bw - 12, 3); }
      else { x.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 6; k++) x.fillRect(bx + r() * bw, y0 + r() * rh, 2 + r() * 4, 1.5); }
      bx += bw;
    }
  }
  if (!ice) { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.18)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } // 그을음
}, rep);
function roomMats(kind) {
  const facade = {
    kiln: () => M('#ffffff', { map: marbleTex('#2a2421', '#8a6a48', { rep: [0.12, 0.2], seed: 31, cloud: 0.06, veins: 12, gold: 'rgba(206,164,92,.85)' }), rough: 0.18, metal: 0.1 }),
    clay: () => M('#ffffff', { map: caveTex('clay', [0.2, 0.4]), rough: 0.85 }),
    ice: () => M('#ffffff', { map: marbleTex('#eef7fc', '#a9cde6', { rep: [0.12, 0.2], seed: 33, cloud: 0.05, veins: 10 }), rough: 0.08, emissive: '#bfe4ff', ei: 0.18 }),
    snack: () => M('#f7f7f2', { rough: 0.5 }),
  }[kind]();
  const inT = kind === 'snack' ? null : caveTex(kind, kind === 'clay' ? [2, 1] : [3, 2]);
  const C = { kiln: ['#ff5a14', 0.55], clay: ['#b8743a', 0.1], ice: ['#a8dcff', 0.45], snack: ['#ffffff', 0] }[kind];
  const wall = kind === 'snack' ? M('#fbfbf8', { rough: 0.6 }) : Object.assign(M('#ffffff', { map: inT, rough: kind === 'ice' ? 0.15 : 0.9, emissive: C[0], ei: C[1] }), { emissiveMap: inT });
  const floor = kind === 'kiln' ? M('#ffffff', { map: marbleTex('#3a302b', '#6a5040', { rep: [3, 3], tiles: 3, seed: 35, veins: 8 }), rough: 0.5, emissive: '#3a1606', ei: 0.3 })
    : kind === 'clay' ? M('#ffffff', { map: tex(256, 256, (x, w, h) => { x.fillStyle = '#d9b46a'; x.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 4) { x.fillStyle = i % 8 ? 'rgba(120,80,30,.22)' : 'rgba(255,240,200,.25)'; x.fillRect(0, i, w, 2); } x.fillStyle = 'rgba(110,60,20,.6)'; for (let i = 0; i < w; i += 64) x.fillRect(i, 0, 3, h); }, [4, 4]), rough: 0.85, emissive: '#5a3410', ei: 0.2 })
      : kind === 'ice' ? M('#ffffff', { map: marbleTex('#e3f2fb', '#9cc7e3', { rep: [3, 3], tiles: 3, seed: 36 }), rough: 0.06, emissive: '#9fd4f5', ei: 0.3 })
        : M('#ffffff', { map: tileTex('#f1f1ec', '#c9c9c2', 6, [4, 3], 0.03), rough: 0.3 });
  const ceil = kind === 'kiln' ? M('#ffffff', { map: woodTex('#3a2618', [3, 2], 10, 1.2, 58), rough: 0.7, emissive: '#5a2008', ei: 0.25 }) : kind === 'clay' ? M('#ffffff', { map: woodTex('#9a6a40', [3, 2], 10, 1, 57), rough: 0.6, emissive: '#3a2412', ei: 0.4 }) : kind === 'ice' ? M('#eaf6ff', { emissive: '#cfeeff', ei: 0.6 }) : M('#ffffff', { emissive: '#ffffff', ei: 0.5 });
  return { facade, wall, floor, ceil, hot: C };
}
// 앞벽: 방 폭 × 천장 높이 판에서 문(아치)·창(매점) 자리를 뺀 압출
function facadeGeo(hw, holes) {
  const sh = new THREE.Shape(); sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(hw, HCEIL); sh.lineTo(-hw, HCEIL); sh.lineTo(-hw, 0);
  for (const h of holes) sh.holes.push(h);
  return new THREE.ExtrudeGeometry(sh, { depth: ROOM.t, bevelEnabled: false, curveSegments: 20 });
}
const archPath = (hw, top, rev = false) => { const p = [], c = top - hw; p.push(new THREE.Vector2(-hw, 0), new THREE.Vector2(-hw, c)); for (let i = 1; i < 20; i++) { const a = Math.PI - (i / 20) * Math.PI; p.push(new THREE.Vector2(Math.cos(a) * hw, c + Math.sin(a) * hw)); } p.push(new THREE.Vector2(hw, c), new THREE.Vector2(hw, 0)); return new THREE.Path(rev ? p.reverse() : p); };
const rectPath = (x0, y0, x1, y1) => new THREE.Path([new THREE.Vector2(x0, y0), new THREE.Vector2(x0, y1), new THREE.Vector2(x1, y1), new THREE.Vector2(x1, y0)]);
function* hallRoom(g, m, rm, K) {
  const { R, seat, sign, U } = K;
  const hw = ROOM.hw, X = rm.x, Z0 = Z.back, zf = Z0 + ROOM.d, snack = rm.kind === 'snack', clay = rm.kind === 'clay', ice = rm.kind === 'ice';
  const rmM = roomMats(rm.kind);
  if (ice) { rmM.facade = m.ice; rmM.wall = m.ice; rmM.floor = m.snow; rmM.ceil = m.ice; } // 얼음방은 원래(얼음 블록) 디자인
  const G = new THREE.Group(); G.position.set(X, 0, Z0); g.add(G); rm.mats = rmM;
  // 앞벽(문 + 매점은 양옆 큰 창)
  const holes = [clay ? rectPath(-ROOM.dw, 0, ROOM.dw, ROOM.dh) : archPath(ROOM.dw, ROOM.dh)];
  if (snack) for (const e of [-1, 1]) { holes.push(rectPath(e < 0 ? -hw + 0.6 : ROOM.dw + 0.5, 0.7, e < 0 ? -ROOM.dw - 0.5 : hw - 0.6, 2.9)); yield; } yield;
  const fa = new THREE.Mesh(facadeGeo(hw - 0.1, holes), rmM.facade); fa.position.z = ROOM.d - ROOM.t; G.add(fa); U(fa);
  const green = M('#1d7a48', { rough: 0.4 });
  if (snack) for (const e of [-1, 1]) { const x0 = e < 0 ? -hw + 0.6 : ROOM.dw + 0.5, x1 = e < 0 ? -ROOM.dw - 0.5 : hw - 0.6; plane(G, x1 - x0, 2.2, M('#d8eef8', { transparent: true, opacity: 0.25, rough: 0.05, side: THREE.DoubleSide }), (x0 + x1) / 2, 1.8, ROOM.d - ROOM.t / 2); box(G, x1 - x0 + 0.1, 0.08, 0.36, green, (x0 + x1) / 2, 0.66, ROOM.d - ROOM.t / 2); yield; } yield; // 매점 유리창
  // 문틀(아치): 불가마 호두나무·얼음방 얼음·매점 초록
  if (!clay) { const o = new THREE.Shape(archPath(ROOM.dw + 0.2, ROOM.dh + 0.2).getPoints()); o.holes.push(archPath(ROOM.dw, ROOM.dh, true)); const cg = new THREE.ExtrudeGeometry(o, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }); const cs = new THREE.Mesh(cg, snack ? green : ice ? m.iceC : m.walnut); cs.position.z = ROOM.d; G.add(cs); }
  if (!ice) { box(G, 2 * hw - 0.2, 0.22, 0.12, snack ? green : m.walnut, 0, 0.11, ROOM.d + 0.06); box(G, 2 * hw - 0.2, 0.2, 0.2, m.walnut, 0, HCEIL - 0.3, ROOM.d + 0.1); box(G, 2 * hw - 0.3, 0.04, 0.05, m.glow, 0, HCEIL - 0.43, ROOM.d + 0.18); } yield;
  if (rm.kind === 'kiln') { // 불가마 앞: 금맥 검은 대리석 + 놋쇠 띠 두 줄 + 아치 아래 이글거리는 문턱
    for (const y of [0.9, 2.95]) { box(G, 2 * hw - 0.3, 0.035, 0.04, m.brass, 0, y, ROOM.d + 0.02); yield; }
    const glowP = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROOM.dw, 0.16), K.embers); glowP.rotation.x = -Math.PI / 2; glowP.position.set(0, 0.02, ROOM.d - ROOM.t / 2); G.add(glowP);
  }
  if (clay) { // 한옥: 돌 기단 + 기둥 + 문설주·인방 + 띠살 창 + 기와 처마(수막새 줄)
    const wd = M('#ffffff', { map: woodTex('#6b4428', [1, 1], 3, 1.3, 79), rough: 0.45 }), stoneM = M('#ffffff', { map: tileTex('#9a948a', '#6e6a63', 3, [4, 1], 0.08), rough: 0.9 });
    box(G, 2 * hw - 0.2, 0.42, 0.34, stoneM, 0, 0.21, ROOM.d + 0.14);
    for (const x of [-(hw - 0.25), hw - 0.25]) { box(G, 0.26, HCEIL - 0.42, 0.24, wd, x, 0.42 + (HCEIL - 0.42) / 2, ROOM.d + 0.12); cyl(G, 0.2, 0.22, 0.16, stoneM, x, 0.5, ROOM.d + 0.12, 12); yield; } // 기둥 + 주춧돌
    for (const e of [-1, 1]) { box(G, 0.2, 2.3, 0.2, wd, e * (ROOM.dw + 0.1), 0.42 + 1.15, ROOM.d + 0.1); yield; }
    box(G, 2 * ROOM.dw + 0.4, 0.2, 0.22, wd, 0, ROOM.dh + 0.1, ROOM.d + 0.1); // 문 인방
    for (const e of [-1, 1]) { const x0 = ROOM.dw + 0.2, x1 = hw - 0.38; box(G, x1 - x0, 0.16, 0.18, wd, e * (x0 + x1) / 2, 0.62, ROOM.d + 0.09); box(G, x1 - x0, 0.16, 0.18, wd, e * (x0 + x1) / 2, 2.72, ROOM.d + 0.09); yield; }
    const ham = tex(256, 256, (x, w, h) => { x.fillStyle = '#f6efdf'; x.fillRect(0, 0, w, h); const gg = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7); gg.addColorStop(0, 'rgba(255,210,140,.35)'); gg.addColorStop(1, 'rgba(255,210,140,0)'); x.fillStyle = gg; x.fillRect(0, 0, w, h); x.fillStyle = '#5a3820'; for (let i = 0; i <= 8; i++) x.fillRect(i * (w - 6) / 8, 0, 6, h); for (const y of [0, h * 0.33, h * 0.66, h - 6]) x.fillRect(0, y, w, 6); });
    const hm = Object.assign(M('#ffffff', { map: ham, rough: 0.8, emissive: '#ffcf8a', ei: 0.35 }), { emissiveMap: ham });
    for (const e of [-1, 1]) { const x0 = ROOM.dw + 0.38, x1 = hw - 0.55, cx = e * (x0 + x1) / 2, w = x1 - x0; plane(G, w, 1.8, hm, cx, 1.67, ROOM.d + 0.02); box(G, w + 0.12, 0.07, 0.07, wd, cx, 2.6, ROOM.d + 0.05); box(G, w + 0.12, 0.07, 0.07, wd, cx, 0.74, ROOM.d + 0.05); for (const q of [-1, 1]) box(G, 0.07, 1.9, 0.07, wd, cx + q * (w / 2 + 0.03), 1.67, ROOM.d + 0.05); yield; }
    // 기와 처마: 기울인 검은 기와판(골 무늬) + 앞 끝 수막새 줄 + 서까래 끝
    const tileT = tex(256, 128, (x, w, h) => { x.fillStyle = '#3a3c40'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 16) { const gg = x.createLinearGradient(i, 0, i + 16, 0); gg.addColorStop(0, '#26282b'); gg.addColorStop(0.5, '#5a5d62'); gg.addColorStop(1, '#26282b'); x.fillStyle = gg; x.fillRect(i, 0, 16, h); } }, [6, 1]);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2 * hw - 0.3, 0.08, 0.95), M('#ffffff', { map: tileT, rough: 0.7 })); roof.position.set(0, 3.12, ROOM.d + 0.42); roof.rotation.x = 0.32; G.add(roof);
    const tm = M('#2e3034', { rough: 0.5, metal: 0.2 }), n = 26;
    for (let i = 0; i < n; i++) { const x = -(hw - 0.3) + (i + 0.5) * (2 * hw - 0.6) / n; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), tm); c.rotation.x = Math.PI / 2; c.position.set(x, 2.95, ROOM.d + 0.88); G.add(c); yield; }
    for (let i = 0; i < 13; i++) { const x = -(hw - 0.45) + i * (2 * hw - 0.9) / 12; box(G, 0.09, 0.09, 0.7, wd, x, 2.93, ROOM.d + 0.3); yield; }
    box(G, 2 * hw - 0.2, 0.3, 0.22, wd, 0, HCEIL - 0.55, ROOM.d + 0.1);
  } yield;
  if (ice) for (const e of [-1, 1]) { box(G, 0.2, 0.2, 0.2, m.iceC, e * (ROOM.dw + 0.35), 0.1 + 2.3, ROOM.d + 0.1); yield; } // 문 위 얼음 덩이
  const plate = { kiln: ['#1b1411', '#e7c27a', null], clay: ['#3b2412', '#f3d9a6', null], ice: ['#e8f6ff', '#1d5f9a', '#7cc2ee'], snack: ['#1d7a48', '#ffffff', null] }[rm.kind];
  const py = clay ? 3.78 : 3.45;
  box(G, 3.5, 1.02, 0.06, ice ? m.iceC : m.brass, 0, py, ROOM.d + 0.05);
  sign([rm.name, rm.sub], 3.36, 0.88, { w: 768, h: 200, bg: plate[0], fg: plate[1], border: plate[2], font: '800 72px "Asta Sans", Inter, sans-serif' }, X, py, zf + 0.09, 0, 0.3); yield;
  for (const e of [-1, 1]) if (rm.kind === 'kiln') { box(G, 0.14, 0.3, 0.14, m.brass, e * (ROOM.dw + 0.55), 2.2, ROOM.d + 0.1); box(G, 0.1, 0.18, 0.1, m.lamp, e * (ROOM.dw + 0.55), 2.0, ROOM.d + 0.12); } yield; // 문 옆 벽등
  // 안: 바닥·천장·옆/뒤 마감
  const pl = (w, h, mat, x, y, z, rx, ry) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); G.add(p); U(p); return p; };
  const IWr = hw - RIN, d = ROOM.d - ROOM.t, dd = d - RBK, zc = (RBK + d) / 2;
  pl(2 * IWr, dd, rmM.floor, 0, 0.015, zc, -Math.PI / 2, 0); pl(2 * IWr, dd, rmM.ceil, 0, ROOM.ch, zc, Math.PI / 2, 0);
  pl(2 * IWr, ROOM.ch, rmM.wall, 0, ROOM.ch / 2, RBK, 0, 0);
  pl(dd, ROOM.ch, rmM.wall, -IWr, ROOM.ch / 2, zc, 0, Math.PI / 2); yield; pl(dd, ROOM.ch, rmM.wall, IWr, ROOM.ch / 2, zc, 0, -Math.PI / 2);
  { // 앞벽 안쪽: 문(·매점 창) 자리를 뚫은 판 — 안에서도 입구가 보임
    const sh = new THREE.Shape(); sh.moveTo(-IWr, 0); sh.lineTo(IWr, 0); sh.lineTo(IWr, ROOM.ch); sh.lineTo(-IWr, ROOM.ch); sh.lineTo(-IWr, 0);
    for (const h of holes) sh.holes.push(h); yield;
    const fg = new THREE.ShapeGeometry(sh, 20), uv = fg.attributes.uv, ps = fg.attributes.position; for (let i = 0; i < uv.count; i++) { uv.setXY(i, (ps.getX(i) + IWr) / (2 * IWr), ps.getY(i) / ROOM.ch); yield; } yield; // 옆벽 판과 같은 0..1 UV
    const fi = new THREE.Mesh(fg, rmM.wall); fi.position.set(0, 0, d - 0.03); fi.rotation.y = Math.PI; G.add(fi); U(fi);
  } yield;
  // 충돌: 앞벽(문 자리 비움)
  R(X - hw, X - ROOM.dw, zf - ROOM.t - 0.05, zf + 0.15); R(X + ROOM.dw, X + hw, zf - ROOM.t - 0.05, zf + 0.15);
  if (snack) return (yield* martInside(G, m, rm, K));
  if (ice) return (yield* iceInside(G, m, rm, K, IWr, d));
  // 벤치 둘(뒤 벽 쪽, 앉기)
  for (const e of [-1, 1]) {
    const bx = e * 1.9, bz = 0.65;
    rbox(G, 2.4, 0.1, 0.55, 0.03, m.walnut, bx, 0.43, bz); for (const q of [-1, 1]) box(G, 0.1, 0.4, 0.45, m.walnut, bx + q * 1.05, 0.2, bz);
    R(X + bx - 1.2, X + bx + 1.2, Z0 + 0.35, Z0 + 0.95);
    for (const q of [-1, 0, 1]) seat(`spa:rm:${rm.kind}:${e}:${q}`, X + bx + q * 0.75, Z0 + 0.7, 0, 1, 0.65);
    yield;
  } yield;
  if (rm.kind === 'kiln') { // 아궁이(쇠창살 뒤 이글거리는 숯) + 달군 돌 + 마대 깔개
    box(G, 1.0, 0.65, 0.06, K.embers, 0, 0.35, RBK + 0.04); box(G, 1.3, 0.12, 0.3, m.walnut, 0, 0.72, RBK + 0.15);
    for (let q = 0; q < 7; q++) { box(G, 0.03, 0.62, 0.03, m.iron, -0.45 + q * 0.15, 0.35, RBK + 0.1); yield; }
    for (let i = 0; i < 9; i++) { const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12 + (i % 3) * 0.03), i % 2 ? K.embers : M('#3a2a24', { emissive: '#ff4a10', ei: 0.5, rough: 0.9 })); s.position.set((i % 3 - 1) * 0.22, 0.1 + Math.floor(i / 3) * 0.12, 0.38 + (i % 2) * 0.1); G.add(s); yield; }
    for (const e of [-1, 1]) { rbox(G, 0.8, 0.03, 1.8, 0.01, m.burlap, e * 1.4, 0.03, 2.9); yield; }
  } else { // 황토방: 통나무 들보·서까래, 가운데 황토볼 자리(나무 틀), 짚 갓등, 말린 약초, 옹기
    for (let q = 0; q < 2; q++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, d - 0.1, 10), m.log); b.rotation.x = Math.PI / 2; b.position.set(-IWr * 0.5 + q * IWr, ROOM.ch - 0.17, d / 2); G.add(b); yield; }
    for (let q = 0; q < 6; q++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2 * IWr, 8), m.log); b.rotation.z = Math.PI / 2; b.position.set(0, ROOM.ch - 0.38, 0.5 + q * (d - 1) / 5); G.add(b); yield; }
    const bx0 = -1.6, bx1 = 1.6, bz0 = 1.5, bz1 = 4.6;
    for (const [w, dd, x, z] of [[bx1 - bx0, 0.1, 0, bz0], [bx1 - bx0, 0.1, 0, bz1], [0.1, bz1 - bz0, bx0, (bz0 + bz1) / 2], [0.1, bz1 - bz0, bx1, (bz0 + bz1) / 2]]) box(G, w, 0.14, dd, m.log, x, 0.07, z);
    const NB = LOW ? 260 : 700, im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 7, 5), M('#9a5a2a', { rough: 0.85 }), NB), mt = new THREE.Matrix4(), cl = new THREE.Color(), rr = rng(31);
    for (let q = 0; q < NB; q++) { mt.makeTranslation(bx0 + 0.08 + rr() * (bx1 - bx0 - 0.16), 0.05 + rr() * 0.05, bz0 + 0.08 + rr() * (bz1 - bz0 - 0.16)); im.setMatrixAt(q, mt); im.setColorAt(q, cl.set('#9a5a2a').offsetHSL((rr() - 0.5) * 0.03, 0, (rr() - 0.5) * 0.12)); yield; }
    G.add(im);
    for (let q = 0; q < 3; q++) { const sx = -1.1 + q * 1.1; box(G, 0.7, 0.03, 0.9, m.burlap, sx, 0.19, 3.05); const p = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.14), m.wood); p.position.set(sx, 0.27, 2.45); G.add(p); seat(`spa:clay:${q}`, X + sx, Z0 + 3.05, 0, -1, 0.7); yield; }
    for (const zz of [1.6, 4.2]) { cyl(G, 0.008, 0.008, 0.5, m.black, 0, ROOM.ch - 0.3, zz, 4); cyl(G, 0.26, 0.12, 0.2, m.burlap, 0, ROOM.ch - 0.62, zz, 14); cyl(G, 0.1, 0.1, 0.03, m.lamp, 0, ROOM.ch - 0.72, zz, 12); yield; }
    for (const e of [-1, 1]) for (let q = 0; q < 3; q++) { const hz = 1.6 + q * 1.3; for (let k2 = 0; k2 < 4; k2++) cyl(G, 0.02, 0.005, 0.35, M('#7a8a3a', { rough: 0.9 }), e * (IWr - 0.12), 2.4, hz + (k2 - 1.5) * 0.06, 5); box(G, 0.04, 0.04, 0.3, m.log, e * (IWr - 0.12), 2.6, hz); } // 말린 약초 다발
    const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.12 + Math.sin(t * Math.PI) * 0.22 - t * 0.04, t * 0.7)); yield; }
    for (const e of [-1, 1]) { const jar = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), M('#4a2c1a', { rough: 0.25 })); jar.position.set(e * (IWr - 0.45), 0, d - 0.6); G.add(jar); R(X + e * (IWr - 0.45) - 0.35, X + e * (IWr - 0.45) + 0.35, Z0 + d - 0.95, Z0 + d - 0.25); yield; }
    sign(['65°C'], 0.8, 0.36, { w: 300, h: 140, bg: '#5a3820', fg: '#f3dfb4', font: '800 70px "Asta Sans", Inter, sans-serif' }, X, 2.3, Z0 + RBK + 0.03, 0, 0.4);
  }
}
// 얼음방(원래 디자인): 얼음 블록 벽·눈 바닥, 천장 고드름, 얼음 벤치, 얼음 결정 덩어리·얼음 곰, 천장 빛 판
function* iceInside(G, m, rm, K, IWr, d) {
  const { R, seat, sign } = K, X = rm.x, Z0 = Z.back, RHi = ROOM.ch;
  const NI = LOW ? 30 : 80, im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 1, 6), m.iceC, NI), mt = new THREE.Matrix4(), rr = rng(17);
  const qd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let q = 0; q < NI; q++) { const L = 0.15 + rr() * 0.6; v.set(-IWr + 0.2 + rr() * (2 * IWr - 0.4), RHi - L / 2, 0.2 + rr() * (d - 0.4)); sc.set(0.6 + rr(), L, 0.6 + rr()); mt.compose(v, qd, sc); im.setMatrixAt(q, mt); yield; } yield;
  G.add(im);
  box(G, 2 * IWr - 1.2, 0.45, 0.7, m.ice, 0, 0.225, 0.4); R(X - IWr + 0.6, X + IWr - 0.6, Z0, Z0 + 0.8);
  for (let q = 0; q < 4; q++) { seat(`spa:ice:0:${q}`, X - 2.1 + q * 1.4, Z0 + 0.45, 0, 1, 0.6); yield; } yield;
  { const sx = -IWr + 0.9, sz = d - 1.7; box(G, 1.0, 0.4, 1.0, m.ice, sx, 0.2, sz); R(X + sx - 0.6, X + sx + 0.6, Z0 + sz - 0.6, Z0 + sz + 0.6); const rq = rng(4);
    for (let q = 0; q < 9; q++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 + rq() * 0.2, 0), m.iceC); c.scale.y = 2.2; c.position.set(sx + (rq() - 0.5) * 0.6, 0.6 + rq() * 0.5, sz + (rq() - 0.5) * 0.6); c.rotation.set((rq() - 0.5) * 0.6, rq() * 3, (rq() - 0.5) * 0.6); G.add(c); yield; } yield; }
  { const bxp = IWr - 1.0, bzp = d - 1.9, bear = new THREE.Group(); bear.position.set(bxp, 0, bzp); bear.rotation.y = -Math.PI / 2 - 0.4; G.add(bear);
    const sp = (r1, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r1, 14, 10), m.iceC); o.position.set(x, y, z); o.scale.set(sx, sy, sz); bear.add(o); };
    sp(0.42, 0, 0.55, 0, 1, 1.1, 0.85); sp(0.27, 0, 1.15, 0.05); sp(0.1, -0.18, 1.36, 0.02); sp(0.1, 0.18, 1.36, 0.02); sp(0.11, 0, 1.08, 0.28, 1, 0.8, 1); for (const e of [-1, 1]) { sp(0.14, e * 0.32, 0.75, 0.2, 0.8, 1.3, 0.8); sp(0.16, e * 0.22, 0.15, 0.1, 1, 0.8, 1.2); yield; } yield;
    R(X + bxp - 0.5, X + bxp + 0.5, Z0 + bzp - 0.5, Z0 + bzp + 0.5); } yield;
  for (const zz of [1.6, 4.0]) { box(G, 1.2, 0.04, 1.2, M('#e6f6ff', { emissive: '#cdeeff', ei: 1.0 }), 0, RHi - 0.03, zz); yield; } yield;
  sign(['-5°C'], 0.8, 0.36, { w: 300, h: 140, bg: '#e8f6ff', fg: '#1d5f9a', font: '800 70px "Asta Sans", Inter, sans-serif' }, X, 2.2, Z0 + RBK + 0.03, 0, 0.4);
}
// 매점(작은 슈퍼): 흰 벽·밝은 천장 등, 뒤 벽 가득 냉장고, 가운데 양면 진열대, 왼쪽 계산대(직원) 위 식혜·컵라면·맥반석 계란(클릭해 사기)
function* martInside(G, m, rm, K) {
  const { R, picks, sign } = K;
  const hw = ROOM.hw, X = rm.x, Z0 = Z.back, d = ROOM.d - ROOM.t;
  for (let i = 0; i < 3; i++) { box(G, 2 * hw - 1.4, 0.04, 0.35, M('#ffffff', { emissive: '#ffffff', ei: 1.0 }), 0, ROOM.ch - 0.03, 1.0 + i * 1.8); yield; } yield;
  // 상품은 InstancedMesh 몇 개로: 포장 상자·봉지·병·캔·컵(인스턴스 색 + 공용 라벨 텍스처 = 브랜드처럼 보이는 띠·글자 줄)
  const lab = tex(128, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.95)'; x.fillRect(0, h * 0.34, w, h * 0.3); x.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 3; i++) x.fillRect(w * 0.18, h * 0.4 + i * 9, w * (0.64 - i * 0.14), 5); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, h * 0.86, w, h * 0.14); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(w * 0.08, 0, w * 0.06, h); });
  const PK = { box: [new THREE.BoxGeometry(1, 1, 1), 0.55], bag: [(() => { const gq = new THREE.BoxGeometry(1, 1, 0.3, Q.touch ? 4 : 6, Q.touch ? 4 : 8, 1), pp = gq.attributes.position; for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), y = pp.getY(i), k = (1 - 4 * x * x * 0.6) * (1 - 4 * y * y); pp.setZ(i, pp.getZ(i) * (0.25 + 2.2 * Math.max(0, k))); } gq.computeVertexNormals(); return gq; })(), 0.35], bot: [(() => { const pts = [[0, 0], [0.5, 0], [0.5, 0.62], [0.38, 0.74], [0.18, 0.82], [0.18, 1], [0, 1]].map(([px, py]) => new THREE.Vector2(px, py)); return new THREE.LatheGeometry(pts, Q.touch ? 7 : 12); })(), 0.15], can: [new THREE.CylinderGeometry(0.5, 0.5, 1, Q.touch ? 9 : 14).translate(0, 0.5, 0), 0.25], cup: [new THREE.CylinderGeometry(0.5, 0.38, 1, Q.touch ? 10 : 14).translate(0, 0.5, 0), 0.5] }; yield;
  PK.box[0].translate(0, 0.5, 0); PK.bag[0].translate(0, 0.5, 0);
  const inst = { box: [], bag: [], bot: [], can: [], cup: [] }, rr = rng(52);
  const PAL = { snack: ['#e53935', '#fdd835', '#fb8c00', '#1e88e5', '#8e24aa', '#43a047', '#d81b60'], drink: ['#e53935', '#29b6f6', '#66bb6a', '#ffca28', '#ab47bc', '#ff7043', '#eceff1', '#26a69a'], ramen: ['#c62828', '#f57c00', '#2e7d32', '#ad1457'] };
  // 한 칸 채우기: x0..x1(방 local x) 또는 z0..z1 따라 같은 상품을 줄줄이(앞에서 뒤로 2~3줄)
  const fill = (kind, pal, along, a0, a1, y, c, depth, face, w, h, gap = 0.012) => {
    let a = a0 + 0.02; let col = pal[Math.floor(rr() * pal.length)], run = 0;
    while (a + w < a1 - 0.02) {
      if (run-- <= 0) { col = pal[Math.floor(rr() * pal.length)]; run = 2 + Math.floor(rr() * 5); }
      if (rr() < 0.06) { a += w + gap; continue; } // 군데군데 빈 자리(팔린 것)
      const rows = Math.max(1, Math.floor(depth / (kind === 'bag' ? w * 0.6 : w)));
      for (let k = 0; k < rows; k++) { const off = (k + 0.5) * depth / rows - depth / 2, hh = h * (0.95 + rr() * 0.08);
        inst[kind].push({ x: along === 'x' ? a + w / 2 : c + off * face, z: along === 'x' ? c + off * face : a + w / 2, y, w, h: hh, dz: kind === 'box' ? depth / rows * 0.9 : w, ry: along === 'x' ? 0 : Math.PI / 2, col }); }
      a += w + gap;
    }
  };
  const shelfM = M('#e9ecef', { rough: 0.4, metal: 0.3 }), tagM = M('#ffe066', { rough: 0.5, emissive: '#ffe066', ei: 0.15 }); yield;
  // 뒤 벽: 음료 냉장고(어두운 속 + 칸 선반 + 병·캔, 유리문 6짝 + 크롬 손잡이, 위 빛나는 머리판)
  const fz = RBK + 0.35, fd = 0.6, fx0 = -hw + RIN + 0.15, fx1 = hw - RIN - 0.15;
  { const fc = (fx0 + fx1) / 2, fw = fx1 - fx0; box(G, fw + 0.1, 2.45, 0.05, m.steel, fc, 1.225, fz - fd / 2 - 0.02); box(G, fw + 0.1, 0.25, fd + 0.1, m.steel, fc, 2.33, fz); box(G, fw + 0.1, 0.16, fd + 0.1, m.steel, fc, 0.08, fz); for (const e of [-1, 1]) { box(G, 0.05, 2.45, fd + 0.1, m.steel, fc + e * (fw / 2 + 0.03), 1.225, fz); yield; } yield; } // 속이 빈 냉장고 몸통
  box(G, fx1 - fx0 - 0.1, 2.05, 0.02, M('#1d2730', { rough: 0.6, emissive: '#cfe8ff', ei: 0.12 }), (fx0 + fx1) / 2, 1.18, fz - fd / 2 + 0.07); yield;
  for (let j = 0; j < 5; j++) { const y = 0.2 + j * 0.42; box(G, fx1 - fx0 - 0.1, 0.02, fd - 0.08, M('#cfd8dc', { rough: 0.2, transparent: true, opacity: 0.7 }), (fx0 + fx1) / 2, y, fz);
    const kind = j % 2 ? 'can' : 'bot', w = kind === 'bot' ? 0.075 : 0.065, h = kind === 'bot' ? 0.27 : 0.12; fill(kind, PAL.drink, 'x', fx0 + 0.05, fx1 - 0.05, y + 0.01, fz, fd - 0.16, 1, w, h, 0.01); yield; } yield;
  const ND = 6, dw2 = (fx1 - fx0) / ND, glassM = M('#e8f6ff', { transparent: true, opacity: 0.16, rough: 0.02, metal: 0.1, side: THREE.DoubleSide });
  for (let i = 0; i < ND; i++) { const x = fx0 + (i + 0.5) * dw2; plane(G, dw2 - 0.05, 2.08, glassM, x, 1.18, fz + fd / 2 + 0.02); box(G, 0.025, 0.7, 0.04, m.chrome, x + (i % 2 ? -1 : 1) * (dw2 / 2 - 0.1), 1.2, fz + fd / 2 + 0.06); yield; } yield;
  for (let i = 0; i <= ND; i++) { box(G, 0.05, 2.12, 0.05, m.steel, fx0 + i * dw2, 1.18, fz + fd / 2 + 0.02); yield; } yield;
  box(G, fx1 - fx0, 0.24, 0.04, M('#1565c0', { emissive: '#1e88e5', ei: 0.6 }), (fx0 + fx1) / 2, 2.34, fz + fd / 2 + 0.05);
  sign(['시원한 음료  COLD DRINKS'], 3.2, 0.22, { w: 1280, h: 88, bg: '#1565c0', fg: '#ffffff', font: '800 58px "Asta Sans", Inter, sans-serif' }, X, 2.34, Z0 + fz + fd / 2 + 0.08, 0, 0.6);
  R(X - hw, X + hw, Z0, Z0 + fz + fd / 2 + 0.1);
  // 진열대(곤돌라): 받침·가운데 판·선반 4단 + 가격표 띠, 양면(가운데) / 한 면(오른쪽 벽)
  const gondola = (gx, z0, z1, two, cats) => {
    const gw = two ? 0.9 : 0.5, cxg = two ? gx : gx - 0.04, L = z1 - z0, zc = (z0 + z1) / 2;
    box(G, gw, 0.12, L, M('#4a4f55', { rough: 0.6 }), cxg, 0.06, zc); box(G, 0.04, 1.62, L, shelfM, two ? gx : gx + gw / 2 - 0.04, 0.93, zc);
    for (const e of two ? [-1, 1] : [-1]) for (let j = 0; j < 4; j++) {
      const y = 0.14 + j * 0.4, sx = gx + e * (two ? gw / 4 : gw / 2 - 0.25) + (two ? 0 : 0), depth = two ? gw / 2 - 0.06 : gw - 0.1;
      box(G, depth + 0.04, 0.025, L, shelfM, sx, y, zc); box(G, 0.01, 0.035, L, tagM, sx + e * (depth / 2 + 0.025), y + 0.005, zc);
      const cat = cats[j], kind = cat === 'ramen' ? 'cup' : cat === 'drink' ? 'bot' : rr() < 0.5 ? 'box' : 'bag';
      const w = kind === 'cup' ? 0.13 : kind === 'bot' ? 0.09 : kind === 'bag' ? 0.2 : 0.16, h = kind === 'cup' ? 0.11 : kind === 'bot' ? 0.3 : kind === 'bag' ? 0.27 : 0.24;
      fill(kind, PAL[cat] || PAL.snack, 'z', z0, z1, y + 0.013, sx, depth, e, w, h);
      if (kind === 'cup') fill('cup', PAL.ramen, 'z', z0, z1, y + 0.013 + h, sx, depth, e, w, h); // 컵라면은 두 층
    }
    box(G, gw, 0.3, 0.04, M('#ffffff', { emissive: '#ffffff', ei: 0.2 }), cxg, 1.88, z1 + 0.01);
  };
  gondola(1.55, 1.25, 4.15, true, ['snack', 'ramen', 'snack', 'snack']); yield; R(X + 1.05, X + 2.05, Z0 + 1.2, Z0 + 4.2);
  sign(['과자 · 라면'], 0.86, 0.26, { w: 400, h: 120, bg: '#ffffff', fg: '#c62828', font: '800 64px "Asta Sans", Inter, sans-serif' }, X + 1.55, 1.88, Z0 + 4.17, 0, 0.3);
  gondola(hw - RIN - 0.27, 1.25, 4.6, false, ['drink', 'snack', 'ramen', 'snack']); R(X + hw - RIN - 0.55, X + hw, Z0 + 1.2, Z0 + 4.65);
  // 인스턴스 만들기(종류마다 하나)
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), cl = new THREE.Color(), up = new THREE.Vector3(0, 1, 0); yield;
  for (const kind in inst) { const L = inst[kind]; if (!L.length) continue;
    const im = new THREE.InstancedMesh(PK[kind][0], M('#ffffff', { map: lab, rough: PK[kind][1], metal: kind === 'can' ? 0.5 : 0 }), L.length);
    L.forEach((o, i) => { q.setFromAxisAngle(up, o.ry + (rr() - 0.5) * 0.08); v.set(o.x, o.y, o.z); sc.set(o.w * 0.94, o.h, kind === 'box' ? o.dz : o.w * 0.94); mt.compose(v, q, sc); im.setMatrixAt(i, mt); im.setColorAt(i, cl.set(o.col)); });
    G.add(im); yield; } yield;
  // 계산대(왼쪽, 문 쪽을 따라) + 위 진열
  const cx = -hw + 1.55, z0 = 1.3, z1 = 4.9;
  box(G, 0.7, 1.0, z1 - z0, m.walnut, cx, 0.5, (z0 + z1) / 2); box(G, 0.82, 0.06, z1 - z0 + 0.1, m.marbleW, cx, 1.03, (z0 + z1) / 2); box(G, 0.02, 0.03, z1 - z0 - 0.1, m.glow, cx + 0.36, 0.08, (z0 + z1) / 2);
  R(X + cx - 0.4, X + cx + 0.4, Z0 + z0, Z0 + z1); R(X - hw, X + cx, Z0 + z1 - 0.1, Z0 + z1 + 0.1);
  box(G, 0.3, 0.25, 0.35, M('#222', { rough: 0.3 }), cx, 1.19, z1 - 0.35); // 계산기
  const ITEMS = [['sikhye', 1.75, '식혜', '2,000'], ['ramen', 2.8, '컵라면', '3,500'], ['egg', 3.85, '맥반석 계란', '2,000']]; yield;
  for (const [item, dz, nm, pr] of ITEMS) {
    const x = cx, y = 1.06, z = dz;
    if (item === 'sikhye') { box(G, 0.45, 0.03, 0.8, m.woodD, x, y + 0.015, z); for (let i = 0; i < 8; i++) { const px = x - 0.1 + (i % 2) * 0.2, pz = z - 0.3 + Math.floor(i / 2) * 0.2; cyl(G, 0.055, 0.045, 0.15, M('#ffffff', { rough: 0.05, transparent: true, opacity: 0.35 }), px, y + 0.11, pz, 14); cyl(G, 0.05, 0.042, 0.12, M('#e6cf98', { rough: 0.2 }), px, y + 0.095, pz, 14); } }
    else if (item === 'ramen') { const cupT = tex(256, 64, (xx, w, h) => { xx.fillStyle = '#f7f4ee'; xx.fillRect(0, 0, w, h); xx.fillStyle = '#d42a1e'; xx.fillRect(0, 20, w, 26); xx.fillStyle = '#fff'; xx.font = '800 20px "Asta Sans", Inter'; xx.fillText('라면  라면', 20, 40); }); const cm = M('#ffffff', { map: cupT, rough: 0.6 });
      for (const [n, yy] of [[4, 0], [3, 1], [2, 2]]) for (let i = 0; i < n; i++) cyl(G, 0.075, 0.058, 0.12, cm, x, y + 0.06 + yy * 0.12, z - (n - 1) * 0.08 + i * 0.16, 16); }
    else { const wm = M('#9a9a9a', { rough: 0.4, metal: 0.7 }); const bk = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 8, 0, TAU, Math.PI / 2, Math.PI / 2), M('#c9a56a', { rough: 0.9, side: THREE.DoubleSide })); bk.scale.y = 0.5; bk.position.set(x, y + 0.16, z); G.add(bk);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.015, 6, 24), wm); rim.rotation.x = Math.PI / 2; rim.position.set(x, y + 0.16, z); G.add(rim);
      const em = M('#8a5a32', { rough: 0.55 }); for (let i = 0; i < 16; i++) { const a = i * 2.4, rr = 0.05 + (i % 4) * 0.05, e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), em); e.scale.y = 1.3; e.position.set(x + Math.cos(a) * rr * 0.8, y + 0.12 + (i % 3) * 0.02, z + Math.sin(a) * rr); G.add(e); } } yield;
    const wpos = Fm.toW(X + x, Z0 + z);
    sign([nm, pr + '원'], 0.62, 0.3, { w: 320, h: 156, bg: '#fffbe9', fg: '#3b2a1a', border: '#1d7a48', font: '800 46px "Asta Sans", Inter, sans-serif' }, X + x + 0.42, y + 0.25, Z0 + z, Math.PI / 2, 0.15);
    picks.push({ kind: 'buy', item, name: nm, price: pr, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(wpos.x, y + 0.25, wpos.z), new THREE.Vector3(1.0, 0.8, 1.0)) });
  } yield;
  rm.clerk = { x: X + cx - 0.85, z: Z0 + 2.8 };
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

export function* buildSpa(statics, scene) {
  const m = mats();
  const ext = new THREE.Group(); ext.position.set(SPA.x, 0, SPA.Z0); statics.add(ext);
  yield* exterior(ext, m);
  const dyn = new THREE.Group(); dyn.name = 'live-spa'; dyn.position.copy(ext.position); scene.add(dyn);
  const door = revolving(dyn, m);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'spa'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = yield* interior(inner, m);
  // 움직이는 것(줄 커튼·미닫이·드라이기)은 합치기 전에 떼어 live 로(두 번 그려지지 않게)
  const movers = [];
  for (const st of inn.strips) movers.push(st.m); yield;
  for (const d of inn.doors) movers.push(d.L, d.R); yield;
  for (const p of inn.picks) if (p.dryers) for (const d of p.dryers) movers.push(d.g); yield;
  for (const o of movers) o.parent?.remove(o); yield;
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat);
  const live = new THREE.Group(); room.add(live);
  for (const o of movers) live.add(o); yield;
  // 샤워 물줄기: 원뿔(흐르는 줄무늬 텍스처), 켜진 것만 보임
  const sTex = streakTex(); sTex.repeat.set(2, 1.5);
  const sMat = new THREE.MeshBasicMaterial({ map: sTex, color: '#d6ecff', transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const sGeo = new THREE.CylinderGeometry(0.11, 0.5, 2.4, 16, 1, true); sGeo.translate(0, -1.2, 0);
  for (const sh of inn.showers) { const c = new THREE.Mesh(sGeo, sMat); c.position.set(sh.head.x, sh.head.y - 0.02, sh.head.z); c.visible = false; c.renderOrder = 3; live.add(c); sh.mesh = c; yield; } yield;
  // 샤워 물방울: 켜진 칸 머리에서 떨어지는 작은 점들(가까운 칸 4개까지)
  const ND = 240, dG = new THREE.BufferGeometry(), dPos = new Float32Array(ND * 3).fill(-99), dV = new Float32Array(ND), dOwn = new Int16Array(ND).fill(-1);
  dG.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  const drops = new THREE.Points(dG, new THREE.PointsMaterial({ map: glowTex(), color: '#cfe8ff', size: 0.06, transparent: true, opacity: 0.9, depthWrite: false })); drops.frustumCulled = false; live.add(drops);
  // 온탕 김: 부드러운 점들이 천천히 올라감
  const NST = LOW ? 14 : 30, stG = new THREE.BufferGeometry(), stPos = new Float32Array(NST * 2 * 3); yield;
  stG.setAttribute('position', new THREE.BufferAttribute(stPos, 3));
  const steam = new THREE.Points(stG, new THREE.PointsMaterial({ map: glowTex(), size: 1.6, color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false, sizeAttenuation: true }));
  steam.frustumCulled = false; live.add(steam);
  const seeds = Array.from({ length: NST * 2 }, (_, i) => ({ s: i < NST ? -1 : 1, x: (Math.random() - 0.5) * 2 * (TH.x - 0.5), z: (Math.random() - 0.5) * 2 * (TH.z - 0.5), p: Math.random() }));
  // 직원(로비 카운터 뒤): 흰 티 + 주황 반바지, 양머리 수건
  const staff = makeAvatar({ seed: 'sp-staff', look: { hs: 1, hc: 4, top: 0, tc: 13, bot: 5, bc: 13, bd: 0, ow: 0, ew: 5 } }); yield;
  { const w = Fm.toW(0, -7.6); staff.g.position.set(w.x, 0, w.z); staff.g.rotation.y = 0; scene.add(staff.g); }
  // 매점 직원(계산대 뒤): 흰 티 + 초록 반바지, 양머리
  const clerk = makeAvatar({ seed: 'sn-staff', look: { hs: 1, hc: 2, top: 0, tc: 9, bot: 5, bc: 13, bd: 0, ow: 0, ew: 5 } });
  { const w = Fm.toW(inn.clerk.x, inn.clerk.z); clerk.g.position.set(w.x, 0, w.z); clerk.g.rotation.y = Fm.ryW(Math.PI / 2); scene.add(clerk.g); }
  // 출구 초록 원 채움(서 있는 동안 차오름)
  const padFill = (() => { const w = Fm.toW(PAD.x, EXZ), mm = new THREE.Mesh(new THREE.CircleGeometry(PAD.r - 0.1, 40), new THREE.MeshBasicMaterial({ color: '#2fd36b', transparent: true, opacity: 0.7, depthWrite: false })); mm.rotation.x = -Math.PI / 2; mm.position.set(w.x, 0.02, w.z); mm.visible = false; scene.add(mm); return mm; })(); yield;

  // 실내 채움 빛(밤에 얼굴이 새까매지지 않게): 처음부터 장면에 두고 세기만 바꿈(빛 개수가 바뀌면 재질이 다시 컴파일됨)
  // 빛 개수가 바뀌면 모든 재질 셰이더가 다시 컴파일되므로 main.js 가 처음부터 같은 이름으로 만들어 둔 것을 쓴다(건물은 로비 동안 나중에 지어짐)
  const fill = scene.getObjectByName('live-spalight') || new THREE.HemisphereLight(); fill.color.set('#fff6e8'); fill.groundColor.set('#b8a890'); fill.intensity = 0; fill.name = 'live-spalight'; if (!fill.parent) scene.add(fill);
  const out = { seats: inn.seats, colliders: [], labels: [{ n: '사우나', ...Fm.toW(0, -D / 2) }], rooms: [room], Fm };
  out.rects = [...Fm.wallRects(), ...inn.rects];
  // 홀 문: 사우나복(dressed = 입은 쪽 -1/1, main 이 정함)이 없으면 원목방 → 홀 못 감, 홀 → 원목방(역주행)은 늘 막음
  out.dressed = 0; out.onGate = null; out.onExit = null;
  let lastLz = null, gateAt = 0;
  const gate = (k) => { const t = performance.now(); if (t > gateAt) { gateAt = t + 2500; out.onGate?.(k); } };
  // 걷기: 앞 인도 + 안(문으로만) + 회전문 통 안에서는 날개 사이 칸을 따라 돎
  out.clampWalk = (P) => {
    if (!Fm.clampWalk(P)) { lastLz = null; return false; }
    { const L = Fm.toL(P.x, P.z), zm = (Z.wd1 + Z.hl0) / 2, from = lastLz ?? L.lz;
      if (Math.abs(Math.abs(L.lx) - DX) < 1.3 && L.lz < Z.wd1 + 0.7 && L.lz > Z.hl0 - 0.7) {
        let nz = L.lz;
        if (from > zm && !out.dressed && L.lz < Z.wd1 + 0.55) { nz = Z.wd1 + 0.55; gate('naked'); }
        else if (from < zm && L.lz > Z.hl0 - 0.55) { nz = Z.hl0 - 0.55; gate('back'); }
        if (nz !== L.lz) { const w = Fm.toW(L.lx, nz); P.x = w.x; P.z = w.z; }
      }
      lastLz = Fm.toL(P.x, P.z).lz; }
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
  }; yield;
  out.inDoor = (x, z) => { const L = Fm.toL(x, z); return Math.hypot(L.lx, L.lz - RD.z) < RD.r + 0.1; };
  // 요(바닥 매트): 가장 가까운 요 자리
  out.mat = (x, z) => { const L = Fm.toL(x, z); let best = null, bd = 1.3;
    for (const q of inn.mats) { const d = Math.hypot(L.lx - q.cx, L.lz - q.cz); if (d < bd) { bd = d; best = q; } } return best; };
  out.inside = (x, z) => { const L = Fm.toL(x, z); return L.lz < -0.3 && L.lz > -D && Math.abs(L.lx) < W; };
  // 카메라 상자: 지금 있는 방
  const ROOMS = [];
  for (const q of inn.rooms) { ROOMS.push({ x0: q.x0 + 0.15, x1: q.x1 - 0.15, z0: q.z1 + 0.15, z1: q.z0 - 0.15, c: (q.ch || 3.2) - 0.25 }); yield; } yield; // 방 넷이 먼저(홀보다 우선)
  ROOMS.push({ x0: -IW + 0.15, x1: IW - 0.15, z0: Z.lob + 0.2, z1: -0.6, c: CEIL - 0.3 }, { x0: -IW + 0.15, x1: IW - 0.15, z0: Z.back + ROOM.d + 0.15, z1: Z.hl0 - 0.2, c: HCEIL - 0.3 });
  for (const s of [-1, 1]) {
    const a = s < 0 ? -IW + 0.15 : DIV + 0.15, b = s < 0 ? -DIV - 0.15 : IW - 0.15;
    ROOMS.push({ x0: a, x1: b, z0: Z.cor1 + 0.15, z1: Z.cor0 - 0.15, c: 2.7 }, { x0: a, x1: b, z0: Z.lk1 + 0.2, z1: Z.lk0 - 0.2, c: CEIL - 0.3 }, { x0: a, x1: b, z0: Z.bt1 + 0.2, z1: Z.bt0 - 0.2, c: CEIL - 0.3 }, { x0: a, x1: b, z0: Z.wd1 + 0.2, z1: Z.wd0 - 0.2, c: CEIL - 0.3 });
    yield;
  } yield;
  out.camBox = (wx, wz) => {
    if (!out.inside(wx, wz)) return null;
    const L = Fm.toL(wx, wz); let best = null, bd = 1e9;
    for (const r of ROOMS) { const dx = Math.max(r.x0 - L.lx, 0, L.lx - r.x1), dz = Math.max(r.z0 - L.lz, 0, L.lz - r.z1), d = dx + dz; if (d < bd) { bd = d; best = r; } }
    return { ...Fm.rectW(best.x0, best.x1, best.z0, best.z1), ceil: best.c };
  };
  // 높이: 탕 테두리 +0.3, 탕 안 -0.6
  const tubAt = (x, z) => { const L = Fm.toL(x, z); if (L.lz > Z.bt0 || L.lz < Z.bt1 || Math.abs(L.lx) < 1) return null;
    const s = L.lx < 0 ? -1 : 1; for (const T of TUBS) { const dx = Math.abs(L.lx - s * DX), dz = Math.abs(L.lz - T.z); if (dx < TH.x && dz < TH.z) return { T, inner: dx < TH.x - TH.rim && dz < TH.z - TH.rim, s }; } return null; };
  out.ground = (x, z) => { const t = tubAt(x, z); return !t ? 0 : t.inner ? TH.floor : TH.rimH; }; yield;
  // 탕 물: 물 높이(세계 y) 또는 null
  out.waterAt = (x, z) => { const t = tubAt(x, z); return t && t.inner ? TH.water : null; };
  out.isHot = (x, z) => { const t = tubAt(x, z); return !!(t && t.inner && t.T.hot); };
  // 남녀 구역(목소리 막기): 복도·탈의실·목욕탕
  out.zone = (x, z) => { const L = Fm.toL(x, z); if (L.lz > Z.cor0 + 0.05 || L.lz < Z.wd1 - 0.25 || Math.abs(L.lx) > W) return null; return L.lx < 0 ? 'm' : 'f'; };
  // 구역 이름: lob 로비 · cor 복도 · lk 탈의실 · bt 목욕탕 · wd 원목방 · hall 홀(방 셋 포함) · null 밖
  out.area = (x, z) => { const L = Fm.toL(x, z); if (L.lz > -0.3 || L.lz < -D || Math.abs(L.lx) > W) return null;
    if (L.lz > Z.lob) return 'lob'; if (L.lz > Z.cor1) return 'cor'; if (L.lz > Z.lk1 + 0.1) return 'lk'; if (L.lz > Z.bt1) return 'bt'; if (L.lz > Z.wd1) return 'wd'; return 'hall'; }; yield;
  out.roomAt = (x, z) => { const L = Fm.toL(x, z); for (const q of inn.rooms) if (L.lx > q.x0 && L.lx < q.x1 + 0.1 && L.lz < q.z0 && L.lz > q.z1) return q.k; return null; };
  out.exitAt = (x, z) => { const L = Fm.toL(x, z); return Math.hypot(L.lx - PAD.x, L.lz - EXZ) < PAD.r; };
  out.exitPos = { ...Fm.toW(0, 2.8), ry: 0 };
  // 탕 막기: main 이 정함(씻었는지). 막히면 탕 밖 가장 가까운 테두리 밖으로 밀어내고 onBlock
  out.blockTub = null; out.onBlock = null;
  out.sideAt = (x, z) => { const L = Fm.toL(x, z); return L.lx < 0 ? -1 : 1; };
  // 샤워: 켜진 칸 아래면 true(사람이 서 있거나 앉은 칸이 켜짐)
  const shW = inn.showers.map((sh) => ({ sh, ...Fm.toW(sh.lx, sh.lz) })); yield;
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
  }; yield;
  let dryT = 0, drySide = 0;
  out.dry = (t) => { dryT = 2.2; drySide = t.side; };
  out.hint = (t) => t.kind === 'buy' ? `Click  ${t.name} 사기 (${t.price}원)` : ({ rack: 'Click  사우나복 + 양머리', dryer: 'Click  드라이기로 말리기', soap: 'Click  비누칠하기', shower: 'Click  샤워기 틀기' })[t.kind];
  out.showNear = (cx, cz) => { const v = roomSeen(Fm.box, cx, cz, Math.hypot(cx - SPA.x, cz - (SPA.Z0 - D / 2)) < 110); room.visible = v; staff.g.visible = v; clerk.g.visible = v; };
  out.clerkHead = (o) => clerk.head.getWorldPosition(o); yield;
  out.staffHead = (o) => staff.head.getWorldPosition(o);
  out.staffShown = () => room.visible;
  out.say = null;
  out.showerLevel = 0;
  let greetAt = 0, waveT = 0, doorSpin = 0, padT = 0, snackAt = 0, snackWave = 0;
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
    // 출구 초록 원: 3초 서 있으면 나감
    { const on = P && !P.sit && out.exitAt(P.x, P.z);
      padT = on ? padT + dt : 0;
      if (padT >= PAD.hold) { padT = 0; lastLz = null; out.onExit?.(); }
      const k = Math.min(1, padT / PAD.hold); padFill.visible = k > 0; padFill.scale.setScalar(Math.max(0.001, k)); }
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
    // 매점 직원: 가까운 사람을 보고 인사
    if (P) {
      const w = clerk.g.position, d = Math.hypot(P.x - w.x, P.z - w.z), a = d < 8 ? Math.atan2(P.x - w.x, P.z - w.z) : Fm.ryW(Math.PI / 2);
      let dd = a - clerk.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); clerk.g.rotation.y += dd * Math.min(1, dt * 3);
      const tt = performance.now() / 1000;
      if (d < 4.5 && tt > snackAt) { snackAt = tt + 30; snackWave = 2.2; out.say?.('sn-staff', '식혜 한 잔 하고 가세요~ 라면·계란도 있어요'); }
    }
    snackWave = Math.max(0, snackWave - dt);
    clerk.update(dt, { moving: false, pose: snackWave > 0 ? 'emo:hello' : null });
  }; yield;
  void NOW;
  return out;
}
