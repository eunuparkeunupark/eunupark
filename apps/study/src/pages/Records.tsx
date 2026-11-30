import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import { useApp } from '../lib/app'
import { displayScore } from '../lib/satScore'
import { fmtDate } from '../lib/attempts'
import { dropAnnots } from '../lib/annot'
import type { Attempt } from '../lib/types'

const PER = 8

export default function Records() {
  const nav = useNavigate()
  const { store, recomputeProgress, bankById } = useApp()
  const [list, setList] = useState<Attempt[] | null>(null)
  const [page, setPage] = useState(1)
  useEffect(() => { store?.listAttempts().then(setList) }, [store])
  if (!list) return <div className="center-screen muted">불러오는 중…</div>
  const remove = async (a: Attempt) => {
    if (!store || !confirm(`Record ${a.no}를 삭제할까? 이 기록에서 푼 문제는 다시 안 푼 문제가 돼.`)) return
    await store.deleteAttempt(a.id); dropAnnots(a.id); setList(list.filter(x => x.id !== a.id))
    if (a.status === 'done') await recomputeProgress()
  }
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const items = list.slice((page - 1) * PER, page * PER)
  return (
    <div className="page records">
      <TopNav section="test" active="records" />
      <div className="page-body narrow">
        <div className="page-head"><div><h1>Records</h1><p className="muted">시험 {list.length}개 · 누르면 오답노트와 분석이 열려</p></div><div className="head-btns"><button className="pill" onClick={() => nav('/test/wrong')}>오답 모아보기</button><button className="pill" onClick={() => nav('/test/notes')}>오답노트 모아보기</button></div></div>
        <div className="rec-list">
          {items.length === 0 && <div className="card empty-card muted">아직 기록이 없어. New에서 시험을 시작해봐.</div>}
          {items.map(a => {
            const sc = a.status === 'done' && !a.ended ? displayScore(a, bankById) : null
            return (
              <div key={a.id} className="rec-row-wrap">
                <button className="rec-row" onClick={() => nav(a.status === 'done' ? '/test/records/' + a.id : '/test/run/' + a.id)}>
                  <span className="rec-no">{a.no}</span>
                  <span className="rec-main">
                    <b>{a.title}{a.mode === 'tutor' && <span className="badge">Tutor</span>}</b>
                    <span className="muted">{fmtDate(a.createdAt)} · {a.timeLabel}</span>
                  </span>
                  <span className="rec-score">
                    {a.status !== 'done' ? <span className="badge info">진행 중 · 이어하기</span>
                      : a.ended ? <span className="badge warn">중단 · 이어서 풀기</span>
                      : <>{sc && <b className="rec-sat">{sc.total}</b>}<span className={sc ? 'muted' : 'rec-raw'}>{a.correct} / {a.total}</span></>}
                  </span>
                </button>
                <button className="rec-del" title="삭제" onClick={() => remove(a)}>×</button>
              </div>
            )
          })}
        </div>
        {pages > 1 && <div className="rec-pager"><Pagination page={page} pages={pages} onPage={setPage} /></div>}
      </div>
    </div>
  )
}
