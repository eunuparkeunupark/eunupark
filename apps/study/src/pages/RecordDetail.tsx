import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import TopNav from '../components/TopNav'
import NoteEditor from '../components/NoteEditor'
import AiOverlay from '../components/AiOverlay'
import { aiSwap } from '../lib/aiGen'
import { aiAvailable } from '../lib/ai'
import ReviewRunner from '../components/ReviewRunner'
import { aiSatScore, answerSig, displayScore } from '../lib/satScore'
import { useApp } from '../lib/app'
import { isCorrect, submitted } from '../lib/grading'
import { fmtClock, fmtDate, KIND_LABEL, resumeAttempt, scoreAttempt } from '../lib/attempts'
import { MATH_STRUCTURE, RW_STRUCTURE } from '../lib/blueprint'
import { isSlow, slowLimit, startPractice } from '../lib/analysis'
import RecordTable from '../components/RecordTable'
import { dropAnnots } from '../lib/annot'
import type { Attempt, Notes } from '../lib/types'
import { NOTE_FIELDS, noteVal, plainNote } from '../lib/noteFields'

export default function RecordDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const { store, bankById, recomputeProgress, addAiQuestions } = useApp()
  const [useAi, setUseAi] = useState(false)
  const [pickWrong, setPickWrong] = useState(true)
  const [pickSlow, setPickSlow] = useState(false)
  const [pickUnsure, setPickUnsure] = useState(false)
  const [notes, setNotes] = useState<Notes>({})
  const notesTimer = useRef<number | undefined>(undefined)
  const [gen, setGen] = useState<{ done: number; total: number } | null>(null)
  const [resuming, setResuming] = useState(false)
  const [tab, setTab] = useState<'q' | 'a'>('q')
  useEffect(() => { store?.getNotes().then(setNotes).catch(() => {}) }, [store, tab])
  const [pos, setPos] = useState({ mi: 0, idx: 0 })
  const [a, setA] = useState<Attempt | null>(null)
  useEffect(() => { if (store && id) store.getAttempt(id).then(x => {
    if (!x) return nav('/test/records')
    const qid = sp.get('q')
    if (qid) x.modules.forEach((m, mi) => { const i = m.qids.indexOf(qid); if (i >= 0) setPos({ mi, idx: i }) })
    setA(x)
  }) }, [store, id, nav]) // eslint-disable-line react-hooks/exhaustive-deps
  // SAT score judged by Sonnet: once per set of answers (new records, old records, after Modify), saved on the record
  const [judging, setJudging] = useState(false)
  const [judgeErr, setJudgeErr] = useState('')
  const judgedFor = useRef('')
  const judge = async (force = false) => {
    const cur = a
    if (!cur || !store || !aiAvailable || cur.status !== 'done' || cur.ended) return
    const sig = answerSig(cur)
    if (!force && (cur.aiScore?.sig === sig || judgedFor.current === sig)) return
    if (!displayScore(cur, bankById)) return
    judgedFor.current = sig; setJudging(true); setJudgeErr('')
    try {
      const aiScore = await aiSatScore(cur, bankById)
      const fresh = (await store.getAttempt(cur.id)) ?? cur
      if (answerSig(fresh) !== sig) return
      const next = { ...fresh, aiScore }
      await store.saveAttempt(next); setA(next)
    } catch (e) { setJudgeErr((e as Error).message) } finally { setJudging(false) }
  }
  useEffect(() => { void judge() }, [a ? answerSig(a) : '', bankById.size]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return <div className="center-screen muted">불러오는 중…</div>
  const sat = displayScore(a, bankById)
  const ai = sat?.ai ? a.aiScore : undefined

  const rows = a.modules.flatMap((m, mi) => m.qids.map((qid, i) => {
    const q = bankById.get(qid)
    const ans = m.answers[qid] ?? ''
    return { m, mi, i, q, qid, ans, ok: !!q && isCorrect(q, ans), t: m.timeSpent[qid] || 0 }
  }))
  const wrong = rows.filter(r => !r.ok && r.q && submitted(a, a.modules[r.mi], r.qid))

  // per-domain/skill breakdown
  const bySkill = new Map<string, { c: number; n: number }>()
  rows.forEach(r => { if (!r.q) return; const k = r.q.skill; const v = bySkill.get(k) ?? { c: 0, n: 0 }; v.n++; if (r.ok) v.c++; bySkill.set(k, v) })
  const totalTime = rows.reduce((s, r) => s + r.t, 0)

  const slow = rows.filter(r => r.ok && r.q && isSlow(r.q, r.t))
  // 맞았지만 찜찜: correct, but you wrote something in its notes
  const unsure = rows.filter(r => r.ok && r.q && NOTE_FIELDS.some(([k]) => plainNote(noteVal(notes[r.qid], k))))
  const picked = [...(pickWrong ? wrong : []), ...(pickSlow ? slow : []), ...(pickUnsure ? unsure : [])].filter((r, i, arr) => arr.findIndex(x => x.qid === r.qid) === i)
  async function practice(list: typeof rows, label: string) {
    if (!store || list.length === 0) return
    let qs = list.map(r => r.q!)
    let aiOn = false
    if (useAi) {
      const r = await aiSwap(qs, store, addAiQuestions, (d, t) => setGen({ done: d, total: t }))
      qs = r.list; aiOn = r.made.length > 0
      setGen(null)
      if (r.note) sessionStorage.setItem('ws-ai-note', r.note)
    }
    const x = await startPractice(store, qs, `Record ${a!.no} ${label}`, 'retry', aiOn)
    nav('/test/run/' + x.id)
  }
  // notes for the whole record (5 columns), saved on the record
  // Modify: change a submitted answer from the review (a corrected answer stops counting as wrong)
  const modifyAnswer = async (mi: number, qid: string, ans: string) => {
    if (!a || !store) return
    const modules = a.modules.map((m, k) => {
      if (k !== mi) return m
      const orig = m.modified?.[qid] ?? m.answers[qid] ?? ''
      return {
        ...m, answers: { ...m.answers, [qid]: ans },
        modified: { ...(m.modified ?? {}), [qid]: orig },
        checked: a.mode === 'tutor' && !(m.checked ?? []).includes(qid) ? [...(m.checked ?? []), qid] : m.checked,
      }
    })
    let next: Attempt = { ...a, modules }
    const { correct, total } = scoreAttempt(next, bankById)
    next = { ...next, correct, total }
    setA(next)
    await store.saveAttempt(next)
    await recomputeProgress()
  }
  const saveRecNote = (i: number, h: string) => {
    if (!a || !store) return
    const arr = [...(a.reviewNotes ?? []), '', '', '', '', ''].slice(0, 5); arr[i] = h
    const next = { ...a, reviewNotes: arr }
    setA(next)
    clearTimeout(notesTimer.current)
    notesTimer.current = window.setTimeout(() => { store.saveAttempt(next) }, 800)
  }
  async function remove() {
    if (!store || !confirm(`Record ${a!.no}를 삭제할까? 이 기록에서 푼 문제는 다시 안 푼 문제가 돼.`)) return
    await store.deleteAttempt(a!.id); dropAnnots(a!.id); await recomputeProgress(); nav('/test/records')
  }

  if (a.ended) {
    const answered = rows.filter(r => r.ans).length
    const resume = async () => {
      if (!store) return
      setResuming(true)
      const x = resumeAttempt(a)
      await store.saveAttempt(x); await recomputeProgress()
      nav('/test/run/' + x.id)
    }
    const m0 = a.modules[0]
    const canHalf = a.modules.length > 1 && (a.kind === 'full' || a.kind === 'rw' || a.kind === 'math') && !!m0 && m0.qids.every(id => m0.answers[id])
    const toHalf = async () => {
      if (!store || !canHalf || !confirm('Module 1만 남기고 Half 시험으로 바꿀까? Module 2는 지워지고, 이 기록은 완료 처리돼서 오답노트를 볼 수 있어.')) return
      const kind = m0.section === 'MATH' ? 'mathhalf' : 'rwhalf'
      let x: Attempt = { ...a, kind, title: KIND_LABEL[kind], modules: [{ ...m0, done: true }], current: 0, plan: a.plan?.slice(0, 1), adaptive: false, status: 'done', ended: undefined }
      const { correct, total } = scoreAttempt(x, bankById)
      x = { ...x, correct, total, finishedAt: Date.now() }
      await store.saveAttempt(x); await recomputeProgress()
      setPos({ mi: 0, idx: 0 }); setA(x)
    }
    return (
      <div className="detail rd-page">
        <TopNav section="test" active="records" />
        <div className="rd-grid">
          <div className="rd-left">
            <div className="card sc-card resume-card">
              <div className="resume-ico">⏸</div>
              <h2>중단한 시험이야</h2>
              <p>정답과 해설은 끝까지 풀고 나면 공개돼. 멈춘 곳부터 남은 시간 그대로 이어서 풀 수 있어.</p>
              <div className="resume-prog"><div className="pbar"><i style={{ width: `${(answered / Math.max(1, rows.length)) * 100}%` }} /></div><span>{answered} / {rows.length} 문제 풀이</span></div>
              <button className="pill start" disabled={resuming} onClick={resume}>이어서 풀기</button>
              {canHalf && <button className="pill" onClick={toHalf}>Module 1만 남기고 Half로 바꾸기</button>}
            </div>
          </div>
          <div className="card rd-side">
            <div className="rd-title">Record {a.no}</div>
            <div className="det-sub">{a.title} · {fmtDate(a.createdAt)}<span className="ended">중단</span></div>
            <div className="det-sub">{a.timeLabel} · {a.pausable ? 'Stop able' : 'Stop Disable'} · 지금까지 {fmtClock(totalTime)}</div>
            <div className="rd-mods">
              {a.modules.map((m, k) => (
                <div key={k} className="rd-mod"><span>{m.section === 'MATH' ? 'Math ' : a.plan?.includes('MATH') ? 'R&W ' : ''}{m.label}</span><b>{m.qids.filter(id => m.answers[id]).length} / {m.qids.length} 풀이</b></div>
              ))}
            </div>
            <div className="rd-skills" />
            <div className="res-actions">
              <button className="pill" disabled={resuming} onClick={resume}>이어서 풀기</button>
              <button className="pill" onClick={() => nav('/test/records')}>나가기</button>
              <button className="pill ghost danger-text" onClick={remove}>기록 삭제</button>
            </div>
          </div>
        </div>
      </div>
    )
  }
  const tabSeg = (
    <div className="seg w-slide">
        <button className={tab === 'q' ? 'on' : ''} onClick={() => setTab('q')}>Questions</button>
        <button className={tab === 'a' ? 'on' : ''} onClick={() => setTab('a')}>Analytics</button>
      </div>
  )
  const byDomain = [...RW_STRUCTURE, ...MATH_STRUCTURE].map(d => ({ d, skills: d.skills.filter(sk => bySkill.has(sk)) })).filter(x => x.skills.length)
  return (
    <div className={`detail rd-page ${tab === 'q' ? 'rd-bare' : ''}`}>
      {gen && <AiOverlay done={gen.done} total={gen.total} />}
      {tab === 'a' && <TopNav section="test" active="records" />}
      {tab === 'a' && <div className="rd-tabs"><a className="rd-backlink" role="link" tabIndex={0} onClick={() => nav('/test/records')} onKeyDown={e => { if (e.key === 'Enter') nav('/test/records') }}>← Records</a>{tabSeg}</div>}
      <div className={`rd-grid with-tabs ${tab === 'q' ? 'no-side' : 'a-mode'}`}>
        {tab === 'q' ? (
          <div className="rd-left"><ReviewRunner a={a} initial={pos} onMove={setPos} onBack={() => setTab('a')} tabs={tabSeg} onModify={modifyAnswer} /></div>
        ) : (
          <RecordTable a={a} rows={rows} onOpen={(mi, idx) => { setPos({ mi, idx }); setTab('q') }} />
        )}
        {tab === 'a' && <div className="card rd-side">
          <div className="rd-head-row">
            <div className="rd-title">Record {a.no}</div>
            <div className="rd-score">{sat ? sat.total : a.correct}<span> / {sat ? sat.max : a.total}</span></div>
          </div>
          <div className="det-sub">{a.title} · {fmtDate(a.createdAt)}{a.ended && <span className="ended">중단 · {rows.filter(r => r.ans).length}문제 풀이</span>}</div>
          <div className="det-sub">{a.timeLabel} · {a.pausable ? 'Stop able' : 'Stop Disable'} · 총 {fmtClock(totalTime)}</div>
          {sat ? (
            <>
              <div className="rd-sat">
                {sat.sections.map(x => <span key={x.section} className="wq-tag">{x.section === 'RW' ? 'R&W' : 'Math'} {x.score}{x.low != null && x.high != null && x.high > x.low ? <span className="muted"> ({x.low}–{x.high})</span> : null}</span>)}
              </div>
              <div className="muted small">
                {ai ? 'AI 판정 (난이도·경로 반영)' : judging ? 'AI 채점 중…' : '표 기준 예상 점수'} · 원점수 {a.correct} / {a.total}
                {aiAvailable && !judging && <> · <button className="link" onClick={() => judge(true)}>{ai ? '다시 채점' : 'AI 채점'}</button></>}
              </div>
              {judgeErr && <div className="error small">AI 채점 실패: {judgeErr}</div>}
              {ai && (
                <div className="rd-judge">
                  {ai.summary && <p>{ai.summary}</p>}
                  {ai.sections.map(x => x.why && <p key={x.section}><b>{x.section === 'RW' ? 'R&W' : 'Math'}</b> {x.why}</p>)}
                  {ai.gains.length > 0 && (
                    <div className="rd-gains">
                      <b>맞혔으면 점수가 가장 많이 올랐을 문제</b>
                      {ai.gains.map(g => {
                        const r = rows.find(x => x.qid === g.id)
                        return <p key={g.id}>{r ? <button className="qid-chip" onClick={() => { setPos({ mi: r.mi, idx: r.i }); setTab('q') }}>{g.id}</button> : <span className="qid-chip">{g.id}</span>} {g.why}</p>
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="muted small">정답률 {a.total ? Math.round(((a.correct ?? 0) / a.total) * 100) : 0}%</div>
            </>
          )}
          <div className="rd-mods">
            {a.modules.map((m, k) => {
              const c = m.qids.filter(qid => { const qq = bankById.get(qid); return !!qq && isCorrect(qq, m.answers[qid]) }).length
              return (
                <div key={k} className="rd-mod">
                  <span>{m.section === 'MATH' ? 'Math ' : a.plan?.includes('MATH') ? 'R&W ' : ''}{m.label}{m.route && <span className={`route ${m.route}`}>{m.route === 'hard' ? 'Harder' : 'Easier'}</span>}</span>
                  <b>{c} / {m.qids.length}</b>
                </div>
              )
            })}
          </div>
          <div className="rd-skills">
            {byDomain.map(({ d, skills }) => {
              const c = skills.reduce((n, sk) => n + bySkill.get(sk)!.c, 0), t = skills.reduce((n, sk) => n + bySkill.get(sk)!.n, 0)
              return (
                <div key={d.domain} className="rd-dom">
                  <div className="rd-dom-head"><b>{d.domain}</b><span>{c} / {t} · 오답 {t - c}</span></div>
                  {skills.map(sk => {
                    const v = bySkill.get(sk)!
                    return (
                      <div key={sk} className="rd-skill" title={sk}>
                        <span className="rd-sk-name">{sk}</span>
                        <div className="pbar"><i style={{ width: `${(v.c / v.n) * 100}%` }} /></div>
                        <span className="rd-sk-num">{v.c}/{v.n}</span>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
          <div className="res-actions">
            <div className="row3">
              {aiAvailable && <button className={`pill ai-circle ${useAi ? 'on' : ''}`} title="켜면 Sonnet이 같은 유형·난이도의 새 문제로 바꿔서 풀게 해줘" onClick={() => setUseAi(!useAi)}>AI</button>}
              <button className={`pill ${pickWrong ? 'on' : ''}`} onClick={() => setPickWrong(!pickWrong)}>오답 · {wrong.length}</button>
              <button className={`pill ${pickSlow ? 'on' : ''}`} title={`맞았지만 오래 걸린 문제 (R&W ${slowLimit('RW')}초, Math ${slowLimit('MATH')}초 초과)`} onClick={() => setPickSlow(!pickSlow)}>느린 정답 · {slow.length}</button>
              <button className={`pill ${pickUnsure ? 'on' : ''}`} title="맞았지만 메모(Why & Solution, T & R)를 적어 둔 문제" onClick={() => setPickUnsure(!pickUnsure)}>찜찜한 정답 · {unsure.length}</button>
            </div>
            <button className="pill start" disabled={picked.length === 0} onClick={() => practice(picked, [pickWrong && '오답', pickSlow && '느린 정답', pickUnsure && '찜찜한 정답'].filter(Boolean).join('+'))}>다시 풀기 · {picked.length}</button>
            <button className="pill ghost danger-text" onClick={remove}>기록 삭제</button>
          </div>
          <div className="rd-memo note-box">
            <span className="note-label">이 시험 오답노트</span>
            <NoteEditor value={a.reviewNotes?.[0] ?? ''} html placeholder="전체를 보고 느낀 점 (형광펜도 돼)" onChange={h => saveRecNote(0, h)} />
          </div>
        </div>}
      </div>
    </div>
  )
}
