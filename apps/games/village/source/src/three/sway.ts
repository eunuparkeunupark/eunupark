// Wind: instanced plants whose tops bend with time (vertex shader), so fields ripple.
import * as THREE from 'three';
import { rng, toon } from './kit';

export const wind = { value: 0 };

/** material whose vertices bend more the higher they are (local y from 0..height) */
export function swayMaterial(color: string, height: number, amount = 0.07) {
  const m = toon({ color, roughness: 0.8, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       #ifdef USE_INSTANCING
         vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
       #else
         vec3 ip = vec3(0.0);
       #endif
       float hh = clamp(position.y / ${height.toFixed(3)}, 0.0, 1.0);
       hh *= hh;
       float ph = uWind * 1.9 + ip.x * 1.3 + ip.z * 0.9;
       transformed.x += (sin(ph) * 0.8 + sin(ph * 2.3) * 0.2 + 0.35) * ${amount.toFixed(3)} * hh;
       transformed.z += cos(ph * 0.8) * ${(amount * 0.45).toFixed(3)} * hh;`,
    );
  };
  m.customProgramCacheKey = () => `sway-${height}-${amount}`;
  return m;
}

let wheatGeo: THREE.BufferGeometry | null = null;
/** one rice/wheat stalk: thin stem + a drooping grain head */
function stalkGeometry() {
  if (wheatGeo) return wheatGeo;
  const stem = new THREE.CylinderGeometry(0.012, 0.016, 0.3, 4);
  stem.translate(0, 0.15, 0);
  const head = new THREE.CylinderGeometry(0.03, 0.016, 0.14, 5);
  head.translate(0, 0.36, 0);
  const leaf = new THREE.ConeGeometry(0.02, 0.16, 3);
  leaf.rotateZ(0.6); leaf.translate(0.04, 0.1, 0);
  wheatGeo = mergeGeoms([stem, head, leaf]);
  return wheatGeo;
}

function mergeGeoms(list: THREE.BufferGeometry[]) {
  const parts = list.map((g) => g.toNonIndexed());
  const total = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of parts) {
    pos.set(g.attributes.position.array as Float32Array, o * 3);
    nor.set(g.attributes.normal.array as Float32Array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

const wheatMat = swayMaterial('#F0B640', 0.43, 0.07);
const wheatMat2 = swayMaterial('#E69138', 0.43, 0.07);

/** a field of swaying stalks covering size×size, in tidy rows with jitter */
export function wheatField(size: number, rows: number, perRow: number, seed: number) {
  const r = rng(seed);
  const g = new THREE.Group();
  const n = rows * perRow;
  const m1 = new THREE.InstancedMesh(stalkGeometry(), wheatMat, Math.ceil(n / 2));
  const m2 = new THREE.InstancedMesh(stalkGeometry(), wheatMat2, Math.floor(n / 2));
  const t = new THREE.Object3D();
  let a = 0, b = 0;
  for (let i = 0; i < rows; i++) for (let j = 0; j < perRow; j++) {
    const x = -size / 2 + ((j + 0.5) / perRow) * size + (r() - 0.5) * 0.05;
    const z = -size / 2 + ((i + 0.5) / rows) * size + (r() - 0.5) * 0.04;
    t.position.set(x, 0, z);
    t.rotation.set((r() - 0.5) * 0.2, r() * Math.PI * 2, (r() - 0.5) * 0.2);
    t.scale.setScalar(0.8 + r() * 0.4);
    t.updateMatrix();
    if ((i + j) % 2 === 0 && a < m1.count) m1.setMatrixAt(a++, t.matrix); else m2.setMatrixAt(b++, t.matrix);
  }
  m1.count = a; m2.count = b;
  for (const m of [m1, m2]) { m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}

/** generic instanced bush/plant clump with sway, e.g. grass tufts */
export function tufts(size: number, n: number, seed: number, color = '#4E9A4A') {
  const geo = new THREE.ConeGeometry(0.025, 0.1, 3);
  geo.translate(0, 0.06, 0);
  const m = new THREE.InstancedMesh(geo, swayMaterial(color, 0.12, 0.03), n);
  const r = rng(seed), t = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    t.position.set((r() - 0.5) * size, 0, (r() - 0.5) * size);
    t.rotation.set(0, r() * 6.28, (r() - 0.5) * 0.4);
    t.scale.setScalar(0.7 + r() * 0.8);
    t.updateMatrix(); m.setMatrixAt(i, t.matrix);
  }
  m.receiveShadow = true;
  return m;
}
