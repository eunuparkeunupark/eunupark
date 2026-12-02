// ─────────────────────────────────────────────────────────────
// 콘텐츠(데이터) 타입 — src/data/** 에서 이 타입으로 작성
// ─────────────────────────────────────────────────────────────

export type StatKey =
  | "int" // 지능
  | "hp" // 체력
  | "charm" // 매력/사교
  | "mental" // 멘탈
  | "luck" // 운
  | "grit" // 근성
  | "sense" // 투자 감각
  | "health" // 건강
  | "happy" // 행복
  | "rep"; // 평판

export const STAT_KEYS: StatKey[] = ["int", "hp", "charm", "mental", "luck", "grit", "sense", "health", "happy", "rep"];

export const STAT_LABEL: Record<StatKey, string> = {
  int: "지능",
  hp: "체력",
  charm: "매력",
  mental: "멘탈",
  luck: "운",
  grit: "근성",
  sense: "투자감",
  health: "건강",
  happy: "행복",
  rep: "평판",
};

export type Stats = Record<StatKey, number>;

export type AssetKey = "stock" | "re" | "coin" | "biz";
export const ASSET_LABEL: Record<AssetKey, string> = { stock: "주식", re: "부동산", coin: "코인", biz: "사업" };

/** 조건 */
export interface Cond {
  /** 모두 보유해야 하는 플래그 */
  f?: string[];
  /** 하나라도 보유하면 안 되는 플래그 */
  nf?: string[];
  /** 하나 이상 보유해야 하는 플래그 */
  any?: string[];
  /** 최소 스탯 */
  min?: Partial<Stats>;
  /** 최대 스탯 */
  max?: Partial<Stats>;
  /** 최소 순자산(원) */
  money?: number;
  /** 최대 순자산(원) */
  moneyMax?: number;
  /** 직업 보유/미보유 */
  job?: boolean;
  married?: boolean;
  kids?: boolean;
}

/** 효과 */
export interface Fx {
  /** 현금 증감(원) */
  m?: number;
  /** 순자산 대비 비율 증감 (0.1 = +10%) */
  mp?: number;
  /** 스탯 증감 */
  s?: Partial<Stats>;
  /** 플래그 추가 */
  f?: string[];
  /** 플래그 제거 */
  rf?: string[];
  /** 직업 지정 (jobs.ts id). null = 실직 */
  job?: string | null;
  /** 연봉 배율 곱 (1.2 = +20%) */
  sal?: number;
  /** 현금의 일정 비율을 자산으로 이동 (0.3 = 현금의 30%) */
  inv?: Partial<Record<AssetKey, number>>;
  /** 자산 가치 배율 (1.5 = 해당 자산 +50%) */
  ax?: Partial<Record<AssetKey, number>>;
  /** 자산 매도 비율 → 현금화 (1 = 전량) */
  sell?: Partial<Record<AssetKey, number>>;
  /** 대출 (원, 현금으로 들어오고 부채로 기록) */
  loan?: number;
  /** 부채 상환 비율 (1 = 전액) */
  repay?: number;
  /** 결혼 */
  marry?: boolean;
  /** 자녀 수 증감 */
  kids?: number;
  /** 연간 생활비 배율 곱 */
  life?: number;
  /** 연간 부수입(원/년) 증감 — 월세, 인세, 부업 등 */
  side?: number;
  /** 나중 챕터에 터질 후속(반전) 이벤트 예약 */
  then?: Then[];
}

export interface Then {
  /** 후속 이벤트 id */
  id: string;
  /** 몇 챕터 뒤 (기본 1~3 랜덤) */
  after?: number;
  /** 예약될 확률 (기본 1) */
  p?: number;
}

export interface RollOutcome extends Fx {
  /** 결과 문장 */
  x?: string;
}

export interface Roll {
  /** 기본 성공 확률 0~1 */
  p: number;
  /** 확률에 영향을 주는 스탯 (50 기준 ±) */
  st?: StatKey;
  win: RollOutcome;
  lose: RollOutcome;
}

export interface Choice {
  /** 라벨 (카드 제목) */
  l: string;
  /** 보조 설명 (비용 등) */
  d?: string;
  /** 노출 조건 */
  req?: Cond;
  /** 항상 적용되는 효과 */
  fx?: Fx;
  /** 확률 분기 */
  r?: Roll;
  /** 결과 문장 (roll 없을 때) */
  x?: string;
  /** 연대기 한 줄 (없으면 라벨 사용) */
  log?: string;
  /** 시너지/AI 성향 판정용 태그 */
  tag?: string[];
  /** 선택지 그림 (icons.ts 키). 없으면 내용으로 자동 매칭 */
  img?: string;
}

export interface GameEvent {
  id: string;
  /** 제목 */
  t: string;
  /** 질문/상황 */
  q: string;
  c: Choice[];
  /** 등장 조건 */
  req?: Cond;
  /** 등장 가중치 (기본 1) */
  w?: number;
  /** 랜덤 이벤트용 나이 범위 */
  age?: [number, number];
  /** 한 게임에서 반복 가능 여부 */
  repeat?: boolean;
  /** 반전 이벤트 (UI 배지·연대기 강조) */
  twist?: boolean;
  /** 후속 예약으로만 등장 (랜덤 풀에서 제외) */
  chain?: boolean;
}

export interface WorldEvent {
  id: string;
  t: string;
  /** 뉴스 헤드라인 */
  news: string;
  /** 발생 가능한 연도 범위 */
  years?: [number, number];
  /** 모든 플레이어 자산 배율 */
  ax?: Partial<Record<AssetKey, number>>;
  /** 모든 플레이어 연봉 배율 */
  sal?: number;
  /** 특정 플래그 보유자 추가 효과 */
  hit?: { req: Cond; fx: Fx; x: string }[];
  /** 경기 사이클 전환 */
  cycle?: Cycle;
  w?: number;
}

export type Cycle = "boom" | "normal" | "bust" | "bubble";

export interface Synergy {
  id: string;
  /** 발동 조건 */
  req: Cond;
  /** 1회성 효과 */
  fx?: Fx;
  /** 태그별 성공 확률 보정 */
  tagBonus?: { tag: string; p: number }[];
  /** 연대기 문장 */
  x: string;
}

export interface Job {
  id: string;
  name: string;
  /** 시작 연봉 (원) */
  base: number;
  /** 연간 상승률 */
  growth: number;
  /** 연봉 상한 (원) */
  cap: number;
  /** 은퇴 나이 */
  retire: number;
  /** 연간 실직/폐업 위험 */
  risk: number;
  /** 연간 연봉 변동성 (사업·프리랜서 등) */
  vol?: number;
  /** 연금 비율 (은퇴 후 마지막 연봉 대비) */
  pension?: number;
  tag?: string[];
}

export interface Origin {
  id: string;
  name: string;
  desc: string;
  /** 시작 재산 (원) */
  money: number;
  s: Partial<Stats>;
  f: string[];
  /** 독립(25살) 시 부모 지원 금액 */
  gift?: number;
  /** 시작 자산 */
  assets?: Partial<Record<AssetKey, number>>;
  w?: number;
}

export interface RivalPersona {
  id: string;
  name: string;
  desc: string;
  /** 태그 선호도 (양수=선호) */
  bias: Record<string, number>;
  /** 위험 선호 -1~1 */
  risk: number;
  emoji: string;
}

export interface Chapter {
  n: number;
  age: number;
  title: string;
  /** 다음 챕터 나이 (마지막은 최종 나이) */
  next: number;
}
