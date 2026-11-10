import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { fmtClock } from '../lib/attempts'
import { answerLabel, isCorrect } from '../lib/grading'
import type { Attempt, Question } from '../lib/types'
import { ChoiceBody, Figure, Html, Passage } from './QuestionContent'


/** 오답노트: the test screen in read-only review mode. Fully usable while small (scaled to fit its box); ⛶ → fullscreen. */
interface View { mi: number; idx: number; navOpen: boolean; explain: boolean }

export default function ReviewRunner({ a }: { a: Attempt }) {
  const [full, setFull] = useState(false)
  const [view, setView] = useState<View>({ mi: 0, idx: 0, navOpen: false, explain: false })
  const box = useRef<HTMLDivElement>(null)
  // fill the whole box; draw the test screen at a readable zoom (≈ what fits ~1050px of layout)
  const [dim, setDim] = useState({ w: 800, h: 600, s: 0.7 })
  useEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight
      setDim({ w, h, s: Math.min(1, Math.max(0.5, w / 1050)) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!full) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false) }
    window.addEventListener('keydown', k); document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = '' }
  }, [full])

  return (
    <div ref={box} className="review-box">
      {full ? (
        <div className="review-full">
          <Screen a={a} view={view} setView={setView} />
          <button className="review-back" onClick={() => setFull(false)}>← 돌아가기</button>
        </div>
      ) : (
        <div className="review-frame" style={{ width: dim.w, height: dim.h }}>
          <div className="review-canvas" style={{ width: dim.w / dim.s, height: dim.h / dim.s, transform: `scale(${dim.s})` }}>
            <Screen a={a} view={view} setView={setView} onExpand={() => setFull(true)} />
          </div>
        </div>
      )}
    </div>
  )
}

function Screen({ a, view, setView, onExpand }: { a: Attempt; view: View; setView: (f: (v: View) => View) => void; onExpand?: () => void }) {
  const { bankById, user } = useApp()
  const { mi, idx, navOpen, explain } = view
  const setNavOpen = (b: boolean) => setView(v => ({ ...v, navOpen: b }))
  const setExplain = (b: boolean) => setView(v => ({ ...v, explain: b }))
  const mod = a.modules[mi]
  const qs = mod.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
  const q = qs[idx]
  if (!q) return <div className="center-screen muted">이 기록의 문제를 문제은행에서 찾을 수 없어.</div>
  const math = q.section === 'MATH'
  const secName = math ? 'Math' : 'Reading and Writing'
  const groups = (a.plan ?? []).slice(0, mi + 1).filter((x, i, arr) => i === 0 || x !== arr[i - 1]).length || 1
  const title = a.kind === 'custom' || a.kind === 'retry' ? `${a.title}: ${secName}` : `Section ${groups}, ${mod.label}: ${secName}`
  const ans = mod.answers[q.id]
  const ok = isCorrect(q, ans)
  const right = qs.filter(x => isCorrect(x, mod.answers[x.id])).length
  const go = (m: number, i: number) => setView(v => ({ ...v, mi: m, idx: i, explain: false }))
  const next = () => { if (idx < qs.length - 1) go(mi, idx + 1); else if (mi < a.modules.length - 1) go(mi + 1, 0) }
  const back = () => { if (idx > 0) go(mi, idx - 1); else if (mi > 0) go(mi - 1, a.modules[mi - 1].qids.length - 1) }
  const n = math ? (q.choiceImgs?.length ?? 0) : q.choices.length

  return (
    <div className="runner review-mode">
      <header className="r-head">
        <div className="r-left">
          <div className="r-title">{title}</div>
          <span className="r-dir">Directions ▾</span>
        </div>
        <div className="r-center">
          <div className="clock">{fmtClock(mod.timeSpent[q.id] || 0)}</div>
          <div className="clock-btns"><span className="mini">이 문제에 쓴 시간</span></div>
        </div>
        <div className="r-right">
          <button className={`tool ${explain ? 'on' : ''}`} onClick={() => setExplain(!explain)}><span className="ico">💡</span>해설</button>
          {onExpand && <button className="tool expand-tool" onClick={onExpand}><span className="ico">⛶</span>전체화면</button>}
        </div>
      </header>
      <div className="dash" />
      <div className="r-banner">REVIEW · RECORD {a.no} · {mod.label.toUpperCase()} {right} / {qs.length}{mod.route ? ` · ${mod.route === 'hard' ? 'HARDER' : 'EASIER'} MODULE` : ''}</div>
      <main className="r-body" style={{ gridTemplateColumns: `${math ? 58 : 50}% 0px 1fr` }}>
        <section className={`r-pass ${math ? 'math' : ''} vocab-src`} data-qid={q.id}><Passage parts={q.passage} native={math} /></section>
        <div className="r-divider" />
        <section className="r-q vocab-src" data-qid={q.id}>
          <div className="qbar">
            <span className="qnum">{idx + 1}</span>
            <span className={`mark ${mod.marked.includes(q.id) ? 'on' : ''}`}><span className="bm" />Mark for Review</span>
            <span className={`verdict-tag ${ok ? 'ok' : 'bad'}`}>{ok ? '정답' : ans ? '오답' : '안 품'}</span>
          </div>
          <div className="dash thin" />
          {q.prompt && <p className="prompt"><Html html={q.prompt} /></p>}
          {q.type === 'spr' ? (
            <div className="spr-box">
              <label>Student-produced response</label>
              <div className={`spr-input static ${ok ? 'ok' : 'bad'}`}>{ans || '—'}</div>
              <div className="spr-preview"><span>Correct answer</span><b>{answerLabel(q)}</b></div>
            </div>
          ) : (
            <div className="choices">
              {Array.from({ length: n }, (_, i) => {
                const L = 'ABCD'[i]
                const cls = L === q.answer ? 'rv-right' : L === ans ? 'rv-wrong' : ''
                return (
                  <div key={L} className="choice-row">
                    <div className={`choice ${cls}`}><span className="letter">{L}</span><ChoiceBody q={q} i={i} /></div>
                  </div>
                )
              })}
            </div>
          )}
          {explain && (
            <div className="rationale">
              <div className="ca">Correct Answer: {answerLabel(q)}</div>
              {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
              {q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}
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
              {a.modules.length > 1 && (
                <div className="rv-mods">{a.modules.map((m, k) => (
                  <button key={k} className={`pill ${k === mi ? 'on' : ''}`} onClick={() => go(k, 0)}>{m.section === 'MATH' ? 'Math' : 'R&W'} {m.label}</button>
                ))}</div>
              )}
              <div className="legend"><span>📍 Current</span><span><i className="lg-ok" />정답</span><span><i className="lg-bad" />오답</span><span><i className="lg-flag" />For Review</span></div>
              <div className="navgrid">
                {qs.map((qq, i) => {
                  const a2 = mod.answers[qq.id]
                  const st = isCorrect(qq, a2) ? 'rv-ok' : a2 ? 'rv-bad' : 'rv-none'
                  return (
                    <button key={qq.id} className={`navnum ${st} ${i === idx ? 'cur' : ''}`} onClick={() => go(mi, i)}>
                      {i === idx && <span className="pin">📍</span>}
                      {mod.marked.includes(qq.id) && <span className="flag" />}
                      {i + 1}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
        <div className="r-actions">
          {(idx > 0 || mi > 0) && <button className="next-btn" onClick={back}>Back</button>}
          {(idx < qs.length - 1 || mi < a.modules.length - 1) && <button className="next-btn" onClick={next}>Next</button>}
        </div>
      </footer>
    </div>
  )
}
