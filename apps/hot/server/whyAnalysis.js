/**
 * "왜 핫한지" AI 분석 — 서버 공유 캐시.
 * 첫 사용자가 어떤 키워드를 클릭하면 그 결과를 서버에 저장해두고,
 * 이후 같은 키워드를 보는 모든 사용자(다른 브라우저 포함)에게 그대로 재사용한다.
 * (트렌드는 항상 최대 10개뿐이라, 실제로 클릭된 것만 캐시하면 충분하고
 * OpenAI 호출도 "본 사람이 있었던 키워드"만큼만 나간다.)
 */

import { buildSystemPrompt, buildUserMessage, normalizeAnalysis } from '../src/data/subtopics.js'
import { buildVideoSearchQueries } from '../src/data/media.js'
import { fetchNewsForQuery, fetchVideosForQueries } from './mediaFetch.js'
import { callOpenAiJson } from './openaiChat.js'

const CACHE_TTL_MS = 10 * 60 * 1000
// 뉴스/영상 탭이 6개로 끝나 휑해 보이던 걸 리스트와 같은 10개로 맞춘다.
// 둘 다 이미 받아온 응답(RSS 1건, YouTube 검색 HTML)에서 더 파싱할 뿐이라
// 추가 네트워크 요청은 없다.
const MATERIAL_LIMIT = 10

const cache = new Map()

function normalizeKey(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
}

// 같은 키워드라도 급상승 분석과 검색 분석은 질문이 달라 결과가 다르므로 캐시를 분리한다.
function cacheKeyFor(keyword, region, locale, mode, trending) {
  return `${mode}${trending ? '+trending' : ''}:${region}:${locale}:${normalizeKey(keyword)}`
}

function sweepExpired() {
  const now = Date.now()
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key)
  }
}

async function generate({ keyword, region, locale, relatedQueries, mode, trending }, apiKey) {
  const newsResult = await fetchNewsForQuery({
    query: keyword,
    region,
    limit: MATERIAL_LIMIT,
  }).catch(() => ({ news: [] }))
  const newsForAi = (newsResult.news || []).map((item) => ({
    title: item.title,
    url: item.url,
    source: item.source,
    picture: item.picture || '',
  }))

  const videoQueries = buildVideoSearchQueries({ keyword, newsItems: newsForAi })
  const effectiveQueries = videoQueries.length > 0 ? videoQueries : [keyword]

  const videosPromise = fetchVideosForQueries({
    queries: effectiveQueries,
    region,
    relevanceTerms: effectiveQueries,
    limit: MATERIAL_LIMIT,
  }).catch(() => ({ videos: [] }))

  const newsContext = newsForAi.length > 0 ? newsForAi.map((item) => item.title).join(' / ') : ''
  const aiPromise = callOpenAiJson(
    [
      { role: 'system', content: buildSystemPrompt(locale, mode) },
      {
        role: 'user',
        content: buildUserMessage(keyword, newsContext, newsForAi, relatedQueries, mode, trending),
      },
    ],
    apiKey,
  )

  const [videoResult, aiData] = await Promise.all([videosPromise, aiPromise])

  const content = aiData?.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('AI 응답 내용이 비어 있습니다.')
  }

  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('AI 응답을 JSON으로 해석하지 못했습니다.')
  }

  const analysis = normalizeAnalysis(parsed, keyword, newsForAi, relatedQueries, region)

  const videoMaterials = (videoResult.videos || []).map((video) => ({
    type: 'video',
    title: video.title,
    url: video.url,
    source: video.source,
    picture: video.picture || '',
    snippet: video.snippet || '',
  }))
  const newsMaterials = newsForAi.map((item) => ({
    type: 'news',
    title: item.title,
    url: item.url,
    source: item.source || 'News',
    picture: item.picture || '',
    snippet: '',
  }))

  return {
    hot: analysis.hot,
    summary: analysis.summary,
    highlights: analysis.highlights,
    news: newsForAi,
    materials: [...videoMaterials, ...newsMaterials],
  }
}

/**
 * @param {{ keyword: string, region?: string, locale?: string, relatedQueries?: string[], mode?: 'trend'|'search', trending?: boolean }} params
 *   trending: 검색 판정(mode 'search')에서 키워드가 지금 Google 급상승 목록에 있는지.
 * @param {string} apiKey OPENAI_API_KEY
 */
export async function getOrGenerateWhyAnalysis(
  { keyword, region = 'KR', locale = 'ko', relatedQueries = [], mode: rawMode, trending = false },
  apiKey,
) {
  const trimmed = String(keyword || '').trim()
  if (!trimmed) throw new Error('keyword가 필요합니다.')
  if (!apiKey) throw new Error('OPENAI_API_KEY가 설정되지 않았습니다.')
  const mode = rawMode === 'search' ? 'search' : 'trend'

  sweepExpired()

  const key = cacheKeyFor(trimmed, region, locale, mode, trending)
  const cached = cache.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise
  }

  const promise = generate({ keyword: trimmed, region, locale, relatedQueries, mode, trending }, apiKey)
  cache.set(key, { promise, expiresAt: Date.now() + CACHE_TTL_MS })
  promise.catch(() => cache.delete(key))
  return promise
}
