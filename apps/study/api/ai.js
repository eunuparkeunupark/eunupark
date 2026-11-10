// Vercel serverless function: proxies Anthropic API calls for WhyStudy (the API key never reaches the browser).
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL_FAST       optional, default claude-haiku-5-5   (word translation)
//   AI_MODEL_SMART      optional, default claude-sonnet-5-5  (feedback / analysis)
// Only signed-in allowed Google accounts can call it (Firebase ID token is verified).

const FB_KEY = process.env.VITE_FIREBASE_API_KEY || 'AIzaSyDlECSJ6u30K1LgvaavB1i7CiIEdtr6n6A'
const ALLOWED = (process.env.ALLOWED_EMAILS || process.env.VITE_ALLOWED_EMAILS || 'tcoaep@gmail.com')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
const FAST = process.env.AI_MODEL_FAST || 'claude-haiku-5-5'
const SMART = process.env.AI_MODEL_SMART || 'claude-sonnet-5-5'

async function verify(req) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  if (!token) return null
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  })
  if (!r.ok) return null
  const u = ((await r.json()).users || [])[0]
  if (!u || !u.email || !u.emailVerified) return null
  return ALLOWED.includes(String(u.email).toLowerCase()) ? u.email : null
}

async function claude({ model, system, content, max_tokens }) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens, system, messages: [{ role: 'user', content }] }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j.error && j.error.message) || `Anthropic API ${r.status}`)
  return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim()
}

const cut = (s, n) => String(s || '').slice(0, n)
const qBlock = q => [
  `[${q.id}] ${q.section === 'MATH' ? 'Math' : 'Reading & Writing'} · ${q.skill} · ${q.difficulty}`,
  q.passage ? `지문:\n${cut(q.passage, 2500)}` : '',
  q.prompt ? `질문: ${cut(q.prompt, 600)}` : '',
  q.choices && q.choices.length ? `선택지:\n${q.choices.map((c, i) => `${'ABCD'[i]}. ${cut(c, 300)}`).join('\n')}` : '',
  `정답: ${q.answer}`, `내 답: ${q.mine || '(안 품)'}`, q.secs ? `걸린 시간: ${q.secs}초` : '',
  q.rationale ? `공식 해설: ${cut(q.rationale, 1500)}` : '',
].filter(Boolean).join('\n')

const SYS_STUDENT = '너는 SAT R&W/Math를 가르치는 한국인 튜터야. 한국어로, 짧고 구체적으로 말해. 영어 용어는 원문 그대로 써. 마크다운 기호(#, **)는 쓰지 말고 "■"와 "•"로만 구분해.'

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Vercel 환경변수에 ANTHROPIC_API_KEY가 없어 (OPENAI_API_KEY와는 별개야)' })
  try {
    const email = await verify(req)
    if (!email) return res.status(401).json({ error: '로그인이 필요하거나 허용되지 않은 계정이야' })
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}

    if (b.task === 'translate') {
      const word = cut(b.word, 80)
      const text = await claude({
        model: FAST, max_tokens: 300,
        system: 'SAT 단어장용 번역기. 반드시 JSON 한 줄만 출력: {"m":"한국어 뜻","s":"영어 유의어 2~3개(쉼표)","pos":"품사(명/동/형/부)"}. 뜻은 문장 속 의미에 맞게 간결하게(최대 2개, 쉼표로 구분). 설명이나 코드블록 금지.',
        content: `단어/구: ${word}\n문장: ${cut(b.ctx, 500)}`,
      })
      const m = text.match(/\{[\s\S]*\}/)
      let o = {}
      try { o = JSON.parse(m ? m[0] : text) } catch { o = { m: text.split('\n')[0] } }
      return res.status(200).json({ m: cut(o.m, 120), s: cut(o.s, 120), pos: cut(o.pos, 8) })
    }

    if (b.task === 'question') {
      const content = []
      for (const im of (b.images || []).slice(0, 5)) {
        if (im && im.data && /^image\/(png|jpeg|webp|gif)$/.test(im.media_type)) content.push({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })
      }
      content.push({ type: 'text', text: `${qBlock(b.q || {})}\n\n위 문제에서 내가 ${b.q && b.q.mine === b.q.answer ? '맞혔어' : '틀렸어/못 풀었어'}. (이미지가 있으면 그게 문제/해설 그림이야.)\n아래 형식으로 답해줘:\n■ 왜 틀렸나 (내가 고른 답의 함정이나 오해)\n■ 정답 근거 (지문/식에서 어디를 보면 되는지)\n■ 다음에 쓸 규칙 (한 줄, 같은 유형에 적용)` })
      return res.status(200).json({ text: await claude({ model: SMART, max_tokens: 900, system: SYS_STUDENT, content }) })
    }

    if (b.task === 'rationale_ko') {
      const content = []
      for (const im of (b.images || []).slice(0, 3)) {
        if (im && im.data && /^image\/(png|jpeg|webp|gif)$/.test(im.media_type)) content.push({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })
      }
      content.push({ type: 'text', text: b.text ? `다음 SAT 해설을 한국어로 번역해줘:\n\n${cut(b.text, 6000)}` : '위 이미지는 SAT 수학 해설이야. 내용을 한국어로 풀어서 번역/설명해줘. 수식은 그대로 써.' })
      return res.status(200).json({ text: await claude({
        model: FAST, max_tokens: 2000, content,
        system: 'SAT 해설을 자연스러운 한국어로 번역해. 규칙: "Choice A is incorrect" → "선택지 A는 오답이야:" 식으로 문단 구조를 유지. 따옴표 안의 영어 단어/구는 원문 그대로 두고 필요하면 바로 뒤에 한국어 뜻을 괄호로 붙여. 번역문만 출력하고 마크다운 기호(#, **)는 쓰지 마.',
      }) })
    }

    if (b.task === 'analysis') {
      const stats = (b.stats || []).slice(0, 20).map(s => `• ${s.skill}: ${s.c}/${s.n} (${s.n ? Math.round((s.c / s.n) * 100) : 0}%), 평균 ${s.avgSec}초${s.slow ? `, 느린 정답 ${s.slow}` : ''}`).join('\n')
      const wrong = (b.wrong || []).slice(0, 12).map(qBlock).join('\n\n---\n')
      const text = await claude({
        model: SMART, max_tokens: 1800, system: SYS_STUDENT,
        content: `섹션: ${b.section === 'MATH' ? 'Math' : 'Reading & Writing'}\n스킬별 성적:\n${stats}\n\n최근 틀린 문제들(내 답 포함):\n${wrong || '(없음)'}\n\n이걸 바탕으로 세부 피드백을 해줘. 형식:\n■ 한 줄 진단\n■ 약점 스킬별 원인 (스킬마다 내가 반복하는 실수 패턴을 틀린 문제를 근거로 구체적으로)\n■ 시간 관리 (느린 정답/평균 시간 기반)\n■ 이번 주 연습 계획 (스킬별 문제 수와 방법, 5줄 이내)`,
      })
      return res.status(200).json({ text })
    }
    return res.status(400).json({ error: 'unknown task' })
  } catch (e) {
    return res.status(500).json({ error: String((e && e.message) || e) })
  }
}
