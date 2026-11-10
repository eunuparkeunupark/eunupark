import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ALLOWED_EMAILS, FIREBASE_ENABLED } from './config'
import { getStore, type Store } from './store'
import { isCorrect } from './grading'
import type { Attempt, MyWord, Progress, Question } from './types'

export interface AppUser { name: string; email: string }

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
  saveWords: (next: MyWord[] | ((cur: MyWord[]) => MyWord[])) => Promise<void>
}

const AppCtx = createContext<Ctx>(null!)
export const useApp = () => useContext(AppCtx)

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [store, setStore] = useState<Store | null>(null)
  const [bank, setBank] = useState<Question[]>([])
  const [progress, setProgress] = useState<Progress>({})
  const [ready, setReady] = useState(false)
  const [words, setWords] = useState<MyWord[]>([])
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
      unsub = onUser(u => {
        setUser(u ? { name: u.displayName || u.email || 'Student', email: (u.email || '').toLowerCase() } : null)
        setAuthReady(true)
      })
    })
    return () => unsub()
  }, [])

  const allowed = !FIREBASE_ENABLED || (!!user && ALLOWED_EMAILS.includes(user.email))

  const refresh = useCallback(async () => {
    const s = await getStore()
    setStore(s)
    const [b, p, w] = await Promise.all([s.loadBank(), s.getProgress(), s.getWords()])
    setBank(b); setProgress(p); setWords(w); setReady(true)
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
  const bankById = new Map(bank.map(q => [q.id, q]))
  return (
    <AppCtx.Provider value={{ mode: FIREBASE_ENABLED ? 'firebase' : 'local', user, authReady, allowed, store, bank, bankById, progress, ready, refresh, setProgress, signIn, signOut, words, saveWords }}>
      {children}
    </AppCtx.Provider>
  )
}

/** Apply a finished attempt to per-question progress. */
export function applyAttempt(prog: Progress, a: Attempt, bankById: Map<string, Question>, answeredOnly = false): Progress {
  const next = { ...prog }
  for (const m of a.modules) for (const id of m.qids) {
    const q = bankById.get(id); if (!q) continue
    if (answeredOnly && !m.answers[id]) continue
    const ok = isCorrect(q, m.answers[id])
    const cur = next[id] ?? { n: 0, last: false, wrong: 0, at: 0 }
    next[id] = { n: cur.n + 1, last: ok, wrong: cur.wrong + (ok ? 0 : 1), at: Date.now() }
  }
  return next
}
