import { useState } from 'react'
import { useApp } from '../lib/app'
import { callAI } from '../lib/ai'
import { wordSection } from '../lib/words'
import type { MyWord } from '../lib/types'

type Lvl = '상' | '중' | '하' | '최하'
interface Out { items?: { i: number; lvl: Lvl }[]; merges?: { keep: number; drop: number[]; why?: string }[] }
interface Merge { keep: number; drop: number[]; why: string; on: boolean }

const BATCH = 120
const TIER: Record<string, 1 | 2 | 3> = { 상: 1, 중: 2, 하: 3 }

/**
 * AI 단어 정리 (Sonnet): rates every MY word 상/중/하/최하 and finds duplicate forms (eat/eating).
 * Nothing changes until you press 적용: 최하 words are deleted, duplicates are merged into one entry.
 */
export default function WordTriage({ onClose }: { onClose: () => void }) {
  const { words: liveWords, saveWords, bankById } = useApp()
  // the list as it was when the analysis ran (indexes below point into it)
  const [words, setSnap] = useState<MyWord[]>(liveWords)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)
  const [err, setErr] = useState('')
  const [lvl, setLvl] = useState<Map<number, Lvl> | null>(null)
  const [del, setDel] = useState<Set<number>>(new Set())
  const [merges, setMerges] = useState<Merge[]>([])
  const [applied, setApplied] = useState('')

  // alphabetical batches, so forms of one word (eat, eating) land in the same batch

  async function run() {
    setBusy(true); setErr(''); setDone(0); setSnap(liveWords)
    const words = liveWords
    const order = words.map((_, i) => i).sort((a, b) => words[a].w.toLowerCase().localeCompare(words[b].w.toLowerCase()))
    const L = new Map<number, Lvl>(); const M: Merge[] = []
    const batches: number[][] = []
    for (let k = 0; k < order.length; k += BATCH) batches.push(order.slice(k, k + BATCH))
    try {
      let next = 0, finished = 0
      const worker = async () => {
        while (next < batches.length) {
          const ids = batches[next++]
          const r = await callAI<Out>({ task: 'word_triage', words: ids.map(i => ({ i, w: words[i].w, m: words[i].m || words[i].def || '', sec: wordSection(words[i], bankById) })) })
          for (const it of r.items ?? []) if (ids.includes(it.i) && ['상', '중', '하', '최하'].includes(it.lvl)) L.set(it.i, it.lvl)
          for (const g of r.merges ?? []) {
            const drop = (g.drop ?? []).filter(d => ids.includes(d) && d !== g.keep)
            if (ids.includes(g.keep) && drop.length) M.push({ keep: g.keep, drop, why: g.why ?? '', on: true })
          }
          setDone(++finished * BATCH)
        }
      }
      await Promise.all([worker(), worker(), worker()])
      setLvl(L); setMerges(M)
      // 최하 → delete, unless the word is the one kept in a merge
      const keeps = new Set(M.map(g => g.keep))
      setDel(new Set([...L.entries()].filter(([i, v]) => v === '최하' && !keeps.has(i)).map(([i]) => i)))
    } catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }

  async function apply() {
    if (!lvl) return
    const dropped = new Set<number>()
    const patch = new Map<number, Partial<MyWord>>()
    for (const g of merges) {
      if (!g.on) continue
      const k = words[g.keep]
      const extra = g.drop.map(d => words[d]).filter(d => !dropped.has(words.indexOf(d)))
      // keep the base form; fill in what it is missing from the dropped forms
      patch.set(g.keep, {
        m: k.m || extra.find(x => x.m)?.m,
        s: k.s || extra.find(x => x.s)?.s,
        ctx: k.ctx || extra.find(x => x.ctx)?.ctx,
        qid: k.qid || extra.find(x => x.qid)?.qid,
      })
      g.drop.forEach(d => dropped.add(d))
    }
    del.forEach(i => dropped.add(i))
    const idOf = (w: MyWord) => `${w.at}|${w.w}`
    const byId = new Map(words.map((w, i) => [idOf(w), i]))
    const next = liveWords
      .filter(w => { const i = byId.get(idOf(w)); return i === undefined || !dropped.has(i) })
      .map(w => {
        const i = byId.get(idOf(w)); if (i === undefined) return w   // added after the analysis: untouched
        const v = lvl.get(i)
        const p = patch.get(i) ?? {}
        const out: MyWord = { ...w, ...Object.fromEntries(Object.entries(p).filter(([, x]) => x !== undefined)) }
        if (v && TIER[v]) out.t = TIER[v]
        return out
      })
    await saveWords(next)
    setApplied(`정리 완료: ${del.size}개 삭제, ${merges.filter(g => g.on).reduce((n, g) => n + g.drop.length, 0)}개 합침 · 남은 단어 ${next.length}개`)
  }

  const count = (v: Lvl) => (lvl ? [...lvl.values()].filter(x => x === v).length : 0)
  const label = (i: number) => `${words[i].w}${words[i].m ? ` (${words[i].m})` : ''}`
  const report = () => [
    `■ 삭제 (최하) ${del.size}개`, ...[...del].map(i => `- ${label(i)}`), '',
    `■ 합친 단어 ${merges.filter(g => g.on).length}묶음`, ...merges.filter(g => g.on).map(g => `- ${words[g.keep].w} ← ${g.drop.map(d => words[d].w).join(', ')}${g.why ? ` (${g.why})` : ''}`),
  ].join('\n')

  return (
    <div className="pause-bg" onClick={() => !busy && onClose()}>
      <div className="pause triage" onClick={e => e.stopPropagation()}>
        <h3>AI 단어 정리 · 내 단어 {liveWords.length}개</h3>
        {applied ? (
          <>
            <p>{applied}</p>
            <div className="btn-row"><button className="btn sm" onClick={() => navigator.clipboard?.writeText(report())}>정리 내역 복사</button><button className="btn primary sm" onClick={onClose}>닫기</button></div>
          </>
        ) : !lvl ? (
          <>
            <p className="muted">Sonnet이 단어마다 <b>상</b>(SAT 빈출) · <b>중</b>(적당히 나옴) · <b>하</b>(가끔 나옴) · <b>최하</b>(일회용·과학 용어)를 매기고, 같은 뜻의 겹치는 형태(eat / eating)를 찾아. 적용하기 전에 결과를 먼저 보여줘.</p>
            {err && <div className="error small">{err}</div>}
            <div className="btn-row">
              <button className="btn sm" disabled={busy} onClick={onClose}>취소</button>
              <button className="btn primary sm" disabled={busy || liveWords.length === 0} onClick={run}>{busy ? `분석 중… ${Math.min(done, liveWords.length)} / ${liveWords.length}` : '분석 시작'}</button>
            </div>
          </>
        ) : (
          <>
            <div className="triage-counts">
              <span className="lvl l1">상 {count('상')}</span><span className="lvl l2">중 {count('중')}</span><span className="lvl l3">하 {count('하')}</span><span className="lvl l4">최하 {count('최하')}</span>
            </div>
            <div className="triage-cols">
              <div>
                <b>삭제할 단어 (최하) · {del.size}</b>
                <div className="triage-list">
                  {[...lvl.entries()].filter(([, v]) => v === '최하').map(([i]) => (
                    <label key={i}><input type="checkbox" checked={del.has(i)} onChange={() => setDel(s => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n })} />{label(i)}</label>
                  ))}
                  {count('최하') === 0 && <span className="muted">없어</span>}
                </div>
              </div>
              <div>
                <b>합칠 단어 · {merges.filter(g => g.on).length}묶음</b>
                <div className="triage-list">
                  {merges.map((g, k) => (
                    <label key={k}><input type="checkbox" checked={g.on} onChange={() => setMerges(ms => ms.map((x, j) => (j === k ? { ...x, on: !x.on } : x)))} />
                      <span><b>{words[g.keep].w}</b> ← {g.drop.map(d => words[d].w).join(', ')}{g.why && <em> · {g.why}</em>}</span>
                    </label>
                  ))}
                  {merges.length === 0 && <span className="muted">겹치는 단어가 없어</span>}
                </div>
              </div>
            </div>
            <p className="muted small">체크를 빼면 그 단어는 그대로 둬. 나머지 단어에는 상·중·하가 붙고, R&W 단어장의 Important / Normal / Less Important 필터에도 같이 걸려.</p>
            <div className="btn-row">
              <button className="btn sm" onClick={() => navigator.clipboard?.writeText(report())}>내역 복사</button>
              <button className="btn sm" onClick={onClose}>취소</button>
              <button className="btn primary sm" onClick={apply}>적용</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
