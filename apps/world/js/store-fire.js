// Firestore 저장소 (whyhot-60910, 컬렉션 world_*). 규칙: firebase/firestore.rules 의 "world" 구역.
import { createSafety } from '../wae/wae-report.js';
import { guardStore } from './guard.js';
import { sortSignals } from './signals.js';
import { cleanPeer } from '../wae/wae-peer.js';
// net.js·chat.js 는 이 객체의 함수만 쓴다. 같은 모양의 로컬 저장소가 store-local.js 에 있다.
export const CHAT_TTL = 60000; // 채팅 한 줄이 서버에 남는 시간(규칙과 같은 값)
export function fireStore(F, db, me, rt) {
  const sweeping = new Set();
  const col = (n) => F.collection(db, n);
  const list = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
  // 막힌 곳(규칙 미게시 → permission-denied 등). 하나라도 있으면 화면에 Offline
  const bad = new Map(), HL = new Set();
  const emit = () => HL.forEach((cb) => cb(bad.size ? [...bad.values()][0] : null));
  const fail = (where) => (e) => { console.warn('world:', where, e); bad.set(where, { where, code: e?.code || String(e?.message || e) }); emit(); throw e; };
  const ok = (where) => (v) => { if (bad.delete(where)) emit(); return v; };
  // onSnapshot 은 에러가 한 번 나면 그걸로 끝이다(휴대폰 네트워크가 잠깐 끊기거나 토큰 갱신 중 permission-denied 등).
  // 그러면 접속자·신호가 영영 안 와서 혼자 남으므로, 끊기면 2초→4초…최대 30초 뒤 다시 구독한다. q 는 함수면 다시 만든다.
  // quiet: 막혀도 Offline 으로 치지 않는다(집: 규칙이 아직 게시 전이거나 문이 닫힌 것)
  const listen = (where, q, cb, onErr, quiet) => {
    let un = null, dead = false, tries = 0, timer = 0;
    const sub = () => {
      if (dead) return;
      un = F.onSnapshot(typeof q === 'function' ? q() : q, (s) => { tries = 0; if (!quiet) ok(where)(); cb(s); }, (e) => {
        if (quiet) console.warn('world:', where, e?.code || e); else try { fail(where)(e); } catch {}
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
    players: (cb) => listen('players', () => F.query(col('world_players'), F.where('ts', '>', Date.now() - 600000)), (s) => cb(cleanPeer(list(s)))),
    setPlayer: (row) => F.setDoc(F.doc(db, 'world_players', me.uid), { ...row, ts: Date.now() }).then(ok('presence'), fail('presence')),
    removePlayer: () => F.deleteDoc(F.doc(db, 'world_players', me.uid)).catch(() => {}),
    // 집 하나에 지금 와 있는 사람(js/home/meet.js): world_homes/{집주인}/here/{나}. 공원 접속 표시와 같은 모양
    home: (uid) => {
      const here = F.collection(db, 'world_homes', uid, 'here'), mine = F.doc(db, 'world_homes', uid, 'here', me.uid), swept = new Set(); let told = false;
      return {
        players: (cb) => listen('home', here, (s) => {
          const L = list(s), old = Date.now() - 600000;
          for (const r of L) if (r.ts < old && !swept.has(r.id)) { swept.add(r.id); F.deleteDoc(F.doc(db, 'world_homes', uid, 'here', r.id)).catch(() => {}); } // 앱이 갑자기 꺼져 남은 줄
          cb(cleanPeer(L.filter((r) => r.ts >= old)));
        }, () => cb([]), true),
        setPlayer: (row) => F.setDoc(mine, { ...row, ts: Date.now() }).catch((e) => { if (!told) console.warn('world home: here', e?.code || e); told = true; }),
        removePlayer: () => F.deleteDoc(mine).catch(() => {}),
      };
    },
    // 방문 기록(world_visits, 관리자만 읽음): 입장할 때 한 줄 만들고 이후 last 만 늘린다. 규칙 미게시면 조용히 넘김
    visitStart(name) {
      const now = Date.now(), ref = F.doc(col('world_visits')); this._visit = ref;
      return F.setDoc(ref, { uid: me.uid, email: String(me.email || '').slice(0, 200), handle: String(me.handle || '').slice(0, 40), name: String(name || '').slice(0, 80), at: now, last: now }).catch((e) => { console.warn('world: visit', e?.code || e); this._visit = null; });
    },
    visitTouch() { if (this._visit) F.updateDoc(this._visit, { last: Date.now() }).catch(() => {}); },
    signals: (cb) => listen('signals', F.query(col('world_signals'), F.where('to', '==', me.uid)), (s) => {
      for (const sig of sortSignals(s.docChanges().filter((ch) => ch.type === 'added').map((ch) => ({ id: ch.doc.id, ...ch.doc.data() })))) cb(sig);
    }),
    sendSignal: (to, data) => F.setDoc(F.doc(col('world_signals')), { from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }).then(ok('signal'), fail('signal')),
    dropSignal: (id) => F.deleteDoc(F.doc(db, 'world_signals', id)).catch(() => {}),
    // 채팅은 1분만 산다: 보낸 사람이 60초 뒤 지우고, 남은 사람도 1분 넘은 줄을 보면 지운다(규칙이 1분 넘은 줄은 누구나 지우게 허락)
    chat: (cb) => {
      // 들어올 때 한 번: 아무도 안 지운 1분 지난 줄(마지막 50줄 밖 포함)을 치운다
      F.getDocs(F.query(col('world_chat'), F.where('ts', '<', Date.now() - CHAT_TTL - 2000), F.limit(100)))
        .then((s) => s.docs.forEach((d) => F.deleteDoc(d.ref).catch(() => {}))).catch(() => {});
      return listen('chat', F.query(col('world_chat'), F.orderBy('ts'), F.limitToLast(50)), (s) => {
      const L = list(s), now = Date.now();
      for (const m of L) if (m.ts < now - CHAT_TTL - 2000 && !sweeping.has(m.id)) { sweeping.add(m.id); F.deleteDoc(F.doc(db, 'world_chat', m.id)).catch(() => {}); }
      cb(L);
    }, () => cb([]));
    },
    say: (text) => {
      const ref = F.doc(col('world_chat'));
      // 관리자 화면용 전체 기록(world_chat_log, 지우지 않음). 규칙 미게시면 조용히 넘김
      F.setDoc(F.doc(col('world_chat_log')), { uid: me.uid, email: String(me.email || '').slice(0, 200), handle: String(me.handle || '').slice(0, 40), name: String(me.name || '').slice(0, 80), text: String(text).slice(0, 300), ts: Date.now() }).catch((e) => console.warn('world: chat log', e?.code || e));
      return F.setDoc(ref, { uid: me.uid, name: me.name || '', text, ts: Date.now() }).then(ok('say'), fail('say'))
        .then((v) => { setTimeout(() => F.deleteDoc(ref).catch(() => {}), CHAT_TTL); return v; });
    },
    // 공지·건의·칠판(notice.js·board.js): id 없으면 컬렉션(ts 순 최근 50), 있으면 문서 하나(없으면 null).
    // 규칙을 아직 게시 안 했으면 조용히 빈 값(Offline 표시는 안 함)
    watch: (name, id, cb) => {
      const err = (e) => { console.warn('world', name, e?.code || e); cb(id ? null : []); };
      return id
        ? F.onSnapshot(F.doc(db, name, String(id)), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null), err)
        : F.onSnapshot(F.query(col(name), F.orderBy('ts'), F.limitToLast(50)), (q) => cb(list(q)), err);
    },
    // 문서 하나를 한 번 읽는다(없으면 null, 못 읽으면 던짐: 집 home.js 는 '없음'과 '못 읽음'을 구별해야 저장된 집을 덮어쓰지 않는다)
    read: (name, id) => F.getDoc(F.doc(db, name, String(id))).then((d) => (d.exists() ? { id: d.id, ...d.data() } : null)),
    // 릴레이(net.js): P2P 가 안 열린 사람과 위치·메시지를 Realtime Database(world_rt)로. 규칙: firebase/database.rules.json
    relay: rt ? rtRelay(rt, me) : null,
    put: (name, id, data) => F.setDoc(id != null ? F.doc(db, name, String(id)) : F.doc(col(name)), { ...data, ts: Date.now() }),
    // 준 칸만 바꾼다(집: 가구를 저장해도 소개·공개 범위는 그대로)
    patch: (name, id, data) => F.setDoc(F.doc(db, name, String(id)), data, { merge: true }),
    drop: (name, id) => F.deleteDoc(F.doc(db, name, String(id))),
  }, createSafety({ F, db, me, app: 'world' }));
}

// Realtime Database 릴레이. rt = { app, base(SDK 주소), url(DB 주소) }. DB 가 없거나 규칙이 막으면 start() 가 false
function rtRelay(rt, me) {
  let D = null, rdb = null, myS = null, inboxRef = null, off = 0, unsubs = [], lastPut = 0;
  const log = (w, e) => console.warn('world relay', w, e?.code || e?.message || e);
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
        myS = D.ref(rdb, `world_rt/s/${me.uid}`); inboxRef = D.ref(rdb, `world_rt/m/${me.uid}`);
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
      const all = D.ref(rdb, 'world_rt/s');
      const f = (s) => { const v = s.val(); if (!v || typeof v.j !== 'string') return; if (Date.now() + off - (+v.t || 0) > 8000) return; cb(s.key, v.j); };
      unsubs.push(D.onChildAdded(all, f), D.onChildChanged(all, f));
    },
    inbox(cb) {
      unsubs.push(D.onChildAdded(inboxRef, (s) => { const v = s.val(); D.remove(s.ref).catch(() => {}); if (v && typeof v.f === 'string' && typeof v.j === 'string') cb(v.f, v.j); }));
    },
    send(to, j) { D.push(D.ref(rdb, `world_rt/m/${to}`), { f: me.uid, j, t: D.serverTimestamp() }).catch((e) => log('send', e)); },
    stop() { for (const u of unsubs) try { u(); } catch {} unsubs = []; try { D.remove(myS); D.goOffline(rdb); } catch {} },
  };
}
