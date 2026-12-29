// 푸시 알림: 앱을 꺼 놓아도 친구가 방을 열거나 나를 부르면 알림이 온다. 이 기기에서 켠 사람만(먼저 묻지 않는다: 종 버튼·안내 줄을 눌렀을 때만).
// 보내는 것·받을 사람 고르기는 서버(apps/auth/lib/push.js), 알림을 띄우고 누르면 여는 것은 sw.js.
import { L, LANG } from './i18n.js';
import { askBox, validRoom } from './util.js';

const KEY = 'chill.push', HIDE = 'chill.push.hide'; // KEY: { on, uid, e, lang, at }
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} };
const IOS = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const APP = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const same = (a, b) => { const x = new Uint8Array(a || 0); return x.length === b.length && x.every((v, i) => v === b[i]); };

export function createPush(store) {
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, cbs = new Set(), emit = () => { for (const f of cbs) f(); };
  // none: 못 쓰는 브라우저 · ios: 아이폰은 홈 화면에 추가한 앱에서만 · denied · off · on
  const state = () => (store.local || !store.push ? 'none' : !can ? (IOS() && !APP() ? 'ios' : 'none') : Notification.permission === 'denied' ? 'denied' : read().on && Notification.permission === 'granted' ? 'on' : 'off');

  async function subscribe() {
    const { key } = await store.push({ a: 'key' }), k = bytes(key), pm = (await navigator.serviceWorker.ready).pushManager;
    let sub = await pm.getSubscription();
    if (sub && !same(sub.options?.applicationServerKey, k)) { await sub.unsubscribe(); sub = null; } // 서버 키가 바뀌었음
    sub ||= await pm.subscribe({ userVisibleOnly: true, applicationServerKey: k });
    const j = sub.toJSON();
    await store.push({ a: 'on', sub: { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } }, lang: LANG });
    write({ on: true, uid: store.me.uid, e: j.endpoint, lang: LANG, at: Date.now() });
  }
  async function turnOn() {
    const s = state();
    if (s === 'ios') { await askBox({ title: L('홈 화면에 추가해 주세요', 'Add to your Home Screen'), text: L('아이폰은 사파리의 공유 버튼 > 홈 화면에 추가로 만든 앱에서만 알림을 받을 수 있어요.', 'On iPhone, notifications only work in the app you add with Share > Add to Home Screen in Safari.'), no: L('확인', 'OK') }); return false; }
    if (s === 'denied') { await askBox({ title: L('알림이 꺼져 있어요', 'Notifications are off'), text: L('휴대폰이나 브라우저 설정에서 EP Chill 알림을 허용하고 다시 눌러 주세요.', 'Allow notifications for EP Chill in your phone or browser settings, then try again.'), no: L('확인', 'OK') }); return false; }
    if (s === 'none') return false;
    if ((await Notification.requestPermission()) !== 'granted') { emit(); return false; }
    try { await subscribe(); emit(); return true; }
    catch (e) { console.warn('chill: push', e); emit(); await askBox({ title: L('알림을 켜지 못했어요', "Couldn't turn on notifications"), text: L('잠시 뒤에 다시 해 주세요.', 'Please try again in a moment.'), no: L('확인', 'OK') }); return false; }
  }
  async function turnOff() {
    const e = read().e; write({ on: false }); emit();
    try { if (e) await store.push({ a: 'off', e }); } catch (err) { console.warn('chill: push off', err); }
    try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch {}
  }
  // 열 때마다: 계정·언어가 바뀌었거나 일주일이 지났으면 서버에 다시 알린다(로그아웃한 계정의 알림이 이 기기로 오지 않게)
  async function sync() {
    if (state() !== 'on') return;
    const w = read(); let live = null;
    try { live = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); } catch {}
    if (live && live.endpoint === w.e && w.uid === store.me.uid && w.lang === LANG && Date.now() - w.at < 7 * 864e5) return;
    subscribe().catch((e) => console.warn('chill: push sync', e));
  }
  sync();

  const heard = new Set();
  // 앱을 보고 있을 때 온 알림은 sw.js 가 화면으로 넘긴다
  navigator.serviceWorker?.addEventListener?.('message', (e) => { const d = e.data; if (d?.t === 'push' && validRoom(d.d?.rid)) for (const f of heard) f({ rid: d.d.rid, kind: d.d.t === 'call' ? 'call' : 'open', name: String(d.d.name || '').slice(0, 40) }); });

  return {
    state, turnOn, turnOff, on: (f) => { cbs.add(f); }, onCall: (f) => { heard.add(f); },
    hidden: () => !!localStorage.getItem(HIDE), hide: () => { try { localStorage.setItem(HIDE, '1'); } catch {} emit(); },
    // 내가 방에 들어왔음을 친구들에게(서버가 30분에 한 번만 보냄)
    opened: (rid) => { if (store.push) store.push({ a: 'open', rid }).catch(() => {}); },
    // 친구 한 명 부르기 → 'ok' | 'off'(알림을 안 켠 친구) | 'soon'(방금 불렀음) | 'fail'
    async call(rid, to) {
      if (!store.push) return 'fail';
      try { return (await store.push({ a: 'call', rid, to })).sent > 0 ? 'ok' : 'off'; } catch (e) { return e.status === 429 ? 'soon' : 'fail'; }
    },
  };
}
