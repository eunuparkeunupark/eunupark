// 복싱(공원 정자 아래 링). Games 의 Boxing(apps/games/boxing) 조작과 판정을 옮겨 왔다:
//  · 클릭·F 잽. 길게 누르면 차징 → 떼면 강한 훅(1.2초에 최대, 너무 오래 쥐면 약해짐). 1 누르고 클릭 어퍼컷, 2 누르고 클릭 킥
//  · 카메라를 내려다보면 바디, 아니면 헤드를 노린다. Q / E 제끼기(잽·훅 피함, 막 피하면 PERFECT → 다음 한 방 1.6배)
//  · Shift 누르고 있기 수그리기(어퍼컷 말고 헤드는 빗나감, 어퍼컷엔 1.4배), Space 누르고 있기 가드(막는 비율은 원작 BLOCK 표), Space 두 번 대시
//  · 연타 콤보·카운터(상대가 칠 때 맞히면 1.35배)·필살기 게이지(100% 면 다음 훅이 가드 무시 1.5배)·스태미나
//  · 체력이 0 이면 다운: Space 연타로 일어난다(10 카운트면 KO, 세 번 다운이면 KO). 3라운드 × 60초, 끝까지 가면 준 데미지로 판정
//  · 혼자 발판에 서면 연습: 링 가운데 샌드백을 같은 기술로 친다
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
// 원작 ATK(w 준비, a 맞는 순간, r 회복, cd 같은 손 재사용). 잽·훅은 양손을 번갈아 써서 cd 를 반으로 둔다
const ATK = {
  jab: { w: 0.09, a: 0.09, r: 0.22, dmg: 5, range: 1.6, cost: 6, stun: 0.2, cd: 0.3 },
  hook: { w: 0.2, a: 0.12, r: 0.3, dmg: 10, range: 1.45, cost: 12, stun: 0.35, cd: 0.7 },
  upper: { w: 0.16, a: 0.1, r: 0.3, dmg: 11, range: 1.35, cost: 12, stun: 0.42, cd: 1.6 },
  kick: { w: 0.28, a: 0.15, r: 0.4, dmg: 13, range: 1.9, cost: 16, stun: 0.45, cd: 2.4 },
};
const SLIP = 0.45, SLIP_CD = 1.1, DASH_CD = 1.5, TAP_T = 0.22;
const CHARGE_T = 1.2, CHARGE_OVER = 1.0, CHARGE_DMG = 1.3;
const COMBO_WIN = 2.5, COMBO_STEP = 0.08, COMBO_MAX = 0.3, PERFECT_WIN = 0.22, SP_HIT = 1.6, SP_TAKEN = 2.2, SPECIAL_DMG = 1.5;
const BLOCK = { head: { jab: 0.12, hook: 0.12, upper: 0.5, kick: 0.35 }, body: { jab: 0.5, hook: 0.5, upper: 0.5, kick: 0.5 } };
const LABEL = { jab: 'JAB', hook: 'HOOK', upper: 'UPPERCUT', kick: 'KICK' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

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
  // 내 쪽: 차징·동작·가드·수그리기·제끼기·대시·경직
  const L = { chg: null, act: null, guard: false, duck: false, slipUntil: 0, slipDir: 1, slipCd: 0, dash: 0, dashCd: 0, ddx: 0, ddz: 0, lastSpace: 0, stunUntil: 0, gbUntil: 0, cd: {}, seenFx: 0, px: 0, pz: 0, vx: 0, vz: 0 };
  // 호스트 쪽: 선수별 판정 상태
  const H = { f: {}, at: 0, downAt: 0, lastN: 0 };
  const keys = new Set();
  addEventListener('keydown', (e) => keys.add(e.code), true);
  addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space' && A && A.mine && L.guard) setDef(false, L.duck); }, true);
  addEventListener('blur', () => keys.clear());
  const now = () => performance.now() / 1000;
  let A = null;
  const other = (G, u) => (u === G.red ? G.blue : G.red);
  const ryOf = (uid) => (uid === me.uid ? P.ry : net.remote.get(uid)?.ry || 0);
  const F = (uid) => (H.f[uid] ||= { cd: {}, act: null, guard: false, duck: false, slipAt: -9, combo: 0, comboUntil: 0, counterUntil: 0, stunUntil: 0, gbUntil: 0 });
  const bagPos = () => ({ x: RING.bag.x + BG.ax * 2.2, z: RING.bag.z + BG.az * 2.2 });
  const fx = (G, o) => { G.fx = { id: Date.now() + Math.random(), ...o }; };

  // ── 호스트: 공격 시작 → 준비 시간(w) 뒤에 판정(원작 attack / resolveHit0) ──
  function startAtk(G, uid, m) {
    if (!G.solo && G.phase !== 'fight') return;
    const f = F(uid), A_ = ATK[m.type]; if (!A_ || f.act || now() < f.stunUntil) return;
    if ((f.cd[m.type] || 0) > now() + 0.15) return;
    const st = G.st[uid] ?? 100;
    if (st < A_.cost * 0.6) { fx(G, { by: uid, to: null, txt: 'NO STAMINA' }); A.push(); return; }
    G.st[uid] = Math.max(0, st - A_.cost); f.cd[m.type] = now() + A_.cd;
    let pw = clamp(+m.pw || 0, 0, 1), w = pw > 0 ? 0.06 : A_.w, special = false, dur = w + A_.a + A_.r;
    if (m.type === 'hook' && (G.sp[uid] || 0) >= 100) { G.sp[uid] = 0; special = true; pw = 1; w = 0.24; dur = w + A_.a + A_.r * 1.4; }
    f.act = { type: m.type, zone: m.zone === 'body' ? 'body' : 'head', pw, special, t0: now(), hitAt: now() + w, end: now() + dur, hit: false };
    if (special) fx(G, { by: uid, to: null, txt: 'SPECIAL!' });
    A.push();
  }
  function resolve(G, uid) {
    const f = F(uid), act = f.act, A_ = ATK[act.type], a = posOf(uid); if (!a) return;
    const zone = act.zone, head = zone === 'head', pw = act.pw, spec = act.special;
    const st = G.st[uid] ?? 100;
    let dmg = A_.dmg * (0.6 + (0.4 * st) / 100) * rnd(0.9, 1.12);
    if (head && act.type === 'kick') dmg *= 1.3;
    dmg *= 1 + CHARGE_DMG * pw;
    if (spec) dmg *= SPECIAL_DMG;
    const nCombo = (now() < f.comboUntil ? f.combo : 0) + 1;
    dmg *= 1 + Math.min(COMBO_MAX, Math.max(0, nCombo - 2) * COMBO_STEP);
    const ry = ryOf(uid);
    if (G.solo) {
      const b = bagPos(), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      if (d > A_.range + 0.25 * pw + 0.35 || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.55) return;
      f.combo = nCombo; f.comboUntil = now() + COMBO_WIN;
      G.hits = (G.hits || 0) + 1; G.power = (G.power || 0) + Math.round(dmg);
      G.sp[uid] = Math.min(100, (G.sp[uid] || 0) + dmg * SP_HIT * 0.6);
      const k = dmg * 0.012;
      G.bag = { id: Date.now() + Math.random(), x: (dx / d) * k, z: (dz / d) * k };
      fx(G, { by: uid, to: 'bag', txt: spec ? 'SPECIAL HIT!' : pw >= 0.95 ? 'FULL HOOK!' : nCombo >= 3 ? `${nCombo} HIT COMBO` : `${LABEL[act.type]} ${Math.round(dmg)}` });
      A.push(); return;
    }
    const o = other(G, uid), b = posOf(o); if (!b) return;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    if (d > A_.range + 0.25 * pw + 0.2 || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.55) return;
    const g = F(o);
    if (head && g.duck && act.type !== 'upper') { fx(G, { by: uid, to: o, k: 'miss', txt: 'MISS', txtD: 'DUCKED' }); A.push(); return; }
    const slipT = SLIP - (now() - g.slipAt), sk = slipT > 0 ? Math.sin(Math.PI * (1 - slipT / SLIP)) : 0;
    if (head && (act.type === 'jab' || act.type === 'hook') && sk > 0.3) {
      let txtD = 'SLIPPED';
      if (slipT > SLIP - PERFECT_WIN && !spec) { g.counterUntil = now() + 1.3; G.sp[o] = Math.min(100, (G.sp[o] || 0) + 8); txtD = 'PERFECT SLIP!'; }
      fx(G, { by: uid, to: o, k: 'miss', txt: 'MISS', txtD }); A.push(); return;
    }
    let ctr2 = false; if (now() < f.counterUntil) { dmg *= 1.6; f.counterUntil = 0; ctr2 = true; }
    if (!head) { dmg *= 0.85; G.st[o] = Math.max(0, (G.st[o] ?? 0) - dmg * 1.2); }
    let upDuck = false; if (act.type === 'upper' && g.duck) { dmg *= 1.4; upDuck = true; }
    if (g.guard && now() >= g.gbUntil && !spec) {
      dmg *= Math.min(1.3, Math.min(1, BLOCK[zone][act.type] + (pw >= 0.95 ? 0.25 : 0)));
      G.st[o] = Math.max(0, (G.st[o] ?? 0) - A_.dmg * 1.3); G.hp[o] -= dmg;
      G.sp[uid] = Math.min(100, (G.sp[uid] || 0) + dmg * 0.3); G.sp[o] = Math.min(100, (G.sp[o] || 0) + dmg * 0.8);
      const gb = G.st[o] <= 0; if (gb) { g.guard = false; g.gbUntil = now() + 0.7; g.stunUntil = now() + 0.7; }
      fx(G, { by: uid, to: o, k: 'block', kb: 0.15, stun: gb ? 0.7 : 0, gb, txt: gb ? 'GUARD BREAK!' : 'BLOCKED', txtD: gb ? 'GUARD BROKEN' : '' });
    } else {
      let counter = false;
      if (g.act && now() < g.act.hitAt + ATK[g.act.type].a) { counter = true; dmg *= 1.35; g.act = null; }
      G.hp[o] -= dmg;
      const stun = A_.stun * (counter ? 1.6 : 1) * (1 + 0.8 * pw); g.stunUntil = now() + stun;
      f.combo = nCombo; f.comboUntil = now() + COMBO_WIN; g.combo = 0;
      const low = G.hp[o] <= 40 ? 1.5 : 1;
      G.sp[uid] = Math.min(100, (G.sp[uid] || 0) + dmg * SP_HIT); G.sp[o] = Math.min(100, (G.sp[o] || 0) + dmg * SP_TAKEN * low);
      const big = act.type !== 'jab' || counter;
      const txt = spec ? 'SPECIAL HIT!' : ctr2 ? 'PERFECT COUNTER!' : pw >= 0.95 ? 'FULL HOOK!' : upDuck ? 'UPPERCUT!' : counter ? 'COUNTER!' : pw > 0.4 ? 'POWER HOOK' : !head ? 'BODY SHOT' : nCombo >= 3 ? `${nCombo} HIT COMBO` : '';
      fx(G, { by: uid, to: o, k: big ? 'big' : 'hit', kb: ((big ? 0.45 : 0.22) * (head ? 1 : 0.75) * (1 + 1.5 * pw)) + (spec ? 0.6 : 0), stun, txt, txtD: !head ? 'BODY HIT' : '' });
    }
    G.dmg[uid] = (G.dmg[uid] || 0) + Math.max(0, dmg);
    G.hp[o] = Math.max(0, G.hp[o]);
    if (G.hp[o] <= 0) {
      G.kd[o] = (G.kd[o] || 0) + 1;
      if (G.kd[o] >= 3) { A.over(uid, `KO!  ${G.names[uid]} wins`); return; }
      F(o).act = null; F(o).guard = false;
      G.phase = 'down'; G.down = { uid: o, need: 5 + (G.kd[o] - 1) * 2, ups: 0 }; H.downAt = now(); H.lastN = 0;
      A.msg(`Down!  ${G.names[o]}`);
    }
    A.push();
  }
  function decision(G) {
    const a = G.dmg[G.red] || 0, b = G.dmg[G.blue] || 0;
    if (Math.round(a) === Math.round(b)) A.over(null, 'Draw'); else { const w = a > b ? G.red : G.blue; A.over(w, `${G.names[w]} wins on points`); }
  }

  // ── 내 입력 ──
  const zone = () => ((window.__world?.camPitch ?? 0) < -0.3 ? 'body' : 'head');
  const downMe = () => !!(A && A.G && A.G.phase === 'down' && A.G.down && A.G.down.uid === me.uid);
  const canAct = (G) => A && A.mine && G && (G.solo || G.phase === 'fight') && now() >= L.stunUntil && !downMe();
  function fire(type, pw = 0) {
    const G = A.G; if (!canAct(G)) return;
    if ((L.cd[type] || 0) > now() + 0.15) return;
    if (L.act && now() < L.act.until) return;
    if ((G.st[me.uid] ?? 100) < ATK[type].cost * 0.6) { A.say('NO STAMINA'); return; }
    L.cd[type] = now() + ATK[type].cd;
    const A_ = ATK[type], dur = (pw > 0 ? 0.06 : A_.w) + A_.a + A_.r;
    if (type === 'jab') { ctx.punch(); L.act = { pose: null, until: now() + dur }; }
    else L.act = { pose: type, until: now() + dur };
    if (L.guard) setDef(false, L.duck);
    A.send({ a: 'atk', type, zone: zone(), pw: Math.round(pw * 100) / 100 });
  }
  function setDef(guard, duck) {
    if (guard === L.guard && duck === L.duck) return;
    L.guard = guard; L.duck = duck; A.send({ a: 'def', g: guard ? 1 : 0, d: duck ? 1 : 0 });
  }
  function press() {
    if (!A || !A.mine) return false;
    const G = A.G; if (!canAct(G)) return true;
    if (keys.has('Digit1')) { fire('upper'); return true; }
    if (keys.has('Digit2')) { fire('kick'); return true; }
    L.chg = { t: 0 };
    return true;
  }
  function release() {
    if (!A || !A.mine) return false;
    if (!L.chg) return true;
    const t = L.chg.t; L.chg = null; ui.gauge.hidden = true;
    if (t < TAP_T) fire('jab');
    else { const c = t - TAP_T, lv = clamp(c / CHARGE_T, 0, 1), pw = lv > 0.1 ? lv : 0; fire('hook', c > CHARGE_T + CHARGE_OVER ? pw * 0.8 : pw); }
    return true;
  }
  function slip(dir) {
    if (!A || !A.mine) return false;
    if (!canAct(A.G) || now() < L.slipCd) return true;
    L.slipUntil = now() + SLIP; L.slipDir = dir; L.slipCd = now() + SLIP_CD;
    A.send({ a: 'slip', dir });
    return true;
  }
  function jump(src) {
    if (!A || !A.mine) return false;
    if (downMe()) { A.send({ a: 'up' }); return true; }
    if (src === 'touch') { setDef(!L.guard, L.duck); return true; }
    const t = now();
    if (t - L.lastSpace < 0.3 && t >= L.dashCd && canAct(A.G)) { // 두 번: 대시(움직이는 쪽, 아니면 앞)
      L.lastSpace = 0; L.dashCd = t + DASH_CD; L.dash = 0.18;
      let dx = L.vx, dz = L.vz; const m = Math.hypot(dx, dz);
      if (m < 0.5) { dx = Math.sin(P.ry); dz = Math.cos(P.ry); } else { dx /= m; dz /= m; }
      L.ddx = dx; L.ddz = dz; setDef(false, L.duck); return true;
    }
    L.lastSpace = t; setDef(true, L.duck);
    return true;
  }
  function myPose(G) {
    if (!A || !A.mine || G.phase === 'over') return null;
    if (downMe()) return 'down';
    if (L.act && now() < L.act.until && L.act.pose) return L.act.pose;
    if (L.chg && L.chg.t >= TAP_T) return 'charge';
    if (now() < L.slipUntil) return L.slipDir < 0 ? 'slipL' : 'slipR';
    if (L.duck) return 'duck';
    return L.guard ? 'guard' : 'fight';
  }

  const game = {
    init(G) {
      Object.assign(G, { hp: { [G.red]: 100, [G.blue]: 100 }, st: { [G.red]: 100, [G.blue]: 100 }, sp: { [G.red]: 0, [G.blue]: 0 }, kd: {}, dmg: {}, round: 1, tl: ROUND_S, phase: 'check', fx: null, down: null });
      G.msg = { id: Date.now(), t: 'Round 1' }; H.at = now() + 1.4; H.f = {};
    },
    initSolo(G) { const u = G.red || G.blue; Object.assign(G, { st: { [u]: 100 }, sp: { [u]: 0 }, hits: 0, power: 0, bag: null }); G.msg = { id: Date.now(), t: 'Practice' }; H.f = {}; },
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
          if (e.stun) { L.stunUntil = now() + e.stun; L.chg = null; ui.gauge.hidden = true; }
          if (e.gb) { L.gbUntil = now() + 0.7; L.guard = false; }
          if (e.kb) { const b = posOf(e.by); if (b) { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1; P.x += (dx / d) * e.kb; P.z += (dz / d) * e.kb; } }
        }
      }
      if (prev && prev.check !== G.check) { L.guard = false; L.duck = false; L.act = null; }
    },
    input(uid, m, G) {
      const f = F(uid);
      if (m.a === 'def') { f.guard = !!m.g && now() >= f.gbUntil; f.duck = !!m.d; return; }
      if (m.a === 'slip') { if (now() - f.slipAt > SLIP_CD - 0.15) f.slipAt = now(); return; }
      if (m.a === 'up') { if (G.phase === 'down' && G.down && G.down.uid === uid) { G.down.ups++; A.push(); } return; }
      if (m.a === 'atk') startAtk(G, uid, m);
    },
    hostStep(dt, G) {
      for (const u of [G.red, G.blue]) {
        if (!u || G.st[u] === undefined) continue;
        const f = F(u);
        if (f.act) { if (!f.act.hit && now() >= f.act.hitAt) { f.act.hit = true; resolve(G, u); if (!A.G || A.G.phase === 'over') return; } if (f.act && now() >= f.act.end) f.act = null; }
        else G.st[u] = Math.min(100, G.st[u] + dt * (f.guard ? 5 : f.duck ? 8 : 13));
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
        const t = now() - H.downAt, n = Math.min(10, Math.floor(t) + 1), D = G.down;
        if (n !== H.lastN) { H.lastN = n; if (n > 1) A.msg(String(n - 1)); A.push(); }
        if (t > 1.2 && D.ups >= D.need) {
          G.hp[D.uid] = Math.max(25, 60 - G.kd[D.uid] * 12); G.st[D.uid] = Math.max(G.st[D.uid], 50);
          G.down = null; G.phase = 'check'; G.check++; H.at = now() + 1.0; A.msg('Box!'); A.push();
        } else if (t >= 11) A.over(other(G, D.uid), `KO!  ${G.names[other(G, D.uid)]} wins`);
      } else if (G.phase === 'break' && now() > H.at) {
        G.round++; G.tl = ROUND_S; G.st[G.red] = G.st[G.blue] = 100;
        G.phase = 'check'; G.check++; H.at = now() + 1.2; A.msg(`Round ${G.round}`); A.push();
      }
    },
    frame(dt, G) {
      // 내 움직임 속도(대시 방향)
      if (dt > 0) { L.vx = (P.x - L.px) / dt; L.vz = (P.z - L.pz) / dt; }
      if (A.mine) {
        if (L.chg) { L.chg.t += dt; if (L.chg.t >= TAP_T) { ui.gauge.hidden = false; ui.fill.style.width = Math.min(100, ((L.chg.t - TAP_T) / CHARGE_T) * 100) + '%'; } }
        if (L.dash > 0) { L.dash -= dt; P.x += L.ddx * 8 * dt; P.z += L.ddz * 8 * dt; }
        if (now() < L.slipUntil) { const k = Math.sin((Math.PI * (L.slipUntil - now())) / SLIP) * 1.1 * dt * L.slipDir; P.x += -Math.cos(P.ry) * k; P.z += Math.sin(P.ry) * k; }
        const sh = keys.has('ShiftLeft') || keys.has('ShiftRight');
        if (sh !== !!L.sh) { L.sh = sh; setDef(L.guard, sh); }
      }
      L.px = P.x; L.pz = P.z;
      // 샌드백: 감쇠 진자
      BG.vx += ((-BG.ax * 9.8) / 2.2) * dt; BG.vz += ((-BG.az * 9.8) / 2.2) * dt; BG.vx *= 1 - dt * 1.2; BG.vz *= 1 - dt * 1.2;
      BG.ax += BG.vx * dt; BG.az += BG.vz * dt;
      bag.rotation.set(BG.az, 0, -BG.ax);
      bag.visible = !!G.solo;
    },
    dress(G, on) { for (const [u, c] of [[G.red, RED], [G.blue, BLUE]]) if (u) avatarOf(u)?.setGear(on ? 'gloves' : null, c); },
    ended() { L.guard = false; L.duck = false; L.chg = null; L.act = null; ui.gauge.hidden = true; bag.visible = true; },
    face(G) {
      if (G.solo) { const b = bagPos(); return Math.atan2(b.x - P.x, b.z - P.z); }
      const o = posOf(other(G, me.uid)); return o ? Math.atan2(o.x - P.x, o.z - P.z) : null;
    },
    area() { const r = RING.rope - 0.35; return { x0: CX - r, x1: CX + r, z0: CZ - r, z1: CZ + r }; },
    score(G) {
      const spb = (u, c) => `<i class="bx-hp bx-sp" style="--c:${c}"><u style="width:${Math.min(100, G.sp?.[u] || 0)}%"></u></i>`;
      if (G.solo) { const u = G.red || G.blue; return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.hits || 0}</b>${spb(u, '#d9a400')}<small>Punches · power ${G.power || 0} · waiting for a player</small>`; }
      const bar = (u, c) => `<i class="bx-hp" style="--c:${c}"><u style="width:${Math.max(0, G.hp[u])}%"></u><s style="width:${Math.max(0, G.st[u] ?? 0)}%"></s></i>`;
      const kd = (u) => '<i class="bx-kd"></i>'.repeat(G.kd[u] || 0);
      const t = Math.ceil(G.tl), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      return `<span class="bb-team" style="--c:${RED}">${esc(G.names[G.red])}${kd(G.red)}</span>${bar(G.red, RED)}<b class="bx-clock">${G.phase === 'over' ? 'Final' : clock}</b>${bar(G.blue, BLUE)}<span class="bb-team" style="--c:${BLUE}">${kd(G.blue)}${esc(G.names[G.blue])}</span><small>Round ${G.round} of ${ROUNDS} · special ${Math.floor(G.sp?.[me.uid] || 0)}%</small>`;
    },
    hint(G) {
      if (downMe()) return `Mash Space to get up  ${G.down.ups}/${G.down.need}`;
      const sp = (G.sp?.[me.uid] || 0) >= 100 ? 'SPECIAL READY: next hook     ' : '';
      return `${sp}${zone() === 'body' ? 'Body' : 'Head'}   Click Jab · hold Hook   1/2+Click Upper/Kick   Q/E Slip   Shift Duck   Space Guard`;
    },
    pose(G) { return myPose(G); },
    speed(G) { return downMe() ? 0 : L.chg && L.chg.t >= TAP_T ? 0.55 : L.duck ? 0.4 : L.guard ? 0.5 : 0.85; },
  };
  const arena = createArena({
    key: 'bx', title: 'Boxing', ...ctx,
    pads: RING.pads, padObjs: ctx.built.pads, padR: RING.padR,
    exits: [{ x: CX - (RING.rope - 0.35) + 0.25, y: RING.h, z: CZ, out: { x: CX - RING.half - 1.6, z: CZ, ry: -Math.PI / 2 } }],
    area: game.area(), cam: { x0: CX - 4.3, x1: CX + 4.3, z0: CZ - 4.3, z1: CZ + 4.3 },
    center: { x: CX, z: CZ }, game,
  });
  A = arena.A;
  // 모바일: Hit 길게 = 훅 차징, Sit = 수그리기(누르는 동안), Jump = 가드 켜기/끄기, 쓸어 넘기는 Q/E 자리는 크로스 버튼
  return Object.assign(arena, {
    press, release, cancel() { L.chg = null; ui.gauge.hidden = true; }, cross: slip,
    sit: () => { if (!A.mine) return false; if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) setDef(L.guard, true); return true; },
    sitUp: () => { if (!A.mine) return false; if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) setDef(L.guard, false); return true; },
    jump,
    labels: () => ({ hit: 'Jab', sit: 'Duck', jump: downMe() ? 'Get up' : L.guard ? 'Guard on' : 'Guard', ready: L.guard }),
  });
}
