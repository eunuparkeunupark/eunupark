/** Full-screen progress while Sonnet writes the AI look-alike questions. */
export default function AiOverlay({ done, total }: { done: number; total: number }) {
  return (
    <div className="ai-overlay" role="status" aria-live="polite">
      <div className="ai-overlay-card">
        <b>AI가 비슷한 새 문제를 만드는 중</b>
        <div className="pbar"><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
        <span className="muted">{done} / {total} · 문제당 20~40초, 4개씩 동시에 만들어</span>
      </div>
    </div>
  )
}
