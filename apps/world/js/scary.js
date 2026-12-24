// 귀신의 집(SCARYSCARY HOUSE, 놀이공원 북동): 앞면(남쪽) 아치로 들어가 방 6개를 걸어서 지나 동쪽 출구로 나온다.
// 안은 빛을 받지 않는 어두운 재질(MeshBasic)만 쓰고 새 PointLight 를 두지 않는다(빛 개수가 바뀌면 전부 다시 컴파일).
// 깜짝 장치는 들어간 그 사람 화면에서만: 구역에 들어가면 튀어나오고(소리는 sound.scare), 20초 뒤 다시 켜진다.
// 로컬 좌표: x ±18, z ±14, +z 가 앞(남). 방 = 3열(x -18..-6, -6..6, 6..18) × 2줄(z 0..14 남, -14..0 북).
// 길: 입구(가운데 남, 인형 복도) → 서 응접실 → 북 부엌 → 가운데 거울 방 → 동 묘지 → 남 병원 → 동쪽 출구.
import * as THREE from 'three';
import { mk } from './gfx.js';
import { M, tex } from './bkit.js';
import { put, mats, rod, bulbs, fontTex, mergeGroup } from './rides.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
export const GH = { W: 18, D: 14, H: 4.2 };

export function* buildScary(add, scene, cx, cz) {
  const m = mats(), rects = [], colliders = [], glow = [];
  const W = GH.W, D = GH.D, H = GH.H;
  const L = (x, z) => ({ x: cx + x, z: cz + z });

  // ── 바깥: 짙은 판자 상자 + 지붕 + 앞면(옛 1.6배 간판 앞면) ──
  {
    const boards = tex(256, 256, (x, w, h) => { x.fillStyle = '#26221f'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 32) { x.fillStyle = `rgba(0,0,0,${0.3 + (i % 64 ? 0.1 : 0)})`; x.fillRect(i, 0, 3, h); } for (let k = 0; k < 40; k++) { x.fillStyle = 'rgba(90,80,70,.15)'; x.fillRect(Math.random() * w, Math.random() * h, 2, 30 + Math.random() * 60); } }, [8, 2]);
    const ext = M('#fff', { map: boards, rough: 0.9 }), EH = 7.5, g = new THREE.Group(); g.position.set(cx, 0, cz); add(g);
    g.add(put(mk(new THREE.BoxGeometry(W * 2 + 0.8, EH, 0.4), ext), { position: V(0, EH / 2, -D - 0.2) })); yield;
    for (const s of [-1, 1]) {
      // 옆벽(동쪽은 출구 자리 비움)
      if (s < 0) g.add(put(mk(new THREE.BoxGeometry(0.4, EH, D * 2 + 0.8), ext), { position: V(-W - 0.2, EH / 2, 0) }));
      else { g.add(put(mk(new THREE.BoxGeometry(0.4, EH, D + 6.2), ext), { position: V(W + 0.2, EH / 2, (-D - 0.4 + 5.8) / 2) })); g.add(put(mk(new THREE.BoxGeometry(0.4, EH, D - 7.8), ext), { position: V(W + 0.2, EH / 2, (8.2 + D + 0.4) / 2) })); g.add(put(mk(new THREE.BoxGeometry(0.4, EH - 3, 2.4), ext), { position: V(W + 0.2, 3 + (EH - 3) / 2, 7) })); }
      yield;
    } yield;
    for (const s of [-1, 1]) { g.add(put(mk(new THREE.BoxGeometry(W - 2.4, EH, 0.4), ext), { position: V(s * (2.4 + (W - 2.4) / 2), EH / 2, D + 0.2) })); yield; } yield;
    g.add(put(mk(new THREE.BoxGeometry(4.8, EH - 6.3, 0.4), ext), { position: V(0, 6.3 + (EH - 6.3) / 2, D + 0.2) }));
    g.add(put(mk(new THREE.BoxGeometry(W * 2 + 1.6, 0.5, D * 2 + 1.6), M('#17151a', { rough: 0.9 })), { position: V(0, EH + 0.25, 0) }));
    // 지붕 위 뾰족 탑 둘 + 깨진 창
    for (const sx of [-12, 12]) { g.add(put(mk(new THREE.BoxGeometry(4, 4, 4), ext), { position: V(sx, EH + 2.5, -6) })); g.add(put(mk(new THREE.ConeGeometry(3.4, 5, 4), M('#2b1f2e', { rough: 0.8 })), { position: V(sx, EH + 7, -6), rotation: new THREE.Euler(0, Math.PI / 4, 0) })); g.add(put(mk(new THREE.BoxGeometry(1.2, 1.6, 0.1), M('#ffb347', { emissive: '#ff8a1a', ei: 1.4 })), { position: V(sx, EH + 2.6, -3.95) })); yield; } yield;
    // 출구 위 EXIT
    const ex = fontTex(256, 96, (x, w, h) => { x.fillStyle = '#0a2a12'; x.fillRect(0, 0, w, h); x.fillStyle = '#5dff7a'; x.font = '800 64px Outfit, Montserrat, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('EXIT', w / 2, h / 2 + 3); });
    g.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.68), new THREE.MeshBasicMaterial({ map: ex, toneMapped: false })), { position: V(W + 0.42, 3.5, 7), rotation: new THREE.Euler(0, Math.PI / 2, 0) }));
    // 바깥 벽 걷기(입구·출구 틈만)
    const t = 0.35;
    rects.push({ x0: cx - W - t, x1: cx + W + t, z0: cz - D - t, z1: cz - D + t }); yield;
    rects.push({ x0: cx - W - t, x1: cx - W + t, z0: cz - D, z1: cz + D });
    rects.push({ x0: cx + W - t, x1: cx + W + t, z0: cz - D, z1: cz + 5.8 }, { x0: cx + W - t, x1: cx + W + t, z0: cz + 8.2, z1: cz + D });
    rects.push({ x0: cx - W, x1: cx - 2.4, z0: cz + D - t, z1: cz + D + t }, { x0: cx + 2.4, x1: cx + W, z0: cz + D - t, z1: cz + D + t });
  } yield;
  facade(add, scene, cx, cz + D + 0.45, glow);

  // ── 안: 어두운 무광(빛 안 받음) 재질 ──
  const inner = new THREE.Group(); inner.name = 'live-scary-in'; scene.add(inner);
  const dimList = [];
  const B = (color, map, o = {}) => { const mt = new THREE.MeshBasicMaterial({ color, map: map || null, side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity ?? 1, depthWrite: !o.transparent }); mt.userData.base = new THREE.Color(color); dimList.push(mt); return mt; };
  const shade = (base, draw) => tex(256, 256, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); draw?.(x, w, h); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.5, 'rgba(0,0,0,.1)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }, [3, 1]);
  const paper = B('#ffffff', shade('#3a2030', (x, w, h) => { for (let i = 0; i < w; i += 32) { x.fillStyle = 'rgba(255,200,220,.08)'; x.fillRect(i, 0, 10, h); } for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(120,0,0,.5)'; x.beginPath(); x.ellipse(Math.random() * w, h * (0.4 + Math.random() * 0.3), 8 + Math.random() * 16, 4, 0, 0, TAU); x.fill(); x.fillRect(Math.random() * w, h * 0.5, 3, 40 + Math.random() * 60); } })); yield;
  const tile = B('#ffffff', shade('#4a5248', (x, w, h) => { x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 3; for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); } for (let k = 0; k < 10; k++) { x.fillStyle = 'rgba(110,0,0,.55)'; x.fillRect(Math.random() * w, Math.random() * h, 4, 30 + Math.random() * 80); } }));
  const stone = B('#ffffff', shade('#30343a', (x, w, h) => { for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) { x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 3; x.strokeRect(c * 56 + (r % 2) * 28, r * 32, 56, 32); } })); yield;
  const hosp = B('#ffffff', shade('#5a6460', (x, w, h) => { x.fillStyle = 'rgba(30,40,35,.6)'; x.fillRect(0, h * 0.62, w, h * 0.38); for (let k = 0; k < 4; k++) { x.fillStyle = 'rgba(120,0,0,.6)'; x.save(); x.translate(Math.random() * w, h * 0.45); for (let f = 0; f < 4; f++) x.fillRect(f * 9, 0, 5, 50 + Math.random() * 30); x.restore(); } }));
  const wood = B('#2a1d14'), floorM = B('#ffffff', tex(256, 256, (x, w, h) => { x.fillStyle = '#1c1714'; x.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 24) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, i, w, 2); } }, [12, 10])), ceilM = B('#0b0a0c'); yield;
  const dirt = B('#ffffff', tex(256, 256, (x, w, h) => { x.fillStyle = '#231d17'; x.fillRect(0, 0, w, h); for (let k = 0; k < 600; k++) { x.fillStyle = `rgba(${60 + Math.random() * 40},${50 + Math.random() * 30},30,.5)`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); } }, [3, 3]));
  // 바닥·천장
  inner.add(put(mk(new THREE.PlaneGeometry(W * 2, D * 2), floorM), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0), position: V(cx, 0.03, cz) }));
  inner.add(put(mk(new THREE.PlaneGeometry(12, 14), dirt), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0), position: V(cx + 12, 0.04, cz - 7) })); yield;
  inner.add(put(mk(new THREE.PlaneGeometry(W * 2, D * 2), ceilM), { rotation: new THREE.Euler(Math.PI / 2, 0, 0), position: V(cx, H, cz) }));
  // 벽: 선분 + 틈(문). 양면, 방마다 재질
  const wall = (x0, z0, x1, z1, mat, gaps = []) => {
    const horiz = z0 === z1, a = horiz ? Math.min(x0, x1) : Math.min(z0, z1), b = horiz ? Math.max(x0, x1) : Math.max(z0, z1);
    const segs = []; let s = a; for (const [g0, g1] of gaps.sort((p, q) => p[0] - q[0])) { if (g0 > s) segs.push([s, g0]); s = Math.max(s, g1); } if (s < b) segs.push([s, b]);
    for (const [p, q] of segs) {
      const len = q - p, mid = (p + q) / 2;
      const mesh = mk(new THREE.BoxGeometry(horiz ? len : 0.3, H, horiz ? 0.3 : len), mat); mesh.position.set(cx + (horiz ? mid : x0), H / 2, cz + (horiz ? z0 : mid)); inner.add(mesh);
      rects.push(horiz ? { x0: cx + p, x1: cx + q, z0: cz + z0 - 0.25, z1: cz + z0 + 0.25 } : { x0: cx + x0 - 0.25, x1: cx + x0 + 0.25, z0: cz + p, z1: cz + q });
    }
    for (const [g0, g1] of gaps) { const mid = (g0 + g1) / 2, len = g1 - g0; const top = mk(new THREE.BoxGeometry(horiz ? len : 0.3, 1.2, horiz ? 0.3 : len), wood); top.position.set(cx + (horiz ? mid : x0), H - 0.6, cz + (horiz ? z0 : mid)); inner.add(top); }
  };
  // 바깥 벽 안쪽 면(방마다 재질)
  wall(-W, D - 0.05, -6, D - 0.05, paper); yield; wall(-6, D - 0.05, 6, D - 0.05, paper, [[-2.4, 2.4]]); wall(6, D - 0.05, W, D - 0.05, hosp);
  wall(-W, -D + 0.05, -6, -D + 0.05, tile); wall(-6, -D + 0.05, 6, -D + 0.05, stone); wall(6, -D + 0.05, W, -D + 0.05, stone);
  wall(-W + 0.05, 0, -W + 0.05, D, paper); wall(-W + 0.05, -D, -W + 0.05, 0, tile);
  wall(W - 0.05, -D, W - 0.05, 0, stone); wall(W - 0.05, 0, W - 0.05, D, hosp, [[5.8, 8.2]]);
  // 방 사이 벽
  wall(-6, 0, -6, D, paper, [[6, 8]]);          // 입구 ↔ 응접실
  wall(-6, -D, -6, 0, tile, [[-8, -6]]);        // 부엌 ↔ 거울 방
  wall(6, 0, 6, D, hosp);                       // 입구 | 병원(막힘)
  wall(6, -D, 6, 0, stone, [[-8, -6]]); yield;         // 거울 방 ↔ 묘지
  wall(-W, 0, -6, 0, tile, [[-13, -11]]);       // 응접실 ↔ 부엌
  wall(-6, 0, 6, 0, stone);                     // 입구 | 거울 방(막힘)
  wall(6, 0, W, 0, hosp, [[11, 13]]);           // 묘지 ↔ 병원
  // 입구 복도 지그재그
  wall(-6, 10, 3.5, 10, paper); wall(-2.5, 4, 6, 4, paper);

  const anims = [], triggers = [];
  const ghostGeo = (() => { const gp = []; for (let i = 0; i <= 16; i++) { const t = i / 16, y = 1.1 - t * 2.4, r = t < 0.45 ? Math.sin((t / 0.45) * Math.PI / 2) * 1.0 : 1.0 + (t - 0.45) * 0.25; gp.push(new THREE.Vector2(Math.max(0.01, r), y)); } const gb = new THREE.LatheGeometry(gp, 20), gpos = gb.attributes.position; for (let i = 0; i < gpos.count; i++) { const y = gpos.getY(i); if (y < -1.1) { const a = Math.atan2(gpos.getZ(i), gpos.getX(i)); gpos.setY(i, y + Math.sin(a * 6) * 0.18); } } return gb; })(); yield;
  const ghostM = new THREE.MeshBasicMaterial({ color: '#e8f0ff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), eyeB = B('#000000');
  const ghost = (s = 0.6) => { const g = new THREE.Group(); g.add(new THREE.Mesh(ghostGeo, ghostM)); for (const e of [-0.32, 0.32]) g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), eyeB), { position: V(e, 0.55, 0.88), scale: V(0.8, 1.2, 0.5) })); g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), eyeB), { position: V(0, 0.05, 0.95), scale: V(1, 1.5, 0.5) })); g.scale.setScalar(s); return g; };
  const bone = B('#d9d2bd'), red = B('#7a0000'), white = B('#c9ccc4'), black = B('#050505'), steel = B('#5a6066'), candle = B('#fff1c4'); yield;
  const flame = new THREE.MeshBasicMaterial({ color: '#ffb347', toneMapped: false }); dimList.push(flame); flame.userData.base = new THREE.Color('#ffb347');
  const skeleton = () => { const g = new THREE.Group(); g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bone), { position: V(0, 1.55, 0), scale: V(0.9, 1.05, 1) })); for (const e of [-0.07, 0.07]) g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), black), { position: V(e, 1.58, 0.17) })); g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.06), black), { position: V(0, 1.43, 0.16) })); rod(g, V(0, 1.35, 0), V(0, 0.75, 0), 0.04, bone, 6); for (let k = 0; k < 4; k++) g.add(put(new THREE.Mesh(new THREE.TorusGeometry(0.15 - k * 0.01, 0.018, 4, 12, Math.PI), bone), { position: V(0, 1.25 - k * 0.11, 0), rotation: new THREE.Euler(0, Math.PI / 2, Math.PI / 2) })); for (const s of [-1, 1]) { rod(g, V(s * 0.18, 1.3, 0), V(s * 0.32, 0.95, 0.15), 0.025, bone, 5); rod(g, V(s * 0.32, 0.95, 0.15), V(s * 0.3, 0.75, 0.45), 0.022, bone, 5); rod(g, V(s * 0.1, 0.75, 0), V(s * 0.12, 0.35, 0.3), 0.03, bone, 5); } return g; };
  const lamps = []; yield; // 깜빡이는 등(가산 빛 점) — 방마다 하나
  const lampPts = [V(-1, 3.6, 7), V(-12, 3.5, 7), V(-12, 3.5, -7), V(0, 3.6, -7), V(12, 3.6, -7), V(12, 3.7, 7)];
  const lampP = bulbs(lampPts.map((p) => p.clone().add(V(cx, 0, cz))), 2.2, '#ffcc88'); lampP.name = 'live-scary-lamps'; scene.add(lampP); lamps.push(lampP);
  // 입구 복도: 매달린 인형들(흔들림) + 떨어지는 인형
  const dolls = [];
  const doll = (x, z, y = 2.3) => { const g = new THREE.Group(); g.position.set(cx + x, y, cz + z); inner.add(g); rod(g, V(0, H - y, 0), V(0, 0.35, 0), 0.01, B('#888'), 3); const dress = B(['#5a1a2a', '#2a3a5a', '#4a4a2a'][dolls.length % 3]); g.add(put(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 8), dress), { position: V(0, -0.05, 0) })); g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), white), { position: V(0, 0.3, 0) })); for (const e of [-0.05, 0.05]) g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), black), { position: V(e, 0.32, 0.12) })); g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.2), B('#1a1210')), { position: V(0, 0.4, -0.02) })); dolls.push(g); return g; };
  for (const [x, z] of [[-4, 12], [2, 11.6], [4.8, 8], [2, 7], [-1, 6.2], [-4, 7.4], [-4.5, 2]]) doll(x, z, 2.2 + Math.random() * 0.5); yield;
  const dropDoll = doll(-3, 7, 3.6); dropDoll.userData.y0 = 3.6;
  triggers.push({ x: -1, z: 7, r: 2.2, fire(now) { anims.push({ t0: now, d: 1600, f: (u) => { dropDoll.position.y = (u < 0.12 ? 3.6 - (u / 0.12) * 2.1 : 1.5 + Math.sin(u * 30) * 0.05 * (1 - u)); } }); return 'scream'; } });
  // 응접실: 벽난로(불꽃 깜빡임)·소파·안락의자·러그·초상화(눈이 따라옴)·촛대
  {
    const R0 = { x: -12, z: 7 };
    inner.add(put(mk(new THREE.BoxGeometry(0.8, 2.4, 3.2), stone), { position: V(cx - 17.6, 1.2, cz + 7) }));
    inner.add(put(mk(new THREE.BoxGeometry(0.4, 1.0, 1.8), black), { position: V(cx - 17.25, 0.6, cz + 7) }));
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 6), flame); fire.position.set(cx - 17.2, 0.45, cz + 7); inner.add(fire); anims.push({ loop: true, f: (u, now) => { fire.scale.set(1, 0.7 + Math.sin(now / 90) * 0.2 + Math.sin(now / 37) * 0.1, 1); } });
    rects.push({ x0: cx - 18, x1: cx - 17.1, z0: cz + 5.3, z1: cz + 8.7 }); yield;
    inner.add(put(mk(new THREE.PlaneGeometry(6, 4), B('#3d0f14')), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0), position: V(cx - 12, 0.05, cz + 8) }));
    const sofa = new THREE.Group(); sofa.position.set(cx - 12, 0, cz + 12.6); inner.add(sofa); const vel = B('#4a1020');
    sofa.add(put(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 1.0), vel), { position: V(0, 0.4, 0) })); sofa.add(put(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, 0.25), vel), { position: V(0, 0.9, 0.45) })); for (const s of [-1.6, 1.6]) { sofa.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.7, 1.0), vel), { position: V(s, 0.6, 0) })); yield; } yield;
    rects.push({ x0: cx - 13.8, x1: cx - 10.2, z0: cz + 12, z1: cz + 13.4 });
    const chair = new THREE.Group(); chair.position.set(cx - 16, 0, cz + 2.4); chair.rotation.y = 0.7; inner.add(chair); chair.add(put(new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), vel), { position: V(0, 0.4, 0) })); chair.add(put(new THREE.Mesh(new THREE.BoxGeometry(1, 1.3, 0.2), vel), { position: V(0, 1.0, -0.45) })); colliders.push({ x: cx - 16, z: cz + 2.4, r: 0.75 });
    // 초상화: 금 액자 + 창백한 얼굴, 눈알이 사람을 따라감
    const pt = fontTex(256, 320, (x, w, h) => { x.fillStyle = '#1a1410'; x.fillRect(0, 0, w, h); const g = x.createRadialGradient(w / 2, h * 0.42, 10, w / 2, h * 0.42, 120); g.addColorStop(0, '#9a8a7a'); g.addColorStop(1, '#1a1410'); x.fillStyle = g; x.beginPath(); x.ellipse(w / 2, h * 0.42, 70, 92, 0, 0, TAU); x.fill(); x.fillStyle = '#120c08'; x.beginPath(); x.ellipse(w / 2, h * 0.24, 86, 50, 0, Math.PI, TAU); x.fill(); x.fillStyle = '#0a0806'; for (const e of [-30, 30]) { x.beginPath(); x.ellipse(w / 2 + e, h * 0.4, 18, 12, 0, 0, TAU); x.fill(); } x.fillStyle = '#3a0a0a'; x.fillRect(w / 2 - 22, h * 0.6, 44, 5); x.fillStyle = '#2a1f1a'; x.fillRect(0, h * 0.8, w, h * 0.2); }); yield;
    const por = new THREE.Group(); por.position.set(cx - 9, 2.2, cz + 13.8); por.rotation.y = Math.PI; inner.add(por);
    por.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.1, 0.12), B('#6b5420')), { position: V(0, 0, -0.04) }));
    por.add(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.75), B('#ffffff', pt)));
    const eyes = []; for (const e of [-0.164, 0.164]) { const eb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), B('#d8d0c0')); eb.position.set(e, 0.16, 0.02); por.add(eb); const pu = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), red); eb.add(pu); pu.position.z = 0.04; eyes.push(pu); yield; } yield;
    anims.push({ loop: true, f: (u, now, P) => { if (!P) return; const lx = P.x - (cx - 9), lz = P.z - (cz + 13.8), d = Math.hypot(lx, lz) || 1; for (const e of eyes) { e.position.x = -(lx / d) * 0.025; e.position.y = -0.01; } } });
    for (const [x, z] of [[-17, 12.5], [-7, 12.8]]) { inner.add(put(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), B('#6b5420')), { position: V(cx + x, 0.55, cz + z) })); inner.add(put(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 6), candle), { position: V(cx + x, 1.22, cz + z) })); inner.add(put(new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 5), flame), { position: V(cx + x, 1.39, cz + z) })); colliders.push({ x: cx + x, z: cz + z, r: 0.25 }); yield; } yield;
    triggers.push({ x: R0.x, z: 4.5, r: 2.4, fire(now) { anims.push({ t0: now, d: 1800, f: (u) => { out.dimK = u < 0.85 ? (Math.sin(u * 60) > 0.6 ? 0.6 : 0.05) : 1; } }); return 'laugh'; } });
  } yield;
  // 부엌: 조리대·피 묻은 칼·매달린 식칼·식탁·냉장고, 찬장 문 쾅 + 유령이 가로질러 휙
  {
    inner.add(put(mk(new THREE.BoxGeometry(1.0, 1.0, 10), wood), { position: V(cx - 17.4, 0.5, cz - 7) })); rects.push({ x0: cx - 18, x1: cx - 16.8, z0: cz - 12, z1: cz - 2 });
    inner.add(put(mk(new THREE.BoxGeometry(1.05, 0.06, 10), B('#3a3d3a')), { position: V(cx - 17.4, 1.03, cz - 7) }));
    for (let k = 0; k < 6; k++) { const kn = new THREE.Group(); kn.position.set(cx - 17.2 + (k % 2) * 0.2, 1.07, cz - 11 + k * 1.4); kn.rotation.y = 0.4 * (k % 3) - 0.4; inner.add(kn); kn.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.32), steel), { position: V(0, 0, 0.16) })); kn.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.14), black), { position: V(0, 0, -0.07) })); kn.add(put(new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), red), { rotation: new THREE.Euler(-Math.PI / 2, 0, 0), position: V(0.1, -0.005, 0.15) })); yield; } yield;
    for (let k = 0; k < 5; k++) { const c = new THREE.Group(); c.position.set(cx - 17.7, 2.6, cz - 10 + k * 1.2); inner.add(c); c.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.35, 0.25), steel), {})); c.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.25), black), { position: V(0, 0.2, 0) })); yield; } yield;
    const cab = new THREE.Group(); cab.position.set(cx - 17.6, 2.6, cz - 3.2); inner.add(cab); const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 1.2), wood); door.position.set(0.05, 0, 0.6); const hinge = new THREE.Group(); hinge.position.set(0.25, 0, -0.6); hinge.add(door); cab.add(hinge);
    inner.add(put(mk(new THREE.BoxGeometry(2.2, 0.08, 1.4), wood), { position: V(cx - 11, 0.78, cz - 8) })); for (const [dx, dz] of [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6]]) { inner.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), wood), { position: V(cx - 11 + dx, 0.39, cz - 8 + dz) })); yield; } yield; rects.push({ x0: cx - 12.2, x1: cx - 9.8, z0: cz - 8.8, z1: cz - 7.2 });
    for (let k = 0; k < 3; k++) { inner.add(put(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12), white), { position: V(cx - 11.7 + k * 0.7, 0.83, cz - 8) })); yield; } yield;
    inner.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.9), B('#8a8f86')), { position: V(cx - 8, 1.1, cz - 13.3) })); rects.push({ x0: cx - 8.7, x1: cx - 7.3, z0: cz - 14, z1: cz - 12.7 });
    const gk = ghost(0.55); gk.visible = false; inner.add(gk);
    triggers.push({ x: -12, z: -4.5, r: 2.4, fire(now) { anims.push({ t0: now, d: 900, f: (u) => { hinge.rotation.y = u < 0.2 ? -(u / 0.2) * 1.9 : -1.9 + Math.sin(u * 20) * 0.1 * (1 - u); } }); anims.push({ t0: now + 300, d: 900, f: (u) => { gk.visible = u < 1; gk.position.set(cx - 17 + u * 11, 1.7, cz - 10.5); gk.rotation.y = Math.PI / 2; } }); return 'slam'; } }); yield;
  } yield;
  // 거울 방: 남·북 벽 거울 + 거울 기둥 넷, 동쪽 문 앞에 창백한 아이가 잠깐 나타남
  {
    const mir = B('#ffffff', tex(128, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#5b6470'); g.addColorStop(0.45, '#9aa6b4'); g.addColorStop(0.55, '#7a8694'); g.addColorStop(1, '#3d444c'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 2; x.beginPath(); x.moveTo(20, h); x.lineTo(w, 30); x.stroke(); }));
    for (let k = 0; k < 5; k++) { inner.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 3), mir), { position: V(cx - 4.5 + k * 2.25, 1.8, cz - D + 0.25) })); inner.add(put(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 3), mir), { position: V(cx - 4.5 + k * 2.25, 1.8, cz - 0.25), rotation: new THREE.Euler(0, Math.PI, 0) })); yield; } yield;
    for (const [x, z] of [[-2.5, -4], [2.5, -4], [-2.5, -10], [2.5, -10]]) { inner.add(put(mk(new THREE.BoxGeometry(1.2, H, 1.2), mir), { position: V(cx + x, H / 2, cz + z) })); rects.push({ x0: cx + x - 0.7, x1: cx + x + 0.7, z0: cz + z - 0.7, z1: cz + z + 0.7 }); yield; } yield;
    const girl = new THREE.Group(); girl.visible = false; inner.add(girl); girl.position.set(cx + 5, 0, cz - 7); girl.rotation.y = -Math.PI / 2;
    girl.add(put(new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.2, 10), B('#d8dce0')), { position: V(0, 0.6, 0) })); girl.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), B('#c9d0cf')), { position: V(0, 1.35, 0) }));
    girl.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.3), black), { position: V(0, 1.1, -0.05) })); girl.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.5, 0.1), black), { position: V(0, 1.18, 0.15) })); yield;
    triggers.push({ x: 0, z: -7, r: 1.8, fire(now) { anims.push({ t0: now, d: 1300, f: (u) => { girl.visible = u < 0.95 && (u < 0.6 || Math.sin(u * 80) > 0); out.dimK = u < 0.95 ? 0.45 : 1; } }); return 'sting'; } });
  } yield;
  // 묘지: 흙 바닥·비석·마른 나무·안개 판·관(뚜껑이 밀리고 해골이 일어남)
  {
    const tomb = B('#ffffff', tex(64, 64, (x, w, h) => { x.fillStyle = '#4a4e52'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(16, 18, 32, 4); x.fillRect(16, 28, 24, 3); }));
    for (const [x, z, r] of [[8, -12, 0.1], [11, -12.5, -0.15], [14.5, -11.8, 0.05], [16.5, -9, 1.5], [16.6, -4.5, 1.7], [8.5, -2, 0.2]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.2, 0.2), tomb); t.position.set(cx + x, 0.55, cz + z); t.rotation.set(0, r, (Math.random() - 0.5) * 0.2); inner.add(t); inner.add(put(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 12, 1, false, 0, Math.PI), tomb), { position: V(cx + x, 1.15, cz + z), rotation: new THREE.Euler(Math.PI / 2, r, 0) })); colliders.push({ x: cx + x, z: cz + z, r: 0.55 }); yield; } yield;
    const tree = new THREE.Group(); tree.position.set(cx + 16, 0, cz - 13); inner.add(tree); const bark = B('#1a1410'); rod(tree, V(0, 0, 0), V(0.2, 2.6, 0.1), 0.18, bark, 6); for (const [a, b] of [[V(0.2, 2.0, 0.1), V(-1.0, 3.4, 0.6)], [V(0.2, 2.4, 0.1), V(1.2, 3.6, 0.8)], [V(0.1, 1.6, 0), V(-0.9, 2.2, 1.2)]]) rod(tree, a, b, 0.06, bark, 5); yield; colliders.push({ x: cx + 16, z: cz - 13, r: 0.4 });
    const fogM = new THREE.MeshBasicMaterial({ map: tex(256, 256, (x, w, h) => { x.clearRect(0, 0, w, h); for (let k = 0; k < 30; k++) { const g = x.createRadialGradient(Math.random() * w, Math.random() * h, 2, 0, 0, 0); void g; const px = Math.random() * w, py = Math.random() * h, rr = 30 + Math.random() * 50, gg = x.createRadialGradient(px, py, 1, px, py, rr); gg.addColorStop(0, 'rgba(180,200,220,.35)'); gg.addColorStop(1, 'rgba(180,200,220,0)'); x.fillStyle = gg; x.fillRect(0, 0, w, h); } }), transparent: true, depthWrite: false, opacity: 0.8 }); yield;
    const fog = new THREE.Mesh(new THREE.PlaneGeometry(12, 14), fogM); fog.rotation.x = -Math.PI / 2; fog.position.set(cx + 12, 0.35, cz - 7); inner.add(fog); anims.push({ loop: true, f: (u, now) => { fogM.map.offset.set(Math.sin(now / 7000) * 0.1, now / 40000); } });
    // 관
    const cf = new THREE.Group(); cf.position.set(cx + 12, 0, cz - 8.5); inner.add(cf); const cw = B('#2b1a10');
    cf.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 2.2), cw), { position: V(0, 0.28, 0) })); cf.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 2.0), black), { position: V(0, 0.54, 0) })); yield;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.1, 2.26), cw); lid.position.set(0, 0.6, 0); cf.add(lid); lid.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.8), B('#8a6a2a')), { position: V(0, 0.06, -0.3) })); lid.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.1), B('#8a6a2a')), { position: V(0, 0.06, -0.5) }));
    rects.push({ x0: cx + 11.4, x1: cx + 12.6, z0: cz - 9.7, z1: cz - 7.3 });
    const sk = skeleton(); sk.position.set(0, -0.9, 0.4); sk.rotation.x = -1.2; cf.add(sk); sk.visible = false; yield;
    triggers.push({ x: 12, z: -6.2, r: 1.9, fire(now) { anims.push({ t0: now, d: 2400, f: (u) => { lid.position.x = Math.min(1, u * 5) * 1.0; lid.rotation.z = -Math.min(1, u * 5) * 0.5; lid.position.y = 0.6 - Math.min(1, u * 5) * 0.4; sk.visible = u < 0.98; const k = Math.min(1, Math.max(0, (u - 0.1) * 4)); sk.position.y = -0.9 + k * 0.7; sk.rotation.x = -1.2 + k * 1.2; if (u >= 0.98) { lid.position.set(0, 0.6, 0); lid.rotation.z = 0; } } }); return 'scream'; } });
  } yield;
  // 병원: 침대 셋(흰 시트)·수액 걸이·휠체어·깜빡이는 형광등, 가운데 침대 시트 아래에서 일어남
  {
    const sheet = B('#bfc6c2'), frame = B('#5d6669');
    const beds = [[8.5, 3.5], [12, 3.5], [15.5, 3.5]];
    for (const [x, z] of beds) { const g = new THREE.Group(); g.position.set(cx + x, 0, cz + z); inner.add(g); g.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 2.0), frame), { position: V(0, 0.55, 0) })); for (const [dx, dz] of [[-0.45, -0.95], [0.45, -0.95], [-0.45, 0.95], [0.45, 0.95]]) g.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.05), frame), { position: V(dx, 0.27, dz) })); yield; g.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.06), frame), { position: V(0, 0.85, -1.0) })); g.add(put(new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 1.9), sheet), { position: V(0, 0.68, 0.05) })); rects.push({ x0: cx + x - 0.6, x1: cx + x + 0.6, z0: cz + z - 1.1, z1: cz + z + 1.1 }); rod(inner, V(cx + x + 0.8, 0, cz + z - 0.9), V(cx + x + 0.8, 1.9, cz + z - 0.9), 0.02, frame, 5); inner.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.06), B('#8a2020')), { position: V(cx + x + 0.8, 1.75, cz + z - 0.9) })); yield; } yield;
    const riser = new THREE.Group(); riser.position.set(cx + 12, 0.75, cz + 2.9); inner.add(riser); const lump = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), sheet); lump.scale.set(1, 0.25, 1.2); riser.add(lump);
    const sitter = new THREE.Group(); sitter.position.set(cx + 12, 0.7, cz + 2.9); inner.add(sitter); sitter.add(put(new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 10), sheet), { position: V(0, 0.6, 0) })); sitter.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), sheet), { position: V(0, 1.3, 0) })); yield; for (const e of [-0.09, 0.09]) { sitter.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), black), { position: V(e, 1.33, 0.25) })); yield; } yield; sitter.visible = false; sitter.scale.y = 0.1;
    const wc = new THREE.Group(); wc.position.set(cx + 16.5, 0, cz + 11); wc.rotation.y = -0.6; inner.add(wc); for (const s of [-0.32, 0.32]) { wc.add(put(new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 6, 18), frame), { position: V(s, 0.34, 0), rotation: new THREE.Euler(0, Math.PI / 2, 0) })); yield; } yield; wc.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.06, 0.5), B('#2a2f30')), { position: V(0, 0.5, 0) })); wc.add(put(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.05), B('#2a2f30')), { position: V(0, 0.78, -0.25) })); colliders.push({ x: cx + 16.5, z: cz + 11, r: 0.5 });
    const tube = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.25), new THREE.MeshBasicMaterial({ color: '#dff6ff', toneMapped: false })); tube.position.set(cx + 12, H - 0.08, cz + 7); inner.add(tube);
    anims.push({ loop: true, f: (u, now) => { tube.material.color.setScalar(Math.sin(now / 53) > 0.85 || Math.sin(now / 211) > 0.9 ? 0.1 : 0.9 * out.dimK); } }); yield;
    triggers.push({ x: 12, z: 6, r: 1.9, fire(now) { anims.push({ t0: now, d: 2600, f: (u) => { const k = u < 0.25 ? u / 0.25 : u < 0.8 ? 1 : 1 - (u - 0.8) / 0.2; sitter.visible = k > 0.02; sitter.scale.y = Math.max(0.1, k); lump.visible = !sitter.visible; out.dimK = u < 0.8 ? (Math.sin(u * 50) > 0 ? 0.7 : 0.15) : 1; } }); return 'sting'; } });
    triggers.push({ x: 16, z: 7, r: 2.2, fire() { return 'heart'; } });
  } yield;

  // ── 상태 ──
  const out = { rects, colliders, labels: [{ n: '귀신의 집', x: cx, z: cz }], dimK: 1, cx, cz };
  out.inside = (x, z) => Math.abs(x - cx) < W && Math.abs(z - cz) < D;
  out.camBox = (x, z) => {
    if (!out.inside(x, z)) return null;
    const lx = x - cx, lz = z - cz, c0 = lx < -6 ? -W : lx < 6 ? -6 : 6, r0 = lz < 0 ? -D : 0;
    return { x0: cx + c0 + 0.4, x1: cx + c0 + 12 - 0.4, z0: cz + r0 + 0.4, z1: cz + r0 + 14 - 0.4, ceil: H - 0.3 };
  };
  let wasIn = false;
  out.update = (dt, P, cam, snd, now) => {
    const near = Math.hypot(cam.x - cx, cam.z - cz) < 70;
    inner.visible = near; lampP.visible = near;
    for (const g of glow) g.material.opacity = 0.6;
    if (!near) { snd?.drone?.(0); return; }
    const isIn = P && out.inside(P.x, P.z); if (isIn !== wasIn) { wasIn = isIn; snd?.drone?.(isIn ? 1 : 0); }
    for (let i = anims.length - 1; i >= 0; i--) { const a = anims[i]; if (a.loop) { a.f(0, now, P); continue; } if (now < a.t0) continue; const u = Math.min(1, (now - a.t0) / a.d); a.f(u, now, P); if (u >= 1) anims.splice(i, 1); }
    if (isIn) for (const t of triggers) { if (now - (t.at || 0) < 20000) continue; if (Math.hypot(P.x - (cx + t.x), P.z - (cz + t.z)) < t.r) { t.at = now; const k = t.fire(now); if (k) snd?.scare?.(cx + t.x, 1.6, cz + t.z, k); } }
    // 흔들리는 인형·깜빡이는 등
    for (let i = 0; i < dolls.length; i++) { const d = dolls[i]; d.rotation.z = Math.sin(now / 900 + i * 1.7) * 0.12; d.rotation.y = Math.sin(now / 1300 + i) * 0.5; }
    const fl = (Math.sin(now / 71) > 0.93 ? 0.4 : 1) * out.dimK;
    lampP.material.opacity = 0.55 * fl;
    for (const mt of dimList) mt.color.copy(mt.userData.base).multiplyScalar(0.35 + 0.65 * out.dimK);
    if (out.dimK < 1 && !anims.some((a) => !a.loop)) out.dimK = 1;
  };
  return out;
}

// 앞면(옛 귀신의 집 간판, 1.6배): 그라데이션 판 + SCARYSCARY HOUSE + 아치(뚫림) + 유령·좀비 머리·해골 손. (fx, fz) 가 앞면 가운데, 남쪽을 봄
function facade(add, scene, fx, fz, glow) {
  const GS = 1.6, FW = 13, FH = FW * 680 / 1024;
  const g = new THREE.Group(); g.position.set(fx, 0, fz); g.scale.setScalar(GS); add(g);
  const face = fontTex(1024, 680, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000000'); gr.addColorStop(1, '#434343'); x.fillStyle = gr;
    x.beginPath(); x.moveTo(0, h); x.lineTo(0, 90); for (let i = 0; i <= 12; i++) x.lineTo((i / 12) * w, 70 + (i % 2 ? 40 : 0) + Math.sin(i * 1.7) * 14); x.lineTo(w, h); x.closePath(); x.fill();
    for (let i = 0; i < 140; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; x.fillRect(Math.random() * w, 90 + Math.random() * (h - 90), 30 + Math.random() * 90, 2); }
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 132px Outfit, Montserrat, sans-serif';
    x.fillText('SCARYSCARY', w / 2, 200); x.fillText('HOUSE', w / 2, 330);
    for (let i = 0; i < 16; i++) { const px = 150 + i * 46 + (i % 3) * 7; x.fillRect(px, 258 + (i % 2) * 6, 6, 18 + (i * 13) % 26); x.beginPath(); x.arc(px + 3, 278 + (i % 2) * 6 + (i * 13) % 26, 5, 0, TAU); x.fill(); }
    // 아치: 초록 테두리를 그리고 안은 뚫음(지나갈 수 있는 실제 입구)
    x.beginPath(); x.moveTo(w / 2 - 120, h); x.lineTo(w / 2 - 120, h - 190); x.arc(w / 2, h - 190, 120, Math.PI, 0); x.lineTo(w / 2 + 120, h); x.closePath();
    x.strokeStyle = '#6aa84f'; x.lineWidth = 14; x.stroke(); x.save(); x.globalCompositeOperation = 'destination-out'; x.fill(); x.restore();
  }, '800 100px Outfit');
  const facadeM = new THREE.MeshStandardMaterial({ map: face, transparent: true, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide });
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), facadeM); fp.position.set(0, FH / 2, 0.02); fp.castShadow = true; g.add(fp);
  // 뒤판: 아치 자리만 비운 상자 셋
  const AW = 240 / 1024 * FW, AH = 310 / 680 * FH, bm = M('#1a1a1a');
  for (const s of [-1, 1]) g.add(put(mk(new THREE.BoxGeometry((FW - AW) / 2, FH - 1, 0.3), bm), { position: V(s * (AW / 2 + (FW - AW) / 4), (FH - 1) / 2, -0.17) }));
  g.add(put(mk(new THREE.BoxGeometry(AW, FH - 1 - AH, 0.3), bm), { position: V(0, AH + (FH - 1 - AH) / 2, -0.17) }));
  // 유령(왼쪽 위)·좀비 머리(오른쪽 위)·해골 손
  const gM = M('#fbfbfb', { rough: 0.6 });
  const ghost = new THREE.Group(); ghost.position.set(-4.6, FH + 0.8, -0.3); ghost.name = 'live-ghost'; g.add(ghost);
  const gp = []; for (let i = 0; i <= 16; i++) { const t = i / 16, y = 1.1 - t * 2.4, r = t < 0.45 ? Math.sin((t / 0.45) * Math.PI / 2) * 1.0 : 1.0 + (t - 0.45) * 0.25; gp.push(new THREE.Vector2(Math.max(0.01, r), y)); }
  const gb = new THREE.LatheGeometry(gp, 24), gpos = gb.attributes.position; for (let i = 0; i < gpos.count; i++) { const y = gpos.getY(i); if (y < -1.1) { const a = Math.atan2(gpos.getZ(i), gpos.getX(i)); gpos.setY(i, y + Math.sin(a * 6) * 0.18); } } gb.computeVertexNormals();
  ghost.add(mk(gb, gM));
  for (const s of [-0.32, 0.32]) ghost.add(put(mk(new THREE.SphereGeometry(0.17, 10, 8), M('#111')), { position: V(s, 0.55, 0.88), scale: V(0.8, 1.2, 0.5) }));
  ghost.add(put(mk(new THREE.SphereGeometry(0.16, 10, 8), M('#111')), { position: V(0, 0.05, 0.95), scale: V(1, 1.3, 0.5) }));
  for (const s of [-1, 1]) ghost.add(put(mk(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), gM), { position: V(s * 1.05, -0.1, 0.1), rotation: new THREE.Euler(0, 0, s * 1.1) }));
  const zom = new THREE.Group(); zom.position.set(4.4, FH + 0.6, -0.3); g.add(zom);
  const zM = M('#7fb069', { rough: 0.7 }), brainM = M('#ff9ec4', { rough: 0.5 });
  zom.add(put(mk(new THREE.SphereGeometry(1.15, 20, 16), zM), { scale: V(1, 1.05, 0.95) }));
  for (let k = 0; k < 12; k++) { const a = k * 0.9, b = mk(new THREE.SphereGeometry(0.34, 10, 8), brainM); b.position.set(Math.cos(a) * 0.5 * (k % 3 ? 1 : 0.5), 0.95 + (k % 2) * 0.12, Math.sin(a) * 0.45 - 0.05); b.scale.set(1.3, 0.7, 0.8); zom.add(b); }
  for (const s of [-0.42, 0.42]) { zom.add(put(mk(new THREE.SphereGeometry(0.26, 12, 10), M('#fffbe6')), { position: V(s, 0.15, 0.95) })); zom.add(put(mk(new THREE.SphereGeometry(0.1, 8, 6), M('#b00')), { position: V(s * 1.05, 0.12, 1.18) })); }
  zom.add(put(mk(new THREE.BoxGeometry(0.9, 0.22, 0.2), M('#2a1010')), { position: V(0, -0.45, 1.0), rotation: new THREE.Euler(0, 0, 0.12) }));
  for (let k = 0; k < 4; k++) zom.add(put(mk(new THREE.BoxGeometry(0.12, 0.16, 0.08), M('#fffbe6')), { position: V(-0.3 + k * 0.2, -0.36, 1.08) }));
  const bone = M('#ece6d4', { rough: 0.6 });
  for (const s of [-1, 1]) {
    const hg = new THREE.Group(); hg.position.set(s * (FW / 2 + 0.15), 4.2, -0.6); hg.rotation.y = s > 0 ? 0 : Math.PI; g.add(hg); hg.scale.setScalar(1.7);
    for (let k = 0; k < 4; k++) rod(hg, V(0.12, -0.35 + k * 0.08, -0.1), V(0.12, -0.15 + k * 0.23, 0.25), 0.035, bone, 6);
    rod(hg, V(0.16, -0.45, -0.1), V(0.3, -1.6, -1.2), 0.07, bone, 8); rod(hg, V(0.08, -0.4, -0.05), V(0.18, -1.55, -1.25), 0.055, bone, 8);
    for (let k = 0; k < 4; k++) { const y = -0.15 + k * 0.23, a = V(0.12, y, 0.25), b = V(0.05, y + 0.03, 0.55), c = V(-0.22, y, 0.62), d = V(-0.42, y - 0.06, 0.55); rod(hg, a, b, 0.035, bone, 6); rod(hg, b, c, 0.03, bone, 6); rod(hg, c, d, 0.026, bone, 6); }
    rod(hg, V(0.15, -0.4, 0.05), V(0.3, -0.5, 0.45), 0.035, bone, 6); rod(hg, V(0.3, -0.5, 0.45), V(0.05, -0.55, 0.6), 0.03, bone, 6);
  }
  const gl = bulbs([V(-2.2, 3.6, 0.3), V(2.2, 3.6, 0.3), V(-5.5, 1.2, 0.6), V(5.5, 1.2, 0.6)].map((p) => p.multiplyScalar(GS).add(V(fx, 0, fz))), 3.4, '#8dff7a'); scene.add(gl); glow.push(gl);
  return ghost;
}
