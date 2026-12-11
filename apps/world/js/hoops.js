// 농구 1v1 (공원 안 농구장). Games 의 Basketball 에서 드리블·슈팅 감각만 가져왔다:
//  · 공을 가진 사람은 자동 드리블, Q / E 로 손 바꾸기(크로스오버, 순간 가속)
//  · 슛: F(또는 클릭·모바일 Hit)를 누르고 있다가 게이지 초록 칸에서 놓기 → 점프슛. 타이밍·거리·수비 거리로 성공률
//  · 수비: F 로 스틸, Space 점프로 블록. 놓친 공은 리바운드(먼저 잡는 사람)
//  · 하프코트, 11점 먼저. 아크 안 2점 / 밖 3점. 수비 리바운드·스틸 뒤에는 아크 밖으로 빼야 득점 인정
// 펜스 앞 발판 두 개에 두 명이 올라서면 시작하고, 끝나면 각자 발판으로 돌아온다.
// 판정은 두 사람 중 uid 가 작은 쪽(호스트)이 하고 상태를 연결된 모두에게 보낸다(구경하는 사람도 공·점수가 보인다).
import * as THREE from 'three';
import { COURT } from './court.js';
import { mk, makeBlob } from './gfx.js';

const WIN = 11, G9 = 9.8, BALL_R = 0.13;
const HOOP = new THREE.Vector3(COURT.hoopN.x, COURT.rimY, COURT.hoopN.z);
const GREEN = 0.62, PERFECT = 0.045, GREAT = 0.11, FILL_S = 0.85;
const RED = '#cc0000', BLUE = '#0b5394';
const now = () => performance.now() / 1000;
const d2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const rnd = (a, b) => a + Math.random() * (b - a);

export function createHoops({ scene, net, me, P, posOf, avatarOf, nameOf, teleport, courtPads, rims, toast }) {
  // ── 공 ──
  const ballTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#e69138'; x.fillRect(0, 0, 128, 64); x.strokeStyle = '#3a2412'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(0, 32); x.lineTo(128, 32); x.moveTo(32, 0); x.lineTo(32, 64); x.moveTo(96, 0); x.lineTo(96, 64); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const ball = mk(new THREE.SphereGeometry(BALL_R, 20, 14), 0xffffff);
  ball.material.map = ballTex; ball.visible = false; scene.add(ball);
  const ballBlob = makeBlob(0.2, 0.2); ballBlob.visible = false; scene.add(ballBlob);
  const B = { p: new THREE.Vector3(), v: new THREE.Vector3(), f: null, fid: 0, ft: 0 }; // 화면에 그리는 공

  // ── 화면 요소 ──
  const $ = (id) => document.getElementById(id);
  const ui = { score: $('bbScore'), gauge: $('bbGauge'), fill: $('bbFill'), msg: $('bbMsg'), leave: $('bbLeave') };
  ui.leave.addEventListener('click', () => leaveGame());
  let msgT = 0;
  const say = (t) => { ui.msg.textContent = t; ui.msg.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => (ui.msg.hidden = true), 1800); };

  // ── 상태 ──
  let G = null;            // 공유 상태(호스트가 만든 것). null 이면 경기 없음
  let lastStateAt = 0;     // 구경할 때: 마지막으로 받은 때(코트 사용 중 표시)
  let armed = true;        // 경기가 끝난 뒤 발판에서 한 번 내려와야 다시 시작
  let padSince = 0, myPad = -1;
  let seenCheck = 0, seenMsg = 0, seenFid = 0;
  const L = { charging: false, g: 0, chargeT: 0, followT: 0, hand: 1, burstT: 0, crossCd: 0, stealCd: 0 };
  const H = { acc: 0, stealCd: {}, noPick: {}, start: 0 }; // 호스트만 쓰는 것

  const playing = () => !!(G && G.phase !== 'gone' && (G.red === me.uid || G.blue === me.uid));
  const isHost = () => !!(G && G.host === me.uid);
  const opp = () => (G ? (G.red === me.uid ? G.blue : G.red) : null);
  const iHold = () => playing() && G.ball.s === 'held' && G.ball.h === me.uid;

  // ── 상태 보내기(호스트) ──
  function push(extra) {
    if (!isHost()) return;
    G.seq = (G.seq || 0) + 1;
    const out = { t: 'bbs', g: { ...G, ball: { ...G.ball, p: B.p.toArray().map(r3), v: B.v.toArray().map(r3) } }, ...(extra || {}) };
    net.broadcast(out);
  }
  const r3 = (v) => Math.round(v * 1000) / 1000;

  function apply(g) {
    const fresh = !G || G.id !== g.id;
    const prev = G;
    G = g; lastStateAt = now();
    if (fresh) { jerseys(); seenCheck = 0; }
    // 공
    const b = G.ball;
    if (b.f && b.f.id !== seenFid) { seenFid = b.f.id; B.f = b.f; B.ft = now(); B.p.fromArray(b.f.p0); }
    if (b.s === 'loose' || b.s === 'dead') { if (!isHost()) { B.p.fromArray(b.p); B.v.fromArray(b.v); } B.f = null; }
    if (b.s === 'held') B.f = null;
    // 체크(공수 정하고 제자리로)
    if ((G.red === me.uid || G.blue === me.uid) && G.check !== seenCheck) {
      seenCheck = G.check;
      const off = G.poss === me.uid, s = off ? COURT.check.off : COURT.check.def;
      teleport(s.x + (off ? 0 : 0), s.z, s.ry, true);
      L.charging = false; ui.gauge.hidden = true;
    }
    if (G.msg && G.msg.id !== seenMsg) { seenMsg = G.msg.id; if (playing() || near()) say(G.msg.t); }
    if (G.phase === 'gone') finish();
    else if (prev && prev.phase !== 'over' && G.phase === 'over' && playing()) setTimeout(() => { if (G && G.phase === 'over') finish(); }, 3200);
    paintScore();
  }
  function jerseys() {
    if (!G) return;
    avatarOf(G.red)?.setJersey(RED, G.names[G.red]);
    avatarOf(G.blue)?.setJersey(BLUE, G.names[G.blue]);
  }
  function finish() {
    if (!G) return;
    const was = G;
    avatarOf(was.red)?.setJersey(null); avatarOf(was.blue)?.setJersey(null);
    if (was.red === me.uid || was.blue === me.uid) {
      const pad = COURT.pads[was.red === me.uid ? 0 : 1];
      teleport(pad.x, pad.z, -Math.PI / 2 + Math.PI, false);
      armed = false;
    }
    G = null; B.f = null; L.charging = false; ui.gauge.hidden = true; ui.leave.hidden = true; ball.visible = false; ballBlob.visible = false;
    paintScore();
  }
  function leaveGame() {
    if (!playing()) return;
    if (isHost()) { G.phase = 'gone'; G.msg = { id: Date.now(), t: 'Game ended' }; push(); finish(); }
    else { net.send(G.host, { t: 'bbi', a: 'leave', id: G.id }); finish(); }
  }

  // ── 메시지 ──
  function onMessage(uid, m) {
    if (m.t === 'bbs') {
      if (G && isHost() && m.g.id !== G.id) return; // 내가 호스트인 경기 중에는 다른 경기 무시
      if (m.g.host !== uid) return;
      apply(m.g);
    } else if (m.t === 'bbstart') {
      if (G || !armed || m.g.host !== uid || !(m.g.red === me.uid || m.g.blue === me.uid)) { net.send(uid, { t: 'bbi', a: 'leave', id: m.g.id }); return; }
      apply(m.g); ui.leave.hidden = false;
    } else if (m.t === 'bbi' && isHost() && G && uid === opp()) {
      if (m.a === 'leave') { G.phase = 'gone'; G.msg = { id: Date.now(), t: `${G.names[uid]} left` }; push(); finish(); }
      else if (m.a === 'shoot') hostShoot(uid, m.g, m.x, m.z);
      else if (m.a === 'steal') hostSteal(uid);
    }
  }

  // ── 시작(발판) ──
  function padsUpdate(dt) {
    const busy = (G && G.phase !== 'gone') || now() - lastStateAt < 3;
    const occ = COURT.pads.map(() => null);
    const people = [{ uid: me.uid, x: P.x, z: P.z }];
    for (const [uid, r] of net.remote) people.push({ uid, x: r.x, z: r.z });
    for (const q of people) COURT.pads.forEach((p, i) => { if (Math.abs(q.x - p.x) < COURT.padR && Math.abs(q.z - p.z) < COURT.padR && !occ[i]) occ[i] = q.uid; });
    courtPads.forEach((p, i) => p.set(!!occ[i] && !busy));
    myPad = occ.indexOf(me.uid);
    if (myPad < 0 && !playing()) armed = true;
    if (busy || myPad < 0 || !armed) { padSince = 0; return null; }
    const other = occ[1 - myPad];
    if (!other || other === me.uid) { padSince = 0; return 'Waiting for a friend'; }
    if (!net.ready(other)) { padSince = 0; return 'Connecting…'; }
    if (me.uid > other) return 'Starting…'; // 호스트(uid 가 작은 쪽)가 시작한다
    padSince += dt;
    if (padSince < 1.2) return 'Starting…';
    padSince = 0;
    const red = occ[0], blue = occ[1];
    const first = Math.random() < 0.5 ? red : blue;
    const g = {
      id: me.uid + '-' + Date.now(), host: me.uid, red, blue,
      names: { [red]: nameOf(red), [blue]: nameOf(blue) },
      score: { [red]: 0, [blue]: 0 }, poss: first, phase: 'check', clear: false, check: 1, win: null,
      ball: { s: 'held', h: first }, msg: { id: Date.now(), t: `${nameOf(first)}'s ball` },
    };
    H.start = now(); H.phaseAt = now();
    B.f = null;
    net.send(blue === me.uid ? red : blue, { t: 'bbstart', g: { ...g, ball: { ...g.ball, p: [0, 0, 0], v: [0, 0, 0] } } });
    apply(g); ui.leave.hidden = false;
    push();
    return null;
  }

  // ── 호스트: 판정 ──
  function contestOf(shooter) {
    const o = shooter === G.red ? G.blue : G.red, sp = posOf(shooter), op = posOf(o);
    if (!sp || !op) return { d: 99, jump: 0 };
    return { d: d2(sp.x, sp.z, op.x, op.z), jump: op.y || 0 };
  }
  function timing(g) {
    if (g < 0.1) return { n: 'tap', m: 0 };
    const d = Math.abs(g - GREEN);
    if (d <= PERFECT) return { n: 'Perfect', m: 0.2 };
    if (d <= GREAT) return { n: 'Great', m: 0.1 };
    return g < GREEN ? { n: 'Early', m: -0.12 } : { n: 'Late', m: -0.15 };
  }
  function hostShoot(uid, g, x, z) {
    if (!G || G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h !== uid) return;
    const d = d2(x, z, HOOP.x, HOOP.z), tm = timing(g), three = d > COURT.arc;
    let p = d < 1.7 ? 0.76 : !three ? 0.66 - (d - 1.7) * 0.055 : 0.42 - (d - COURT.arc) * 0.08;
    if (tm.n === 'tap' && d > 2.2) p -= 0.25; else p += tm.m;
    const c = contestOf(uid);
    if (c.d < 1.0) p *= 0.65; else if (c.d < 1.6) p *= 0.82;
    p = Math.max(0.03, Math.min(0.95, p));
    const pos = posOf(uid), hand = new THREE.Vector3(x, (pos?.y || 0) + 2.2, z);
    // 블록: 가까이서 점프 중인 수비
    if (c.d < 1.5 && c.jump > 0.3 && Math.random() < 0.5) {
      const away = new THREE.Vector3(x - HOOP.x, 0, z - HOOP.z).normalize();
      B.p.copy(hand); B.v.set(away.x * rnd(2.5, 4), rnd(1, 2.5), away.z * rnd(2.5, 4) + rnd(-1, 1));
      B.f = null; G.ball = { s: 'loose', lastShot: uid };
      H.noPick[uid] = now() + 0.3;
      G.msg = { id: Date.now(), t: 'Blocked!' }; push(); return;
    }
    const make = Math.random() < p;
    const T = 0.75 + d * 0.07;
    let target;
    if (make) target = HOOP.clone().add(new THREE.Vector3(0, 0.05, 0));
    else { const a = rnd(0, Math.PI * 2); target = HOOP.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, 0.05, Math.sin(a) * 0.25)); }
    const v0 = target.clone().sub(hand).addScaledVector(new THREE.Vector3(0, -G9, 0), -0.5 * T * T).divideScalar(T);
    const f = { id: Date.now() + Math.random(), p0: hand.toArray().map(r3), v0: v0.toArray().map(r3), T: r3(T) };
    G.ball = { s: 'air', f, shooter: uid, make, pts: three ? 3 : 2 };
    B.f = f; B.ft = now(); B.p.copy(hand);
    G.msg = tm.n !== 'tap' ? { id: Date.now(), t: tm.n } : G.msg;
    push();
  }
  function hostSteal(uid) {
    if (!G || G.phase !== 'play' || G.ball.s !== 'held' || G.ball.h === uid) return;
    if ((H.stealCd[uid] || 0) > now()) return;
    H.stealCd[uid] = now() + 0.9;
    const a = posOf(uid), h = posOf(G.ball.h); if (!a || !h || d2(a.x, a.z, h.x, h.z) > 1.3) return;
    if (Math.random() > 0.3) return;
    const loser = G.ball.h;
    const dir = new THREE.Vector3(a.x - h.x, 0, a.z - h.z).normalize();
    B.p.set(h.x + dir.x * 0.4, 0.7, h.z + dir.z * 0.4); B.v.set(dir.x * 2, 2, dir.z * 2); B.f = null;
    G.ball = { s: 'loose' }; H.noPick[loser] = now() + 0.45;
    G.msg = { id: Date.now(), t: 'Stolen!' }; push();
  }
  function hostStep(dt) {
    if (!G || G.phase === 'over' || G.phase === 'gone') return;
    const o = opp();
    // 상대가 사라지면 끝
    if (!net.remote.has(o) || !net.ready(o)) { H.lost = (H.lost || 0) + dt; if (H.lost > 4) { G.phase = 'gone'; G.msg = { id: Date.now(), t: 'Opponent left' }; push(); finish(); return; } } else H.lost = 0;
    if (G.phase === 'check' && now() - H.phaseAt > 1.0) { G.phase = 'play'; push(); }
    const b = G.ball;
    if (b.s === 'held') {
      const h = posOf(b.h);
      if (G.clear && h && d2(h.x, h.z, HOOP.x, HOOP.z) > COURT.arc + 0.15) { G.clear = false; G.msg = { id: Date.now(), t: 'Cleared' }; push(); }
    } else if (b.s === 'air') {
      if (now() - B.ft >= b.f.T) {
        if (b.make) {
          B.p.copy(HOOP); B.v.set(0, -1.6, 0); B.f = null;
          const other = b.shooter === G.red ? G.blue : G.red;
          if (G.clear) { G.msg = { id: Date.now(), t: 'Take it back first — no basket' }; }
          else {
            G.score[b.shooter] += b.pts;
            G.msg = { id: Date.now(), t: `${b.pts === 3 ? 'Three!' : 'Bucket!'}  ${G.names[b.shooter]} ${G.score[b.shooter]}` };
          }
          G.ball = { s: 'dead' };
          if (G.score[b.shooter] >= WIN) { G.phase = 'over'; G.win = b.shooter; G.msg = { id: Date.now(), t: `${G.names[b.shooter]} wins ${G.score[G.red]} : ${G.score[G.blue]}` }; push(); setTimeout(() => { if (G && G.phase === 'over') finish(); }, 3200); return; }
          H.after = { at: now() + 0.9, poss: other };
          push();
        } else {
          const away = new THREE.Vector3(rnd(-1, 1), 0, rnd(0.35, 1)).normalize();
          B.p.copy(HOOP).add(new THREE.Vector3(0, 0.05, 0)); B.v.set(away.x * rnd(1.8, 3.2), rnd(2.2, 3.6), away.z * rnd(1.8, 3.2)); B.f = null;
          G.ball = { s: 'loose', lastShot: b.shooter }; H.noPick[b.shooter] = now() + 0.2;
          push();
        }
      }
    } else if (b.s === 'loose') {
      for (const uid of [G.red, G.blue]) {
        const p = posOf(uid); if (!p || (H.noPick[uid] || 0) > now()) continue;
        if (d2(p.x, p.z, B.p.x, B.p.z) < 0.8 && B.p.y < 1.4 + (p.y || 0)) {
          if (uid !== G.poss) { G.poss = uid; G.clear = true; G.msg = { id: Date.now(), t: `${G.names[uid]} — take it back` }; }
          G.ball = { s: 'held', h: uid }; push(); break;
        }
      }
    } else if (b.s === 'dead' && H.after && now() >= H.after.at) {
      G.poss = H.after.poss; H.after = null; G.clear = false; G.phase = 'check'; G.check++; H.phaseAt = now();
      G.ball = { s: 'held', h: G.poss }; push();
    }
    H.acc += dt; if (H.acc > 0.12) { H.acc = 0; push(); } // 공 위치·점수 주기적으로
  }

  // ── 공 물리(모두가 화면용으로, 호스트는 판정용으로) ──
  const F = COURT.fence;
  function ballPhysics(dt) {
    B.v.y -= G9 * dt; B.p.addScaledVector(B.v, dt);
    if (B.p.y < BALL_R) { B.p.y = BALL_R; B.v.y = Math.abs(B.v.y) * 0.62; B.v.x *= 0.88; B.v.z *= 0.88; if (B.v.y < 0.4) B.v.y = 0; }
    if (B.p.x < F.x0 + 0.2) { B.p.x = F.x0 + 0.2; B.v.x = Math.abs(B.v.x) * 0.5; }
    if (B.p.x > F.x1 - 0.2) { B.p.x = F.x1 - 0.2; B.v.x = -Math.abs(B.v.x) * 0.5; }
    if (B.p.z < F.z0 + 0.2) { B.p.z = F.z0 + 0.2; B.v.z = Math.abs(B.v.z) * 0.5; }
    if (B.p.z > F.z1 - 0.2) { B.p.z = F.z1 - 0.2; B.v.z = -Math.abs(B.v.z) * 0.5; }
    // 백보드
    const bz = HOOP.z - 0.38;
    if (B.v.z < 0 && B.p.z < bz + BALL_R && B.p.z > bz - 0.3 && Math.abs(B.p.x - HOOP.x) < 0.9 && B.p.y > HOOP.y - 0.1 && B.p.y < HOOP.y + 1.0) { B.p.z = bz + BALL_R; B.v.z = -B.v.z * 0.6; }
  }
  const tmpV = new THREE.Vector3();
  function placeBall(dt) {
    if (!G || G.phase === 'gone') { ball.visible = ballBlob.visible = false; return; }
    ball.visible = ballBlob.visible = true;
    const b = G.ball;
    if (b.s === 'held') {
      const av = avatarOf(b.h);
      if (!av) return;
      const mine = b.h === me.uid;
      const pose = mine ? myPose() : net.remote.get(b.h)?.pose;
      const hand = mine ? L.hand : (net.remote.get(b.h)?.hand || 1);
      if (pose === 'shoot') tmpV.set(0, 2.18, 0.32);
      else { const bb = Math.abs(Math.cos(Math.PI * av.drib)); tmpV.set(hand * 0.52, BALL_R + bb * 0.62, 0.36); }
      av.g.updateMatrixWorld(); B.p.copy(av.g.localToWorld(tmpV)); B.v.set(0, 0, 0);
    } else if (b.s === 'air' && B.f) {
      const t = Math.min(now() - B.ft, B.f.T);
      B.p.set(B.f.p0[0] + B.f.v0[0] * t, B.f.p0[1] + B.f.v0[1] * t - 0.5 * G9 * t * t, B.f.p0[2] + B.f.v0[2] * t);
      ball.rotation.x -= dt * 8;
    } else { ballPhysics(dt); ball.rotation.x += B.v.z * dt * 4; ball.rotation.z -= B.v.x * dt * 4; }
    ball.position.copy(B.p);
    ballBlob.position.set(B.p.x + 0.1, 0.031, B.p.z + 0.08); const k = 1 / (1 + B.p.y * 0.5); ballBlob.scale.set(0.4 * k, 1, 0.4 * k);
  }

  // ── 내 입력 ──
  function myPose() {
    if (!playing() || G.phase === 'over') return null;
    if (L.charging || L.followT > 0) return 'shoot';
    if (iHold()) return 'dribble';
    return null;
  }
  function hitDown() {
    if (!playing() || G.phase !== 'play') return false;
    if (iHold()) { L.charging = true; L.chargeT = 0; ui.gauge.hidden = false; return true; }
    if (L.stealCd <= 0) { L.stealCd = 0.9; if (isHost()) hostSteal(me.uid); else net.send(G.host, { t: 'bbi', a: 'steal' }); }
    return true;
  }
  function hitUp() {
    if (!L.charging) return;
    L.charging = false; ui.gauge.hidden = true;
    if (!iHold()) return;
    const g = L.chargeT / FILL_S;
    L.followT = 0.45;
    if (P.y <= 0.001) P.vy = 4.3; // 점프슛
    if (isHost()) hostShoot(me.uid, g, P.x, P.z); else net.send(G.host, { t: 'bbi', a: 'shoot', g, x: P.x, z: P.z });
    const tm = timing(g); if (tm.n !== 'tap') say(tm.n);
  }
  function hitCancel() { if (L.charging) { L.charging = false; ui.gauge.hidden = true; } }
  function cross(side) {
    if (!iHold() || L.crossCd > 0) return;
    const to = side || -L.hand;
    if (to !== L.hand) { L.hand = to; L.burstT = 0.35; L.crossCd = 0.55; }
  }

  // ── 점수판 ──
  const near = () => d2(P.x, P.z, COURT.x, COURT.z) < 26;
  function paintScore() {
    const show = G && G.phase !== 'gone' && (playing() || near());
    ui.score.hidden = !show;
    if (!show) return;
    const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const ball = (u) => (G.poss === u && G.phase !== 'over' ? '<i class="bb-dot"></i>' : '');
    ui.score.innerHTML = `<span class="bb-team" style="--c:${RED}">${ball(G.red)}${esc(G.names[G.red])}</span><b>${G.score[G.red]}</b><span class="bb-sep">:</span><b>${G.score[G.blue]}</b><span class="bb-team" style="--c:${BLUE}">${esc(G.names[G.blue])}${ball(G.blue)}</span>`
      + `<small>${G.phase === 'over' ? 'Final' : G.clear ? 'Take it back' : 'First to ' + WIN}</small>`;
  }

  // ── 매 프레임 ──
  let lastPaint = 0;
  function update(dt) {
    L.stealCd = Math.max(0, L.stealCd - dt); L.crossCd = Math.max(0, L.crossCd - dt);
    L.burstT = Math.max(0, L.burstT - dt); L.followT = Math.max(0, L.followT - dt);
    if (L.charging) {
      if (!iHold()) hitCancel();
      else { L.chargeT += dt; ui.fill.style.width = Math.min(100, (L.chargeT / FILL_S) * 100) + '%'; if (L.chargeT > FILL_S * 1.15) hitUp(); }
    }
    if (isHost()) hostStep(dt);
    // 경기 상태를 한동안 못 받으면(호스트가 사라짐) 끝낸다
    if (G && !isHost() && now() - lastStateAt > 5) finish();
    const hint = padsUpdate(dt);
    if (G) jerseys(); // 늦게 생긴 아바타에도(같은 값이면 아바타가 건너뛴다)
    placeBall(dt);
    if (now() - lastPaint > 0.5) { lastPaint = now(); paintScore(); }
    return hint;
  }

  return {
    update, onMessage, hitDown, hitUp, hitCancel, cross, leaveGame,
    get playing() { return playing(); },
    get pose() { return myPose(); },
    get hand() { return L.hand; },
    get holding() { return iHold(); },
    speed() { if (!playing()) return 1; if (L.charging) return 0.3; if (iHold()) return L.burstT > 0 ? 1.35 : 0.88; return 0.98; },
    get state() { return G; },
    get ballPos() { return B.p; },
    opponent: opp,
  };
}
