/**
 * 트렌드 키워드 "왜 핫한지" 분석 모듈.
 *
 * OpenAI Chat Completions API(gpt-4o-mini)로 클릭한 검색어가 지금 화제인 이유를
 * 요약(summary) + 핵심 포인트(highlights) + 관련 영상(videos, 있을 때만)으로 받는다.
 * 뉴스 자료는 RSS newsItems를 그대로 사용하고, 영상은 근거가 있을 때만 YouTube 검색 딥링크로 제공한다.
 * 관련 영상이 없으면 videos는 빈 배열이며 억지로 채우지 않는다.
 *
 * 반환 shape:
 * {
 *   summary: string,
 *   highlights: [{ title, body, sourceIndexes }],
 *   videos: [{ title, searchQuery, relevance }],
 *   materials: [{ type: 'news'|'video', title, url, source, picture, snippet? }]
 * }
 */

import { getLanguageByCode } from './languages'
import { chatCompletion } from './openaiClient'

const OPENAI_MODEL = 'gpt-4o-mini'

function buildSystemPrompt(languageCode) {
  const language = getLanguageByCode(languageCode)
  return `너는 Google 급상승 검색어 트렌드 분석가야.
주어진 트렌드 키워드와 [관련 뉴스 기사 목록]을 꼼꼼히 읽고,
이 키워드가 지금 당장 화제가 된 진짜 이유를 분석해.
절대 일반적인 상식이나 과거의 데이터를 지어내지 마. 뉴스 목록에 근거가 없으면 추측하지 마.

응답 본문(summary, highlights의 title/body, videos의 title/searchQuery)은 반드시 ${language.label}(${language.short})로 작성해.

반드시 아래 JSON 형식으로만 응답하세요. 다른 설명은 절대 추가하지 마세요.
{
  "summary": "왜 지금 화제인지 2~4문장 요약",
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

highlights는 1~4개. 덜 핫하면 1~2개만 써도 된다.
videos는 뉴스에 근거해 "실제로 찾아볼 만한 관련 영상"이 분명할 때만 넣어.
관련 영상이 없거나 애매하면 videos는 빈 배열 []로 둬. 개수를 채우려고 억지로 지어내지 마.
근거가 있을 때만 최대 3개까지, relevance 높은 순으로.
sourceIndexes는 제공된 뉴스 목록의 인덱스(0부터 시작)만 사용해. 관련 없으면 빈 배열.`
}

function buildUserMessage(keyword, newsContext, newsItems = []) {
  const numberedNews =
    newsItems.length > 0
      ? newsItems
          .map((news, index) => {
            const source = news.source ? ` (${news.source})` : ''
            return `[${index}] ${news.title}${source}${news.url ? ` — ${news.url}` : ''}`
          })
          .join('\n')
      : '(제공된 뉴스 기사 없음)'

  const contextLine = newsContext?.trim()
    ? newsContext
    : '(제공된 뉴스 컨텍스트 없음. 근거 없는 추측은 하지 마.)'

  return `트렌드 키워드: "${keyword}"
[관련 뉴스 기사 내용]: ${contextLine}
[관련 뉴스 기사 목록]:
${numberedNews}`
}

function normalizeVideos(parsed) {
  if (Array.isArray(parsed.videos) && parsed.videos.length > 0) {
    return parsed.videos
      .filter((video) => video && (video.searchQuery || video.title))
      .map((video, index) => {
        const searchQuery = String(video.searchQuery || video.title).trim()
        if (!searchQuery) return null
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

  // 하위 호환: 예전 videoQuery만 온 경우 1개로 사용 (키워드로 억지 생성하지 않음)
  if (typeof parsed.videoQuery === 'string' && parsed.videoQuery.trim()) {
    return [
      {
        title: parsed.videoQuery.trim(),
        searchQuery: parsed.videoQuery.trim(),
        relevance: 100,
      },
    ]
  }

  // 관련 영상이 없으면 빈 배열 — UI에서 영상 탭을 숨기거나 비워 둔다
  return []
}

function buildMaterials(keyword, newsItems, videos = []) {
  const pictures = (newsItems || []).map((news) => news.picture).filter(Boolean)

  const newsMaterials = (newsItems || [])
    .filter((news) => news?.title)
    .map((news) => ({
      type: 'news',
      title: news.title,
      url: news.url || '',
      source: news.source || 'News',
      picture: news.picture || '',
      snippet: '',
    }))

  const videoMaterials = videos.map((video, index) => ({
    type: 'video',
    title: video.title,
    url: `https://www.youtube.com/results?search_query=${encodeURIComponent(video.searchQuery)}`,
    source: 'YouTube',
    picture: pictures.length > 0 ? pictures[index % pictures.length] : '',
    snippet: 'YouTube 검색',
  }))

  return [...videoMaterials, ...newsMaterials]
}

function normalizeAnalysis(parsed, keyword, newsItems = []) {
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

  const videos = normalizeVideos(parsed)

  return {
    summary,
    highlights,
    videos,
    materials: buildMaterials(keyword, newsItems, videos),
  }
}

/**
 * 클릭한 검색어가 왜 핫한지 분석 결과를 가져온다.
 * `language`: 'en' | 'ko' | 'ja' | ...
 */
export async function fetchWhyHotAnalysis(
  keyword,
  newsContext,
  newsItems = [],
  language = 'ko',
) {
  const data = await chatCompletion({
    model: OPENAI_MODEL,
    response_format: { type: 'json_object' },
    temperature: 0.7,
    messages: [
      { role: 'system', content: buildSystemPrompt(language) },
      { role: 'user', content: buildUserMessage(keyword, newsContext, newsItems) },
    ],
  })

  const content = data?.choices?.[0]?.message?.content

  if (!content) {
    throw new Error('AI 응답 내용이 비어 있습니다.')
  }

  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('AI 응답을 JSON으로 해석하지 못했습니다.')
  }

  return normalizeAnalysis(parsed, keyword, newsItems)
}
