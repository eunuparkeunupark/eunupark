import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../lib/app'
import { buildNextModule, fmtClock, scoreAttempt, switchMode } from '../lib/attempts'
import type { Attempt, ModuleState, Question } from '../lib/types'
import { ChoiceBody, Figure, Html, Passage, choiceCount } from '../components/QuestionContent'
import Annotatable from '../components/Annotatable'
import KoRationale from '../components/KoRationale'
import NotesBoxes from '../components/NotesBoxes'
import { useAttemptAnnots } from '../lib/annot'
import { useGloss } from '../lib/gloss'
import { answerLabel, isCorrect } from '../lib/grading'
import { Calculator, ReferenceSheet } from '../components/MathTools'
import DrawLayer, { type DrawStore } from '../components/Scratchpad'
import { enterFullscreen, exitFullscreen } from '../lib/fullscreen'
import AiOverlay from '../components/AiOverlay'
import { aiEligible, aiSwap } from '../lib/aiGen'

type View = 'question' | 'review' | 'transition'

export default function TestRunner() {
  const { id } = useParams()
  const nav = useNavigate()
  const { store, bank, bankById, progress, user, recomputeProgress, words, addAiQuestions } = useApp()
  const [gen, setGen] = useState<{ done: number; total: number } | null>(null)
  const [a, setA] = useState<Attempt | null>(null)
  useAttemptAnnots(id)
  const [idx, setIdx] = useState(0)
  const [view, setView] = useState<View>('question')
  const [paused, setPaused] = useState(false)
  const [hideTimer, setHideTimer] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const [elim, setElim] = useState(false)
  const [dirOpen, setDirOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [calcOpen, setCalcOpen] = useState(false)
  const [calcSlot, setCalcSlot] = useState<HTMLDivElement | null>(null)
  const [qz, setQzState] = useState(() => { try { return Number(localStorage.getItem('ws-q-zoom')) || 1 } catch { return 1 } })
  const setQz = (v: number) => { setQzState(v); try { localStorage.setItem('ws-q-zoom', String(v)) } catch { /* ignore */ } }
  const drawStore = useRef<DrawStore>(new Map())
  const [paperOpen, setPaperOpen] = useState(false)
  const [flipFor, setFlipFor] = useState<string | null>(null)
  const [showExp, setShowExp] = useState(false)
  const [refOpen, setRefOpen] = useState(false)
  const [fs, setFs] = useState(!!document.fullscreenElement)
  useEffect(() => { const f = () => setFs(!!document.fullscreenElement); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])
  const [split, setSplit] = useState(50)
  const passRef = useRef<HTMLElement>(null)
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
      if (x.status === 'done') return nav('/test/records/' + x.id, { replace: true })
      // Non Stop: the clock keeps running while you're away
      if (!x.pausable && x.savedAt) {
        const away = Math.floor((Date.now() - x.savedAt) / 1000)
        x = { ...x, modules: x.modules.map((m, i) => (i === x!.current && m.remainingSec != null ? { ...m, remainingSec: Math.max(1, m.remainingSec - away) } : m)) }
      }
      setA(x)
      const m = x.modules[x.current]
      const first = m.qids.findIndex(qid => !m.answers[qid])
      if (first > 0) setIdx(first)
      // came back before starting Math in a Full Test: show the break screen again (it has "여기서 끝내기")
      if (rwOnlyPoint(x) && Object.keys(m.answers).length === 0 && Object.values(m.timeSpent).every(t => !t)) setView('transition')
    })
  }, [store, id, nav])

  // Full Test: R&W and Math are scored separately, so after R&W Module 2 you can stop and get an R&W score (/800)
  const endAfterRW = async () => {
    const cur = aRef.current
    if (!cur || !store || !rwOnlyPoint(cur)) return
    if (!confirm('Math는 건너뛰고 R&W만 채점할까? R&W 800점 만점으로 점수가 나와.')) return
    const rw = cur.modules.slice(0, cur.current).map(m => ({ ...m, done: true }))
    let next: Attempt = { ...cur, kind: 'rw', title: 'R&W Test (Full에서 R&W만)', modules: rw, current: rw.length - 1, plan: ['RW', 'RW'], status: 'done', ended: undefined, finishedAt: Date.now() }
    const { correct, total } = scoreAttempt(next, bankById)
    next = { ...next, correct, total }
    dirty.current = false
    await store.saveAttempt(next)
    await recomputeProgress()
    nav('/test/records/' + next.id, { replace: true })
  }

  // AI note from the screen that made this test (Math kept, AI unavailable …), and:
  // tests already in progress: AI-made Math questions you haven't answered go back to the original question
  const [aiNote, setAiNote] = useState(() => { try { const v = sessionStorage.getItem('ws-ai-note') ?? ''; sessionStorage.removeItem('ws-ai-note'); return v } catch { return '' } })
  const aiFixed = useRef('')
  useEffect(() => {
    const cur = a
    if (!cur || !store || aiFixed.current === cur.id || bankById.size === 0) return
    aiFixed.current = cur.id
    let n = 0
    const modules = cur.modules.map((m, i) => {
      if (i < cur.current || m.done) return m
      const qids = m.qids.map(id => {
        const q = bankById.get(id)
        if (!q?.ai || q.section !== 'MATH' || m.answers[id] || !bankById.has(q.ai.from) || m.qids.includes(q.ai.from)) return id
        n++; return q.ai.from
      })
      return n ? { ...m, qids } : m
    })
    if (!n) return
    const next = { ...cur, modules }
    setA(next); void store.saveAttempt({ ...next, savedAt: Date.now() })
    setAiNote(t => [t, `AI가 만든 Math ${n}문제를 원래 문제로 바꿨어`].filter(Boolean).join(' · '))
  }, [a, store, bankById])
  useEffect(() => { if (!aiNote) return; const t = setTimeout(() => setAiNote(''), 8000); return () => clearTimeout(t) }, [aiNote])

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
  useGloss(passRef, words, `${q?.id}:${view}:${a?.current}`)
  const choicesRef = useRef<HTMLDivElement>(null)
  useGloss(choicesRef, words, `${q?.id}:${view}:${a?.current}`)
  const isMathMod = (mod?.section ?? q?.section) === 'MATH'
  useEffect(() => { setSplit(isMathMod ? 72 : 58) }, [isMathMod])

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
    const plan = cur.plan ?? (cur.adaptive ? (['RW', 'RW'] as const) : undefined)
    if (plan && cur.current + 1 < plan.length && modules.length === cur.current + 1) {
      let nm = buildNextModule({ ...next, plan: [...plan] }, bank, bankById, progress)
      if (cur.ai && nm.qids.length) {
        // AI test: the next module is made of look-alikes too (R&W only; Math or no AI → the original questions)
        const qs = nm.qids.map(id => bankById.get(id)).filter((x): x is Question => !!x)
        if (qs.some(aiEligible)) nm = { ...nm, qids: (await aiSwap(qs, store, addAiQuestions, (d, t) => setGen({ done: d, total: t }))).list.map(x => x.id) }
        setGen(null)
      }
      if (nm.qids.length === 0) { finishing.current = false; alert('다음 모듈에 쓸 문제가 문제은행에 없어. 지금까지 푼 걸로 끝낼게.') }
      else next = { ...next, plan: [...plan], modules: [...modules, nm] }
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
    await recomputeProgress()
    dirty.current = false
    nav('/test/records/' + next.id, { replace: true })
  }, [store, bank, bankById, progress, recomputeProgress, nav])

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
        timeSpent: onQ && qid && !(cur.mode === 'tutor' && (mm.checked ?? []).includes(qid)) ? { ...mm.timeSpent, [qid]: (mm.timeSpent[qid] || 0) + 1 } : mm.timeSpent,
        remainingSec: mm.remainingSec == null ? null : Math.max(0, mm.remainingSec - 1),
      }))
      if (m.remainingSec != null && m.remainingSec <= 1) submitRef.current()
    }, 1000)
    return () => clearInterval(t)
  }, [loaded, paused, endOpen, updateMod])

  // ---------- divider drag ----------
  const dragging = useRef<'pass' | 'calc' | null>(null)
  const calcOnRef = useRef(false)
  const [calcPct, setCalcPct] = useState(() => { try { return Number(localStorage.getItem('ws-calc-pct')) || 23 } catch { return 23 } })
  const calcPctRef = useRef(calcPct); calcPctRef.current = calcPct
  useEffect(() => {
    const mv = (e: MouseEvent) => {
      const x = (e.clientX / window.innerWidth) * 100
      if (dragging.current === 'calc') setCalcPct(Math.min(40, Math.max(14, x)))
      else if (dragging.current === 'pass') { const c = calcOnRef.current ? calcPctRef.current : 0; setSplit(Math.min(82, Math.max(25, ((x - c) / (100 - c)) * 100))) }
    }
    const up = () => {
      if (dragging.current === 'calc') { try { localStorage.setItem('ws-calc-pct', String(calcPctRef.current)) } catch { /* ignore */ } }
      dragging.current = null; document.body.classList.remove('dragging')
    }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
  }, [])

  if (!a || !mod) return <div className="center-screen muted">시험 불러오는 중…</div>
  if (qs.length === 0) return <div className="center-screen muted">이 시험의 문제를 문제은행에서 찾을 수 없어.</div>

  const marked = new Set(mod.marked)
  const mathMod = (mod.section ?? q?.section) === 'MATH'
  const calcOn = calcOpen && mathMod
  calcOnRef.current = calcOn
  const secName = mathMod ? 'Math' : 'Reading and Writing'
  const groups = (a.plan ?? []).slice(0, a.current + 1).filter((x, i, arr) => i === 0 || x !== arr[i - 1]).length || 1
  const sectionTitle = a.kind === 'custom' || a.kind === 'retry'
    ? `${a.title}: ${secName}`
    : `Section ${groups}, ${mod.label}: ${secName}`
  const isSpr = q?.type === 'spr'
  const tutor = a.mode === 'tutor'
  const revealed = tutor && !!q && (mod.checked ?? []).includes(q.id)
  const canvasVisible = mathMod && (revealed ? flipFor === q?.id : paperOpen)
  const remaining = mod.remainingSec
  const lowTime = remaining != null && remaining <= 300

  const reveal = () => q && updateMod(m => ({ ...m, checked: [...new Set([...(m.checked ?? []), q.id])] }))
  const choose = (L: string) => {
    if (!q || revealed) return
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

  const setSpr = (v: string) => {
    if (!q) return
    const clean = v.replace(/[^0-9./\-−]/g, '').replace(/−/g, '-').slice(0, 7)
    updateMod(m => {
      const answers = { ...m.answers }
      if (clean) answers[q.id] = clean; else delete answers[q.id]
      return { ...m, answers }
    })
  }

  const goto = (i: number) => { setIdx(i); setView('question'); setNavOpen(false); setShowExp(false) }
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
    await recomputeProgress()
    nav('/test/records/' + next.id, { replace: true })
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
      {aiNote && <div className="ai-note" onClick={() => setAiNote('')}>{aiNote}</div>}
      <header className="r-head">
        <div className="r-left">
          <div className="r-title-row">
            <div className="r-title">{sectionTitle}</div>
            <button className={`mode-switch ${tutor ? 'tutor' : ''}`} title={tutor ? '일반 시험(시간 제한)으로 바꾸기' : 'Tutor(시간 제한 없음, 제출하면 바로 정답)로 바꾸기'} onClick={() => {
              const to = tutor ? 'test' : 'tutor'
              if (!confirm(to === 'tutor' ? 'Tutor로 바꿀까? 이 모듈의 시간 제한이 없어지고, 제출하면 바로 정답과 해설이 보여.' : '일반 시험으로 바꿀까? 이 모듈에 시간 제한이 다시 생겨 (이미 쓴 시간은 빼고 남은 시간으로).')) return
              const next = switchMode(a, to)
              setA(next); aRef.current = next; void store?.saveAttempt({ ...next, savedAt: Date.now() })
            }}>{tutor ? 'Tutor' : 'Test'} ⇄</button>
            {view === 'question' && <div className="qz-ctl" title="문제 글자 크기">
                <button onClick={() => setQz(Math.max(0.7, +(qz - 0.1).toFixed(1)))} disabled={qz <= 0.7}>A−</button>
                <button className="qz-v" onClick={() => setQz(1)} title="100%로">{`${Math.round(qz * 100)}%`}</button>
                <button onClick={() => setQz(Math.min(2.5, +(qz + 0.1).toFixed(1)))} disabled={qz >= 2.5}>A+</button>
              </div>}
          </div>
          <button className="r-dir" onClick={e => { e.stopPropagation(); setDirOpen(!dirOpen) }}>Directions {dirOpen ? '▴' : '▾'}</button>
          {dirOpen && (
            <div className="dir-pop" onClick={e => e.stopPropagation()}>
              {mathMod ? (
                <>
                  <p>이 섹션은 수학 능력을 평가해. 문제는 4지선다이거나 직접 답을 쓰는 주관식(Student-produced response)이야. 계산기는 언제든 쓸 수 있고, 공식은 Reference에서 볼 수 있어.</p>
                  <p>주관식은 분수(3/17)나 소수(.1764, -2.5)로 쓰면 돼. 숫자·소수점·분수선·마이너스만 입력되고, 최대 5자(마이너스 있으면 6자)야.</p>
                </>
              ) : (
                <>
                  <p>이 섹션은 읽기·쓰기 능력을 평가해. 각 문제에는 하나 이상의 지문(표나 그래프 포함 가능)이 주어져. 지문과 질문을 꼼꼼히 읽고 지문을 근거로 가장 알맞은 답을 고르면 돼.</p>
                  <p>모든 문제는 4지선다이고 정답은 하나야.</p>
                </>
              )}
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
            {a.pausable && view !== 'transition' && (
              <button className="mini" title="일시정지" onClick={() => setPaused(true)}>STOP</button>
            )}
          </div>
        </div>
        <div className="r-right">
          {mathMod ? (
            <>
              <button className={`tool ${calcOpen ? 'on' : ''}`} onClick={e => { e.stopPropagation(); setCalcOpen(!calcOpen) }}><span className="ico"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="2.5" y="1.5" width="11" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" /><rect x="4.5" y="3.5" width="7" height="2.4" rx=".6" fill="currentColor" /><g fill="currentColor"><circle cx="5.5" cy="8.6" r=".9" /><circle cx="8" cy="8.6" r=".9" /><circle cx="10.5" cy="8.6" r=".9" /><circle cx="5.5" cy="11.4" r=".9" /><circle cx="8" cy="11.4" r=".9" /><circle cx="10.5" cy="11.4" r=".9" /></g></svg></span>Calculator</button>
              <button className={`tool ${canvasVisible ? 'on' : ''}`} title="그림칸 켜기/끄기 (연필·지우개)" onClick={e => { e.stopPropagation(); if (revealed) setFlipFor(flipFor === q?.id ? null : q?.id ?? null); else setPaperOpen(!paperOpen) }}><span className="ico"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.5 13.5l.8-3.2 7.6-7.6a1.5 1.5 0 012.1 0l.3.3a1.5 1.5 0 010 2.1L5.7 12.7l-3.2.8z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="M9.5 4.2l2.3 2.3" stroke="currentColor" strokeWidth="1.4" /></svg></span>Draw</button>
              <button className="tool" onClick={e => { e.stopPropagation(); setRefOpen(true) }}><span className="ico">∑</span>Reference</button>
              <button className="tool" title="모르는 단어를 Mathematics 단어장에 추가" onClick={e => { e.stopPropagation(); const w = prompt('Mathematics 단어장에 추가할 단어'); if (w && q) window.dispatchEvent(new CustomEvent('ws-add-word', { detail: { word: w, qid: q.id } })) }}><span className="ico">＋</span>단어</button>
            </>
          ) : null}
          <button className={`tool ${fs ? 'on' : ''}`} onClick={e => { e.stopPropagation(); fs ? exitFullscreen() : enterFullscreen() }}><span className="ico">⛶</span>{fs ? '창 모드' : '전체화면'}</button>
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
      <div className={`r-banner ${tutor ? 'tutor' : ''}`}>{tutor ? 'TUTOR MODE · ' : ''}{a.title.toUpperCase()} · RECORD {a.no}{mod.route ? ` · ${mod.route === 'hard' ? 'HARDER' : 'EASIER'} MODULE` : ''}</div>

      {view === 'transition' ? (
        <main className="r-transition">
          <h2>{a.modules[a.current - 1]?.label} 완료</h2>
          <p>{a.modules[a.current - 1]?.section && mod.section && a.modules[a.current - 1].section !== mod.section ? `다음은 ${secName} 섹션이야. ` : ''}{mod.label} 시작 준비 됐어. {mod.qids.length}문제{mod.limitSec ? ` · ${Math.round(mod.limitSec / 60)}분` : ''}.</p>
          <button className="next-btn" onClick={() => setView('question')}>Start {mod.label}</button>
          {rwOnlyPoint(a) && <button className="link end-rw" onClick={endAfterRW}>여기서 끝내기 · R&W 점수 받기 (800점 만점)</button>}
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
        <main className="r-body" style={{ gridTemplateColumns: calcOn ? `${calcPct}% 0px ${((100 - calcPct) * split) / 100}% 0px 1fr` : `${split}% 0px 1fr` }}>
          {calcOn && (
            <aside className="r-calc">
              <div className="calc-slot" ref={setCalcSlot} />
            </aside>
          )}
          {calcOn && <div className="r-divider"><button onMouseDown={() => { dragging.current = 'calc'; document.body.classList.add('dragging') }} onDoubleClick={() => setCalcPct(23)}>⇔</button></div>}
          <section ref={passRef} className={`r-pass vocab-src rv-pass ${mathMod ? 'math' : ''}`} data-qid={q.id}>
            <div className="pass-top">
              <div className="rv-pass-text"><div className="pass-zoom" style={{ zoom: qz, '--qz': qz } as React.CSSProperties}><Passage parts={q.passage} native={mathMod} annot={{ k: `t:${a.id}:${q.id}:p` }} /></div></div>
            </div>
            {!canvasVisible && tutor && revealed ? <NotesBoxes qid={q.id} /> : null}
            {canvasVisible && <DrawLayer qid={q.id} store={drawStore} />}
          </section>
          <div className="r-divider"><button onMouseDown={() => { dragging.current = 'pass'; document.body.classList.add('dragging') }} onDoubleClick={() => setSplit(isMathMod ? 72 : 58)}>⇔</button></div>
          <section className="r-q vocab-src" data-qid={q.id}>
            <div className="qbar">
              <span className="qnum">{idx + 1}</span>
              <button className={`mark ${marked.has(q.id) ? 'on' : ''}`} onClick={toggleMark}>
                <svg className="bm" viewBox="0 0 12 16" width="11" height="15" aria-hidden="true"><path d="M1.4 1.4h9.2v12.8L6 10.9l-4.6 3.3z" /></svg>Mark for Review
              </button>
              {!isSpr && <button className={`abc ${elim ? 'on' : ''}`} onClick={() => setElim(!elim)} title="Answer eliminator">ABC</button>}
            </div>
            <div className="dash thin" />
            {q.prompt && <Annotatable k={`t:${a.id}:${q.id}:q`}><p className="prompt"><Html html={q.prompt} /></p></Annotatable>}
            {isSpr ? (
              <div className="spr-box">
                <label>Student-produced response</label>
                <input className={`spr-input ${revealed ? (isCorrect(q, mod.answers[q.id]) ? 'ok' : 'bad') : ''}`} readOnly={revealed} inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="답 입력" value={mod.answers[q.id] ?? ''} onChange={e => setSpr(e.target.value)} />
                {tutor && !revealed && <button className="next-btn spr-check" disabled={!mod.answers[q.id]} onClick={reveal}>제출</button>}
                {revealed && <div className={`tutor-verdict ${isCorrect(q, mod.answers[q.id]) ? 'ok' : 'bad'}`}>{isCorrect(q, mod.answers[q.id]) ? '정답!' : '오답'} · 정답: {answerLabel(q)}</div>}
                <div className="spr-preview"><span>Answer preview</span><b>{mod.answers[q.id] || ' '}</b></div>
                <div className="spr-tips">분수(3/17)와 소수(.1764) 둘 다 돼. 마이너스는 맨 앞에만.</div>
              </div>
            ) : (
            <div className="choices" ref={choicesRef}>
              {Array.from({ length: choiceCount(q) }, (_, i) => {
                const L = 'ABCD'[i]
                const sel = mod.answers[q.id] === L
                const crossed = (mod.eliminated[q.id] || []).includes(L)
                const tcls = revealed ? (L === q.answer ? 'rv-right' : sel ? 'rv-wrong' : '') : ''
                return (
                  <div key={L} className="choice-row">
                    {/* a div, not a button: text in it can be drag-selected (to add a word); a drag doesn't pick the answer */}
                    <div role="button" tabIndex={0} className={`choice ${tcls || (sel ? 'sel' : '')} ${crossed ? 'crossed' : ''}`}
                      onClick={() => { if (window.getSelection()?.toString().trim()) return; choose(L) }}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(L) } }}>
                      <span className="letter">{L}</span>
                      <ChoiceBody q={q} i={i} />
                    </div>
                    {elim && (crossed
                      ? <button className="undo" onClick={() => toggleElim(L)}>Undo</button>
                      : <button className="strike" onClick={() => toggleElim(L)} aria-label={`Eliminate ${L}`}><span>{L}</span></button>)}
                  </div>
                )
              })}
            </div>
            )}
            {tutor && !revealed && !isSpr && (
              <button className="next-btn tutor-submit" disabled={!mod.answers[q.id]} onClick={reveal}>제출</button>
            )}
            {revealed && (
              <div className="tutor-explain">
                <button className="link" onClick={() => setShowExp(!showExp)}>{showExp ? '해설 접기' : '💡 해설 보기'}</button>
                {showExp && (
                  <div className="rationale">
                    <div className="ca">Correct Answer: {answerLabel(q)}</div>
                    {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
                    <KoRationale q={q}><Annotatable k={`t:${a.id}:${q.id}:r`}>{q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}</Annotatable></KoRationale>
                  </div>
                )}
              </div>
            )}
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

      <Calculator open={calcOn} slot={calcSlot} />
      {gen && <AiOverlay done={gen.done} total={gen.total} />}
      {refOpen && <ReferenceSheet onClose={() => setRefOpen(false)} />}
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

/** Full Test, both R&W modules done, Math not started yet. */
function rwOnlyPoint(a: Attempt): boolean {
  if (a.kind !== 'full') return false
  const before = a.modules.slice(0, a.current)
  return before.length === 2 && before.every(m => (m.section ?? 'RW') === 'RW') && a.modules[a.current]?.section === 'MATH'
}
