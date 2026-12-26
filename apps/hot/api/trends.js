/**
 * Vercel Serverless: Google Trending Now 프록시
 * GET /api/trends?geo=KR&hours=24&curate=1
 */

import { fetchTrendingNow, normalizeGeo, normalizeHours } from '../server/trendingNow.js'
import { curateIssueTrends } from '../server/issueCurate.js'

// Google batchexecute 요청(6s 타임아웃) + 실패 시 1회 재시도 + curate 단계까지 합치면
// 기본 함수 한도(10초)를 넘기기 쉽다. 넉넉히 늘려둔다.
export const maxDuration = 20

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
      // 큐레이션(뉴스 검증)이 실패해도 이미 확보한 trends는 그대로 응답한다.
      // 여기서 던지면 멀쩡히 받아온 트렌드까지 전체 요청 실패로 날아간다.
      try {
        payload.curated = await curateIssueTrends(trends, { geo, limit: 10 })
      } catch {
        // 클라이언트는 curated가 없으면 takeTopTrendsByIssueWorth로 자체 폴백한다.
      }
    }

    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json(payload)
  } catch (error) {
    console.error('[trends]', error?.message)
    res.status(500).json({
      error: '트렌드 프록시 요청에 실패했습니다.',
    })
  }
}
