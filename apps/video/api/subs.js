'use strict';
// Vercel serverless function: 음성 인식(브라우저 Whisper) 결과를 Claude 가 자막 줄로 다듬는다. API 키는 브라우저에 가지 않는다.
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL_FAST       optional, default claude-haiku-5-5
//   ALLOWED_EMAILS      optional, 쉼표 구분 (기본 tcoaep@gmail.com)
// 로그인한 허용 계정만 부를 수 있다(Firebase ID 토큰 확인, SSO 커스텀 토큰은 sso_email 클레임).

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MODEL = process.env.AI_MODEL_FAST || 'claude-haiku-5-5';

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { why: '로그인 토큰이 없어' };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return { why: '로그인 토큰을 확인하지 못했어' };
  const u = ((await r.json()).users || [])[0];
  if (!u) return { why: '로그인 토큰을 확인하지 못했어' };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  if (!email || !ALLOWED.includes(String(email).toLowerCase())) return { why: `허용되지 않은 계정이야 (${email || '이메일 없음'})` };
  return { email };
}

const SYSTEM = `You turn raw speech-recognition output into subtitles for a video editor.
You get numbered segments with start/end times in seconds and the recognised text.

Do:
- Fix obvious recognition mistakes, spacing (띄어쓰기 for Korean), punctuation and casing. Keep the speaker's words, language, tone, slang and profanity. Never translate, summarise or add content that was not said.
- Drop filler-only noise such as "[Music]", "(음악)", "♪", repeated hallucinated phrases, or text that is clearly not speech (e.g. "Thanks for watching" over silence). If a segment is only that, leave it out.
- Split into subtitle cues of at most MAX_CHARS characters per line and at most 2 lines per cue (join two lines with "\\n"). Break at natural phrase boundaries. Each cue should last 0.7–6 seconds.
- Give every cue a start and end inside the time range of the segments its words came from, in order, without overlaps. When you split one segment into several cues, divide its time in proportion to the characters.
Answer only with the JSON object.`;

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['cues'],
  properties: { cues: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['start', 'end', 'text'], properties: { start: { type: 'number' }, end: { type: 'number' }, text: { type: 'string' } } } } },
};

async function claude(user) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, max_tokens: 16000, system: SYSTEM, messages: [{ role: 'user', content: user }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || `Anthropic API ${r.status}`), { status: 502 });
  if (j.usage) console.log('[ai-usage]', JSON.stringify({ app: 'video', task: 'subs', model: MODEL, in: j.usage.input_tokens, out: j.usage.output_tokens }));
  if (j.stop_reason === 'refusal') throw Object.assign(new Error('AI가 이 요청을 거절했어'), { status: 502 });
  if (j.stop_reason === 'max_tokens') throw Object.assign(new Error('자막이 너무 길어서 잘렸어'), { status: 502 });
  const text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  try { return JSON.parse(text); } catch { throw Object.assign(new Error('결과 형식이 깨져서 왔어'), { status: 502 }); }
}

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : NaN);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const who = await verify(req);
    if (!who.email) return res.status(401).json({ error: who.why });
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    const segs = b && Array.isArray(b.segments) ? b.segments : null;
    if (!segs || !segs.length || segs.length > 400) return res.status(400).json({ error: '자막으로 바꿀 문장이 없거나 너무 많아' });
    const clean = [];
    for (const s of segs) {
      const st = num(s && s.start), en = num(s && s.end), tx = String((s && s.text) || '').replace(/\s+/g, ' ').trim().slice(0, 600);
      if (!isFinite(st) || !isFinite(en) || en < st || st < 0) return res.status(400).json({ error: '시간 값이 잘못됐어' });
      if (tx) clean.push({ start: +st.toFixed(2), end: +en.toFixed(2), text: tx });
    }
    if (!clean.length) return res.status(200).json({ cues: [] });
    if (clean.reduce((n, s) => n + s.text.length, 0) > 40000) return res.status(400).json({ error: '한 번에 보내는 글이 너무 길어' });
    if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Vercel 환경변수에 ANTHROPIC_API_KEY가 없어' });
    const maxChars = Math.max(8, Math.min(80, Math.round(num(b.maxChars) || 18)));
    const lang = String(b.lang || 'auto').replace(/[^a-z-]/gi, '').slice(0, 20) || 'auto';
    const user = `MAX_CHARS: ${maxChars}\nLanguage: ${lang}\n\nSegments:\n` + clean.map((s, i) => `${i + 1}. [${s.start}–${s.end}] ${s.text}`).join('\n');
    const out = await claude(user);
    const lo = clean[0].start, hi = clean[clean.length - 1].end;
    let prev = lo; const cues = [];
    for (const q of (out && out.cues) || []) {
      const text = String(q.text || '').trim().slice(0, 300); if (!text) continue;
      let st = Math.max(prev, Math.min(hi, num(q.start))), en = Math.min(hi, num(q.end));
      if (!isFinite(st) || !isFinite(en)) continue;
      if (en - st < 0.3) en = Math.min(hi, st + 0.3);
      if (en <= st) continue;
      cues.push({ start: +st.toFixed(3), end: +en.toFixed(3), text }); prev = en;
    }
    return res.status(200).json({ cues });
  } catch (e) {
    console.error('subs', e);
    return res.status(e.status || 500).json({ error: String(e.message || e) });
  }
};
