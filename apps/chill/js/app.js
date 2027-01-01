// EP Chill 화면. 주소에 ?r= 이 없으면 첫 화면(home.js: 로고 옆 Online | Offline 스위치, 처음은 Online = 로비 = 친구 목록 | 친구가 연 방), 있으면 그 방: 캠·마이크로 이야기하고 아래 게임 탭에서 같이 게임을 한다.
// 디자인: 위 줄(C 로고·초대 링크·설정 | 마이크·캠·사진), 가운데 캠 칸 격자(프사·이름·방장 왕관·음소거), 아래 통화/게임 탭.
// 통화는 call.js(P2P), 게임은 games.js(호스트가 규칙을 돌림), 사진은 DataChannel 로 조각내 보낸다(서버에 안 남음).
import { initFx } from './fxui.js';
import { setForce } from './beauty.js';
import { bubble, placeBubbles } from './bubble.js';
import { $, askBox, esc, icon, initial, roomId, validRoom } from './util.js';
import { L, LANG, setBusy } from './i18n.js';
import { createFab } from '../wae/wae-shell.js';
import { createCall } from './call.js';
import { createGames, GAMES, ORDER, LABEL, MP_ORDER, MP_RULES, mpLabel, isBot, countOf } from './games.js';
import { picker } from './pick.js';
import { home, isMp, MP } from './home.js';
import { createFriends, drawLobby, lobbyPages, openWho } from './friends.js';
import { qrcode } from '../vendor/qrcode/qrcode.js';
import { initDance, askMotion, mount as danceMount } from './danceui.js';
import { starts, stages } from './games/wordchain.js';
import { sound } from './sound.js';
import { plus, PAID, LIMIT, initPlus, onPlus, asFree, myLook, setLook, cleanLook, BORDERS, SOUNDS, COLORS, BGS, bgCss, paintTheme, myRoomId, isMine0, countPlay } from './plus.js';
import { setPlus as fxPlus } from './beauty.js';
import { initBooth } from './booth.js';
import { initPacks } from './packs.js';
import { fly, toss, slide, pulse, shake as wobble, drop, coin } from './fly.js';
import { backSVG, HEX } from './games/cardart.js';
import { initCopy, mount as copyMount } from './copydance.js';
import { onClipData } from './clips.js';
import { initDub, mount as dubMount } from './dubui.js';
import { initDraw, onDrawData, mount as drawMount } from './drawui.js';
import { initAct, mount as actMount } from './actui.js';
import { initOx, mount as oxMount0 } from './oxui.js';
import { initFace, onFaceData, mount as faceMount0 } from './faceui.js';
import { initParty, mount as partyMount } from './partyui.js';
import { initCam, onCamData, mount as camMount, CAM_KEYS, OWN_TILES } from './camui.js';
import { initIron, onIronData, mount as ironMount } from './ironui.js';
import { initLand, onLandData, mount as landMount } from './landui.js';
import { initSnake, onSnakeData, mount as snakeMount } from './snakeui.js';
import { onJump } from './jumpui.js';
import { initRace, onRaceData, mount as raceMount } from './raceui.js';
import { initRope, onRopeData, mount as ropeMount } from './ropeui.js';
import { initTele, onTeleData, mount as teleMount } from './teleui.js';
import { showWin, closeWin } from './wincam.js';
import { initPlan } from './plan.js';
import { initYt } from './yt.js';
import { initChat } from './chat.js';
import { createPush } from './push.js';
import { initFloat } from './float.js';
import { dropLast, keepLast, lastRoom } from './again.js';
import { photoParts, shareTime } from './photoparts.js';
import { N as ON } from './games/omok.js';
import chessRules, { legal as legalChess } from './games/chess.js';

const NAME_KEY = 'chill.name', PREF_KEY = 'chill.pref';
const OK_KEY = (rid) => `chill.ok.${rid}`; // 이 탭에서 비밀번호를 맞힌 방
const WAIT = () => L('여러 번 틀렸어요. 1분 뒤에 다시 해 주세요', 'Too many tries. Try again in a minute');
const KICK_KEY = 'chill.kicked'; // 방장이 내보내서 로비로 온 것(로비에서 한 번 알림)
const RING = 'chill.ring'; // 로비에서 '통화하기'를 누른 친구: 방에 들어가면 바로 부른다
const lobbyURL = (rid) => `${location.pathname}${isMp(rid) ? '#offline' : ''}`;
const roomURL = (rid) => `${location.pathname}?r=${rid}`;

export function start(store) {
  initPlus(store);
  const rid = new URLSearchParams(location.search).get('r');
  if (store.offline) { if (rid) { location.replace(lobbyURL('')); return; } home(store, (on) => { $('lobby').hidden = !on; if (on) offlineCard($('lobby')); }); return; }
  if (validRoom(rid)) { room(store, rid); return; }
  if (sessionStorage.getItem(KICK_KEY)) { sessionStorage.removeItem(KICK_KEY); const t = $('toast'); t.textContent = L('방장이 방에서 내보냈어요', 'The host removed you from the room'); t.hidden = false; setTimeout(() => { t.hidden = true; }, 3500); }
  let LB = null; // 로비는 처음 열 때 한 번만 만든다
  home(store, (on) => { if (on) LB ||= lobby(store); $('lobby').hidden = $('ltabs').hidden = !on; if (LB) { LB.fab.hidden = !on; if (on) LB.pages.fit(); } });
}

// 인터넷이 없을 때의 Online 쪽. 다시 이어지면 새로 불러온다
function offlineCard(box) {
  box.innerHTML = `<div class="lb-off"><h2>${L('인터넷에 연결할 수 없어요', "You're offline")}</h2><p>${L('폰 하나로 하는 게임은 지금도 할 수 있어요.', 'You can still play the one-phone games.')}</p><button class="en-go" data-o="play">${L('오프라인 게임 하기', 'Play offline')}</button><button class="en-go gray" data-o="again">${L('다시 연결', 'Try again')}</button></div>`;
  box.onclick = (e) => { const b = e.target.closest('[data-o]'); if (!b) return; if (b.dataset.o === 'play') location.hash = 'offline'; else location.reload(); };
}
addEventListener('online', () => { if (document.querySelector('#lobby:not([hidden]) .lb-off')) location.reload(); });

// ── 로비: 친구 목록 | 친구가 연 방, 아래 툴바로 넘김(friends.js). 잠긴 방은 4자리 비밀번호 ──
function lobby(store) {
  const box = $('lobby'), fr = createFriends(store), push = createPush(store), say = (t) => { const x = $('toast'); x.textContent = t; x.hidden = false; setTimeout(() => { x.hidden = true; }, 3000); };
  const pages = lobbyPages(box, $('ltabs')), draw = () => drawLobby(box, fr, (k) => LABEL[k], push);
  fr.on(draw); push.on(draw); push.onCall(fr.ring); document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  const callTo = (u) => { try { sessionStorage.setItem(RING, u); } catch {} location.href = roomURL(roomId()); }; window.__fr = fr; // 테스트용
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return; const u = b.dataset.u;
    if (b.dataset.f === 'new') { location.href = roomURL(roomId()); return; }
    if (b.dataset.f === 'again') { const r = lastRoom(); if (r) location.href = roomURL(r.id); else draw(); return; }
    if (b.dataset.f === 'noagain') { dropLast(); draw(); return; }
    if (b.dataset.f === 'nobell') { push.hide(); return; }
    if (b.dataset.f === 'bell') { if (push.state() === 'on') push.turnOff().then(() => say(L('이 기기의 알림을 껐어요', 'Notifications are off on this device'))); else push.turnOn().then((ok) => ok && say(L('이제 친구가 부르면 알려 줄게요', "You'll be notified when friends call"))); return; }
    if (b.dataset.f === 'who') { openWho({ store, fr, uid: u, toast: say, ref: 'friends', ring: callTo }); return; }
    b.disabled = true; (b.dataset.f === 'ok' ? fr.accept(u) : fr.remove(u)).catch((err) => { console.warn('chill: friend', err?.code || err); b.disabled = false; say(L('지금은 할 수 없어요. 잠시 뒤에 다시 해 주세요', "That's not available right now. Try again in a moment")); });
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('.room'); if (!b) return;
    const rid = b.dataset.r;
    if (b.dataset.l !== '1') { location.href = roomURL(rid); return; }
    pinBox({ title: b.dataset.n, acts: [{ label: L('들어가기', 'Enter'), go: async (v) => {
      if (!(await store.tryPin(rid, v))) { if (store.pinWait) say(WAIT()); return false; }
      try { sessionStorage.setItem(OK_KEY(rid), '1'); } catch {}
      location.href = roomURL(rid); return true;
    } }] });
  });
  draw();
  return { pages, fab: createFab(() => { location.href = roomURL(roomId()); }, { label: L('새 방', 'New room'), id: 'newRoom' }) };
}

// 4자리 비밀번호 창. acts: [{ label, cls, go(v) → true(닫기)·false(틀림, 흔들기), any: 비밀번호 없이도 }]
function pinBox({ title, value = '', acts }) {
  const box = $('pin');
  box.innerHTML = `<form class="en-card pin-card">${icon('lock', 'pin-ic')}<h2>${esc(title)}</h2>
    <input name="pin" class="pin-in" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="0000" value="${esc(value)}">
    <div class="pin-acts">${acts.map((a, i) => `<button class="en-go ${a.cls || ''}" data-i="${i}" ${i ? 'type="button"' : ''}>${esc(a.label)}</button>`).join('')}</div>
    <button type="button" class="pin-x">${L('취소', 'Cancel')}</button></form>`;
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
  const mp = isMp(rid), code = rid.slice(MP.length).toUpperCase(); // Multi-Phone 방: 통화 없이 게임만
  document.body.classList.toggle('mp', mp);
  const lab = (k) => (mp ? mpLabel(k) : LABEL[k]);
  const link = `${location.origin}${roomURL(rid)}`;
  let room = { owner: null };
  let roomSeen = 0; // room.ts 가 바뀐 때(내 시계)
  const onRoom = (d) => { if (!d) return; if (d.ts !== room.ts) roomSeen = Date.now(); room = d; applyKick(); paintRoom(); theme(); render(); };
  // 방장이 내보낸 사람(room.kick: uid → 다시 들어올 수 있는 시각): 남들은 목록·연결에서 빼고, 나면 로비로
  let kicked = false;
  function applyKick() {
    const now = Date.now(), k = room.kick || {};
    // 내가 차단한 사람도 나에게는 없는 사람(연결을 끊고 신호를 무시)
    call.setBlocked([...new Set([...Object.keys(k).filter((u) => k[u] > now), ...store.safety.ids])].filter((u) => u !== me.uid));
    if ((k[me.uid] || 0) > now) kickedOut();
  }
  store.safety.on(() => { applyKick(); render(); }); // 차단 목록이 바뀌면 바로
  function kickedOut() {
    if (kicked) return; kicked = true;
    dropLast(); try { sessionStorage.setItem(KICK_KEY, '1'); } catch {}
    const go = () => exit();
    if (!ui.joined) { go(); return; }
    setTimeout(go, 1500); call.leave().then(go, go);
  }
  const ensured = (isMine0(rid) ? myRoomId(me.uid) : Promise.resolve(null)).then((id) => store.ensureRoom(rid, id === rid)).then((r) => { if (r && !room.created) onRoom(r); store.watchRoom(rid, onRoom); }).catch(() => store.watchRoom(rid, onRoom));

  const anim = { k: null, ring: null }; // 마지막으로 본 게임 동작(카드 날아가기 애니메이션)
  const actKey = (p) => (p && p.s && p.s.act ? `${p.game}:${p.s.act.k}` : '');
  const ui = { tab: mp ? 'games' : 'call', joined: false, speaking: new Set(), share: null, sheet: false };
  const pref = (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch { return {}; } })();
  const call = createCall({
    store, rid, nr: [0, 1, 2].includes(pref.nr) ? pref.nr : 1,
    onError: () => toast(L('방 서버에 연결하지 못했어요', "Couldn't reach the room server")),
    onChange: () => render(),
    onSpeaking: (s) => { ui.speaking = s; paintSpeaking(); },
    onData: (uid, m) => onData(uid, m),
  });
  store.callMembers(rid, (rows) => call.setMembers(rows));
  const rowOf = (u) => call.members.find((r) => r.id === u);
  const nameOf = (u) => (u === me.uid ? me.name : rowOf(u)?.name || games?.st.pub?.names?.[u] || L('누군가', 'Someone'));
  const photoOf = (u) => (u === me.uid ? me.photo : rowOf(u)?.photo) || '';
  const games = createGames({ call, me, nameOf, onChange: (why) => onGames(why) });
  initCopy({ call, games, me, nameOf, toast: (t) => toast(t) });
  initDraw({ call, games, me, nameOf });
  initAct({ mp, call, games, me, nameOf, streamOf, toast: (t) => toast(t) });
  initOx({ call, games, me, nameOf, photoOf, streamOf });
  initFace({ call, games, me, nameOf, photoOf, toast: (t) => toast(t) });
  initCam({ call, games, me, nameOf, photoOf, streamOf, toast: (t) => toast(t) });
  initIron({ call, games, me, nameOf, photoOf, streamOf });
  initLand({ call, games, me, nameOf, photoOf, streamOf }); initTele({ call, games, me });
  initSnake({ call, games, me, nameOf, photoOf, streamOf }); initRace({ call, games, me, nameOf, photoOf, streamOf }); initRope({ call, games, me, nameOf, photoOf, streamOf });
  initDub({ call, games, me, nameOf, photoOf, streamOf, toast: (t) => toast(t), mp });
  initDance({ mp, games, me, nameOf }); initParty({ games, me });
  const actMount2 = (root, p) => { danceMount(root, p); actMount(root, p); oxMount0(root, p); faceMount0(root, p); camMount(root, p); partyMount(root, p); ironMount(root, p); dubMount(root, p); landMount(root, p); teleMount(root, p); raceMount(root, p); ropeMount(root, p); snakeMount(root, p); };

  // ── Plus: 내 화질·필터·테두리·입장 소리, 방 색·배경 ──
  // 친구: 통화 칸의 사람을 누르면 카드(게임 중에는 칸 위 이름만), 통화 중이면 내 방이 친구에게 보임
  // ── 촬영용 가리기(관리자가 필터 창에서 켬): 방 사람 모두 선글라스 + 수염. mk {on} 켬/끔, mkd {on} '나는 가렸어요'.
  // 가렸다는 답이 아직 없는 사람(막 들어온 사람·옛 화면)의 캠은 보여 주지 않는다: 맨얼굴이 한순간도 녹화에 안 들어가게
  let hidden = null; const masked = new Set(), HK = `chill.hide.${rid}`; // hidden = { by, gone: 켠 사람이 안 보인 때 }
  const tellMasked = (u) => { const m = { t: 'mkd', on: !!hidden }; if (u) call.send(u, m); else call.broadcast(m); };
  function hideFaces(by) {
    const was = !!hidden; hidden = by ? { by, gone: 0 } : null; if (was === !!by) return;
    setForce(!!by); masked.clear(); setTimeout(() => tellMasked(), by ? 700 : 0); // 바뀌기 전 장이 다 지나간 뒤에
    if (by !== me.uid) toast(by ? L(`${nameOf(by)} 님이 촬영 중이에요. 모두 선글라스와 수염을 써요`, `${nameOf(by)} is recording. Everyone gets sunglasses and a beard`) : L('이제 얼굴이 보여요', 'Faces are visible again')); render();
  }
  function onHide(uid, m) {
    if (m.t === 'mkd') { m.on ? masked.add(uid) : masked.delete(uid); render(); return; }
    if (m.on) { if (!hidden) hideFaces(uid); else tellMasked(uid); } else if (hidden && hidden.by === uid) hideFaces(null);
  }
  setInterval(() => { if (!hidden || hidden.by === me.uid) return; if (people().some((r) => r.id === hidden.by)) hidden.gone = 0; else if (!hidden.gone) hidden.gone = Date.now(); else if (Date.now() - hidden.gone > 180000) hideFaces(null); }, 5000); // 촬영하던 사람이 3분 넘게 없으면 풀림
  const fr = mp ? null : createFriends(store), push = mp ? null : createPush(store); window.__fr = fr; push?.onCall(fr.ring);
  const who = (u) => { if (fr && u && u !== me.uid && !isBot(u)) openWho({ store, fr, uid: u, name: nameOf(u), photo: photoOf(u), toast: (t) => toast(t), ref: `room ${rid}`, here: rid, sample: () => chat.linesOf(u) }); };
  fr?.on(() => { if (ui.mem) renderMem(); });
  function tellFriends() { if (!fr) return; const p = games.st.pub, n = people().length; fr.setRoom(rid, ui.joined ? { id: rid, name: String(room.name || '').slice(0, 30), n, since: myAt, g: p?.phase === 'play' ? String(p.game || '') : '', lock: !!room.locked } : null); }
  let myAt = 0;
  const chat = initChat({ call, me, btn: $('bChat'), box: $('chat'), nameOf, photoOf, blocked: (u) => store.safety.has(u), onWho: who, bubble: (u, v) => bubble(tiles.get(u)?.el, u, v), settled: () => slid, joined: () => ui.joined && !mp, onOpen: () => { ui.sheet = ui.mem = false; renderSheet(); renderMem(); } });
  const looks = new Map(); // uid → { bd, snd, plus }: 'me' 로 받은 꾸미기
  const lookOf = (u) => (u === me.uid ? myLook() : looks.get(u)) || {};
  const tellLook = (u) => { const m = { t: 'me', ...myLook() }; if (u) call.send(u, m); else call.broadcast(m); };
  const packs = initPacks({ store, box: $('plusbox'), toast: (t) => toast(t), onChange: () => { shown = ''; render(); } });
  const booth = initBooth({ call, me, box: $('booth'), camsOf: () => (ui.joined ? people().map((r) => r.id).filter((u) => streamOf(u)) : []), videoOf: (u) => tiles.get(u)?.video, toast: (t) => toast(t) });
  // 배경 사진은 따로(look/bg): v 가 바뀔 때만 받아 온다
  const bgImg = { v: 0, img: '' };
  function theme() {
    const t = room.theme;
    if (t && t.bg === 'img' && bgImg.v !== t.v && ui.joined) { bgImg.v = t.v; store.getBg(rid).then((img) => { bgImg.img = img; paintTheme(room.theme, img); }).catch((e) => { console.warn('chill: bg', e?.code || e); bgImg.v = 0; }); }
    paintTheme(t, bgImg.img);
  }
  const canEdit = () => room.owner === me.uid && (!room.fixed || room.fixed === me.uid); // 고정 방의 이름·꾸미기는 그 방 주인만

  // 유튜브 같이 보기: 공유 자리(ui.share 의 kind 'yt')를 쓰고, 튼 사람이 나가도 계속된다
  const yt = initYt({ call, me, box: $('ytbox'), nameOf, toast: (t) => toast(t), onBegin: (s) => setShare({ ...s, kind: 'yt' }), onStop: () => endShare(true), onChange: () => { plan.paint(); }, openBig: () => showShare(), onZoom: () => setZoom(!ui.zoom), openList: () => { ui.big = false; plan.U.tool = 'yt'; setTab('plan'); } });
  // 플랜 탭: 같이 정하는 도구 + 사진·화면 공유
  const plan = initPlan({ store, rid, me, call, box: $('pview'), people: () => (ui.joined ? people().map((r) => r.id) : [me.uid]), nameOf, toast: (t) => toast(t), onChange: () => { if (ui.joined) render(); }, yt,
    share: { booth: () => booth.start(), big: () => showShare(), zoom: () => setZoom(!ui.zoom), now: () => ui.share, photo: () => $('file').click(), screen: () => (screenOn() ? endShare(true) : shareScreen()), on: () => screenOn(), canScreen: () => call.canScreen } }); // 휴대폰 브라우저는 화면 공유가 없음
  const showShare = () => { ui.big = true; setTab('plan'); };
  const screenOn = () => !!(ui.share && ui.share.by === me.uid && ui.share.kind === 'screen');

  // ── 데이터(P2P) ──
  const photoPart = photoParts();
  function onData(uid, m) {
    if (!m || !m.t) return;
    if (m.t === 'kick') { if (uid === room.owner) kickedOut(); return; } // 방장이 보낸 것만
    if (m.t === 'ph') {
      const P = photoPart(uid, m); if (P) gotShare({ ...P, by: uid, kind: 'photo' });
      return;
    }
    if (m.t === 'mk' || m.t === 'mkd') { if (!mp) onHide(uid, m); return; }
    if (m.t === 'open' && hidden) { if (hidden.by === me.uid) call.send(uid, { t: 'mk', on: true }); setTimeout(() => { if (hidden) tellMasked(uid); }, 700); }
    if (m.t === 'ct') { if (!mp) chat.onData(uid, m); return; }
    if (m.t === 'cdh' || m.t === 'bin') { onClipData(uid, m); return; }
    if (m.t === 'irp') { onIronData(uid, m); return; }
    if (m.t === 'ldp') { onLandData(uid, m); return; }
    if (m.t === 'snp') { onSnakeData(uid, m); return; }
    if (m.t === 'jrj') { onJump(uid, m); return; }
    if (m.t === 'rcp') { onRaceData(uid, m); return; }
    if (m.t === 'rpp') { onRopeData(uid, m); return; }
    if (m.t === 'tdw') { onTeleData(uid, m); return; }
    if (m.t === 'cmk') { onDrawData(uid, m); return; }
    if (m.t === 'cgs' || m.t === 'cgm' || m.t === 'cgp') { onCamData(uid, m); return; }
    if (m.t === 'fxs') { onFaceData(uid, m); render(); return; }
    if (m.t === 'me') { looks.set(uid, cleanLook(m)); hello(uid); render(); return; }
    if (m.t === 'pb' || m.t === 'pbi') { booth.onData(uid, m); return; }
    if (m.t === 'scr') { gotShare({ id: String(m.id), by: uid, kind: 'screen', at: shareTime(m.at) }); return; }
    if (m.t === 'unshare') { if (ui.share && ui.share.id === m.id) endShare(false); return; }
    if (m.t === 'mpg') { if (mp && MP_ORDER.includes(m.g) && (m.at || 0) >= ui.gAt) { ui.g = m.g; ui.gAt = m.at || 0; ui.mpList = false; render(); } return; }
    if (m.t === 'open' && ui.g) call.send(uid, { t: 'mpg', g: ui.g, at: ui.gAt });
    if (m.t === 'open' && plus.on) tellLook(uid);
    if (m.t === 'plo' || m.t === 'plf' || m.t === 'plt' || m.t === 'mdo' || m.t === 'bdl' || m.t === 'bdo' || m.t === 'bdq') { if (!mp) plan.onData(uid, m); return; }
    if (m.t === 'yt' || m.t === 'ytq' || m.t === 'ytd') { if (!mp) yt.onData(uid, m); return; }
    if (m.t === 'open') { resendShare(uid); onDrawData(uid, m); onTeleData(uid, m); if (!mp) { plan.onData(uid, m); yt.onData(uid, m); } }
    games.onMessage(uid, m);
  }

  // ── 위 버튼 ──
  const top = $('top');
  top.querySelector('#bShare').innerHTML = icon('share');
  top.querySelector('.logo').onclick = () => goLobby();
  $('bBack').hidden = !mp; $('bBack').innerHTML = icon('back'); $('bBack').onclick = () => goLobby();
  $('bLock').onclick = lockMenu;
  const rname = $('rname');
  rname.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); rname.blur(); } if (e.key === 'Escape') { rname.value = room.name || ''; rname.blur(); } });
  rname.addEventListener('change', async () => {
    const v = rname.value.trim().slice(0, 30);
    if (!canEdit() || v === (room.name || '')) return;
    try { await store.updateRoom(rid, { name: v }); room = { ...room, name: v }; paintRoom(); } catch (e) { console.warn('chill: name', e); toast(L('방 이름을 저장하지 못했어요', "Couldn't save the room name")); rname.value = room.name || ''; }
  });
  // 방 이름·잠금 표시(방장만 고침)
  function paintRoom() {
    const own = canEdit();
    rname.readOnly = !own; rname.classList.toggle('own', own);
    rname.placeholder = own ? L('방 이름', 'Room name') : '';
    if (document.activeElement !== rname) rname.value = room.name || '';
    $('bLock').innerHTML = icon(room.locked ? 'lock' : 'unlock');
    $('bLock').classList.toggle('lk', !!room.locked);
    $('bLock').title = room.locked ? L('잠김', 'Locked') : L('방 잠그기', 'Lock room');
    enter.querySelector('.en-room').textContent = mp ? code : room.name || rid;
    if (!ui.joined && !needPin()) pinIn.hidden = true;
  }
  async function lockMenu() {
    if (room.owner !== me.uid) { toast(room.locked ? L('방장이 잠갔어요', 'Locked by the host') : L('방장만 잠글 수 있어요', 'Only the host can lock')); return; }
    const set = async (v) => { await store.setPin(rid, v); room = { ...room, locked: !!v }; paintRoom(); toast(v ? L('방을 잠갔어요', 'Room locked') : L('잠금을 풀었어요', 'Room unlocked')); return true; };
    if (!room.locked) pinBox({ title: L('방 잠그기', 'Lock room'), acts: [{ label: L('잠그기', 'Lock'), go: set }] });
    else pinBox({ title: L('잠김', 'Locked'), value: await store.getPin(rid).catch(() => ''), acts: [{ label: L('바꾸기', 'Change'), go: set }, { label: L('풀기', 'Unlock'), cls: 'ghost', any: true, go: () => set(null) }] });
  }
  async function goLobby() { if (ui.joined) { if (!mp && !kicked) keepLast(rid, room.name); await summary(true); await call.leave(); } exit(); }

  // ── 휴대폰 뒤로 가기: 방에 들어와 있으면 바로 나가지 않고 묻는다 ──
  // 들어올 때 주소는 같고 표시만 다른 칸(guard)을 하나 쌓아 두고, 뒤로 가면 그 칸이 빠지면서 창이 뜬다.
  // 크롬은 누르지 않았는데 쌓은 칸을 건너뛰므로 다시 쌓는 것은 화면을 누를 때만(pointerdown·창의 버튼).
  let armed = false, leaving = false, asking = false;
  const arm = () => { if (!armed && !leaving && !asking && ui.joined) { history.pushState({ guard: 1 }, ''); armed = true; } };
  addEventListener('popstate', async () => {
    if (!armed || leaving) return;
    armed = false; if (ui.zoom) { setZoom(false); return; } asking = true; // 크게 보는 중이면 먼저 원래대로
    const yes = await askBox({ title: L('로비로 가시겠습니까?', 'Go to the lobby?'), text: mp ? L('게임에서 나가게 돼요.', 'You will leave the game.') : L('통화가 끊겨요.', 'You will leave the call.'), yes: mp ? L('예, 나가겠습니다', 'Yes, leave') : L('예, 끊겠습니다', 'Yes, hang up'), no: L('아니요', 'No') });
    asking = false;
    if (yes) hang.onclick(); else arm();
  });
  addEventListener('pointerdown', () => arm(), { capture: true });
  // 로비로: 쌓아 둔 칸을 빼고 방 주소를 로비로 바꿔서, 로비에서 뒤로 가도 끊은 방이 다시 나오지 않게
  function exit() {
    if (leaving) return; leaving = true; setBusy(false);
    const go = () => location.replace(lobbyURL(rid));
    if (!armed) { go(); return; }
    addEventListener('popstate', go, { once: true }); setTimeout(go, 400); history.back();
  }
  top.querySelector('#bSet').innerHTML = icon('gear');
  top.querySelector('#bFx').innerHTML = icon('spark');
  initFx({ call, btn: $('bFx'), box: $('fxbox'), friends: () => people().filter((r) => r.id !== me.uid).map((r) => ({ uid: r.id, name: nameOf(r.id), stream: streamOf(r.id) })).filter((f) => f.stream), hide: { mine: () => plus.admin && !mp, by: () => nameOf(hidden?.by), set: (on) => { try { on ? sessionStorage.setItem(HK, '1') : sessionStorage.removeItem(HK); } catch {} hideFaces(on ? me.uid : null); call.broadcast({ t: 'mk', on: !!on }); } } });
  onPlus(() => { try { if (plus.admin && !mp && !hidden && sessionStorage.getItem(HK)) { hideFaces(me.uid); call.broadcast({ t: 'mk', on: true }); } } catch {} }); // 촬영하던 사람이 새로고침해도 이어짐
  // 전체화면(사진 버튼 옆). API 가 없으면(아이폰 사파리) 숨김
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fsOk = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  const paintFull = () => { $('bFull').innerHTML = icon(fsEl() ? 'fullExit' : 'full'); $('bFull').title = fsEl() ? L('전체화면 끄기', 'Exit full screen') : L('전체화면', 'Full screen'); };
  $('bFull').hidden = !fsOk; paintFull();
  $('bFull').onclick = async () => {
    const d = document, el = d.documentElement;
    try { if (fsEl()) await (d.exitFullscreen || d.webkitExitFullscreen).call(d); else await (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch (e) { console.warn('chill: fullscreen', e); }
  };
  // 크게 보기(같이 보는 영상·사진·화면, 게임, 메모장·그림판 오른쪽의 확대 버튼): 위·아래 메뉴를 숨기고 캠은 맨 위에 아주 작게(body.zoom, place 의 ZH).
  // 이 기기만. 전체화면 API 가 있으면 브라우저 전체화면도 같이 켜고, 아이폰처럼 없으면 화면 안에서만. 끄기 = 같은 버튼·Esc·휴대폰 뒤로
  const canZoom = () => !!ui.joined && (onStage() || sharing() || (ui.tab === 'plan' && /^(memo|board)$/.test(plan.U.tool || '')));
  const zoomed = () => !!ui.zoom && canZoom();
  let zfs = false; // 크게 보기가 켠 전체화면
  function setZoom(on) {
    if (!!ui.zoom === !!on) return; ui.zoom = !!on; render();
    const d = document, el = d.documentElement;
    if (on && fsOk && !fsEl()) { zfs = true; Promise.resolve((el.requestFullscreen || el.webkitRequestFullscreen).call(el)).catch(() => { zfs = false; }); }
    else if (!on && zfs) { zfs = false; if (fsEl()) Promise.resolve((d.exitFullscreen || d.webkitExitFullscreen).call(d)).catch(() => {}); }
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.zoom) setZoom(false); });
  for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (zfs && !fsEl()) { zfs = false; ui.zoom = false; } paintFull(); render(); });
  const tabs = $('tabs');
  tabs.querySelector('[data-tab=call]').innerHTML = icon('phone');
  tabs.querySelector('[data-tab=games]').innerHTML = icon('pad');
  tabs.querySelector('[data-tab=plan]').innerHTML = icon('tools');
  // 끊기(빨간 수화기): 다른 버튼과 떨어뜨려 둔다(휴대폰은 방 이름 줄 왼쪽 끝에 혼자). 바로 끊기고, 실수였으면 로비의 '다시 들어가기'(js/again.js)
  const hang = $('bHang'); hang.innerHTML = icon('hang'); hang.onclick = () => { hang.disabled = true; setTimeout(exit, 1500); goLobby().catch(exit); }; // 서버가 느려도 1.5초 안에 나감
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('bMic').onclick = async () => { if (!(await call.toggleMic())) devHelp('mic'); savePref(); };
  $('bCam').onclick = async () => { if (!(await call.toggleCam())) devHelp('cam'); savePref(); };
  // 앞·뒤 카메라: 휴대폰에서 캠을 켰을 때 내 칸 오른쪽 아래. 카메라가 둘 이상일 때만
  const bFlip = Object.assign(document.createElement('button'), { className: 't-flip', type: 'button', title: L('카메라 바꾸기', 'Switch camera'), innerHTML: icon('flip') });
  bFlip.setAttribute('aria-label', bFlip.title);
  bFlip.onclick = async (e) => { e.stopPropagation(); bFlip.disabled = true; const ok = await call.flipCam(); bFlip.disabled = false; if (!ok) toast(L('카메라를 바꾸지 못했어요', "Couldn't switch camera")); };
  let cams = 0;
  const countCams = () => navigator.mediaDevices?.enumerateDevices?.().then((l) => { const n = l.filter((d) => d.kind === 'videoinput').length; if (n !== cams) { cams = n; render(); } }).catch(() => {});
  const canFlip = () => cams > 1 && call.S.cam && matchMedia('(pointer:coarse)').matches;
  // 마이크·카메라를 못 열었을 때: 까닭에 맞게 무엇을 하면 되는지
  function devHelp(k) {
    const mic = k === 'mic', err = mic ? call.S.micErr : call.S.camErr, N = mic ? L('마이크', 'microphone') : L('카메라', 'camera'), Cap = mic ? L('마이크', 'Microphone') : L('카메라', 'Camera');
    const app = matchMedia('(display-mode:standalone)').matches, ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    let title = L(`${N} 권한이 꺼져 있어요`, `${Cap} access is off`), text;
    if (/NotFound|Overconstrained/.test(err)) { title = L(`${N}를 찾지 못했어요`, `No ${N} found`); text = L('연결되어 있는지 확인해 주세요.', 'Check that it is connected.'); }
    else if (/NotReadable|Abort/.test(err)) { title = L(`${N}를 다른 앱이 쓰고 있어요`, `Another app is using the ${N}`); text = L('그 앱을 닫고 다시 눌러 주세요.', 'Close that app, then tap the button again.'); }
    else if (ios) text = L(`설정 앱에서 쓰고 있는 브라우저의 ${N}를 허용하고 다시 눌러 주세요.`, `Allow the ${N} for your browser in the Settings app, then tap the button again.`);
    else if (app) text = L(`Chrome 앱 > 설정 > 사이트 설정 > ${N}에서 ${location.hostname}을 허용하고 다시 눌러 주세요.`, `In Chrome, go to Settings > Site settings > ${Cap} and allow ${location.hostname}, then tap the button again.`);
    else text = L(`주소창 왼쪽 아이콘을 눌러 ${N}를 허용하고 다시 눌러 주세요.`, `Tap the icon left of the address, allow the ${N}, then tap the button again.`);
    askBox({ title, text, no: L('확인', 'OK') });
  }
  $('bShare').onclick = () => callBox();
  $('bSet').onclick = () => { ui.sheet = !ui.sheet; if (ui.sheet) { chat.close(); ui.mem = false; renderMem(); } renderSheet(); };
  $('bMem').innerHTML = icon('menu');
  $('bMem').onclick = () => { ui.mem = !ui.mem; ui.kickAsk = null; if (ui.mem) { chat.close(); ui.sheet = false; renderSheet(); } renderMem(); };
  $('file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) sharePhoto(f); };
  const savePref = () => { if (!mp) try { localStorage.setItem(PREF_KEY, JSON.stringify({ mic: call.S.mic, cam: call.S.cam, nr: call.S.nr })); } catch {} };

  // 친구 부르기: 친구가 있으면 목록에서 바로(알림이 감), 없으면 링크 공유
  const rung = new Map(); // uid → 'wait' | 결과
  async function ringTo(u) {
    if (!push || rung.get(u) === 'wait') return; rung.set(u, 'wait'); drawCall();
    const r = await push.call(rid, u), nm = fr.nameOf(u); rung.set(u, r); drawCall();
    toast(r === 'ok' ? L(`${nm}님에게 알림을 보냈어요`, `Notified ${nm}`) : r === 'off' ? L(`${nm}님은 알림을 안 켜 뒀어요. 링크를 보내 주세요`, `${nm} hasn't turned on notifications. Send the link instead`) : r === 'soon' ? L('방금 불렀어요. 잠시 뒤에 다시 해 주세요', 'You just called. Try again in a moment') : L('부르지 못했어요. 링크를 보내 주세요', "Couldn't call. Send the link instead"));
  }
  const canCall = () => (fr ? fr.list().filter((u) => !rowOf(u) && !store.safety.has(u)) : []);
  function callBox() { if (!ui.joined || !canCall().length) { invite(); return; } rung.clear(); $('callbox').hidden = false; drawCall(); }
  function drawCall() {
    const b = $('callbox'); if (b.hidden) return;
    b.innerHTML = `<div class="en-card cb-card"><button class="who-x" data-c="x" aria-label="${L('닫기', 'Close')}">${icon('close')}</button><h2>${L('친구 부르기', 'Invite friends')}</h2><div class="cb-l">${canCall().map((u) => { const s = rung.get(u); return `<div class="fr${fr.online(u) ? ' on' : ''}">${fr.face(u)}<span class="fr-n"><b>${esc(fr.nameOf(u))}</b><i>${fr.online(u) ? L('접속 중', 'Online') : L('접속 안 함', 'Offline')}</i></span><button class="sh-b yes" data-c="${esc(u)}" ${s === 'wait' || s === 'ok' ? 'disabled' : ''}>${s === 'ok' ? L('불렀어요', 'Called') : L('부르기', 'Call')}</button></div>`; }).join('')}</div><button class="en-go" data-c="link">${L('초대 링크 보내기', 'Send invite link')}</button></div>`;
  }
  $('callbox').onclick = (e) => { const b = e.target.closest('[data-c]'); if (e.target === $('callbox') || b?.dataset.c === 'x') $('callbox').hidden = true; else if (b?.dataset.c === 'link') invite(); else if (b && !b.disabled) ringTo(b.dataset.c); };
  // 작은 창·잠금 화면의 통화 버튼
  const float = initFloat({ call, me, btn: $('bPip'), others: () => people().map((r) => r.id).filter((u) => u !== me.uid), streamOf: (u) => streamOf(u), nameOf, speaking: () => ui.speaking, toast: (t) => toast(t), joined: () => ui.joined && !mp, onHang: () => hang.onclick(), onCam: () => $('bCam').onclick() });

  async function invite() {
    try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: 'EP Chill', url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(link); toast(L('초대 링크를 복사했어요', 'Invite link copied')); } catch { prompt(L('초대 링크', 'Invite link'), link); }
  }
  let toastT = 0;
  function toast(t) { if (!t) return; const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2200); }

  // ── 입장 카드 ──
  const enter = $('enter');
  const nameIn = enter.querySelector('[name=name]');
  nameIn.value = me.guest ? me.name || localStorage.getItem(NAME_KEY) || '' : me.name;
  nameIn.disabled = !me.guest;
  if (me.guest) { // 손님은 가입 동의를 거치지 않으므로 들어갈 때 알린다
    const a = (p, t) => `<a href="https://eunupark.com/${p}?lang=${LANG}" target="_blank" rel="noopener">${t}</a>`, w = [a('terms', L('이용약관', 'Terms')), a('privacy', L('개인정보 처리방침', 'Privacy Policy'))];
    $('enLaw').innerHTML = L(`들어가기를 누르면 만 14세 이상이고 ${w[0]}과 ${w[1]}에 동의하는 것으로 봐요.`, `By joining, you confirm you are 14 or older and agree to the ${w[0]} and ${w[1]}.`);
    $('enLaw').hidden = false;
  }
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
  const needPin = () => !!room.locked && room.owner !== me.uid && room.fixed !== me.uid && !sessionStorage.getItem(OK_KEY(rid));
  enter.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nm = nameIn.value.trim().slice(0, 20);
    const card = enter.querySelector('.en-card');
    if (me.guest && !nm) { shake(card); nameIn.focus(); return; }
    const btn = enter.querySelector('.en-go');
    const done = () => { btn.disabled = false; btn.textContent = L('들어가기', 'Join'); };
    btn.disabled = true; btn.textContent = L('들어가는 중…', 'Joining…');
    if (!pinIn.hidden || needPin()) {
      if (pinIn.hidden) { pinIn.hidden = false; pinIn.focus(); done(); return; }
      if (!/^\d{4}$/.test(pinIn.value) || !(await store.tryPin(rid, pinIn.value))) { if (store.pinWait) toast(WAIT()); shake(card); pinIn.select(); done(); return; }
      try { sessionStorage.setItem(OK_KEY(rid), '1'); } catch {}
    }
    if (me.guest) { me.name = nm; try { localStorage.setItem(NAME_KEY, nm); } catch {} }
    try { await call.join(mp ? { mic: false, cam: false, voice: false } : st0); }
    catch (err) {
      // 잠긴 방(비밀번호가 바뀌었거나 아직 안 침)
      console.warn('chill: join', err);
      try { sessionStorage.removeItem(OK_KEY(rid)); } catch {}
      if (room.locked) { pinIn.hidden = false; pinIn.value = ''; pinIn.focus(); } else toast(L('방 서버에 연결하지 못했어요', "Couldn't reach the room server"));
      shake(card); done(); return;
    }
    ui.joined = true; setBusy(true); arm(); myAt = Date.now(); enter.hidden = true; savePref(); theme(); render(); claim(); summary(); if (!mp) plan.start();
    if (myLook().snd) sound.enter(myLook().snd);
    countCams(); awake();
    if (!mp) {
      keepLast(rid, room.name); const u = sessionStorage.getItem(RING); sessionStorage.removeItem(RING);
      if (u) ringTo(u); if (people().length === 1) push.opened(rid); // 부른 친구에게는 부름만, 다른 친구에게는 방을 열었다고
    }
    const lost = mp ? '' : st0.mic && call.S.noMic ? 'mic' : st0.cam && !call.S.cam ? 'cam' : '', why = lost === 'mic' ? call.S.micErr : call.S.camErr;
    if (lost) { if (why === 'NotAllowedError') devHelp(lost); else toast(lost === 'mic' ? L('마이크 없이 들어왔어요', 'Joined without a microphone') : L('카메라를 켤 수 없어요', "Can't turn on the camera")); } // 거절했을 때만 창으로(마이크가 없는 PC 는 짧게)
  });
  navigator.mediaDevices?.addEventListener?.('devicechange', () => countCams());
  // 통화하는 동안(각자 폰 방은 QR 을 보여 줄 때부터) 화면이 저절로 꺼지지 않게: 꺼지면 브라우저가 멈춰 통화가 끊긴다. 앱을 나갔다 오면 풀리므로 다시
  let wake = null;
  async function awake() { if (document.hidden || !(ui.joined || mp) || !navigator.wakeLock || (wake && !wake.released)) return; try { wake = await navigator.wakeLock.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => awake()); awake();
  addEventListener('pointerdown', () => call.resume(), { capture: true });
  // Multi-Phone: 게임을 눌러 방을 만든 사람(?g=)은 이름을 알면 바로 들어감
  ui.g = null; ui.gAt = 0; ui.mpList = false;
  const Q0 = new URLSearchParams(location.search);
  if (mp) {
    const g0 = Q0.get('g');
    if (MP_ORDER.includes(g0)) { ui.g = g0; if (nameIn.value.trim()) ensured.then(() => { if (!ui.joined) enter.querySelector('form').requestSubmit(); }); }
  }
  // Connect 채팅 통화에서 넘어옴(&call=통화 번호&m=마이크·캠): 통화 문서로 확인되면 입장 카드 없이 쓰던 마이크·캠 그대로 이어 간다.
  // 확인이 안 되면(남이 보낸 링크) 평소처럼 입장 카드에서 직접 누르게 한다
  const from = Q0.get('call');
  if (from && !mp && !me.guest) {
    const m = Q0.get('m') || ''; history.replaceState(null, '', `?r=${rid}`);
    Promise.all([store.movedHere?.(from, rid).catch(() => false), ensured]).then(([ok]) => {
      if (!ok || ui.joined) return;
      st0.mic = m[0] === '1'; st0.cam = m[1] === '1'; paintEnter(); enter.querySelector('form').requestSubmit();
    });
  }

  // ── 탭 ──
  // 탭을 바꾸면 가운데 화면이 옆으로 쓱: 오른쪽 탭으로 가면 새 화면이 오른쪽에서(View Transitions, 없는 브라우저는 새 화면만 밀려 들어옴)
  let slideN = 0, slid = null; // slid = 탭을 넘기는 중이면 새 화면이 놓일 때 끝나는 약속(말풍선이 옛 자리로 캠을 못 찾지 않게)
  function setTab(t) {
    const O = [...tabs.children].map((b) => b.dataset.tab), d = Math.sign(O.indexOf(t) - O.indexOf(ui.tab)), root = document.documentElement; ui.tab = t;
    if (!d || document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) { render(); return; }
    if (!document.startViewTransition) { render(); stageEl.animate?.([{ transform: `translateX(${d * 100}%)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.3,.8,.3,1)' }); return; }
    const n = ++slideN; root.dataset.slide = d > 0 ? 'r' : 'l'; const v = document.startViewTransition(() => render()), end = () => { if (n === slideN) delete root.dataset.slide; }; v.ready.catch(() => {}); const w = v.updateCallbackDone.catch(() => {}).then(() => { if (slid === w) slid = null; }); slid = w; v.finished.then(end, end);
  }

  // ── 그리기 ──
  const grid = $('grid'), gview = $('gview'), stageEl = grid.parentNode, gTitle = $('gtitle');
  const lvote = () => { const p = games.st.pub; return onStage() && p.game === 'liar' && p.phase === 'play' && p.s?.ph === 'vote'; };
  // 게임 무대: 진행 중이거나 막 끝난 판이 있으면 위에 캠 한 줄 + 아래 게임(받은 디자인)
  const inGame = () => { const p = games.st.pub; return !!(ui.joined && p && p.s && (p.phase === 'play' || p.phase === 'over')); };
  // 게임 중에도 위·아래 메뉴는 그대로: 게임 탭이면 무대, 통화 탭이면 얼굴만
  const onStage = () => inGame() && ui.tab === 'games';
  grid.addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t && !lvote() && (!onStage() || e.target.closest('.t-head'))) who(t.dataset.u); });
  const aloneB = $('alone'); aloneB.innerHTML = `${icon('share')}<span>${L('친구 부르기', 'Invite friends')}</span>`; aloneB.onclick = callBox;
  const tiles = new Map(); // uid → { el, video, key }
  function people() {
    const rows = call.members.slice();
    if (ui.joined && !rows.find((r) => r.id === me.uid)) rows.push({ id: me.uid, name: me.name, photo: me.photo, at: call.S.at, mic: call.S.mic, cam: call.S.cam });
    return rows.sort((a, b) => (a.at || 0) - (b.at || 0) || (a.id < b.id ? -1 : 1));
  }
  // 내 고정 방에 들어오면 왕관을 되찾는다
  let claimed = false; // 들어올 때 한 번만(그 뒤에 직접 왕관을 넘긴 건 그대로)
  async function claim() { if (claimed || !room.created) return; claimed = true; if (room.fixed !== me.uid || room.owner === me.uid) return; try { await store.updateRoom(rid, { owner: me.uid }); room = { ...room, owner: me.uid }; paintRoom(); render(); } catch (e) { console.warn('chill: claim', e); } }
  function ownerOf(list) { return list.find((r) => r.id === room.owner)?.id || list[0]?.id || null; }
  // 로비 요약: 왕관을 가진 사람이 15초마다(인원·통화 시작·방장 이름). 방장이 통화에 없으면 가장 먼저 온 사람이 방장이 된다.
  async function summary(leaving = false) {
    if (!ui.joined) return;
    if (!claimed && !leaving) await claim();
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
  setInterval(() => { summary(); if (ui.joined && !mp && !kicked) keepLast(rid, room.name); }, 15000);
  addEventListener('pagehide', () => { summary(true); });
  // ── 들어오고 나가는 사람 알림: 위 가운데 작은 알림(얼굴 + 이름) + 짧은 소리.
  // 내가 들어온 직후 3초는 이미 있던 사람으로 보고 알리지 않는다. 나감은 5초 기다렸다가(잠깐 끊겼다 돌아오면 둘 다 안 알림).
  const known = new Map(); // uid → { name, photo }
  const goneT = new Map(); // uid → 나감 알림 타이머
  let joinedAt = 0;
  const comers = new Map(); // 막 들어온 사람 → 입장 소리를 기다리는 타이머
  function watchPeople() {
    if (!ui.joined) { known.clear(); for (const t of goneT.values()) clearTimeout(t); goneT.clear(); joinedAt = 0; return; }
    if (!joinedAt) joinedAt = Date.now();
    const quiet = Date.now() - joinedAt < 3000;
    const now = new Map(call.members.filter((r) => r.id !== me.uid).map((r) => [r.id, r]));
    for (const [u, r] of now) {
      if (!known.has(u)) {
        if (goneT.has(u)) { clearTimeout(goneT.get(u)); goneT.delete(u); }
        else if (!quiet) note(u, r.name, r.photo, true);
      }
      known.set(u, { name: r.name, photo: r.photo });
    }
    for (const [u, k] of known) if (!now.has(u)) {
      known.delete(u); looks.delete(u);
      if (!goneT.has(u)) goneT.set(u, setTimeout(() => { goneT.delete(u); if (!known.has(u)) note(u, k.name, k.photo, false); }, 5000));
    }
  }
  function note(u, name, photo, inn) {
    const box = $('notes'); if (!box) return;
    const el = document.createElement('div');
    el.className = `note ${inn ? 'in' : 'out'}`;
    el.innerHTML = `<span class="av sm">${photo ? `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer">` : esc(initial(name || 'S'))}</span><span><b>${esc(name || L('누군가', 'Someone'))}</b> ${L(`님이 ${inn ? L('들어왔어요', 'joined') : L('나갔어요', 'left')}`, `${inn ? L('들어왔어요', 'joined') : L('나갔어요', 'left')}`)}</span>`;
    box.prepend(el);
    while (box.children.length > 3) box.lastChild.remove();
    requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); }, 3200);
    if (!inn) { sound.leave(); return; }
    // 입장 소리(Plus)는 직접 연결된 뒤에야 알 수 있어 잠깐 기다림
    if (looks.has(u)) sound.enter(lookOf(u).snd); else comers.set(u, setTimeout(() => { comers.delete(u); sound.join(); }, 1500));
  }
  function hello(u) { if (!comers.has(u)) return; clearTimeout(comers.get(u)); comers.delete(u); sound.enter(lookOf(u).snd); }

  function render() {
    watchPeople(); tellFriends();
    $('bMic').innerHTML = icon(call.S.mic && !call.S.noMic ? 'mic' : 'micOff');
    $('bMic').classList.toggle('off', !(call.S.mic && !call.S.noMic));
    $('bCam').innerHTML = icon(call.S.cam ? 'cam' : 'camOff');
    $('bCam').classList.toggle('off', !call.S.cam);
    for (const b of tabs.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === ui.tab);
    if (ui.share && ui.share.kind !== 'yt' && ui.share.by !== me.uid && !call.peers.has(ui.share.by)) ui.share = null; // 공유한 사람이 나감
    const ig = onStage();
    if (ui.zoom && !canZoom() && !(ui.tab === 'games' && games.st.pub?.phase === 'lobby')) setTimeout(() => { if (!canZoom()) setZoom(false); }); // 볼 것이 없어졌으면(게임 목록·다른 탭) 원래대로
    document.body.classList.toggle('zoom', zoomed());
    document.body.classList.toggle('ingame', ig);
    // 게임 고르기(게임 탭, 게임 전): 위에 캠 한 줄 + 아래 게임 카드
    const gp = (!inGame() && ui.tab === 'games') || (ui.tab === 'plan' && !sharing()); // 플랜도 같은 배치
    document.body.classList.toggle('gpick', gp);
    // 라이어게임 투표: 캠 줄 자리가 '투표' 패널이 됨(내 칸은 숨김, 칸 아래 ✓)
    const lv = lvote();
    document.body.classList.toggle('lvote', lv);
    // OX 퀴즈: 캠 줄 대신 O·X 칸 안에 캠
    const gpb = games.st.pub;
    document.body.classList.toggle('oxq', ig && (gpb.game === 'ox' || (mp && (gpb.game === 'iron' || gpb.game === 'land' || gpb.game === 'snake' || gpb.game === 'mugung' || gpb.game === 'jumprope')) || OWN_TILES.includes(gpb.game)) && gpb.phase === 'play' && gpb.s?.ph !== 'end');
    gTitle.hidden = !lv;
    if (lv && gTitle.dataset.k !== String(games.st.pub.s.until)) { gTitle.dataset.k = games.st.pub.s.until; gTitle.innerHTML = `<b>${L('투표', 'Vote')}</b><span class="lr-t" data-until="${games.st.pub.s.until}"></span>`; timers(); }
    const sv = sharing();
    document.body.classList.toggle('sharing', sv); yt.show(sv && ui.share.kind === 'yt' ? 'full' : ui.joined ? 'mini' : 'off');
    const pt = tabs.querySelector('[data-tab=plan]'); pt.classList.toggle('dot', plan.dot || !!(ui.share && ui.tab !== 'plan')); // 다른 탭에 있어도 같이 보는 중인 걸 알게
    $('pview').hidden = ui.tab !== 'plan' || sv; plan.show(ui.tab === 'plan' && ui.joined && !sv);
    grid.hidden = !ig && !gp && !sv && ui.tab !== 'call'; gview.hidden = ui.tab !== 'games';
    renderTiles();
    renderShare();
    if (ui.tab === 'games') renderGames();
    renderCard(); settle(); paintVs(); chat.paint();
    // 혼자면 친구를 부르는 큰 버튼(통화 탭)
    aloneB.hidden = !(ui.joined && !mp && ui.tab === 'call' && people().length === 1);
    float.paint(room.name);
    if (canFlip() && !bFlip.isConnected) tiles.get(me.uid)?.el.append(bFlip); else if (!canFlip()) bFlip.remove();
    if (ui.sheet) renderSheet();
    if (ui.mem) renderMem();
  }
  function streamOf(u) {
    if (u === me.uid) return call.S.cam ? call.localVideo : null;
    const p = call.peers.get(u); const r = rowOf(u); if (hidden && !masked.has(u)) return null;
    return p && p.video && r && r.cam && !p.away ? p.video : null;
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
        el.innerHTML = '<video autoplay playsinline muted></video><div class="t-mid"></div><div class="t-head"></div><div class="t-mute"></div><div class="t-badge"></div><div class="t-away" hidden></div>';
        el.querySelector('.t-away').textContent = L('다른 앱 보는 중', 'In another app');
        t = { el, video: el.querySelector('video'), key: '', src: null, at: null };
        tiles.set(u, t);
      }
      if (t.el.parentNode !== grid || grid.children[list.indexOf(r)] !== t.el) grid.insertBefore(t.el, grid.children[list.indexOf(r)] || null);
      const mic = u === me.uid ? call.S.mic && !call.S.noMic : r.mic !== false;
      const key = [nameOf(u), photoOf(u), u === own, mic].join('|');
      if (t.key !== key) {
        t.key = key;
        t.el.querySelector('.t-head').innerHTML = `<b>${esc(nameOf(u))}</b><i class="t-q"></i>${u === own ? icon('crown', 'crown') : ''}`;
        t.el.querySelector('.t-mid').innerHTML = avatarHTML(u, 'lg');
        t.el.querySelector('.t-mute').innerHTML = mic ? '' : icon('micOff');
      }
      const s = streamOf(u);
      if (t.src !== s) { t.src = s; t.video.srcObject = s; if (s) t.video.play().catch(() => {}); }
      t.el.classList.toggle('vid', !!s);
      t.video.classList.toggle('mirror', u === me.uid && call.S.face === 'user'); // 뒤 카메라는 글씨가 뒤집히지 않게 그대로
      const p = call.peers.get(u);
      t.el.classList.toggle('bot', !!r.bot); t.el.querySelector('.t-away').hidden = !(p && p.away);
      const lk = lookOf(u).bd || ''; if (t.bd !== lk) { if (t.bd) t.el.classList.remove(`bd-${t.bd}`); if (lk) t.el.classList.add(`bd-${lk}`); t.bd = lk; }
      t.el.classList.toggle('me', u === me.uid);
      t.el.classList.toggle('wait', u !== me.uid && !r.bot && !(p && p.pc.connectionState === 'connected'));
      // 차례인 사람 = 빨간 테두리, 탈락(끝말잇기 alive·동물 파이브 outs·색깔 카드 gone)은 흐림
      t.el.classList.toggle('turn', !!gs && gp.phase === 'play' && gs.cur === u);
      const out = !!gs && (gs.order || []).includes(u) && ((gs.alive && !gs.alive.includes(u)) || (gs.outs || gs.gone || []).includes(u));
      t.el.classList.toggle('out', out);
      t.el.classList.toggle('rec', !!gs && !!gg.tileCls && gg.tileCls(gs, u) === 'rec'); // 따라해보세요! 녹화 중
      // 연결 상태 원: 초록 좋음·노랑 양호·빨강 나쁨(로봇·아직 못 잰 사람은 없음)
      const q = r.bot ? null : call.quality(u), qe = t.el.querySelector('.t-q'), qc = q == null ? 't-q' : `t-q q${q}`;
      if (qe && qe.className !== qc) qe.className = qc;
      const bd = gs && gg.badge ? gg.badge(gs, u) : '';
      const be = t.el.querySelector('.t-badge'); if (be.textContent !== bd) be.textContent = bd;
      be.hidden = !bd;
    }
    for (const [u, t] of tiles) if (!seen.has(u)) { t.video.srcObject = null; t.el.remove(); tiles.delete(u); }
    const rowMode = ig || (ui.tab !== 'call' && ui.joined) || sharing();
    grid.classList.toggle('row', rowMode);
    const us = list.map((r) => r.id).filter((u) => !(lvote() && u === me.uid));
    if (rowMode) place(us); else fitGrid(us);
    paintSpeaking(); placeBubbles();
  }
  const setVars = (o) => { for (const k in o) stageEl.style.setProperty(k, o[k]); };
  // 캠 칸은 누구나·어느 화면에서나 똑같은 세로 1080×1920(사용자가 정함): 가로 캠도 양옆을 잘라 채운다(video 의 object-fit:cover)
  const AR = 9 / 16;
  // 게임·도구·같이 보기에서 캠은 늘 위, 내용은 아래(사용자가 정함: 왼쪽·오른쪽으로 나누지 말 것).
  // 캠에 나오는 반응이 핵심이라 아래 내용이 화면을 넘치지 않는 만큼 크게(settle 이 재서 정함)
  const fitG = { k: '', f: 0, slk: 0, z: 1, us: [], auto: false, done: false }, F0 = 0.5, F0W = 0.42, F1 = 0.22, F2 = 0.56, MINH = 124; // F0W = 가로로 넓은 화면(판도 커야 해서 조금 작게 시작), F2 = 남는 높이를 받아 커질 때 가장 크게
  const SMALL = new Set(['tele', 'draw', 'ship', 'davinci', 'dance', 'yacht', 'yut', 'bingo', 'race', 'iron']); // 판이 커서 캠을 조금 더 줄여도 되는 게임
  const FIX = { race: 0.24, rope: 0.27, iron: 0.22, land: 0.22, snake: 0.22, mugung: 0.22, jumprope: 0.22, yum: 0.26, parts: 0.26, dodge: 0.28, dub: 0.24 }; // 화면 크기를 스스로 재서 그리는 게임(캔버스)은 정해 둔 만큼
  // 똑같은 칸 n 개를 W×H 안에 가장 크게, 줄마다 가운데. 자리를 숫자로 정해 두므로 스크롤이 생기지 않는다
  function pack(n, W, H, gap, rows) {
    let w = 0, c = n;
    for (let r = 1; r <= Math.min(n, rows); r++) { const k = Math.ceil(n / r), v = Math.min((W - gap * (k - 1)) / k, ((H - gap * (r - 1)) / r) * AR); if (v > w + 0.5) { w = v; c = k; } }
    w = Math.max(24, Math.floor(w)); const h = Math.round(w / AR), r = Math.ceil(n / c), box = [];
    for (let i = 0; i < n; i++) { const y = Math.floor(i / c), m = Math.min(c, n - y * c); box.push({ x: Math.round((W - m * w - (m - 1) * gap) / 2 + (i % c) * (w + gap)), y: y * (h + gap), w, h }); }
    return { box, w, h, ch: r * h + (r - 1) * gap };
  }
  const put = (el, b) => { const s = el.style; s.setProperty('--x', `${b.x}px`); s.setProperty('--y', `${b.y}px`); s.setProperty('--w', `${b.w}px`); s.setProperty('--h', `${b.h}px`); s.setProperty('--tw', `${b.w}px`); };
  // 칸을 정해진 자리에(dx·dy = 격자 안에서 밀 거리)
  function lay(us, p, dx, dy) { stageEl.classList.toggle('thin', p.w < 90); us.forEach((u, i) => { const t = tiles.get(u), b = { ...p.box[i], x: p.box[i].x + dx, y: p.box[i].y + dy }; t.at = b; put(t.el, b); }); }
  const unlay = () => { grid.classList.remove('fl'); for (const t of tiles.values()) if (t.at) { t.at = null; for (const k of ['--x', '--y', '--w', '--h', '--tw']) t.el.style.removeProperty(k); } };
  function place(us) {
    const n = us.length; if (!n) return;
    const p = games.st.pub, ig = onStage(), lv = lvote(), cs = getComputedStyle(stageEl);
    const W = stageEl.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4, H = stageEl.clientHeight, gap = W < 600 ? 10 : 16; if (W <= 0 || H <= 0) return;
    const zm = zoomed(), ZH = Math.round(Math.min(96, Math.max(58, H * 0.1))); // 크게 보기: 캠은 맨 위에 아주 작게
    fitG.us = us; fitG.auto = false;
    if (document.body.classList.contains('oxq')) { unlay(); setVars({ '--sh': `${H}px`, '--ch': '0px' }); return; } // 캠이 게임 화면 안에 크게 있는 게임
    if (lv || mp) { // 라이어 투표 패널·각자 폰(얼굴 없이 이름만)은 한 줄
      unlay(); const w1 = W - (lv ? 2 * PADX() + 6 : -2), c = Math.min(n, 5), ar = lv ? 1 / AR : 1, w = Math.floor(Math.max(56, Math.min((w1 - gap * (c - 1)) / c, (H * (lv ? 0.42 : 0.17)) / ar, lv ? 360 : zm ? 64 : 320)));
      setVars({ '--sh': `${H}px`, '--ch': `${Math.round(w * ar)}px`, '--tw': `${w}px`, '--ts': (w / 500).toFixed(3), '--cols': n, '--gap': `${gap}px`, '--ar': ar }); return;
    }
    const yv = sharing() && ui.share.kind === 'yt'; let f;
    if (zm && !(ig && !FIX[p.game])) f = ZH / H;
    else if (sharing()) f = Math.min(0.56, Math.max(0.3, (H - 20 - (yv ? (W * 9) / 16 + 112 : Math.min(W / shareAR(), H * 0.6))) / H));
    else if (!ig) f = ui.tab === 'plan' ? (/^(memo|board)$/.test(plan.U.tool) ? 0.21 : 0.27) : 0.34; // 메모장·그림판은 아래가 커야 해서
    else if (FIX[p.game]) f = FIX[p.game];
    else { const k = [p.game, n, W, H, zm].join(); if (fitG.k !== k) Object.assign(fitG, { k, f: zm && p.game !== 'bell' ? ZH / H : (W > H * 1.15 ? F0W : F0) - ({ cards: 0.08, tele: 0.14, draw: 0.1 }[p.game] || 0), slk: 0, z: 1, done: false }); const q = p.game === 'tele' ? (p.s.ph === 'pass' ? fitG.p : p.s.mode + p.s.ph + (p.s.rp ? 1 : '')) : ''; if (fitG.p !== q) Object.assign(fitG, { p: q, slk: 0, z: 1, done: false }); /* 텔레스트레이션은 단계마다 화면이 달라 다시 채움 */ f = fitG.f; fitG.auto = true; }
    const b = pack(n, W, zm && !(ig && p.game === 'bell') ? ZH : Math.max((ig && SMALL.has(p.game)) || document.body.classList.contains('pnbig') ? (H < 340 ? 60 : 96) : MINH, H * f), gap, (ig && p.game === 'bell') || zm ? 1 : 3); // 동물 파이브는 칸 바로 아래에 카드를 펼치므로 한 줄
    const tiny = zm && ig && p.game === 'bell', tw = Math.round(ZH * AR), t = tiny ? { w: tw, h: ZH, box: b.box.map((q) => ({ x: q.x + Math.round((b.w - tw) / 2), y: 0, w: tw, h: ZH })) } : b; if (tiny) b.ch = ZH; // 크게 보기의 동물 파이브: 카드 칸(--tw)은 그대로 넓게, 캠만 그 위에 작게
    grid.classList.add('fl'); lay(us, t, 2, 2);
    setVars({ '--sh': `${H}px`, '--ch': `${b.ch}px`, '--gh0': `${b.ch + 4}px`, '--tw': `${b.w}px`, '--ts': (b.w / 500).toFixed(3), '--cols': n, '--gap': `${gap}px`, '--slk': `${fitG.auto ? fitG.slk : 0}px`, '--z': fitG.auto ? fitG.z.toFixed(3) : 1 });
  }
  // 게임: 세로 화면을 꽉 채운다. 넘치면 안 넘칠 때까지 줄이고(남겨 준 높이 → 확대 → 캠 순서), 판이 시작될 때 아래가 비면 판 → 캠 → 글자 순서로 키운다.
  // 한 판 동안은 다시 안 키워서 출렁이지 않는다. 칸 위에 얹는 표시(.g-under.ov) 자리도 여기서
  const low = () => (zoomed() && games.st.pub?.game !== 'bell' ? fitG.f : SMALL.has(games.st.pub?.game) ? 0.16 : F1); // 그림 게임은 도화지가 먼저
  const over = () => stageEl.scrollHeight - stageEl.clientHeight > 2;
  function spare() { // 게임과 맨 아래 단추 사이에 빈 높이
    const foot = gBody.querySelector('.g-foot'), main = gBody.querySelector('.g-main'); if (!foot || !main || over()) return 0;
    stageEl.classList.add('meas'); const b = Math.max(main.getBoundingClientRect().bottom, wc.hidden ? 0 : wc.getBoundingClientRect().bottom, gBody.querySelector('.g-end')?.getBoundingClientRect().bottom || 0), v = foot.getBoundingClientRect().top - b; stageEl.classList.remove('meas');
    return v;
  }
  function settle() {
    if (!onStage()) return;
    if (fitG.auto) {
      const again = () => place(fitG.us);
      for (let i = 0; i < 60 && over(); i++) { if (fitG.slk > 0) fitG.slk = Math.max(0, fitG.slk - 14); else if (fitG.z > 1) fitG.z = Math.max(1, fitG.z - 0.06); else if (fitG.f > low()) fitG.f = Math.max(low(), fitG.f - 0.02); else if (fitG.z > 0.84) fitG.z -= 0.03; else break; again(); }
      if (!fitG.done && games.st.pub.phase === 'play') {
        fitG.done = true; let v;
        const board = () => { for (let i = 0; i < 4 && (v = spare()) > 8; i++) { const was = fitG.slk; fitG.slk = Math.min(260, was + v); again(); if (over()) { fitG.slk = was + v * 0.5; again(); if (over()) { fitG.slk = was; again(); break; } } } };
        board();
        if ((v = spare()) > 24 && fitG.f < F2 && !zoomed()) { const f = fitG.f; fitG.f = Math.min(F2, f + (v * 0.7) / stageEl.clientHeight); again(); if (over()) { fitG.f = f; again(); } board(); }
        if ((v = spare()) > 30) { const h = gBody.querySelector('.g-main').offsetHeight - v; fitG.z = Math.min(zoomed() ? 1.8 : 1.35, 1 + v / Math.max(120, h)); again(); for (let i = 0; i < 6 && over() && fitG.z > 1; i++) { fitG.z = Math.max(1, fitG.z - 0.06); again(); } }
      }
    }
    setVars({ '--gl': `${grid.offsetLeft}px`, '--gt': `${grid.offsetTop}px`, '--gw': `${grid.offsetWidth}px`, '--gh': `${grid.offsetHeight}px` });
    for (const el of gBody.querySelectorAll('.g-under.ov>div')) { const at = tiles.get(el.dataset.u)?.at; if (at) put(el, at); }
  }
  stageEl.addEventListener('scroll', settle, { passive: true });
  const PADX = () => (innerWidth <= 560 ? 12 : 18); // 투표 패널 안쪽 여백(CSS 와 같게)
  // 통화 탭: 화면 전체에
  function fitGrid(us) {
    if (!us.length) return;
    const W = grid.clientWidth - 4, H = grid.clientHeight - 4, gap = W < 600 ? 10 : 16;
    if (W <= 0 || H <= 0) return;
    const b = pack(us.length, W, H, gap, 12);
    grid.classList.add('fl'); lay(us, b, 2, Math.round((H + 4 - b.ch) / 2));
    setVars({ '--tw': `${b.w}px`, '--ts': (b.w / 500).toFixed(3), '--gap': `${gap}px` });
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
      if (p && (p.phase === 'pick' || p.phase === 'lobby') && /:(play|over)$/.test(lastPhase)) ui.tab = p.stop && !mp ? 'call' : 'games';
      if (p && p.phase === 'play' && !/:(play|over)$/.test(lastPhase)) ui.tab = 'games'; // 판이 시작되면 한 번 게임 탭으로
      if (mp && p && MP_ORDER.includes(p.game)) { ui.g = p.game; ui.gAt = Date.now(); }
      if (mp && call.S.cam && !(p && (p.game === 'face' || p.game === 'iron' || p.game === 'race' || CAM_KEYS.includes(p.game)))) call.toggleCam(); // 캠 게임이 켠 캠은 끝나면 끔
      if (p && p.phase === 'play') { fitG.k = ''; vsG = null; }
      winCam(p);
      lastPhase = ph;
    }
    if (!onStage()) { anim.k = actKey(p); anim.ring = p && p.s ? p.s.ring || 0 : 0; }
    if (why === 'typing') { renderCard(); return; }
    render();
  }
  // 승리캠: 내가 보고 있던 판이 이긴 사람을 내고 끝났을 때 한 번(마지막 카드·돌이 내려앉을 시간만큼 뒤)
  let winT = 0;
  function winCam(p) {
    clearTimeout(winT); closeWin();
    const us = p && p.phase === 'over' && lastPhase === `${p.game}:play` && p.over && p.over.win; if (!us || !us.length || !onStage()) return;
    sound.readyWin();
    winT = setTimeout(() => { if (onStage() && games.st.pub?.phase === 'over') showWin(us, { word: p.over.t || undefined, nameOf: (u) => p.names?.[u] || nameOf(u), photoOf, streamOf, me: me.uid }); }, p.s?.line?.length ? 2000 : 700); // 사목은 이어진 네 개를 먼저 보고
  }
  // 게임 고르기 목록(찾기·즐겨찾기·장르)
  const pk = picker(() => (mp ? MP_ORDER : ORDER).map((k) => ({ key: k, name: lab(k), n: countOf(GAMES[k].min, GAMES[k].max), attr: `data-a="${mp ? 'mpg' : 'pick'}" data-v="${k}"` })));
  function renderGames() {
    const p = games.st.pub, priv = games.st.priv, nm = (u) => esc(p?.names?.[u] || nameOf(u));
    let html = '';
    if (onStage()) html = stageHTML(p, priv, nm);
    else if (mp && (!p || p.phase === 'pick')) html = mpHTML();
    else if (!p || p.phase === 'pick') {
      html = pk.html(packs.bar());
    } else {
      const g = GAMES[p.game];
      if (p.phase === 'lobby') { // 게임을 눌렀고 준비(사전 받기) 중: 준비되면 호스트가 바로 시작
        html = `<div class="tb"><div class="tb-h">${esc(lab(p.game))}<button class="tb-x" data-a="back">${L('게임', 'Games')}</button></div><div class="tb-sub">${esc(g.rules)}</div><div class="g-load">${L('불러오는 중…', 'Loading…')}</div></div>`;
      } else {
        const over = p.phase === 'over';
        const body = p.s ? g.view(p.s, priv, me.uid, nm, games.st.ui, over) : '';
        const ov = !over ? '' : `<div class="tb-over"><span>${p.over?.text ? esc(p.over.text) : p.over?.win?.length ? `${p.over.win.map(nm).join(', ')} ${p.over.t || L('승리!', 'win!')}` : L('게임 끝', 'Game over')}</span><span><button class="tb-btn sm" data-a="start" ${p.can ? '' : 'disabled'}>${L('다시', 'Again')}</button> <button class="tb-btn sm ghost" data-a="back">${L('게임', 'Games')}</button></span></div>`;
        const board = p.s && p.game === 'omok' ? omokBoard(p, over) : p.s && p.game === 'chess' ? chessBoard(p, over) : '';
        const hint = over ? '' : `${p.game === 'wordchain' ? `<button class="tb-btn sm ghost" data-tab="call">${L('캠', 'Cams')}</button>` : ''}<button class="tb-x" data-a="end">${L('끝내기', 'End')}</button>`;
        html = `<div class="tb"><div class="tb-h">${esc(lab(p.game))}${hint}</div>${ov}${body}${board}</div>`;
      }
    }
    // 위 얼굴 줄(말하는 사람 테두리는 paintSpeaking 이 따로 바꾼다)
    const sk = p && p.phase !== 'pick' && !inGame() ? people().map((r) => r.id + nameOf(r.id) + photoOf(r.id)).join() + (p.bots || []).join() : '';
    if (gStrip.dataset.k !== sk) {
      gStrip.dataset.k = sk; gStrip.hidden = !sk;
      gStrip.innerHTML = !sk ? '' : people().map((r) => `<span data-u="${esc(r.id)}">${avatarHTML(r.id, 'md')}<i>${esc(nameOf(r.id))}</i></span>`).join('') + (p.bots || []).map((b) => `<span><span class="av md bot">B</span><i>${esc(p.names[b] || b)}</i></span>`).join('');
      paintSpeaking();
    }
    const pre = preAnim(p);
    if (html === shown) { copyMount(onStage() ? gBody : null, p); drawMount(onStage() ? gBody : null, p); actMount2(onStage() ? gBody : null, p); timers(); postAnim(p, pre instanceof Map ? null : pre); return; }
    shown = html;
    const keep = {}; let focus = null;
    for (const el of gBody.querySelectorAll('input[name]')) { keep[el.name] = el.value; if (el === document.activeElement) focus = el.name; }
    gBody.innerHTML = html;
    for (const el of gBody.querySelectorAll('input[name]')) if (keep[el.name] != null) el.value = keep[el.name];
    if (focus) { const el = gBody.querySelector(`input[name="${focus}"]`); if (el && !el.disabled) el.focus(); }
    else { const el = gBody.querySelector('input[autofocus]'); if (el && !el.disabled && !matchMedia('(pointer:coarse)').matches) el.focus(); }
    copyMount(onStage() ? gBody : null, p); drawMount(onStage() ? gBody : null, p); actMount2(onStage() ? gBody : null, p); // 따라해보세요! 영상(카운트다운 숫자도 그 안이라 timers 보다 먼저)
    timers();
    postAnim(p, pre);
  }

  // ── 실제로 내는 것처럼: 카드가 그 사람 캠 칸에서 나와 더미로, 뽑은 카드는 더미에서 그 사람에게, 동물 파이브 종을 치면
  // 펼쳐진 카드가 전부 그 사람 칸으로 슈슈슉, 오목 돌은 위에서 내려앉고 체스 기물은 미끄러져 감 ──
  const tileRect = (u) => { const t = tiles.get(u); return t && t.el.isConnected ? t.el.getBoundingClientRect() : null; };
  // 카드 크기 칸을 r 가운데에 둔다(칸 안으로 빨려 들어가는 도착점)
  const centered = (r, w, h) => (r ? { left: r.left + r.width / 2 - w / 2, top: r.top + r.height / 2 - h / 2, width: w, height: h } : null);
  function preAnim(p) {
    if (onStage() && p?.game === 'cards') return new Map([...gBody.querySelectorAll('.cc-fan [data-hk]')].map((el) => [el.dataset.hk, el.getBoundingClientRect()]));
    if (!onStage() || !p || p.game !== 'bell' || actKey(p) === anim.k || p.s.act?.a !== 'take') return null;
    return [...gBody.querySelectorAll('.g-under .fb-card:not(.empty)')].map((el) => ({ r: el.getBoundingClientRect(), h: el.outerHTML }));
  }
  // 색깔 카드 손패: 남은 카드는 미끄러져 모이고, 새로 뽑은 카드는 더미에서 날아와 뒤집히며 제자리에
  function handAnim(p, pre) {
    const deck = gBody.querySelector('.cc-deck')?.getBoundingClientRect(), els = [...gBody.querySelectorAll('.cc-fan [data-hk]')]; if (!pre.size) return; let i = 0;
    for (const el of els) { const was = pre.get(el.dataset.hk); if (was) slide(el, was); else if (els.length > pre.size && deck) { const r = el.getBoundingClientRect(), w = el.offsetWidth; toss(el.innerHTML, backSVG(), deck, centered(r, w, w * 1.48), { flip: 1, s0: deck.width / w, r1: parseFloat(el.style.getPropertyValue('--r')) || 0, lift: 0.8, dur: 480, delay: (p.s.act?.a === 'play' ? 480 : 0) + i++ * 130, hide: el, start: () => sound.swish() }); } }
  }
  function postAnim(p, pre) {
    if (pre instanceof Map && anim.k !== null) handAnim(p, pre);
    const k = actKey(p), ring = p && p.s ? p.s.ring || 0 : 0;
    const fresh = onStage() && anim.k !== null && k && k !== anim.k;
    const rang = onStage() && p && p.game === 'bell' && anim.ring !== null && ring && ring !== anim.ring;
    anim.k = k; anim.ring = ring;
    if (rang) { wobble(gBody.querySelector('.fb-five'), 1); sound.bell(); }
    if (!fresh) return;
    const A = p.s.act, s = p.s;
    if (p.game === 'cards') {
      const pile = gBody.querySelector('.cc-pile'), top = pile && pile.lastElementChild, back = backSVG();
      if (A.a === 'play' && top) {
        const mine = A.u === me.uid, r1 = parseFloat(top.style.getPropertyValue('--r')) || 0, to = pile.getBoundingClientRect(), hc = mine && ui.cp && Date.now() - ui.cp.at < 4000 ? ui.cp.r : null, from = hc || (mine && gBody.querySelector('.cc-fan')?.getBoundingClientRect()) || tileRect(A.u); ui.cp = null;
        toss(top.innerHTML, back, from, to, { flip: mine ? 0 : 1, s0: hc ? hc.w / to.width : 0.42, r0: mine ? -10 : -38, r1, lift: mine ? 0.85 : 1.1, dur: mine ? 430 : 560, hide: top, start: () => sound.swish(), done: () => { sound.slap(); if (!/^[rygb]\d$/.test(s.top)) pulse(to, HEX[s.color]); } });
      }
      // 뽑은 카드: 남은 뒷면 그대로 그 사람 캠으로(내 것은 손패가 늘어날 때 handAnim 이 제자리로)
      const draws = [];
      if (A.a === 'draw') draws.push({ u: A.u, n: A.n || 1 });
      if (s.act2 && s.act2.k === A.k) draws.push({ u: s.act2.u, n: s.act2.n, wait: 480 });
      const deck = gBody.querySelector('.cc-deck')?.getBoundingClientRect();
      for (const d of draws) if (d.u !== me.uid) for (let i = 0; i < d.n; i++) toss('', back, deck, centered(tileRect(d.u), deck?.width || 60, (deck?.width || 60) * 1.48), { flip: -1, s1: 0.4, r1: (i - (d.n - 1) / 2) * 10, lift: 0.7, dur: 430, delay: (d.wait || 0) + i * 120, start: () => sound.swish() });
    } else if (p.game === 'bell') {
      if (A.a === 'flip') {
        const card = gBody.querySelector(`.g-under [data-u="${CSS.escape(A.u)}"] .fb-card`);
        if (card) { const r = card.getBoundingClientRect(); fly(card.outerHTML, tileRect(A.u), r, { s0: 0.4, r0: -25, r1: 0, arc: 30, dur: 420, vars: { '--fw': `${r.width}px` }, hide: card, start: () => sound.swish(), done: () => sound.slap() }); }
      } else if (A.a === 'take' && pre && pre.length) {
        const tr = tileRect(A.u);
        pre.forEach((c, i) => fly(c.h, c.r, centered(tr, c.r.width, c.r.height), { s0: 1, s1: 0.25, r0: 0, r1: (i % 2 ? 1 : -1) * (20 + i * 9), arc: 70, dur: 430, delay: 120 + i * 90, vars: { '--fw': `${c.r.width}px` }, start: () => sound.swish() }));
      }
    } else if (p.game === 'omok' && A.a === 'put') {
      drop(gBody.querySelector(`.omok [data-i="${s.last}"] b`)); sound.stone();
    } else if (p.game === 'four' && A.a === 'drop') {
      coin(gBody.querySelector(`.four [data-i="${s.last}"]`), (k) => sound.coin(k));
    } else if (p.game === 'chess' && A.a === 'move') {
      const f = gBody.querySelector(`.chess [data-i="${A.f}"]`), t = gBody.querySelector(`.chess [data-i="${A.t}"]`), pc = t && t.querySelector('svg');
      if (f && pc) {
        const a = f.getBoundingClientRect(), b = t.getBoundingClientRect();
        try { pc.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(1.12)` }, { transform: 'translate(0,0) scale(1)' }], { duration: 300, easing: 'cubic-bezier(.3,.7,.3,1)' }); } catch {}
        setTimeout(() => sound.slap(), 260);
      }
    }
  }
  function timers() { for (const el of stageEl.querySelectorAll('[data-until]')) el.textContent = Math.max(0, Math.ceil((+el.dataset.until - Date.now()) / 1000)); }
  // Multi-Phone 대기 화면: QR·코드로 모이고 → 고른 게임을 아무나 Start
  let qr = '';
  function mpHTML() {
    if (ui.mpList || !ui.g) return pk.html();
    if (!qr) { const q = qrcode(0, 'M'); q.addData(link); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
    const g = GAMES[ui.g], list = people();
    return `<div class="mp-wait"><h2>${esc(mpLabel(ui.g))}</h2>
      <div class="mp-qr"><div class="qr">${qr}</div><div class="mp-code"><span>${L('QR 을 찍거나 코드로 들어오세요', 'Scan the QR or enter the code')}</span><b>${code}</b><button class="sh-b" data-a="invite">${L('링크 보내기', 'Send link')}</button></div></div>
      <div class="mp-who">${list.map((r) => `<span>${avatarHTML(r.id, 'sm')}<b>${esc(nameOf(r.id))}</b></span>`).join('')}</div>
      <p class="op-note">${list.length > g.max ? L(`최대 ${g.max}명까지 같이 할 수 있어요`, `Up to ${g.max} players`) : esc(MP_RULES[ui.g] || g.rules)}</p>
      <div class="g-end"><button class="g-btn again" data-a="pick" data-v="${ui.g}">${L('시작', 'Start')}</button><button class="g-btn other" data-a="mplist">${L('다른 게임', 'Another game')}</button></div></div>`;
  }
  // 무대 HTML: 위 줄(게임 이름·차례·끝내기) / 끝났으면 결과(Again·Games·로봇) / 칸 아래 줄(동물 파이브 앞면 카드) / 게임
  const ZB = `<button class="zm-b" data-a="zoom" title="${L('크게 보기', 'Enlarge')}" aria-label="${L('크게 보기', 'Enlarge')}">${icon('full')}${icon('fullExit')}</button>`;
  function stageHTML(p, priv, nm) {
    const g = GAMES[p.game], s = p.s, over = p.phase === 'over', host = games.amHost();
    const status = !over && g.status ? g.status(s, me.uid, nm) : '';
    const res = p.over?.text ? esc(p.over.text) : p.over?.win?.length ? `${p.over.win.map(nm).join(', ')} ${p.over.t || L('승리!', 'win!')}` : L('게임 끝', 'Game over');
    const bar = `<div class="g-bar"><b>${esc(lab(p.game))}${g.max === 2 && people().length > 2 ? ` · ${p.players.map(nm).join(' vs ')}` : ''}</b><span>${over ? res : status}</span></div>`;
    // 아래 버튼: 끝나면 Again·Another Games, 맨 아래 작은 Stop(게임 중 = 판 끝내기, 끝난 뒤 = 통화로)
    const ov = !over ? `<div class="g-foot"><button class="g-stop" data-a="end">${L('그만하기', 'Stop')}</button>${ZB}</div>`
      : `<div class="g-end"><button class="g-btn again" data-a="start">${L('다시', 'Again')}</button>${g.max === 2 && rivals().length > 1 ? L('<button class="g-btn other" data-a="vs">상대 고르기</button>', '<button class="g-btn other" data-a="vs">Pick a rival</button>') : ''}<button class="g-btn other" data-a="back">${L('다른 게임', 'Other games')}</button></div><div class="g-foot">${host ? `<span class="g-bots"><button data-a="addbot">${L('+ 로봇', '+ Bot')}</button>${p.bots.length ? `<button data-a="rmbot">${L('− 로봇', '− Bot')}</button>` : ''}</span>` : ''}${mp ? '' : L('<button class="g-stop" data-a="stop">그만하기</button>', '<button class="g-stop" data-a="stop">Stop</button>')}${ZB}</div>`;
    const lv = lvote(), order = [...grid.children].map((el) => el.dataset.u).filter((u) => !(lv && u === me.uid));
    const und = g.under ? order.map((u) => g.under(s, u, me.uid, priv, over)) : [];
    const under = und.some(Boolean) ? `<div class="g-under${lv || mp || p.game === 'bell' ? '' : ' ov'}">${und.map((h, i) => `<div data-u="${esc(order[i])}">${h}</div>`).join('')}</div>` : '';
    const board = p.game === 'omok' ? omokBoard(p, over) : p.game === 'chess' ? chessBoard(p, over) : '';
    const body = g.view(s, priv, me.uid, nm, games.st.ui, over) || '';
    const main = board ? `<div class="g-panel g-p-${p.game}">${board}</div>` : body;
    return `${under}${bar}<div class="g-main g-${p.game}">${main}</div>${ov}`;
  }
  setInterval(() => { if (ui.tab === 'games') { renderGames(); settle(); } else { copyMount(null, games.st.pub); drawMount(null, games.st.pub); actMount2(null, games.st.pub); } renderCard(); }, 250);

  gview.addEventListener('input', (e) => pk.input(e, gBody));
  gview.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { setTab(t.dataset.tab); return; }
    if (pk.click(e, gBody, renderGames)) return;
    const pb = e.target.closest('[data-pk]'); if (pb) { packs.click(pb.dataset.pk); return; }
    const b = e.target.closest('[data-a]'); if (!b || b.disabled || b.tagName === 'FORM') return; // 폼 안 버튼(Enter)은 submit 이 보낸다
    e.preventDefault();
    const S = games.st; if (b.dataset.a === 'pick' || b.dataset.a === 'mpg') pk.clear();
    if (b.dataset.a === 'mpg') { ui.g = b.dataset.v; ui.gAt = Date.now(); ui.mpList = false; call.broadcast({ t: 'mpg', g: ui.g, at: ui.gAt }); renderGames(); return; }
    if (b.dataset.a === 'mplist') { ui.mpList = !ui.mpList; renderGames(); return; }
    if (b.dataset.a === 'invite') { invite(); return; }
    if (b.dataset.a === 'zoom') { setZoom(!ui.zoom); return; }
    if (b.dataset.a === 'vs' || (b.dataset.a === 'pick' && GAMES[b.dataset.v]?.max === 2 && rivals().length > 1)) { vsG = b.dataset.v || S.pub?.game; paintVs(); return; }
    if (mp && b.dataset.a === 'back') ui.mpList = true;
    if ((b.dataset.a === 'pick' && b.dataset.v === 'dance') || (b.dataset.a === 'start' && S.pub?.game === 'dance')) askMotion(); // 아이폰 센서 권한은 누른 순간에만
    if (b.dataset.a === 'play' && S.pub?.game === 'cards') { const el = gBody.querySelectorAll('.cc-fan [data-hk]')[+b.dataset.v]; if (el) { const r = el.getBoundingClientRect(), w = el.offsetWidth; ui.cp = { at: Date.now(), r: { left: r.left, top: r.top, width: r.width, height: r.height, w } }; } } // 누른 그 카드 자리에서 날아가게
    if (b.dataset.a === 'ui') { S.ui[b.dataset.k] = b.dataset.v === '' ? null : b.dataset.v; shown = ''; renderGames(); return; }
    const m = { a: b.dataset.a };
    if (b.dataset.v != null) m.v = isNaN(+b.dataset.v) || b.dataset.v === '' ? b.dataset.v : +b.dataset.v;
    if (b.dataset.c) m.c = b.dataset.c;
    if (b.dataset.k) m.k = b.dataset.k;
    if (b.dataset.f != null) { m.f = +b.dataset.f; m.t = +b.dataset.t; }
    if (m.a === 'watch') m.v = !!m.v;
    sendGame(m);
  });
  function sendGame(m) {
    const S = games.st;
    // 내 팩은 게임을 누를 때 같이 보냄. 무료 제한(PAID 일 때만): 방에 Plus 가 한 명이라도 있으면 없음
    if (m.a === 'pick') { const pack = packs.forGame(m.v); if (pack) m.pack = pack; }
    if ((m.a === 'pick' || (m.a === 'start' && S.pub?.phase !== 'play')) && PAID && !plus.on && !people().some((r) => lookOf(r.id).plus)) {
      const g = m.a === 'pick' ? m.v : S.pub?.game; m.free = 1;
      if (g && !countPlay(g)) { toast(L(`${LABEL[g]}은(는) 하루 ${LIMIT.plays}판까지예요`, `${LABEL[g]}: up to ${LIMIT.plays} games a day`)); return; }
    }
    S.ui = {}; games.send(m);
  }
  // 1대1 게임(오목·사목·체스·배틀십): 방에 셋 이상이면 누구와 할지 얼굴을 보고 고른다. 나머지는 구경
  const vbx = $('vsbox'); let vsG = null;
  const rivals = () => (ui.joined ? people().map((r) => r.id).filter((u) => u !== me.uid) : []);
  function paintVs() {
    const l = vsG ? rivals() : []; if (!l.length) vsG = null;
    vbx.hidden = !vsG; if (!vsG) { if (vbx.dataset.k) { vbx.dataset.k = ''; vbx.innerHTML = ''; } return; }
    const html = `<div class="fx-card vs-card"><h3>${esc(lab(vsG))}</h3><p>${L('누구랑 할까요?', 'Who do you want to play?')}</p><div class="vs-g">${l.map((u) => `<button class="vs-b" data-u="${esc(u)}"><span class="vs-v">${streamOf(u) ? '<video autoplay playsinline muted></video>' : avatarHTML(u, 'lg')}</span><b>${esc(nameOf(u))}</b></button>`).join('')}</div></div>`;
    if (vbx.dataset.k !== html) { vbx.dataset.k = html; vbx.innerHTML = html; }
    for (const v of vbx.querySelectorAll('video')) { const s = streamOf(v.closest('[data-u]').dataset.u); if (v.srcObject !== s) { v.srcObject = s; v.play().catch(() => {}); } }
  }
  vbx.addEventListener('click', (e) => {
    const b = e.target.closest('[data-u]'); if (!b && e.target !== vbx) return;
    const v = vsG; vsG = null; paintVs(); if (b && v) sendGame({ a: 'pick', v, vs: b.dataset.u });
  });
  gview.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target;
    const inp = f.querySelector('input[name]'); const v = (inp?.value || '').trim(); if (!v) return;
    inp.value = ''; games.send({ a: f.dataset.a, v });
  });
  // 게임 키(동물 파이브 의 Space·B, 색깔 카드 의 L)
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
      h += c !== '0' ? `<i class="st s${c}${i === s.last ? ' last' : ''}" data-i="${i}"><b></b></i>` : my ? `<button data-a="put" data-v="${i}"></button>` : '<i></i>';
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
      h += act ? `<button class="${cls}" data-i="${i}" ${act}>${g}</button>` : `<i class="${cls}" data-i="${i}">${g}</i>`;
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

  // ── 공유(사진·화면·유튜브): 플랜(도구) 탭에서 캠과 나란히(통화 탭은 얼굴만), 둥근 패널, 내용 비율 그대로(잘리지 않게 contain). X 는 누구나 → 모두 꺼짐 ──
  // 새 공유가 오면 이전 것을 바꾼다(at 이 더 나중인 것). 새로 연결된 사람에게는 공유한 사람이 다시 보낸다(open).
  const sharing = () => !!(ui.joined && ui.share && ui.big && ui.tab === 'plan'); // ui.big = 도구 목록 대신 크게 보는 중
  const shareAR = () => { const ph = ui.share?.kind === 'photo', w = ph ? sbImg.naturalWidth : sbVid.videoWidth, h = ph ? sbImg.naturalHeight : sbVid.videoHeight; return w && h ? w / h : 16 / 9; };
  const shareBox = $('sharebox'), sbIn = shareBox.querySelector('.sb-in'), sbImg = sbIn.querySelector('img'), sbVid = sbIn.querySelector('video');
  sbIn.querySelector('.sb-x').innerHTML = icon('close');
  sbIn.querySelector('.sb-dl').innerHTML = icon('down');
  const newer = (a, b) => !b || a.at > b.at || (a.at === b.at && a.id > b.id);
  function gotShare(sh) {
    if (sh.kind === 'photo' && !/^data:image\/(jpeg|png|webp);base64,/.test(sh.url || '')) return;
    if (!newer(sh, ui.share)) return;
    setShare(sh);
  }
  function setShare(sh) {
    const old = ui.share;
    if (old && old.by === me.uid && old.kind === 'screen' && (!sh || sh.id !== old.id)) call.stopScreen(); // 내 화면 공유가 밀려남
    if (old && old.kind === 'yt' && sh?.kind !== 'yt') yt.end(); // 유튜브를 끄거나 다른 공유가 밀어냄
    ui.share = sh;
    ui.big = !!sh;
    if (sh && (!inGame() || sh.by === me.uid)) ui.tab = 'plan'; // 게임 중이 아니면 바로 보이게
    else if (sh && ui.tab !== 'plan') toast(L(`${nameOf(sh.by)} 님이 ${sh.kind === 'photo' ? '사진을 공유했어요' : sh.kind === 'yt' ? '유튜브를 틀었어요' : '화면을 공유했어요'}`, `${nameOf(sh.by)} is sharing ${sh.kind === 'photo' ? 'a photo' : sh.kind === 'yt' ? 'a YouTube video' : 'a screen'}`));
    render();
  }
  function endShare(tell) {
    const sh = ui.share; if (!sh) return;
    if (tell) call.broadcast({ t: 'unshare', id: sh.id });
    setShare(null);
  }
  const shareAt = () => Math.max(Date.now(), (ui.share?.at || 0) + 1, yt.at + 1);
  function resendShare(uid) {
    const sh = ui.share; if (!sh || sh.kind === 'yt' || sh.by !== me.uid) return;
    if (sh.kind === 'screen') call.send(uid, { t: 'scr', id: sh.id, at: sh.at });
    else sendPhoto(sh, (m) => call.send(uid, m));
  }
  function sendPhoto(sh, out) { const CH = 16000, n = Math.ceil(sh.url.length / CH); for (let i = 0; i < n; i++) out({ t: 'ph', id: sh.id, at: sh.at, i, n, d: sh.url.slice(i * CH, (i + 1) * CH) }); }
  const shareId = () => Math.random().toString(36).slice(2);
  async function sharePhoto(file) {
    let url;
    try {
      const img = await createImageBitmap(file);
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      url = c.toDataURL('image/jpeg', 0.82);
    } catch { toast(L('이 사진은 열 수 없어요', 'Could not open that image')); return; }
    const sh = { id: shareId(), by: me.uid, kind: 'photo', at: shareAt(), url };
    sendPhoto(sh, (m) => call.broadcast(m));
    setShare(sh);
  }
  async function shareScreen() {
    const id = shareId();
    const ok = await call.startScreen(() => { if (ui.share && ui.share.id === id) endShare(true); }); // 브라우저의 "공유 중지"
    if (!ok) return;
    const sh = { id, by: me.uid, kind: 'screen', at: shareAt() };
    call.broadcast({ t: 'scr', id, at: sh.at });
    setShare(sh);
  }
  function screenOf(u) { return u === me.uid ? call.localScreen : call.peers.get(u)?.screen || null; }
  function renderShare() {
    const sh = sharing() && ui.share.kind !== 'yt' ? ui.share : null;
    shareBox.hidden = !sh;
    if (!sh) { if (sbVid.srcObject) sbVid.srcObject = null; sbImg.removeAttribute('src'); return; }
    const photo = sh.kind === 'photo';
    sbIn.classList.toggle('photo', photo); sbIn.classList.toggle('screen', !photo);
    sbImg.hidden = !photo; sbVid.hidden = photo;
    if (photo) { if (sbImg.getAttribute('src') !== sh.url) sbImg.src = sh.url; if (sbVid.srcObject) sbVid.srcObject = null; }
    else { const s = screenOf(sh.by); if (sbVid.srcObject !== s) { sbVid.srcObject = s; if (s) sbVid.play().catch(() => {}); } sbImg.removeAttribute('src'); }
    const dl = sbIn.querySelector('.sb-dl'); dl.hidden = !photo; if (photo) dl.href = sh.url;
    sbIn.querySelector('.sb-from').textContent = sh.by === me.uid ? L('나', 'You') : nameOf(sh.by);
    fitShare();
  }
  // 패널 = 내용 비율 그대로 남은 자리에 가장 크게(가로 전체 화면·세로 휴대폰 화면 모두 잘리지 않게)
  function fitShare() {
    if (shareBox.hidden) return;
    const photo = sbIn.classList.contains('photo');
    const cw = photo ? sbImg.naturalWidth : sbVid.videoWidth, ch = photo ? sbImg.naturalHeight : sbVid.videoHeight;
    const ar = cw && ch ? cw / ch : 16 / 9;
    const W = shareBox.clientWidth, H = shareBox.clientHeight; if (W <= 0 || H <= 0) return;
    const b = 8; // 테두리 4px × 2
    let w = Math.min(W, (H - b) * ar + b); let h = (w - b) / ar + b;
    if (h > H) { h = H; w = (h - b) * ar + b; }
    sbIn.style.width = `${Math.floor(w)}px`; sbIn.style.height = `${Math.floor(h)}px`;
    sbIn.style.borderRadius = `${Math.round(Math.min(16, Math.min(w, h) * 0.05))}px`;
  }
  for (const [el, ev] of [[sbImg, 'load'], [sbVid, 'loadedmetadata'], [sbVid, 'resize']]) el.addEventListener(ev, () => { renderTiles(); fitShare(); }); // 비율을 알게 되면 캠 크기도 다시
  sbIn.querySelector('.sb-bk').innerHTML = icon('tools'); sbIn.querySelector('.sb-bk').onclick = () => { ui.big = false; plan.U.tool = null; render(); };
  sbIn.querySelector('.sb-z').innerHTML = icon('full') + icon('fullExit'); sbIn.querySelector('.sb-z').onclick = () => setZoom(!ui.zoom);
  sbIn.querySelector('.sb-x').onclick = () => endShare(true);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitShare()).observe(shareBox);

  // ── 설정 ──
  function renderSheet() {
    const sh = $('sheet');
    sh.hidden = !ui.sheet;
    if (!ui.sheet) return;
    const others = people().filter((r) => r.id !== me.uid);
    const html = `<div class="sh-h">${L('설정', 'Settings')}<button class="sh-x" data-s="close">${icon('close')}</button></div>
      <label class="sh-row"><span>${L('소리 크기', 'Volume')}</span><input type="range" min="0" max="1" step="0.05" value="${call.S.master}" data-s="master"></label>
      ${others.map((r) => `<label class="sh-row"><span>${esc(nameOf(r.id))}</span><input type="range" min="0" max="1" step="0.05" value="${call.vols.get(r.id) ?? 1}" data-s="vol" data-u="${esc(r.id)}"></label>`).join('')}
      <div class="sh-row"><span>${L('잡음 줄이기', 'Denoise')}</span><div class="sh-seg">${[L('끄기', 'Off'), L('보통', 'Normal'), L('강하게', 'Strong')].map((t, i) => `<button class="sh-b${call.S.nr === i ? ' on' : ''}" data-s="nr" data-v="${i}">${t}</button>`).join('')}</div></div>
      ${plus.on || (PAID && plus.admin) ? `<div class="sh-row"><span>${L('꾸미기', 'Style')}</span>${plus.on ? `<button class="sh-b" data-s="plus">${L('열기', 'Open')}</button>` : ''}${PAID && plus.admin ? `<button class="sh-b${asFree() ? ' on' : ''}" data-s="free">${L('무료로 보기', 'View as free')}</button>` : ''}</div>` : ''}
      <div class="sh-row"><span>${L('방', 'Room')}</span><code>${esc(room.name || rid)}</code><button class="sh-b" data-s="copy">${L('링크 복사', 'Copy link')}</button></div>
      ${store.safety.ids.length ? `<div class="sh-row"><span>${L('차단한 사람', 'Blocked')}</span><button class="sh-b" data-s="blocked">${store.safety.ids.length} · ${L('관리', 'Manage')}</button></div>` : ''}
      <div class="sh-acts"><button class="sh-b" data-s="new">${L('새 방', 'New room')}</button><button class="sh-b red" data-s="leave">${L('나가기', 'Leave')}</button></div>`;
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
    else if (s === 'copy') { try { await navigator.clipboard.writeText(link); toast(L('초대 링크를 복사했어요', 'Invite link copied')); } catch { prompt(L('초대 링크', 'Invite link'), link); } }
    else if (s === 'new') { if (ui.joined) { await summary(true); await call.leave(); } location.href = roomURL(roomId()); }
    else if (s === 'plus') { ui.sheet = false; renderSheet(); renderPlus(true); }
    else if (s === 'free') asFree(!asFree());
    else if (s === 'blocked') store.safety.openList();
    else if (s === 'leave') goLobby();
  });

  // ── Plus 꾸미기 창: 캠 테두리·입장 소리(내 것), 방 색·배경(이 방 방장일 때) ──
  const pbx = $('plusbox');
  function renderPlus(open) {
    if (open) { pbx.hidden = false; pbx.onclick = (e) => { if (e.target === pbx) { pbx.hidden = true; pbx.innerHTML = ''; } }; }
    if (pbx.hidden) return;
    const LK = myLook(), t = room.theme || {}, on = (x) => (x ? ' on' : '');
    pbx.innerHTML = `<div class="fx-card pl-card"><h3>${L('꾸미기', 'Style')}</h3>
      <h4>${L('캠 테두리', 'Camera frame')}</h4><div class="pl-row wide">${BORDERS.map(([k, n]) => `<button class="pl-bd${k ? ` bd-${k}` : ''}${on(LK.bd === k)}" data-p="bd" data-v="${k}" title="${n}" aria-label="${n}"></button>`).join('')}</div>
      <h4>${L('입장 소리', 'Entrance sound')}</h4><div class="sh-seg">${SOUNDS.map(([k, n]) => `<button class="sh-b${on(LK.snd === k)}" data-p="snd" data-v="${k}">${n}</button>`).join('')}</div>
      ${canEdit() ? `<h4>${L('방 색', 'Room color')}</h4><div class="pl-row wide">${COLORS.map((c) => `<button class="pl-c${on((t.c || '') === c)}" data-p="c" data-v="${c}" style="background:${c || '#999'}" aria-label="${c || L('기본', 'Default')}"></button>`).join('')}</div>
      <h4>${L('방 배경', 'Room background')}</h4><div class="pl-row wide">${BGS.map(([k]) => `<button class="pl-c${on((t.bg || '') === k)}" data-p="bg" data-v="${k}" style="background:${bgCss(k).replace(/(\d+)px \1px/g, (_, n) => `${Math.round(n / 3)}px ${Math.round(n / 3)}px`)}" aria-label="${k || L('기본', 'Default')}"></button>`).join('')}<button class="pl-c up${on(t.bg === 'img')}" data-p="img" aria-label="${L('사진', 'Photo')}" title="${L('사진', 'Photo')}">${icon('image')}</button></div>` : ''}</div>`;
  }
  async function saveTheme(o, img) {
    const th = { c: '', bg: '', v: 0, ...(room.theme || {}), ...o };
    try { if (img) { await store.setBg(rid, img); bgImg.v = th.v; bgImg.img = img; } await store.updateRoom(rid, { theme: th }); room = { ...room, theme: th }; theme(); renderPlus(); }
    catch (e) { console.warn('chill: theme', e?.code || e); toast(L('저장하지 못했어요', "Couldn't save")); }
  }
  pbx.addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    const k = b.dataset.p, v = b.dataset.v;
    if (k === 'bd' || k === 'snd') { setLook({ [k]: v }); if (k === 'snd' && v) sound.enter(v); renderPlus(); }
    else if (k === 'img') $('bgfile').click();
    else saveTheme({ [k]: v });
  });
  $('bgfile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const im = await createImageBitmap(f); let url = '';
      for (const [px, q] of [[1600, 0.78], [1280, 0.7], [960, 0.6]]) { // 규칙: 400KB 까지
        const k = Math.min(1, px / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', q); if (url.length < 400000) break;
      }
      if (url.length >= 400000) throw new Error('big');
      saveTheme({ bg: 'img', v: Date.now() }, url);
    } catch { toast(L('이 사진은 쓸 수 없어요', "Can't use this photo")); }
  };

  // ── 멤버 목록(위 줄 삼선 버튼): 방장은 다른 사람을 내보내거나(Kick, 한 번 더 눌러 확인) 왕관을 넘김(Host) ──
  function renderMem() {
    const el = $('mem');
    el.hidden = !ui.mem;
    if (!ui.mem) return;
    const list = ui.joined ? people() : call.members.slice(), own = ownerOf(list), boss = ui.joined && room.owner === me.uid;
    const html = `<div class="sh-h"><span>${L('멤버', 'Members')} <span style="color:#999;font-weight:600;margin-left:4px">${list.length}</span></span><button class="sh-x" data-m="close">${icon('close')}</button></div>
      ${list.map((r) => `<div class="mm-row">${avatarHTML(r.id, 'sm')}<span class="mm-n"><b>${esc(nameOf(r.id))}</b>${r.id === own ? icon('crown') : ''}${r.id === me.uid ? `<i>${L('나', 'me')}</i>` : ''}</span>${r.id !== me.uid ? `<span class="mm-b">${boss ? `<button class="sh-b" data-m="host" data-u="${esc(r.id)}">${L('방장 주기', 'Host')}</button><button class="sh-b kick${ui.kickAsk === r.id ? ' ask' : ''}" data-m="kick" data-u="${esc(r.id)}">${ui.kickAsk === r.id ? L('내보낼까요?', 'Kick?') : L('내보내기', 'Kick')}</button>` : ''}${fr && fr.state(r.id) !== 'ok' ? `<button class="sh-b" data-m="pal" data-u="${esc(r.id)}">${fr.state(r.id) === 'sent' ? L('요청 보냄', 'Requested') : L('친구 추가', 'Add friend')}</button>` : ''}<button class="sh-b" data-m="report" data-u="${esc(r.id)}" aria-label="${L('신고·차단', 'Report or block')}" title="${L('신고·차단', 'Report or block')}">⋯</button></span>` : ''}</div>`).join('')}`;
    if (el.dataset.k !== html) { el.dataset.k = html; el.innerHTML = html; }
  }
  $('mem').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const m = b.dataset.m, u = b.dataset.u;
    if (m === 'close') { ui.mem = false; renderMem(); return; }
    if (m === 'pal') { who(u); return; }
    if (m === 'report' && u && u !== me.uid) { store.safety.open({ target: u, name: nameOf(u), ref: `room ${rid}`, sample: chat.linesOf(u) }); return; } // 신고·차단: 차단하면 나에게는 그 사람이 안 보이고 안 들림
    if (room.owner !== me.uid || !u || u === me.uid) return;
    if (m === 'host') {
      try { await store.updateRoom(rid, { owner: u }); room = { ...room, owner: u }; toast(L(`이제 ${nameOf(u)} 님이 방장이에요`, `${nameOf(u)} is now the host`)); }
      catch (err) { console.warn('chill: host', err); toast(L('방장을 바꾸지 못했어요', "Couldn't change the host")); }
    } else if (m === 'kick') {
      if (ui.kickAsk !== u) { ui.kickAsk = u; renderMem(); return; }
      ui.kickAsk = null;
      const nm = nameOf(u);
      call.send(u, { t: 'kick' });
      try { await store.kick(rid, u, room.kick); toast(L(`${nm} 님을 내보냈어요`, `${nm} was removed`)); }
      catch (err) { console.warn('chill: kick', err); toast(L('내보내지 못했어요', "Couldn't remove")); }
    }
    paintRoom(); render();
  });

  onPlus(() => { call.setHq(plus.on); fxPlus(plus.on); tellLook(); packs.load(); shown = ''; if (ui.joined) render(); renderSheet(); });
  window.__chill = { chat, plan, yt, looks, booth, get theme() { return room.theme; }, call, games, rid, me, sound, get room() { return room; }, summary }; // 테스트용
  render();
}
