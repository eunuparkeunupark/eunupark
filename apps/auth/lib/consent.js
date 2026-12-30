// 가입·로그인 동의: 이용약관 + 개인정보 처리방침 + 만 14세 이상. wae_members/{uid}.consent = { v, at }.
// 글(apps/home/terms.html·privacy.html)의 중요한 내용이 바뀌면 VERSION 을 그 날짜로 올린다 → 모두에게 다음 로그인 때 다시 묻는다.
import { MEMBERS } from './members.js'

export const CONSENT_VERSION = '2026-12-30.2'

/** 지금 판에 동의한 적이 없으면 true. agree = 로그인 화면이 보낸 동의한 판. */
export const needsConsent = (member, agree) => member?.consent?.v !== CONSENT_VERSION && agree !== CONSENT_VERSION

export async function saveConsent(db, uid, now = Date.now()) {
  await db.collection(MEMBERS).doc(uid).set({ consent: { v: CONSENT_VERSION, at: now } }, { merge: true })
}
