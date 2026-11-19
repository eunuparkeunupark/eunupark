import { useEffect, useState } from 'react'

/**
 * Study plan: N rounds of "study X min, break Y min" (no break after the last round).
 * Everything is derived from `startAt`, so it stays right when the tab is in the background.
 * Stored in localStorage (this browser) and shared with every page through a small event bus.
 */
export interface Plan { studyMin: number; breakMin: number; rounds: number; startAt: number; leaves: number; leftSec: number; fs: boolean; skippedBreakSec?: number }
export type Phase = { kind: 'study' | 'break' | 'done'; round: number; rounds: number; remainSec: number; totalSec: number; elapsedSec: number }

const KEY = 'ws-plan'
const EVT = 'ws-plan-change'
export const loadPlan = (): Plan | null => { try { const v = localStorage.getItem(KEY); return v ? (JSON.parse(v) as Plan) : null } catch { return null } }
export function savePlan(p: Plan | null) {
  try { if (p) localStorage.setItem(KEY, JSON.stringify(p)); else localStorage.removeItem(KEY) } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT))
}

export function phaseAt(p: Plan, now = Date.now()): Phase {
  const S = p.studyMin * 60, B = p.breakMin * 60
  const skipped = p.skippedBreakSec ?? 0
  const el = Math.max(0, Math.floor((now - p.startAt) / 1000) + skipped)
  const total = p.rounds * S + (p.rounds - 1) * B
  if (el >= total) return { kind: 'done', round: p.rounds, rounds: p.rounds, remainSec: 0, totalSec: total, elapsedSec: total }
  const cyc = S + B
  const r = Math.floor(el / cyc), within = el - r * cyc
  if (within < S) return { kind: 'study', round: r + 1, rounds: p.rounds, remainSec: S - within, totalSec: total, elapsedSec: el }
  return { kind: 'break', round: r + 1, rounds: p.rounds, remainSec: cyc - within, totalSec: total, elapsedSec: el }
}

export function usePlan(): { plan: Plan | null; phase: Phase | null; now: number } {
  const [plan, setPlan] = useState<Plan | null>(loadPlan)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const f = () => setPlan(loadPlan())
    window.addEventListener(EVT, f); window.addEventListener('storage', f)
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { window.removeEventListener(EVT, f); window.removeEventListener('storage', f); clearInterval(t) }
  }, [])
  return { plan, phase: plan ? phaseAt(plan, now) : null, now }
}

export const fmtMMSS = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Short beep (phase change). */
export function beep(times = 2) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctx()
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = 880; g.gain.value = 0.08
      o.connect(g); g.connect(ctx.destination)
      o.start(ctx.currentTime + i * 0.35); o.stop(ctx.currentTime + i * 0.35 + 0.2)
    }
  } catch { /* no audio */ }
}
