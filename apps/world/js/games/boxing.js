// 복싱(공원 정자 아래 링). Games 의 Boxing 감각만:
//  · F(클릭·모바일 Jab) 잽: 빠르고 약함. Q / E(모바일 Hook) 훅: 느리지만 셈. Shift 누르고 있기(모바일 Guard) 가드
//  · 가드로 막으면 데미지가 크게 줄고 스태미나가 깎인다. 스태미나가 모자라면 펀치가 약해진다
//  · 체력이 0 이 되면 다운(3번이면 KO). 3라운드 × 60초, 끝까지 가면 준 데미지로 판정
//  · 혼자 발판에 서면 연습: 링 가운데 샌드백을 친다(맞힌 수·세기)
import * as THREE from 'three';
import { mk, lit, at } from '../gfx.js';
import { makePads, courtSign } from '../courtkit.js';
import { tmat } from '../v/tex.js';
import { createArena, esc } from './arena.js';

const CX = 55, CZ = 16;
export const RING = {
  x: CX, z: CZ, half: 3.5, rope: 3.2, h: 0.45,
  rect: { x0: CX - 3.75, x1: CX + 3.75, z0: CZ - 3.75, z1: CZ + 3.75 },
  pads: [{ x: CX - 7.4, z: CZ - 2.1, color: '#cc0000' }, { x: CX - 7.4, z: CZ + 2.1, color: '#0b5394' }],
  padR: 0.8,
  bag: { x: CX, z: CZ - 0.9 },
};
export const ringGround = (x, z) => (Math.abs(x - CX) < RING.half && Math.abs(z - CZ) < RING.half ? RING.h : 0);
const RED = '#cc0000', BLUE = '#0b5394', ROUNDS = 3, ROUND_S = 60;
const P_ = { jab: { dmg: 7, cost: 7, cd: 0.38, delay: 0.08, range: 1.5 }, hook: { dmg: 15, cost: 16, cd: 0.85, delay: 0.24, range: 1.3 } };
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const angTo = (a, ry) => { const d = Math.atan2(Math.sin(a - ry), Math.cos(a - ry)); return Math.abs(d); };

export function buildBoxing(scene, statics) {
  const R = RING, add = (o) => (statics.add(o), o);
  // 바닥 단: 나무 옆판 + 파란 캔버스 + 흰 테두리
  add(at(mk(new THREE.BoxGeometry(R.half * 2, R.h - 0.05, R.half * 2), tmat('darkwood', 2, 0.3)), CX, (R.h - 0.05) / 2, CZ));
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
  g.fillStyle = '#2f5d8a'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#3a6b9c'; g.fillRect(40, 40, 432, 432);
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 6; g.beginPath(); g.arc(256, 256, 70, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '900 54px Montserrat, Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EP', 256, 258);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const top = new THREE.Mesh(new THREE.BoxGeometry(R.half * 2 + 0.1, 0.06, R.half * 2 + 0.1), [lit('#e8e8e8'), lit('#e8e8e8'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), lit('#e8e8e8'), lit('#e8e8e8'), lit('#e8e8e8')]);
  top.position.set(CX, R.h - 0.03, CZ); top.receiveShadow = true; top.castShadow = true; top.name = 'live-canvas'; scene.add(top);
  // 계단 두 개(서쪽, 발판 쪽)
  for (let i = 0; i < 2; i++) add(at(mk(new THREE.BoxGeometry(0.4, (R.h * (i + 1)) / 3, 1.2), tmat('darkwood', 0.4, 0.2)), CX - R.half - 0.6 + i * 0.4, (R.h * (i + 1)) / 6, CZ));
  // 코너 기둥(빨강·파랑·흰) + 로프 3줄
  const cols = [RED, '#ffffff', BLUE, '#ffffff'], corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  corners.forEach(([sx, sz], i) => {
    add(at(mk(new THREE.CylinderGeometry(0.07, 0.07, 1.45, 10), '#cfd2d6', { flat: false }), CX + sx * R.rope, R.h + 0.72, CZ + sz * R.rope));
    add(at(mk(new THREE.BoxGeometry(0.2, 1.0, 0.2), cols[i], { flat: false }), CX + sx * R.rope, R.h + 0.75, CZ + sz * R.rope));
  });
  const ropeM = lit('#f3f3f3', { flat: false, rough: 0.5 }), ropeR = lit('#cc0000', { flat: false, rough: 0.5 });
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4], len = R.rope * 2;
    const r = mk(new THREE.CylinderGeometry(0.03, 0.03, len, 8), k === 1 ? ropeR : ropeM);
    r.rotation.z = Math.PI / 2; r.rotation.y = ax === bx ? Math.PI / 2 : 0;
    r.position.set(CX + ((ax + bx) / 2) * R.rope, R.h + 0.45 + k * 0.38, CZ + ((az + bz) / 2) * R.rope); add(r);
  }
  // 정자: 나무 기둥 4개 + 초록 동판 지붕 + 가운데 들보(샌드백)
  const wood = tmat('wood', 1, 2), roof = lit('#5b8f7a', { flat: true, rough: 0.6 });
  const colliders = [];
  for (const [sx, sz] of corners) {
    const x = CX + sx * 4.6, z = CZ + sz * 4.6;
    add(at(mk(new THREE.CylinderGeometry(0.16, 0.2, 4.7, 12), wood), x, 2.35, z));
    add(at(mk(new THREE.BoxGeometry(0.5, 0.3, 0.5), lit('#bdb5a6')), x, 0.15, z));
    colliders.push({ x, z, r: 0.3 });
  }
  for (const s of [-1, 1]) {
    add(at(mk(new THREE.BoxGeometry(9.6, 0.28, 0.24), wood), CX, 4.7, CZ + s * 4.6));
    add(at(mk(new THREE.BoxGeometry(0.24, 0.28, 9.6), wood), CX + s * 4.6, 4.7, CZ));
  }
  add(at(mk(new THREE.BoxGeometry(0.2, 0.2, 9.4), wood), CX, 4.75, CZ));
  const cap = mk(new THREE.ConeGeometry(7.6, 2.0, 4, 1), roof); cap.rotation.y = Math.PI / 4; add(at(cap, CX, 5.85, CZ));
  add(at(mk(new THREE.BoxGeometry(10.6, 0.16, 10.6), lit('#4a7a66')), CX, 4.9, CZ));
  add(at(mk(new THREE.SphereGeometry(0.22, 12, 8), lit('#d9b45a', { flat: false, rough: 0.3 })), CX, 6.95, CZ));
  // 샌드백(연습 때만 보인다)
  const bag = new THREE.Group(); bag.name = 'live-bag'; bag.position.set(R.bag.x, 4.6, R.bag.z);
  const chain = mk(new THREE.CylinderGeometry(0.015, 0.015, 1.7, 6), '#555a60', { flat: false }); chain.position.y = -0.85; bag.add(chain);
  const body = mk(new THREE.CylinderGeometry(0.26, 0.26, 1.15, 18), '#8b2e2e', { flat: false }); body.position.y = -2.25; bag.add(body);
  const band = mk(new THREE.CylinderGeometry(0.265, 0.265, 0.12, 18), '#1b1d21', { flat: false }); band.position.y = -1.85; bag.add(band);
  scene.add(bag);
  const pads = makePads(scene, R.pads);
  courtSign(add, R.pads[0].x - 1.7, R.rect.z0 - 0.4, 'Boxing', '1v1', colliders);
  return { pads, colliders, bag, rect: { ...R.rect } };
}

export function createBoxing(ctx) {
  const { net, me, P, posOf, avatarOf } = ctx;
  const bag = ctx.built.bag;
  const BG = { ax: 0, az: 0, vx: 0, vz: 0, seen: 0 };
  const L = { guard: false, hookT: 0, cd: 0, flinch: 0, seenFx: 0 };
  const H = { cd: {}, pending: [], at: 0, regenGuard: {} };
  const now = () => performance.now() / 1000;
  let A = null;
  const other = (G, u) => (u === G.red ? G.blue : G.red);
  const ryOf = (uid) => (uid === me.uid ? P.ry : net.remote.get(uid)?.ry || 0);

  function strike(G, uid, kind) {
    const k = P_[kind], a = posOf(uid); if (!a) return;
    const st = G.st[uid] ?? 100, weak = st < k.cost;
    G.st[uid] = Math.max(0, st - k.cost);
    if (G.solo) {
      const bx = RING.bag.x + BG.ax * 2.2, bz = RING.bag.z + BG.az * 2.2;
      if (d2(a.x, a.z, bx, bz) < k.range + 0.1 && angTo(Math.atan2(bx - a.x, bz - a.z), ryOf(uid)) < 1.0) {
        const pw = Math.round(k.dmg * (weak ? 0.4 : 1));
        G.hits = (G.hits || 0) + 1; G.power = (G.power || 0) + pw;
        G.bag = { id: Date.now() + Math.random(), x: Math.sin(ryOf(uid)) * pw * 0.012, z: Math.cos(ryOf(uid)) * pw * 0.012 };
        A.push();
      }
      return;
    }
    if (G.phase !== 'fight') return;
    const o = other(G, uid), b = posOf(o); if (!b) return;
    const dist = d2(a.x, a.z, b.x, b.z);
    if (dist > k.range || angTo(Math.atan2(b.x - a.x, b.z - a.z), ryOf(uid)) > 0.95) return;
    let dmg = k.dmg * (weak ? 0.4 : 1) * (0.9 + Math.random() * 0.2), blocked = false;
    const faces = angTo(Math.atan2(a.x - b.x, a.z - b.z), ryOf(o)) < 1.2;
    if (G.guard[o] && faces && (G.st[o] ?? 0) > 0) { blocked = true; dmg *= 0.15; G.st[o] = Math.max(0, (G.st[o] ?? 0) - (kind === 'hook' ? 16 : 9)); }
    dmg = Math.round(dmg);
    G.hp[o] = Math.max(0, G.hp[o] - dmg); G.dmg[uid] = (G.dmg[uid] || 0) + dmg;
    G.fx = { id: Date.now() + Math.random(), to: o, by: uid, k: blocked ? 'block' : kind };
    if (G.hp[o] <= 0) {
      G.kd[o] = (G.kd[o] || 0) + 1;
      if (G.kd[o] >= 3) { A.over(uid, `KO!  ${G.names[uid]} wins`); return; }
      G.phase = 'down'; H.at = now() + 3; A.msg(`Down!  ${G.names[o]} (${G.kd[o]})`);
    } else if (blocked) A.msg('Blocked');
    A.push();
  }
  function decision(G) {
    const a = G.dmg[G.red] || 0, b = G.dmg[G.blue] || 0;
    if (a === b) A.over(null, 'Draw'); else { const w = a > b ? G.red : G.blue; A.over(w, `${G.names[w]} wins on points`); }
  }
  function myPose() {
    if (!A || !A.mine || A.G.phase === 'over') return null;
    if (L.hookT > 0) return 'hook';
    return L.guard ? 'guard' : 'fight';
  }
  const game = {
    init(G) {
      Object.assign(G, { hp: { [G.red]: 100, [G.blue]: 100 }, st: { [G.red]: 100, [G.blue]: 100 }, kd: {}, dmg: {}, guard: {}, round: 1, tl: ROUND_S, phase: 'check', fx: null });
      G.msg = { id: Date.now(), t: 'Round 1' }; H.at = now() + 1.4; H.pending = [];
    },
    initSolo(G) { const u = G.red || G.blue; Object.assign(G, { st: { [u]: 100 }, hits: 0, power: 0, bag: null, guard: {} }); G.msg = { id: Date.now(), t: 'Practice' }; },
    spot(G, uid) {
      if (G.solo) return { x: RING.bag.x, z: RING.bag.z + 1.25, ry: Math.PI };
      return uid === G.red ? { x: CX, z: CZ - 1.6, ry: 0 } : { x: CX, z: CZ + 1.6, ry: Math.PI };
    },
    state(G, prev) {
      if (G.bag && G.bag.id !== BG.seen) { BG.seen = G.bag.id; BG.vx += G.bag.x * 9; BG.vz += G.bag.z * 9; }
      if (G.fx && G.fx.id !== L.seenFx) {
        L.seenFx = G.fx.id;
        const av = avatarOf(G.fx.to); if (av) av.flinch = G.fx.k === 'block' ? 0.12 : 0.3;
        if (G.fx.to === me.uid && G.fx.k !== 'block') { const b = posOf(G.fx.by); if (b) { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1, push = G.fx.k === 'hook' ? 0.45 : 0.22; P.x += (dx / d) * push; P.z += (dz / d) * push; } }
      }
      if (prev && prev.check !== G.check) L.guard = false;
    },
    input(uid, m, G) {
      if (m.a === 'guard') { G.guard[uid] = !!m.on; return; }
      const k = P_[m.a]; if (!k) return;
      if ((H.cd[uid] || 0) > now()) return;
      H.cd[uid] = now() + k.cd * 0.85;
      H.pending.push({ at: now() + k.delay, uid, kind: m.a });
    },
    hostStep(dt, G) {
      for (const u of [G.red, G.blue]) if (u && G.st[u] !== undefined) G.st[u] = Math.min(100, G.st[u] + dt * (G.guard[u] ? 5 : 13));
      for (let i = H.pending.length - 1; i >= 0; i--) { const p = H.pending[i]; if (now() >= p.at) { H.pending.splice(i, 1); strike(G, p.uid, p.kind); if (!A.G || A.G.phase === 'over') return; } }
      if (G.solo) return;
      if (G.phase === 'check' && now() > H.at) { G.phase = 'fight'; A.msg('Fight!'); A.push(); }
      else if (G.phase === 'fight') {
        G.tl = Math.max(0, G.tl - dt);
        if (G.tl <= 0) {
          if (G.round >= ROUNDS) { decision(G); return; }
          G.phase = 'break'; H.at = now() + 3; A.msg(`End of round ${G.round}`); A.push();
        }
      } else if (G.phase === 'down' && now() > H.at) {
        for (const u of [G.red, G.blue]) if (G.hp[u] <= 0) G.hp[u] = 55;
        G.phase = 'check'; G.check++; H.at = now() + 1.2; A.msg('Box!'); A.push();
      } else if (G.phase === 'break' && now() > H.at) {
        G.round++; G.tl = ROUND_S; G.st[G.red] = G.st[G.blue] = 100;
        G.phase = 'check'; G.check++; H.at = now() + 1.2; A.msg(`Round ${G.round}`); A.push();
      }
    },
    frame(dt, G) {
      L.hookT = Math.max(0, L.hookT - dt); L.cd = Math.max(0, L.cd - dt);
      // 샌드백: 감쇠 진자
      BG.vx += (-BG.ax * 9.8 / 2.2) * dt; BG.vz += (-BG.az * 9.8 / 2.2) * dt; BG.vx *= 1 - dt * 1.2; BG.vz *= 1 - dt * 1.2;
      BG.ax += BG.vx * dt; BG.az += BG.vz * dt;
      bag.rotation.set(BG.az, 0, -BG.ax);
      bag.visible = !!G.solo;
    },
    dress(G, on) { for (const [u, c] of [[G.red, RED], [G.blue, BLUE]]) if (u) avatarOf(u)?.setGear(on ? 'gloves' : null, c); },
    ended() { L.guard = false; bag.visible = true; },
    face(G) {
      if (G.solo) return Math.atan2(RING.bag.x - P.x, RING.bag.z - P.z);
      const o = posOf(other(G, me.uid)); return o ? Math.atan2(o.x - P.x, o.z - P.z) : null;
    },
    area() { const r = RING.rope - 0.35; return { x0: CX - r, x1: CX + r, z0: CZ - r, z1: CZ + r }; },
    score(G) {
      if (G.solo) { const u = G.red || G.blue; return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.hits || 0}</b><small>Punches · power ${G.power || 0} · waiting for a player</small>`; }
      const bar = (u, c) => `<i class="bx-hp" style="--c:${c}"><u style="width:${Math.max(0, G.hp[u])}%"></u><s style="width:${Math.max(0, G.st[u] ?? 0)}%"></s></i>`;
      const kd = (u) => '<i class="bx-kd"></i>'.repeat(G.kd[u] || 0);
      const t = Math.ceil(G.tl), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      return `<span class="bb-team" style="--c:${RED}">${esc(G.names[G.red])}${kd(G.red)}</span>${bar(G.red, RED)}<b class="bx-clock">${G.phase === 'over' ? 'Final' : clock}</b>${bar(G.blue, BLUE)}<span class="bb-team" style="--c:${BLUE}">${kd(G.blue)}${esc(G.names[G.blue])}</span><small>Round ${G.round} of ${ROUNDS}</small>`;
    },
    hint(G) { return G.solo ? 'F  Jab     Q / E  Hook' : 'F  Jab     Q / E  Hook     Hold Shift  Guard'; },
    pose() { return myPose(); },
    speed() { return L.guard ? 0.5 : 0.85; },
  };
  function attack(kind) {
    if (!A || !A.mine) return false;
    const G = A.G; if (L.cd > 0 || L.guard || (!G.solo && G.phase !== 'fight')) return true;
    L.cd = P_[kind].cd;
    if (kind === 'jab') ctx.punch(); else L.hookT = 0.38;
    A.send({ a: kind });
    return true;
  }
  function guard(on) {
    if (!A || !A.mine) return false;
    if (L.guard === on) return true;
    L.guard = on; A.send({ a: 'guard', on });
    return true;
  }
  const arena = createArena({
    key: 'bx', title: 'Boxing', ...ctx,
    pads: RING.pads, padObjs: ctx.built.pads, padR: RING.padR,
    area: game.area(), cam: { x0: CX - 4.3, x1: CX + 4.3, z0: CZ - 4.3, z1: CZ + 4.3 },
    center: { x: CX, z: CZ }, game,
  });
  A = arena.A;
  return Object.assign(arena, {
    press: () => attack('jab'), release: () => !!A.mine, cancel() {}, cross: () => attack('hook'),
    sit: () => guard(true), sitUp: () => guard(false),
    jump: (src) => (src === 'touch' && A.mine ? attack('hook') : false),
    labels: () => ({ hit: 'Jab', sit: 'Guard', jump: 'Hook', ready: L.guard }),
  });
}
