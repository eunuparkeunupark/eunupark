import type { Difficulty, Progress, Question } from './types'
import { isCorrect } from './grading'

// Official SAT R&W domain → skill order (as they appear inside a module)
export const RW_STRUCTURE: { domain: string; skills: string[] }[] = [
  { domain: 'Craft and Structure', skills: ['Words in Context', 'Text Structure and Purpose', 'Cross-Text Connections'] },
  { domain: 'Information and Ideas', skills: ['Central Ideas and Details', 'Command of Evidence', 'Inferences'] },
  { domain: 'Standard English Conventions', skills: ['Boundaries', 'Form, Structure, and Sense'] },
  { domain: 'Expression of Ideas', skills: ['Transitions', 'Rhetorical Synthesis'] },
]

export const MATH_STRUCTURE: { domain: string; skills: string[] }[] = [
  { domain: 'Algebra', skills: ['Linear equations in one variable', 'Linear functions', 'Linear equations in two variables', 'Systems of two linear equations in two variables', 'Linear inequalities in one or two variables'] },
  { domain: 'Advanced Math', skills: ['Nonlinear functions', 'Nonlinear equations in one variable and systems of equations in two variables', 'Equivalent expressions'] },
  { domain: 'Problem-Solving and Data Analysis', skills: ['Ratios, rates, proportional relationships, and units', 'Percentages', 'One-variable data: Distributions and measures of center and spread', 'Two-variable data: Models and scatterplots', 'Probability and conditional probability', 'Inference from sample statistics and margin of error', 'Evaluating statistical claims: Observational studies and experiments'] },
  { domain: 'Geometry and Trigonometry', skills: ['Area and volume', 'Lines, angles, and triangles', 'Right triangles and trigonometry', 'Circles'] },
]

// Questions per skill in one 27-question R&W module (C&S 7 · I&I 7 · SEC 7 · EoI 6)
export const RW_MODULE: Record<string, number> = {
  'Words in Context': 4,
  'Text Structure and Purpose': 2,
  'Cross-Text Connections': 1,
  'Central Ideas and Details': 2,
  'Command of Evidence': 3,
  'Inferences': 2,
  'Boundaries': 3,
  'Form, Structure, and Sense': 4,
  'Transitions': 3,
  'Rhetorical Synthesis': 3,
}

// Questions per skill in one 22-question Math module (Algebra 6 · Advanced Math 7 · Problem-Solving & Data Analysis 5 · Geometry & Trig 4)
export const MATH_MODULE: Record<string, number> = {
  'Linear equations in one variable': 1,
  'Linear functions': 1,
  'Linear equations in two variables': 2,
  'Systems of two linear equations in two variables': 1,
  'Linear inequalities in one or two variables': 1,
  'Nonlinear functions': 2,
  'Nonlinear equations in one variable and systems of equations in two variables': 3,
  'Equivalent expressions': 2,
  'Ratios, rates, proportional relationships, and units': 1,
  'Percentages': 1,
  'One-variable data: Distributions and measures of center and spread': 1,
  'Two-variable data: Models and scatterplots': 1,
  'Probability and conditional probability': 1,
  'Area and volume': 1,
  'Lines, angles, and triangles': 1,
  'Right triangles and trigonometry': 1,
  'Circles': 1,
}
export const RW_MODULE_MINUTES = 32
export const MATH_MODULE_MINUTES = 35
export const ADAPTIVE_THRESHOLD = 17 // module-1 correct answers (of 27) needed for the harder module 2
export const MODULE_BP = { RW: RW_MODULE, MATH: MATH_MODULE } as const
export const MODULE_MIN = { RW: RW_MODULE_MINUTES, MATH: MATH_MODULE_MINUTES } as const
export const moduleSize = (s: 'RW' | 'MATH') => Object.values(MODULE_BP[s]).reduce((a, b) => a + b, 0)

export type Mix = [number, number, number] // Easy, Medium, Hard
export const MIX_M1: Mix = [0.33, 0.34, 0.33]
export const MIX_M2_HARD: Mix = [0.1, 0.35, 0.55]
export const MIX_M2_EASY: Mix = [0.45, 0.45, 0.1]

/** Test difficulty, separate from the adaptive Module 1 / Module 2 routing. */
export type Level = 'easy' | 'normal' | 'hard'
export const LEVEL_LABEL: Record<Level, string> = { easy: '쉬움', normal: '보통', hard: '어려움' }
const MIXES: Record<Level, { m1: Mix; m2hard: Mix; m2easy: Mix; route: number }> = {
  easy: { m1: [0.5, 0.35, 0.15], m2hard: [0.25, 0.45, 0.3], m2easy: [0.6, 0.35, 0.05], route: 0.7 },
  normal: { m1: MIX_M1, m2hard: MIX_M2_HARD, m2easy: MIX_M2_EASY, route: 0.63 },
  hard: { m1: [0.15, 0.35, 0.5], m2hard: [0, 0.25, 0.75], m2easy: [0.25, 0.5, 0.25], route: 0.55 },
}
/** Difficulty mix for a module; `route` = share of Module 1 needed for the harder Module 2. */
export const mixFor = (level: Level | undefined, stage: 'm1' | 'm2hard' | 'm2easy'): Mix => MIXES[level ?? 'normal'][stage]
export const routeShare = (level: Level | undefined) => MIXES[level ?? 'normal'].route

const DIFFS: Difficulty[] = ['Easy', 'Medium', 'Hard']
export const diffRank = (d: string) => Math.max(0, DIFFS.indexOf(d as Difficulty))

const skillOrder = (() => {
  const m = new Map<string, number>()
  let i = 0
  for (const s of [...RW_STRUCTURE, ...MATH_STRUCTURE]) for (const k of s.skills) m.set(k, i++)
  return m
})()
export const skillRank = (s: string) => skillOrder.get(s) ?? 999

export const sortOfficial = (qs: Question[]) =>
  [...qs].sort((a, b) => skillRank(a.skill) - skillRank(b.skill) || diffRank(a.difficulty) - diffRank(b.difficulty))

function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

// Prefer unseen → previously wrong → previously right
function freshness(q: Question, prog: Progress) {
  const p = prog[q.id]
  if (!p) return 0
  return p.last ? 2 : 1
}

function pickFrom(pool: Question[], n: number, prog: Progress, used: Set<string>): Question[] {
  const avail = shuffle(pool.filter(q => !used.has(q.id))).sort((a, b) => freshness(a, prog) - freshness(b, prog))
  const out = avail.slice(0, n)
  out.forEach(q => used.add(q.id))
  return out
}

/** Split n slots across E/M/H with cumulative rounding so the module totals follow the mix. */
function allocate(counts: [string, number][], mix: Mix): Map<string, number[]> {
  const total = counts.reduce((s, [, n]) => s + n, 0)
  const targets = mix.map(p => Math.round(p * total))
  // fix rounding to total
  while (targets.reduce((a, b) => a + b, 0) > total) targets[targets.indexOf(Math.max(...targets))]--
  while (targets.reduce((a, b) => a + b, 0) < total) targets[1]++
  // deal difficulties round-robin by need so every skill gets a spread
  const res = new Map<string, number[]>()
  const left = [...targets]
  const order = [...counts].sort((a, b) => b[1] - a[1])
  for (const [skill, n] of order) {
    const arr = [0, 0, 0]
    for (let k = 0; k < n; k++) {
      // choose the difficulty with the largest remaining share relative to target
      let best = -1, bestScore = -Infinity
      for (let d = 0; d < 3; d++) {
        if (left[d] <= 0) continue
        const score = left[d] / Math.max(1, targets[d]) - arr[d] * 0.5
        if (score > bestScore) { bestScore = score; best = d }
      }
      if (best < 0) best = 1
      arr[best]++; left[best]--
    }
    res.set(skill, arr)
  }
  return res
}

export interface BuildResult { questions: Question[]; shortfall: number }

/** Build one module following a per-skill blueprint and a difficulty mix. */
export function buildModule(bank: Question[], blueprint: Record<string, number>, mix: Mix, prog: Progress, used: Set<string>): BuildResult {
  const counts = Object.entries(blueprint).filter(([, n]) => n > 0)
  const alloc = allocate(counts, mix)
  const picked: Question[] = []
  let shortfall = 0
  for (const [skill, n] of counts) {
    const pool = bank.filter(q => q.skill === skill)
    const want = alloc.get(skill)!
    const got: Question[] = []
    want.forEach((k, d) => got.push(...pickFrom(pool.filter(q => q.difficulty === DIFFS[d]), k, prog, used)))
    // fallback: same skill, nearest difficulty
    if (got.length < n) got.push(...pickFrom(pool, n - got.length, prog, used))
    // fallback: same domain
    if (got.length < n) {
      const dom = bank.find(q => q.skill === skill)?.domain ?? [...RW_STRUCTURE, ...MATH_STRUCTURE].find(s => s.skills.includes(skill))?.domain
      got.push(...pickFrom(bank.filter(q => q.domain === dom), n - got.length, prog, used))
    }
    shortfall += n - got.length
    picked.push(...got)
  }
  return { questions: sortOfficial(picked), shortfall }
}

export interface CustomRow { domain: string; skill: string; count: number }

export function buildCustom(bank: Question[], rows: CustomRow[], diffs: Difficulty[], prog: Progress, statusFilter: (q: Question) => boolean): BuildResult {
  const used = new Set<string>()
  const picked: Question[] = []
  let shortfall = 0
  for (const r of rows) {
    const pool = bank.filter(q => q.domain === r.domain && (r.skill === '*' || q.skill === r.skill) && (diffs.length === 0 || diffs.includes(q.difficulty)) && statusFilter(q))
    const got = pickFrom(pool, r.count, prog, used)
    shortfall += r.count - got.length
    picked.push(...got)
  }
  return { questions: sortOfficial(picked), shortfall }
}

export function scoreModule(qs: Question[], answers: Record<string, string>) {
  return qs.filter(q => isCorrect(q, answers[q.id])).length
}

/** Default minutes for n questions at the official pace (R&W 32 min / 27 q, Math 35 min / 22 q). */
export const standardMinutes = (n: number, section: 'RW' | 'MATH' = 'RW') => Math.max(1, Math.round((n * MODULE_MIN[section]) / moduleSize(section)))
