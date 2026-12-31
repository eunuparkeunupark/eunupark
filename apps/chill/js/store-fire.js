// Firestore 저장소 (whyhot-60910, 컬렉션 chill_*). 규칙: firebase/firestore.rules 의 "chill" 구역.
// 방은 chill_rooms/{rid}(rid = 링크의 ?r=, 추측하기 어려운 랜덤): owner(방장)·name·locked + 요약 n·since·ts·hostName
// (방장이 15초마다). 잠금 비밀번호는 secret/pin(방장만 읽음), 들어오려는 사람이 친 비밀번호는 keys/{uid}(규칙이 맞을 때만 받음).
// 통화 참가 표시 call/{uid}·WebRTC 신호 call_signals. 대화·게임·사진은 P2P(DataChannel)로만 오가고 서버에 남지 않는다.
import { L } from './i18n.js';
import { cleanPeer } from '../wae/wae-peer.js';
import { createSafety } from '../wae/wae-report.js';
import { pairId } from './friends.js';
import { ytSearch } from './ytfind.js';
const ms = (t) => (t && t.toMillis ? t.toMillis() : +t || 0);
export function fireStore(F, db, me, idToken) {
  const R = (rid, ...p) => F.doc(db, 'chill_rooms', rid, ...p);
  const C = (rid, ...p) => F.collection(db, 'chill_rooms', rid, ...p);
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  // 에러로 끊긴 구독은 잠시 뒤 다시(잠긴 방은 참가한 뒤에야 읽힌다)
  function listen(make, onErr) {
    let un = null, dead = false, t = 0;
    const go = () => { if (dead) return; un = make((e) => { if (onErr) onErr(e); try { un && un(); } catch {} t = setTimeout(go, 3000); }); };
    go();
    return () => { dead = true; clearTimeout(t); try { un && un(); } catch {} };
  }
  const slow = (cb) => { let n = 0; return (e) => { if (!n++) { console.warn('chill: friends', e?.code || e); cb([]); } }; }; // 규칙이 아직이면 빈 목록으로
  return {
    me,
    local: false,
    safety: createSafety({ F, db, me, app: 'chill' }), // 신고·차단
    // 통화용 TURN 인증 정보(api/turn.js). 못 받으면 null(나중에 다시), 설정이 없거나 하루 상한이면 빈 목록(STUN 만)
    async ice() {
      const t = idToken ? await idToken() : '';
      const r = await fetch('/api/turn', { headers: { Authorization: `Bearer ${t}` } });
      if (!r.ok) return null;
      const j = await r.json();
      return Array.isArray(j.iceServers) ? j.iceServers : [];
    },
    // Plus: 관리자이거나 chill_plus/{uid}.until 이 남은 사람(손님은 없음)
    async plus() {
      if (me.guest) return { on: false };
      if (me.admin) return { on: true, admin: true };
      const s = await F.getDoc(F.doc(db, 'chill_plus', me.uid));
      return { on: !!(s.exists() && (s.data().until || 0) > Date.now()) };
    },
    // 푸시 알림(js/push.js): 등록·보내기는 auth 서버의 손님 API 에 함께 있다
    async push(q) {
      const r = await fetch('https://auth.eunupark.com/api/guest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ push: q, idToken: q.a === 'key' || !idToken ? '' : await idToken() }) });
      if (!r.ok) throw Object.assign(new Error(`push ${r.status}`), { status: r.status });
      return r.json();
    },
    // 내 게임 팩(Plus): chill_packs/{uid}/p/{id}
    async packs() { return list(await F.getDocs(F.collection(db, 'chill_packs', me.uid, 'p'))).sort((a, b) => (a.ts || 0) - (b.ts || 0)); },
    savePack: (p) => F.setDoc(F.doc(db, 'chill_packs', me.uid, 'p', p.id), { name: p.name, kind: p.kind, items: p.items, ts: p.ts || Date.now() }),
    dropPack: (id) => F.deleteDoc(F.doc(db, 'chill_packs', me.uid, 'p', id)),
    ytSearch: async (q) => ytSearch(q, idToken ? await idToken() : ''),
    async aiPack(o) {
      const t = idToken ? await idToken() : '';
      const r = await fetch('/api/pack', { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(o) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || L('AI 를 쓸 수 없어요', "AI isn't available"));
      return j.items || [];
    },
    // 방 사진 배경: chill_rooms/{rid}/look/bg {img}
    setBg: (rid, img) => F.setDoc(R(rid, 'look', 'bg'), { img }),
    async getBg(rid) { const s = await F.getDoc(R(rid, 'look', 'bg')); return s.exists() ? s.data().img || '' : ''; },
    // 방이 없으면 만든다(만든 사람이 방장). 이미 있으면 그대로. fixed = 내 고정 방(Plus)
    async ensureRoom(rid, fixed) {
      const s = await F.getDoc(R(rid)).catch(() => null);
      if (s && s.exists()) return s.data();
      const d = { owner: me.uid, created: Date.now(), name: '', locked: false };
      if (fixed) { try { await F.setDoc(R(rid), { ...d, fixed: me.uid }); return { ...d, fixed: me.uid }; } catch (e) { console.warn('chill: fixed room', e); } }
      await F.setDoc(R(rid), d).catch((e) => console.warn('chill: room', e));
      const t = await F.getDoc(R(rid)).catch(() => null);
      return t && t.exists() ? t.data() : d;
    },
    // Connect 채팅 통화를 이 방으로 옮겨 온 것이 맞나: 내가 받은(건) 통화이고, 방금 이 방으로 바뀌었을 때만
    async movedHere(callId, rid) {
      if (!/^[A-Za-z0-9_-]{3,260}$/.test(callId)) return false;
      const s = await F.getDoc(F.doc(db, 'connect_calls', callId)).catch(() => null), d = s && s.exists() ? s.data() : null;
      return !!d && d.st === 'chill' && d.room === rid && Array.isArray(d.uids) && d.uids.includes(me.uid) && Date.now() - (d.at?.toMillis?.() ?? d.at) < 180_000;
    },
    hasRoom: async (rid) => (await F.getDoc(R(rid))).exists(),
    watchRoom: (rid, cb) => listen((err) => F.onSnapshot(R(rid), (s) => cb(s.exists() ? cleanPeer(s.data()) : null), err)),
    updateRoom: (rid, patch) => F.updateDoc(R(rid), patch),
    // 방장: 내보내기(10분 동안 다시 못 들어옴, 지난 것은 지움) → 그 사람 참가 표시를 지움
    async kick(rid, uid, kick) {
      const now = Date.now(), k = {};
      for (const [u, t] of Object.entries(kick || {})) if (t > now && u !== uid) k[u] = t;
      k[uid] = now + 600000;
      await F.updateDoc(R(rid), { kick: k });
      await F.deleteDoc(R(rid, 'call', uid)).catch(() => {});
    },
    // 친구(js/friends.js): 요청·수락·끊기 chill_pals, 접속·지금 방 chill_users(서로 친구일 때만 읽힘)
    palsWatch: (cb) => listen((err) => F.onSnapshot(F.query(F.collection(db, 'chill_pals'), F.where('u', 'array-contains', me.uid)), (s) => cb(cleanPeer(list(s))), err), slow(cb)),
    palAdd: (u, n) => F.setDoc(F.doc(db, 'chill_pals', pairId(me.uid, u)), { u: [me.uid, u].sort(), by: me.uid, ok: false, n, at: Date.now() }),
    palOk: (u) => F.updateDoc(F.doc(db, 'chill_pals', pairId(me.uid, u)), { ok: true }),
    palDel: (u) => F.deleteDoc(F.doc(db, 'chill_pals', pairId(me.uid, u))),
    userWatch: (u, cb) => listen((err) => F.onSnapshot(F.doc(db, 'chill_users', u), (s) => { const d = s.exists() ? cleanPeer(s.data({ serverTimestamps: 'estimate' })) : null; cb(d && { ...d, ts: ms(s.data({ serverTimestamps: 'estimate' }).ts) }); }, err)),
    userPut: (d) => F.setDoc(F.doc(db, 'chill_users', me.uid), { ...d, ts: F.serverTimestamp() }),
    // 잠금: pin 이면 비밀번호를 쓰고 잠금, null 이면 풀기(방장만)
    async setPin(rid, pin) {
      const b = F.writeBatch(db);
      if (pin) { b.set(R(rid, 'secret', 'pin'), { pin }); b.update(R(rid), { locked: true }); }
      else { b.update(R(rid), { locked: false }); b.delete(R(rid, 'secret', 'pin')); }
      await b.commit();
    },
    async getPin(rid) { const s = await F.getDoc(R(rid, 'secret', 'pin')).catch(() => null); return s && s.exists() ? s.data().pin : ''; },
    // 비밀번호 확인: 규칙이 맞을 때만 keys/{uid} 를 받아 준다. 먼저 tries/{uid} 에 친 번호를 적어야 하고(한 번에 하나, 다섯 번 뒤로는 1분에 한 번),
    // 그래서 네 자리를 차례로 다 쳐 보는 것을 막는다. 규칙을 아직 게시하지 않았으면 tries 는 거절되고 예전처럼 keys 만
    pinWait: false,
    async tryPin(rid, pin) {
      this.pinWait = false;
      try {
        const T = R(rid, 'tries', me.uid), s = await F.getDoc(T), d = s.exists() ? s.data() : null, ago = d ? Date.now() - (d.at?.toMillis?.() ?? d.at) : 0;
        if (d && d.n >= 5 && ago < 60000) { this.pinWait = true; return false; }
        await F.setDoc(T, { pin, n: !d || ago > 3700000 ? 1 : d.n + 1, at: F.serverTimestamp() });
      } catch {}
      try { await F.setDoc(R(rid, 'keys', me.uid), { pin }); return true; } catch { return false; }
    },
    // 플랜 도구(js/plansync.js): plan/{도구} { f: { 키: { t, j } } }. 캐시에서 온 빈 목록은 서버 답이 아니라 건너뜀
    planWatch: (rid, cb) => listen((err) => F.onSnapshot(C(rid, 'plan'), (s) => { if (!s.metadata?.fromCache) cb(list(s)); }, err)),
    planPut: (rid, doc, f, old) => F.setDoc(R(rid, 'plan', doc), { f: { ...Object.fromEntries((old || []).map((k) => [k, F.deleteField()])), ...f } }, { merge: true }),
    callMembers: (rid, cb, onErr) => listen((err) => F.onSnapshot(C(rid, 'call'), (s) => cb(cleanPeer(list(s))), err), onErr),
    setCall: (rid, state) => state
      ? F.setDoc(R(rid, 'call', me.uid), { ...state, name: String(me.name || '').slice(0, 40), photo: String(me.photo || '').slice(0, 900), ts: Date.now() })
      : F.deleteDoc(R(rid, 'call', me.uid)).catch(() => {}),
    // 한꺼번에 온 신호는 문서 id(랜덤) 순서라 보낸 순서(ts)로 다시 세우고, 구독이 끊기면 다시 이어 이미 준 것은 건너뜀
    signals(rid, cb) {
      const got = new Set();
      return listen((err) => F.onSnapshot(F.query(C(rid, 'call_signals'), F.where('to', '==', me.uid)), (s) => {
        const add = s.docChanges().filter((ch) => ch.type === 'added' && !got.has(ch.doc.id)).map((ch) => ({ id: ch.doc.id, ...ch.doc.data() }));
        add.sort((a, b) => (a.ts || 0) - (b.ts || 0));
        for (const x of add) { got.add(x.id); cb(x); }
      }, err));
    },
    sendSignal: (rid, to, data) => F.setDoc(F.doc(C(rid, 'call_signals')), { from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }),
    dropSignal: (rid, id) => F.deleteDoc(R(rid, 'call_signals', id)).catch(() => {}),
  };
}
