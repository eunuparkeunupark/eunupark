// Firestore 저장소 (whyhot-60910, 컬렉션 group_*). 규칙: firebase/firestore.rules 의 "group" 구역.
// 화면(app.js)은 이 객체의 함수만 쓴다. 같은 모양의 로컬 저장소가 store-local.js 에 있다.
import { randomCode } from './util.js';
import { createSafety } from '../wae/wae-report.js';

export function fireStore(F, db, me) {
  const G = (gid, ...p) => F.doc(db, 'group_groups', gid, ...p);
  const C = (gid, ...p) => F.collection(db, 'group_groups', gid, ...p);
  const list = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const sub = (q, cb) => F.onSnapshot(q, (s) => cb(list(s)), (e) => { console.warn('group: listen failed', e); cb([]); });
  const memberEntry = (role) => ({ name: me.name || '', photo: me.photo || '', role });

  const safety = createSafety({ F, db, me, app: 'group' }); // 신고·차단
  const api = {
    me,
    safety,
    local: false,
    // ── 그룹 ──
    myGroups: (cb) => sub(F.query(F.collection(db, 'group_groups'), F.where('memberIds', 'array-contains', me.uid)), (rows) => cb(rows.sort((a, b) => (a.created || 0) - (b.created || 0)))),
    async createGroup(name, color) {
      const ref = F.doc(F.collection(db, 'group_groups'));
      const code = randomCode();
      const b = F.writeBatch(db);
      b.set(ref, { name, color, ownerUid: me.uid, inviteCode: code, created: Date.now(), memberIds: [me.uid], members: { [me.uid]: memberEntry('owner') } });
      b.set(F.doc(db, 'group_invites', code), { gid: ref.id });
      await b.commit();
      // 채널은 그룹이 생긴 뒤에(규칙이 그룹 문서의 Owner 를 읽는다)
      await F.setDoc(F.doc(C(ref.id, 'channels')), { name: 'General', ts: Date.now() });
      api.log(ref.id, 'create', `created ${name}`);
      return ref.id;
    },
    async joinByCode(code) {
      code = String(code || '').trim();
      if (!code) throw new Error('Enter a code');
      const inv = await F.getDoc(F.doc(db, 'group_invites', code));
      if (!inv.exists()) throw new Error('Invite not found');
      const gid = inv.data().gid;
      const b = F.writeBatch(db);
      b.set(G(gid, 'joins', me.uid), { code, ts: Date.now() });
      b.update(G(gid), { memberIds: F.arrayUnion(me.uid), [`members.${me.uid}`]: memberEntry('member') });
      try { await b.commit(); } catch (e) {
        // 이미 멤버면 규칙이 가입을 거부한다 — 그냥 그 그룹으로 간다
        const g = await F.getDoc(G(gid)).catch(() => null);
        if (g && g.exists()) return gid;
        throw new Error('This invite no longer works');
      }
      api.log(gid, 'join', 'joined the group');
      return gid;
    },
    updateGroup: (gid, patch) => F.updateDoc(G(gid), patch),
    async regenCode(g) {
      const code = randomCode();
      const b = F.writeBatch(db);
      b.update(G(g.id), { inviteCode: code });
      b.set(F.doc(db, 'group_invites', code), { gid: g.id });
      if (g.inviteCode) b.delete(F.doc(db, 'group_invites', g.inviteCode));
      await b.commit();
      return code;
    },
    async leaveGroup(gid) {
      await F.updateDoc(G(gid), { memberIds: F.arrayRemove(me.uid), [`members.${me.uid}`]: F.deleteField() });
    },
    async kick(gid, uid) {
      await F.updateDoc(G(gid), { memberIds: F.arrayRemove(uid), [`members.${uid}`]: F.deleteField() });
    },
    async deleteGroup(g) {
      const b = F.writeBatch(db);
      if (g.inviteCode) b.delete(F.doc(db, 'group_invites', g.inviteCode));
      b.delete(G(g.id));
      await b.commit();
    },
    // ── 채널·메시지 ──
    channels: (gid, cb) => sub(F.query(C(gid, 'channels'), F.orderBy('ts')), cb),
    addChannel: async (gid, name) => { const r = F.doc(C(gid, 'channels')); await F.setDoc(r, { name, ts: Date.now() }); api.log(gid, 'channel', `added channel ${name}`); return r.id; },
    renameChannel: (gid, cid, name) => F.updateDoc(G(gid, 'channels', cid), { name }),
    deleteChannel: (gid, cid) => F.deleteDoc(G(gid, 'channels', cid)),
    messages: (gid, cid, cb) => sub(F.query(C(gid, 'channels', cid, 'messages'), F.orderBy('ts'), F.limitToLast(300)), cb),
    send: (gid, cid, text) => F.setDoc(F.doc(C(gid, 'channels', cid, 'messages')), { uid: me.uid, text, ts: Date.now() }),
    deleteMessage: (gid, cid, mid) => F.deleteDoc(G(gid, 'channels', cid, 'messages', mid)),
    // 안 읽은 수: reads/{나} 에 채널별 마지막으로 본 시각
    reads: (gid, cb) => F.onSnapshot(G(gid, 'reads', me.uid), (d) => cb(d.exists() ? d.data() : {}), () => cb({})),
    markRead: (gid, cid) => F.setDoc(G(gid, 'reads', me.uid), { [cid]: Date.now() }, { merge: true }).catch(() => {}),
    unread: (gid, cid, since, cb) => sub(F.query(C(gid, 'channels', cid, 'messages'), F.where('ts', '>', since || 0), F.limit(100)), (rows) => cb(rows.filter((m) => m.uid !== me.uid && !safety.has(m.uid)).length)),
    // ── 플랜·기록 ──
    plans: (gid, cb) => sub(C(gid, 'plans'), cb),
    savePlan: async (gid, pid, p) => {
      const r = pid ? G(gid, 'plans', pid) : F.doc(C(gid, 'plans'));
      await F.setDoc(r, { date: p.date, title: p.title, note: p.note || '', uid: me.uid, ts: Date.now() });
      if (!pid) api.log(gid, 'plan', `added plan ${p.title} on ${p.date}`);
    },
    deletePlan: (gid, pid) => F.deleteDoc(G(gid, 'plans', pid)),
    logs: (gid, cb) => sub(F.query(C(gid, 'log'), F.orderBy('ts', 'desc'), F.limit(100)), cb),
    log: (gid, kind, text) => F.setDoc(F.doc(C(gid, 'log')), { uid: me.uid, kind, text: String(text).slice(0, 200), ts: Date.now() }).catch(() => {}),
    // ── 통화 ──
    callMembers: (gid, cb) => sub(C(gid, 'call'), cb),
    setCall: (gid, state) => state ? F.setDoc(G(gid, 'call', me.uid), { ...state, name: me.name || '', photo: me.photo || '', ts: Date.now() }) : F.deleteDoc(G(gid, 'call', me.uid)).catch(() => {}),
    signals: (gid, cb) => F.onSnapshot(F.query(C(gid, 'call_signals'), F.where('to', '==', me.uid)), (s) => {
      for (const ch of s.docChanges()) if (ch.type === 'added') { const x = { id: ch.doc.id, ...ch.doc.data() }; if (safety.has(x.from)) api.dropSignal(gid, x.id); else cb(x); }
    }, () => {}),
    sendSignal: (gid, to, data) => F.setDoc(F.doc(C(gid, 'call_signals')), { from: me.uid, to, data: JSON.stringify(data), ts: Date.now() }),
    dropSignal: (gid, id) => F.deleteDoc(G(gid, 'call_signals', id)).catch(() => {}),
  };
  return api;
}
