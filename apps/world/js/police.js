// 경찰청 POLICE(서쪽 줄 lots 'police', 오락실 옆, 앞면이 공원(동쪽)). bkit frame rot 2.
// 바깥: 밝은 회색 #EFEFEF 돌벽(줄눈)·위 파란 #0B5394 띠에 흰 POLICE + 왼쪽 금 고양이 문장(둥근 머리·세모 귀)·
//   문 양옆 높은 그리스(코린트) 기둥 둘·통유리 문·파란 경찰 등 둘·창(남색 틀)·앞 인도에 세운 순찰차(경광등 깜빡).
// 안: 파랑/회색 바둑판 테라조·남색 징두리·형광등 천장, 왼쪽에 빨간 벽돌 감옥(쇠창살·침대·변기, 주황 죄수복 죄수),
//   가운데 오른쪽 큰 흰 안내 데스크(경찰관 둘), 대기 의자·수배 전단·깃발·정수기·화분, 뒤쪽 사무실(책상·모니터·서류함·유리 칸막이).
// 안내 데스크를 보고 클릭 → 신고: ① 누구(접속 중인 사람 + 최근 채팅에 나온 사람) ② 무엇(유형 + 설명) ③ 그 사람 채팅 줄 고르기 → world_reports.
import * as THREE from 'three';
import { flattenSteps } from './aquarium.js';
import { lotMid, FRONT_X } from './lots.js';
import { tex, M, box, cyl, plane, frame, rng, roomSeen } from './bkit.js';
import { column } from './statehouse.js';
import { makeAvatar } from './avatar.js';
import { makeCar } from './car.js';
import { h } from './panel.js';

const W = 13, D = 22, H = 10, GH = 4.6, DOOR = 1.4, IW = W - 0.45;
const PO = { x: -FRONT_X, Z0: lotMid('police') };
const Fm = frame({ x: PO.x, Z0: PO.Z0, rot: 2, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: GH - 0.3 });
const HP = Math.PI / 2, TAU = Math.PI * 2;
const NAVY = '#0B5394';
const basic = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const glassM = new THREE.MeshStandardMaterial({ color: '#d8eef8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25, depthWrite: false });

const stoneTex = (rep) => tex(512, 512, (x, w, h) => { // 돌 줄눈(가로 긴 블록)
  x.fillStyle = '#e4e4e4'; x.fillRect(0, 0, w, h); const r = rng(8), bh = h / 8;
  for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { const v = 236 + Math.floor(r() * 12); x.fillStyle = `rgb(${v},${v},${v - 1})`; x.fillRect(i * w / 3 + (j % 2) * w / 6 + 2, j * bh + 2, w / 3 - 4, bh - 4); }
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(0,0,0,${0.04 * r()})`; x.fillRect(r() * w, r() * h, 2, 2); }
}, rep);
const tileTex = () => tex(512, 512, (x, w, h) => { const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? '#c9d3de' : '#7f98b5'; x.fillRect(i * s, j * s, s, s); }
  const r = rng(4); for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(255,255,255,${0.15 * r()})`; x.fillRect(r() * w, r() * h, 2, 2); } x.strokeStyle = 'rgba(0,0,0,.12)'; x.lineWidth = 2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, h); x.moveTo(0, i * s); x.lineTo(w, i * s); x.stroke(); } }, [6, 6]);
const brickTex = (rep) => tex(512, 512, (x, w, h) => { x.fillStyle = '#7a1a14'; x.fillRect(0, 0, w, h); const r = rng(6), bh = h / 16, bw = w / 6;
  for (let j = 0; j < 16; j++) for (let i = -1; i < 7; i++) { const v = r(); x.fillStyle = `rgb(${180 + v * 40 | 0},${30 + v * 25 | 0},${24 + v * 18 | 0})`; x.fillRect(i * bw + (j % 2) * bw / 2 + 3, j * bh + 3, bw - 6, bh - 6); } }, rep);
const textT = (t, o = {}) => tex(o.w || 1024, o.h || 192, (x, w, h) => { if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); } x.font = o.font || '900 150px "Arial Black", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.fg || '#fff'; x.fillText(t, w / 2, h / 2 + 6); });
const wanted = (i) => tex(256, 340, (x, w, h) => { x.fillStyle = '#efe3c2'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a2a18'; x.font = '900 46px Georgia, serif'; x.textAlign = 'center'; x.fillText('WANTED', w / 2, 52);
  x.fillStyle = '#fff'; x.fillRect(48, 72, 160, 160); x.strokeStyle = '#3a2a18'; x.lineWidth = 3; x.strokeRect(48, 72, 160, 160);
  const c = ['#f08a2c', '#999', '#222', '#c8a97e'][i % 4]; x.fillStyle = c; x.beginPath(); x.arc(128, 166, 50, 0, TAU); x.fill(); for (const s of [-1, 1]) { x.beginPath(); x.moveTo(128 + s * 44, 140); x.lineTo(128 + s * 30, 96); x.lineTo(128 + s * 14, 126); x.fill(); }
  x.fillStyle = '#111'; for (const s of [-1, 1]) { x.beginPath(); x.arc(128 + s * 18, 160, 6, 0, TAU); x.fill(); } x.strokeStyle = '#fff'; x.lineWidth = 2; for (const s of [-1, 1]) for (const k of [0, 8]) { x.beginPath(); x.moveTo(128 + s * 12, 178 + k * 0.4); x.lineTo(128 + s * 44, 172 + k); x.stroke(); }
  x.fillStyle = '#3a2a18'; x.font = '700 20px Georgia, serif'; x.fillText(['참치캔 도둑', '애벌레 투척범', '낮잠 방해범', '분수 무단 수영'][i % 4], w / 2, 270); x.font = '900 28px Georgia, serif'; x.fillText('REWARD 🐟'.replace(' 🐟', ''), w / 2, 312); });

// 금 고양이 문장(앞 +z): 둥근 머리 + 세모 귀 둘, 얼굴은 음각처럼 짙은 금
function catEmblem(p, x, y, z, s) {
  const gold = M('#e1ce93', { metal: 0.85, rough: 0.28 }), dark = M('#9c8648', { metal: 0.8, rough: 0.4 });
  const sh = new THREE.Shape(); sh.absarc(0, 0, 1, 0, TAU, false);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 32 });
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
  g.add(new THREE.Mesh(geo, gold));
  for (const k of [-1, 1]) { const e = new THREE.Shape(); e.moveTo(k * 0.25, 0.75); e.lineTo(k * 0.95, 1.45); e.lineTo(k * 0.9, 0.35); e.closePath(); g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(e, { depth: 0.12, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), gold)); }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.04, 6, 48), dark); ring.position.z = 0.2; g.add(ring);
  for (const k of [-1, 1]) { const ey = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), dark); ey.scale.z = 0.4; ey.position.set(k * 0.34, 0.08, 0.2); g.add(ey); for (const d of [0, 0.14]) { const w = box(g, 0.45, 0.03, 0.03, dark, k * 0.62, -0.2 + d * 0.6, 0.2); w.rotation.z = k * (0.15 - d); } }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.1, 3), dark); nose.rotation.z = Math.PI; nose.position.set(0, -0.12, 0.2); g.add(nose);
  return g;
}

function* exterior(g, dyn) {
  const stone = new THREE.MeshStandardMaterial({ map: stoneTex([6, 4]), roughness: 0.75 }), E = W - 0.03, white = M('#f3f3f3', { rough: 0.5 }), navy = M(NAVY, { rough: 0.45 });
  const WY0 = 1.0, WY1 = 3.6, wins = [[-11, -7.4], [-5.8, -3.1], [3.1, 5.8], [7.4, 11]];
  // 앞벽(문·창 자리 비움)
  const segs = [[-E, wins[0][0]], [wins[0][1], wins[1][0]], [wins[1][1], -DOOR - 0.6], [DOOR + 0.6, wins[2][0]], [wins[2][1], wins[3][0]], [wins[3][1], E]];
  for (const [a, b] of segs) { box(g, b - a, 7, 0.4, stone, (a + b) / 2, 3.5, -0.2); yield; } yield;
  for (const [a, b] of wins) { box(g, b - a, WY0, 0.4, stone, (a + b) / 2, WY0 / 2, -0.2); box(g, b - a, 7 - WY1, 0.4, stone, (a + b) / 2, WY1 + (7 - WY1) / 2, -0.2);
    plane(g, b - a, WY1 - WY0, glassM, (a + b) / 2, (WY0 + WY1) / 2, -0.08).renderOrder = 4; for (const y of [WY0, WY1]) box(g, b - a + 0.1, 0.12, 0.16, navy, (a + b) / 2, y, 0.02); yield; for (const t of [0, 0.5, 1]) box(g, 0.08, WY1 - WY0, 0.14, navy, a + (b - a) * t, (WY0 + WY1) / 2, 0.02); yield;
    box(g, b - a + 0.4, 0.12, 0.3, white, (a + b) / 2, WY0 - 0.06, 0.12); box(g, b - a + 0.3, 0.2, 0.22, white, (a + b) / 2, WY1 + 0.32, 0.08); } yield;
  for (const s of [-1, 1]) { box(g, 0.6, 7 - 3.4, 0.4, stone, s * (DOOR + 0.3), 3.4 + (7 - 3.4) / 2, -0.2); yield; } yield;
  box(g, 2 * DOOR + 0.02, 7 - 3.4, 0.4, stone, 0, 3.4 + (7 - 3.4) / 2, -0.2);
  box(g, 0.4, H, D - 0.4, stone, -E + 0.2, H / 2, -D / 2 - 0.2); box(g, 0.4, H, D - 0.4, stone, E - 0.2, H / 2, -D / 2 - 0.2); box(g, 2 * E - 0.8, H, 0.4, stone, 0, H / 2, -D + 0.2);
  box(g, 2 * E - 0.02, 0.3, D - 0.42, M('#cfcfcf'), 0, H + 0.15, -D / 2 - 0.21);
  // 위 파란 띠(7..9.6) + 흰 코니스 + 밑단
  box(g, 2 * E, H - 7, 0.4, navy, 0, 7 + (H - 7) / 2, -0.2);
  box(g, 2 * E + 0.3, 0.22, 0.6, white, 0, 7.0, 0.1); box(g, 2 * E + 0.3, 0.3, 0.6, white, 0, H + 0.1, 0.1); for (const sd of [-1, 1]) { const a = DOOR + 0.14, b = E + 0.05; box(g, b - a, 0.5, 0.5, M('#d6d6d6', { rough: 0.7 }), sd * (a + b) / 2, 0.25, 0.05); yield; } yield; // 밑단(문 자리는 비움: 턱 없음)
  plane(g, 13, 2.4, new THREE.MeshBasicMaterial({ map: textT('POLICE', { font: '900 168px "Arial Black", Impact, sans-serif' }), transparent: true, toneMapped: false }), 1.6, 8.5, 0.02);
  catEmblem(g, -8.4, 8.45, 0.0, 0.85);
  // 그리스(코린트) 기둥 둘: 문 양옆, 바닥 ~ 띠 아래
  const colM = M('#f3f3f3', { rough: 0.45 }), capM = M('#e9e9e9', { rough: 0.5 }), goldM = M('#e1ce93', { metal: 0.85, rough: 0.3 });
  for (const s of [-1, 1]) { column(g, s * (DOOR + 1.35), 0, 0.75, 6.9, 0.42, colM, capM, { gold: goldM }); yield; } yield;
  box(g, 2 * (DOOR + 1.35) + 1.4, 0.3, 1.2, white, 0, 6.85, 0.45); // 기둥 위 들보
  // 문: 남색 틀 + 통유리 두 짝(열림) + 위 금 글자판
  for (const s of [-1, 1]) { box(g, 0.16, 3.4, 0.3, navy, s * (DOOR + 0.06), 1.7, 0.0); yield; } yield; box(g, 2 * DOOR + 0.3, 0.18, 0.3, navy, 0, 3.4, 0.0);
  plane(g, 2.6, 0.36, new THREE.MeshBasicMaterial({ map: textT('EP WORLD POLICE STATION', { w: 1024, h: 140, font: '800 74px Georgia, serif', fg: '#e1ce93' }), transparent: true }), 0, 3.85, 0.02);
  const leaves = [];
  for (const s of [-1, 1]) { const lf = new THREE.Group(); lf.position.set(s * DOOR / 2, 0, -0.2); dyn.add(lf); leaves.push({ g: lf, s }); box(lf, DOOR, 3.3, 0.06, glassM, 0, 1.65, 0).renderOrder = 4; for (const y of [0.05, 3.25]) box(lf, DOOR, 0.1, 0.08, navy, 0, y, 0); for (const x of [-DOOR / 2 + 0.05, DOOR / 2 - 0.05]) box(lf, 0.1, 3.3, 0.08, navy, x, 1.65, 0); box(lf, 0.04, 0.9, 0.06, goldM, -s * (DOOR / 2 - 0.18), 1.2, 0.07); yield; } yield;
  // 파란 경찰 등(기둥 앞 바깥, 기둥 + 흰 글자 파란 유리 등)
  const lamps = [];
  for (const s of [-1, 1]) { const x = s * (DOOR + 3.1); cyl(g, 0.06, 0.09, 2.6, M('#1c1c22', { metal: 0.5, rough: 0.4 }), x, 1.3, 0.9, 10); cyl(g, 0.18, 0.18, 0.08, M('#1c1c22'), x, 2.62, 0.9, 12);
    const glb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), new THREE.MeshStandardMaterial({ color: '#3d7bd6', emissive: '#2f6fe0', emissiveIntensity: 0.6, roughness: 0.2 })); glb.position.set(x, 2.95, 0.9); dyn.add(glb); lamps.push(glb);
    cyl(g, 0.12, 0.18, 0.08, M('#1c1c22'), x, 3.24, 0.9, 12); yield; } yield;
  // 순찰차(인도 앞쪽, 길과 나란히)
  const lights = { headM: M('#fffbe8', { emissive: '#fff2c0', ei: 0.4 }), tailM: M('#a01010', { emissive: '#600', ei: 0.4 }) };
  const CZ = 4.0; // 연석 바로 앞(인도 폭 5m: 건물 쪽으로 3m 남김)
  const car = makeCar('#f4f4f4', 'sedan', lights); car.position.set(6.6, 0, CZ); car.rotation.y = HP; dyn.add(car);
  const bb = new THREE.Box3().setFromObject(car), top = bb.max.y;
  for (const s of [-1, 1]) { const st = box(dyn, 3.0, 0.22, 0.02, M(NAVY), 6.6, 0.75, CZ + s * ((bb.max.z - bb.min.z) / 2 + 0.005)); st.material = M(NAVY); yield; } yield;
  const bar = new THREE.Group(); bar.position.set(6.6, top + 0.06, CZ); dyn.add(bar); box(bar, 0.25, 0.08, 1.2, M('#222'), 0, 0, 0);
  const red = new THREE.MeshBasicMaterial({ color: '#ff2020', toneMapped: false }), blue = new THREE.MeshBasicMaterial({ color: '#2060ff', toneMapped: false });
  const lr = box(bar, 0.22, 0.1, 0.5, red, 0, 0.08, -0.3), lb = box(bar, 0.22, 0.1, 0.5, blue, 0, 0.08, 0.3);
  return { leaves, lamps, lr, lb, carRect: Fm.rectW(6.6 - 2.2, 6.6 + 2.2, CZ - 0.85, CZ + 0.85) /* 차는 옆으로(길이가 x) 서 있음 */ };
}

function* interior(g) {
  const rects = [], seats = [];
  const fl = plane(g, 2 * IW, D - 0.8, new THREE.MeshStandardMaterial({ map: tileTex(), roughness: 0.35 }), 0, 0.02, -D / 2 - 0.2); fl.rotation.x = -HP;
  const ce = plane(g, 2 * IW, D - 0.8, M('#f6f7f9', { emissive: '#cfd6de', ei: 0.5 }), 0, GH, -D / 2 - 0.2); ce.rotation.x = HP;
  const wallM = M('#e9ecef', { rough: 0.8 }), wain = M('#1f3a68', { rough: 0.6 });
  plane(g, D - 0.8, GH, wallM, -IW, GH / 2, -D / 2 - 0.2, HP); plane(g, D - 0.8, GH, wallM, IW, GH / 2, -D / 2 - 0.2, -HP); yield; plane(g, 2 * IW, GH, wallM, 0, GH / 2, -D + 0.45);
  plane(g, 2 * IW, GH - 3.5, wallM, 0, 3.5 + (GH - 3.5) / 2, -0.42);
  box(g, 0.04, 1.1, D - 0.9, wain, -IW + 0.02, 0.55, -D / 2 - 0.2); box(g, 0.04, 1.1, D - 0.9, wain, IW - 0.02, 0.55, -D / 2 - 0.2); box(g, 2 * IW, 1.1, 0.04, wain, 0, 0.55, -D + 0.47);
  // 형광등
  const fluo = basic('#f6fbff');
  for (let i = -2; i <= 2; i++) for (let j = 0; j < 4; j++) { box(g, 0.22, 0.04, 1.6, fluo, i * 4.8, GH - 0.03, -3.2 - j * 4.8); } yield;
  // 감옥(왼쪽, 빨간 벽돌): lx -IW..-7.4, lz -6.5..-14.5, 앞(+x 쪽)은 쇠창살
  const JX0 = -IW, JX1 = -7.4, JZ0 = -14.5, JZ1 = -6.5, brick = new THREE.MeshStandardMaterial({ map: brickTex([3, 2]), roughness: 0.9 });
  box(g, JX1 - JX0, GH, 0.3, brick, (JX0 + JX1) / 2, GH / 2, JZ1); box(g, JX1 - JX0, GH, 0.3, brick, (JX0 + JX1) / 2, GH / 2, JZ0);
  box(g, 0.3, GH - 3.0, JZ1 - JZ0, brick, JX1, 3.0 + (GH - 3.0) / 2, (JZ0 + JZ1) / 2); // 창살 위 벽
  box(g, 0.22, 0.14, JZ1 - JZ0, M('#3a3d42', { metal: 0.7, rough: 0.4 }), JX1, 3.0, (JZ0 + JZ1) / 2); box(g, 0.22, 0.1, JZ1 - JZ0, M('#3a3d42', { metal: 0.7, rough: 0.4 }), JX1, 0.05, (JZ0 + JZ1) / 2); yield;
  const barM = M('#5a5f66', { metal: 0.85, rough: 0.3 });
  for (let z = JZ0 + 0.25; z < JZ1 - 0.1; z += 0.16) { cyl(g, 0.02, 0.02, 2.95, barM, JX1, 1.5, z, 6); yield; } yield;
  for (const y of [1.0, 2.0]) { box(g, 0.06, 0.04, JZ1 - JZ0, barM, JX1, y, (JZ0 + JZ1) / 2); yield; } yield;
  const lock = box(g, 0.14, 0.22, 0.16, M('#2b2b2b', { metal: 0.6 }), JX1 + 0.08, 1.1, -10.3);
  const jfl = plane(g, JX1 - JX0, JZ1 - JZ0, M('#9a9a9a', { rough: 0.9 }), (JX0 + JX1) / 2, 0.025, (JZ0 + JZ1) / 2); jfl.rotation.x = -HP;
  plane(g, JZ1 - JZ0, GH, brick, JX0 + 0.02, GH / 2, (JZ0 + JZ1) / 2, HP);
  // 침대·변기·세면대·작은 창
  box(g, 0.9, 0.08, 2.0, M('#5a5f66', { metal: 0.7 }), JX0 + 0.6, 0.45, -12.9); box(g, 0.85, 0.12, 1.95, M('#e8e2d6', { rough: 0.9 }), JX0 + 0.6, 0.55, -12.9); box(g, 0.6, 0.1, 0.35, M('#ffffff'), JX0 + 0.6, 0.65, -13.65); yield;
  for (const z of [-11.95, -13.85]) { box(g, 0.06, 0.45, 0.06, M('#5a5f66', { metal: 0.7 }), JX0 + 1.0, 0.22, z); yield; } yield;
  cyl(g, 0.2, 0.16, 0.4, M('#e8ecef', { rough: 0.2, metal: 0.4 }), JX0 + 0.35, 0.2, -7.4, 14); box(g, 0.2, 0.5, 0.4, M('#d8dce0', { metal: 0.5 }), JX0 + 0.12, 0.45, -7.4);
  box(g, 0.08, 0.5, 0.7, M('#2b2b2b'), JX0 + 0.05, 2.6, -10.5); for (let k = 0; k < 4; k++) { box(g, 0.1, 0.5, 0.02, barM, JX0 + 0.08, 2.6, -10.8 + k * 0.2); yield; } yield;
  rects.push(Fm.rectW(JX0, JX1 + 0.15, JZ0 - 0.2, JZ1 + 0.2));
  // 감옥 위 'DETENTION' 판
  plane(g, 3.2, 0.42, new THREE.MeshBasicMaterial({ map: textT('DETENTION  유치장', { w: 1024, h: 140, font: '800 80px Inter, "Asta Sans", sans-serif', bg: '#1f3a68' }) }), JX1 + 0.17, 3.55, (JZ0 + JZ1) / 2, HP);
  // 안내 데스크(가운데 오른쪽, 문을 봄): 흰 몸 + 파란 띠 + 위 상판
  const DX = 3.6, DZ = -8.6, white = M('#fbfbfb', { rough: 0.3 }), navy = M(NAVY, { rough: 0.4 });
  box(g, 6.2, 1.1, 0.9, white, DX, 0.55, DZ); box(g, 6.24, 0.14, 0.92, navy, DX, 0.85, DZ + 0.01); box(g, 6.5, 0.06, 1.1, M('#e7ebf0', { rough: 0.2 }), DX, 1.13, DZ); yield;
  for (const s of [-1, 1]) { box(g, 0.9, 1.1, 2.2, white, DX + s * 3.55, 0.55, DZ - 0.75); box(g, 1.1, 0.06, 2.3, M('#e7ebf0', { rough: 0.2 }), DX + s * 3.55, 1.13, DZ - 0.75); yield; } yield;
  box(g, 2.2, 0.06, 0.4, M('#20262e'), DX, 0.98, DZ - 0.15);
  for (const s of [-1, 1]) { const mon = box(g, 0.6, 0.38, 0.04, M('#111'), DX + s * 2.1, 1.4, DZ - 0.15); mon.rotation.y = Math.PI; plane(g, 0.54, 0.32, M('#1a2a40', { emissive: '#3d78c8', ei: 0.7 }), DX + s * 2.1, 1.4, DZ - 0.13).rotation.y = 0; box(g, 0.06, 0.2, 0.06, M('#111'), DX + s * 2.1, 1.2, DZ - 0.2); yield; } yield;
  plane(g, 2.6, 0.5, new THREE.MeshBasicMaterial({ map: textT('안내  INFORMATION', { w: 1024, h: 180, font: '800 96px Inter, "Asta Sans", sans-serif', fg: '#ffffff', bg: NAVY }) }), DX, 0.6, DZ + 0.46);
  // 데스크 위 매단 간판
  plane(g, 4.2, 0.7, new THREE.MeshBasicMaterial({ map: textT('신고 · 민원  REPORT', { w: 1024, h: 170, font: '800 92px Inter, "Asta Sans", sans-serif', bg: NAVY }), side: THREE.DoubleSide }), DX, 3.2, DZ + 0.2);
  for (const s of [-1, 1]) { cyl(g, 0.01, 0.01, GH - 3.55, M('#888'), DX + s * 1.9, 3.55 + (GH - 3.55) / 2, DZ + 0.2, 4); yield; } yield;
  rects.push(Fm.rectW(DX - 4.05, DX + 4.05, DZ - 0.45, DZ + 0.45), Fm.rectW(DX - 4.05, DX - 3.1, DZ - 1.9, DZ), Fm.rectW(DX + 3.1, DX + 4.05, DZ - 1.9, DZ));
  // 대기 의자(왼쪽 앞, 등 붙은 3인 의자 둘) + 앉기
  for (const [cx, cz] of [[-4.6, -3.2], [-4.6, -5.0]]) {
    box(g, 2.4, 0.08, 0.5, M('#2d4f7c', { rough: 0.5 }), cx, 0.46, cz); box(g, 2.4, 0.5, 0.06, M('#2d4f7c', { rough: 0.5 }), cx, 0.75, cz - 0.24); for (const sx of [-1.1, 1.1]) box(g, 0.06, 0.46, 0.45, M('#8a8f96', { metal: 0.6 }), cx + sx, 0.23, cz);
    rects.push(Fm.rectW(cx - 1.25, cx + 1.25, cz - 0.3, cz + 0.2));
    for (let k = -1; k <= 1; k++) seats.push({ id: `po:${cx}:${cz}:${k}`.replace(/[.-]/g, '_'), ...Fm.toW(cx + k * 0.75, cz + 0.08), ry: Fm.ryW(0), y: 0 });
    yield;
  } yield;
  // 수배 전단(왼쪽 앞 벽) · 게시판
  for (let i = 0; i < 4; i++) { plane(g, 0.6, 0.8, new THREE.MeshStandardMaterial({ map: wanted(i), roughness: 0.9 }), -IW + 0.03, 1.9, -1.6 - i * 0.8, HP); yield; } yield;
  box(g, 0.05, 1.3, 2.0, M('#b48a5a', { rough: 0.9 }), IW - 0.05, 1.7, -3.2); for (let i = 0; i < 6; i++) { plane(g, 0.42, 0.55, M(['#ffffff', '#fff6c9', '#e8f1ff'][i % 3]), IW - 0.08, 1.45 + (i % 2) * 0.55, -2.55 - Math.floor(i / 2) * 0.62, -HP); yield; } yield;
  // 깃발 둘(데스크 뒤 벽 쪽) · 정수기 · 화분
  for (const [fx, c] of [[0.6, NAVY], [6.6, '#ffffff']]) { cyl(g, 0.025, 0.025, 2.6, M('#c9a227', { metal: 0.8 }), fx, 1.3, -11.6, 8); const fg = plane(g, 0.9, 0.6, new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 }), fx + 0.48, 2.25, -11.6); if (c === NAVY) catEmblem(g, fx + 0.48, 2.25, -11.58, 0.16); box(g, 0.4, 0.05, 0.4, M('#333'), fx, 0.03, -11.6); yield; } yield;
  box(g, 0.35, 1.0, 0.35, M('#f2f2f2'), IW - 0.4, 0.5, -6.0); cyl(g, 0.15, 0.15, 0.4, new THREE.MeshStandardMaterial({ color: '#9fd0ff', transparent: true, opacity: 0.6 }), IW - 0.4, 1.2, -6.0, 14);
  for (const [px, pz] of [[-IW + 0.5, -0.9], [IW - 0.5, -0.9], [-6.5, -15.5]]) { cyl(g, 0.24, 0.18, 0.5, M('#d9d4cb'), px, 0.25, pz, 14); for (let k = 0; k < 8; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), M('#3f7d3a', { rough: 0.8 })); l.scale.set(0.6, 1.2, 0.3); l.position.set(px + Math.sin(k) * 0.14, 0.75 + (k % 3) * 0.18, pz + Math.cos(k) * 0.14); l.rotation.y = k; g.add(l); } rects.push(Fm.rectW(px - 0.3, px + 0.3, pz - 0.3, pz + 0.3)); yield; } yield;
  // 뒤 사무실: 유리 칸막이(lz -15.5) 뒤 책상 넷 + 모니터 + 서류함 + 화이트보드
  { const pw = IW + 0.1, pc = (IW - 0.1) / 2; box(g, pw, 0.9, 0.08, M('#cfd6de'), pc, 0.45, -15.5); plane(g, pw, 1.6, glassM, pc, 1.7, -15.5).renderOrder = 4; plane(g, pw, 1.6, glassM, pc, 1.7, -15.5, Math.PI).renderOrder = 4; box(g, pw, 0.06, 0.1, navy, pc, 2.5, -15.5); }
  rects.push(Fm.rectW(-0.1, IW, -15.6, -15.4));
  for (const [ox, oz] of [[1.5, -17.5], [5.5, -17.5], [1.5, -20], [5.5, -20], [9.5, -17.5], [9.5, -20]]) {
    box(g, 1.6, 0.05, 0.8, M('#8a6a48', { rough: 0.6 }), ox, 0.76, oz); for (const sx of [-0.75, 0.75]) box(g, 0.05, 0.74, 0.75, M('#444'), ox + sx, 0.37, oz); yield;
    box(g, 0.55, 0.34, 0.04, M('#111'), ox, 1.05, oz - 0.2); plane(g, 0.5, 0.29, M('#14243a', { emissive: '#2f6fc8', ei: 0.6 }), ox, 1.05, oz - 0.176); box(g, 0.4, 0.02, 0.14, M('#222'), ox, 0.79, oz + 0.1);
    box(g, 0.5, 0.45, 0.5, M('#2d2d33'), ox, 0.45, oz + 0.75); box(g, 0.5, 0.5, 0.08, M('#2d2d33'), ox, 0.8, oz + 1.0);
    rects.push(Fm.rectW(ox - 0.85, ox + 0.85, oz - 0.45, oz + 0.45)); } yield;
  for (let k = 0; k < 4; k++) { box(g, 0.5, 1.4, 0.6, M('#8f9aa6', { metal: 0.5, rough: 0.4 }), IW - 0.35, 0.7, -16.6 - k * 0.62); for (let d = 0; d < 3; d++) box(g, 0.02, 0.05, 0.2, M('#ddd', { metal: 0.6 }), IW - 0.62, 0.3 + d * 0.45, -16.6 - k * 0.62); yield; } yield;
  rects.push(Fm.rectW(IW - 0.7, IW, -19.2, -16.2));
  plane(g, 3.2, 1.3, new THREE.MeshStandardMaterial({ map: tex(512, 208, (x, w, h) => { x.fillStyle = '#fbfbfb'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1f3a68'; x.lineWidth = 3; x.font = '700 28px Inter, "Asta Sans", sans-serif'; x.fillStyle = '#1f3a68'; x.fillText('이번 주 순찰', 20, 40); x.fillStyle = '#c00'; x.fillText('· 분수 광장 · 책상 광장 · 놀이공원', 20, 90); x.fillStyle = '#333'; x.fillText('· 고양이 참치캔 도난 수사 중', 20, 140); }), roughness: 0.4 }), 5.5, 1.8, -D + 0.5);
  return { rects, seats, desk: { lx: DX, lz: DZ + 1.1 }, officers: [{ lx: DX - 0.75, lz: DZ - 0.9 }, { lx: DX + 0.75, lz: DZ - 0.9 }], guard: { lx: -6.5, lz: -10.5 }, cell: { x0: JX0 + 0.5, x1: JX1 - 0.5, z0: JZ0 + 0.5, z1: JZ1 - 0.5 } };
}

// 경찰 모자(머리 자식): 남색 원통 + 위 넓은 판 + 검은 챙 + 금 휘장
function cap(head) {
  const g = new THREE.Group(); g.position.set(0, 0.17, 0.01); head.add(g);
  const nv = M('#1f2a44', { rough: 0.5 });
  cyl(g, 0.215, 0.215, 0.1, nv, 0, 0, 0, 20); const tp = cyl(g, 0.25, 0.22, 0.07, nv, 0, 0.08, -0.01, 20); tp.scale.z = 1.05;
  box(g, 0.44, 0.02, 0.02, M('#111'), 0, -0.03, 0.2);
  const vis = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.015, 20, 1, false, -HP, Math.PI), M('#0c0c0c', { rough: 0.2 })); vis.position.set(0, -0.045, 0.15); vis.rotation.x = 0.2; vis.scale.set(1.2, 1, 0.9); g.add(vis);
  const b = new THREE.Mesh(new THREE.CircleGeometry(0.04, 12), M('#e1ce93', { metal: 0.8, rough: 0.3 })); b.position.set(0, 0.02, 0.217); g.add(b);
}

export function* buildPolice(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(PO.x, 0, PO.Z0); ext.rotation.y = Fm.ang; statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); dyn.rotation.y = Fm.ang; scene.add(dyn);
  const ex = yield* exterior(ext, dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.rotation.y = Fm.ang; room.name = 'police'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = yield* interior(inner);
  const flat = yield* flattenSteps(inner); room.remove(inner); room.add(flat); yield;
  // 경찰관 둘(데스크 뒤) + 감옥 앞 경비 + 죄수(주황 죄수복)
  const people = [];
  const officer = (seed, L, hs) => { const a = makeAvatar({ seed, look: { hs, hc: 2, top: 3, tc: 10, bot: 2, bc: 10, bd: 0, ow: 0, ew: 0 } }); cap(a.head); const w = Fm.toW(L.lx, L.lz); a.g.position.set(w.x, 0, w.z); a.g.rotation.y = Fm.ryW(0); scene.add(a.g); people.push(a); return a; };
  const offs = []; for (const [i, L] of inn.officers.entries()) { offs.push(officer('po-off' + i, L, [3, 7][i])); yield; }
  const guard = officer('po-guard', inn.guard, 1); guard.g.rotation.y = Fm.ryW(-HP); yield;
  const pris = makeAvatar({ seed: 'po-pris', look: { hs: 1, hc: 2, top: 1, tc: 13, bot: 2, bc: 13, bd: 1, ow: 0, ew: 0 } }); yield; scene.add(pris.g); people.push(pris);
  const out = { seats: inn.seats, colliders: [], rects: [...Fm.wallRects(), ...inn.rects, ex.carRect], labels: [{ n: '경찰청', ...Fm.toW(0, -D / 2) }], rooms: [room], Fm };
  out.clampWalk = (P) => { const L = Fm.toL(P.x, P.z); if (L.lz > 0.3 && L.lz < 1.6 && Math.abs(L.lx) < W) return false; return Fm.clampWalk(P); };
  out.inside = Fm.inside; out.camBox = Fm.camBox;
  out.near = (x, z) => Math.hypot(x - (PO.x - D / 2), z - PO.Z0) < 22;
  out.desk = { ...Fm.toW(inn.desk.lx, inn.desk.lz), y: 1.2 }; yield;
  let vis = true, open = 0;
  out.showNear = (cx, cz) => { vis = roomSeen(Fm.box, cx, cz, Math.hypot(cx - (PO.x - D / 2), cz - PO.Z0) < 85, 40); room.visible = vis; for (const p of people) p.g.visible = vis; };
  out.staffHead = (o) => offs[0].head.getWorldPosition(o); out.staffShown = () => vis;
  out.prisHead = (o) => pris.head.getWorldPosition(o);
  out.say = null; let greetAt = 0, prisAt = 20, waveT = 0;
  const C = inn.cell, PR = { lx: (C.x0 + C.x1) / 2, lz: C.z1, tx: 0, tz: 0, t: 0, mode: 'walk' };
  const LINES = ['억울해요! 저는 참치캔 안 훔쳤다고요!', '여기서 언제 나가요…', '애벌레 한 번 던진 게 죄인가요?', '고양이가 먼저 시작했어요!', '변호사 불러 주세요!']; yield;
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 2.2 && Math.abs(L.lz) < 2.2 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 4); for (const lf of ex.leaves) lf.g.position.x = lf.s * (DOOR / 2 + open * (DOOR - 0.1));
    const ph = Math.floor(performance.now() / 260) % 2; ex.lr.visible = ph === 0; ex.lb.visible = ph === 1;
    if (!vis) return;
    const tt = performance.now() / 1000;
    // 죄수: 감옥 안을 서성이다 창살 앞에 서서 바깥을 봄
    PR.t -= dt; if (PR.t <= 0) { PR.mode = Math.random() < 0.4 ? 'bars' : 'walk'; PR.tx = PR.mode === 'bars' ? C.x1 + 0.1 : C.x0 + Math.random() * (C.x1 - C.x0); PR.tz = C.z0 + Math.random() * (C.z1 - C.z0); PR.t = 4 + Math.random() * 5; }
    const dx = PR.tx - PR.lx, dz = PR.tz - PR.lz, dd = Math.hypot(dx, dz), mv = dd > 0.08;
    if (mv) { const s = Math.min(dd, dt * 0.9); PR.lx += dx / dd * s; PR.lz += dz / dd * s; }
    const pw = Fm.toW(PR.lx, PR.lz); pris.g.position.set(pw.x, 0, pw.z); pris.g.rotation.y = mv ? Fm.ryW(Math.atan2(dx, dz)) : Fm.ryW(HP);
    pris.update(dt, { moving: mv, pose: !mv && PR.mode === 'bars' && P && Fm.inside(P.x, P.z) && Math.hypot(P.x - pw.x, P.z - pw.z) < 6 ? 'emo:cry' : null });
    if (P && Fm.inside(P.x, P.z) && Math.hypot(P.x - pw.x, P.z - pw.z) < 5 && tt > prisAt) { prisAt = tt + 18; out.say?.('po-pris', LINES[Math.floor(Math.random() * LINES.length)]); }
    // 경찰관: 안에 들어온 사람을 봄, 데스크 앞이면 인사
    for (const o of [...offs, guard]) { const w = o.g.position, ins = P && Fm.inside(P.x, P.z), a = ins ? Math.atan2(P.x - w.x, P.z - w.z) : o.g.rotation.y; let d = a - o.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.g.rotation.y += d * Math.min(1, dt * 2.5); }
    if (P && Fm.inside(P.x, P.z) && Math.hypot(P.x - out.desk.x, P.z - out.desk.z) < 4 && tt > greetAt) { greetAt = tt + 30; waveT = 2.2; out.say?.('po-off', '무엇을 도와드릴까요? 신고는 데스크를 클릭하세요'); }
    waveT = Math.max(0, waveT - dt);
    offs.forEach((o, i) => o.update(dt, { moving: false, pose: i === 0 && waveT > 0 ? 'emo:hello' : null })); guard.update(dt, { moving: false, pose: null });
  };
  return out;
}

// ── 신고 ──
const CATS = ['욕설·비하', '괴롭힘·따라다니기', '도배·스팸', '부적절한 이름·채팅', '사기·거짓말', '게임 방해', '기타'];
export function createPolice({ shop, P, me, store, panel, people, chatLog, aimRay, bubble }) {
  const v = new THREE.Vector3();
  function target() {
    if (P.sit || !shop.near(P.x, P.z) || !shop.inside(P.x, P.z)) return null;
    const d = shop.desk; if (Math.hypot(d.x - P.x, d.z - P.z) > 3.2) return null;
    const ray = aimRay(); v.set(d.x, d.y, d.z).sub(ray.origin); const L = v.length(); const a = Math.acos(Math.min(1, v.dot(ray.direction) / L));
    return a < 0.6 ? 'desk' : null;
  }
  const btn = (t, f, alt) => h('button', { type: 'button', class: 'wp-btn' + (alt ? ' alt' : ''), onclick: f }, t);
  const close = () => panel.close();
  const card = (title, sub, ...kids) => h('div', { class: 'wp-card po-card', style: 'border-top:8px solid #0B5394' }, h('h2', {}, title), sub ? h('p', { class: 'wp-sub' }, sub) : null, ...kids, h('button', { type: 'button', class: 'wp-x', 'aria-label': 'Close', onclick: close }, '×'));
  const rowBtn = (label, sub, f, on) => h('button', { type: 'button', onclick: f, style: `display:flex;justify-content:space-between;align-items:center;width:100%;text-align:left;padding:11px 14px;border-radius:12px;border:1px solid ${on ? '#0B5394' : '#e3e7ee'};background:${on ? '#eaf2fc' : '#fff'};font:inherit;font-size:15px;cursor:pointer;margin-bottom:6px` }, h('span', { style: 'font-weight:700' }, label), sub ? h('span', { style: 'font-size:12px;color:#888' }, sub) : null);
  let R = null;
  function open() { R = { who: null, name: '', cat: null, detail: '', lines: new Set() }; bubble?.('po-off', '누구를 신고하시겠어요?'); stepWho(); }
  function stepWho() {
    const map = new Map(); for (const p of people()) if (p.uid !== me.uid) map.set(p.uid, { uid: p.uid, name: p.name, on: true, n: 0 });
    for (const l of chatLog()) if (l.uid !== me.uid) { const o = map.get(l.uid) || { uid: l.uid, name: l.name, on: false, n: 0 }; o.n++; if (!o.name) o.name = l.name; map.set(l.uid, o); }
    const list = [...map.values()].sort((a, b) => (b.on - a.on) || (b.n - a.n));
    const box2 = h('div', { style: 'max-height:46vh;overflow:auto' }, list.length ? list.map((o) => rowBtn(o.name || 'Guest', `${o.on ? '접속 중' : '나감'}${o.n ? ` · 채팅 ${o.n}줄` : ''}`, () => { R.who = o.uid; R.name = o.name || 'Guest'; bubble?.('po-off', '어떤 일로 신고하시나요?'); stepWhat(); })) : h('p', { class: 'wp-empty' }, '신고할 수 있는 사람이 없어요'));
    panel.open(card('신고 1/3 · 누구를 신고할까요?', '지금 공원에 있는 사람과 최근 채팅에 나온 사람이에요', box2));
  }
  function stepWhat() {
    const ta = h('textarea', { maxlength: 500, rows: 3, placeholder: '무슨 일이 있었는지 적어 주세요 (선택)', style: 'width:100%;box-sizing:border-box;border:1px solid #ccc;border-radius:10px;padding:8px 10px;font:inherit;font-size:14px;margin:6px 0 10px' });
    ta.value = R.detail;
    const cats = h('div', {}, CATS.map((c) => rowBtn(c, null, () => { R.cat = c; R.detail = ta.value.trim(); bubble?.('po-off', '채팅 기록을 보여 드릴게요. 문제 된 줄을 골라 주세요'); stepLines(); }, R.cat === c)));
    panel.open(card(`신고 2/3 · ${R.name} 님을 무엇으로 신고할까요?`, null, ta, cats, h('div', { class: 'wp-row' }, btn('← 뒤로', () => stepWho(), true))));
  }
  function stepLines() {
    const mine = chatLog().filter((l) => l.uid === R.who).slice(-40);
    const fmt = (ts) => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const list = h('div', { style: 'max-height:40vh;overflow:auto;margin-bottom:10px' }, mine.length ? mine.map((l) => {
      const id = l.ts + ':' + l.text, cb = h('input', { type: 'checkbox', style: 'margin-top:3px' }); cb.checked = R.lines.has(id);
      cb.onchange = () => { if (cb.checked) { if (R.lines.size >= 15) { cb.checked = false; return; } R.lines.add(id); } else R.lines.delete(id); };
      return h('label', { style: 'display:flex;gap:10px;align-items:flex-start;padding:8px 10px;border-radius:10px;background:#f5f7fa;margin-bottom:6px;cursor:pointer;font-size:14px' }, cb, h('span', { style: 'flex:1;word-break:break-word' }, l.text), h('time', { style: 'font-size:12px;color:#999' }, fmt(l.ts)));
    }) : h('p', { class: 'wp-empty' }, '이 사람이 쓴 채팅이 기록에 없어요 (내가 들어온 뒤 본 채팅만 있어요)'));
    const msg = h('p', { class: 'wp-msg' });
    const send = btn('신고하기', () => {
      const lines = mine.filter((l) => R.lines.has(l.ts + ':' + l.text)).map((l) => ({ t: String(l.text).slice(0, 300), at: l.ts }));
      send.disabled = true;
      store.put('world_reports', null, { uid: me.uid, name: (me.name || '').slice(0, 80), target: String(R.who).slice(0, 128), tname: String(R.name).slice(0, 80), cat: R.cat, detail: R.detail.slice(0, 500), lines })
        .then(() => { msg.textContent = '접수됐어요. 관리자가 확인할게요.'; bubble?.('po-off', '신고가 접수되었습니다. 협조 감사합니다!'); setTimeout(close, 1400); },
          (e) => { send.disabled = false; msg.style.color = '#c00'; msg.textContent = '보내지 못했어요 (' + (e.code || e) + ')'; });
    });
    panel.open(card(`신고 3/3 · ${R.name} 님의 채팅`, `${R.cat} · 문제 된 줄을 골라 주세요 (최대 15줄, 없어도 돼요)`, list, msg, h('div', { class: 'wp-row' }, btn('← 뒤로', () => stepWhat(), true), send)));
  }
  return { target, open, hint: () => 'Click  신고하기' };
}
