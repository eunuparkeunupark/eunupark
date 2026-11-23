import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import { useApp } from '../lib/app'
import { fmtDate } from '../lib/attempts'
import { DECK_LABEL, firstCorrect, loadWordData, refreshSession, type VocabSession } from '../lib/words'

const PER = 8

export default function WordsRecords() {
  const nav = useNavigate()
  const { store, words, wordEdits } = useApp()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [list, setList] = useState<VocabSession[] | null>(null)
  const [page, setPage] = useState(1)
  useEffect(() => { store?.listVocab().then(setList) }, [store])
  if (!list) return <div className="center-screen muted">불러오는 중…</div>
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const cur = Math.min(page, pages)
  const update = async () => {
    if (!store || busy) return
    setBusy(true); setMsg('')
    try {
      const data = await loadWordData()
      let ch = 0, rm = 0, n = 0
      const next: VocabSession[] = []
      for (const s of list) {
        const r = refreshSession(s, data, wordEdits, words)
        if (r.changed || r.removed) { await store.saveVocab(r.s); n++ }
        ch += r.changed; rm += r.removed; next.push(r.s)
      }
      setList(next)
      setMsg(n ? `${n}개 기록을 업데이트했어: ${ch}개 단어 수정, ${rm}개 삭제된 단어 제거` : '바뀐 단어가 없어서 그대로야')
    } catch (e) { setMsg('업데이트 실패: ' + (e as Error).message) }
    finally { setBusy(false) }
  }
  const remove = async (s: VocabSession) => {
    if (!store || !confirm(`Record ${s.no}를 삭제할까? 이 기록의 정답·오답 표시도 사라져.`)) return
    await store.deleteVocab(s.id); setList(list.filter(x => x.id !== s.id))
  }
  return (
    <div className="page records">
      <TopNav section="words" active="records" />
      <div className="page-body narrow">
        <div className="page-head"><div><h1>Records</h1><p className="muted">단어 시험 {list.length}개</p></div>
          <button className="btn sm" disabled={busy || list.length === 0} title="단어장에서 고치거나 지운 단어를 기록에도 반영" onClick={update}>{busy ? '업데이트 중…' : '단어 업데이트'}</button></div>
        {msg && <div className="muted small" style={{ marginBottom: 8 }}>{msg}</div>}
        <div className="rec-list">
          {list.length === 0 && <div className="card empty-card muted">아직 기록이 없어. New에서 시작해봐.</div>}
          {list.slice((cur - 1) * PER, cur * PER).map(s => {
            const total = s.ended ? Object.keys(s.first).length : s.items.length
            return (
              <div key={s.id} className="rec-row-wrap">
                <button className="rec-row" onClick={() => nav(s.status === 'done' ? '/words/records/' + s.id : '/words/quiz/' + s.id)}>
                  <span className="rec-no">{s.no}</span>
                  <span className="rec-main"><b>{DECK_LABEL[s.deck]}</b><span className="muted">{fmtDate(s.createdAt)} · {s.scope}</span></span>
                  <span className="rec-score">
                    {s.status === 'done'
                      ? <>{s.ended && <span className="badge warn">중단</span>}<span className="rec-raw">{firstCorrect(s)} / {total}</span></>
                      : <span className="badge info">진행 중 · {Object.keys(s.first).length}/{s.items.length}</span>}
                  </span>
                </button>
                <button className="rec-del" title="삭제" onClick={() => remove(s)}>×</button>
              </div>
            )
          })}
        </div>
        {pages > 1 && <div className="rec-pager"><Pagination page={cur} pages={pages} onPage={setPage} /></div>}
      </div>
    </div>
  )
}
