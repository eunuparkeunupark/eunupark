import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useApp } from '../lib/app'

export default function Home() {
  const nav = useNavigate()
  const { bank, mode, user, signOut } = useApp()
  return (
    <div className="home">
      <Logo />
      <div className="home-buttons">
        <button className="pill pill-lg" onClick={() => nav('/new')}>New Test</button>
        <button className="pill pill-lg" onClick={() => nav('/records')}>Record</button>
        <button className="pill pill-lg" onClick={() => nav('/vocab')}>단어장</button>
      </div>
      <div className="home-foot">
        <span>문제 {bank.length.toLocaleString()}개</span>
        <span className="sep">|</span>
        <button className="link" onClick={() => nav('/import')}>문제 가져오기</button>
        {mode === 'firebase' ? (
          <>
            <span className="sep">|</span>
            <span>{user?.email}</span>
            <button className="link" onClick={() => signOut()}>로그아웃</button>
          </>
        ) : (
          <>
            <span className="sep">|</span>
            <span className="warn">로컬 모드 (이 브라우저에만 저장)</span>
          </>
        )}
      </div>
    </div>
  )
}
