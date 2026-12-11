// 배드민턴(공원 배드민턴장). Games 의 Badminton 감각만:
//  · 셔틀은 공기저항을 받아 날아간다(높이 떴다가 뚝 떨어진다). 경로는 발사 값으로 모두가 똑같이 계산한다
//  · 셔틀이 가까울 때 F(클릭·모바일 Swing): 낮으면 클리어(높고 깊게), 어깨 높이면 드라이브, 점프 중 높은 셔틀이면 스매시
//  · Q / E(모바일 Drop): 드롭(네트 바로 너머). 타이밍(Perfect / Good / Late)에 따라 방향이 흔들린다
//  · 네트에 걸리거나 단식 라인 밖이면 상대 점수. 랠리 포인트, 11점(2점 차, 최대 15)
//  · 혼자 발판에 서면 연습: 반대편 셔틀 머신이 계속 띄워 준다(연속으로 넘긴 수를 센다)
import * as THREE from 'three';
import { mk, lit, at } from '../gfx.js';
import { chainFence, makePads, courtSign, courtFloor } from '../courtkit.js';
import { createArena, esc } from './arena.js';

const CX = 55, CZ = -14;
export const BD = {
  x: CX, z: CZ, w: 6.1, l: 13.4, sw: 5.18, netH: 1.55,
  fence: { x0: CX - 4.5, x1: CX + 4.5, z0: CZ - 8, z1: CZ + 8 },
  pads: [{ x: CX - 7.4, z: CZ - 2.1, color: '#cc0000' }, { x: CX - 7.4, z: CZ + 2.1, color: '#0b5394' }],
  padR: 0.8,
};
const RED = '#cc0000', BLUE = '#0b5394', G9 = 9.8, K = 0.2, STEP = 1 / 120;
const WIN = 11, CAP = 15, REACH = 1.75;
const MACHINE = { x: CX, y: 1.25, z: CZ + 6.3 }; // 연습: 남쪽 끝(파랑 쪽). 내가 파랑이면 북쪽으로 옮긴다
const r3 = (v) => Math.round(v * 1000) / 1000;
const rnd = (a, b) => a + Math.random() * (b - a);
const sideOf = (z) => (z < CZ ? -1 : 1); // -1 북(빨강) / 1 남(파랑)

// 셔틀 경로: 공기저항 + 중력, 네트에 걸리면 그 자리에서 떨어진다. 모두가 같은 값으로 같은 경로를 얻는다
function flight(p0, v0) {
  const p = new THREE.Vector3().fromArray(p0), v = new THREE.Vector3().fromArray(v0);
  const pts = [p.x, p.y, p.z]; let net = false, t = 0;
  while (p.y > 0.03 && t < 7) {
    const sp = v.length();
    v.x -= K * sp * v.x * STEP; v.z -= K * sp * v.z * STEP; v.y -= (G9 + K * sp * v.y) * STEP;
    const z0 = p.z; p.addScaledVector(v, STEP); t += STEP;
    if (!net && sideOf(z0) !== sideOf(p.z) && Math.abs(p.x - CX) < BD.w / 2 + 0.15 && p.y < BD.netH) {
      net = true; p.z = CZ - Math.sign(v.z) * 0.06; v.set(v.x * 0.05, Math.min(0, v.y) * 0.2 - 0.3, -Math.sign(v.z) * 0.25);
    }
    pts.push(p.x, Math.max(0.03, p.y), p.z);
  }
  return { pts, T: t, net, land: { x: p.x, z: p.z } };
}
function at_(fl, t) {
  const i = Math.max(0, Math.min(fl.pts.length / 3 - 1, t / STEP)), a = Math.floor(i), b = Math.min(fl.pts.length / 3 - 1, a + 1), u = i - a;
  const P = fl.pts;
  return new THREE.Vector3(P[a * 3] + (P[b * 3] - P[a * 3]) * u, P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u, P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * u);
}
// (from) 에서 (tx,tz) 로 떨어지게 하는 발사 속도. 각도 th 고정, 속도는 이분 탐색
function aim(from, tx, tz, th) {
  const dx = tx - from.x, dz = tz - from.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
  let lo = 2, hi = 48, v0 = null;
  for (let i = 0; i < 22; i++) {
    const s = (lo + hi) / 2;
    v0 = [ux * s * Math.cos(th), s * Math.sin(th), uz * s * Math.cos(th)];
    const f = flight(from.toArray(), v0);
    const r = (f.land.x - from.x) * ux + (f.land.z - from.z) * uz;
    if (f.net && Math.sign(f.land.z - CZ) !== Math.sign(tz - CZ)) { lo = s; continue; }
    if (r < d) lo = s; else hi = s;
  }
  return v0.map(r3);
}

export function buildBadminton(scene, statics) {
  const C = BD, F = C.fence, add = (o) => (statics.add(o), o);
  courtFloor(add, F, (g, X, Z, PX) => {
    g.fillStyle = '#4f8a5b'; g.fillRect(0, 0, 9999, 9999);
    g.fillStyle = '#3f7d50'; g.fillRect(X(C.x - C.w / 2 - 0.4), Z(C.z - C.l / 2 - 0.4), (C.w + 0.8) * PX, (C.l + 0.8) * PX);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 0.05 * PX;
    const L = (x0, z0, x1, z1) => { g.beginPath(); g.moveTo(X(x0), Z(z0)); g.lineTo(X(x1), Z(z1)); g.stroke(); };
    const x0 = C.x - C.w / 2, x1 = C.x + C.w / 2, z0 = C.z - C.l / 2, z1 = C.z + C.l / 2, s0 = C.x - C.sw / 2, s1 = C.x + C.sw / 2;
    g.strokeRect(X(x0), Z(z0), C.w * PX, C.l * PX);
    L(s0, z0, s0, z1); L(s1, z0, s1, z1);
    for (const s of [-1, 1]) { L(x0, C.z + s * 1.98, x1, C.z + s * 1.98); L(x0, C.z + s * (C.l / 2 - 0.76), x1, C.z + s * (C.l / 2 - 0.76)); L(C.x, C.z + s * 1.98, C.x, C.z + s * C.l / 2); }
  });
  // 네트: 기둥 2개 + 반투명 그물 + 흰 띠
  const post = lit('#2e3136', { flat: false, rough: 0.4 });
  for (const s of [-1, 1]) add(at(mk(new THREE.CylinderGeometry(0.04, 0.05, C.netH + 0.05, 10), post), C.x + s * (C.w / 2 + 0.15), (C.netH + 0.05) / 2, C.z));
  const nc = document.createElement('canvas'); nc.width = nc.height = 32; const nx = nc.getContext('2d');
  nx.strokeStyle = '#1b1d21'; nx.lineWidth = 3; nx.strokeRect(0, 0, 32, 32);
  const nt = new THREE.CanvasTexture(nc); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.repeat.set((C.w + 0.3) / 0.05, 0.76 / 0.05);
  const netM = new THREE.Mesh(new THREE.PlaneGeometry(C.w + 0.3, 0.76), new THREE.MeshStandardMaterial({ map: nt, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 }));
  netM.position.set(C.x, C.netH - 0.38, C.z); netM.name = 'live-bdnet'; scene.add(netM);
  add(at(mk(new THREE.BoxGeometry(C.w + 0.3, 0.05, 0.02), '#ffffff'), C.x, C.netH - 0.02, C.z));
  chainFence(add, F, 2.4);
  const pads = makePads(scene, C.pads);
  const colliders = [];
  courtSign(add, C.pads[0].x - 1.7, F.z0 + 0.6, 'Badminton', '1v1', colliders);
  // 연습용 셔틀 머신(파랑 쪽 끝, 연습할 때 반대편으로 옮겨진다)
  const machine = new THREE.Group(); machine.name = 'live-machine';
  machine.add(at(mk(new THREE.BoxGeometry(0.55, 0.9, 0.55), '#e8e8e8', { flat: false }), 0, 0.45, 0));
  const tube = mk(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 12), '#2e3136', { flat: false }); tube.rotation.x = -0.9; machine.add(at(tube, 0, 1.05, -0.12));
  machine.add(at(mk(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 14), '#cc0000', { flat: false }), 0, 1.0, 0.12));
  machine.position.set(MACHINE.x + 2.2, 0, MACHINE.z + 0.4); machine.rotation.y = Math.PI; scene.add(machine);
  return { pads, colliders, machine, rect: { ...F } };
}

export function createBadminton(ctx) {
  const { scene, net, me, P, posOf, avatarOf } = ctx;
  // 셔틀: 코르크(흰 반구) + 깃털 원뿔
  const shuttle = new THREE.Group();
  const cork = mk(new THREE.SphereGeometry(0.035, 12, 8), '#ffffff', { flat: false }); shuttle.add(cork);
  const skirt = mk(new THREE.ConeGeometry(0.06, 0.09, 14, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
  skirt.rotation.x = Math.PI; skirt.position.y = 0.06; shuttle.add(skirt);
  shuttle.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  shuttle.scale.setScalar(1.6); shuttle.visible = false; scene.add(shuttle);
  const S = { fl: null, fid: 0, ft: 0, last: new THREE.Vector3() };
  const L = { sw: 0, swCd: 0 };
  const H = { at: 0 };
  const now = () => performance.now() / 1000;
  let A = null;
  const machine = ctx.built.machine;

  const sideZ = (G, uid) => (uid === G.red ? -1 : 1);
  const homeOf = (G, uid, serve) => { const s = sideZ(G, uid); return { x: CX + (serve ? -s * 0.9 : 0), z: CZ + s * (serve ? 3.2 : 4.0), ry: s < 0 ? 0 : Math.PI }; };
  const machineSide = (G) => (G.red ? 1 : -1);
  const machinePos = (G) => new THREE.Vector3(MACHINE.x, MACHINE.y, CZ + machineSide(G) * 6.3);

  function launch(G, from, v0, by) {
    const f = { id: Date.now() + Math.random(), p0: from.toArray().map(r3), v0, by };
    G.f = f; S.fl = flight(f.p0, f.v0); S.fid = f.id; S.ft = now();
    G.turn = by === 'm' ? (G.red || G.blue) : G.solo ? 'm' : (by === G.red ? G.blue : G.red);
  }
  function target(G, by, kind, q) {
    const s = by === 'm' ? -machineSide(G) : -sideZ(G, by); // 받는 쪽
    const o = by === 'm' ? posOf(G.red || G.blue) : G.solo ? null : posOf(by === G.red ? G.blue : G.red);
    let tx = o ? (o.x < CX ? CX + rnd(1, 2.2) : CX - rnd(1, 2.2)) : CX + rnd(-2, 2);
    let depth = kind === 'drop' ? rnd(0.9, 2.0) : kind === 'smash' ? rnd(2.6, 4.6) : kind === 'drive' ? rnd(3.4, 5.4) : rnd(4.8, 6.2);
    const err = q === 'Perfect' ? 0.25 : q === 'Good' ? 0.6 : 1.25;
    tx += rnd(-err, err); depth += rnd(-err, err) * 0.8;
    return { x: tx, z: CZ + s * Math.max(0.5, depth) };
  }
  const TH = { serve: 0.9, clear: 0.78, drive: 0.22, smash: -0.22, drop: 0.5 };
  function hostSwing(G, uid, m) {
    if (G.phase === 'serve' && G.server === uid) {
      const from = new THREE.Vector3(m.x, 1.05, m.z), t = target(G, uid, 'clear', 'Good');
      G.phase = 'play'; G.rally = 0;
      launch(G, from, aim(from, t.x, t.z, TH.serve), uid); A.push(); return;
    }
    if (G.phase !== 'play' || G.turn !== uid || !S.fl || m.fid !== S.fid) return;
    const sp = at_(S.fl, Math.min(m.ts, S.fl.T));
    if (sideOf(sp.z) !== sideZ(G, uid)) return;
    const fx = Math.sin(m.ry), fz = Math.cos(m.ry);
    const rp = new THREE.Vector3(m.x + fx * 0.45, 2.0 + (m.y || 0), m.z + fz * 0.45);
    const d = rp.distanceTo(sp);
    if (d > REACH) return;
    const q = d < 0.65 ? 'Perfect' : d < 1.15 ? 'Good' : 'Late';
    let kind = m.drop ? 'drop' : sp.y < 1.3 ? 'clear' : (m.y || 0) > 0.25 && sp.y > 2.1 ? 'smash' : sp.y < 2.2 ? 'drive' : 'clear';
    const t = target(G, uid, kind, q);
    launch(G, sp, aim(sp, t.x, t.z, TH[kind] - (q === 'Late' ? 0.12 : 0)), uid);
    G.rally = (G.rally || 0) + 1; G.q = { id: Date.now(), uid, q, kind };
    A.push();
  }
  function pointTo(G, winner, why) {
    G.phase = 'point'; G.f = null; S.fl = null;
    if (G.solo) {
      G.best = Math.max(G.best || 0, G.rally || 0); G.rally = 0;
      A.msg(why); H.at = now() + 1.1; A.push(); return;
    }
    G.score[winner]++; G.server = winner;
    const a = G.score[G.red], b = G.score[G.blue];
    A.msg(`${why}  ${G.names[winner]} ${G.score[winner]}`);
    if ((Math.max(a, b) >= WIN && Math.abs(a - b) >= 2) || Math.max(a, b) >= CAP) { A.over(winner, `${G.names[winner]} wins ${a} : ${b}`); return; }
    H.at = now() + 1.3; A.push();
  }
  function judge(G) {
    const f = S.fl, by = G.f.by, recv = by === 'm' ? (G.red || G.blue) : G.solo ? 'm' : (by === G.red ? G.blue : G.red);
    const rs = recv === 'm' ? machineSide(G) : sideZ(G, recv);
    const inside = Math.abs(f.land.x - CX) <= BD.sw / 2 + 0.03 && Math.abs(f.land.z - CZ) <= BD.l / 2 + 0.03 && sideOf(f.land.z) === rs;
    if (G.solo) {
      if (by === 'm') { if (inside) pointTo(G, null, 'Miss'); else { H.at = now() + 0.6; G.phase = 'point'; G.f = null; S.fl = null; A.push(); } return; }
      if (f.net) pointTo(G, null, 'Net'); else if (!inside) pointTo(G, null, 'Out');
      else { G.phase = 'point'; G.f = null; S.fl = null; G.best = Math.max(G.best || 0, G.rally || 0); H.at = now() + 0.35; A.push(); }
      return;
    }
    if (f.net) pointTo(G, recv, 'Net');
    else if (inside) pointTo(G, by, 'Point');
    else pointTo(G, recv, 'Out');
  }

  const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const game = {
    init(G) { const s = Math.random() < 0.5 ? G.red : G.blue; Object.assign(G, { server: s, phase: 'check', f: null, rally: 0 }); G.msg = { id: Date.now(), t: `${G.names[s]} serves` }; H.at = now() + 1.0; },
    initSolo(G) { Object.assign(G, { server: 'm', phase: 'point', f: null, rally: 0, best: 0 }); G.msg = { id: Date.now(), t: 'Practice' }; H.at = now() + 1.4; },
    spot(G, uid) { return homeOf(G, uid, !G.solo && G.server === uid); },
    area(G, A2) {
      const s = sideZ(G, A2.me.uid), x0 = CX - BD.w / 2 - 0.6, x1 = CX + BD.w / 2 + 0.6;
      return s < 0 ? { x0, x1, z0: BD.fence.z0 + 0.6, z1: CZ - 0.45 } : { x0, x1, z0: CZ + 0.45, z1: BD.fence.z1 - 0.6 };
    },
    state(G, prev) {
      if (G.f && G.f.id !== S.fid) { S.fid = G.f.id; S.fl = flight(G.f.p0, G.f.v0); S.ft = now(); }
      if (!G.f) S.fl = null;
      if (G.q && (!prev || !prev.q || prev.q.id !== G.q.id) && G.q.uid === me.uid && G.q.q !== 'Good') A.say(G.q.kind === 'smash' ? 'Smash!' : G.q.q);
    },
    input(uid, m, G) { if (m.a === 'sw') hostSwing(G, uid, m); },
    hostStep(dt, G) {
      if (G.phase === 'check' && now() > H.at) { G.phase = 'serve'; A.push(); }
      else if (G.phase === 'point' && now() > H.at) {
        if (G.solo) { G.phase = 'play'; const from = machinePos(G), t = target(G, 'm', Math.random() < 0.3 ? 'drop' : 'clear', 'Perfect'); launch(G, from, aim(from, t.x, t.z, TH.clear - 0.1), 'm'); A.push(); }
        else { G.phase = 'serve'; G.check++; G.f = null; A.push(); }
      } else if (G.phase === 'play' && S.fl && now() - S.ft >= S.fl.T) judge(G);
    },
    frame(dt, G) {
      L.swCd = Math.max(0, L.swCd - dt);
      machine.position.set(G.solo ? CX : CX + 2.2, 0, G.solo ? CZ + machineSide(G) * 6.9 : MACHINE.z + 0.4);
      machine.rotation.y = G.solo && machineSide(G) < 0 ? 0 : Math.PI;
      shuttle.visible = true;
      if (G.phase === 'serve' && G.server && G.server !== 'm') {
        const av = avatarOf(G.server); if (av) { av.g.updateMatrixWorld(); av.handL.getWorldPosition(tmp); shuttle.position.copy(tmp).add(new THREE.Vector3(0, 0.08, 0)); shuttle.quaternion.identity(); }
      } else if (S.fl) {
        const t = now() - S.ft, p = at_(S.fl, t), q = at_(S.fl, t + 0.02);
        shuttle.position.copy(p);
        const dir = q.sub(p); if (dir.lengthSq() > 1e-8) shuttle.quaternion.setFromUnitVectors(up, dir.normalize().negate());
      } else if (G.solo) shuttle.position.copy(machinePos(G));
      else shuttle.visible = false;
    },
    dress(G, on) {
      for (const [u, c] of [[G.red, RED], [G.blue, BLUE]]) if (u) avatarOf(u)?.setGear(on ? 'racket' : null, c);
    },
    ended() { shuttle.visible = false; S.fl = null; machine.position.set(MACHINE.x + 2.2, 0, MACHINE.z + 0.4); machine.rotation.y = Math.PI; },
    score(G) {
      if (G.solo) { const u = G.red || G.blue; return `<span class="bb-team" style="--c:${G.red ? RED : BLUE}">${esc(G.names[u])}</span><b>${G.rally || 0}</b><small>Rally · best ${G.best || 0} · waiting for a player</small>`; }
      const dot = (u) => (G.server === u && G.phase !== 'over' ? '<i class="bb-dot bd"></i>' : '');
      return `<span class="bb-team" style="--c:${RED}">${dot(G.red)}${esc(G.names[G.red])}</span><b>${G.score[G.red]}</b><span class="bb-sep">:</span><b>${G.score[G.blue]}</b><span class="bb-team" style="--c:${BLUE}">${esc(G.names[G.blue])}${dot(G.blue)}</span><small>${G.phase === 'over' ? 'Final' : 'First to 11'}</small>`;
    },
    hint(G) { return G.phase === 'serve' && G.server === me.uid ? 'F  Serve' : 'F  Swing     Q / E  Drop     Space + F  Smash'; },
    pose() { return 'racket'; },
    swing() { return L.sw; },
    speed() { return 1.12; },
  };
  function swing(drop) {
    if (!A || !A.mine) return false;
    if (L.swCd > 0) return true;
    L.swCd = 0.28; L.sw++;
    A.send({ a: 'sw', drop: !!drop, fid: S.fid, ts: S.fl ? now() - S.ft : 0, x: r3(P.x), y: r3(P.y), z: r3(P.z), ry: r3(P.ry) });
    return true;
  }
  const arena = createArena({
    key: 'bd', title: 'Badminton', ...ctx,
    pads: BD.pads, padObjs: ctx.built.pads, padR: BD.padR,
    area: { x0: BD.fence.x0 + 0.6, x1: BD.fence.x1 - 0.6, z0: BD.fence.z0 + 0.6, z1: BD.fence.z1 - 0.6 }, cam: BD.fence,
    center: { x: CX, z: CZ }, game,
  });
  A = arena.A;
  return Object.assign(arena, {
    press: () => swing(false), release: () => !!A.mine, cancel() {}, cross: () => swing(true),
    sit() { return A.mine ? swing(true) : false; }, sitUp: () => false, jump: () => false,
    shuttle: () => (S.fl ? { p: at_(S.fl, now() - S.ft), q: at_(S.fl, now() - S.ft + 0.05), land: S.fl.land, left: S.fl.T - (now() - S.ft) } : null),
    labels: () => ({ hit: A.G && A.G.phase === 'serve' && A.G.server === me.uid ? 'Serve' : 'Swing', sit: 'Drop', ready: !!S.fl && A.G && A.G.turn === me.uid }),
  });
}
