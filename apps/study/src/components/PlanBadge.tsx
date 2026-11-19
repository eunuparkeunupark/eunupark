import { useEffect, useRef, useState } from 'react'
import { beep, fmtMMSS, savePlan, usePlan } from '../lib/plan'
import { enterFullscreen } from '../lib/fullscreen'

/**
 * Top-right countdown of the study plan, on every page. A web page can't truly lock you in:
 * while a study block runs it asks before the tab is closed, counts every time you switch away
 * (and how long), and — if you chose it — asks to go back to fullscreen. Breaks cover the screen.
 */
export default function PlanBadge() {
  const { plan, phase } = usePlan()
  const kind = phase?.kind
  const [, setAway] = useState<{ at: number } | null>(null)
  const [fsLost, setFsLost] = useState(false)
  const last = useRef<string>('')

  // phase change → beep + title
  useEffect(() => {
    if (!plan || !phase) { document.title = 'WhyStudy'; last.current = ''; return }
    const id = `${phase.kind}${phase.round}`
    if (last.current && last.current !== id) beep(phase.kind === 'break' ? 3 : 2)
    last.current = id
    document.title = phase.kind === 'done' ? '✔ 플랜 끝 · WhyStudy' : `${phase.kind === 'study' ? '공부' : '휴식'} ${fmtMMSS(phase.remainSec)} · WhyStudy`
  }, [plan, phase])

  // leaving the window during a study block
  useEffect(() => {
    if (!plan || kind !== 'study') { setAway(null); return }
    const onVis = () => {
      const p = JSON.parse(localStorage.getItem('ws-plan') || 'null')
      if (!p) return
      if (document.hidden) setAway({ at: Date.now() })
      else setAway(a => {
        if (a) savePlan({ ...p, leaves: (p.leaves ?? 0) + 1, leftSec: (p.leftSec ?? 0) + Math.round((Date.now() - a.at) / 1000) })
        return null
      })
    }
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('beforeunload', onUnload)
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('beforeunload', onUnload) }
  }, [plan, kind])

  // fullscreen kept during study (if chosen)
  useEffect(() => {
    if (!plan?.fs || kind !== 'study') { setFsLost(false); return }
    const f = () => setFsLost(!document.fullscreenElement)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [plan?.fs, kind])

  if (!plan || !phase) return null
  const skipBreak = () => savePlan({ ...plan, skippedBreakSec: (plan.skippedBreakSec ?? 0) + phase.remainSec })
  const stop = () => { if (confirm('플랜을 끝낼까?')) savePlan(null) }

  return (
    <>
      <div className={`plan-badge ${phase.kind}`} title={`공부 ${plan.studyMin}분 · 휴식 ${plan.breakMin}분 · ${plan.rounds}회 · 이탈 ${plan.leaves}번`}>
        <i />
        {phase.kind === 'done'
          ? <b>플랜 완료</b>
          : <><b>{phase.kind === 'study' ? '공부' : '휴식'} {phase.round}/{phase.rounds}</b><span>{fmtMMSS(phase.remainSec)}</span></>}
        {plan.leaves > 0 && <em title="공부 중 다른 창으로 나간 횟수">이탈 {plan.leaves}</em>}
        <button onClick={stop} aria-label="플랜 끝내기" title="플랜 끝내기">×</button>
      </div>
      {kind === 'study' && fsLost && (
        <div className="plan-warn">전체화면에서 나갔어. <button className="btn sm primary" onClick={() => { enterFullscreen(); setFsLost(false) }}>다시 전체화면</button></div>
      )}
      {kind === 'break' && (
        <div className="plan-break" role="dialog" aria-label="쉬는 시간">
          <div className="plan-break-card">
            <span className="muted">쉬는 시간</span>
            <b>{fmtMMSS(phase.remainSec)}</b>
            <p>{phase.round}번째 공부 끝. 눈과 몸을 좀 쉬게 해줘.<br />끝나면 자동으로 다음 공부가 시작돼.</p>
            <button className="link" onClick={skipBreak}>쉬는 시간 건너뛰기</button>
          </div>
        </div>
      )}
    </>
  )
}
