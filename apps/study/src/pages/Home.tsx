import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useApp } from '../lib/app'
import FsButton from '../components/FsButton'
import PlanCard from '../components/PlanCard'

export default function Home() {
  const nav = useNavigate()
  return (
    <div className="home">
      <Account />
      <FsButton className="fs-home" />
      <div className="home-center">
        <Logo />
        <div className="home-buttons">
          <button className="home-card" onClick={() => nav('/test/new')}>
            <span className="hc-ico">✎</span><b>Test</b><span>Bluebook 스타일 모의고사 · 오답노트 · 분석</span>
          </button>
          <button className="home-card" onClick={() => nav('/words/new')}>
            <span className="hc-ico">Aa</span><b>Words</b><span>SAT 단어장 · 내 단어 · 단어 퀴즈</span>
          </button>
        </div>
        <PlanCard />
      </div>
    </div>
  )
}

/** Signed-in Google account in the top-right corner (click for email / sign out). */
export function Account({ inline }: { inline?: boolean }) {
  const { mode, user, signOut } = useApp()
  const [open, setOpen] = useState(false)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [open])
  const initial = (user?.name || '?').trim().charAt(0).toUpperCase()
  return (
    <div className={`account ${inline ? 'inline' : ''}`} onClick={e => e.stopPropagation()}>
      <button className="avatar" onClick={() => setOpen(!open)} title={user?.email}>
        {user?.photo && !broken ? <img src={user.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : <span>{initial}</span>}
      </button>
      {open && (
        <div className="account-pop">
          <b>{user?.name}</b>
          <span className="muted">{mode === 'firebase' ? user?.email : '로컬 모드 (이 브라우저에만 저장)'}</span>
          {mode === 'firebase' && <button className="btn sm" onClick={() => signOut()}>로그아웃</button>}
        </div>
      )}
    </div>
  )
}
