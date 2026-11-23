import type { MyWord, Question, Section, WordEdits } from './types'

export type DeckId = 'rw' | 'math' | 'conv' | 'my'
export interface WordItem { w: string; m: string; s?: string; t?: number; v?: number; p?: string; cat?: string; ctx?: string; n?: number; mine?: boolean; at?: number }
export interface WordData { rw: WordItem[]; math: WordItem[]; conv: WordItem[] }

export const DECK_LABEL: Record<DeckId, string> = { rw: 'Reading & Writing', math: 'Mathematics', conv: 'Conversion', my: 'My Words' }
export const TIER_LABEL: Record<number, string> = { 1: '중요', 2: '보통', 3: '덜 중요' }

let dataP: Promise<WordData> | null = null
/** Word lists extracted from the SAT Vocab Drill (public/vocab/data.json). */
export function loadWordData(): Promise<WordData> {
  if (!dataP) dataP = fetch('/vocab/data.json').then(r => r.json()).then((d: WordData) => {
    for (const k of ['rw', 'math', 'conv'] as const) d[k].forEach((x, i) => { x.n = i + 1 })
    return d
  }).catch(e => { dataP = null; throw e })
  return dataP
}

/** Built-in list with your edits applied (renamed / re-translated / deleted entries). */
export function applyEdits(items: WordItem[], deck: string, edits: WordEdits): WordItem[] {
  const out: WordItem[] = []
  for (const x of items) {
    const e = edits[`${deck}-${x.n}`]
    if (!e) { out.push(x); continue }
    if (e.del) continue
    out.push({ ...x, w: e.w ?? x.w, m: e.m ?? x.m, t: e.t ?? x.t })
  }
  return out
}

/** Words you added while solving: R&W questions → the R&W deck, Math questions → the Math deck. */
export const wordSection = (w: MyWord, bankById: Map<string, Question>): Section => w.sec ?? (w.qid ? bankById.get(w.qid)?.section : undefined) ?? 'RW'

/** `base`: size of the built-in deck — your words keep counting from there (1385, 1386, …). */
export function myItems(words: MyWord[], bankById: Map<string, Question>, sec: Section, base = 0): WordItem[] {
  return words.filter(w => wordSection(w, bankById) === sec)
    .map((w, i, arr) => ({ w: w.w, m: w.m || w.def || '', s: w.s, ctx: w.ctx, cat: 'MY', n: base + arr.length - i, mine: true, at: w.at, t: w.t }))
}

export interface VocabSession {
  id: string
  no: number
  deck: DeckId
  scope: string            // e.g. "ALL", "V16", "V3+V5", "원인·결과"
  tiers: number[]
  createdAt: number
  finishedAt?: number
  status: 'active' | 'done'
  items: WordItem[]
  queue: string[]          // words still to answer (wrong ones come back)
  first: Record<string, boolean>   // first-try result per word
  tries: Record<string, number>
  attempts: number
  correct: number
  ended?: boolean
}

/** Latest result per word across all word records (deleting a record removes its results). */
export function wordStatus(sessions: VocabSession[], resetAt = 0): Map<string, boolean> {
  const m = new Map<string, boolean>()
  for (const s of [...sessions].filter(x => x.createdAt > resetAt).sort((a, b) => a.createdAt - b.createdAt))
    for (const [w, ok] of Object.entries(s.first)) m.set(w.toLowerCase(), ok)
  return m
}

export const firstCorrect = (s: VocabSession) => Object.values(s.first).filter(Boolean).length

export function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] }
  return r
}

export function newSession(no: number, deck: DeckId, scope: string, tiers: number[], items: WordItem[]): VocabSession {
  const seen = new Set<string>()
  const uniq = items.filter(x => x.m && !seen.has(x.w) && seen.add(x.w))
  const its = shuffle(uniq)
  return {
    id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), no, deck, scope, tiers,
    createdAt: Date.now(), status: 'active', items: its, queue: its.map(x => x.w), first: {}, tries: {}, attempts: 0, correct: 0,
  }
}

/** Wrong answers come back a few cards later. */
export function requeue(q: string[], w: string) {
  const gap = Math.min(q.length, 4 + Math.floor(Math.random() * 5))
  q.splice(gap, 0, w)
}

/** 4 choices: the answer + 3 distinct meanings from the same deck (falls back to the SAT list). */
export function buildChoices(item: WordItem, pool: WordItem[], fallback: WordItem[]): { text: string; ok: boolean }[] {
  const used = new Set([item.m.toLowerCase()])
  const picked: string[] = []
  for (const src of [pool, fallback]) {
    for (const v of shuffle(src)) {
      if (picked.length === 3) break
      if (v.w === item.w || !v.m || used.has(v.m.toLowerCase())) continue
      used.add(v.m.toLowerCase()); picked.push(v.m)
    }
  }
  return shuffle([item.m, ...picked]).map(t => ({ text: t, ok: t === item.m }))
}
