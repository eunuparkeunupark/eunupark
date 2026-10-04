/**
 * Vercel Serverless: "왜 핫한지" AI 분석 (서버 공유 캐시)
 * GET /api/why?keyword=...&region=KR&locale=ko&related=a|b|c
 */

import { getOrGenerateWhyAnalysis } from '../server/whyAnalysis.js'

// 뉴스+영상 수집(외부 스크래핑) + OpenAI 호출을 순서대로/병렬로 묶다 보니
// 기본 실행시간 한도(보통 10초)를 넘기기 쉽다. 개별 fetch에는 각자 타임아웃을
// 걸어뒀지만, 안전 마진으로 함수 자체 한도도 넉넉히 늘려둔다.
export const maxDuration = 30

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const keyword = typeof req.query?.keyword === 'string' ? req.query.keyword.trim() : ''
  const region = typeof req.query?.region === 'string' && req.query.region.trim()
    ? req.query.region.trim().toUpperCase()
    : 'KR'
  const locale = typeof req.query?.locale === 'string' && req.query.locale.trim()
    ? req.query.locale.trim()
    : 'ko'
  const relatedQueries =
    typeof req.query?.related === 'string' && req.query.related
      ? req.query.related.split('|').map((item) => item.trim()).filter(Boolean)
      : []

  const mode = req.query?.mode === 'search' ? 'search' : 'trend'

  if (!keyword) {
    res.status(400).json({ error: 'keyword가 필요합니다.' })
    return
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    res.status(500).json({
      error: 'OPENAI_API_KEY가 설정되지 않았습니다. .env에 OPENAI_API_KEY를 추가해 주세요.',
    })
    return
  }

  try {
    const result = await getOrGenerateWhyAnalysis({ keyword, region, locale, relatedQueries, mode }, apiKey)
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json(result)
  } catch (error) {
    res.status(500).json({
      error: error.message || 'AI 분석에 실패했습니다.',
    })
  }
}
