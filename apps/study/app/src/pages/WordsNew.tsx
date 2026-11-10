import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import SideArrows from '../components/SideArrows'
import { useApp } from '../lib/app'
import { applyEdits, DECK_LABEL, loadWordData, myItems, newSession, TIER_LABEL, wordStatus, type DeckId, type WordData, type WordItem } from '../lib/words'

type WStatus = 'unsolved' | 'solved' | 'wrong'
const WSTATUS: [WStatus, string][] = [['unsolved', '안푼거'], ['solved', '푼거'], ['wrong', '틀린거']]

const PER = 20
const TIERS = [{ t: 1, label: 'Important' }, { t: 2, label: 'Normal' }, { t: 3, label: 'Less Important' }]

export default function WordsNew() {
  const nav = useNavigate()
  const { store, words, saveWords, bankById, wordEdits, saveWordEdits } = useApp()
  const [data, setData] = useState<WordData | null>(null)
  const [err, setErr] = useState('')
  const [deck, setDeck] = useState<DeckId>('rw')
  const [tiers, setTiers] = useState<Set<number>>(new Set())
  const [groups, setGroups] = useState<Set<string>>(new Set())   // versions (rw) or categories (math/conv)
  const [openG, setOpenG] = useState(false)
  const [size, setSize] = useState(25)
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState(false)
  // 20 equal rows sized to the card (blank rows on a short page)
  const fillRef = useRef<HTMLDivElement>(null)
  const [rowH, setRowH] = useState<number | undefined>(undefined)
  useEffect(() => {
    const el = fillRef.current; if (!el) return
    const calc = () => { const h = (el.clientHeight - 2) / PER; setRowH(h >= 26 ? Math.floor(h * 10) / 10 : undefined) }
    const ro = new ResizeObserver(calc); ro.observe(el); calc()
    return () => ro.disconnect()
  }, [])
  const [status, setStatus] = useState<Set<WStatus>>(new Set())
  const [wst, setWst] = useState<Map<string, boolean>>(new Map())

  useEffect(() => { loadWordData().then(setData).catch(() => setErr('단어 데이터를 불러오지 못했어.')) }, [])
  // ← / → flip pages (unless you're typing)
  const pageRef = useRef({ cur: 1, pages: 1 })
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
      if (e.key === 'ArrowRight') setPage(Math.min(pageRef.current.pages, pageRef.current.cur + 1))
      if (e.key === 'ArrowLeft') setPage(Math.max(1, pageRef.current.cur - 1))
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  const loadStatus = () => { if (store) Promise.all([store.listVocab(), store.getResetAt()]).then(([l, r]) => setWst(wordStatus(l, r.WORDS ?? 0))) }
  useEffect(loadStatus, [store]) // eslint-disable-line react-hooks/exhaustive-deps
  async function resetWords() {
    if (!store || !confirm(`푼 단어 기록을 초기화할까? 모든 단어가 '안푼거'로 돌아가. (단어 Records는 그대로 남아)`)) return
    const cur = await store.getResetAt()
    await store.saveResetAt({ ...cur, WORDS: Date.now() })
    loadStatus()
  }
  const stOk = (x: WordItem) => {
    if (status.size === 0) return true
    const r = wst.get(x.w.toLowerCase())
    return (status.has('unsolved') && r === undefined) || (status.has('solved') && r !== undefined) || (status.has('wrong') && r === false)
  }

  const myRW = useMemo(() => myItems(words, bankById, 'RW', data?.rw.length ?? 0), [words, bankById, data])
  const myMath = useMemo(() => myItems(words, bankById, 'MATH', data?.math.length ?? 0), [words, bankById, data])
  const mine = deck === 'rw' ? myRW : deck === 'math' ? myMath : []
  const base = useMemo(() => (data && deck !== 'my' ? applyEdits(data[deck], deck, wordEdits) : []), [data, deck, wordEdits])
  const deckItems: WordItem[] = useMemo(() => [...mine, ...base], [base, mine])
  const groupOf = (x: WordItem) => (x.mine ? 'MY' : deck === 'rw' ? 'V' + x.v : x.cat ?? '')
  const groupList = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of deckItems) if (deck !== 'rw' || x.mine || tiers.size === 0 || tiers.has(x.t!)) m.set(groupOf(x), (m.get(groupOf(x)) ?? 0) + 1)
    const arr = [...m.entries()]
    if (deck === 'rw') arr.sort((a, b) => (a[0] === 'MY' ? -1 : b[0] === 'MY' ? 1 : Number(b[0].slice(1)) - Number(a[0].slice(1))))
    else arr.sort((a, b) => (a[0] === 'MY' ? -1 : b[0] === 'MY' ? 1 : 0))
    return arr
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckItems, deck, tiers])

  const filtered = deckItems.filter(x => stOk(x) && (deck !== 'rw' || (x.mine ? tiers.size === 0 : tiers.size === 0 || tiers.has(x.t!))) && (groups.size === 0 || groups.has(groupOf(x))))
  const usable = filtered.filter(x => x.m)
  const pages = Math.max(1, Math.ceil(filtered.length / PER))
  const cur = Math.min(page, pages)
  pageRef.current = { cur, pages }
  const rows = deck === 'rw' ? [...filtered].sort((a, b) => (Number(!!b.mine) - Number(!!a.mine)) || ((b.v ?? 0) - (a.v ?? 0)) || (b.n! - a.n!)) : filtered
  const pageRows = rows.slice((cur - 1) * PER, cur * PER)

  const pickDeck = (d: DeckId) => { setDeck(d); setGroups(new Set()); setTiers(new Set()); setPage(1) }
  const toggle = <T,>(s: Set<T>, v: T, set: (x: Set<T>) => void) => { const n = new Set(s); n.has(v) ? n.delete(v) : n.add(v); set(n); setPage(1) }
  const scope = groups.size === 0 ? 'ALL' : [...groups].join('+')
  const count = (d: DeckId) => (d === 'my' ? 0 : (data ? applyEdits(data[d], d, wordEdits).length : 0) + (d === 'rw' ? myRW.length : d === 'math' ? myMath.length : 0))

  async function start() {
    if (!store || usable.length === 0) return
    setBusy(true)
    const all = await store.listVocab()
    const no = all.reduce((m, s) => Math.max(m, s.no || 0), 0) + 1
    const pickFrom = size > 0 ? [...usable].sort(() => Math.random() - 0.5).slice(0, size) : usable
    const s = newSession(no, deck, scope, [...tiers], pickFrom)
    await store.saveVocab(s)
    nav('/words/quiz/' + s.id)
  }

  // editing one of your own words (identified by its `at` timestamp): English + Korean, or delete
  const [editAt, setEditAt] = useState<number | null>(null)
  const [dw, setDw] = useState('')
  const [dm, setDm] = useState('')
  const startEdit = (x: WordItem) => { setEditAt(x.at ?? null); setDw(x.w); setDm(x.m) }
  const saveEdit = () => {
    const w = dw.trim(); if (!w || editAt == null) return
    saveWords(cur => cur.map(x => (x.at === editAt ? { ...x, w, m: dm.trim() || undefined, def: dm.trim() ? undefined : x.def } : x)))
    setEditAt(null)
  }
  const removeMy = (x: WordItem) => { if (confirm(`“${x.w}” 삭제할까?`)) { saveWords(cur => cur.filter(y => y.at !== x.at)); setEditAt(null) } }
  // 전체 수정: every row on the page becomes editable (built-in rows are saved as your own edits)
  const [editAll, setEditAll] = useState(false)
  const commitRow = (x: WordItem, patch: { w?: string; m?: string }) => {
    const w = patch.w !== undefined ? patch.w.trim() : undefined
    if (w === '') return
    if (x.mine) saveWords(cur => cur.map(y => (y.at === x.at ? { ...y, ...(w !== undefined ? { w } : {}), ...(patch.m !== undefined ? { m: patch.m.trim() || undefined } : {}) } : y)))
    else saveWordEdits(cur => ({ ...cur, [`${deck}-${x.n}`]: { ...cur[`${deck}-${x.n}`], ...(w !== undefined ? { w } : {}), ...(patch.m !== undefined ? { m: patch.m.trim() } : {}) } }))
  }
  const deleteRow = (x: WordItem) => {
    if (!confirm(`“${x.w}” 삭제할까?`)) return
    if (x.mine) saveWords(cur => cur.filter(y => y.at !== x.at))
    else saveWordEdits(cur => ({ ...cur, [`${deck}-${x.n}`]: { del: true } }))
  }
  const editCount = Object.keys(wordEdits).filter(k => k.startsWith(deck + '-')).length
  const resetEdits = () => { if (confirm(`이 단어장(${DECK_LABEL[deck]})에서 바꾼 것 ${editCount}개를 원래대로 되돌릴까?`)) saveWordEdits(cur => Object.fromEntries(Object.entries(cur).filter(([k]) => !k.startsWith(deck + '-')))) }
  const editKeys = (e: React.KeyboardEvent) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditAt(null) }

  return (
    <div className="words-page">
      <TopNav section="words" active="new" />
      <div className="words-grid">
        <div className="words-left">
          <div className="wtable-holder">
          <div className="card wtable-card pg-card">
            <SideArrows page={cur} pages={pages} onPage={setPage} />
            {err && <div className="error">{err}</div>}
            <div className="wfill" ref={fillRef} style={rowH ? ({ ['--row-h' as string]: rowH + 'px' }) : undefined}>
            <table className={`wtable fixed ${deck === 'rw' ? 'rw' : 'cat'}`}>
              {deck === 'rw'
                ? <colgroup><col className="w-v" /><col className="w-n" /><col className="w-p" /><col className="w-w" /><col />{(mine.length > 0 || editAll) && <col className="w-x" />}</colgroup>
                : <colgroup><col className="w-cat" /><col className="w-n" /><col className="w-w" /><col />{(mine.length > 0 || editAll) && <col className="w-x" />}</colgroup>}
              <tbody>
                {pageRows.map(x => (
                  <tr key={(x.mine ? 'm' + x.at : 'b' + x.n) + (editAll ? 'e' : '')}>
                    {x.mine ? <><td className="c-v my-tag">MY</td><td className="c-n">{x.n}</td>{deck === 'rw' && <td className="c-p" />}</>
                      : deck === 'rw' ? <><td className="c-v">V{x.v}</td><td className="c-n">{x.n}</td><td className="c-p">{x.p}</td></>
                      : <><td className="c-cat">{x.cat}</td><td className="c-n">{x.n}</td></>}
                    {editAll ? (
                      <>
                        <td className="c-w"><input className="my-m w" defaultValue={x.w} onBlur={e => { if (e.target.value.trim() !== x.w) commitRow(x, { w: e.target.value }) }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} /></td>
                        <td className="c-m"><input className="my-m" defaultValue={x.m} placeholder="한글 뜻" onBlur={e => { if (e.target.value.trim() !== x.m) commitRow(x, { m: e.target.value }) }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} /></td>
                        <td className="c-x"><button className="row-btn del" onClick={() => deleteRow(x)}>삭제</button></td>
                      </>
                    ) : x.mine && x.at === editAt ? (
                      <>
                        <td className="c-w"><input className="my-m w" autoFocus value={dw} onChange={e => setDw(e.target.value)} onKeyDown={editKeys} placeholder="English" /></td>
                        <td className="c-m"><input className="my-m" value={dm} onChange={e => setDm(e.target.value)} onKeyDown={editKeys} placeholder="한글 뜻" /></td>
                        <td className="c-x edit"><button className="row-btn ok" onClick={saveEdit}>저장</button><button className="row-btn del" onClick={() => removeMy(x)}>삭제</button></td>
                      </>
                    ) : (
                      <>
                        <td className="c-w">{x.w}{wst.has(x.w.toLowerCase()) && <span className={`dot ${wst.get(x.w.toLowerCase()) ? 'ok' : 'bad'}`} title={wst.get(x.w.toLowerCase()) ? '최근에 맞음' : '최근에 틀림'} />}</td>
                        <td className="c-m" title={x.m}>{x.m || (x.mine ? <span className="muted">뜻 없음</span> : '')}</td>
                        {x.mine ? <td className="c-x"><button className="row-btn" onClick={() => startEdit(x)}>수정</button></td> : mine.length > 0 && <td className="c-x" />}
                      </>
                    )}
                  </tr>
                ))}
                {pageRows.length === 0 && <tr><td className="empty" colSpan={6}>{data ? '조건에 맞는 단어가 없어.' : '불러오는 중…'}</td></tr>}
                {Array.from({ length: Math.max(0, PER - Math.max(pageRows.length, 1)) }, (_, k) => (
                  <tr key={'b' + k} className="blank"><td colSpan={6}>&nbsp;</td></tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
          </div>
          <div className="card wpager with-side">
            <div className="wpager-side">{editAll && editCount > 0 && <button className="link" onClick={resetEdits}>바꾼 것 되돌리기 · {editCount}</button>}</div>
            <Pagination page={cur} pages={pages} onPage={setPage} />
            <div className="wpager-side r"><button className={`btn sm ${editAll ? 'primary' : ''}`} onClick={() => { setEditAll(!editAll); setEditAt(null) }}>{editAll ? '수정 완료' : '✎ 전체 수정'}</button></div>
          </div>
        </div>

        <div className="card words-right">
          <div className="pillgroup wstatus">
            {WSTATUS.map(([k, label]) => (
              <button key={k} className={`pill ${status.has(k) ? 'on' : ''}`} onClick={() => { setStatus(status.has(k) ? new Set() : new Set([k])); setPage(1) }}>{label}</button>
            ))}
          </div>
          <button className="link reset-link" onClick={resetWords}>푼 단어 초기화 · {wst.size}개</button>
          {deck === 'rw' && (
            <div className="tier-btns">
              {TIERS.map(({ t, label }) => (
                <button key={t} className={`pill ${tiers.has(t) ? 'on' : ''}`} onClick={() => toggle(tiers, t, setTiers)}>{label}</button>
              ))}
            </div>
          )}
          <div className="deck-btns">
            {(['rw', 'math', 'conv'] as DeckId[]).map(d => (
              <button key={d} className={`pill ${deck === d ? 'on' : ''}`} onClick={() => pickDeck(d)}>
                {DECK_LABEL[d]} <span className="bar">|</span> {count(d)}
              </button>
            ))}
          </div>
          {(
            <div className={`ver-box ${openG ? 'open' : ''}`}>
              <button className="ver-head" onClick={() => setOpenG(!openG)}>
                <span>{groups.size === 0 ? 'ALL' : scope.length > 18 ? `${groups.size}개 선택` : scope} <span className="bar">|</span> {filtered.length}</span>
                <span className="caret">{openG ? '▼' : '▲'}</span>
              </button>
              {openG && (
                <div className="ver-chips">
                  <button className={`vchip ${groups.size === 0 ? 'on' : ''}`} onClick={() => { setGroups(new Set()); setPage(1) }}>ALL</button>
                  {groupList.map(([g, n]) => (
                    <button key={g} className={`vchip ${groups.has(g) ? 'on' : ''}`} onClick={() => toggle(groups, g, setGroups)}>
                      <b>{g}</b> <span className="bar">|</span> {n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="size-row">
            {[25, 50, 100, 0].map(n => <button key={n} className={`vchip ${size === n ? 'on' : ''}`} onClick={() => setSize(n)}>{n === 0 ? '전부' : n + '개'}</button>)}
          </div>
          <div className="muted small center-text">{usable.length}개 중 {size > 0 ? Math.min(size, usable.length) : usable.length}개{deck === 'rw' && tiers.size > 0 ? ` · ${[...tiers].map(t => TIER_LABEL[t]).join(', ')}` : ''}</div>
          <button className="pill start" disabled={busy || usable.length === 0} onClick={start}>Start</button>
        </div>
      </div>
    </div>
  )
}
