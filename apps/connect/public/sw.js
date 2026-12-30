// 서비스 워커: 전화 알림만 한다(화면 파일은 담아 두지 않는다). 보내는 곳: apps/auth/lib/push.js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const APPLE = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { return; }
  if (!['ring', 'miss'].includes(d.t) || typeof d.id !== 'string' || typeof d.title !== 'string') return;
  const tag = `call-${d.id.slice(0, 260)}`; const ring = d.t === 'ring';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // Connect 를 보고 있으면 화면에 전화가 떠 있다. 애플 기기는 알림을 안 띄우면 구독을 끊어 버리므로 늘 띄운다
    if (!APPLE && wins.some((c) => c.visibilityState === 'visible')) { for (const n of await self.registration.getNotifications({ tag })) n.close(); return; }
    await self.registration.showNotification(d.title.slice(0, 80), {
      body: String(d.body || '').slice(0, 120), tag, renotify: ring, silent: !ring, requireInteraction: ring,
      icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', ...(ring && { vibrate: [400, 200, 400, 200, 400, 200, 400] }), data: { t: d.t, u: String(d.u || '').slice(0, 40) },
    });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const { t, u } = e.notification.data || {};
  const hash = u ? `#/chat/${encodeURIComponent(u)}` : '#/chat';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // 열려 있으면 그 화면을 앞으로: 전화는 어느 화면에서나 뜨고, 부재중이면 그 채팅으로
    if (wins[0]) { if (t === 'miss') wins[0].postMessage({ t: 'chat', hash }); return wins[0].focus(); }
    return self.clients.openWindow(new URL(`./${hash}`, self.registration.scope).href);
  })());
});
