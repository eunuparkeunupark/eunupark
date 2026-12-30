// 차단한 사람을 저장소 입구에서 거른다: 접속자·P2P 신호·채팅·릴레이가 아예 안 들어오니 net.js 가 그 사람 연결을 끊고 몸·목소리·말풍선도 사라진다.
// 3D(store-fire.js·store-local.js)와 2D(light/js/)가 같이 쓴다. safety = wae/wae-report.js 의 createSafety.
export function guardStore(store, safety) {
  // 목록을 통째로 주는 구독: 차단이 바뀌면 마지막 목록을 다시 걸러 준다
  const rows = (sub, who) => (cb) => {
    let last = null;
    const go = () => { if (last) cb(last.filter((r) => !safety.has(who(r)))); };
    const un = sub((l) => { last = l; go(); }), off = safety.on(go);
    return () => { off(); un && un(); };
  };
  const R = store.relay;
  return {
    ...store, safety,
    players: rows(store.players, (r) => r.id),
    home: store.home && ((uid) => { const h = store.home(uid); return { ...h, players: rows(h.players, (r) => r.id) }; }),
    chat: rows(store.chat, (m) => m.uid),
    signals: (cb) => store.signals((s) => { if (safety.has(s.from)) store.dropSignal(s.id); else cb(s); }),
    relay: R && { ...R, states: (cb) => R.states((u, j) => { if (!safety.has(u)) cb(u, j); }), inbox: (cb) => R.inbox((u, j) => { if (!safety.has(u)) cb(u, j); }) },
  };
}
