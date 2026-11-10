import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import { useApp } from '../lib/app'
import { fmtDate } from '../lib/attempts'
import { DECK_LABEL, firstCorrect, type VocabSession } from '../lib/words'

const PER = 6

export default function WordsRecords() {
  const nav = useNavigate()
  const { store } = useApp()
  const [list, setList] = useState<VocabSession[] | null>(null)
  const [page, setPage] = useState(1)
  useEffect(() => { store?.listVocab().then(setList) }, [store])
  if (!list) return <div className="center-screen muted">불러오는 중…</div>
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const cur = Math.min(page, pages)
  const remove = async (s: VocabSession) => {
    if (!store || !confirm(`Record ${s.no}를 삭제할까? 이 기록의 정답·오답 표시도 사라져.`)) return
    await store.deleteVocab(s.id); setList(list.filter(x => x.id !== s.id))
  }
  return (
    <div className="records">
      <TopNav section="words" active="records" />
      <div className="rec-list">
        {list.length === 0 && <div className="muted center">아직 기록이 없어. NEW에서 시작해봐.</div>}
        {list.slice((cur - 1) * PER, cur * PER).map(s => {
          const total = s.ended ? Object.keys(s.first).length : s.items.length
          return (
            <div key={s.id} className="rec-row-wrap">
              <button className="rec-row" onClick={() => nav(s.status === 'done' ? '/words/records/' + s.id : '/words/quiz/' + s.id)}>
                <span className="rec-name">Record {s.no}</span>
                <span className="rec-meta">
                  <span className="bar">|</span>{DECK_LABEL[s.deck]} · {s.scope}
                  <span className="bar">|</span>{s.status === 'done' ? <>{firstCorrect(s)} / {total}{s.ended && <span className="ended">중단</span>}</> : <span className="inprog">진행 중 · {Object.keys(s.first).length}/{s.items.length} · 이어하기</span>}
                  <span className="bar">|</span>{fmtDate(s.createdAt)}
                </span>
              </button>
              <button className="rec-del" title="삭제" onClick={() => remove(s)}>×</button>
            </div>
          )
        })}
      </div>
      {pages > 1 && (
        <div className="rec-pager">
          <button disabled={cur <= 1} onClick={() => setPage(cur - 1)}>&lt;</button>
          <span className="bar">|</span><b>{cur} / {pages}</b><span className="bar">|</span>
          <button disabled={cur >= pages} onClick={() => setPage(cur + 1)}>&gt;</button>
        </div>
      )}
    </div>
  )
}
