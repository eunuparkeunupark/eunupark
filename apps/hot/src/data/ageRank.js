/**
 * 나이대·성별 관심도 기준 트렌드 재정렬.
 *
 * Google Trends에는 공식 인구통계 급상승 지표가 없으므로
 * OpenAI가 관심도로 재정렬한다. (AI 추정)
 */

import { getAgeBandByCode } from './ageBands'
import { getGenderByCode } from './genders'
import { chatCompletion } from './openaiClient'

const OPENAI_MODEL = 'gpt-4o-mini'

function buildAudienceLabel(ageBand, gender) {
  const parts = []
  if (ageBand && ageBand !== 'ALL') {
    parts.push(getAgeBandByCode(ageBand).label)
  }
  if (gender && gender !== 'ALL') {
    parts.push(getGenderByCode(gender).label)
  }
  return parts.join(' ') || '전체'
}

/**
 * trends를 나이대/성별 관심도 순으로 재정렬하고 rank를 1..n으로 다시 매긴다.
 */
export async function rankTrendsByAudience(trends, { ageBand = 'ALL', gender = 'ALL' } = {}) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  if ((!ageBand || ageBand === 'ALL') && (!gender || gender === 'ALL')) {
    return trends
  }

  const audience = buildAudienceLabel(ageBand, gender)
  const listed = trends
    .map(
      (trend, index) =>
        `[${index}] ${trend.keyword}${trend.newsContext ? ` — ${trend.newsContext}` : ''}`,
    )
    .join('\n')

  const data = await chatCompletion({
    model: OPENAI_MODEL,
    response_format: { type: 'json_object' },
    temperature: 0.4,
    messages: [
      {
        role: 'system',
        content: `너는 인구 세그먼트별 관심사 분석가야.
주어진 Google 급상승 검색어 목록을 "${audience}"가 가장 관심 가질 법한 순서로 재정렬해.
뉴스 컨텍스트를 근거로 판단하고, 근거 없이 지어내지 마.
반드시 아래 JSON만 반환해. keywords에는 원본 keyword 문자열을 관심도 높은 순으로 모두 포함해.
{
  "keywords": ["키워드1", "키워드2"]
}`,
      },
      {
        role: 'user',
        content: `대상: ${audience}\n나이대 코드: ${ageBand}\n성별 코드: ${gender}\n트렌드 목록:\n${listed}`,
      },
    ],
  })

  const content = data?.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('관심도 정렬 응답이 비어 있습니다.')
  }

  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('관심도 정렬 응답을 JSON으로 해석하지 못했습니다.')
  }

  const orderedKeywords = Array.isArray(parsed.keywords) ? parsed.keywords : []
  return reorderTrends(trends, orderedKeywords)
}

/** @deprecated rankTrendsByAudience 사용 권장 */
export async function rankTrendsByAge(trends, ageBand) {
  return rankTrendsByAudience(trends, { ageBand, gender: 'ALL' })
}

function normalizeKey(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\s+/g, '')
}

function reorderTrends(trends, orderedKeywords) {
  const byExact = new Map(trends.map((trend) => [normalizeKey(trend.keyword), trend]))
  const remaining = [...trends]
  const result = []

  for (const keyword of orderedKeywords) {
    const target = normalizeKey(keyword)
    const exact = byExact.get(target)
    if (exact) {
      const index = remaining.indexOf(exact)
      if (index >= 0) {
        result.push(remaining.splice(index, 1)[0])
        continue
      }
    }

    const index = remaining.findIndex((trend) => {
      const key = normalizeKey(trend.keyword)
      if (!key || !target) return false
      if (key === target) return true
      if (target.length >= 3 && key.includes(target)) return true
      if (key.length >= 3 && target.includes(key)) return true
      return false
    })
    if (index >= 0) {
      result.push(remaining.splice(index, 1)[0])
    }
  }

  result.push(...remaining)

  return result.map((trend, index) => ({
    ...trend,
    rank: index + 1,
  }))
}
