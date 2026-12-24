// 범퍼카(놀이공원 북동, amuse.js 가 부른다): 철골 지붕 + 천장 전기 그물 + 고무 테두리 + 반짝이 바닥, 차 10대.
// 차 옆 1.6m 안에서 Shift 로 타고(W/S 가속·후진, A/D 핸들) Shift 로 내린다. 내 차 물리는 내가 계산하고
// P2P 상태 bu:[차 번호, x, z, ry] 로 보낸다. 다른 사람 차와 부딪히면 P2P 'bump' {to, vx, vz} 로 그 사람에게 미는 힘을 보낸다.
// 빈 차는 마지막 자리에 서 있다가 30초 뒤 제자리로 미끄러져 돌아간다.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { NOW } from './daytime.js';
import { M, tex } from './bkit.js';
import { put, mats, rod, bulbs, fontTex, mergeGroup, LOW } from './rides.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
export const BC_W = 14, BC_D = 10, CAR_R = 0.95; // 링크 반 폭·반 깊이(로컬 x·z), 차 반지름
const COLS = ['#cc0000', '#1474c8', '#f1c232', '#6aa84f', '#e69138'];

function carModel(color) {
  const m = mats(), g = new THREE.Group(), body = M(color, { rough: 0.25, metal: 0.35 });
  const sh = new THREE.Shape(); const w = 0.78, d = 1.0, r = 0.42;
  sh.moveTo(-w + r, -d); sh.lineTo(w - r, -d); sh.quadraticCurveTo(w, -d, w, -d + r); sh.lineTo(w, d - r); sh.quadraticCurveTo(w, d, w - r, d); sh.lineTo(-w + r, d); sh.quadraticCurveTo(-w, d, -w, d - r); sh.lineTo(-w, -d + r); sh.quadraticCurveTo(-w, -d, -w + r, -d);
  const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 4, curveSegments: 10 }); bg.rotateX(-Math.PI / 2); bg.translate(0, 0.22, 0);
  g.add(mk(bg, body));
  // 고무 범퍼 링(검정 도넛을 차 모양으로 늘림)
  g.add(put(mk(new THREE.TorusGeometry(1.0, 0.16, 10, 40), M('#1b1c1f', { rough: 0.9 })), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, 0.25, 0), scale: V(0.9, 1.1, 1) }));
  // 앞 덮개(높게 솟은 코)·좌석·등받이·핸들
  g.add(put(mk(new THREE.SphereGeometry(0.62, 16, 10, 0, TAU, 0, Math.PI / 2), body), { position: V(0, 0.68, 0.42), scale: V(1.05, 0.6, 0.9) }));
  g.add(put(mk(new THREE.BoxGeometry(0.9, 0.12, 0.6), M('#26282c', { rough: 0.6 })), { position: V(0, 0.66, -0.35) }));
  g.add(put(mk(new THREE.BoxGeometry(0.95, 0.7, 0.18), body), { position: V(0, 0.95, -0.78), rotation: new THREE.Euler(-0.15, 0, 0) }));
  g.add(put(mk(new THREE.BoxGeometry(0.85, 0.5, 0.06), M('#26282c', { rough: 0.6 })), { position: V(0, 1.0, -0.68), rotation: new THREE.Euler(-0.15, 0, 0) }));
  rod(g, V(0, 0.75, 0.3), V(0, 1.0, 0.05), 0.03, m.steel, 6);
  g.add(put(mk(new THREE.TorusGeometry(0.17, 0.025, 6, 20), M('#111')), { position: V(0, 1.02, 0.03), rotation: new THREE.Euler(-1.0, 0, 0) }));
  // 뒤 막대: 천장 그물까지
  rod(g, V(0, 0.9, -0.95), V(0, 3.55, -0.95), 0.035, m.steel, 6);
  g.add(put(mk(new THREE.CylinderGeometry(0.07, 0.07, 0.25, 8), m.black), { position: V(0, 3.45, -0.95) }));
  // 앞 번호 원 + 반짝 테
  g.add(put(mk(new THREE.TorusGeometry(0.98, 0.03, 6, 40), m.gold), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(0, 0.5, 0), scale: V(0.85, 1.05, 1) }));
  return mergeGroup(g, 'live-bcar');
}

export function* buildBumper(add, scene, cx, cz) {
  const m = mats(), rects = [], colliders = [];
  const st = new THREE.Group(); st.position.set(cx, 0, cz); add(st);
  // 바닥: 짙은 남색 + 반짝이(작은 점), 링크 밖은 콘크리트 테두리
  const floorT = tex(512, 512, (x, w, h) => { x.fillStyle = '#141c36'; x.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { x.fillStyle = ['rgba(255,255,255,.55)', 'rgba(120,180,255,.6)', 'rgba(255,120,220,.5)'][i % 3]; x.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6); } x.strokeStyle = 'rgba(255,255,255,.05)'; x.lineWidth = 2; for (let k = 0; k < w; k += 64) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, h); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(w, k); x.stroke(); } }, [4, 3]); yield;
  st.add(put(mk(new THREE.BoxGeometry(BC_W * 2 + 3, 0.1, BC_D * 2 + 3), m.conc), { position: V(0, 0.05, 0) }));
  st.add(put(mk(new THREE.BoxGeometry(BC_W * 2, 0.04, BC_D * 2), M('#fff', { map: floorT, rough: 0.15, metal: 0.4 })), { position: V(0, 0.12, 0) }));
  // 고무 테두리(입구 서쪽 가운데만 비움)
  const rubber = M('#1b1c1f', { rough: 0.85 }), stripe = M('#f1c232', { rough: 0.5 });
  const GAP = 1.6;
  for (const [x0, z0, x1, z1] of [[-BC_W, -BC_D, BC_W, -BC_D], [BC_W, -BC_D, BC_W, BC_D], [BC_W, BC_D, -BC_W, BC_D], [-BC_W, BC_D, -BC_W, GAP], [-BC_W, -GAP, -BC_W, -BC_D]]) {
    const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0);
    st.add(put(mk(new THREE.BoxGeometry(L + 0.5, 0.5, 0.5), rubber), { position: V((x0 + x1) / 2, 0.35, (z0 + z1) / 2), rotation: new THREE.Euler(0, -a, 0) }));
    st.add(put(mk(new THREE.BoxGeometry(L + 0.52, 0.08, 0.52), stripe), { position: V((x0 + x1) / 2, 0.52, (z0 + z1) / 2), rotation: new THREE.Euler(0, -a, 0) }));
    const t = 0.3, xa = Math.min(x0, x1) - t, xb = Math.max(x0, x1) + t, za = Math.min(z0, z1) - t, zb = Math.max(z0, z1) + t; yield;
    rects.push({ x0: cx + xa, x1: cx + xb, z0: cz + za, z1: cz + zb });
  } yield;
  // 철골 기둥 8개 + 지붕(빨강·흰 줄 테두리) + 천장 그물
  const roofY = 5.2, NY = 3.6;
  for (const sx of [-1, -1 / 3, 1 / 3, 1]) for (const sz of [-1, 1]) { const x = sx * (BC_W + 1.1), z = sz * (BC_D + 1.1); st.add(put(mk(new THREE.BoxGeometry(0.35, roofY, 0.35), m.black), { position: V(x, roofY / 2, z) })); colliders.push({ x: cx + x, z: cz + z, r: 0.35 }); } yield;
  st.add(put(mk(new THREE.BoxGeometry(BC_W * 2 + 3.4, 0.5, BC_D * 2 + 3.4), m.white), { position: V(0, roofY + 0.25, 0) }));
  const edge = tex(512, 32, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#fff' : '#cc0000'; x.fillRect((i * w) / 16, 0, w / 16 + 1, h); } }, [6, 1]);
  st.add(put(mk(new THREE.BoxGeometry(BC_W * 2 + 3.5, 0.6, BC_D * 2 + 3.5), M('#fff', { map: edge, rough: 0.6 })), { position: V(0, roofY - 0.05, 0) }));
  for (let x = -BC_W; x <= BC_W; x += 4) { rod(st, V(x, roofY - 0.3, -BC_D - 1), V(x, roofY - 0.3, BC_D + 1), 0.08, m.black, 6); yield; } yield;
  const netT = tex(256, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#c8ccd2'; x.lineWidth = 3; for (let k = 0; k <= w; k += 32) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, h); x.stroke(); x.beginPath(); x.moveTo(0, k); x.lineTo(w, k); x.stroke(); } }, [7, 5]);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(BC_W * 2, BC_D * 2), new THREE.MeshStandardMaterial({ map: netT, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.4 }));
  net.rotation.x = Math.PI / 2; yield; net.position.set(0, NY, 0); st.add(net);
  // 네온 간판(서쪽 입구 위, 양면) BUMPER CARS
  const sg = fontTex(1024, 256, (x, w, h) => { x.fillStyle = '#0b0d14'; x.fillRect(0, 0, w, h); x.shadowColor = '#ff4fd8'; x.shadowBlur = 26; x.strokeStyle = '#ff7be3'; x.lineWidth = 10; x.strokeRect(14, 14, w - 28, h - 28); x.font = '800 130px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = '#3ad1ff'; x.fillStyle = '#bff3ff'; x.fillText('BUMPER CARS', w / 2, h / 2 + 6); });
  const sgM = new THREE.MeshStandardMaterial({ map: sg, emissive: '#ffffff', emissiveMap: sg, emissiveIntensity: 0.5, roughness: 0.4 }); yield;
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), sgM); b.position.set(-BC_W - 1.85 + s * 0.06, roofY + 1.6, 0); b.rotation.y = s < 0 ? -Math.PI / 2 : Math.PI / 2; st.add(b); yield; } yield;
  st.add(put(mk(new THREE.BoxGeometry(0.1, 2.5, 9.3), m.black), { position: V(-BC_W - 1.85, roofY + 1.6, 0) }));
  // 지붕 둘레 전구
  const bl = []; for (let i = 0; i <= 40; i++) { const f = i / 40; for (const z of [-BC_D - 1.8, BC_D + 1.8]) bl.push(V(cx - BC_W - 1.8 + f * (BC_W * 2 + 3.6), roofY - 0.1, cz + z)); yield; } yield;
  for (let i = 0; i <= 28; i++) { const f = i / 28; for (const x of [-BC_W - 1.8, BC_W + 1.8]) bl.push(V(cx + x, roofY - 0.1, cz - BC_D - 1.8 + f * (BC_D * 2 + 3.6))); yield; } yield;
  const lights = bulbs(bl, 0.5, '#ffd0f4'); scene.add(lights);

  // 차
  const N = 10, home = [], cars = [];
  for (let i = 0; i < N; i++) { const row = i < 5 ? -1 : 1, k = i % 5; home.push({ x: -8 + k * 4, z: row * 6.5, ry: Math.PI / 2 }); yield; } yield;
  const protos = []; for (const c of COLS) { protos.push(carModel(c)); yield; }
  for (let i = 0; i < N; i++) {
    const g = protos[i % 5].clone(); g.name = 'live-bcar'; scene.add(g);
    const h = home[i]; cars.push({ g, x: h.x, z: h.z, ry: h.ry, vx: 0, vz: 0, w: 0, by: null, seen: 0, idleT: 0 });
    yield;
  } yield;
  const spark = bulbs(Array.from({ length: N }, () => V(0, -50, 0)), 0.9, '#bfe8ff'); spark.name = 'live-bcspark'; scene.add(spark);
  const sp = spark.geometry.attributes.position;

  const out = { rects, colliders, mine: null, labels: [{ n: '범퍼카', x: cx, z: cz }], cx, cz };
  const loc = (x, z) => ({ x: x - cx, z: z - cz });
  const inRink = (x, z) => { const p = loc(x, z); return Math.abs(p.x) < BC_W && Math.abs(p.z) < BC_D; };
  out.inRink = inRink;
  // 탈 차: 1.6m 안 빈 차(taken: 다른 사람이 탄 번호 Set)
  out.near = (px, pz, taken) => { const p = loc(px, pz); let best = null, bd = 1.8; for (let i = 0; i < N; i++) { const c = cars[i]; if (c.by || taken.has(i)) continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = i; } } return best; }; yield;
  out.enter = (i, uid) => { const c = cars[i]; c.by = uid; c.vx = c.vz = c.w = 0; out.mine = i; return { x: cx + c.x, z: cz + c.z, ry: c.ry }; };
  out.leave = () => { const i = out.mine; if (i == null) return null; const c = cars[i]; c.by = null; c.idleT = 0; c.vx = c.vz = 0; out.mine = null; const sx = Math.cos(c.ry), sz = -Math.sin(c.ry); let x = c.x + sx * 1.5, z = c.z + sz * 1.5; x = Math.max(-BC_W + 0.6, Math.min(BC_W - 0.6, x)); z = Math.max(-BC_D + 0.6, Math.min(BC_D - 0.6, z)); return { x: cx + x, z: cz + z, ry: c.ry }; }; yield;
  out.state = () => { const i = out.mine; if (i == null) return null; const c = cars[i]; return [i, Math.round(c.x * 100) / 100, Math.round(c.z * 100) / 100, Math.round(c.ry * 100) / 100]; };
  out.carPos = (i) => { const c = cars[i]; return c ? { x: cx + c.x, z: cz + c.z, ry: c.ry } : null; };
  let bumpCb = null; out.onBump = (f) => { bumpCb = f; };
  let impulse = null; out.push = (vx, vz) => { impulse = { vx, vz }; };
  // 내 차: thr -1..1(W/S), steer -1..1(A/D). 돌려줌: { x, z, ry, hit } (세계 좌표, hit = 부딪힌 세기)
  out.drive = (dt, thr, steer, snd) => {
    const i = out.mine; if (i == null) return null; const c = cars[i];
    const fx = Math.sin(c.ry), fz = Math.cos(c.ry);
    let vf = c.vx * fx + c.vz * fz, vs = c.vx * fz - c.vz * fx;
    vf += thr * (thr * vf < 0 ? 9 : 6) * dt; vf *= Math.exp(-dt * (thr ? 0.6 : 1.6)); vf = Math.max(-2.5, Math.min(5.5, vf));
    vs *= Math.exp(-dt * 6);
    c.w += (steer * 2.4 - c.w) * Math.min(1, dt * 8); c.ry += c.w * dt * (vf < -0.2 ? -1 : 1);
    const nfx = Math.sin(c.ry), nfz = Math.cos(c.ry);
    c.vx = nfx * vf + nfz * vs; c.vz = nfz * vf - nfx * vs;
    if (impulse) { c.vx += impulse.vx; c.vz += impulse.vz; impulse = null; snd?.bump?.(cx + c.x, 0.6, cz + c.z, 1); }
    c.x += c.vx * dt; c.z += c.vz * dt;
    let hit = 0;
    const lx = BC_W - CAR_R, lz = BC_D - CAR_R;
    if (Math.abs(c.x) > lx) { hit = Math.max(hit, Math.abs(c.vx)); c.x = Math.sign(c.x) * lx; c.vx = -c.vx * 0.6; }
    if (Math.abs(c.z) > lz) { hit = Math.max(hit, Math.abs(c.vz)); c.z = Math.sign(c.z) * lz; c.vz = -c.vz * 0.6; }
    for (let j = 0; j < N; j++) {
      if (j === i) continue; const o = cars[j], dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz);
      if (d < CAR_R * 2 && d > 1e-4) {
        const nx = dx / d, nz = dz / d, ov = CAR_R * 2 - d, rv = (c.vx - (o.vx || 0)) * nx + (c.vz - (o.vz || 0)) * nz;
        c.x += nx * ov * (o.by ? 1 : 0.5); c.z += nz * ov * (o.by ? 1 : 0.5);
        if (rv < 0) {
          const j2 = -rv * 0.85; c.vx += nx * j2; c.vz += nz * j2; hit = Math.max(hit, -rv);
          if (o.by) bumpCb?.(o.by, -nx * j2, -nz * j2); // 탄 사람에게 미는 힘
          else { o.x -= nx * ov * 0.5; o.z -= nz * ov * 0.5; o.vx = -nx * j2; o.vz = -nz * j2; o.idleT = 0; }
        }
      }
    }
    if (hit > 0.8) { snd?.bump?.(cx + c.x, 0.6, cz + c.z, Math.min(1.2, hit / 4)); c.spark = 0.25; }
    return { x: cx + c.x, z: cz + c.z, ry: c.ry, hit };
  }; yield;
  // 다른 사람: bu = [i, x, z, ry] (로컬)
  const remote = new Map();
  out.setRemote = (uid, bu) => { if (!bu) { remote.delete(uid); return; } remote.set(uid, bu); };
  out.update = (dt, cam, now) => {
    const near = Math.hypot(cam.x - cx, cam.z - cz) < 140;
    lights.material.opacity = 0.35 + 0.65 * NOW.lamp; sgM.emissiveIntensity = 0.5 + NOW.lamp * 1.2;
    const by = new Map(); for (const [u, b] of remote) if (Array.isArray(b) && b[0] >= 0 && b[0] < N) by.set(b[0], { u, b });
    for (let i = 0; i < N; i++) {
      const c = cars[i];
      if (i === out.mine) { /* 내가 움직임 */ }
      else if (by.has(i)) { const { u, b } = by.get(i); const px = c.x, pz = c.z; c.x += (b[1] - c.x) * Math.min(1, dt * 14); c.z += (b[2] - c.z) * Math.min(1, dt * 14); let d = b[3] - c.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); c.ry += d * Math.min(1, dt * 12); c.vx = (c.x - px) / Math.max(dt, 1e-3); c.vz = (c.z - pz) / Math.max(dt, 1e-3); c.by = u; c.idleT = 0; }
      else {
        c.by = null; c.vx *= Math.exp(-dt * 2); c.vz *= Math.exp(-dt * 2); c.x += c.vx * dt; c.z += c.vz * dt;
        c.x = Math.max(-BC_W + CAR_R, Math.min(BC_W - CAR_R, c.x)); c.z = Math.max(-BC_D + CAR_R, Math.min(BC_D - CAR_R, c.z));
        c.idleT += dt; if (c.idleT > 30) { const h = home[i], k = Math.min(1, dt * 0.8); c.x += (h.x - c.x) * k; c.z += (h.z - c.z) * k; let d = h.ry - c.ry; d = Math.atan2(Math.sin(d), Math.cos(d)); c.ry += d * k; }
      }
      c.g.visible = near; c.g.position.set(cx + c.x, 0.12, cz + c.z); c.g.rotation.y = c.ry;
      c.spark = Math.max(0, (c.spark || 0) - dt);
      const moving = Math.hypot(c.vx, c.vz) > 1.2 && c.by;
      if ((moving && Math.random() < dt * 6) || c.spark > 0) sp.setXYZ(i, cx + c.x - Math.sin(c.ry) * 0.95, NY - 0.02, cz + c.z - Math.cos(c.ry) * 0.95); else sp.setXYZ(i, 0, -50, 0);
    }
    sp.needsUpdate = true;
  };
  return out;
}
