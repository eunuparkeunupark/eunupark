// State House: 흰 대리석 의사당(미국 의사당 + 백악관 풍). 바깥·안을 모두 이 파일이 짓는다(city.js 는 북쪽 줄의 lots 'state' 자리를 비워 둠).
// 바깥: 화강암 밑단 + 흰 애슐러 본관(14m×2) + 양 날개(17.5m), 가운데 코린트 기둥 8개 현관·박공(부조)·'STATE HOUSE' 프리즈, 날개마다 붙은 기둥 4개 + 박공,
//   창(삼각·둥근 페디먼트 번갈아, 밤에 따뜻하게 켜짐), 지붕 난간, 큰 돔(기둥 28개 둘레 회랑 → 아틱 → 갈빗대 돔 → 랜턴 → 꼭대기 동상), 국기 둘, 앞 계단 3단·청동 등.
// 안: 현관(로비) 홀(크림 대리석 바닥·흰 기둥 8개·초상화·샹들리에·레드 카펫) → 로툰다(둥근 벽·역사화 8점·그리자유 프리즈·창 띠·격자 천장 돔·꼭대기 천장화·동상 4)
//   → 서쪽: 조각상 홀(Statuary Hall: 흑백 체크 바닥·회색 각력암 코린트 기둥 열·기둥 사이 빨간 벨벳 휘장과 금 술·받침 위 동상들·반원 끝·천창)
//   → 동쪽: 대통령 갤러리(초상화·샹들리에·소파) → 타원형 집무실.
// 좌표: 건물 local(앞면 z=0 이 공원(남쪽)을 봄, 안쪽 -z), 세계 = (SH.x + lx, SH.Z0 + lz). 바닥(안)은 B.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';
import { PARK } from './map.js';
import { mk, boxGeo } from './gfx.js';
import { flattenSteps } from './aquarium.js';
import { NOW } from './daytime.js';
import { lotMid } from './lots.js';
import { tex, M, box, cyl, plane, glowTex, frame, textTex, rng, roomSeen } from './bkit.js';

export const SH = { x: lotMid('state'), Z0: -(PARK.z1 + 24.5), B: 1.2 };
const B = SH.B, W = 31.5, D = 46, MW = 14, HM = B + 14, HW = B + 12; // 반폭·깊이·본관 반폭·본관/날개 처마 높이
const PW = 11.2, PZ = 3.3, PD = 4.0; // 현관: 반폭·기둥 줄 z·바닥 끝 z
const DZ = -21, RR = 9.4; // 로툰다(돔) 가운데 z·안쪽 반지름
const VZ = -10.4, VC = B + 8; // 로비 뒤벽·천장
const XW = 13.7, XW2 = 14.3; // 본관/날개 사이 벽(안쪽 면)
const WX = 31.1; // 날개 바깥 벽 안쪽 면
const SXC = -(XW2 + WX) / 2, SHW = (WX - XW2) / 2, SZA = -31; // 조각상 홀 가운데 x·반폭·반원 중심 z
const GX = (XW2 + WX) / 2, GZB = -23.4, OZ = -33, ORX = 6.6, ORZ = 8.6; // 갤러리 뒤벽·집무실 타원
const DOORS = { vest: [-3.2, -6.6], pass: [-19.4, -22.6] }; // 날개로 통하는 문(z 구간)
const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
const F = frame({ x: SH.x, Z0: SH.Z0, W, D, ceil: VC - 0.3 });

// 발밑 높이: 본관·날개·현관 B, 앞 계단 0.9·0.6·0.3
export function stateGround(x, z) {
  const lx = x - SH.x, lz = z - SH.Z0;
  if (lz > 5.4 || lz < -D - 0.5 || Math.abs(lx) > W + 0.1) return 0;
  if (lz <= 0) return B;
  if (Math.abs(lx) <= PW && lz <= PD) return B;
  if (Math.abs(lx) >= 10.5) return 0;
  return lz <= PD + 0.45 ? 0.9 : lz <= PD + 0.9 ? 0.6 : lz <= PD + 1.35 ? 0.3 : 0;
}

// ── 텍스처 ──
export const ashlarTex = (base, joint, seed) => tex(512, 512, (x, w, h) => { // 4m × 4m: 1m × 0.5m 돌
  const r = rng(seed); x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) { const off = j % 2 ? 64 : 0; x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,110,95'},${0.03 + r() * 0.05})`; x.fillRect(i * 128 + off, j * 64, 128, 64); x.fillRect(i * 128 + off - w, j * 64, 128, 64); }
  for (let k = 0; k < 2500; k++) { x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '90,80,70'},${r() * 0.06})`; x.fillRect(r() * w, r() * h, 2, 2); }
  x.strokeStyle = joint; x.lineWidth = 2;
  for (let j = 0; j <= 8; j++) { x.beginPath(); x.moveTo(0, j * 64); x.lineTo(w, j * 64); x.stroke(); }
  for (let j = 0; j < 8; j++) for (let i = 0; i <= 4; i++) { const xx = i * 128 + (j % 2 ? 64 : 0); x.beginPath(); x.moveTo(xx % w, j * 64); x.lineTo(xx % w, j * 64 + 64); x.stroke(); }
}, [1, 1]);
const fluteTex = () => tex(64, 8, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fbfaf6'); g.addColorStop(0.18, '#d9d4c8'); g.addColorStop(0.5, '#ece8de'); g.addColorStop(0.82, '#fdfcf8'); g.addColorStop(1, '#fbfaf6'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, [20, 1]);
const brecciaTex = () => tex(512, 512, (x, w, h) => {
  const r = rng(91); x.fillStyle = '#8b847a'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { x.fillStyle = ['#9d968b', '#77706a', '#a8a093', '#6d6862', '#b3aa9a'][i % 5]; x.globalAlpha = 0.35 + r() * 0.4; x.beginPath(); const cx = r() * w, cy = r() * h, s = 8 + r() * 40; x.moveTo(cx, cy - s); for (let k = 1; k < 6; k++) { const a = k / 6 * Math.PI * 2; x.lineTo(cx + Math.sin(a) * s * (0.6 + r() * 0.6), cy - Math.cos(a) * s * (0.6 + r() * 0.6)); } x.closePath(); x.fill(); }
  x.globalAlpha = 0.5; x.strokeStyle = '#ece6da'; x.lineWidth = 1.2; for (let i = 0; i < 40; i++) { x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 60; py += (r() - 0.3) * 50; x.lineTo(px, py); } x.stroke(); }
  x.globalAlpha = 1;
}, [1, 1]);
const checkerTex = () => tex(512, 512, (x, w, h) => { // 0.8m 칸 × 4 = 3.2m
  const n = 4, s = w / n, r = rng(5);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#1d1c1e' : '#eeebe4'; x.fillRect(i * s, j * s, s, s); }
  for (let k = 0; k < 60; k++) { x.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '120,120,120'},.18)`; x.lineWidth = 1; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let q = 0; q < 4; q++) { px += (r() - 0.5) * 50; py += (r() - 0.5) * 50; x.lineTo(px, py); } x.stroke(); }
  x.strokeStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.stroke(); x.beginPath(); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); }
}, [1, 1]);
const tileTex = () => tex(512, 512, (x, w, h) => { // 크림 대리석 1.2m 칸(2.4m 반복) + 회갈색 띠 + 모서리 검은 마름모
  const r = rng(8); x.fillStyle = '#e9e0cf'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#efe7d6' : '#e3d7c1'; x.fillRect(i * 256 + 14, j * 256 + 14, 228, 228); }
  for (let k = 0; k < 40; k++) { x.strokeStyle = 'rgba(160,140,110,.16)'; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let q = 0; q < 4; q++) { px += (r() - 0.5) * 70; py += (r() - 0.5) * 70; x.lineTo(px, py); } x.stroke(); }
  x.fillStyle = '#9b8466'; for (let i = 0; i <= 2; i++) { x.fillRect(i * 256 - 7, 0, 14, h); x.fillRect(0, i * 256 - 7, w, 14); }
  x.fillStyle = '#1e1c1b'; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) { x.beginPath(); x.moveTo(i * 256, j * 256 - 22); x.lineTo(i * 256 + 22, j * 256); x.lineTo(i * 256, j * 256 + 22); x.lineTo(i * 256 - 22, j * 256); x.closePath(); x.fill(); }
}, [1, 1]);
const rotFloorTex = (n) => tex(n, n, (x, w) => { // 로툰다 바닥: 동심원 사암·대리석 띠 + 가운데 나침반 별
  const c = w / 2, R = w / 2, rings = [[1, '#cdbb98'], [0.93, '#8e7a5c'], [0.91, '#e9dfc8'], [0.74, '#b9a27c'], [0.72, '#efe7d4'], [0.5, '#7d2f2a'], [0.48, '#e7dcc4'], [0.3, '#8e7a5c'], [0.285, '#f1eadb']];
  for (const [k, col] of rings) { x.fillStyle = col; x.beginPath(); x.arc(c, c, R * k, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(110,90,60,.35)'; x.lineWidth = 2; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; x.beginPath(); x.moveTo(c + Math.cos(a) * R * 0.72, c + Math.sin(a) * R * 0.72); x.lineTo(c + Math.cos(a) * R * 0.91, c + Math.sin(a) * R * 0.91); x.stroke(); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.fillStyle = i % 2 ? '#7d2f2a' : '#3e4b5e'; x.beginPath(); x.arc(c + Math.cos(a) * R * 0.61, c + Math.sin(a) * R * 0.61, R * 0.035, 0, 7); x.fill(); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 - Math.PI / 2, l = i % 4 === 0 ? 0.27 : i % 2 ? 0.13 : 0.19, a1 = a - 0.18, a2 = a + 0.18;
    x.fillStyle = i % 2 ? '#3a352f' : '#c9a14a'; x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a1) * R * 0.05, c + Math.sin(a1) * R * 0.05); x.lineTo(c + Math.cos(a) * R * l, c + Math.sin(a) * R * l); x.lineTo(c + Math.cos(a2) * R * 0.05, c + Math.sin(a2) * R * 0.05); x.closePath(); x.fill(); }
  x.fillStyle = '#c9a14a'; x.beginPath(); x.arc(c, c, R * 0.03, 0, 7); x.fill();
});
// 로툰다 위 벽(B+5.5 ~ B+16.5): 사암 벽 → 코니스 → 그리자유 프리즈 → 몰딩 → 판넬·메달리온
const ROT_Y0 = 5.5, ROT_Y1 = 16.5;
const rotWallTex = (W2) => tex(W2, W2 / 4, (x, w, h) => {
  const r = rng(33), Y = (m) => h * (1 - (m - ROT_Y0) / (ROT_Y1 - ROT_Y0));
  x.fillStyle = '#e4d8bf'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 7; j++) { const y = Y(ROT_Y0 + j * 0.5); x.fillStyle = 'rgba(120,100,70,.25)'; x.fillRect(0, y, w, 1.5); }
  for (let i = 0; i < 100; i++) { const xx = i * w / 100; x.fillStyle = 'rgba(120,100,70,.18)'; x.fillRect(xx, Y(9.0), 1.5, Y(ROT_Y0) - Y(9.0)); }
  const band = (m0, m1, top, bot) => { const g = x.createLinearGradient(0, Y(m1), 0, Y(m0)); g.addColorStop(0, top); g.addColorStop(1, bot); x.fillStyle = g; x.fillRect(0, Y(m1), w, Y(m0) - Y(m1)); };
  band(9.0, 9.6, '#fbf6ea', '#b9a98a'); band(9.6, 11.6, '#c3b394', '#a99a7c'); band(11.6, 12.2, '#f6efe0', '#a39376');
  // 프리즈: 갈색 단색조 인물 행렬(사람·말·깃발)
  const fy0 = Y(11.5), fy1 = Y(9.7), fh = fy1 - fy0;
  for (let i = 0; i < 230; i++) {
    const cx = (i + r() * 0.6) * (w / 230), s = fh * (0.72 + r() * 0.2), kind = r();
    const sh = (dx, dy, col, f) => { x.fillStyle = col; x.save(); x.translate(cx + dx, fy1 + dy); f(); x.restore(); };
    for (const [dx, col] of [[1.5, 'rgba(70,58,40,.55)'], [0, '#e6dcc6']]) sh(dx, 0, col, () => {
      if (kind < 0.12) { x.beginPath(); x.ellipse(0, -s * 0.48, s * 0.42, s * 0.18, 0, 0, 7); x.fill(); x.fillRect(-s * 0.36, -s * 0.48, s * 0.06, s * 0.48); x.fillRect(s * 0.28, -s * 0.48, s * 0.06, s * 0.48); x.beginPath(); x.ellipse(s * 0.42, -s * 0.72, s * 0.1, s * 0.16, 0.5, 0, 7); x.fill(); }
      else { x.beginPath(); x.moveTo(-s * 0.12, 0); x.lineTo(-s * 0.08, -s * 0.62); x.lineTo(s * 0.08, -s * 0.62); x.lineTo(s * 0.14, 0); x.closePath(); x.fill(); x.beginPath(); x.arc(0, -s * 0.72, s * 0.08, 0, 7); x.fill(); x.fillRect(-s * 0.2, -s * 0.58, s * 0.4, s * 0.05);
        if (kind > 0.85) { x.fillRect(s * 0.15, -s * 0.98, s * 0.025, s * 0.98); x.fillRect(s * 0.17, -s * 0.98, s * 0.2, s * 0.13); } }
    });
  }
  // 판넬·메달리온
  const py0 = Y(15.9), py1 = Y(12.5);
  for (let i = 0; i < 24; i++) { const x0 = (i + 0.12) * w / 24, ww = w / 24 * 0.76;
    x.fillStyle = '#d9cbac'; x.fillRect(x0, py0, ww, py1 - py0); x.fillStyle = '#efe4cd'; x.fillRect(x0 + 6, py0 + 6, ww - 12, py1 - py0 - 12);
    if (i % 2) { x.fillStyle = '#c4b08a'; x.beginPath(); x.ellipse(x0 + ww / 2, (py0 + py1) / 2, ww * 0.22, (py1 - py0) * 0.3, 0, 0, 7); x.fill(); x.fillStyle = '#e8dcc2'; x.beginPath(); x.ellipse(x0 + ww / 2, (py0 + py1) / 2, ww * 0.17, (py1 - py0) * 0.24, 0, 0, 7); x.fill(); }
    else { x.strokeStyle = '#b8a37e'; x.lineWidth = 3; x.beginPath(); x.moveTo(x0 + ww * 0.2, py1 - 14); x.quadraticCurveTo(x0 + ww / 2, py0 + 10, x0 + ww * 0.8, py1 - 14); x.stroke(); } }
  band(15.95, 16.5, '#fbf6ea', '#a89878');
});
const winBandTex = () => tex(512, 256, (x, w, h) => { // 창 3칸(반복 12번 = 36칸)
  x.fillStyle = '#d8ccb2'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) { const x0 = i * w / 3 + 26, ww = w / 3 - 52;
    const g = x.createLinearGradient(0, 30, 0, h - 20); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#e8eef4'); x.fillStyle = g;
    x.beginPath(); x.moveTo(x0, h - 20); x.lineTo(x0, 30 + ww / 2); x.arc(x0 + ww / 2, 30 + ww / 2, ww / 2, Math.PI, 0); x.lineTo(x0 + ww, h - 20); x.closePath(); x.fill();
    x.strokeStyle = '#8f8573'; x.lineWidth = 3; x.stroke(); x.beginPath(); x.moveTo(x0 + ww / 2, 30); x.lineTo(x0 + ww / 2, h - 20); for (const yy of [90, 140, 190]) { x.moveTo(x0, yy); x.lineTo(x0 + ww, yy); } x.stroke();
    x.fillStyle = '#efe6d1'; x.fillRect(i * w / 3 - 8, 0, 16, h); x.fillStyle = '#b5a785'; x.fillRect(i * w / 3 + 6, 0, 3, h); }
  x.fillStyle = '#efe6d1'; x.fillRect(0, h - 16, w, 16); x.fillRect(0, 0, w, 12);
});
// 돔 안 격자(BackSide 반구: thetaStart TH0 ~ π/2, uv.y 1 = 위)
const TH0 = 0.22;
const cofferTex = () => tex(2048, 1024, (x, w, h) => {
  x.fillStyle = '#efe5cf'; x.fillRect(0, 0, w, h);
  const V = (th) => h * ((th - TH0) / (Math.PI / 2 - TH0)); // 캔버스 y(위 = 0)
  let th = Math.PI / 2 - 0.03; const N = 32, rows = [];
  while (th > 0.5) { const d = (2 * Math.PI * Math.sin(th) / N) * 0.92; rows.push([th - d, th]); th -= d * 1.08; }
  for (const [a, b] of rows) { const y0 = V(a), y1 = V(b), hh = y1 - y0;
    for (let i = 0; i < N; i++) { const x0 = i * w / N, ww = w / N;
      for (let k = 0; k < 4; k++) { const ins = k * Math.min(ww, hh) * 0.09; x.fillStyle = ['#d8c9a8', '#e9dcc0', '#cdbb96', '#f4ecdb'][k]; x.fillRect(x0 + 3 + ins, y0 + ins, ww - 6 - ins * 2, hh - ins * 2); }
      x.fillStyle = '#c9a14a'; x.beginPath(); x.arc(x0 + ww / 2, y0 + hh / 2, Math.min(ww, hh) * 0.13, 0, 7); x.fill();
      x.fillStyle = '#f7e3a3'; x.beginPath(); x.arc(x0 + ww / 2 - 2, y0 + hh / 2 - 2, Math.min(ww, hh) * 0.06, 0, 7); x.fill(); }
    x.fillStyle = '#c9a14a'; x.fillRect(0, y1 - 2, w, 3); }
  x.fillStyle = '#e1d2b1'; x.fillRect(0, 0, w, V(rows[rows.length - 1][0]) - 4);
  x.fillStyle = '#c9a14a'; x.fillRect(0, 10, w, 6);
});
const canopyTex = () => tex(1024, 1024, (x, w) => { // 꼭대기 천장화: 황금빛 하늘 + 구름 + 둘레 인물
  const c = w / 2, r = rng(17), g = x.createRadialGradient(c, c, 0, c, c, c); g.addColorStop(0, '#fff3c8'); g.addColorStop(0.35, '#f2c873'); g.addColorStop(0.7, '#9fb9d4'); g.addColorStop(1, '#6f8fb4');
  x.fillStyle = g; x.beginPath(); x.arc(c, c, c, 0, 7); x.fill();
  for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = c * (0.45 + r() * 0.4); x.fillStyle = `rgba(255,255,255,${0.25 + r() * 0.35})`; x.beginPath(); x.ellipse(c + Math.cos(a) * d, c + Math.sin(a) * d, 30 + r() * 50, 18 + r() * 24, a, 0, 7); x.fill(); }
  for (let i = 0; i < 36; i++) { const a = i / 36 * 6.28, d = c * 0.68; x.save(); x.translate(c + Math.cos(a) * d, c + Math.sin(a) * d); x.rotate(a + Math.PI / 2);
    x.fillStyle = ['#a8322c', '#2e4f8c', '#e8d8a8', '#5d7d3a', '#efe4cc'][i % 5]; x.beginPath(); x.ellipse(0, 10, 16, 34, 0, 0, 7); x.fill(); x.fillStyle = '#e2b48f'; x.beginPath(); x.arc(0, -30, 10, 0, 7); x.fill(); x.restore(); }
  x.fillStyle = '#fff8e0'; x.beginPath(); x.arc(c, c, c * 0.12, 0, 7); x.fill();
  x.strokeStyle = '#c9a14a'; x.lineWidth = 18; x.beginPath(); x.arc(c, c, c - 9, 0, 7); x.stroke();
});
const PAL = [['#7a8fa8', '#d6c7a3'], ['#8a6e4e', '#c9b48f'], ['#5f7c95', '#e0cfa8'], ['#6d5a48', '#bfa47e']];
const paintTex = (seed) => tex(512, 360, (x, w, h) => { // 역사화: 하늘·땅·인물 무리·깃발·기둥
  const r = rng(seed * 97 + 13), [sky, gr] = PAL[seed % 4];
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky); g.addColorStop(0.55, '#e9dcc0'); g.addColorStop(0.56, gr); g.addColorStop(1, '#4b3a2a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 10; i++) { x.fillStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.ellipse(r() * w, r() * h * 0.4, 40 + r() * 60, 12 + r() * 10, 0, 0, 7); x.fill(); }
  if (seed % 2) { x.fillStyle = '#d9ccb0'; for (let i = 0; i < 5; i++) x.fillRect(30 + i * 30, 60, 14, h * 0.5); x.fillRect(20, 50, 170, 14); }
  for (let i = 0; i < 38; i++) { const cx = 20 + r() * (w - 40), cy = h * (0.62 + r() * 0.3), s = 34 + (cy - h * 0.6) * 0.5;
    x.fillStyle = ['#1f1d22', '#7a1f1f', '#2a3b5e', '#e9e2cf', '#3e5a34', '#5b4126'][Math.floor(r() * 6)];
    x.beginPath(); x.moveTo(cx - s * 0.18, cy); x.lineTo(cx - s * 0.14, cy - s * 0.7); x.lineTo(cx + s * 0.14, cy - s * 0.7); x.lineTo(cx + s * 0.18, cy); x.closePath(); x.fill();
    x.fillStyle = '#d8b597'; x.beginPath(); x.arc(cx, cy - s * 0.8, s * 0.1, 0, 7); x.fill(); }
  x.fillStyle = '#3a2c1e'; x.fillRect(w * 0.7, h * 0.18, 3, h * 0.5); for (let i = 0; i < 7; i++) { x.fillStyle = i % 2 ? '#f4f1ea' : '#b8322c'; x.fillRect(w * 0.7 + 3, h * 0.18 + i * 8, 70, 8); } x.fillStyle = '#16326b'; x.fillRect(w * 0.7 + 3, h * 0.18, 30, 32);
  const v = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(30,20,10,.55)'); x.fillStyle = v; x.fillRect(0, 0, w, h);
});
const portraitTex = (seed) => tex(256, 320, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, ['#3a3226', '#2d3440', '#3d2a2a', '#2f3a2e'][seed % 4]); g.addColorStop(1, '#14110e'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1c1a18'; x.beginPath(); x.ellipse(w / 2, h * 0.95, 100, 120, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#d6b496'; x.beginPath(); x.ellipse(w / 2, h * 0.42, 44, 56, 0, 0, 7); x.fill();
  x.fillStyle = ['#ece9e1', '#5a4030', '#8a8580', '#2b211b'][seed % 4]; x.beginPath(); x.ellipse(w / 2, h * 0.32, 48, 32, 0, Math.PI, 0); x.fill();
  x.fillStyle = '#f4f1ea'; x.beginPath(); x.moveTo(w / 2 - 22, h * 0.6); x.lineTo(w / 2 + 22, h * 0.6); x.lineTo(w / 2, h * 0.76); x.closePath(); x.fill();
});
const tympTex = () => tex(1024, 200, (x, w, h) => { // 박공 부조: 가운데 독수리 + 양옆 기대 누운 인물
  x.fillStyle = '#ebe6dc'; x.fillRect(0, 0, w, h);
  const fig = (cx, s, dir, lie) => { for (const [d, col] of [[3, '#c9c2b4'], [0, '#fbfaf6']]) { x.fillStyle = col; x.save(); x.translate(cx + d, h - 8 + d * 0.5); x.scale(dir, 1);
    if (lie) { x.beginPath(); x.ellipse(0, -s * 0.18, s * 0.6, s * 0.17, -0.12, 0, 7); x.fill(); x.beginPath(); x.arc(s * 0.5, -s * 0.46, s * 0.12, 0, 7); x.fill(); x.fillRect(s * 0.3, -s * 0.42, s * 0.1, s * 0.3); }
    else { x.beginPath(); x.moveTo(-s * 0.16, 0); x.lineTo(-s * 0.1, -s * 0.72); x.lineTo(s * 0.1, -s * 0.72); x.lineTo(s * 0.17, 0); x.closePath(); x.fill(); x.beginPath(); x.arc(0, -s * 0.84, s * 0.11, 0, 7); x.fill(); x.fillRect(s * 0.06, -s * 0.7, s * 0.3, s * 0.06); }
    x.restore(); } };
  // 경사 안쪽에 맞춰 크기가 줄어듦
  for (let i = 1; i <= 6; i++) for (const s of [-1, 1]) { const cx = w / 2 + s * (60 + i * 62), k = 1 - (i * 62 + 60) / (w / 2); fig(cx, h * 1.05 * Math.max(0.25, k), s, i >= 5); }
  for (const [d, col] of [[3, '#c9c2b4'], [0, '#fbfaf6']]) { x.fillStyle = col; x.save(); x.translate(w / 2 + d, h - 30 + d);
    x.beginPath(); x.moveTo(0, -60); x.quadraticCurveTo(-70, -110, -130, -40); x.quadraticCurveTo(-60, -50, -10, -20); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(0, -60); x.quadraticCurveTo(70, -110, 130, -40); x.quadraticCurveTo(60, -50, 10, -20); x.closePath(); x.fill();
    x.beginPath(); x.ellipse(0, -40, 18, 34, 0, 0, 7); x.fill(); x.beginPath(); x.arc(0, -80, 12, 0, 7); x.fill(); x.fillRect(-30, -10, 60, 18); x.restore(); }
});
const domeTex = () => tex(1024, 1024, (x, w, h) => { // 바깥 돔: 금박(가로 금박 장 줄눈 + 결 + 띠 둘)
  x.fillStyle = '#e9bb4a'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const t = Math.random(); x.fillStyle = `rgba(${t < 0.5 ? '255,236,170' : '150,100,20'},${0.04 + Math.random() * 0.08})`; x.fillRect(i * 16, j * 16, 16, 16); }
  x.strokeStyle = 'rgba(140,95,20,.25)'; x.lineWidth = 1; for (let j = 0; j <= 64; j++) { x.beginPath(); x.moveTo(0, j * 16); x.lineTo(w, j * 16); x.stroke(); }
  const Y = (v) => h * (1 - v);
  for (const v of [0.04, 0.5]) { x.fillStyle = '#b8862a'; x.fillRect(0, Y(v) - 6, w, 12); x.fillStyle = '#ffe9a6'; x.fillRect(0, Y(v) - 8, w, 3); }
});
const ceilTex = () => tex(256, 256, (x, w, h) => { // 평천장 격자(2m 칸)
  x.fillStyle = '#f6f1e4'; x.fillRect(0, 0, w, h);
  for (let k = 0; k < 4; k++) { const ins = 16 + k * 14; x.fillStyle = ['#ded3bb', '#efe7d4', '#d2c4a6', '#faf6ec'][k]; x.fillRect(ins, ins, w - ins * 2, h - ins * 2); }
  x.fillStyle = '#c9a14a'; x.beginPath(); x.arc(w / 2, h / 2, 22, 0, 7); x.fill(); x.fillStyle = '#f3dc9a'; x.beginPath(); x.arc(w / 2 - 3, h / 2 - 3, 9, 0, 7); x.fill();
  x.fillStyle = '#c9a14a'; x.fillRect(0, 0, w, 4); x.fillRect(0, 0, 4, h);
}, [1, 1]);
const rugTex = () => tex(512, 768, (x, w, h) => { // 갤러리 카펫: 진홍 바탕·남색 테두리·금 메달리온
  x.fillStyle = '#7d1d22'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d2d54'; x.fillRect(0, 0, w, 40); x.fillRect(0, h - 40, w, 40); x.fillRect(0, 0, 40, h); x.fillRect(w - 40, 0, 40, h);
  x.strokeStyle = '#c9a14a'; x.lineWidth = 6; x.strokeRect(46, 46, w - 92, h - 92); x.strokeRect(20, 20, w - 40, h - 40);
  x.fillStyle = '#c9a14a'; x.beginPath(); x.ellipse(w / 2, h / 2, 120, 180, 0, 0, 7); x.fill(); x.fillStyle = '#1d2d54'; x.beginPath(); x.ellipse(w / 2, h / 2, 100, 158, 0, 0, 7); x.fill();
  x.fillStyle = '#e9d9a8'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; x.beginPath(); x.arc(w / 2 + Math.cos(a) * 60, h / 2 + Math.sin(a) * 100, 10, 0, 7); x.fill(); }
  x.fillStyle = '#a83a32'; for (let i = 0; i < 20; i++) { x.beginPath(); x.arc(70 + (i % 2) * (w - 140), 80 + Math.floor(i / 2) * 64, 12, 0, 7); x.fill(); }
});
const sealTex = () => tex(1024, 768, (x, w, h) => {
  x.fillStyle = '#16326b'; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2 - 2, h / 2 - 2, 0, 0, 7); x.fill();
  x.strokeStyle = '#d8b25a'; x.lineWidth = 10; x.beginPath(); x.ellipse(w / 2, h / 2, w / 2 - 40, h / 2 - 40, 0, 0, 7); x.stroke();
  for (let i = 0; i < 50; i++) { const a = (i / 50) * Math.PI * 2; x.fillStyle = '#e8d6a0'; x.beginPath(); x.arc(w / 2 + Math.cos(a) * (w / 2 - 80), h / 2 + Math.sin(a) * (h / 2 - 80), 9, 0, 7); x.fill(); }
  x.fillStyle = '#e9d9a8'; x.beginPath(); x.arc(w / 2, h / 2, 150, 0, 7); x.fill();
  x.fillStyle = '#8a5a24'; x.beginPath(); x.moveTo(w / 2, h / 2 - 95); x.lineTo(w / 2 + 120, h / 2 - 20); x.lineTo(w / 2 + 40, h / 2 - 5); x.lineTo(w / 2 + 60, h / 2 + 90); x.lineTo(w / 2, h / 2 + 50); x.lineTo(w / 2 - 60, h / 2 + 90); x.lineTo(w / 2 - 40, h / 2 - 5); x.lineTo(w / 2 - 120, h / 2 - 20); x.closePath(); x.fill();
  x.fillStyle = '#b8322c'; x.fillRect(w / 2 - 22, h / 2 - 10, 44, 56); x.fillStyle = '#fff'; for (let k = 0; k < 3; k++) x.fillRect(w / 2 - 22 + 6 + k * 14, h / 2 - 10, 6, 56);
  x.fillStyle = '#16326b'; x.fillRect(w / 2 - 22, h / 2 - 10, 44, 16);
});
const bronzeDoorTex = () => tex(256, 512, (x, w, h) => { // 청동 문(부조 판 8칸)
  x.fillStyle = '#5b4528'; x.fillRect(0, 0, w, h);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const x0 = 18 + i * 118, y0 = 20 + j * 120; x.fillStyle = '#3e2f1b'; x.fillRect(x0, y0, 102, 104); x.fillStyle = '#7d6237'; x.fillRect(x0 + 6, y0 + 6, 90, 92);
    x.fillStyle = '#9a7a44'; x.beginPath(); x.arc(x0 + 51, y0 + 40, 12, 0, 7); x.fill(); x.fillRect(x0 + 40, y0 + 52, 22, 36); }
});
const flagTex = () => tex(256, 160, (x, w, h) => { for (let i = 0; i < 13; i++) { x.fillStyle = i % 2 ? '#f4f1ea' : '#b8322c'; x.fillRect(0, i * h / 13, w, h / 13 + 1); } x.fillStyle = '#1c3165'; x.fillRect(0, 0, w * 0.42, h * 7 / 13); x.fillStyle = '#fff'; for (let i = 0; i < 30; i++) x.fillRect(8 + (i % 6) * 17, 6 + Math.floor(i / 6) * 16, 5, 5); });

// 메시 UV 를 건물 local m 단위로(면 방향에 따라): 이음새 없이 이어지는 바닥·벽
export function fit(o, s = 1) {
  o.updateMatrix(); const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  const v = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(o.matrix);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); nn.fromBufferAttribute(n, i).applyMatrix3(nm);
    const ax = Math.abs(nn.x), ay = Math.abs(nn.y), az = Math.abs(nn.z);
    if (ay >= ax && ay >= az) uv.setXY(i, v.x / s, -v.z / s); else if (ax >= az) uv.setXY(i, v.z / s, v.y / s); else uv.setXY(i, v.x / s, v.y / s);
  }
  uv.needsUpdate = true; return o;
}
export const lathe = (p, pts, m, x, y, z, seg = 16) => { const o = mk(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg), m); o.position.set(x, y, z); p.add(o); return o; };
export const ext = (p, shape, depth, m, x, y, z) => { const o = mk(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 12 }), m); o.position.set(x, y, z); p.add(o); return o; };
const triShape = (hw, hh) => { const s = new THREE.Shape(); s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(0, hh); s.closePath(); return s; };

// ── 부품 ──
// 코린트 기둥: 받침 → (홈) 기둥 몸 → 종 모양 주두 + 아칸서스 잎 두 줄 + 소용돌이 + 정판. H = 받침 아래 ~ 정판 위
const LEAF = (() => { const g = new THREE.SphereGeometry(1, 6, 5, 0, Math.PI, 0, Math.PI * 0.62); g.scale(0.5, 1, 0.42); g.translate(0, -0.1, 0); return g; })();
export function column(p, x, y0, z, H, r, shaftM, capM, o = {}) {
  const bh = 0.55 * r, ch = (o.simple ? 1.5 : 2.3) * r, sh = H - bh - ch;
  if (!o.noPlinth) box(p, 2.7 * r, 0.3 * r, 2.7 * r, capM, x, y0 + 0.15 * r, z);
  lathe(p, [[0, 0.3 * r], [1.3 * r, 0.3 * r], [1.3 * r, 0.36 * r], [1.18 * r, 0.42 * r], [1.08 * r, 0.47 * r], [1.12 * r, 0.51 * r], [1.0 * r, bh]], capM, x, y0, z, 18);
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.86 * r, r, sh, o.seg || 20, 1, true), shaftM); s.position.set(x, y0 + bh + sh / 2, z); s.castShadow = true; s.receiveShadow = true; p.add(s);
  const y1 = y0 + bh + sh;
  const topM = o.gold || capM;
  lathe(p, [[0, 0], [0.9 * r, 0], [0.94 * r, 0.06 * r], [0.9 * r, 0.12 * r], [0.92 * r, 0.5 * ch], [1.12 * r, 0.86 * ch], [0, 0.86 * ch]], capM, x, y1, z, 16);
  if (!o.simple) {
    for (let t = 0; t < 2; t++) for (let i = 0; i < 8; i++) {
      const a = (i + t * 0.5) / 8 * Math.PI * 2, rr = 0.92 * r, lf = new THREE.Mesh(LEAF, topM);
      lf.position.set(x + Math.sin(a) * rr, y1 + (t ? 0.62 : 0.34) * ch, z + Math.cos(a) * rr); lf.rotation.set(0, a, 0); lf.rotateX(-0.38); lf.scale.set(0.55 * r, (t ? 0.42 : 0.36) * ch, 0.5 * r); p.add(lf);
    }
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, v = new THREE.Mesh(new THREE.TorusGeometry(0.16 * r, 0.07 * r, 6, 10), topM); v.position.set(x + Math.sin(a) * 1.15 * r, y1 + 0.78 * ch, z + Math.cos(a) * 1.15 * r); v.rotation.y = a + Math.PI / 2; p.add(v); }
  }
  box(p, 2.55 * r, 0.16 * ch, 2.55 * r, capM, x, y0 + H - 0.08 * ch, z);
}
// 붙은 기둥(벽에 반쯤 묻힌 기둥): 앞 반쪽만
export function pilaster(p, x, y0, z, H, w, m, capM) {
  box(p, w + 0.16, 0.4, 0.3, capM, x, y0 + 0.2, z + 0.1); box(p, w, H - 0.95, 0.18, m, x, y0 + 0.4 + (H - 0.95) / 2, z + 0.09);
  box(p, w + 0.14, 0.4, 0.26, capM, x, y0 + H - 0.35, z + 0.12); box(p, w + 0.3, 0.15, 0.34, capM, x, y0 + H - 0.075, z + 0.16);
}
// 난간: 직선 a→b, 위 높이 y. 동자는 한 줄을 한 메시로 합침
const BALU = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.06], [0.06, 0.12], [0.1, 0.3], [0.05, 0.5], [0.06, 0.56], [0.09, 0.6], [0, 0.6]].map(([a, b]) => new THREE.Vector2(a, b)), 7);
export function balustrade(p, ax, az, bx, bz, y, m, posts = 3.2) {
  const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
  const rail = (h, yy, t) => { const o = box(p, t, h, L, m, cx, yy, cz); o.rotation.y = ry; };
  rail(0.14, y + 0.07, 0.36); rail(0.14, y + 0.86, 0.4);
  const n = Math.floor(L / 0.3), list = [];
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const gg = BALU.clone(); gg.translate(ax + (bx - ax) * t, y + 0.14, az + (bz - az) * t); list.push(gg); }
  const mm = mk(mergeGeometries(list, false), m); p.add(mm);
  const np = Math.max(1, Math.round(L / posts)); for (let i = 0; i <= np; i++) { const t = i / np, o = box(p, 0.42, 1.0, 0.42, m, ax + (bx - ax) * t, y + 0.5, az + (bz - az) * t); o.rotation.y = ry; }
}
// 창(앞면이 +z): 유리 + 6×6 살 + 테두리 + 창턱 + 모자(tri 삼각 페디먼트·seg 둥근·flat 코니스)
function windowUnit(p, x, y, z, w, h, cap, T) {
  const g = new THREE.Group(); g.position.set(x, y, z); p.add(g);
  box(g, w, h, 0.06, T.glass, 0, 0, -0.06);
  for (const k of [-1, 0, 1]) box(g, 0.045, h, 0.05, T.trim, k * w / 3, 0, -0.01);
  for (const k of [-2, -1, 0, 1, 2]) box(g, w, 0.045, 0.05, T.trim, 0, k * h / 6, -0.01);
  for (const s of [-1, 1]) box(g, 0.2, h + 0.2, 0.14, T.trim, s * (w / 2 + 0.1), 0, 0.02);
  box(g, w + 0.6, 0.18, 0.14, T.trim, 0, h / 2 + 0.09, 0.02); box(g, w + 0.5, 0.12, 0.32, T.trim, 0, -h / 2 - 0.08, 0.1);
  for (const s of [-1, 1]) box(g, 0.14, 0.3, 0.22, T.trim, s * (w / 2 + 0.12), -h / 2 - 0.28, 0.08);
  if (cap === 'tri') { ext(g, triShape(w / 2 + 0.45, 0.55), 0.3, T.trim, 0, h / 2 + 0.36, -0.08); box(g, w + 0.9, 0.1, 0.34, T.trim, 0, h / 2 + 0.31, 0.05); }
  else if (cap === 'seg') { const s = new THREE.Shape(); s.moveTo(-(w / 2 + 0.4), 0); s.lineTo(w / 2 + 0.4, 0); s.absarc(0, -1.6, Math.hypot(w / 2 + 0.4, 1.6), Math.atan2(1.6, w / 2 + 0.4), Math.PI - Math.atan2(1.6, w / 2 + 0.4), false); s.closePath(); ext(g, s, 0.3, T.trim, 0, h / 2 + 0.36, -0.08); box(g, w + 0.85, 0.1, 0.34, T.trim, 0, h / 2 + 0.31, 0.05); }
  else { box(g, w + 0.8, 0.16, 0.36, T.trim, 0, h / 2 + 0.4, 0.06); for (const s of [-1, 1]) box(g, 0.14, 0.3, 0.26, T.trim, s * (w / 2 + 0.2), h / 2 + 0.2, 0.06); }
  return g;
}
// 처마(아키트레이브·프리즈·코니스 + 치형·모딜리온): 앞면 z, 너비 x0..x1, 위 y
export function entab(p, x0, x1, z, y, T, deep = 0.5) {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  box(p, w, 0.55, deep, T.trim, cx, y - 1.45, z - deep / 2 + 0.05); box(p, w + 0.06, 0.08, deep + 0.06, T.trim, cx, y - 1.15, z - deep / 2 + 0.08);
  box(p, w, 0.6, deep - 0.06, T.trim, cx, y - 0.8, z - deep / 2 + 0.02);
  box(p, w + 0.5, 0.12, deep + 0.32, T.trim, cx, y - 0.44, z - deep / 2 + 0.2);
  const dent = []; for (let xx = x0 + 0.1; xx <= x1 - 0.05; xx += 0.22) { const gg = boxGeo(0.12, 0.14, 0.12); gg.translate(xx, y - 0.31, z + 0.18); dent.push(gg); }
  for (let xx = x0 + 0.3; xx <= x1 - 0.2; xx += 0.8) { const gg = boxGeo(0.16, 0.12, 0.42); gg.translate(xx, y - 0.18, z + 0.32); dent.push(gg); }
  p.add(mk(mergeGeometries(dent, false), T.trim));
  box(p, w + 0.9, 0.22, deep + 0.75, T.trim, cx, y - 0.11, z - deep / 2 + 0.42);
}
// 동상(받침 + 옷 입은 인물). kind 0 두루마리·1 손 듦·2 책·3 지팡이
function statue(p, x, y, z, ry, kind, m, pedM, gold) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  box(g, 1.1, 0.22, 1.1, pedM, 0, 0.11, 0); box(g, 0.86, 1.0, 0.86, pedM, 0, 0.72, 0); box(g, 1.04, 0.18, 1.04, pedM, 0, 1.31, 0);
  if (gold) box(g, 0.46, 0.16, 0.02, gold, 0, 0.8, 0.44);
  const fy = 1.4;
  lathe(g, [[0, 0], [0.4, 0], [0.38, 0.12], [0.3, 0.6], [0.25, 0.95], [0.28, 1.3], [0.24, 1.48], [0.1, 1.56], [0, 1.58]], m, 0, fy, 0, 14);
  const cape = box(g, 0.5, 1.25, 0.16, m, 0, fy + 0.78, -0.2); cape.rotation.x = 0.06;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), m); head.position.set(0, fy + 1.73, 0.02); g.add(head); head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.142, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), m); hair.position.set(0, fy + 1.75, -0.01); g.add(hair);
  const arm = (side, ax, az, len) => { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, len, 8), m); a.position.set(side * 0.27, fy + 1.4, 0); a.rotation.set(ax, 0, az); a.translateY(-len / 2); g.add(a); return a; };
  arm(-1, 0, 0.12, 0.62);
  if (kind === 1) arm(1, 0, -2.6, 0.66);
  else if (kind === 3) { arm(1, -0.5, -0.25, 0.55); cyl(g, 0.025, 0.025, 1.9, m, 0.4, fy + 0.95, 0.22, 6); }
  else { arm(1, -1.1, -0.15, 0.5); box(g, kind ? 0.24 : 0.07, kind ? 0.3 : 0.32, kind ? 0.06 : 0.07, m, 0.3, fy + 1.12, 0.36); }
  return g;
}
// 크리스털 샹들리에(층 둘 + 팔 + 초 + 크리스털 방울). 초 자리는 glows 로
export function chandelier(p, x, top, z, s, T, glows) {
  const cy = top - 1.9 * s;
  cyl(p, 0.025 * s, 0.025 * s, top - cy - 0.9 * s, T.gold, x, (top + cy + 0.9 * s) / 2, z, 6);
  lathe(p, [[0, -0.55], [0.12, -0.5], [0.2, -0.3], [0.1, 0], [0.16, 0.3], [0.08, 0.55], [0.05, 0.9], [0, 0.9]].map(([a, b]) => [a * s, b * s]), T.gold, x, cy, z, 12);
  const drops = [];
  for (const [rr, yy, n] of [[0.95, 0, 12], [0.55, 0.55, 8]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr * s, 0.03 * s, 6, 32), T.gold); ring.rotation.x = Math.PI / 2; ring.position.set(x, cy + yy * s, z); p.add(ring);
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * rr * s, pz = z + Math.sin(a) * rr * s;
      cyl(p, 0.05 * s, 0.035 * s, 0.06 * s, T.gold, px, cy + yy * s + 0.04 * s, pz, 8); cyl(p, 0.022 * s, 0.022 * s, 0.16 * s, T.candle, px, cy + yy * s + 0.15 * s, pz, 6);
      glows.push({ x: px, y: cy + yy * s + 0.27 * s, z: pz });
      for (let k = 0; k < 3; k++) { const gg = new THREE.OctahedronGeometry(0.035 * s, 0); gg.scale(1, 1.8, 1); gg.translate(px + Math.cos(a + 0.26) * 0.05 * s, cy + yy * s - (0.1 + k * 0.1) * s, pz + Math.sin(a + 0.26) * 0.05 * s); drops.push(gg); }
      const b = i / n * Math.PI * 2 + Math.PI / n; for (let k = 0; k < 5; k++) { const t = (k + 1) / 6, sag = Math.sin(t * Math.PI) * 0.16; const gg = new THREE.OctahedronGeometry(0.022 * s, 0); gg.translate(x + Math.cos(b) * rr * s * (0.6 + 0.4 * t), cy + yy * s - 0.12 * s - sag * s, z + Math.sin(b) * rr * s * (0.6 + 0.4 * t)); drops.push(gg); }
    }
  }
  for (let k = 0; k < 14; k++) { const t = k / 13, gg = new THREE.OctahedronGeometry(0.05 * s * (1 - t * 0.4), 0); gg.scale(1, 1.6, 1); gg.translate(x, cy - 0.6 * s - t * 0.55 * s, z); drops.push(gg); }
  p.add(new THREE.Mesh(mergeGeometries(drops, false), T.crystal));
}
// 빨간 벨벳 휘장(기둥 사이 늘어진 스웨그 + 양쪽 꼬리 + 금 술). 가운데 (x,z) 에서 앞면이 +z 쪽으로 돌린 local
function swag(p, x, y, z, ry, w, T) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  const geo = new THREE.PlaneGeometry(w, 1, 28, 8), pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const u = pa.getX(i) / w + 0.5, v = 0.5 - pa.getY(i), drop = 0.28 + 0.7 * Math.sin(Math.PI * u);
    pa.setXYZ(i, (u - 0.5) * w * (1 - 0.06 * v), -v * drop, (0.05 * Math.sin(u * Math.PI * 9)) * (0.3 + v) + 0.22 * Math.sin(Math.PI * u) * v); }
  geo.computeVertexNormals(); const sw = new THREE.Mesh(geo, T.velvet); g.add(sw);
  const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(new THREE.Vector3((u - 0.5) * w * 0.94, -(0.28 + 0.7 * Math.sin(Math.PI * u)) - 0.02, 0.22 * Math.sin(Math.PI * u) + 0.03)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.03, 5), T.gold));
  const fr = []; for (let i = 1; i < 20; i++) { const q = pts[i], gg = new THREE.CylinderGeometry(0.012, 0.02, 0.12, 4); gg.translate(q.x, q.y - 0.07, q.z); fr.push(gg); } g.add(new THREE.Mesh(mergeGeometries(fr, false), T.gold));
  for (const s of [-1, 1]) { const tg = new THREE.PlaneGeometry(0.42, 2.0, 6, 6), ta = tg.attributes.position;
    for (let i = 0; i < ta.count; i++) { const yy = ta.getY(i), xx = ta.getX(i); ta.setXYZ(i, xx * (1 - (0.5 - yy / 2) * 0.4), yy - 1.0, 0.05 * Math.sin(xx * 22) + 0.04); }
    tg.computeVertexNormals(); const t = new THREE.Mesh(tg, T.velvet); t.position.set(s * (w / 2 - 0.1), 0, 0); g.add(t);
    const tass = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 8), T.gold); tass.position.set(s * (w / 2 - 0.1), -2.1, 0.05); tass.rotation.x = Math.PI; g.add(tass); }
  box(g, w + 0.2, 0.1, 0.1, T.gold, 0, 0.02, 0.02);
}
// 액자(금 테 + 그림). 앞면 +z local
function framed(p, x, y, z, ry, w, h, map, T) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  box(g, w + 0.36, h + 0.36, 0.08, T.gold, 0, 0, 0); for (const s of [-1, 1]) { box(g, w + 0.36, 0.1, 0.14, T.gold, 0, s * (h / 2 + 0.13), 0.04); box(g, 0.1, h + 0.36, 0.14, T.gold, s * (w / 2 + 0.13), 0, 0.04); }
  plane(g, w, h, new THREE.MeshStandardMaterial({ map, roughness: 0.75 }), 0, 0, 0.05);
  return g;
}
// 문틀(앞면 +z): 기둥 둘 + 처마 + 삼각 박공
function doorFrame(p, x, y, z, ry, w, h, T) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  for (const s of [-1, 1]) { box(g, 0.42, h, 0.26, T.iWhite, s * (w / 2 + 0.21), h / 2, 0); box(g, 0.56, 0.3, 0.34, T.iWhite, s * (w / 2 + 0.21), 0.15, 0.02); }
  box(g, w + 1.2, 0.5, 0.36, T.iWhite, 0, h + 0.25, 0.03); box(g, w + 1.5, 0.12, 0.46, T.iWhite, 0, h + 0.56, 0.06);
  ext(g, triShape(w / 2 + 0.75, 0.8), 0.36, T.iWhite, 0, h + 0.62, -0.12);
  return g;
}

// ── 바깥 ──
function* exterior(g, T, R) {
  // 화강암 밑단(본관·날개 전체) + 현관 바닥 + 앞 계단 3단
  fit(box(g, 2 * W + 0.2, B, D + 0.2, T.base, 0, B / 2, -D / 2), 4);
  fit(box(g, 2 * PW, B, PD, T.base, 0, B / 2, PD / 2), 4);
  for (let i = 0; i < 3; i++) { fit(box(g, 21, 0.3 * (3 - i), 0.45, T.base, 0, 0.15 * (3 - i), PD + 0.225 + i * 0.45), 4); yield; } yield;
  for (const s of [-1, 1]) { fit(box(g, 0.7, B + 0.5, 1.6, T.base, s * 10.85, (B + 0.5) / 2, PD + 0.6), 4); lamp(g, s * 10.85, B + 0.5, PD + 0.6, T); yield; } yield;
  box(g, 2 * W + 0.4, 0.18, 0.3, T.trim, 0, B - 0.05, 0.08); // 밑단 위 몰딩
  // 벽: 앞(본관 문 자리 비움)·옆·뒤·지붕. 안은 비어 있음(실내는 interior)
  const wallB = (w, h, d, x, y, z) => fit(box(g, w, h, d, T.wall, x, y, z), 4);
  for (const s of [-1, 1]) { wallB(MW - 1.4, HM - B, 0.4, s * (1.4 + (MW - 1.4) / 2), B + (HM - B) / 2, -0.2); yield; } yield;
  wallB(2.8, HM - B - 5.0, 0.4, 0, B + 5.0 + (HM - B - 5.0) / 2, -0.2);
  for (const s of [-1, 1]) { wallB(W - MW, HW - B, 0.4, s * (MW + (W - MW) / 2), B + (HW - B) / 2, -0.2); wallB(0.4, HW - B, D, s * (W - 0.2), B + (HW - B) / 2, -D / 2); wallB(0.4, HM - HW, D, s * (MW - 0.2), HW + (HM - HW) / 2, -D / 2); yield; } yield;
  wallB(2 * W, HW - B, 0.4, 0, B + (HW - B) / 2, -D + 0.2); wallB(2 * MW, HM - HW, 0.4, 0, HW + (HM - HW) / 2, -D + 0.2);
  { const sh = new THREE.Shape(); sh.moveTo(-MW, 0); sh.lineTo(MW, 0); sh.lineTo(MW, D); sh.lineTo(-MW, D); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, -DZ, 9.6, 0, Math.PI * 2, true); sh.holes.push(hole);
    const rf = ext(g, sh, 0.3, T.roof, 0, HM - 0.3, 0); rf.rotation.x = -Math.PI / 2; } for (const s of [-1, 1]) { box(g, W - MW, 0.3, D, T.roof, s * (MW + (W - MW) / 2), HW - 0.15, -D / 2); yield; } yield;
  // 층 사이 띠·처마
  for (const s of [-1, 1]) { box(g, W - MW, 0.28, 0.2, T.trim, s * (MW + (W - MW) / 2), B + 5.55, 0.1); entab(g, s > 0 ? MW : -W - 0.1, s > 0 ? W + 0.1 : -MW, 0.25, HW, T); yield; } yield;
  for (const s of [-1, 1]) { entab(g, s > 0 ? PW + 0.1 : -MW - 0.15, s > 0 ? MW + 0.15 : -PW - 0.1, 0.3, HM, T); box(g, MW - PW, 0.28, 0.2, T.trim, s * (PW + (MW - PW) / 2), B + 6.05, 0.1); yield; } yield;
  // 지붕 난간: 날개 앞·옆, 본관 옆(현관 박공 뒤 지붕은 앞 처마 위)
  for (const s of [-1, 1]) { balustrade(g, s * (MW + 0.3), 0.15, s * (W - 0.1), 0.15, HW, T.trim); balustrade(g, s * (W - 0.1), 0.15, s * (W - 0.1), -D + 0.3, HW, T.trim);
    balustrade(g, s * (PW + 0.3), 0.2, s * (MW - 0.1), 0.2, HM, T.trim); balustrade(g, s * (MW - 0.1), 0.2, s * (MW - 0.1), -D + 0.3, HM, T.trim); yield; } yield;
  // 날개 앞면: 기둥 사이 5칸(가운데 4칸 붙은 기둥 + 박공), 창 두 층
  for (const s of [-1, 1]) {
    const x0 = s > 0 ? MW + 0.6 : -W + 0.6, bw = (W - MW - 1.2) / 5;
    for (let k = 0; k <= 5; k++) { const px = x0 + k * bw; if (k >= 1 && k <= 4) { fit(box(g, 1.3, B, 1.2, T.base, px, B / 2, 0.5), 4); box(g, 1.38, 0.14, 1.28, T.trim, px, B - 0.05, 0.5); column(g, px, B, 0.5, HW - B - 1.6, 0.42, T.flute, T.trim, { noPlinth: false, gold: T.goldE }); box(g, 0.5, HW - B - 1.6, 0.4, T.wall, px, B + (HW - B - 1.6) / 2, 0.15); } else pilaster(g, px, B, 0.0, HW - B - 1.6, 0.6, T.wall, T.trim); } yield;
    for (let k = 0; k < 5; k++) { const cx = x0 + (k + 0.5) * bw; windowUnit(g, cx, B + 3.0, 0.02, 1.45, 3.0, k % 2 ? 'seg' : 'tri', T); windowUnit(g, cx, B + 8.0, 0.02, 1.4, 2.6, 'flat', T); } yield;
    const pc = x0 + 2.5 * bw, ph = 4.1 * bw / 2;
    entab(g, pc - ph, pc + ph, 0.95, HW + 0.05, T, 1.1);
    ext(g, triShape(ph + 0.3, 2.2), 1.1, T.trim, pc, HW + 0.1, -0.15);
    tympanum(g, pc, ph - 0.5, 1.8, HW + 0.3, 0.97, T);
    for (let k = 1; k <= 4; k++) { const px = x0 + k * bw; R.push([px - 0.6, px + 0.6, -0.1, 1.1]); } yield;
    const ang = Math.atan2(2.2, ph + 0.3), rk = Math.hypot(2.2, ph + 0.3); for (const q of [-1, 1]) { const o = box(g, rk + 0.3, 0.24, 1.3, T.trim, pc + q * (ph + 0.3) / 2, HW + 0.1 + 1.1, 0.42); o.rotation.z = -q * ang; } yield;
    lathe(g, [[0, 0], [0.3, 0], [0.22, 0.1], [0.32, 0.35], [0.26, 0.62], [0.1, 0.72], [0.14, 0.82], [0, 1.0]], T.goldE, pc, HW + 2.3, 0.4, 12); // 박공 꼭대기 금 항아리
    for (const q of [-1, 1]) lathe(g, [[0, 0], [0.22, 0], [0.16, 0.08], [0.24, 0.26], [0.18, 0.46], [0.07, 0.54], [0, 0.72]], T.goldE, pc + q * (ph + 0.1), HW + 0.35, 0.4, 10); yield;
    box(g, 2 * ph, 0.05, 0.03, T.goldE, pc, HW - 0.42, 1.12); // 처마 금줄
    flag(g, s * (MW + (W - MW) / 2), HW, -D / 2, T);
  } yield;
  // 본관 앞 양끝(현관 밖) 창
  for (const s of [-1, 1]) { windowUnit(g, s * (PW + 1.4), B + 3.0, 0.02, 1.4, 3.0, 'tri', T); windowUnit(g, s * (PW + 1.4), B + 8.4, 0.02, 1.35, 2.8, 'flat', T); pilaster(g, s * (MW - 0.35), B, 0, HM - B - 1.6, 0.6, T.wall, T.trim); yield; } yield;
  yield* portico(g, T);
  yield* dome(g, T);
}
function tympanum(g, x, hw, rise, y, z, T) { // 박공 안 부조(삼각형 판, UV 는 삼각형 안 비율)
  const tp = new THREE.Mesh(new THREE.ShapeGeometry(triShape(hw, rise)), T.tymp); tp.position.set(x, y, z); g.add(tp);
  const uv = tp.geometry.attributes.uv, pa = tp.geometry.attributes.position; for (let i = 0; i < pa.count; i++) uv.setXY(i, pa.getX(i) / (2 * hw) + 0.5, pa.getY(i) / rise);
}
export function lamp(g, x, y, z, T) { // 계단 볼 벽 위 청동 등
  lathe(g, [[0, 0], [0.32, 0], [0.26, 0.12], [0.12, 0.3], [0.1, 1.4], [0.16, 1.5], [0, 1.5]], T.goldE, x, y, z, 12);
  box(g, 0.5, 0.06, 0.5, T.goldE, x, y + 1.53, z); box(g, 0.4, 0.6, 0.4, T.lampG, x, y + 1.86, z);
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, 0.04, 0.64, 0.04, T.bronze, x + a * 0.2, y + 1.86, z + b * 0.2);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.32, 4), T.goldE); cap.position.set(x, y + 2.32, z); cap.rotation.y = Math.PI / 4; g.add(cap);
}
function flag(g, x, y, z, T) {
  cyl(g, 0.06, 0.09, 9, T.trim, x, y + 4.5, z, 8); const k = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), T.goldE); k.position.set(x, y + 9.1, z); g.add(k);
  const fg = new THREE.PlaneGeometry(3.0, 1.8, 16, 1), pa = fg.attributes.position; for (let i = 0; i < pa.count; i++) { const u = pa.getX(i) / 3 + 0.5; pa.setZ(i, Math.sin(u * 7) * 0.16 * u); }
  fg.computeVertexNormals(); const f = new THREE.Mesh(fg, T.flag); f.position.set(x + 1.55, y + 8.0, z); g.add(f);
}
function* portico(g, T) {
  const H = HM - B - 1.6 - 0.1; // 기둥 높이(처마 아래)
  for (let i = 0; i < 8; i++) { column(g, -9.45 + i * 2.7, B, PZ, H, 0.62, T.flute, T.trim, { gold: T.goldE }); yield; } yield;
  for (const s of [-1, 1]) { column(g, s * 9.45, B, PZ - 2.4, H, 0.62, T.flute, T.trim, { gold: T.goldE }); yield; } yield; // 모서리 뒤 기둥
  for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) pilaster(g, -9.45 + i * 2.7, B, 0, H, 0.9, T.wall, T.trim); yield;
  const ey = HM - 0.1;
  entab(g, -PW - 0.2, PW + 0.2, PZ + 0.85, ey, T, PZ + 1.2);
  const fr = plane(g, 2 * PW - 1.4, 0.56, T.frieze, 0, ey - 0.8, PZ + 0.86); fr.renderOrder = 1;
  for (const s of [-1, 1]) { box(g, 0.8, 1.7, PZ + 0.4, T.trim, s * (PW + 0.0), ey - 0.85, PZ / 2 - 0.1); yield; } yield;
  // 박공 + 부조 + 경사 코니스 + 꼭대기 조각
  const ph = PW + 0.35, rise = 3.6;
  ext(g, triShape(ph, rise), PZ + 0.9, T.trim, 0, ey, 0.05);
  tympanum(g, 0, ph - 0.9, rise - 0.5, ey + 0.25, PZ + 0.97, T);
  const ang = Math.atan2(rise, ph), rk = Math.hypot(rise, ph);
  for (const q of [-1, 1]) { const o = box(g, rk + 0.6, 0.34, PZ + 1.7, T.trim, q * ph / 2, ey + rise / 2 + 0.12, PZ / 2 + 0.4); o.rotation.z = -q * ang; yield; } yield;
  box(g, 2 * ph + 0.6, 0.3, PZ + 1.7, T.trim, 0, ey + 0.1, PZ / 2 + 0.4);
  statue(g, 0, ey + rise - 0.3, PZ + 0.3, 0, 1, T.goldE, T.trim); for (const q of [-1, 1]) { statue(g, q * (ph - 0.3), ey + 0.25, PZ + 0.3, 0, 3, T.goldE, T.trim); yield; } yield;
  for (const yy of [ey - 0.47, ey - 1.13]) { box(g, 2 * PW - 1.3, 0.05, 0.03, T.goldE, 0, yy, PZ + 0.88); yield; } yield; // 프리즈 위아래 금줄
  // 현관 천장(격자) + 바닥 줄눈
  const ce = plane(g, 2 * PW, PZ + 0.6, T.ceil, 0, ey - 1.75, PZ / 2 + 0.1); ce.rotation.x = Math.PI / 2; fit(ce, 2);
  // 문: 청동 두 짝(안으로 열림) + 대리석 문틀 + 위 반원 창
  for (const s of [-1, 1]) { box(g, 0.4, 5.6, 0.5, T.trim, s * 1.6, B + 2.8, 0.1); yield; } yield;
  box(g, 3.6, 0.5, 0.55, T.trim, 0, B + 5.25, 0.1); ext(g, triShape(2.2, 0.8), 0.5, T.trim, 0, B + 5.5, -0.12);
  for (const s of [-1, 1]) { const d = plane(g, 1.4, 5.0, T.door, s * 1.4, B + 2.5, -0.9, s * Math.PI / 2 * 0.98); d.material = T.door; yield; } yield;
  for (const s of [-1, 1]) { windowUnit(g, s * 2.7, B + 3.0, 0.15, 1.1, 3.2, 'seg', T); windowUnit(g, s * 5.4, B + 3.0, 0.15, 1.1, 3.2, 'tri', T); windowUnit(g, s * 8.1, B + 3.0, 0.15, 1.1, 3.2, 'flat', T); yield; } yield;
  for (const xx of [-8.1, -5.4, -2.7, 0, 2.7, 5.4, 8.1]) { windowUnit(g, xx, B + 8.6, 0.15, 1.1, 2.6, 'flat', T); yield; }
}
function* dome(g, T) {
  const y0 = HM, z = DZ, simple = touch;
  lathe(g, [[9.6, 0], [11.4, 0], [11.4, 1.4], [11.6, 1.5], [11.6, 1.85], [9.6, 1.85]], T.trim, 0, y0, z, 48); // 받침 고리
  const yc = y0 + 1.85, CH = 8.0;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, CH, 48, 1, true), T.drum); drum.position.set(0, yc + CH / 2, z); g.add(drum);
  for (let i = 0; i < 28; i++) { const a = (i + 0.5) / 28 * Math.PI * 2; column(g, Math.sin(a) * 10.8, yc, z + Math.cos(a) * 10.8, CH, 0.4, T.flute, T.trim, { simple, seg: 14, gold: T.goldE }); yield; } yield;
  lathe(g, [[9.5, 0], [11.4, 0], [11.4, 0.6], [11.7, 0.75], [11.7, 1.1], [9.5, 1.1]], T.trim, 0, yc + CH, z, 48);
  const by = yc + CH + 1.1;
  { const list = [], n = 200; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, gg = BALU.clone(); gg.translate(Math.sin(a) * 11.4, by + 0.14, z + Math.cos(a) * 11.4); list.push(gg); yield; } yield; g.add(mk(mergeGeometries(list, false), T.trim));
    lathe(g, [[11.2, 0], [11.6, 0], [11.6, 0.14], [11.2, 0.14], [11.2, 0]], T.trim, 0, by, z, 48); lathe(g, [[11.15, 0.8], [11.65, 0.8], [11.65, 0.96], [11.15, 0.96], [11.15, 0.8]], T.trim, 0, by, z, 48); } yield;
  lathe(g, [[11.72, 0], [11.78, 0], [11.78, 0.12], [11.72, 0.12]], T.goldE, 0, yc + CH + 0.82, z, 48); // 드럼 처마 금줄
  // 아틱(작은 창·붙은 기둥) → 돔
  const ay = yc + CH + 1.1;
  const att = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.3, 2.8, 48, 1, true), T.wall); att.position.set(0, ay + 1.4, z); g.add(att); fit(att, 4);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, w = box(g, 0.9, 1.1, 0.12, T.glass, Math.sin(a) * 9.28, ay + 1.4, z + Math.cos(a) * 9.28); w.rotation.y = a; const p2 = box(g, 0.4, 2.6, 0.2, T.trim, Math.sin(a + Math.PI / 24) * 9.3, ay + 1.4, z + Math.cos(a + Math.PI / 24) * 9.3); p2.rotation.y = a; yield; } yield;
  lathe(g, [[9.0, 0], [9.6, 0], [9.6, 0.4], [9.0, 0.4], [9.0, 0]], T.goldE, 0, ay + 2.8, z, 48);
  const dy = ay + 3.2, DR = 9.0, SY = 1.25;
  const dm = new THREE.Mesh(new THREE.SphereGeometry(DR, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), T.dome); dm.scale.y = SY; dm.position.set(0, dy, z); dm.castShadow = true; T.dome.map.colorSpace = THREE.SRGBColorSpace; dm.receiveShadow = true; g.add(dm);
  for (let i = 0; i < 18; i++) { const rb = new THREE.Mesh(new THREE.TorusGeometry(DR + 0.05, 0.13, 5, 40, Math.PI), T.goldE); rb.position.set(0, dy, z); rb.rotation.y = i / 18 * Math.PI; rb.scale.set(1, SY, 1); g.add(rb); yield; } yield;
  // 랜턴: 기둥 12개·작은 돔·꼭대기 동상
  const ly = dy + DR * SY - 0.5;
  lathe(g, [[0, 0], [2.6, 0], [2.6, 0.5], [2.3, 0.6], [0, 0.6]], T.trim, 0, ly, z, 24);
  const lc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 3.4, 24, 1, true), T.drum); lc.position.set(0, ly + 0.6 + 1.7, z); g.add(lc);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; column(g, Math.sin(a) * 2.1, ly + 0.6, z + Math.cos(a) * 2.1, 3.4, 0.16, T.trim, T.goldE, { simple: true, noPlinth: true, seg: 8 }); yield; } yield;
  lathe(g, [[0, 0], [2.5, 0], [2.5, 0.4], [0, 0.4]], T.goldE, 0, ly + 4.0, z, 24);
  const ld = new THREE.Mesh(new THREE.SphereGeometry(2.1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), T.dome); ld.scale.y = 1.2; ld.position.set(0, ly + 4.4, z); g.add(ld);
  const sy = ly + 4.4 + 2.5;
  cyl(g, 0.5, 0.7, 1.0, T.goldE, 0, sy + 0.5, z, 12);
  const fg = new THREE.Group(); fg.position.set(0, sy + 1.0, z); fg.scale.setScalar(1.8); g.add(fg);
  lathe(fg, [[0, 0], [0.42, 0], [0.32, 0.6], [0.26, 1.0], [0.28, 1.35], [0.12, 1.55], [0, 1.58]], T.goldE, 0, 0, 0, 12); yield;
  const hd = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), T.goldE); hd.position.set(0, 1.72, 0); fg.add(hd);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 6), T.goldE); crest.position.set(0, 1.98, 0); fg.add(crest);
  cyl(fg, 0.025, 0.025, 1.6, T.goldE, 0.35, 1.0, 0.1, 6); const sh = box(fg, 0.05, 0.4, 0.3, T.goldE, -0.33, 1.0, 0.05); sh.rotation.z = 0.2;
}

// ── 안 ──
// 평면 벽(구멍 있는): 축 z = 일정한 벽(가로 x), 면 방향 face(+1 → +z)
function wallZ(p, z, x0, x1, y0, y1, holes, m, face, s = 4) {
  const ry = face > 0 ? 0 : Math.PI; let a = x0; const hs = [...holes].sort((u, v) => u[0] - v[0]);
  const seg = (xa, xb, ya, yb) => { if (xb - xa < 0.01 || yb - ya < 0.01) return; fit(plane(p, xb - xa, yb - ya, m, (xa + xb) / 2, (ya + yb) / 2, z, ry), s); };
  for (const [ha, hb, top] of hs) { seg(a, ha, y0, y1); seg(ha, hb, top, y1); a = hb; }
  seg(a, x1, y0, y1);
}
function wallX(p, x, z0, z1, y0, y1, holes, m, face, s = 4) {
  const ry = face > 0 ? Math.PI / 2 : -Math.PI / 2; let a = z0; const hs = [...holes].sort((u, v) => u[0] - v[0]);
  const seg = (za, zb, ya, yb) => { if (zb - za < 0.01 || yb - ya < 0.01) return; fit(plane(p, zb - za, yb - ya, m, x, (ya + yb) / 2, (za + zb) / 2, ry), s); };
  for (const [ha, hb, top] of hs) { seg(a, ha, y0, y1); seg(ha, hb, top, y1); a = hb; }
  seg(a, z1, y0, y1);
}
const floorP = (p, x0, x1, z0, z1, y, m, s) => { const o = plane(p, x1 - x0, z1 - z0, m, (x0 + x1) / 2, y, (z0 + z1) / 2); o.rotation.x = -Math.PI / 2; return fit(o, s); };
const ceilP = (p, x0, x1, z0, z1, y, m, s) => { const o = plane(p, x1 - x0, z1 - z0, m, (x0 + x1) / 2, y, (z0 + z1) / 2); o.rotation.x = Math.PI / 2; return fit(o, s); };
// 걸레받이·띠(벽 앞 얇은 상자)
const trimZ = (p, z, x0, x1, y, h, m, face) => box(p, x1 - x0, h, 0.06, m, (x0 + x1) / 2, y, z + face * 0.03);
const trimX = (p, x, z0, z1, y, h, m, face) => box(p, 0.06, h, z1 - z0, m, x + face * 0.03, y, (z0 + z1) / 2);

function* interior(g, T) {
  const seats = [], glows = [], rects = [], R = (x0, x1, z0, z1) => rects.push(F.rectW(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)));
  const y0 = B, FZ = -0.5; // 앞벽 안쪽 면
  // ── 로비 홀(|x| < XW, FZ ~ VZ) ──
  floorP(g, -XW, XW, VZ, FZ, y0 + 0.01, T.tile, 2.4);
  ceilP(g, -XW, XW, VZ, FZ, VC, T.ceil, 2);
  wallZ(g, FZ, -XW, XW, y0, VC, [[-1.4, 1.4, y0 + 5.0]], T.iCream, -1);
  wallZ(g, VZ, -XW, XW, y0, VC, [[-1.6, 1.6, y0 + 5.5]], T.iCream, 1);
  for (const s of [-1, 1]) { wallX(g, s * XW, VZ, FZ, y0, VC, [DOORS.vest.slice().sort((a, b) => a - b).concat([y0 + 5.2])], T.iCream, -s); yield; } yield;
  for (const s of [-1, 1]) { trimX(g, s * XW, VZ, FZ, y0 + 0.5, 1.0, T.iWhite, -s); trimX(g, s * XW, VZ, FZ, VC - 0.35, 0.5, T.iWhite, -s); yield; } yield;
  trimZ(g, FZ, -XW, XW, VC - 0.35, 0.5, T.iWhite, -1); trimZ(g, VZ, -XW, XW, VC - 0.35, 0.5, T.iWhite, 1);
  for (const s of [-1, 1]) { trimZ(g, FZ, s > 0 ? 1.4 : -XW, s > 0 ? XW : -1.4, y0 + 0.5, 1.0, T.iWhite, -1); trimZ(g, VZ, s > 0 ? 1.6 : -XW, s > 0 ? XW : -1.6, y0 + 0.5, 1.0, T.iWhite, 1); yield; } yield;
  // 앞벽 창(밖 창과 같은 자리, 하늘빛) + 커튼
  for (const xx of [-8.1, -5.4, -2.7, 2.7, 5.4, 8.1]) { plane(g, 1.3, 3.2, T.sky, xx, y0 + 3.0, FZ - 0.02, Math.PI); box(g, 1.7, 0.2, 0.12, T.iWhite, xx, y0 + 4.7, FZ - 0.06); for (const s of [-1, 1]) box(g, 0.32, 3.9, 0.1, T.drape, xx + s * 0.8, y0 + 2.75, FZ - 0.1); yield; } yield;
  // 기둥 두 줄(홈 있는 흰 코린트) + 사이 레드 카펫
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const cx = s * 4.6, cz = -2.1 - i * 2.4; column(g, cx, y0, cz, VC - y0, 0.34, T.iFlute, T.iWhite); R(cx - 0.45, cx + 0.45, cz - 0.45, cz + 0.45); } yield;
  { const c = floorP(g, -1.2, 1.2, VZ - 1.4, FZ, y0 + 0.02, T.red, 4); c.material = T.red; for (const s of [-1, 1]) { floorP(g, s * 1.2 - 0.05, s * 1.2 + 0.05, VZ - 1.4, FZ, y0 + 0.025, T.goldM, 4); yield; } yield; }
  // 동상 넷(모서리) + 초상화 + 벤치
  for (const [sx, sz, k] of [[-1, -1.9, 0], [1, -1.9, 2], [-1, -8.9, 3], [1, -8.9, 1]]) { const x = sx * 11.9; statue(g, x, y0, sz, sx < 0 ? Math.PI / 2 : -Math.PI / 2, k, T.statue, T.iWhite, T.goldM); R(x - 0.6, x + 0.6, sz - 0.6, sz + 0.6); yield; } yield;
  for (const s of [-1, 1]) for (const k of [0, 1]) framed(g, s * (5.5 + k * 3.6), y0 + 4.2, VZ + 0.08, 0, 1.6, 2.0, portraitTex(k * 2 + (s > 0 ? 1 : 0)), T); yield;
  for (const s of [-1, 1]) { const x = s * 7.3, z = VZ + 0.55; box(g, 2.2, 0.45, 0.7, T.sofa, x, y0 + 0.22, z); box(g, 2.2, 0.75, 0.2, T.sofa, x, y0 + 0.5, z - 0.28); R(x - 1.15, x + 1.15, z - 0.4, z + 0.4); for (const k of [-0.55, 0.55]) seats.push({ id: `sh:vb:${s}:${k}`, ...F.toW(x + k, z + 0.05), ry: 0, out: 0.8 }); yield; } yield;
  chandelier(g, 0, VC, -3.5, 1.0, T, glows); chandelier(g, 0, VC, -7.6, 1.0, T, glows);
  // 로툰다 문(남)·날개 문 틀
  doorFrame(g, 0, y0, VZ + 0.02, 0, 3.2, 5.5, T);
  for (const s of [-1, 1]) { const zc = (DOORS.vest[0] + DOORS.vest[1]) / 2; doorFrame(g, s * (XW - 0.02), y0, zc, -s * Math.PI / 2, 3.4, 5.2, T); yield; } yield;
  // 로비 벽 막기: 뒤벽(문 빼고)·옆 벽(문 빼고)
  R(-XW, -1.6, VZ - 1.4, VZ + 0.05); R(1.6, XW, VZ - 1.4, VZ + 0.05);
  // ── 로비 → 로툰다 통로(남 문) ──
  const sZ1 = DZ + Math.sqrt(RR * RR - 1.6 * 1.6) - 0.02;
  floorP(g, -1.6, 1.6, sZ1 - 0.1, VZ, y0 + 0.01, T.tile, 2.4); ceilP(g, -1.6, 1.6, sZ1 - 0.1, VZ, y0 + 5.5, T.iWhite, 2);
  for (const s of [-1, 1]) { wallX(g, s * 1.6, sZ1 - 0.2, VZ, y0, y0 + 5.5, [], T.iCream, -s); yield; } yield;
  // ── 로툰다 ──
  yield* rotunda(g, T, rects, glows, R);
  // ── 동·서 통로(로툰다 ↔ 날개) ──
  const [pa, pb] = DOORS.pass;
  for (const s of [-1, 1]) {
    const xa = s * (Math.sqrt(RR * RR - 1.6 * 1.6) - 0.1), xb = s * XW2;
    floorP(g, Math.min(xa, xb), Math.max(xa, xb), pb, pa, y0 + 0.01, T.tile, 2.4); ceilP(g, Math.min(xa, xb), Math.max(xa, xb), pb, pa, y0 + 5.5, T.iWhite, 2);
    for (const [zz, f] of [[pa, -1], [pb, 1]]) wallZ(g, zz, Math.min(xa, xb), Math.max(xa, xb), y0, y0 + 5.5, [], T.iCream, f); yield;
    R(Math.min(xa, xb), Math.max(xa, xb), pa - 0.05, pa + 0.5); R(Math.min(xa, xb), Math.max(xa, xb), pb - 0.5, pb + 0.05);
    framed(g, (xa + xb) / 2, y0 + 3.0, pa - 0.06, Math.PI, 1.2, 1.5, portraitTex(s > 0 ? 3 : 0), T); framed(g, (xa + xb) / 2, y0 + 3.0, pb + 0.06, 0, 1.2, 1.5, portraitTex(s > 0 ? 1 : 2), T);
  } yield;
  // 본관/날개 사이 벽(문 둘 빼고) + 로툰다 바깥 막힌 칸
  for (const s of [-1, 1]) {
    const zs = [FZ, DOORS.vest[0], DOORS.vest[1], pa, pb, -D + 0.4]; for (let i = 0; i < zs.length; i += 2) R(s * XW - 0.05 * s, s * XW2 + 0.05 * s, zs[i + 1], zs[i]);
    yield;
  } yield;
  // ── 서쪽 날개: 조각상 홀 ──
  yield* statuary(g, T, rects, glows, seats, R);
  // ── 동쪽 날개: 갤러리 + 타원형 집무실 ──
  yield* gallery(g, T, rects, glows, seats, R);
  return { seats, glows, rects };
}

function* rotunda(g, T, rects, glows, R) {
  const y0 = B, cz = DZ, dh = 0.17; // 문 반각
  const fl = new THREE.Mesh(new THREE.CircleGeometry(RR + 0.05, 64), T.rotFloor); fl.rotation.x = -Math.PI / 2; fl.position.set(0, y0 + 0.012, cz); g.add(fl);
  // 아래 벽(문 셋 + 북쪽 가짜 문은 막힘): 문 사이 호
  const doorsA = [0, Math.PI / 2, Math.PI * 1.5]; // 남·동·서(각 0 = +z), 북쪽은 막힌 청동 문
  for (const [a, b] of [[dh, Math.PI / 2 - dh], [Math.PI / 2 + dh, Math.PI * 1.5 - dh], [Math.PI * 1.5 + dh, Math.PI * 2 - dh]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(RR, RR, ROT_Y0, 48, 1, true, a, b - a), T.sand); c.position.set(0, y0 + ROT_Y0 / 2, cz); g.add(c); yield; } yield;
  const wl = new THREE.Mesh(new THREE.CylinderGeometry(RR, RR, ROT_Y1 - ROT_Y0, 96, 1, true), T.rotWall); wl.position.set(0, y0 + (ROT_Y0 + ROT_Y1) / 2, cz); g.add(wl);
  const wb = new THREE.Mesh(new THREE.CylinderGeometry(RR, RR, 4.5, 96, 1, true), T.winBand); wb.position.set(0, y0 + ROT_Y1 + 2.25, cz); g.add(wb);
  for (const [yy, rr, h] of [[9.0, 0.22, 0.5], [ROT_Y1, 0.28, 0.4], [ROT_Y1 + 4.5, 0.35, 0.5], [0.0, 0.1, 0.45]]) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(RR - rr, RR - rr, h, 96, 1, true), T.iWhiteB); ring.position.set(0, y0 + yy + h / 2, cz); g.add(ring); yield; } yield;
  // 돔(격자) + 꼭대기 천장화
  const dy = y0 + ROT_Y1 + 4.5;
  const dm = new THREE.Mesh(new THREE.SphereGeometry(RR, 64, 24, 0, Math.PI * 2, TH0, Math.PI / 2 - TH0), T.coffer); dm.position.set(0, dy, cz); g.add(dm);
  const hr = RR * Math.sin(TH0), hy = dy + RR * Math.cos(TH0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 1.0, 32, 1, true), T.iWhiteB); neck.position.set(0, hy + 0.5, cz); g.add(neck);
  const cp = new THREE.Mesh(new THREE.CircleGeometry(hr, 32), T.canopy); cp.rotation.x = Math.PI / 2; cp.position.set(0, hy + 1.0, cz); yield; g.add(cp);
  // 붙은 기둥(문 옆·45°), 역사화 8점, 동상 4, 문틀
  const at = (a, r) => ({ x: Math.sin(a) * r, z: cz + Math.cos(a) * r });
  for (let k = 0; k < 4; k++) for (const o of [-0.235, 0.235, Math.PI / 4]) { const a = k * Math.PI / 2 + o, q = at(a, RR - 0.12), pl = new THREE.Group(); pl.position.set(q.x, y0, q.z); pl.rotation.y = a + Math.PI; g.add(pl); pilaster(pl, 0, 0, 0, 9.0, 0.7, T.sand, T.iWhite); } yield;
  for (let k = 0; k < 4; k++) for (const o of [0.47, 1.1]) { const a = k * Math.PI / 2 + o, q = at(a, RR - 0.42); framed(g, q.x, y0 + 4.3, q.z, a + Math.PI, 4.4, 3.0, paintTex(k * 2 + (o > 1 ? 1 : 0)), T); } yield;
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4, q = at(a, RR - 1.1); statue(g, q.x, y0, q.z, a + Math.PI, k, T.bronzeS, T.iWhite, T.goldM); R(q.x - 0.65, q.x + 0.65, q.z - 0.65, q.z + 0.65); yield; } yield;
  for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const q = at(a, RR - 0.18); doorFrame(g, q.x, y0, q.z, a + Math.PI, 3.2, 5.5, T); if (a === Math.PI) { const d = plane(g, 3.2, 5.5, T.door, at(a, RR - 0.05).x, y0 + 2.75, at(a, RR - 0.05).z, a + Math.PI); d.material = T.door; } yield; } yield;
  // 둘레 벽 막기(문 빼고): 작은 상자 고리
  for (let i = 0; i < 64; i++) { const a = (i + 0.5) / 64 * Math.PI * 2; if (doorsA.some((d) => Math.abs(Math.atan2(Math.sin(a - d), Math.cos(a - d))) < dh + 0.03)) continue; const q = at(a, RR + 0.35); R(q.x - 0.5, q.x + 0.5, q.z - 0.5, q.z + 0.5); yield; } yield;
  // 창 띠 빛(밤에도 은은)
  for (let i = 0; i < 36; i++) { const a = (i + 0.5) / 36 * Math.PI * 2, q = at(a, RR - 0.3); glows.push({ x: q.x, y: y0 + ROT_Y1 + 2.2, z: q.z, big: 1 }); yield; }
}

function* statuary(g, T, rects, glows, seats, R) {
  const y0 = B, x0 = -WX, x1 = -XW2, cx = SXC, hw = SHW, CE = y0 + 11.4, FZ = -0.5, CR = hw - 1.55;
  floorP(g, x0, x1, SZA, FZ, y0 + 0.01, T.check, 3.2);
  const ap = new THREE.Mesh(new THREE.CircleGeometry(hw, 48, 0, Math.PI), T.check); ap.rotation.x = -Math.PI / 2; ap.position.set(cx, y0 + 0.011, SZA); g.add(ap); fit(ap, 3.2);
  ceilP(g, x0, x1, SZA, FZ, CE, T.ceil, 2);
  const apc = new THREE.Mesh(new THREE.CircleGeometry(hw, 48, Math.PI, Math.PI), T.ceil); apc.rotation.x = Math.PI / 2; apc.position.set(cx, CE, SZA); yield; g.add(apc); fit(apc, 2);
  // 천창(가운데 밝은 판)
  { const o = plane(g, 6, 14, T.skyL, cx, CE - 0.05, -15); o.rotation.x = Math.PI / 2; for (const sx of [-1, 1]) { box(g, 0.25, 0.3, 14.4, T.iWhite, cx + sx * 3.07, CE - 0.2, -15); box(g, 6.4, 0.3, 0.25, T.iWhite, cx, CE - 0.2, -15 + sx * 7.07); yield; } yield; }
  // 벽: 앞·바깥·안쪽(문 둘)·반원
  wallZ(g, FZ, x0, x1, y0, CE, [], T.iCream, -1);
  wallX(g, x0, SZA, FZ, y0, CE, [], T.iCream, 1);
  wallX(g, x1, SZA, FZ, y0, CE, [[DOORS.vest[1], DOORS.vest[0], y0 + 5.2], [DOORS.pass[1], DOORS.pass[0], y0 + 5.5]], T.iCream, -1);
  const aw = new THREE.Mesh(new THREE.CylinderGeometry(hw, hw, CE - y0, 48, 1, true, Math.PI / 2, Math.PI), T.iCreamB); yield; aw.position.set(cx, (y0 + CE) / 2, SZA); g.add(aw);
  for (const yy of [y0 + 0.5, CE - 0.35]) { trimZ(g, FZ, x0, x1, yy, yy === CE - 0.35 ? 0.5 : 1.0, T.iWhite, -1); trimX(g, x0, SZA, FZ, yy, yy === CE - 0.35 ? 0.5 : 1.0, T.iWhite, 1); yield; } yield;
  // 기둥 열: 양쪽 직선 + 반원, 기둥 사이 빨간 휘장
  const cols = [];
  for (let k = 0; k < 9; k++) { const zz = -2.6 - k * ((-2.6 - SZA) / 8); cols.push([cx - CR, zz], [cx + CR, zz]); yield; } yield;
  for (let k = 1; k < 6; k++) { const a = Math.PI / 2 + k / 6 * Math.PI; cols.push([cx + Math.sin(a) * CR, SZA + Math.cos(a) * CR]); yield; } yield;
  const CH = 8.2;
  for (const [x, z] of cols) { box(g, 1.0, 0.9, 1.0, T.iWhite, x, y0 + 0.45, z); column(g, x, y0 + 0.9, z, CH, 0.36, T.breccia, T.iWhite, { noPlinth: true }); R(x - 0.5, x + 0.5, z - 0.5, z + 0.5); yield; } yield;
  const ey = y0 + 0.9 + CH;
  // 처마 띠(기둥 위): 양쪽 직선 + 반원 고리
  for (const s of [-1, 1]) { box(g, 0.9, 1.0, -2.6 - SZA + 0.9, T.iWhite, cx + s * CR, ey + 0.5, (-2.6 + SZA) / 2); box(g, 1.2, 0.2, -2.6 - SZA + 1.2, T.iWhite, cx + s * CR, ey + 1.1, (-2.6 + SZA) / 2); yield; } yield;
  box(g, 2 * CR + 0.9, 1.0, 0.9, T.iWhite, cx, ey + 0.5, -2.6);
  { const ring = new THREE.Mesh(new THREE.CylinderGeometry(CR + 0.45, CR + 0.45, 1.0, 40, 1, true, Math.PI / 2, Math.PI), T.iWhite); ring.position.set(cx, ey + 0.5, SZA); g.add(ring); const r2 = new THREE.Mesh(new THREE.CylinderGeometry(CR - 0.45, CR - 0.45, 1.0, 40, 1, true, Math.PI / 2, Math.PI), T.iWhiteB); r2.position.set(cx, ey + 0.5, SZA); g.add(r2); }
  // 처마 위 ~ 천장: 기둥 줄 바깥으로 이어지는 낮은 천장(회랑)
  for (const s of [-1, 1]) { ceilP(g, Math.min(cx + s * CR, s > 0 ? x1 : x0), Math.max(cx + s * CR, s > 0 ? x1 : x0), SZA, FZ, ey + 1.0, T.iWhite, 2); yield; } yield;
  // 휘장: 이웃 기둥 사이(직선 줄)
  for (const s of [-1, 1]) for (let k = 0; k < 8; k++) { const za = -2.6 - k * ((-2.6 - SZA) / 8), zb = za - ((-2.6 - SZA) / 8); swag(g, cx + s * (CR - 0.05), ey - 0.05, (za + zb) / 2, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.abs(za - zb) - 0.7, T); } yield;
  for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + (k + 0.5) / 6 * Math.PI, q = { x: cx + Math.sin(a) * (CR - 0.05), z: SZA + Math.cos(a) * (CR - 0.05) }; swag(g, q.x, ey - 0.05, q.z, a + Math.PI, 2 * CR * Math.sin(Math.PI / 12) - 0.7, T); yield; } yield;
  // 동상: 기둥 사이 홀 쪽(번갈아) + 반원 안쪽 + 앞벽 앞
  let n = 0;
  for (const s of [-1, 1]) for (const k of s > 0 ? [1, 3, 6] : [0, 2, 4, 6]) { const z = -2.6 - (k + 0.5) * ((-2.6 - SZA) / 8), x = cx + s * (CR - 1.25); statue(g, x, y0, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, n++ % 4, n % 3 ? T.statue : T.bronzeS, T.iWhite, T.goldM); R(x - 0.6, x + 0.6, z - 0.6, z + 0.6); } yield;
  for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + (k + 0.5) / 5 * Math.PI, x = cx + Math.sin(a) * (CR - 1.25), z = SZA + Math.cos(a) * (CR - 1.25); statue(g, x, y0, z, a + Math.PI, k % 4, k % 2 ? T.statue : T.bronzeS, T.iWhite, T.goldM); R(x - 0.6, x + 0.6, z - 0.6, z + 0.6); yield; } yield;
  // 회랑 벽(기둥 뒤): 앞벽 쪽 초상화
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const z = -5 - k * 6.5, x = s > 0 ? x1 : x0; if (s > 0 && ((z < DOORS.vest[0] + 1 && z > DOORS.vest[1] - 1) || (z < DOORS.pass[0] + 1 && z > DOORS.pass[1] - 1))) continue; framed(g, x - s * 0.08, y0 + 3.4, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 1.4, 1.8, portraitTex(k + (s > 0 ? 1 : 0)), T); } yield;
  // 가운데 벤치 둘
  for (const z of [-10, -20]) { box(g, 3.0, 0.42, 0.7, T.velvetB, cx, y0 + 0.21, z); box(g, 3.1, 0.08, 0.76, T.goldM, cx, y0 + 0.44, z); R(cx - 1.55, cx + 1.55, z - 0.4, z + 0.4); for (const k of [-1, 0, 1]) for (const f of [-1, 1]) seats.push({ id: `sh:st:${z}:${k}:${f}`, ...F.toW(cx + k * 1.0, z + f * 0.05), ry: f > 0 ? 0 : Math.PI, out: f * 0.8 }); yield; } yield;
  chandelier(g, cx, CE, -8, 1.2, T, glows); chandelier(g, cx, CE, -22, 1.2, T, glows);
  // 반원 뒤 막힌 칸
  for (let i = 0; i < 24; i++) { const a = Math.PI / 2 + (i + 0.5) / 24 * Math.PI, x = cx + Math.sin(a) * (hw + 0.35), z = SZA + Math.cos(a) * (hw + 0.35); R(x - 0.5, x + 0.5, z - 0.5, z + 0.5); yield; }
}

function* gallery(g, T, rects, glows, seats, R) {
  const y0 = B, x0 = XW2, x1 = WX, cx = GX, CE = y0 + 9, FZ = -0.5, DW = 1.3;
  floorP(g, x0, x1, GZB, FZ, y0 + 0.01, T.tile, 2.4); ceilP(g, x0, x1, GZB, FZ, CE, T.ceil, 2);
  { const rg = plane(g, 7, 14, T.rug, cx, y0 + 0.02, -11.5); rg.rotation.x = -Math.PI / 2; }
  wallZ(g, FZ, x0, x1, y0, CE, [], T.iCream, -1);
  wallZ(g, GZB, x0, x1, y0, CE, [[cx - DW, cx + DW, y0 + 4.2]], T.iCream, 1);
  wallX(g, x1, GZB, FZ, y0, CE, [], T.iCream, -1);
  wallX(g, x0, GZB, FZ, y0, CE, [[DOORS.vest[1], DOORS.vest[0], y0 + 5.2], [DOORS.pass[1], DOORS.pass[0], y0 + 5.5]], T.iCream, 1); yield;
  for (const [yy, hh] of [[y0 + 0.5, 1.0], [CE - 0.35, 0.5]]) { trimZ(g, FZ, x0, x1, yy, hh, T.iWhite, -1); trimX(g, x1, GZB, FZ, yy, hh, T.iWhite, -1); trimZ(g, GZB, x0, cx - DW, yy, hh, T.iWhite, 1); trimZ(g, GZB, cx + DW, x1, yy, hh, T.iWhite, 1); yield; } yield;
  R(x0, cx - DW, GZB - 0.6, GZB + 0.05); R(cx + DW, x1, GZB - 0.6, GZB + 0.05);
  doorFrame(g, cx, y0, GZB + 0.02, 0, 2 * DW, 4.2, T);
  // 바깥벽 붙은 기둥 + 초상화, 앞벽 창
  for (let k = 0; k < 6; k++) { const z = -2.2 - k * 3.6; const pl = new THREE.Group(); pl.position.set(x1 - 0.05, y0, z); pl.rotation.y = -Math.PI / 2; g.add(pl); pilaster(pl, 0, 0, 0, CE - y0 - 0.4, 0.6, T.iCream, T.iWhite); if (k < 5) framed(g, x1 - 0.1, y0 + 3.8, z - 1.8, -Math.PI / 2, 1.5, 1.9, portraitTex(k + 1), T); yield; } yield;
  for (const xx of [cx - 5.4, cx - 2.6, cx + 2.6, cx + 5.4]) { plane(g, 1.3, 3.2, T.sky, xx, y0 + 3.0, FZ - 0.02, Math.PI); for (const s of [-1, 1]) box(g, 0.32, 3.9, 0.1, T.drape, xx + s * 0.8, y0 + 2.75, FZ - 0.1); box(g, 1.7, 0.2, 0.12, T.iWhite, xx, y0 + 4.7, FZ - 0.06); yield; } yield;
  // 소파 셋(바깥 벽 쪽) + 탁자
  for (const z of [-5.0, -11.5, -18.0]) { const x = x1 - 0.55; box(g, 0.8, 0.45, 2.2, T.sofa, x, y0 + 0.22, z); box(g, 0.22, 0.85, 2.2, T.sofa, x + 0.3, y0 + 0.5, z); for (const k of [-1, 1]) box(g, 0.8, 0.62, 0.2, T.sofa, x, y0 + 0.31, z + k * 1.1); R(x - 0.45, x + 0.45, z - 1.2, z + 1.2); for (const k of [-0.5, 0.5]) seats.push({ id: `sh:gal:${z}:${k}`, ...F.toW(x - 0.05, z + k), ry: -Math.PI / 2, out: 0.8 }); yield; } yield;
  chandelier(g, cx, CE, -6, 1.0, T, glows); chandelier(g, cx, CE, -16, 1.0, T, glows);
  yield* oval(g, T, rects, glows, seats, R);
}

function* oval(g, T, rects, glows, seats, R) {
  const y0 = B, cx = GX, CE = y0 + 7.2, gap = 0.3;
  const cg = new THREE.CylinderGeometry(1, 1, CE - y0, 64, 1, true, gap / 2, Math.PI * 2 - gap);
  const ow = new THREE.Mesh(cg, T.creamB); ow.scale.set(ORX, 1, ORZ); ow.position.set(cx, (y0 + CE) / 2, OZ); g.add(ow);
  for (const [yy, hh] of [[y0 + 0.45, 0.9], [CE - 0.3, 0.6]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.995, 0.995, hh, 64, 1, true, gap / 2, Math.PI * 2 - gap), T.iWhiteB); m.scale.set(ORX, 1, ORZ); m.position.set(cx, yy, OZ); g.add(m); yield; } yield;
  const oc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), T.ceilO); oc.scale.set(ORX, ORZ, 1); oc.rotation.x = Math.PI / 2; oc.position.set(cx, CE, OZ); g.add(oc);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(1, 48), T.oak); fl.scale.set(ORX, ORZ, 1); fl.rotation.x = -Math.PI / 2; fl.position.set(cx, y0 + 0.01, OZ); g.add(fl);
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 48), T.seal); rug.scale.set(ORX * 0.72, ORZ * 0.72, 1); rug.rotation.x = -Math.PI / 2; rug.position.set(cx, y0 + 0.03, OZ); yield; g.add(rug);
  // 문까지 짧은 바닥(갤러리 뒤벽 ~ 타원 앞)
  floorP(g, cx - 1.3, cx + 1.3, OZ + ORZ - 0.2, GZB + 0.02, y0 + 0.011, T.oak, 3);
  for (const s of [-1, 1]) { wallX(g, cx + s * 1.3, OZ + ORZ - 0.3, GZB, y0, y0 + 4.2, [], T.iCream, -s); R(cx + s * 1.3 - 0.1, cx + s * 1.3 + 0.1, OZ + ORZ - 0.5, GZB); yield; } yield;
  ceilP(g, cx - 1.3, cx + 1.3, OZ + ORZ - 0.3, GZB, y0 + 4.2, T.iWhite, 2);
  for (let i = 0; i < 32; i++) { const a = (i + 0.5) / 32 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.24) continue; const px = cx + Math.sin(a) * (ORX + 0.25), pz = OZ + Math.cos(a) * (ORZ + 0.25); R(px - 0.4, px + 0.4, pz - 0.4, pz + 0.4); yield; } yield;
  // 뒤 커튼 창 셋
  for (const a of [-0.55, 0, 0.55]) {
    const px = cx + Math.sin(Math.PI + a) * (ORX - 0.05), pz = OZ + Math.cos(Math.PI + a) * (ORZ - 0.05);
    const wg = new THREE.Group(); wg.position.set(px, y0 + 3.1, pz); wg.rotation.y = a; g.add(wg);
    plane(wg, 1.5, 3.2, T.sky, 0, 0, 0.02); box(wg, 1.7, 0.12, 0.1, T.iWhite, 0, 1.65, 0.05); box(wg, 0.08, 3.2, 0.06, T.iWhite, 0, 0, 0.05); box(wg, 1.5, 0.06, 0.06, T.iWhite, 0, 0.4, 0.05);
    for (const s of [-1, 1]) box(wg, 0.5, 3.8, 0.12, T.curtain, s * 1.0, -0.1, 0.15); yield; box(wg, 2.4, 0.35, 0.2, T.curtain, 0, 1.95, 0.16);
  } yield;
  const dz = OZ - ORZ + 2.2;
  box(g, 2.6, 0.08, 1.2, T.desk, cx, y0 + 0.8, dz); box(g, 2.5, 0.72, 1.1, T.deskD, cx, y0 + 0.4, dz);
  for (const s of [-1, 1]) { box(g, 0.7, 0.4, 0.02, T.goldM, cx + s * 0.7, y0 + 0.45, dz + 0.56); yield; } yield;
  R(cx - 1.35, cx + 1.35, dz - 0.65, dz + 0.65);
  box(g, 0.7, 0.12, 0.7, T.leather, cx, y0 + 0.5, dz - 1.0); box(g, 0.7, 1.0, 0.14, T.leather, cx, y0 + 1.0, dz - 1.35); cyl(g, 0.05, 0.05, 0.4, T.goldM, cx, y0 + 0.25, dz - 1.0, 6);
  seats.push({ id: 'sh:desk', ...F.toW(cx, dz - 1.0), ry: 0, out: -0.8 });
  for (const [s, cA, cB] of [[-1, '#16326b', '#ffffff'], [1, '#b8322c', '#f4f1ea']]) {
    const fx = cx + s * 2.4, fz = dz - 0.9; cyl(g, 0.03, 0.03, 2.6, T.goldM, fx, y0 + 1.3, fz, 8);
    const fT = tex(128, 96, (x, w, h) => { for (let i = 0; i < 7; i++) { x.fillStyle = i % 2 ? cB : cA; x.fillRect(0, i * h / 7, w, h / 7); } x.fillStyle = cA; x.fillRect(0, 0, w * 0.45, h * 0.55); });
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.1, 8, 1), new THREE.MeshStandardMaterial({ map: fT, side: THREE.DoubleSide, roughness: 0.9 }));
    const p = fm.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 7) * 0.05); yield; fm.geometry.computeVertexNormals();
    fm.position.set(fx + s * 0.38, y0 + 2.05, fz); g.add(fm);
  } yield;
  for (const s of [-1, 1]) {
    const sx = cx + s * 2.3, sz = OZ + 0.6;
    box(g, 0.9, 0.42, 2.4, T.sofa, sx, y0 + 0.21, sz); box(g, 0.25, 0.85, 2.4, T.sofa, sx + s * 0.4, y0 + 0.5, sz);
    for (const k of [-1, 1]) box(g, 0.9, 0.6, 0.22, T.sofa, sx, y0 + 0.33, sz + k * 1.2);
    R(sx - 0.5, sx + 0.5, sz - 1.3, sz + 1.3);
    for (const k of [-0.6, 0.6]) seats.push({ id: `sh:sofa:${s}:${k}`, ...F.toW(sx - s * 0.05, sz + k), ry: s < 0 ? Math.PI / 2 : -Math.PI / 2, out: 0.8 });
    yield;
  } yield;
  box(g, 1.0, 0.06, 1.8, T.desk, cx, y0 + 0.42, OZ + 0.6); for (const [a, b] of [[-0.4, -0.8], [0.4, -0.8], [-0.4, 0.8], [0.4, 0.8]]) { box(g, 0.06, 0.4, 0.06, T.deskD, cx + a, y0 + 0.2, OZ + 0.6 + b); yield; } yield;
  R(cx - 0.55, cx + 0.55, OZ - 0.35, OZ + 1.55);
  chandelier(g, cx, CE, OZ, 0.8, T, glows);
}

export function* buildStateHouse(statics, scene) {
  const keep = (m) => { m.userData.keep = true; return m; };
  const big = !touch;
  const T = {
    // 바깥
    base: M('#d6d0c3', { map: ashlarTex('#e2ddd2', 'rgba(140,130,115,.5)', 3), rough: 0.85 }),
    wall: M('#ffffff', { map: ashlarTex('#f3efe6', 'rgba(170,160,140,.45)', 7), rough: 0.72 }),
    trim: M('#f8f6f0', { rough: 0.55 }), flute: M('#ffffff', { map: fluteTex(), rough: 0.5 }),
    glass: keep(M('#26303a', { rough: 0.12, metal: 0.35, emissive: '#ffc884', ei: 0 })),
    roof: M('#7b8187', { rough: 0.85 }), bronze: M('#5a4528', { rough: 0.45, metal: 0.6 }), bronzeS: M('#4f3d25', { rough: 0.5, metal: 0.55 }),
    lampG: keep(M('#fff1cf', { emissive: '#ffd58a', ei: 0.2, rough: 0.3 })), goldE: M('#e4b23a', { rough: 0.3, metal: 0.7, emissive: '#6b4a10', ei: 0.35 }),
    stoneS: M('#efece5', { rough: 0.5 }), drum: M('#ffffff', { map: (() => { const t = winBandTex(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(10, 1); return t; })(), rough: 0.6 }),
    dome: keep(M('#ffffff', { map: domeTex(), rough: 0.3, metal: 0.65, emissive: '#7a5612', emissiveMap: null, ei: 0.35 })),
    tymp: M('#ffffff', { map: tympTex(), rough: 0.6 }), frieze: M('#ffffff', { map: textTex('STATE HOUSE', { w: 1024, h: 64, font: '600 46px "Cormorant Garamond", Georgia, serif', color: '#b8862a', bg: '#f6f3ec' }), rough: 0.45, metal: 0.3 }),
    door: M('#ffffff', { map: bronzeDoorTex(), rough: 0.45, metal: 0.5, side: THREE.DoubleSide }), flag: new THREE.MeshStandardMaterial({ map: flagTex(), side: THREE.DoubleSide, roughness: 0.9 }),
    ceil: M('#ffffff', { map: ceilTex(), rough: 0.85 }),
    // 안
    iCream: M('#efe5cf', { rough: 0.82 }), iCreamB: M('#efe5cf', { rough: 0.82, side: THREE.BackSide }), creamB: M('#f0e3c4', { rough: 0.85, side: THREE.BackSide }),
    iWhite: M('#fbf9f4', { rough: 0.45 }), iWhiteB: M('#fbf9f4', { rough: 0.45, side: THREE.BackSide }), iFlute: M('#ffffff', { map: fluteTex(), rough: 0.4 }),
    tile: M('#ffffff', { map: tileTex(), rough: 0.25 }), check: M('#ffffff', { map: checkerTex(), rough: 0.2 }),
    rotFloor: M('#ffffff', { map: rotFloorTex(big ? 2048 : 1024), rough: 0.3 }), sand: M('#ffffff', { map: ashlarTex('#e4d8bf', 'rgba(130,110,80,.35)', 11), rough: 0.8, side: THREE.BackSide }),
    rotWall: M('#ffffff', { map: rotWallTex(big ? 4096 : 2048), rough: 0.8, side: THREE.BackSide }),
    winBand: M('#ffffff', { map: (() => { const t = winBandTex(); t.wrapS = THREE.RepeatWrapping; t.repeat.set(12, 1); return t; })(), rough: 0.6, side: THREE.BackSide, emissive: '#fff6e4', ei: 0.35 }),
    coffer: M('#ffffff', { map: cofferTex(), rough: 0.8, side: THREE.BackSide }), canopy: M('#ffffff', { map: canopyTex(), rough: 0.8, emissive: '#fff0d0', ei: 0.35 }),
    breccia: M('#ffffff', { map: brecciaTex(), rough: 0.18, metal: 0.05 }),
    velvet: M('#7c0f16', { rough: 0.9, side: THREE.DoubleSide }), velvetB: M('#6e1016', { rough: 0.9 }), drape: M('#8a1a20', { rough: 0.9 }),
    statue: M('#efece6', { rough: 0.45 }), red: M('#8e1820', { rough: 0.95 }), goldM: M('#d4a62a', { rough: 0.3, metal: 0.85 }), gold: M('#d9ad38', { rough: 0.28, metal: 0.9 }),
    crystal: M('#ffffff', { rough: 0.05, metal: 0.2, emissive: '#fff4d8', ei: 0.55 }), candle: M('#fffaf0', { rough: 0.6, emissive: '#fff3d6', ei: 0.3 }),
    sky: M('#cfe6ff', { emissive: '#cfe6ff', ei: 0.6, rough: 0.2 }), skyL: M('#eef6ff', { emissive: '#eef6ff', ei: 0.8, rough: 0.2 }),
    rug: M('#ffffff', { map: rugTex(), rough: 0.95 }), seal: M('#ffffff', { map: sealTex(), rough: 0.95 }),
    oak: M('#ffffff', { map: tex(512, 512, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = ['#7a4a26', '#83522b', '#6f4221'][i % 3]; x.fillRect(0, i * h / 16, w, h / 16); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, i * h / 16, w, 2); } }, [4, 4]), rough: 0.45 }),
    ceilO: M('#f8f4ea', { rough: 0.9, side: THREE.DoubleSide }), curtain: M('#c99a3c', { rough: 0.85 }),
    desk: M('#6b3e1f', { rough: 0.4 }), deskD: M('#4f2c14', { rough: 0.5 }), leather: M('#3b2418', { rough: 0.6 }), sofa: M('#efe3c4', { rough: 0.9 }),
  }; yield;
  // 아래를 보는 천장·돔 안: 땅(잔디) 반사광으로 초록빛이 되지 않게 제 무늬로 살짝 빛남
  for (const m of [T.ceil, T.ceilO, T.coffer]) { m.emissive = new THREE.Color('#fff6e6'); m.emissiveMap = m.map; m.emissiveIntensity = 0.42; yield; } yield;
  T.ceilO.emissiveIntensity = 0.5;
  // 바깥(정적 → bake)
  const outer = new THREE.Group(); outer.position.set(SH.x, 0, SH.Z0); outer.name = 'statehouse-ext'; const xr = []; yield* exterior(outer, T, xr); statics.add(outer);
  // 안(flatten, 가까울 때만)
  const room = new THREE.Group(); room.position.set(SH.x, 0, SH.Z0); room.name = 'statehouse'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = yield* interior(inner, T);
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat);
  const gm = new THREE.PointsMaterial({ map: glowTex(), size: 0.5, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#ffd9a0' }); yield;
  room.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(inn.glows.filter((q) => !q.big).map((q) => new THREE.Vector3(q.x, q.y, q.z))), gm));
  const gb = new THREE.PointsMaterial({ map: glowTex(), size: 2.6, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: '#fff3dc' });
  room.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(inn.glows.filter((q) => q.big).map((q) => new THREE.Vector3(q.x, q.y, q.z))), gb));
  // 실내 채움 빛(처음부터 장면에, 안에 있을 때만 세기 → 다시 컴파일 없음)
  // 빛 개수가 바뀌면 모든 재질 셰이더가 다시 컴파일되므로 main.js 가 처음부터 같은 이름으로 만들어 둔 것을 쓴다(건물은 로비 동안 나중에 지어짐)
  const fill = scene.getObjectByName('live-shlight') || new THREE.HemisphereLight(); yield; fill.color.set('#fff6e6'); fill.groundColor.set('#b9a888'); fill.intensity = 0; fill.name = 'live-shlight'; if (!fill.parent) scene.add(fill);
  const out = { seats: inn.seats, colliders: [], rects: [...inn.rects, ...xr.map(([a, b, c, d]) => F.rectW(a, b, c, d))], labels: [{ n: 'State House', x: SH.x, z: SH.Z0 - 14 }], rooms: [room] };
  // 현관 기둥·계단 볼 벽
  for (let i = 0; i < 8; i++) { const px = -9.45 + i * 2.7; out.rects.push(F.rectW(px - 0.65, px + 0.65, PZ - 0.65, PZ + 0.65)); yield; } yield;
  for (const s of [-1, 1]) { out.rects.push(F.rectW(s * 9.45 - 0.65, s * 9.45 + 0.65, PZ - 3.05, PZ - 1.75)); out.rects.push(F.rectW(s * 10.85 - 0.4, s * 10.85 + 0.4, PD - 0.2, PD + 1.45)); yield; } yield;
  // 걷기: 계단·현관(앞)과 안. 문은 가운데
  out.clampWalk = (P) => {
    const L = F.toL(P.x, P.z);
    if (L.lz >= 5.6 || Math.abs(L.lx) > W + 0.6 || L.lz < -D - 1) return false;
    let { lx, lz } = L; const inD = Math.abs(lx) < 1.4 - 0.3;
    if (lz > -0.45) {
      if (Math.abs(lx) >= PW) { if (lz >= 0.3) return false; lz = 0.3; }
      else if (lz < 0.35 && !inD) lz = 0.35;
    } else { lx = Math.max(-(WX - 0.4), Math.min(WX - 0.4, lx)); lz = Math.max(-(D - 0.9), Math.min(lz, inD ? 0.6 : -0.9)); }
    const w = F.toW(lx, lz); P.x = w.x; P.z = w.z; return true;
  }; yield;
  out.inside = (x, z) => { const L = F.toL(x, z); return L.lz < -0.6 && L.lz > -D && Math.abs(L.lx) < W; };
  out.camBox = (x, z) => {
    const L = F.toL(x, z); if (!out.inside(x, z)) return null; const { lx, lz } = L;
    if (Math.hypot(lx, lz - DZ) < RR) return { ...F.rectW(-RR + 1.2, RR - 1.2, DZ - RR + 1.2, DZ + RR - 1.2), ceil: B + 26 };
    if (Math.abs(lx) < XW && lz > VZ) return { ...F.rectW(-XW + 0.4, XW - 0.4, VZ + 0.4, -0.9), ceil: VC - 0.3 };
    if (lx < -XW2) return { ...F.rectW(-WX + 0.4, -XW2 - 0.4, SZA - 6, -0.9), ceil: B + 11 };
    if (lx > XW2 && lz > GZB) return { ...F.rectW(XW2 + 0.4, WX - 0.4, GZB + 0.4, -0.9), ceil: B + 8.6 };
    if (lx > XW2) return { ...F.rectW(GX - ORX + 0.6, GX + ORX - 0.6, OZ - ORZ + 0.8, GZB), ceil: B + 6.9 };
    return { ...F.rectW(lx - 2, lx + 2, lz - 2, lz + 2), ceil: B + 5.2 };
  }; yield;
  let inNow = false;
  out.showNear = (cx, cz) => { room.visible = roomSeen(F.box, cx, cz, Math.hypot(cx - SH.x, cz - (SH.Z0 - 20)) < 110); inNow = out.inside(cx, cz); };
  out.update = () => {
    gm.opacity = 0.6 + 0.35 * (NOW.night || 0); gb.opacity = 0.25 + 0.2 * (NOW.night || 0);
    T.glass.emissiveIntensity = NOW.lamp * 0.85; T.lampG.emissiveIntensity = 0.2 + NOW.lamp * 1.6; T.dome.emissiveIntensity = 0.35 + NOW.lamp * 0.45;
    fill.intensity = inNow ? 0.55 + NOW.lamp * 1.3 : 0;
  };
  out.ground = stateGround;
  return out;
}
