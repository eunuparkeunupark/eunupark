import { FIREBASE_ENABLED } from './config'
import type { Part, Question } from './types'
import type { Store } from './store'

async function token(): Promise<string> {
  if (!FIREBASE_ENABLED) return ''
  const { fb } = await import('./firebase')
  return (await fb().auth.currentUser?.getIdToken()) ?? ''
}

/** AI error; `fatal` = AI can't be used right now at all (not signed in, no API key, no /api/ai, offline). */
export class AIError extends Error {
  fatal: boolean
  constructor(message: string, fatal = false) { super(message); this.fatal = fatal }
}

/** Call the serverless AI proxy (/api/ai). Throws an AIError with a readable (Korean) message. */
export async function callAI<T>(body: object): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify(body) })
  } catch { throw new AIError('AI 서버에 연결하지 못했어', true) }
  const j = await r.json().catch(() => null)
  if (!j) throw new AIError('AI 서버(/api/ai)가 없어. 배포된 사이트에서만 쓸 수 있어', true)
  if (!r.ok) {
    const msg = j.error || `AI 오류 (${r.status})`
    throw new AIError(msg, [401, 403, 404, 405].includes(r.status) || /ANTHROPIC_API_KEY|api[_ -]?key|credit|billing/i.test(msg))
  }
  return j as T
}

// VITE_AI_LOCAL=1: show AI buttons in local mode too (for testing against a mocked /api/ai)
export const aiAvailable = FIREBASE_ENABLED || import.meta.env.VITE_AI_LOCAL === '1'

const plain = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()

/** Haiku: Korean meaning (+ synonyms, part of speech) of a selected word/phrase in its sentence. */
export const aiTranslate = (word: string, ctx: string, sec?: string, passage?: string, hint?: string) => callAI<{ m: string; s: string; pos: string }>({ task: 'translate', word, ctx, sec, passage, hint })

export interface QPayload { id: string; section: string; skill: string; difficulty: string; passage: string; prompt: string; choices: string[]; answer: string; mine: string; rationale: string; secs?: number }

export function qPayload(q: Question, mine: string, secs?: number): QPayload {
  return {
    id: q.id, section: q.section, skill: q.skill, difficulty: q.difficulty,
    passage: q.passage.filter(p => p.type === 'p').map(p => plain((p as { html: string }).html)).join('\n'),
    prompt: plain(q.prompt || ''), choices: q.choices.map(plain),
    answer: q.answer, mine, rationale: q.rationale.map(plain).join('\n'), secs,
  }
}

export async function imageOf(p: Part | null | undefined, store: Store | null): Promise<{ media_type: string; data: string } | null> {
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

export interface ChatMsg { role: 'user' | 'assistant'; content: string }
const CH = 'ws-chat:'
export const cachedChat = (id: string): ChatMsg[] => { try { const v = localStorage.getItem(CH + id); return v ? JSON.parse(v) : [] } catch { return [] } }
export const saveChat = (id: string, m: ChatMsg[]) => { try { if (m.length) localStorage.setItem(CH + id, JSON.stringify(m.slice(-40))); else localStorage.removeItem(CH + id) } catch { /* ignore */ } }
/** Sonnet: follow-up questions about one question (conversation kept on this device). */
export async function aiChat(q: Question, mine: string, secs: number, store: Store | null, messages: ChatMsg[]): Promise<string> {
  const parts: (Part | null | undefined)[] = [...q.passage, ...(q.choiceImgs ?? []), q.rationaleImg]
  const images = (await Promise.all(parts.map(p => imageOf(p, store)))).filter((x): x is { media_type: string; data: string } => !!x).slice(0, 5)
  return (await callAI<{ text: string }>({ task: 'chat', q: qPayload(q, mine, secs), images, messages })).text
}

export interface KoPart { t: string; q?: string }
export interface KoItem { c: string; ok?: boolean; parts: KoPart[] }
/** Korean explanation: per choice, sentence by sentence, each with the passage words it points to (or plain text as a fallback). */
export interface KoData { items?: KoItem[]; text?: string }

const KO = 'ws-ko2:'
export const cachedKoData = (id: string): KoData | null => { try { const v = localStorage.getItem(KO + id); return v ? JSON.parse(v) : null } catch { return null } }
export const saveKo = (id: string, d: KoData) => { try { localStorage.setItem(KO + id, JSON.stringify(d)) } catch { /* ignore */ } }
export const clearKo = (id: string) => { try { localStorage.removeItem(KO + id) } catch { /* ignore */ } }
/** The cached Korean explanation as plain text ("A: …"), or '' */
export function cachedKo(id: string): string {
  const d = cachedKoData(id)
  if (!d) return ''
  if (d.items) return d.items.map(it => `${it.c ? it.c + ': ' : ''}${it.parts.map(p => p.t).join(' ')}`).join('\n\n')
  return d.text ?? ''
}

/** Sonnet: the explanation in Korean, split per choice/sentence with passage quotes (math explanations are images, sent along). */
const koInflight = new Map<string, Promise<KoData>>()
export function aiRationaleKo(q: Question, store: Store | null): Promise<KoData> {
  let p = koInflight.get(q.id)
  if (!p) { p = rationaleKo(q, store).finally(() => { koInflight.delete(q.id) }); koInflight.set(q.id, p) }
  return p
}
async function rationaleKo(q: Question, store: Store | null): Promise<KoData> {
  const P = qPayload(q, '')
  const images = (await Promise.all([imageOf(q.rationaleImg, store)])).filter((x): x is { media_type: string; data: string } => !!x)
  if (!P.rationale && !images.length) throw new Error('번역할 해설이 없어')
  return callAI<KoData>({ task: 'rationale_ko', text: P.rationale, images: P.rationale ? [] : images, passage: P.passage, prompt: P.prompt, choices: q.section === 'MATH' ? [] : P.choices, answer: q.answer })
}

const PKO = 'ws-pko2:'
export const cachedPassageKo = (id: string): string => { try { const v = localStorage.getItem(PKO + id) ?? ''; return /[가-힣]/.test(v) ? v : '' } catch { return '' } }
export const savePassageKo = (id: string, t: string) => { try { localStorage.setItem(PKO + id, t) } catch { /* ignore */ } }
export const clearPassageKo = (id: string) => { try { localStorage.removeItem(PKO + id) } catch { /* ignore */ } }
const CKO = 'ws-cko:'
export const cachedChoicesKo = (id: string): string => { try { const v = localStorage.getItem(CKO + id) ?? ''; return /[가-힣]/.test(v) ? v : '' } catch { return '' } }
export const saveChoicesKo = (id: string, t: string) => { try { localStorage.setItem(CKO + id, t) } catch { /* ignore */ } }
/** Haiku: the four answer choices in Korean (A. … B. …). */
export async function aiChoicesKo(q: Question): Promise<string> {
  const text = q.choices.map((c, i) => `${'ABCD'[i]}. ${plain(c)}`).join('\n')
  const t = (await callAI<{ text: string }>({ task: 'passage_ko', passage: text })).text
  if (!/[가-힣]/.test(t)) throw new Error('번역 결과가 한국어가 아니야')
  return t
}
/** Haiku: the whole passage in Korean. */
export async function aiPassageKo(q: Question): Promise<string> {
  const passage = qPayload(q, '').passage
  if (!passage.trim()) throw new Error('번역할 지문이 없어')
  const t = (await callAI<{ text: string }>({ task: 'passage_ko', passage })).text
  if (!/[가-힣]/.test(t)) throw new Error('번역 결과가 한국어가 아니야')
  return t
}

export interface SkillLine { skill: string; n: number; c: number; avgSec: number; slow: number }
export async function aiAnalysis(section: string, stats: SkillLine[], wrong: QPayload[]): Promise<string> {
  return (await callAI<{ text: string }>({ task: 'analysis', section, stats, wrong })).text
}

/** Plain-text summary of a reviewed question (for pasting into a chat): problem, my answer, time, explanation, my notes. */
export function reviewText(q: Question, mine: string, secs: number, ok: boolean, answerLabel: string, note: { why?: string; t?: string; r?: string; tr?: string; ai?: string; h?: boolean } = {}, title = ''): string {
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
    (n(note.why) || n(note.t) || n(note.r) || n(note.tr)) && `■ 내 메모\n${[['Why & Solution', note.why], ['T & R', note.tr ?? [note.t, note.r].filter(Boolean).join('\n')]].filter(([, v]) => n(v)).map(([k, v]) => `${k}: ${n(v)}`).join('\n')}`,
    cachedKo(q.id) && `■ 해설 (한글 번역)\n${cachedKo(q.id)}`,
    note.ai && `■ AI 피드백\n${note.ai}`,
  ]
  return lines.filter((x): x is string => !!x).join('\n\n').replace(/\n\n(결과:)/, '\n$1')
}
