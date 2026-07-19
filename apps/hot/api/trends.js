/**
 * Vercel Serverless: Google Trends RSS 프록시
 * GET /api/trends?geo=KR
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const geo =
    typeof req.query?.geo === 'string' && req.query.geo.trim()
      ? req.query.geo.trim()
      : 'KR'

  try {
    const upstream = await fetch(
      `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/rss+xml, application/xml, text/xml, */*',
        },
      },
    )

    const body = await upstream.text()

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600')
    res.status(upstream.status).send(body)
  } catch (error) {
    res.status(500).json({
      error: error.message || '트렌드 프록시 요청에 실패했습니다.',
    })
  }
}
