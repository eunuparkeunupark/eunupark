// 물 효과: 첨벙 물방울(풀 재사용), 수면에 퍼지는 고리, 젖은 몸에서 떨어지는 물방울.
import * as THREE from 'three';

export function createWater(scene) {
  const N = 220, RINGS = 16;
  const dropGeo = new THREE.SphereGeometry(0.035, 6, 5);
  const dropMat = new THREE.MeshStandardMaterial({ color: '#cfe9fb', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 });
  const drops = new THREE.InstancedMesh(dropGeo, dropMat, N);
  drops.frustumCulled = false; drops.count = N;
  const D = Array.from({ length: N }, () => ({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, floorY: 0, s: 1 }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3();
  scene.add(drops);
  let di = 0;
  const ringGeo = new THREE.RingGeometry(0.85, 1, 32).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false; scene.add(m); return { m, life: 0, max: 1 };
  });
  let ri = 0;
  function drop(x, y, z, vx, vy, vz, floorY = 0, s = 1) {
    const d = D[di]; di = (di + 1) % N;
    Object.assign(d, { life: 1.6, x, y, z, vx, vy, vz, floorY, s });
  }
  return {
    // 첨벙: n 개, 세기 spd
    burst(x, y, z, n = 18, spd = 2.6, floorY = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = (0.3 + Math.random() * 0.7) * spd * 0.45;
        drop(x, y, z, Math.cos(a) * r, spd * (0.6 + Math.random() * 0.6), Math.sin(a) * r, floorY, 0.8 + Math.random() * 0.6);
      }
    },
    // 털기: 몸 높이에서 옆으로 사방
    spray(x, y, z, n = 30, floorY = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = 1.6 + Math.random() * 2.2, h = y + 0.4 + Math.random() * 1.2;
        drop(x + Math.cos(a) * 0.25, h, z + Math.sin(a) * 0.25, Math.cos(a) * r, 0.5 + Math.random() * 1.5, Math.sin(a) * r, floorY, 0.6 + Math.random() * 0.5);
      }
    },
    drip(x, y, z, floorY = 0) { drop(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4, 0, -0.2, 0, floorY, 0.55); },
    ring(x, y, z, size = 1) { const r = rings[ri]; ri = (ri + 1) % RINGS; r.life = r.max = 0.9 + size * 0.3; r.size = size; r.m.position.set(x, y + 0.01, z); r.m.visible = true; },
    update(dt) {
      for (let i = 0; i < N; i++) {
        const d = D[i];
        if (d.life > 0) {
          d.life -= dt; d.vy -= 9.8 * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
          if (d.y < d.floorY) d.life = 0;
        }
        const s = d.life > 0 ? d.s : 0;
        M.compose(V.set(d.x, d.life > 0 ? d.y : -99, d.z), Q, S.set(s, s * 1.3, s));
        drops.setMatrixAt(i, M);
      }
      drops.instanceMatrix.needsUpdate = true;
      for (const r of rings) {
        if (r.life <= 0) { r.m.visible = false; continue; }
        r.life -= dt; const u = 1 - r.life / r.max;
        r.m.scale.setScalar(0.2 + u * 1.4 * r.size); r.m.material.opacity = (1 - u) * 0.55;
      }
    },
  };
}
