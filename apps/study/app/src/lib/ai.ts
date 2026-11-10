import { FIREBASE_ENABLED } from './config'
import type { Part, Question } from './types'
import type { Store } from './store'

async function token(): Promise<string> {
  if (!FIREBASE_ENABLED) return ''
  const { fb } = await import('./firebase')
  return (await fb().auth.currentUser?.getIdToken()) ?? ''
}

/** Call the serverless AI proxy (/api/ai). Throws an Error with a readable (Korean) message. */
export async function callAI<T>(body: object): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) })
  } catch { throw new Error('AI 서버에 연결하지 못했어') }
  const j = await r.json().catch(() => null)
  if (!j) throw new Error('AI 서버(/api/ai)가 없어. 배포된 사이트에서만 쓸 수 있어')
  if (!r.ok) throw new Error(j.error || `AI 오류 (${r.status})`)
  return j as T
}

export const aiAvailable = FIREBASE_ENABLED

const plain = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()

/** Haiku: Korean meaning (+ synonyms, part of speech) of a selected word/phrase in its sentence. */
export const aiTranslate = (word: string, ctx: string) => callAI<{ m: string; s: string; pos: string }>({ task: 'translate', word, ctx })

export interface QPayload { id: string; section: string; skill: string; difficulty: string; passage: string; prompt: string; choices: string[]; answer: string; mine: string; rationale: string; secs?: number }

export function qPayload(q: Question, mine: string, secs?: number): QPayload {
  return {
    id: q.id, section: q.section, skill: q.skill, difficulty: q.difficulty,
    passage: q.passage.filter(p => p.type === 'p').map(p => plain((p as { html: string }).html)).join('\n'),
    prompt: plain(q.prompt || ''), choices: q.choices.map(plain),
    answer: q.answer, mine, rationale: q.rationale.map(plain).join('\n'), secs,
  }
}

async function imageOf(p: Part | null | undefined, store: Store | null): Promise<{ media_type: string; data: string } | null> {
  if (!p || p.type !== 'img') return null
  const src = p.src ?? (p.ref && store ? await store.getFigure(p.ref) : undefined)
  const m = src?.match(/^data:(image\/[a-z]+);base64,(.+)$/)
  return m ? { media_type: m[1], data: m[2] } : null
}

/** Sonnet: why you got this question wrong + the rule to remember. Math questions are images, so those are sent along. */
export async function aiQuestionFeedback(q: Question, mine: string, secs: number, store: Store | null): Promise<string> {
  const parts: (Part | null | undefined)[] = [...q.passage, ...(q.choiceImgs ?? []), q.rationaleImg]
  const images = (await Promise.all(parts.map(p => imageOf(p, store)))).filter((x): x is { media_type: string; data: string } => !!x).slice(0, 5)
  return (await callAI<{ text: string }>({ task: 'question', q: qPayload(q, mine, secs), images })).text
}

export interface SkillLine { skill: string; n: number; c: number; avgSec: number; slow: number }
export async function aiAnalysis(section: string, stats: SkillLine[], wrong: QPayload[]): Promise<string> {
  return (await callAI<{ text: string }>({ task: 'analysis', section, stats, wrong })).text
}
