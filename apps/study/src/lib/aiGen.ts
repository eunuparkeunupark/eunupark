import { callAI, imageOf } from './ai'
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
    catch (e) { last = e }
  }
  throw last
}

/**
 * Make a look-alike for every question (4 at a time). A question that fails twice keeps the original.
 * Returns the new list in the same order, plus how many fell back to the original.
 */
export async function makeVariants(qs: Question[], store: Store | null, onProgress?: (done: number, total: number) => void): Promise<{ list: Question[]; made: Question[]; failed: number; error?: string }> {
  const out: Question[] = [...qs]
  const made: Question[] = []
  let done = 0, failed = 0, error: string | undefined
  let next = 0
  onProgress?.(0, qs.length)
  const worker = async () => {
    while (next < qs.length) {
      const i = next++
      try { const v = await variantOf(qs[i], store); out[i] = v; made.push(v) }
      catch (e) { failed++; error = (e as Error).message }
      onProgress?.(++done, qs.length)
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return { list: out, made, failed, error }
}

/** makeVariants + save the new questions; throws when none could be made. */
export async function aiSwap(qs: Question[], store: Store | null, save: (qs: Question[]) => Promise<void>, onProgress?: (done: number, total: number) => void): Promise<{ list: Question[]; failed: number }> {
  const r = await makeVariants(qs, store, onProgress)
  if (!r.made.length) throw new Error(`AI 문제를 못 만들었어${r.error ? `: ${r.error}` : ''}`)
  await save(r.made)
  return { list: r.list, failed: r.failed }
}
