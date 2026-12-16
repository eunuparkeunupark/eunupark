// 볼링장 BOWLING(북쪽 줄 lots 'bowling', 앞면이 공원). 시안대로:
// 바깥: 빨간 벽돌, 위에 파란 테두리 흰 BOWLING, 그 아래 흰 물결(스캘럽) 띠, 갈색 세로 기둥 둘 사이 통유리 2짝 문(다가가면 열림), 양옆에 거대한 흰 볼링핀(빨간 띠 둘).
// 안: 베이지 바닥, 나무결 레인 4개(양옆 회색 거터), 끝에 핀 10개·검은 피트·LED 띠, 레인 앞마다 공 굴러오는 곳(볼 리턴)·갈색 탁자·파란 둥근 소파(앉기).
// 플레이: 레인 앞 원(파란 고리)에 서면 그 레인을 잡고, 꾹 눌러 힘을 모았다가 떼면 카메라가 보는 쪽으로 굴림(떼는 순간 A/D 를 누르고 있으면 그쪽으로 휨).
// 물리는 2D(공·핀 원판 충돌, 마찰, 거터, 피트)이고 발사 값(lane·u0·각·속도·훅·남은 핀)만 P2P 로 보내 모두가 같은 계산을 돌린다. 결과(쓰러진 핀·점수)는 레인 주인이 정해 보낸다.
// 10프레임 점수(스트라이크·스페어·10프레임 보너스)는 레인 위 모니터 캔버스에. P2P {t:'bowl', a:'own'|'hb'|'free'|'roll'|'res'}.
import * as THREE from 'three';
import { PARK } from './map.js';
import { flatten } from './aquarium.js';
import { lotMid } from './lots.js';
import { brick, box as fbox } from './facade.js';
import { tex, M, box, cyl, plane, textTex, frame } from './bkit.js';

const W = 14, D = 34, H = 7.5, DOOR = 1.3;
const BW = { x: lotMid('bowling'), Z0: -(PARK.z1 + 24.5) };
const Fm = frame({ x: BW.x, Z0: BW.Z0, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: H - 1.2 });
// 레인(local): 가운데 x, 표면 반폭 LW, 거터 GW. v = 파울 라인에서 핀 쪽 거리(lz = FOUL - v)
export const LANES = [-4.8, -1.6, 1.6, 4.8];
const LW = 0.68, GW = 0.2, FOUL = -10, HEAD = 16, PS = 0.4, ROW = 0.346, PIT = 17.7, R = 0.14, PR = 0.08;
const APP = { lz: -8.4, r: 0.95 };
const SPOTS = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) SPOTS.push([(k - r / 2) * PS, HEAD + r * ROW]);
const ALL = 1023;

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
const laneTex = () => tex(256, 1024, (x, w, h) => {
  for (let i = 0; i < 39; i++) { const c = 200 + ((i * 37) % 23) - 10; x.fillStyle = `rgb(${c + 25},${c - 18},${c - 75})`; x.fillRect(i * w / 39, 0, w / 39 + 1, h); x.fillStyle = 'rgba(80,40,10,.25)'; x.fillRect(i * w / 39, 0, 1, h); }
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, 0, w, h);
  // 화살표(타깃)·점
  x.fillStyle = '#5a2a12'; for (let k = 0; k < 7; k++) { const cx = w / 2 + (k - 3) * w / 8, cy = h * 0.72 - Math.abs(k - 3) * 22; x.beginPath(); x.moveTo(cx, cy - 18); x.lineTo(cx - 7, cy + 8); x.lineTo(cx + 7, cy + 8); x.fill(); }
  for (let k = 0; k < 10; k++) { x.beginPath(); x.arc(w / 2 + (k - 4.5) * w / 11, h * 0.93, 3, 0, 7); x.fill(); }
});

function exterior(g, dyn) {
  const wall = brick('#b3342a', '#d7cbbd'), white = M('#ffffff', { rough: 0.5 }), wood = M('#6b3f22', { rough: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe6f0', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.28, depthWrite: false });
  const bx = (w, h, d, m, x, y, z) => fbox(g, w, h, d, m, x, y, z);
  // 벽: 앞(문 자리 비움)·옆·뒤
  bx(W - DOOR, H, 0.4, wall, -(DOOR + W) / 2, H / 2, -0.2); bx(W - DOOR, H, 0.4, wall, (DOOR + W) / 2, H / 2, -0.2);
  bx(2 * DOOR, H - 3.1, 0.4, wall, 0, 3.1 + (H - 3.1) / 2, -0.2);
  bx(0.4, H, D, wall, -W + 0.2, H / 2, -D / 2); bx(0.4, H, D, wall, W - 0.2, H / 2, -D / 2); bx(2 * W, H, 0.4, wall, 0, H / 2, -D + 0.2);
  box(g, 2 * W + 0.3, 0.35, D + 0.3, M('#e9e2d8'), 0, H + 0.17, -D / 2);
  box(g, 2 * W + 0.2, 0.3, 0.5, M('#efe9de'), 0, H - 0.1, 0.05);
  // BOWLING(흰 글자 + 파란 테두리)
  const t = textTex('BOWLING', { w: 1024, h: 220, font: '900 168px "Arial Black", Impact, "Inter", sans-serif', color: '#ffffff', stroke: '#1f5fbf', sw: 26 });
  plane(g, 13, 2.8, new THREE.MeshBasicMaterial({ map: t, transparent: true }), 0, 5.75, 0.03);
  // 흰 물결 띠(반원 줄)
  const sc = new THREE.Shape(); const N = 22, w0 = 2 * W - 1.2, sw0 = w0 / N;
  sc.moveTo(-w0 / 2, 0.45); for (let i = 0; i < N; i++) { const x0 = -w0 / 2 + i * sw0; sc.absarc(x0 + sw0 / 2, 0, sw0 / 2, Math.PI, 0, true); } sc.lineTo(w0 / 2, 0.45); sc.lineTo(-w0 / 2, 0.45);
  const sg = new THREE.Mesh(new THREE.ExtrudeGeometry(sc, { depth: 0.08, bevelEnabled: false }), white); sg.position.set(0, 4.05, 0.02); g.add(sg);
  // 갈색 기둥 둘 + 문틀 + 통유리
  for (const s of [-1, 1]) { box(g, 0.5, 4.0, 0.5, wood, s * (DOOR + 0.25), 2.0, 0.1); box(g, 0.62, 0.15, 0.62, wood, s * (DOOR + 0.25), 4.02, 0.1); }
  box(g, 2 * DOOR + 0.2, 0.2, 0.3, wood, 0, 3.0, 0.05);
  const leaves = [];
  for (const s of [-1, 1]) { const lf = new THREE.Group(); lf.position.set(s * DOOR / 2, 0, -0.2); dyn.add(lf); leaves.push({ g: lf, s });
    box(lf, DOOR, 2.9, 0.06, glass, 0, 1.45, 0).renderOrder = 4; for (const y of [0.05, 2.85]) box(lf, DOOR, 0.1, 0.08, M('#2b2b2b', { metal: 0.6, rough: 0.35 }), 0, y, 0); for (const x of [-DOOR / 2 + 0.05, DOOR / 2 - 0.05]) box(lf, 0.1, 2.9, 0.08, M('#2b2b2b', { metal: 0.6, rough: 0.35 }), x, 1.45, 0); box(lf, 0.04, 0.6, 0.06, M('#c9cfd4', { metal: 0.9, rough: 0.2 }), -s * (DOOR / 2 - 0.18), 1.2, 0.07); }
  // 큰 창 둘(문 양옆, 안이 살짝 보이게)
  const winT = tex(512, 192, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#22345a'); gr.addColorStop(1, '#0d1426'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,240,200,.85)'; for (let i = 0; i < 6; i++) x.fillRect(20 + i * 82, 14, 50, 6); x.fillStyle = 'rgba(255,255,255,.12)'; x.beginPath(); x.moveTo(40, h); x.lineTo(140, 0); x.lineTo(190, 0); x.lineTo(90, h); x.fill(); x.fillStyle = '#e9d9b4'; for (let i = 0; i < 4; i++) x.fillRect(30 + i * 120, h - 50, 70, 50); });
  for (const s of [-1, 1]) { plane(g, 6.2, 2.3, M('#ffffff', { map: winT, rough: 0.1, emissive: '#ffffff', ei: 0.25 }), s * 7.4, 1.95, 0.015); for (const y of [0.74, 3.15]) box(g, 6.4, 0.14, 0.16, M('#2b2b2b', { metal: 0.5, rough: 0.4 }), s * 7.4, y, 0.06); for (const x of [-3.15, -1.05, 1.05, 3.15]) box(g, 0.1, 2.42, 0.14, M('#2b2b2b', { metal: 0.5, rough: 0.4 }), s * 7.4 + x, 1.95, 0.06); }
  // 거대한 볼링핀 둘
  const bigG = pinGeo(5.2); bigG.deleteAttribute('color'); const posts = [], pW = M('#f7f5f0', { rough: 0.3 }), pR = M('#cc0000', { rough: 0.35 });
  const rAt = (y) => { const p = bigG.attributes.position; let best = 0; for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i) - y) < 0.08) best = Math.max(best, Math.hypot(p.getX(i), p.getZ(i))); return best; };
  for (const s of [-1, 1]) { const px = s * (W - 1.6), p = new THREE.Mesh(bigG, pW); p.position.set(px, 0, 0.95); p.castShadow = true; g.add(p); posts.push({ x: px, z: 0.95, r: 0.85 });
    for (const f of [0.64, 0.71]) { const y = f * 5.2, rr = rAt(y); const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr + 0.012, rr + 0.012, 0.18, 28, 1, true), pR); ring.position.set(px, y, 0.95); g.add(ring); } }
  return { leaves, posts };
}

function interior(g) {
  const rects = [], seats = [], colliders = [], glows = [];
  const floor = new THREE.MeshStandardMaterial({ map: tex(512, 512, (x, w, h) => { x.fillStyle = '#d9c39a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${120 + Math.random() * 60},${90 + Math.random() * 40},50,.08)`; x.fillRect(Math.random() * w, Math.random() * h, 6, 6); } }, [6, 6]), roughness: 0.75 });
  const fl = plane(g, 2 * W - 0.8, D - 0.8, floor, 0, 0.02, -D / 2); fl.rotation.x = -Math.PI / 2;
  const ce = plane(g, 2 * W - 0.8, D - 0.8, M('#1d2033', { emissive: '#14172a', ei: 0.6 }), 0, H - 1.2, -D / 2); ce.rotation.x = Math.PI / 2;
  const wallM = M('#f1ead8', { rough: 0.9 }), dark = M('#141622', { rough: 0.8 });
  plane(g, D - 0.8, H - 1.2, wallM, -W + 0.41, (H - 1.2) / 2, -D / 2, Math.PI / 2); plane(g, D - 0.8, H - 1.2, wallM, W - 0.41, (H - 1.2) / 2, -D / 2, -Math.PI / 2);
  for (const s of [-1, 1]) plane(g, W - DOOR - 0.4, H - 1.2, wallM, s * (DOOR + W - 0.4) / 2, (H - 1.2) / 2, -0.41, Math.PI);
  plane(g, 2 * DOOR, H - 1.2 - 3.1, wallM, 0, 3.1 + (H - 1.2 - 3.1) / 2, -0.41, Math.PI);
  // 벽 아래 파란 띠 + 위 빨간 줄
  for (const s of [-1, 1]) { plane(g, D - 0.8, 1.1, M('#1f5fbf'), s * (W - 0.42), 0.55, -D / 2, -s * Math.PI / 2); plane(g, D - 0.8, 0.12, M('#cc0000'), s * (W - 0.42), 1.2, -D / 2, -s * Math.PI / 2); }
  // 레인 바닥 판(레인 구역 전체 진한 나무) + 레인·거터·구분대
  const lane = new THREE.MeshStandardMaterial({ map: laneTex(), roughness: 0.18, metalness: 0.05 }), gut = M('#8d9196', { rough: 0.4, metal: 0.5, side: THREE.DoubleSide }), cap = M('#5b3a22', { rough: 0.5 });
  const L = PIT + 0.3, lzMid = FOUL - L / 2;
  for (const lx of LANES) {
    const s = plane(g, 2 * LW, L, lane, lx, 0.06, lzMid); s.rotation.x = -Math.PI / 2;
    for (const sd of [-1, 1]) { const gg = new THREE.Mesh(new THREE.CylinderGeometry(GW / 2, GW / 2, L, 10, 1, true, -Math.PI / 2, Math.PI), gut); gg.rotation.x = Math.PI / 2; gg.position.set(lx + sd * (LW + GW / 2), 0.07, lzMid); g.add(gg); }
    box(g, 2 * (LW + GW), 0.02, 0.04, M('#3a1d0e'), lx, 0.075, FOUL); // 파울 라인
  }
  for (let i = 0; i <= LANES.length; i++) { const x0 = i === 0 ? -W + 0.4 : LANES[i - 1] + LW + GW, x1 = i === LANES.length ? W - 0.4 : LANES[i] - LW - GW; box(g, x1 - x0, 0.22, L + 0.3, cap, (x0 + x1) / 2, 0.11, lzMid); }
  rects.push(Fm.rectW(-W, W, -D, FOUL + 0.05));
  // 핀 덱 뒤: 검은 피트·가림판(BOWLING 로고·LED)·기계 벽
  box(g, 2 * W - 0.8, 0.05, 3.0, M('#0b0b10'), 0, 0.03, FOUL - PIT - 1.4);
  const mask = tex(1024, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0b2a6a'); gr.addColorStop(0.5, '#1f5fbf'); gr.addColorStop(1, '#0b2a6a'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) { const cx = (i + 0.5) * w / 4; x.fillStyle = 'rgba(255,255,255,.95)'; x.font = '900 64px "Arial Black", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx, h / 2); x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 4; x.beginPath(); x.arc(cx, h / 2, 70, 0, 7); x.stroke(); }
    for (let i = 0; i < 40; i++) { x.fillStyle = `hsla(${i * 9},90%,70%,.9)`; x.beginPath(); x.arc(i * w / 40 + 12, h - 14, 5, 0, 7); x.fill(); } });
  plane(g, 2 * W - 0.8, 2.6, M('#ffffff', { map: mask, emissive: '#ffffff', ei: 0.12 }), 0, H - 1.2 - 1.3, FOUL - PIT + 0.4);
  box(g, 2 * W - 0.8, H - 1.2, 0.2, dark, 0, (H - 1.2) / 2, FOUL - PIT - 3);
  plane(g, 2 * W - 0.8, 0.1, M('#ffffff', { emissive: '#bfe1ff', ei: 2.2, tm: false }), 0, H - 1.2 - 2.65, FOUL - PIT + 0.42);
  for (const lx of LANES) glows.push({ x: lx, y: 1.0, z: FOUL - HEAD });
  // 레인 앞: 접근 원(파란 고리)·볼 리턴·탁자·파란 둥근 소파·모니터
  const ringM = new THREE.MeshBasicMaterial({ color: '#2f7bff', transparent: true, opacity: 0.7, depthWrite: false });
  const sofaM = M('#1f5fbf', { rough: 0.55 }), tableM = M('#6b3f22', { rough: 0.5 });
  const monitors = [];
  LANES.forEach((lx, i) => {
    const rg = new THREE.Mesh(new THREE.RingGeometry(APP.r - 0.08, APP.r, 40), ringM); rg.rotation.x = -Math.PI / 2; rg.position.set(lx, 0.035, APP.lz); g.add(rg);
    // 볼 리턴(공 굴러오는 곳): 레인 오른쪽 구분대 앞
    const rx = lx + 1.35, rz = -7.4; box(g, 0.55, 0.7, 1.0, M('#2a2d3a', { rough: 0.4 }), rx, 0.35, rz); const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.55, 16, 1, false, 0, Math.PI), M('#cc0000', { rough: 0.3 })); hood.rotation.z = Math.PI / 2; hood.position.set(rx, 0.72, rz - 0.3); g.add(hood);
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), M(['#1a3f9c', '#7a1fa2', '#0f6b4b'][(i + k) % 3], { rough: 0.15, metal: 0.2 })); b.position.set(rx, 0.72 + R * 0.6, rz + 0.1 + k * 0.28 - 0.2); g.add(b); }
    colliders.push({ ...Fm.toW(rx, rz), r: 0.55 });
    // 탁자 + 소파 둘(서로 마주 봄)
    const tz = -4.3; cyl(g, 0.42, 0.42, 0.06, tableM, lx, 0.62, tz, 24); cyl(g, 0.06, 0.1, 0.6, M('#2b2b2b', { metal: 0.6 }), lx, 0.3, tz, 10); colliders.push({ ...Fm.toW(lx, tz), r: 0.45 });
    for (const sd of [-1, 1]) {
      const sx = lx + sd * 1.05, sg = new THREE.Group(); sg.position.set(sx, 0, tz); g.add(sg);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 1.5), M('#163f86', { rough: 0.6 })); base.position.y = 0.13; sg.add(base);
      const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.15, 6, 16), sofaM); seat.rotation.x = Math.PI / 2; seat.scale.set(1.55, 1, 0.55); seat.position.y = 0.36; sg.add(seat);
      const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 1.2, 6, 16), sofaM); back.rotation.x = Math.PI / 2; back.scale.set(0.85, 1, 2.0); back.position.set(sd * 0.26, 0.7, 0); back.rotation.y = 0; sg.add(back);
      for (const e of [-1, 1]) { const arm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), sofaM); arm.scale.set(1.2, 1.1, 0.7); arm.position.set(0, 0.42, e * 0.78); sg.add(arm); }
      for (const k of [-0.35, 0.35]) seats.push({ id: `bw:${i}:${sd < 0 ? 0 : 1}:${k < 0 ? 0 : 1}`, ...Fm.toW(sx, tz + k), ry: Fm.ryW(-sd * Math.PI / 2), out: 0.4 });
      rects.push(Fm.rectW(sx - 0.3, sx + 0.3, tz - 0.85, tz + 0.85));
    }
    // 모니터(점수판): 파울 라인 위
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const mon = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: ct, toneMapped: false })); mon.position.set(lx, 3.4, FOUL + 0.6); g.add(mon);
    box(g, 2.7, 0.75, 0.08, M('#111'), lx, 3.4, FOUL + 0.55); box(g, 0.06, 1.6, 0.06, M('#222'), lx, H - 1.2 - 0.8, FOUL + 0.55);
    monitors.push({ cv, ct, mon });
  });
  // 왼쪽: 신발 대여 카운터 + 신발장, 오른쪽: 자판기 둘
  box(g, 0.8, 1.0, 5.0, M('#cc0000', { rough: 0.4 }), -W + 2.2, 0.5, -3.6); box(g, 0.9, 0.06, 5.1, M('#f4f1ea'), -W + 2.2, 1.03, -3.6); rects.push(Fm.rectW(-W, -W + 2.65, -6.2, -1.0));
  const shoe = tex(512, 512, (x, w, h) => { x.fillStyle = '#3a2416'; x.fillRect(0, 0, w, h); for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { x.fillStyle = '#20140c'; x.fillRect(c * w / 6 + 4, r * h / 6 + 4, w / 6 - 8, h / 6 - 8); x.fillStyle = ['#cc0000', '#1f5fbf', '#f1c232', '#ffffff'][(r + c) % 4]; x.fillRect(c * w / 6 + 14, r * h / 6 + h / 12 + 6, w / 6 - 28, h / 24); } });
  plane(g, 4.5, 2.6, M('#ffffff', { map: shoe }), -W + 0.43, 1.9, -3.6, Math.PI / 2);
  for (const [k, z] of [[0, -2.2], [1, -3.6]]) { box(g, 0.8, 1.9, 1.0, M(k ? '#1f5fbf' : '#cc0000', { rough: 0.3 }), W - 0.9, 0.95, z); plane(g, 0.7, 1.1, M('#e8f4ff', { emissive: '#9fd0ff', ei: 0.8 }), W - 1.31, 1.15, z, -Math.PI / 2); }
  rects.push(Fm.rectW(W - 1.4, W, -4.2, -1.6));
  // 천장 조명 줄(빛나는 판)
  for (let z = -3; z > -27; z -= 4.5) { plane(g, 2 * W - 3, 0.25, M('#ffffff', { emissive: '#fff3d6', ei: 1.6, tm: false }), 0, H - 1.22, z).rotation.x = Math.PI / 2; }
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
  // 움직이는 것: 핀 40개·공 4개
  const pg = pinGeo(0.5), live = new THREE.Group(); room.add(live);
  const lanes = LANES.map((lx, i) => {
    const pins = SPOTS.map(() => { const m = new THREE.Mesh(pg, pinMat); m.castShadow = true; live.add(m); return m; });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 20, 14), M(['#1a3f9c', '#7a1fa2', '#0f6b4b', '#b3262f'][i], { rough: 0.12, metal: 0.25 })); ball.castShadow = true; ball.visible = false; scene.add(ball);
    return { i, lx, pins, ball, mon: monitors[i] };
  });
  const out = { seats: inn.seats, colliders: [...inn.colliders, ...ex.posts.map((p) => ({ ...Fm.toW(p.x, p.z), r: p.r }))], rects: [...Fm.wallRects(), ...inn.rects], labels: [{ n: '볼링장', ...Fm.toW(0, -D / 2) }], rooms: [room] };
  out.clampWalk = Fm.clampWalk; out.inside = Fm.inside; out.camBox = Fm.camBox; out.Fm = Fm; out.lanes = lanes;
  out.showNear = (cx, cz) => { const v = Math.hypot(cx - BW.x, cz - (BW.Z0 - D / 2)) < 90; room.visible = v; for (const l of lanes) if (!v) l.ball.visible = false; };
  let open = 0;
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.2 && Math.abs(L.lz) < 2.2 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 4);
    for (const lf of ex.leaves) lf.g.position.x = lf.s * (DOOR / 2 + open * (DOOR - 0.1));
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
    if (!s.gut && s.v > 4 && s.v < HEAD - 1) s.vu += s.hook * 0.15 * DT;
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
    if (!p.down && (Math.hypot(p.vu, p.vv) > 0.35 || Math.hypot(p.u - p.su, p.v - p.sv) > 0.1)) { p.down = true; p.ax = Math.atan2(p.vu, p.vv); }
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
      const pl = Fm.toL(P.x, P.z), u0 = Math.max(-LW + 0.16, Math.min(LW - 0.16, pl.lx - l.lx));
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
