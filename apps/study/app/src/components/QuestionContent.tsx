import { useEffect, useState } from 'react'
import { useApp } from '../lib/app'
import type { Part } from '../lib/types'

function Figure({ part }: { part: Extract<Part, { type: 'img' }> }) {
  const { store } = useApp()
  const [src, setSrc] = useState<string | undefined>(part.src)
  useEffect(() => {
    if (!part.src && part.ref && store) store.getFigure(part.ref).then(setSrc)
  }, [part.ref, part.src, store])
  const maxW = Math.min(part.w * 1.35, 560)
  return (
    <div className="figure" style={{ maxWidth: maxW, aspectRatio: `${part.w} / ${part.h}` }}>
      {src ? <img src={src} alt="figure" /> : <div className="figure-loading">그림 불러오는 중…</div>}
    </div>
  )
}

export function Passage({ parts }: { parts: Part[] }) {
  // group consecutive bullet paragraphs into lists
  const out: React.ReactNode[] = []
  let bullets: string[] = []
  const flush = (k: number) => {
    if (bullets.length) {
      out.push(<ul key={'ul' + k} className="notes">{bullets.map((b, i) => <li key={i} dangerouslySetInnerHTML={{ __html: b }} />)}</ul>)
      bullets = []
    }
  }
  parts.forEach((p, i) => {
    if (p.type === 'p' && /^\s*•/.test(p.html.replace(/<[^>]+>/g, ''))) {
      bullets.push(p.html.replace(/^(\s*(<[^>]+>)*)\s*•\s*/, '$1'))
      return
    }
    flush(i)
    if (p.type === 'p') out.push(<p key={i} dangerouslySetInnerHTML={{ __html: p.html }} />)
    else out.push(<Figure key={i} part={p} />)
  })
  flush(parts.length)
  return <div className="passage">{out}</div>
}

export const Html = ({ html, className }: { html: string; className?: string }) =>
  <span className={className} dangerouslySetInnerHTML={{ __html: html }} />
