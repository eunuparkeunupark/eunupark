import { useEffect, useLayoutEffect, useRef } from 'react'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const ZW = '\u200b'
function textBefore(mark: Element): Text {
  const pv = mark.previousSibling
  if (pv && pv.nodeType === 3) return pv as Text
  const t = document.createTextNode(''); mark.before(t); return t
}

/** Typing right at the edge of an underline must not extend it: move the caret just outside the mark first. */
function leaveMark(ev: InputEvent) {
  if (!ev.inputType?.startsWith('insert')) return
  const sel = window.getSelection()
  if (!sel || !sel.isCollapsed || !sel.rangeCount) return
  const r = sel.getRangeAt(0)
  const n = r.startContainer
  const mark = (n.nodeType === 1 ? (n as Element) : n.parentElement)?.closest('[data-annot]')
  if (!mark) return
  const tail = document.createRange(); tail.setStart(r.startContainer, r.startOffset); tail.setEnd(mark, mark.childNodes.length)
  const head = document.createRange(); head.setStart(mark, 0); head.setEnd(r.startContainer, r.startOffset)
  const out = document.createRange()
  if (tail.toString() === '') {
    // Chrome would still type into the mark; an invisible anchor character after it gives the text a home outside (stripped when saved)
    const nx = mark.nextSibling
    if (nx && nx.nodeType === 3 && (nx as Text).data.startsWith(ZW)) out.setStart(nx, 1)
    else { const z = document.createTextNode(ZW); mark.after(z); out.setStart(z, 1) }
  }
  else if (head.toString() === '') { const t = textBefore(mark); out.setStart(t, t.length) }
  else return
  out.collapse(true)
  sel.removeAllRanges(); sel.addRange(out)
}

/**
 * Plain-text editor that can also hold highlights/underlines (drag-select → toolbar).
 * Uncontrolled: `value` is only read on mount (key the component by question + field).
 * `html`: the stored value is HTML (new notes); otherwise it's legacy plain text.
 */
export default function NoteEditor({ value, html, onChange, placeholder, className }: { value: string; html: boolean; onChange: (html: string) => void; placeholder: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (ref.current) ref.current.innerHTML = html ? value : esc(value) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener('beforeinput', leaveMark as EventListener)
    return () => el.removeEventListener('beforeinput', leaveMark as EventListener)
  }, [])
  return (
    <div
      ref={ref} className={`note-edit ${className ?? ''}`} data-note-host="1" data-ph={placeholder}
      contentEditable="plaintext-only" suppressContentEditableWarning spellCheck={false}
      onInput={e => {
        const el = e.currentTarget
        if (el.innerHTML === '<br>') el.innerHTML = ''
        onChange(el.innerHTML.replace(/\u200b/g, ''))
      }}
    />
  )
}
