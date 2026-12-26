// 그네·흔들의자(매단 벤치)·자전거. EP World swings.js / bikes.js 의 규칙을 2D(3/4 시점)로 옮김.
// 좌표: 공원 m(park.toPx 로 맵 px). EP World 3D 의 ry 는 local +z 가 앞 = (sin ry, cos ry), 이 앱의 보는 방향 h 는 (cos h, sin h).
// 그네: 앉은 사람 중 uid 가 가장 작은 쪽이 진자(th 각·w 각속도)를 돌리고 P2P 상태 sa 로 보냄 → 다른 사람은 그 값을 그림.
// 자전거: 탄 사람이 위치·방향을 그대로 보냄(P2P bk = 자전거 번호, x·z·ry 는 사람 것). 내리면 그 자리에 남고, 2분 동안 아무도 안 타면 제자리로.
import { S, K, HK } from './park.js';

const G = 9.8;
const KINDS = { // EP World swings.js 와 같은 값
  swing: { L: 1.95, hold: 1.2, grow: 0.3, imp: 0.34, damp: 0.05, drag: 0.004, H: 2.5 },
  bench: { L: 1.78, hold: 0.9, holdAmp: 0.55, imp: 0.2, damp: 0.12, drag: 0.02, cap: 0.9, H: 2.3 },
};
const rotP = (lx, lz, ry) => [lx * Math.cos(ry) + lz * Math.sin(ry), -lx * Math.sin(ry) + lz * Math.cos(ry)];
const BIKE_COLORS = ['#d8262c', '#1f5fc4', '#2e9d45', '#f2c31b', '#7b3fb5', '#ef7d1a', '#1fa3a3', '#e0457b'];
export const BIKE_SEAT = 0.88; // 탄 사람(앉은 그림)을 안장 높이(m)만큼 올린다(몸 아래 = 안장)
const WB = 0.52, WR = 0.34;    // 바퀴 사이 반·바퀴 반지름(m)

export function createPlay(D, park) {
  // ── 그네·매단 벤치 ──
  const rigs = [], seatMap = new Map();
  D.swings.forEach((s, i) => {
    const k = KINDS[s.kind === 'swing' ? 'swing' : 'bench'];
    const mk = (lx, ids, xs) => { const r = { kind: s.kind === 'swing' ? 'swing' : 'bench', ...k, i, ry: s.ry, cx: s.x, cz: s.z, lx, seats: ids, th: 0, w: 0 }; rigs.push(r); ids.forEach((id, j) => seatMap.set(id, { id, r, lx: xs[j] })); };
    if (s.kind === 'swing') [-1, 1].forEach((sd, j) => mk(sd * 0.72, [`sw:${i}:${j}`], [sd * 0.72]));
    else mk(0, [`sw:${i}:0`, `sw:${i}:1`], [-0.36, 0.36]);
  });
  const PY = (r) => r.H - 0.05;
  // 자리의 바닥 자리(m)·높이(m)·앞 방향
  function mountOf(id) {
    const st = seatMap.get(id); if (!st) return null;
    const r = st.r, lz = Math.sin(r.th) * r.L, y = PY(r) - Math.cos(r.th) * r.L, [dx, dz] = rotP(st.lx, lz, r.ry);
    return { x: r.cx + dx, z: r.cz + dz, h: Math.max(0, y + (r.kind === 'bench' ? 0.02 : 0)), fx: Math.sin(r.ry), fz: Math.cos(r.ry), th: r.th, r };
  }
  // 그 자리 가만히 있을 때(앉을 때 잡는 자리)
  function restOf(id) { const st = seatMap.get(id), r = st.r, [dx, dz] = rotP(st.lx, 0, r.ry); return { x: r.cx + dx, z: r.cz + dz, fx: Math.sin(r.ry), fz: Math.cos(r.ry) }; }
  const amp = (r) => { const e = 0.5 * r.w * r.w - (G / r.L) * Math.cos(r.th); return Math.acos(Math.max(-1, Math.min(1, -e / (G / r.L)))); };
  function stepRig(r, dt, hold, mash) {
    const dir = Math.abs(r.w) < 0.05 ? (r.th > 0.02 ? -1 : 1) : Math.sign(r.w);
    let a = -(G / r.L) * Math.sin(r.th) - r.damp * r.w - r.drag * r.w * Math.abs(r.w);
    const A = amp(r);
    if (hold && r.grow) a += dir * (r.hold * (Math.abs(r.w) < 0.6 ? 1 : 0.4) + r.grow * Math.abs(r.w)); // 그네: 빠를수록 더 세게
    else if (hold) a += r.hold * dir * Math.max(0, Math.min(1, (r.holdAmp - A) / 0.25 + 0.15));
    r.w += a * dt;
    if (mash) r.w += r.imp * (Math.abs(r.w) < 0.05 ? 1 : Math.sign(r.w)) * (r.cap ? Math.max(0, Math.min(1, (r.cap - A) / 0.15)) : 1);
    r.th += r.w * dt;
    if (r.cap) { if (Math.abs(r.th) > r.cap) { r.th = Math.sign(r.th) * r.cap; if (r.w * r.th > 0) r.w *= -0.2; } return 0; }
    if (r.th > Math.PI) { r.th -= Math.PI * 2; return 1; }
    if (r.th < -Math.PI) { r.th += Math.PI * 2; return 1; }
    return 0;
  }
  const my = { seat: null, down: false, loops: 0 };
  // 가까운 빈 그네 자리(m 거리 안)
  function nearSeat(x, z, busy, R = 1.6) {
    let best = null, bd = R;
    for (const id of seatMap.keys()) { if (busy.has(id)) continue; const p = restOf(id), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = id; } }
    return best;
  }
  // 매 프레임: sitters = Map(uid → {sit, sa}) (나 포함), mz = 앞뒤 입력(+1 W). 반환 = 날아가야 하면 {vx,vz,vy}(m/s)
  function updateSwings(dt, meUid, sitters, mz) {
    let launch = null;
    for (const r of rigs) {
      let drv = null, drvSa = 0;
      for (const [uid, q] of sitters) if (q.sit && r.seats.includes(q.sit) && (drv === null || uid < drv)) { drv = uid; drvSa = q.sa || 0; }
      if (drv === meUid) {
        const down = mz > 0.5, mash = down && !my.down; my.down = down;
        const n = Math.max(1, Math.ceil(dt / 0.008)); let looped = 0;
        for (let i = 0; i < n; i++) looped += stepRig(r, dt / n, down, mash && i === 0);
        if (mz < -0.5) r.w *= Math.exp(-2.2 * dt); // S: 발로 멈추기
        my.loops += looped;
        if (r.kind === 'swing' && amp(r) < Math.PI - 0.05 && Math.abs(r.w) < 0.3) my.loops = 0;
        // 네 바퀴 넘게 아주 빨리 돌면 앞 위로 날아감(EP World 와 같음)
        if (r.kind === 'swing' && my.loops >= 4 && Math.abs(r.w) > 11 && r.th > 0.2 && r.th < 1.2) {
          const s = r.L * r.w * 1.1; launch = { vx: Math.sin(r.ry) * Math.cos(r.th) * s, vz: Math.cos(r.ry) * Math.cos(r.th) * s, vy: Math.abs(Math.sin(r.th) * s) + 3, h: mountOf(r.seats[0]).h };
          r.w *= 0.3; my.loops = 0;
        }
      } else if (drv !== null) { // 남이 돌리는 그네: 받은 각으로(각속도는 차이로)
        let d = drvSa - r.th; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
        r.th += d * Math.min(1, dt * 14); if (r.th > Math.PI) r.th -= Math.PI * 2; if (r.th < -Math.PI) r.th += Math.PI * 2;
      } else { // 아무도 없으면 저절로 멈춤
        const n = Math.max(1, Math.ceil(dt / 0.01)); for (let i = 0; i < n; i++) stepRig(r, dt / n, false, false);
        r.w *= Math.exp(-0.6 * dt);
      }
    }
    return launch;
  }
  const myAngle = (id) => seatMap.get(id)?.r.th || 0;

  // ── 자전거 ──
  const bikes = (D.bikes || []).map((b, i) => { const h = Math.atan2(Math.cos(b.ry), Math.sin(b.ry)); return { id: i, home: { x: b.x, z: b.z, h }, x: b.x, z: b.z, h, col: BIKE_COLORS[i % BIKE_COLORS.length], crank: 0, steer: 0, rider: null, idle: 0, v: 0 }; });
  function nearBike(x, z, R = 1.6) { let best = null, bd = R; for (const b of bikes) { if (b.rider) continue; const d = Math.hypot(b.x - x, b.z - z); if (d < bd) { bd = d; best = b; } } return best; }
  // riders = Map(bikeId → {x,z,h,uid}) (남이 탄 것, m 단위)
  function updateBikes(dt, riders, mine) {
    for (const b of bikes) {
      const r = mine && mine.id === b.id ? mine : riders.get(b.id);
      if (r) {
        const mv = Math.hypot(r.x - b.x, r.z - b.z);
        b.crank += mv / 0.33; b.x = r.x; b.z = r.z; b.h = r.h; b.steer = r.steer || 0; b.rider = r.uid; b.idle = 0;
      } else {
        b.rider = null; b.idle += dt; b.steer *= Math.exp(-4 * dt);
        if (b.idle > 120 && (b.x !== b.home.x || b.z !== b.home.z)) { b.x = b.home.x; b.z = b.home.z; b.h = b.home.h; } // 2분 동안 아무도 안 타면 제자리로
      }
    }
  }

  // ── 그리기(움직이는 것들: 매 프레임 벡터로) ──
  // pr(xm, h, zm) → 화면(맵 px, 눌린 세로) 좌표. ox·oy 는 main 의 화면 왼쪽 위
  let OX = 0, OY = 0;
  const pr = (x, h, z) => { const p = park.toPx(x, z); return [p.x - OX, p.z * K - OY - h * HK * S]; };
  const lineP = (g, a, b, w, col) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.stroke(); };
  const poly = (g, pts, fill) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = fill; g.fill(); };
  function drawRig(g, r) {
    const W = (lx, y, lz) => { const [dx, dz] = rotP(lx, lz, r.ry); return pr(r.cx + dx, y, r.cz + dz); };
    const py = PY(r), lz = Math.sin(r.th) * r.L, y = py - Math.cos(r.th) * r.L;
    if (r.kind === 'swing') {
      const x = r.lx;
      for (const dx of [-0.24, 0.24]) lineP(g, W(x + dx, py, 0), W(x + dx, y + 0.04, lz), 0.9, '#8d9399');
      const tz = Math.cos(r.th) * 0.14, ty = Math.sin(r.th) * 0.14; // 자리 판은 줄과 같이 기움
      const c = [W(x - 0.28, y + ty, lz - tz), W(x + 0.28, y + ty, lz - tz), W(x + 0.28, y - ty, lz + tz), W(x - 0.28, y - ty, lz + tz)];
      poly(g, c, '#3a3d42'); poly(g, [c[3], c[2], [c[2][0], c[2][1] + 2], [c[3][0], c[3][1] + 2]], '#22252a');
    } else { // 매단 벤치: 줄 넷 + 나무 자리 + 등받이
      for (const dx of [-0.82, 0.82]) for (const dz of [-0.18, 0.18]) lineP(g, W(dx, py, 0), W(dx, y + 0.06, lz + dz), 0.8, '#b8a888');
      const back = [W(-0.85, y + 0.45, lz - 0.24), W(0.85, y + 0.45, lz - 0.24), W(0.85, y + 0.05, lz - 0.2), W(-0.85, y + 0.05, lz - 0.2)];
      const seat = [W(-0.85, y, lz - 0.22), W(0.85, y, lz - 0.22), W(0.85, y, lz + 0.22), W(-0.85, y, lz + 0.22)];
      const fz = Math.cos(r.ry); // 앞이 카메라 쪽(남)이면 등받이를 먼저
      if (fz >= 0) { poly(g, back, '#8a5a30'); poly(g, seat, '#a9733f'); } else { poly(g, seat, '#a9733f'); poly(g, back, '#7a4f2a'); }
      poly(g, [seat[3], seat[2], [seat[2][0], seat[2][1] + 2.5], [seat[3][0], seat[3][1] + 2.5]], '#6e4826');
    }
  }
  // 자전거: 진행 방향 (cos h, sin h). 바퀴는 세운 원(옆에서 보면 원, 앞뒤로 보면 납작)
  function drawBike(g, b) {
    const dx = Math.cos(b.h), dz = Math.sin(b.h), px = -dz, pz = dx;
    const at = (f, y, s = 0) => pr(b.x + dx * f + px * s, y, b.z + dz * f + pz * s);
    const wheel = (f, steer) => {
      const cdx = Math.cos(b.h + steer), cdz = Math.sin(b.h + steer), cx = b.x + dx * f, cz = b.z + dz * f;
      const pts = []; for (let i = 0; i <= 24; i++) { const t = (i / 24) * Math.PI * 2; pts.push(pr(cx + cdx * Math.cos(t) * WR, WR + Math.sin(t) * WR, cz + cdz * Math.cos(t) * WR)); }
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.lineWidth = 1.6; g.strokeStyle = '#1e1f22'; g.stroke();
      g.lineWidth = 0.5; g.strokeStyle = 'rgba(160,165,170,.8)'; const c = pr(cx, WR, cz);
      for (let i = 0; i < 6; i++) { const p = pts[(i * 4) % 24]; g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(p[0], p[1]); g.stroke(); }
    };
    // 그림자
    const s0 = pr(b.x, 0, b.z); g.beginPath(); g.ellipse(s0[0], s0[1], Math.abs(dx) * 22 + 6, Math.abs(dz) * 16 * K + 4, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.16)'; g.fill();
    const far = dz < 0 ? 1 : -1; // 화면에서 먼(위) 바퀴부터: 앞바퀴(+f)가 북쪽이면 앞바퀴 먼저
    const first = far > 0 ? () => wheel(WB, b.steer) : () => wheel(-WB, 0), second = far > 0 ? () => wheel(-WB, 0) : () => wheel(WB, b.steer);
    first();
    const C = b.col, rear = at(-WB, WR), front = at(WB, WR), bb = at(-0.02, 0.3), seat = at(-0.2, 0.86), head = at(0.36, 0.88);
    lineP(g, rear, bb, 1.6, C); lineP(g, bb, seat, 1.6, C); lineP(g, seat, rear, 1.3, C); lineP(g, bb, head, 1.7, C); lineP(g, seat, head, 1.5, C); lineP(g, head, front, 1.5, C);
    lineP(g, at(-WB, 0.5), at(-0.2, 0.55), 1, '#555'); // 짐받이
    const a = b.crank, c1 = at(-0.02 + Math.cos(a) * 0.15, 0.3 + Math.sin(a) * 0.15, 0.2), c2 = at(-0.02 - Math.cos(a) * 0.15, 0.3 - Math.sin(a) * 0.15, -0.2);
    lineP(g, bb, c1, 1, '#555'); lineP(g, bb, c2, 1, '#555');
    const sa = at(-0.28, 0.9), sb = at(-0.1, 0.9); lineP(g, sa, sb, 2.6, '#1d1d1d'); // 안장
    second();
    const bar = at(0.52, 1.25), bl = at(0.52, 1.25, 0.46), br = at(0.52, 1.25, -0.46);; lineP(g, head, bar, 1.3, '#9aa0a6'); lineP(g, bl, br, 1.2, '#b9bec4');
    g.fillStyle = '#1d1d1d'; for (const p of [bl, br]) { g.beginPath(); g.arc(p[0], p[1], 1.4, 0, 6.28); g.fill(); }
  }
  // 화면에 보이는 움직이는 것(z 순서 정렬용): {zp(맵 px), draw(g)}
  function items(ox, oy, vw, vh) {
    OX = ox; OY = oy; const out = [];
    const vis = (x, z) => { const p = park.toPx(x, z); return p.x > ox - 200 && p.x < ox + vw + 200 && p.z * K > oy - 150 && p.z * K < oy + vh + 250; };
    for (const r of rigs) if (vis(r.cx, r.cz)) { const lz = Math.sin(r.th) * r.L, [, dz] = rotP(r.lx, lz, r.ry); out.push({ zp: park.toPx(0, r.cz + dz).z - 0.5, draw: (gg) => { OX = ox; OY = oy; drawRig(gg, r); } }); }
    for (const b of bikes) if (!b.rider && vis(b.x, b.z)) out.push({ zp: park.toPx(0, b.z).z, draw: (gg) => { OX = ox; OY = oy; drawBike(gg, b); } });
    return out;
  }
  // 탄 사람 아래 자전거(사람 그리기 바로 전에)
  function drawRidden(g, ox, oy, id) { const b = bikes[id]; if (!b) return; OX = ox; OY = oy; drawBike(g, b); }

  return { rigs, seatMap, mountOf, restOf, nearSeat, updateSwings, myAngle, my, bikes, nearBike, updateBikes, items, drawRidden, isSwingSeat: (id) => seatMap.has(id) };
}
