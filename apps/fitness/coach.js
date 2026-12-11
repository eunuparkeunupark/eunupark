// Fitness 코칭 계산(화면·서버 공용, AI 없이 코드로): 세트당 시간, 하루 시간, 주간 부위별 세트 수, 동작 패턴, 덤벨 무게 맞추기.
// 브라우저: <script src="coach.js"> → window.COACH. 서버: require('../coach.js').
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.COACH = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PATTERN = {
    push: ['push_up', 'diamond_push_up', 'decline_push_up', 'deep_push_up', 'bench_press', 'incline_db_press', 'db_bench', 'db_fly', 'cable_cross', 'dips', 'db_shoulder_press', 'ohp', 'lateral_raise'],
    pull: ['pull_up', 'chin_up', 'inverted_row', 'db_row', 'bb_row', 'lat_pulldown', 'face_pull', 'rear_fly', 'prone_y_raise', 'scap_pull_up'],
    squat: ['goblet_squat', 'back_squat', 'bulgarian_split', 'split_squat_bw', 'walking_lunge', 'leg_press'],
    hinge: ['rdl', 'db_rdl', 'deadlift', 'hip_thrust', 'glute_bridge'],
    jump: ['box_jump', 'depth_jump', 'broad_jump', 'jump_squat', 'pogo_hops'],
    core: ['plank', 'hanging_leg_raise', 'russian_twist', 'farmer_carry'],
  };
  const HEAVY = ['back_squat', 'deadlift', 'bench_press', 'ohp', 'bb_row', 'rdl', 'hip_thrust', 'pull_up', 'chin_up', 'dips'];
  // 덤벨 하나만 드는 운동(나머지 덤벨 운동은 한 쌍이 필요)
  const ONE_DB = ['db_row', 'goblet_squat', 'oh_tri_ext', 'db_rdl'];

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

  /* ---------- 목표(골라서 순위를 매김) ----------
     m: 목표 부위와 비중(1 = 그 목표의 주 부위), key: 운동 묶음 목록 — 묶음마다 하나는 플랜에 있어야 함(기구가 되면),
     avoid: 빼야 할 운동, aim: 반복 범위 성격, rule: 모델에게 주는 한 줄 */
  const VPULL = ['pull_up', 'chin_up', 'lat_pulldown', 'inverted_row'];
  const ROW = ['db_row', 'bb_row', 'inverted_row'];
  const LOWTRAP = ['prone_y_raise', 'face_pull', 'rear_fly', 'scap_pull_up'];
  const GOALS = {
    shoulders: { g: 'Body', label: 'Wider shoulders', aim: 'size', m: { shoulders: 1, lats: 0.5 }, key: [['lateral_raise'], VPULL.concat(ROW)],
      rule: 'Side delts make the shoulders look wider: lateral raises on 2-3 days, 12-20 controlled reps, plus vertical pulls for back width.' },
    back: { g: 'Body', label: 'Wider back', aim: 'size', m: { lats: 1, shoulders: 0.3 }, key: [VPULL, ROW],
      rule: 'Back width comes from the lats: vertical pulls and rows on at least 2 days.' },
    chest: { g: 'Body', label: 'Bigger chest', aim: 'size', m: { chest: 1, triceps: 0.3 }, key: [['bench_press', 'db_bench', 'incline_db_press', 'dips', 'deep_push_up', 'push_up', 'decline_push_up']],
      rule: 'A heavy press and a stretch-focused move (fly, deep push-up or dip) for the chest.' },
    arms: { g: 'Body', label: 'Bigger arms', aim: 'size', m: { biceps: 1, triceps: 1, forearms: 0.3 }, key: [['db_curl', 'bb_curl', 'hammer_curl'], ['oh_tri_ext', 'skull_crusher', 'tri_pushdown', 'diamond_push_up', 'dips']],
      rule: 'Direct curls and triceps extensions; overhead extensions grow the long head of the triceps.' },
    core: { g: 'Body', label: 'Abs and core', aim: 'size', m: { abs: 1, obliques: 0.6 }, key: [['hanging_leg_raise', 'plank', 'russian_twist']],
      rule: 'Weighted or hard core moves 2-3 times a week; visible abs also need low body fat.' },
    legs: { g: 'Body', label: 'Bigger legs', aim: 'size', m: { quads: 1, hamstrings: 0.8, glutes: 0.6, calves: 0.3 }, key: [['back_squat', 'goblet_squat', 'bulgarian_split', 'leg_press', 'walking_lunge'], ['rdl', 'db_rdl', 'deadlift']],
      rule: 'A squat pattern and a hinge pattern every week, both taken close to failure.' },
    glutes: { g: 'Body', label: 'Glutes', aim: 'size', m: { glutes: 1, hamstrings: 0.4 }, key: [['hip_thrust', 'glute_bridge'], ['rdl', 'db_rdl', 'bulgarian_split']], rule: 'Hip thrusts or bridges plus a deep lunge or hinge.' },
    calves: { g: 'Body', label: 'Calves', aim: 'size', m: { calves: 1 }, key: [['calf_raise']], rule: 'Slow calf raises with a full stretch, on 2-3 days.' },
    jump: { g: 'Aim', label: 'Jump higher', aim: 'power', m: { quads: 0.7, glutes: 0.7, calves: 0.7, hamstrings: 0.5 }, key: [['box_jump', 'depth_jump', 'broad_jump', 'jump_squat'], ['back_squat', 'bulgarian_split', 'goblet_squat', 'rdl', 'db_rdl'], ['pogo_hops', 'calf_raise']],
      rule: 'Jumps first in the session while fresh (3-5 reps, full rest), then heavy squats or hinges and calf/ankle work.' },
    stamina: { g: 'Aim', label: 'Stamina', aim: 'endurance', m: {}, key: [['jump_squat', 'pogo_hops', 'broad_jump', 'walking_lunge', 'split_squat_bw']],
      rule: 'Short rests (60-90 s), some 15-20 rep sets of big moves, and one conditioning finisher per day. Count any sports listed as conditioning and leg load.' },
    strength: { g: 'Aim', label: 'Strength', aim: 'strength', m: {}, key: [], rule: 'The first move each day is a heavy compound for 3-6 reps with long rests.' },
    lean: { g: 'Aim', label: 'Lean muscle', aim: 'size', all: 10, m: {}, key: [], rule: 'Gain muscle without fat: every major muscle at least 10 sets a week, 6-12 reps near failure, add load or reps weekly.' },
    toned: { g: 'Aim', label: 'Toned all over', aim: 'lean', all: 8, m: {}, key: [], rule: 'Whole-body coverage each week with compound moves, 8-15 reps.' },
    fatloss: { g: 'Aim', label: 'Lose fat', aim: 'lean', all: 6, m: {}, key: [], rule: 'Keep the heavy compounds to hold muscle, train with short rests; diet does most of the fat loss.' },
    flat_traps: { g: 'Fix', label: 'Flatter traps', aim: 'posture', m: { shoulders: 0.3 }, key: [LOWTRAP], avoid: ['shrug', 'farmer_carry', 'deadlift'],
      rule: 'Upper traps look big when they take over. No shrugs or heavy carries; build side and rear delts and lower traps. Lateral raises stay in: shoulders down, lead with the elbows, stop at shoulder height.' },
    trap_pain: { g: 'Fix', label: 'Trap or neck pain', aim: 'pain', m: {}, key: [LOWTRAP], avoid: ['shrug', 'farmer_carry', 'deadlift'],
      rule: 'Light lower-trap and shoulder-blade control work on most days (2-3 sets of 10-15 slow reps), no shrugging, overhead pressing moderate and pain-free.' },
    posture: { g: 'Fix', label: 'Better posture', aim: 'posture', m: { lats: 0.4, shoulders: 0.3 }, key: [LOWTRAP, ROW], rule: 'About 1.5 pulling sets for every pushing set; rear delts and lower traps every week.' },
  };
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
  return { PATTERN, ONE_DB, GOALS, setMinutes, dayMinutes, analyse, dumbbellList, snapKg, goalTargets, goalCheck, slotScore };
});
