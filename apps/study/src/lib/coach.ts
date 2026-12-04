import { callAI, imageOf, qPayload, type QPayload } from './ai'
import { isSlow, PACE, skillStats, type Entry, type SkillStat } from './analysis'
import { MODULE_BP, RW_STRUCTURE } from './blueprint'
import { NOTE_FIELDS, noteVal, plainNote } from './noteFields'
import type { Store } from './store'
import type { Notes, Question, Section } from './types'

/**
 * 유형별 피드백 (SAT coach): for each skill, Sonnet reads the questions you missed / got right with doubts /
 * answered slowly — passage, your answer, time and your own notes — and returns a diagnosis, your recurring
 * trap patterns, feedback on your notes, a solving routine and a drill. See the `coach` task in api/ai.js.
 */

export interface CoachOut {
  diag: string
  patterns: { name: string; qids: string[]; why: string; fix: string }[]
  notes: { good: string; missed: string; rule: string }
  routine: string[]
  drill: { count: number; difficulty: string; focus: string }
}
export interface CoachSkill { at: number; sig: string; out: CoachOut }
export interface CoachSave { skills: Record<string, CoachSkill> }

export type Why = 'wrong' | 'unsure' | 'slow'
export interface Sample { e: Entry; why: Why; notes: { why: string; tr: string } }
export interface SkillRow extends SkillStat { wrong: number; unsure: number; slowN: number; gain: number; samples: Sample[]; sig: string }

const MAX_SAMPLES = 8

const notesOf = (notes: Notes, id: string) => ({ why: plainNote(noteVal(notes[id], 'why')), tr: plainNote(noteVal(notes[id], 'tr')) })
const hasNote = (n: { why: string; tr: string }) => !!(n.why || n.tr)

/** Small stable hash, so a saved analysis can tell when its questions or notes changed. */
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/**
 * One row per skill of the section: stats, how much it can still add to the score, and up to 8 sample questions
 * (latest try of each question: wrong first — noted ones first — then correct-but-noted, then slow correct).
 */
export function coachRows(entries: Entry[], notes: Notes, sec: Section): SkillRow[] {
  const stats = skillStats(entries, sec)
  const last = new Map<string, Entry>()
  for (const e of entries) if (e.q.section === sec) last.set(e.q.id, e)   // entries are oldest first
  const bp = MODULE_BP[sec] as Record<string, number>
  return stats.map(st => {
    const latest = [...last.values()].filter(e => e.q.skill === st.skill).sort((a, b) => b.at - a.at)
    const tagged = latest.map(e => {
      const n = notesOf(notes, e.q.id)
      const why: Why | null = !e.ok ? 'wrong' : hasNote(n) ? 'unsure' : isSlow(e.q, e.t) ? 'slow' : null
      return { e, why, notes: n }
    }).filter((x): x is Sample => x.why !== null)
    const rank = (x: Sample) => (x.why === 'wrong' ? (hasNote(x.notes) ? 0 : 1) : x.why === 'unsure' ? 2 : 3)
    const samples = [...tagged].sort((a, b) => rank(a) - rank(b) || b.e.at - a.e.at).slice(0, MAX_SAMPLES)
    const wrong = tagged.filter(x => x.why === 'wrong').length
    const unsure = tagged.filter(x => x.why === 'unsure').length
    const slowN = tagged.filter(x => x.why === 'slow').length
    // points left on the table: miss rate × how many of this skill one module has (+ a little for doubts / slowness)
    const miss = st.n ? 1 - st.c / st.n : 0
    const gain = st.n ? (miss + 0.15 * (unsure + slowN) / Math.max(1, latest.length)) * (bp[st.skill] ?? 1) : 0
    const sig = hash(samples.map(x => `${x.e.q.id}:${x.e.ans}:${x.notes.why.length}:${x.notes.tr.length}`).join('|'))
    return { ...st, wrong, unsure, slowN, gain, samples, sig }
  })
}

export interface CoachQ extends QPayload { why: Why; note_why: string; note_tr: string }

/** Ask Sonnet about one skill. */
export async function analyzeSkill(row: SkillRow, sec: Section, store: Store | null): Promise<CoachOut> {
  const qs: CoachQ[] = row.samples.map(s => ({ ...qPayload(s.e.q, s.e.ans, s.e.t), why: s.why, note_why: s.notes.why, note_tr: s.notes.tr }))
  // Math figures matter: send up to 3 images from the sampled questions
  const images: { media_type: string; data: string }[] = []
  for (const s of row.samples) {
    if (images.length >= 3) break
    for (const p of s.e.q.passage) {
      if (images.length >= 3) break
      const img = await imageOf(p, store).catch(() => null)
      if (img) images.push(img)
    }
  }
  const out = await callAI<CoachOut>({
    task: 'coach', section: sec, skill: row.skill,
    stat: { n: row.n, c: row.c, avgSec: row.n ? Math.round(row.time / row.n) : 0, pace: PACE[sec], slow: row.slow, wrong: row.wrong, unsure: row.unsure },
    qs, images,
  })
  if (!out || typeof out.diag !== 'string') throw new Error('피드백 형식이 깨져서 왔어')
  return {
    diag: out.diag,
    patterns: (out.patterns ?? []).slice(0, 3).map(p => ({ name: String(p.name ?? ''), qids: (p.qids ?? []).map(String), why: String(p.why ?? ''), fix: String(p.fix ?? '') })),
    notes: { good: String(out.notes?.good ?? ''), missed: String(out.notes?.missed ?? ''), rule: String(out.notes?.rule ?? '') },
    routine: (out.routine ?? []).map(String).slice(0, 5),
    drill: { count: Math.max(3, Math.min(20, Number(out.drill?.count) || 6)), difficulty: String(out.drill?.difficulty ?? ''), focus: String(out.drill?.focus ?? '') },
  }
}

export const WHY_LABEL: Record<Why, string> = { wrong: '오답', unsure: '찜찜', slow: '느림' }

/** Questions to drill for a skill: unseen or wrong ones first, preferring the difficulty the coach asked for. */
export function drillPool(bank: Question[], skill: string, difficulty: string): Question[] {
  return bank.filter(q => q.skill === skill && (!difficulty || difficulty === 'mixed' || q.difficulty === difficulty))
}
export { NOTE_FIELDS }

/** Where a skill sits in one module: R&W questions come grouped by skill in a fixed order; Math mixes them. */
export function questionRange(sec: Section, skill: string): string {
  const bp = MODULE_BP[sec] as Record<string, number>
  if (sec === 'MATH') return `모듈당 ${bp[skill] ?? 0}문제`
  let start = 1
  for (const d of RW_STRUCTURE) for (const k of d.skills) {
    const n = bp[k] ?? 0
    if (k === skill) return n <= 1 ? `${start}번` : `${start}–${start + n - 1}번`
    start += n
  }
  return ''
}

/** Tip 탭 — my own tips for a skill, written by Sonnet from my notes and the questions I missed / doubted. */
export interface MyTip { text: string; from: string[]; orig?: string }
export interface TipSave { skills: Record<string, { at: number; sig: string; tips: MyTip[] }> }

export async function myTips(row: SkillRow, sec: Section): Promise<MyTip[]> {
  const qs: CoachQ[] = row.samples.map(s => ({ ...qPayload(s.e.q, s.e.ans, s.e.t), why: s.why, note_why: s.notes.why, note_tr: s.notes.tr }))
  const out = await callAI<{ tips: MyTip[] }>({ task: 'tips', section: sec, skill: row.skill, qs })
  return (out.tips ?? []).slice(0, 5).map(t => ({ text: String(t.text ?? ''), from: (t.from ?? []).map(String) })).filter(t => t.text)
}

/** AI drawing on a Tip example: how the tip applies + marks (text quote or OCR box) + lines between marks. */
export interface TipMark { id: string; where: 'passage' | 'prompt' | 'A' | 'B' | 'C' | 'D'; quote: string; box: number; note: string; kind: 'evidence' | 'answer' | 'trap' }
export interface TipNote { how: string; marks: TipMark[]; links: { from: string; to: string; label: string }[] }

export async function annotateExample(tip: string, q: Question, images: { media_type: string; data: string }[], boxes: number, mine?: { ans: string; why: string; tr: string }): Promise<TipNote> {
  const out = await callAI<TipNote>({ task: 'tip_annotate', tip, q: q.section === 'MATH' ? { section: 'MATH', answer: q.answer } : { ...qPayload(q, mine?.ans ?? ''), section: q.section }, images, boxes, mine })
  return { how: String(out.how ?? ''), marks: (out.marks ?? []).slice(0, 8), links: (out.links ?? []).slice(0, 4) }
}
