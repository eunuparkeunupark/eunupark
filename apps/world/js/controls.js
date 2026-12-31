// 입력: 키보드·마우스(PC)와 조이스틱·버튼·드래그(모바일)를 한 모양으로 모은다.
// PC: WASD/화살표 이동, 마우스 시점(클릭하면 포인터 락, 마인크래프트처럼 마우스만 움직여도 돈다. Esc 로 풀림), 클릭 Hit(농구에서는 누르고 있다가 놓으면 슛), Q/E 크로스오버·훅, Space 점프, Shift 앉기(복싱에서는 누르고 있으면 가드), Tab 시점 전환(뒤 → 앞 → 1인칭), C 박수(콘서트장), M 마이크, N 지도, F 전체화면, Enter 채팅(I 는 설정 창, settings.js).
import { prefs } from './settings.js';
// 한글 입력 상태에서는 e.key 가 'ㅔ'·'Process' 로 와서 단축키(P·WASD·E…)가 안 먹는다: 입력칸이 아니면 물리 키(e.code) 글자로 바꿔 둔다(모든 keydown/keyup 처리기가 같은 이벤트 객체를 봄)
const fixKey = (e) => {
  const m = /^Key([A-Z])$/.exec(e.code || ''); if (!m || /^[a-z]$/i.test(e.key)) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || e.target?.isContentEditable) return;
  try { Object.defineProperty(e, 'key', { value: e.shiftKey ? m[1] : m[1].toLowerCase() }); } catch { /* */ }
};
addEventListener('keydown', fixKey, true); addEventListener('keyup', fixKey, true);
export function createControls({ canvas, touchRoot, on }) {
  const keys = new Set();
  const I = { mx: 0, mz: 0, yaw: 0, pitch: 0, typing: false, touch: false, locked: false, px: -1, py: -1 }; // px·py: 마지막 포인터 자리(책상 게임 조준)
  const SENS = 0.0024;
  const lockable = !!canvas.requestPointerLock;
  document.addEventListener('pointerlockchange', () => { I.locked = document.pointerLockElement === canvas; document.documentElement.classList.toggle('locked', I.locked); if (I.locked && api) api.wasLocked = false; });
  document.addEventListener('mousemove', (e) => { if (!I.locked) return; const k = SENS * prefs.sens; I.yaw -= (e.movementX || 0) * k; I.pitch -= (e.movementY || 0) * k * (prefs.invY ? -1 : 1); });
  const fire = (name) => on[name] && on[name]();

  const isTyping = () => I.typing || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  addEventListener('keydown', (e) => {
    if (api.off) return;
    if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat && !isTyping()) fire('view'); return; } // 시점 전환
    if (isTyping()) return;
    if (e.key === 'Alt') { e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.repeat) { keys.add(k); return; }
    keys.add(k);
    if (k === ' ') { e.preventDefault(); on.jump && on.jump('key'); }
    else if (k === 'f') fire('fullscreen');
    else if (k === 'q') fire('crossL');
    else if (k === 'e') fire('crossR');
    else if (k === 'Shift') fire('sit');
    else if (k === 'c') fire('snap');
    else if (k === 'r') fire('dance');
    else if (k === 'm') fire('mic');
    else if (k === 'n') fire('map');
    else if (k === 'Enter') { e.preventDefault(); fire('chat'); }
    else if (k.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => {
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    keys.delete(k);
    if (k === 'Shift') fire('sitUp');
    if (e.key === 'Alt') e.preventDefault();
  }, true); // 먼저(capture) 받는다: 창·책이 keyup 을 막아도 눌린 키가 남아 혼자 걷지 않게
  addEventListener('blur', () => keys.clear());
  addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); });

  // 마우스/손가락 드래그로 시점. 거의 안 움직인 클릭은 Hit(마우스만).
  const drags = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    if (api.off) return;
    I.px = e.clientX; I.py = e.clientY;
    const tch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (tch && I.touch && e.clientX < innerWidth * 0.4 && !(on.noJoy && on.noJoy())) return; // 왼쪽은 조이스틱 자리(책상 게임 중엔 판을 톡 할 수 있게 비움)
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, btn: e.button, type: tch ? 'touch' : e.pointerType });
    try { canvas.setPointerCapture?.(e.pointerId); } catch {}
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (e.pointerType === 'mouse' && !I.locked && lockable && !I.touch && !(on.noLock && on.noLock())) { // 책상 게임 중에는 잠그지 않고 누른 자리를 조준(끌면 둘러보기) // 첫 클릭은 마우스 잠금만(Hit 아님)
      drags.get(e.pointerId).lockClick = true;
      try { const r = canvas.requestPointerLock(); r && r.catch && r.catch(() => {}); } catch {}
      return;
    }
    if (e.pointerType === 'mouse' && e.button === 0) on.press && on.press('mouse', e.altKey);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!I.locked) { I.px = e.clientX; I.py = e.clientY; }
    const d = drags.get(e.pointerId); if (!d || I.locked) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > (d.type === 'touch' ? 12 : 6)) { d.moved = true; if (d.type === 'mouse' && d.btn === 0) on.cancel && on.cancel('mouse'); }
    if (!d.moved) return;
    const k = d.type === 'touch' ? 0.006 : 0.0045;
    I.yaw -= dx * k * prefs.sens; I.pitch -= dy * k * prefs.sens * (prefs.invY ? -1 : 1);
  });
  const end = (e) => {
    const d = drags.get(e.pointerId); if (!d) return;
    drags.delete(e.pointerId);
    if (d.lockClick) return;
    if (d.type === 'touch' && !d.moved && on.tap) on.tap(d.sx, d.sy); // 손가락으로 톡: 책상 게임 물건 고르기
    if (d.type === 'mouse' && d.btn === 0) on.release && on.release('mouse', d.moved);
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ── 모바일 ──
  const joy = touchRoot.querySelector('.joy'), knob = touchRoot.querySelector('.knob');
  const J = { id: null, cx: 0, cy: 0, x: 0, y: 0 };
  const R = () => joy.getBoundingClientRect().width * 0.36;
  joy.addEventListener('pointerdown', (e) => {
    e.preventDefault(); const r = joy.getBoundingClientRect();
    J.id = e.pointerId; J.cx = r.left + r.width / 2; J.cy = r.top + r.height / 2; joy.setPointerCapture(e.pointerId); moveJoy(e);
  });
  const moveJoy = (e) => {
    if (e.pointerId !== J.id) return;
    let dx = e.clientX - J.cx, dy = e.clientY - J.cy; const r = R(), d = Math.hypot(dx, dy);
    if (d > r) { dx *= r / d; dy *= r / d; }
    J.x = dx / r; J.y = dy / r; knob.style.transform = `translate(${dx}px,${dy}px)`;
  };
  joy.addEventListener('pointermove', moveJoy);
  const joyEnd = (e) => { if (e.pointerId !== J.id) return; J.id = null; J.x = J.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', joyEnd); joy.addEventListener('pointercancel', joyEnd);
  for (const b of touchRoot.querySelectorAll('[data-act]')) {
    const act = b.dataset.act;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (act === 'hit') on.press && on.press('touch'); else if (act === 'jump') on.jump && on.jump('touch'); else fire(act); });
    if (act === 'hit' || act === 'sit') {
      let down = false; b.addEventListener('pointerdown', () => (down = true));
      const up = (e) => { e.preventDefault(); if (!down) return; down = false; if (act === 'hit') on.release && on.release('touch', false); else fire('sitUp'); };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    }
  }
  const setTouch = (v) => { I.touch = v; document.documentElement.classList.toggle('touch', v); };
  setTouch(matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch'));
  addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !I.touch) setTouch(true); }, true);

  const api = {
    I, unlocking: false, off: false, // off: 집에 가 있는 동안 공원 조작을 멈춘다
    held: (k) => keys.has(k),
    // 클릭 창(콘서트 메뉴·설정·채팅)을 닫을 때: 그 클릭·키 안에서 바로 다시 마우스를 잠근다(가운데 + 조준으로)
    relock() { const was = api.wasLocked; api.wasLocked = false; if (!was || I.locked || !lockable || I.touch || (on.noLock && on.noLock())) return; try { const r = canvas.requestPointerLock(); r && r.catch && r.catch(() => {}); } catch {} },
    wasLocked: false, // 창을 열 때 잠겨 있었나(닫을 때 다시 잠글지)
    unlock() { api.wasLocked = I.locked; if (I.locked) { api.unlocking = true; document.exitPointerLock(); setTimeout(() => { api.unlocking = false; }, 400); } },
    // 이동 입력(-1..1): mx 오른쪽, mz 앞
    read() {
      let mx = 0, mz = 0;
      if (!isTyping()) {
        if (keys.has('w') || keys.has('ArrowUp')) mz += 1;
        if (keys.has('s') || keys.has('ArrowDown')) mz -= 1;
        if (keys.has('d') || keys.has('ArrowRight')) mx += 1;
        if (keys.has('a') || keys.has('ArrowLeft')) mx -= 1;
      }
      if (J.id !== null) { mx = J.x; mz = -J.y; }
      const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
      I.mx = mx; I.mz = mz;
      const yaw = I.yaw, pitch = I.pitch; I.yaw = 0; I.pitch = 0;
      return { mx, mz, yaw, pitch };
    },
  };
  return api;
}
