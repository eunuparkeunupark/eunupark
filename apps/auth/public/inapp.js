// 인앱 브라우저(카카오톡·인스타그램·페이스북·라인 등)에서는 Google 이 로그인을 막는다(403 disallowed_useragent).
// 그래서 로그인 페이지에서 감지해 기본 브라우저로 넘긴다. 넘길 수 없으면(iOS 인스타그램 등) 여는 방법을 안내한다.
// 현재 주소(return 파라미터 포함)를 그대로 넘기므로 밖에서 로그인하면 원래 앱으로 돌아간다.

const ua = navigator.userAgent || ''
const isAndroid = /Android/i.test(ua)
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const APPS = [
  ['kakao', /KAKAOTALK/i, '카카오톡'],
  ['instagram', /Instagram/i, '인스타그램'],
  ['facebook', /FBAN|FBAV|FB_IAB|FBIOS/i, '페이스북'],
  ['line', /\bLine\//i, '라인'],
  ['naver', /NAVER\(inapp/i, '네이버 앱'],
  ['threads', /Barcelona/i, '스레드'],
  ['everytime', /everytimeApp/i, '에브리타임'],
  ['daum', /DaumApps/i, '다음 앱'],
  ['snapchat', /Snapchat/i, '스냅챗'],
  ['tiktok', /musical_ly|Bytedance|TikTok/i, '틱톡'],
  ['twitter', /Twitter/i, 'X'],
]

/** 인앱 브라우저면 { id, name }, 아니면 null. 안드로이드의 이름 모를 웹뷰("; wv)")도 인앱으로 본다. */
export function detectInApp() {
  for (const [id, re, name] of APPS) if (re.test(ua)) return { id, name }
  if (isAndroid && /; wv\)/.test(ua)) return { id: 'webview', name: '앱 안 브라우저' }
  return null
}

function chromeIntent(url) {
  const u = new URL(url)
  return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.replace(':', '')};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`
}

/** 자동으로 바깥 브라우저를 연다. 시도했으면 true. 같은 페이지에서 한 번만 시도한다. */
export function escapeInApp(app, url = location.href) {
  if (!app) return false
  const key = 'wae-inapp-tried'
  try { if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, '1') } catch { /* noop */ }
  if (app.id === 'kakao') { location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`; return true }
  if (app.id === 'line') {
    const u = new URL(url)
    if (u.searchParams.get('openExternalBrowser') === '1') return false
    u.searchParams.set('openExternalBrowser', '1'); location.replace(u.href); return true
  }
  if (isAndroid) { location.href = chromeIntent(url); return true }
  return false // iOS 인스타그램·페이스북 등은 자동으로 나갈 방법이 없다 → 안내
}

/** 안내 상자: 바깥 브라우저로 여는 방법 + 다시 시도 + 링크 복사. */
export function renderInAppNotice(app, container, url = location.href) {
  const box = document.createElement('div')
  box.className = 'inapp'
  const title = document.createElement('p')
  title.className = 'inapp-title'
  title.textContent = `${app.name}에서는 Google 로그인이 막혀 있어요`
  const how = document.createElement('p')
  how.className = 'inapp-how'
  how.textContent = isIOS
    ? `오른쪽 위(또는 아래) ··· 메뉴에서 "Safari로 열기" 또는 "외부 브라우저에서 열기"를 눌러 주세요.`
    : `오른쪽 위 ⋮ 메뉴에서 "다른 브라우저로 열기"를 누르거나, 아래 버튼을 눌러 주세요.`
  const row = document.createElement('div')
  row.className = 'inapp-row'

  const open = document.createElement('button')
  open.type = 'button'
  open.className = 'w-btn w-primary'
  open.textContent = isIOS ? 'Safari로 열기' : 'Chrome으로 열기'
  open.addEventListener('click', () => {
    if (app.id === 'kakao') location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
    else if (isAndroid) location.href = chromeIntent(url)
    else location.href = url.replace(/^https:/, 'x-safari-https:') // iOS 17 이상에서 Safari 로 열린다. 안 되면 메뉴로 안내
  })

  const copy = document.createElement('button')
  copy.type = 'button'
  copy.className = 'w-btn w-ghost'
  copy.textContent = '링크 복사'
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(url); copy.textContent = '복사됨' } catch {
      window.prompt('이 링크를 복사해서 Safari나 Chrome에 붙여넣어 주세요', url)
    }
  })

  row.append(open, copy)
  box.append(title, how, row)
  const logo = container.querySelector('.logo')
  if (logo) logo.after(box); else container.prepend(box)
  return box
}
