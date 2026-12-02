import { useState } from "react";
import { RIVALS } from "../../data/rivals";
import { hasPass, type AiStatus } from "../../engine/ai";
import { PixelCharacter } from "../components/PixelCharacter";
import "./screens.css";

export interface StartOptions {
  name: string;
  rivalId: string;
  sameOrigin: boolean;
}

export function Title({ ai, onStart, onPass }: { ai: AiStatus | null; onStart: (o: StartOptions) => void; onPass: (p: string) => void }) {
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [rivalId, setRivalId] = useState(RIVALS[0].id);
  const [sameOrigin, setSameOrigin] = useState(false);
  return (
    <div className="title-screen">
      <div className="title-hero">
        <div className="title-chars">
          {[0, 5, 17, 35, 72].map((age, i) => (
            <PixelCharacter key={age} age={age} slot={0} size={44 + i * 6} mood={i === 4 ? "happy" : "normal"} />
          ))}
        </div>
        <h1>
          LIFE FORTUNE
          <small>인생 재산 게임</small>
        </h1>
        <p className="title-sub">태어나서 80살까지, 15번의 챕터. 마지막에 재산이 더 많은 사람이 이긴다.</p>
        <span className={`ai-chip ${ai?.ai && ai.passOk ? "on" : ""}`}>
          <i />
          {ai === null
            ? "AI 연결 확인 중…"
            : ai.ai && ai.passOk
              ? `AI Director ON · ${ai.model}`
              : !ai.ai
                ? "AI OFF · 로컬 Director로 진행"
                : hasPass()
                  ? "비밀번호가 틀렸어요 · 로컬 Director로 진행"
                  : "AI OFF · 비밀번호를 넣으면 AI가 켜져요"}
        </span>
        {ai?.ai && !ai.passOk && (
          <form
            className="pass-form"
            onSubmit={(e) => {
              e.preventDefault();
              onPass(pw.trim());
            }}
          >
            <input type="password" inputMode="numeric" value={pw} placeholder="AI 비밀번호" onChange={(e) => setPw(e.target.value)} />
            <button className="px-btn ghost" type="submit">
              AI 켜기
            </button>
          </form>
        )}
      </div>

      <div className="title-form px-card">
        <label className="field">
          <span>내 이름</span>
          <input value={name} maxLength={10} placeholder="Player 1" onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="field">
          <span>AI 라이벌 선택</span>
          <div className="rival-grid">
            {RIVALS.map((r, i) => (
              <button key={r.id} className={`rival-card ${rivalId === r.id ? "on" : ""}`} onClick={() => setRivalId(r.id)}>
                <PixelCharacter age={30} slot={1 + (i % 3)} size={30} bob={false} />
                <div>
                  <b>
                    {r.emoji} {r.name}
                  </b>
                  <small>{r.desc}</small>
                </div>
              </button>
            ))}
          </div>
        </div>

        <label className="toggle">
          <input type="checkbox" checked={sameOrigin} onChange={(e) => setSameOrigin(e.target.checked)} />
          <span>공정 모드 — 두 사람 모두 같은 집안에서 태어남</span>
        </label>

        <button className="px-btn" style={{ width: "100%", fontSize: 20 }} onClick={() => onStart({ name: name.trim() || "Player 1", rivalId, sameOrigin })}>
          ▶ 인생 시작
        </button>
      </div>
    </div>
  );
}
