import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import { useApp } from '../lib/app'
import { fmtDate } from '../lib/attempts'
import { DECK_LABEL, firstCorrect, newSession, type DeckId, type VocabSession, type WordItem } from '../lib/words'

type Deck = Exclude<DeckId, 'my'>
type Book = 'open' | 'fixed'
const PER = 15
const pct = (c: number, n: number) => (n ? Math.round((c / n) * 100) : 0)

interface WStat { item: WordItem; n: number; wrong: number; miss: number; seen: number; last: boolean; at: number }

/**
 * Per-word history from every word record of a deck (oldest first, after the last reset), recomputed from the
 * saved records each time, so a change in how we count applies to old records too.
 * n / wrong: first try of each record. seen / miss: every answer — a missed word comes back in the same record
 * until you get it (s.tries), so all those misses count.
 */
function wordHistory(sessions: VocabSession[], deck: Deck, resetAt: number): Map<string, WStat> {
  const m = new Map<string, WStat>()
  for (const s of sessions.filter(x => x.deck === deck && x.createdAt > resetAt).sort((a, b) => a.createdAt - b.createdAt)) {
    for (const it of s.items) {
      if (!(it.w in s.first)) continue
      const ok = s.first[it.w]
      const tries = Math.max(1, s.tries?.[it.w] ?? 1)
      const gotIt = !(s.queue ?? []).includes(it.w)      // still queued = never answered right in this record
      const key = it.w.toLowerCase()
      const cur = m.get(key) ?? { item: it, n: 0, wrong: 0, miss: 0, seen: 0, last: true, at: 0 }
      m.set(key, { item: it, n: cur.n + 1, wrong: cur.wrong + (ok ? 0 : 1), miss: cur.miss + tries - (gotIt ? 1 : 0), seen: cur.seen + tries, last: ok, at: s.createdAt })
    }
  }
  return m
}

const groupOf = (it: WordItem) => (it.mine ? 'MY' : it.v ? `V${it.v}` : it.cat || '기타')

export default function WordsAnalysis() {
  const nav = useNavigate()
  const { store } = useApp()
  const [sessions, setSessions] = useState<VocabSession[] | null>(null)
  const [resetAt, setResetAt] = useState(0)
  const [deck, setDeck] = useState<Deck>('rw')
  const [book, setBook] = useState<Book>('open')
  const [limit, setLimit] = useState(25)
  const [pg, setPg] = useState(1)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!store) return
    Promise.all([store.listVocab(), store.getResetAt()]).then(([l, r]) => { setSessions(l); setResetAt(r.WORDS ?? 0) })
  }, [store])

  const hist = useMemo(() => (sessions ? wordHistory(sessions, deck, resetAt) : new Map<string, WStat>()), [sessions, deck, resetAt])
  if (!sessions) return <div className="center-screen muted">불러오는 중…</div>

  const all = [...hist.values()]
  const tries = all.reduce((s, x) => s + x.n, 0), answers = all.reduce((s, x) => s + x.seen, 0), wrongTries = all.reduce((s, x) => s + x.wrong, 0)
  const open = all.filter(x => !x.last).sort((a, b) => b.miss - a.miss || b.at - a.at)
  const fixed = all.filter(x => x.last && x.miss > 0).sort((a, b) => b.miss - a.miss)
  const top = all.filter(x => x.miss > 0).sort((a, b) => b.miss - a.miss || b.wrong - a.wrong || Number(a.last) - Number(b.last)).slice(0, 8)

  // accuracy by version (R&W) or category (Math / Conversion)
  const groups = new Map<string, { n: number; c: number }>()
  for (const x of all) { const g = groupOf(x.item); const v = groups.get(g) ?? { n: 0, c: 0 }; v.n += x.n; v.c += x.n - x.wrong; groups.set(g, v) }
  const groupList = [...groups.entries()].sort((a, b) => {
    const na = Number(a[0].slice(1)), nb = Number(b[0].slice(1))
    return a[0].startsWith('V') && b[0].startsWith('V') ? na - nb : a[0].localeCompare(b[0])
  })

  const trend = sessions.filter(s => s.deck === deck && s.status === 'done').sort((a, b) => a.createdAt - b.createdAt)
    .map(s => { const n = Object.keys(s.first).length; return { label: `Record ${s.no}`, date: fmtDate(s.createdAt), pct: pct(firstCorrect(s), n), n } })
    .filter(x => x.n >= 5).slice(-15)

  const list = book === 'open' ? open : fixed
  const pages = Math.max(1, Math.ceil(list.length / PER)), cur = Math.min(pg, pages)

  async function retry(items: WordItem[], scope: string) {
    if (!store || items.length === 0) return
    setBusy(true)
    const no = (await store.listVocab()).reduce((m, x) => Math.max(m, x.no || 0), 0) + 1
    const s = newSession(no, deck, scope, [], items)
    await store.saveVocab(s); nav('/words/quiz/' + s.id)
  }

  return (
    <div className="page">
      <TopNav section="words" active="analysis" />
      <div className="page-body an-page">
        <div className="page-head">
          <div>
            <h1>Analysis</h1>
            <p className="muted">끝낸 단어 시험 기준 · 첫 시도 결과로 계산해</p>
          </div>
          <div className="seg w-slide">
            {(['rw', 'math', 'conv'] as Deck[]).map(d => <button key={d} className={deck === d ? 'on' : ''} onClick={() => { setDeck(d); setPg(1) }}>{DECK_LABEL[d]}</button>)}
          </div>
        </div>

        <div className="an-stats">
          <Stat label="푼 단어" value={String(all.length)} sub={`답한 횟수 ${answers}번`} />
          <Stat label="첫 시도 정답률" value={`${pct(tries - wrongTries, tries)}%`} sub={`${tries - wrongTries} / ${tries}`} />
          <Stat label="아직 틀림" value={String(open.length)} sub="마지막에 틀린 단어" warn={open.length > 0} />
          <Stat label="정복" value={String(fixed.length)} sub="틀렸다가 다시 맞힘" />
        </div>

        <div className="an-grid">
          <div className="card">
            <div className="card-head"><h2>{deck === 'rw' ? '버전별' : '카테고리별'} 정답률</h2><span className="muted small">막대 = 첫 시도 정답률</span></div>
            {groupList.length === 0 ? <p className="muted small">아직 푼 단어가 없어. New에서 단어 시험을 시작해봐.</p> : (
              <div className="skill-tbl">
                {groupList.map(([g, v]) => (
                  <div key={g} className={`st-row wst ${pct(v.c, v.n) < 60 ? 'weak' : ''}`}>
                    <span className="st-name">{g}</span>
                    <div className="meter"><i style={{ width: `${pct(v.c, v.n)}%` }} /></div>
                    <span className="st-num">{pct(v.c, v.n)}%</span>
                    <span className="st-t">{v.c}/{v.n}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="an-side">
            <div className="card">
              <div className="card-head"><h2>자주 틀린 단어</h2></div>
              {top.length === 0 ? <p className="muted small">틀린 단어가 생기면 여기 모여.</p> : (
                <ol className="weak-list">
                  {top.map(x => <li key={x.item.w}><span title={x.item.m}><b className="wl-word">{x.item.w}</b> <span className="muted">{x.item.m}</span></span><b title={`첫 시도에 틀린 기록 ${x.wrong}개 · 답한 횟수 ${x.seen}번`}>{x.miss}번</b></li>)}
                </ol>
              )}
              <button className="btn primary wide" disabled={busy || top.length === 0} onClick={() => retry(top.map(x => x.item), '자주 틀린 단어')}>이 단어들로 시험 · {top.length}개</button>
            </div>
            <div className="card">
              <div className="card-head"><h2>기록별 정답률</h2><span className="muted small">최근 {trend.length}개</span></div>
              <Trend points={trend} />
            </div>
          </div>
        </div>

        <div className="card an-book">
          <div className="card-head">
            <h2>단어 오답 모음</h2>
            <div className="seg sm w-slide">
              <button className={book === 'open' ? 'on' : ''} onClick={() => { setBook('open'); setPg(1) }}>아직 틀림 {open.length}</button>
              <button className={book === 'fixed' ? 'on' : ''} onClick={() => { setBook('fixed'); setPg(1) }}>정복 {fixed.length}</button>
            </div>
            <div className="an-retry">
              <select className="input sm" value={limit} onChange={e => setLimit(Number(e.target.value))}>
                {[25, 50, 100, 9999].map(n => <option key={n} value={n}>{n === 9999 ? '전부' : `${n}개`}</option>)}
              </select>
              <button className="btn primary" disabled={busy || list.length === 0} onClick={() => retry(list.slice(0, limit).map(x => x.item), book === 'open' ? '오답 다시풀기' : '정복 복습')}>다시 풀기 · {Math.min(limit, list.length)}</button>
            </div>
          </div>
          <p className="muted small book-hint">{book === 'open' ? '마지막 시험에서 틀린 단어야. 다시 맞히면 “정복”으로 옮겨가.' : '예전에 틀렸다가 최근에 맞힌 단어야. 가끔 복습해줘.'}</p>
          <table className="tbl">
            <thead><tr><th>단어</th><th>뜻</th><th>{deck === 'rw' ? '버전' : '카테고리'}</th><th className="r">기록</th></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={4} className="empty">비어 있어.</td></tr>}
              {list.slice((cur - 1) * PER, cur * PER).map(x => (
                <tr key={x.item.w}>
                  <td><b>{x.item.w}</b></td>
                  <td>{x.item.m}</td>
                  <td className="muted">{groupOf(x.item)}</td>
                  <td className="r muted">{x.miss}번 틀림 / {x.seen}번 · {fmtDate(x.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && <div className="rec-pager"><Pagination page={cur} pages={pages} onPage={setPg} /></div>}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className="card stat">
      <span className="stat-label">{label}</span>
      <b className={`stat-value ${warn ? 'warn' : ''}`}>{value}</b>
      <span className="stat-sub">{sub}</span>
    </div>
  )
}

interface Pt { label: string; date: string; pct: number }
/** Single-series line: first-try accuracy per word record; hover a point for details. */
function Trend({ points }: { points: Pt[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length === 0) return <p className="muted small">5단어 이상 푼 기록이 생기면 그래프가 나와.</p>
  const W = 320, H = 140, L = 30, R = 10, T = 10, B = 20
  const x = (i: number) => (points.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (points.length - 1))
  const y = (p: number) => T + ((100 - p) * (H - T - B)) / 100
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ')
  const h = hover != null ? points[hover] : null
  return (
    <div className="trend">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="기록별 정답률">
        {[0, 50, 100].map(g => (
          <g key={g}><line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className="grid" /><text x={L - 6} y={y(g) + 4} className="axis" textAnchor="end">{g}</text></g>
        ))}
        <path d={d} className="line" />
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <circle cx={x(i)} cy={y(p.pct)} r={14} className="hit" />
            <circle cx={x(i)} cy={y(p.pct)} r={hover === i ? 5 : 4} className="dotm" />
          </g>
        ))}
      </svg>
      <div className="trend-tip">{h ? <><b>{h.label}</b> · {h.date} · 정답률 {h.pct}%</> : <span className="muted">점에 마우스를 올리면 자세히 보여</span>}</div>
    </div>
  )
}
