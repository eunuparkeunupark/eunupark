import { useEffect, useRef, useState, type MutableRefObject, type PointerEvent as RPointerEvent } from 'react'

interface Stroke { erase: boolean; w: number; pts: [number, number][]; clear?: boolean }
export type DrawStore = Map<string, Stroke[]>
const redoStore = new WeakMap<Stroke[], Stroke[]>()
type Tool = 'pen' | 'eraser'

function paint(cv: HTMLCanvasElement, strokes: Stroke[]) {
  const ctx = cv.getContext('2d')!
  const dpr = window.devicePixelRatio || 1
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cv.width, cv.height)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (const s of strokes) {
    if (s.clear) { ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, cv.width, cv.height); continue }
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
  const [, bump] = useState(0)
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
    strokes().push(cur.current); redoStore.delete(strokes()); paint(cv.current!, strokes()); bump(n => n + 1)
  }
  const move = (e: RPointerEvent) => { if (!cur.current) return; cur.current.pts.push(pos(e)); paint(cv.current!, strokes()) }
  const up = () => { cur.current = null }
  const hasInk = () => { const st = strokes(); return st.some(x => !x.clear) && !st[st.length - 1]?.clear }
  const clear = () => { if (!hasInk()) return; strokes().push({ erase: false, w: 0, pts: [], clear: true }); redoStore.delete(strokes()); paint(cv.current!, strokes()); bump(n => n + 1) }
  const undo = () => { const st = strokes(); const x = st.pop(); if (!x) return; redoStore.set(st, [...(redoStore.get(st) ?? []), x]); paint(cv.current!, st); bump(n => n + 1) }
  const redo = () => { const st = strokes(); const r = redoStore.get(st); const x = r?.pop(); if (!x) return; st.push(x); paint(cv.current!, st); bump(n => n + 1) }
  const undoRef = useRef(undo); undoRef.current = undo
  const redoRef = useRef(redo); redoRef.current = redo
  useEffect(() => {
    if (!active) return
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) && !(t instanceof HTMLInputElement && t.type === 'range')) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoRef.current() }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoRef.current() }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [active])
  const canUndo = strokes().length > 0
  const canRedo = (redoStore.get(strokes())?.length ?? 0) > 0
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
          <button className="btn sm" disabled={!canUndo} onClick={undo} title="되돌리기 (Ctrl+Z)">Undo</button>
          <button className="btn sm" disabled={!canRedo} onClick={redo} title="다시 실행 (Ctrl+Y)">Redo</button>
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
