// 데이터 무결성 검사: npm run validate
import { CHAPTER_EVENTS } from "../src/data/events";
import { JOBS } from "../src/data/jobs";
import { ORIGINS } from "../src/data/origins";
import { RANDOM_EVENTS } from "../src/data/randomEvents";
import { SYNERGIES } from "../src/data/synergies";
import { WORLD_EVENTS } from "../src/data/worldEvents";
import { EVENT_MAP, LINK_MISSING } from "../src/engine/director";
import { TAG_TWISTS } from "../src/data/twists";
import type { Cond, Fx, GameEvent } from "../src/engine/types";

const errors: string[] = [];
const warns: string[] = [];
const jobIds = new Set(JOBS.map((j) => j.id));
const originIds = new Set(ORIGINS.map((o) => o.id));
const setFlags = new Set<string>();
const usedFlags = new Map<string, string>();

const thenTargets = new Set<string>();
const collectFx = (fx: Fx | undefined, where: string) => {
  if (!fx) return;
  for (const t of fx.then ?? []) {
    thenTargets.add(t.id);
    if (!EVENT_MAP.has(t.id)) errors.push(`${where}: 없는 후속 이벤트 "${t.id}"`);
  }
  fx.f?.forEach((f) => setFlags.add(f));
  if (fx.job && !jobIds.has(fx.job)) errors.push(`${where}: 없는 직업 id "${fx.job}"`);
};
const collectCond = (c: Cond | undefined, where: string) => {
  if (!c) return;
  [...(c.f ?? []), ...(c.nf ?? []), ...(c.any ?? [])].forEach((f) => usedFlags.set(f, where));
};

const ids = new Set<string>();
const all: GameEvent[] = [...Object.values(CHAPTER_EVENTS).flat(), ...RANDOM_EVENTS];
let choices = 0;
for (const o of ORIGINS) o.f.forEach((f) => setFlags.add(f));
setFlags.add("rival_heir");
for (const e of all) {
  if (ids.has(e.id)) errors.push(`중복 이벤트 id: ${e.id}`);
  ids.add(e.id);
  collectCond(e.req, e.id);
  if (!e.c.length) errors.push(`${e.id}: 선택지 없음`);
  if (!e.c.some((c) => !c.req)) warns.push(`${e.id}: 조건 없는 선택지가 없음 (모두 막히면 첫 선택지 강제)`);
  for (const c of e.c) {
    choices++;
    collectCond(c.req, e.id);
    collectFx(c.fx, e.id);
    if (c.r) {
      collectFx(c.r.win, e.id);
      collectFx(c.r.lose, e.id);
      if (c.r.p <= 0 || c.r.p > 1) errors.push(`${e.id}/${c.l}: 확률 범위 오류 ${c.r.p}`);
    }
  }
}
for (const w of WORLD_EVENTS) {
  if (ids.has(w.id)) errors.push(`중복 id: ${w.id}`);
  ids.add(w.id);
  w.hit?.forEach((h) => {
    collectCond(h.req, w.id);
    collectFx(h.fx, w.id);
  });
}
for (const s of SYNERGIES) {
  if (ids.has(s.id)) errors.push(`중복 id: ${s.id}`);
  ids.add(s.id);
  collectCond(s.req, s.id);
  collectFx(s.fx, s.id);
}
for (const m of LINK_MISSING) errors.push(`links.ts: 대상 없음 → ${m}`);
const chains = all.filter((e) => e.chain);
for (const id of Object.values(TAG_TWISTS).flat()) thenTargets.add(id);
for (const e of chains) if (!thenTargets.has(e.id)) warns.push(`체인 반전 "${e.id}" 을 예약하는 선택지가 없음`);
console.log(`반전 이벤트 ${all.filter((e) => e.twist).length}개 (체인 ${chains.length}) · 반전 예약 선택지 ${[...all].reduce((n, e) => n + e.c.filter((c) => c.fx?.then || c.r?.win.then || c.r?.lose.then).length, 0)}개`);
for (const [f, where] of usedFlags) {
  if (!setFlags.has(f) && !jobIds.has(f) && !originIds.has(f)) warns.push(`플래그 "${f}" 는 조건에만 쓰이고 어디서도 부여되지 않음 (${where})`);
}

const chapterCounts = Object.entries(CHAPTER_EVENTS).map(([k, v]) => `ch${k}:${v.length}`).join(" ");
console.log(`챕터 이벤트 ${Object.values(CHAPTER_EVENTS).flat().length}개 (${chapterCounts})`);
console.log(`돌발 ${RANDOM_EVENTS.length} · 월드 ${WORLD_EVENTS.length} · 시너지 ${SYNERGIES.length} · 직업 ${JOBS.length} · 출생 ${ORIGINS.length}`);
console.log(`선택지 총 ${choices}개 · 플래그 ${setFlags.size}종`);
warns.forEach((w) => console.log("⚠️ ", w));
errors.forEach((e) => console.log("❌", e));
if (errors.length) process.exit(1);
console.log("✅ 데이터 검증 통과");
