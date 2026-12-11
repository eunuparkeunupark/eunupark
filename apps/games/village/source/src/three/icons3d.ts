// Inventory / menu icons are rendered from the same 3D models as the world, once at startup,
// so the HUD matches the scene's lighting and colors.
import * as THREE from 'three';
import { ITEMS, BUILDINGS, type BuildingType, type ItemId } from '../core/data';
import { itemMesh } from './kit';
import { buildingModel, groundTop } from './models';

export const ICON: Record<string, string> = {};
export const itemImg = (i: ItemId, cls = 'ic') => `<img class="${cls}" src="${ICON[i] ?? ''}" alt="${ITEMS[i].name}" draggable="false">`;
export const buildingImg = (t: BuildingType, cls = 'ic') => `<img class="${cls}" src="${ICON['b:' + t] ?? ''}" alt="${BUILDINGS[t].name}" draggable="false">`;

/** per-item pose so each reads well at icon size */
const POSE: Partial<Record<ItemId, [number, number, number]>> = {
  carrot: [0, 0.6, -0.75], sword: [0, 0.4, -0.75], spear: [0, 0.4, -0.75],
  potato: [0.2, 0.5, 0], stone: [0.2, 0.4, 0], ore: [0.3, 0.6, 0], gear: [0.9, 0, 0],
  helmet: [0.15, -0.5, 0], shield: [-0.05, -0.35, 0], armor: [0.1, -0.4, 0], apple: [0.1, 0.4, 0],
};

export function bakeIcons(px = 128) {
  const size = px;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  } catch { return; }
  renderer.setSize(size, size);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#8A9A8A', 2.1));
  const sun = new THREE.DirectionalLight('#FFF6E6', 2.4); sun.position.set(-2, 4, 3); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  const shot = (o: THREE.Object3D, dir: THREE.Vector3, pad: number) => {
    scene.add(o);
    const bb = new THREE.Box3().setFromObject(o), c = bb.getCenter(new THREE.Vector3());
    const r = bb.getBoundingSphere(new THREE.Sphere()).radius;
    const d = (r * pad) / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2));
    cam.position.copy(c).addScaledVector(dir.normalize(), d);
    cam.lookAt(c);
    renderer.render(scene, cam);
    scene.remove(o);
    return renderer.domElement.toDataURL('image/png');
  };
  for (const id of Object.keys(ITEMS) as ItemId[]) {
    const m = itemMesh(id, 1);
    const [rx, rz, ry] = POSE[id] ?? [0, 0, 0];
    m.rotation.set(rx, ry, rz);
    ICON[id] = shot(m, new THREE.Vector3(0, 0.55, 1), 1.06);
  }
  for (const t of Object.keys(BUILDINGS) as BuildingType[]) {
    const g = new THREE.Group();
    const model = buildingModel(t, 5);
    for (const n of ['agent', 'sparks']) { const o = model.getObjectByName(n); if (o) o.visible = false; }
    g.add(groundTop(t, 3), model);
    ICON['b:' + t] = shot(g, new THREE.Vector3(0.45, 0.75, 1), 1.0);
  }
  renderer.dispose();
  renderer.forceContextLoss();
}
