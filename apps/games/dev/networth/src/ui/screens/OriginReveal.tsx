import { useEffect, useState } from "react";
import { ORIGINS } from "../../data/origins";
import { formatMoney } from "../../engine/money";
import { netWorth, type GameState } from "../../engine/state";
import { STAT_KEYS, STAT_LABEL } from "../../engine/types";
import { PixelCharacter } from "../components/PixelCharacter";
import "./screens.css";

/** 출생 배경 룰렛 공개 */
export function OriginReveal({ game, onNext }: { game: GameState; onNext: () => void }) {
  const [spin, setSpin] = useState(0);
  const [done, setDone] = useState(false);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      n++;
      setSpin(n);
      if (n > 18) {
        clearInterval(id);
        setDone(true);
      }
    }, 90 + n * 4);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="origin-screen">
      <h2 className="slide-up">어떤 집에서 태어났을까?</h2>
      <p className="muted">{game.world.birthYear}년생 · 경기 상황: 보통</p>
      <div className="origin-row">
        {game.players.map((p, i) => {
          const origin = ORIGINS.find((o) => o.id === p.originId)!;
          const shown = done ? origin : ORIGINS[(spin * (i + 3) + i * 7) % ORIGINS.length];
          // 라이벌의 출생은 결과 화면에서 공개
          if (i > 0)
            return (
              <div key={p.id} className="origin-card px-card hidden-rival">
                <div className="o-player">AI 라이벌 · {p.name}</div>
                <div className="o-char mystery">?</div>
                <div className="o-name">어딘가에서 태어났다</div>
                <div className="o-desc">라이벌의 인생은 마지막에 한꺼번에 공개됩니다.</div>
              </div>
            );
          return (
            <div key={p.id} className={`origin-card px-card ${done ? "pop-in" : ""}`}>
              <div className="o-player">{i === 0 ? `Player 1 · ${p.name}` : `AI · ${p.name}`}</div>
              <div className="o-char">
                <PixelCharacter age={0} slot={i} size={70} mood={done ? "happy" : "normal"} />
              </div>
              <div className="o-name">{shown.name}</div>
              {done && (
                <>
                  <div className="o-desc">{origin.desc}</div>
                  <div className="o-money">
                    시작 재산 <b>{formatMoney(netWorth(p))}</b>
                  </div>
                  <div className="o-stats">
                    {STAT_KEYS.map((k) => (
                      <div key={k} className="stat">
                        <span>{STAT_LABEL[k]}</span>
                        <i style={{ width: `${p.stats[k]}%` }} />
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <button className="px-btn" disabled={!done} onClick={onNext} style={{ fontSize: 20 }}>
        ▶ 챕터 1 시작
      </button>
    </div>
  );
}
