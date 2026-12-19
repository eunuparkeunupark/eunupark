// Firestore 저장소 (whyhot-60910, 컬렉션 chill_*). 규칙: firebase/firestore.rules 의 "chill" 구역.
// 방은 chill_rooms/{rid}(rid = 링크의 ?r=, 추측하기 어려운 랜덤). 통화 참가 표시 call/{uid}·WebRTC 신호 call_signals.
// 대화·게임·사진은 P2P(DataChannel)로만 오가고 서버에 남지 않는다.
export function fireStore(F, db, me) {
  const R = (rid, ...p) => F.doc(db, 'chill_rooms', rid, ...p);
  const C = (rid, ...p) => F.collection(db, 'chill_rooms', rid, ...p);
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return {
    me,
    local: false,
    // 방이 없으면 만든다(만든 사람이 방장). 이미 있으면 그대로.
    async ensureRoom(rid) {
      const s = await F.getDoc(R(rid)).catch(() => null);
      if (s && s.exists()) return s.data();
      const d = { owner: me.uid, created: Date.now() };
      await F.setDoc(R(rid), d).catch(() => {});
      const t = await F.getDoc(R(rid)).catch(() => null);
      return t && t.exists() ? t.data() : d;
    },
    callMembers: (rid, cb) => F.onSnapshot(C(rid, 'call'), (s) => cb(list(s)), (e) => { console.warn('chill: call listen', e); cb([]); }),
    setCall: (rid, state) => state
      ? F.setDoc(R(rid, 'call', me.uid), { ...state, name: String(me.name || '').slice(0, 40), photo: String(me.photo || '').slice(0, 900), ts: Date.now() })
      : F.deleteDoc(R(rid, 'call', me.uid)).catch(() => {}),
    signals: (rid, cb) => F.onSnapshot(F.query(C(rid, 'call_signals'), F.where('to', '==', me.uid)), (s) => {
      for (const ch of s.docChanges()) if (ch.type === 'added') cb({ id: ch.doc.id, ...ch.doc.data() });
    }, () => {}),
    sendSignal: (rid, to, data) => F.setDoc(F.doc(C(rid, 'call_signals')), { from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }),
    dropSignal: (rid, id) => F.deleteDoc(R(rid, 'call_signals', id)).catch(() => {}),
  };
}
