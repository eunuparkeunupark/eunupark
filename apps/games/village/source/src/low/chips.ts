// Bits that fly off what you hit: shared by the veins in the mine and the trees.
import * as THREE from 'three';
import { ground } from './land';

export function makeChips(parent: THREE.Object3D, N = 48) {
  const mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.11, 0), new THREE.MeshLambertMaterial({ flatShading: true }), N), bits = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 9 })), o = new THREE.Object3D(), c = new THREE.Color(); let next = 0, busy = true;
  mesh.frustumCulled = false; parent.add(mesh);
  return {
    /** n bits from a spot, thrown towards (ux, uz) */
    burst(x: number, y: number, z: number, ux: number, uz: number, n: number, colors: string[]) {
      for (let i = 0; i < n; i++) { const b = bits[next], k = next; next = (next + 1) % N; b.p.set(x, y, z); b.v.set(ux * 1.6 + (Math.random() - 0.5) * 3.4, 2 + Math.random() * 2.6, uz * 1.6 + (Math.random() - 0.5) * 3.4); b.t = 0; mesh.setColorAt(k, c.set(colors[i % colors.length])); }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; busy = true;
    },
    update(dt: number) {
      if (!busy) return; busy = false;
      bits.forEach((b, i) => {
        if (b.t < 1.2) { busy = true; b.t += dt; b.v.y -= 12 * dt; b.p.addScaledVector(b.v, dt); const f = ground(b.p.x, b.p.z) + 0.06; if (b.p.y < f) { b.p.y = f; b.v.multiplyScalar(0.4); b.v.y = Math.abs(b.v.y); } }
        o.position.copy(b.p); o.rotation.set(b.t * 9 + i, b.t * 7, i); o.scale.setScalar(b.t < 1.2 ? 1 - Math.max(0, b.t - 0.8) / 0.4 : 0.001); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
