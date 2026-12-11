// 1인칭 손: 카메라에 붙은 두 팔(옷 색 소매 + 흰 손). 걸으면 흔들리고, Hit 이면 오른손을 내지른다.
import * as THREE from 'three';
import { mat } from './v/kit.js';

export function createHands(camera, torso) {
  const g = new THREE.Group(); camera.add(g);
  const sleeve = mat(torso, { flat: false, rough: 0.7 }), skin = mat('#ffffff', { flat: false, rough: 0.55 });
  const arm = (side) => {
    const a = new THREE.Group();
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.42, 14), sleeve);
    s.rotation.x = Math.PI / 2; s.position.z = 0.12; a.add(s);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 6, 16), sleeve); cuff.position.z = -0.09; a.add(cuff);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), skin); h.scale.set(1, 0.9, 1.1); h.position.z = -0.13; a.add(h);
    a.userData.hand = h;
    a.traverse((o) => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; } });
    a.position.set(side * 0.3, -0.3, -0.5); a.scale.setScalar(0.72); a.rotation.set(0.1, side * 0.12, 0);
    g.add(a); return a;
  };
  const L = arm(-1), R = arm(1);
  const base = { L: L.position.clone(), R: R.position.clone() };
  let phase = 0, moveK = 0, t = 0, gearKey = '', gear = [];
  return {
    group: g,
    setGear(kind, color) {
      const key = kind ? kind + '|' + color : '';
      if (key === gearKey) return; gearKey = key;
      for (const o of gear) o.parent.remove(o); gear = [];
      if (kind === 'gloves') for (const a of [L, R]) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mat(color, { flat: false, rough: 0.35 })); m.scale.set(1, 0.95, 1.25); m.renderOrder = 10; a.userData.hand.add(m); gear.push(m); }
      else if (kind === 'racket') {
        const r = new THREE.Group(); r.rotation.x = -1.1; r.position.set(0, 0.02, -0.02);
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), mat('#333333', { flat: false })); sh.position.y = 0.17; r.add(sh);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.009, 6, 24), mat(color, { flat: false })); hoop.position.y = 0.4; r.add(hoop);
        r.traverse((o) => { if (o.isMesh) o.renderOrder = 10; }); R.userData.hand.add(r); gear.push(r);
      }
    },
    // st: {visible, moving, air, hit(0..1), sit}
    update(dt, st) {
      g.visible = st.visible; if (!st.visible) return;
      t += dt;
      moveK += ((st.moving ? 1 : 0) - moveK) * Math.min(1, dt * 10);
      phase += dt * 10 * moveK;
      const bobY = Math.abs(Math.sin(phase)) * 0.035 * moveK + Math.sin(t * 2) * 0.006;
      const bobX = Math.sin(phase) * 0.03 * moveK;
      const down = (st.air ? 0.04 : 0) + (st.sit ? 0.12 : 0);
      L.position.set(base.L.x + bobX, base.L.y - bobY - down, base.L.z + Math.sin(phase) * 0.04 * moveK);
      R.position.set(base.R.x + bobX, base.R.y - bobY - down, base.R.z - Math.sin(phase) * 0.04 * moveK);
      const p = st.hit > 0 ? Math.sin(Math.min(1, st.hit) * Math.PI) : 0;
      R.position.z -= p * 0.32; R.position.x -= p * 0.12; R.position.y += p * 0.08;
      R.rotation.set(0.1 + p * 0.1, 0.12 + p * 0.35, 0);
    },
  };
}
