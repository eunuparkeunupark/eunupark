import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { fmtClock } from '../lib/attempts'
import { answerLabel, isCorrect } from '../lib/grading'
import { isSlow } from '../lib/analysis'
import { useAttemptAnnots } from '../lib/annot'
import { aiQuestionFeedback } from '../lib/ai'
import type { Attempt, Notes, QNote, Question } from '../lib/types'
import Annotatable from './Annotatable'
import DiffBars from './DiffBars'
import NoteEditor from './NoteEditor'
import { ChoiceBody, Figure, Html, Passage } from './QuestionContent'

interface View { mi: number; idx: number; explain: boolean }
type SetView = (f: (v: View) => View) => void

/**
 * 오답노트: one wide card — passage + WHY/T/R notes on the left, question/choices/explanation/AI feedback on the right.
 * Everything can be highlighted/underlined (drag-select), including the notes. `side`/`onSide` toggle the analysis panel.
 */
export default function ReviewRunner({ a, side, onSide }: { a: Attempt; side: boolean; onSide: () => void }) {
  const { store, bankById } = useApp()
  useAttemptAnnots(a.id)
  const [view, setView] = useState<View>({ mi: 0, idx: 0, explain: false })
  const [gridOpen, setGridOpen] = useState(false)
  const [notes, setNotes] = useState<Notes>({})
  const [loaded, setLoaded] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiErr, setAiErr] = useState('')
  const notesRef = useRef<Notes>({}); notesRef.current = notes
  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => { store?.getNotes().then(n => { notesRef.current = n; setNotes(n); setLoaded(true) }) }, [store])

  const saveNote = (qid: string, patch: Partial<QNote>, now = false) => {
    const next = { ...notesRef.current, [qid]: { ...(notesRef.current[qid] ?? { at: 0 }), ...patch, at: Date.now() } }
    notesRef.current = next; setNotes(next)
    clearTimeout(saveTimer.current)
    if (now) store?.saveNotes(next)
    else saveTimer.current = window.setTimeout(() => { store?.saveNotes(notesRef.current) }, 800)
  }
  useEffect(() => () => { clearTimeout(saveTimer.current); if (store) store.saveNotes(notesRef.current) }, [store])

  const mod = a.modules[view.mi]
  const qs = mod.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
  const q = qs[view.idx]
  if (!q) return <div className="card sc-card center muted">이 기록의 문제를 문제은행에서 찾을 수 없어.</div>

  const go = (m: number, i: number) => { setView(v => ({ ...v, mi: m, idx: i, explain: false })); setAiErr('') }
  const hasNext = view.idx < qs.length - 1 || view.mi < a.modules.length - 1
  const hasBack = view.idx > 0 || view.mi > 0
  const next = () => { if (view.idx < qs.length - 1) go(view.mi, view.idx + 1); else if (view.mi < a.modules.length - 1) go(view.mi + 1, 0) }
  const back = () => { if (view.idx > 0) go(view.mi, view.idx - 1); else if (view.mi > 0) go(view.mi - 1, a.modules[view.mi - 1].qids.length - 1) }

  const math = q.section === 'MATH'
  const ans = mod.answers[q.id]
  const ok = isCorrect(q, ans)
  const secs = mod.timeSpent[q.id] || 0
  const count = math ? (q.choiceImgs?.length ?? 0) : q.choices.length
  const note = notes[q.id] ?? { at: 0 }
  const hasNote = (id: string) => !!(notes[id]?.why || notes[id]?.t || notes[id]?.r)
  const ak = (area: string) => ({ k: `r:${a.id}:${q.id}:${area}`, fb: `t:${a.id}:${q.id}:${area}` })

  const askAI = async () => {
    setAiBusy(true); setAiErr('')
    try { saveNote(q.id, { ai: await aiQuestionFeedback(q, ans ?? '', secs, store) }, true) }
    catch (e) { setAiErr((e as Error).message) }
    finally { setAiBusy(false) }
  }

  return (
    <div className="card sc-card rv-card">
      <div className="sc-head">
        <div className="sc-meta"><b>{q.id}</b> · {q.domain} · {q.skill} · <DiffBars d={q.difficulty} /> {q.difficulty}</div>
        <div className="rv-tools">
          <button className={`btn sm ${view.explain ? 'primary' : ''}`} onClick={() => setView(v => ({ ...v, explain: !v.explain }))}>💡 해설</button>
          <button className="btn sm" onClick={onSide} title="오른쪽 분석 패널 켜고 끄기">{side ? '분석 끄기 ▸' : '◂ 분석 켜기'}</button>
        </div>
      </div>
      <div className={`sc-body rv-body ${math ? 'math' : ''}`}>
        <section className="sc-pass rv-left vocab-src" data-qid={q.id}>
          <div className="rv-pass-text"><Passage parts={q.passage} native={math} annot={ak('p')} /></div>
          <div className="note-boxes">
            {([['why', 'WHY'], ['t', 'T'], ['r', 'R']] as const).map(([k, label]) => (
              <div key={k} className={`note-box ${k}`}>
                <span className="note-label">{label}</span>
                <NoteEditor key={`${q.id}:${k}:${loaded}`} value={note[k] ?? ''} html={!!note.h} placeholder="메모 (드래그해서 형광펜)" onChange={h => saveNote(q.id, { [k]: h, h: true })} />
              </div>
            ))}
          </div>
        </section>
        <section className="sc-q rv-right vocab-src" data-qid={q.id}>
          {q.prompt && <Annotatable {...ak('q')}><p className="prompt"><Html html={q.prompt} /></p></Annotatable>}
          {q.type === 'spr' ? (
            <div className="spr-box">
              <label>Student-produced response</label>
              <div className={`spr-input static ${ok ? 'ok' : 'bad'}`}>{ans || '—'}</div>
              <div className="spr-preview"><span>Correct answer</span><b>{answerLabel(q)}</b></div>
            </div>
          ) : (() => {
            const rows = Array.from({ length: count }, (_, i) => {
              const L = 'ABCD'[i]
              const cls = L === q.answer ? 'sc-right' : L === ans ? 'sc-wrong' : ''
              return <div key={L} className={`choice ${cls}`}><span className="letter">{L}</span><ChoiceBody q={q} i={i} /></div>
            })
            return math ? <div className="choices">{rows}</div> : <Annotatable {...ak('c')} className="choices">{rows}</Annotatable>
          })()}
          {view.explain && (
            <div className="rationale">
              <div className="ca">Correct Answer: {answerLabel(q)}</div>
              {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
              <Annotatable {...ak('r')}>{q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}</Annotatable>
              {!q.rationale.length && !q.rationaleImg && <span className="muted">해설이 없어.</span>}
            </div>
          )}
          <div className="ai-fb">
            {note.ai ? (
              <>
                <div className="ai-head"><b>🤖 AI 피드백</b><button className="link" disabled={aiBusy} onClick={askAI}>{aiBusy ? '분석 중…' : '다시 분석'}</button></div>
                <div className="ai-text">{note.ai}</div>
              </>
            ) : (
              <button className="btn sm" disabled={aiBusy} onClick={askAI}>{aiBusy ? 'AI가 분석 중… (10~20초)' : ok ? '🤖 AI 해설 받기' : '🤖 AI 피드백 받기'}</button>
            )}
            {aiErr && <div className="error small">{aiErr}</div>}
          </div>
        </section>
      </div>
      <div className="sc-foot">
        <button className="next-btn" disabled={!hasBack} onClick={back}>‹ Back</button>
        <div className="sc-mid">
          <button className="qnav-btn" onClick={() => setGridOpen(!gridOpen)}>
            {a.modules.length > 1 ? `${mod.section === 'MATH' ? 'Math' : 'R&W'} ${mod.label} · ` : ''}{view.idx + 1} / {qs.length} {gridOpen ? '▴' : '▾'}
          </button>
          <Verdict ok={ok} answered={!!ans} q={q} t={secs} />
          {hasNote(q.id) && <span className="note-dot" title="오답노트 있음">✎</span>}
          {gridOpen && <div className="nav-pop sc-pop"><Grid a={a} view={view} setView={setView} onPick={() => setGridOpen(false)} /></div>}
        </div>
        <button className="next-btn" disabled={!hasNext} onClick={next}>Next ›</button>
      </div>
    </div>
  )
}

/** Number grid (green = right, orange ring = slow, red = wrong, dashed = skipped) with module tabs. */
function Grid({ a, view, setView, onPick }: { a: Attempt; view: View; setView: SetView; onPick?: () => void }) {
  const { bankById } = useApp()
  const mod = a.modules[view.mi]
  const qs = mod.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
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
      <div className="legend"><span><i className="lg-ok" />정답</span><span><i className="lg-ok lg-slow" />느린 정답</span><span><i className="lg-bad" />오답</span><span><i className="lg-flag" />For Review</span></div>
    </>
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
