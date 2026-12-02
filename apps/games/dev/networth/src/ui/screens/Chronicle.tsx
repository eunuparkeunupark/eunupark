import { useEffect, useRef, useState } from "react";
import type { Chronicle } from "../../engine/chronicle";
import { formatMoney } from "../../engine/money";
import { PixelCharacter } from "../components/PixelCharacter";
import { PixelIcon } from "../components/PixelIcon";
import "./screens.css";

const ROW = 64;

/** 살아온 연대기를 한 줄씩 공개 (PDF p2) */
export function ChronicleScreen({ chronicle, onNext }: { chronicle: Chronicle | null; onNext: () => void }) {
  const [who, setWho] = useState(0);
  const [shown, setShown] = useState(0);
  const markerRef = useRef<HTMLDivElement>(null);
  const pc = chronicle?.players[who];
  const total = pc?.lines.length ?? 0;

  useEffect(() => {
    setShown(0);
  }, [who, chronicle]);

  useEffect(() => {
    if (!pc || shown >= total) return;
    const t = setTimeout(() => setShown((s) => s + 1), shown === 0 ? 400 : 620);
    return () => clearTimeout(t);
  }, [shown, total, pc]);

  useEffect(() => {
    markerRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [shown]);

  if (!chronicle || !pc) {
    return (
      <div className="stage">
        <section className="stage-left">
          <PixelCharacter age={80} size={140} />
        </section>
        <section className="stage-right">
          <div className="question loading">
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
            <div>AI가 두 사람의 인생 연대기를 쓰는 중…</div>
          </div>
        </section>
      </div>
    );
  }

  const cur = pc.lines[Math.max(0, shown - 1)];
  const done = shown >= total;
  const last = who === chronicle.players.length - 1;

  return (
    <div className="stage chronicle">
      <section className="stage-left">
        <div className="player-tag">
          {who === 0 ? "Player 1" : "Player 2 (AI)"} · {pc.name}
        </div>
        <div className="age-big">{cur?.age ?? 0}살</div>
        <div className="char-frame">
          <div className="ground" />
          <PixelCharacter age={cur?.age ?? 0} slot={who} size={150} mood={cur && cur.delta < -1e6 ? "sad" : cur && cur.delta > 1e6 ? "happy" : "normal"} />
        </div>
        <div className="money-label">{done ? pc.title : " "}</div>
        <div className="chron-controls">
          {chronicle.players.map((p, i) => (
            <button key={p.id} className={`px-btn ghost ${i === who ? "sel" : ""}`} onClick={() => setWho(i)}>
              {p.name}
            </button>
          ))}
        </div>
      </section>

      <section className="stage-right timeline-wrap">
        <div className="timeline" style={{ height: total * ROW + 40 }}>
          <div className="tl-bar" />
          <div className="tl-fill" style={{ height: Math.max(0, shown - 0.5) * ROW + 20 }} />
          {pc.lines.map((l, i) => (
            <div key={l.index} className={`tl-row ${i < shown ? "on" : ""}`} style={{ top: i * ROW + 20 }}>
              <div className="tl-money">재산 {formatMoney(l.money)}</div>
              <div className={`tl-text kind-${l.kind}`}>
                {l.icon ? <PixelIcon name={l.icon} size={22} className="tl-icon" /> : null}
                {l.text}
              </div>
            </div>
          ))}
          {shown > 0 && (
            <div ref={markerRef} className="tl-marker" style={{ top: (shown - 1) * ROW + 20 }}>
              {cur.age}
            </div>
          )}
        </div>
        <div className="tl-actions">
          {!done ? (
            <button className="px-btn ghost" onClick={() => setShown(total)}>
              건너뛰기 ⏭
            </button>
          ) : (
            <>
              <div className="epilogue slide-up">{pc.epilogue}</div>
              {last ? (
                <button className="px-btn" onClick={onNext}>
                  최종 결과 보기 ▶
                </button>
              ) : (
                <button className="px-btn" onClick={() => setWho(who + 1)}>
                  다음: {chronicle.players[who + 1].name}의 인생 ▶
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
