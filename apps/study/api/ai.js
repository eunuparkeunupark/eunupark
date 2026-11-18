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

async function claude({ model, system, content, messages, max_tokens }) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model, max_tokens, system, messages: messages || [{ role: 'user', content }] }),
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

    if (b.task === 'passage_ko') {
      const ask = async () => claude({
        model: FAST, max_tokens: 2500,
        system: '너는 영어→한국어 번역가야. 입력된 영어 SAT 지문을 반드시 한국어로 번역해서 출력해. 영어 문장을 그대로 따라 쓰면 안 돼. 지문 어투(~다, ~했다)로 충실하게, 문단 구분은 유지. 빈칸(_____)은 그대로 두고, 고유명사·작품명은 한국어 음역 뒤에 괄호로 영어 원문. 설명·머리말·마크다운 없이 번역문만 출력.',
        content: `다음 영어 지문을 한국어로 번역해:\n\n${cut(b.passage, 5000)}`,
      })
      let text = await ask()
      if (!/[가-힣]/.test(text)) text = await ask()
      if (!/[가-힣]/.test(text)) return res.status(502).json({ error: '번역 결과가 한국어가 아니야. 다시 시도해줘' })
      return res.status(200).json({ text })
    }

    if (b.task === 'chat') {
      const hist = (Array.isArray(b.messages) ? b.messages : []).slice(-14).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: cut(m.content, 2000) })).filter(m => m.content)
      while (hist.length && hist[0].role !== 'user') hist.shift()
      if (!hist.length || hist[hist.length - 1].role !== 'user') return res.status(400).json({ error: '질문이 비어 있어' })
      const lead = []
      for (const im of (b.images || []).slice(0, 5)) {
        if (im && im.data && /^image\/(png|jpeg|webp|gif)$/.test(im.media_type)) lead.push({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })
      }
      const first = hist[0]
      hist[0] = { role: 'user', content: [...lead, { type: 'text', text: `${qBlock(b.q || {})}\n(이미지가 있으면 그게 문제/해설 그림이야.)\n\n위 문제에 대한 내 질문:\n${first.content}` }] }
      const text = await claude({
        model: SMART, max_tokens: 1200, messages: hist,
        system: SYS_STUDENT + ' 이 문제에 대한 학생의 추가 질문에 답해. 질문에 먼저 직접 답하고, 필요한 만큼만 덧붙여. 지문의 근거는 영어 원문을 짧게 인용해.',
      })
      return res.status(200).json({ text })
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
      const ctx = [
        b.passage ? `[지문]\n${cut(b.passage, 4000)}` : '',
        b.prompt ? `[질문]\n${cut(b.prompt, 600)}` : '',
        b.choices && b.choices.length ? `[선택지]\n${b.choices.map((c, i) => `${'ABCD'[i]}. ${cut(c, 300)}`).join('\n')}` : '',
        `[정답] ${b.answer || ''}`,
        b.text ? `[영어 해설]\n${cut(b.text, 6000)}` : '[영어 해설] (이미지로 첨부)',
      ].filter(Boolean).join('\n\n')
      content.push({ type: 'text', text: ctx })
      const raw = await claude({
        model: SMART, max_tokens: 3000, content,
        system: [
          'SAT 공식 해설을 자연스러운 한국어로 번역해. 반말 설명체("~야", "~거든", "~지")로.',
          '반드시 JSON 하나만 출력 (코드블록 금지): {"items":[{"c":"A","ok":true,"parts":[{"t":"한국어 문장","q":"지문 인용"}]}]}',
          '- items: 해설에 나오는 선택지 순서대로, c는 선택지 글자(주관식이면 ""), ok는 정답 여부.',
          '- t: "선택지 A는 정답이야" 같은 머리말 없이 바로 이유부터 시작. 한 문장 단위로 parts를 나눠.',
          '- q: 그 문장이 근거로 삼는 지문 부분을 지문에서 글자 그대로(대소문자, 문장부호 포함) 복사한 연속된 구절. 지문과 상관없는 문장이면 "".',
          '- 따옴표 속 영어 단어/구는 원문 그대로 두고 바로 뒤 괄호에 한국어 뜻.',
          '- 수학이면 수식은 그대로 쓰고 q는 "".',
        ].join('\n'),
      })
      const m = raw.match(/\{[\s\S]*\}/)
      try {
        const o = JSON.parse(m ? m[0] : raw)
        if (Array.isArray(o.items)) return res.status(200).json({ items: o.items })
      } catch { /* fall through */ }
      return res.status(200).json({ text: raw })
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
