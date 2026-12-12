// 복싱(공원 정자 아래 링). 조작·판정은 Games 의 Boxing(apps/games/boxing) 원작을 옮겼다:
//  조작은 다섯 가지만(원작보다 단순하게):
//  · 클릭 = 잽(왼손·오른손을 번갈아), 0.2초 넘게 누르고 있으면 차징 → 떼면 강한 훅(1.2초에 최대, 너무 오래 쥐면 힘이 빠지고 지친다)
//  · Shift+클릭 = 발차기, Space 누르고 있기 가드, Space 두 번 대쉬
//  · 화면 아래 동그라미(원작 스킬 버튼)가 남은 쿨타임을 보여 준다
//  · 가드는 기술마다 막는 비율이 다르고, 스태미나가 0 이면 가드가 깨진다
//  · 상대가 칠 때 맞히면 카운터 ×1.35, 연타 콤보, 맞히고 맞으면 필살기 게이지 → 100% 면 다음 훅이 막을 수 없는 필살기
//  · 스태미나 0 = 2초 탈진. 크게 맞으면 잠깐 기절(어지러움)
//  · 체력 0 = 다운: 카운트 1~10, Space 연타로 일어난다(다운이 쌓일수록 더 많이). 10 이면 KO, 한 라운드에 세 번 다운이면 TKO
//  · 3라운드 × 60초, 끝까지 가면 라운드마다 10점제(준 데미지·다운)로 판정
//  · 혼자 발판에 서면 연습: 링 가운데 샌드백을 친다
import * as THREE from 'three';
import { mk, lit, at } from '../gfx.js';
import { makePads, courtSign } from '../courtkit.js';
import { tmat } from '../v/tex.js';
import { createArena, esc } from './arena.js';
import { SDX } from '../layout.js';
import * as sound from '../sound.js';

const CX = 55 + SDX, CZ = 16;
export const RING = {
  x: CX, z: CZ, half: 3.5, rope: 3.2, h: 0.45,
  rect: { x0: CX - 3.75, x1: CX + 3.75, z0: CZ - 3.75, z1: CZ + 3.75 },
  pads: [{ x: CX - 7.4, z: CZ - 2.1, color: '#cc0000' }, { x: CX - 7.4, z: CZ + 2.1, color: '#0b5394' }],
  padR: 0.8,
  bag: { x: CX, z: CZ - 0.9 },
};
export const ringGround = (x, z) => (Math.abs(x - CX) < RING.half && Math.abs(z - CZ) < RING.half ? RING.h : 0);
const RED = '#cc0000', BLUE = '#0b5394', ROUNDS = 3, ROUND_S = 60;
// 원작 ATK: w 준비, a 맞는 순간, r 회복, cd 같은 손 재사용(초)
const ATK = {
  jab: { w: 0.09, a: 0.09, r: 0.22, dmg: 5, range: 1.6, cost: 6, stun: 0.2, cd: 0.6 },
  hook: { w: 0.2, a: 0.12, r: 0.3, dmg: 10, range: 1.45, cost: 12, stun: 0.35, cd: 1.4 },
  kick: { w: 0.28, a: 0.15, r: 0.4, dmg: 13, range: 1.9, cost: 16, stun: 0.45, cd: 2.4 },
};
const DASH_CD = 1.5, HOOK_MS = 0.2;
const CHARGE_T = 1.2, CHARGE_OVER = 1.0, CHARGE_DMG = 1.3, CHARGE_DRAIN = 5;
const COMBO_WIN = 2.5, COMBO_STEP = 0.08, COMBO_MAX = 0.3, SP_HIT = 1.6, SP_TAKEN = 2.2, SPECIAL_DMG = 1.5;
const BLOCK = { head: { jab: 0.12, hook: 0.12, kick: 0.35 }, body: { jab: 0.5, hook: 0.5, kick: 0.5 } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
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
  const { scene, net, me, P, posOf, avatarOf, ui } = ctx;
  const bag = ctx.built.bag;
  const BG = { ax: 0, az: 0, vx: 0, vz: 0, seen: 0 };
  const now = () => performance.now() / 1000;
  // 내 쪽(보이는 것·입력): 누르고 있는 손, 차징, 동작, 가드·수그리기, 제끼기, 대쉬, 넉백, 경직·기절·탈진
  const L = { down: null, charge: null, act: null, guard: false, duck: false, slipUntil: 0, slipDir: 1, dashT: 0, dx: 0, dz: 0, kbx: 0, kbz: 0,
    stunUntil: 0, dizzyUntil: 0, exhaustUntil: 0, seenFx: 0, nextSide: 1, lastSpace: 0, touchGuard: false, cd: {}, zone: 'head' };
  // 호스트 쪽(판정): 선수별 상태
  const H = { f: {}, at: 0, downAt: 0, countN: 0 };
  const keys = new Set();
  let A = null;
  addEventListener('keydown', (e) => keys.add(e.code), true);
  addEventListener('keyup', (e) => keys.delete(e.code), true);
  addEventListener('blur', () => { keys.clear(); if (L.charge) cancelCharge(0.3); });

  const other = (G, u) => (u === G.red ? G.blue : G.red);
  const ryOf = (uid) => (uid === me.uid ? P.ry : net.remote.get(uid)?.ry || 0);
  const F = (uid) => (H.f[uid] ||= { cd: {}, act: null, guard: false, duck: false, slipAt: -9, slipDir: 1, counterUntil: 0, combo: 0, comboUntil: 0, stunUntil: 0, gbUntil: 0, exhaustUntil: 0, spendAt: 0 });
  const bagPos = () => ({ x: RING.bag.x + BG.ax * 2.2, z: RING.bag.z + BG.az * 2.2 });
  const fx = (G, o) => { G.fx = { id: Date.now() + Math.random(), ...o }; };
  const name = (G, u) => G.names[u] || 'Player';

  // ── 불꽃(맞은 자리) ──
  const sparks = [], sparkGeo = new THREE.OctahedronGeometry(0.03, 0);
  for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, depthWrite: false })); m.visible = false; scene.add(m); sparks.push({ m, v: new THREE.Vector3(), life: 0 }); }
  function burst(x, y, z, big, blocked) {
    let n = big ? 14 : 8;
    for (const s of sparks) { if (n <= 0) break; if (s.life > 0) continue; n--; s.life = rnd(0.18, 0.35); s.m.visible = true; s.m.position.set(x, y, z); s.v.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(1.4, big ? 4 : 2.8)); s.m.material.color.set(blocked ? '#9fdcff' : Math.random() < 0.5 ? '#ffe08a' : '#ffffff'); s.m.scale.setScalar(big ? 1.5 : 1); }
  }
  // 받은(또는 호스트인 내가 만든) 샌드백 흔들림·타격 효과를 한 번씩만
  function seen(G) {
    if (G.bag && G.bag.id !== BG.seen) { BG.seen = G.bag.id; BG.vx += G.bag.x * 9; BG.vz += G.bag.z * 9; }
    if (G.fx && G.fx.id !== L.seenFx) {
      L.seenFx = G.fx.id; const e = G.fx;
      if (e.x != null && (A.mine || A.near())) burst(e.x, e.y, e.z, !!e.big || e.k === 'block' && false, e.k === 'block');
      if (e.to && e.to !== 'bag') { const av = avatarOf(e.to); if (av) { if (e.k === 'hit') av.hurt(e.zone, e.side, e.pow ?? 0.5); else if (e.k === 'block') av.flinch = 0.12; } }
      if ((e.k === 'hit' || e.k === 'block') && e.x != null) hitJuice(e);
      if (e.by === me.uid && e.txtA) A.say(e.txtA);
      if (e.to === me.uid) {
        if (e.txtD) A.say(e.txtD);
        if (e.stun) { L.stunUntil = now() + e.stun; if (e.stun >= 0.4) L.dizzyUntil = now() + e.stun + 0.3; cancelCharge(0.5); L.act = null; }
        if (e.gb) L.guard = false;
        if (e.exh) { L.exhaustUntil = now() + 2; cancelCharge(0.5); }
        if (e.kb) { const b = posOf(e.by); if (b) { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz) || 1; L.kbx += (dx / d) * e.kb; L.kbz += (dz / d) * e.kb; } }
      }
    }
  }
  // 타격감(juice.js): 맞은 사람이 가장 크게, 때린 사람은 작게, 구경꾼은 거리 따라
  function hitJuice(e) {
    const J = ctx.juice; if (!J) return;
    const blocked = e.k === 'block', pow = e.pow ?? (e.big ? 0.6 : 0.3), mine = e.by === me.uid, vict = e.to === me.uid;
    const nearK = Math.max(0, 1 - Math.hypot(P.x - e.x, P.z - e.z) / 14);
    if (!mine && !vict && nearK <= 0) return;
    sound.punch(e.x, e.y, e.z, pow, blocked, e.zone !== 'body');
    if (e.ko) sound.koThump(e.x, e.y - 1, e.z);
    J.impact(e.x, e.y, e.z, pow, blocked);
    const stop = blocked ? 45 : e.hard ? 160 : pow > 0.45 ? 110 : 50;
    J.hitstop(mine || vict ? stop : stop * 0.6);
    if (vict) { J.shake(0.3 + pow * 0.6); J.kick((e.side || 1) * 0.1 * (0.5 + pow), 0.08 * (0.4 + pow)); J.vibrate(Math.round(30 + pow * 90)); }
    else if (mine) { J.shake(0.1 + pow * 0.25); J.punchBack(0.04 + pow * 0.08); J.vibrate(Math.round(15 + pow * 40)); }
    else J.shake((0.05 + pow * 0.15) * nearK);
    if (e.hard && (mine || vict || nearK > 0.5)) J.flash(0.45 + pow * 0.35);
    if (e.ko) { J.slowmo(0.6, 0.25); J.flash(0.9); }
  }
  function sparkStep(dt) { for (const s of sparks) { if (s.life <= 0) continue; s.life -= dt; s.v.y -= 7 * dt; s.m.position.addScaledVector(s.v, dt); s.m.material.opacity = clamp(s.life * 4, 0, 1); if (s.life <= 0) s.m.visible = false; } }

  // ── 스킬 버튼(원작 skL/skR/skT): 흰 동그라미, 빨간 부채꼴이 남은 쿨타임, 가운데 숫자는 남은 초 ──
  const SK = [['jab', 'Click<br>Jab', ATK.jab.cd], ['hook', 'Hold<br>Hook', ATK.hook.cd], ['kick', 'Shift+Click<br>Kick', ATK.kick.cd], ['guard', 'Space<br>Guard'], ['dash', '2×Space<br>Dash', DASH_CD], ['special', 'Special']];
  const skBar = document.createElement('div'); skBar.className = 'sk-bar'; skBar.hidden = true;
  skBar.innerHTML = SK.map(([k, lb]) => `<div class="sk" data-k="${k}"><div class="cd"></div><span class="lb">${lb}</span><span class="n"></span></div>`).join('');
  document.body.appendChild(skBar);
  const skEls = [...skBar.children].map((el, i) => ({ el, k: SK[i][0], max: SK[i][2], cd: el.querySelector('.cd'), n: el.querySelector('.n'), last: -1, tx: '' }));
  function skillFlash(k) { for (const s of skEls) if (s.k === k) { s.el.classList.remove('flash'); void s.el.offsetWidth; s.el.classList.add('flash'); } }
  const cdLeft = (k) => { const t = now(); if (k === 'dash') return Math.max(0, (L.cd.dash || 0) - t); return Math.max(0, (L.cd[k + L.nextSide] || 0) - t); };
  function skillUpdate(G) {
    for (const s of skEls) {
      const k = s.k;
      if (k === 'guard') { s.el.classList.toggle('on', L.guard); continue; }
      if (k === 'hook') s.el.classList.toggle('on', !!L.charge);
      if (k === 'special') {
        const sp = G.sp?.[me.uid] || 0, v = Math.round(100 - sp);
        if (v !== s.last) { s.last = v; s.cd.style.setProperty('--p', v + '%'); s.el.classList.toggle('cool', v > 0); s.el.classList.toggle('on', v <= 0); if (v <= 0) skillFlash(k); }
        const tx = v > 0 ? Math.round(sp) + '%' : ''; if (tx !== s.tx) { s.tx = tx; s.n.textContent = tx; } continue;
      }
      const left = cdLeft(k), v = Math.round((left / s.max) * 100);
      if (v !== s.last) { if (s.last > 0 && v === 0) skillFlash(k); s.last = v; s.cd.style.setProperty('--p', v + '%'); s.el.classList.toggle('cool', v > 0); }
      const tx = left > 0.05 ? left.toFixed(1) : ''; if (tx !== s.tx) { s.tx = tx; s.n.textContent = tx; }
    }
  }

  // ── 호스트: 공격 시작 → 준비 시간(w) 뒤에 판정(원작 attack / resolveHit0) ──
  function startAtk(G, uid, m) {
    if (!G.solo && G.phase !== 'fight') return;
    const f = F(uid), A_ = ATK[m.type]; if (!A_) return;
    if (f.act || now() < f.stunUntil || now() < f.exhaustUntil) return;
    const side = m.side < 0 ? -1 : 1, key = m.type + side;
    if ((f.cd[key] || 0) > now() + 0.15) return;
    let st = G.st[uid] ?? 100;
    if (st < A_.cost * 0.6) { fx(G, { by: uid, txtA: 'NO STAMINA' }); A.push(); return; }
    const ct = clamp(+m.ct || 0, 0, 4);
    st -= A_.cost + (m.type === 'hook' ? CHARGE_DRAIN * Math.min(ct, CHARGE_T + CHARGE_OVER) + 24 * Math.max(0, ct - CHARGE_T - CHARGE_OVER) : 0);
    G.st[uid] = Math.max(0, st); f.spendAt = now(); f.cd[key] = now() + A_.cd;
    let pw = m.type === 'hook' ? clamp(+m.power || 0, 0, 1) : 0, w = pw > 0 ? 0.06 : A_.w, dur = w + A_.a + A_.r, spec = false;
    if (m.type === 'hook' && (G.sp[uid] || 0) >= 100) { // 필살기 훅
      G.sp[uid] = 0; spec = true; pw = 1; w = 0.24; dur = 0.24 + A_.a + A_.r * 1.4;
      fx(G, { by: uid, to: G.solo ? null : other(G, uid), txtA: 'SPECIAL!', txtD: 'WATCH OUT!' });
    }
    f.act = { type: m.type, side, zone: m.zone === 'body' ? 'body' : 'head', pw, spec, t0: now(), hitAt: now() + w, w, end: now() + dur, hit: false };
    A.push();
  }
  function resolve(G, uid) {
    const f = F(uid), act = f.act, A_ = ATK[act.type], a = posOf(uid); if (!a) return;
    const ry = ryOf(uid), pw = act.pw, spec = act.spec, head = act.zone === 'head';
    const st = G.st[uid] ?? 100;
    let dmg = A_.dmg * (0.6 + (0.4 * st) / 100) * rnd(0.9, 1.12);
    if (head && act.type === 'kick') dmg *= 1.3;
    dmg *= 1 + CHARGE_DMG * pw;
    if (spec) dmg *= SPECIAL_DMG;
    const nCombo = (now() < f.comboUntil ? f.combo : 0) + 1;
    dmg *= 1 + Math.min(COMBO_MAX, Math.max(0, nCombo - 2) * COMBO_STEP);
    if (G.solo) {
      const b = bagPos(), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      if (d > A_.range + 0.35 + 0.25 * pw || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.55) return;
      f.combo = nCombo; f.comboUntil = now() + COMBO_WIN;
      G.hits = (G.hits || 0) + 1; G.power = (G.power || 0) + Math.round(dmg);
      G.sp[uid] = Math.min(100, (G.sp[uid] || 0) + dmg * SP_HIT * 0.5);
      const k = dmg * 0.012 * (1 + pw);
      G.bag = { id: Date.now() + Math.random(), x: (dx / d) * k, z: (dz / d) * k };
      const big = act.type !== 'jab', pow = Math.min(1, (big ? 0.55 : 0.25) + pw * 0.35 + (spec ? 0.3 : 0));
      fx(G, { by: uid, to: 'bag', k: 'hit', big, pow, hard: spec || pw >= 0.95, x: b.x - (dx / d) * 0.28, y: RING.h + (head ? 1.75 : 1.25), z: b.z - (dz / d) * 0.28,
        txtA: spec ? 'SPECIAL HIT!' : pw >= 0.95 ? 'FULL HOOK!' : pw > 0.4 ? 'POWER HOOK' : nCombo >= 3 ? `${nCombo} HIT COMBO` : act.type === 'kick' ? `KICK ${Math.round(dmg)}` : '' });
      A.push(); return;
    }
    if (G.phase !== 'fight') return;
    const o = other(G, uid), b = posOf(o); if (!b) return;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    if (d > A_.range + 0.25 * pw || (dx * Math.sin(ry) + dz * Math.cos(ry)) / d < 0.55) return;
    const g = F(o), at = { x: b.x - ux * 0.3, y: RING.h + (b.y || 0) + (head ? 1.62 : 1.12), z: b.z - uz * 0.3 };
    let ctr2 = false; if (now() < f.counterUntil) { dmg *= 1.6; f.counterUntil = 0; ctr2 = true; }
    if (!head) { dmg *= 0.85; G.st[o] = Math.max(0, (G.st[o] ?? 0) - dmg * 1.2); g.spendAt = now(); }
    if (g.guard && now() >= g.gbUntil && !spec) {
      dmg *= Math.min(1.3, Math.min(1, BLOCK[act.zone][act.type] + (pw >= 0.95 ? 0.25 : 0)));
      G.st[o] = Math.max(0, (G.st[o] ?? 0) - A_.dmg * 1.3); g.spendAt = now(); G.hp[o] -= dmg;
      G.sp[uid] = Math.min(100, (G.sp[uid] || 0) + dmg * 0.3); G.sp[o] = Math.min(100, (G.sp[o] || 0) + dmg * 0.8);
      const gb = G.st[o] <= 0; if (gb) { g.guard = false; g.gbUntil = now() + 0.7; g.stunUntil = now() + 0.7; }
      fx(G, { by: uid, to: o, k: 'block', zone: act.zone, kb: 0.9, pow: Math.min(1, (act.type === 'jab' ? 0.2 : 0.4) + pw * 0.3), hard: gb, stun: gb ? 0.7 : 0, gb, ...at, txtA: gb ? 'GUARD BREAK!' : 'BLOCKED', txtD: gb ? 'GUARD BROKEN' : '' });
    } else {
      let counter = false;
      if (g.act && now() < g.act.hitAt + ATK[g.act.type].a) { counter = true; dmg *= 1.35; g.act = null; }
      G.hp[o] -= dmg;
      const stun = A_.stun * (counter ? 1.6 : 1) * (1 + 0.8 * pw); g.stunUntil = now() + stun;
      f.combo = nCombo; f.comboUntil = now() + COMBO_WIN; g.combo = 0;
      const low = G.hp[o] <= 40 ? 1.5 : 1;
      G.sp[uid] = Math.min(100, (G.sp[uid] || 0) + dmg * SP_HIT); G.sp[o] = Math.min(100, (G.sp[o] || 0) + dmg * SP_TAKEN * low);
      const big = act.type !== 'jab' || counter;
      const kb = ((big ? 2.8 : 1.5) * (head ? 1 : 0.75) * (1 + 1.5 * pw) + (spec ? 3.2 : 0)) * 1.3;
      const pow = Math.min(1, (act.type === 'jab' ? 0.25 : 0.55) + pw * 0.35 + (counter || ctr2 || spec ? 0.3 : 0)), hard = counter || ctr2 || spec || pw >= 0.95;
      const txtA = spec ? 'SPECIAL HIT!' : ctr2 ? 'PERFECT COUNTER!' : pw >= 0.95 ? 'FULL HOOK!' : counter ? 'COUNTER!' : pw > 0.4 ? 'POWER HOOK' : !head ? 'BODY SHOT' : nCombo >= 3 ? `${nCombo} HIT COMBO` : '';
      fx(G, { by: uid, to: o, k: 'hit', zone: act.zone, side: -act.side, big, pow, hard, kb, stun, ...at, txtA, txtD: !head ? 'BODY HIT' : '' });
    }
    G.dmg[uid] = (G.dmg[uid] || 0) + Math.max(0, dmg);
    G.hp[o] = Math.max(0, G.hp[o]);
    if (G.hp[o] <= 0) { if (G.fx && G.fx.to === o) G.fx.ko = 1; knockdown(G, uid, o); }
    A.push();
  }
  // 다운: 카운트 1~10, 쓰러진 사람이 Space 연타로 일어난다. 한 라운드 세 번이면 TKO
  function knockdown(G, by, o) {
    G.kd[o] = (G.kd[o] || 0) + 1; G.rd[o] = (G.rd[o] || 0) + 1;
    F(o).act = null; F(o).guard = false; F(o).duck = false;
    if (G.rd[o] >= 3) { A.over(by, `T.K.O.!  ${name(G, by)} wins`); return; }
    G.phase = 'count'; G.down = { uid: o, by, need: 5 + G.rd[o] * 2, got: 0, n: 1 }; H.downAt = now(); H.countN = 1;
    A.msg('DOWN!');
  }
  // 원작 scoreRound: 이긴 쪽 10, 진 쪽 9(다운마다 -1, 압도당하면 8)
  function scoreRound(G) {
    const r = G.red, b = G.blue, a1 = G.dmg[r] || 0, b1 = G.dmg[b] || 0, da = G.rd[r] || 0, db = G.rd[b] || 0;
    let ra = 10, rb = 10;
    if (a1 > b1 + 0.01) { rb = 9 - Math.min(db, 2); if (db === 0 && a1 > b1 * 2.6) rb = 8; }
    else if (b1 > a1 + 0.01) { ra = 9 - Math.min(da, 2); if (da === 0 && b1 > a1 * 2.6) ra = 8; }
    if (ra === 10 && rb === 10) { if (da > db) ra = 9; else if (db > da) rb = 9; }
    G.card[r] += ra; G.card[b] += rb;
    return [ra, rb];
  }

  // ── 내 입력 ──
  const downMe = () => !!(A && A.G && A.G.phase === 'count' && A.G.down && A.G.down.uid === me.uid);
  const busy = () => !!(L.act && now() < L.act.until);
  const canAct = (G) => A && A.mine && G && (G.solo || G.phase === 'fight') && now() >= L.stunUntil && now() >= L.exhaustUntil && !downMe();
  const stOf = (G) => G.st?.[me.uid] ?? 100;
  function fire(type, side, pw = 0, ct = 0) {
    const G = A.G; if (!canAct(G) || busy()) return false;
    const A_ = ATK[type], key = type + side;
    if ((L.cd[key] || 0) > now() + 0.15) { skillFlash(type); return false; }
    if (stOf(G) < A_.cost * 0.6) { A.say('NO STAMINA'); return false; }
    L.cd[key] = now() + A_.cd;
    const w = pw > 0 ? 0.06 : A_.w, spec = type === 'hook' && (G.sp?.[me.uid] || 0) >= 100;
    L.act = { pose: type === 'kick' ? 'kick' : type + side, until: now() + (spec ? 0.24 : w) + A_.a + A_.r * (spec ? 1.4 : 0.7) };
    sound.whoosh(P.x, P.y + 1.3, P.z, type !== 'jab');
    A.send({ a: 'atk', type, side, zone: L.zone, power: Math.round(pw * 100) / 100, ct: Math.round(ct * 100) / 100 });
    return true;
  }
  function cancelCharge(pen) { if (!L.charge) return; const k = 'hook' + L.charge.side; L.cd[k] = Math.max(L.cd[k] || 0, now() + pen); L.charge = null; }
  function press(src, alt) {
    if (!A || !A.mine) return false;
    if (downMe() || L.down) return true;
    const side = L.nextSide; // 왼손·오른손은 알아서 번갈아
    if (keys.has('ShiftLeft') || keys.has('ShiftRight')) { if (fire('kick', side)) L.nextSide = -side; return true; }
    L.down = { side, t: now(), fired: false };
    return true;
  }
  function release(src) {
    if (!A || !A.mine) return false;
    const d = L.down; L.down = null; if (!d) return true;
    if (d.fired === 'charge') {
      const c = L.charge; if (!c || !canAct(A.G)) { cancelCharge(0.3); return true; }
      const ct = now() - c.t0, lv = clamp(ct / CHARGE_T, 0, 1); let pw = lv > 0.1 ? lv : 0;
      if (ct > CHARGE_T + CHARGE_OVER) pw *= 0.8;
      L.charge = null; if (fire('hook', c.side, pw, ct)) L.nextSide = -c.side;
    } else if (!d.fired) { if (fire('jab', d.side)) L.nextSide = -d.side; }
    return true;
  }
  function dash() {
    const G = A.G; if (!A.mine || !G || downMe() || now() < L.stunUntil || now() < L.exhaustUntil || (L.cd.dash || 0) > now() || stOf(G) < 8) return;
    const I = window.__world?.controls?.I, cy = window.__world?.camYaw ?? P.ry;
    let mx = I ? I.mx : 0, mz = I ? I.mz : 0; if (!mx && !mz) mz = 1;
    let dx = Math.sin(cy) * mz - Math.cos(cy) * mx, dz = Math.cos(cy) * mz + Math.sin(cy) * mx;
    if (!I || (!I.mx && !I.mz)) { const f = game.face(G); if (f != null) { dx = Math.sin(f); dz = Math.cos(f); } }
    const m = Math.hypot(dx, dz) || 1; L.dx = dx / m; L.dz = dz / m; L.dashT = 0.26; L.cd.dash = now() + DASH_CD;
    cancelCharge(0.3); A.send({ a: 'dash' });
  }
  function jump(src) {
    if (!A || !A.mine) return false;
    if (downMe()) { A.send({ a: 'up' }); return true; }
    if (src === 'touch') { dash(); return true; }
    const n = now();
    if (n - L.lastSpace < 0.28) { dash(); L.lastSpace = 0; } else L.lastSpace = n;
    return true; // Space 는 가드(누르고 있기)·대쉬. 점프하지 않는다
  }
  function myPose(G) {
    if (!A || !A.mine || G.phase === 'over') return null;
    if (downMe()) return 'down';
    const t = now();
    if (busy() && L.act.pose) return L.act.pose;
    if (L.charge) return 'chg' + L.charge.side;
    if (t < L.dizzyUntil) return 'dizzy';
    if (t < L.exhaustUntil) return 'exhaust';
    return L.guard ? 'guard' : 'fight';
  }
  // 매 프레임(내 것): 차징 시작·지침, 가드·수그리기 보내기, 대쉬·넉백 이동, 조준
  function myFrame(dt, G) {
    const t = now();
    if (L.down && !L.down.fired && t - L.down.t >= HOOK_MS) { // 길게 누름 → 차징
      const k = 'hook' + L.down.side;
      if (canAct(G) && !busy() && !L.guard && L.dashT <= 0 && (L.cd[k] || 0) <= t && stOf(G) >= 8) { L.charge = { side: L.down.side, t0: t }; L.down.fired = 'charge'; }
      else L.down.fired = true;
    }
    if (L.charge) {
      const ct = t - L.charge.t0;
      if (ct > CHARGE_T + CHARGE_OVER + 0.7) { A.say('TIRED'); cancelCharge(0.9); if (L.down) L.down.fired = true; }
      else if (!canAct(G) || L.guard || L.dashT > 0) { cancelCharge(0.4); if (L.down) L.down.fired = true; }
      else { ui.gauge.hidden = true; }
    }
    const guardKey = keys.has('Space') || L.touchGuard;
    const free = !busy() && t >= L.stunUntil && !downMe();
    const guard = guardKey && free && stOf(G) > 3 && t >= L.exhaustUntil;
    if (guardKey && L.charge) { cancelCharge(0.4); if (L.down) L.down.fired = true; }
    if (guard !== L.guard) { L.guard = guard; A.send({ a: 'def', g: guard ? 1 : 0, d: 0 }); }
    if (L.dashT > 0) { L.dashT -= dt; P.x += L.dx * 9 * dt; P.z += L.dz * 9 * dt; }
    if (L.kbx || L.kbz) { P.x += L.kbx * dt; P.z += L.kbz * dt; const k = Math.exp(-dt * 6); L.kbx *= k; L.kbz *= k; if (Math.hypot(L.kbx, L.kbz) < 0.05) L.kbx = L.kbz = 0; }
    skBar.hidden = !!window.__world?.controls?.I?.touch;
    if (!skBar.hidden) skillUpdate(G);
  }

  const game = {
    init(G) {
      const r = G.red, b = G.blue;
      Object.assign(G, { hp: { [r]: 100, [b]: 100 }, st: { [r]: 100, [b]: 100 }, sp: { [r]: 0, [b]: 0 }, kd: {}, rd: {}, dmg: {}, card: { [r]: 0, [b]: 0 }, round: 1, tl: ROUND_S, phase: 'check', fx: null, down: null });
      G.msg = { id: Date.now(), t: 'Round 1' }; H.at = now() + 1.4; H.f = {};
    },
    initSolo(G) { const u = G.red || G.blue; Object.assign(G, { st: { [u]: 100 }, sp: { [u]: 0 }, hits: 0, power: 0, bag: null }); G.msg = { id: Date.now(), t: 'Practice' }; H.f = {}; },
    spot(G, uid) {
      if (G.solo) return { x: RING.bag.x, z: RING.bag.z + 1.25, ry: Math.PI };
      return uid === G.red ? { x: CX, z: CZ - 1.6, ry: 0 } : { x: CX, z: CZ + 1.6, ry: Math.PI };
    },
    state(G, prev) {
      seen(G);
      if (prev && prev.check !== G.check) { L.guard = false; L.act = null; L.kbx = L.kbz = 0; L.dashT = 0; cancelCharge(0); }
    },
    input(uid, m, G) {
      const f = F(uid);
      if (m.a === 'def') { f.guard = !!m.g && now() >= f.gbUntil; return; }
      if (m.a === 'atk') return startAtk(G, uid, m);
      if (m.a === 'dash') { G.st[uid] = Math.max(0, (G.st[uid] ?? 0) - 8); f.spendAt = now(); return; }
      if (m.a === 'up' && G.phase === 'count' && G.down && G.down.uid === uid) { G.down.got++; if (G.down.got % 2 === 0) A.push(); }
    },
    hostStep(dt, G) {
      for (const u of [G.red, G.blue]) {
        if (!u || G.st[u] === undefined) continue;
        const f = F(u);
        if (f.act) { if (!f.act.hit && now() >= f.act.hitAt) { f.act.hit = true; resolve(G, u); if (!A.G || A.G.phase === 'over') return; } if (f.act && now() >= f.act.end) f.act = null; }
        // 스태미나: 0 이면 2초 탈진 뒤 40, 아니면 쓰고 0.8초 뒤부터 회복(동작 3·가드 7·수그리기 2·평소 14)
        if (f.exhaustUntil > now()) G.st[u] = 0;
        else if (f.exhaustUntil > 0) { f.exhaustUntil = 0; G.st[u] = 40; }
        else if (G.st[u] <= 0.5) { f.exhaustUntil = now() + 2; f.act = null; fx(G, { to: u, exh: 1, txtD: 'EXHAUSTED' }); A.push(); }
        else if (now() - f.spendAt > 0.8) G.st[u] = Math.min(100, G.st[u] + dt * (f.act ? 3 : f.guard ? 7 : f.duck ? 2 : 14));
      }
      if (G.solo) return;
      if (G.phase === 'check' && now() > H.at) { G.phase = 'fight'; A.msg('Fight!'); A.push(); }
      else if (G.phase === 'fight') {
        G.tl = Math.max(0, G.tl - dt);
        if (G.tl <= 0) {
          const [a, b] = scoreRound(G);
          if (G.round >= ROUNDS) {
            const ta = G.card[G.red], tb = G.card[G.blue];
            if (ta === tb) A.over(null, `Draw  ${ta} : ${tb}`); else { const w = ta > tb ? G.red : G.blue; A.over(w, `${name(G, w)} wins on points  ${ta} : ${tb}`); }
            return;
          }
          G.phase = 'break'; H.at = now() + 4; A.msg(`End of round ${G.round}   ${a} – ${b}`); A.push();
        }
      } else if (G.phase === 'count') {
        const D = G.down, ct = now() - H.downAt, n = Math.min(10, Math.floor(ct) + 1);
        if (n !== H.countN) { H.countN = n; D.n = n; A.msg(String(n)); A.push(); }
        if (ct > 1.2 && D.got >= D.need) { // 일어났다
          G.hp[D.uid] = Math.max(G.hp[D.uid], 16); G.st[D.uid] = Math.max(G.st[D.uid], 55); F(D.uid).stunUntil = now() + 0.9;
          fx(G, { to: D.uid, stun: 0.9 });
          G.down = null; G.phase = 'check'; G.check++; H.at = now() + 0.9; A.msg('GET UP!'); A.push();
        } else if (ct >= 10) A.over(D.by, `K.O.!  ${name(G, D.by)} wins`);
      } else if (G.phase === 'break' && now() > H.at) {
        G.round++; G.tl = ROUND_S;
        for (const u of [G.red, G.blue]) { G.hp[u] = Math.min(100, G.hp[u] + 15); G.st[u] = 100; }
        G.dmg = {}; G.rd = {};
        G.phase = 'check'; G.check++; H.at = now() + 1.2; A.msg(`Round ${G.round}`); A.push();
      }
    },
    frame(dt, G) {
      seen(G);
      if (A.mine) myFrame(dt, G); else skBar.hidden = true;
      sparkStep(dt);
      // 샌드백: 감쇠 진자
      BG.vx += ((-BG.ax * 9.8) / 2.2) * dt; BG.vz += ((-BG.az * 9.8) / 2.2) * dt; BG.vx *= 1 - dt * 1.2; BG.vz *= 1 - dt * 1.2;
      BG.ax += BG.vx * dt; BG.az += BG.vz * dt;
      bag.rotation.set(BG.az, 0, -BG.ax);
      bag.visible = !!G.solo;
    },
    dress(G, on) { for (const [u, c] of [[G.red, RED], [G.blue, BLUE]]) if (u) avatarOf(u)?.setGear(on ? 'gloves' : null, c); },
    ended() { Object.assign(L, { guard: false, duck: false, touchGuard: false, act: null, charge: null, down: null, kbx: 0, kbz: 0, dashT: 0 }); skBar.hidden = true; ui.gauge.hidden = true; bag.visible = true; },
    face(G) {
      if (G.solo) { const b = bagPos(); return Math.atan2(b.x - P.x, b.z - P.z); }
      const o = posOf(other(G, me.uid)); return o ? Math.atan2(o.x - P.x, o.z - P.z) : null;
    },
    area() { const r = RING.rope - 0.35; return { x0: CX - r, x1: CX + r, z0: CZ - r, z1: CZ + r }; },
    score(G) {
      const sp = (u) => Math.max(0, G.sp?.[u] || 0);
      if (G.solo) { const u = G.red || G.blue; return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.hits || 0}</b><small>Punches · power ${G.power || 0} · special ${Math.round(sp(u))}% · waiting for a player</small>`; }
      const bar = (u, c) => `<i class="bx-hp${sp(u) >= 100 ? ' sp' : ''}" style="--c:${c}"><u style="width:${Math.max(0, G.hp[u])}%"></u><s style="width:${Math.max(0, G.st[u] ?? 0)}%"></s><em style="width:${sp(u)}%"></em></i>`;
      const kd = (u) => '<i class="bx-kd"></i>'.repeat(G.kd[u] || 0);
      const t = Math.ceil(G.tl), clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      const mid = G.phase === 'over' ? 'Final' : G.phase === 'count' ? String(G.down?.n || 1) : clock;
      return `<span class="bb-team" style="--c:${RED}">${esc(G.names[G.red])}${kd(G.red)}</span>${bar(G.red, RED)}<b class="bx-clock">${mid}</b>${bar(G.blue, BLUE)}<span class="bb-team" style="--c:${BLUE}">${kd(G.blue)}${esc(G.names[G.blue])}</span><small>Round ${G.round} of ${ROUNDS} · cards ${G.card[G.red]} – ${G.card[G.blue]}</small>`;
    },
    hint(G) {
      if (downMe()) return `Mash Space to get up  ${G.down.got}/${G.down.need}`;
      return ''; // 조작은 화면 아래 스킬 버튼이 보여 준다
    },
    pose(G) { return myPose(G); },
    speed(G) {
      const t = now();
      if (downMe() || L.dashT > 0) return 0;
      let m = L.guard ? 0.55 : busy() ? 0.45 : L.charge ? 0.5 : 1;
      if (t < L.stunUntil) m = 0.15; if (stOf(G) < 25) m *= 0.75; if (t < L.exhaustUntil) m *= 0.6;
      return m * 0.88;
    },
  };
  const arena = createArena({
    key: 'bx', title: 'Boxing', ...ctx,
    pads: RING.pads, padObjs: ctx.built.pads, padR: RING.padR,
    exits: [{ x: CX - (RING.rope - 0.35) + 0.25, y: RING.h, z: CZ, out: { x: CX - RING.half - 1.6, z: CZ, ry: -Math.PI / 2 } }],
    area: game.area(), cam: { x0: CX - 4.3, x1: CX + 4.3, z0: CZ - 4.3, z1: CZ + 4.3 },
    center: { x: CX, z: CZ }, game,
  });
  A = arena.A;
  // 모바일: Hit 짧게 잽·길게 훅, Sit 누르는 동안 가드, Jump 대쉬(다운이면 일어나기 연타)
  return Object.assign(arena, {
    press, release, cancel() {},
    cross: () => !!(A && A.mine), // Q/E 는 쓰지 않는다(공원 동작도 막음)
    sit: () => { if (!A.mine) return false; if (!keys.has('ShiftLeft') && !keys.has('ShiftRight')) L.touchGuard = true; return true; },
    sitUp: () => { if (!A.mine) return false; L.touchGuard = false; return true; },
    jump,
    labels: () => ({ hit: 'Punch', sit: 'Guard', jump: downMe() ? 'Get up' : 'Dash', ready: L.guard }),
  });
}
