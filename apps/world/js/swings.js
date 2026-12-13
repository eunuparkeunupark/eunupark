// 그네(2인용 틀 5곳)와 나무 흔들의자(4곳): 모래판 없이 공원 잔디 빈 곳에 흩어 둔다(SPOTS, 모두에게 같은 자리).
// Shift 로 앉고 W 를 누르고 있으면 흔들릴수록 미는 힘이 커져(속도에 비례) 점점 빨라지고 → 꼭대기를 넘어 한 바퀴를 돌고,
// 계속 누르면 더 빨리 돌다가 앞 위로 날아간다. W 연타는 덤. 흔들의자는 세게 흔들려도 돌지도 날아가지도 않는다.
// 진자: θ'' = -(g/L)·sinθ - 감쇠. θ>0 이 앞(앉은 사람이 보는 쪽). 매다는 축 그룹은 rotation.y = ry, rotation.x = -θ(YXZ).
import * as THREE from 'three';
import { mk, at, canvasTex } from './gfx.js';

// 자리: [x, z]. 방향은 공원 가운데를 보게. (빈 잔디를 스크립트로 골라 박은 값)
const face = (x, z) => Math.atan2(-x, -z);
export const SPOTS = [
  ...[[-50, 16], [-14, -76], [42, 76], [-100, 50], [12, 30]].map(([x, z]) => ({ kind: 'swing', x, z, ry: face(x, z) })),
  ...[[-94, -16], [-12, 76], [-56, -14], [76, -54]].map(([x, z]) => ({ kind: 'bench', x, z, ry: face(x, z) })),
];
// 나무·벤치·꽃이 피하는 곳(map.js busy)
export const nearPlay = (x, z, m = 0) => SPOTS.some((s) => Math.hypot(x - s.x, z - s.z) < 3.2 + m);

const G = 9.8;
const SEAT_DROP = 0.46; // 앉은 아바타 원점은 앉는 면보다 0.46m 아래(벤치와 같은 값)
const KINDS = {
  // hold: W 를 누르고 있을 때 미는 힘(그 진폭까지), imp: 연타 한 번, cap: 흔들의자 최대 진폭
  // 그네: grow = 누르는 동안 속도에 비례해 더하는 힘(흔들릴수록 세게 → 점점 빨라짐), hold = 처음 밀어 주는 힘
  swing: { L: 1.95, hold: 1.2, grow: 0.3, imp: 0.34, damp: 0.05, drag: 0.004 },
  bench: { L: 1.78, hold: 0.9, holdAmp: 0.55, imp: 0.2, damp: 0.12, drag: 0.02, cap: 0.9 },
};

export function buildPlayground(statics, scene) {
  const colliders = [], seats = [], rigs = [];
  const add = (o) => (statics.add(o), o);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const rod = (parent, a, b, r, m) => { const d = b.clone().sub(a), o = mk(new THREE.CylinderGeometry(r, r, d.length(), 10), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(o); return o; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // ── 그네(회색 쇠 A자 틀, 자리 두 개) ──
  const metal = std({ color: '#a4a9ad', metalness: 0.7, roughness: 0.38 }), chainM = std({ color: '#8d9296', metalness: 0.9, roughness: 0.3 });
  const chainTex = canvasTex(16, 64, (x, w, h) => { x.clearRect(0, 0, w, h); x.strokeStyle = '#ffffff'; x.lineWidth = 3; for (let y = 0; y < h; y += 16) { x.beginPath(); x.ellipse(w / 2, y + 8, 4, 7, 0, 0, 7); x.stroke(); } }, { repeat: [1, 24] });
  const ropeR = std({ color: '#5a0c0c', roughness: 0.8 }), chainMat = std({ color: '#9aa0a4', metalness: 0.9, roughness: 0.35, alphaMap: chainTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
  // 틀 안 좌표(lx 옆, lz 앞) → 월드
  const W = (cx, cz, ry, lx, lz) => ({ x: cx + lx * Math.cos(ry) + lz * Math.sin(ry), z: cz - lx * Math.sin(ry) + lz * Math.cos(ry) });
  const pivot = (x, y, z, ry) => { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.order = 'YXZ'; p.rotation.y = ry; scene.add(p); return p; };
  function swingSet(id, cx, cz, ry, colors) {
    const H = 2.5, X = 1.75, Z = 1.05, PY = H - 0.05;
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; add(g);
    rod(g, V(-X - 0.15, H, 0), V(X + 0.15, H, 0), 0.055, metal);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) { rod(g, V(sx * X, 0, sz * Z), V(sx * X, H, 0), 0.045, metal); colliders.push({ ...W(cx, cz, ry, sx * X, sz * Z * 0.9), r: 0.12 }); }
      g.add(at(mk(new THREE.SphereGeometry(0.09, 12, 8), metal), sx * X, H, 0)); // 이음새
      rod(g, V(sx * X, 0.9, -Z * 0.64), V(sx * X, 0.9, Z * 0.64), 0.03, metal); // 아래 가로대
    }
    colors.forEach((col, i) => {
      const sx = (i ? 1 : -1) * 0.72, L = KINDS.swing.L, c0 = W(cx, cz, ry, sx, 0);
      for (const hx of [-0.22, 0.22]) g.add(at(mk(new THREE.TorusGeometry(0.045, 0.012, 6, 12), chainM), sx + hx, PY + 0.02, 0)); // 걸이
      const piv = pivot(c0.x, PY, c0.z, ry);
      for (const hx of [-0.22, 0.22]) {
        const c = mk(new THREE.CylinderGeometry(0.011, 0.011, L, 8), ropeR); c.position.set(hx, -L / 2, 0); piv.add(c); // 그림처럼 검붉은 줄
      }
      // 고무 띠 자리: 양끝이 살짝 올라간 곡면
      const sg = new THREE.BoxGeometry(0.52, 0.035, 0.17, 12, 1, 1), p = sg.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setY(k, p.getY(k) + (x * x) * 0.55); }
      sg.computeVertexNormals();
      const seat = mk(sg, std({ color: col, roughness: 0.55 })); seat.position.y = -L; piv.add(seat);
      const mount = new THREE.Object3D(); mount.position.set(0, -L - SEAT_DROP + 0.02, 0); piv.add(mount);
      const sid = `${id}:${i}`;
      const rig = { kind: 'swing', ...KINDS.swing, piv, cx: c0.x, cz: c0.z, ry, th: 0, w: 0, seats: [sid], mounts: { [sid]: mount } };
      rigs.push(rig);
      seats.push({ id: sid, ...W(cx, cz, ry, sx, 0.02), ry, out: 0.8, rig });
    });
  }

  // ── 흔들의자(갈색 나무 A자 틀에 매단 벤치) ──
  let ws = 3; const wr = () => ((ws = (ws * 16807) % 2147483647) / 2147483647);
  const wood = std({ color: '#6a3a14', roughness: 0.75, map: canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#8a5530'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(50,25,10,${0.15 + wr() * 0.2})`; x.beginPath(); const xx = wr() * w; x.moveTo(xx, 0); x.bezierCurveTo(xx + 6, h / 3, xx - 6, (2 * h) / 3, xx + 2, h); x.stroke(); } }) });
  function rocker(id, cx, cz, ry) {
    const H = 2.3, X = 1.45, Z = 0.95, L = KINDS.bench.L, PY = H - 0.06;
    const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = ry; add(g);
    const beam = (a, b, s) => { const d = b.clone().sub(a), o = mk(new THREE.BoxGeometry(s, d.length(), s), wood); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(o); };
    beam(V(-X - 0.25, H, 0), V(X + 0.25, H, 0), 0.16);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) { beam(V(sx * X, 0, sz * Z), V(sx * X, H + 0.05, 0), 0.13); colliders.push({ ...W(cx, cz, ry, sx * X, sz * Z * 0.9), r: 0.14 }); }
      beam(V(sx * X, 0.85, -Z * 0.63), V(sx * X, 0.85, Z * 0.63), 0.1);
      beam(V(sx * X, H - 0.05, 0), V(sx * X * 0.78, H - 0.45, 0), 0.09); // 버팀대
    }
    const piv = pivot(cx, PY, cz, ry);
    const bench = new THREE.Group(); bench.position.y = -L; piv.add(bench);
    const BW = 1.5;
    for (let i = 0; i < 4; i++) bench.add(at(mk(new THREE.BoxGeometry(BW, 0.04, 0.1), wood), 0, 0, -0.2 + i * 0.13)); // 앉는 판
    for (let i = 0; i < 4; i++) { const s = mk(new THREE.BoxGeometry(BW, 0.09, 0.03), wood); s.position.set(0, 0.16 + i * 0.13, -0.3 - i * 0.03); s.rotation.x = -0.18; bench.add(s); } // 등받이
    for (const sx of [-1, 1]) {
      bench.add(at(mk(new THREE.BoxGeometry(0.06, 0.62, 0.06), wood), sx * (BW / 2 + 0.02), 0.25, -0.33));
      bench.add(at(mk(new THREE.BoxGeometry(0.06, 0.26, 0.06), wood), sx * (BW / 2 + 0.02), 0.11, 0.2));
      bench.add(at(mk(new THREE.BoxGeometry(0.08, 0.04, 0.6), wood), sx * (BW / 2 + 0.02), 0.26, -0.04)); // 팔걸이
      bench.add(at(mk(new THREE.BoxGeometry(0.06, 0.06, 0.62), wood), sx * (BW / 2 + 0.02), -0.04, -0.05));
    }
    for (const sx of [-1, 1]) for (const ez of [-0.33, 0.2]) rod(piv, V(sx * 0.62, 0, 0), V(sx * (BW / 2 + 0.02), -L + (ez < 0 ? 0.56 : 0.24), ez), 0.014, ropeR); // V 모양 줄
    const sids = [`${id}:0`, `${id}:1`], mounts = {};
    sids.forEach((sid, i) => { const m = new THREE.Object3D(); m.position.set((i ? 1 : -1) * 0.36, -L + 0.02 - SEAT_DROP, 0.02); piv.add(m); mounts[sid] = m; });
    const rig = { kind: 'bench', ...KINDS.bench, piv, cx, cz, ry, th: 0, w: 0, seats: sids, mounts };
    rigs.push(rig);
    sids.forEach((sid, i) => seats.push({ id: sid, ...W(cx, cz, ry, (i ? 1 : -1) * 0.36, 0.04), ry, out: 0.85, rig }));
  }

  const COLORS = [['#d8262c', '#1f5fc4'], ['#f2c31b', '#2e9d45'], ['#ef7d1a', '#7b3fb5'], ['#1fa3a3', '#e0457b'], ['#1f5fc4', '#f2c31b']];
  let si = 0, bi = 0;
  for (const s of SPOTS) {
    if (s.kind === 'swing') { swingSet('sw' + si, s.x, s.z, s.ry, COLORS[si % COLORS.length]); si++; }
    else { rocker('sb' + bi, s.x, s.z, s.ry); bi++; }
  }
  return { colliders, seats, rigs };
}

export function createSwings({ built, me, net, sound }) {
  const bySeat = new Map(built.seats.map((s) => [s.id, s]));
  const tmp = new THREE.Vector3(), up = new THREE.Vector3();
  const my = { seat: null, rig: null, down: false, loops: 0, lastMash: -9, t: 0, prevTh: 0 };
  const isSwing = (id) => !!id && bySeat.has(id);
  const amp = (r) => { const E = 0.5 * r.w * r.w - (G / r.L) * Math.cos(r.th); return Math.acos(Math.max(-1, Math.min(1, -E * r.L / G))); }; // 지금 에너지로 닿는 최대 각
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  // 내가 이 기구를 움직이는가(앉은 사람 중 uid 가 가장 작은 쪽)
  function driverOf(r) {
    let u = r.seats.includes(my.seat) ? me.uid : null;
    for (const [uid, q] of net.remote) if (q.sit && r.seats.includes(q.sit) && (!u || uid < u)) u = uid;
    return u;
  }
  function sit(id) { const s = bySeat.get(id); if (!s) return; my.seat = id; my.rig = s.rig; my.loops = 0; my.down = false; if (driverOf(s.rig) === me.uid) { s.rig.th = s.rig.th || 0; } }
  // 일어날 때: 빨리 움직이고 있던 그네면 그 속도로 뛰어내린다(날아가는 속도 반환), 아니면 null
  function leave() {
    const r = my.rig; my.seat = null; my.rig = null;
    if (!r || r.kind !== 'swing' || Math.abs(r.w) < 1.2) return null;
    return vel(r, 1);
  }
  function vel(r, boost) { const s = r.L * r.w * boost; return { vx: Math.sin(r.ry) * Math.cos(r.th) * s, vz: Math.cos(r.ry) * Math.cos(r.th) * s, vy: Math.sin(r.th) * s }; }
  // 그 자리에 앉은 아바타의 원점(월드)·기울기
  function mountOf(id, out) { const s = bySeat.get(id); s.rig.piv.updateMatrixWorld(); s.rig.mounts[id].getWorldPosition(out); return s.rig.th; }
  // 그 자리에 앉은 사람의 눈 위치(1인칭)
  function eyeOf(id, out) { const s = bySeat.get(id), th = s.rig.th; mountOf(id, out); up.set(-Math.sin(th) * Math.sin(s.rig.ry), Math.cos(th), -Math.sin(th) * Math.cos(s.rig.ry)); return out.addScaledVector(up, 1.8); }

  function step(r, dt, hold, mash) {
    const dir = Math.abs(r.w) < 0.05 ? (r.th > 0.02 ? -1 : 1) : Math.sign(r.w);
    let a = -(G / r.L) * Math.sin(r.th) - r.damp * r.w - r.drag * r.w * Math.abs(r.w);
    const A = amp(r);
    if (hold && r.grow) a += dir * (r.hold * (Math.abs(r.w) < 0.6 ? 1 : 0.4) + r.grow * Math.abs(r.w)); // 그네: 빠를수록 더 세게(약 2.3초마다 두 배)
    else if (hold) a += r.hold * dir * Math.max(0, Math.min(1, (r.holdAmp - A) / 0.25 + 0.15));
    r.w += a * dt;
    if (mash) r.w += r.imp * (Math.abs(r.w) < 0.05 ? 1 : Math.sign(r.w)) * (r.cap ? Math.max(0, Math.min(1, (r.cap - A) / 0.15)) : 1);
    r.th += r.w * dt;
    if (r.cap) { // 흔들의자: 끝에서 부드럽게 막는다(돌지 않음)
      if (Math.abs(r.th) > r.cap) { r.th = Math.sign(r.th) * r.cap; if (r.w * r.th > 0) r.w *= -0.2; }
      return 0;
    }
    if (r.th > Math.PI) { r.th -= Math.PI * 2; return 1; }
    if (r.th < -Math.PI) { r.th += Math.PI * 2; return 1; }
    return 0;
  }

  return {
    isSwing, sit, leave, mountOf, eyeOf,
    get loops() { return my.loops; },
    rigOf: (id) => bySeat.get(id)?.rig || null,
    // mz: 앞뒤 입력. 반환: 내 자리의 {launch}(날아가야 하면 속도)
    update(dt, mz) {
      my.t += dt;
      let launch = null;
      for (const r of built.rigs) {
        const drv = driverOf(r);
        if (drv === me.uid) {
          const down = mz > 0.5, mash = down && !my.down; my.down = down;
          if (mash) my.lastMash = my.t;
          const prevTh = r.th, n = Math.max(1, Math.ceil(dt / 0.008));
          let looped = 0;
          for (let i = 0; i < n; i++) looped += step(r, dt / n, down, mash && i === 0);
          if (mz < -0.5) r.w *= Math.exp(-2.2 * dt); // S: 발로 멈추기
          if (looped) { my.loops += looped; sound.whoosh(r.cx, 2.4, r.cz, true); }
          if (r.kind === 'swing' && amp(r) < Math.PI - 0.05 && Math.abs(r.w) < 0.3) my.loops = 0;
          if (looped && Math.abs(r.w) > 7) sound.whoosh(r.cx, 2.4, r.cz, true); // 빨리 돌수록 휙 소리를 더
          // 아래를 지날 때 바람 소리
          if (Math.abs(r.w) > 2.6 && Math.sign(prevTh) !== Math.sign(r.th) && Math.abs(prevTh) < 1) sound.whoosh(r.cx, 0.6, r.cz, Math.abs(r.w) > 4.5);
          // 날아가기: 네 바퀴 넘게 돌고, 계속 누르거나 연타해서 아주 빠르고(약 11 rad/s), 앞쪽 위로 올라가는 순간
          if (r.kind === 'swing' && my.loops >= 4 && Math.abs(r.w) > 11 && (down || my.t - my.lastMash < 0.6)) {
            const s = Math.sign(r.w), a0 = prevTh * s, a1 = r.th * s;
            if (a0 < 0.8 && a1 >= 0.8) { launch = vel(r, 0.8); launch.vy += 1.5; launch.spin = -r.w * 0.6; }
          }
          r.sent = { th: r.th, w: r.w };
        } else if (drv) { // 다른 사람이 움직인다: 받은 각·속도로 따라간다(사이는 진자로 이어 그림)
          const q = net.remote.get(drv);
          if (q && q.sa != null) {
            if (q.sa !== r.rx || q.sv !== r.rw) { r.rx = q.sa; r.rw = q.sv; r.rxT = 0; }
            r.w += (-(G / r.L) * Math.sin(r.th) - r.damp * r.w) * dt; r.th = wrapA(r.th + r.w * dt);
            const d = wrapA(r.rx - r.th), k = Math.min(1, dt * 10);
            if (Math.abs(d) > 1.2) { r.th = r.rx; r.w = r.rw || 0; } else { r.th = wrapA(r.th + d * k); r.w += ((r.rw || 0) - r.w) * k; }
          }
        } else { // 아무도 없으면 천천히 멈춘다
          step(r, dt, false, false); r.w *= Math.exp(-1.2 * dt);
          if (r.kind === 'swing' && Math.abs(r.th) > 0.001) r.th = wrapA(r.th);
        }
        r.piv.rotation.x = -r.th;
      }
      if (my.seat && built.rigs.includes(my.rig) && driverOf(my.rig) !== me.uid) my.down = mz > 0.5;
      return { launch };
    },
    // 네트워크로 보낼 내 기구의 각·각속도
    state: () => (my.rig ? { sa: Math.round(my.rig.th * 1000) / 1000, sv: Math.round(my.rig.w * 100) / 100 } : null),
  };
}
