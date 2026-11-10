import { useNavigate } from 'react-router-dom'
import Logo from './Logo'

/** Top bar: NEW / RECORDS switch on the left, logo (→ home) in the middle. */
export default function TopNav({ section, active }: { section: 'test' | 'words'; active?: 'new' | 'records' }) {
  const nav = useNavigate()
  return (
    <div className="topnav">
      <div className="topnav-left">
        <button className={`pill nav-pill ${active === 'new' ? 'on' : ''}`} onClick={() => nav(`/${section}/new`)}>NEW</button>
        <button className={`pill nav-pill ${active === 'records' ? 'on' : ''}`} onClick={() => nav(`/${section}/records`)}>RECORDS</button>
      </div>
      <Logo size="sm" onClick={() => nav('/')} />
      <div className="topnav-right">{section === 'test' && <button className="link import-link" onClick={() => nav('/import')}>문제 가져오기</button>}</div>
    </div>
  )
}
