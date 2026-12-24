// 물 효과: 물방울(풀 재사용, 날아가는 방향으로 길게 늘어난 투명한 방울 + 가장자리 반짝임), 수면에 퍼지는 고리,
// 털 때 몸 둘레 물안개, 젖은 몸에서 떨어지는 물방울, 분수 접시에서 떨어져 수면에 튀는 물.
import * as THREE from 'three';
import { Q as GQ } from './quality.js';

function dropMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: '#e4f4ff', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.5, envMapIntensity: 2.6, depthWrite: false });
  // 가장자리(시선과 비스듬한 면)는 진하고 밝게, 가운데는 거의 투명: 물방울처럼 보이게
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float fres = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);
      gl_FragColor.rgb += vec3(0.55, 0.65, 0.75) * fres;
      gl_FragColor.a = clamp(0.18 + fres * 0.85, 0.0, 0.95);`);
  };
  return m;
}
function mistTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(235,245,255,.2)'); g.addColorStop(1, 'rgba(235,245,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createWater(scene, { fountain = null } = {}) {
  const lite = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
  const N = GQ.tier === 'low' ? 300 : lite ? 420 : 900, RINGS = 24, MISTS = 24;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, lite || GQ.tier === 'low' ? 6 : 10, lite || GQ.tier === 'low' ? 4 : 8), dropMaterial(), N);
  drops.frustumCulled = false; drops.count = 0; drops.renderOrder = 2; // count = 살아 있는 물방울 수(없으면 아예 안 그림)
  const D = Array.from({ length: N }, () => ({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, floorY: 0, s: 1, onHit: 0 }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DIR = new THREE.Vector3();
  scene.add(drops);
  let di = 0;
  const ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: RINGS }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false; scene.add(m); return { m, life: 0, max: 1 };
  });
  let ri = 0;
  const mistTex = mistTexture();
  const mists = Array.from({ length: MISTS }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0, depthWrite: false }));
    s.visible = false; scene.add(s); return { s, life: 0, max: 0.5, vx: 0, vy: 0, vz: 0, size: 1 };
  });
  let mi = 0;
  // onHit: 1 이면 수면에 닿을 때 작은 고리(분수)
  function drop(x, y, z, vx, vy, vz, floorY = 0, s = 1, onHit = 0) {
    const d = D[di]; di = (di + 1) % N;
    Object.assign(d, { life: 1.8, x, y, z, vx, vy, vz, floorY, s: s * 0.022, onHit });
  }
  function mist(x, y, z, vx, vy, vz, size, life) {
    const q = mists[mi]; mi = (mi + 1) % MISTS;
    Object.assign(q, { life, max: life, vx, vy, vz, size }); q.s.position.set(x, y, z); q.s.visible = true;
  }
  const ring = (x, y, z, size = 1) => { const r = rings[ri]; ri = (ri + 1) % RINGS; r.life = r.max = 0.7 + size * 0.35; r.size = size; r.m.position.set(x, y + 0.01, z); r.m.visible = true; };
  // 분수: 위·아래 접시 가장자리에서 물이 흘러 떨어지고(물줄기 판 바깥쪽), 수면에서 튄다
  let fAcc = 0;
  function fountainTick(dt, near) {
    if (!fountain || !near) return;
    fAcc += dt * (lite ? 70 : 150);
    while (fAcc >= 1) {
      fAcc -= 1;
      const top = Math.random() < 0.35, a = Math.random() * Math.PI * 2;
      const [r0, y0, out, floorY] = top ? [1.0, 3.72, 0.55, 2.46] : [1.85, 2.38, 0.7, fountain.water];
      const ca = Math.cos(a), sa = Math.sin(a);
      drop(fountain.x + ca * r0, y0, fountain.z + sa * r0, ca * out * (0.6 + Math.random() * 0.6), -0.2 - Math.random() * 0.4, sa * out * (0.6 + Math.random() * 0.6), floorY, 0.7 + Math.random() * 0.6, 1);
    }
  }
  return {
    // 첨벙: n 개, 세기 spd
    burst(x, y, z, n = 22, spd = 2.6, floorY = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = (0.3 + Math.random() * 0.7) * spd * 0.45;
        drop(x, y, z, Math.cos(a) * r, spd * (0.6 + Math.random() * 0.6), Math.sin(a) * r, floorY, 0.8 + Math.random() * 0.7);
      }
      for (let i = 0; i < 3; i++) mist(x, y + 0.2, z, 0, 0.6, 0, 1.2, 0.5);
    },
    // 털기: 몸 높이에서 옆으로 사방 + 몸 둘레 물안개
    spray(x, y, z, n = 48, floorY = 0) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = 1.8 + Math.random() * 2.4, h = y + 0.4 + Math.random() * 1.2;
        drop(x + Math.cos(a) * 0.25, h, z + Math.sin(a) * 0.25, Math.cos(a) * r, 0.6 + Math.random() * 1.6, Math.sin(a) * r, floorY, 0.6 + Math.random() * 0.6);
      }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; mist(x + Math.cos(a) * 0.3, y + 0.7 + Math.random() * 0.8, z + Math.sin(a) * 0.3, Math.cos(a) * 1.2, 0.2, Math.sin(a) * 1.2, 0.9, 0.45); }
    },
    drip(x, y, z, floorY = 0) { drop(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4, 0, -0.2, 0, floorY, 0.6); },
    ring,
    update(dt, cam) {
      fountainTick(dt, !cam || !fountain || Math.hypot(cam.position.x - fountain.x, cam.position.z - fountain.z) < 45);
      let live = 0; // 살아 있는 것만 앞에서부터 채운다
      for (let i = 0; i < N; i++) {
        const d = D[i];
        if (d.life > 0) {
          d.life -= dt; d.vy -= 9.8 * dt;
          d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
          if (d.y < d.floorY) {
            d.life = 0;
            if (d.onHit && Math.random() < 0.12) ring(d.x, d.floorY, d.z, 0.25 + Math.random() * 0.2);
            if (d.onHit && Math.random() < 0.3) drop(d.x, d.floorY + 0.01, d.z, (Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8, d.floorY, 0.45);
          }
        }
        if (d.life > 0) {
          // 빠를수록 길게, 날아가는 방향으로 눕힌다
          const sp = Math.hypot(d.vx, d.vy, d.vz), st = 1 + Math.min(3.2, sp * 0.45);
          DIR.set(d.vx, d.vy, d.vz); if (sp > 0.01) DIR.divideScalar(sp); else DIR.copy(UP);
          Q.setFromUnitVectors(UP, DIR);
          drops.setMatrixAt(live++, M.compose(V.set(d.x, d.y, d.z), Q, S.set(d.s, d.s * st, d.s)));
        }
      }
      drops.count = live; drops.visible = live > 0; if (live) drops.instanceMatrix.needsUpdate = true;
      for (const r of rings) {
        if (r.life <= 0) { r.m.visible = false; continue; }
        r.life -= dt; const u = 1 - r.life / r.max;
        r.m.scale.setScalar(0.2 + u * 1.4 * r.size); r.m.material.opacity = (1 - u) * 0.5;
      }
      for (const q of mists) {
        if (q.life <= 0) { q.s.visible = false; continue; }
        q.life -= dt; const u = 1 - q.life / q.max;
        q.s.position.x += q.vx * dt; q.s.position.y += q.vy * dt; q.s.position.z += q.vz * dt;
        q.s.scale.setScalar(q.size * (0.5 + u * 1.2)); q.s.material.opacity = Math.sin(u * Math.PI) * 0.55;
      }
    },
  };
}
