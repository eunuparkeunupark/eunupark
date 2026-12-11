// 관리자 채팅 명령으로 부르는 로봇 사람: /bot stop(가만히), /bot move(돌아다님), /bot remove(전부 없앰).
// 로봇은 부른 관리자 브라우저가 움직이고 위치를 P2P({t:'bots'})로 모두에게 보낸다. 6초 동안 소식이 없으면 사라진다.
import * as THREE from 'three';
import { makeAvatar } from './avatar.js';

const SEND_MS = 120, GONE_MS = 6000, SPEED = 1.5, R = 0.42;
const isAdmin = () => !!(window.__waeUser && window.__waeUser.admin) || !/(^|\.)eunupark\.com$/.test(location.hostname);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function robotize(av) {
  av.root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone();
    const eye = o.geometry.type === 'SphereGeometry' && o.geometry.parameters.radius < 0.05;
    if (eye) { o.material.color.set('#111111'); o.material.emissive = new THREE.Color('#38e1ff'); o.material.emissiveIntensity = 1.6; }
    else { o.material.color.set(o.parent === av.head || o === av.head ? '#d5dbe1' : '#8d98a4'); o.material.metalness = 0.55; o.material.roughness = 0.35; }
  });
  const m = new THREE.MeshStandardMaterial({ color: '#9aa4ae', metalness: 0.6, roughness: 0.3 });
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), m); stick.position.y = 0.3; av.head.add(stick);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), new THREE.MeshStandardMaterial({ color: '#ff4d4d', emissive: '#ff2020', emissiveIntensity: 1.2 }));
  ball.position.y = 0.39; av.head.add(ball);
  for (const o of [stick, ball]) o.castShadow = true;
}

export function createBots({ scene, tags, net, me, map, walk, groundAt, placeTag, getMe }) {
  const mine = []; // 내가 부른 로봇: {id, n, x, z, ry, move, tx, tz, wait, mv}
  const shown = new Map(); // key → {av, x, z, ry, tx, tz, tr, mv, owner, at}
  const heard = new Map(); // owner uid → 마지막 받은 시각
  let seq = 0, sendT = 0, lastJ = '';

  function collide(b) {
    for (const c of map.colliders) {
      const dx = b.x - c.x, dz = b.z - c.z, rr = c.r + R, d = Math.hypot(dx, dz);
      if (d < rr && d > 1e-4) { b.x = c.x + (dx / d) * rr; b.z = c.z + (dz / d) * rr; }
    }
    for (const f of map.rects) {
      if (!(b.x > f.x0 - R && b.x < f.x1 + R && b.z > f.z0 - R && b.z < f.z1 + R)) continue;
      const o = [[f.x0 - R - b.x, 0], [f.x1 + R - b.x, 0], [0, f.z0 - R - b.z], [0, f.z1 + R - b.z]];
      o.sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]));
      b.x += o[0][0]; b.z += o[0][1];
    }
    b.x = Math.max(walk.x0, Math.min(walk.x1, b.x)); b.z = Math.max(walk.z0, Math.min(walk.z1, b.z));
  }
  const pickTarget = (b) => {
    const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 9;
    b.tx = Math.max(walk.x0 + 1, Math.min(walk.x1 - 1, b.x + Math.cos(a) * d));
    b.tz = Math.max(walk.z0 + 1, Math.min(walk.z1 - 1, b.z + Math.sin(a) * d));
    b.wait = 0;
  };

  function spawn(move) {
    const P = getMe(), n = mine.length, a = P.ry + (n % 5 - 2) * 0.35, d = 2.2 + Math.floor(n / 5) * 1.2;
    const b = { id: (++seq).toString(36) + Math.random().toString(36).slice(2, 5), n: 'Bot ' + (mine.length + 1), x: P.x + Math.sin(a) * d, z: P.z + Math.cos(a) * d, ry: P.ry + Math.PI, move, mv: false, wait: 0.6 };
    collide(b); if (move) { pickTarget(b); b.wait = 0.5; }
    mine.push(b); sendT = 0;
  }

  function command(text) {
    const m = /^\/bot\s+(\w+)/i.exec(text.trim());
    if (!m) return false;
    if (!isAdmin()) return false;
    const c = m[1].toLowerCase();
    if (c === 'stop') spawn(false);
    else if (c === 'move') spawn(true);
    else if (c === 'remove') { mine.length = 0; sendT = 0; lastJ = ''; }
    else return false;
    return true;
  }

  function show(key, owner, d) {
    let s = shown.get(key);
    if (!s) {
      const av = makeAvatar({ name: d.n, seed: 'bot' + key });
      robotize(av); scene.add(av.g); tags.appendChild(av.label);
      s = { av, x: d.x, z: d.z, ry: d.ry, owner };
      shown.set(key, s);
    }
    Object.assign(s, { tx: d.x, tz: d.z, tr: d.ry, mv: d.mv, at: Date.now() });
  }

  function onMessage(uid, m) {
    if (!Array.isArray(m.b)) return;
    heard.set(uid, Date.now());
    const keep = new Set();
    for (const r of m.b.slice(0, 40)) {
      if (!Array.isArray(r)) continue;
      const key = uid + ':' + String(r[0]).slice(0, 12);
      keep.add(key);
      show(key, uid, { n: String(r[1] || 'Bot').slice(0, 20), x: +r[2] || 0, z: +r[3] || 0, ry: +r[4] || 0, mv: !!r[5] });
    }
    for (const [k, s] of shown) if (s.owner === uid && !keep.has(k)) drop(k);
  }
  function drop(k) { const s = shown.get(k); if (!s) return; s.av.dispose(); shown.delete(k); }

  function update(dt) {
    // 내 로봇 움직이기
    for (const b of mine) {
      b.mv = false;
      if (!b.move) continue;
      if (b.wait > 0) { b.wait -= dt; continue; }
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
      if (d < 0.3) { b.wait = 1 + Math.random() * 3; pickTarget(b); b.wait = 1 + Math.random() * 3; continue; }
      const px = b.x, pz = b.z, st = Math.min(d, SPEED * dt);
      b.x += (dx / d) * st; b.z += (dz / d) * st; collide(b);
      if (Math.hypot(b.x - px, b.z - pz) < st * 0.3) { b.stuck = (b.stuck || 0) + dt; if (b.stuck > 0.6) { b.stuck = 0; pickTarget(b); } } else b.stuck = 0;
      b.ry += wrap(Math.atan2(dx, dz) - b.ry) * Math.min(1, dt * 8);
      b.mv = true;
    }
    const now = Date.now();
    for (const b of mine) show(me.uid + ':' + b.id, me.uid, b);
    for (const [k, s] of shown) if (s.owner === me.uid && !mine.find((b) => me.uid + ':' + b.id === k)) drop(k);
    // 보내기(바뀌었으면 0.12초마다, 아니어도 2초마다)
    sendT -= dt * 1000;
    if (sendT <= 0) {
      const msg = { t: 'bots', b: mine.map((b) => [b.id, b.n, Math.round(b.x * 100) / 100, Math.round(b.z * 100) / 100, Math.round(b.ry * 100) / 100, b.mv ? 1 : 0]) };
      const j = JSON.stringify(msg.b);
      if (j !== lastJ || sendT < -2000) { if (mine.length || lastJ !== '[]') net.broadcast(msg); lastJ = j; sendT = SEND_MS; }
    }
    // 그리기(받은 것은 부드럽게 따라감)
    for (const [k, s] of shown) {
      if (s.owner !== me.uid && (now - (heard.get(s.owner) || 0) > GONE_MS || !net.remote.has(s.owner))) { drop(k); continue; }
      const kk = s.owner === me.uid ? 1 : Math.min(1, dt * 10);
      if (Math.hypot(s.tx - s.x, s.tz - s.z) > 6) { s.x = s.tx; s.z = s.tz; }
      s.x += (s.tx - s.x) * kk; s.z += (s.tz - s.z) * kk; s.ry += wrap(s.tr - s.ry) * kk;
      const gy = groundAt(s.x, s.z);
      s.av.g.position.set(s.x, gy, s.z); s.av.g.rotation.y = s.ry;
      s.av.update(dt, { moving: s.mv, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 });
      placeTag(s.av, s.x, gy, s.z, true);
    }
  }

  return { command, onMessage, update, get list() { return [...shown.values()]; } };
}
