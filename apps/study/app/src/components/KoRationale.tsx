import { useEffect, useState } from 'react'
import { useApp } from '../lib/app'
import { aiRationaleKo, cachedKo, saveKo } from '../lib/ai'
import type { Question } from '../lib/types'

/** Korean translation (Haiku) of a question's explanation; fetched when shown, cached on this device. */
export default function KoRationale({ q }: { q: Question }) {
  const { store } = useApp()
  const [text, setText] = useState(() => cachedKo(q.id))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [n, setN] = useState(0)
  useEffect(() => {
    const c = cachedKo(q.id)
    setText(c); setErr('')
    if (c) return
    let off = false
    setBusy(true)
    aiRationaleKo(q, store).then(t => { if (!off) { setText(t); saveKo(q.id, t) } })
      .catch(e => { if (!off) setErr((e as Error).message) })
      .finally(() => { if (!off) setBusy(false) })
    return () => { off = true }
  }, [q.id, n]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ko-box">
      <div className="ko-head"><b>🇰🇷 한글 번역</b>{text && <button className="link" onClick={() => { try { localStorage.removeItem('ws-ko:' + q.id) } catch { /* ignore */ } setText(''); setN(n + 1) }}>다시 번역</button>}</div>
      {busy ? <span className="muted">번역 중…</span> : text ? <div className="ko-text">{text}</div> : err ? <div className="error small">{err} <button className="link" onClick={() => setN(n + 1)}>다시 시도</button></div> : null}
    </div>
  )
}
