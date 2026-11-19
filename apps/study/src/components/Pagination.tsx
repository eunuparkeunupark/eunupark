export default function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  const nums: (number | '…')[] = []
  for (let i = 1; i <= pages; i++) {
    if (i <= 1 || i > pages - 1 || Math.abs(i - page) <= 1 || (page <= 3 && i <= 4)) nums.push(i)
    else if (nums[nums.length - 1] !== '…') nums.push('…')
  }
  return (
    <div className="pagination">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>‹</button>
      {nums.map((n, i) => n === '…' ? <span key={'e' + i} className="ell">…</span> : (
        <button key={n} className={n === page ? 'on' : ''} onClick={() => onPage(n)}>{n}</button>
      ))}
      <button disabled={page >= pages} onClick={() => onPage(page + 1)}>›</button>
    </div>
  )
}
