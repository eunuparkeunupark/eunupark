// 선택지 그림 매칭 커버리지: npx tsx scripts/icon-coverage.ts
import { EVENT_MAP } from "../src/engine/director";
import { ICON_KEYS } from "../src/ui/pixel/icons";
import { iconFor } from "../src/ui/pixel/iconMatch";

const count = new Map<string, number>();
const fallback: string[] = [];
let total = 0;
for (const ev of EVENT_MAP.values())
  for (const c of ev.c) {
    total++;
    const k = iconFor(c, ev);
    if (!ICON_KEYS.includes(k)) console.log("❌ 없는 아이콘:", k, ev.id, c.l);
    count.set(k, (count.get(k) ?? 0) + 1);
    if (k === "question") fallback.push(`${ev.id} / ${c.l}`);
  }
console.log(`선택지 ${total}개 · 아이콘 ${ICON_KEYS.length}종 중 ${count.size}종 사용 · 기본(물음표) ${fallback.length}개 (${((fallback.length / total) * 100).toFixed(1)}%)`);
console.log([...count].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}:${n}`).join(" "));
console.log("안 쓰인 아이콘:", ICON_KEYS.filter((k) => !count.has(k)).join(", "));
if (fallback.length) console.log("물음표:", fallback.slice(0, 60).join(" | "));
