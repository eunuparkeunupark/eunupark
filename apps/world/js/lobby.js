// 입장 로비: 밤 분수 광장을 배경으로 제목·이름 칸·내 캐릭터(진짜 3D)·캐릭터 수정·입장.
// 로비 동안에는 네트워크를 열지 않는다(main.js 가 입장한 뒤에 net 을 만든다). 캐릭터 수정은 lookui.js.
// 이름·꾸미기는 이 브라우저에 남긴다(localStorage epw.name / epw.look).
import * as THREE from 'three';
import { tick as dayTick } from './daytime.js';
import { envScale, drainLazy } from './gfx.js';
import { windowsLit } from './facade.js';
import { encode, decode, normLook } from './look.js';
import { createLookUI } from './lookui.js';
import { liveTracker } from './net.js';

const KN = 'epw.name', KL = 'epw.look', KM = 'epw.mic';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
export const savedLook = () => decode(ls.get(KL));
// 마이크: 처음부터 켠 상태(끈 적이 있으면 그대로 끔)
// 처음엔 PC 는 마이크 켬, 휴대폰·태블릿은 끔(마이크를 열면 OS 가 통화 소리 모드로 바꿔 볼륨이 통화 볼륨이 됨). 한 번 고르면 그 값
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const micPref = () => { const v = ls.get(KM); return v == null || v === '' ? !TOUCH : v !== '0'; };
export const setMicPref = (on) => ls.set(KM, on ? '1' : '0');
export const savedName = () => { const n = (ls.get(KN) || '').trim(); return n ? n.slice(0, 16) : null; };

export function runLobby(A) {
  const { renderer, scene, camera, gfx, mine, map, water, me, resize, hands, store, drawPeople, sound, prep, streamer } = A; // A.city·A.street 는 로비 동안 지어진다(main.js jobs): 그때그때 읽음
  const root = document.getElementById('lobby');
  const de = document.documentElement;
  if (!root || /[?&]enter\b/.test(location.search)) return Promise.resolve();
  de.classList.add('lobby'); root.hidden = false;
  // BGM 은 로비부터. 브라우저가 소리 자동 재생을 막으면 첫 클릭·키에서 시작한다(sound.js 의 wake)
  try { sound && sound.startBgm(); } catch {}
  // 왼쪽 위: 지금 공원에 있는 사람(presence 행, 35초 안에 갱신한 사람만)
  const pEl = document.getElementById('people');
  let unPlayers = null;
  if (store && drawPeople) {
    const live = liveTracker();
    let last = [];
    const paint = (rows) => {
      last = rows;
      const alive = live(rows);
      const list = rows.filter((r) => r.id !== me.uid && !r.iv && alive(r)).map((r) => ({ uid: r.id, name: r.name || 'Guest', handle: r.handle, look: r.look })).sort((a, b) => a.name.localeCompare(b.name));
      pEl.dataset.n = String(list.length);
      drawPeople(list, false);
    };
    const un = store.players(paint), tick = setInterval(() => paint(last), 5000);
    unPlayers = () => { clearInterval(tick); un && un(); };
  }
  // 마이크(기본 켬): 켜져 있으면 지금 권한을 받아 둔다. 입장하면 main.js 가 이 값대로 켠다
  const micBtn = document.getElementById('mic');
  const paintMic = () => { const on = micPref(); micBtn.classList.toggle('on', on); micBtn.setAttribute('aria-pressed', String(on)); micBtn.title = on ? 'Mic on (M)' : 'Mic off (M)'; };
  const askMic = () => navigator.mediaDevices?.getUserMedia?.({ audio: true }).then((s) => { s.getTracks().forEach((t) => t.stop()); }).catch(() => { setMicPref(false); paintMic(); });
  const toggleMic = () => { setMicPref(!micPref()); paintMic(); if (micPref()) askMic(); };
  const onMicClick = (e) => { e.preventDefault(); toggleMic(); };
  micBtn.addEventListener('click', onMicClick); paintMic();
  if (micPref()) askMic();
  // 전체화면: 로비가 뜨자마자 시도하고(브라우저가 사용자 입력 없이는 막으므로) 로비의 첫 클릭·터치·키에서 한 번 더
  const fsReq = de.requestFullscreen || de.webkitRequestFullscreen;
  const goFs = () => {
    if (!fsReq || document.fullscreenElement || document.webkitFullscreenElement) return;
    try { const r = fsReq.call(de); r && r.catch && r.catch(() => {}); } catch {}
  };
  const onFirst = (e) => { removeEventListener('pointerdown', onFirst, true); removeEventListener('keydown', onFirst, true); if (!e.target?.closest?.('#fs,#lb2D')) goFs(); }; // 전체화면 버튼을 눌렀으면 그 버튼이 처리, 2D 로 가는 중이면 안 함
  addEventListener('pointerdown', onFirst, true); addEventListener('keydown', onFirst, true);
  goFs();
  const nameIn = root.querySelector('#lbName'), editor = root.querySelector('#lbEditor');
  nameIn.value = savedName() || ''; // 처음이면 비워 두고 회색 '이름 입력'
  // 2D 스위치(light/): 링크라 그대로 넘어가고, 치던 이름만 남긴다(2D 도 epw.name·epw.mic 을 읽음)
  root.querySelector('#lb2D').addEventListener('click', () => { const n = nameIn.value.trim().slice(0, 16); if (n) ls.set(KN, n); });
  let look = { ...mine.look };
  const ui = createLookUI({ root: root.querySelector('.lk-panel'), get: () => look, set: (l) => { look = l; mine.setLook(l); ls.set(KL, encode(l)); } });
  let editing = false, home = false; // home = 집에 가 있는 동안(js/home/home.js 가 같은 캔버스를 쓴다)
  const setEdit = (v) => { editing = v; editor.hidden = !v; root.classList.toggle('editing', v); if (v) ui.render(); };
  root.querySelector('#lbEdit').addEventListener('click', () => setEdit(true));
  root.querySelector('#lbBack').addEventListener('click', () => setEdit(false));
  // 초기화: 아무것도 없는 상태(빡빡이·상의·하의·외투·수염·장신구 없음). 색은 그대로
  root.querySelector('#lbReset').addEventListener('click', () => {
    const l = normLook({ ...look, hs: 0, top: 4, bot: 2, ow: 0, bd: 0, ew: 0, ch: 0, wt: 0 });
    look = l; mine.setLook(l); ls.set(KL, encode(l)); ui.render();
  });

  // 캐릭터: 분수 앞에 정면으로. 끌면 돌린다
  const FT = map.fountain, ax = FT.x, az = FT.z + 7.2;
  let spin = 0, drag = null;
  const canvas = renderer.domElement;
  const onDown = (e) => { if (!home) drag = { x: e.clientX, s: spin }; };
  const onMove = (e) => { if (drag) spin = drag.s + (e.clientX - drag.x) * 0.012; };
  const onUp = () => { drag = null; };
  canvas.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
  mine.label.style.display = 'none'; if (hands) hands.group.visible = false;

  return new Promise((resolve) => {
    let done = false, last = performance.now(), t = 0, envK = null, camK = 0;
    const tgt = new THREE.Vector3();
    const keepName = () => { const n = nameIn.value.trim().replace(/\s+/g, ' ').slice(0, 16); if (n) { me.name = n; ls.set(KN, n); mine.setName(n); } };
    function go() {
      if (done) return;
      keepName(); ls.set(KL, encode(look));
      done = true;
    }
    root.querySelector('#lbGo').addEventListener('click', go);
    nameIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } });
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    const onKey = (e) => {
      if (home || document.activeElement === nameIn || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' && !editing) go();
      else if ((e.key === 'm' || e.key === 'M') && !e.repeat) toggleMic();
    };
    addEventListener('keydown', onKey);

    // 집으로 가기: 내 집 / 남의 집 고르는 창(home/door.js). 구글로 로그인한 회원만(저장·보기도 firestore.rules 가 막는다). 코드는 처음 갈 때 받는다
    const homeBtn = root.querySelector('#lbHome'), msg = root.querySelector('#lbMsg'); let msgT = 0, shut = null;
    const tell = (s) => { msg.textContent = s; msg.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => { msg.hidden = true; }, 3200); };
    homeBtn.addEventListener('click', async () => {
      if (home || done || shut) return; homeBtn.disabled = true; nameIn.blur();
      try {
        const [D, W] = await Promise.all([import('./home/door.js'), import('./home/who.js')]);
        if (!W.canHome(store, me)) tell(W.GUEST);
        else { await D.css(); keepName(); shut = D.sheet(D.doorCard({ store, me, look: () => encode(look), go: goHome }), () => { shut = null; }); }
      } catch (e) { console.warn('world: door', e); tell('집을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
      homeBtn.disabled = false;
    });
    async function goHome(visit) {
      if (home || done) return; shut?.(); homeBtn.disabled = true; homeBtn.textContent = '가는 중…'; let to = '';
      try { const { runHome } = await import('./home/home.js'); home = true; drag = null; to = await runHome({ renderer, scene, camera, gfx, mine, me, store, sound, prep, streamer, map, visit }); }
      catch (e) { console.warn('world: home', e); document.documentElement.classList.remove('home'); document.getElementById('home')?.remove(); tell('집을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
      homeBtn.disabled = false; homeBtn.textContent = '집으로 가기';
      paintMic(); if (home) { home = false; resize(); last = performance.now(); requestAnimationFrame(frame); }
      if (to === 'park') go();
    }

    let skip = 0;
    function frame(now) {
      if (home) return; // 집에서 나오면 다시 시작
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      // 입장을 눌렀는데 꼭 필요한 것을 아직 짓는 중(main.js coreP): 버튼에 진행률을 보이며 기다린다
      if (done && prep && !prep.done) {
        const b = root.querySelector('#lbGo'); b.disabled = true; b.textContent = `준비 중 ${Math.round(prep.p * 100)}%`;
        prep.hurry = true; if ((skip = (skip + 1) % 4)) { requestAnimationFrame(frame); return; } // 기다리는 동안은 배경을 네 번에 한 번만 그리고 짓기에 힘을 쓴다
      } else if (done) {
        canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('keydown', onKey);
        micBtn.removeEventListener('click', onMicClick); if (unPlayers) try { unPlayers(); } catch {}
        delete pEl.dataset.n;
        removeEventListener('pointerdown', onFirst, true); removeEventListener('keydown', onFirst, true);
        root.hidden = true; de.classList.remove('lobby'); camera.clearViewOffset(); resize(); mine.label.style.display = '';
        resolve(); return;
      }
      const sway = Math.sin(t * 0.18) * 0.22;
      camK += ((editing ? 1 : 0) - camK) * Math.min(1, dt * 5);
      const dist = 3.7 - camK * 1.1, h = 1.55 - camK * 0.45;
      camera.position.set(ax + Math.sin(sway) * dist, h, az + Math.cos(sway) * dist);
      tgt.set(ax, 1.55 - camK * 0.6, az); camera.lookAt(tgt);
      // 수정 화면: 캐릭터가 왼쪽(세로 화면이면 위쪽)에 오도록 보이는 영역을 민다
      const W = innerWidth, H = innerHeight;
      if (camK > 0.01) { if (W >= H) camera.setViewOffset(W, H, W * 0.21 * camK, 0, W, H); else camera.setViewOffset(W, H, 0, H * 0.2 * camK, W, H); }
      else camera.clearViewOffset();
      mine.g.position.set(ax, 0, az); mine.g.rotation.y = sway + spin;
      mine.update(dt, { moving: false, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 });
      const N = dayTick();
      gfx.setTime(N.h);
      if (Math.abs((envK ?? -1) - N.night) > 0.03) { envK = N.night; envScale(scene, 1 - N.night * 0.8); windowsLit(N.lamp); A.city?.carNight(N.lamp); }
      map.night(N, ax, az, t);
      map.update(t, dt, [{ x: ax, z: az }]);
      gfx.follow(ax, az - 4); gfx.sky(camera);
      water.update(dt, camera); A.city?.update(t, dt); A.street?.update(t, dt, camera);
      if (prep?.done && !editing) drainLazy(3, renderer); // 공원을 다 지었으면 로비에 있는 동안 건물 안 텍스처를 미리 그려 올린다(들어간 뒤 끊기지 않게)
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
