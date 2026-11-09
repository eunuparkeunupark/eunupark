import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import DiffBars from '../components/DiffBars'
import QuestionPreview from '../components/QuestionPreview'
import { useApp } from '../lib/app'
import {
  buildCustom, buildModule, diffRank, MATH_STRUCTURE, MIX_M1, RW_MODULE, RW_MODULE_MINUTES, RW_STRUCTURE, skillRank, sortOfficial, standardMinutes,
  type CustomRow,
} from '../lib/blueprint'
import { makeAttempt, newModule, nextNo } from '../lib/attempts'
import type { Difficulty, Question, Section, TestKind } from '../lib/types'

type Status = 'unsolved' | 'solved' | 'wrong'
type TimeOpt = 'std' | 'ext' | 'unl' | 'custom'
type SortKey = 'id' | 'difficulty' | 'domain' | 'skill'

const STATUS_LABEL: Record<Status, string> = { unsolved: '안푼거', solved: '푼거', wrong: '틀린거' }

export default function NewTest() {
  const nav = useNavigate()
  const { bank, progress, store } = useApp()

  // ----- left filters -----
  const [status, setStatus] = useState<Set<Status>>(new Set())
  const [section, setSection] = useState<Section>('RW')
  const [diffs, setDiffs] = useState<Set<Difficulty>>(new Set())
  const [openDomain, setOpenDomain] = useState<string | null>(RW_STRUCTURE[0].domain)
  const [skills, setSkills] = useState<Set<string>>(new Set())

  // ----- table -----
  const [sortKey, setSortKey] = useState<SortKey>('skill')
  const [sortDir, setSortDir] = useState<1 | -1>(1)
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState<Question | null>(null)

  // ----- right: test config -----
  const [kind, setKind] = useState<TestKind>('rw')
  const [rows, setRows] = useState<CustomRow[]>([])
  const [timeOpt, setTimeOpt] = useState<TimeOpt>('std')
  const [customMin, setCustomMin] = useState('')
  const [pausable, setPausable] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const structure = section === 'RW' ? RW_STRUCTURE : MATH_STRUCTURE
  const sectionBank = useMemo(() => bank.filter(q => q.section === section), [bank, section])

  const statusOk = (q: Question) => {
    if (status.size === 0) return true
    const p = progress[q.id]
    return (status.has('unsolved') && !p) || (status.has('solved') && !!p) || (status.has('wrong') && !!p && !p.last)
  }
  const baseOk = (q: Question) => statusOk(q) && (diffs.size === 0 || diffs.has(q.difficulty))

  const filtered = useMemo(() => {
    const list = sectionBank.filter(q => baseOk(q) && (skills.size === 0 || skills.has(q.skill)))
    const cmp = (a: Question, b: Question) => {
      let r = 0
      if (sortKey === 'id') r = a.id.localeCompare(b.id)
      else if (sortKey === 'difficulty') r = diffRank(a.difficulty) - diffRank(b.difficulty)
      else if (sortKey === 'domain') r = a.domain.localeCompare(b.domain)
      if (r === 0) r = skillRank(a.skill) - skillRank(b.skill) || diffRank(a.difficulty) - diffRank(b.difficulty)
      return r * sortDir
    }
    return list.sort(cmp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionBank, status, diffs, skills, sortKey, sortDir, progress])

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const curPage = Math.min(page, pages)
  const pageItems = filtered.slice((curPage - 1) * pageSize, curPage * pageSize)

  const toggle = <T,>(set: Set<T>, v: T, setter: (s: Set<T>) => void) => {
    const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); setter(n); setPage(1)
  }

  const sortBy = (k: SortKey) => { if (sortKey === k) setSortDir(d => (d === 1 ? -1 : 1)); else { setSortKey(k); setSortDir(1) } }

  // ----- custom question count -----
  const selectedList = sortOfficial([...selected].map(id => bank.find(q => q.id === id)!).filter(Boolean))
  const customCount = selected.size > 0 ? selected.size : rows.reduce((s, r) => s + (r.count || 0), 0)
  const qCount = kind === 'custom' ? customCount : kind === 'rwhalf' ? 27 : 54
  const modules = kind === 'rw' || kind === 'full' ? 2 : 1
  const stdMin = kind === 'custom' ? standardMinutes(customCount || 1) : RW_MODULE_MINUTES

  const availFor = (r: CustomRow) => sectionBank.filter(q => q.domain === r.domain && (r.skill === '*' || q.skill === r.skill) && baseOk(q)).length

  const addRow = () => {
    const s = [...skills][0]
    const dom = s ? structure.find(d => d.skills.includes(s))!.domain : openDomain ?? structure[0].domain
    setRows([...rows, { domain: dom, skill: s ?? '*', count: 5 }])
  }

  const minutes = (): number | null => {
    if (timeOpt === 'unl') return null
    if (timeOpt === 'ext') return stdMin * 2
    if (timeOpt === 'custom') return Math.max(1, Number(customMin) || stdMin)
    return stdMin
  }

  async function start() {
    if (!store) return
    setMsg('')
    const min = minutes()
    const limit = min == null ? null : min * 60
    const rw = bank.filter(q => q.section === 'RW')
    let mods
    let shortfall = 0
    if (kind === 'custom') {
      let qs: Question[]
      if (selected.size > 0) qs = selectedList
      else {
        const r = buildCustom(sectionBank, rows.filter(r => r.count > 0), [...diffs], progress, statusOk)
        qs = r.questions; shortfall = r.shortfall
      }
      if (qs.length === 0) { setMsg('조건에 맞는 문제가 없어.'); return }
      mods = [newModule('Custom', qs.map(q => q.id), limit)]
    } else {
      const r = buildModule(rw, RW_MODULE, MIX_M1, progress, new Set())
      shortfall = r.shortfall
      if (r.questions.length === 0) { setMsg('문제은행이 비어 있어. 먼저 문제를 가져와줘.'); return }
      mods = [newModule('Module 1', r.questions.map(q => q.id), limit)]
    }
    if (shortfall > 0 && !confirm(`문제은행에 해당 유형이 부족해서 ${shortfall}문제가 빠지거나 같은 도메인 문제로 대체됐어. 그래도 시작할까?`)) return
    setBusy(true)
    const all = await store.listAttempts()
    const tl = timeOpt === 'unl' ? 'Unlimited' : `${min} min${timeOpt === 'ext' ? ' (2x)' : ''}`
    const a = makeAttempt({
      no: nextNo(all), kind, modules: mods, pausable, adaptive: kind === 'rw' || kind === 'full',
      minutesPerModule: min, timeLabel: tl, extended: timeOpt === 'ext',
    })
    await store.saveAttempt(a)
    nav('/test/' + a.id)
  }

  const allOnPage = pageItems.length > 0 && pageItems.every(q => selected.has(q.id))

  // Scale the whole screen up on big monitors and stretch the columns to the window height
  const [view, setView] = useState({ z: 1, h: 900 })
  useEffect(() => {
    const calc = () => {
      const narrow = window.innerWidth < 1100
      const z = narrow ? 1 : Math.min(2, Math.max(1, Math.min(window.innerWidth / 1440, window.innerHeight / 985)))
      setView({ z, h: Math.max(640, window.innerHeight / z - 84) })
    }
    calc(); window.addEventListener('resize', calc)
    return () => window.removeEventListener('resize', calc)
  }, [])

  return (
    <div className="newtest">
      <div className="nt-zoom" style={{ zoom: view.z, ['--nt-h' as string]: `${view.h}px` }}>
      <div className="topbar"><Logo size="sm" onClick={() => nav('/')} /></div>
      <div className="nt-grid">
        {/* ---------------- LEFT: filters ---------------- */}
        <div className="nt-col">
          <div className="card filters col-card">
            <div className="row3">
              {(Object.keys(STATUS_LABEL) as Status[]).map(s => (
                <button key={s} className={`pill ${status.has(s) ? 'on' : ''}`} onClick={() => toggle(status, s, setStatus)}>{STATUS_LABEL[s]}</button>
              ))}
            </div>
            <div className="sep-line" />
            <div className="row2">
              <button className={`pill ${section === 'RW' ? 'on' : ''}`} onClick={() => { setSection('RW'); setSkills(new Set()); setOpenDomain(RW_STRUCTURE[0].domain) }}>R&amp;W</button>
              <button className={`pill ${section === 'MATH' ? 'on' : ''}`} onClick={() => { setSection('MATH'); setSkills(new Set()); setOpenDomain(MATH_STRUCTURE[0].domain) }}>MATH</button>
            </div>
            <div className="row3">
              {(['Easy', 'Medium', 'Hard'] as Difficulty[]).map(d => (
                <button key={d} className={`pill ${diffs.has(d) ? 'on' : ''}`} onClick={() => toggle(diffs, d, setDiffs)}>{d}</button>
              ))}
            </div>
            <div className="domains">
              {structure.map(d => {
                const inDom = sectionBank.filter(q => q.domain === d.domain)
                const match = inDom.filter(baseOk).length
                const open = openDomain === d.domain
                return (
                  <div key={d.domain} className={`domain ${open ? 'open' : ''}`}>
                    <button className="domain-head" onClick={() => setOpenDomain(open ? null : d.domain)}>
                      <span className="dname">{d.domain}</span>
                      <span className="dcount">{match} / {inDom.length}</span>
                      <span className="caret">{open ? '▼' : '▲'}</span>
                    </button>
                    {open && (
                      <div className="skills">
                        {d.skills.map(s => {
                          const n = inDom.filter(q => q.skill === s && baseOk(q)).length
                          return (
                            <button key={s} className={`skill ${skills.has(s) ? 'on' : ''}`} onClick={() => toggle(skills, s, setSkills)}>
                              {s} <span className="scount">{n}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* ---------------- CENTER: table ---------------- */}
        <div className="nt-col">
          <div className="card table-card col-card">
            <div className="tbl-fill">
            <table className="qtable">
              <thead>
                <tr>
                  <th className="cb"><input type="checkbox" checked={allOnPage} onChange={() => {
                    const n = new Set(selected)
                    pageItems.forEach(q => (allOnPage ? n.delete(q.id) : n.add(q.id)))
                    setSelected(n)
                  }} /></th>
                  <th onClick={() => sortBy('id')}>ID # <SortIcon on={sortKey === 'id'} dir={sortDir} /></th>
                  <th onClick={() => sortBy('difficulty')}>Difficulty <SortIcon on={sortKey === 'difficulty'} dir={sortDir} /></th>
                  <th onClick={() => sortBy('domain')}>Domain <SortIcon on={sortKey === 'domain'} dir={sortDir} /></th>
                  <th onClick={() => sortBy('skill')}>Skill <SortIcon on={sortKey === 'skill'} dir={sortDir} /></th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map(q => {
                  const p = progress[q.id]
                  return (
                    <tr key={q.id} className={selected.has(q.id) ? 'sel' : ''}>
                      <td className="cb"><input type="checkbox" checked={selected.has(q.id)} onChange={() => toggle(selected, q.id, setSelected)} /></td>
                      <td>
                        <button className="qid" onClick={() => setPreview(q)}>{q.id}</button>
                        {p && <span className={`dot ${p.last ? 'ok' : 'bad'}`} title={p.last ? '최근에 맞음' : '최근에 틀림'} />}
                      </td>
                      <td><DiffBars d={q.difficulty} /></td>
                      <td>{q.domain}</td>
                      <td>{q.skill}</td>
                    </tr>
                  )
                })}
                {pageItems.length === 0 && (
                  <tr><td colSpan={5} className="empty">{bank.length === 0 ? '문제은행이 비어 있어. 홈 화면 아래 “문제 가져오기”로 추가해줘.' : '조건에 맞는 문제가 없어.'}</td></tr>
                )}
              </tbody>
            </table>
            </div>
            <div className="pager">
              <div className="view muted">{filtered.length}문제{selected.size > 0 && ` · ${selected.size}개 선택`}</div>
              <Pagination page={curPage} pages={pages} onPage={setPage} />
            </div>
          </div>
        </div>

        {/* ---------------- RIGHT: test builder ---------------- */}
        <div className="nt-col">
          <div className="card builder col-card">
            <div className="row3">
              <button className="pill" disabled title="Math 추가 후 사용 가능">Full TEST</button>
              <button className={`pill ${kind === 'rw' ? 'on' : ''}`} onClick={() => setKind('rw')}>R&amp;W Test</button>
              <button className={`pill small ${kind === 'rwhalf' ? 'on' : ''}`} onClick={() => setKind('rwhalf')}>R&amp;W Half Test</button>
            </div>
            <button className={`pill wide ${kind === 'custom' ? 'on' : ''}`} onClick={() => { setKind('custom'); if (rows.length === 0 && selected.size === 0) addRow() }}>CUSTOM</button>

            {kind !== 'custom' ? (
              <div className="bp">
                <div className="bp-title">{kind === 'rwhalf' ? '1 Module · 27문제' : '2 Modules · 27 + 27문제 (Module 2 adaptive)'}</div>
                <table className="bp-table">
                  <tbody>
                    {RW_STRUCTURE.flatMap(d => d.skills.map((s, i) => (
                      <tr key={s}>
                        {i === 0 && <td rowSpan={d.skills.length} className="bp-dom">{d.domain}</td>}
                        <td>{s}</td>
                        <td className="num">{RW_MODULE[s]}</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            ) : selected.size > 0 ? (
              <div className="bp">
                <div className="bp-title">선택한 문제 {selected.size}개로 시험</div>
                <button className="link" onClick={() => setSelected(new Set())}>선택 해제하고 유형별로 만들기</button>
              </div>
            ) : (
              <div className="bp">
                <table className="bp-table custom">
                  <tbody>
                    {rows.map((r, i) => {
                      const dom = structure.find(d => d.domain === r.domain) ?? structure[0]
                      const avail = availFor(r)
                      return (
                        <tr key={i}>
                          <td>
                            <select value={r.domain} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, domain: e.target.value, skill: '*' } : x)))}>
                              {structure.map(d => <option key={d.domain}>{d.domain}</option>)}
                            </select>
                          </td>
                          <td>
                            <select value={r.skill} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, skill: e.target.value } : x)))}>
                              <option value="*">전체 Skill</option>
                              {dom.skills.map(s => <option key={s}>{s}</option>)}
                            </select>
                          </td>
                          <td className="num">
                            <input type="number" min={0} value={r.count} onChange={e => setRows(rows.map((x, j) => (j === i ? { ...x, count: Math.max(0, Number(e.target.value)) } : x)))} />
                            <div className={`avail ${avail < r.count ? 'short' : ''}`}>/{avail}</div>
                          </td>
                          <td><button className="x" onClick={() => setRows(rows.filter((_, j) => j !== i))}>×</button></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <button className="link" onClick={addRow}>+ 유형 추가</button>
                <div className="hint">왼쪽의 안푼거/푼거/틀린거·난이도 필터가 적용돼. 표에서 문제를 체크하면 그 문제들로만 시험을 만들어.</div>
              </div>
            )}
            <div className="sep-line" />
            <div className="timing">
            <div className="row2">
              <button className={`pill ${timeOpt === 'std' ? 'on' : ''}`} onClick={() => setTimeOpt('std')}>{stdMin} min</button>
              <button className={`pill ${timeOpt === 'ext' ? 'on' : ''}`} onClick={() => setTimeOpt('ext')}>{stdMin * 2} min (2x)</button>
            </div>
            <div className="row2">
              <button className={`pill ${timeOpt === 'unl' ? 'on' : ''}`} onClick={() => setTimeOpt('unl')}>Unlimited</button>
              <label className={`pill custom-time ${timeOpt === 'custom' ? 'on' : ''}`} onClick={() => setTimeOpt('custom')}>
                Custom <input value={customMin} inputMode="numeric" placeholder="min" onChange={e => { setCustomMin(e.target.value.replace(/\D/g, '')); setTimeOpt('custom') }} />
              </label>
            </div>
            <div className="row2">
              <button className={`pill ${pausable ? 'on' : ''}`} onClick={() => setPausable(true)}>Stop able</button>
              <button className={`pill ${!pausable ? 'on' : ''}`} onClick={() => setPausable(false)}>Non Stop</button>
            </div>
            <div className="summary">
              {qCount}문제 · {modules > 1 ? `모듈당 ` : ''}{timeOpt === 'unl' ? '시간 제한 없음' : `${minutes()}분`}
            </div>
            {msg && <div className="error">{msg}</div>}
            </div>
            <button className="pill start" disabled={busy || (kind === 'custom' && customCount === 0)} onClick={start}>Start</button>
          </div>
        </div>
      </div>
      </div>
      {preview && <QuestionPreview q={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}

function SortIcon({ on, dir }: { on: boolean; dir: 1 | -1 }) {
  return <span className={`sort ${on ? 'on' : ''}`}>{on ? (dir === 1 ? '▲' : '▼') : '◇'}</span>
}

function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (n: number) => void }) {
  const nums: (number | '…')[] = []
  const add = (n: number) => { if (!nums.includes(n)) nums.push(n) }
  for (let i = 1; i <= pages; i++) {
    if (i <= 1 || i > pages - 1 || Math.abs(i - page) <= 1 || (page <= 3 && i <= 4)) add(i)
    else if (nums[nums.length - 1] !== '…') nums.push('…')
  }
  return (
    <div className="pagination">
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>‹</button>
      {nums.map((n, i) => n === '…' ? <span key={'e' + i} className="ell">…</span> : (
        <button key={n} className={n === page ? 'on' : ''} onClick={() => onPage(n)}>{n}</button>
      ))}
      <button disabled={page >= pages} onClick={() => onPage(page + 1)}>›</button>
    </div>
  )
}
