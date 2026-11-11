import { useEffect, useSyncExternalStore } from 'react'
import { getStore } from './store'
import { stripGloss } from './gloss'

/**
 * Highlights/underlines: the annotated HTML of each text block, keyed by `${scope}:${attemptId}:${qid}:${area}`
 * (scope `t` = during the test, `r` = 오답노트). Kept in memory and saved per attempt to the store (Google account).
 */
const store = new Map<string, string>()
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
const loaded = new Set<string>()
const timers = new Map<string, number>()

const aidOf = (key: string) => key.split(':')[1] ?? ''

function persist(aid: string) {
  clearTimeout(timers.get(aid))
  timers.set(aid, window.setTimeout(async () => {
    timers.delete(aid)
    const items = [...store.entries()].filter(([k]) => aidOf(k) === aid).map(([k, h]) => ({ k, h }))
    try { await (await getStore()).saveAnnots(aid, items) } catch (e) { console.error('annot save failed', e) }
  }, 700))
}

export function saveAnnot(key: string, html: string) { store.set(key, html); emit(); persist(aidOf(key)) }

/** Load an attempt's saved marks once (call from any screen that shows that attempt). */
export function useAttemptAnnots(aid: string | undefined) {
  useEffect(() => {
    if (!aid || loaded.has(aid)) return
    loaded.add(aid)
    getStore().then(s => s.getAnnots(aid)).then(items => {
      let changed = false
      for (const { k, h } of items) if (!store.has(k)) { store.set(k, h); changed = true }
      if (changed) emit()
    }).catch(e => { loaded.delete(aid); console.error('annot load failed', e) })
  }, [aid])
}

/** Forget an attempt's marks (after the record is deleted). */
export function dropAnnots(aid: string) {
  for (const k of [...store.keys()]) if (aidOf(k) === aid) store.delete(k)
  loaded.delete(aid); emit()
}

export function useAnnot(key: string): string | undefined {
  return useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, () => store.get(key))
}

export type AnnotMode = 'hl' | 'ul'
export type AnnotColor = 'red' | 'blue' | 'yellow' | 'green'

/** Wrap the current selection (inside one annotatable block) in a highlight or underline. */
const HOST = '[data-annot-key], [data-note-host]'
const elOf = (n: Node) => (n.nodeType === 1 ? n : n.parentElement) as HTMLElement | null
/** Saved text blocks persist through the annot store; note editors (data-note-host) save themselves on `input`. */
function commit(host: HTMLElement) {
  if (host.dataset.annotKey) { const c = host.cloneNode(true) as HTMLElement; stripGloss(c); saveAnnot(host.dataset.annotKey, c.innerHTML) }
  else host.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Join this mark with a same-colour neighbour when only whitespace lies between them, so the line never breaks at the space. */
function mergeNeighbours(start: HTMLElement) {
  let el = start
  const same = (n: Node | null): n is HTMLElement => !!n && n.nodeType === 1 && (n as HTMLElement).tagName === el.tagName && (n as HTMLElement).className === el.className && !!(n as HTMLElement).dataset.annot
  const blank = (n: Node | null): n is Text => !!n && n.nodeType === 3 && !(n as Text).data.trim()
  let prev: Node | null = el.previousSibling; const gapP: Node[] = []
  while (blank(prev)) { gapP.unshift(prev); prev = prev.previousSibling }
  if (same(prev)) { prev.append(...gapP, ...Array.from(el.childNodes)); el.remove(); el = prev }
  let next: Node | null = el.nextSibling; const gapN: Node[] = []
  while (blank(next)) { gapN.push(next); next = next.nextSibling }
  if (same(next)) { el.append(...gapN, ...Array.from(next.childNodes)); next.remove() }
  el.normalize()
}

/** Text that must never be underlined (choice letters, word-book glosses). */
const SKIP = '.letter, .gloss-m'

/** Make `t` the only content of the mark `m` that holds it (splitting the mark around it), so its colour can change alone. */
function isolate(t: Text, m: HTMLElement) {
  const before = document.createRange(); before.setStart(m, 0); before.setEndBefore(t)
  if (!before.collapsed) { const f = before.extractContents(); if (f.textContent) { const c = m.cloneNode(false); c.appendChild(f); m.before(c) } }
  const after = document.createRange(); after.setStartAfter(t); after.setEnd(m, m.childNodes.length)
  if (!after.collapsed) { const f = after.extractContents(); if (f.textContent) { const c = m.cloneNode(false); c.appendChild(f); m.after(c) } }
}

/**
 * Wrap the current selection in a highlight/underline — text node by text node, so the markup around it
 * (choice letters, <em>, …) is never cloned. Text already marked in another colour switches to the new one.
 */
export function annotateSelection(mode: AnnotMode, color: AnnotColor): boolean {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false
  const range = sel.getRangeAt(0)
  const host = elOf(range.commonAncestorContainer)?.closest(HOST) as HTMLElement | null
  if (!host) return false
  try {
    const tag = mode === 'hl' ? 'mark' : 'span'
    const cls = `${mode}-${color}`
    let sc = range.startContainer, ec = range.endContainer
    const so = range.startOffset, eo = range.endOffset
    if (ec.nodeType === 3 && eo < (ec as Text).length) (ec as Text).splitText(eo)
    if (sc.nodeType === 3 && so > 0) { const tail = (sc as Text).splitText(so); if (ec === sc) ec = tail; sc = tail }
    const r = document.createRange()
    if (sc.nodeType === 3) r.setStartBefore(sc); else r.setStart(sc, so)
    if (ec.nodeType === 3) r.setEndAfter(ec); else r.setEnd(ec, eo)
    const root = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode!
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const texts: Text[] = []
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const t = n as Text
      if (t.data && r.intersectsNode(t) && host.contains(t) && !t.parentElement?.closest(SKIP)) texts.push(t)
    }
    if (!texts.length) return false
    for (const t of texts) {
      const old = t.parentElement?.closest(`${tag}[data-annot]`) as HTMLElement | null
      let el: HTMLElement
      if (old && host.contains(old)) {
        if (old.className === cls) { mergeNeighbours(old); continue }
        isolate(t, old); old.className = cls; el = old
      } else {
        el = document.createElement(tag); el.className = cls; el.dataset.annot = '1'
        t.before(el); el.appendChild(t)
      }
      mergeNeighbours(el)
    }
    sel.removeAllRanges()
    commit(host)
    return true
  } catch { return false }
}

/** Remove every highlight/underline touched by the current selection. */
export function clearSelectionAnnots(): boolean {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false
  const range = sel.getRangeAt(0)
  const host = elOf(range.commonAncestorContainer)?.closest(HOST) as HTMLElement | null
  if (!host) return false
  const marks = [...host.querySelectorAll<HTMLElement>('[data-annot]')].filter(m => range.intersectsNode(m))
  if (!marks.length) return false
  marks.forEach(m => m.replaceWith(...Array.from(m.childNodes)))
  host.normalize()
  sel.removeAllRanges()
  commit(host)
  return true
}

/** Click on a highlight/underline removes it. */
export function removeAnnot(el: HTMLElement) {
  const host = el.closest('[data-annot-key]') as HTMLElement | null
  if (!host || el.closest('[data-note-host]')) return
  el.replaceWith(...Array.from(el.childNodes))
  commit(host)
}
