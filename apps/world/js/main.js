// EP World: 공원을 걸어 다니며 친구들과 이야기하는 곳(Games 로비를 대신할 메타버스).
// 3인칭(기본) ↔ 1인칭(Ctrl), 벤치에 앉기(Shift), 마이크(말하면 머리가 커진다), 채팅(Tab).
import * as THREE from 'three';
import { C, updateShadows } from './gfx.js';
import { buildMap, BOUND } from './map.js';
import { makeAvatar } from './avatar.js';
import { createControls } from './controls.js';
import { createNet } from './net.js';
import { createChat } from './chat.js';

const SPEED = 5.2, GRAV = 15, JUMP = 5.4, HIT_S = 0.38, SIT_RANGE = 2.4;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function start(store) {
  const me = store.me;
  const canvas = document.getElementById('c');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
  catch (e) {
    console.warn('world: no WebGL', e);
    const m = document.getElementById('nogl'); if (m) m.hidden = false;
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(C.sky);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 600);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 82 : 68; camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  const map = buildMap(scene);
  const tags = document.getElementById('tags');
  const sp = map.spawn();
  const P = { x: sp.x, z: sp.z, y: 0, vy: 0, ry: sp.ry, sit: null, hit: 0, hitT: 0, moving: false };
  let camYaw = sp.ry, camPitch = -0.05, view = 'third';

  const mine = makeAvatar({ name: me.name, handle: me.handle });
  scene.add(mine.g); scene.add(mine.blob); tags.appendChild(mine.label); mine.label.classList.add('me');
  const others = new Map(); // uid → {av, x, z, y, ry, hitSeen, hitT}

  // ── 벤치 ──
  const allSeats = map.benches.flatMap((b) => b.seats);
  const taken = () => { const s = new Set(); for (const r of net.remote.values()) if (r.sit) s.add(r.sit); return s; };
  function nearSeat() {
    const used = taken(); let best = null, bd = SIT_RANGE;
    for (const s of allSeats) { if (used.has(s.id)) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  function standUp() {
    if (!P.sit) return;
    const s = allSeats.find((q) => q.id === P.sit);
    P.sit = null;
    if (s) { P.x = s.x + Math.sin(s.ry) * 0.95; P.z = s.z + Math.cos(s.ry) * 0.95; }
    net.presence();
  }
  function toggleSit() {
    if (P.sit) { standUp(); return; }
    const s = nearSeat(); if (!s) return;
    P.sit = s.id; P.x = s.x; P.z = s.z; P.ry = s.ry; P.y = 0; P.vy = 0;
    if (view === 'first') camYaw = s.ry;
    net.presence();
  }

  // ── 입력 ──
  const hint = document.getElementById('hint');
  const touchRoot = document.getElementById('touch');
  const controls = createControls({
    canvas, touchRoot,
    on: {
      jump: () => { if (P.sit) { standUp(); return; } if (P.y <= 0.001) P.vy = JUMP; },
      hit: () => { if (P.hitT <= 0) { P.hitT = HIT_S; P.hit++; } },
      sit: toggleSit,
      view: () => { view = view === 'third' ? 'first' : 'third'; if (view === 'first') { camYaw = P.ry; camPitch = 0; } else camPitch = -0.05; document.documentElement.dataset.view = view; },
      chat: () => chat.toggle(),
    },
  });
  document.documentElement.dataset.view = view;

  const net = createNet({ store, getState: () => ({ x: P.x, y: P.y, z: P.z, ry: P.ry, sit: P.sit, hit: P.hit, moving: P.moving }), onChange: () => {} });
  const chat = createChat({ root: document.getElementById('chat'), store });

  // ── 마이크 ──
  const micBtn = document.getElementById('mic');
  micBtn.addEventListener('click', async () => {
    micBtn.disabled = true;
    const on = await net.setMic(!net.micOn);
    micBtn.disabled = false;
    micBtn.classList.toggle('on', on);
    micBtn.setAttribute('aria-pressed', String(on));
    micBtn.title = on ? 'Mic on' : 'Mic off';
  });

  // ── 충돌 ──
  function collide() {
    for (const c of map.colliders) {
      const dx = P.x - c.x, dz = P.z - c.z, rr = c.r + 0.42, d = Math.hypot(dx, dz);
      if (d < rr && d > 1e-4) { P.x = c.x + (dx / d) * rr; P.z = c.z + (dz / d) * rr; }
    }
    const d = Math.hypot(P.x, P.z); if (d > BOUND) { P.x *= BOUND / d; P.z *= BOUND / d; }
  }

  // ── 이름표 위치 ──
  const v3 = new THREE.Vector3();
  function placeTag(av, x, y, z, show) {
    if (!show) { av.label.style.display = 'none'; return; }
    v3.set(x, y + 2.18 + (av.head.scale.x - 1) * 0.6, z);
    const dist = v3.distanceTo(camera.position);
    v3.project(camera);
    if (v3.z > 1 || dist > 40 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.2) { av.label.style.display = 'none'; return; }
    av.label.style.display = '';
    av.label.style.transform = `translate(-50%,-100%) translate(${(v3.x * 0.5 + 0.5) * innerWidth}px,${(-v3.y * 0.5 + 0.5) * innerHeight}px)`;
    av.label.style.opacity = String(Math.max(0.25, Math.min(1, 1.6 - dist / 25)));
  }

  // ── 루프 ──
  let last = performance.now(), t = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    const inp = controls.read();
    camYaw += inp.yaw;
    camPitch = view === 'first' ? Math.max(-1.25, Math.min(1.25, camPitch + inp.pitch)) : Math.max(-0.75, Math.min(0.45, camPitch + inp.pitch));

    // 이동(카메라 방향 기준)
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    let vx = fx * inp.mz + rx * inp.mx, vz = fz * inp.mz + rz * inp.mx;
    const mv = Math.hypot(vx, vz) > 0.05;
    if (mv && P.sit) standUp();
    P.moving = mv && !P.sit;
    if (P.moving) {
      P.x += vx * SPEED * dt; P.z += vz * SPEED * dt;
      if (view === 'third') P.ry += wrap(Math.atan2(vx, vz) - P.ry) * Math.min(1, dt * 12);
    }
    if (view === 'first' && !P.sit) P.ry = camYaw;
    if (!P.sit) collide();
    P.vy -= GRAV * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = Math.max(0, P.vy);
    P.hitT = Math.max(0, P.hitT - dt);

    // 내 캐릭터
    mine.g.position.set(P.x, P.y, P.z); mine.g.rotation.y = P.ry;
    mine.update(dt, { moving: P.moving, sit: !!P.sit, y: P.y, hit: P.hitT > 0 ? 1 - P.hitT / HIT_S : 0, level: net.level });
    mine.g.visible = view === 'third';
    mine.blob.position.set(P.x + 0.3, 0.03, P.z + 0.22); mine.blob.visible = view === 'third';

    // 다른 사람들
    for (const [uid, r] of net.remote) {
      let o = others.get(uid);
      if (!o) {
        const av = makeAvatar({ name: r.name, handle: r.handle });
        scene.add(av.g); scene.add(av.blob); tags.appendChild(av.label);
        o = { av, x: r.x, z: r.z, y: r.y, ry: r.ry, hitSeen: r.hit, hitT: 0, name: r.name };
        others.set(uid, o);
      }
      if (o.name !== r.name) { o.av.setName(r.name, r.handle); o.name = r.name; }
      if (Math.hypot(r.x - o.x, r.z - o.z) > 8) { o.x = r.x; o.z = r.z; }
      const k = Math.min(1, dt * (r.p2p ? 12 : 3));
      o.x += (r.x - o.x) * k; o.z += (r.z - o.z) * k; o.y += ((r.y || 0) - o.y) * Math.min(1, dt * 15);
      o.ry += wrap(r.ry - o.ry) * Math.min(1, dt * 12);
      if (r.hit !== o.hitSeen) { o.hitSeen = r.hit; o.hitT = HIT_S; }
      o.hitT = Math.max(0, o.hitT - dt);
      const moving = r.p2p ? r.moving : Math.hypot(r.x - o.x, r.z - o.z) > 0.15;
      o.av.g.position.set(o.x, o.y, o.z); o.av.g.rotation.y = o.ry;
      o.av.update(dt, { moving, sit: !!r.sit, y: o.y, hit: o.hitT > 0 ? 1 - o.hitT / HIT_S : 0, level: r.lvl || 0 });
      o.av.blob.position.set(o.x + 0.3, 0.03, o.z + 0.22);
    }
    for (const [uid, o] of others) if (!net.remote.has(uid)) { o.av.dispose(); others.delete(uid); }

    // 카메라
    if (view === 'third') {
      const dist = 5.6, elev = Math.max(-0.1, Math.min(1.1, 0.22 - camPitch));
      const tx = P.x, ty = 1.45 + P.y * 0.6 + (P.sit ? 0.3 : 0), tz = P.z;
      camera.position.set(tx - fx * Math.cos(elev) * dist, ty + Math.sin(elev) * dist, tz - fz * Math.cos(elev) * dist);
      if (camera.position.y < 0.4) camera.position.y = 0.4;
      camera.lookAt(tx + fx * 2.2, ty + 0.35, tz + fz * 2.2);
    } else {
      const ey = 1.62 + P.y + (P.sit ? 0.33 : 0) + (P.moving ? Math.abs(Math.sin(t * 10)) * 0.05 : 0);
      camera.position.set(P.x + fx * 0.25, ey, P.z + fz * 0.25);
      camera.lookAt(camera.position.x + Math.sin(camYaw) * Math.cos(camPitch), ey + Math.sin(camPitch), camera.position.z + Math.cos(camYaw) * Math.cos(camPitch));
    }

    const people = [{ x: P.x, z: P.z }, ...[...others.values()].map((o) => ({ x: o.x, z: o.z }))];
    map.update(t, dt, people);
    net.mixAudio(P.x, P.z);

    scene.updateMatrixWorld();
    updateShadows(camera);
    placeTag(mine, P.x, P.y + (P.sit ? 0.33 : 0), P.z, view === 'third');
    for (const [uid, o] of others) placeTag(o.av, o.x, o.y + (net.remote.get(uid)?.sit ? 0.33 : 0), o.z, true);

    // 벤치 가까이: 앉기 안내(모바일은 Sit 버튼이 켜진다)
    const seat = !P.sit && nearSeat();
    hint.hidden = !(seat || P.sit) || controls.I.touch;
    if (!hint.hidden) hint.textContent = P.sit ? 'Shift  Stand up' : 'Shift  Sit';
    touchRoot.querySelector('[data-act=sit]').classList.toggle('ready', !!(seat || P.sit));

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__world = {
    P, net, map, others, camera,
    get view() { return view; }, get camYaw() { return camYaw; }, set camYaw(v) { camYaw = v; },
    toggleSit, controls,
  };
}
