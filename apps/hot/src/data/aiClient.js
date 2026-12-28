/**
 * 브라우저 → 서버(`/api/ai/chat`) → Claude. API 키는 서버(ANTHROPIC_API_KEY)에만 있다.
 */

import { authHeader } from './authHeader.js'

const AI_PROXY_PATH = '/api/ai/chat'

/**
 * JSON 답을 요청한다. 프롬프트에 "JSON만 반환" 지시가 있어야 한다.
 * @param {Array<{role: string, content: string}>} messages
 * @returns {Promise<object>} 파싱된 JSON
 */
export async function aiJson(messages) {
  const response = await fetch(AI_PROXY_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify({ messages }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `AI 요청이 실패했습니다. (status: ${response.status})`)
  }
  return data.result || {}
}
