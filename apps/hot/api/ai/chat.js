/**
 * Vercel Serverless: POST /api/ai/chat → Claude(Haiku). 키는 Vercel 환경변수 ANTHROPIC_API_KEY.
 */

import { handleAiChat } from '../../server/aiChat.js'
import { guard } from '../../server/guard.js'

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }
  if (!(await guard(req, res, 'chat', 30))) return
  let body = req.body || {}
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      res.status(400).json({ error: '잘못된 JSON입니다.' })
      return
    }
  }
  const { status, body: payload } = await handleAiChat(body, process.env.ANTHROPIC_API_KEY)
  res.status(status).json(payload)
}
