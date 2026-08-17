/**
 * 키워드 / 급상승 원인 기반 YouTube · Google News 수집.
 */

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const YOUTUBE_SHORTS_SP = 'EgIYAQ%3D%3D'

/**
 * 타임아웃 없는 외부 fetch는 느려지면 요청 전체를 물고 늘어진다
 * (Vercel 함수 타임아웃까지 끌고 가서 우리 JSON 에러 대신 플랫폼 500이 뜬다).
 */
export async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

const STOP_TOKENS = new Set(
  [
    '영상',
    '뉴스',
    '관련',
    '이유',
    '무엇',
    '뭔가',
    '대해',
    '대한',
    '있는',
    '없는',
    '오늘',
    '어제',
    '최근',
    '지금',
    '급상승',
    '검색',
    '트렌드',
    'the',
    'and',
    'for',
    'with',
    'from',
    'this',
    'that',
    'news',
    'video',
    'youtube',
    'shorts',
  ].map((t) => t.toLowerCase()),
)

function newsLocaleForRegion(region) {
  const code = String(region || 'KR').toUpperCase()
  if (code === 'US') return { hl: 'en-US', gl: 'US', ceid: 'US:en' }
  return { hl: 'ko', gl: 'KR', ceid: 'KR:ko' }
}

function acceptLanguageForRegion(region) {
  const code = String(region || 'KR').toUpperCase()
  if (code === 'US') return 'en-US,en;q=0.9'
  return 'ko-KR,ko;q=0.9,en;q=0.5'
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

/**
 * 관련성 판단용 토큰 (한글/영문/숫자, 2글자 이상).
 */
export function extractRelevanceTokens(...texts) {
  const tokens = new Set()
  for (const text of texts) {
    const raw = String(text || '')
    for (const match of raw.matchAll(/[A-Za-z]{2,}|\d{2,}|[가-힣]{2,}/g)) {
      const token = match[0].toLowerCase()
      if (STOP_TOKENS.has(token)) continue
      tokens.add(token)
    }
  }
  return [...tokens]
}

function titleMatchesRelevance(title, tokens) {
  if (!tokens || tokens.length === 0) return true
  const hay = String(title || '').toLowerCase()
  if (!hay) return false
  return tokens.some((token) => hay.includes(token))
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

async function fetchYoutubeSearchIds(query, { shorts = false, limit = 4, region = 'KR' } = {}) {
  const params = new URLSearchParams({ search_query: query })
  if (shorts) params.set('sp', YOUTUBE_SHORTS_SP)

  const response = await fetchWithTimeout(`https://www.youtube.com/results?${params.toString()}`, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': acceptLanguageForRegion(region),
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

function sanitizeNewsPictures(newsItems) {
  return newsItems.map((item) => ({
    ...item,
    picture: isUsableNewsImage(item.picture) ? item.picture : '',
  }))
}

async function fetchGoogleNews(query, region = 'KR', limit = 6) {
  const { hl, gl, ceid } = newsLocaleForRegion(region)
  const params = new URLSearchParams({ q: query, hl, gl, ceid })
  const response = await fetchWithTimeout(`https://news.google.com/rss/search?${params.toString()}`, {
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
 * 급상승 키워드가 실제 뉴스 이슈인지 빠르게 확인 (헤드라인 2–3개).
 * 일상 명사 스파이크는 제목 토큰 매칭을 더 엄격히 본다.
 */
export async function probeNewsHit(
  query,
  region = 'KR',
  { limit = 3, timeoutMs = 2500, strict = false } = {},
) {
  const q = String(query || '').trim()
  if (!q) return { newsHit: false, headline: '' }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const { hl, gl, ceid } = newsLocaleForRegion(region)
    const params = new URLSearchParams({ q, hl, gl, ceid })
    const response = await fetch(`https://news.google.com/rss/search?${params.toString()}`, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
      signal: controller.signal,
    })
    if (!response.ok) return { newsHit: false, headline: '' }
    const xml = await response.text()
    const news = parseGoogleNewsRss(xml, limit)
    if (!news.length) return { newsHit: false, headline: '' }

    const tokens = extractRelevanceTokens(q)
    const qLower = q.toLowerCase()
    const matched = news.find((item) => {
      const title = String(item.title || '').toLowerCase()
      if (!title.includes(qLower) && !tokens.some((t) => title.includes(t))) return false
      if (!strict) return true
      // strict: 단순 일상어 검색 잡음을 줄이기 위해 이슈성 단서 요구
      return /논란|의혹|사건|사망|체포|기소|판결|사퇴|폭로|controversy|arrest|lawsuit|scandal|dies|fired/i.test(
        title,
      )
    })

    return {
      newsHit: Boolean(matched),
      headline: matched?.title || news[0]?.title || '',
    }
  } catch {
    return { newsHit: false, headline: '' }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * 뉴스만 수집.
 */
export async function fetchNewsForQuery({ query, region = 'KR' } = {}) {
  const q = String(query || '').trim()
  if (!q) {
    throw new Error('query가 필요합니다.')
  }
  const news = await fetchGoogleNews(q, region, 6).catch(() => [])
  const newsWithPictures = sanitizeNewsPictures(news)
  return {
    query: q,
    region,
    videos: [],
    news: newsWithPictures,
    materials: newsWithPictures,
  }
}

/**
 * 여러 검색어로 YouTube 영상을 모은 뒤 제목 관련성 필터를 적용한다.
 * 무관한 영상으로 빈자리를 채우지 않는다.
 */
export async function fetchVideosForQueries({
  queries = [],
  region = 'KR',
  relevanceTerms = [],
  limit = 6,
} = {}) {
  const cleanedQueries = [...new Set(queries.map((q) => String(q || '').trim()).filter(Boolean))].slice(
    0,
    4,
  )
  if (cleanedQueries.length === 0) {
    return { query: '', region, videos: [], news: [], materials: [] }
  }

  const tokens = extractRelevanceTokens(...relevanceTerms, ...cleanedQueries)

  // 쿼리별 ID 조회는 서로 독립적이라 병렬로 처리한다 — 직렬로 돌리면
  // 쿼리 수(최대 4개)만큼 왕복시간이 그대로 누적돼 타임아웃을 유발하기 쉽다.
  const perQueryResults = await Promise.all(
    cleanedQueries.map(async (q) => {
      const [videoIds, shortsIds] = await Promise.all([
        fetchYoutubeSearchIds(q, { shorts: false, limit: 5, region }).catch(() => []),
        fetchYoutubeSearchIds(q, { shorts: true, limit: 3, region }).catch(() => []),
      ])
      const shortsSet = new Set(shortsIds)
      return [
        ...videoIds.filter((id) => !shortsSet.has(id)).map((id) => ({ id, shorts: false })),
        ...shortsIds.map((id) => ({ id, shorts: true })),
      ]
    }),
  )

  const seenIds = new Set()
  const videos = []

  for (const ordered of perQueryResults) {
    if (videos.length >= limit) break

    for (const item of ordered) {
      if (videos.length >= limit) break
      if (seenIds.has(item.id)) continue
      seenIds.add(item.id)

      const enriched = await enrichYoutubeVideo(item.id, { shorts: item.shorts })
      if (!titleMatchesRelevance(enriched.title, tokens)) continue
      videos.push(enriched)
    }
  }

  return {
    query: cleanedQueries.join(' | '),
    region,
    videos,
    news: [],
    materials: videos,
  }
}

/**
 * 단일 쿼리로 뉴스+영상 (하위 호환). 영상에도 관련성 필터 적용.
 */
export async function fetchMediaForQuery({ query, region = 'KR', mode = 'all' } = {}) {
  const q = String(query || '').trim()
  if (!q) {
    throw new Error('query가 필요합니다.')
  }

  const resolvedMode = String(mode || 'all').toLowerCase()

  if (resolvedMode === 'news') {
    return fetchNewsForQuery({ query: q, region })
  }

  if (resolvedMode === 'videos') {
    const queries = q
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean)
    return fetchVideosForQueries({
      queries: queries.length > 0 ? queries : [q],
      region,
      relevanceTerms: queries.length > 0 ? queries : [q],
    })
  }

  const [videoResult, newsResult] = await Promise.all([
    fetchVideosForQueries({ queries: [q], region, relevanceTerms: [q], limit: 6 }),
    fetchNewsForQuery({ query: q, region }),
  ])

  const videos = videoResult.videos || []
  const news = newsResult.news || []

  return {
    query: q,
    region,
    videos,
    news,
    materials: [...videos, ...news],
  }
}
