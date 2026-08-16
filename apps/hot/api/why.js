/**
 * Vercel Serverless: "왜 핫한지" AI 분석 (서버 공유 캐시)
 * GET /api/why?keyword=...&region=KR&locale=ko&related=a|b|c
 */

import { getOrGenerateWhyAnalysis } from '../server/whyAnalysis.js'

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
    const result = await getOrGenerateWhyAnalysis({ keyword, region, locale, relatedQueries }, apiKey)
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json(result)
  } catch (error) {
    res.status(500).json({
      error: error.message || 'AI 분석에 실패했습니다.',
    })
  }
}
