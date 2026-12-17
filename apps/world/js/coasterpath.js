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
  T.arc = (R, deg, y1 = T.y, tag = '', ease = 1) => {
    const s = Math.sign(deg), ang = Math.abs(deg) * D, L = R * ang, n = max(2, Math.round(L / step)), y0 = T.y, a0 = T.a;
    const cx = T.x + cos(a0 + s * PI / 2) * R, cz = T.z + sin(a0 + s * PI / 2) * R;
    for (let i = 0; i < n; i++) { const u = i / n, a = a0 + s * ang * u, b = a - s * PI / 2; push(cx + cos(b) * R, y0 + (y1 - y0) * ((1 - ease) * u + ease * smooth(u)), cz + sin(b) * R, inv() ? DOWN : null, tag); }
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

// 속도: 태그별 규칙. lsm 은 opts.lsm[태그] 까지 밀고(이미 빠르면 그대로), 브레이크는 줄이고, 나머지는 에너지(높이) + 마찰·공기저항.
// 그리고 숨은 부스터(타이어): 역·브레이크 밖에서는 floor(기본 15 m/s) 밑으로 절대 느려지지 않는다 → 운행 내내 빠름.
export function rideSpeeds(P, ds, o = {}) {
  const n = P.length, v = new Float32Array(n), g = 9.8, lsm = o.lsm || { lsm: 38 }, st = o.station ?? 2, floor = o.floor ?? 15, BR = o.brake ?? 6;
  let cur = st;
  for (let i = 0; i < n; i++) {
    const p = P[i], tag = p.tag, prev = P[(i - 1 + n) % n];
    if (tag === 'station') cur = st;
    else {
      const v2 = cur * cur + 2 * g * (prev.y - p.y) - 2 * (0.012 * g + 0.00042 * cur * cur) * ds;
      cur = sqrt(max(1, v2));
      if (lsm[tag]) { if (cur < lsm[tag]) cur = min(lsm[tag], cur + (18 * ds) / max(cur, 2) + 0.8); }
      else if (tag === 'brake') { let rem = 0; for (let k = i; k < n && P[k].tag === 'brake'; k++) rem += ds; cur = min(cur, sqrt(st * st + 2 * BR * rem)); }
      else cur = max(cur, floor);
    }
    v[i] = cur;
  }
  return v;
}

// ──────────── 4차: 두 코스터가 한 역에서(한 레일 차이) 출발해 놀이공원 둘레를 돈다 ────────────
// 땅 x 158~400·z ±112(모서리 r 32). 모서리 원 중심 (190|368, ±80) 을 같은 중심으로 빨강은 바깥(반지름 23 → 울타리에서 9m),
// 파랑은 그 안쪽(반지름 14, 빨강에서 9m). 역은 서쪽 입구 남쪽(z 24~60, 둘 다 남쪽으로 출발): 빨강 x 167·파랑 x 176, 가운데 섬 승강장.
// 둘 다 왼쪽으로 돌아(남→동→북→서) 입구 위를 높게 지나 역으로 돌아온다. 가운데(x 193~365·z ±77, 모서리 원 27m 제외)는 비워 둠.
export const LANE = { cx0: 190, cx1: 368, cz: 80, red: 23, blue: 14, redX: 167, blueX: 176, st0: 24, st1: 60 };
// 빨강(EP COASTER) 약 2.3km: 역 → 곡선 LSM 발사(56 m/s) → 톱햇 138m → 루프·제로G·루프 → 남동 450° 헬릭스(위로)
//  → 동쪽: 낙하·두 번째 발사·스파이크 → 북동 헬릭스 → 북쪽: 코르크스크루 둘·낙타등·루프 → 북서 헬릭스 → 입구 위 브레이크 → 역
export function redPath() {
  const L = LANE, T = turtle(L.redX, L.st0, PI / 2, 2.1);
  T.line(L.st1 - L.st0, 2.1, 'station');
  T.line(L.cz - L.st1, 2.6, 'lsm');
  T.arc(L.red, -90, 3, 'lsm').mark('SW');
  T.line(16, 3, 'lsm');
  T.vprof([['arc', 24, 90], ['line', 95], ['arc', 16, 0, 'crest'], ['arc', 16, -90, 'tophat'], ['line', 93, 'tophat'], ['arc', 26, 0, 'tophat']]).mark('tophat');
  T.line(4, 3);
  T.vprof([['loop', 20, 10, 4]], 'loop').mark('loop');
  T.line(16, 3);
  T.vprof([['loop', 18, 9, -4]], 'loop').mark('loop2');
  T.lineToX(L.cx1, 8);
  T.arc(L.red, -810, 40, 'helix', 0.5).mark('SE');
  T.vprof([['arc', 16, -70], ['line', 12.8], ['arc', 22, 0]], 'drop').mark('drop');
  T.line(4, 3);
  T.line(16, 3, 'lsm2').mark('lsm2');
  T.vprof([['arc', 14, 90], ['line', 56], ['arc', 10, 0, 'crest'], ['arc', 10, -90, 'drop'], ['line', 56, 'drop'], ['arc', 14, 0, 'drop']]).mark('spike');
  T.line(4, 3);
  T.vprof([['loop', 16, 9, 4]], 'loop').mark('loopE');
  T.line(16, 3);
  T.vprof([['loop', 15, 8, -4]], 'loop').mark('loopE2');
  T.lineToZ(-L.cz, 8);
  T.arc(L.red, -810, 36, 'helix', 0.5).mark('NE');
  T.vprof([['arc', 16, -50], ['line', 16], ['arc', 20, 0]], 'drop').mark('drop3');
  T.line(4, T.y);
  T.twist(28, 2, 4.5, 0, 1, 'cork'); T.twist(28, 2, 4.5, 0, 1, 'cork').mark('cork');
  T.line(4, T.y);
  T.vprof([['arc', 20, 28], ['line', 6], ['arc', 20, -28], ['line', 6], ['arc', 20, 0]], 'camel').mark('camel');
  T.lineToX(L.cx0, T.y);
  T.arc(L.red, -450, 30, 'helix', 0.5).mark('NW');
  T.vprof([['arc', 16, -30], ['line', 22], ['arc', 18, 0]], 'drop');
  T.lineToZ(2, 9.5);
  T.lineToZ(L.st0, 2.1, 'brake').mark('end');
  return T;
}

// 파랑(EP INVERT) 약 1.35km: 역 → 나서자마자 반 바퀴 돌아 머리가 땅으로 → 뒤집힌 채 곡선 발사(34 m/s) → 롤로 바로 → 오름·스톨
//  → 남동 내려가는 헬릭스 → 동쪽: 루프·코브라 롤·하트라인 롤 → 북동 → 북쪽: 매달린 구간·코르크스크루·제로G·트리플 롤
//  → 북서 뒤집힌 플랫 스핀 → 입구 위 브레이크 → 역
export function bluePath() {
  const L = LANE, T = turtle(L.blueX, L.st0, PI / 2, 2.1);
  T.line(L.st1 - L.st0, 2.1, 'station');
  T.line(6, 2.6, 'lsm');
  T.twist(L.cz - L.st1 - 6, 1, 0.6, 0, 1, 'flip').mark('flip');
  T.arc(L.blue, -90, T.y, 'lsm').mark('SW');
  T.line(30, T.y, 'lsm');
  T.twist(16, 1, 0.6, 0, -1, 'roll');
  T.vprof([['arc', 18, 75], ['line', 30], ['arc', 14, 0, 'crest']], 'climb').mark('top');
  T.twist(18, 1, 0.6, 0, 1, 'stall');
  T.twist(18, 1, 0.6, 0, 1, 'roll');
  T.vprof([['arc', 30, -20], ['line', 6], ['arc', 30, 0]], 'drop').mark('drop');
  T.lineToX(L.cx1, T.y);
  T.arc(L.blue, -810, 3.5, 'helix').mark('SE');
  T.line(4, T.y);
  T.twist(30, 2, 0.6, 0, 1, 'roll').mark('roll');
  T.line(20, T.y);
  T.halfLoop(10, 'cobra'); T.arc(8, 60, T.y, 'inv'); T.arc(8, -60, T.y, 'inv'); T.halfLoop(10, 'cobra').mark('cobra');
  T.line(4, T.y);
  T.vprof([['loop', 16, 8, -5]], 'loop').mark('loop');
  T.line(4, T.y);
  T.arc(20, 47.5, T.y); T.arc(20, -47.5, T.y).mark('S');
  T.lineToZ(-L.cz, 12);
  T.arc(L.blue, -450, 4, 'helix').mark('NE');
  T.line(16, T.y);
  T.twist(12, 1, 0.6, 0, -1, 'inv'); T.line(8, T.y, 'inv'); T.twist(12, 1, 0.6, 0, -1, 'inv').mark('hang');
  T.line(4, T.y); T.twist(48, 6, 0.6, 3, -1, 'roll').mark('triple');
  T.line(4, T.y);
  T.twist(28, 2, 4.5, 0, 1, 'cork').mark('cork');
  T.line(8, 14); T.twist(26, 2, 0.8, 0, 1, 'roll').mark('roll2');
  T.lineToX(L.cx0, 14);
  T.arc(L.blue, -450, 5, 'helix').mark('NW');
  T.twist(14, 1, 0.6, 0, 1, 'inv'); T.line(10, T.y, 'inv'); T.twist(14, 1, 0.6, 0, -1, 'inv').mark('hang2');
  T.lineToZ(2, 9.5);
  T.lineToZ(L.st0, 2.1, 'brake').mark('end');
  return T;
}

// ──────────── 3차: 후룹라이드(동쪽 새 땅 x 444~532, z 28~108) ────────────
// 남북으로 6줄을 지그재그(A~F, 14m 간격): 역(z 35, 서쪽으로) → A 남: 리프트 8m·낙하 → B 북: 급류·터널 → C 남: 리프트 24m
//  → D 북: 높은 홈통 낙하 12m·내려가며 도는 헬릭스 두 바퀴·낙하 → E 남: 리프트 35m → F 북: 35m 급낙하 → 큰 물보라 → 역
// 낙하마다 물보라(마지막이 가장 큼), 바닥 물길에서는 늘 뱃머리 물보라.
export function flumePath3() {
  // 남쪽 띠(x 222~348·z 32~77) 지그재그 네 줄(z 32 서 → 47 동 → 62 서 → 77 동) + 동쪽 끝에서 북쪽으로 돌아 역으로.
  // 둘째 → 셋째 줄 사이 U턴이 내려가며 도는 높은 헬릭스(1.5바퀴), 마지막 줄에서 34m 급낙하.
  const W = 0.6, X0 = 226, X1 = 330, F = FLUME;
  const T = turtle(F.x, F.z, PI, W, 1);
  T.line(16, W, 'station');
  T.line(6, W, 'water');
  T.vprof([['arc', 10, 28], ['line', 11], ['arc', 10, 0]], 'lift1');
  T.line(3, T.y, 'high');
  T.vprof([['arc', 8, -38], ['line', 5.3], ['arc', 12, 0]], 'drop1').mark('drop1');
  T.line(4, W, 'water'); T.line(8, W, 'tunnel'); T.lineToX(X0, W, 'water');
  T.arc(7.5, -180, W, 'water').mark('A');              // A: 동쪽으로(z 47)
  T.line(4, W, 'water');
  T.vprof([['arc', 12, 30], ['line', 36], ['arc', 12, 0]], 'lift2').mark('lift2');
  T.lineToX(X1 - 4, T.y, 'high');
  T.arc(7.5, 540, T.y - 10, 'helix').mark('helix');    // 내려가며 도는 U턴(z 62, 서쪽으로)
  T.line(4, T.y, 'high');
  T.vprof([['arc', 10, -40], ['line', 8.28], ['arc', 16, 0]], 'drop2').mark('drop2');
  T.line(10, W, 'water'); T.line(18, W, 'tunnel'); T.lineToX(X0, W, 'water');
  T.arc(7.5, -180, W, 'water').mark('C');              // C: 동쪽으로(z 77)
  T.line(2, W, 'water');
  T.vprof([['arc', 14, 50], ['line', 30.5], ['arc', 14, 0]], 'lift3').mark('lift3');
  T.line(5, T.y, 'high');
  T.vprof([['arc', 14, -55], ['line', 19.95], ['arc', 26, 0]], 'drop4').mark('drop4');
  T.lineToX(X1 + 7, W, 'splash');
  T.arc(7, -90, W, 'water');                           // 북쪽으로
  T.lineToZ(F.z + 7, W, 'water');
  T.arc(7, -90, W, 'water');                           // 서쪽으로 → 역
  T.lineToX(F.x, W, 'water').mark('end');
  return T;
}
export const FLUME = { x: 300, z: 32 }; // 역 시작(배가 서쪽으로 나감)
export function flumeSpeeds3(P, ds) {
  // 후룹 속도: 느려지는 곳 없이 — 바닥 물길은 10 m/s 급류, 리프트는 빠른 컨베이어 9, 홈통·낙하는 중력(아래로는 9 를 지킴), 물보라도 9 이상
  const n = P.length, v = new Float32Array(n), g = 9.8, FLOW = 10, LIFT = 9, MIN = 9;
  let cur = 2;
  for (let i = 0; i < n; i++) {
    const p = P[i], prev = P[(i - 1 + n) % n], tag = p.tag || '';
    if (tag === 'station') cur = 2;
    else if (tag.startsWith('lift')) cur = cur > LIFT ? max(LIFT, cur - (10 * ds) / cur) : min(LIFT, cur + (8 * ds) / max(cur, 1));
    else if (tag === 'water' || tag === 'tunnel') cur = cur > FLOW ? max(FLOW, cur - (4 * ds) / cur) : min(FLOW, cur + (8 * ds) / max(cur, 1));
    else if (tag === 'splash') cur = max(MIN + 1, cur - (30 * ds) / max(cur, 1));
    else { const v2 = cur * cur + 2 * g * (prev.y - p.y) - 2 * (0.02 * g) * ds; cur = max(MIN, sqrt(max(1, v2))); }
    v[i] = cur;
  }
  return v;
}
