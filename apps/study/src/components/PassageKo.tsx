import { useEffect, useRef, useState } from 'react'
import { aiChoicesKo, aiPassageKo, cachedChoicesKo, cachedPassageKo, saveChoicesKo, savePassageKo } from '../lib/ai'
import type { Question } from '../lib/types'

/** "Translate" under the passage: the whole passage in Korean (Haiku), cached on this device. Mount with key={q.id}. */
export default function PassageKo({ q, kind = 'passage' }: { q: Question; kind?: 'passage' | 'choices' }) {
  const ch = kind === 'choices'
  const [text, setText] = useState(() => (ch ? cachedChoicesKo(q.id) : cachedPassageKo(q.id)))
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [open, busy, text])
  if (ch ? !q.choices.length || !!q.choiceImgs?.length : q.section === 'MATH' || !q.passage.some(p => p.type === 'p')) return null

  const run = async () => {
    setBusy(true); setErr('')
    try { const t = await (ch ? aiChoicesKo(q) : aiPassageKo(q)); setText(t); (ch ? saveChoicesKo : savePassageKo)(q.id, t) }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }
  const click = () => {
    if (open) { setOpen(false); return }
    setOpen(true)
    if (!text) void run()
  }
  return (
    <div className="pko">
      <button className={`btn sm ${open ? 'primary' : ''}`} onClick={click}>Translate</button>
      {open && (
        <div className="ko-box" ref={box}>
          {busy ? <span className="muted">지문 번역 중… (5~10초)</span>
            : text ? (
              <>
                <div className="ko-text">{text}</div>
              </>
            ) : err ? <div className="error small">번역 실패: {err} <button className="link" onClick={() => void run()}>다시 시도</button></div> : null}
        </div>
      )}
    </div>
  )
}
