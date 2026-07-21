/**
 * 상세 페이지용 실제 YouTube 영상 / Google News 기사 수집 클라이언트.
 */

const MEDIA_API_PATH = '/api/media'

/**
 * @returns {Promise<{ materials: Array, videos: Array, news: Array }>}
 */
export async function fetchMediaMaterials(query, region = 'KR') {
  const q = String(query || '').trim()
  if (!q) {
    return { materials: [], videos: [], news: [] }
  }

  const url = `${MEDIA_API_PATH}?q=${encodeURIComponent(q)}&region=${encodeURIComponent(region || 'KR')}`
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

/**
 * AI 선행용: Google News RSS 헤드라인만 빠르게 가져온다.
 * @returns {Promise<Array<{ title: string, url: string, source: string, picture?: string }>>}
 */
export async function fetchNewsHeadlines(query, region = 'KR') {
  const q = String(query || '').trim()
  if (!q) return []

  const url = `${MEDIA_API_PATH}?q=${encodeURIComponent(q)}&region=${encodeURIComponent(region || 'KR')}&mode=news`
  const response = await fetch(url)
  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.error || `뉴스를 불러오지 못했습니다. (status: ${response.status})`)
  }

  return Array.isArray(data.news) ? data.news : []
}
