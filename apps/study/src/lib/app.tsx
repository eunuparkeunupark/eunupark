import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ALLOWED_EMAILS, FIREBASE_ENABLED } from './config'
import { getStore, type Store } from './store'
import { isCorrect, submitted } from './grading'
import type { Attempt, MyWord, WordEdits, Progress, Question, ResetAt, Section } from './types'

export interface AppUser { name: string; email: string; photo?: string }

interface Ctx {
  mode: 'local' | 'firebase'
  user: AppUser | null
  authReady: boolean
  allowed: boolean
  store: Store | null
  bank: Question[]
  bankById: Map<string, Question>
  progress: Progress
  ready: boolean
  refresh: () => Promise<void>
  setProgress: (p: Progress) => void
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  words: MyWord[]
  wordEdits: WordEdits
  saveWordEdits: (next: (cur: WordEdits) => WordEdits) => Promise<void>
  saveWords: (next: MyWord[] | ((cur: MyWord[]) => MyWord[])) => Promise<void>
  /** Rebuild solved/wrong status from the remaining finished records (after a delete). */
  recomputeProgress: () => Promise<void>
  /** Mark every question of these sections as unsolved again (records stay). */
  resetProgress: (sections: Section[]) => Promise<void>
  addAiQuestions: (qs: Question[]) => Promise<void>
}

const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [store, setStore] = useState<Store | null>(null)
  const [bank, setBank] = useState<Question[]>([])
  const [aiQs, setAiQs] = useState<Question[]>([])
  const [progress, setProgress] = useState<Progress>({})
  const [ready, setReady] = useState(false)
  const [words, setWords] = useState<MyWord[]>([])
  const [wordEdits, setWordEdits] = useState<WordEdits>({})
  const editsRef = useRef<WordEdits>({}); editsRef.current = wordEdits
  const wordsRef = useRef<MyWord[]>([])
  wordsRef.current = words

  useEffect(() => {
    if (!FIREBASE_ENABLED) {
      setUser({ name: localStorage.getItem('ws-name') || 'Student', email: 'local' })
      setAuthReady(true)
      return
    }
    let unsub = () => {}
    import('./firebase').then(({ onUser }) => {
      unsub = onUser((u, p) => {
        // SSO(커스텀 토큰) 사용자는 u.email 이 비어 있어 세션 프로필(p)을 우선한다
        setUser(u ? { name: p?.name || u.displayName || p?.email || u.email || 'Student', email: (p?.email || u.email || '').toLowerCase(), photo: p?.picture || u.photoURL || undefined } : null)
        setAuthReady(true)
      })
    })
    return () => unsub()
  }, [])

  const allowed = !FIREBASE_ENABLED || (!!user && ALLOWED_EMAILS.includes(user.email))

  const refresh = useCallback(async () => {
    const s = await getStore()
    setStore(s)
    const [b, p, w, we, ai] = await Promise.all([s.loadBank(), s.getProgress(), s.getWords(), s.getWordEdits().catch(() => ({})), s.getAiQuestions().catch(() => [] as Question[])])
    setBank(b); setAiQs(ai); setProgress(p); setWords(w); setWordEdits(we); setReady(true)
  }, [])

  useEffect(() => {
    if (authReady && user && allowed) refresh().catch(e => { console.error(e); setReady(true) })
  }, [authReady, user, allowed, refresh])

  const signIn = async () => { const m = await import('./firebase'); await m.login() }
  const signOut = async () => { const m = await import('./firebase'); await m.logout(); setReady(false); setBank([]) }

  const saveWords = async (next: MyWord[] | ((cur: MyWord[]) => MyWord[])) => {
    const w = typeof next === 'function' ? next(wordsRef.current) : next
    wordsRef.current = w; setWords(w)
    if (store) await store.saveWords(w)
  }
  const saveWordEdits = async (fn: (cur: WordEdits) => WordEdits) => {
    const e = fn(editsRef.current); editsRef.current = e; setWordEdits(e)
    if (store) await store.saveWordEdits(e)
  }
  // AI look-alikes resolve like bank questions (records point at them) but never feed the test builder
  const bankById = new Map([...aiQs, ...bank].map(q => [q.id, q]))
  const addAiQuestions = async (qs: Question[]) => {
    if (!store || !qs.length) return
    await store.saveAiQuestions(qs)
    setAiQs(cur => [...cur.filter(x => !qs.some(q => q.id === x.id)), ...qs])
  }
  const recomputeProgress = async () => {
    if (!store) return
    const [atts, resetAt] = await Promise.all([store.listAttempts(), store.getResetAt()])
    const p = rebuildProgress(atts, bankById, resetAt)
    await store.saveProgress(p); setProgress(p)
  }
  const resetProgress = async (sections: Section[]) => {
    if (!store) return
    const cur = await store.getResetAt()
    const now = Date.now()
    const next: ResetAt = { ...cur }
    sections.forEach(s => { next[s] = now })
    await store.saveResetAt(next)
    await recomputeProgress()
  }
  return (
    <AppCtx.Provider value={{ mode: FIREBASE_ENABLED ? 'firebase' : 'local', user, authReady, allowed, store, bank, bankById, progress, ready, refresh, setProgress, signIn, signOut, words, saveWords, wordEdits, saveWordEdits, recomputeProgress, resetProgress, addAiQuestions }}>
      {children}
    </AppCtx.Provider>
  )
}

/** Apply a finished attempt to per-question progress. */
export function applyAttempt(prog: Progress, a: Attempt, bankById: Map<string, Question>, answeredOnly = false, resetAt: ResetAt = {}): Progress {
  const next = { ...prog }
  const at = a.finishedAt ?? a.createdAt
  for (const m of a.modules) for (const id of m.qids) {
    const q = bankById.get(id); if (!q) continue
    if ((resetAt[q.section] ?? 0) >= at) continue
    void answeredOnly
    if (!submitted(a, m, id)) continue   // not answered / not submitted: neither right nor wrong
    const ok = isCorrect(q, m.answers[id])
    const cur = next[id] ?? { n: 0, last: false, wrong: 0, at: 0 }
    next[id] = { n: cur.n + 1, last: ok, wrong: cur.wrong + (ok ? 0 : 1), at }
  }
  return next
}

/** Solved/wrong status from scratch: every finished record, oldest first, ignoring anything before a reset. */
export function rebuildProgress(attempts: Attempt[], bankById: Map<string, Question>, resetAt: ResetAt): Progress {
  let p: Progress = {}
  const done = attempts.filter(a => a.status === 'done').sort((a, b) => (a.finishedAt ?? a.createdAt) - (b.finishedAt ?? b.createdAt))
  for (const a of done) p = applyAttempt(p, a, bankById, !!a.ended, resetAt)
  return p
}
