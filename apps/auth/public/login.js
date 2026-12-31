// 로그인 페이지 스크립트. return 파라미터는 DOM 에 쓰지 않고, 이동 대상은 항상 서버가 검증해서 돌려준 값만 쓴다.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, signOut,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'

import { getPrefs } from './client.js'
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
  if (!res.ok) throw Object.assign(new Error(data.error || `http_${res.status}`), { code: data.error, blocked: data.blocked, version: data.version })
  return data
}

// 약관·개인정보·나이 동의(처음 가입할 때와 글이 바뀌었을 때). 동의하면 true. 글은 eunupark.com/terms·/privacy
const AGREE = {
  ko: { title: '시작하기 전에', all: '모두 동의', terms: '<a href="https://eunupark.com/terms" target="_blank" rel="noopener">이용약관</a>에 동의 (필수)', privacy: '<a href="https://eunupark.com/privacy" target="_blank" rel="noopener">개인정보 수집·이용</a>에 동의 (필수)', age: '만 14세 이상이에요 (필수)', no: '취소', ok: '동의하고 계속' },
  en: { title: 'Before you start', all: 'Agree to all', terms: 'I agree to the <a href="https://eunupark.com/terms?lang=en" target="_blank" rel="noopener">Terms</a> (required)', privacy: 'I agree to the <a href="https://eunupark.com/privacy?lang=en" target="_blank" rel="noopener">Privacy Policy</a> (required)', age: 'I am 14 or older (required)', no: 'Cancel', ok: 'Agree and continue' },
}
function askAgree() {
  const form = document.getElementById('agree'), L = AGREE[getPrefs().lang || (/^ko/i.test(navigator.language) ? 'ko' : 'en')]
  form.querySelectorAll('[data-t]').forEach((n) => { n.innerHTML = L[n.dataset.t] }) // 위의 고정된 글만
  const all = document.getElementById('agAll'), each = [...form.querySelectorAll('input[required]')]
  form.hidden = false; btn.hidden = true; say('')
  return new Promise((ok) => {
    all.onchange = () => each.forEach((c) => { c.checked = all.checked })
    each.forEach((c) => { c.onchange = () => { all.checked = each.every((x) => x.checked) } })
    const end = (v) => { form.hidden = true; btn.hidden = false; ok(v) }
    form.onsubmit = (e) => { e.preventDefault(); end(true) }
    document.getElementById('agNo').onclick = () => end(false)
  })
}

// 아이디·이름·사진을 정하는 화면. 저장해야 끝난다(닫아도 다음에 어느 서비스든 열면 다시 나온다, client.js)
async function setupProfile() {
  btn.hidden = true; say('')
  const { mountProfileForm } = await import('./profile.js')
  const box = document.getElementById('setup')
  box.hidden = false
  await new Promise((ok) => mountProfileForm(box, {
    setup: true, authOrigin: '', lang: getPrefs().lang || (/^ko/i.test(navigator.language) ? 'ko' : 'en'), onSaved: ok,
    onSignOut: async () => { await fetch('/api/logout', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}); location.reload() },
  }))
}

async function finish(user, agree) {
  say('로그인 중…')
  const idToken = await user.getIdToken(true)
  try {
    const { redirect, setup } = await post('/api/sessionLogin', { idToken, returnUrl, agree })
    if (setup) await setupProfile()
    location.replace(redirect)
  } catch (e) {
    if (e.code === 'consent_required' && !agree) {
      if (await askAgree()) return finish(user, e.version)
      // 동의하지 않음: 방금 만들어진 계정이면 흔적을 남기지 않고 지운다
      if (Date.now() - new Date(user.metadata?.creationTime || 0) < 10 * 60e3) await user.delete().catch(() => {})
      say(''); btn.disabled = false
      return
    }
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
    if (s.user && s.redirect) {
      if (s.user.setup) await setupProfile()
      return location.replace(s.redirect)
    }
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
