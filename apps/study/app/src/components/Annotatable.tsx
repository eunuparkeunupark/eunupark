import type { ReactNode } from 'react'
import { useAnnot } from '../lib/annot'

/**
 * An area you can highlight/underline. Once annotated it renders the saved HTML instead of its children.
 * `fb`: a second key to show when this one has no marks yet (오답노트 shows what you marked during the test).
 */
export default function Annotatable({ k, fb, children, className }: { k: string; fb?: string; children: ReactNode; className?: string }) {
  const own = useAnnot(k)
  const fallback = useAnnot(fb ?? '')
  const saved = own ?? (fb ? fallback : undefined)
  return saved !== undefined
    ? <div className={`annot ${className ?? ''}`} data-annot-key={k} dangerouslySetInnerHTML={{ __html: saved }} />
    : <div className={`annot ${className ?? ''}`} data-annot-key={k}>{children}</div>
}
