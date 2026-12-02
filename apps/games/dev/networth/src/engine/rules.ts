import { JOBS } from "../data/jobs";
import { SYNERGIES } from "../data/synergies";
import { clamp, type Rng } from "./rng";

/** 후속 예약 확률용 난수 (게임 엔진이 시드 난수로 교체) */
let fxRng: Rng = Math.random;
export function setFxRng(r: Rng) {
  fxRng = r;
}
import { netWorth, type PlayerState } from "./state";
import { STAT_KEYS, type AssetKey, type Choice, type Cond, type Fx, type GameEvent } from "./types";

export const JOB_MAP = new Map(JOBS.map((j) => [j.id, j]));

/** 플래그 판정 — 현재 직업 id, 출생 배경 id도 플래그처럼 취급 */
export function hasFlag(p: PlayerState, f: string) {
  return p.flags.includes(f) || p.jobId === f || p.originId === f;
}

export function checkCond(p: PlayerState, c?: Cond): boolean {
  if (!c) return true;
  if (c.f && !c.f.every((f) => hasFlag(p, f))) return false;
  if (c.nf && c.nf.some((f) => hasFlag(p, f))) return false;
  if (c.any && !c.any.some((f) => hasFlag(p, f))) return false;
  if (c.min) for (const [k, v] of Object.entries(c.min)) if (p.stats[k as keyof typeof p.stats] < (v as number)) return false;
  if (c.max) for (const [k, v] of Object.entries(c.max)) if (p.stats[k as keyof typeof p.stats] > (v as number)) return false;
  const nw = netWorth(p);
  if (c.money !== undefined && nw < c.money) return false;
  if (c.moneyMax !== undefined && nw > c.moneyMax) return false;
  if (c.job !== undefined && !!p.jobId !== c.job) return false;
  if (c.married !== undefined && p.married !== c.married) return false;
  if (c.kids !== undefined && p.kids > 0 !== c.kids) return false;
  return true;
}

/** 효과 적용. mult는 AI 보정 배율(현금 효과에만 적용). 순자산 변화량 반환 */
export function applyFx(p: PlayerState, fx: Fx | undefined, mult = 1): number {
  if (!fx) return 0;
  const before = netWorth(p);
  // mult > 1 이면 이득은 키우고 손실은 줄임 (AI 상호작용 보정)
  const fav = (v: number) => (v > 0 ? v * mult : v / mult);
  if (fx.m) p.cash += fav(fx.m);
  if (fx.mp) {
    if (fx.mp > 0) p.cash += fav(Math.max(0, before) * fx.mp);
    else {
      // 비율 손실은 현금+자산 전체에 비례 적용 (부채 폭증 방지)
      const k = Math.max(0, 1 + fx.mp / mult);
      if (p.cash > 0) p.cash *= k;
      for (const a of Object.keys(p.assets) as AssetKey[]) p.assets[a] *= k;
    }
  }
  if (fx.s) {
    for (const k of STAT_KEYS) {
      const d = fx.s[k];
      if (d) p.stats[k] = clamp(Math.round(p.stats[k] + d), 0, 100);
    }
  }
  if (fx.f) for (const f of fx.f) if (!p.flags.includes(f)) p.flags.push(f);
  if (fx.rf) p.flags = p.flags.filter((f) => !fx.rf!.includes(f));
  if (fx.job !== undefined) setJob(p, fx.job);
  if (fx.sal) {
    p.salaryMult *= fx.sal;
    p.salary *= fx.sal;
  }
  if (fx.sell) {
    for (const [k, r] of Object.entries(fx.sell) as [AssetKey, number][]) {
      const amt = p.assets[k] * clamp(r, 0, 1);
      p.assets[k] -= amt;
      p.cash += amt;
    }
  }
  if (fx.inv) {
    const totalRatio = Object.values(fx.inv).reduce((s, v) => s + (v ?? 0), 0);
    const pool = Math.max(0, p.cash);
    const scale = totalRatio > 1 ? 1 / totalRatio : 1;
    for (const [k, r] of Object.entries(fx.inv) as [AssetKey, number][]) {
      const amt = pool * r * scale;
      p.cash -= amt;
      p.assets[k] += amt;
    }
  }
  if (fx.ax) {
    for (const [k, r] of Object.entries(fx.ax) as [AssetKey, number][]) {
      p.assets[k] *= r;
    }
  }
  if (fx.loan) {
    p.cash += fx.loan;
    p.debt += fx.loan;
  }
  if (fx.repay && p.debt > 0) {
    const amt = Math.min(Math.max(0, p.cash), p.debt * clamp(fx.repay, 0, 1));
    p.cash -= amt;
    p.debt -= amt;
  }
  if (fx.marry !== undefined) p.married = fx.marry;
  if (fx.kids) p.kids = Math.max(0, p.kids + fx.kids);
  if (fx.life) p.life = clamp(p.life * fx.life, 0.4, 3);
  if (fx.side) p.side = Math.max(0, p.side + fx.side);
  if (fx.then) {
    for (const t of fx.then) {
      if (t.p !== undefined && fxRng() >= t.p) continue;
      if (!p.pending.some((x) => x.id === t.id) && !p.seen.includes(t.id)) p.pending.push({ id: t.id, after: t.after });
    }
  }
  return netWorth(p) - before;
}

export function setJob(p: PlayerState, jobId: string | null) {
  if (!jobId) {
    p.jobId = null;
    p.salary = 0;
    p.jobYears = 0;
    return;
  }
  const job = JOB_MAP.get(jobId);
  if (!job) return;
  p.jobId = jobId;
  p.jobYears = 0;
  p.retired = false;
  // 학력/평판에 따라 시작 연봉 소폭 보정
  const statBonus = 1 + (p.stats.int - 50) / 400 + (p.stats.rep - 50) / 500;
  p.salary = job.base * p.salaryMult * clamp(statBonus, 0.8, 1.25);
}

export interface ChoiceView {
  /** 원본 이벤트 내 인덱스 */
  idx: number;
  choice: Choice;
}

export function visibleChoices(p: PlayerState, ev: GameEvent): ChoiceView[] {
  const list = ev.c.map((choice, idx) => ({ idx, choice })).filter((v) => checkCond(p, v.choice.req));
  return list.length ? list : [{ idx: 0, choice: ev.c[0] }];
}

/** 활성 시너지에서 태그 확률 보정 합산 */
export function tagBonus(p: PlayerState, tags: string[] | undefined): number {
  if (!tags?.length) return 0;
  let b = 0;
  for (const s of SYNERGIES) {
    if (!s.tagBonus || !p.synergies.includes(s.id)) continue;
    for (const tb of s.tagBonus) if (tags.includes(tb.tag)) b += tb.p;
  }
  return b;
}

export interface ChoiceMod {
  /** 보이는 선택지 인덱스 */
  index: number;
  probDelta: number;
  mult: number;
  note?: string;
  win?: string;
  lose?: string;
}

export function successChance(p: PlayerState, choice: Choice, mod?: ChoiceMod): number {
  if (!choice.r) return 1;
  const st = choice.r.st ? (p.stats[choice.r.st] - 50) / 220 : 0;
  const luck = (p.stats.luck - 50) / 600;
  return clamp(choice.r.p + st + luck + tagBonus(p, choice.tag) + (mod?.probDelta ?? 0), 0.05, 0.95);
}

export interface Resolution {
  success: boolean | null;
  text: string;
  log: string;
  delta: number;
  note?: string;
}

export function resolveChoice(p: PlayerState, choice: Choice, rng: Rng, mod?: ChoiceMod): Resolution {
  const mult = clamp(mod?.mult ?? 1, 0.5, 1.5);
  let delta = applyFx(p, choice.fx);
  let success: boolean | null = null;
  let text = choice.x ?? "";
  if (choice.r) {
    const chance = successChance(p, choice, mod);
    success = rng() < chance;
    const out = success ? choice.r.win : choice.r.lose;
    delta += applyFx(p, out, mult);
    text = (success ? mod?.win : mod?.lose) || out.x || text;
  }
  if (!text) text = `${choice.l}${choice.d ? ` (${choice.d})` : ""}`;
  const log = choice.log ?? choice.l;
  return { success, text, log, delta, note: mod?.note };
}

/** 시너지 체크 — 새로 발동한 것 반환 */
export function checkSynergies(p: PlayerState): { x: string; delta: number }[] {
  const fired: { x: string; delta: number }[] = [];
  for (const s of SYNERGIES) {
    if (p.synergies.includes(s.id)) continue;
    if (!checkCond(p, s.req)) continue;
    p.synergies.push(s.id);
    const delta = applyFx(p, s.fx);
    fired.push({ x: s.x, delta });
  }
  return fired;
}
