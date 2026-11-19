import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import { useApp } from '../lib/app'
import type { Attempt, Notes } from '../lib/types'
import { NOTE_FIELDS, noteVal } from '../lib/noteFields'

const PER = 10
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const plain = (h: string) => h.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/​/g, '').trim()

/** 오답노트 모아보기: every question with something written in WHY / T / R, newest note first. */
export default function NotesAll() {
  const nav = useNavigate()
  const { store, bankById } = useApp()
  const [notes, setNotes] = useState<Notes | null>(null)
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [page, setPage] = useState(1)
  useEffect(() => { if (store) { store.getNotes().then(setNotes); store.listAttempts().then(setAttempts) } }, [store])

  const items = useMemo(() => {
    if (!notes) return []
    return Object.entries(notes)
      .filter(([, n]) => NOTE_FIELDS.some(([k]) => plain(noteVal(n, k))))
      .map(([qid, n]) => ({ qid, n, q: bankById.get(qid), at: attempts.find(a => a.status === 'done' && !a.ended && a.modules.some(m => m.qids.includes(qid))) ?? attempts.find(a => a.modules.some(m => m.qids.includes(qid))) }))
      .sort((x, y) => (y.n.at || 0) - (x.n.at || 0))
  }, [notes, bankById, attempts])

  if (!notes) return <div className="center-screen muted">불러오는 중…</div>
  const pages = Math.max(1, Math.ceil(items.length / PER))
  const show = items.slice((page - 1) * PER, page * PER)
  return (
    <div className="page records notes-all">
      <TopNav section="test" active="records" />
      <div className="page-body narrow">
        <div className="page-head"><div><h1>오답노트 모아보기</h1><p className="muted">메모를 한 글자라도 쓴 문제 {items.length}개</p></div><button className="pill" onClick={() => nav('/test/records')}>← Records</button></div>
        {show.length === 0 && <div className="card empty-card muted">아직 메모를 쓴 문제가 없어.</div>}
        {show.map(({ qid, n, q, at }) => (
          <div key={qid} className="card na-card">
            <div className="na-head">
              <b>{qid}</b>{q && <span>{q.domain} · {q.skill} · {q.difficulty}</span>}
              <span className="spacer" />
              {at && <button className="pill sm" onClick={() => nav(`/test/records/${at.id}?q=${qid}`)}>문제 열기 · Record {at.no}</button>}
            </div>
            {q && <div className="na-q">{(q.prompt && q.passage.every(p => p.type !== 'p') ? q.prompt : q.passage.filter(p => p.type === 'p').map(p => plain((p as { html: string }).html)).join(' ')).slice(0, 220)}…</div>}
            <div className="na-notes">
              {NOTE_FIELDS.filter(([k]) => plain(noteVal(n, k))).map(([k, label]) => (
                <div key={k} className="na-note"><span className="note-label">{label}</span><div dangerouslySetInnerHTML={{ __html: n.h ? noteVal(n, k) : esc(noteVal(n, k)) }} /></div>
              ))}
            </div>
          </div>
        ))}
        {pages > 1 && <div className="rec-pager"><Pagination page={page} pages={pages} onPage={setPage} /></div>}
      </div>
    </div>
  )
}
