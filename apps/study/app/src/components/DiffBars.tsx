import { diffRank } from '../lib/blueprint'
export default function DiffBars({ d }: { d: string }) {
  const n = diffRank(d) + 1
  return (
    <span className="diffbars" title={d}>
      {[0, 1, 2].map(i => <i key={i} className={i < n ? 'on' : ''} />)}
    </span>
  )
}
