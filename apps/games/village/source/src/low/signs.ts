// Painted wooden name boards: one small texture for all of them.
import * as THREE from 'three';
import { PLACE_NAMES, type PlaceId } from './land';

type Id = PlaceId | 'mine' | 'way';
const LOOK: Record<Id, [string, string, string]> = { // words, board, letters
  shop: [PLACE_NAMES.shop, '#3f6b34', '#fff6dc'], workshop: [PLACE_NAMES.workshop, '#6a4423', '#fff1d0'], realty: [PLACE_NAMES.realty, '#163a66', '#f2cf6b'], armory: [PLACE_NAMES.armory, '#33363c', '#f0e6d2'],
  box: [PLACE_NAMES.box, '#6b4a2b', '#fff1d0'], factory: [PLACE_NAMES.factory, '#c98a1e', '#1d1a14'], farm: [PLACE_NAMES.farm, '#8a5f3b', '#fff1d0'], mine: [PLACE_NAMES.mine, '#5a3c24', '#ffd76a'], way: ['← ' + PLACE_NAMES.mine, '#b98a57', '#2a1b10'],
};
const IDS = Object.keys(LOOK) as Id[], W = 256, H = 84;
let mat: THREE.MeshLambertMaterial | null = null;
function paint() {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H * IDS.length; const g = cv.getContext('2d')!, tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => {
    IDS.forEach((id, i) => { const [t, b, c] = LOOK[id]; g.fillStyle = b; g.fillRect(0, i * H, W, H); g.strokeStyle = c; g.lineWidth = 4; g.strokeRect(7, i * H + 7, W - 14, H - 14); g.fillStyle = c; g.font = "800 50px 'Asta Sans', 'Noto Sans KR', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, i * H + H / 2 + 3); });
    tex.needsUpdate = true;
  };
  draw(); document.fonts?.load("800 50px 'Asta Sans'", '상점공방').then(draw, () => {});
  return new THREE.MeshLambertMaterial({ map: tex });
}
/** the board's painted face, `w` metres wide (height is w x 0.328), facing +z */
export function sign(id: Id, w: number) {
  mat ??= paint(); const g = new THREE.PlaneGeometry(w, (w * H) / W), uv = g.attributes.uv, i = IDS.indexOf(id), n = IDS.length;
  for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / n);
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
