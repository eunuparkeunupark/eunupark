/**
 * 나이대별 트렌드 재정렬 모듈.
 *
 * Google Trends RSS에는 공식 나이대 지표가 없으므로,
 * 동일 지역 트렌드 목록을 OpenAI가 "해당 세대 관심도"로 재정렬한다.
 * (실제 인구통계 데이터가 아니라 AI 추정이다.)
 */

import { getAgeBandByCode } from './ageBands'
import { chatCompletion } from './openaiClient'

const OPENAI_MODEL = 'gpt-4o-mini'

/**
 * trends를 ageBand 관심도 순으로 재정렬하고 rank를 1..n으로 다시 매긴다.
 */
export async function rankTrendsByAge(trends, ageBand) {
  if (!Array.isArray(trends) || trends.length === 0) return []
  if (!ageBand || ageBand === 'ALL') return trends

  const band = getAgeBandByCode(ageBand)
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
        content: `너는 세대별 관심사 분석가야.
주어진 Google 급상승 검색어 목록을 "${band.label}"가 가장 관심 가질 법한 순서로 재정렬해.
뉴스 컨텍스트를 근거로 판단하고, 근거 없이 지어내지 마.
반드시 아래 JSON만 반환해. keywords에는 원본 keyword 문자열을 관심도 높은 순으로 모두 포함해.
{
  "keywords": ["키워드1", "키워드2"]
}`,
      },
      {
        role: 'user',
        content: `나이대: ${band.label} (${band.code})\n트렌드 목록:\n${listed}`,
      },
    ],
  })

  const content = data?.choices?.[0]?.message?.content
  if (!content) {
    throw new Error('나이대별 정렬 응답이 비어 있습니다.')
  }

  let parsed
  try {
    parsed = JSON.parse(content)
  } catch {
    throw new Error('나이대별 정렬 응답을 JSON으로 해석하지 못했습니다.')
  }

  const orderedKeywords = Array.isArray(parsed.keywords) ? parsed.keywords : []
  return reorderTrends(trends, orderedKeywords)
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

    // exact 매칭 실패 시에만 느슨한 includes (짧은 키워드가 긴 키워드를 삼키지 않게 길이 가드)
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
