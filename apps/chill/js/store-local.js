// 로컬(데모) 저장소: *.eunupark.com 이 아닌 호스트(개발). 같은 브라우저의 탭끼리 BroadcastChannel 로
// 방·참가 표시·신호를 주고받아 실제 WebRTC 통화·게임까지 해 볼 수 있다. 모양은 store-fire.js 와 같다.
// 규칙(방장만 이름·잠금, 잠긴 방은 비밀번호)도 흉내 낸다. 데모라 비밀번호는 탭끼리 그대로 오간다.
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
import { ytSearch } from './ytfind.js';
import { L } from './i18n.js';
import { createSafety } from '../wae/wae-report.js';
import { pairId } from './friends.js';
export function localStore(me) {
  const bc = new BroadcastChannel('chill-demo');
  const rooms = new Map(); // rid → { doc, v, call: Map(uid → row) }
  const pins = new Map(), keys = new Map(); // rid → pin, rid → 내가 맞힌 pin
  const ls = new Set(), sigs = new Set(), rws = new Set();
  const R = (rid) => { if (!rooms.has(rid)) rooms.set(rid, { doc: null, v: 0, call: new Map() }); return rooms.get(rid); };
  const emit = (rid) => { for (const l of ls) if (l.rid === rid) l.cb([...R(rid).call.values()]); };
  const emitRoom = (rid) => { for (const w of rws) if (w.rid === rid) w.cb(R(rid).doc && { ...R(rid).doc }); };
  const putRoom = (rid, doc, v = Date.now() + Math.random()) => { const r = R(rid); if (v <= r.v) return; r.doc = doc; r.v = v; emitRoom(rid); };
  const share = (rid) => { const r = R(rid); if (r.doc) bc.postMessage({ k: 'room', rid, doc: r.doc, v: r.v }); };
  const present = (rid, uid) => R(rid).call.has(uid);
  bc.onmessage = ({ data: m }) => {
    if (!m) return;
    if (m.k === 'hello') {
      for (const rid of rooms.keys()) {
        share(rid);
        const mine = R(rid).call.get(me.uid); if (mine) bc.postMessage({ k: 'call', rid, uid: me.uid, row: mine });
        if (bgs.get(rid)) bc.postMessage({ k: 'bg', rid, img: bgs.get(rid) });
        if (pins.get(rid)) bc.postMessage({ k: 'pin', rid, pin: pins.get(rid) });
      }
      return;
    }
    if (!m.rid) return;
    const r = R(m.rid);
    if (m.k === 'room') putRoom(m.rid, m.doc, m.v);
    else if (m.k === 'bg') bgs.set(m.rid, m.img);
    else if (m.k === 'pin') { if (m.pin) pins.set(m.rid, m.pin); else pins.delete(m.rid); }
    else if (m.k === 'call') { if (m.row) r.call.set(m.uid, m.row); else r.call.delete(m.uid); emit(m.rid); }
    else if (m.k === 'sig' && m.to === me.uid) for (const s of sigs) if (s.rid === m.rid) s.cb({ id: Math.random().toString(36).slice(2), from: m.from, to: m.to, data: m.data });
  };
  bc.postMessage({ k: 'hello' });
  const SUM = ['n', 'since', 'ts', 'hostName'];
  const Q = new URLSearchParams(location.search), PL = Q.has('plus'), OPEN = PL || !Q.has('paid'), bgs = new Map(); // ?paid = 결제를 연 상태(그때는 ?plus 만 프리미엄)
  const rd = () => { try { return JSON.parse(localStorage.getItem('chill-demo-packs')) || []; } catch { return []; } }, wr = (l) => localStorage.setItem('chill-demo-packs', JSON.stringify(l));
  const pw = new Set(), ld = (k) => { try { return JSON.parse(localStorage.getItem(`chill-demo-${k}`)) || {}; } catch { return {}; } }, sv = (k, d) => { localStorage.setItem(`chill-demo-${k}`, JSON.stringify(d)); if (k === 'pals') for (const f of pw) f(); };
  return {
    me,
    local: true,
    safety: createSafety({ me, app: 'chill' }),
    async plus() { return { on: PL, admin: PL }; },
    async packs() { return rd(); },
    async savePack(p) { if (!OPEN) throw denied(); const l = rd().filter((x) => x.id !== p.id); l.push(p); wr(l); },
    async dropPack(id) { wr(rd().filter((x) => x.id !== id)); },
    ytSearch,
    async aiPack() { throw new Error(L('AI 는 chill.eunupark.com 에서만 돼요', 'AI only works on chill.eunupark.com')); },
    async setBg(rid, img) { if (!OPEN || R(rid).doc?.owner !== me.uid) throw denied(); bgs.set(rid, img); bc.postMessage({ k: 'bg', rid, img }); },
    async getBg(rid) { return bgs.get(rid) || ''; },
    async ensureRoom(rid, fixed) {
      bc.postMessage({ k: 'hello' });
      await new Promise((ok) => setTimeout(ok, 250));
      const r = R(rid);
      if (!r.doc) { putRoom(rid, { owner: me.uid, created: Date.now(), name: '', locked: false, ...(fixed && OPEN ? { fixed: me.uid } : {}) }); share(rid); }
      return { ...r.doc };
    },
    async hasRoom(rid) { bc.postMessage({ k: 'hello' }); await new Promise((ok) => setTimeout(ok, 250)); return !!(rooms.get(rid) && rooms.get(rid).doc); },
    watchRoom(rid, cb) { const w = { rid, cb }; rws.add(w); queueMicrotask(() => cb(R(rid).doc && { ...R(rid).doc })); return () => rws.delete(w); },
    async updateRoom(rid, patch) {
      const r = R(rid), d = r.doc; if (!d) throw denied();
      const ks = Object.keys(patch), only = (a) => ks.every((k) => a.includes(k));
      const ownerGone = !present(rid, d.owner) || Date.now() - (r.call.get(d.owner)?.ts || 0) > 60000;
      const ok = (present(rid, me.uid) && only(SUM))
        || (d.owner === me.uid && only([...SUM, 'name', 'locked', 'owner', 'kick']) && (!('owner' in patch) || present(rid, patch.owner)))
        || (present(rid, me.uid) && ownerGone && patch.owner === me.uid && only([...SUM, 'owner']))
        || (d.owner === me.uid && OPEN && only(['theme']))
        || (present(rid, me.uid) && d.fixed === me.uid && patch.owner === me.uid && only([...SUM, 'owner']));
      if (!ok || ('name' in patch && d.fixed && d.fixed !== me.uid)) throw denied();
      putRoom(rid, { ...d, ...patch }); share(rid);
    },
    async kick(rid, uid, kick) {
      const now = Date.now(), k = {};
      for (const [u, t] of Object.entries(kick || {})) if (t > now && u !== uid) k[u] = t;
      k[uid] = now + 600000;
      await this.updateRoom(rid, { kick: k });
      const r = R(rid); r.call.delete(uid); bc.postMessage({ k: 'call', rid, uid, row: null }); emit(rid);
    },
    // 친구: 데모는 localStorage(탭끼리 storage 이벤트)
    palsWatch(cb) { const go = () => cb(Object.values(ld('pals')).filter((p) => p.u.includes(me.uid))); pw.add(go); queueMicrotask(go); addEventListener('storage', (e) => { if (e.key === 'chill-demo-pals') go(); }); },
    async palAdd(u, n) { const d = ld('pals'), k = pairId(me.uid, u); if (d[k]) throw denied(); d[k] = { u: [me.uid, u].sort(), by: me.uid, ok: false, n, at: Date.now() }; sv('pals', d); },
    async palOk(u) { const d = ld('pals'), p = d[pairId(me.uid, u)]; if (!p || p.by === me.uid) throw denied(); p.ok = true; sv('pals', d); },
    async palDel(u) { const d = ld('pals'); delete d[pairId(me.uid, u)]; sv('pals', d); },
    userWatch(u, cb) { let last = ''; const go = () => { const d = JSON.parse(localStorage.getItem(`chill-demo-user:${u}`) || 'null'), k = JSON.stringify(d); if (k !== last) { last = k; cb(d); } }, f = (e) => { if (e.key === `chill-demo-user:${u}`) go(); }; queueMicrotask(go); addEventListener('storage', f); return () => removeEventListener('storage', f); },
    async userPut(x) { localStorage.setItem(`chill-demo-user:${me.uid}`, JSON.stringify({ ...x, ts: Date.now() })); },
    async setPin(rid, pin) {
      const d = R(rid).doc; if (!d || d.owner !== me.uid) throw denied();
      if (pin) pins.set(rid, pin); else pins.delete(rid);
      bc.postMessage({ k: 'pin', rid, pin: pin || null });
      putRoom(rid, { ...d, locked: !!pin }); share(rid);
    },
    async getPin(rid) { const d = R(rid).doc; return d && d.owner === me.uid ? pins.get(rid) || '' : ''; },
    async tryPin(rid, pin) { if (pins.get(rid) && pins.get(rid) === pin) { keys.set(rid, pin); try { sessionStorage.setItem(`chill.key.${rid}`, pin); } catch {} return true; } return false; },
    // 플랜: 데모는 서버가 없는 것처럼(P2P + 이 브라우저). ?plansrv 면 localStorage 를 서버로
    planWatch(rid, cb) { if (!Q.has('plansrv')) return; const k = `chill-demo-plan:${rid}`, go = () => cb(Object.entries(JSON.parse(localStorage.getItem(k) || '{}')).map(([id, f]) => ({ id, f }))); go(); addEventListener('storage', (e) => { if (e.key === k) go(); }); },
    async planPut(rid, doc, f, old) { if (!Q.has('plansrv')) return Promise.reject(denied()); const k = `chill-demo-plan:${rid}`, j = JSON.parse(localStorage.getItem(k) || '{}'); j[doc] = { ...j[doc], ...f }; for (const x of old || []) delete j[doc][x]; localStorage.setItem(k, JSON.stringify(j)); },
    callMembers(rid, cb) { const l = { rid, cb }; ls.add(l); queueMicrotask(() => emit(rid)); return () => ls.delete(l); },
    async setCall(rid, state) {
      const r = R(rid);
      if (state && !r.call.has(me.uid) && r.doc && ((r.doc.kick || {})[me.uid] || 0) > Date.now()) throw denied();
      if (state && !r.call.has(me.uid) && r.doc && r.doc.locked && r.doc.owner !== me.uid && r.doc.fixed !== me.uid && (keys.get(rid) || sessionStorage.getItem(`chill.key.${rid}`)) !== pins.get(rid)) throw denied();
      const row = state ? { id: me.uid, ...state, name: me.name, photo: me.photo || '', ts: Date.now() } : null;
      if (row) r.call.set(me.uid, row); else r.call.delete(me.uid);
      bc.postMessage({ k: 'call', rid, uid: me.uid, row }); emit(rid);
    },
    signals(rid, cb) { const s = { rid, cb }; sigs.add(s); return () => sigs.delete(s); },
    async sendSignal(rid, to, data) { bc.postMessage({ k: 'sig', rid, from: me.uid, to, data: JSON.stringify(data) }); },
    async dropSignal() {},
  };
}
