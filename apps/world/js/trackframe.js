// 선로 방향틀(THREE 없음, node 로도 검사): 점마다 접선 T·위 U·오른쪽 R.
// 위 벡터를 그대로 평균하면 뒤집히는 곳(루프·롤·수직 낙하)에서 0↔180° 로 튀어 레일이 꼬인다.
// 그래서 회전 최소 프레임(이중 반사)을 깔고, 원하는 위 방향을 그 프레임 기준 롤 각 하나로 바꿔
// 각을 이어 붙인(unwrap) 뒤 스칼라로만 부드럽게 해서 다시 U·R 을 만든다.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const addS = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// raw: [{x,y,z,up?}], v: 점마다 속도(원심 기울기용), bank: true 면 up 없는 점은 중력+원심, false 면 세계 위
// 돌려줌: { T, U, R } (각 [x,y,z] 배열), roll(점마다 롤 각, 검사용)
export function trackFrames(raw, v, bank, { gmax = 3.2, smooth = 14 } = {}) {
  const n = raw.length, P = raw.map((p) => [p.x, p.y, p.z]);
  const T = P.map((_, i) => norm(sub(P[(i + 1) % n], P[(i - 1 + n) % n])));
  // 원하는 위
  const D = [], strong = [], expl = [];
  for (let i = 0; i < n; i++) {
    let u;
    if (raw[i].up) { u = raw[i].up.slice(); expl.push(true); }
    else {
      expl.push(false);
      if (bank) {
        const ip = (i - 1 + n) % n, inx = (i + 1) % n, dd = Math.max(0.1, len(sub(P[inx], P[ip])));
        const a = scl(sub(T[inx], T[ip]), (v ? v[i] * v[i] : 0) / dd); a[1] = 0;
        const al = len(a); if (al > 9.8 * gmax) { a[0] *= (9.8 * gmax) / al; a[2] *= (9.8 * gmax) / al; }
        u = [a[0], 9.8, a[2]];
      } else u = [0, 1, 0];
    }
    const p = addS(u, T[i], -dot(u, T[i])); const pl = len(p);
    strong.push(pl > 0.15 * len(u)); D.push(pl > 1e-9 ? scl(p, 1 / pl) : [0, 1, 0]);
  }
  // 회전 최소 프레임(이중 반사): N 은 T 에 수직
  const N = new Array(n);
  { const up = [0, 1, 0]; let r = addS(up, T[0], -dot(up, T[0])); if (len(r) < 1e-3) r = cross(T[0], [1, 0, 0]); N[0] = norm(r); }
  for (let i = 0; i + 1 < n; i++) {
    const v1 = sub(P[i + 1], P[i]), c1 = dot(v1, v1) || 1e-9;
    const rL = addS(N[i], v1, (-2 / c1) * dot(v1, N[i])), tL = addS(T[i], v1, (-2 / c1) * dot(v1, T[i]));
    const v2 = sub(T[i + 1], tL), c2 = dot(v2, v2);
    let r = c2 > 1e-12 ? addS(rL, v2, (-2 / c2) * dot(v2, rL)) : rL;
    r = addS(r, T[i + 1], -dot(r, T[i + 1])); N[i + 1] = norm(r);
  }
  const Bv = N.map((nn, i) => cross(T[i], nn));
  // 롤 각(약한 점은 앞뒤 강한 점 사이 보간), 이어 붙이기
  const th = new Float64Array(n); let prev = null;
  const ang = (i) => Math.atan2(dot(D[i], Bv[i]), dot(D[i], N[i]));
  for (let i = 0; i < n; i++) {
    if (!strong[i]) { th[i] = NaN; continue; }
    let a = ang(i); if (prev != null) { while (a - prev > Math.PI) a -= 2 * Math.PI; while (a - prev < -Math.PI) a += 2 * Math.PI; }
    th[i] = a; prev = a;
  }
  { let last = -1; for (let i = 0; i < n; i++) if (!Number.isNaN(th[i])) { if (last < 0) for (let k = 0; k < i; k++) th[k] = th[i]; else for (let k = last + 1; k < i; k++) th[k] = th[last] + (th[i] - th[last]) * (k - last) / (i - last); last = i; } if (last >= 0) for (let k = last + 1; k < n; k++) th[k] = th[last]; else th.fill(0); }
  // 부드럽게: 중력+원심 점·이음매는 smooth 번, 정해 준 구간 한가운데는 4번(롤 모양 유지)
  const tmp = new Float64Array(n);
  for (let k = 0; k < smooth; k++) {
    tmp.set(th);
    for (let i = 1; i + 1 < n; i++) { if (expl[i] && k >= 4 && expl[i - 1] && expl[i + 1]) continue; th[i] = (tmp[i - 1] + 2 * tmp[i] + tmp[i + 1]) / 4; }
  }
  const U = [], R = [];
  for (let i = 0; i < n; i++) { const c = Math.cos(th[i]), s = Math.sin(th[i]); const u = norm([N[i][0] * c + Bv[i][0] * s, N[i][1] * c + Bv[i][1] * s, N[i][2] * c + Bv[i][2] * s]); U.push(u); R.push(norm(cross(T[i], u))); }
  return { T, U, R, roll: th };
}

// 검사: 레일(심장선에서 down 만큼 아래, 옆 side)의 접힘(뒤로 가는 칸)과 1m 당 최대 비틀림(도)
export function checkFrames(raw, F, { down = 1.1, side = 0.62 } = {}) {
  const n = raw.length, P = raw.map((p) => [p.x, p.y, p.z]);
  let folds = 0, maxTw = 0, at = -1;
  const firstFold = [];
  for (const s of [-side, side]) {
    const C = P.map((p, i) => addS(addS(p, F.U[i], -down), F.R[i], s));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, d = sub(C[j], C[i]); if (dot(d, F.T[i]) <= 0.02 * len(sub(P[j], P[i]))) { folds++; if (firstFold.length < 5) firstFold.push(i); } }
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, L = Math.max(0.2, len(sub(P[j], P[i]))), a = Math.acos(Math.max(-1, Math.min(1, dot(F.U[i], F.U[j])))) * 180 / Math.PI / L; if (a > maxTw) { maxTw = a; at = i; } }
  return { folds, firstFold, maxTw, at };
}
