import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AiOverlay from '../components/AiOverlay'
import { aiSwap } from '../lib/aiGen'
import { aiAvailable } from '../lib/ai'
import TopNav from '../components/TopNav'
import Pagination from '../components/Pagination'
import SideArrows from '../components/SideArrows'
import DiffBars from '../components/DiffBars'
import QuestionPreview from '../components/QuestionPreview'
import { useApp } from '../lib/app'
import {
  buildCustom, buildModule, diffRank, LEVEL_LABEL, MATH_STRUCTURE, mixFor, MODULE_BP, MODULE_MIN, moduleSize, RW_STRUCTURE, skillRank, sortOfficial, standardMinutes,
  type CustomRow,
} from '../lib/blueprint'
import type { Level } from '../lib/blueprint'
import { KIND_LABEL, makeAttempt, newModule, nextNo } from '../lib/attempts'
import type { Difficulty, ModuleState, Question, Section, TestKind } from '../lib/types'

const PLANS: Partial<Record<TestKind, Section[]>> = { full: ['RW', 'RW', 'MATH', 'MATH'], rw: ['RW', 'RW'], rwhalf: ['RW'], math: ['MATH', 'MATH'], mathhalf: ['MATH'] }
const STRUCT = { RW: RW_STRUCTURE, MATH: MATH_STRUCTURE }
const SEC_NAME = { RW: 'Reading and Writing', MATH: 'Math' }

type Status = 'unsolved' | 'solved' | 'wrong'
type TimeOpt = 'std' | 'ext' | 'unl' | 'custom'
type SortKey = 'id' | 'difficulty' | 'domain' | 'skill'

const STATUS_LABEL: Record<Status, string> = { unsolved: '안푼거', solved: '푼거', wrong: '틀린거' }

export default function NewTest() {
  const nav = useNavigate()
  const { bank, progress, store, resetProgress, addAiQuestions, bankById } = useApp()
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  // ----- left filters -----
  const [status, setStatus] = useState<Set<Status>>(new Set(['unsolved']))
  const [section, setSection] = useState<Section>('RW')
  const [diffs, setDiffs] = useState<Set<Difficulty>>(new Set())
  const [openDomain, setOpenDomain] = useState<string | null>(RW_STRUCTURE[0].domain)
  const [skills, setSkills] = useState<Set<string>>(new Set())

  // ----- table -----
  const [sortKey, setSortKey] = useState<SortKey>('skill')
  const [sortDir, setSortDir] = useState<1 | -1>(1)
  const [page, setPage] = useState(1)
  const pageSize = 20
  // every page shows exactly 20 equal rows (blank ones on a short last page), sized to the card
  const fillRef = useRef<HTMLDivElement>(null)
  const [rowH, setRowH] = useState<number | undefined>(undefined)
  useEffect(() => {
    const el = fillRef.current; if (!el) return
    const calc = () => {
      const head = el.querySelector('thead')?.getBoundingClientRect().height ?? 40
      const h = (el.clientHeight - head - 2) / 20
      setRowH(h >= 26 ? Math.floor(h * 10) / 10 : undefined)
    }
    const ro = new ResizeObserver(calc); ro.observe(el); calc()
    return () => ro.disconnect()
  }, [])
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [preview, setPreview] = useState<Question | null>(null)

  // ----- right: test config -----
  const [kind, setKind] = useState<TestKind>('rw')
  const [halfMod, setHalfMod] = useState<1 | 2>(1)
  const [level, setLevel] = useState<Level>('normal')
  const [useAi, setUseAi] = useState(false)
  const [gen, setGen] = useState<{ done: number; total: number } | null>(null)
  const [bpSec, setBpSec] = useState<Section>('RW')   // which section's table to show for Full TEST
  const [rows, setRows] = useState<CustomRow[]>([])
  const [timeOpt, setTimeOpt] = useState<TimeOpt>('std')
  const [customMin, setCustomMin] = useState('')
  const [pausable, setPausable] = useState(true)
  const [mode, setMode] = useState<'test' | 'tutor'>('test')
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
  const plan = PLANS[kind] ?? []
  const planSecs = [...new Set(plan)]
  const qCount = kind === 'custom' ? customCount : plan.reduce((n, sec) => n + moduleSize(sec), 0)
  const modules = plan.length
  const stdFor = (sec: Section) => (kind === 'custom' ? standardMinutes(customCount || 1, section) : MODULE_MIN[sec])
  const secsForTime: Section[] = kind === 'custom' ? [section] : planSecs
  const stdLabel = secsForTime.map(stdFor).join('/')
  const extLabel = secsForTime.map(x => stdFor(x) * 2).join('/')

  const availFor = (r: CustomRow) => sectionBank.filter(q => q.domain === r.domain && (r.skill === '*' || q.skill === r.skill) && baseOk(q)).length

  const addRow = () => {
    const s = [...skills][0]
    const dom = s ? structure.find(d => d.skills.includes(s))!.domain : openDomain ?? structure[0].domain
    setRows([...rows, { domain: dom, skill: s ?? '*', count: 5 }])
  }

  const minFor = (sec: Section): number | null => {
    if (mode === 'tutor' || timeOpt === 'unl') return null
    if (timeOpt === 'ext') return stdFor(sec) * 2
    if (timeOpt === 'custom') return Math.max(1, Number(customMin) || stdFor(sec))
    return stdFor(sec)
  }
  const minutesText = secsForTime.map(x => minFor(x)).join('/')

  const isHalf = kind === 'rwhalf' || kind === 'mathhalf'

  async function start() {
    if (!store) return
    setMsg('')
    const sec0: Section = kind === 'custom' ? section : plan[0]
    const min = minFor(sec0)
    const limit = min == null ? null : min * 60
    const bySec = (x: Section) => { const m = minFor(x); return m == null ? null : m * 60 }
    let mods: ModuleState[]
    let shortfall = 0
    if (kind === 'custom') {
      let qs: Question[]
      if (selected.size > 0) qs = selectedList
      else {
        const r = buildCustom(sectionBank, rows.filter(r => r.count > 0), [...diffs], progress, statusOk)
        qs = r.questions; shortfall = r.shortfall
      }
      if (qs.length === 0) { setMsg('조건에 맞는 문제가 없어.'); return }
      mods = [{ ...newModule('Custom', qs.map(q => q.id), limit), section }]
    } else {
      for (const x of planSecs) if (!bank.some(q => q.section === x)) { setMsg(`${SEC_NAME[x]} 문제가 문제은행에 없어. 먼저 가져와줘.`); return }
      const r = buildModule(bank.filter(q => q.section === sec0), MODULE_BP[sec0], mixFor(level, isHalf && halfMod === 2 ? 'm2hard' : 'm1'), progress, new Set())
      shortfall = r.shortfall
      if (r.questions.length === 0) { setMsg('문제은행이 비어 있어. 먼저 문제를 가져와줘.'); return }
      mods = [{ ...newModule(isHalf && halfMod === 2 ? 'Module 2' : 'Module 1', r.questions.map(q => q.id), limit, isHalf && halfMod === 2 ? 'hard' : undefined), section: sec0 }]
    }
    if (shortfall > 0 && !confirm(`문제은행에 해당 유형이 부족해서 ${shortfall}문제가 빠지거나 같은 도메인 문제로 대체됐어. 그래도 시작할까?`)) return
    setBusy(true)
    // AI: swap R&W questions for look-alikes; Math, or no AI available → the original questions (never blocks the start)
    let aiMade = 0
    if (useAi) {
      const notes: string[] = []
      const out = []
      for (const m of mods) {
        const qs = m.qids.map(id => bankById.get(id)).filter((q): q is Question => !!q)
        const r = await aiSwap(qs, store, addAiQuestions, (d, t) => setGen({ done: d, total: t }))
        aiMade += r.made.length
        if (r.note) notes.push(r.note)
        out.push({ ...m, qids: r.list.map(q => q.id) })
      }
      mods = out
      setGen(null)
      if (notes.length) sessionStorage.setItem('ws-ai-note', [...new Set(notes)].join(' · '))
    }
    const isAi = aiMade > 0
    const all = await store.listAttempts()
    const tl = mode === 'tutor' ? 'Tutor' : timeOpt === 'unl' ? 'Unlimited' : `${minutesText} min${timeOpt === 'ext' ? ' (2x)' : ''}`
    const a = makeAttempt({
      no: nextNo(all), kind, modules: mods, pausable, adaptive: plan.length > 1, ai: isAi || undefined, level: kind === 'custom' ? undefined : level,
      title: kind !== 'custom' && (isAi || level !== 'normal') ? [KIND_LABEL[kind], level !== 'normal' ? LEVEL_LABEL[level] : '', isAi ? 'AI' : ''].filter(Boolean).join(' · ') : undefined,
      minutesPerModule: min, timeLabel: tl, extended: timeOpt === 'ext',
      mode, plan: kind === 'custom' ? undefined : plan, limitBySection: kind === 'custom' ? undefined : { RW: bySec('RW'), MATH: bySec('MATH') },
    })
    await store.saveAttempt(a)
    nav('/test/run/' + a.id)
  }

  // ← / → flip pages (unless you're typing)
  const pg = useRef({ cur: 1, pages: 1 }); pg.current = { cur: curPage, pages }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'checkbox' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return
      if (e.key === 'ArrowRight') setPage(Math.min(pg.current.pages, pg.current.cur + 1))
      if (e.key === 'ArrowLeft') setPage(Math.max(1, pg.current.cur - 1))
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])

  const allOnPage = pageItems.length > 0 && pageItems.every(q => selected.has(q.id))

  return (
    <div className="newtest">
      <TopNav section="test" active="new" />
      <div className="nt-grid">
        {/* ---------------- LEFT: filters ---------------- */}
        <div className="nt-col">
          <div className="card status-card">
            <div className="pillgroup">
              {(Object.keys(STATUS_LABEL) as Status[]).map(s => (
                <button key={s} className={`pill ${status.has(s) ? 'on' : ''}`} onClick={() => { setStatus(status.has(s) ? new Set() : new Set([s])); setPage(1) }}>{STATUS_LABEL[s]}</button>
              ))}
            </div>
            <button className="link reset-link" onClick={() => setResetOpen(true)}>푼 문제 초기화</button>
          </div>
          <div className="card filters col-card">
            <div className="pillgroup">
              <button className={`pill ${section === 'RW' ? 'on' : ''}`} onClick={() => { setSection('RW'); setSkills(new Set()); setOpenDomain(RW_STRUCTURE[0].domain) }}>R&amp;W</button>
              <button className={`pill ${section === 'MATH' ? 'on' : ''}`} onClick={() => { setSection('MATH'); setSkills(new Set()); setOpenDomain(MATH_STRUCTURE[0].domain) }}>MATH</button>
            </div>
            <div className="pillgroup">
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
          <div className="card table-card col-card pg-card">
            <SideArrows page={curPage} pages={pages} onPage={setPage} />
            <div className="tbl-fill" ref={fillRef} style={rowH ? ({ ['--row-h' as string]: rowH + 'px' }) : undefined}>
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
                  <tr><td colSpan={5} className="empty">{bank.length === 0 ? '문제은행이 비어 있어. 오른쪽 위 “문제 가져오기”로 추가해줘.' : '조건에 맞는 문제가 없어.'}</td></tr>
                )}
                {Array.from({ length: Math.max(0, pageSize - Math.max(pageItems.length, 1)) }, (_, k) => (
                  <tr key={"blank" + k} className="blank"><td colSpan={5}>&nbsp;</td></tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
          <div className="card pager">
            <div className="view">
              <button className="link" disabled={filtered.length === 0} onClick={() => setSelected(new Set([...selected, ...filtered.map(q => q.id)]))}>ALL 선택</button>
              <span className="bar">|</span>
              <button className="link" disabled={selected.size === 0} onClick={() => setSelected(new Set())}>전부 선택취소</button>
              <span className="muted"> · {filtered.length}문제{selected.size > 0 && ` · ${selected.size}개 선택`}</span>
            </div>
            <Pagination page={curPage} pages={pages} onPage={setPage} />
          </div>
        </div>

        {/* ---------------- RIGHT: test builder ---------------- */}
        <div className="nt-col">
          <div className="card builder">
            <button className={`pill wide ${kind === 'full' ? 'on' : ''}`} onClick={() => setKind('full')}>Full TEST</button>
            <div className="pillgroup">
              <button className={`pill ${kind === 'rw' ? 'on' : ''}`} onClick={() => setKind('rw')}>R&amp;W Full</button>
              <button className={`pill ${kind === 'rwhalf' ? 'on' : ''}`} onClick={() => setKind('rwhalf')}>R&amp;W Half</button>
            </div>
            <div className="pillgroup">
              <button className={`pill ${kind === 'math' ? 'on' : ''}`} onClick={() => setKind('math')}>Math Full</button>
              <button className={`pill ${kind === 'mathhalf' ? 'on' : ''}`} onClick={() => setKind('mathhalf')}>Math Half</button>
            </div>
            {isHalf && (
              <div className="pillgroup">
                <button className={`pill ${halfMod === 1 ? 'on' : ''}`} onClick={() => setHalfMod(1)}>Module 1 · 쉬움</button>
                <button className={`pill ${halfMod === 2 ? 'on' : ''}`} onClick={() => setHalfMod(2)}>Module 2 · 어려움</button>
              </div>
            )}
            {kind !== 'custom' && (
              <div className="pillgroup level-row">
                {(['easy', 'normal', 'hard'] as Level[]).map(l => <button key={l} className={`pill ${level === l ? 'on' : ''}`} title="시험 전체 난이도 (Module 1/2 경로와 별개)" onClick={() => setLevel(l)}>난이도 · {LEVEL_LABEL[l]}</button>)}
              </div>
            )}
            <button className={`pill wide ${kind === 'custom' ? 'on' : ''}`} onClick={() => { setKind('custom'); if (rows.length === 0 && selected.size === 0) addRow() }}>CUSTOM</button>

            {kind !== 'custom' ? (
              <div className="bp">
                <div className="bp-title">{plan.length}개 모듈 · {planSecs.map(x => `${SEC_NAME[x]} ${moduleSize(x)}문제`).join(' + ')} · 같은 섹션의 Module 2는 adaptive</div>
                {planSecs.length > 1 && (
                  <div className="pillgroup bp-tabs">
                    {planSecs.map(sec => <button key={sec} className={`pill ${bpSec === sec ? 'on' : ''}`} onClick={() => setBpSec(sec)}>{SEC_NAME[sec]}</button>)}
                  </div>
                )}
                <div className="bp-list">
                {planSecs.filter(sec => planSecs.length === 1 || sec === bpSec).map(sec => (
                  <table key={sec} className={`bp-table ${sec === 'MATH' ? 'math' : ''}`}>
                    <tbody>
                      {STRUCT[sec].flatMap(d => d.skills.filter(sk => MODULE_BP[sec][sk]).map((sk, i, arr) => (
                        <tr key={sk}>
                          {i === 0 && <td rowSpan={arr.length} className="bp-dom">{d.domain}</td>}
                          <td title={sk}>{sk}</td>
                          <td className="num">{MODULE_BP[sec][sk]}</td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                ))}
                </div>
              </div>
            ) : selected.size > 0 ? (
              <div className="bp">
                <div className="bp-title">선택한 문제 {selected.size}개로 시험</div>
                <button className="link" onClick={() => setSelected(new Set())}>선택 해제하고 유형별로 만들기</button>
              </div>
            ) : (
              <div className="bp">
                <div className="bp-scroll">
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
                </div>
                <button className="link" onClick={addRow}>+ 유형 추가</button>
                <div className="hint">왼쪽의 안푼거/푼거/틀린거·난이도 필터가 적용돼. 표에서 문제를 체크하면 그 문제들로만 시험을 만들어.</div>
              </div>
            )}
          </div>
          <div className="card timing col-card">
            <div className="pillgroup mode-row">
              <button className={`pill ${mode === 'test' ? 'on' : ''}`} onClick={() => setMode('test')}>Test</button>
              <button className={`pill ${mode === 'tutor' ? 'on' : ''}`} onClick={() => setMode('tutor')}>Tutor</button>
            </div>
            <div className={`time-opts ${mode === 'tutor' ? 'off' : ''}`}>
            <div className="pillgroup">
              <button className={`pill ${timeOpt === 'std' ? 'on' : ''}`} onClick={() => setTimeOpt('std')}>{stdLabel} min</button>
              <button className={`pill ${timeOpt === 'ext' ? 'on' : ''}`} onClick={() => setTimeOpt('ext')}>{extLabel} min (2x)</button>
            </div>
            <div className="pillgroup">
              <button className={`pill ${timeOpt === 'unl' ? 'on' : ''}`} onClick={() => setTimeOpt('unl')}>Unlimited</button>
              <label className={`pill custom-time ${timeOpt === 'custom' ? 'on' : ''}`} onClick={() => setTimeOpt('custom')}>
                Custom <input value={customMin} inputMode="numeric" placeholder="min" onChange={e => { setCustomMin(e.target.value.replace(/\D/g, '')); setTimeOpt('custom') }} />
              </label>
            </div>
            <div className="pillgroup">
              <button className={`pill ${pausable ? 'on' : ''}`} onClick={() => setPausable(true)}>Stop able</button>
              <button className={`pill ${!pausable ? 'on' : ''}`} onClick={() => setPausable(false)}>Stop Disable</button>
            </div>
            </div>
            <div className="summary">
              {qCount}문제 · {modules > 1 ? `모듈당 ` : ''}{mode === 'tutor' ? 'Tutor · 시간 제한 없음' : timeOpt === 'unl' ? '시간 제한 없음' : `${minutesText}분`}
            </div>
            {msg && <div className="error">{msg}</div>}
            <div className="start-row">
              {aiAvailable && <button className={`pill ai-toggle ${useAi ? 'on' : ''}`} title="켜고 Start를 누르면 Sonnet이 같은 유형·난이도·구성의 새 문제로 바꿔서 시험지를 만들어" onClick={() => setUseAi(!useAi)}>AI</button>}
              <button className="pill start" disabled={busy || (kind === 'custom' && customCount === 0)} onClick={start}>{busy && gen ? 'AI 문제 만드는 중…' : 'Start'}</button>
            </div>
            {gen && <AiOverlay done={gen.done} total={gen.total} />}
          </div>
        </div>
      </div>
      {resetOpen && (() => {
        const solved = (sec: Section) => bank.filter(q => q.section === sec && progress[q.id]).length
        const go = async (secs: Section[], label: string) => {
          if (!confirm(`${label} 푼 문제 기록을 초기화할까? 모든 문제가 '안푼거'로 돌아가. (시험 기록은 그대로 남아)`)) return
          setResetting(true); await resetProgress(secs); setResetting(false); setResetOpen(false)
        }
        return (
          <div className="pause-bg" onClick={() => !resetting && setResetOpen(false)}>
            <div className="pause end-dlg" onClick={e => e.stopPropagation()}>
              <h3>푼 문제 초기화</h3>
              <p>초기화하면 그 섹션의 모든 문제가 다시 '안푼거'가 되고, 새 시험에 다시 나와. 시험 기록(Records)은 지워지지 않아.</p>
              <button className="end-opt" disabled={resetting} onClick={() => go(['RW'], 'Reading & Writing')}><b>Reading &amp; Writing</b><span>푼 문제 {solved('RW')}개</span></button>
              <button className="end-opt" disabled={resetting} onClick={() => go(['MATH'], 'Math')}><b>Math</b><span>푼 문제 {solved('MATH')}개</span></button>
              <button className="end-opt danger" disabled={resetting} onClick={() => go(['RW', 'MATH'], '전체')}><b>전체</b><span>푼 문제 {solved('RW') + solved('MATH')}개</span></button>
              <button className="link" onClick={() => setResetOpen(false)}>{resetting ? '초기화 중…' : '취소'}</button>
            </div>
          </div>
        )
      })()}
      {preview && <QuestionPreview q={preview} onClose={() => setPreview(null)} />}
    </div>
  )
}

function SortIcon({ on, dir }: { on: boolean; dir: 1 | -1 }) {
  return <span className={`sort ${on ? 'on' : ''}`}>{on ? (dir === 1 ? '▲' : '▼') : '◇'}</span>
}
