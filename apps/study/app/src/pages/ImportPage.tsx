import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { useApp } from '../lib/app'
import type { Question } from '../lib/types'

export default function ImportPage() {
  const nav = useNavigate()
  const { store, bank, refresh } = useApp()
  const [pending, setPending] = useState<Question[] | null>(null)
  const [log, setLog] = useState('')
  const [busy, setBusy] = useState(false)

  async function onFiles(files: FileList | null) {
    if (!files) return
    const all: Question[] = []
    for (const f of Array.from(files)) {
      try {
        const data = JSON.parse(await f.text())
        const qs: Question[] = Array.isArray(data) ? data : data.questions
        if (!Array.isArray(qs)) throw new Error('questions 배열이 없음')
        all.push(...qs)
      } catch (e) { setLog(`${f.name}: 읽기 실패 (${(e as Error).message})`); return }
    }
    setPending(all); setLog('')
  }

  async function doImport() {
    if (!store || !pending) return
    setBusy(true)
    try {
      await store.importBank(pending, m => setLog(m))
      await refresh()
      setLog(`${pending.length}문제 가져오기 완료`)
      setPending(null)
    } catch (e) { setLog('실패: ' + (e as Error).message) }
    setBusy(false)
  }

  const summary = (qs: Question[]) => {
    const m = new Map<string, number>()
    qs.forEach(q => m.set(`${q.domain} · ${q.skill}`, (m.get(`${q.domain} · ${q.skill}`) ?? 0) + 1))
    return [...m.entries()].sort()
  }
  const newCount = pending ? pending.filter(q => !bank.some(b => b.id === q.id)).length : 0

  return (
    <div className="detail">
      <div className="topbar"><Logo size="sm" onClick={() => nav('/')} /></div>
      <div className="detail-wrap narrow">
        <div className="card">
          <h3>문제 가져오기</h3>
          <p className="muted">Question Bank PDF를 <code>tools/parse_qb.py</code>로 변환한 <b>JSON 파일</b>을 올려줘. 같은 ID는 덮어써.</p>
          <input type="file" accept=".json,application/json" multiple onChange={e => onFiles(e.target.files)} />
          {pending && (
            <div className="import-sum">
              <p><b>{pending.length}</b>문제 (새 문제 {newCount}개)</p>
              <ul>{summary(pending).map(([k, n]) => <li key={k}>{k}: {n}</li>)}</ul>
              <button className="pill on" disabled={busy} onClick={doImport}>가져오기</button>
            </div>
          )}
          {log && <p className="log">{log}</p>}
        </div>
        <div className="card">
          <h3>현재 문제은행 · {bank.length}문제</h3>
          <ul className="muted">{summary(bank).map(([k, n]) => <li key={k}>{k}: {n}</li>)}</ul>
          {bank.length > 0 && (
            <button className="pill ghost" disabled={busy} onClick={async () => {
              if (!confirm('문제은행을 비울까? 기록은 남지만 문제 내용은 다시 가져와야 보여.')) return
              setBusy(true); await store!.clearBank(); await refresh(); setBusy(false)
            }}>문제은행 비우기</button>
          )}
        </div>
      </div>
    </div>
  )
}
