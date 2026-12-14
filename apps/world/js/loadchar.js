// 로딩 화면(#loadUI)의 걷는 캐릭터: 게임에서 쓰는 3D 아바타(avatar.js, 빡빡이·옷 없음)를
// 작은 캔버스에 옆모습으로 그려 오른쪽을 보고 걷게 한다. 준비되기 전에는 CSS 그림(.ld-man)이 대신 걷는다.
// 로딩 화면이 사라지면 렌더러를 버린다. 맵을 짓는 동안 JS 가 막히는 순간에는 잠깐 멈춘다.
import * as THREE from 'three';
import { makeAvatar } from './avatar.js';
import { defaultLook, normLook } from './look.js';

export function startLoadChar() {
  const ui = document.getElementById('loadUI'), box = ui && ui.querySelector('.ld-walk');
  if (!box) return;
  // 빡빡이에 아무것도 안 입은 기본 몸(로비 초기화 버튼과 같은 값)
  const look = normLook({ ...defaultLook('loading'), hs: 0, top: 4, bot: 2, ow: 0, bd: 0, ew: 0, ch: 0, wt: 0 });
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
  const W = box.clientWidth || 200, H = box.clientHeight || 170;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H);
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  const cv = renderer.domElement; cv.className = 'ld-3d'; box.appendChild(cv);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x8a9a7a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(2, 4, 5); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 50); cam.position.set(0, 1.08, 4.6); cam.lookAt(0, 0.9, 0);
  const av = makeAvatar({ seed: 'loading', look });
  av.g.rotation.y = Math.PI / 2; // 얼굴(+z)이 화면 오른쪽(+x)
  av.g.position.y = -0.05;
  scene.add(av.g);
  box.classList.add('ld-3don');
  let last = performance.now();
  const loop = (t) => {
    if (!document.body.contains(ui)) { renderer.dispose(); renderer.forceContextLoss?.(); return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    av.update(dt, { moving: true, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 });
    renderer.render(scene, cam);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
