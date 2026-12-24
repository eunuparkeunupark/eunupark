// 라디오(그림의 빨간 붐박스: 빨간 상자 + 검은 스피커 둘(회색 그물) + 위 검은 손잡이). 공원 벤치 옆 곳곳에 둔다.
// 1.6m 안에서 Shift = 들기(오른손에 들고 다님), 들고 있을 때 Shift = 앞에 내려놓기.
// 바라보고 클릭 = 곡 고르기 창(콘서트 비트 data/beats/*.mp3 = 사용자가 넣은 음악, 끄기). 곡·시작 시각(Date.now)이 같으니 모두에게 같은 자리가 들림.
// 볼륨은 라디오마다 0~10(vo, 모두 같게), 튼 사람(by)이 LEAVE m 넘게 멀어지면 꺼짐.
// 상태는 P2P 'radio' {id,x,z,ry,h(든 사람 uid),tr(곡 id),at,by,vo}: 바꾼 사람이 보내고, main 의 syncHost 가 3초마다 전부(radios) 보냄.
import * as THREE from 'three';
import { BEATS, beatById, loadBeat } from './beats.js';
import { ac, out } from './sound.js';
import { h } from './panel.js';
import { mergeGroup } from './rides.js';

const PICK_R = 1.6, LOOK_R = 2.6, HEAR = 13; // 주변(13m)에서만 들림
const LEAVE = 16, GONE_S = 5; // 튼 사람이 16m 넘게 떨어지거나 5초 넘게 접속이 끊기면 꺼짐
const S = 0.8; // 크기(가로 0.8m)

function boomboxGeo() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#cc0000', roughness: 0.45 }), black = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.6 });
  const grill = new THREE.MeshStandardMaterial({ color: '#797b79', roughness: 0.5, metalness: 0.4 });
  const W = S, H = S * 0.46, D = S * 0.22;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), red); body.position.y = H / 2; g.add(body);
  // 손잡이(ㄷ자, 오른쪽에 치우침 — 그림처럼)
  const hx0 = -W * 0.17, hx1 = W * 0.17, hh = H * 0.36, t = W * 0.045;
  for (const x of [hx0, hx1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(t, hh, t * 1.4), black); p.position.set(x, H + hh / 2, 0); g.add(p); }
  { const p = new THREE.Mesh(new THREE.BoxGeometry(hx1 - hx0 + t, t, t * 1.4), black); p.position.set(0, H + hh, 0); g.add(p); }
  // 스피커 둘(앞·뒤): 검은 원 + 회색 그물(가로·세로 막대)
  const r = H * 0.4;
  for (const sz of [1, -1]) for (const sx of [-1, 1]) {
    const cx = sx * W * 0.26, cy = H / 2, z = sz * (D / 2 + 0.002);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 32), black); disc.position.set(cx, cy, z); if (sz < 0) disc.rotation.y = Math.PI; g.add(disc);
    const bars = [];
    for (let i = -2; i <= 2; i++) {
      const o = (i / 2.6) * r, len = 2 * Math.sqrt(Math.max(0, r * r - o * o)) * 0.92;
      bars.push(new THREE.BoxGeometry(r * 0.07, len, 0.006).translate(o, 0, 0), new THREE.BoxGeometry(len, r * 0.07, 0.006).translate(0, o, 0));
    }
    for (const b of bars) { const m = new THREE.Mesh(b, grill); m.position.set(cx, cy, z + sz * 0.004); g.add(m); }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return mergeGroup(g, 'radio'); // 부품 48개 → 재질별 3개(그리기 호출)
}
let PROTO = null;
const boombox = () => (PROTO ||= boomboxGeo()).clone();

export function createRadios({ scene, map, net, me, panel, controls, handPos, mobile }) {
  // 자리: 벤치(의자 아님) 중 고르게 골라 벤치 옆 바닥
  const bs = map.benches.filter((b) => !b.chair), N = Math.min(mobile ? 8 : 12, bs.length), list = [];
  for (let i = 0; i < N; i++) {
    const b = bs[Math.floor((i + 0.5) * bs.length / N)], sx = Math.cos(b.ry), sz = -Math.sin(b.ry);
    const x = b.x + sx * 2.3, z = b.z + sz * 2.3;
    const g = boombox(); g.position.set(x, 0, z); g.rotation.y = b.ry; scene.add(g);
    list.push({ id: i, home: { x, z, ry: b.ry }, x, z, ry: b.ry, h: null, tr: null, at: 0, by: null, vo: 7, gone: 0, g, src: null, gain: null, pan: null, key: '' });
  }
  const byId = (id) => list.find((r) => r.id === id);
  const v = new THREE.Vector3();
  let menuFor = null;

  const pack = (r) => ({ t: 'radio', id: r.id, x: +r.x.toFixed(2), z: +r.z.toFixed(2), ry: +r.ry.toFixed(2), h: r.h, tr: r.tr, at: r.at, by: r.by, vo: r.vo });
  const send = (r) => net.broadcast(pack(r));
  function apply(m) {
    const r = byId(m.id); if (!r) return;
    if (r.h === me.uid && m.h !== me.uid && m.h) return; // 내가 들고 있으면(남이 동시에 집었으면 uid 작은 쪽이 이김)
    r.x = +m.x || 0; r.z = +m.z || 0; r.ry = +m.ry || 0; r.h = typeof m.h === 'string' ? m.h : null;
    r.tr = typeof m.tr === 'string' && beatById(m.tr) ? m.tr : null; r.at = +m.at || 0;
    r.by = r.tr && typeof m.by === 'string' ? m.by : null; r.vo = Math.max(0, Math.min(10, Math.round(+m.vo))); if (!Number.isFinite(r.vo)) r.vo = 7;
  }
  function onMessage(uid, m) {
    if (m.t === 'radio') { const r = byId(m.id); if (r && r.h === me.uid && m.h && m.h !== me.uid && uid < me.uid) { r.h = null; } apply(m); }
  }
  function syncAll(arr) { if (Array.isArray(arr)) for (const m of arr) if (m && byId(m.id) && byId(m.id).h !== me.uid) apply(m); }
  const state = () => list.filter((r) => r.tr || r.h || r.vo !== 7 || Math.hypot(r.x - r.home.x, r.z - r.home.z) > 0.2).map(pack);

  const held = () => list.find((r) => r.h === me.uid) || null;
  function near(P) {
    let best = null, bd = PICK_R;
    for (const r of list) { if (r.h) continue; const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < bd) { bd = d; best = r; } }
    return best;
  }
  // Shift: 들고 있으면 내려놓기, 아니면 가까운 라디오 들기. 처리했으면 true
  function shift(P) {
    const r = held();
    if (r) { r.h = null; r.x = P.x + Math.sin(P.ry) * 0.7; r.z = P.z + Math.cos(P.ry) * 0.7; r.ry = P.ry; send(r); return true; }
    const n = near(P); if (!n) return false;
    n.h = me.uid; send(n); return true;
  }
  // 바라보는 라디오(클릭으로 곡 고르기)
  function target(P) {
    const hr = held(); if (hr) return hr;
    const fx = Math.sin(P.ry), fz = Math.cos(P.ry); let best = null, bs2 = 0.55;
    for (const r of list) {
      if (r.h) continue; const dx = r.x - P.x, dz = r.z - P.z, d = Math.hypot(dx, dz); if (d > LOOK_R || d < 0.01) continue;
      const c = (dx * fx + dz * fz) / d; if (c > bs2 || d < 0.9) { bs2 = c; best = r; }
    }
    return best;
  }
  function openMenu(r) {
    menuFor = r;
    const pick = (id) => { r.tr = id; r.at = Date.now(); r.by = id ? me.uid : null; r.gone = 0; send(r); panel.close(); };
    const lab = h('span', { class: 'rd-vn' }, String(r.vo));
    const setVol = (n, push) => { r.vo = Math.max(0, Math.min(10, n)); lab.textContent = String(r.vo); rng.value = r.vo; if (push) send(r); };
    let tmr = 0;
    const rng = h('input', { type: 'range', min: 0, max: 10, step: 1, value: r.vo, class: 'rd-range', oninput: () => { setVol(+rng.value, false); clearTimeout(tmr); tmr = setTimeout(() => send(r), 120); }, onchange: () => setVol(+rng.value, true) });
    const card = h('div', { class: 'wp-card rd-card' },
      h('button', { type: 'button', class: 'wp-x', onclick: () => panel.close() }, '×'),
      h('h2', {}, 'RADIO'),
      h('div', { class: 'rd-list' }, BEATS.map((b) => h('button', { type: 'button', class: 'rd-song' + (r.tr === b.id ? ' on' : ''), onclick: () => pick(b.id) }, h('b', {}, b.name), h('span', {}, b.genre)))),
      h('div', { class: 'rd-vol' }, h('b', {}, 'Volume'), h('button', { type: 'button', class: 'rd-vb', onclick: () => setVol(r.vo - 1, true) }, '−'), rng, h('button', { type: 'button', class: 'rd-vb', onclick: () => setVol(r.vo + 1, true) }, '+'), lab),
      h('button', { type: 'button', class: 'wp-btn alt rd-off', onclick: () => pick(null), disabled: !r.tr }, 'Off'));
    panel.open(card, () => { menuFor = null; });
  }

  // 소리: 가까운(HEAR m) 켜진 라디오만 버퍼를 받아 그 자리부터 재생
  const bufs = new Map();
  function stopSrc(r) { try { r.src && r.src.stop(); } catch {} r.src?.disconnect(); r.pan?.disconnect(); r.src = r.pan = r.gn = null; r.key = ''; }
  function startSrc(r) {
    const A = ac(), o = out(); if (!A || !o || A.state !== 'running') return;
    const b = beatById(r.tr); if (!b) return;
    const key = r.tr + '@' + r.at; r.key = key;
    if (!bufs.has(b.id)) bufs.set(b.id, loadBeat(A, b));
    bufs.get(b.id).then((buf) => {
      if (r.key !== key || r.src) return;
      const pan = A.createPanner(); pan.panningModel = 'equalpower'; pan.distanceModel = 'linear'; pan.refDistance = 1.5; pan.maxDistance = HEAR; pan.rolloffFactor = 1;
      const src = A.createBufferSource(); src.buffer = buf; src.loop = true;
      const g = A.createGain(); g.gain.value = 0.13 * r.vo; src.connect(g); g.connect(pan); pan.connect(o);
      const off = (((Date.now() - r.at) / 1000) % buf.duration + buf.duration) % buf.duration;
      src.start(0, off); r.src = src; r.pan = pan; r.gn = g;
    });
  }
  let bgm = 0;
  function update(dt, P, cam) {
    bgm = 0;
    for (const r of list) {
      // 튼 사람이 멀어지면 꺼짐: 튼 사람이 직접 끄고 알림, 접속이 끊긴 경우는 각자 끔
      if (r.tr && r.by) {
        if (r.by === me.uid) { if (Math.hypot(r.x - P.x, r.z - P.z) > LEAVE) { r.tr = null; r.by = null; send(r); if (menuFor === r) panel.close(); } }
        else if (!net.remote.has(r.by)) { r.gone += dt; if (r.gone > GONE_S) { r.tr = null; r.by = null; } }
        else r.gone = 0;
      }
      if (r.gn) r.gn.gain.setTargetAtTime(0.13 * r.vo, ac().currentTime, 0.05);
      if (r.h) {
        if (!handPos(r.h, v)) { if (r.h !== me.uid && !net.remote.has(r.h)) { r.h = null; } }
        else { r.x = v.x; r.z = v.z; r.g.position.set(v.x, Math.max(0, v.y - 0.3), v.z); }
        const hp = r.h === me.uid ? P : net.remote.get(r.h); if (hp && hp.ry != null) r.ry = hp.ry;
        r.g.rotation.set(0, r.ry, 0);
      } else { r.g.position.set(r.x, 0, r.z); r.g.rotation.set(0, r.ry, 0); }
      const d = Math.hypot(r.x - cam.x, r.z - cam.z), want = r.tr && d < HEAR + 2;
      if (want && r.key !== r.tr + '@' + r.at) { stopSrc(r); startSrc(r); }
      else if (!want && r.key) stopSrc(r);
      if (r.pan) { const p = r.pan, y = r.g.position.y + 0.15; if (p.positionX) { p.positionX.value = r.g.position.x; p.positionY.value = y; p.positionZ.value = r.g.position.z; } else p.setPosition(r.g.position.x, y, r.g.position.z); }
      if (r.tr) bgm = Math.max(bgm, (1 - Math.max(0, Math.min(1, (d - 4) / 9))) * Math.min(1, r.vo / 4));
      // 켜져 있으면 살짝 들썩
      if (r.tr) { const k = Math.abs(Math.sin(Date.now() / 1000 * Math.PI * 2.2 + r.id)); r.g.scale.set(1 + k * 0.025, 1 - k * 0.02, 1 + k * 0.025); } else r.g.scale.setScalar(1);
    }
    if (menuFor && menuFor.h && menuFor.h !== me.uid) panel.close();
  }
  return { list, shift, target, openMenu, onMessage, syncAll, state, update, held, near, bgmK: () => bgm, hint: (r) => (r.h === me.uid ? 'Click  Music · Shift  Put down' : 'Click  Music · Shift  Pick up') };
}
