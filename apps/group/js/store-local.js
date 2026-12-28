// 로컬(데모) 저장소: *.eunupark.com 이 아닌 호스트(개발)나 인증 서버를 못 쓰는 경우.
// 이 브라우저(localStorage)에만 저장하고, 통화는 나 혼자만 보인다. 모양은 store-fire.js 와 같다.
import { createSafety } from '../wae/wae-report.js';
import { randomCode, ymd } from './util.js';

const KEY = 'wae-group';
const id = () => Math.random().toString(36).slice(2, 10);

function seed(me) {
  const now = Date.now();
  const d = new Date(); d.setDate(8);
  const gid = 'demo';
  const others = { graham: { name: 'Graham Mansion', photo: '', role: 'member' } };
  return {
    [`groups`]: { [gid]: { id: gid, name: 'Jensen Party', color: '#cc0000', ownerUid: me.uid, inviteCode: 'DEMO2026', created: now, memberIds: [me.uid, 'graham'], members: { [me.uid]: { name: me.name, photo: '', role: 'owner' }, ...others } } },
    [`${gid}/channels`]: { c1: { id: 'c1', name: 'Hello?', ts: 1 }, c2: { id: 'c2', name: 'Party', ts: 2 }, c3: { id: 'c3', name: 'OMG', ts: 3 } },
    [`${gid}/channels/c1/messages`]: {
      m1: { id: 'm1', uid: me.uid, text: 'Party Time!', ts: now - 3600e3 },
      m2: { id: 'm2', uid: 'graham', text: 'OMG', ts: now - 3500e3 },
    },
    [`${gid}/plans`]: { p1: { id: 'p1', date: ymd(d), title: '광성축제', note: '', uid: me.uid, ts: now } },
    [`${gid}/log`]: { l1: { id: 'l1', uid: me.uid, kind: 'create', text: 'created Jensen Party', ts: now - 7200e3 }, l2: { id: 'l2', uid: 'graham', kind: 'join', text: 'joined the group', ts: now - 7000e3 } },
  };
}

export function localStore(me) {
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { S = null; }
  if (!S || !S.groups) S = seed(me);
  const ls = new Set();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const rows = (p) => Object.values(S[p] || {});
  const emit = () => { save(); for (const l of ls) l(); };
  const watch = (fn) => { const l = () => fn(); ls.add(l); queueMicrotask(l); return () => ls.delete(l); };
  const put = (p, k, v) => { (S[p] = S[p] || {})[k] = { id: k, ...v }; emit(); return k; };
  const del = (p, k) => { if (S[p]) delete S[p][k]; emit(); };
  const api = {
    me,
    safety: createSafety({ me, app: 'group' }),
    local: true,
    myGroups: (cb) => watch(() => cb(rows('groups').filter((g) => g.memberIds.includes(me.uid)).sort((a, b) => a.created - b.created))),
    async createGroup(name, color) {
      const gid = id();
      put('groups', gid, { name, color, ownerUid: me.uid, inviteCode: randomCode(), created: Date.now(), memberIds: [me.uid], members: { [me.uid]: { name: me.name, photo: '', role: 'owner' } } });
      put(`${gid}/channels`, id(), { name: 'General', ts: Date.now() });
      api.log(gid, 'create', `created ${name}`);
      return gid;
    },
    async joinByCode(code) {
      const g = rows('groups').find((x) => x.inviteCode === String(code).trim());
      if (!g) throw new Error('Invite not found');
      return g.id;
    },
    updateGroup: async (gid, patch) => { Object.assign(S.groups[gid], patch); emit(); },
    regenCode: async (g) => { const c = randomCode(); S.groups[g.id].inviteCode = c; emit(); return c; },
    leaveGroup: async (gid) => { const g = S.groups[gid]; g.memberIds = g.memberIds.filter((u) => u !== me.uid); delete g.members[me.uid]; emit(); },
    kick: async (gid, uid) => { const g = S.groups[gid]; g.memberIds = g.memberIds.filter((u) => u !== uid); delete g.members[uid]; emit(); },
    deleteGroup: async (g) => del('groups', g.id),
    channels: (gid, cb) => watch(() => cb(rows(`${gid}/channels`).sort((a, b) => a.ts - b.ts))),
    addChannel: async (gid, name) => { const c = put(`${gid}/channels`, id(), { name, ts: Date.now() }); api.log(gid, 'channel', `added channel ${name}`); return c; },
    renameChannel: async (gid, cid, name) => { S[`${gid}/channels`][cid].name = name; emit(); },
    deleteChannel: async (gid, cid) => del(`${gid}/channels`, cid),
    messages: (gid, cid, cb) => watch(() => cb(rows(`${gid}/channels/${cid}/messages`).sort((a, b) => a.ts - b.ts))),
    send: async (gid, cid, text) => { put(`${gid}/channels/${cid}/messages`, id(), { uid: me.uid, text, ts: Date.now() }); },
    deleteMessage: async (gid, cid, mid) => del(`${gid}/channels/${cid}/messages`, mid),
    reads: (gid, cb) => watch(() => cb({ ...(S[`${gid}/reads`] || {}) })),
    markRead: async (gid, cid) => { (S[`${gid}/reads`] = S[`${gid}/reads`] || {})[cid] = Date.now(); save(); },
    unread: (gid, cid, since, cb) => watch(() => cb(rows(`${gid}/channels/${cid}/messages`).filter((m) => m.ts > (since || 0) && m.uid !== me.uid).length)),
    plans: (gid, cb) => watch(() => cb(rows(`${gid}/plans`))),
    savePlan: async (gid, pid, p) => { put(`${gid}/plans`, pid || id(), { date: p.date, title: p.title, note: p.note || '', uid: me.uid, ts: Date.now() }); if (!pid) api.log(gid, 'plan', `added plan ${p.title} on ${p.date}`); },
    deletePlan: async (gid, pid) => del(`${gid}/plans`, pid),
    logs: (gid, cb) => watch(() => cb(rows(`${gid}/log`).sort((a, b) => b.ts - a.ts))),
    log: async (gid, kind, text) => { put(`${gid}/log`, id(), { uid: me.uid, kind, text, ts: Date.now() }); },
    // 통화: 로컬에서는 나만
    callMembers: (gid, cb) => watch(() => cb(rows(`${gid}/call`))),
    setCall: async (gid, state) => { if (state) put(`${gid}/call`, me.uid, { ...state, name: me.name, photo: '', ts: Date.now() }); else del(`${gid}/call`, me.uid); },
    signals: () => () => {},
    sendSignal: async () => {},
    dropSignal: async () => {},
  };
  return api;
}
