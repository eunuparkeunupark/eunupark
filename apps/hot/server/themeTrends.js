/**
 * 테마(장르)별 TOP 10 — 메인 실검 풀을 재필터링하는 대신, 테마마다
 * 독립된 Google News 검색 결과에서 직접 뽑는다. 실검 풀이 얇은 테마
 * (사건사고, 게임 등)도 항상 실제 해당 장르 기사로 10개를 채운다.
 */

import { fetchGoogleNews, extractRelevanceTokens, sanitizeNewsPictures } from './mediaFetch.js'
import { detectCategory } from '../src/data/ageRank.js'
import { normalizeKey } from '../src/data/issueRank.js'

export const THEME_RESULT_LIMIT = 10
const NEWS_FETCH_LIMIT = 60
const CACHE_TTL_MS = 5 * 60 * 1000

const THEME_NEWS_QUERY = {
  sports: { KR: '스포츠', US: 'sports' },
  incident: { KR: '사건사고 OR 사건 OR 사고', US: 'crime OR accident' },
  entertainment: { KR: '연예', US: 'entertainment OR celebrity' },
  politics: { KR: '정치', US: 'politics' },
  macroFinance: { KR: '경제', US: 'business OR economy' },
  foodLifestyle: { KR: '맛집 OR 패션 OR 뷰티 OR 여행 OR 라이프', US: 'lifestyle' },
  games: { KR: '게임', US: 'gaming OR video games' },
}

const themeCache = new Map()

function sweepExpiredThemeCache() {
  const now = Date.now()
  for (const [key, entry] of themeCache) {
    if (entry.expiresAt <= now) themeCache.delete(key)
  }
}

/**
 * 같은 사건을 다룬 여러 매체의 헤드라인을 토큰 2개 이상 겹치면 같은 이슈로 본다.
 */
function dedupeHeadlines(items) {
  const kept = []
  const keptTokens = []

  for (const item of items) {
    const tokens = new Set(extractRelevanceTokens(item.title))
    const isDuplicate = keptTokens.some((existing) => {
      let overlap = 0
      for (const token of tokens) {
        if (existing.has(token)) overlap += 1
      }
      return tokens.size > 0 && overlap >= 2
    })
    if (isDuplicate) continue
    kept.push(item)
    keptTokens.push(tokens)
  }

  return kept
}

/**
 * 기사 제목(문장) → 실검다운 짧은 키워드.
 * "언론사 접미사" 제거 → 앞머리 태그/괄호 제거 → 따옴표로 묶인 핵심 어구
 * 우선 추출 → 없으면 첫 구두점까지 자르고 길이 상한을 둔다.
 */
export function extractHeadlineKeyword(rawTitle) {
  let text = String(rawTitle || '').trim()

  const outletIdx = text.lastIndexOf(' - ')
  if (outletIdx > 0 && text.length - outletIdx < 30) {
    text = text.slice(0, outletIdx).trim()
  }

  text = text.replace(/^[[(【][^\])】]{1,20}[\])】]\s*/, '').trim()
  text = text.replace(/\s*\([^()]{1,20}\)\s*$/, '').trim()

  const quoted = text.match(/['"'"“”‘’]([^'"'"“”‘’]{2,20})['"'"“”‘’]/)
  const cutIdx = text.search(/[,·…]/)

  if (quoted) {
    const quoteStart = text.indexOf(quoted[0])
    if (cutIdx > 0 && cutIdx < quoteStart) {
      const lead = text.slice(0, cutIdx).trim()
      if (lead.length > 0 && lead.length <= 12) {
        return `${lead} ${quoted[1].trim()}`.trim()
      }
      return lead
    }
    if (quoteStart <= 8) return quoted[1].trim()
  }

  let candidate = cutIdx > 1 ? text.slice(0, cutIdx) : text
  const MAX_LENGTH = 22
  if (candidate.length > MAX_LENGTH) {
    const cut = candidate.slice(0, MAX_LENGTH)
    const lastSpace = cut.lastIndexOf(' ')
    candidate = lastSpace > 6 ? cut.slice(0, lastSpace) : cut
  }

  return candidate
    .trim()
    .replace(/['"'"“”‘’]/g, '')
    .replace(/,+$/g, '')
    .trim()
}

function toThemeTrend(item, index, theme) {
  return {
    rank: index + 1,
    keyword: extractHeadlineKeyword(item.title) || item.title,
    traffic: 'HOT',
    trafficValue: 0,
    increasePercentage: 0,
    active: true,
    startedAt: null,
    newsContext: item.source || '',
    newsItems: [
      {
        type: 'news',
        title: item.title,
        url: item.url,
        source: item.source,
        picture: item.picture,
        snippet: '',
      },
    ],
    relatedQueries: [],
    googleOrder: index,
    rssOrder: index,
    source: 'theme-news',
    parentKeyword: null,
    themeCategory: theme,
  }
}

/**
 * Google News RSS는 이따금 일시적으로 실패한다(레이트리밋, 순간 오류 등).
 * fetchNewsForQuery류 헬퍼는 그런 실패를 조용히 빈 배열로 삼켜버려서,
 * "진짜 결과 없음"과 "요청 자체가 실패함"을 구분할 수 없다 — 후자를
 * 빈 배열로 캐시해버리면 테마가 새로고침 전까지 계속 텅 비어 보인다.
 * 짧은 대기 후 한 번만 재시도하고, 그래도 실패하면 에러를 그대로 던진다.
 */
async function fetchNewsWithRetry(query, geo) {
  try {
    return await fetchGoogleNews(query, geo, NEWS_FETCH_LIMIT)
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500))
    return fetchGoogleNews(query, geo, NEWS_FETCH_LIMIT)
  }
}

async function fetchThemeTrendsUncached(theme, geo) {
  const query = THEME_NEWS_QUERY[theme]?.[geo] || THEME_NEWS_QUERY[theme]?.KR
  if (!query) {
    throw new Error(`지원하지 않는 테마입니다: ${theme}`)
  }

  const rawNews = await fetchNewsWithRetry(query, geo)
  const news = sanitizeNewsPictures(rawNews)
  if (!Array.isArray(news) || news.length === 0) return []

  // 검색 자체가 이미 장르로 좁혀져 있지만, 잡음 기사는 detectCategory로 한 번 더 거른다.
  // onTheme만 넘기면 같은 이벤트를 다룬 여러 기사가 dedupeHeadlines에서 크게 걸러졌을 때
  // THEME_RESULT_LIMIT에 못 미칠 수 있다 — onTheme을 우선하되 나머지 전체 풀을 뒤에 붙여
  // dedupeHeadlines가 부족분을 채울 후보를 항상 갖도록 한다.
  const onTheme = news.filter((item) => detectCategory({ keyword: item.title }) === theme)
  const onThemeSet = new Set(onTheme)
  const rest = news.filter((item) => !onThemeSet.has(item))

  const deduped = dedupeHeadlines([...onTheme, ...rest])
  const trends = deduped.map((item, index) => toThemeTrend(item, index, theme))

  // 서로 다른 기사가 같은 짧은 키워드로 뭉개질 수 있으니 마지막으로 한 번 더 거른다.
  const seenKeywords = new Set()
  const unique = []
  for (const trend of trends) {
    const key = normalizeKey(trend.keyword)
    if (!key || seenKeywords.has(key)) continue
    seenKeywords.add(key)
    unique.push(trend)
  }

  return unique.slice(0, THEME_RESULT_LIMIT).map((trend, index) => ({ ...trend, rank: index + 1 }))
}

/**
 * @param {string} theme themes.js의 code (예: 'sports')
 * @param {string} geo 'KR' | 'US'
 */
export async function fetchThemeTrends(theme, geo = 'KR') {
  sweepExpiredThemeCache()

  const cacheKey = `${geo}:${theme}`
  const cached = themeCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise
  }

  const promise = fetchThemeTrendsUncached(theme, geo)
  themeCache.set(cacheKey, { promise, expiresAt: Date.now() + CACHE_TTL_MS })
  promise.catch(() => themeCache.delete(cacheKey))
  return promise
}
