// 나무 Hit: 흔들림(map.treeShake 셰이더) + 떨어지는 잎 + 세 번째부터 가끔 과일.
// 과일은 클릭으로 줍고, 다시 클릭(꾹 누르면 멀리)으로 던지고, E(모바일 Eat)로 먹는다. 솔방울은 던지기만.
// P2P 이벤트 {t:'fruit', a:'shake'|'drop'|'pick'|'throw'|'eat'|'bonk'}. 확률은 친 사람이 정하고 결과를 보낸다.
const BITES = 5; // 한 입씩 다섯 번(Shift 한 번 = 한 입)
import * as THREE from 'three';
import { makeBookMesh } from './books.js';
import { Q } from './quality.js';
import { thud, crunch, tap } from './sound.js';
import { makeBouquet } from './florist.js';
import { makePrize, isPrize } from './prizes.js';

const GRAV = 9.8;
const KIND_OF = { round: 'apple', maple: 'apple', elm: 'pear', birch: 'pear', oak: 'orange', poplar: 'orange', cherry: 'cherry', pine: 'cone' };
const LEAF_COL = { cherry: ['#f7b7cc', '#f49ab6', '#fbd3e0'], maple: ['#e07b28', '#d0452b', '#f0b43c', '#5aae4c'], pine: ['#2d6e35', '#367f3b'] };
const MAX_FRUIT = 3, REGROW_MS = 60000, GROUND_MS = 120000, THROWN_MS = 10000; // 던진 물건은 떨어지고 10초 동안 아무도 안 주우면 사라짐

function std(color, o = {}) { return new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.45, metalness: 0, ...o.extra }); }
const M = {
  apple: std('#c8202a', { rough: 0.32 }), apple2: std('#e8b33a', { rough: 0.4 }), pear: std('#bccc4a', { rough: 0.5 }), orange: std('#f08a1c', { rough: 0.6 }),
  cherry: std('#9c0f1e', { rough: 0.25 }), stem: std('#4e3a22', { rough: 0.9 }), leaf: std('#4c9f45', { rough: 0.7 }), cone: std('#7a5230', { rough: 0.9 }), cone2: std('#5a3a1e', { rough: 0.9 }), bite: std('#f4ecd0', { rough: 0.8 }),
};
function stemLeaf(g, y) {
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.035, 5), M.stem); st.position.y = y; st.rotation.z = 0.25; g.add(st);
  const lf = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), M.leaf); lf.scale.set(1, 0.25, 0.5); lf.position.set(0.016, y + 0.008, 0); lf.rotation.z = -0.4; g.add(lf);
}
// 놀이공원 가게 물건(amuse.js): 츄러스·솜사탕·핫도그는 먹고, 풍선은 들고만. 찜질방 매점(spa.js): 식혜·컵라면·맥반석 계란
export const SHOP_ITEMS = ['churro', 'cotton', 'corndog', 'icecream', 'balloon', 'sikhye', 'ramen', 'egg'];
const NOT_EDIBLE = (k) => k === 'cone' || k === 'balloon' || k.startsWith('bq:') || k.startsWith('fs:') || k.startsWith('bk:') || k.startsWith('dl:') || k.startsWith('gc:');
function makeShopItem(kind) {
  const g = new THREE.Group(); let body;
  if (kind === 'churro') {
    body = new THREE.Group(); g.add(body);
    const sh = new THREE.Shape(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.014 : 0.019; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 2 }); geo.rotateX(-Math.PI / 2); geo.translate(0, -0.06, 0);
    body.add(new THREE.Mesh(geo, std('#c98a3a', { rough: 0.8 })));
    const sug = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.2, 12), std('#f6ead2', { rough: 1, extra: { transparent: true, opacity: 0.35 } })); sug.position.y = 0.06; body.add(sug);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.07, 14, 1, true), std('#cc0000', { rough: 0.7, extra: { side: THREE.DoubleSide } })); wrap.position.y = -0.04; g.add(wrap);
  } else if (kind === 'cotton') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.26, 6), std('#f4ecd8')); stick.position.y = -0.02; g.add(stick);
    body = new THREE.Group(); body.position.y = 0.17; g.add(body);
    const pink = std('#ffb3d1', { rough: 1 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), pink); b.position.set(Math.cos(a) * 0.045, Math.sin(i * 1.3) * 0.04, Math.sin(a) * 0.045); body.add(b); }
  } else if (kind === 'corndog') {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 6), std('#e8d6b0')); stick.position.y = -0.08; g.add(stick);
    body = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.13, 6, 12), std('#d9993f', { rough: 0.8 })); body.position.y = 0.06; g.add(body);
    const k = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.004, 4, 14, Math.PI * 1.2), std('#cc0000')); k.position.y = 0.08; k.rotation.x = Math.PI / 2; g.add(k);
  } else if (kind === 'icecream') { // 와플 콘 + 딸기·바닐라 두 덩이
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 14), std('#d8a45c', { rough: 0.8 })); cone.rotation.x = Math.PI; cone.position.y = -0.02; g.add(cone);
    body = new THREE.Group(); body.position.y = 0.06; g.add(body);
    const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), std('#fff3d6', { rough: 0.6 })); body.add(s1);
    const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), std('#ffb3c6', { rough: 0.6 })); s2.position.y = 0.05; body.add(s2);
    const ch = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), std('#c00018', { rough: 0.3 })); ch.position.y = 0.088; body.add(ch);
  } else if (kind === 'sikhye') { // 투명 컵 식혜: 살얼음 낀 연갈색 물 + 위에 뜬 밥알 + 빨대
    body = new THREE.Group(); g.add(body);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.12, 18, 1, true), std('#ffffff', { rough: 0.05, extra: { transparent: true, opacity: 0.28, side: THREE.DoubleSide } })); cup.position.y = 0.02; body.add(cup);
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.031, 0.1, 18), std('#e6cf98', { rough: 0.2, extra: { transparent: true, opacity: 0.85 } })); liq.position.y = 0.01; body.add(liq);
    const rice = std('#fffdf4', { rough: 0.6 });
    for (let i = 0; i < 14; i++) { const r = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 5, 4), rice); const a = i * 2.4, d = 0.006 + (i % 5) * 0.006; r.scale.set(1, 0.6, 1.6); r.position.set(Math.cos(a) * d, 0.061, Math.sin(a) * d); body.add(r); }
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.17, 6), std('#e04848')); straw.position.set(0.012, 0.08, 0); straw.rotation.z = -0.25; body.add(straw);
  } else if (kind === 'ramen') { // 컵라면: 흰 종이컵에 빨간 띠, 꼬불꼬불 면 + 파·계란, 위에 나무젓가락
    body = new THREE.Group(); g.add(body);
    const cupG = new THREE.CylinderGeometry(0.055, 0.04, 0.09, 20, 1, true);
    const cup = new THREE.Mesh(cupG, std('#f7f4ee', { rough: 0.7, extra: { side: THREE.DoubleSide } })); body.add(cup);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0552, 0.0505, 0.03, 20, 1, true), std('#d42a1e', { rough: 0.6 })); band.position.y = 0.012; body.add(band);
    const bot = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), std('#efe9df')); bot.rotation.x = -Math.PI / 2; bot.position.y = -0.044; body.add(bot);
    const soup = new THREE.Mesh(new THREE.CircleGeometry(0.052, 18), std('#c2501e', { rough: 0.25 })); soup.rotation.x = -Math.PI / 2; soup.position.y = 0.036; body.add(soup);
    const noodle = std('#f1d27a', { rough: 0.5 });
    for (let i = 0; i < 7; i++) { const n = new THREE.Mesh(new THREE.TorusGeometry(0.012 + (i % 3) * 0.004, 0.0028, 4, 12), noodle); n.position.set(Math.cos(i * 2.1) * 0.022, 0.039, Math.sin(i * 2.1) * 0.022); n.rotation.set(Math.PI / 2 + (i % 2) * 0.4, i, 0); body.add(n); }
    for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.003, 6), std('#4f9a3a')); p.position.set(Math.cos(i * 1.7) * 0.03, 0.041, Math.sin(i * 1.7) * 0.03); body.add(p); }
    for (const e of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.16), std('#e8cf9a', { rough: 0.8 })); c.position.set(e * 0.006, 0.05, 0.02); c.rotation.x = 0.35; body.add(c); }
  } else if (kind === 'egg') { // 맥반석 계란 두 알: 갈색으로 구운 껍질, 하나는 반쯤 깐 흰자
    body = new THREE.Group(); g.add(body);
    const shell = std('#8a5a32', { rough: 0.55 }), white = std('#f6efe2', { rough: 0.35 });
    const eg = (m, x, z, ry) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 14, 10), m); e.scale.set(1, 1.3, 1); e.position.set(x, 0.0, z); e.rotation.z = ry; body.add(e); return e; };
    eg(shell, -0.02, 0, 0.3); eg(white, 0.024, 0.004, -0.2);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0265, 14, 8, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), shell); cap.scale.set(1, 1.3, 1); cap.position.set(0.024, 0, 0.004); cap.rotation.z = -0.2; body.add(cap);
  } else { // 풍선: 손 위로 줄을 달고 떠 있음
    const cols = ['#cc0000', '#e69138', '#f1c232', '#6aa84f', '#1474c8', '#674ea7', '#ff6fa3'];
    body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), std(cols[Math.floor(Math.random() * cols.length)], { rough: 0.2 })); body.scale.set(1, 1.18, 1); body.position.y = 0.95; g.add(body);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 6), body.material); knot.position.y = 0.7; knot.rotation.x = Math.PI; g.add(knot);
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.7, 4), std('#ffffff')); str.position.y = 0.35; g.add(str);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.body = body; return g;
}
function makeFruit(kind) {
  if (SHOP_ITEMS.includes(kind)) return makeShopItem(kind);
  if (kind.startsWith('bk:')) return makeBookMesh(kind.slice(3));
  if (isPrize(kind)) return makePrize(kind); // 오락실 인형·가챠 피규어
  if (kind.startsWith('bq:') || kind.startsWith('fs:')) { const g = makeBouquet(kind.slice(3), kind[0] === 'b'); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.userData.body = g; return g; }
  const g = new THREE.Group(); let body;
  if (kind === 'apple') {
    const pts = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * 0.045 * (1 + 0.08 * Math.sin(a * 2)), -Math.cos(a) * 0.04 + (i === 0 || i === 12 ? 0.006 : 0))); }
    body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), Math.random() < 0.3 ? M.apple2 : M.apple); g.add(body); stemLeaf(g, 0.05);
  } else if (kind === 'pear') {
    const pts = []; for (let i = 0; i <= 14; i++) { const v = i / 14, a = v * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * (0.045 - v * 0.022) * (v > 0.55 ? 0.85 : 1), -0.04 + v * 0.1)); }
    body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), M.pear); g.add(body); stemLeaf(g, 0.07);
  } else if (kind === 'orange') {
    body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), M.orange); g.add(body);
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 4), M.leaf); n.position.y = 0.044; g.add(n);
  } else if (kind === 'cherry') {
    body = new THREE.Group(); g.add(body);
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), M.cherry); c.position.set(s * 0.022, -0.02, 0); body.add(c);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.06, 4), M.stem); st.position.set(s * 0.011, 0.01, 0); st.rotation.z = -s * 0.4; body.add(st);
    }
  } else { // 솔방울: 비늘 고리를 겹쳐 쌓는다
    body = new THREE.Group(); g.add(body);
    for (let r = 0; r < 6; r++) {
      const v = r / 5, rad = 0.032 * Math.sin(0.35 + v * 2.4), y = -0.045 + v * 0.09, n = 8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r * 0.4, s = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.022, 4), r % 2 ? M.cone : M.cone2);
        s.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad); s.rotation.set(Math.PI / 2 + 0.6, 0, -a + Math.PI / 2); s.rotation.order = 'YXZ'; s.rotation.set(-0.9, -a + Math.PI / 2, 0); body.add(s);
      }
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), M.cone2); core.scale.set(1, 1.7, 1); body.add(core);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData.body = body;
  return g;
}

export function createFruit({ scene, map, handPos, hitTest, meUid, net, mobile, yawOf = () => null, hideHeld = () => false }) {
  const S = map.treeShake, trees = map.trees;
  const st = trees.map(() => ({ hits: 0, left: MAX_FRUIT, regrow: [] }));
  let slot = 0;
  // ── 잎: 인스턴스 하나로 최대 200장 ──
  const LN = Q.fruit;
  const leafGeo = new THREE.PlaneGeometry(0.07, 0.045); leafGeo.translate(0.02, 0, 0);
  const leafMesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), LN);
  leafMesh.name = 'live-leaves'; leafMesh.frustumCulled = false; leafMesh.castShadow = false; leafMesh.count = 0;
  leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leafMesh.setColorAt(0, new THREE.Color('#fff'));
  scene.add(leafMesh);
  const leaves = []; // {x,y,z,vx,vz,ph,sp,rx,ry,age,life,c}
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
  function spawnLeaves(i) {
    const g = trees[i], u = g.userData, cols = LEAF_COL[u.kind] || ['#3e8e3e', '#5aae4c', '#6dbb55', '#367f3b'];
    const n = 8 + Math.floor(Math.random() * 7);
    for (let k = 0; k < n; k++) {
      if (leaves.length >= LN) leaves.shift();
      const a = Math.random() * 6.28, r = Math.random() * u.r * 0.85;
      leaves.push({ x: g.position.x + Math.cos(a) * r, y: u.bot + Math.random() * (u.top - u.bot) * 0.6, z: g.position.z + Math.sin(a) * r,
        vx: (Math.random() - 0.5) * 0.6, vz: (Math.random() - 0.5) * 0.6, ph: Math.random() * 6, sp: 2 + Math.random() * 2.5, rx: Math.random() * 6, ry: Math.random() * 6,
        age: 0, life: 3 + Math.random() * 1.5, c: new THREE.Color(cols[Math.floor(Math.random() * cols.length)]) });
    }
  }
  function shake(i, dx, dz) {
    const g = trees[i]; if (!g) return;
    const k = slot++ % 4, l = Math.hypot(dx, dz) || 1;
    S.uTS.value[k].set(i + 1, S.uNow.value, 0.32 * (g.userData.top / 5), g.userData.top);
    S.uTD.value[k].set(dx / l, dz / l);
    spawnLeaves(i);
    thud(g.position.x, 1, g.position.z);
  }

  // ── 과일 ──
  const fruits = new Map(); // id → {id, kind, g, x,y,z, vx,vy,vz, fly, mine, hold, t, bites, b}
  let seq = 0;
  function add(id, kind, p) {
    if (fruits.has(id)) return fruits.get(id);
    const g = makeFruit(kind); g.position.set(p[0], p[1], p[2]); g.rotation.y = Math.random() * 6; scene.add(g);
    const f = { id, kind, g, x: p[0], y: p[1], z: p[2], vx: (Math.random() - 0.5) * 0.4, vy: 0, vz: (Math.random() - 0.5) * 0.4, fly: true, mine: false, hold: null, t: Date.now(), bites: 0, b: 0 };
    fruits.set(id, f); return f;
  }
  function remove(id) { const f = fruits.get(id); if (!f) return; scene.remove(f.g); fruits.delete(id); }
  function drop(i, id, kind) {
    const g = trees[i], u = g.userData, a = Math.random() * 6.28, r = u.r * (0.3 + Math.random() * 0.4);
    st[i].left = Math.max(0, st[i].left - 1); st[i].regrow.push(Date.now() + REGROW_MS);
    return add(id, kind, [g.position.x + Math.cos(a) * r, u.bot + 0.3, g.position.z + Math.sin(a) * r]);
  }
  const R = (v) => Math.round(v * 1000) / 1000;
  function nearest(x, z, ry) {
    let best = null, bd = 1.25;
    for (const f of fruits.values()) {
      if (f.hold || f.fly) continue;
      const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz);
      let da = Math.atan2(dx, dz) - ry; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (d < bd && (Math.abs(da) < 1.1 || d < 0.45)) { bd = d; best = f; }
    }
    return best;
  }

  return {
    fruits, me: meUid,
    // 가게에서 받은 물건(꽃다발)을 내 손에 만든다
    give(kind, p) {
      const id = `${meUid}-${Date.now().toString(36)}-${seq++}`, f = add(id, kind, p);
      f.hold = meUid; f.fly = false; f.g.rotation.set(0, 0, 0);
      net.broadcast({ t: 'fruit', a: 'spawn', id, kind, p: p.map(R) });
      return id;
    },
    // 앞 1.6m 안의 나무 줄기 → 번호
    treeAhead(x, z, ry) {
      let best = -1, bd = 1e9;
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i].position, dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz) - trees[i].userData.trunk;
        if (d > 1.0 || d >= bd) continue;
        let da = Math.atan2(dx, dz) - ry; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) > 1.0 && d > 0.25) continue;
        best = i; bd = d;
      }
      return best;
    },
    hitTree(i, x, z) {
      const g = trees[i], dx = g.position.x - x, dz = g.position.z - z, s = st[i];
      shake(i, dx, dz); net.broadcast({ t: 'fruit', a: 'shake', i, d: [R(dx), R(dz)] });
      s.hits++;
      if (s.hits >= 3 && s.left > 0 && Math.random() < 0.35) {
        const kind = KIND_OF[g.userData.kind] || 'apple', id = `${meUid}-${Date.now().toString(36)}-${seq++}`;
        const f = drop(i, id, kind); net.broadcast({ t: 'fruit', a: 'drop', i, id, kind, p: [R(f.x), R(f.y), R(f.z)] });
      }
    },
    canPick(x, z, ry) { return !!nearest(x, z, ry); },
    tryPick(x, z, ry) {
      const best = nearest(x, z, ry);
      if (!best) return null;
      best.hold = meUid; best.fly = false; net.broadcast({ t: 'fruit', a: 'pick', id: best.id });
      return best.id;
    },
    heldBy(uid) { for (const f of fruits.values()) if (f.hold === uid) return f; return null; },
    toss(id, p, v) {
      const f = fruits.get(id); if (!f) return;
      f.hold = null; f.fly = true; f.thrown = true; f.mine = true; f.age = 0; [f.x, f.y, f.z] = p; [f.vx, f.vy, f.vz] = v; f.b = 0;
      net.broadcast({ t: 'fruit', a: 'throw', id, p, v });
    },
    // 한 입(3 입이면 끝). 솔방울은 못 먹는다
    bite(id) {
      const f = fruits.get(id); if (!f || NOT_EDIBLE(f.kind)) return false;
      f.bites++; crunch(f.g.position.x, f.g.position.y, f.g.position.z);
      net.broadcast({ t: 'fruit', a: 'eat', id, n: f.bites });
      if (f.bites >= BITES) remove(id);
      return true;
    },
    // 든 물건을 없앤다(도서관에서 다른 책으로 바꿀 때)
    discard(id) { if (!fruits.has(id)) return; remove(id); net.broadcast({ t: 'fruit', a: 'rm', id }); },
    edible(f) { return f && !NOT_EDIBLE(f.kind); },
    onMessage(uid, m) {
      if (m.a === 'shake' && trees[m.i]) shake(m.i, m.d?.[0] || 1, m.d?.[1] || 0);
      else if (m.a === 'drop' && trees[m.i] && typeof m.id === 'string' && KIND_OF[trees[m.i].userData.kind]) { const f = drop(m.i, m.id, KIND_OF[trees[m.i].userData.kind]); if (Array.isArray(m.p)) [f.x, f.y, f.z] = m.p; }
      else if (m.a === 'spawn' && typeof m.id === 'string' && typeof m.kind === 'string' && (/^(bq|bk|fs):[a-z_]+$/.test(m.kind) || isPrize(m.kind) || SHOP_ITEMS.includes(m.kind)) && Array.isArray(m.p)) { const f = add(m.id, m.kind, m.p); f.hold = uid; f.fly = false; f.g.rotation.set(0, 0, 0); }
      else if (m.a === 'rm') { const f = fruits.get(m.id); if (f && f.hold === uid) remove(m.id); }
      else if (m.a === 'pick') { const f = fruits.get(m.id); if (f) { f.hold = uid; f.fly = false; } }
      else if (m.a === 'throw' && Array.isArray(m.p) && Array.isArray(m.v)) { const f = fruits.get(m.id); if (f) { f.hold = null; f.fly = true; f.thrown = true; f.mine = false; f.age = 0; f.b = 0; [f.x, f.y, f.z] = m.p; [f.vx, f.vy, f.vz] = m.v; } }
      else if (m.a === 'eat') { const f = fruits.get(m.id); if (f) { f.bites = m.n | 0; crunch(f.g.position.x, f.g.position.y, f.g.position.z); if (f.bites >= BITES) remove(m.id); } }
    },
    update(dt, now) {
      S.uNow.value = now;
      for (const s of st) while (s.regrow.length && s.regrow[0] < Date.now()) { s.regrow.shift(); s.left = Math.min(MAX_FRUIT, s.left + 1); }
      // 잎: 좌우로 하늘거리며 빙글빙글 내려앉는다
      let n = 0;
      for (let k = leaves.length - 1; k >= 0; k--) {
        const L = leaves[k]; L.age += dt;
        if (L.age > L.life) { leaves.splice(k, 1); continue; }
        if (L.y > 0.02) { L.y = Math.max(0.02, L.y - (0.9 + Math.sin(L.age * L.sp + L.ph) * 0.35) * dt); L.x += (L.vx + Math.cos(L.age * L.sp + L.ph) * 0.5) * dt; L.z += L.vz * dt; L.rx += dt * L.sp; L.ry += dt * 1.3; }
      }
      for (const L of leaves) {
        const fade = Math.min(1, (L.life - L.age) / 0.6);
        _e.set(L.y > 0.02 ? Math.sin(L.rx) * 1.2 : -Math.PI / 2, L.ry, L.y > 0.02 ? Math.cos(L.rx) * 0.8 : 0); _q.setFromEuler(_e); _s.setScalar(fade);
        _m.compose(_p.set(L.x, L.y, L.z), _q, _s); leafMesh.setMatrixAt(n, _m); leafMesh.setColorAt(n, L.c); n++;
      }
      leafMesh.count = n; leafMesh.instanceMatrix.needsUpdate = true; if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
      // 과일
      const hv = _p;
      for (const f of [...fruits.values()]) {
        if (f.hold) {
          const h = handPos(f.hold, hv);
          if (!h) { f.hold = null; f.fly = true; f.thrown = true; f.vx = f.vy = f.vz = 0; }
          else { f.x = h.x; f.y = h.y - 0.02; f.z = h.z; }
        } else if (f.fly) {
          for (let left = Math.min(dt, 0.25); left > 1e-6 && f.fly;) { const h = Math.min(left, 0.02); left -= h; flyStep(f, h); }
          f.g.rotation.x += f.vx * dt * 6; f.g.rotation.z -= f.vz * dt * 6;
        } else if (Date.now() - f.t > (f.thrown ? THROWN_MS : GROUND_MS)) { remove(f.id); continue; }
        f.g.position.set(f.x, f.y, f.z);
        // 한 입씩 작아진다
        // 손에 든 물건은 크게(멀리서도 든 티가 나게): 책 2.2배, 그 밖 1.35배. 든 사람이 보는 쪽을 따라 돈다
        const big = !f.hold ? 1 : f.kind.startsWith('bk:') ? 2.2 : 1.35, sc = (1 - f.bites * 0.14) * big; f.g.scale.setScalar(sc);
        f.g.visible = !(f.hold && f.kind.startsWith('bk:') && hideHeld(f.hold)); // 펼쳐 읽는 동안은 아바타의 펼친 책만
        if (f.hold) { const yw = yawOf(f.hold); if (yw != null) f.g.rotation.y = yw; }
        if (f.hold && (f.kind.startsWith('bq:') || f.kind.startsWith('fs:') || f.kind.startsWith('bk:') || isPrize(f.kind) || SHOP_ITEMS.includes(f.kind))) { f.g.rotation.x *= 0.8; f.g.rotation.z *= 0.8; }
        if (!f.fly && !f.hold) { f.g.rotation.x *= 0.9; f.g.rotation.z *= 0.9; }
      }
    },
  };
  function flyStep(f, step) {
    f.age = (f.age || 0) + step;
    f.vy -= GRAV * step; f.x += f.vx * step; f.y += f.vy * step; f.z += f.vz * step;
    if (f.mine && f.age > 0.08 && f.y > 0.15 && Math.hypot(f.vx, f.vz) > 2) {
      const hit = hitTest(f.x, f.y, f.z);
      if (hit) {
        if (hit.kind === 'person') net.broadcast({ t: 'fruit', a: 'bonk', uid: hit.uid });
        tap(f.x, f.y, f.z, 0.8); f.vx *= -0.25; f.vz *= -0.25; f.vy = Math.min(f.vy, 0);
      }
    }
    const r = 0.04;
    if (f.y <= r && f.vy < 0) {
      f.y = r;
      if (f.b < 2 && f.vy < -1.2) { f.vy = -f.vy * 0.3; f.vx *= 0.6; f.vz *= 0.6; f.b++; tap(f.x, 0.05, f.z, 0.45); }
      else { f.vx = f.vy = f.vz = 0; f.fly = false; f.mine = false; f.t = Date.now(); }
    }
  }
}
