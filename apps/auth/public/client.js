// 각 서비스(*.eunupark.com)가 불러다 쓰는 SSO 클라이언트. 의존성 없음.
//
//   import { fetchSession, goLogin, logout } from 'https://auth.eunupark.com/client.js'
//   import { signInWithCustomToken } from 'firebase/auth'
//
//   const s = await fetchSession()
//   if (s.user) await signInWithCustomToken(auth, s.customToken)  // Firestore 규칙의 request.auth.uid 유지
//   else goLogin()                                                // 로그인 후 현재 페이지로 복귀

export const AUTH_ORIGIN = 'https://auth.eunupark.com'

let firstSession = true

/**
 * user.handle = EP 아이디(모든 서비스 공통, 겹치지 않음), name·picture = EP 프로필. 바꾸는 곳은 eunupark.com/settings.
 * 아이디를 아직 안 정한 사람은 페이지를 열 때 auth 의 프로필 화면으로 보냈다가 돌아오게 한다(보고 있는 도중에는 안 보냄: 하던 일이 날아간다).
 * @returns {Promise<{user: null | {uid:string,email:string|null,name:string|null,picture:string|null,handle:string|null}, customToken?: string, error?: true}>}
 *   error:true 는 "서버에 못 닿음/서버 오류"다. 로그아웃(user:null)과 구분해서, 이때는 기존 로그인 상태를 건드리지 말 것.
 */
export async function fetchSession(authOrigin = AUTH_ORIGIN) {
  const first = firstSession
  firstSession = false
  try {
    const res = await fetch(`${authOrigin}/api/session`, { credentials: 'include' })
    if (!res.ok) return { user: null, error: true }
    const s = await res.json()
    if (first && s && s.user && s.user.setup && typeof window !== 'undefined' && window.top === window) {
      location.replace(loginUrl(location.href, authOrigin))
      return new Promise(() => {}) // 옮겨 가는 동안 로그인 전·후 화면이 번쩍이지 않게
    }
    // 정지·밴된 계정: 어느 서비스에서든 사유를 보여 주는 안내 화면을 덮어 띄운다
    if (s && s.blocked) showBlocked(s.blocked)
    // 공통 프로필 메뉴(Admin·Settings)가 읽는다
    if (typeof window !== 'undefined') window.__waeUser = s && s.user ? s.user : null
    if (s && s.user) syncPrefs(s.user.prefs || {}, authOrigin)
    if (s && s.user) startRecord(authOrigin); else stopRecord()
    return s
  } catch {
    return { user: null, error: true }
  }
}

/** EP 프로필 저장. { id?, name?, picture? } 바꿀 것만(picture: null = 없앰, data URL = 새 사진). 실패하면 Error(code) */
export async function saveProfile(profile, authOrigin = AUTH_ORIGIN) {
  const res = await fetch(`${authOrigin}/api/prefs`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile }) })
  const d = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(d.error || `http_${res.status}`), { code: d.error, nextIdAt: d.nextIdAt })
  if (window.__waeUser) Object.assign(window.__waeUser, { name: d.profile.name, picture: d.profile.picture, handle: d.profile.id })
  return d.profile // { id, name, picture }
}

// ───────────── 이용 기록(관리자 화면의 Record) ─────────────
// 로그인한 사람이 서비스를 열 때, 보고 있는 동안 5분마다, 화면을 떠날 때 한 번씩 알린다.
// 누구인지·어느 서비스인지는 서버가 쿠키와 Origin 으로 정한다(apps/auth/lib/record.js). 실패해도 서비스에는 영향이 없다.
const REC_EVERY = 5 * 60 * 1000
const REC_MIN = 30 * 1000
let recTimer = null, recLast = 0, recOrigin = ''

function sendRecord() {
  if (!recTimer || Date.now() - recLast < REC_MIN) return
  recLast = Date.now()
  // 본문·헤더 없는 요청이라 사전 요청(preflight) 없이 나가고, keepalive 라 페이지를 떠나도 끝까지 간다
  fetch(`${recOrigin}/api/record?p=${encodeURIComponent(location.pathname.slice(0, 100))}`, { method: 'POST', credentials: 'include', keepalive: true })
    .then((r) => { if (r.status === 401) stopRecord() }).catch(() => {})
}
const recVisible = () => { if (document.visibilityState === 'visible') sendRecord() }

function startRecord(authOrigin) {
  if (recTimer || typeof document === 'undefined') return
  if (!/^(?!auth\.|admin\.)[a-z0-9-]+\.eunupark\.com$/.test(location.hostname)) return
  recOrigin = authOrigin
  recTimer = setInterval(recVisible, REC_EVERY)
  document.addEventListener('visibilitychange', sendRecord) // 떠날 때와 돌아올 때
  recVisible()
}
function stopRecord() {
  if (!recTimer) return
  clearInterval(recTimer); recTimer = null; recLast = 0
  document.removeEventListener('visibilitychange', sendRecord)
}

// ───────────── 화면 오류 모으기(관리자 화면 Reports → 오류) ─────────────
// 잡히지 않은 오류의 글자와 코드 위치만 보낸다(누구인지는 안 보냄, apps/auth/lib/errors.js). 한 화면에서 서로 다른 것 3개까지.
const errSent = new Set()
function sendError(e) {
  const m = String(e?.message || e || ''), s = String(e?.stack || '')
  // 우리 코드가 아닌 것(확장 프로그램·다른 도메인), 고칠 수 없는 것(인터넷 끊김·사람이 거절한 권한·재생 막힘)
  if (!m || /^Script error|ResizeObserver loop|Failed to fetch|Load failed|NetworkError|network error|AbortError|NotAllowedError|aborted|Importing a module script failed|dynamically imported module|the client is offline/i.test(`${e?.name || ''} ${m}`) || /extension:\/\//.test(s)) return
  if (errSent.has(m) || errSent.size >= 3) return
  errSent.add(m)
  // 헤더를 안 붙이면 text/plain 이라 사전 요청 없이 나간다
  fetch(`${AUTH_ORIGIN}/api/record?p=${encodeURIComponent(location.pathname.slice(0, 100))}`, { method: 'POST', keepalive: true, body: JSON.stringify({ err: { m: m.slice(0, 300), s: s.slice(0, 1200) } }) }).catch(() => {})
}
if (typeof window !== 'undefined' && /(^|\.)eunupark\.com$/.test(location.hostname)) {
  addEventListener('error', (ev) => { if (ev.error || ev.message) sendError(ev.error || ev.message) })
  addEventListener('unhandledrejection', (ev) => sendError(ev.reason))
}

// ───────────── 공통 설정(언어) ─────────────
// 값은 wae_lang 쿠키(Domain=.eunupark.com)와 계정(wae_prefs/{uid}, /api/prefs) 두 곳에 있다.
// 페이지는 쿠키로 바로 그리고, 세션을 확인하면 계정 값으로 맞춘다. 바뀌면 window 에 'wae:prefs' 이벤트.
//   import { getPrefs, onPrefs } from 'https://auth.eunupark.com/client.js'
//   getPrefs().lang  // 'en' | 'ko' | undefined(아직 고른 적 없음 → 앱 기본값)
const LANGS = ['en', 'ko']
const LANG_COOKIE = 'wae_lang'

export function getPrefs() {
  if (typeof document === 'undefined') return {}
  const m = /(?:^|;\s*)wae_lang=(en|ko)(?:;|$)/.exec(document.cookie)
  return m ? { lang: m[1] } : {}
}

function writeLangCookie(lang) {
  const host = location.hostname
  const domain = host === 'eunupark.com' || host.endsWith('.eunupark.com') ? '; Domain=.eunupark.com' : ''
  document.cookie = `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}${domain}`
}

function emitPrefs(prefs) {
  window.__waePrefs = prefs
  window.dispatchEvent(new CustomEvent('wae:prefs', { detail: prefs }))
}

/** 설정이 바뀔 때마다 cb(prefs). 반환값을 부르면 해제. */
export function onPrefs(cb) {
  const h = (e) => cb(e.detail || getPrefs())
  window.addEventListener('wae:prefs', h)
  return () => window.removeEventListener('wae:prefs', h)
}

/** 설정 저장: 쿠키는 바로, 계정은 서버에. { ok } 를 돌려준다(쿠키는 실패해도 바뀐 채로 둔다). */
export async function setPrefs(prefs, authOrigin = AUTH_ORIGIN) {
  if (!prefs || !LANGS.includes(prefs.lang)) throw new Error('bad_prefs')
  writeLangCookie(prefs.lang)
  emitPrefs({ ...getPrefs() })
  try {
    const res = await fetch(`${authOrigin}/api/prefs`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: prefs.lang }),
    })
    return { ok: res.ok }
  } catch {
    return { ok: false }
  }
}

// 세션의 계정 값이 이긴다. 계정에 아직 없고 쿠키에만 있으면 그 값을 계정에 한 번 올린다.
function syncPrefs(account, authOrigin) {
  if (typeof document === 'undefined') return
  const local = getPrefs()
  if (LANGS.includes(account.lang)) {
    if (account.lang !== local.lang) { writeLangCookie(account.lang); emitPrefs({ lang: account.lang }) }
  } else if (local.lang) {
    setPrefs(local, authOrigin).catch(() => {})
  }
}

/** 정지·밴 안내 화면. blocked: { status:'banned'|'suspended', reason, until(ms|null) } */
export function showBlocked(b) {
  if (typeof document === 'undefined' || document.getElementById('wae-blocked')) return
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const banned = b.status === 'banned'
  const en = getPrefs().lang === 'en'
  const until = b.until ? new Date(b.until).toLocaleString(en ? 'en-US' : 'ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : ''
  const T = en
    ? { banned: 'This account has been suspended', suspended: 'This account is temporarily suspended', until: (t) => `Until ${t}`, none: 'No reason was given.' }
    : { banned: '이용이 정지된 계정이에요', suspended: '이용이 잠시 정지된 계정이에요', until: (t) => `${t}까지`, none: '사유가 적혀 있지 않아요.' }
  const el = document.createElement('div')
  el.id = 'wae-blocked'
  el.setAttribute('role', 'alertdialog')
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#f5f5f5;display:flex;align-items:center;justify-content:center;padding:24px;font-family:Inter,"Asta Sans",system-ui,sans-serif;color:#111'
  el.innerHTML = `<div style="max-width:440px;width:100%;text-align:left">
    <div style="font:700 28px/1.2 Outfit,Inter,sans-serif;letter-spacing:-.02em;margin-bottom:20px">Wae</div>
    <div style="font-size:22px;font-weight:700;margin-bottom:10px">${banned ? T.banned : T.suspended}</div>
    ${until ? `<div style="font-size:14px;color:#666;margin-bottom:16px">${esc(T.until(until))}</div>` : '<div style="margin-bottom:16px"></div>'}
    <div style="background:#fff;border:1px solid #e4e4e4;border-radius:12px;padding:16px 18px;font-size:15px;line-height:1.6;white-space:pre-wrap;word-break:break-word">${esc(b.reason || T.none)}</div>
  </div>`
  document.body.appendChild(el)
}

export function loginUrl(returnTo = location.href, authOrigin = AUTH_ORIGIN) {
  return `${authOrigin}/login?return=${encodeURIComponent(returnTo)}`
}

/** 로그인 페이지로 이동. 복귀 URL 은 서버가 *.eunupark.com 만 허용한다. */
export function goLogin(returnTo = location.href, authOrigin = AUTH_ORIGIN) {
  location.assign(loginUrl(returnTo, authOrigin))
}

/** 쿠키 삭제. everywhere=true 면 모든 기기의 세션을 끊는다. */
export async function logout({ everywhere = false, authOrigin = AUTH_ORIGIN } = {}) {
  stopRecord()
  await fetch(`${authOrigin}/api/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ everywhere }),
  })
}

// ───────────── 외부 도메인(예: whyhot.net) 연동: 코드 교환 방식 ─────────────
// 쿠키를 공유할 수 없는 도메인은 이 함수들을 쓴다. (*.eunupark.com 은 위의 fetchSession 을 쓴다)
//
//   버튼 클릭:   location.assign(authorizeUrl())
//   페이지 로드: const code = takeCodeFromHash(); if (code) { const r = await exchangeCode(code); await signInWithCustomToken(auth, r.customToken) }

/**
 * 인증 서버로 보내는 주소. 이미 로그인돼 있으면 로그인 화면 없이 바로 돌아온다.
 * silent:true 면 세션이 없을 때도 로그인 화면을 띄우지 않고 #sso_none=1 로 돌아온다(페이지를 열 때의 자동 확인용).
 */
export function authorizeUrl(returnTo = location.href.split('#')[0], authOrigin = AUTH_ORIGIN, { silent = false } = {}) {
  return `${authOrigin}/api/authorize?return=${encodeURIComponent(returnTo)}${silent ? '&silent=1' : ''}`
}

/** 돌아온 URL 이 #sso_none=1 (세션 없음 확인 결과)이면 true 를 돌려주고 주소창에서 지운다. */
export function takeNoSessionFromHash() {
  if (!/(?:^#|&)sso_none=1(?:&|$)/.test(location.hash)) return false
  history.replaceState(null, '', location.pathname + location.search)
  return true
}

/** 돌아온 URL 의 #sso_code=… 를 읽고 주소창에서 지운다. 없으면 null. */
export function takeCodeFromHash() {
  const m = /(?:^#|&)sso_code=([A-Za-z0-9_-]+)/.exec(location.hash)
  if (!m) return null
  history.replaceState(null, '', location.pathname + location.search)
  return m[1]
}

/** 코드를 커스텀 토큰으로 교환(1회용). 실패하면 Error(code) 를 던진다. */
export async function exchangeCode(code, authOrigin = AUTH_ORIGIN) {
  const res = await fetch(`${authOrigin}/api/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || `http_${res.status}`), { code: data.error })
  return data // { customToken, user }
}
