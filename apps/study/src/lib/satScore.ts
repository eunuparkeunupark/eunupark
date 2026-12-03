import { isCorrect } from './grading'
import { callAI } from './ai'
import type { AiScore, Attempt, Question, Section } from './types'

// Estimated scaled score from the share of questions right, per Module-2 route.
// The real SAT uses item-response scoring that isn't published, so this is an approximation:
// the easier Module 2 caps the section around 650.
const HARD: [number, number][] = [[0, 200], [0.1, 290], [0.2, 360], [0.3, 430], [0.4, 490], [0.5, 540], [0.6, 590], [0.7, 640], [0.8, 690], [0.9, 740], [1, 800]]
const EASY: [number, number][] = [[0, 200], [0.1, 270], [0.2, 320], [0.3, 370], [0.4, 410], [0.5, 450], [0.6, 490], [0.7, 530], [0.8, 570], [0.9, 610], [1, 650]]

const GAIN: Record<string, number> = { Easy: 0.8, Medium: 1, Hard: 1.2 }
const LOSS: Record<string, number> = { Easy: 1.2, Medium: 1, Hard: 0.8 }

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
    let correct = 0, total = 0, got = 0, lost = 0
    for (const m of mods) for (const id of m.qids) {
      const q = bankById.get(id); total++
      const d = q?.difficulty ?? 'Medium'
      if (q && isCorrect(q, m.answers[id])) { correct++; got += GAIN[d] ?? 1 } else lost += LOSS[d] ?? 1
    }
    const route = mods[1].route
    // difficulty-weighted share: a miss on a hard question costs less, a miss on an easy one more
    // (so a harder test loses fewer points per miss, an easier test more); all right = 1, all wrong = 0
    const raw = interp(route === 'easy' ? EASY : HARD, got + lost ? got / (got + lost) : 0)
    sections.push({ section: sec, correct, total, route, score: Math.round(raw / 10) * 10 })
  }
  return { sections, max: secs.length * 800, total: sections.reduce((s, x) => s + x.score, 0) }
}

interface ModIn { route?: 'hard' | 'easy'; qs: { id: string; skill: string; difficulty: string; ok: boolean; secs: number }[] }
export interface ScoreInput { kind: string; level: string; sections: { section: Section; anchor: number; route?: 'hard' | 'easy'; modules: ModIn[] }[] }

/** What the AI judge sees: every question of both modules (skill, difficulty, right/wrong, time) + the table estimate. */
export function scoreInput(a: Attempt, bankById: Map<string, Question>): ScoreInput | null {
  const base = satScore(a, bankById); if (!base) return null
  return {
    kind: a.kind, level: a.level ?? 'normal',
    sections: base.sections.map(x => {
      const mods = a.modules.filter(m => (m.section ?? (a.kind === 'math' ? 'MATH' : 'RW')) === x.section)
      return {
        section: x.section, anchor: x.score, route: x.route,
        modules: mods.map(m => ({ route: m.route, qs: m.qids.map(id => { const q = bankById.get(id); return { id, skill: q?.skill ?? '', difficulty: q?.difficulty ?? '', ok: !!q && isCorrect(q, m.answers[id]), secs: m.timeSpent[id] || 0 } }) })),
      }
    }),
  }
}

/** Fingerprint of the answers, so a modified answer triggers a new judgement. */
/** bump when the scoring method changes, so saved AI judgements are redone with the new method */
const SCORE_VERSION = 'v2'
export const answerSig = (a: Attempt) => SCORE_VERSION + ':' + a.modules.map(m => m.qids.map(id => m.answers[id] ?? '').join(',')).join('|')

/** Sonnet judges the SAT score from the difficulty mix (see `sat_score` in api/ai.js). */
export async function aiSatScore(a: Attempt, bankById: Map<string, Question>): Promise<AiScore> {
  const input = scoreInput(a, bankById); if (!input) throw new Error('점수를 낼 수 있는 시험이 아니야')
  const r = await callAI<Omit<AiScore, 'at' | 'sig' | 'max'>>({ task: 'sat_score', input })
  return { ...r, at: Date.now(), sig: answerSig(a), max: input.sections.length * 800 }
}

export interface ShownScore { total: number; max: number; ai: boolean; sections: { section: Section; score: number; low?: number; high?: number }[] }
/** The score to show: the AI judgement when it matches the current answers, else the table estimate. */
export function displayScore(a: Attempt, bankById: Map<string, Question>): ShownScore | null {
  const base = satScore(a, bankById); if (!base) return null
  const ai = a.aiScore
  if (ai && ai.sig === answerSig(a) && ai.sections.length === base.sections.length) return { total: ai.total, max: ai.max, ai: true, sections: ai.sections }
  return { total: base.total ?? 0, max: base.max, ai: false, sections: base.sections }
}
