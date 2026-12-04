import { get, set, del, keys, getMany } from 'idb-keyval'
import type { Attempt, DrillSave, MyWord, WordEdits, Notes, Part, Progress, Question, ResetAt, Section } from './types'
import type { CoachSave, TipNote, TipSave } from './coach'
import type { VocabSession } from './words'
import { FIREBASE_ENABLED } from './config'

export interface Store {
  loadBank(): Promise<Question[]>
  importBank(qs: Question[], onProgress?: (msg: string) => void): Promise<void>
  clearBank(): Promise<void>
  getFigure(ref: string): Promise<string | undefined>
  listAttempts(): Promise<Attempt[]>
  getAttempt(id: string): Promise<Attempt | undefined>
  saveAttempt(a: Attempt): Promise<void>
  deleteAttempt(id: string): Promise<void>
  getProgress(): Promise<Progress>
  saveProgress(p: Progress): Promise<void>
  getResetAt(): Promise<ResetAt>
  getNotes(): Promise<Notes>
  saveNotes(n: Notes): Promise<void>
  saveResetAt(r: ResetAt): Promise<void>
  getWords(): Promise<MyWord[]>
  saveWords(w: MyWord[]): Promise<void>
  getWordEdits(): Promise<WordEdits>
  saveWordEdits(e: WordEdits): Promise<void>
  getDrill(): Promise<DrillSave>
  saveDrill(d: DrillSave): Promise<void>
  listVocab(): Promise<VocabSession[]>
  getVocab(id: string): Promise<VocabSession | undefined>
  saveVocab(s: VocabSession): Promise<void>
  deleteVocab(id: string): Promise<void>
  /** Highlights/underlines of one attempt */
  getAnnots(aid: string): Promise<AnnotItem[]>
  saveAnnots(aid: string, items: AnnotItem[]): Promise<void>
  /** AI-made look-alike questions (kept apart from the College Board bank) */
  getAiQuestions(): Promise<Question[]>
  saveAiQuestions(qs: Question[]): Promise<void>
  /** 유형별 피드백 (saved per section) */
  getCoach(sec: Section): Promise<CoachSave | undefined>
  saveCoach(sec: Section, c: CoachSave): Promise<void>
  /** Tip 탭: my tips per skill (saved per section) */
  getTips(sec: Section): Promise<TipSave | undefined>
  saveTips(sec: Section, t: TipSave): Promise<void>
  /** AI drawings on Tip examples, keyed by tip+question */
  getTipNotes(): Promise<Record<string, TipNote>>
  /** my own wording of the built-in tips, keyed g:<sec>:<i> / b:<sec>:<skill>:<i> */
  getTipEdits(): Promise<Record<string, string>>
  saveTipEdits(e: Record<string, string>): Promise<void>
  saveTipNotes(n: Record<string, TipNote>): Promise<void>
}
export interface AnnotItem { k: string; h: string }

/** Pull inline images out so the question list stays light. Refs: `<id>-<i>` (passage), `<id>-c<i>` (choice), `<id>-r` (rationale). */
export function splitFigures(qs: Question[]) {
  const figs: Record<string, string> = {}
  const take = (p: Part | null | undefined, ref: string): Part | null | undefined => {
    if (p && p.type === 'img' && p.src) { figs[ref] = p.src; return { type: 'img', ref, w: p.w, h: p.h } }
    return p
  }
  const clean = qs.map(q => {
    const o: Question = { ...q, passage: q.passage.map((p, i) => take(p, `${q.id}-${i}`) as Part) }
    if (q.choiceImgs) o.choiceImgs = q.choiceImgs.map((p, i) => (take(p, `${q.id}-c${i}`) ?? null))
    if (q.rationaleImg) o.rationaleImg = take(q.rationaleImg, `${q.id}-r`) ?? null
    return o
  })
  return { clean, figs }
}

/** Group figure refs by question id (figures for one question live in one Firestore doc). */
export const figQid = (ref: string) => ref.slice(0, ref.indexOf('-'))

// ---------- Local (IndexedDB) store: used when Firebase isn't configured ----------
class LocalStore implements Store {
  async loadBank() { return (await get<Question[]>('bank')) ?? [] }
  async importBank(qs: Question[]) {
    const { clean, figs } = splitFigures(qs)
    const cur = await this.loadBank()
    const map = new Map(cur.map(q => [q.id, q]))
    clean.forEach(q => map.set(q.id, q))
    await set('bank', [...map.values()])
    for (const [k, v] of Object.entries(figs)) await set('fig:' + k, v)
  }
  async clearBank() {
    await del('bank')
    for (const k of await keys()) if (String(k).startsWith('fig:')) await del(k)
  }
  async getFigure(ref: string) { return get<string>('fig:' + ref) }
  async listAttempts() {
    const ks = (await keys()).filter(k => String(k).startsWith('att:'))
    const all = (await getMany<Attempt | undefined>(ks)).filter((x): x is Attempt => !!x)
    return all.sort((a, b) => b.createdAt - a.createdAt)
  }
  async getAttempt(id: string) { return get<Attempt>('att:' + id) }
  async saveAttempt(a: Attempt) { await set('att:' + a.id, a) }
  async deleteAttempt(id: string) { await del('att:' + id); await del('ann:' + id) }
  async getProgress() { return (await get<Progress>('progress')) ?? {} }
  async saveProgress(p: Progress) { await set('progress', p) }
  async getResetAt() { return (await get<ResetAt>('resetAt')) ?? {} }
  async getNotes() { return (await get<Notes>('notes')) ?? {} }
  async saveNotes(n: Notes) { await set('notes', n) }
  async getCoach(sec: Section) { return get<CoachSave>('coach:' + sec) }
  async saveCoach(sec: Section, c: CoachSave) { await set('coach:' + sec, c) }
  async getTips(sec: Section) { return get<TipSave>('tips:' + sec) }
  async saveTips(sec: Section, t: TipSave) { await set('tips:' + sec, t) }
  async getTipEdits() { return (await get<Record<string, string>>('tipedits')) ?? {} }
  async saveTipEdits(e: Record<string, string>) { await set('tipedits', e) }
  async getTipNotes() { return (await get<Record<string, TipNote>>('tipnotes')) ?? {} }
  async saveTipNotes(n: Record<string, TipNote>) { await set('tipnotes', n) }
  async saveResetAt(r: ResetAt) { await set('resetAt', r) }
  async getWords() { return (await get<MyWord[]>('words')) ?? [] }
  async saveWords(w: MyWord[]) { await set('words', w) }
  async getWordEdits() { return (await get<WordEdits>('wordEdits')) ?? {} }
  async saveWordEdits(e: WordEdits) { await set('wordEdits', e) }
  async getDrill() { return (await get<DrillSave>('drill')) ?? { excluded: [], session: null } }
  async saveDrill(d: DrillSave) { await set('drill', d) }
  async listVocab() {
    const ks = (await keys()).filter(k => String(k).startsWith('vrec:'))
    return (await getMany<VocabSession | undefined>(ks)).filter((x): x is VocabSession => !!x).sort((a, b) => b.createdAt - a.createdAt)
  }
  async getVocab(id: string) { return get<VocabSession>('vrec:' + id) }
  async getAiQuestions() { return (await get<Question[]>('aiq')) ?? [] }
  async saveAiQuestions(qs: Question[]) { const cur = await this.getAiQuestions(); const m = new Map(cur.map(q => [q.id, q])); qs.forEach(q => m.set(q.id, q)); await set('aiq', [...m.values()]) }
  async saveVocab(s: VocabSession) { await set('vrec:' + s.id, s) }
  async deleteVocab(id: string) { await del('vrec:' + id) }
  async getAnnots(aid: string) { return (await get<AnnotItem[]>('ann:' + aid)) ?? [] }
  async saveAnnots(aid: string, items: AnnotItem[]) { await set('ann:' + aid, items) }
}

let storePromise: Promise<Store> | null = null
export function getStore(): Promise<Store> {
  if (!storePromise) {
    storePromise = FIREBASE_ENABLED
      ? import('./firebaseStore').then(m => m.createFirebaseStore())
      : Promise.resolve<Store>(new LocalStore())
  }
  return storePromise!
}
