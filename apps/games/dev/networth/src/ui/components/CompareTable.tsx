import { CHAPTERS } from "../../data/chapters";
import { RIVALS } from "../../data/rivals";
import { EVENT_MAP } from "../../engine/director";
import { formatMoney } from "../../engine/money";
import type { GameState, LogEntry, PlayerState } from "../../engine/state";
import { iconFor } from "../pixel/iconMatch";
import { PixelIcon } from "./PixelIcon";

const PLAYED: LogEntry["kind"][] = ["main", "random", "twist"];

function iconOf(l: LogEntry): string {
  if (!l.ref) return "question";
  const ev = EVENT_MAP.get(l.ref.e);
  const c = ev?.c[l.ref.c];
  return c ? iconFor(c, ev) : "question";
}

function chapterRows(p: PlayerState) {
  let money = p.log[0]?.money ?? 0;
  return CHAPTERS.map((ch) => {
    const logs = p.log.filter((l) => l.chapter === ch.n);
    if (logs.length) money = logs[logs.length - 1].money;
    return { items: logs.filter((l) => PLAYED.includes(l.kind)), money };
  });
}

/** 챕터별로 두 인생을 나란히 — 게임 중엔 숨겨 뒀던 라이벌의 선택을 여기서 처음 비교 */
export function CompareTable({ game }: { game: GameState }) {
  const [a, b] = game.players;
  const ra = chapterRows(a);
  const rb = chapterRows(b);
  const persona = RIVALS.find((r) => r.id === b.persona);
  return (
    <section className="compare">
      <h3>같은 나이, 다른 선택</h3>
      <p className="c-sub">게임 내내 숨겨져 있던 라이벌의 선택을 챕터별로 비교해 보세요. 노란 그림자 = 그 시점 재산이 더 많은 쪽.</p>
      <div className="cmp-row cmp-head">
        <div />
        <div>Player 1{a.name !== "Player 1" ? ` · ${a.name}` : ""}</div>
        <div>
          {persona?.emoji} {b.name}
        </div>
      </div>
      {CHAPTERS.map((ch, i) => (
        <div key={ch.n} className="cmp-row">
          <div className="cmp-ch">
            <b>{ch.age}살</b>
            {ch.title}
          </div>
          {[ra[i], rb[i]].map((row, k) => {
            const other = k === 0 ? rb[i] : ra[i];
            return (
              <div key={k} className={`cmp-cell ${row.money > other.money ? "lead" : ""}`}>
                {row.items.length ? (
                  row.items.map((l, j) => (
                    <div key={j} className={`cmp-item ${l.kind === "twist" ? "twist" : ""}`}>
                      <PixelIcon name={l.kind === "twist" ? "bolt" : iconOf(l)} size={28} />
                      <span>{l.text}</span>
                    </div>
                  ))
                ) : (
                  <div className="cmp-item">조용히 지나간 시기</div>
                )}
                <div className="cmp-money">{formatMoney(row.money)}</div>
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}
