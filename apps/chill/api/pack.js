'use strict';
// Vercel serverless function: 게임 팩(단어·밸런스 질문)을 Claude 가 만든다. 로그인한 사람(손님 포함) 모두, 결제를 열면(PAID) Plus 만. API 키는 브라우저에 가지 않는다.
// Env vars (Vercel → chill 프로젝트 → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL_FAST       optional, default claude-haiku-5-5
//   PACK_DAILY_MAX      optional, 한 사람 하루 횟수(기본 30)
//   PACK_DAILY_ALL      optional, 모두 합쳐 하루 횟수(기본 300). 손님 계정은 얼마든지 만들 수 있어서 비용을 여기서 막는다
// Plus 확인: 관리자(SSO 클레임) 또는 Firestore chill_plus/{uid}.until. 횟수는 chill_ai/{uid_날짜}.n 과 chill_ai/{all_날짜}.n 을 부른 사람 토큰으로 +1(규칙이 +1 만 허락).
const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const PROJECT = 'whyhot-60910', DB = `projects/${PROJECT}/databases/(default)/documents`, FS = 'https://firestore.googleapis.com/v1/';
const MODEL = process.env.AI_MODEL_FAST || 'claude-haiku-5-5';
const MAX = Number(process.env.PACK_DAILY_MAX) > 0 ? Number(process.env.PACK_DAILY_MAX) : 30;
const MAX_ALL = Number(process.env.PACK_DAILY_ALL) > 0 ? Number(process.env.PACK_DAILY_ALL) : 300;
const PAID = false; // js/plus.js 의 PAID, firestore.rules 의 chillPaid() 와 같게
const ADMINS = ['tcoaep@gmail.com']; // firebase/firestore.rules 의 waeAdmin() 과 같게
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
const fail = (status, message) => Object.assign(new Error(message), { status });

async function verify(req) {
  const h = req.headers.authorization || '', token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) throw fail(401, '로그인이 필요해요');
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }) });
  const u = r.ok ? ((await r.json()).users || [])[0] : null;
  if (!u) throw fail(401, '로그인을 확인하지 못했어요');
  if (!PAID) return { token, uid: u.localId };
  // 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다
  let c = {}; try { c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); } catch { /* 클레임 없음 */ }
  if (c.sso_email_verified === true && ADMINS.includes(c.sso_email)) return { token, uid: u.localId };
  const p = await fetch(`${FS}${DB}/chill_plus/${encodeURIComponent(u.localId)}`, { headers: { Authorization: `Bearer ${token}` } });
  const v = p.ok ? ((await p.json()).fields || {}).until : null;
  if (!(Number(v && (v.integerValue ?? v.doubleValue)) > Date.now())) throw fail(403, 'Plus 에서 쓸 수 있어요');
  return { token, uid: u.localId };
}
async function bump(token, who, max, msg) {
  const r = await fetch(`${FS}${DB}:commit`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ transform: { document: `${DB}/chill_ai/${who}_${today()}`, fieldTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }] } }] }),
  });
  if (!r.ok) { console.error('pack count', r.status, (await r.text()).slice(0, 200)); throw fail(502, '지금은 AI 를 쓸 수 없어요'); }
  const j = await r.json(), n = Number(j.writeResults?.[0]?.transformResults?.[0]?.integerValue);
  if (!Number.isFinite(n)) throw fail(502, '지금은 AI 를 쓸 수 없어요');
  if (n > max) throw fail(429, msg);
}

const SYSTEM = {
  words: `You write word lists for Korean party games played by friends on a video call (guess the drawing, charades, initial-consonant quiz, liar game).
Given a topic, return 30 different words or short names that belong to it.
- Korean, 2 to 10 characters each, the way people normally write them. Real things people who know the topic would recognise.
- Concrete enough to draw, act out or describe. No explanations, numbering or duplicates, and none of the words already in the list.
- Nothing sexual, hateful, or about private individuals. If the topic asks for that, return an empty list.`,
  balance: `You write "would you rather" questions (밸런스 게임) for friends on a video call.
Given a topic, return 12 different questions, each with two options a and b.
- Natural casual Korean, each option at most 20 characters. The two options must be close enough that friends will really argue about them.
- No explanations or duplicates, and none of the questions already in the list.
- Nothing sexual, hateful, or about private individuals. If the topic asks for that, return an empty list.`,
};
const str = { type: 'string' }, arr = (items) => ({ type: 'object', additionalProperties: false, required: ['items'], properties: { items: { type: 'array', items } } });
const SCHEMA = { words: arr(str), balance: arr({ type: 'object', additionalProperties: false, required: ['a', 'b'], properties: { a: str, b: str } }) };

async function claude(kind, topic, have) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, max_tokens: 8000, system: SYSTEM[kind], messages: [{ role: 'user', content: JSON.stringify({ topic, already: have }) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA[kind] } },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error('pack ai', r.status, j.error && j.error.message); throw fail(502, 'AI 가 대답하지 않았어요'); }
  if (j.usage) console.log('[ai-usage]', JSON.stringify({ app: 'chill', task: 'pack', model: MODEL, in: j.usage.input_tokens, out: j.usage.output_tokens }));
  if (j.stop_reason !== 'end_turn') throw fail(502, '이 주제로는 만들지 못했어요');
  try { return JSON.parse((j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('')).items; } catch { throw fail(502, '만들지 못했어요'); }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    if (!process.env.ANTHROPIC_API_KEY) throw fail(503, 'AI 가 아직 연결되지 않았어요');
    let b = req.body; if (typeof b === 'string') try { b = JSON.parse(b); } catch { b = {}; }
    const kind = b && b.kind === 'balance' ? 'balance' : 'words', topic = String((b && b.topic) || '').trim().slice(0, 60);
    if (!topic) throw fail(400, '주제를 적어 주세요');
    const have = (Array.isArray(b.have) ? b.have : []).slice(0, 60).map((x) => (typeof x === 'string' ? x.slice(0, 20) : `${String(x && x.a).slice(0, 40)} / ${String(x && x.b).slice(0, 40)}`));
    const { token, uid } = await verify(req);
    await bump(token, uid, MAX, '오늘은 다 썼어요. 내일 다시 할 수 있어요'); await bump(token, 'all', MAX_ALL, '오늘은 AI 를 모두 썼어요. 내일 다시 할 수 있어요');
    const items = await claude(kind, topic, have);
    return res.status(200).json({ items: Array.isArray(items) ? items.slice(0, 60) : [] });
  } catch (e) {
    if (!e.status) console.error('pack', e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : '지금은 AI 를 쓸 수 없어요' });
  }
};
