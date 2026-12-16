// 롤러코스터·후룹라이드 길(THREE 없이 순수 계산, amlayout.js 와 coaster.js 가 같이 쓴다).
// 거북이(turtle)가 앞으로 나아가며 점을 남긴다: line(직선)·arc(수평 회전)·vprof(세로 단면: 오르막·낙하·루프·톱햇)·roll(코르크스크루·제로G 롤).
// 점마다 { x, y, z, up, tag } — y 는 탄 사람 심장 높이(heartline), up 은 그 자리에서 머리 쪽(없으면 중력 + 원심으로 자동), tag 는 속도 규칙.
const { PI, cos, sin, hypot, max, min, sqrt } = Math;
const D = PI / 180;
const smooth = (u) => u * u * (3 - 2 * u);

export function turtle(x, z, a, y, step = 1) {
  const T = { x, z, a, y, th: 0, pts: [], marks: [] }; // th: 롤 각(0 바로, π 뒤집힘)
  T.mark = (n) => (T.marks.push(`${n}@${T.x.toFixed(0)},${T.y.toFixed(0)},${T.z.toFixed(0)}:${Math.round(T.a * 180 / PI)}`), T);
  const fwd = () => [cos(T.a), sin(T.a)];
  const inv = () => cos(T.th) < 0;
  const DOWN = [0, -1, 0];
  // 앞 점과 거의 같은 자리(구간 이음매에서 끝점·시작점이 겹침)는 버린다: 길이 0 인 칸은 접선이 엉켜 레일이 꼬였다
  const push = (px, py, pz, up, tag) => { const l = T.pts[T.pts.length - 1]; if (l && Math.hypot(px - l.x, py - l.y, pz - l.z) < step * 0.3) return; T.pts.push({ x: px, y: py, z: pz, up, tag }); };
  T.inv = inv;
  // 직선: y 는 부드럽게 y1 로(뒤집혀 있으면 머리는 땅 쪽)
  T.line = (L, y1 = T.y, tag = '', ease = true) => {
    const [fx, fz] = fwd(), y0 = T.y, n = max(1, Math.round(L / step));
    for (let i = 0; i < n; i++) { const u = i / n; push(T.x + fx * L * u, y0 + (y1 - y0) * (ease ? smooth(u) : u), T.z + fz * L * u, inv() ? DOWN : null, tag); }
    T.x += fx * L; T.z += fz * L; T.y = y1; return T;
  };
  T.lineToX = (x1, y1 = T.y, tag = '') => T.line(Math.abs(x1 - T.x) / Math.max(1e-6, Math.abs(cos(T.a))), y1, tag);
  T.lineToZ = (z1, y1 = T.y, tag = '') => T.line(Math.abs(z1 - T.z) / Math.max(1e-6, Math.abs(sin(T.a))), y1, tag);
  // 수평 회전: deg > 0 이면 오른쪽(위에서 볼 때 시계 방향). 높이는 y1 로
  T.arc = (R, deg, y1 = T.y, tag = '') => {
    const s = Math.sign(deg), ang = Math.abs(deg) * D, L = R * ang, n = max(2, Math.round(L / step)), y0 = T.y, a0 = T.a;
    const cx = T.x + cos(a0 + s * PI / 2) * R, cz = T.z + sin(a0 + s * PI / 2) * R;
    for (let i = 0; i < n; i++) { const u = i / n, a = a0 + s * ang * u, b = a - s * PI / 2; push(cx + cos(b) * R, y0 + (y1 - y0) * smooth(u), cz + sin(b) * R, inv() ? DOWN : null, tag); }
    T.a = a0 + s * ang; const b = T.a - s * PI / 2; T.x = cx + cos(b) * R; T.z = cz + sin(b) * R; T.y = y1; return T;
  };
  // 세로 단면: 지금 방향을 유지하며 기울기(pitch, 도)만 바꾼다. 바로 선 채로만.
  //  ['arc', R, toDeg, tag?] 원호로 그 기울기까지, ['line', L, tag?] 그 기울기로 직진, ['loop', rBot, rTop, side, tag?] 360° 루프(옆으로 side m 비킴)
  // 머리 쪽 = 세로면에서 진행 방향에 수직(루프 안쪽·낙하 때 앞) — 뒤집혀도 이어진다
  T.vprof = (segs, tag = '') => {
    if (inv()) throw new Error('vprof needs upright');
    const [fx, fz] = fwd(), [lx, lz] = [-fz, fx]; // 왼쪽
    let p = 0; const ds = 0.25;
    let acc = 0, tg = tag;
    const emit = (lat = 0) => { acc += ds; if (acc >= step - 1e-6) { acc = 0; const c = cos(p * D), s = sin(p * D); push(T.x + lx * lat, T.y, T.z + lz * lat, [-s * fx, c, -s * fz], tg); } };
    for (const sg of segs) {
      const last = sg[sg.length - 1]; tg = typeof last === 'string' && sg.length > (sg[0] === 'line' ? 2 : sg[0] === 'arc' ? 3 : 4) ? last : tag;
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
  // 반 루프: 바로 서 있으면 위로 반 바퀴(이멀만 앞부분, 끝은 뒤집혀 반대 방향·2R 위),
  // 뒤집혀 있으면 아래로 반 바퀴(다이브, 끝은 바로 서서 반대 방향·2R 아래)
  T.halfLoop = (R, tag = '') => {
    const [fx, fz] = fwd(), x0 = T.x, y0 = T.y, z0 = T.z, upStart = !inv(), n = max(6, Math.round((PI * R) / step));
    for (let i = 1; i <= n; i++) {
      const q = (i / n) * PI, s = sin(q), c = cos(q);
      if (upStart) push(x0 + fx * R * s, y0 + R * (1 - c), z0 + fz * R * s, [-s * fx, c, -s * fz], tag);
      else push(x0 + fx * R * s, y0 - R + R * c, z0 + fz * R * s, [-s * fx, -c, -s * fz], tag);
    }
    T.y = upStart ? y0 + 2 * R : y0 - 2 * R; T.a += PI; T.th = upStart ? PI : 0; return T;
  };
  // 롤: L m 동안 축을 따라 turns 반 바퀴(1 = 180°, 2 = 한 바퀴…). R = 심장선이 축에서 떨어진 거리(작으면 하트라인 롤), hill = 가운데가 솟는 높이, dir = 도는 방향(±1)
  T.twist = (L, halfTurns, R = 0.6, hill = 0, dir = 1, tag = '') => {
    const [fx, fz] = fwd(), [lx, lz] = [-fz, fx], n = max(4, Math.round(L / step)), th0 = T.th, dth = dir * halfTurns * PI;
    const upAt = (th) => [lx * sin(th), cos(th), lz * sin(th)];
    const u0 = upAt(th0), ax0 = T.x + R * u0[0], ay0 = T.y + R * u0[1], az0 = T.z + R * u0[2];
    for (let i = 0; i < n; i++) {
      const u = i / n, th = th0 + dth * (u - sin(2 * PI * u) / (2 * PI)), h = hill * sin(PI * u), up = upAt(th);
      push(ax0 + fx * L * u - R * up[0], ay0 + h - R * up[1], az0 + fz * L * u - R * up[2], up, tag);
    }
    const u1 = upAt(th0 + dth); T.x = ax0 + fx * L - R * u1[0]; T.y = ay0 - R * u1[1]; T.z = az0 + fz * L - R * u1[2]; T.th = th0 + dth; return T;
  };
  // 예전 이름: 한 바퀴 롤(코르크스크루·제로G 롤)
  T.roll = (L, R, hill = 0, dir = 1, tag = '') => T.twist(L, 2, R, hill, dir, tag);
  return T;
}

// 속도: 태그별 규칙. lsm 은 opts.lsm[태그] 까지 밀고, 트림·브레이크는 줄이고, 나머지는 에너지(높이) + 마찰·공기저항
export function rideSpeeds(P, ds, o = {}) {
  const n = P.length, v = new Float32Array(n), g = 9.8, lsm = o.lsm || { lsm: 38 }, lift = o.lift ?? 4, st = o.station ?? 2;
  let cur = st;
  for (let i = 0; i < n; i++) {
    const p = P[i], tag = p.tag, prev = P[(i - 1 + n) % n];
    if (tag === 'station') cur = st;
    else if (tag === 'lift') cur = lift;
    else {
      const v2 = cur * cur + 2 * g * (prev.y - p.y) - 2 * (0.012 * g + 0.00042 * cur * cur) * ds;
      cur = sqrt(max(1, v2));
      if (lsm[tag]) cur = min(lsm[tag], cur + (18 * ds) / max(cur, 2) + 0.8);
      if (tag === 'trim' && cur > 15) cur = max(15, cur - (12 * ds) / cur);
      if (tag === 'brake') { let rem = 0; for (let k = i; k < n && P[k].tag === 'brake'; k++) rem += ds; cur = min(cur, sqrt(st * st + 2 * 3.4 * rem)); }
      if (tag === 'crest') cur = max(cur, 4);
    }
    v[i] = cur;
  }
  return v;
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

// ──────────── 3차: 빨간 코스터(약 2.3km, 최고 100m) ────────────
// 역(x 174, z 60→24 북쪽) → 동쪽 줄 A(z 18): 수직 리프트 100m·95° 낙하·루프·낙타등 → 동쪽 끝 이멀만 + 롤
//  → 줄 B(z 55, 서쪽): 낙하·LSM 발사 45 m/s·톱햇 110m·제로G 롤 → 서쪽 끝 다이브 루프
//  → 줄 C(z 88, 동쪽): 코르크스크루 3·낙타등 → 동쪽 끝 540° 헬릭스 → 줄 D(z 104, 서쪽): 코브라 롤·하트라인 롤·브레이크 → 역
export function redPath() {
  const T = turtle(174, 60, -PI / 2, 2.1);
  T.line(36, 2.1, 'station');
  T.arc(6, 90, 2.1, 'lift');
  T.line(4, 2.1, 'lift');
  T.vprof([['arc', 14, 90, 'lift'], ['line', 77, 'lift'], ['arc', 9, 0, 'crest'], ['arc', 9, -95, 'drop'], ['line', 47, 'drop'], ['arc', 40, 0, 'drop']]).mark('A-drop');
  T.line(6, 3);
  T.vprof([['loop', 22, 11, 5]], 'loop').mark('loop');
  T.line(4, 3);
  T.vprof([['arc', 22, 30], ['line', 8], ['arc', 22, -30], ['line', 8], ['arc', 22, 0]], 'camel').mark('camel');
  T.line(5, 3);
  T.vprof([['loop', 19, 9, -5]], 'loop').mark('loopB');
  T.lineToX(386, 3);
  // 동쪽 끝: 오른쪽으로 크게 돌며 30m 까지 올라감 → 줄 B(서쪽)
  T.arc(14, 540, 30, 'helix').mark('toB');
  T.vprof([['arc', 18, -45], ['line', 12], ['arc', 20, 0]], 'drop2');
  T.line(4, 3);
  T.line(40, 3, 'lsm').mark('lsm');
  T.vprof([['arc', 24, 90], ['line', 87], ['arc', 16, 0, 'crest'], ['arc', 16, -90, 'tophat'], ['line', 85, 'tophat'], ['arc', 26, 0, 'tophat']]).mark('tophat');
  // 서쪽 끝: 이멀만(뒤집혀 동쪽) → 뒤집힌 채 450° 헬릭스 → 하트라인 반 롤로 바로
  T.line(3, 3);
  T.halfLoop(14, 'immel');
  T.line(7, T.y, 'inv');
  T.arc(11, 810, T.y - 15, 'inv');
  T.arc(11, -90, T.y, 'inv');
  T.twist(14, 1, 0.6, 0, 1, 'roll').mark('toC');
  T.vprof([['arc', 16, -30], ['line', 8], ['arc', 18, 0]], 'drop3');
  T.line(4, 4);
  T.twist(40, 2, 0.8, 14, -1, 'zerog').mark('zeroG');
  T.line(4, 4);
  T.vprof([['loop', 18, 9, -5]], 'loop').mark('loop2');
  T.line(4, 4);
  T.twist(28, 2, 4.5, 0, 1, 'cork');
  T.twist(28, 2, 4.5, 0, 1, 'cork').mark('cork');
  // 동쪽 끝: 오른쪽으로 900° 오르는 헬릭스 → 줄 D(서쪽)
  T.line(8, 9);
  T.arc(11, 1260, 36, 'helix').mark('helix');
  T.vprof([['arc', 16, -45], ['line', 20], ['arc', 18, 0]], 'drop4');
  T.line(4, 4);
  T.vprof([['arc', 20, 26], ['line', 6], ['arc', 20, -26], ['line', 6], ['arc', 20, 0]], 'camel').mark('camelD');
  // 코브라: 위로 반 루프(뒤집혀 동쪽) → 뒤집힌 채 옆으로 비킴 → 아래로 반 루프(바로, 서쪽)
  T.line(4, 4);
  T.halfLoop(12, 'cobra');
  T.arc(9, 60, T.y, 'inv');
  T.arc(9, -60, T.y, 'inv');
  T.halfLoop(12, 'cobra').mark('cobra');
  T.line(4, 4);
  T.vprof([['arc', 24, 30], ['line', 10], ['arc', 18, 0]], 'stall');
  T.twist(20, 1, 0.6, 0, -1, 'stall');
  T.line(6, T.y, 'stall');
  T.twist(18, 1, 0.6, 0, -1, 'stall');
  T.vprof([['arc', 18, -32], ['line', 8], ['arc', 22, 0]], 'drop5').mark('stall');
  T.lineToX(186, 3, 'trim');
  T.arc(12, 90, 2.1, 'brake');
  T.lineToZ(60, 2.1, 'brake').mark('end');
  return T;
}

// ──────────── 3차: 파란 코스터(EP INVERT, 뒤집힌 채 출발) ────────────
// 역(x 174, z -60→-24 남쪽) → 왼쪽으로 돌아 동쪽 → 곧바로 하트라인 반 롤로 뒤집힘(머리가 땅) → 뒤집힌 채 LSM 발사
//  → 반 롤로 바로 → 60m 오름 → 꼭대기에서 다시 뒤집혀 다이브 루프 → 줄 B'(서쪽): 제로G 와인더 3 → 서쪽 끝 뒤집힌 플랫 스핀
//  → 줄 C'(동쪽): 코르크스크루 2·루프·이멀만 → 동쪽 끝 헬릭스 → 줄 D'(서쪽): 롤 오버·하트라인 롤 → 브레이크 → 역
export function bluePath() {
  const T = turtle(174, -60, PI / 2, 2.1);
  T.line(36, 2.1, 'station');
  T.arc(6, -90, 2.1, 'station');
  T.line(10, 4.6, 'lift');
  T.twist(14, 1, 0.6, 0, 1, 'flip').mark('flip'); // 역을 나서자마자 머리가 땅으로(심장선 5m: 밑으로 사람이 지나감)
  T.line(48, T.y, 'lsm').mark('lsm'); // 뒤집힌 채 LSM 발사
  T.line(4, T.y);
  T.twist(16, 1, 0.6, 0, -1, 'roll');
  T.vprof([['arc', 18, 75], ['line', 30], ['arc', 14, 0, 'crest']], 'climb').mark('top');
  T.twist(18, 1, 0.6, 0, 1, 'stall');
  T.halfLoop(18, 'dive').mark('dive');
  T.line(6, T.y - 2);
  T.arc(12, 90, T.y - 2, 'turn');
  T.arc(12, -90, T.y - 2, 'turn');
  T.line(6, 16).mark('B');
  T.twist(21, 2, 0.6, 3, 1, 'roll');
  T.line(3, 16);
  T.twist(21, 2, 0.6, 3, -1, 'roll');
  T.line(3, 16);
  T.twist(21, 2, 0.6, 3, 1, 'roll').mark('winders');
  T.line(3, 16);
  T.twist(14, 1, 0.6, 0, 1, 'inv');
  T.arc(12, 540, 10, 'spin').mark('flatspin'); // 뒤집힌 플랫 스핀
  T.twist(14, 1, 0.6, 0, -1, 'inv');
  T.vprof([['arc', 14, -20], ['line', 6], ['arc', 16, 0]], 'drop2'); T.line(3, T.y);
  T.line(22, T.y, 'lsm').mark('lsm2');
  T.twist(28, 2, 4.5, 0, 1, 'cork'); T.twist(28, 2, 4.5, 0, 1, 'cork').mark('cork');
  T.line(4, T.y); T.vprof([['loop', 16, 8, 5]], 'loop').mark('loop');
  T.line(4, T.y); T.twist(30, 4, 0.6, 6, -1, 'roll').mark('double');
  T.line(3, T.y); T.twist(32, 2, 0.8, 12, 1, 'zerog').mark('zeroG');
  T.line(6, T.y); T.arc(14, -540, 34, 'helix').mark('helix'); // 위로 감아 오르며 북쪽 줄로
  T.vprof([['arc', 16, -40], ['line', 16], ['arc', 18, 0]], 'drop3'); T.line(4, T.y);
  T.twist(26, 2, 0.6, 4, 1, 'roll'); T.line(3, T.y);
  T.twist(14, 1, 0.6, 0, -1, 'inv'); T.line(16, T.y, 'inv'); T.twist(14, 1, 0.6, 0, -1, 'inv').mark('hang');
  T.twist(26, 2, 0.6, 4, 1, 'roll').mark('rollD'); T.line(4, T.y);
  T.halfLoop(10, 'cobra'); T.arc(8, 60, T.y, 'inv'); T.arc(8, -60, T.y, 'inv'); T.halfLoop(10, 'cobra').mark('cobra'); T.line(4, T.y);
  T.twist(40, 6, 0.6, 3, -1, 'roll').mark('triple');
  T.lineToX(186, 3, 'trim'); T.arc(12, -90, 2.1, 'brake'); T.lineToZ(-60, 2.1, 'brake').mark('end');
  return T;
}

// ──────────── 3차: 후룹라이드(동쪽 새 땅 x 444~532, z 28~108) ────────────
// 남북으로 6줄을 지그재그(A~F, 14m 간격): 역(z 35, 서쪽으로) → A 남: 리프트 8m·낙하 → B 북: 급류·터널 → C 남: 리프트 24m
//  → D 북: 높은 홈통 낙하 12m·내려가며 도는 헬릭스 두 바퀴·낙하 → E 남: 리프트 35m → F 북: 35m 급낙하 → 큰 물보라 → 역
// 낙하마다 물보라(마지막이 가장 큼), 바닥 물길에서는 늘 뱃머리 물보라.
export function flumePath3() {
  const W = 0.6, ZT = 50, ZB = 97; // 줄 윗끝·아랫끝(U턴 중심)
  const T = turtle(471, 35, PI, W, 1);
  T.line(16, W, 'station');
  T.arc(8, -90, W, 'water').mark('A');            // A: 남쪽으로
  T.line(3, W, 'water');
  T.vprof([['arc', 12, 26], ['line', 12.7], ['arc', 12, 0]], 'lift1');
  T.line(3, T.y, 'high');
  T.vprof([['arc', 8, -35], ['line', 7.7], ['arc', 12, 0]], 'drop1').mark('drop1');
  T.lineToZ(ZB, W, 'water');
  T.arc(7, -180, W, 'water').mark('B');           // B: 북쪽으로
  T.line(10, W, 'water'); T.line(18, W, 'tunnel'); T.lineToZ(ZT, W, 'water');
  T.arc(7, 180, W, 'water').mark('C');            // C: 남쪽으로
  T.line(3, W, 'water');
  T.vprof([['arc', 12, 30], ['line', 37], ['arc', 12, 0]], 'lift2').mark('lift2');
  T.lineToZ(ZB, T.y, 'high');
  T.arc(7, -180, T.y, 'high').mark('D');          // D: 북쪽으로(높은 홈통)
  T.line(4, T.y, 'high');
  T.arc(5.5, 720, T.y - 10, 'helix').mark('helix'); // 내려가며 도는 홈통 두 바퀴(한 바퀴에 5m)
  T.line(3, T.y, 'high');
  T.vprof([['arc', 10, -40], ['line', 8.3], ['arc', 16, 0]], 'drop2').mark('drop2');
  T.lineToZ(ZT, W, 'water');
  T.arc(10, 180, W, 'water').mark('E');           // E: 남쪽으로(20m 옆)
  T.line(2, W, 'water');
  T.vprof([['arc', 14, 45], ['line', 35], ['arc', 14, 0]], 'lift3').mark('lift3');
  T.lineToZ(ZB, T.y, 'high');
  T.arc(7, -180, T.y, 'high').mark('F');          // F: 북쪽으로, 꼭대기
  T.line(2, T.y, 'high');
  T.vprof([['arc', 14, -55], ['line', 17.9], ['arc', 30, 0]], 'drop4').mark('drop4');
  T.lineToZ(42, W, 'splash');
  T.arc(7, -90, W, 'water');                      // 서쪽으로 → 역
  T.lineToX(471, W, 'water').mark('end');
  return T;
}
// 후룹 속도: 바닥 물길은 7.5 m/s 로 흐름(급류), 리프트 4, 홈통·낙하는 중력(마찰 조금), 물보라 구간에서 확 줄어듦
export function flumeSpeeds3(P, ds) {
  const n = P.length, v = new Float32Array(n), g = 9.8, FLOW = 7.5;
  let cur = 2;
  for (let i = 0; i < n; i++) {
    const p = P[i], prev = P[(i - 1 + n) % n], tag = p.tag || '';
    if (tag === 'station') cur = 2;
    else if (tag.startsWith('lift')) cur = 4;
    else if (tag === 'water' || tag === 'tunnel') cur = cur > FLOW ? max(FLOW, cur - (6 * ds) / cur) : min(FLOW, cur + (3.5 * ds) / max(cur, 1));
    else if (tag === 'splash') cur = max(5, cur - (40 * ds) / max(cur, 1));
    else { const v2 = cur * cur + 2 * g * (prev.y - p.y) - 2 * (0.03 * g) * ds; cur = sqrt(max(25, v2)); if (tag === 'high' || tag === 'helix') cur = min(cur, 13); }
    v[i] = cur;
  }
  return v;
}
