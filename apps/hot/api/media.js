/**
 * Vercel Serverless: 키워드별 실제 영상/뉴스 수집
 * GET /api/media?q=france+vs+england&region=GB
 * GET /api/media?q=...&region=KR&mode=news  — 뉴스 RSS만 (AI 선행용)
 */

import { fetchMediaForQuery, fetchNewsForQuery } from '../server/mediaFetch.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const query =
    typeof req.query?.q === 'string'
      ? req.query.q
      : typeof req.query?.query === 'string'
        ? req.query.query
        : ''
  const region =
    typeof req.query?.region === 'string' && req.query.region.trim()
      ? req.query.region.trim()
      : 'KR'
  const mode = typeof req.query?.mode === 'string' ? req.query.mode.trim() : ''

  if (!query.trim()) {
    res.status(400).json({ error: 'q 파라미터가 필요합니다.' })
    return
  }

  try {
    const data =
      mode === 'news'
        ? await fetchNewsForQuery({ query: query.trim(), region })
        : await fetchMediaForQuery({ query: query.trim(), region })
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1200')
    res.status(200).json(data)
  } catch (error) {
    res.status(500).json({
      error: error.message || '미디어 수집에 실패했습니다.',
    })
  }
}
