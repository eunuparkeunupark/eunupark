import { useEffect, useState, type ReactNode } from 'react'
import { useApp } from '../lib/app'
import { aiRationaleKo, cachedKoData, clearKo, saveKo, type KoData } from '../lib/ai'
import { clearEvidence, showEvidence } from '../lib/evidence'
import type { Question } from '../lib/types'

/**
 * Korean explanation (Sonnet) shown instead of the English one; cached on this device.
 * Hover a sentence → the passage words it relies on light up in yellow.
 * `children` (the English explanation) is shown only if the translation can't be made.
 */
export default function KoRationale({ q, children }: { q: Question; children?: ReactNode }) {
  const { store } = useApp()
  const [data, setData] = useState<KoData | null>(() => cachedKoData(q.id))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [n, setN] = useState(0)
  const [orig, setOrig] = useState(false)
  useEffect(() => {
    const c = cachedKoData(q.id)
    setData(c); setErr(''); setOrig(false)
    if (c) return
    let off = false
    setBusy(true)
    aiRationaleKo(q, store).then(d => { if (!off) { setData(d); saveKo(q.id, d) } })
      .catch(e => { if (!off) setErr((e as Error).message) })
      .finally(() => { if (!off) setBusy(false) })
    return () => { off = true }
  }, [q.id, n]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => clearEvidence, [q.id])

  if (busy) return <div className="ko-box"><span className="muted">해설 번역 중… (10초 안팎)</span></div>
  if (!data) return <>{err && <div className="error small">한글 해설을 못 만들었어: {err} <button className="link" onClick={() => setN(n + 1)}>다시 시도</button></div>}{children}</>
  if (orig) return (
    <>
      {children}
      <div className="ko-foot"><span className="muted">Original (English)</span><button className="link" onClick={() => setOrig(false)}>한국어</button></div>
    </>
  )
  return (
    <div className="ko-box">
      {data.items ? data.items.map((it, k) => (
        <p key={k} className="ko-item">
          {it.c && <b className={`ko-c ${it.ok ? 'ok' : ''}`}>{it.c}:</b>}{' '}
          {it.parts.map((pt, j) => (
            <span key={j} className={`ko-part ${pt.q ? 'ev' : ''}`} onMouseEnter={() => showEvidence(q.id, pt.q)} onMouseLeave={clearEvidence}>{pt.t} </span>
          ))}
        </p>
      )) : <div className="ko-text">{data.text}</div>}
      <div className="ko-foot"><span className="muted">밑줄 친 문장에 마우스를 올리면 지문의 근거가 노랗게 표시돼</span><span><button className="link" onClick={() => setOrig(true)}>Original</button> · <button className="link" onClick={() => { clearKo(q.id); setData(null); setN(n + 1) }}>다시 번역</button></span></div>
    </div>
  )
}
