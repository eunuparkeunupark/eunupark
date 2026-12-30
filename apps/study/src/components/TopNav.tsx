import { useNavigate } from 'react-router-dom'
import Logo from './Logo'
import { Account } from '../pages/Home'
import FsButton from './FsButton'

type Tab = 'new' | 'records' | 'analysis' | 'tips'
const TABS: Record<'test' | 'words', [Tab, string][]> = {
  test: [['new', 'New'], ['records', 'Records'], ['analysis', 'Analysis'], ['tips', 'Tip']],
  words: [['new', 'New'], ['records', 'Records'], ['analysis', 'Analysis']],
}

/** Top bar: logo (→ home) + TEST/WORDS switch on the left, page tabs in the middle, upload + account on the right. */
export default function TopNav({ section, active, noFs }: { section: 'test' | 'words'; active?: Tab; noFs?: boolean }) {
  const nav = useNavigate()
  return (
    <header className="topnav">
      <div className="topnav-left">
        <Logo size="sm" onClick={() => nav('/')} />
        <div className="seg area-seg w-slide">
          <button className={section === 'test' ? 'on' : ''} onClick={() => nav('/test/new')}>Test</button>
          <button className={section === 'words' ? 'on' : ''} onClick={() => nav('/words/new')}>Words</button>
        </div>
      </div>
      <nav className="tabs w-slide">
        {TABS[section].map(([k, label]) => (
          <button key={k} className={`tab ${active === k ? 'on' : ''}`} onClick={() => nav(`/${section}/${k}`)}>{label}</button>
        ))}
      </nav>
      <div className="topnav-right">
        {section === 'test' && <button className="btn ghost sm" onClick={() => nav('/import')}>Upload</button>}
        {!noFs && <FsButton />}
        <Account inline />
      </div>
    </header>
  )
}
