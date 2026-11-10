import type { ReactNode } from 'react'
import { useAnnot } from '../lib/annot'

/** An area you can highlight/underline. Once annotated it renders the saved HTML instead of its children. */
export default function Annotatable({ k, children, className }: { k: string; children: ReactNode; className?: string }) {
  const saved = useAnnot(k)
  return saved !== undefined
    ? <div className={`annot ${className ?? ''}`} data-annot-key={k} dangerouslySetInnerHTML={{ __html: saved }} />
    : <div className={`annot ${className ?? ''}`} data-annot-key={k}>{children}</div>
}
