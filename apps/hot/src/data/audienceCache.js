/**
 * 세그먼트 실검 결과 sessionStorage 캐시 (TTL 12분).
 */

const TTL_MS = 12 * 60 * 1000
const PREFIX = 'whyhot:audience:'

function storageKey(cacheKey) {
  return `${PREFIX}${cacheKey}`
}

export function readAudienceCache(cacheKey) {
  if (typeof sessionStorage === 'undefined' || !cacheKey) return null
  try {
    const raw = sessionStorage.getItem(storageKey(cacheKey))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || !Array.isArray(parsed.trends)) return null
    if (Number(parsed.expiresAt) < Date.now()) {
      sessionStorage.removeItem(storageKey(cacheKey))
      return null
    }
    return parsed.trends
  } catch {
    return null
  }
}

export function writeAudienceCache(cacheKey, trends) {
  if (typeof sessionStorage === 'undefined' || !cacheKey || !Array.isArray(trends)) return
  try {
    sessionStorage.setItem(
      storageKey(cacheKey),
      JSON.stringify({
        expiresAt: Date.now() + TTL_MS,
        trends,
      }),
    )
  } catch {
    // quota / private mode — ignore
  }
}

export function clearAudienceCache(cacheKey) {
  if (typeof sessionStorage === 'undefined' || !cacheKey) return
  try {
    sessionStorage.removeItem(storageKey(cacheKey))
  } catch {
    // ignore
  }
}
