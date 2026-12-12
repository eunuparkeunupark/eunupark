// 캐릭터 꾸미기: 머리 모양·머리 색·상의·하의·장신구를 진짜 3D 메시로 Folk(js/v/folk.js) 위에 입힌다.
// look = {hs 머리 모양, hc 머리 색, top 상의, tc 상의 색, bot 하의, bc 하의 색, acc 장신구 비트(1 선글라스·2 금목걸이·4 시계)}
// 문자열로는 숫자 7자리(encode/decode). presence 행 `look`·P2P `lk` 로 남에게 보낸다.
// 좌표는 Folk 기준(키 0.9, avatar.js 가 2배): 몸통 원기둥 y 0.06~0.44(반지름 0.16→0.1), 머리 중심 y 0.62·두개골 r 0.21, 팔 회전축 (±0.11, 0.4).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

export const HAIRS = [
  { k: 'curly', n: '뽀글머리' }, { k: 'buzz', n: 'Buzz cut' }, { k: 'braid', n: '머리 땋아서 묶기' }, { k: 'long', n: '긴 머리' },
  { k: 'bangs', n: '덮머리' }, { k: 'part', n: '가르마' }, { k: 'slick', n: '올빽' }, { k: 'bald', n: '빡빡이' },
];
export const HAIR_COLORS = ['#F7DDB1', '#F1C232', '#452A0D', '#AB7C49', '#000000'];
export const TOPS = [{ k: 'tee', n: '티셔츠' }, { k: 'tank', n: '난닝' }, { k: 'hoodie', n: '후드티' }, { k: 'shirt', n: '셔츠' }];
export const BOTTOMS = [{ k: 'pants', n: '바지' }, { k: 'skirt', n: '치마' }];
export const CLOTH = ['#CC0000', '#0B5394', '#674EA7', '#F1C232', '#6AA84F', '#FFFFFF', '#999999', '#000000'];
export const ACCS = [{ k: 'shades', n: '선글라스', bit: 1 }, { k: 'chain', n: '금목걸이', bit: 2 }, { k: 'watch', n: '시계', bit: 4 }];

const clampI = (v, n) => { v = Math.floor(+v || 0); return v >= 0 && v < n ? v : 0; };
export function normLook(o) {
  o = o || {};
  return { hs: clampI(o.hs, HAIRS.length), hc: clampI(o.hc, HAIR_COLORS.length), top: clampI(o.top, TOPS.length), tc: clampI(o.tc, CLOTH.length), bot: clampI(o.bot, BOTTOMS.length), bc: clampI(o.bc, CLOTH.length), acc: clampI(o.acc, 8) };
}
export const encode = (l) => { l = normLook(l); return `${l.hs}${l.hc}${l.top}${l.tc}${l.bot}${l.bc}${l.acc}`; };
export function decode(s) {
  if (typeof s !== 'string' || !/^[0-9]{7}$/.test(s)) return null;
  const d = [...s].map(Number);
  return normLook({ hs: d[0], hc: d[1], top: d[2], tc: d[3], bot: d[4], bc: d[5], acc: d[6] });
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// 꾸민 적 없는 사람·로봇: uid 로 정해지는 기본 모양
export function defaultLook(seed) {
  const h = hash(seed);
  return normLook({ hs: h % 7, hc: (h >> 4) % HAIR_COLORS.length, top: (h >> 8) % TOPS.length, tc: (h >> 11) % CLOTH.length, bot: (h >> 14) % 4 === 0 ? 1 : 0, bc: [1, 7, 6, 1, 7][(h >> 17) % 5], acc: (h >> 20) % 9 === 0 ? 1 : 0 });
}
export const topColor = (l) => CLOTH[normLook(l).tc];

// ── 재질·도움 ──
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.62, metalness: o.m ?? 0, side: o.side ?? THREE.FrontSide });
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
const lift = (c, k) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString();
const rAt = (y) => 0.16 - ((y - 0.06) / 0.38) * 0.06; // 몸통 반지름(높이 y)
const YW = 0.2; // 허리
const UP = new THREE.Vector3(0, 1, 0);

// 모양마다 만든 기하는 한 번만(사람이 많아도 같은 것을 같이 쓴다). 재질은 사람마다 새로(젖음·붉어짐을 따로 바꾸므로)
const GEO = new Map();
const geo = (key, make) => { let g = GEO.get(key); if (!g) { g = make(); g.userData.shared = true; GEO.set(key, g); } return g; };
const sph = (r, ws = 18, hs = 12, ...a) => new THREE.SphereGeometry(r, ws, hs, ...a);

// 머리 덮개(앞이마는 드러나고 뒤로 기운 반구) + 뒤통수
const capG = (tilt, cover = 0.42, r = 0.226) => geo(`cap${tilt}|${cover}|${r}`, () => { const g = sph(r, 30, 14, 0, Math.PI * 2, 0, Math.PI * cover); g.rotateX(tilt); g.translate(0, 0.012, 0); return g; });
const backG = (len, r = 0.232) => geo(`back${len}|${r}`, () => { const g = sph(r, 30, 16, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0, Math.PI * len); g.translate(0, 0.004, 0); return g; });

function curlyG() {
  return geo('curly', () => {
    const parts = [], N = 96, ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, rr = Math.sqrt(1 - y * y), a = i * ga, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (y < -0.28) continue; // 목 아래
      if (z > 0.2 && y < 0.5) continue; // 얼굴
      if (Math.abs(x) > 0.8 && y < 0.05 && z > -0.2) continue; // 귀 옆은 짧게
      const r = 0.062 + ((i * 37) % 7) * 0.003, d = 0.205 + ((i * 13) % 5) * 0.004;
      const g = sph(r, 9, 7); g.translate(x * d, y * d + 0.03, z * d); parts.push(g);
    }
    return mergeGeometries(parts);
  });
}
function braidG() {
  return geo('braid', () => {
    const parts = [];
    for (let i = 0; i < 7; i++) {
      const r = 0.048 - i * 0.0035, g = sph(r, 12, 9);
      g.scale(1, 0.85, 0.9); g.translate((i % 2 ? 1 : -1) * 0.012, -0.03 - i * 0.052, -0.245 + i * 0.006); parts.push(g);
    }
    const tip = new THREE.ConeGeometry(0.03, 0.07, 10); tip.rotateX(Math.PI); tip.translate(0, -0.42, -0.2); parts.push(tip);
    return mergeGeometries(parts.map((p) => p.toNonIndexed()));
  });
}

// ── 부품 만들기 ──
// 머리(머리 그룹에 붙는다)
function hairParts(k, color) {
  const hm = M(color, { r: k === 'slick' ? 0.32 : k === 'buzz' ? 0.95 : 0.68, side: THREE.DoubleSide });
  const dark = M(shade(color, 0.55), { r: 0.8 });
  const out = [];
  const add = (g, m = hm, p, s, r) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (s) o.scale.set(...s); if (r) o.rotation.set(...r); out.push(o); return o; };
  if (k === 'curly') add(curlyG(), M(color, { r: 0.8 }));
  else if (k === 'buzz') { add(capG(-0.28, 0.46, 0.214)); add(backG(0.6, 0.215)); }
  else if (k === 'braid') {
    add(capG(-0.32)); add(backG(0.7));
    add(geo('bun', () => sph(0.082, 16, 12)), M(color, { r: 0.7 }), [0, 0.14, -0.2]);
    add(geo('tie', () => new THREE.TorusGeometry(0.05, 0.014, 8, 18)), M('#d33b3b', { r: 0.5 }), [0, 0.1, -0.19], null, [1.1, 0, 0]);
    add(braidG(), M(color, { r: 0.7 }));
    add(geo('tie2', () => new THREE.TorusGeometry(0.028, 0.009, 6, 14)), M('#d33b3b', { r: 0.5 }), [0, -0.37, -0.208], null, [Math.PI / 2, 0, 0]);
  } else if (k === 'long') {
    add(capG(-0.32)); add(backG(0.88));
    add(geo('longSheet', () => new THREE.CylinderGeometry(0.222, 0.245, 0.36, 28, 1, true, 0.85, Math.PI * 2 - 1.7)), hm, [0, -0.17, -0.005]);
    for (const x of [-1, 1]) add(geo('lock', () => sph(0.06, 12, 10)), M(color, { r: 0.68 }), [x * 0.19, -0.13, 0.06], [0.55, 1.9, 0.75]);
  } else if (k === 'bangs') {
    add(capG(-0.2)); add(backG(0.64));
    add(geo('fringe', () => sph(0.232, 30, 10, Math.PI / 2 - 1.15, 2.3, Math.PI * 0.08, Math.PI * 0.32)));
  } else if (k === 'part') {
    add(capG(-0.32)); add(backG(0.62));
    add(geo('swoop', () => sph(0.12, 16, 10)), M(color, { r: 0.68 }), [0.06, 0.19, 0.1], [1.35, 0.45, 0.9], [0, 0, -0.3]);
    add(geo('partLine', () => new THREE.TorusGeometry(0.226, 0.005, 4, 32, 1.0)), dark, [-0.05, 0.012, 0], null, [0, Math.PI / 2, 0.55]);
  } else if (k === 'slick') {
    add(capG(-0.5, 0.46, 0.224)); add(backG(0.68, 0.23));
    add(geo('pomp', () => sph(0.1, 18, 10)), M(color, { r: 0.32 }), [0, 0.2, 0.03], [1.55, 0.5, 1.15], [-0.25, 0, 0]);
    for (const x of [-0.07, 0, 0.07]) add(geo('comb', () => new THREE.TorusGeometry(0.229, 0.004, 4, 30, 1.5)), dark, [x, 0.01, 0], null, [0, Math.PI / 2, 0.2]);
  }
  return out;
}

// 소매: 어깨(팔 회전축)에서 손 쪽으로 frac 만큼(팔 그룹에 붙는다)
function sleeve(arm, hand, frac, color) {
  const v = hand.position.clone(), L = v.length() * frac, dir = v.clone().normalize();
  const g = new THREE.CylinderGeometry(0.046, 0.054, L, 16);
  const m = new THREE.Mesh(g, M(color, { r: 0.75 }));
  m.position.copy(dir).multiplyScalar(L / 2); m.quaternion.setFromUnitVectors(UP, dir);
  const cap = new THREE.Mesh(geo('shoulder', () => sph(0.056, 16, 12)), m.material);
  return [m, cap];
}

// 상의(몸통 그룹·팔 그룹에 붙는다)
function topParts(k, color, f) {
  const cm = M(color, { r: 0.78 }), out = [];
  const add = (parent, g, m = cm, p, r, s) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); if (s) o.scale.set(...s); out.push([parent, o]); return o; };
  const e = 0.004;
  if (k === 'tank') {
    const y1 = 0.405;
    add(f.body, geo('tankBody', () => new THREE.CylinderGeometry(rAt(y1) + e, rAt(YW) + e, y1 - YW, 28)), cm, [0, (y1 + YW) / 2, 0]);
    for (const x of [-0.055, 0.055]) for (const z of [1, -1]) add(f.body, geo('strap', () => new THREE.BoxGeometry(0.026, 0.05, 0.008)), cm, [x, 0.425, z * (rAt(0.425) + 0.003)], [-z * 0.16, 0, 0]);
    return out;
  }
  add(f.body, geo('topBody', () => new THREE.CylinderGeometry(0.1 + e, rAt(YW) + e, 0.44 - YW, 28)), cm, [0, (0.44 + YW) / 2, 0]);
  add(f.body, geo('topLid', () => new THREE.CircleGeometry(0.104, 24)), cm, [0, 0.4405, 0], [-Math.PI / 2, 0, 0]);
  const long = k === 'hoodie' || k === 'shirt';
  for (const arm of [f.armL, f.armR]) { const [s, cap] = sleeve(arm, arm.children[0], long ? 0.78 : 0.4, color); out.push([arm, s], [arm, cap]); }
  if (k === 'tee') add(f.body, geo('collar', () => new THREE.TorusGeometry(0.098, 0.009, 8, 28)), M(shade(color, 0.82), { r: 0.8 }), [0, 0.437, 0], [Math.PI / 2, 0, 0]);
  if (k === 'hoodie') {
    add(f.body, geo('hood', () => new THREE.TorusGeometry(0.098, 0.04, 10, 22, Math.PI)), cm, [0, 0.445, 0], [-Math.PI / 2, 0, 0]);
    add(f.body, geo('hoodBack', () => sph(0.09, 16, 12)), cm, [0, 0.43, -0.12], null, [1.15, 0.85, 0.6]);
    add(f.body, geo('pocket', () => new THREE.BoxGeometry(0.13, 0.065, 0.014)), M(shade(color, 0.88), { r: 0.85 }), [0, 0.265, rAt(0.265) + 0.006], [-0.157, 0, 0]);
    for (const x of [-0.028, 0.028]) add(f.body, geo('cord', () => new THREE.CylinderGeometry(0.0055, 0.0055, 0.085, 6)), M('#f4f4f4', { r: 0.6 }), [x, 0.39, rAt(0.39) + 0.012]);
  }
  if (k === 'shirt') {
    const col = M(lift(color, 0.12), { r: 0.7 });
    for (const sd of [-1, 1]) add(f.body, geo('flap', () => new THREE.BoxGeometry(0.07, 0.04, 0.012)), col, [sd * 0.034, 0.433, 0.088], [-0.55, 0, sd * 0.55]);
    add(f.body, geo('placket', () => new THREE.BoxGeometry(0.014, 0.21, 0.006)), M(shade(color, 0.86), { r: 0.75 }), [0, 0.315, rAt(0.315) + 0.005], [-0.157, 0, 0]);
    const bt = M(color === '#FFFFFF' ? '#9a9a9a' : '#f6f6f6', { r: 0.4 });
    for (const y of [0.395, 0.345, 0.295, 0.245]) add(f.body, geo('button', () => sph(0.0075, 8, 6)), bt, [0, y, rAt(y) + 0.009]);
  }
  return out;
}

function bottomParts(k, color, f) {
  const out = [], m = M(color, { r: 0.8 });
  const add = (g, mm = m, p, r) => { const o = new THREE.Mesh(g, mm); if (p) o.position.set(...p); if (r) o.rotation.set(...r); out.push([f.body, o]); return o; };
  if (k === 'skirt') {
    add(geo('skirt', () => new THREE.CylinderGeometry(rAt(YW) + 0.006, 0.205, 0.155, 30, 1, true)), M(color, { r: 0.8, side: THREE.DoubleSide }), [0, YW - 0.0775, 0]);
    add(geo('band', () => new THREE.TorusGeometry(rAt(YW) + 0.006, 0.01, 8, 28)), M(shade(color, 0.8), { r: 0.7 }), [0, YW, 0], [Math.PI / 2, 0, 0]);
    return out;
  }
  const y0 = 0.045;
  add(geo('pants', () => new THREE.CylinderGeometry(rAt(YW) + 0.004, rAt(y0) + 0.004, YW - y0, 28)), m, [0, (YW + y0) / 2, 0]);
  add(geo('belt', () => new THREE.TorusGeometry(rAt(YW) + 0.006, 0.011, 8, 28)), M(color === '#000000' ? '#6b4423' : '#262626', { r: 0.5 }), [0, YW, 0], [Math.PI / 2, 0, 0]);
  add(geo('buckle', () => new THREE.BoxGeometry(0.03, 0.022, 0.01)), M('#cfc7b0', { r: 0.3, m: 0.8 }), [0, YW, rAt(YW) + 0.016]);
  for (const z of [1, -1]) add(geo('seam', () => new THREE.BoxGeometry(0.007, 0.1, 0.005)), M(shade(color, 0.55), { r: 0.9 }), [0, 0.1, z * (rAt(0.1) + 0.005)], [z * 0.157, 0, 0]);
  return out;
}

function shadesG(side) {
  return geo('lens' + side, () => {
    const pts = [[-0.062, 0.032], [0.058, 0.036], [0.056, -0.012], [0.02, -0.04], [-0.05, -0.032]].map(([x, y]) => new THREE.Vector2(x * side, y));
    if (side < 0) pts.reverse();
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.012, bevelEnabled: false });
    g.translate(0, 0, -0.006); return g;
  });
}
function accParts(acc, f, handL) {
  const out = [];
  if (acc & 1) {
    const lm = M('#0b0b0d', { r: 0.12, m: 0.45 }), fm = M('#161618', { r: 0.35, m: 0.3 });
    for (const sd of [-1, 1]) {
      const l = new THREE.Mesh(shadesG(-sd), lm); l.position.set(sd * 0.078, 0.028, 0.205); l.rotation.y = sd * 0.3; out.push([f.head, l]);
      const t = new THREE.Mesh(geo('temple', () => new THREE.BoxGeometry(0.008, 0.009, 0.17)), fm); t.position.set(sd * 0.152, 0.045, 0.12); t.rotation.y = sd * -0.35; out.push([f.head, t]);
    }
    const b = new THREE.Mesh(geo('bridge', () => new THREE.BoxGeometry(0.045, 0.011, 0.01)), fm); b.position.set(0, 0.052, 0.222); out.push([f.head, b]);
  }
  if (acc & 2) {
    const gm = M('#E2B13C', { r: 0.25, m: 0.9 });
    const c = new THREE.Mesh(geo('chain', () => new THREE.TorusGeometry(0.118, 0.0065, 8, 40)), gm); c.position.set(0, 0.43, 0); c.rotation.x = Math.PI / 2 + 0.25; out.push([f.body, c]);
    const p = new THREE.Mesh(geo('pendant', () => new THREE.CylinderGeometry(0.019, 0.019, 0.006, 16)), gm); p.position.set(0, 0.388, 0.12); p.rotation.x = Math.PI / 2 - 0.16; out.push([f.body, p]);
  }
  if (acc & 4) {
    const w = new THREE.Group(); w.position.set(0, 0.045, -0.02); w.rotation.x = -2.0;
    w.add(new THREE.Mesh(geo('wband', () => new THREE.TorusGeometry(0.058, 0.013, 8, 22)), M('#2a2a2e', { r: 0.6 })));
    const face = new THREE.Mesh(geo('wface', () => new THREE.CylinderGeometry(0.03, 0.03, 0.016, 18)), M('#b8bcc4', { r: 0.25, m: 0.85 }));
    face.position.set(-0.066, 0, 0); face.rotation.z = Math.PI / 2; w.add(face);
    const dial = new THREE.Mesh(geo('dial', () => new THREE.CircleGeometry(0.023, 18)), M('#f8f8f8', { r: 0.3 }));
    dial.position.set(-0.0745, 0, 0); dial.rotation.y = -Math.PI / 2; w.add(dial);
    out.push([handL, w]);
  }
  return out;
}

// Folk(f)에 look 을 입힌다. 돌려준 함수로 벗긴다(기하는 공용이라 재질만 지운다)
export function dress(f, look) {
  const L = normLook(look), all = [];
  for (const o of hairParts(HAIRS[L.hs].k, HAIR_COLORS[L.hc])) all.push([f.head, o]);
  all.push(...topParts(TOPS[L.top].k, CLOTH[L.tc], f), ...bottomParts(BOTTOMS[L.bot].k, CLOTH[L.bc], f), ...accParts(L.acc, f, f.armL.children[0]));
  for (const [p, o] of all) { o.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; q.userData.outfit = true; } }); p.add(o); }
  return () => {
    for (const [p, o] of all) {
      p.remove(o);
      o.traverse((q) => { if (!q.isMesh) return; q.material.dispose(); if (!q.geometry.userData.shared) q.geometry.dispose(); });
    }
  };
}
