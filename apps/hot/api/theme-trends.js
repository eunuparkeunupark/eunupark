/**
 * Vercel Serverless: 테마(장르)별 TOP 10
 * GET /api/theme-trends?geo=KR&theme=sports
 */

import { fetchThemeTrends } from '../server/themeTrends.js'

export const maxDuration = 20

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
    const trends = await fetchThemeTrends(theme, geo, { apiKey: process.env.OPENAI_API_KEY })
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(200).json({ geo, theme, trends })
  } catch (error) {
    res.status(500).json({
      error: error.message || '테마 트렌드를 불러오지 못했습니다.',
    })
  }
}
