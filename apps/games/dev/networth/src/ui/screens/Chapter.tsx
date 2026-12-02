import { useEffect, useRef, useState } from "react";
import { CHAPTERS } from "../../data/chapters";
import { RIVALS } from "../../data/rivals";
import { requestPlan } from "../../engine/ai";
import { buildRequest, EVENT_MAP, localPlan, type DirectorPlan } from "../../engine/director";
import { CYCLE_LABEL } from "../../engine/economy";
import { advanceChapter, applyWorldEvent, playEvent, type AdvanceResult, type PlayResult, type WorldResult } from "../../engine/game";
import { formatDelta, formatMoney } from "../../engine/money";
import type { Rng } from "../../engine/rng";
import { JOB_MAP, successChance, visibleChoices } from "../../engine/rules";
import { netWorth, type GameState } from "../../engine/state";
import { ChapterBar } from "../components/ChapterBar";
import { MoneyCounter } from "../components/MoneyCounter";
import { PixelCharacter } from "../components/PixelCharacter";
import { RivalHud } from "../components/RivalHud";
import type { Mood } from "../pixel/sprites";
import "./screens.css";

interface Plans {
  h: DirectorPlan;
  r: DirectorPlan;
}

interface RivalItem {
  title: string;
  choice: string;
  text: string;
  delta: number;
  success: boolean | null;
}

type Phase =
  | { k: "loading" }
  | { k: "world"; res: WorldResult }
  | { k: "event"; i: number }
  | { k: "result"; i: number; res: PlayResult }
  | { k: "rival"; items: RivalItem[]; line?: string }
  | { k: "skip"; adv: AdvanceResult; fromChapter: number };

interface Props {
  game: GameState;
  rng: Rng;
  commit: () => void;
  onFinish: () => void;
}

const HUMAN = 0;
const RIVAL = 1;

export function ChapterScreen({ game, rng, commit, onFinish }: Props) {
  const human = game.players[HUMAN];
  const rival = game.players[RIVAL];
  const [chapterKey, setChapterKey] = useState(game.chapterIdx);
  const [phase, setPhase] = useState<Phase>({ k: "loading" });
  const [mood, setMood] = useState<Mood>("normal");
  const plans = useRef<Plans | null>(null);
  const pending = useRef<Promise<Plans> | null>(null);

  const startLoad = (): Promise<Plans> => {
    const reqH = buildRequest(game, human, rng);
    const reqR = buildRequest(game, rival, rng);
    const fbH = localPlan(reqH, game, rng);
    const fbR = localPlan(reqR, game, rng);
    return Promise.all([requestPlan(reqH, fbH), requestPlan(reqR, fbR)]).then(([h, r]) => ({ h, r }));
  };

  // 챕터 시작: AI 플랜 받기 (이전 챕터 시간 경과 화면에서 미리 요청해둔 것이 있으면 사용)
  useEffect(() => {
    let alive = true;
    setPhase({ k: "loading" });
    setMood("normal");
    const p = pending.current ?? startLoad();
    pending.current = null;
    p.then((pl) => {
      if (!alive) return;
      plans.current = pl;
      if (pl.h.worldId) {
        const res = applyWorldEvent(game, pl.h.worldId);
        commit();
        if (res) return setPhase({ k: "world", res });
      }
      goEvent(0);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterKey]);

  const goEvent = (i: number) => {
    const pl = plans.current!;
    if (i < pl.h.events.length) setPhase({ k: "event", i });
    else runRival();
  };

  const choose = (i: number, visibleIndex: number) => {
    const pe = plans.current!.h.events[i];
    const mod = pe.mods.find((m) => m.index === visibleIndex);
    const res = playEvent(game, HUMAN, pe.id, visibleIndex, rng, pe.kind, mod);
    commit();
    if (!res) return goEvent(i + 1);
    setMood(res.success === false || res.delta < -1e6 ? "sad" : res.success || res.delta > 1e6 || res.synergies.length ? "happy" : "normal");
    setPhase({ k: "result", i, res });
  };

  const runRival = () => {
    const pl = plans.current!;
    const items: RivalItem[] = [];
    for (const e of pl.r.events) {
      const ev = EVENT_MAP.get(e.id);
      const pick = e.pick ?? 0;
      const res = playEvent(game, RIVAL, e.id, pick, rng, e.kind, e.mods.find((m) => m.index === pick));
      if (ev && res) items.push({ title: ev.t, choice: res.choiceLabel, text: res.text, delta: res.delta, success: res.success });
    }
    commit();
    setPhase({ k: "rival", items, line: pl.r.line });
  };

  const runSkip = () => {
    const from = game.chapterIdx;
    const adv = advanceChapter(game, rng);
    commit();
    setMood("normal");
    // 다음 챕터 플랜을 미리 요청 — 사용자가 요약을 읽는 동안 AI가 생각한다
    if (!game.finished) pending.current = startLoad();
    setPhase({ k: "skip", adv, fromChapter: from });
  };

  const nextChapter = () => {
    if (game.finished) return onFinish();
    setChapterKey(game.chapterIdx);
  };

  const chIdx = phase.k === "skip" ? phase.fromChapter : chapterKey;
  const ch = CHAPTERS[Math.min(chIdx, CHAPTERS.length - 1)];
  const persona = RIVALS.find((r) => r.id === rival.persona);

  return (
    <div className="stage">
      <section className="stage-left">
        <div className="player-tag">Player 1{human.name !== "Player 1" ? ` · ${human.name}` : ""}</div>
        <div className="age-big">{human.age}살</div>
        <div className="char-frame">
          <div className="ground" />
          <PixelCharacter age={human.age} mood={mood} slot={0} size={150} />
        </div>
        <div className="money-big">
          재산 <MoneyCounter value={netWorth(human)} />
        </div>
        <div className="sub-stats">
          {human.jobId ? <span>💼 {jobName(human.jobId)}</span> : null}
          {human.married ? <span>💍 기혼{human.kids ? ` · 자녀 ${human.kids}` : ""}</span> : null}
          <span>📈 {game.world.year}년 · {CYCLE_LABEL[game.world.cycle]}</span>
        </div>
      </section>

      <section className="stage-right">
        <RivalHud rival={rival} slot={1} />
        <div className="chapter-head">
          챕터 {ch.n} : {ch.title}
        </div>

        {phase.k === "loading" && (
          <div className="question loading">
            <div className="dots">
              <span />
              <span />
              <span />
            </div>
            <div>인생이 흘러가는 중…</div>
          </div>
        )}

        {phase.k === "world" && (
          <div className="px-card news pop-in">
            <div className="news-tag">📰 {game.world.year}년 속보</div>
            <div className="news-title">{phase.res.title}</div>
            <div className="news-body">{phase.res.news}</div>
            <div className="news-effects">
              {phase.res.perPlayer.map((pp, i) => (
                <div key={pp.playerId}>
                  <b>{game.players[i].name}</b>{" "}
                  <span className={pp.delta >= 0 ? "plus" : "minus"}>{Math.abs(pp.delta) < 1 ? "영향 없음" : formatDelta(pp.delta)}</span>
                  {pp.hits.length ? <small> · {pp.hits.join(", ")}</small> : null}
                </div>
              ))}
            </div>
            <button className="px-btn" onClick={() => goEvent(0)}>
              계속 ▶
            </button>
          </div>
        )}

        {phase.k === "event" && <EventView key={`${chapterKey}-${phase.i}`} game={game} plan={plans.current!.h} i={phase.i} onChoose={choose} />}

        {phase.k === "result" && (
          <div className="px-card result-box pop-in">
            <div className="r-title">
              {phase.res.choiceLabel} {phase.res.success === true ? "· 성공!" : phase.res.success === false ? "· 실패…" : ""}
            </div>
            <div className="r-text">{phase.res.text}</div>
            {phase.res.note ? <div className="badge link">🔗 {phase.res.note}</div> : null}
            <div className={`r-delta ${phase.res.delta >= 0 ? "plus" : "minus"}`}>{Math.abs(phase.res.delta) < 1 ? "재산 변화 없음" : formatDelta(phase.res.delta)}</div>
            {phase.res.synergies.map((s) => (
              <div key={s.x} className="syn slide-up">
                ✨ 시너지 발동: {s.x} {Math.abs(s.delta) >= 1 ? <b className={s.delta > 0 ? "plus" : "minus"}>{formatDelta(s.delta)}</b> : null}
              </div>
            ))}
            <button className="px-btn" onClick={() => goEvent(phase.i + 1)}>
              다음 ▶
            </button>
          </div>
        )}

        {phase.k === "rival" && (
          <div className="px-card rival-turn pop-in">
            <div className="rt-head">
              <PixelCharacter age={rival.age} slot={1} size={48} mood={phase.items.some((x) => x.delta > 0) ? "happy" : "normal"} />
              <div>
                <b>
                  {persona?.emoji} {rival.name}의 선택
                </b>
                {phase.line ? <div className="bubble">“{phase.line}”</div> : null}
              </div>
            </div>
            <ul>
              {phase.items.map((it, k) => (
                <li key={k}>
                  <span className="rt-title">{it.title}</span> → <b>{it.choice}</b>
                  {it.success !== null ? <span className="badge">{it.success ? "성공" : "실패"}</span> : null}
                  <span className={it.delta >= 0 ? "plus" : "minus"}> {Math.abs(it.delta) < 1 ? "" : formatDelta(it.delta)}</span>
                  <div className="rt-text">{it.text}</div>
                </li>
              ))}
            </ul>
            <button className="px-btn" onClick={runSkip}>
              시간 흐르기 ⏩
            </button>
          </div>
        )}

        {phase.k === "skip" && (
          <div className="px-card skip-box pop-in">
            <div className="skip-title">⏳ {phase.adv.yearsPassed}년이 흘렀다…</div>
            {phase.adv.perPlayer.map((pp, i) => (
              <div key={pp.playerId} className="skip-row">
                <div className="skip-name">
                  <PixelCharacter age={game.players[i].age} slot={i} size={26} bob={false} /> {game.players[i].name} · {game.players[i].age}살
                </div>
                <div>
                  {formatMoney(pp.before)} → <b>{formatMoney(pp.after)}</b>{" "}
                  <span className={pp.after - pp.before >= 0 ? "plus" : "minus"}>({formatDelta(pp.after - pp.before)})</span>
                </div>
                {pp.events.length ? <div className="skip-events">{pp.events.slice(0, 4).join(" · ")}</div> : null}
              </div>
            ))}
            <button className="px-btn" onClick={nextChapter}>
              {game.finished ? "인생 연대기 보기 ▶" : `챕터 ${CHAPTERS[game.chapterIdx].n} : ${CHAPTERS[game.chapterIdx].title} ▶`}
            </button>
          </div>
        )}
      </section>

      <div className="stage-bottom">
        <ChapterBar index={Math.min(chIdx, CHAPTERS.length - 1)} age={human.age} />
      </div>
    </div>
  );
}

function EventView({ game, plan, i, onChoose }: { game: GameState; plan: DirectorPlan; i: number; onChoose: (i: number, v: number) => void }) {
  const pe = plan.events[i];
  const ev = EVENT_MAP.get(pe.id)!;
  const p = game.players[HUMAN];
  const views = visibleChoices(p, ev);
  return (
    <>
      {i === 0 && plan.intro ? <div className="intro-line slide-up">{plan.intro}</div> : null}
      <div className="question slide-up">
        {pe.kind === "random" ? <span className="badge kind">돌발</span> : null} <b className="q-title">{ev.t}</b>
        <div>{ev.q}</div>
      </div>
      <div className="choices">
        {views.map((v, vi) => {
          const mod = pe.mods.find((m) => m.index === vi);
          const chance = v.choice.r ? Math.round(successChance(p, v.choice, mod) * 100) : null;
          return (
            <button key={v.idx} className="choice slide-up" style={{ animationDelay: `${vi * 60}ms` }} onClick={() => onChoose(i, vi)}>
              <span className="c-title">{v.choice.l}</span>
              {v.choice.d ? <span className="c-sub">{v.choice.d}</span> : null}
              <span className="c-meta">
                {chance !== null ? <span className="badge risk">🎲 성공 {chance}%</span> : null}
                {mod?.note ? <span className="badge link">🔗 {mod.note}</span> : null}
              </span>
            </button>
          );
        })}
      </div>
      <div className="step-dots">
        {plan.events.map((_, k) => (
          <i key={k} className={k === i ? "on" : k < i ? "done" : ""} />
        ))}
      </div>
    </>
  );
}

function jobName(id: string) {
  return JOB_MAP.get(id)?.name ?? id;
}
