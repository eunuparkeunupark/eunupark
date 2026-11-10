import { useEffect, useRef, useState } from 'react'

declare global { interface Window { Desmos?: { GraphingCalculator: (el: HTMLElement, opts?: object) => { resize: () => void; destroy: () => void } } } }

const DESMOS_SRC = 'https://www.desmos.com/api/v1.9/calculator.js?apiKey=dcb31709b452b1cf9dc26972add0fda6'
let desmosLoading: Promise<void> | null = null
function loadDesmos(): Promise<void> {
  if (window.Desmos) return Promise.resolve()
  if (!desmosLoading) desmosLoading = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = DESMOS_SRC; s.async = true
    s.onload = () => res(); s.onerror = () => { desmosLoading = null; rej(new Error('load')) }
    document.head.appendChild(s)
  })
  return desmosLoading
}

/** Floating, draggable Desmos graphing calculator (stays mounted so your work survives closing/opening). */
export function Calculator({ open, onClose }: { open: boolean; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const calc = useRef<ReturnType<NonNullable<Window['Desmos']>['GraphingCalculator']> | null>(null)
  const [failed, setFailed] = useState(false)
  const [pos, setPos] = useState(() => ({ x: Math.max(16, window.innerWidth - 560), y: 330 }))
  const [size, setSize] = useState({ w: 520, h: 520 })
  const drag = useRef<{ dx: number; dy: number } | null>(null)

  useEffect(() => {
    if (!open || calc.current) return
    loadDesmos().then(() => {
      if (host.current && window.Desmos && !calc.current) calc.current = window.Desmos.GraphingCalculator(host.current, { keypad: true, expressions: true, settingsMenu: false, zoomButtons: true })
    }).catch(() => setFailed(true))
  }, [open])
  useEffect(() => { calc.current?.resize() }, [size, open])
  useEffect(() => () => { calc.current?.destroy(); calc.current = null }, [])
  useEffect(() => {
    const mv = (e: MouseEvent) => { if (drag.current) setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(0, e.clientY - drag.current.dy) }) }
    const up = () => { drag.current = null }
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up) }
  }, [])

  return (
    <div className="calc-panel" style={{ display: open ? 'flex' : 'none', left: pos.x, top: pos.y, width: size.w, height: size.h }} onClick={e => e.stopPropagation()}>
      <div className="calc-head" onMouseDown={e => { drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y } }}>
        <b>Calculator</b>
        <span>
          <button className="mini" onClick={() => setSize(s => ({ w: Math.min(900, s.w + 80), h: Math.min(800, s.h + 60) }))}>＋</button>
          <button className="mini" onClick={() => setSize(s => ({ w: Math.max(380, s.w - 80), h: Math.max(380, s.h - 60) }))}>－</button>
          <button className="mini" onClick={onClose}>닫기</button>
        </span>
      </div>
      <div className="calc-body" ref={host}>
        {failed && <div className="calc-fail">계산기를 불러오지 못했어.<br /><a href="https://www.desmos.com/calculator" target="_blank" rel="noreferrer">새 탭에서 Desmos 열기</a></div>}
      </div>
    </div>
  )
}

const F = ({ children }: { children: React.ReactNode }) => <div className="ref-item">{children}</div>

export function ReferenceSheet({ onClose }: { onClose: () => void }) {
  return (
    <div className="pause-bg" onClick={onClose}>
      <div className="ref-sheet" onClick={e => e.stopPropagation()}>
        <div className="np-head"><b>Reference</b><button className="x" onClick={onClose}>×</button></div>
        <div className="ref-grid">
          <F><b>원</b> A = πr² &nbsp; C = 2πr</F>
          <F><b>직사각형</b> A = ℓw</F>
          <F><b>삼각형</b> A = ½bh</F>
          <F><b>피타고라스</b> c² = a² + b²</F>
          <F><b>특수 직각삼각형</b> 30°-60°-90°: x, x√3, 2x &nbsp;·&nbsp; 45°-45°-90°: s, s, s√2</F>
          <F><b>직육면체</b> V = ℓwh</F>
          <F><b>원기둥</b> V = πr²h</F>
          <F><b>구</b> V = <sup>4</sup>⁄<sub>3</sub>πr³</F>
          <F><b>원뿔</b> V = <sup>1</sup>⁄<sub>3</sub>πr²h</F>
          <F><b>각뿔</b> V = <sup>1</sup>⁄<sub>3</sub>ℓwh</F>
        </div>
        <ul className="ref-facts">
          <li>원 한 바퀴의 각도는 360°</li>
          <li>원 한 바퀴의 라디안은 2π</li>
          <li>삼각형 내각의 합은 180°</li>
        </ul>
        <div className="muted small">College Board의 SAT Math Reference Sheet 내용을 정리한 거야.</div>
      </div>
    </div>
  )
}
