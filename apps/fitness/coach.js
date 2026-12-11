// Fitness 코칭 계산(화면·서버 공용, AI 없이 코드로): 세트당 시간, 하루 시간, 주간 부위별 세트 수, 동작 패턴, 덤벨 무게 맞추기.
// 브라우저: <script src="coach.js"> → window.COACH. 서버: require('../coach.js').
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.COACH = make();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PATTERN = {
    push: ['push_up', 'diamond_push_up', 'decline_push_up', 'deep_push_up', 'bench_press', 'incline_db_press', 'db_bench', 'db_fly', 'cable_cross', 'dips', 'db_shoulder_press', 'ohp', 'lateral_raise'],
    pull: ['pull_up', 'chin_up', 'inverted_row', 'db_row', 'bb_row', 'lat_pulldown', 'face_pull', 'rear_fly'],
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
  return { PATTERN, ONE_DB, setMinutes, dayMinutes, analyse, dumbbellList, snapKg };
});
