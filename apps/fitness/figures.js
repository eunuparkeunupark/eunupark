// Fitness 운동 그림: 사용자 디자인("No name 8" 흰 인형)을 참고한 관절 인형이 시작 → 끝 두 동작을 하는 SVG.
// 흰 몸 + 진한 외곽선, 먼 쪽 팔다리는 옅은 회색, 굵기가 줄어드는 둥근 팔다리(팔꿈치·무릎), 옆모습 몸통, 신발 모양 발.
// 기구는 실제처럼(덤벨 = 손잡이 + 원판 두 개, 바벨 = 원판), 움직임은 주황 화살표(ARROW 표)로 짚어 준다.
// 자세는 몸통 기울기 L(0 = 서 있음, 90 = 머리가 오른쪽으로 엎드림, -90 = 머리가 왼쪽으로 누움)과
// 팔다리 각도(아래 = 0, 오른쪽 = 90, 위 = 180, 왼쪽 = -90)로 정한다. 값이 [가까운 쪽, 먼 쪽] 이거나 숫자 하나(둘 다).
// window.exerciseSVG(id) → <svg> 문자열. 모르는 id 는 서 있는 그림.
(function () {
  'use strict';
  const RAD = Math.PI / 180;
  const sin = (a) => Math.sin(a * RAD), cos = (a) => Math.cos(a * RAD);
  const D = (t) => [sin(t), cos(t)];
  const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const len = (v) => Math.hypot(v[0], v[1]);
  const two = (v, d) => (v == null ? [d, d] : Array.isArray(v) ? v : [v, v]);
  const n1 = (x) => Math.round(x * 10) / 10;
  const INK = '#1d1d1f', FAR = '#d6d6dc', IRON = '#2b2b30', ACCENT = '#f5921e';
  const DEPTH = [40, -12]; // 먼 쪽 팔다리는 오른쪽 위로 조금 비켜서 뒤에 그린다

  // 축(t) 을 따라 a0..a1, 폭 w0→w1 인 사각형(사다리꼴) 네 꼭짓점
  function quad(P, t, a0, a1, w0, w1 = w0, off = 0) {
    const ax = D(t), px = [cos(t), -sin(t)];
    const p = (a, w) => [P[0] + ax[0] * a + px[0] * (w + off), P[1] + ax[1] * a + px[1] * (w + off)];
    return [p(a0, -w0 / 2), p(a0, w0 / 2), p(a1, w1 / 2), p(a1, -w1 / 2)];
  }
  const poly = (pts, fill = '#fff') => ({ t: 'p', pts, fill });
  const smooth = (pts, fill = '#fff') => ({ t: 'sp', pts, fill });
  const disc = (c, r, fill = IRON) => ({ t: 'c', c, r, fill });
  const box = (x0, y0, x1, y1, rx = 10, fill = '#fff') => ({ t: 'r', x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), rx, fill });
  const line = (a, b, w = 7, col) => ({ t: 'l', a, b, w, col });
  const BAND = '#d9472b';
  const bandLine = (a, b) => line(a, b, 9, BAND);
  const curve = (a, m, b, w = 5) => ({ t: 'q', a, m, b, w });
  const rrect = (c, rot, w, h, rx, extra = '', fill = '#fff') => ({ t: 'rr', c, rot, w, h, rx, extra, fill });
  // a → b 로 굵기가 r0 → r1 로 줄어드는 둥근 막대(팔다리 한 마디)
  function capsule(a, b, r0, r1, fill = '#fff') {
    const v = sub(b, a), l = len(v) || 1, d = [v[0] / l, v[1] / l], nm = [-d[1], d[0]], pts = [], N = 9;
    for (let i = 0; i <= N; i++) { const q = (i / N) * Math.PI; pts.push(add(add(b, nm, r1 * Math.cos(q)), d, r1 * Math.sin(q))); }
    for (let i = 0; i <= N; i++) { const q = (i / N) * Math.PI; pts.push(add(add(a, nm, -r0 * Math.cos(q)), d, -r0 * Math.sin(q))); }
    return poly(pts, fill);
  }
  // 덤벨: 손잡이 + 원판 둘(3/4 방향으로 비켜 보임). big = 무거운 덤벨(파머 캐리)
  function dumbbell(h, big) {
    const off = big ? [62, -16] : [48, -12], pw = big ? 44 : 34, ph = big ? 128 : 92;
    const plate = (c) => box(c[0] - pw / 2, c[1] - ph / 2, c[0] + pw / 2, c[1] + ph / 2, 12, IRON);
    return { pre: [plate(add(h, off)), line(add(h, off), add(h, off, -1), 20)], post: [plate(add(h, off, -1))] };
  }
  // 바벨(옆에서 보면 원판): 원판 + 가운데 축
  const barbellEnd = (c) => [disc(c, 74), disc(c, 15, '#9a9aa2')];

  // ---------- 근육(어디가 쓰이는지) ----------
  // mus = {근육 이름: 1 주동근 | 2 보조근}. 쓰이는 근육은 빨강(주동)·옅은 빨강(보조)으로 칠하고, 안 쓰이는 근육은 가까운 쪽에 옅은 회색 윤곽만.
  const HIT = '#ec5a3c', HIT2 = '#f7b6a2', HIT_F = '#f0a593', HIT2_F = '#f6d6cc', MLINE = '#cfcfd6';
  const muscle = (pts, lv, far) => ({ t: 'm', pts, lv, far });
  // 팔다리 한 마디(a→b, 굵기 r0→r1) 위의 근육 덩이: side 1 = 앞(굽히는 쪽), -1 = 뒤, 0 = 가운데 양쪽. f0..f1 = 마디 길이 비율.
  function lens(a, b, r0, r1, side, f0, f1, inner, outer) {
    const v = sub(b, a), l = len(v) || 1, d = [v[0] / l, v[1] / l], nm = [d[1], -d[0]], N = 9, o = [], i = [];
    for (let j = 0; j <= N; j++) {
      const u = j / N, f = f0 + (f1 - f0) * u, r = r0 + (r1 - r0) * Math.max(0, Math.min(1, f)), bul = Math.pow(Math.sin(Math.PI * u), 0.6), p = add(a, d, l * f);
      if (side) { o.push(add(p, nm, side * r * (inner + (outer - inner) * bul))); if (j && j < N) i.push(add(p, nm, side * r * inner)); }
      else { o.push(add(p, nm, r * outer * bul)); if (j && j < N) i.push(add(p, nm, -r * outer * bul)); }
    }
    return o.concat(i.reverse());
  }
  const levelOf = (mus) => (k) => (mus && mus[k]) || 0;
  // 옆모습 팔·다리 근육(앞 = 몸이 보는 쪽)
  const armMus = (a, M, far) => [
    muscle(lens(a.s, a.e, 36, 29, 1, 0.4, 0.95, 0.04, 0.84), M('biceps'), far),
    muscle(lens(a.s, a.e, 36, 29, -1, 0.34, 0.93, 0.04, 0.84), M('triceps'), far),
    muscle(lens(a.e, a.w, 28, 21, 0, 0.05, 0.66, 0, 0.8), M('forearms'), far),
    muscle(lens(a.s, a.e, 36, 29, 0, -0.18, 0.5, 0, 0.9), M('shoulders'), far),
  ];
  const legMus = (g, M, far) => [
    muscle(lens(g.hp, g.kn, 54, 38, 1, 0.14, 0.93, 0.04, 0.86), M('quads'), far),
    muscle(lens(g.hp, g.kn, 54, 38, -1, 0.2, 0.9, 0.04, 0.84), M('hamstrings'), far),
    muscle(lens(g.kn, g.an, 37, 25, -1, 0.04, 0.58, 0.02, 0.92), M('calves'), far),
  ];

  function build(pose, mus) {
    const L = pose.L || 0;
    const u = [sin(L), -cos(L)], f = [cos(L), sin(L)];
    const H = [0, 0];
    const T = (x, y) => [H[0] + f[0] * x + u[0] * y, H[1] + f[1] * x + u[1] * y];
    const ua = two(pose.ua, 5), fa = two(pose.fa, 5), th = two(pose.th, 4), sh = two(pose.sh, -3), ft = two(pose.ft, 85);
    const hand = two(pose.hand, null);
    const lift = pose.shrug || 0;
    const side = (p, k) => (k ? add(p, DEPTH) : p);

    const S0 = T(-12, 262 + lift), HIP = T(-4, 18);
    const arms = [0, 1].map((k) => {
      const fill = k ? FAR : '#fff';
      // wr: 손목만 따로 꺾는 각도(손목 컬). 없으면 아래팔 방향.
      const wr = two(pose.wr, null), hd = wr[k] == null ? fa[k] : wr[k];
      const s = side(S0, k), e = add(s, D(ua[k]), 150), w = add(e, D(fa[k]), 142), h = add(w, D(hd), 22);
      const pre = [], post = [], hk = hand[k] || '';
      // 손잡이가 앞뒤로 놓인 덤벨(망치 쥐기·한 팔 운동) = 'db', 손잡이가 보는 쪽을 향한 덤벨(손바닥이 위·앞) = 'dbe' 원판 면.
      // 'oh…' = 손등이 위(오버핸드): 주먹 모양 손 + 'ohbb' 바벨 / 'ohdb' 덤벨.
      if (hk === 'db' || hk === 'db2') { const q = dumbbell(h, hk === 'db2'); pre.push(...q.pre); post.push(...q.post); }
      if (hk === 'dbe' || hk === 'ohdb') pre.push(disc(h, 50, IRON));
      if (hk === 'bb' || hk === 'ohbb') pre.push(...barbellEnd(h));
      if (hk === 'bar') post.push(disc(h, 15));
      // 'kb' 케틀벨이 팔 방향으로 매달림, 'kbr' 아래팔 뒤에 얹힘(랙·머리 위)
      if (hk === 'kb') { const b = add(h, D(hd), 66); pre.push(line(h, b, 12), disc(b, 46, IRON)); }
      if (hk === 'kbr') { const b = add(add(h, D(hd), -34), D(hd + 90), 52); pre.push(disc(b, 46, IRON)); }
      const limb = [capsule(s, e, 36, 29, fill), capsule(e, w, 28, 21, fill), hk.startsWith('oh') ? rrect(h, hd + 90, 58, 50, 16, 'fist', fill) : disc(h, 25, fill)];
      return { s, e, w, h, parts: limb, pre, post };
    });
    const legs = [0, 1].map((k) => {
      const fill = k ? FAR : '#fff';
      const hp = side(HIP, k), kn = add(hp, D(th[k]), 178), an = add(kn, D(sh[k]), 236);
      const fd = D(ft[k]), down = [-cos(ft[k]), sin(ft[k])];
      const heel = add(add(an, fd, -26), down, 12), toe = add(add(an, fd, 104), down, 18);
      const shoe = capsule(heel, toe, 30, 22, fill);
      const parts = [capsule(hp, kn, 54, 38, fill), capsule(kn, an, 37, 25, fill), shoe];
      return { hp, kn, an, foot: shoe.pts, parts };
    });
    // 옆모습 몸통: 가슴은 앞으로, 등은 둥글게, 허리는 잘록하게, 엉덩이
    const torso = smooth([T(46, 318), T(84, 262), T(80, 196), T(56, 132), T(62, 60), T(44, -12), T(-30, -30), T(-74, 18), T(-58, 104), T(-64, 190), T(-72, 266), T(-40, 318)]);
    const neck = capsule(T(-2, 300), T(8, 352), 30, 27);
    const hc = T(14, 408);
    const head = rrect(hc, L + (pose.tilt == null ? 6 : pose.tilt), 128, 150, 48, 'head');

    // 몸통 근육(몸통 좌표: x 앞, y 위). 엉덩이는 가까운 허벅지 위에 그린다.
    const M = levelOf(mus);
    const tm = (pts, k) => muscle(pts.map(([x, y]) => T(x, y)), M(k), false);
    const torsoMus = [
      tm([[22, 294], [58, 288], [76, 262], [74, 220], [50, 206], [22, 222], [14, 262]], 'chest'),
      tm([[38, 188], [66, 186], [50, 134], [54, 72], [40, 10], [24, 16], [24, 80], [26, 140]], 'abs'),
      tm([[-10, 178], [20, 174], [18, 120], [20, 44], [-4, 34], [-22, 100]], 'obliques'),
      tm([[-24, 258], [-58, 252], [-58, 190], [-46, 118], [-26, 150], [-18, 222]], 'lats'),
      tm([[-46, 116], [-56, 102], [-52, 52], [-38, 44], [-32, 92]], 'lowerback'),
      tm([[-10, 322], [-36, 312], [-62, 268], [-44, 256], [-18, 282]], 'traps'),
    ];
    const glute = tm([[-34, 64], [-64, 58], [-74, 16], [-44, -24], [-10, -16], [-14, 30]], 'glutes');
    const body = [
      ...legs[1].parts, ...legMus(legs[1], M, true), ...arms[1].pre, ...arms[1].parts, ...armMus(arms[1], M, true), ...arms[1].post,
      neck, torso, ...torsoMus, ...legs[0].parts, ...legMus(legs[0], M, false), glute, head, ...arms[0].pre, ...arms[0].parts, ...armMus(arms[0], M, false), ...arms[0].post,
    ];
    const pts = [];
    const collect = (sh) => {
      if (sh.t === 'p' || sh.t === 'sp') pts.push(...sh.pts);
      else if (sh.t === 'c') pts.push([sh.c[0] - sh.r, sh.c[1] - sh.r], [sh.c[0] + sh.r, sh.c[1] + sh.r]);
      else if (sh.t === 'rr') { const r = Math.hypot(sh.w, sh.h) / 2; pts.push([sh.c[0] - r * 0.8, sh.c[1] - r * 0.8], [sh.c[0] + r * 0.8, sh.c[1] + r * 0.8]); }
      else if (sh.t === 'r') pts.push([sh.x0, sh.y0], [sh.x1, sh.y1]);
      else if (sh.t === 'l') pts.push(sh.a, sh.b);
      else if (sh.t === 'q') pts.push(sh.a, sh.b, [(sh.a[0] + sh.b[0]) / 4 + sh.m[0] / 2, (sh.a[1] + sh.b[1]) / 4 + sh.m[1] / 2]);
    };
    body.forEach(collect);
    // 바닥: 몸에서 가장 낮은 점(발바닥 등). 공중 동작은 air 만큼 더 내린다.
    const footLow = (k) => Math.max(...legs[k].foot.map((p) => p[1]));
    const bodyG = Math.max(...pts.map((p) => p[1]));
    const c = {
      T, H, f, u, L, arms, legs, g: bodyG + (pose.air || 0), bodyG, footLow,
      hand: (k = 0) => arms[k].w, grip: (k = 0) => arms[k].h,
      torsoBack: (y) => T(-70, y), torsoFront: (y) => T(80, y),
    };
    let back = [], front = [];
    if (pose.props) {
      const r = pose.props(c) || {};
      back = r.back || []; front = r.front || [];
      if (r.g != null) c.g = r.g;
    }
    [...back, ...front].forEach(collect);
    const lowY = Math.max(...pts.map((q) => q[1]));
    pts.push([0, c.g]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const keys = { hands: [(arms[0].h[0] + arms[1].h[0]) / 2, (arms[0].h[1] + arms[1].h[1]) / 2], hand: arms[0].h, elbow: arms[0].e, shoulder: S0, hip: HIP, head: hc, foot: legs[0].an, knee: legs[0].kn };
    return { shapes: [...back, ...body, ...front], back, body, front, arms, legs, bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), c.g], keys, T, g: c.g, pg: !!(pose.props && c.g !== bodyG + (pose.air || 0)), air: pose.air || 0, bodyG, lowY };
  }

  // ---------- 앞모습(view:'front') ----------
  // 옆으로 벌리는 동작(사이드 레터럴 레이즈 등)은 앞에서 봐야 보인다. 팔·다리 인덱스 0 = 그림 오른쪽, 1 = 왼쪽.
  // 각도는 몸 바깥쪽 기준: 0 = 아래, 90 = 옆으로 수평, 180 = 위, 음수 = 몸 안쪽(가로질러). L = 몸통 기울기(+ = 그림 오른쪽으로 눕힘).
  // tf/tl: 다리·몸통이 앞뒤로 접혀 짧아 보이는 비율(스쿼트 허벅지, 푸시업 몸통). hand: 'db'(손잡이 옆으로) | 'dbe'(손잡이 앞으로, 원판 면) | 'bb' | 'bar' | 'oh'.
  function buildFront(pose, mus) {
    const L = pose.L || 0;
    const u = [sin(L), -cos(L)], f = [cos(L), sin(L)];
    const T = (x, y) => [f[0] * x + u[0] * y, f[1] * x + u[1] * y];
    const ua = two(pose.ua, 6), fa = two(pose.fa, null), th = two(pose.th, 4), sh = two(pose.sh, null), tf = two(pose.tf, 1), uf = two(pose.uf, 1), ff = two(pose.ff, 1);
    const hand = two(pose.hand, null), lift = pose.shrug || 0, tl = pose.tl == null ? 1 : pose.tl;
    // 바깥 방향 각도 → 화면 방향(몸통 기울기 포함)
    const dirA = (a, k) => { const sx = k ? -1 : 1, t = L + sx * a; return [sin(t), cos(t)]; };
    const pre = [], post = [], back = [];
    const SY = 250 * tl + lift, HY = 0;
    const arms = [0, 1].map((k) => {
      const sx = k ? -1 : 1, s = T(sx * 108, SY), e = add(s, dirA(ua[k], k), 150 * uf[k]), w = add(e, dirA(fa[k] == null ? ua[k] : fa[k], k), 142 * ff[k]);
      const h = add(w, dirA(fa[k] == null ? ua[k] : fa[k], k), 22), parts = [capsule(s, e, 36, 29), capsule(e, w, 28, 21)];
      const hk = hand[k] || '';
      if (hk.startsWith('oh')) parts.push(rrect(h, L, 56, 50, 16, 'fist'));
      else parts.push(disc(h, 25, '#fff'));
      if (hk === 'dbe') { pre.push(disc(h, 50, IRON)); }
      if (hk === 'db') { const o = [36, 0]; const pl = (c) => box(c[0] - 17, c[1] - 46, c[0] + 17, c[1] + 46, 12, IRON); pre.push(line(add(h, o, -1.6), add(h, o, 1.6), 20), pl(add(h, o, 1.6)), pl(add(h, o, -1.6))); }
      if (hk === 'bar') post.push(disc(h, 15));
      if (hk === 'kb') pre.push(line(h, add(h, [0, 60]), 12), disc(add(h, [0, 62]), 44, IRON));
      return { s, e, w, h, parts };
    });
    // 두 손에 걸친 막대: 'bb' 바벨(원판), 'lat' 랫 풀다운 바(끝이 살짝 굽은 손잡이)
    if (hand.includes('bb') || hand.includes('lat')) {
      const a = arms[1].h, b = arms[0].h, v = sub(b, a), l = len(v) || 1, d = [v[0] / l, v[1] / l];
      if (hand.includes('bb')) {
        const A = add(a, d, -150), B = add(b, d, 150), pl = (c) => rrect(c, Math.atan2(d[1], d[0]) / RAD, 40, 150, 10, '', IRON);
        pre.push(line(A, B, 14), pl(add(A, d, 30)), pl(add(B, d, -30)));
      } else {
        const A = add(a, d, -60), B = add(b, d, 60);
        pre.push(line(add(A, [0, 30]), A, 12), line(A, B, 12), line(B, add(B, [0, 30]), 12));
      }
    }
    const legs = [0, 1].map((k) => {
      const sx = k ? -1 : 1, hp = T(sx * 54, HY), kn = add(hp, dirA(th[k], k), 178 * tf[k]), an = add(kn, dirA(sh[k] == null ? th[k] * 0.2 : sh[k], k), 236);
      const foot = capsule(add(an, [sx * 2, 8]), add(an, [sx * (pose.toes == null ? 24 : pose.toes), 30]), 28, 25);
      return { hp, kn, an, foot: foot.pts, parts: pose.noLegs ? [] : [capsule(hp, kn, 54, 38), capsule(kn, an, 37, 25), foot] };
    });
    const tp = [[-36, 302], [36, 302], [92, 288], [128, 262], [114, 196], [88, 120], [82, 70], [94, 20], [76, -26], [0, -32], [-76, -26], [-94, 20], [-82, 70], [-88, 120], [-114, 196], [-128, 262], [-92, 288]];
    let torso = smooth(tp.map(([x, y]) => T(x, y >= 200 ? y * tl + lift * (y - 200) / 100 : y * tl)));
    let neck = capsule(T(0, 280 * tl + lift), T(0, 280 * tl + 60 + lift * 0.6), 30, 27);
    let hc = T(0, 280 * tl + 128 + lift * 0.6);
    // 머리 쪽에서 본 엎드린 몸(푸시업): 어깨에서 바닥 쪽으로 좁아지며 멀어지는 몸 + 어깨 앞의 머리
    if (pose.noLegs) {
      const fy = Math.max(arms[0].h[1], arms[1].h[1]) + 22, sy = T(0, SY)[1];
      torso = smooth([[-120, sy - 30], [120, sy - 30], [128, sy + 6], [40, fy - 6], [-40, fy - 6], [-128, sy + 6]], FAR);
      neck = capsule([0, sy - 40], [0, sy - 10], 30, 27); hc = [0, sy + 22];
    }
    const head = rrect(hc, L + (pose.tilt || 0), 120, 146, 48, 'face');
    // 앞에서 보이는 근육: 가슴·복근·옆구리·광배 옆선·승모, 어깨·이두·삼두(안쪽 줄)·전완, 허벅지 앞·종아리 안쪽. k = 0 그림 오른쪽, 안쪽 = k ? 1 : -1
    const M = levelOf(mus), Y = (y) => (y >= 200 ? y * tl + lift * (y - 200) / 100 : y * tl);
    const fm = (pts, k, mir) => muscle(pts.map(([x, y]) => T(mir ? -x : x, Y(y))), M(k), false);
    const both = (pts, k) => [fm(pts, k), fm(pts, k, true)];
    const torsoMus = pose.noLegs ? [] : [
      ...both([[8, 272], [56, 282], [100, 258], [100, 214], [58, 196], [10, 204]], 'chest'),
      fm([[-30, 186], [30, 186], [34, 110], [26, 30], [0, 18], [-26, 30], [-34, 110]], 'abs'),
      ...both([[50, 178], [84, 160], [84, 80], [72, 34], [44, 48], [42, 120]], 'obliques'),
      ...both([[96, 232], [112, 198], [96, 128], [86, 170]], 'lats'),
      ...both([[30, 294], [70, 288], [96, 282], [60, 272], [30, 280]], 'traps'),
    ];
    const fArm = (a, k) => [
      muscle(lens(a.s, a.e, 36, 29, 0, 0.36, 0.94, 0, 0.56), M('biceps'), false),
      muscle(lens(a.s, a.e, 36, 29, k ? 1 : -1, 0.34, 0.92, 0.5, 0.9), M('triceps'), false),
      muscle(lens(a.e, a.w, 28, 21, 0, 0.05, 0.64, 0, 0.78), M('forearms'), false),
      muscle(lens(a.s, a.e, 36, 29, 0, -0.18, 0.46, 0, 0.92), M('shoulders'), false),
    ];
    const fLeg = (g, k) => (pose.noLegs ? [] : [
      muscle(lens(g.hp, g.kn, 54, 38, 0, 0.1, 0.92, 0, 0.66), M('quads'), false),
      muscle(lens(g.kn, g.an, 37, 25, k ? 1 : -1, 0.05, 0.55, 0.45, 0.92), M('calves'), false),
    ]);
    const body = [...legs[1].parts, ...fLeg(legs[1], 1), ...legs[0].parts, ...fLeg(legs[0], 0), neck, torso, ...torsoMus, head, ...pre, ...arms[1].parts, ...fArm(arms[1], 1), ...arms[0].parts, ...fArm(arms[0], 0), ...post];
    if (pose.noLegs) { body.splice(body.indexOf(head), 1); body.push(head); }
    const pts = [];
    const collect = (sh) => {
      if (sh.t === 'p' || sh.t === 'sp') pts.push(...sh.pts);
      else if (sh.t === 'c') pts.push([sh.c[0] - sh.r, sh.c[1] - sh.r], [sh.c[0] + sh.r, sh.c[1] + sh.r]);
      else if (sh.t === 'rr') { const r = Math.hypot(sh.w, sh.h) / 2; pts.push([sh.c[0] - r * 0.8, sh.c[1] - r * 0.8], [sh.c[0] + r * 0.8, sh.c[1] + r * 0.8]); }
      else if (sh.t === 'r') pts.push([sh.x0, sh.y0], [sh.x1, sh.y1]);
      else if (sh.t === 'l') pts.push(sh.a, sh.b);
      else if (sh.t === 'q') pts.push(sh.a, sh.b, [(sh.a[0] + sh.b[0]) / 4 + sh.m[0] / 2, (sh.a[1] + sh.b[1]) / 4 + sh.m[1] / 2]);
    };
    body.forEach(collect);
    const bodyG = Math.max(...pts.map((p) => p[1]));
    const c = { T, H: [0, 0], L, arms, legs, g: bodyG + (pose.air || 0), bodyG, footLow: (k) => Math.max(...legs[k].foot.map((p) => p[1])), hand: (k = 0) => arms[k].w, grip: (k = 0) => arms[k].h };
    let bk = [], fr = [];
    if (pose.props) { const r = pose.props(c) || {}; bk = r.back || []; fr = r.front || []; if (r.g != null) c.g = r.g; }
    [...bk, ...fr].forEach(collect);
    const lowY = Math.max(...pts.map((q) => q[1]));
    pts.push([0, c.g]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const keys = { hands: [(arms[0].h[0] + arms[1].h[0]) / 2, (arms[0].h[1] + arms[1].h[1]) / 2], hand: arms[0].h, elbow: arms[0].e, shoulder: arms[0].s, hip: T(0, 0), head: hc, foot: legs[0].an, knee: legs[0].kn };
    return { shapes: [...back, ...bk, ...body, ...fr], back: bk, body, front: fr, arms, legs, bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), c.g], keys, T, g: c.g, pg: !!(pose.props && c.g !== bodyG + (pose.air || 0)), air: pose.air || 0, bodyG, lowY };
  }

  // 닫힌 부드러운 곡선(Catmull-Rom → 베지어)
  function smoothD(p) {
    const n = p.length, P = (i) => p[(i + n) % n];
    let d = `M${n1(p[0][0])} ${n1(p[0][1])}`;
    for (let i = 0; i < n; i++) {
      const a = P(i - 1), b = P(i), c = P(i + 1), e = P(i + 2);
      d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
    }
    return d + 'Z';
  }
  function emit(sh) {
    if (sh.t === 'm') {
      if (!sh.lv && sh.far) return '';
      const fill = sh.lv === 1 ? (sh.far ? HIT_F : HIT) : sh.lv === 2 ? (sh.far ? HIT2_F : HIT2) : 'none';
      return `<path d="${smoothD(sh.pts)}" fill="${fill}" stroke="${sh.lv ? 'none' : MLINE}" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
    }
    if (sh.t === 'p') return `<path d="M${sh.pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L')}Z" fill="${sh.fill}"/>`;
    if (sh.t === 'sp') return `<path d="${smoothD(sh.pts)}" fill="${sh.fill}"/>`;
    if (sh.t === 'c') return `<circle cx="${n1(sh.c[0])}" cy="${n1(sh.c[1])}" r="${sh.r}" fill="${sh.fill}"/>`;
    if (sh.t === 'r') return `<rect x="${n1(sh.x0)}" y="${n1(sh.y0)}" width="${n1(sh.x1 - sh.x0)}" height="${n1(sh.y1 - sh.y0)}" rx="${sh.rx}" fill="${sh.fill}"/>`;
    if (sh.t === 'l') return `<path d="M${n1(sh.a[0])} ${n1(sh.a[1])}L${n1(sh.b[0])} ${n1(sh.b[1])}" fill="none" stroke="${sh.col || IRON}" stroke-width="${sh.w}" stroke-linecap="round"/>`;
    if (sh.t === 'q') return `<path d="M${n1(sh.a[0])} ${n1(sh.a[1])}Q${n1(sh.m[0])} ${n1(sh.m[1])} ${n1(sh.b[0])} ${n1(sh.b[1])}" fill="none" stroke="${IRON}" stroke-width="${sh.w}" stroke-linecap="round"/>`;
    if (sh.t === 'rr') {
      const g = `<g transform="translate(${n1(sh.c[0])} ${n1(sh.c[1])}) rotate(${n1(sh.rot)})">`;
      const r = `<rect x="${-sh.w / 2}" y="${-sh.h / 2}" width="${sh.w}" height="${sh.h}" rx="${sh.rx}" fill="${sh.fill}"/>`;
      const eyes = sh.extra === 'head' ? `<circle cx="6" cy="-12" r="11" fill="${INK}" stroke="none"/><circle cx="42" cy="-12" r="11" fill="${INK}" stroke="none"/>`
        : sh.extra === 'face' ? `<circle cx="-22" cy="-10" r="11" fill="${INK}" stroke="none"/><circle cx="22" cy="-10" r="11" fill="${INK}" stroke="none"/>`
        : sh.extra === 'fist' ? `<path d="M-14 -25V-6M0 -25V-4M14 -25V-6" fill="none"/>` : '';
      return g + r + eyes + '</g>';
    }
    return '';
  }

  // ---------- 소품 ----------
  const legsTo = (x0, x1, y, g, w = 30) => [box(x0 + 14, y, x0 + 14 + w, g, 4), box(x1 - 14 - w, y, x1 - 14, g, 4)];
  const bench = (x0, x1, top, g, th = 48) => [...legsTo(x0, x1, top + th - 4, g), box(x0, top, x1, top + th, 10)];
  // 몸통 뒤(등) 쪽 패드: 몸통 축 y0..y1 구간, 두께 46, 가운데에서 바닥까지 기둥
  function backPad(c, y0, y1, g) {
    const p = [c.T(-74, y0), c.T(-74, y1), c.T(-124, y1), c.T(-124, y0)];
    const mid = [(p[2][0] + p[3][0]) / 2, (p[2][1] + p[3][1]) / 2];
    const low = Math.max(p[2][1], p[3][1]);
    return [box(mid[0] - 16, Math.min(mid[1], low) , mid[0] + 16, g, 4), poly(p)];
  }
  function chestPad(c, y0, y1, g) {
    const p = [c.T(84, y0), c.T(84, y1), c.T(134, y1), c.T(134, y0)];
    const lowP = p[2][1] > p[3][1] ? p[2] : p[3];
    return [box(lowP[0] - 16, lowP[1] - 10, lowP[0] + 16, g, 4), poly(p)];
  }
  // 등받이 의자: 엉덩이 밑 좌석 + 등 뒤 등받이 + 기둥
  function seatBack(c) {
    const y = c.bodyG - 236 - 40, x = c.H[0];
    const seat = box(x - 150, y + 6, x + 110, y + 50, 12);
    const p = [c.T(-74, 10), c.T(-74, 330), c.T(-124, 330), c.T(-124, 10)];
    return { back: [box(x - 30, y + 40, x + 6, c.g, 4), box(x - 170, c.g - 20, x + 130, c.g, 6), poly(p), seat] };
  }
  const seatUnder = (c, g) => { const y = Math.max(c.T(-70, 0)[1], c.T(70, 0)[1]); return [box(c.H[0] - 150, y, c.H[0] + 120, g, 10)]; };
  function pullbar(c) {
    const b = c.hand(0), g = b[1] + 1180;
    return { g, back: [box(b[0] - 300, b[1] - 34, b[0] + 40, b[1] - 4, 6), box(b[0] - 300, b[1] - 34, b[0] - 268, g, 4)], front: [disc(b, 17, IRON)] };
  }
  function dipbar(c) {
    const b = c.hand(0), g = b[1] + 640;
    return { g, back: [box(b[0] - 18, b[1], b[0] + 18, g, 4)], front: [disc(b, 18, IRON)] };
  }
  // 푸시업 바: 손 밑 손잡이 + 바닥까지 받침
  function pushBars(c) {
    const h = c.grip(0), g = c.g, out = [];
    for (const k of [1, 0]) {
      const q = c.grip(k);
      out.push(poly([[q[0] - 22, q[1] + 10], [q[0] + 22, q[1] + 10], [q[0] + 64, g], [q[0] - 64, g]]), disc(q, 17));
    }
    return { back: out, g: Math.max(g, h[1] + 20) };
  }
  // 등받이 없는 의자(앉은 자세)
  function stool(c) { const y = c.bodyG - 236 - 40, x = c.H[0]; return { back: [box(x - 30, y + 40, x + 6, c.g, 4), box(x - 150, y + 6, x + 110, y + 50, 12)] }; }
  // 프리처 패드: 팔꿈치 밑 경사 패드 + 기둥
  function preacher(c) { const e = c.arms[0].e; return { back: [box(e[0] - 40, e[1] + 40, e[0] - 10, c.g, 4), poly([[e[0] - 150, e[1] - 70], [e[0] + 40, e[1] + 36], [e[0] + 40, e[1] + 76], [e[0] - 150, e[1] - 30]])] }; }
  const cable = (c, to, k = 0) => ({ back: [line(c.hand(k), to), disc(to, 22, IRON), box(to[0] - 20, to[1] - 40, to[0] + 20, c.g, 4)] });

  // ---------- 자세 ----------
  const ST = { L: 0, ua: 5, fa: 5, th: 4, sh: -3, ft: 85 };
  const S = (o) => Object.assign({}, ST, o);
  const SEAT = { th: 88, sh: 0, ft: 85 };
  const LIE = { L: -90, th: 90, sh: 0, ft: 85 };
  const benchUnderBack = (c) => ({ back: backPad(c, -40, 330, c.g) });
  const curl = (hand) => ({ a: S({ ua: 5, fa: 51, hand }), b: S({ ua: 5, fa: 123, hand }) });
  const hang = { L: 0, ua: 178, fa: 178, th: 8, sh: -25, ft: 60 };
  const pushA = { L: 70, ua: 0, fa: 0, th: -70, sh: -70, ft: 10 };
  const pushB = { L: 80, ua: -50, fa: 8, th: -80, sh: -80, ft: 0 };
  const squatB = { th: 95, sh: -26, ft: 85 };
  const splitA = { th: [14, -22], sh: [-4, -16], ft: [85, 10] };
  const splitB = { th: [86, -2], sh: [-8, -86], ft: [85, 0] };
  const boxAt = (c, dx, h, under) => {
    const x = c.legs[0].an[0] + dx;
    return under ? { g: c.bodyG + h, back: [box(x - 170, c.bodyG, x + 170, c.bodyG + h, 12)] } : { back: [box(x, c.g - h, x + 340, c.g, 12)] };
  };

  // 앞모습 자세와 소품(엉덩이 가운데 = [0,0], 화면 아래가 +y)
  const F = (o) => Object.assign({ view: 'front' }, o);
  const FSEAT = { th: 16, tf: 0.32, sh: 2, toes: 10 };
  // 앞에서 본 의자: 엉덩이 밑 좌석 + 몸 뒤 등받이(있으면) + 기둥
  const fseat = (backrest) => (c) => ({ back: [box(-26, 60, 26, c.g, 4), box(-200, c.g - 20, 200, c.g, 6), ...(backrest ? [box(-118, c.T(0, 330)[1], 118, 40, 14)] : []), box(-170, 14, 170, 62, 12)] });
  // 양옆 케이블 기둥(높이 top 은 엉덩이 기준 위로)
  const tower = (c, x, top) => [box(x - 20, -top, x + 20, c.g, 4), disc([x, -top], 22, IRON)];
  const fcable = (c, k, to) => line(c.grip(k), to, 6);
  // 두 손으로 세워 든 덤벨 하나(스모 스쿼트)
  const vdb = (c) => { const h = [(c.grip(0)[0] + c.grip(1)[0]) / 2, (c.grip(0)[1] + c.grip(1)[1]) / 2 + 20]; return [line([h[0], h[1] - 70], [h[0], h[1] + 70], 20), box(h[0] - 50, h[1] - 96, h[0] + 50, h[1] - 62, 12, IRON), box(h[0] - 50, h[1] + 62, h[0] + 50, h[1] + 96, 12, IRON)]; };
  // 45° 백 익스텐션 의자: 허벅지 앞 패드 + 발목 받침 + 받침대
  function hyper(c) {
    const hp = c.legs[0].hp, an = c.legs[0].an, g = c.bodyG + 40;
    return { g, back: [box(hp[0] + 30, hp[1] + 60, hp[0] + 66, g, 4), box(an[0] - 10, an[1], an[0] + 26, g, 4), box(an[0] - 160, g - 24, hp[0] + 200, g, 6), poly(quad(hp, -45, 10, 190, 46, 46, 62)), disc(add(an, [44, -10]), 26, IRON)] };
  }
  // 노르딕 컬: 무릎 밑 매트 + 발목을 누르는 받침
  function nordicPad(c) { const kn = c.legs[0].kn, an = c.legs[0].an; return { back: [box(an[0] - 40, c.g - 26, kn[0] + 80, c.g, 8)], front: [disc(add(an, [10, -54]), 30, IRON), box(an[0] - 4, an[1] - 54, an[0] + 20, c.g, 4)] }; }
  // ---------- 새 소품(밴드·링·머신) ----------
  // 네 발 자세(엎드려 무릎·손을 바닥에)
  const QUAD = { L: 65, ua: 0, fa: 0, th: 0, sh: -90, ft: 0 };
  // 두 손 사이 밴드(앞모습)
  const band2 = (c) => ({ front: [bandLine(c.grip(0), c.grip(1))] });
  // 발 밑에서 두 손으로 이어진 밴드(앞모습)
  const bandFeet = (c) => ({ back: [bandLine(c.grip(0), c.legs[0].an), bandLine(c.grip(1), c.legs[1].an)] });
  // 앞꿈치에 건 밴드(앉아서 당기기)
  const bandToe = (c) => ({ front: [bandLine(c.grip(0), c.legs[0].foot[12] || c.legs[0].an)] });
  // 발 밑에서 손으로(서서 컬)
  const bandUnder = (c) => ({ back: [bandLine(c.grip(0), [c.legs[0].an[0] + 30, c.g - 10])] });
  // 기둥에 묶은 밴드
  const post = (c, to) => ({ back: [box(to[0] - 18, to[1] - 40, to[0] + 18, c.g, 4), disc(to, 16, IRON), bandLine(c.grip(0), to)] });
  // 천장에서 내려온 링(손 위로 끈)
  const rings = (c) => { const h = c.grip(0), top = h[1] - 760; return { back: [line(h, [h[0], top], 6)], front: [{ t: 'c', c: h, r: 30, fill: 'none' }] }; };
  // 링을 붙잡고 몸을 띄움: 바닥은 손에서 drop 아래
  const ringsG = (drop) => (c) => { const r = rings(c); r.g = Math.max(c.g, c.grip(0)[1] + drop); return r; };
  // 링 푸시업: 발은 바닥, 손은 바닥 위 링
  const ringsFeet = (c) => Object.assign(rings(c), { g: c.footLow(0) });
  // TRX 끈: 손에서 앞 위 고정점까지
  const strap = (c, to) => ({ back: [line(c.grip(0), to, 8), disc(to, 18, IRON)] });
  // 손잡이 레버 + 회전축 (back 은 받침 소품)
  const lever = (c, base, pivot) => ({ back: [...base.back, line(c.grip(0), pivot, 16), disc(pivot, 26, IRON)] });
  // 앞에서 본 펙덱: 의자 + 아래팔 패드
  const deck = (c) => {
    const pads = [0, 1].map((k) => { const e = c.arms[k].e, w = c.arms[k].w; return poly(quad(e, Math.atan2(w[0] - e[0], w[1] - e[1]) / RAD, 10, 130, 62, 62, (k ? -1 : 1) * 4), '#fff'); });
    return { back: fseat(true)(c).back.concat([box(-260, -640, 260, -600, 10)]), front: pads };
  };
  // 앞에서 본 숄더 프레스 머신: 의자 + 손잡이에서 위로 레일
  const mpress = (c) => ({ back: fseat(true)(c).back.concat([0, 1].map((k) => line(c.grip(k), [c.grip(k)[0], -860], 12)), [box(-320, -880, 320, -840, 10)]) });
  // 머신 로우: 의자 + 가슴 패드 + 손잡이 레버
  const mrowP = (c) => { const st = stool(c).back; return { back: st.concat(chestPad(c, 120, 300, c.g), [line(c.grip(0), [c.grip(0)[0] + 160, c.g - 40], 16), disc([c.grip(0)[0] + 160, c.g - 40], 24, IRON)]) }; };
  // 어시스트 풀업: 철봉 + 무릎 받침
  const assistP = (c) => { const r = pullbar(c), kn = c.legs[0].kn; r.back.push(box(kn[0] - 70, kn[1] + 34, kn[0] + 90, kn[1] + 74, 12), box(kn[0] - 10, kn[1] + 70, kn[0] + 20, r.g, 4)); return r; };
  // 정강이 패드 + 무릎 축 레버(side 1 = 정강이 앞, -1 = 뒤). 앉은 자세는 등받이 의자도
  const shinPad = (c, side) => {
    const kn = c.legs[0].kn, an = c.legs[0].an, d = sub(an, kn), l = len(d) || 1, u = [d[0] / l, d[1] / l], nrm = [u[1] * side, -u[0] * side];
    const pad = add(add(kn, u, l * 0.86), nrm, -46);
    const out = [line(kn, pad, 14), disc(pad, 32, IRON)];
    if (Math.abs(c.L) >= 45) return { back: out };
    // 앉은 머신: 다리를 펴도 의자·바닥이 엉덩이 기준으로 그대로
    const hp = c.legs[0].hp, y = hp[1] + 44, g = y + 300, x = c.H[0];
    const bk = [c.T(-74, 10), c.T(-74, 330), c.T(-124, 330), c.T(-124, 10)];
    return { g, back: [box(x - 30, y + 40, x + 6, g, 4), box(x - 170, g - 20, x + 130, g, 6), poly(bk), box(x - 150, y, x + 110, y + 44, 12)].concat(out) };
  };
  // 핵 스쿼트: 몸을 따라 기울어진 등 패드 + 발판 + 레일
  const hackP = (c) => {
    const an = c.legs[0].an, low = c.footLow(0);
    return { back: [...backPad(c, -40, 340, c.g), line(c.T(-150, -200), c.T(-150, 520), 14), poly([[an[0] - 120, low], [an[0] + 220, low - 60], [an[0] + 230, low - 20], [an[0] - 120, low + 40]])], g: Math.max(c.g, low + 40) };
  };
  // 스미스 머신: 바 + 세로 레일(lying 이면 바닥 대신 몸 위로)
  const smithBar = (c, at, lying) => ({ back: [line([at[0], Math.min(at[1] - 260, c.H[1] - 700)], [at[0], c.g], 10), ...(lying ? [disc(at, 70), disc(at, 15, '#9a9aa2')] : barbellEnd(at))] });
  // 앞에서 본 힙 어브덕션: 의자 + 무릎 바깥 패드
  const abductP = (c) => ({ back: fseat(true)(c).back, front: [0, 1].map((k) => { const kn = c.legs[k].kn, sx = k ? -1 : 1; return box(kn[0] + sx * 30, kn[1] - 70, kn[0] + sx * 80, kn[1] + 70, 14, IRON); }) });
  // 카프 레이즈 머신: 어깨 패드 + 기둥 + 앞꿈치 받침
  const calfP = (c) => { const sp = c.T(0, 292), toe = c.legs[0].foot[12] || c.legs[0].an, low = c.footLow(0); return { back: [box(sp[0] - 260, sp[1] - 70, sp[0] - 220, c.g + 50, 4), box(sp[0] - 240, sp[1] - 70, sp[0] + 60, sp[1] - 26, 12)], front: [box(toe[0] - 160, low, toe[0] + 40, low + 50, 8)], g: low + 50 }; };
  // 발목 스트랩 케이블(앞쪽 아래 도르래)
  const ankleCable = (c) => { const an = c.legs[0].an; return { back: [line(an, [an[0] + 520, c.g - 60]), disc([an[0] + 520, c.g - 60], 22, IRON), box(an[0] + 500, c.g - 1100, an[0] + 540, c.g, 4)] }; };
  // 랜드마인: 손에서 앞 바닥의 축까지 비스듬한 바 + 손 뒤 원판
  const landmine = (c) => { const h = c.grip(0), p = [h[0] + 880, c.g - 20], v = sub(h, p), l = len(v) || 1; return { back: [line(p, add(h, v, 120 / l), 14), disc(p, 22, IRON)], front: [disc(add(h, v, 90 / l), 60), disc(add(h, v, 90 / l), 14, '#9a9aa2')] }; };
  // 복근 롤러: 손 밑 바퀴
  const wheel = (c) => { const h = c.grip(0), w = add(h, [0, 34]); return { back: [disc(w, 52, IRON), disc(w, 16, '#9a9aa2')], g: Math.max(c.g, w[1] + 52) }; };
  // 줄넘기: dir 1 = 발밑, -1 = 머리 위
  const rope = (c, dir) => { const a = c.grip(0), b = c.grip(1), x = (a[0] + b[0]) / 2 + 40, y = dir > 0 ? c.g + 90 : c.T(14, 408)[1] - 330; return { back: [curve(a, [x, y], b)] }; };
  const POSES = {
    pull_up: { a: { ...hang, props: pullbar }, b: { ...hang, L: 4, ua: -14, fa: 172, th: 28, props: pullbar } },
    chin_up: { a: { ...hang, props: pullbar }, b: { ...hang, L: 2, ua: -6, fa: 174, th: 20, props: pullbar } },
    inverted_row: {
      a: { L: -70, ua: 180, fa: 180, th: 70, sh: 70, ft: 165, props: (c) => { const b = c.hand(0); return { back: [box(b[0] - 18, b[1], b[0] + 18, c.g, 4)], front: [disc(b, 17)] }; } },
      b: { L: -58, ua: -12, fa: 176, th: 58, sh: 58, ft: 160, props: (c) => { const b = c.hand(0); return { back: [box(b[0] - 18, b[1], b[0] + 18, c.g, 4)], front: [disc(b, 17)] }; } },
    },
    db_row: {
      a: { L: 72, ua: 0, fa: 0, th: [-6, 12], sh: [-4, 2], hand: ['db', null], props: (c) => { const h = c.hand(1); return { back: bench(h[0] - 140, h[0] + 220, h[1], c.g) }; } },
      b: { L: 72, ua: [-150, 0], fa: 0, th: [-6, 12], sh: [-4, 2], hand: ['db', null], props: (c) => { const h = c.hand(1); return { back: bench(h[0] - 140, h[0] + 220, h[1], c.g) }; } },
    },
    bb_row: { a: { L: 55, ua: 0, fa: 0, th: 16, sh: -8, hand: 'bb' }, b: { L: 55, ua: -42, fa: 4, th: 16, sh: -8, hand: 'bb' } },
    lat_pulldown: {
      a: F({ ua: 150, fa: 160, ...FSEAT, hand: 'lat', props: (c) => ({ back: [...fseat(false)(c).back, line([0, c.grip(0)[1]], [0, -900], 6), disc([0, -900], 24, IRON), box(-140, -24, 140, 4, 10)] }) }),
      b: F({ ua: 62, fa: 176, ...FSEAT, hand: 'lat', props: (c) => ({ back: [...fseat(false)(c).back, line([0, c.grip(0)[1]], [0, -900], 6), disc([0, -900], 24, IRON), box(-140, -24, 140, 4, 10)] }) }),
    },
    face_pull: {
      a: S({ ua: 88, fa: 90, th: [16, -10], sh: [-2, -8], hand: ['bar', null], props: (c) => cable(c, [c.H[0] + 760, c.H[1] - 300]) }),
      b: S({ L: -4, ua: -96, fa: 158, th: [16, -10], sh: [-2, -8], hand: ['bar', null], props: (c) => cable(c, [c.H[0] + 760, c.H[1] - 300]) }),
    },
    rear_fly: {
      a: { L: 50, ua: 0, fa: 0, th: 12, sh: 0, hand: 'db', props: (c) => ({ back: chestPad(c, 20, 300, c.g) }) },
      b: { L: 50, ua: -82, fa: -88, th: 12, sh: 0, hand: 'db', props: (c) => ({ back: chestPad(c, 20, 300, c.g) }) },
    },
    push_up: { a: pushA, b: pushB },
    diamond_push_up: { a: { ...pushA, ua: 4, fa: 4 }, b: { ...pushB, ua: -55, fa: 55 } },
    deep_push_up: { a: { L: 64, ua: 0, fa: 0, th: -64, sh: -64, ft: 16, props: pushBars }, b: { L: 72, ua: -55, fa: 6, th: -72, sh: -72, ft: 8, props: pushBars } },
    decline_push_up: {
      pin: ['leg0', 'leg1'],
      a: { L: 104, ua: -2, fa: -2, th: -104, sh: -104, ft: -20, props: (c) => { const y = c.footLow(0); const x = c.legs[0].an[0]; return { back: [box(x - 150, y, x + 110, c.g, 12)] }; } },
      b: { L: 108, ua: -70, fa: 45, th: -108, sh: -108, ft: -20, props: (c) => { const y = c.footLow(0); const x = c.legs[0].an[0]; return { back: [box(x - 150, y, x + 110, c.g, 12)] }; } },
    },
    bench_press: { a: { ...LIE, ua: 180, fa: 180, hand: 'bb', props: benchUnderBack }, b: { ...LIE, ua: 45, fa: 180, hand: 'bb', props: benchUnderBack } },
    incline_db_press: {
      a: { L: -55, ua: 172, fa: 174, th: 82, sh: 0, ft: 85, hand: 'db', props: (c) => ({ back: backPad(c, -30, 320, c.g) }) },
      b: { L: -55, ua: 96, fa: 170, th: 82, sh: 0, ft: 85, hand: 'db', props: (c) => ({ back: backPad(c, -30, 320, c.g) }) },
    },
    db_bench: { a: { ...LIE, ua: 180, fa: 180, hand: 'db', props: benchUnderBack }, b: { ...LIE, ua: 45, fa: 180, hand: 'db', props: benchUnderBack } },
    db_fly: { a: { ...LIE, ua: 180, fa: 178, hand: 'db', props: benchUnderBack }, b: { ...LIE, ua: [70, -70], fa: [82, -82], hand: 'db', props: benchUnderBack } },
    cable_cross: {
      a: F({ ua: 124, fa: 112, th: 8, hand: 'bar', props: (c) => ({ back: [...tower(c, 470, 640), ...tower(c, -470, 640), fcable(c, 0, [470, -640]), fcable(c, 1, [-470, -640])] }) }),
      b: F({ ua: 14, fa: -34, th: 8, hand: 'bar', props: (c) => ({ back: [...tower(c, 470, 640), ...tower(c, -470, 640), fcable(c, 0, [470, -640]), fcable(c, 1, [-470, -640])] }) }),
    },
    dips: { a: { L: 10, ua: 0, fa: 0, th: 16, sh: -70, ft: 20, props: dipbar }, b: { L: 26, ua: -64, fa: 6, th: 16, sh: -70, ft: 20, props: dipbar } },
    db_shoulder_press: { a: F({ ua: 92, fa: 178, ...FSEAT, hand: 'db', props: fseat(true) }), b: F({ ua: 160, fa: 172, ...FSEAT, hand: 'db', props: fseat(true) }) },
    ohp: { a: S({ L: -3, ua: 34, fa: 172, hand: 'bb' }), b: S({ L: -3, ua: 178, fa: 178, hand: 'bb' }) },
    lateral_raise: { a: F({ ua: 8, hand: 'dbe' }), b: F({ ua: 88, hand: 'dbe' }) },
    db_curl: curl('dbe'),
    hammer_curl: curl('db'),
    bb_curl: curl('bb'),
    oh_tri_ext: { a: S({ ua: 172, fa: -16, hand: ['db', null] }), b: S({ ua: 172, fa: 178, hand: ['db', null] }) },
    skull_crusher: { a: { ...LIE, ua: -165, fa: -100, hand: 'bb', props: benchUnderBack }, b: { ...LIE, ua: -165, fa: -172, hand: 'bb', props: benchUnderBack } },
    tri_pushdown: {
      a: S({ L: 8, ua: 8, fa: 132, hand: ['bar', null], props: (c) => cable(c, [c.H[0] + 260, c.H[1] - 1000]) }),
      b: S({ L: 8, ua: 8, fa: 12, hand: ['bar', null], props: (c) => cable(c, [c.H[0] + 260, c.H[1] - 1000]) }),
    },
    goblet_squat: { a: S({ ua: 24, fa: 166, hand: ['db', null] }), b: { L: 30, ua: 44, fa: 168, ...squatB, hand: ['db', null] } },
    back_squat: {
      a: S({ ua: -40, fa: 160, props: (c) => ({ front: barbellEnd(c.T(-50, 286)) }) }),
      b: { L: 40, ua: -40, fa: 160, ...squatB, props: (c) => ({ front: barbellEnd(c.T(-50, 286)) }) },
    },
    bulgarian_split: {
      pin: ['leg1'],
      a: { L: 4, ua: 0, fa: 0, th: [10, -24], sh: [-4, -108], ft: [85, -100], hand: 'db', props: (c) => { const a = c.legs[1].an; return { back: bench(a[0] - 260, a[0] + 40, c.footLow(1) - 6, c.g) }; } },
      b: { L: 8, ua: 0, fa: 0, th: [84, -6], sh: [-10, -96], ft: [85, -100], hand: 'db', props: (c) => { const a = c.legs[1].an; return { back: bench(a[0] - 260, a[0] + 40, c.footLow(1) - 6, c.g) }; } },
    },
    split_squat_bw: { a: S({ ...splitA }), b: S({ ...splitB, L: 4 }) },
    walking_lunge: { a: S({ ...splitA, hand: 'db' }), b: S({ ...splitB, L: 4, hand: 'db' }) },
    rdl: { a: S({ ua: 0, fa: 0, hand: 'bb' }), b: { L: 70, ua: 0, fa: 0, th: -10, sh: 6, ft: 85, hand: 'bb' } },
    db_rdl: { a: S({ ua: 0, fa: 0, hand: ['db', null] }), b: { L: 80, ua: 0, fa: 0, th: [-4, -96], sh: [4, -96], ft: [85, -6], hand: ['db', null] } },
    deadlift: { a: { L: 50, ua: 0, fa: 0, th: 70, sh: -20, ft: 85, hand: 'bb' }, b: S({ ua: 0, fa: 0, hand: 'bb' }) },
    hip_thrust: {
      a: { L: -55, ua: 70, fa: 80, th: 128, sh: 10, ft: 85, props: (c) => { const p = c.torsoBack(250); return { back: bench(p[0] - 200, p[0] + 40, p[1], c.g), front: barbellEnd(c.T(130, 50)) }; } },
      b: { L: -90, ua: 80, fa: 84, th: 96, sh: 0, ft: 85, props: (c) => { const p = c.torsoBack(250); return { back: bench(p[0] - 200, p[0] + 40, p[1], c.g), front: barbellEnd(c.T(130, 50)) }; } },
    },
    glute_bridge: { a: { L: -92, ua: 90, fa: 90, th: 132, sh: 22, ft: 85 }, b: { L: -112, ua: 88, fa: 90, th: 102, sh: 2, ft: 85 } },
    leg_press: {
      a: { L: -52, ua: 70, fa: 80, th: 166, sh: 76, ft: -142, props: (c) => ({ back: [...backPad(c, -20, 320, c.g), poly(quad(add(c.legs[0].an, D(128), 40), 128, 0, 42, 340))] }) },
      b: { L: -52, ua: 70, fa: 80, th: 128, sh: 128, ft: -142, props: (c) => ({ back: [...backPad(c, -20, 320, c.g), poly(quad(add(c.legs[0].an, D(128), 40), 128, 0, 42, 340))] }) },
    },
    calf_raise: { a: S({ ft: 88 }), b: S({ ft: 32 }) },
    box_jump: {
      align: 1,
      a: { L: 36, ua: -36, fa: -42, th: 64, sh: -24, ft: 85, props: (c) => boxAt(c, 240, 330) },
      b: { L: 20, ua: 70, fa: 82, th: 70, sh: -18, ft: 85, props: (c) => boxAt(c, 0, 330, true) },
    },
    depth_jump: {
      align: 1,
      a: S({ props: (c) => boxAt(c, 0, 330, true) }),
      b: { L: 30, ua: 40, fa: 60, ...squatB, th: 80, props: (c) => ({ back: [box(c.H[0] - 760, c.g - 330, c.H[0] - 420, c.g, 12)] }) },
    },
    broad_jump: { a: { L: 40, ua: -40, fa: -46, th: 70, sh: -24, ft: 85 }, b: { L: 24, ua: 150, fa: 156, th: 70, sh: 30, ft: 60, air: 200 } },
    jump_squat: { a: { L: 30, ua: 30, fa: 40, ...squatB }, b: S({ ua: -5, fa: -5, th: -2, sh: -2, ft: 22, air: 200 }) },
    pogo_hops: { a: S({ ft: 40 }), b: S({ ft: 22, air: 130 }) },
    plank: { a: { L: 80, ua: 0, fa: 90, th: -80, sh: -80, ft: 0 }, b: null },
    hanging_leg_raise: { a: { ...hang, th: 0, sh: 0, ft: 70, props: pullbar }, b: { ...hang, L: -6, th: 96, sh: 96, ft: 170, props: pullbar } },
    russian_twist: { a: { L: -40, ua: 70, fa: 48, th: 126, sh: 80, ft: 120, hand: ['db', null] }, b: { L: -40, ua: 112, fa: 132, th: 126, sh: 80, ft: 120, hand: ['db', null] } },
    farmer_carry: {
      a: { L: -2, ua: [-4, 4], fa: [-2, 6], th: [24, -16], sh: [2, -32], ft: [85, 55], hand: 'db2' },
      b: { L: -2, ua: [4, -4], fa: [6, -2], th: [-16, 24], sh: [-32, 2], ft: [55, 85], hand: 'db2' },
    },
    shrug: { a: F({ ua: 5, hand: 'dbe' }), b: F({ ua: 5, hand: 'dbe', shrug: 40 }) },
    // 엎드려 팔을 Y 로 뻗고 들어 올림(아래 승모·뒤 어깨)
    prone_y_raise: { a: { L: 90, ua: 92, fa: 92, th: -90, sh: -90, ft: 0 }, b: { L: 86, ua: 122, fa: 124, th: -90, sh: -90, ft: 0 } },
    // 팔을 편 채 매달려 어깨를 끌어내려 몸을 살짝 올림
    scap_pull_up: { a: { ...hang, props: pullbar }, b: { ...hang, shrug: -60, props: pullbar } },
    // ---------- 추가 운동 ----------
    cable_lateral_raise: {
      a: F({ ua: [-14, 6], hand: ['bar', null], props: (c) => ({ back: [...tower(c, -330, -c.g + 70), fcable(c, 0, [-330, c.g - 70])] }) }),
      b: F({ ua: [88, 6], hand: ['bar', null], props: (c) => ({ back: [...tower(c, -330, -c.g + 70), fcable(c, 0, [-330, c.g - 70])] }) }),
    },
    front_raise: { a: S({ ua: 4, fa: 4, hand: 'db' }), b: S({ ua: 92, fa: 92, hand: 'db' }) },
    arnold_press: { a: F({ ua: 14, uf: 0.45, fa: 176, ...FSEAT, hand: 'db', props: fseat(true) }), b: F({ ua: 160, fa: 172, ...FSEAT, hand: 'db', props: fseat(true) }) },
    upright_row: { a: F({ ua: -6, hand: 'bb' }), b: F({ ua: 72, fa: -110, hand: 'bb' }) },
    pike_push_up: {
      a: { L: 118, ua: 22, fa: 22, th: -36, sh: -36, ft: 30 },
      b: { L: 128, ua: -36, fa: 40, th: -36, sh: -36, ft: 30 },
    },
    wide_push_up: { pin: ['arm0', 'arm1'], a: F({ tl: 0.34, noLegs: true, ua: 30, fa: 30 }), b: F({ tl: 0.34, noLegs: true, ua: 86, fa: 4 }) },
    incline_push_up: {
      a: { L: 52, ua: -2, fa: -2, th: -52, sh: -52, ft: 30, props: (c) => { const h = c.grip(0); return { back: bench(h[0] - 150, h[0] + 150, h[1] + 22, c.g) }; } },
      b: { L: 62, ua: -62, fa: 14, th: -62, sh: -62, ft: 24, props: (c) => { const h = c.grip(0); return { back: bench(h[0] - 150, h[0] + 150, h[1] + 22, c.g) }; } },
    },
    close_grip_push_up: { a: { ...pushA, ua: 4, fa: 4 }, b: { ...pushB, ua: -62, fa: 48 } },
    db_pullover: { a: { ...LIE, ua: 176, fa: 176, hand: ['db', null], props: benchUnderBack }, b: { ...LIE, ua: -104, fa: -100, hand: ['db', null], props: benchUnderBack } },
    close_grip_bench: { a: { ...LIE, ua: 180, fa: 180, hand: 'bb', props: benchUnderBack }, b: { ...LIE, ua: 30, fa: 178, hand: 'bb', props: benchUnderBack } },
    seated_cable_row: {
      a: { L: 14, ua: 92, fa: 92, th: 90, sh: 90, ft: 175, hand: ['bar', null], props: (c) => cable(c, [c.legs[0].an[0] + 180, c.hand(0)[1]]) },
      b: { L: -6, ua: -40, fa: 88, th: 90, sh: 90, ft: 175, hand: ['bar', null], props: (c) => cable(c, [c.legs[0].an[0] + 180, c.hand(0)[1] + 60]) },
    },
    good_morning: {
      a: S({ ua: -40, fa: 160, props: (c) => ({ front: barbellEnd(c.T(-50, 286)) }) }),
      b: { L: 72, ua: 32, fa: -128, th: -10, sh: 6, ft: 85, props: (c) => ({ front: barbellEnd(c.T(-50, 286)) }) },
    },
    back_extension: { a: { L: 125, ua: 55, fa: -125, th: -45, sh: -45, ft: 40, props: hyper }, b: { L: 45, ua: 135, fa: -45, th: -45, sh: -45, ft: 40, props: hyper } },
    concentration_curl: { a: { L: 34, ua: 16, fa: 16, ...SEAT, hand: ['dbe', null], props: stool }, b: { L: 34, ua: 16, fa: 150, ...SEAT, hand: ['dbe', null], props: stool } },
    preacher_curl: { a: { ...S({ L: 12, ua: 38, fa: 70, hand: 'dbe' }), props: preacher }, b: { ...S({ L: 12, ua: 38, fa: 168, hand: 'dbe' }), props: preacher } },
    cable_curl: {
      a: S({ ua: 5, fa: 51, hand: ['bar', null], props: (c) => cable(c, [c.H[0] + 330, c.g - 50]) }),
      b: S({ ua: 5, fa: 123, hand: ['bar', null], props: (c) => cable(c, [c.H[0] + 330, c.g - 50]) }),
    },
    reverse_curl: curl('ohbb'),
    wrist_curl: { a: { L: 36, ua: -12, fa: 92, wr: 28, ...SEAT, hand: 'dbe', props: stool }, b: { L: 36, ua: -12, fa: 92, wr: 150, ...SEAT, hand: 'dbe', props: stool } },
    reverse_wrist_curl: { a: { L: 36, ua: -12, fa: 92, wr: 28, ...SEAT, hand: 'ohdb', props: stool }, b: { L: 36, ua: -12, fa: 92, wr: 140, ...SEAT, hand: 'ohdb', props: stool } },
    bench_dip: {
      a: { L: 2, ua: -12, fa: -8, th: 75, sh: 60, ft: 150, props: (c) => { const h = c.grip(0); return { back: bench(h[0] - 320, h[0] + 24, h[1] + 16, c.g) }; } },
      b: { L: 6, ua: -100, fa: -2, th: 80, sh: 63, ft: 150, props: (c) => { const h = c.grip(0); return { back: bench(h[0] - 320, h[0] + 24, h[1] + 16, c.g) }; } },
    },
    kickback: {
      a: { L: 72, ua: [-72, 0], fa: [2, 0], th: [-6, 12], sh: [-4, 2], hand: ['db', null], props: (c) => { const h = c.hand(1); return { back: bench(h[0] - 140, h[0] + 220, h[1], c.g) }; } },
      b: { L: 72, ua: [-72, 0], fa: [-72, 0], th: [-6, 12], sh: [-4, 2], hand: ['db', null], props: (c) => { const h = c.hand(1); return { back: bench(h[0] - 140, h[0] + 220, h[1], c.g) }; } },
    },
    front_squat: {
      a: S({ ua: 96, fa: -126, props: (c) => ({ front: barbellEnd(c.T(96, 300)) }) }),
      b: { L: 22, ua: 100, fa: -120, ...squatB, props: (c) => ({ front: barbellEnd(c.T(96, 300)) }) },
    },
    sumo_squat: {
      a: F({ ua: -14, fa: -16, th: 30, sh: 0, toes: 40, props: (c) => ({ front: vdb(c) }) }),
      b: F({ ua: -8, fa: -10, th: 66, tf: 0.85, sh: -10, toes: 40, props: (c) => ({ front: vdb(c) }) }),
    },
    step_up: {
      a: { L: 6, ua: 0, fa: 0, th: [80, 4], sh: [-10, -3], ft: 85, props: (c) => { const a = c.legs[0].an; return { back: [box(a[0] - 90, c.footLow(0), a[0] + 210, c.g, 12)] }; } },
      b: { L: 0, ua: 0, fa: 0, th: [2, 80], sh: [-2, 0], ft: 85, props: (c) => { const a = c.legs[0].an, y = c.footLow(0); return { g: y + 138, back: [box(a[0] - 90, y, a[0] + 210, y + 138, 12)] }; } },
    },
    lateral_lunge: {
      a: F({ ua: 14, fa: -140, th: 22, sh: 0, toes: 30 }),
      b: F({ L: 10, ua: 14, fa: -140, th: [52, 50], tf: [0.8, 1], sh: [-6, 50], toes: 30 }),
    },
    reverse_lunge: { a: S({}), b: S({ ...splitB, L: 4 }) },
    nordic_curl: {
      a: { L: 0, ua: 0, fa: 0, th: 0, sh: -90, ft: -4, props: nordicPad },
      b: { L: 58, ua: 70, fa: 86, th: -58, sh: -90, ft: -4, props: nordicPad },
    },
    wall_sit: { a: { L: 0, ua: 0, fa: 0, th: 90, sh: 0, ft: 85, props: (c) => { const x = c.T(-74, 100)[0]; return { back: [box(x - 60, c.g - 1100, x, c.g, 4)] }; } }, b: null },
    single_leg_calf_raise: { a: S({ th: [4, -8], sh: [-3, -86], ft: [88, 85] }), b: S({ th: [4, -8], sh: [-3, -86], ft: [32, 85] }) },
    seated_calf_raise: { a: { L: 0, ua: 40, fa: 80, ...SEAT, hand: 'db', props: stool }, b: { L: 0, ua: 40, fa: 80, ...SEAT, ft: 40, hand: 'db', props: stool } },
    crunch: { a: { L: -92, ua: 120, fa: 120, th: 132, sh: 22, ft: 85 }, b: { L: -50, ua: 112, fa: 112, th: 132, sh: 22, ft: 85 } },
    bicycle_crunch: {
      a: { L: -66, ua: 150, fa: -100, th: [-150, 96], sh: [92, 96], ft: [170, 175] },
      b: { L: -66, ua: 150, fa: -100, th: [96, -150], sh: [96, 92], ft: [175, 170] },
    },
    lying_leg_raise: { a: { L: -90, ua: 90, fa: 90, th: 96, sh: 96, ft: 170 }, b: { L: -90, ua: 90, fa: 90, th: 178, sh: 178, ft: -92 } },
    side_plank: { a: F({ L: 72, ua: [-70, -112], fa: [18, -112], th: [-144, 144], sh: [-144, 144], toes: 0 }), b: null },
    dead_bug: {
      a: { ...LIE, ua: 180, fa: 180, th: 180, sh: 90, ft: 175 },
      b: { ...LIE, ua: [-100, 180], fa: [-100, 180], th: [180, 96], sh: [90, 96], ft: 175 },
    },
    // 번갈아 무릎을 가슴 쪽으로: 당긴 발은 바닥에서 뜨고, 뻗은 발은 같은 자리
    mountain_climber: { a: { ...pushA, th: [82, -70], sh: [-68, -70], ft: [10, 10] }, b: { ...pushA, th: [-70, 82], sh: [-70, -68], ft: [10, 10] } },
    burpee: { a: { ...pushA }, m: { L: 30, ua: 30, fa: 40, ...squatB }, b: S({ ua: 172, fa: 176, th: -2, sh: -2, ft: 22, air: 170 }) },
    // ---------- 케틀벨 ----------
    kb_swing: { a: { L: 72, ua: -24, fa: -24, th: -6, sh: 10, ft: 85, hand: 'kb' }, b: S({ ua: 92, fa: 92, hand: 'kb' }) },
    kb_clean: { a: { L: 58, ua: -6, fa: -6, th: 34, sh: -22, ft: 85, hand: ['kb', null] }, b: S({ ua: [12, 5], fa: [168, 5], hand: ['kbr', null] }) },
    kb_snatch: { a: { L: 72, ua: [-24, 0], fa: [-24, 0], th: -6, sh: 10, ft: 85, hand: ['kb', null] }, b: S({ ua: [178, 5], fa: [178, 5], hand: ['kbr', null] }) },
    kb_press: { a: S({ ua: [12, 5], fa: [168, 5], hand: ['kbr', null] }), b: S({ ua: [178, 5], fa: [178, 5], hand: ['kbr', null] }) },
    turkish_getup: {
      a: { L: -90, ua: [180, 120], fa: [180, 120], th: [132, 92], sh: [22, 92], ft: [85, 175], hand: ['kbr', null] },
      b: S({ ...splitB, L: 2, ua: [178, 5], fa: [178, 5], hand: ['kbr', null] }),
    },
    // ---------- 밴드 ----------
    band_pull_apart: { a: F({ ua: -96, uf: 0.3, ff: 0.34, hand: 'oh', props: band2 }), b: F({ ua: 90, hand: 'oh', props: band2 }) },
    band_face_pull: {
      a: S({ ua: 88, fa: 90, th: [16, -10], sh: [-2, -8], hand: ['oh', null], props: (c) => post(c, [c.H[0] + 760, c.H[1] - 300]) }),
      b: S({ L: -4, ua: -96, fa: 158, th: [16, -10], sh: [-2, -8], hand: ['oh', null], props: (c) => post(c, [c.H[0] + 760, c.H[1] - 300]) }),
    },
    band_lateral_raise: { a: F({ ua: 8, hand: 'oh', props: bandFeet }), b: F({ ua: 84, hand: 'oh', props: bandFeet }) },
    band_row: {
      a: { L: 14, ua: 92, fa: 92, th: 90, sh: 90, ft: 175, hand: ['oh', null], props: bandToe },
      b: { L: -6, ua: -40, fa: 88, th: 90, sh: 90, ft: 175, hand: ['oh', null], props: bandToe },
    },
    band_curl: { a: S({ ua: 5, fa: 51, hand: ['oh', null], props: bandUnder }), b: S({ ua: 5, fa: 123, hand: ['oh', null], props: bandUnder }) },
    band_pushdown: {
      a: S({ L: 8, ua: 8, fa: 132, hand: ['oh', null], props: (c) => post(c, [c.H[0] + 260, c.H[1] - 1000]) }),
      b: S({ L: 8, ua: 8, fa: 12, hand: ['oh', null], props: (c) => post(c, [c.H[0] + 260, c.H[1] - 1000]) }),
    },
    band_kickback: {
      a: { ...QUAD, props: (c) => ({ front: [bandLine(c.legs[0].an, c.legs[1].kn)] }) },
      b: { ...QUAD, th: [-96, 0], sh: [-104, -90], ft: [-190, 0], props: (c) => ({ front: [bandLine(c.legs[0].an, c.legs[1].kn)] }) },
    },
    pallof_press: {
      a: S({ ua: 12, fa: 150, th: 12, sh: -6, hand: ['oh', null], props: (c) => post(c, [c.H[0] - 620, c.H[1] - 120]) }),
      b: S({ ua: 90, fa: 90, th: 12, sh: -6, hand: ['oh', null], props: (c) => post(c, [c.H[0] - 620, c.H[1] - 120]) }),
    },
    // ---------- 링·TRX ----------
    ring_row: { a: { L: -70, ua: 180, fa: 180, th: 70, sh: 70, ft: 165, props: rings }, b: { L: -58, ua: -12, fa: 176, th: 58, sh: 58, ft: 160, props: rings } },
    ring_dip: { a: { L: 10, ua: 0, fa: 0, th: 16, sh: -70, ft: 20, props: ringsG(640) }, b: { L: 26, ua: -64, fa: 6, th: 16, sh: -70, ft: 20, props: ringsG(640) } },
    ring_push_up: { a: { L: 62, ua: 0, fa: 0, th: -62, sh: -62, ft: 18, props: ringsFeet }, b: { L: 72, ua: -52, fa: 8, th: -72, sh: -72, ft: 8, props: ringsFeet } },
    trx_y_raise: {
      a: { L: -26, ua: 128, fa: 128, th: 26, sh: 26, ft: 110, props: (c) => strap(c, [c.H[0] + 760, c.H[1] - 1250]) },
      b: { L: -10, ua: 176, fa: 176, th: 10, sh: 10, ft: 95, props: (c) => strap(c, [c.H[0] + 760, c.H[1] - 1250]) },
    },
    // ---------- 머신 ----------
    machine_chest_press: {
      a: { L: 0, ua: -46, fa: 90, ...SEAT, hand: 'bar', props: (c) => lever(c, seatBack(c), [c.H[0] - 60, c.H[1] - 820]) },
      b: { L: 0, ua: 88, fa: 90, ...SEAT, hand: 'bar', props: (c) => lever(c, seatBack(c), [c.H[0] - 60, c.H[1] - 820]) },
    },
    pec_deck: { a: F({ ua: 88, fa: 176, ...FSEAT, props: deck }), b: F({ ua: 88, uf: 0.3, fa: 176, ...FSEAT, props: deck }) },
    reverse_pec_deck: { a: F({ ua: -96, uf: 0.3, ff: 0.34, ...FSEAT, hand: 'oh', props: fseat(false) }), b: F({ ua: 90, ...FSEAT, hand: 'oh', props: fseat(false) }) },
    machine_shoulder_press: { a: F({ ua: 92, fa: 178, ...FSEAT, hand: 'bar', props: mpress }), b: F({ ua: 160, fa: 172, ...FSEAT, hand: 'bar', props: mpress }) },
    machine_row: {
      a: { L: 6, ua: 90, fa: 90, ...SEAT, hand: 'bar', props: mrowP },
      b: { L: 0, ua: -44, fa: 86, ...SEAT, hand: 'bar', props: mrowP },
    },
    assisted_pull_up: { a: { ...hang, th: 0, sh: -90, ft: -95, props: assistP }, b: { ...hang, L: 4, ua: -14, fa: 172, th: 0, sh: -90, ft: -95, props: assistP } },
    leg_extension: { a: { L: -8, ua: 10, fa: 30, ...SEAT, props: (c) => shinPad(c, 1) }, b: { L: -8, ua: 10, fa: 30, th: 88, sh: 84, ft: 175, props: (c) => shinPad(c, 1) } },
    leg_curl: {
      a: { L: 90, ua: 30, fa: 10, th: -90, sh: -90, ft: 0, props: (c) => ({ back: chestPad(c, -170, 300, c.g).concat(shinPad(c, -1).back) }) },
      b: { L: 90, ua: 30, fa: 10, th: -90, sh: 160, ft: 250, props: (c) => ({ back: chestPad(c, -170, 300, c.g).concat(shinPad(c, -1).back) }) },
    },
    seated_leg_curl: {
      a: { L: -6, ua: 10, fa: 30, th: 88, sh: 86, ft: 175, props: (c) => shinPad(c, -1) },
      b: { L: -6, ua: 10, fa: 30, th: 88, sh: -6, ft: 85, props: (c) => shinPad(c, -1) },
    },
    hack_squat: {
      a: { L: -20, ua: -26, fa: 148, th: 18, sh: 6, ft: 70, props: hackP },
      b: { L: -20, ua: -26, fa: 148, th: 104, sh: -18, ft: 70, props: hackP },
    },
    smith_squat: {
      a: S({ ua: -40, fa: 160, props: (c) => smithBar(c, c.T(-50, 286)) }),
      b: { L: 16, ua: -40, fa: 160, th: 96, sh: -8, ft: 85, props: (c) => smithBar(c, c.T(-50, 286)) },
    },
    smith_bench: {
      a: { ...LIE, ua: 180, fa: 180, props: (c) => ({ back: benchUnderBack(c).back.concat(smithBar(c, c.grip(0), true).back) }) },
      b: { ...LIE, ua: 45, fa: 180, props: (c) => ({ back: benchUnderBack(c).back.concat(smithBar(c, c.grip(0), true).back) }) },
    },
    hip_abduction: { a: F({ ua: 20, fa: 10, th: 8, tf: 0.32, sh: 4, toes: 10, props: abductP }), b: F({ ua: 20, fa: 10, th: 36, tf: 0.32, sh: 14, toes: 10, props: abductP }) },
    machine_calf_raise: { a: S({ ua: 160, fa: -150, ft: 88, props: calfP }), b: S({ ua: 160, fa: -150, ft: 32, props: calfP }) },
    // ---------- 케이블 ----------
    cable_crunch: {
      a: { L: 24, ua: 152, fa: -140, th: 8, sh: -90, ft: -90, hand: 'bar', props: (c) => cable(c, [c.H[0] + 300, c.H[1] - 1150]) },
      b: { L: 82, ua: 104, fa: -168, th: 34, sh: -90, ft: -90, hand: 'bar', props: (c) => cable(c, [c.H[0] + 300, c.H[1] - 1150]) },
    },
    straight_arm_pulldown: {
      a: { L: 24, ua: 152, fa: 152, th: 12, sh: -6, ft: 85, hand: 'bar', props: (c) => cable(c, [c.H[0] + 560, c.H[1] - 1050]) },
      b: { L: 24, ua: -4, fa: -4, th: 12, sh: -6, ft: 85, hand: 'bar', props: (c) => cable(c, [c.H[0] + 560, c.H[1] - 1050]) },
    },
    cable_oh_tri_ext: {
      a: { L: 34, ua: 150, fa: -40, th: [20, -14], sh: [-4, -10], ft: 85, hand: 'bar', props: (c) => cable(c, [c.H[0] - 520, c.H[1] - 980]) },
      b: { L: 34, ua: 150, fa: 152, th: [20, -14], sh: [-4, -10], ft: 85, hand: 'bar', props: (c) => cable(c, [c.H[0] - 520, c.H[1] - 980]) },
    },
    cable_kickback: {
      a: { L: 24, ua: 60, fa: 70, th: [-2, 6], sh: [-4, -2], ft: 85, props: (c) => ankleCable(c) },
      b: { L: 30, ua: 60, fa: 70, th: [-62, 6], sh: [-66, -2], ft: [30, 85], props: (c) => ankleCable(c) },
    },
    cable_pull_through: {
      a: { L: 72, ua: -26, fa: -26, th: -8, sh: 8, ft: 85, hand: 'bar', props: (c) => cable(c, [c.H[0] - 640, c.g - 60]) },
      b: S({ ua: -4, fa: -4, hand: 'bar', props: (c) => cable(c, [c.H[0] - 640, c.g - 60]) }),
    },
    woodchopper: {
      a: F({ L: -6, ua: [148, -158], fa: [150, -150], th: 10, hand: ['bar', null], props: (c) => ({ back: [...tower(c, 560, 760), fcable(c, 0, [560, -760])] }) }),
      b: F({ L: 6, ua: [-40, 20], fa: [-34, 16], th: 10, hand: ['bar', null], props: (c) => ({ back: [...tower(c, 560, 760), fcable(c, 0, [560, -760])] }) }),
    },
    // ---------- 바벨·덤벨 ----------
    incline_bench: {
      a: { L: -55, ua: 172, fa: 174, th: 82, sh: 0, ft: 85, hand: 'bb', props: (c) => ({ back: backPad(c, -30, 320, c.g) }) },
      b: { L: -55, ua: 96, fa: 170, th: 82, sh: 0, ft: 85, hand: 'bb', props: (c) => ({ back: backPad(c, -30, 320, c.g) }) },
    },
    db_floor_press: { a: { L: -92, ua: 100, fa: 178, th: 132, sh: 22, ft: 85, hand: 'db' }, b: { L: -92, ua: 180, fa: 180, th: 132, sh: 22, ft: 85, hand: 'db' } },
    landmine_press: {
      a: S({ L: 8, ua: [16, 5], fa: [164, 5], th: [18, -12], sh: [-4, -8], props: landmine }),
      b: S({ L: 14, ua: [128, 5], fa: [130, 5], th: [18, -12], sh: [-4, -8], props: landmine }),
    },
    chest_supported_row: {
      a: { L: 48, ua: 0, fa: 0, th: 12, sh: 0, ft: 85, hand: 'db', props: (c) => ({ back: chestPad(c, 20, 300, c.g) }) },
      b: { L: 48, ua: -78, fa: 8, th: 12, sh: 0, ft: 85, hand: 'db', props: (c) => ({ back: chestPad(c, 20, 300, c.g) }) },
    },
    pendlay_row: { a: { L: 84, ua: 0, fa: 0, th: 30, sh: -14, ft: 85, hand: 'bb' }, b: { L: 84, ua: -58, fa: 6, th: 30, sh: -14, ft: 85, hand: 'bb' } },
    incline_y_raise: {
      a: { L: 48, ua: 2, fa: 2, th: 12, sh: 0, ft: 85, hand: 'dbe', props: (c) => ({ back: chestPad(c, 20, 300, c.g) }) },
      b: { L: 48, ua: 132, fa: 132, th: 12, sh: 0, ft: 85, hand: 'dbe', props: (c) => ({ back: chestPad(c, 20, 300, c.g) }) },
    },
    lu_raise: { a: F({ ua: 8, hand: 'dbe' }), b: F({ ua: 168, hand: 'dbe' }) },
    incline_db_curl: {
      a: { L: -32, ua: -4, fa: -4, th: 84, sh: 0, ft: 85, hand: 'dbe', props: (c) => ({ back: backPad(c, -30, 330, c.g) }) },
      b: { L: -32, ua: -4, fa: 118, th: 84, sh: 0, ft: 85, hand: 'dbe', props: (c) => ({ back: backPad(c, -30, 330, c.g) }) },
    },
    zottman_curl: { a: S({ ua: 5, fa: 51, hand: 'dbe' }), b: S({ ua: 5, fa: 123, hand: 'ohdb' }) },
    jm_press: { a: { ...LIE, ua: 180, fa: 180, hand: 'bb', props: benchUnderBack }, b: { ...LIE, ua: 128, fa: 204, hand: 'bb', props: benchUnderBack } },
    db_rdl2: { a: S({ ua: 0, fa: 0, hand: 'db' }), b: { L: 70, ua: 0, fa: 0, th: -10, sh: 6, ft: 85, hand: 'db' } },
    // ---------- 맨몸 하체·코어 ----------
    sissy_squat: { a: S({ ua: 96, fa: 96, ft: 60 }), b: { L: -42, ua: 104, fa: 104, th: 58, sh: -44, ft: 34 } },
    cossack_squat: {
      a: F({ ua: 14, fa: -140, th: 30, sh: 0, toes: 30 }),
      b: F({ L: 12, ua: 14, fa: -140, th: [66, 62], tf: [0.6, 1], sh: [-14, 62], toes: 30 }),
    },
    curtsy_lunge: {
      a: F({ ua: 14, fa: -140, th: 4, sh: 0 }),
      b: F({ ua: 14, fa: -140, th: [24, -26], tf: [0.66, 0.92], sh: [-14, -46], toes: 18 }),
    },
    pistol_squat: { a: S({ ua: 92, fa: 92, th: [4, 40], sh: [-3, 40], ft: [85, 130] }), b: { L: 34, ua: 92, fa: 92, th: [112, 86], sh: [-42, 86], ft: [85, 175] } },
    single_leg_bridge: {
      a: { L: -92, ua: 90, fa: 90, th: [132, 140], sh: [22, 140], ft: [85, 230] },
      b: { L: -112, ua: 88, fa: 90, th: [102, 112], sh: [2, 112], ft: [85, 200] },
    },
    frog_pump: { a: { L: -92, ua: 90, fa: 90, th: 148, sh: 40, ft: 60 }, b: { L: -116, ua: 88, fa: 90, th: 118, sh: 30, ft: 60 } },
    superman: { a: { L: 90, ua: 92, fa: 92, th: -90, sh: -90, ft: 0 }, b: { L: 80, ua: 108, fa: 110, th: -102, sh: -104, ft: -14 } },
    archer_push_up: { pin: ['arm0', 'arm1'], a: F({ tl: 0.34, noLegs: true, ua: 60, fa: 60 }), b: F({ tl: 0.34, noLegs: true, L: -8, ua: [92, 74], fa: [6, 74] }) },
    copenhagen_plank: {
      a: F({ L: 72, ua: [-70, -112], fa: [18, -112], th: [-144, 144], sh: [-144, 144], toes: 0, props: (c) => { const f = c.legs[1].an; return { back: [box(f[0] - 120, f[1] + 34, f[0] + 120, c.g, 12)] }; } }),
      b: null,
    },
    hollow_hold: { a: { L: -74, ua: -104, fa: -104, th: 102, sh: 102, ft: 196 }, b: null },
    ab_wheel: {
      a: { L: 38, ua: 18, fa: 18, th: 0, sh: -90, ft: -90, props: wheel },
      b: { L: 80, ua: 98, fa: 98, th: -52, sh: -90, ft: -90, props: wheel },
    },
    toes_to_bar: { a: { ...hang, th: 0, sh: 0, ft: 70, props: pullbar }, b: { ...hang, L: -18, ua: 160, fa: 166, th: 158, sh: 172, ft: 262, props: pullbar } },
    l_sit: { a: { L: 0, ua: 0, fa: 0, th: 90, sh: 90, ft: 175, props: (c) => pushBars(Object.assign({}, c, { g: c.bodyG + 90 })) }, b: null },
    suitcase_carry: {
      a: { L: -2, ua: [-4, 4], fa: [-2, 6], th: [24, -16], sh: [2, -32], ft: [85, 55], hand: ['db2', null] },
      b: { L: -2, ua: [4, -4], fa: [6, -2], th: [-16, 24], sh: [-32, 2], ft: [55, 85], hand: ['db2', null] },
    },
    // ---------- 체력 ----------
    jump_rope: { a: S({ ua: 22, fa: 70, ft: 40, hand: 'bar', props: (c) => rope(c, 1) }), b: S({ ua: 26, fa: 74, ft: 30, air: 80, hand: 'bar', props: (c) => rope(c, -1) }) },
    high_knees: {
      a: S({ ua: [-40, 40], fa: [60, 120], th: [92, 4], sh: [0, -3], ft: [85, 60] }),
      b: S({ ua: [40, -40], fa: [120, 60], th: [4, 92], sh: [-3, 0], ft: [60, 85] }),
    },
    skater_jump: {
      free: ['leg0', 'leg1'],
      a: F({ L: -14, ua: [40, -50], th: [30, -34], tf: [0.72, 0.9], sh: [-6, -40], toes: 24 }),
      b: F({ L: 14, ua: [-50, 40], th: [-34, 30], tf: [0.9, 0.72], sh: [-40, -6], toes: 24 }),
    },
    tuck_jump: { a: { L: 30, ua: 30, fa: 40, ...squatB }, b: S({ ua: 70, fa: 110, th: 122, sh: -8, ft: 60, air: 300 }) },
    bear_crawl: {
      a: { L: 76, ua: [14, -10], fa: [4, -10], th: [56, 18], sh: [-62, -82], ft: 0 },
      b: { L: 76, ua: [-10, 14], fa: [-10, 4], th: [18, 56], sh: [-82, -62], ft: 0 },
    },
    sprint: {
      a: S({ L: 20, ua: [-60, 60], fa: [30, 150], th: [82, -30], sh: [-12, -104], ft: [85, -20] }),
      b: S({ L: 20, ua: [60, -60], fa: [150, 30], th: [-30, 82], sh: [-104, -12], ft: [-20, 85] }),
    },
  };

  // ---------- 움직임 화살표 ----------
  // key: 끝 동작에서 짚을 점(hand·shoulder·hip·head·foot·knee), anchor: 두 동작에서 안 움직이는 점(여기에 맞춰 시작 위치를 옮긴다).
  // vec: 시작 위치 = 끝 점 + vec(점프처럼 몸 전체가 움직일 때). from/to: 끝 동작 몸통 좌표로 직접. bend: 휘는 정도(+/-). hold: 버티기(시계).
  const H_ = { key: 'hand', anchor: 'hip' }, F_ = { key: 'hand', anchor: 'foot' };
  const ARROW = {
    pull_up: { key: 'head', anchor: 'hand', bend: 0 }, chin_up: { key: 'head', anchor: 'hand', bend: 0 },
    inverted_row: { key: 'shoulder', anchor: 'foot', bend: 0 },
    db_row: { ...F_, bend: -0.2 }, bb_row: { ...F_, bend: -0.2 },
    lat_pulldown: { ...H_, bend: 0 }, face_pull: { ...F_, bend: 0.15 }, rear_fly: { ...F_, bend: 0.3 },
    push_up: { key: 'shoulder', anchor: 'foot', bend: 0 }, diamond_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 }, decline_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 }, deep_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 },
    bench_press: { ...H_, bend: 0 }, incline_db_press: { ...H_, bend: 0 }, db_bench: { ...H_, bend: 0 }, db_fly: { ...H_, bend: 0.35 },
    cable_cross: { ...F_, bend: -0.3 }, dips: { key: 'shoulder', anchor: 'hand', bend: 0 },
    db_shoulder_press: { ...H_, bend: 0 }, ohp: { ...F_, bend: 0 }, lateral_raise: { ...F_, bend: -0.35 },
    db_curl: { ...F_, bend: -0.4 }, hammer_curl: { ...F_, bend: -0.4 }, bb_curl: { ...F_, bend: -0.4 },
    oh_tri_ext: { ...F_, bend: 0.4 }, skull_crusher: { ...H_, bend: -0.4 }, tri_pushdown: { ...F_, bend: 0.4 },
    goblet_squat: { key: 'hip', anchor: 'foot', bend: 0.15 }, back_squat: { key: 'hip', anchor: 'foot', bend: 0.15 },
    bulgarian_split: { key: 'hip', anchor: 'foot', bend: 0 }, split_squat_bw: { key: 'hip', anchor: 'foot', bend: 0 }, walking_lunge: { key: 'hip', anchor: 'foot', bend: 0.2 },
    rdl: { key: 'head', anchor: 'foot', bend: -0.3 }, db_rdl: { key: 'head', anchor: 'foot', bend: -0.3 }, deadlift: { ...F_, bend: 0 },
    hip_thrust: { key: 'hip', anchor: 'foot', bend: 0 }, glute_bridge: { key: 'hip', anchor: 'foot', bend: 0 },
    leg_press: { key: 'foot', anchor: 'hip', bend: 0 },
    calf_raise: { from: [-160, -400], to: [-160, -200], bend: 0 },
    box_jump: { key: 'hip', vec: [-420, 260], bend: 0.35 }, depth_jump: { key: 'hip', vec: [-440, -260], bend: -0.3 },
    broad_jump: { key: 'hip', vec: [-480, 200], bend: 0.35 }, jump_squat: { key: 'hip', vec: [0, 260], bend: 0 }, pogo_hops: { key: 'hip', vec: [0, 200], bend: 0 },
    plank: { hold: [-60, 160] },
    hanging_leg_raise: { key: 'foot', anchor: 'hand', bend: 0.3 }, russian_twist: { ...H_, bend: 0.4 },
    prone_y_raise: { ...F_, bend: -0.3 }, scap_pull_up: { key: 'shoulder', vec: [-120, 200], bend: 0 },
    farmer_carry: { from: [120, 120], to: [440, 120], bend: 0 }, shrug: { from: [-160, 120], to: [-160, 340], bend: 0 },
    cable_lateral_raise: { ...F_, bend: -0.35 }, front_raise: { ...F_, bend: -0.35 }, arnold_press: { ...H_, bend: 0 }, upright_row: { ...F_, bend: 0 },
    pike_push_up: { key: 'head', anchor: 'foot', bend: 0 }, wide_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 }, incline_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 }, close_grip_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 },
    db_pullover: { ...H_, bend: 0.4 }, close_grip_bench: { ...H_, bend: 0 }, seated_cable_row: { ...H_, bend: 0 },
    good_morning: { key: 'head', anchor: 'foot', bend: -0.3 }, back_extension: { key: 'head', anchor: 'foot', bend: 0.3 },
    concentration_curl: { ...H_, bend: -0.4 }, preacher_curl: { ...F_, bend: -0.4 }, cable_curl: { ...F_, bend: -0.4 }, reverse_curl: { ...F_, bend: -0.4 },
    wrist_curl: { ...H_, bend: -0.3 }, reverse_wrist_curl: { ...H_, bend: 0.3 }, bench_dip: { key: 'shoulder', anchor: 'foot', bend: 0 }, kickback: { ...F_, bend: 0.4 },
    front_squat: { key: 'hip', anchor: 'foot', bend: 0.15 }, sumo_squat: { key: 'hip', anchor: 'foot', bend: 0 }, step_up: { key: 'hip', vec: [-160, 240], bend: 0.2 },
    lateral_lunge: { key: 'hip', anchor: 'foot', bend: 0 }, reverse_lunge: { key: 'hip', anchor: 'foot', bend: 0 }, nordic_curl: { key: 'head', anchor: 'knee', bend: 0.3 },
    wall_sit: { hold: [-60, 160] }, side_plank: { hold: [-60, 160] },
    single_leg_calf_raise: { from: [-160, -400], to: [-160, -200], bend: 0 }, seated_calf_raise: { key: 'knee', vec: [0, 140], bend: 0 },
    crunch: { key: 'head', anchor: 'foot', bend: 0.3 }, bicycle_crunch: { key: 'knee', anchor: 'hip', bend: 0.3 }, lying_leg_raise: { key: 'foot', anchor: 'hip', bend: 0.35 },
    dead_bug: { ...H_, bend: 0.3 }, mountain_climber: { key: 'knee', anchor: 'hand', bend: 0 }, burpee: { key: 'hip', vec: [0, 300], bend: 0 },
    kb_swing: { ...F_, bend: -0.4 }, kb_clean: { ...F_, bend: -0.3 }, kb_snatch: { ...F_, bend: -0.3 }, kb_press: { ...F_, bend: 0 }, turkish_getup: { key: 'head', vec: [-300, 260], bend: 0.3 },
    band_pull_apart: { ...F_, bend: 0 }, band_face_pull: { ...F_, bend: 0.15 }, band_lateral_raise: { ...F_, bend: -0.35 }, band_row: { ...H_, bend: 0 }, band_curl: { ...F_, bend: -0.4 },
    band_pushdown: { ...F_, bend: 0.4 }, band_kickback: { key: 'foot', anchor: 'hand', bend: -0.3 }, pallof_press: { ...F_, bend: 0 },
    ring_row: { key: 'shoulder', anchor: 'foot', bend: 0 }, ring_dip: { key: 'shoulder', anchor: 'hand', bend: 0 }, ring_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 }, trx_y_raise: { ...F_, bend: -0.3 },
    machine_chest_press: { ...H_, bend: 0 }, pec_deck: { ...F_, bend: 0 }, reverse_pec_deck: { ...F_, bend: 0 }, machine_shoulder_press: { ...H_, bend: 0 }, machine_row: { ...H_, bend: 0 },
    assisted_pull_up: { key: 'head', anchor: 'hand', bend: 0 }, leg_extension: { key: 'foot', anchor: 'hip', bend: 0.35 }, leg_curl: { key: 'foot', anchor: 'hip', bend: -0.35 }, seated_leg_curl: { key: 'foot', anchor: 'hip', bend: -0.35 },
    hack_squat: { key: 'hip', anchor: 'foot', bend: 0 }, smith_squat: { key: 'hip', anchor: 'foot', bend: 0.1 }, smith_bench: { ...H_, bend: 0 }, hip_abduction: { key: 'knee', anchor: 'hip', bend: 0.3 },
    machine_calf_raise: { from: [-160, -400], to: [-160, -200], bend: 0 }, cable_crunch: { key: 'head', anchor: 'foot', bend: -0.3 }, straight_arm_pulldown: { ...F_, bend: -0.4 }, cable_oh_tri_ext: { ...F_, bend: 0.4 },
    cable_kickback: { key: 'foot', anchor: 'hip', bend: -0.3 }, cable_pull_through: { key: 'head', anchor: 'foot', bend: 0.3 }, woodchopper: { ...F_, bend: 0.3 },
    incline_bench: { ...H_, bend: 0 }, db_floor_press: { ...H_, bend: 0 }, landmine_press: { ...F_, bend: 0 }, chest_supported_row: { ...F_, bend: -0.2 }, pendlay_row: { ...F_, bend: 0 },
    incline_y_raise: { ...F_, bend: -0.35 }, lu_raise: { ...F_, bend: -0.4 }, incline_db_curl: { ...H_, bend: -0.4 }, zottman_curl: { ...F_, bend: -0.4 }, jm_press: { ...H_, bend: 0.3 }, db_rdl2: { key: 'head', anchor: 'foot', bend: -0.3 },
    sissy_squat: { key: 'knee', anchor: 'foot', bend: 0.2 }, cossack_squat: { key: 'hip', anchor: 'foot', bend: 0 }, curtsy_lunge: { key: 'hip', anchor: 'foot', bend: 0 }, pistol_squat: { key: 'hip', anchor: 'foot', bend: 0.15 },
    single_leg_bridge: { key: 'hip', anchor: 'foot', bend: 0 }, frog_pump: { key: 'hip', anchor: 'foot', bend: 0 }, superman: { key: 'hand', anchor: 'hip', bend: 0.3 }, archer_push_up: { key: 'shoulder', anchor: 'foot', bend: 0 },
    copenhagen_plank: { hold: [-60, 160] }, hollow_hold: { hold: [-60, 160] }, l_sit: { hold: [-60, 160] }, ab_wheel: { ...F_, bend: 0 }, toes_to_bar: { key: 'foot', anchor: 'hand', bend: 0.3 },
    suitcase_carry: { from: [120, 120], to: [440, 120], bend: 0 }, jump_rope: { key: 'hip', vec: [0, 160], bend: 0 }, high_knees: { key: 'knee', anchor: 'hip', bend: 0.3 },
    skater_jump: { key: 'hip', vec: [-420, 0], bend: 0.4 }, tuck_jump: { key: 'hip', vec: [0, 300], bend: 0 }, bear_crawl: { key: 'hand', vec: [-300, 0], bend: 0 }, sprint: { key: 'hip', vec: [-420, 0], bend: 0 },
  };

  function arrowSVG(p0, p1, bend, s) {
    const v = sub(p1, p0), l = len(v);
    if (l < 60) return '';
    const a = add(p0, v, 0.14), b = add(p0, v, 0.86);
    const m = add(add(a, v, 0.36), [-v[1] / l, v[0] / l], l * (bend || 0));
    const dir = sub(b, m), dl = len(dir) || 1, ux = [dir[0] / dl, dir[1] / dl], px = [-ux[1], ux[0]];
    const hs = 9 / s, tip = add(b, ux, hs * 0.6), base = add(b, ux, -hs * 0.9);
    const d = `M${n1(a[0])} ${n1(a[1])}Q${n1(m[0])} ${n1(m[1])} ${n1(base[0])} ${n1(base[1])}`;
    const head = [tip, add(base, px, hs * 0.75), add(base, px, -hs * 0.75)].map((q) => n1(q[0]) + ' ' + n1(q[1])).join('L');
    return `<path d="${d}" fill="none" stroke="#fff" stroke-width="${n1(6 / s)}" stroke-linecap="round"/><path d="M${head}Z" fill="#fff" stroke="#fff" stroke-width="${n1(3 / s)}" stroke-linejoin="round"/>`
      + `<path d="${d}" fill="none" stroke="${ACCENT}" stroke-width="${n1(3 / s)}" stroke-linecap="round"/><path d="M${head}Z" fill="${ACCENT}" stroke="none"/>`;
  }
  // 버티기 표시: 작은 스톱워치
  function holdSVG(c, s) {
    const r = 9 / s, w = n1(2.2 / s);
    return `<g fill="none" stroke="${ACCENT}" stroke-width="${w}" stroke-linecap="round"><circle cx="${n1(c[0])}" cy="${n1(c[1])}" r="${n1(r)}" fill="#fff"/>`
      + `<path d="M${n1(c[0])} ${n1(c[1])}V${n1(c[1] - r * 0.6)}M${n1(c[0])} ${n1(c[1])}L${n1(c[0] + r * 0.45)} ${n1(c[1] + r * 0.2)}M${n1(c[0] - r * 0.3)} ${n1(c[1] - r * 1.35)}H${n1(c[0] + r * 0.3)}"/></g>`;
  }

  const buildAny = (p, mus) => (p.view === 'front' ? buildFront(p, mus) : build(p, mus));
  const VW = 320, VH = 180;
  function render(a, b, opts = {}, arrow = null) {
    const A = buildAny(a, opts.mus), B = b ? buildAny(b, opts.mus) : null;
    const dims = (P) => [P.bbox[2] - P.bbox[0], P.bbox[3] - P.bbox[1]];
    const fit = (w, h) => Math.min(...[A, B].filter(Boolean).map((P) => { const [pw, ph] = dims(P); return Math.min(w / pw, h / ph); }));
    // 나란히(왼쪽 시작 → 오른쪽 끝) 또는 누운 동작처럼 넓으면 위아래로 쌓는다
    let cells, s;
    if (!B) { s = fit(VW - 40, VH - 16); cells = [[A, VW / 2, VH - 8]]; }
    else {
      const side = fit(VW / 2 - 16, VH - 16), stack = fit(VW - 28, VH / 2 - 12);
      if (stack > side * 1.05) { s = stack; cells = [[A, VW / 2, VH / 2 - 6], [B, VW / 2, VH - 6]]; }
      else { s = side; cells = [[A, VW * 0.26, VH - 8], [B, VW * 0.74, VH - 8]]; }
    }
    let out = `<svg viewBox="0 0 ${VW} ${VH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"${opts.faded ? ' opacity=".55"' : ''}>`;
    cells.forEach(([P, cx, base], i) => {
      const bx = (P.bbox[0] + P.bbox[2]) / 2;
      const floor = `<path d="M${n1(P.bbox[0] - 50)} ${n1(P.g)}H${n1(P.bbox[2] + 50)}" stroke="#c4c4cc" stroke-width="${n1(1.6 / s)}" stroke-linecap="round"/>`;
      let extra = '';
      if (arrow && !opts.faded) {
        const last = i === cells.length - 1;
        if (arrow.hold && last) extra = holdSVG(P.T(...arrow.hold), s);
        else if (B && P === B) {
          let p0, p1;
          if (arrow.from) { p0 = B.T(...arrow.from); p1 = B.T(...arrow.to); }
          else {
            p1 = B.keys[arrow.key];
            p0 = arrow.vec ? add(p1, arrow.vec) : add(sub(A.keys[arrow.key], A.keys[arrow.anchor]), B.keys[arrow.anchor]);
          }
          extra = arrowSVG(p0, p1, arrow.bend, s);
        }
      }
      out += `<g transform="translate(${n1(cx - bx * s)} ${n1(base - P.bbox[3] * s)}) scale(${s.toFixed(4)})">${floor}`
        + `<g stroke="${INK}" stroke-width="${n1(1.5 / s)}" stroke-linejoin="round">${P.shapes.map(emit).join('')}</g>${extra}</g>`;
    });
    return out + '</svg>';
  }

  // ---------- 움직이는 그림(마우스를 대거나 톡 누르면) ----------
  // 시작(a) → 끝(b) 자세의 숫자 값을 섞어 한 사람만 그린다. 기구·도구는 몸을 따라오고(props 가 다시 계산됨),
  // 안 움직이는 점(ARROW 의 anchor, 기본 발)을 화면의 같은 자리에 둬서 바닥이 미끄러지지 않게 한다.
  const NUMK = ['L', 'ua', 'fa', 'th', 'sh', 'ft', 'wr', 'shrug', 'air', 'tilt', 'tf', 'uf', 'ff', 'tl', 'toes'];
  const SIDE_D = { L: 0, ua: 5, fa: 5, th: 4, sh: -3, ft: 85, shrug: 0, air: 0, tilt: 6 };
  const FRONT_D = { L: 0, ua: 6, th: 4, tf: 1, uf: 1, ff: 1, tl: 1, shrug: 0, air: 0, tilt: 0, toes: 24 };
  // 값이 없을 때 그 자세에서 실제로 쓰이는 값(앞모습 아래팔 = 위팔 방향, 정강이 = 허벅지 × 0.2, 손목 = 아래팔)
  function eff(p, k) {
    if (p.view === 'front' && k === 'fa') { const f = two(p.fa, null), u = two(p.ua, 6); return [f[0] == null ? u[0] : f[0], f[1] == null ? u[1] : f[1]]; }
    if (p.view === 'front' && k === 'sh') { const q = two(p.sh, null), t = two(p.th, 4); return [q[0] == null ? t[0] * 0.2 : q[0], q[1] == null ? t[1] * 0.2 : q[1]]; }
    if (p.view !== 'front' && k === 'wr') { const w = two(p.wr, null), f = two(p.fa, 5); return [w[0] == null ? f[0] : w[0], w[1] == null ? f[1] : w[1]]; }
    const d = (p.view === 'front' ? FRONT_D : SIDE_D)[k];
    return d == null ? null : d;
  }
  // 각도 섞기: 200도 넘게 돌아야 하면 반대(짧은) 쪽으로. 팔꿈치·무릎은 관절 각도(위팔 대비 아래팔, 허벅지 대비 정강이)로 섞어서
  // 팔꿈치는 앞으로만 굽고(0~320), 무릎은 뒤로만 굽게(-320~0) 한다.
  const ANG = { L: 1, ua: 1, fa: 1, th: 1, sh: 1, ft: 1, wr: 1 };
  const turn = (x, y, t) => { let d = y - x; if (Math.abs(d) > 200) d -= 360 * Math.sign(d); return x + d * t; };
  const wrap = (v, lo) => ((((v - lo) % 360) + 360) % 360) + lo;
  function lerpPose(a, b, t) {
    const out = Object.assign({}, t < 0.5 ? a : b), side = a.view !== 'front' && b.view !== 'front';
    const val = (p, k) => (p[k] == null ? eff(p, k) : p[k]);
    for (const k of NUMK) {
      if (a[k] == null && b[k] == null) { delete out[k]; continue; }
      const va = val(a, k), vb = val(b, k);
      if (va == null || vb == null) continue;
      const f = (x, y) => (x == null || y == null ? (t < 0.5 ? x : y) : ANG[k] ? turn(x, y, t) : x + (y - x) * t);
      if (Array.isArray(va) || Array.isArray(vb)) { const A = two(va), B = two(vb); out[k] = [0, 1].map((i) => f(A[i], B[i])); }
      else out[k] = f(va, vb);
    }
    if (side) {
      const joint = (pk, ck, d, lo) => {
        const PA = two(val(a, pk), d), CA = two(val(a, ck), d), PB = two(val(b, pk), d), CB = two(val(b, ck), d), P = two(out[pk], d);
        out[ck] = [0, 1].map((i) => { const ra = wrap(CA[i] - PA[i], lo), rb = wrap(CB[i] - PB[i], lo); return P[i] + ra + (rb - ra) * t; });
      };
      joint('ua', 'fa', 5, -40);
      joint('th', 'sh', 4, -320);
    }
    return out;
  }
  // ---------- 손발이 닿은 곳에 그대로(IK) ----------
  // 키 자세(a, m, b)를 '세계'(안 움직이는 점 anchor 기준)에 놓고 팔다리 끝을 비교한다.
  //  - 발이 바닥에 있고 거의 안 움직임, 또는 몸(뿌리)은 움직이는데 끝은 그대로(푸시업 손·벤치 위 발) → 그 자리에 고정(pins)
  //  - 발이 바닥에 있고 자리를 옮김(런지·점핑잭) → 바닥을 따라가며 살짝 들어 올려 딛기(moves)
  //  - POSES 의 pin: ['leg1'] 처럼 직접 고정할 수도 있다(불가리안 스플릿 스쿼트 뒷발 = 벤치 위).
  // 고정한 끝은 두 마디 IK 로 관절 각도를 다시 구한다. 끝 자세(b)도 고쳐서 정지 그림과 움직이는 그림이 같다.
  const angOf = (v) => Math.atan2(v[0], v[1]) / RAD;
  function ik2(R, P, l1, l2, M0) {
    const v = sub(P, R), d = Math.max(Math.abs(l1 - l2) + 1, Math.min(l1 + l2 - 0.5, len(v) || 1));
    const base = angOf(v), al = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))) / RAD;
    let best = null;
    for (const sg of [1, -1]) {
      const t1 = base + sg * al, M = add(R, D(t1), l1), t2 = angOf(sub(P, M)), e = len(sub(M, M0));
      if (!best || e < best.e) best = { t1, t2, e };
    }
    return best;
  }
  const setK = (q, key, k, v) => { const arr = two(q[key] == null ? eff(q, key) : q[key], 0).slice(); arr[k] = v; q[key] = arr; };
  function reach(q, B, limb, k, T) {
    const front = q.view === 'front', L = q.L || 0, sx = k ? -1 : 1;
    const toPose = (t) => (front ? sx * (t - L) : t);
    if (limb === 'leg') {
      const g = B.legs[k], r = ik2(g.hp, T, front ? 178 * two(q.tf, 1)[k] : 178, 236, g.kn);
      setK(q, 'th', k, toPose(r.t1)); setK(q, 'sh', k, toPose(r.t2));
    } else {
      const a = B.arms[k], r = ik2(a.s, T, front ? 150 * two(q.uf, 1)[k] : 150, front ? 142 * two(q.ff, 1)[k] : 142, a.e);
      setK(q, 'ua', k, toPose(r.t1)); setK(q, 'fa', k, toPose(r.t2));
    }
  }
  const LIMBS = [['leg', 0], ['leg', 1], ['arm', 0], ['arm', 1]];
  const endOf = (B, limb, k) => (limb === 'leg' ? B.legs[k].an : B.arms[k].w);
  const rootOf = (B, limb, k) => (limb === 'leg' ? B.legs[k].hp : B.arms[k].s);
  const footLowOf = (B, k) => Math.max(...B.legs[k].foot.map((p) => p[1]));
  // 바닥보다 내려간 손발은 바닥 위로 올린다(fl = 세계 바닥 높이)
  const lowOf = (B, limb, k) => (limb === 'leg' ? footLowOf(B, k) : B.arms[k].h[1] + 25);
  function solve(q, tg, off, fl) {
    q = Object.assign({}, q);
    for (let it = 0; it < 3; it++) {
      const B = buildAny(q), o = off(B);
      for (const t of tg) reach(q, B, t.limb, t.k, [t.W[0] - o[0], t.W[1] - o[1]]);
      if (fl == null) continue;
      const B2 = tg.length ? buildAny(q) : B, o2 = tg.length ? off(B2) : o;
      for (const [limb, k] of LIMBS) {
        if (tg.some((t) => t.limb === limb && t.k === k)) continue;
        if (q.view === 'front' && q.noLegs && limb === 'leg') continue;
        const ex = lowOf(B2, limb, k) + o2[1] - fl;
        if (ex > 2) { const e = endOf(B2, limb, k); reach(q, B2, limb, k, [e[0], e[1] - ex]); }
      }
    }
    return q;
  }
  const PLAN = {};
  // 세계 좌표: 바닥 = 한 높이로 고정(fl). 기준점(ARROW 의 anchor)을 늘 같은 자리에.
  //  - 발 기준: 높이는 가장 낮은 발바닥·무릎(공중 air 만큼 위), x 는 앞발(앞발이 뜨는 동작은 엉덩이)
  //    덤벨·손은 바닥을 정하지 않는다(덤벨이 발보다 내려가도 몸이 뜨지 않게).
  //  - 그 밖(손·엉덩이·무릎·머리): 그 점을 처음 자세의 세계 자리에 고정
  //  - 기구가 바닥을 정하는 자세(상자·스텝 위)는 키 자세마다 그 높이만큼(EX) 올리고, align 이면 상자가 같은 자리에 오게 옮김.
  //    키 사이에서는 EX 를 섞고(점프면 포물선) 그래서 몸이 순간이동하지 않는다.
  const kneeLowOf = (B, k) => B.legs[k].kn[1] + 37;
  const supOf = (B) => Math.max(footLowOf(B, 0), footLowOf(B, 1), kneeLowOf(B, 0), kneeLowOf(B, 1));
  function planOf(id) {
    if (PLAN[id]) return PLAN[id];
    const p = POSES[id] || { a: ST, b: null }, arrow = ARROW[id] || {};
    // 버티기 동작은 숨 쉬듯 살짝만
    const b = p.b || Object.assign({}, p.a, { shrug: (p.a.shrug || 0) + 10 });
    const raw = p.m ? [p.a, p.m, b] : [p.a, b];
    const Bs = raw.map((q) => buildAny(q)), K0 = Bs[0];
    let anchor = p.anchor || arrow.anchor || 'foot';
    if (p.a.view === 'front' && p.a.noLegs) anchor = 'hands';
    // 서서 하는 동작인데 기준이 엉덩이면(제자리 달리기·서서 컬) 발 기준: 몸이 바닥을 딛고 내려온다
    if (anchor === 'hip' && !K0.pg && !p.a.props && Math.abs(K0.bodyG - supOf(K0)) < 10 && K0.keys.hip[1] < Math.max(K0.legs[0].kn[1], K0.legs[1].kn[1]) - 80) anchor = 'foot';
    const hangs = anchor === 'hand' && K0.keys.hand[1] < K0.keys.shoulder[1];
    let base, fl;
    if (anchor === 'foot') {
      // 앞발이 어느 키에서든 바닥에서 뜨면(번갈아 딛기) x 는 엉덩이 기준
      const lifts = Bs.some((B) => !B.pg && footLowOf(B, 0) < supOf(B) - 30);
      const d0 = K0.pg ? 0 : (K0.bodyG - supOf(K0) > 40 ? K0.bodyG - supOf(K0) : 0);
      base = (B) => [-(lifts ? B.keys.hip[0] : B.legs[0].an[0]), -(supOf(B) + B.air + d0)];
      fl = 0;
    } else {
      const a0 = K0.keys[anchor], o0 = hangs ? [-a0[0], -a0[1]] : [-a0[0], -K0.g], W0 = add(a0, o0);
      base = (B) => sub(W0, B.keys[anchor]);
      fl = K0.g + o0[1];
    }
    // 키마다 더할 자리: 기구가 바닥을 정하면 그만큼 위로, align 이면 첫 기구(상자)를 처음 자세와 같은 자리로
    const EX = Bs.map(() => [0, 0]);
    if (anchor === 'foot') Bs.forEach((B, i) => { if (B.pg) EX[i][1] = -(B.g - supOf(B) - B.air); });
    if (p.align) {
      const at = (B, i) => { const sh = B.back[0], q = sig(sh)[0]; const o = add(base(B), EX[i]); return [q[0] + o[0], q[1] + o[1]]; };
      const r0 = at(Bs[0], 0);
      for (let i = 1; i < Bs.length; i++) { const r = at(Bs[i], i); EX[i] = add(EX[i], sub(r0, r)); }
    }
    const n = raw.length;
    const exAt = (t) => {
      const x = Math.max(0, Math.min(n - 1, t * (n - 1))), i = Math.min(n - 2, Math.floor(x)), u = x - i, a = EX[i], z = EX[i + 1];
      const d = len(sub(z, a)), hop = p.align && d > 40 ? Math.sin(Math.PI * u) * (140 + Math.abs(z[1] - a[1]) * 0.45) : 0;
      return [a[0] + (z[0] - a[0]) * u, a[1] + (z[1] - a[1]) * u - hop];
    };
    const offT = (B, t) => add(base(B), exAt(t));
    const keyT = (i) => (n > 1 ? i / (n - 1) : 0);
    const Os = Bs.map((B, i) => offT(B, keyT(i)));
    const W = (i, pt) => [pt[0] + Os[i][0], pt[1] + Os[i][1]];
    const pins = [], moves = [];
    // 바닥에 닿았나: 발 = 신발 맨 아래, 손 = 손 공 아래. 공중 자세(air)는 바닥에서 뗀 것으로 본다.
    const noLeg = (i, limb) => raw[i].view === 'front' && raw[i].noLegs && limb === 'leg';
    const onFloor = (i, limb, k) => !raw[i].air && !noLeg(i, limb) && lowOf(Bs[i], limb, k) + Os[i][1] > fl - (limb === 'leg' ? 16 : 30);
    const ftOf = (q, k) => two(q.ft == null ? (q.view === 'front' ? 0 : 85) : q.ft, 85)[k];
    for (const [limb, k] of LIMBS) {
      if ((p.free || []).includes(limb + k)) continue;
      const E = Bs.map((B, i) => W(i, endOf(B, limb, k))), R = Bs.map((B, i) => W(i, rootOf(B, limb, k)));
      const dE = Math.max(...E.map((e) => len(sub(e, E[0])))), dR = Math.max(...R.map((r) => len(sub(r, R[0]))));
      const first = onFloor(0, limb, k), all = raw.every((q, i) => onFloor(i, limb, k)), lifted = raw.some((q) => q.air);
      // 발뒤꿈치를 드는 동작(카프 레이즈)은 발목이 올라가는 게 동작이라 고정하지 않음
      const heel = limb === 'leg' && raw.some((q) => Math.abs(ftOf(q, k) - ftOf(raw[0], k)) > 25);
      if ((p.pin || []).includes(limb + k) || (first && !lifted && !heel && dE < (limb === 'arm' ? 250 : 150)) || (!hangs && !heel && dE < 40 && dR > dE + 30) || (hangs && limb === 'arm' && dE < 60)) pins.push({ limb, k, W: E[0] });
      else if (all && !heel && !lifted && !(p.slide || []).includes(limb + k)) moves.push({ limb, k, E });
    }
    const seq = raw.map((q, i) => solve(q, i ? pins : [], (B) => offT(B, keyT(i)), fl));
    return (PLAN[id] = { seq, pins, moves, offT, fl, still: !p.b, n, jump: !!p.align || raw.some((q) => q.air) });
  }
  // t(0..1) 의 자세: 키 자세 사이를 섞고, 고정한 손발은 그 자리로, 딛는 발은 바닥 위로 살짝 들어 옮긴다
  function poseAt(id, t) {
    const P = planOf(id), seq = P.seq, x = t * (seq.length - 1), i = Math.min(seq.length - 2, Math.floor(x)), u = x - i;
    const tg = P.pins.slice();
    for (const m of P.moves) {
      const a = m.E[i], b = m.E[i + 1], lift = Math.sin(Math.PI * u) * Math.min(150, len(sub(b, a)) * 0.4);
      tg.push({ limb: m.limb, k: m.k, W: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - lift] });
    }
    return solve(lerpPose(seq[i], seq[i + 1], u), tg, (B) => P.offT(B, t), P.fl);
  }

  // ---------- 기구는 제자리 ----------
  // 처음(0)과 끝(1) 자세에서 세계 자리가 같은 기구(벤치·상자·의자·기둥·도르래)는 처음 그림을 그대로 쓰고,
  // 자리가 바뀌는 것(케이블 줄·레버·패드·스미스 바)만 지금 자세에서 다시 계산한 것을 쓴다. 줄은 끝점마다 따로.
  const sig = (sh) => (sh.pts ? sh.pts : sh.t === 'c' || sh.t === 'rr' ? [sh.c, [sh.r || 0, 0]] : sh.t === 'r' ? [[sh.x0, sh.y0], [sh.x1, sh.y1]] : sh.t === 'q' ? [sh.a, sh.m, sh.b] : sh.t === 'l' ? [sh.a, sh.b] : []);
  function shift(sh, v) {
    const m = (q) => [q[0] + v[0], q[1] + v[1]], o = Object.assign({}, sh);
    if (sh.pts) o.pts = sh.pts.map(m);
    if (sh.c) o.c = m(sh.c);
    if (sh.a) { o.a = m(sh.a); o.b = m(sh.b); }
    if (sh.m) o.m = m(sh.m);
    if (sh.t === 'r') { o.x0 += v[0]; o.x1 += v[0]; o.y0 += v[1]; o.y1 += v[1]; }
    return o;
  }
  const same = (A, oa, Z, oz) => { const a = sig(A), z = sig(Z); return a.length === z.length && a.length > 0 && a.every((q, i) => (A.t === 'c' || A.t === 'rr') && i === 1 ? q[0] === z[i][0] : len(sub(add(q, oa), add(z[i], oz))) < 10); };
  function propsAt(A, B, o) {
    const pick = (cur, R, Z) => {
      if (R.length !== cur.length || Z.length !== cur.length) return cur;
      return cur.map((sh, i) => {
        const r = R[i], z = Z[i];
        if (r.t !== sh.t || z.t !== sh.t) return sh;
        if (sh.t === 'l') {
          const out = Object.assign({}, sh);
          for (const k of ['a', 'b']) if (len(sub(add(r[k], A.refO), add(z[k], A.lastO))) < 10) out[k] = sub(add(r[k], A.refO), o);
          return out;
        }
        return same(r, A.refO, z, A.lastO) ? shift(r, sub(A.refO, o)) : sh;
      });
    };
    return { back: pick(B.back, A.ref.back, A.last.back), front: pick(B.front, A.ref.front, A.last.front) };
  }
  const ANIM = {};
  function animLayout(id) {
    if (ANIM[id]) return ANIM[id];
    const P = planOf(id), ref = buildAny(poseAt(id, 0)), last = buildAny(poseAt(id, 1));
    const bb = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i <= 16; i++) {
      const B = buildAny(poseAt(id, i / 16)), o = P.offT(B, i / 16);
      bb[0] = Math.min(bb[0], B.bbox[0] + o[0]); bb[1] = Math.min(bb[1], B.bbox[1] + o[1]);
      bb[2] = Math.max(bb[2], B.bbox[2] + o[0]); bb[3] = Math.max(bb[3], B.lowY + o[1], P.fl);
    }
    const s = Math.min((VW - 40) / (bb[2] - bb[0]), (VH - 16) / (bb[3] - bb[1]));
    return (ANIM[id] = { P, ref, refO: P.offT(ref, 0), last, lastO: P.offT(last, 1), bb, s });
  }
  // 근육 정보: index.html 이 setFigMuscles(id → [주동근[], 보조근[]]) 로 넘긴다
  let MUSF = null;
  window.setFigMuscles = (f) => { MUSF = f; };
  function musOf(id) {
    const r = MUSF && MUSF(id);
    if (!r) return null;
    const m = {};
    (r[1] || []).forEach((k) => { m[k] = 2; });
    (r[0] || []).forEach((k) => { m[k] = 1; });
    return m;
  }
  // t: 0 = 시작 자세, 1 = 끝 자세
  function frameSVG(id, t, mus = musOf(id)) {
    const A = animLayout(id), B = buildAny(poseAt(id, t), mus), s = A.s, o = A.P.offT(B, t), bb = A.bb, pr = propsAt(A, B, o);
    const tx = VW / 2 - ((bb[0] + bb[2]) / 2) * s + o[0] * s, ty = VH - 8 - bb[3] * s + o[1] * s;
    const floor = `<path d="M${n1(bb[0] - 50 - o[0])} ${n1(A.P.fl - o[1])}H${n1(bb[2] + 50 - o[0])}" stroke="#c4c4cc" stroke-width="${n1(1.6 / s)}" stroke-linecap="round"/>`;
    return `<svg viewBox="0 0 ${VW} ${VH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" data-moving="1"><g transform="translate(${n1(tx)} ${n1(ty)}) scale(${s.toFixed(4)})">${floor}`
      + `<g stroke="${INK}" stroke-width="${n1(1.5 / s)}" stroke-linejoin="round">${[...pr.back, ...B.body, ...pr.front].map(emit).join('')}</g></g></svg>`;
  }
  // 한 번 = 1.8초: 0.8초 동안 a→b(부드럽게), 0.25초 멈춤, 0.6초 동안 b→a, 0.15초 멈춤
  const ease = (x) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, x)))) / 2;
  function phase(sec) {
    const x = sec % 1.8;
    if (x < 0.8) return ease(x / 0.8);
    if (x < 1.05) return 1;
    if (x < 1.65) return 1 - ease((x - 1.05) / 0.6);
    return 0;
  }
  // el 안의 그림을 움직이게 한다. 돌려주는 함수를 부르면 멈추고 원래 그림(시작 → 끝 두 자세)으로.
  window.animateFig = function (el, id) {
    if (!el || !POSES[id]) return () => {};
    const mus = musOf(id);
    const still = el.innerHTML;
    el.classList.add('moving');
    const stop = () => { on = false; cancelAnimationFrame(raf); el.classList.remove('moving'); el.innerHTML = still; };
    let on = true, raf = 0, last = -1;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { el.innerHTML = frameSVG(id, 1, mus); return stop; }
    const t0 = performance.now();
    const loop = (now) => {
      if (!on) return;
      if (!el.isConnected) { on = false; return; }
      raf = requestAnimationFrame(loop);
      if (now - last < 30) return;
      last = now;
      el.innerHTML = frameSVG(id, phase((now - t0) / 1000), mus);
    };
    raf = requestAnimationFrame(loop);
    return stop;
  };
  window.exerciseFrame = frameSVG;
  window.__figDbg = { planOf, poseAt, buildAny, ARROW };

  window.exerciseSVG = function (id, opts = {}) {
    const p = POSES[id], o = Object.assign({}, opts, { mus: opts.faded ? null : musOf(id) });
    if (!p) return render(ST, null, o);
    const seq = planOf(id).seq;
    return render(seq[0], p.b ? seq[seq.length - 1] : null, o, ARROW[id]);
  };
  window.exercisePoseIds = Object.keys(POSES);
})();
