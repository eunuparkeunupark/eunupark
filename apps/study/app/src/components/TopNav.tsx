import { useNavigate } from 'react-router-dom'
import Logo from './Logo'

/** Top bar: NEW / RECORDS switch on the left, logo (→ home) in the middle. */
export default function TopNav({ section, active }: { section: 'test' | 'words'; active?: 'new' | 'records' }) {
  const nav = useNavigate()
  const base = section === 'test' ? '' : '/words'
  return (
    <div className="topnav">
      <div className="topnav-left">
        <button className={`pill nav-pill ${active === 'new' ? 'on' : ''}`} onClick={() => nav(section === 'test' ? '/new' : '/words')}>NEW</button>
        <button className={`pill nav-pill ${active === 'records' ? 'on' : ''}`} onClick={() => nav(base + '/records')}>RECORDS</button>
      </div>
      <Logo size="sm" onClick={() => nav('/')} />
      <div className="topnav-right" />
    </div>
  )
}
