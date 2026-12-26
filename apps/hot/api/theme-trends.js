/**
 * Vercel Serverless: 테마(장르)별 TOP 10
 * GET /api/theme-trends?geo=KR&theme=sports
 */

import { fetchThemeTrends } from '../server/themeTrends.js'

// 24시간 풀과 1주 풀을 각각 Google에서 받고 AI로 장르 분류까지 하므로 여유를 둔다.
export const maxDuration = 30

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const geo =
    typeof req.query?.geo === 'string' && req.query.geo.trim()
      ? req.query.geo.trim().toUpperCase()
      : 'KR'
  const theme = typeof req.query?.theme === 'string' ? req.query.theme.trim() : ''

  if (!theme) {
    res.status(400).json({ error: 'theme 파라미터가 필요합니다.' })
    return
  }

  try {
    const hours = req.query?.hours
    const trends = await fetchThemeTrends(theme, geo, {
      apiKey: process.env.ANTHROPIC_API_KEY,
      hours,
    })
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json({ geo, hours: Number(hours) || 24, theme, trends })
  } catch (error) {
    console.error('[theme-trends]', error?.message)
    res.status(500).json({
      error: '테마 트렌드를 불러오지 못했습니다.',
    })
  }
}
