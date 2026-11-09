import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { lookupBuiltin, lookupDefinition, normalizeSelection, sameWord, sentenceAround } from '../lib/vocab'

interface Pick { word: string; ctx: string; qid?: string; x: number; y: number }

/** Select (drag / double-click) a word inside any `.vocab-src` element → "+ 단어장" button. */
export default function VocabSelect() {
  const { words, saveWords } = useApp()
  const [pick, setPick] = useState<Pick | null>(null)
  const [toast, setToast] = useState('')
  const btnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onUp = (e: Event) => {
      if (btnRef.current && e.target instanceof Node && btnRef.current.contains(e.target)) return
      setTimeout(() => {
        const sel = window.getSelection()
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) { setPick(null); return }
        const range = sel.getRangeAt(0)
        const node = range.commonAncestorContainer
        const el = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null
        const src = el?.closest('.vocab-src') as HTMLElement | null
        if (!src || el?.closest('.hl-on')) { setPick(null); return }
        const word = normalizeSelection(sel.toString())
        if (!word) { setPick(null); return }
        const block = (el?.closest('p, li, .choice, .prompt, .rationale p') as HTMLElement | null) ?? src
        const r = range.getBoundingClientRect()
        setPick({
          word, ctx: sentenceAround(block.innerText || block.textContent || '', sel.toString().trim()),
          qid: (el?.closest('[data-qid]') as HTMLElement | null)?.dataset.qid,
          x: Math.min(window.innerWidth - 140, Math.max(8, r.left + r.width / 2 - 60)), y: Math.max(8, r.top - 44),
        })
      }, 0)
    }
    const onScroll = () => setPick(null)
    document.addEventListener('mouseup', onUp)
    document.addEventListener('touchend', onUp)
    document.addEventListener('keyup', onUp)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mouseup', onUp); document.removeEventListener('touchend', onUp)
      document.removeEventListener('keyup', onUp); window.removeEventListener('scroll', onScroll, true)
    }
  }, [])

  const toastTimer = useRef<number | undefined>(undefined)
  const show = (t: string) => { setToast(t); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 1800) }

  async function add() {
    if (!pick) return
    const p = pick
    setPick(null); window.getSelection()?.removeAllRanges()
    if (words.some(w => sameWord(w.w, p.word))) { show(`“${p.word}” 이미 단어장에 있어`); return }
    const hit = await lookupBuiltin(p.word)
    const entry = { w: hit && sameWord(hit.w, p.word) ? hit.w : p.word, m: hit?.m, s: hit?.s, ctx: p.ctx, qid: p.qid, at: Date.now() }
    await saveWords(cur => [entry, ...cur])
    show(`“${entry.w}” 단어장에 추가${hit ? ` · ${hit.m}` : ''}`)
    if (!hit) {
      const def = await lookupDefinition(p.word)
      if (def) await saveWords(cur => cur.map(w => (w.at === entry.at && w.w === entry.w ? { ...w, def } : w)))
    }
  }

  return (
    <>
      {pick && (
        <button ref={btnRef} className="vocab-add" style={{ left: pick.x, top: pick.y }}
          onMouseDown={e => e.preventDefault()} onClick={add}>＋ 단어장 <b>{pick.word.length > 18 ? pick.word.slice(0, 18) + '…' : pick.word}</b></button>
      )}
      {toast && <div className="vocab-toast">{toast}</div>}
    </>
  )
}
