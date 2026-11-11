import type { ReactNode } from 'react'
import { useAnnot } from '../lib/annot'

/** Older marks could carry cloned choice letters (green circles) inside an underline — drop them. */
function clean(html: string): string {
  if (!html.includes('letter')) return html
  const d = document.createElement('div'); d.innerHTML = html
  d.querySelectorAll('[data-annot] .letter').forEach(e => e.remove())
  return d.innerHTML
}

/**
 * An area you can highlight/underline. Once annotated it renders the saved HTML instead of its children.
 * `fb`: a second key to show when this one has no marks yet (오답노트 shows what you marked during the test).
 */
export default function Annotatable({ k, fb, children, className }: { k: string; fb?: string; children: ReactNode; className?: string }) {
  const own = useAnnot(k)
  const fallback = useAnnot(fb ?? '')
  const saved = own ?? (fb ? fallback : undefined)
  return saved !== undefined
    ? <div className={`annot ${className ?? ''}`} data-annot-key={k} dangerouslySetInnerHTML={{ __html: clean(saved) }} />
    : <div className={`annot ${className ?? ''}`} data-annot-key={k}>{children}</div>
}
