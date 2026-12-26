// 캠 관절(MediaPipe Pose 33점)로 반복 수를 센다. 화면(index.html)과 테스트(node)가 같이 쓰는 순수 계산: 그리기·DOM 없음.
// 운동마다 규칙 하나: 신호(관절 각도 등)가 시작값 A → 목표값 B 까지 갔다가 A 로 돌아와야 1회.
//   진행도 p = (v-A)/(B-A), p<=0 = 시작 자세(끝까지 폄/내림), p>=1 = 목표까지 감.
//   at 'peak' = B 에 닿을 때 셈(당기기·들기), 'back' = A 로 돌아올 때 셈(앉기·내려가기).
//   B 에 못 미치고 돌아서면 세지 않고 more("좀 더 …하세요!"), A 까지 안 돌아오고 다시 가면 full 문구.
// 각도는 월드 좌표(m, 3D)로 재서 옆·앞 어느 쪽에서 찍어도 되고, 들림(rise)·좌우 이동(sway)만 화면 좌표로 잰다.
(function (root) {
  'use strict';
  const DEG = 180 / Math.PI, VIS = 0.5;
  const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const between = (a, b) => { const l = len(a) * len(b); return l ? Math.acos(Math.max(-1, Math.min(1, dot(a, b) / l))) * DEG : null; };
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2 });

  // ---------- 한 장면의 신호 ----------
  // w = 월드 관절, m = 화면 관절(0..1), W·H = 영상 크기. 안 보이는 관절이 들어간 값은 null. [왼쪽, 오른쪽] 또는 숫자 하나.
  function signals(w, m, W, H) {
    const seen = (i) => { const q = m[i]; return !!q && (q.visibility == null || q.visibility >= VIS) && q.x > -0.03 && q.x < 1.03 && q.y > -0.03 && q.y < 1.03; };
    const P = (i) => (seen(i) ? w[i] : null);
    const ang = (a, b, c) => { const p = P(a), q = P(b), r = P(c); return p && q && r ? between(sub(p, q), sub(r, q)) : null; };
    const LR = (f) => [f(0), f(1)]; // 0 = 왼쪽(홀수 번호), 1 = 오른쪽
    const s = {};
    s.elbow = LR((k) => ang(11 + k, 13 + k, 15 + k));
    s.knee = LR((k) => ang(23 + k, 25 + k, 27 + k));
    s.hip = LR((k) => ang(11 + k, 23 + k, 25 + k));   // 몸통 - 허벅지
    s.leg = LR((k) => ang(11 + k, 23 + k, 27 + k));   // 몸통 - 발목(편 다리, 몸 일직선)
    s.arm = LR((k) => ang(23 + k, 11 + k, 13 + k));   // 몸통 - 위팔: 0 옆구리, 90 수평, 180 머리 위
    s.wrist = LR((k) => { const a = P(15 + k), b = P(19 + k); if (!a || !b) return null; const h = sub(b, a), l = len(h); return l ? Math.asin(-h[1] / l) * DEG : null; }); // 손이 들린 각도: 아래 -, 위 +
    // 손목 높이: 어깨보다 얼마나 위인가(팔 길이 대비). -1 늘어뜨림, 0 어깨 높이, 1 머리 위로 다 폄
    s.reach = LR((k) => { const a = P(11 + k), b = P(13 + k), c = P(15 + k); if (!a || !b || !c) return null; const l = len(sub(b, a)) + len(sub(c, b)); return l ? (a.y - c.y) / l : null; });
    const ls = P(11), rs = P(12), lh = P(23), rh = P(24), sh = ls && rs ? mid(ls, rs) : ls || rs, hp = lh && rh ? mid(lh, rh) : lh || rh;
    s.tilt = sh && hp ? between(sub(sh, hp), [0, -1, 0]) : null; // 몸통이 선 자세에서 기운 정도: 0 서 있음, 90 누움·엎드림
    const e = [P(13), P(14)], k = [P(25), P(26)];
    s.spread = ls && rs && e[0] && e[1] ? between(sub(e[0], ls), sub(e[1], rs)) : null;     // 두 위팔 사이
    s.legs = lh && rh && k[0] && k[1] ? between(sub(k[0], lh), sub(k[1], rh)) : null;        // 두 허벅지 사이
    s.cross = s.hip[0] != null && s.hip[1] != null ? s.hip[0] - s.hip[1] : null;             // 번갈아 당기는 다리
    s.split = s.cross == null ? null : Math.abs(s.cross);
    const wr = P(15) && P(16) ? mid(P(15), P(16)) : P(15) || P(16);
    s.twist = null;
    if (ls && rs && lh && rh && wr) { const ax = sub(lh, rh), l = len(ax); if (l) s.twist = dot(sub(wr, mid(ls, rs)), ax) / l / (len(sub(ls, rs)) || 1); }
    const ears = [P(7), P(8)].filter(Boolean);
    s.neck = null;
    if (ears.length && sh && hp) { const er = ears.length > 1 ? mid(ears[0], ears[1]) : ears[0], up = sub(sh, hp), l = len(up); if (l) s.neck = dot(sub(er, sh), up) / l / l; } // 귀 - 어깨 거리(몸통 대비)
    // 화면 좌표(픽셀): 몸이 얼마나 떠올랐나·옆으로 갔나. 크기는 몸통 길이로 나눈다(scale)
    const I = (i) => (seen(i) ? { x: m[i].x * W, y: m[i].y * H, z: 0 } : null);
    const a = I(11), b = I(12), c = I(23), d = I(24), ish = a && b ? mid(a, b) : a || b, ihp = c && d ? mid(c, d) : c || d;
    s.body = ish && ihp ? { x: ihp.x, y: (ish.y + ihp.y) / 2, px: Math.hypot(ish.x - ihp.x, ish.y - ihp.y) } : null;
    // 화면에서 몸통이 짧아 보여도(앞으로 숙임·정면) 크기를 알 수 있게 월드 길이로 되돌린다
    if (s.body) { const wl = len(sub(sh, hp)), pl = Math.hypot(sh.x - hp.x, sh.y - hp.y); s.body.px = pl > wl * 0.35 ? s.body.px * wl / pl : null; }
    // 엉덩이가 어깨-발목 선보다 얼마나 위인가(+)·아래인가(-). 옆에서 누운 자세일 때만
    s.sag = null;
    const an = [I(27), I(28)].filter(Boolean), ft = an.length > 1 ? mid(an[0], an[1]) : an[0];
    if (ish && ihp && ft) { const l = Math.hypot(ft.x - ish.x, ft.y - ish.y); if (Math.abs(ft.x - ish.x) > l * 0.7) s.sag = (ish.y + (ft.y - ish.y) * (ihp.x - ish.x) / (ft.x - ish.x) - ihp.y) / l; }
    const kn = [I(25), I(26)].filter(Boolean);
    s.kneeY = kn.length ? kn.reduce((t, q) => t + q.y, 0) / kn.length : null;
    return s;
  }

  // ---------- 규칙 ----------
  const R = {};
  const add = (ids, rule) => ids.split(' ').forEach((id) => { R[id] = rule; });
  const near = (v) => { const u = (Array.isArray(v) ? v : [v]).filter((x) => x != null); return u.length ? u : null; };
  const all = (v, f) => { const u = near(v); return !u || u.every(f); };
  const any = (v, f) => { const u = near(v); return !u || u.some(f); };
  // 자세 확인(form): 목표 쪽(p>0.5)에 있는 동안 대부분 틀리면 그 횟수는 세지 않고 이 문구
  const LINE = [(s) => any(s.leg, (v) => v >= 145), '몸을 일직선으로 펴세요!'];
  const STRAIGHT_ARM = [(s, k) => k == null ? all(s.elbow, (v) => v >= 115) : s.elbow[k] == null || s.elbow[k] >= 115, '팔을 좀 더 펴고 하세요!'];
  const PIN = [(s, k) => k == null ? all(s.arm, (v) => v <= 65) : s.arm[k] == null || s.arm[k] <= 65, '팔꿈치를 옆구리에 붙이세요!'];
  const LEGS_LONG = [(s) => any(s.knee, (v) => v >= 130), '무릎을 좀 더 펴고 하세요!'];
  const SOFT_KNEE = [(s) => any(s.knee, (v) => v >= 115), '무릎은 살짝만 굽히고 상체를 숙이세요!'];
  const OVERHEAD = [(s) => any(s.arm, (v) => v >= 105), '팔꿈치를 머리 옆으로 올리세요!'];
  const up = (s) => s.tilt == null || s.tilt < 55, flat = (s) => s.tilt == null || s.tilt > 50, leanish = (s) => s.tilt == null || s.tilt > 22;
  const UP = [up, '일어서서 준비하세요!'], FLAT = [flat, '운동 자세를 잡아 주세요!'], LEAN = [leanish, '운동 자세를 잡아 주세요!'];
  const HANG = [(s) => any(s.reach, (v) => v > -0.15), '손잡이를 잡고 준비하세요!'];
  const LOWER = '좀 더 내려가세요!', SIT = '좀 더 앉으세요!', STAND = '끝까지 일어나세요!', ARMS_OUT = '팔을 끝까지 펴세요!';

  // 밀기
  const push = { sig: 'elbow', A: 150, B: 110, at: 'back', more: LOWER, full: ARMS_OUT, gate: FLAT, form: LINE };
  add('push_up diamond_push_up decline_push_up deep_push_up wide_push_up close_grip_push_up ring_push_up', push);
  add('incline_push_up', { ...push, gate: LEAN });
  add('archer_push_up', { ...push, side: 'each' });
  add('pike_push_up', { ...push, form: null });
  const bench = { sig: 'elbow', A: 148, B: 108, at: 'back', more: '팔을 좀 더 내리세요!', full: ARMS_OUT };
  add('bench_press db_bench close_grip_bench smith_bench', { ...bench, gate: FLAT });
  add('incline_db_press incline_bench machine_chest_press', bench);
  add('db_floor_press', { ...bench, B: 112, gate: FLAT });
  add('jm_press skull_crusher', { ...bench, A: 150, B: 110, gate: FLAT, more: '팔꿈치를 좀 더 굽히세요!' });
  add('dips ring_dip bench_dip', { sig: 'elbow', A: 152, B: 105, at: 'back', more: LOWER, full: ARMS_OUT, gate: UP });
  const press = { sig: 'reach', A: 0.55, B: 0.88, at: 'peak', side: 'each', more: '팔을 머리 위로 좀 더 뻗으세요!', full: '어깨까지 좀 더 내리세요!', gate: UP };
  add('db_shoulder_press ohp arnold_press machine_shoulder_press', { ...press, side: 'mean' });
  add('kb_press', { ...press, uni: true });
  add('landmine_press', { ...press, A: 0.3, B: 0.62, uni: true });
  add('kb_snatch', { ...press, A: -0.45, uni: true, gate: null, full: '아래까지 좀 더 내리세요!' });
  add('kb_clean', { ...press, A: -0.6, B: -0.2, uni: true, more: '어깨까지 좀 더 끌어올리세요!', full: '아래까지 좀 더 내리세요!', gate: null });
  add('kb_swing', { sig: 'reach', A: -0.6, B: -0.18, at: 'peak', more: '가슴 높이까지 좀 더 올리세요!', full: '다리 사이로 좀 더 내리세요!' });
  add('pallof_press', { sig: 'elbow', A: 105, B: 148, at: 'peak', more: '팔을 좀 더 뻗으세요!', full: '가슴까지 당기세요!', gate: UP });
  // 어깨
  const raise = { sig: 'arm', A: 32, B: 74, at: 'peak', more: '팔을 좀 더 올리세요!', full: '팔을 끝까지 내리세요!', gate: UP, form: STRAIGHT_ARM };
  add('lateral_raise band_lateral_raise', raise);
  add('cable_lateral_raise', { ...raise, side: 'each', uni: true });
  add('front_raise', { ...raise, side: 'each' });
  add('lu_raise', { ...raise, A: 45, B: 138 });
  add('upright_row', { ...raise, B: 66, form: null, more: '팔꿈치를 좀 더 올리세요!' });
  add('incline_y_raise', { ...raise, sig: 'reach', A: -0.65, B: 0.35, gate: null });
  add('trx_y_raise', { ...raise, rel: 14, dir: 0, gate: null, more: '팔을 좀 더 들어 올리세요!' });
  add('prone_y_raise', { ...raise, rel: 13, dir: 0, form: null, gate: FLAT, more: '팔을 좀 더 들어 올리세요!' });
  const open = { sig: 'spread', A: 62, B: 118, at: 'peak', more: '팔을 좀 더 벌리세요!', full: '팔을 앞으로 끝까지 모으세요!' };
  add('rear_fly reverse_pec_deck band_pull_apart', open);
  add('db_fly', { ...open, at: 'back', B: 105, gate: FLAT, full: '팔을 끝까지 모으세요!' });
  add('cable_cross pec_deck', { ...open, A: 105, B: 52, more: '팔을 좀 더 모으세요!', full: '팔을 좀 더 벌리세요!' });
  // 당기기
  const row = { sig: 'elbow', A: 148, B: 112, at: 'peak', more: '팔꿈치를 좀 더 당기세요!', full: ARMS_OUT };
  add('inverted_row bb_row seated_cable_row band_row ring_row machine_row chest_supported_row pendlay_row face_pull band_face_pull', row);
  add('db_row', { ...row, side: 'each', uni: true });
  const pull = { sig: 'elbow', A: 146, B: 104, at: 'peak', more: '좀 더 올라가세요!', full: '팔을 끝까지 펴고 내려오세요!', gate: HANG };
  add('pull_up chin_up assisted_pull_up', pull);
  add('lat_pulldown', { ...pull, more: '가슴까지 좀 더 당기세요!', full: ARMS_OUT });
  add('straight_arm_pulldown', { sig: 'arm', A: 85, B: 38, at: 'peak', more: '좀 더 아래로 당기세요!', full: '팔을 좀 더 올리세요!' });
  add('db_pullover', { sig: 'arm', A: 108, B: 142, at: 'back', more: '팔을 머리 뒤로 좀 더 내리세요!', full: '가슴 위까지 올리세요!', gate: FLAT });
  add('scap_pull_up', { sig: 'neck', rel: 0.07, dir: 1, at: 'peak', more: '어깨를 좀 더 끌어내리세요!', full: '어깨 힘을 끝까지 푸세요!', gate: HANG });
  add('shrug', { sig: 'neck', rel: 0.07, dir: -1, at: 'peak', more: '어깨를 좀 더 올리세요!', full: '어깨를 끝까지 내리세요!', gate: UP });
  // 팔
  const curl = { sig: 'elbow', A: 132, B: 90, at: 'peak', side: 'each', more: '팔을 좀 더 굽혀 올리세요!', full: '팔을 끝까지 펴서 내리세요!', form: PIN };
  add('db_curl hammer_curl bb_curl cable_curl reverse_curl band_curl incline_db_curl zottman_curl', curl);
  add('concentration_curl', { ...curl, form: null, uni: true });
  add('preacher_curl', { ...curl, form: null });
  add('wrist_curl reverse_wrist_curl', { sig: 'wrist', rel: 26, dir: 1, at: 'peak', more: '손목을 좀 더 꺾어 올리세요!', full: '손목을 끝까지 내리세요!' });
  add('oh_tri_ext cable_oh_tri_ext', { sig: 'elbow', A: 146, B: 98, at: 'back', more: '팔꿈치를 좀 더 굽히세요!', full: ARMS_OUT, form: OVERHEAD });
  add('tri_pushdown band_pushdown', { sig: 'elbow', A: 105, B: 150, at: 'peak', more: ARMS_OUT, full: '팔꿈치를 좀 더 굽히세요!', form: PIN });
  add('kickback', { sig: 'elbow', A: 112, B: 150, at: 'peak', side: 'min', more: '팔을 뒤로 끝까지 펴세요!', full: '팔꿈치를 좀 더 굽히세요!' });
  // 다리
  const squat = { sig: 'knee', A: 155, B: 105, at: 'back', more: SIT, full: STAND };
  add('goblet_squat back_squat front_squat smith_squat hack_squat', squat);
  add('sumo_squat', { ...squat, A: 148, B: 112 });
  add('sissy_squat', { ...squat, more: '무릎을 좀 더 굽히세요!' });
  add('jump_squat', { ...squat, A: 150, B: 118 });
  add('leg_press', { ...squat, A: 148, more: '무릎을 좀 더 굽히세요!', full: '다리를 끝까지 미세요!' });
  // 두 무릎을 같이 굽히는 런지: 더 펴진 쪽을 본다(불가리안은 뒷무릎이 늘 굽어 있음)
  const lunge = { ...squat, side: 'min', B: 115, more: '좀 더 깊이 내려가세요!' };
  add('bulgarian_split split_squat_bw', lunge);
  add('walking_lunge reverse_lunge curtsy_lunge', { ...lunge, alt: true });
  add('lateral_lunge cossack_squat', { ...squat, side: 'max', A: 148, B: 112, alt: true });
  add('pistol_squat', { ...squat, side: 'max', uniBlock: true });
  add('step_up', { sig: 'rise', rel: 0.38, at: 'peak', more: '상자 위로 끝까지 올라서세요!', full: '바닥까지 내려오세요!', alt: true });
  const hinge = { sig: 'hip', A: 158, B: 126, at: 'back', more: '상체를 좀 더 숙이세요!', full: '끝까지 일어서세요!', form: SOFT_KNEE };
  add('rdl db_rdl2 good_morning cable_pull_through', hinge);
  add('db_rdl', { ...hinge, side: 'max', uniBlock: true, form: null });
  add('deadlift', { ...hinge, form: null, more: '바닥까지 좀 더 내려가세요!' });
  const bridge = { sig: 'hip', A: 146, B: 160, at: 'peak', more: '엉덩이를 좀 더 올리세요!', full: '엉덩이를 좀 더 내리세요!' };
  add('hip_thrust glute_bridge frog_pump', bridge);
  add('single_leg_bridge', { ...bridge, side: 'min', uniBlock: true });
  add('back_extension', { sig: 'hip', A: 128, B: 160, at: 'peak', more: '상체를 좀 더 올리세요!', full: '상체를 좀 더 내리세요!' });
  add('nordic_curl', { sig: 'knee', A: 108, B: 135, at: 'back', more: '몸을 좀 더 앞으로 내리세요!', full: '끝까지 올라오세요!' });
  add('leg_extension', { sig: 'knee', A: 108, B: 150, at: 'peak', more: '다리를 끝까지 펴세요!', full: '다리를 좀 더 내리세요!' });
  add('leg_curl', { sig: 'knee', A: 148, B: 98, at: 'peak', more: '다리를 좀 더 당기세요!', full: '다리를 끝까지 펴세요!' });
  add('seated_leg_curl', { sig: 'knee', A: 145, B: 105, at: 'peak', more: '다리를 좀 더 당기세요!', full: '다리를 끝까지 펴세요!' });
  add('band_kickback cable_kickback', { sig: 'legs', A: 14, B: 34, at: 'peak', more: '다리를 좀 더 뒤로 차세요!', full: '다리를 제자리로 내리세요!', uniBlock: true });
  add('hip_abduction', { sig: 'legs', rel: 28, dir: 1, at: 'peak', more: '다리를 좀 더 벌리세요!', full: '다리를 끝까지 모으세요!' });
  const calf = { sig: 'rise', rel: 0.085, at: 'peak', more: '뒤꿈치를 좀 더 올리세요!', full: '뒤꿈치를 끝까지 내리세요!' };
  add('calf_raise machine_calf_raise', { ...calf, gate: UP, form: LEGS_LONG });
  add('single_leg_calf_raise', { ...calf, uniBlock: true });
  add('seated_calf_raise', { ...calf, sig: 'kneeRise' });
  // 점프
  const jump = { sig: 'rise', rel: 0.2, at: 'peak', more: '좀 더 높이 뛰세요!', full: '바닥에 끝까지 내려오세요!' };
  add('box_jump', { ...jump, rel: 0.4, gap: 0.8 });
  add('depth_jump', { ...jump, dir: -1, rel: 0.35, at: 'back', more: '상자에서 내려와 뛰세요!', full: '상자 위로 다시 올라가세요!' });
  add('tuck_jump', { ...jump, sig: 'hip', rel: 0, A: 150, B: 112, gap: 0.7, more: '무릎을 가슴까지 좀 더 당기세요!', full: STAND });
  add('pogo_hops', { ...jump, rel: 0.09 });
  add('broad_jump', { ...squat, A: 138, B: 120, gap: 1.5, more: '무릎을 좀 더 굽혔다가 멀리 뛰세요!' });
  add('burpee', { sig: 'tilt', A: 30, B: 58, at: 'back', more: '바닥까지 엎드리세요!', full: STAND });
  add('turkish_getup', { sig: 'tilt', A: 25, B: 65, at: 'back', more: '바닥까지 누우세요!', full: STAND, uniBlock: true });
  // 코어
  add('crunch', { sig: 'hip', rel: 14, dir: -1, at: 'peak', more: '상체를 좀 더 말아 올리세요!', full: '등을 끝까지 내리세요!', gate: LEAN });
  add('cable_crunch', { sig: 'hip', rel: 28, dir: -1, at: 'peak', more: '상체를 좀 더 말아 내리세요!', full: '상체를 끝까지 세우세요!' });
  const legup = { sig: 'leg', A: 155, B: 115, at: 'peak', more: '다리를 좀 더 올리세요!', full: '다리를 끝까지 내리세요!' };
  add('hanging_leg_raise', { ...legup, gate: HANG });
  add('toes_to_bar', { ...legup, B: 72, gate: HANG, more: '발끝을 바까지 좀 더 올리세요!' });
  add('lying_leg_raise', { ...legup, gate: FLAT });
  add('superman', { sig: 'hip', rel: 11, dir: 0, at: 'peak', more: '팔과 다리를 좀 더 들어 올리세요!', full: '바닥까지 내리세요!', gate: FLAT });
  add('ab_wheel', { sig: 'arm', A: 98, B: 135, at: 'back', more: '좀 더 앞으로 밀고 나가세요!', full: '무릎 쪽으로 끝까지 당기세요!' });
  // 번갈아(두 쪽이 갈마들 때마다 1회)
  add('russian_twist', { zig: 'twist', T: 0.42, more: '몸통을 옆으로 좀 더 돌리세요!' });
  add('bicycle_crunch', { zig: 'cross', T: 40, more: '무릎을 가슴까지 좀 더 당기세요!' });
  add('mountain_climber', { zig: 'cross', T: 42, more: '무릎을 가슴까지 좀 더 당기세요!', gate: LEAN });
  add('dead_bug', { sig: 'split', A: 12, B: 40, at: 'peak', more: '다리를 좀 더 멀리 뻗으세요!', full: '다리를 다시 모으세요!', gate: FLAT, alt: true });
  add('skater_jump', { zig: 'sway', T: 0.35, more: '옆으로 좀 더 멀리 뛰세요!' });
  add('sprint', { zig: 'sway', T: 0.7, more: '좀 더 멀리 달리세요!' });
  add('woodchopper', { sig: 'reach', A: 0.25, B: -0.35, at: 'peak', more: '팔을 끝까지 내리찍으세요!', full: '팔을 머리 위까지 올리세요!', uniBlock: true });

  // 버티기·시간: 자세가 맞는 동안만 초가 간다
  const first = (v) => { const u = near(v); return u ? u.reduce((a, b) => a + b, 0) / u.length : null; };
  const standing = (s) => (s.tilt == null || s.tilt > 45 ? '일어서서 하세요!' : null);
  const H = {};
  const plank = (s) => { if (s.tilt == null || s.tilt < 50) return '플랭크 자세를 잡으세요!'; return s.sag == null ? null : s.sag < -0.03 ? '엉덩이를 좀 더 올리세요!' : s.sag > 0.16 ? '엉덩이를 좀 더 내리세요!' : null; };
  H.plank = plank; H.side_plank = plank; H.copenhagen_plank = plank;
  H.wall_sit = (s) => { const k = first(s.knee); return k == null || k > 118 ? '좀 더 앉으세요!' : s.tilt > 35 ? '등을 벽에 붙이세요!' : null; };
  H.hollow_hold = (s) => { const l = first(s.leg); return s.tilt < 40 ? '바닥에 누우세요!' : l != null && l < 100 ? '다리를 좀 더 펴세요!' : null; };
  H.l_sit = (s) => { const l = first(s.leg); return l == null || l > 122 ? '다리를 좀 더 올리세요!' : null; };
  H.bear_crawl = (s) => (s.tilt == null || s.tilt < 45 ? '네 발로 엎드리세요!' : null);
  H.farmer_carry = H.suitcase_carry = H.jump_rope = standing;
  H.high_knees = (s, mem, t) => { // 최근 1.2초 안에 무릎이 충분히 올라왔는지
    const v = (near(s.hip) || []).reduce((a, b) => Math.min(a, b), 180);
    if (v <= 125) mem.t = t; else if (mem.t == null) mem.t = t - 0.6;
    return standing(s) || (t - mem.t > 1.2 ? '무릎을 좀 더 올리세요!' : null);
  };

  const ARM_SIG = ['elbow', 'arm', 'reach', 'wrist', 'spread', 'twist'], ARM_VIS = '팔이 다 보이게 서 주세요!', BODY_VIS = '몸 전체가 보이게 조금 뒤로 가세요!';

  // "10" "8-12" "8/leg" "30s" "1 min" → {n, time, per}
  function parse(reps) {
    const m = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s*(.*)$/.exec(String(reps == null ? '' : reps));
    if (!m) return { n: 0, time: false, per: false };
    const tail = m[3].toLowerCase(), n = +(m[2] || m[1]);
    if (/^m(in|$)/.test(tail)) return { n: n * 60, time: true, per: false };
    return { n, time: /^(s|sec|초)/.test(tail) && !/^side/.test(tail), per: /leg|side|arm|each|쪽/.test(tail) };
  }

  // 한 쪽(또는 양쪽 합친) 신호의 상태: 0 = A 쪽에 있다가 B 로 가는 중, 1 = B 에 닿고 A 로 돌아오는 중
  function machine(rule) {
    let st = null, ext = 0, low = 0, bad = 0, tot = 0, last = -9, since = 0, warned = false;
    return {
      get n() { return this.count; }, count: 0, p: 0, get st() { return st; },
      // → null | {ev:'rep'} | {ev:'miss', cue} | {hint: cue}
      step(p, ok, t) {
        this.p = p;
        if (st == null) { // 첫 자세: 시작점이나 끝점에 있어야 센다
          if (p <= 0) { st = 0; ext = low = p; } else if (p >= 1) { st = 1; ext = p; }
          since = t; return null;
        }
        if (p > 0.5) { tot++; if (ok) bad++; }
        const count = () => {
          const f = tot > 2 && bad / tot > 0.6 ? ok || this.why : null; tot = bad = 0;
          if (f) return { ev: 'miss', cue: f };
          if (t - last < (rule.gap || 0.4)) return null;
          last = t; this.count++; return { ev: 'rep' };
        };
        if (ok) this.why = ok;
        if (st === 0) {
          if (p < low && ext <= 0.08) low = p;
          if (p > ext) { ext = p; if (p < 1) since = t; }
          if (p >= 1) { st = 1; ext = p; since = t; warned = false; return rule.at === 'peak' ? count() : null; }
          if (p <= 0.05) { // 돌아옴: 꽤 갔거나, 조금 갔어도 움직인 폭이 크면 덜 한 것
            const h = ext, far = h >= 0.25 || (h >= 0.08 && h - low >= 0.6); ext = p; since = t; tot = bad = 0; const w = warned; warned = false; if (h > 0.05) low = p; if (far && !w) return { ev: 'miss', cue: rule.more }; return null; }
          if (ext >= 0.35 && p < ext - 0.25) { ext = p; const w = warned; warned = true; return w ? null : { ev: 'miss', cue: rule.more }; }
          if (p >= 0.35 && t - since > 0.9) return { hint: rule.more };
        } else {
          if (p < ext) { ext = p; since = t; }
          if (p <= 0) { st = 0; ext = low = p; since = t; warned = false; const r = rule.at === 'back' ? count() : null; if (rule.at === 'peak') tot = bad = 0; return r; }
          if (ext < 0.65 && p > ext + 0.25) { ext = p; const w = warned; warned = true; return w && p < 1 ? null : { ev: 'miss', cue: rule.full }; }
          if (p >= 0.95) { ext = p; since = t; warned = false; }
          if (ext < 0.65 && t - since > 1.1) return { hint: rule.full };
        }
        return null;
      },
    };
  }

  // 번갈아 하는 운동: v 가 +T, -T 를 갈마들 때마다 1회
  function zigzag(rule) {
    let side = 0, hi = 0, warned = 0;
    return {
      count: 0, p: 0,
      step(v, ok, t) {
        const a = v / rule.T; this.p = Math.min(1, Math.abs(a));
        const s = a >= 1 ? 1 : a <= -1 ? -1 : 0;
        if (s && s !== side) { side = s; hi = 0; warned = 0; this.count++; return { ev: 'rep' }; }
        const g = side ? -side * a : Math.abs(a); // 다음에 가야 할 쪽으로 간 정도
        if (g > hi) hi = g;
        if (hi >= 0.4 && hi < 1 && g < hi - 0.3) { hi = Math.max(0, g); if (t - warned > 1) { warned = t; return { ev: 'miss', cue: rule.more }; } }
        return null;
      },
    };
  }

  // 떨림 거르기: 최근 0.15초(많아야 3장) 가운데 값 → 시간에 맞춘 지수 평균(약 60ms)
  function smoother() {
    const buf = []; let v = null, last = 0;
    return (x, t) => {
      if (v == null || t - last > 0.6) { buf.length = 0; v = null; }
      buf.push([t, x]); while (buf.length > 3 || t - buf[0][0] > 0.15) buf.shift();
      const md = buf.length < 3 ? x : buf.map((q) => q[1]).sort((a, b) => a - b)[1];
      v = v == null ? md : v + (md - v) * (1 - Math.exp(-(t - last) / 0.06)); last = t;
      return v;
    };
  }

  function counter(id, reps) {
    const q = parse(reps), hold = H[id], rule = R[id];
    const time = q.time || !!hold || !rule;
    const uni = !!rule && !time && (q.per || rule.uni || rule.uniBlock) && !(rule.alt || rule.zig);
    const target = time ? q.n : q.per && rule && (rule.alt || rule.zig) ? q.n * 2 : q.n;
    const each = !!rule && rule.side === 'each';
    const ms = time ? [] : rule.zig ? [zigzag(rule)] : each ? [machine(rule), machine(rule)] : [machine(rule)];
    const sm = {}, smooth = (k, x, t) => (sm[k] = sm[k] || smoother())(x, t);
    let cue = '', kind = '', until = 0, prevT = null, lostAt = null, readyAt = null, ready = false, secs = 0, badAt = null, base = null, win = [], scale = null, sway = null, mem = {}, over = false, waitAt = null, hintT = 0;
    const say = (c, k, t, d = 2.4) => { cue = c; kind = k; until = t + d; };

    // 규칙의 신호를 진행도로. 값이 없으면 null
    const prog = (v) => {
      if (v == null) return null;
      if (rule.rel) { if (base == null) return null; const d = v - base; return ((rule.dir === 0 ? Math.abs(d) : rule.dir === -1 ? -d : d) / rule.rel - 0.25) / 0.75; }
      return (v - rule.A) / (rule.B - rule.A);
    };
    const raw = (s) => {
      if (rule.sig === 'rise' || rule.sig === 'kneeRise' || rule.zig === 'sway') {
        if (!s.body) return null;
        if (s.body.px && (scale == null || !ready)) scale = scale == null ? s.body.px : scale + (s.body.px - scale) * 0.1;
        if (!scale) return null;
        if (rule.zig) { const x = s.body.x / scale; return x; }
        const y = rule.sig === 'rise' ? s.body.y : s.kneeY;
        return y == null ? null : -y / scale; // 위로 갈수록 큼
      }
      return s[rule.sig || rule.zig];
    };

    const sum = () => ms.reduce((a, m) => a + m.count, 0);
    // 보여 줄 숫자. 한쪽씩 하는 운동은 지금 쪽 숫자이고 part 1·2 = 첫 번째·두 번째 쪽
    function shown() {
      if (time) return { n: Math.floor(secs + 1e-6), goal: target, part: 0 };
      const hi = Math.max(...ms.map((m) => m.count)), lo = Math.min(...ms.map((m) => m.count));
      if (!uni || !target) return { n: over ? target : hi, goal: target, part: 0 };
      if (each) return hi >= target ? { n: Math.min(lo, target), goal: target, part: 2 } : { n: hi, goal: target, part: 1 };
      return hi >= target ? { n: over ? target : hi - target, goal: target, part: 2 } : { n: hi, goal: target, part: 1 };
    }

    function push(w, m, t, W = 1, Hh = 1) {
      const out = (ev) => { const s = shown(); return { ev: ev || null, ...s, time, ready, p: time ? 0 : Math.max(0, Math.min(1, Math.max(...ms.map((x) => x.p)))), cue: t < until ? cue : '', kind: t < until ? kind : '', done: over }; };
      const dt = prevT == null ? 0 : Math.min(0.25, Math.max(0, t - prevT)); prevT = t;
      if (over) return out();
      const s = w && m ? signals(w, m, W, Hh) : null;
      const gone = (c) => { if (lostAt == null) lostAt = t; if (t - lostAt > 0.8) say(c, 'vis', t, 0.4); readyAt = null; return out(); };
      if (!s) return gone(BODY_VIS);

      if (time) {
        if (s.tilt == null) return gone(BODY_VIS);
        lostAt = null;
        const why = hold ? hold(s, mem, t) : null;
        if (why) { if (badAt == null) badAt = t; if (t - badAt > 0.5 || secs === 0) { say(why, 'form', t, 0.4); return out(); } }
        else { badAt = null; ready = true; }
        const b = Math.floor(secs); secs += dt;
        if (target && secs >= target) { over = true; return out('done'); }
        return out(Math.floor(secs) > b ? 'tick' : null);
      }

      if (rule.gate && !rule.gate[0](s)) {
        if (badAt == null) badAt = t;
        if (t - badAt > 0.6) { say(rule.gate[1], 'form', t, 0.4); readyAt = null; }
        return out();
      }
      badAt = null;
      let v = raw(s);
      const pair = Array.isArray(v);
      if (pair ? v[0] == null && v[1] == null : v == null) return gone(ARM_SIG.includes(rule.sig || rule.zig) ? ARM_VIS : BODY_VIS);
      if (pair && rule.side === 'min' && (v[0] == null || v[1] == null)) return gone(BODY_VIS); // 두 다리를 다 봐야 하는 운동
      lostAt = null;
      v = pair ? v.map((x, i) => (x == null ? null : smooth(i, x, t))) : smooth('v', v, t);
      if (rule.zig === 'sway') { sway = sway == null ? v : sway + (v - sway) * (1 - Math.exp(-dt / 2.5)); v -= sway; }
      // 기준 자세에서 얼마나 바뀌었나로 재는 운동: 0.6초 가만히 있을 때의 값이 기준, 쉬는 자세에 있을 때만 천천히 따라감
      if (rule.rel) {
        const u = pair ? first(v) : v;
        if (base == null) {
          win.push([t, u]); win = win.filter((x) => t - x[0] <= 0.6);
          const a = win.map((x) => x[1]);
          if (win.length >= 4 && t - win[0][0] > 0.45 && Math.max(...a) - Math.min(...a) < rule.rel * 0.3) base = a.reduce((x, y) => x + y, 0) / a.length;
          else { if (waitAt == null) waitAt = t; if (t - waitAt > 1) say('시작 자세로 잠깐 멈추세요!', 'ready', t, 0.4); return out(); }
        } else if (Math.abs(u - base) < rule.rel * 0.25) base += (u - base) * (1 - Math.exp(-dt / 1.5));
        v = u;
      }
      let ps;
      if (rule.zig) ps = [v];
      else if (rule.rel || !pair) ps = [prog(v)];
      else if (each) ps = v.map(prog);
      else { const u = v.map(prog).filter((x) => x != null); ps = [rule.side === 'min' ? Math.min(...u) : rule.side === 'max' ? Math.max(...u) : u.reduce((a, b) => a + b, 0) / u.length]; }

      // 첫 자세가 잡힐 때까지는 세지 않는다(기구를 들러 가는 움직임을 세지 않게)
      if (!ready) {
        const good = rule.zig || ps.some((p) => p != null && (p <= 0 || p >= 1));
        if (!good) { readyAt = null; if (waitAt == null) waitAt = t; if (t - waitAt > 2) say(rule.full, 'ready', t, 0.4); return out(); }
        if (readyAt == null) readyAt = t;
        if (t - readyAt < 0.35) return out();
        ready = true; ms.forEach((x, i) => { if (ps[i] != null && !rule.zig) x.step(ps[i], null, t); });
        return out('ready');
      }
      let ev = null;
      ms.forEach((x, i) => {
        if (ps[i] == null) return;
        const k = each ? i : null, bad = rule.form && !rule.form[0](s, k) ? rule.form[1] : null;
        if (each && uni && target && x.count >= target) return; // 이쪽은 다 했다
        const top = each && !uni ? Math.max(ms[0].count, ms[1].count) : -1, r = x.step(ps[i], bad, t);
        if (!r) return;
        if (r.ev === 'rep') { if (x.count > top) { ev = 'rep'; until = 0; } }
        else if (ev !== 'rep' && !(each && x.count < ms[1 - i].count - 1)) {
          if (r.ev) { ev = 'miss'; say(r.cue, 'miss', t); }
          else if (t >= until || kind === 'hint') { say(r.hint, 'hint', t, 0.5); }
        }
      });
      if (ev === 'rep' && target) {
        const n = sum(), hi = Math.max(...ms.map((m) => m.count)), lo = Math.min(...ms.map((m) => m.count));
        if (!uni ? hi >= target : each ? lo >= target : n >= target * 2) { over = true; return out('done'); }
        if (uni && hi === target && (!each || lo < target - 1)) say('반대쪽도 하세요!', 'switch', t, 4);
      }
      return out(ev);
    }
    return { id, time, target, uni, push, get over() { return over; } };
  }

  const api = { counter, signals, parse, rules: R, holds: H };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.REPS = api;
})(typeof window !== 'undefined' ? window : globalThis);
