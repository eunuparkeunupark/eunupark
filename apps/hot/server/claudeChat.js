/**
 * 서버 전용 Claude 호출. API 키는 서버 환경변수 ANTHROPIC_API_KEY에만 있다.
 *
 * 모델 배정:
 * - 왜 핫한지 분석: Sonnet (서비스 핵심, 키워드별 공유 캐시라 호출 수가 적다)
 * - 웹 검색 답변·위키 요약·장르 분류·연령 랭킹: Haiku (가볍고 싸다)
 */

import Anthropic from '@anthropic-ai/sdk'

export const CLAUDE_FAST_MODEL = 'claude-haiku-5-5'
export const CLAUDE_SMART_MODEL = 'claude-sonnet-5-5'

const clients = new Map()

export function normalizeApiKey(raw) {
  // 복붙 시 섞인 줄바꿈·공백 제거
  return raw ? String(raw).replace(/\s+/g, '').trim() : ''
}

export function getClaudeClient(apiKey) {
  const key = normalizeApiKey(apiKey)
  if (!key) throw new Error('ANTHROPIC_API_KEY가 설정되지 않았습니다.')
  if (!clients.has(key)) clients.set(key, new Anthropic({ apiKey: key, maxRetries: 1 }))
  return clients.get(key)
}

/** 응답 텍스트에서 JSON 객체 하나를 꺼낸다 (코드 펜스·앞뒤 설명이 붙어도 됨). */
export function extractJsonObject(text) {
  const raw = String(text || '')
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI 응답을 JSON으로 해석하지 못했습니다.')
  return JSON.parse(raw.slice(start, end + 1))
}

/** 응답의 text 블록만 이어 붙인다. 거절이면 예외. */
export function responseText(response) {
  if (response?.stop_reason === 'refusal') throw new Error('AI가 이 요청에 답하지 않았습니다.')
  return (response?.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('')
}

/** OpenAI식 [{role:'system'|'user'|'assistant', content}] 배열을 Claude 형식으로 나눈다. */
function splitMessages(messages) {
  const system = messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n')
  const rest = messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .map((message) => ({ role: message.role, content: String(message.content ?? '') }))
  return { system, messages: rest }
}

/**
 * Claude에게 JSON 답을 받아 파싱된 객체로 돌려준다. 프롬프트에 "JSON만 반환" 지시가 있어야 한다.
 * @param {Array<{role: string, content: string}>} messages
 * @param {string} apiKey
 * @param {{ model?: string, effort?: 'low'|'medium'|'high', maxTokens?: number, timeoutMs?: number }} options
 */
export async function callClaudeJson(
  messages,
  apiKey,
  { model = CLAUDE_FAST_MODEL, effort = 'low', maxTokens = 8000, timeoutMs } = {},
) {
  const client = getClaudeClient(apiKey)
  const { system, messages: turns } = splitMessages(messages)
  const params = {
    model,
    max_tokens: maxTokens,
    ...(system ? { system } : {}),
    messages: turns,
    output_config: { effort },
  }
  const requestOptions = timeoutMs ? { timeout: timeoutMs } : {}

  // Sonnet은 안전 분류기가 거절하면 서버가 알아서 대체 모델로 다시 돌린다.
  const response =
    model === CLAUDE_SMART_MODEL
      ? await client.beta.messages.create(
          { ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' },
          requestOptions,
        )
      : await client.messages.create(params, requestOptions)

  if (response.usage) console.log('[ai-usage]', JSON.stringify({ app: 'hot', model: response.model || model, in: response.usage.input_tokens, out: response.usage.output_tokens }))
  return extractJsonObject(responseText(response))
}
