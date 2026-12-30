// 채팅 통화(1대1 목소리·영상). 화면은 body 에 하나만 떠서 다른 화면으로 가도 이어진다. 작게 접으면 채팅하면서 통화.
// 흐름: connect_calls/{a_b} 를 'ring' 으로 만들면 상대 화면에 전화가 뜨고, 받으면 'on', 끊으면(거절·안 받음도) 문서를 지운다.
// 'chill' 이 되면 두 사람 모두 EP Chill 의 그 방으로 옮겨 가 통화를 잇는다. 소리·영상은 P2P(call/engine.js).
import { h, icon, avatarEl, toast } from './ui.js';
import { createCall } from './call/engine.js';
import { pushRing, pushMiss, clearNotice } from './push.js';

const RING_MS = 50_000;    // 이만큼 안 받으면 끊음
const CONNECT_MS = 45_000; // 받은 뒤(또는 통화 중 끊긴 뒤) 이만큼 안 이어지면 끊음
const CHILL = 'https://chill.eunupark.com';
const newId = (n) => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(n))].map((x) => a[x % a.length]).join(''); };

let data = null; let uid = null; let off = null;
let cur = null; // { id, sid, user, kind, mine, st: 'ring'|'on', eng, t0(이어진 때), ui … }
const passed = new Set(); // 거절했거나 놓친 통화(sid): 문서가 늦게 지워져도 다시 울리지 않게
const started = Date.now();

/* ---------- 벨 소리: 거는 쪽은 뚜- , 받는 쪽은 짧은 종소리 ---------- */
let actx = null; let bell = 0;
const wake = () => { try { actx ||= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume().catch(() => {}); } catch { /* 소리 없이 */ } };
addEventListener('pointerdown', wake, { capture: true, once: true });
function tone(f, at, len, vol) {
  if (actx?.state !== 'running') return;
  const o = actx.createOscillator(); const g = actx.createGain(); const t = actx.currentTime + 0.02 + at;
  o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + len + 0.05);
}
const outTone = () => { tone(440, 0, 1, 0.05); tone(480, 0, 1, 0.05); };
const inTone = () => { [659, 784, 988, 784].forEach((f, i) => tone(f, i * 0.18, 0.3, 0.12)); try { navigator.vibrate?.([300, 200, 300]); } catch { /* noop */ } };
function ring(play, every) { stopRing(); play(); bell = setInterval(play, every); }
function stopRing() { clearInterval(bell); bell = 0; try { navigator.vibrate?.(0); } catch { /* noop */ } }

/* ---------- 로그인 동안 걸려 오는 전화를 기다린다 ---------- */
export function startCalls(d, user) {
  if ((user?.id || null) === uid) return;
  off?.(); off = null;
  if (cur) finish();
  data = d; uid = user?.id || null;
  if (uid) listen();
}
function listen() {
  const mineUid = uid; let t = 0;
  const un = data.watchCalls(onDocs, (e) => { console.warn('calls', e); clearTimeout(t); t = setTimeout(() => { if (uid === mineUid) { un(); listen(); } }, 60_000); });
  off = () => { clearTimeout(t); un(); };
}
function onDocs(list) {
  if (cur) {
    const c = cur; const d = list.find((x) => x.id === c.id && x.sid === c.sid);
    if (d) {
      c.seen = true;
      if (d.st === 'on' && c.st === 'ring' && c.mine) accepted();
      else if (d.st !== 'ring' && c.st === 'ring' && !c.mine && !c.busy) finish(); // 내 다른 탭에서 받음
      if (d.st === 'chill' && c.st === 'on' && /^[a-z0-9]{8,24}$/.test(d.room)) toChill(d.room);
    } else if (c.seen && !c.moving) {
      if (c.st === 'ring' && c.mine) toast(`${c.user.name} can’t talk right now.`);
      finish();
    }
  }
  for (const d of list) {
    if (d.mine || d.st !== 'ring' || passed.has(d.sid) || (cur && cur.sid === d.sid)) continue;
    if (cur) { passed.add(d.sid); data.dropCall(d.id).catch(() => {}); continue; } // 통화 중
    if (Date.now() - d.at > RING_MS && d.at < started) continue; // 건 사람이 지우지 못하고 사라진 옛 전화
    incoming(d);
  }
}

/* ---------- 걸기 · 받기 · 끊기 ---------- */
/** 채팅 머리의 전화·영상 버튼. kind 'a' 목소리 · 'v' 영상 */
export async function placeCall(user, kind) {
  if (cur) { if (cur.user.id === user.id) cur.mini(false); else toast('You’re already on a call.'); return; }
  wake();
  const c = open({ id: data.callId(user.id), sid: newId(12), user, kind, mine: true });
  if (!connect(c)) return;
  try { await data.ringCall(user.id, kind, c.sid); } catch (e) {
    console.warn('call', e);
    if (cur === c) { finish(); toast(e.code === 'permission-denied' ? `You can call ${user.name} once they’ve opened this chat.` : 'Couldn’t place the call. Try again.'); }
    return;
  }
  if (cur !== c) { data.dropCall(c.id).catch(() => {}); return; } // 그 사이에 끊음
  c.push = pushRing(c.id);
  try { await c.eng.join({ mic: true, cam: kind === 'v' }); } catch (e) { console.warn('call join', e); if (cur === c) hangUp('Couldn’t place the call. Try again.'); return; }
  if (cur !== c) return;
  if (c.st === 'ring') { ring(outTone, 3000); c.timer = setTimeout(() => { if (cur === c && c.st === 'ring') hangUp('No answer.'); }, RING_MS); }
  c.paint();
}
async function incoming(d) {
  const user = await data.getUserById(d.other).catch(() => null);
  if (cur || passed.has(d.sid) || !user) return;
  if ((await data.myBlocks()).has(user.id) || cur) return;
  const c = open({ id: d.id, sid: d.sid, user, kind: d.kind, mine: false });
  c.seen = true;
  ring(inTone, 2400);
  c.timer = setTimeout(() => { if (cur === c && c.st === 'ring') finish(); }, RING_MS + 5000);
  c.title = document.title; c.flash = setInterval(() => { document.title = document.title === c.title ? `${user.name} is calling` : c.title; }, 1000);
}
async function answer(c, cam) {
  if (c.st !== 'ring' || c.busy) return;
  c.busy = true; wake(); stopRing(); clearTimeout(c.timer);
  clearNotice(c.id);
  if (!connect(c)) return;
  try { await data.answerCall(c.id); c.st = 'on'; c.onAt = Date.now(); await c.eng.join({ mic: true, cam }); } catch (e) {
    console.warn('answer', e); if (cur === c) { finish(); toast('This call has ended.'); } return;
  }
  untitle(c); c.busy = false; c.paint();
}
function accepted() { const c = cur; c.st = 'on'; c.onAt = Date.now(); stopRing(); clearTimeout(c.timer); c.paint(); }
const untitle = (c) => { if (c.flash) { clearInterval(c.flash); c.flash = 0; document.title = c.title; } };

/** 통화 엔진을 만든다(마이크를 못 열면 엔진이 듣기만으로 이어 간다) */
function connect(c) {
  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) { finish(); toast('Calls don’t work in this browser.'); return false; }
  c.eng = createCall({ store: data.callStore(), rid: c.id, onChange: () => { if (cur === c) c.paint(); }, onSpeaking: (s) => c.speak?.(s.has(c.user.id)), onError: (e) => console.warn('call presence', e) });
  c.unMembers = data.watchCallMembers(c.id, (rows) => c.eng.setMembers(rows.filter((r) => r.id === uid || r.id === c.user.id)), (e) => console.warn('call members', e));
  c.paint();
  return true;
}
/** 내가 끊음(거절 포함) */
function hangUp(msg) {
  const c = cur; if (!c) return;
  passed.add(c.sid);
  if (c.st === 'ring' && c.mine) c.push?.then((n) => { if (n) pushMiss(c.id); });
  data.dropCall(c.id).catch((e) => console.warn('hang up', e));
  finish(); if (msg) toast(msg);
}
/** 화면을 닫고 마이크·캠을 끈다. 건 사람이면 채팅에 한 줄 남긴다. */
function finish() {
  const c = cur; if (!c) return Promise.resolve();
  cur = null; stopRing(); clearTimeout(c.timer); clearInterval(c.tick); untitle(c); passed.add(c.sid);
  c.unMembers?.(); c.eng?.destroy(); c.root.remove(); document.body.classList.remove('on-call');
  c.wakeLock?.release?.().catch(() => {});
  if (!c.mine && document.visibilityState === 'visible') clearNotice(c.id);
  if (!c.mine || !c.seen) return Promise.resolve();
  return data.logCall(c.user.id, c.kind, c.t0 ? Math.max(1, (Date.now() - c.t0) / 1000) : 0).catch((e) => console.warn('call log', e));
}

/* ---------- EP Chill 로 옮기기 ---------- */
async function askChill() {
  const c = cur; if (!c || c.st !== 'on' || c.moving) return;
  c.moving = true; c.paint();
  const room = newId(12);
  try { await data.moveCallToChill(c.id, room); } catch (e) { console.warn('chill', e); c.moving = false; if (cur === c) { c.paint(); toast('Couldn’t open EP Chill. Try again.'); } return; }
  toChill(room);
}
let leaving = false;
async function toChill(room) {
  const c = cur; if (!c || leaving) return;
  leaving = true; c.moving = true; c.paint();
  const S = c.eng.S; const m = `${S.mic && !S.noMic ? 1 : 0}${S.cam ? 1 : 0}`;
  await Promise.race([finish(), new Promise((ok) => setTimeout(ok, 1500))]);
  location.href = `${CHILL}/?r=${room}&call=${encodeURIComponent(c.id)}&m=${m}`;
  setTimeout(() => { leaving = false; }, 5000);
}
// 창을 닫거나 새로고침하면 끊는다
addEventListener('pagehide', () => { if (!cur || leaving) return; if (cur.st === 'ring' && !cur.mine) finish(); else hangUp(); }); // 울리는 중이면 다른 탭·기기에서 받을 수 있게 둔다

/* ---------- 화면 ---------- */
const clock = (s) => { const p = (n) => String(n).padStart(2, '0'); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${p(m % 60)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
function open(c) {
  cur = c; c.st = 'ring'; c.t0 = 0;
  const far = h('video', { class: 'cl-far', autoplay: true, playsinline: true, 'aria-label': `${c.user.name}’s video` }); far.muted = true; // 소리는 엔진이 따로 낸다
  const near = h('video', { class: 'cl-near', autoplay: true, playsinline: true, 'aria-label': 'Your video' }); near.muted = true;
  const status = h('span', { class: 'cl-status', role: 'status' });
  const btn = (k, ic, label, run, cls = '') => h('button', { type: 'button', class: `cl-b ${cls}`, 'data-k': k, onClick: run }, h('i', {}, icon(ic)), h('span', {}, label));
  const B = {
    no: btn('no', 'hang', 'Decline', () => hangUp(), 'red'),
    yes: btn('yes', 'phone', 'Answer', () => answer(c, false), 'dark'),
    yesV: btn('yesV', 'video', 'Video', () => answer(c, true), 'dark'),
    mic: btn('mic', 'mic', 'Mic', async () => { if (!(await c.eng.toggleMic())) toast('Allow the microphone in your browser, then try again.'); c.paint(); }),
    cam: btn('cam', 'video', 'Camera', async () => { if (!(await c.eng.toggleCam())) toast('Allow the camera in your browser, then try again.'); c.paint(); }),
    flip: btn('flip', 'flip', 'Flip', () => c.eng.flipCam()),
    chill: btn('chill', 'group', 'EP Chill', askChill),
    end: btn('end', 'hang', 'End', () => hangUp(), 'red'),
  };
  B.chill.title = 'Move this call to EP Chill'; B.chill.setAttribute('aria-label', 'Move this call to EP Chill');
  const bar = h('div', { class: 'cl-bar' }, Object.values(B));
  const small = h('button', { type: 'button', class: 'cl-small', 'aria-label': 'Minimize call', title: 'Minimize call', onClick: (e) => { e.stopPropagation(); c.mini(!c.root.classList.contains('mini')); } }, icon('shrink'));
  c.root = h('section', { class: 'call', role: 'dialog', 'aria-label': `Call with ${c.user.name}` }, far,
    h('div', { class: 'cl-who' }, avatarEl(c.user, 112), h('b', {}, c.user.name), status), near, small, bar);
  const show = (v, s) => { if (v.srcObject !== s) { v.srcObject = s; if (s) v.play().catch(() => {}); } v.hidden = !s; };
  c.mini = (on) => { c.root.classList.toggle('mini', on); small.setAttribute('aria-label', on ? 'Expand call' : 'Minimize call'); small.title = small.getAttribute('aria-label'); };
  c.root.addEventListener('click', (e) => { if (c.root.classList.contains('mini') && !e.target.closest('button')) c.mini(false); });
  c.speak = (on) => c.root.classList.toggle('talk', on);
  c.paint = () => {
    const S = c.eng?.S; const p = c.eng?.peers.get(c.user.id); const live = !!p && c.eng.ready(c.user.id) && p.pc.connectionState === 'connected';
    if (live) { c.lost = 0; if (!c.t0 && c.st === 'on') { c.t0 = Date.now(); c.stay(); } } else if (c.t0 && !c.lost) c.lost = Date.now();
    const track = p?.video?.getVideoTracks()[0];
    show(far, c.st === 'on' && p?.video && !p.away && p.state?.cam && track && !track.muted ? p.video : null);
    show(near, S?.cam ? c.eng.localVideo : null);
    near.classList.toggle('back', S?.face === 'environment');
    c.root.classList.toggle('vid', !far.hidden); c.root.classList.toggle('pre', far.hidden && !near.hidden && c.st === 'ring');
    status.textContent = c.moving ? 'Moving to EP Chill…' : c.st === 'ring' ? (c.mine ? 'Calling…' : `Incoming ${c.kind === 'v' ? 'video' : 'voice'} call`)
      : !c.t0 ? 'Connecting…' : c.lost ? 'Reconnecting…' : p?.state?.mic === false ? `${clock(Math.floor((Date.now() - c.t0) / 1000))} · muted` : clock(Math.floor((Date.now() - c.t0) / 1000));
    const ask = c.st === 'ring' && !c.mine;
    B.no.hidden = B.yes.hidden = !ask; B.yesV.hidden = !ask || c.kind !== 'v';
    B.mic.hidden = B.cam.hidden = B.end.hidden = ask; B.flip.hidden = ask || !S?.cam || !matchMedia('(pointer: coarse)').matches; B.chill.hidden = c.st !== 'on';
    small.hidden = ask; for (const x of [B.mic, B.cam]) x.disabled = !S?.joined; B.chill.disabled = !c.t0 || !!c.moving; B.no.disabled = B.yes.disabled = B.yesV.disabled = !!c.busy;
    const set = (b, on, ic, label) => { if (b.dataset.on === String(on)) return; b.dataset.on = String(on); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', label); b.querySelector('i').replaceChildren(icon(ic)); };
    const mic = !!S && S.mic && !S.noMic; set(B.mic, mic, mic ? 'mic' : 'micOff', mic ? 'Mute' : 'Unmute');
    set(B.cam, !!S?.cam, S?.cam ? 'video' : 'videoOff', S?.cam ? 'Turn camera off' : 'Turn camera on');
  };
  // 통화하는 동안 화면이 꺼지면 브라우저가 멈춰 끊긴다
  c.stay = async () => { try { c.wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* noop */ } };
  c.tick = setInterval(() => {
    c.paint();
    if (c.st !== 'on' || c.moving) return;
    if (Date.now() - (c.t0 ? c.lost || Date.now() : c.onAt) > CONNECT_MS) hangUp(c.t0 ? 'The connection was lost.' : 'Couldn’t connect the call.');
  }, 1000);
  document.body.append(c.root); document.body.classList.add('on-call');
  c.paint();
  return c;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && cur?.t0) cur.stay(); });
