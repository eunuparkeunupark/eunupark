// 관리자 채팅 명령으로 부르는 로봇 사람: /bot stop(가만히), /bot move(돌아다님), /bot remove(전부 없앰).
// 책상 의자에 앉은 채로 /bot(또는 /bot sit)을 치면 그 책상 빈 의자에 앉는 로봇: 책상 게임에 같이 낀다(수는 그 책상 호스트가 둔다, table.js).
// 로봇은 부른 관리자 브라우저가 움직이고 위치를 P2P({t:'bots'})로 모두에게 보낸다. 6초 동안 소식이 없으면 사라진다.
import * as THREE from 'three';
import { makeAvatar } from './avatar.js';
import { normLook } from './look.js';

const SEND_MS = 120, GONE_MS = 6000, SPEED = 1.5, R = 0.42;
export const isAdmin = () => !!(window.__waeUser && window.__waeUser.admin) || !/(^|\.)eunupark\.com$/.test(location.hostname);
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

export function createBots({ scene, tags, net, me, map, walk, groundAt, placeTag, getMe, takenSeats, deskOf, humansAtDesk, say, onAdmin }) {
  const seatInfo = new Map(); for (const bn of map.benches) for (const q of bn.seats) seatInfo.set(q.id, q);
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

  // 내가 앉은 책상의 빈 의자에 앉힌다
  function spawnSeated() {
    const P = getMe(), d = P.sit != null ? deskOf(P.sit) : -1;
    if (d < 0) return false;
    const used = takenSeats(); used.add(P.sit);
    for (const s of shown.values()) if (s.seat) used.add(s.seat);
    for (const b of mine) if (b.seat) used.add(b.seat);
    const free = map.desks[d].seats.find((id) => !used.has(id));
    if (!free) { say && say('No free chair at this desk'); return true; }
    const q = seatInfo.get(free), n = mine.length;
    mine.push({ id: (++seq).toString(36) + Math.random().toString(36).slice(2, 5), n: 'Bot ' + (n + 1), x: q.x, z: q.z, ry: q.ry, move: false, mv: false, wait: 0, seat: free });
    sendT = 0; return true;
  }

  function command(text) {
    // 관리자 /fly(날기)·/invisible(투명): 다시 치면 끈다. main.js 의 onAdmin 이 처리
    const a = /^\/(fly|invisible)\s*$/i.exec(text.trim());
    if (a) { if (!isAdmin() || !onAdmin) return false; onAdmin(a[1].toLowerCase()); return true; }
    const m = /^\/bot(?:\s+(\w+))?\s*$/i.exec(text.trim());
    if (!m) return false;
    if (!isAdmin()) return false;
    const c = (m[1] || 'sit').toLowerCase(), P = getMe();
    if (c === 'sit' || (c === 'stop' && P.sit != null && deskOf(P.sit) >= 0)) { if (!spawnSeated()) spawn(false); }
    else if (c === 'stop') spawn(false);
    else if (c === 'move') spawn(true);
    else if (c === 'remove') { mine.length = 0; sendT = 0; lastJ = ''; }
    else return false;
    return true;
  }

  function show(key, owner, d) {
    let s = shown.get(key);
    if (!s) {
      const av = makeAvatar({ name: d.n, seed: 'bot' + key, look: normLook({ hs: 7, top: 0, tc: 6, bot: 0, bc: 6 }) });
      robotize(av); scene.add(av.g); tags.appendChild(av.label);
      s = { av, x: d.x, z: d.z, ry: d.ry, owner };
      shown.set(key, s);
    }
    const q = d.seat ? seatInfo.get(d.seat) : null;
    Object.assign(s, { tx: q ? q.x : d.x, tz: q ? q.z : d.z, tr: q ? q.ry : d.ry, mv: !q && d.mv, seat: q ? d.seat : null, name: d.n, at: Date.now() });
  }

  function onMessage(uid, m) {
    if (!Array.isArray(m.b)) return;
    heard.set(uid, Date.now());
    const keep = new Set();
    for (const r of m.b.slice(0, 40)) {
      if (!Array.isArray(r)) continue;
      const key = uid + ':' + String(r[0]).slice(0, 12);
      keep.add(key);
      show(key, uid, { n: String(r[1] || 'Bot').slice(0, 20), x: +r[2] || 0, z: +r[3] || 0, ry: +r[4] || 0, mv: !!r[5], seat: typeof r[6] === 'string' && seatInfo.has(r[6]) ? r[6] : null });
    }
    for (const [k, s] of shown) if (s.owner === uid && !keep.has(k)) drop(k);
  }
  function drop(k) { const s = shown.get(k); if (!s) return; s.av.dispose(); shown.delete(k); }

  let emptyT = 0;
  function update(dt) {
    // 앉은 로봇: 그 책상에 사람이 아무도 없으면 5초 뒤 치운다
    emptyT += dt;
    if (emptyT > 1) {
      for (let i = mine.length - 1; i >= 0; i--) { const b = mine[i]; if (!b.seat) continue; if (humansAtDesk(deskOf(b.seat)) > 0) b.empty = 0; else if ((b.empty = (b.empty || 0) + emptyT) > 5) { mine.splice(i, 1); sendT = 0; } }
      emptyT = 0;
    }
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
      const msg = { t: 'bots', b: mine.map((b) => [b.id, b.n, Math.round(b.x * 100) / 100, Math.round(b.z * 100) / 100, Math.round(b.ry * 100) / 100, b.mv ? 1 : 0, b.seat || 0]) };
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
      if (s.dealT > 0) s.dealT -= dt;
      s.av.update(dt, { moving: s.mv, sit: !!s.seat, y: 0, hit: 0, level: 0, pose: s.dealT > 0 ? 'deal' : null, pitch: s.seat ? 0.45 : 0 });
      placeTag(s.av, s.x, gy + (s.seat ? 0.25 : 0), s.z, true);
    }
  }

  // 책상에 앉은 로봇(uid 'bot:<주인>:<id>'): table.js 가 앉은 사람으로 센다
  const seated = () => [...shown].filter(([, s]) => s.seat).map(([k, s]) => ({ uid: 'bot:' + k, seat: s.seat, name: s.name }));
  return {
    command, onMessage, update, seated,
    nameOf: (uid) => shown.get(String(uid).slice(4))?.name || null,
    deal: (uid) => { const s = shown.get(String(uid).slice(4)); if (s) s.dealT = 0.45; },
    get list() { return [...shown.values()]; },
  };
}
