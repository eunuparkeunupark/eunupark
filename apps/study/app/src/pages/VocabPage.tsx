import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import QuestionPreview from '../components/QuestionPreview'
import { useApp } from '../lib/app'
import { drillItems, lookupBuiltin, lookupDefinition, sameWord } from '../lib/vocab'
import type { DrillSave, MyWord, Question } from '../lib/types'

type Tab = 'drill' | 'words'

export default function VocabPage() {
  const nav = useNavigate()
  const { store, words, saveWords, bankById } = useApp()
  const [tab, setTab] = useState<Tab>(() => (sessionStorage.getItem('ws-vocab-tab') as Tab) || 'drill')
  useEffect(() => { try { sessionStorage.setItem('ws-vocab-tab', tab) } catch { /* ignore */ } }, [tab])

  // ---------- drill iframe bridge ----------
  const frame = useRef<HTMLIFrameElement>(null)
  const drillReady = useRef(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const pending = useRef<DrillSave | null>(null)
  const items = useMemo(() => drillItems(words), [words])
  const itemsRef = useRef(items); itemsRef.current = items

  useEffect(() => {
    if (!store) return
    const flush = () => { if (pending.current) { store.saveDrill(pending.current); pending.current = null } }
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== location.origin || !e.data || e.source !== frame.current?.contentWindow) return
      if (e.data.type === 'ws-drill-ready') {
        const saved = await store.getDrill()
        drillReady.current = true
        frame.current?.contentWindow?.postMessage({ type: 'ws-drill-init', my: itemsRef.current, excluded: saved.excluded, session: saved.session }, location.origin)
      } else if (e.data.type === 'ws-drill-save') {
        pending.current = { excluded: e.data.excluded ?? [], session: e.data.session ?? null }
        clearTimeout(saveTimer.current); saveTimer.current = window.setTimeout(flush, 1200)
      }
    }
    window.addEventListener('message', onMsg)
    window.addEventListener('beforeunload', flush)
    return () => { window.removeEventListener('message', onMsg); window.removeEventListener('beforeunload', flush); clearTimeout(saveTimer.current); flush() }
  }, [store])

  useEffect(() => {
    if (drillReady.current) frame.current?.contentWindow?.postMessage({ type: 'ws-drill-my', my: items }, location.origin)
  }, [items])

  return (
    <div className="vocab-page">
      <div className="vocab-top">
        <Logo size="sm" onClick={() => nav('/')} />
        <div className="vocab-tabs">
          <button className={`pill ${tab === 'drill' ? 'on' : ''}`} onClick={() => setTab('drill')}>단어 드릴</button>
          <button className={`pill ${tab === 'words' ? 'on' : ''}`} onClick={() => setTab('words')}>내 단어장 <span className="cnt">{words.length}</span></button>
        </div>
      </div>
      <iframe ref={frame} src="/vocab/drill.html" title="SAT Vocab Drill" className="drill-frame" style={{ display: tab === 'drill' ? 'block' : 'none' }} />
      {tab === 'words' && <WordList words={words} saveWords={saveWords} bankById={bankById} />}
    </div>
  )
}

function WordList({ words, saveWords, bankById }: { words: MyWord[]; saveWords: ReturnType<typeof useApp>['saveWords']; bankById: Map<string, Question> }) {
  const [q, setQ] = useState('')
  const [nw, setNw] = useState('')
  const [nm, setNm] = useState('')
  const [preview, setPreview] = useState<Question | null>(null)
  const [onlyMissing, setOnlyMissing] = useState(false)
  const list = words.filter(w => (!q || (w.w + ' ' + (w.m || '') + ' ' + (w.def || '')).toLowerCase().includes(q.toLowerCase())) && (!onlyMissing || !w.m))
  const missing = words.filter(w => !w.m && !w.def).length

  const update = (at: number, w0: string, patch: Partial<MyWord>) => saveWords(cur => cur.map(w => (w.at === at && w.w === w0 ? { ...w, ...patch } : w)))
  const remove = (w: MyWord) => { if (confirm(`“${w.w}” 삭제할까?`)) saveWords(cur => cur.filter(x => !(x.at === w.at && x.w === w.w))) }

  async function addManual() {
    const w = nw.trim(); if (!w) return
    if (words.some(x => sameWord(x.w, w))) { alert('이미 단어장에 있어'); return }
    const hit = await lookupBuiltin(w)
    const entry: MyWord = { w, m: nm.trim() || hit?.m, s: hit?.s, at: Date.now() }
    await saveWords(cur => [entry, ...cur]); setNw(''); setNm('')
    if (!entry.m) { const def = await lookupDefinition(w); if (def) update(entry.at, entry.w, { def }) }
  }

  const hl = (ctx: string, w: string) => {
    const i = ctx.toLowerCase().indexOf(w.toLowerCase())
    if (i < 0) return ctx
    return <>{ctx.slice(0, i)}<mark>{ctx.slice(i, i + w.length)}</mark>{ctx.slice(i + w.length)}</>
  }

  return (
    <div className="words-wrap">
      <div className="card words-head">
        <div className="words-add">
          <input placeholder="단어 직접 추가" value={nw} onChange={e => setNw(e.target.value)} onKeyDown={e => e.key === 'Enter' && addManual()} />
          <input placeholder="뜻 (비우면 자동)" value={nm} onChange={e => setNm(e.target.value)} onKeyDown={e => e.key === 'Enter' && addManual()} />
          <button className="pill on" onClick={addManual}>추가</button>
        </div>
        <div className="words-tools">
          <input className="search" placeholder="검색" value={q} onChange={e => setQ(e.target.value)} />
          <label><input type="checkbox" checked={onlyMissing} onChange={e => setOnlyMissing(e.target.checked)} /> 한국어 뜻 없는 것만</label>
        </div>
        <p className="muted small">시험이나 해설 화면에서 모르는 단어를 드래그하면 <b>＋ 단어장</b> 버튼이 떠. SAT 단어 목록에 있으면 뜻이 자동으로 들어가고, 없으면 영영 뜻을 찾아와. 뜻이 있는 단어만 드릴의 <b>내 단어장</b> 세트에 나와.{missing > 0 && <> 뜻이 하나도 없는 단어 <b>{missing}개</b>는 드릴에서 빠져.</>}</p>
      </div>
      {list.length === 0 && <div className="card muted center">{words.length === 0 ? '아직 단어가 없어. 문제를 풀다가 모르는 단어를 드래그해봐.' : '검색 결과가 없어.'}</div>}
      <div className="words-list">
        {list.map(w => (
          <div key={w.at + w.w} className="card word-card">
            <div className="wc-top">
              <span className="wc-word">{w.w}</span>
              <input className="wc-m" placeholder="뜻 입력" defaultValue={w.m || ''} onBlur={e => { const v = e.target.value.trim(); if (v !== (w.m || '')) update(w.at, w.w, { m: v || undefined }) }} />
              <button className="x" title="삭제" onClick={() => remove(w)}>×</button>
            </div>
            {w.s && <div className="wc-syn">유사어: {w.s}</div>}
            {w.def && <div className="wc-def">{w.def}</div>}
            {w.ctx && <div className="wc-ctx">“{hl(w.ctx, w.w)}”</div>}
            <div className="wc-meta">
              {new Date(w.at).toLocaleDateString('ko-KR')}
              {w.qid && bankById.get(w.qid) && <> · <button className="link" onClick={() => setPreview(bankById.get(w.qid!)!)}>{w.qid}</button></>}
              {!w.def && !w.m && !w.w.includes(' ') && <> · <button className="link" onClick={async () => { const def = await lookupDefinition(w.w); if (def) update(w.at, w.w, { def }); else alert('사전에서 못 찾았어') }}>영영 뜻 찾기</button></>}
            </div>
          </div>
        ))}
      </div>
      {preview && <QuestionPreview q={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}
