// Firestore 저장소 (whyhot-60910, 컬렉션 world_*). 규칙: firebase/firestore.rules 의 "world" 구역.
import { sortSignals } from './signals.js';
// net.js·chat.js 는 이 객체의 함수만 쓴다. 같은 모양의 로컬 저장소가 store-local.js 에 있다.
export const CHAT_TTL = 60000; // 채팅 한 줄이 서버에 남는 시간(규칙과 같은 값)
export function fireStore(F, db, me) {
  const sweeping = new Set();
  const col = (n) => F.collection(db, n);
  const list = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
  // 막힌 곳(규칙 미게시 → permission-denied 등). 하나라도 있으면 화면에 Offline
  const bad = new Map(), HL = new Set();
  const emit = () => HL.forEach((cb) => cb(bad.size ? [...bad.values()][0] : null));
  const fail = (where) => (e) => { console.warn('world:', where, e); bad.set(where, { where, code: e?.code || String(e?.message || e) }); emit(); throw e; };
  const ok = (where) => (v) => { if (bad.delete(where)) emit(); return v; };
  const listen = (where, q, cb, onErr) => F.onSnapshot(q, (s) => { ok(where)(); cb(s); }, (e) => { try { fail(where)(e); } catch {} onErr && onErr(); });
  return {
    me,
    local: false,
    health: (cb) => { HL.add(cb); cb(bad.size ? [...bad.values()][0] : null); },
    // 접속자: 최근 1분 안에 갱신한 사람만 받는다(오래된 문서는 내려받지 않게)
    players: (cb) => listen('players', F.query(col('world_players'), F.where('ts', '>', Date.now() - 60000)), (s) => cb(list(s)), () => cb([])),
    setPlayer: (row) => F.setDoc(F.doc(db, 'world_players', me.uid), { ...row, ts: Date.now() }).then(ok('presence'), fail('presence')),
    removePlayer: () => F.deleteDoc(F.doc(db, 'world_players', me.uid)).catch(() => {}),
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
      return F.setDoc(ref, { uid: me.uid, name: me.name || '', text, ts: Date.now() }).then(ok('say'), fail('say'))
        .then((v) => { setTimeout(() => F.deleteDoc(ref).catch(() => {}), CHAT_TTL); return v; });
    },
  };
}
