import { useSyncExternalStore } from 'react'

/** In-memory highlights/underlines: the annotated HTML of each area, keyed by `${scope}:${qid}:${area}`. */
const store = new Map<string, string>()
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())

export function saveAnnot(key: string, html: string) { store.set(key, html); emit() }
export function useAnnot(key: string): string | undefined {
  return useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, () => store.get(key))
}

export type AnnotMode = 'hl' | 'ul'
export type AnnotColor = 'red' | 'blue' | 'yellow' | 'green'

/** Wrap the current selection (inside one annotatable area) in a highlight or underline. */
export function annotateSelection(mode: AnnotMode, color: AnnotColor): boolean {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false
  const range = sel.getRangeAt(0)
  const node = range.commonAncestorContainer
  const host = ((node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null)?.closest('[data-annot-key]') as HTMLElement | null
  if (!host) return false
  try {
    const el = document.createElement(mode === 'hl' ? 'mark' : 'span')
    el.className = `${mode}-${color}`
    el.dataset.annot = '1'
    el.appendChild(range.extractContents())
    range.insertNode(el)
    sel.removeAllRanges()
    saveAnnot(host.dataset.annotKey!, host.innerHTML)
    return true
  } catch { return false }
}

/** Click on a highlight/underline removes it. */
export function removeAnnot(el: HTMLElement) {
  const host = el.closest('[data-annot-key]') as HTMLElement | null
  if (!host) return
  el.replaceWith(...Array.from(el.childNodes))
  saveAnnot(host.dataset.annotKey!, host.innerHTML)
}
