/**
 * 검색어별 반응 (Firestore). 화면에는 label 만 쓴다(emoji 는 예전 값, 저장 키는 id).
 * 집계는 votes 서브컬렉션을 구독해 클라이언트에서 합산한다.
 */

import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

export const REACTION_TYPES = [
  { id: 'hot', emoji: '🔥', label: '핫함' },
  { id: 'wow', emoji: '😮', label: '놀람' },
  { id: 'sad', emoji: '😢', label: '안타까움' },
  { id: 'laugh', emoji: '😂', label: '웃김' },
  { id: 'think', emoji: '🤔', label: '궁금' },
]

const REACTION_IDS = new Set(REACTION_TYPES.map((item) => item.id))

function emptyCounts() {
  return Object.fromEntries(REACTION_TYPES.map((item) => [item.id, 0]))
}

/** 한글/특수문자 안전 doc id (region + base64url keyword) */
export function reactionDocId(keyword, region = 'KR') {
  const q = String(keyword || '').trim()
  const geo = String(region || 'KR').trim() || 'KR'
  const bytes = new TextEncoder().encode(q)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `${geo}_${encoded}`
}

function votesCollectionRef(keyword, region) {
  if (!db) return null
  const id = reactionDocId(keyword, region)
  return collection(db, 'keywordReactions', id, 'votes')
}

function voteDocRef(keyword, region, uid) {
  if (!db || !uid) return null
  const id = reactionDocId(keyword, region)
  return doc(db, 'keywordReactions', id, 'votes', uid)
}

/**
 * votes 실시간 구독. counts + 내 반응을 콜백으로 전달.
 * @returns {() => void} unsubscribe
 */
export function subscribeReactions(keyword, region, uid, onChange) {
  const col = votesCollectionRef(keyword, region)
  if (!col) {
    onChange({ counts: emptyCounts(), myReaction: null, error: null })
    return () => {}
  }

  return onSnapshot(
    col,
    (snapshot) => {
      const counts = emptyCounts()
      let myReaction = null

      snapshot.forEach((voteSnap) => {
        const type = voteSnap.data()?.type
        if (!REACTION_IDS.has(type)) return
        counts[type] += 1
        if (uid && voteSnap.id === uid) myReaction = type
      })

      onChange({ counts, myReaction, error: null })
    },
    (error) => {
      onChange({
        counts: emptyCounts(),
        myReaction: null,
        error: error?.message || '반응을 불러오지 못했어요.',
      })
    },
  )
}

/**
 * 내 반응 설정. 같은 type이면 취소, 다르면 교체.
 */
export async function setMyReaction(keyword, region, uid, type) {
  if (!db) throw new Error('Firebase가 설정되지 않았어요.')
  if (!uid) throw new Error('로그인이 필요해요.')
  if (!REACTION_IDS.has(type)) throw new Error('지원하지 않는 반응이에요.')

  const ref = voteDocRef(keyword, region, uid)
  if (!ref) throw new Error('반응을 저장할 수 없어요.')

  // 부모 메타(없으면 생성) — 규칙은 auth 사용자만 허용
  const parentRef = doc(db, 'keywordReactions', reactionDocId(keyword, region))
  await setDoc(
    parentRef,
    {
      keyword: String(keyword || '').trim(),
      region: String(region || 'KR').trim() || 'KR',
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )

  // 현재 내 표는 구독 상태에서 알 수 있으므로, 호출측에서 toggle을 결정해 type 또는 null을 넘긴다.
  await setDoc(ref, {
    type,
    updatedAt: serverTimestamp(),
  })
}

export async function clearMyReaction(keyword, region, uid) {
  if (!db) throw new Error('Firebase가 설정되지 않았어요.')
  if (!uid) throw new Error('로그인이 필요해요.')

  const ref = voteDocRef(keyword, region, uid)
  if (!ref) throw new Error('반응을 삭제할 수 없어요.')
  await deleteDoc(ref)
}
