import { useEffect, useMemo, useRef, useState } from 'react'
import TopNav from '../components/TopNav'
import QuestionPreview, { QuestionReview } from '../components/QuestionPreview'
import { useApp } from '../lib/app'
import { aiAvailable, imageOf } from '../lib/ai'
import { history } from '../lib/analysis'
import { MATH_STRUCTURE, RW_STRUCTURE } from '../lib/blueprint'
import { annotateExample, coachRows, myTips, questionRange, type TipMark, type TipNote, type TipSave } from '../lib/coach'
import TIPS from '../data/tips.json'
import type { Attempt, Notes, Part, Question, Section } from '../lib/types'
import { noteVal, plainNote } from '../lib/noteFields'

interface Mark { c: number; words: string[]; tag: string }
interface Tip { text: string; evidence?: string; rule?: string; examples?: { id: string; marks?: Mark[]; boxes?: number[][]; hits?: number[]; tag?: string }[] }
const BANK = TIPS as unknown as { source: string; general: Record<Section, Tip[]>; RW: Record<string, Tip[]>; MATH: Record<string, Tip[]> }

/** Tip 탭: per part (skill), in test order — patterns from the question bank + my own tips from my notes (Sonnet). */
export default function Tips() {
  const { store, bankById } = useApp()
  const [sec, setSec] = useState<Section>('RW')
  const [atts, setAtts] = useState<Attempt[]>([])
  const [notes, setNotes] = useState<Notes>({})
  const [save, setSave] = useState<TipSave>({ skills: {} })
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [preview, setPreview] = useState<{ q: Question; ans: string } | null>(null)
  const [edits, setEdits] = useState<Record<string, string>>({})
  useEffect(() => { store?.getTipEdits().then(setEdits).catch(() => {}) }, [store])
  /** A list as I edited it: [{t: text, s: index of the original tip it came from, or -1}] (old one-line edits are folded in). */
  const listOf = (key: string, base: Tip[]): { t: string; s: number }[] => {
    const raw = edits[key]
    if (raw) { try { return JSON.parse(raw) } catch { /* fall through */ } }
    return base.map((x, i) => ({ t: edits[`${key}:${i}`] ?? x.text, s: i }))
  }
  const edited = (key: string) => !!edits[key] || Object.keys(edits).some(k => k.startsWith(key + ':'))
  const saveList = async (key: string, items: { t: string; s: number }[] | null) => {
    const next = Object.fromEntries(Object.entries(edits).filter(([k]) => k !== key && !k.startsWith(key + ':')))
    if (items) next[key] = JSON.stringify(items)
    setEdits(next); await store?.saveTipEdits(next)
  }
  const saveMineList = async (skill: string, lines: string[]) => {
    const cur = save.skills[skill]; if (!cur || !store) return
    const tips = matchLines(lines, cur.tips.map(t => t.text)).map(({ t, s }) => (s >= 0 ? { ...cur.tips[s], orig: cur.tips[s].orig ?? cur.tips[s].text, text: t } : { text: t, from: [] }))
    const next: TipSave = { skills: { ...save.skills, [skill]: { ...cur, tips } } }
    setSave(next); await store.saveTips(sec, next)
  }
  const [exTip, setExTipState] = useState<{ tip: Tip; initial: number } | null>(null)
  const setExTip = (v: Tip | { tip: Tip; initial: number } | null) => setExTipState(v && 'tip' in v ? v : v ? { tip: v, initial: 0 } : null)

  useEffect(() => { store?.listAttempts().then(setAtts); store?.getNotes().then(setNotes).catch(() => {}) }, [store])
  useEffect(() => { setErrs({}); store?.getTips(sec).then(t => setSave(t ?? { skills: {} })).catch(() => setSave({ skills: {} })) }, [store, sec])

  const entries = useMemo(() => history(atts, bankById), [atts, bankById])
  const rows = useMemo(() => new Map(coachRows(entries, notes, sec).map(r => [r.skill, r])), [entries, notes, sec])
  // my latest answer + notes per question (shown in the example viewer for my own tips)
  const mine = useMemo(() => {
    const m = new Map<string, { ans: string; why: string; tr: string }>()
    for (const e of entries) m.set(e.q.id, { ans: e.ans, why: plainNote(noteVal(notes[e.q.id], 'why')), tr: plainNote(noteVal(notes[e.q.id], 'tr')) })
    return m
  }, [entries, notes])
  const skills = (sec === 'RW' ? RW_STRUCTURE : MATH_STRUCTURE).flatMap(d => d.skills.map(s => ({ skill: s, domain: d.domain })))

  async function make(skill: string) {
    const r = rows.get(skill); if (!store || !r) return
    setBusy(b => new Set(b).add(skill)); setErrs(e => ({ ...e, [skill]: '' }))
    try {
      const tips = await myTips(r, sec)
      const next: TipSave = { skills: { ...save.skills, [skill]: { at: Date.now(), sig: r.sig, tips } } }
      setSave(next); await store.saveTips(sec, next)
    } catch (e) { setErrs(x => ({ ...x, [skill]: (e as Error).message })) }
    finally { setBusy(b => { const n = new Set(b); n.delete(skill); return n }) }
  }

  return (
    <div className="page">
      <TopNav section="test" active="tips" />
      <div className="page-body an-page tips-page">
        <div className="page-head">
          <div>
            <h1>Tip</h1>
            <p className="muted">파트별 팁. <b>문제은행 패턴</b>은 {BANK.source}와 SAT 규칙, <b>내 팁</b>은 내 메모와 틀린·찜찜한 문제로 AI가 만들어.</p>
          </div>
          <div className="seg w-slide">
            {(['RW', 'MATH'] as Section[]).map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{s === 'RW' ? 'R&W' : 'Math'}</button>)}
          </div>
        </div>

        <div className="card tip-general">
          <h3>{sec === 'RW' ? 'R&W' : 'Math'} 전체 팁</h3>
          {(() => { const k = `g:${sec}`; const base = BANK.general[sec]; const items = listOf(k, base); return (
            <DocList lines={items.map(x => x.t)} edited={edited(k)} onReset={() => saveList(k, null)} onSave={lines => saveList(k, matchLines(lines, items.map(x => x.t)).map(m => ({ t: m.t, s: m.s >= 0 ? items[m.s].s : -1 })))}
              render={i => { const o = items[i].s >= 0 ? base[items[i].s] : undefined; return <>{items[i].t}{o?.evidence && <span className="tip-ev">{o.evidence}</span>}</> }} />
          ) })()}
        </div>

        <div className="tip-list">
          {skills.map(({ skill, domain }) => {
            const bankTips = BANK[sec][skill] ?? []
            const mine = save.skills[skill]
            const r = rows.get(skill)
            const stale = !!mine && !!r && mine.sig !== r.sig
            return (
              <div key={skill} className="card tip-card">
                <div className="tip-head">
                  <span className="coach-rank">{questionRange(sec, skill)}</span>
                  <span className="coach-name"><b>{skill}</b><span className="muted small">{domain}</span></span>
                </div>
                <div className="tip-cols">
                  <section>
                    <h4>문제은행 패턴</h4>
                    {bankTips.length ? (() => { const k = `b:${sec}:${skill}`; const items = listOf(k, bankTips); return (
                      <DocList lines={items.map(x => x.t)} edited={edited(k)} onReset={() => saveList(k, null)} onSave={lines => saveList(k, matchLines(lines, items.map(x => x.t)).map(m => ({ t: m.t, s: m.s >= 0 ? items[m.s].s : -1 })))}
                        render={i => { const o = items[i].s >= 0 ? bankTips[items[i].s] : undefined; const t = o ? { ...o, text: items[i].t } : { text: items[i].t }
                          return <>{t.examples?.length ? <button className="tip-link" onClick={() => setExTip(t)}>{t.text}<span className="tip-n">예시 {t.examples.length}</span></button> : t.text}{o?.evidence && <span className="tip-ev">{o.evidence}</span>}</> }} />
                    ) })() : <p className="muted small">없어</p>}
                  </section>
                  <section>
                    <h4>내 팁{stale && <span className="badge warn">새 기록</span>}</h4>
                    {errs[skill] && <div className="error small">{errs[skill]}</div>}
                    {mine?.tips.length ? (
                      <DocList lines={mine.tips.map(t => t.text)} edited={mine.tips.some(t => !!t.orig)} onSave={lines => saveMineList(skill, lines)}
                        render={i => { const t = mine.tips[i]; return <>{t.text}
                          {t.from.filter(id => bankById.has(id)).map((id, j, ids) => <button key={id} className="qid-chip" onClick={() => setExTip({ tip: { text: t.text, rule: `my:${skill}:${hash(t.orig ?? t.text)}`, examples: ids.map(x => ({ id: x })) }, initial: j })}>{id}</button>)}</> }} />
                    ) : <p className="muted small">{r?.samples.length ? '틀리거나 찜찜한 문제와 메모로 나만의 팁을 만들 수 있어.' : '아직 틀리거나 찜찜한 문제가 없어.'}</p>}
                    {aiAvailable && !!r?.samples.length && (
                      <button className="btn sm" disabled={busy.has(skill)} onClick={() => make(skill)}>{busy.has(skill) ? '만드는 중…' : mine ? '다시 만들기' : '내 팁 만들기'}</button>
                    )}
                  </section>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      {exTip && <TipExamples tip={exTip.tip} initial={exTip.initial} mine={mine} bankById={bankById} onClose={() => setExTip(null)} />}
      {preview && <QuestionPreview q={preview.q} yourAnswer={preview.ans} onClose={() => setPreview(null)} />}
    </div>
  )
}

const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Wrap the given words in <mark> inside the text parts of an HTML string (tags untouched). */
function markHtml(html: string, words: string[]): string {
  if (!words.length) return html
  const rx = new RegExp(words.map(w => (/^\w/.test(w) ? `\\b${esc(w)}\\b` : esc(w))).join('|'), 'gi')
  return html.split(/(<[^>]+>)/).map(part => (part.startsWith('<') ? part : part.replace(rx, m => `<mark class="tip-hl">${m}</mark>`))).join('')
}

const CIRC = '①②③④⑤⑥⑦⑧'

/** Wrap the AI's quotes (exact text pieces) in a numbered, coloured span + inline note; tags are left alone. */
function annotateHtml(html: string, marks: TipMark[], nums: Map<string, number>): string {
  let out = html
  for (const m of marks) {
    const q = m.quote.trim(); if (!q) continue
    const plainText = out.replace(/<[^>]+>/g, '')
    if (!plainText.includes(q)) continue
    // replace in the first text segment run that contains the quote
    const parts = out.split(/(<[^>]+>)/)
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith('<') || !parts[i].includes(q)) continue
      const n = CIRC[nums.get(m.id) ?? 0] ?? ''
      parts[i] = parts[i].replace(q, `<span class="ann ann-${m.kind}" data-mid="${m.id}">${q}</span><span class="ann-note ann-${m.kind}">${n} ${m.note.replace(/</g, '&lt;')}</span>`)
      break
    }
    out = parts.join('')
  }
  return out
}

/** Lines between marks, drawn over the modal body. */
function Links({ root, links, dep }: { root: HTMLElement | null; links: TipNote['links']; dep: unknown }) {
  const [paths, setPaths] = useState<{ d: string; x: number; y: number; label: string }[]>([])
  useEffect(() => {
    if (!root) return
    const draw = () => {
      const r0 = root.getBoundingClientRect()
      const box = (id: string) => { const el = root.querySelector(`[data-mid="${id}"]`); return el ? el.getBoundingClientRect() : null }
      setPaths(links.flatMap(l => {
        const a = box(l.from), b = box(l.to); if (!a || !b) return []
        const ax = a.right - r0.left + root.scrollLeft, ay = a.top + a.height / 2 - r0.top + root.scrollTop
        const bx = b.left - r0.left + root.scrollLeft - 6, by = b.top + b.height / 2 - r0.top + root.scrollTop
        const [x1, y1, x2, y2] = ax <= bx ? [ax, ay, bx, by] : [a.left - r0.left + root.scrollLeft, ay, b.right - r0.left + root.scrollLeft, by]
        const dx = Math.max(40, Math.abs(x2 - x1) / 2)
        return [{ d: `M${x1},${y1} C${x1 + (x2 > x1 ? dx : -dx)},${y1} ${x2 - (x2 > x1 ? dx : -dx)},${y2} ${x2},${y2}`, x: (x1 + x2) / 2, y: (y1 + y2) / 2, label: l.label }]
      }))
    }
    const t = setTimeout(draw, 60)
    const ro = new ResizeObserver(draw); ro.observe(root)
    window.addEventListener('resize', draw)
    return () => { clearTimeout(t); ro.disconnect(); window.removeEventListener('resize', draw) }
  }, [root, links, dep])
  return (
    <svg className="ann-links" style={{ width: root?.scrollWidth ?? 0, height: root?.scrollHeight ?? 0 }}>
      <defs><marker id="ann-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#2f6fed" /></marker></defs>
      {paths.map((p, i) => (
        <g key={i}><path d={p.d} fill="none" stroke="#2f6fed" strokeWidth="2" strokeDasharray="5 4" markerEnd="url(#ann-arrow)" />
          {p.label && <text x={p.x} y={p.y - 6} textAnchor="middle" className="ann-link-label">{p.label}</text>}</g>
      ))}
    </svg>
  )
}

/** Math: the question image with OCR boxes; AI marks point at box numbers. */
function MathFigure({ part, boxes, marks, nums, hits, tag }: { part: Extract<Part, { type: 'img' }>; boxes: number[][]; marks: TipMark[]; nums: Map<string, number>; hits: number[]; tag: string }) {
  const { store } = useApp()
  const [src, setSrc] = useState(part.src)
  useEffect(() => { if (!part.src && part.ref && store) store.getFigure(part.ref).then(setSrc) }, [part, store])
  const byBox = new Map(marks.filter(m => m.box > 0).map(m => [m.box - 1, m]))
  return (
    <div className="ann-fig" style={{ maxWidth: Math.round(part.w * 1.4) }}>
      {src && <img src={src} alt="question" />}
      {boxes.map((b, i) => {
        const m = byBox.get(i)
        if (!m && !(marks.length === 0 && hits.includes(i))) return null
        const kind = m?.kind ?? 'evidence'
        return (
          <div key={i} className={`ann-box ann-${kind}`} data-mid={m?.id} style={{ left: `${b[0] - 0.5}%`, top: `${b[1] - 2}%`, width: `${b[2] + 1}%`, height: `${b[3] + 4}%` }}>
            <span className={`ann-note ann-${kind}`}>{m ? `${CIRC[nums.get(m.id) ?? 0] ?? ''} ${m.note}` : tag}</span>
          </div>
        )
      })}
    </div>
  )
}

/** Draw the question image with numbered red boxes for the AI (so it can point at a line by number). */
async function numberedImage(src: string, boxes: number[][]): Promise<{ media_type: string; data: string } | null> {
  const img = new Image(); img.src = src
  await img.decode().catch(() => null)
  if (!img.naturalWidth) return null
  const W = img.naturalWidth, H = img.naturalHeight
  const c = document.createElement('canvas'); c.width = W + 40; c.height = H
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 40, 0)
  g.strokeStyle = '#e03131'; g.fillStyle = '#e03131'; g.lineWidth = 2; g.font = 'bold 14px sans-serif'
  boxes.forEach((b, i) => { const x = 40 + (b[0] / 100) * W, y = (b[1] / 100) * H; g.strokeRect(x, y, (b[2] / 100) * W, (b[3] / 100) * H); g.fillText(String(i + 1), x - 22, y + 14) })
  return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] }
}

/** The real questions behind a tip, answer shown; AI draws how the tip applies (marks + notes + lines), cached. */
function TipExamples({ tip, bankById, onClose, initial = 0, mine }: { tip: Tip; bankById: Map<string, Question>; onClose: () => void; initial?: number; mine?: Map<string, { ans: string; why: string; tr: string }> }) {
  const { store } = useApp()
  const list = (tip.examples ?? []).filter(e => bankById.has(e.id))
  const [k, setK] = useState(initial)
  const [notes, setNotes] = useState<Record<string, TipNote>>({})
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const ex = list[Math.min(k, list.length - 1)]
  const q0 = ex ? bankById.get(ex.id)! : null
  const my = ex && tip.rule?.startsWith('my:') ? mine?.get(ex.id) : undefined
  // my own tips: the drawing depends on my answer + notes, so a changed note makes a new one
  const key = ex ? `${tip.rule ?? tip.text.slice(0, 30)}:${ex.id}${my ? `:${my.ans}:${my.why.length + my.tr.length}` : ''}` : ''
  const note = notes[key]
  const isMath = q0?.section === 'MATH'

  useEffect(() => { store?.getTipNotes().then(setNotes).catch(() => {}).finally(() => setLoaded(true)) }, [store])
  // AI drawing only when "적용" is pressed (saved, so it shows right away next time)
  async function apply() {
    if (!loaded || !ex || !q0 || !store || busy) return
    const k0 = key, ex0 = ex, q = q0
    setBusy(true); setErr('')
    try {
      const images: { media_type: string; data: string }[] = []
      if (q.section === 'MATH') {
        const p = q.passage.find(x => x.type === 'img') as Extract<Part, { type: 'img' }> | undefined
        const src = p ? (p.src ?? (p.ref ? await store.getFigure(p.ref) : undefined)) : undefined
        const num = src && ex0.boxes ? await numberedImage(src, ex0.boxes) : null
        const plainImg = !num && p ? await imageOf(p, store).catch(() => null) : null
        if (num) images.push(num); else if (plainImg) images.push(plainImg)
        for (const part of [...(q.choiceImgs ?? []), q.rationaleImg]) { const im = await imageOf(part, store).catch(() => null); if (im && images.length < 5) images.push(im) }
      }
      const n = await annotateExample(tip.text, q, images, ex0.boxes?.length ?? 0, my)
      const next = { ...(await store.getTipNotes().catch(() => ({}))), [k0]: n }
      setNotes(next); await store.saveTipNotes(next)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  useEffect(() => { setErr('') }, [key])

  const marks = note?.marks ?? []
  const nums = new Map(marks.map((m, i) => [m.id, i]))
  const at = (w: TipMark['where']) => marks.filter(m => m.where === w && m.quote)
  const q = q0 && ex ? {
    ...q0,
    passage: isMath ? [] : q0.passage.map(p => (p.type === 'p' ? { ...p, html: annotateHtml(p.html, at('passage'), nums) } : p)),
    prompt: annotateHtml(q0.prompt, at('prompt'), nums),
    choices: q0.choices.map((c, i) => {
      const m = (ex.marks ?? []).filter(x => x.c === i)
      const L = 'ABCD'[i] as TipMark['where']
      const html = annotateHtml(note ? c : markHtml(c, m.flatMap(x => x.words)), at(L), nums)
      return !note && m.length ? `${html} ${m.map(x => `<span class="tip-tag ${L === q0.answer ? 'ok' : 'bad'}">${x.tag}</span>`).join(' ')}` : html
    }),
  } : null
  const fig = isMath ? (q0!.passage.find(x => x.type === 'img') as Extract<Part, { type: 'img' }> | undefined) : undefined

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal tip-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div><b>예시</b> · {tip.text}</div>
          <div className="tip-head-btns">
            {aiAvailable && q0 && (note
              ? <button className="link" disabled={busy} onClick={apply}>{busy ? '적용 중…' : '다시 적용'}</button>
              : <button className="btn primary sm" disabled={busy || !loaded} onClick={apply}>{busy ? '적용 중…' : '적용'}</button>)}
            <button className="x" onClick={onClose}>×</button>
          </div>
        </div>
        {!q || !ex ? <p className="muted">문제은행에 이 예시 문제가 없어. Upload에서 문제은행을 먼저 가져와줘.</p> : (
          <>
            <div className="tip-nav">
              <button className="btn sm" disabled={k === 0} onClick={() => setK(k - 1)}>‹</button>
              <span>{k + 1} / {list.length} · {q.id} · {q.difficulty}</span>
              <button className="btn sm" disabled={k >= list.length - 1} onClick={() => setK(k + 1)}>›</button>
            </div>
            <div className="ann-how">
              <b>이 문제에 팁 적용</b>
              {note ? <span>{note.how}</span> : busy ? <span className="muted">표시 만드는 중… (10~20초)</span> : err ? <span className="error small">표시를 못 만들었어: {err}</span> : <span className="muted">{aiAvailable ? '오른쪽 위 적용을 누르면 이 문제에 팁을 어떻게 적용하는지 그려줘' : 'AI 표시는 배포된 사이트에서 만들 수 있어'}</span>}
              {note && <span className="ann-legend"><i className="ann-evidence" />근거 <i className="ann-answer" />정답 <i className="ann-trap" />함정</span>}
            </div>
            {my && (
              <div className="ann-memo">
                <b>내 메모</b>
                <div><span className="muted">Why &amp; Solution</span> {my.why || <span className="muted">없음</span>}</div>
                <div><span className="muted">T &amp; R</span> {my.tr || <span className="muted">없음</span>}</div>
              </div>
            )}
            {note && marks.some(m => !m.quote && (!m.box || !ex.boxes)) && (
              <ol className="ann-list">{marks.filter(m => !m.quote && (!m.box || !ex.boxes)).map(m => <li key={m.id} className={`ann-${m.kind}`}>{CIRC[nums.get(m.id) ?? 0]} {m.note}</li>)}</ol>
            )}
            <div className="ann-root" ref={setRoot}>
              {isMath && fig && <MathFigure part={fig} boxes={ex.boxes ?? []} marks={marks} nums={nums} hits={ex.hits ?? []} tag={ex.tag ?? ''} />}
              <QuestionReview key={q.id + (note ? ':n' : '')} q={q} show yourAnswer={my ? my.ans : undefined} />
              {note && <Links root={root} links={note.links} dep={key} />}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function hash(t: string) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }

/** Pair edited lines with the lines they came from: same text, else the same first 20 characters. -1 = a new line. */
function matchLines(lines: string[], prev: string[]): { t: string; s: number }[] {
  const used = new Set<number>()
  const norm = (x: string) => x.replace(/\s+/g, ' ').trim()
  const pick = (f: (p: string) => boolean) => { const i = prev.findIndex((p, j) => !used.has(j) && f(norm(p))); if (i >= 0) used.add(i); return i }
  return lines.map(l => { const t = norm(l); let s = pick(p => p === t); if (s < 0) s = pick(p => p.slice(0, 20) === t.slice(0, 20)); return { t, s } })
}

/**
 * A list of tips you edit like a document: double-click → the whole list becomes editable text (select several lines,
 * delete, Enter for a new line, paste). 완료 / click outside saves, Esc cancels.
 */
function DocList({ lines, render, onSave, onReset, edited }: { lines: string[]; render: (i: number) => React.ReactNode; onSave: (lines: string[]) => void; onReset?: () => void; edited: boolean }) {
  const [editing, setEditing] = useState(false)
  const ref = useRef<HTMLUListElement>(null)
  const done = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (!editing || !el) return
    done.current = false
    el.innerHTML = (lines.length ? lines : ['']).map(l => `<li>${l.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</li>`).join('')
    el.focus()
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false)
    const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r)
  }, [editing]) // eslint-disable-line react-hooks/exhaustive-deps
  const finish = (save: boolean) => {
    if (done.current) return
    done.current = true
    const el = ref.current
    if (save && el) {
      const out = [...el.querySelectorAll('li')].map(li => li.innerText)
      const loose = el.querySelectorAll('li').length ? [] : el.innerText.split('\n')
      const next = [...out, ...loose].flatMap(x => x.split('\n')).map(x => x.trim()).filter(Boolean)
      if (next.join('\n') !== lines.join('\n')) onSave(next)
    }
    setEditing(false)
  }
  if (editing) return (
    <div key="edit" className="doc-edit">
      <ul ref={ref} className="doc-list" contentEditable suppressContentEditableWarning
        onBlur={e => { if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node)) finish(true) }}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); finish(false) } }}
        onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')) }} />
      <div className="doc-bar"><span className="muted small">글 쓰듯이 고쳐 · Enter 새 줄 · Esc 취소</span><button className="btn primary sm" onMouseDown={e => e.preventDefault()} onClick={() => finish(true)}>완료</button></div>
    </div>
  )
  return (
    <div key="view" className="doc-view" onDoubleClick={() => setEditing(true)} title="더블클릭해서 글처럼 고치기">
      {lines.length ? <ul>{lines.map((_, i) => <li key={i}>{render(i)}</li>)}</ul> : <p className="muted small">비어 있어 (더블클릭해서 쓰기)</p>}
      {edited && <span className="tip-edited">수정됨{onReset && <> · <button className="link" onClick={e => { e.stopPropagation(); onReset() }}>원래대로</button></>}</span>}
    </div>
  )
}
