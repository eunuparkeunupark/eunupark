// 로컬 데모 저장소: *.eunupark.com 밖(개발)이나 설정을 못 받았을 때. 같은 브라우저의 탭끼리 BroadcastChannel 로
// 접속자·신호·채팅을 주고받으므로, 탭 두 개를 열면 멀티플레이(WebRTC 포함)를 그대로 시험할 수 있다.
import { createSafety } from '../wae/wae-report.js';
import { guardStore } from './guard.js';
import { sortSignals } from './signals.js';

export function localStore(me) {
  const bc = new BroadcastChannel('epworld-demo');
  const players = new Map();
  const PL = new Set(), SL = new Set(), CL = new Set();
  const CHAT_KEY = 'epworld:chat';
  let chat = (() => { try { return JSON.parse(localStorage.getItem(CHAT_KEY) || '[]'); } catch { return []; } })();
  const rows = () => [...players.entries()].map(([id, r]) => ({ id, ...r }));
  const emitP = () => PL.forEach((cb) => cb(rows()));
  const fresh = () => (chat = chat.filter((m) => m.ts > Date.now() - 60000)).slice(-50); // 1분 지난 줄은 버린다(서버 쪽과 같게)
  const emitC = () => CL.forEach((cb) => cb(fresh()));
  const homes = new Map(); // 집마다 와 있는 사람
  const homeOf = (uid) => { let h = homes.get(uid); if (!h) homes.set(uid, h = { rows: new Map(), subs: new Set(), emit: () => h.subs.forEach((cb) => cb([...h.rows].map(([id, r]) => ({ id, ...r })))) }); return h; };
  let n = 0;
  bc.onmessage = ({ data: m }) => {
    if (m.k === 'home') { const h = homeOf(m.home); m.row ? h.rows.set(m.id, m.row) : h.rows.delete(m.id); h.emit(); }
    else if (m.k === 'homeHi') { const row = homeOf(m.home).rows.get(me.uid); if (row) bc.postMessage({ k: 'home', home: m.home, id: me.uid, row }); }
    else if (m.k === 'player') { m.row ? players.set(m.id, m.row) : players.delete(m.id); emitP(); }
    else if (m.k === 'hello') { const mine = players.get(me.uid); if (mine) bc.postMessage({ k: 'player', id: me.uid, row: mine }); }
    else if (m.k === 'signal') { if (m.to === me.uid) deliver({ id: 's' + ++n, from: m.from, to: m.to, data: m.data, ts: m.ts }); }
    else if (m.k === 'chat') { chat.push(m.msg); emitC(); }
    else if (m.k === 'kv') emitK(m.name);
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
  // 공지·건의·칠판: localStorage 'epworld:kv:<컬렉션>' 에 {id: 문서}
  const KW = new Set();
  const kvGet = (name) => { try { return JSON.parse(localStorage.getItem('epworld:kv:' + name) || '{}'); } catch { return {}; } };
  const kvSet = (name, o) => { try { localStorage.setItem('epworld:kv:' + name, JSON.stringify(o)); } catch (e) { console.warn('world demo kv', e); } bc.postMessage({ k: 'kv', name }); emitK(name); };
  function emitK(name) { for (const w of KW) if (w.name === name) fireK(w); }
  function fireK(w) { const o = kvGet(w.name); w.cb(w.id != null ? (o[w.id] ? { id: String(w.id), ...o[w.id] } : null) : Object.entries(o).map(([id, d]) => ({ id, ...d })).sort((a, b) => a.ts - b.ts).slice(-50)); }
  // 릴레이(Realtime Database 대신 BroadcastChannel, ?nop2p 시험용)
  const RS = new Set(), RI = new Set(); let rtOn = false;
  bc.postMessage({ k: 'hello' });
  // 집 놀러 가기는 아이디로 찾는다: 서버의 diary_usernames·diary_users 자리에 데모 아이디를 적어 둔다
  if (me.epId) { kvSet('diary_usernames', { ...kvGet('diary_usernames'), [me.epId]: { uid: me.uid } }); kvSet('diary_users', { ...kvGet('diary_users'), [me.uid]: { username: me.epId } }); }
  return guardStore({
    me,
    local: true,
    players: (cb) => { PL.add(cb); setTimeout(() => cb(rows()), 0); return () => PL.delete(cb); },
    setPlayer: async (row) => { const r = { ...row, ts: Date.now() }; players.set(me.uid, r); bc.postMessage({ k: 'player', id: me.uid, row: r }); emitP(); },
    home: (uid) => {
      const h = homeOf(uid), put = async (row) => { row ? h.rows.set(me.uid, row) : h.rows.delete(me.uid); bc.postMessage({ k: 'home', home: uid, id: me.uid, row }); h.emit(); };
      return { players: (cb) => { h.subs.add(cb); setTimeout(h.emit, 0); bc.postMessage({ k: 'homeHi', home: uid }); return () => h.subs.delete(cb); }, setPlayer: (row) => put({ ...row, ts: Date.now() }), removePlayer: () => put(null) };
    },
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
    watch: (name, id, cb) => { const w = { name, id, cb }; KW.add(w); setTimeout(() => fireK(w), 0); return () => KW.delete(w); },
    read: async (name, id) => kvGet(name)[String(id)] || null,
    put: async (name, id, data) => { const o = kvGet(name); o[id != null ? String(id) : 'k' + Date.now() + Math.random().toString(36).slice(2, 5)] = { ...data, ts: Date.now() }; kvSet(name, o); },
    patch: async (name, id, data) => { const o = kvGet(name); o[id] = { ...o[id], ...data }; kvSet(name, o); },
    drop: async (name, id) => { const o = kvGet(name); delete o[String(id)]; kvSet(name, o); },
  }, createSafety({ me, app: 'world' }));
}
