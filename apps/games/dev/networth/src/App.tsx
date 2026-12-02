import { useEffect, useReducer, useRef, useState } from "react";
import { RIVALS } from "./data/rivals";
import { checkAi, requestChronicle, setPass, type AiStatus } from "./engine/ai";
import { buildChronicle, chroniclePayload, type Chronicle } from "./engine/chronicle";
import { createGame } from "./engine/game";
import { makeRng, type Rng } from "./engine/rng";
import type { GameState } from "./engine/state";
import { ChapterScreen } from "./ui/screens/Chapter";
import { ChronicleScreen } from "./ui/screens/Chronicle";
import { OriginReveal } from "./ui/screens/OriginReveal";
import { ResultScreen } from "./ui/screens/Result";
import { Title, type StartOptions } from "./ui/screens/Title";

type Screen = "title" | "origin" | "chapter" | "chronicle" | "result";

export default function App() {
  const [screen, setScreen] = useState<Screen>("title");
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [chronicle, setChronicle] = useState<Chronicle | null>(null);
  // 게임 상태는 엔진이 직접 변경 → commit()으로 리렌더
  const game = useRef<GameState | null>(null);
  const rng = useRef<Rng>(makeRng(Date.now()));
  const [, commit] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    checkAi().then(setAi);
  }, []);

  const start = (o: StartOptions) => {
    const seed = Math.floor(Math.random() * 2 ** 31);
    rng.current = makeRng(seed);
    // players[0] = 사람, players[1] = AI 라이벌. 멀티(2~4인)는 이 배열과 controller만 늘리면 됨
    game.current = createGame(
      {
        seed,
        sameOrigin: o.sameOrigin,
        players: [
          { name: o.name, controller: "human" },
          { name: rivalName(o.rivalId), controller: "ai", persona: o.rivalId },
        ],
      },
      rng.current,
    );
    setChronicle(null);
    setScreen("origin");
  };

  const finish = async () => {
    setScreen("chronicle");
    const g = game.current!;
    const out = await requestChronicle(chroniclePayload(g));
    setChronicle(buildChronicle(g, out));
  };

  const g = game.current;
  return (
    <>
      {screen === "title" && <Title ai={ai} onStart={start} onPass={(p) => { setPass(p); setAi(null); checkAi().then(setAi); }} />}
      {screen === "origin" && g && <OriginReveal game={g} onNext={() => setScreen("chapter")} />}
      {screen === "chapter" && g && <ChapterScreen game={g} rng={rng.current} commit={commit} onFinish={finish} />}
      {screen === "chronicle" && <ChronicleScreen chronicle={chronicle} onNext={() => setScreen("result")} />}
      {screen === "result" && g && chronicle && <ResultScreen game={g} chronicle={chronicle} onRestart={() => setScreen("title")} />}
    </>
  );
}

function rivalName(id: string) {
  return RIVALS.find((r) => r.id === id)?.name ?? "AI";
}
