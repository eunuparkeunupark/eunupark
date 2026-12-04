import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import ReviewRunner from '../components/ReviewRunner'
import { useApp } from '../lib/app'
import { submitted } from '../lib/grading'
import type { Attempt, ModuleState, Question, Section } from '../lib/types'

/**
 * A chosen list of questions (e.g. one mistake pattern from 유형별 피드백) in the 오답노트 screen,
 * with your latest answer to each. ‹ › moves only inside this list. Notes are shared with the records.
 * Query: ids=a,b,c  start=b  title=…  back=/test/coach
 */
export default function ReviewSet() {
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const ids = (sp.get('ids') ?? '').split(',').filter(Boolean)
  return <ReviewSetView ids={ids} start={sp.get('start') ?? ''} title={sp.get('title') ?? '문제 모아보기'} onBack={() => nav(sp.get('back') || '/test/coach')} />
}

/** The same screen as a window over the current page (closes with ←, Esc or a click outside). */
export function ReviewSetModal(p: { ids: string[]; start: string; title: string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement)?.isContentEditable) p.onClose() }
    window.addEventListener('keydown', key)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev }
  }, [p])
  return (
    <div className="review-overlay" onClick={p.onClose}>
      <div className="review-window" onClick={e => e.stopPropagation()}>
        <ReviewSetView ids={p.ids} start={p.start} title={p.title} onBack={p.onClose} />
      </div>
    </div>
  )
}

function ReviewSetView({ ids, start: startId, title, onBack }: { ids: string[]; start: string; title: string; onBack: () => void }) {
  const { store, bankById } = useApp()
  const [list, setList] = useState<Attempt[] | null>(null)
  useEffect(() => { store?.listAttempts().then(setList) }, [store])

  const a = useMemo<Attempt | null>(() => {
    if (!list) return null
    const last = new Map<string, { ans: string; t: number; marked: boolean }>()
    for (const at of [...list].filter(x => x.status === 'done').sort((x, y) => (x.finishedAt ?? x.createdAt) - (y.finishedAt ?? y.createdAt))) {
      for (const m of at.modules) for (const id of m.qids) {
        if (!ids.includes(id) || !submitted(at, m, id)) continue
        last.set(id, { ans: m.answers[id] ?? '', t: m.timeSpent[id] || 0, marked: m.marked.includes(id) })
      }
    }
    const qs = ids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
    const modules: ModuleState[] = (['RW', 'MATH'] as Section[]).map(sec => {
      const qids = qs.filter(q => q.section === sec).map(q => q.id)
      return {
        label: title, section: sec, qids,
        answers: Object.fromEntries(qids.map(id => [id, last.get(id)?.ans ?? ''])),
        timeSpent: Object.fromEntries(qids.map(id => [id, last.get(id)?.t ?? 0])),
        marked: qids.filter(id => last.get(id)?.marked), eliminated: {}, limitSec: null, remainingSec: null, done: true,
      }
    }).filter(m => m.qids.length)
    return {
      id: 'review-' + ids.join('-').slice(0, 60), no: 0, kind: 'retry', title, createdAt: 0, status: 'done', pausable: false, adaptive: false,
      timeLabel: '', minutesPerModule: null, extended: false, modules, current: 0,
    }
  }, [list, bankById, ids.join(','), title]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = useMemo(() => {
    const s = startId
    if (!a || !s) return { mi: 0, idx: 0 }
    for (let mi = 0; mi < a.modules.length; mi++) { const idx = a.modules[mi].qids.indexOf(s); if (idx >= 0) return { mi, idx } }
    return { mi: 0, idx: 0 }
  }, [a, startId])
  const [pos, setPos] = useState<{ mi: number; idx: number } | null>(null)

  if (!a) return <div className="center-screen muted">불러오는 중…</div>
  const n = a.modules.reduce((s, m) => s + m.qids.length, 0)
  return (
    <div className="detail rd-page rd-bare">
      <div className="rd-grid with-tabs no-side">
        {n === 0 ? (
          <div className="card center-screen wrong-empty">
            <p className="muted">문제은행에 이 문제들이 없어.</p>
            <button className="pill" onClick={onBack}>← 돌아가기</button>
          </div>
        ) : (
          <div className="rd-left"><ReviewRunner a={a} initial={pos ?? start} onMove={setPos} onBack={onBack} tabs={<span className="review-set-title">{title} · {n}문제</span>} /></div>
        )}
      </div>
    </div>
  )
}
