// 로컬 데모 저장소: *.eunupark.com 밖(개발)이나 설정을 못 받았을 때. 같은 브라우저의 탭끼리 BroadcastChannel 로
// 접속자·신호·채팅을 주고받으므로, 탭 두 개를 열면 멀티플레이(WebRTC 포함)를 그대로 시험할 수 있다.
import { createSafety } from '../../wae/wae-report.js';
import { guardStore } from '../../js/guard.js';
import { sortSignals } from './signals.js';

export function localStore(me) {
  const bc = new BroadcastChannel('lightworld-demo');
  const players = new Map();
  const PL = new Set(), SL = new Set(), CL = new Set();
  const CHAT_KEY = 'lightworld:chat';
  let chat = (() => { try { return JSON.parse(localStorage.getItem(CHAT_KEY) || '[]'); } catch { return []; } })();
  const rows = () => [...players.entries()].map(([id, r]) => ({ id, ...r }));
  const emitP = () => PL.forEach((cb) => cb(rows()));
  const fresh = () => (chat = chat.filter((m) => m.ts > Date.now() - 60000)).slice(-50); // 1분 지난 줄은 버린다(서버 쪽과 같게)
  const emitC = () => CL.forEach((cb) => cb(fresh()));
  let n = 0;
  bc.onmessage = ({ data: m }) => {
    if (m.k === 'player') { m.row ? players.set(m.id, m.row) : players.delete(m.id); emitP(); }
    else if (m.k === 'hello') { const mine = players.get(me.uid); if (mine) bc.postMessage({ k: 'player', id: me.uid, row: mine }); }
    else if (m.k === 'signal') { if (m.to === me.uid) deliver({ id: 's' + ++n, from: m.from, to: m.to, data: m.data, ts: m.ts }); }
    else if (m.k === 'chat') { chat.push(m.msg); emitC(); }
    else if (m.k === 'rt') { if (rtOn) RS.forEach((cb) => cb(m.from, m.j)); }
    else if (m.k === 'rtm') { if (rtOn && m.to === me.uid) RI.forEach((cb) => cb(m.from, m.j)); }
  };
  // ?jitter: Firestore 처럼 신호를 묶어서 섞어 준다(순서 문제 시험용)
  const jitter = /[?&]jitter\b/.test(location.search); let batch = [], bt = 0;
  const early = []; // 듣기 전에 온 신호는 Firestore 처럼 남겨 둔다
  function deliver(sig) {
    if (!SL.size) { early.push(sig); return; }
    if (!jitter) { SL.forEach((cb) => cb(sig)); return; }
    batch.push(sig); clearTimeout(bt);
    bt = setTimeout(() => { const b = batch.sort(() => Math.random() - 0.5); batch = []; for (const x of sortSignals(b)) SL.forEach((cb) => cb(x)); }, 350);
  }
  // 릴레이(Realtime Database 대신 BroadcastChannel, ?nop2p 시험용)
  const RS = new Set(), RI = new Set(); let rtOn = false;
  bc.postMessage({ k: 'hello' });
  return guardStore({
    me,
    local: true,
    players: (cb) => { PL.add(cb); setTimeout(() => cb(rows()), 0); return () => PL.delete(cb); },
    setPlayer: async (row) => { const r = { ...row, ts: Date.now() }; players.set(me.uid, r); bc.postMessage({ k: 'player', id: me.uid, row: r }); emitP(); },
    visitStart: async () => {}, visitTouch: () => {}, // 방문 기록은 Firestore 에만
    removePlayer: async () => { players.delete(me.uid); bc.postMessage({ k: 'player', id: me.uid, row: null }); },
    signals: (cb) => { SL.add(cb); setTimeout(() => early.splice(0).forEach(deliver), 0); return () => SL.delete(cb); },
    sendSignal: async (to, data) => { bc.postMessage({ k: 'signal', from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }); },
    dropSignal: () => {},
    chat: (cb) => { CL.add(cb); setTimeout(() => cb(fresh()), 0); return () => CL.delete(cb); },
    say: async (text) => {
      const msg = { id: 'm' + Date.now() + Math.random().toString(36).slice(2, 5), uid: me.uid, name: me.name, text, ts: Date.now() };
      chat.push(msg); chat = chat.slice(-50);
      try { localStorage.setItem(CHAT_KEY, JSON.stringify(chat)); } catch {}
      bc.postMessage({ k: 'chat', msg }); emitC();
    },
    relay: {
      start: async () => (rtOn = true),
      put: (j) => bc.postMessage({ k: 'rt', from: me.uid, j }),
      states: (cb) => RS.add(cb), inbox: (cb) => RI.add(cb),
      send: (to, j) => bc.postMessage({ k: 'rtm', from: me.uid, to, j }),
      stop: () => { rtOn = false; },
    },
  }, createSafety({ me, app: 'light' }));
}
