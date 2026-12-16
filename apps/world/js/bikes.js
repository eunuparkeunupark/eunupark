// 공원 자전거: 둘레길 안쪽 가장자리와 길가에 세워 둔 자전거(PC 24·모바일 14대, 자리는 모두에게 같음).
// Shift 로 타고 내린다. 타면 W 페달(가속)·S 브레이크·A/D 핸들, 놓으면 천천히 선다. 길 위 최고 11 m/s, 잔디 7 m/s.
// 동기화: 타는 사람 P2P 상태의 bk(자전거 번호)·bc(크랭크 각)·ln(기울기), 내리면 P2P 이벤트 bike {id,x,z,ry}.
// 뒷자리: 누가 탄 자전거 옆에서 Shift → 짐받이 방석에 앉아(P2P 상태 bp = 자전거 번호, 포즈 'bike2') 그 자전거를 따라간다. 운전자가 내리면 같이 내린다.
// 아무도 안 탄 채 2분이 지나면 제자리로 돌아간다(각자 계산).
import * as THREE from 'three';
import { Q } from './quality.js';
import { mergeGeometries } from 'three/addons/BufferGeometryUtils.js';

export const SEAT_Y = 0.4;   // 탄 사람(앉은 포즈) 몸을 이만큼 올린다 → 안장 높이
export const RIDER_Z = -0.14; // 탄 사람 자리(자전거 가운데 기준 뒤로)
export const PASS_Y = 0.22, PASS_Z = -0.74; // 뒷자리(짐받이 방석)에 탄 사람 자리
export const BB = { y: 0.3, z: -0.02, r: 0.17 }; // 페달 축(높이·앞뒤)·크랭크 길이
const WR = 0.34, WB = 0.52; // 바퀴 반지름, 축 위치(±z)
const PARK_LEAN = -0.12; // 세워 둔 자전거는 받침대 쪽(왼쪽)으로 살짝 기움
const MAX_PATH = 11, MAX_GRASS = 7, BACK = 120000;
const COLORS = ['#c0392b', '#1f5fa8', '#2e8b57', '#f2b134', '#222831', '#e9e4da'];

// 색칠한 지오메트리(정점 색) 합치기
function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const Y = new THREE.Vector3(0, 1, 0);
function tube(a, b, r, c, seg = 8) { // a→b 관
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length();
  const g = new THREE.CylinderGeometry(r, r, l, seg, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return paint(g, c);
}
function box(w, h, d, x, y, z, c, rx = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); return paint(g, c); }

function wheelGeo() {
  const parts = [];
  const tire = new THREE.TorusGeometry(WR - 0.025, 0.028, 8, 32); tire.rotateY(Math.PI / 2); parts.push(paint(tire, '#1b1b1b'));
  const rim = new THREE.TorusGeometry(WR - 0.06, 0.012, 6, 32); rim.rotateY(Math.PI / 2); parts.push(paint(rim, '#c9ccd0'));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, s = i % 2 ? 1 : -1; parts.push(tube([s * 0.025, 0, 0], [0, Math.sin(a) * (WR - 0.065), Math.cos(a) * (WR - 0.065)], 0.0035, '#d8dadd', 3)); }
  const hub = new THREE.CylinderGeometry(0.025, 0.025, 0.09, 10); hub.rotateZ(Math.PI / 2); parts.push(paint(hub, '#9aa0a6'));
  return mergeGeometries(parts);
}
function bodyGeo(c) { // 프레임·안장·뒤 흙받기·체인
  const BBp = [0, BB.y, BB.z], ST = [0, 0.78, -0.2], HT = [0, 0.84, 0.36], HB = [0, 0.66, 0.4], RA = [0, WR, -WB];
  const p = [
    tube(BBp, ST, 0.022, c), tube(ST, HT, 0.02, c), tube(BBp, HB, 0.025, c), tube(HB, HT, 0.026, c),
    tube([0.05, BB.y, BB.z], [0.05, WR, -WB], 0.012, c), tube([-0.05, BB.y, BB.z], [-0.05, WR, -WB], 0.012, c),
    tube([0.045, 0.77, -0.21], [0.05, WR, -WB], 0.011, c), tube([-0.045, 0.77, -0.21], [-0.05, WR, -WB], 0.011, c),
    tube(ST, [0, 0.88, -0.24], 0.013, '#9aa0a6'),
    box(0.13, 0.045, 0.24, 0, 0.9, -0.25, '#1d1d1d'), box(0.17, 0.04, 0.1, 0, 0.895, -0.33, '#1d1d1d'),
    tube([0.07, BB.y + 0.07, BB.z], [0.07, WR + 0.03, -WB], 0.006, '#3a3a3a', 4), tube([0.07, BB.y - 0.07, BB.z], [0.07, WR - 0.03, -WB], 0.006, '#3a3a3a', 4),
  ];
  const ring = new THREE.TorusGeometry(0.085, 0.012, 6, 20); ring.rotateY(Math.PI / 2); ring.translate(0.065, BB.y, BB.z); p.push(paint(ring, '#7d8288'));
  const fend = new THREE.TorusGeometry(WR + 0.03, 0.03, 4, 16, Math.PI * 0.55); fend.scale(1, 1, 1); fend.rotateY(Math.PI / 2); fend.rotateX(-Math.PI * 0.1); fend.translate(0, WR, -WB); p.push(paint(fend, c));
  const rack = box(0.16, 0.015, 0.56, 0, WR + 0.34, -WB - 0.12, '#2a2a2a'); p.push(rack, box(0.2, 0.05, 0.5, 0, WR + 0.37, -WB - 0.14, '#1d1d1d'), tube([0.07, WR + 0.33, -WB - 0.38], [0.05, WR + 0.08, -WB - 0.1], 0.007, '#2a2a2a', 4), tube([-0.07, WR + 0.33, -WB - 0.38], [-0.05, WR + 0.08, -WB - 0.1], 0.007, '#2a2a2a', 4), tube([0.12, WR, -WB], [0.17, WR, -WB], 0.012, '#9aa0a6', 6), tube([-0.12, WR, -WB], [-0.17, WR, -WB], 0.012, '#9aa0a6', 6), tube([0.07, WR + 0.33, -WB + 0.15], [0.05, WR, -WB], 0.007, '#2a2a2a', 4), tube([-0.07, WR + 0.33, -WB + 0.15], [-0.05, WR, -WB], 0.007, '#2a2a2a', 4));
  return mergeGeometries(p);
}
function frontGeo(c) { // 포크·핸들(조향축 기준 원점, 자전거 z=0.38 에 둔다)
  const o = 0.38, FA = [0, WR, WB - o];
  const p = [
    tube([0.045, 0.66, 0.02], [0.05, WR, FA[2]], 0.013, c), tube([-0.045, 0.66, 0.02], [-0.05, WR, FA[2]], 0.013, c),
    tube([0, 0.66, 0.02], [0, 0.98, -0.03], 0.016, '#9aa0a6'), tube([0, 0.98, -0.03], [0, 1.0, -0.12], 0.015, '#9aa0a6'),
    tube([-0.27, 1.0, -0.14], [0.27, 1.0, -0.14], 0.013, '#b9bec4'),
    tube([-0.27, 1.0, -0.14], [-0.33, 1.0, -0.2], 0.019, '#1d1d1d'), tube([0.27, 1.0, -0.14], [0.33, 1.0, -0.2], 0.019, '#1d1d1d'),
    box(0.09, 0.07, 0.04, 0, 0.9, 0.06, '#e8e2c8'), // 전조등
  ];
  const fend = new THREE.TorusGeometry(WR + 0.03, 0.03, 4, 16, Math.PI * 0.5); fend.rotateY(Math.PI / 2); fend.rotateX(Math.PI * 0.32); fend.translate(0, WR, FA[2]); p.push(paint(fend, c));
  return mergeGeometries(p);
}
function crankGeo() {
  const p = [];
  for (const s of [-1, 1]) {
    p.push(tube([s * 0.075, 0, 0], [s * 0.075, s * BB.r, 0], 0.012, '#5c6166', 6)); // x<0 쪽은 아래, x>0 쪽은 위(서로 반대)
    p.push(box(0.1, 0.022, 0.07, s * 0.12, s * BB.r, 0, '#262626'));
  }
  p.push(tube([-0.08, 0, 0], [0.08, 0, 0], 0.014, '#5c6166', 6));
  const g = mergeGeometries(p); return g;
}

// 자리: 둘레길(둥근 직사각형) 안쪽 가장자리 + 길가. 콜라이더·벤치·광장은 피한다
function spotsFor(map, loop, n) {
  const out = [], ok = (x, z, m = 1.4) => {
    for (const c of map.colliders) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + m) ** 2) return false;
    for (const b of map.benches) for (const s of b.seats) if ((x - s.x) ** 2 + (z - s.z) ** 2 < 2.6) return false;
    if (Math.hypot(x - map.plaza.x, z - map.plaza.z) < map.plaza.r + 2 || Math.hypot(x - map.deskArea.x, z - map.deskArea.z) < map.deskArea.r + 2.5) return false;
    if (x > 78) return false; // 스포츠 구역
    if (out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 36)) return false;
    return true;
  };
  const loopC = [], pathC = [];
  // 둘레길: 네 변을 따라 안쪽 가장자리(길 폭 2.4 → 가운데에서 1.9m 안쪽), 길과 나란히
  const off = 1.9;
  for (let x = -loop.x + 14; x <= loop.x - 14; x += 26) { loopC.push({ x, z: -loop.z + off, ry: Math.PI / 2 }); loopC.push({ x: x + 13, z: loop.z - off, ry: -Math.PI / 2 }); }
  for (let z = -loop.z + 14; z <= loop.z - 14; z += 26) { loopC.push({ x: -loop.x + off, z, ry: 0 }); }
  // 길가: 길 중심선에서 폭/2 + 0.7, 길과 나란히
  for (const p of map.paths) {
    if (p.am) continue; // 놀이공원 길에는 자전거를 두지 않는다
    let acc = 9;
    for (let i = 1; i < p.pts.length; i++) {
      const [x0, z0] = p.pts[i - 1], [x1, z1] = p.pts[i], d = Math.hypot(x1 - x0, z1 - z0); acc += d;
      if (acc < 22) continue; acc = 0;
      const tx = (x1 - x0) / d, tz = (z1 - z0) / d, s = i % 2 ? 1 : -1, o = p.w / 2 + 0.75;
      pathC.push({ x: x1 - tz * o * s, z: z1 + tx * o * s, ry: Math.atan2(tx, tz) });
    }
  }
  const L = loopC.filter((c) => ok(c.x, c.z)), Pc = [];
  for (const c of pathC) if (ok(c.x, c.z)) Pc.push(c);
  for (let i = 0; out.length < n && (i < L.length || i < Pc.length); i++) {
    if (i < L.length && ok(L[i].x, L[i].z)) out.push(L[i]);
    if (out.length < n && i < Pc.length && ok(Pc[i].x, Pc[i].z)) out.push(Pc[i]);
  }
  return out;
}

export function createBikes({ scene, map, mobile, loop }) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
  const wheel = wheelGeo(), crank = crankGeo();
  const bodies = COLORS.map((c) => bodyGeo(c)), fronts = COLORS.map((c) => frontGeo(c));
  const spots = spotsFor(map, loop, Q.bikes);
  const mesh = (g) => { const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m; };
  const list = spots.map((s, id) => {
    const g = new THREE.Group(), lean = new THREE.Group(); g.add(lean);
    const ci = id % COLORS.length;
    lean.add(mesh(bodies[ci]));
    const rw = mesh(wheel); rw.position.set(0, WR, -WB); lean.add(rw);
    const fr = new THREE.Group(); fr.position.set(0, 0, 0.38); lean.add(fr); fr.add(mesh(fronts[ci]));
    const fw = mesh(wheel); fw.position.set(0, WR, WB - 0.38); fr.add(fw);
    const ck = mesh(crank); ck.position.set(0, BB.y, BB.z); lean.add(ck);
    // 세워 둔 자전거는 받침대로 살짝 기운다
    g.position.set(s.x, 0, s.z); g.rotation.y = s.ry; scene.add(g);
    return { id, home: { ...s }, x: s.x, z: s.z, ry: s.ry, rider: null, idleAt: 0, g, lean, rw, fw, fr, ck, spin: 0, crank: 0, steer: 0, ln: PARK_LEAN };
  });
  for (const b of list) b.lean.rotation.z = b.ln;

  // 내가 타는 자전거
  const R = { id: -1, v: 0, steer: 0, crank: 0, lean: 0, braking: 0, tick: 0 };
  const api = {
    list,
    get riding() { return R.id >= 0 ? list[R.id] : null; },
    get speed() { return R.v; }, set speed(v) { R.v = v; },
    get crank() { return R.crank; },
    get leanA() { return R.lean; },
    get braking() { return R.braking; },
    // 가까운 빈 자전거(1.6m 안)
    near(x, z, taken) {
      let best = null, bd = 1.6;
      for (const b of list) { if (b.rider || taken.has(b.id)) continue; const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
      return best;
    },
    // 누가 탄 자전거(뒷자리 빈 것) 1.6m 안
    nearBack(x, z, me, takenBack) {
      let best = null, bd = 1.6;
      for (const b of list) { if (!b.rider || b.rider === me || takenBack.has(b.id)) continue; const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } }
      return best;
    },
    mount(b, uid) { R.id = b.id; R.v = 0; R.steer = 0; R.crank = b.crank; R.lean = 0; b.rider = uid; return { x: b.x, z: b.z, ry: b.ry }; },
    // 내리기: 자전거는 그 자리에 선다. 내린 사람은 오른쪽 옆에
    dismount() {
      const b = list[R.id]; if (!b) return null;
      b.rider = null; b.idleAt = Date.now(); b.ln = PARK_LEAN; R.id = -1; R.v = 0;
      return { id: b.id, x: b.x, z: b.z, ry: b.ry, out: { x: b.x - Math.cos(b.ry) * 0.75, z: b.z + Math.sin(b.ry) * 0.75 } };
    },
    // 물리(타는 사람 쪽). P: {x,z,ry}, mz: W(+)/S(-), mx: D(+)/A(-), onPath: 길 위인가. 반환: 이번 프레임 회전량
    ride(dt, P, mz, mx, onPath) {
      const max = onPath ? MAX_PATH : MAX_GRASS;
      if (mz > 0.1) R.v += (3.2 + 2.2 * (1 - R.v / max)) * mz * dt * (R.v < max ? 1 : 0);
      if (R.v > max) R.v = Math.max(max, R.v - 3 * dt); // 잔디로 들어가면 서서히 느려짐
      R.braking = mz < -0.1 ? 1 : 0;
      if (R.braking) R.v = Math.max(0, R.v - 9 * dt);
      else if (mz <= 0.1) R.v = Math.max(0, R.v - (0.35 + 0.012 * R.v * R.v) * dt);
      const maxSteer = 0.55 / (1 + R.v * 0.09);
      R.steer += (-mx * maxSteer - R.steer) * Math.min(1, dt * 6);
      const dRy = (R.v * Math.tan(R.steer)) / (2 * WB) * dt;
      P.ry += dRy;
      P.x += Math.sin(P.ry) * R.v * dt; P.z += Math.cos(P.ry) * R.v * dt;
      if (mz > 0.1 || R.v > 0.3) R.crank += (mz > 0.1 ? Math.max(R.v, 2) : 0) * dt * 2.2; // 페달을 밟을 때만 돈다(관성으로 갈 땐 멈춤)
      R.lean += (Math.max(-0.45, Math.min(0.45, -(R.v * R.v * Math.tan(R.steer)) / (2 * WB * 9.8))) - R.lean) * Math.min(1, dt * 5);
      return dRy;
    },
    // 부딪혔을 때(밀려난 거리)
    bump(d) { if (d > 0.02 && R.v > 1.5) { const v = R.v; R.v *= 0.2; return v; } if (d > 0.02) R.v *= 0.5; return 0; },
    // 남이 내린 자리
    placed(id, x, z, ry, uid) { const b = list[id]; if (!b) return; b.x = x; b.z = z; b.ry = ry; b.rider = null; b.idleAt = Date.now(); b.ln = PARK_LEAN; b.lockUid = uid; b.lockUntil = Date.now() + 1500; }, // 늦게 온 '타는 중' 상태는 잠깐 무시
    // 호스트가 보내는 세워 둔 자전거 상태(제자리가 아닌 것만): 늦게 들어온 사람도 같은 자리에서 본다
    parkState() { return list.filter((b) => !b.rider && (b.x !== b.home.x || b.z !== b.home.z)).map((b) => [b.id, Math.round(b.x * 100) / 100, Math.round(b.z * 100) / 100, Math.round(b.ry * 100) / 100, b.idleAt]); },
    syncPark(arr) {
      if (!Array.isArray(arr)) return;
      const now = Date.now(), moved = new Set();
      for (const e of arr) {
        if (!Array.isArray(e)) continue; const b = list[e[0]]; if (!b) continue; moved.add(b.id);
        if (b.rider || b.id === R.id || now < (b.lockUntil || 0)) continue;
        b.x = +e[1] || b.x; b.z = +e[2] || b.z; b.ry = +e[3] || 0; b.idleAt = Math.min(now, +e[4] || now); b.ln = PARK_LEAN;
      }
      // 호스트가 제자리로 돌려놓은(목록에 없는) 자전거는 나도 제자리로
      for (const b of list) if (!moved.has(b.id) && !b.rider && b.id !== R.id && now >= (b.lockUntil || 0) && now - b.idleAt > 5000 && (b.x !== b.home.x || b.z !== b.home.z)) { b.x = b.home.x; b.z = b.home.z; b.ry = b.home.ry; b.ln = PARK_LEAN; }
    },
    // 매 프레임: riders = Map(id → {x,z,ry,crank,lean,uid}), 내가 타는 건 me 로
    update(dt, riders, me, cx, cz) {
      const now = Date.now();
      for (const b of list) {
        let r = b.id === R.id ? me : riders.get(b.id);
        if (r && r !== me && r.uid === b.lockUid && now < b.lockUntil) r = null;
        if (r) {
          const dx = r.x - b.x, dz = r.z - b.z, mv = Math.hypot(dx, dz);
          b.spin += (mv / WR) * Math.sign(Math.sin(b.ry) * dx + Math.cos(b.ry) * dz || 1);
          b.x = r.x; b.z = r.z; b.ry = r.ry; b.crank = r.crank; b.ln = r.lean; b.rider = r.uid; b.steer = r.steer ?? b.steer * 0.9; b.idleAt = now;
        } else {
          if (b.rider && b.id !== R.id) { b.rider = null; b.idleAt = now; b.ln = PARK_LEAN; } // 탄 사람이 사라짐(나감)
          if (!b.rider && now - b.idleAt > BACK && (b.x !== b.home.x || b.z !== b.home.z)) { b.x = b.home.x; b.z = b.home.z; b.ry = b.home.ry; b.ln = PARK_LEAN; }
          b.steer *= 0.9;
        }
        const far = (b.x - cx) ** 2 + (b.z - cz) ** 2 > 70 * 70;
        b.g.visible = !far; if (far) continue;
        b.g.position.set(b.x, 0, b.z); b.g.rotation.y = b.ry;
        b.lean.rotation.z = b.ln;
        b.rw.rotation.x = b.spin; b.fw.rotation.x = b.spin; b.ck.rotation.x = b.crank; b.fr.rotation.y = b.steer;
      }
    },
    steerOf() { return R.steer; },
  };
  return api;
}
