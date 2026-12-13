// 공원 미니게임 공용 뼈대(농구·배드민턴·복싱이 같이 쓴다).
//  · 코트 앞 발판 2개. 한 명이 올라서면 1초 뒤 코트 안에서 혼자 연습(발판은 그 사람 자리로 맡아 둠, 초록)
//  · 다른 사람이 반대쪽 발판에 올라서면 바로 1v1 시작(연습하던 사람도 제자리로)
//  · 판정은 두 사람 중 uid 가 작은 쪽(호스트). 상태를 연결된 모두에게 보낸다 → 밖에서 구경하는 사람도 보인다
//  · 끝나면 각자 발판으로. 그만하려면 펜스 문(복싱은 링 계단) 앞 출구 원에 1.5초 서 있으면 문이 열리고 밖으로 나간다
//    다시 하려면 발판에서 한 번 내려왔다 올라선다
// 게임별 규칙은 cfg.game 훅으로 받는다(아래 createArena 주석 참고).
import * as THREE from 'three';
const now = () => performance.now() / 1000;

// 출구 표시: 바닥의 흰 점선 원 + 채워지는 초록 호(경기 중인 사람에게만 보인다)
function exitMark(scene, e) {
  const g = new THREE.Group(); g.position.set(e.x, (e.y || 0) + 0.03, e.z); g.visible = false; scene.add(g);
  const base = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
  base.rotation.x = -Math.PI / 2; g.add(base);
  const fillM = new THREE.MeshBasicMaterial({ color: '#6aa84f' });
  let fill = null, shown = -1;
  return {
    set(on, v) {
      g.visible = on; if (!on) return;
      const q = Math.round(Math.min(1, v) * 24) / 24; if (q === shown) return; shown = q;
      if (fill) { g.remove(fill); fill.geometry.dispose(); fill = null; }
      if (q > 0) { fill = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.74, 40, 1, Math.PI / 2, -q * Math.PI * 2), fillM); fill.rotation.x = -Math.PI / 2; fill.position.y = 0.005; g.add(fill); }
    },
  };
}
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// cfg: { key, title, net, me, P, posOf, avatarOf, nameOf, teleport, pads(좌표+색), padObjs(set), padR, area, center, game, ui }
// game: { init(G,A) 실전 시작 값, initSolo(G,A) 연습 시작 값, spot(G,uid) 설 자리, hostStep(dt,G,A), input(uid,m,G,A),
//         state(G,prev,A) 상태 받음, frame(dt,G,A) 매 프레임 그리기, dress(G,on) 옷·장비, wire(G) 보낼 때 덧붙일 값,
//         score(G) 점수판 html, hint(G,A) 조작 안내, pose(G,A)/hand/swing, speed(G,A) }
export function createArena(cfg) {
  const { key, net, me, P, game, ui } = cfg;
  let G = null, lastAt = 0, armed = true, since = 0, seenCheck = 0, seenMsg = 0, myPad = -1, gone = null, exitT = 0, exitAt = null;
  const EXIT_S = 1.5, EXIT_R = 0.75;
  const marks = (cfg.exits || []).map((e) => exitMark(cfg.scene, e));
  const acc = { t: 0 };
  const soloSeen = new Map(); // 다른 사람이 혼자 연습 중: uid → {pad, at}

  const mine = () => !!(G && G.phase !== 'gone' && (G.red === me.uid || G.blue === me.uid));
  const isHost = () => !!(G && G.host === me.uid);
  const opp = () => (G ? (G.red === me.uid ? G.blue : G.red) : null);
  const realBusy = () => !!(G && !G.solo && G.phase !== 'gone' && now() - lastAt < 5);
  const near = (r = 18) => Math.hypot(P.x - cfg.center.x, P.z - cfg.center.z) < r;
  const say = (t) => ui.say(t);

  const A = {
    key, me, net,
    get G() { return G; }, get host() { return isHost(); }, get mine() { return mine(); }, opp,
    now, near,
    push(extra) { push(extra); },
    msg(t) { if (G) G.msg = { id: Date.now() + Math.random(), t }; },
    say,
    // 호스트에게 입력 보내기(내가 호스트면 바로 처리)
    send(m) { if (!G) return; if (isHost()) game.input(me.uid, m, G, A); else net.send(G.host, { t: key + 'i', id: G.id, ...m }); },
    over(winner, text) { if (!G) return; G.phase = 'over'; G.win = winner; A.msg(text); push(); celebrate(); setTimeout(() => { if (G && G.phase === 'over') finish(); }, 3400); },
    finish() { finish(); },
  };

  function push(extra) {
    if (!isHost()) return;
    G.seq = (G.seq || 0) + 1; acc.t = 0; lastAt = now();
    net.broadcast({ t: key + 's', g: game.wire ? game.wire(G) : G, ...(extra || {}) });
  }
  function apply(g, from) {
    const fresh = !G || G.id !== g.id, prev = fresh ? null : G;
    if (fresh && G && mine() && G.solo && !(g.red === me.uid || g.blue === me.uid)) return; // 내가 연습 중이면 남의 상태로 덮지 않는다
    if (fresh && G) game.dress(G, false);
    G = g; lastAt = now();
    if (fresh) { seenCheck = 0; game.dress(G, true); }
    if (mine() && G.check !== seenCheck) {
      seenCheck = G.check;
      const s = game.spot(G, me.uid); if (s) cfg.teleport(s.x, s.z, s.ry);
    }
    if (G.msg && G.msg.id !== seenMsg) { seenMsg = G.msg.id; if (mine() || near()) say(G.msg.t); }
    game.state && game.state(G, prev, A, from);
    if (G.phase === 'gone') finish();
    if (prev && prev.phase !== 'over' && G.phase === 'over') celebrate();
    else if (prev && prev.phase !== 'over' && G.phase === 'over' && mine() && !isHost()) setTimeout(() => { if (G && G.phase === 'over') finish(); }, 3400);
  }
  // 승리 빵빠레(win.js): 참가자와 근처 구경꾼에게, 연습은 없음
  function celebrate() { if (!G || G.solo || !cfg.win || !(mine() || near())) return; cfg.win.show(G.win && G.names ? G.names[G.win] : null, key + ':' + G.id); }
  function finish() {
    if (!G) return;
    const was = G; game.dress(was, false);
    if (was.red === me.uid || was.blue === me.uid) {
      const i = was.red === me.uid ? 0 : 1, p = cfg.pads[i];
      if (exitAt) cfg.teleport(exitAt.out.x, exitAt.out.z, exitAt.out.ry);
      else cfg.teleport(p.x, p.z, Math.atan2(cfg.center.x - p.x, cfg.center.z - p.z));
      armed = false; ui.gauge.hidden = true;
    }
    gone = was.id; G = null; game.ended && game.ended(was, A);
  }
  function leave() {
    if (!mine()) return;
    if (isHost()) { G.phase = 'gone'; if (!G.solo) A.msg('Game ended'); push(); finish(); }
    else { net.send(G.host, { t: key + 'i', a: 'leave', id: G.id }); finish(); }
  }

  function onMessage(uid, m) {
    if (m.t === key + 's') {
      if (m.g.host !== uid || m.g.id === gone) return;
      if (m.g.solo && m.g.phase !== 'gone') soloSeen.set(uid, { pad: m.g.red ? 0 : 1, at: now() });
      else soloSeen.delete(uid);
      if (G && isHost() && m.g.id !== G.id && !G.solo) return; // 내가 판정하는 실전 중에는 다른 경기 무시
      if (G && isHost() && G.solo && m.g.id !== G.id && !(m.g.red === me.uid || m.g.blue === me.uid)) return;
      apply(m.g, uid);
    } else if (m.t === key + 'go') {
      const g = m.g;
      if (g.host !== uid || !(g.red === me.uid || g.blue === me.uid) || (G && mine() && !G.solo) || (!armed && !(G && G.solo))) { net.send(uid, { t: key + 'i', a: 'leave', id: g.id }); return; }
      if (G && G.solo && isHost()) game.dress(G, false);
      G = null; apply(g, uid);
    } else if (m.t === key + 'i' && isHost() && G && uid === opp() && (!m.id || m.id === G.id)) {
      if (m.a === 'leave') { G.phase = 'gone'; A.msg(`${G.names[uid]} left`); push(); finish(); }
      else game.input(uid, m, G, A);
    }
  }

  // 발판: 누가 서 있는지(+연습 중인 사람의 자리)
  function pads(dt) {
    const occ = cfg.pads.map(() => null);
    const people = [{ uid: me.uid, x: P.x, z: P.z }];
    for (const [uid, r] of net.remote) people.push({ uid, x: r.x, z: r.z });
    for (const q of people) cfg.pads.forEach((p, i) => { if (!occ[i] && Math.abs(q.x - p.x) < cfg.padR && Math.abs(q.z - p.z) < cfg.padR) occ[i] = q.uid; });
    if (G && G.solo && G.phase !== 'gone' && now() - lastAt < 4) { const i = G.red ? 0 : 1, u = G.red || G.blue; if (!occ.includes(u)) occ[i] = occ[i] || u; }
    for (const [u, s] of soloSeen) { if (now() - s.at > 3 || !net.remote.has(u)) { soloSeen.delete(u); continue; } if (!occ.includes(u)) occ[s.pad] = occ[s.pad] || u; }
    const busy = realBusy();
    cfg.padObjs.forEach((p, i) => p.set(!!occ[i] && !busy));
    myPad = occ.indexOf(me.uid);
    const onPad = cfg.pads.some((p) => Math.abs(P.x - p.x) < cfg.padR && Math.abs(P.z - p.z) < cfg.padR);
    if (!onPad && !mine()) armed = true;
    if (busy || myPad < 0 || !(armed || (G && G.solo && mine()))) { since = 0; return null; }
    const other = occ[1 - myPad];
    if (!other) { // 혼자: 연습
      if (G && G.solo && mine()) return null;
      since += dt; if (since < 1.0) return 'Practice…';
      since = 0; startSolo(myPad); return null;
    }
    if (!net.ready(other)) { since = 0; return 'Connecting…'; }
    if (me.uid > other) return 'Starting…';
    since += dt; if (since < 1.2) return 'Starting…';
    since = 0; startReal(occ[0], occ[1]); return null;
  }
  function base(red, blue, solo) {
    return {
      id: me.uid + '-' + Date.now(), host: me.uid, red, blue, solo,
      names: Object.fromEntries([red, blue].filter(Boolean).map((u) => [u, cfg.nameOf(u)])),
      score: Object.fromEntries([red, blue].filter(Boolean).map((u) => [u, 0])),
      phase: solo ? 'play' : 'check', check: 1, msg: null, win: null,
    };
  }
  function startSolo(i) {
    const g = base(i === 0 ? me.uid : null, i === 1 ? me.uid : null, true);
    game.initSolo(g, A);
    G = null; apply(g, me.uid); push();
  }
  function startReal(red, blue) {
    if (G && G.solo && isHost()) game.dress(G, false);
    const g = base(red, blue, false);
    game.init(g, A);
    net.send(blue === me.uid ? red : blue, { t: key + 'go', g: game.wire ? game.wire(g) : g });
    G = null; apply(g, me.uid); push();
  }

  function hostTick(dt) {
    if (!isHost() || G.phase === 'over' || G.phase === 'gone') return;
    if (!G.solo) {
      const o = opp();
      if (!net.remote.has(o) || !net.ready(o)) { G.lost = (G.lost || 0) + dt; if (G.lost > 4) { G.phase = 'gone'; A.msg('Opponent left'); push(); finish(); return; } } else G.lost = 0;
    }
    game.hostStep(dt, G, A);
    if (!G) return;
    acc.t += dt; if (acc.t > (G.solo ? 0.25 : 0.12)) push();
  }

  // 출구: 문 앞 원에 서 있으면 게이지가 차고 문이 열리다가, 다 차면 밖으로
  function exits(dt) {
    let here = null;
    if (mine()) for (const e of cfg.exits || []) if (Math.hypot(P.x - e.x, P.z - e.z) < EXIT_R) here = e;
    exitT = here ? exitT + dt : Math.max(0, exitT - dt * 3);
    (cfg.exits || []).forEach((e, i) => {
      const v = here === e ? exitT / EXIT_S : 0; marks[i].set(mine(), v);
      if (e.door) { const want = Math.min(1, v * 1.4); e.dv = want > (e.dv || 0) ? want : Math.max(0, (e.dv || 0) - dt * 1.5); e.door.open(e.dv); }
    });
    if (here && exitT >= EXIT_S) { exitAt = here; leave(); exitAt = null; exitT = 0; }
    return here ? 'Leaving…' : null;
  }

  function update(dt) {
    if (G && isHost()) hostTick(dt);
    if (G && !isHost() && now() - lastAt > 5) finish();
    const hint = pads(dt);
    const xh = exits(dt);
    if (G) { game.dress(G, true); game.frame(dt, G, A); }
    return xh || hint;
  }

  return {
    key, update, onMessage, leave,
    get playing() { return mine(); },
    get state() { return G; },
    get A() { return A; },
    pose() { return mine() && game.pose ? game.pose(G, A) : null; },
    hand() { return game.hand ? game.hand(G, A) : 1; },
    swing() { return game.swing ? game.swing(G, A) : 0; },
    speed() { return mine() && game.speed ? game.speed(G, A) : 1; },
    hint() { if (!mine()) return ''; if (exitT > 0) return 'Leaving…'; return game.hint ? game.hint(G, A) : ''; },
    area: cfg.area, cam: cfg.cam, bounds: () => (G && game.area ? game.area(G, A) : cfg.area), face: () => (mine() && game.face ? game.face(G, A) : null),
    scoreHtml() {
      if (!G || G.phase === 'gone' || !(mine() || near())) return null;
      return game.score(G, A);
    },
    near,
  };
}
