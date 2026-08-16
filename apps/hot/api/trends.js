/**
 * Vercel Serverless: Google Trending Now 프록시
 * GET /api/trends?geo=KR&hours=24&curate=1
 */

import { fetchTrendingNow, normalizeGeo, normalizeHours } from '../server/trendingNow.js'
import { curateIssueTrends } from '../server/issueCurate.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const geo = normalizeGeo(
    typeof req.query?.geo === 'string' && req.query.geo.trim()
      ? req.query.geo.trim()
      : 'KR',
  )
  const hours = normalizeHours(req.query?.hours)
  const curate =
    req.query?.curate === '1' ||
    req.query?.curate === 'true' ||
    req.query?.curate === true

  try {
    const trends = await fetchTrendingNow({ geo, hours })
    const payload = { geo, hours, trends }

    if (curate) {
      payload.curated = await curateIssueTrends(trends, { geo, limit: 10 })
    }

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json(payload)
  } catch (error) {
    res.status(500).json({
      error: error.message || '트렌드 프록시 요청에 실패했습니다.',
    })
  }
}
