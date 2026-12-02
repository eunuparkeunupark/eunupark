import { useEffect, useRef, useState } from "react";
import { CHAPTERS } from "../../data/chapters";
import { requestPlan } from "../../engine/ai";
import { buildRequest, EVENT_MAP, injectTwists, localPlan, type DirectorPlan } from "../../engine/director";
import { CYCLE_LABEL } from "../../engine/economy";
import { advanceChapter, applyWorldEvent, playEvent, type AdvanceResult, type PlayResult, type WorldResult } from "../../engine/game";
import { formatDelta, formatMoney } from "../../engine/money";
import type { Rng } from "../../engine/rng";
import { JOB_MAP, visibleChoices } from "../../engine/rules";
import { netWorth, type GameState } from "../../engine/state";
import { ChapterBar } from "../components/ChapterBar";
import { MoneyCounter } from "../components/MoneyCounter";
import { PixelCharacter } from "../components/PixelCharacter";
import { PixelIcon } from "../components/PixelIcon";
import { iconFor } from "../pixel/iconMatch";
import type { Mood } from "../pixel/sprites";
import "./screens.css";

interface Plans {
  h: DirectorPlan;
  r: DirectorPlan;
}

// 라이벌 정보는 챕터 중에 보여주지 않는다 — 결과 화면에서 한꺼번에 비교
type Phase =
  | { k: "loading" }
  | { k: "world"; res: WorldResult }
  | { k: "event"; i: number }
  | { k: "result"; i: number; res: PlayResult; icon: string; twist: boolean }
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
    return Promise.all([requestPlan(reqH, fbH), requestPlan(reqR, fbR)]).then(([h, r]) => ({
      // 과거 선택의 후속(반전)은 AI 계획과 상관없이 엔진이 반드시 끼워 넣는다
      h: injectTwists(h, reqH, game, human, rng),
      r: injectTwists(r, reqR, game, rival, rng),
    }));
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
    else runSkip();
  };

  const choose = (i: number, visibleIndex: number) => {
    const pe = plans.current!.h.events[i];
    const ev = EVENT_MAP.get(pe.id)!;
    const view = visibleChoices(human, ev)[visibleIndex];
    const icon = view ? iconFor(view.choice, ev) : "question";
    const mod = pe.mods.find((m) => m.index === visibleIndex);
    const res = playEvent(game, HUMAN, pe.id, visibleIndex, rng, pe.kind, mod);
    commit();
    if (!res) return goEvent(i + 1);
    setMood(res.success === false || res.delta < -1e6 ? "sad" : res.success || res.delta > 1e6 || res.synergies.length ? "happy" : "normal");
    setPhase({ k: "result", i, res, icon, twist: !!ev.twist });
  };

  /** 라이벌은 화면 없이 조용히 자기 인생을 산다 */
  const runRivalSilently = () => {
    const pl = plans.current!;
    for (const e of pl.r.events) {
      const pick = e.pick ?? 0;
      playEvent(game, RIVAL, e.id, pick, rng, e.kind, e.mods.find((m) => m.index === pick));
    }
  };

  const runSkip = () => {
    runRivalSilently();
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
  const myWorld = phase.k === "world" ? phase.res.perPlayer[HUMAN] : null;
  const mySkip = phase.k === "skip" ? phase.adv.perPlayer[HUMAN] : null;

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

        {phase.k === "world" && myWorld && (
          <div className="px-card news pop-in">
            <div className="news-tag">📰 {game.world.year}년 속보</div>
            <div className="news-title">{phase.res.title}</div>
            <div className="news-body">{phase.res.news}</div>
            <div className="news-effects">
              <div>
                내 재산 <span className={myWorld.delta >= 0 ? "plus" : "minus"}>{Math.abs(myWorld.delta) < 1 ? "영향 없음" : formatDelta(myWorld.delta)}</span>
                {myWorld.hits.length ? <small> · {myWorld.hits.join(", ")}</small> : null}
              </div>
            </div>
            <button className="px-btn" onClick={() => goEvent(0)}>
              계속 ▶
            </button>
          </div>
        )}

        {phase.k === "event" && <EventView key={`${chapterKey}-${phase.i}`} game={game} plan={plans.current!.h} i={phase.i} onChoose={choose} />}

        {phase.k === "result" && (
          <div className={`px-card result-box pop-in ${phase.twist ? "twist-card" : ""}`}>
            <div className="r-head">
              <div className="r-icon">
                <PixelIcon name={phase.icon} size={64} />
              </div>
              <div className="r-title">
                {phase.res.choiceLabel} {phase.res.success === true ? "· 성공!" : phase.res.success === false ? "· 실패…" : ""}
              </div>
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

        {phase.k === "skip" && mySkip && (
          <div className="px-card skip-box pop-in">
            <div className="skip-title">⏳ {phase.adv.yearsPassed}년이 흘렀다…</div>
            <div className="skip-row">
              <div className="skip-name">
                <PixelCharacter age={human.age} slot={0} size={26} bob={false} /> {human.name} · {human.age}살
              </div>
              <div>
                {formatMoney(mySkip.before)} → <b>{formatMoney(mySkip.after)}</b>{" "}
                <span className={mySkip.after - mySkip.before >= 0 ? "plus" : "minus"}>({formatDelta(mySkip.after - mySkip.before)})</span>
              </div>
              {mySkip.events.length ? <div className="skip-events">{mySkip.events.slice(0, 4).join(" · ")}</div> : null}
            </div>
            <div className="skip-hint">라이벌의 인생은 마지막에 한꺼번에 공개됩니다.</div>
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
      <div className={`question slide-up ${ev.twist ? "twist-q" : ""}`}>
        {ev.twist ? (
          <span className="badge twist">
            <PixelIcon name="bolt" size={16} /> 반전!
          </span>
        ) : pe.kind === "random" ? (
          <span className="badge kind">돌발</span>
        ) : null}{" "}
        <b className="q-title">{ev.t}</b>
        <div>{ev.q}</div>
      </div>
      <div className="choices">
        {views.map((v, vi) => {
          const mod = pe.mods.find((m) => m.index === vi);
          return (
            <button key={v.idx} className="choice slide-up" style={{ animationDelay: `${vi * 60}ms` }} onClick={() => onChoose(i, vi)}>
              <span className="c-icon">
                <PixelIcon name={iconFor(v.choice, ev)} size={56} />
              </span>
              <span className="c-body">
                <span className="c-title">{v.choice.l}</span>
                {v.choice.d ? <span className="c-sub">{v.choice.d}</span> : null}
                <span className="c-meta">
                  {mod?.note ? <span className="badge link">🔗 {mod.note}</span> : null}
                </span>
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
