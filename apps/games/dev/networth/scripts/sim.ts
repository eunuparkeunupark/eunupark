// 헤드리스 밸런스 시뮬레이터: npm run sim [판수]
import { ORIGINS } from "../src/data/origins";
import { RIVALS } from "../src/data/rivals";
import { buildRequest, EVENT_MAP, injectTwists, localPlan } from "../src/engine/director";
import { advanceChapter, applyWorldEvent, createGame, playEvent } from "../src/engine/game";
import { formatMoney } from "../src/engine/money";
import { makeRng } from "../src/engine/rng";
import { netWorth } from "../src/engine/state";

const N = Number(process.argv[2] ?? 1000);
const finals: { origin: string; persona: string; nw: number }[] = [];
const seenCount = new Map<string, number>();
let nanCount = 0;
let twistCount = 0;
let minNw = Infinity;

for (let g = 0; g < N; g++) {
  const rng = makeRng(1000 + g);
  const personas = [RIVALS[g % RIVALS.length], RIVALS[(g + 3) % RIVALS.length]];
  const state = createGame({ players: personas.map((r) => ({ name: r.name, controller: "ai" as const, persona: r.id })), seed: g }, rng);
  while (!state.finished) {
    let worldDone = false;
    state.players.forEach((p, i) => {
      const req = buildRequest(state, p, rng);
      const plan = injectTwists(localPlan({ ...req, role: "ai" }, state, rng), { ...req, role: "ai" }, state, p, rng);
      if (!worldDone) {
        worldDone = true;
        const wp = localPlan({ ...req, role: "human" }, state, rng);
        if (wp.worldId) applyWorldEvent(state, wp.worldId);
      }
      for (const e of plan.events) {
        playEvent(state, i, e.id, e.pick ?? 0, rng, e.kind, e.mods[0]);
        seenCount.set(e.id, (seenCount.get(e.id) ?? 0) + 1);
        if (EVENT_MAP.get(e.id)?.twist) twistCount++;
      }
    });
    advanceChapter(state, rng);
  }
  for (const p of state.players) {
    const nw = netWorth(p);
    if (!Number.isFinite(nw)) nanCount++;
    minNw = Math.min(minNw, nw);
    finals.push({ origin: p.originId, persona: p.persona ?? "", nw });
  }
}

const q = (arr: number[], r: number) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) * r)];
};
const all = finals.map((f) => f.nw);
console.log(`\n== ${N}판 (${finals.length}명) 최종 순자산 ==`);
console.log(`하위10% ${formatMoney(q(all, 0.1))} | 중앙값 ${formatMoney(q(all, 0.5))} | 상위10% ${formatMoney(q(all, 0.9))} | 최저 ${formatMoney(minNw)}`);
console.log(`NaN/Infinity: ${nanCount}`);
console.log(`반전 등장: 한 명당 평균 ${(twistCount / finals.length).toFixed(1)}회`);
console.log(`\n== 출생 배경별 중앙값 ==`);
for (const o of ORIGINS) {
  const xs = finals.filter((f) => f.origin === o.id).map((f) => f.nw);
  if (xs.length) console.log(`${o.name.padEnd(22)} n=${String(xs.length).padStart(4)}  중앙 ${formatMoney(q(xs, 0.5)).padStart(14)}  상위10% ${formatMoney(q(xs, 0.9))}`);
}
console.log(`\n== 성격별 중앙값 ==`);
for (const r of RIVALS) {
  const xs = finals.filter((f) => f.persona === r.id).map((f) => f.nw);
  console.log(`${r.name.padEnd(10)} 중앙 ${formatMoney(q(xs, 0.5)).padStart(14)}  하위10% ${formatMoney(q(xs, 0.1))}  상위10% ${formatMoney(q(xs, 0.9))}`);
}
const never = [...EVENT_MAP.keys()].filter((id) => !seenCount.has(id));
console.log(`\n이벤트 등장: ${seenCount.size}/${EVENT_MAP.size} · 한 번도 안 나온 이벤트 ${never.length}개`);
if (never.length) console.log(never.join(", "));
