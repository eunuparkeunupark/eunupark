import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ReviewRunner from '../components/ReviewRunner'
import { useApp } from '../lib/app'
import { isCorrect, submitted } from '../lib/grading'
import { sortOfficial } from '../lib/blueprint'
import type { Attempt, ModuleState, Question, Section } from '../lib/types'

type Mode = 'latest' | 'ever'

/**
 * 오답 모아보기: every question you got wrong, across all records, in one 오답노트 screen.
 * "최근에 틀린 것" = your latest answer to it is wrong; "한 번이라도 틀린 것" = wrong in any record.
 * Notes (Why & Solution, T & R) are shared with the records; highlights here are kept for this view.
 */
export default function WrongAll() {
  const nav = useNavigate()
  const { store, bankById } = useApp()
  const [list, setList] = useState<Attempt[] | null>(null)
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem('ws-wrong-mode') as Mode) || 'latest')
  const [pos, setPos] = useState({ mi: 0, idx: 0 })
  useEffect(() => { store?.listAttempts().then(setList) }, [store])

  const a = useMemo<Attempt | null>(() => {
    if (!list) return null
    // walk records oldest → newest; remember each question's latest answer and whether it was ever wrong
    const last = new Map<string, { ans: string; t: number; marked: boolean }>()
    const ever = new Map<string, { ans: string; t: number; marked: boolean }>()
    for (const at of [...list].filter(x => x.status === 'done').sort((x, y) => (x.finishedAt ?? x.createdAt) - (y.finishedAt ?? y.createdAt))) {
      for (const m of at.modules) for (const id of m.qids) {
        const ans = m.answers[id]
        if (!submitted(at, m, id)) continue
        const q = bankById.get(id); if (!q) continue
        const v = { ans, t: m.timeSpent[id] || 0, marked: m.marked.includes(id) }
        last.set(id, v)
        if (!isCorrect(q, ans)) ever.set(id, v)
      }
    }
    const pick = new Map<string, { ans: string; t: number; marked: boolean }>()
    if (mode === 'ever') ever.forEach((v, id) => pick.set(id, v))
    else last.forEach((v, id) => { if (!isCorrect(bankById.get(id)!, v.ans)) pick.set(id, v) })
    const qs = [...pick.keys()].map(id => bankById.get(id)).filter((q): q is Question => !!q)
    const modules: ModuleState[] = (['RW', 'MATH'] as Section[]).map(sec => {
      const ids = sortOfficial(qs.filter(q => q.section === sec)).map(q => q.id)
      return {
        label: sec === 'RW' ? 'R&W 오답' : 'Math 오답', section: sec, qids: ids,
        answers: Object.fromEntries(ids.map(id => [id, pick.get(id)!.ans])),
        timeSpent: Object.fromEntries(ids.map(id => [id, pick.get(id)!.t])),
        marked: ids.filter(id => pick.get(id)!.marked), eliminated: {}, limitSec: null, remainingSec: null, done: true,
      }
    }).filter(m => m.qids.length)
    return {
      id: 'wrong-all', no: 0, kind: 'retry', title: '오답 모아보기', createdAt: 0, status: 'done', pausable: false, adaptive: false,
      timeLabel: '', minutesPerModule: null, extended: false, modules, current: 0,
    }
  }, [list, bankById, mode])

  const setM = (m: Mode) => { setMode(m); setPos({ mi: 0, idx: 0 }); try { localStorage.setItem('ws-wrong-mode', m) } catch { /* ignore */ } }
  const n = a ? a.modules.reduce((s, m) => s + m.qids.length, 0) : 0
  const tabs = (
    <div className="seg w-slide">
      <button className={mode === 'latest' ? 'on' : ''} onClick={() => setM('latest')}>최근에 틀린 것</button>
      <button className={mode === 'ever' ? 'on' : ''} onClick={() => setM('ever')}>한 번이라도 틀린 것</button>
    </div>
  )

  if (!a) return <div className="center-screen muted">불러오는 중…</div>
  return (
    <div className="detail rd-page rd-bare">
      <div className="rd-grid with-tabs no-side">
        {n === 0 ? (
          <div className="card center-screen wrong-empty">
            <p className="muted">{mode === 'latest' ? '지금 틀린 상태인 문제가 없어.' : '틀린 문제가 아직 없어.'}</p>
            {tabs}
            <button className="pill" onClick={() => nav('/test/records')}>← Records</button>
          </div>
        ) : (
          <div className="rd-left"><ReviewRunner key={mode} a={a} initial={pos} onMove={setPos} onBack={() => nav('/test/records')} tabs={tabs} /></div>
        )}
      </div>
    </div>
  )
}
