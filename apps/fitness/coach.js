// Fitness 코칭 계산(화면·서버 공용, AI 없이 코드로): 세트당 시간, 하루 시간, 주간 부위별 세트 수, 동작 패턴, 덤벨 무게 맞추기.
// 브라우저: <script src="coach.js"> → window.COACH. 서버: require('../coach.js').
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.COACH = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PATTERN = {
    push: ['wide_push_up', 'incline_push_up', 'close_grip_push_up', 'pike_push_up', 'close_grip_bench', 'arnold_press', 'front_raise', 'cable_lateral_raise', 'bench_dip', 'push_up', 'diamond_push_up', 'decline_push_up', 'deep_push_up', 'bench_press', 'incline_db_press', 'db_bench', 'db_fly', 'cable_cross', 'dips', 'db_shoulder_press', 'ohp', 'lateral_raise'],
    pull: ['seated_cable_row', 'upright_row', 'db_pullover', 'pull_up', 'chin_up', 'inverted_row', 'db_row', 'bb_row', 'lat_pulldown', 'face_pull', 'rear_fly', 'prone_y_raise', 'scap_pull_up'],
    squat: ['front_squat', 'sumo_squat', 'step_up', 'lateral_lunge', 'reverse_lunge', 'wall_sit', 'goblet_squat', 'back_squat', 'bulgarian_split', 'split_squat_bw', 'walking_lunge', 'leg_press'],
    hinge: ['good_morning', 'back_extension', 'nordic_curl', 'rdl', 'db_rdl', 'deadlift', 'hip_thrust', 'glute_bridge'],
    jump: ['burpee', 'box_jump', 'depth_jump', 'broad_jump', 'jump_squat', 'pogo_hops'],
    core: ['crunch', 'bicycle_crunch', 'lying_leg_raise', 'side_plank', 'dead_bug', 'mountain_climber', 'plank', 'hanging_leg_raise', 'russian_twist', 'farmer_carry'],
  };
  const HEAVY = ['back_squat', 'deadlift', 'bench_press', 'ohp', 'bb_row', 'rdl', 'hip_thrust', 'pull_up', 'chin_up', 'dips', 'front_squat', 'close_grip_bench', 'good_morning'];
  // 덤벨 하나만 드는 운동(나머지 덤벨 운동은 한 쌍이 필요)
  const ONE_DB = ['db_row', 'goblet_squat', 'oh_tri_ext', 'db_rdl', 'concentration_curl', 'kickback', 'sumo_squat', 'db_pullover'];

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
  const repRange = (id) => REPS[id] || { lo: 8, hi: 15, unit: '' };
  // AI 가 준 반복을 범위 안으로. 반복이 바뀌면 같은 힘(Epley: kg·(1+r/30))이 되도록 무게도 바꾼다.
  // "5/leg"·"10/side" 같은 꼬리는 그대로, 반복 운동의 "30s"(시간 세트)는 건드리지 않는다.
  function fitDose(id, reps, kg) {
    const r = String(reps == null ? '' : reps).trim(), k = +kg || 0, rg = repRange(id);
    const m = /^(\d+)(?:\s*-\s*(\d+))?\s*(.*)$/.exec(r);
    if (!m) return { reps: r || String(rg.lo), kg: k, changed: !r };
    let tail = m[3];
    if (rg.unit === 's') { if (tail && !/^s/i.test(tail)) return { reps: r, kg: k, changed: false }; tail = 's'; }
    else if (/^s/i.test(tail)) return { reps: r, kg: k, changed: false };
    // 너무 적으면 범위 아래쪽 1/3 지점으로(최솟값에 딱 붙이면 여전히 적게 느껴진다), 너무 많으면 최댓값
    const clamp = (n) => (n < rg.lo ? Math.round((rg.lo + (rg.hi - rg.lo) / 3) / (rg.unit === 's' ? 5 : 1)) * (rg.unit === 's' ? 5 : 1) : Math.min(rg.hi, n));
    const a = +m[1], b = m[2] != null ? +m[2] : null, a2 = clamp(a), b2 = b == null ? null : Math.max(a2, clamp(b));
    const out = `${a2}${b2 != null && b2 !== a2 ? `-${b2}` : ''}${tail}`;
    if (out === r) return { reps: r, kg: k, changed: false };
    const mid = (x, y) => (y == null ? x : (x + y) / 2);
    const k2 = k > 0 && rg.unit !== 's' ? Math.round((k * (1 + mid(a, b) / 30)) / (1 + mid(a2, b2) / 30) * 4) / 4 : k;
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
  const VPULL = ['pull_up', 'chin_up', 'lat_pulldown', 'inverted_row'];
  const ROW = ['db_row', 'bb_row', 'inverted_row'];
  const CURL = ['db_curl', 'bb_curl', 'hammer_curl', 'concentration_curl', 'preacher_curl', 'cable_curl', 'chin_up'];
  const TRI = ['oh_tri_ext', 'skull_crusher', 'tri_pushdown', 'close_grip_bench', 'kickback', 'diamond_push_up', 'close_grip_push_up', 'dips', 'bench_dip'];
  const SQUAT = ['back_squat', 'front_squat', 'goblet_squat', 'bulgarian_split', 'leg_press', 'walking_lunge', 'reverse_lunge', 'step_up', 'sumo_squat'];
  const HINGE = ['rdl', 'db_rdl', 'deadlift', 'good_morning'];
  // 사람 그림(body.js)의 근육 하나 = 목표 하나
  const GOALS = {
    shoulders: { label: 'Wider shoulders', aim: 'size', m: { shoulders: 1, lats: 0.3 }, key: [['lateral_raise', 'cable_lateral_raise'], ['db_shoulder_press', 'ohp', 'arnold_press', 'pike_push_up']],
      rule: 'Side delts make the shoulders look wider: lateral raises on 2-3 days, 12-20 controlled reps, plus one overhead press.' },
    traps: { label: 'Bigger traps', aim: 'size', m: { traps: 1, shoulders: 0.3 }, key: [['shrug', 'farmer_carry', 'upright_row'], ['face_pull', 'rear_fly', 'prone_y_raise', 'seated_cable_row', 'bb_row']],
      rule: 'Heavy shrugs or carries for the upper traps, rows and face pulls for the middle traps.' },
    chest: { label: 'Bigger chest', aim: 'size', m: { chest: 1, triceps: 0.3 }, key: [['bench_press', 'db_bench', 'incline_db_press', 'dips', 'deep_push_up', 'push_up', 'wide_push_up', 'decline_push_up', 'incline_push_up']],
      rule: 'A heavy press and a stretch-focused move (fly, deep push-up or dip) for the chest.' },
    back: { label: 'Wider back', aim: 'size', m: { lats: 1, traps: 0.3 }, key: [VPULL, ROW.concat(['seated_cable_row'])],
      rule: 'Back width comes from the lats: vertical pulls and rows on at least 2 days.' },
    biceps: { label: 'Bigger biceps', aim: 'size', m: { biceps: 1, forearms: 0.3 }, key: [CURL],
      rule: 'Direct curls on 2-3 days, full stretch at the bottom, 8-15 reps.' },
    triceps: { label: 'Bigger triceps', aim: 'size', m: { triceps: 1 }, key: [TRI],
      rule: 'Triceps are most of the upper arm: a heavy press-down or close-grip press plus an overhead extension for the long head.' },
    forearms: { label: 'Stronger forearms', aim: 'size', m: { forearms: 1, biceps: 0.3 }, key: [['wrist_curl', 'reverse_wrist_curl', 'reverse_curl', 'hammer_curl', 'farmer_carry']],
      rule: 'Wrist curls, reverse curls or hammer curls, plus heavy grip work like carries or hangs.' },
    core: { label: 'Abs', aim: 'size', m: { abs: 1, obliques: 0.4 }, key: [['hanging_leg_raise', 'lying_leg_raise', 'crunch', 'dead_bug', 'plank', 'mountain_climber']],
      rule: 'Hard ab moves 2-3 times a week, harder over time; visible abs also need low body fat.' },
    obliques: { label: 'Obliques', aim: 'size', m: { obliques: 1, abs: 0.4 }, key: [['russian_twist', 'side_plank', 'bicycle_crunch']],
      rule: 'Rotation and anti-side-bend work (twists, side planks) 2-3 times a week.' },
    glutes: { label: 'Glutes', aim: 'size', m: { glutes: 1, hamstrings: 0.4 }, key: [['hip_thrust', 'glute_bridge'], ['rdl', 'db_rdl', 'bulgarian_split', 'step_up', 'sumo_squat']], rule: 'Hip thrusts or bridges plus a deep lunge or hinge.' },
    quads: { label: 'Bigger thighs', aim: 'size', m: { quads: 1, glutes: 0.4 }, key: [SQUAT],
      rule: 'A squat pattern on 2 days taken close to failure, plus lunges or step-ups.' },
    hamstrings: { label: 'Hamstrings', aim: 'size', m: { hamstrings: 1, glutes: 0.4 }, key: [HINGE.concat(['nordic_curl'])],
      rule: 'A hip hinge (RDL) every week plus a knee-bending move like Nordic curls.' },
    calves: { label: 'Calves', aim: 'size', m: { calves: 1 }, key: [['calf_raise', 'single_leg_calf_raise', 'seated_calf_raise']], rule: 'Slow calf raises with a full stretch, on 2-3 days.' },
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
  return { PATTERN, ONE_DB, GOALS, upgradeGoals, repRange, fitDose, setMinutes, dayMinutes, analyse, dumbbellList, snapKg, goalTargets, goalCheck, slotScore };
});
