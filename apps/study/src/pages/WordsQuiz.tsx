import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../lib/app'
import FsButton from '../components/FsButton'
import { applyEdits, buildChoices, firstCorrect, loadWordData, requeue, TIER_LABEL, type VocabSession, type WordData } from '../lib/words'

export default function WordsQuiz() {
  const { id } = useParams()
  const nav = useNavigate()
  const { store, wordEdits } = useApp()
  const [s, setS] = useState<VocabSession | null>(null)
  const [data, setData] = useState<WordData | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const [curW, setCurW] = useState<string | null>(null)   // the card on screen (kept until we move on)
  const [round, setRound] = useState(0)
  const sRef = useRef<VocabSession | null>(null); sRef.current = s
  const finishRef = useRef<(x: VocabSession, ended?: boolean) => void>(() => {})

  useEffect(() => { loadWordData().then(setData).catch(() => setData({ rw: [], math: [], conv: [] })) }, [])
  useEffect(() => {
    if (!store || !id) return
    store.getVocab(id).then(x => {
      if (!x) return nav('/words/new')
      if (x.status === 'done') return nav('/words/records/' + x.id, { replace: true })
      setS(x); setCurW(x.queue[0] ?? null)
      if (x.queue.length === 0) finishRef.current(x)
    })
  }, [store, id, nav])

  const item = s && curW ? s.items.find(x => x.w === curW) : undefined
  const choices = useMemo(() => {
    if (!item || !s || !data) return []
    const pool = s.deck === 'my' ? s.items : applyEdits(data[s.deck], s.deck, wordEdits)
    return buildChoices(item, pool.length >= 4 ? pool : s.items, data.rw)
    // a new card gets new choices; re-showing the same word after a mistake reshuffles too
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.w, round, data])

  const save = useCallback(async (x: VocabSession) => { if (store) await store.saveVocab(x) }, [store])

  const finish = useCallback(async (x: VocabSession, ended = false) => {
    const done = { ...x, status: 'done' as const, finishedAt: Date.now(), ...(ended ? { ended: true } : {}) }
    await save(done)
    nav('/words/records/' + done.id, { replace: true })
  }, [save, nav])
  finishRef.current = finish

  const answer = (i: number) => {
    if (!s || !item || picked !== null || (!revealed && i !== -1)) return
    setRevealed(true)
    const ok = i >= 0 && choices[i]?.ok
    setPicked(i)
    const q = s.queue.slice(1)
    if (!ok) requeue(q, item.w)
    const next: VocabSession = {
      ...s, queue: q, attempts: s.attempts + 1, correct: s.correct + (ok ? 1 : 0),
      first: item.w in s.first ? s.first : { ...s.first, [item.w]: !!ok },
      tries: { ...s.tries, [item.w]: (s.tries[item.w] ?? 0) + 1 },
    }
    setS(next); save(next)
  }
  const advance = useCallback(() => {
    const x = sRef.current
    if (!x || picked === null) return
    setPicked(null); setRevealed(false); setRound(r => r + 1)
    if (x.queue.length === 0) { finish(x); return }
    setCurW(x.queue[0])
  }, [picked, finish])

  // auto-advance after a correct answer
  useEffect(() => {
    if (picked === null || !choices.length) return
    if (picked >= 0 && choices[picked]?.ok) { const t = setTimeout(advance, 700); return () => clearTimeout(t) }
  }, [picked, choices, advance])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (picked !== null) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advance() } return }
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setRevealed(true); return }
      if (revealed && /^[1-4]$/.test(e.key)) answer(Number(e.key) - 1)
      if (e.key === '0') answer(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!s || !item) return <div className="center-screen muted">불러오는 중…</div>
  const doneN = Object.keys(s.first).length
  const tags = [item.p, item.v ? 'V' + item.v : null, item.t ? TIER_LABEL[item.t] : null, !item.v && item.cat ? item.cat : null].filter(Boolean) as string[]
  const ok = picked !== null && picked >= 0 && choices[picked]?.ok

  return (
    <div className="wquiz">
      <button className="back-arrow" title="나가기 (진행 상황 저장됨)" onClick={() => nav('/words/records')}>←</button>
      <FsButton className="fs-home" />
      <div className="wq-progress">{doneN} / {s.items.length} · 남은 카드 {s.queue.length}</div>
      <div className="wq-card">
        <div className="wq-head">
          <div className="wq-word">{item.w}</div>
          <div className="wq-tags">{tags.map(t => <span key={t} className="wq-tag">{t}</span>)}</div>
        </div>
        <div className="wq-mid">
          {picked !== null && (
            <div className={`wq-recall ${ok ? 'ok' : 'bad'}`}>
              <b>{ok ? '정답' : picked < 0 ? '모르겠다' : '오답'}</b> · {item.m}{item.s ? <span className="wq-syn"> · {item.s}</span> : null}
              {item.ctx && <div className="wq-ctx">“{item.ctx}”</div>}
            </div>
          )}
        </div>
        {!revealed ? (
          <button className="wq-guess" onClick={() => setRevealed(true)}>Let’s Guess</button>
        ) : (
          <div className="wq-choices">
            {choices.map((c, i) => {
              const cls = picked === null ? '' : c.ok ? 'right' : i === picked ? 'wrong' : 'dim'
              return <button key={i} className={`wq-choice ${cls}`} onClick={() => answer(i)}>{c.text}</button>
            })}
          </div>
        )}
        <div className="wq-foot">
          {picked === null
            ? <button className="wq-idk" onClick={() => answer(-1)}>I don’t know</button>
            : <button className="wq-idk" onClick={advance}>다음 (Enter)</button>}
        </div>
      </div>
      <div className="wq-keys">Space 선택지 열기 · 1–4 선택 · 0 I don’t know · Enter 다음 · 틀린 단어는 맞출 때까지 다시 나와</div>
      <button className="link wq-end" onClick={() => { if (confirm(`지금까지 ${doneN}개로 끝낼까? (${firstCorrect(s)}개 한 번에 정답)`)) finish(s, true) }}>여기서 끝내기</button>
    </div>
  )
}
