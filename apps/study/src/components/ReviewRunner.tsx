import { useEffect, useRef, useState } from 'react'
import { toPng } from 'html-to-image'
import { useApp } from '../lib/app'
import { fmtClock } from '../lib/attempts'
import { answerLabel, isCorrect } from '../lib/grading'
import { isSlow } from '../lib/analysis'
import { useAttemptAnnots } from '../lib/annot'
import { useGloss } from '../lib/gloss'
import { aiAvailable, aiRationaleKo, cachedKo, cachedKoData, saveKo } from '../lib/ai'
import type { Attempt, Notes, QNote, Question } from '../lib/types'
import Annotatable from './Annotatable'
import DiffBars from './DiffBars'
import NoteEditor from './NoteEditor'
import KoRationale from './KoRationale'
import PassageKo from './PassageKo'
import QChat from './QChat'
import FsButton from './FsButton'
import { NOTE_FIELDS, noteVal, notePatch } from '../lib/noteFields'
import DrawLayer, { type DrawStore } from './Scratchpad'
import { Calculator } from './MathTools'
import { ChoiceBody, Figure, Html, Passage, choiceCount } from './QuestionContent'

interface View { mi: number; idx: number }
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
type SetView = (f: (v: View) => View) => void

/**
 * 오답노트: one wide card — passage + WHY/T/R notes on the left, question/choices/explanation/AI feedback on the right.
 * Everything can be highlighted/underlined (drag-select), including the notes. `side`/`onSide` toggle the analysis panel.
 */
export default function ReviewRunner({ a, initial, onMove, tabs, onBack, onModify }: { a: Attempt; initial?: { mi: number; idx: number }; onMove?: (p: { mi: number; idx: number }) => void; tabs?: React.ReactNode; onBack?: () => void; onModify?: (mi: number, qid: string, ans: string) => void }) {
  const { store, bankById, words } = useApp()
  useAttemptAnnots(a.id)
  const [view, setView] = useState<View>({ mi: initial?.mi ?? 0, idx: initial?.idx ?? 0 })
  const [gridOpen, setGridOpen] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [sprDraft, setSprDraft] = useState('')
  const [explainMap, setExplainMap] = useState<Record<string, boolean>>({})
  const [calcOpen, setCalcOpen] = useState(false)
  const [calcSlot, setCalcSlot] = useState<HTMLDivElement | null>(null)
  const [paperFor, setPaperFor] = useState<string | null>(null)
  const drawStore = useRef<DrawStore>(new Map())
  const [paperH, setPaperH] = useState(() => { try { return Number(localStorage.getItem('ws-paper-h2')) || 280 } catch { return 369 } })
  const paperHRef = useRef(paperH); paperHRef.current = paperH
  const dragPaper = (e: React.MouseEvent) => {
    e.preventDefault()
    const y0 = e.clientY, h0 = paperHRef.current
    const mv = (ev: MouseEvent) => setPaperH(Math.max(140, Math.min(Math.round(window.innerHeight * 0.7), h0 + (y0 - ev.clientY))))
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); try { localStorage.setItem('ws-paper-h2', String(paperHRef.current)) } catch { /* ignore */ } }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  // wrong answers: translate the explanation ahead of time (3 at a time, cached on this device)
  useEffect(() => {
    if (!aiAvailable) return
    let off = false
    const todo: Question[] = []
    for (const m of a.modules) for (const id of m.qids) {
      const qq = bankById.get(id), ans = m.answers[id]
      if (qq && ans && !isCorrect(qq, ans) && (qq.rationale.length || qq.rationaleImg) && !cachedKoData(id)) todo.push(qq)
    }
    const worker = async () => {
      for (let qq = todo.shift(); qq && !off; qq = todo.shift()) {
        try { saveKo(qq.id, await aiRationaleKo(qq, store)) } catch { /* the explanation box retries when opened */ }
      }
    }
    void Promise.all([worker(), worker(), worker()])
    return () => { off = true }
  }, [a.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [notes, setNotes] = useState<Notes>({})
  const [loaded, setLoaded] = useState(false)
  const notesRef = useRef<Notes>({}); notesRef.current = notes
  const saveTimer = useRef<number | undefined>(undefined)
  // image capture (hidden sheet → PNG)
  const [cap, setCap] = useState(false)
  const [capErr, setCapErr] = useState('')
  const capRef = useRef<HTMLDivElement>(null)
  const capName = useRef('question')
  useEffect(() => {
    if (!cap) return
    let off = false
    ;(async () => {
      try {
        await sleep(100)
        const el = capRef.current; if (!el) return
        for (let i = 0; i < 40; i++) {
          const pending = el.querySelector('.figure-loading') || [...el.querySelectorAll('img')].some(im => !im.complete)
          if (!pending) break
          await sleep(150)
        }
        const url = await toPng(el, { pixelRatio: 2, backgroundColor: '#ffffff' })
        const a = document.createElement('a'); a.href = url; a.download = `${capName.current}.png`; a.click()
      } catch (e) { if (!off) setCapErr('이미지를 만들지 못했어: ' + (e as Error).message) }
      finally { if (!off) setCap(false) }
    })()
    return () => { off = true }
  }, [cap])
  useEffect(() => { store?.getNotes().then(n => { notesRef.current = n; setNotes(n); setLoaded(true) }) }, [store])

  const saveNote = (qid: string, patch: Partial<QNote>, now = false) => {
    const next = { ...notesRef.current, [qid]: { ...(notesRef.current[qid] ?? { at: 0 }), ...patch, at: Date.now() } }
    notesRef.current = next; setNotes(next)
    clearTimeout(saveTimer.current)
    if (now) store?.saveNotes(next)
    else saveTimer.current = window.setTimeout(() => { store?.saveNotes(notesRef.current) }, 800)
  }
  useEffect(() => () => { clearTimeout(saveTimer.current); if (store) store.saveNotes(notesRef.current) }, [store])

  const navRef = useRef<{ back: () => void; next: () => void }>({ back: () => {}, next: () => {} })
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      if (e.key === 'ArrowRight') navRef.current.next()
      if (e.key === 'ArrowLeft') navRef.current.back()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])

  const passRef = useRef<HTMLDivElement>(null)
  useGloss(passRef, words, `${view.mi}:${view.idx}`)
  const choicesRef = useRef<HTMLDivElement>(null)
  useGloss(choicesRef, words, `${view.mi}:${view.idx}`)
  const mod = a.modules[view.mi]
  const qs = mod.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
  const q = qs[view.idx]
  if (!q) return <div className="card sc-card center muted">이 기록의 문제를 문제은행에서 찾을 수 없어.</div>

  const go = (m: number, i: number) => { setView(v => ({ ...v, mi: m, idx: i })); onMove?.({ mi: m, idx: i }) }
  const hasNext = view.idx < qs.length - 1 || view.mi < a.modules.length - 1
  const hasBack = view.idx > 0 || view.mi > 0
  const next = () => { if (view.idx < qs.length - 1) go(view.mi, view.idx + 1); else if (view.mi < a.modules.length - 1) go(view.mi + 1, 0) }
  const back = () => { if (view.idx > 0) go(view.mi, view.idx - 1); else if (view.mi > 0) go(view.mi - 1, a.modules[view.mi - 1].qids.length - 1) }

  navRef.current = { back: () => { if (hasBack) back() }, next: () => { if (hasNext) next() } }
  const math = q.section === 'MATH'
  const ans = mod.answers[q.id]
  const ok = isCorrect(q, ans)
  const open = explainMap[q.id] ?? (!!ans && !ok)
  const paperOn = math && paperFor === q.id
  const calcOn = calcOpen && math
  const secs = mod.timeSpent[q.id] || 0
  const count = choiceCount(q)
  const note = notes[q.id] ?? { at: 0 }
  const hasNote = (id: string) => !!(notes[id]?.why || noteVal(notes[id], 'tr'))
  const ak = (area: string) => ({ k: `r:${a.id}:${q.id}:${area}`, fb: `t:${a.id}:${q.id}:${area}` })

  return (
    <div className="card sc-card rv-card pg-card">
      <button className="pg-arrow left" disabled={!hasBack} onClick={back} title="이전 문제 (←)" aria-label="이전 문제"><svg viewBox="0 0 16 28" aria-hidden="true"><polygon points="16,0 0,14 16,28" /></svg></button>
      <button className="pg-arrow right" disabled={!hasNext} onClick={next} title="다음 문제 (→)" aria-label="다음 문제"><svg viewBox="0 0 16 28" aria-hidden="true"><polygon points="0,0 16,14 0,28" /></svg></button>
      <div className="sc-head">
        {tabs && <div className="rv-tabs">{tabs}</div>}
        {onBack && <button className="btn sm rv-back" onClick={onBack} title="Analytics로 돌아가기" aria-label="Analytics로 돌아가기"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 2 4 8l6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
        <div className="sc-meta">{mod.marked.includes(q.id) && <span className="rv-mark" title="Mark for Review"><svg className="bm" viewBox="0 0 12 16" width="12" height="16" aria-hidden="true"><path d="M1.4 1.4h9.2v12.8L6 10.9l-4.6 3.3z" /></svg>Marked</span>}{q.ai && <span className="ai-badge" title={`AI가 ${q.ai.from} 문제를 본떠 만든 문제`}>AI</span>}<b>{q.id}</b> · {q.domain} · {q.skill} · <DiffBars d={q.difficulty} /> {q.difficulty}</div>
        <div className="rv-tools">
          {math && <button className={`btn sm ${calcOn ? 'primary' : ''}`} onClick={() => setCalcOpen(!calcOpen)}>Calculator</button>}
          {math && <button className={`btn sm ${paperOn ? 'primary' : ''}`} onClick={() => setPaperFor(paperOn ? null : q.id)}>Draw</button>}
          {onModify && <button className={`btn sm ${editing === q.id ? 'primary' : ''}`} title="제출한 답을 고쳐. 맞는 답으로 고치면 오답으로 안 세" onClick={() => setEditing(editing === q.id ? null : q.id)}>{editing === q.id ? 'Done' : 'Modify'}</button>}
          <FsButton />
        </div>
      </div>
      <div className={`sc-body rv-body ${math ? 'math' : ''} ${calcOn ? 'with-calc' : ''}`}>
        {calcOn && <aside className="rv-calc"><div className="calc-slot" ref={setCalcSlot} /></aside>}
        <section className="sc-pass rv-left vocab-src" data-qid={q.id}>
          <div className="rv-pass-text"><div ref={passRef}><Passage parts={q.passage} native={math} annot={ak('p')} /></div><PassageKo key={q.id} q={q} /></div>
          {paperOn ? (
            <>
              <div className="note-resize" onMouseDown={dragPaper} onDoubleClick={() => setPaperH(280)} title="위아래로 끌어서 그림칸 크기 조절 (더블클릭: 기본 크기)"><i /></div>
              <div className="paper-pane" style={{ height: paperH }}><DrawLayer qid={q.id} store={drawStore} /></div>
            </>
          ) : (
            <div className="note-boxes">
              {NOTE_FIELDS.map(([k, label]) => (
                <div key={k} className={`note-box ${k}`}>
                  <span className="note-label">{label}</span>
                  <NoteEditor key={`${q.id}:${k}:${loaded}`} value={noteVal(note, k)} html={!!note.h} placeholder="메모 (드래그해서 형광펜)" onChange={h => saveNote(q.id, notePatch(k, h))} />
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="sc-q rv-col-right vocab-src" data-qid={q.id}>
          {q.prompt && <Annotatable {...ak('q')}><p className="prompt"><Html html={q.prompt} /></p></Annotatable>}
          {q.type === 'spr' ? (
            <div className="spr-box">
              <label>Student-produced response</label>
              {editing === q.id
                ? <div className="modify-spr"><input className="spr-input" value={sprDraft} placeholder={ans || '답 입력'} onChange={e => setSprDraft(e.target.value)} /><button className="btn sm primary" disabled={!sprDraft.trim()} onClick={() => { onModify?.(view.mi, q.id, sprDraft.trim()); setSprDraft('') }}>저장</button></div>
                : <div className={`spr-input static ${ok ? 'ok' : 'bad'}`}>{ans || '—'}</div>}
              <div className="spr-preview"><span>Correct answer</span><b>{answerLabel(q)}</b></div>
            </div>
          ) : (() => {
            const rows = Array.from({ length: count }, (_, i) => {
              const L = 'ABCD'[i]
              const cls = L === q.answer ? 'sc-right' : L === ans ? 'sc-wrong' : ''
              if (editing === q.id) return <div key={L} role="button" tabIndex={0} className={`choice editable ${L === ans ? 'sel' : ''}`} onClick={() => onModify?.(view.mi, q.id, L)}><span className="letter">{L}</span><ChoiceBody q={q} i={i} /></div>
              return <div key={L} className={`choice ${cls}`}><span className="letter">{L}</span><ChoiceBody q={q} i={i} /></div>
            })
            if (editing === q.id) return <div><div className="modify-hint">바꿀 답을 눌러. 정답으로 고치면 오답으로 세지 않아. 다 고쳤으면 Done.</div><div className="choices">{rows}</div></div>
            return <div ref={choicesRef}>{math ? <div className="choices">{rows}</div> : <Annotatable {...ak('c')} className="choices">{rows}</Annotatable>}</div>
          })()}
          {!math && <PassageKo key={'c' + q.id} q={q} kind="choices" />}
          <div className="rv-commentary-bar">
            <button className={`btn sm ${open ? 'primary' : ''}`} onClick={() => setExplainMap(m => ({ ...m, [q.id]: !open }))}>Commentary</button>
          </div>
          {open && (
            <div className="rationale">
              <div className="ca">Correct Answer: {answerLabel(q)}</div>
              {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
              <KoRationale q={q}><Annotatable {...ak('r')}>{q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}</Annotatable></KoRationale>
              {!q.rationale.length && !q.rationaleImg && <span className="muted">해설이 없어.</span>}
            </div>
          )}
          {open && <QChat key={q.id} q={q} mine={ans ?? ''} secs={secs} />}
        </section>
      </div>
      <Calculator open={calcOn} slot={calcSlot} />
      {capErr && <div className="error small cap-err">{capErr}</div>}
      <div className="sc-foot">
        <div className="sc-mid">
          <button className="foot-arrow" disabled={!hasBack} onClick={back} title="이전 문제 (←)" aria-label="이전 문제"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 2 4 8l6 6" /></svg></button>
          <button className="qnav-btn" onClick={() => setGridOpen(!gridOpen)}>
            {a.modules.length > 1 ? `${mod.section === 'MATH' ? 'Math' : 'R&W'} ${mod.label} · ` : ''}{view.idx + 1} / {qs.length} {gridOpen ? '▴' : '▾'}
          </button>
          <button className="foot-arrow" disabled={!hasNext} onClick={next} title="다음 문제 (→)" aria-label="다음 문제"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 2 6 6-6 6" /></svg></button>
          <Verdict ok={ok} answered={!!ans} q={q} t={secs} />
          {hasNote(q.id) && <span className="note-dot" title="오답노트 있음">✎</span>}
          {gridOpen && <div className="nav-pop sc-pop"><Grid a={a} view={view} setView={setView} onPick={() => setGridOpen(false)} onMove={onMove} /></div>}
        </div>
      </div>
      {cap && (
        <div className="cap-wrap" aria-hidden="true">
          <div className="cap-sheet" ref={capRef}>
            <div className="cap-head">
              <span><b>{q.id}</b> · {q.domain} · {q.skill} · {q.difficulty}</span>
              <span className="cap-verdict">{a.title} · 내 답 {ans || '—'} · 정답 {answerLabel(q)} · {ok ? '정답' : ans ? '오답' : '안 품'} · ⏱ {fmtClock(secs)}</span>
            </div>
            <div className="cap-cols">
              <div className="cap-left">
                <Passage parts={q.passage} native={math} annot={ak('p')} />
                {NOTE_FIELDS.some(([k]) => noteVal(note, k)) && (
                  <div className="cap-notes">
                    {NOTE_FIELDS.filter(([k]) => noteVal(note, k)).map(([k, label]) => (
                      <div key={k} className={`note-box ${k}`}>
                        <span className="note-label">{label}</span>
                        <div className="note-edit" dangerouslySetInnerHTML={{ __html: note.h ? noteVal(note, k) : esc(noteVal(note, k)) }} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="cap-right sc-q">
                {q.prompt && <Annotatable {...ak('q')}><p className="prompt"><Html html={q.prompt} /></p></Annotatable>}
                {q.type === 'spr' ? (
                  <div className="spr-box">
                    <div className={`spr-input static ${ok ? 'ok' : 'bad'}`}>내 답: {ans || '—'}</div>
                    <div className="spr-preview"><span>Correct answer</span><b>{answerLabel(q)}</b></div>
                  </div>
                ) : (
                  <div className="choices">
                    {Array.from({ length: count }, (_, i) => {
                      const L = 'ABCD'[i]
                      const cls = L === q.answer ? 'sc-right' : L === ans ? 'sc-wrong' : ''
                      return <div key={L} className={`choice ${cls}`}><span className="letter">{L}</span><ChoiceBody q={q} i={i} />{L === ans && <span className="cap-mine">내 답</span>}</div>
                    })}
                  </div>
                )}
                <div className="rationale">
                  <div className="ca">Correct Answer: {answerLabel(q)}</div>
                  {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
                  {cachedKo(q.id) ? <div className="ko-box"><div className="ko-text">{cachedKo(q.id)}</div></div> : <Annotatable {...ak('r')}>{q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}</Annotatable>}
                </div>
                {note.ai && <div className="ai-fb"><div className="ai-head"><b>🤖 AI 피드백</b></div><div className="ai-text">{note.ai}</div></div>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** Number grid (green = right, orange ring = slow, red = wrong, dashed = skipped) with module tabs. */
function Grid({ a, view, setView, onPick, onMove }: { a: Attempt; view: View; setView: SetView; onPick?: () => void; onMove?: (p: { mi: number; idx: number }) => void }) {
  const { bankById } = useApp()
  const mod = a.modules[view.mi]
  const qs = mod.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
  return (
    <>
      {a.modules.length > 1 && (
        <div className="rv-mods">{a.modules.map((m, k) => (
          <button key={k} className={`pill ${k === view.mi ? 'on' : ''}`} onClick={() => { setView(v => ({ ...v, mi: k, idx: 0 })); onMove?.({ mi: k, idx: 0 }) }}>{m.section === 'MATH' ? 'Math' : 'R&W'} {m.label}</button>
        ))}</div>
      )}
      <div className="navgrid">
        {qs.map((qq, i) => {
          const a2 = mod.answers[qq.id]
          const st = isCorrect(qq, a2) ? (isSlow(qq, mod.timeSpent[qq.id] || 0) ? 'rv-ok rv-slow' : 'rv-ok') : a2 ? 'rv-bad' : 'rv-none'
          return (
            <button key={qq.id} className={`navnum ${st} ${i === view.idx ? 'cur' : ''}`} onClick={() => { setView(v => ({ ...v, idx: i })); onMove?.({ mi: view.mi, idx: i }); onPick?.() }}>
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
