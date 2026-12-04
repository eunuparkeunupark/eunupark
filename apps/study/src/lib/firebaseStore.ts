import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore'
import { fb } from './firebase'
import { figQid, splitFigures, type Store } from './store'
import type { Attempt, DrillSave, MyWord, WordEdits, Notes, Progress, Question, ResetAt } from './types'
import type { VocabSession } from './words'
import type { CoachSave, TipNote, TipSave } from './coach'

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
      // figures: one doc per question (all of its images), written in batches
      const byQ = new Map<string, Record<string, string>>()
      for (const [ref, src] of Object.entries(figs)) { const k = figQid(ref); byQ.set(k, { ...(byQ.get(k) ?? {}), [ref]: src }) }
      const entries = [...byQ.entries()]
      let sizeInBatch = 0, b = writeBatch(db), inBatch = 0
      for (let i = 0; i < entries.length; i++) {
        const [qid, m] = entries[i]
        const size = Object.values(m).reduce((s, v) => s + v.length, 0)
        if (size > 950_000) { onProgress?.(`건너뜀(그림이 너무 큼): ${qid}`); continue }
        if (inBatch > 0 && (inBatch >= 10 || sizeInBatch + size > 8_000_000)) { await b.commit(); b = writeBatch(db); inBatch = 0; sizeInBatch = 0 }
        b.set(doc(db, 'figs', qid), { m }); inBatch++; sizeInBatch += size
        if (i % 20 === 0) onProgress?.(`그림 ${i + 1}/${entries.length}`)
      }
      if (inBatch > 0) await b.commit()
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
      for (const d of (await getDocs(collection(db, 'figs'))).docs) await deleteDoc(d.ref)
    },
    async getFigure(ref) {
      if (figCache.has(ref)) return figCache.get(ref)
      const qid = figQid(ref)
      const s = await getDoc(doc(db, 'figs', qid))
      if (s.exists()) {
        const m = s.data().m as Record<string, string>
        for (const [k, v] of Object.entries(m)) figCache.set(k, v)
        if (figCache.has(ref)) return figCache.get(ref)
      }
      // older imports stored one doc per figure
      const old = await getDoc(doc(db, 'figures', ref))
      const v = old.exists() ? (old.data().src as string) : undefined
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
    async deleteAttempt(id) {
      await deleteDoc(doc(db, 'users', uid(), 'attempts', id))
      await deleteDoc(doc(db, 'users', uid(), 'annots', id)).catch(() => {})
    },
    async getAnnots(aid) {
      const s = await getDoc(doc(db, 'users', uid(), 'annots', aid))
      return s.exists() ? ((s.data().items as { k: string; h: string }[]) ?? []) : []
    },
    async saveAnnots(aid, items) { await setDoc(doc(db, 'users', uid(), 'annots', aid), { items: clean(items) }) },
    async getProgress() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'progress'))
      return s.exists() ? ((s.data().q as Progress) ?? {}) : {}
    },
    async saveProgress(p) { await setDoc(doc(db, 'users', uid(), 'meta', 'progress'), { q: p }) },
    async getResetAt() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'reset'))
      return s.exists() ? (s.data() as ResetAt) : {}
    },
    async getNotes() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'notes'))
      return s.exists() ? ((s.data().n as Notes) ?? {}) : {}
    },
    async getCoach(sec) {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'coach_' + sec))
      return s.exists() ? (s.data() as CoachSave) : undefined
    },
    async saveCoach(sec, c) { await setDoc(doc(db, 'users', uid(), 'meta', 'coach_' + sec), clean(c)) },
    async getTips(sec) {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'tips_' + sec))
      return s.exists() ? (s.data() as TipSave) : undefined
    },
    async getTipEdits() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'tipedits'))
      return s.exists() ? ((s.data().e as Record<string, string>) ?? {}) : {}
    },
    async saveTipEdits(e) { await setDoc(doc(db, 'users', uid(), 'meta', 'tipedits'), { e: clean(e) }) },
    async getTipNotes() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'tipnotes'))
      return s.exists() ? ((s.data().n as Record<string, TipNote>) ?? {}) : {}
    },
    async saveTipNotes(n) { await setDoc(doc(db, 'users', uid(), 'meta', 'tipnotes'), { n: clean(n) }) },
    async saveTips(sec, t) { await setDoc(doc(db, 'users', uid(), 'meta', 'tips_' + sec), clean(t)) },
    async saveNotes(n) { await setDoc(doc(db, 'users', uid(), 'meta', 'notes'), { n: clean(n) }) },
    async saveResetAt(r) { await setDoc(doc(db, 'users', uid(), 'meta', 'reset'), clean(r)) },
    async getWords() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'words'))
      return s.exists() ? ((s.data().list as MyWord[]) ?? []) : []
    },
    async saveWords(w) { await setDoc(doc(db, 'users', uid(), 'meta', 'words'), { list: clean(w) }) },
    async getWordEdits() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'wordEdits'))
      return s.exists() ? ((s.data().e as WordEdits) ?? {}) : {}
    },
    async saveWordEdits(e) { await setDoc(doc(db, 'users', uid(), 'meta', 'wordEdits'), { e: clean(e) }) },
    async getDrill() {
      const s = await getDoc(doc(db, 'users', uid(), 'meta', 'drill'))
      if (!s.exists()) return { excluded: [], session: null }
      const d = s.data()
      return { excluded: (d.excluded as string[]) ?? [], session: d.session ? JSON.parse(d.session as string) : null } as DrillSave
    },
    async listVocab() {
      const snap = await getDocs(collection(db, 'users', uid(), 'vocab'))
      return snap.docs.map(d => d.data() as VocabSession).sort((a, b) => b.createdAt - a.createdAt)
    },
    async getVocab(id) {
      const s = await getDoc(doc(db, 'users', uid(), 'vocab', id))
      return s.exists() ? (s.data() as VocabSession) : undefined
    },
    async saveVocab(v) { await setDoc(doc(db, 'users', uid(), 'vocab', v.id), clean(v)) },
    async getAiQuestions() {
      const snap = await getDocs(collection(db, 'users', uid(), 'aiq'))
      return snap.docs.map(d => d.data() as Question)
    },
    async saveAiQuestions(qs) {
      for (let i = 0; i < qs.length; i += 400) {
        const b = writeBatch(db)
        qs.slice(i, i + 400).forEach(q => b.set(doc(db, 'users', uid(), 'aiq', q.id), clean(q)))
        await b.commit()
      }
    },
    async deleteVocab(id) { await deleteDoc(doc(db, 'users', uid(), 'vocab', id)) },
    async saveDrill(d) {
      // session holds nested arrays (missed: [word, n][]), which Firestore can't store directly
      await setDoc(doc(db, 'users', uid(), 'meta', 'drill'), { excluded: d.excluded, session: d.session ? JSON.stringify(d.session) : null })
    },
  }
}
