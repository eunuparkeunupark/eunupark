// 평면 동화책 그림체 도우미 (apps/games/tribe 와 같은 방식).
// 조명 없는 단색 + 그림자 대신 살짝 밀어 둔 반투명 검정 복사본(종이를 오려 붙인 느낌).
import * as THREE from 'three';

export const C = {
  sky: 0x9fc5e8, grass: 0x3b7a3a, patch: 0x356f34, blade: 0x2f6a2e, bush: 0x2c6330,
  path: 0xece5d6, plaza: 0xfaf5ef, wood: 0x603f24, woodDark: 0x4e321c, court: 0xcc0000,
  body: 0xffffff, hand: 0xffffff, black: 0x111111, cat: 0xe69138, catDark: 0xc97a26,
  stone: 0xeeeeee, water: 0x8fbfe6, waterDeep: 0x6fa8dc, trunk: 0x603f24, crown: 0x166f3c, crown2: 0x1d7d45,
};

export const flat = (c, extra) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, extra || {}));

// 오려 붙인 그림자: 카메라 기준 오른쪽·아래·뒤로 조금(매 프레임 updateShadows 가 다시 맞춘다)
const SHADOW_OFF = new THREE.Vector3(0.04, -0.06, -0.1);
const shadowList = [];
export function mk(geo, color, shadow = true) {
  const m = new THREE.Mesh(geo, flat(color));
  if (shadow) {
    const sm = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
    const o = new THREE.Mesh(geo, sm);
    o.position.copy(SHADOW_OFF); o.userData.shadow = true; shadowList.push(o); m.add(o);
  }
  return m;
}
export function dropShadows(root) {
  root.traverse((o) => { if (o.userData.shadow) { const i = shadowList.indexOf(o); if (i >= 0) shadowList.splice(i, 1); } });
}

const camR = new THREE.Vector3(), camU = new THREE.Vector3(), inv = new THREE.Matrix4(), pw = new THREE.Vector3(), vw = new THREE.Vector3(), z0 = new THREE.Vector3();
export function updateShadows(camera) {
  camR.setFromMatrixColumn(camera.matrixWorld, 0); camU.setFromMatrixColumn(camera.matrixWorld, 1);
  for (const o of shadowList) {
    if (!o.parent || !o.parent.visible) continue;
    pw.setFromMatrixPosition(o.parent.matrixWorld);
    if (pw.distanceToSquared(camera.position) > 3600) continue; // 멀리 있는 것은 그대로 둔다
    pw.sub(camera.position).normalize();
    vw.copy(camR).multiplyScalar(SHADOW_OFF.x).addScaledVector(camU, SHADOW_OFF.y).addScaledVector(pw, -SHADOW_OFF.z);
    inv.copy(o.parent.matrixWorld).invert();
    o.position.copy(vw).applyMatrix4(inv).sub(z0.set(0, 0, 0).applyMatrix4(inv));
  }
}

// 바닥의 부드러운 둥근 그림자
const blobTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,.32)'); g.addColorStop(0.6, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
export function makeBlob(rx, rz) {
  const m = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.scale.set(rx * 2, 1, rz * 2); m.position.y = 0.03; m.renderOrder = -4; m.userData.rx = rx; m.userData.rz = rz;
  return m;
}

export function roundedBox(w, h, d, r) {
  const x = -w / 2, y = -h / 2, s = new THREE.Shape();
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 6 });
  g.center(); return g;
}

// 바닥에 눕힌 평면 도형(깊이를 쓰지 않고 renderOrder 로 겹침 순서를 정한다)
export function groundMesh(geo, color, order, y = 0.01) {
  const m = new THREE.Mesh(geo, flat(color, { depthWrite: false, depthTest: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = order;
  return m;
}

// 글자를 그린 캔버스 텍스처
export function textTexture(lines, { w = 512, h = 256, bg = null, color = '#fff', font = 800, size = 64, align = 'center' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  x.fillStyle = color; x.textAlign = align; x.textBaseline = 'middle';
  const L = Array.isArray(lines) ? lines : [lines];
  L.forEach((ln, i) => {
    const s = typeof ln === 'string' ? { t: ln } : ln;
    x.font = `${s.font || font} ${s.size || size}px Inter, "Asta Sans", system-ui, sans-serif`;
    if (s.color) x.fillStyle = s.color;
    x.fillText(s.t, align === 'center' ? w / 2 : 24, h / 2 + (i - (L.length - 1) / 2) * (s.size || size) * 1.25);
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
