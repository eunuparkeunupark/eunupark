/**
 * Google Trends Trending Now (batchexecute i0OFE) 페치·파싱.
 * KR/US + hours(24/168)만 지원한다.
 */

import { fetchWithTimeout } from './mediaFetch.js'

const BATCHEXECUTE_BASE =
  'https://trends.google.com/_/TrendsUi/data/batchexecute?rpcids=i0OFE&source-path=%2Ftrending'

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const ALLOWED_HOURS = new Set([24, 168])
const ALLOWED_GEOS = new Set(['KR', 'US'])

export function normalizeHours(hours) {
  const value = Number(hours)
  if (ALLOWED_HOURS.has(value)) return value
  return 24
}

export function normalizeGeo(geo) {
  const resolved = String(geo || 'KR').trim().toUpperCase() || 'KR'
  return ALLOWED_GEOS.has(resolved) ? resolved : 'KR'
}

function hlForGeo(geo) {
  return geo === 'US' ? 'en' : 'ko'
}

function formatTraffic(volume) {
  const n = Number(volume)
  if (!Number.isFinite(n) || n <= 0) return 'HOT'
  if (n >= 1_000_000) {
    const millions = n / 1_000_000
    return `${millions % 1 === 0 ? millions : millions.toFixed(1)}M+`
  }
  if (n >= 1_000) {
    const thousands = n / 1_000
    return `${thousands % 1 === 0 ? thousands : thousands.toFixed(1)}K+`
  }
  return `${n}+`
}

/**
 * 파싱된 batchexecute 배열에서 wrb.fr/i0OFE 엔트리의 payload를 찾는다.
 */
function findI0OFEPayload(parsed) {
  if (!Array.isArray(parsed)) return undefined
  for (const entry of parsed) {
    if (!Array.isArray(entry) || entry[0] !== 'wrb.fr' || entry[1] !== 'i0OFE') continue
    return entry[2]
  }
  return undefined
}

/**
 * batchexecute 텍스트 응답에서 i0OFE 페이로드 배열을 꺼낸다.
 */
function extractPayload(rawText) {
  const text = String(rawText || '').replace(/^\)\]\}'\s*/, '')
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)

  for (const line of lines) {
    if (!line.startsWith('[')) continue
    let parsed
    try {
      parsed = JSON.parse(line)
    } catch {
      continue
    }

    const payload = findI0OFEPayload(parsed)
    if (payload === undefined) continue
    if (typeof payload !== 'string' || !payload) {
      throw new Error('Trending Now 응답이 비어 있습니다. 지원하지 않는 기간일 수 있습니다.')
    }
    return JSON.parse(payload)
  }

  try {
    const payload = findI0OFEPayload(JSON.parse(text))
    if (typeof payload === 'string' && payload) {
      return JSON.parse(payload)
    }
  } catch {
    // ignore
  }

  throw new Error('Trending Now 응답을 해석하지 못했습니다.')
}

/**
 * i0OFE 페이로드 → 앱 공통 trend shape
 * row: [keyword, ?, geo, [startTs], [endTs]|null, ?, volume, ?, increase, related[], categories[], newsRefs, normalized]
 * active === (endTs 없음)
 */
/**
 * row[3]는 보통 [startTs](초 단위 unix epoch) 형태. 방어적으로 초/밀리초 모두 처리.
 */
function parseStartedAt(row3) {
  const raw = Array.isArray(row3) ? row3[0] : row3
  const n = Number(raw)
  if (!Number.isFinite(n) || n <= 0) return null
  // 13자리 이상이면 이미 ms, 그렇지 않으면 초 단위로 간주.
  return n > 1e12 ? n : n * 1000
}

function mapRows(payload) {
  const rows = Array.isArray(payload?.[1]) ? payload[1] : []

  return rows
    .map((row, index) => {
      if (!Array.isArray(row)) return null
      const keyword = typeof row[0] === 'string' ? row[0].trim() : ''
      if (!keyword) return null

      const volume = Number(row[6]) || 0
      const increasePercentage = Number(row[8]) || 0
      const active = row[4] == null
      const startedAt = parseStartedAt(row[3])
      const related = Array.isArray(row[9])
        ? row[9].filter((item) => typeof item === 'string' && item.trim())
        : []

      const relatedUnique = [...new Set(related.map((item) => item.trim()))].filter(
        (item) => item.toLowerCase() !== keyword.toLowerCase(),
      )

      return {
        keyword,
        traffic: formatTraffic(volume),
        trafficValue: volume,
        increasePercentage,
        active,
        startedAt,
        newsContext: relatedUnique.slice(0, 8).join(' / '),
        newsItems: [],
        relatedQueries: relatedUnique,
        googleOrder: index,
        rssOrder: index,
      }
    })
    .filter(Boolean)
}

/**
 * @param {{ geo?: string, hours?: number|string }} options
 * @returns {Promise<Array>}
 */
async function fetchTrendingNowOnce(resolvedGeo, resolvedHours) {
  const hl = hlForGeo(resolvedGeo)
  const batchexecuteUrl = `${BATCHEXECUTE_BASE}&hl=${encodeURIComponent(hl)}`

  const argsJson = JSON.stringify([null, null, resolvedGeo, 0, null, resolvedHours])
  const fReq = JSON.stringify([[['i0OFE', argsJson, null, 'generic']]])

  const response = await fetchWithTimeout(
    batchexecuteUrl,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': USER_AGENT,
        Origin: 'https://trends.google.com',
        Referer: `https://trends.google.com/trending?geo=${encodeURIComponent(resolvedGeo)}&hl=${encodeURIComponent(hl)}&hours=${resolvedHours}`,
        Accept: '*/*',
      },
      body: `f.req=${encodeURIComponent(fReq)}`,
    },
    6000,
  )

  if (!response.ok) {
    throw new Error(`Trending Now 요청 실패 (status: ${response.status})`)
  }

  const rawText = await response.text()
  const payload = extractPayload(rawText)
  const trends = mapRows(payload)

  if (trends.length === 0) {
    throw new Error('Trending Now 데이터가 비어 있습니다.')
  }

  return trends
}

/**
 * Google 공식 Trending RSS. 비공식 batchexecute가 막혀도 보통 응답한다.
 */
async function fetchTrendingRss(resolvedGeo) {
  const response = await fetchWithTimeout(
    `https://trends.google.com/trending/rss?geo=${encodeURIComponent(resolvedGeo)}`,
    { headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, text/xml, */*' } },
    6000,
  )
  if (!response.ok) throw new Error(`Trending RSS 요청 실패 (status: ${response.status})`)
  const xml = await response.text()

  const decode = (value) =>
    String(value || '')
      .replace(/<!\[CDATA\[|\]\]>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&amp;/g, '&')
      .trim()

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || []
  const trends = items
    .map((item, index) => {
      const keyword = decode(item.match(/<title>([\s\S]*?)<\/title>/)?.[1])
      if (!keyword) return null
      const traffic = decode(item.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/)?.[1])
      const volume = Number(traffic.replace(/[^\d]/g, '')) || 0
      const pubDate = Date.parse(decode(item.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1]))
      const newsTitles = (item.match(/<ht:news_item_title>[\s\S]*?<\/ht:news_item_title>/g) || [])
        .map((tag) => decode(tag.replace(/<\/?ht:news_item_title>/g, '')))
        .filter(Boolean)
      return {
        keyword,
        traffic: formatTraffic(volume),
        trafficValue: volume,
        increasePercentage: 0,
        active: true,
        startedAt: Number.isFinite(pubDate) ? pubDate : null,
        newsContext: newsTitles.slice(0, 8).join(' / '),
        newsItems: [],
        relatedQueries: [],
        googleOrder: index,
        rssOrder: index,
      }
    })
    .filter(Boolean)

  if (trends.length === 0) throw new Error('Trending RSS 데이터가 비어 있습니다.')
  return trends
}

/**
 * Google의 비공식 내부 엔드포인트라 이따금 일시적으로 실패한다
 * (빈 응답, 형식 오류, 레이트리밋, 데이터센터 IP 차단 등). 짧은 대기 후 한 번 재시도하고,
 * 그래도 안 되면 공식 RSS 목록으로 대체한다 (RSS는 24시간 기준이라 1주 요청도 같은 목록).
 */
export async function fetchTrendingNow({ geo = 'KR', hours = 24 } = {}) {
  const resolvedGeo = normalizeGeo(geo)
  const resolvedHours = normalizeHours(hours)

  try {
    return await fetchTrendingNowOnce(resolvedGeo, resolvedHours)
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  try {
    return await fetchTrendingNowOnce(resolvedGeo, resolvedHours)
  } catch {
    return fetchTrendingRss(resolvedGeo)
  }
}
