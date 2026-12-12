// 콘서트장(공원 북동쪽 잔디). 무대에 올라가 마이크 앞에서 Hit 를 누르면 메뉴(비트·오토튠 세기)가 뜨고,
// 비트를 고르면 공연이 시작된다. 공연자는 1인칭으로 서고, 공중에 뜬 패널(재생바·시간·톱니)과 End 를 가운데 + 로 조준해 누른다.
// 소리: 비트 + 오토튠한 목소리를 공연자 쪽에서 섞어 음성 트랙으로 보낸다(net.stage). 관객은 가까이 오면 BGM 이 꺼지고 C 로 박수.
import * as THREE from 'three';
import { mk, lit, at, textTexture } from './gfx.js';
import { BEATS, beatById, loadBeat, scaleOf } from './beats.js';

// 무대: 가운데 (x, z), 폭 w(x), 깊이 d(z), 높이 h. 앞(관객 쪽)은 +z
export const CONCERT = { x: 40, z: -73, w: 12, d: 6, h: 0.9 };
const S = CONCERT, FRONT = S.z + S.d / 2, BACK = S.z - S.d / 2;
const STEP_W = 0.5, STEPS = 3;                    // 양옆 계단(3단, 한 단 0.5m)
export const MIC = { x: S.x, z: FRONT - 1.0 };    // 마이크 스탠드
export const SPOT = { x: S.x, z: FRONT - 1.55 };  // 공연자가 서는 곳
const ZONE_R = 32;                                // 이 안이면 관객(BGM 꺼짐, 박수)

// 발밑 높이(무대 0.9, 계단 0.225 단위)
export function concertGround(x, z) {
  if (z < BACK || z > FRONT) return 0;
  const ax = Math.abs(x - S.x) - S.w / 2;
  if (ax <= 0) return S.h;
  if (ax < STEP_W * STEPS) return S.h * (STEPS - Math.floor(ax / STEP_W)) / (STEPS + 1);
  return 0;
}
// 무대 앞(관객 쪽) 가운데까지의 거리
export const stageDist = (x, z) => Math.hypot(x - S.x, Math.max(0, z - FRONT), Math.min(0, z - BACK));
// 3인칭 카메라: 무대 위에서 뒤판 쪽을 보면 뒤판 앞까지만 물러난다(dz 는 카메라가 가는 방향)
export function camLimit(tx, tz, dx, dz) {
  if (Math.abs(tx - S.x) > S.w / 2 || tz < BACK || tz > FRONT + 1 || dz > -1e-3) return 99;
  return Math.max(0.6, (tz - (BACK + 0.8)) / -dz);
}
// 나무·벤치·꽃밭을 두지 않는 곳(무대 + 객석)
export const concertClear = (x, z, m = 0) => Math.abs(x - S.x) < S.w / 2 + STEP_W * STEPS + 6 + m && z > BACK - 3 - m && z < FRONT + 24 + m;
// 무대 위·계단(풀 대신 나무 바닥, 고양이 등은 피한다)
export const onStage = (x, z, m = 0) => Math.abs(x - S.x) < S.w / 2 + STEP_W * STEPS + m && z > BACK - 0.6 - m && z < FRONT + m;

// ── 짓기: 정적인 것은 statics(굽기), 빛나는 것은 scene ──
export function buildConcert(statics, scene) {
  const colliders = [], rects = [];
  const add = (o) => (statics.add(o), o);
  const wood = lit('#b98d62', { rough: 0.8 }), woodDark = lit('#9a724c', { rough: 0.85 });
  const red = lit('#d40d0d', { rough: 0.9 }), deep = lit('#360303', { rough: 0.95 }), black = lit('#151515', { rough: 0.6 }), grey = lit('#3a3a3a', { rough: 0.5 });
  // 무대 바닥과 계단
  add(at(mk(new THREE.BoxGeometry(S.w, S.h, S.d), wood), S.x, S.h / 2, S.z));
  for (const sd of [-1, 1]) for (let i = 0; i < STEPS; i++) {
    const hh = (S.h * (STEPS - i)) / (STEPS + 1);
    add(at(mk(new THREE.BoxGeometry(STEP_W, hh, S.d), i % 2 ? wood : woodDark), S.x + sd * (S.w / 2 + STEP_W * (i + 0.5)), hh / 2, S.z));
  }
  // 뒤판: 가운데 진한 빨강, 양옆 빨간 커튼(주름)
  const BH = 4.6, BW = 9.2, top = S.h + BH;
  add(at(mk(new THREE.BoxGeometry(BW, BH, 0.25), deep), S.x, S.h + BH / 2, BACK + 0.15));
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const c = mk(new THREE.CylinderGeometry(0.17, 0.17, BH, 10), red);
      add(at(c, S.x + sd * (BW / 2 - 0.15 - i * 0.27), S.h + BH / 2, BACK + 0.4 + (i % 2) * 0.08));
    }
  }
  // 간판: 흰 판 + 빨간 글씨
  const signT = textTexture([{ t: 'EUNUPARK', font: 500, size: 92 }, { t: 'CONCERT', font: 800, size: 104 }], { w: 1024, h: 300, bg: '#ffffff', color: '#d40d0d' });
  const signM = new THREE.MeshStandardMaterial({ map: signT, roughness: 0.8 });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.4, 1.9, 0.3), [lit('#f2f2f2'), lit('#f2f2f2'), lit('#f2f2f2'), lit('#f2f2f2'), signM, lit('#f2f2f2')]);
  sign.castShadow = sign.receiveShadow = true; add(at(sign, S.x, top + 0.95, BACK + 0.2));
  // 스피커(검은 상자 + 콘 두 개). 위 둘은 커튼에 비스듬히, 아래 둘은 무대 앞 양쪽
  const cone = new THREE.CylinderGeometry(0.22, 0.26, 0.06, 24).rotateX(Math.PI / 2), cap = new THREE.CylinderGeometry(0.08, 0.08, 0.08, 16).rotateX(Math.PI / 2);
  const ring = lit('#bdbdbd', { flat: false, rough: 0.4 });
  function speaker(w, h, dd) {
    const g = new THREE.Group();
    g.add(mk(new THREE.BoxGeometry(w, h, dd), black));
    for (const yy of [h * 0.22, -h * 0.22]) {
      g.add(at(mk(new THREE.TorusGeometry(0.25, 0.035, 8, 24), ring), 0, yy, dd / 2 + 0.01));
      g.add(at(mk(cone, grey), 0, yy, dd / 2 - 0.01));
      g.add(at(mk(cap, ring), 0, yy, dd / 2 + 0.02));
    }
    return g;
  }
  for (const sd of [-1, 1]) {
    const up = speaker(0.8, 1.25, 0.55); up.position.set(S.x + sd * (BW / 2 - 0.7), S.h + BH - 0.95, BACK + 0.85); up.rotation.set(0.12, -sd * 0.25, sd * 0.32); add(up);
    const lo = speaker(0.95, 1.35, 0.6); lo.position.set(S.x + sd * (S.w / 2 - 0.75), S.h + 0.675, FRONT - 0.55); add(lo);
    rects.push({ x0: lo.position.x - 0.5, x1: lo.position.x + 0.5, z0: lo.position.z - 0.32, z1: lo.position.z + 0.32 });
  }
  rects.push({ x0: S.x - BW / 2 - 0.3, x1: S.x + BW / 2 + 0.3, z0: BACK - 0.2, z1: BACK + 0.62 }); // 뒤판·커튼
  // 마이크 스탠드(받침·대·마이크)
  const stand = new THREE.Group(); stand.position.set(MIC.x, S.h, MIC.z);
  stand.add(at(mk(new THREE.BoxGeometry(0.42, 0.05, 0.28), black), 0, 0.025, 0));
  stand.add(at(mk(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 8), grey), 0, 0.62, 0));
  const head = new THREE.Group(); head.position.set(0, 1.22, 0.02); head.rotation.x = -0.55; stand.add(head);
  head.add(mk(new THREE.CylinderGeometry(0.026, 0.02, 0.17, 12), black));
  head.add(at(mk(new THREE.SphereGeometry(0.04, 14, 10), lit('#8a8a8a', { flat: false, rough: 0.35 })), 0, 0.12, 0));
  add(stand);
  colliders.push({ x: MIC.x, z: MIC.z, r: 0.08 });
  // 무대 위 조명 막대(공연 중이면 빛난다)
  const glow = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffcc55', emissiveIntensity: 0.05, roughness: 0.4 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(BW - 1, 0.12, 0.12), glow); bar.position.set(S.x, top - 0.15, BACK + 0.7); scene.add(bar);
  for (const sd of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, S.d - 1.5), glow); l.position.set(S.x + sd * (S.w / 2 - 0.1), S.h + 0.06, S.z); scene.add(l); }
  return { colliders, rects, glow, micHead: head };
}

// ── 공연 ──
export function createConcert({ scene, camera, net, me, built, menuRoot, onMic, say }) {
  const st = {
    me: false,          // 내가 공연 중
    beat: null, buf: null, loading: false,
    playing: false, offset: 0, startAt: 0, src: null,
    strength: 5, wasMic: false,
    fx: null, bus: null, mon: null, workletOk: null,
  };
  // ── 메뉴(그림 그대로: BEAT 카드 4개, AUTOTUNE Strength 1~10) ──
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  menuRoot.innerHTML = `<div class="cc-card" role="dialog" aria-label="Concert">
    <h2>BEAT</h2><div class="cc-beats">${BEATS.map((b) => `<button type="button" class="cc-beat" data-id="${b.id}"><b>${esc(b.name)}</b><span>${esc(b.genre)} ${b.bpm}BPM</span></button>`).join('')}</div>
    <h2>AUTOTUNE</h2><div class="cc-lb">Strength</div>
    <div class="cc-sl" role="slider" aria-valuemin="1" aria-valuemax="10" tabindex="0"><i class="cc-fill"></i><b class="cc-knob"></b></div>
  </div>`;
  const sl = menuRoot.querySelector('.cc-sl'), fill = sl.querySelector('.cc-fill'), knob = sl.querySelector('.cc-knob');
  const paintSl = () => {
    const u = (st.strength - 1) / 9;
    fill.style.width = `calc(${u * 100}% - ${u * 34}px + 34px)`; knob.style.left = `calc(${u * 100}% - ${u * 68}px)`;
    knob.textContent = String(st.strength); sl.setAttribute('aria-valuenow', String(st.strength));
    for (const b of menuRoot.querySelectorAll('.cc-beat')) b.classList.toggle('on', !!st.beat && b.dataset.id === st.beat.id);
  };
  const setStrength = (v) => { st.strength = Math.max(1, Math.min(10, Math.round(v))); paintSl(); if (st.fx) st.fx.port.postMessage({ strength: st.strength }); };
  const slAt = (e) => { const r = sl.getBoundingClientRect(); setStrength(1 + 9 * Math.max(0, Math.min(1, (e.clientX - r.left - 34) / Math.max(1, r.width - 68)))); };
  sl.addEventListener('pointerdown', (e) => { e.preventDefault(); sl.setPointerCapture(e.pointerId); slAt(e); sl.onpointermove = slAt; });
  sl.addEventListener('pointerup', () => { sl.onpointermove = null; });
  sl.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setStrength(st.strength + 1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setStrength(st.strength - 1); });
  for (const b of menuRoot.querySelectorAll('.cc-beat')) b.addEventListener('click', () => pick(b.dataset.id));
  menuRoot.addEventListener('pointerdown', (e) => { if (e.target === menuRoot) closeMenu(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menuRoot.hidden) { e.stopImmediatePropagation(); e.preventDefault(); closeMenu(); } }, true);
  const openMenu = () => { paintSl(); menuRoot.hidden = false; document.documentElement.classList.add('ccmenu'); };
  function closeMenu() { menuRoot.hidden = true; document.documentElement.classList.remove('ccmenu'); }

  // ── 소리(net 의 AudioContext 안에서 만든다: 보내는 트랙과 같은 그래프여야 한다) ──
  async function audio() {
    const c = net.ctx();
    if (!st.bus) {
      st.bus = c.createGain(); st.bus.gain.value = 0.6;     // 보내는 비트
      st.mon = c.createGain(); st.mon.gain.value = 0.8;      // 내 스피커로 듣는 비트
      st.bus.connect(st.mon).connect(c.destination);
    }
    if (st.workletOk == null) {
      try { await c.audioWorklet.addModule(new URL('./autotune-worklet.js', import.meta.url).href); st.workletOk = true; } catch (e) { console.warn('autotune', e); st.workletOk = false; }
    }
    if (st.workletOk && !st.fx) {
      st.fx = new AudioWorkletNode(c, 'ep-autotune', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      st.fx.port.onmessage = (e) => { st.pitch = e.data; };
    }
    if (st.fx) st.fx.port.postMessage({ strength: st.strength, scale: scaleOf(st.beat && st.beat.key) });
    return c;
  }
  const dur = () => (st.buf ? st.buf.duration : 0);
  const pos = () => (st.playing ? Math.min(dur(), net.ctx().currentTime - st.startAt) : st.offset);
  function stopSrc() { if (st.src) { st.src.onended = null; try { st.src.stop(); } catch {} try { st.src.disconnect(); } catch {} st.src = null; } }
  function play(from = st.offset) {
    if (!st.buf) return;
    const c = net.ctx(); stopSrc();
    if (from >= dur() - 0.05) from = 0;
    const s = c.createBufferSource(); s.buffer = st.buf; s.connect(st.bus);
    s.onended = () => { if (st.src !== s) return; st.src = null; st.playing = false; st.offset = 0; net.presence(); }; // 곡이 끝나면 멈추고 처음으로
    s.start(0, from); st.src = s; st.startAt = c.currentTime - from; st.playing = true; st.offset = from;
  }
  function pause() { if (!st.playing) return; st.offset = pos(); stopSrc(); st.playing = false; }
  function seek(u) { const t = Math.max(0, Math.min(1, u)) * dur(); if (st.playing) play(t); else st.offset = t; }

  async function pick(id) {
    const beat = beatById(id); if (!beat) return;
    closeMenu();
    const first = !st.me;
    if (first) { if (taken()) { say && say('Someone is performing'); return; } st.wasMic = net.micOn; st.me = true; }
    st.beat = beat; st.loading = true; stopSrc(); st.playing = false; st.offset = 0;
    const c = await audio();
    const buf = await loadBeat(c, beat);
    if (!st.me || st.beat !== beat) return; // 그 사이에 끝냈거나 다른 비트를 골랐다
    st.buf = buf; st.loading = false;
    if (first) { await net.stage(true, { fx: st.fx, beat: st.bus }); onMic && onMic(); }
    play(0); net.presence();
  }
  async function end() {
    if (!st.me) return;
    st.me = false; stopSrc(); st.playing = false; st.offset = 0; st.loading = false; st.beat = null; st.buf = null;
    closeMenu();
    await net.stage(false);
    await net.setMic(st.wasMic); onMic && onMic();
    net.presence();
  }

  // 다른 사람이 공연 중인가(가장 작은 uid 가 이긴다)
  const performerUid = () => { let u = st.me ? me.uid : null; for (const [uid, r] of net.remote) if (r.cc && (!u || uid < u)) u = uid; return u; };
  const taken = () => { for (const r of net.remote.values()) if (r.cc) return true; return false; };

  // ── 공중에 뜬 패널(공연자에게만 보인다) ──
  const PW = 1.1, PH = 0.31, CW = 1024, CH = Math.round((CW * PH) / PW);
  const cvs = document.createElement('canvas'); cvs.width = CW; cvs.height = CH;
  const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pmat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), pmat); panel.renderOrder = 20;
  const ecv = document.createElement('canvas'); ecv.width = 384; ecv.height = 168;
  const etex = new THREE.CanvasTexture(ecv); etex.colorSpace = THREE.SRGBColorSpace;
  const endP = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), new THREE.MeshBasicMaterial({ map: etex, transparent: true, depthTest: false, toneMapped: false })); endP.renderOrder = 20;
  // 마이크 앞에 서서 관객 쪽(+z)을 볼 때 아래 왼쪽·오른쪽(카메라 오른쪽 = -x)
  const look = new THREE.Vector3(SPOT.x, S.h + 1.55, SPOT.z);
  panel.position.set(S.x + 0.85, S.h + 1.05, FRONT + 0.6); endP.position.set(S.x - 0.95, S.h + 1.05, FRONT + 0.6);
  for (const p of [panel, endP]) { p.lookAt(look); p.visible = false; scene.add(p); }
  const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  // 패널 안 버튼 자리(uv, 0..1)
  const HIT = { play: [0.215, 0.33], bar: [0.33, 0.76], gear: [0.87, 1] };
  let hov = '', drawn = '';
  function rr(x, X, Y, W, H, R) { x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, R) : x.rect(X, Y, W, H); }
  function drawPanel() {
    const t = pos(), d = dur(), key = [Math.floor(t), Math.round(d), st.playing, st.loading, hov].join('|');
    if (key === drawn) return; drawn = key;
    const x = cvs.getContext('2d'); x.clearRect(0, 0, CW, CH);
    rr(x, 0, 0, CW, CH, 34); x.fillStyle = 'rgba(0,0,0,.78)'; x.fill();
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.font = '800 78px Inter, system-ui, sans-serif'; x.textAlign = 'left';
    x.fillText(st.loading ? '0:00' : fmt(t), 30, CH * 0.5);
    // ▶ / ❚❚
    const cx = CW * 0.272, cy = CH * 0.5;
    if (hov === 'play') { x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(cx, cy, 70, 0, 7); x.fill(); }
    x.fillStyle = '#fff';
    if (st.playing) { x.fillRect(cx - 30, cy - 42, 22, 84); x.fillRect(cx + 8, cy - 42, 22, 84); }
    else { x.beginPath(); x.moveTo(cx - 26, cy - 46); x.lineTo(cx + 42, cy); x.lineTo(cx - 26, cy + 46); x.closePath(); x.fill(); }
    // 진행 바
    const bx = CW * 0.345, bw = CW * 0.4, by = CH * 0.5 - 16;
    rr(x, bx, by, bw, 32, 16); x.fillStyle = hov === 'bar' ? '#e6e6e6' : '#cfcfcf'; x.fill();
    const u = d > 0 ? Math.min(1, t / d) : 0;
    rr(x, bx, by, Math.max(32, bw * u), 32, 16); x.fillStyle = '#fff'; x.fill();
    x.font = '800 54px Inter, system-ui, sans-serif'; x.fillStyle = '#fff'; x.textAlign = 'left';
    x.fillText(st.loading ? '…' : fmt(d), bx + bw + 18, CH * 0.5);
    // 톱니(메뉴 다시 열기)
    const gx = CW * 0.94, gy = CH * 0.5;
    if (hov === 'gear') { x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(gx, gy, 48, 0, 7); x.fill(); }
    x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(gx, gy, 20, 0, 7); x.stroke();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; x.beginPath(); x.moveTo(gx + Math.cos(a) * 24, gy + Math.sin(a) * 24); x.lineTo(gx + Math.cos(a) * 36, gy + Math.sin(a) * 36); x.stroke(); }
    tex.needsUpdate = true;
    const e = ecv.getContext('2d'); e.clearRect(0, 0, 384, 168);
    rr(e, 0, 0, 384, 168, 40); e.fillStyle = hov === 'end' ? '#e11d1d' : 'rgba(200,16,16,.88)'; e.fill();
    e.fillStyle = '#fff'; e.font = '800 70px Inter, system-ui, sans-serif'; e.textAlign = 'center'; e.textBaseline = 'middle'; e.fillText('End', 192, 86);
    etex.needsUpdate = true;
  }
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
  function aimAt(ndc) {
    if (!st.me || !ndc) return '';
    v2.set(ndc.x, ndc.y); ray.setFromCamera(v2, camera);
    const h = ray.intersectObjects([panel, endP], false)[0];
    if (!h) return '';
    if (h.object === endP) return 'end';
    const u = h.uv.x;
    for (const [k, [a, b]] of Object.entries(HIT)) if (u >= a && u <= b) return k === 'bar' ? `bar:${(u - 0.345) / 0.4}` : k;
    return 'panel';
  }

  return {
    get performing() { return st.me; },
    get menuOpen() { return !menuRoot.hidden; },
    get playing() { return st.playing; },
    get debug() { return { pos: pos(), dur: dur(), beat: st.beat && st.beat.id, strength: st.strength, pitch: st.pitch, loading: st.loading, worklet: st.workletOk }; },
    zone: (x, z) => stageDist(x, z) < ZONE_R,
    // BGM 끄기: 32m 안이면 완전히, 42m 까지 서서히
    bgmK: (x, z) => Math.max(0, Math.min(1, (ZONE_R + 10 - stageDist(x, z)) / 10)),
    // 공연자 목소리(+비트): 객석까지는 크게, 멀어지면 45m 에서 0
    farVol: (x, z) => Math.max(0, Math.min(1, (45 - stageDist(x, z)) / 10)),
    nearMic: (x, z, y = 0) => y < 0.3 && concertGround(x, z) >= S.h - 0.01 && Math.hypot(x - MIC.x, z - MIC.z) < 1.6,
    canMic: (x, z, y) => !st.me && !taken() && Math.hypot(x - MIC.x, z - MIC.z) < 1.6 && concertGround(x, z) >= S.h - 0.01 && y < 0.3,
    taken,
    openMenu, closeMenu, pick, end,
    // 공연 중 클릭(가운데 + 로 조준). 쓰였으면 true
    click(ndc) {
      if (!st.me) return false;
      const a = aimAt(ndc);
      if (a === 'play') { if (st.playing) pause(); else play(); net.presence(); }
      else if (a.startsWith('bar:')) seek(+a.slice(4));
      else if (a === 'gear') openMenu();
      else if (a === 'end') end();
      drawn = '';
      return true;
    },
    state: () => (st.me ? { b: st.beat ? st.beat.id : '', on: st.playing ? 1 : 0 } : null),
    update(dt, ndc) {
      // 둘이 동시에 시작하면 uid 작은 쪽만 남는다
      if (st.me && performerUid() !== me.uid) { say && say('Someone else is performing'); end(); }
      const live = st.me || taken();
      built.glow.emissiveIntensity += ((live ? 2.2 : 0.05) - built.glow.emissiveIntensity) * Math.min(1, dt * 4);
      panel.visible = endP.visible = st.me;
      if (!st.me) return;
      hov = aimAt(ndc).split(':')[0];
      drawPanel();
    },
  };
}
