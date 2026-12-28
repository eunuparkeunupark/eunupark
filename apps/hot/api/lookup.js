/**
 * Vercel Serverless: 통합 검색(소개 + 지금 핫하면 핫한 이유)
 * GET /api/lookup?q=...&region=KR&locale=ko
 */

import { lookup } from '../server/lookup.js'
import { MAX_QUERY, cleanLocale, cleanRegion, guard } from '../server/guard.js'

// 웹 검색 답변(Claude 웹 검색 ~8초) + 핫 판정 + 위키/지도/뉴스/영상 수집이 겹치므로 여유를 둔다.
export const maxDuration = 30

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const q = typeof req.query?.q === 'string' ? req.query.q.trim().slice(0, MAX_QUERY) : ''
  const region = cleanRegion(req.query?.region)
  const locale = cleanLocale(req.query?.locale)

  if (!q) {
    res.status(400).json({ error: 'q가 필요합니다.' })
    return
  }

  if (!(await guard(req, res, 'lookup', 60))) return

  try {
    const payload = await lookup({ q, region, locale, apiKey: process.env.ANTHROPIC_API_KEY })
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json(payload)
  } catch (error) {
    console.error('[lookup]', error?.message)
    res.status(500).json({ error: '조회에 실패했습니다.' })
  }
}
