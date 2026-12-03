export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type Section = 'RW' | 'MATH'

export type Part =
  | { type: 'p'; html: string; quote?: boolean }
  | { type: 'img'; ref?: string; src?: string; w: number; h: number }
  /** AI-made questions: a table (or other block) written as HTML */
  | { type: 'html'; html: string }

export interface Question {
  id: string
  section: Section
  domain: string
  skill: string
  difficulty: Difficulty
  passage: Part[]
  prompt: string
  choices: string[]
  answer: string
  rationale: string[]
  type: 'mcq' | 'spr'
  source?: string
  /** Math: accepted student-produced responses, e.g. ['.1764', '3/17'] */
  accept?: string[]
  /** Math: one image per choice (equations are drawn, not text) and the rationale as an image */
  choiceImgs?: (Part | null)[]
  rationaleImg?: Part | null
  /** Made by AI (Sonnet) as a look-alike of question `from` */
  ai?: { from: string; at: number }
}

export type TestKind = 'full' | 'rw' | 'rwhalf' | 'math' | 'mathhalf' | 'custom' | 'retry'

export interface ModuleState {
  label: string
  section?: Section
  route?: 'hard' | 'easy'
  qids: string[]
  answers: Record<string, string>
  marked: string[]
  eliminated: Record<string, string[]>
  timeSpent: Record<string, number>
  limitSec: number | null
  remainingSec: number | null
  done: boolean
  /** Answers changed with Modify in the review: question → the answer first submitted */
  modified?: Record<string, string>
  /** Time limit before switching to Tutor (restored when switching back) */
  limitBackup?: number | null
  /** Tutor mode: questions whose answer has been revealed */
  checked?: string[]
}

export interface AiScore {
  at: number
  sig: string            // answers it was judged on (re-judged when an answer is modified)
  total: number
  max: number
  sections: { section: Section; score: number; low: number; high: number; why: string }[]
  summary: string
  gains: { id: string; why: string }[]
}

export interface Attempt {
  id: string
  no: number
  kind: TestKind
  title: string
  createdAt: number
  finishedAt?: number
  status: 'active' | 'done'
  pausable: boolean
  /** How many times STOP was used (only once per test) */
  stopsUsed?: number
  /** SAT score judged by Sonnet (full-length tests) */
  aiScore?: AiScore
  adaptive: boolean
  /** Section of each module in order, e.g. ['RW','RW','MATH','MATH'] (modules are built one at a time) */
  plan?: Section[]
  /** Time limit per module in seconds, by section (null = unlimited) */
  limitBySection?: { RW: number | null; MATH: number | null }
  timeLabel: string
  minutesPerModule: number | null
  extended: boolean
  modules: ModuleState[]
  current: number
  correct?: number
  total?: number
  savedAt?: number
  ended?: boolean
  /** Notes for the whole record (오답노트 in the Analytics tab), 5 columns */
  reviewNotes?: string[]
  /** 'tutor' shows the answer right after you pick (no time limit) */
  mode?: 'test' | 'tutor'
  /** Questions are AI look-alikes (later modules are made the same way) */
  ai?: boolean
  /** test difficulty (easy / normal / hard); missing = normal */
  level?: 'easy' | 'normal' | 'hard'
}

export interface MyWord {
  w: string          // word or short phrase as selected
  m?: string         // meaning (Korean) — user-entered or from the SAT vocab list
  s?: string         // synonyms
  def?: string       // English definition (dictionary lookup)
  ctx?: string       // sentence it was found in
  qid?: string       // question it came from
  sec?: Section      // section of that question: goes to the R&W or the Math word deck
  t?: 1 | 2 | 3      // importance set by AI 단어 정리: 1 상 (SAT 빈출), 2 중, 3 하
  at: number
}
/** Your changes to built-in word-list entries, keyed `${deck}-${n}`. */
export interface WordEdit { w?: string; m?: string; del?: boolean; /** importance from AI 단어 정리 (1 상, 2 중, 3 하) */ t?: 1 | 2 | 3 }
export type WordEdits = Record<string, WordEdit>
export interface DrillSave { excluded: string[]; session: unknown | null }

/** When solved-question status was last reset, per section (attempts finished before that don't count). */
export type ResetAt = { RW?: number; MATH?: number; WORDS?: number }

/** Your own notes on a question (오답노트): WHY / T / R boxes. */
export interface QNote { why?: string; t?: string; r?: string; /** T & R merged (replaces t and r) */ tr?: string; /** AI feedback text */ ai?: string; /** true: why/t/r are saved as HTML (with highlights) */ h?: boolean; at: number }
export type Notes = Record<string, QNote>

export interface QProgress { n: number; last: boolean; wrong: number; at: number }
export type Progress = Record<string, QProgress>
