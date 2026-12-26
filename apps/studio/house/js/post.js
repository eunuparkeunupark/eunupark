// House — 3D 후처리(좋은 기기에서만): 장면 → GTAO(가구 밑·벽 모서리·책 사이가 자연스럽게 어두워짐) → 톤매핑·색 공간
import * as THREE from '../vendor/three.module.min.js';
import { EffectComposer } from '../vendor/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/postprocessing/RenderPass.js';
import { GTAOPass } from '../vendor/postprocessing/GTAOPass.js';
import { OutputPass } from '../vendor/postprocessing/OutputPass.js';

export function createPost(R, scene, cam) {
  const s = R.getDrawingBufferSize(new THREE.Vector2());
  const comp = new EffectComposer(R, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: 4 }));
  comp.renderTarget1.samples = 0; // 장면은 renderTarget2(계단 없애기 4배)에만 그린다. 그늘을 섞는 쪽은 화면 한 장짜리라 필요 없다
  comp.addPass(new RenderPass(scene, cam));
  const ao = new GTAOPass(scene, cam, s.x, s.y, {}, { radius: 0.45, distanceExponent: 1.4, thickness: 0.4, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
  // 유리·얇은 커튼 같은 투명한 면과 선은 그늘 계산에서 뺀다
  const hid = new Map();
  ao.overrideVisibility = () => { scene.traverse((o) => { if (o.visible && (o.isPoints || o.isLine || (o.isMesh && o.material.transparent))) { hid.set(o, 1); o.visible = false; } }); };
  ao.restoreVisibility = () => { for (const o of hid.keys()) o.visible = true; hid.clear(); };
  // 물체 가장자리에서 그늘 값이 튀어 검은 점이 찍히므로 이웃 넷을 섞고 바닥값을 둔다
  ao.blendMaterial.fragmentShader = `uniform float intensity; uniform sampler2D tDiffuse; varying vec2 vUv;
    float at(vec2 o) { float v = texture2D(tDiffuse, vUv + o).r; return v >= 0.42 ? min(v, 1.0) : (v > 0.05 ? 0.42 : 1.0); }
    void main() { vec2 p = 0.75 / vec2(textureSize(tDiffuse, 0)); float v = (at(p) + at(-p) + at(vec2(p.x, -p.y)) + at(vec2(-p.x, p.y))) * 0.25; gl_FragColor = vec4(vec3(mix(1.0, v, intensity)), 1.0); }`;
  comp.addPass(ao); comp.addPass(new OutputPass()); let w = s.x, h = s.y;
  return { render(on = true) { comp.writeBuffer = comp.renderTarget1; comp.readBuffer = comp.renderTarget2; ao.enabled = on; R.getDrawingBufferSize(s); if (s.x !== w || s.y !== h) { w = s.x; h = s.y; comp.setPixelRatio(1); comp.setSize(w, h); } const g = ao.gtaoMaterial.uniforms, q = ao.pdMaterial.uniforms; g.cameraProjectionMatrix.value.copy(cam.projectionMatrix); g.cameraProjectionMatrixInverse.value.copy(cam.projectionMatrixInverse); q.cameraProjectionMatrixInverse.value.copy(cam.projectionMatrixInverse); /* Eyes 로 화각이 바뀐다 */ comp.render(); } };
}
