import { useState } from 'react'
import { useApp } from '../lib/app'
import { callAI } from '../lib/ai'
import { applyEdits, loadWordData, wordSection } from '../lib/words'
import type { MyWord, WordEdit } from '../lib/types'

type Lvl = '상' | '중' | '하' | '최하'
interface Out { items?: { i: number; lvl: Lvl }[]; merges?: { keep: number; drop: number[]; why?: string }[] }
interface Merge { keep: number; drop: number[]; why: string; on: boolean }
type Deck = 'rw' | 'math' | 'conv'
/** One word of any list: your own (MY) or a built-in deck entry (changed through word edits). */
interface Entry { w: string; m: string; sec: 'RW' | 'MATH'; my?: MyWord; deck?: Deck; n?: number; where: string }

const BATCH = 120
const WORKERS = 4
const TIER: Record<string, 1 | 2 | 3> = { 상: 1, 중: 2, 하: 3 }
const DECK_NAME: Record<Deck, string> = { rw: 'R&W', math: 'Math', conv: 'Conversion' }

/**
 * AI 단어 정리 (Sonnet): rates every word — your MY words and the built-in R&W / Math / Conversion lists —
 * 상/중/하/최하 and finds duplicate forms (eat/eating). Nothing changes until you press 적용:
 * 최하 words are deleted, duplicates are merged into one entry, the rest get their level.
 */
export default function WordTriage({ onClose }: { onClose: () => void }) {
  const { words: liveWords, saveWords, bankById, wordEdits, saveWordEdits } = useApp()
  const [entries, setEntries] = useState<Entry[]>([])
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)
  const [err, setErr] = useState('')
  const [lvl, setLvl] = useState<Map<number, Lvl> | null>(null)
  const [del, setDel] = useState<Set<number>>(new Set())
  const [merges, setMerges] = useState<Merge[]>([])
  const [applied, setApplied] = useState('')
  const [view, setView] = useState<Lvl>('상')
  const [q, setQ] = useState('')

  async function collect(): Promise<Entry[]> {
    const data = await loadWordData()
    const out: Entry[] = liveWords.map(w => ({ w: w.w, m: w.m || w.def || '', sec: wordSection(w, bankById), my: w, where: 'MY' }))
    for (const d of ['rw', 'math', 'conv'] as Deck[]) {
      for (const x of applyEdits(data[d], d, wordEdits)) out.push({ w: x.w, m: x.m, sec: d === 'math' ? 'MATH' : 'RW', deck: d, n: x.n, where: DECK_NAME[d] })
    }
    return out
  }

  async function run() {
    setBusy(true); setErr(''); setDone(0)
    try {
      const all = await collect()
      setEntries(all); setTotal(all.length)
      // alphabetical batches, so forms of one word (eat, eating) land in the same batch
      const order = all.map((_, i) => i).sort((a, b) => all[a].w.toLowerCase().localeCompare(all[b].w.toLowerCase()))
      const batches: number[][] = []
      for (let k = 0; k < order.length; k += BATCH) batches.push(order.slice(k, k + BATCH))
      const L = new Map<number, Lvl>(); const M: Merge[] = []
      let next = 0, words = 0, failed = 0
      const worker = async () => {
        while (next < batches.length) {
          const ids = batches[next++]
          let r: Out | null = null
          for (let t = 0; t < 2 && !r; t++) {
            try { r = await callAI<Out>({ task: 'word_triage', words: ids.map(i => ({ i, w: all[i].w, m: all[i].m, sec: all[i].sec })) }) }
            catch (e) { if (t === 1) { failed++; setErr((e as Error).message) } }
          }
          for (const it of r?.items ?? []) if (ids.includes(it.i) && ['상', '중', '하', '최하'].includes(it.lvl)) L.set(it.i, it.lvl)
          for (const g of r?.merges ?? []) {
            const drop = (g.drop ?? []).filter(d => ids.includes(d) && d !== g.keep)
            if (ids.includes(g.keep) && drop.length) M.push({ keep: g.keep, drop, why: g.why ?? '', on: true })
          }
          words += ids.length; setDone(words)
        }
      }
      await Promise.all(Array.from({ length: WORKERS }, worker))
      if (failed === batches.length) throw new Error('분석에 실패했어')
      setLvl(L); setMerges(M)
      const keeps = new Set(M.map(g => g.keep))
      setDel(new Set([...L.entries()].filter(([i, v]) => v === '최하' && !keeps.has(i)).map(([i]) => i)))
      if (failed) setErr(`${failed}묶음(약 ${failed * BATCH}개)은 실패해서 그대로 둬. 다시 돌리면 그 단어들도 정리돼.`)
    } catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }

  async function apply() {
    if (!lvl) return
    const dropped = new Set<number>()
    const myPatch = new Map<MyWord, Partial<MyWord>>()
    for (const g of merges) {
      if (!g.on) continue
      const k = entries[g.keep]
      const extra = g.drop.map(d => entries[d])
      if (k.my) {
        const ex = extra.map(e => e.my).filter((x): x is MyWord => !!x)
        myPatch.set(k.my, { m: k.my.m || extra.find(e => e.m)?.m, s: k.my.s || ex.find(x => x.s)?.s, ctx: k.my.ctx || ex.find(x => x.ctx)?.ctx, qid: k.my.qid || ex.find(x => x.qid)?.qid })
      }
      g.drop.forEach(d => dropped.add(d))
    }
    del.forEach(i => dropped.add(i))

    // MY words
    const myIdx = new Map<MyWord, number>(); entries.forEach((e, i) => { if (e.my) myIdx.set(e.my, i) })
    const nextWords = liveWords
      .filter(w => { const i = myIdx.get(w); return i === undefined || !dropped.has(i) })
      .map(w => {
        const i = myIdx.get(w); if (i === undefined) return w   // added after the analysis: untouched
        const p = myPatch.get(w) ?? {}
        const out: MyWord = { ...w, ...Object.fromEntries(Object.entries(p).filter(([, x]) => x !== undefined)) }
        const v = lvl.get(i); if (v && TIER[v]) out.t = TIER[v]
        return out
      })
    // built-in words: delete / level through word edits
    const edits: Record<string, WordEdit> = {}
    entries.forEach((e, i) => {
      if (!e.deck) return
      const key = `${e.deck}-${e.n}`
      if (dropped.has(i)) edits[key] = { ...(wordEdits[key] ?? {}), del: true }
      else { const v = lvl.get(i); if (v && TIER[v]) edits[key] = { ...(wordEdits[key] ?? {}), t: TIER[v] } }
    })
    await saveWords(nextWords)
    await saveWordEdits(cur => ({ ...cur, ...edits }))
    const mergedN = merges.filter(g => g.on).reduce((n, g) => n + g.drop.length, 0)
    setApplied(`정리 완료: ${del.size}개 삭제, ${mergedN}개 합침 · 전체 ${entries.length - dropped.size}개 남음`)
  }

  function setLevel(i: number, v: Lvl) {
    setLvl(m => { const n = new Map(m); n.set(i, v); return n })
    setDel(s => { const n = new Set(s); v === '최하' ? n.add(i) : n.delete(i); return n })
  }

  const count = (v: Lvl) => (lvl ? [...lvl.values()].filter(x => x === v).length : 0)
  const label = (i: number) => `${entries[i].w}${entries[i].m ? ` (${entries[i].m})` : ''}`
  const tag = (i: number) => <span className="muted">{entries[i].where}</span>
  const report = () => [
    `■ 삭제 (최하) ${del.size}개`, ...[...del].map(i => `- [${entries[i].where}] ${label(i)}`), '',
    `■ 합친 단어 ${merges.filter(g => g.on).length}묶음`, ...merges.filter(g => g.on).map(g => `- ${entries[g.keep].w} ← ${g.drop.map(d => entries[d].w).join(', ')}${g.why ? ` (${g.why})` : ''}`),
  ].join('\n')

  return (
    <div className="pause-bg" onClick={() => !busy && onClose()}>
      <div className="pause triage" onClick={e => e.stopPropagation()}>
        <h3>AI 단어 정리 · 전체 단어</h3>
        {applied ? (
          <>
            <p>{applied}</p>
            <div className="btn-row"><button className="btn sm" onClick={() => navigator.clipboard?.writeText(report())}>정리 내역 복사</button><button className="btn primary sm" onClick={onClose}>닫기</button></div>
          </>
        ) : !lvl ? (
          <>
            <p className="muted">내 단어(MY)와 R&W · Math · Conversion 단어장 전체를 Sonnet이 <b>상</b>(SAT 빈출) · <b>중</b>(적당히 나옴) · <b>하</b>(가끔 나옴) · <b>최하</b>(일회용·과학 용어)로 매기고, 같은 뜻의 겹치는 형태(eat / eating)를 찾아. 단어가 많으면 몇 분 걸려. 적용하기 전에 결과를 먼저 보여줘.</p>
            {busy && <div className="pbar"><i style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>}
            {err && <div className="error small">{err}</div>}
            <div className="btn-row">
              <button className="btn sm" disabled={busy} onClick={onClose}>취소</button>
              <button className="btn primary sm" disabled={busy} onClick={run}>{busy ? `분석 중… ${done} / ${total || '…'}` : '분석 시작'}</button>
            </div>
          </>
        ) : (
          <>
            <div className="triage-counts">
              <span className="muted">{entries.length}개 중</span>
              <span className="lvl l1">상 {count('상')}</span><span className="lvl l2">중 {count('중')}</span><span className="lvl l3">하 {count('하')}</span><span className="lvl l4">최하 {count('최하')}</span>
            </div>
            {err && <div className="error small">{err}</div>}
            <div className="triage-cols">
              <div>
                <div className="triage-h"><b>삭제할 단어 (최하) · {del.size}</b>
                  <button className="link" onClick={() => setDel(new Set())}>전부 해제</button></div>
                <div className="triage-list">
                  {[...lvl.entries()].filter(([, v]) => v === '최하').map(([i]) => (
                    <label key={i}><input type="checkbox" checked={del.has(i)} onChange={() => setDel(s => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n })} /><span>{label(i)} {tag(i)}</span></label>
                  ))}
                  {count('최하') === 0 && <span className="muted">없어</span>}
                </div>
              </div>
              <div>
                <div className="triage-h"><b>합칠 단어 · {merges.filter(g => g.on).length}묶음</b>
                  <button className="link" onClick={() => setMerges(ms => ms.map(g => ({ ...g, on: false })))}>전부 해제</button></div>
                <div className="triage-list">
                  {merges.map((g, k) => (
                    <label key={k}><input type="checkbox" checked={g.on} onChange={() => setMerges(ms => ms.map((x, j) => (j === k ? { ...x, on: !x.on } : x)))} />
                      <span><b>{entries[g.keep].w}</b> ← {g.drop.map(d => entries[d].w).join(', ')}{g.why && <em> · {g.why}</em>}</span>
                    </label>
                  ))}
                  {merges.length === 0 && <span className="muted">겹치는 단어가 없어</span>}
                </div>
              </div>
            </div>
            <div>
              <div className="triage-h"><b>단계별 단어 · 바꾸고 싶으면 오른쪽에서 골라</b>
                <input className="triage-q" placeholder="검색" value={q} onChange={e => setQ(e.target.value)} /></div>
              <div className="triage-tabs">
                {(['상', '중', '하', '최하'] as Lvl[]).map((v, k) => (
                  <button key={v} className={`pill sm ${view === v ? 'on' : ''}`} onClick={() => setView(v)}><span className={`lvl l${k + 1}`}>{v}</span> {count(v)}</button>
                ))}
              </div>
              <div className="triage-list lv">
                {(() => {
                  const ql = q.trim().toLowerCase()
                  const ids = [...lvl.entries()].filter(([i, v]) => v === view && (!ql || entries[i].w.toLowerCase().includes(ql))).map(([i]) => i)
                    .sort((a, b) => entries[a].w.toLowerCase().localeCompare(entries[b].w.toLowerCase()))
                  if (!ids.length) return <span className="muted">없어</span>
                  return ids.slice(0, 600).map(i => (
                    <div key={i} className="lv-row"><span>{label(i)} {tag(i)}</span>
                      <select value={lvl.get(i)} onChange={e => setLevel(i, e.target.value as Lvl)}>
                        {(['상', '중', '하', '최하'] as Lvl[]).map(v => <option key={v} value={v}>{v}</option>)}
                      </select></div>
                  )).concat(ids.length > 600 ? [<span key="more" className="muted">…{ids.length - 600}개 더 (검색으로 찾아)</span>] : [])
                })()}
              </div>
            </div>
            <p className="muted small">체크를 빼면 그 단어는 그대로 둬. 나머지 단어에는 상·중·하가 붙고(R&W 단어장의 Important / Normal / Less Important = 상 / 중 / 하), 단어장 기본 단어는 <b>전체 수정 → 바꾼 것 되돌리기</b>로 원래대로 돌릴 수 있어.</p>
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
