import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useApp } from '../lib/app'
import { onWaeLang, t, waeLang } from '../wae/wae-lang.js'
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

/** 오른쪽 위 프로필(공통 규격). 누르면 Sign out. */
export function Account({ inline }: { inline?: boolean }) {
  const { mode, user, signOut } = useApp()
  const [, setLang] = useState(waeLang())
  useEffect(() => onWaeLang(setLang), [])
  const [open, setOpen] = useState(false)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('click', close)
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('click', close); window.removeEventListener('keydown', key) }
  }, [open])
  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase()
  return (
    <div className={`account w-profile ${inline ? 'inline' : ''}`} onClick={e => e.stopPropagation()}>
      <button className="w-avatar" aria-label="Account" aria-expanded={open} onClick={() => setOpen(!open)}>
        {user?.photo && !broken ? <img src={user.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} /> : <span>{initial}</span>}
      </button>
      {open && mode === 'firebase' && (
        <div className="w-menu" role="menu">
          <a role="menuitem" href="https://eunupark.com/settings">{t('settings')}</a>
          <button role="menuitem" data-signout="" onClick={() => { setOpen(false); signOut() }}>{t('signOut')}</button>
          {(window as unknown as { __waeUser?: { admin?: boolean } }).__waeUser?.admin && (
            <a role="menuitem" className="w-admin" href="https://eunupark.com/admin">{t('admin')}</a>
          )}
        </div>
      )}
    </div>
  )
}
