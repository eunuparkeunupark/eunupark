// Fitness 코칭 계산(화면·서버 공용, AI 없이 코드로): 세트당 시간, 하루 시간, 주간 부위별 세트 수, 동작 패턴, 덤벨 무게 맞추기.
// 브라우저: <script src="coach.js"> → window.COACH. 서버: require('../coach.js').
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.COACH = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PATTERN = {
    push: ['kb_press', 'ring_dip', 'ring_push_up', 'machine_chest_press', 'pec_deck', 'machine_shoulder_press', 'smith_bench', 'incline_bench', 'db_floor_press', 'landmine_press', 'jm_press', 'archer_push_up', 'band_lateral_raise', 'lu_raise', 'wide_push_up', 'incline_push_up', 'close_grip_push_up', 'pike_push_up', 'close_grip_bench', 'arnold_press', 'front_raise', 'cable_lateral_raise', 'bench_dip', 'push_up', 'diamond_push_up', 'decline_push_up', 'deep_push_up', 'bench_press', 'incline_db_press', 'db_bench', 'db_fly', 'cable_cross', 'dips', 'db_shoulder_press', 'ohp', 'lateral_raise'],
    pull: ['band_pull_apart', 'band_face_pull', 'band_row', 'ring_row', 'trx_y_raise', 'reverse_pec_deck', 'machine_row', 'assisted_pull_up', 'straight_arm_pulldown', 'chest_supported_row', 'pendlay_row', 'incline_y_raise', 'seated_cable_row', 'upright_row', 'db_pullover', 'pull_up', 'chin_up', 'inverted_row', 'db_row', 'bb_row', 'lat_pulldown', 'face_pull', 'rear_fly', 'prone_y_raise', 'scap_pull_up'],
    squat: ['hack_squat', 'smith_squat', 'sissy_squat', 'cossack_squat', 'curtsy_lunge', 'pistol_squat', 'front_squat', 'sumo_squat', 'step_up', 'lateral_lunge', 'reverse_lunge', 'wall_sit', 'goblet_squat', 'back_squat', 'bulgarian_split', 'split_squat_bw', 'walking_lunge', 'leg_press'],
    hinge: ['kb_swing', 'kb_clean', 'kb_snatch', 'cable_pull_through', 'db_rdl2', 'single_leg_bridge', 'frog_pump', 'superman', 'leg_curl', 'seated_leg_curl', 'good_morning', 'back_extension', 'nordic_curl', 'rdl', 'db_rdl', 'deadlift', 'hip_thrust', 'glute_bridge'],
    jump: ['jump_rope', 'high_knees', 'skater_jump', 'tuck_jump', 'sprint', 'burpee', 'box_jump', 'depth_jump', 'broad_jump', 'jump_squat', 'pogo_hops'],
    core: ['cable_crunch', 'pallof_press', 'woodchopper', 'hollow_hold', 'ab_wheel', 'toes_to_bar', 'l_sit', 'suitcase_carry', 'copenhagen_plank', 'bear_crawl', 'turkish_getup', 'crunch', 'bicycle_crunch', 'lying_leg_raise', 'side_plank', 'dead_bug', 'mountain_climber', 'plank', 'hanging_leg_raise', 'russian_twist', 'farmer_carry'],
  };
  const HEAVY = ['back_squat', 'deadlift', 'bench_press', 'ohp', 'bb_row', 'rdl', 'hip_thrust', 'pull_up', 'chin_up', 'dips', 'front_squat', 'close_grip_bench', 'good_morning', 'incline_bench', 'pendlay_row', 'smith_squat', 'hack_squat', 'smith_bench'];
  // 덤벨 하나만 드는 운동(나머지 덤벨 운동은 한 쌍이 필요)
  const ONE_DB = ['db_row', 'goblet_squat', 'oh_tri_ext', 'db_rdl', 'concentration_curl', 'kickback', 'sumo_squat', 'db_pullover'];
  // 한쪽씩 하는 운동(반복 뒤에 /side)
  const PER_SIDE = ['db_row', 'bulgarian_split', 'split_squat_bw', 'walking_lunge', 'reverse_lunge', 'lateral_lunge', 'step_up', 'db_rdl', 'concentration_curl', 'kickback', 'single_leg_calf_raise', 'side_plank', 'kb_snatch', 'kb_press', 'turkish_getup', 'cossack_squat', 'curtsy_lunge', 'pistol_squat', 'single_leg_bridge', 'copenhagen_plank', 'suitcase_carry', 'cable_kickback', 'band_kickback', 'pallof_press', 'woodchopper', 'skater_jump', 'archer_push_up', 'landmine_press'];

  // 운동마다 알맞은 반복 범위 [lo, hi, 단위]. 단위 's' = 초 버티기. 작은 근육(옆 어깨·뒤 어깨·종아리·손목)은 가볍게 많이.
  const REPS = {};
  const R = (ids, lo, hi, unit = '') => ids.forEach((id) => { REPS[id] = { lo, hi, unit }; });
  R(['box_jump', 'depth_jump', 'broad_jump', 'jump_squat'], 3, 8);
  R(['pogo_hops'], 10, 30); R(['burpee'], 6, 15); R(['nordic_curl'], 3, 8);
  R(['plank'], 20, 90, 's'); R(['side_plank'], 20, 60, 's'); R(['wall_sit'], 30, 90, 's'); R(['farmer_carry'], 20, 60, 's');
  R(HEAVY.filter((id) => !['pull_up', 'chin_up', 'dips'].includes(id)), 5, 12);
  R(['pull_up', 'chin_up', 'dips', 'inverted_row'], 5, 15);
  R(['lateral_raise', 'cable_lateral_raise', 'rear_fly', 'face_pull', 'prone_y_raise', 'front_raise', 'wrist_curl', 'reverse_wrist_curl', 'calf_raise', 'single_leg_calf_raise', 'seated_calf_raise'], 12, 20);
  R(['shrug', 'upright_row'], 10, 20);
  R(['db_curl', 'concentration_curl', 'preacher_curl', 'cable_curl', 'reverse_curl', 'oh_tri_ext', 'tri_pushdown', 'kickback', 'db_fly', 'cable_cross', 'db_pullover'], 10, 15);
  R(['bb_curl', 'hammer_curl', 'skull_crusher'], 8, 15);
  R(['push_up', 'wide_push_up', 'incline_push_up', 'close_grip_push_up', 'diamond_push_up', 'decline_push_up', 'deep_push_up', 'bench_dip'], 8, 25);
  R(['pike_push_up', 'hanging_leg_raise', 'scap_pull_up'], 6, 15);
  R(['crunch', 'glute_bridge'], 12, 25); R(['bicycle_crunch', 'russian_twist'], 12, 30); R(['mountain_climber'], 12, 40);
  R(['lying_leg_raise', 'back_extension', 'leg_press'], 10, 20); R(['dead_bug'], 8, 16);
  R(['kb_swing'], 10, 20); R(['kb_clean', 'kb_snatch'], 5, 10); R(['turkish_getup'], 2, 5); R(['kb_press', 'landmine_press'], 6, 12);
  R(['band_pull_apart'], 15, 25); R(['band_face_pull', 'band_row', 'band_curl', 'band_pushdown', 'band_kickback', 'reverse_pec_deck', 'hip_abduction', 'cable_kickback'], 12, 20);
  R(['band_lateral_raise'], 12, 25); R(['pallof_press', 'trx_y_raise', 'incline_y_raise', 'lu_raise', 'woodchopper', 'cable_pull_through', 'straight_arm_pulldown', 'cable_oh_tri_ext', 'pec_deck', 'leg_extension', 'leg_curl', 'seated_leg_curl'], 10, 15);
  R(['ring_row', 'machine_row', 'chest_supported_row', 'sissy_squat', 'curtsy_lunge'], 8, 15); R(['ring_dip', 'jm_press', 'cossack_squat'], 6, 12); R(['ring_push_up'], 8, 20);
  R(['machine_chest_press', 'machine_shoulder_press', 'db_floor_press', 'db_rdl2', 'zottman_curl'], 8, 12); R(['assisted_pull_up'], 6, 12); R(['hack_squat'], 8, 12);
  R(['machine_calf_raise', 'cable_crunch', 'single_leg_bridge', 'superman'], 10, 20); R(['incline_db_curl'], 8, 15);
  R(['frog_pump'], 20, 40); R(['copenhagen_plank'], 15, 40, 's'); R(['hollow_hold'], 20, 45, 's'); R(['l_sit'], 10, 30, 's'); R(['suitcase_carry'], 20, 60, 's');
  R(['ab_wheel'], 6, 15); R(['toes_to_bar'], 5, 12); R(['pistol_squat'], 3, 8); R(['archer_push_up'], 5, 10);
  R(['jump_rope'], 30, 90, 's'); R(['high_knees', 'bear_crawl'], 20, 40, 's'); R(['skater_jump'], 6, 12); R(['tuck_jump'], 5, 10); R(['sprint'], 4, 8);
  R(['lat_pulldown', 'incline_db_press', 'db_bench', 'db_shoulder_press', 'arnold_press', 'seated_cable_row', 'db_rdl'], 8, 12); R(['db_row', 'goblet_squat', 'walking_lunge', 'reverse_lunge', 'lateral_lunge', 'step_up', 'sumo_squat'], 8, 15);
  R(['bulgarian_split'], 6, 12); R(['split_squat_bw'], 10, 20);
  const repRange = (id) => REPS[id] || { lo: 8, hi: 15, unit: '' };
  // 반복 수는 5 단위로 깔끔하게(5·10·15·20…): 범위 안의 5의 배수 가운데 가장 가까운 것
  const neat = (n, lo, hi, st = 5) => {
    let best = null;
    for (let k = Math.ceil(lo / st) * st; k <= hi; k += st) if (best == null || Math.abs(k - n) <= Math.abs(best - n)) best = k;
    return best == null ? Math.max(5, Math.round(n / 5) * 5) : best;
  };
  // AI 가 준 반복을 범위 안으로. 반복이 바뀌면 같은 힘(Epley: kg·(1+r/30))이 되도록 무게도 바꾼다.
  // "5/leg"·"10/side" 같은 꼬리는 그대로, 반복 운동의 "30s"(시간 세트)는 건드리지 않는다.
  function fitDose(id, reps, kg) {
    const r = String(reps == null ? '' : reps).trim(), k = +kg || 0, rg = repRange(id);
    const m = /^(\d+)(?:\s*-\s*(\d+))?\s*(.*)$/.exec(r);
    if (!m) return { reps: r || String(rg.lo), kg: k, changed: !r };
    let tail = m[3];
    if (rg.unit === 's') { if (tail && !/^s/i.test(tail)) return { reps: r, kg: k, changed: false }; tail = 's'; }
    else if (/^s/i.test(tail)) return { reps: r, kg: k, changed: false };
    // 너무 적으면 범위 아래쪽 1/3 지점으로(최솟값에 딱 붙이면 여전히 적게 느껴진다), 너무 많으면 최댓값. 그다음 5 단위로
    const clamp = (n) => neat(n < rg.lo ? rg.lo + (rg.hi - rg.lo) / 3 : Math.min(rg.hi, n), rg.lo, rg.hi);
    const a = +m[1], b = m[2] != null ? +m[2] : null, a2 = clamp(a), b2 = b == null ? null : Math.max(a2, clamp(b));
    const out = `${a2}${b2 != null && b2 !== a2 ? `-${b2}` : ''}${tail}`;
    if (out === r) return { reps: r, kg: k, changed: false };
    const mid = (x, y) => (y == null ? x : (x + y) / 2);
    // 범위 안에서 5 단위로만 맞춘 것이면 무게는 그대로
    const out5 = a < rg.lo || (b == null ? a : b) > rg.hi;
    const k2 = k > 0 && rg.unit !== 's' && out5 ? Math.round((k * (1 + mid(a, b) / 30)) / (1 + mid(a2, b2) / 30) * 4) / 4 : k;
    return { reps: out, kg: k2, changed: true };
  }

  // 세트 하나에 드는 분(휴식 포함): 폭발·고중량 3, 근비대 2.5, 고반복·버티기 2
  function setMinutes(id, reps) {
    const r = String(reps || '');
    const n = parseInt(r, 10) || 10;
    if (PATTERN.jump.includes(id)) return 3;
    if (/s$/i.test(r.trim())) return 2;
    if (n <= 6 || HEAVY.includes(id) && n <= 8) return 3;
    if (n >= 15) return 2;
    return 2.5;
  }
  const dayMinutes = (slots) => Math.round(5 + (slots || []).reduce((a, x) => a + (x && x.id ? (x.sets || 0) * setMinutes(x.id, x.reps) : 0), 0));

  // days: [{slots:[{id,sets,reps}|null]}], EX: {id:{p,s}}
  function analyse(days, EX) {
    const muscles = {}, perDay = [], patterns = {};
    Object.keys(PATTERN).forEach((k) => { patterns[k] = 0; });
    days.forEach((d, di) => {
      const slots = (d && d.slots) || [];
      perDay.push(dayMinutes(slots));
      slots.forEach((x) => {
        const e = x && EX[x.id];
        if (!e) return;
        const add = (m, k) => { const o = muscles[m] || (muscles[m] = { sets: 0, days: new Set() }); o.sets += (x.sets || 0) * k; o.days.add(di); };
        e.p.forEach((m) => add(m, 1));
        e.s.forEach((m) => add(m, 0.5));
        for (const k in PATTERN) if (PATTERN[k].includes(x.id)) patterns[k] += x.sets || 0;
      });
    });
    const out = {};
    for (const m in muscles) out[m] = { sets: Math.round(muscles[m].sets * 2) / 2, days: muscles[m].days.size };
    return { muscles: out, minutes: perDay, patterns };
  }

  // 가진 덤벨 → [{kg, count}] (가벼운 순). 조절식은 한 쌍으로 본다.
  function dumbbellList(db) {
    if (!db) return [];
    if (db.mode === 'adjustable') {
      const lo = +db.min, hi = +db.max, st = +db.step || 2;
      if (!(lo > 0 && hi >= lo)) return [];
      const out = [];
      for (let k = lo; k <= hi + 1e-9 && out.length < 60; k += st) out.push({ kg: Math.round(k * 4) / 4, count: 2 });
      return out;
    }
    return (db.pairs || []).filter((p) => p && p.kg > 0 && p.count > 0).map((p) => ({ kg: +p.kg, count: +p.count })).sort((a, b) => a.kg - b.kg);
  }
  // 운동에 맞는 무게로: 덤벨 운동은 가진 덤벨 중 가장 가까운 것(쌍이 필요하면 2개 이상인 것), 바벨은 최대 무게까지
  function snapKg(id, kg, ex, db, barMax) {
    kg = Math.max(0, Math.round((+kg || 0) * 4) / 4);
    const needs = (ex && ex.eq) || [];
    if (needs.includes('db') && kg > 0) {
      const list = dumbbellList(db).filter((p) => p.count >= (ONE_DB.includes(id) ? 1 : 2));
      if (!list.length) return kg;
      return list.reduce((best, p) => (Math.abs(p.kg - kg) < Math.abs(best - kg) ? p.kg : best), list[0].kg);
    }
    if (needs.some((n) => n.split('|').includes('barbell')) && barMax > 0) return Math.min(kg, barMax);
    return kg;
  }

  /* ---------- 목표(사람 그림에서 부위를 골라 순위를 매김, body.js) ----------
     m: 목표 부위와 비중(1 = 그 목표의 주 부위), key: 운동 묶음 목록 — 묶음마다 하나는 플랜에 있어야 함(기구가 되면),
     avoid: 빼야 할 운동, aim: 반복 범위 성격, rule: 모델에게 주는 한 줄 */
  const VPULL = ['pull_up', 'chin_up', 'lat_pulldown', 'assisted_pull_up', 'inverted_row', 'ring_row'];
  const ROW = ['db_row', 'bb_row', 'chest_supported_row', 'pendlay_row', 'machine_row', 'inverted_row', 'ring_row', 'band_row'];
  const CURL = ['db_curl', 'bb_curl', 'hammer_curl', 'concentration_curl', 'preacher_curl', 'cable_curl', 'incline_db_curl', 'zottman_curl', 'band_curl', 'chin_up'];
  const TRI = ['oh_tri_ext', 'skull_crusher', 'tri_pushdown', 'close_grip_bench', 'kickback', 'diamond_push_up', 'close_grip_push_up', 'dips', 'bench_dip', 'jm_press', 'cable_oh_tri_ext', 'band_pushdown', 'ring_dip'];
  const SQUAT = ['back_squat', 'front_squat', 'goblet_squat', 'bulgarian_split', 'leg_press', 'walking_lunge', 'reverse_lunge', 'step_up', 'sumo_squat', 'hack_squat', 'smith_squat', 'pistol_squat', 'cossack_squat', 'curtsy_lunge'];
  const HINGE = ['rdl', 'db_rdl', 'db_rdl2', 'deadlift', 'good_morning', 'kb_swing', 'cable_pull_through'];
  // 사람 그림(body.js)의 근육 하나 = 목표 하나
  const GOALS = {
    shoulders: { label: 'Wider shoulders', aim: 'size', m: { shoulders: 1, lats: 0.3 }, keyDays: [2, 1], key: [['lateral_raise', 'cable_lateral_raise', 'band_lateral_raise', 'lu_raise'], ['db_shoulder_press', 'ohp', 'arnold_press', 'machine_shoulder_press', 'landmine_press', 'kb_press', 'pike_push_up']],
      rule: 'Side delts make the shoulders look wider: lateral raises on 2-3 days, 12-20 controlled reps, plus one overhead press.' },
    traps: { label: 'Bigger traps', aim: 'size', m: { traps: 1, shoulders: 0.3 }, key: [['shrug', 'farmer_carry', 'upright_row', 'kb_clean'], ['face_pull', 'rear_fly', 'reverse_pec_deck', 'band_face_pull', 'band_pull_apart', 'prone_y_raise', 'incline_y_raise', 'trx_y_raise', 'seated_cable_row', 'chest_supported_row', 'pendlay_row', 'bb_row']],
      rule: 'Heavy shrugs or carries for the upper traps, rows and face pulls for the middle traps.' },
    chest: { label: 'Bigger chest', aim: 'size', m: { chest: 1, triceps: 0.3 }, key: [['bench_press', 'incline_bench', 'db_bench', 'incline_db_press', 'machine_chest_press', 'smith_bench', 'db_floor_press', 'dips', 'ring_dip', 'deep_push_up', 'ring_push_up', 'archer_push_up', 'push_up', 'wide_push_up', 'decline_push_up', 'incline_push_up']],
      rule: 'A heavy press and a stretch-focused move (fly, deep push-up or dip) for the chest.' },
    back: { label: 'Wider back', aim: 'size', m: { lats: 1, traps: 0.3 }, key: [VPULL, ROW.concat(['seated_cable_row'])],
      rule: 'Back width comes from the lats: vertical pulls and rows on at least 2 days.' },
    biceps: { label: 'Bigger biceps', aim: 'size', m: { biceps: 1, forearms: 0.3 }, key: [CURL],
      rule: 'Direct curls on 2-3 days, full stretch at the bottom, 8-15 reps.' },
    triceps: { label: 'Bigger triceps', aim: 'size', m: { triceps: 1 }, key: [TRI],
      rule: 'Triceps are most of the upper arm: a heavy press-down or close-grip press plus an overhead extension for the long head.' },
    forearms: { label: 'Stronger forearms', aim: 'size', m: { forearms: 1, biceps: 0.3 }, key: [['wrist_curl', 'reverse_wrist_curl', 'reverse_curl', 'hammer_curl', 'zottman_curl', 'farmer_carry', 'suitcase_carry']],
      rule: 'Wrist curls, reverse curls or hammer curls, plus heavy grip work like carries or hangs.' },
    core: { label: 'Abs', aim: 'size', m: { abs: 1, obliques: 0.4 }, key: [['hanging_leg_raise', 'toes_to_bar', 'ab_wheel', 'cable_crunch', 'lying_leg_raise', 'hollow_hold', 'crunch', 'dead_bug', 'plank', 'mountain_climber']],
      rule: 'Hard ab moves 2-3 times a week, harder over time; visible abs also need low body fat.' },
    obliques: { label: 'Obliques', aim: 'size', m: { obliques: 1, abs: 0.4 }, key: [['woodchopper', 'pallof_press', 'side_plank', 'copenhagen_plank', 'suitcase_carry', 'russian_twist', 'bicycle_crunch']],
      rule: 'Rotation and anti-side-bend work (twists, side planks) 2-3 times a week.' },
    glutes: { label: 'Glutes', aim: 'size', m: { glutes: 1, hamstrings: 0.4 }, key: [['hip_thrust', 'glute_bridge', 'single_leg_bridge', 'cable_kickback', 'band_kickback', 'frog_pump', 'hip_abduction'], ['rdl', 'db_rdl', 'db_rdl2', 'kb_swing', 'cable_pull_through', 'bulgarian_split', 'step_up', 'cossack_squat', 'curtsy_lunge', 'sumo_squat']], rule: 'Hip thrusts or bridges plus a deep lunge or hinge.' },
    quads: { label: 'Bigger thighs', aim: 'size', m: { quads: 1, glutes: 0.4 }, key: [SQUAT],
      rule: 'A squat pattern on 2 days taken close to failure, plus lunges or step-ups.' },
    hamstrings: { label: 'Hamstrings', aim: 'size', m: { hamstrings: 1, glutes: 0.4 }, key: [HINGE.concat(['nordic_curl', 'leg_curl', 'seated_leg_curl'])],
      rule: 'A hip hinge (RDL) every week plus a knee-bending move like Nordic curls.' },
    calves: { label: 'Calves', aim: 'size', m: { calves: 1 }, key: [['calf_raise', 'single_leg_calf_raise', 'seated_calf_raise', 'machine_calf_raise']], rule: 'Slow calf raises with a full stretch, on 2-3 days.' },
  };
  // 옛 목표 id → 새 근육 목표
  const OLD_GOALS = { arms: ['biceps', 'triceps'], legs: ['quads', 'hamstrings'] };
  // [{id, detail}] → 아는 근육 목표만, 옛 id 는 풀어서, 중복 없이 최대 6개
  function upgradeGoals(goals) {
    const out = [], seen = new Set();
    (Array.isArray(goals) ? goals : []).forEach((g) => {
      if (!g || typeof g !== 'object') return;
      (OLD_GOALS[g.id] || [g.id]).forEach((id) => { if (GOALS[id] && !seen.has(id) && out.length < 6) { seen.add(id); out.push({ id, detail: String(g.detail || '').slice(0, 80) }); } });
    });
    return out;
  }
  // 순위별 주간 세트 목표(그 목표의 주 부위 기준)
  const RANK_SETS = [[16, 20], [12, 16], [10, 12]];
  const MAJOR = ['chest', 'shoulders', 'lats', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'abs'];
  const rankSets = (r) => RANK_SETS[Math.min(r, 2)];

  // goals: [{id, detail, text}] 순서대로 → {muscle: {lo, hi, rank}}, avoid, 묶음(key)
  function goalTargets(goals) {
    const t = {};
    const bump = (m, lo, hi, rank) => { const o = t[m]; if (!o || lo > o.lo) t[m] = { lo, hi: Math.max(hi, lo), rank: o ? Math.min(o.rank, rank) : rank }; else o.rank = Math.min(o.rank, rank); };
    (goals || []).forEach((g, r) => {
      const G = GOALS[g.id]; if (!G) return;
      const [lo, hi] = rankSets(r);
      for (const m in G.m) bump(m, Math.round(lo * G.m[m]), Math.round(hi * G.m[m]), r);
      if (G.all) MAJOR.forEach((m) => bump(m, G.all, G.all + 4, r));
    });
    const avoid = new Set(); (goals || []).forEach((g) => (GOALS[g.id] && GOALS[g.id].avoid || []).forEach((id) => avoid.add(id)));
    return { muscles: t, avoid: [...avoid] };
  }
  // 플랜이 목표를 지키는지: 부위별 목표 대비 세트, 빠진 핵심 운동 묶음, 들어간 피할 운동
  function goalCheck(days, goals, EX, canDo) {
    const tg = goalTargets(goals), a = analyse(days, EX), ids = new Set();
    days.forEach((d) => (d.slots || []).forEach((x) => { if (x && x.id) ids.add(x.id); }));
    const muscles = Object.entries(tg.muscles).map(([m, v]) => ({ m, lo: v.lo, hi: v.hi, rank: v.rank, now: (a.muscles[m] || {}).sets || 0, days: (a.muscles[m] || {}).days || 0 }));
    const missing = [];
    (goals || []).forEach((g, r) => {
      const G = GOALS[g.id]; if (!G) return;
      G.key.forEach((grp) => {
        const ok = grp.filter((id) => !tg.avoid.includes(id) && (!canDo || canDo(id)));
        if (ok.length && !grp.some((id) => ids.has(id))) missing.push({ goal: g.id, rank: r, options: ok });
      });
    });
    const avoided = [];
    days.forEach((d, di) => (d.slots || []).forEach((x, i) => { if (x && tg.avoid.includes(x.id)) avoided.push({ di, i, id: x.id }); }));
    return { muscles, missing, avoided, avoid: tg.avoid, analysis: a };
  }
  // 칸에 있는 운동이 목표에 얼마나 도움이 되는지(낮을수록 바꿔도 되는 칸)
  function slotScore(id, goals, EX) {
    const e = EX[id]; if (!e) return -1;
    const tg = goalTargets(goals);
    if (tg.avoid.includes(id)) return -1;
    let s = 0;
    const w = (m) => { const v = tg.muscles[m]; return v ? 3 - Math.min(v.rank, 2) : 0; };
    e.p.forEach((m) => { s += w(m); }); e.s.forEach((m) => { s += w(m) / 2; });
    (goals || []).forEach((g, r) => { const G = GOALS[g.id]; if (G) G.key.forEach((grp) => { if (grp.includes(id)) s += 6 - Math.min(r, 3); }); });
    return s;
  }

  /* ---------- 코드 플래너: 점수(score) · 최적화(optimize) · 한 칸의 교체 순위(alternatives) ----------
     AI 없이도 목표에 맞는 플랜이 나오게, 플랜 하나를 숫자 하나로 매기고(높을수록 좋음) 그 점수를 올리는 쪽으로 짠다. */
  const MNAME = { chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques', traps: 'Traps', lats: 'Back', lowerback: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves' };
  const MUSCLES = Object.keys(MNAME);
  // 그 근육을 얼마나 잘 키우는지 1~3(늘어난 자리에서 버티는 동작·안정적이고 무게를 올리기 쉬운 동작이 높음). 없으면 2.
  const QUALITY = {};
  const Q = (v, ids) => ids.forEach((id) => { QUALITY[id] = v; });
  Q(3, ['lateral_raise', 'cable_lateral_raise', 'incline_db_curl', 'preacher_curl', 'rdl', 'db_rdl2', 'bulgarian_split', 'hip_thrust', 'incline_db_press', 'incline_bench', 'oh_tri_ext', 'cable_oh_tri_ext', 'skull_crusher', 'pull_up', 'chin_up', 'lat_pulldown', 'chest_supported_row', 'seated_cable_row', 'db_row', 'machine_row', 'leg_press', 'hack_squat', 'back_squat', 'front_squat', 'deep_push_up', 'dips', 'db_bench', 'bench_press', 'machine_chest_press', 'face_pull', 'reverse_pec_deck', 'rear_fly', 'shrug', 'farmer_carry', 'nordic_curl', 'seated_leg_curl', 'hanging_leg_raise', 'cable_crunch', 'ab_wheel', 'db_shoulder_press', 'machine_shoulder_press', 'calf_raise', 'machine_calf_raise', 'hammer_curl', 'cable_cross', 'pec_deck', 'cable_pull_through']);
  Q(1, ['crunch', 'russian_twist', 'bicycle_crunch', 'mountain_climber', 'superman', 'front_raise', 'upright_row', 'band_curl', 'band_pushdown', 'band_kickback', 'band_row', 'band_lateral_raise', 'jump_rope', 'high_knees', 'bear_crawl', 'kickback', 'bench_dip', 'wall_sit', 'frog_pump', 'burpee', 'skater_jump', 'tuck_jump', 'pogo_hops', 'scap_pull_up', 'prone_y_raise', 'lying_leg_raise']);
  // 몸이 지치는 정도: 고중량 3, 큰 다관절 2, 나머지 1
  const COMPOUND = ['push_up', 'wide_push_up', 'decline_push_up', 'deep_push_up', 'ring_push_up', 'archer_push_up', 'incline_db_press', 'db_bench', 'db_floor_press', 'machine_chest_press', 'db_shoulder_press', 'arnold_press', 'machine_shoulder_press', 'landmine_press', 'kb_press', 'pike_push_up', 'ring_dip', 'inverted_row', 'ring_row', 'db_row', 'chest_supported_row', 'seated_cable_row', 'machine_row', 'lat_pulldown', 'assisted_pull_up', 'goblet_squat', 'bulgarian_split', 'leg_press', 'walking_lunge', 'reverse_lunge', 'step_up', 'sumo_squat', 'pistol_squat', 'cossack_squat', 'kb_swing', 'kb_clean', 'kb_snatch', 'turkish_getup', 'db_rdl2', 'db_rdl', 'nordic_curl', 'farmer_carry', 'burpee', 'box_jump', 'depth_jump', 'broad_jump', 'jump_squat', 'sprint', 'tuck_jump'];
  const fatigue = (id) => (HEAVY.includes(id) ? 3 : COMPOUND.includes(id) ? 2 : 1);
  // 10회에 드는 무게 ÷ 몸무게(중급 남자 기준). 덤벨·케틀벨은 하나 무게, 바벨은 전체, 머신·케이블은 스택.
  const LOAD = {
    bench_press: 0.75, incline_bench: 0.6, close_grip_bench: 0.6, smith_bench: 0.65, back_squat: 0.9, front_squat: 0.7, smith_squat: 0.8, hack_squat: 0.9, deadlift: 1.1, rdl: 0.8, good_morning: 0.4, ohp: 0.45,
    bb_row: 0.6, pendlay_row: 0.55, hip_thrust: 1.0, bb_curl: 0.3, skull_crusher: 0.25, jm_press: 0.4, landmine_press: 0.25, reverse_curl: 0.2, leg_press: 1.4, upright_row: 0.12,
    db_bench: 0.25, incline_db_press: 0.22, db_floor_press: 0.22, db_fly: 0.1, db_shoulder_press: 0.17, arnold_press: 0.14, lateral_raise: 0.07, lu_raise: 0.04, front_raise: 0.08, rear_fly: 0.06, incline_y_raise: 0.04, prone_y_raise: 0.03,
    db_row: 0.3, chest_supported_row: 0.2, db_curl: 0.14, hammer_curl: 0.16, incline_db_curl: 0.11, zottman_curl: 0.11, concentration_curl: 0.12, preacher_curl: 0.12, oh_tri_ext: 0.25, kickback: 0.07, shrug: 0.35,
    farmer_carry: 0.4, suitcase_carry: 0.35, goblet_squat: 0.3, sumo_squat: 0.35, bulgarian_split: 0.15, walking_lunge: 0.15, reverse_lunge: 0.15, step_up: 0.15, db_rdl: 0.2, db_rdl2: 0.3, db_pullover: 0.2, wrist_curl: 0.1, reverse_wrist_curl: 0.06, seated_calf_raise: 0.25, russian_twist: 0.08,
    kb_swing: 0.3, kb_clean: 0.2, kb_snatch: 0.16, kb_press: 0.16, turkish_getup: 0.12,
    lat_pulldown: 0.65, seated_cable_row: 0.65, face_pull: 0.25, cable_lateral_raise: 0.06, cable_cross: 0.15, tri_pushdown: 0.3, cable_curl: 0.25, cable_crunch: 0.4, straight_arm_pulldown: 0.3, cable_oh_tri_ext: 0.25, cable_kickback: 0.1, cable_pull_through: 0.4, woodchopper: 0.2, pallof_press: 0.15,
    machine_chest_press: 0.6, pec_deck: 0.45, reverse_pec_deck: 0.35, machine_shoulder_press: 0.45, machine_row: 0.6, leg_extension: 0.5, leg_curl: 0.4, seated_leg_curl: 0.45, hip_abduction: 0.6, machine_calf_raise: 1.0,
  };
  const LEG = ['quads', 'hamstrings', 'glutes', 'calves'];
  // 처음 무게(약 2회 남기고): 몸무게 × 표 값 × 성별·수준·나이, Epley 로 반복 수에 맞춘 뒤 가진 기구에 맞춤
  function startKg(id, reps, M) {
    const f = LOAD[id], ex = M.EX[id];
    if (!f || !ex) return 0;
    const pr = M.profile || {}, female = pr.sex === 'female';
    const bw = +pr.weight || (female ? 60 : 72);
    let k = bw * f * ({ beginner: 0.65, advanced: 1.3 }[M.level] || 1);
    if (female) k *= ex.p.some((m) => LEG.includes(m)) ? 0.72 : 0.6;
    if (+pr.age > 50) k *= 0.85;
    const r = parseInt(reps, 10) || 10;
    k = k * (1 + 10 / 30) / (1 + r / 30);
    const eq = ex.eq.join('|');
    const step = /barbell|smith|hack/.test(eq) && !/(^|\|)db(\||$)/.test(eq) ? 2.5 : /kb/.test(eq) && !/(^|\|)db(\||$)/.test(eq) ? 4 : /cable|machine|mchest|pecdeck|mshoulder|mrow|legext|legcurl|abduct|calfm|legpress/.test(eq) ? 2.5 : 1;
    k = Math.max(step, Math.round(k / step) * step);
    return snapKg(id, k, ex, M.dumbbells, M.barMax);
  }
  // 반복: 운동별 범위에서 고중량은 아래쪽, 나머지는 조금 아래(약 2회 남기는 무게와 짝)
  function startReps(id) {
    const rg = repRange(id), at = 0.4;
    if (rg.unit === 's') return `${neat(rg.lo + (rg.hi - rg.lo) * at, rg.lo, rg.hi, 10)}s`;
    const n = neat(rg.lo + (rg.hi - rg.lo) * at, rg.lo, rg.hi);
    return PER_SIDE.includes(id) ? `${n}/side` : String(n);
  }
  const patternOf = {}; for (const k in PATTERN) PATTERN[k].forEach((id) => { patternOf[id] = k; });
  const PATS = Object.keys(PATTERN);

  const cleanBias = (b) => { const o = {}; if (b && typeof b === 'object') for (const id in GOALS) if (+b[id]) o[id] = b[id] > 0 ? 1 : -1; return o; };
  // 점수 계산에 필요한 것을 미리(목표·기구가 같으면 한 번만)
  function prep(ctx) {
    if (ctx && ctx.__M) return ctx.__M;
    const EX = ctx.EX, goals = upgradeGoals(ctx.goals || []), tg = goalTargets(goals);
    const can = (id) => !!EX[id] && (!ctx.canDo || ctx.canDo(id)) && !tg.avoid.includes(id);
    const ids = Object.keys(EX).filter(can);
    const idx = {}; ids.forEach((id, i) => { idx[id] = i; });
    const mi = {}; MUSCLES.forEach((m, i) => { mi[m] = i; });
    const W = [10, 7, 5, 4, 3, 3], none = !goals.length;
    // 근육마다 [lo, hi, 가중치, 목표 순위(없으면 -1)]
    const T = MUSCLES.map((m) => {
      const t = tg.muscles[m];
      if (t) return [t.lo, t.hi, W[Math.min(t.rank, 5)], t.rank];
      if (MAJOR.includes(m)) return none ? [8, 14, 2, -1] : [6, 10, 1, -1];
      return m === 'lowerback' ? [2, 8, 0.3, -1] : [3, 8, 0.4, -1];
    });
    // 몸 사진 피드백(ctx.bias {목표 id: 1 더 | -1 덜}): 그 부위의 주간 세트 목표를 4세트 올리거나 40% 내린다
    const bias = cleanBias(ctx.bias);
    for (const id in bias) for (const m in GOALS[id].m) {
      if (GOALS[id].m[m] < 1) continue;
      const t = T[mi[m]];
      T[mi[m]] = bias[id] > 0 ? [t[0] + 4, t[1] + 4, Math.max(t[2], 6), t[3]] : [Math.round(t[0] * 0.6), Math.round(t[1] * 0.6), Math.max(t[2], 2), t[3]];
    }
    // 빈도: 그 목표의 주 부위(비중 1)는 순위 1이면 min(3, 일수), 나머지는 2일
    const freq = [];
    goals.forEach((g, r) => { const G = GOALS[g.id]; for (const m in G.m) if (G.m[m] >= 1) freq.push([mi[m], r === 0 ? 3 : 2, W[Math.min(r, 5)]]); });
    // 핵심 묶음: 할 수 있는 운동이 하나라도 있는 묶음만, 운동마다 비트
    const groups = [];
    goals.forEach((g, r) => GOALS[g.id].key.forEach((grp, gi) => { const ok = grp.filter((id) => idx[id] != null); if (ok.length) groups.push({ r, goal: g.id, ok, pen: [40, 28, 18, 12, 10, 10][Math.min(r, 5)], days: (GOALS[g.id].keyDays || [])[gi] || (r === 0 && gi === 0 ? 2 : 1) }); }));
    const info = ids.map((id) => {
      const e = EX[id];
      let mask = 0; groups.forEach((g, gi) => { if (g.ok.includes(id)) mask |= 1 << gi; });
      return { id, p: e.p.map((m) => mi[m]).filter((x) => x != null), s: e.s.map((m) => mi[m]).filter((x) => x != null), pat: PATS.indexOf(patternOf[id]), q: (QUALITY[id] || 2) - 2, f: fatigue(id), heavy: HEAVY.includes(id), mask, reps: startReps(id) };
    });
    info.forEach((x) => { x.min = setMinutes(x.id, x.reps); });
    // 고를 후보: 목표 근육이나 핵심 묶음에 닿는 운동을 앞에(무작위로 고를 때 더 자주)
    const rel = info.map((x, i) => i).filter((i) => info[i].mask || info[i].p.some((m) => T[m][3] >= 0));
    const M = { EX, goals, tg, can, ids, idx, info, T, freq, groups, rel, minutes: +ctx.minutes || 60, level: ctx.level || 'intermediate', profile: ctx.profile || {}, dumbbells: ctx.dumbbells || null, barMax: +ctx.barMax || 0 };
    M.maxSets = M.level === 'beginner' ? 4 : 5;
    return M;
  }

  // 내부 형식: days = [[{i, s, m}|null, ...], ...]  i = info 번호, s = 세트, m = 세트당 분
  function evalDays(D, M, out) {
    const nm = MUSCLES.length, nd = D.length, week = new Float64Array(nm), dayM = new Float64Array(nm), mdays = new Int8Array(nm);
    let total = 0, have = 0, push = 0, pull = 0, squat = 0, hinge = 0;
    const seen = new Map(), gdays = new Int8Array(M.groups.length);
    for (let d = 0; d < nd; d++) {
      let dh = 0;
      dayM.fill(0);
      let mins = 5, heavy = 0, fat = 0; const pats = new Int8Array(PATS.length), ids = new Set();
      for (const c of D[d]) {
        if (!c) { total -= 40; continue; }
        const x = M.info[c.i];
        if (ids.has(c.i)) total -= 200; ids.add(c.i);
        seen.set(c.i, (seen.get(c.i) || 0) + 1);
        mins += c.s * c.m;
        for (const m of x.p) dayM[m] += c.s;
        for (const m of x.s) dayM[m] += c.s / 2;
        have |= x.mask; dh |= x.mask;
        total += 0.35 * x.q * c.s;
        // 1세트는 거의 효과가 없고, 5세트는 한 운동에 몰아 넣은 것
        if (c.s === 1) total -= 3; else if (c.s >= 5) total -= 1.5 * (c.s - 4);
        if (x.pat >= 0) pats[x.pat]++;
        if (x.heavy) heavy++;
        fat += x.f;
        if (x.pat === 0) push += c.s; else if (x.pat === 1) pull += c.s; else if (x.pat === 2) squat += c.s; else if (x.pat === 3) hinge += c.s;
      }
      for (let g = 0; g < gdays.length; g++) if (dh & (1 << g)) gdays[g]++;
      for (let m = 0; m < nm; m++) { week[m] += dayM[m]; if (dayM[m] >= 2) mdays[m]++; if (dayM[m] > 12) total -= 2 * (dayM[m] - 12); }
      for (let p = 0; p < pats.length; p++) { const cap = PATS[p] === 'jump' ? 1 : 2; if (pats[p] > cap) total -= 4 * (pats[p] - cap); }
      if (heavy > 2) total -= 3 * (heavy - 2);
      if (M.level === 'beginner' && fat > 7) total -= 3 * (fat - 7);
      const over = Math.round(mins) - M.minutes;
      if (over > 0) total -= 50 + 10 * over;
      if (out) out.minutes.push(Math.round(mins));
    }
    for (let m = 0; m < nm; m++) {
      const [lo, hi, w] = M.T[m], s = week[m];
      total += w * (Math.min(s, lo) + 0.3 * Math.max(0, Math.min(s, hi) - lo) - 0.5 * Math.max(0, s - hi));
    }
    for (const [m, need, w] of M.freq) { const miss = Math.min(need, nd) - mdays[m]; if (miss > 0) total -= 1.5 * w * miss; }
    M.groups.forEach((g, gi) => { if (!(have & (1 << gi))) total -= g.pen; else if (gdays[gi] < Math.min(g.days, nd)) total -= g.pen / 2 * (Math.min(g.days, nd) - gdays[gi]); });
    for (const [, k] of seen) if (k > 1) total -= 1.5 * (k - 1);
    if (push > pull) total -= 0.5 * (push - pull);
    if (Math.abs(squat - hinge) > 6) total -= 0.3 * (Math.abs(squat - hinge) - 6);
    if (out) { out.week = week; out.mdays = mdays; out.have = have; }
    return total;
  }
  // 화면·서버 형식(days: [{slots:[{id,sets,reps}|null]}]) → 내부 형식. 못 하는 운동은 null(빈칸 감점이 아니라 큰 감점).
  function toInner(days, M) {
    return days.map((d) => ((d && d.slots) || []).map((x) => {
      if (!x || !x.id) return null;
      const i = M.idx[x.id];
      if (i == null) return { i: -1, s: x.sets || 3, m: setMinutes(x.id, x.reps) };
      return { i, s: Math.max(1, +x.sets || 3), m: setMinutes(x.id, x.reps || M.info[i].reps) };
    }));
  }
  function evalOuter(days, M, out) {
    const D = toInner(days, M);
    let bad = 0;
    const clean = D.map((d) => d.map((c) => { if (c && c.i < 0) { bad++; return null; } return c; }));
    // 못 하는 운동·피할 운동은 빈칸보다 나쁘게
    return evalDays(clean, M, out) - 160 * bad;
  }
  // 플랜 점수 + 근육별 주간 세트·빠진 핵심 묶음(화면·AI 비교용)
  function score(days, ctx) {
    const M = prep(ctx), out = { minutes: [] }, total = evalOuter(days, M, out);
    const muscles = {};
    MUSCLES.forEach((m, i) => { if (out.week[i] || M.T[i][3] >= 0) muscles[m] = { sets: Math.round(out.week[i] * 2) / 2, days: out.mdays[i], lo: M.T[i][0], hi: M.T[i][1], rank: M.T[i][3] }; });
    const missing = M.groups.filter((g, gi) => !(out.have & (1 << gi))).map((g) => ({ goal: g.goal, rank: g.r, options: g.ok }));
    return { total: Math.round(total * 10) / 10, muscles, missing, minutes: out.minutes };
  }

  function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const ORDER_KEY = (x) => (x.pat === 4 ? 0 : x.heavy ? 1 : x.f >= 2 ? 2 : x.pat === 5 ? 4 : 3);

  // 목표·시간·기구·수준에 맞춘 주간 플랜. ctx: {goals, EX, canDo, minutes, days, perDay(수 또는 날마다 수), level, profile, dumbbells, barMax, seed, iters}
  function optimize(ctx) {
    const M = prep(ctx), n = Math.max(1, Math.min(6, +ctx.days || 3));
    const per = Array.from({ length: n }, (_, d) => Math.max(1, Math.min(10, Array.isArray(ctx.perDay) ? +ctx.perDay[d] || 4 : +ctx.perDay || 4)));
    const R = rng(ctx.seed || 7), N = M.info.length;
    if (!N) return { days: per.map((k) => ({ focus: '', slots: Array(k).fill(null) })), score: score([], ctx), summary: 'No exercises fit this equipment.' };
    const base = M.level === 'beginner' ? 2 : M.level === 'advanced' ? 4 : 3;
    const cell = (i, s) => ({ i, s, m: M.info[i].min });
    const D = per.map((k) => Array(k).fill(null));
    // 1) 욕심쟁이 채우기: 칸 순서대로(날을 돌아가며) 점수가 가장 오르는 운동
    const maxK = Math.max(...per);
    for (let k = 0; k < maxK; k++) for (let d = 0; d < n; d++) {
      if (k >= per[d]) continue;
      let best = -Infinity, bi = 0;
      for (let i = 0; i < N; i++) {
        if (D[d].some((c) => c && c.i === i)) continue;
        D[d][k] = cell(i, base);
        const v = evalDays(D, M);
        if (v > best) { best = v; bi = i; }
      }
      D[d][k] = cell(bi, base);
    }
    // 시간이 넘치는 날은 세트를 하나씩(점수가 가장 덜 깎이는 칸부터)
    for (let d = 0; d < n; d++) {
      for (let guard = 0; guard < 60; guard++) {
        const mins = 5 + D[d].reduce((a, c) => a + (c ? c.s * c.m : 0), 0);
        if (Math.round(mins) <= M.minutes) break;
        let best = -Infinity, bk = -1;
        D[d].forEach((c, k) => { if (!c || c.s <= 1) return; c.s--; const v = evalDays(D, M); c.s++; if (v > best) { best = v; bk = k; } });
        if (bk < 0) break;
        D[d][bk].s--;
      }
    }
    // 2) 담금질(조금 나빠지는 것도 가끔 받아들이며) 무작위 바꾸기 → 가장 좋았던 플랜
    let cur = evalDays(D, M), bestV = cur, bestD = D.map((d) => d.map((c) => c && { ...c }));
    const iters = ctx.iters || 3500, slots = [];
    D.forEach((d, di) => d.forEach((c, k) => slots.push([di, k])));
    for (let t = 0; t < iters; t++) {
      const T = 2.5 * (1 - t / iters) + 0.02, r = R();
      const [d, k] = slots[(R() * slots.length) | 0], c = D[d][k];
      let undo;
      if (r < 0.5) {
        const i = R() < 0.6 && M.rel.length ? M.rel[(R() * M.rel.length) | 0] : (R() * N) | 0;
        if (D[d].some((x) => x && x.i === i)) continue;
        D[d][k] = cell(i, c ? c.s : base); undo = () => { D[d][k] = c; };
      } else if (r < 0.8) {
        if (!c) continue;
        const ns = c.s + (R() < 0.5 ? -1 : 1);
        if (ns < 1 || ns > M.maxSets) continue;
        const was = c.s;
        c.s = ns; undo = () => { c.s = was; };
      } else {
        const [d2, k2] = slots[(R() * slots.length) | 0];
        if (d2 === d) continue;
        const c2 = D[d2][k2];
        if ((c2 && D[d].some((x, j) => j !== k && x && x.i === c2.i)) || (c && D[d2].some((x, j) => j !== k2 && x && x.i === c.i))) continue;
        D[d][k] = c2; D[d2][k2] = c; undo = () => { D[d][k] = c; D[d2][k2] = c2; };
      }
      const v = evalDays(D, M);
      if (v >= cur || R() < Math.exp((v - cur) / T)) { cur = v; if (v > bestV) { bestV = v; bestD = D.map((dd) => dd.map((x) => x && { ...x })); } } else if (undo) undo();
    }
    // 3) 순서: 점프 → 고중량 → 다관절 → 고립 → 코어, 같은 단계면 목표에 중요한 것 먼저
    const imp = (x) => -x.p.reduce((a, m) => a + M.T[m][2], 0);
    const days = bestD.map((d) => {
      const cells = d.filter(Boolean).sort((a, b) => ORDER_KEY(M.info[a.i]) - ORDER_KEY(M.info[b.i]) || imp(M.info[a.i]) - imp(M.info[b.i]));
      const slots = cells.map((c) => { const x = M.info[c.i]; return { id: x.id, sets: c.s, reps: x.reps, kg: startKg(x.id, x.reps, M), why: whyOf(x, M) }; });
      while (slots.length < d.length) slots.push(null);
      return { focus: focusOf(slots, M), slots };
    });
    const sc = score(days, ctx);
    return { days, score: sc, summary: summaryOf(sc, M) };
  }
  function whyOf(x, M) {
    for (const g of M.groups) if (g.ok.includes(x.id)) { const G = GOALS[g.goal]; return `Key move for ${G.label} (#${g.r + 1}).`; }
    const m = x.p.map((i) => [i, M.T[i]]).sort((a, b) => b[1][2] - a[1][2])[0];
    if (!m) return '';
    const [i, t] = m;
    return t[3] >= 0 ? `${MNAME[MUSCLES[i]]} toward ${t[0]}-${t[1]} sets a week.` : `Keeps ${MNAME[MUSCLES[i]].toLowerCase()} in balance.`;
  }
  function focusOf(slots, M) {
    const s = {};
    slots.forEach((x) => { if (!x) return; M.EX[x.id].p.forEach((m) => { s[m] = (s[m] || 0) + x.sets; }); });
    const top = Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => MNAME[m] || m);
    return top.join(' & ').slice(0, 28);
  }
  function summaryOf(sc, M) {
    const g = M.goals.slice(0, 2).map((x, r) => { const G = GOALS[x.id], m = Object.keys(G.m)[0], v = sc.muscles[m]; return v ? `${MNAME[m]} ${v.sets} sets on ${v.days} day${v.days === 1 ? '' : 's'}` : G.label; });
    return (g.length ? `Built for your goals: ${g.join(', ')}.` : 'A balanced full-body week.').slice(0, 200);
  }

  // 칸 하나를 바꿀 때 나에게 맞는 순서(1위부터). 지금 운동과 같은 자리(주동근·동작)가 먼저이고, 그 안에서 플랜 점수(목표·주간 세트·시간·균형·운동 질)가 오르는 순.
  // 점수 차이는 ±35 로 눌러서, 플랜에 등이 모자란다고 이두 운동 대신 로우가 1위가 되지 않게 한다.
  // 빈 칸이면 플랜 점수만. 못 하는 운동(기구)·목표가 피하라는 운동·그날 이미 있는 운동은 뺀다. → [{id, sets, reps, kg}]
  function alternatives(days, di, k, ctx) {
    const M = prep(ctx), slots = days[di].slots, cur = slots[k], was = cur && M.EX[cur.id], pat = cur && patternOf[cur.id];
    const sets = Math.min(M.maxSets, Math.max(1, +(cur && cur.sets) || 3)), list = [], v0 = evalOuter(days, M);
    M.info.forEach((x) => {
      if (slots.some((y) => y && y.id === x.id)) return;
      const v = evalOuter(days.map((d, j) => (j === di ? { slots: d.slots.map((y, q) => (q === k ? { id: x.id, sets, reps: x.reps } : y)) } : d)), M);
      let same = 0;
      if (was) {
        const e = M.EX[x.id], hit = (a, b) => a.filter((m) => b.includes(m)).length;
        same = 60 * hit(was.p, e.p) / Math.max(was.p.length, e.p.length) + 10 * hit(was.p, e.s) / was.p.length + 4 * hit(was.s, e.p.concat(e.s)) / Math.max(1, was.s.length) + (patternOf[x.id] === pat ? 25 : 0);
      }
      list.push({ id: x.id, sets, reps: x.reps, v: was ? same + 35 * Math.tanh((v - v0) / 25) : v });
    });
    return list.sort((a, b) => b.v - a.v).map(({ id, reps }) => ({ id, sets, reps, kg: startKg(id, reps, M) }));
  }

  // 몸 사진 피드백(bias)에 맞게 지금 플랜을 조금만 고친다.
  // 덜 할 부위: 그 부위 운동 최대 2개의 세트 -1(2세트까지). 더 할 부위: 있는 운동 최대 2개의 세트 +1, 그리고 플랜에 없는 운동 하나를 빈칸이나 가장 덜 아까운 칸에(점수가 오를 때만).
  // 하루 시간을 넘기지 않고, 핵심 운동이 빠지게 하지 않고, 한 칸은 한 번만. → {days, changes: [{day, slot, from, to}]}
  function adjust(days, ctx) {
    const M = prep(ctx), bias = cleanBias(ctx.bias), more = [], less = [], touched = new Set(), changes = [];
    for (const id in bias) for (const m in GOALS[id].m) if (GOALS[id].m[m] >= 1) (bias[id] > 0 ? more : less).push(m);
    let D = days.map((d) => ({ slots: d.slots.slice() }));
    const hits = (id, ms) => !!M.EX[id] && M.EX[id].p.some((m) => ms.includes(m));
    const look = (Q) => { const o = { minutes: [] }; return { v: evalOuter(Q, M, o), have: o.have, min: o.minutes }; };
    // 칸 하나를 to 로 바꿔 보고 되는 것 가운데 점수가 가장 좋은 것을 적용
    const step = (list, floor) => {
      const now = look(D); let best = null;
      list().forEach(({ di, k, to, plus }) => {
        if (touched.has(di + ':' + k)) return;
        const Q = D.map((d, j) => (j === di ? { slots: d.slots.map((y, q) => (q === k ? to : y)) } : d)), r = look(Q), v = r.v - now.v + (plus || 0);
        if (v < floor || now.have & ~r.have || r.min[di] > Math.max(M.minutes, now.min[di])) return;
        if (!best || v > best.v) best = { v, di, k, to, Q };
      });
      if (!best) return false;
      changes.push({ day: best.di, slot: best.k, from: D[best.di].slots[best.k], to: best.to });
      D = best.Q; touched.add(best.di + ':' + best.k); return true;
    };
    const each = (fn) => { const out = []; D.forEach((d, di) => d.slots.forEach((x, k) => { const r = fn(x, di, k); if (r) out.push(...[].concat(r)); })); return out; };
    const setsOf = (x) => Math.max(1, +x.sets || 3);
    less.forEach((m) => { for (let c = 0; c < 2; c++) step(() => each((x, di, k) => x && hits(x.id, [m]) && !hits(x.id, more) && setsOf(x) > 2 && { di, k, to: { ...x, sets: setsOf(x) - 1 } }), -Infinity); });
    more.forEach((m) => {
      for (let c = 0; c < 2; c++) step(() => each((x, di, k) => x && hits(x.id, [m]) && setsOf(x) < M.maxSets && { di, k, to: { ...x, sets: setsOf(x) + 1 } }), -Infinity);
      const used = new Set(D.flatMap((d) => d.slots.filter(Boolean).map((x) => x.id)));
      const cand = M.info.filter((x) => M.EX[x.id].p[0] === m && !hits(x.id, less) && !used.has(x.id) && x.q >= 0);
      const pats = {}; D.forEach((d) => d.slots.forEach((x) => { if (x) pats[patternOf[x.id]] = (pats[patternOf[x.id]] || 0) + 1; }));
      // 그 동작이 플랜에 하나뿐인 칸은 되도록 남긴다(어깨 프레스를 빼고 로우를 넣는 식을 막음)
      step(() => each((x, di, k) => (x && hits(x.id, more) ? null : cand.map((c) => ({ di, k, plus: c.q * 6 - (x && pats[patternOf[x.id]] === 1 ? 15 : 0), to: { id: c.id, sets: Math.min(3, M.maxSets), reps: c.reps, kg: startKg(c.id, c.reps, M), why: '' } })))), 0.5);
    });
    return { days: D, changes };
  }

  return { PATTERN, ONE_DB, GOALS, upgradeGoals, repRange, fitDose, setMinutes, dayMinutes, analyse, dumbbellList, snapKg, goalTargets, goalCheck, slotScore, REPS, MNAME, QUALITY, LOAD, startKg: (id, reps, ctx) => startKg(id, reps, prep(ctx)), startReps, prep, score, optimize, alternatives, adjust, cleanBias, neat };
});
