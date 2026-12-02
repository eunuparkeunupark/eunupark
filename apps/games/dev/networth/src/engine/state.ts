import type { AssetKey, Cycle, Stats } from "./types";

export type ControllerKind = "human" | "ai";

export interface LogEntry {
  chapter: number;
  age: number;
  /** 연대기용 짧은 문장 ("영어 유치원을 감") */
  text: string;
  /** 상세 결과 문장 */
  detail?: string;
  /** 이 이벤트 직후 순자산 */
  money: number;
  /** 순자산 변화량 */
  delta: number;
  kind: "origin" | "main" | "random" | "twist" | "world" | "synergy" | "life" | "end";
  /** 이벤트/선택지 참조 (그림·비교표용) */
  ref?: { e: string; c: number };
}

export interface PlayerState {
  id: string;
  name: string;
  controller: ControllerKind;
  /** AI 라이벌 성격 id */
  persona?: string;
  originId: string;
  age: number;
  cash: number;
  assets: Record<AssetKey, number>;
  debt: number;
  stats: Stats;
  flags: string[];
  jobId: string | null;
  /** 현재 연봉 (원, 세전) */
  salary: number;
  salaryMult: number;
  jobYears: number;
  retired: boolean;
  married: boolean;
  kids: number;
  /** 연간 생활비 배율 */
  life: number;
  /** 연간 부수입 */
  side: number;
  /** 사용한 이벤트 id */
  seen: string[];
  /** 발동한 시너지 id */
  synergies: string[];
  log: LogEntry[];
  /** 독립 지원금 받았는지 */
  gifted: boolean;
  /** 예약된 후속(반전) 이벤트. due = 등장할 챕터 인덱스 (미정이면 after만) */
  pending: { id: string; due?: number; after?: number }[];
}

export interface WorldState {
  birthYear: number;
  year: number;
  cycle: Cycle;
  /** 발생한 월드 이벤트 id */
  happened: string[];
  /** 뉴스 기록 */
  news: { year: number; id: string; text: string }[];
}

export interface GameState {
  seed: number;
  chapterIdx: number;
  players: PlayerState[];
  world: WorldState;
  finished: boolean;
}

export function netWorth(p: PlayerState): number {
  const a = p.assets;
  return Math.round(p.cash + a.stock + a.re + a.coin + a.biz - p.debt);
}
