// 꽃집 FLOWER.(북쪽 줄 lots 'florist', 앞면이 공원(남쪽)). 디자인 시안대로:
// 바깥: 위 흰 띠에 검정 세리프 이탤릭 "FLOWER.", 아래는 굵은 검정 틀 안 통유리(안이 보임) + 가운데 흰 입구 문, 문 양옆과 앞 인도에 화려한 꽃 화분·꽃 양동이.
// 안: 원목 바닥, 벽 선반 2단에 화분 줄(해바라기·선인장·분홍 꽃 …), 왼쪽 A자 원목 스탠드 위 화분 셋, 오른쪽 나무 원목 카운터 + 갈색 똥머리에 해바라기 핀·파랑 앞치마 점원.
// 화분에 마우스를 대면 꽃 이름·꽃말, 클릭으로 고르고 카운터 앞 Shift 로 주문하면 투명 비닐에 싼 꽃다발이 손에(화분이 아님).
// 꽃다발은 fruit.js 의 던지기 물건(kind 'bq:<꽃>')이라 꾹 눌러 던지고, 받은 사람이 클릭으로 주우면 꽃말 카드가 뜬다.
// 좌표: bkit frame(rot 0): 세계 = (x + lx, Z0 + lz).
import * as THREE from 'three';
import { PARK } from './map.js';
import { flatten } from './aquarium.js';
import { lotMid } from './lots.js';
import { tex, M, box, cyl, plane, textTex, frame, rng } from './bkit.js';
import { makeAvatar } from './avatar.js';

export const FLOWERS = {
  sunflower: { n: '해바라기', lang: '당신만을 바라봅니다', c: '#ffd21f', c2: '#6b3e14' },
  cactus: { n: '선인장', lang: '불타는 마음, 굳은 의지', c: '#5f9e4a', c2: '#f25c8a' },
  pink: { n: '분홍 카네이션', lang: '감사, 따뜻한 사랑', c: '#e04fb0', c2: '#f7a8d8' },
  rose: { n: '장미', lang: '사랑해요', c: '#d81e3a', c2: '#a3122a' },
  tulip: { n: '튤립', lang: '사랑의 고백', c: '#ff7a2f', c2: '#ffb36b' },
  lavender: { n: '라벤더', lang: '당신을 기다립니다', c: '#8e6bd6', c2: '#b9a0ec' },
  daisy: { n: '데이지', lang: '순수한 마음', c: '#ffffff', c2: '#ffd21f' },
  hydrangea: { n: '수국', lang: '진심', c: '#6aa6e8', c2: '#b7d4f7' },
};
const FK = Object.keys(FLOWERS);
const W = 6, D = 12, H = 6.6, GH = 4.5, DOOR = 0.8;
const FL = { x: lotMid('florist'), Z0: -(PARK.z1 + 24.5) };
const Fm = frame({ x: FL.x, Z0: FL.Z0, W, D, doors: [{ lx: 0, hw: DOOR }], ceil: GH - 0.3 });

const mats = new Map();
const S = (c, r = 0.7, o = {}) => { const k = c + r + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o })); return mats.get(k); };
const geo = {}; const G = (k, f) => (geo[k] ??= f());
const ball = (p, r, c, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(G('b' + r, () => new THREE.SphereGeometry(r, 8, 6)), S(c, 0.6)); o.position.set(x, y, z); o.scale.set(sx, sy, sz); p.add(o); return o; };
const stem = (p, h, x, z, lean = 0, c = '#4c8f3a') => { const o = new THREE.Mesh(G('s' + h, () => new THREE.CylinderGeometry(0.008, 0.01, h, 5)), S(c, 0.8)); o.position.set(x + Math.sin(lean) * h / 2, h / 2, z); o.rotation.z = -lean; p.add(o); return o; };

// 꽃 한 송이(머리 위치 y 에): 종류별 모양
function bloom(p, k, x, y, z, s = 1, r = Math.random) {
  const F = FLOWERS[k];
  if (k === 'sunflower') {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = -0.5; p.add(g);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ball(g, 0.03 * s, F.c, Math.cos(a) * 0.055 * s, Math.sin(a) * 0.055 * s, 0, 1.6, 0.6, 0.3).rotation.z = a; }
    ball(g, 0.04 * s, F.c2, 0, 0, 0.01, 1, 1, 0.45);
  } else if (k === 'rose' || k === 'tulip') {
    ball(p, 0.035 * s, F.c, x, y, z, 1, k === 'tulip' ? 1.4 : 1.05, 1);
    ball(p, 0.022 * s, F.c2, x, y + 0.03 * s, z, 1, 0.7, 1);
  } else if (k === 'lavender') {
    for (let i = 0; i < 6; i++) ball(p, 0.012 * s, i % 2 ? F.c : F.c2, x, y - i * 0.022 * s, z, 1, 1.3, 1);
  } else if (k === 'daisy') {
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; ball(p, 0.016 * s, F.c, x + Math.cos(a) * 0.028 * s, y, z + Math.sin(a) * 0.028 * s, 1.7, 0.4, 0.7).rotation.y = -a; }
    ball(p, 0.015 * s, F.c2, x, y + 0.006, z, 1, 0.6, 1);
  } else if (k === 'hydrangea') {
    for (let i = 0; i < 9; i++) ball(p, 0.022 * s, i % 3 ? F.c : F.c2, x + (r() - 0.5) * 0.08 * s, y + (r() - 0.5) * 0.05 * s, z + (r() - 0.5) * 0.08 * s);
  } else { // 분홍 꽃 무더기
    for (let i = 0; i < 5; i++) ball(p, 0.018 * s, i % 2 ? F.c : F.c2, x + (r() - 0.5) * 0.05 * s, y + (r() - 0.5) * 0.03 * s, z + (r() - 0.5) * 0.05 * s);
  }
}
// 화분(테라코타) + 식물. 반환: 꽃 높이
function pot(p, k, x, y, z, s = 1, seed = 1) {
  const r = rng(seed * 97 + 13), g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); p.add(g);
  const pm = new THREE.Mesh(G('pot', () => new THREE.CylinderGeometry(0.13, 0.095, 0.22, 14)), S('#b35a36', 0.85)); pm.position.y = 0.11; g.add(pm);
  const rim = new THREE.Mesh(G('rim', () => new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14)), S('#a14e2e', 0.85)); rim.position.y = 0.21; g.add(rim);
  const soil = new THREE.Mesh(G('soil', () => new THREE.CircleGeometry(0.125, 14)), S('#3b2414', 1)); soil.rotation.x = -Math.PI / 2; soil.position.y = 0.225; g.add(soil);
  const top = new THREE.Group(); top.position.y = 0.22; g.add(top);
  if (k === 'cactus') {
    const body = new THREE.Mesh(G('cac', () => new THREE.CapsuleGeometry(0.06, 0.2, 4, 10)), S('#5f9e4a', 0.8)); body.position.y = 0.16; top.add(body);
    for (const sd of [-1, 1]) { const arm = new THREE.Mesh(G('cacA', () => new THREE.CapsuleGeometry(0.032, 0.08, 4, 8)), S('#5f9e4a', 0.8)); arm.position.set(sd * 0.085, 0.17 + sd * 0.03, 0); top.add(arm); const el = new THREE.Mesh(G('cacE', () => new THREE.CapsuleGeometry(0.03, 0.04, 4, 8)), S('#5f9e4a', 0.8)); el.rotation.z = Math.PI / 2; el.position.set(sd * 0.055, 0.12 + sd * 0.03, 0); top.add(el); }
    ball(top, 0.022, '#f25c8a', 0, 0.32, 0); return 0.5 * s;
  }
  const n = k === 'sunflower' ? 1 : 5, hh = k === 'sunflower' ? 0.55 : 0.25;
  for (let i = 0; i < n; i++) {
    const ox = n > 1 ? (r() - 0.5) * 0.14 : 0, oz = n > 1 ? (r() - 0.5) * 0.14 : 0, h = hh * (0.8 + r() * 0.4), lean = n > 1 ? (r() - 0.5) * 0.4 : 0;
    stem(top, h, ox, oz, lean); bloom(top, k, ox + Math.sin(lean) * h, h, oz, k === 'sunflower' ? 1.5 : 1.15, r);
    if (k === 'sunflower') for (const sd of [-1, 1]) { const lf = ball(top, 0.05, '#4c8f3a', sd * 0.05, h * 0.45, 0, 1, 0.25, 0.6); lf.rotation.z = sd * 0.5; }
  }
  return (0.22 + hh + 0.06) * s;
}
// 투명 비닐에 싼 꽃다발(손에 드는 크기). fruit.js 가 kind 'bq:<꽃>' 로 쓴다
export function makeBouquet(k) {
  const g = new THREE.Group(), r = rng(k.length * 31);
  const kk = FLOWERS[k] ? k : 'rose';
  const n = kk === 'sunflower' ? 3 : 7;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = i ? 0.035 : 0, h = 0.2 + r() * 0.04; stem(g, h, Math.cos(a) * rr, Math.sin(a) * rr, (r() - 0.5) * 0.3); bloom(g, kk, Math.cos(a) * rr * 1.6, h, Math.sin(a) * rr * 1.6, kk === 'sunflower' ? 0.9 : 0.9, r); }
  for (let i = 0; i < 4; i++) { const lf = ball(g, 0.03, '#4c8f3a', Math.cos(i * 1.6) * 0.04, 0.16, Math.sin(i * 1.6) * 0.04, 0.5, 1.4, 0.25); lf.rotation.y = i * 1.6; }
  const wrap = new THREE.Mesh(G('wrap', () => new THREE.CylinderGeometry(0.13, 0.025, 0.26, 14, 1, true)), new THREE.MeshStandardMaterial({ color: '#eef6ff', roughness: 0.15, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }));
  wrap.position.y = 0.12; wrap.renderOrder = 4; g.add(wrap);
  const rib = new THREE.Mesh(G('rib', () => new THREE.TorusGeometry(0.032, 0.008, 6, 14)), S(FLOWERS[kk].c2 === '#ffffff' ? '#e04fb0' : FLOWERS[kk].c2, 0.5)); rib.rotation.x = Math.PI / 2; rib.position.y = 0.05; g.add(rib);
  g.position.y = -0.1; const o = new THREE.Group(); o.add(g); o.scale.setScalar(0.9);
  return o;
}

function exterior(g, dyn) {
  const white = M('#ffffff', { rough: 0.6 }), black = M('#111111', { rough: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: '#d8ecf5', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false });
  // 위 흰 띠 + FLOWER. + 옆·뒤 벽 + 지붕
  box(g, 2 * W, H - GH, 0.4, white, 0, GH + (H - GH) / 2, -0.2);
  box(g, 0.4, H, D, white, -W + 0.2, H / 2, -D / 2); box(g, 0.4, H, D, white, W - 0.2, H / 2, -D / 2); box(g, 2 * W, H, 0.4, white, 0, H / 2, -D + 0.2);
  box(g, 2 * W + 0.3, 0.3, D + 0.3, M('#ece8e2'), 0, H + 0.15, -D / 2);
  const t = textTex('FLOWER.', { w: 1024, h: 220, font: 'italic 900 170px "Playfair Display", "Bodoni 72", Didot, Georgia, serif', color: '#111111', align: 'left', x0: 30 });
  plane(g, 2 * W - 0.6, 1.3, new THREE.MeshBasicMaterial({ map: t, transparent: true }), -0.1, GH + 0.95, 0.02);
  // 굵은 검정 틀 + 통유리(문 자리 비움)
  box(g, 2 * W, 0.22, 0.3, black, 0, GH - 0.11, 0); box(g, 2 * W, 0.16, 0.3, black, 0, 0.08, 0);
  for (const s of [-1, 1]) { box(g, 0.22, GH, 0.3, black, s * (W - 0.11), GH / 2, 0); box(g, 0.14, GH, 0.3, black, s * (DOOR + 0.07), GH / 2, 0); }
  box(g, 2 * DOOR + 0.28, 0.14, 0.3, black, 0, 2.95, 0);
  for (const s of [-1, 1]) plane(g, W - DOOR - 0.36, GH - 0.38, glass, s * (DOOR + 0.14 + (W - DOOR - 0.36) / 2), GH / 2, 0.0).renderOrder = 4;
  plane(g, 2 * DOOR, GH - 3.1, glass, 0, 3.02 + (GH - 3.1) / 2 - 0.05, 0).renderOrder = 4;
  // 흰 입구 문(돌아 열림)
  const leaf = new THREE.Group(); leaf.position.set(-DOOR, 0, 0.02); dyn.add(leaf);
  box(leaf, 2 * DOOR, 2.86, 0.07, white, DOOR, 1.45, 0); box(leaf, 2 * DOOR - 0.5, 1.0, 0.02, glass, DOOR, 2.1, 0.045);
  box(leaf, 0.05, 0.3, 0.08, M('#c9a45a', { metal: 0.8, rough: 0.3 }), 2 * DOOR - 0.15, 1.2, 0.07);
  // 문 양옆 화분 줄(해바라기·선인장·분홍) + 앞 인도 꽃 양동이(여러 색)
  const order = ['sunflower', 'cactus', 'pink'];
  let i = 0;
  for (const s of [-1, 1]) for (let x = DOOR + 0.45; x < W - 0.3; x += 0.42, i++) pot(g, order[i % 3], s * x, 0, 0.38, 1.05, i + 3);
  const bucket = (x, k, seed) => {
    const bq = new THREE.Group(); bq.position.set(x, 0, 0.95); g.add(bq);
    cyl(bq, 0.17, 0.14, 0.34, M('#9aa3a8', { metal: 0.7, rough: 0.35 }), 0, 0.17, 0, 14);
    const r = rng(seed); for (let j = 0; j < 9; j++) { const a = r() * 6.28, rr = r() * 0.11, h = 0.42 + r() * 0.2; stem(bq, h, Math.cos(a) * rr, Math.sin(a) * rr, (r() - 0.5) * 0.35); bloom(bq, k, Math.cos(a) * rr * 1.5, h, Math.sin(a) * rr * 1.5, 1.2, r); }
  };
  const outK = ['rose', 'tulip', 'lavender', 'daisy', 'hydrangea', 'pink'];
  [-5.4, -4.6, -3.8, -3.0, -2.2, 2.2, 3.0, 3.8, 4.6, 5.4].forEach((x, j) => bucket(x, outK[j % outK.length], j + 40));
  return { leaf };
}

function interior(g) {
  const picks = [], rects = [];
  const wood = M('#4e2f17', { rough: 0.6 }), log = M('#7a5230', { rough: 0.8 }), tanW = M('#cfb57a', { rough: 0.7 }), shelfM = M('#7b5230', { rough: 0.6 });
  const fl = plane(g, 2 * W - 0.8, D - 0.8, new THREE.MeshStandardMaterial({ map: tex(512, 512, (x, w, h) => { for (let i = 0; i < 10; i++) { x.fillStyle = ['#5a361b', '#4e2f17', '#643d1f'][i % 3]; x.fillRect(0, i * h / 10, w, h / 10); x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, i * h / 10, w, 2); } }, [3, 3]), roughness: 0.55 }), 0, 0.02, -D / 2); fl.rotation.x = -Math.PI / 2;
  const ce = plane(g, 2 * W - 0.8, D - 0.8, M('#fbf8f2', { emissive: '#7d786e', ei: 0.5 }), 0, GH - 0.1, -D / 2); ce.rotation.x = Math.PI / 2;
  const wallM = M('#f7f4ee', { rough: 0.9 });
  plane(g, D - 0.8, GH, wallM, -W + 0.41, GH / 2, -D / 2, Math.PI / 2); plane(g, D - 0.8, GH, wallM, W - 0.41, GH / 2, -D / 2, -Math.PI / 2); plane(g, 2 * W - 0.8, GH, wallM, 0, GH / 2, -D + 0.41);
  // 뒷벽 선반 2단 + 화분 줄
  const order = ['sunflower', 'cactus', 'pink'];
  let n = 0;
  for (const [y, x0] of [[2.9, -4.3], [1.75, -4.6]]) {
    box(g, 9.6, 0.1, 0.45, shelfM, (x0 + x0 + 9.6) / 2 - 0.2 + 0.2, y, -D + 0.65);
    for (let x = x0 + 0.3; x < x0 + 9.3; x += 0.46, n++) { const k = order[n % 3], h = pot(g, k, x, y + 0.05, -D + 0.65, 1.0, n + 7); picks.push({ k, ...Fm.toW(x, -D + 0.65), y: y + 0.05 + h * 0.8 }); }
  }
  // 옆벽 선반(한 단씩)
  for (const s of [-1, 1]) { box(g, 0.45, 0.1, 6.0, shelfM, s * (W - 0.65), 2.2, -6.5); for (let z = -9.2; z < -3.6; z += 0.5, n++) { const k = FK[n % FK.length], h = pot(g, k, s * (W - 0.65), 2.25, z, 0.95, n + 11); picks.push({ k, ...Fm.toW(s * (W - 0.65), z), y: 2.25 + h * 0.8 }); } }
  // 왼쪽 A자 원목 스탠드 + 화분 셋
  { const sx = -3.9, sz = -4.6; box(g, 1.9, 0.08, 0.6, tanW, sx, 1.1, sz); for (const s of [-1, 1]) for (const d of [-1, 1]) { const l = box(g, 0.07, 1.2, 0.07, tanW, sx + s * 0.55 + d * 0.18, 0.55, sz + s * 0.0); l.rotation.z = d * 0.32; }
    ['sunflower', 'cactus', 'pink'].forEach((k, j) => { const h = pot(g, k, sx - 0.6 + j * 0.6, 1.14, sz, 1.1, 60 + j); picks.push({ k, ...Fm.toW(sx - 0.6 + j * 0.6, sz), y: 1.14 + h * 0.8 }); });
    rects.push(Fm.rectW(sx - 1.0, sx + 1.0, sz - 0.35, sz + 0.35)); }
  // 오른쪽 나무 원목 카운터
  const CX = 3.6, CZ = -7.4;
  box(g, 2.6, 0.8, 1.0, log, CX, 0.4, CZ); box(g, 2.7, 0.08, 1.1, M('#8a5a36', { rough: 0.5 }), CX, 0.84, CZ);
  for (let i = 0; i < 5; i++) box(g, 2.62, 0.02, 0.02, M('#5e3d22'), CX, 0.12 + i * 0.15, CZ + 0.51);
  rects.push(Fm.rectW(CX - 1.35, CX + 1.35, CZ - 0.55, CZ + 0.55), Fm.rectW(CX - 1.35, W, CZ - 2.2, CZ - 0.55));
  // 카운터 위 포장지 롤·리본
  { const roll = cyl(g, 0.06, 0.06, 0.7, M('#f2d6e3'), CX - 0.6, 0.94, CZ - 0.2, 12); roll.rotation.z = Math.PI / 2; cyl(g, 0.05, 0.05, 0.05, M('#d81e3a'), CX + 0.5, 0.91, CZ - 0.2, 12); }
  return { picks, rects, counter: Fm.toW(CX - 0.2, CZ + 1.2), clerk: { lx: CX, lz: CZ - 0.85 } };
}

export function buildFlorist(statics, scene) {
  const ext = new THREE.Group(); ext.position.set(FL.x, 0, FL.Z0); statics.add(ext);
  const dyn = new THREE.Group(); dyn.position.copy(ext.position); scene.add(dyn);
  const ex = exterior(ext, dyn);
  const room = new THREE.Group(); room.position.copy(ext.position); room.name = 'florist'; scene.add(room);
  const inner = new THREE.Group(); room.add(inner);
  const inn = interior(inner);
  const flat = flatten(inner); room.remove(inner); room.add(flat);
  // 점원: 갈색 똥머리 + 해바라기 핀 + 파랑 앞치마
  let staff = null;
  {
    staff = makeAvatar({ seed: 'fl-staff', look: { hs: 7, hc: 3, top: 0, tc: 5, bot: 0, bc: 7, bd: 0, ow: 0, ew: 0 } });
    const b = staff.folk.body, aM = M('#0B5394', { rough: 0.75 });
    const bib = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.3, 0.02), aM); bib.position.set(0, 0.28, 0.135); bib.rotation.x = -0.1; b.add(bib);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.012, 0.26), aM); st.position.set(s * 0.06, 0.445, 0); b.add(st); }
    const pin = new THREE.Group(); pin.position.set(0.09, 0.2, 0.05); staff.head.add(pin); pin.rotation.y = 0.6;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; ball(pin, 0.012, '#ffd21f', Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0, 1.6, 0.6, 0.4).rotation.z = a; }
    ball(pin, 0.014, '#6b3e14', 0, 0, 0.004, 1, 1, 0.5);
    const w = Fm.toW(inn.clerk.lx, inn.clerk.lz); staff.g.position.set(w.x, 0, w.z); staff.g.rotation.y = 0; scene.add(staff.g);
  }
  const out = { seats: [], colliders: [], rects: [...Fm.wallRects(), ...inn.rects, Fm.rectW(-W, -DOOR - 0.1, 0.2, 1.15), Fm.rectW(DOOR + 0.1, W, 0.2, 1.15)], labels: [{ n: '꽃집', ...Fm.toW(0, -D / 2) }], rooms: [room], picks: inn.picks };
  out.clampWalk = (P) => { const L = Fm.toL(P.x, P.z); if (L.lz > 1.15 && L.lz < 1.6 && Math.abs(L.lx) < W) return false; return Fm.clampWalk(P); };
  out.inside = Fm.inside; out.camBox = Fm.camBox;
  out.counter = inn.counter; out.Fm = Fm;
  let open = 0;
  out.showNear = (cx, cz) => { const v = Math.hypot(cx - FL.x, cz - (FL.Z0 - D / 2)) < 80; room.visible = v; if (staff) staff.g.visible = v; };
  let greetAt = 0, waveT = 0;
  out.say = null; // main 이 말풍선 함수를 넣는다
  out.staffHead = (o) => staff.head.getWorldPosition(o);
  out.staffShown = () => room.visible;
  out.wave = () => { waveT = 2.5; };
  out.update = (t, dt, P) => {
    const L = P ? Fm.toL(P.x, P.z) : { lx: 99, lz: 99 }, want = Math.abs(L.lx) < 1.6 && Math.abs(L.lz) < 1.8 ? 1 : 0;
    open += (want - open) * Math.min(1, dt * 5); ex.leaf.rotation.y = -open * 1.45;
    if (!room.visible || !P) return;
    const w = staff.g.position, ins = Fm.inside(P.x, P.z), a = ins ? Math.atan2(P.x - w.x, P.z - w.z) : 0;
    let d = a - staff.g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); staff.g.rotation.y += d * Math.min(1, dt * 3);
    const tt = performance.now() / 1000;
    if (ins && Math.hypot(P.x - w.x, P.z - w.z) < 5.5 && tt > greetAt) { greetAt = tt + 25; waveT = 2.5; out.say?.('fl-staff', '어서 오세요! 꽃에 마우스를 대 보세요'); }
    waveT = Math.max(0, waveT - dt);
    staff.update(dt, { moving: false, pose: waveT > 0 ? 'emo:hello' : null });
  };
  return out;
}

// 상호작용: 조준한 화분(꽃말 안내) → 클릭으로 고르기 → 카운터 앞 Shift 주문 → 꽃다발이 손에(fruit.give)
export function createFlorist({ shop, P, aimRay, fruit, toast }) {
  const v = new THREE.Vector3();
  let pick = null;
  const card = document.createElement('div');
  card.style.cssText = 'position:fixed;left:50%;top:22%;transform:translateX(-50%);background:#fff;border-radius:14px;padding:16px 26px;box-shadow:0 8px 30px rgba(0,0,0,.18);font:600 15px Inter,"Asta Sans",system-ui,sans-serif;color:#222;text-align:center;pointer-events:none;opacity:0;transition:opacity .3s;z-index:40';
  document.body.appendChild(card);
  let cardT = 0;
  function showCard(k, from) {
    const F = FLOWERS[k]; if (!F) return;
    card.innerHTML = `<div style="font:italic 900 13px Georgia,serif;letter-spacing:.08em;color:#888">FLOWER.</div><div style="font-size:20px;margin:6px 0 4px">${F.n}</div><div style="color:#555;font-weight:500">꽃말 · ${F.lang}</div>${from ? `<div style="margin-top:8px;color:#999;font-size:12px">${from}</div>` : ''}`;
    card.style.opacity = '1'; cardT = 4.5;
  }
  function target() {
    if (P.sit || !shop.inside(P.x, P.z)) return null;
    const ray = aimRay(); let best = null, ba = 0.13;
    for (const p of shop.picks) {
      if (Math.hypot(p.x - P.x, p.z - P.z) > 3.2) continue;
      v.set(p.x, p.y, p.z).sub(ray.origin); const L = v.length(); if (L < 0.2) continue;
      const a = Math.acos(Math.min(1, v.dot(ray.direction) / L)); if (a < ba) { ba = a; best = p; }
    }
    return best;
  }
  const hint = (t) => `${FLOWERS[t.k].n} · ${FLOWERS[t.k].lang}   Click 고르기`;
  function choose(t) { pick = t.k; toast?.(`${FLOWERS[t.k].n} 꽃다발 — 카운터에서 Shift 로 주문`); }
  const canOrder = () => !!pick && !P.sit && Math.hypot(P.x - shop.counter.x, P.z - shop.counter.z) < 1.6 && !fruit.heldBy(fruit.me);
  function order() { if (!canOrder()) return false; fruit.give('bq:' + pick, [P.x, 1.2, P.z]); showCard(pick, '포장했어요. 꾹 눌러 던지면 선물할 수 있어요'); pick = null; return true; }
  return {
    target, hint, choose, canOrder, order, showCard,
    update(dt) { if (cardT > 0) { cardT -= dt; if (cardT <= 0) card.style.opacity = '0'; } },
    get pick() { return pick; },
  };
}
