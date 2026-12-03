import { MODULE_MIN, buildModule, mixFor, MODULE_BP, routeShare, scoreModule, type Level } from './blueprint'
import { isCorrect } from './grading'
import type { Attempt, ModuleState, Progress, Question, Section, TestKind } from './types'

export const KIND_LABEL: Record<TestKind, string> = {
  full: 'Full Test', rw: 'R&W Test', rwhalf: 'R&W Half Test', math: 'Math Test', mathhalf: 'Math Half Test', custom: 'Custom', retry: '오답 다시풀기',
}

export function newModule(label: string, qids: string[], limitSec: number | null, route?: 'hard' | 'easy'): ModuleState {
  return { label, route, qids, answers: {}, marked: [], eliminated: {}, timeSpent: {}, limitSec, remainingSec: limitSec, done: false }
}

export function nextNo(list: Attempt[]) {
  return list.reduce((m, a) => Math.max(m, a.no || 0), 0) + 1
}

export function makeAttempt(p: {
  no: number; kind: TestKind; title?: string; modules: ModuleState[]; pausable: boolean; adaptive: boolean
  minutesPerModule: number | null; timeLabel: string; extended: boolean
  plan?: Section[]; limitBySection?: { RW: number | null; MATH: number | null }; mode?: 'test' | 'tutor'; ai?: boolean; level?: Level
}): Attempt {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    no: p.no, kind: p.kind, title: p.title ?? KIND_LABEL[p.kind], createdAt: Date.now(), status: 'active',
    pausable: p.pausable, adaptive: p.adaptive, timeLabel: p.timeLabel, minutesPerModule: p.minutesPerModule,
    extended: p.extended, modules: p.modules, current: 0, plan: p.plan, limitBySection: p.limitBySection, mode: p.mode ?? 'test',
    ...(p.ai ? { ai: true } : {}),
    ...(p.level && p.level !== 'normal' ? { level: p.level } : {}),
  }
}

/** Build module `a.current + 1` once the current one is submitted (adaptive inside a section, fresh at a new section). */
export function buildNextModule(a: Attempt, bank: Question[], bankById: Map<string, Question>, prog: Progress): ModuleState {
  const plan = a.plan ?? ['RW', 'RW']
  const i = a.current
  const section = plan[i + 1]
  const prev = a.modules[i]
  const sameSection = plan[i] === section
  const used = new Set(a.modules.flatMap(m => m.qids))
  const pool = bank.filter(q => q.section === section)
  const limitSec = a.limitBySection ? a.limitBySection[section] : prev.limitSec
  if (sameSection) {
    const qs = prev.qids.map(id => bankById.get(id)!).filter(Boolean)
    const need = Math.round(routeShare(a.level) * qs.length)  // normal ≈ 17 of 27 (R&W), 14 of 22 (Math)
    const hard = scoreModule(qs, prev.answers) >= need
    const { questions } = buildModule(pool, MODULE_BP[section], mixFor(a.level, hard ? 'm2hard' : 'm2easy'), prog, used)
    return { ...newModule('Module 2', questions.map(q => q.id), limitSec, hard ? 'hard' : 'easy'), section }
  }
  const { questions } = buildModule(pool, MODULE_BP[section], mixFor(a.level, 'm1'), prog, used)
  return { ...newModule('Module 1', questions.map(q => q.id), limitSec), section }
}

export function scoreAttempt(a: Attempt, bankById: Map<string, Question>) {
  let correct = 0, total = 0
  for (const m of a.modules) for (const id of m.qids) {
    const q = bankById.get(id); total++
    if (q && isCorrect(q, m.answers[id])) correct++
  }
  return { correct, total }
}

export const fmtDate = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`
}

export const fmtClock = (s: number) => {
  s = Math.max(0, Math.floor(s))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`
}

/** Reopen an ended (중단) attempt where it stopped. */
export function resumeAttempt(a: Attempt): Attempt {
  const last = a.modules.length - 1
  return {
    ...a, status: 'active', ended: undefined, finishedAt: undefined, correct: undefined, total: undefined,
    current: last, modules: a.modules.map((m, i) => (i === last ? { ...m, done: false } : m)), savedAt: Date.now(),
  }
}

/** Switch a running test between Test (timed) and Tutor (no limit, answers after each question). */
export function switchMode(a: Attempt, mode: 'test' | 'tutor'): Attempt {
  if ((a.mode ?? 'test') === mode) return a
  if (mode === 'tutor') {
    const modules = a.modules.map((m, i) => (i === a.current && !m.done ? { ...m, limitBackup: m.limitSec, limitSec: null, remainingSec: null } : m))
    return { ...a, mode, modules, limitBySection: a.limitBySection ? { RW: null, MATH: null } : undefined, timeLabel: 'Tutor' }
  }
  const std = (s: Section) => MODULE_MIN[s] * 60
  const modules = a.modules.map((m, i) => {
    if (i !== a.current || m.done) return m
    const sec: Section = m.section ?? 'RW'
    const limit = m.limitBackup ?? std(sec)
    const used = Object.values(m.timeSpent).reduce((x, y) => x + y, 0)
    return { ...m, limitSec: limit, remainingSec: Math.max(60, limit - used) }
  })
  return { ...a, mode, modules, limitBySection: a.limitBySection ? { RW: std('RW'), MATH: std('MATH') } : undefined, timeLabel: `${Math.round(std(a.modules[a.current]?.section ?? 'RW') / 60)} min` }
}
