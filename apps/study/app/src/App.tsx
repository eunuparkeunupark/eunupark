import { Navigate, Route, Routes } from 'react-router-dom'
import { useApp } from './lib/app'
import Logo from './components/Logo'
import Home from './pages/Home'
import NewTest from './pages/NewTest'
import TestRunner from './pages/TestRunner'
import Records from './pages/Records'
import RecordDetail from './pages/RecordDetail'
import ImportPage from './pages/ImportPage'
import WordsNew from './pages/WordsNew'
import WordsQuiz from './pages/WordsQuiz'
import WordsResult from './pages/WordsResult'
import WordsRecords from './pages/WordsRecords'
import VocabSelect from './components/VocabSelect'

export default function App() {
  const { mode, user, authReady, allowed, ready, signIn, signOut } = useApp()
  if (!authReady) return <div className="center-screen"><Logo /></div>
  if (mode === 'firebase' && !user)
    return (
      <div className="center-screen">
        <Logo />
        <button className="pill pill-lg" onClick={() => signIn()}>Google로 로그인</button>
      </div>
    )
  if (!allowed)
    return (
      <div className="center-screen">
        <Logo />
        <p className="muted">{user?.email} 계정은 접근 권한이 없어.</p>
        <button className="pill" onClick={() => signOut()}>다른 계정으로 로그인</button>
      </div>
    )
  if (!ready) return <div className="center-screen"><Logo /><p className="muted">불러오는 중…</p></div>
  return (
    <>
    <VocabSelect />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/new" element={<NewTest />} />
      <Route path="/test/:id" element={<TestRunner />} />
      <Route path="/records" element={<Records />} />
      <Route path="/records/:id" element={<RecordDetail />} />
      <Route path="/import" element={<ImportPage />} />
      <Route path="/words" element={<WordsNew />} />
      <Route path="/words/records" element={<WordsRecords />} />
      <Route path="/words/records/:id" element={<WordsResult />} />
      <Route path="/words/quiz/:id" element={<WordsQuiz />} />
      <Route path="/vocab" element={<Navigate to="/words" />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
    </>
  )
}
