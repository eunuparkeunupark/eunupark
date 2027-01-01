// 집의 바닥·벽·가구 결을 로우폴리로: Studio House 의 사진 같은 무늬(house/pix.js) 대신 반듯한 단색 조각(cut.js)을 쓴다.
// house/ 는 복사본이라 고치지 않고, 여기서 무늬를 먼저 넣어 둔다(texOf 는 먼저 넣은 것을 씀). 그래서 home.js 가 맨 처음 불러온다.
import * as THREE from 'three';
import * as CUT from '../cut.js';
import { FLOORS, WALLS, floorCanvasOf, wallCanvasOf, texOf } from '../house/tex.js';
const P = CUT.paint, { planks, bricks, slabs, marble, shards } = CUT;
const canvas = (S, draw) => { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S, S); return c; };

/* ---------- 가구 결: 색에 곱해지는 밝기 ---------- */
const plain = P((x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); });
const SURF = {
  wood: P(shards, ['#ffffff', '#f6f4f1', '#ebe8e3'], 4, 5, 0.02), fabric: plain, leather: plain, marble: P(marble, '#f7f6f3', { n: 5, amp: 0.02 }),
  leaf: (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#d6d6d6'; x.fillRect(w / 2, 0, w / 2, h); }, wicker: P(slabs, ['#ffffff', '#cfcfcf'], { nx: 4, ny: 4, check: true, joint: '#8a8a8a', gap: 0.06 }),
};
for (const k in SURF) { texOf('s:' + k, () => canvas(128, SURF[k]), true); texOf('sh:' + k, () => canvas(4, plain), false); }

/* ---------- 바닥·벽: id → [그리는 법, 한 장이 덮는 cm] ---------- */
const weave = (base) => (x, w, h) => { const n = 4, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.save(); x.beginPath(); x.rect(i * s, j * s, s, s); x.clip(); x.translate(i * s, j * s); planks(x, s, s, base, 3, { cuts: 1, across: !!((i + j) & 1), seed: i * 7 + j * 31 + 3, amp: 0.1, gap: 0.03 }); x.restore(); } };
// 헤링본: 폭 1 : 길이 3 판을 번갈아
const herring = (base) => (x, w, h) => { const u = w / 6, r = [1.05, 0.96, 1.01, 0.91, 1.08, 0.94], C = new THREE.Color(base), g = Math.max(1, w / 200); x.fillStyle = '#' + C.clone().multiplyScalar(0.5).getHexString(); x.fillRect(0, 0, w, h);
  const one = (a, b, p, q, k) => { x.fillStyle = '#' + C.clone().multiplyScalar(r[((k % 6) + 6) % 6] ** 2).getHexString(); for (const dx of [-6, 0, 6]) for (const dy of [-6, 0, 6]) x.fillRect((a + dx) * u + g, (b + dy) * u + g, p * u - g * 2, q * u - g * 2); };
  for (let i = 0; i < 6; i++) { one(i, i, 3, 1, i); one(i, i + 1, 1, 3, i + 3); } };
const flutes = (a, b, n) => (x, w, h) => { const s = w / n; for (let i = 0; i < n; i++) { x.fillStyle = a; x.fillRect(i * s, 0, s * 0.7, h); x.fillStyle = b; x.fillRect(i * s + s * 0.7, 0, s * 0.3, h); } };
const F = {
  oak: [P(planks, '#dcbc8c', 8, { cuts: 2, across: true }), 200], smoked: [P(planks, '#8d7258', 8, { cuts: 2, across: true, seed: 8 }), 200], walnut: [P(planks, '#7d5638', 8, { cuts: 2, across: true, seed: 12 }), 200], ash: [P(planks, '#bdb5a8', 8, { cuts: 2, across: true, seed: 15 }), 200],
  parquet: [weave('#cb9f6c'), 160], herring: [herring('#c4955f'), 120], tile: [P(slabs, ['#f4f2ec', '#edeae3'], { nx: 2, ny: 2, joint: '#cfccc4', gap: 0.02 }), 120], gray_tile: [P(slabs, ['#a7a5a1', '#9c9a96', '#b1afaa'], { nx: 2, ny: 2, joint: '#7f7d79', gap: 0.015 }), 200],
  marble: [P(marble, '#f0ede6', { n: 6, tiles: 2, tint: '#e2dfd8' }), 240], black_marble: [P(marble, '#34353a', { n: 6, tiles: 2, tint: '#45464d', amp: 0.08 }), 240], checker: [P(slabs, ['#f3f0e9', '#35363b'], { nx: 4, ny: 4, check: true, joint: '#bdbab4', gap: 0.02 }), 160],
  terracotta: [P(slabs, ['#c8764f', '#bd6a45', '#d3845c'], { nx: 4, ny: 4, joint: '#dccdb8', gap: 0.05 }), 160], brick: [P(bricks, '#b0624a', { rows: 6, cols: 3, joint: '#8f4b38', odd: ['#bd7056', '#a25540'] }), 140], slate: [P(slabs, ['#5f6569', '#555b5f', '#6a7074'], { nx: 3, ny: 3, jitter: 0.7, joint: '#42474a', gap: 0.03 }), 220],
  concrete: [P(shards, ['#bebbb5', '#b6b3ad', '#c5c2bc'], 5, 4, 0.02), 300], carpet: [P(shards, ['#b5afa6', '#ada79e'], 7, 6, 0.02), 220], carpet_blue: [P(shards, ['#42526b', '#3b4a61'], 7, 9, 0.03), 220],
};
const wood = (base, seed, dark) => P(planks, base, 6, { cuts: 2, seed, across: true, dark });
const WL = {
  paint: [P(shards, ['#ffffff', '#fbfaf8', '#f6f5f2'], 3, 3, 0.006), 320], limewash: [P(shards, ['#ffffff', '#efece6', '#e6e2da'], 5, 7, 0.015), 300], linen: [P(shards, ['#fdf9f0', '#f4efe3'], 6, 9, 0.01), 200], grass: [P(planks, '#eee4cf', 12, { cuts: 3, across: true, amp: 0.04, dark: 0.9, gap: 0.006 }), 160],
  slats: [flutes('#b98754', '#3a2c22', 8), 64], planks: [wood('#cfa271', 4), 180], shiplap: [P(planks, '#f8f6f1', 6, { cuts: 1, across: true, amp: 0.015, dark: 0.78 }), 108], bead: [P(planks, '#fbf9f5', 5, { cuts: 1, amp: 0.012, dark: 0.82, gap: 0.03 }), 50],
  brick: [P(bricks, '#bd6c50', { rows: 8, cols: 4, joint: '#9a5440', odd: ['#c97b5e', '#ad5d44'] }), 130], brick_white: [P(bricks, '#f4f1ea', { rows: 8, cols: 4, joint: '#d8d3c8', amp: 0.04 }), 130], subway: [P(bricks, '#f6f5f1', { rows: 6, cols: 3, joint: '#cdcac3', amp: 0.025 }), 60],
  zellige: [P(slabs, ['#f3efe4', '#e8e3d5', '#faf7ee'], { nx: 5, ny: 5, joint: '#d6d0c2', gap: 0.05 }), 60], mosaic: [P(slabs, ['#f2f1ec', '#dfe3e0', '#e9e4d8'], { nx: 8, ny: 8, joint: '#cfccc4', gap: 0.08 }), 50], marble: [P(marble, '#f5f2ec', { n: 5, tint: '#e6e2da' }), 260], concrete: [P(shards, ['#c6c3bd', '#bdbab4', '#cecbc5'], 5, 11, 0.02), 300],
}; // 여기에 없는 벽지(줄무늬·꽃·잎…)는 그림 벽지라 House 의 그림 그대로
const made = new Map(), cv = (k, f, S) => { const id = k + S; if (!made.has(id)) made.set(id, f()); return made.get(id); };
export const floorCanvas = (id, S = 512) => cv('f' + id, () => (F[id] ? canvas(S, F[id][0]) : floorCanvasOf(id, S)), S);
export const wallCanvas = (id, S = 512) => cv('w' + id, () => (WL[id] ? canvas(S, WL[id][0]) : wallCanvasOf(id, S)), S);
const texture = (c, cm, own) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.setScalar(cm / (own || cm)); return t; };
export const floorTex = (id) => texture(floorCanvas(id), FLOORS[id].cm, F[id]?.[1]), wallTex = (id) => { const k = WALLS[id] ? id : 'paint'; return texture(wallCanvas(k), WALLS[k].cm, WL[k]?.[1]); };
