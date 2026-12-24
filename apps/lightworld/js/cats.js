// 고양이 3마리(EP World cat.js 를 2D 로: 주황·젖소·흰색, 동그란 머리에 흰 팔자 수염).
// 평소 자리는 Date.now() 로 정해져(9초마다 집 근처 새 자리로 걸어감) 모두에게 같다.
// 클릭으로 쓰다듬기 → 3.6초 앉아서 쓰다듬는 사람을 올려다보고(냐옹·골골), 그 뒤 30초 그 사람을 따라다님. P2P 이벤트 {t:'cat', i, at}.
import { S, K, HK } from './park.js';

const LOOKS = [
  { body: '#f0a24a', dark: '#c9772c', belly: '#fbe3c4', stripes: true },
  { body: '#ffffff', dark: '#222222', belly: '#ffffff', patches: true },
  { body: '#fbfbf8', dark: '#d9d6cf', belly: '#ffffff' },
];
export function heart(g, x, y, s, col) { // 하트(가운데 위 x,y, 크기 s)
  g.beginPath(); g.moveTo(x, y + s * 0.9); g.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.8, y - s * 1.4, x, y - s * 0.5); g.bezierCurveTo(x + s * 0.8, y - s * 1.4, x + s * 1.6, y - s * 0.2, x, y + s * 0.9); g.fillStyle = col; g.fill();
}
const SEG = 9000, PET = 3600, FOLLOW = 30000;
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };

export function createCats(D, park, { sound }) {
  // 집: 분수 광장 옆 잔디·연못 옆·책상 광장 옆
  const homes = [[D.plaza.x + 22, D.plaza.z - 12], [D.pond.x + 6, D.pond.z + D.pond.rz + 8], [D.deskArea.x - 24, D.deskArea.z - 6]];
  const spots = homes.map(([hx, hz], i) => {
    const out = []; let n = 0;
    while (out.length < 24 && n++ < 600) { const a = hash(i * 7919 + n) * Math.PI * 2, d = 2 + hash(i * 104729 + n * 31) * 11, x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d; if (!park.blocked(x, z) && !park.blocked(x + 0.5, z) && !park.blocked(x - 0.5, z)) out.push([x, z]); }
    if (!out.length) out.push([hx, hz]);
    return out;
  });
  const spotAt = (i, seg) => spots[i][Math.floor(hash(i * 131 + seg * 7) * spots[i].length)];
  // 평소 자리(시각 ms): 구간 앞 45% 동안 이전 자리 → 새 자리로 걷고 나머지는 앉아 있음
  function sched(i, ms) {
    const seg = Math.floor(ms / SEG), t = (ms % SEG) / SEG, a = spotAt(i, seg - 1), b = spotAt(i, seg), k = Math.min(1, t / 0.45);
    const e = k * k * (3 - 2 * k);
    return { x: a[0] + (b[0] - a[0]) * e, z: a[1] + (b[1] - a[1]) * e, walk: k < 1 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.2, h: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  const cats = LOOKS.map((lk, i) => { const s = sched(i, Date.now()); return { i, lk, x: s.x, z: s.z, h: s.h, walk: 0, moving: false, pet: null, look: 0 }; });
  // 쓰다듬기 시작(by = uid, at = ms)
  function pet(i, by, at) { const c = cats[i]; if (!c) return; c.pet = { by, at }; sound.meow({ x: c.x, z: c.z }); setTimeout(() => sound.purr({ x: c.x, z: c.z }), 500); }
  function near(x, z, reach = 1.9) { let best = null, bd = reach; for (const c of cats) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; best = c; } } return best; }
  // posOf(uid) → {x,z}(m) 따라갈 사람 자리
  function update(dt, posOf) {
    const now = Date.now();
    for (const c of cats) {
      let tx, tz, walkWant = false, h = null;
      const p = c.pet, who = p && posOf(p.by);
      if (p && who && now - p.at < PET) { tx = c.x; tz = c.z; h = Math.atan2(who.z - c.z, who.x - c.x); c.look = 1; }
      else if (p && who && now - p.at < PET + FOLLOW) { // 따라다님: 사람 옆 1.2m
        const d = Math.hypot(who.x - c.x, who.z - c.z); c.look = 0;
        if (d > 1.4) { tx = who.x - (who.x - c.x) / d * 1.2; tz = who.z - (who.z - c.z) / d * 1.2; } else { tx = c.x; tz = c.z; h = Math.atan2(who.z - c.z, who.x - c.x); }
      } else { if (p) c.pet = null; c.look = 0; const s = sched(c.i, now); tx = s.x; tz = s.z; walkWant = s.walk; }
      const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz);
      if (d > 30) { c.x = tx; c.z = tz; }
      else if (d > 0.03) { // 물·울타리는 넘지 않음(따라가다 연못에 들어가지 않게)
        const sp = Math.min(d * 2.5, c.pet ? 4.5 : 2.2) * dt, b = park.step(c.x, c.z, dx / d * sp, dz / d * sp, 'cat');
        const moved = Math.hypot(b.x - c.x, b.z - c.z) > sp * 0.2;
        if (!moved && !c.pet && d > 1) { c.x = tx; c.z = tz; } // 평소 길이 막히면(드묾) 그냥 그 자리로
        c.x = moved ? b.x : c.x; c.z = moved ? b.z : c.z; c.h = Math.atan2(dz, dx); c.moving = moved;
      }
      else c.moving = walkWant;
      if (h != null) c.h = h;
      if (c.moving) c.walk += dt;
    }
  }
  // 그림: 3/4 시점, 보는 방향 h(cos h, sin h). 크기는 캐릭터와 어울리게(실제보다 큼)
  function drawCat(g, X, Y, c) {
    const L = c.lk, fx = Math.cos(c.h), fz = Math.sin(c.h), U = 24, side = Math.abs(fx), ph = c.moving ? Math.sin(c.walk * 12) : 0;
    const sitting = !c.moving;
    g.beginPath(); g.ellipse(X, Y, U * (0.55 + side * 0.25), U * 0.22, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.18)'; g.fill();
    const P = (f, up) => [X + fx * f * U, Y + fz * f * U * 0.5 - up * U]; // 몸 앞뒤 f, 높이 up
    const back = fz < 0; // 화면 위쪽(먼 쪽)을 보면 머리가 몸 뒤에
    const tail = () => { const t0 = P(-0.5, 0.35), w = Math.sin(performance.now() / 300 + c.i) * 0.25; g.beginPath(); g.moveTo(t0[0], t0[1]); g.quadraticCurveTo(t0[0] - fx * U * 0.5, t0[1] - U * (0.8 + w * 0.3), t0[0] - fx * U * (0.3 - w), t0[1] - U * 1.05);
      g.lineWidth = U * 0.16; g.lineCap = 'round'; g.strokeStyle = L.patches ? L.dark : L.body; g.stroke(); g.lineWidth = U * 0.1; g.strokeStyle = L.body; if (!L.patches) g.stroke(); };
    const legs = () => { if (sitting) return; for (const [f, s] of [[0.32, 1], [-0.32, -1]]) for (const sd of [-1, 1]) { const q = P(f + ph * s * sd * 0.1, 0); g.beginPath(); g.ellipse(q[0] + sd * fz * U * 0.12, q[1] - U * 0.12, U * 0.07, U * 0.15, 0, 0, Math.PI * 2); g.fillStyle = L.body; g.fill(); } };
    const bodyF = () => {
      const bw = U * (0.36 + side * 0.32), bh = U * (sitting ? 0.42 : 0.3), c0 = sitting ? P(-0.08, 0.42) : P(0, 0.42);
      const gr = g.createLinearGradient(0, c0[1] - bh, 0, c0[1] + bh); gr.addColorStop(0, L.body); gr.addColorStop(1, L.patches ? '#e9e9e9' : L.dark);
      g.beginPath(); g.ellipse(c0[0], c0[1], bw, bh, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
      if (L.stripes) { g.save(); g.clip(); g.strokeStyle = L.dark; g.lineWidth = U * 0.06; for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(c0[0] + k * U * 0.16, c0[1] - bh); g.lineTo(c0[0] + k * U * 0.16 + U * 0.05, c0[1] - bh * 0.2); g.stroke(); } g.restore(); }
      if (L.patches) { g.save(); g.clip(); g.fillStyle = L.dark; g.beginPath(); g.ellipse(c0[0] - bw * 0.4, c0[1] - bh * 0.3, bw * 0.35, bh * 0.45, 0.4, 0, 6.28); g.fill(); g.beginPath(); g.ellipse(c0[0] + bw * 0.5, c0[1] + bh * 0.1, bw * 0.25, bh * 0.3, 0, 0, 6.28); g.fill(); g.restore(); }
    };
    const head = () => {
      const up = c.look ? 0.95 : 0.78, q = P(sitting ? 0.12 : 0.42, up), r = U * 0.3;
      for (const sd of [-1, 1]) { const ex = q[0] + sd * r * 0.62 * (1 - side * 0.4), ey = q[1] - r * 0.75; g.beginPath(); g.moveTo(ex - r * 0.28, ey + r * 0.3); g.lineTo(ex + sd * r * 0.1, ey - r * 0.45); g.lineTo(ex + r * 0.28, ey + r * 0.25); g.closePath(); g.fillStyle = sd < 0 && L.patches ? L.dark : L.body; g.fill();
        g.beginPath(); g.moveTo(ex - r * 0.12, ey + r * 0.2); g.lineTo(ex + sd * r * 0.06, ey - r * 0.2); g.lineTo(ex + r * 0.12, ey + r * 0.18); g.closePath(); g.fillStyle = '#f4b8c0'; g.fill(); }
      const gr = g.createRadialGradient(q[0] - r * 0.35, q[1] - r * 0.4, r * 0.1, q[0], q[1], r); gr.addColorStop(0, '#fff'); gr.addColorStop(0.3, L.body); gr.addColorStop(1, L.patches ? '#ddd' : L.dark);
      g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
      if (L.patches) { g.save(); g.clip(); g.fillStyle = L.dark; g.beginPath(); g.ellipse(q[0] - r * 0.5, q[1] - r * 0.5, r * 0.6, r * 0.5, 0.3, 0, 6.28); g.fill(); g.restore(); }
      if (back) return;
      // 얼굴: 동그란 검은 눈 + 흰 팔자 수염(EP World addFace)
      const cx = q[0] + fx * r * 0.55, cy = q[1] + r * 0.12;
      for (const sd of [-1, 1]) {
        const ex = cx + sd * r * 0.36 * (1 - side * 0.6), ey = cy - r * 0.2 - (c.look ? r * 0.1 : 0);
        if (side > 0.85 && Math.sign(fx) !== sd) continue;
        g.beginPath(); g.arc(ex, ey, r * 0.15, 0, 6.28); g.fillStyle = '#111'; g.fill();
        g.beginPath(); g.arc(ex - r * 0.05, ey - r * 0.06, r * 0.05, 0, 6.28); g.fillStyle = 'rgba(255,255,255,.7)'; g.fill();
      }
      g.strokeStyle = L.patches || L.body === '#fbfbf8' ? '#b9b9b9' : '#ffffff'; g.lineWidth = Math.max(1, r * 0.06); g.lineCap = 'round';
      for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(cx + sd * r * 0.06, cy + r * 0.12); g.quadraticCurveTo(cx + sd * r * 0.45, cy - r * 0.05, cx + sd * r * 0.85, cy + r * 0.2); g.stroke(); }
      g.beginPath(); g.arc(cx, cy + r * 0.05, r * 0.06, 0, 6.28); g.fillStyle = '#e88a9a'; g.fill();
    };
    if (back) { legs(); head(); bodyF(); tail(); } else { tail(); legs(); bodyF(); head(); }
    if (c.pet && Date.now() - c.pet.at < PET) { const k = (Date.now() - c.pet.at) / PET; g.globalAlpha = 1 - k; heart(g, X + Math.sin(k * 9) * 4, Y - U * 1.4 - k * 20, 5, '#ff7aa2'); g.globalAlpha = 1; }
  }
  function items(ox, oy, vw, vh) {
    const out = [];
    for (const c of cats) { const p = park.toPx(c.x, c.z); if (p.x < ox - 60 || p.x > ox + vw + 60 || p.z * K < oy - 60 || p.z * K > oy + vh + 60) continue; out.push({ zp: p.z, draw: (g) => drawCat(g, p.x - ox, p.z * K - oy, c) }); }
    return out;
  }
  return { cats, pet, near, update, items };
}
