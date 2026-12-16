// 후룹라이드 물보라: 물방울(인스턴스) + 양옆으로 V 자로 솟는 물막 + 물안개 + 물결 고리.
// big(x, y, z, dx, dz, k) = 배가 (dx, dz) 쪽으로 물에 처박힐 때, k 0..1 세기. 모든 탭에서 같은 시각에 일어나니 서로 맞출 필요 없음.
import * as THREE from 'three';
import { Q } from './quality.js';

export function createSplash(scene, low) {
  const N = low ? 220 : 650;
  const dropM = new THREE.MeshStandardMaterial({ color: '#e9f6ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85, depthWrite: false });
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, low ? 5 : 8, low ? 4 : 6), dropM, N);
  drops.name = 'live-splash'; drops.frustumCulled = false; drops.count = 0; scene.add(drops);
  const D = Array.from({ length: N }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, f: 0 }));
  let di = 0;
  // 물막: 위가 넓게 벌어지는 휘어진 판(투명, 위로 갈수록 옅게)
  const sheetTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 128, 0, 0); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(235,248,255,.6)'); g.addColorStop(1, 'rgba(235,248,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 128); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`; x.fillRect(Math.random() * 64, Math.random() * 128, 1 + Math.random() * 3, 4 + Math.random() * 18); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const sheetG = new THREE.PlaneGeometry(1, 1, 6, 6); { const p = sheetG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + 0.5; p.setZ(i, -x * x * 0.9 - y * y * 0.35); p.setY(i, y); } sheetG.computeVertexNormals(); }
  const sheets = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(sheetG, new THREE.MeshBasicMaterial({ map: sheetTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; m.name = 'live-sheet'; m.renderOrder = 6; scene.add(m); sheets.push({ m, t: 9, life: 1, h: 1, w: 1 }); }
  // 물안개: 큰 흰 스프라이트
  const mistTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const mists = []; for (let i = 0; i < (low ? 6 : 14); i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, transparent: true, opacity: 0, depthWrite: false })); s.visible = false; scene.add(s); mists.push({ s, t: 9, life: 2, vx: 0, vy: 0, vz: 0, k: 1 }); }
  let mi = 0, si = 0;
  // 물결 고리
  const ringM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false });
  const rings = []; for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), ringM.clone()); m.visible = false; scene.add(m); rings.push({ m, t: 9 }); }
  let ri = 0;
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const drop = (x, y, z, vx, vy, vz, s, f) => { const d = D[di]; di = (di + 1) % N; Object.assign(d, { on: true, x, y, z, vx, vy, vz, s, f }); };
  const api = {
    // dx, dz: 배가 가는 방향(단위), k: 세기
    big(x, y, z, dx, dz, k = 1, floorY = y) {
      const lx = -dz, lz = dx, n = Math.round(N * 0.7 * k);
      for (let i = 0; i < n; i++) { // 양옆으로 V 자: 옆으로 세게, 위로 높게, 앞쪽으로 조금
        const side = i % 2 ? 1 : -1, up = 6 + Math.random() * 9 * k, out = (3 + Math.random() * 6) * k, fw = (Math.random() - 0.2) * 5;
        drop(x + lx * side * (0.6 + Math.random() * 0.8), y + 0.2, z + lz * side * (0.6 + Math.random() * 0.8), lx * side * out + dx * fw, up, lz * side * out + dz * fw, 0.05 + Math.random() * 0.1, floorY);
      }
      for (let i = 0; i < n * 0.3; i++) { const a = Math.random() * 6.28; drop(x + dx * 1.5, y + 0.3, z + dz * 1.5, Math.cos(a) * 2 + dx * 6, 9 + Math.random() * 7 * k, Math.sin(a) * 2 + dz * 6, 0.06 + Math.random() * 0.12, floorY); } // 앞으로 솟는 기둥
      for (const side of [-1, 1]) for (let j = 0; j < 3; j++) { const S = sheets[si]; si = (si + 1) % sheets.length; S.t = -j * 0.05; S.life = 1.3 + j * 0.2; S.h = (4.5 + j * 2) * k; S.w = (3.5 + j) * k; S.m.position.set(x + lx * side * (0.9 + j * 0.3) + dx * (0.5 + j), y, z + lz * side * (0.9 + j * 0.3) + dz * (0.5 + j)); S.m.rotation.set(0, Math.atan2(lx * side, lz * side), 0); S.m.rotateX(-0.25 - j * 0.12); S.m.visible = true; }
      for (let i = 0; i < mists.length * k; i++) { const M = mists[mi]; mi = (mi + 1) % mists.length; M.t = 0; M.life = 2 + Math.random() * 1.5; M.k = (3 + Math.random() * 4) * k; M.s.position.set(x + (Math.random() - 0.5) * 3, y + 1 + Math.random() * 2, z + (Math.random() - 0.5) * 3); M.vx = (Math.random() - 0.5) * 2 + dx * 2; M.vy = 1 + Math.random() * 1.5; M.vz = (Math.random() - 0.5) * 2 + dz * 2; M.s.visible = true; }
      for (let i = 0; i < 3; i++) { const Rg = rings[ri]; ri = (ri + 1) % rings.length; Rg.t = -i * 0.25; Rg.m.position.set(x + dx * 2, floorY + 0.03, z + dz * 2); Rg.k = (5 + i * 3) * k; Rg.m.visible = true; }
    },
    small(x, y, z, dx, dz) { api.big(x, y, z, dx, dz, 0.35, y); },
    // 배 옆 잔물보라(달리는 동안)
    spray(x, y, z, n = 3) { for (let i = 0; i < n; i++) drop(x + (Math.random() - 0.5), y + 0.1, z + (Math.random() - 0.5), (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.03 + Math.random() * 0.05, y); },
    // 뱃머리 물보라(달리는 내내): 속도 v 에 비례해 양옆으로 V 자로 튐, 굽은 곳은 바깥(sideK)으로 더
    bow(x, y, z, dx, dz, v, sideK = 0) {
      const lx = -dz, lz = dx, n = Math.min(10, Math.round(v * 0.6));
      for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, w = 1 + side * sideK, out = (0.8 + Math.random() * 1.6) * v * 0.22 * w;
        drop(x + dx * 1.9 + lx * side * 0.6, y + 0.15, z + dz * 1.9 + lz * side * 0.6, lx * side * out + dx * v * 0.5, 1.2 + Math.random() * v * 0.32 * w, lz * side * out + dz * v * 0.5, 0.035 + Math.random() * 0.06, y - 0.2); }
    },
    update(dt) {
      let k = 0;
      for (const d of D) {
        if (!d.on) continue;
        d.vy -= 9.8 * dt; d.vx *= 1 - dt * 0.4; d.vz *= 1 - dt * 0.4; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
        if (d.y < d.f) { d.on = false; continue; }
        const sp = Math.hypot(d.vx, d.vy, d.vz); pv.set(d.vx, d.vy, d.vz).normalize(); q.setFromUnitVectors(UPV, pv); sc.set(d.s, d.s * (1 + Math.min(3, sp * 0.12)), d.s);
        pv.set(d.x, d.y, d.z); mt.compose(pv, q, sc); drops.setMatrixAt(k++, mt);
      }
      drops.count = k; if (k) drops.instanceMatrix.needsUpdate = true;
      for (const S of sheets) { if (!S.m.visible) continue; S.t += dt; const u = Math.max(0, S.t) / S.life; if (u >= 1) { S.m.visible = false; continue; } const up = Math.sin(Math.min(1, u * 1.6) * Math.PI / 2); S.m.scale.set(S.w * (0.4 + u), S.h * up * (1 - u * 0.35), 1); S.m.material.opacity = 0.75 * (1 - u) * Math.min(1, S.t * 12); }
      for (const M of mists) { if (!M.s.visible) continue; M.t += dt; const u = M.t / M.life; if (u >= 1) { M.s.visible = false; continue; } M.s.position.x += M.vx * dt; M.s.position.y += M.vy * dt; M.s.position.z += M.vz * dt; M.s.scale.setScalar(M.k * (0.5 + u)); M.s.material.opacity = 0.5 * (1 - u); }
      for (const Rg of rings) { if (!Rg.m.visible) continue; Rg.t += dt; const u = Math.max(0, Rg.t) / 1.6; if (u >= 1) { Rg.m.visible = false; continue; } Rg.m.scale.setScalar(0.5 + u * Rg.k); Rg.m.material.opacity = 0.7 * (1 - u) * (Rg.t > 0 ? 1 : 0); }
    },
  };
  return api;
}
const UPV = new THREE.Vector3(0, 1, 0);
