import { useEffect, useState } from 'react'
import { useApp } from '../lib/app'
import type { Part } from '../lib/types'
import Annotatable from './Annotatable'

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

const plainText = (h: string) => h.replace(/<[^>]+>/g, '').trim()
const isShortLine = (p: Part) => p.type === 'p' && !p.html.startsWith('<strong>') && !/^\s*•/.test(plainText(p.html)) && plainText(p.html).length <= 62

/** Poems come in as one paragraph per line; fold runs of 3+ short lines back into one verse block. */
function foldVerse(parts: Part[]): Part[] {
  const out: Part[] = []
  let i = 0
  while (i < parts.length) {
    let j = i
    while (j < parts.length && isShortLine(parts[j])) j++
    if (j - i >= 3) {
      out.push({ type: 'p', html: parts.slice(i, j).map(x => (x as { html: string }).html.trim()).join('<br>'), verse: true } as Part)
      i = j
    } else { out.push(parts[i]); i++ }
  }
  return out
}

/**
 * `annot`: make each text block highlightable on its own (figures stay out of the saved HTML).
 * Keys are `${annot.k}:${i}`; `annot.fb` is the fallback key prefix (test-time marks shown in 오답노트).
 */
export function Passage({ parts: raw, native, annot }: { parts: Part[]; native?: boolean; annot?: { k: string; fb?: string } }) {
  const parts = foldVerse(raw)
  const wrap = (i: number | string, node: React.ReactNode) =>
    annot ? <Annotatable key={'a' + i} k={`${annot.k}:${i}`} fb={annot.fb && `${annot.fb}:${i}`}>{node}</Annotatable> : node
  // group consecutive bullet paragraphs into lists
  const out: React.ReactNode[] = []
  let bullets: string[] = []
  const flush = (k: number) => {
    if (bullets.length) {
      out.push(wrap('ul' + k, <ul key={'ul' + k} className="notes">{bullets.map((b, i) => <li key={i} dangerouslySetInnerHTML={{ __html: b }} />)}</ul>))
      bullets = []
    }
  }
  parts.forEach((p, i) => {
    if (p.type === 'p' && /^\s*•/.test(p.html.replace(/<[^>]+>/g, ''))) {
      bullets.push(p.html.replace(/^(\s*(<[^>]+>)*)\s*•\s*/, '$1'))
      return
    }
    flush(i)
    if (p.type === 'p') out.push(wrap(i, <p key={i} className={[(p as { verse?: boolean }).verse ? 'verse' : '', p.quote ? 'quote' : ''].filter(Boolean).join(' ') || undefined} dangerouslySetInnerHTML={{ __html: p.html }} />))
    else if (p.type === 'html') out.push(wrap(i, <div key={i} className="ptable" dangerouslySetInnerHTML={{ __html: p.html }} />))
    else out.push(<Figure key={i} part={p} native={native} />)
  })
  flush(parts.length)
  return <div className="passage">{out}</div>
}

export const Html = ({ html, className }: { html: string; className?: string }) =>
  <span className={className} dangerouslySetInnerHTML={{ __html: html }} />

/** One choice body: text (R&W) or an image (Math). */
/** Number of answer choices (math choices are images, AI-made math choices are text). */
export const choiceCount = (q: import('../lib/types').Question) => q.choiceImgs?.length || q.choices.length

export function ChoiceBody({ q, i }: { q: import('../lib/types').Question; i: number }) {
  const img = q.choiceImgs?.[i]
  if (img && img.type === 'img') return <Figure part={img} native />
  return <Html html={q.choices[i] ?? ''} />
}
