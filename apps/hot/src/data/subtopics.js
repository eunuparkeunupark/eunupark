/**
 * 트렌드 키워드 "왜 핫한지" 분석 — 프롬프트 구성 + 응답 정규화.
 * 실제 OpenAI 호출은 server/whyAnalysis.js가 담당한다 (공유 캐시를 위해 서버에서만 실행).
 *
 * 핵심: "평소에도 검색되는 이유"가 아니라 "지금 급상승한 사건/계기"를 설명한다.
 */

import { getLanguageByCode } from './languages.js'

// YouTube 검색 결과에서 Shorts만 보는 필터
const YOUTUBE_SHORTS_SP = 'EgIYAQ%3D%3D'

function newsLocaleForRegion(region) {
  const code = String(region || 'KR').toUpperCase()
  if (code === 'US') return { hl: 'en-US', gl: 'US', ceid: 'US:en' }
  return { hl: 'ko', gl: 'KR', ceid: 'KR:ko' }
}

function googleNewsSearchUrl(query, region) {
  const { hl, gl, ceid } = newsLocaleForRegion(region)
  const params = new URLSearchParams({
    q: query,
    hl,
    gl,
    ceid,
  })
  return `https://news.google.com/search?${params.toString()}`
}

function youtubeSearchUrl(query) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
}

function youtubeShortsSearchUrl(query) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=${YOUTUBE_SHORTS_SP}`
}

/**
 * 사용자가 검색창에 직접 입력한 키워드용. 급상승 키워드가 아닐 수 있으므로
 * "왜 급상승했나"를 강요하지 않고, 요즘 무엇이 화제인지 / 화제가 아니면
 * 주로 어떤 맥락에서 언급되는지를 정리한다.
 */
function buildSearchSystemPrompt(language) {
  return `너는 검색어 분석가야. 사용자가 직접 검색한 키워드가 요즘 어떻게 언급되는지 정리한다.

규칙:
1. 제공된 [최신 뉴스 헤드라인]을 최우선 근거로 삼아라.
2. 지금 화제가 되는 사건·이슈가 뉴스에 보이면 첫 문장에 그것을 밝혀라.
3. 뚜렷한 화제가 없으면 "요즘 특별히 화제가 된 이슈는 없다"고 솔직히 말하고, 뉴스에서 이 키워드가 주로 어떤 맥락(인물·제품·행사·분야·논쟁)으로 언급되는지 정리해라.
4. 뉴스에 없는 세부 사실은 지어내지 마라. 뉴스가 비어 있으면 최근 기사가 거의 없다고 말하고, 키워드의 일반 상식을 길게 늘어놓지 마라.
5. 동명이인·중의어면 뉴스에 나온 쪽만 다뤄라.

응답 본문(summary, highlights의 title/body, videos의 title/searchQuery)은 반드시 ${language.label}(${language.short})로 작성해.

반드시 아래 JSON만 응답하세요.
{
  "summary": "요즘 이 키워드에 대해 화제인 것(없으면 주로 언급되는 맥락)을 2~4문장으로",
  "highlights": [
    {
      "title": "핵심 포인트 제목",
      "body": "한두 문장 설명",
      "sourceIndexes": [0]
    }
  ],
  "videos": [
    {
      "title": "영상 카드에 보여줄 제목",
      "searchQuery": "YouTube 검색어",
      "relevance": 95
    }
  ]
}

highlights는 1~4개. 뉴스에서 실제로 확인되는 주제만.
videos의 searchQuery는 "키워드 + 뉴스에서 확인된 맥락 핵심어" 형태로 1~3개. 뉴스와 무관한 검색어 금지.
sourceIndexes는 제공된 뉴스 목록 인덱스(0부터). 관련 없으면 빈 배열.`
}

export function buildSystemPrompt(languageCode, mode = 'trend') {
  const language = getLanguageByCode(languageCode)
  if (mode === 'search') return buildSearchSystemPrompt(language)
  return `너는 Google Trending Now(급상승 검색어) 분석가야.
목표는 키워드의 일반 상식·평소 이미지를 설명하는 것이 아니다.
"왜 지금 갑자기 검색량이 튀었는지" — 오늘/최근의 구체적 사건·뉴스·이슈를 찾아 설명해.

규칙:
1. 제공된 [최신 뉴스 헤드라인]이 있으면 그것을 최우선 근거로 삼아라.
2. 뉴스가 화재/사고/경기/발표/논란 같은 사건을 가리키면, 그 사건이 급상승 원인이다. 상징성·평소 인지도 같은 배경 설명으로 대체하지 마라.
3. 예: "은마아파트" 뉴스에 화재가 반복되면 답은 화재 사건이지 부동산 상징이 아니다.
4. 일반론("유명한 단지라서", "평소에도 관심받는")만으로 쓰지 마라. 반드시 "지금 급상승한 계기"를 문장에 넣어라.
5. 뉴스에 없는 세부 사실은 지어내지 마라. 헤드라인에 있는 범위에서 요약하라.
6. 뉴스가 비어 있을 때만 관련 검색어로 추론하되, 추측이면 조심스럽게 말해라.

응답 본문(summary, highlights의 title/body, videos의 title/searchQuery)은 반드시 ${language.label}(${language.short})로 작성해.

반드시 아래 JSON만 응답하세요.
{
  "summary": "지금 검색량이 급상승한 직접 원인을 2~4문장으로. 첫 문장에 사건/계기를 명시할 것",
  "highlights": [
    {
      "title": "핵심 포인트 제목(사건 중심)",
      "body": "한두 문장 설명",
      "sourceIndexes": [0]
    }
  ],
  "videos": [
    {
      "title": "영상 카드에 보여줄 제목",
      "searchQuery": "YouTube 검색어",
      "relevance": 95
    }
  ]
}

highlights는 1~4개. 사건 관련 포인트를 우선.
videos의 searchQuery 규칙:
- 반드시 "키워드 + 급상승 사건 핵심어" 형태 (예: "조세 부동산 세제 개편", "은마아파트 화재").
- 키워드 단독(예: "조세"만) 금지. 일반론·게임·예능·무관 토픽 검색어 금지.
- 제공된 뉴스 헤드라인의 사건과 맞는 검색어만 1~3개.
sourceIndexes는 제공된 뉴스 목록 인덱스(0부터). 관련 없으면 빈 배열.`
}

export function buildUserMessage(
  keyword,
  newsContext,
  newsItems = [],
  relatedQueries = [],
  mode = 'trend',
) {
  const numberedNews =
    newsItems.length > 0
      ? newsItems
          .map((news, index) => {
            const source = news.source ? ` (${news.source})` : ''
            return `[${index}] ${news.title}${source}${news.url ? ` — ${news.url}` : ''}`
          })
          .join('\n')
      : '(제공된 최신 뉴스 헤드라인 없음)'

  const relatedLine =
    relatedQueries.length > 0
      ? relatedQueries.join(' / ')
      : newsContext?.trim() || '(관련 검색어 없음)'

  if (mode === 'search') {
    return `검색 키워드: "${keyword}"

질문: 요즘 이 키워드에 대해 무엇이 화제인가? 화제가 아니라면 주로 어떤 맥락에서 언급되는가?

[최신 뉴스 헤드라인] (최우선 근거):
${numberedNews}

[관련 검색어]:
${relatedLine}

위 뉴스에서 확인되는 내용만 정리하라.`
  }

  return `트렌드 키워드: "${keyword}"

질문: 사람들이 평소에도 이 키워드를 검색하는 일반적인 이유가 아니라,
Google Trending Now에서 지금 급상승한 "직접적인 계기/사건"은 무엇인가?

[최신 뉴스 헤드라인] (최우선 근거):
${numberedNews}

[관련 검색어]:
${relatedLine}

위 뉴스가 가리키는 사건을 중심으로 답하라. 뉴스와 다른 일반론으로 바꾸지 마라.`
}

function normalizeKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
}

function normalizeVideos(parsed, keyword) {
  const keywordKey = normalizeKey(keyword)
  if (Array.isArray(parsed.videos) && parsed.videos.length > 0) {
    return parsed.videos
      .filter((video) => video && (video.searchQuery || video.title))
      .map((video, index) => {
        let searchQuery = String(video.searchQuery || video.title).trim()
        if (!searchQuery) return null
        // 키워드 단독 검색어는 사건어가 빠진 것으로 보고 제외 (뉴스 헤드라인 검색으로 대체)
        if (keywordKey && normalizeKey(searchQuery) === keywordKey) return null
        return {
          title: String(video.title || searchQuery).trim(),
          searchQuery,
          relevance: Math.min(100, Math.max(10, Number(video.relevance) || 100 - index * 8)),
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, 3)
  }

  if (typeof parsed.videoQuery === 'string' && parsed.videoQuery.trim()) {
    return [
      {
        title: parsed.videoQuery.trim(),
        searchQuery: parsed.videoQuery.trim(),
        relevance: 100,
      },
    ]
  }

  const q = String(keyword || '').trim()
  if (!q) return []
  return [{ title: q, searchQuery: q, relevance: 80 }]
}

function buildNewsMaterials(keyword, newsItems = [], relatedQueries = [], region = 'KR') {
  if (Array.isArray(newsItems) && newsItems.length > 0) {
    return newsItems
      .filter((news) => news?.title)
      .map((news) => ({
        type: 'news',
        title: news.title,
        url: news.url || googleNewsSearchUrl(news.title, region),
        source: news.source || 'News',
        picture: news.picture || '',
        snippet: news.url ? '' : 'Google 뉴스 검색',
      }))
  }

  const queries = [keyword, ...(relatedQueries || [])]
    .map((item) => String(item || '').trim())
    .filter(Boolean)

  const unique = []
  const seen = new Set()
  for (const query of queries) {
    const key = query.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(query)
    if (unique.length >= 6) break
  }

  return unique.map((query, index) => ({
    type: 'news',
    title: index === 0 ? `${query} 관련 최신 뉴스` : query,
    url: googleNewsSearchUrl(query, region),
    source: 'Google News',
    picture: '',
    snippet: 'Google 뉴스 검색',
  }))
}

function buildVideoMaterials(videos = []) {
  const materials = []

  for (const video of videos.slice(0, 3)) {
    materials.push({
      type: 'video',
      title: video.title,
      url: youtubeSearchUrl(video.searchQuery),
      source: 'YouTube',
      picture: '',
      snippet: 'YouTube 검색',
    })
    materials.push({
      type: 'video',
      title: `${video.title} · Shorts`,
      url: youtubeShortsSearchUrl(video.searchQuery),
      source: 'YouTube Shorts',
      picture: '',
      snippet: 'YouTube Shorts',
    })
  }

  return materials
}

function buildMaterials(keyword, newsItems, videos = [], relatedQueries = [], region = 'KR') {
  const newsMaterials = buildNewsMaterials(keyword, newsItems, relatedQueries, region)
  const videoMaterials = buildVideoMaterials(videos)
  return [...videoMaterials, ...newsMaterials]
}

export function normalizeAnalysis(parsed, keyword, newsItems = [], relatedQueries = [], region = 'KR') {
  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : ''

  if (!summary) {
    throw new Error('AI 응답에서 유효한 요약을 찾지 못했습니다.')
  }

  const highlights = Array.isArray(parsed.highlights)
    ? parsed.highlights
        .filter((item) => item && typeof item.title === 'string' && item.title.trim())
        .map((item) => ({
          title: item.title.trim(),
          body: typeof item.body === 'string' ? item.body.trim() : '',
          sourceIndexes: Array.isArray(item.sourceIndexes)
            ? item.sourceIndexes.map(Number).filter((index) => !Number.isNaN(index))
            : [],
        }))
        .slice(0, 4)
    : []

  const videos = normalizeVideos(parsed, keyword)

  return {
    summary,
    highlights,
    videos,
    materials: buildMaterials(keyword, newsItems, videos, relatedQueries, region),
  }
}
