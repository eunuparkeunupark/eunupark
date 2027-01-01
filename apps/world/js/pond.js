// 연못(map.js 의 POND): 세모 면 물·바닥·각진 테두리 돌·연잎·갈대. 오리는 map.js. 판정(pondDist, rim 0.75·top 0.3)은 map·main 쪽.
import * as THREE from 'three';
import { mk, lit, at, rng, floor } from './gfx.js';
import { Patch, waterDisc, waterMat, waterT } from './parkkit.js';

export function buildPond({ POND, pondR, depth, add, live, updaters }) {
  const R = rng(77);
  // ── 물: 세모 면 물결(parkkit.js) ──
  const w = new THREE.Mesh(waterDisc(POND.rx, POND.rz, { rings: 8, seg: 36 }), waterMat()); w.position.set(POND.x, 0.05, POND.z); w.receiveShadow = true; w.name = 'live-pond'; w.renderOrder = 2;
  live(w);
  updaters.push((t) => { waterT.value = t; });

  // ── 물 아래: 진흙 바닥 + 둘레 벽 ──
  const shape = new THREE.Shape(); shape.absellipse(0, 0, POND.rx, POND.rz, 0, Math.PI * 2);
  const bed = floor(new THREE.ShapeGeometry(shape, 64), lit('#5b8f8a'), depth); bed.position.x = POND.x; bed.position.z = POND.z; add(bed);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, -depth, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#7d8a6a', roughness: 1, side: THREE.BackSide }));
  wall.scale.set(POND.rx, 1, POND.rz); wall.position.set(POND.x, depth / 2, POND.z); add(wall);

  // ── 테두리 돌(회색) ──
  const greys = ['#a39b8f', '#b5ada0', '#938b80', '#c2baac', '#9a9488'], L = new Patch(77);
  const per = 2 * Math.PI * Math.sqrt((POND.rx ** 2 + POND.rz ** 2) / 2);
  const rock = (a, off, sx, sy, sz, y, tilt) => {
    const c = Math.cos(a), s = Math.sin(a), rr = pondR(c, s) + off;
    R(); const col = greys[Math.floor(R() * greys.length)], ry = -a + Math.PI / 2 + (R() - 0.5) * 0.5; R();
    L.rock(1, col, POND.x + c * rr, y, POND.z + s * rr, [sx * 1.15, sy * 1.15, sz * 1.15], ry);
  };
  // 큰 판석: 둘레를 따라 0.55m 마다, 물 쪽으로 살짝 기움(꼭대기 ≈ 0.3m)
  const n = Math.round(per / 0.55);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.01; rock(a, 0.42 + R() * 0.1, 0.36 + R() * 0.12, 0.22 + R() * 0.05, 0.3 + R() * 0.1, 0.06, -0.08 - R() * 0.08); }
  // 물가 작은 돌(반쯤 잠김) + 바깥 잔돌
  for (let i = 0; i < n * 1.2; i++) { const a = R() * Math.PI * 2; rock(a, 0.05 + R() * 0.12, 0.14 + R() * 0.12, 0.12 + R() * 0.06, 0.12 + R() * 0.1, 0.02, (R() - 0.5) * 0.3); }
  for (let i = 0; i < n * 0.6; i++) { const a = R() * Math.PI * 2; rock(a, 0.85 + R() * 0.25, 0.1 + R() * 0.1, 0.07 + R() * 0.04, 0.1 + R() * 0.08, 0.0, (R() - 0.5) * 0.3); }

  add(L.mesh());

  // ── 연잎(몇 무더기, 일부 분홍 꽃) ──
  const padM = [lit('#5b9e4a'), lit('#6fb04a'), lit('#8cc152')];
  const petal = lit('#f3b6c8', { flat: false, rough: 0.6 }), petal2 = lit('#fbe1ea', { flat: false, rough: 0.6 }), heart = lit('#f2c94c', { flat: false, rough: 0.6 });
  const padGeo = new THREE.CircleGeometry(1, 8, 0.4, Math.PI * 2 - 0.7), petalGeo = new THREE.SphereGeometry(1, 8, 6);
  for (const [fa, fr, cnt] of [[0.6, 0.62, 9], [2.2, 0.55, 7], [3.7, 0.7, 10], [5.1, 0.5, 6]]) {
    const cx = Math.cos(fa) * POND.rx * fr, cz = Math.sin(fa) * POND.rz * fr;
    for (let k = 0; k < cnt; k++) {
      const x = POND.x + cx + (R() - 0.5) * 3.2, z = POND.z + cz + (R() - 0.5) * 2.2, rad = 0.22 + R() * 0.22;
      const p = mk(padGeo, padM[k % 3], { cast: false }); p.rotation.set(-Math.PI / 2, 0, R() * 6.28); p.scale.setScalar(rad);
      add(at(p, x, 0.058 + R() * 0.004, z));
      if (R() < 0.3) { // 꽃
        const f = new THREE.Group(); f.position.set(x + (R() - 0.5) * rad * 0.6, 0.07, z + (R() - 0.5) * rad * 0.6);
        for (let j = 0; j < 8; j++) { const q = mk(petalGeo, j % 2 ? petal : petal2, { cast: false }); const b = (j / 8) * Math.PI * 2; q.scale.set(0.028, 0.02, 0.06); q.position.set(Math.cos(b) * 0.05, 0.03, Math.sin(b) * 0.05); q.rotation.set(0, -b + Math.PI / 2, 0); q.rotateX(-0.6); f.add(q); }
        const hc = mk(petalGeo, heart, { cast: false }); hc.scale.set(0.025, 0.02, 0.025); f.add(at(hc, 0, 0.05, 0));
        add(f);
      }
    }
  }

  // ── 갈대·부들(물가 안쪽 무더기) ──
  const reedM = [lit('#7cb850'), lit('#9bbf5a'), lit('#5b9e4a')], tailM = lit('#5a3b22', { flat: false, rough: 0.9 });
  const blade = new THREE.ConeGeometry(0.035, 1, 3); blade.translate(0, 0.5, 0);
  const cat = new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6);
  for (const a0 of [0.25, 1.4, 2.75, 3.25, 4.4, 5.6]) {
    const c = Math.cos(a0), s = Math.sin(a0), rr = pondR(c, s) - 0.35, x0 = POND.x + c * rr, z0 = POND.z + s * rr;
    for (let k = 0; k < 16; k++) {
      const x = x0 + (R() - 0.5) * 1.4, z = z0 + (R() - 0.5) * 0.7, h = 0.8 + R() * 0.7;
      const b = mk(blade, reedM[k % 3], { cast: k % 3 === 0 }); b.scale.set(1, h, 1); b.rotation.set((R() - 0.5) * 0.35, 0, (R() - 0.5) * 0.35);
      add(at(b, x, -0.1, z));
      if (k % 4 === 0) { const t = mk(cat, tailM); t.rotation.copy(b.rotation); const up = new THREE.Vector3(0, h - 0.18, 0).applyEuler(b.rotation); add(at(t, x + up.x, -0.1 + up.y, z + up.z)); }
    }
  }

  return { night() {} };
}
