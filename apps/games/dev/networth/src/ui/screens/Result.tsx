import { toPng } from "html-to-image";
import { useRef, useState } from "react";
import { RIVALS } from "../../data/rivals";
import type { Chronicle } from "../../engine/chronicle";
import { formatMoney } from "../../engine/money";
import type { GameState } from "../../engine/state";
import { CompareTable } from "../components/CompareTable";
import { MoneyCounter } from "../components/MoneyCounter";
import { PixelCharacter } from "../components/PixelCharacter";
import "./screens.css";

/** 최종 승패 화면 (PDF p3) — 재산이 많은 사람이 왼쪽(승자) */
export function ResultScreen({ game, chronicle, onRestart }: { game: GameState; chronicle: Chronicle; onRestart: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [toast, setToast] = useState("");
  const ranked = [...chronicle.players].sort((a, b) => b.final - a.final);
  const tie = ranked.length > 1 && ranked[0].final === ranked[1].final;

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const save = async () => {
    if (!ref.current) return;
    const opts = { pixelRatio: 2, filter: (n: HTMLElement) => !n.classList?.contains("no-capture") };
    let url: string;
    try {
      url = await toPng(ref.current, opts);
    } catch {
      url = await toPng(ref.current, { ...opts, skipFonts: true });
    }
    const a = document.createElement("a");
    a.href = url;
    a.download = `life-fortune-${Date.now()}.png`;
    a.click();
    flash("이미지를 저장했어요");
  };

  const share = async () => {
    const text = [
      `🏆 LIFE FORTUNE — ${chronicle.headline}`,
      ...ranked.map((p, i) => `${i === 0 ? "🥇" : "🥈"} ${p.name} · ${p.title} · ${formatMoney(p.final)}`),
    ].join("\n");
    try {
      if (navigator.share) await navigator.share({ title: "LIFE FORTUNE", text });
      else {
        await navigator.clipboard.writeText(text);
        flash("결과를 클립보드에 복사했어요");
      }
    } catch {
      /* 사용자가 공유 취소 */
    }
  };

  return (
    <div className="result-screen" ref={ref}>
      <div className="result-headline">{chronicle.headline}</div>
      <div className="result-actions no-capture">
        <button className="px-btn pill" onClick={save}>
          저장
        </button>
        <button className="px-btn pill" onClick={share}>
          공유
        </button>
        <button className="px-btn pill ghost" onClick={onRestart}>
          ↻ 다시
        </button>
      </div>
      {ranked.map((p, i) => {
        const idx = game.players.findIndex((x) => x.id === p.id);
        const pl = game.players[idx];
        const persona = RIVALS.find((r) => r.id === pl.persona);
        const win = i === 0 && !tie;
        return (
          <section key={p.id} className={`result-half ${win ? "win" : "lose"}`}>
            <div className="rh-player">
              {idx === 0 ? "Player 1" : "Player 2"} · {p.name} {persona ? persona.emoji : ""}
            </div>
            <div className="rh-badge">{win ? "🏆 WINNER" : tie ? "DRAW" : "LOSE"}</div>
            <div className="char-frame rh-frame">
              <div className="ground" />
              <PixelCharacter age={80} slot={idx} size={150} mood={win || tie ? "happy" : "sad"} />
            </div>
            <div className="rh-title">「{p.title}」</div>
            <div className="rh-label">재산</div>
            <div className="rh-money">
              <MoneyCounter value={p.final} duration={1600} />
            </div>
            <div className="rh-epi">{p.epilogue}</div>
          </section>
        );
      })}
      <CompareTable game={game} />
      {toast && <div className="toast pop-in no-capture">{toast}</div>}
    </div>
  );
}
