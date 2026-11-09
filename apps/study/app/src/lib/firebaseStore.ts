import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore'
import { fb } from './firebase'
import { splitFigures, type Store } from './store'
import type { Attempt, DrillSave, MyWord, Progress, Question } from './types'

const CHUNK = 120

// Firestore rejects undefined values
const clean = <T,>(o: T): T => JSON.parse(JSON.stringify(o))

export function createFirebaseStore(): Store {
  const { db, auth } = fb()
  const uid = () => {
    const u = auth.currentUser
    if (!u) throw new Error('로그인이 필요해')
    return u.uid
  }
  const figCache = new Map<string, string>()
  return {
    async loadBank() {
      const snap = await getDocs(collection(db, 'bank'))
      const out: Question[] = []
      snap.forEach(d => out.push(...((d.data().questions as Question[]) ?? [])))
      return out
    },
    async importBank(qs, onProgress) {
      const existing = await this.loadBank()
      const map = new Map(existing.map(q => [q.id, q]))
      const { clean: cq, figs } = splitFigures(qs)
      cq.forEach(q => map.set(q.id, q))
      const all = [...map.values()].sort((a, b) => a.id.localeCompare(b.id))
      // figures (one doc each, in batches)
      const entries = Object.entries(figs)
      for (let i = 0; i < entries.length; i += 20) {
        const b = writeBatch(db)
        entries.slice(i, i + 20).forEach(([ref, src]) => b.set(doc(db, 'figures', ref), { src }))
        await b.commit()
        onProgress?.(`그림 ${Math.min(i + 20, entries.length)}/${entries.length}`)
      }
      // bank chunks
      const old = await getDocs(collection(db, 'bank'))
      const n = Math.ceil(all.length / CHUNK)
      for (let i = 0; i < n; i++) {
        await setDoc(doc(db, 'bank', `c${String(i).padStart(3, '0')}`), { questions: clean(all.slice(i * CHUNK, (i + 1) * CHUNK)) })
        onProgress?.(`문제 ${Math.min((i + 1) * CHUNK, all.length)}/${all.length}`)
      }
      for (const d of old.docs) if (Number(d.id.slice(1)) >= n) await deleteDoc(d.ref)
    },
    async clearBank() {
      for (const d of (await getDocs(collection(db, 'bank'))).docs) await deleteDoc(d.ref)
      for (const d of (await getDocs(collection(db, 'figures'))).docs) await deleteDoc(d.ref)
    },
    async getFigure(ref) {
      if (figCache.has(ref)) return figCache.get(ref)
      const s = await getDoc(doc(db, 'figures', ref))
      const v = s.exists() ? (s.data().src as string) : undefined
      if (v) figCache.set(ref, v)
      return v
    },
    async listAttempts() {
      const snap = await getDocs(collection(db, 'users', uid(), 'attempts'))
      return snap.docs.map(d => d.data() as Attempt).sort((a, b) => b.createdAt - a.createdAt)
    },
    async getAttempt(id) {
      const s = await getDoc(doc(db, 'users', uid(), 'attempts', id))
      return s.exists() ? (s.data() as Attempt) : undefined
    },
    async saveAttempt(a) { await setDoc(doc(db, 'users', uid(), 'attempts', a.id), clean(a)) },
    async deleteAttempt(id) { await deleteDoc(doc(db, 'users', uid(), 'attempts', id)) },
    async getProgress() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'progress'))
      return s.exists() ? ((s.data().q as Progress) ?? {}) : {}
    },
    async saveProgress(p) { await setDoc(doc(db, 'users', uid(), 'meta', 'progress'), { q: p }) },
    async getWords() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'words'))
      return s.exists() ? ((s.data().list as MyWord[]) ?? []) : []
    },
    async saveWords(w) { await setDoc(doc(db, 'users', uid(), 'meta', 'words'), { list: clean(w) }) },
    async getDrill() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'drill'))
      if (!s.exists()) return { excluded: [], session: null }
      const d = s.data()
      return { excluded: (d.excluded as string[]) ?? [], session: d.session ? JSON.parse(d.session as string) : null } as DrillSave
    },
    async saveDrill(d) {
      // session holds nested arrays (missed: [word, n][]), which Firestore can't store directly
      await setDoc(doc(db, 'users', uid(), 'meta', 'drill'), { excluded: d.excluded, session: d.session ? JSON.stringify(d.session) : null })
    },
  }
}
