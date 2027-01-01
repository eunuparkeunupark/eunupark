// Village 저장소: EP World 2D 의 store-fire.js·store-local.js 를 옮긴 것(컬렉션 village_*, 규칙 firebase/firestore.rules 의 "village" 구역).
// 신고·차단·정리·신호 순서는 정본(packages/wae-ui, apps/world)을 그대로 묶는다.
import { createSafety } from '../../../../../../packages/wae-ui/wae-report.js';
import { cleanPeer } from '../../../../../../packages/wae-ui/wae-peer.js';
import { guardStore } from '../../../../../world/js/guard.js';
import { sortSignals } from '../../../../../world/light/js/signals.js';
// net.js·chat.js 는 이 객체의 함수만 쓴다. 같은 모양의 로컬 저장소가 store-local.js 에 있다.
export const CHAT_TTL = 60000; // 채팅 한 줄이 서버에 남는 시간(규칙과 같은 값)
export function fireStore(F, db, me, rt) {
  const sweeping = new Set();
  const col = (n) => F.collection(db, n);
  const list = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
  // 막힌 곳(규칙 미게시 → permission-denied 등). 하나라도 있으면 화면에 Offline
  const bad = new Map(), HL = new Set();
  const emit = () => HL.forEach((cb) => cb(bad.size ? [...bad.values()][0] : null));
  const fail = (where) => (e) => { console.warn('village:', where, e); bad.set(where, { where, code: e?.code || String(e?.message || e) }); emit(); throw e; };
  const ok = (where) => (v) => { if (bad.delete(where)) emit(); return v; };
  // onSnapshot 은 에러가 한 번 나면 그걸로 끝이다(휴대폰 네트워크가 잠깐 끊기거나 토큰 갱신 중 permission-denied 등).
  // 그러면 접속자·신호가 영영 안 와서 혼자 남으므로, 끊기면 2초→4초…최대 30초 뒤 다시 구독한다. q 는 함수면 다시 만든다.
  const listen = (where, q, cb, onErr) => {
    let un = null, dead = false, tries = 0, timer = 0;
    const sub = () => {
      if (dead) return;
      un = F.onSnapshot(typeof q === 'function' ? q() : q, (s) => { tries = 0; ok(where)(); cb(s); }, (e) => {
        try { fail(where)(e); } catch {}
        onErr && onErr();
        un = null; timer = setTimeout(sub, Math.min(30000, 2000 * 2 ** tries++));
      });
    };
    sub();
    return () => { dead = true; clearTimeout(timer); un && un(); };
  };
  return guardStore({
    me,
    local: false,
    health: (cb) => { HL.add(cb); cb(bad.size ? [...bad.values()][0] : null); },
    // 접속자: 최근 1분 안에 갱신한 사람만 받는다(오래된 문서는 내려받지 않게)
    // 창을 10분으로 넓게: 휴대폰 시계가 몇 분 늦어도 그 사람 문서가 빠지지 않게(누가 지금 있는지는 net.js 가 ts 가 바뀌는지로 본다)
    players: (cb) => listen('players', () => F.query(col('village_players'), F.where('ts', '>', Date.now() - 600000)), (s) => cb(cleanPeer(list(s)))),
    setPlayer: (row) => F.setDoc(F.doc(db, 'village_players', me.uid), { ...row, ts: Date.now() }).then(ok('presence'), fail('presence')),
    removePlayer: () => F.deleteDoc(F.doc(db, 'village_players', me.uid)).catch(() => {}),
    // 방문 기록(village_visits, 관리자만 읽음): 입장할 때 한 줄 만들고 이후 last 만 늘린다. 규칙 미게시면 조용히 넘김
    visitStart(name) {
      const now = Date.now(), ref = F.doc(col('village_visits')); this._visit = ref;
      return F.setDoc(ref, { uid: me.uid, email: String(me.email || '').slice(0, 200), handle: String(me.handle || '').slice(0, 40), name: String(name || '').slice(0, 80), at: now, last: now }).catch((e) => { console.warn('village: visit', e?.code || e); this._visit = null; });
    },
    visitTouch() { if (this._visit) F.updateDoc(this._visit, { last: Date.now() }).catch(() => {}); },
    signals: (cb) => listen('signals', F.query(col('village_signals'), F.where('to', '==', me.uid)), (s) => {
      for (const sig of sortSignals(s.docChanges().filter((ch) => ch.type === 'added').map((ch) => ({ id: ch.doc.id, ...ch.doc.data() })))) cb(sig);
    }),
    sendSignal: (to, data) => F.setDoc(F.doc(col('village_signals')), { from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }).then(ok('signal'), fail('signal')),
    dropSignal: (id) => F.deleteDoc(F.doc(db, 'village_signals', id)).catch(() => {}),
    // 채팅은 1분만 산다: 보낸 사람이 60초 뒤 지우고, 남은 사람도 1분 넘은 줄을 보면 지운다(규칙이 1분 넘은 줄은 누구나 지우게 허락)
    chat: (cb) => {
      // 들어올 때 한 번: 아무도 안 지운 1분 지난 줄(마지막 50줄 밖 포함)을 치운다
      F.getDocs(F.query(col('village_chat'), F.where('ts', '<', Date.now() - CHAT_TTL - 2000), F.limit(100)))
        .then((s) => s.docs.forEach((d) => F.deleteDoc(d.ref).catch(() => {}))).catch(() => {});
      return listen('chat', F.query(col('village_chat'), F.orderBy('ts'), F.limitToLast(50)), (s) => {
      const L = list(s), now = Date.now();
      for (const m of L) if (m.ts < now - CHAT_TTL - 2000 && !sweeping.has(m.id)) { sweeping.add(m.id); F.deleteDoc(F.doc(db, 'village_chat', m.id)).catch(() => {}); }
      cb(L);
    }, () => cb([]));
    },
    say: (text) => {
      const ref = F.doc(col('village_chat'));
      // 관리자 화면용 전체 기록(village_chat_log, 지우지 않음). 규칙 미게시면 조용히 넘김
      F.setDoc(F.doc(col('village_chat_log')), { uid: me.uid, email: String(me.email || '').slice(0, 200), handle: String(me.handle || '').slice(0, 40), name: String(me.name || '').slice(0, 80), text: String(text).slice(0, 300), ts: Date.now() }).catch((e) => console.warn('village: chat log', e?.code || e));
      return F.setDoc(ref, { uid: me.uid, name: me.name || '', text, ts: Date.now() }).then(ok('say'), fail('say'))
        .then((v) => { setTimeout(() => F.deleteDoc(ref).catch(() => {}), CHAT_TTL); return v; });
    },
    // 릴레이(net.js): P2P 가 안 열린 사람과 위치·메시지를 Realtime Database(village_rt)로. 규칙: firebase/database.rules.json
    relay: rt ? rtRelay(rt, me) : null,
  }, createSafety({ F, db, me, app: 'village' }));
}

// Realtime Database 릴레이. rt = { app, base(SDK 주소), url(DB 주소) }. DB 가 없거나 규칙이 막으면 start() 가 false
function rtRelay(rt, me) {
  let D = null, rdb = null, myS = null, inboxRef = null, off = 0, unsubs = [], lastPut = 0;
  const log = (w, e) => console.warn('village relay', w, e?.code || e?.message || e);
  return {
    async start() {
      try {
        D = await import(`${rt.base}/firebase-database.js`);
        rdb = D.getDatabase(rt.app, rt.url); D.goOnline(rdb);
        // 10초 안에 연결이 안 되면(DB 를 아직 안 만들었으면) 포기
        const okConn = await new Promise((res) => {
          let done = false, u = null;
          const fin = (v) => { if (done) return; done = true; clearTimeout(t); setTimeout(() => u && u(), 0); res(v); };
          const t = setTimeout(() => fin(false), 10000);
          u = D.onValue(D.ref(rdb, '.info/connected'), (s) => { if (s.val() === true) fin(true); });
        });
        if (!okConn) { D.goOffline(rdb); return false; }
        D.onValue(D.ref(rdb, '.info/serverTimeOffset'), (s) => { off = +s.val() || 0; });
        myS = D.ref(rdb, `village_rt/s/${me.uid}`); inboxRef = D.ref(rdb, `village_rt/m/${me.uid}`);
        await D.onDisconnect(myS).remove(); await D.onDisconnect(inboxRef).remove();
        await D.set(myS, { j: '{}', t: D.serverTimestamp() }); // 쓰기 권한 확인(규칙 미게시면 여기서 막힘)
        return true;
      } catch (e) { log('start', e); try { rdb && D.goOffline(rdb); } catch {} return false; }
    },
    put(j) {
      const now = Date.now(); if (now - lastPut < 90) return; lastPut = now; // 초당 최대 ~10번
      D.set(myS, { j, t: D.serverTimestamp() }).catch((e) => log('put', e));
    },
    states(cb) {
      const all = D.ref(rdb, 'village_rt/s');
      const f = (s) => { const v = s.val(); if (!v || typeof v.j !== 'string') return; if (Date.now() + off - (+v.t || 0) > 8000) return; cb(s.key, v.j); };
      unsubs.push(D.onChildAdded(all, f), D.onChildChanged(all, f));
    },
    inbox(cb) {
      unsubs.push(D.onChildAdded(inboxRef, (s) => { const v = s.val(); D.remove(s.ref).catch(() => {}); if (v && typeof v.f === 'string' && typeof v.j === 'string') cb(v.f, v.j); }));
    },
    send(to, j) { D.push(D.ref(rdb, `village_rt/m/${to}`), { f: me.uid, j, t: D.serverTimestamp() }).catch((e) => log('send', e)); },
    stop() { for (const u of unsubs) try { u(); } catch {} unsubs = []; try { D.remove(myS); D.goOffline(rdb); } catch {} },
  };
}

// 로컬 데모 저장소: *.eunupark.com 밖(개발). 같은 브라우저의 탭끼리 BroadcastChannel 로 주고받는다.
export function localStore(me) {
  const bc = new BroadcastChannel('village-demo');
  const players = new Map();
  const PL = new Set(), SL = new Set(), CL = new Set();
  const CHAT_KEY = 'village:chat';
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
  }, createSafety({ me, app: 'village' }));
}
