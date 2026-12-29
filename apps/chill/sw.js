// 서비스 워커: 인터넷이 없어도 앱이 열리게 화면 파일을 기기에 담아 둔다(폰 하나로 하는 게임은 그대로 됨).
// 늘 새 것 먼저(network first): 배포하면 바로 새 화면이 뜨고, 담아 둔 것은 인터넷이 없을 때만 쓴다.
// 담지 않는 것: /api/·/data/(영상·모델처럼 큼)·다른 도메인(글꼴만 예외). 담을 목록은 화면이 불러온 파일을 그대로 보내 준다(index.html 의 'keep').
const NAME = 'chill-1';
const FONT = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
const mine = (u) => (u.origin === location.origin && !/^\/(api|data)\//.test(u.pathname) && !/\/sw\.js$/.test(u.pathname)) || FONT.test(u.href);
const put = async (key, res) => { if (res && res.ok && res.status === 200) await (await caches.open(NAME)).put(key, res); };

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(fetch('./', { cache: 'no-cache' }).then((r) => put('./', r)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('chill-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('message', (e) => {
  if (e.data?.t !== 'keep' || !Array.isArray(e.data.urls)) return;
  e.waitUntil((async () => {
    const c = await caches.open(NAME);
    const urls = [...new Set(e.data.urls)].slice(0, 600);
    const one = async () => {
      for (let s; (s = urls.shift());) {
        try { const u = new URL(s); if (mine(u) && !(await c.match(u.href))) await put(u.href, await fetch(u.href, FONT.test(u.href) ? { mode: 'cors', credentials: 'omit' } : {})); } catch { /* 다음에 다시 */ }
      }
    };
    await Promise.all([one(), one(), one(), one(), one(), one()]);
  })());
});

self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url); if (!mine(u)) return;
  const page = r.mode === 'navigate', key = page ? './' : r.url;
  if (FONT.test(u.href)) { e.respondWith(caches.match(key).then((hit) => hit || fetch(r).then((res) => { const copy = res.clone(); if (res.type !== 'opaque') e.waitUntil(put(key, copy)); return res; }))); return; }
  e.respondWith((async () => {
    try {
      // 와이파이는 잡혀 있는데 먹통일 때 하염없이 기다리지 않게, 화면은 5초까지만
      const res = await (page ? Promise.race([fetch(r), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 5000))]) : fetch(r));
      if (res.ok && !res.redirected) e.waitUntil(put(key, res.clone()));
      return res;
    } catch (err) {
      const hit = await caches.match(key, { ignoreVary: true });
      if (hit) return hit;
      if (page) return fetch(r);
      throw err;
    }
  })());
});

// ── 푸시 알림(보내는 곳: apps/auth/lib/push.js) ──
const ROOM = /^[a-z0-9]{8,24}$/;
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { return; }
  if (!ROOM.test(d.rid || '') || typeof d.title !== 'string') return;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), seen = wins.filter((c) => c.visibilityState === 'visible');
    for (const c of seen) c.postMessage({ t: 'push', d });
    // 앱을 보고 있으면 화면 안 알림으로 충분하다. 아이폰은 알림을 안 띄우면 구독을 끊어 버리므로 늘 띄운다
    if (seen.length && !/iPhone|iPad|Macintosh/.test(navigator.userAgent)) return;
    await self.registration.showNotification(d.title.slice(0, 80), { body: String(d.body || '').slice(0, 120), tag: `room-${d.rid}`, renotify: true, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', vibrate: d.t === 'call' ? [300, 150, 300, 150, 300] : [120], requireInteraction: d.t === 'call', data: { rid: d.rid, t: d.t, name: String(d.name || '').slice(0, 40) } });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const d = e.notification.data || {}; if (!ROOM.test(d.rid || '')) return;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }), roomOf = (c) => new URL(c.url).searchParams.get('r');
    const url = new URL(`./?r=${d.rid}`, self.registration.scope).href, same = wins.find((c) => roomOf(c) === d.rid); if (same) return same.focus();
    // 다른 통화 중이면 끊지 않고, 그 화면에 들어가기 버튼을 띄운다
    const busy = wins.find(roomOf); if (busy) { busy.postMessage({ t: 'push', d }); return busy.focus(); }
    if (wins[0]) { try { await wins[0].focus(); if (await wins[0].navigate(url)) return; } catch { /* 새로 연다 */ } }
    return self.clients.openWindow(url);
  })());
});
