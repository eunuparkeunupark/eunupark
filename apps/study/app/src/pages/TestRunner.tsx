import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { applyAttempt, useApp } from '../lib/app'
import { buildAdaptiveModule2, fmtClock, scoreAttempt } from '../lib/attempts'
import type { Attempt, ModuleState, Question } from '../lib/types'
import { Html, Passage } from '../components/QuestionContent'

type View = 'question' | 'review' | 'transition'

export default function TestRunner() {
  const { id } = useParams()
  const nav = useNavigate()
  const { store, bank, bankById, progress, setProgress, user } = useApp()
  const [a, setA] = useState<Attempt | null>(null)
  const [idx, setIdx] = useState(0)
  const [view, setView] = useState<View>('question')
  const [paused, setPaused] = useState(false)
  const [hideTimer, setHideTimer] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [elim, setElim] = useState(false)
  const [dirOpen, setDirOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [hlMode, setHlMode] = useState(false)
  const [hl, setHl] = useState<Record<string, string>>({})
  const [split, setSplit] = useState(50)
  const [, force] = useState(0)
  const dirty = useRef(false)
  const aRef = useRef<Attempt | null>(null)
  aRef.current = a

  // ---------- load ----------
  useEffect(() => {
    if (!store || !id) return
    store.getAttempt(id).then(found => {
      let x = found
      if (!x) return nav('/')
      if (x.status === 'done') return nav('/records/' + x.id, { replace: true })
      // Non Stop: the clock keeps running while you're away
      if (!x.pausable && x.savedAt) {
        const away = Math.floor((Date.now() - x.savedAt) / 1000)
        x = { ...x, modules: x.modules.map((m, i) => (i === x!.current && m.remainingSec != null ? { ...m, remainingSec: Math.max(1, m.remainingSec - away) } : m)) }
      }
      setA(x)
    })
  }, [store, id, nav])

  const save = useCallback(async () => {
    if (store && aRef.current && dirty.current) { dirty.current = false; await store.saveAttempt({ ...aRef.current, savedAt: Date.now() }) }
  }, [store])

  useEffect(() => {
    const t = setInterval(save, 4000)
    const bu = () => { save() }
    window.addEventListener('beforeunload', bu)
    return () => { clearInterval(t); window.removeEventListener('beforeunload', bu); save() }
  }, [save])

  const mod: ModuleState | null = a ? a.modules[a.current] : null
  const qs: Question[] = mod ? mod.qids.map(q => bankById.get(q)).filter((q): q is Question => !!q) : []
  const q = qs[idx]

  const updateMod = useCallback((fn: (m: ModuleState) => ModuleState) => {
    setA(prev => {
      if (!prev) return prev
      const modules = prev.modules.map((m, i) => (i === prev.current ? fn(m) : m))
      dirty.current = true
      return { ...prev, modules }
    })
  }, [])

  // ---------- finishing ----------
  const finishing = useRef(false)
  const submitModule = useCallback(async () => {
    const cur = aRef.current
    if (!cur || !store || finishing.current) return
    finishing.current = true
    const modules = cur.modules.map((m, i) => (i === cur.current ? { ...m, done: true } : m))
    let next: Attempt = { ...cur, modules }
    if (cur.adaptive && cur.current === 0 && modules.length === 1) {
      const m2 = buildAdaptiveModule2(next, bank, bankById, progress)
      next = { ...next, modules: [...modules, m2] }
    }
    if (next.current + 1 < next.modules.length) {
      next = { ...next, current: next.current + 1 }
      setA(next); await store.saveAttempt(next)
      setIdx(0); setView('transition'); setNavOpen(false)
      finishing.current = false
      return
    }
    const { correct, total } = scoreAttempt(next, bankById)
    next = { ...next, status: 'done', finishedAt: Date.now(), correct, total }
    await store.saveAttempt(next)
    const p = applyAttempt(progress, next, bankById)
    await store.saveProgress(p); setProgress(p)
    dirty.current = false
    nav('/records/' + next.id, { replace: true })
  }, [store, bank, bankById, progress, setProgress, nav])

  // ---------- clock (one stable interval; reads current position from refs) ----------
  const idxRef = useRef(idx); idxRef.current = idx
  const viewRef = useRef(view); viewRef.current = view
  const submitRef = useRef(submitModule); submitRef.current = submitModule
  const loaded = a != null
  useEffect(() => {
    if (!loaded || paused || endOpen) return
    const t = setInterval(() => {
      const cur = aRef.current; if (!cur || viewRef.current === 'transition' || finishing.current) return
      const m = cur.modules[cur.current]
      const qid = m.qids[idxRef.current]
      const onQ = viewRef.current === 'question'
      updateMod(mm => ({
        ...mm,
        timeSpent: onQ && qid ? { ...mm.timeSpent, [qid]: (mm.timeSpent[qid] || 0) + 1 } : mm.timeSpent,
        remainingSec: mm.remainingSec == null ? null : Math.max(0, mm.remainingSec - 1),
      }))
      if (m.remainingSec != null && m.remainingSec <= 1) submitRef.current()
    }, 1000)
    return () => clearInterval(t)
  }, [loaded, paused, endOpen, updateMod])

  // ---------- highlight ----------
  const passageRef = useRef<HTMLDivElement>(null)
  const onPassageMouseUp = () => {
    if (!hlMode || !q || !passageRef.current) return
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) return
    const range = sel.getRangeAt(0)
    if (!passageRef.current.contains(range.commonAncestorContainer)) return
    try {
      const mark = document.createElement('mark')
      mark.appendChild(range.extractContents())
      range.insertNode(mark)
      sel.removeAllRanges()
      setHl(h => ({ ...h, [q.id]: passageRef.current!.innerHTML }))
    } catch { /* ignore complex ranges */ }
  }
  const onPassageClick = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement
    if (t.tagName === 'MARK' && q && passageRef.current && !window.getSelection()?.toString()) {
      t.replaceWith(...Array.from(t.childNodes))
      setHl(h => ({ ...h, [q.id]: passageRef.current!.innerHTML }))
    }
  }

  // ---------- divider drag ----------
  const dragging = useRef(false)
  useEffect(() => {
    const mv = (e: MouseEvent) => { if (dragging.current) setSplit(Math.min(75, Math.max(25, (e.clientX / window.innerWidth) * 100))) }
    const up = () => { dragging.current = false; document.body.classList.remove('dragging') }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
  }, [])

  if (!a || !mod) return <div className="center-screen muted">시험 불러오는 중…</div>
  if (qs.length === 0) return <div className="center-screen muted">이 시험의 문제를 문제은행에서 찾을 수 없어.</div>

  const marked = new Set(mod.marked)
  const sectionTitle = a.kind === 'custom' || a.kind === 'retry'
    ? `${a.title}: Reading and Writing`
    : `Section 1, ${mod.label}: Reading and Writing`
  const remaining = mod.remainingSec
  const lowTime = remaining != null && remaining <= 300

  const choose = (L: string) => {
    if (!q) return
    updateMod(m => {
      const el = (m.eliminated[q.id] || []).filter(x => x !== L)
      return { ...m, answers: { ...m.answers, [q.id]: L }, eliminated: { ...m.eliminated, [q.id]: el } }
    })
  }
  const toggleElim = (L: string) => {
    if (!q) return
    updateMod(m => {
      const cur = m.eliminated[q.id] || []
      const on = cur.includes(L)
      const answers = { ...m.answers }
      if (!on && answers[q.id] === L) delete answers[q.id]
      return { ...m, answers, eliminated: { ...m.eliminated, [q.id]: on ? cur.filter(x => x !== L) : [...cur, L] } }
    })
  }
  const toggleMark = () => q && updateMod(m => ({ ...m, marked: marked.has(q.id) ? m.marked.filter(x => x !== q.id) : [...m.marked, q.id] }))

  const goto = (i: number) => { setIdx(i); setView('question'); setNavOpen(false) }
  const next = () => { if (idx < qs.length - 1) goto(idx + 1); else { setView('review'); setNavOpen(false) } }
  const back = () => { if (view === 'review') setView('question'); else if (idx > 0) goto(idx - 1) }

  const saveExit = async () => { dirty.current = true; await save(); nav('/') }
  const abandon = async () => {
    finishing.current = true; dirty.current = false
    await store!.deleteAttempt(a.id); nav('/')
  }
  /** Stop the test now and keep it in Records as an ended (중단) attempt. */
  const endNow = async () => {
    const cur = aRef.current
    if (!cur || !store || finishing.current) return
    finishing.current = true; dirty.current = false
    const modules = cur.modules.map((m, i) => (i === cur.current ? { ...m, done: true } : m)).filter(m => m.done)
    let next: Attempt = { ...cur, modules }
    const { correct, total } = scoreAttempt(next, bankById)
    next = { ...next, status: 'done', ended: true, finishedAt: Date.now(), correct, total }
    await store.saveAttempt(next)
    const p = applyAttempt(progress, next, bankById, true)
    await store.saveProgress(p); setProgress(p)
    nav('/records/' + next.id, { replace: true })
  }

  const Grid = ({ big }: { big?: boolean }) => (
    <div className={`navgrid ${big ? 'big' : ''}`}>
      {qs.map((qq, i) => {
        const ans = !!mod.answers[qq.id]
        return (
          <button key={qq.id} className={`navnum ${ans ? 'ans' : ''} ${i === idx && view === 'question' ? 'cur' : ''}`} onClick={() => goto(i)}>
            {i === idx && view === 'question' && <span className="pin">📍</span>}
            {marked.has(qq.id) && <span className="flag" />}
            {i + 1}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className="runner" onClick={() => { setDirOpen(false); setMoreOpen(false) }}>
      <header className="r-head">
        <div className="r-left">
          <div className="r-title">{sectionTitle}</div>
          <button className="r-dir" onClick={e => { e.stopPropagation(); setDirOpen(!dirOpen) }}>Directions {dirOpen ? '▴' : '▾'}</button>
          {dirOpen && (
            <div className="dir-pop" onClick={e => e.stopPropagation()}>
              <p>이 섹션은 읽기·쓰기 능력을 평가해. 각 문제에는 하나 이상의 지문(표나 그래프 포함 가능)이 주어져. 지문과 질문을 꼼꼼히 읽고 지문을 근거로 가장 알맞은 답을 고르면 돼.</p>
              <p>모든 문제는 4지선다이고 정답은 하나야.</p>
              <button className="pill" onClick={() => setDirOpen(false)}>Close</button>
            </div>
          )}
        </div>
        <div className="r-center">
          {view === 'transition' ? null : remaining == null ? (
            <div className="clock muted-clock">{fmtClock(Object.values(mod.timeSpent).reduce((s, x) => s + x, 0))}</div>
          ) : (
            <div className={`clock ${lowTime ? 'low' : ''}`}>{hideTimer && !lowTime ? <span className="clock-hidden">⏱</span> : fmtClock(remaining)}</div>
          )}
          <div className="clock-btns">
            {remaining != null && <button className="mini" onClick={() => setHideTimer(!hideTimer)}>{hideTimer ? 'Show' : 'Hide'}</button>}
            {a.pausable && view !== 'transition' && <button className="mini" onClick={() => setPaused(true)}>STOP</button>}
          </div>
        </div>
        <div className="r-right">
          <button className={`tool ${hlMode ? 'on' : ''}`} onClick={() => setHlMode(!hlMode)} title="지문에서 드래그하면 형광펜, 클릭하면 지우기">
            <span className="ico">🖍</span>Highlights &amp; Notes
          </button>
          <button className="tool" onClick={() => { setMoreOpen(false); setEndOpen(true) }}><span className="ico">⏹</span>끝내기</button>
          <div className="more-wrap">
            <button className="tool" onClick={e => { e.stopPropagation(); setMoreOpen(!moreOpen) }}><span className="ico">⋮</span>More</button>
            {moreOpen && (
              <div className="more-pop" onClick={e => e.stopPropagation()}>
                <button onClick={saveExit}>저장하고 나가기</button>
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="dash" />
      <div className="r-banner">{a.title.toUpperCase()} · RECORD {a.no}{mod.route ? ` · ${mod.route === 'hard' ? 'HARDER' : 'EASIER'} MODULE` : ''}</div>

      {view === 'transition' ? (
        <main className="r-transition">
          <h2>{a.modules[a.current - 1]?.label} 완료</h2>
          <p>{mod.label} 시작 준비 됐어. {mod.qids.length}문제{mod.limitSec ? ` · ${Math.round(mod.limitSec / 60)}분` : ''}.</p>
          <button className="next-btn" onClick={() => setView('question')}>Start {mod.label}</button>
        </main>
      ) : view === 'review' ? (
        <main className="r-review">
          <h2>Check Your Work</h2>
          <p>On test day, you won't be able to move on to the next module until time expires. 여기서는 Next를 누르면 이 모듈을 제출해.</p>
          <div className="review-card">
            <div className="rc-head">
              <b>{sectionTitle} Questions</b>
              <div className="legend"><span><i className="lg-un" />Unanswered</span><span><i className="lg-flag" />For Review</span></div>
            </div>
            <Grid big />
          </div>
        </main>
      ) : (
        <main className="r-body" style={{ gridTemplateColumns: `${split}% 0px 1fr` }}>
          <section className={`r-pass vocab-src ${hlMode ? 'hl-on' : ''}`} data-qid={q.id}>
            <div ref={passageRef} onMouseUp={onPassageMouseUp} onClick={onPassageClick}>
              {hl[q.id] ? <div dangerouslySetInnerHTML={{ __html: hl[q.id] }} /> : <Passage parts={q.passage} />}
            </div>
          </section>
          <div className="r-divider"><button onMouseDown={() => { dragging.current = true; document.body.classList.add('dragging') }} onDoubleClick={() => setSplit(50)}>⇔</button></div>
          <section className="r-q vocab-src" data-qid={q.id}>
            <div className="qbar">
              <span className="qnum">{idx + 1}</span>
              <button className={`mark ${marked.has(q.id) ? 'on' : ''}`} onClick={toggleMark}>
                <span className="bm" />Mark for Review
              </button>
              <button className={`abc ${elim ? 'on' : ''}`} onClick={() => setElim(!elim)} title="Answer eliminator">ABC</button>
            </div>
            <div className="dash thin" />
            <p className="prompt"><Html html={q.prompt} /></p>
            <div className="choices">
              {q.choices.map((c, i) => {
                const L = 'ABCD'[i]
                const sel = mod.answers[q.id] === L
                const crossed = (mod.eliminated[q.id] || []).includes(L)
                return (
                  <div key={L} className="choice-row">
                    <button className={`choice ${sel ? 'sel' : ''} ${crossed ? 'crossed' : ''}`} onClick={() => choose(L)}>
                      <span className="letter">{L}</span>
                      <Html html={c} />
                    </button>
                    {elim && (crossed
                      ? <button className="undo" onClick={() => toggleElim(L)}>Undo</button>
                      : <button className="strike" onClick={() => toggleElim(L)} aria-label={`Eliminate ${L}`}><span>{L}</span></button>)}
                  </div>
                )
              })}
            </div>
          </section>
        </main>
      )}

      <div className="dash" />
      <footer className="r-foot">
        <div className="r-name">{user?.name}</div>
        <div className="r-mid">
          {view === 'question' && (
            <button className="qnav-btn" onClick={() => setNavOpen(!navOpen)}>Question {idx + 1} of {qs.length} {navOpen ? '▴' : '▾'}</button>
          )}
          {navOpen && view === 'question' && (
            <div className="nav-pop">
              <div className="np-head"><b>{sectionTitle} Questions</b><button className="x" onClick={() => setNavOpen(false)}>×</button></div>
              <div className="legend"><span>📍 Current</span><span><i className="lg-un" />Unanswered</span><span><i className="lg-flag" />For Review</span></div>
              <Grid />
              <button className="pill review-link" onClick={() => { setView('review'); setNavOpen(false) }}>Go to Review Page</button>
            </div>
          )}
        </div>
        <div className="r-actions">
          {view !== 'transition' && (idx > 0 || view === 'review') && <button className="next-btn" onClick={back}>Back</button>}
          {view === 'question' && <button className="next-btn" onClick={next}>Next</button>}
          {view === 'review' && <button className="next-btn" onClick={() => submitModule()}>Next</button>}
        </div>
      </footer>

      {endOpen && (
        <div className="pause-bg" onClick={() => setEndOpen(false)}>
          <div className="pause end-dlg" onClick={e => e.stopPropagation()}>
            <h3>시험을 끝낼까?</h3>
            <p>지금까지 {a.modules.reduce((s, m) => s + Object.keys(m.answers).length, 0)}문제 답했어. 타이머는 잠시 멈춰 있어.</p>
            <button className="end-opt" onClick={endNow}>
              <b>중단 처리</b><span>지금까지 푼 것만 채점해서 Record에 “중단”으로 남겨. 안 푼 문제는 안 푼거로 그대로 둬.</span>
            </button>
            <button className="end-opt danger" onClick={abandon}>
              <b>삭제</b><span>이 시험을 기록 없이 지워.</span>
            </button>
            <button className="link" onClick={() => setEndOpen(false)}>계속 풀기</button>
          </div>
        </div>
      )}
      {paused && (
        <div className="pause-bg">
          <div className="pause">
            <div className="pause-clock">{remaining != null ? fmtClock(remaining) : '일시정지'}</div>
            <p>일시정지 중이야. 타이머가 멈춰 있어.</p>
            <button className="next-btn" onClick={() => { setPaused(false); force(x => x + 1) }}>Resume</button>
          </div>
        </div>
      )}
    </div>
  )
}
