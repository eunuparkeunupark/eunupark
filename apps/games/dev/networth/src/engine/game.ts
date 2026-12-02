import { CHAPTERS } from "../data/chapters";
import { ORIGINS } from "../data/origins";
import { RIVALS } from "../data/rivals";
import { TAG_TWISTS } from "../data/twists";
import { EVENT_MAP, WORLD_MAP } from "./director";
import { nextCycle, yearTick } from "./economy";
import { applyFx, checkCond, checkSynergies, resolveChoice, setFxRng, visibleChoices, type ChoiceMod, type Resolution } from "./rules";
import { pickWeighted, type Rng } from "./rng";
import { netWorth, type ControllerKind, type GameState, type LogEntry, type PlayerState } from "./state";
import type { Origin, Stats } from "./types";

export interface PlayerSetup {
  name: string;
  controller: ControllerKind;
  persona?: string;
  originId?: string;
}

export interface NewGameOptions {
  players: PlayerSetup[];
  seed?: number;
  /** 모든 플레이어 같은 출생 배경 */
  sameOrigin?: boolean;
}

const BASE_STATS: Stats = { int: 50, hp: 50, charm: 50, mental: 50, luck: 50, grit: 50, sense: 40, health: 80, happy: 60, rep: 40 };

export function rollOrigin(rng: Rng): Origin {
  return pickWeighted(rng, ORIGINS, (o) => o.w ?? 1)!;
}

export function createPlayer(setup: PlayerSetup, idx: number, origin: Origin, rng: Rng): PlayerState {
  const stats = { ...BASE_STATS };
  for (const k of Object.keys(stats) as (keyof Stats)[]) {
    stats[k] = Math.round(Math.min(100, Math.max(0, stats[k] + (origin.s[k] ?? 0) + (rng() - 0.5) * 16)));
  }
  const p: PlayerState = {
    id: `p${idx + 1}`,
    name: setup.name,
    controller: setup.controller,
    persona: setup.persona,
    originId: origin.id,
    age: 0,
    cash: origin.money,
    assets: { stock: 0, re: 0, coin: 0, biz: 0, ...origin.assets },
    debt: 0,
    stats,
    flags: [...origin.f],
    jobId: null,
    salary: 0,
    salaryMult: 1,
    jobYears: 0,
    retired: false,
    married: false,
    kids: 0,
    life: 1,
    side: 0,
    seen: [],
    synergies: [],
    log: [],
    gifted: false,
    pending: [],
  };
  if (setup.persona) {
    const persona = RIVALS.find((r) => r.id === setup.persona);
    if (persona?.id === "heir") p.flags.push("rival_heir");
  }
  p.log.push({ chapter: 1, age: 0, text: origin.name, detail: origin.desc, money: netWorth(p), delta: 0, kind: "origin" });
  return p;
}

export function createGame(opts: NewGameOptions, rng: Rng): GameState {
  const birthYear = 1994 + Math.floor(rng() * 12);
  const shared = opts.sameOrigin ? rollOrigin(rng) : undefined;
  const players = opts.players.map((s, i) => {
    const origin = (s.originId && ORIGINS.find((o) => o.id === s.originId)) || shared || rollOrigin(rng);
    return createPlayer(s, i, origin, rng);
  });
  return {
    seed: opts.seed ?? 0,
    chapterIdx: 0,
    players,
    world: { birthYear, year: birthYear, cycle: "normal", happened: [], news: [] },
    finished: false,
  };
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}

export function currentChapter(s: GameState) {
  return CHAPTERS[Math.min(s.chapterIdx, CHAPTERS.length - 1)];
}

function pushLog(p: PlayerState, s: GameState, e: Omit<LogEntry, "chapter" | "money" | "age"> & { age?: number }) {
  p.log.push({ chapter: currentChapter(s).n, age: e.age ?? p.age, money: netWorth(p), ...e });
}

export interface WorldResult {
  title: string;
  news: string;
  perPlayer: { playerId: string; delta: number; hits: string[] }[];
}

export function applyWorldEvent(s: GameState, worldId: string): WorldResult | null {
  const w = WORLD_MAP.get(worldId);
  if (!w || s.world.happened.includes(w.id)) return null;
  s.world.happened.push(w.id);
  s.world.news.push({ year: s.world.year, id: w.id, text: w.news });
  if (w.cycle) s.world.cycle = w.cycle;
  const perPlayer = s.players.map((p) => {
    let delta = 0;
    const hits: string[] = [];
    if (w.ax) delta += applyFx(p, { ax: w.ax });
    if (w.sal && p.jobId && !p.retired) applyFx(p, { sal: w.sal });
    for (const h of w.hit ?? []) {
      if (checkCond(p, h.req)) {
        delta += applyFx(p, h.fx);
        hits.push(h.x);
      }
    }
    if (Math.abs(delta) >= 1e5 || hits.length) {
      pushLog(p, s, { text: hits[0] ?? w.t, detail: w.news, delta, kind: "world" });
    }
    return { playerId: p.id, delta, hits };
  });
  return { title: w.t, news: w.news, perPlayer };
}

export interface PlayResult extends Resolution {
  synergies: { x: string; delta: number }[];
  choiceLabel: string;
}

/** 이벤트 선택 실행. visibleIndex = 화면에 보인 선택지 순서 */
export function playEvent(
  s: GameState,
  playerIdx: number,
  eventId: string,
  visibleIndex: number,
  rng: Rng,
  kind: "main" | "random",
  mod?: ChoiceMod,
): PlayResult | null {
  const p = s.players[playerIdx];
  const ev = EVENT_MAP.get(eventId);
  if (!ev) return null;
  const views = visibleChoices(p, ev);
  const view = views[Math.min(Math.max(0, visibleIndex), views.length - 1)];
  if (!p.seen.includes(ev.id)) p.seen.push(ev.id);
  p.pending = p.pending.filter((x) => x.id !== ev.id);
  setFxRng(rng);
  const res = resolveChoice(p, view.choice, rng, mod);
  scheduleTagTwist(p, view.choice.tag, rng);
  settlePending(s, p, rng);
  pushLog(p, s, {
    text: res.success === false && view.choice.r?.lose.x ? `${res.log} → 실패` : res.log,
    detail: res.text,
    delta: res.delta,
    kind: ev.twist ? "twist" : kind,
    ref: { e: ev.id, c: view.idx },
  });
  const syn = checkSynergies(p);
  for (const x of syn) pushLog(p, s, { text: x.x, delta: x.delta, kind: "synergy" });
  return { ...res, synergies: syn, choiceLabel: view.choice.l };
}

/** 성향 태그가 있는 선택은 일정 확률로 "예전 선택이 돌아오는" 범용 반전을 예약 */
const TAG_TWIST_CHANCE = 0.22;
function scheduleTagTwist(p: PlayerState, tags: string[] | undefined, rng: Rng) {
  if (!tags?.length || rng() >= TAG_TWIST_CHANCE) return;
  const tag = tags[Math.floor(rng() * tags.length)];
  const pool = (TAG_TWISTS[tag] ?? []).filter((id) => !p.seen.includes(id) && !p.pending.some((x) => x.id === id));
  if (!pool.length) return;
  p.pending.push({ id: pool[Math.floor(rng() * pool.length)], after: 2 + Math.floor(rng() * 3) });
}

/** 새로 예약된 후속 이벤트에 등장 챕터를 정함 (마지막 챕터를 넘기면 마지막 챕터로) */
export function settlePending(s: GameState, p: PlayerState, rng: Rng) {
  const last = CHAPTERS.length - 1;
  for (const x of p.pending) {
    if (x.due !== undefined) continue;
    const after = x.after ?? 1 + Math.floor(rng() * 3);
    x.due = Math.min(last, s.chapterIdx + Math.max(1, after));
  }
}

export interface AdvanceResult {
  perPlayer: { playerId: string; before: number; after: number; events: string[] }[];
  yearsPassed: number;
}

/** 다음 챕터 나이까지 시간 경과 */
export function advanceChapter(s: GameState, rng: Rng): AdvanceResult {
  const ch = currentChapter(s);
  const years = ch.next - ch.age;
  const before = s.players.map((p) => netWorth(p));
  const events: string[][] = s.players.map(() => []);
  for (let y = 0; y < years; y++) {
    s.world.year += 1;
    if (rng() < 0.4) s.world.cycle = nextCycle(s.world.cycle, rng);
    s.players.forEach((p, i) => {
      const logs = yearTick(p, s.world, rng);
      for (const l of logs) {
        p.log.push({ ...l, chapter: ch.n });
        events[i].push(l.text);
      }
      // 안전장치: 27살이 넘도록 직업이 없으면 생계형 취업
      if (!p.jobId && !p.retired && p.age >= 27 && p.age < 60) {
        const fallback = p.flags.includes("no_univ") || p.stats.int < 45 ? "delivery" : "office_sme";
        applyFx(p, { job: fallback });
        const name = fallback === "delivery" ? "배달 라이더" : "중소기업 사무직";
        pushLog(p, s, { text: `생계를 위해 ${name}로 취업`, delta: 0, kind: "life" });
        events[i].push(`${name}로 취업`);
      }
      // 25살 독립 지원
      if (!p.gifted && p.age >= 25) {
        p.gifted = true;
        const origin = ORIGINS.find((o) => o.id === p.originId);
        if (origin?.gift) {
          const d = applyFx(p, { m: origin.gift });
          pushLog(p, s, { text: origin.gift > 0 ? "부모님께 독립 자금을 받음" : "부모님 빚을 떠안음", delta: d, kind: "life" });
          events[i].push(origin.gift > 0 ? "독립 자금 지원" : "부모님 빚 상속");
        }
      }
      setFxRng(rng);
      for (const x of checkSynergies(p)) {
        pushLog(p, s, { text: x.x, delta: x.delta, kind: "synergy" });
        events[i].push(x.x);
      }
    });
  }
  for (const p of s.players) settlePending(s, p, rng);
  s.chapterIdx += 1;
  if (s.chapterIdx >= CHAPTERS.length) {
    s.finished = true;
    for (const p of s.players) pushLog(p, s, { text: `${p.age}살, 인생의 마지막 장`, delta: 0, kind: "end" });
  }
  return {
    perPlayer: s.players.map((p, i) => ({ playerId: p.id, before: before[i], after: netWorth(p), events: events[i] })),
    yearsPassed: years,
  };
}

export function ranking(s: GameState): PlayerState[] {
  return [...s.players].sort((a, b) => netWorth(b) - netWorth(a));
}
