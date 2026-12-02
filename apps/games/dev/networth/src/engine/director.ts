import { CHAPTERS } from "../data/chapters";
import { CHAPTER_EVENTS } from "../data/events";
import { RANDOM_EVENTS } from "../data/randomEvents";
import { RIVALS } from "../data/rivals";
import { WORLD_EVENTS } from "../data/worldEvents";
import { applyLinks } from "../data/links";
import { JOB_MAP, checkCond, successChance, visibleChoices, type ChoiceMod, type ChoiceView } from "./rules";
import { clamp, pickWeighted, shuffle, type Rng } from "./rng";
import { netWorth, type GameState, type PlayerState, type WorldState } from "./state";
import { STAT_LABEL, type Choice, type GameEvent, type WorldEvent } from "./types";

export const EVENT_MAP = new Map<string, GameEvent>();
for (const list of Object.values(CHAPTER_EVENTS)) for (const e of list) EVENT_MAP.set(e.id, e);
for (const e of RANDOM_EVENTS) EVENT_MAP.set(e.id, e);
/** 반전 연결표 적용. 못 찾은 키는 validate 스크립트가 보고 */
export const LINK_MISSING = applyLinks(EVENT_MAP);
export const WORLD_MAP = new Map(WORLD_EVENTS.map((w) => [w.id, w]));

// ─────────────────────────────────────────────────────────────
// 후보 추출
// ─────────────────────────────────────────────────────────────

export function eligibleMain(p: PlayerState, chapterN: number): GameEvent[] {
  return (CHAPTER_EVENTS[chapterN] ?? []).filter((e) => !p.seen.includes(e.id) && checkCond(p, e.req));
}

export function eligibleRandom(p: PlayerState, ageFrom: number, ageTo: number): GameEvent[] {
  return RANDOM_EVENTS.filter((e) => {
    if (e.chain) return false;
    if (!e.repeat && p.seen.includes(e.id)) return false;
    const [a, b] = e.age ?? [0, 120];
    if (b < ageFrom || a > ageTo) return false;
    return checkCond(p, e.req);
  });
}

export function eligibleWorld(w: WorldState, yearFrom: number, yearTo: number): WorldEvent[] {
  return WORLD_EVENTS.filter((e) => {
    if (w.happened.includes(e.id)) return false;
    const [a, b] = e.years ?? [0, 9999];
    return !(b < yearFrom || a > yearTo);
  });
}

// ─────────────────────────────────────────────────────────────
// Director 요청/응답 (서버 AI와 로컬 폴백이 같은 형태 사용)
// ─────────────────────────────────────────────────────────────

export interface CandidateBrief {
  id: string;
  title: string;
  q: string;
  choices: { index: number; label: string; desc?: string; risky: boolean; chance?: number }[];
}

export interface DirectorRequest {
  role: "human" | "ai";
  persona?: { id: string; name: string; desc: string };
  chapter: { n: number; age: number; title: string; nextAge: number };
  world: { year: number; cycle: string; recentNews: string[] };
  player: PlayerSummary;
  main: CandidateBrief[];
  random: CandidateBrief[];
  /** 이번 챕터에 반드시 일어나는 반전(과거 선택의 후속). Director가 고르지 않고 엔진이 끼워 넣는다 */
  twists: CandidateBrief[];
  worldCandidates: { id: string; title: string; news: string }[];
}

export interface PlayerSummary {
  name: string;
  age: number;
  netWorth: number;
  cash: number;
  debt: number;
  assets: Record<string, number>;
  job: string | null;
  salary: number;
  married: boolean;
  kids: number;
  stats: Record<string, number>;
  flags: string[];
  recent: string[];
}

export interface PlannedEvent {
  id: string;
  kind: "main" | "random";
  /** 이전 선택과 맞물리는 보정 (보이는 선택지 인덱스 기준) */
  mods: ChoiceMod[];
  /** AI 플레이어일 때 고른 선택지 */
  pick?: number;
}

export interface DirectorPlan {
  /** 진행 순서대로 — 메인 1~2개 + 돌발 0~1개 */
  events: PlannedEvent[];
  worldId: string | null;
  intro: string;
  /** AI 라이벌 한마디 */
  line?: string;
  source: "ai" | "local";
}

/** 챕터당 메인 이벤트 수 */
export const MAINS_PER_CHAPTER = 2;

export function summarize(p: PlayerState): PlayerSummary {
  const stats: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.stats)) stats[STAT_LABEL[k as keyof typeof STAT_LABEL]] = v;
  return {
    name: p.name,
    age: p.age,
    netWorth: netWorth(p),
    cash: Math.round(p.cash),
    debt: Math.round(p.debt),
    assets: Object.fromEntries(Object.entries(p.assets).map(([k, v]) => [k, Math.round(v)])),
    job: p.jobId ? (JOB_MAP.get(p.jobId)?.name ?? p.jobId) : null,
    salary: Math.round(p.salary),
    married: p.married,
    kids: p.kids,
    stats,
    flags: p.flags,
    recent: p.log.slice(-8).map((l) => `${l.age}살: ${l.text}`),
  };
}

export function brief(p: PlayerState, e: GameEvent): CandidateBrief {
  return {
    id: e.id,
    title: e.t,
    q: e.q,
    choices: visibleChoices(p, e).map((v, i) => ({
      index: i,
      label: v.choice.l,
      desc: v.choice.d,
      risky: !!v.choice.r,
      chance: v.choice.r ? Math.round(successChance(p, v.choice) * 100) : undefined,
    })),
  };
}

const MAIN_CANDIDATES = 10;
const RANDOM_CANDIDATES = 6;

/** 가중치 비복원 추출 (Efraimidis–Spirakis) */
function weightedSample<T extends { w?: number }>(rng: Rng, items: T[], k: number): T[] {
  return items
    .map((it) => ({ it, key: Math.pow(Math.max(1e-6, rng()), 1 / Math.max(0.05, it.w ?? 1)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, k)
    .map((x) => x.it);
}

export function buildRequest(state: GameState, p: PlayerState, rng: Rng): DirectorRequest {
  const ch = CHAPTERS[state.chapterIdx];
  const mainPool = weightedSample(rng, eligibleMain(p, ch.n), MAIN_CANDIDATES);
  const randPool = weightedSample(rng, eligibleRandom(p, ch.age, ch.next), RANDOM_CANDIDATES);
  const yearFrom = state.world.year;
  const yearTo = state.world.birthYear + ch.next;
  const persona = p.persona ? RIVALS.find((r) => r.id === p.persona) : undefined;
  return {
    role: p.controller,
    persona: persona && { id: persona.id, name: persona.name, desc: persona.desc },
    chapter: { n: ch.n, age: ch.age, title: ch.title, nextAge: ch.next },
    world: { year: state.world.year, cycle: state.world.cycle, recentNews: state.world.news.slice(-4).map((n) => `${n.year}: ${n.text}`) },
    player: summarize(p),
    main: mainPool.slice(0, MAIN_CANDIDATES).map((e) => brief(p, e)),
    twists: dueTwists(state, p).map((e) => brief(p, e)),
    random: randPool.slice(0, RANDOM_CANDIDATES).map((e) => brief(p, e)),
    worldCandidates: shuffle(rng, eligibleWorld(state.world, yearFrom, yearTo))
      .slice(0, 6)
      .map((w) => ({ id: w.id, title: w.t, news: w.news })),
  };
}

/** 이번 챕터에 만기된 후속 이벤트 (최대 2개, 조건 불충족이면 버림) */
export function dueTwists(state: GameState, p: PlayerState): GameEvent[] {
  const out: GameEvent[] = [];
  for (const x of p.pending) {
    if (x.due === undefined || x.due > state.chapterIdx) continue;
    const ev = EVENT_MAP.get(x.id);
    if (!ev || p.seen.includes(ev.id)) continue;
    // 나이가 아직 안 맞으면 다음 챕터로 미룸 (예약은 유지)
    if (ev.age && (p.age < ev.age[0] || p.age > ev.age[1])) continue;
    if (!checkCond(p, ev.req)) continue;
    out.push(ev);
    if (out.length >= MAX_TWISTS) break;
  }
  return out;
}

const MAX_TWISTS = 2;
const MAX_EVENTS = 3;

/**
 * 만기된 반전을 계획에 끼워 넣는다 (AI 응답이든 로컬이든 마지막에 항상 호출).
 * 반전은 돌발 슬롯을 먼저 대체하고, 2개면 메인 하나를 대체한다. 메인은 최소 1개 유지.
 */
export function injectTwists(plan: DirectorPlan, req: DirectorRequest, state: GameState, p: PlayerState, rng: Rng): DirectorPlan {
  if (!req.twists.length) return plan;
  const persona = p.persona ? RIVALS.find((r) => r.id === p.persona) : undefined;
  const twists: PlannedEvent[] = req.twists
    .filter((t) => !plan.events.some((e) => e.id === t.id))
    .map((t) => {
      const ev = EVENT_MAP.get(t.id)!;
      const pick = req.role === "ai" ? heuristicPick(p, visibleChoices(p, ev), persona?.bias ?? {}, persona?.risk ?? 0, rng) : undefined;
      return { id: t.id, kind: "random" as const, mods: [], pick };
    });
  let events = plan.events.filter((e) => e.kind === "main");
  while (events.length > 1 && events.length + twists.length > MAX_EVENTS) events = events.slice(0, -1);
  // 메인 사이에 반전을 끼워 흐름을 섞는다
  const merged: PlannedEvent[] = [];
  events.forEach((e, i) => {
    merged.push(e);
    if (i === 0) merged.push(...twists);
  });
  if (!events.length) merged.push(...twists);
  void state;
  return { ...plan, events: merged.slice(0, MAX_EVENTS) };
}

// ─────────────────────────────────────────────────────────────
// 검증 / 클램프 — AI 응답이 무엇이든 게임 규칙 안으로
// ─────────────────────────────────────────────────────────────

export interface RawPlan {
  mainIds?: string[];
  randomId?: string | null;
  worldId?: string | null;
  intro?: string;
  line?: string;
  events?: { id: string; mods?: Partial<ChoiceMod>[]; pick?: number | null }[];
}

export function sanitizePlan(raw: RawPlan | null | undefined, req: DirectorRequest, fallback: DirectorPlan): DirectorPlan {
  if (!raw) return fallback;
  const mainMap = new Map(req.main.map((m) => [m.id, m]));
  const randMap = new Map(req.random.map((m) => [m.id, m]));
  const worldIds = new Set(req.worldCandidates.map((m) => m.id));

  // 메인: 후보 안의 id만, 중복 제거, 부족하면 폴백으로 채움
  const mains: string[] = [];
  for (const id of raw.mainIds ?? []) if (mainMap.has(id) && !mains.includes(id)) mains.push(id);
  for (const e of fallback.events) if (e.kind === "main" && mains.length < MAINS_PER_CHAPTER && !mains.includes(e.id)) mains.push(e.id);
  mains.splice(MAINS_PER_CHAPTER);
  const randomId = raw.randomId && randMap.has(raw.randomId) ? raw.randomId : raw.randomId === null ? null : (fallback.events.find((e) => e.kind === "random")?.id ?? null);

  const rawEv = new Map((raw.events ?? []).map((e) => [e.id, e]));
  const build = (id: string, kind: "main" | "random"): PlannedEvent => {
    const b = (kind === "main" ? mainMap : randMap).get(id)!;
    const n = b.choices.length;
    const r = rawEv.get(id);
    const mods: ChoiceMod[] = (r?.mods ?? [])
      .filter((m) => Number.isInteger(m.index) && m.index! >= 0 && m.index! < n)
      .map((m) => ({
        index: m.index!,
        probDelta: clamp(Number(m.probDelta) || 0, -0.25, 0.25),
        mult: clamp(Number(m.mult) || 1, 0.5, 1.5),
        note: m.note?.slice(0, 80),
        win: m.win?.slice(0, 140),
        lose: m.lose?.slice(0, 140),
      }));
    const fb = fallback.events.find((e) => e.id === id)?.pick;
    const pick = req.role === "ai" ? (r && Number.isInteger(r.pick) && r.pick! >= 0 && r.pick! < n ? r.pick! : (fb ?? 0)) : undefined;
    return { id, kind, mods, pick };
  };
  const events = [...mains.map((id) => build(id, "main")), ...(randomId ? [build(randomId, "random")] : [])];
  // 돌발 이벤트는 두 메인 사이에 끼워 넣어 흐름을 섞는다
  if (events.length === 3) events.splice(1, 0, events.pop()!);

  return {
    events,
    worldId: raw.worldId && worldIds.has(raw.worldId) ? raw.worldId : raw.worldId === null ? null : fallback.worldId,
    intro: (raw.intro ?? "").slice(0, 300) || fallback.intro,
    line: req.role === "ai" ? (raw.line ?? "").slice(0, 100) || fallback.line : undefined,
    source: "ai",
  };
}

// ─────────────────────────────────────────────────────────────
// 로컬 폴백 Director
// ─────────────────────────────────────────────────────────────

const INTRO_TEMPLATES = [
  (p: PlayerSummary, t: string) => `${p.age}살의 ${p.name}. ${t}의 시간이 찾아왔다.`,
  (p: PlayerSummary, t: string) => `어느덧 ${p.age}살. ${t}, 인생의 갈림길이다.`,
  (p: PlayerSummary, t: string) => `${p.name}의 ${p.age}살, ${t}. 선택이 미래의 통장을 바꾼다.`,
];

export function localPlan(req: DirectorRequest, state: GameState, rng: Rng): DirectorPlan {
  const weightOf = (id: string) => EVENT_MAP.get(id)?.w ?? 1;
  const pool = req.main.slice();
  const mains: string[] = [];
  while (mains.length < MAINS_PER_CHAPTER && pool.length) {
    const pick = pickWeighted(rng, pool, (b) => weightOf(b.id))!;
    mains.push(pick.id);
    pool.splice(pool.indexOf(pick), 1);
  }
  const randomId = req.random.length && rng() < 0.6 ? pickWeighted(rng, req.random, (b) => weightOf(b.id))!.id : null;
  const worldPick = req.role === "human" && req.worldCandidates.length && rng() < 0.5 ? pickWeighted(rng, req.worldCandidates, (w) => WORLD_MAP.get(w.id)?.w ?? 1) : undefined;
  const intro = INTRO_TEMPLATES[Math.floor(rng() * INTRO_TEMPLATES.length)](req.player, req.chapter.title);
  const ids: { id: string; kind: "main" | "random" }[] = mains.map((id) => ({ id, kind: "main" as const }));
  if (randomId) ids.splice(1, 0, { id: randomId, kind: "random" });

  const p = state.players.find((x) => x.name === req.player.name);
  const persona = p?.persona ? RIVALS.find((r) => r.id === p.persona) : undefined;
  const events: PlannedEvent[] = ids.map(({ id, kind }) => {
    const ev = EVENT_MAP.get(id)!;
    const pick = req.role === "ai" && p ? heuristicPick(p, visibleChoices(p, ev), persona?.bias ?? {}, persona?.risk ?? 0, rng) : undefined;
    return { id, kind, mods: [], pick };
  });
  return {
    events,
    worldId: worldPick?.id ?? null,
    intro,
    line: req.role === "ai" && persona ? personaLine(persona.id, rng) : undefined,
    source: "local",
  };
}

/** 성격 기반 휴리스틱 선택 */
export function heuristicPick(p: PlayerState, views: ChoiceView[], bias: Record<string, number>, risk: number, rng: Rng): number {
  let best = 0;
  let bestScore = -Infinity;
  const nw = Math.max(1e7, netWorth(p));
  views.forEach((v, i) => {
    const s = scoreChoice(p, v.choice, nw, bias, risk) + (rng() - 0.5) * 1.2;
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return best;
}

function fxMoney(fx: Choice["fx"], nw: number): number {
  if (!fx) return 0;
  return (fx.m ?? 0) + (fx.mp ?? 0) * nw + (fx.side ?? 0) * 8 - (fx.loan ? fx.loan * 0.2 : 0);
}

function scoreChoice(p: PlayerState, c: Choice, nw: number, bias: Record<string, number>, risk: number): number {
  let ev = fxMoney(c.fx, nw);
  if (c.r) {
    const ch = successChance(p, c);
    ev += ch * fxMoney(c.r.win, nw) + (1 - ch) * fxMoney(c.r.lose, nw);
  }
  let score = Math.sign(ev) * Math.log10(1 + Math.abs(ev) / 1e6);
  if (c.r) score += risk * 0.8;
  if (c.fx?.inv) score += (c.fx.inv.coin ?? 0) * 3 * (bias.coin ?? 0) + (c.fx.inv.stock ?? 0) * 2 * (bias.invest ?? 0) + (c.fx.inv.re ?? 0) * 2 * (bias.re ?? 0) + (c.fx.inv.biz ?? 0) * 2 * (bias.biz ?? 0);
  for (const t of c.tag ?? []) score += bias[t] ?? 0;
  const s = c.fx?.s;
  if (s) score += ((s.int ?? 0) * (bias.edu ?? 0.2) + (s.happy ?? 0) * (bias.happy ?? 0.1) + (s.health ?? 0) * 0.1) / 5;
  if (c.fx?.job) {
    const j = JOB_MAP.get(c.fx.job);
    if (j) score += Math.log10(j.base / 3e7) * 2;
  }
  return score;
}

const PERSONA_LINES: Record<string, string[]> = {
  yolo: ["인생 한 방이지!", "풀매수 간다!", "겁먹으면 부자 못 돼.", "레버리지가 답이야."],
  safe: ["천천히, 확실하게.", "적금이 최고야.", "리스크는 사양할게.", "꾸준함이 이긴다."],
  gambler: ["오늘은 왠지 느낌이 좋아.", "확률? 그런 거 몰라.", "올인!", "이번엔 진짜 터진다."],
  scholar: ["공부가 남는 거야.", "스펙이 곧 연봉.", "학벌은 배신 안 해.", "자격증 하나 더."],
  ceo: ["내 사업을 할 거야.", "월급으론 부자 못 돼.", "기회는 만드는 것.", "투자 유치 들어간다."],
  heir: ["집에 돈은 많으니까~", "아빠 카드 있잖아.", "인생은 즐겨야지.", "물려받으면 되지 뭐."],
};

export function personaLine(id: string, rng: Rng): string {
  const lines = PERSONA_LINES[id] ?? ["..."];
  return lines[Math.floor(rng() * lines.length)];
}
