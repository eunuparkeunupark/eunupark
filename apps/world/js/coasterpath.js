// 롤러코스터·후룹라이드 길(THREE 없이 순수 계산, amlayout.js 와 coaster.js 가 같이 쓴다).
// 거북이(turtle)가 앞으로 나아가며 점을 남긴다: line(직선)·arc(수평 회전)·vprof(세로 단면: 오르막·낙하·루프·톱햇)·roll(코르크스크루·제로G 롤).
// 점마다 { x, y, z, up, tag } — y 는 탄 사람 심장 높이(heartline), up 은 그 자리에서 머리 쪽(없으면 중력 + 원심으로 자동), tag 는 속도 규칙.
const { PI, cos, sin, hypot, max, min, sqrt } = Math;
const D = PI / 180;
const smooth = (u) => u * u * (3 - 2 * u);

export function turtle(x, z, a, y, step = 1) {
  const T = { x, z, a, y, pts: [] };
  const fwd = () => [cos(T.a), sin(T.a)];
  const push = (px, py, pz, up, tag) => T.pts.push({ x: px, y: py, z: pz, up, tag });
  // 직선: y 는 부드럽게 y1 로
  T.line = (L, y1 = T.y, tag = '', ease = true) => {
    const [fx, fz] = fwd(), y0 = T.y, n = max(1, Math.round(L / step));
    for (let i = 0; i < n; i++) { const u = i / n; push(T.x + fx * L * u, y0 + (y1 - y0) * (ease ? smooth(u) : u), T.z + fz * L * u, null, tag); }
    T.x += fx * L; T.z += fz * L; T.y = y1; return T;
  };
  T.lineToX = (x1, y1 = T.y, tag = '') => T.line(Math.abs(x1 - T.x) / Math.max(1e-6, Math.abs(cos(T.a))), y1, tag);
  T.lineToZ = (z1, y1 = T.y, tag = '') => T.line(Math.abs(z1 - T.z) / Math.max(1e-6, Math.abs(sin(T.a))), y1, tag);
  // 수평 회전: deg > 0 이면 오른쪽(위에서 볼 때 시계 방향). 높이는 y1 로
  T.arc = (R, deg, y1 = T.y, tag = '') => {
    const s = Math.sign(deg), ang = Math.abs(deg) * D, L = R * ang, n = max(2, Math.round(L / step)), y0 = T.y, a0 = T.a;
    const cx = T.x + cos(a0 + s * PI / 2) * R, cz = T.z + sin(a0 + s * PI / 2) * R;
    for (let i = 0; i < n; i++) { const u = i / n, a = a0 + s * ang * u, b = a - s * PI / 2; push(cx + cos(b) * R, y0 + (y1 - y0) * smooth(u), cz + sin(b) * R, null, tag); }
    T.a = a0 + s * ang; const b = T.a - s * PI / 2; T.x = cx + cos(b) * R; T.z = cz + sin(b) * R; T.y = y1; return T;
  };
  // 세로 단면: 지금 방향을 유지하며 기울기(pitch, 도)만 바꾼다.
  //  ['arc', R, toDeg] 원호로 그 기울기까지, ['line', L] 그 기울기로 직진, ['loop', rBot, rTop, side] 360° 루프(아래는 크고 위는 작은 반지름, 옆으로 side m 비킴)
  // 머리 쪽 = 세로면에서 진행 방향에 수직(루프 안쪽·낙하 때 앞) — 뒤집혀도 이어진다
  T.vprof = (segs, tag = '') => {
    const [fx, fz] = fwd(), [lx, lz] = [-fz, fx]; // 왼쪽
    let p = 0; const ds = 0.5;
    let acc = 0;
    const emit = (lat = 0) => { acc += ds; if (acc >= step - 1e-6) { acc = 0; const c = cos(p * D), s = sin(p * D); push(T.x + lx * lat, T.y, T.z + lz * lat, [-s * fx, c, -s * fz], tag); } };
    for (const sg of segs) {
      if (sg[0] === 'line') { const n = Math.round(sg[1] / ds); for (let i = 0; i < n; i++) { T.x += cos(p * D) * fx * ds; T.z += cos(p * D) * fz * ds; T.y += sin(p * D) * ds; emit(); } }
      else if (sg[0] === 'arc') { const R = sg[1], to = sg[2], dir = Math.sign(to - p); while ((to - p) * dir > 1e-6) { const dp = min(Math.abs(to - p), (ds / R) / D) * dir; const pm = p + dp / 2; T.x += cos(pm * D) * fx * ds; T.z += cos(pm * D) * fz * ds; T.y += sin(pm * D) * ds; p += dp; emit(); } }
      else if (sg[0] === 'loop') {
        const [, rb, rt, side] = sg; let lat = 0; const x0 = T.x, z0 = T.z; let along = 0;
        for (p = 0; p < 360 - 1e-6;) { const rho = rt + (rb - rt) * (1 + cos(p * D)) / 2, dp = (ds / rho) / D, pm = p + dp / 2; along += cos(pm * D) * ds; T.y += sin(pm * D) * ds; p += dp; lat = side * smooth(min(1, p / 360)); T.x = x0 + fx * along; T.z = z0 + fz * along; emit(lat); }
        p = 0; T.x += lx * side; T.z += lz * side;
      }
    }
    if (Math.abs(p) > 1e-3) throw new Error('vprof must end level');
    return T;
  };
  // 롤: L m 동안 축을 따라 한 바퀴. R = 심장선이 도는 반지름(0 에 가까우면 제자리 롤), hill = 가운데가 솟는 높이, dir = 도는 방향(±1)
  T.roll = (L, R, hill = 0, dir = 1, tag = '') => {
    const [fx, fz] = fwd(), [lx, lz] = [-fz, fx], n = max(4, Math.round(L / step)), y0 = T.y;
    for (let i = 0; i < n; i++) {
      const u = i / n, th = 2 * PI * (u - sin(2 * PI * u) / (2 * PI)), h = hill * sin(PI * u);
      const ax = T.x + fx * L * u, ay = y0 + h + R, az = T.z + fz * L * u; // 축
      const uy = cos(th), ul = dir * sin(th); // 머리 쪽(축을 향함)
      push(ax - R * (lx * ul), ay - R * uy, az - R * (lz * ul), [lx * ul, uy, lz * ul], tag);
    }
    T.x += fx * L; T.z += fz * L; T.y = y0; return T;
  };
  return T;
}

// 롤러코스터: 놀이공원 둘레(서쪽 역 → 서쪽 체인 리프트 70m → 북쪽 85° 낙하 → 루프 → 낙타등 → 북동 오버뱅크 회전
//  → 동쪽 LSM 발사(38 m/s) → 톱햇 62m → 남동 450° 상승 헬릭스 → 남쪽 낙하 → 제로G 롤 → 코르크스크루 2 → 트림 브레이크 → 남서 회전 → 서쪽 브레이크 → 역
export function coasterPath() {
  const T = turtle(174, 60, -PI / 2, 2.1);
  T.line(36, 2.1, 'station');
  T.vprof([['arc', 30, 40], ['line', 83.9], ['arc', 30, 0]], 'lift');
  T.arc(12, 90, T.y, 'lift');
  T.line(3, T.y, 'crest');
  T.vprof([['arc', 12, -87], ['line', 18.6], ['arc', 38, 0]], 'drop');
  T.line(5, 4);
  T.vprof([['loop', 24, 10, 4]], 'loop');
  T.line(5, 4);
  T.vprof([['arc', 25, 30], ['line', 15.3], ['arc', 25, -30], ['line', 15.3], ['arc', 25, 0]], 'camel');
  T.lineToX(352, 4);
  T.arc(24, 90, 9, 'turn');
  T.line(14, 4);
  T.line(34, 4, 'lsm');
  T.vprof([['arc', 22, 90], ['line', 20], ['arc', 16, -90], ['line', 17], ['arc', 25, 0]], 'tophat');
  T.lineToZ(86, 14);
  T.arc(18, 450, 38, 'helix');
  T.vprof([['arc', 20, -50], ['line', 20.9], ['arc', 25, 0]], 'drop2');
  T.roll(40, 1.2, 12, 1, 'roll');
  T.roll(28, 4.5, 0, -1, 'cork');
  T.roll(28, 4.5, 0, -1, 'cork');
  T.lineToX(186, 6, 'trim');
  T.arc(12, 90, 6);
  T.lineToZ(60, 2.1, 'brake');
  return T.pts;
}

// 속도 규칙: 역 2·리프트 4 m/s, LSM 은 38 까지 밀고, 트림·브레이크는 줄이고, 나머지는 에너지(높이) + 마찰·공기저항
export function coasterSpeeds(P, ds) {
  const n = P.length, v = new Float32Array(n), g = 9.8;
  let brakeEnd = n; // 마지막 brake 구간 끝까지 남은 거리로 2 m/s 에 맞춘다
  let cur = 2;
  for (let i = 0; i < n; i++) {
    const p = P[i], tag = p.tag, prev = P[(i - 1 + n) % n];
    if (tag === 'station') cur = 2;
    else if (tag === 'lift') cur = 4;
    else {
      const v2 = cur * cur + 2 * g * (prev.y - p.y) - 2 * (0.012 * g + 0.00045 * cur * cur) * ds;
      cur = sqrt(max(1, v2));
      if (tag === 'lsm') cur = min(38, cur + (16 * ds) / max(cur, 2) + 0.6);
      if (tag === 'trim' && cur > 15) cur = max(15, cur - (12 * ds) / cur);
      if (tag === 'brake') { let rem = 0; for (let k = i; k < n && P[k].tag === 'brake'; k++) rem += ds; cur = min(cur, sqrt(4 + 2 * 3.2 * rem)); }
      if (tag === 'crest') cur = max(cur, 4);
    }
    v[i] = cur;
  }
  return v;
}

// 후룹라이드: 놀이공원 남쪽 가운데(x 203~284, z 46~94). 역(북쪽 가장자리, 서쪽으로) → 남쪽 물길 → 작은 리프트 7m → 작은 낙하
//  → 터널 지나 동쪽 끝 U턴 → 서쪽으로 큰 리프트 28m(작은 리프트 위를 건넘) → 높은 물길 U턴 → 동쪽으로 28m 급낙하 → 큰 물보라 → U턴 → 역
export function flumePath() {
  const W = 0.6; // 물 높이
  const T = turtle(262, 46, PI, W, 1);
  T.line(16, W, 'station');
  T.line(3, W, 'water');
  T.arc(8, -90, W, 'water');             // 남쪽으로(왼쪽)
  T.line(9.5, W, 'water');
  T.vprof([['arc', 14, 22], ['line', 14], ['arc', 14, 0]], 'lift1');
  T.arc(7, -90, T.y, 'high');            // 동쪽으로
  T.line(3, T.y, 'high');
  T.vprof([['arc', 8, -32], ['line', 7.45], ['arc', 14, 0]], 'drop1');
  T.line(2, W, 'water');
  T.line(10, W, 'tunnel');
  T.arc(9, -180, W, 'water');            // 서쪽으로 U턴
  T.vprof([['arc', 16, 26], ['line', 55.1], ['arc', 16, 0]], 'lift2');
  T.arc(8, 90, T.y, 'high');             // 북쪽으로
  T.arc(8, 90, T.y, 'high');             // 동쪽으로
  T.line(4, T.y, 'high');
  T.vprof([['arc', 10, -48], ['line', 21.7], ['arc', 24, 0]], 'drop2');
  T.line(20, W, 'splash');
  T.lineToX(276, W, 'water');
  T.arc(7, -180, W, 'water');            // 서쪽으로 U턴
  T.lineToX(262, W, 'water');
  return { pts: T.pts, end: T, W };
}

export function flumeSpeeds(P, ds) {
  const n = P.length, v = new Float32Array(n), g = 9.8;
  let cur = 2;
  for (let i = 0; i < n; i++) {
    const p = P[i], prev = P[(i - 1 + n) % n], tag = p.tag;
    if (tag === 'station') cur = 1.6;
    else if (tag === 'lift1' || tag === 'lift2') cur = 2.6;
    else if (tag === 'water' || tag === 'tunnel') cur = cur > 3.2 ? max(3.2, cur - (2.5 * ds) / cur) : min(3.2, cur + 0.2 * ds);
    else if (tag === 'splash') cur = max(3.2, cur - (14 * ds) / max(cur, 1));
    else if (tag === 'high') cur = max(2.4, min(3.4, cur));
    else { const v2 = cur * cur + 2 * g * (prev.y - p.y) - 2 * (0.02 * g) * ds; cur = sqrt(max(4, v2)); }
    v[i] = cur;
  }
  return v;
}

// 미니맵·나무 배치용: 땅 위 발자국(x, z, 높이)
export const footprint = (pts, every = 3) => pts.filter((_, i) => i % every === 0).map((p) => [p.x, p.z, p.y]);
export { hypot };
