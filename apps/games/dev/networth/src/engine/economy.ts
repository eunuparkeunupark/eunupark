import { clamp, gauss, type Rng } from "./rng";
import { JOB_MAP } from "./rules";
import { netWorth, type LogEntry, type PlayerState, type WorldState } from "./state";
import type { Cycle } from "./types";

const RET: Record<"stock" | "re" | "coin", Record<Cycle, number>> = {
  stock: { boom: 0.1, normal: 0.05, bust: -0.14, bubble: 0.15 },
  re: { boom: 0.07, normal: 0.03, bust: -0.06, bubble: 0.11 },
  coin: { boom: 0.3, normal: 0.02, bust: -0.4, bubble: 0.55 },
};
const VOL = { stock: 0.17, re: 0.05, coin: 0.5 };
/** 연 수익률 상한 */
const CAP = { stock: 0.8, re: 0.35, coin: 1.5 };

/** 소득세 근사 (실효세율) */
export function taxRate(salary: number): number {
  if (salary <= 2.5e7) return 0.06;
  if (salary <= 5e7) return 0.12;
  if (salary <= 1e8) return 0.2;
  if (salary <= 3e8) return 0.3;
  return 0.38;
}

export const ADULT_AGE = 20;

/** 1년 경과. 이벤트성 로그가 생기면 반환 */
export function yearTick(p: PlayerState, world: WorldState, rng: Rng): Omit<LogEntry, "chapter">[] {
  const logs: Omit<LogEntry, "chapter">[] = [];
  const before = netWorth(p);
  p.age += 1;
  const sense = (p.stats.sense - 50) / 1000;

  // ── 자산 수익률
  for (const k of ["stock", "re", "coin"] as const) {
    if (p.assets[k] <= 0) continue;
    let r = RET[k][world.cycle] + sense * (k === "re" ? 0.5 : 1.5) + gauss(rng) * VOL[k];
    r = clamp(r, k === "coin" ? -0.8 : -0.45, CAP[k]);
    p.assets[k] *= 1 + r;
  }
  if (p.assets.biz > 0) {
    const fail = 0.06 - (p.stats.grit - 50) / 2000 - sense;
    if (rng() < fail) {
      logs.push(entry(p, "사업이 어려워져 지분 가치가 폭락함", -p.assets.biz * 0.85, "life"));
      p.assets.biz *= 0.15;
    } else {
      const r = 0.05 + sense * 2 + (world.cycle === "bust" ? -0.1 : world.cycle === "boom" ? 0.06 : 0) + gauss(rng) * 0.25;
      p.assets.biz *= 1 + Math.max(-0.5, r);
      // 사업 배당
      p.cash += p.assets.biz * 0.02;
    }
  }

  // ── 현금 이자 / 마이너스 → 부채 전환
  if (p.cash > 0) p.cash *= 1.015;
  else if (p.cash < 0) {
    p.debt += -p.cash;
    p.cash = 0;
  }
  if (p.debt > 0) {
    const interest = p.debt * 0.055;
    p.cash -= interest;
    // 여유 현금이 있으면 일부 자동 상환
    const spare = Math.max(0, p.cash - 3e7);
    const repay = Math.min(spare * 0.3, p.debt);
    p.cash -= repay;
    p.debt -= repay;
  }

  // ── 근로/사업 소득
  const job = p.jobId ? JOB_MAP.get(p.jobId) : undefined;
  if (job && p.age >= 17) {
    if (!p.retired && p.age >= job.retire) {
      p.retired = true;
      p.salary = p.salary * (job.pension ?? 0.3);
      logs.push(entry(p, `${job.name} 은퇴`, 0, "life"));
    } else if (!p.retired) {
      p.jobYears += 1;
      let s = p.salary * (1 + job.growth + (p.stats.grit - 50) / 3000);
      if (job.vol) s *= Math.exp(gauss(rng) * job.vol - (job.vol * job.vol) / 2);
      p.salary = clamp(s, job.base * 0.25, job.cap * p.salaryMult);
      if (rng() < job.risk - (p.stats.rep - 50) / 3000) {
        p.salary *= 0.65;
        logs.push(entry(p, "구조조정/불황으로 소득이 크게 줄어듦", 0, "life"));
      }
    }
    p.cash += p.salary * (1 - taxRate(p.salary));
  }

  // ── 국민연금(65+, 직업 없던 사람 포함 최소 보장)
  if (p.age >= 65 && (!job || !p.retired)) p.cash += 6e6;

  // ── 부수입
  p.cash += p.side;

  // ── 생활비 (성인부터)
  if (p.age >= ADULT_AGE) {
    // 물가상승 반영 (20살 기준 연 2.5%)
    const infl = Math.pow(1.025, p.age - ADULT_AGE);
    let cost = 2.4e7 * p.life * infl;
    if (p.married) {
      cost *= 1.5;
      p.cash += 2.8e7 * Math.min(infl, 2.2); // 배우자 소득(평균) 기여
    }
    if (p.kids > 0 && p.age < 58) cost += p.kids * 1.5e7 * Math.min(1.6, p.life) * infl;
    if (p.age >= 65) cost += (100 - p.stats.health) * 2e5;
    p.cash -= cost;
  }

  // ── 스탯 자연 변화
  if (p.age >= 40) p.stats.health = clamp(p.stats.health - (p.age >= 60 ? 2 : 1), 0, 100);
  if (p.age >= 50) p.stats.hp = clamp(p.stats.hp - 1, 0, 100);

  // 건강 악화 시 병원비
  if (p.stats.health < 25 && rng() < 0.25) {
    const bill = 1.5e7 + rng() * 4e7;
    p.cash -= bill;
    logs.push(entry(p, "건강 악화로 큰 병원비 지출", -bill, "life"));
  }

  // 개인 파산: 순자산이 -5억 밑으로 빠지면 채무 정리 (10년에 한 번)
  const nw = netWorth(p);
  const lastBk = Number(p.flags.find((f) => f.startsWith("bk@"))?.slice(3) ?? -99);
  if (nw < -5e8 && p.age - lastBk >= 10) {
    p.flags = p.flags.filter((f) => !f.startsWith("bk@"));
    p.flags.push(`bk@${p.age}`, "bankrupt");
    const recovered = p.assets.stock + p.assets.re + p.assets.coin + p.assets.biz + Math.max(0, p.cash);
    p.assets = { stock: 0, re: 0, coin: 0, biz: 0 };
    p.cash = 0;
    p.debt = Math.max(0, Math.min(p.debt - recovered, 1e8));
    p.life = Math.min(p.life, 0.8);
    p.stats.rep = clamp(p.stats.rep - 15, 0, 100);
    p.stats.mental = clamp(p.stats.mental - 10, 0, 100);
    logs.push(entry(p, "빚을 감당하지 못해 개인 파산 신청", netWorth(p) - nw, "life"));
  }

  void before;
  return logs;
}

function entry(p: PlayerState, text: string, delta: number, kind: LogEntry["kind"]): Omit<LogEntry, "chapter"> {
  return { age: p.age, text, money: netWorth(p), delta, kind };
}

/** 경기 사이클 전이 */
export function nextCycle(c: Cycle, rng: Rng): Cycle {
  const r = rng();
  switch (c) {
    case "normal":
      return r < 0.55 ? "normal" : r < 0.8 ? "boom" : r < 0.93 ? "bust" : "bubble";
    case "boom":
      return r < 0.35 ? "boom" : r < 0.7 ? "normal" : r < 0.85 ? "bubble" : "bust";
    case "bubble":
      return r < 0.25 ? "bubble" : r < 0.75 ? "bust" : "normal";
    case "bust":
      return r < 0.3 ? "bust" : r < 0.85 ? "normal" : "boom";
  }
}

export const CYCLE_LABEL: Record<Cycle, string> = { boom: "호황", normal: "보통", bust: "불황", bubble: "버블" };
