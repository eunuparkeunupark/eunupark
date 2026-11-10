import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import Logo from '../components/Logo'
import Pagination from '../components/Pagination'
import { useApp } from '../lib/app'
import { DECK_LABEL, firstCorrect, newSession, type VocabSession, type WordItem } from '../lib/words'

const PER = 14

export default function WordsResult() {
  const { id } = useParams()
  const nav = useNavigate()
  const { store } = useApp()
  const [s, setS] = useState<VocabSession | null>(null)
  const [tab, setTab] = useState<'all' | 'wrong'>('all')
  const [page, setPage] = useState(1)
  useEffect(() => { if (store && id) store.getVocab(id).then(x => (x ? setS(x) : nav('/words/records'))) }, [store, id, nav])
  if (!s) return <div className="center-screen muted">불러오는 중…</div>

  const answered = s.items.filter(x => x.w in s.first)
  const wrong = answered.filter(x => !s.first[x.w])
  const list = tab === 'all' ? (s.ended ? answered : s.items) : wrong
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const cur = Math.min(page, pages)
  const total = s.ended ? answered.length : s.items.length
  const right = firstCorrect(s)
  const pct = total ? Math.round((right / total) * 100) : 0

  async function again(items: WordItem[]) {
    if (!store || items.length === 0) return
    const all = await store.listVocab()
    const no = all.reduce((m, x) => Math.max(m, x.no || 0), 0) + 1
    const n = newSession(no, s!.deck, s!.scope, s!.tiers, items)
    await store.saveVocab(n); nav('/words/quiz/' + n.id)
  }

  return (
    <div className="words-page">
      <div className="topbar"><Logo size="sm" onClick={() => nav('/')} /></div>
      <div className="words-grid">
        <div className="words-left">
          <div className="wtable-holder">
          <button className="side-arrow left" disabled={cur <= 1} onClick={() => setPage(cur - 1)} title="이전 장">‹</button>
          <button className="side-arrow right" disabled={cur >= pages} onClick={() => setPage(cur + 1)} title="다음 장">›</button>
          <div className="card wtable-card">
            <div className="res-tabs">
              <button className={`pill ${tab === 'all' ? 'on' : ''}`} onClick={() => { setTab('all'); setPage(1) }}>전부 | {total}</button>
              <button className={`pill ${tab === 'wrong' ? 'on' : ''}`} onClick={() => { setTab('wrong'); setPage(1) }}>오답 | {wrong.length}</button>
            </div>
            <table className="wtable">
              <tbody>
                {list.slice((cur - 1) * PER, cur * PER).map(x => {
                  const st = !(x.w in s.first) ? '' : s.first[x.w] ? 'ok' : 'bad'
                  return (
                    <tr key={x.w}>
                      {x.v ? <><td className="c-v">V{x.v}</td><td className="c-n">{x.n}</td><td className="c-p">{x.p}</td></> : <><td className="c-cat">{x.cat}</td><td className="c-n">{x.n}</td></>}
                      <td className="c-w">{x.w}</td>
                      <td className={`c-m res ${st}`} title={s.tries[x.w] > 1 ? `${s.tries[x.w]}번 만에 맞춤` : ''}>{x.m}</td>
                    </tr>
                  )
                })}
                {list.length === 0 && <tr><td className="empty">{tab === 'wrong' ? '틀린 단어가 없어!' : '푼 단어가 없어.'}</td></tr>}
              </tbody>
            </table>
          </div>
          </div>
          <div className="card wpager"><Pagination page={cur} pages={pages} onPage={setPage} /></div>
        </div>
        <div className="card words-right res-side">
          <div className="res-score">{right}/{total}</div>
          <div className="res-pct">{pct}%{s.ended ? ' · 중단' : ''}</div>
          <div className="wq-tags left">
            <span className="wq-tag">{DECK_LABEL[s.deck]}</span>
            <span className="wq-tag">{s.scope}</span>
          </div>
          <div className="muted small">시도 {s.attempts}회 · 정답률 {s.attempts ? Math.round((s.correct / s.attempts) * 100) : 0}%</div>
          <div className="res-actions">
            <button className="pill" disabled={wrong.length === 0} onClick={() => again(wrong)}>틀린 것만 풀기 | {wrong.length}</button>
            <button className="pill" onClick={() => again(s.items)}>전부 다시 풀기 | {s.items.length}</button>
            <button className="pill" onClick={() => nav('/words/new')}>나가기</button>
          </div>
        </div>
      </div>
    </div>
  )
}
