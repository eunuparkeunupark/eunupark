/**
 * Vite 개발/프리뷰 서버용 API 미들웨어.
 * OpenAI + Trending Now를 서버에서만 수행한다.
 */

import { loadEnv } from 'vite'
import { fetchTrendingNow, normalizeGeo, normalizeHours } from './trendingNow.js'
import { fetchMediaForQuery } from './mediaFetch.js'
import { curateIssueTrends } from './issueCurate.js'
import { fetchThemeTrends } from './themeTrends.js'
import { getOrGenerateWhyAnalysis } from './whyAnalysis.js'
import { transcribeAudio } from './openaiTranscribe.js'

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

function createTrendsMiddleware() {
  return async (req, res, next) => {
    const url = req.url || ''
    if (!url.startsWith('/api/trends')) {
      next()
      return
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' })
      return
    }

    try {
      const parsed = new URL(url, 'http://localhost')
      const geo = normalizeGeo(parsed.searchParams.get('geo') || 'KR')
      const hours = normalizeHours(parsed.searchParams.get('hours'))
      const curate =
        parsed.searchParams.get('curate') === '1' ||
        parsed.searchParams.get('curate') === 'true'
      const trends = await fetchTrendingNow({ geo, hours })
      const payload = { geo, hours, trends }
      if (curate) {
        // 큐레이션(뉴스 검증) 실패로 이미 받아온 trends까지 날리지 않는다.
        try {
          payload.curated = await curateIssueTrends(trends, { geo, limit: 10 })
        } catch {
          // 클라이언트는 curated가 없으면 takeTopTrendsByIssueWorth로 자체 폴백한다.
        }
      }
      sendJson(res, 200, payload)
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || '트렌드 프록시 요청에 실패했습니다.',
      })
    }
  }
}

function createThemeTrendsMiddleware() {
  return async (req, res, next) => {
    const url = req.url || ''
    if (!url.startsWith('/api/theme-trends')) {
      next()
      return
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' })
      return
    }

    try {
      const parsed = new URL(url, 'http://localhost')
      const geo = normalizeGeo(parsed.searchParams.get('geo') || 'KR')
      const theme = (parsed.searchParams.get('theme') || '').trim()
      if (!theme) {
        sendJson(res, 400, { error: 'theme 파라미터가 필요합니다.' })
        return
      }
      const trends = await fetchThemeTrends(theme, geo)
      sendJson(res, 200, { geo, theme, trends })
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || '테마 트렌드를 불러오지 못했습니다.',
      })
    }
  }
}

function createMediaMiddleware() {
  return async (req, res, next) => {
    const url = req.url || ''
    if (!url.startsWith('/api/media')) {
      next()
      return
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' })
      return
    }

    try {
      const parsed = new URL(url, 'http://localhost')
      const query = parsed.searchParams.get('q') || parsed.searchParams.get('query') || ''
      const region = parsed.searchParams.get('region') || 'KR'
      const mode = parsed.searchParams.get('mode') || 'all'
      if (!query.trim()) {
        sendJson(res, 400, { error: 'q 파라미터가 필요합니다.' })
        return
      }
      const data = await fetchMediaForQuery({ query: query.trim(), region, mode })
      sendJson(res, 200, data)
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || '미디어 수집에 실패했습니다.',
      })
    }
  }
}

function createWhyMiddleware(apiKey) {
  return async (req, res, next) => {
    const url = req.url || ''
    if (!url.startsWith('/api/why')) {
      next()
      return
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204
      res.end()
      return
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { error: 'Method not allowed' })
      return
    }

    try {
      const parsed = new URL(url, 'http://localhost')
      const keyword = (parsed.searchParams.get('keyword') || '').trim()
      const region = (parsed.searchParams.get('region') || 'KR').toUpperCase()
      const locale = parsed.searchParams.get('locale') || 'ko'
      const related = parsed.searchParams.get('related') || ''
      const relatedQueries = related
        ? related.split('|').map((item) => item.trim()).filter(Boolean)
        : []

      if (!keyword) {
        sendJson(res, 400, { error: 'keyword가 필요합니다.' })
        return
      }
      if (!apiKey) {
        sendJson(res, 500, {
          error: 'OPENAI_API_KEY가 설정되지 않았습니다. .env에 OPENAI_API_KEY를 추가해 주세요.',
        })
        return
      }

      const result = await getOrGenerateWhyAnalysis({ keyword, region, locale, relatedQueries }, apiKey)
      sendJson(res, 200, result)
    } catch (error) {
      sendJson(res, 500, {
        error: error.message || 'AI 분석에 실패했습니다.',
      })
    }
  }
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

function createTranscribeMiddleware(apiKey) {
  return async (req, res, next) => {
    const url = req.url || ''
    if (!url.startsWith('/api/openai/transcribe')) {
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
      const { audioBase64, filename, mimeType, language } = body

      if (!audioBase64) {
        sendJson(res, 400, { error: 'audioBase64가 필요합니다.' })
        return
      }

      const audioBuffer = Buffer.from(audioBase64, 'base64')
      const data = await transcribeAudio({ apiKey, audioBuffer, filename, mimeType, language })
      sendJson(res, 200, data)
    } catch (error) {
      sendJson(res, error.status || 500, {
        error: error.message || '전사 요청에 실패했습니다.',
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
      server.middlewares.use(createTrendsMiddleware())
      server.middlewares.use(createThemeTrendsMiddleware())
      server.middlewares.use(createMediaMiddleware())
      server.middlewares.use(createWhyMiddleware(apiKey))
      server.middlewares.use(createOpenAiMiddleware(apiKey))
      server.middlewares.use(createTranscribeMiddleware(apiKey))
    },
    configurePreviewServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY
      server.middlewares.use(createTrendsMiddleware())
      server.middlewares.use(createThemeTrendsMiddleware())
      server.middlewares.use(createMediaMiddleware())
      server.middlewares.use(createWhyMiddleware(apiKey))
      server.middlewares.use(createOpenAiMiddleware(apiKey))
      server.middlewares.use(createTranscribeMiddleware(apiKey))
    },
  }
}
