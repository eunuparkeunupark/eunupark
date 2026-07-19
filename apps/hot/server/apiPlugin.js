/**
 * Vite 개발/프리뷰 서버용 API 미들웨어.
 * OpenAI 호출을 서버에서만 수행해 API 키가 브라우저에 노출되지 않게 한다.
 */

import { loadEnv } from 'vite'

const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(payload))
}

function createOpenAiMiddleware(apiKey) {
  return async (req, res, next) => {
    const url = req.url || ''
    if (!url.startsWith('/api/openai/chat')) {
      next()
      return
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }

    if (req.method !== 'POST') {
      sendJson(res, 405, { error: 'Method not allowed' })
      return
    }

    if (!apiKey) {
      sendJson(res, 500, {
        error: 'OPENAI_API_KEY가 설정되지 않았습니다. .env에 OPENAI_API_KEY를 추가해 주세요.',
      })
      return
    }

    try {
      const body = await readJsonBody(req)
      const { model = 'gpt-4o-mini', messages, temperature, response_format } = body

      if (!Array.isArray(messages) || messages.length === 0) {
        sendJson(res, 400, { error: 'messages 배열이 필요합니다.' })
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

      const data = await upstream.json()
      sendJson(res, upstream.status, data)
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || 'OpenAI 프록시 요청에 실패했습니다.',
      })
    }
  }
}

export function whyhotApiPlugin() {
  return {
    name: 'whyhot-api-plugin',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY
      server.middlewares.use(createOpenAiMiddleware(apiKey))
    },
    configurePreviewServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY
      server.middlewares.use(createOpenAiMiddleware(apiKey))
    },
  }
}
