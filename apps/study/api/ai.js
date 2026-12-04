// Vercel serverless function: proxies Anthropic API calls for WhyStudy (the API key never reaches the browser).
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL_FAST       optional, default claude-haiku-5-5   (word translation)
//   AI_MODEL_SMART      optional, default claude-sonnet-5-5  (feedback / analysis)
// Only signed-in allowed Google accounts can call it (Firebase ID token is verified).

// must be the same Firebase project the app signs in to (see src/lib/config.ts)
const FB_KEY = process.env.VITE_FIREBASE_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0'
const ALLOWED = (process.env.ALLOWED_EMAILS || process.env.VITE_ALLOWED_EMAILS || 'tcoaep@gmail.com')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
const FAST = process.env.AI_MODEL_FAST || 'claude-haiku-5-5'
const SMART = process.env.AI_MODEL_SMART || 'claude-sonnet-5-5'

async function verify(req) {
  verify.why = ''
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : ''
  if (!token) { verify.why = '로그인 토큰이 없어'; return null }
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  })
  if (!r.ok) { verify.why = '로그인 토큰을 확인하지 못했어 (Firebase 프로젝트 설정 확인)'; return null }
  const u = ((await r.json()).users || [])[0]
  if (!u) return null
  let email = u.emailVerified ? u.email : ''
  if (!email) {
    // SSO (custom token) sign-in: no email on the account. The token was just accepted by Google above,
    // so its payload can be trusted for the claims the auth server put in it.
    try {
      const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
      if (c.sso_email && c.sso_email_verified) email = c.sso_email
    } catch { /* no claims */ }
  }
  if (!email || !ALLOWED.includes(String(email).toLowerCase())) { verify.why = `허용되지 않은 계정이야 (${email || '이메일 없음'})`; return null }
  return email
}

async function claude({ model, system, content, messages, max_tokens, temperature, schema, effort }) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model, max_tokens, system, messages: messages || [{ role: 'user', content }], ...(temperature !== undefined ? { temperature } : {}),
      // schema: structured outputs, so the answer is valid JSON for that schema (forced tool_choice is not allowed on Sonnet 5.5)
      ...(schema || effort ? { output_config: { ...(schema ? { format: { type: 'json_schema', schema } } : {}), ...(effort ? { effort } : {}) } } : {}),
    }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error((j.error && j.error.message) || `Anthropic API ${r.status}`)
  if (j.usage) console.log('[ai-usage]', JSON.stringify({ app: 'study', task: claude.task, model, in: j.usage.input_tokens, out: j.usage.output_tokens }))
  if (j.stop_reason === 'refusal') throw new Error('AI가 이 요청을 거절했어')
  if (schema && j.stop_reason === 'max_tokens') throw new Error('답이 너무 길어서 잘렸어')
  const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim()
  if (schema) { try { return JSON.parse(text) } catch { throw new Error('결과 형식이 깨져서 왔어') } }
  return text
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

const VARIANT_SYS = "You write practice questions for the digital SAT. You get ONE official College Board question (text, and images for figures or math). Write ONE new question that a student could not tell apart from an official one: same skill, same difficulty, same layout and length, same way of testing — but completely new content.\n\nKEEP IDENTICAL\n- Skill and sub-type. Words in Context stays a one-blank vocabulary item; Text Structure/Purpose stays a \"main purpose / overall structure / function of the underlined sentence\" item; Cross-Text Connections keeps Text 1 + Text 2; Command of Evidence (textual) asks which quotation/finding would support or weaken a claim; Command of Evidence (quantitative) uses a table or graph; Inferences ends with a blank completed by the most logical conclusion; Central Ideas asks for the main idea; Boundaries tests the same punctuation choice; Form, Structure, and Sense tests the same grammar point (verb tense/form, subject-verb agreement, pronoun, modifier, plural/possessive…); Transitions tests the same logical relationship (contrast, cause, example, addition, sequence…); Rhetorical Synthesis keeps \"While researching a topic, a student has taken the following notes:\" + bullet notes + a goal-based question.\n- Layout: same number of paragraphs/blocks and the same special parts (an italic intro line such as \"The following text is adapted from …\" followed by an indented quotation, poem lines, \"Text 1\"/\"Text 2\" headings, bullet notes, an underlined portion with <u>, a blank written as ______ with exactly six underscores).\n- Length: within ±15% of the original word count for the passage, prompt and each choice. Choices keep the same length pattern relative to each other.\n- Question stem: if the original stem is a standard SAT stem (\"Which choice completes the text with the most logical and precise word or phrase?\", \"Which choice best states the main purpose of the text?\", \"Which choice completes the text so that it conforms to the conventions of Standard English?\" …), copy it word for word.\n- Difficulty: match the original's vocabulary level, sentence complexity and how close the distractors are.\n\nCHANGE COMPLETELY\n- Topic and field: pick a different field than the original from the SAT's range (life/earth/physical science, social science, history, arts and literature, economics, linguistics, archaeology, astronomy…). Do not reuse its names, numbers, findings or wording.\n- Make it concrete and specific, the way official passages are: a named researcher or team and their institution, a year, a species, a place, a measured result. Use realistic but invented names for people and works. Never attribute invented findings, quotations or works to famous real people. For literary passages, write an original passage in the voice of the period and attribute it to an invented author and title.\n\nSOUND LIKE THE COLLEGE BOARD, NOT LIKE AN AI\n- Plain, precise, neutral academic prose. Mix short and long sentences. One idea per sentence.\n- Never use: delve, tapestry, testament, intricate, nuanced, multifaceted, pivotal, realm, landscape (figurative), underscore, showcase, foster, navigate (figurative), crucial, vital, robust, seamless, groundbreaking, shed light, a myriad of, \"not only … but also\", rhetorical questions, exclamation marks, moral or summary closing lines, lists of three adjectives.\n- Distractors use the same logic as the original's (one opposite, one too strong or too broad, one true-sounding but unsupported, one off-topic or a misreading). Every choice must fit the blank grammatically and look plausible. Exactly one answer is defensible; check this before you answer.\n- Put the correct answer at the letter you are told to use. BLANK RULE: the choices are only what goes INSIDE the blank. Never repeat words that already stand before or after the blank in the passage (if the passage reads \"…a single season ______ the kelp…\", the choices are \", but\", \";\", \"and\" … — not \"season, but\"). For punctuation and grammar items the correct choice must make the whole sentence correct when pasted into the blank, and each wrong choice must make it wrong in one specific way. Before you answer, paste every choice into the blank and re-check that exactly one is correct.\n\nMATH\n- Write everything as text. Use HTML for math: <i>x</i> for variables, <sup>2</sup> for exponents, <sub>…</sub>, √, π, ≤, ≥, −, fractions as (a)/(b) or a/b. Keep numbers clean enough to solve by hand like the original. Recompute the answer yourself.\n- For a student-produced response (type \"spr\"), give \"accept\" with every equivalent form the SAT would accept (e.g. [\"3/4\", \".75\"]), no choices.\n- If the original has a graph or table, describe the needed data as an HTML <table> part instead.\n\nRATIONALE\n- English, official style: first \"Choice X is the best answer because …\", then one paragraph per wrong choice: \"Choice A is incorrect because …\". For spr: \"The correct answer is … \".\n\nOUTPUT: one JSON object, nothing else (no code fence):\n{\"passage\":[{\"type\":\"p\",\"html\":\"…\",\"quote\":false}|{\"type\":\"table\",\"html\":\"<table>…</table>\"}],\"prompt\":\"…\",\"choices\":[\"…\",\"…\",\"…\",\"…\"],\"answer\":\"B\",\"accept\":[],\"rationale\":[\"…\",\"…\"]}\n- \"html\" may use only <em>, <i>, <u>, <b>, <sup>, <sub>, <br>, and table tags. \"quote\": true for indented quotation paragraphs."

const str = { type: 'string' }
const COACH_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['diag', 'patterns', 'notes', 'routine', 'drill'],
  properties: {
    diag: str,
    patterns: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'qids', 'why', 'fix'], properties: { name: str, qids: { type: 'array', items: str }, why: str, fix: str } } },
    notes: { type: 'object', additionalProperties: false, required: ['good', 'missed', 'rule'], properties: { good: str, missed: str, rule: str } },
    routine: { type: 'array', items: str },
    drill: { type: 'object', additionalProperties: false, required: ['count', 'difficulty', 'focus'], properties: { count: { type: 'integer' }, difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard', 'mixed'] }, focus: str } },
  },
}
const ANNOT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['how', 'marks', 'links'],
  properties: {
    how: str,
    marks: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'where', 'quote', 'box', 'note', 'kind'], properties: { id: str, where: { type: 'string', enum: ['passage', 'prompt', 'A', 'B', 'C', 'D'] }, quote: str, box: { type: 'integer' }, note: str, kind: { type: 'string', enum: ['evidence', 'answer', 'trap'] } } } },
    links: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['from', 'to', 'label'], properties: { from: str, to: str, label: str } } },
  },
}
const TIPS_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['tips'],
  properties: { tips: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'from'], properties: { text: str, from: { type: 'array', items: str } } } } },
}
const SCORE_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['sections', 'summary', 'gains'],
  properties: {
    sections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['section', 'score', 'low', 'high', 'why'], properties: { section: { type: 'string', enum: ['RW', 'MATH'] }, score: { type: 'integer' }, low: { type: 'integer' }, high: { type: 'integer' }, why: str } } },
    summary: str,
    gains: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'why'], properties: { id: str, why: str } } },
  },
}

const SYS_STUDENT = '너는 SAT R&W/Math를 가르치는 한국인 튜터야. 한국어로, 짧고 구체적으로 말해. 영어 용어는 원문 그대로 써. 마크다운 기호(#, **)는 쓰지 말고 "■"와 "•"로만 구분해.'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'Vercel 환경변수에 ANTHROPIC_API_KEY가 없어 (OPENAI_API_KEY와는 별개야)' })
  try {
    const email = await verify(req)
    if (!email) return res.status(401).json({ error: verify.why || '로그인이 필요하거나 허용되지 않은 계정이야' })
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    claude.task = String(b.task || '')

    if (b.task === 'word_triage') {
      const list = (Array.isArray(b.words) ? b.words : []).slice(0, 160).map(x => ({ i: Number(x.i), w: cut(x.w, 60), m: cut(x.m, 60), sec: x.sec === 'MATH' ? 'MATH' : 'RW' }))
      if (!list.length) return res.status(400).json({ error: '단어가 없어' })
      const raw = await claude({
        model: SMART, max_tokens: 6000,
        system: [
          'You sort a Korean SAT student\'s personal word list. Each item: i (id), w (word or phrase), m (Korean meaning, may be empty), sec (RW = Reading & Writing deck, MATH = Math deck).',
          'TASK 1 — level every item:',
          '"상" = appears often in SAT Reading & Writing (academic words such as ambiguous, undermine, mitigate, corroborate, plausible).',
          '"중" = shows up in SAT now and then; general academic vocabulary worth knowing.',
          '"하" = rare on the SAT but still a real, reusable English word.',
          '"최하" = not worth keeping: one-off words, proper nouns, very technical science/medical terms, typos, fragments, or very basic words a SAT student already knows.',
          'For MATH items judge by SAT Math usefulness: core math terms (integer, coefficient, quadrant, median, perpendicular) are "상"; obscure technical terms are "최하".',
          'TASK 2 — find duplicates: items that are forms of the same word with the SAME meaning (eat / eating / ate, analyze / analysis only if the meaning recorded is the same idea, plural vs singular, -ly adverb of the same adjective when the meaning matches). Do NOT merge when the forms share spelling but the recorded meanings are different senses. Keep the most useful base form (usually the dictionary form) and list the others as drop.',
          'Output ONE JSON object, no code fence: {"items":[{"i":0,"lvl":"상"}],"merges":[{"keep":3,"drop":[7],"why":"짧은 한국어 이유"}]}. Every item must appear in items exactly once.',
        ].join('\n'),
        content: JSON.stringify(list),
      })
      const m = raw.match(/\{[\s\S]*\}/)
      try { return res.status(200).json(JSON.parse(m ? m[0] : raw)) }
      catch { return res.status(502).json({ error: '결과 형식이 깨져서 왔어' }) }
    }

    if (b.task === 'translate') {
      const word = cut(b.word, 80)
      const text = await claude({
        model: FAST, max_tokens: 300,
        system: 'SAT 단어장용 번역기. 반드시 JSON 한 줄만 출력: {"m":"한국어 뜻","s":"영어 유의어 2~3개(쉼표)","pos":"품사(명/동/형/부)"}. 먼저 문제의 지문/문장을 읽고, 그 단어가 이 문맥에서 실제로 쓰인 의미로 번역해. 사전의 첫 번째 뜻이 아니라 문맥 속 뜻이어야 해. 섹션이 MATH면 수학 용어 의미로 번역해(예: mode=최빈값, median=중앙값, range=범위, function=함수, factor=인수, expression=식, term=항, mean=평균; 일반 영어 뜻 "방식/모드" 같은 것은 틀림). 섹션이 RW면 독해 문맥 속 뜻. 뜻은 간결하게(최대 2개, 쉼표로 구분). 참고 뜻(hint)이 문맥과 맞지 않으면 무시해. 설명이나 코드블록 금지.',
        content: `섹션: ${b.sec === 'MATH' ? 'MATH' : 'RW'}\n단어/구: ${word}\n선택한 문장: ${cut(b.ctx, 500)}\n문제 전체(지문·질문): ${cut(b.passage, 2500)}${b.hint ? `\n참고 뜻(hint): ${cut(b.hint, 80)}` : ''}`,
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

    if (b.task === 'variant') {
      const o = b.q || {}
      const content = []
      for (const im of (b.images || []).slice(0, 6)) {
        if (im && im.data && /^image\/(png|jpeg|webp|gif)$/.test(im.media_type)) content.push({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })
      }
      content.push({ type: 'text', text: [
        `ORIGINAL QUESTION (${o.section === 'MATH' ? 'Math' : 'Reading and Writing'} · ${o.domain} · ${o.skill} · ${o.difficulty} · type ${o.type})`,
        `Passage parts (JSON): ${cut(JSON.stringify(o.passage || []), 9000)}`,
        `Prompt: ${cut(o.prompt, 1500)}`,
        o.choices && o.choices.length ? `Choices: ${cut(JSON.stringify(o.choices), 3000)}` : 'No text choices' + (o.type === 'spr' ? ' (student-produced response)' : ' (the choices are in the images)'),
        `Answer: ${o.type === 'spr' ? JSON.stringify(o.accept || [o.answer]) : o.answer}`,
        o.rationale ? `Official rationale: ${cut(o.rationale, 5000)}` : '',
        (b.images || []).length ? 'Images attached: figures / math in the order passage → choices → rationale.' : '',
        '',
        o.type === 'spr' ? 'Write the new question as a student-produced response (no choices).' : `Write the new question. Put the correct answer at letter ${/^[ABCD]$/.test(b.target) ? b.target : 'B'}.`,
      ].filter(Boolean).join('\n') })
      const raw = await claude({ model: SMART, max_tokens: 4000, system: VARIANT_SYS, content })
      const m = raw.match(/\{[\s\S]*\}/)
      try { return res.status(200).json(JSON.parse(m ? m[0] : raw)) }
      catch { return res.status(502).json({ error: '문제 형식이 깨져서 왔어' }) }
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
        model: FAST, max_tokens: 3000, content,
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

    if (b.task === 'sat_score') {
      const inp = b.input || {}
      const secs = (Array.isArray(inp.sections) ? inp.sections : []).slice(0, 2)
      if (!secs.length) return res.status(400).json({ error: '채점할 섹션이 없어' })
      const D = ['Easy', 'Medium', 'Hard']
      const text = secs.map(sec => {
        const mods = (sec.modules || []).slice(0, 2).map((m, k) => {
          const qs = (m.qs || []).slice(0, 40)
          const by = D.map(d => { const x = qs.filter(q => q.difficulty === d); return `${d} ${x.filter(q => q.ok).length}/${x.length}` }).join(', ')
          return `Module ${k + 1}${k === 1 ? ` (${m.route === 'easy' ? 'Easier' : 'Harder'} Module 2)` : ''}: ${qs.filter(q => q.ok).length}/${qs.length} 정답 · 난이도별 ${by}\n` +
            qs.map(q => `  ${cut(q.id, 20)} | ${cut(q.skill, 60)} | ${q.difficulty} | ${q.ok ? 'O' : 'X'} | ${Number(q.secs) || 0}s`).join('\n')
        }).join('\n')
        return `## ${sec.section === 'MATH' ? 'Math' : 'Reading and Writing'} (표 환산 기준값 ${sec.anchor})\n${mods}`
      }).join('\n\n')
      const level = inp.level === 'hard' ? '어려움(Hard 비중이 높은 시험지)' : inp.level === 'easy' ? '쉬움(Easy 비중이 높은 시험지)' : '보통(공식 구성)'
      const raw = await claude({
        model: SMART, max_tokens: 3000, schema: SCORE_SCHEMA, effort: 'medium',
        system: [
          'You are a digital SAT score estimator. Judge the scaled score of a practice test the way the College Board does, then explain it in Korean.',
          'How the digital SAT is scored: each section (Reading and Writing, Math) is a two-stage multistage adaptive test. Module 1 has a fixed mix of easy, medium and hard questions; performance on it routes the student to a Harder or an Easier Module 2. Scoring uses item response theory: harder questions carry more weight, missing easy questions costs more than missing hard ones, and the route caps the range. Section scores are 200-800 in steps of 10; total 400-1600.',
          'Practical calibration (from released Bluebook practice tests): on the Harder route, 0-1 misses in a section is about 780-800, each further miss usually costs 10-20 points near the top and more if the misses are easy/medium items; around 70% correct on the Harder route is roughly 600-650. The Easier route rarely goes above about 650 even with very few misses, and 50% correct there is roughly 420-470.',
          'The test may be set harder or easier than an official form (시험 난이도 설정). Like equating on real forms: on a harder form each miss costs fewer points, on an easier form each miss costs more. The table estimate already weights misses by difficulty; keep that direction.',
          'This app scores every question (the real test has a few unscored pretest items per module), so judge by proportions and by which difficulties were missed, not by raw counts alone.',
          'You are given a table-based estimate ("기준값") from accuracy and route only. Start from it and adjust for the difficulty mix of misses (easy misses lower, hard-only misses raise); stay within about 60 points of it unless the evidence is strong, and say why.',
          'gains: at most 3. why: 한국어 한두 문장(경로, 어떤 난이도를 놓쳤는지, 기준값과 다른 이유). summary: 한국어 한두 문장 총평. gains[].why: 이걸 맞혔으면 왜 점수가 많이 오르는지.',
          'sections in the same order as given, section is "RW" or "MATH". gains = up to 3 missed questions that would have raised the score most. Korean text: short and concrete, no emoji, no markdown.',
        ].join('\n'),
        content: `시험 난이도 설정: ${level}\n\n${text}`,
      })
      const o = raw || {}
      const r10 = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round((Number(v) || 0) / 10) * 10))
      const sections = secs.map((sec, k) => {
        const got = (o.sections || []).find(x => x && x.section === sec.section) || (o.sections || [])[k] || {}
        const score = r10(got.score ?? sec.anchor, 200, 800)
        const low = r10(got.low ?? score - 30, 200, score), high = r10(got.high ?? score + 30, score, 800)
        return { section: sec.section === 'MATH' ? 'MATH' : 'RW', score, low, high, why: cut(got.why, 400) }
      })
      return res.status(200).json({
        sections, total: sections.reduce((t, x) => t + x.score, 0), summary: cut(o.summary, 500),
        gains: (Array.isArray(o.gains) ? o.gains : []).slice(0, 3).map(g => ({ id: cut(g && g.id, 30), why: cut(g && g.why, 300) })),
      })
    }

    if (b.task === 'tip_annotate') {
      const q = b.q || {}
      const math = q.section === 'MATH'
      const content = []
      for (const im of (b.images || []).slice(0, 5)) {
        if (im && im.data && /^image\/(png|jpeg|webp|gif)$/.test(im.media_type)) content.push({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })
      }
      content.push({ type: 'text', text: [
        `팁: ${cut(b.tip, 400)}`,
        math ? `Math 문제. 첫 이미지가 문제이고, 글자 줄마다 빨간 번호 박스(1..${Number(b.boxes) || 0})가 그려져 있어(박스가 0개면 번호 없이 원래 이미지 — 이때 box는 0으로). 나머지 이미지는 보기·해설.\n정답: ${cut(q.answer, 40)}` : qBlock(q),
        b.mine ? `학생 기록 — 내 답: ${cut(b.mine.ans, 40) || '(안 품)'}\n내 메모 (Why & Solution): ${cut(b.mine.why, 600) || '(없음)'}\n내 메모 (T & R): ${cut(b.mine.tr, 600) || '(없음)'}\n학생이 고른 보기와 메모를 보고, 학생이 실제로 헷갈린 지점을 trap으로 표시하고 메모의 생각이 맞는지 짚어줘.` : '',
      ].join('\n\n') })
      const out = await claude({
        model: SMART, max_tokens: 3000, effort: 'medium', schema: ANNOT_SCHEMA,
        system: [
          '너는 SAT 튜터야. 학생이 팁 하나를 눌러 예시 문제를 보고 있다. 문제 위에 직접 줄을 긋고 글을 써서 "이 문제에서 팁을 어떻게 적용하는지"를 보여줄 표시를 만든다.',
          'how: 이 문제에 팁을 적용하는 과정 1~2문장(구체적으로, 이 문제의 단어를 써서).',
          math
            ? 'marks: 표시할 곳 2~5개. where는 "passage", box는 문제 이미지의 박스 번호, quote는 빈 문자열. note는 그 부분이 무엇이고 어떻게 쓰는지 짧게(예: "no solution → 기울기 같고 절편 다름").'
            : 'marks: 표시할 곳 3~6개. where는 "passage" | "prompt" | "A" | "B" | "C" | "D", quote는 그 위치 원문에서 그대로 복사한 짧은 조각(2~12단어, 철자·부호 그대로), box는 0. 지문의 근거/주장, 정답 보기의 대응 부분, 오답 보기의 함정 부분을 고른다.',
          'kind: 근거·주장은 "evidence", 정답 쪽은 "answer", 오답·함정은 "trap". note: 15자~40자 한국어, 영어 용어 원문. id: m1, m2 …',
          'links: 서로 대응하는 표시를 잇는 선 1~3개(예: 지문 주장 m1 → 정답 보기 m2, label "같은 내용"). 없으면 빈 배열.',
          '이모지·마크다운 금지.',
        ].join('\n'),
        messages: [{ role: 'user', content }],
      })
      return res.status(200).json(out)
    }

    if (b.task === 'tips') {
      const math = b.section === 'MATH'
      const WHY = { wrong: '오답', unsure: '맞았지만 찜찜(메모 남김)', slow: '맞았지만 느림' }
      const qs = (Array.isArray(b.qs) ? b.qs : []).slice(0, 8).map(q => [
        `### ${WHY[q.why] || q.why}`,
        qBlock({ ...q, passage: cut(q.passage, 1500), rationale: cut(q.rationale, 700) }),
        `내 메모 (Why & Solution): ${cut(q.note_why, 600) || '(없음)'}`,
        `내 메모 (T & R): ${cut(q.note_tr, 600) || '(없음)'}`,
      ].join('\n')).join('\n\n')
      if (!qs) return res.status(400).json({ error: '팁을 만들 문제가 없어' })
      const out = await claude({
        model: SMART, max_tokens: 3000, effort: 'medium', schema: TIPS_SCHEMA,
        system: [
          `너는 digital SAT ${math ? 'Math' : 'Reading and Writing'} 튜터야. 한 스킬(${cut(b.skill, 120)})에 대해, 학생이 틀렸거나 찜찜했던 문제와 학생 메모를 보고 이 학생에게 맞춘 "시험장에서 바로 쓰는 팁" 3~5개를 만든다.`,
          '팁 형식: 한 문장, 구체적인 행동 규칙. 예) "독립절+독립절이면 ; 또는 , + FANBOYS — 쉼표 하나는 무조건 오답", "Text 2 저자는 동의보다 한계 지적이 정답인 경우가 많다". 학생 메모에 나온 실수 습관을 막는 팁을 우선.',
          '일반론(꼼꼼히 읽어라 등) 금지. from에는 그 팁의 근거가 된 문제 id를 넣는다. 한국어, 영어 용어는 원문, 이모지·마크다운 금지.',
        ].join('\n'),
        content: qs,
      })
      return res.status(200).json(out)
    }

    if (b.task === 'coach') {
      const math = b.section === 'MATH'
      const st = b.stat || {}
      const WHY = { wrong: '오답', unsure: '맞았지만 찜찜(메모 남김)', slow: '맞았지만 느림' }
      const qs = (Array.isArray(b.qs) ? b.qs : []).slice(0, 8).map(q => [
        `### 분류: ${WHY[q.why] || q.why}`,
        qBlock({ ...q, passage: cut(q.passage, 1800), rationale: cut(q.rationale, 900) }),
        `내 메모 (Why & Solution): ${cut(q.note_why, 600) || '(없음)'}`,
        `내 메모 (T & R): ${cut(q.note_tr, 600) || '(없음)'}`,
      ].join('\n')).join('\n\n')
      if (!qs) return res.status(400).json({ error: '분석할 문제가 없어' })
      const content = []
      for (const im of (b.images || []).slice(0, 3)) {
        if (im && im.data && /^image\/(png|jpeg|webp|gif)$/.test(im.media_type)) content.push({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })
      }
      content.push({ type: 'text', text: `섹션: ${math ? 'Math' : 'Reading & Writing'}\n스킬: ${cut(b.skill, 120)}\n성적: ${st.c}/${st.n} 정답, 평균 ${st.avgSec}초 (SAT 권장 ${st.pace}초), 오답 ${st.wrong}, 찜찜 ${st.unsure}, 느린 정답 ${st.slow}\n\n${qs}` })
      const raw = await claude({
        model: SMART, max_tokens: 6000, schema: COACH_SCHEMA, effort: 'medium', system: [
          '너는 한국 학생을 가르치는 digital SAT 전문 튜터야. 한 가지 SAT 스킬(문제 유형)에 대해, 학생이 틀렸거나 찜찜했거나 느렸던 문제들(지문, 질문, 선택지, 정답, 학생 답, 시간, 공식 해설, 학생 메모)을 보고 그 스킬 전용 피드백을 준다.',
          '원칙: 일반론 금지. 모든 지적은 실제 문제에 근거하고 문제 id로 가리킨다. 학생이 고른 오답 선택지가 왜 끌렸는지(함정의 종류)를 구체적으로 짚는다. 한국어로 짧고 구체적으로, 영어 용어와 SAT 스킬 이름은 원문 그대로. 이모지·마크다운 금지.',
          math
            ? '함정 분류(Math): 질문 오독(구하는 값 착각, 단위), 조건 누락, 계산·부호 실수, 개념 공백(공식·성질 모름), 비효율(Desmos·대입으로 빨리 풀 수 있었는데 오래 걸림), 그래프/표 읽기 실수. 해당되는 것만.'
            : '함정 분류(R&W): 범위 과장/축소(too broad/too strong), 지문 밖 정보(unsupported), 방향 반대, 반만 맞음(half-right), 단어 뜻은 맞지만 문맥 불일치, 주제는 맞지만 질문이 묻는 것과 다름, 문법 규칙(Boundaries·Form, Structure, and Sense는 어떤 규칙인지 명시: 독립절 연결, 콤마 스플라이스, 수일치, 시제, 대명사, 수식어 등), Transitions는 논리 관계 착각(대조/인과/예시/추가). 해당되는 것만.',
          '메모 피드백: 학생 메모가 정확히 짚은 점(good), 메모가 놓친 진짜 원인(missed), 다음에 같은 유형에서 바로 쓸 "내 규칙" 한 줄(rule). 메모가 전혀 없으면 good은 빈 문자열, missed에 "이런 식으로 메모하면 좋다"는 예시 한 줄.',
          '풀이 루틴(routine): 이 스킬을 SAT에서 푸는 순서 3~4단계. 학생의 실수 패턴을 막는 단계를 포함. 각 단계 한 문장.',
          '처방(drill): 다음에 풀 문제 수(count, 3~15), 난이도(difficulty: "Easy"|"Medium"|"Hard"|"mixed"), 연습할 때 집중할 것(focus, 한 문장).',
          'diag: 이 스킬의 핵심 진단 한 줄(가장 큰 원인 + 근거 수, 예: "지문에 없는 한 단계를 더 추론함 (오답 4개 중 3개)"). 시간이 문제면 함께 언급.',
          'patterns: 반복 실수 패턴 최대 3개, 중요한 순서. name(함정 이름, 짧게), qids(근거 문제 id 배열), why(그 문제들에서 무엇에 끌렸는지), fix(다음에 고치는 법 한 줄).',
          '각 문장은 짧게(한두 문장). patterns는 최대 3개.',
        ].join('\n'),
        messages: [{ role: 'user', content }],
      })
      return res.status(200).json(raw)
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
