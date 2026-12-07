// Fitness 운동 그림: 흰 블록 인형(사용자 디자인 "No name 8" 규격) 두 동작(시작 → 끝)을 SVG 로 그린다.
// 사람 크기 단위는 그 디자인의 px 그대로(머리 124×158, 몸통 231/139×301, 팔 158×70, 허벅지 175×104, 정강이 246, 발 135×52).
// 자세는 몸통 기울기 L(0 = 서 있음, 90 = 머리가 오른쪽으로 엎드림, -90 = 머리가 왼쪽으로 누움)과
// 팔다리 각도(아래 = 0, 오른쪽 = 90, 위 = 180, 왼쪽 = -90)로 정한다. 값이 [가까운 쪽, 먼 쪽] 이거나 숫자 하나(둘 다).
// window.exerciseSVG(id) → <svg> 문자열. 모르는 id 는 서 있는 그림.
(function () {
  'use strict';
  const RAD = Math.PI / 180;
  const sin = (a) => Math.sin(a * RAD), cos = (a) => Math.cos(a * RAD);
  const D = (t) => [sin(t), cos(t)];
  const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
  const two = (v, d) => (v == null ? [d, d] : Array.isArray(v) ? v : [v, v]);
  const n1 = (x) => Math.round(x * 10) / 10;
  const DEPTH = [46, -12]; // 먼 쪽 팔다리는 오른쪽 위로 조금 비켜서 뒤에 그린다

  // 축(t) 을 따라 a0..a1, 폭 w0→w1 인 사각형(사다리꼴) 네 꼭짓점
  function quad(P, t, a0, a1, w0, w1 = w0, off = 0) {
    const ax = D(t), px = [cos(t), -sin(t)];
    const p = (a, w) => [P[0] + ax[0] * a + px[0] * (w + off), P[1] + ax[1] * a + px[1] * (w + off)];
    return [p(a0, -w0 / 2), p(a0, w0 / 2), p(a1, w1 / 2), p(a1, -w1 / 2)];
  }
  const poly = (pts, fill = '#fff') => ({ t: 'p', pts, fill });
  const disc = (c, r, fill = '#000') => ({ t: 'c', c, r, fill });
  const box = (x0, y0, x1, y1, rx = 10) => ({ t: 'r', x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), rx });
  const line = (a, b, w = 7) => ({ t: 'l', a, b, w });
  // 둥근 사각형(머리·발): 중심 c, 회전 rot(시계 방향 도), 크기 w×h
  const rrect = (c, rot, w, h, rx, extra = '') => ({ t: 'rr', c, rot, w, h, rx, extra });

  function build(pose) {
    const L = pose.L || 0;
    const u = [sin(L), -cos(L)], f = [cos(L), sin(L)];
    const H = [0, 0];
    const T = (x, y) => [H[0] + f[0] * x + u[0] * y, H[1] + f[1] * x + u[1] * y];
    const ua = two(pose.ua, 5), fa = two(pose.fa, 5), th = two(pose.th, 4), sh = two(pose.sh, -3), ft = two(pose.ft, 85);
    const hand = two(pose.hand, null);
    const lift = pose.shrug || 0;
    const side = (p, k) => (k ? add(p, DEPTH) : p);

    const S0 = T(-22, 250 + lift), HIP = T(-4, 14);
    const arms = [0, 1].map((k) => {
      const s = side(S0, k), e = add(s, D(ua[k]), 158), w = add(e, D(fa[k]), 158), h = add(w, D(fa[k]), 26);
      const parts = [poly(quad(s, ua[k], -32, 176, 70)), poly(quad(e, fa[k], -28, 168, 70))];
      if (hand[k] === 'db') parts.push(disc(h, 43));
      if (hand[k] === 'bb') parts.push(disc(h, 62));
      if (hand[k] === 'bar') parts.push(disc(w, 18));
      return { s, e, w, h, parts };
    });
    const legs = [0, 1].map((k) => {
      const hp = side(HIP, k), kn = add(hp, D(th[k]), 175), an = add(kn, D(sh[k]), 246);
      const foot = quad(an, ft[k], -26, 110, 52, 52, -16);
      const fc = [(foot[0][0] + foot[2][0]) / 2, (foot[0][1] + foot[2][1]) / 2];
      const parts = [poly(quad(hp, th[k], -22, 190, 104)), poly(quad(kn, sh[k], -14, 250, 100, 60)), rrect(fc, -ft[k] + 90, 136, 52, 8)];
      return { hp, kn, an, foot, parts };
    });
    const torso = [
      poly([T(-70, 0), T(70, 0), T(116, 255), T(-116, 255)]),
      poly([T(-116, 255), T(116, 255), T(69, 301), T(-69, 301)]),
    ];
    const neck = poly([T(-40, 296), T(40, 296), T(40, 346), T(-40, 346)]);
    const hc = T(14, 402);
    const head = rrect(hc, L + (pose.tilt == null ? 10 : pose.tilt), 124, 158, 20, 'head');

    const body = [...legs[1].parts, ...arms[1].parts, neck, { t: 'g', items: torso }, ...arms[0].parts, ...legs[0].parts, head];
    const pts = [];
    const collect = (sh) => {
      if (sh.t === 'p') pts.push(...sh.pts);
      else if (sh.t === 'c') pts.push([sh.c[0] - sh.r, sh.c[1] - sh.r], [sh.c[0] + sh.r, sh.c[1] + sh.r]);
      else if (sh.t === 'rr') { const r = Math.hypot(sh.w, sh.h) / 2; pts.push([sh.c[0] - r * 0.8, sh.c[1] - r * 0.8], [sh.c[0] + r * 0.8, sh.c[1] + r * 0.8]); }
      else if (sh.t === 'r') pts.push([sh.x0, sh.y0], [sh.x1, sh.y1]);
      else if (sh.t === 'l') pts.push(sh.a, sh.b);
      else if (sh.t === 'g') sh.items.forEach(collect);
    };
    body.forEach(collect);
    // 바닥: 몸에서 가장 낮은 점(발바닥 등). 공중 동작은 air 만큼 더 내린다.
    const footLow = (k) => Math.max(...legs[k].foot.map((p) => p[1]));
    const bodyG = Math.max(...pts.map((p) => p[1]));
    const c = {
      T, H, f, u, L, arms, legs, g: bodyG + (pose.air || 0), bodyG, footLow,
      hand: (k = 0) => arms[k].w, grip: (k = 0) => arms[k].h,
      torsoBack: (y) => T(-116, y), torsoFront: (y) => T(116, y),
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
    return { shapes: [...back, ...body, ...front], bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), c.g] };
  }

  function emit(sh, F) {
    const fl = ` filter="url(#${F})"`;
    if (sh.t === 'p') return `<path d="M${sh.pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L')}Z" fill="${sh.fill}"${fl}/>`;
    if (sh.t === 'c') return `<circle cx="${n1(sh.c[0])}" cy="${n1(sh.c[1])}" r="${sh.r}" fill="${sh.fill}"${fl}/>`;
    if (sh.t === 'r') return `<rect x="${n1(sh.x0)}" y="${n1(sh.y0)}" width="${n1(sh.x1 - sh.x0)}" height="${n1(sh.y1 - sh.y0)}" rx="${sh.rx}" fill="#fff"${fl}/>`;
    if (sh.t === 'l') return `<path d="M${n1(sh.a[0])} ${n1(sh.a[1])}L${n1(sh.b[0])} ${n1(sh.b[1])}" stroke="#222" stroke-width="${sh.w}" stroke-linecap="round"/>`;
    if (sh.t === 'g') return `<g${fl}>${sh.items.map((x) => emit(x, null).replace(/ filter="url\(#null\)"/, '')).join('')}</g>`;
    if (sh.t === 'rr') {
      const g = `<g transform="translate(${n1(sh.c[0])} ${n1(sh.c[1])}) rotate(${n1(sh.rot)})">`;
      const r = `<rect x="${-sh.w / 2}" y="${-sh.h / 2}" width="${sh.w}" height="${sh.h}" rx="${sh.rx}" fill="#fff"${fl}/>`;
      const eyes = sh.extra === 'head' ? `<circle cx="-28" cy="-14" r="12.2" fill="#000"${fl}/><circle cx="33" cy="-14" r="12.2" fill="#000"${fl}/>` : '';
      return g + r + eyes + '</g>';
    }
    return '';
  }

  // ---------- 소품 ----------
  const legsTo = (x0, x1, y, g, w = 30) => [box(x0 + 14, y, x0 + 14 + w, g, 4), box(x1 - 14 - w, y, x1 - 14, g, 4)];
  const bench = (x0, x1, top, g, th = 48) => [...legsTo(x0, x1, top + th - 4, g), box(x0, top, x1, top + th, 10)];
  // 몸통 뒤(등) 쪽 패드: 몸통 축 y0..y1 구간, 두께 46, 가운데에서 바닥까지 기둥
  function backPad(c, y0, y1, g) {
    const p = [c.T(-116, y0), c.T(-116, y1), c.T(-164, y1), c.T(-164, y0)];
    const mid = [(p[2][0] + p[3][0]) / 2, (p[2][1] + p[3][1]) / 2];
    const low = Math.max(p[2][1], p[3][1]);
    return [box(mid[0] - 16, Math.min(mid[1], low) , mid[0] + 16, g, 4), poly(p)];
  }
  function chestPad(c, y0, y1, g) {
    const p = [c.T(116, y0), c.T(116, y1), c.T(164, y1), c.T(164, y0)];
    const lowP = p[2][1] > p[3][1] ? p[2] : p[3];
    return [box(lowP[0] - 16, lowP[1] - 10, lowP[0] + 16, g, 4), poly(p)];
  }
  const seatUnder = (c, g) => { const y = Math.max(c.T(-70, 0)[1], c.T(70, 0)[1]); return [box(c.H[0] - 150, y, c.H[0] + 120, g, 10)]; };
  function pullbar(c) {
    const b = c.hand(0), g = b[1] + 1180;
    return { g, back: [box(b[0] - 300, b[1] - 34, b[0] + 40, b[1] - 4, 6), box(b[0] - 300, b[1] - 34, b[0] - 268, g, 4)], front: [disc(b, 17, '#000')] };
  }
  function dipbar(c) {
    const b = c.hand(0), g = b[1] + 640;
    return { g, back: [box(b[0] - 18, b[1], b[0] + 18, g, 4)], front: [disc(b, 18, '#000')] };
  }
  const cable = (c, to, k = 0) => ({ back: [line(c.hand(k), to), disc(to, 22, '#000'), box(to[0] - 20, to[1] - 40, to[0] + 20, c.g, 4)] });

  // ---------- 자세 ----------
  const ST = { L: 0, ua: 5, fa: 5, th: 4, sh: -3, ft: 85 };
  const S = (o) => Object.assign({}, ST, o);
  const SEAT = { th: 88, sh: 0, ft: 85 };
  const LIE = { L: -90, th: 90, sh: 0, ft: 85 };
  const benchUnderBack = (c) => ({ back: backPad(c, -40, 330, c.g) });
  const curl = (hand) => ({ a: S({ ua: 5, fa: 51, hand }), b: S({ ua: 5, fa: 123, hand }) });
  const hang = { L: 0, ua: 178, fa: 178, th: 8, sh: -25, ft: 60 };
  const pushA = { L: 84, ua: 0, fa: 0, th: -84, sh: -84, ft: 0 };
  const pushB = { L: 90, ua: -50, fa: 8, th: -90, sh: -90, ft: 0 };
  const squatB = { th: 95, sh: -26, ft: 85 };
  const splitA = { th: [14, -22], sh: [-4, -16], ft: [85, 10] };
  const splitB = { th: [86, -2], sh: [-8, -86], ft: [85, 0] };
  const boxAt = (c, dx, h, under) => {
    const x = c.legs[0].an[0] + dx;
    return under ? { g: c.bodyG + h, back: [box(x - 170, c.bodyG, x + 170, c.bodyG + h, 12)] } : { back: [box(x, c.g - h, x + 300, c.g, 12)] };
  };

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
      a: { L: -4, ua: 176, fa: 178, ...SEAT, hand: ['bar', null], props: (c) => ({ back: [...seatUnder(c, c.g), ...cable(c, [c.H[0] + 40, c.H[1] - 1050]).back] }) },
      b: { L: -12, ua: -14, fa: 168, ...SEAT, hand: ['bar', null], props: (c) => ({ back: [...seatUnder(c, c.g), ...cable(c, [c.H[0] + 40, c.H[1] - 1050]).back] }) },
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
      a: S({ L: 14, ua: -150, fa: -160, th: [16, -10], sh: [-4, -10], hand: ['bar', null], props: (c) => cable(c, [c.H[0] - 520, c.H[1] - 900]) }),
      b: S({ L: 20, ua: 55, fa: 72, th: [16, -10], sh: [-4, -10], hand: ['bar', null], props: (c) => cable(c, [c.H[0] - 520, c.H[1] - 900]) }),
    },
    dips: { a: { L: 10, ua: 0, fa: 0, th: 16, sh: -70, ft: 20, props: dipbar }, b: { L: 26, ua: -64, fa: 6, th: 16, sh: -70, ft: 20, props: dipbar } },
    db_shoulder_press: {
      a: { L: -3, ua: 70, fa: 172, ...SEAT, hand: 'db', props: (c) => ({ back: seatUnder(c, c.g) }) },
      b: { L: -3, ua: 178, fa: 178, ...SEAT, hand: 'db', props: (c) => ({ back: seatUnder(c, c.g) }) },
    },
    ohp: { a: S({ L: -3, ua: 34, fa: 172, hand: 'bb' }), b: S({ L: -3, ua: 178, fa: 178, hand: 'bb' }) },
    lateral_raise: { a: S({ ua: 8, fa: 12, hand: 'db' }), b: S({ ua: 88, fa: 94, hand: 'db' }) },
    db_curl: curl('db'),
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
      a: S({ ua: -40, fa: 160, props: (c) => ({ front: [disc(c.T(-60, 282), 62)] }) }),
      b: { L: 40, ua: -40, fa: 160, ...squatB, props: (c) => ({ front: [disc(c.T(-60, 282), 62)] }) },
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
      a: { L: -55, ua: 70, fa: 80, th: 128, sh: 10, ft: 85, props: (c) => { const p = c.torsoBack(250); return { back: bench(p[0] - 200, p[0] + 40, p[1], c.g), front: [disc(c.T(150, 30), 62)] }; } },
      b: { L: -90, ua: 80, fa: 84, th: 96, sh: 0, ft: 85, props: (c) => { const p = c.torsoBack(250); return { back: bench(p[0] - 200, p[0] + 40, p[1], c.g), front: [disc(c.T(150, 30), 62)] }; } },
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
    plank: { a: { L: 80, ua: 0, fa: 90, th: -80, sh: -80, ft: 0 }, b: { L: 82, ua: 0, fa: 0, th: -82, sh: -82, ft: 0 } },
    hanging_leg_raise: { a: { ...hang, th: 0, sh: 0, ft: 70, props: pullbar }, b: { ...hang, L: -6, th: 96, sh: 96, ft: 170, props: pullbar } },
    russian_twist: { a: { L: -40, ua: 70, fa: 48, th: 126, sh: 80, ft: 120, hand: ['db', null] }, b: { L: -40, ua: 112, fa: 132, th: 126, sh: 80, ft: 120, hand: ['db', null] } },
    farmer_carry: {
      a: { L: 0, ua: 0, fa: 0, th: [22, -18], sh: [0, -30], ft: [85, 60], hand: 'db' },
      b: { L: 0, ua: 0, fa: 0, th: [-18, 22], sh: [-30, 0], ft: [60, 85], hand: 'db' },
    },
    shrug: { a: S({ ua: 0, fa: 0, hand: 'db' }), b: S({ ua: 0, fa: 0, hand: 'db', shrug: 44 }) },
  };

  let uid = 0;
  const VW = 320, VH = 180;
  function render(a, b, opts = {}) {
    const A = build(a), B = b ? build(b) : null;
    const dims = (P) => [P.bbox[2] - P.bbox[0], P.bbox[3] - P.bbox[1]];
    const fit = (w, h) => Math.min(...[A, B].filter(Boolean).map((P) => { const [pw, ph] = dims(P); return Math.min(w / pw, h / ph); }));
    // 나란히(왼쪽 시작 → 오른쪽 끝) 또는 누운 동작처럼 넓으면 위아래로 쌓는다
    let cells, s;
    if (!B) { s = fit(VW - 40, VH - 14); cells = [[A, VW / 2, VH - 7]]; }
    else {
      const side = fit(VW / 2 - 14, VH - 14), stack = fit(VW - 24, VH / 2 - 10);
      if (stack > side * 1.25) { s = stack; cells = [[A, VW / 2, VH / 2 - 5], [B, VW / 2, VH - 5]]; }
      else { s = side; cells = [[A, VW * 0.26, VH - 7], [B, VW * 0.74, VH - 7]]; }
    }
    const id = 'wf' + (++uid);
    // 디자인의 drop-shadow(2px 4px 4px .35) 를 카드 크기에 맞춘 값(화면 px 기준)
    const k = 1 / s;
    let out = `<svg viewBox="0 0 ${VW} ${VH}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"${opts.faded ? ' opacity=".7"' : ''}><defs><filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="${n1(0.9 * k)}" dy="${n1(1.7 * k)}" stdDeviation="${n1(1.2 * k)}" flood-color="#000" flood-opacity=".42"/></filter></defs>`;
    for (const [P, cx, base] of cells) {
      const bx = (P.bbox[0] + P.bbox[2]) / 2;
      out += `<g transform="translate(${n1(cx - bx * s)} ${n1(base - P.bbox[3] * s)}) scale(${s.toFixed(4)})">${P.shapes.map((x) => emit(x, id)).join('')}</g>`;
    }
    return out + '</svg>';
  }

  window.exerciseSVG = function (id, opts) {
    const p = POSES[id];
    return p ? render(p.a, p.b, opts) : render(ST, null, opts);
  };
  window.exercisePoseIds = Object.keys(POSES);
})();
