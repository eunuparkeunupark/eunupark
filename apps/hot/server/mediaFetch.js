/**
 * 키워드 기반 실제 YouTube 영상 / Google News 기사 수집.
 * 검색 결과 페이지가 아니라 watch URL·기사 링크와 썸네일을 반환한다.
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const YOUTUBE_SHORTS_SP = 'EgIYAQ%3D%3D'

function newsLocaleForRegion(region) {
  switch (region) {
    case 'KR':
      return { hl: 'ko', gl: 'KR', ceid: 'KR:ko' }
    case 'JP':
      return { hl: 'ja', gl: 'JP', ceid: 'JP:ja' }
    case 'GB':
      return { hl: 'en-GB', gl: 'GB', ceid: 'GB:en' }
    case 'US':
      return { hl: 'en-US', gl: 'US', ceid: 'US:en' }
    case 'FR':
      return { hl: 'fr', gl: 'FR', ceid: 'FR:fr' }
    case 'DE':
      return { hl: 'de', gl: 'DE', ceid: 'DE:de' }
    default:
      return { hl: 'en', gl: region || 'US', ceid: `${region || 'US'}:en` }
  }
}

function decodeXmlEntities(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function extractVideoIds(html, limit = 6) {
  const ids = []
  const seen = new Set()
  for (const match of String(html || '').matchAll(/"videoId":"([\w-]{11})"/g)) {
    const id = match[1]
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
    if (ids.length >= limit) break
  }
  return ids
}

async function enrichYoutubeVideo(videoId, { shorts = false } = {}) {
  const watchUrl = shorts
    ? `https://www.youtube.com/shorts/${videoId}`
    : `https://www.youtube.com/watch?v=${videoId}`

  // oEmbed는 영상마다 추가 RTT가 생겨 상세 로딩을 막으므로 기본 썸네일만 사용한다.
  return {
    type: 'video',
    title: shorts ? `YouTube Shorts` : `YouTube`,
    url: watchUrl,
    source: shorts ? 'YouTube Shorts' : 'YouTube',
    picture: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    snippet: shorts ? 'YouTube Shorts' : 'YouTube',
    videoId,
  }
}

async function fetchYoutubeSearchIds(query, { shorts = false, limit = 4 } = {}) {
  const params = new URLSearchParams({ search_query: query })
  if (shorts) params.set('sp', YOUTUBE_SHORTS_SP)

  const response = await fetch(`https://www.youtube.com/results?${params.toString()}`, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'en-US,en;q=0.9',
    },
  })

  if (!response.ok) {
    throw new Error(`YouTube 검색 실패 (status: ${response.status})`)
  }

  const html = await response.text()
  return extractVideoIds(html, limit)
}

function isUsableNewsImage(url) {
  if (!url || typeof url !== 'string') return false
  const lower = url.toLowerCase()
  if (!/^https?:\/\//i.test(url)) return false
  if (lower.includes('favicon')) return false
  if (lower.includes('google.com/s2/favicons')) return false
  if (lower.includes('gstatic.com/favicon')) return false
  if (lower.includes('gnews/logo')) return false
  // Google News 기본 아바타(파란 G 아이콘) — 기사 사진이 아님
  if (lower.includes('j6_cofbogxhri9im864nl_ligxvsQP2aupsk'.toLowerCase())) return false
  if (lower.includes('logo.') || lower.endsWith('/logo') || lower.includes('/logo/')) return false
  return true
}

function extractImageFromDescription(description) {
  const decoded = decodeXmlEntities(description)
  const candidates = [
    ...(decoded.matchAll(/src=["'](https?:\/\/[^"']+)["']/gi) || []),
    ...(decoded.matchAll(/(https?:\/\/[^\s"'<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^\s"'<>]*)?)/gi) || []),
  ].map((match) => match[1])

  return candidates.find((url) => isUsableNewsImage(url)) || ''
}

function extractImageFromRssItem(block) {
  const mediaContent =
    block.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ||
    block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1] ||
    block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\//i)?.[1] ||
    block.match(/<enclosure[^>]+type=["']image\/[^"']+["'][^>]+url=["']([^"']+)["']/i)?.[1]

  if (isUsableNewsImage(mediaContent)) return mediaContent

  const description =
    block.match(/<description><!\[CDATA\[([\s\S]*?)\]\]><\/description>/)?.[1] ||
    block.match(/<description>([\s\S]*?)<\/description>/)?.[1] ||
    ''

  return extractImageFromDescription(description)
}

function parseGoogleNewsRss(xml, limit = 6) {
  const items = []
  for (const match of String(xml || '').matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1]
    const titleRaw =
      block.match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/)?.[1] ||
      block.match(/<title>(.*?)<\/title>/)?.[1]
    const link = block.match(/<link>(.*?)<\/link>/)?.[1]?.trim()
    const source =
      block.match(/<source[^>]*>(.*?)<\/source>/)?.[1] ||
      block.match(/<source[^>]*url="[^"]*"[^>]*>(.*?)<\/source>/)?.[1] ||
      'News'

    const title = decodeXmlEntities(titleRaw || '').trim()
    if (!title || !link) continue

    items.push({
      type: 'news',
      title,
      url: link,
      source: decodeXmlEntities(source).trim() || 'News',
      picture: extractImageFromRssItem(block),
      snippet: '',
    })

    if (items.length >= limit) break
  }
  return items
}

/**
 * Google News RSS 링크는 매체 원문으로 잘 안 넘어가고 og:image도 기본 아이콘이라,
 * RSS에 실린 실제 이미지만 쓰고 없으면 썸네일 없음으로 둔다.
 */
function sanitizeNewsPictures(newsItems) {
  return newsItems.map((item) => ({
    ...item,
    picture: isUsableNewsImage(item.picture) ? item.picture : '',
  }))
}

async function fetchGoogleNews(query, region = 'KR', limit = 6) {
  const { hl, gl, ceid } = newsLocaleForRegion(region)
  const params = new URLSearchParams({ q: query, hl, gl, ceid })
  const response = await fetch(`https://news.google.com/rss/search?${params.toString()}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/rss+xml, application/xml, text/xml, */*',
    },
  })

  if (!response.ok) {
    throw new Error(`Google News 검색 실패 (status: ${response.status})`)
  }

  const xml = await response.text()
  return parseGoogleNewsRss(xml, limit)
}

/**
 * AI 선행용: Google News RSS만 빠르게 수집한다.
 * @param {{ query: string, region?: string, limit?: number }} options
 */
export async function fetchNewsForQuery({ query, region = 'KR', limit = 6 } = {}) {
  const q = String(query || '').trim()
  if (!q) {
    throw new Error('query가 필요합니다.')
  }

  const news = await fetchGoogleNews(q, region, limit).catch(() => [])
  const newsWithPictures = sanitizeNewsPictures(news)

  return {
    query: q,
    region,
    news: newsWithPictures,
  }
}

/**
 * @param {{ query: string, region?: string }} options
 */
export async function fetchMediaForQuery({ query, region = 'KR' } = {}) {
  const q = String(query || '').trim()
  if (!q) {
    throw new Error('query가 필요합니다.')
  }

  const [videoIds, shortsIds, news] = await Promise.all([
    fetchYoutubeSearchIds(q, { shorts: false, limit: 4 }).catch(() => []),
    fetchYoutubeSearchIds(q, { shorts: true, limit: 3 }).catch(() => []),
    fetchGoogleNews(q, region, 6).catch(() => []),
  ])

  // Shorts와 일반 영상 ID 중복 제거
  const shortsSet = new Set(shortsIds)
  const uniqueVideoIds = videoIds.filter((id) => !shortsSet.has(id)).slice(0, 3)
  const uniqueShortsIds = shortsIds.slice(0, 3)

  const [videos, shorts] = await Promise.all([
    Promise.all(uniqueVideoIds.map((id) => enrichYoutubeVideo(id, { shorts: false }))),
    Promise.all(uniqueShortsIds.map((id) => enrichYoutubeVideo(id, { shorts: true }))),
  ])

  const newsWithPictures = sanitizeNewsPictures(news)

  return {
    query: q,
    region,
    videos: [...videos, ...shorts],
    news: newsWithPictures,
    materials: [...videos, ...shorts, ...newsWithPictures],
  }
}
