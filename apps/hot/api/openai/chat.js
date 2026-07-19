/**
 * Vercel Serverless: OpenAI Chat Completions 프록시
 * POST /api/openai/chat
 * API 키는 Vercel 환경변수 OPENAI_API_KEY만 사용한다.
 */

const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions'

function normalizeApiKey(raw) {
  if (!raw) return ''
  // 복붙 시 섞인 줄바꿈·공백 제거
  return String(raw).replace(/\s+/g, '').trim()
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const apiKey = normalizeApiKey(process.env.OPENAI_API_KEY)
  if (!apiKey) {
    res.status(500).json({
      error:
        'OPENAI_API_KEY가 설정되지 않았습니다. Vercel Project Settings → Environment Variables에 추가해 주세요.',
    })
    return
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    const { model = 'gpt-4o-mini', messages, temperature, response_format } = body

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'messages 배열이 필요합니다.' })
      return
    }

    const upstream = await fetch(OPENAI_CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature,
        response_format,
      }),
    })

    const data = await upstream.json().catch(() => ({}))

    if (!upstream.ok) {
      const message =
        data?.error?.message ||
        data?.error ||
        `OpenAI 요청 실패 (status: ${upstream.status})`
      res.status(upstream.status).json({
        error: typeof message === 'string' ? message : JSON.stringify(message),
      })
      return
    }

    res.status(200).json(data)
  } catch (error) {
    res.status(500).json({
      error: error.message || 'OpenAI 프록시 요청에 실패했습니다.',
    })
  }
}
