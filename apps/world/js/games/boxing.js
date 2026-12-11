// 복싱(공원 정자 아래 링). 조작은 단순하게:
//  · 클릭·Hit: 왼손·오른손을 번갈아 펀치(같은 손은 0.3초마다)
//  · Shift 누르고 있기: 가드(막는 비율은 Games 원작 BLOCK 표, 맞으면 스태미나가 깎이고 0 이면 가드가 풀림)
//  · Alt+클릭: 발차기(느리지만 멀리·세게)
//  · 연타 콤보·카운터(상대가 칠 때 맞히면) 배수는 그대로 남겼다
//  · 체력이 0 이면 다운 → 3초 뒤 저절로 일어난다(세 번 다운이면 KO). 3라운드 × 60초, 끝까지 가면 준 데미지로 판정
//  · 혼자 발판에 서면 연습: 링 가운데 샌드백을 친다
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
// 원작 ATK(w 준비, a 맞는 순간, r 회복, cd 같은 손 재사용)
const ATK = {
  jab: { w: 0.09, a: 0.09, r: 0.2, dmg: 6, range: 1.6, cost: 6, stun: 0.22, cd: 0.3 },
  kick: { w: 0.26, a: 0.15, r: 0.38, dmg: 13, range: 1.9, cost: 16, stun: 0.45, cd: 1.6 },
};
const COMBO_WIN = 2.5, COMBO_STEP = 0.08, COMBO_MAX = 0.3, DOWN_S = 3;
const BLOCK = { jab: 0.12, kick: 0.35 };
const rnd = (a, b) => a + Math.random() * (b - a);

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
  // 서쪽 링 계단(출구): 여기 앞 원에 서 있으면 링 밖으로
  for (let i = 0; i < 3; i++) add(at(mk(new THREE.BoxGeometry(0.32, (R.h / 3) * (i + 1), 1.0), tmat('darkwood', 0.3, 0.3)), CX - R.half - 0.16 - (2 - i) * 0.32, ((R.h / 3) * (i + 1)) / 2, CZ));
  return { pads, colliders, bag, rect: { ...R.rect } };
}

export function createBoxing(ctx) {
  const { net, me, P, posOf, avatarOf, ui } = ctx;
  const bag = ctx.built.bag;
  const BG = { ax: 0, az: 0, vx: 0, vz: 0, seen: 0 };
  // 내 쪽: 다음 손·동작·가드·경직
  const L = { hand: -1, act: null, guard: false, stunUntil: 0, next: 0, cd: {}, seenFx: 0, touchGuard: false };
  // 호스트 쪽: 선수별 판정 상태
  const H = { f: {}, at: 0, downAt: 0 };
  const keys = new Set();
  addEventListener('keydown', (e) => { keys.add(e.code); if ((e.code === 'AltLeft' || e.code === 'AltRight') && A && A.mine) e.preventDefault(); }, true);
  addEventListener('keyup', (e) => { keys.delete(e.code); if ((e.code === 'AltLeft' || e.code === 'AltRight') && A && A.mine) e.preventDefault(); }, true);
  addEventListener('blur', () => keys.clear());
  const now = () => performance.now() / 1000;
  let A = null;
  const other = (G, u) => (u === G.red ? G.blue : G.red);
  const ryOf = (uid) => (uid === me.uid ? P.ry : net.remote.get(uid)?.ry || 0);
  const F = (uid) => (H.f[uid] ||= { cd: {}, act: null, guard: false, combo: 0, comboUntil: 0, stunUntil: 0, gbUntil: 0 });
  const bagPos = () => ({ x: RING.bag.x + BG.ax * 2.2, z: RING.bag.z + BG.az * 2.2 });
  const fx = (G, o) => { G.fx = { id: Date.now() + Math.random(), ...o }; };

  // ── 호스트: 공격 시작 → 준비 시간(w) 뒤에 판정 ──
  function startAtk(G, uid, m) {
    if (!G.solo && G.phase !== 'fight') return;
    const f = F(uid), A_ = ATK[m.type]; if (!A_ || f.act || now() < f.stunUntil) return;
    const key = m.type + (m.type === 'jab' ? (m.hand < 0 ? 'L' : 'R') : '');
    if ((f.cd[key] || 0) > now() + 0.12) return;
    const st = G.st[uid] ?? 100;
    if (st < A_.cost * 0.6) { fx(G, { by: uid, to: null, txt: 'NO STAMINA' }); A.push(); return; }
    G.st[uid] = Math.max(0, st - A_.cost); f.cd[key] = now() + A_.cd;
    f.act = { type: m.type, t0: now(), hitAt: now() + A_.w, end: now() + A_.w + A_.a + A_.r * (m.type === 'jab' ? 0.5 : 1), hit: false };
    A.push();
  }
  function resolve(G, uid) {
    const f = F(uid), act = f.act, A_ = ATK[act.type], a = posOf(uid); if (!a) return;
    const st = G.st[uid] ?? 100;
    let dmg = A_.dmg * (0.6 + (0.4 * st) / 100) * rnd(0.9, 1.12);
    const nCombo = (now() < f.comboUntil ? f.combo : 0) + 1;
    dmg *= 1 + Math.min(COMBO_MAX, Math.max(0, nCombo - 2) * COMBO_STEP);
    const ry = ryOf(uid);
    if (G.solo) {
      const b = bagPos(), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      if (d > A_.range + 0.35 || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.55) return;
      f.combo = nCombo; f.comboUntil = now() + COMBO_WIN;
      G.hits = (G.hits || 0) + 1; G.power = (G.power || 0) + Math.round(dmg);
      const k = dmg * 0.012;
      G.bag = { id: Date.now() + Math.random(), x: (dx / d) * k, z: (dz / d) * k };
      fx(G, { by: uid, to: 'bag', txt: nCombo >= 3 ? `${nCombo} HIT COMBO` : act.type === 'kick' ? `KICK ${Math.round(dmg)}` : '' });
      A.push(); return;
    }
    const o = other(G, uid), b = posOf(o); if (!b) return;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    if (d > A_.range + 0.2 || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.55) return;
    const g = F(o);
    if (g.guard && now() >= g.gbUntil) {
      dmg *= BLOCK[act.type];
      G.st[o] = Math.max(0, (G.st[o] ?? 0) - A_.dmg * 1.3); G.hp[o] -= dmg;
      const gb = G.st[o] <= 0; if (gb) { g.guard = false; g.gbUntil = now() + 0.7; g.stunUntil = now() + 0.7; }
      fx(G, { by: uid, to: o, k: 'block', kb: 0.15, stun: gb ? 0.7 : 0, gb, txt: gb ? 'GUARD BREAK!' : 'BLOCKED', txtD: gb ? 'GUARD BROKEN' : '' });
    } else {
      let counter = false;
      if (g.act && now() < g.act.hitAt + ATK[g.act.type].a) { counter = true; dmg *= 1.35; g.act = null; }
      G.hp[o] -= dmg;
      const stun = A_.stun * (counter ? 1.6 : 1); g.stunUntil = now() + stun;
      f.combo = nCombo; f.comboUntil = now() + COMBO_WIN; g.combo = 0;
      const big = act.type === 'kick' || counter;
      const txt = counter ? 'COUNTER!' : act.type === 'kick' ? 'KICK!' : nCombo >= 3 ? `${nCombo} HIT COMBO` : '';
      fx(G, { by: uid, to: o, k: big ? 'big' : 'hit', kb: big ? 0.45 : 0.22, stun, txt });
    }
    G.dmg[uid] = (G.dmg[uid] || 0) + Math.max(0, dmg);
    G.hp[o] = Math.max(0, G.hp[o]);
    if (G.hp[o] <= 0) {
      G.kd[o] = (G.kd[o] || 0) + 1;
      if (G.kd[o] >= 3) { A.over(uid, `KO!  ${G.names[uid]} wins`); return; }
      F(o).act = null; F(o).guard = false;
      G.phase = 'down'; G.down = { uid: o }; H.downAt = now();
      A.msg(`Down!  ${G.names[o]}`);
    }
    A.push();
  }
  function decision(G) {
    const a = G.dmg[G.red] || 0, b = G.dmg[G.blue] || 0;
    if (Math.round(a) === Math.round(b)) A.over(null, 'Draw'); else { const w = a > b ? G.red : G.blue; A.over(w, `${G.names[w]} wins on points`); }
  }

  // ── 내 입력 ──
  const downMe = () => !!(A && A.G && A.G.phase === 'down' && A.G.down && A.G.down.uid === me.uid);
  const canAct = (G) => A && A.mine && G && (G.solo || G.phase === 'fight') && now() >= L.stunUntil && !downMe();
  const altHeld = () => keys.has('AltLeft') || keys.has('AltRight');
  function fire(type) {
    const G = A.G; if (!canAct(G)) return;
    if (now() < L.next) return;
    const hand = type === 'jab' ? -L.hand : 0, key = type + (type === 'jab' ? (hand < 0 ? 'L' : 'R') : '');
    if ((L.cd[key] || 0) > now() + 0.12) return;
    if ((G.st[me.uid] ?? 100) < ATK[type].cost * 0.6) { A.say('NO STAMINA'); return; }
    const A_ = ATK[type];
    L.cd[key] = now() + A_.cd; L.next = now() + (type === 'jab' ? 0.15 : A_.w + A_.a + A_.r * 0.6);
    if (type === 'jab') { L.hand = hand; if (hand > 0) ctx.punch(); L.act = { pose: hand < 0 ? 'jabL' : null, until: now() + 0.22 }; }
    else L.act = { pose: 'kick', until: now() + A_.w + A_.a + A_.r };
    A.send({ a: 'atk', type, hand });
  }
  function setGuard(on) { if (on === L.guard) return; L.guard = on; A.send({ a: 'def', g: on ? 1 : 0 }); }
  function press(src, alt) {
    if (!A || !A.mine) return false;
    fire(alt || altHeld() ? 'kick' : 'jab');
    return true;
  }
  function release() { return !!(A && A.mine); }
  function jump(src) {
    if (!A || !A.mine) return false;
    if (src === 'touch') fire('kick'); // 모바일 Jump = 킥
    return true;
  }
  function myPose(G) {
    if (!A || !A.mine || G.phase === 'over') return null;
    if (downMe()) return 'down';
    if (L.act && now() < L.act.until && L.act.pose) return L.act.pose;
    return L.guard ? 'guard' : 'fight';
  }

  const game = {
    init(G) {
      Object.assign(G, { hp: { [G.red]: 100, [G.blue]: 100 }, st: { [G.red]: 100, [G.blue]: 100 }, kd: {}, dmg: {}, round: 1, tl: ROUND_S, phase: 'check', fx: null, down: null });
      G.msg = { id: Date.now(), t: 'Round 1' }; H.at = now() + 1.4; H.f = {};
    },
    initSolo(G) { const u = G.red || G.blue; Object.assign(G, { st: { [u]: 100 }, hits: 0, power: 0, bag: null }); G.msg = { id: Date.now(), t: 'Practice' }; H.f = {}; },
    spot(G, uid) {
      if (G.solo) return { x: RING.bag.x, z: RING.bag.z + 1.25, ry: Math.PI };
      return uid === G.red ? { x: CX, z: CZ - 1.6, ry: 0 } : { x: CX, z: CZ + 1.6, ry: Math.PI };
    },
    state(G, prev) {
      if (G.bag && G.bag.id !== BG.seen) { BG.seen = G.bag.id; BG.vx += G.bag.x * 9; BG.vz += G.bag.z * 9; }
      if (G.fx && G.fx.id !== L.seenFx) {
        L.seenFx = G.fx.id; const e = G.fx;
        if (e.to && e.to !== 'bag') { const av = avatarOf(e.to); if (av && e.k !== 'miss') av.flinch = e.k === 'block' ? 0.12 : 0.3; }
        if (e.by === me.uid && e.txt) A.say(e.txt);
        if (e.to === me.uid) {
          if (e.txtD) A.say(e.txtD);
          if (e.stun) L.stunUntil = now() + e.stun;
          if (e.gb) L.guard = false;
          if (e.kb) { const b = posOf(e.by); if (b) { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1; P.x += (dx / d) * e.kb; P.z += (dz / d) * e.kb; } }
        }
      }
      if (prev && prev.check !== G.check) { L.guard = false; L.act = null; }
    },
    input(uid, m, G) {
      const f = F(uid);
      if (m.a === 'def') { f.guard = !!m.g && now() >= f.gbUntil; return; }
      if (m.a === 'atk') startAtk(G, uid, m);
    },
    hostStep(dt, G) {
      for (const u of [G.red, G.blue]) {
        if (!u || G.st[u] === undefined) continue;
        const f = F(u);
        if (f.act) { if (!f.act.hit && now() >= f.act.hitAt) { f.act.hit = true; resolve(G, u); if (!A.G || A.G.phase === 'over') return; } if (f.act && now() >= f.act.end) f.act = null; }
        else G.st[u] = Math.min(100, G.st[u] + dt * (f.guard ? 5 : 13));
      }
      if (G.solo) return;
      if (G.phase === 'check' && now() > H.at) { G.phase = 'fight'; A.msg('Fight!'); A.push(); }
      else if (G.phase === 'fight') {
        G.tl = Math.max(0, G.tl - dt);
        if (G.tl <= 0) {
          if (G.round >= ROUNDS) { decision(G); return; }
          G.phase = 'break'; H.at = now() + 3; A.msg(`End of round ${G.round}`); A.push();
        }
      } else if (G.phase === 'down') {
        const D = G.down; // 3초 뒤 저절로 일어난다
        if (now() - H.downAt >= DOWN_S) {
          G.hp[D.uid] = Math.max(25, 60 - G.kd[D.uid] * 12); G.st[D.uid] = Math.max(G.st[D.uid], 50);
          G.down = null; G.phase = 'check'; G.check++; H.at = now() + 1.0; A.msg('Box!'); A.push();
        }
      } else if (G.phase === 'break' && now() > H.at) {
        G.round++; G.tl = ROUND_S; G.st[G.red] = G.st[G.blue] = 100;
        G.phase = 'check'; G.check++; H.at = now() + 1.2; A.msg(`Round ${G.round}`); A.push();
      }
    },
    frame(dt, G) {
      if (A.mine) {
        const sh = keys.has('ShiftLeft') || keys.has('ShiftRight') || L.touchGuard;
        setGuard(sh && !downMe());
      }
      // 샌드백: 감쇠 진자
      BG.vx += ((-BG.ax * 9.8) / 2.2) * dt; BG.vz += ((-BG.az * 9.8) / 2.2) * dt; BG.vx *= 1 - dt * 1.2; BG.vz *= 1 - dt * 1.2;
      BG.ax += BG.vx * dt; BG.az += BG.vz * dt;
      bag.rotation.set(BG.az, 0, -BG.ax);
      bag.visible = !!G.solo;
    },
    dress(G, on) { for (const [u, c] of [[G.red, RED], [G.blue, BLUE]]) if (u) avatarOf(u)?.setGear(on ? 'gloves' : null, c); },
    ended() { L.guard = false; L.touchGuard = false; L.act = null; ui.gauge.hidden = true; bag.visible = true; },
    face(G) {
      if (G.solo) { const b = bagPos(); return Math.atan2(b.x - P.x, b.z - P.z); }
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
    hint(G) {
      if (downMe()) return 'Down';
      return 'Click Punch (L/R)   Shift Guard   Alt+Click Kick';
    },
    pose(G) { return myPose(G); },
    speed(G) { return downMe() ? 0 : L.guard ? 0.5 : 0.85; },
  };
  const arena = createArena({
    key: 'bx', title: 'Boxing', ...ctx,
    pads: RING.pads, padObjs: ctx.built.pads, padR: RING.padR,
    exits: [{ x: CX - (RING.rope - 0.35) + 0.25, y: RING.h, z: CZ, out: { x: CX - RING.half - 1.6, z: CZ, ry: -Math.PI / 2 } }],
    area: game.area(), cam: { x0: CX - 4.3, x1: CX + 4.3, z0: CZ - 4.3, z1: CZ + 4.3 },
    center: { x: CX, z: CZ }, game,
  });
  A = arena.A;
  // 모바일: Hit = 펀치, Sit 누르는 동안 = 가드, Jump = 킥
  return Object.assign(arena, {
    press, release, cancel() {}, cross: () => !!(A && A.mine),
    sit: () => { if (!A.mine) return false; if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) L.touchGuard = true; return true; },
    sitUp: () => { if (!A.mine) return false; L.touchGuard = false; return true; },
    jump,
    labels: () => ({ hit: 'Punch', sit: 'Guard', jump: 'Kick', ready: L.guard }),
  });
}
