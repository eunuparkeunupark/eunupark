import { AIError, aiAvailable, callAI, imageOf } from './ai'
import type { Store } from './store'
import type { Part, Question } from './types'

/**
 * AI look-alikes: for each question, Sonnet writes a new question with the same skill, difficulty,
 * layout and length but different content (see the `variant` task in api/ai.js).
 */

interface VariantOut {
  passage?: { type?: string; html?: string; quote?: boolean }[]
  prompt?: string
  choices?: string[]
  answer?: string
  accept?: string[]
  rationale?: string[] | string
}

const ALLOWED_TAGS = /^(em|i|u|b|strong|sup|sub|br|table|thead|tbody|tr|th|td|caption)$/i
/** Keep only the few tags a question needs (no attributes, no scripts). */
function cleanHtml(h: string): string {
  return String(h ?? '')
    .replace(/<\s*(script|style|iframe)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(\/?)\s*([a-z0-9]+)[^>]*>/gi, (_, slash: string, tag: string) => (ALLOWED_TAGS.test(tag) ? `<${slash}${tag.toLowerCase()}>` : ''))
    .trim()
}

const LETTERS = ['A', 'B', 'C', 'D']
const newId = () => 'ai' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

function toQuestion(src: Question, o: VariantOut): Question {
  const passage: Part[] = (o.passage ?? [])
    .filter(p => p && p.html && String(p.html).trim())
    .map(p => (p.type === 'table' || /<table/i.test(p.html!) ? { type: 'html' as const, html: cleanHtml(p.html!) } : { type: 'p' as const, html: cleanHtml(p.html!), ...(p.quote ? { quote: true } : {}) }))
  const rationale = (Array.isArray(o.rationale) ? o.rationale : String(o.rationale ?? '').split(/\n{2,}/)).map(cleanHtml).filter(Boolean)
  const base = {
    id: newId(), section: src.section, domain: src.domain, skill: src.skill, difficulty: src.difficulty,
    passage, prompt: cleanHtml(o.prompt ?? ''), rationale, ai: { from: src.id, at: Date.now() },
  }
  if (src.type === 'spr') {
    const accept = (o.accept ?? []).map(x => String(x).trim()).filter(Boolean)
    if (!accept.length || !base.prompt) throw new Error('answer missing')
    return { ...base, type: 'spr', choices: [], answer: accept[0], accept }
  }
  const choices = (o.choices ?? []).map(cleanHtml)
  const answer = String(o.answer ?? '').trim().toUpperCase()
  if (choices.length !== 4 || choices.some(c => !c) || !LETTERS.includes(answer) || !base.prompt) throw new Error('bad question')
  if (new Set(choices.map(c => c.toLowerCase())).size !== 4) throw new Error('duplicate choices')
  // choices must not repeat the word that stands right before the blank (a typical slip in punctuation items)
  const text = passage.map(p => ('html' in p ? p.html : '')).join(' ').replace(/<[^>]+>/g, '')
  const blank = text.indexOf('______')
  if (blank > 0) {
    const prevWord = (text.slice(0, blank).trim().match(/([A-Za-z’'-]+)[^A-Za-z]*$/) ?? [])[1]?.toLowerCase()
    const plain = (c: string) => c.replace(/<[^>]+>/g, '').trim().toLowerCase()
    if (prevWord && choices.filter(c => plain(c).split(/[^a-z’'-]+/)[0] === prevWord).length >= 2) throw new Error('choices repeat the text before the blank')
  }
  return { ...base, type: 'mcq', choices, answer }
}

async function variantOf(q: Question, store: Store | null): Promise<Question> {
  const parts: (Part | null | undefined)[] = [...q.passage, ...(q.choiceImgs ?? []), q.rationaleImg]
  const images = (await Promise.all(parts.map(p => imageOf(p, store)))).filter((x): x is { media_type: string; data: string } => !!x).slice(0, 6)
  const payload = {
    section: q.section, domain: q.domain, skill: q.skill, difficulty: q.difficulty, type: q.type,
    passage: q.passage.map(p => (p.type === 'img' ? { type: 'figure' } : p)),
    prompt: q.prompt, choices: q.choices, answer: q.answer, accept: q.accept, rationale: q.rationale.join('\n\n'),
  }
  const target = LETTERS[Math.floor(Math.random() * 4)]
  let last: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return toQuestion(q, await callAI<VariantOut>({ task: 'variant', q: payload, images, target })) }
    catch (e) { last = e; if (e instanceof AIError && e.fatal) break }
  }
  throw last
}

/** AI look-alikes are made for R&W only: Math (figures, exact arithmetic) always keeps the original question. */
export const aiEligible = (q: Question) => q.section !== 'MATH'

export interface SwapResult { list: Question[]; made: Question[]; failed: number; kept: number; note: string }

/**
 * Make a look-alike for every R&W question (4 at a time). Never throws: a question that can't be made keeps
 * the original; Math questions are never sent; when AI can't be used at all (not signed in, no API key,
 * no server) it stops calling and the whole list stays original. `note` is one line for the user ('' if all went fine).
 */
export async function makeVariants(qs: Question[], store: Store | null, onProgress?: (done: number, total: number) => void): Promise<SwapResult> {
  const out: Question[] = [...qs]
  const made: Question[] = []
  const todo = qs.map((_, i) => i).filter(i => aiEligible(qs[i]))
  const kept = qs.length - todo.length
  let done = 0, failed = 0, error = '', stop = !aiAvailable
  if (!aiAvailable) error = 'AI를 쓸 수 없는 환경이야'
  let next = 0
  onProgress?.(0, todo.length)
  const worker = async () => {
    while (!stop && next < todo.length) {
      const i = todo[next++]
      try { const v = await variantOf(qs[i], store); out[i] = v; made.push(v) }
      catch (e) { failed++; error = (e as Error).message; if (e instanceof AIError && e.fatal) stop = true }
      onProgress?.(++done, todo.length)
    }
  }
  if (todo.length) await Promise.all([worker(), worker(), worker(), worker()])
  const notMade = todo.length - made.length
  const parts: string[] = []
  if (kept) parts.push(`Math ${kept}문제는 원래 문제로 냈어`)
  if (todo.length && made.length === 0) parts.push(`AI를 쓸 수 없어서 원래 문제로 냈어${error ? ` (${error})` : ''}`)
  else if (notMade) parts.push(`${notMade}문제는 AI가 못 만들어서 원래 문제로 냈어`)
  return { list: out, made, failed, kept, note: parts.join(' · ') }
}

/** makeVariants + save the new questions. Never throws; falls back to the original questions. */
export async function aiSwap(qs: Question[], store: Store | null, save: (qs: Question[]) => Promise<void>, onProgress?: (done: number, total: number) => void): Promise<SwapResult> {
  const r = await makeVariants(qs, store, onProgress)
  if (!r.made.length) return r
  // the new questions must be stored for the test to show them; if that fails, use the originals
  try { await save(r.made) } catch (e) { return { list: qs, made: [], failed: r.failed, kept: r.kept, note: `AI 문제를 저장하지 못해서 원래 문제로 냈어 (${(e as Error).message})` } }
  return r
}
