import { isCorrect } from './grading'
import { MODULE_MIN, moduleSize, RW_STRUCTURE, MATH_STRUCTURE, skillRank, sortOfficial, standardMinutes } from './blueprint'
import { makeAttempt, newModule, nextNo } from './attempts'
import type { Attempt, Progress, Question, Section } from './types'
import type { Store } from './store'

/** Official pace in seconds per question (R&W 32 min / 27 q ≈ 71 s, Math 35 min / 22 q ≈ 95 s). */
export const PACE: Record<Section, number> = {
  RW: Math.round((MODULE_MIN.RW * 60) / moduleSize('RW')),
  MATH: Math.round((MODULE_MIN.MATH * 60) / moduleSize('MATH')),
}
/** "Slow": more than 1.5× the official pace. */
export const slowLimit = (s: Section) => Math.round(PACE[s] * 1.5)
export const isSlow = (q: Question, t: number) => t > slowLimit(q.section)

export interface Entry { q: Question; ok: boolean; t: number; at: number; aid: string; ans: string }

/** Every answered question of every finished record, oldest first (ended records: answered ones only). */
export function history(attempts: Attempt[], bankById: Map<string, Question>): Entry[] {
  const out: Entry[] = []
  for (const a of attempts) {
    if (a.status !== 'done') continue
    const at = a.finishedAt ?? a.createdAt
    for (const m of a.modules) for (const id of m.qids) {
      const q = bankById.get(id); if (!q) continue
      const ans = m.answers[id] ?? ''
      if (a.ended && !ans) continue
      out.push({ q, ok: isCorrect(q, ans), t: m.timeSpent[id] || 0, at, aid: a.id, ans })
    }
  }
  return out.sort((x, y) => x.at - y.at)
}

export interface SkillStat { skill: string; domain: string; n: number; c: number; time: number; slow: number }

export function skillStats(entries: Entry[], section: Section): SkillStat[] {
  const struct = section === 'RW' ? RW_STRUCTURE : MATH_STRUCTURE
  const map = new Map<string, SkillStat>()
  for (const d of struct) for (const s of d.skills) map.set(s, { skill: s, domain: d.domain, n: 0, c: 0, time: 0, slow: 0 })
  for (const e of entries) {
    if (e.q.section !== section) continue
    const v = map.get(e.q.skill); if (!v) continue
    v.n++; if (e.ok) v.c++
    v.time += e.t; if (e.ok && isSlow(e.q, e.t)) v.slow++
  }
  return [...map.values()].sort((a, b) => skillRank(a.skill) - skillRank(b.skill))
}

/** Weakest skills: lowest accuracy among skills with at least `minN` answers (more answers breaks ties). */
export function weakest(stats: SkillStat[], k = 3, minN = 3): SkillStat[] {
  return stats.filter(s => s.n >= minN).sort((a, b) => a.c / a.n - b.c / b.n || b.n - a.n).slice(0, k)
}

/** 오답 모음: still wrong (last try wrong) and conquered (wrong before, right on the last try). */
export function wrongBook(progress: Progress, bank: Question[], section: Section) {
  const open: Question[] = [], fixed: Question[] = []
  for (const q of bank) {
    if (q.section !== section) continue
    const p = progress[q.id]
    if (!p || p.wrong === 0) continue
    ;(p.last ? fixed : open).push(q)
  }
  return { open: sortOfficial(open), fixed: sortOfficial(fixed) }
}

/** Right but slow on the latest try (and not wrong since). */
export function slowCorrect(entries: Entry[], progress: Progress, section: Section): { q: Question; t: number }[] {
  const last = new Map<string, Entry>()
  for (const e of entries) if (e.q.section === section) last.set(e.q.id, e)
  return [...last.values()].filter(e => e.ok && isSlow(e.q, e.t) && progress[e.q.id]?.last !== false)
    .sort((a, b) => skillRank(a.q.skill) - skillRank(b.q.skill)).map(e => ({ q: e.q, t: e.t }))
}

/** A practice attempt from a list of questions: one module per section (R&W first), standard time. */
export async function startPractice(store: Store, qs: Question[], title: string, kind: 'retry' | 'custom' = 'retry', ai = false): Promise<Attempt> {
  const all = await store.listAttempts()
  const secs: Section[] = (['RW', 'MATH'] as Section[]).filter(s => qs.some(q => q.section === s))
  const modules = secs.map(s => {
    const list = sortOfficial(qs.filter(q => q.section === s))
    return { ...newModule(secs.length > 1 ? (s === 'RW' ? 'R&W' : 'Math') : kind === 'retry' ? 'Retry' : 'Custom', list.map(q => q.id), standardMinutes(list.length, s) * 60), section: s }
  })
  const mins = modules.map(m => Math.round((m.limitSec ?? 0) / 60))
  const a = makeAttempt({
    no: nextNo(all), kind, title: ai ? `${title} · AI` : title, modules, pausable: true, adaptive: false, ai,
    minutesPerModule: mins[0], timeLabel: `${mins.join('/')} min`, extended: false,
  })
  await store.saveAttempt(a)
  return a
}
