// 그래픽 '상' 전용 후처리: 장면 → 블룸(해·가스등·켜진 창·조명탑이 번짐) → 톤매핑·색 공간(OutputPass) → SMAA.
// 렌더 대상은 HalfFloat 이라 밝은 빛이 1 을 넘어 블룸이 자연스럽다. 크기는 렌더러 픽셀 배율을 따른다.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.35, 3.2);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const smaa = new SMAAPass(size.x, size.y);
  composer.addPass(smaa);
  let w = 0, h = 0;
  return {
    render() {
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) { w = size.x; h = size.y; composer.setPixelRatio(1); composer.setSize(w, h); }
      composer.render();
    },
    // 밤에는 빛이 번지는 게 더 잘 보이게 조금 세게(daytime 의 밤 정도 0~1)
    setNight(k) { bloom.strength = 0.22 + 0.18 * k; bloom.threshold = 3.2 - 1.6 * k; },
  };
}
