import type { MyWord } from './types'

export interface BuiltinWord { w: string; m: string; s: string }

let builtin: Promise<Map<string, BuiltinWord>> | null = null
/** The SAT vocab list that ships with the drill (public/vocab/vocab.json). */
export function loadBuiltin() {
  if (!builtin) builtin = fetch('/vocab/vocab.json').then(r => r.json()).then((l: BuiltinWord[]) => new Map(l.map(x => [x.w.toLowerCase(), x]))).catch(() => new Map())
  return builtin
}

/** Clean a text selection into a word/short phrase, or null if it doesn't look like one. */
export function normalizeSelection(t: string): string | null {
  const s = t.replace(/\s+/g, ' ').trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')
  if (!s || s.length > 40 || !/\p{L}/u.test(s) || s.split(' ').length > 4) return null
  return s
}

const variants = (w: string) => {
  const l = w.toLowerCase()
  const out = [l]
  if (l.endsWith('ies')) out.push(l.slice(0, -3) + 'y')
  if (l.endsWith('es')) out.push(l.slice(0, -2))
  if (l.endsWith('s')) out.push(l.slice(0, -1))
  if (l.endsWith('ied')) out.push(l.slice(0, -3) + 'y')
  if (l.endsWith('ed')) out.push(l.slice(0, -2), l.slice(0, -1))
  if (l.endsWith('ing')) out.push(l.slice(0, -3), l.slice(0, -3) + 'e')
  if (l.endsWith('ly')) out.push(l.slice(0, -2))
  return out
}

export async function lookupBuiltin(w: string): Promise<BuiltinWord | null> {
  const m = await loadBuiltin()
  for (const v of variants(w)) { const hit = m.get(v); if (hit) return hit }
  return null
}

/** English definition from the free dictionary API (no key). */
export async function lookupDefinition(w: string): Promise<string | undefined> {
  if (w.includes(' ')) return undefined
  try {
    const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w.toLowerCase()))
    if (!r.ok) return undefined
    const data = await r.json()
    const meaning = data?.[0]?.meanings?.[0]
    const def = meaning?.definitions?.[0]?.definition
    return def ? `(${meaning.partOfSpeech}) ${def}` : undefined
  } catch { return undefined }
}

/** The sentence of `block` that contains `sel`. */
export function sentenceAround(block: string, sel: string): string {
  const text = block.replace(/\s+/g, ' ').trim()
  const parts = text.match(/[^.!?]+[.!?]+["”’)]*|[^.!?]+$/g) ?? [text]
  const hit = parts.find(p => p.includes(sel)) ?? text
  const out = hit.trim()
  return out.length > 400 ? out.slice(0, 400) + '…' : out
}

/** Items for the drill's "내 단어장" deck (only words that have some meaning). */
export function drillItems(words: MyWord[]) {
  return words.filter(w => w.m || w.def).map(w => ({ w: w.w, m: w.m || w.def!, s: w.s || '', ctx: w.ctx || '', cat: w.m ? '내 단어' : '영영 뜻' }))
}

export const sameWord = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
