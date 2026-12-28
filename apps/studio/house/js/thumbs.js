// House — 화면 밖 렌더러 하나로 목록 썸네일(비스듬히)과 2D 도면용 위에서 본 그림을 만든다.
import * as THREE from '../vendor/three.module.min.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { ITEMS, OPENINGS, buildItem, buildOpening } from './catalog.js';

let R = null, scene, env;
function init() {
  if (R) return R;
  const c = document.createElement('canvas');
  R = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(R); env = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = env; scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b0a4, 0.75));
  const sun = new THREE.DirectionalLight(0xfff6ea, 2); sun.position.set(2, 5, 3); scene.add(sun);
  return R;
}
const dispose = (g) => g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });

function shoot(group, w, h, cam) {
  init(); R.setSize(w, h, false); R.setClearColor(0x000000, 0);
  scene.add(group); R.render(scene, cam); scene.remove(group); dispose(group);
  return R.domElement;
}

// 목록 카드 그림(비스듬한 3/4 시점, PNG dataURL)
const thumbCache = new Map();
export function thumb(type) {
  if (thumbCache.has(type)) return thumbCache.get(type);
  let url = '';
  try {
    const def = ITEMS[type]; const op = OPENINGS[type];
    let g;
    if (def) g = buildItem({ type, w: def.w, d: def.d, h: def.h, c: def.c });
    else g = buildOpening({ ...op, type, kind: op.kind, flip: false }, 18);
    const box = new THREE.Box3().setFromObject(g); const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const r = Math.max(s.x, s.y, s.z) * 0.62 + 0.05;
    const cam = new THREE.PerspectiveCamera(30, 4 / 3, 0.01, 100);
    const dir = new THREE.Vector3(0.75, 0.62, 1.15).normalize();
    cam.position.copy(c).addScaledVector(dir, r / Math.tan(15 * Math.PI / 180) * 0.9); cam.lookAt(c);
    url = shoot(g, 240, 180, cam).toDataURL('image/png');
  } catch (e) { console.warn('thumb', type, e); }
  thumbCache.set(type, url); return url;
}

// 2D 도면에 그릴 위에서 본 그림(정사영). 크기·색마다 캐시. 1px = 1/k cm
const topCache = new Map();
export function topView(it) {
  const k = `${it.type}|${it.w}|${it.d}|${it.h}|${it.c}|${it.cs ? JSON.stringify(it.cs) : ""}`;
  if (topCache.has(k)) return topCache.get(k);
  let out = null;
  try {
    const g = buildItem(it);
    const w = it.w / 100, d = it.d / 100, px = Math.min(3, 900 / Math.max(it.w, it.d)); // cm 당 px
    const W = Math.max(8, Math.round(it.w * px)), H = Math.max(8, Math.round(it.d * px));
    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0.01, 20);
    cam.position.set(0, 10, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
    const src = shoot(g, W, H, cam);
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(src, 0, 0);
    out = c;
  } catch (e) { console.warn('top', it.type, e); }
  if (topCache.size > 300) topCache.delete(topCache.keys().next().value);
  topCache.set(k, out); return out;
}
