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

const KO = 'ws-ko:'
export const cachedKo = (id: string): string => { try { return localStorage.getItem(KO + id) ?? '' } catch { return '' } }
export const saveKo = (id: string, t: string) => { try { localStorage.setItem(KO + id, t) } catch { /* ignore */ } }

/** Haiku: the explanation translated into Korean (math explanations are images, so those are sent along). */
export async function aiRationaleKo(q: Question, store: Store | null): Promise<string> {
  const text = q.rationale.map(plain).join('\n').trim()
  const images = text ? [] : (await Promise.all([imageOf(q.rationaleImg, store)])).filter((x): x is { media_type: string; data: string } => !!x)
  if (!text && !images.length) throw new Error('번역할 해설이 없어')
  return (await callAI<{ text: string }>({ task: 'rationale_ko', text, images })).text
}

export interface SkillLine { skill: string; n: number; c: number; avgSec: number; slow: number }
export async function aiAnalysis(section: string, stats: SkillLine[], wrong: QPayload[]): Promise<string> {
  return (await callAI<{ text: string }>({ task: 'analysis', section, stats, wrong })).text
}

/** Plain-text summary of a reviewed question (for pasting into a chat): problem, my answer, time, explanation, my notes. */
export function reviewText(q: Question, mine: string, secs: number, ok: boolean, answerLabel: string, note: { why?: string; t?: string; r?: string; ai?: string; h?: boolean } = {}, title = ''): string {
  const P = qPayload(q, mine, secs)
  const math = q.section === 'MATH'
  const mm = Math.floor(secs / 60), ss = secs % 60
  const n = (v?: string) => (v ? (note.h ? plain(v) : v).trim() : '')
  const hasImg = q.passage.some(p => p.type === 'img') || !!q.choiceImgs?.length || !!q.rationaleImg
  const lines: (string | false | 0 | undefined)[] = [
    `[${q.id}] ${math ? 'Math' : 'Reading & Writing'} · ${q.domain} · ${q.skill} · ${q.difficulty}${title ? ` (${title})` : ''}`,
    `결과: ${ok ? '정답' : mine ? '오답' : '안 품'} · 내 답 ${mine || '—'} · 정답 ${answerLabel} · 걸린 시간 ${mm}분 ${ss}초 (${secs}초)`,
    '',
    P.passage && `■ 지문\n${P.passage}`,
    P.prompt && `■ 질문\n${P.prompt}`,
    P.choices.length && !math ? `■ 선택지\n${P.choices.map((c, i) => `${'ABCD'[i]}. ${c}`).join('\n')}` : '',
    hasImg && math ? '(수학 문제의 식·그림은 텍스트로 못 담아서 "이미지 저장"으로 따로 저장해줘)' : '',
    P.rationale && `■ 해설\n${P.rationale}`,
    (n(note.why) || n(note.t) || n(note.r)) && `■ 내 메모\n${[['WHY', note.why], ['T', note.t], ['R', note.r]].filter(([, v]) => n(v)).map(([k, v]) => `${k}: ${n(v)}`).join('\n')}`,
    cachedKo(q.id) && `■ 해설 (한글 번역)\n${cachedKo(q.id)}`,
    note.ai && `■ AI 피드백\n${note.ai}`,
  ]
  return lines.filter((x): x is string => !!x).join('\n\n').replace(/\n\n(결과:)/, '\n$1')
}
