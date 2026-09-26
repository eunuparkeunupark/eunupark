/**
 * 서버 전용 OpenAI Chat Completions 호출 (JSON 응답 모드).
 */

import { fetchWithTimeout } from './mediaFetch.js'

const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions'
const OPENAI_MODEL = 'gpt-4o-mini'

/**
 * @param {Array} messages
 * @param {string} apiKey
 * @param {{ temperature?: number, timeoutMs?: number }} options timeoutMs를 주면 그 시간 안에 못 받으면 중단한다.
 */
export async function callOpenAiJson(messages, apiKey, { temperature = 0.35, timeoutMs } = {}) {
  const request = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages,
      temperature,
      response_format: { type: 'json_object' },
    }),
  }

  const response = timeoutMs
    ? await fetchWithTimeout(OPENAI_CHAT_URL, request, timeoutMs)
    : await fetch(OPENAI_CHAT_URL, request)

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.error?.message || `OpenAI 요청 실패 (status: ${response.status})`)
  }
  return data
}
