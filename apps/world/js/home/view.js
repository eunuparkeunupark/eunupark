// 창밖: 진짜 공원을 북쪽 건물 줄 위(5층쯤)에서 찍은 큐브맵. 한 프레임에 한 면씩 찍고, 공원을 다 지었을 때와 시간이 흐른 만큼 다시 찍는다.
import * as THREE from 'three';
import { Q } from '../quality.js';
import { NOW } from '../daytime.js';
import { FRONT_Z } from '../lots.js';

const EYE = new THREE.Vector3(48, 21, -FRONT_Z + 3);
const SKYCAM = { position: EYE, far: 700 };
export function createView({ renderer, park, gfx, streamer, map, prep }) {
  const rt = new THREE.WebGLCubeRenderTarget(Q.touch ? 512 : 1024, { type: THREE.HalfFloatType });
  const cube = new THREE.CubeCamera(0.5, 700, rt); cube.position.copy(EYE); cube.updateMatrixWorld(true);
  let todo = [], shotH = -99, stage = '';
  function face(i) {
    const R = renderer, prev = R.getRenderTarget(), exp = R.toneMappingExposure, sh = R.shadowMap.needsUpdate, fog = park.fog && [park.fog.near, park.fog.far];
    if (cube.coordinateSystem !== R.coordinateSystem) { cube.coordinateSystem = R.coordinateSystem; cube.updateCoordinateSystem(); cube.updateMatrixWorld(true); }
    gfx.setTime(NOW.h); map.night(NOW, 0, 0, 0); gfx.follow(EYE.x, EYE.z + 40); gfx.sky(SKYCAM);
    if (Q.touch) streamer.update(EYE.x, EYE.z); else { streamer.all(true); if (fog) { park.fog.near = 120; park.fog.far = 460; } }
    R.shadowMap.needsUpdate = i === 0;
    R.setRenderTarget(rt, i); R.clear(); R.render(park, cube.children[i]); R.setRenderTarget(prev);
    R.toneMappingExposure = exp; R.shadowMap.needsUpdate = sh; if (fog) { park.fog.near = fog[0]; park.fog.far = fog[1]; } if (!Q.touch) streamer.all(false);
  }
  return {
    texture: rt.texture,
    // 북쪽(-z, 면 5)은 창이 없어 찍지 않는다
    all() { for (const i of [0, 1, 2, 3, 4]) face(i); shotH = NOW.h; stage = prep.all ? 'all' : prep.done ? 'done' : ''; },
    update() {
      const st = prep.all ? 'all' : prep.done ? 'done' : '';
      if (!todo.length && (st !== stage || Math.abs(NOW.h - shotH) > (Q.touch ? 1.5 : 0.7))) { stage = st; shotH = NOW.h; todo = [4, 1, 0, 2, 3]; }
      if (todo.length) face(todo.shift());
    },
    dispose() { rt.dispose(); },
  };
}
