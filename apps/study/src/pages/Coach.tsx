import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import TopNav from '../components/TopNav'
import AiOverlay from '../components/AiOverlay'
import QuestionPreview from '../components/QuestionPreview'
import { ReviewSetModal } from './ReviewSet'
import { useApp } from '../lib/app'
import { aiAvailable } from '../lib/ai'
import { aiSwap } from '../lib/aiGen'
import { fmtClock, fmtDate } from '../lib/attempts'
import { history, PACE, startPractice } from '../lib/analysis'
import { analyzeSkill, coachRows, drillPool, questionRange, WHY_LABEL, type CoachSave, type SkillRow } from '../lib/coach'
import type { Attempt, Notes, Question, Section } from '../lib/types'

const pct = (c: number, n: number) => (n ? Math.round((c / n) * 100) : 0)
const WORKERS = 3

/** 유형별 피드백: per-skill coaching from your answers, times and notes (Sonnet), ranked by how many points each skill can add. */
export default function Coach() {
  const nav = useNavigate()
  const { store, bank, bankById, progress, addAiQuestions } = useApp()
  const [sp] = useSearchParams()
  const [sec, setSec] = useState<Section>(() => (sp.get('sec') === 'MATH' ? 'MATH' : 'RW'))
  const [atts, setAtts] = useState<Attempt[] | null>(null)
  const [notes, setNotes] = useState<Notes>({})
  const [save, setSave] = useState<CoachSave>({ skills: {} })
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [all, setAll] = useState<{ done: number; total: number } | null>(null)
  const [review, setReview] = useState<{ ids: string[]; start: string; title: string } | null>(null)
  const [preview, setPreview] = useState<{ q: Question; ans: string } | null>(null)
  const [useAi, setUseAi] = useState(false)
  const [gen, setGen] = useState<{ done: number; total: number } | null>(null)

  useEffect(() => { store?.listAttempts().then(setAtts); store?.getNotes().then(setNotes).catch(() => {}) }, [store])
  useEffect(() => { setOpen(null); setErrs({}); store?.getCoach(sec).then(c => setSave(c ?? { skills: {} })).catch(() => setSave({ skills: {} })) }, [store, sec])

  const entries = useMemo(() => (atts ? history(atts, bankById) : []), [atts, bankById])
  // official test order (coachRows follows the section structure); the 3 skills with the most points to gain get a badge
  const rows = useMemo(() => coachRows(entries, notes, sec).filter(r => r.n > 0), [entries, notes, sec])
  const top = useMemo(() => new Set([...rows].filter(r => r.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, 3).map(r => r.skill)), [rows])

  if (!atts) return <div className="center-screen muted">불러오는 중…</div>

  async function run(list: SkillRow[]) {
    if (!store) return
    let cur = save, next = 0, done = 0
    if (list.length > 1) setAll({ done: 0, total: list.length })
    const one = async (r: SkillRow) => {
      setBusy(b => new Set(b).add(r.skill)); setErrs(e => ({ ...e, [r.skill]: '' }))
      try {
        const out = await analyzeSkill(r, sec, store)
        cur = { skills: { ...cur.skills, [r.skill]: { at: Date.now(), sig: r.sig, out } } }
        setSave(cur); await store.saveCoach(sec, cur)
      } catch (e) { setErrs(x => ({ ...x, [r.skill]: (e as Error).message })) }
      finally { setBusy(b => { const n = new Set(b); n.delete(r.skill); return n }); if (list.length > 1) setAll({ done: ++done, total: list.length }) }
    }
    await Promise.all(Array.from({ length: Math.min(WORKERS, list.length) }, async () => { while (next < list.length) await one(list[next++]) }))
    setAll(null)
  }

  async function practice(qs: Question[], title: string) {
    if (!store || qs.length === 0) return
    let list = qs
    let aiOn = false
    if (useAi) {
      const r = await aiSwap(qs, store, addAiQuestions, (d, t) => setGen({ done: d, total: t }))
      list = r.list; aiOn = r.made.length > 0
      setGen(null)
      if (r.note) sessionStorage.setItem('ws-ai-note', r.note)
    }
    const a = await startPractice(store, list, title, 'custom', aiOn)
    nav('/test/run/' + a.id)
  }
  // unseen / wrong-last-time first, then the rest; the coach's difficulty when the bank has enough of it
  const drillQs = (r: SkillRow, count: number, difficulty: string) => {
    const pick = (pool: Question[]) => {
      const score = (q: Question) => { const p = progress[q.id]; return !p ? 0 : p.last === false ? 1 : 2 }
      return [...pool].sort(() => Math.random() - 0.5).sort((a, b) => score(a) - score(b)).slice(0, count)
    }
    const want = pick(drillPool(bank, r.skill, difficulty))
    return want.length >= Math.min(count, 3) ? want : pick(drillPool(bank, r.skill, ''))
  }

  const ready = rows.filter(r => r.samples.length > 0)
  const stale = (r: SkillRow) => { const s = save.skills[r.skill]; return !!s && s.sig !== r.sig }
  const toRun = ready.filter(r => !save.skills[r.skill] || stale(r))

  return (
    <div className="page">
      {gen && <AiOverlay done={gen.done} total={gen.total} />}
      <TopNav section="test" active="analysis" />
      <div className="page-body an-page coach">
        <div className="page-head">
          <div>
            <button className="link" onClick={() => nav('/test/analysis')}>← Analysis</button>
            <h1>유형별 피드백</h1>
            <p className="muted">틀린 문제·찜찜한 정답·느린 정답의 지문, 내 답, 시간, 메모를 스킬별로 분석해. 시험에 나오는 순서대로야. “우선” 표시는 점수를 가장 많이 올릴 수 있는 3개 유형.</p>
          </div>
          <div className="coach-top">
            <div className="seg w-slide">
              {(['RW', 'MATH'] as Section[]).map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{s === 'RW' ? 'R&W' : 'Math'}</button>)}
            </div>
            {aiAvailable && (
              <button className="btn primary sm" disabled={!!all || toRun.length === 0} onClick={() => run(toRun)}>
                {all ? `분석 중… ${all.done} / ${all.total}` : toRun.length ? `분석하기 · ${toRun.length}개 스킬` : '모두 최신'}
              </button>
            )}
          </div>
        </div>

        {rows.length === 0 && <div className="card empty-card muted">먼저 {sec === 'RW' ? 'R&W' : 'Math'} 시험을 풀어줘.</div>}

        <div className="coach-list">
          {rows.map(r => {
            const s = save.skills[r.skill]
            const isOpen = open === r.skill
            const avg = r.n ? r.time / r.n : 0
            return (
              <div key={r.skill} className={`card coach-card ${isOpen ? 'open' : ''}`}>
                <button className="coach-row" onClick={() => setOpen(isOpen ? null : r.skill)}>
                  <span className="coach-rank">{questionRange(sec, r.skill)}</span>
                  <span className="coach-name"><b>{r.skill}{top.has(r.skill) && <span className="badge info coach-top-badge">우선</span>}</b><span className="muted small">{r.domain}</span></span>
                  <span className="coach-nums">
                    <span className={`coach-acc ${pct(r.c, r.n) < 60 ? 'bad' : pct(r.c, r.n) < 80 ? 'mid' : 'ok'}`}>{pct(r.c, r.n)}%</span>
                    <span className="muted small">{r.c}/{r.n}</span>
                    <span className={`small ${avg > PACE[sec] ? 'warn-text' : 'muted'}`}>{fmtClock(avg)}</span>
                    <span className="muted small">오답 {r.wrong} · 찜찜 {r.unsure} · 느림 {r.slowN}</span>
                  </span>
                  <span className="coach-diag">{s ? s.out.diag : r.samples.length ? <span className="muted">아직 분석 안 함</span> : <span className="muted">틀리거나 찜찜한 문제가 없어</span>}</span>
                  {stale(r) && <span className="badge warn">새 기록</span>}
                </button>
                {isOpen && (
                  <div className="coach-body">
                    {errs[r.skill] && <div className="error small">{errs[r.skill]}</div>}
                    {s ? (
                      <>
                        {s.out.patterns.length > 0 && (
                          <section>
                            <h3>반복되는 실수</h3>
                            {s.out.patterns.map((p, k) => (
                              <div key={k} className="coach-pat">
                                <div className="coach-pat-h"><b>{p.name}</b>
                                  {p.qids.map(id => { const sm = r.samples.find(x => x.e.q.id === id); const q = sm?.e.q ?? bankById.get(id); return q ? <button key={id} className="qid-chip" onClick={() => setReview({ ids: p.qids.filter(x => bankById.has(x)), start: id, title: `${r.skill} · ${p.name}` })}>{id}{sm ? ` · ${WHY_LABEL[sm.why]}` : ''}</button> : null })}
                                </div>
                                <p>{p.why}</p>
                                <p className="coach-fix">→ {p.fix}</p>
                              </div>
                            ))}
                          </section>
                        )}
                        <section>
                          <h3>내 메모 피드백</h3>
                          {s.out.notes.good && <p><span className="lvl l3">잘 짚음</span> {s.out.notes.good}</p>}
                          {s.out.notes.missed && <p><span className="lvl l2">놓친 것</span> {s.out.notes.missed}</p>}
                          {s.out.notes.rule && <p className="coach-rule">내 규칙: {s.out.notes.rule}</p>}
                        </section>
                        {s.out.routine.length > 0 && (
                          <section>
                            <h3>풀이 루틴</h3>
                            <ol className="coach-routine">{s.out.routine.map((x, k) => <li key={k}>{x}</li>)}</ol>
                          </section>
                        )}
                        <section>
                          <h3>처방</h3>
                          <p>{s.out.drill.focus}</p>
                          <div className="btn-row">
                            {aiAvailable && <button className={`pill ai-toggle ${useAi ? 'on' : ''}`} title="켜면 Sonnet이 같은 유형·난이도의 새 문제로 바꿔서 만들어" onClick={() => setUseAi(!useAi)}>AI</button>}
                            <button className="btn primary sm" onClick={() => practice(drillQs(r, s.out.drill.count, s.out.drill.difficulty), `${r.skill} 연습`)}>
                              {r.skill} {s.out.drill.count}문제{s.out.drill.difficulty && s.out.drill.difficulty !== 'mixed' ? ` · ${s.out.drill.difficulty}` : ''}
                            </button>
                            {r.wrong > 0 && <button className="btn sm" onClick={() => practice(r.samples.filter(x => x.why === 'wrong').map(x => x.e.q), `${r.skill} 오답`)}>이 스킬 오답 다시 · {r.samples.filter(x => x.why === 'wrong').length}</button>}
                          </div>
                        </section>
                        <div className="coach-foot muted small">
                          <span>분석 {fmtDate(s.at)} · 문제 {r.samples.length}개 기준</span>
                          {aiAvailable && <button className="link" disabled={busy.has(r.skill)} onClick={() => run([r])}>{busy.has(r.skill) ? '분석 중…' : '다시 분석'}</button>}
                        </div>
                      </>
                    ) : (
                      <div className="coach-empty">
                        <p className="muted small">근거 문제 {r.samples.length}개: {r.samples.map(x => `${x.e.q.id}(${WHY_LABEL[x.why]})`).join(', ') || '없음'}</p>
                        {aiAvailable && r.samples.length > 0 && <button className="btn primary sm" disabled={busy.has(r.skill)} onClick={() => run([r])}>{busy.has(r.skill) ? '분석 중… (20초 안팎)' : '이 스킬 분석'}</button>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
      {review && <ReviewSetModal {...review} onClose={() => setReview(null)} />}
      {preview && <QuestionPreview q={preview.q} yourAnswer={preview.ans} onClose={() => setPreview(null)} />}
    </div>
  )
}
