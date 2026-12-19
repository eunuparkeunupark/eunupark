// EP Chill 화면. 주소에 ?r= 이 없으면 로비(지금 통화 중인 방 목록), 있으면 그 방: 캠·마이크로 이야기하고 아래 게임 탭에서 같이 게임을 한다.
// 디자인: 위 줄(C 로고·초대 링크·설정 | 마이크·캠·사진), 가운데 캠 칸 격자(프사·이름·방장 왕관·음소거), 아래 통화/게임 탭.
// 통화는 call.js(P2P), 게임은 games.js(호스트가 규칙을 돌림), 사진은 DataChannel 로 조각내 보낸다(서버에 안 남음).
import { $, esc, icon, initial, roomId, validRoom } from './util.js';
import { createFab } from '../wae/wae-shell.js';
import { createCall } from './call.js';
import { createGames, GAMES, ORDER, LABEL, isBot } from './games.js';
import { starts, stages } from './games/wordchain.js';
import { sound } from './sound.js';
import { N as ON } from './games/omok.js';
import chessRules, { legal as legalChess } from './games/chess.js';

const NAME_KEY = 'chill.name', PREF_KEY = 'chill.pref';
const OK_KEY = (rid) => `chill.ok.${rid}`; // 이 탭에서 비밀번호를 맞힌 방
const lobbyURL = () => location.pathname;
const roomURL = (rid) => `${location.pathname}?r=${rid}`;

export function start(store) {
  const rid = new URLSearchParams(location.search).get('r');
  if (validRoom(rid)) room(store, rid); else lobby(store);
}

// 통화 시간: 같은 문서 안의 ts·since 차이 + 그 ts 를 내가 본 뒤 지난 시간(기기 시계 차이 무시)
const fmtMin = (ms) => { const m = Math.floor(ms / 60000); return m < 1 ? '<1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

// ── 로비: 지금 통화 중인 방(방 이름·방장·인원·통화 시간·잠금). 잠긴 방은 4자리 비밀번호 ──
function lobby(store) {
  document.body.classList.add('in-lobby');
  const box = $('lobby'); box.hidden = false;
  $('grid').hidden = true;
  const seen = new Map(); // 방 id → { ts, at: 그 ts 를 내 시계로 본 때 }
  let list = [];
  const fresh = (r) => {
    const now = Date.now(); let s = seen.get(r.id);
    if (!s || s.ts !== r.ts) { s = { ts: r.ts, at: s ? now : now - Math.max(0, Math.min(60000, now - (r.ts || 0))) }; seen.set(r.id, s); }
    return now - s.at < 40000;
  };
  function draw() {
    const now = Date.now();
    const rows = list.filter((r) => r.n > 0 && fresh(r)).sort((a, b) => b.n - a.n || (a.since || 0) - (b.since || 0));
    const html = rows.length ? `<div class="rooms">${rows.map((r) => {
      const el = (r.ts || 0) - (r.since || r.ts || 0) + (now - seen.get(r.id).at);
      const nm = r.name || `${r.hostName || 'Someone'}'s room`;
      return `<button class="room" data-r="${esc(r.id)}" data-l="${r.locked ? 1 : 0}" data-n="${esc(nm)}">
        <span class="rm-t"><b>${esc(nm)}</b>${r.locked ? icon('lock') : ''}</span>
        <span class="rm-m"><span>${icon('crown')}${esc(r.hostName || '')}</span><span>${icon('person')}${r.n}</span><span>${icon('clock')}${fmtMin(el)}</span></span></button>`;
    }).join('')}</div>` : '<p class="lb-empty">No rooms right now</p>';
    if (box.dataset.k !== html) { box.dataset.k = html; box.innerHTML = html; }
  }
  store.rooms((rows) => { list = rows; draw(); });
  setInterval(draw, 5000);
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.room'); if (!b) return;
    const rid = b.dataset.r;
    if (b.dataset.l !== '1') { location.href = roomURL(rid); return; }
    pinBox({ title: b.dataset.n, acts: [{ label: 'Enter', go: async (v) => {
      if (!(await store.tryPin(rid, v))) return false;
      try { sessionStorage.setItem(OK_KEY(rid), '1'); } catch {}
      location.href = roomURL(rid); return true;
    } }] });
  });
  createFab(() => { location.href = roomURL(roomId()); }, { label: 'New room', id: 'newRoom' });
  window.__chill = { lobby: true, me: store.me };
  draw();
}

// 4자리 비밀번호 창. acts: [{ label, cls, go(v) → true(닫기)·false(틀림, 흔들기), any: 비밀번호 없이도 }]
function pinBox({ title, value = '', acts }) {
  const box = $('pin');
  box.innerHTML = `<form class="en-card pin-card">${icon('lock', 'pin-ic')}<h2>${esc(title)}</h2>
    <input name="pin" class="pin-in" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000" value="${esc(value)}">
    <div class="pin-acts">${acts.map((a, i) => `<button class="en-go ${a.cls || ''}" data-i="${i}" ${i ? 'type="button"' : ''}>${esc(a.label)}</button>`).join('')}</div>
    <button type="button" class="pin-x">Cancel</button></form>`;
  box.hidden = false;
  const form = box.querySelector('form'), inp = form.querySelector('input');
  inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); });
  setTimeout(() => inp.focus(), 0);
  const close = () => { box.hidden = true; box.innerHTML = ''; };
  const run = async (a) => {
    const v = inp.value;
    if (!a.any && !/^\d{4}$/.test(v)) { shake(form); inp.focus(); return; }
    for (const b of form.querySelectorAll('button')) b.disabled = true;
    let ok = false; try { ok = await a.go(v); } catch (e) { console.warn('chill: pin', e); }
    for (const b of form.querySelectorAll('button')) b.disabled = false;
    if (ok) close(); else { shake(form); inp.select(); }
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); run(acts[0]); });
  form.addEventListener('click', (e) => {
    if (e.target.closest('.pin-x')) { close(); return; }
    const b = e.target.closest('[data-i]'); if (b && b.type === 'button') run(acts[+b.dataset.i]);
  });
  box.onclick = (e) => { if (e.target === box) close(); };
}
function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

function room(store, rid) {
  const me = store.me;
  const link = `${location.origin}${roomURL(rid)}`;
  let room = { owner: null };
  let roomSeen = 0; // room.ts 가 바뀐 때(내 시계)
  const onRoom = (d) => { if (!d) return; if (d.ts !== room.ts) roomSeen = Date.now(); room = d; paintRoom(); render(); };
  store.ensureRoom(rid).then((r) => { if (r && !room.created) onRoom(r); store.watchRoom(rid, onRoom); }).catch(() => store.watchRoom(rid, onRoom));

  const ui = { tab: 'call', joined: false, speaking: new Set(), photo: null, sheet: false };
  const pref = (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch { return {}; } })();
  const call = createCall({
    store, rid, nr: [0, 1, 2].includes(pref.nr) ? pref.nr : 1,
    onError: () => toast("Couldn't reach the room server"),
    onChange: () => render(),
    onSpeaking: (s) => { ui.speaking = s; paintSpeaking(); },
    onData: (uid, m) => onData(uid, m),
  });
  store.callMembers(rid, (rows) => call.setMembers(rows));
  const rowOf = (u) => call.members.find((r) => r.id === u);
  const nameOf = (u) => (u === me.uid ? me.name : rowOf(u)?.name || games?.st.pub?.names?.[u] || 'Someone');
  const photoOf = (u) => (u === me.uid ? me.photo : rowOf(u)?.photo) || '';
  const games = createGames({ call, me, nameOf, onChange: (why) => onGames(why) });

  // ── 데이터(P2P) ──
  const parts = new Map(); // 사진 조각 id → { n, got: [], from }
  function onData(uid, m) {
    if (!m || !m.t) return;
    if (m.t === 'ph') {
      const P = parts.get(m.id) || { n: m.n, got: new Array(m.n), c: 0 };
      if (!P.got[m.i]) { P.got[m.i] = m.d; P.c++; } parts.set(m.id, P);
      if (P.c === P.n) { parts.delete(m.id); showPhoto(P.got.join(''), uid); }
      return;
    }
    games.onMessage(uid, m);
  }

  // ── 위 버튼 ──
  const top = $('top');
  top.querySelector('#bShare').innerHTML = icon('share');
  top.querySelector('.logo').onclick = () => goLobby();
  $('bLock').onclick = lockMenu;
  const rname = $('rname');
  rname.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); rname.blur(); } if (e.key === 'Escape') { rname.value = room.name || ''; rname.blur(); } });
  rname.addEventListener('change', async () => {
    const v = rname.value.trim().slice(0, 30);
    if (room.owner !== me.uid || v === (room.name || '')) return;
    try { await store.updateRoom(rid, { name: v }); room = { ...room, name: v }; paintRoom(); } catch (e) { console.warn('chill: name', e); toast("Couldn't save the room name"); rname.value = room.name || ''; }
  });
  // 방 이름·잠금 표시(방장만 고침)
  function paintRoom() {
    const own = room.owner === me.uid;
    rname.readOnly = !own; rname.classList.toggle('own', own);
    rname.placeholder = own ? 'Room name' : '';
    if (document.activeElement !== rname) rname.value = room.name || '';
    $('bLock').innerHTML = icon(room.locked ? 'lock' : 'unlock');
    $('bLock').classList.toggle('lk', !!room.locked);
    $('bLock').title = room.locked ? 'Locked' : 'Lock room';
    enter.querySelector('.en-room').textContent = room.name || rid;
    if (!ui.joined && !needPin()) pinIn.hidden = true;
  }
  async function lockMenu() {
    if (room.owner !== me.uid) { toast(room.locked ? 'Locked by the host' : 'Only the host can lock'); return; }
    const set = async (v) => { await store.setPin(rid, v); room = { ...room, locked: !!v }; paintRoom(); toast(v ? 'Room locked' : 'Room unlocked'); return true; };
    if (!room.locked) pinBox({ title: 'Lock room', acts: [{ label: 'Lock', go: set }] });
    else pinBox({ title: 'Locked', value: await store.getPin(rid).catch(() => ''), acts: [{ label: 'Change', go: set }, { label: 'Unlock', cls: 'ghost', any: true, go: () => set(null) }] });
  }
  async function goLobby() { if (ui.joined) { await summary(true); await call.leave(); } location.href = lobbyURL(); }
  top.querySelector('#bSet').innerHTML = icon('gear');
  top.querySelector('#bPhoto').innerHTML = icon('image');
  // 전체화면(사진 버튼 옆). API 가 없으면(아이폰 사파리) 숨김
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fsOk = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  const paintFull = () => { $('bFull').innerHTML = icon(fsEl() ? 'fullExit' : 'full'); $('bFull').title = fsEl() ? 'Exit full screen' : 'Full screen'; };
  $('bFull').hidden = !fsOk; paintFull();
  $('bFull').onclick = async () => {
    const d = document, el = d.documentElement;
    try { if (fsEl()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d); else await (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch (e) { console.warn('chill: fullscreen', e); }
  };
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { paintFull(); render(); });
  const tabs = $('tabs');
  tabs.querySelector('[data-tab=call]').innerHTML = icon('phone');
  tabs.querySelector('[data-tab=games]').innerHTML = icon('pad');
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('bMic').onclick = () => { if (!call.toggleMic()) toast(call.S.noMic ? 'No microphone access' : ''); savePref(); };
  $('bCam').onclick = async () => { if (!(await call.toggleCam())) toast('No camera access'); savePref(); };
  $('bShare').onclick = invite;
  $('bSet').onclick = () => { ui.sheet = !ui.sheet; renderSheet(); };
  $('bPhoto').onclick = () => $('file').click();
  $('file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) sharePhoto(f); };
  const savePref = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ mic: call.S.mic, cam: call.S.cam, nr: call.S.nr })); } catch {} };

  async function invite() {
    try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: 'EP Chill', url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Invite link', link); }
  }
  let toastT = 0;
  function toast(t) { if (!t) return; const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2200); }

  // ── 입장 카드 ──
  const enter = $('enter');
  const nameIn = enter.querySelector('[name=name]');
  nameIn.value = me.guest ? me.name || localStorage.getItem(NAME_KEY) || '' : me.name;
  nameIn.disabled = !me.guest;
  const st0 = { mic: pref.mic !== false, cam: !!pref.cam };
  const paintEnter = () => {
    enter.querySelector('[data-k=mic]').innerHTML = icon(st0.mic ? 'mic' : 'micOff');
    enter.querySelector('[data-k=cam]').innerHTML = icon(st0.cam ? 'cam' : 'camOff');
    enter.querySelector('[data-k=mic]').classList.toggle('off', !st0.mic);
    enter.querySelector('[data-k=cam]').classList.toggle('off', !st0.cam);
  };
  paintEnter();
  enter.querySelector('.en-dev').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; st0[b.dataset.k] = !st0[b.dataset.k]; paintEnter(); });
  const pinIn = enter.querySelector('[name=pin]');
  pinIn.addEventListener('input', () => { pinIn.value = pinIn.value.replace(/\D/g, '').slice(0, 4); });
  const needPin = () => !!room.locked && room.owner !== me.uid && !sessionStorage.getItem(OK_KEY(rid));
  enter.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nm = nameIn.value.trim().slice(0, 20);
    const card = enter.querySelector('.en-card');
    if (me.guest && !nm) { shake(card); nameIn.focus(); return; }
    const btn = enter.querySelector('.en-go');
    const done = () => { btn.disabled = false; btn.textContent = 'Join'; };
    btn.disabled = true; btn.textContent = 'Joining…';
    if (!pinIn.hidden || needPin()) {
      if (pinIn.hidden) { pinIn.hidden = false; pinIn.focus(); done(); return; }
      if (!/^\d{4}$/.test(pinIn.value) || !(await store.tryPin(rid, pinIn.value))) { shake(card); pinIn.select(); done(); return; }
      try { sessionStorage.setItem(OK_KEY(rid), '1'); } catch {}
    }
    if (me.guest) { me.name = nm; try { localStorage.setItem(NAME_KEY, nm); } catch {} }
    try { await call.join(st0); }
    catch (err) {
      // 잠긴 방(비밀번호가 바뀌었거나 아직 안 침)
      console.warn('chill: join', err);
      try { sessionStorage.removeItem(OK_KEY(rid)); } catch {}
      if (room.locked) { pinIn.hidden = false; pinIn.value = ''; pinIn.focus(); } else toast("Couldn't reach the room server");
      shake(card); done(); return;
    }
    ui.joined = true; enter.hidden = true; savePref(); render(); summary();
  });
  addEventListener('pointerdown', () => call.resume(), { capture: true });

  // ── 탭 ──
  function setTab(t) { ui.tab = t; render(); }

  // ── 그리기 ──
  const grid = $('grid'), gview = $('gview'), stageEl = grid.parentNode, gTitle = $('gtitle');
  const lvote = () => { const p = games.st.pub; return onStage() && p.game === 'liar' && p.phase === 'play' && p.s?.ph === 'vote'; };
  // 게임 무대: 진행 중이거나 막 끝난 판이 있으면 위에 캠 한 줄 + 아래 게임(받은 디자인)
  const inGame = () => { const p = games.st.pub; return !!(ui.joined && p && p.s && (p.phase === 'play' || p.phase === 'over')); };
  // 게임 중에도 위·아래 메뉴는 그대로: 게임 탭이면 무대, 통화 탭이면 얼굴만
  const onStage = () => inGame() && ui.tab === 'games';
  const tiles = new Map(); // uid → { el, video, key }
  function people() {
    const rows = call.members.slice();
    if (ui.joined && !rows.find((r) => r.id === me.uid)) rows.push({ id: me.uid, name: me.name, photo: me.photo, at: call.S.at, mic: call.S.mic, cam: call.S.cam });
    return rows.sort((a, b) => (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1));
  }
  function ownerOf(list) { return list.find((r) => r.id === room.owner)?.id || list[0]?.id || null; }
  // 로비 요약: 왕관을 가진 사람이 10초마다(인원·통화 시작·방장 이름). 방장이 통화에 없으면 가장 먼저 온 사람이 방장이 된다.
  async function summary(leaving = false) {
    if (!ui.joined) return;
    const list = people(), own = ownerOf(list);
    if (own !== me.uid) return;
    const now = Date.now(), n = Math.max(0, list.length - (leaving ? 1 : 0));
    const live = room.n > 0 && room.ts && now - roomSeen < 40000;
    const since = live && room.since ? roomSeen - (room.ts - room.since) : now;
    const patch = { n, since: n ? Math.round(since) : 0, ts: now, hostName: String(nameOf(own) || '').slice(0, 40) };
    if (room.owner && room.owner !== me.uid && !leaving) patch.owner = me.uid;
    try { await store.updateRoom(rid, patch); room = { ...room, ...patch }; roomSeen = now; paintRoom(); }
    catch (e) {
      if (patch.owner) { delete patch.owner; try { await store.updateRoom(rid, patch); room = { ...room, ...patch }; roomSeen = now; } catch {} } // 아직 방장 자리가 안 비었다고 보면 요약만
      else console.warn('chill: summary', e);
    }
  }
  setInterval(() => summary(), 10000);
  addEventListener('pagehide', () => { summary(true); });
  function render() {
    $('bMic').innerHTML = icon(call.S.mic && !call.S.noMic ? 'mic' : 'micOff');
    $('bMic').classList.toggle('off', !(call.S.mic && !call.S.noMic));
    $('bCam').innerHTML = icon(call.S.cam ? 'cam' : 'camOff');
    $('bCam').classList.toggle('off', !call.S.cam);
    for (const b of tabs.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === ui.tab);
    const ig = onStage();
    document.body.classList.toggle('ingame', ig);
    // 게임 고르기(게임 탭, 게임 전): 위에 캠 한 줄 + 아래 게임 카드
    const gp = !inGame() && ui.tab === 'games';
    document.body.classList.toggle('gpick', gp);
    // 라이어게임 투표: 캠 줄 자리가 '투표' 패널이 됨(내 칸은 숨김, 칸 아래 ✓)
    const lv = lvote();
    document.body.classList.toggle('lvote', lv);
    gTitle.hidden = !lv;
    if (lv && gTitle.dataset.k !== String(games.st.pub.s.until)) { gTitle.dataset.k = games.st.pub.s.until; gTitle.innerHTML = `<b>투표</b><span class="lr-t" data-until="${games.st.pub.s.until}"></span>`; timers(); }
    grid.hidden = !ig && !gp && ui.tab !== 'call'; gview.hidden = ui.tab !== 'games';
    renderTiles();
    if (ui.tab === 'games') renderGames();
    renderCard();
    if (ui.sheet) renderSheet();
  }
  function streamOf(u) {
    if (u === me.uid) return call.S.cam ? call.localVideo : null;
    const p = call.peers.get(u); const r = rowOf(u);
    return p && p.video && r && r.cam ? p.video : null;
  }
  function avatarHTML(u, cls) {
    const ph = photoOf(u);
    return `<span class="av ${cls}">${ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(initial(nameOf(u)))}</span>`;
  }
  function renderTiles() {
    let list = ui.joined ? people() : [];
    const own = ownerOf(list);
    const gp = games.st.pub, ig = onStage(), gs = ig ? gp.s : null, gg = ig ? GAMES[gp.game] : null;
    if (gs && gs.order) { // 게임 순서대로(로봇 칸도), 구경하는 사람은 뒤에
      for (const u of gs.order) if (isBot(u) && !list.find((r) => r.id === u)) list.push({ id: u, bot: true });
      const ix = (u) => { const i = gs.order.indexOf(u); return i < 0 ? 999 : i; };
      list = list.slice().sort((a, b) => ix(a.id) - ix(b.id));
    }
    const seen = new Set();
    for (const r of list) {
      const u = r.id; seen.add(u);
      let t = tiles.get(u);
      if (!t) {
        const el = document.createElement('div'); el.className = 'tile'; el.dataset.u = u;
        el.innerHTML = '<video autoplay playsinline muted></video><div class="t-mid"></div><div class="t-head"></div><div class="t-mute"></div><div class="t-badge"></div>';
        t = { el, video: el.querySelector('video'), key: '', src: null };
        tiles.set(u, t);
      }
      if (t.el.parentNode !== grid || grid.children[list.indexOf(r)] !== t.el) grid.insertBefore(t.el, grid.children[list.indexOf(r)] || null);
      const mic = u === me.uid ? call.S.mic && !call.S.noMic : r.mic !== false;
      const key = [nameOf(u), photoOf(u), u === own, mic].join('|');
      if (t.key !== key) {
        t.key = key;
        t.el.querySelector('.t-head').innerHTML = `${avatarHTML(u, 'sm')}<b>${esc(nameOf(u))}</b>${u === own ? icon('crown', 'crown') : ''}`;
        t.el.querySelector('.t-mid').innerHTML = avatarHTML(u, 'lg');
        t.el.querySelector('.t-mute').innerHTML = mic ? '' : icon('micOff');
      }
      const s = streamOf(u);
      if (t.src !== s) { t.src = s; t.video.srcObject = s; if (s) t.video.play().catch(() => {}); }
      t.el.classList.toggle('vid', !!s);
      t.video.classList.toggle('mirror', u === me.uid);
      const p = call.peers.get(u);
      t.el.classList.toggle('bot', !!r.bot);
      t.el.classList.toggle('me', u === me.uid);
      t.el.classList.toggle('wait', u !== me.uid && !r.bot && !(p && p.pc.connectionState === 'connected'));
      // 차례인 사람 = 빨간 테두리, 탈락(끝말잇기 alive·Fruit Bell outs·Color Cards gone)은 흐림
      t.el.classList.toggle('turn', !!gs && gp.phase === 'play' && gs.cur === u);
      const out = !!gs && (gs.order || []).includes(u) && ((gs.alive && !gs.alive.includes(u)) || (gs.outs || gs.gone || []).includes(u));
      t.el.classList.toggle('out', out);
      const bd = gs && gg.badge ? gg.badge(gs, u) : '';
      const be = t.el.querySelector('.t-badge'); if (be.textContent !== bd) be.textContent = bd;
      be.hidden = !bd;
    }
    for (const [u, t] of tiles) if (!seen.has(u)) { t.video.srcObject = null; t.el.remove(); tiles.delete(u); }
    const rowMode = ig || (ui.tab === 'games' && ui.joined);
    if (rowMode) fitRow(list.length - (lvote() && seen.has(me.uid) ? 1 : 0)); else fitGrid(list.length);
    grid.classList.toggle('row', rowMode);
    paintSpeaking();
  }
  // 칸(세로 2:3)을 화면에 가장 크게 들어가게: 열 수를 바꿔 보며 고른다
  const setVars = (o) => { for (const k in o) stageEl.style.setProperty(k, o[k]); };
  // 게임 중: 한 줄(5칸 넘으면 옆으로 넘김), 2명이면 정사각에 가까운 큰 칸
  function fitRow(n) {
    if (!n) return;
    const lv = lvote(), W = grid.clientWidth - (lv ? 2 * PADX() + 8 : 2), H = stageEl.clientHeight, gap = W < 600 ? 10 : 16;
    if (W <= 0) return;
    const c = Math.min(n, 5), ar = n <= 2 && !lv ? 1 : 1.5;
    const p = games.st.pub, board = onStage() && (p.game === 'omok' || p.game === 'chess'); // 판 게임은 칸을 줄여 판을 크게
    const w = Math.max(56, Math.min((W - gap * (c - 1)) / c, (H * (lv ? 0.42 : board ? 0.17 : n <= 2 ? 0.29 : 0.25)) / ar, lv ? 360 : 320));
    setVars({ '--sh': `${H}px`, '--tw': `${Math.floor(w)}px`, '--ts': (w / 500).toFixed(3), '--cols': n, '--gap': `${gap}px`, '--ar': ar });
  }
  const PADX = () => (innerWidth <= 560 ? 12 : 18); // 투표 패널 안쪽 여백(CSS 와 같게)
  function fitGrid(n) {
    if (!n) return;
    const W = grid.clientWidth - 2, H = grid.clientHeight - 2, gap = W < 600 ? 14 : 18;
    if (W <= 0 || H <= 0) return;
    let best = { w: 0, c: 1 };
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c);
      const w = Math.min((W - gap * (c - 1)) / c, ((H - gap * (r - 1)) / r) * (2 / 3));
      if (w > best.w) best = { w, c };
    }
    if (best.w < 110) best = { w: (W - gap) / 2, c: Math.min(2, n) }; // 너무 많으면 2열로 두고 스크롤
    setVars({ '--tw': `${Math.floor(best.w)}px`, '--ts': (best.w / 500).toFixed(3), '--cols': best.c, '--gap': `${gap}px`, '--ar': 1.5 });
    grid.classList.toggle('scroll', best.w * 1.5 * Math.ceil(n / best.c) > H + 4);
  }
  addEventListener('resize', () => render());
  function paintSpeaking() {
    for (const [u, t] of tiles) t.el.classList.toggle('talk', ui.speaking.has(u));
    for (const el of gview.querySelectorAll('.strip [data-u]')) el.classList.toggle('talk', ui.speaking.has(el.dataset.u));
  }

  // ── 게임 탭 ──
  let shown = '', lastPhase = '';
  gview.innerHTML = '<div class="strip" hidden></div><div class="gbody"></div><div class="gwc"></div>';
  const gStrip = gview.querySelector('.strip'), gBody = gview.querySelector('.gbody'), wcHost = gview.querySelector('.gwc');
  function onGames(why) {
    const p = games.st.pub;
    const ph = p ? p.game + ':' + p.phase : '';
    if (ph !== lastPhase) {
      // 게임 중에는 무대(캠 줄 + 게임)가 탭을 대신한다. 게임 목록으로 돌아오면 게임 탭
      if (p && (p.phase === 'pick' || p.phase === 'lobby') && /:(play|over)$/.test(lastPhase)) ui.tab = p.stop ? 'call' : 'games';
      if (p && p.phase === 'play' && !/:(play|over)$/.test(lastPhase)) ui.tab = 'games'; // 판이 시작되면 한 번 게임 탭으로
      lastPhase = ph;
    }
    if (why === 'typing') { renderCard(); return; }
    render();
  }
  function renderGames() {
    const p = games.st.pub, priv = games.st.priv, nm = (u) => esc(p?.names?.[u] || nameOf(u));
    let html = '';
    if (onStage()) html = stageHTML(p, priv, nm);
    else if (!p || p.phase === 'pick') {
      html = `<div class="gcards">${ORDER.map((k) => { const g = GAMES[k]; return `<button class="gcard" data-a="pick" data-v="${k}"><b>${esc(LABEL[k])}</b><span>${g.min === g.max ? g.min : `${g.min}-${g.max}`}${icon('person')}</span></button>`; }).join('')}</div>`;
    } else {
      const g = GAMES[p.game];
      if (p.phase === 'lobby') { // 게임을 눌렀고 준비(사전 받기) 중: 준비되면 호스트가 바로 시작
        html = `<div class="tb"><div class="tb-h">${esc(LABEL[p.game])}<button class="tb-x" data-a="back">Games</button></div><div class="tb-sub">${esc(g.rules)}</div><div class="g-load">Loading…</div></div>`;
      } else {
        const over = p.phase === 'over';
        const body = p.s ? g.view(p.s, priv, me.uid, nm, games.st.ui, over) : '';
        const ov = !over ? '' : `<div class="tb-over"><span>${p.over?.text ? esc(p.over.text) : p.over?.win?.length ? `${p.over.win.map(nm).join(', ')} win!` : 'Game over'}</span><span><button class="tb-btn sm" data-a="start" ${p.can ? '' : 'disabled'}>Again</button> <button class="tb-btn sm ghost" data-a="back">Games</button></span></div>`;
        const board = p.s && p.game === 'omok' ? omokBoard(p, over) : p.s && p.game === 'chess' ? chessBoard(p, over) : '';
        const hint = over ? '' : `${p.game === 'wordchain' ? '<button class="tb-btn sm ghost" data-tab="call">Cams</button>' : ''}<button class="tb-x" data-a="end">End</button>`;
        html = `<div class="tb"><div class="tb-h">${esc(LABEL[p.game])}${hint}</div>${ov}${body}${board}</div>`;
      }
    }
    // 위 얼굴 줄(말하는 사람 테두리는 paintSpeaking 이 따로 바꾼다)
    const sk = p && p.phase !== 'pick' && !inGame() ? people().map((r) => r.id + nameOf(r.id) + photoOf(r.id)).join() + (p.bots || []).join() : '';
    if (gStrip.dataset.k !== sk) {
      gStrip.dataset.k = sk; gStrip.hidden = !sk;
      gStrip.innerHTML = !sk ? '' : people().map((r) => `<span data-u="${esc(r.id)}">${avatarHTML(r.id, 'md')}<i>${esc(nameOf(r.id))}</i></span>`).join('') + (p.bots || []).map((b) => `<span><span class="av md bot">B</span><i>${esc(p.names[b] || b)}</i></span>`).join('');
      paintSpeaking();
    }
    if (html === shown) { timers(); return; }
    shown = html;
    const keep = {}; let focus = null;
    for (const el of gBody.querySelectorAll('input[name]')) { keep[el.name] = el.value; if (el === document.activeElement) focus = el.name; }
    gBody.innerHTML = html;
    for (const el of gBody.querySelectorAll('input[name]')) if (keep[el.name] != null) el.value = keep[el.name];
    if (focus) { const el = gBody.querySelector(`input[name="${focus}"]`); if (el && !el.disabled) el.focus(); }
    else { const el = gBody.querySelector('input[autofocus]'); if (el && !el.disabled && !matchMedia('(pointer:coarse)').matches) el.focus(); }
    timers();
  }
  function timers() { for (const el of stageEl.querySelectorAll('[data-until]')) el.textContent = Math.max(0, Math.ceil((+el.dataset.until - Date.now()) / 1000)); }
  // 무대 HTML: 위 줄(게임 이름·차례·끝내기) / 끝났으면 결과(Again·Games·로봇) / 칸 아래 줄(Fruit Bell 앞면 카드) / 게임
  function stageHTML(p, priv, nm) {
    const g = GAMES[p.game], s = p.s, over = p.phase === 'over', host = games.amHost();
    const status = !over && g.status ? g.status(s, me.uid, nm) : '';
    const res = p.over?.text ? esc(p.over.text) : p.over?.win?.length ? `${p.over.win.map(nm).join(', ')} win!` : 'Game over';
    const bar = `<div class="g-bar"><b>${esc(LABEL[p.game])}</b><span>${over ? res : status}</span></div>`;
    // 아래 버튼: 게임 중 = Stop(판 끝내기), 끝나면 Again·Another Games·Stop(통화로)
    const ov = !over ? '<div class="g-end"><button class="g-btn stop" data-a="end">Stop</button></div>'
      : `<div class="g-end"><button class="g-btn again" data-a="start">Again</button><button class="g-btn other" data-a="back">Another Games</button><button class="g-btn stop" data-a="stop">Stop</button></div>${host ? `<div class="g-bots"><button data-a="addbot">+ Bot</button>${p.bots.length ? '<button data-a="rmbot">− Bot</button>' : ''}</div>` : ''}`;
    const lv = lvote(), order = [...grid.children].map((el) => el.dataset.u).filter((u) => !(lv && u === me.uid));
    const und = g.under ? order.map((u) => g.under(s, u, me.uid, priv, over)) : [];
    const under = und.some(Boolean) ? `<div class="g-under">${und.map((h) => `<div>${h}</div>`).join('')}</div>` : '';
    const board = p.game === 'omok' ? omokBoard(p, over) : p.game === 'chess' ? chessBoard(p, over) : '';
    const body = g.view(s, priv, me.uid, nm, games.st.ui, over) || '';
    const main = board ? `<div class="g-panel g-p-${p.game}">${board}</div>` : body;
    return `${under}${bar}<div class="g-main g-${p.game}">${main}</div>${ov}`;
  }
  setInterval(() => { if (ui.tab === 'games') renderGames(); renderCard(); }, 250);

  gview.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { setTab(t.dataset.tab); return; }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled || b.tagName === 'FORM') return; // 폼 안 버튼(Enter)은 submit 이 보낸다
    e.preventDefault();
    const S = games.st;
    if (b.dataset.a === 'ui') { S.ui[b.dataset.k] = b.dataset.v === '' ? null : b.dataset.v; shown = ''; renderGames(); return; }
    const m = { a: b.dataset.a };
    if (b.dataset.v != null) m.v = isNaN(+b.dataset.v) || b.dataset.v === '' ? b.dataset.v : +b.dataset.v;
    if (b.dataset.c) m.c = b.dataset.c;
    if (b.dataset.f != null) { m.f = +b.dataset.f; m.t = +b.dataset.t; }
    if (m.a === 'watch') m.v = !!m.v;
    S.ui = {}; games.send(m);
  });
  gview.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target;
    const inp = f.querySelector('input[name]'); const v = (inp?.value || '').trim(); if (!v) return;
    games.send({ a: f.dataset.a, v }); inp.value = '';
  });
  // 게임 키(Fruit Bell 의 Space·B, Color Cards 의 L)
  addEventListener('keydown', (e) => {
    if (e.repeat || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
    const p = games.st.pub; if (!p || p.phase !== 'play') return;
    const k = GAMES[p.game]?.keys?.[e.code]; if (!k) return;
    e.preventDefault(); games.send({ a: k });
  });

  // 오목 판: 15×15 교차점 버튼
  function omokBoard(p, over) {
    const s = p.s, b = s.b, my = !over && s.cur === me.uid;
    let h = '';
    for (let i = 0; i < ON * ON; i++) {
      const c = b[i];
      h += c !== '0' ? `<i class="st s${c}${i === s.last ? ' last' : ''}"><b></b></i>` : my ? `<button data-a="put" data-v="${i}"></button>` : '<i></i>';
    }
    return `<div class="omok${my ? ' my' : ''}" style="--n:${ON}">${h}</div>`;
  }
  // 체스 판: 내 색이 아래. 내 기물 클릭 → 갈 수 있는 칸 표시 → 클릭으로 둠
  // 기물은 글꼴 대신 직접 그린 SVG(글꼴마다 기울거나 모양이 달라지지 않게)
  const BASE = 'M9.5 40.5h26v-3.2c0-1.3-1-2.3-2.3-2.3H11.8c-1.3 0-2.3 1-2.3 2.3z';
  const PIECE = {
    p: '<circle cx="22.5" cy="12.5" r="5.6"/><path d="M17 23h11l-1.2 2.2h-8.6z"/><path d="M14.5 35c0-5.5 2.6-8.8 5.2-10h5.6c2.6 1.2 5.2 4.5 5.2 10z"/>',
    r: '<path d="M11 9.5h4.4v3.3h3.4V9.5h7.4v3.3h3.4V9.5H34V18H11z"/><path d="M13.5 18h18l1.6 17H11.9z"/><path class="d" d="M13.8 21h17.4M13 31.5h19"/>',
    b: '<circle cx="22.5" cy="5.2" r="2.4"/><path d="M22.5 7.8c-4 2.4-7.4 6.3-7.4 10.4 0 3 1.5 5 3.6 6.2h7.6c2.1-1.2 3.6-3.2 3.6-6.2 0-4.1-3.4-8-7.4-10.4z"/><path d="M17 24.4h11l1 2.4H16z"/><path d="M16.5 35c.3-3.6 1.4-6.2 2.6-8.2h6.8c1.2 2 2.3 4.6 2.6 8.2z"/><path class="d" d="M25.4 11.6l-4.6 6"/>',
    n: '<path d="M13.5 35c-.4-6.2 1.9-10 5.4-12.6-2.6.4-5.1 1.6-7 1.4-2.2-.3-3.4-2.4-2-4.6L17.6 10 17 6.4l3.2.8 2 2.6c6.6.3 11.8 6.5 11.8 15.4V35z"/><circle class="e" cx="17.6" cy="14.4" r="1.3"/><path class="d" d="M24.8 12.4c3.6 2.4 5.6 6.6 5.6 12"/>',
    q: '<circle cx="9" cy="12.6" r="2.3"/><circle cx="15.6" cy="9.4" r="2.3"/><circle cx="22.5" cy="7.6" r="2.3"/><circle cx="29.4" cy="9.4" r="2.3"/><circle cx="36" cy="12.6" r="2.3"/><path d="M12.2 30.5 9.4 14.6l5.8 8.6.6-11.6 4.6 10.6 2.1-11.8 2.1 11.8 4.6-10.6.6 11.6 5.8-8.6-2.8 15.9z"/><path d="M12 30h21l.9 5H11.1z"/>',
    k: '<path d="M21 3h3v3.2h3.2v3H24v5h-3v-5h-3.2v-3H21z"/><path d="M22.5 13.6c-2.8 0-4.4 2.8-3.4 6.4l3.4 4.4 3.4-4.4c1-3.6-.6-6.4-3.4-6.4z"/><path d="M12.4 31c-2.2-3.4-4.4-6.6-3.8-10 .7-3.8 5.2-5.6 9.3-3.2 2.1 1.3 3.6 3.6 4.6 6.6 1-3 2.5-5.3 4.6-6.6 4.1-2.4 8.6-.6 9.3 3.2.6 3.4-1.6 6.6-3.8 10z"/><path d="M12.2 30.6h20.6l1.1 4.4H11.1z"/><path class="d" d="M12.4 26.4c6.6-2.2 13.6-2.2 20.2 0"/>',
  };
  const pieceSVG = (t, w) => `<svg class="pc ${w ? 'w' : 'b'}" viewBox="0 0 45 45" aria-hidden="true"><g>${PIECE[t]}<path d="${BASE}"/></g></svg>`;
  function chessBoard(p, over) {
    const s = p.s, mine = s.order.indexOf(me.uid), flip = mine === 1, my = !over && s.cur === me.uid;
    const sel = games.st.ui.sel != null ? +games.st.ui.sel : null;
    const moves = my ? legalChess(chessRules.pos(s)) : [];
    const to = new Set(sel != null ? moves.filter(([f]) => f === sel).map(([, t]) => t) : []);
    const own = (c) => c !== '.' && (s.turn === 0 ? c === c.toUpperCase() : c === c.toLowerCase());
    let h = '';
    for (let k = 0; k < 64; k++) {
      const i = flip ? 63 - k : k, r = i >> 3, c = i & 7, pc = s.b[i];
      const cls = `sq ${(r + c) % 2 ? 'dk' : 'lt'}${s.last && s.last.includes(i) ? ' lm' : ''}${sel === i ? ' sel' : ''}${s.check && pc === (s.turn === 0 ? 'K' : 'k') ? ' ck' : ''}${to.has(i) ? (pc !== '.' ? ' cap' : ' dot') : ''}`;
      const g = pc !== '.' ? pieceSVG(pc.toLowerCase(), pc === pc.toUpperCase()) : '';
      let act = '';
      if (my && to.has(i)) act = `data-a="move" data-f="${sel}" data-t="${i}"`;
      else if (my && own(pc) && moves.some(([f]) => f === i)) act = `data-a="ui" data-k="sel" data-v="${sel === i ? '' : i}"`;
      h += act ? `<button class="${cls}" ${act}>${g}</button>` : `<i class="${cls}">${g}</i>`;
    }
    return `<div class="chess">${h}</div>`;
  }

  // ── 끝말잇기 카드(디자인 3): 차례인 사람의 캠 칸 아래쪽에 남은 시간 원·앞 단어·치는 글자 ──
  const wc = document.createElement('div'); wc.className = 'wc'; wc.hidden = true;
  wc.innerHTML = '<i class="wc-pie"></i><span class="wc-p"></span><b class="wc-w"></b><input class="wc-in" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="12" enterkeyhint="send">';
  const wcIn = wc.querySelector('.wc-in');
  let sentV = '', sentAt = 0;
  wcIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setTimeout(() => { const v = wcIn.value.trim(); if (v) { games.send({ a: 'word', v }); wcIn.value = ''; } }, 0); } });
  wcIn.addEventListener('input', () => renderCard());
  wc.addEventListener('pointerdown', () => setTimeout(() => wcIn.focus(), 0));
  let wcTurn = '';
  function renderCard() {
    const p = games.st.pub, s = p && p.game === 'wordchain' && (p.phase === 'play' || p.phase === 'over') ? p.s : null;
    const now = Date.now();
    let who = null, cls = 'wc', prev = '', word = '', frac = 0;
    if (s) {
      if (s.fail && now - s.fail.at < 2600) { who = s.fail.u; cls += ' fail'; prev = s.fail.why || ''; word = s.fail.w || '✕'; }
      else if (s.ok && now - s.ok.at < 900) { who = s.ok.u; cls += ' ok'; prev = s.ok.p; word = s.ok.w; }
      else if (p.phase === 'play') {
        who = s.cur; prev = s.word;
        const left = Math.max(0, s.until - now); frac = Math.min(1, left / (s.limit || 15000));
        if (s.bad && s.bad.u === who && now - s.bad.at < 900) { cls += ' bad'; prev = s.bad.why; } // 틀림: 빨간 카드만, 계속 친다
        const turnKey = s.n + ':' + s.cur;
        if (who === me.uid) {
          cls += ' mine'; word = wcIn.value;
          if (wcTurn !== turnKey) { wcTurn = turnKey; wcIn.value = ''; word = ''; }
          if (word !== sentV && now - sentAt > 150) { sentV = word; sentAt = now; games.typed(word); }
        } else if (s.bt && isBot(who)) {
          const sg = stages(s.bt.w), k = Math.floor(((now - s.bt.t0) / Math.max(1, s.bt.t1 - s.bt.t0)) * sg.length);
          word = k < 0 ? '' : sg[Math.min(sg.length - 1, k)];
        } else {
          const t = games.typing.get(who); word = t && now - t.at < 4000 && wcTurn === turnKey ? t.v : '';
          if (wcTurn !== turnKey) { wcTurn = turnKey; games.typing.delete(who); }
        }
        if (cls.includes(' bad') && !word) { word = s.bad.w || ''; cls += ' badw'; } // 방금 틀린 단어를 빨갛게
        if (left < 5000) cls += ' low';
      }
    }
    if (!who || !onStage()) { if (!wc.hidden) { wc.hidden = true; wc.remove(); } return; }
    if (wc.parentNode !== wcHost) wcHost.appendChild(wc); // 캠 줄 아래 큰 카드
    wc.hidden = false;
    if (wc.className !== cls) wc.className = cls;
    wc.querySelector('.wc-pie').style.setProperty('--a', `${Math.round(frac * 360)}deg`);
    const pt = cls.includes('fail') ? prev : prev;
    if (wc.querySelector('.wc-p').textContent !== pt) wc.querySelector('.wc-p').textContent = pt;
    const shownW = !cls.includes('badw') && (cls.includes('mine') || (!cls.includes('ok') && !cls.includes('fail') && who)) ? word + '_' : word;
    const ww = shownW || (s ? `${starts(s.word[s.word.length - 1]).join('/')}…` : '');
    if (wc.querySelector('.wc-w').textContent !== ww) wc.querySelector('.wc-w').textContent = ww;
    wc.style.setProperty('--wl', Math.min(1, 5 / Math.max(1, [...ww].length)));
    if (cls.includes('mine') && document.activeElement !== wcIn && !matchMedia('(pointer:coarse)').matches) wcIn.focus();
  }

  // 끝말잇기 소리: 똑딱(단어가 이어질수록 제한 시간이 줄어 박자도 빨라짐), 3초 남으면 빠르게 똑딱똑딱똑딱, 맞으면 딩·틀리면 삐·탈락 삐삐
  const snd = { slot: null, hi: false, ok: null, bad: null, fail: null };
  setInterval(() => {
    const p = games.st.pub, s = p && p.game === 'wordchain' && (p.phase === 'play' || p.phase === 'over') ? p.s : null;
    if (!s || !ui.joined) { snd.slot = null; return; }
    const now = Date.now();
    if (s.ok && s.ok.at !== snd.ok) { if (snd.ok !== null && now - s.ok.at < 1500) sound.ok(); snd.ok = s.ok.at; }
    if (s.bad && s.bad.at !== snd.bad) { if (now - s.bad.at < 1500) sound.bad(); snd.bad = s.bad.at; }
    if (s.fail && s.fail.at !== snd.fail) { if (now - s.fail.at < 1500) sound.out(); snd.fail = s.fail.at; }
    if (p.phase !== 'play') { snd.slot = null; return; }
    const limit = s.limit || 15000, left = s.until - now;
    if (left <= 0 || left > limit) { snd.slot = null; return; } // 넘어가는 중(초록·빨간 카드)
    const hurry = left <= 3000;
    const step = hurry ? 200 : Math.max(450, Math.round((1000 * limit) / 15000));
    const slot = (hurry ? 'h' : 'n') + Math.floor(left / step);
    if (slot === snd.slot) return;
    const first = snd.slot === null; snd.slot = slot;
    if (first) return; // 차례가 막 시작된 순간은 건너뜀
    snd.hi = !snd.hi; sound.tick(snd.hi, hurry);
  }, 40);

  // ── 사진 공유 ──
  async function sharePhoto(file) {
    let url;
    try {
      const img = await createImageBitmap(file);
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      url = c.toDataURL('image/jpeg', 0.82);
    } catch { toast('Could not open that image'); return; }
    const id = Math.random().toString(36).slice(2), CH = 16000, n = Math.ceil(url.length / CH);
    for (let i = 0; i < n; i++) call.broadcast({ t: 'ph', id, i, n, d: url.slice(i * CH, (i + 1) * CH) });
    showPhoto(url, me.uid);
  }
  function showPhoto(url, from) {
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(url)) return;
    const box = $('photo');
    box.querySelector('img').src = url;
    box.querySelector('.ph-from').textContent = from === me.uid ? 'You shared' : `${nameOf(from)} shared`;
    box.querySelector('.ph-dl').href = url;
    box.hidden = false;
  }
  $('photo').addEventListener('click', (e) => { if (e.target.closest('.ph-x') || e.target === $('photo')) $('photo').hidden = true; });
  $('photo').querySelector('.ph-x').innerHTML = icon('close');
  $('photo').querySelector('.ph-dl').innerHTML = icon('down');

  // ── 설정 ──
  function renderSheet() {
    const sh = $('sheet');
    sh.hidden = !ui.sheet;
    if (!ui.sheet) return;
    const others = people().filter((r) => r.id !== me.uid);
    const html = `<div class="sh-h">Settings<button class="sh-x" data-s="close">${icon('close')}</button></div>
      <label class="sh-row"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value="${call.S.master}" data-s="master"></label>
      ${others.map((r) => `<label class="sh-row"><span>${esc(nameOf(r.id))}</span><input type="range" min="0" max="1" step="0.05" value="${call.vols.get(r.id) ?? 1}" data-s="vol" data-u="${esc(r.id)}"></label>`).join('')}
      <div class="sh-row"><span>Noise reduction</span><div class="sh-seg">${['Off', 'Normal', 'Strong'].map((t, i) => `<button class="sh-b${call.S.nr === i ? ' on' : ''}" data-s="nr" data-v="${i}">${t}</button>`).join('')}</div></div>
      <div class="sh-row"><span>Room</span><code>${esc(room.name || rid)}</code><button class="sh-b" data-s="copy">Copy link</button></div>
      <div class="sh-acts"><button class="sh-b" data-s="new">New room</button><button class="sh-b red" data-s="leave">Leave</button></div>`;
    if (sh.dataset.k !== html) { sh.dataset.k = html; sh.innerHTML = html; }
  }
  $('sheet').addEventListener('input', (e) => {
    const s = e.target.dataset.s;
    if (s === 'master') call.setMaster(+e.target.value);
    if (s === 'vol') call.setPeerVolume(e.target.dataset.u, +e.target.value);
  });
  $('sheet').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-s]'); if (!b || b.tagName === 'INPUT') return;
    const s = b.dataset.s;
    if (s === 'close') { ui.sheet = false; renderSheet(); }
    else if (s === 'nr') { await call.setNr(+b.dataset.v); savePref(); renderSheet(); }
    else if (s === 'copy') { try { await navigator.clipboard.writeText(link); toast('Invite link copied'); } catch { prompt('Invite link', link); } }
    else if (s === 'new') { if (ui.joined) { await summary(true); await call.leave(); } location.href = roomURL(roomId()); }
    else if (s === 'leave') goLobby();
  });

  window.__chill = { call, games, rid, me, sound, get room() { return room; }, summary }; // 테스트용
  render();
}
