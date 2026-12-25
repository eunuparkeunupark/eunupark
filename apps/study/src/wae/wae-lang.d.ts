export function waeLangChoice(): 'en' | 'ko' | null
export function waeLang(): 'en' | 'ko'
export function onWaeLang(cb: (lang: 'en' | 'ko') => void): () => void
export function t(key: 'settings' | 'signOut' | 'admin' | 'login' | 'fullscreen' | 'exitFullscreen'): string
