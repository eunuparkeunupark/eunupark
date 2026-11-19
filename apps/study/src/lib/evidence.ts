/** Temporarily highlight a quote inside a question's passage (CSS Custom Highlight API — the DOM isn't touched). */
const norm = (c: string) => (/[\u2018\u2019]/.test(c) ? "'" : /[\u201c\u201d]/.test(c) ? '"' : /[\u2013\u2014]/.test(c) ? '-' : /\s/.test(c) ? ' ' : c.toLowerCase())

function findRange(root: Element, quote: string): Range | null {
  const nodes: Text[] = []
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => ((n.parentElement?.closest('.gloss-m')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) })
  let n: Node | null
  while ((n = tw.nextNode())) nodes.push(n as Text)
  let text = ''
  const map: [Text, number][] = []
  for (const t of nodes) for (let i = 0; i < t.data.length; i++) { text += norm(t.data[i]); map.push([t, i]) }
  const q = [...quote.trim()].map(norm).join('').replace(/ +/g, ' ')
  const tries = [q, q.slice(0, 60), q.slice(-60)].filter(x => x.length >= 4)
  for (const k of tries) {
    const i = text.indexOf(k)
    if (i >= 0) {
      const r = document.createRange()
      const [sn, so] = map[i], [en, eo] = map[i + k.length - 1]
      r.setStart(sn, so); r.setEnd(en, eo + 1)
      return r
    }
  }
  return null
}

export function showEvidence(qid: string, quote: string | undefined) {
  const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights
  const H = (window as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight
  if (!reg || !H) return
  reg.delete('evidence')
  if (!quote) return
  const roots = document.querySelectorAll(`.vocab-src[data-qid="${qid}"] .passage`)
  const ranges: Range[] = []
  roots.forEach(root => { const r = findRange(root, quote); if (r) ranges.push(r) })
  if (ranges.length) {
    reg.set('evidence', new H(...ranges))
    const el = ranges[0].startContainer.parentElement
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
}
export const clearEvidence = () => { (CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.delete('evidence') }
