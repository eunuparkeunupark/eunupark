/**
 * 테마(장르)별 TOP 10 — 메인 실검 풀을 재필터링하는 대신, 테마마다
 * 독립된 Google News 검색 결과에서 직접 뽑는다. 실검 풀이 얇은 테마
 * (사건사고, 게임 등)도 항상 실제 해당 장르 기사로 10개를 채운다.
 */

import { fetchNewsForQuery, extractRelevanceTokens } from './mediaFetch.js'
import { detectCategory } from '../src/data/ageRank.js'
import { normalizeKey } from '../src/data/issueRank.js'
import { callOpenAiJson } from './openaiChat.js'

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

function stripOutletSuffix(title) {
  const text = String(title || '')
  const outletIdx = text.lastIndexOf(' - ')
  return outletIdx > 0 && text.length - outletIdx < 30 ? text.slice(0, outletIdx) : text
}

/**
 * 같은 사건을 다룬 여러 매체의 헤드라인을 토큰 2개 이상 겹치면 같은 이슈로 본다.
 * 매체명("- 일간스포츠")과 테마 검색어("스포츠") 자체는 모든 기사에 공통이라 사건을
 * 구분하지 못한다 — 이걸 세면 서로 다른 기사가 한꺼번에 중복으로 묶여 목록이 모자랐다.
 */
function dedupeHeadlines(items, ignoreTokens = new Set()) {
  const kept = []
  const keptTokens = []

  for (const item of items) {
    const tokens = new Set(
      extractRelevanceTokens(stripOutletSuffix(item.title)).filter((token) => !ignoreTokens.has(token)),
    )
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

// 헤드라인 어디에 있어도 의미 없이 문구만 늘리는 전환어. "이번엔 핸드볼 애국가 생략"처럼
// 핵심 명사 사이에 끼어들어 키워드를 실검답지 않게 길고 문장처럼 만든다.
const HEADLINE_FILLER_TOKENS = new Set(
  ['이번엔', '이번에는', '또', '다시', '역시', '결국', '드디어', '급기야', '마침내', '한편', '급기야는'].map(
    (w) => w,
  ),
)

function stripHeadlineFillers(text) {
  const words = text.split(/\s+/).filter((word) => !HEADLINE_FILLER_TOKENS.has(word))
  return words.join(' ')
}

/**
 * 기사 제목(문장) → 실검다운 짧은 키워드.
 * "언론사 접미사" 제거 → 앞머리 태그/괄호 제거 → 따옴표로 묶인 핵심 어구
 * 우선 추출 → 없으면 첫 구두점(물음표·느낌표 포함)까지 자르고, 전환어를 걷어낸 뒤
 * 길이 상한을 둔다.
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
  const cutIdx = text.search(/[,·…?!]|\.{2,}/)

  if (quoted) {
    const quoteStart = text.indexOf(quoted[0])
    if (cutIdx > 0 && cutIdx < quoteStart) {
      const lead = stripHeadlineFillers(text.slice(0, cutIdx).trim())
      if (lead.length > 0 && lead.length <= 12) {
        return `${lead} ${quoted[1].trim()}`.trim()
      }
      return lead
    }
    if (quoteStart <= 8) return quoted[1].trim()
  }

  let candidate = stripHeadlineFillers(cutIdx > 1 ? text.slice(0, cutIdx) : text)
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

const KEYWORD_SYSTEM_PROMPT = `너는 뉴스 헤드라인을 실시간 검색어(실검)로 바꾸는 편집자다.
각 헤드라인마다 사람들이 검색창에 실제로 칠 법한 짧은 키워드 하나를 만든다.

규칙:
- 2~4단어 명사구, 공백 포함 15자 안팎. 문장이 아니다.
- 조사·어미·따옴표·말줄임표·물음표·느낌표·매체명·[태그]·"헤드라인" 같은 말 금지.
- 핵심 대상(인물/팀/대회/사건) + 핵심 사건어 조합.
  예) "아시안게임 이번엔 핸드볼 애국가 생략?…한반도 비껴가지만" → "아시안게임 애국가 생략"
  예) "남자 이어 여자 농구도 금메달…홈팀 일본 75-70 격파" → "여자 농구 금메달"
  예) "11살 日 천재에게 졌다…신유빈 충격패" → "신유빈 충격패"
- 헤드라인에 없는 사실을 지어내지 않는다.
- 키워드 언어는 사용자 메시지의 "출력 언어"를 따른다.
- 모든 헤드라인에 키워드를 반드시 만든다. 대신 아래에 해당하면 "skip": true 로 표시한다:
  · 앞선 헤드라인과 같은 사건(같은 경기·같은 인물의 같은 소식)
  · 뉴스 요약 코너("~헤드라인", "~브리핑", "오늘의 ~")
  · 광고·보도자료, 또는 구체적인 사건 없이 분야만 뭉뚱그린 기사
- 입력 개수와 순서 그대로 반환한다.

반드시 아래 JSON만 반환:
{ "items": [{ "keyword": "키워드", "skip": false }, ...] }`

const AI_KEYWORD_CANDIDATES = 30
const AI_KEYWORD_TIMEOUT_MS = 12000

function cleanAiKeyword(value) {
  const text = String(value || '')
    .replace(/[[\]【】"'“”‘’…?!]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length >= 1 && text.length <= 30 ? text : ''
}

/**
 * 헤드라인 목록 → [{ keyword, skip }] (AI 1회 호출).
 * 정규식 추출은 문장 조각("남자 이어 여자 농구…")을 벗어나지 못해서, 테마당
 * 한 번(결과는 5분 캐시)만 AI에 묶어 보낸다. 실패하면 null → 정규식으로 폴백.
 */
async function headlinesToKeywords(titles, geo, apiKey) {
  if (!apiKey || titles.length === 0) return null
  const outputLanguage = geo === 'US' ? 'English' : '한국어'
  const list = titles.map((title, index) => `${index + 1}. ${title}`).join('\n')
  try {
    const data = await callOpenAiJson(
      [
        { role: 'system', content: KEYWORD_SYSTEM_PROMPT },
        { role: 'user', content: `출력 언어: ${outputLanguage}\n\n${list}` },
      ],
      apiKey,
      { temperature: 0.2, timeoutMs: AI_KEYWORD_TIMEOUT_MS },
    )
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}')
    if (!Array.isArray(parsed.items)) return null
    return titles.map((_, index) => ({
      keyword: cleanAiKeyword(parsed.items[index]?.keyword),
      skip: parsed.items[index]?.skip === true,
    }))
  } catch {
    return null
  }
}

function toThemeTrend(item, index, theme, aiKeyword) {
  return {
    rank: index + 1,
    keyword: aiKeyword || extractHeadlineKeyword(item.title) || item.title,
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

async function fetchThemeTrendsUncached(theme, geo, apiKey) {
  const query = THEME_NEWS_QUERY[theme]?.[geo] || THEME_NEWS_QUERY[theme]?.KR
  if (!query) {
    throw new Error(`지원하지 않는 테마입니다: ${theme}`)
  }

  const { news } = await fetchNewsForQuery({ query, region: geo, limit: NEWS_FETCH_LIMIT })
  if (!Array.isArray(news) || news.length === 0) return []

  // 검색 자체가 이미 장르로 좁혀져 있지만, 잡음 기사는 detectCategory로 한 번 더 거른다.
  // onTheme만 넘기면 같은 이벤트를 다룬 여러 기사가 dedupeHeadlines에서 크게 걸러졌을 때
  // THEME_RESULT_LIMIT에 못 미칠 수 있다 — onTheme을 우선하되 나머지 전체 풀을 뒤에 붙여
  // dedupeHeadlines가 부족분을 채울 후보를 항상 갖도록 한다.
  const onTheme = news.filter((item) => detectCategory({ keyword: item.title }) === theme)
  const onThemeSet = new Set(onTheme)
  const rest = news.filter((item) => !onThemeSet.has(item))

  const queryTokens = new Set(extractRelevanceTokens(query))
  const candidates = dedupeHeadlines([...onTheme, ...rest], queryTokens).slice(
    0,
    AI_KEYWORD_CANDIDATES,
  )
  const aiResults = await headlinesToKeywords(
    candidates.map((item) => item.title),
    geo,
    apiKey,
  )
  // AI가 skip 표시한 것(중복 사건·요약 코너·홍보성)은 뒤로 미뤄 부족분 보충에만 쓴다.
  // 버리지 않는 이유: 라이프 테마처럼 기사 대부분이 홍보성이면 통째로 비어버린다.
  // AI 자체가 실패했을 때(null)만 정규식 추출로 폴백한다.
  const entries = candidates.map((item, index) => ({
    item,
    keyword: aiResults?.[index]?.keyword || '',
    skip: aiResults?.[index]?.skip === true,
  }))
  const ordered = [...entries.filter((e) => !e.skip), ...entries.filter((e) => e.skip)]
  const trends = ordered.map(({ item, keyword }, index) =>
    toThemeTrend(item, index, theme, keyword),
  )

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
 * @param {{ apiKey?: string }} options apiKey가 없으면 정규식 키워드 추출만 쓴다.
 */
export async function fetchThemeTrends(theme, geo = 'KR', { apiKey } = {}) {
  sweepExpiredThemeCache()

  const cacheKey = `${geo}:${theme}`
  const cached = themeCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise
  }

  const promise = fetchThemeTrendsUncached(theme, geo, apiKey)
  themeCache.set(cacheKey, { promise, expiresAt: Date.now() + CACHE_TTL_MS })
  promise.catch(() => themeCache.delete(cacheKey))
  return promise
}
