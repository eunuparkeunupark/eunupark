import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import type { Notes, QNote } from '../lib/types'
import NoteEditor from './NoteEditor'

/** WHY / T / R boxes (same notes as in 오답노트) for use while solving; drag the bar above to resize. */
export default function NotesBoxes({ qid }: { qid: string }) {
  const { store } = useApp()
  const [notes, setNotes] = useState<Notes>({})
  const [loaded, setLoaded] = useState(false)
  const ref = useRef<Notes>({})
  const timer = useRef<number | undefined>(undefined)
  const [h, setH] = useState(() => { try { return Number(localStorage.getItem('ws-note-h-t')) || 260 } catch { return 260 } })
  const hRef = useRef(h); hRef.current = h
  useEffect(() => { store?.getNotes().then(n => { ref.current = n; setNotes(n); setLoaded(true) }) }, [store])
  useEffect(() => () => { clearTimeout(timer.current); if (store && Object.keys(ref.current).length) store.saveNotes(ref.current) }, [store])

  const save = (patch: Partial<QNote>) => {
    const next = { ...ref.current, [qid]: { ...(ref.current[qid] ?? { at: 0 }), ...patch, at: Date.now() } }
    ref.current = next; setNotes(next)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { store?.saveNotes(ref.current) }, 800)
  }
  const drag = (e: React.MouseEvent) => {
    e.preventDefault()
    const y0 = e.clientY, h0 = hRef.current
    const mv = (ev: MouseEvent) => setH(Math.max(120, Math.min(700, h0 + (y0 - ev.clientY))))
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); try { localStorage.setItem('ws-note-h-t', String(hRef.current)) } catch { /* ignore */ } }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
  }
  const note = notes[qid] ?? { at: 0 }
  return (
    <>
      <div className="note-resize" onMouseDown={drag} title="위아래로 끌어서 메모칸 크기 조절"><i /></div>
      <div className="note-boxes" style={{ height: h }}>
        {([['why', 'WHY'], ['t', 'T'], ['r', 'R']] as const).map(([k, label]) => (
          <div key={k} className={`note-box ${k}`}>
            <span className="note-label">{label}</span>
            <NoteEditor key={`${qid}:${k}:${loaded}`} value={note[k] ?? ''} html={!!note.h} placeholder="메모 (오답노트에도 저장돼)" onChange={v => save({ [k]: v, h: true })} />
          </div>
        ))}
      </div>
    </>
  )
}
