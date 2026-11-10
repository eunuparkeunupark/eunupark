import { useLayoutEffect, useRef } from 'react'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Plain-text editor that can also hold highlights/underlines (drag-select → toolbar).
 * Uncontrolled: `value` is only read on mount (key the component by question + field).
 * `html`: the stored value is HTML (new notes); otherwise it's legacy plain text.
 */
export default function NoteEditor({ value, html, onChange, placeholder, className }: { value: string; html: boolean; onChange: (html: string) => void; placeholder: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (ref.current) ref.current.innerHTML = html ? value : esc(value) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      ref={ref} className={`note-edit ${className ?? ''}`} data-note-host="1" data-ph={placeholder}
      contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false}
      onInput={e => {
        const el = e.currentTarget
        if (el.innerHTML === '<br>') el.innerHTML = ''
        onChange(el.innerHTML)
      }}
    />
  )
}
