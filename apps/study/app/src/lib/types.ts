export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type Section = 'RW' | 'MATH'

export type Part =
  | { type: 'p'; html: string }
  | { type: 'img'; ref?: string; src?: string; w: number; h: number }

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
}

export type TestKind = 'full' | 'rw' | 'rwhalf' | 'custom' | 'retry'

export interface ModuleState {
  label: string
  route?: 'hard' | 'easy'
  qids: string[]
  answers: Record<string, string>
  marked: string[]
  eliminated: Record<string, string[]>
  timeSpent: Record<string, number>
  limitSec: number | null
  remainingSec: number | null
  done: boolean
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
  adaptive: boolean
  timeLabel: string
  minutesPerModule: number | null
  extended: boolean
  modules: ModuleState[]
  current: number
  correct?: number
  total?: number
  savedAt?: number
  ended?: boolean
}

export interface QProgress { n: number; last: boolean; wrong: number; at: number }
export type Progress = Record<string, QProgress>
