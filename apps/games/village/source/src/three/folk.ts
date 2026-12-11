// Village folk built like the design's character: big round white head, dot eyes, trapezoid body,
// round hands at the sides and flat oval feet. Height ≈ 0.9 before scaling.
import * as THREE from 'three';
import { ball, box, checkTexture, mat, shadowy, toon } from './kit';

export interface Folk {
  root: THREE.Group;
  body: THREE.Group; // bobs / leans
  head: THREE.Group;
  armL: THREE.Group; armR: THREE.Group; // pivots at the shoulders
  footL: THREE.Object3D; footR: THREE.Object3D;
}
export interface FolkOpts {
  torso?: string; // body color
  check?: boolean; // red check overalls
  hair?: 'none' | 'curly' | 'bandana' | 'bob' | 'side' | 'beret';
  beard?: boolean;
  mustache?: boolean; // waxed artist's mustache
  glasses?: boolean;
}

const smooth = (c: string) => mat(c, { flat: false, rough: 0.55 });

export function makeFolk(o: FolkOpts = {}): Folk {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const footL = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 6), smooth('#FFFFFF')));
  footL.scale.set(1.05, 0.38, 1.5); footL.position.set(-0.09, 0.035, 0.03);
  const footR = footL.clone(); footR.position.x = 0.09;
  root.add(footL, footR);

  const torsoMat = o.check
    ? toon({ map: checkTexture() })
    : smooth(o.torso ?? '#FFFFFF');
  const torso = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.38, 16), torsoMat));
  torso.position.y = 0.25;
  body.add(torso);
  if (o.check) { // white shirt at the top + straps
    const shirt = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.1, 16), smooth('#FFFFFF')));
    shirt.position.y = 0.39; body.add(shirt);
    for (const x of [-0.05, 0.05]) body.add(box(0.025, 0.12, 0.02, '#9E0000', [x, 0.33, 0.1]));
  }

  const arm = (side: number) => {
    const p = new THREE.Group(); p.position.set(side * 0.13, 0.4, 0);
    const hand = ball(0.06, '#FFFFFF', [side * 0.07, -0.14, 0.01], 2);
    hand.material = smooth('#FFFFFF');
    p.add(hand);
    body.add(p);
    return p;
  };
  const armL = arm(-1), armR = arm(1);

  const head = new THREE.Group(); head.position.y = 0.66;
  const skull = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.21, 20, 14), smooth('#FFFFFF')));
  head.add(skull);
  for (const x of [-0.075, 0.075]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), mat('#111111', { flat: false, rough: 0.3 }));
    e.position.set(x, 0.02, 0.19); e.scale.set(1, 1.1, 0.5); head.add(e);
  }
  if (o.glasses) { // thin round frames sitting on the face, with temples going back over the ears
    const fm = mat('#2B2B33', { flat: false, rough: 0.35 });
    const lens = new THREE.MeshStandardMaterial({ color: '#CFE6FF', transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2 });
    for (const x of [-0.078, 0.078]) {
      const f = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.009, 8, 28), fm);
      f.position.set(x, 0.02, 0.212); f.rotation.y = x * 1.6; head.add(f);
      const l = new THREE.Mesh(new THREE.CircleGeometry(0.052, 24), lens);
      l.position.set(x, 0.02, 0.214); l.rotation.y = x * 1.6; head.add(l);
      const tmp = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.17), fm);
      tmp.position.set(Math.sign(x) * 0.152, 0.035, 0.12); tmp.rotation.y = Math.sign(x) * -0.35; head.add(tmp);
    }
    const bridge = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 6, 10, Math.PI), fm);
    bridge.position.set(0, 0.03, 0.222); head.add(bridge);
  }
  if (o.hair === 'bob' || o.hair === 'side') { // neat cap of hair over the crown and back, clear of the face
    const bob = o.hair === 'bob';
    const hm = toon({ color: bob ? '#6B3A22' : '#3B2A1E', roughness: 0.6, side: THREE.DoubleSide });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.226, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), hm);
    cap.rotation.x = -0.32; cap.position.y = 0.012; head.add(shadowy(cap));
    // back drape, open at the front (front is +z: phi = π/2)
    const len = bob ? 0.8 : 0.62;
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.232, 28, 16, Math.PI / 2 + 1.05, Math.PI * 2 - 2.1, 0, Math.PI * len), hm);
    back.position.y = 0.004; head.add(shadowy(back));
    if (bob) {
      for (const x of [-1, 1]) { // rounded ends curling in at the jaw
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), hm);
        tip.scale.set(0.7, 0.9, 1.2); tip.position.set(x * 0.19, -0.1, 0.02); head.add(shadowy(tip));
      }
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), hm); bun.position.set(0, 0.2, -0.13); head.add(shadowy(bun));
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 16), mat('#F2C94C', { flat: false })); tie.position.set(0, 0.17, -0.1); tie.rotation.x = 0.9; head.add(tie);
    } else { // side part: a swoop over the forehead
      const sw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), hm); sw.scale.set(1.3, 0.45, 0.9); sw.position.set(0.06, 0.19, 0.1); sw.rotation.z = -0.3; head.add(shadowy(sw));
    }
  }
  if (o.hair === 'curly') {
    const hm = mat('#5E3726', { flat: false });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), hm);
      puff.position.set(Math.cos(a) * 0.17, 0.1 + Math.sin(a * 3) * 0.02 + (Math.sin(a) < 0 ? 0.04 : 0), Math.sin(a) * 0.15 - 0.03);
      head.add(shadowy(puff));
    }
    for (const [x, z] of [[-0.06, 0.06], [0.07, 0.02], [0, -0.06]]) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), hm); t.position.set(x, 0.17, z); head.add(shadowy(t)); }
    for (const x of [-0.17, 0.17]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), hm); s.position.set(x, -0.05, -0.05); s.scale.y = 1.5; head.add(shadowy(s)); }
  }
  if (o.hair === 'bandana') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.215, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), mat('#0B5394', { flat: false }));
    cap.position.y = 0.02; head.add(shadowy(cap));
    const knot = new THREE.Group(); knot.position.set(0.16, 0.08, -0.12);
    for (const [ry, rz] of [[0.5, 0.6], [0.2, -0.3]]) {
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#0B5394'));
      tail.scale.set(1.6, 0.6, 0.6); tail.position.set(0.05, 0, 0); tail.rotation.set(0, ry, rz);
      knot.add(shadowy(tail));
    }
    head.add(knot);
  }
  if (o.hair === 'beret') { // red beret tilted to one side, with a little stalk on top
    const bm = mat('#C8141C', { flat: false, rough: 0.8 });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 10), bm);
    b.scale.set(1.18, 0.38, 1.12); b.position.set(0.03, 0.17, -0.01); b.rotation.z = -0.22; head.add(shadowy(b));
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 24), bm); band.rotation.x = Math.PI / 2; band.position.set(0.02, 0.13, 0); band.rotation.y = 0.2; head.add(band);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.05, 8), bm); st.position.set(0.02, 0.26, -0.01); head.add(shadowy(st));
  }
  if (o.mustache) { // handlebar mustache: two curled wings under the nose
    const mm = mat('#141414', { flat: false });
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 6, 14, Math.PI * 1.1), mm);
      w.position.set(sx * 0.05, -0.065, 0.2); w.rotation.set(0.2, sx * 0.4, sx > 0 ? Math.PI * 1.05 : -Math.PI * 0.15);
      head.add(w);
    }
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mm); mid.scale.set(1.8, 0.7, 0.7); mid.position.set(0, -0.05, 0.205); head.add(mid);
  }
  if (o.beard) {
    const bm = mat('#5E3726', { flat: false });
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.15 + (i / 6) * 0.7);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), bm);
      b.position.set(Math.cos(a) * 0.13, -0.1 - Math.sin(a) * 0.06, 0.13); head.add(shadowy(b));
    }
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bm); m.position.set(0, -0.06, 0.18); m.scale.set(1.6, 0.6, 0.7); head.add(m);
  }
  body.add(head);
  return { root, body, head, armL, armR, footL, footR };
}

/** walking cycle (phase in radians) or idle when speed is 0 */
export function stride(f: Folk, phase: number, moving: boolean, t: number) {
  if (moving) {
    const s = Math.sin(phase);
    f.footL.position.z = 0.03 + s * 0.09; f.footR.position.z = 0.03 - s * 0.09;
    f.footL.position.y = 0.035 + Math.max(0, -s) * 0.04; f.footR.position.y = 0.035 + Math.max(0, s) * 0.04;
    f.armL.rotation.x = s * 0.6; f.armR.rotation.x = -s * 0.6;
    f.body.position.y = Math.abs(Math.cos(phase)) * 0.045;
    f.body.rotation.z = Math.sin(phase) * 0.05;
  } else {
    f.footL.position.set(-0.09, 0.035, 0.03); f.footR.position.set(0.09, 0.035, 0.03);
    f.armL.rotation.x = 0; f.armR.rotation.x = 0;
    f.body.position.y = Math.sin(t * 2.2) * 0.008;
    f.body.rotation.z = 0;
    f.head.rotation.z = Math.sin(t * 1.3) * 0.04;
  }
}
