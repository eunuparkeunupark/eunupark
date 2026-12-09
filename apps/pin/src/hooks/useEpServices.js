import { useEffect, useState } from 'react'

const CACHE_KEY = 'pin:epServices'
const SERVICES_URL = 'https://auth.eunupark.com/api/services'

// Same list as eunupark.com's default service tags (apps/home/data.js), used
// when the live list (admin Plan → /api/services) can't be loaded.
const FALLBACK = [
  { n: 'WhyHot', u: 'https://whyhot.eunupark.com', c: '#d9523b' },
  { n: 'Study', u: 'https://study.eunupark.com', c: '#ffca18' },
  { n: 'Edit', u: 'https://imageedit.eunupark.com', c: '#7b52c4' },
  { n: 'Compose', u: 'https://music.eunupark.com', c: '#5b3fd6' },
  { n: 'Memo', u: 'https://memo.eunupark.com', c: '#679acc' },
  { n: 'Connect', u: 'https://connect.eunupark.com', c: '#79a6b0' },
  { n: 'Diary', u: 'https://diary.eunupark.com', c: '#3f7f95' },
  { n: 'Games', u: 'https://games.eunupark.com', c: '#b451de' },
  { n: 'Invest', u: 'https://invest.eunupark.com', c: '#6cc373' },
]

function clean(list) {
  if (!Array.isArray(list)) return null
  const out = list
    .filter((s) => s && typeof s.n === 'string' && /^https:\/\/[a-z0-9-]+\.eunupark\.com\/?$/.test(s.u))
    .map((s) => ({ name: s.n, url: s.u.replace(/\/$/, ''), color: s.c }))
  return out.length ? out : null
}

function readCache() {
  try {
    return clean(JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'))
  } catch {
    return null
  }
}

// EP services shown on eunupark.com (the same public list the main page uses).
export function useEpServices(enabled) {
  const [services, setServices] = useState(() => readCache())
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    fetch(SERVICES_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        const list = clean(data?.services)
        if (list) {
          setServices(list)
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(data.services))
          } catch {
            // cache is optional
          }
        } else {
          setFailed(true)
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [enabled])

  if (services) return { services, loading: false }
  if (failed) return { services: clean(FALLBACK), loading: false }
  return { services: null, loading: true }
}

// The service's own app icon (EP ribbon + letter), served by every app.
export function epIconUrl(url) {
  return `${url.replace(/\/$/, '')}/apple-touch-icon.png`
}
