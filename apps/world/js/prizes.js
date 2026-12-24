// 오락실 경품(arcade.js): 인형뽑기 인형(dl:<종류>)·가챠 피규어(gc:<종류>). fruit.js 의 손에 드는 물건(못 먹음, 던질 수 있음)으로도 쓴다.
// 인형은 보송한 천(거친 재질)·피규어는 반짝이는 비닐. 같은 종류는 지오메트리·재질을 같이 쓴다.
import * as THREE from 'three';

export const DOLLS = {
  cat: { n: '주황 고양이 인형' }, bear: { n: '곰돌이 인형' }, bunny: { n: '토끼 인형' }, duck: { n: '오리 인형' },
  frog: { n: '개구리 인형' }, octo: { n: '문어 인형' }, pig: { n: '돼지 인형' }, penguin: { n: '펭귄 인형' },
};
export const TOYS = {
  robot: { n: '꼬마 로봇', r: '보통' }, dino: { n: '아기 공룡', r: '보통' }, ghost: { n: '유령', r: '보통' }, alien: { n: '외계인', r: '보통' },
  astro: { n: '우주비행사', r: '레어' }, unicorn: { n: '유니콘', r: '레어' }, goldcat: { n: '황금 고양이', r: '전설' },
};
export const DOLL_KEYS = Object.keys(DOLLS), TOY_KEYS = Object.keys(TOYS);
// 가챠 확률(합 1): 보통 4종 = 0.8, 레어 2종 = 0.17, 전설 = 0.03
export const TOY_ODDS = [0.2, 0.2, 0.2, 0.2, 0.085, 0.085, 0.03];
export const prizeName = (kind) => kind.startsWith('dl:') ? DOLLS[kind.slice(3)]?.n : kind.startsWith('gc:') ? TOYS[kind.slice(3)]?.n : null;
export const isPrize = (k) => /^(dl|gc):[a-z]+$/.test(k) && !!prizeName(k);

const MC = new Map();
const plush = (c) => MC.get('p' + c) || MC.set('p' + c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.96 })).get('p' + c);
const vinyl = (c, metal = 0) => MC.get('v' + c + metal) || MC.set('v' + c + metal, new THREE.MeshStandardMaterial({ color: c, roughness: metal ? 0.22 : 0.32, metalness: metal })).get('v' + c + metal);
const G = { s: new THREE.SphereGeometry(1, 14, 10), lo: new THREE.SphereGeometry(1, 8, 6), c: new THREE.CylinderGeometry(1, 1, 1, 12), cone: new THREE.ConeGeometry(1, 1, 12) };
const put = (p, geo, m, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); p.add(o); return o; };
const EYE = () => vinyl('#121212');
// 얼굴: 동그란 검은 눈 + 하이라이트 + 볼터치
function face(p, y, z, r, k = 1, blush = '#ff9aa8') {
  for (const s of [-1, 1]) { put(p, G.lo, EYE(), s * r * 0.36, y, z, r * 0.13 * k, r * 0.15 * k, r * 0.08); put(p, G.lo, vinyl('#ffffff'), s * r * 0.36 - r * 0.04, y + r * 0.05, z + r * 0.06, r * 0.04); put(p, G.lo, plush(blush), s * r * 0.58, y - r * 0.2, z - r * 0.08, r * 0.12, r * 0.07, r * 0.05); }
}

// 인형(서 있는 키 약 0.3m, 손에 들면 0.55배)
function doll(k) {
  const g = new THREE.Group();
  const C = { cat: ['#f08a2c', '#fff3e0'], bear: ['#8a5a36', '#e8c9a0'], bunny: ['#f7f3ee', '#ffb6c8'], duck: ['#ffd23a', '#ff8a1c'], frog: ['#69b34c', '#e9f5d8'], octo: ['#ff7aa8', '#ffd0e0'], pig: ['#ffb3c1', '#ff8aa0'], penguin: ['#26313f', '#ffffff'] }[k];
  const a = plush(C[0]), b = plush(C[1]);
  if (k === 'octo') { // 문어: 둥근 머리 + 말린 다리 8개
    put(g, G.s, a, 0, 0.16, 0, 0.11, 0.12, 0.105); face(g, 0.15, 0.1, 0.11, 1.1);
    for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2; put(g, G.s, a, Math.sin(t) * 0.085, 0.04, Math.cos(t) * 0.085, 0.032, 0.045, 0.032); put(g, G.s, b, Math.sin(t) * 0.11, 0.015, Math.cos(t) * 0.11, 0.024, 0.018, 0.024); }
    return g;
  }
  // 몸 + 배 + 팔다리
  put(g, G.s, a, 0, 0.09, 0, 0.075, 0.085, 0.065);
  put(g, G.s, k === 'penguin' ? b : b, 0, 0.085, 0.038, 0.05, 0.06, 0.035);
  for (const s of [-1, 1]) { put(g, G.s, k === 'duck' ? b : a, s * 0.042, 0.018, 0.02, 0.03, 0.022, 0.035); put(g, G.s, a, s * 0.075, 0.11, 0.01, 0.022, 0.04, 0.022, 0, 0, s * 0.5); }
  // 머리
  const hy = 0.215, hr = 0.085; put(g, G.s, a, 0, hy, 0, hr, hr * 0.92, hr * 0.88);
  if (k === 'cat') { for (const s of [-1, 1]) { put(g, G.cone, a, s * 0.05, hy + 0.08, 0, 0.032, 0.05, 0.022, 0, 0, -s * 0.3); put(g, G.cone, plush('#ffb6a0'), s * 0.05, hy + 0.077, 0.008, 0.018, 0.032, 0.01, 0, 0, -s * 0.3); }
    for (let i = 0; i < 3; i++) put(g, G.c, plush('#c85f14'), 0, hy + 0.06 - i * 0.012, -0.04 + i * 0.012, 0.012, 0.004, 0.02, 0.4 * i); put(g, G.s, b, 0, hy - 0.03, 0.065, 0.04, 0.03, 0.025); }
  if (k === 'bear') { for (const s of [-1, 1]) { put(g, G.s, a, s * 0.065, hy + 0.06, -0.005, 0.03, 0.03, 0.018); put(g, G.s, b, s * 0.065, hy + 0.06, 0.005, 0.017, 0.017, 0.01); } put(g, G.s, b, 0, hy - 0.025, 0.068, 0.038, 0.028, 0.025); put(g, G.lo, EYE(), 0, hy - 0.012, 0.09, 0.012, 0.009, 0.008); }
  if (k === 'bunny') { for (const s of [-1, 1]) { put(g, G.s, a, s * 0.03, hy + 0.12, -0.01, 0.022, 0.07, 0.016, 0, 0, -s * 0.15); put(g, G.s, b, s * 0.03, hy + 0.12, 0.003, 0.012, 0.055, 0.008, 0, 0, -s * 0.15); } put(g, G.lo, plush('#ff8aa8'), 0, hy - 0.015, 0.082, 0.01, 0.008, 0.006); }
  if (k === 'duck') { put(g, G.s, b, 0, hy - 0.02, 0.08, 0.04, 0.016, 0.035); for (let i = 0; i < 3; i++) put(g, G.s, a, (i - 1) * 0.012, hy + 0.085, -0.01, 0.01, 0.02, 0.01, 0, 0, (i - 1) * 0.4); }
  if (k === 'frog') { for (const s of [-1, 1]) { put(g, G.s, a, s * 0.042, hy + 0.06, 0.02, 0.032); put(g, G.lo, vinyl('#ffffff'), s * 0.042, hy + 0.065, 0.045, 0.022); put(g, G.lo, EYE(), s * 0.042, hy + 0.065, 0.064, 0.011); } put(g, G.c, plush('#c8324a'), 0, hy - 0.025, 0.07, 0.035, 0.006, 0.01, 0, 0, Math.PI / 2); }
  if (k === 'pig') { put(g, G.c, b, 0, hy - 0.015, 0.08, 0.03, 0.02, 0.03, Math.PI / 2); for (const s of [-1, 1]) { put(g, G.lo, EYE(), s * 0.01, hy - 0.015, 0.091, 0.005); put(g, G.cone, a, s * 0.05, hy + 0.07, 0, 0.025, 0.035, 0.015, 0.3, 0, -s * 0.4); } }
  if (k === 'penguin') { put(g, G.s, b, 0, hy - 0.01, 0.045, 0.06, 0.055, 0.045); put(g, G.cone, plush('#ffa31a'), 0, hy - 0.02, 0.095, 0.015, 0.03, 0.015, Math.PI / 2); for (const s of [-1, 1]) put(g, G.s, plush('#ffa31a'), s * 0.04, 0.006, 0.04, 0.03, 0.01, 0.04); }
  if (k === 'cat') face(g, hy + 0.005, hr * 0.85, hr, 1); else if (k === 'frog') {} else face(g, hy + 0.01, hr * 0.86, hr, 0.95);
  return g;
}
// 가챠 피규어(키 약 0.12m)
function toy(k) {
  const g = new THREE.Group();
  if (k === 'robot') { const m = vinyl('#c9d3de', 0.6), r = vinyl('#e53935');
    put(g, G.c, m, 0, 0.045, 0, 0.03, 0.05, 0.025); put(g, G.c, m, 0, 0.095, 0, 0.026, 0.04, 0.026); put(g, G.s, vinyl('#59d0ff'), 0, 0.097, 0.024, 0.016, 0.008, 0.004);
    put(g, G.c, r, 0, 0.125, 0, 0.003, 0.02, 0.003); put(g, G.s, r, 0, 0.137, 0, 0.007); for (const s of [-1, 1]) { put(g, G.c, m, s * 0.04, 0.05, 0, 0.008, 0.04, 0.008); put(g, G.c, r, s * 0.015, 0.012, 0, 0.01, 0.024, 0.012); } put(g, G.c, r, 0, 0.05, 0.02, 0.012, 0.004, 0.012, Math.PI / 2); }
  else if (k === 'dino') { const m = vinyl('#4caf50'), b = vinyl('#c5e8a6');
    put(g, G.s, m, 0, 0.045, 0, 0.035, 0.04, 0.045); put(g, G.s, b, 0, 0.04, 0.025, 0.025, 0.03, 0.02); put(g, G.s, m, 0, 0.1, 0.02, 0.03, 0.028, 0.035); put(g, G.cone, m, 0, 0.04, -0.05, 0.015, 0.05, 0.015, -Math.PI / 2 - 0.4);
    for (let i = 0; i < 4; i++) put(g, G.cone, vinyl('#ffb300'), 0, 0.12 - i * 0.02, 0.01 - i * 0.02, 0.008, 0.016, 0.004, -0.4 * i); for (const s of [-1, 1]) { put(g, G.lo, EYE(), s * 0.014, 0.108, 0.046, 0.005); put(g, G.s, m, s * 0.025, 0.012, 0.01, 0.014, 0.012, 0.018); } }
  else if (k === 'ghost') { const m = vinyl('#f4f4fb');
    put(g, G.s, m, 0, 0.085, 0, 0.042, 0.045, 0.04); put(g, G.c, m, 0, 0.045, 0, 0.042, 0.06, 0.04); for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; put(g, G.s, m, Math.sin(t) * 0.03, 0.016, Math.cos(t) * 0.03, 0.016); }
    for (const s of [-1, 1]) put(g, G.lo, EYE(), s * 0.014, 0.09, 0.038, 0.007, 0.01, 0.005); put(g, G.lo, vinyl('#ff7aa0'), 0, 0.072, 0.04, 0.007, 0.005, 0.004); }
  else if (k === 'alien') { const m = vinyl('#8bdc5a');
    put(g, G.c, m, 0, 0.04, 0, 0.022, 0.05, 0.02); put(g, G.s, m, 0, 0.1, 0, 0.038, 0.032, 0.034); for (const s of [-1, 1]) { put(g, G.s, EYE(), s * 0.017, 0.1, 0.028, 0.013, 0.008, 0.006, 0, 0, s * 0.4); put(g, G.c, m, s * 0.012, 0.14, 0, 0.002, 0.03, 0.002, 0, 0, s * 0.3); put(g, G.s, vinyl('#ffe24d'), s * 0.017, 0.157, 0, 0.006); } }
  else if (k === 'astro') { const w = vinyl('#ffffff'), o = vinyl('#ff7a1a');
    put(g, G.c, w, 0, 0.04, 0, 0.028, 0.055, 0.024); put(g, G.s, w, 0, 0.1, 0, 0.036); put(g, G.s, vinyl('#1b2440', 0.5), 0, 0.1, 0.02, 0.026, 0.02, 0.018); put(g, G.s, vinyl('#9fd8ff', 0.5), -0.008, 0.106, 0.034, 0.006, 0.004, 0.002);
    put(g, G.c, o, 0, 0.055, 0.022, 0.014, 0.012, 0.004); for (const s of [-1, 1]) put(g, G.c, w, s * 0.035, 0.05, 0, 0.01, 0.04, 0.01); put(g, G.c, vinyl('#cfd6de', 0.5), 0, 0.05, -0.03, 0.02, 0.045, 0.012); }
  else if (k === 'unicorn') { const m = vinyl('#ffffff'), p = vinyl('#ff8ad8'), bl = vinyl('#8ad0ff');
    put(g, G.s, m, 0, 0.055, 0, 0.03, 0.03, 0.05); for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) put(g, G.c, m, x * 0.018, 0.022, z * 0.03, 0.007, 0.04, 0.007);
    put(g, G.s, m, 0, 0.1, 0.04, 0.022, 0.024, 0.028); put(g, G.cone, vinyl('#ffd54a', 0.6), 0, 0.135, 0.05, 0.005, 0.03, 0.005, 0.4); for (let i = 0; i < 4; i++) put(g, G.s, i % 2 ? p : bl, 0, 0.12 - i * 0.012, 0.025 - i * 0.012, 0.01); put(g, G.s, p, 0, 0.06, -0.05, 0.012, 0.025, 0.012, -0.5); }
  else { const m = vinyl('#f2c23c', 0.9); // 황금 고양이(복 고양이): 한 손 들고 방울
    put(g, G.s, m, 0, 0.045, 0, 0.038, 0.042, 0.034); put(g, G.s, m, 0, 0.1, 0, 0.035, 0.032, 0.032); for (const s of [-1, 1]) put(g, G.cone, m, s * 0.022, 0.135, 0, 0.012, 0.018, 0.01, 0, 0, -s * 0.3);
    put(g, G.s, m, 0.04, 0.1, 0.01, 0.012, 0.025, 0.012, 0, 0, -0.3); put(g, G.s, vinyl('#c62828'), 0, 0.075, 0.03, 0.03, 0.006, 0.006); put(g, G.s, vinyl('#ffe08a', 0.9), 0, 0.068, 0.035, 0.008);
    for (const s of [-1, 1]) put(g, G.lo, EYE(), s * 0.013, 0.104, 0.03, 0.005, 0.003, 0.003); }
  return g;
}
// 손에 드는 크기로 감싼 그룹(userData.body = 몸)
export function makePrize(kind) {
  const g = new THREE.Group(), dl = kind.startsWith('dl:'), inner = dl ? doll(kind.slice(3)) : toy(kind.slice(3));
  inner.scale.setScalar(dl ? 0.62 : 1.25); inner.position.y = dl ? -0.06 : -0.06; g.add(inner);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.body = g; return g;
}
// 기계 안에 쌓는 인형(원래 크기)
export const dollMesh = (k) => doll(k);
export const toyMesh = (k) => toy(k);
