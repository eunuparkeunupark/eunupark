import { useEffect, type RefObject } from 'react'
import type { MyWord } from './types'

/**
 * Words from your word book get a yellow highlight in the passage plus their Korean meaning: "word(뜻)".
 * Done on the rendered DOM (re-applied when the passage changes); stripped before highlights/underlines are saved.
 */
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const short = (m: string) => m.split(/[,;]/)[0].trim()

export function stripGloss(root: Element) {
  root.querySelectorAll('.gloss-m').forEach(e => e.remove())
  root.querySelectorAll('mark.gloss').forEach(e => e.replaceWith(...Array.from(e.childNodes)))
  root.normalize()
}

function apply(root: Element, words: MyWord[]) {
  stripGloss(root)
  const list = words.filter(w => w.w && w.w.trim().length >= 2)
  if (!list.length) return
  const byLower = new Map(list.map(w => [w.w.trim().toLowerCase(), w.m || w.def || '']))
  const re = new RegExp(`\\b(${[...byLower.keys()].sort((a, b) => b.length - a.length).map(esc).join('|')})(s|es|ed|d|ing|ly)?\\b`, 'gi')
  const nodes: Text[] = []
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let n: Node | null
  while ((n = tw.nextNode())) { if (!(n as Text).parentElement?.closest('.letter')) nodes.push(n as Text) }
  for (const t of nodes) {
    const s = t.data
    re.lastIndex = 0
    if (!re.test(s)) continue
    re.lastIndex = 0
    const frag = document.createDocumentFragment()
    let last = 0, m: RegExpExecArray | null
    while ((m = re.exec(s))) {
      if (m.index > last) frag.append(s.slice(last, m.index))
      const mean = byLower.get(m[1].toLowerCase()) ?? ''
      const mk = document.createElement('mark'); mk.className = 'gloss'; mk.textContent = m[0]; if (mean) mk.title = mean
      frag.append(mk)
      if (mean) { const sp = document.createElement('span'); sp.className = 'gloss-m'; sp.textContent = `(${short(mean)})`; frag.append(sp) }
      last = m.index + m[0].length
    }
    if (last < s.length) frag.append(s.slice(last))
    t.replaceWith(frag)
  }
}

export function useGloss(ref: RefObject<HTMLElement | null>, words: MyWord[], dep: unknown) {
  useEffect(() => {
    const root = ref.current
    if (!root) return
    let raf = 0
    const run = () => { obs.disconnect(); apply(root, words); obs.observe(root, { childList: true, subtree: true, characterData: true }) }
    const obs = new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run) })
    run()
    return () => { cancelAnimationFrame(raf); obs.disconnect() }
  }, [ref, words, dep])
}
