// Little green crosses that rise over whoever a wolf's armour is healing just now.
import * as THREE from 'three';
import { Lump } from '../low/kit';

const MAX = 48, EACH = 4;
export function makeCare(scene: THREE.Scene) {
  const m = new THREE.InstancedMesh(new Lump(3).box(0.13, 0.044, 0.044, '#8bf07a', { tint: 0 }).box(0.044, 0.13, 0.044, '#8bf07a', { tint: 0 }).geometry(), new THREE.MeshBasicMaterial({ vertexColors: true }), MAX), o = new THREE.Object3D(); m.frustumCulled = false; m.visible = false; scene.add(m);
  return (t: number, yaw: number, who: { x: number; y: number; z: number }[]) => {
    let n = 0; for (const w of who) for (let i = 0; i < EACH && n < MAX; i++) { const f = (t * 0.7 + i / EACH) % 1, a = i * 2.4 + Math.floor(t * 0.7 + i / EACH) * 1.7; o.position.set(w.x + Math.sin(a) * 0.45, w.y + 0.35 + f * 1.25, w.z + Math.cos(a) * 0.45); o.rotation.y = yaw; o.scale.setScalar(Math.sin(f * Math.PI)); o.updateMatrix(); m.setMatrixAt(n++, o.matrix); }
    m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true;
  };
}
