import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import SideArrows from '../components/SideArrows'
import { useApp } from '../lib/app'
import { DECK_LABEL, firstCorrect, loadWordData, missesIn, missTotals, newSession, refreshSession, type VocabSession, type WordItem } from '../lib/words'

const PER = 14

export default function WordsResult() {
  const { id } = useParams()
  const nav = useNavigate()
  const { store, words, wordEdits } = useApp()
  const [msg, setMsg] = useState('')
  const [s, setS] = useState<VocabSession | null>(null)
  const [tab, setTab] = useState<'all' | 'wrong' | 'most'>('all')
  const [totals, setTotals] = useState<Map<string, number>>(new Map())
  useEffect(() => { store?.listVocab().then(l => setTotals(missTotals(l))).catch(() => {}) }, [store, id])
  const [page, setPage] = useState(1)
  useEffect(() => { if (store && id) store.getVocab(id).then(x => (x ? setS(x) : nav('/words/records'))) }, [store, id, nav])
  if (!s) return <div className="center-screen muted">불러오는 중…</div>

  const answered = s.items.filter(x => x.w in s.first)
  const wrong = answered.filter(x => !s.first[x.w])
  const miss = (w: string) => missesIn(s, w)
  const total = (w: string) => totals.get(w.toLowerCase()) ?? 0
  const most = answered.filter(x => miss(x.w) > 0).sort((a, b) => miss(b.w) - miss(a.w) || total(b.w) - total(a.w) || a.w.localeCompare(b.w))
  const list = tab === 'all' ? (s.ended ? answered : s.items) : tab === 'wrong' ? wrong : most
  const pages = Math.max(1, Math.ceil(list.length / PER))
  const cur = Math.min(page, pages)
  const totalN = s.ended ? answered.length : s.items.length
  const right = firstCorrect(s)
  const pct = totalN ? Math.round((right / totalN) * 100) : 0

  async function update() {
    if (!store) return
    const r = refreshSession(s!, await loadWordData(), wordEdits, words)
    if (r.changed || r.removed) { await store.saveVocab(r.s); setS(r.s); setMsg(`${r.changed}개 수정, ${r.removed}개 삭제된 단어 제거`) } else setMsg('바뀐 단어가 없어')
  }

  async function again(items: WordItem[]) {
    if (!store || items.length === 0) return
    const all = await store.listVocab()
    const no = all.reduce((m, x) => Math.max(m, x.no || 0), 0) + 1
    const n = newSession(no, s!.deck, s!.scope, s!.tiers, items)
    await store.saveVocab(n); nav('/words/quiz/' + n.id)
  }

  return (
    <div className="words-page">
      <TopNav section="words" active="records" />
      <div className="words-grid">
        <div className="words-left">
          <div className="wtable-holder">
          <div className="card wtable-card pg-card">
            <SideArrows page={cur} pages={pages} onPage={setPage} />
            <div className="res-tabs">
              <button className={`pill ${tab === 'all' ? 'on' : ''}`} onClick={() => { setTab('all'); setPage(1) }}>전부 | {totalN}</button>
              <button className={`pill ${tab === 'wrong' ? 'on' : ''}`} onClick={() => { setTab('wrong'); setPage(1) }}>오답 | {wrong.length}</button>
              <button className={`pill ${tab === 'most' ? 'on' : ''}`} onClick={() => { setTab('most'); setPage(1) }}>많이 틀린 순 | {most.length}</button>
            </div>
            <table className="wtable">
              <tbody>
                {list.slice((cur - 1) * PER, cur * PER).map(x => {
                  const st = !(x.w in s.first) ? '' : s.first[x.w] ? 'ok' : 'bad'
                  return (
                    <tr key={x.w}>
                      {x.v ? <><td className="c-v">V{x.v}</td><td className="c-n">{x.n}</td><td className="c-p">{x.p}</td></>
                        : s.deck === 'rw' ? <><td className="c-v">{x.cat || 'MY'}</td><td className="c-n">{x.n}</td><td className="c-p" /></>
                        : <><td className="c-cat">{x.cat}</td><td className="c-n">{x.n}</td></>}
                      <td className="c-w">{x.w}</td>
                      <td className={`c-m res ${st}`} title={s.tries[x.w] > 1 ? `${s.tries[x.w]}번 만에 맞춤` : ''}>{x.m}</td>
                      {tab === 'most' && <><td className="c-miss" style={{ opacity: 0.55 + Math.min(0.45, miss(x.w) / 10) }}>이번 {miss(x.w)}번</td><td className="c-miss total">전체 {total(x.w)}번</td></>}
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
          <div className="res-score">{right}/{totalN}</div>
          <div className="res-pct">{pct}%{s.ended ? ' · 중단' : ''}</div>
          <div className="wq-tags left">
            <span className="wq-tag">{DECK_LABEL[s.deck]}</span>
            <span className="wq-tag">{s.scope}</span>
          </div>
          <div className="muted small">시도 {s.attempts}회 · 정답률 {s.attempts ? Math.round((s.correct / s.attempts) * 100) : 0}%</div>
          <div className="res-actions">
            <button className="pill" disabled={wrong.length === 0} onClick={() => again(wrong)}>틀린 것만 풀기 | {wrong.length}</button>
            <button className="pill" onClick={() => again(s.items)}>전부 다시 풀기 | {s.items.length}</button>
            {most.length > 0 && <button className="pill" onClick={() => again(most.slice(0, 20).map(x => x))}>많이 틀린 순 상위 {Math.min(20, most.length)}개 풀기</button>}
            <button className="pill" title="단어장에서 고치거나 지운 단어를 이 기록에 반영" onClick={update}>단어 업데이트</button>
            {msg && <div className="muted small">{msg}</div>}
            <button className="pill" onClick={() => nav('/words/new')}>나가기</button>
          </div>
        </div>
      </div>
    </div>
  )
}
