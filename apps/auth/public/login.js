// 로그인 페이지 스크립트. return 파라미터는 DOM 에 쓰지 않고, 이동 대상은 항상 서버가 검증해서 돌려준 값만 쓴다.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'

import { detectInApp, escapeInApp, renderInAppNotice } from './inapp.js'

const returnUrl = new URLSearchParams(location.search).get('return') ?? ''
const btn = document.getElementById('signin')
const statusEl = document.getElementById('status')

function say(text, isError = false) {
  statusEl.textContent = text // textContent 만 사용 (XSS 방지)
  statusEl.classList.toggle('error', isError)
}

async function post(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error || `http_${res.status}`), { code: data.error, blocked: data.blocked })
  return data
}

async function finish(user) {
  say('로그인 중…')
  const idToken = await user.getIdToken(true)
  try {
    const { redirect } = await post('/api/sessionLogin', { idToken, returnUrl })
    location.replace(redirect)
  } catch (e) {
    if (e.code === 'blocked' && e.blocked) {   // 정지·밴된 계정: 사유를 보여 주고 끝낸다
      const { showBlocked } = await import('./client.js')
      showBlocked(e.blocked)
      return
    }
    throw e
  }
}

async function boot() {
  // 카카오톡·인스타그램 등 앱 안 브라우저: Google 이 로그인을 막으므로 바깥 브라우저로 넘기거나 방법을 안내한다
  const inApp = detectInApp()
  if (inApp) {
    if (escapeInApp(inApp)) say('브라우저로 여는 중…')
    renderInAppNotice(inApp, document.querySelector('main'))
  }

  // 이미 세션이 있으면 로그인 화면 없이 바로 복귀
  try {
    const q = new URLSearchParams({ return: returnUrl })
    const s = await (await fetch(`/api/session?${q}`, { credentials: 'include' })).json()
    if (s.user && s.redirect) return location.replace(s.redirect)
  } catch { /* 세션 확인 실패는 로그인 화면으로 진행 */ }

  const cfgRes = await fetch('/api/config')
  if (!cfgRes.ok) return say('서버 설정이 아직 끝나지 않았어요.', true)
  const auth = getAuth(initializeApp(await cfgRes.json()))
  const provider = new GoogleAuthProvider()

  // signInWithRedirect 로 돌아온 경우
  try {
    const result = await getRedirectResult(auth)
    if (result?.user) return await finish(result.user)
  } catch (e) {
    say(`로그인 실패: ${e.code ?? e.message}`, true)
  }

  btn.disabled = false
  btn.addEventListener('click', async () => {
    btn.disabled = true
    say('')
    try {
      const { user } = await signInWithPopup(auth, provider)
      await finish(user)
      await signOut(auth).catch(() => {})
    } catch (e) {
      if (e.code === 'auth/popup-blocked') {
        try { return await signInWithRedirect(auth, provider) } catch (e2) { e = e2 }
      }
      if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') {
        say(`로그인 실패: ${e.code ?? e.message}`, true)
      }
      btn.disabled = false
    }
  })
}

boot().catch((e) => say(`오류: ${e.message}`, true))
