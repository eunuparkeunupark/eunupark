// Village(apps/games/village/source/src/three/grass.ts)에서 타입만 벗겨 옮긴 것. 그림체를 맞추려면 Village 쪽과 같이 고친다.
import * as THREE from "three";
import { rng } from "./kit.js";
import { wind } from "./sway.js";
let bladeGeo = null;
function bladeGeometry() {
  if (bladeGeo) return bladeGeo;
  const seg = 4, pos = [], col = [], nor = [], idx = [];
  const root = new THREE.Color("#24581F"), tip = new THREE.Color("#A6CC62");
  for (let i = 0; i <= seg; i++) {
    const v = i / seg, w = 0.5 * (1 - v) ** 0.9 + 0.02, bend = v * v * 0.35;
    const c = root.clone().lerp(tip, Math.pow(v, 1.3));
    for (const s of [-1, 1]) {
      pos.push(s * w, v, bend);
      col.push(c.r, c.g, c.b);
      const n = new THREE.Vector3(0, 1.6, -0.4 - bend).normalize();
      nor.push(n.x, n.y, n.z);
    }
    if (i < seg) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  bladeGeo = new THREE.BufferGeometry();
  bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  bladeGeo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  bladeGeo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  bladeGeo.setIndex(idx);
  return bladeGeo;
}
let bladeMat = null;
function bladeMaterial() {
  if (bladeMat) return bladeMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = "uniform float uWind;\n" + sh.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
       vec3 wp = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
       float hh = position.y * position.y;
       float gust = sin(uWind * 0.7 + wp.x * 0.35 - wp.z * 0.2) * 0.5 + 0.5;
       float ph = uWind * 2.6 + wp.x * 4.1 + wp.z * 3.3;
       transformed.x += (sin(ph) * 0.12 + gust * 0.22) * hh;
       transformed.z += cos(ph * 0.83) * 0.08 * hh;`
    );
  };
  const fs0 = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    fs0(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));
  };
  m.customProgramCacheKey = () => "grassblade";
  bladeMat = m;
  return m;
}
const TINTS = ["#FFFFFF", "#EAF4D6", "#D8E8BC", "#F3F0CC", "#CFE3C2"].map((c) => new THREE.Color(c));
function grassField(w, d, count, seed, height = 0.075, keep) {
  const r = rng(seed);
  const mesh = new THREE.InstancedMesh(bladeGeometry(), bladeMaterial(), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let n = 0;
  for (let tries = 0; n < count && tries < count * 4; tries++) {
    const x = (r() - 0.5) * w, z = (r() - 0.5) * d;
    if (keep && !keep(x, z)) continue;
    const h = height * (0.55 + r() * 0.9);
    e.set((r() - 0.5) * 0.35, r() * Math.PI * 2, (r() - 0.5) * 0.35);
    q.setFromEuler(e);
    s.set(h * (0.16 + r() * 0.1), h, h);
    p.set(x, 0, z);
    m.compose(p, q, s);
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n, TINTS[Math.floor(r() * TINTS.length)]);
    n++;
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.name = "grass";
  return mesh;
}
export {
  grassField
};
