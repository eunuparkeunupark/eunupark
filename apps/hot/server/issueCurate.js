/**
 * Google Trending Now 풀 → 이슈성 TOP 10 큐레이션 (뉴스 검증 포함).
 */

import {
  RESULT_LIMIT,
  NEWS_VALIDATE_CANDIDATES,
  dedupeTrendList,
  isGenericSpike,
  normalizeKey,
  pickNewsValidateCandidates,
  scoreIssueWorth,
  takeTopTrendsByIssueWorth,
} from '../src/data/issueRank.js'
import { probeNewsHit } from './mediaFetch.js'

const NEWS_CONCURRENCY = 5

// 뉴스 검증(probeNewsHit)은 요청마다 최대 30개의 외부 RSS 호출을 유발한다.
// 같은 geo/트렌드 스냅샷에 대한 동시/근접 요청이 각자 다시 검증하지 않도록
// 결과(및 진행 중인 Promise)를 짧게 캐시해 중복 호출을 없앤다.
const CURATION_CACHE_TTL_MS = 4 * 60 * 1000
const curationCache = new Map()

function curationCacheKey(trends, geo, limit) {
  const fingerprint = trends
    .slice(0, NEWS_VALIDATE_CANDIDATES)
    .map((t) => t?.keyword)
    .join('|')
  return `${geo}:${limit}:${fingerprint}`
}

// expiresAt만으로는 자연스럽게 청소되지 않으므로(성공한 항목은 절대 delete되지 않음),
// 매 호출마다 만료된 항목을 훑어 제거해 장수 프로세스(server/apiPlugin.js)에서
// Map이 무한히 커지지 않게 한다.
function sweepExpiredCurationCache() {
  const now = Date.now()
  for (const [key, entry] of curationCache) {
    if (entry.expiresAt <= now) curationCache.delete(key)
  }
}

async function mapPool(items, concurrency, mapper) {
  const results = new Array(items.length)
  let next = 0

  async function worker() {
    while (next < items.length) {
      const index = next
      next += 1
      results[index] = await mapper(items[index], index)
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}

/**
 * @param {Array} trends Google raw/active pool
 * @param {{ geo?: string, limit?: number }} options
 */
export async function curateIssueTrends(trends, { geo = 'KR', limit = RESULT_LIMIT } = {}) {
  if (!Array.isArray(trends) || trends.length === 0) return []

  sweepExpiredCurationCache()

  const cacheKey = curationCacheKey(trends, geo, limit)
  const cached = curationCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.promise
  }

  const promise = curateIssueTrendsUncached(trends, geo, limit)
  curationCache.set(cacheKey, { promise, expiresAt: Date.now() + CURATION_CACHE_TTL_MS })
  promise.catch(() => curationCache.delete(cacheKey))
  return promise
}

async function curateIssueTrendsUncached(trends, geo, limit) {
  const candidates = pickNewsValidateCandidates(trends, geo, NEWS_VALIDATE_CANDIDATES)

  const validated = await mapPool(candidates, NEWS_CONCURRENCY, async (trend) => {
    const strict = isGenericSpike(trend, geo)
    const probe = await probeNewsHit(trend.keyword, geo, {
      limit: 3,
      timeoutMs: 2500,
      strict,
    })
    const withNews = {
      ...trend,
      newsHit: probe.newsHit,
      newsHeadline: probe.headline || '',
    }
    return {
      ...withNews,
      issueScore: scoreIssueWorth(withNews, geo),
    }
  })

  // 뉴스 미스인 제네릭은 강하게 밀어내고, 히트는 유지
  const sorted = [...validated].sort((a, b) => {
    if (b.issueScore !== a.issueScore) return b.issueScore - a.issueScore
    return (a.googleOrder ?? 999) - (b.googleOrder ?? 999)
  })

  let top = dedupeTrendList(sorted, limit)

  // 뉴스 히트가 충분하면 미스 제네릭을 뒤로 밀고 히트로 채움
  const hits = sorted.filter((t) => t.newsHit)
  if (hits.length >= Math.min(5, limit)) {
    const nonGenericMiss = sorted.filter((t) => t.newsHit || !isGenericSpike(t, geo))
    top = dedupeTrendList(nonGenericMiss, limit)
    if (top.length < limit) {
      top = dedupeTrendList([...top, ...sorted], limit)
    }
  }

  if (top.length < limit) {
    // fallback은 top과 무관하게 다시 rank 1..N을 매기므로, top에 이미 있는
    // 키워드를 그대로 합치면 dedupeTrendList의 rank 우선 비교(preferTrend)가
    // 검증된 항목(newsHit/newsHeadline 보유)을 미검증 fallback 항목으로
    // 덮어쓸 수 있다. top에 없는 키워드만 보충한다.
    const usedKeys = new Set(top.map((t) => normalizeKey(t.keyword)))
    const fallback = takeTopTrendsByIssueWorth(trends, limit, geo).filter(
      (t) => !usedKeys.has(normalizeKey(t.keyword)),
    )
    top = dedupeTrendList([...top, ...fallback], limit)
  }

  return top
}
