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
import { flatten } from './aquarium.js';
import { lotMid } from './lots.js';
import { tex, M, box, cyl, plane, textTex, frame, rng } from './bkit.js';
import { NOW } from './daytime.js';

const W = 14, D = 34, H = 7.5, DOOR = 1.3, LI = 0.03, WX0 = 3.8, WX1 = 11.4, WY0 = 0.72, WY1 = 3.38; // WX·WY: 앞 큰 창 구멍 // LI: 겉벽을 구획 경계 안쪽으로(옆 건물과 같은 평면 겹침 방지)
const BW = { x: lotMid('bowling'), Z0: -(PARK.z1 + 24.5) };
const Fm = frame({ x: BW.x, Z0: BW.Z0, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: H - 1.2 });
// 레인(local): 가운데 x, 표면 반폭 LW, 거터 GW. v = 파울 라인에서 핀 쪽 거리(lz = FOUL - v). K = 사람 크기에 맞춘 배율(폭·핀·공)
const K = 1.7;
export const LANES = [-11.25, -6.75, -2.25, 2.25, 6.75, 11.25];
const LW = 0.68 * K, GW = 0.2 * K, FOUL = -10, HEAD = 16, PS = 0.4 * K, ROW = 0.346 * K, R = 0.14 * K, PR = 0.08 * K;
const PIT = HEAD + 3 * ROW + 0.66;
const APP = { lz: -8.4, r: 1.1 };
const SPOTS = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) SPOTS.push([(k - r / 2) * PS, HEAD + r * ROW]);
const ALL = 1023;
const PAIRS = [[-9, 0], [0, 1], [9, 2]]; // 레인 둘 사이: 볼 리턴·소파 자리 x, 번호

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
// 우주 카펫: 남색 바탕에 형광 별·행성·고리
const cosmicTex = () => tex(512, 512, (x, w, h) => {
  x.fillStyle = '#0d0f2a'; x.fillRect(0, 0, w, h); const r = rng(5);
  const neon = ['#39ff14', '#ff2fd6', '#00e5ff', '#ffe600', '#ff6a00', '#8a5cff'];
  for (let i = 0; i < 260; i++) { x.fillStyle = neon[i % 6]; x.globalAlpha = 0.5 + r() * 0.5; x.beginPath(); x.arc(r() * w, r() * h, 1 + r() * 2, 0, 7); x.fill(); }
  x.globalAlpha = 1; x.lineWidth = 4;
  for (let i = 0; i < 14; i++) { const cx = r() * w, cy = r() * h, rr = 10 + r() * 22, c = neon[i % 6]; x.strokeStyle = c; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.stroke(); if (i % 3 === 0) { x.beginPath(); x.ellipse(cx, cy, rr * 1.8, rr * 0.45, -0.4, 0, 7); x.stroke(); } }
  for (let i = 0; i < 10; i++) { const cx = r() * w, cy = r() * h, c = neon[(i + 2) % 6]; x.fillStyle = c; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, rr = k % 2 ? 5 : 13; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.fill(); }
}, [5, 3]);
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

function exterior(g, dyn) {
  const E = W - LI;
  const paint = M('#ffffff', { map: tex(256, 256, (x, w, h) => { x.fillStyle = '#c4161c'; x.fillRect(0, 0, w, h); const r = rng(3); for (let i = 0; i < 2200; i++) { x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${0.05 * r()})` : `rgba(255,255,255,${0.05 * r()})`; x.fillRect(r() * w, r() * h, 2, 2); } }, [8, 3]), rough: 0.55 });
  const white = M('#f7f5f0', { rough: 0.45 }), navy = M('#0f2a6b', { rough: 0.4 }), chrome = M('#d9dde2', { rough: 0.15, metal: 0.9 }), dark = M('#1c1d22', { rough: 0.4, metal: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe6f0', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });
  // 벽: 앞(문 자리 비움) — 옆벽은 앞벽 뒤에서 시작, 뒷벽은 옆벽 사이
  for (const s of [-1, 1]) { // 창(WX0..WX1 × WY0..WY1) 자리를 비운 앞벽
    const seg = (a, b, y0, y1) => box(g, b - a, y1 - y0, 0.4, paint, s * (a + b) / 2, (y0 + y1) / 2, -0.2);
    seg(DOOR, WX0, 0, H); seg(WX1, E, 0, H); seg(WX0, WX1, 0, WY0); seg(WX0, WX1, WY1, H); }
  box(g, 2 * DOOR, H - 3.1, 0.4, paint, 0, 3.1 + (H - 3.1) / 2, -0.2);
  box(g, 0.4, H, D - 0.4, paint, -E + 0.2, H / 2, -D / 2 - 0.2); box(g, 0.4, H, D - 0.4, paint, E - 0.2, H / 2, -D / 2 - 0.2); box(g, 2 * E - 0.8, H, 0.4, paint, 0, H / 2, -D + 0.2);
  box(g, 2 * E - 0.02, 0.35, D - 0.42, M('#e9e2d8'), 0, H + 0.17, -D / 2 - 0.21);
  // 위 흰 띠 + 아래 흰 밑단 + 파란 줄 둘(레트로)
  box(g, 2 * E + 0.02, 0.7, 0.5, white, 0, H - 0.05, 0.05); box(g, 2 * E + 0.02, 0.08, 0.52, navy, 0, H - 0.5, 0.05);
  for (const [a, b] of [[-E, -DOOR - 0.5], [DOOR + 0.5, E]]) { box(g, b - a, 0.45, 0.46, white, (a + b) / 2, 0.225, 0.03); box(g, b - a, 0.06, 0.47, navy, (a + b) / 2, 0.48, 0.03); }
  // 간판: 파란 둥근 판 + 흰 네온 BOWLING(가산 빛무리) + 크롬 테 + 별 조명 줄
  const sb = new THREE.Shape(); { const w2 = 7.4, h2 = 1.45, rr = 0.6; sb.moveTo(-w2 + rr, -h2); sb.lineTo(w2 - rr, -h2); sb.quadraticCurveTo(w2, -h2, w2, -h2 + rr); sb.lineTo(w2, h2 - rr); sb.quadraticCurveTo(w2, h2, w2 - rr, h2); sb.lineTo(-w2 + rr, h2); sb.quadraticCurveTo(-w2, h2, -w2, h2 - rr); sb.lineTo(-w2, -h2 + rr); sb.quadraticCurveTo(-w2, -h2, -w2 + rr, -h2); }
  { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sb, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 2 }), M('#0b0d16', { rough: 0.55, metal: 0.4 })); m.position.set(0, 5.35, 0.02); g.add(m); }
  // 파란 LED 네온: 글자 테두리를 따라 휜 관(바깥 파랑 → 안쪽 하늘색 → 하얗게 달아오른 심) + 판·벽에 번지는 빛
  const neonT = (glow) => tex(1024, 256, (x, w, h) => {
    x.font = '900 150px "Arial Black", Impact, "Inter", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineCap = 'round';
    const T = 'BOWLING', cx = w / 2, cy = h / 2 + 6;
    if (glow) { x.shadowColor = '#1f6bff'; x.shadowBlur = 50; x.strokeStyle = 'rgba(30,110,255,.85)'; x.lineWidth = 30; x.strokeText(T, cx, cy); x.shadowBlur = 24; x.lineWidth = 16; x.strokeText(T, cx, cy); return; }
    x.shadowColor = '#2f80ff'; x.shadowBlur = 16; x.strokeStyle = '#2a7bff'; x.lineWidth = 12; x.strokeText(T, cx, cy);
    x.shadowBlur = 6; x.strokeStyle = '#8cc6ff'; x.lineWidth = 6; x.strokeText(T, cx, cy);
    x.shadowBlur = 0; x.strokeStyle = '#f4faff'; x.lineWidth = 2.2; x.strokeText(T, cx, cy);
  });
  const sHalo = plane(dyn, 15.4, 3.85, neonMat(neonT(true), 0.5), 0, 5.35, 0.31); sHalo.renderOrder = 3;
  plane(dyn, 14.0, 3.5, new THREE.MeshBasicMaterial({ map: neonT(false), transparent: true, toneMapped: false, depthWrite: false }), 0, 5.35, 0.33).renderOrder = 4;
  for (let i = 0; i < 14; i++) box(g, 0.03, 0.03, 0.08, chrome, -6 + i * 12 / 13, 5.35 + (i % 2 ? 0.45 : -0.45), 0.29); // 관 받침
  const bulbs = [];
  for (let i = 0; i < 26; i++) { const x = -7 + i * 14 / 25; for (const y of [3.98, 6.72]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffe9a8', toneMapped: false })); b.position.set(x, y, 0.33); g.add(b); bulbs.push(b); } }
  // 차양(문 위, 둥근 앞 + 흰 테) + 크롬 문틀 + 통유리 2짝 문
  { const aw = mk2(new THREE.CylinderGeometry(0.8, 0.8, 2 * DOOR + 1.6, 24, 1, false, 0, Math.PI / 2), navy); aw.rotation.z = Math.PI / 2; aw.rotation.y = Math.PI; aw.position.set(0, 3.25, 0.0); g.add(aw); box(g, 2 * DOOR + 1.62, 0.06, 0.06, white, 0, 3.25, 0.8); }
  for (const s of [-1, 1]) { box(g, 0.16, 3.1, 0.3, chrome, s * (DOOR + 0.08), 1.55, 0.02); }
  box(g, 2 * DOOR + 0.32, 0.16, 0.3, chrome, 0, 3.1, 0.02);
  const leaves = [];
  for (const s of [-1, 1]) { const lf = new THREE.Group(); lf.position.set(s * DOOR / 2, 0, -0.2); dyn.add(lf); leaves.push({ g: lf, s });
    box(lf, DOOR, 2.9, 0.06, glass, 0, 1.45, 0).renderOrder = 4; for (const y of [0.05, 2.85]) box(lf, DOOR, 0.1, 0.08, dark, 0, y, 0); for (const x of [-DOOR / 2 + 0.05, DOOR / 2 - 0.05]) box(lf, 0.1, 2.9, 0.08, dark, x, 1.45, 0); box(lf, 0.04, 0.9, 0.06, chrome, -s * (DOOR / 2 - 0.18), 1.2, 0.07); }
  // 큰 창 둘: 투명 유리(안이 그대로 보임) + 크롬 멀리언
  for (const s of [-1, 1]) { const cx = s * 7.6; plane(g, WX1 - WX0, WY1 - WY0, glass, cx, (WY0 + WY1) / 2, -0.05).renderOrder = 4;
    for (const y of [0.72, 3.38]) box(g, 7.8, 0.14, 0.16, chrome, cx, y, 0.06); for (const x of [-3.85, -1.3, 1.3, 3.85]) box(g, 0.1, 2.72, 0.14, chrome, cx + x, 2.05, 0.06); }
  // 거대한 볼링핀 둘(문 양옆 인도) + 지붕 위 핀·공 조형
  const bigG = pinGeo(5.2); bigG.deleteAttribute('color'); const posts = [], pW = M('#f7f5f0', { rough: 0.3 }), pR = M('#cc0000', { rough: 0.35 });
  const rAt = (gg, y) => { const p = gg.attributes.position; let best = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.08) best = Math.max(best, Math.hypot(p.getX(i), p.getZ(i))); return best; };
  for (const s of [-1, 1]) { const px = s * (W - 1.6), p = new THREE.Mesh(bigG, pW); p.position.set(px, 0, 0.95); p.castShadow = true; g.add(p); posts.push({ x: px, z: 0.95, r: 0.85 });
    for (const f of [0.64, 0.71]) { const y = f * 5.2, rr = rAt(bigG, y); const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.18, 28, 1, true), pR); ring.position.set(px, y, 0.95); g.add(ring); } }
  { const rg = pinGeo(4.2); rg.deleteAttribute('color'); for (const [x, rz] of [[-3.4, 0.12], [-2.2, -0.08]]) { const p = new THREE.Mesh(rg, pW); p.position.set(x, H + 0.35, -1.6); p.rotation.z = rz; g.add(p); for (const f of [0.64, 0.71]) { const y = f * 4.2, rr = rAt(rg, y); const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.15, 28, 1, true), pR); ring.position.set(0, y, 0); p.add(ring); } }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 20), M('#1a2fa8', { rough: 0.15, metal: 0.3 })); ball.position.set(1.0, H + 0.35 + 1.3, -1.8); ball.castShadow = true; g.add(ball);
    for (const [a, b] of [[0.35, 0.45], [0.1, 0.62], [0.55, 0.62]]) { const hole = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), M('#05060c')); const v = new THREE.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)).normalize(); hole.position.copy(v).multiplyScalar(1.302); hole.lookAt(v.clone().multiplyScalar(3)); ball.add(hole); }
    box(g, 9, 0.4, 3.2, dark, -0.8, H + 0.55, -1.7); }
  return { leaves, posts, halo: sHalo, bulbs };
}
const mk2 = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = true; o.receiveShadow = true; return o; };

function interior(g) {
  const rects = [], seats = [], colliders = [], glows = [];
  const IW = W - 0.46; // 실내 벽 면(구조 벽 안쪽 면보다 안)
  // 바닥: 앞 라운지는 우주 카펫, 레인 앞 어프로치는 메이플
  const carpet = M('#ffffff', { map: cosmicTex(), rough: 0.95 });
  const fl = plane(g, 2 * IW, -FOUL - 4.8, carpet, 0, 0.02, (-0.41 + FOUL + 4.4) / 2); fl.rotation.x = -Math.PI / 2;
  const app = M('#ffffff', { map: appTex(), rough: 0.22 });
  { const a = plane(g, 2 * IW, 4.4, app, 0, 0.024, FOUL + 2.2); a.rotation.x = -Math.PI / 2; app.map.wrapS = THREE.RepeatWrapping; app.map.repeat.set(6, 1); }
  // 천장: 짙은 남색 + 블랙라이트(보라) 줄 + 핀 쪽 LED 줄
  const ce = plane(g, 2 * IW, D - 0.8, M('#0c0e22', { emissive: '#0a0c1c', ei: 0.6 }), 0, H - 1.2, -D / 2); ce.rotation.x = Math.PI / 2;
  const blk = M('#ffffff', { emissive: '#9b6bff', ei: 2.4, tm: false });
  for (let z = -2.5; z > -27; z -= 3.6) plane(g, 2 * IW - 1, 0.12, blk, 0, H - 1.22, z).rotation.x = Math.PI / 2;
  // 벽: 남색 + 아래 형광 줄 둘
  const wallM = M('#16183a', { rough: 0.8 }), wallS = M('#1d2150', { rough: 0.8 });
  plane(g, D - 0.8, H - 1.2, wallM, -IW, (H - 1.2) / 2, -D / 2, Math.PI / 2); plane(g, D - 0.8, H - 1.2, wallM, IW, (H - 1.2) / 2, -D / 2, -Math.PI / 2);
  for (const s of [-1, 1]) { const IH = H - 1.2, seg = (a, b, y0, y1) => plane(g, b - a, y1 - y0, wallS, s * (a + b) / 2, (y0 + y1) / 2, -0.41, Math.PI);
    seg(DOOR, WX0, 0, IH); seg(WX1, W - 0.4, 0, IH); seg(WX0, WX1, 0, WY0); seg(WX0, WX1, WY1, IH); }
  plane(g, 2 * DOOR, H - 1.2 - 3.1, wallS, 0, 3.1 + (H - 1.2 - 3.1) / 2, -0.41, Math.PI);
  const nPink = M('#ffffff', { emissive: '#ff2fd6', ei: 2.2, tm: false }), nCyan = M('#ffffff', { emissive: '#00e5ff', ei: 2.2, tm: false });
  for (const s of [-1, 1]) { const x = s * (IW - 0.01); plane(g, D - 0.8, 0.06, nPink, x, 1.25, -D / 2, -s * Math.PI / 2); plane(g, D - 0.8, 0.06, nCyan, x, 1.45, -D / 2, -s * Math.PI / 2); }
  // 벽 네온 그림
  for (const [s, z, k] of [[-1, -14, 'pin'], [1, -14, 'ball'], [-1, -21, 'ball'], [1, -21, 'pin']]) plane(g, 3.6, 3.6, neonMat(neonArt(k)), s * (IW - 0.02), 3.6, z, -s * Math.PI / 2);
  // 레인·거터·캡핑
  const lane = new THREE.MeshStandardMaterial({ map: laneTex(), roughness: 0.12, metalness: 0.05 }), gut = M('#8d9196', { rough: 0.35, metal: 0.6, side: THREE.DoubleSide }), cap = M('#1b1d2e', { rough: 0.35, metal: 0.2 });
  const L = PIT + 0.3, lzMid = FOUL - L / 2;
  for (const lx of LANES) {
    const s = plane(g, 2 * LW, L, lane, lx, 0.06, lzMid); s.rotation.x = -Math.PI / 2;
    for (const sd of [-1, 1]) { const gg = new THREE.Mesh(new THREE.CylinderGeometry(GW / 2, GW / 2, L, 12, 1, true, -Math.PI / 2, Math.PI), gut); gg.rotation.x = Math.PI / 2; gg.position.set(lx + sd * (LW + GW / 2), 0.07, lzMid); g.add(gg); }
    box(g, 2 * (LW + GW), 0.02, 0.05, M('#1a0a04'), lx, 0.075, FOUL); // 파울 라인
    glows.push({ x: lx, y: 1.0, z: FOUL - HEAD, c: 1 });
  }
  const edges = [-IW, ...LANES.flatMap((lx) => [lx - LW - GW, lx + LW + GW]), IW];
  for (let i = 0; i < edges.length; i += 2) { const x0 = edges[i], x1 = edges[i + 1]; box(g, x1 - x0, 0.24, L + 0.3, cap, (x0 + x1) / 2, 0.12, lzMid); plane(g, L + 0.3, 0.04, i % 4 ? nPink : nCyan, (x0 + x1) / 2, 0.245, lzMid, 0).rotation.set(-Math.PI / 2, 0, Math.PI / 2); }
  rects.push(Fm.rectW(-W, W, -D, FOUL + 0.05));
  // 핀 덱 뒤: 검은 피트·기계 벽, 위에 네온 마스킹 유닛(레인 번호)
  box(g, 2 * IW, 0.05, 3.0, M('#05050a'), 0, 0.03, FOUL - PIT - 1.4);
  box(g, 2 * IW, H - 1.2, 0.2, M('#07070d'), 0, (H - 1.2) / 2, FOUL - PIT - 3);
  const mask = tex(2048, 320, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#120a3a'); gr.addColorStop(1, '#05030f'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    const r = rng(9); for (let i = 0; i < 120; i++) { x.fillStyle = ['#ff2fd6', '#00e5ff', '#39ff14', '#ffe600'][i % 4]; x.globalAlpha = 0.4 + r() * 0.6; x.beginPath(); x.arc(r() * w, r() * h * 0.8, 1 + r() * 2.5, 0, 7); x.fill(); } x.globalAlpha = 1;
    for (let i = 0; i < 6; i++) { const cx = ((LANES[i] + IW) / (2 * IW)) * w; x.shadowColor = '#00e5ff'; x.shadowBlur = 24; x.strokeStyle = i % 2 ? '#ff2fd6' : '#00e5ff'; x.lineWidth = 8; x.beginPath(); x.arc(cx, h * 0.45, 92, 0, 7); x.stroke(); x.shadowBlur = 0;
      x.fillStyle = '#ffffff'; x.font = '900 120px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx, h * 0.47); }
    for (let i = 0; i < 80; i++) { x.fillStyle = `hsl(${i * 13},100%,62%)`; x.fillRect(i * w / 80 + 4, h - 18, w / 80 - 8, 10); } });
  plane(g, 2 * IW, 2.8, new THREE.MeshBasicMaterial({ map: mask, toneMapped: false }), 0, H - 1.2 - 1.45, FOUL - HEAD + 0.6);
  box(g, 2 * IW, 0.1, 0.4, M('#ffffff', { emissive: '#bfe1ff', ei: 2.2, tm: false }), 0, H - 1.2 - 2.9, FOUL - HEAD + 0.5);
  // 레인 앞: 접근 원·점수 모니터
  const ringM = new THREE.MeshBasicMaterial({ color: '#2f7bff', transparent: true, opacity: 0.7, depthWrite: false });
  const monitors = [];
  LANES.forEach((lx) => {
    const rg = new THREE.Mesh(new THREE.RingGeometry(APP.r - 0.08, APP.r, 48), ringM); rg.rotation.x = -Math.PI / 2; rg.position.set(lx, 0.035, APP.lz); g.add(rg);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const mon = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.85), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })); mon.position.set(lx, 3.6, FOUL + 0.66); g.add(mon);
    box(g, 3.52, 0.97, 0.1, M('#0b0b10', { rough: 0.3, metal: 0.4 }), lx, 3.6, FOUL + 0.6); box(g, 0.06, H - 1.2 - 4.05, 0.06, M('#222'), lx, (H - 1.2 + 4.05) / 2, FOUL + 0.55);
    monitors.push({ cv, ct, mon });
  });
  // 레인 둘마다: 둥근 볼 리턴(공 일곱) + C자 성형 소파 + 가운데 탁자 + 점수 콘솔
  const sofa = M('#1f5fbf', { rough: 0.45 }), sofa2 = M('#ff2f6d', { rough: 0.45 }), shell = M('#f1f1f6', { rough: 0.3 }), ballCols = ['#1a3f9c', '#7a1fa2', '#0f6b4b', '#c0392b', '#f1c232', '#ff6ec7', '#111111'];
  PAIRS.forEach(([px, i]) => {
    // 볼 리턴: 레인 사이 캡핑 위 어프로치 쪽
    const rz = -7.0;
    box(g, 0.9, 0.5, 2.2, M('#2a2d3a', { rough: 0.35, metal: 0.4 }), px, 0.25, rz);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), M('#cc0000', { rough: 0.2, metal: 0.3 })); hood.scale.set(0.85, 0.9, 1.1); hood.position.set(px, 0.5, rz - 0.75); g.add(hood);
    for (const s of [-1, 1]) box(g, 0.05, 0.06, 2.0, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), px + s * 0.27, 0.56, rz + 0.1);
    for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(R, 18, 12), M(ballCols[(i * 3 + k) % 7], { rough: 0.12, metal: 0.25 })); b.position.set(px, 0.53 + R * 0.75, rz - 0.15 + k * 0.17 - 0.3 + (k > 3 ? 0 : 0)); b.position.z = rz - 0.25 + k * (1.3 / 6); if (k % 2) b.position.x += 0.0; g.add(b); }
    colliders.push({ ...Fm.toW(px, rz - 0.3), r: 0.6 }, { ...Fm.toW(px, rz + 0.6), r: 0.5 });
    // 점수 콘솔(받침 + 기운 화면)
    const cz = -5.0; cyl(g, 0.12, 0.2, 0.9, M('#2a2d3a', { metal: 0.5, rough: 0.35 }), px, 0.45, cz, 14);
    { const sc = box(g, 0.7, 0.45, 0.05, M('#0b0b10'), px, 1.05, cz); sc.rotation.x = -0.5; const scr = plane(g, 0.62, 0.38, M('#ffffff', { emissive: '#3ba0ff', ei: 1.4, tm: false }), px, 1.05, cz + 0.03); scr.rotation.x = -0.5; scr.position.y += 0.012; }
    colliders.push({ ...Fm.toW(px, cz), r: 0.35 });
    // C자 소파(레인 쪽이 열림): 등받이·방석을 호로 쓸어 만든 한 덩어리 + 가운데 둥근 탁자
    const oz = -2.65, Rr = 1.55, a0 = 0.25 * Math.PI, a1 = 1.75 * Math.PI; // 각도 0 = 레인 쪽(-z)
    const m = i === 1 ? sofa2 : sofa;
    const base = new THREE.Mesh(new THREE.TorusGeometry(Rr, 0.33, 12, 48, a1 - a0), M('#0d1530', { rough: 0.5 })); base.rotation.set(Math.PI / 2, 0, -Math.PI / 2 + a0); base.scale.set(1, 1, 0.55); base.position.set(px, 0.2, oz); g.add(base);
    const cush = new THREE.Mesh(new THREE.TorusGeometry(Rr, 0.36, 14, 56, a1 - a0), m); cush.rotation.copy(base.rotation); cush.scale.set(1, 1, 0.35); cush.position.set(px, 0.44, oz); g.add(cush);
    const back = new THREE.Mesh(new THREE.TorusGeometry(Rr + 0.36, 0.16, 12, 56, a1 - a0), m); back.rotation.copy(base.rotation); back.scale.set(1, 1, 2.4); back.position.set(px, 0.78, oz); g.add(back);
    for (const a of [a0, a1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), m); e.scale.set(1, 0.55, 1); const ang = a - Math.PI / 2; e.position.set(px + Math.cos(ang) * Rr * 0 + Math.sin(a) * Rr, 0.44, oz - Math.cos(a) * Rr); g.add(e); }
    const tb = cyl(g, 0.42, 0.42, 0.05, shell, px, 0.6, oz, 28); void tb; cyl(g, 0.06, 0.18, 0.58, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), px, 0.29, oz, 14);
    for (const [cx, col] of [[-0.15, '#ff9a3c'], [0.18, '#e8e2d0']]) cyl(g, 0.05, 0.04, 0.13, M(col, { rough: 0.3 }), px + cx, 0.69, oz + 0.08, 12);
    colliders.push({ ...Fm.toW(px, oz), r: 0.6 });
    const n = 6; for (let k = 0; k < n; k++) { const a = a0 + (k + 0.5) * (a1 - a0) / n, lx = px + Math.sin(a) * Rr, lz = oz - Math.cos(a) * Rr;
      seats.push({ id: `bw:${i}:${k}`, ...Fm.toW(lx, lz), ry: Fm.ryW(Math.atan2(px - lx, oz - lz)), out: 0.55 });
      colliders.push({ ...Fm.toW(px + Math.sin(a) * (Rr + 0.3), oz - Math.cos(a) * (Rr + 0.3)), r: 0.35, bench: true }); }
  });
  // 왼쪽 앞: 신발 대여 카운터(빨강·크롬) + 뒤 칸칸 신발장 + 위 네온 SHOES
  { const cx = -IW + 2.6, cz = -1.6;
    box(g, 3.6, 1.05, 0.7, M('#cc0000', { rough: 0.35 }), cx, 0.525, cz); box(g, 3.7, 0.06, 0.8, M('#f4f1ea', { rough: 0.3 }), cx, 1.08, cz); box(g, 3.62, 0.05, 0.72, nCyan, cx, 0.12, cz);
    rects.push(Fm.rectW(-IW, cx + 1.85, cz - 0.4, -0.4));
    const shoe = tex(512, 256, (x, w, h) => { x.fillStyle = '#2a1a10'; x.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) { x.fillStyle = '#140c06'; x.fillRect(c * w / 10 + 3, r * h / 4 + 3, w / 10 - 6, h / 4 - 6); const col = ['#cc0000', '#1f5fbf', '#f1c232', '#ffffff', '#39a845'][(r * 3 + c) % 5]; x.fillStyle = col; x.fillRect(c * w / 10 + 9, r * h / 4 + h / 8, w / 10 - 18, h / 16); x.fillStyle = '#f4f1ea'; x.fillRect(c * w / 10 + 9, r * h / 4 + h / 8 + h / 16, w / 10 - 18, h / 40); } });
    plane(g, 3.6, 1.8, M('#ffffff', { map: shoe, rough: 0.8 }), cx, 2.25, -0.43, Math.PI);
    const st = textTex('SHOES', { w: 512, h: 128, font: '900 96px "Arial Black", Impact, sans-serif', color: '#ffffff', stroke: '#ff2fd6', sw: 14 }); plane(g, 2.4, 0.6, new THREE.MeshBasicMaterial({ map: st, transparent: true, toneMapped: false }), cx, 3.6, -0.44, Math.PI); }
  // 오른쪽 앞: 스낵 바(네온 메뉴판·스툴)
  { const cx = IW - 2.6, cz = -1.8;
    box(g, 3.6, 1.05, 0.7, M('#1f5fbf', { rough: 0.35 }), cx, 0.525, cz); box(g, 3.7, 0.06, 0.8, M('#f4f1ea', { rough: 0.3 }), cx, 1.08, cz); box(g, 3.62, 0.05, 0.72, nPink, cx, 0.12, cz);
    rects.push(Fm.rectW(cx - 1.85, IW, cz - 0.4, -0.4));
    for (const [x, c] of [[-1.1, '#d9531e'], [0, '#e8d8a8'], [1.1, '#6b3a1e']]) { cyl(g, 0.14, 0.14, 0.2, M(c, { rough: 0.5 }), cx + x, 1.21, cz, 14); }
    const menu = tex(512, 256, (x, w, h) => { x.fillStyle = '#06061a'; x.fillRect(0, 0, w, h); x.shadowBlur = 16; x.textAlign = 'left'; x.textBaseline = 'middle';
      x.shadowColor = '#ffe600'; x.fillStyle = '#ffe600'; x.font = '900 44px "Arial Black", Impact, sans-serif'; x.fillText('SNACK BAR', 24, 40);
      x.font = '700 30px Inter, sans-serif'; [['HOT DOG', '#ff2fd6'], ['NACHOS', '#00e5ff'], ['POPCORN', '#39ff14'], ['SODA', '#ff6a00']].forEach(([t, c], i) => { x.shadowColor = c; x.fillStyle = c; x.fillText(t, 24 + (i % 2) * 250, 110 + Math.floor(i / 2) * 60); }); });
    plane(g, 3.2, 1.6, new THREE.MeshBasicMaterial({ map: menu, toneMapped: false }), cx, 2.6, -0.43, Math.PI);
    for (const x of [-1.2, 0, 1.2]) { cyl(g, 0.22, 0.22, 0.08, M('#cc0000', { rough: 0.35 }), cx + x, 0.78, cz - 0.75, 18); cyl(g, 0.04, 0.16, 0.74, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), cx + x, 0.37, cz - 0.75, 12); colliders.push({ ...Fm.toW(cx + x, cz - 0.75), r: 0.25 }); } }
  // 오락기 둘(문 양옆 벽)
  for (const [x, c] of [[-4.0, '#7a1fa2'], [4.0, '#0f6b4b']]) {
    const ag = new THREE.Group(); ag.position.set(x, 0, -0.95); g.add(ag);
    box(ag, 0.85, 1.9, 0.75, M(c, { rough: 0.4 }), 0, 0.95, 0); const sc = box(ag, 0.7, 0.55, 0.05, M('#ffffff', { emissive: x < 0 ? '#ff2fd6' : '#00e5ff', ei: 1.3, tm: false }), 0, 1.45, -0.36); sc.rotation.x = 0.2;
    box(ag, 0.86, 0.2, 0.5, M('#111'), 0, 1.0, -0.5); for (const k of [-0.15, 0.1, 0.25]) cyl(ag, 0.03, 0.03, 0.05, M(['#cc0000', '#f1c232', '#1f5fbf'][Math.round((k + 0.15) * 7) % 3]), k, 1.12, -0.52, 10);
    box(ag, 0.9, 0.3, 0.78, M('#111'), 0, 2.05, 0); box(ag, 0.8, 0.2, 0.02, M('#ffffff', { emissive: '#ffe600', ei: 1.6, tm: false }), 0, 2.05, -0.4);
    colliders.push({ ...Fm.toW(x, -0.95), r: 0.55 });
  }
  // 옆벽 볼 랙(3단 레일 위 색 공) — 라운지 양옆
  for (const s of [-1, 1]) { const x = s * (IW - 0.35);
    for (let lv = 0; lv < 3; lv++) { box(g, 0.5, 0.05, 3.4, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), x, 0.45 + lv * 0.5, -5.6); for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(R * 0.9, 14, 10), M(ballCols[(k + lv * 2 + (s > 0 ? 3 : 0)) % 7], { rough: 0.12, metal: 0.2 })); b.position.set(x, 0.47 + lv * 0.5 + R * 0.9, -7.15 + k * 0.39); g.add(b); } }
    for (const z of [-7.3, -3.9]) box(g, 0.5, 1.6, 0.06, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), x, 0.8, z);
    rects.push(Fm.rectW(s < 0 ? -IW : IW - 0.65, s < 0 ? -IW + 0.65 : IW, -7.4, -3.8)); }
  return { rects, seats, colliders, glows, monitors };
}

export function buildBowling(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(BW.x, 0, BW.Z0); statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); scene.add(dyn);
  const ex = exterior(ext, dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'bowling'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner);
  const monitors = inn.monitors; for (const m of monitors) inner.remove(m.mon);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  for (const m of monitors) room.add(m.mon);
  // 움직이는 것: 핀 60개·공 6개
  const pg = pinGeo(0.5 * K), live = new THREE.Group(); room.add(live);
  const lanes = LANES.map((lx, i) => {
    const pins = SPOTS.map(() => { const m = new THREE.Mesh(pg, pinMat); m.castShadow = true; live.add(m); return m; });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), M(['#1a3f9c', '#7a1fa2', '#0f6b4b', '#b3262f', '#f1c232', '#ff6ec7'][i], { rough: 0.12, metal: 0.25 })); ball.castShadow = true; ball.visible = false; scene.add(ball);
    return { i, lx, pins, ball, mon: monitors[i] };
  });
  const out = { seats: inn.seats, colliders: [...inn.colliders, ...ex.posts.map((p) => ({ ...Fm.toW(p.x, p.z), r: p.r }))], rects: [...Fm.wallRects(), ...inn.rects], labels: [{ n: '볼링장', ...Fm.toW(0, -D / 2) }], rooms: [room] };
  out.clampWalk = Fm.clampWalk; out.inside = Fm.inside; out.camBox = Fm.camBox; out.Fm = Fm; out.lanes = lanes;
  out.showNear = (cx, cz) => { const v = Math.hypot(cx - BW.x, cz - (BW.Z0 - D / 2)) < 90; room.visible = v; for (const l of lanes) if (!v) l.ball.visible = false; };
  let open = 0, ft = 0;
  out.update = (t, dt, P) => {
    ft += dt;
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
export function startRoll(standing, { u0, ang, spd, hook }) {
  const pins = SPOTS.map(([u, v], k) => ({ u, v, vu: 0, vv: 0, up: !!(standing >> k & 1), down: false, gone: !(standing >> k & 1), ax: 0, tilt: 0, su: u, sv: v }));
  return { u: u0, v: 0, vu: spd * Math.sin(ang), vv: spd * Math.cos(ang), hook, t: 0, gut: false, pins, hit: false, end: false, inPit: 0 };
}
const DT = 1 / 240;
function step(s) {
  s.t += DT;
  if (!s.inPit) {
    if (!s.gut && s.v > 4 && s.v < HEAD - 1) s.vu += s.hook * 0.15 * K * DT;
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
        if (rel > 0) { const mb = 6, mp = 1.5, j = (1.6 * rel) / (1 / mb + 1 / mp); s.vu -= j / mb * nu; s.vv -= j / mb * nv; p.vu += j / mp * nu; p.vv += j / mp * nv; s.hit = s.hit || s.t; }
        const pen = R + PR - d; p.u += nu * pen; p.v += nv * pen;
      }
    }
    p.u += p.vu * DT; p.v += p.vv * DT; const f = Math.exp(-(p.down ? 2.2 : 3.5) * DT); p.vu *= f; p.vv *= f;
    if (!p.down && (Math.hypot(p.vu, p.vv) > 0.35 || Math.hypot(p.u - p.su, p.v - p.sv) > 0.1 * K)) { p.down = true; p.ax = Math.atan2(p.vu, p.vv); }
    if (p.down) p.tilt = Math.min(Math.PI / 2, p.tilt + DT * 7);
    if (p.v > PIT + 0.2 || Math.abs(p.u) > LW + GW) { p.gone = true; p.down = true; }
  }
  for (let a = 0; a < s.pins.length; a++) { const A = s.pins[a]; if (A.gone) continue; for (let b = a + 1; b < s.pins.length; b++) { const B = s.pins[b]; if (B.gone) continue; // 핀-핀
    const du = B.u - A.u, dv = B.v - A.v, d = Math.hypot(du, dv), rr = A.down && B.down ? PR * 2 : A.down || B.down ? PR * 2.5 : PR * 2;
    if (d < rr && d > 1e-6) { const nu = du / d, nv = dv / d, rel = (A.vu - B.vu) * nu + (A.vv - B.vv) * nv; if (rel > 0) { const j = rel * 0.85; A.vu -= j * nu; A.vv -= j * nv; B.vu += j * nu; B.vv += j * nv; } const pen = (rr - d) / 2; A.u -= nu * pen; A.v -= nv * pen; B.u += nu * pen; B.v += nv * pen; } } }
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
function drawBoard(mon, name, rolls, standing, owned) {
  const { cv, ct } = mon, x = cv.getContext('2d'), w = cv.width, h = cv.height;
  x.fillStyle = '#0b1a3d'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#1f5fbf'; x.fillRect(0, 0, w, 56);
  x.fillStyle = '#fff'; x.font = '800 36px Inter, "Asta Sans", sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'left';
  x.fillText(owned ? name : 'Step on the blue circle to bowl', 18, 30);
  const sc = scores(rolls), mk = marks(rolls), tot = sc.length ? sc[sc.length - 1] : 0;
  x.textAlign = 'right'; x.fillText(owned ? String(tot) : '', w - 18, 30);
  const fw = (w - 36) / 10.6, y0 = 70;
  for (let f = 0; f < 10; f++) {
    const fx = 18 + f * fw, ww = f === 9 ? fw * 1.6 : fw;
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 2; x.strokeRect(fx, y0, ww, h - y0 - 14);
    x.fillStyle = 'rgba(255,255,255,.5)'; x.font = '600 18px Inter, sans-serif'; x.textAlign = 'left'; x.fillText(String(f + 1), fx + 6, y0 + 14);
    const balls = mk[f] || [], nb = f === 9 ? 3 : 2, bw = ww / (f === 9 ? 3 : 2.4);
    for (let b = 0; b < nb; b++) { const bx = fx + ww - (nb - b) * bw; x.strokeRect(bx, y0, bw, 46); const v = f === 9 ? balls[b] : balls[b]; if (v) { x.fillStyle = v === 'X' ? '#f1c232' : v === '/' ? '#6aa84f' : '#fff'; x.font = '800 30px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(v, bx + bw / 2, y0 + 25); } }
    if (sc[f] != null) { x.fillStyle = '#fff'; x.font = '800 40px Inter, sans-serif'; x.textAlign = 'center'; x.fillText(String(sc[f]), fx + ww / 2, y0 + 110); }
  }
  // 남은 핀 표시(작은 삼각형)
  ct.needsUpdate = true;
}

// ── 레인 상태·입력·P2P ──
export function createBowling({ shop, P, me, net, sound, controls, aimDir, handPos, toast, nameOf }) {
  const Fm = shop.Fm, v3 = new THREE.Vector3();
  const L = shop.lanes.map((l) => ({ ...l, owner: null, name: '', heard: 0, rolls: [], standing: ALL, sim: null, pend: null, settle: 0, lastShow: '' }));
  const myLane = () => L.find((l) => l.owner === me.uid) || null;
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:50%;bottom:112px;transform:translateX(-50%);width:220px;height:12px;border-radius:7px;background:rgba(0,0,0,.35);overflow:hidden;display:none;z-index:30';
  const fill = document.createElement('div'); fill.style.cssText = 'height:100%;width:0;background:linear-gradient(90deg,#6aa84f,#f1c232,#cc0000)'; bar.appendChild(fill); document.body.appendChild(bar);
  let charge = null, hbT = 0, awayT = 0;
  const lzOf = (v) => FOUL - v;
  const inCircle = (l) => { const p = Fm.toL(P.x, P.z); return Math.hypot(p.lx - l.lx, p.lz - APP.lz) < APP.r && !P.sit && P.bike == null; };
  function redraw(l) { const key = `${l.owner}|${l.name}|${l.rolls.join(',')}`; if (key === l.lastShow) return; l.lastShow = key; drawBoard(l.mon, l.name, l.rolls, l.standing, !!l.owner); }
  function setPins(l, standing) { l.standing = standing; l.pins.forEach((m, k) => { const [u, v] = SPOTS[k]; m.visible = !!(standing >> k & 1); m.position.set(l.lx + u, 0.07, lzOf(v)); m.rotation.set(0, 0, 0); }); }
  for (const l of L) { setPins(l, ALL); redraw(l); }
  const send = (m) => net.broadcast({ t: 'bowl', ...m });
  function own(l) { l.owner = me.uid; l.name = nameOf(me.uid); l.rolls = []; setPins(l, ALL); l.heard = performance.now(); send({ a: 'own', l: l.i, name: l.name }); redraw(l); toast?.('레인 ' + (l.i + 1) + ' — 꾹 눌렀다 떼서 굴리기'); }
  function free(l, tell = true) { if (tell) send({ a: 'free', l: l.i }); l.owner = null; l.name = ''; l.rolls = []; l.sim = null; l.ball.visible = false; setPins(l, ALL); redraw(l); }
  function launch(l, prm) {
    l.sim = startRoll(l.standing, prm); l.pend = null; l.settle = 0;
    const w = Fm.toW(l.lx, FOUL); sound.bowlRoll?.(w.x, 0.3, w.z, Math.min(4, PIT / Math.max(3, prm.spd) + 0.4));
  }
  function finish(l) { // 굴림이 끝남: 주인이면 점수 정해 보냄
    const s = l.sim; l.sim = null; l.ball.visible = false;
    if (l.owner === me.uid) {
      const after = standingOf(s), k = popCount(l.standing) - popCount(after); l.rolls.push(Math.max(0, k));
      let st = status(l.rolls), next = after;
      if (st.over) { const sc = scores(l.rolls); toast?.(`게임 끝! ${sc[sc.length - 1] ?? 0}점`); l.over = performance.now(); next = ALL; }
      else if (st.fresh) next = ALL;
      if (k === 10 && popCount(l.standing) === 10) toast?.('STRIKE!'); else if (after === 0 && k > 0) toast?.('SPARE!');
      send({ a: 'res', l: l.i, r: l.rolls, s: next }); applyRes(l, l.rolls, next);
    } else if (l.pend) { applyRes(l, l.pend.r, l.pend.s); l.pend = null; }
  }
  function applyRes(l, rolls, s) { l.rolls = rolls.slice(0, 21); setTimeout(() => { if (!l.sim) setPins(l, s); }, 700); l.standing = s; redraw(l); if (l.owner === me.uid && l.over) { l.over = 0; setTimeout(() => { if (l.owner === me.uid && !l.sim && status(l.rolls).over) { l.rolls = []; redraw(l); send({ a: 'hb', l: l.i, r: [], s: ALL, name: l.name }); } }, 6000); } }
  // 공·핀 그리기
  function draw(l) {
    const s = l.sim;
    if (s) {
      l.ball.visible = true; l.ball.position.set(Fm.toW(l.lx + s.u, 0).x, s.inPit ? -0.2 : s.gut ? R - 0.05 : R + 0.07, Fm.toW(0, lzOf(s.v)).z); l.ball.rotation.x = -s.v / R;
      s.pins.forEach((p, k) => { const m = l.pins[k]; if (!p.up) return; m.visible = !p.gone || p.v < PIT + 1.2; m.position.set(l.lx + p.u, 0.07 + Math.sin(p.tilt) * PR - (p.gone ? 0.25 : 0), lzOf(p.v)); m.rotation.set(-Math.cos(p.ax) * p.tilt, 0, -Math.sin(p.ax) * p.tilt); });
    } else if (l.owner) {
      const h = handPos(l.owner, v3); l.ball.visible = !!h; if (h) l.ball.position.set(h.x, h.y, h.z);
    } else l.ball.visible = false;
  }
  shop.tick = (dt) => {
    const now = performance.now();
    for (const l of L) {
      if (l.owner && l.owner !== me.uid && now - l.heard > 5000) free(l, false);
      if (l.sim) { const hadHit = l.sim.hit; advance(l.sim, dt); if (!hadHit && l.sim.hit) { const w = Fm.toW(l.lx, lzOf(HEAD)); sound.pins?.(w.x, 0.3, w.z, Math.min(1, Math.hypot(l.sim.vu, l.sim.vv) / 9 + 0.3)); } if (l.sim.end) finish(l); }
      draw(l); redraw(l);
    }
    // 내 레인 잡기·놓기
    const mine = myLane();
    if (!mine) { for (const l of L) if (!l.owner && inCircle(l)) { own(l); break; } }
    else {
      const p = Fm.toL(P.x, P.z), near = Math.hypot(p.lx - mine.lx, p.lz - APP.lz) < 3.2 && Fm.inside(P.x, P.z);
      awayT = near ? 0 : awayT + dt; if (awayT > 2) { free(mine); awayT = 0; charge = null; }
      hbT -= dt; if (hbT <= 0) { hbT = 1; send({ a: 'hb', l: mine.i, r: mine.rolls, s: mine.standing, name: mine.name }); }
    }
    if (charge != null) { charge = Math.min(1, charge + dt / 1.1); fill.style.width = (charge * 100).toFixed(0) + '%'; }
    bar.style.display = charge != null ? 'block' : 'none';
  };
  return {
    canBowl() { const l = myLane(); return !!(l && !l.sim && inCircle(l) && !status(l.rolls).over); },
    press() { charge = 0; },
    release() {
      const l = myLane(); const c = charge; charge = null; if (c == null || !l || l.sim) return;
      const d = aimDir(); let ang = Math.atan2(d.x, -d.z); if (Fm.rot) ang = -ang; ang = Math.max(-0.045, Math.min(0.045, ang));
      const pl = Fm.toL(P.x, P.z), u0 = Math.max(-LW + 0.16 * K, Math.min(LW - 0.16 * K, pl.lx - l.lx));
      const prm = { u0: +u0.toFixed(3), ang: +ang.toFixed(4), spd: +(4.5 + c * 6.5).toFixed(2), hook: Math.max(-1, Math.min(1, controls.I.mx || 0)) };
      send({ a: 'roll', l: l.i, s: l.standing, ...prm }); launch(l, prm);
    },
    hint() { const l = myLane(); if (!l) return null; if (l.sim) return ''; if (!inCircle(l)) return null; return status(l.rolls).over ? '게임 끝 — 잠시 뒤 새 게임' : 'Hold click  Power   Release  Roll   A/D  Hook'; },
    onMessage(uid, m) {
      const l = L[m.l | 0]; if (!l || typeof m.a !== 'string') return;
      if (m.a === 'own' || m.a === 'hb') {
        if (l.owner === me.uid && uid !== me.uid) { if (uid < me.uid) { l.owner = null; toast?.('다른 사람이 먼저 레인을 잡았어요'); } else return; }
        l.owner = uid; l.name = String(m.name || nameOf(uid)).slice(0, 24); l.heard = performance.now();
        if (Array.isArray(m.r) && !l.sim) { l.rolls = m.r.slice(0, 21).map((v) => Math.max(0, Math.min(10, v | 0))); if (Number.isInteger(m.s)) setPins(l, m.s & ALL); }
        if (m.a === 'own') { l.rolls = []; setPins(l, ALL); }
        redraw(l);
      } else if (m.a === 'free' && l.owner === uid) free(l, false);
      else if (m.a === 'roll' && l.owner === uid) { if (Number.isInteger(m.s)) l.standing = m.s & ALL; launch(l, { u0: +m.u0 || 0, ang: Math.max(-0.1, Math.min(0.1, +m.ang || 0)), spd: Math.max(2, Math.min(12, +m.spd || 6)), hook: Math.max(-1, Math.min(1, +m.hook || 0)) }); l.heard = performance.now(); }
      else if (m.a === 'res' && l.owner === uid && Array.isArray(m.r)) { const r = m.r.slice(0, 21).map((v) => Math.max(0, Math.min(10, v | 0))), s = (m.s | 0) & ALL; if (l.sim) l.pend = { r, s }; else applyRes(l, r, s); }
    },
    get lanes() { return L; },
  };
}
