/**
 * Vercel Serverless: 키워드별 실제 영상/뉴스 수집
 * GET /api/media?q=...&region=KR&mode=news|videos|all
 * mode=videos 일 때 q에 | 로 여러 검색어 가능
 */

import { fetchMediaForQuery } from '../server/mediaFetch.js'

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
  const mode =
    typeof req.query?.mode === 'string' && req.query.mode.trim()
      ? req.query.mode.trim()
      : 'all'

  if (!query.trim()) {
    res.status(400).json({ error: 'q 파라미터가 필요합니다.' })
    return
  }

  try {
    const data = await fetchMediaForQuery({ query: query.trim(), region, mode })
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1200')
    res.status(200).json(data)
  } catch (error) {
    console.error('[media]', error?.message)
    res.status(500).json({
      error: '미디어 수집에 실패했습니다.',
    })
  }
}
