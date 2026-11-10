import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import TopNav from '../components/TopNav'
import ReviewRunner from '../components/ReviewRunner'
import { satScore } from '../lib/satScore'
import { useApp } from '../lib/app'
import { isCorrect } from '../lib/grading'
import { fmtClock, fmtDate, makeAttempt, newModule, nextNo } from '../lib/attempts'
import { MATH_STRUCTURE, RW_STRUCTURE, sortOfficial, standardMinutes } from '../lib/blueprint'
import type { Attempt } from '../lib/types'

export default function RecordDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { store, bankById, recomputeProgress } = useApp()
  const [a, setA] = useState<Attempt | null>(null)
  useEffect(() => { if (store && id) store.getAttempt(id).then(x => (x ? setA(x) : nav('/test/records'))) }, [store, id, nav])
  if (!a) return <div className="center-screen muted">불러오는 중…</div>
  const sat = satScore(a, bankById)

  const rows = a.modules.flatMap(m => m.qids.map((qid, i) => {
    const q = bankById.get(qid)
    const ans = m.answers[qid] ?? ''
    return { m, i, q, qid, ans, ok: !!q && isCorrect(q, ans), t: m.timeSpent[qid] || 0 }
  }))
  const wrong = rows.filter(r => !r.ok && r.q && (!a.ended || r.ans))

  // per-domain/skill breakdown
  const bySkill = new Map<string, { c: number; n: number }>()
  rows.forEach(r => { if (!r.q) return; const k = r.q.skill; const v = bySkill.get(k) ?? { c: 0, n: 0 }; v.n++; if (r.ok) v.c++; bySkill.set(k, v) })
  const totalTime = rows.reduce((s, r) => s + r.t, 0)

  async function retryWrong() {
    if (!store || wrong.length === 0) return
    const qs = sortOfficial(wrong.map(r => r.q!))
    const all = await store.listAttempts()
    const min = standardMinutes(qs.length, qs[0].section)
    const x = makeAttempt({
      no: nextNo(all), kind: 'retry', title: `Record ${a!.no} 오답`, modules: [{ ...newModule('Retry', qs.map(q => q.id), min * 60), section: qs[0].section }],
      pausable: true, adaptive: false, minutesPerModule: min, timeLabel: `${min} min`, extended: false,
    })
    await store.saveAttempt(x); nav('/test/run/' + x.id)
  }
  async function remove() {
    if (!store || !confirm(`Record ${a!.no}를 삭제할까? 이 기록에서 푼 문제는 다시 안 푼 문제가 돼.`)) return
    await store.deleteAttempt(a!.id); await recomputeProgress(); nav('/test/records')
  }

  return (
    <div className="detail">
      <TopNav section="test" active="records" />
      <div className="detail-wrap">
        <div className="card det-head">
          <div>
            <div className="det-title">Record {a.no} <span className="muted">· {a.title} · {fmtDate(a.createdAt)}</span>{a.ended && <span className="ended">중단 · {rows.filter(r => r.ans).length}문제 풀이</span>}</div>
            <div className="det-sub">{a.timeLabel} · {a.pausable ? 'Stop able' : 'Stop Disable'} · 총 {fmtClock(totalTime)}</div>
          </div>
          {sat ? (
            <div className="det-sat">
              <div className="det-score">{sat.total} <span>/ {sat.max}</span></div>
              <div className="sat-parts">
                {sat.sections.map(x => <span key={x.section}>{x.section === 'RW' ? 'R&W' : 'Math'} <b>{x.score}</b> <em>({x.correct}/{x.total})</em></span>)}
                <span className="muted">예상 점수 · 원점수 {a.correct}/{a.total}</span>
              </div>
            </div>
          ) : <div className="det-score">{a.correct} <span>/ {a.total}</span></div>}
        </div>

        <div className="det-mods">
          {a.modules.map(m => {
            const c = m.qids.filter(qid => { const qq = bankById.get(qid); return !!qq && isCorrect(qq, m.answers[qid]) }).length
            return (
              <div key={m.label} className="card det-mod">
                <div className="dm-label">{m.label}{m.route && <span className={`route ${m.route}`}>{m.route === 'hard' ? 'Harder' : 'Easier'}</span>}</div>
                <div className="dm-score">{c} / {m.qids.length}</div>
              </div>
            )
          })}
        </div>

        <div className="card">
          <table className="skill-table">
            <thead><tr><th>Domain</th><th>Skill</th><th>정답</th><th /></tr></thead>
            <tbody>
              {[...RW_STRUCTURE, ...MATH_STRUCTURE].flatMap(d => d.skills.filter(s => bySkill.has(s)).map((s, i, arr) => {
                const v = bySkill.get(s)!
                return (
                  <tr key={s}>
                    {i === 0 && <td rowSpan={arr.length} className="bp-dom">{d.domain}</td>}
                    <td>{s}</td>
                    <td className="num">{v.c} / {v.n}</td>
                    <td className="barcell"><div className="pbar"><i style={{ width: `${(v.c / v.n) * 100}%` }} /></div></td>
                  </tr>
                )
              }))}
            </tbody>
          </table>
        </div>

        <div className="det-actions">
          <div className="muted small">오답노트 · 빨강은 내가 고른 오답, 초록은 정답이야. 누르면 전체화면, 💡 해설 버튼으로 해설을 볼 수 있어.</div>
          <div>
            <button className="pill" disabled={wrong.length === 0} onClick={retryWrong}>오답 {wrong.length}문제 다시 풀기</button>
            <button className="pill ghost" onClick={remove}>기록 삭제</button>
          </div>
        </div>
        <ReviewRunner a={a} />
      </div>
    </div>
  )
}
