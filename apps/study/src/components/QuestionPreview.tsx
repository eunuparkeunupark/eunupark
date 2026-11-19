import { useState } from 'react'
import type { Question } from '../lib/types'
import { ChoiceBody, Figure, Html, Passage } from './QuestionContent'
import { answerLabel, isCorrect } from '../lib/grading'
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
  const math = q.section === 'MATH'
  const n = math ? (q.choiceImgs?.length ?? 0) : q.choices.length
  return (
    <div className="review-q vocab-src" data-qid={q.id}>
      <div className={`review-cols ${math ? 'math' : ''}`}>
        <div className="review-passage"><Passage parts={q.passage} native={math} /></div>
        <div className="review-right">
          {q.prompt && <p className="prompt"><Html html={q.prompt} /></p>}
          {q.type === 'spr' ? (
            <div className="spr-review">
              <div className="spr-label">Student-produced response</div>
              <div className="spr-given">{show ? (yourAnswer ? <>내 답: <b>{yourAnswer}</b> {isCorrect(q, yourAnswer) ? '✓' : '✗'}</> : '답 안 씀') : '정답 · 해설 보기를 누르면 채점돼'}</div>
            </div>
          ) : (
            <div className="choices static">
              {Array.from({ length: n }, (_, i) => {
                const L = 'ABCD'[i]
                const cls = show ? (L === q.answer ? 'correct' : L === yourAnswer ? 'wrong' : '') : ''
                return (
                  <div key={L} className={`choice ${cls}`}>
                    <span className="letter">{L}</span>
                    <ChoiceBody q={q} i={i} />
                    {show && L === yourAnswer && <span className="tag">내 답</span>}
                  </div>
                )
              })}
            </div>
          )}
          {show && q.type !== 'spr' && yourAnswer === '' && <div className="muted">답 안 씀</div>}
          {show && (
            <div className="rationale">
              <div className="ca">Correct Answer: {answerLabel(q)}</div>
              {q.rationaleImg && q.rationaleImg.type === 'img' && <Figure part={q.rationaleImg} native zoom={1.15} />}
              {q.rationale.map((r, i) => <p key={i} dangerouslySetInnerHTML={{ __html: r }} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
