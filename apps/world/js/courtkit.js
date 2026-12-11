// 코트 공용 부품: 철조망 펜스(사이로 안이 보임), 발판(올라서면 테두리 초록), 표지판.
import * as THREE from 'three';
import { mk, lit, at, roundedBox, textTexture } from './gfx.js';

let linkTex = null;
function chainTex() {
  if (linkTex) return linkTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.strokeStyle = '#7d8288'; x.lineWidth = 4;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke();
  linkTex = new THREE.CanvasTexture(c); linkTex.wrapS = linkTex.wrapT = THREE.RepeatWrapping; linkTex.colorSpace = THREE.SRGBColorSpace; linkTex.anisotropy = 4;
  return linkTex;
}
// add: 정적 그룹에 넣는 함수. f: {x0,x1,z0,z1}. gaps: [[side, from, to]] 은 지금 안 씀
export function chainFence(add, f, H = 3.2, color = '#3a3d42') {
  const post = lit(color, { flat: false, rough: 0.4 });
  const side = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), t = chainTex().clone(); t.needsUpdate = true; t.repeat.set(len / 0.3, H / 0.3);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.6 }));
    m.position.set((x0 + x1) / 2, H / 2, (z0 + z1) / 2); m.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); m.castShadow = true; m.name = 'live-fence'; add(m);
    const rail = mk(new THREE.CylinderGeometry(0.045, 0.045, len, 8), post); rail.rotation.z = Math.PI / 2; rail.rotation.y = m.rotation.y; rail.position.set(m.position.x, H, m.position.z); add(rail);
    const n = Math.ceil(len / 2.8);
    for (let i = 0; i <= n; i++) { const u = i / n; add(at(mk(new THREE.CylinderGeometry(0.06, 0.07, H, 8), post), x0 + (x1 - x0) * u, H / 2, z0 + (z1 - z0) * u)); }
  };
  side(f.x0, f.z0, f.x1, f.z0); side(f.x1, f.z0, f.x1, f.z1); side(f.x1, f.z1, f.x0, f.z1); side(f.x0, f.z1, f.x0, f.z0);
}
// 발판: 흰 둥근 사각형 + 테두리. set(on) 이면 초록(#6aa84f)
export function makePads(scene, list) {
  return list.map((p) => {
    const grp = new THREE.Group(); grp.position.set(p.x, 0, p.z); scene.add(grp);
    const ringM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const ring = new THREE.Mesh(roundedBox(1.7, 1.7, 0.1, 0.3), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.castShadow = ring.receiveShadow = true; grp.add(ring);
    const top = new THREE.Mesh(roundedBox(1.25, 1.25, 0.1, 0.2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.07; top.receiveShadow = true; grp.add(top);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.5 })); dot.rotation.x = -Math.PI / 2; dot.position.set(-0.42, 0.125, -0.42); grp.add(dot);
    return { ...p, ring, set(on) { ringM.color.set(on ? '#6aa84f' : '#ffffff'); } };
  });
}
export function courtSign(add, x, z, title, sub, colliders) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
  g.add(at(mk(new THREE.BoxGeometry(0.12, 2.2, 0.12), '#24272b', { flat: false }), 0, 1.1, 0));
  const tex = textTexture(sub ? [{ t: title, size: 70 }, { t: sub, size: 40, font: 600 }] : [{ t: title, size: 80 }], { bg: '#cc0000' });
  g.add(at(mk(new THREE.BoxGeometry(1.9, 0.95, 0.07), '#a30000'), 0, 2.15, 0));
  const fm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  for (const s of [1, -1]) { const face = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.85), fm); face.position.set(0, 2.15, s * 0.04); if (s < 0) face.rotation.y = Math.PI; g.add(face); }
  add(g); colliders && colliders.push({ x, z, r: 0.25 });
}
// 바닥 캔버스 텍스처 → 평면
export function courtFloor(add, f, draw, PX = 48) {
  const W = f.x1 - f.x0, L = f.z1 - f.z0;
  const cv = document.createElement('canvas'); cv.width = Math.round(W * PX); cv.height = Math.round(L * PX);
  const g = cv.getContext('2d');
  draw(g, (x) => (x - f.x0) * PX, (z) => (z - f.z0) * PX, PX);
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  m.rotation.x = -Math.PI / 2; m.position.set((f.x0 + f.x1) / 2, 0.035, (f.z0 + f.z1) / 2); m.receiveShadow = true; add(m);
  return m;
}
