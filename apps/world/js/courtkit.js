// 코트 공용 부품: 철조망 펜스(사이로 안이 보임), 발판(올라서면 테두리 초록), 표지판.
import * as THREE from 'three';
import { mk, lit, at, roundedBox } from './gfx.js';

let linkTex = null;
function chainTex() {
  if (linkTex) return linkTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.strokeStyle = '#7d8288'; x.lineWidth = 4;
  x.beginPath(); x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.stroke();
  linkTex = new THREE.CanvasTexture(c); linkTex.wrapS = linkTex.wrapT = THREE.RepeatWrapping; linkTex.colorSpace = THREE.SRGBColorSpace; linkTex.anisotropy = 4;
  return linkTex;
}
// add: 정적 그룹에 넣는 함수. f: {x0,x1,z0,z1}. gates: [{side:'w'|'e'|'n'|'s', at(그 변의 좌표), w}] 자리에 여닫는 문.
// 돌려주는 doors[i].open(0..1) 로 문을 연다(바깥쪽으로).
export function chainFence(add, f, H = 3.2, color = '#3a3d42', gates = []) {
  const post = lit(color, { flat: false, rough: 0.4 });
  const mesh = (len, h) => { const t = chainTex().clone(); t.needsUpdate = true; t.repeat.set(len / 0.3, h / 0.3); return new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.6 }); };
  const doors = [];
  const seg = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.05) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, H), mesh(len, H));
    m.position.set((x0 + x1) / 2, H / 2, (z0 + z1) / 2); m.rotation.y = Math.atan2(-(z1 - z0), x1 - x0); m.castShadow = true; m.name = 'live-fence'; add(m);
    const rail = mk(new THREE.CylinderGeometry(0.045, 0.045, len, 8), post); rail.rotation.z = Math.PI / 2; rail.rotation.y = m.rotation.y; rail.position.set(m.position.x, H, m.position.z); add(rail);
    const n = Math.ceil(len / 2.8);
    for (let i = 0; i <= n; i++) { const u = i / n; add(at(mk(new THREE.CylinderGeometry(0.06, 0.07, H, 8), post), x0 + (x1 - x0) * u, H / 2, z0 + (z1 - z0) * u)); }
  };
  // 문: 경첩 기둥 + 문짝(틀 + 철망). 문짝은 live(합치지 않음)
  const door = (hx, hz, ux, uz, w, outx, outz) => {
    const DH = Math.min(2.2, H - 0.1), piv = new THREE.Group(); piv.name = 'live-door'; piv.position.set(hx, 0, hz);
    const ry = Math.atan2(-uz, ux); piv.rotation.y = ry;
    const leaf = new THREE.Group(); piv.add(leaf);
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, DH - 0.1), mesh(w, DH)); pm.position.set(w / 2, DH / 2 + 0.05, 0); pm.castShadow = true; leaf.add(pm);
    for (const [px, py, sx, sy] of [[0.02, DH / 2, 0.05, DH], [w - 0.03, DH / 2, 0.05, DH], [w / 2, DH, w, 0.05], [w / 2, 0.06, w, 0.05], [w / 2, DH / 2, w, 0.04]]) leaf.add(at(mk(new THREE.BoxGeometry(sx, sy, 0.04), post), px, py, 0));
    leaf.add(at(mk(new THREE.BoxGeometry(0.04, 0.16, 0.08), '#c9a227', { flat: false }), w - 0.12, 1.05, 0)); // 손잡이
    add(piv);
    // 바깥쪽이 local +z 인지 -z 인지
    const nz = Math.sin(ry) * outx + Math.cos(ry) * outz, sgn = nz > 0 ? 1 : -1;
    let cur = 0;
    doors.push({ x: hx + ux * w / 2, z: hz + uz * w / 2, out: { x: outx, z: outz }, open(v) { v = Math.max(0, Math.min(1, v)); if (v === cur) return; cur = v; leaf.rotation.y = -sgn * v * 1.7; } });
    // 문틀 위 가로대
    const top = mk(new THREE.CylinderGeometry(0.045, 0.045, w, 8), post); top.rotation.z = Math.PI / 2; top.rotation.y = ry; top.position.set(hx + ux * w / 2, DH + 0.1, hz + uz * w / 2); add(top);
  };
  const side = (x0, z0, x1, z1, key, outx, outz) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    const gs = gates.filter((g) => g.side === key).map((g) => { const c = ux ? (g.at - x0) / ux : (g.at - z0) / uz; return [c - g.w / 2, c + g.w / 2]; }).sort((a, b) => a[0] - b[0]);
    let t = 0;
    for (const [a, b] of gs) { seg(x0 + ux * t, z0 + uz * t, x0 + ux * a, z0 + uz * a); door(x0 + ux * a, z0 + uz * a, ux, uz, b - a, outx, outz); t = b; }
    seg(x0 + ux * t, z0 + uz * t, x1, z1);
  };
  side(f.x0, f.z0, f.x1, f.z0, 'n', 0, -1); side(f.x1, f.z0, f.x1, f.z1, 'e', 1, 0); side(f.x1, f.z1, f.x0, f.z1, 's', 0, 1); side(f.x0, f.z1, f.x0, f.z0, 'w', -1, 0);
  return doors;
}
// 발판: 흰 둥근 사각형 + 테두리. set(on) 이면 초록(#6aa84f)
export function makePads(scene, list) {
  return list.map((p) => {
    const grp = new THREE.Group(); grp.position.set(p.x, 0, p.z); scene.add(grp);
    const ringM = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 }); ringM.userData.keep = true; // 색이 바뀜(bake 가 합치지 않게)
    const ring = new THREE.Mesh(roundedBox(1.7, 1.7, 0.1, 0.3), ringM); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.castShadow = ring.receiveShadow = true; grp.add(ring);
    const top = new THREE.Mesh(roundedBox(1.25, 1.25, 0.1, 0.2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.07; top.receiveShadow = true; grp.add(top);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.5 })); dot.rotation.x = -Math.PI / 2; dot.position.set(-0.42, 0.125, -0.42); grp.add(dot);
    return { ...p, ring, set(on) { ringM.color.set(on ? '#6aa84f' : '#ffffff'); } };
  });
}
// 나무 표지판: 양옆 기둥 두 개 사이에 판자 간판(기둥이 글자를 가리지 않게), 나뭇결 위에 크림색 글자
function woodSignTex(title, sub) {
  const W = 512, H = 240, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const planks = 3, ph = H / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph, base = ['#8a5a32', '#7f522d', '#925f35'][i];
    g.fillStyle = base; g.fillRect(0, y, W, ph);
    g.globalAlpha = 0.22; g.strokeStyle = '#4a2c14'; g.lineWidth = 1.5;
    for (let k = 0; k < 9; k++) { const yy = y + 6 + k * (ph - 12) / 8; g.beginPath(); g.moveTo(0, yy); for (let x = 0; x <= W; x += 32) g.lineTo(x, yy + Math.sin(x * 0.018 + i * 3 + k) * 2.5); g.stroke(); }
    g.globalAlpha = 1; g.fillStyle = 'rgba(40,20,8,.55)'; g.fillRect(0, y + ph - 3, W, 3);
  }
  g.strokeStyle = '#4a2c14'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f6ead2';
  g.shadowColor = 'rgba(30,14,4,.7)'; g.shadowOffsetY = 3; g.shadowBlur = 2;
  g.font = `900 ${sub ? 84 : 96}px Montserrat, Inter, sans-serif`; g.fillText(title, W / 2, sub ? H * 0.4 : H / 2);
  if (sub) { g.font = '700 46px Inter, sans-serif'; g.fillText(sub, W / 2, H * 0.76); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
export const SIGNS = []; // 표지판 자리(테스트용)
export function courtSign(add, x, z, title, sub, colliders) {
  SIGNS.push({ x, z, title });
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = -Math.PI / 2;
  const post = '#5e3b1e';
  for (const s of [-1, 1]) {
    g.add(at(mk(new THREE.BoxGeometry(0.12, 2.75, 0.12), post), s * 1.02, 1.375, 0));
    g.add(at(mk(new THREE.BoxGeometry(0.17, 0.06, 0.17), post), s * 1.02, 2.76, 0)); // 기둥 머리
  }
  g.add(at(mk(new THREE.BoxGeometry(1.94, 0.92, 0.08), '#6a4322'), 0, 2.15, 0));
  const fm = new THREE.MeshStandardMaterial({ map: woodSignTex(title, sub), roughness: 0.8 });
  for (const s of [1, -1]) { const face = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.89), fm); face.position.set(0, 2.15, s * 0.05); if (s < 0) face.rotation.y = Math.PI; g.add(face); }
  add(g);
  if (colliders) for (const s of [-1, 1]) colliders.push({ x: x, z: z - s * 1.02, r: 0.12 });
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
