// 볼링장 BOWLING(북쪽 줄 lots 'bowling', 앞면이 공원).
// 바깥: 매끈한 빨간 칠 벽 + 위 흰 띠, 파란 판 위 흰 네온 BOWLING(빛무리, 밤에 더 밝게)·별 조명, 지붕 위 거대한 핀·공 조형,
//       차양 아래 통유리 2짝 문(다가가면 열림) + 양옆 큰 창(안의 레인 빛), 문 양옆 거대한 볼링핀.
// 안: 레인 6개가 홀 폭을 꽉 채움(밝은 메이플 결 + 화살표·점, 거터, 사이 캡핑에 네온 줄), 핀 덱 위 네온 마스킹 유닛(레인 번호),
//     블랙라이트 천장 줄, 우주 무늬 카펫, 레인 둘마다 둥근 볼 리턴 + C자 성형 소파 + 가운데 탁자·점수 콘솔, 레인 위 점수 모니터,
//     벽 볼 랙(색 공 줄), 신발 대여 카운터(칸칸 신발), 스낵 바(네온 메뉴판·스툴), 오락기 둘, 벽 네온 핀·공 그림.
// 플레이: 레인 앞 원(파란 고리)에 서면 그 레인을 잡고, 꾹 눌러 힘을 모았다가 떼면 카메라가 보는 쪽으로 굴림(떼는 순간 A/D 를 누르고 있으면 그쪽으로 휨).
// 물리는 2D(공·핀 원판 충돌, 마찰, 거터, 피트)이고 발사 값(lane·u0·각·속도·훅·남은 핀)만 P2P 로 보내 모두가 같은 계산을 돌린다. 결과(쓰러진 핀·점수)는 레인 주인이 정해 보낸다.
// 10프레임 점수(스트라이크·스페어·10프레임 보너스)는 레인 위 모니터 캔버스에. P2P {t:'bowl', a:'own'|'hb'|'free'|'roll'|'res'}.
import * as THREE from 'three';
import { PARK } from './map.js';
import { flattenSteps } from './aquarium.js';
import { lotMid } from './lots.js';
import { tex, M, box, cyl, plane, textTex, frame, rng, rbox, roomSeen } from './bkit.js';
import { NOW } from './daytime.js';

const W = 14, D = 46, H = 7.5, DOOR = 1.3, LI = 0.03, WX0 = 3.8, WX1 = 11.4, WY0 = 0.72, WY1 = 3.38; // WX·WY: 앞 큰 창 구멍 // LI: 겉벽을 구획 경계 안쪽으로(옆 건물과 같은 평면 겹침 방지)
const BW = { x: lotMid('bowling'), Z0: -(PARK.z1 + 24.5) };
const Fm = frame({ x: BW.x, Z0: BW.Z0, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: H - 1.2 });
// 레인(local): 가운데 x, 표면 반폭 LW, 거터 GW. v = 파울 라인에서 핀 쪽 거리(lz = FOUL - v). K = 사람 크기에 맞춘 배율(폭·핀·공)
const K = 1.7;
export const LANES = [-11.25, -6.75, -2.25, 2.25, 6.75, 11.25];
const LW = 0.68 * K, GW = 0.2 * K, FOUL = -22, HEAD = 16, PS = 0.4 * K, ROW = 0.346 * K, R = 0.14 * K, PR = 0.08 * K;
const PIT = HEAD + 3 * ROW + 0.66, HOOK = 1.25;
const SPOTS = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) SPOTS.push([(k - r / 2) * PS, HEAD + r * ROW]);
const ALL = 1023;
const BALL_COLS = ['#1a3f9c', '#7a1fa2', '#0f6b4b', '#b3262f', '#c9a23a', '#d65a9a', '#111111'];
// 레인마다(local z): 공 서는 자리(어프로치)·볼 디스펜서(공 놓이는 끝)·4인 소파·난간·흰 발판 넷
const APP_Z = FOUL + 2.3, RET_Z = FOUL + 5.6, RACK_Z = FOUL + 4.62, SOFA_Z = FOUL + 8.3, BAR_Z = FOUL + 10.6, PAD_Z = FOUL + 12.0, PAD_R = 0.25, PADX = [-1.05, -0.35, 0.35, 1.05];

// 볼링핀(회전체): 높이 h. 흰 몸 + 목에 빨간 띠 둘(정점 색)
function pinGeo(h = 0.5) {
  const prof = [[0, 0], [0.045, 0], [0.06, 0.04], [0.075, 0.12], [0.078, 0.17], [0.07, 0.24], [0.045, 0.32], [0.032, 0.37], [0.033, 0.4], [0.042, 0.44], [0.045, 0.47], [0.035, 0.5], [0, 0.515]]
    .map(([r, y]) => new THREE.Vector2(r * h / 0.5, y * h / 0.5));
  const g = new THREE.LatheGeometry(prof, 18), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h, red = (y > 0.62 && y < 0.66) || (y > 0.69 && y < 0.73); c[i * 3] = red ? 0.8 : 0.97; c[i * 3 + 1] = red ? 0.05 : 0.96; c[i * 3 + 2] = red ? 0.06 : 0.94; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  return g;
}
const pinMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
// 레인: 메이플 판(39장) — 앞(파울 쪽) 밝은 메이플, 화살표·점, 핀 덱 쪽 점
const laneTex = () => tex(256, 2048, (x, w, h) => {
  const r = rng(11);
  for (let i = 0; i < 39; i++) { const c = 214 + ((i * 37) % 19) - 9; x.fillStyle = `rgb(${c + 22},${c - 6},${c - 58})`; x.fillRect(i * w / 39, 0, w / 39 + 1, h); x.fillStyle = 'rgba(90,50,15,.22)'; x.fillRect(i * w / 39, 0, 1, h);
    for (let k = 0; k < 30; k++) { x.fillStyle = `rgba(120,70,25,${0.05 + r() * 0.06})`; x.fillRect(i * w / 39 + r() * 4, r() * h, 1.5, 20 + r() * 60); } }
  const sh = x.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = sh; x.fillRect(0, 0, w, h);
  x.fillStyle = '#4a1e08';
  for (let k = 0; k < 7; k++) { const cx = w / 2 + (k - 3) * w / 8, cy = h * 0.8 - Math.abs(k - 3) * 30; x.beginPath(); x.moveTo(cx, cy - 26); x.lineTo(cx - 8, cy + 10); x.lineTo(cx + 8, cy + 10); x.fill(); }
  for (let k = 0; k < 10; k++) { x.beginPath(); x.arc(w / 2 + (k - 4.5) * w / 11, h * 0.94, 3.5, 0, 7); x.fill(); }
  for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(w / 2 + (k - 2) * w / 6, h * 0.02, 3, 0, 7); x.fill(); }
});
// 어프로치(파울 라인 앞): 밝은 메이플 + 발 위치 점
const appTex = () => tex(512, 256, (x, w, h) => {
  for (let i = 0; i < 64; i++) { const c = 226 + ((i * 29) % 15) - 7; x.fillStyle = `rgb(${c + 18},${c},${c - 48})`; x.fillRect(i * w / 64, 0, w / 64 + 1, h); x.fillStyle = 'rgba(90,50,15,.2)'; x.fillRect(i * w / 64, 0, 1, h); }
  x.fillStyle = '#4a1e08'; for (const yy of [0.25, 0.6]) for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(w * (0.3 + k * 0.1), h * yy, 3, 0, 7); x.fill(); }
});
// 라운지 카펫: 짙은 먹색 바탕에 은은한 아르데코 격자(가는 금선 마름모 + 청록 작은 마름모), 결은 잔 노이즈
const plankTex = () => tex(1024, 1024, (x, w, h) => { // 따뜻한 참나무 마루(판 길이·색 다르게, 결·틈)
  const r = rng(21), rows = 16, rh = h / rows;
  for (let j = 0; j < rows; j++) { let cx = -r() * 300;
    while (cx < w) { const pl = 220 + r() * 380, l = 34 + r() * 12; x.fillStyle = `hsl(${26 + r() * 8},${42 + r() * 14}%,${l}%)`; x.fillRect(cx, j * rh, pl, rh);
      for (let k = 0; k < 14; k++) { x.strokeStyle = `rgba(${r() < 0.5 ? '60,30,10' : '255,220,170'},${0.06 + r() * 0.08})`; x.lineWidth = 1 + r(); x.beginPath(); const y = j * rh + r() * rh; x.moveTo(cx, y); x.bezierCurveTo(cx + pl * 0.3, y + (r() - 0.5) * 6, cx + pl * 0.7, y + (r() - 0.5) * 6, cx + pl, y + (r() - 0.5) * 4); x.stroke(); }
      x.fillStyle = 'rgba(30,15,5,.55)'; x.fillRect(cx, j * rh, 2, rh); cx += pl; }
    x.fillStyle = 'rgba(30,15,5,.5)'; x.fillRect(0, j * rh, w, 2); }
  const sh = x.createLinearGradient(0, 0, w, h); sh.addColorStop(0, 'rgba(255,255,255,.05)'); sh.addColorStop(1, 'rgba(0,0,0,.05)'); x.fillStyle = sh; x.fillRect(0, 0, w, h);
});
const carpetTex = () => tex(1024, 1024, (x, w, h) => {
  const r = rng(5); x.fillStyle = '#171a26'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 26000; i++) { const v = r(); x.fillStyle = v < 0.5 ? `rgba(0,0,0,${0.18 * r()})` : `rgba(120,130,170,${0.07 * r()})`; x.fillRect(r() * w, r() * h, 1.5, 1.5); }
  const n = 4, c = w / n;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const cx = i * c, cy = j * c;
    x.strokeStyle = 'rgba(176,141,87,.55)'; x.lineWidth = 3; x.beginPath(); x.moveTo(cx, cy - c / 2); x.lineTo(cx + c / 2, cy); x.lineTo(cx, cy + c / 2); x.lineTo(cx - c / 2, cy); x.closePath(); x.stroke();
    x.strokeStyle = 'rgba(176,141,87,.25)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(cx, cy - c / 2 + 18); x.lineTo(cx + c / 2 - 18, cy); x.lineTo(cx, cy + c / 2 - 18); x.lineTo(cx - c / 2 + 18, cy); x.closePath(); x.stroke();
    x.fillStyle = 'rgba(46,110,120,.55)'; x.beginPath(); x.moveTo(cx, cy - 16); x.lineTo(cx + 16, cy); x.lineTo(cx, cy + 16); x.lineTo(cx - 16, cy); x.fill();
    const ox = cx + c / 2, oy = cy + c / 2; x.fillStyle = 'rgba(176,141,87,.45)'; x.beginPath(); x.arc(ox, oy, 5, 0, 7); x.fill();
    x.strokeStyle = 'rgba(46,110,120,.35)'; x.lineWidth = 2; x.beginPath(); x.arc(ox, oy, 26, 0, 7); x.stroke();
  }
}, [7, 3]);
// 벽 네온 그림(핀·공·별)
const neonArt = (kind) => tex(512, 512, (x, w, h) => {
  x.clearRect(0, 0, w, h); x.lineCap = 'round'; x.lineJoin = 'round';
  const glow = (c, lw, f) => { x.shadowColor = c; x.shadowBlur = 28; x.strokeStyle = c; x.lineWidth = lw; f(); x.stroke(); x.shadowBlur = 0; x.strokeStyle = '#ffffff'; x.lineWidth = lw * 0.35; f(); x.stroke(); };
  if (kind === 'pin') {
    const pin = (cx, s, c) => glow(c, 14, () => { x.beginPath(); x.moveTo(cx, 60 * s + 40); x.bezierCurveTo(cx + 40 * s, 60 * s + 40, cx + 40 * s, 150 * s, cx + 22 * s, 190 * s); x.bezierCurveTo(cx + 80 * s, 260 * s, cx + 70 * s, 400 * s, cx + 40 * s, 440 * s); x.lineTo(cx - 40 * s, 440 * s); x.bezierCurveTo(cx - 70 * s, 400 * s, cx - 80 * s, 260 * s, cx - 22 * s, 190 * s); x.bezierCurveTo(cx - 40 * s, 150 * s, cx - 40 * s, 60 * s + 40, cx, 60 * s + 40); });
    pin(170, 1, '#ff2fd6'); pin(330, 1, '#00e5ff');
  } else {
    glow('#ffe600', 16, () => { x.beginPath(); x.arc(256, 280, 170, 0, 7); });
    for (const [a, b] of [[210, 200], [270, 185], [255, 245]]) glow('#ffe600', 12, () => { x.beginPath(); x.arc(a, b, 18, 0, 7); });
    for (const [cx, cy] of [[80, 80], [440, 110], [420, 460]]) glow('#39ff14', 8, () => { x.beginPath(); for (let k = 0; k <= 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? 12 : 30; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } });
  }
});
const neonMat = (map, op = 1) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: op, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });

function* exterior(g, dyn) {
  const E = W - LI;
  const paint = M('#ffffff', { map: tex(256, 256, (x, w, h) => { x.fillStyle = '#c4161c'; x.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 2200; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.05 * r()})` : `rgba(255,255,255,${0.05 * r()})`; x.fillRect(r() * w, r() * h, 2, 2); } }, [8, 3]), rough: 0.55 });
  const white = M('#f7f5f0', { rough: 0.45 }), navy = M('#0f2a6b', { rough: 0.4 }), chrome = M('#d9dde2', { rough: 0.15, metal: 0.9 }), dark = M('#1c1d22', { rough: 0.4, metal: 0.5 }); yield;
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe6f0', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });
  // 벽: 앞(문 자리 비움) — 옆벽은 앞벽 뒤에서 시작, 뒷벽은 옆벽 사이
  for (const s of [-1, 1]) { // 창(WX0..WX1 × WY0..WY1) 자리를 비운 앞벽
    const seg = (a, b, y0, y1) => box(g, b - a, y1 - y0, 0.4, paint, s * (a + b) / 2, (y0 + y1) / 2, -0.2);
    seg(DOOR, WX0, 0, H); seg(WX1, E, 0, H); seg(WX0, WX1, 0, WY0); seg(WX0, WX1, WY1, H); yield; } yield;
  box(g, 2 * DOOR, H - 3.1, 0.4, paint, 0, 3.1 + (H - 3.1) / 2, -0.2);
  box(g, 0.4, H, D - 0.4, paint, -E + 0.2, H / 2, -D / 2 - 0.2); box(g, 0.4, H, D - 0.4, paint, E - 0.2, H / 2, -D / 2 - 0.2); box(g, 2 * E - 0.8, H, 0.4, paint, 0, H / 2, -D + 0.2);
  box(g, 2 * E - 0.02, 0.35, D - 0.42, M('#e9e2d8'), 0, H + 0.17, -D / 2 - 0.21);
  // 위 흰 띠 + 아래 흰 밑단 + 파란 줄 둘(레트로)
  box(g, 2 * E + 0.02, 0.7, 0.5, white, 0, H - 0.05, 0.05); box(g, 2 * E + 0.02, 0.08, 0.52, navy, 0, H - 0.5, 0.05);
  for (const [a, b] of [[-E, -DOOR - 0.5], [DOOR + 0.5, E]]) { box(g, b - a, 0.45, 0.46, white, (a + b) / 2, 0.225, 0.03); box(g, b - a, 0.06, 0.47, navy, (a + b) / 2, 0.48, 0.03); yield; } yield;
  // 간판: 파란 둥근 판 + 흰 네온 BOWLING(가산 빛무리) + 크롬 테 + 별 조명 줄
  const sb = new THREE.Shape(); { const w2 = 7.4, h2 = 1.45, rr = 0.6; sb.moveTo(-w2 + rr, -h2); sb.lineTo(w2 - rr, -h2); sb.quadraticCurveTo(w2, -h2, w2, -h2 + rr); sb.lineTo(w2, h2 - rr); sb.quadraticCurveTo(w2, h2, w2 - rr, h2); sb.lineTo(-w2 + rr, h2); sb.quadraticCurveTo(-w2, h2, -w2, h2 - rr); sb.lineTo(-w2, -h2 + rr); sb.quadraticCurveTo(-w2, -h2, -w2 + rr, -h2); }
  { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sb, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 2 }), M('#0b0d16', { rough: 0.55, metal: 0.4 })); m.position.set(0, 5.35, 0.02); g.add(m); } yield;
  // 파란 LED 네온: 글자 테두리를 따라 휜 관(바깥 파랑 → 안쪽 하늘색 → 하얗게 달아오른 심) + 판·벽에 번지는 빛
  const neonT = (glow) => tex(1024, 256, (x, w, h) => {
    x.font = '900 150px "Arial Black", Impact, "Inter", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineCap = 'round';
    const T = 'BOWLING', cx = w / 2, cy = h / 2 + 6;
    if (glow) { x.shadowColor = '#1f6bff'; x.shadowBlur = 50; x.strokeStyle = 'rgba(30,110,255,.85)'; x.lineWidth = 30; x.strokeText(T, cx, cy); x.shadowBlur = 24; x.lineWidth = 16; x.strokeText(T, cx, cy); return; }
    x.shadowColor = '#2f80ff'; x.shadowBlur = 16; x.strokeStyle = '#2a7bff'; x.lineWidth = 12; x.strokeText(T, cx, cy);
    x.shadowBlur = 6; x.strokeStyle = '#8cc6ff'; x.lineWidth = 6; x.strokeText(T, cx, cy);
    x.shadowBlur = 0; x.strokeStyle = '#f4faff'; x.lineWidth = 2.2; x.strokeText(T, cx, cy);
  });
  const sHalo = plane(dyn, 15.4, 3.85, neonMat(neonT(true), 0.5), 0, 5.35, 0.31); yield; sHalo.renderOrder = 3;
  plane(dyn, 14.0, 3.5, new THREE.MeshBasicMaterial({ map: neonT(false), transparent: true, toneMapped: false, depthWrite: false }), 0, 5.35, 0.33).renderOrder = 4;
  for (let i = 0; i < 14; i++) { box(g, 0.03, 0.03, 0.08, chrome, -6 + i * 12 / 13, 5.35 + (i % 2 ? 0.45 : -0.45), 0.29); yield; } yield; // 관 받침
  const bulbs = [];
  for (let i = 0; i < 26; i++) { const x = -7 + i * 14 / 25; for (const y of [3.98, 6.72]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false })); b.position.set(x, y, 0.33); g.add(b); bulbs.push(b); } yield; } yield;
  // 차양(문 위, 둥근 앞 + 흰 테) + 크롬 문틀 + 통유리 2짝 문
  { const aw = mk2(new THREE.CylinderGeometry(0.8, 0.8, 2 * DOOR + 1.6, 24, 1, false, 0, Math.PI / 2), navy); aw.rotation.z = Math.PI / 2; aw.rotation.y = Math.PI; aw.position.set(0, 3.25, 0.0); g.add(aw); box(g, 2 * DOOR + 1.62, 0.06, 0.06, white, 0, 3.25, 0.8); }
  for (const s of [-1, 1]) { box(g, 0.16, 3.1, 0.3, chrome, s * (DOOR + 0.08), 1.55, 0.02); yield; } yield;
  box(g, 2 * DOOR + 0.32, 0.16, 0.3, chrome, 0, 3.1, 0.02);
  const leaves = [];
  for (const s of [-1, 1]) { const lf = new THREE.Group(); lf.position.set(s * DOOR / 2, 0, -0.2); dyn.add(lf); leaves.push({ g: lf, s });
    box(lf, DOOR, 2.9, 0.06, glass, 0, 1.45, 0).renderOrder = 4; for (const y of [0.05, 2.85]) box(lf, DOOR, 0.1, 0.08, dark, 0, y, 0); for (const x of [-DOOR / 2 + 0.05, DOOR / 2 - 0.05]) box(lf, 0.1, 2.9, 0.08, dark, x, 1.45, 0); box(lf, 0.04, 0.9, 0.06, chrome, -s * (DOOR / 2 - 0.18), 1.2, 0.07); yield; } yield;
  // 큰 창 둘: 투명 유리(안이 그대로 보임) + 크롬 멀리언
  for (const s of [-1, 1]) { const cx = s * 7.6; plane(g, WX1 - WX0, WY1 - WY0, glass, cx, (WY0 + WY1) / 2, -0.05).renderOrder = 4;
    for (const y of [0.72, 3.38]) box(g, 7.8, 0.14, 0.16, chrome, cx, y, 0.06); for (const x of [-3.85, -1.3, 1.3, 3.85]) box(g, 0.1, 2.72, 0.14, chrome, cx + x, 2.05, 0.06); yield; } yield;
  // 거대한 볼링핀 둘(문 양옆 인도) + 지붕 위 핀·공 조형
  const bigG = pinGeo(5.2); bigG.deleteAttribute('color'); const posts = [], pW = M('#f7f5f0', { rough: 0.3 }), pR = M('#cc0000', { rough: 0.35 });
  const rAt = (gg, y) => { const p = gg.attributes.position; let best = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.08) best = Math.max(best, Math.hypot(p.getX(i), p.getZ(i))); return best; };
  for (const s of [-1, 1]) { const px = s * (W - 1.6), p = new THREE.Mesh(bigG, pW); p.position.set(px, 0, 0.95); p.castShadow = true; g.add(p); posts.push({ x: px, z: 0.95, r: 0.85 });
    for (const f of [0.64, 0.71]) { const y = f * 5.2, rr = rAt(bigG, y); const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.18, 28, 1, true), pR); ring.position.set(px, y, 0.95); g.add(ring); } yield; } yield;
  { const rg = pinGeo(4.2); rg.deleteAttribute('color'); for (const [x, rz] of [[-3.4, 0.12], [-2.2, -0.08]]) { const p = new THREE.Mesh(rg, pW); p.position.set(x, H + 0.35, -1.6); p.rotation.z = rz; g.add(p); for (const f of [0.64, 0.71]) { const y = f * 4.2, rr = rAt(rg, y); const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.15, 28, 1, true), pR); ring.position.set(0, y, 0); p.add(ring); } yield; } yield;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 20), M('#1a2fa8', { rough: 0.15, metal: 0.3 })); ball.position.set(1.0, H + 0.35 + 1.3, -1.8); ball.castShadow = true; g.add(ball);
    for (const [a, b] of [[0.35, 0.45], [0.1, 0.62], [0.55, 0.62]]) { const hole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), M('#05060c')); const v = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).normalize(); hole.position.copy(v).multiplyScalar(1.302); hole.lookAt(v.clone().multiplyScalar(3)); ball.add(hole); yield; } yield;
    box(g, 9, 0.4, 3.2, dark, -0.8, H + 0.55, -1.7); }
  return { leaves, posts, halo: sHalo, bulbs };
}
const mk2 = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o; };

function* interior(g) {
  const rects = [], seats = [], colliders = [], glows = [], lcol = [], lbox = [];
  const IW = W - 0.46, chromeM = M('#d9dde2', { rough: 0.15, metal: 0.9 }); // 실내 벽 면(구조 벽 안쪽 면보다 안)
  // 바닥: 라운지 전체가 원목 마루(어프로치는 밝은 메이플)
  const oak = M('#ffffff', { map: plankTex(), rough: 0.35 }); oak.map.wrapS = oak.map.wrapT = THREE.RepeatWrapping; oak.map.repeat.set(4, 3);
  const fl = plane(g, 2 * IW, -FOUL - 4.8, oak, 0, 0.02, (-0.41 + FOUL + 4.4) / 2); fl.rotation.x = -Math.PI / 2;
  const app = M('#ffffff', { map: appTex(), rough: 0.22 });
  { const a = plane(g, 2 * IW, 4.4, app, 0, 0.024, FOUL + 2.2); a.rotation.x = -Math.PI / 2; app.map.wrapS = THREE.RepeatWrapping; app.map.repeat.set(6, 1); } yield;
  // 천장: 짙은 남색 + 블랙라이트(보라) 줄 + 핀 쪽 LED 줄
  const ce = plane(g, 2 * IW, D - 0.8, M('#0c0e22', { emissive: '#0a0c1c', ei: 0.6 }), 0, H - 1.2, -D / 2); ce.rotation.x = Math.PI / 2;
  const blk = M('#ffffff', { emissive: '#9fc4ff', ei: 1.5, tm: false });
  for (let z = -2.5; z > FOUL - HEAD - 1; z -= 3.6) { plane(g, 2 * IW - 1, 0.12, blk, 0, H - 1.22, z).rotation.x = Math.PI / 2; yield; } yield;
  // 벽: 남색 + 아래 형광 줄 둘
  const wallM = M('#16183a', { rough: 0.8 }), wallS = M('#1d2150', { rough: 0.8 });
  plane(g, D - 0.8, H - 1.2, wallM, -IW, (H - 1.2) / 2, -D / 2, Math.PI / 2); plane(g, D - 0.8, H - 1.2, wallM, IW, (H - 1.2) / 2, -D / 2, -Math.PI / 2);
  for (const s of [-1, 1]) { const IH = H - 1.2, seg = (a, b, y0, y1) => plane(g, b - a, y1 - y0, wallS, s * (a + b) / 2, (y0 + y1) / 2, -0.41, Math.PI);
    seg(DOOR, WX0, 0, IH); seg(WX1, W - 0.4, 0, IH); seg(WX0, WX1, 0, WY0); seg(WX0, WX1, WY1, IH); yield; } yield;
  plane(g, 2 * DOOR, H - 1.2 - 3.1, wallS, 0, 3.1 + (H - 1.2 - 3.1) / 2, -0.41, Math.PI);
  const nPink = M('#ffffff', { emissive: '#ff2fd6', ei: 2.2, tm: false }), nCyan = M('#ffffff', { emissive: '#00e5ff', ei: 2.2, tm: false });
  for (const s of [-1, 1]) { const x = s * (IW - 0.01); plane(g, D - 0.8, 0.06, nPink, x, 1.25, -D / 2, -s * Math.PI / 2); plane(g, D - 0.8, 0.06, nCyan, x, 1.45, -D / 2, -s * Math.PI / 2); yield; } yield;
  // 벽 네온 그림
  for (const [s, z, k] of [[-1, -9, 'pin'], [1, -9, 'ball'], [-1, -26, 'ball'], [1, -26, 'pin']]) { plane(g, 3.6, 3.6, neonMat(neonArt(k)), s * (IW - 0.02), 3.6, z, -s * Math.PI / 2); yield; } yield;
  // 레인·거터·캡핑
  const lane = new THREE.MeshStandardMaterial({ map: laneTex(), roughness: 0.12, metalness: 0.05 }), gut = M('#8d9196', { rough: 0.35, metal: 0.6, side: THREE.DoubleSide }), cap = M('#1b1d2e', { rough: 0.35, metal: 0.2 });
  const L = PIT + 0.3, lzMid = FOUL - L / 2;
  for (const lx of LANES) {
    const s = plane(g, 2 * LW, L, lane, lx, 0.06, lzMid); s.rotation.x = -Math.PI / 2;
    for (const sd of [-1, 1]) { const gg = new THREE.Mesh(new THREE.CylinderGeometry(GW / 2, GW / 2, L, 12, 1, true, -Math.PI / 2, Math.PI), gut); gg.rotation.x = Math.PI / 2; gg.position.set(lx + sd * (LW + GW / 2), 0.07, lzMid); g.add(gg); }
    box(g, 2 * (LW + GW), 0.02, 0.05, M('#1a0a04'), lx, 0.075, FOUL); // 파울 라인
    glows.push({ x: lx, y: 1.0, z: FOUL - HEAD, c: 1 });
    yield;
  } yield;
  const edges = [-IW, ...LANES.flatMap((lx) => [lx - LW - GW, lx + LW + GW]), IW];
  for (let i = 0; i < edges.length; i += 2) { const x0 = edges[i], x1 = edges[i + 1]; box(g, x1 - x0, 0.24, L + 0.3, cap, (x0 + x1) / 2, 0.12, lzMid); plane(g, L + 0.3, 0.04, i % 4 ? nPink : nCyan, (x0 + x1) / 2, 0.245, lzMid, 0).rotation.set(-Math.PI / 2, 0, Math.PI / 2); yield; } yield;
  rects.push(Fm.rectW(-W, W, -D, FOUL + 0.05));
  // 핀 덱 뒤: 검은 피트·기계 벽, 위에 네온 마스킹 유닛(레인 번호)
  box(g, 2 * IW, 0.05, 3.0, M('#05050a'), 0, 0.03, FOUL - PIT - 1.4);
  box(g, 2 * IW, H - 1.2, 0.2, M('#07070d'), 0, (H - 1.2) / 2, FOUL - PIT - 3);
  const mask = tex(2048, 320, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#120a3a'); gr.addColorStop(1, '#05030f'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const r = rng(9); for (let i = 0; i < 120; i++) { x.fillStyle = ['#ff2fd6', '#00e5ff', '#39ff14', '#ffe600'][i % 4]; x.globalAlpha = 0.4 + r() * 0.6; x.beginPath(); x.arc(r() * w, r() * h * 0.8, 1 + r() * 2.5, 0, 7); x.fill(); } x.globalAlpha = 1;
    for (let i = 0; i < 6; i++) { const cx = ((LANES[i] + IW) / (2 * IW)) * w; x.shadowColor = '#00e5ff'; x.shadowBlur = 24; x.strokeStyle = i % 2 ? '#ff2fd6' : '#00e5ff'; x.lineWidth = 8; x.beginPath(); x.arc(cx, h * 0.45, 92, 0, 7); x.stroke(); x.shadowBlur = 0;
      x.fillStyle = '#ffffff'; x.font = '900 120px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx, h * 0.47); }
    for (let i = 0; i < 80; i++) { x.fillStyle = `hsl(${i * 13},100%,62%)`; x.fillRect(i * w / 80 + 4, h - 18, w / 80 - 8, 10); } }); yield;
  plane(g, 2 * IW, 2.8, new THREE.MeshBasicMaterial({ map: mask, toneMapped: false }), 0, H - 1.2 - 1.45, FOUL - HEAD + 0.6);
  box(g, 2 * IW, 0.1, 0.4, M('#ffffff', { emissive: '#bfe1ff', ei: 2.2, tm: false }), 0, H - 1.2 - 2.9, FOUL - HEAD + 0.5);
  // 레인 위 점수 모니터(얇은 검은 베젤 + 크롬 기둥)
  const monitors = [];
  LANES.forEach((lx) => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const mon = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })); mon.position.set(lx, 4.0, FOUL + 0.66); g.add(mon);
    rbox(g, 3.76, 1.96, 0.12, 0.05, M('#0b0b10', { rough: 0.3, metal: 0.4 }), lx, 4.0, FOUL + 0.58); cyl(g, 0.035, 0.035, H - 1.2 - 4.95, chromeM, lx, (H - 1.2 + 4.95) / 2, FOUL + 0.55, 10);
    monitors.push({ cv, ct, mon });
  }); yield;
  const ballCols = BALL_COLS;
  // 레인 둘마다: 볼 리턴(공이 후드에서 굴러 나와 레일 끝에 멈춤) + 점수 콘솔 + 반원 가죽 부스 + 대리석 탁자
  const LEATHER = ['#2b3d63', '#6b1f2a', '#1f4f4a'], walnut = M('#3b2416', { rough: 0.45 }), lacq = M('#14151b', { rough: 0.3, metal: 0.3 }), led = M('#ffffff', { emissive: '#5fb7ff', ei: 1.8, tm: false });
  const marble = M('#ffffff', { map: tex(256, 256, (x, w, h) => { x.fillStyle = '#ece8e1'; x.fillRect(0, 0, w, h); const r = rng(8); x.lineWidth = 1.2; for (let i = 0; i < 9; i++) { x.strokeStyle = `rgba(120,110,100,${0.15 + r() * 0.25})`; x.beginPath(); let px = r() * w, py = r() * h, a = r() * 6; x.moveTo(px, py); for (let k = 0; k < 20; k++) { a += (r() - 0.5) * 0.8; px += Math.cos(a) * 12; py += Math.sin(a) * 12; x.lineTo(px, py); } x.stroke(); } }), rough: 0.2 }); yield;
  const ringSector = (ri, ro, a0, a1, h, bev = 0.03) => { // 위에서 본 각 0 = -z(레인 쪽), 시계 방향 → +x
    const sh = new THREE.Shape(), N = 40, pt = (rr, a) => [Math.sin(a) * rr, Math.cos(a) * rr];
    for (let k = 0; k <= N; k++) { const [x, y] = pt(ro, a0 + (a1 - a0) * k / N); k ? sh.lineTo(x, y) : sh.moveTo(x, y); }
    for (let k = N; k >= 0; k--) { const [x, y] = pt(ri, a0 + (a1 - a0) * k / N); sh.lineTo(x, y); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * bev, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 8 });
    geo.rotateX(-Math.PI / 2); geo.translate(0, bev, 0); return geo; // 바닥 y=0, 위 y=h, 앞(-z) = 각 0
  };
  // 레인마다: 볼 디스펜서(레인 가운데 뒤, 공이 후드에서 굴러 나와 어프로치 쪽 끝에 멈춤) + 4인 가죽 소파(레인 쪽을 봄)
  const pads = []; yield;
  LANES.forEach((px, i) => {
    const rz = RET_Z, hcol = ['#1d2f6b', '#6b1f2a', '#1f4f4a'][i % 3];
    rbox(g, 0.86, 0.42, 2.3, 0.12, lacq, px, 0.21, rz); box(g, 0.88, 0.03, 2.32, chromeM, px, 0.43, rz); box(g, 0.8, 0.03, 2.2, led, px, 0.03, rz);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), M(hcol, { rough: 0.15, metal: 0.4 })); hood.scale.set(0.82, 0.95, 1.25); hood.position.set(px, 0.44, rz + 0.62); g.add(hood);
    { const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24, 0, Math.PI), M('#05060a')); mouth.position.set(px, 0.44, rz + 0.06); mouth.rotation.y = Math.PI; g.add(mouth); }
    for (const sd of [-1, 1]) { const rail = cyl(g, 0.025, 0.025, 1.6, chromeM, px + sd * 0.15, 0.47, rz - 0.18, 10); rail.rotation.x = Math.PI / 2; }
    { const bump = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 20, Math.PI), chromeM); bump.rotation.x = -Math.PI / 2; bump.rotation.z = Math.PI; bump.position.set(px, 0.47, rz - 0.98); g.add(bump); }
    colliders.push({ ...Fm.toW(px, rz + 0.5), r: 0.55 }, { ...Fm.toW(px, rz - 0.5), r: 0.48 });
    // 4인 소파: 래커 받침 + 크롬 띠 + 가죽 방석 넷 + 세로 골 누빔 등받이 + 팔걸이
    const lth = M(LEATHER[i % 3], { rough: 0.42 }), sz = SOFA_Z, SW2 = 1.62;
    rbox(g, 2 * SW2 + 0.3, 0.28, 0.9, 0.04, lacq, px, 0.14, sz + 0.05); box(g, 2 * SW2 + 0.32, 0.03, 0.92, chromeM, px, 0.27, sz + 0.05); box(g, 2 * SW2, 0.02, 0.02, led, px, 0.02, sz - 0.41);
    for (let k = 0; k < 4; k++) rbox(g, 0.78, 0.17, 0.78, 0.06, lth, px + (k - 1.5) * 0.8, 0.37, sz);
    rbox(g, 2 * SW2 + 0.3, 0.75, 0.22, 0.07, lth, px, 0.65, sz + 0.47);
    for (let k = 0; k < 16; k++) { const c = mk2(new THREE.CapsuleGeometry(0.075, 0.44, 4, 10), lth); c.position.set(px - SW2 + 0.1 + k * (2 * SW2 - 0.2) / 15, 0.74, sz + 0.37); c.rotation.x = -0.12; g.add(c); }
    box(g, 2 * SW2 + 0.34, 0.06, 0.26, walnut, px, 1.05, sz + 0.47);
    for (const sd of [-1, 1]) rbox(g, 0.2, 0.6, 0.9, 0.06, walnut, px + sd * (SW2 + 0.06), 0.5, sz + 0.05);
    rects.push(Fm.rectW(px - SW2 - 0.2, px + SW2 + 0.2, sz - 0.2, sz + 0.62));
    for (let k = 0; k < 4; k++) seats.push({ id: `bw:${i}:${k}`, ...Fm.toW(px + (k - 1.5) * 0.8, sz), ry: Fm.ryW(Math.PI), out: 0.7 });
    // 흰 발판 넷(난간 밖) + 난간 위 레인 판
    PADX.forEach((dx, k) => pads.push({ lane: i, k, x: px + dx, z: PAD_Z }));
    const sg = tex(512, 192, (x, w, h) => { x.fillStyle = '#0b0d16'; x.fillRect(0, 0, w, h); x.strokeStyle = '#00e5ff'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#ffffff'; x.font = '900 64px "Arial Black", Inter, sans-serif'; x.fillText('LANE ' + (i + 1), w / 2, 70); x.fillStyle = '#9fe9ff'; x.font = '700 34px Inter, sans-serif'; x.fillText('2 - 4 PLAYERS', w / 2, 140); });
    rbox(g, 1.3, 0.5, 0.06, 0.03, lacq, px, 1.32, BAR_Z + 0.08); plane(g, 1.22, 0.45, new THREE.MeshBasicMaterial({ map: sg, toneMapped: false }), px, 1.32, BAR_Z + 0.115);
  }); yield;
  // 난간(홀 폭 전체): 경기하는 사람만 안으로(자리로 옮겨 줌)
  box(g, 2 * IW, 0.08, 0.16, walnut, 0, 1.02, BAR_Z); box(g, 2 * IW, 0.05, 0.1, chromeM, 0, 0.45, BAR_Z);
  for (let x = -IW + 0.2; x <= IW - 0.1; x += 1.25) { cyl(g, 0.035, 0.04, 1.0, chromeM, x, 0.5, BAR_Z, 10); yield; } yield;
  rects.push(Fm.rectW(-IW, IW, BAR_Z - 0.12, BAR_Z + 0.12)); lbox.push([-IW, IW, BAR_Z - 0.12, BAR_Z + 0.12]);
  // 왼쪽 앞: 신발 대여 카운터(호두나무 세로 판재 앞면·흰 대리석 상판·크롬 발판) + 뒤 칸칸 신발장 + 백라이트 SHOES
  const slatTex = (base) => tex(512, 128, (x, w, h) => { const b = new THREE.Color(base); for (let i = 0; i < 32; i++) { const k = 0.85 + ((i * 37) % 11) / 40; x.fillStyle = `rgb(${b.r * 255 * k | 0},${b.g * 255 * k | 0},${b.b * 255 * k | 0})`; x.fillRect(i * w / 32, 0, w / 32, h); x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(i * w / 32, 0, 2, h); } });
  const counter = (cx, cz, wdt) => {
    box(g, wdt, 1.0, 0.66, M('#ffffff', { map: slatTex('#4a2d1a'), rough: 0.5 }), cx, 0.5, cz); rbox(g, wdt + 0.12, 0.06, 0.8, 0.02, marble, cx, 1.03, cz); box(g, wdt - 0.1, 0.03, 0.02, led, cx, 0.06, cz - 0.34);
    const rail = cyl(g, 0.025, 0.025, wdt - 0.2, chromeM, cx, 0.2, cz - 0.42, 10); rail.rotation.z = Math.PI / 2;
  };
  { const cx = -IW + 2.6, cz = -1.6;
    counter(cx, cz, 3.6); rects.push(Fm.rectW(-IW, cx + 1.85, cz - 0.4, -0.4)); lbox.push([-IW, cx + 1.85, cz - 0.45, -0.4]);
    const shoe = tex(512, 256, (x, w, h) => { x.fillStyle = '#2a1a10'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) { x.fillStyle = '#140c06'; x.fillRect(c * w / 10 + 3, r * h / 4 + 3, w / 10 - 6, h / 4 - 6); const col = ['#8b1e24', '#24406e', '#c9a23a', '#efe9de', '#2d5e3a'][(r * 3 + c) % 5]; x.fillStyle = col; x.fillRect(c * w / 10 + 9, r * h / 4 + h / 8, w / 10 - 18, h / 16); x.fillStyle = '#f4f1ea'; x.fillRect(c * w / 10 + 9, r * h / 4 + h / 8 + h / 16, w / 10 - 18, h / 40); } }); yield;
    box(g, 3.8, 2.0, 0.08, walnut, cx, 2.25, -0.45); plane(g, 3.6, 1.8, M('#ffffff', { map: shoe, rough: 0.8 }), cx, 2.25, -0.5, Math.PI);
    const st = textTex('SHOES', { w: 512, h: 128, font: '800 88px "Montserrat", "Arial Black", sans-serif', color: '#f4ead2' }); rbox(g, 2.5, 0.62, 0.08, 0.04, M('#14151b', { rough: 0.3 }), cx, 3.65, -0.47); plane(g, 2.3, 0.55, new THREE.MeshBasicMaterial({ map: st, transparent: true, toneMapped: false }), cx, 3.65, -0.52, Math.PI); } yield;
  // 오른쪽 앞: 스낵 바(같은 카운터 + 뒤 백라이트 선반·병, 액자 메뉴판, 가죽 스툴)
  { const cx = IW - 2.6, cz = -1.8;
    counter(cx, cz, 3.6); rects.push(Fm.rectW(cx - 1.85, IW, cz - 0.4, -0.4)); lbox.push([cx - 1.85, IW, cz - 0.45, -0.4]);
    for (const [x, c] of [[-1.1, '#d9531e'], [0, '#e8d8a8'], [1.1, '#6b3a1e']]) { cyl(g, 0.14, 0.12, 0.18, M(c, { rough: 0.5 }), cx + x, 1.15, cz, 16); yield; } yield;
    for (const y of [1.55, 2.05]) { box(g, 3.4, 0.04, 0.3, M('#ffffff', { emissive: '#ffe2b0', ei: 0.9 }), cx, y, -0.6); for (let k = 0; k < 9; k++) cyl(g, 0.05, 0.05, 0.28, M(['#2f5d3a', '#7a2a1d', '#c9a23a', '#e9e2d0'][k % 4], { rough: 0.2 }), cx - 1.5 + k * 0.37, y + 0.16, -0.62, 10); yield; } yield;
    const menu = tex(512, 256, (x, w, h) => { x.fillStyle = '#101218'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b08d57'; x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20); x.textBaseline = 'middle';
      x.fillStyle = '#e8d6a8'; x.textAlign = 'center'; x.font = '700 40px "Montserrat", Inter, sans-serif'; x.fillText('SNACK BAR', w / 2, 52);
      x.font = '500 26px Inter, sans-serif'; x.textAlign = 'left'; [['Hot Dog', '4'], ['Nachos', '6'], ['Popcorn', '3'], ['Soda', '2']].forEach(([t, pr], i) => { const yy = 110 + Math.floor(i / 2) * 56, xx = 40 + (i % 2) * 240; x.fillStyle = '#f4f1ea'; x.fillText(t, xx, yy); x.fillStyle = '#b08d57'; x.fillText('$' + pr, xx + 160, yy); }); }); yield;
    rbox(g, 3.3, 1.7, 0.08, 0.04, walnut, cx, 2.95, -0.47); plane(g, 3.1, 1.55, new THREE.MeshBasicMaterial({ map: menu, toneMapped: false }), cx, 2.95, -0.52, Math.PI);
    for (const x of [-1.2, 0, 1.2]) { const sx = cx + x, sz = cz - 0.78; rbox(g, 0.42, 0.09, 0.42, 0.04, M('#2b3d63', { rough: 0.42 }), sx, 0.8, sz); cyl(g, 0.03, 0.03, 0.74, chromeM, sx, 0.4, sz, 10); const fr = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 20), chromeM); fr.rotation.x = Math.PI / 2; fr.position.set(sx, 0.3, sz); g.add(fr); cyl(g, 0.18, 0.2, 0.03, chromeM, sx, 0.015, sz, 20); colliders.push({ ...Fm.toW(sx, sz), r: 0.25 }); lcol.push({ x: sx, z: sz, r: 0.22 }); yield; } yield; } yield;
  // 오락기 둘(문 양옆 벽)
  for (const [x, c] of [[-4.0, '#7a1fa2'], [4.0, '#0f6b4b']]) {
    const ag = new THREE.Group(); ag.position.set(x, 0, -0.95); g.add(ag);
    box(ag, 0.85, 1.9, 0.75, M(c, { rough: 0.4 }), 0, 0.95, 0); const sc = box(ag, 0.7, 0.55, 0.05, M('#ffffff', { emissive: x < 0 ? '#ff2fd6' : '#00e5ff', ei: 1.3, tm: false }), 0, 1.45, -0.36); sc.rotation.x = 0.2;
    box(ag, 0.86, 0.2, 0.5, M('#111'), 0, 1.0, -0.5); for (const k of [-0.15, 0.1, 0.25]) cyl(ag, 0.03, 0.03, 0.05, M(['#cc0000', '#f1c232', '#1f5fbf'][Math.round((k + 0.15) * 7) % 3]), k, 1.12, -0.52, 10); yield;
    box(ag, 0.9, 0.3, 0.78, M('#111'), 0, 2.05, 0); box(ag, 0.8, 0.2, 0.02, M('#ffffff', { emissive: '#ffe600', ei: 1.6, tm: false }), 0, 2.05, -0.4);
    colliders.push({ ...Fm.toW(x, -0.95), r: 0.55 }); lcol.push({ x, z: -0.95, r: 0.5 });
  } yield;
  // 옆벽 볼 랙(3단 레일 위 색 공) — 라운지 양옆
  for (const s of [-1, 1]) { const x = s * (IW - 0.35);
    for (let lv = 0; lv < 3; lv++) { box(g, 0.5, 0.05, 3.4, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), x, 0.45 + lv * 0.5, -5.6); for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(R * 0.9, 14, 10), M(ballCols[(k + lv * 2 + (s > 0 ? 3 : 0)) % 7], { rough: 0.12, metal: 0.2 })); b.position.set(x, 0.47 + lv * 0.5 + R * 0.9, -7.15 + k * 0.39); g.add(b); } } yield;
    for (const z of [-7.3, -3.9]) box(g, 0.5, 1.6, 0.06, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), x, 0.8, z); yield;
    rects.push(Fm.rectW(s < 0 ? -IW : IW - 0.65, s < 0 ? -IW + 0.65 : IW, -7.4, -3.8)); lbox.push([s < 0 ? -IW : IW - 0.65, s < 0 ? -IW + 0.65 : IW, -7.4, -3.8]); }
  return { rects, seats, colliders, glows, monitors, lcol, lbox, pads };
}

export function* buildBowling(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(BW.x, 0, BW.Z0); statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); scene.add(dyn);
  const ex = yield* exterior(ext, dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'bowling'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = yield* interior(inner);
  const monitors = inn.monitors; for (const m of monitors) inner.remove(m.mon); yield;
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat);
  for (const m of monitors) room.add(m.mon); yield;
  // 움직이는 것: 핀 60개 + 공 6개(볼 리턴 셋에 둘씩, 세계 좌표로 그림)
  const pg = pinGeo(0.5 * K), live = new THREE.Group(); room.add(live);
  const lanes = LANES.map((lx, i) => ({ i, lx, mon: monitors[i], pins: SPOTS.map(() => { const m = new THREE.Mesh(pg, pinMat); m.castShadow = true; live.add(m); return m; }) }));
  const ballGeo = new THREE.SphereGeometry(R, 24, 16);
  const balls = LANES.map((lx, i) => { // 레인마다 공 하나(그 레인 디스펜서)
    const m = new THREE.Mesh(ballGeo, M(BALL_COLS[i], { rough: 0.1, metal: 0.25 })); m.castShadow = true; scene.add(m);
    for (const [a, b] of [[0.22, 0.3], [-0.05, 0.42], [0.3, 0.52]]) { const h = new THREE.Mesh(new THREE.CircleGeometry(R * 0.13, 12), M('#05060c')); const v = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).normalize(); h.position.copy(v).multiplyScalar(R * 1.004); h.lookAt(v.clone().multiplyScalar(3)); m.add(h); }
    return { i, mesh: m };
  }); yield;
  // 흰 발판(경기 모집): 서 있으면 초록
  const padGeo = new THREE.CylinderGeometry(PAD_R, PAD_R, 0.04, 32), padRing = new THREE.RingGeometry(PAD_R + 0.02, PAD_R + 0.06, 32);
  const pads = inn.pads.map((q) => { const m = new THREE.Mesh(padGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.15 })); m.position.set(q.x, 0.04, q.z); live.add(m);
    const rg = new THREE.Mesh(padRing, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 })); rg.rotation.x = -Math.PI / 2; rg.position.set(q.x, 0.045, q.z); live.add(rg); return { ...q, m, w: Fm.toW(q.x, q.z) }; }); yield;
  // 조준 화살표(바닥, 내 차례에만)
  const arrow = new THREE.Group(); { const am = new THREE.MeshBasicMaterial({ color: '#ffe600', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 3.2), am); sh.rotation.x = -Math.PI / 2; sh.position.z = -1.6; arrow.add(sh);
    const tri = new THREE.Shape(); tri.moveTo(0, 0.32); tri.lineTo(-0.16, 0); tri.lineTo(0.16, 0); tri.closePath(); const hd = new THREE.Mesh(new THREE.ShapeGeometry(tri), am); hd.rotation.x = -Math.PI / 2; hd.position.z = -3.2; arrow.add(hd); } yield;
  arrow.visible = false; room.add(arrow);
  const out = { seats: inn.seats, colliders: [...inn.colliders, ...ex.posts.map((p) => ({ ...Fm.toW(p.x, p.z), r: p.r }))], rects: [...Fm.wallRects(), ...inn.rects], labels: [{ n: '볼링장', ...Fm.toW(0, -D / 2) }], rooms: [room] };
  out.clampWalk = Fm.clampWalk; out.inside = Fm.inside; out.camBox = Fm.camBox; out.Fm = Fm; out.lanes = lanes; out.balls = balls; out.lcol = inn.lcol; out.lbox = inn.lbox; out.pads = pads; out.arrow = arrow;
  let vis = true;
  out.showNear = (cx, cz) => { vis = roomSeen(Fm.box, cx, cz, Math.hypot(cx - BW.x, cz - (BW.Z0 - D / 2)) < 90, 40); room.visible = vis; for (const b of balls) b.mesh.visible = vis && b.mesh.visible; }; yield;
  out.near = () => vis;
  let open = 0;
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.2 && Math.abs(L.lz) < 2.2 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 4);
    for (const lf of ex.leaves) lf.g.position.x = lf.s * (DOOR / 2 + open * (DOOR - 0.1));
    ex.halo.material.opacity = 0.35 + 0.5 * NOW.night;
    out.tick?.(dt);
  };
  return out;
}

// ── 물리: 레인 하나의 굴림(결정적) ──
// st: {u,v,vu,vv,hook,t,gut, pins:[{u,v,vu,vv,up,down,ax,tilt,gone}], hit, end}
export function startRoll(standing, { u0, ang, spd, hook, v0 = 0 }) {
  const pins = SPOTS.map(([u, v], k) => ({ u, v, vu: 0, vv: 0, up: !!(standing >> k & 1), down: false, gone: !(standing >> k & 1), ax: 0, tilt: 0, su: u, sv: v }));
  return { u: u0, v: v0, vu: spd * Math.sin(ang), vv: spd * Math.cos(ang), hook, spd, t: 0, gut: false, pins, hit: false, end: false, inPit: 0 };
}
const DT = 1 / 240;
function step(s) {
  s.t += DT;
  if (!s.inPit) {
    // 기름 패턴: 앞 9m 는 미끄러지고(훅 없음), 뒤에서 휨. 느린 공일수록 많이 휜다
    if (!s.gut && s.v > 9 && s.v < HEAD) s.vu += s.hook * HOOK * (7 / Math.max(4, s.spd)) ** 2 * DT;
    s.u += s.vu * DT; s.v += s.vv * DT; s.vv *= 1 - 0.02 * DT;
    if (!s.gut && Math.abs(s.u) > LW + 0.02) { s.gut = true; s.u = Math.sign(s.u) * (LW + GW / 2); s.vu = 0; }
    if (s.v > PIT) s.inPit = s.t;
  }
  for (const p of s.pins) {
    if (p.gone) continue;
    if (!s.gut && !s.inPit) { // 공-핀
      const du = p.u - s.u, dv = p.v - s.v, d = Math.hypot(du, dv);
      if (d < R + PR && d > 1e-6) {
        const nu = du / d, nv = dv / d, rel = (s.vu - p.vu) * nu + (s.vv - p.vv) * nv;
        if (rel > 0) { const mb = 6, mp = 1.5, j = (1.35 * rel) / (1 / mb + 1 / mp); s.vu -= j / mb * nu; s.vv -= j / mb * nv; p.vu += j / mp * nu; p.vv += j / mp * nv; s.hit = s.hit || s.t; }
        const pen = R + PR - d; p.u += nu * pen; p.v += nv * pen;
      }
    }
    p.u += p.vu * DT; p.v += p.vv * DT; const f = Math.exp(-(p.down ? 2.2 : 3.5) * DT); p.vu *= f; p.vv *= f;
    if (!p.down && (Math.hypot(p.vu, p.vv) > 0.35 || Math.hypot(p.u - p.su, p.v - p.sv) > 0.1 * K)) { p.down = true; p.ax = Math.atan2(p.vu, p.vv); }
    if (p.down) p.tilt = Math.min(Math.PI / 2, p.tilt + DT * 7);
    // 핀 덱 옆 킥백 벽: 튕겨 나와 다른 핀을 쓰러뜨림
    if (p.v > HEAD - 0.4 && Math.abs(p.u) > LW + GW + 0.12) { p.u = Math.sign(p.u) * (LW + GW + 0.12); if (p.vu * Math.sign(p.u) > 0) p.vu *= -0.55; p.down = true; }
    if (p.v > PIT + 0.2 || (p.v < HEAD - 0.4 && Math.abs(p.u) > LW + GW)) { p.gone = true; p.down = true; }
  }
  for (let a = 0; a < s.pins.length; a++) { const A = s.pins[a]; if (A.gone) continue; for (let b = a + 1; b < s.pins.length; b++) { const B = s.pins[b]; if (B.gone) continue; // 핀-핀
    const du = B.u - A.u, dv = B.v - A.v, d = Math.hypot(du, dv), rr = A.down && B.down ? PR * 2 : A.down || B.down ? PR * 2.5 : PR * 2;
    if (d < rr && d > 1e-6) { const nu = du / d, nv = dv / d, rel = (A.vu - B.vu) * nu + (A.vv - B.vv) * nv; if (rel > 0) { const j = rel * 0.75; A.vu -= j * nu; A.vv -= j * nv; B.vu += j * nu; B.vv += j * nv; } const pen = (rr - d) / 2; A.u -= nu * pen; A.v -= nv * pen; B.u += nu * pen; B.v += nv * pen; } } }
  if ((s.inPit && s.t - s.inPit > 1.6) || s.t > 8) s.end = true;
}
export function advance(s, dt) { s.acc = (s.acc || 0) + Math.min(dt, 0.5); while (s.acc >= DT && !s.end) { s.acc -= DT; step(s); } return s; }
export const standingOf = (s) => s.pins.reduce((m, p, k) => (p.up && !p.down && !p.gone ? m | (1 << k) : m), 0);
export const popCount = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };

// ── 점수 ──
export function status(r) { // 지금 몇 프레임 몇 번째 공인지, 새 핀인지, 끝났는지
  let i = 0;
  for (let f = 0; f < 9; f++) { if (i >= r.length) return { f, b: 0, fresh: true }; if (r[i] === 10) { i++; continue; } if (i + 1 >= r.length) return { f, b: 1, fresh: false }; i += 2; }
  const t = r.slice(i);
  if (t.length === 0) return { f: 9, b: 0, fresh: true };
  if (t.length === 1) return { f: 9, b: 1, fresh: t[0] === 10 };
  if (t.length === 2) { if (t[0] === 10) return { f: 9, b: 2, fresh: t[1] === 10 }; if (t[0] + t[1] === 10) return { f: 9, b: 2, fresh: true }; }
  return { over: true };
}
export function scores(r) {
  const out = []; let i = 0, tot = 0;
  for (let f = 0; f < 10 && i < r.length; f++) {
    if (r[i] === 10) { if (r[i + 2] === undefined) break; tot += 10 + r[i + 1] + r[i + 2]; out.push(tot); i++; }
    else { if (r[i + 1] === undefined) break; if (r[i] + r[i + 1] === 10) { if (r[i + 2] === undefined) break; tot += 10 + r[i + 2]; } else tot += r[i] + r[i + 1]; out.push(tot); i += 2; }
  }
  return out;
}
const num = (v) => (v ? String(v) : '-');
export function marks(r) {
  const m = []; let i = 0;
  for (let f = 0; f < 9 && i < r.length; f++) { if (r[i] === 10) { m.push(['', 'X']); i++; } else { const a = r[i], b = r[i + 1]; m.push([num(a), b === undefined ? '' : a + b === 10 ? '/' : num(b)]); i += 2; } }
  if (m.length === 9 && i < r.length) {
    const t = r.slice(i), s = [];
    t.forEach((v, k) => {
      if (k === 0) s.push(v === 10 ? 'X' : num(v));
      else if (k === 1) s.push(t[0] === 10 ? (v === 10 ? 'X' : num(v)) : t[0] + v === 10 ? '/' : num(v));
      else { const fresh = (t[0] === 10 && t[1] === 10) || (t[0] !== 10 && t[0] + t[1] === 10); s.push(fresh ? (v === 10 ? 'X' : num(v)) : t[1] + v === 10 ? '/' : num(v)); }
    });
    m.push(s);
  }
  return m;
}
const totalOf = (r) => { const sc = scores(r); return sc.length ? sc[sc.length - 1] : 0; };
const liveTotal = (r) => { let t = totalOf(r); const sc = scores(r), mk = marks(r); return { t, n: sc.length, open: mk.length > sc.length }; };
// 점수 모니터(1024×512): 위 띠(레인·상태), 플레이어 줄 최대 4(지금 차례 노란 줄), 스트라이크·스페어·우승 효과
function drawBoard(mon, i, G, view, fx, tm) {
  const { cv, ct } = mon, x = cv.getContext('2d'), w = cv.width, h = cv.height;
  x.fillStyle = '#0b1a3d'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1f5fbf'; x.fillRect(0, 0, w, 70);
  x.fillStyle = '#fff'; x.font = '900 40px Inter, "Asta Sans", sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText('LANE ' + (i + 1), 22, 37);
  x.textAlign = 'right'; x.font = '700 32px Inter, "Asta Sans", sans-serif'; x.fillText(view.head || '', w - 22, 37);
  if (!G || G.ph === 'done') {
    x.textAlign = 'center'; x.fillStyle = '#9fe9ff'; x.font = '800 46px Inter, "Asta Sans", sans-serif'; x.fillText(view.big || '2-4 PLAYERS', w / 2, 230);
    x.fillStyle = 'rgba(255,255,255,.7)'; x.font = '600 30px Inter, "Asta Sans", sans-serif'; x.fillText(view.small || 'Stand on the white pads behind the rail', w / 2, 300);
  } else {
    const n = G.ps.length, rh = Math.min(104, (h - 84) / n), fw = (w - 300) / 10.5;
    G.ps.forEach((u, k) => {
      const y0 = 80 + k * rh, cur = G.ph === 'play' && G.cur === k, r = G.r[k] || [];
      if (cur) { x.fillStyle = 'rgba(241,194,50,.22)'; x.fillRect(4, y0, w - 8, rh - 6); }
      x.fillStyle = cur ? '#f1c232' : '#fff'; x.textAlign = 'left'; x.font = '800 30px Inter, "Asta Sans", sans-serif'; x.fillText(String(G.nm[k] || '').slice(0, 9), 14, y0 + rh / 2 - 3);
      const sc = scores(r), mk = marks(r);
      for (let f = 0; f < 10; f++) {
        const fx0 = 190 + f * fw, ww = f === 9 ? fw * 1.5 : fw;
        x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 2; x.strokeRect(fx0, y0, ww, rh - 10);
        const bl = mk[f] || [], nb = f === 9 ? 3 : 2, bw = ww / (f === 9 ? 3 : 2.2);
        for (let b = 0; b < nb; b++) { const bx = fx0 + ww - (nb - b) * bw, v = bl[b]; x.strokeRect(bx, y0, bw, rh * 0.42); if (v) { x.fillStyle = v === 'X' ? '#f1c232' : v === '/' ? '#6aa84f' : '#fff'; x.font = '800 24px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(v, bx + bw / 2, y0 + rh * 0.22); } }
        if (sc[f] != null) { x.fillStyle = '#fff'; x.font = '800 26px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(String(sc[f]), fx0 + ww / 2, y0 + rh * 0.68); }
      }
      x.fillStyle = '#fff'; x.font = '900 36px Inter, sans-serif'; x.textAlign = 'right'; x.fillText(String(totalOf(r)), w - 14, y0 + rh / 2 - 3);
    });
  }
  // 효과(스트라이크·스페어·거터·우승): 화면을 덮는 큰 글자
  if (fx) {
    const k = Math.min(1, tm / 0.35), pulse = 1 + 0.06 * Math.sin(tm * 14);
    x.fillStyle = `rgba(0,0,0,${0.55 * k})`; x.fillRect(0, 0, w, h);
    if (fx.k === 'X') for (let j = 0; j < 22; j++) { const a = j / 22 * Math.PI * 2 + tm * 1.5; x.strokeStyle = `hsla(${(j * 37 + tm * 200) % 360},100%,60%,${0.6 * k})`; x.lineWidth = 10; x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2 + Math.cos(a) * 700, h / 2 + Math.sin(a) * 700); x.stroke(); }
    x.save(); x.translate(w / 2, h / 2); x.scale(k * pulse, k * pulse); x.textAlign = 'center'; x.textBaseline = 'middle';
    const big = fx.k === 'X' ? 'STRIKE!' : fx.k === '/' ? 'SPARE!' : fx.k === 'W' ? 'WINNER' : 'GUTTER', sub = fx.k === 'X' ? 'WOW!' : fx.k === '/' ? 'NICE!' : fx.k === 'W' ? fx.name : 'OOPS';
    x.lineJoin = 'round'; x.font = '900 150px "Arial Black", Impact, Inter, sans-serif'; x.lineWidth = 18; x.strokeStyle = '#000'; x.strokeText(big, 0, -40);
    const gr = x.createLinearGradient(0, -120, 0, 40); gr.addColorStop(0, '#fff6a0'); gr.addColorStop(0.5, fx.k === 'X' || fx.k === 'W' ? '#f1c232' : fx.k === '/' ? '#6aa84f' : '#cc5a2a'); gr.addColorStop(1, '#b8640a'); x.fillStyle = gr; x.fillText(big, 0, -40);
    x.font = '900 86px "Arial Black", Impact, Inter, "Asta Sans", sans-serif'; x.lineWidth = 12; x.strokeText(String(sub).slice(0, 12), 0, 110); x.fillStyle = '#ff2fd6'; x.fillText(String(sub).slice(0, 12), 0, 110);
    x.restore();
  }
  ct.needsUpdate = true;
}

// ── 게임(레인마다) ──
// 난간 밖 흰 발판 넷에 2명 이상 서면 3초 뒤 시작(최대 4명). 판정·점수는 경기하는 사람 중 uid 가 가장 작은 사람(호스트)이 하고 상태 G 를 모두에게 보냄.
// 차례가 되면 어프로치로 옮겨지고(움직임 잠금) 나머지는 그 레인 4인 소파에 앉아 구경. 던지기는 세 번 누르기:
//   ① 흔들리는 화살표 방향 고정(A/D 로 서는 자리) ② 오가는 힘 게이지 ③ 오가는 회전(훅) 게이지 → 굴림. 30초 지나면 지금 값으로 자동.
// 굴림은 발사 값만 보내 모두가 같은 물리를 돌리고, 호스트가 결과(쓰러진 핀)로 점수·차례를 정한다. 스트라이크·스페어는 모니터 효과 + 화면 배너 + 소리, 끝나면 우승자 빵빠레.
// 소파에서 일어나면(Space) 기권. P2P {t:'bowl', a:'g'(상태)|'roll'|'quit'}.
export function createBowling({ shop, P, me, net, sound, controls, handPos, toast, nameOf, people, sit, place, win }) {
  const Fm = shop.Fm, v3 = new THREE.Vector3(), now = () => performance.now() / 1000;
  const W0 = Fm.toW(0, 0), wx = (lx) => W0.x + lx, wz = (lz) => W0.z + lz, lzOf = (v) => FOUL - v;
  const send = (m) => net.broadcast({ t: 'bowl', ...m });
  const L = shop.lanes.map((l) => ({ ...l, ball: shop.balls[l.i], G: null, sim: null, simN: 0, simEnd: 0, occ: [], occT: 0, fx: null, fxT: 0, key: '', backT: 0, heard: 0, standShow: ALL, seenFx: 0, seenOver: '' }));
  // 화면: 아래 가운데 게이지 셋 + 위 가운데 배너
  const ui = document.createElement('div');
  ui.style.cssText = 'position:fixed;left:50%;bottom:96px;transform:translateX(-50%);display:none;z-index:30;font:700 13px Inter,"Asta Sans",sans-serif;color:#fff;text-align:center;pointer-events:none';
  ui.innerHTML = ['Aim', 'Power', 'Spin'].map((t, k) => `<div style="display:flex;align-items:center;gap:8px;margin:5px 0"><span style="width:52px;text-align:right;opacity:.9">${t}</span><div style="position:relative;width:240px;height:14px;border-radius:8px;background:rgba(0,0,0,.45);overflow:hidden">${k === 1 ? '<div style="position:absolute;inset:0;background:linear-gradient(90deg,#6aa84f,#f1c232,#cc0000);opacity:.55"></div>' : '<div style="position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(255,255,255,.6)"></div>'}<div class="bwn" style="position:absolute;top:-1px;bottom:-1px;width:6px;margin-left:-3px;border-radius:3px;background:#fff;box-shadow:0 0 6px #fff"></div></div></div>`).join('') + '<div class="bwt" style="margin-top:6px;font-weight:600;opacity:.85"></div>';
  document.body.appendChild(ui);
  const needles = [...ui.querySelectorAll('.bwn')], tip = ui.querySelector('.bwt');
  const ban = document.createElement('div');
  ban.style.cssText = 'position:fixed;left:50%;top:22%;transform:translate(-50%,-50%) scale(.4);opacity:0;z-index:40;pointer-events:none;text-align:center;font:900 76px "Arial Black",Impact,Inter,sans-serif;color:#f1c232;-webkit-text-stroke:3px #000;text-shadow:0 0 24px rgba(255,200,40,.8);transition:transform .35s cubic-bezier(.2,1.6,.4,1),opacity .3s';
  document.body.appendChild(ban);
  let banT = 0;
  const banner = (big, sub, col) => { ban.innerHTML = `${big}<div style="font-size:44px;color:${col};-webkit-text-stroke:2px #000">${sub}</div>`; ban.style.opacity = '1'; ban.style.transform = 'translate(-50%,-50%) scale(1)'; banT = 2.4; };
  // 내 차례 조준 상태
  let aim = null, mySeat = null, seatedOk = false, turnKey = '', outT = 0;
  const inHall = () => Fm.inside(P.x, P.z);
  const myLane = () => L.find((l) => l.G && l.G.ph !== 'done' && l.G.ps.includes(me.uid)) || null;
  const present = () => { const m = new Map(); for (const q of people()) m.set(q.uid, q); return m; };
  const hostOf = (G, pres) => { const live = G.ps.filter((u) => u === me.uid || pres.has(u)); return live.length ? live.reduce((a, b) => (a < b ? a : b)) : null; };
  const goOut = (l) => { const k = ((l.i * 7 + (me.uid.charCodeAt(0) || 0)) % 5) - 2; place(wx(l.lx + k * 0.5), wz(PAD_Z + 2.4), 0); };
  function setPins(l, standing) { l.standShow = standing; l.pins.forEach((m, k) => { const [u, v] = SPOTS[k]; m.visible = !!(standing >> k & 1); m.position.set(l.lx + u, 0.07, lzOf(v)); m.rotation.set(0, 0, 0); }); }
  for (const l of L) setPins(l, ALL);
  function setG(l, G, from) {
    const prev = l.G; l.G = G; l.heard = now();
    if (!l.sim) setTimeout(() => { if (!l.sim && l.G === G) setPins(l, G.ph === 'play' ? G.st : ALL); }, prev && prev.n !== G.n ? 900 : 0);
    if (G.fx && G.fx.n !== l.seenFx && (!prev || prev.id === G.id)) { l.seenFx = G.fx.n; fxShow(l, G.fx); }
    if (G.ph === 'over' && l.seenOver !== G.id) { l.seenOver = G.id; const nm = G.w || ''; l.fx = { k: 'W', name: nm }; l.fxT = 0; if (inHall()) win?.show(nm, 'bowl:' + G.id); }
  }
  function fxShow(l, fx) {
    l.fx = fx; l.fxT = 0; const near = inHall();
    if (fx.k === 'X') { if (near) { banner('STRIKE!', 'WOW!', '#ff2fd6'); sound.ding?.(); for (let k = 0; k < 6; k++) setTimeout(() => sound.clap?.(wx(l.lx + (k % 3 - 1) * 2), 1.2, wz(SOFA_Z), 0.8), 120 + k * 140); } }
    else if (fx.k === '/') { if (near) { banner('SPARE!', 'NICE!', '#6aa84f'); sound.ding?.(); } }
  }
  function broadcastG(l) { l.G.n++; send({ a: 'g', l: l.i, g: l.G }); setG(l, l.G); }
  // ── 호스트: 굴림 결과 → 점수·차례 ──
  function hostResult(l, knocked, after) {
    const G = l.G, r = G.r[G.cur], before = G.st, fBefore = status(r).f;
    r.push(knocked); const st = status(r);
    G.fx = knocked === 10 && before === ALL ? { k: 'X', n: G.n } : after === 0 && knocked > 0 ? { k: '/', n: G.n } : knocked === 0 && before === ALL ? { k: 'G', n: G.n } : G.fx;
    if (st.over || st.f !== fBefore) nextTurn(G); else G.st = st.fresh ? ALL : after;
    G.t = Date.now(); broadcastG(l);
  }
  function nextTurn(G) {
    G.st = ALL;
    for (let k = 1; k <= G.ps.length; k++) { const c = (G.cur + k) % G.ps.length; if (!status(G.r[c]).over) { G.cur = c; return; } }
    G.ph = 'over'; const tot = G.r.map(totalOf), best = Math.max(...tot); G.w = G.ps.map((u, k) => (tot[k] === best ? G.nm[k] : null)).filter(Boolean).join(' · ');
    G.endAt = Date.now();
  }
  function dropPlayer(G, u) {
    const k = G.ps.indexOf(u); if (k < 0) return;
    G.ps.splice(k, 1); G.nm.splice(k, 1); G.r.splice(k, 1);
    if (G.ph !== 'play') return;
    if (G.ps.length < 2) { G.ph = 'over'; G.w = G.nm[0] || ''; G.endAt = Date.now(); return; }
    if (k < G.cur) G.cur--; else if (k === G.cur) { G.cur = (G.cur - 1 + G.ps.length) % G.ps.length; nextTurn(G); }
    G.st = G.st ?? ALL; G.t = Date.now();
  }
  // ── 굴림(모두 같은 계산) ──
  function startSim(l, m) {
    l.sim = startRoll(l.G ? l.G.st : ALL, { u0: m.u0, ang: m.ang, spd: m.spd, hook: m.hook }); l.simN = m.n; l.simBy = m.by; l.simSt = l.G ? l.G.st : ALL;
    sound.bowlRoll?.(wx(l.lx), 0.3, wz(FOUL), Math.min(4, PIT / m.spd + 0.4));
  }
  function rollNow(l) {
    if (!aim || aim.sent) return; aim.sent = true; shop.arrow.visible = false;
    const u0 = aim.u, ang = aim.ang, spd = 5.5 + 4.5 * aim.pow, hook = aim.spin;
    const m = { a: 'roll', l: l.i, id: l.G.id, n: l.G.n, u0: +u0.toFixed(3), ang: +ang.toFixed(4), spd: +spd.toFixed(3), hook: +hook.toFixed(3), by: me.uid };
    send(m); startSim(l, m);
  }
  // ── 조준(내 차례) ──
  const tri = (t, per) => { const x = (t / per) % 1; return x < 0.5 ? x * 2 : 2 - x * 2; };
  function aimTick(l, dt) {
    const t = now() - aim.t0;
    if (aim.ph === 0) { aim.u = Math.max(-(LW - 0.18), Math.min(LW - 0.18, aim.u + (controls.I.mx || 0) * dt * 0.9)); aim.ang = 0.09 * Math.sin(t * Math.PI * 2 / 1.25); }
    if (aim.ph === 1) aim.pow = tri(t - aim.tp, 1.15);
    if (aim.ph === 2) aim.spin = Math.sin((t - aim.tp) * Math.PI * 2 / 0.95);
    if (t > 30 && !aim.sent) { aim.ph = 3; rollNow(l); }
    // 화살표(바닥)
    const ar = shop.arrow; ar.visible = aim.ph < 3; ar.position.set(l.lx + aim.u, 0.09, APP_Z - 0.4); ar.rotation.y = -aim.ang;
    ar.children.forEach((c) => (c.material.opacity = aim.ph === 0 ? 0.85 : 0.45));
    needles[0].style.left = (50 + aim.ang / 0.09 * 48) + '%'; needles[1].style.left = (aim.pow * 100) + '%'; needles[2].style.left = (50 + aim.spin * 48) + '%';
    needles.forEach((n, k) => (n.style.background = k === aim.ph ? '#ffe600' : k < aim.ph ? '#6aa84f' : 'rgba(255,255,255,.35)'));
    tip.textContent = aim.ph === 0 ? 'A/D  Position    Click  Lock aim' : aim.ph === 1 ? 'Click  Lock power' : aim.ph === 2 ? 'Click  Lock spin' : '';
    tip.textContent += `   ${Math.max(0, Math.ceil(30 - t))}s`;
  }
  // ── 매 프레임 ──
  shop.tick = (dt) => {
    const pres = present(), tn = now();
    for (const l of L) {
      let G = l.G;
      // 발판 위 사람(가장 가까운 발판, 발판마다 한 명)
      const occ = []; for (const q of shop.pads) if (q.lane === l.i) { let best = null, bd = PAD_R + 0.12; for (const [u, o] of pres) { const d = Math.hypot(o.x - q.w.x, o.z - q.w.z); if (d < bd && !occ.includes(u)) { bd = d; best = u; } } q.m.material.color.set(best ? '#6aa84f' : '#ffffff'); if (best) occ.push(best); }
      l.occ = occ;
      const busy = G && G.ph !== 'done';
      // 모집: 2명 이상 3초 → 발판 위 uid 가장 작은 사람이 시작
      if (!busy && occ.length >= 2) { l.occAt ||= tn; l.occT = tn - l.occAt; if (l.occT > 3 && occ.reduce((a, b) => (a < b ? a : b)) === me.uid) {
        l.occAt = tn + 99; l.G = { id: Math.random().toString(36).slice(2, 9), ph: 'play', ps: occ.slice(0, 4), nm: occ.slice(0, 4).map((u) => nameOf(u).slice(0, 16)), r: occ.slice(0, 4).map(() => []), cur: 0, st: ALL, n: 0, fx: null, t: Date.now() };
        broadcastG(l); G = l.G; } l.lowAt = 0; } else if (!busy) { l.lowAt ||= tn; if (tn - l.lowAt > 1) { l.occT = 0; l.occAt = 0; } } // 잠깐 끊겨 보이는 건 봐줌
      // 호스트 일
      G = l.G;
      if (G && G.ph !== 'done' && hostOf(G, pres) === me.uid) {
        for (const u of [...G.ps]) if (u !== me.uid && !pres.has(u)) { const q = (l.miss ||= {}); q[u] = (q[u] || 0) + dt; if (q[u] > 6) { dropPlayer(G, u); G.t = Date.now(); broadcastG(l); } }
        if (G.ph === 'play' && !l.sim && Date.now() - G.t > 45000) { hostResult(l, 0, G.st); }
        if (G.ph === 'over' && Date.now() - G.endAt > 6500) { G.ph = 'done'; broadcastG(l); }
        if (tn - (l.hbAt || 0) > 1.5) { l.hbAt = tn; send({ a: 'g', l: l.i, g: G }); }
      }
      // 굴림 진행
      if (l.sim) { const s = l.sim, had = s.hit; s.wt ??= tn; advance(s, Math.min(0.5, tn - s.wt)); s.wt = tn; if (!had && s.hit) sound.pins?.(wx(l.lx), 0.3, wz(lzOf(HEAD)), Math.min(1, Math.hypot(s.vu, s.vv) / 9 + 0.3));
        s.pins.forEach((p, k) => { const m = l.pins[k]; if (!p.up) return; m.visible = !p.gone || p.v < PIT + 1.2; m.position.set(l.lx + p.u, 0.07 + Math.sin(p.tilt) * PR - (p.gone ? 0.25 : 0), lzOf(p.v)); m.rotation.set(-Math.cos(p.ax) * p.tilt, 0, -Math.sin(p.ax) * p.tilt); });
        if (s.end) { const after = standingOf(s), kn = popCount(l.simSt) - popCount(after); l.sim = null; l.backT = tn;
          if (G && G.ph === 'play' && hostOf(G, pres) === me.uid && l.simN === G.n) hostResult(l, Math.max(0, kn), after);
          else setTimeout(() => { if (!l.sim && l.G) setPins(l, l.G.ph === 'play' ? l.G.st : ALL); }, 2500); } }
      // 공
      const bm = l.ball.mesh, cu = G && G.ph === 'play' ? G.ps[G.cur] : null; bm.visible = shop.near();
      if (l.sim) { const s = l.sim; bm.position.set(wx(l.lx + s.u), s.inPit ? -0.3 : s.gut ? R - 0.05 : R + 0.07, wz(lzOf(s.v))); bm.rotation.x = -s.v / R; }
      else if (tn - l.backT < 1.8) bm.visible = false;
      else { const h = cu && cu !== me.uid ? handPos(cu, v3) : null;
        if (cu === me.uid && aim) bm.position.set(wx(l.lx + aim.u), 0.75, wz(APP_Z - 0.35));
        else if (h && Math.hypot(h.x - wx(l.lx), h.z - wz(APP_Z)) < 3) bm.position.set(h.x, h.y - 0.05, h.z);
        else bm.position.set(wx(l.lx), 0.47 + R * 0.62, wz(RACK_Z)); }
      // 모니터
      if (l.fx) { l.fxT += dt; if (l.fxT > (l.fx.k === 'W' ? 6 : 2.8)) l.fx = null; }
      const view = !G || G.ph === 'done' ? (occ.length >= 2 ? { head: `${occ.length} READY`, big: `STARTING IN ${Math.max(1, Math.ceil(3 - l.occT))}`, small: 'Up to 4 players' } : { head: occ.length ? '1 READY' : '', big: '2-4 PLAYERS', small: 'Stand on the white pads behind the rail' })
        : G.ph === 'over' ? { head: 'GAME OVER' } : { head: `${G.nm[G.cur] || ''}'s turn` };
      const key = JSON.stringify([G && G.n, G && G.id, G && G.ph, view.big, view.head, !!l.fx]);
      if (l.fx || key !== l.key) { l.key = key; drawBoard(l.mon, l.i, G, view, l.fx, l.fxT); }
    }
    // 나: 경기 중이면 자리·차례 처리
    const l = myLane(), G = l && l.G;
    if (l && G.ph === 'play') {
      const k = G.ps.indexOf(me.uid), seat = `bw:${l.i}:${k}`;
      if (G.cur === k && !(l.sim && l.simBy === me.uid)) {
        const tk = G.id + ':' + G.n;
        if (turnKey !== tk) { turnKey = tk; seatedOk = false; if (!aim || aim.lane !== l.i || aim.sent) { place(wx(l.lx), wz(APP_Z), Math.PI); aim = { lane: l.i, ph: 0, u: 0, ang: 0, pow: 0, spin: 0, t0: now(), tp: 0, sent: false }; sound.ding?.(); toast?.('내 차례예요!'); } }
        if (aim && !aim.sent) aimTick(l, dt);
      } else if (!(l.sim && l.simBy === me.uid)) {
        aim = null; shop.arrow.visible = false;
        if (P.sit === seat) { seatedOk = true; mySeat = seat; }
        else if (seatedOk) { seatedOk = false; quit(l, '경기를 포기했어요'); }
        else if (!l.sim || l.simBy !== me.uid) { sit(seat); seatedOk = P.sit === seat; }
      }
    } else if (l && G.ph === 'over') { aim = null; shop.arrow.visible = false; }
    else { if (aim) { aim = null; shop.arrow.visible = false; } if (mySeat) { if (P.sit === mySeat) P.sit = null; const ln = L[+mySeat.split(':')[1]]; mySeat = null; seatedOk = false; if (ln) goOut(ln); } }
    ui.style.display = aim && !aim.sent ? 'block' : 'none';
    // 경기하지 않는데 난간 안에 있으면 밖으로
    if (!l && inHall()) { const q = Fm.toL(P.x, P.z); outT = q.lz < BAR_Z && q.lz > FOUL - 1 ? outT + dt : 0; if (outT > 0.3) { outT = 0; goOut(L.reduce((a, b) => (Math.abs(b.lx - q.lx) < Math.abs(a.lx - q.lx) ? b : a))); } }
    if (l && !inHall()) quit(l, null);
    if (banT > 0) { banT -= dt; if (banT <= 0) { ban.style.opacity = '0'; ban.style.transform = 'translate(-50%,-50%) scale(.4)'; } }
  };
  function quit(l, msg) {
    const G = l.G; if (!G) return; if (msg) toast?.(msg);
    send({ a: 'quit', l: l.i, id: G.id });
    if (hostOf(G, present()) === me.uid) { dropPlayer(G, me.uid); broadcastG(l); } else dropPlayer(G, me.uid);
    aim = null; shop.arrow.visible = false; const s = mySeat; mySeat = null; seatedOk = false; if (s && P.sit === s) P.sit = null; goOut(l);
  }
  return {
    lock() { const l = myLane(); return !!(l && l.G.ph === 'play'); },
    aiming() { return !!aim; },
    wants() { return !!(aim && !aim.sent && aim.ph < 3); },
    press() { if (!aim || aim.sent) return; const l = L[aim.lane]; if (aim.ph < 2) { aim.ph++; aim.tp = now() - aim.t0; sound.tap?.(P.x, 1, P.z, 0.6); } else { aim.ph = 3; rollNow(l); } },
    release() {},
    holding() { return !!aim; },
    hint() { return null; },
    onMessage(uid, m) {
      if (typeof m.a !== 'string') return; const l = L[m.l | 0]; if (!l) return;
      if (m.a === 'g' && m.g && Array.isArray(m.g.ps)) {
        const g = m.g; if (l.G && l.G.id === g.id && g.n < l.G.n) return;
        if (!g.ps.includes(uid) && !(l.G && l.G.id === g.id)) return; // 경기하는 사람만 상태를 정함
        const ok = { id: String(g.id).slice(0, 12), ph: ['play', 'over', 'done'].includes(g.ph) ? g.ph : 'done', ps: g.ps.slice(0, 4).map(String), nm: (g.nm || []).slice(0, 4).map((v) => String(v).slice(0, 16)),
          r: (g.r || []).slice(0, 4).map((r) => (Array.isArray(r) ? r.slice(0, 21).map((v) => Math.max(0, Math.min(10, v | 0))) : [])), cur: Math.max(0, Math.min(3, g.cur | 0)), st: (g.st | 0) & ALL, n: g.n | 0, fx: g.fx && { k: String(g.fx.k).slice(0, 1), n: g.fx.n | 0 }, w: String(g.w || '').slice(0, 60), t: +g.t || Date.now(), endAt: +g.endAt || 0 };
        if (l.G && l.G.id !== ok.id && l.G.ph === 'play' && l.G.ps.includes(me.uid) && ok.ph === 'play') return; // 내가 하던 경기가 우선
        setG(l, ok, uid);
      } else if (m.a === 'roll' && l.G && m.id === l.G.id && (m.n | 0) === l.G.n && l.G.ps[l.G.cur] === uid && !l.sim) {
        startSim(l, { u0: Math.max(-1.5, Math.min(1.5, +m.u0 || 0)), ang: Math.max(-0.2, Math.min(0.2, +m.ang || 0)), spd: Math.max(4, Math.min(11, +m.spd || 6)), hook: Math.max(-1, Math.min(1, +m.hook || 0)), n: m.n | 0, by: uid });
      } else if (m.a === 'quit' && l.G && m.id === l.G.id) {
        if (hostOf(l.G, present()) === me.uid) { dropPlayer(l.G, uid); broadcastG(l); } else dropPlayer(l.G, uid);
      }
    },
    get lanes() { return L; },
  };
}
