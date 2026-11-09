import { useState } from 'react'
import type { Question } from '../lib/types'
import { Html, Passage } from './QuestionContent'
import DiffBars from './DiffBars'

export default function QuestionPreview({ q, onClose, yourAnswer }: { q: Question; onClose: () => void; yourAnswer?: string }) {
  const [show, setShow] = useState(yourAnswer !== undefined)
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <b>{q.id}</b> · {q.domain} · {q.skill} · <DiffBars d={q.difficulty} /> {q.difficulty}
          </div>
          <button className="x" onClick={onClose}>×</button>
        </div>
        <QuestionReview q={q} show={show} yourAnswer={yourAnswer} />
        {!show && <button className="pill" onClick={() => setShow(true)}>정답 · 해설 보기</button>}
      </div>
    </div>
  )
}

export function QuestionReview({ q, show, yourAnswer }: { q: Question; show: boolean; yourAnswer?: string }) {
  return (
    <div className="review-q vocab-src" data-qid={q.id}>
      <div className="review-cols">
        <div className="review-passage"><Passage parts={q.passage} /></div>
        <div className="review-right">
          <p className="prompt"><Html html={q.prompt} /></p>
          <div className="choices static">
            {q.choices.map((c, i) => {
              const L = 'ABCD'[i]
              const cls = show ? (L === q.answer ? 'correct' : L === yourAnswer ? 'wrong' : '') : ''
              return (
                <div key={L} className={`choice ${cls}`}>
                  <span className="letter">{L}</span>
                  <Html html={c} />
                  {show && L === yourAnswer && <span className="tag">내 답</span>}
                </div>
              )
            })}
          </div>
          {show && yourAnswer === '' && <div className="muted">답 안 씀</div>}
          {show && (
            <div className="rationale">
              <div className="ca">Correct Answer: {q.answer}</div>
              {q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
