/**
 * 테마(장르)별 TOP 10 — 메인과 같은 Google 검색 트렌드 풀을 장르로 나눠서 보여준다.
 * "핫하다"의 기준은 사람들이 많이 검색했느냐이므로, 뉴스 기사를 골라 오지 않는다.
 *
 * 흐름: Google Trending Now 풀 → 이슈성 순 정렬(메인과 같은 점수) → 장르 분류 →
 * 해당 장르만 추림 → 24시간 풀에서 10개가 안 되면 같은 장르의 1주 트렌드로 채움.
 */

import { fetchTrendingNow, normalizeGeo, normalizeHours } from './trendingNow.js'
import { detectCategory } from '../src/data/ageRank.js'
import { normalizeKey, takeTopTrendsByIssueWorth } from '../src/data/issueRank.js'
import { isBannedNewsOutlet } from '../src/data/audienceBanlist.js'
import { callOpenAiJson } from './openaiChat.js'

export const THEME_RESULT_LIMIT = 10
const THEME_CODES = new Set([
  'sports',
  'incident',
  'entertainment',
  'politics',
  'macroFinance',
  'foodLifestyle',
  'games',
])
const BACKFILL_HOURS = 168
// 장르가 한쪽으로 쏠려도(스포츠가 3분의 1 이상) 작은 장르(게임 등) 몫이 남도록 넉넉히 분류한다.
// 150개만 분류했을 땐 1주 풀에서 게임이 0개라 부족분 보충이 안 됐다.
const GENRE_POOL_LIMIT = 600
const CLASSIFY_CHUNK_SIZE = 25
const CLASSIFY_TIMEOUT_MS = 10000
const CACHE_TTL_MS = 10 * 60 * 1000

const GENRE_SYSTEM_PROMPT = `너는 실시간 검색어를 장르로 분류하는 편집자다. 각 검색어를 아래 중 정확히 하나로 분류한다.
- sports: 스포츠 경기·선수·감독·팀·대회
- incident: 사건사고·범죄·재난·사망·실종·사고
- entertainment: 연예인·방송·드라마·영화·음악·아이돌·유튜버·셀럽
- politics: 정치인·정당·선거·정부·국회·외교·안보
- macroFinance: 경제·주식·기업·산업·부동산·금리·환율·가상화폐
- foodLifestyle: 음식·맛집·패션·뷰티·여행·쇼핑·생활
- games: 비디오게임·게임사·e스포츠
- other: 위 어디에도 뚜렷하게 속하지 않음(날씨·로또·뜻이 모호한 것 등)

중요: 특정한 대상(사람·팀·기업·브랜드·장소·작품·사건)을 가리키지 않는 일반 명사는
장르와 관련 있어 보여도 other다. 예) 고기, 과일, 김치, 걷기, 패션, 죽음, 시체, 재산,
사망률, 피싱, 이혼 소송, 부동산, 게임 → 모두 other.
나라·지역 이름(우크라이나, 사우디 아라비아), 전쟁·재판·세무조사·징역형·특허 침해 같은
일반 법률·행정·시사 용어, 언론사·방송사 이름도 other다. 특정 사건을 가리킬 때만 incident/politics.
운동선수·감독은 예능에 나와도 sports다(예능인으로 분류하지 않는다).
반대로 "보이스피싱 조직 검거", "성심당", "배틀그라운드"처럼 구체적이면 해당 장르.
관련 검색어가 있으면 참고해 동명이인·중의어를 가린다. 확실하지 않으면 other.

입력 각 줄은 "번호. 검색어 (관련: ...)" 형식이다. 번호를 그대로 돌려준다.
반드시 아래 JSON만 반환:
{ "items": [{ "n": 1, "genre": "sports" }, ...] }`

const DETECT_CATEGORY_TO_THEME = {
  realEstate: 'macroFinance',
}

const classifiedPoolCache = new Map()

function sweepExpiredPoolCache() {
  const now = Date.now()
  for (const [key, entry] of classifiedPoolCache) {
    if (entry.expiresAt <= now) classifiedPoolCache.delete(key)
  }
}

/** AI를 못 쓸 때의 키워드 규칙 기반 장르. */
function heuristicGenre(trend) {
  const category = detectCategory(trend)
  const mapped = DETECT_CATEGORY_TO_THEME[category] || category
  return THEME_CODES.has(mapped) ? mapped : 'other'
}

function describeTrend(trend, number) {
  const related = Array.isArray(trend.relatedQueries) ? trend.relatedQueries.slice(0, 4) : []
  return `${number}. ${trend.keyword}${related.length > 0 ? ` (관련: ${related.join(', ')})` : ''}`
}

/**
 * 한 덩어리를 AI로 분류한다. 결과를 순서가 아니라 번호(n)로 대조하는 이유:
 * 40개씩 순서만 믿고 받았을 때 중간부터 답이 한 칸씩 밀려 엉뚱한 장르가 붙었다.
 * 실패하거나 번호가 빠진 항목은 규칙 기반 분류로 채운다.
 */
async function classifyChunk(chunk, apiKey) {
  const fallback = chunk.map(heuristicGenre)
  if (!apiKey) return fallback

  try {
    const data = await callOpenAiJson(
      [
        { role: 'system', content: GENRE_SYSTEM_PROMPT },
        { role: 'user', content: chunk.map((trend, index) => describeTrend(trend, index + 1)).join('\n') },
      ],
      apiKey,
      { temperature: 0, timeoutMs: CLASSIFY_TIMEOUT_MS },
    )
    const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}')
    const byNumber = new Map()
    for (const entry of Array.isArray(parsed.items) ? parsed.items : []) {
      const genre = String(entry?.genre || '')
      if (THEME_CODES.has(genre) || genre === 'other') byNumber.set(Number(entry?.n), genre)
    }
    return chunk.map((_, index) => byNumber.get(index + 1) || fallback[index])
  } catch {
    return fallback
  }
}

async function buildClassifiedPool(geo, hours, apiKey) {
  const raw = await fetchTrendingNow({ geo, hours })
  const ranked = takeTopTrendsByIssueWorth(raw, GENRE_POOL_LIMIT, geo)

  const chunks = []
  for (let start = 0; start < ranked.length; start += CLASSIFY_CHUNK_SIZE) {
    chunks.push(ranked.slice(start, start + CLASSIFY_CHUNK_SIZE))
  }
  const genres = (await Promise.all(chunks.map((chunk) => classifyChunk(chunk, apiKey)))).flat()

  return ranked.map((trend, index) => ({ trend, genre: genres[index] || 'other' }))
}

/**
 * geo+hours별 분류된 풀. 장르 7개가 같은 풀을 나눠 쓰므로 한 번 분류해 10분 캐시한다
 * (동시 요청은 같은 Promise를 기다린다).
 */
function getClassifiedPool(geo, hours, apiKey) {
  sweepExpiredPoolCache()
  const cacheKey = `${geo}:${hours}`
  const cached = classifiedPoolCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) return cached.promise

  const promise = buildClassifiedPool(geo, hours, apiKey)
  classifiedPoolCache.set(cacheKey, { promise, expiresAt: Date.now() + CACHE_TTL_MS })
  promise.catch(() => classifiedPoolCache.delete(cacheKey))
  return promise
}

function pickGenre(pool, theme) {
  return pool
    .filter((entry) => entry.genre === theme)
    .map((entry) => entry.trend)
    .filter((trend) => !isBannedNewsOutlet(trend.keyword))
}

/**
 * @param {string} theme themes.js의 code (예: 'sports')
 * @param {string} geo 'KR' | 'US'
 * @param {{ apiKey?: string, hours?: number|string }} options apiKey가 없으면 규칙 기반 분류만 쓴다.
 */
export async function fetchThemeTrends(theme, geo = 'KR', { apiKey, hours } = {}) {
  if (!THEME_CODES.has(theme)) {
    throw new Error(`지원하지 않는 테마입니다: ${theme}`)
  }
  const resolvedGeo = normalizeGeo(geo)
  const resolvedHours = normalizeHours(hours)
  const needsBackfillPool = resolvedHours !== BACKFILL_HOURS

  // 1주 풀은 거의 항상 필요하므로(작은 장르는 24시간 풀만으로 10개가 안 됨) 기다리지 않고 같이 받는다.
  const [primaryPool, backfillPool] = await Promise.all([
    getClassifiedPool(resolvedGeo, resolvedHours, apiKey),
    needsBackfillPool
      ? getClassifiedPool(resolvedGeo, BACKFILL_HOURS, apiKey).catch(() => [])
      : Promise.resolve([]),
  ])

  const seen = new Set()
  const result = []
  const take = (trends, source) => {
    for (const trend of trends) {
      if (result.length >= THEME_RESULT_LIMIT) return
      const key = normalizeKey(trend.keyword)
      if (!key || seen.has(key)) continue
      seen.add(key)
      result.push({ ...trend, themeCategory: theme, themeSource: source })
    }
  }

  take(pickGenre(primaryPool, theme), 'primary')
  take(pickGenre(backfillPool, theme), 'backfill-week')

  return result.map((trend, index) => ({ ...trend, rank: index + 1 }))
}
