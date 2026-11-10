/** Page-flip arrows pinned inside the left/right edges of a table card (put in a `.pg-card`). */
export default function SideArrows({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  const tri = (d: 'l' | 'r') => (
    <svg viewBox="0 0 16 28" aria-hidden="true"><polygon points={d === 'l' ? '16,0 0,14 16,28' : '0,0 16,14 0,28'} /></svg>
  )
  return (
    <>
      <button className="pg-arrow left" disabled={page <= 1} onClick={() => onPage(page - 1)} title="이전 장 (←)" aria-label="이전 장">{tri('l')}</button>
      <button className="pg-arrow right" disabled={page >= pages} onClick={() => onPage(page + 1)} title="다음 장 (→)" aria-label="다음 장">{tri('r')}</button>
    </>
  )
}
