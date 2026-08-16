/**
 * "왜 핫한지" 분석용 YouTube 검색어 구성.
 * (뉴스/영상 실제 수집은 server/whyAnalysis.js + server/mediaFetch.js가 서버에서 담당한다)
 */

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
