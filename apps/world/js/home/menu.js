// 집에서도 쓰는 오른쪽 위 버튼: 캡처(C)·감정(E)·댄스(R)·마이크(M)·설정(I)·전체화면(F). 창·버튼은 공원과 같은 것 하나를 집에 있는 동안만 빌려 쓴다(../shared.js).
// 지도·파티는 집에 없고, 채팅 버튼(터치)은 같이 있는 사람이 있을 때만 보인다. 마이크는 집의 연결(meet.js)로 같이 있는 사람에게만 간다.
import { createPanel } from '../panel.js';
import { createEmote } from '../emote.js';
import { createCapture } from '../capture.js';
import { createSettings } from '../settings.js';
import { micPref, setMicPref } from '../lobby.js';

const free = { unlock() {}, relock() {} }; // 집은 마우스를 잠그지 않는다

// A: { renderer, render, sound, store, say, canEmote, onEmote, onLobby, meet }
export function createMenu(A) {
  const $ = (id) => document.getElementById(id), back = [], lend = (make, o) => { const [part, give] = make.lend(o); back.push(give); return part; };
  const panel = lend(createPanel, { controls: free });
  const capture = lend(createCapture, { renderer: A.renderer, render: A.render, controls: free, onShot: () => { try { A.sound?.shutter(0, 0, 0); } catch {} A.meet.net.broadcast({ t: 'snap' }); } });
  const emote = lend(createEmote, { panel, btn: $('emoBtn'), danceBtn: $('danceBtn'), canUse: A.canEmote, onPick: A.onEmote });
  const settings = lend(createSettings, { root: $('settings'), controls: free, canOpen: () => true, onLobby: A.onLobby, onBlocked: () => A.store.safety?.openList({ lang: 'ko' }) });
  emote.stop();

  const micBtn = $('mic'), paint = (on) => { micBtn.classList.toggle('on', on); micBtn.setAttribute('aria-pressed', String(on)); micBtn.title = on ? 'Mic on (M)' : 'Mic off (M)'; };
  // 켜고 끄기는 차례로(허락을 기다리는 동안 다시 누르면 마지막에 누른 대로)
  const net = A.meet.net; let job = Promise.resolve(), gone = false;
  const wire = (on) => { job = job.then(async () => { if (gone || micPref() !== on) return; if (!await net.setMic(on) && on && !gone && micPref()) { setMicPref(false); paint(false); A.say('마이크를 켤 수 없어요. 브라우저에서 마이크를 허용해 주세요.'); } }).catch((e) => console.warn('world home: mic', e)); };
  const setMic = (on) => { setMicPref(on); paint(on); wire(on); };
  paint(micPref()); if (micPref()) wire(true);

  // 버튼에는 로비·공원의 마이크·설정 연결이 이미 붙어 있다: 집에서는 여기서 먼저 받고 멈춘다
  const bar = micBtn.closest('.tr'), onBar = (e) => {
    const b = e.target.closest('button'); if (!b) return; b.blur(); if (b !== micBtn && b !== $('setBtn') && b !== $('chatBtn')) return;
    e.preventDefault(); e.stopPropagation(); if (b === micBtn) setMic(!micPref()); else if (b === $('chatBtn')) A.meet.chat.toggle(); else settings.show();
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
    frame(dt, busy) { // busy: 걷거나 뛰거나 누우면 이모트를 멈춘다
      if (emote.pose && busy) emote.stop(); emote.update(dt);
      try {
        if (emote.pose === 'emo:cry') { if ((sob -= dt) <= 0) { sob = 1.1; A.sound?.sob(0, 0, 0); } } else sob = 0.6;
        if (emote.pose === 'emo:clap') { if ((clap -= dt) <= 0) { clap = 0.26; A.sound?.clap(0, 0, 0); } } else clap = 0.26;
      } catch {}
    },
    dispose() { settings.close(); capture.close(); panel.close(); emote.stop(); gone = true; bar.removeEventListener('click', onBar, true); for (const f of back.reverse()) f(); },
  };
}
