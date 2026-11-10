import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { fmtClock } from '../lib/attempts'
import { enterFullscreen, exitFullscreen } from '../lib/fullscreen'
import { answerLabel, isCorrect } from '../lib/grading'
import { isSlow } from '../lib/analysis'
import type { Attempt, Notes, QNote, Question } from '../lib/types'
import Annotatable from './Annotatable'
import { useAttemptAnnots } from '../lib/annot'
import DiffBars from './DiffBars'
import { ChoiceBody, Figure, Html, Passage } from './QuestionContent'

interface View { mi: number; idx: number; navOpen: boolean; explain: boolean }
type SetView = (f: (v: View) => View) => void

/** 오답노트: a clean question card in the page (navigable); ⛶ → fullscreen Bluebook review with WHY/T/R notes. */
export default function ReviewRunner({ a }: { a: Attempt }) {
  const { store } = useApp()
  useAttemptAnnots(a.id)
  const [full, setFull] = useState(false)
  const [view, setView] = useState<View>({ mi: 0, idx: 0, navOpen: false, explain: false })
  const [notes, setNotes] = useState<Notes>({})
  const notesRef = useRef<Notes>({}); notesRef.current = notes
  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => { store?.getNotes().then(setNotes) }, [store])

  const saveNote = (qid: string, patch: Partial<QNote>) => {
    const next = { ...notesRef.current, [qid]: { ...(notesRef.current[qid] ?? { at: 0 }), ...patch, at: Date.now() } }
    setNotes(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => { store?.saveNotes(notesRef.current) }, 800)
  }
  useEffect(() => () => { clearTimeout(saveTimer.current); if (store) store.saveNotes(notesRef.current) }, [store])

  const open = () => { setFull(true); enterFullscreen() }
  const close = () => { exitFullscreen(); setFull(false) }
  useEffect(() => {
    if (!full) return
    const onFs = () => { if (!document.fullscreenElement) setFull(false) }   // Esc in Chrome fullscreen → back
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) setFull(false) }
    document.addEventListener('fullscreenchange', onFs); window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('fullscreenchange', onFs); window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [full])

  return (
    <div className="review-box">
      {full
        ? <div className="review-full"><Screen a={a} view={view} setView={setView} onBack={close} notes={notes} saveNote={saveNote} /></div>
        : <SmallCard a={a} view={view} setView={setView} onExpand={open} hasNote={qid => !!(notes[qid]?.why || notes[qid]?.t || notes[qid]?.r)} />}
    </div>
  )
}

function useQ(a: Attempt, view: View) {
  const { bankById } = useApp()
  const mod = a.modules[view.mi]
  const qs = mod.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
  return { mod, qs, q: qs[view.idx] }
}

function nav(a: Attempt, view: View, setView: SetView, qsLen: number) {
  const go = (m: number, i: number) => setView(v => ({ ...v, mi: m, idx: i, explain: false }))
  return {
    go,
    next: () => { if (view.idx < qsLen - 1) go(view.mi, view.idx + 1); else if (view.mi < a.modules.length - 1) go(view.mi + 1, 0) },
    back: () => { if (view.idx > 0) go(view.mi, view.idx - 1); else if (view.mi > 0) go(view.mi - 1, a.modules[view.mi - 1].qids.length - 1) },
    hasNext: view.idx < qsLen - 1 || view.mi < a.modules.length - 1,
    hasBack: view.idx > 0 || view.mi > 0,
  }
}

/** Number grid (green = right, red = wrong, dashed = skipped) with module tabs. */
function Grid({ a, view, setView, onPick }: { a: Attempt; view: View; setView: SetView; onPick?: () => void }) {
  const { mod, qs } = useQ(a, view)
  return (
    <>
      {a.modules.length > 1 && (
        <div className="rv-mods">{a.modules.map((m, k) => (
          <button key={k} className={`pill ${k === view.mi ? 'on' : ''}`} onClick={() => setView(v => ({ ...v, mi: k, idx: 0, explain: false }))}>{m.section === 'MATH' ? 'Math' : 'R&W'} {m.label}</button>
        ))}</div>
      )}
      <div className="navgrid">
        {qs.map((qq, i) => {
          const a2 = mod.answers[qq.id]
          const st = isCorrect(qq, a2) ? (isSlow(qq, mod.timeSpent[qq.id] || 0) ? 'rv-ok rv-slow' : 'rv-ok') : a2 ? 'rv-bad' : 'rv-none'
          return (
            <button key={qq.id} className={`navnum ${st} ${i === view.idx ? 'cur' : ''}`} onClick={() => { setView(v => ({ ...v, idx: i, explain: false })); onPick?.() }}>
              {mod.marked.includes(qq.id) && <span className="flag" />}
              {i + 1}
            </button>
          )
        })}
      </div>
    </>
  )
}

function SmallCard({ a, view, setView, onExpand, hasNote }: { a: Attempt; view: View; setView: SetView; onExpand: () => void; hasNote: (qid: string) => boolean }) {
  const { mod, qs, q } = useQ(a, view)
  const [gridOpen, setGridOpen] = useState(false)
  const n = nav(a, view, setView, qs.length)
  if (!q) return <div className="card sc-card center muted">이 기록의 문제를 문제은행에서 찾을 수 없어.</div>
  const math = q.section === 'MATH'
  const ans = mod.answers[q.id]
  const ok = isCorrect(q, ans)
  const count = math ? (q.choiceImgs?.length ?? 0) : q.choices.length
  return (
    <div className="card sc-card">
      <div className="sc-head">
        <div className="sc-meta"><b>{q.id}</b> · {q.domain} · {q.skill} · <DiffBars d={q.difficulty} /> {q.difficulty}</div>
        <button className="sc-expand" title="전체화면 · 오답노트" onClick={onExpand}>⛶</button>
      </div>
      <div className={`sc-body ${math ? 'math' : ''}`}>
        <div className="sc-pass"><Passage parts={q.passage} native={math} annot={{ k: `r:${a.id}:${q.id}:p`, fb: `t:${a.id}:${q.id}:p` }} /></div>
        <div className="sc-q">
          {q.prompt && <Annotatable k={`r:${a.id}:${q.id}:q`} fb={`t:${a.id}:${q.id}:q`}><p className="prompt"><Html html={q.prompt} /></p></Annotatable>}
          {q.type === 'spr' ? (
            <div className="spr-box">
              <label>Student-produced response</label>
              <div className={`spr-input static ${ok ? 'ok' : 'bad'}`}>{ans || '—'}</div>
              <div className="spr-preview"><span>Correct answer</span><b>{answerLabel(q)}</b></div>
            </div>
          ) : (
            <div className="choices">
              {Array.from({ length: count }, (_, i) => {
                const L = 'ABCD'[i]
                const cls = L === q.answer ? 'sc-right' : L === ans ? 'sc-wrong' : ''
                return <div key={L} className={`choice ${cls}`}><span className="letter">{L}</span><ChoiceBody q={q} i={i} /></div>
              })}
            </div>
          )}
        </div>
      </div>
      <div className="sc-foot">
        <button className="next-btn" disabled={!n.hasBack} onClick={n.back}>‹ Back</button>
        <div className="sc-mid">
          <button className="qnav-btn" onClick={() => setGridOpen(!gridOpen)}>
            {a.modules.length > 1 ? `${mod.section === 'MATH' ? 'Math' : 'R&W'} ${mod.label} · ` : ''}{view.idx + 1} / {qs.length} {gridOpen ? '▴' : '▾'}
          </button>
          <Verdict ok={ok} answered={!!ans} q={q} t={mod.timeSpent[q.id] || 0} />
          {hasNote(q.id) && <span className="note-dot" title="오답노트 있음">✎</span>}
          {gridOpen && <div className="nav-pop sc-pop"><Grid a={a} view={view} setView={setView} onPick={() => setGridOpen(false)} /></div>}
        </div>
        <button className="next-btn" disabled={!n.hasNext} onClick={n.next}>Next ›</button>
      </div>
    </div>
  )
}

function Screen({ a, view, setView, onBack, notes, saveNote }: { a: Attempt; view: View; setView: SetView; onBack: () => void; notes: Notes; saveNote: (qid: string, p: Partial<QNote>) => void }) {
  const { user } = useApp()
  const { mod, qs, q } = useQ(a, view)
  const { mi, idx, navOpen, explain } = view
  const setNavOpen = (b: boolean) => setView(v => ({ ...v, navOpen: b }))
  const setExplain = (b: boolean) => setView(v => ({ ...v, explain: b }))
  const n = nav(a, view, setView, qs.length)
  if (!q) return <div className="center-screen muted">이 기록의 문제를 문제은행에서 찾을 수 없어.</div>
  const math = q.section === 'MATH'
  const secName = math ? 'Math' : 'Reading and Writing'
  const groups = (a.plan ?? []).slice(0, mi + 1).filter((x, i, arr) => i === 0 || x !== arr[i - 1]).length || 1
  const title = a.kind === 'custom' || a.kind === 'retry' ? `${a.title}: ${secName}` : `Section ${groups}, ${mod.label}: ${secName}`
  const ans = mod.answers[q.id]
  const ok = isCorrect(q, ans)
  const right = qs.filter(x => isCorrect(x, mod.answers[x.id])).length
  const count = math ? (q.choiceImgs?.length ?? 0) : q.choices.length
  const note = notes[q.id] ?? { at: 0 }

  return (
    <div className="runner review-mode">
      <header className="r-head">
        <div className="r-left with-back">
          <button className="back-arrow-in" onClick={onBack} title="돌아가기">←</button>
          <div>
            <div className="r-title">{title}</div>
            <span className="r-dir">Directions ▾</span>
          </div>
        </div>
        <div className="r-center">
          <div className="clock">{fmtClock(mod.timeSpent[q.id] || 0)}</div>
          <div className="clock-btns"><span className="mini">이 문제에 쓴 시간</span></div>
        </div>
        <div className="r-right">
          <button className={`tool ${explain ? 'on' : ''}`} onClick={() => setExplain(!explain)}><span className="ico">💡</span>해설</button>
        </div>
      </header>
      <div className="dash" />
      <div className="r-banner">REVIEW · RECORD {a.no} · {mod.label.toUpperCase()} {right} / {qs.length}{mod.route ? ` · ${mod.route === 'hard' ? 'HARDER' : 'EASIER'} MODULE` : ''}</div>
      <main className="r-body" style={{ gridTemplateColumns: `${math ? 58 : 50}% 0px 1fr` }}>
        <section className={`r-pass ${math ? 'math' : ''} vocab-src rv-pass`} data-qid={q.id}>
          <div className="rv-pass-text">
            <Passage parts={q.passage} native={math} annot={{ k: `r:${a.id}:${q.id}:p`, fb: `t:${a.id}:${q.id}:p` }} />
          </div>
          <div className="note-boxes">
            {([['why', 'WHY'], ['t', 'T'], ['r', 'R']] as const).map(([k, label]) => (
              <label key={k} className={`note-box ${k}`}>
                <span className="note-label">{label}</span>
                <textarea value={note[k] ?? ''} placeholder="메모" onChange={e => saveNote(q.id, { [k]: e.target.value })} />
              </label>
            ))}
          </div>
        </section>
        <div className="r-divider" />
        <section className="r-q vocab-src" data-qid={q.id}>
          <div className="qbar">
            <span className="qnum">{idx + 1}</span>
            <span className={`mark ${mod.marked.includes(q.id) ? 'on' : ''}`}><span className="bm" />Mark for Review</span>
            <Verdict ok={ok} answered={!!ans} q={q} t={mod.timeSpent[q.id] || 0} />
          </div>
          <div className="dash thin" />
          {q.prompt && <Annotatable k={`r:${a.id}:${q.id}:q`} fb={`t:${a.id}:${q.id}:q`}><p className="prompt"><Html html={q.prompt} /></p></Annotatable>}
          {q.type === 'spr' ? (
            <div className="spr-box">
              <label>Student-produced response</label>
              <div className={`spr-input static ${ok ? 'ok' : 'bad'}`}>{ans || '—'}</div>
              <div className="spr-preview"><span>Correct answer</span><b>{answerLabel(q)}</b></div>
            </div>
          ) : (
            <Annotatable k={`r:${a.id}:${q.id}:c`} className="choices">
              {Array.from({ length: count }, (_, i) => {
                const L = 'ABCD'[i]
                const cls = L === q.answer ? 'rv-right' : L === ans ? 'rv-wrong' : ''
                return <div key={L} className="choice-row"><div className={`choice ${cls}`}><span className="letter">{L}</span><ChoiceBody q={q} i={i} /></div></div>
              })}
            </Annotatable>
          )}
          {explain && (
            <div className="rationale">
              <div className="ca">Correct Answer: {answerLabel(q)}</div>
              {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
              <Annotatable k={`r:${a.id}:${q.id}:r`} fb={`t:${a.id}:${q.id}:r`}>{q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}</Annotatable>
            </div>
          )}
        </section>
      </main>
      <div className="dash" />
      <footer className="r-foot">
        <div className="r-name">{user?.name}</div>
        <div className="r-mid">
          <button className="qnav-btn" onClick={() => setNavOpen(!navOpen)}>Question {idx + 1} of {qs.length} {navOpen ? '▴' : '▾'}</button>
          {navOpen && (
            <div className="nav-pop">
              <div className="np-head"><b>{title} Questions</b><button className="x" onClick={() => setNavOpen(false)}>×</button></div>
              <div className="legend"><span><i className="lg-ok" />정답</span><span><i className="lg-ok lg-slow" />느린 정답</span><span><i className="lg-bad" />오답</span><span><i className="lg-flag" />For Review</span></div>
              <Grid a={a} view={view} setView={setView} />
            </div>
          )}
        </div>
        <div className="r-actions">
          {n.hasBack && <button className="next-btn" onClick={n.back}>Back</button>}
          {n.hasNext && <button className="next-btn" onClick={n.next}>Next</button>}
        </div>
      </footer>
    </div>
  )
}

/** 정답 / 오답 / 안 품 + time spent (amber when slower than 1.5× the official pace). */
function Verdict({ ok, answered, q, t }: { ok: boolean; answered: boolean; q: Question; t: number }) {
  const slow = isSlow(q, t)
  return (
    <>
      <span className={`verdict-tag ${ok ? 'ok' : 'bad'}`}>{ok ? '정답' : answered ? '오답' : '안 품'}</span>
      <span className={`time-tag ${slow ? 'slow' : ''}`} title={slow ? '권장 속도의 1.5배보다 오래 걸림' : '이 문제에 쓴 시간'}>⏱ {fmtClock(t)}{slow ? ' · 느림' : ''}</span>
    </>
  )
}
