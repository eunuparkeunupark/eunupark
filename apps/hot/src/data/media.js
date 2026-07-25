/**
 * 상세 페이지용 YouTube / Google News 호출부.
 */

const MEDIA_API_PATH = '/api/media'

async function requestMedia(query, region = 'KR', mode = 'all') {
  const q = String(query || '').trim()
  if (!q) {
    return { materials: [], videos: [], news: [] }
  }

  const url = `${MEDIA_API_PATH}?q=${encodeURIComponent(q)}&region=${encodeURIComponent(region || 'KR')}&mode=${encodeURIComponent(mode)}`
  const response = await fetch(url)
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.error || `미디어를 불러오지 못했습니다. (status: ${response.status})`)
  }

  return {
    materials: Array.isArray(data.materials) ? data.materials : [],
    videos: Array.isArray(data.videos) ? data.videos : [],
    news: Array.isArray(data.news) ? data.news : [],
  }
}

/** @deprecated 뉴스+영상 일괄. 상세는 fetchNewsMaterials / fetchVideoMaterials 사용 */
export async function fetchMediaMaterials(query, region = 'KR') {
  return requestMedia(query, region, 'all')
}

export async function fetchNewsMaterials(query, region = 'KR') {
  return requestMedia(query, region, 'news')
}

/**
 * 급상승 원인 기반 검색어로 영상을 수집.
 * @param {string[]} queries
 * @param {string} region
 * @param {string} [keyword] — 후보군 비었을 때 대체로 쓸 키워드
 */
export async function fetchVideoMaterials(queries, region = 'KR', keyword = '') {
  const list = Array.isArray(queries)
    ? queries.map((q) => String(q || '').trim()).filter(Boolean)
    : []
  if (list.length === 0 && keyword) {
    list.push(String(keyword).trim())
  }
  if (list.length === 0) {
    return { materials: [], videos: [], news: [] }
  }

  const joined = list.slice(0, 4).join('|')
  return requestMedia(joined, region, 'videos')
}

/**
 * AI 원인 검색어 + 뉴스 헤드라인으로 YouTube 검색어를 만든다.
 * 키워드 단독은 마지막 보강 수단으로 쓴다.
 */
export function buildVideoSearchQueries({
  keyword,
  aiVideos = [],
  newsItems = [],
  maxQueries = 4,
} = {}) {
  const queries = []
  const seen = new Set()

  const push = (raw) => {
    const q = String(raw || '')
      .trim()
      .replace(/\s+/g, ' ')
    if (!q || q.length < 2) return
    const key = q.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    queries.push(q)
  }

  for (const video of aiVideos) {
    if (queries.length >= maxQueries) break
    push(video?.searchQuery || video?.title)
  }

  for (const news of newsItems.slice(0, 2)) {
    if (queries.length >= maxQueries) break
    const title = String(news?.title || '').trim()
    if (!title) continue
    // 뉴스 제목이 너무 길면 잘라내서
    push(title.length > 60 ? title.slice(0, 60) : title)
  }

  const kw = String(keyword || '').trim()
  if (kw && queries.length < 2) {
    push(kw)
  }

  return queries.slice(0, maxQueries)
}
