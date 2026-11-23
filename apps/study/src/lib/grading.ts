import type { Question } from './types'

const norm = (s: string) => s.trim().replace(/\s+/g, '').replace(/[−–]/g, '-')

/** Numeric value of a student-produced response like "3/17", "-.75", "1.2" (null if not a number). */
export function parseNumber(raw: string): number | null {
  const s = norm(raw)
  if (!s) return null
  let m = s.match(/^(-?)(\d+)\/(\d+)$/)
  if (m) { const d = Number(m[3]); return d === 0 ? null : (m[1] ? -1 : 1) * Number(m[2]) / d }
  m = s.match(/^-?(\d+\.?\d*|\.\d+)$/)
  if (m) return Number(s)
  return null
}

export function isCorrect(q: Question, ans: string | undefined): boolean {
  if (!ans) return false
  if (q.type !== 'spr') return ans === q.answer
  const a = norm(ans)
  if (a.length > 6 + (a.startsWith('-') ? 1 : 0) && !a.includes('/')) return false   // grid-in limit (6 chars, 7 with a minus sign)
  const v = parseNumber(a)
  return (q.accept ?? [q.answer]).some(c => norm(c) === a || (v != null && parseNumber(c) != null && Math.abs(parseNumber(c)! - v) < 1e-9))
}

/** Text shown as "the answer" for a question. */
export const answerLabel = (q: Question) => (q.type === 'spr' ? (q.accept ?? [q.answer]).join('  or  ') : q.answer)

/** An answer counts only once it was submitted: in Tutor that means 제출 was pressed (unanswered never counts as wrong). */
export function submitted(a: { mode?: string }, m: { answers: Record<string, string>; checked?: string[] }, id: string): boolean {
  if (!m.answers[id]) return false
  return a.mode !== 'tutor' || (m.checked ?? []).includes(id)
}
