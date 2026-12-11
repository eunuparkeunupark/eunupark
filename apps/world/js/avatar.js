// 사람: 흰 둥근 머리 + 사다리꼴 몸 + 손 2 + 발 2 (사진 2). 앞쪽(+z)에 검은 눈 두 개.
// 말하면 머리가 커졌다 작아진다(level 0..1). 머리 위 이름표는 DOM(main.js 가 화면 위치를 맞춘다).
import * as THREE from 'three';
import { C, mk, flat, makeBlob, roundedBox, at, dropShadows } from './gfx.js';

const bodyGeo = new THREE.CylinderGeometry(0.3, 0.52, 1.0, 28);
const headGeo = new THREE.SphereGeometry(0.5, 32, 24);
const footGeo = roundedBox(0.42, 0.24, 0.5, 0.1);
const handGeo = new THREE.SphereGeometry(0.14, 16, 12);
const eyeGeo = new THREE.SphereGeometry(1, 14, 10);

export function makeAvatar({ name = '', handle = '' } = {}) {
  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root);
  const body = at(mk(bodyGeo, C.body), 0, 0.74, 0); root.add(body);
  const head = new THREE.Group(); head.position.set(0, 1.55, 0); root.add(head);
  const hm = mk(headGeo, C.body); hm.scale.set(1, 0.96, 0.92); head.add(hm);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, flat(C.black)); e.scale.set(0.065, 0.1, 0.04); head.add(at(e, s * 0.19, 0.02, 0.43));
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.022, 10), flat(0xffffff)); head.add(at(hl, s * 0.19 + 0.02, 0.06, 0.472));
  }
  const footL = at(new THREE.Group(), -0.24, 0.12, 0.06), footR = at(new THREE.Group(), 0.24, 0.12, 0.06);
  footL.add(mk(footGeo, C.body)); footR.add(mk(footGeo, C.body));
  const handL = at(new THREE.Group(), -0.6, 0.8, 0.08), handR = at(new THREE.Group(), 0.6, 0.8, 0.08);
  handL.add(mk(handGeo, C.hand)); handR.add(mk(handGeo, C.hand));
  for (const o of [footL, footR, handL, handR]) { o.userData.p0 = o.position.clone(); root.add(o); }
  const blob = makeBlob(0.6, 0.6);

  const label = document.createElement('div');
  label.className = 'tag';
  label.innerHTML = '<b></b><span></span>';
  const setName = (n, h) => { label.firstChild.textContent = n || ''; label.lastChild.textContent = h ? '@' + h : ''; };
  setName(name, handle);

  const A = { phase: 0, moveK: 0, sitK: 0, hitT: 0, lvl: 0, jumpY: 0 };
  return {
    g, root, head, blob, label, setName,
    // st: {moving, sit, y(점프 높이), hit(0..1 진행, 0 이면 없음), level}
    update(dt, st) {
      A.moveK += ((st.moving ? 1 : 0) - A.moveK) * Math.min(1, dt * 10);
      A.sitK += ((st.sit ? 1 : 0) - A.sitK) * Math.min(1, dt * 8);
      A.phase += dt * 10 * A.moveK;
      A.lvl += ((st.level || 0) - A.lvl) * Math.min(1, dt * 18);
      const sw = Math.sin(A.phase) * A.moveK, air = st.y > 0.02;
      const sitK = A.sitK;
      // 앉으면 몸이 벤치 위(+0.33)로 올라가고, 발은 바닥에 닿게 앞으로 내린다
      root.position.y = (air ? 0 : Math.abs(Math.cos(A.phase)) * 0.06 * A.moveK) + sitK * 0.33;
      footL.position.set(footL.userData.p0.x, footL.userData.p0.y + Math.max(0, sw) * 0.12 - sitK * 0.33, footL.userData.p0.z + sw * 0.28 + sitK * 0.42);
      footR.position.set(footR.userData.p0.x, footR.userData.p0.y + Math.max(0, -sw) * 0.12 - sitK * 0.33, footR.userData.p0.z - sw * 0.28 + sitK * 0.42);
      // 손: 걸을 때 반대로 흔들고, Hit 이면 오른손을 앞으로 내지른다
      const hit = st.hit > 0 ? Math.sin(Math.min(1, st.hit) * Math.PI) : 0;
      handL.position.set(handL.userData.p0.x, handL.userData.p0.y + (air ? 0.35 : 0) - sitK * 0.05, handL.userData.p0.z - sw * 0.22 + sitK * 0.25);
      handR.position.set(handR.userData.p0.x - hit * 0.35, handR.userData.p0.y + (air ? 0.35 : 0) + hit * 0.55 - sitK * 0.05, handR.userData.p0.z + sw * 0.22 + hit * 0.75 + sitK * 0.25);
      const k = 1 + A.lvl * 0.45;
      head.scale.setScalar(k);
      head.position.y = 1.55 + (k - 1) * 0.3;
    },
    dispose() { dropShadows(g); label.remove(); blob.parent && blob.parent.remove(blob); g.parent && g.parent.remove(g); },
  };
}
