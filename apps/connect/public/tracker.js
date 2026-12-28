// 위치 보내기: 위치 공유를 켠 사람이 Connect 를 열어 둔(화면에 보이는) 동안 15초마다 /api/here 로.
// 웹 페이지라 탭을 닫거나 화면이 꺼지면 멈춘다(그래서 Today 에 "화면 켜 두기"가 있다).
import { localDate } from './ui.js';

const EVERY = 15_000;
let data = null;
let watchId = null;
let timer = null;
let fix = null;           // 마지막 위치 {lat, lng, acc, at}
let wake = null;          // Wake Lock
let wantWake = false;
const subs = new Set();
export const state = { on: false, error: '', near: 0, together: 0, settling: false, lastSent: 0, fix: null };
const emit = () => subs.forEach((f) => f(state));
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };

async function send() {
  if (!state.on || document.hidden || !fix || Date.now() - fix.at > 45_000) return;
  try {
    const r = await data.sendPing({ lat: fix.lat, lng: fix.lng, acc: fix.acc, day: localDate() });
    if (r?.sharing === false) { state.error = 'sharing-off'; }
    else { state.error = ''; if (!r?.skipped) { state.near = r?.near || 0; state.together = r?.together || 0; state.settling = !!r?.settling; state.lastSent = Date.now(); } }
  } catch (e) {
    state.error = e.status === 503 ? 'server' : e.status === 401 ? 'auth' : 'network';
  }
  emit();
}

export function start(d) {
  data = d;
  if (state.on) return;
  if (!('geolocation' in navigator)) { state.error = 'unsupported'; emit(); return; }
  state.on = true; state.error = '';
  watchId = navigator.geolocation.watchPosition((p) => {
    const first = !fix;
    fix = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    state.fix = fix;
    if (state.error === 'denied') state.error = '';
    emit();
    if (first) send();
  }, (err) => {
    state.error = err.code === 1 ? 'denied' : 'position';
    emit();
  }, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 });
  timer = setInterval(send, EVERY);
  emit();
}

export function stop() {
  state.on = false;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  clearInterval(timer); timer = null;
  fix = null; state.fix = null; state.near = 0; state.together = 0;
  setWake(false);
  emit();
}

/** 화면 켜 두기 */
export async function setWake(on) {
  wantWake = on;
  if (!on) { await wake?.release().catch(() => {}); wake = null; return true; }
  if (!('wakeLock' in navigator)) return false;
  try { wake = await navigator.wakeLock.request('screen'); return true; } catch { return false; }
}
export const wakeOn = () => wantWake;
export const wakeSupported = () => 'wakeLock' in navigator;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (wantWake && (!wake || wake.released)) setWake(true);
  send();
});
