/**
 * Vercel Serverless: "왜 핫한지" AI 분석 (서버 공유 캐시)
 * GET /api/why?keyword=...&region=KR&locale=ko&related=a|b|c
 */

import { getOrGenerateWhyAnalysis } from '../server/whyAnalysis.js'
import { MAX_QUERY, cleanLocale, cleanRegion, guard } from '../server/guard.js'

// 뉴스+영상 수집(외부 스크래핑) + Claude 호출을 순서대로/병렬로 묶다 보니
// 기본 실행시간 한도(보통 10초)를 넘기기 쉽다. 개별 fetch에는 각자 타임아웃을
// 걸어뒀지만, 안전 마진으로 함수 자체 한도도 넉넉히 늘려둔다.
export const maxDuration = 30

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const keyword = typeof req.query?.keyword === 'string' ? req.query.keyword.trim().slice(0, MAX_QUERY) : ''
  const region = cleanRegion(req.query?.region)
  const locale = cleanLocale(req.query?.locale)
  const relatedQueries =
    typeof req.query?.related === 'string' && req.query.related
      ? req.query.related.split('|').map((item) => item.trim().slice(0, MAX_QUERY)).filter(Boolean).slice(0, 6)
      : []

  if (!keyword) {
    res.status(400).json({ error: 'keyword가 필요합니다.' })
    return
  }

  if (!(await guard(req, res, 'why', 60))) return

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    res.status(500).json({
      error: 'AI 분석을 쓸 수 없습니다.',
    })
    return
  }

  try {
    const result = await getOrGenerateWhyAnalysis({ keyword, region, locale, relatedQueries }, apiKey)
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json(result)
  } catch (error) {
    console.error('[why]', error?.message)
    res.status(500).json({ error: 'AI 분석에 실패했습니다.' })
  }
}
