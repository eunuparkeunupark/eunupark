// WAE 공통 언어 설정. 정본: packages/wae-ui/wae-lang.js — scripts/sync-ui.sh 로 각 앱에 복사한다.
// 값은 eunupark.com/settings 에서 고른다. wae_lang 쿠키(Domain=.eunupark.com)에 있고,
// auth client.js 가 계정 값(wae_prefs/{uid})으로 맞추면 window 에 'wae:prefs' 이벤트를 보낸다.

/** 'en' | 'ko' | null(아직 고른 적 없음 → 앱 기본값) */
export function waeLangChoice() {
  if (typeof document === 'undefined') return null
  const m = /(?:^|;\s*)wae_lang=(en|ko)(?:;|$)/.exec(document.cookie)
  return m ? m[1] : null
}

// 고른 적 없을 때의 언어. 앱이 자기 기본값(예: 브라우저 언어)을 쓰면 공통 부분도 같은 언어로 맞춘다
let fallback = 'ko'
export function setWaeLangDefault(lang) { fallback = lang === 'en' ? 'en' : 'ko' }

/** 공통 부분(메뉴·게이트)의 언어. 고른 적 없으면 한국어(또는 앱이 정한 기본값). */
export function waeLang() {
  return waeLangChoice() || fallback
}

/** 언어 설정이 바뀌면 cb(lang). 반환값을 부르면 해제. */
export function onWaeLang(cb) {
  if (typeof window === 'undefined') return () => {}
  const h = () => cb(waeLang())
  window.addEventListener('wae:prefs', h)
  return () => window.removeEventListener('wae:prefs', h)
}

const T = {
  en: { settings: 'Settings', signOut: 'Sign out', admin: 'Admin', login: 'Sign in with Google', fullscreen: 'Full screen', exitFullscreen: 'Exit full screen' },
  ko: { settings: '설정', signOut: '로그아웃', admin: '관리자', login: 'Google로 로그인', fullscreen: '전체화면', exitFullscreen: '전체화면 끝내기' },
}

/** 공통 문구: settings | signOut | admin | login | fullscreen | exitFullscreen */
export function t(key) {
  return (T[waeLang()] || T.ko)[key]
}
