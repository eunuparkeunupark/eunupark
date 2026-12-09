import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { useApp } from './lib/app'
import { t } from './wae/wae-lang.js'
import Logo from './components/Logo'
import Home from './pages/Home'
import NewTest from './pages/NewTest'
import TestRunner from './pages/TestRunner'
import Records from './pages/Records'
import Analysis from './pages/Analysis'
import Coach from './pages/Coach'
import Tips from './pages/Tips'
import ReviewSet from './pages/ReviewSet'
import RecordDetail from './pages/RecordDetail'
import ImportPage from './pages/ImportPage'
import WordsNew from './pages/WordsNew'
import WordsQuiz from './pages/WordsQuiz'
import WordsResult from './pages/WordsResult'
import WordsRecords from './pages/WordsRecords'
import WordsAnalysis from './pages/WordsAnalysis'
import NotesAll from './pages/NotesAll'
import WrongAll from './pages/WrongAll'
import PlanBadge from './components/PlanBadge'
import VocabSelect from './components/VocabSelect'

export default function App() {
  const { mode, user, authReady, allowed, ready, signIn, signOut } = useApp()
  if (!authReady) return <div className="center-screen"><Logo /></div>
  if (mode === 'firebase' && !user)
    return (
      <div className="center-screen">
        <Logo />
        <button className="pill pill-lg" onClick={() => signIn()}>{t('login')}</button>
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
    <PlanBadge />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/test" element={<Navigate to="/test/new" replace />} />
      <Route path="/test/new" element={<NewTest />} />
      <Route path="/test/records" element={<Records />} />
      <Route path="/test/notes" element={<NotesAll />} />
      <Route path="/test/wrong" element={<WrongAll />} />
      <Route path="/test/analysis" element={<Analysis />} />
      <Route path="/test/coach" element={<Coach />} />
      <Route path="/test/tips" element={<Tips />} />
      <Route path="/test/review" element={<ReviewSet />} />
      <Route path="/test/records/:id" element={<RecordDetail />} />
      <Route path="/test/run/:id" element={<TestRunner />} />
      <Route path="/words" element={<Navigate to="/words/new" replace />} />
      <Route path="/words/new" element={<WordsNew />} />
      <Route path="/words/records" element={<WordsRecords />} />
      <Route path="/words/analysis" element={<WordsAnalysis />} />
      <Route path="/words/records/:id" element={<WordsResult />} />
      <Route path="/words/quiz/:id" element={<WordsQuiz />} />
      <Route path="/import" element={<ImportPage />} />
      {/* old addresses */}
      <Route path="/new" element={<Navigate to="/test/new" replace />} />
      <Route path="/records" element={<Navigate to="/test/records" replace />} />
      <Route path="/records/:id" element={<OldRecord />} />
      <Route path="/vocab" element={<Navigate to="/words/new" replace />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
    </>
  )
}

function OldRecord() { const { id } = useParams(); return <Navigate to={`/test/records/${id}`} replace /> }
