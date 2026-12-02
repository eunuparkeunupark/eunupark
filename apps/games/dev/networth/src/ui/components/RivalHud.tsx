import { RIVALS } from "../../data/rivals";
import { MoneyCounter } from "./MoneyCounter";
import { PixelCharacter } from "./PixelCharacter";
import { netWorth, type PlayerState } from "../../engine/state";

export function RivalHud({ rival, slot }: { rival: PlayerState; slot: number }) {
  const persona = RIVALS.find((r) => r.id === rival.persona);
  const last = [...rival.log].reverse().find((l) => l.kind === "main" || l.kind === "random");
  return (
    <div className="rival-hud" title={persona?.desc}>
      <div style={{ background: "#eee", border: "1px solid #999", padding: 2 }}>
        <PixelCharacter age={rival.age} slot={slot} size={26} bob={false} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div>
          <span className="r-name">
            {persona?.emoji} {rival.name}
          </span>{" "}
          · {rival.age}살 · <MoneyCounter value={netWorth(rival)} />
        </div>
        <div className="r-last">{last ? `최근: ${last.text}` : persona?.desc}</div>
      </div>
    </div>
  );
}
