// 그래픽 '상' 전용 후처리: 장면 → 앰비언트 오클루전(GTAO: 건물 모서리·나무 밑·벤치 밑·발밑이 어둡게 가라앉음)
// → 블룸(해·가스등·켜진 창·조명탑이 번짐) → 톤매핑·색 공간(OutputPass) → 색 보정(채도·대비·낮엔 따뜻한 밝은 곳·밤엔 푸른 그림자·비네트·약한 그레인) → SMAA.
// 렌더 대상은 HalfFloat 이라 밝은 빛이 1 을 넘어 블룸이 자연스럽다. 크기는 렌더러 픽셀 배율을 따른다.
import * as THREE from 'three';
import { Q } from './quality.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const GRADE = {
  uniforms: { tDiffuse: { value: null }, night: { value: 0 }, time: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float night, time; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.14);                    // 채도
      c = (c - 0.5) * 1.07 + 0.5;                   // 대비
      c *= mix(vec3(1.0), mix(vec3(1.045, 1.0, 0.93), vec3(1.0), night), smoothstep(0.35, 1.0, l)); // 낮: 밝은 곳 따뜻하게
      c *= mix(vec3(1.0), vec3(0.9, 0.97, 1.1), (1.0 - smoothstep(0.0, 0.45, l)) * (0.35 + 0.65 * night)); // 어두운 곳 푸르게(밤에 더)
      vec2 d = vUv - 0.5; c *= 1.0 - dot(d, d) * 0.5; // 비네트
      float n = fract(sin(dot(vUv * vec2(1234.5, 987.6) + time, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * 0.016;                       // 필름 그레인
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export async function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null;
  if (Q.ao) {
    try {
      const { GTAOPass } = await import('three/addons/postprocessing/GTAOPass.js');
      ao = new GTAOPass(scene, camera, size.x, size.y, {}, { radius: 0.7, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
      ao.blendIntensity = 0.9;
      composer.addPass(ao);
    } catch (e) { console.warn('world: gtao', e); }
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.26, 0.4, 2.6);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const grade = new ShaderPass(GRADE);
  composer.addPass(grade);
  const smaa = new SMAAPass(size.x, size.y);
  composer.addPass(smaa);
  let w = 0, h = 0;
  return {
    render() {
      renderer.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) { w = size.x; h = size.y; composer.setPixelRatio(1); composer.setSize(w, h); }
      grade.uniforms.time.value = (performance.now() / 1000) % 100;
      composer.render();
    },
    // 밤에는 빛이 번지는 게 더 잘 보이게 조금 세게(daytime 의 밤 정도 0~1), AO 는 밤에 약하게
    setNight(k) {
      bloom.strength = 0.26 + 0.24 * k; bloom.threshold = 2.6 - 1.4 * k; grade.uniforms.night.value = k;
      if (ao) ao.blendIntensity = 0.9 - 0.4 * k;
    },
  };
}
