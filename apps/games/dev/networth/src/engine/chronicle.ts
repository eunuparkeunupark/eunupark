import { ORIGINS } from "../data/origins";
import { JOB_MAP } from "./rules";
import { netWorth, type GameState, type LogEntry, type PlayerState } from "./state";
import type { ChronicleOut } from "./ai";
import { EVENT_MAP } from "./director";
import { iconFor } from "../ui/pixel/iconMatch";

function lineIcon(l: LogEntry): string | undefined {
  if (l.kind === "twist") return "bolt";
  if (!l.ref) return undefined;
  const ev = EVENT_MAP.get(l.ref.e);
  const c = ev?.c[l.ref.c];
  return c ? iconFor(c, ev) : undefined;
}

export interface ChronicleLine {
  index: number;
  age: number;
  money: number;
  text: string;
  kind: LogEntry["kind"];
  delta: number;
  /** 그림 키 (선택지 로그만) */
  icon?: string;
}

export interface PlayerChronicle {
  id: string;
  name: string;
  title: string;
  epilogue: string;
  lines: ChronicleLine[];
  final: number;
}

export interface Chronicle {
  headline: string;
  players: PlayerChronicle[];
  source: "ai" | "local";
}

/** 연대기에 보여줄 로그만 추림 (사소한 0원 생활 로그 제외, 최대 40줄) */
export function chronicleEntries(p: PlayerState): ChronicleLine[] {
  const lines = p.log
    .map((l, index) => ({ index, age: l.age, money: l.money, text: l.text, kind: l.kind, delta: l.delta, icon: lineIcon(l) }))
    .filter((l) => l.kind !== "life" || Math.abs(l.delta) > 0 || /파산|은퇴|취업|독립|빚/.test(l.text));
  if (lines.length <= 40) return lines;
  // 영향 큰 순으로 40개 남기고 시간순 정렬
  const keep = new Set(
    [...lines]
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 34)
      .map((l) => l.index),
  );
  lines.forEach((l) => (l.kind === "origin" || l.kind === "end") && keep.add(l.index));
  return lines.filter((l) => keep.has(l.index));
}

export function chroniclePayload(s: GameState) {
  return {
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      origin: ORIGINS.find((o) => o.id === p.originId)?.name,
      job: p.jobId ? JOB_MAP.get(p.jobId)?.name : null,
      finalNetWorth: netWorth(p),
      married: p.married,
      kids: p.kids,
      log: chronicleEntries(p).map((l) => ({ index: l.index, age: l.age, text: l.text, money: Math.round(l.money) })),
    })),
    winnerId: [...s.players].sort((a, b) => netWorth(b) - netWorth(a))[0].id,
  };
}

export function buildChronicle(s: GameState, ai: ChronicleOut | null): Chronicle {
  const players = s.players.map((p) => {
    const lines = chronicleEntries(p);
    const aiP = ai?.players.find((x) => x.id === p.id);
    if (aiP) {
      const map = new Map(aiP.lines.map((l) => [l.index, l.text]));
      for (const l of lines) l.text = (map.get(l.index) || l.text).slice(0, 40);
    }
    return {
      id: p.id,
      name: p.name,
      title: aiP?.title?.slice(0, 24) || localTitle(p),
      epilogue: aiP?.epilogue?.slice(0, 200) || localEpilogue(p),
      lines,
      final: netWorth(p),
    };
  });
  const sorted = [...players].sort((a, b) => b.final - a.final);
  return {
    headline: ai?.headline?.slice(0, 60) || `${sorted[0].name}, ${sorted[0].title}로 인생 역전승`,
    players,
    source: ai ? "ai" : "local",
  };
}

function localTitle(p: PlayerState): string {
  const nw = netWorth(p);
  const origin = ORIGINS.find((o) => o.id === p.originId);
  const rich = origin?.f.includes("rich") || origin?.f.includes("chaebol");
  const poor = origin?.f.includes("poor") || origin?.f.includes("orphan");
  const a = p.assets;
  const top = (Object.entries(a) as [string, number][]).sort((x, y) => y[1] - x[1])[0];
  const kind = top && top[1] > nw * 0.4 ? { stock: "주식", re: "부동산", coin: "코인", biz: "사업" }[top[0]] : null;
  if (nw < 0) return poor ? "끝까지 버틴 흙수저" : "빚과 함께한 인생";
  if (p.flags.includes("bankrupt")) return "파산에서 일어선 오뚝이";
  if (nw > 1e10) return rich ? "대를 이은 재벌" : `${kind ?? "자수성가"} 거부`;
  if (nw > 1e9) return poor ? `흙수저 출신 ${kind ?? ""} 부자`.replace("  ", " ") : `${kind ?? "알뜰"} 부자`;
  if (p.flags.includes("philanthropist")) return "존경받는 기부왕";
  return p.married && p.kids ? "평범하지만 단란한 가장" : "소소한 행복의 달인";
}

function localEpilogue(p: PlayerState): string {
  const job = p.jobId ? JOB_MAP.get(p.jobId)?.name : null;
  const nw = netWorth(p);
  const a = nw > 1e9 ? "통장은 두둑했고" : nw > 0 ? "넉넉하진 않았지만" : "빚은 남았지만";
  const b = p.stats.happy > 65 ? "웃음이 끊이지 않는 인생이었다." : p.stats.happy > 40 ? "나름대로 괜찮은 인생이었다." : "마음 한구석은 늘 허전했다.";
  return `${job ? `${job}로 살아온 ${p.name}.` : `${p.name}의 80년.`} ${a} ${b}`;
}
