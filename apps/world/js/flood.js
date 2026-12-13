// 경기장·콘서트장 조명탑: 농구·배드민턴·복싱·풋살 코트마다 4개, 콘서트장 관객석에 2개.
// 밤이면 등 판이 밝아지고(N.lamp), 코트 바닥에 부드러운 빛 판 + 등 머리 빛무리, 가까운 경기장 2곳(모바일 1곳)에만 실제 PointLight.
import * as THREE from 'three';
import { Q } from './quality.js';
import { mk, lit, at } from './gfx.js';

const H = 8; // 탑 높이

function softRect() { // 가장자리가 부드러운 사각 빛(가운데 밝게)
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const u = Math.abs(x / 63.5 - 1), v = Math.abs(y / 63.5 - 1), e = Math.max(u, v), k = (1 - Math.min(1, Math.max(0, (e - 0.62) / 0.38))) ** 1.6 * (1 - 0.25 * Math.hypot(u, v) / 1.414);
    const o = (y * 128 + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = k * 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function haloTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,250,230,1)'); gr.addColorStop(0.25, 'rgba(255,240,200,.45)'); gr.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// venues: [{ x0, x1, z0, z1, towers: [[x, z], …] }]  (탑은 그 사각형 가운데를 본다)
export function buildFlood(scene, statics, venues, mobile) {
  const add = (o) => (statics.add(o), o), colliders = [];
  const steel = lit('#50565c', { flat: false, rough: 0.45 }), dark = lit('#2b2f33', { flat: false, rough: 0.6 }), concrete = lit('#b9b5ab', { rough: 0.9 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#f4f1e6', emissive: '#fff4d6', emissiveIntensity: 0.3, roughness: 0.3 });
  const pole = new THREE.CylinderGeometry(0.11, 0.16, H, 10), base = new THREE.CylinderGeometry(0.42, 0.5, 0.45, 12);
  const panel = new THREE.BoxGeometry(1.7, 1.0, 0.18), lamp = new THREE.CylinderGeometry(0.17, 0.2, 0.08, 14), arm = new THREE.BoxGeometry(0.08, 0.08, 0.8);
  const rung = new THREE.CylinderGeometry(0.018, 0.018, 0.3, 4);
  const heads = [];
  for (const v of venues) {
    const cx = (v.x0 + v.x1) / 2, cz = (v.z0 + v.z1) / 2;
    for (const [x, z] of v.towers) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(cx - x, cz - z);
      g.add(at(mk(base, concrete), 0, 0.22, 0));
      g.add(at(mk(pole, steel), 0, H / 2, 0));
      for (let k = 0; k < 14; k++) { const r = mk(rung, dark, { cast: false }); r.rotation.z = Math.PI / 2; g.add(at(r, 0, 1.2 + k * 0.42, -0.16)); } // 뒤 사다리
      g.add(at(mk(arm, steel), 0, H - 0.1, 0.3));
      const head = new THREE.Group(); head.position.set(0, H + 0.1, 0.65); head.rotation.x = 0.55; g.add(head); // 코트 쪽으로 숙임
      head.add(mk(panel, dark));
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const l = mk(lamp, lampMat, { cast: false }); l.rotation.x = Math.PI / 2; head.add(at(l, -0.52 + i * 0.52, -0.24 + j * 0.48, 0.1)); }
      add(g); colliders.push({ x, z, r: 0.5 });
      g.updateMatrixWorld(true); heads.push(head.getWorldPosition(new THREE.Vector3()));
    }
  }
  // 밤: 코트 바닥 빛 판(가산 혼합) + 등 머리 빛무리
  const poolMat = new THREE.MeshBasicMaterial({ map: softRect(), color: '#fff1d0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
  const pools = venues.map((v) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(v.x1 - v.x0 + 6, v.z1 - v.z0 + 6), poolMat);
    m.rotation.x = -Math.PI / 2; m.position.set((v.x0 + v.x1) / 2, 0.08, (v.z0 + v.z1) / 2); m.visible = false; m.renderOrder = 3; scene.add(m); return m;
  });
  const haloMat = new THREE.SpriteMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const halos = heads.map((p) => { const s = new THREE.Sprite(haloMat); s.position.copy(p); s.scale.setScalar(3.2); s.visible = false; scene.add(s); return s; });
  const lights = [];
  for (let i = 0; i < Q.flood; i++) { const l = new THREE.PointLight('#fff0d4', 0, 34, 1.1); l.position.set(0, -50, 0); scene.add(l); lights.push(l); }
  const centers = venues.map((v) => ({ x: (v.x0 + v.x1) / 2, z: (v.z0 + v.z1) / 2 }));
  let at0 = -9, was = -1;
  return {
    colliders,
    night(N, x, z, t) {
      const k = N.lamp;
      if (Math.abs(was - k) > 0.005) {
        was = k; lampMat.emissiveIntensity = 0.3 + k * 6;
        poolMat.opacity = k * 0.32; haloMat.opacity = k * 0.95;
        for (const m of pools) m.visible = k > 0.01; for (const s of halos) s.visible = k > 0.01;
      }
      if (t - at0 > 0.5 || !k) {
        at0 = t;
        const near = k ? [...centers].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)) : [];
        lights.forEach((l, i) => { const c = near[i]; if (c) l.position.set(c.x, 7, c.z); l.intensity = c ? k * 90 : 0; });
      }
    },
  };
}
