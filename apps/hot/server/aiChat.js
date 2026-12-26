/**
 * 브라우저용 AI 엔드포인트(/api/ai/chat) 공통 처리. 모델은 서버가 Haiku로 고정한다 —
 * 클라이언트가 비싼 모델을 고르거나 큰 요청을 보내지 못하게.
 */

import { callClaudeJson } from './claudeChat.js'

const MAX_MESSAGES = 6
const MAX_TOTAL_CHARS = 20000

/** @returns {Promise<{ status: number, body: object }>} */
export async function handleAiChat(body, apiKey) {
  if (!apiKey) {
    return { status: 500, body: { error: 'ANTHROPIC_API_KEY가 설정되지 않았습니다.' } }
  }
  const messages = Array.isArray(body?.messages) ? body.messages : []
  const valid = messages.filter(
    (message) => ['system', 'user', 'assistant'].includes(message?.role) && typeof message?.content === 'string',
  )
  if (valid.length === 0 || valid.length > MAX_MESSAGES) {
    return { status: 400, body: { error: 'messages 배열이 올바르지 않습니다.' } }
  }
  if (valid.reduce((sum, message) => sum + message.content.length, 0) > MAX_TOTAL_CHARS) {
    return { status: 413, body: { error: '요청이 너무 깁니다.' } }
  }
  try {
    const result = await callClaudeJson(valid, apiKey, { timeoutMs: 30000 })
    return { status: 200, body: { result } }
  } catch (error) {
    console.error('[ai/chat]', error?.message)
    return { status: 502, body: { error: 'AI 요청에 실패했습니다.' } }
  }
}
