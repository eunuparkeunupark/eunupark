import { useEffect, useRef, useState } from 'react'
import { useApp } from '../lib/app'
import { annotateSelection, clearSelectionAnnots, removeAnnot, type AnnotColor, type AnnotMode } from '../lib/annot'
import type { MyWord } from '../lib/types'
import { aiAvailable, aiTranslate } from '../lib/ai'
import { lookupBuiltin, lookupDefinition, normalizeSelection, sameWord, sentenceAround } from '../lib/vocab'

interface Pick { word: string | null; ctx: string; qid?: string; canAnnot: boolean; x: number; y: number }
const COLORS: AnnotColor[] = ['red', 'blue', 'yellow', 'green']

/** Drag-select text in a question → toolbar: ＋ 단어장 · 형광펜/밑줄 · 빨/파/노/연두. Click a mark to remove it. */
export default function VocabSelect() {
  const { words, saveWords, bankById } = useApp()
  const [pick, setPick] = useState<Pick | null>(null)
  const [mode, setMode] = useState<AnnotMode>(() => (localStorage.getItem('ws-annot-mode') as AnnotMode) || 'hl')
  const [toast, setToast] = useState('')
  const barRef = useRef<HTMLDivElement>(null)
  const addRef = useRef<(p: { word: string; ctx: string; qid?: string }) => void>(() => {})
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const onUp = (e: Event) => {
      if (barRef.current && e.target instanceof Node && barRef.current.contains(e.target)) return
      setTimeout(() => {
        const sel = window.getSelection()
        if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
          // a plain click on a highlight/underline removes it
          const t = e.target as HTMLElement | null
          const mark = t?.closest?.('[data-annot]') as HTMLElement | null
          if (mark && e.type === 'mouseup') removeAnnot(mark)
          setPick(null); return
        }
        const range = sel.getRangeAt(0)
        const node = range.commonAncestorContainer
        const el = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null
        const src = el?.closest('.vocab-src') as HTMLElement | null
        if (!src) { setPick(null); return }
        const text = sel.toString()
        if (!text.trim()) { setPick(null); return }
        const word = normalizeSelection(text)
        const block = (el?.closest('p, li, .choice, .prompt, .rationale p') as HTMLElement | null) ?? src
        const r = range.getBoundingClientRect()
        setPick({
          word, ctx: sentenceAround(block.innerText || block.textContent || '', text.trim()),
          qid: (el?.closest('[data-qid]') as HTMLElement | null)?.dataset.qid,
          canAnnot: !!el?.closest('[data-annot-key], [data-note-host]'),
          x: Math.min(window.innerWidth - 330, Math.max(8, r.left + r.width / 2 - 160)), y: Math.max(8, r.top - 50),
        })
      }, 0)
    }
    const onTyped = (e: Event) => { const d = (e as CustomEvent).detail as { word: string; qid?: string }; const w = normalizeSelection(d.word); if (w) addRef.current({ word: w, ctx: '', qid: d.qid }) }
    const onScroll = () => setPick(null)
    document.addEventListener('mouseup', onUp)
    document.addEventListener('touchend', onUp)
    document.addEventListener('keyup', onUp)
    window.addEventListener('ws-add-word', onTyped)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mouseup', onUp); document.removeEventListener('touchend', onUp); document.removeEventListener('keyup', onUp)
      window.removeEventListener('ws-add-word', onTyped); window.removeEventListener('scroll', onScroll, true)
    }
  }, [])

  const show = (t: string) => { setToast(t); clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 2800) }

  async function add(p: { word: string; ctx: string; qid?: string }, fromSelection: boolean) {
    setPick(null); if (fromSelection) window.getSelection()?.removeAllRanges()
    if (words.some(w => sameWord(w.w, p.word))) { show(`“${p.word}” 이미 단어장에 있어`); return }
    const hit = await lookupBuiltin(p.word)
    const sec = (p.qid && bankById.get(p.qid)?.section) || 'RW'
    const entry = { w: hit && sameWord(hit.w, p.word) ? hit.w : p.word, m: hit?.m, s: hit?.s, ctx: p.ctx, qid: p.qid, sec, at: Date.now() }
    await saveWords(cur => [entry, ...cur])
    const where = sec === 'MATH' ? 'Mathematics' : 'Reading & Writing'
    show(`“${entry.w}” → ${where} 단어장${hit ? ` · ${hit.m}` : aiAvailable ? ' · AI 번역 중…' : ''}`)
    const patch = (p: Partial<MyWord>) => saveWords(cur => cur.map(w => (w.at === entry.at && w.w === entry.w ? { ...w, ...p } : w)))
    // Haiku translates in the sentence's context (curated SAT-list meanings win when the word is in the list)
    if (aiAvailable) {
      try {
        const ai = await aiTranslate(p.word, p.ctx)
        const m = hit?.m || ai.m
        await patch({ m: m || undefined, s: entry.s || ai.s || undefined })
        show(`“${entry.w}” = ${m}`)
        return
      } catch (e) { show(`“${entry.w}” 추가됨 · AI 번역 실패: ${(e as Error).message}`) }
    }
    if (!hit) {
      const def = await lookupDefinition(p.word)
      if (def) await patch({ def })
    }
  }
  addRef.current = p => { add(p, false) }

  const setM = (m: AnnotMode) => { setMode(m); try { localStorage.setItem('ws-annot-mode', m) } catch { /* ignore */ } }
  const paint = (c: AnnotColor) => { if (annotateSelection(mode, c)) setPick(null) }
  const erase = () => { if (clearSelectionAnnots()) setPick(null) }

  return (
    <>
      {pick && (
        <div ref={barRef} className="sel-bar" style={{ left: pick.x, top: pick.y }} onMouseDown={e => e.preventDefault()}>
          {pick.word && (
            <button className="sel-add" onClick={() => add({ word: pick.word!, ctx: pick.ctx, qid: pick.qid }, true)}>
              ＋ 단어장 <b>{pick.word.length > 14 ? pick.word.slice(0, 14) + '…' : pick.word}</b>
            </button>
          )}
          {pick.canAnnot && (
            <>
              <span className="sel-seg">
                <button className={mode === 'hl' ? 'on' : ''} onClick={() => setM('hl')} title="형광펜">형광펜</button>
                <button className={mode === 'ul' ? 'on' : ''} onClick={() => setM('ul')} title="밑줄">밑줄</button>
              </span>
              {COLORS.map(c => <button key={c} className={`sel-dot ${c}`} onClick={() => paint(c)} title={{ red: '빨강', blue: '파랑', yellow: '노랑', green: '연두' }[c]} />)}
              <button className="sel-erase" onClick={erase} title="선택한 곳의 형광펜/밑줄 지우기">지우기</button>
            </>
          )}
        </div>
      )}
      {toast && <div className="vocab-toast">{toast}</div>}
    </>
  )
}
