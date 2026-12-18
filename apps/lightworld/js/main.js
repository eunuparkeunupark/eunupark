// Light World: 흰 바탕에 회색 점·점선만 있는 2D 맵(MAP_W×MAP_H px, 끝에서 멈춤).
// WASD/화살표로 움직이고, 가까운 사람 목소리가 들리고(net.js hearK), 채팅하면 머리 위 말풍선, 말하면 머리가 커진다.
// start(store): index.html 이 로그인(또는 손님·로컬 데모) 뒤 부른다. store 는 store-fire.js / store-local.js.
import { createNet, sample } from './net.js';
import { createChat } from './chat.js';

export const MAP_W = 3000, MAP_H = 2000, CELL = 75;
const SPEED = 260; // px/s
const BUBBLE_MS = 5000;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const touch = matchMedia('(pointer: coarse)').matches;

export function start(store) {
  const me = store.me;
  const cv = $('stage'), g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  };
  resize(); addEventListener('resize', resize);

  // 나
  const P = { x: MAP_W / 2 + (Math.random() - 0.5) * 400, z: MAP_H / 2 + (Math.random() - 0.5) * 300, ry: Math.PI / 2, moving: false, walk: 0, talk: 0 };
  const cam = { x: P.x, z: P.z };
  let net = null, chat = null, entered = false;

  // ── 그리기 ──
  // 카메라 확대: 화면 1px = 맵 1/ZOOM px. VW·VH = 화면에 보이는 맵 크기
  const zoomOf = () => (W < 600 ? 1.25 : W < 1100 ? 1.45 : 1.6);
  let ZOOM = zoomOf(), VW = W / ZOOM, VH = H / ZOOM;
  function camClamp() {
    // 맵 끝에서 카메라가 멈춘다(맵 밖은 보이지 않음). 화면이 맵보다 큰 축만 가운데
    cam.x = VW >= MAP_W ? MAP_W / 2 : clamp(P.x, VW / 2, MAP_W - VW / 2);
    cam.z = VH >= MAP_H ? MAP_H / 2 : clamp(P.z, VH / 2, MAP_H - VH / 2);
  }
  function drawGrid(ox, oz) {
    g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, VW, VH);
    const x0 = Math.max(0, Math.floor(ox / CELL)), x1 = Math.min(MAP_W / CELL | 0, Math.ceil((ox + VW) / CELL));
    const z0 = Math.max(0, Math.floor(oz / CELL)), z1 = Math.min(MAP_H / CELL | 0, Math.ceil((oz + VH) / CELL));
    // 점선: 점과 점 사이
    g.strokeStyle = '#dedede'; g.lineWidth = 1; g.setLineDash([4, 6]); g.lineDashOffset = -12;
    g.beginPath();
    for (let i = x0; i <= x1; i++) { const x = Math.round(i * CELL - ox) + 0.5; g.moveTo(x, Math.max(0, -oz)); g.lineTo(x, Math.min(VH, MAP_H - oz)); }
    for (let j = z0; j <= z1; j++) { const z = Math.round(j * CELL - oz) + 0.5; g.moveTo(Math.max(0, -ox), z); g.lineTo(Math.min(VW, MAP_W - ox), z); }
    g.stroke(); g.setLineDash([]);
    // 점: 교차점
    g.fillStyle = '#c9c9c9';
    g.beginPath();
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const x = i * CELL - ox, z = j * CELL - oz; g.moveTo(x + 2.6, z); g.arc(x, z, 2.6, 0, Math.PI * 2); }
    g.fill();
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  // 캐릭터 한 명: (x, z) 가 발. 닌텐도 Wii·Frutiger Aero 느낌의 반짝이는 흰 플라스틱:
  // 밝은 흰색 바탕 + 차가운 하늘빛 가장자리 + 위쪽 큰 광택 + 가장자리 반사광(rim). 몸통은 위·아래 타원 단면이 있는 종 모양 원통. talk 0..1 이면 머리가 커진다
  function gloss(cx, cy, rx, ry, a) { // 위에서 아래로 사라지는 흰 광택 타원
    const gr = g.createLinearGradient(0, cy - ry, 0, cy + ry);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
  }
  function drawChar(x, z, o) {
    const bob = o.moving ? Math.abs(Math.sin(o.walk * 9)) * 4 : 0;
    const headR = 21 * (1 + 0.38 * o.talk);
    // 바닥 그림자: 차가운 하늘빛 회색, 흐릿하게
    const sr = 24 - bob * 0.8;
    const sh = g.createRadialGradient(x, z + 2, 1, x, z + 2, sr);
    sh.addColorStop(0, 'rgba(90,130,170,0.22)'); sh.addColorStop(1, 'rgba(90,130,170,0)');
    g.fillStyle = sh; g.beginPath(); g.ellipse(x, z + 2, sr, 7, 0, 0, Math.PI * 2); g.fill();
    const y = z - bob;
    // ── 몸통: 종 모양 원통(위 반지름 12, 아래 19, 단면 타원) ──
    const tr = 12, br = 19, bt = y - 38, tE = 4, bE = 6;
    g.save();
    g.shadowColor = 'rgba(70,110,150,0.18)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
    g.beginPath();
    g.ellipse(x, bt, tr, tE, 0, Math.PI, 0);                                   // 윗면 뒤쪽 테두리
    g.bezierCurveTo(x + tr + 1, bt + 14, x + br, y - 16, x + br, y - bE);      // 오른쪽 옆선(살짝 부풂)
    g.ellipse(x, y - bE, br, bE, 0, 0, Math.PI);                                // 아랫면 앞쪽
    g.bezierCurveTo(x - br, y - 16, x - tr - 1, bt + 14, x - tr, bt);         // 왼쪽 옆선
    g.closePath();
    const body = g.createLinearGradient(x - br, 0, x + br, 0);                   // 원통 음영: 가장자리 하늘빛 → 가운데 흰색
    body.addColorStop(0, '#d6e6f4'); body.addColorStop(0.12, '#eef5fb'); body.addColorStop(0.38, '#ffffff'); body.addColorStop(0.7, '#f4f8fc'); body.addColorStop(0.92, '#dbe8f4'); body.addColorStop(1, '#eaf3fb');
    g.fillStyle = body; g.fill();
    g.restore();
    g.save(); g.clip();
    const fall = g.createLinearGradient(0, bt, 0, y);                         // 아래쪽 살짝 푸른 반사
    fall.addColorStop(0, 'rgba(255,255,255,0)'); fall.addColorStop(0.7, 'rgba(200,222,242,0.0)'); fall.addColorStop(1, 'rgba(170,205,235,0.45)');
    g.fillStyle = fall; g.fillRect(x - br - 2, bt - 6, br * 2 + 4, y - bt + 8);
    // 세로 광택 띠(왼쪽)
    const st = g.createLinearGradient(x - br * 0.55, 0, x - br * 0.15, 0);
    st.addColorStop(0, 'rgba(255,255,255,0)'); st.addColorStop(0.5, 'rgba(255,255,255,0.95)'); st.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = st; g.fillRect(x - br * 0.6, bt + 3, br * 0.5, y - bt - 9);
    g.restore();
    // 윗면(어깨): 밝은 타원 + 가장자리 하늘빛 선
    const capG = g.createLinearGradient(0, bt - tE, 0, bt + tE);
    capG.addColorStop(0, '#ffffff'); capG.addColorStop(1, '#e6f0f9');
    g.fillStyle = capG; g.beginPath(); g.ellipse(x, bt, tr, tE, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(170,200,228,0.6)'; g.lineWidth = 0.8; g.stroke();
    // ── 머리: 반짝이는 공 ──
    const hy = bt - headR + 3;
    g.save();
    g.shadowColor = 'rgba(70,110,150,0.2)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
    const head = g.createRadialGradient(x - headR * 0.25, hy - headR * 0.3, headR * 0.15, x, hy, headR);
    head.addColorStop(0, '#ffffff'); head.addColorStop(0.6, '#f7fafd'); head.addColorStop(0.86, '#e2edf7'); head.addColorStop(1, '#d3e3f2');
    g.fillStyle = head; g.beginPath(); g.arc(x, hy, headR, 0, Math.PI * 2); g.fill();
    g.restore();
    // 아래쪽 반사광(rim): 바닥에서 튀어 오른 밝은 하늘빛
    g.save(); g.beginPath(); g.arc(x, hy, headR, 0, Math.PI * 2); g.clip();
    const rim = g.createRadialGradient(x, hy - headR * 0.2, headR * 0.75, x, hy - headR * 0.2, headR * 1.25);
    rim.addColorStop(0, 'rgba(235,245,255,0)'); rim.addColorStop(1, 'rgba(235,245,255,0.9)');
    g.fillStyle = rim; g.fillRect(x - headR, hy, headR * 2, headR);
    g.restore();
    // 위쪽 큰 광택(Wii 버튼처럼)
    gloss(x - headR * 0.05, hy - headR * 0.5, headR * 0.62, headR * 0.36, 0.95);
    // 눈: 반짝이는 검은 알 + 흰 반사점 둘, 바라보는 쪽으로 조금
    const k = headR / 21, ex = Math.cos(o.ry) * 3 * k, ez = Math.sin(o.ry) * 2 * k;
    for (const sd of [-1, 1]) {
      const cx = x + sd * 6.5 * k + ex, cy = hy + 2 * k + ez;
      const eg = g.createRadialGradient(cx - 1 * k, cy - 2 * k, 0.5, cx, cy, 6 * k);
      eg.addColorStop(0, '#3a4048'); eg.addColorStop(1, '#0b0d10');
      g.fillStyle = eg; g.beginPath(); g.ellipse(cx, cy, 3.6 * k, 5.6 * k, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(cx - 1.1 * k, cy - 2.4 * k, 1.3 * k, 1.7 * k, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(cx + 1.2 * k, cy + 2.6 * k, 0.7 * k, 0, Math.PI * 2); g.fill();
    }
    // 이름 + 말풍선
    let top = hy - headR - 10;
    if (o.name) {
      g.font = '400 17px Poppins, Inter, "Asta Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#6b6b6b'; g.fillText(o.name, x, top); top -= 24;
    }
    if (o.bubble) {
      g.font = '500 14px Inter, "Asta Sans", sans-serif';
      const t = o.bubble.length > 60 ? o.bubble.slice(0, 59) + '…' : o.bubble;
      const w = Math.max(98, g.measureText(t).width + 34), h = 32, bx = x - w / 2, by = top - h + 6;
      g.save(); g.shadowColor = 'rgba(0,0,0,0.2)'; g.shadowBlur = 6; g.shadowOffsetY = 2; g.fillStyle = '#fff'; roundRect(bx, by, w, h, 16); g.fill(); g.restore();
      g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, by + h / 2 + 1);
    }
  }

  // ── 다른 사람 ──
  const others = new Map(); // uid → { x, z, ry, walk, talk, lastX, lastZ }
  const bubbles = new Map(); // uid → { text, until }
  const tmp = {};
  function remoteFrame(now, dt) {
    if (!net) return;
    for (const [uid, r] of net.remote) {
      const o = others.get(uid) || { x: r.x, z: r.z, ry: r.ry, walk: 0, talk: 0 };
      const s = sample(r, now, tmp);
      const tx = s ? s.x : r.x, tz = s ? s.z : r.z;
      if (s) { o.x = tx; o.z = tz; o.ry = s.ry; } else { // 접속 표시로만 받는 사람: 걸어가듯 따라감(멀면 순간이동)
        const d = Math.hypot(tx - o.x, tz - o.z);
        if (d > 600) { o.x = tx; o.z = tz; } else if (d > 1) { const st = Math.min(d, SPEED * dt); o.x += (tx - o.x) / d * st; o.z += (tz - o.z) / d * st; }
        o.ry = r.ry;
      }
      o.moving = s ? !!r.moving : Math.hypot(tx - o.x, tz - o.z) > 2;
      if (o.moving) o.walk += dt;
      const fresh = now - (r.at || 0) < 1500;
      const t = Math.max(fresh ? r.lvl || 0 : 0, r.heard || 0);
      o.talk += (t - o.talk) * (t > o.talk ? 0.35 : 0.12);
      o.name = r.name || 'Guest';
      others.set(uid, o);
    }
    for (const uid of [...others.keys()]) if (!net.remote.has(uid)) others.delete(uid);
  }

  // ── 입력 ──
  const keys = new Set();
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  addEventListener('keydown', (e) => {
    if (!entered || e.target.closest?.('input,textarea')) return;
    if (e.code === 'Enter') { e.preventDefault(); chat.toggle(); keys.clear(); return; }
    if (chat?.open) return;
    if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
    else if (e.code === 'KeyM' && !e.repeat) toggleMic();
    else if (e.code === 'KeyF' && !e.repeat) toggleFull();
  });
  addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
  addEventListener('blur', () => keys.clear());
  // 터치·마우스 끌기: 누른 자리에서 끈 방향으로 이동(간단한 조이스틱)
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { if (!entered) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; } });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

  function move(dt) {
    let dx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), dz = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0);
    let k = 1;
    if (drag) { const m = Math.hypot(drag.dx, drag.dy); if (m > 8) { dx = drag.dx / m; dz = drag.dy / m; k = Math.min(1, m / 60); } }
    const m = Math.hypot(dx, dz);
    P.moving = m > 0;
    if (!P.moving) return;
    dx /= m; dz /= m;
    P.x = clamp(P.x + dx * SPEED * k * dt, 40, MAP_W - 40);
    P.z = clamp(P.z + dz * SPEED * k * dt, 100, MAP_H - 10);
    P.ry = Math.atan2(dz, dx); P.walk += dt;
  }

  // ── 버튼 ──
  const micBtn = $('mic'), fsBtn = $('fs'), chatEl = $('chat');
  async function toggleMic() {
    if (!net) return;
    const want = !net.micOn;
    micBtn.classList.add('busy');
    const ok = await net.setMic(want);
    micBtn.classList.remove('busy');
    if (want && !ok) chat?.note('마이크를 켜지 못했어요. 브라우저의 마이크 권한을 확인해 주세요.');
    paintMic();
    try { localStorage.setItem('lw.mic', net.micOn ? '1' : '0'); } catch {}
  }
  const paintMic = () => { const on = !!net?.micOn; micBtn.classList.toggle('on', on); micBtn.title = on ? 'Mic on (M)' : 'Mic off (M)'; };
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }
  micBtn.addEventListener('click', toggleMic);
  fsBtn.addEventListener('click', toggleFull);
  $('chatBtn').addEventListener('click', () => { if (entered) chat.toggle(); });
  document.addEventListener('fullscreenchange', () => fsBtn.classList.toggle('on', !!document.fullscreenElement));

  // ── 입장 카드 ──
  const lobby = $('lobby'), nameIn = $('lbName'), lbMic = $('lbMic'), lbGo = $('lbGo');
  let micPref = (() => { try { const v = localStorage.getItem('lw.mic'); return v == null ? !touch : v === '1'; } catch { return !touch; } })();
  const paintLbMic = () => { lbMic.classList.toggle('on', micPref); lbMic.textContent = micPref ? 'Mic on' : 'Mic off'; };
  paintLbMic();
  lbMic.addEventListener('click', () => { micPref = !micPref; paintLbMic(); });
  nameIn.value = me.guest ? (localStorage.getItem('lw.name') || '') : me.name || '';
  lobby.hidden = false; window.__lwReady = true;
  if (!touch) setTimeout(() => nameIn.focus(), 50);
  nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enter(); } });
  lbGo.addEventListener('click', enter);

  function enter() {
    if (entered) return;
    const nm = nameIn.value.trim().slice(0, 16);
    if (!nm && me.guest) { lobby.querySelector('.card').classList.remove('shake'); void lobby.offsetWidth; lobby.querySelector('.card').classList.add('shake'); nameIn.focus(); return; }
    if (nm) { me.name = nm; try { localStorage.setItem('lw.name', nm); } catch {} }
    entered = true; lobby.hidden = true; nameIn.blur();
    net = createNet({ store, getState: () => P });
    chat = createChat({
      root: $('chat'), store,
      onNew: (m) => { if (m.uid) bubbles.set(m.uid, { text: m.text, until: performance.now() + BUBBLE_MS }); },
      onOpen: () => keys.clear(),
    });
    if (micPref) toggleMic(); // 클릭(사용자 동작) 안에서 AudioContext 를 연다
    else net.ctx();
    paintMic();
    // 방문 기록(관리자 화면 admin.eunupark.com/world 의 Light World)
    store.visitStart(me.name);
    setInterval(() => store.visitTouch(), 60000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) store.visitTouch(); });
    window.__lw = { P, get net() { return net; }, others, bubbles };
  }

  // ── 루프 ──
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (entered) move(dt);
    ZOOM = zoomOf(); VW = W / ZOOM; VH = H / ZOOM;
    camClamp();
    const tnow = Date.now();
    remoteFrame(tnow, dt);
    if (net) net.mixAudio(P.x, P.z);
    const lvl = net ? net.level : 0;
    P.talk += (lvl - P.talk) * (lvl > P.talk ? 0.35 : 0.12);
    g.setTransform(dpr * ZOOM, 0, 0, dpr * ZOOM, 0, 0);
    const ox = cam.x - VW / 2, oz = cam.z - VH / 2;
    drawGrid(ox, oz);
    // 내가 채팅창 뒤에 있으면 창을 흐리게(맵 왼쪽 위 구석)
    if (entered && !chat.open) { const sx = (P.x - ox) * ZOOM, sz = (P.z - oz) * ZOOM, r = chatEl.getBoundingClientRect(); chatEl.classList.toggle('under', sx > r.left - 30 && sx < r.right + 30 && sz - 110 * ZOOM < r.bottom && sz > r.top); }
    // 아래(z 큰) 사람이 앞에
    const list = [];
    for (const [uid, o] of others) list.push({ uid, o });
    if (entered) list.push({ uid: me.uid, o: Object.assign(P, { name: me.name }) });
    list.sort((a, b) => a.o.z - b.o.z);
    const pnow = performance.now();
    for (const { uid, o } of list) {
      if (o.x < ox - 200 || o.x > ox + VW + 200 || o.z < oz - 100 || o.z > oz + VH + 250) continue;
      const b = bubbles.get(uid);
      o.bubble = b && b.until > pnow ? b.text : null;
      drawChar(o.x - ox, o.z - oz, o);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
