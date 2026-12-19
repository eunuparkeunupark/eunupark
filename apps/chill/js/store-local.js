// 로컬(데모) 저장소: *.eunupark.com 이 아닌 호스트(개발). 같은 브라우저의 탭끼리 BroadcastChannel 로
// 참가 표시·신호를 주고받아 실제 WebRTC 통화·게임까지 해 볼 수 있다. 모양은 store-fire.js 와 같다.
export function localStore(me) {
  const bc = new BroadcastChannel('chill-demo');
  const rooms = new Map(); // rid → { owner, created, call: Map(uid → row) }
  const ls = new Set(); const sigs = new Set();
  const R = (rid) => { if (!rooms.has(rid)) rooms.set(rid, { owner: null, created: 0, call: new Map() }); return rooms.get(rid); };
  const emit = (rid) => { for (const l of ls) if (l.rid === rid) l.cb([...R(rid).call.values()]); };
  bc.onmessage = ({ data: m }) => {
    if (!m || !m.rid) return;
    const r = R(m.rid);
    if (m.k === 'room' && (!r.owner || m.created < r.created)) { r.owner = m.owner; r.created = m.created; }
    else if (m.k === 'hello') { if (r.owner) bc.postMessage({ k: 'room', rid: m.rid, owner: r.owner, created: r.created }); const mine = r.call.get(me.uid); if (mine) bc.postMessage({ k: 'call', rid: m.rid, uid: me.uid, row: mine }); }
    else if (m.k === 'call') { if (m.row) r.call.set(m.uid, m.row); else r.call.delete(m.uid); emit(m.rid); }
    else if (m.k === 'sig' && m.to === me.uid) for (const s of sigs) if (s.rid === m.rid) s.cb({ id: Math.random().toString(36).slice(2), from: m.from, to: m.to, data: m.data });
  };
  return {
    me,
    local: true,
    async ensureRoom(rid) {
      bc.postMessage({ k: 'hello', rid });
      await new Promise((ok) => setTimeout(ok, 250));
      const r = R(rid);
      if (!r.owner) { r.owner = me.uid; r.created = Date.now(); bc.postMessage({ k: 'room', rid, owner: r.owner, created: r.created }); }
      return { owner: r.owner, created: r.created };
    },
    callMembers(rid, cb) { const l = { rid, cb }; ls.add(l); queueMicrotask(() => emit(rid)); return () => ls.delete(l); },
    async setCall(rid, state) {
      const row = state ? { id: me.uid, ...state, name: me.name, photo: me.photo || '', ts: Date.now() } : null;
      if (row) R(rid).call.set(me.uid, row); else R(rid).call.delete(me.uid);
      bc.postMessage({ k: 'call', rid, uid: me.uid, row }); emit(rid);
    },
    signals(rid, cb) { const s = { rid, cb }; sigs.add(s); return () => sigs.delete(s); },
    async sendSignal(rid, to, data) { bc.postMessage({ k: 'sig', rid, from: me.uid, to, data: JSON.stringify(data) }); },
    async dropSignal() {},
  };
}
