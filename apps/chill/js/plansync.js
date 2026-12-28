// 플랜 도구들이 같이 쓰는 저장: 방마다 도구별 문서 하나(chill_rooms/{rid}/plan/{도구}), 문서 = 키 → 값, 키마다 마지막에 쓴 것이 이긴다(t).
// 바꾸면 ① 내 화면 ② P2P 로 방 사람에게 바로('plo') ③ Firestore. 그리고 이 브라우저에도 남긴다(chill.plan.<방>).
// 서버를 못 쓰면(규칙을 아직 게시 안 함·끊김) P2P 와 이 브라우저만으로 되고, 새로 연결된 사람에게는 가진 것을 통째로 보낸다('plf').
export const DOCS = ['wheel', 'poll', 'when', 'cal', 'ladder', 'team', 'split', 'todo'];
const MAX = 260, DAY = 86400000, KEEP = 10;
export const newKey = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(8))].map((x) => a[x % a.length]).join(''); };

// ── 받은 값 정리: 정해진 모양이 아니면 버린다(남이 보낸 값·저장된 값 모두 여기를 지난다) ──
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n);
const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : lo);
const arr = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f) : []);
export const isDay = (v) => /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(v));
const time = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : '');
const item = (v) => ({ x: str(v.x, 24), o: num(v.o, 0, 9e15) });
const ID = '[a-z0-9]{1,12}', U = '[\\w:-]{1,128}';
const SHAPE = {
  wheel: { [`n:${ID}`]: item, spin: (v) => { const ns = arr(v.ns, 20, (x) => str(x, 24)); return ns.length < 2 ? null : { id: str(v.id, 12), ns, who: Math.floor(num(v.who, 0, ns.length - 1)), jit: num(v.jit, 0, 1), n: str(v.n, 20) }; } },
  poll: {
    [`p:${ID}`]: (v) => ({ q: str(v.q, 80), o: arr(v.o, 10, (x) => str(x, 40)), m: v.m ? 1 : 0, a: v.a ? 1 : 0, x: v.x ? 1 : 0, n: str(v.n, 20), u: str(v.u, 128), at: num(v.at, 0, 9e15) }),
    [`v:${ID}:${U}`]: (v) => ({ n: str(v.n, 20), o: [...new Set(arr(v.o, 10, (x) => Math.floor(num(x, 0, 9))))] }),
  },
  when: { title: (v) => str(v, 40), [`d:${U}`]: (v) => ({ n: str(v.n, 20), d: [...new Set(arr(v.d, 120, String).filter(isDay))] }) },
  cal: { [`e:${ID}`]: (v) => (isDay(v.d) ? { d: v.d, h: time(v.h), x: str(v.x, 60), m: str(v.m, 120), n: str(v.n, 20) } : null) },
  ladder: { [`[nb]:${ID}`]: item, l: (v) => { const a = arr(v.a, 10, (x) => str(x, 24)), b = arr(v.b, 10, (x) => str(x, 24)); return a.length < 2 || a.length !== b.length ? null : { id: str(v.id, 12), a, b, n: str(v.n, 20) }; }, 's:\\d': (v) => ({ id: str(v.id, 12) }) },
  team: { [`n:${ID}`]: item, k: (v) => Math.floor(num(v, 2, 8)), r: (v) => ({ id: str(v.id, 12), g: arr(v.g, 8, (g) => arr(g, 30, (x) => str(x, 24))), n: str(v.n, 20) }) },
  split: { [`m:${ID}`]: item, c: (v) => (v === '$' ? '$' : '원'), [`e:${ID}`]: (v) => ({ x: str(v.x, 40), w: Math.round(num(v.w, 0, 1e9) * 100) / 100, p: str(v.p, 24), m: arr(v.m, 30, (x) => str(x, 24)), o: num(v.o, 0, 9e15) }) },
  todo: { [`i:${ID}`]: (v) => ({ x: str(v.x, 80), w: str(v.w, 24), d: v.d ? 1 : 0, o: num(v.o, 0, 9e15) }) },
};
const RX = Object.fromEntries(Object.entries(SHAPE).map(([d, s]) => [d, Object.entries(s).map(([k, f]) => [new RegExp(`^${k}$`), f])]));
export function clean(doc, key, v) { // undefined = 모르는 키, null = 지움
  const r = RX[doc] && RX[doc].find(([x]) => x.test(key)); if (!r) return undefined;
  if (v === null) return null;
  if (typeof v === 'object' ? Array.isArray(v) : !['title', 'k', 'c'].includes(key)) return undefined;
  try { const o = r[1](v); return o === null ? undefined : o; } catch { return undefined; }
}

// 표·되는 날은 본인 것만 바꿀 수 있다: 남의 칸이면 true
const OWN = { poll: (k, u) => k.startsWith('v:') && k.slice(k.indexOf(':', 2) + 1) !== u, when: (k, u) => k.startsWith('d:') && k.slice(2) !== u };

export function planSync({ store, rid, call, onChange }) {
  const data = Object.fromEntries(DOCS.map((d) => [d, new Map()])); // 키 → { t, v(지웠으면 null), s: 서버에 있음 }
  let server = false, started = false, top = 0;
  const KEY = `chill.plan.${rid}`;
  function take(doc, key, t, v, s) {
    t = +t; if (!(t > 0) || t > Date.now() + DAY) return false; // 터무니없이 앞선 시각은 안 받음(다른 사람이 못 고치게 됨)
    const m = data[doc]; if (!m) return false;
    v = clean(doc, key, v); if (v === undefined) return false;
    const o = m.get(key); if (o && (o.t > t || (o.t === t && JSON.stringify(o.v) >= JSON.stringify(v)))) { if (s && o.t === t) o.s = 1; return false; }
    if (!o && m.size >= MAX) return false;
    m.set(key, { t, v, s }); if (t > top) top = t; return true;
  }
  // 이 브라우저에 남긴 것
  try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const d of DOCS) for (const [k, t, v, s] of (j.d && j.d[d]) || []) take(d, k, t, v, s); } catch {}
  let saveT = 0;
  function save() {
    clearTimeout(saveT); saveT = setTimeout(() => {
      const d = {}; for (const k of DOCS) if (data[k].size) d[k] = [...data[k]].map(([key, e]) => [key, e.t, e.v, e.s || 0]);
      try {
        const olds = Object.keys(localStorage).filter((k) => k.startsWith('chill.plan.') && k !== KEY).map((k) => [k, JSON.parse(localStorage.getItem(k) || '{}').at || 0]).sort((a, b) => b[1] - a[1]);
        for (const [k] of olds.slice(KEEP)) localStorage.removeItem(k);
        if (Object.keys(d).length) localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), d }));
      } catch {}
    }, 300);
  }
  // 지운 표시 중 치워도 되는 것: 일주일 지났거나 최근 60개를 넘은 것
  const stale = (m) => [...m].filter(([, e]) => e.v === null).sort((a, b) => b[1].t - a[1].t).filter(([, e], i) => i >= 60 || Date.now() - e.t > 7 * DAY).map(([k]) => k);
  // 서버: 키마다 { t, j: JSON 글자 }. 치울 표시는 이때 같이
  function push(doc, keys) {
    if (!keys.length) return;
    const f = {}, m = data[doc], sent = new Map();
    for (const k of keys) { const e = m.get(k); if (e) { f[k] = { t: e.t, j: JSON.stringify(e.v) }; sent.set(k, e); } }
    const old = stale(m).filter((k) => m.get(k).s);
    store.planPut(rid, doc, f, old).then(() => { for (const [, e] of sent) e.s = 1; for (const k of old) m.delete(k); save(); }).catch((e) => console.warn('chill: plan', e?.code || e));
  }
  function start() {
    if (started) return; started = true;
    store.planWatch(rid, (docs) => {
      const first = !server; server = true; let ch = []; const got = {};
      for (const { id, f } of docs) {
        if (!data[id] || !f || typeof f !== 'object') continue; got[id] = f;
        for (const k in f) { let v; try { v = JSON.parse(f[k].j); } catch { continue; } if (take(id, k, f[k].t, v, 1)) ch.push([id, k]); }
      }
      for (const d of DOCS) {
        const f = got[d] || {}, up = [];
        for (const [k, e] of data[d]) if (!(k in f)) { if (e.s) { data[d].delete(k); ch.push([d, k]); } else if (first) up.push(k); } else if (first && e.t > (f[k]?.t || 0)) up.push(k); // 남이 치운 것은 지우고, 서버가 안 되던 때 쓴 것은 올린다
        push(d, up);
      }
      if (ch.length) { save(); onChange(ch, first ? 'load' : 'server'); }
    });
  }
  return {
    data, start, get server() { return server; },
    get: (doc, key) => { const e = data[doc].get(key); return e ? e.v : null; },
    // 접두사로 모으기 → [{ id, ...값 }] (o 순)
    list: (doc, p) => [...data[doc]].filter(([k, e]) => k.startsWith(p) && e.v !== null).map(([k, e]) => ({ id: k.slice(p.length), t: e.t, ...e.v })).sort((a, b) => (a.o || 0) - (b.o || 0)),
    // 여러 개 한 번에: { 키: 값 | null(지움) }
    put(doc, o) {
      const ks = [], out = [];
      for (const k in o) { const t = Math.max(Date.now(), top + 1); if (take(doc, k, t, o[k])) { ks.push(k); out.push([k, t, data[doc].get(k).v]); } }
      if (!ks.length) return false;
      for (let i = 0; i < out.length; i += 20) call.broadcast({ t: 'plo', d: doc, f: out.slice(i, i + 20) });
      if (!server) for (const k of stale(data[doc])) data[doc].delete(k);
      save(); push(doc, ks); onChange(ks.map((k) => [doc, k]), 'me'); return true;
    },
    onData(uid, m) {
      if (m.t === 'open') { if (!server) for (const d of DOCS) { const a = [...data[d]].map(([k, e]) => [k, e.t, e.v]); for (let i = 0; i < a.length; i += 20) call.send(uid, { t: 'plf', d, f: a.slice(i, i + 20) }); } return; }
      if (!DOCS.includes(m.d) || !Array.isArray(m.f)) return;
      if (m.t === 'plf' && server) return; // 서버가 되면 서버가 기준(지운 것이 되살아나지 않게)
      const ch = []; for (const r of m.f.slice(0, 20)) if (Array.isArray(r) && typeof r[0] === 'string' && !(m.t === 'plo' && OWN[m.d] && OWN[m.d](r[0], uid)) && take(m.d, r[0], r[1], r[2])) ch.push([m.d, r[0]]);
      if (ch.length) { save(); onChange(ch, m.t === 'plo' ? 'peer' : 'load', uid); }
    },
  };
}
