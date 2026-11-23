import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AiOverlay from '../components/AiOverlay'
import { aiAvailable } from '../lib/ai'
import { aiSwap } from '../lib/aiGen'
import TopNav from '../components/TopNav'
import DiffBars from '../components/DiffBars'
import Pagination from '../components/Pagination'
import QuestionPreview from '../components/QuestionPreview'
import { useApp } from '../lib/app'
import { fmtClock, fmtDate } from '../lib/attempts'
import { buildCustom } from '../lib/blueprint'
import { aiAnalysis, qPayload } from '../lib/ai'
import { history, PACE, skillStats, slowCorrect, slowLimit, startPractice, weakest, wrongBook, type Entry, type SkillStat } from '../lib/analysis'
import { satScore } from '../lib/satScore'
import { isCorrect as isRight, submitted } from '../lib/grading'
import type { Attempt, Question, Section } from '../lib/types'

type Book = 'open' | 'slow' | 'fixed'
const SEC_LABEL: Record<Section, string> = { RW: 'Reading & Writing', MATH: 'Math' }
const PER = 15
const pct = (c: number, n: number) => (n ? Math.round((c / n) * 100) : 0)

export default function Analysis() {
  const nav = useNavigate()
  const { store, bank, bankById, progress, addAiQuestions } = useApp()
  const [useAi, setUseAi] = useState(false)
  const [gen, setGen] = useState<{ done: number; total: number } | null>(null)
  const [atts, setAtts] = useState<Attempt[] | null>(null)
  const [sec, setSec] = useState<Section>('RW')
  const [book, setBook] = useState<Book>('open')
  const [limit, setLimit] = useState(20)
  const [pg, setPg] = useState(1)
  const [ai, setAi] = useState<{ text: string; at: number } | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiErr, setAiErr] = useState('')
  useEffect(() => { try { const v = localStorage.getItem('ws-ai-' + sec); setAi(v ? JSON.parse(v) : null) } catch { setAi(null) } setAiErr('') }, [sec])
  const [preview, setPreview] = useState<Question | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { store?.listAttempts().then(setAtts) }, [store])

  const entries = useMemo(() => (atts ? history(atts, bankById) : []), [atts, bankById])
  const mine = entries.filter(e => e.q.section === sec)
  const stats = useMemo(() => skillStats(entries, sec), [entries, sec])
  const weak = weakest(stats)
  const wb = useMemo(() => wrongBook(progress, bank, sec), [progress, bank, sec])
  const slow = useMemo(() => slowCorrect(entries, progress, sec), [entries, progress, sec])
  const trend = useMemo(() => trendOf(atts ?? [], sec, bankById), [atts, sec, bankById])

  if (!atts) return <div className="center-screen muted">불러오는 중…</div>

  const c = mine.filter(e => e.ok).length
  const avgT = mine.length ? mine.reduce((s, e) => s + e.t, 0) / mine.length : 0
  const list: { q: Question; extra: string }[] =
    book === 'open' ? wb.open.map(q => ({ q, extra: `${progress[q.id]?.wrong ?? 0}번 틀림 · ${fmtDate(progress[q.id]?.at ?? 0)}` }))
    : book === 'fixed' ? wb.fixed.map(q => ({ q, extra: `${progress[q.id]?.wrong ?? 0}번 틀린 뒤 정복` }))
    : slow.map(({ q, t }) => ({ q, extra: `${fmtClock(t)} 걸림` }))

  const pages = Math.max(1, Math.ceil(list.length / PER))
  async function runAI() {
    setAiBusy(true); setAiErr('')
    try {
      const weakSet = new Set(weak.map(w => w.skill))
      const last = new Map<string, Entry>(); for (const e of mine) last.set(e.q.id, e)
      const wr = [...last.values()].filter(e => !e.ok).sort((x, y) => Number(weakSet.has(y.q.skill)) - Number(weakSet.has(x.q.skill)) || y.at - x.at).slice(0, 12)
      const text = await aiAnalysis(sec, stats.filter(x => x.n > 0).map(x => ({ skill: x.skill, n: x.n, c: x.c, avgSec: Math.round(x.time / x.n), slow: x.slow })), wr.map(e => qPayload(e.q, e.ans, e.t)))
      const v = { text, at: Date.now() }
      setAi(v); try { localStorage.setItem('ws-ai-' + sec, JSON.stringify(v)) } catch { /* ignore */ }
    } catch (e) { setAiErr((e as Error).message) } finally { setAiBusy(false) }
  }
  async function go(list0: Question[], title: string) {
    let qs = list0
    if (!store || qs.length === 0) return
    setBusy(true)
    if (useAi) {
      try { qs = (await aiSwap(qs, store, addAiQuestions, (d, t) => setGen({ done: d, total: t }))).list }
      catch (e) { setGen(null); setBusy(false); alert((e as Error).message); return }
      setGen(null)
    }
    const a = await startPractice(store, qs, title, title.startsWith('약점') ? 'custom' : 'retry', useAi)
    nav('/test/run/' + a.id)
  }
  const weakTest = () => {
    const pool = bank.filter(q => q.section === sec)
    const r = buildCustom(pool, weak.map(w => ({ domain: w.domain, skill: w.skill, count: 4 })), [], progress, () => true)
    go(r.questions, `약점 집중 · ${sec === 'RW' ? 'R&W' : 'Math'}`)
  }
  const retryList = () => go(list.slice(0, limit).map(x => x.q), book === 'slow' ? `느린 정답 · ${sec === 'RW' ? 'R&W' : 'Math'}` : `오답 다시풀기 · ${sec === 'RW' ? 'R&W' : 'Math'}`)

  return (
    <div className="page">
      {gen && <AiOverlay done={gen.done} total={gen.total} />}
      <TopNav section="test" active="analysis" />
      <div className="page-body an-page">
        <div className="page-head">
          <div>
            <h1>Analysis</h1>
            <p className="muted">끝낸 시험 {atts.filter(a => a.status === 'done').length}개 기준 · 스킬별 정답률과 오답 모음</p>
          </div>
          <div className="seg">
            {(['RW', 'MATH'] as Section[]).map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => { setSec(s); setPg(1) }}>{s === 'RW' ? 'R&W' : 'Math'}</button>)}
          </div>
        </div>

        <div className="an-stats">
          <Stat label="푼 문제" value={String(mine.length)} sub={`${SEC_LABEL[sec]}`} />
          <Stat label="정답률" value={`${pct(c, mine.length)}%`} sub={`${c} / ${mine.length}`} />
          <Stat label="평균 시간" value={fmtClock(avgT)} sub={`권장 ${fmtClock(PACE[sec])} / 문제`} warn={avgT > PACE[sec]} />
          <Stat label="오답 남음" value={String(wb.open.length)} sub={`정복 ${wb.fixed.length}`} />
        </div>

        <div className="an-grid">
          <div className="card an-skills">
            <div className="card-head">
              <h2>스킬별 정답률</h2>
              <span className="muted small">막대 = 정답률 · 시간 = 평균 · 느림 = {slowLimit(sec)}초 넘긴 정답</span>
            </div>
            <SkillTable stats={stats} weak={new Set(weak.map(w => w.skill))} />
          </div>

          <div className="an-side">
            <div className="card">
              <div className="card-head"><h2>약점 TOP 3</h2></div>
              {weak.length === 0 ? <p className="muted small">스킬마다 3문제 이상 풀면 약점이 나와.</p> : (
                <ol className="weak-list">
                  {weak.map(w => (
                    <li key={w.skill}><span title={w.skill}>{w.skill}</span><b>{pct(w.c, w.n)}%</b></li>
                  ))}
                </ol>
              )}
              <div className="start-row">
              {aiAvailable && <button className={`pill ai-toggle ${useAi ? 'on' : ''}`} title="켜고 누르면 Sonnet이 같은 유형·난이도의 새 문제로 바꿔서 만들어" onClick={() => setUseAi(!useAi)}>AI</button>}
              <button className="btn primary wide" disabled={busy || weak.length === 0} onClick={weakTest}>약점 3개로 시험 만들기 · {weak.length * 4}문제</button>
              </div>
            </div>
            <div className="card">
              <div className="card-head"><h2>기록별 정답률</h2><span className="muted small">최근 {trend.length}개</span></div>
              <Trend points={trend} />
            </div>
          </div>
        </div>

        <div className="card an-ai">
          <div className="card-head">
            <h2>🤖 AI 오답 분석</h2>
            <span className="muted small">{ai ? `마지막 분석 ${fmtDate(ai.at)}` : '스킬별 성적과 최근 틀린 문제(최대 12개)를 보고 원인과 연습 계획을 알려줘'}</span>
            <button className="btn primary sm" disabled={aiBusy || mine.length === 0} onClick={runAI}>{aiBusy ? '분석 중… (20초 안팎)' : ai ? '다시 분석' : 'AI로 분석하기'}</button>
          </div>
          {aiErr && <div className="error">{aiErr}</div>}
          {ai ? <div className="ai-text">{ai.text}</div> : !aiErr && <p className="muted small">{mine.length === 0 ? '먼저 시험을 풀어줘.' : '버튼을 누르면 AI가 약점 원인과 이번 주 연습 계획을 써줘.'}</p>}
        </div>

        <div className="card an-book">
          <div className="card-head">
            <h2>오답 모음</h2>
            <div className="seg sm">
              <button className={book === 'open' ? 'on' : ''} onClick={() => { setBook('open'); setPg(1) }}>아직 틀림 {wb.open.length}</button>
              <button className={book === 'slow' ? 'on' : ''} onClick={() => { setBook('slow'); setPg(1) }}>느린 정답 {slow.length}</button>
              <button className={book === 'fixed' ? 'on' : ''} onClick={() => { setBook('fixed'); setPg(1) }}>정복 {wb.fixed.length}</button>
            </div>
            {book !== 'fixed' && (
              <div className="an-retry">
                <select className="input sm" value={limit} onChange={e => setLimit(Number(e.target.value))}>
                  {[10, 20, 30, 9999].map(n => <option key={n} value={n}>{n === 9999 ? '전부' : `${n}문제`}</option>)}
                </select>
                {aiAvailable && <button className={`pill ai-toggle ${useAi ? 'on' : ''}`} title="켜고 누르면 Sonnet이 같은 유형·난이도의 새 문제로 바꿔서 풀게 해줘" onClick={() => setUseAi(!useAi)}>AI</button>}
                <button className="btn primary" disabled={busy || list.length === 0} onClick={retryList}>다시 풀기 · {Math.min(limit, list.length)}</button>
              </div>
            )}
          </div>
          <p className="muted small book-hint">
            {book === 'open' ? '마지막에 틀린 문제야. 다시 풀어서 맞히면 “정복”으로 옮겨가.'
              : book === 'slow' ? `맞았지만 권장 속도의 1.5배(${slowLimit(sec)}초)보다 오래 걸린 문제야.`
              : '예전에 틀렸다가 최근에 다시 맞힌 문제야.'}
          </p>
          <table className="tbl">
            <thead><tr><th>ID</th><th>난이도</th><th>Skill</th><th className="r">기록</th></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={4} className="empty">비어 있어.</td></tr>}
              {list.slice((Math.min(pg, pages) - 1) * PER, Math.min(pg, pages) * PER).map(({ q, extra }) => (
                <tr key={q.id} onClick={() => setPreview(q)} className="click">
                  <td className="mono">{q.id}</td>
                  <td><DiffBars d={q.difficulty} /></td>
                  <td>{q.skill}</td>
                  <td className="r muted">{extra}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pages > 1 && <div className="rec-pager"><Pagination page={Math.min(pg, pages)} pages={pages} onPage={setPg} /></div>}
        </div>
      </div>
      {preview && <QuestionPreview q={preview} onClose={() => setPreview(null)} />}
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

function SkillTable({ stats, weak }: { stats: SkillStat[]; weak: Set<string> }) {
  const domains = [...new Set(stats.map(s => s.domain))]
  return (
    <div className="skill-tbl">
      {domains.map(d => {
        const ss = stats.filter(s => s.domain === d)
        const n = ss.reduce((x, s) => x + s.n, 0), c = ss.reduce((x, s) => x + s.c, 0)
        return (
          <div key={d} className="st-dom">
            <div className="st-dom-head"><b>{d}</b><span>{n ? `${pct(c, n)}% · ${c}/${n}` : '아직 없음'}</span></div>
            {ss.map(s => (
              <div key={s.skill} className={`st-row ${s.n === 0 ? 'none' : ''} ${weak.has(s.skill) ? 'weak' : ''}`}>
                <span className="st-name" title={s.skill}>{s.skill}</span>
                <div className="meter" title={`${s.c}/${s.n}`}><i style={{ width: `${pct(s.c, s.n)}%` }} /></div>
                <span className="st-num">{s.n ? `${pct(s.c, s.n)}%` : '–'}</span>
                <span className="st-t">{s.n ? fmtClock(s.time / s.n) : ''}</span>
                <span className={`st-slow ${s.slow ? 'on' : ''}`}>{s.slow ? `느림 ${s.slow}` : ''}</span>
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}

interface Pt { label: string; date: string; pct: number; score?: number }

function trendOf(atts: Attempt[], sec: Section, bankById: Map<string, Question>): Pt[] {
  const done = atts.filter(a => a.status === 'done').sort((a, b) => (a.finishedAt ?? a.createdAt) - (b.finishedAt ?? b.createdAt))
  const out: Pt[] = []
  for (const a of done) {
    let c = 0, n = 0
    for (const m of a.modules) for (const id of m.qids) {
      const q = bankById.get(id); if (!q || q.section !== sec) continue
      const ans = m.answers[id]; if (!submitted(a, m, id)) continue
      n++; if (ans && isRight(q, ans)) c++
    }
    if (n < 5) continue
    const sc = satScore(a, bankById)?.sections.find(x => x.section === sec)?.score
    out.push({ label: `Record ${a.no}`, date: fmtDate(a.finishedAt ?? a.createdAt), pct: pct(c, n), score: sc })
  }
  return out.slice(-15)
}

/** Single-series line: accuracy per record (0–100%), hover a point for details. */
function Trend({ points }: { points: Pt[] }) {
  const [hover, setHover] = useState<number | null>(null)
  if (points.length === 0) return <p className="muted small">5문제 이상 푼 기록이 생기면 그래프가 나와.</p>
  const W = 320, H = 140, L = 30, R = 10, T = 10, B = 20
  const x = (i: number) => (points.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (points.length - 1))
  const y = (p: number) => T + ((100 - p) * (H - T - B)) / 100
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ')
  const h = hover != null ? points[hover] : null
  return (
    <div className="trend">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="기록별 정답률">
        {[0, 50, 100].map(g => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} className="grid" />
            <text x={L - 6} y={y(g) + 4} className="axis" textAnchor="end">{g}</text>
          </g>
        ))}
        <path d={d} className="line" />
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <circle cx={x(i)} cy={y(p.pct)} r={14} className="hit" />
            <circle cx={x(i)} cy={y(p.pct)} r={hover === i ? 5 : 4} className="dotm" />
          </g>
        ))}
      </svg>
      <div className="trend-tip">{h ? <><b>{h.label}</b> · {h.date} · 정답률 {h.pct}%{h.score ? ` · 예상 ${h.score}` : ''}</> : <span className="muted">점에 마우스를 올리면 자세히 보여</span>}</div>
    </div>
  )
}
