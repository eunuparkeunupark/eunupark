// 친구: 통화에서 사람을 누르면(#who 카드) 친구 요청 → 상대가 수락하면 서로의 접속·마지막 접속·열고 있는 방이 보인다.
// 로비(#lobby)는 두 쪽: 친구 목록 | 친구가 연 방. 아래 툴바(#ltabs)로 바꾸거나 옆으로 밀면 쓱 넘어간다. 모르는 사람의 방은 어디에도 안 뜬다(링크로만 들어감).
// 저장: chill_pals/{작은 uid_큰 uid} { u, by, ok, n, at }, chill_users/{uid} { name, photo, on, ts, room }(친구가 있을 때만 1분마다 씀).
import { L as tr } from './i18n.js';
import { $, esc, icon, initial, validRoom } from './util.js';
import { sound } from './sound.js';
import { againHTML } from './again.js';

const BEAT = 60000, ALIVE = 150000;
export const pairId = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);
const short = (s) => String(s || '').slice(0, 40);

export function createFriends(store) {
  const me = store.me, pals = new Map(), users = new Map(), subs = new Map(), cbs = new Set(), told = new Map(), asked = new Set();
  let room = null, wrote = '', timer = 0, first = true, here = null; // here = 지금 들어와 있는 방 id
  const emit = () => { for (const f of cbs) f(); };
  const okd = () => [...pals.values()].filter((p) => p.ok);
  const online = (u) => { const d = users.get(u); return !!d && d.on === true && Date.now() - d.ts < ALIVE; };
  const roomOf = (u) => { const r = online(u) && users.get(u).room; return r && validRoom(r.id) ? r : null; };
  const nameOf = (u) => short(users.get(u)?.name || pals.get(u)?.n?.[u] || tr('누군가', 'Someone'));

  function gotUser(u, d) {
    const old = users.has(u) ? roomOf(u) : undefined; if (d) users.set(u, d); else users.delete(u);
    const r = roomOf(u); if (old !== undefined && r && r.id !== old?.id && r.id !== here && Date.now() - (told.get(r.id) || 0) > 600000) { told.set(r.id, Date.now()); openNote(u, r); } else if (r && old === undefined) told.set(r.id, Date.now()); // 처음 읽을 때 이미 열려 있던 방은 알리지 않음
    emit();
  }
  function gotPals(rows) {
    const had = new Set(pals.keys()); pals.clear();
    for (const p of rows) { const u = Array.isArray(p.u) && p.u.length === 2 && p.u.includes(me.uid) && p.u.find((x) => x !== me.uid); if (u) pals.set(u, { ok: p.ok === true, by: p.by, n: p.n || {}, at: +p.at || 0 }); }
    for (const [u, un] of subs) if (!pals.get(u)?.ok) { un(); subs.delete(u); users.delete(u); }
    for (const [u, p] of pals) {
      if (store.safety.has(u)) { store.palDel(u).catch(() => {}); continue; }
      if (p.ok && !subs.has(u)) subs.set(u, store.userWatch(u, (d) => gotUser(u, d)));
      if (!p.ok && p.by !== me.uid && !asked.has(u)) { asked.add(u); if (!had.has(u)) askNote(u); }
    }
    first = false; beat(true); emit();
  }
  // ── 내 상태 쓰기 ──
  function beat(force) {
    clearTimeout(timer); timer = setTimeout(() => beat(true), BEAT); if (!okd().length) return;
    const on = !document.hidden || !!room, d = { name: short(me.name), photo: String(me.photo || '').slice(0, 900), on, ...(on && room ? { room } : {}) }, k = JSON.stringify(d);
    if (!force && k === wrote) return; wrote = k; store.userPut(d).catch((e) => console.warn('chill: presence', e?.code || e));
  }
  let soon = 0; const later = () => { clearTimeout(soon); soon = setTimeout(() => beat(false), 700); };
  document.addEventListener('visibilitychange', () => beat(false));
  addEventListener('pagehide', () => { if (okd().length) store.userPut({ name: short(me.name), photo: String(me.photo || '').slice(0, 900), on: false }).catch(() => {}); });
  addEventListener('pageshow', (e) => { if (e.persisted) beat(true); });
  store.palsWatch(gotPals); store.safety.on(() => { for (const u of pals.keys()) if (store.safety.has(u)) store.palDel(u).catch(() => {}); });
  setInterval(emit, 20000);

  // ── 알림(위 가운데): 오른쪽 버튼을 누르면 바로 ──
  function pop(u, text, label, go, nm = '') {
    const box = $('notes'); if (!box) return; const el = document.createElement('div'); el.className = 'note in act'; el.innerHTML = `${u ? face(u, 'sm') : icon('bell')}<span><b>${esc(nm || nameOf(u))}</b> ${tr(`님이 ${text}`, `${text}`)}</span><button>${label}</button>`;
    el.querySelector('button').onclick = () => { el.remove(); go(); }; box.prepend(el); while (box.children.length > 3) box.lastChild.remove(); requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); }, 9000); sound.join();
  }
  const enter = (r) => { location.href = `${location.pathname}?r=${r.id}`; };
  const openNote = (u, r) => pop(u, r.n > 1 ? tr('방에 들어갔어요', 'joined a room') : tr('방을 열었어요', 'opened a room'), tr('들어가기', 'Join'), () => enter(r));
  const askNote = (u) => document.body.classList.contains('in-lobby') || pop(u, tr('친구 요청을 보냈어요', 'sent you a friend request'), tr('수락', 'Accept'), () => A.accept(u));
  function face(u, cls = '') { const p = users.get(u)?.photo; return `<span class="av ${cls}">${p ? `<img src="${esc(p)}" alt="" referrerpolicy="no-referrer">` : esc(initial(nameOf(u)))}</span>`; }

  // 앱을 보고 있을 때 온 부름(sw.js → push.js): 다른 방에 있어도 위에 뜨고, 누르면 그 방으로
  const ring = ({ rid, kind, name }) => {
    if (rid === here || Date.now() - (told.get(kind + rid) || 0) < 20000) return; told.set(kind + rid, Date.now());
    if (kind === 'open') { if (Date.now() - (told.get(rid) || 0) < 600000) return; told.set(rid, Date.now()); }
    pop('', kind === 'call' ? tr('불러요', 'is calling you') : tr('방을 열었어요', 'opened a room'), tr('들어가기', 'Join'), () => enter({ id: rid }), name);
  };
  const A = {
    ring,    on: (f) => { cbs.add(f); return () => cbs.delete(f); }, online, roomOf, nameOf, face, enter, get loaded() { return !first; },
    seen: (u) => users.get(u)?.ts || 0,
    list: () => okd().length ? [...pals].filter(([, p]) => p.ok).map(([u]) => u).sort((a, b) => online(b) - online(a) || (users.get(b)?.ts || 0) - (users.get(a)?.ts || 0) || nameOf(a).localeCompare(nameOf(b))) : [],
    asks: () => [...pals].filter(([, p]) => !p.ok && p.by !== me.uid).map(([u]) => u),
    state: (u) => { const p = pals.get(u); return !p ? 'none' : p.ok ? 'ok' : p.by === me.uid ? 'sent' : 'ask'; },
    add: (u, name) => (A.state(u) === 'ask' ? A.accept(u) : store.palAdd(u, { [me.uid]: short(me.name) || tr('누군가', 'Someone'), [u]: short(name) || tr('누군가', 'Someone') })),
    accept: (u) => store.palOk(u), remove: (u) => store.palDel(u),
    // 지금 있는 방(통화 중일 때만). 이름·인원·게임이 바뀌면 다시 씀
    setRoom: (id, r) => { here = id; const s = r ? JSON.stringify(r) : ''; if (s === (room ? JSON.stringify(room) : '')) return; room = r; later(); },
    // 친구가 있는 방들(같은 방은 하나로)
    rooms: () => { const m = new Map(); for (const u of A.list()) { const r = roomOf(u); if (!r) continue; const x = m.get(r.id); if (x) { x.us.push(u); if (users.get(u).ts > x.ts) Object.assign(x, r, { us: x.us, ts: users.get(u).ts }); } else m.set(r.id, { ...r, us: [u], ts: users.get(u).ts }); } return [...m.values()].sort((a, b) => b.us.length - a.us.length || (b.since || 0) - (a.since || 0)); },
  };
  return A;
}

export const ago = (t) => { if (!t) return ''; const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? tr('방금 전', 'Just now') : m < 60 ? tr(`${m}분 전`, `${m}m ago`) : m < 1440 ? tr(`${Math.floor(m / 60)}시간 전`, `${Math.floor(m / 60)}h ago`) : tr(`${Math.floor(m / 1440)}일 전`, `${Math.floor(m / 1440)}d ago`); };
const mins = (ms) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 1 ? tr('방금 시작', 'Just started') : m < 60 ? tr(`${m}분째`, `${m}m`) : tr(`${Math.floor(m / 60)}시간 ${m % 60}분째`, `${Math.floor(m / 60)}h ${m % 60}m`); };

// ── 로비 두 쪽: 옆으로 넘기는 칸(스크롤 스냅)이라 손가락으로 밀어도, 아래 버튼을 눌러도 같은 움직임 ──
export function lobbyPages(box, nav) {
  box.innerHTML = '<div class="lb"><section class="lb-l"></section><section class="lb-r"></section></div>'; const pg = box.firstChild, bs = [...nav.children]; let cur = sessionStorage.getItem('chill.page') === '1' ? 1 : 0;
  bs[0].innerHTML = icon('team'); bs[1].innerHTML = icon('phone');
  const paint = () => bs.forEach((b, i) => { b.classList.toggle('on', i === cur); b.setAttribute('aria-current', i === cur ? 'page' : 'false'); });
  const set = (i) => { if (i === cur) return; cur = i; try { sessionStorage.setItem('chill.page', String(i)); } catch {} paint(); };
  const go = (i, smooth = true) => { set(i); pg.scrollTo({ left: i * pg.clientWidth, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant' }); };
  let aim = 0; nav.addEventListener('click', (e) => { const i = bs.indexOf(e.target.closest('button')); if (i >= 0) { aim = Date.now(); go(i); } });
  pg.addEventListener('scroll', () => { if (pg.clientWidth && Date.now() - aim > 700) set(Math.round(pg.scrollLeft / pg.clientWidth)); }, { passive: true });
  paint(); return { fit: () => go(cur, false) };
}
export function drawLobby(box, fr, label, push) {
  const L = fr.list(), Q = fr.asks(), R = fr.rooms(), on = L.filter(fr.online).length;
  const left = Q.map((u) => `<div class="fr ask">${fr.face(u)}<span class="fr-n"><b>${esc(fr.nameOf(u))}</b><i>${tr('친구 요청', 'Friend request')}</i></span><span class="fr-b"><button class="sh-b yes" data-f="ok" data-u="${esc(u)}">${tr('수락', 'Accept')}</button><button class="sh-b" data-f="no" data-u="${esc(u)}">${tr('거절', 'Decline')}</button></span></div>`).join('')
    + L.map((u) => { const o = fr.online(u), t = ago(fr.seen(u)); return `<button class="fr${o ? ' on' : ''}" data-f="who" data-u="${esc(u)}">${fr.face(u)}<span class="fr-n"><b>${esc(fr.nameOf(u))}</b><i>${o ? tr('접속 중', 'Online') : t}</i></span></button>`; }).join('');
  const right = R.map((r) => { const nm = r.name || tr(`${fr.nameOf(r.us[0])}의 방`, `${fr.nameOf(r.us[0])}'s room`); return `<button class="room" data-r="${esc(r.id)}" data-l="${r.lock ? 1 : 0}" data-n="${esc(nm)}"><span class="rm-t"><b>${esc(nm)}</b>${r.lock ? icon('lock') : ''}</span><span class="rm-f">${r.us.slice(0, 4).map((u) => fr.face(u)).join('')}<b>${r.us.map((u) => esc(fr.nameOf(u))).join(', ')}</b></span><span class="rm-m"><span class="rm-g">${esc(label(r.g) || tr('통화 중', 'In a call'))}</span><span>${icon('person')}${Math.max(r.us.length, Math.floor(+r.n) || 1)}</span>${r.since ? `<span>${icon('clock')}${mins(Date.now() - r.since)}</span>` : ''}</span></button>`; }).join('');
  // 종 버튼(이 기기 알림 켬/끔)과, 친구가 있는데 아직 안 켠 사람에게 안내 한 줄
  const ps = push ? push.state() : 'none', bell = ps === 'none' ? '' : `<button class="ib lb-bell${ps === 'on' ? ' on' : ''}" data-f="bell" aria-pressed="${ps === 'on'}" aria-label="${tr('알림', 'Notifications')}" title="${tr('알림', 'Notifications')}">${icon(ps === 'on' ? 'bell' : 'bellOff')}</button>`;
  const ask = L.length && (ps === 'off' || ps === 'ios') && !push.hidden() ? `<div class="fr bar"><span class="fr-n"><b>${tr('친구가 부르면 알림 받기', 'Get notified when friends call')}</b><i>${tr('앱을 꺼 두어도 와요', 'Even when the app is closed')}</i></span><span class="fr-b"><button class="sh-b yes" data-f="bell">${tr('켜기', 'Turn on')}</button><button class="sh-b" data-f="nobell">${tr('닫기', 'Close')}</button></span></div>` : '';
  const put = (q, h) => { const el = box.querySelector(q); if (el._h !== h) { el._h = h; el.innerHTML = h; } };
  put('.lb-l', `<div class="lb-in"><h2>${tr(`친구${L.length ? `<i>${on}/${L.length}</i>` : ''}`, `Friends${L.length ? `<i>${on}/${L.length}</i>` : ''}`)}${bell}</h2>${againHTML()}${ask}${left || `<p>${fr.loaded ? tr('방을 만들어 친구를 부르고<br>통화에서 친구를 누르면 여기에 추가돼요', 'Open a room, invite people,<br>then tap them in the call to add them here') : ''}</p>${fr.loaded ? `<button class="en-go lb-new" data-f="new">${tr('방 만들기', 'Open a room')}</button>` : ''}`}</div>`);
  put('.lb-r', `<div class="lb-in"><h2>${tr('친구가 연 방', "Friends' rooms")}</h2>${right ? `<div class="rooms">${right}</div>` : `<p>${fr.loaded ? tr('친구가 방을 열면<br>여기에 떠요', 'When a friend opens a room,<br>it shows up here') : ''}</p>`}</div>`);
  const nav = $('ltabs').children; nav[0].classList.toggle('dot', Q.length > 0); nav[1].classList.toggle('dot', R.length > 0);
}

// ── 사람 카드 ──
export function openWho({ store, fr, uid, name, photo, toast, ref, here, sample, ring }) {
  const box = $('who'); let ask = false, busy = false, off = null;
  const close = () => { off?.(); box.hidden = true; box.innerHTML = ''; };
  const draw = () => {
    const s = fr.state(uid), r = s === 'ok' && fr.roomOf(uid), nm = name || fr.nameOf(uid), o = fr.online(uid);
    const h = `<div class="en-card who-card"><button class="who-x" data-w="x" aria-label="${tr('닫기', 'Close')}">${icon('close')}</button>${photo ? `<span class="av"><img src="${esc(photo)}" alt="" referrerpolicy="no-referrer"></span>` : s === 'ok' ? fr.face(uid) : `<span class="av">${esc(initial(nm))}</span>`}<h2>${esc(nm)}</h2>${s === 'ok' ? `<p class="${o ? 'on' : ''}">${o ? tr('접속 중', 'Online') : ago(fr.seen(uid)) || tr('친구', 'Friend')}</p>` : ''}
      ${r && r.id !== here ? tr('<button class="en-go" data-w="go">방에 들어가기</button>', '<button class="en-go" data-w="go">Join room</button>') : s === 'ok' && ring ? tr('<button class="en-go" data-w="ring">통화하기</button>', '<button class="en-go" data-w="ring">Call</button>') : ''}${{ none: tr('<button class="en-go" data-w="add">친구 추가</button>', '<button class="en-go" data-w="add">Add friend</button>'), ask: tr('<button class="en-go" data-w="add">친구 요청 수락</button>', '<button class="en-go" data-w="add">Accept request</button>'), sent: tr('<button class="en-go who-g" data-w="del">요청 보냄 · 취소</button>', '<button class="en-go who-g" data-w="del">Requested · Cancel</button>'), ok: `<button class="en-go who-g${ask ? ' ask' : ''}" data-w="del">${ask ? tr('정말 끊을까요?', 'Remove for sure?') : tr('친구 끊기', 'Remove friend')}</button>` }[s]}<button class="who-r" data-w="rep">${tr('신고·차단', 'Report or block')}</button></div>`;
    if (box._h !== h || !box.innerHTML) { box._h = h; box.innerHTML = h; }
  };
  box.onclick = async (e) => {
    if (e.target === box) { close(); return; } const w = e.target.closest('[data-w]')?.dataset.w; if (!w || busy) return;
    if (w === 'x') close(); else if (w === 'ring') { close(); ring(uid); } else if (w === 'go') fr.enter(fr.roomOf(uid)); else if (w === 'rep') { close(); store.safety.open({ target: uid, name: name || fr.nameOf(uid), ref, sample: sample?.() || '' }); }
    else if (w === 'del' && fr.state(uid) === 'ok' && !ask) { ask = true; draw(); }
    else { busy = true; try { await (w === 'add' ? fr.add(uid, name) : fr.remove(uid)); if (w === 'del' && ask) close(); } catch (err) { console.warn('chill: friend', err?.code || err); toast(tr('지금은 할 수 없어요. 잠시 뒤에 다시 해 주세요', "That's not available right now. Try again in a moment")); } busy = false; ask = false; if (!box.hidden) draw(); }
  };
  off = fr.on(draw); box._h = ''; box.hidden = false; draw();
}
