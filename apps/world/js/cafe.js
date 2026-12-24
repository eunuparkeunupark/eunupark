// 카페(옛 마켓 자리, studio.js 의 STUDIOS[0]): 갈색 톤 실내, 왼쪽·가운데 둥근 테이블 12개(등 없는 의자 둘씩),
// 오른쪽에 유리 진열장(빵·디저트 두 칸) + 초록 카운터 + 초록 멜빵 직원.
// 진열장·카운터 위 음료를 클릭하면 아래 장보기 목록(#cafeCart)에 담기고, 카운터 앞에서 Shift = 주문하기 → 바로 트레이가 손에.
// 트레이를 든 채 테이블 의자에 앉으면 트레이가 테이블에 놓이고, 앉은 채 Shift 로 음식을 집어 들고 Shift 마다 든 채로 한 입(다 먹을 때까지 손에).
// P2P {t:'cafe', it:[키…], b:[입수…], s:의자 id|null, e:먹는 칸|-1} — 바뀔 때 + 3초마다(늦게 온 사람도 보이게). 서버에 남기지 않는다.
// 좌표: 건물 local(lx 오른쪽(들어가며 볼 때)·lz 안쪽이 -), 세계 = toW(lx, lz). room 그룹이 이미 돌아 있어(북쪽 줄 0) local 그대로 붙인다.
import * as THREE from 'three';
import { mk } from './gfx.js';

export const MENU = [
  { k: 'croissant', n: '크루아상', p: 3500 }, { k: 'baguette', n: '바게트', p: 4000 }, { k: 'loaf', n: '식빵', p: 4500 }, { k: 'muffin', n: '초코 머핀', p: 3000 },
  { k: 'glazed', n: '글레이즈 도넛', p: 2500 }, { k: 'choco', n: '초코 도넛', p: 2800 }, { k: 'cake', n: '딸기 케이크', p: 5500 }, { k: 'cookie', n: '쿠키', p: 2000 },
  { k: 'americano', n: '아메리카노', p: 4000, drink: true }, { k: 'latte', n: '카페 라떼', p: 4500, drink: true }, { k: 'cocoa', n: '핫초코', p: 4500, drink: true },
];
const byK = new Map(MENU.map((m) => [m.k, m]));
const MAXN = 6, BITES = 5; // 한 번에 한 입, 다섯 입(음료는 다섯 모금)

// ── 음식 모델(실제 크기, m). userData.bite(n): n 입(0..3) 먹은 모양 ──
const mats = new Map();
const S = (c, r = 0.6, o = {}) => { const key = c + r + JSON.stringify(o); if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o })); return mats.get(key); };
const sph = (r, c, x, y, z, sx = 1, sy = 1, sz = 1, p, rough) => { const o = mk(new THREE.SphereGeometry(r, 14, 10), S(c, rough)); o.position.set(x, y, z); o.scale.set(sx, sy, sz); p.add(o); return o; };
function food(k) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  let liquid = null, top = 0;
  if (k === 'croissant') {
    for (let i = -3; i <= 3; i++) { const a = i * 0.32, r = 0.032 - Math.abs(i) * 0.0055; sph(r, i % 2 ? '#c98a3e' : '#d79a4c', Math.sin(a) * 0.07, r * 0.75, -Math.cos(a) * 0.035 + 0.035, 1, 0.75, 1.15, body, 0.45).rotation.y = -a; }
  } else if (k === 'baguette') {
    const b = mk(new THREE.CapsuleGeometry(0.028, 0.26, 6, 12), S('#c8873c', 0.55)); b.rotation.z = Math.PI / 2; b.position.y = 0.026; b.scale.set(1, 1, 0.85); body.add(b);
    for (let i = -2; i <= 2; i++) { const c = mk(new THREE.BoxGeometry(0.035, 0.004, 0.012), S('#f1d7a2', 0.7)); c.position.set(i * 0.05, 0.053, 0); c.rotation.y = 0.5; body.add(c); }
  } else if (k === 'loaf') {
    const b = mk(new THREE.BoxGeometry(0.14, 0.07, 0.09), S('#f3e2bd', 0.8)); b.position.y = 0.035; body.add(b);
    const t = mk(new THREE.CylinderGeometry(0.047, 0.047, 0.146, 16, 1, false, 0, Math.PI), S('#b9732f', 0.55)); t.rotation.z = Math.PI / 2; t.rotation.x = -Math.PI / 2; t.position.y = 0.068; t.scale.set(1, 1, 0.75); body.add(t);
    for (const s of [-1, 1]) { const c = mk(new THREE.BoxGeometry(0.004, 0.072, 0.092), S('#b9732f', 0.55)); c.position.set(s * 0.071, 0.035, 0); body.add(c); }
  } else if (k === 'muffin') {
    const c = mk(new THREE.CylinderGeometry(0.042, 0.033, 0.05, 16), S('#e9d9c0', 0.8)); c.position.y = 0.025; body.add(c);
    sph(0.05, '#6b3e22', 0, 0.055, 0, 1, 0.72, 1, body, 0.7);
    for (let i = 0; i < 7; i++) { const a = i * 2.4; sph(0.007, '#2e180c', Math.cos(a) * 0.028, 0.085, Math.sin(a) * 0.028, 1, 1, 1, body); }
  } else if (k === 'glazed' || k === 'choco') {
    const d = mk(new THREE.TorusGeometry(0.045, 0.022, 10, 24), S('#d9a35c', 0.6)); d.rotation.x = -Math.PI / 2; d.position.y = 0.02; body.add(d);
    const gl = mk(new THREE.TorusGeometry(0.045, 0.021, 10, 24), S(k === 'choco' ? '#4a2a18' : '#f7e7c8', 0.3)); gl.rotation.x = -Math.PI / 2; gl.position.y = 0.028; gl.scale.set(1.04, 1.04, 0.62); body.add(gl);
    if (k === 'choco') for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 0.045 + Math.sin(i * 7.1) * 0.012; const sp = mk(new THREE.BoxGeometry(0.012, 0.003, 0.003), S(['#f2c230', '#e86ea0', '#ffffff', '#3fae4a'][i % 4], 0.5)); sp.position.set(Math.cos(a) * r, 0.042, Math.sin(a) * r); sp.rotation.y = i; body.add(sp); }
  } else if (k === 'cake') {
    const tri = new THREE.Shape(); tri.moveTo(0, -0.06); tri.lineTo(0.05, 0.05); tri.lineTo(-0.05, 0.05); tri.lineTo(0, -0.06);
    const w = mk(new THREE.ExtrudeGeometry(tri, { depth: 0.06, bevelEnabled: false }), S('#f3dfb4', 0.8)); w.rotation.x = -Math.PI / 2; body.add(w);
    const cr = mk(new THREE.ExtrudeGeometry(tri, { depth: 0.012, bevelEnabled: false }), S('#fffaf0', 0.6)); cr.rotation.x = -Math.PI / 2; cr.position.y = 0.06; body.add(cr);
    const mid = mk(new THREE.ExtrudeGeometry(tri, { depth: 0.008, bevelEnabled: false }), S('#e05a6a', 0.5)); mid.rotation.x = -Math.PI / 2; mid.position.y = 0.027; mid.scale.set(1.01, 1.01, 1); body.add(mid);
    sph(0.016, '#d81e3a', 0, 0.082, -0.025, 1, 1.15, 1, body, 0.35);
  } else if (k === 'cookie') {
    const c = mk(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 20), S('#c08a4e', 0.8)); c.position.y = 0.006; body.add(c);
    for (let i = 0; i < 8; i++) { const a = i * 2.2, r = 0.012 + (i % 3) * 0.009; sph(0.006, '#3a2010', Math.cos(a) * r, 0.013, Math.sin(a) * r, 1, 0.6, 1, body); }
  } else { // 머그잔 음료: 받침 + 잔 + 손잡이 + 음료 면(모금마다 내려감)
    const sau = mk(new THREE.CylinderGeometry(0.065, 0.06, 0.008, 22), S('#f4efe6', 0.35)); sau.position.y = 0.004; g.add(sau);
    const cup = mk(new THREE.CylinderGeometry(0.042, 0.034, 0.085, 20, 1, true), S('#f4efe6', 0.35, { side: THREE.DoubleSide })); cup.position.y = 0.05; g.add(cup);
    const bot = mk(new THREE.CircleGeometry(0.034, 18), S('#f4efe6', 0.35)); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.01; g.add(bot);
    const h = mk(new THREE.TorusGeometry(0.021, 0.006, 8, 14, Math.PI * 1.3), S('#f4efe6', 0.35)); h.position.set(0.045, 0.052, 0); h.rotation.z = -Math.PI * 0.65; g.add(h);
    liquid = mk(new THREE.CircleGeometry(0.039, 20), S(k === 'americano' ? '#2a160c' : k === 'latte' ? '#c99b6d' : '#5a3420', 0.25)); liquid.rotation.x = -Math.PI / 2; liquid.position.y = 0.084; g.add(liquid);
    if (k === 'latte') { const ht = mk(new THREE.CircleGeometry(0.014, 14), S('#f6ead8', 0.3)); ht.position.set(0, 0, 0.001); ht.scale.set(1.2, 1, 1); liquid.add(ht); }
    if (k === 'cocoa') for (let i = 0; i < 4; i++) { const m = mk(new THREE.BoxGeometry(0.012, 0.01, 0.012), S('#fffaf2', 0.6)); m.position.set(Math.cos(i * 1.7) * 0.016, Math.sin(i * 1.7) * 0.016, 0.005); m.rotation.z = i; liquid.add(m); }
    top = 0.084;
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  // 한 입마다 끝에서부터 베어 낸다: 몸통을 x 로 줄이고(왼쪽 끝 고정) 베인 자리에 속살 색 둥근 자국 셋
  const bb = new THREE.Box3().setFromObject(body), x0 = bb.min.x, x1 = bb.max.x, hy = Math.max(0.01, bb.max.y - bb.min.y), hz = Math.max(0.02, bb.max.z - bb.min.z);
  const crumb = { croissant: '#f3d79c', baguette: '#f1d7a2', loaf: '#f3e2bd', muffin: '#e2bd88', glazed: '#efd4a0', choco: '#efd4a0', cake: '#f3dfb4', cookie: '#d9a868' }[k] || '#f0dcb0';
  const notch = new THREE.Group(); g.add(notch); notch.visible = false;
  if (!liquid && !bb.isEmpty()) for (let i = 0; i < 3; i++) { const r = Math.min(hy, hz) * 0.42; const c = mk(new THREE.SphereGeometry(r, 10, 8), S(crumb, 0.95)); c.scale.set(0.35, 1, 1); c.position.set(0, bb.min.y + hy * (0.45 + (i % 2) * 0.1), (i - 1) * hz * 0.28); notch.add(c); }
  g.userData.bite = (n) => {
    if (liquid) { liquid.position.y = top - Math.min(BITES, n) / BITES * 0.066; liquid.visible = n < BITES; return; }
    const f = Math.max(0.001, 1 - n / BITES); body.visible = n < BITES;
    body.scale.x = f; body.position.x = x0 * (1 - f);
    notch.visible = n > 0 && n < BITES; notch.position.x = x0 + (x1 - x0) * f - 0.002;
  };
  return g;
}
export const makeFood = food;

// 트레이(나무 쟁반 + 접시 + 음식). 앞(사람 쪽)이 +z
const TRAY_SLOTS = [[-0.14, 0.07], [0, 0.07], [0.14, 0.07], [-0.14, -0.07], [0, -0.07], [0.14, -0.07]];
function makeTray(items) {
  const g = new THREE.Group();
  const wood = S('#6e4a2d', 0.6), rim = S('#5a3a22', 0.6);
  const b = mk(new THREE.BoxGeometry(0.46, 0.016, 0.32), wood); b.position.y = 0.008; g.add(b);
  for (const s of [-1, 1]) { const r = mk(new THREE.BoxGeometry(0.46, 0.028, 0.014), rim); r.position.set(0, 0.022, s * 0.153); g.add(r); const q = mk(new THREE.BoxGeometry(0.014, 0.028, 0.32), rim); q.position.set(s * 0.223, 0.022, 0); g.add(q); }
  const meals = items.map((k, i) => {
    const [x, z] = TRAY_SLOTS[i] || [0, 0];
    const slot = new THREE.Group(); slot.position.set(x, 0.016, z); g.add(slot);
    if (!byK.get(k)?.drink) { const p = mk(new THREE.CylinderGeometry(0.066, 0.058, 0.008, 22), S('#fbf8f1', 0.35)); p.position.y = 0.004; slot.add(p); }
    const f = food(k); f.position.y = byK.get(k)?.drink ? 0 : 0.008; slot.add(f);
    return { k, slot, f };
  });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData.meals = meals;
  return g;
}

// ── 실내(studio.js 가 부름): 테이블·의자·진열장·카운터·뒤 선반. 좌석·충돌·진열 위치를 돌려준다 ──
export const CAFE = { tables: [-4.4, -8.8, -13.2].flatMap((z) => [-7.9, -4.75, -1.6, 1.55].map((x) => [x, z])), CX: 6.2, counter: [-5.6, -8.0], cas: [-8.2, -12.8] };
const TAB_R = 0.56, STOOL = 0.95, TOP = 0.76;
export function* cafeInside(inner, { W, IW, bx, cyl, M, tex, toW, RY = Math.PI, mkAvatar }) {
  const out = { seats: [], colliders: [], rects: [], picks: [], trayAt: new Map(), staff: null, counter: null };
  const wood = M('#8a5a36', { rough: 0.55 }), dark = M('#4a2f1c', { rough: 0.6 }), seatM = M('#6e553a', { rough: 0.7 }), brass = M('#c9a45a', { rough: 0.35, metal: 0.7 });
  const shadeM = M('#3b2618', { rough: 0.45, metal: 0.3, side: THREE.DoubleSide }), bulbM = new THREE.MeshBasicMaterial({ color: '#ffc46b' }), cordM = M('#1e1410');
  // 테이블(둥근 상판·기둥·둥근 받침) + 등 없는 의자 둘 + 위 에디슨 전구
  for (const [ti, [cx, cz]] of CAFE.tables.entries()) {
    cyl(TAB_R, TAB_R, 0.045, wood, cx, TOP - 0.02, cz, inner, 32); cyl(TAB_R - 0.02, TAB_R - 0.05, 0.03, dark, cx, TOP - 0.055, cz, inner, 32);
    cyl(0.05, 0.06, TOP - 0.08, dark, cx, (TOP - 0.08) / 2 + 0.02, cz, inner, 12); cyl(0.26, 0.3, 0.04, dark, cx, 0.02, cz, inner, 24);
    cyl(0.006, 0.006, 1.6, cordM, cx, 5 - 0.8, cz, inner, 4); { const s = mk(new THREE.CylinderGeometry(0.05, 0.2, 0.18, 18, 1, true), shadeM); s.position.set(cx, 3.32, cz); inner.add(s); }
    { const b = mk(new THREE.SphereGeometry(0.06, 12, 8), bulbM); b.scale.y = 1.4; b.position.set(cx, 3.2, cz); inner.add(b); }
    for (let si = 0; si < 2; si++) {
      const sd = si ? 1 : -1, lx = cx + sd * STOOL, lz = cz, ry = si ? -Math.PI / 2 : Math.PI / 2;
      cyl(0.2, 0.2, 0.06, seatM, lx, 0.46, lz, inner, 20); cyl(0.17, 0.2, 0.02, dark, lx, 0.425, lz, inner, 20);
      for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.3; const l = cyl(0.016, 0.02, 0.44, dark, lx + Math.cos(a) * 0.12, 0.21, lz + Math.sin(a) * 0.12, inner, 6); l.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); }
      const ring = mk(new THREE.TorusGeometry(0.13, 0.008, 6, 20), brass); ring.rotation.x = Math.PI / 2; ring.position.set(lx, 0.17, lz); inner.add(ring);
      const id = `cf:${ti}:${si}`, w = toW(lx, lz);
      out.seats.push({ id, x: w.x, z: w.z, ry: ry + RY, out: -0.55, cafe: true });
      const fx = Math.sin(ry), tw = toW(lx + fx * 0.76, lz); // 트레이: 의자에서 테이블 쪽 0.76m
      out.trayAt.set(id, { x: tw.x, z: tw.z, y: TOP + 0.005, ry: ry + RY + Math.PI }); // 트레이 +z(앞)가 앉은 사람 쪽
      out.colliders.push({ x: w.x, z: w.z, r: 0.24, bench: true });
    }
    const tw = toW(cx, cz); out.colliders.push({ x: tw.x, z: tw.z, r: TAB_R - 0.04 });
    yield;
  }
  // 카운터 구역: 진열장(왼쪽, 안쪽) + 초록 카운터(오른쪽, 입구 쪽), 손님은 +lx 를 보고 선다
  const CX = CAFE.CX, DEP = 0.8, [c0, c1] = CAFE.counter, [s0, s1] = CAFE.cas;
  const green = M('#6aa84f', { rough: 0.6 }), top = M('#4a2f1c', { rough: 0.35 }), base = M('#6e553a', { rough: 0.6 }), frame = M('#9fc5e8', { rough: 0.3, metal: 0.4 });
  // 카운터: 초록 몸통 + 가는 나무 띠 + 두꺼운 나무 상판
  bx(DEP, 1.0, c0 - c1, green, CX + DEP / 2, 0.5, (c0 + c1) / 2, inner);
  for (const y of [0.12, 0.92]) bx(0.02, 0.05, c0 - c1, dark, CX - 0.005, y, (c0 + c1) / 2, inner);
  for (let i = 1; i < 4; i++) bx(0.02, 0.7, 0.03, M('#5c9443', { rough: 0.6 }), CX - 0.005, 0.52, c1 + i * (c0 - c1) / 4, inner);
  bx(DEP + 0.16, 0.06, c0 - c1 + 0.12, top, CX + DEP / 2 - 0.04, 1.03, (c0 + c1) / 2, inner);
  // 계산대·작은 메뉴 받침 + 음료 세 잔(클릭)
  bx(0.3, 0.2, 0.36, M('#2a2a2a', { rough: 0.4, metal: 0.4 }), CX + 0.55, 1.16, c0 - 0.4, inner); bx(0.26, 0.14, 0.02, M('#9fd0ff', { rough: 0.2 }), CX + 0.45, 1.3, c0 - 0.4, inner).rotation.y = -0.6;
  ['americano', 'latte', 'cocoa'].forEach((k, i) => {
    const f = food(k), lx = CX + 0.22, lz = c1 + 0.45 + i * 0.42; f.position.set(lx, 1.06, lz); f.scale.setScalar(1.5); inner.add(f);
    const w = toW(lx, lz); out.picks.push({ k, x: w.x, y: 1.14, z: w.z, top: 1.32 });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.07), M('#ffffff', { map: priceTex(tex, byK.get(k)), rough: 0.8 })); tag.position.set(CX - 0.01, 0.98, lz); tag.rotation.y = -Math.PI / 2; inner.add(tag);
  });
  // 진열장: 갈색 받침 + 유리 상자(하늘색 틀) + 나무 선반 둘, 칸마다 빵 넷
  const L = s0 - s1;
  bx(DEP, 0.85, L, base, CX + DEP / 2, 0.425, (s0 + s1) / 2, inner); bx(DEP + 0.04, 0.04, L + 0.04, dark, CX + DEP / 2, 0.86, (s0 + s1) / 2, inner);
  const sh2 = 1.32; bx(DEP - 0.06, 0.03, L - 0.06, M('#7a5030', { rough: 0.6 }), CX + DEP / 2, sh2, (s0 + s1) / 2, inner);
  const glassM = new THREE.MeshStandardMaterial({ color: '#dff0fb', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  { const gf = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.95), glassM); gf.rotation.y = -Math.PI / 2; gf.position.set(CX + 0.005, 1.355, (s0 + s1) / 2); inner.add(gf);
    const gt = new THREE.Mesh(new THREE.PlaneGeometry(DEP, L), glassM); gt.rotation.x = -Math.PI / 2; gt.position.set(CX + DEP / 2, 1.83, (s0 + s1) / 2); inner.add(gt);
    for (const z of [s0, s1]) { const ge = new THREE.Mesh(new THREE.PlaneGeometry(DEP, 0.95), glassM); ge.position.set(CX + DEP / 2, 1.355, z); inner.add(ge); } }
  for (const z of [s0, s1, (s0 + s1) / 2]) bx(0.04, 0.97, 0.04, frame, CX, 1.355, z, inner);
  for (const y of [0.88, 1.83]) bx(0.04, 0.04, L, frame, CX, y, (s0 + s1) / 2, inner);
  for (const z of [s0, s1]) bx(DEP, 0.04, 0.04, frame, CX + DEP / 2, 1.83, z, inner);
  { const glow = mk(new THREE.BoxGeometry(DEP - 0.1, 0.012, L - 0.1), new THREE.MeshBasicMaterial({ color: '#fff3d6' })); glow.position.set(CX + DEP / 2, 1.81, (s0 + s1) / 2); inner.add(glow); }
  const rows = [['croissant', 'baguette', 'loaf', 'muffin'], ['glazed', 'choco', 'cake', 'cookie']];
  rows.forEach((row, ri) => row.forEach((k, i) => {
    const y = ri === 0 ? sh2 + 0.015 : 0.88, lz = s0 - L * (i + 0.5) / row.length, lx = CX + 0.36;
    // 한 칸에 두세 개(뒤에 하나 더), 앞 것만 고르는 자리
    for (const [dx, dz, s] of [[-0.04, 0, 2.1], [0.2, 0.16, 1.9], [0.2, -0.18, 1.85]]) { const f = food(k); f.position.set(lx + dx, y, lz + dz); f.rotation.y = -Math.PI / 2 + dz * 3; f.scale.setScalar(s); inner.add(f); }
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.08), M('#ffffff', { map: priceTex(tex, byK.get(k)), rough: 0.8 })); tag.position.set(CX + 0.04, y + 0.03, lz); tag.rotation.y = -Math.PI / 2; tag.rotation.x = 0; inner.add(tag);
    const w = toW(lx - 0.04, lz); out.picks.push({ k, x: w.x, y: y + 0.1, z: w.z, top: y + 0.32 });
  }));
  // 카운터 오른쪽(입구 쪽) 낮은 칸막이 + 안쪽 끝 칸막이
  bx(0.08, 1.05, -0.45 - c0, dark, CX + 0.4, 0.525, (c0 - 0.45) / 2, inner); bx(0.12, 0.05, -0.45 - c0, top, CX + 0.4, 1.07, (c0 - 0.45) / 2, inner);
  bx(W - CX, 1.05, 0.08, dark, (CX + IW) / 2, 0.525, s1 - 0.06, inner);
  // 뒤 선반(오른쪽 벽): 에스프레소 머신·원두 병·컵·칠판 메뉴
  const shelfM = M('#5e3b22', { rough: 0.6 }), steel = M('#cfd4d8', { rough: 0.25, metal: 0.85 });
  bx(0.55, 0.95, 9.0, shelfM, IW - 0.3, 0.475, -9.6, inner); bx(0.6, 0.05, 9.1, top, IW - 0.3, 0.97, -9.6, inner);
  for (const y of [1.7, 2.2]) bx(0.3, 0.04, 6.0, shelfM, IW - 0.16, y, -9.6, inner);
  { const m = new THREE.Group(); m.position.set(IW - 0.35, 1.0, -8.2); inner.add(m); bx(0.42, 0.42, 0.6, steel, 0, 0.21, 0, m); bx(0.44, 0.06, 0.62, M('#2a2a2a', { rough: 0.4 }), 0, 0.44, 0, m); bx(0.06, 0.1, 0.5, M('#3b2618'), -0.24, 0.3, 0, m);
    for (const z of [-0.15, 0.15]) { cyl(0.03, 0.03, 0.06, M('#2a2a2a', { metal: 0.6, rough: 0.3 }), -0.25, 0.18, z, m, 10); } cyl(0.05, 0.05, 0.12, M('#fbf8f1', { rough: 0.4 }), -0.18, 0.06, 0, m, 12); }
  for (let i = 0; i < 10; i++) { const y = i < 5 ? 1.72 : 2.22, z = -7.2 - (i % 5) * 1.1; cyl(0.07, 0.07, 0.22, new THREE.MeshStandardMaterial({ color: '#d8ecf2', roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false }), IW - 0.16, y + 0.11, z, inner, 12); cyl(0.06, 0.06, 0.16, M(i % 2 ? '#4a2a14' : '#6e4024', { rough: 0.9 }), IW - 0.16, y + 0.09, z, inner, 10); cyl(0.072, 0.072, 0.03, M('#c9a45a', { metal: 0.6, rough: 0.35 }), IW - 0.16, y + 0.235, z, inner, 12); }
  for (let i = 0; i < 6; i++) { const f = food(['americano', 'latte', 'cocoa'][i % 3]); f.userData.bite(BITES); f.position.set(IW - 0.2, 1.0, -10.6 - i * 0.32); inner.add(f); }
  { const mb = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6), M('#ffffff', { map: menuTex(tex), rough: 0.9 })); mb.rotation.y = -Math.PI / 2; mb.position.set(IW - 0.04, 3.3, -9.0); inner.add(mb); bx(0.05, 1.75, 3.55, dark, IW - 0.02, 3.3, -9.0, inner); }
  // 직원(초록 멜빵): 카운터 뒤, 손님 쪽(-lx)을 봄
  const staff = mkAvatar({ seed: 'cf-staff', look: { hs: 0, hc: 2, top: 1, tc: 5, bot: 2, bc: 4, bd: 0, ow: 0, ew: 0 } });
  { const gM = M('#4f8a3a', { rough: 0.7 }), bM = M('#c9a45a', { rough: 0.3, metal: 0.7 }), b = staff.folk.body;
    const bib = mk(new THREE.BoxGeometry(0.15, 0.14, 0.02), gM); bib.position.set(0, 0.35, 0.135); bib.rotation.x = -0.18; b.add(bib);
    const pk = mk(new THREE.BoxGeometry(0.07, 0.04, 0.006), M('#3f7330', { rough: 0.7 })); pk.position.set(0, -0.02, 0.012); bib.add(pk);
    for (const s of [-1, 1]) { const st = mk(new THREE.BoxGeometry(0.028, 0.012, 0.26), gM); st.position.set(s * 0.055, 0.445, 0.0); st.rotation.x = 0.02; b.add(st);
      const bk = mk(new THREE.BoxGeometry(0.028, 0.14, 0.012), gM); bk.position.set(s * 0.055, 0.38, -0.125); bk.rotation.x = 0.18; b.add(bk);
      const bt = mk(new THREE.SphereGeometry(0.012, 8, 6), bM); bt.position.set(s * 0.055, 0.055, 0.012); bib.add(bt); } }
  staff.g.position.set(CX + DEP + 0.85, 0, (c0 + c1) / 2); staff.g.rotation.y = -Math.PI / 2;
  out.staff = staff;
  const cw = toW(CX - 0.45, (c0 + c1) / 2); out.counter = { x: cw.x, z: cw.z };
  return out;
}
const priceTex = (tex, m) => tex(256, 86, (x, w, h) => { x.fillStyle = '#f6efe2'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6e4a2d'; x.lineWidth = 4; x.strokeRect(3, 3, w - 6, h - 6); x.fillStyle = '#3b2618'; x.textAlign = 'center'; x.font = "700 30px 'Asta Sans', 'Noto Sans KR', sans-serif"; x.fillText(m.n, w / 2, 38); x.font = "600 24px Georgia, serif"; x.fillStyle = '#8a5a36'; x.fillText('₩' + m.p.toLocaleString(), w / 2, 70); });
const menuTex = (tex) => tex(1024, 480, (x, w, h) => {
  x.fillStyle = '#2b2a26'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(243,236,220,.55)'; x.lineWidth = 4; x.strokeRect(18, 18, w - 36, h - 36);
  x.fillStyle = '#f3ecdc'; x.textAlign = 'center'; x.font = "italic 700 70px Georgia, serif"; x.fillText('Menu', w / 2, 92);
  x.font = "600 30px 'Asta Sans', 'Noto Sans KR', sans-serif"; x.textAlign = 'left';
  MENU.forEach((m, i) => { const col = i < 6 ? 0 : 1, row = col ? i - 6 : i, X = 70 + col * 480, Y = 160 + row * 50; x.fillStyle = m.drink ? '#f2c9a5' : '#f3ecdc'; x.fillText(m.n, X, Y); x.textAlign = 'right'; x.fillText((m.p / 1000).toFixed(1), X + 400, Y); x.textAlign = 'left'; });
});

// ── 사람 쪽: 장보기·주문·트레이·먹기 ──
export function createCafe({ scene, inside, net, me, P, camera, aimRay, handPos, bodyOf, people, sound, toast, bubble, mobile }) {
  const cart = []; // 키 목록(최대 6)
  let tray = null; // { it:[k], b:[n], s:seat|null, e:-1, g }
  const remote = new Map(); // uid → { it, b, s, e, g, key, seen }
  const ui = document.createElement('div'); ui.id = 'cafeCart'; ui.className = 'hide';
  document.body.appendChild(ui);
  ui.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const k = b.dataset.k; if (b.dataset.a === '-') { const i = cart.lastIndexOf(k); if (i >= 0) cart.splice(i, 1); } else if (b.dataset.a === '+') add(k, true); else if (b.dataset.a === 'x') cart.length = 0;
    paint(); b.blur();
  });
  function paint() {
    if (!cart.length) { ui.classList.add('hide'); return; }
    const counts = new Map(); for (const k of cart) counts.set(k, (counts.get(k) || 0) + 1);
    const total = cart.reduce((s, k) => s + (byK.get(k)?.p || 0), 0);
    ui.innerHTML = `<div class="cf-h"><b>장보기</b><button data-a="x" class="cf-x" title="Clear">×</button></div>`
      + [...counts].map(([k, n]) => `<div class="cf-row"><span>${byK.get(k).n}</span><div class="cf-q"><button data-a="-" data-k="${k}">−</button><i>${n}</i><button data-a="+" data-k="${k}">+</button></div></div>`).join('')
      + `<div class="cf-tot"><span>합계</span><b>₩${total.toLocaleString()}</b></div><div class="cf-hint">${mobile ? '카운터에서 Sit 으로 주문하기' : '카운터에서 Shift 주문하기'}</div>`;
    ui.classList.remove('hide');
  }
  function add(k, quiet) {
    if (cart.length >= MAXN) { toast?.('트레이에는 6개까지 담을 수 있어요'); return false; }
    cart.push(k); if (!quiet) sound.tap?.(P.x, 1.1, P.z, 0.6); paint(); return true;
  }

  // 조준: 화면 가운데(또는 마우스) 광선과 각도가 가장 작은 진열 음식(내가 2.6m 안). 3인칭에서도 고르기 쉽게 각도로 본다
  const v = new THREE.Vector3();
  function target() {
    if (P.sit || tray && tray.s) return null;
    const ray = aimRay(); let best = null, ba = 0.16;
    for (const p of inside.picks) {
      if (Math.hypot(p.x - P.x, p.z - P.z) > 2.6) continue;
      v.set(p.x, p.y, p.z).sub(ray.origin); const L = v.length(); if (L < 0.2) continue;
      const a = Math.acos(Math.min(1, v.dot(ray.direction) / L)); if (a < ba) { ba = a; best = p; }
    }
    return best;
  }
  // 조준한 음식 위 흰 고리(어떤 걸 담는지 보이게)
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 8, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.95 }));
  mark.rotation.x = Math.PI / 2; mark.renderOrder = 20; mark.visible = false; scene.add(mark);
  const canOrder = () => cart.length > 0 && !tray && !P.sit && Math.hypot(inside.counter.x - P.x, inside.counter.z - P.z) < 1.9;
  function order() {
    if (!canOrder()) return false;
    setTray({ it: cart.slice(), b: cart.map(() => 0), s: null, e: -1 });
    cart.length = 0; paint(); sound.ding?.(); staffSay('주문 나왔습니다! 맛있게 드세요'); return true;
  }
  function build(t) { const g = makeTray(t.it); scene.add(g); t.g = g; t.it.forEach((_, i) => g.userData.meals[i].f.userData.bite(t.b[i])); return t; }
  function drop(t) { if (t?.g) { scene.remove(t.g); t.g.traverse((o) => o.geometry?.dispose()); } }
  const pack = () => (tray ? { t: 'cafe', it: tray.it, b: tray.b, s: tray.s, e: tray.e } : { t: 'cafe', it: null });
  const send = () => net.broadcast(pack());
  function setTray(t) { drop(tray); tray = t ? build(t) : null; send(); }

  // 앉기·일어나기: main.js 가 P.sit 이 바뀔 때 부른다
  function onSit(id) {
    if (!tray) return;
    if (id && inside.trayAt.has(id)) { tray.s = id; send(); return; }
    if (!id && tray.s) { tray.s = null; tray.e = -1; if (tray.b.every((n) => n >= BITES)) setTray(null); else send(); }
  }
  const nextMeal = () => (tray && tray.s ? tray.b.findIndex((n) => n < BITES) : -1);
  const canEat = () => !!(tray && tray.s && P.sit === tray.s && nextMeal() >= 0);
  // 들고 먹기: 첫 Shift 는 다음 음식을 집어 손에 든다('pick'), 그 뒤 Shift 마다 든 채로 한 입('bite'). 다 먹어야 내려놓는다
  function eatStart() {
    if (!tray || !tray.s) return false;
    if (tray.e >= 0 && tray.b[tray.e] < BITES) return 'bite';
    const i = nextMeal(); if (i < 0) return false; tray.e = i; send(); return 'pick';
  }
  function bite() { // 한 입(트레이 먹기 중 main 이 부름). 다 먹으면 false
    if (!tray || tray.e < 0) return false;
    const i = tray.e; tray.b[i] = Math.min(BITES, tray.b[i] + 1);
    const m = tray.g.userData.meals[i]; m.f.userData.bite(tray.b[i]);
    m.f.getWorldPosition(v); (byK.get(tray.it[i])?.drink ? sound.splash : sound.crunch)?.(v.x, v.y, v.z, 0.18);
    if (tray.b[i] >= BITES) tray.e = -1;
    send(); return tray.b[i] < BITES;
  }
  function eatEnd() {} // 한 입 뒤에도 내려놓지 않음(다 먹으면 bite 가 e = -1)

  function onMessage(uid, m) {
    if (m.t !== 'cafe') return;
    const r = remote.get(uid);
    if (!Array.isArray(m.it) || !m.it.length) { if (r) { drop(r); remote.delete(uid); } return; }
    const it = m.it.slice(0, MAXN).filter((k) => byK.has(k)), b = it.map((_, i) => Math.max(0, Math.min(BITES, (m.b || [])[i] | 0))), key = it.join(',');
    const s = typeof m.s === 'string' && inside.trayAt.has(m.s) ? m.s : null, e = Number.isInteger(m.e) && m.e < it.length ? m.e : -1;
    let t = r; if (!t || t.key !== key) { drop(r); t = build({ it, b, s, e }); t.key = key; remote.set(uid, t); }
    for (let i = 0; i < it.length; i++) if (t.b[i] !== b[i]) { if (b[i] > t.b[i]) { t.g.userData.meals[i].f.getWorldPosition(v); (byK.get(it[i]).drink ? sound.splash : sound.crunch)?.(v.x, v.y, v.z, 0.18); } t.b[i] = b[i]; t.g.userData.meals[i].f.userData.bite(b[i]); }
    t.s = s; t.e = e; t.seen = 0;
  }

  // 트레이 자리: 테이블 위 / 들고 있으면 몸 앞(1인칭이면 화면 아래), 먹는 칸은 손으로
  const hp = new THREE.Vector3(), down = new THREE.Vector3(0, -0.06, 0);
  function place(t, uid, firstMe) {
    const g = t.g; let ok = true;
    if (t.s) { const a = inside.trayAt.get(t.s); g.position.set(a.x, a.y, a.z); g.rotation.set(0, a.ry, 0); }
    else if (firstMe) { camera.updateMatrixWorld(); const e = camera.matrixWorld.elements; g.position.set(0, -0.42, -0.62).applyMatrix4(camera.matrixWorld); g.rotation.set(0, Math.atan2(-e[8], -e[10]) + Math.PI, 0); }
    else { const b = bodyOf(uid); if (!b) ok = false; else { g.position.set(b.x + Math.sin(b.ry) * 0.42, b.y + 1.02, b.z + Math.cos(b.ry) * 0.42); g.rotation.set(0, b.ry + Math.PI, 0); } }
    g.visible = ok;
    g.userData.meals.forEach((m, i) => m.slot.position.set(TRAY_SLOTS[i][0], 0.016, TRAY_SLOTS[i][1]));
    if (ok && t.e >= 0 && t.s && handPos(uid, hp)) { g.updateMatrixWorld(); g.worldToLocal(hp); g.userData.meals[t.e].slot.position.copy(hp).add(down); }
  }
  // 직원: 가까운 사람을 보고, 처음 다가오면 손 흔들며 인사
  const staff = inside.staff, sw = new THREE.Vector3();
  let greetAt = 0, waveT = 0;
  function staffSay(text) { bubble?.('cf-staff', text); waveT = 2.5; }
  function staffTick(dt) {
    staff.g.getWorldPosition(sw); const t = performance.now() / 1000;
    let best = null, bd = 9; for (const p of people()) { const d = Math.hypot(p.x - sw.x, p.z - sw.z); if (d < bd) { bd = d; best = p; } }
    // room 이 π 돌아 있음: 세계 방향 a → local = a - π
    const want = best ? Math.atan2(best.x - sw.x, best.z - sw.z) - (staff.g.parent?.rotation.y ?? Math.PI) : -Math.PI / 2; // room 회전만큼 빼서 local
    let dd = want - staff.g.rotation.y; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); staff.g.rotation.y += dd * Math.min(1, dt * 3);
    if (Math.hypot(P.x - sw.x, P.z - sw.z) < 5.5 && t > greetAt) { greetAt = t + 25; staffSay('어서 오세요! 진열장에서 골라 주세요'); }
    waveT = Math.max(0, waveT - dt);
    staff.update(dt, { moving: false, pose: waveT > 0 ? 'emo:hello' : null });
  }
  let sendT = 0;
  function update(dt, firstPerson) {
    const near = inside.near(P.x, P.z);
    if (near || tray) staffTick(dt);
    const tg = near ? target() : null; mark.visible = !!tg;
    if (tg) { const k = performance.now() / 1000; mark.position.set(tg.x, tg.top + Math.sin(k * 4) * 0.02, tg.z); mark.scale.setScalar(1 + Math.sin(k * 4) * 0.08); }
    if (tray) {
      if (!near) setTray(null); // 카페에서 멀리 나가면 내려놓고 감
      else place(tray, me.uid, firstPerson && !tray.s);
      sendT += dt; if (sendT > 3) { sendT = 0; send(); }
    }
    for (const [uid, t] of remote) { t.seen += dt; if (t.seen > 9 || !net.remote.has(uid)) { drop(t); remote.delete(uid); continue; } place(t, uid, false); }
  }
  const hint = (tg) => (tg ? `Click  Add ${byK.get(tg.k).n}` : '');
  return { target, add: (tg) => add(tg.k), canOrder, order, onSit, canEat, eatStart, bite, eatEnd, onMessage, update, hint, staffHead: (o) => staff.head.getWorldPosition(o), staffShown: () => !!staff.g.parent?.visible, holding: () => !!(tray && !tray.s), eating: () => !!(tray && tray.s && tray.e >= 0), hasTray: () => !!tray, seatHasFood: () => canEat(), resend: send };
}
