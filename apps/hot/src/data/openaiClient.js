/**
 * 브라우저 → Vite 서버 프록시(`/api/openai/chat`) → OpenAI.
 * API 키는 서버(.env의 OPENAI_API_KEY)에만 존재한다.
 */

const OPENAI_PROXY_PATH = '/api/openai/chat'

/**
 * OpenAI Chat Completions를 서버 프록시로 호출한다.
 * @returns {Promise<object>} OpenAI 원본 응답 JSON
 */
export async function chatCompletion({
  model = 'gpt-4o-mini',
  messages,
  temperature = 0.7,
  response_format,
}) {
  const response = await fetch(OPENAI_PROXY_PATH, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      response_format,
    }),
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const message =
      data?.error?.message ||
      data?.error ||
      `AI 요청이 실패했습니다. (status: ${response.status})`
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message))
  }

  return data
}
