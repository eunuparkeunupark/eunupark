// 계정 공통 설정(언어). Firestore wae_prefs/{uid} = { lang, updatedAt } — 서버(Admin SDK)만 읽고 쓴다.
// 브라우저는 wae_lang 쿠키(Domain=.eunupark.com, JS 에서 읽음)로 페이지를 열자마자 적용하고,
// 로그인돼 있으면 /api/session 의 user.prefs 가 그 값을 맞춘다(계정 값이 이긴다).
import { settings } from './config.js'
import { applyCors, json, readCookie } from './http.js'
import { handleProfile } from './profile.js'

export const PREFS = 'wae_prefs'
export const LANGS = ['en', 'ko']
export const LANG_COOKIE = 'wae_lang'

export function cleanPrefs(input) {
  const out = {}
  if (input && LANGS.includes(input.lang)) out.lang = input.lang
  return out
}

export async function readPrefs(db, uid) {
  const snap = await db.collection(PREFS).doc(uid).get()
  return snap.exists ? cleanPrefs(snap.data()) : {}
}

export function langCookie(lang) {
  const { cookieDomain } = settings()
  const attrs = [`${LANG_COOKIE}=${lang}`, 'Path=/', `Max-Age=${60 * 60 * 24 * 365}`, 'Secure', 'SameSite=Lax']
  if (cookieDomain) attrs.push(`Domain=${cookieDomain}`)
  return attrs.join('; ')
}

// POST /api/prefs { lang } — 로그인한 사람의 설정 저장(*.eunupark.com 에서만)
export function prefsHandler(deps) {
  return async function handler(req, res) {
    if (await handleProfile(req, res, deps)) return // 프로필(아이디·이름·사진)
    const allowed = applyCors(req, res, 'GET, POST')
    if (req.method === 'OPTIONS') return res.status(allowed ? 204 : 403).end()
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST, OPTIONS')
      return json(res, 405, { error: 'method_not_allowed' })
    }
    if (!allowed || !req.headers.origin) return json(res, 403, { error: 'bad_origin' })
    const prefs = cleanPrefs(req.body)
    if (!prefs.lang) return json(res, 400, { error: 'bad_prefs' })
    const cookie = readCookie(req)
    if (!cookie) return json(res, 401, { error: 'not_signed_in' })
    let claims
    try {
      claims = await deps.auth().verifySessionCookie(cookie, true)
    } catch {
      return json(res, 401, { error: 'not_signed_in' })
    }
    try {
      await deps.db().collection(PREFS).doc(claims.uid).set({ ...prefs, updatedAt: Date.now() }, { merge: true })
    } catch (err) {
      console.error('prefs save failed:', err?.code ?? err?.message)
      return json(res, 500, { error: 'save_failed' })
    }
    res.setHeader('Set-Cookie', langCookie(prefs.lang))
    return json(res, 200, { ok: true, prefs })
  }
}
