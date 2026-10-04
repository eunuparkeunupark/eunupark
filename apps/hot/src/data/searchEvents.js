/**
 * WhyHot 자체 트렌드용 신호 기록 (Firestore searchEvents).
 * 검색창 입력(search)과 목록 클릭(click)을 "익명 방문자 × 하루 × 키워드" 1건으로만 남긴다.
 * 문서 ID에 방문자·날짜·키워드가 들어가고 규칙이 create만 허용하므로, 한 사람이 같은
 * 단어를 반복해도 그날은 1건뿐이다 — 횟수가 아니라 "몇 명이 찾았나"로 세기 위한 설계.
 * 저장하는 건 키워드·날짜·지역·익명 ID뿐이고 개인정보는 받지 않는다.
 */

import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { isSpamKeyword, normalizeKey } from './issueRank'
import { todayDateString } from './trendsArchive'

const VISITOR_STORAGE_KEY = 'whyhot.visitorId'
const MAX_KEYWORD_LENGTH = 60
const KINDS = new Set(['search', 'click'])

let memoryVisitorId = null
const sentThisSession = new Set()

function randomId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '')
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

function getVisitorId() {
  try {
    const stored = localStorage.getItem(VISITOR_STORAGE_KEY)
    if (stored) return stored
    const created = randomId()
    localStorage.setItem(VISITOR_STORAGE_KEY, created)
    return created
  } catch {
    // 저장소 차단(사생활 보호 모드 등) — 이 탭 안에서만 같은 ID를 쓴다.
    if (!memoryVisitorId) memoryVisitorId = randomId()
    return memoryVisitorId
  }
}

async function hashKey(key) {
  const bytes = new TextEncoder().encode(key)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * best-effort: 실패(오프라인, 이미 기록된 날짜의 permission-denied 등)는 모두 조용히 무시한다.
 */
export async function recordSearchEvent(kind, geo, rawKeyword) {
  if (!db || !KINDS.has(kind)) return

  const keyword = String(rawKeyword || '').trim().replace(/\s+/g, ' ')
  if (!keyword || keyword.length > MAX_KEYWORD_LENGTH || isSpamKeyword(keyword)) return
  const key = normalizeKey(keyword)
  if (!key) return

  try {
    const date = todayDateString()
    const visitorId = getVisitorId()
    const docId = `${geo}_${date}_${visitorId}_${kind}_${await hashKey(key)}`
    if (sentThisSession.has(docId)) return
    sentThisSession.add(docId)

    await setDoc(doc(db, 'searchEvents', docId), {
      kind,
      geo,
      date,
      keyword,
      key,
      vid: visitorId,
      createdAt: serverTimestamp(),
    })
  } catch {
    // 조용히 무시.
  }
}
