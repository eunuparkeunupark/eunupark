import { useState } from 'react'
import SideArrows from './SideArrows'
import { answerLabel } from '../lib/grading'
import { fmtClock } from '../lib/attempts'
import { isSlow } from '../lib/analysis'
import type { Attempt, ModuleState, Question } from '../lib/types'

interface Row { m: ModuleState; mi: number; i: number; q?: Question; qid: string; ans: string; ok: boolean; t: number }
const PER = 27

/** Analytics tab: every question of the record — time, topic, my answer, and the correct answer (green = I got it, red = I didn't). Click a row to open it. */
export default function RecordTable({ a, rows, onOpen }: { a: Attempt; rows: Row[]; onOpen: (mi: number, idx: number) => void }) {
  const [page, setPage] = useState(1)
  const list = rows.filter(r => r.q && (!a.ended || r.ans))
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const cur = Math.min(page, pages)
  const items = list.slice((cur - 1) * PER, cur * PER)
  const multi = a.modules.length > 1
  const label = (r: Row) => {
    if (!multi) return `Q${r.i + 1}`
    const n = a.modules.slice(0, r.mi + 1).filter(m => m.section === r.m.section).length
    return `${r.m.section === 'MATH' ? 'M' : 'R'}${n}·Q${r.i + 1}`
  }
  return (
    <div className="card rt-card pg-card">
      <SideArrows page={cur} pages={pages} onPage={setPage} />
      <div className="rt-body">
        {items.map(r => (
          <button key={r.qid} className="rt-row" onClick={() => onOpen(r.mi, r.i)} title="눌러서 이 문제 보기">
            <span className="rt-q">{label(r)}</span>
            <span className={`rt-t ${isSlow(r.q!, r.t) ? 'slow' : ''}`}>{r.t >= 60 ? fmtClock(r.t) : `${r.t}s`}</span>
            <span className="rt-dom">{r.q!.domain}</span>
            <span className="rt-skill">{r.q!.skill}</span>
            <span className="rt-mine">{r.ans || '—'}</span>
            <span className={`rt-ans ${r.ok ? 'ok' : 'bad'}`}>{answerLabel(r.q!)}</span>
          </button>
        ))}
        {Array.from({ length: PER - items.length }, (_, k) => <div key={'b' + k} className="rt-row blank" />)}
      </div>
    </div>
  )
}
