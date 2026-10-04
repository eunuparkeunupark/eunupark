/**
 * 날짜별 TOP10 스냅샷 (Firestore).
 * Google이 실검의 "특정 과거 날짜" 조회를 더 이상 지원하지 않으므로
 * (Trending Now는 24H/1주 롤링 창만 제공, 예전 dailytrends API는 폐지됨),
 * 우리가 직접 매일 기록해 둔 것만 나중에 날짜로 다시 볼 수 있다.
 * 즉 이 기능을 켠 날짜 이전의 "과거"는 원천적으로 복구 불가능하다.
 */

import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'

function docId(geo, dateStr) {
  return `${geo}_${dateStr}`
}

export function todayDateString() {
  return new Date().toISOString().slice(0, 10)
}

/**
 * 오늘치 TOP10을 best-effort로 한 번만 기록한다.
 * 이미 기록돼 있으면 규칙상 update가 막혀 있어 조용히 실패 — 정상 동작이라 무시한다.
 */
export async function archiveDailyTop10(geo, trends) {
  if (!db || !Array.isArray(trends) || trends.length === 0) return
  const dateStr = todayDateString()
  try {
    await setDoc(doc(db, 'dailyTrends', docId(geo, dateStr)), {
      geo,
      date: dateStr,
      trends: trends.slice(0, 10),
      createdAt: serverTimestamp(),
    })
  } catch {
    // 이미 기록된 날짜(permission-denied) 또는 미설정 Firebase — 조용히 무시.
  }
}

/**
 * 특정 날짜의 기록된 TOP10을 읽는다. 없으면 null.
 */
export async function fetchArchivedTrends(geo, dateStr) {
  if (!db) return null
  const snap = await getDoc(doc(db, 'dailyTrends', docId(geo, dateStr)))
  if (!snap.exists()) return null
  const data = snap.data()
  return Array.isArray(data?.trends) ? data.trends : null
}
