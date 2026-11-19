import { useState } from 'react'
import { fmtMMSS, savePlan, usePlan } from '../lib/plan'
import { enterFullscreen } from '../lib/fullscreen'

/** Plan settings on the home screen: study minutes, break minutes, repeats. */
export default function PlanCard() {
  const { plan, phase } = usePlan()
  const [study, setStudy] = useState(() => Number(localStorage.getItem('ws-plan-study')) || 50)
  const [brk, setBrk] = useState(() => Number(localStorage.getItem('ws-plan-break')) || 10)
  const [rounds, setRounds] = useState(() => Number(localStorage.getItem('ws-plan-rounds')) || 3)
  const [fs, setFs] = useState(() => localStorage.getItem('ws-plan-fs') !== '0')
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, Math.round(v) || a))
  const start = () => {
    const s = clamp(study, 1, 240), b = clamp(brk, 0, 60), r = clamp(rounds, 1, 12)
    try { localStorage.setItem('ws-plan-study', String(s)); localStorage.setItem('ws-plan-break', String(b)); localStorage.setItem('ws-plan-rounds', String(r)); localStorage.setItem('ws-plan-fs', fs ? '1' : '0') } catch { /* ignore */ }
    savePlan({ studyMin: s, breakMin: b, rounds: r, startAt: Date.now(), leaves: 0, leftSec: 0, fs })
    if (fs) void enterFullscreen()
  }
  const total = (s: number, b: number, r: number) => r * s + (r - 1) * b

  return (
    <div className="plan-card card">
      <b>공부 플랜</b>
      {plan && phase ? (
        <>
          <div className="plan-now">
            {phase.kind === 'done' ? '플랜 완료' : <>{phase.kind === 'study' ? '공부' : '휴식'} {phase.round}/{phase.rounds} · <span>{fmtMMSS(phase.remainSec)}</span></>}
          </div>
          <div className="pbar"><i style={{ width: `${(phase.elapsedSec / Math.max(1, phase.totalSec)) * 100}%` }} /></div>
          <span className="muted small">공부 {plan.studyMin}분 · 휴식 {plan.breakMin}분 · {plan.rounds}회 · 이탈 {plan.leaves}번{plan.leftSec ? ` (${Math.round(plan.leftSec / 60)}분 자리 비움)` : ''}</span>
          <button className="btn sm" onClick={() => { if (confirm('플랜을 끝낼까?')) savePlan(null) }}>{phase.kind === 'done' ? '닫기' : '플랜 끝내기'}</button>
        </>
      ) : (
        <>
          <div className="plan-fields">
            <label>공부<input type="number" min={1} max={240} value={study} onChange={e => setStudy(Number(e.target.value))} />분</label>
            <label>휴식<input type="number" min={0} max={60} value={brk} onChange={e => setBrk(Number(e.target.value))} />분</label>
            <label>반복<input type="number" min={1} max={12} value={rounds} onChange={e => setRounds(Number(e.target.value))} />회</label>
          </div>
          <label className="plan-fs"><input type="checkbox" checked={fs} onChange={e => setFs(e.target.checked)} />공부 중 전체화면 유지 (나가면 알려줘)</label>
          <span className="muted small">총 {Math.floor(total(clamp(study, 1, 240), clamp(brk, 0, 60), clamp(rounds, 1, 12)) / 60)}시간 {total(clamp(study, 1, 240), clamp(brk, 0, 60), clamp(rounds, 1, 12)) % 60}분</span>
          <button className="btn primary sm" onClick={start}>시작</button>
        </>
      )}
    </div>
  )
}
