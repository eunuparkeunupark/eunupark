// Firestore 저장소 (whyhot-60910, 컬렉션 world_*). 규칙: firebase/firestore.rules 의 "world" 구역.
// net.js·chat.js 는 이 객체의 함수만 쓴다. 같은 모양의 로컬 저장소가 store-local.js 에 있다.
export function fireStore(F, db, me) {
  const col = (n) => F.collection(db, n);
  const list = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
  return {
    me,
    local: false,
    // 접속자: 최근 1분 안에 갱신한 사람만 받는다(오래된 문서는 내려받지 않게)
    players: (cb) => F.onSnapshot(F.query(col('world_players'), F.where('ts', '>', Date.now() - 60000)), (s) => cb(list(s)), (e) => { console.warn('world: players listen failed', e); cb([]); }),
    setPlayer: (row) => F.setDoc(F.doc(db, 'world_players', me.uid), { ...row, ts: Date.now() }),
    removePlayer: () => F.deleteDoc(F.doc(db, 'world_players', me.uid)).catch(() => {}),
    signals: (cb) => F.onSnapshot(F.query(col('world_signals'), F.where('to', '==', me.uid)), (s) => {
      for (const ch of s.docChanges()) if (ch.type === 'added') cb({ id: ch.doc.id, ...ch.doc.data() });
    }, () => {}),
    sendSignal: (to, data) => F.setDoc(F.doc(col('world_signals')), { from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }),
    dropSignal: (id) => F.deleteDoc(F.doc(db, 'world_signals', id)).catch(() => {}),
    chat: (cb) => F.onSnapshot(F.query(col('world_chat'), F.orderBy('ts'), F.limitToLast(50)), (s) => cb(list(s)), () => cb([])),
    say: (text) => F.setDoc(F.doc(col('world_chat')), { uid: me.uid, name: me.name || '', text, ts: Date.now() }),
  };
}
