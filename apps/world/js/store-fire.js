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
    // 공지·건의·프로젝터·칠판(notice.js·projector.js·board.js): id 없으면 컬렉션(ts 순 최근 50), 있으면 문서 하나(없으면 null).
    // 규칙을 아직 게시 안 했으면 조용히 빈 값(Offline 표시는 안 함)
    watch: (name, id, cb) => {
      const err = (e) => { console.warn('world', name, e?.code || e); cb(id ? null : []); };
      return id
        ? F.onSnapshot(F.doc(db, name, String(id)), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null), err)
        : F.onSnapshot(F.query(col(name), F.orderBy('ts'), F.limitToLast(50)), (q) => cb(list(q)), err);
    },
    put: (name, id, data) => F.setDoc(id != null ? F.doc(db, name, String(id)) : F.doc(col(name)), { ...data, ts: Date.now() }),
    drop: (name, id) => F.deleteDoc(F.doc(db, name, String(id))),
  };
}
