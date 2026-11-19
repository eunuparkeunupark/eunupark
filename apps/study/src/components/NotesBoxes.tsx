import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import type { Notes, QNote } from '../lib/types'
import NoteEditor from './NoteEditor'
import { NOTE_FIELDS, noteVal, notePatch } from '../lib/noteFields'

/** WHY / T / R boxes (same notes as in 오답노트) for use while solving. */
export default function NotesBoxes({ qid }: { qid: string }) {
  const { store } = useApp()
  const [notes, setNotes] = useState<Notes>({})
  const [loaded, setLoaded] = useState(false)
  const ref = useRef<Notes>({})
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => { store?.getNotes().then(n => { ref.current = n; setNotes(n); setLoaded(true) }) }, [store])
  useEffect(() => () => { clearTimeout(timer.current); if (store && Object.keys(ref.current).length) store.saveNotes(ref.current) }, [store])

  const save = (patch: Partial<QNote>) => {
    const next = { ...ref.current, [qid]: { ...(ref.current[qid] ?? { at: 0 }), ...patch, at: Date.now() } }
    ref.current = next; setNotes(next)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { store?.saveNotes(ref.current) }, 800)
  }
  const note = notes[qid] ?? { at: 0 }
  return (
    <>
      <div className="note-boxes">
        {NOTE_FIELDS.map(([k, label]) => (
          <div key={k} className={`note-box ${k}`}>
            <span className="note-label">{label}</span>
            <NoteEditor key={`${qid}:${k}:${loaded}`} value={noteVal(note, k)} html={!!note.h} placeholder="메모 (오답노트에도 저장돼)" onChange={v => save(notePatch(k, v))} />
          </div>
        ))}
      </div>
    </>
  )
}
