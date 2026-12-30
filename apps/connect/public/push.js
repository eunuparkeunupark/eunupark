// 전화 알림: Connect 를 닫아 두어도 전화가 오면 이 기기에 알림이 뜬다. 켠 사람만(먼저 묻지 않는다: 버튼을 눌렀을 때만).
// 보내는 것은 서버(apps/auth/lib/push.js), 띄우고 누르면 여는 것은 sw.js. Chill 의 js/push.js 와 같은 방식.
import { h, icon, toast } from './ui.js';
import { waeLang, onWaeLang } from './wae/wae-lang.js';

const URL_ = 'https://auth.eunupark.com/api/guest';
const KEY = 'connect.push'; const HIDE = 'connect.push.hide'; // KEY: { on, uid, e, lang, at }
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* noop */ } };
const IOS = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const APP = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const CAN = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const HOST = /(^|\.)eunupark\.com$/.test(location.hostname);
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const same = (a, b) => { const x = new Uint8Array(a || 0); return x.length === b.length && x.every((v, i) => v === b[i]); };

let data = null; let uid = null; const subs = new Set(); const emit = () => subs.forEach((f) => f());
const worker = async () => { await navigator.serviceWorker.register('/sw.js'); return navigator.serviceWorker.ready; };

/** none 못 쓰는 브라우저 · ios 아이폰은 홈 화면에 추가한 앱에서만 · denied 브라우저가 막음 · off · on */
export function pushState() {
  if (!HOST || !uid) return 'none';
  if (!CAN) return IOS() && !APP() ? 'ios' : 'none';
  if (Notification.permission === 'denied') return 'denied';
  return read().on && Notification.permission === 'granted' ? 'on' : 'off';
}
export const onPush = (f) => { subs.add(f); return () => subs.delete(f); };

async function post(push, keepalive) {
  const r = await fetch(URL_, { method: 'POST', keepalive: !!keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ push, idToken: push.a === 'key' ? '' : await data.idToken() }) });
  if (!r.ok) throw Object.assign(new Error(`push ${r.status}`), { status: r.status });
  return r.json();
}
async function subscribe() {
  const who = uid; const [{ key }, reg] = await Promise.all([post({ a: 'key' }), worker()]); const k = bytes(key);
  let sub = await reg.pushManager.getSubscription();
  if (sub && !same(sub.options?.applicationServerKey, k)) { await sub.unsubscribe(); sub = null; } // 서버 키가 바뀌었음
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  if (uid !== who) return;
  const j = sub.toJSON(); const lang = waeLang();
  await post({ a: 'on', sub: { endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } }, lang });
  write({ on: true, uid: who, e: j.endpoint, lang, at: Date.now() });
}
export async function turnOn() {
  const s = pushState();
  if (s === 'ios') { toast('On iPhone, open Share › Add to Home Screen, then turn this on in that app.', 6000); return; }
  if (s === 'denied') { toast('Allow notifications for Connect in your browser settings, then try again.', 5000); return; }
  if (s !== 'off') return;
  if ((await Notification.requestPermission()) !== 'granted') { emit(); return; }
  try { await subscribe(); toast('Calls will reach you on this device.'); } catch (e) { console.warn('push', e); toast('Couldn’t turn on call notifications. Try again.'); }
  emit();
}
export async function turnOff() {
  const { e } = read(); write({ on: false }); emit();
  try { if (e) await post({ a: 'off', e }); } catch (err) { console.warn('push off', err); }
  try { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); } catch { /* noop */ }
}
/** 로그아웃하기 전에: 이 기기로 더는 오지 않게(켜 둔 것은 기억해서 다시 로그인하면 이어짐) */
export async function pushSignOut() {
  const w = read(); if (!w.on || !w.e || !uid) return;
  write({ on: true }); await Promise.race([post({ a: 'off', e: w.e }).catch((e) => console.warn('push off', e)), new Promise((ok) => setTimeout(ok, 2000))]);
}
/** 로그인·계정이 바뀔 때마다 */
export function startPush(d, id) {
  if ((id || null) === uid) return;
  data = d; uid = id || null; emit(); sync();
}
// 계정·언어가 바뀌었거나 일주일이 지났거나 브라우저가 주소를 바꿨으면 서버에 다시 알린다
async function sync() {
  if (pushState() !== 'on') return;
  const w = read(); let live = null;
  try { live = await (await worker()).pushManager.getSubscription(); } catch { /* 다시 등록 */ }
  if (live && live.endpoint === w.e && w.uid === uid && w.lang === waeLang() && Date.now() - w.at < 7 * 864e5) return;
  subscribe().catch((e) => console.warn('push sync', e));
}
onWaeLang(() => sync());
if (CAN) navigator.serviceWorker.addEventListener('message', (e) => { const x = e.data; if (x?.t === 'chat' && /^#\/chat(\/[^/]+)?$/.test(x.hash) && !document.body.classList.contains('on-call') && !document.querySelector('.composer')) location.hash = x.hash; });

/* ---------- 전화 (call.js) ---------- */
/** 받을 사람의 닫혀 있는 기기에도 울린다 → 알림이 간 기기 수 */
export const pushRing = (call) => (HOST ? post({ a: 'ring', call }).then((r) => r.sent || 0, (e) => { console.warn('push ring', e); return 0; }) : Promise.resolve(0));
/** 안 받아서 끊음: 울리던 알림을 부재중으로 */
export const pushMiss = (call) => { post({ a: 'miss', call }, true).catch((e) => console.warn('push miss', e)); };
/** 화면에서 받았거나 끝났으면 떠 있는 알림을 치운다 */
export async function clearNotice(call) {
  if (!CAN || !HOST) return;
  try { const reg = await navigator.serviceWorker.getRegistration(); for (const n of (await reg?.getNotifications({ tag: `call-${call}` })) || []) n.close(); } catch { /* noop */ }
}

/* ---------- 켜고 끄는 줄: 알림 창(늘) · 채팅 목록(끈 동안만, 닫을 수 있음) ---------- */
export function pushRow({ hint = false } = {}) {
  const box = h('div', { class: 'push-row' }); let busy = false;
  const paint = () => {
    const s = pushState(); let hid = false; try { hid = !!localStorage.getItem(HIDE); } catch { /* noop */ }
    box.hidden = s === 'none' || (hint && (hid || s === 'on' || s === 'denied')); if (box.hidden) return;
    const run = async () => { if (busy) return; busy = true; paint(); try { await (s === 'on' ? turnOff() : turnOn()); } finally { busy = false; paint(); } };
    box.replaceChildren(icon('phone'), h('span', { class: 'push-text' }, h('b', {}, 'Call notifications'), h('small', {}, s === 'on' ? 'On for this device' : s === 'denied' ? 'Blocked in browser settings' : 'Even when Connect is closed')),
      h('button', { type: 'button', class: `w-btn w-sm${s === 'on' ? '' : ' w-primary'}`, disabled: busy, onClick: (e) => { e.stopPropagation(); run(); } }, s === 'on' ? 'Turn off' : 'Turn on'),
      ...(hint ? [h('button', { type: 'button', class: 'push-x', 'aria-label': 'Dismiss', title: 'Dismiss', onClick: () => { try { localStorage.setItem(HIDE, '1'); } catch { /* noop */ } paint(); } }, '✕')] : []));
  };
  paint(); const born = Date.now(); const un = onPush(() => { if (box.isConnected || Date.now() - born < 3000) paint(); else un(); }); // 화면에서 빠졌으면 그만 듣는다
  return box;
}
