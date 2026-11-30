import type { QNote } from './types'

/** The two note boxes: Why & Solution, and T & R (old separate T / R notes are shown merged). */
export const NOTE_FIELDS = [['why', 'Why & Solution'], ['tr', 'T & R']] as const
export type NoteKey = (typeof NOTE_FIELDS)[number][0]

export function noteVal(n: QNote | undefined, k: NoteKey): string {
  if (!n) return ''
  if (k === 'why') return n.why ?? ''
  if (n.tr !== undefined) return n.tr
  const parts = [n.t, n.r].filter((x): x is string => !!x)
  return parts.join(n.h ? '<br>' : '\n')
}

/** Patch to save when box `k` changes (T & R replaces the old t / r fields). */
export const notePatch = (k: NoteKey, v: string): Partial<QNote> => (k === 'why' ? { why: v, h: true } : { tr: v, t: '', r: '', h: true })

/** Note text without tags (empty string when nothing was written). */
export const plainNote = (h?: string) => (h ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;|\u200b/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim()
