// 사람: Village 마을 사람(js/v/folk.js — 큰 흰 머리·점 눈·사다리꼴 몸·어깨에서 도는 팔·타원 발)을 키 1.8m 로.
// 사람마다 uid 로 정해지는 옷 색·머리 모양. 말하면 머리가 커졌다 작아진다(level 0..1). 머리 위 이름표는 DOM.
// 포즈: 걷기·점프·앉기·Hit(오른손 내지르기), 농구 shoot/dribble, 배드민턴 swing, 복싱 guard/hook.
import * as THREE from 'three';
import { makeFolk } from './v/folk.js';
import { mat } from './v/kit.js';
import { Q } from './quality.js';
import { blobMesh, simplify, EMPTY_GEO } from './gfx.js';
import { makeCan } from './cat.js';
import { BB, SEAT_Y, RIDER_Z, PASS_Y, PASS_Z } from './bikes.js';
import { dress, defaultLook, decode, normLook, encode } from './look.js';
import { fistGeo, ORIENT, gestureOf } from './fist.js';

const S = 2.0; // Folk 는 키 0.9
const DANCE_K = new Set(['dumchit', 'robot', 'shuffle', 'floss', 'disco', 'wave', 'hiproll']);
const tearGeo = new THREE.SphereGeometry(0.022, 8, 6), tearMat = new THREE.MeshStandardMaterial({ color: '#7fc4ff', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 });
// 찜질방(spa.js): 땀방울·거품·얼음 껍데기
const sweatMat = new THREE.MeshStandardMaterial({ color: '#e8f6ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 });
const foamGeo = new THREE.IcosahedronGeometry(1, 1), foamMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, emissive: '#e8f0f6', emissiveIntensity: 0.25 });
const iceMat = new THREE.MeshStandardMaterial({ color: '#bfe6ff', roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.55, depthWrite: false, flatShading: true, emissive: '#6fb4e0', emissiveIntensity: 0.18 });
const HEAT_C = new THREE.Color('#ff4636'), COLD_C = new THREE.Color('#8cc6ff');
const TORSO = ['#4a7fc1', '#e87373', '#6aa84f', '#f2c94c', '#8e6cc9', '#e69138', '#3c9d9b', '#d65c8f', '#5b6770', '#ffffff'];
const HAIR = ['none', 'side', 'bob', 'curly', 'beret', 'bandana', 'none', 'side'];
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const lookOf = (seed) => { const h = hash(seed); return { torso: TORSO[h % TORSO.length], hair: HAIR[(h >> 8) % HAIR.length], glasses: ((h >> 16) & 7) === 0 }; };

// 쏘인 부위(머리·손·몸 local). eyelid 는 눈 위가 부어 눈이 가늘어진다
const SWELL = {
  cheek: { p: [0.115, -0.06, 0.14], r: 0.062, s: [1, 0.9, 0.75] },
  eyelid: { p: [0.075, 0.055, 0.175], r: 0.055, s: [1.2, 0.8, 0.7] },
  lips: { p: [0, -0.095, 0.19], r: 0.045, s: [1.7, 0.75, 0.8] },
  forehead: { p: [0.05, 0.15, 0.15], r: 0.065, s: [1, 1, 0.9] },
  hand: { p: [0, 0.01, 0.02], r: 0.07, s: [1.1, 1, 1.1] },
  body: { p: [0.07, 0.36, 0.13], r: 0.08, s: [1, 1, 0.8] },
};
const swellGeo = new THREE.SphereGeometry(1, 18, 14);
const swellMat = new THREE.MeshStandardMaterial({ color: '#ef6a5c', emissive: '#8a1508', emissiveIntensity: 0.25, roughness: 0.45 });
export const SWELL_PARTS = Object.keys(SWELL);
// look: 꾸미기(look.js, 객체나 10자리 문자열(옛 7·9자리도)). 없으면 seed 로 정해지는 기본 모양
const toLook = (l, seed) => (typeof l === 'string' ? decode(l) : l ? normLook(l) : null) || defaultLook(seed);
// 멀리 있는 사람은 촘촘한 옷·머리 메시를 줄인 것으로 바꿔 그린다(main.js 가 매 프레임 avatarLOD). 줄인 메시는 원본마다 캐시
const AVS = new Set(), LOD_FAR = Q.touch ? 10 : 13, LOD_TRI = 1500;
const lodTmp = new THREE.Vector3(), lodTmp2 = new THREE.Vector3();
let lodAt = 0;
export function avatarLOD(scene, cam, now = performance.now()) {
  if (now - lodAt < 250) return; lodAt = now;
  let budget = 2; // 한 번에 새로 줄이는 메시 수(끊김 방지)
  for (const g of AVS) {
    let top = g; while (top.parent) top = top.parent; if (top !== scene) continue;
    const far = g.getWorldPosition(lodTmp).distanceTo(cam.getWorldPosition(lodTmp2)) > LOD_FAR;
    g.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const u = o.userData; let hi = u.lodHi;
      if (!hi || (o.geometry !== hi && o.geometry !== u.lodLo)) { // 처음이거나 옷이 바뀜
        const geo = o.geometry, n = geo.index ? geo.index.count / 3 : (geo.attributes.position?.count || 0) / 3;
        if (n < LOD_TRI) { u.lodHi = null; return; }
        hi = u.lodHi = geo; u.lodLo = null;
      }
      if (far) {
        if (!u.lodLo) { if (budget <= 0) return; budget--; if (!hi.boundingSphere) hi.computeBoundingSphere(); u.lodLo = simplify(hi, Math.max(0.004, hi.boundingSphere.radius * 0.05)); }
        if (o.geometry !== u.lodLo) o.geometry = u.lodLo;
      } else if (o.geometry !== hi) o.geometry = hi;
    });
  }
}

const _hA = new THREE.Vector3(), _hB = new THREE.Vector3();
let pageTexC = null;
// 펼친 책: 두 쪽(글줄 무늬) + 단단한 표지, 가운데가 살짝 접힌 V. 읽는 사람 쪽(-z)으로 기울임
function makeOpenBook() {
  if (!pageTexC) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 176; const x = c.getContext('2d');
    x.fillStyle = '#f6eedb'; x.fillRect(0, 0, 128, 176); x.fillStyle = 'rgba(60,50,40,.55)';
    for (let i = 0; i < 17; i++) { const w = i === 16 ? 50 : 96 - (i * 37 % 13); x.fillRect(16, 18 + i * 8.6, w, 2.4); }
    pageTexC = new THREE.CanvasTexture(c); pageTexC.colorSpace = THREE.SRGBColorSpace;
  }
  const b = new THREE.Group(), tilt = new THREE.Group(); b.add(tilt); tilt.rotation.x = -1.15; // 거의 세워서 읽는 사람 얼굴 쪽으로
  const cover = new THREE.MeshStandardMaterial({ color: '#1f4d3a', roughness: 0.55 }), edge = new THREE.MeshStandardMaterial({ color: '#efe5cc', roughness: 0.9 });
  const page = new THREE.MeshStandardMaterial({ map: pageTexC, roughness: 0.9 });
  const PW = 0.23, PH = 0.32;
  for (const sd of [-1, 1]) {
    const half = new THREE.Group(); half.rotation.z = -sd * 0.26; tilt.add(half);
    const cv = new THREE.Mesh(new THREE.BoxGeometry(PW + 0.012, 0.008, PH + 0.014), cover); cv.position.set(sd * (PW / 2 + 0.004), -0.012, 0); half.add(cv);
    const pg = new THREE.Mesh(new THREE.BoxGeometry(PW, 0.018, PH), [edge, edge, page, edge, edge, edge]); pg.position.set(sd * (PW / 2 + 0.002), 0.002, 0); half.add(pg);
  }
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, PH + 0.014, 8), cover); sp.rotation.x = Math.PI / 2; sp.position.y = -0.014; tilt.add(sp);
  b.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return b;
}

export function makeAvatar({ name = '', handle = '', seed = '', look: look0 = null } = {}) {
  let look = toLook(look0, seed || handle || name);
  const f = makeFolk({ torso: '#FFFFFF', hair: 'none', glasses: false });
  const g = new THREE.Group();
  const root = f.root; root.scale.setScalar(S); g.add(root); AVS.add(g);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const head = f.head, body = f.body;
  const skull = head.children.find((o) => o.isMesh && o.geometry.parameters?.radius === 0.21);
  const blobM = Q.shadow ? null : blobMesh(0.42); if (blobM) g.add(blobM); // 하: 실그림자 대신 발밑 원판
  const handL = f.armL.children[0], handR = f.armR.children[0];
  // 머리를 몸통에 겹치게 내리고(떨어져 보이지 않게), 손은 몸통 가까이·조금 앞으로
  head.position.y = 0.62;
  const head0 = head.position.y;
  for (const [arm, sd] of [[f.armL, -1], [f.armR, 1]]) { arm.position.x = sd * 0.11; arm.children[0].position.set(sd * 0.035, -0.15, 0.07); }
  let undress = dress(f, look), lookKey = encode(look);
  const eyes = head.children.filter((o) => o.isMesh && o.geometry.type === 'SphereGeometry' && Math.abs(o.geometry.parameters.radius - 0.038) < 1e-4);
  const blink = { next: 1 + Math.random() * 4, t: 0 };
  let can = null, feedT = 0; // 참치캔(먹이 줄 때만 손에)
  let openBk = null; // 펼친 책(읽기 포즈 'read' 동안만)
  // 이모트(emote.js): 손가락 하나(뻐큐·따봉 엄지, 손 local 에서 매 프레임 방향을 맞춤)와 눈썹(표정 동안만), 칠판 분필
  const black = mat('#111111', { flat: false, rough: 0.5 });
  // 손가락 이모트 동안 손 공 대신 보이는 진짜 손(fist.js). 손 공과 같은 재질(젖음·반투명이 같이)
  const fist = new THREE.Mesh(EMPTY_GEO, handR.material); fist.visible = false; fist.castShadow = true; f.armR.add(fist);
  const browBar = [-1, 1].map((sd) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.017, 0.02), black); m.position.set(sd * 0.075, 0.088, 0.178); m.visible = false; head.add(m); m.userData.sd = sd; return m; });
  const browArc = [-1, 1].map((sd) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 14, Math.PI), black); m.position.set(sd * 0.075, 0.075, 0.18); m.rotation.x = -0.35; m.visible = false; head.add(m); return m; });
  let chalk = null;
  const tears = [], tearPool = [], tv = new THREE.Vector3();
  const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
  // 젖음 표현을 위해 재질은 사람마다 따로(색·거칠기를 바꿔도 남에게 번지지 않게)
  // 몸(Folk)과 옷(look.js)만. 옷을 갈아입으면 다시 모은다
  const wetMats = [];
  root.traverse((o) => { if (o.isMesh) o.userData.skin = !o.userData.outfit; });
  let wetShown = -1, redShown = 0, stars = null, ice = null, foam = null, foamShown = false;
  const regMats = () => {
    wetMats.length = 0;
    root.traverse((o) => {
      if (!o.isMesh || !o.material || !o.material.color || !(o.userData.skin || o.userData.outfit)) return;
      if (!o.userData.wm) { if (o.userData.skin) o.material = o.material.clone(); o.userData.wm = { m: o.material, c: o.material.color.clone(), r: o.material.roughness ?? 0.8, skin: !!o.userData.skin, face: o === skull }; }
      wetMats.push(o.userData.wm);
    });
    wetShown = -1; redShown = -1;
  };
  regMats();
  function setLook(l) {
    const L = toLook(l, seed || handle || name), k = encode(L);
    if (k === lookKey) return; lookKey = k; undress(); undress = dress(f, L); look = L; api.look = L; regMats();
  }

  const label = document.createElement('div');
  label.className = 'tag';
  label.innerHTML = '<b></b>';
  const setName = (n) => { label.firstChild.textContent = n || ''; };
  setName(name);

  // 농구티: 몸통보다 살짝 큰 원통, 등(u=0.5)에 이름과 번호
  let jersey = null, jerseyKey = '';
  function setJersey(color, nm) {
    const key = color ? color + '|' + nm : '';
    if (key === jerseyKey) return; jerseyKey = key;
    if (jersey) { jersey.geometry.dispose(); jersey.material.map?.dispose(); jersey.material.dispose(); body.remove(jersey); jersey = null; }
    if (!color) return;
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const t = String(nm || '').toUpperCase().slice(0, 12);
    x.font = `800 ${t.length > 8 ? 30 : 40}px Inter, "Asta Sans", system-ui, sans-serif`; x.fillText(t, 256, 86);
    x.font = '800 74px Inter, system-ui, sans-serif'; x.fillText('1', 256, 165);
    x.fillStyle = color === '#cc0000' ? '#f1c232' : 'rgba(255,255,255,.95)';
    x.beginPath(); x.arc(0, 18, 40, 0, Math.PI * 2); x.arc(512, 18, 40, 0, Math.PI * 2); x.fill(); // 목 둘레(앞)
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    jersey = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.168, 0.3, 32, 1, true), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }));
    jersey.position.y = 0.28; jersey.castShadow = true; body.add(jersey);
  }
  // 복싱 글러브 / 배드민턴 라켓
  let gear = [], gearKey = '';
  function setGear(kind, color) {
    const key = kind ? kind + '|' + color : '';
    if (key === gearKey) return; gearKey = key; api.gearKind = kind || null; api.gearColor = color || null;
    for (const o of gear) o.parent.remove(o); gear = [];
    if (kind === 'gloves') {
      for (const h of [handL, handR]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), mat(color, { flat: false, rough: 0.35 })); m.scale.set(1, 0.95, 1.25); m.castShadow = true; h.add(m); gear.push(m); }
    } else if (kind === 'racket') {
      const r = new THREE.Group(); r.position.set(0, -0.02, 0.02);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 6), mat('#333333', { flat: false })); shaft.position.y = 0.16; r.add(shaft);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 24), mat(color, { flat: false, rough: 0.4 })); hoop.position.y = 0.36; r.add(hoop);
      const str = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide })); str.position.y = 0.36; r.add(str);
      r.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      handR.add(r); gear.push(r);
    } else if (kind === 'putter') { // 미니골프 퍼터: 손에서 아래로 긴 막대 + 헤드(색 = 내 공 색 띠)
      const r = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.72, 6), mat('#9aa3ad', { flat: false, rough: 0.3 })); shaft.position.y = -0.36; r.add(shaft);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), mat('#222222', { flat: false })); grip.position.y = -0.04; r.add(grip);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 0.04), mat('#c9ced4', { flat: false, rough: 0.25 })); head.position.set(0.03, -0.73, 0); r.add(head);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.037, 0.042), mat(color, { flat: false })); band.position.set(0.0, -0.73, 0); r.add(band);
      r.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      handR.add(r); gear.push(r);
    }
  }

  const swells = [];
  const A = { shakeSeen: null, shakeT: 0, phase: 0, moveK: 0, sitK: 0, lvl: 0, drib: 0, upK: 0, hand: 1, swingT: 0, swingSeen: 0, guardK: 0, hookK: 0, t: 0 };
  const api = {
    flinch: 0,
    dribOff: 0, cross: -1, // 농구: 드리블 위상 보정, 크로스오버 중 손 높이(0..1, 아니면 -1)
    // 복싱에서 맞음: zone 'head'|'body', side 맞은 쪽(-1|1)
    hurt(zone, side, power = 0.5) { A.hurtT = 0.35; A.hurtZ = zone; A.hurtS = side || 0; A.hurtP = 0.6 + power * 1.4; },
    // 벌에 쏘임: 부위가 0.4초 동안 빨갛게 부어오르고 20초 뒤 4초에 걸쳐 가라앉는다
    swell(part, side = 1) {
      const P = SWELL[part]; if (!P) return;
      const m = new THREE.Mesh(swellGeo, swellMat); m.castShadow = false;
      const [x, y, z] = P.p; m.position.set(x * side, y, z); m.userData = { r: P.r, sc: P.s || [1, 1, 1], t: 0, eye: part === 'eyelid' ? eyes.find((e) => Math.sign(e.position.x) === Math.sign(x * side)) : null };
      (part === 'hand' ? handR : part === 'body' ? body : head).add(m); swells.push(m);
      A.hurtT = 0.35; A.hurtZ = part === 'hand' || part === 'body' ? 'body' : 'head'; A.hurtS = side;
    },
    get reading() { return !!(openBk && openBk.visible); },
    get swollenHand() { return swells.some((m) => m.parent === handR); },
    g, root, head, label, setName, setJersey, setGear, setLook, handL, handR, look, folk: f,
    blob: new THREE.Object3D(),
    get drib() { return A.drib; },
    // st: {moving, sit, y, hit(0..1), level, pose, hand, swing(카운터)}
    update(dt, st) {
      A.t += dt;
      if (blobM) blobM.position.y = 0.025 - (st.y || 0);
      for (let i = swells.length - 1; i >= 0; i--) {
        const m = swells[i], u = m.userData; u.t += dt;
        const k = u.t < 0.4 ? Math.sin((u.t / 0.4) * Math.PI / 2) * (1 + 0.15 * Math.sin(u.t * 20)) : u.t < 20 ? 1 + Math.sin(u.t * 1.3) * 0.03 : Math.max(0, 1 - (u.t - 20) / 4);
        m.scale.set(u.r * u.sc[0] * k, u.r * u.sc[1] * k, u.r * u.sc[2] * k);
        if (u.eye) u.eye.scale.y = (1 - 0.7 * Math.min(1, k));
        if (u.t > 24) { if (u.eye) u.eye.scale.y = 1; m.parent.remove(m); swells.splice(i, 1); }
      }
      A.moveK += ((st.moving ? 1 : 0) - A.moveK) * Math.min(1, dt * 10);
      A.sitK += ((st.sit ? 1 : 0) - A.sitK) * Math.min(1, dt * 8);
      A.phase += dt * 11 * A.moveK;
      A.lvl += ((st.level || 0) - A.lvl) * Math.min(1, dt * 18);
      const s = Math.sin(A.phase) * A.moveK, air = st.y > 0.02, sit = A.sitK;
      // 발·몸
      f.footL.position.set(-0.09, 0.035 + Math.max(0, -s) * 0.04, 0.03 + s * 0.09 + sit * 0.12);
      f.footR.position.set(0.09, 0.035 + Math.max(0, s) * 0.04, 0.03 - s * 0.09 + sit * 0.12);
      root.position.y = sit * 0.33; root.position.z = 0; root.position.x = 0; // z 는 수영 포즈가 매 프레임 다시 정한다(안 되돌리면 몸이 미끄러져 사라짐)
      // 앉으면 발을 몸 앞 아래에 붙여 세우고(발끝이 위), 좌우를 번갈아 페달 밟듯 천천히 올렸다 내렸다(여유 있게 까딱)
      const sf = st.pose === 'bike' || st.pose === 'bike2' ? 0 : sit;
      f.footL.rotation.x = 0; A.ftRx = 0;
      if (sf > 0.01) {
        const w = A.t * 2.4;
        [[f.footL, 0], [f.footR, Math.PI]].forEach(([ft, ph], i) => {
          const b = Math.sin(w + ph), up = Math.max(0, b);
          ft.position.y += (0.045 + up * 0.035 - b * 0.006 - ft.position.y) * sf;
          ft.position.z += (0.17 + up * 0.02 - ft.position.z) * sf;
          ft.position.x *= 1 - 0.15 * sf;
          const rx = (-1.2 - up * 0.3 + Math.max(0, -b) * 0.12) * sf;
          if (i === 0) ft.rotation.x = rx; else A.ftRx = rx;
        });
      }
      body.position.y = air ? 0 : Math.abs(Math.cos(A.phase)) * 0.045 * A.moveK + (1 - A.moveK) * Math.sin(A.t * 2.2) * 0.006;
      body.rotation.z = Math.sin(A.phase) * 0.05 * A.moveK;
      if (api.flinch > 0) api.flinch = Math.max(0, api.flinch - dt);
      body.rotation.x = -Math.sin(Math.min(1, api.flinch / 0.3) * Math.PI) * 0.25;
      // 팔: 걸을 때 흔들고, 점프하면 살짝 든다
      let twist = 0;
      let lx = s * 0.6 - (air ? 0.5 : 0) - sit * 0.5, rx = -s * 0.6 - (air ? 0.5 : 0) - sit * 0.5, lz = 0, rz = 0;
      const hit = st.hit > 0 ? Math.sin(Math.min(1, st.hit) * Math.PI) : 0;
      rx -= hit * 1.5; rz += hit * 0.3;
      // 포즈
      A.upK += ((st.pose === 'shoot' ? 1 : 0) - A.upK) * Math.min(1, dt * 14);
      A.guardK += ((st.pose === 'guard' || st.pose === 'fight' ? 1 : 0) - A.guardK) * Math.min(1, dt * 14);
      A.hookK += ((st.pose === 'hook' ? 1 : 0) - A.hookK) * Math.min(1, dt * 16);
      if (st.pose === 'dribble') {
        A.drib += dt * (A.moveK > 0.3 ? 3.4 : 2.6);
        A.hand += ((st.hand || 1) - A.hand) * Math.min(1, dt * 12);
        const b = api.cross >= 0 ? api.cross : Math.abs(Math.cos(Math.PI * (A.drib + api.dribOff)));
        if (A.hand > 0) { rx = -0.55 + b * 0.35; rz = 0.25; } else { lx = -0.55 + b * 0.35; lz = -0.25; }
      }
      if (A.upK > 0.01) { const u = A.upK; lx += (-2.7 - lx) * u; rx += (-2.7 - rx) * u; lz += (0.25 - lz) * u; rz += (-0.25 - rz) * u; }
      if (A.guardK > 0.01) { const u = A.guardK * (st.pose === 'guard' ? 1 : 0.6); lx += (-1.9 - lx) * u; rx += (-1.9 - rx) * u; lz += (0.55 - lz) * u; rz += (-0.55 - rz) * u; }
      if (A.hookK > 0.01) { const u = A.hookK; lx += (-1.5 - lx) * u; lz += (-1.1 - lz) * u; }
      if (st.pose === 'racket') { rx = Math.min(rx, -0.9); rz = 0.4; }
      if (st.pose === 'racketUp') { rx = -2.75; rz = 0.55; lx = -1.2; lz = -0.2; } // 차징: 라켓을 뒤로 젖힌다
      // 배드민턴 스윙(카운터가 바뀌면 0.32초)
      if (st.swing && st.swing !== A.swingSeen) { A.swingSeen = st.swing; A.swingT = 0.32; }
      if (A.swingT > 0) { A.swingT -= dt; const u = 1 - A.swingT / 0.32; rx = -2.9 + u * 2.4; rz = 0.3 - u * 0.6; }
      // 참치캔 주기: 두 손을 앞으로, 캔 뚜껑을 딴다
      if (st.pose === 'feed') {
        feedT += dt;
        if (!can) { can = makeCan(); can.scale.setScalar(0.5); can.rotation.x = 0.4; can.position.set(-0.03, -0.035, 0.03); handR.add(can); }
        can.visible = feedT < 0.75;
        can.userData.lid.rotation.x = -Math.min(1, Math.max(0, (feedT - 0.15) / 0.35)) * 2.2;
        const down = Math.min(1, Math.max(0, (feedT - 0.55) / 0.2));
        rx = -1.15 + down * 0.5; rz = 0.15; lx = -1.0 + down * 0.4; lz = -0.25;
        body.rotation.x = -down * 0.25;
      } else { feedT = 0; if (can) can.visible = false; }
      // 책상 게임: 카드 내기·알 두기 — 오른팔을 책상 쪽으로 뻗는다
      if (st.pose === 'deal') { rx = -1.3; rz = 0.1; }
      if (st.pose === 'ride') { rx = -1.05; lx = -1.05; rz = 0.25; lz = -0.25; } // 놀이기구: 안전바를 잡음
      if (st.pose === 'rideUp') { rx = -2.95; lx = -2.95; rz = 0.45; lz = -0.45; } // 놀이기구: 두 팔 번쩍
      // 카페 트레이 들기: 두 손을 앞으로(쟁반 양쪽)
      if (st.pose === 'tray') { rx = -1.25; lx = -1.25; rz = 0.18; lz = -0.18; }
      // 미니골프 퍼팅: 두 손을 모아 아래 앞으로, 스윙 카운터가 바뀌면 뒤로 뺐다가 앞으로 민다
      if (st.pose === 'putt') {
        let off = 0; if (A.swingT > 0) { const u = 1 - A.swingT / 0.32; off = u < 0.45 ? (u / 0.45) * 0.45 : 0.45 - ((u - 0.45) / 0.55) * 0.8; }
        rx = -0.42 + off; rz = -0.32; lx = -0.42 + off; lz = 0.32;
        body.rotation.x = 0.22;
      }
      // 과일 먹기: 오른손을 입으로 가져가 세 번 베어 문다
      if (st.pose === 'eat') { A.eatT = (A.eatT || 0) + dt; const b = Math.max(0, Math.sin(A.eatT * Math.PI * 2 / 0.5)); rx = -2.5 + b * 0.25; rz = -0.55; }
      else A.eatT = 0;
      // 음식을 든 채 다음 한 입을 기다림(카페·레스토랑): 오른손을 가슴 앞으로
      if (st.pose === 'hold') { rx = -1.55; rz = -0.42; }
      // 요리사: 냄비 젓기(오른손이 둥글게)·도마 썰기(오른손 위아래)
      if (st.pose === 'cook') { A.ck = (A.ck || 0) + dt; rx = -1.15 + Math.sin(A.ck * 5) * 0.16; rz = -0.3 + Math.cos(A.ck * 5) * 0.16; lx = -0.85; lz = 0.2; }
      if (st.pose === 'chop') { A.ck = (A.ck || 0) + dt; rx = -0.95 - Math.max(0, Math.sin(A.ck * 13)) * 0.4; rz = -0.15; lx = -0.95; lz = 0.25; }
      // 복싱(Games 원작 동작을 단순한 팔로): 기본 자세 fight/guard, 손마다 jab·hook·upper·chg(뒤로 당긴 차징)
      // 손 이름의 1 = 몸 local +x 팔(armR 메시), -1 = local -x 팔(armL). 안쪽(가로지르기)은 -s 쪽
      const ps = st.pose || '';
      const ease = (k, on, sp) => k + ((on ? 1 : 0) - k) * Math.min(1, dt * sp);
      A.duckK = ease(A.duckK || 0, ps === 'duck', 14); A.downK = ease(A.downK || 0, ps === 'down', 6); A.kickK = ease(A.kickK || 0, ps === 'kick', 18);
      A.slipK = (A.slipK || 0) + ((ps === 'slipL' ? 1 : ps === 'slipR' ? -1 : 0) - (A.slipK || 0)) * Math.min(1, dt * 16);
      const bm = /^(fight|guard|jab|hook|upper|chg|kick|slip|duck|dizzy|exhaust)/.exec(ps);
      A.bxK = ease(A.bxK || 0, !!bm, 16);
      if (A.bxK > 0.01) {
        const B = A.bx || (A.bx = { lx: 0, lz: 0, rx: 0, rz: 0, tw: 0, lean: 0 });
        const hi = ps === 'guard' || ps === 'duck';
        const T = { lx: hi ? -2.05 : -1.75, lz: hi ? 0.62 : 0.5, rx: hi ? -2.05 : -1.75, rz: hi ? -0.62 : -0.5, tw: 0, lean: 0 };
        const m = /^(jab|hook|upper|chg)(-?1)$/.exec(ps);
        if (m) {
          const sd = +m[2], k = m[1], X = sd > 0 ? 'rx' : 'lx', Z = sd > 0 ? 'rz' : 'lz';
          if (k === 'jab') { T[X] = -1.62; T[Z] = -sd * 0.12; T.tw = -sd * 0.22; T.lean = 0.06; }
          else if (k === 'hook') { T[X] = -1.45; T[Z] = -sd * 0.8; T.tw = -sd * 0.6; T.lean = 0.05; }
          else if (k === 'upper') { T[X] = -2.55; T[Z] = -sd * 0.22; T.tw = -sd * 0.3; T.lean = -0.08; }
          else { T[X] = -0.85; T[Z] = sd * 0.9; T.tw = sd * 0.5; T.lean = 0.06; } // chg: 뒤로 당겨 모은다
        }
        if (ps === 'dizzy') { T.lx = T.rx = -0.55; T.lz = 0.28; T.rz = -0.28; T.lean = 0.12; }
        if (ps === 'exhaust') { T.lx = T.rx = -1.1; T.lz = 0.3; T.rz = -0.3; T.lean = 0.28; }
        const sp = m && m[1] !== 'chg' ? 30 : 16;
        for (const q of ['lx', 'lz', 'rx', 'rz', 'tw', 'lean']) B[q] += (T[q] - B[q]) * Math.min(1, dt * sp);
        const u = A.bxK;
        lx += (B.lx - lx) * u; lz += (B.lz - lz) * u; rx += (B.rx - rx) * u; rz += (B.rz - rz) * u;
        twist = B.tw * u; body.rotation.x += B.lean * u;
      }
      if (A.duckK > 0.01) { body.position.y -= 0.13 * A.duckK; body.rotation.x += 0.4 * A.duckK; f.footL.position.z += 0.06 * A.duckK; }
      // 주먹: 손을 팔 방향으로 더 뻗고(잽·훅) 몸을 앞으로 싣는다. 차징은 손을 떨며 뒤로 모은다
      const pm = /^(jab|hook|upper|chg)(-?1)$/.exec(ps);
      for (const [hd, sd] of [[handL, -1], [handR, 1]]) {
        const on = pm && +pm[2] === sd, tgt = on && pm[1] !== 'chg' ? 1 : on ? -0.4 : 0;
        hd.userData.ext = (hd.userData.ext || 0) + (tgt - (hd.userData.ext || 0)) * Math.min(1, dt * (tgt > 0 ? 34 : 14));
        const e = hd.userData.ext, sh = on && pm[1] === 'chg' ? Math.sin(A.t * 70) * 0.012 : 0;
        hd.position.set(sd * 0.035 + sh, -0.15 - e * 0.15, 0.07 + sh);
        hd.scale.setScalar(1 + Math.max(0, e) * 0.18);
      }
      A.lunge = ease(A.lunge || 0, pm && pm[1] !== 'chg', 26);
      body.position.z = A.lunge * 0.07; body.rotation.x += A.lunge * 0.12;
      if (pm && pm[1] === 'chg') { body.position.y -= 0.03; body.rotation.x += 0.08; }
      // 발차기: 뒤로 끌어 당겼다가(0~0.16초) 높이 차올리고(~0.32초) 내린다
      if (ps === 'kick' && A.lastPs !== 'kick') A.kickT = 0;
      if (A.kickT != null) {
        A.kickT += dt; const k = A.kickT;
        if (k > 0.5 && ps !== 'kick') A.kickT = null;
        else {
          const wind = Math.min(1, k / 0.16), snap = Math.min(1, Math.max(0, (k - 0.16) / 0.12)), back = Math.min(1, Math.max(0, (k - 0.34) / 0.16));
          const up = snap * (1 - back), wb = wind * (1 - snap);
          f.footR.position.set(0.09 - up * 0.03, 0.035 + wb * 0.1 + up * 0.46, 0.03 - wb * 0.2 + up * 0.36);
          f.footR.rotation.x = -up * 0.9 + wb * 0.4;
          body.rotation.x -= up * 0.38 - wb * 0.1; twist += up * 0.35; body.position.y += up * 0.04;
          lx += (-0.9 - lx) * up; rx += (0.5 - rx) * up; lz += (0.5 - lz) * up; rz += (-0.6 - rz) * up;
        }
      } else f.footR.rotation.x = A.ftRx || 0;
      A.lastPs = ps;
      // 맞음: 머리는 뒤로 젖히고 몸통은 앞으로 꺾인다 + 잠깐 붉게
      if (A.hurtT > 0) {
        A.hurtT = Math.max(0, A.hurtT - dt); const k = Math.sin((A.hurtT / 0.35) * Math.PI * 0.5);
        const hp = A.hurtP || 1; if (A.hurtZ === 'body') { body.rotation.x += 0.35 * k * hp; body.position.y -= 0.04 * k * hp; } else { body.rotation.x -= 0.22 * k * hp; twist += A.hurtS * 0.35 * k * hp; }
      }
      // 기절(어지러움): 머리 위로 별이 돈다
      A.dizK = ease(A.dizK || 0, ps === 'dizzy' || ps === 'down', 8);
      if (A.dizK > 0.02 && !stars) { stars = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: '#f1c232' })); stars.add(m); } stars.position.y = 0.36; head.add(stars); }
      if (stars) { stars.visible = A.dizK > 0.02; if (stars.visible) { stars.children.forEach((m, i) => { const a = A.t * 4 + (i * Math.PI * 2) / 3; m.position.set(Math.cos(a) * 0.17, Math.sin(A.t * 6 + i) * 0.02, Math.sin(a) * 0.17); m.rotation.y = A.t * 5; }); stars.scale.setScalar(A.dizK); } }
      // 고양이 쓰다듬기: 몸을 숙이고 오른손을 앞 아래로 뻗어 문지른다
      A.petK = ease(A.petK || 0, ps === 'pet' || ps === 'petC', 10); A.petCK = ease(A.petCK || 0, ps === 'petC', 8);
      // 쓰다듬기: 쪼그려 앉아 오른손을 고양이 머리에 얹고 등 쪽으로 쓸어내린 뒤 들어서 돌아온다(2초마다)
      A.petT = ps === 'pet' || ps === 'petC' ? (A.petT || 0) + dt : 0;
      if (A.petK > 0.01) {
        const u = A.petK, c = (A.petT % 2) / 2;
        let ext, low;
        if (c < 0.15) { ext = 0; low = c / 0.15; } // 머리 위에 손을 내린다
        else if (c < 0.7) { const q = (c - 0.15) / 0.55; ext = q * q * (3 - 2 * q); low = 1; } // 머리 → 등 → 꼬리 쪽
        else { const q = (c - 0.7) / 0.3; ext = 1 - q; low = 1 - Math.sin(q * Math.PI) * 0.9; } // 들어서 돌아온다
        rx += (-1.25 + low * 0.35 + ext * 0.1 - rx) * u; rz += (0.08 - rz) * u;
        lx += (-0.5 - lx) * u; lz += (-0.15 - lz) * u; // 왼손은 무릎 위
        handR.position.set(0.035, -0.15 - (0.06 + ext * 0.16) * u, 0.07);
        // 고양이는 땅에 앉아서(다리를 앞으로 조금 뻗고) 쓰다듬고, 줍기는 쪼그려 앉는다
        const sg = Math.min(u, A.petCK), sq = u - sg;
        root.position.y -= 0.13 * sq + 0.16 * sg; body.rotation.x -= 0.42 * sq + 0.3 * sg;
        for (const ft of [f.footL, f.footR]) { ft.position.z += 0.08 * sq + 0.13 * sg; ft.position.y += 0.06 * sq + 0.075 * sg; }
        lx += (0.45 - lx) * sg; lz += (-0.2 - lz) * sg; // 왼손은 뒤로 짚는다
      }
      // 수영(자유형): 몸 전체를 물 위에 엎드려 눕히고(아래 root 회전), 두 팔을 머리 위로 번갈아 크게 돌리며 발을 찬다
      A.swimK = ease(A.swimK || 0, ps === 'swim', 6);
      let swimPh = 0;
      if (A.swimK > 0.01) {
        const u = A.swimK; swimPh = A.t * (A.moveK > 0.3 ? 5 : 2.4);
        const al = Math.sin(swimPh), ar = Math.sin(swimPh + Math.PI);
        lx += (-2.6 - al * 0.9 - lx) * u; rx += (-2.6 - ar * 0.9 - rx) * u; lz += (0.12 - lz) * u; rz += (-0.12 - rz) * u;
        twist += Math.sin(swimPh) * 0.22 * u;
        f.footL.position.y += Math.max(0, Math.sin(swimPh * 2)) * 0.06 * u; f.footR.position.y += Math.max(0, Math.sin(swimPh * 2 + Math.PI)) * 0.06 * u;
      }
      // 땅에 앉기(다리를 앞으로 뻗고 손은 뒤로 짚음)·눕기(등을 대고 두 손은 머리 뒤)
      A.gK = ease(A.gK || 0, ps === 'sitG', 8); A.lieK = ease(A.lieK || 0, ps === 'lie', 6);
      if (A.gK > 0.01) { const u = A.gK; root.position.y -= 0.16 * u; for (const ft of [f.footL, f.footR]) { ft.position.z += 0.16 * u; ft.position.y += 0.075 * u; } lx += (0.45 - lx) * u; rx += (0.45 - rx) * u; lz += (-0.2 - lz) * u; rz += (0.2 - rz) * u; }
      if (A.lieK > 0.01) { const u = A.lieK; lx += (-2.85 - lx) * u; rx += (-2.85 - rx) * u; lz += (0.35 - lz) * u; rz += (-0.35 - rz) * u; }
      const lay = Math.max(A.downK, A.lieK);
      root.rotation.set(-1.45 * lay + 1.35 * A.swimK, 0, 0.32 * A.slipK);
      if (A.swimK > 0.01) { root.position.y += 1.1 * A.swimK; root.position.z -= 0.25 * A.swimK; } // 연못 바닥(-1m)에서 등·머리가 물 위(0.05m)로 나오게 띄운다
      if (lay > 0.01) root.position.y = Math.max(root.position.y, 0.06 * lay);
      // 콘서트: 박수(두 손을 앞에서 모았다 벌렸다), 노래(두 손을 마이크 쪽으로)
      if (ps === 'clap' || ps === 'emo:clap') { A.clapT = (A.clapT || 0) + dt; const b = Math.abs(Math.sin(A.clapT * Math.PI / 0.26)); lx = -1.45; rx = -1.45; lz = -0.2 + b * 0.75; rz = 0.2 - b * 0.75; }
      else A.clapT = 0;
      if (ps === 'sing') { rx = -2.0; rz = -0.45; lx = Math.min(lx, -1.2); lz = 0.3; }
      // 그네: 두 손으로 줄을 잡는다 / 날아갈 때: 팔다리를 허우적
      if (ps === 'swingH') { lx = rx = -2.55; lz = 0.08; rz = -0.08; }
      // 자전거: 두 발은 페달(크랭크 각 st.crank), 두 손은 핸들, 몸은 살짝 앞으로(몸 기울기는 main.js 가 g 를 돌림)
      if (ps === 'bike') {
        const c = st.crank || 0, ry0 = SEAT_Y + root.position.y, r = BB.r;
        f.footL.position.set(-0.1, (BB.y - r * Math.cos(c) - ry0) / S + 0.02, (BB.z - r * Math.sin(c) - RIDER_Z) / S);
        f.footR.position.set(0.1, (BB.y + r * Math.cos(c) - ry0) / S + 0.02, (BB.z + r * Math.sin(c) - RIDER_Z) / S);
        lx = rx = -1.2; lz = 0.28; rz = -0.28; body.rotation.x += 0.12;
      }
      if (ps === 'bike2') { // 뒷자리: 두 발은 뒷바퀴 축 발판, 두 손은 앞 사람 허리를 잡는다
        const ry0 = PASS_Y + root.position.y, fy = (0.34 - ry0) / S + 0.02, fz = (-0.52 - PASS_Z) / S + 0.03;
        f.footL.position.set(-0.1, fy, fz); f.footR.position.set(0.1, fy, fz); f.footL.rotation.x = 0; A.ftRx = 0;
        lx = rx = -1.4; lz = 0.26; rz = -0.26; body.rotation.x += 0.16;
      }
      if (ps === 'fly') { const q = Math.sin(A.t * 18); lx = -2.7 + q * 0.5; rx = -2.7 - q * 0.5; lz = 0.7; rz = -0.7; f.footL.position.z += q * 0.12; f.footR.position.z -= q * 0.12; }
      // 이모트: 춤(손 위아래 번갈아 + 골반 좌우), 뻐큐·따봉·역따봉(오른팔 앞으로 + 손가락), 목긋기(손을 목 앞에서 옆으로 긋기)
      const em = ps.startsWith('emo:') ? ps.slice(4) : '';
      if (em !== A.emo) { A.emo = em; A.emT = 0; } else A.emT = (A.emT || 0) + dt;
      const eT = A.emT, ein = Math.min(1, eT / 0.25);
      let fing = 0, brow = '';
      body.position.x = 0; A.nod = 0;
      // 앉아서 추는 춤: 발·골반은 앉은 자리 그대로 두고 상체(팔·어깨·고개)만 움직인다(아래에서 되돌림)
      const seatDance = sit > 0.5 && !!em, ftL0 = seatDance && f.footL.position.clone(), ftR0 = seatDance && f.footR.position.clone(), bY0 = body.position.y;
      if (em === 'dance') {
        // 그루브 투스텝(약 110BPM): 박마다 무릎을 굽혀 내려앉고, 무게를 한쪽 발로 옮기며 다른 발이 끌려와 붙는다.
        // 골반은 디딘 발 위로, 어깨·상체는 반대로 살짝, 팔은 느슨하게 걸음 반대로, 8박마다 두 손을 위로
        const bt = eT / 0.545, ph = bt - Math.floor(bt), i = Math.floor(bt) % 8, u = Math.min(1, eT / 0.4);
        const dip = 0.5 + 0.5 * Math.cos(2 * Math.PI * (ph - 0.18)); // 박 바로 뒤가 가장 낮다
        const sn = Math.sin(Math.PI * bt), w = Math.tanh(2.4 * sn) / Math.tanh(2.4), dw = Math.cos(Math.PI * bt);
        const raise = i >= 6 ? Math.sin(Math.min(1, (bt % 8 - 6) / 2) * Math.PI) : 0;
        body.position.y -= 0.038 * dip * u; body.position.x = 0.032 * w * u;
        body.rotation.z += (-0.07 * w + 0.03 * Math.sin(2 * Math.PI * bt)) * u; twist += (0.2 * w + 0.06 * dw) * u; body.rotation.x += 0.05 * dip * u;
        f.footR.position.x = 0.09 + (0.04 * w) * u; f.footL.position.x = -0.09 + (0.04 * w) * u;
        f.footL.position.y += Math.pow(Math.max(0, dw), 3) * 0.035 * u; f.footR.position.y += Math.pow(Math.max(0, -dw), 3) * 0.035 * u;
        f.footL.position.z += 0.025 * Math.max(0, dw) * u; f.footR.position.z += 0.025 * Math.max(0, -dw) * u;
        const ax = -0.75 + 0.12 * dip, sw = 0.38 * w;
        let tlx = ax + sw, trx = ax - sw, tlz = -0.28 - 0.08 * dip, trz = 0.28 + 0.08 * dip;
        tlx += (-2.65 + 0.2 * Math.sin(Math.PI * 2 * bt) - tlx) * raise; trx += (-2.65 - 0.2 * Math.sin(Math.PI * 2 * bt) - trx) * raise; tlz += (-0.45 - tlz) * raise; trz += (0.45 - trz) * raise;
        lx += (tlx - lx) * u; rx += (trx - rx) * u; lz += (tlz - lz) * u; rz += (trz - rz) * u;
        A.nod = (0.3 * dip - 0.08) * u; A.nodZ = 0.08 * w * u;
      } else if (em === 'middle') { rx += (-1.5 - rx) * ein; rz += (0.42 - rz) * ein; fing = 1; brow = 'angry'; body.rotation.x += 0.09 * ein; twist -= 0.18 * ein; } // 팔을 앞으로 쭉 내밀어 손이 턱 앞·보는 사람 쪽
      else if (em === 'up') { const b = Math.sin(eT * 9) * 0.05 * ein; rx += (-1.1 + b - rx) * ein; rz += (0.9 - rz) * ein; fing = 1; brow = 'raise'; }
      else if (em === 'down') { rx += (-0.8 - rx) * ein; rz += (0.75 - rz) * ein; fing = -1; brow = 'sad'; }
      else if (em === 'throat') { const u = Math.min(1, Math.max(0, (eT - 0.4) / 0.35)), q = u * u * (3 - 2 * u); rx += (-0.95 - rx) * ein; rz += (-1.0 + q * 1.7 - rz) * ein; brow = 'angry'; } // 턱 아래에서 옆으로 긋기
      else if (em === 'cry') { // 고개 숙이고 두 손으로 눈을 가리고 어깨를 들썩이며 엉엉(눈물 방울은 아래)
        const sob = Math.abs(Math.sin(eT * 9)), u = ein;
        rx += (-2.25 + sob * 0.06 - rx) * u; lx += (-2.25 + sob * 0.06 - lx) * u; rz += (-0.95 - rz) * u; lz += (0.95 - lz) * u;
        body.rotation.x += (0.2 + sob * 0.05) * u; body.position.y += sob * 0.012 * u; A.nod = (0.42 + sob * 0.05) * u; A.nodZ = Math.sin(eT * 2.2) * 0.06 * u; brow = 'sad';
      } else if (em === 'hello') { const w = Math.sin(eT * 11); rx += (-2.55 - rx) * ein; rz += (0.55 + w * 0.35 - rz) * ein; brow = 'raise'; A.nodZ = w * 0.05 * ein; }
      else if (em === 'laugh') { // 배를 잡고 뒤로 젖혔다 앞으로 꺾이며 깔깔
        const b = Math.abs(Math.sin(eT * 13)), lean = Math.sin(Math.min(1, eT / 1.2) * Math.PI);
        lx += (-0.55 - lx) * ein; rx += (-0.55 - rx) * ein; lz += (0.75 - lz) * ein; rz += (-0.75 - rz) * ein;
        body.rotation.x += (-0.18 * (1 - lean) + 0.3 * lean + b * 0.05) * ein; body.position.y += b * 0.015 * ein; A.nod = (-0.3 * (1 - lean) + 0.2 * lean - b * 0.08) * ein; brow = 'raise';
      } else if (DANCE_K.has(em)) {
        const bt = eT / 0.545, u = Math.min(1, eT / 0.4), sp = Math.PI * bt, fl = f.footL.position, fr = f.footR.position;
        let tlx = lx, tlz = lz, trx = rx, trz = rz;
        if (em === 'dumchit') { // 둠칫둠칫: 박마다 '둠'(크게 내려앉고) '칫'(작게) 어깨 들썩, 주먹 쥔 팔을 앞에서 펌프, 고개 끄덕
          const ph = (bt * 2) % 1, big = Math.floor(bt * 2) % 2 === 0, dip = Math.exp(-ph * 7) * (big ? 1 : 0.55), side = Math.floor(bt / 2) % 2 ? 1 : -1;
          body.position.y -= 0.05 * dip * u; body.rotation.z += 0.07 * side * u; twist += 0.18 * side * u; body.position.x = 0.025 * side * u;
          tlx = -0.95 + dip * 0.35; trx = -0.95 + dip * 0.35; tlz = 0.3; trz = -0.3; A.nod = (0.2 * dip - 0.03) * u; A.nodZ = -0.06 * side * u;
          (side > 0 ? fr : fl).y += dip * 0.03 * u;
        } else if (em === 'robot') { // 로봇: 반 박마다 딱딱 끊기는 자세(직각 팔·고개 꺾기)
          const P8 = [[-1.57, 0, 0, 0, 0, 0], [-1.57, 0, -1.57, 0, 0.35, 0.1], [0, 0, -1.57, 0, -0.35, -0.1], [-3.1, -0.1, 0, 0, 0, 0.2], [-1.57, 1.2, -1.57, -1.2, 0, 0], [0, 0, -3.1, 0.1, 0.5, 0.15], [-0.8, -0.6, -2.3, 0.6, -0.5, -0.15], [-1.57, 0, -1.57, 0, 0, 0]];
          const n = Math.floor(bt * 2), fr2 = bt * 2 - n, k = Math.min(1, fr2 / 0.1), a = P8[(n + 7) % 8], b = P8[n % 8], m = (i) => a[i] + (b[i] - a[i]) * k;
          tlx = m(0); tlz = -0.08 - m(1) * 0.5; trx = m(2); trz = 0.08 + m(3) * 0.5; twist += m(4) * u; A.nod = m(5) * u; A.nodZ = (n % 3 - 1) * 0.12 * u;
          body.position.y -= (1 - k) * 0.012 * u;
        } else if (em === 'shuffle') { // 러닝맨: 한 발은 뒤로 미끄러지고 다른 발은 무릎을 들어 앞으로, 팔은 번갈아 펌프
          const s1 = Math.sin(sp), c1 = Math.cos(sp);
          fl.z += 0.13 * s1 * u; fr.z -= 0.13 * s1 * u; fl.y += Math.max(0, c1) * 0.09 * u; fr.y += Math.max(0, -c1) * 0.09 * u;
          body.position.y -= Math.abs(s1) * 0.03 * u; body.rotation.x += 0.08 * u;
          tlx = -0.7 - 0.55 * s1; trx = -0.7 + 0.55 * s1; tlz = -0.25; trz = 0.25; A.nod = 0.06 * Math.abs(c1) * u;
        } else if (em === 'floss') { // 플로스: 두 팔을 옆으로 같이 흔들며 하나는 앞·하나는 뒤로 엇갈리고, 엉덩이는 반대로
          const s1 = Math.sin(sp * 2), c1 = Math.cos(sp * 2), side = Math.sign(Math.sin(sp)) || 1;
          tlz = 0.25 + 0.55 * s1; trz = -0.25 + 0.55 * s1; tlx = 0.45 * side; trx = -0.45 * side;
          body.position.x = -0.05 * s1 * u; body.rotation.z += 0.08 * s1 * u; twist += 0.12 * c1 * u; body.position.y -= Math.abs(c1) * 0.015 * u;
        } else if (em === 'disco') { // 디스코: 오른손 검지 대각선 위 ↗ 박, 아래 몸 앞으로 ↙ 박, 왼손은 허리, 골반 좌우
          const up = Math.floor(bt) % 2 === 0, k = Math.min(1, (bt % 1) / 0.15), w = Math.sin(sp);
          const a = up ? [-0.5, -0.65] : [-2.6, 0.6], b = up ? [-2.6, 0.6] : [-0.5, -0.65];
          trx = a[0] + (b[0] - a[0]) * k; trz = a[1] + (b[1] - a[1]) * k; tlx = -0.25; tlz = -0.5;
          body.position.x = 0.035 * w * u; body.rotation.z -= 0.07 * w * u; twist += (up ? -0.15 : 0.2) * u; body.position.y -= Math.abs(w) * 0.02 * u;
          (w > 0 ? fl : fr).z += 0.04 * Math.abs(w) * u; A.nod = (up ? -0.1 : 0.12) * u;
        } else if (em === 'wave') { // 바디 웨이브: 머리 위로 든 두 팔이 물결, 가슴·골반이 차례로 앞뒤
          const w1 = Math.sin(sp), w2 = Math.sin(sp - 1.2);
          tlx = -2.5 + 0.35 * w2; trx = -2.5 + 0.35 * w1; tlz = -0.35 - 0.2 * w1; trz = 0.35 + 0.2 * w2;
          body.rotation.x += 0.14 * w1 * u; body.position.y -= (0.5 + 0.5 * w2) * 0.03 * u; A.nod = 0.16 * Math.sin(sp + 1.2) * u; body.rotation.z += 0.05 * w2 * u;
        } else { // 실룩샐룩: 손은 허리 옆, 골반을 크게 원 그리며 돌리고 무릎을 굽혔다 폄
          const a2 = sp, cx = Math.cos(a2), sx = Math.sin(a2);
          tlx = -0.15; trx = -0.15; tlz = -0.45; trz = 0.45;
          body.position.x = 0.05 * cx * u; body.rotation.z += -0.12 * cx * u; twist += 0.22 * sx * u; body.rotation.x += 0.06 * sx * u; body.position.y -= (0.5 + 0.5 * sx) * 0.03 * u; A.nod = 0.05 * sx * u; A.nodZ = 0.1 * cx * u;
        }
        lx += (tlx - lx) * u; rx += (trx - rx) * u; lz += (tlz - lz) * u; rz += (trz - rz) * u;
      }
      if (seatDance) { f.footL.position.copy(ftL0); f.footR.position.copy(ftR0); body.position.x *= 0.3; body.position.y = bY0 + (body.position.y - bY0) * 0.3; }
      // 칠판: 분필을 든 손을 판 쪽으로(그리는 중이면 손을 작게 돌린다)
      const ck = /^chalk(\d)(d?)$/.exec(ps);
      if (ck) { const w = ck[2] ? 1 : 0; rx = -1.75 + Math.sin(A.t * 14) * 0.12 * w; rz = -0.2 + Math.cos(A.t * 14) * 0.1 * w;
        if (!chalk) { chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), new THREE.MeshStandardMaterial({ roughness: 1 })); chalk.position.set(0, -0.03, 0.06); chalk.rotation.x = Math.PI / 2; handR.add(chalk); }
        chalk.material.color.set(['#f4f4ee', '#f59ab6', '#f3d36b', '#6d6d6d'][+ck[1]] || '#fff'); }
      if (chalk) chalk.visible = !!ck;
      // 책 읽기: 두 손으로 펼친 책을 가슴 앞에 들고 내려다본다
      if (ps === 'read') { rx = -1.38; rz = -0.22; lx = -1.38; lz = 0.22; }
      // 물건 들기: 오른손을 몸 앞 오른쪽으로 쭉 내밀어 든 것이 몸에 가리지 않게
      if (ps === 'carry') { rx = -1.3; rz = -0.12; }
      A.fing = fing; A.brow = brow;
      A.crying = em === 'cry' && eT > 0.35;
      f.armL.rotation.set(lx, 0, lz); f.armR.rotation.set(rx, 0, rz);
      if (ps === 'read') {
        if (!openBk) { openBk = makeOpenBook(); g.add(openBk); }
        g.updateMatrixWorld(true); handL.getWorldPosition(_hA); handR.getWorldPosition(_hB);
        g.worldToLocal(_hA.add(_hB).multiplyScalar(0.5)); openBk.position.set(0, _hA.y + 0.1, _hA.z + 0.03); openBk.visible = true;
      } else if (openBk && openBk.visible) openBk.visible = false;
      // 머리
      const k = 1 + A.lvl * 0.45;
      head.scale.setScalar(k);
      head.position.y = head0 + (k - 1) * 0.12;
      head.rotation.z = (1 - A.moveK) * Math.sin(A.t * 1.3) * 0.04;
      // 눈 깜빡임(사람마다 제각각, 가끔 두 번)
      blink.next -= dt;
      if (blink.next <= 0) { blink.t = 0.13; blink.next = Math.random() < 0.2 ? 0.25 : 2.5 + Math.random() * 3; }
      if (blink.t > 0) blink.t = Math.max(0, blink.t - dt);
      const ey = blink.t > 0 ? 0.12 : 1;
      for (const e of eyes) e.scale.y = ey;
      // 바라보는 위아래(마우스 pitch)만큼 고개를 든다
      A.hx = (A.hx || 0) + (-(st.pitch || 0) * 0.55 * (1 - (A.swimK || 0)) - 0.95 * (A.swimK || 0) - (A.hx || 0)) * Math.min(1, dt * 12); head.rotation.x = A.hx + (ps === 'read' ? 0.3 : 0); // 읽기는 고개를 숙임. 수영 중에는 고개를 들어 얼굴을 물 위로(끄덕임·맞음은 아래에서 매 프레임 더함)
      if (A.hurtT > 0 && A.hurtZ !== 'body') { const q = Math.sin((A.hurtT / 0.35) * Math.PI * 0.5) * (A.hurtP || 1); head.rotation.x -= 0.5 * q; head.rotation.z += (A.hurtS || 0) * 0.3 * q; }
      if (A.nod) { head.rotation.x += A.nod; head.rotation.z += A.nodZ || 0; }
      if (A.dizK > 0.02) { head.rotation.z += Math.sin(A.t * 3.2) * 0.18 * A.dizK; head.rotation.x += Math.cos(A.t * 3.2) * 0.1 * A.dizK; }
      // 맞은 순간 붉게(젖음과 같은 재질 목록)
      const red = A.hurtT > 0 ? Math.min(1, A.hurtT / 0.2) * 0.55 : 0;
      if (red !== redShown) { redShown = red; for (const q of wetMats) if (q.m.emissive) q.m.emissive.setRGB(red, 0, 0); }
      // 젖음: 어둡고 번들번들
      // 찜질방: 열이 오르면 얼굴(피부)이 빨개지고 번들, 추우면 파래짐
      const w = Math.round((st.wet || 0) * 10) / 10, ht = Math.round((st.heat || 0) * 20) / 20, cb = Math.round(Math.min(1, (st.cold || 0) / 0.75) * 20) / 20, wk = w + '|' + ht + '|' + cb;
      if (wk !== wetShown) { wetShown = wk; for (const q of wetMats) { q.m.color.copy(q.c).multiplyScalar(1 - 0.18 * w); if (q.skin) { if (ht) q.m.color.lerp(HEAT_C, ht * (q.face ? 0.85 : 0.5)); if (cb) q.m.color.lerp(COLD_C, cb * 0.6); } const ww = Math.max(w, q.skin ? ht * 0.7 : 0); q.m.roughness = q.r + (0.18 - q.r) * ww; } }
      // 물 털기(1.2초, 강아지처럼 좌우로 빠르게)
      if (A.shakeSeen === null) A.shakeSeen = st.shake || 0;
      if ((st.shake || 0) !== A.shakeSeen) { A.shakeSeen = st.shake || 0; A.shakeT = 1.2; }
      if (A.shakeT > 0) {
        A.shakeT = Math.max(0, A.shakeT - dt);
        const env = Math.sin((A.shakeT / 1.2) * Math.PI), q = Math.sin(A.t * 42) * env;
        body.rotation.y = q * 0.45; head.rotation.y = -q * 0.6; head.rotation.z += q * 0.15;
        f.armL.rotation.z = -0.6 * env + q * 0.3; f.armR.rotation.z = 0.6 * env + q * 0.3;
      } else { body.rotation.y = twist; head.rotation.y = 0; }
      // 얼음방: 추우면 팔로 몸을 감싸고 덜덜 → 다 얼면 얼음 껍데기 속에 멈춤
      const cold = st.cold || 0;
      if (cold > 0.12 && cold < 0.97) {
        const k = Math.min(1, (cold - 0.12) / 0.25);
        root.position.x += Math.sin(A.t * 63) * 0.007 * k; head.rotation.z += Math.sin(A.t * 51) * 0.07 * k; head.rotation.x += 0.15 * k;
        f.armL.rotation.set(-0.95 * k, 0, 0.75 * k + Math.sin(A.t * 47) * 0.05 * k); f.armR.rotation.set(-0.95 * k, 0, -0.75 * k + Math.sin(A.t * 53) * 0.05 * k);
      }
      if (cold > 0.72 || ice) {
        if (!ice) { ice = new THREE.Group(); const c = new THREE.Mesh(foamGeo, iceMat); c.scale.set(0.62, 1.08, 0.56); c.position.y = 1.0; ice.add(c); for (let i = 0; i < 9; i++) { const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.22 + Math.random() * 0.16, 0), iceMat); const a = Math.random() * Math.PI * 2; sh.position.set(Math.cos(a) * 0.48, 0.2 + Math.random() * 1.6, Math.sin(a) * 0.42); sh.rotation.set(Math.random() * 3, Math.random() * 3, 0); ice.add(sh); } g.add(ice); }
        const u = Math.max(0, Math.min(1, (cold - 0.72) / 0.28)); ice.visible = u > 0.01; ice.scale.set(0.55 + 0.45 * u, 0.2 + 0.8 * u, 0.55 + 0.45 * u);
      }
      // 거품(비누): 머리·몸·손을 덮는 하얀 거품 덩어리
      const fm = st.foam || 0;
      if (fm > 0.01 || foamShown) {
        if (!foam) { foam = []; const put = (par, x, y, z, r) => { const m = new THREE.Mesh(foamGeo, foamMat); m.position.set(x, y, z); m.userData.r = r; m.castShadow = false; par.add(m); foam.push(m); };
          for (let i = 0; i < 18; i++) { const a = Math.random() * Math.PI * 2, el = Math.random() * 1.1; put(head, Math.cos(a) * Math.cos(el) * 0.2, 0.04 + Math.sin(el) * 0.2, Math.sin(a) * Math.cos(el) * 0.2, 0.05 + Math.random() * 0.04); }
          for (let i = 0; i < 24; i++) { const a = Math.random() * Math.PI * 2, y = 0.08 + Math.random() * 0.34; put(body, Math.cos(a) * (0.16 - y * 0.12), y, Math.sin(a) * (0.16 - y * 0.12), 0.04 + Math.random() * 0.035); }
          for (const hd of [handL, handR]) for (let i = 0; i < 4; i++) put(hd, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, 0.035 + Math.random() * 0.02); }
        foamShown = fm > 0.01;
        foam.forEach((m, i) => { m.visible = foamShown; if (foamShown) m.scale.setScalar(m.userData.r * Math.min(1, fm * 1.4) * (1 + 0.08 * Math.sin(A.t * 3 + i))); });
      }
      // 눈썹: 화남 \ /, 슬픔 / \, 놀람 ∩ ∩
      for (const m of browBar) { m.visible = A.brow === 'angry' || A.brow === 'sad'; m.rotation.z = (A.brow === 'angry' ? 0.42 : -0.32) * m.userData.sd; m.position.y = A.brow === 'angry' ? 0.08 : 0.09; }
      for (const m of browArc) m.visible = A.brow === 'raise';
      // 눈물: 우는 동안 두 눈에서 번갈아 방울이 맺혀 떨어진다(g 기준 좌표, 중력)
      const sweat = Math.max(0, ((st.heat || 0) - 0.2) / 0.8) * 2.2; // 황토방 ~1.1, 불가마 ~2.2
      if (A.crying || tears.length || sweat > 0.05) {
        if (sweat > 0.05) { // 땀: 이마·볼·목에서 맺혀 흘러내림
          A.sweatT = (A.sweatT || 0) - dt; g.updateMatrixWorld(true);
          while (A.sweatT <= 0) {
            A.sweatT += 0.2 / sweat; const a = (Math.random() - 0.5) * 3.2, onHead = Math.random() < 0.7;
            const p = onHead ? tv.set(Math.sin(a) * 0.205, 0.0 + Math.random() * 0.17, Math.cos(a) * 0.205) : tv.set(Math.sin(a) * 0.15, 0.1 + Math.random() * 0.25, Math.cos(a) * 0.15);
            (onHead ? head : body).localToWorld(p); g.worldToLocal(p);
            const m = tearPool.pop() || new THREE.Mesh(tearGeo, tearMat); m.material = sweatMat; m.position.copy(p); m.scale.set(0.75, 1.3, 0.75); g.add(m);
            tears.push({ m, vx: Math.sin(a) * 0.08, vy: -0.1 - Math.random() * 0.2, vz: Math.cos(a) * 0.08, t: Math.random() * 0.2 });
          }
        }
        A.tearT = (A.tearT || 0) - dt;
        if (A.crying && A.tearT <= 0 && eyes.length) {
          A.tearT = 0.11; const e = eyes[(A.tearI = (A.tearI || 0) + 1) % eyes.length];
          g.updateMatrixWorld(true); const p = e.getWorldPosition(tv); g.worldToLocal(p);
          const m = tearPool.pop() || new THREE.Mesh(tearGeo, tearMat); m.material = tearMat; m.position.copy(p); m.scale.set(1, 1.5, 1); g.add(m);
          tears.push({ m, vx: (p.x > 0 ? 1 : -1) * (0.15 + Math.random() * 0.2), vy: 0.35 + Math.random() * 0.3, vz: 0.35 + Math.random() * 0.25, t: 0 });
        }
        for (let i = tears.length - 1; i >= 0; i--) {
          const q = tears[i]; q.t += dt; q.vy -= 4 * dt; q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt;
          if (q.t > 0.9 || q.m.position.y < 0.02) { g.remove(q.m); tearPool.push(q.m); tears.splice(i, 1); }
        }
      }
      // 손가락: 몸(g) 기준 위(1)·아래(-1)를 가리키게 손 local 방향을 맞춘다
      const gs = A.fing ? gestureOf(A.emo) : '';
      fist.visible = !!gs; handR.visible = !gs;
      if (gs) {
        fist.geometry = fistGeo(gs); fist.material = handR.material; fist.position.copy(handR.position); if (A.emo === 'middle') fist.position.z += 0.06 * Math.min(1, A.emT / 0.25);
        const u = Math.min(1, A.emT / 0.15); fist.scale.setScalar(0.6 + 0.55 * u);
        g.updateMatrixWorld(true); f.armR.getWorldQuaternion(q1); g.getWorldQuaternion(q2); q1.invert().multiply(q2).multiply(ORIENT.avatar[A.emo]); fist.quaternion.copy(q1);
      }
    },
    // 관리자 /invisible: 나에게는 반투명으로 보인다(남에게는 main.js 가 아예 숨김)
    setGhost(on) {
      g.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        if (on && !o.userData.gm0) {
          o.userData.gm0 = { m: o.material, cs: o.castShadow };
          const cl = (m) => { const c = m.clone(); c.transparent = true; c.opacity = 0.35 * (m.opacity ?? 1); c.depthWrite = false; return c; };
          o.material = Array.isArray(o.material) ? o.material.map(cl) : cl(o.material); o.castShadow = false;
        } else if (!on && o.userData.gm0) {
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
          o.material = o.userData.gm0.m; o.castShadow = o.userData.gm0.cs; delete o.userData.gm0;
        }
      });
    },
    dispose() { AVS.delete(g); label.remove(); g.parent && g.parent.remove(g); },
  };
  return api;
}
