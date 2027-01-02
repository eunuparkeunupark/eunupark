// 차 세 종류(세단·해치백·작은 SUV). 옆모양을 압출해 둥근 차체·바퀴 아치·기울어진 유리를 만들고,
// 같은 재질끼리는 종류마다 한 지오메트리로 합쳐 둔다(차 한 대 = 메시 8개). 앞은 +z.
import { melt } from './gfx.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

const KINDS = {
  sedan: { L: 4.4, W: 1.8, wb: 1.35, wr: 0.34, y0: 0.3, belt: 0.98, hood: 0.86, deck: 0.94, cab: [[-1.3, 0.98], [-0.72, 1.42], [0.42, 1.44], [1.08, 0.98]] },
  hatch: { L: 3.9, W: 1.74, wb: 1.24, wr: 0.32, y0: 0.3, belt: 0.98, hood: 0.84, deck: 0.98, cab: [[-1.86, 0.98], [-1.74, 1.44], [0.32, 1.46], [0.95, 0.98]] },
  suv: { L: 4.6, W: 1.9, wb: 1.42, wr: 0.4, y0: 0.4, belt: 1.16, hood: 1.06, deck: 1.14, cab: [[-2.18, 1.16], [-2.05, 1.76], [0.55, 1.78], [1.18, 1.16]] },
};
export const CAR_KINDS = Object.keys(KINDS);

const flat = (g) => (g.index ? g.toNonIndexed() : g);
const merge = (list) => mergeGeometries(list.map((g) => { g = flat(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
// 옆모양(u = 앞뒤, y) → 폭 w 로 압출, 가운데 정렬
function extrude(shape, w, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 });
  g.rotateY(-Math.PI / 2); g.translate((w - bevel * 2) / 2, 0, 0);
  return g;
}
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const cache = {};
function parts(kind) {
  if (cache[kind]) return cache[kind];
  const K = KINDS[kind], h = K.L / 2, ar = K.wr + 0.07, cabF = K.cab[3][0], cabB = K.cab[0][0];
  // 차체: 뒤 아래 → 트렁크 → 지붕선(벨트) → 보닛 → 앞 → 아래(바퀴 아치 두 개)
  const s = new THREE.Shape();
  s.moveTo(-h, K.y0 + 0.05);
  s.lineTo(-h, K.deck - 0.16); s.quadraticCurveTo(-h, K.deck, -h + 0.22, K.deck);
  s.lineTo(cabB - 0.05, K.belt); s.lineTo(cabF + 0.1, K.belt);
  s.quadraticCurveTo(cabF + 0.55, K.belt - 0.02, h - 0.35, K.hood); s.quadraticCurveTo(h, K.hood - 0.03, h, K.hood - 0.22);
  s.lineTo(h, K.y0 + 0.05); s.quadraticCurveTo(h, K.y0, h - 0.08, K.y0);
  s.lineTo(K.wb + ar, K.y0); s.lineTo(K.wb + ar, K.wr); s.absarc(K.wb, K.wr, ar, 0, Math.PI, false);
  s.lineTo(-K.wb + ar, K.y0); s.lineTo(-K.wb + ar, K.wr); s.absarc(-K.wb, K.wr, ar, 0, Math.PI, false);
  s.lineTo(-K.wb - ar, K.y0); s.lineTo(-h + 0.08, K.y0); s.quadraticCurveTo(-h, K.y0, -h, K.y0 + 0.05);
  const body = extrude(s, K.W, 0.06);
  // 유리 온실(앞뒤 기울어짐) + 지붕(차체 색)
  const c = K.cab, gs = new THREE.Shape(); gs.moveTo(c[0][0], c[0][1]); gs.lineTo(c[1][0], c[1][1]); gs.lineTo(c[2][0], c[2][1]); gs.lineTo(c[3][0], c[3][1]); gs.lineTo(c[0][0], c[0][1]);
  const glassG = extrude(gs, K.W - 0.26, 0.04);
  const rs = new THREE.Shape(); const r0 = c[1][0] + 0.02, r1 = c[2][0] - 0.02, ry0 = c[1][1] - 0.02, ry1 = c[2][1] - 0.02;
  rs.moveTo(r0 - 0.03, ry0); rs.lineTo(r1 + 0.03, ry1); rs.lineTo(r1, ry1 + 0.06); rs.lineTo(r0, ry0 + 0.06); rs.lineTo(r0 - 0.03, ry0);
  const roof = extrude(rs, K.W - 0.2, 0.03);
  const bodyG = merge([body, roof]);
  // 검은 부품: 타이어·범퍼·그릴·B 필러·사이드미러·창 아래 몰딩
  const black = [], chrome = [], plate = [], head = [], tail = [];
  const wx = K.W / 2 - 0.14;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    black.push(new THREE.CylinderGeometry(K.wr, K.wr, 0.24, 20).rotateZ(Math.PI / 2).translate(sx * wx, K.wr, sz * K.wb));
    chrome.push(new THREE.CylinderGeometry(K.wr * 0.58, K.wr * 0.58, 0.25, 16).rotateZ(Math.PI / 2).translate(sx * (wx + 0.005), K.wr, sz * K.wb));
    black.push(new THREE.CylinderGeometry(K.wr * 0.2, K.wr * 0.2, 0.26, 10).rotateZ(Math.PI / 2).translate(sx * (wx + 0.01), K.wr, sz * K.wb));
  }
  black.push(box(K.W + 0.04, 0.2, 0.16, 0, K.y0 + 0.13, h + 0.02), box(K.W + 0.04, 0.2, 0.16, 0, K.y0 + 0.13, -h - 0.02));
  black.push(box(K.W * 0.5, 0.16, 0.03, 0, K.hood - 0.33, h + 0.01)); // 그릴
  const midU = (c[1][0] + c[2][0]) / 2;
  for (const sx of [-1, 1]) {
    black.push(box(0.04, c[1][1] - K.belt, 0.12, sx * (K.W / 2 - 0.13), (K.belt + c[1][1]) / 2, midU)); // B 필러
    black.push(box(0.16, 0.1, 0.1, sx * (K.W / 2 + 0.06), K.belt + 0.1, cabF - 0.12)); // 사이드미러
    black.push(box(0.03, 0.03, cabF - cabB - 0.3, sx * (K.W / 2 - 0.02), K.belt - 0.12, (cabF + cabB) / 2)); // 몰딩
    head.push(box(0.36, 0.12, 0.05, sx * (K.W / 2 - 0.32), K.hood - 0.13, h + 0.005));
    tail.push(box(0.38, 0.13, 0.05, sx * (K.W / 2 - 0.3), K.deck - 0.17, -h - 0.005));
  }
  plate.push(box(0.5, 0.14, 0.03, 0, K.y0 + 0.16, h + 0.11), box(0.5, 0.14, 0.03, 0, K.deck - 0.42, -h - 0.02));
  return (cache[kind] = { K, body: bodyG, glass: glassG, black: merge(black), chrome: merge(chrome), plate: merge(plate), head: merge(head), tail: merge(tail) });
}

const bodyMats = {}, whole = {}; // whole = 차 한 대를 한 덩이로(색마다 한 번)
const glassM = new THREE.MeshStandardMaterial({ color: '#1a232c', metalness: 0.65, roughness: 0.06 });
const blackM = new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.65 });
const chromeM = new THREE.MeshStandardMaterial({ color: '#c9cdd1', metalness: 1, roughness: 0.25 });
const plateM = new THREE.MeshStandardMaterial({ color: '#f2efe4', roughness: 0.6 });
const paint = (color) => bodyMats[color] || (bodyMats[color] = new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.28 }));

// lights: { headM, tailM } (밤에 함께 밝아지는 공용 재질)
export function makeCar(color, kind, lights) {
  const P = parts(kind), g = new THREE.Group(), key = kind + color;
  const add = (geo, m, shadow = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; g.add(o); return o; };
  if (!whole[key]) { const t = new THREE.Group(), put = (geo, m) => t.add(new THREE.Mesh(geo, m)); put(P.body, paint(color)); put(P.glass, glassM); put(P.black, blackM); put(P.chrome, chromeM); put(P.plate, plateM); whole[key] = melt(t); }
  add(whole[key].geometry, whole[key].material);
  add(P.head, lights.headM, false); add(P.tail, lights.tailM, false);
  g.userData.front = P.K.L / 2;
  return g;
}
