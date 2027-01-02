// A white line round whatever the cross in the middle rests on: its shape goes into the stencil, then eight copies a few pixels off are drawn white wherever the shape itself is not.
import * as THREE from 'three';

/** one piece of it, where it stands in the world; from, count = only that part of the corners */
export interface Part { g: THREE.BufferGeometry; m: THREE.Matrix4; from?: number; count?: number }
const COPIES = 8, WIDE = 2.6 /* css pixels */;

export function makeOutline(scene: THREE.Scene) {
  const px = { value: new THREE.Vector2() }, main = 'void main(){ gl_FragColor = vec4(1.0); }', still = new THREE.Matrix4();
  const mask = new THREE.ShaderMaterial({ vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: main, side: THREE.DoubleSide, colorWrite: false, depthWrite: false, depthTest: false, transparent: true, stencilWrite: true, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp });
  const line = new THREE.ShaderMaterial({ uniforms: { px }, vertexShader: `uniform vec2 px; void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); float a = float(gl_InstanceID) * ${(6.2832 / COPIES).toFixed(4)}; p.xy += vec2(cos(a), sin(a)) * px * p.w; p.z -= 0.0004 * p.w; gl_Position = p; }`, fragmentShader: main, side: THREE.DoubleSide, depthWrite: false, transparent: true, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
  const pool: { a: THREE.Mesh; b: THREE.InstancedMesh }[] = [], bits = new WeakMap<object, THREE.BufferGeometry>();
  const grow = () => { const g = new THREE.BufferGeometry(), a = new THREE.Mesh(g, mask), b = new THREE.InstancedMesh(g, line, COPIES); for (let i = 0; i < COPIES; i++) b.setMatrixAt(i, still); for (const o of [a, b]) { o.matrixAutoUpdate = false; o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.visible = false; scene.add(o); } a.renderOrder = 90; b.renderOrder = 91; const p = { a, b }; pool.push(p); return p; };
  /** the same corners, but only some of them */
  const bit = (p: Part) => { if (p.count === undefined) return p.g; const at = p.g.attributes.position; let g = bits.get(at); if (!g) bits.set(at, (g = new THREE.BufferGeometry().setAttribute('position', at))); g.setDrawRange(p.from!, p.count); return g; };
  let shown = 0;
  return {
    get on() { return shown > 0; },
    /** round these; nothing = no line. w, h = the size of the picture in css pixels */
    draw(parts: Part[], w: number, h: number) {
      px.value.set((WIDE * 2) / w, (WIDE * 2) / h); parts.forEach((p, i) => { const { a, b } = pool[i] ?? grow(); a.geometry = b.geometry = bit(p); a.matrix.copy(p.m); b.matrix.copy(p.m); a.matrixWorldNeedsUpdate = b.matrixWorldNeedsUpdate = true; a.visible = b.visible = true; }); for (let i = parts.length; i < shown; i++) pool[i].a.visible = pool[i].b.visible = false; shown = parts.length;
    },
  };
}
/** every mesh of a figure that can be seen */
export function partsOf(root: THREE.Object3D, out: Part[] = []): Part[] { root.updateWorldMatrix(true, true); const go = (o: THREE.Object3D) => { if (!o.visible) return; if (o instanceof THREE.Mesh && o.geometry.attributes.position) out.push({ g: o.geometry, m: o.matrixWorld }); o.children.forEach(go); }; go(root); return out; }
