import { isCorrect } from './grading'
import type { Attempt, Question, Section } from './types'

// Estimated scaled score from the share of questions right, per Module-2 route.
// The real SAT uses item-response scoring that isn't published, so this is an approximation:
// the easier Module 2 caps the section around 650.
const HARD: [number, number][] = [[0, 200], [0.1, 290], [0.2, 360], [0.3, 430], [0.4, 490], [0.5, 540], [0.6, 590], [0.7, 640], [0.8, 690], [0.9, 740], [1, 800]]
const EASY: [number, number][] = [[0, 200], [0.1, 270], [0.2, 320], [0.3, 370], [0.4, 410], [0.5, 450], [0.6, 490], [0.7, 530], [0.8, 570], [0.9, 610], [1, 650]]

function interp(table: [number, number][], p: number) {
  for (let i = 1; i < table.length; i++) {
    const [x0, y0] = table[i - 1], [x1, y1] = table[i]
    if (p <= x1) return y0 + ((p - x0) / (x1 - x0)) * (y1 - y0)
  }
  return table[table.length - 1][1]
}

export interface SectionScore { section: Section; correct: number; total: number; route?: 'hard' | 'easy'; score: number }
export interface SatScore { total?: number; max: number; sections: SectionScore[] }

/** Only full-length tests get a score: Full Test → /1600, R&W Test or Math Test → /800. */
export function satScore(a: Attempt, bankById: Map<string, Question>): SatScore | null {
  if (a.status !== 'done' || a.ended || !['full', 'rw', 'math'].includes(a.kind)) return null
  const secs: Section[] = a.kind === 'full' ? ['RW', 'MATH'] : a.kind === 'rw' ? ['RW'] : ['MATH']
  const sections: SectionScore[] = []
  for (const sec of secs) {
    const mods = a.modules.filter(m => (m.section ?? (a.kind === 'math' ? 'MATH' : 'RW')) === sec)
    if (mods.length < 2) return null              // section not finished (both modules needed)
    let correct = 0, total = 0
    for (const m of mods) for (const id of m.qids) { const q = bankById.get(id); total++; if (q && isCorrect(q, m.answers[id])) correct++ }
    const route = mods[1].route
    const raw = interp(route === 'easy' ? EASY : HARD, total ? correct / total : 0)
    sections.push({ section: sec, correct, total, route, score: Math.round(raw / 10) * 10 })
  }
  return { sections, max: secs.length * 800, total: sections.reduce((s, x) => s + x.score, 0) }
}
