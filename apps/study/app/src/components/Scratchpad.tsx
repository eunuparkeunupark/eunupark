import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'

interface Stroke { erase: boolean; w: number; pts: [number, number][] }
type Tool = 'pen' | 'eraser'

function paint(cv: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = cv.getContext('2d')!
  const dpr = window.devicePixelRatio || 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cv.width, cv.height)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const s of strokes) {
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
    ctx.strokeStyle = '#16181d'; ctx.fillStyle = '#16181d'; ctx.lineWidth = s.w
    ctx.beginPath()
    if (s.pts.length === 1) { ctx.arc(s.pts[0][0], s.pts[0][1], s.w / 2, 0, Math.PI * 2); ctx.fill(); continue }
    s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }
}

function Pad({ strokes, tool, setTool, width, setWidth }: { strokes: { current: Stroke[] }; tool: Tool; setTool: (t: Tool) => void; width: number; setWidth: (w: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const cur = useRef<Stroke | null>(null)
  const [, bump] = useState(0)

  useEffect(() => {
    const el = wrap.current, c = cv.current
    if (!el || !c) return
    const fit = () => {
      const dpr = window.devicePixelRatio || 1
      const r = el.getBoundingClientRect()
      c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr))
      paint(c, strokes.current)
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [strokes])

  const pos = (e: RPointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const down = (e: RPointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault(); (e.target as Element).setPointerCapture(e.pointerId)
    cur.current = { erase: tool === 'eraser', w: tool === 'eraser' ? width * 4 + 8 : width, pts: [pos(e)] }
    strokes.current.push(cur.current); paint(cv.current!, strokes.current)
  }
  const move = (e: RPointerEvent) => { if (!cur.current) return; cur.current.pts.push(pos(e)); paint(cv.current!, strokes.current) }
  const up = () => { cur.current = null }
  const clear = () => { strokes.current.length = 0; paint(cv.current!, strokes.current); bump(n => n + 1) }

  return (
    <div className="pad">
      <div className="pad-bar">
        <div className="seg">
          <button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')}>Pencil</button>
          <button className={tool === 'eraser' ? 'on' : ''} onClick={() => setTool('eraser')}>Eraser</button>
        </div>
        <button className="btn sm" onClick={clear}>Clear all</button>
        <label className="pad-w" title="굵기">
          <span>굵기</span>
          <input type="range" min={1} max={12} value={width} onChange={e => setWidth(Number(e.target.value))} />
          <i style={{ width: tool === 'eraser' ? Math.min(22, width * 4 + 8) : width, height: tool === 'eraser' ? Math.min(22, width * 4 + 8) : width }} />
        </label>
      </div>
      <div className="pad-paper" ref={wrap}>
        <canvas ref={cv} className={tool === 'eraser' ? 'erase' : ''} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
    </div>
  )
}

/** Scratch paper for the left column (same slot as the calculator). The strokes live here, so closing/opening or changing questions keeps your drawing. */
export function Scratchpad({ slot }: { slot: HTMLElement | null }) {
  const strokes = useRef<Stroke[]>([])
  const [tool, setTool] = useState<Tool>('pen')
  const [width, setWidth] = useState(3)
  return slot ? createPortal(<Pad strokes={strokes} tool={tool} setTool={setTool} width={width} setWidth={setWidth} />, slot) : null
}
