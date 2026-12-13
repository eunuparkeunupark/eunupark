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
  const line = (a, b, w = 7) => ({ t: 'l', a, b, w });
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

  function build(pose) {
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

    const body = [
      ...legs[1].parts, ...arms[1].pre, ...arms[1].parts, ...arms[1].post,
      neck, torso, ...legs[0].parts, head, ...arms[0].pre, ...arms[0].parts, ...arms[0].post,
    ];
    const pts = [];
    const collect = (sh) => {
      if (sh.t === 'p' || sh.t === 'sp') pts.push(...sh.pts);
      else if (sh.t === 'c') pts.push([sh.c[0] - sh.r, sh.c[1] - sh.r], [sh.c[0] + sh.r, sh.c[1] + sh.r]);
      else if (sh.t === 'rr') { const r = Math.hypot(sh.w, sh.h) / 2; pts.push([sh.c[0] - r * 0.8, sh.c[1] - r * 0.8], [sh.c[0] + r * 0.8, sh.c[1] + r * 0.8]); }
      else if (sh.t === 'r') pts.push([sh.x0, sh.y0], [sh.x1, sh.y1]);
      else if (sh.t === 'l') pts.push(sh.a, sh.b);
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
    pts.push([0, c.g]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const keys = { hand: arms[0].h, elbow: arms[0].e, shoulder: S0, hip: HIP, head: hc, foot: legs[0].an, knee: legs[0].kn };
    return { shapes: [...back, ...body, ...front], bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), c.g], keys, T, g: c.g };
  }

  // ---------- 앞모습(view:'front') ----------
  // 옆으로 벌리는 동작(사이드 레터럴 레이즈 등)은 앞에서 봐야 보인다. 팔·다리 인덱스 0 = 그림 오른쪽, 1 = 왼쪽.
  // 각도는 몸 바깥쪽 기준: 0 = 아래, 90 = 옆으로 수평, 180 = 위, 음수 = 몸 안쪽(가로질러). L = 몸통 기울기(+ = 그림 오른쪽으로 눕힘).
  // tf/tl: 다리·몸통이 앞뒤로 접혀 짧아 보이는 비율(스쿼트 허벅지, 푸시업 몸통). hand: 'db'(손잡이 옆으로) | 'dbe'(손잡이 앞으로, 원판 면) | 'bb' | 'bar' | 'oh'.
  function buildFront(pose) {
    const L = pose.L || 0;
    const u = [sin(L), -cos(L)], f = [cos(L), sin(L)];
    const T = (x, y) => [f[0] * x + u[0] * y, f[1] * x + u[1] * y];
    const ua = two(pose.ua, 6), fa = two(pose.fa, null), th = two(pose.th, 4), sh = two(pose.sh, null), tf = two(pose.tf, 1), uf = two(pose.uf, 1);
    const hand = two(pose.hand, null), lift = pose.shrug || 0, tl = pose.tl == null ? 1 : pose.tl;
    // 바깥 방향 각도 → 화면 방향(몸통 기울기 포함)
    const dirA = (a, k) => { const sx = k ? -1 : 1, t = L + sx * a; return [sin(t), cos(t)]; };
    const pre = [], post = [], back = [];
    const SY = 250 * tl + lift, HY = 0;
    const arms = [0, 1].map((k) => {
      const sx = k ? -1 : 1, s = T(sx * 108, SY), e = add(s, dirA(ua[k], k), 150 * uf[k]), w = add(e, dirA(fa[k] == null ? ua[k] : fa[k], k), 142);
      const h = add(w, dirA(fa[k] == null ? ua[k] : fa[k], k), 22), parts = [capsule(s, e, 36, 29), capsule(e, w, 28, 21)];
      const hk = hand[k] || '';
      if (hk.startsWith('oh')) parts.push(rrect(h, L, 56, 50, 16, 'fist'));
      else parts.push(disc(h, 25, '#fff'));
      if (hk === 'dbe') { pre.push(disc(h, 50, IRON)); }
      if (hk === 'db') { const o = [36, 0]; const pl = (c) => box(c[0] - 17, c[1] - 46, c[0] + 17, c[1] + 46, 12, IRON); pre.push(line(add(h, o, -1.6), add(h, o, 1.6), 20), pl(add(h, o, 1.6)), pl(add(h, o, -1.6))); }
      if (hk === 'bar') post.push(disc(h, 15));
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
    const body = [...legs[1].parts, ...legs[0].parts, neck, torso, head, ...pre, ...arms[1].parts, ...arms[0].parts, ...post];
    if (pose.noLegs) { body.splice(body.indexOf(head), 1); body.push(head); }
    const pts = [];
    const collect = (sh) => {
      if (sh.t === 'p' || sh.t === 'sp') pts.push(...sh.pts);
      else if (sh.t === 'c') pts.push([sh.c[0] - sh.r, sh.c[1] - sh.r], [sh.c[0] + sh.r, sh.c[1] + sh.r]);
      else if (sh.t === 'rr') { const r = Math.hypot(sh.w, sh.h) / 2; pts.push([sh.c[0] - r * 0.8, sh.c[1] - r * 0.8], [sh.c[0] + r * 0.8, sh.c[1] + r * 0.8]); }
      else if (sh.t === 'r') pts.push([sh.x0, sh.y0], [sh.x1, sh.y1]);
      else if (sh.t === 'l') pts.push(sh.a, sh.b);
    };
    body.forEach(collect);
    const bodyG = Math.max(...pts.map((p) => p[1]));
    const c = { T, H: [0, 0], L, arms, legs, g: bodyG + (pose.air || 0), bodyG, footLow: (k) => Math.max(...legs[k].foot.map((p) => p[1])), hand: (k = 0) => arms[k].w, grip: (k = 0) => arms[k].h };
    let bk = [], fr = [];
    if (pose.props) { const r = pose.props(c) || {}; bk = r.back || []; fr = r.front || []; if (r.g != null) c.g = r.g; }
    [...bk, ...fr].forEach(collect);
    pts.push([0, c.g]);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const keys = { hand: arms[0].h, elbow: arms[0].e, shoulder: arms[0].s, hip: T(0, 0), head: hc, foot: legs[0].an, knee: legs[0].kn };
    return { shapes: [...back, ...bk, ...body, ...fr], bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), c.g], keys, T, g: c.g };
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
    if (sh.t === 'p') return `<path d="M${sh.pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L')}Z" fill="${sh.fill}"/>`;
    if (sh.t === 'sp') return `<path d="${smoothD(sh.pts)}" fill="${sh.fill}"/>`;
    if (sh.t === 'c') return `<circle cx="${n1(sh.c[0])}" cy="${n1(sh.c[1])}" r="${sh.r}" fill="${sh.fill}"/>`;
    if (sh.t === 'r') return `<rect x="${n1(sh.x0)}" y="${n1(sh.y0)}" width="${n1(sh.x1 - sh.x0)}" height="${n1(sh.y1 - sh.y0)}" rx="${sh.rx}" fill="${sh.fill}"/>`;
    if (sh.t === 'l') return `<path d="M${n1(sh.a[0])} ${n1(sh.a[1])}L${n1(sh.b[0])} ${n1(sh.b[1])}" fill="none" stroke="${IRON}" stroke-width="${sh.w}"/>`;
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
    return under ? { g: c.bodyG + h, back: [box(x - 170, c.bodyG, x + 170, c.bodyG + h, 12)] } : { back: [box(x, c.g - h, x + 300, c.g, 12)] };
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
      a: { L: 36, ua: -36, fa: -42, th: 64, sh: -24, ft: 85, props: (c) => boxAt(c, 240, 330) },
      b: { L: 20, ua: 70, fa: 82, th: 70, sh: -18, ft: 85, props: (c) => boxAt(c, 0, 330, true) },
    },
    depth_jump: {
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
    arnold_press: { a: F({ ua: 14, uf: 0.45, fa: 176, ...FSEAT, hand: 'oh', props: fseat(true) }), b: F({ ua: 160, fa: 172, ...FSEAT, hand: 'db', props: fseat(true) }) },
    upright_row: { a: F({ ua: -6, hand: 'bb' }), b: F({ ua: 72, fa: -110, hand: 'bb' }) },
    pike_push_up: {
      a: { L: 118, ua: 22, fa: 22, th: -36, sh: -36, ft: 30 },
      b: { L: 128, ua: -36, fa: 40, th: -36, sh: -36, ft: 30 },
    },
    wide_push_up: { a: F({ tl: 0.34, noLegs: true, ua: 30, fa: 30 }), b: F({ tl: 0.34, noLegs: true, ua: 86, fa: 4 }) },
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
      b: { L: 0, ua: 0, fa: 0, th: [2, 80], sh: [-2, 0], ft: 85, props: (c) => { const a = c.legs[0].an, y = c.footLow(0); return { g: y + 150, back: [box(a[0] - 90, y, a[0] + 210, y + 150, 12)] }; } },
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
    mountain_climber: { a: pushA, b: { ...pushA, th: [40, -70], sh: [-40, -70], ft: [20, 10] } },
    burpee: { a: { ...pushA }, b: S({ ua: 172, fa: 176, th: -2, sh: -2, ft: 22, air: 170 }) },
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

  let uid = 0;
  const VW = 320, VH = 180;
  function render(a, b, opts = {}, arrow = null) {
    const mk = (p) => (p.view === 'front' ? buildFront(p) : build(p));
    const A = mk(a), B = b ? mk(b) : null;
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

  window.exerciseSVG = function (id, opts) {
    const p = POSES[id];
    return p ? render(p.a, p.b, opts, ARROW[id]) : render(ST, null, opts);
  };
  window.exercisePoseIds = Object.keys(POSES);
})();
