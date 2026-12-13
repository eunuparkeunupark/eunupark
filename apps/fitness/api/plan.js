'use strict';
// Vercel serverless function: 목표·시간에 맞는 주간 운동 플랜을 Claude 가 짠다(task "build"), 또는 지금 플랜의 교체 제안을 준다(task "review").
// API 키는 브라우저에 가지 않는다.
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL            optional, default claude-sonnet-5-5
//   ALLOWED_EMAILS      optional, 쉼표 구분 (기본 tcoaep@gmail.com). "*" 이면 로그인한 모든 계정
// 로그인한 허용 계정만 부를 수 있다(Firebase ID 토큰 확인, SSO 커스텀 토큰은 sso_email 클레임).

const LIB = require('../exercises.json');
const COACH = require('../coach.js');

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MODEL = process.env.AI_MODEL || 'claude-sonnet-5-5';

const EX = {}; LIB.forEach(([id, name, p, s, eq]) => { EX[id] = { id, name, p, s, eq }; });
// 가진 기구(화면의 체크 목록과 같은 id). 운동마다 필요한 기구는 exercises.json 5번째 칸: ["db","bench"], "a|b" = 둘 중 하나.
const GEAR = { db: 'Dumbbells', barbell: 'Barbell + rack', bench: 'Bench', pullup: 'Pull-up bar', dip: 'Dip bars', pushup_bars: 'Push-up bars', cable: 'Cable machine', legpress: 'Leg press', box: 'Plyo box' };
const OLD_EQUIP = { gym: Object.keys(GEAR), home: ['db', 'pullup'], bw: ['pullup'] };
const canDo = (id, gear) => !!EX[id] && EX[id].eq.every((n) => n.split('|').some((g) => gear.includes(g)));
const LEVELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };
const LETTERS = 'ABCDEF';

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { why: 'Sign in to use the AI coach.' };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return { why: 'Your sign-in expired. Reload the page.' };
  const u = ((await r.json()).users || [])[0];
  if (!u) return { why: 'Your sign-in expired. Reload the page.' };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  if (!email) return { why: 'This account has no verified email.' };
  if (!ALLOWED.includes('*') && !ALLOWED.includes(String(email).toLowerCase())) return { why: `The AI coach isn't enabled for ${email}.` };
  return { email };
}

const SYSTEM = `You are an experienced strength & conditioning coach who designs efficient, evidence-based weekly training splits.
Use ONLY exercise ids from the library you are given; the athlete has no other equipment.
Method:
1. The athlete's goals come ranked (#1 matters most) with weekly set targets per muscle, key exercises and exercises to avoid, all worked out already. Follow them: hit each target as closely as the time allows, include at least one exercise from every key group, never use an avoided exercise, and follow each goal's rule. Higher-ranked goals win when time is short.
2. Weekly hard sets: use the targets given; muscles without a target get 6-10. Count a secondary muscle as half a set. Train each priority muscle on at least 2 days and avoid hitting the same muscle hard on back-to-back days. Keep push/pull and knee/hip balance.
3. Reps: use each exercise's rep range from the library. Small muscles (side and rear delts, calves, forearms) grow with light weight and 12-20 reps, never 6; heavy barbell lifts 5-12; jumps 3-8 explosive reps; holds in seconds such as "30s". Explosive and heavy compounds first in a day, isolation last.
4. Time: a set of 3-6 reps or a jump costs 3 minutes with rest, 7-14 reps 2.5, 15+ reps or holds 2, plus a 5-minute warm-up. Never exceed the session length; use exactly the requested number of exercises per day and cut sets (at least 1) when time is tight.
5. Level: beginners 2-3 sets of simple, stable moves; advanced athletes more volume and harder variations.
6. Use the athlete profile: pick starting loads for their sex, age, height and body weight and level (about 2 reps in reserve), and avoid moves that conflict with their injuries or limits.
7. kg is the load: per dumbbell for dumbbell moves (must be one of the dumbbells they own), total bar weight for barbell moves (never above their maximum), machine stack weight for machines, 0 for bodyweight. Every dumbbell, barbell or cable exercise needs kg > 0: a weight this athlete can lift for the given reps with about 2 reps left (lighter for more reps).
Before answering, check your plan against steps 2-4 and fix it.
Reps is a short string such as "8", "12", "30s" or "5/leg". Keep every reason short, concrete and in English; when it helps, give numbers such as "Chest 8 → 14 sets/week".
Answer only with the JSON object.`;

const EXI = { type: 'object', additionalProperties: false, required: ['id', 'sets', 'reps', 'kg'], properties: { id: { type: 'string' }, sets: { type: 'integer' }, reps: { type: 'string' }, kg: { type: 'number' } } };
const SUGG = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['day', 'slot', 'type', 'to', 'reason'], properties: { day: { type: 'string' }, slot: { type: 'integer' }, type: { type: 'string', enum: ['swap', 'dose'] }, to: EXI, reason: { type: 'string' } } } };
const SCHEMA = {
  build: {
    type: 'object', additionalProperties: false, required: ['summary', 'days', 'suggestions'],
    properties: {
      summary: { type: 'string' },
      days: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['focus', 'exercises'], properties: {
        focus: { type: 'string' },
        exercises: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'sets', 'reps', 'kg', 'why'], properties: { id: { type: 'string' }, sets: { type: 'integer' }, reps: { type: 'string' }, kg: { type: 'number' }, why: { type: 'string' } } } },
      } } },
      suggestions: SUGG,
    },
  },
  review: { type: 'object', additionalProperties: false, required: ['suggestions'], properties: { suggestions: SUGG } },
};

async function claude(task, user) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, max_tokens: 8000, system: SYSTEM, messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA[task] } },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('anthropic', r.status, j.error); throw Object.assign(new Error('The AI coach is unavailable right now. Try again later.'), { status: 502 }); }
  if (j.usage) console.log('[ai-usage]', JSON.stringify({ app: 'fitness', task, model: MODEL, in: j.usage.input_tokens, out: j.usage.output_tokens }));
  if (j.stop_reason === 'refusal') throw Object.assign(new Error('The coach declined this request. Rephrase your goal.'), { status: 502 });
  if (j.stop_reason === 'max_tokens') throw Object.assign(new Error('The plan came back cut short. Try fewer days.'), { status: 502 });
  const text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  try { return JSON.parse(text); } catch { throw Object.assign(new Error("The coach's answer came back malformed. Try again."), { status: 502 }); }
}

const num = (v, lo, hi) => { const x = parseFloat(v); return Number.isFinite(x) && x >= lo && x <= hi ? Math.round(x * 4) / 4 : null; };
// 프로필·기구 정보(화면에서 온 값)를 범위 안으로
function cleanProfile(p) {
  p = p && typeof p === 'object' ? p : {};
  return {
    sex: ['male', 'female'].includes(p.sex) ? p.sex : '', age: num(p.age, 10, 90), height: num(p.height, 120, 230), weight: num(p.weight, 30, 250),
    notes: String(p.notes || '').replace(/[\r\n]+/g, ' ').slice(0, 200).trim(),
  };
}
function cleanDumbbells(d) {
  if (!d || typeof d !== 'object') return null;
  if (d.mode === 'adjustable') { const min = num(d.min, 0.5, 100), max = num(d.max, 0.5, 100), step = num(d.step, 0.5, 20) || 2; return min && max && max >= min ? { mode: 'adjustable', min, max, step } : null; }
  const pairs = (Array.isArray(d.pairs) ? d.pairs : []).slice(0, 20).map((x) => ({ kg: num(x && x.kg, 0.5, 100), count: Math.max(0, Math.min(20, parseInt(x && x.count, 10) || 0)) })).filter((x) => x.kg && x.count);
  return pairs.length ? { mode: 'fixed', pairs } : null;
}
const fmtKg = (k) => `${k} kg`;
const MNAME = { chest: 'Chest', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques', traps: 'Traps', lats: 'Back', lowerback: 'Lower back', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings', calves: 'Calves' };
// 목표: [{id, detail}] 순위대로(사람 그림에서 고른 근육). 옛 arms·legs 는 풀어서, 모르는 id 는 버린다(coach.js upgradeGoals).
const cleanGoals = (goals) => COACH.upgradeGoals(goals).map((g) => ({ id: g.id, detail: g.detail.replace(/[\r\n]+/g, ' ').trim() }));
// 목표 칸(빠진 핵심 운동)에 넣을 기본 양
const DOSE = { lateral_raise: [3, '15', 6], rear_fly: [3, '15', 6], prone_y_raise: [3, '12', 0], scap_pull_up: [3, '10', 0], face_pull: [3, '15', 15], calf_raise: [3, '15', 0], plank: [3, '40s', 0], side_plank: [3, '30s', 0], wall_sit: [3, '45s', 0], cable_lateral_raise: [3, '15', 5], single_leg_calf_raise: [3, '12', 0], seated_calf_raise: [3, '15', 0], wrist_curl: [3, '15', 6], reverse_wrist_curl: [3, '15', 4], nordic_curl: [3, '5', 0], crunch: [3, '15', 0], lying_leg_raise: [3, '12', 0], dead_bug: [3, '10', 0], bicycle_crunch: [3, '20', 0] };

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const who = await verify(req);
    if (!who.email) return res.status(401).json({ error: who.why });
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    if (!b || typeof b !== 'object') return res.status(400).json({ error: 'Bad request.' });
    const task = b.task === 'review' ? 'review' : 'build';
    const n = Math.max(1, Math.min(6, parseInt(b.days, 10) || 3));
    const per = Math.max(1, Math.min(10, parseInt(b.perDay, 10) || 4));
    const minutes = Math.max(20, Math.min(150, parseInt(b.minutes, 10) || 60));
    const level = LEVELS[b.level] ? b.level : 'intermediate';
    const gear = Array.isArray(b.gear) ? [...new Set(b.gear.map(String).filter((g) => GEAR[g]))] : (OLD_EQUIP[b.equip] || OLD_EQUIP.gym);
    const profile = cleanProfile(b.profile), dumbbells = gear.includes('db') ? cleanDumbbells(b.dumbbells) : null;
    const barMax = gear.includes('barbell') ? num(b.barbellMax, 10, 500) || 0 : 0;
    const LIMIT = minutes + 3;
    const cleanEx = (x, withWhy, keepAvoid) => {
      const id = String((x && x.id) || '');
      if (!EX[id] || !canDo(id, gear) || (!keepAvoid && tg.avoid.includes(id))) return null;
      let reps = String(x.reps == null ? '10' : x.reps).slice(0, 8) || '10', kg = x.kg;
      // 모델이 준 반복·무게는 운동별 범위로 맞춘다(사용자가 지금 가진 플랜은 그대로 두고 제안으로 고친다)
      if (!keepAvoid) { const f = COACH.fitDose(id, reps, kg); reps = f.reps; kg = f.kg; }
      const o = { id, sets: Math.max(1, Math.min(6, parseInt(x.sets, 10) || 3)), reps, kg: COACH.snapKg(id, kg, EX[id], dumbbells, barMax) };
      if (withWhy) o.why = String(x.why || '').slice(0, 240);
      return o;
    };
    // 제안 검사: 칸이 있고 채워져 있음, 교체면 다른 운동이고 그날 중복 없음, 양 조절이면 실제로 달라짐, 시간 안 넘음. 같은 칸은 한 번만.
    const cleanSuggs = (arr, plan) => {
      const seen = new Set();
      return (Array.isArray(arr) ? arr : []).map((s) => {
        const day = String((s && s.day) || '').toUpperCase().slice(0, 1), di = LETTERS.slice(0, n).indexOf(day), slot = (parseInt(s && s.slot, 10) || 1) - 1;
        const d = plan[di], cur = d && d.slots[slot], to = cleanEx(s && s.to);
        if (!cur || !to || seen.has(day + slot)) return null;
        const type = to.id === cur.id ? 'dose' : 'swap';
        if (type === 'swap' && d.slots.some((x) => x && x.id === to.id)) return null;
        if (type === 'dose' && to.sets === cur.sets && to.reps === cur.reps && to.kg === (cur.kg || 0)) return null;
        const after = d.slots.map((x, k) => (k === slot ? to : x));
        if (COACH.dayMinutes(after) > Math.max(LIMIT, COACH.dayMinutes(d.slots))) return null;
        seen.add(day + slot);
        return { day, slot: slot + 1, type, to, reason: String((s && s.reason) || '').slice(0, 300) };
      }).filter(Boolean).slice(0, 4);
    };
    const goals = cleanGoals(b.goals);
    const other = String(b.other || '').replace(/[\r\n]+/g, ' ').slice(0, 160).trim();
    const tg = COACH.goalTargets(goals);
    const ok = (id) => canDo(id, gear) && !tg.avoid.includes(id);
    if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'The AI coach is not set up yet (missing ANTHROPIC_API_KEY).' });

    const repTxt = (id) => { const r = COACH.repRange(id); return `${r.lo}-${r.hi}${r.unit}`; };
    const lib = LIB.filter((r) => ok(r[0])).map(([id, name, p, s]) => `${id}: ${name} — primary ${p.join('/')}${s.length ? `, secondary ${s.join('/')}` : ''}; reps ${repTxt(id)}`).join('\n');
    const athlete = [profile.sex, profile.age && `${profile.age} years`, profile.height && `${profile.height} cm`, profile.weight && `${profile.weight} kg`].filter(Boolean).join(', ') || 'not given';
    const dbList = COACH.dumbbellList(dumbbells);
    const dbText = !gear.includes('db') ? '' : !dumbbells ? 'Dumbbells: weights not given (suggest sensible loads).' : dumbbells.mode === 'adjustable'
      ? `Dumbbells: an adjustable pair, ${dumbbells.min}-${dumbbells.max} kg in ${dumbbells.step} kg steps.`
      : `Dumbbells owned: ${dbList.map((p) => `${fmtKg(p.kg)} x${p.count}`).join(', ')}. A two-dumbbell move needs a pair of the same weight; one-dumbbell moves are ${COACH.ONE_DB.join(', ')}.`;
    const goalTxt = goals.length ? goals.map((g, r) => {
      const G = COACH.GOALS[g.id];
      const keys = G.key.map((grp) => grp.filter(ok)).filter((grp) => grp.length).map((grp) => grp.join(' or '));
      return `#${r + 1} ${G.label}${g.detail ? ` (${g.detail})` : ''}. ${G.rule}${keys.length ? ` Key exercises (one from each): ${keys.join('; ')}.` : ''}`;
    }).join('\n') : '#1 General fitness';
    const tgTxt = Object.entries(tg.muscles).sort((x, y) => x[1].rank - y[1].rank || y[1].lo - x[1].lo).map(([m, v]) => `${m} ${v.lo}-${v.hi}`).join(', ');
    const head = `Athlete goals, ranked:\n${goalTxt}\n${tgTxt ? `Weekly set targets: ${tgTxt}. The #1 goal's main muscle on at least ${Math.min(3, n)} days.\n` : ''}${tg.avoid.length ? `Never use: ${tg.avoid.join(', ')}.\n` : ''}${other ? `Other training each week: ${other}. Count it in the weekly load.\n` : ''}\nAthlete: ${athlete}. Level: ${LEVELS[level]}.${profile.notes ? ` Injuries or limits: ${profile.notes}.` : ''}\nSession length: ${minutes} minutes.\nEquipment owned: ${gear.length ? gear.map((g) => GEAR[g]).join(', ') : 'none (bodyweight only)'}. Nothing else is available, so use only exercises from the library below.${dbText ? `\n${dbText}` : ''}${barMax ? `\nBarbell: at most ${barMax} kg total.` : ''}\n\nExercise library (id: name — muscles; rep range):\n${lib}\n\n`;
    const LIBEX = {}; LIB.forEach(([id, , p, sec]) => { LIBEX[id] = { p, s: sec }; });
    const report = (plan) => {
      const a = COACH.analyse(plan, LIBEX);
      const ms = Object.entries(a.muscles).sort((x, y) => y[1].sets - x[1].sets).map(([m, v]) => `${m} ${v.sets} sets on ${v.days} day${v.days > 1 ? 's' : ''}`).join(', ');
      const untouched = ['chest', 'shoulders', 'biceps', 'triceps', 'lats', 'traps', 'abs', 'quads', 'hamstrings', 'glutes', 'calves'].filter((m) => !a.muscles[m]);
      const gc = COACH.goalCheck(plan, goals, LIBEX, ok);
      const tgt = gc.muscles.map((x) => `${x.m} ${x.now}/${x.lo}${x.now < x.lo ? ' UNDER' : ''}`).join(', ');
      const miss = gc.missing.map((x) => `${COACH.GOALS[x.goal].label} needs one of ${x.options.join(', ')}`).join('; ');
      return `${tgt ? `Goal targets (now/target sets): ${tgt}.\n` : ''}${miss ? `MISSING key exercises: ${miss}.\n` : ''}${gc.avoided.length ? `Avoided exercises in the plan: ${gc.avoided.map((x) => `${LETTERS[x.di]}${x.i + 1} ${x.id}`).join(', ')}.\n` : ''}Weekly sets per muscle (secondary counts half): ${ms || 'none'}.${untouched.length ? ` Not trained: ${untouched.join(', ')}.` : ''}\n`
        + `Minutes per day (limit ${minutes}): ${a.minutes.map((m, i) => `${LETTERS[i]} ${m}${m > minutes ? ' OVER' : ''}`).join(', ')}.\n`
        + `Sets per movement pattern: ${Object.entries(a.patterns).map(([k, v]) => `${k} ${v}`).join(', ')}.`;
    };
    const SUGG_ASK = `Rank up to 4 single-slot changes by how much they move the athlete toward the goal: "swap" (a different exercise in that slot) or "dose" (same exercise, new sets, reps or kg). Fix the biggest gaps first: priority muscles under target, days over the time limit, missing patterns, poor exercise order or loads that don't fit the athlete. Never repeat an exercise within a day. Each reason under 120 characters, with numbers.`;
    let user, plan = null;
    if (task === 'build') {
      user = head + `Design ${n} training days labelled ${LETTERS.slice(0, n).split('').join(', ')}, in that order, each with exactly ${per} exercises. Give each day a short focus label (e.g. "Pull & Arms"), each exercise a reason under 90 characters, and a summary sentence under 140 characters naming the priorities. Then add 2-3 optional changes the athlete might prefer (day letter, 1-based slot). ${SUGG_ASK}`;
    } else {
      plan = (Array.isArray(b.plan) ? b.plan : []).slice(0, n).map((d) => ({ focus: String((d && d.focus) || '').slice(0, 28), slots: ((d && Array.isArray(d.slots)) ? d.slots.slice(0, 10) : []).map((x) => (x ? cleanEx(x, false, true) : null)) }));
      const txt = plan.map((d, i) => `Day ${LETTERS[i]}${d.focus ? ` (${d.focus})` : ''}:\n` + d.slots.map((c, k) => `  ${LETTERS[i]}${k + 1}: ${c ? `${c.id} ${c.sets}x${c.reps}${c.kg ? ` @ ${c.kg} kg` : ''}` : '(empty)'}`).join('\n')).join('\n');
      user = head + `Current plan:\n${txt}\n\nAnalysis of the current plan:\n${report(plan)}\n\n${SUGG_ASK}`;
    }
    // 코드가 직접 만드는 제안: 순위 1~3 목표의 핵심 운동이 빠졌으면(또는 피할 운동이 있으면) 목표에 가장 덜 쓰이는 칸에 넣는다
    const fixes = (pl, fill) => {
      const gc = COACH.goalCheck(pl.map((d) => ({ slots: d.slots })), goals, LIBEX, ok), out = [], used = new Set();
      const before = gc.analysis.muscles;
      const pick = (id) => {
        let best = null;
        pl.forEach((d, di) => {
          if (d.slots.some((x) => x && x.id === id)) return;
          d.slots.forEach((x, i) => {
            if (used.has(di + ':' + i) || (!x && !fill)) return;
            const sc = x ? COACH.slotScore(x.id, goals, LIBEX) : -2;
            const after = d.slots.map((y, k) => (k === i ? { id, sets: 3, reps: '12' } : y));
            if (COACH.dayMinutes(after) > Math.max(LIMIT, COACH.dayMinutes(d.slots))) return;
            if (!best || sc < best.sc) best = { di, i, sc };
          });
        });
        return best && best.sc < 6 ? best : null;
      };
      const add = (id, why) => {
        const at = pick(id); if (!at) return;
        const cur = pl[at.di].slots[at.i];
        const [sets, reps, kg] = DOSE[id] || [3, '10', 0];
        const to = cleanEx({ id, sets, reps, kg }); if (!to) return;
        const m = EX[id].p[0], was = (before[m] || {}).sets || 0, name = MNAME[m] || m;
        used.add(at.di + ':' + at.i);
        // 빈 칸(만들 때 모델이 덜 채운 칸)은 제안 대신 바로 채운다
        if (!cur) { to.why = why.slice(0, 240); pl[at.di].slots[at.i] = to; return; }
        out.push({ day: LETTERS[at.di], slot: at.i + 1, type: 'swap', to, reason: `${why}${cur ? (tg.avoid.includes(cur.id) ? ` ${EX[cur.id].name} works against your goals.` : ` ${EX[cur.id].name} helps your goals least.`) : ''} ${name} ${was} → ${was + sets} sets/week.`.slice(0, 300), _cur: cur });
      };
      const seenKey = new Set();
      gc.missing.filter((x) => x.rank <= 2 && !seenKey.has(x.options[0]) && seenKey.add(x.options[0])).slice(0, 2).forEach((x) => add(x.options[0], `${COACH.GOALS[x.goal].label} (#${x.rank + 1}) has no ${EX[x.options[0]].name}.`));
      // 남은 피할 운동은 그 칸에서 목표에 가장 도움이 되는 운동으로
      gc.avoided.filter((x) => !used.has(x.di + ':' + x.i)).slice(0, 2).forEach((x) => {
        const d = pl[x.di], g = COACH.GOALS[goals.find((q) => (COACH.GOALS[q.id] || {}).avoid && COACH.GOALS[q.id].avoid.includes(x.id)).id];
        const alt = Object.keys(EX).filter((id) => ok(id) && !d.slots.some((y) => y && y.id === id)).sort((a, b) => COACH.slotScore(b, goals, LIBEX) - COACH.slotScore(a, goals, LIBEX))[0];
        if (!alt) return;
        const [sets, reps, kg] = DOSE[alt] || [3, '10', 0];
        const to = cleanEx({ id: alt, sets, reps, kg }); if (!to) return;
        used.add(x.di + ':' + x.i);
        out.push({ day: LETTERS[x.di], slot: x.i + 1, type: 'swap', to, reason: `${EX[x.id].name} works against "${g.label}". ${EX[alt].name} fits your goals better.` });
      });
      // 반복이 그 운동 범위를 벗어난 칸(예: 사이드 레터럴 레이즈 6회) → 같은 운동, 반복·무게만 바꾸는 제안
      let doses = 0;
      pl.forEach((d, di) => d.slots.forEach((x, i) => {
        if (!x || doses >= 2 || used.has(di + ':' + i)) return;
        const f = COACH.fitDose(x.id, x.reps, x.kg); if (!f.changed) return;
        const rg = COACH.repRange(x.id), was = parseInt(x.reps, 10) || 0, now = parseInt(f.reps, 10) || 0, unit = rg.unit === 's' ? ' seconds' : ' reps';
        const to = { id: x.id, sets: x.sets, reps: f.reps, kg: COACH.snapKg(x.id, f.kg, EX[x.id], dumbbells, barMax) };
        const load = x.kg > 0 && to.kg !== x.kg ? ` at ${to.kg} kg instead of ${x.kg} kg` : '';
        used.add(di + ':' + i); doses++;
        out.push({ day: LETTERS[di], slot: i + 1, type: 'dose', to, reason: `${was}${unit} is too ${now > was ? 'few' : 'many'} for ${EX[x.id].name}: ${f.reps}${rg.unit === 's' ? '' : ' reps'}${load} (best ${rg.lo}-${rg.hi}${unit}).` });
      }));
      return out.map(({ _cur, ...s }) => s);
    };
    // 모델 제안 중 상위 목표의 핵심 운동을 빼 버리는 것은 버린다
    const keyGaps = (pl) => COACH.goalCheck(pl, goals, LIBEX, ok).missing.filter((x) => x.rank <= 2).length;
    const merge = (mine, model, pl) => {
      const taken = new Set(mine.map((s) => s.day + s.slot)), gaps = keyGaps(pl);
      return mine.concat(model.filter((s) => {
        if (taken.has(s.day + s.slot) || mine.some((m) => m.day === s.day && m.to.id === s.to.id)) return false;
        const di = LETTERS.indexOf(s.day), after = pl.map((d, k) => (k === di ? { slots: d.slots.map((x, j) => (j === s.slot - 1 ? s.to : x)) } : d));
        return keyGaps(after) <= gaps;
      })).slice(0, 4);
    };
    const out = await claude(task, user);
    if (task === 'review') return res.status(200).json({ suggestions: merge(fixes(plan), cleanSuggs(out.suggestions, plan), plan) });
    const days = (Array.isArray(out.days) ? out.days : []).slice(0, n).map((d) => ({
      focus: String((d && d.focus) || '').slice(0, 28),
      exercises: ((d && Array.isArray(d.exercises)) ? d.exercises : []).map((x) => cleanEx(x, true)).filter(Boolean).slice(0, per),
    }));
    const built = Array.from({ length: n }, (_, i) => { const sl = days[i] ? days[i].exercises.slice() : []; while (sl.length < per) sl.push(null); return { slots: sl }; });
    const mine = fixes(built, true);
    built.forEach((d, i) => { if (days[i]) days[i].exercises = d.slots.filter(Boolean); });
    return res.status(200).json({ summary: String(out.summary || '').slice(0, 200), days, suggestions: merge(mine, cleanSuggs(out.suggestions, built), built) });
  } catch (e) {
    console.error('plan', e);
    return res.status(e.status || 500).json({ error: e.status ? String(e.message) : 'Something went wrong. Try again.' });
  }
};
module.exports.__test = { cleanProfile, cleanDumbbells, cleanGoals };
