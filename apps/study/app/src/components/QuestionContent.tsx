import { useEffect, useState } from 'react'
import { useApp } from '../lib/app'
import type { Part } from '../lib/types'

/** `native`: draw at the stored display size (math question/choice/rationale images). */
export function Figure({ part, native, zoom = 1.4 }: { part: Extract<Part, { type: 'img' }>; native?: boolean; zoom?: number }) {
  const { store } = useApp()
  const [src, setSrc] = useState<string | undefined>(part.src)
  useEffect(() => {
    if (!part.src && part.ref && store) store.getFigure(part.ref).then(setSrc)
  }, [part.ref, part.src, store])
  const maxW = native ? Math.round(part.w * zoom) : Math.min(part.w * 1.35, 560)
  return (
    <div className={`figure ${native ? 'native' : ''}`} style={{ maxWidth: maxW, aspectRatio: `${part.w} / ${part.h}` }}>
      {src ? <img src={src} alt="figure" /> : <div className="figure-loading">그림 불러오는 중…</div>}
    </div>
  )
}

export function Passage({ parts, native }: { parts: Part[]; native?: boolean }) {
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
    else out.push(<Figure key={i} part={p} native={native} />)
  })
  flush(parts.length)
  return <div className="passage">{out}</div>
}

export const Html = ({ html, className }: { html: string; className?: string }) =>
  <span className={className} dangerouslySetInnerHTML={{ __html: html }} />

/** One choice body: text (R&W) or an image (Math). */
export function ChoiceBody({ q, i }: { q: import('../lib/types').Question; i: number }) {
  const img = q.choiceImgs?.[i]
  if (img && img.type === 'img') return <Figure part={img} native />
  return <Html html={q.choices[i] ?? ''} />
}
