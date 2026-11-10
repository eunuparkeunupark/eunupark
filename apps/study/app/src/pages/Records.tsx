import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import { useApp } from '../lib/app'
import { satScore } from '../lib/satScore'
import { fmtDate } from '../lib/attempts'
import type { Attempt } from '../lib/types'

const PER = 6

export default function Records() {
  const nav = useNavigate()
  const { store, recomputeProgress, bankById } = useApp()
  const [list, setList] = useState<Attempt[] | null>(null)
  const [page, setPage] = useState(1)
  useEffect(() => { store?.listAttempts().then(setList) }, [store])
  if (!list) return <div className="center-screen muted">불러오는 중…</div>
  const remove = async (a: Attempt) => {
    if (!store || !confirm(`Record ${a.no}를 삭제할까? 이 기록에서 푼 문제는 다시 안 푼 문제가 돼.`)) return
    await store.deleteAttempt(a.id); setList(list.filter(x => x.id !== a.id))
    if (a.status === 'done') await recomputeProgress()
  }
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const items = list.slice((page - 1) * PER, page * PER)
  return (
    <div className="records">
      <TopNav section="test" active="records" />
      <div className="rec-list">
        {items.length === 0 && <div className="muted center">아직 기록이 없어. New Test로 시작해봐.</div>}
        {items.map(a => (
          <div key={a.id} className="rec-row-wrap">
          <button className="rec-row" onClick={() => nav(a.status === 'done' ? '/test/records/' + a.id : '/test/run/' + a.id)}>
            <span className="rec-name">Record {a.no}</span>
            <span className="rec-meta">
              <span className="bar">|</span>{a.title}
              <span className="bar">|</span>{a.status === 'done' && a.ended ? <span className="inprog">중단 · 이어서 풀기</span> : a.status === 'done' ? <>{(() => { const sc = satScore(a, bankById); return sc ? <><b className="rec-sat">{sc.total}</b> · </> : null })()}{a.correct} / {a.total}</> : <span className="inprog">진행 중 · 이어하기</span>}
              <span className="bar">|</span>{fmtDate(a.createdAt)}
            </span>
          </button>
          <button className="rec-del" title="삭제" onClick={() => remove(a)}>×</button>
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="rec-pager">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>&lt;</button>
          <span className="bar">|</span><b>{page} / {pages}</b><span className="bar">|</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}>&gt;</button>
        </div>
      )}
    </div>
  )
}
