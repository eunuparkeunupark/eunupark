// 놀이공원 기구(amuse.js 가 자리를 정해 부른다): 회전목마·바이킹·대관람차·자이로드롭·후룹라이드.
// 모든 움직임은 Date.now() 로 정해져 모두에게 같다. 기구마다:
//   seats: 자리 기준 Object3D(+z 앞, +y 위, 앉는 면 높이) 목록 — amuse.js 가 아바타 위치·방향·눈 높이를 여기서 읽는다
//   pose(now): 움직이는 부품을 그 시각 모양으로, update(now, dt, cam): 빛·소리 같은 꾸밈
//   board(now, taken): 탈 수 있는 자리 번호(없으면 null 또는 { msg }), canLeave(i, now, at), done(i, now, at)
import * as THREE from 'three';
import { mk } from './gfx.js';
import { Q } from './quality.js';
import { NOW } from './daytime.js';
import { M, tex, glowTex } from './bkit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const TAU = Math.PI * 2;
export const LOW = Q.tier === 'low' || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 두 점을 잇는 막대
// Object3D 의 position·rotation·scale 은 읽기 전용이라 copy 로 넣는다
export function put(o, props) {
  for (const k in props) {
    const v = props[k];
    if (o[k] && typeof o[k].copy === 'function' && v && typeof v === 'object') o[k].copy(v);
    else o[k] = v;
  }
  return o;
}

export function rod(p, a, b, r, m, seg = 10) {
  const d = b.clone().sub(a), o = mk(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(UP, d.normalize()); p.add(o); return o;
}
export const seatAnchor = (parent, x, y, z, yaw = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = yaw; parent.add(o); return o; };
// 빛나는 점 묶음(전구): 밤에 opacity 를 올린다
export function bulbs(list, size, color = '#ffd98a') {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(list.length * 3);
  list.forEach((q, i) => { pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ map: GLOW(), size, color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true });
  const p = new THREE.Points(g, m); p.renderOrder = 5; p.frustumCulled = false; return p;
}
let glowT = null; const GLOW = () => (glowT ||= glowTex());
export const nightK = () => 0.25 + 0.75 * NOW.lamp;
// 웹 글꼴이 늦게 오면 다시 그린다
export function fontTex(w, h, draw, font = '700 100px Outfit') {
  const t = tex(w, h, draw);
  if (document.fonts) document.fonts.load(font).then(() => { const c = t.image, x = c.getContext('2d'); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; }).catch(() => {});
  return t;
}

// 공용 재질
const MT = {};
export const mats = () => (MT.black ||= M('#1b1c1f', { rough: 0.45, metal: 0.55 }), MT.red ||= M('#cc0000', { rough: 0.42, metal: 0.25 }), MT.white ||= M('#f4f2ec', { rough: 0.5 }),
  MT.gold ||= M('#d6a63a', { rough: 0.3, metal: 0.85 }), MT.steel ||= M('#9aa1a7', { rough: 0.35, metal: 0.8 }), MT.seat ||= M('#202226', { rough: 0.6 }),
  MT.conc ||= M('#bdb7ab', { rough: 0.9 }), MT.deck ||= M('#8a8f96', { rough: 0.75, metal: 0.3 }), MT.yellow ||= M('#ffe599', { rough: 0.5 }),
  MT.blue ||= M('#0b5394', { rough: 0.45, metal: 0.2 }), MT.glass ||= M('#cfe8ff', { rough: 0.05, metal: 0.1, transparent: true, opacity: 0.28 }), MT);

// 안전바 달린 검은 의자(앞 +z, 앉는 면 y 0): 등받이·좌판·팔걸이·어깨 안전바·발받침
export function rideSeat(parent, m, { bar = true, foot = true, back = 0.75 } = {}) {
  const g = new THREE.Group();
  const s = mk(new THREE.BoxGeometry(0.5, 0.1, 0.48), m.seat); s.position.set(0, -0.05, 0.02); g.add(s);
  const b = mk(new THREE.BoxGeometry(0.5, back, 0.1), m.seat); b.position.set(0, back / 2 - 0.02, -0.24); b.rotation.x = -0.08; g.add(b);
  if (bar) { // 어깨 위로 내려오는 U자 안전바
    const u = new THREE.TorusGeometry(0.2, 0.035, 8, 16, Math.PI); const o = mk(u, m.gold); o.rotation.set(0, 0, 0); o.position.set(0, 0.62, -0.08); o.rotation.x = -0.5; g.add(o);
    for (const sx of [-0.2, 0.2]) { const l = mk(new THREE.CylinderGeometry(0.035, 0.035, 0.45, 8), m.gold); l.position.set(sx, 0.42, 0.05); l.rotation.x = 0.35; g.add(l); }
  }
  if (foot) { const f = mk(new THREE.BoxGeometry(0.46, 0.04, 0.22), m.steel); f.position.set(0, -0.42, 0.34); g.add(f); const r = mk(new THREE.BoxGeometry(0.06, 0.4, 0.06), m.steel); r.position.set(0, -0.24, 0.24); g.add(r); }
  parent.add(g); return g;
}

// ──────────────── 회전목마 ────────────────
// 노란 차양·줄무늬 지붕·전구, 말 16필(두 줄), 놋쇠 봉. 늘 돈다(16초에 한 바퀴). 아무 때나 타고 내린다.
function horseModel(m, body, mane, saddle) {
  const g = new THREE.Group();
  const torso = mk(new THREE.CapsuleGeometry(0.24, 0.62, 6, 12), body); torso.rotation.x = Math.PI / 2; torso.position.set(0, 1.0, 0); torso.scale.set(0.92, 1, 1.05); g.add(torso);
  const chest = mk(new THREE.SphereGeometry(0.27, 12, 10), body); chest.position.set(0, 1.04, 0.32); g.add(chest);
  const neck = mk(new THREE.CylinderGeometry(0.11, 0.17, 0.62, 10), body); neck.position.set(0, 1.36, 0.5); neck.rotation.x = 0.62; g.add(neck);
  const head = mk(new THREE.CapsuleGeometry(0.11, 0.3, 4, 10), body); head.position.set(0, 1.58, 0.74); head.rotation.x = 1.95; g.add(head);
  const muzzle = mk(new THREE.SphereGeometry(0.105, 10, 8), body); muzzle.position.set(0, 1.47, 0.9); g.add(muzzle);
  for (const sx of [-0.06, 0.06]) { const e = mk(new THREE.ConeGeometry(0.035, 0.13, 6), body); e.position.set(sx, 1.78, 0.62); e.rotation.x = -0.3; g.add(e); }
  for (const sx of [-0.09, 0.09]) { const e = mk(new THREE.SphereGeometry(0.025, 8, 6), m.black); e.position.set(sx, 1.63, 0.79); g.add(e); }
  const mn = mk(new THREE.BoxGeometry(0.05, 0.12, 0.6), mane); mn.position.set(0, 1.5, 0.48); mn.rotation.x = 0.62; g.add(mn);
  const tail = mk(new THREE.ConeGeometry(0.09, 0.55, 8), mane); tail.position.set(0, 0.92, -0.62); tail.rotation.x = -2.3; g.add(tail);
  // 다리: 앞은 접고 뒤는 뻗은 질주 자세
  const leg = (x, z, a1, a2) => { // a 는 x 축 회전(아래 끝이 -a 쪽으로), 윗다리 끝(무릎)에 아랫다리를 잇는다
    const u = mk(new THREE.CylinderGeometry(0.05, 0.065, 0.36, 8), body); u.position.set(x, 0.8, z); u.rotation.x = a1; g.add(u);
    const kn = V(x, 0.8 - Math.cos(a1) * 0.18, z - Math.sin(a1) * 0.18);
    const l = mk(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 8), body); l.position.set(x, kn.y - Math.cos(a2) * 0.17, kn.z - Math.sin(a2) * 0.17); l.rotation.x = a2; g.add(l);
    const h = mk(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8), m.gold); h.position.set(x, kn.y - Math.cos(a2) * 0.34, kn.z - Math.sin(a2) * 0.34); h.rotation.x = a2; g.add(h); };
  leg(-0.12, 0.3, -0.9, 0.6); leg(0.12, 0.3, -0.5, 0.9); leg(-0.12, -0.32, 0.7, 0.3); leg(0.12, -0.32, 0.45, 0.15);
  // 안장·굴레
  const sd = mk(new THREE.CylinderGeometry(0.3, 0.3, 0.42, 16, 1, false, -Math.PI / 2, Math.PI), saddle); sd.rotation.x = Math.PI / 2; sd.position.set(0, 1.04, -0.02); sd.scale.set(0.9, 1, 0.32); g.add(sd);
  const blanket = mk(new THREE.BoxGeometry(0.52, 0.03, 0.5), saddle); blanket.position.set(0, 1.2, -0.02); g.add(blanket);
  const strap = mk(new THREE.TorusGeometry(0.12, 0.015, 6, 14), m.gold); strap.position.set(0, 1.54, 0.8); strap.rotation.y = Math.PI / 2; g.add(strap);
  for (const sx of [-0.27, 0.27]) { const st = mk(new THREE.TorusGeometry(0.05, 0.012, 6, 10), m.gold); st.position.set(sx, 0.86, 0); st.rotation.y = Math.PI / 2; g.add(st); }
  return g;
}
export function carousel(add, scene, cx, cz) {
  const m = mats(), live = new THREE.Group(); live.name = 'live-carousel'; live.position.set(cx, 0, cz); scene.add(live);
  const R = 8.2, H = 0.55, ROOF = 5.6;
  // 고정: 둥근 돌 받침·계단 세 곳·바깥 놋쇠 난간
  const st = new THREE.Group(); st.position.set(cx, 0, cz); add(st);
  st.add(put(mk(new THREE.CylinderGeometry(R + 0.5, R + 0.7, 0.3, 48), m.conc), { position: V(0, 0.15, 0) }));
  const rail = new THREE.Group(); st.add(rail);
  let prev = null; // 난간: 서쪽(입구 쪽)만 비움
  for (let i = 0; i <= 36; i++) { const a = (i / 36) * TAU; if (Math.sin(a) < -0.96) { prev = null; continue; } const p = V(Math.sin(a) * (R + 1.6), 0, Math.cos(a) * (R + 1.6)); rail.add(put(mk(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), m.gold), { position: V(p.x, 0.45, p.z) })); if (prev) rod(rail, V(prev.x, 0.9, prev.z), V(p.x, 0.9, p.z), 0.035, m.gold, 6); prev = p; }
  // 도는 부분: 바닥 원판(나무 무늬)·가운데 거울 기둥·지붕·차양·전구·말
  const floorTex = tex(512, 512, (x, w) => { x.fillStyle = '#7a4b2a'; x.fillRect(0, 0, w, w); x.translate(w / 2, w / 2); for (let i = 0; i < 48; i++) { x.rotate(TAU / 48); x.fillStyle = i % 2 ? '#8a5732' : '#6e4224'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w / 2, -w / 2 * Math.tan(TAU / 96)); x.lineTo(w / 2, w / 2 * Math.tan(TAU / 96)); x.fill(); } x.strokeStyle = '#d6a63a'; x.lineWidth = 6; for (const r of [60, 150, 245]) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); } });
  const plat = mk(new THREE.CylinderGeometry(R, R, H - 0.3, 64), [M('#e7c97a', { rough: 0.5 }), M('#fff', { map: floorTex, rough: 0.6 }), M('#7a4b2a')]); plat.position.y = 0.3 + (H - 0.3) / 2; live.add(plat);
  const skirt = tex(1024, 64, (x, w, h) => { x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { x.fillStyle = '#ffe599'; x.beginPath(); x.arc((i + 0.5) * w / 32, h / 2, 12, 0, TAU); x.fill(); } });
  const sk = mk(new THREE.CylinderGeometry(R + 0.02, R + 0.02, H - 0.3, 64, 1, true), M('#fff', { map: skirt, rough: 0.5 })); sk.position.y = plat.position.y; live.add(sk);
  // 가운데 기둥: 거울 판 12장 + 금 테
  const core = mk(new THREE.CylinderGeometry(2.1, 2.3, ROOF - H, 12), M('#b9d3e8', { rough: 0.05, metal: 0.95 })); core.position.y = H + (ROOF - H) / 2; live.add(core);
  for (const y of [H + 0.15, ROOF - 0.15, H + (ROOF - H) / 2]) { const b = mk(new THREE.CylinderGeometry(2.35, 2.35, 0.16, 12), m.gold); b.position.y = y; live.add(b); }
  // 지붕: 노랑·흰 줄무늬 원뿔 + 꼭대기 장식 + 차양 물결
  const stripes = tex(512, 64, (x, w, h) => { for (let i = 0; i < 24; i++) { x.fillStyle = i % 2 ? '#ffffff' : '#ffe599'; x.fillRect(i * w / 24, 0, w / 24 + 1, h); } });
  const roof = mk(new THREE.ConeGeometry(R + 0.6, 2.6, 24, 1, true), M('#fff', { map: stripes, rough: 0.55, side: THREE.DoubleSide })); roof.position.y = ROOF + 1.3; live.add(roof);
  const under = mk(new THREE.CircleGeometry(R + 0.55, 24), M('#cc0000', { rough: 0.7 })); under.rotation.x = Math.PI / 2; under.position.y = ROOF + 0.02; live.add(under);
  const top = mk(new THREE.CylinderGeometry(0.5, 0.7, 0.8, 12), m.gold); top.position.y = ROOF + 2.9; live.add(top);
  const flagG = new THREE.Group(); flagG.position.y = ROOF + 3.3; live.add(flagG); flagG.add(put(mk(new THREE.CylinderGeometry(0.035, 0.035, 1.6, 6), m.gold), { position: V(0, 0.8, 0) })); flagG.add(put(mk(new THREE.ConeGeometry(0.3, 0.7, 3), m.red), { position: V(0.32, 1.35, 0), rotation: new THREE.Euler(0, 0, -Math.PI / 2) }));
  const val = tex(1024, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h * 0.55); for (let i = 0; i < 24; i++) { x.beginPath(); x.arc((i + 0.5) * w / 24, h * 0.55, w / 48, 0, Math.PI); x.fill(); } x.fillStyle = '#ffe599'; x.fillRect(0, h * 0.08, w, 6); x.fillRect(0, h * 0.42, w, 6); });
  const valance = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.62, R + 0.62, 0.9, 48, 1, true), M('#fff', { map: val, transparent: true, opacity: 1, side: THREE.DoubleSide })); valance.material.depthWrite = true; valance.material.alphaTest = 0.5; valance.position.y = ROOF - 0.25; live.add(valance);
  // 전구: 차양 위·지붕 갈빗대
  const bl = [];
  for (let i = 0; i < (LOW ? 32 : 64); i++) { const a = (i / (LOW ? 32 : 64)) * TAU; bl.push(V(Math.sin(a) * (R + 0.66), ROOF + 0.12, Math.cos(a) * (R + 0.66))); }
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; for (let j = 1; j < (LOW ? 4 : 7); j++) { const f = j / (LOW ? 4 : 7); bl.push(V(Math.sin(a) * (R + 0.6) * (1 - f), ROOF + 0.05 + 2.6 * f, Math.cos(a) * (R + 0.6) * (1 - f))); } }
  const lights = bulbs(bl, 0.5); live.add(lights);
  // 말 두 줄 + 봉
  const bodies = [M('#fbf8f2', { rough: 0.35 }), M('#3b2a20', { rough: 0.4 }), M('#d9c3a0', { rough: 0.4 }), M('#9a6a44', { rough: 0.4 })];
  const manes = [M('#d6a63a', { rough: 0.4, metal: 0.6 }), M('#f4f2ec', { rough: 0.5 })];
  const saddles = [M('#cc0000', { rough: 0.45 }), M('#0b5394', { rough: 0.45 }), M('#6aa84f', { rough: 0.45 }), M('#674ea7', { rough: 0.45 })];
  const horses = [], seats = [], per = LOW ? 6 : 8;
  for (const [ri, r] of [[0, 6.3], [1, 4.3]]) for (let k = 0; k < per; k++) {
    const a = ((k + ri * 0.5) / per) * TAU, i = horses.length;
    const pole = mk(new THREE.CylinderGeometry(0.035, 0.035, ROOF - H, 8), m.gold); pole.position.set(Math.sin(a) * r, H + (ROOF - H) / 2, Math.cos(a) * r); live.add(pole);
    const h = horseModel(m, bodies[i % 4], manes[i % 2], saddles[(i + ri) % 4]); h.position.set(Math.sin(a) * r, H, Math.cos(a) * r); h.rotation.y = a + Math.PI / 2; live.add(h);
    horses.push({ g: h, ph: i * 1.7 });
    seats.push(seatAnchor(h, 0, 1.22, -0.04, 0));
  }
  const w = TAU / 16;
  let lastBeat = -1;
  return {
    id: 'ca', name: '회전목마', free: true, seats, center: { x: cx, z: cz }, R,
    pose(now) {
      const t = now / 1000; live.rotation.y = (t * w) % TAU;
      for (const h of horses) h.g.position.y = H + 0.18 + Math.sin(t * 2.2 + h.ph) * 0.2;
    },
    update(now, dt, cam, snd) {
      lights.material.opacity = 0.35 + 0.65 * NOW.lamp;
      const d = Math.hypot(cam.x - cx, cam.z - cz);
      if (d < 40 && snd?.musicBox) { const beat = Math.floor(now / 1000 / 0.42); if (beat !== lastBeat) { lastBeat = beat; snd.musicBox(cx, 3, cz, beat); } }
    },
    board(now, taken, px, pz) { // 플레이어 쪽에 가까운 빈 말
      let best = null, bd = 1e9; const p = new THREE.Vector3();
      seats.forEach((s, i) => { if (taken(i)) return; s.getWorldPosition(p); const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = i; } });
      return best;
    },
    canLeave: () => true, done: () => false,
    exit(i) { const p = new THREE.Vector3(); seats[i].getWorldPosition(p); const a = Math.atan2(p.x - cx, p.z - cz); return { x: cx + Math.sin(a) * (R + 2.4), z: cz + Math.cos(a) * (R + 2.4), ry: a }; },
    arms: () => 'ride',
  };
}

// ──────────────── 바이킹 ────────────────
// 검은 A자 틀 두 쌍에 매단 갈색 배(뱃머리 용머리·고물 꼬리·방패), 동서로 흔들린다. 75초: 탑승 18초 → 흔들기 45초 → 내림.
export function viking(add, scene, cx, cz) {
  const m = mats(), PY = 14.2, L = 11.4, T = 75, B = 18, S = 45, PER = 2 * Math.PI * Math.sqrt(L / 9.8) * 1.04;
  // 틀
  const fr = new THREE.Group(); fr.position.set(cx, 0, cz); add(fr);
  for (const sz of [-2.7, 2.7]) {
    for (const sx of [-7.2, 7.2]) { rod(fr, V(sx, 0, sz * 1.5), V(0, PY + 0.2, sz), 0.32, m.black, 12); fr.add(put(mk(new THREE.BoxGeometry(1.4, 0.4, 1.4), m.conc), { position: V(sx, 0.2, sz * 1.5) })); }
    rod(fr, V(-3.6, PY / 2, sz * 1.25), V(3.6, PY / 2, sz * 1.25), 0.16, m.black); // 가로대
    fr.add(put(mk(new THREE.CylinderGeometry(0.75, 0.75, 0.9, 16), m.black), { position: V(0, PY + 0.2, sz), rotation: new THREE.Euler(Math.PI / 2, 0, 0) }));
  }
  rod(fr, V(0, PY + 0.2, -3.2), V(0, PY + 0.2, 3.2), 0.28, m.steel, 14); // 축
  // 탑승 발판(배 양옆 계단 달린 철판)
  const plat = new THREE.Group(); plat.position.set(cx, 0, cz); add(plat);
  for (const sz of [-1, 1]) { plat.add(put(mk(new THREE.BoxGeometry(9, 1.1, 1.6), m.deck), { position: V(0, 0.55, sz * 3.4) })); for (let k = -4; k <= 4; k += 0.5) plat.add(put(mk(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), m.gold), { position: V(k, 1.6, sz * 4.15) })); plat.add(put(mk(new THREE.BoxGeometry(9, 0.06, 0.06), m.gold), { position: V(0, 2.1, sz * 4.15) })); }
  // 배
  const live = new THREE.Group(); live.name = 'live-viking'; live.position.set(cx, PY, cz); scene.add(live);
  const hullY = -L; // 배 바닥 가운데(축 기준)
  const plank = tex(512, 256, (x, w, h) => { x.fillStyle = '#764d32'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 21) { x.fillStyle = `rgba(0,0,0,${0.18 + (y % 42 ? 0.05 : 0)})`; x.fillRect(0, y, w, 2); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(255,220,170,.06)'; x.fillRect((k * 97 + y * 3) % w, y + 4, 60, 3); } } for (let i = 0; i < 20; i++) { x.fillStyle = 'rgba(30,15,5,.5)'; x.beginPath(); x.arc((i * 61) % w, 10 + (i * 37) % h, 2, 0, TAU); x.fill(); } }, [2, 1]);
  const hullM = M('#fff', { map: plank, rough: 0.75 }), trim = M('#e2b04a', { rough: 0.35, metal: 0.6 }), dark = M('#3e2617', { rough: 0.8 });
  const prof = new THREE.Shape(); // 옆모습(x 길이, y 높이): 바닥이 둥글고 양끝이 솟음
  prof.moveTo(-7.6, 2.6); prof.quadraticCurveTo(-6.8, 0.2, -4.6, -0.25); prof.lineTo(4.6, -0.25); prof.quadraticCurveTo(6.8, 0.2, 7.6, 2.6); prof.lineTo(6.9, 2.75); prof.quadraticCurveTo(5.4, 1.1, 3.6, 1.05); prof.lineTo(-3.6, 1.05); prof.quadraticCurveTo(-5.4, 1.1, -6.9, 2.75); prof.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(prof, { depth: 3.6, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 3, curveSegments: 18 }); hullGeo.translate(0, 0, -1.8);
  const hull = mk(hullGeo, hullM); hull.position.y = hullY; live.add(hull);
  // 갑판 안쪽 바닥·난간 금띠
  live.add(put(mk(new THREE.BoxGeometry(7.4, 0.1, 3.4), dark), { position: V(0, hullY + 0.9, 0) }));
  for (const sz of [-1, 1]) {
    const lip = new THREE.Shape(); lip.moveTo(-6.95, 2.8); lip.quadraticCurveTo(-5.4, 1.15, -3.6, 1.1); lip.lineTo(3.6, 1.1); lip.quadraticCurveTo(5.4, 1.15, 6.95, 2.8); lip.lineTo(6.95, 3.0); lip.quadraticCurveTo(5.4, 1.35, 3.6, 1.3); lip.lineTo(-3.6, 1.3); lip.quadraticCurveTo(-5.4, 1.35, -6.95, 3.0); lip.closePath();
    const g = new THREE.ExtrudeGeometry(lip, { depth: 0.12, bevelEnabled: false, curveSegments: 12 }); const o = mk(g, trim); o.position.set(0, hullY + 0.55, sz * 2.05 - 0.06); live.add(o);
    // 방패
    for (let k = -3; k <= 3; k++) { const sh = mk(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 18), [M('#cc0000'), M('#f1c232'), M('#0b5394')][(k + 3) % 3]); sh.rotation.x = Math.PI / 2; sh.position.set(k * 1.05, hullY + 0.55, sz * 2.07); live.add(sh); const boss = mk(new THREE.SphereGeometry(0.11, 10, 8), trim); boss.position.set(k * 1.05, hullY + 0.55, sz * 2.13); live.add(boss); }
    // 노 구멍 줄
    live.add(put(mk(new THREE.BoxGeometry(14, 0.07, 0.04), trim), { position: V(0, hullY - 0.05, sz * 2.08) }));
  }
  // 팔: 축 → 배 네 귀퉁이 + 가운데
  for (const sz of [-2.55, 2.55]) for (const sx of [-4.3, 0, 4.3]) rod(live, V(0, 0, sz), V(sx, hullY + 1.25, sz * 0.75), sx ? 0.16 : 0.22, m.black, 10);
  // 의자: 줄 6(양쪽 셋씩 가운데를 봄, 끝으로 갈수록 계단처럼 높게), 줄마다 4자리
  const seats = []; const benchM = M('#5a3a22', { rough: 0.7 });
  for (const rx of [-4.9, -3.1, -1.3, 1.3, 3.1, 4.9]) {
    const fy = hullY + 1.0 + Math.max(0, Math.abs(rx) - 1.3) * 0.32, face = rx < 0 ? Math.PI / 2 : -Math.PI / 2;
    const bench = mk(new THREE.BoxGeometry(0.6, 0.48, 3.3), benchM); bench.position.set(rx, fy + 0.2, 0); live.add(bench);
    const back = mk(new THREE.BoxGeometry(0.12, 0.7, 3.3), benchM); back.position.set(rx + (rx < 0 ? -0.33 : 0.33), fy + 0.75, 0); live.add(back);
    const barM = mk(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 8), m.gold); barM.rotation.x = Math.PI / 2; barM.position.set(rx + (rx < 0 ? 0.55 : -0.55), fy + 0.72, 0); live.add(barM);
    for (const sz of [-1.2, -0.4, 0.4, 1.2]) seats.push(seatAnchor(live, rx, fy + 0.45, sz, face));
  }
  // 뱃머리(+x) 용머리, 고물(-x) 말린 꼬리
  const drag = M('#2f6b3a', { rough: 0.5 }), dragB = M('#d9c27a', { rough: 0.5 });
  const neckC = new THREE.CatmullRomCurve3([V(7.2, hullY + 2.4, 0), V(8.1, hullY + 3.6, 0), V(8.3, hullY + 4.9, 0), V(8.0, hullY + 5.8, 0)]);
  live.add(mk(new THREE.TubeGeometry(neckC, 20, 0.42, 12), drag));
  const head = new THREE.Group(); head.position.set(8.1, hullY + 6.15, 0); head.rotation.z = -0.25; live.add(head);
  const skull = mk(new THREE.CapsuleGeometry(0.48, 0.7, 6, 14), drag); skull.rotation.z = Math.PI / 2; head.add(skull);
  const snout = mk(new THREE.BoxGeometry(1.1, 0.42, 0.62), drag); snout.position.set(0.85, -0.1, 0); head.add(snout);
  const jaw = mk(new THREE.BoxGeometry(1.0, 0.16, 0.54), drag); jaw.position.set(0.78, -0.48, 0); jaw.rotation.z = -0.3; head.add(jaw);
  const mouth = mk(new THREE.BoxGeometry(0.9, 0.18, 0.5), M('#7a1010')); mouth.position.set(0.8, -0.32, 0); mouth.rotation.z = -0.15; head.add(mouth);
  for (const sz of [-0.2, 0.2]) {
    for (let k = 0; k < 4; k++) { const tth = mk(new THREE.ConeGeometry(0.05, 0.16, 5), M('#fffbe8')); tth.position.set(0.45 + k * 0.25, -0.33, sz * 1.15); tth.rotation.z = Math.PI; head.add(tth); }
    const eye = mk(new THREE.SphereGeometry(0.15, 12, 10), M('#fff7d0', { rough: 0.2 })); eye.position.set(0.1, 0.3, sz * 1.9); head.add(eye);
    const pup = mk(new THREE.SphereGeometry(0.08, 10, 8), M('#111')); pup.position.set(0.18, 0.32, sz * 2.25); head.add(pup);
    const horn = mk(new THREE.ConeGeometry(0.11, 0.9, 8), m.gold); horn.position.set(-0.55, 0.62, sz * 1.6); horn.rotation.set(sz * 0.6, 0, 0.9); head.add(horn);
    const nost = mk(new THREE.SphereGeometry(0.05, 6, 6), M('#111')); nost.position.set(1.38, 0.05, sz * 0.8); head.add(nost);
  }
  for (let k = 0; k < 6; k++) { const sp = mk(new THREE.ConeGeometry(0.12, 0.42, 6), dragB); sp.position.set(-0.4 - k * 0.0, 0.55 - k * 0.38, 0); sp.rotation.z = 0.9; head.add(sp); }
  for (let k = 0; k < 7; k++) { const sp = mk(new THREE.ConeGeometry(0.13, 0.4, 6), dragB); const p = neckC.getPoint(k / 7), tn = neckC.getTangent(k / 7); sp.position.set(p.x - tn.y * 0.45, p.y + tn.x * 0.45, 0); sp.rotation.z = Math.atan2(-tn.x, tn.y) * -1 + 0.4; live.add(sp); }
  const tailC = new THREE.CatmullRomCurve3([V(-7.2, hullY + 2.4, 0), V(-8.0, hullY + 3.6, 0), V(-7.9, hullY + 4.6, 0), V(-7.2, hullY + 4.9, 0), V(-6.8, hullY + 4.4, 0), V(-7.2, hullY + 4.0, 0)]);
  live.add(mk(new THREE.TubeGeometry(tailC, 30, 0.3, 10), drag));
  // 축 등
  const bl = []; for (let i = 0; i < 18; i++) { const f = i / 17; bl.push(V(-7 + f * 14, hullY + 1.32 + Math.pow(Math.abs(f - 0.5) * 2, 2.2) * 1.5, 2.15), V(-7 + f * 14, hullY + 1.32 + Math.pow(Math.abs(f - 0.5) * 2, 2.2) * 1.5, -2.15)); }
  const lights = bulbs(bl, 0.45, '#ffe7a8'); live.add(lights);
  const th = (now) => {
    const c = (now / 1000) % T; if (c < B || c > B + S) return 0;
    const u = c - B, env = sm(0, 16, u) * (1 - sm(S - 14, S, u)), amp = (0.12 + 0.88 * env) * 1.3 * env;
    return amp * Math.sin((u / PER) * TAU);
  };
  let prevSide = 0;
  return {
    id: 'vk', name: '바이킹', seats, T, B, center: { x: cx, z: cz },
    pose(now) { live.rotation.z = th(now); },
    update(now, dt, cam, snd) {
      lights.material.opacity = 0.3 + 0.7 * NOW.lamp;
      const a = th(now), side = Math.sign(a) * (Math.abs(a) > 0.9 ? 1 : 0);
      if (side && side !== prevSide && snd?.whoosh && Math.hypot(cam.x - cx, cam.z - cz) < 45) snd.whoosh(cx + side * 8, 4, cz, true);
      prevSide = side;
    },
    board(now, taken) { const c = (now / 1000) % T; if (c > B - 2) return { msg: '운행 중이에요. 다음 차례에 타요' }; for (let i = 0; i < seats.length; i++) if (!taken(i)) return i; return { msg: '자리가 다 찼어요' }; },
    canLeave(i, now) { return (now / 1000) % T < B - 1; },
    done(i, now, at) { return Math.floor(now / 1000 / T) !== Math.floor(at / 1000 / T) && (now / 1000) % T > 2; },
    exit(i) { const s = i % 4, side = s < 2 ? -1 : 1; return { x: cx + (Math.floor(i / 4) - 2.5) * 1.4, z: cz + side * 5.2, ry: side > 0 ? 0 : Math.PI }; },
    arms(i, now) { return Math.abs(th(now)) > 0.7 ? 'rideUp' : 'ride'; },
    cycle: (now) => (now / 1000) % T,
  };
}

// ──────────────── 대관람차 ────────────────
// 바퀴 면이 서쪽(입구)을 본다. 검은 쇠 바퀴 두 장 + 바큇살, 가운데 WORLD 로고, 육각 곤돌라 16(위 절반 사다리꼴 투명 창).
export function ferris(add, scene, cx, cz) {
  const m = mats(), HY = 20.5, R = 17, N = 16, REV = 300, PL = 1.35;
  const legs = new THREE.Group(); legs.position.set(cx, 0, cz); add(legs);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) { rod(legs, V(sx * 2.9, 0, sz * 11.5), V(sx * 2.2, HY, 0), 0.42, m.black, 12); legs.add(put(mk(new THREE.BoxGeometry(1.6, 0.5, 1.6), m.conc), { position: V(sx * 2.9, 0.25, sz * 11.5) })); }
    for (const f of [0.28, 0.55, 0.8]) { const y = HY * f, w = 11.5 * (1 - f); rod(legs, V(sx * (2.9 - 0.7 * f), y, -w), V(sx * (2.9 - 0.7 * f), y, w), 0.18, m.black); }
    rod(legs, V(sx * 2.85, 0.5, -11.3), V(sx * 2.4, HY * 0.55, 5.2), 0.12, m.black); rod(legs, V(sx * 2.85, 0.5, 11.3), V(sx * 2.4, HY * 0.55, -5.2), 0.12, m.black);
  }
  legs.add(put(mk(new THREE.CylinderGeometry(0.55, 0.55, 5.4, 18), m.steel), { position: V(0, HY, 0), rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  // 탑승장
  const deck = new THREE.Group(); deck.position.set(cx, 0, cz); add(deck);
  deck.add(put(mk(new THREE.BoxGeometry(7, 0.55, 6.5), m.deck), { position: V(-1.5, 0.275, 0) }));
  for (let k = 0; k < 3; k++) deck.add(put(mk(new THREE.BoxGeometry(0.4, 0.18 * (k + 1), 4), m.conc), { position: V(-5.2 + k * 0.4, 0.09 * (k + 1), 0) }));
  const roofD = mk(new THREE.BoxGeometry(5, 0.2, 6.8), m.red); roofD.position.set(-3.8, 3.4, 0); deck.add(roofD);
  for (const sz of [-3.2, 3.2]) deck.add(put(mk(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 8), m.white), { position: V(-5.9, 1.95, sz) }));
  // 바퀴
  const wheel = new THREE.Group(); wheel.name = 'live-ferris'; wheel.position.set(cx, HY, cz); scene.add(wheel);
  for (const sx of [-PL, PL]) {
    const rim = mk(new THREE.TorusGeometry(R, 0.22, 8, 120), m.black); rim.rotation.y = Math.PI / 2; rim.position.x = sx; wheel.add(rim);
    const rim2 = mk(new THREE.TorusGeometry(R - 1.3, 0.12, 6, 100), m.black); rim2.rotation.y = Math.PI / 2; rim2.position.x = sx; wheel.add(rim2);
    const inner = mk(new THREE.TorusGeometry(6.2, 0.2, 8, 64), m.black); inner.rotation.y = Math.PI / 2; inner.position.x = sx; wheel.add(inner);
    for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU, a2 = a + (i % 2 ? 0.08 : -0.08); rod(wheel, V(sx * 0.7, Math.cos(a) * 1.3, Math.sin(a) * 1.3), V(sx, Math.cos(a2) * R, Math.sin(a2) * R), 0.07, m.black, 6); }
    // 지그재그 보강
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, b = ((i + 0.5) / N) * TAU; rod(wheel, V(sx, Math.cos(a) * R, Math.sin(a) * R), V(sx, Math.cos(b) * (R - 1.3), Math.sin(b) * (R - 1.3)), 0.07, m.black, 6); rod(wheel, V(sx, Math.cos(b) * (R - 1.3), Math.sin(b) * (R - 1.3)), V(sx, Math.cos(a + TAU / N) * R, Math.sin(a + TAU / N) * R), 0.07, m.black, 6); }
  }
  for (let i = 0; i < N; i++) { const a = (i / N) * TAU; rod(wheel, V(-PL - 0.1, -Math.cos(a) * R, Math.sin(a) * R), V(PL + 0.1, -Math.cos(a) * R, Math.sin(a) * R), 0.12, m.steel, 8); }
  wheel.add(put(mk(new THREE.CylinderGeometry(1.4, 1.4, 3.2, 24), m.black), { rotation: new THREE.Euler(0, 0, Math.PI / 2) }));
  // WORLD 로고(앞뒤 양면): 흰 원판 + 검은 테 + 글자색 W 빨강·O 주황·R 초록·L 파랑·D 보라, 흰 외곽선
  const logoDraw = (x, w, h) => {
    x.clearRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.beginPath(); x.arc(w / 2, h / 2, w / 2 - 6, 0, TAU); x.fill();
    x.lineWidth = 14; x.strokeStyle = '#1b1c1f'; x.stroke();
    x.font = '700 236px Outfit, Montserrat, sans-serif'; x.textBaseline = 'middle';
    const L = [['W', '#CC0000'], ['O', '#E69138'], ['R', '#6AA84F'], ['L', '#1474C8'], ['D', '#674EA7']];
    const ws = L.map(([c]) => x.measureText(c).width), tot = ws.reduce((a, b) => a + b, 0) - 8 * 4; let px = (w - tot) / 2;
    L.forEach(([c, col], i) => { x.lineJoin = 'round'; x.lineWidth = 16; x.strokeStyle = 'rgba(0,0,0,.18)'; x.strokeText(c, px + 4, h / 2 + 8); x.lineWidth = 12; x.strokeStyle = '#fff'; x.strokeText(c, px, h / 2 + 4); x.fillStyle = col; x.fillText(c, px, h / 2 + 4); px += ws[i] - 8; });
  };
  const logoT = fontTex(1024, 1024, logoDraw);
  const logoM = new THREE.MeshStandardMaterial({ map: logoT, emissive: '#ffffff', emissiveMap: logoT, emissiveIntensity: 0.35, transparent: true, alphaTest: 0.5, roughness: 0.5 });
  // 로고는 바퀴와 같이 돌지 않고 늘 똑바로
  const logoG = new THREE.Group(); logoG.name = 'live-ferris-logo'; logoG.position.set(cx, HY, cz); scene.add(logoG);
  for (const sx of [-1, 1]) { const lg = new THREE.Mesh(new THREE.CircleGeometry(5.9, 64), logoM); lg.position.x = sx * 2.78; lg.rotation.y = sx * Math.PI / 2; logoG.add(lg); }
  // 전구: 두 테 따라
  const bl = []; const nb = LOW ? 48 : 96; for (const sx of [-PL - 0.25, PL + 0.25]) for (let i = 0; i < nb; i++) { const a = (i / nb) * TAU; bl.push(V(sx, Math.cos(a) * R, Math.sin(a) * R)); }
  for (const sx of [-PL - 0.25, PL + 0.25]) for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; for (const f of [0.55, 0.78]) bl.push(V(sx, Math.cos(a) * R * f, Math.sin(a) * R * f)); }
  const lights = bulbs(bl, 1.3, '#fff0c0'); wheel.add(lights);
  // 곤돌라
  const cols = ['#cc0000', '#cc0000', '#f1c232', '#cc0000', '#6aa84f', '#cc0000', '#0b5394', '#cc0000', '#674ea7', '#cc0000', '#f1c232', '#cc0000', '#6aa84f', '#cc0000', '#0b5394', '#cc0000'];
  const HR = 1.2, s3 = Math.sqrt(3) / 2, DX = 0.95;
  const lowShape = new THREE.Shape(); lowShape.moveTo(HR, 0); lowShape.lineTo(HR / 2, -s3 * HR); lowShape.lineTo(-HR / 2, -s3 * HR); lowShape.lineTo(-HR, 0); lowShape.closePath();
  const upShape = new THREE.Shape(); upShape.moveTo(HR * 0.96, 0); upShape.lineTo(HR / 2 * 0.96, s3 * HR * 0.96); upShape.lineTo(-HR / 2 * 0.96, s3 * HR * 0.96); upShape.lineTo(-HR * 0.96, 0); upShape.closePath();
  const ext = (sh, d) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); g.rotateY(Math.PI / 2); return g; }; // 단면(z,y) → x 로 밀기
  const lowG = ext(lowShape, DX * 2), glassG = ext(upShape, DX * 2 - 0.08);
  const roofG = new THREE.BoxGeometry(DX * 2 + 0.16, 0.14, HR + 0.2), seatG = new THREE.BoxGeometry(DX * 2 - 0.3, 0.1, 0.42);
  const beam = (g, a, b, mm) => rod(g, a, b, 0.05, mm, 6);
  const gond = [], seats = [];
  for (let i = 0; i < N; i++) {
    const g = new THREE.Group(); g.name = 'live-gondola'; scene.add(g);
    const cm = M(cols[i], { rough: 0.38, metal: 0.15 });
    g.add(mk(lowG, cm));
    g.add(new THREE.Mesh(glassG, m.glass));
    const rf = mk(roofG, cm); rf.position.y = s3 * HR + 0.07; g.add(rf);
    for (const sx of [-DX, DX]) { beam(g, V(sx, 0, HR), V(sx, s3 * HR, HR / 2), cm); beam(g, V(sx, 0, -HR), V(sx, s3 * HR, -HR / 2), cm); beam(g, V(sx, 0, HR), V(sx, 0, -HR), cm); }
    for (const sz of [HR / 2, -HR / 2]) beam(g, V(-DX, s3 * HR, sz), V(DX, s3 * HR, sz), cm);
    rod(g, V(0, s3 * HR + 0.14, 0), V(0, 1.55, 0), 0.07, m.steel, 8); // 매다는 막대
    g.add(put(mk(new THREE.TorusGeometry(0.16, 0.05, 6, 14), m.steel), { position: V(0, 1.6, 0), rotation: new THREE.Euler(0, Math.PI / 2, 0) }));
    g.add(put(mk(new THREE.BoxGeometry(DX * 2 - 0.1, 0.06, HR * 0.95), M('#3a3a3a')), { position: V(0, -s3 * HR + 0.06, 0) })); // 바닥
    for (const sz of [-1, 1]) { const st = mk(seatG, m.white); st.position.set(0, -s3 * HR + 0.5, sz * 0.62); g.add(st); }
    // 자리 둘: 서로 마주 봄
    seats.push(seatAnchor(g, 0, -s3 * HR + 0.55, 0.62, Math.PI), seatAnchor(g, 0, -s3 * HR + 0.55, -0.62, 0));
    gond.push(g);
  }
  const ang = (now) => ((now / 1000) / REV) * TAU;
  const gAng = (i, now) => (i / N) * TAU - ang(now); // 0 = 바닥(바퀴 rotation.x 와 같은 쪽으로 돈다)
  const nearBottom = (i, now) => { const a = ((gAng(i, now) % TAU) + TAU) % TAU; return Math.min(a, TAU - a) < 0.17; };
  return {
    id: 'fw', name: '대관람차', seats, center: { x: cx, z: cz },
    pose(now) {
      const a = ang(now); wheel.rotation.x = a;
      for (let i = 0; i < N; i++) { const b = gAng(i, now); gond[i].position.set(cx, HY - Math.cos(b) * R - 1.62, cz + Math.sin(b) * R); gond[i].rotation.x = Math.sin(now / 1000 * 0.8 + i) * 0.02; }
    },
    update() { lights.material.opacity = 0.25 + 0.75 * NOW.lamp; },
    board(now, taken) {
      for (let i = 0; i < N; i++) if (nearBottom(i, now)) { for (const j of [0, 1]) if (!taken(i * 2 + j)) return i * 2 + j; }
      return { msg: '곤돌라가 내려오면 타요' };
    },
    canLeave(i, now, at) { return nearBottom(i >> 1, now) || now - at < 4000; },
    done(i, now, at) { return now - at > REV * 1000 * 0.93 && nearBottom(i >> 1, now); },
    exit() { return { x: cx - 6.4, z: cz + (Math.random() - 0.5) * 3, ry: -Math.PI / 2 }; },
    arms: () => null,
  };
}

// ──────────────── 자이로드롭 ────────────────
// 빨간 탑(50m), 흰 링에 바깥을 보는 좌석 12. 60초: 탑승 15 → 천천히 돌며 상승 25 → 꼭대기 3 → 자유낙하 2 → 자석 브레이크 → 내림.
export function dropTower(add, scene, cx, cz) {
  const m = mats(), H = 50, TOP = 44, T = 60, B = 15;
  const t = new THREE.Group(); t.position.set(cx, 0, cz); add(t);
  t.add(put(mk(new THREE.CylinderGeometry(5.2, 5.6, 0.5, 40), m.conc), { position: V(0, 0.25, 0) }));
  const stripe = tex(64, 512, (x, w, h) => { x.fillStyle = '#cc0000'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, y, w, 3); } x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(w * 0.15, 0, w * 0.1, h); }, [6, 6]);
  t.add(put(mk(new THREE.CylinderGeometry(1.25, 1.45, H, 24), M('#fff', { map: stripe, rough: 0.4, metal: 0.2 })), { position: V(0, H / 2, 0) }));
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4; t.add(put(mk(new THREE.BoxGeometry(0.22, H - 2, 0.22), m.steel), { position: V(Math.sin(a) * 1.35, H / 2, Math.cos(a) * 1.35) })); }
  // 꼭대기: 넓은 캡 + 띠 글자 + 항공등
  t.add(put(mk(new THREE.CylinderGeometry(2.4, 2.0, 2.2, 24), m.red), { position: V(0, H + 1.1, 0) }));
  const band = fontTex(1024, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#cc0000'; x.font = '700 92px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GYRO DROP   ·   GYRO DROP', w / 2, h / 2 + 4); });
  t.add(put(new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.42, 0.9, 32, 1, true), new THREE.MeshStandardMaterial({ map: band, roughness: 0.5 })), { position: V(0, H + 1.1, 0) }));
  t.add(put(mk(new THREE.ConeGeometry(1.2, 1.6, 16), m.white), { position: V(0, H + 3, 0) }));
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false })); beacon.position.set(cx, H + 3.9, cz); beacon.name = 'live-beacon'; scene.add(beacon);
  const beaconGlow = bulbs([V(cx, H + 3.9, cz)], 3, '#ff3030'); scene.add(beaconGlow);
  // 아래 원형 탑승장 + 난간
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; if (Math.abs(Math.sin(a / 2 + Math.PI / 4)) < 0.12) continue; t.add(put(mk(new THREE.CylinderGeometry(0.04, 0.04, 1, 6), m.gold), { position: V(Math.sin(a) * 5.0, 1.0, Math.cos(a) * 5.0) })); }
  // 링 차
  const ring = new THREE.Group(); ring.name = 'live-drop'; ring.position.set(cx, 1, cz); scene.add(ring);
  const shell = mk(new THREE.CylinderGeometry(2.25, 2.25, 1.0, 36, 1, true), M('#f4f2ec', { rough: 0.35, side: THREE.DoubleSide })); shell.position.y = 0.3; ring.add(shell);
  ring.add(put(mk(new THREE.RingGeometry(1.55, 2.27, 36), M('#f4f2ec', { rough: 0.35, side: THREE.DoubleSide })), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0), position: V(0, 0.8, 0) }));
  ring.add(put(mk(new THREE.RingGeometry(1.55, 2.27, 36), M('#d8d4c8', { side: THREE.DoubleSide })), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, -0.2, 0) }));
  ring.add(put(mk(new THREE.TorusGeometry(2.3, 0.08, 8, 48), m.red), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, 0.8, 0) }));
  ring.add(put(mk(new THREE.TorusGeometry(2.3, 0.08, 8, 48), m.red), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, -0.2, 0) }));
  const seats = [];
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU, sg = new THREE.Group(); sg.position.set(Math.sin(a) * 2.6, 0.15, Math.cos(a) * 2.6); sg.rotation.y = a; ring.add(sg);
    rideSeat(sg, m, { bar: true, foot: true, back: 0.85 });
    seats.push(seatAnchor(sg, 0, 0, 0.02, 0));
  }
  const rl = []; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; rl.push(V(Math.sin(a) * 2.35, 0.82, Math.cos(a) * 2.35)); }
  const lights = bulbs(rl, 0.45, '#ffffff'); ring.add(lights);
  // 높이·회전(초)
  const g = 9.8, FALL = 2.0, VF = g * FALL, Y1 = TOP - 0.5 * g * FALL * FALL, BR = VF * VF / (2 * (Y1 - 1)), TB = VF / BR;
  const T0 = B, T1 = B + 25, T2 = T1 + 3, T3 = T2 + FALL, T4 = T3 + TB;
  const state = (now) => {
    const c = (now / 1000) % T;
    if (c < T0) return { y: 1, r: 0, c };
    if (c < T1) { const u = (c - T0) / (T1 - T0); return { y: 1 + (TOP - 1) * sm(0, 1, u), r: u * TAU, c }; }
    if (c < T2) return { y: TOP, r: TAU, c };
    if (c < T3) { const u = c - T2; return { y: TOP - 0.5 * g * u * u, r: TAU, c, fall: true }; }
    if (c < T4) { const u = c - T3; return { y: Y1 - (VF * u - 0.5 * BR * u * u), r: TAU, c }; }
    return { y: 1, r: TAU, c };
  };
  let lastC = 0;
  return {
    id: 'dt', name: '자이로드롭', seats, center: { x: cx, z: cz }, T, B,
    pose(now) { const s = state(now); ring.position.y = s.y; ring.rotation.y = s.r * 0.5; },
    update(now, dt, cam, snd) {
      const s = state(now); lights.material.opacity = 0.3 + 0.7 * NOW.lamp;
      beacon.material.color.setRGB((Math.sin(now / 300) > 0 ? 1 : 0.35), 0.1, 0.1); beaconGlow.material.opacity = (Math.sin(now / 300) > 0 ? 0.9 : 0.2) * (0.3 + 0.7 * NOW.lamp);
      const near = Math.hypot(cam.x - cx, cam.z - cz) < 70;
      if (near && snd) { if (lastC < T2 && s.c >= T2) snd.whoosh?.(cx, TOP, cz, true); if (lastC < T3 && s.c >= T3) snd.koThump?.(cx, 5, cz); }
      lastC = s.c;
    },
    board(now, taken, px, pz) {
      if ((now / 1000) % T > B - 2) return { msg: '운행 중이에요. 다음 차례에 타요' };
      let best = null, bd = 1e9; const p = new THREE.Vector3();
      seats.forEach((st, i) => { if (taken(i)) return; st.getWorldPosition(p); const d = Math.hypot(p.x - px, p.z - pz); if (d < bd) { bd = d; best = i; } });
      return best ?? { msg: '자리가 다 찼어요' };
    },
    canLeave(i, now) { return (now / 1000) % T < B - 1; },
    done(i, now, at) { return Math.floor(now / 1000 / T) !== Math.floor(at / 1000 / T) && (now / 1000) % T > 1; },
    exit(i) { const p = new THREE.Vector3(); seats[i].getWorldPosition(p); const a = Math.atan2(p.x - cx, p.z - cz); return { x: cx + Math.sin(a) * 4.2, z: cz + Math.cos(a) * 4.2, ry: a }; },
    arms(i, now) { const s = state(now); return s.fall || (s.c > T2 - 1 && s.c < T4) ? 'rideUp' : 'ride'; },
  };
}

// ──────────────── 공통: 곡선 위 속도 표(롤러코스터·후룹라이드) ────────────────
// pts: 곡선 위 등간격 점들(닫힌 고리), segs: [{ a, b, v }] = 그 구간은 일정 속도(리프트·역), 나머지는 에너지(높이)로.
// 돌려줌: { L, ds, t[] (각 점에 도착하는 시각, 0 은 첫 점), total }
export function speedTable(pts, ds, fixed, { vMin = 3, fric = 0.012, brake = null } = {}) {
  const n = pts.length, v = new Float32Array(n);
  let E = 0; // 기준: 고정 구간이 끝나는 점의 속도·높이
  let cur = fixed(0) ?? 3, h0 = pts[0].y;
  for (let i = 0; i < n; i++) {
    const f = fixed(i);
    if (f != null) { cur = f; h0 = pts[i].y; E = 0; v[i] = f; continue; }
    E += fric * ds; // 마찰로 잃는 높이
    const v2 = cur * cur + 2 * 9.8 * (h0 - pts[i].y - E);
    v[i] = Math.max(vMin, Math.sqrt(Math.max(0, v2)));
    if (brake) { const b = brake(i, v[i]); if (b != null) { v[i] = b; } }
  }
  const t = new Float32Array(n + 1); for (let i = 0; i < n; i++) t[i + 1] = t[i] + ds / Math.max(0.3, (v[i] + v[(i + 1) % n]) / 2);
  return { v, t, total: t[n] };
}
// 시각 → 곡선 위치(점 번호 실수)
export function posAt(tab, sec) {
  const t = tab.t, n = t.length - 1; sec = ((sec % tab.total) + tab.total) % tab.total;
  let lo = 0, hi = n; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid] <= sec) lo = mid; else hi = mid; }
  return lo + (sec - t[lo]) / Math.max(1e-6, t[lo + 1] - t[lo]);
}
