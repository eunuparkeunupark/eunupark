import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useApp } from '../lib/app'
import { fmtDate } from '../lib/attempts'
import type { Attempt } from '../lib/types'

const PER = 6

export default function Records() {
  const nav = useNavigate()
  const { store } = useApp()
  const [list, setList] = useState<Attempt[] | null>(null)
  const [page, setPage] = useState(1)
  useEffect(() => { store?.listAttempts().then(setList) }, [store])
  if (!list) return <div className="center-screen muted">불러오는 중…</div>
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const items = list.slice((page - 1) * PER, page * PER)
  return (
    <div className="records">
      <div className="topbar"><Logo size="sm" onClick={() => nav('/')} /></div>
      <div className="rec-list">
        {items.length === 0 && <div className="muted center">아직 기록이 없어. New Test로 시작해봐.</div>}
        {items.map(a => (
          <button key={a.id} className="rec-row" onClick={() => nav(a.status === 'done' ? '/records/' + a.id : '/test/' + a.id)}>
            <span className="rec-name">Record {a.no}</span>
            <span className="rec-meta">
              <span className="bar">|</span>{a.title}
              <span className="bar">|</span>{a.status === 'done' ? <>{a.correct} / {a.total}{a.ended && <span className="ended">중단</span>}</> : <span className="inprog">진행 중 · 이어하기</span>}
              <span className="bar">|</span>{fmtDate(a.createdAt)}
            </span>
          </button>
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
