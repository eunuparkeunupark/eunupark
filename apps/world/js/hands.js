// 1인칭 손: 카메라에 붙은 두 손 + 팔뚝·소매(캐릭터와 같은 로우폴리·피부색). 걸으면 흔들리고, Hit 이면 오른손을 내지른다.
import * as THREE from 'three';
import { mat } from './v/kit.js';
import { normLook, TOPS, WATCHES, SKINS, topColor, LONG_TOPS } from './look.js';
import { Lump } from './low/kit.js';
import { skinTone } from './low/face.js';
import { drawWatch, shade } from './low/wear.js';
import { fistGeo, ORIENT, gestureOf } from './fist.js';
import { EMPTY_GEO } from './gfx.js';

export function createHands(camera, torso) {
  const g = new THREE.Group(); camera.add(g);
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  let tone = SKINS[0];
  // 벙어리 손: 손가락 쪽이 앞(-z), 엄지는 안쪽 위
  const handGeo = (side) => new Lump(6).ico(1, 1, skinTone(tone, '#eed5c0'), { s: [0.088, 0.078, 0.106], tint: 0.03 }).ico(1, 0, skinTone(tone, '#eed5c0'), { at: [-side * 0.062, 0.036, -0.036], rot: [0.25, side * 0.2, 0], s: [0.027, 0.027, 0.054], tint: 0 }).geometry();
  const arm = (side) => {
    const a = new THREE.Group();
    const h = new THREE.Mesh(handGeo(side), skin); a.add(h);
    a.userData.hand = h;
    a.traverse((o) => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; } });
    a.position.set(side * 0.28, -0.27, -0.6); a.rotation.set(0.1, side * 0.12, 0);
    g.add(a); return a;
  };
  const L = arm(-1), R = arm(1);
  const base = { L: L.position.clone(), R: R.position.clone() };
  // 1인칭 발차기 때 아래에서 올라오는 발
  const foot = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), mat('#f4f2ec', { rough: 0.8 }));
  foot.scale.set(0.9, 0.7, 1.6); foot.renderOrder = 10; foot.visible = false; g.add(foot);
  // 벌에 쏘인 오른손: 손등이 빨갛게 부푼다(avatar.swollenHand)
  const sw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), new THREE.MeshStandardMaterial({ color: '#ef6a5c', emissive: '#8a1508', emissiveIntensity: 0.25, roughness: 0.45, flatShading: true }));
  sw.position.set(-0.02, 0.05, 0.01); sw.renderOrder = 10; sw.visible = false; R.userData.hand.add(sw);
  // 이모트 손가락(뻐큐·따봉·역따봉)과 칠판 분필: 손 위치를 따라가는 따로 된 메시(카메라 기준으로 위·아래를 가리킴)
  const digit = new THREE.Mesh(EMPTY_GEO, skin); digit.renderOrder = 10; digit.visible = false; digit.scale.setScalar(1.6); g.add(digit);
  const chalk = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 8), new THREE.MeshStandardMaterial({ roughness: 1 }));
  chalk.renderOrder = 10; chalk.visible = false; chalk.rotation.set(Math.PI / 2 - 0.3, 0, 0.3); chalk.position.set(-0.03, 0.05, -0.09); R.userData.hand.add(chalk);
  let emT = 0, emK = '';
  let phase = 0, moveK = 0, t = 0, gearKey = '', gear = [];
  let lastPose = '', act = null, bxK = 0, gdK = 0, petT = 0, dealK = 0, clapT = 0;
  // 꾸미기: 긴소매(후드티·셔츠·외투)면 손목에 소매, 시계를 차면 왼손목에 시계
  let lookParts = [], shells = [];
  function setLook(look) {
    const K = normLook(look);
    for (const o of lookParts) { o.parent.remove(o); o.geometry.dispose(); } lookParts = [];
    tone = SKINS[K.sk]; [[L, -1], [R, 1]].forEach(([a, sd], i) => { const h = a.userData.hand; h.geometry.dispose(); h.geometry = handGeo(sd); if (shells[i]) shells[i].geometry = h.geometry; });
    const long = K.ow > 0 || LONG_TOPS.includes(TOPS[K.top].k), tilt = Math.PI / 2 + 0.25; // 외투는 모두 긴소매
    const put = (a, D, m, x, y, z) => { const o = new THREE.Mesh(D.geometry(), m); o.position.set(x, y, z); o.rotation.x = tilt; o.renderOrder = 10; a.add(o); lookParts.push(o); };
    // 팔뚝·소매는 손 중심에서 카메라 쪽 아래로: 손이 소매 끝에서 나온다
    for (const a of [L, R]) {
      const D = new Lump(4), c = long ? topColor(K) : skinTone(tone, '#efd6c1');
      if (long) D.cyl(0.108, 0.094, 0.24, 9, c, { at: [0, 0.06, 0], tint: 0.03 }).cyl(0.099, 0.099, 0.05, 9, shade(c, 0.88), { at: [0, -0.065, 0], tint: 0.02 }); else D.cyl(0.08, 0.06, 0.3, 8, c, { at: [0, 0.05, 0], tint: 0.02 });
      put(a, D, long ? cloth : skin, 0, -0.03, 0.15);
    }
    if (K.wt) { const D = new Lump(2), W = new Lump(2); drawWatch(D, WATCHES[K.wt].k, K.wm, K.wb, long ? 0.086 : 0.056); W.join(D, new THREE.Matrix4().makeRotationY(Math.PI).scale(new THREE.Vector3(1.2, 1.2, 1.2))); put(L, W, cloth, 0, -0.018, 0.105); }
  }
  // 책상 카드 게임에서 내 차례: 두 손에 빨간 테두리(뒷면만 그린 조금 큰 껍데기)
  const turnM = new THREE.MeshBasicMaterial({ color: 0xcc0000, side: THREE.BackSide });
  shells = [L, R].map((a) => { const h = a.userData.hand, o = new THREE.Mesh(h.geometry, turnM); o.scale.setScalar(1.09); o.renderOrder = 9; o.visible = false; h.add(o); return o; });
  function setTurn(on) { for (const o of shells) o.visible = !!on; }
  return {
    group: g, setLook, setTurn,
    setGear(kind, color) {
      const key = kind ? kind + '|' + color : '';
      if (key === gearKey) return; gearKey = key;
      for (const o of gear) o.parent.remove(o); gear = [];
      if (kind === 'gloves') for (const a of [L, R]) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.135, 1), mat(color, { rough: 0.45 })); m.scale.set(1, 0.95, 1.2); m.renderOrder = 10; a.userData.hand.add(m); gear.push(m); }
      else if (kind === 'racket') {
        const r = new THREE.Group(); r.rotation.x = -1.1; r.position.set(0, 0.03, -0.03); r.scale.setScalar(0.75);
        const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), mat('#333333', { flat: false })); sh.position.y = 0.17; r.add(sh);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.009, 6, 24), mat(color, { flat: false })); hoop.position.y = 0.4; r.add(hoop);
        r.traverse((o) => { if (o.isMesh) o.renderOrder = 10; }); R.userData.hand.add(r); gear.push(r);
      }
    },
    // st: {visible, moving, air, hit(0..1), sit}
    update(dt, st) {
      g.visible = st.visible; if (!st.visible) return;
      t += dt;
      sw.visible = !!st.swollen;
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
      L.rotation.set(0.1, -0.12, 0);
      // 복싱: 주먹을 들고(fight·guard), 잽은 가운데로 곧게, 훅은 옆에서 크게 휘두르고, 차징은 뒤로 당겨 떨고, 킥은 발이 올라온다
      const ps = st.pose || '';
      if (ps !== lastPose) {
        const m = /^(jab|hook|upper)(-?1)$/.exec(ps);
        if (m) act = { k: m[1], sd: +m[2], t: 0 }; else if (ps === 'kick') act = { k: 'kick', t: 0 };
        lastPose = ps;
      }
      const boxing = /^(fight|guard|jab|hook|upper|chg|kick|dizzy|exhaust)/.test(ps);
      bxK += ((boxing ? 1 : 0) - bxK) * Math.min(1, dt * 12);
      gdK += ((ps === 'guard' ? 1 : 0) - gdK) * Math.min(1, dt * 16);
      if (bxK > 0.01) {
        for (const [a, sd] of [[L, -1], [R, 1]]) {
          const tx = sd * (0.2 - gdK * 0.09), ty = -0.2 + gdK * 0.1, tz = -0.55 + gdK * 0.12;
          a.position.x += (tx - a.position.x) * bxK; a.position.y += (ty - a.position.y) * bxK; a.position.z += (tz - a.position.z) * bxK;
        }
        const cm = /^chg(-?1)$/.exec(ps);
        if (cm) { const a = +cm[1] > 0 ? R : L, sd = +cm[1]; a.position.x += sd * 0.16; a.position.y -= 0.1; a.position.z += 0.2; a.position.x += Math.sin(t * 60) * 0.008; a.position.y += Math.cos(t * 53) * 0.008; }
      }
      // 책상 게임: 카드를 내거나 알을 둘 때 오른손을 앞 아래(책상 쪽)로 뻗는다
      dealK += ((ps === 'deal' ? 1 : 0) - dealK) * Math.min(1, dt * 14);
      if (dealK > 0.01) { R.position.z -= dealK * 0.3; R.position.y -= dealK * 0.06; R.position.x -= dealK * 0.06; R.rotation.x -= dealK * 0.5; }
      // 쓰다듬기: 오른손이 아래 고양이 머리에 닿아 앞(등) 쪽으로 쓸고, 들어서 돌아온다
      petT = ps === 'pet' || ps === 'petC' ? petT + dt : 0;
      if (petT > 0) {
        const c = (petT % 2) / 2, u = Math.min(1, petT * 4);
        let ext, low;
        if (c < 0.15) { ext = 0; low = c / 0.15; }
        else if (c < 0.7) { const q = (c - 0.15) / 0.55; ext = q * q * (3 - 2 * q); low = 1; }
        else { const q = (c - 0.7) / 0.3; ext = 1 - q; low = 1 - Math.sin(q * Math.PI) * 0.9; }
        R.position.x += (0.04 - R.position.x) * u; R.position.y += (-0.3 - low * 0.2 + ext * 0.04 - R.position.y) * u; R.position.z += (-0.6 - ext * 0.45 - R.position.z) * u;
        R.rotation.x = 0.1 + low * 0.5 * u; L.position.y -= 0.1 * u;
      }
      // 과일 먹기: 오른손이 입 앞으로 올라와 세 번 들썩인다
      if (ps === 'hold') { R.position.x += (0.12 - R.position.x) * 0.2; R.position.y += (-0.2 - R.position.y) * 0.2; R.position.z += (-0.45 - R.position.z) * 0.2; }
      if (ps === 'eat') { const b = Math.max(0, Math.sin(t * Math.PI * 4)); R.position.x += (0.03 - R.position.x) * 0.3; R.position.y += (-0.12 - b * 0.03 - R.position.y) * 0.3; R.position.z += (-0.3 + b * 0.05 - R.position.z) * 0.3; }
      // 콘서트 박수: 두 손이 가운데에서 맞부딪친다
      if (ps === 'clap' || ps === 'emo:clap') { clapT += dt; const b = Math.abs(Math.sin(clapT * Math.PI / 0.26)); L.position.set(-0.04 - (1 - b) * 0.16, -0.2, -0.42); R.position.set(0.04 + (1 - b) * 0.16, -0.2, -0.42); L.rotation.set(0.1, -0.9, 0); R.rotation.set(0.1, 0.9, 0); }
      else clapT = 0;
      // 이모트: 춤은 두 손이 번갈아 위아래, 나머지는 오른손을 화면 가운데 쪽으로 들어 손가락을 보인다, 목긋기는 아래에서 옆으로 긋는다
      const em = ps.startsWith('emo:') ? ps.slice(4) : '';
      if (em !== emK) { emK = em; emT = 0; } else emT += dt;
      const ein = Math.min(1, emT / 0.2);
      digit.visible = false; R.userData.hand.visible = true; g.position.x = 0;
      if (em === 'dance') { // 박에 맞춰 내려앉고 걸음 반대로 느슨하게, 8박마다 두 손을 위로
        const bt = emT / 0.545, ph = bt - Math.floor(bt), dip = 0.5 + 0.5 * Math.cos(2 * Math.PI * (ph - 0.18)), w = Math.tanh(2.4 * Math.sin(Math.PI * bt)) / Math.tanh(2.4);
        const i = Math.floor(bt) % 8, raise = i >= 6 ? Math.sin(Math.min(1, (bt % 8 - 6) / 2) * Math.PI) : 0;
        L.position.y += -0.05 * dip + 0.08 * w + raise * 0.3; R.position.y += -0.05 * dip - 0.08 * w + raise * 0.3;
        L.position.x += -0.03 + 0.05 * w - raise * 0.08; R.position.x += 0.03 + 0.05 * w + raise * 0.08; L.position.z -= 0.05 * raise; R.position.z -= 0.05 * raise;
        g.position.y = -0.02 * dip; g.position.x = -0.015 * w; }
      else if (em === 'middle' || em === 'up' || em === 'down') {
        const ty = em === 'down' ? -0.1 : -0.04, tz = em === 'middle' ? -0.5 : -0.55;
        R.position.x += ((em === 'middle' ? 0.05 : 0.1) - R.position.x) * ein; R.position.y += (ty - R.position.y) * ein; R.position.z += (tz - R.position.z) * ein;
        digit.visible = true; R.userData.hand.visible = false; digit.geometry = fistGeo(gestureOf(em), -1, tone);
        digit.position.copy(R.position); digit.position.y -= 0.03; digit.position.z += 0.03; digit.quaternion.copy(ORIENT.first[em]); digit.scale.setScalar(1.6 * (0.6 + 0.4 * ein));
      } else if (em === 'throat') { const u = Math.min(1, Math.max(0, (emT - 0.4) / 0.35)), q = u * u * (3 - 2 * u); R.position.set(-0.22 + q * 0.5, -0.3, -0.42); R.rotation.set(0.1, 0, Math.PI / 2 * 0.6); }
      const ck = /^chalk(\d)(d?)$/.exec(ps);
      chalk.visible = !!ck;
      if (ck) { chalk.material.color.set(['#f4f4ee', '#f59ab6', '#f3d36b', '#6d6d6d'][+ck[1]] || '#fff'); chalk.scale.set(+ck[1] === 3 ? 3 : 1, 1, +ck[1] === 3 ? 0.6 : 1); if (ck[2]) { R.position.z -= 0.08; R.position.x += Math.sin(t * 14) * 0.02; R.position.y += Math.cos(t * 14) * 0.02; } }
      foot.visible = false;
      if (act) {
        act.t += dt; const k = act.t;
        if (act.k === 'kick') {
          const D = 0.5, u = k / D; if (u >= 1) act = null;
          else {
            const up = u < 0.3 ? 0 : Math.sin(Math.min(1, (u - 0.3) / 0.7) * Math.PI);
            foot.visible = up > 0.02;
            foot.position.set(0.12, -0.75 + up * 0.55, -0.75 - up * 0.25); foot.rotation.set(-0.6 + up * 0.5, 0.15, 0);
            L.position.y -= up * 0.08; R.position.y -= up * 0.12; R.position.x += up * 0.12; // 차는 동안 손은 옆으로
            g.position.y = u < 0.3 ? -Math.sin(u / 0.3 * Math.PI) * 0.03 : 0;
          }
        } else {
          const D = act.k === 'jab' ? 0.26 : 0.38, u = k / D; if (u >= 1) act = null;
          else {
            const a = act.sd > 0 ? R : L, sd = act.sd, e = Math.sin(u * Math.PI);
            if (act.k === 'jab') { a.position.x += (sd * 0.03 - a.position.x) * e; a.position.y += 0.08 * e; a.position.z -= 0.55 * e; a.rotation.z = -sd * 0.3 * e; }
            else if (act.k === 'hook') {
              const ang = -sd * (1.2 - u * 2.2); // 옆 바깥에서 가운데를 지나 반대쪽으로
              a.position.x = Math.sin(ang) * 0.55 * e + a.position.x * (1 - e); a.position.z += (-Math.cos(ang) * 0.75 - a.position.z) * e; a.position.y += 0.1 * e;
              a.rotation.z = sd * 1.1 * e;
            } else { a.position.y += 0.35 * e; a.position.z -= 0.3 * e; a.position.x += (sd * 0.03 - a.position.x) * e; }
            a.scale.setScalar(1 + e * 0.15);
          }
        }
      } else if (em !== 'dance') g.position.y = 0;
      if (st.recoil) { L.position.z += st.recoil; R.position.z += st.recoil; L.position.y += st.recoil * 0.4; R.position.y += st.recoil * 0.4; } // 맞힌 반동
      if (!act) { L.scale.setScalar(1); R.scale.setScalar(1); L.rotation.z = 0; R.rotation.z = 0; }
    },
  };
}
