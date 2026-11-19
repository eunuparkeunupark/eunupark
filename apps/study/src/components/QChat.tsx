import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { aiChat, cachedChat, saveChat, type ChatMsg } from '../lib/ai'
import type { Question } from '../lib/types'

/** Ask follow-up questions about this question (Sonnet). Mount with key={q.id}. The conversation is kept on this device. */
export default function QChat({ q, mine, secs }: { q: Question; mine: string; secs: number }) {
  const { store } = useApp()
  const [msgs, setMsgs] = useState<ChatMsg[]>(() => cachedChat(q.id))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [msgs.length, busy])

  const send = async () => {
    const t = text.trim()
    if (!t || busy) return
    const next: ChatMsg[] = [...msgs, { role: 'user', content: t }]
    setMsgs(next); setText(''); setBusy(true); setErr('')
    try {
      const a = await aiChat(q, mine, secs, store, next)
      const done: ChatMsg[] = [...next, { role: 'assistant', content: a }]
      setMsgs(done); saveChat(q.id, done)
    } catch (e) { setErr((e as Error).message); saveChat(q.id, next) }
    finally { setBusy(false) }
  }

  return (
    <div className="qchat">
      <div className="qchat-head"><b>Ask</b><span className="muted">이 문제에 대해 더 궁금한 걸 물어봐</span>
        {msgs.length > 0 && <button className="link" disabled={busy} onClick={() => { setMsgs([]); saveChat(q.id, []); setErr('') }}>대화 지우기</button>}
      </div>
      {msgs.length > 0 && (
        <div className="qchat-log">
          {msgs.map((m, i) => <div key={i} className={`qchat-msg ${m.role}`}>{m.content}</div>)}
          {busy && <div className="qchat-msg assistant muted">답변 쓰는 중…</div>}
          <div ref={end} />
        </div>
      )}
      {err && <div className="error small">{err}</div>}
      <div className="qchat-in">
        <textarea
          value={text} rows={1} placeholder="예: 왜 C는 안 돼? / 이 단어 뜻이 뭐야?" disabled={busy}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send() } e.stopPropagation() }}
        />
        <button className="btn sm primary" disabled={busy || !text.trim()} onClick={() => void send()}>Send</button>
      </div>
    </div>
  )
}
