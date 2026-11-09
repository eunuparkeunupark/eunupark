import { ADAPTIVE_THRESHOLD, buildModule, MIX_M2_EASY, MIX_M2_HARD, RW_MODULE, scoreModule } from './blueprint'
import type { Attempt, ModuleState, Progress, Question, TestKind } from './types'

export const KIND_LABEL: Record<TestKind, string> = {
  full: 'Full Test', rw: 'R&W Test', rwhalf: 'R&W Half Test', custom: 'Custom', retry: '오답 다시풀기',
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
}): Attempt {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    no: p.no, kind: p.kind, title: p.title ?? KIND_LABEL[p.kind], createdAt: Date.now(), status: 'active',
    pausable: p.pausable, adaptive: p.adaptive, timeLabel: p.timeLabel, minutesPerModule: p.minutesPerModule,
    extended: p.extended, modules: p.modules, current: 0,
  }
}

/** After module 1 of an adaptive test, assemble module 2 from the bank. */
export function buildAdaptiveModule2(a: Attempt, bank: Question[], bankById: Map<string, Question>, prog: Progress): ModuleState {
  const m1 = a.modules[0]
  const qs = m1.qids.map(id => bankById.get(id)!).filter(Boolean)
  const correct = scoreModule(qs, m1.answers)
  const hard = correct >= Math.round((ADAPTIVE_THRESHOLD * qs.length) / 27)
  const used = new Set(a.modules.flatMap(m => m.qids))
  const rw = bank.filter(q => q.section === 'RW')
  const { questions } = buildModule(rw, RW_MODULE, hard ? MIX_M2_HARD : MIX_M2_EASY, prog, used)
  return newModule('Module 2', questions.map(q => q.id), m1.limitSec, hard ? 'hard' : 'easy')
}

export function scoreAttempt(a: Attempt, bankById: Map<string, Question>) {
  let correct = 0, total = 0
  for (const m of a.modules) for (const id of m.qids) {
    const q = bankById.get(id); total++
    if (q && m.answers[id] === q.answer) correct++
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
