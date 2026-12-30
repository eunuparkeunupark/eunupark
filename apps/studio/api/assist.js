// EP Studio 의 AI 채팅(맨 아래 알약). 브라우저가 대화와 프로젝트 요약을 보내면 Claude 가 답하거나 도구를 부른다.
// 도구는 브라우저가 실행하고 결과를 다시 보낸다: 이 함수는 상태를 갖지 않는다.
//   GET                     → { ok }                    이 계정이 AI 를 쓸 수 있는지 (아니면 401/403)
//   POST { app, messages }  → { content, stop_reason }  app: music|video|photo|design|house
// 지시문과 도구 정의는 _lib/assist-tools.js 에만 있다(브라우저가 보낸 것은 쓰지 않는다).
//
//   ANTHROPIC_API_KEY   필수
//   AI_MODEL_ASSIST     optional, 기본 claude-sonnet-5-6
//   ALLOWED_EMAILS      optional, 쉼표 구분 (기본 tcoaep@gmail.com)
// 로그인한 허용 계정만 부를 수 있고, 계정마다 10분에 LIMIT 번까지.

const { APPS } = require('./_lib/assist-tools.js');

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MODEL = process.env.AI_MODEL_ASSIST || 'claude-sonnet-5-6';
const LIMIT = 100, WINDOW = 10 * 60e3, MAX_MESSAGES = 80, MAX_BYTES = 4e6;

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { status: 401, why: 'Sign in first' };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  const u = r.ok ? ((await r.json()).users || [])[0] : null;
  if (!u) return { status: 401, why: 'Couldn’t check your sign-in' };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  if (!email || !ALLOWED.includes(String(email).toLowerCase())) return { status: 403, why: 'This account can’t use AI yet' };
  return { uid: u.localId || email };
}

// 함수 인스턴스 메모리의 창 제한(서버리스라 정확하지는 않지만 폭주는 막는다)
const hits = new Map();
function allow(uid, now = Date.now()) {
  const list = (hits.get(uid) || []).filter((t) => now - t < WINDOW);
  if (list.length >= LIMIT) { hits.set(uid, list); return false; }
  list.push(now); hits.set(uid, list);
  if (hits.size > 500) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > WINDOW) hits.delete(k);
  return true;
}

const BLOCKS = { user: new Set(['text', 'image', 'tool_result']), assistant: new Set(['text', 'tool_use', 'thinking', 'redacted_thinking', 'fallback']) };
const imageOk = (b) => b.source && b.source.type === 'base64' && /^image\/(jpeg|png|webp)$/.test(b.source.media_type) && typeof b.source.data === 'string';
/* 모양이 맞지 않으면 이유를, 맞으면 null 을 돌려준다. */
function badMessages(messages) {
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) return 'messages';
  for (const m of messages) {
    if (!m || !BLOCKS[m.role] || !Array.isArray(m.content) || !m.content.length) return 'message';
    for (const b of m.content) {
      if (!b || !BLOCKS[m.role].has(b.type) || b.cache_control) return 'block';
      if (b.type === 'image' && !imageOk(b)) return 'image';
      if (b.type === 'tool_result' && Array.isArray(b.content) && b.content.some((c) => !c || (c.type !== 'text' && !(c.type === 'image' && imageOk(c))))) return 'tool result';
    }
  }
  if (messages[0].role !== 'user' || messages[messages.length - 1].role !== 'user') return 'order';
  return null;
}

async function ask(app, messages) {
  const a = APPS[app];
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01',
      'anthropic-beta': 'server-side-fallback-2026-07-01', // 거절되면 서버가 알맞은 모델로 다시
    },
    body: JSON.stringify({
      model: MODEL, max_tokens: 16000, output_config: { effort: a.effort }, fallbacks: 'default',
      cache_control: { type: 'ephemeral' }, // 대화 끝까지 캐시: 다음 요청은 새로 붙은 것만 새로 읽는다
      system: [{ type: 'text', text: a.system, cache_control: { type: 'ephemeral' } }], tools: a.tools, messages,
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(`Claude ${r.status}: ${data?.error?.message || ''}`); e.status = r.status; throw e; }
  const u = data.usage || {};
  console.log('[ai-usage]', JSON.stringify({ fn: `studio/assist/${app}`, model: data.model, in: u.input_tokens, cached: u.cache_read_input_tokens, wrote: u.cache_creation_input_tokens, out: u.output_tokens, stop: data.stop_reason }));
  return { content: data.content || [], stop_reason: data.stop_reason };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).json({ error: 'GET or POST only' }); }
  let who;
  try { who = await verify(req); } catch (e) { console.error('assist verify', e); return res.status(502).json({ error: 'Couldn’t check your sign-in' }); }
  if (!who.uid) return res.status(who.status).json({ error: who.why });
  if (req.method === 'GET') return res.status(200).json({ ok: true });

  const { app, messages } = req.body || {};
  if (!Object.hasOwn(APPS, String(app))) return res.status(400).json({ error: 'Unknown app' });
  const bad = badMessages(messages);
  if (bad) return res.status(400).json({ error: `Bad request (${bad})` });
  if (JSON.stringify(messages).length > MAX_BYTES) return res.status(413).json({ error: 'This chat got too long. Start a new one.' });
  if (!process.env.ANTHROPIC_API_KEY) { console.error('assist: ANTHROPIC_API_KEY is not set'); return res.status(503).json({ error: 'AI isn’t set up yet' }); }
  if (!allow(who.uid)) return res.status(429).json({ error: 'That was a lot of requests. Try again in a few minutes.' });
  try { return res.status(200).json(await ask(app, messages)); }
  catch (e) {
    console.error('assist', app, e);
    const busy = e.status === 429 || e.status === 529;
    return res.status(busy ? 503 : 502).json({ error: busy ? 'AI is busy right now. Try again in a moment.' : 'AI couldn’t answer. Try again.' });
  }
};
module.exports.badMessages = badMessages; module.exports.allow = allow; module.exports.LIMIT = LIMIT;
