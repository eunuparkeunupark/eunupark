'use strict';
// Vercel serverless function: 목표·시간에 맞는 주간 운동 플랜을 Claude 가 짠다(task "build"), 또는 지금 플랜의 교체 제안을 준다(task "review").
// API 키는 브라우저에 가지 않는다.
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL            optional, default claude-sonnet-5-5
//   ALLOWED_EMAILS      optional, 쉼표 구분 (기본 tcoaep@gmail.com). "*" 이면 로그인한 모든 계정
// 로그인한 허용 계정만 부를 수 있다(Firebase ID 토큰 확인, SSO 커스텀 토큰은 sso_email 클레임).

const LIB = require('../exercises.json');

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

const SYSTEM = `You are an experienced strength & conditioning coach who designs weekly training splits.
Use ONLY exercise ids from the library you are given. Budget every set at 2.5 minutes including rest, plus a 5-minute warm-up per session, and never exceed the athlete's session length.
Prioritise the athlete's goals (jumping or dunking → plyometrics, lower-body power and calves; bigger chest → chest volume; stronger arms → biceps and triceps), keep weekly push/pull/legs balance, put heavy or explosive moves first in a day, use exactly the number of exercises per day the athlete asks for (lower sets, never drop exercises, when time is tight) and never repeat an exercise within a day.
Reps is a short string such as "8", "12", "30s" or "5/leg". Keep every reason short and concrete, in English.
Answer only with the JSON object.`;

const EXI = { type: 'object', additionalProperties: false, required: ['id', 'sets', 'reps'], properties: { id: { type: 'string' }, sets: { type: 'integer' }, reps: { type: 'string' } } };
const SUGG = { type: 'array', items: { type: 'object', additionalProperties: false, required: ['day', 'slot', 'to', 'reason'], properties: { day: { type: 'string' }, slot: { type: 'integer' }, to: EXI, reason: { type: 'string' } } } };
const SCHEMA = {
  build: {
    type: 'object', additionalProperties: false, required: ['summary', 'days', 'suggestions'],
    properties: {
      summary: { type: 'string' },
      days: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['focus', 'exercises'], properties: {
        focus: { type: 'string' },
        exercises: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'sets', 'reps', 'why'], properties: { id: { type: 'string' }, sets: { type: 'integer' }, reps: { type: 'string' }, why: { type: 'string' } } } },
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

const cleanEx = (x, withWhy) => {
  const id = String((x && x.id) || '');
  if (!EX[id]) return null;
  const o = { id, sets: Math.max(1, Math.min(6, parseInt(x.sets, 10) || 3)), reps: String(x.reps == null ? '10' : x.reps).slice(0, 8) || '10' };
  if (withWhy) o.why = String(x.why || '').slice(0, 240);
  return o;
};
const cleanSuggs = (arr, n, gear) => (Array.isArray(arr) ? arr : []).slice(0, 4).map((s) => ({
  day: String(s.day || '').toUpperCase().slice(0, 1), slot: parseInt(s.slot, 10) || 1, to: cleanEx(s.to), reason: String(s.reason || '').slice(0, 300),
})).filter((s) => s.to && canDo(s.to.id, gear) && LETTERS.slice(0, n).includes(s.day));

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
    const goal = String(b.goal || '').replace(/\r/g, '').slice(0, 600).trim() || 'General fitness';
    if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'The AI coach is not set up yet (missing ANTHROPIC_API_KEY).' });

    const lib = LIB.filter((r) => canDo(r[0], gear)).map(([id, name, p, s]) => `${id}: ${name} — primary ${p.join('/')}${s.length ? `, secondary ${s.join('/')}` : ''}`).join('\n');
    const head = `Athlete goals (their own words):\n${goal}\n\nSession length: ${minutes} minutes (at most ${Math.floor((minutes - 5) / 2.5)} total sets per day). Level: ${LEVELS[level]}. Equipment owned: ${gear.length ? gear.map((g) => GEAR[g]).join(', ') : 'none (bodyweight only)'}. Nothing else is available, so use only exercises from the library below.\n\nExercise library (id: name — muscles):\n${lib}\n\n`;
    let user;
    if (task === 'build') {
      user = head + `Design ${n} training days labelled ${LETTERS.slice(0, n).split('').join(', ')}, in that order, each with exactly ${per} exercises (fit the session length by choosing the sets, at least 1 set each). Give each day a short focus label (e.g. "Pull & Arms"), each exercise a reason under 90 characters, a summary sentence under 140 characters, and 2-3 optional single-slot swaps the athlete might prefer (day letter, 1-based slot).`;
    } else {
      const plan = (Array.isArray(b.plan) ? b.plan : []).slice(0, n).map((d, i) => `Day ${LETTERS[i]}${d && d.focus ? ` (${String(d.focus).slice(0, 28)})` : ''}:\n` +
        ((d && Array.isArray(d.slots)) ? d.slots.slice(0, 10) : []).map((x, k) => { const c = cleanEx(x); return `  ${LETTERS[i]}${k + 1}: ${c ? `${c.id} ${c.sets}x${c.reps}` : '(empty)'}`; }).join('\n')).join('\n');
      user = head + `Current plan:\n${plan}\n\nSuggest up to 3 single-slot swaps (day letter, 1-based slot of a filled slot) that would best move the athlete toward their goals or fix imbalance or time overruns. Each reason under 120 characters.`;
    }
    const out = await claude(task, user);
    if (task === 'review') return res.status(200).json({ suggestions: cleanSuggs(out.suggestions, n, gear) });
    const days = (Array.isArray(out.days) ? out.days : []).slice(0, n).map((d) => ({
      focus: String((d && d.focus) || '').slice(0, 28),
      exercises: ((d && Array.isArray(d.exercises)) ? d.exercises : []).map((x) => cleanEx(x, true)).filter((x) => x && canDo(x.id, gear)).slice(0, per),
    }));
    return res.status(200).json({ summary: String(out.summary || '').slice(0, 200), days, suggestions: cleanSuggs(out.suggestions, n, gear) });
  } catch (e) {
    console.error('plan', e);
    return res.status(e.status || 500).json({ error: e.status ? String(e.message) : 'Something went wrong. Try again.' });
  }
};
