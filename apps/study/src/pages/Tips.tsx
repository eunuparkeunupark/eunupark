import { useEffect, useMemo, useState } from 'react'
import TopNav from '../components/TopNav'
import QuestionPreview, { QuestionReview } from '../components/QuestionPreview'
import { useApp } from '../lib/app'
import { aiAvailable } from '../lib/ai'
import { history } from '../lib/analysis'
import { MATH_STRUCTURE, RW_STRUCTURE } from '../lib/blueprint'
import { coachRows, myTips, questionRange, type TipSave } from '../lib/coach'
import TIPS from '../data/tips.json'
import type { Attempt, Notes, Question, Section } from '../lib/types'

interface Mark { c: number; words: string[]; tag: string }
interface Tip { text: string; evidence?: string; examples?: { id: string; marks: Mark[] }[] }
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
  const [exTip, setExTip] = useState<Tip | null>(null)

  useEffect(() => { store?.listAttempts().then(setAtts); store?.getNotes().then(setNotes).catch(() => {}) }, [store])
  useEffect(() => { setErrs({}); store?.getTips(sec).then(t => setSave(t ?? { skills: {} })).catch(() => setSave({ skills: {} })) }, [store, sec])

  const entries = useMemo(() => history(atts, bankById), [atts, bankById])
  const rows = useMemo(() => new Map(coachRows(entries, notes, sec).map(r => [r.skill, r])), [entries, notes, sec])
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
          <div className="seg">
            {(['RW', 'MATH'] as Section[]).map(s => <button key={s} className={sec === s ? 'on' : ''} onClick={() => setSec(s)}>{s === 'RW' ? 'R&W' : 'Math'}</button>)}
          </div>
        </div>

        <div className="card tip-general">
          <h3>공통</h3>
          <ul>{BANK.general[sec].map((t, i) => <li key={i}>{t.text}</li>)}</ul>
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
                    {bankTips.length ? <ul>{bankTips.map((t, i) => <li key={i}>{t.examples?.length ? <button className="tip-link" onClick={() => setExTip(t)}>{t.text}<span className="tip-n">예시 {t.examples.length}</span></button> : t.text}{t.evidence && <span className="tip-ev">{t.evidence}</span>}</li>)}</ul> : <p className="muted small">없어</p>}
                  </section>
                  <section>
                    <h4>내 팁{stale && <span className="badge warn">새 기록</span>}</h4>
                    {errs[skill] && <div className="error small">{errs[skill]}</div>}
                    {mine?.tips.length ? (
                      <ul>{mine.tips.map((t, i) => (
                        <li key={i}>{t.text}
                          {t.from.map(id => { const sm = r?.samples.find(x => x.e.q.id === id); const q = sm?.e.q ?? bankById.get(id); return q ? <button key={id} className="qid-chip" onClick={() => setPreview({ q, ans: sm?.e.ans ?? '' })}>{id}</button> : null })}
                        </li>
                      ))}</ul>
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
      {exTip && <TipExamples tip={exTip} bankById={bankById} onClose={() => setExTip(null)} />}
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

/** The real questions behind a tip, answer shown, with the pattern highlighted (words) and labelled (tags). */
function TipExamples({ tip, bankById, onClose }: { tip: Tip; bankById: Map<string, Question>; onClose: () => void }) {
  const list = (tip.examples ?? []).filter(e => bankById.has(e.id))
  const [k, setK] = useState(0)
  const ex = list[Math.min(k, list.length - 1)]
  const q0 = ex ? bankById.get(ex.id)! : null
  const q = q0 && ex ? { ...q0, choices: q0.choices.map((c, i) => {
    const m = ex.marks.filter(x => x.c === i)
    const html = markHtml(c, m.flatMap(x => x.words))
    return m.length ? `${html} ${m.map(x => `<span class="tip-tag ${'ABCD'[i] === q0.answer ? 'ok' : 'bad'}">${x.tag}</span>`).join(' ')}` : html
  }) } : null
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal tip-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div><b>예시</b> · {tip.text}</div>
          <button className="x" onClick={onClose}>×</button>
        </div>
        {!q ? <p className="muted">문제은행에 이 예시 문제가 없어. Upload에서 문제은행을 먼저 가져와줘.</p> : (
          <>
            <div className="tip-nav">
              <button className="btn sm" disabled={k === 0} onClick={() => setK(k - 1)}>‹</button>
              <span>{k + 1} / {list.length} · {q.id} · {q.difficulty}</span>
              <button className="btn sm" disabled={k >= list.length - 1} onClick={() => setK(k + 1)}>›</button>
            </div>
            <QuestionReview key={q.id} q={q} show yourAnswer={undefined} />
          </>
        )}
      </div>
    </div>
  )
}
