// 미니골프 9홀(공원 남동쪽 잔디, GOLF 사각형). 3×3 칸에 레인 하나씩, 줄마다 방향을 바꿔 1→9 로 이어진다.
//  · 입구(서쪽) 초록 원에서 클릭 = 판 열기(처음 사람이 호스트) / 들어가기, 호스트가 한 번 더 클릭 = 시작(최대 4명, 15초 지나면 자동 시작)
//  · 내 차례면 내 공 뒤에 서서 마우스로 방향(바닥 점선), 꾹 누르면 힘 게이지 → 떼면 퍼팅
//  · 공 물리(구름 마찰·벽 반사·경사·풍차 날개·컵)는 발사 값(위치·각도·힘·시각)으로 모두가 똑같이 계산한다. 호스트가 결과로 차례·타수를 정한다
//  · 홀마다 최대 6타(못 넣으면 7타), 9홀 뒤 타수가 적은 사람 승리 → 빵빠레(win.js). 코스에서 멀리 떠나면(12m) 기권
//  · P2P: 상태 `golf {g}`(호스트 → 모두), 입력 `golfi {a}`(→ 호스트)
import * as THREE from 'three';
import { mk, lit, at, textTexture } from './gfx.js';
import { esc } from './games/arena.js';

export { HOLES };
export const GOLF = { x: 37, z: 54, w: 32, d: 22 };
const CW = GOLF.w / 3, CD = GOLF.d / 3;
export const onGolf = (x, z, m = 0) => Math.abs(x - GOLF.x) < GOLF.w / 2 + 1 + m && Math.abs(z - GOLF.z) < GOLF.d / 2 + 1 + m;
export const START = { x: GOLF.x - GOLF.w / 2 + CW / 2 - 3, z: GOLF.z - GOLF.d / 2 - 2.2, r: 1.3 };
const BALL_R = 0.045, WALL_T = 0.04, CUP_R = 0.085, MAX_STROKES = 6, TOP = 0.03, MAXP = 4;
const BALL_COL = ['#ffffff', '#ffd84a', '#ff7ab0', '#6fd3ff'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / s);
const rect = (hl, hw) => [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]];

// 홀(레인 좌표: 레인은 +x 로 간다, 칸 가운데가 원점)
const HOLES = [
  { name: 'Straight', poly: rect(4.4, 0.75), tee: [-3.7, 0], cup: [3.6, 0], par: 2 },
  { name: 'Corner', poly: [[-4.4, -2.6], [4.4, -2.6], [4.4, 2.6], [2.9, 2.6], [2.9, -1.1], [-4.4, -1.1]], tee: [-3.7, -1.85], cup: [3.65, 1.9], par: 3 },
  { name: 'Hill', poly: rect(4.4, 0.75), tee: [-3.7, 0], cup: [3.6, 0], par: 2, h: (x) => 0.16 * Math.exp(-(x * x) / 1.2) },
  { name: 'Bumps', poly: rect(4.4, 1.0), tee: [-3.7, 0], cup: [3.6, 0.3], par: 3, h: (x, z) => 0.13 * gauss(x, z, -1, 0.45, 0.35) + 0.13 * gauss(x, z, 1.3, -0.45, 0.35) + 0.1 * gauss(x, z, 2.6, 0.6, 0.25) },
  { name: 'Block', poly: rect(4.4, 1.0), tee: [-3.7, 0], cup: [3.6, 0], par: 3, obs: [[[0.3, -0.55], [0.85, 0], [0.3, 0.55], [-0.25, 0]]] },
  { name: 'Gate', poly: rect(4.4, 0.75), tee: [-3.7, 0], cup: [3.6, -0.3], par: 3, obs: [[[0.3, -0.75], [0.5, -0.75], [0.5, -0.22], [0.3, -0.22]], [[0.3, 0.22], [0.5, 0.22], [0.5, 0.75], [0.3, 0.75]], [[2.0, 0.1], [2.2, 0.1], [2.2, 0.75], [2.0, 0.75]]] },
  { name: 'Windmill', poly: rect(4.4, 0.75), tee: [-3.7, 0], cup: [3.6, 0], par: 3, obs: [[[0.2, -0.75], [0.8, -0.75], [0.8, -0.22], [0.2, -0.22]], [[0.2, 0.22], [0.8, 0.22], [0.8, 0.75], [0.2, 0.75]]], mill: { x: 0.5 } },
  { name: 'Tunnel', poly: rect(4.4, 0.75), tee: [-3.7, 0.4], cup: [3.6, -0.4], par: 3, obs: [[[-1.6, 0.75], [-1.0, 0.28], [1.0, 0.28], [1.6, 0.75]], [[-1.6, -0.75], [1.6, -0.75], [1.0, -0.28], [-1.0, -0.28]]], tunnel: { x0: -1.0, x1: 1.0 } },
  { name: 'Two tier', poly: rect(4.4, 0.75), tee: [-3.7, 0], cup: [3.4, 0], par: 3, h: (x) => 0.3 * ss(0.2, 1.4, x) },
];
for (const H of HOLES) {
  H.segs = [];
  for (const p of [H.poly, ...(H.obs || [])]) for (let i = 0; i < p.length; i++) H.segs.push([p[i], p[(i + 1) % p.length]]);
  H.hf = H.h || (() => 0);
}
// 칸 배치: 줄마다 방향을 바꾼다(0·2 줄은 +x, 1 줄은 -x)
function cell(i) {
  const row = Math.floor(i / 3), c = i % 3, col = row % 2 ? 2 - c : c;
  return { x: GOLF.x - GOLF.w / 2 + CW * (col + 0.5), z: GOLF.z - GOLF.d / 2 + CD * (row + 0.5), f: row % 2 ? -1 : 1 };
}
const toW = (i, lx, lz) => { const c = cell(i); return { x: c.x + c.f * lx, z: c.z + lz }; };
const toL = (i, x, z) => { const c = cell(i); return { x: (x - c.x) * c.f, z: z - c.z }; };

// 풍차: 날개 4개가 Date.now() 기준으로 돈다. 날개가 아래(틈 쪽)를 지나는 동안 막힌다
const millA = (t) => (t / 1000) * 1.3;
const millBlocked = (t) => { const a = millA(t); for (let k = 0; k < 4; k++) { const d = Math.atan2(Math.sin(a + (k * Math.PI) / 2 + Math.PI), Math.cos(a + (k * Math.PI) / 2 + Math.PI)); if (Math.abs(d) < 0.32) return true; } return false; };

// 공 굴리기: 같은 입력이면 누구에게나 같은 경로. path = 1/60초마다 [x,z,y]
export function simulate(hi, x, z, ang, v, t0) {
  const H = HOLES[hi], dt = 1 / 240, path = [];
  let vx = Math.cos(ang) * v, vz = Math.sin(ang) * v, inCup = false;
  const grad = (x, z) => { const e = 0.01; return [(H.hf(x + e, z) - H.hf(x - e, z)) / (2 * e), (H.hf(x, z + e) - H.hf(x, z - e)) / (2 * e)]; };
  for (let i = 0; i < 240 * 20; i++) {
    const [gx, gz] = grad(x, z);
    vx -= 6.5 * gx * dt; vz -= 6.5 * gz * dt;
    let sp = Math.hypot(vx, vz);
    const dec = (0.95 + 0.32 * sp) * dt;
    if (sp <= dec) { vx = vz = 0; sp = 0; } else { vx -= (vx / sp) * dec; vz -= (vz / sp) * dec; }
    x += vx * dt; z += vz * dt;
    for (const [a, b] of H.segs) {
      const ex = b[0] - a[0], ez = b[1] - a[1], L2 = ex * ex + ez * ez;
      const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / L2, 0, 1), cx = a[0] + ex * t, cz = a[1] + ez * t;
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), R = BALL_R + WALL_T;
      if (d < R && d > 1e-6) {
        const nx = dx / d, nz = dz / d; x = cx + nx * R; z = cz + nz * R;
        const vn = vx * nx + vz * nz; if (vn < 0) { vx -= 1.72 * vn * nx; vz -= 1.72 * vn * nz; }
      }
    }
    if (H.mill && Math.abs(z) < 0.22 && Math.abs(x - H.mill.x) < 0.12 + BALL_R && millBlocked(t0 + i * dt * 1000)) { x = H.mill.x + Math.sign(x - H.mill.x || -1) * (0.12 + BALL_R); vx = -vx * 0.6; }
    const cd = Math.hypot(x - H.cup[0], z - H.cup[1]);
    if (cd < CUP_R) {
      if (sp < 1.5) { inCup = true; x = H.cup[0]; z = H.cup[1]; }
      else { vx += ((H.cup[0] - x) / cd) * 6 * dt; vz += ((H.cup[1] - z) / cd) * 6 * dt; } // 빠르면 컵 가장자리를 타고 지나간다
    }
    if (i % 4 === 0 || inCup) path.push([x, z]);
    if (inCup) break;
    if (sp < 0.03 && Math.hypot(gx, gz) * 6.5 < 0.95) break;
  }
  return { x, z, inCup, path };
}

// ── 코스 짓기(정적 → statics 에 넣어 bake, 풍차 날개·깃발은 scene 에 따로) ──
export function buildGolf(scene, statics) {
  const carpet = lit('#2f9a44', { rough: 0.95 }), rail = lit('#b9773e', { rough: 0.7 }), block = lit('#d8d2c4', { rough: 0.8 });
  const base = mk(new THREE.BoxGeometry(GOLF.w + 1.6, 0.04, GOLF.d + 1.6), '#d9cfb0', { cast: false }); at(base, GOLF.x, 0.0, GOLF.z); statics.add(base);
  // 코스 둘레 낮은 나무 테두리
  for (const [w, d, x, z] of [[GOLF.w + 1.6, 0.12, 0, -(GOLF.d + 1.6) / 2], [GOLF.w + 1.6, 0.12, 0, (GOLF.d + 1.6) / 2], [0.12, GOLF.d + 1.6, -(GOLF.w + 1.6) / 2, 0], [0.12, GOLF.d + 1.6, (GOLF.w + 1.6) / 2, 0]]) {
    statics.add(at(mk(new THREE.BoxGeometry(w, 0.14, d), rail), GOLF.x + x, 0.07, GOLF.z + z));
  }
  const live = new THREE.Group(); live.name = 'live-golf'; scene.add(live);
  const mills = [];
  HOLES.forEach((H, i) => {
    const c = cell(i), g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.scale.x = c.f;
    // 바닥: 높이가 있으면 격자를 휘고, 아니면 다각형 판
    let geo;
    if (H.h) {
      const [x0, z0] = H.poly[0], x1 = H.poly[1][0], z1 = H.poly[2][1];
      geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 64, 14); geo.rotateX(-Math.PI / 2);
      const p = geo.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, TOP + H.hf(p.getX(k), p.getZ(k)));
      geo.computeVertexNormals();
      // 옆면
      const side = mk(new THREE.BoxGeometry(x1 - x0, TOP, z1 - z0), carpet); side.position.y = TOP / 2; g.add(side);
    } else {
      const s = new THREE.Shape(H.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      geo = new THREE.ExtrudeGeometry(s, { depth: TOP, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    }
    const floor = mk(geo, carpet, { cast: false }); g.add(floor);
    // 벽: 선분마다 나무 막대(높이는 그 자리 바닥 높이를 따라)
    for (const [a, b] of HOLES[i].segs) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const isObs = !H.poly.some((p) => p === a);
      const m = mk(new THREE.BoxGeometry(L + WALL_T * 2, isObs ? 0.16 : 0.1, WALL_T * 2), isObs ? block : rail);
      m.position.set(mx, TOP + H.hf(mx, mz) + (isObs ? 0.08 : 0.05), mz); m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]); g.add(m);
    }
    // 장애물 윗면
    for (const p of H.obs || []) {
      const s = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, -z)));
      const og = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }); og.rotateX(-Math.PI / 2);
      g.add(at(mk(og, block), 0, TOP, 0));
    }
    // 컵·티
    const cupH = TOP + H.hf(H.cup[0], H.cup[1]);
    g.add(at(mk(new THREE.CylinderGeometry(CUP_R, CUP_R, 0.004, 24), '#111111', { cast: false }), H.cup[0], cupH + 0.002, H.cup[1]));
    { const rim = at(mk(new THREE.TorusGeometry(CUP_R, 0.006, 6, 24), '#ffffff', { cast: false }), H.cup[0], cupH + 0.004, H.cup[1]); rim.rotation.x = Math.PI / 2; g.add(rim); }
    g.add(at(mk(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 6), '#eeeeee'), H.cup[0], cupH + 0.475, H.cup[1]));
    g.add(at(mk(new THREE.BoxGeometry(0.34, 0.004, 0.26), '#f4f4f0', { cast: false }), H.tee[0], TOP + H.hf(...H.tee) + 0.003, H.tee[1]));
    // 풍차·터널(장식)
    if (H.mill) {
      // 풍차 몸통: 틈 양옆 기둥 + 위 지붕(날개는 레인 쪽 앞면에서 x 축으로 돈다)
      for (const sz of [-1, 1]) g.add(at(mk(new THREE.BoxGeometry(0.6, 0.72, 0.53), '#c94b3b'), H.mill.x, TOP + 0.36, sz * 0.485));
      g.add(at(mk(new THREE.BoxGeometry(0.6, 0.3, 1.5), '#c94b3b'), H.mill.x, TOP + 0.87, 0));
      const roof = mk(new THREE.ConeGeometry(0.62, 0.6, 4), '#5b3a26'); roof.rotation.y = Math.PI / 4; roof.position.set(H.mill.x, TOP + 1.32, 0); g.add(roof);
      mills.push({ i, H });
    }
    if (H.tunnel) {
      const tg = new THREE.CylinderGeometry(0.8, 0.8, H.tunnel.x1 - H.tunnel.x0, 24, 1, true, -Math.PI / 2, Math.PI); tg.rotateZ(Math.PI / 2); tg.scale(1, 0.55, 1);
      const tm = new THREE.MeshStandardMaterial({ color: '#7b8a96', roughness: 0.6, side: THREE.DoubleSide });
      const tt = new THREE.Mesh(tg, tm); tt.position.set((H.tunnel.x0 + H.tunnel.x1) / 2, TOP, 0); tt.castShadow = true; g.add(tt);
    }
    // 홀 번호 판(티 옆)
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ map: textTexture([String(i + 1), H.name], { w: 256, h: 184, bg: '#1d3d23', size: 70 }), roughness: 0.8 }));
    sign.position.set(H.tee[0] - 0.55, 0.55, H.tee[1] - 1.05); sign.scale.x = c.f; g.add(sign);
    g.add(at(mk(new THREE.BoxGeometry(0.05, 0.42, 0.05), '#5b3a26'), H.tee[0] - 0.55, 0.21, H.tee[1] - 1.08));
    g.updateMatrixWorld(true); statics.add(g);
    // 깃발(번호)
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshStandardMaterial({ map: textTexture([String(i + 1)], { w: 128, h: 84, bg: '#d83a2e', size: 64 }), side: THREE.DoubleSide, roughness: 0.7 }));
    const fw = toW(i, H.cup[0], H.cup[1]); flag.position.set(fw.x + 0.17 * c.f, cupH + 0.82, fw.z); live.add(flag);
  });
  // 풍차 날개
  for (const m of mills) {
    const w = toW(m.i, m.H.mill.x - 0.33, 0), hub = new THREE.Group(); hub.position.set(w.x, TOP + 0.92, w.z); live.add(hub);
    hub.add(mk(new THREE.SphereGeometry(0.07, 10, 8), '#5b3a26'));
    for (let k = 0; k < 4; k++) { const b = mk(new THREE.BoxGeometry(0.02, 0.84, 0.15), '#f3ead8'); b.position.y = 0.46; const arm = new THREE.Group(); arm.rotation.x = (k * Math.PI) / 2; arm.add(b); hub.add(arm); }
    m.hub = hub;
  }
  // 입구: 초록 원 + 간판
  const pad = new THREE.Mesh(new THREE.RingGeometry(START.r - 0.12, START.r, 40), new THREE.MeshBasicMaterial({ color: '#6aa84f' })); pad.rotation.x = -Math.PI / 2; pad.position.set(START.x, 0.03, START.z); live.add(pad);
  const sg = new THREE.Group(); sg.position.set(START.x - 1.2, 0, START.z - 1.6);
  sg.add(at(mk(new THREE.BoxGeometry(0.08, 1.6, 0.08), '#5b3a26'), -0.75, 0.8, 0)); sg.add(at(mk(new THREE.BoxGeometry(0.08, 1.6, 0.08), '#5b3a26'), 0.75, 0.8, 0));
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.06), [lit('#1d3d23'), lit('#1d3d23'), lit('#1d3d23'), lit('#1d3d23'), new THREE.MeshStandardMaterial({ map: textTexture(['MINI GOLF', '9 HOLES'], { w: 512, h: 170, bg: '#1d3d23', size: 62 }) }), new THREE.MeshStandardMaterial({ map: textTexture(['MINI GOLF', '9 HOLES'], { w: 512, h: 170, bg: '#1d3d23', size: 62 }) })]);
  board.position.y = 1.35; board.castShadow = true; sg.add(board); sg.rotation.y = Math.PI; sg.position.set(START.x + 2.2, 0, START.z - 0.6); scene.add(sg);
  return {
    update() { const a = millA(Date.now()); for (const m of mills) m.hub.rotation.x = a; },
  };
}

// ── 게임 ──
export function createGolf({ scene, net, me, P, built, nameOf, avatarOf, ui, win, sound, teleport, groundY }) {
  let G = null, lastAt = 0, rollAnim = null, chg = null, seenShot = 0, celebrated = '', armed = true, awayT = 0, swingN = 0;
  const now = () => performance.now() / 1000;
  const balls = BALL_COL.map((c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 })); m.castShadow = true; m.visible = false; scene.add(m); return m; });
  const dots = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; });
  const isHost = () => !!(G && G.host === me.uid);
  const inGame = () => !!(G && G.players.includes(me.uid) && G.phase !== 'gone');
  const myTurn = () => !!(G && G.phase === 'play' && G.turn === me.uid && !G.roll);
  const ballY = (i, lx, lz) => TOP + HOLES[i].hf(lx, lz) + BALL_R;
  const push = () => { if (!G || !isHost()) return; G.at = Date.now(); lastAt = now(); for (const u of net.remote.keys()) net.send(u, { t: 'golf', g: G }); apply(G); };
  const say = (t) => ui.say(t);
  const send = (m) => { if (!G) return; if (isHost()) input(me.uid, m); else net.send(G.host, { t: 'golfi', id: G.id, ...m }); };

  function nextTurn() {
    const left = G.players.filter((u) => !G.done[u]);
    if (!left.length) { G.turn = null; G.nextAt = Date.now() + 1800; return; }
    const k = left.indexOf(G.turn); G.turn = left[(k + 1) % left.length] ?? left[0];
    if (!left.includes(G.turn)) G.turn = left[0];
  }
  function startHole(h) {
    G.hole = h; G.done = {}; G.balls = {}; G.cnt = {}; G.roll = null;
    for (const u of G.players) { G.balls[u] = [...HOLES[h].tee]; G.cnt[u] = 0; }
    G.turn = G.players[0]; G.nextAt = 0;
  }
  function input(uid, m) {
    if (!G || !isHost()) return;
    if (m.a === 'join' && G.phase === 'wait' && !G.players.includes(uid) && G.players.length < MAXP) { G.players.push(uid); G.names[uid] = nameOf(uid); G.strokes[uid] = []; push(); }
    else if (m.a === 'start' && uid === G.host && G.phase === 'wait') { G.phase = 'play'; startHole(0); push(); }
    else if (m.a === 'leave') { drop(uid); push(); }
    else if (m.a === 'putt' && G.phase === 'play' && G.turn === uid && !G.roll) {
      const b = G.balls[uid], v = clamp(+m.v || 0, 0.3, 6.2), ang = +m.ang || 0, t0 = +m.t0 || Date.now();
      const r = simulate(G.hole, b[0], b[1], ang, v, t0);
      G.cnt[uid] = (G.cnt[uid] || 0) + 1;
      G.shot = { n: (G.shot?.n || 0) + 1, uid, x: b[0], z: b[1], ang, v, t0, hole: G.hole };
      G.roll = { until: Date.now() + (r.path.length / 60) * 1000 + 350, uid, x: r.x, z: r.z, inCup: r.inCup };
      push();
    }
  }
  function drop(uid) {
    const k = G.players.indexOf(uid); if (k < 0) return;
    G.players.splice(k, 1); delete G.done[uid];
    if (!G.players.length) { G.phase = 'gone'; return; }
    if (uid === G.host) G.host = G.players[0]; // 호스트가 나가면 다음 사람
    if (G.turn === uid) nextTurn();
  }
  function hostTick() {
    if (!isHost() || !G) return;
    const t = Date.now();
    if (G.phase === 'wait' && t - G.made > 15000) { G.phase = 'play'; startHole(0); push(); return; }
    if (G.phase !== 'play') { if (G.phase === 'over' && t > G.endAt) { G.phase = 'gone'; push(); } else if (now() - lastAt > 1) push(); return; }
    for (const u of [...G.players]) if (u !== me.uid && !net.remote.has(u)) { G.lost = G.lost || {}; G.lost[u] = (G.lost[u] || 0) + 1; if (G.lost[u] > 150) { drop(u); push(); } } else if (G.lost) delete G.lost[u];
    if (G.roll && t > G.roll.until) {
      const R = G.roll, u = R.uid; G.roll = null;
      G.balls[u] = [R.x, R.z];
      if (R.inCup || G.cnt[u] >= MAX_STROKES) { G.done[u] = true; G.strokes[u][G.hole] = R.inCup ? G.cnt[u] : MAX_STROKES + 1; G.msg = { id: t, t: R.inCup ? `${G.names[u]} ${G.cnt[u] === 1 ? 'HOLE IN ONE!' : 'in · ' + G.cnt[u]}` : `${G.names[u]} max strokes` }; }
      nextTurn(); push(); if (!G) return;
    }
    if (G.turn == null && G.nextAt && t > G.nextAt) {
      if (G.hole < 8) startHole(G.hole + 1);
      else {
        const tot = (u) => G.strokes[u].reduce((s, v) => s + (v || 0), 0);
        const best = Math.min(...G.players.map(tot)), ws = G.players.filter((u) => tot(u) === best);
        G.phase = 'over'; G.win = ws.length === 1 ? ws[0] : null; G.endAt = t + 7000; G.turn = null;
      }
      push();
    }
    if (now() - lastAt > 1) push();
  }
  // 상태 반영(받은 쪽·호스트 모두). 바뀐 것은 이전 객체가 아니라 기억해 둔 값과 비교한다(호스트는 같은 객체를 고친다)
  const memo = { players: [], msg: null, hole: null, turn: null };
  function apply(g) {
    G = g; lastAt = now();
    for (const u of memo.players) if (!G.players.includes(u)) avatarOf(u)?.setGear(null);
    memo.players = [...G.players];
    if (G.shot && G.shot.n !== seenShot) {
      seenShot = G.shot.n;
      const s = G.shot, r = simulate(s.hole, s.x, s.z, s.ang, s.v, s.t0);
      rollAnim = { uid: s.uid, hole: s.hole, path: r.path, t: 0, inCup: r.inCup };
      const w = toW(s.hole, s.x, s.z); sound.tap(w.x, 0.1, w.z, 0.9);
      if (s.uid === me.uid) swingN++;
    }
    if (G.msg && memo.msg !== G.msg.id) { memo.msg = G.msg.id; say(G.msg.t); }
    const hk = G.phase === 'play' ? G.id + ':' + G.hole : null;
    if (hk && memo.hole !== hk) { memo.hole = hk; if (G.players.includes(me.uid)) say(`Hole ${G.hole + 1} · ${HOLES[G.hole].name} · par ${HOLES[G.hole].par}`); }
    const tk = G.phase === 'play' && G.turn === me.uid && !G.roll ? G.id + ':' + G.hole + ':' + (G.cnt[me.uid] || 0) : null;
    if (tk && memo.turn !== tk) { memo.turn = tk; goToBall(); }
    if (G.phase === 'over' && celebrated !== G.id && (G.players.includes(me.uid) || near(20))) { celebrated = G.id; win.show(G.win ? G.names[G.win] : null, 'golf' + G.id); }
    if (G.phase === 'gone') end();
  }
  function goToBall() {
    const b = G.balls[me.uid]; if (!b) return;
    const H = HOLES[G.hole], ang = Math.atan2(H.cup[1] - b[1], H.cup[0] - b[0]);
    const w = toW(G.hole, b[0], b[1]), c = cell(G.hole), dx = Math.cos(ang) * c.f, dz = Math.sin(ang);
    teleport(w.x - dx * 0.25 - dz * 0.4, w.z - dz * 0.25 + dx * 0.4, Math.atan2(dx, dz)); // 공 왼쪽 옆에 서서(카메라가 공을 가리지 않게) 컵 쪽을 본다
  }
  function end() {
    for (const u of G?.players || []) avatarOf(u)?.setGear(null);
    avatarOf(me.uid)?.setGear(null);
    G = null; rollAnim = null; chg = null; ui.gauge.hidden = true;
    for (const b of balls) b.visible = false; for (const d of dots) d.visible = false;
  }
  function onMessage(uid, m) {
    if (m.t === 'golf' && m.g && typeof m.g === 'object') {
      const g = m.g; if (!Array.isArray(g.players) || g.players.length > MAXP || g.host !== uid) return;
      if (G && G.id !== g.id && isHost() && G.phase !== 'gone') return; // 내가 연 판이 있으면 무시
      apply(g);
    } else if (m.t === 'golfi' && G && m.id === G.id) input(uid, m);
  }
  const near = (r = 16) => Math.abs(P.x - GOLF.x) < GOLF.w / 2 + r && Math.abs(P.z - GOLF.z) < GOLF.d / 2 + r;
  const onStart = () => Math.hypot(P.x - START.x, P.z - START.z) < START.r;

  // 입구 클릭: 판 열기·들어가기·시작
  function startClick() {
    if (!onStart()) return false;
    if (!G || G.phase === 'gone') {
      G = null; const id = me.uid.slice(0, 6) + Date.now().toString(36);
      G = { id, host: me.uid, made: Date.now(), phase: 'wait', players: [me.uid], names: { [me.uid]: nameOf(me.uid) }, strokes: { [me.uid]: [] }, hole: 0, balls: {}, cnt: {}, done: {}, turn: null };
      push(); say('Mini golf: others can join here · click again to start'); return true;
    }
    if (G.phase === 'wait' && !G.players.includes(me.uid)) { send({ a: 'join' }); say('Joined'); return true; }
    if (G.phase === 'wait' && isHost()) { send({ a: 'start' }); return true; }
    return false;
  }
  function putt(ang, v) { if (myTurn() && !rollAnim) send({ a: 'putt', ang, v, t0: Date.now() }); }
  // 조준 방향(월드) → 레인 각도
  const aimDir = () => { const yaw = P.ry; return { x: Math.sin(yaw), z: Math.cos(yaw) }; };
  const laneAng = () => { const d = aimDir(), c = cell(G.hole); return Math.atan2(d.z, d.x * c.f); };
  const power = () => { if (!chg) return 0; const t = (now() - chg.t) / 1.3; const k = t % 2; return k < 1 ? k : 2 - k; };

  function frame(dt) {
    built.update();
    if (G && !isHost() && now() - lastAt > 6) end();
    if (!G) return;
    if (isHost()) hostTick();
    if (!G) return;
    // 기권: 코스를 멀리 떠나면
    if (inGame()) { awayT = near(12) ? 0 : awayT + dt; if (awayT > 3) { send({ a: 'leave' }); say('Left mini golf'); end(); return; } }
    // 공
    G.players.forEach((u, k) => {
      const m = balls[k]; let lx, lz, hole = G.hole;
      if (rollAnim && rollAnim.uid === u) {
        rollAnim.t += dt; const i = Math.min(rollAnim.path.length - 1, Math.floor(rollAnim.t * 60)); [lx, lz] = rollAnim.path[i]; hole = rollAnim.hole;
        if (i >= rollAnim.path.length - 1) { if (rollAnim.inCup) { const w = toW(hole, lx, lz); sound.ding?.(); sound.tap(w.x, 0.05, w.z, 0.6); } rollAnim = null; }
      } else { const b = G.balls?.[u]; if (!b || G.done?.[u] || G.phase !== 'play') { m.visible = false; return; } [lx, lz] = b; }
      const w = toW(hole, lx, lz); m.visible = true; m.position.set(w.x, ballY(hole, lx, lz) - (rollAnim?.uid === u && rollAnim.inCup && rollAnim.t * 60 >= rollAnim.path.length - 2 ? 0.08 : 0), w.z);
      avatarOf(u)?.setGear('putter', BALL_COL[k]);
    });
    // 조준 점선·게이지
    const mt = myTurn() && !rollAnim;
    if (mt) {
      const b = G.balls[me.uid], a = laneAng(), p = chg ? power() : 0.35, len = 0.4 + p * 1.6;
      dots.forEach((d, k) => { const s = ((k + 1) / dots.length) * len, lx = b[0] + Math.cos(a) * s, lz = b[1] + Math.sin(a) * s, w = toW(G.hole, lx, lz); d.visible = true; d.position.set(w.x, TOP + HOLES[G.hole].hf(lx, lz) + 0.006, w.z); });
      if (chg) { ui.gauge.hidden = false; ui.fill.style.width = Math.round(power() * 100) + '%'; }
    } else { for (const d of dots) d.visible = false; if (!chg) ui.gauge.hidden = true; }
  }

  return {
    key: 'golf', onMessage,
    update(dt) {
      frame(dt);
      if (!G || G.phase === 'gone') return onStart() ? 'Click  Mini golf' : null;
      if (G.phase === 'wait') return onStart() ? (isHost() ? `Click  Start (${G.players.length}/${MAXP})` : G.players.includes(me.uid) ? 'Waiting for host…' : 'Click  Join') : null;
      if (inGame() && G.phase === 'play' && !myTurn()) return G.turn ? `${esc(G.names[G.turn])}'s turn` : null;
      return null;
    },
    leave() { if (G) send({ a: 'leave' }); end(); },
    get playing() { return myTurn(); },
    get state() { return G; },
    startClick,
    pose() { return 'putt'; },
    hand() { return 1; },
    swing() { return swingN; },
    speed() { return 0; },
    hint() { return 'Mouse  Aim    Hold click  Power · release  Putt'; },
    area: null, cam: null,
    bounds() { const b = G.balls[me.uid], c = cell(G.hole), a = laneAng(), w = toW(G.hole, b[0], b[1]), dx = Math.cos(a) * c.f, dz = Math.sin(a); const x = w.x - dx * 0.25 - dz * 0.4, z = w.z - dz * 0.25 + dx * 0.4; return { x0: x, x1: x, z0: z, z1: z }; },
    face() { return null; },
    labels: () => ({ hit: 'Putt', sit: '', ready: true }),
    press() { if (myTurn() && !rollAnim) chg = { t: now() }; },
    release() { if (!chg) return; const p = power(); chg = null; ui.gauge.hidden = true; putt(laneAng(), 0.35 + p * 5.6); },
    putt,
    cancel() { chg = null; ui.gauge.hidden = true; },
    cross() { return false; }, jump() { return true; }, sit() { return true; }, sitUp() { return false; },
    scoreHtml() {
      if (!G || G.phase === 'gone' || G.phase === 'wait' || !(inGame() || near(4))) return null;
      const tot = (u) => (G.strokes[u] || []).reduce((s, v) => s + (v || 0), 0);
      const rows = G.players.map((u, k) => `<span class="bb-team gf-p${G.turn === u ? ' on' : ''}" style="--c:${BALL_COL[k] === '#ffffff' ? '#bbbbbb' : BALL_COL[k]}">${esc(G.names[u])}</span><b>${tot(u) + (G.phase === 'play' && !G.done[u] ? G.cnt[u] || 0 : 0)}</b>`).join('<span class="bb-sep">·</span>');
      return `${rows}<small>${G.phase === 'over' ? 'Final' : `Hole ${G.hole + 1}/9 · ${HOLES[G.hole].name} · par ${HOLES[G.hole].par}`}</small>`;
    },
    near,
  };
}
