import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent as RPointerEvent } from 'react'

interface Stroke { erase: boolean; w: number; pts: [number, number][] }
export type DrawStore = Map<string, Stroke[]>
type Tool = 'pen' | 'eraser'

function paint(cv: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = cv.getContext('2d')!
  const dpr = window.devicePixelRatio || 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cv.width, cv.height)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const s of strokes) {
    ctx.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over'
    ctx.strokeStyle = '#d6336c'; ctx.fillStyle = '#d6336c'; ctx.lineWidth = s.w
    ctx.beginPath()
    if (s.pts.length === 1) { ctx.arc(s.pts[0][0], s.pts[0][1], s.w / 2, 0, Math.PI * 2); ctx.fill(); continue }
    s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.stroke()
  }
}

/**
 * Draw anywhere on the question screen. The canvas always shows this question's drawing; while `active` it also catches the pen
 * (so the page underneath can't be clicked — switch Draw off to use it). Drawings are kept per question in `store`.
 */
export default function DrawLayer({ active, qid, store }: { active: boolean; qid: string; store: MutableRefObject<DrawStore> }) {
  const wrap = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const cur = useRef<Stroke | null>(null)
  const [tool, setTool] = useState<Tool>('pen')
  const [width, setWidth] = useState(3)
  const strokes = () => { let s = store.current.get(qid); if (!s) { s = []; store.current.set(qid, s) } return s }

  useEffect(() => {
    const el = wrap.current, c = cv.current
    if (!el || !c) return
    const fit = () => {
      const dpr = window.devicePixelRatio || 1
      const r = el.getBoundingClientRect()
      c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr))
      paint(c, store.current.get(qid) ?? [])
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [qid, store])

  const pos = (e: RPointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const down = (e: RPointerEvent) => {
    if (!active || (e.button !== 0 && e.pointerType === 'mouse')) return
    e.preventDefault(); (e.target as Element).setPointerCapture(e.pointerId)
    cur.current = { erase: tool === 'eraser', w: tool === 'eraser' ? width * 4 + 8 : width, pts: [pos(e)] }
    strokes().push(cur.current); paint(cv.current!, strokes())
  }
  const move = (e: RPointerEvent) => { if (!cur.current) return; cur.current.pts.push(pos(e)); paint(cv.current!, strokes()) }
  const up = () => { cur.current = null }
  const clear = () => { strokes().length = 0; paint(cv.current!, strokes()) }
  const dot = tool === 'eraser' ? Math.min(22, width * 4 + 8) : width

  return (
    <div className={`draw-layer ${active ? 'on' : ''}`} ref={wrap}>
      <canvas ref={cv} className={tool === 'eraser' ? 'erase' : ''} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {active && (
        <div className="draw-bar" onPointerDown={e => e.stopPropagation()}>
          <div className="seg">
            <button className={tool === 'pen' ? 'on' : ''} onClick={() => setTool('pen')}>Pencil</button>
            <button className={tool === 'eraser' ? 'on' : ''} onClick={() => setTool('eraser')}>Eraser</button>
          </div>
          <button className="btn sm" onClick={clear}>Clear all</button>
          <label className="draw-w" title="굵기">
            <span>굵기</span>
            <input type="range" min={1} max={12} value={width} onChange={e => setWidth(Number(e.target.value))} />
            <i style={{ width: dot, height: dot }} />
          </label>
        </div>
      )}
    </div>
  )
}
