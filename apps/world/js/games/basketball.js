// 농구(공원 농구장). Games 의 Basketball 에서 드리블·슈팅 감각만 가져왔다:
//  · 공을 가진 사람은 자동 드리블, Q / E 로 손 바꾸기(크로스오버, 순간 가속)
//  · 슛: F(클릭·모바일 Hit)를 누르고 있다가 게이지 초록 칸에서 놓기 → 점프슛. 타이밍·거리·수비 거리로 성공률
//  · 수비: F 스틸, Space 점프 블록. 놓친 공은 리바운드(먼저 잡는 사람)
//  · 1v1: 북쪽 하프코트, 11점 먼저, 아크 안 2점 / 밖 3점, 수비 리바운드·스틸 뒤에는 아크 밖으로 빼야 득점
//  · 혼자 발판에 서면 연습: 슛·리바운드만(넣으면 공이 다시 손으로). 다른 사람이 반대 발판에 서면 바로 1v1
import * as THREE from 'three';
import { COURT } from '../court.js';
import { mk } from '../gfx.js';
import { createArena, esc } from './arena.js';

const WIN = 11, G9 = 9.8, BALL_R = 0.13;
const HOOP = new THREE.Vector3(COURT.hoopN.x, COURT.rimY, COURT.hoopN.z);
const GREEN = 0.62, PERFECT = 0.045, GREAT = 0.11, FILL_S = 0.85;
const RED = '#cc0000', BLUE = '#0b5394';
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const rnd = (a, b) => a + Math.random() * (b - a);
const r3 = (v) => Math.round(v * 1000) / 1000;
function timing(g) {
  if (g < 0.1) return { n: 'tap', m: 0 };
  const d = Math.abs(g - GREEN);
  if (d <= PERFECT) return { n: 'Perfect', m: 0.2 };
  if (d <= GREAT) return { n: 'Great', m: 0.1 };
  return g < GREEN ? { n: 'Early', m: -0.12 } : { n: 'Late', m: -0.15 };
}

export function createBasketball(ctx) {
  const { scene, net, me, P, posOf, avatarOf, ui } = ctx;
  const ballTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#e69138'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#3a2412'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(0, 32); x.lineTo(128, 32); x.moveTo(32, 0); x.lineTo(32, 64); x.moveTo(96, 0); x.lineTo(96, 64); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ball = mk(new THREE.SphereGeometry(BALL_R, 20, 14), '#ffffff', { flat: false });
  ball.material = ball.material.clone(); ball.material.map = ballTex; ball.material.roughness = 0.6; ball.castShadow = true;
  ball.visible = false; scene.add(ball);
  const B = { p: new THREE.Vector3(), v: new THREE.Vector3(), f: null, ft: 0 };
  const L = { charging: false, chargeT: 0, followT: 0, hand: 1, burstT: 0, crossCd: 0, stealCd: 0, seenFid: 0 };
  const H = { stealCd: {}, noPick: {}, phaseAt: 0, after: null };
  const now = () => performance.now() / 1000;
  let A = null;
  const G_ = () => A && A.G;
  const iHold = () => { const G = G_(); return !!(A && A.mine && G.ball.s === 'held' && G.ball.h === me.uid); };

  function contestOf(G, shooter) {
    if (G.solo) return { d: 99, jump: 0 };
    const o = shooter === G.red ? G.blue : G.red, sp = posOf(shooter), op = posOf(o);
    if (!sp || !op) return { d: 99, jump: 0 };
    return { d: d2(sp.x, sp.z, op.x, op.z), jump: op.y || 0 };
  }
  function hostShoot(G, uid, g, x, z) {
    if (G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const d = d2(x, z, HOOP.x, HOOP.z), tm = timing(g), three = d > COURT.arc;
    let p = d < 1.7 ? 0.76 : !three ? 0.66 - (d - 1.7) * 0.055 : 0.42 - (d - COURT.arc) * 0.08;
    if (tm.n === 'tap' && d > 2.2) p -= 0.25; else p += tm.m;
    const c = contestOf(G, uid);
    if (c.d < 1.0) p *= 0.65; else if (c.d < 1.6) p *= 0.82;
    p = Math.max(0.03, Math.min(0.95, p));
    const pos = posOf(uid), hand = new THREE.Vector3(x, (pos?.y || 0) + 2.2, z);
    if (G.solo) G.tries = (G.tries || 0) + 1;
    if (c.d < 1.5 && c.jump > 0.3 && Math.random() < 0.5) {
      const away = new THREE.Vector3(x - HOOP.x, 0, z - HOOP.z).normalize();
      B.p.copy(hand); B.v.set(away.x * rnd(2.5, 4), rnd(1, 2.5), away.z * rnd(2.5, 4) + rnd(-1, 1));
      B.f = null; G.ball = { s: 'loose' }; H.noPick[uid] = now() + 0.3;
      A.msg('Blocked!'); A.push(); return;
    }
    const make = Math.random() < p, T = 0.75 + d * 0.07;
    let target;
    if (make) target = HOOP.clone().add(new THREE.Vector3(0, 0.05, 0));
    else { const a = rnd(0, Math.PI * 2); target = HOOP.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, 0.05, Math.sin(a) * 0.25)); }
    const v0 = target.clone().sub(hand).addScaledVector(new THREE.Vector3(0, -G9, 0), -0.5 * T * T).divideScalar(T);
    const f = { id: Date.now() + Math.random(), p0: hand.toArray().map(r3), v0: v0.toArray().map(r3), T: r3(T) };
    G.ball = { s: 'air', f, shooter: uid, make, pts: three ? 3 : 2 };
    B.f = f; B.ft = now(); B.p.copy(hand); L.seenFid = f.id;
    if (tm.n !== 'tap') A.msg(tm.n);
    A.push();
  }
  function hostSteal(G, uid) {
    if (G.solo || G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h === uid) return;
    if ((H.stealCd[uid] || 0) > now()) return;
    H.stealCd[uid] = now() + 0.9;
    const a = posOf(uid), h = posOf(G.ball.h); if (!a || !h || d2(a.x, a.z, h.x, h.z) > 1.3) return;
    if (Math.random() > 0.3) return;
    const loser = G.ball.h, dir = new THREE.Vector3(a.x - h.x, 0, a.z - h.z).normalize();
    B.p.set(h.x + dir.x * 0.4, 0.7, h.z + dir.z * 0.4); B.v.set(dir.x * 2, 2, dir.z * 2); B.f = null;
    G.ball = { s: 'loose' }; H.noPick[loser] = now() + 0.45;
    A.msg('Stolen!'); A.push();
  }

  const F = COURT.fence;
  function ballPhysics(dt) {
    B.v.y -= G9 * dt; B.p.addScaledVector(B.v, dt);
    if (B.p.y < BALL_R) { B.p.y = BALL_R; B.v.y = Math.abs(B.v.y) * 0.62; B.v.x *= 0.88; B.v.z *= 0.88; if (B.v.y < 0.4) B.v.y = 0; }
    if (B.p.x < F.x0 + 0.2) { B.p.x = F.x0 + 0.2; B.v.x = Math.abs(B.v.x) * 0.5; }
    if (B.p.x > F.x1 - 0.2) { B.p.x = F.x1 - 0.2; B.v.x = -Math.abs(B.v.x) * 0.5; }
    if (B.p.z < F.z0 + 0.2) { B.p.z = F.z0 + 0.2; B.v.z = Math.abs(B.v.z) * 0.5; }
    if (B.p.z > F.z1 - 0.2) { B.p.z = F.z1 - 0.2; B.v.z = -Math.abs(B.v.z) * 0.5; }
    const bz = HOOP.z - 0.38;
    if (B.v.z < 0 && B.p.z < bz + BALL_R && B.p.z > bz - 0.3 && Math.abs(B.p.x - HOOP.x) < 0.9 && B.p.y > HOOP.y - 0.1 && B.p.y < HOOP.y + 1.0) { B.p.z = bz + BALL_R; B.v.z = -B.v.z * 0.6; }
  }
  const tmpV = new THREE.Vector3();
  function placeBall(dt, G) {
    ball.visible = true;
    const b = G.ball;
    if (b.s === 'held') {
      const av = avatarOf(b.h); if (!av) return;
      const mine = b.h === me.uid;
      const pose = mine ? myPose() : net.remote.get(b.h)?.pose;
      const hand = mine ? L.hand : (net.remote.get(b.h)?.hand || 1);
      if (pose === 'shoot') tmpV.set(0, 2.18, 0.32);
      else { const bb = Math.abs(Math.cos(Math.PI * av.drib)); tmpV.set(hand * 0.5, BALL_R + bb * 0.62, 0.34); }
      av.g.updateMatrixWorld(); B.p.copy(av.g.localToWorld(tmpV)); B.v.set(0, 0, 0);
    } else if (b.s === 'air' && B.f) {
      const t = Math.min(now() - B.ft, B.f.T);
      B.p.set(B.f.p0[0] + B.f.v0[0] * t, B.f.p0[1] + B.f.v0[1] * t - 0.5 * G9 * t * t, B.f.p0[2] + B.f.v0[2] * t);
      ball.rotation.x -= dt * 8;
    } else { ballPhysics(dt); ball.rotation.x += B.v.z * dt * 4; ball.rotation.z -= B.v.x * dt * 4; }
    ball.position.copy(B.p);
  }
  function myPose() {
    const G = G_(); if (!A || !A.mine || G.phase === 'over') return null;
    if (L.charging || L.followT > 0) return 'shoot';
    if (iHold()) return 'dribble';
    return null;
  }

  const game = {
    init(G) {
      const first = Math.random() < 0.5 ? G.red : G.blue;
      Object.assign(G, { poss: first, clear: false, ball: { s: 'held', h: first } });
      G.msg = { id: Date.now(), t: `${G.names[first]}'s ball` }; H.phaseAt = now(); B.f = null;
    },
    initSolo(G) {
      const u = G.red || G.blue;
      Object.assign(G, { poss: u, clear: false, ball: { s: 'held', h: u }, made: 0, tries: 0 });
      G.msg = { id: Date.now(), t: 'Practice' }; B.f = null;
    },
    spot(G, uid) {
      if (G.solo) return COURT.practice;
      return G.poss === uid ? COURT.check.off : COURT.check.def;
    },
    wire(G) { return { ...G, ball: { ...G.ball, p: B.p.toArray().map(r3), v: B.v.toArray().map(r3) } }; },
    state(G, prev) {
      const b = G.ball;
      if (b.f && b.f.id !== L.seenFid) { L.seenFid = b.f.id; B.f = b.f; B.ft = now(); B.p.fromArray(b.f.p0); }
      if ((b.s === 'loose' || b.s === 'dead') && b.p) { if (!A.host) { B.p.fromArray(b.p); B.v.fromArray(b.v); } B.f = null; }
      if (b.s === 'held') B.f = null;
      if (!prev || prev.check !== G.check) { L.charging = false; ui.gauge.hidden = true; }
    },
    input(uid, m, G) {
      if (m.a === 'shoot') hostShoot(G, uid, m.g, m.x, m.z);
      else if (m.a === 'steal') hostSteal(G, uid);
    },
    hostStep(dt, G) {
      if (G.phase === 'check' && now() - H.phaseAt > 1.0) { G.phase = 'play'; A.push(); }
      const b = G.ball;
      if (b.s === 'held') {
        const h = posOf(b.h);
        if (G.clear && h && d2(h.x, h.z, HOOP.x, HOOP.z) > COURT.arc + 0.15) { G.clear = false; A.msg('Cleared'); A.push(); }
      } else if (b.s === 'air') {
        if (now() - B.ft >= b.f.T) {
          if (b.make) {
            B.p.copy(HOOP); B.v.set(0, -1.6, 0); B.f = null;
            G.ball = { s: 'dead' };
            if (G.solo) { G.made = (G.made || 0) + 1; A.msg(b.pts === 3 ? 'Three!' : 'Bucket!'); H.after = { at: now() + 0.7, poss: b.shooter }; A.push(); return; }
            const other = b.shooter === G.red ? G.blue : G.red;
            if (G.clear) A.msg('Take it back first — no basket');
            else { G.score[b.shooter] += b.pts; A.msg(`${b.pts === 3 ? 'Three!' : 'Bucket!'}  ${G.names[b.shooter]} ${G.score[b.shooter]}`); }
            if (G.score[b.shooter] >= WIN) { A.over(b.shooter, `${G.names[b.shooter]} wins ${G.score[G.red]} : ${G.score[G.blue]}`); return; }
            H.after = { at: now() + 0.9, poss: other };
            A.push();
          } else {
            const away = new THREE.Vector3(rnd(-1, 1), 0, rnd(0.35, 1)).normalize();
            B.p.copy(HOOP).add(new THREE.Vector3(0, 0.05, 0)); B.v.set(away.x * rnd(1.8, 3.2), rnd(2.2, 3.6), away.z * rnd(1.8, 3.2)); B.f = null;
            G.ball = { s: 'loose' }; H.noPick[b.shooter] = now() + (G.solo ? 0.05 : 0.2);
            A.push();
          }
        }
      } else if (b.s === 'loose') {
        for (const uid of [G.red, G.blue]) {
          if (!uid) continue;
          const p = posOf(uid); if (!p || (H.noPick[uid] || 0) > now()) continue;
          if (d2(p.x, p.z, B.p.x, B.p.z) < (G.solo ? 1.0 : 0.8) && B.p.y < 1.4 + (p.y || 0)) {
            if (!G.solo && uid !== G.poss) { G.poss = uid; G.clear = true; A.msg(`${G.names[uid]} — take it back`); }
            G.ball = { s: 'held', h: uid }; A.push(); break;
          }
        }
        // 연습: 공이 멀리 굴러가 멈추면 손으로 돌아온다
        if (G.solo && B.v.lengthSq() < 0.01 && B.p.y < 0.2) { H.idle = (H.idle || 0) + dt; if (H.idle > 2.5) { H.idle = 0; G.ball = { s: 'held', h: G.poss }; A.push(); } } else H.idle = 0;
      } else if (b.s === 'dead' && H.after && now() >= H.after.at) {
        G.poss = H.after.poss; H.after = null; G.clear = false;
        if (!G.solo) { G.phase = 'check'; G.check++; H.phaseAt = now(); }
        G.ball = { s: 'held', h: G.poss }; A.push();
      }
    },
    frame(dt, G) {
      L.stealCd = Math.max(0, L.stealCd - dt); L.crossCd = Math.max(0, L.crossCd - dt);
      L.burstT = Math.max(0, L.burstT - dt); L.followT = Math.max(0, L.followT - dt);
      if (L.charging) {
        if (!iHold()) cancel();
        else { L.chargeT += dt; ui.fill.style.width = Math.min(100, (L.chargeT / FILL_S) * 100) + '%'; if (L.chargeT > FILL_S * 1.15) release(); }
      }
      placeBall(dt, G);
    },
    dress(G, on) {
      if (!on) { avatarOf(G.red)?.setJersey(null); avatarOf(G.blue)?.setJersey(null); return; }
      if (G.red) avatarOf(G.red)?.setJersey(RED, G.names[G.red]);
      if (G.blue) avatarOf(G.blue)?.setJersey(BLUE, G.names[G.blue]);
    },
    ended() { B.f = null; L.charging = false; ball.visible = false; },
    score(G) {
      if (G.solo) {
        const u = G.red || G.blue;
        return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.made || 0}</b><span class="bb-sep">/</span><b>${G.tries || 0}</b><small>Practice · waiting for a player</small>`;
      }
      const dot = (u) => (G.poss === u && G.phase !== 'over' ? '<i class="bb-dot"></i>' : '');
      return `<span class="bb-team" style="--c:${RED}">${dot(G.red)}${esc(G.names[G.red])}</span><b>${G.score[G.red]}</b><span class="bb-sep">:</span><b>${G.score[G.blue]}</b><span class="bb-team" style="--c:${BLUE}">${esc(G.names[G.blue])}${dot(G.blue)}</span>`
        + `<small>${G.phase === 'over' ? 'Final' : G.clear ? 'Take it back' : 'First to ' + WIN}</small>`;
    },
    hint() { return iHold() ? 'Hold F  Shoot     Q / E  Crossover' : A.G.solo ? 'Grab the rebound' : 'F  Steal     Space  Block'; },
    pose() { return myPose(); },
    hand() { return L.hand; },
    speed() { if (L.charging) return 0.3; if (iHold()) return L.burstT > 0 ? 1.35 : 0.88; return 0.98; },
  };

  function press() {
    const G = G_(); if (!A || !A.mine) return false;
    if (G.phase !== 'play') return true;
    if (iHold()) { L.charging = true; L.chargeT = 0; ui.fill.style.width = '0%'; ui.gauge.hidden = false; return true; }
    if (L.stealCd <= 0) { L.stealCd = 0.9; A.send({ a: 'steal' }); }
    return true;
  }
  function release() {
    if (!L.charging) return !!(A && A.mine);
    L.charging = false; ui.gauge.hidden = true;
    if (!iHold()) return true;
    const g = L.chargeT / FILL_S;
    L.followT = 0.45;
    if (P.y <= 0.001) P.vy = 4.3;
    A.send({ a: 'shoot', g, x: P.x, z: P.z });
    return true;
  }
  function cancel() { if (L.charging) { L.charging = false; ui.gauge.hidden = true; } }
  function cross(side) {
    if (!iHold() || L.crossCd > 0) return !!(A && A.mine);
    const to = side || -L.hand;
    if (to !== L.hand) { L.hand = to; L.burstT = 0.35; L.crossCd = 0.55; }
    return true;
  }

  const arena = createArena({
    key: 'bb', title: 'Basketball', ...ctx,
    pads: COURT.pads, padObjs: ctx.padObjs, padR: COURT.padR,
    exits: [{ x: COURT.exit.x, z: COURT.exit.z, door: ctx.doors && ctx.doors[0], out: { x: COURT.fence.x0 - 1.3, z: COURT.exit.z, ry: -Math.PI / 2 } }],
    area: { ...COURT.half }, cam: COURT.fence, center: { x: COURT.x, z: COURT.z }, game,
  });
  A = arena.A;
  return Object.assign(arena, {
    press, release, cancel, cross,
    sit() { if (!A.mine) return false; cross(); return true; },
    sitUp() { return false; },
    jump() { return false; },
    labels: () => ({ hit: iHold() ? 'Shoot' : 'Steal', sit: 'Cross', ready: iHold() }),
    get holding() { return iHold(); },
    get ballPos() { return B.p; },
  });
}
