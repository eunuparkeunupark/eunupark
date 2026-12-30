// 집에서도 쓰는 오른쪽 위 버튼: 캡처(C)·감정(E)·댄스(R)·마이크(M)·설정(I)·전체화면(F). 창·버튼은 공원과 같은 것 하나를 집에 있는 동안만 빌려 쓴다(../shared.js).
// 채팅·지도·파티는 집에 혼자라 없다. 마이크도 들을 사람이 없어 아무 데도 보내지 않고, 말하면 내 머리가 커지기만 한다.
import { createPanel } from '../panel.js';
import { createEmote } from '../emote.js';
import { createCapture } from '../capture.js';
import { createSettings, prefs } from '../settings.js';
import { micPref, setMicPref } from '../lobby.js';

const free = { unlock() {}, relock() {} }; // 집은 마우스를 잠그지 않는다

// 마이크 소리 크기(0..1)만 잰다. 나가면 캡처를 닫는다
function createMeter(onFail) {
  const buf = new Uint8Array(512); let ac = null, st = null, an = null, turn = 0;
  function stop() { turn++; st?.getTracks().forEach((t) => t.stop()); st = an = null; }
  async function start() {
    const me = ++turn, AC = window.AudioContext || window.webkitAudioContext; ac ||= AC && new AC(); ac?.resume?.().catch(() => {});
    const get = (id) => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { exact: id } } : {}) } });
    let s; try { s = await get(prefs.micId).catch((e) => { if (prefs.micId) return get(''); throw e; }); } catch { if (me === turn) onFail(); return; }
    if (me !== turn) return s.getTracks().forEach((t) => t.stop()); // 기다리는 동안 껐거나 나갔다
    st = s; if (!ac) return; an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(s).connect(an);
  }
  return { start, stop, dispose() { stop(); ac?.close().catch(() => {}); },
    level() { if (!an) return 0; if (ac.state === 'suspended') ac.resume().catch(() => {}); an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += ((v - 128) / 128) ** 2; return Math.max(0, Math.min(1, (Math.sqrt(s / buf.length) - 0.02) * 9)); } }; // net.js 의 loud 와 같은 식
}

// A: { renderer, render, sound, store, say, canEmote, onEmote, onLobby }
export function createMenu(A) {
  const $ = (id) => document.getElementById(id), back = [], lend = (make, o) => { const [part, give] = make.lend(o); back.push(give); return part; };
  const panel = lend(createPanel, { controls: free });
  const capture = lend(createCapture, { renderer: A.renderer, render: A.render, controls: free, onShot: () => { try { A.sound?.shutter(0, 0, 0); } catch {} } });
  const emote = lend(createEmote, { panel, btn: $('emoBtn'), danceBtn: $('danceBtn'), canUse: A.canEmote, onPick: A.onEmote });
  const settings = lend(createSettings, { root: $('settings'), controls: free, canOpen: () => true, onLobby: A.onLobby, onBlocked: () => A.store.safety?.openList({ lang: 'ko' }) });
  emote.stop();

  const micBtn = $('mic'), paint = (on) => { micBtn.classList.toggle('on', on); micBtn.setAttribute('aria-pressed', String(on)); micBtn.title = on ? 'Mic on (M)' : 'Mic off (M)'; };
  const meter = createMeter(() => { setMicPref(false); paint(false); A.say('마이크를 켤 수 없어요. 브라우저에서 마이크를 허용해 주세요.'); });
  const setMic = (on) => { setMicPref(on); paint(on); on ? meter.start() : meter.stop(); };
  let micId = prefs.micId; paint(micPref()); if (micPref()) meter.start();

  // 버튼에는 로비·공원의 마이크·설정 연결이 이미 붙어 있다: 집에서는 여기서 먼저 받고 멈춘다
  const bar = micBtn.closest('.tr'), onBar = (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur(); if (b !== micBtn && b !== $('setBtn')) return;
    e.preventDefault(); e.stopPropagation(); if (b === micBtn) setMic(!micPref()); else settings.show();
  };
  bar.addEventListener('click', onBar, true);

  let sob = 0, clap = 0;
  return {
    emote, get open() { return panel.isOpen || capture.isOpen || settings.open; },
    // 키: 메뉴가 쓴 것이면 true
    key(e, editing) {
      const c = e.code; if (this.open) { if (settings.open && (c === 'Escape' || c === 'KeyI') && !e.repeat) { e.preventDefault(); settings.close(); } return true; }
      if (e.repeat) return false;
      if (c === 'KeyC') capture.shoot(); else if (c === 'KeyM') setMic(!micPref()); else if (c === 'KeyI') settings.show(); else if (c === 'KeyF') { const f = $('fs'); if (f && !f.hidden) f.click(); }
      else if (c === 'KeyE' && !editing) emote.toggle(); else if (c === 'KeyR' && !editing) emote.toggleDance(); else return false;
      e.preventDefault(); return true;
    },
    get level() { return meter.level(); },
    onPrefs() { if (micId !== prefs.micId) { micId = prefs.micId; if (micPref()) { meter.stop(); meter.start(); } } },
    frame(dt, busy) { // busy: 걷거나 뛰거나 누우면 이모트를 멈춘다
      if (emote.pose && busy) emote.stop(); emote.update(dt);
      try {
        if (emote.pose === 'emo:cry') { if ((sob -= dt) <= 0) { sob = 1.1; A.sound?.sob(0, 0, 0); } } else sob = 0.6;
        if (emote.pose === 'emo:clap') { if ((clap -= dt) <= 0) { clap = 0.26; A.sound?.clap(0, 0, 0); } } else clap = 0.26;
      } catch {}
    },
    dispose() { settings.close(); capture.close(); panel.close(); emote.stop(); meter.dispose(); bar.removeEventListener('click', onBar, true); for (const f of back.reverse()) f(); },
  };
}
