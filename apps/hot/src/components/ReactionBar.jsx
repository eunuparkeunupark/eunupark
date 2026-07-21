import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import {
  REACTION_TYPES,
  clearMyReaction,
  setMyReaction,
  subscribeReactions,
} from '../data/reactions'
import { isFirebaseConfigured } from '../lib/firebase'

function ReactionBar({ keyword, region = 'KR' }) {
  const { user, loading: authLoading, signInWithGoogle } = useAuth()
  const [counts, setCounts] = useState(() =>
    Object.fromEntries(REACTION_TYPES.map((item) => [item.id, 0])),
  )
  const [myReaction, setMyReactionState] = useState(null)
  const [busy, setBusy] = useState(false)
  const [hint, setHint] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isFirebaseConfigured || !keyword?.trim()) return undefined

    const unsubscribe = subscribeReactions(keyword, region, user?.uid || null, (next) => {
      setCounts(next.counts)
      setMyReactionState(next.myReaction)
      setError(next.error)
    })

    return unsubscribe
  }, [keyword, region, user?.uid])

  if (!isFirebaseConfigured || authLoading) return null

  const handleClick = async (type) => {
    setHint(null)
    setError(null)

    if (!user) {
      setHint('로그인하면 반응할 수 있어요')
      try {
        await signInWithGoogle()
      } catch {
        // AuthContext가 에러를 보관
      }
      return
    }

    if (busy) return
    setBusy(true)
    try {
      if (myReaction === type) {
        await clearMyReaction(keyword, region, user.uid)
      } else {
        await setMyReaction(keyword, region, user.uid, type)
      }
    } catch (err) {
      setError(err?.message || '반응을 저장하지 못했어요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      <div
        className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
        role="group"
        aria-label="검색어 반응"
      >
        {REACTION_TYPES.map((reaction) => {
          const selected = myReaction === reaction.id
          const count = counts[reaction.id] || 0
          return (
            <button
              key={reaction.id}
              type="button"
              disabled={busy}
              title={reaction.label}
              aria-pressed={selected}
              aria-label={`${reaction.label} ${count}`}
              onClick={() => handleClick(reaction.id)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-sm transition-all duration-150 ease-out
                ${
                  selected
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:bg-neutral-50'
                }
                ${busy ? 'opacity-60' : ''}`}
            >
              <span aria-hidden="true" className="text-base leading-none">
                {reaction.emoji}
              </span>
              <span className={`min-w-[1ch] text-xs font-semibold tabular-nums ${selected ? 'text-white' : 'text-neutral-500'}`}>
                {count}
              </span>
            </button>
          )
        })}
      </div>
      {hint && (
        <p className="text-xs text-neutral-500" role="status">
          {hint}
        </p>
      )}
      {error && (
        <p className="max-w-sm text-center text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export default ReactionBar
