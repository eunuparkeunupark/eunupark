// 나무 흔들기·과일(EP World fruit.js 를 2D 로).
// 클릭(가까운 나무) = Hit: 나무가 흔들리고 잎이 떨어짐, 세 번째부터 35% 로 과일(나무당 3개, 1분 뒤 다시 열림).
// 과일 클릭 = 줍기, 들고 클릭 = 그쪽으로 던지기(꾹 누를수록 멀리), 들고 Shift = 한 입(세 입이면 다 먹음, 솔방울은 못 먹음).
// 땅의 과일: 던진 것 10초·나무에서 떨어진 것 2분 동안 아무도 안 주우면 사라짐. P2P 이벤트 {t:'tree'}·{t:'fr'} 로 모두에게.
import { S, K, HK } from './park.js';

export const FRUIT_OF = { oak: 'apple', round: 'apple', elm: 'pear', birch: 'pear', poplar: 'pear', maple: 'orange', cherry: 'cherry', pine: 'cone' };
export const FRUIT_NAME = { apple: '사과', pear: '배', orange: '오렌지', cherry: '체리', cone: '솔방울' };
const COL = { apple: '#d8343a', pear: '#c6d250', orange: '#f39a2b', cherry: '#c3122f', cone: '#8a5a33' };
const THROWN_MS = 10000, TREE_MS = 120000;

// 과일 하나 그리기: (x, y) 가운데, s = 반지름(px), bites 0..2 = 먹은 만큼 작아짐
export function drawFruit(g, x, y, k, s, bites = 0) {
  const r = s * (1 - bites * 0.22);
  if (k === 'cherry') {
    g.strokeStyle = '#4d6b2a'; g.lineWidth = Math.max(1, s * 0.12); g.beginPath(); g.moveTo(x - r * 0.5, y); g.quadraticCurveTo(x, y - r * 1.8, x + r * 0.2, y - r * 1.6); g.moveTo(x + r * 0.55, y + r * 0.1); g.quadraticCurveTo(x + r * 0.3, y - r * 1.4, x + r * 0.2, y - r * 1.6); g.stroke();
    for (const [dx, dy] of [[-0.5, 0], [0.55, 0.1]]) ball(g, x + dx * r, y + dy * r, r * 0.6, COL.cherry);
    return;
  }
  if (k === 'cone') {
    g.save(); g.translate(x, y); g.fillStyle = '#7a4c2a'; g.beginPath(); g.ellipse(0, 0, r * 0.65, r, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#a06a3c'; for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++) { g.beginPath(); g.ellipse(j * r * 0.3 + (i % 2) * r * 0.15, -r * 0.6 + i * r * 0.38, r * 0.16, r * 0.11, 0, 0, Math.PI * 2); g.fill(); }
    g.restore(); return;
  }
  ball(g, x, y, r, COL[k] || '#d8343a', k === 'pear' ? 0.85 : 1);
  if (bites) { g.fillStyle = '#f5edd6'; g.beginPath(); g.arc(x + r * 0.85, y - r * 0.2, r * 0.45, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#5a3d22'; g.lineWidth = Math.max(1, s * 0.12); g.beginPath(); g.moveTo(x, y - r * 0.8); g.lineTo(x + r * 0.15, y - r * 1.25); g.stroke();
  g.fillStyle = '#4f9a3a'; g.beginPath(); g.ellipse(x + r * 0.45, y - r * 1.1, r * 0.35, r * 0.15, -0.5, 0, Math.PI * 2); g.fill();
}
function ball(g, x, y, r, col, sy = 1) {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, '#fff8'); gr.addColorStop(0.25, col); gr.addColorStop(1, shade(col, 0.6));
  g.beginPath(); g.ellipse(x, y, r * sy, r, 0, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
}
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const c = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`; };

export function createFruit(D, park, { send, sound, fx }) {
  const fruits = new Map(); // id → { id, k, x, z, h, vx, vz, vy, air, until }
  const shake = new Map(); // 나무 번호 → 흔들기 시작(ms)
  const hits = new Map(), left = new Map(); // 내가 때린 횟수·남은 과일(나무마다, 내 화면 기준)
  const treeOf = (i) => D.trees[i];
  // 가까운 나무(줄기에서 reach m 안)
  function nearTree(x, z, reach = 1.7) {
    let best = -1, bd = Infinity;
    D.trees.forEach((t, i) => { const d = Math.hypot(t.x - x, t.z - z) - Math.min(1.2, t.r * 0.35); if (d < reach && d < bd) { bd = d; best = i; } });
    return best;
  }
  function nearFruit(x, z, reach = 1.6) {
    let best = null, bd = reach;
    for (const f of fruits.values()) { if (f.air) continue; const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  // 나무 흔들기(보이는 것: 흔들림·잎·소리). mine 이면 과일이 떨어질지도
  function hitTree(i, mine) {
    const t = treeOf(i); if (!t) return;
    shake.set(i, performance.now());
    sound.rustle({ x: t.x, z: t.z });
    for (let n = 0; n < 7; n++) fx.leaf(t.x + (Math.random() - 0.5) * t.r * 1.4, t.z + (Math.random() - 0.5) * t.r * 0.6, 2.5 + Math.random() * 3, t.k);
    if (!mine) return;
    send({ t: 'tree', i });
    const c = (hits.get(i) || 0) + 1; hits.set(i, c);
    let L = left.get(i); if (!L || (L.n <= 0 && Date.now() > L.at)) { L = { n: 3, at: 0 }; left.set(i, L); }
    if (c >= 3 && L.n > 0 && Math.random() < 0.35) {
      L.n--; if (L.n <= 0) L.at = Date.now() + 60000;
      const a = Math.random() * Math.PI * 2, d = 0.6 + Math.random() * t.r * 0.5;
      const f = { id: 'f' + Math.random().toString(36).slice(2, 9), k: FRUIT_OF[t.k] || 'apple', x: t.x + Math.cos(a) * d, z: t.z + Math.sin(a) * d * 0.6 + 0.2, h: 3, vx: 0, vz: 0, vy: 0 };
      drop(f, TREE_MS); send({ t: 'fr', a: 'spawn', ...pub(f) });
    }
  }
  const pub = (f) => ({ id: f.id, k: f.k, x: +f.x.toFixed(2), z: +f.z.toFixed(2), h: +f.h.toFixed(2), vx: +f.vx.toFixed(2), vz: +f.vz.toFixed(2), vy: +f.vy.toFixed(2) });
  function drop(f, ms) { f.air = true; f.until = Date.now() + ms; f.ms = ms; fruits.set(f.id, f); }
  // 줍기(내가): 성공하면 종류
  function pick(f) { fruits.delete(f.id); send({ t: 'fr', a: 'gone', id: f.id }); sound.pop({ x: f.x, z: f.z }); return f.k; }
  // 던지기(내 손에서): dir = 방향(단위), pw 0..1
  function throwIt(k, x, z, dx, dz, pw) {
    const sp = 5 + pw * 9, f = { id: 'f' + Math.random().toString(36).slice(2, 9), k, x: x + dx * 0.4, z: z + dz * 0.4, h: 1.3, vx: dx * sp, vz: dz * sp, vy: 2.5 + pw * 3.5 };
    drop(f, THROWN_MS); send({ t: 'fr', a: 'spawn', ...pub(f) }); sound.whoosh({ x, z });
  }
  function onMsg(m) {
    if (m.t === 'tree') return hitTree(m.i | 0, false);
    if (m.t !== 'fr') return;
    if (m.a === 'gone') { fruits.delete(String(m.id)); return; }
    if (m.a === 'spawn' && FRUIT_NAME[m.k] && Number.isFinite(+m.x) && Number.isFinite(+m.z)) {
      const f = { id: String(m.id).slice(0, 16), k: m.k, x: +m.x, z: +m.z, h: Math.max(0, Math.min(6, +m.h || 0)), vx: Math.max(-20, Math.min(20, +m.vx || 0)), vz: Math.max(-20, Math.min(20, +m.vz || 0)), vy: Math.max(-20, Math.min(20, +m.vy || 0)) };
      drop(f, Math.hypot(f.vx, f.vz) > 0.1 ? THROWN_MS : TREE_MS);
    }
  }
  function update(dt) {
    const now = Date.now();
    for (const f of fruits.values()) {
      if (now > f.until) { fruits.delete(f.id); continue; }
      if (!f.air) continue;
      f.vy -= 9.8 * dt; f.h += f.vy * dt;
      const b = park.step(f.x, f.z, f.vx * dt, f.vz * dt, 'air'), got = Math.hypot(b.x - f.x, b.z - f.z), want = Math.hypot(f.vx, f.vz) * dt;
      if (want > 0.001 && got < want * 0.5) { f.vx *= -0.4; f.vz *= -0.4; sound.thud({ x: f.x, z: f.z }); } // 벽·나무에 맞고 튕김
      f.x = b.x; f.z = b.z;
      if (f.h <= 0) {
        f.h = 0;
        if (park.inPond(f.x, f.z)) { fx.splash(f.x, f.z, 0.5); sound.splash({ x: f.x, z: f.z }, 0.4); fruits.delete(f.id); continue; }
        if (Math.abs(f.vy) > 2.5) { f.vy = -f.vy * 0.3; f.vx *= 0.5; f.vz *= 0.5; sound.thud({ x: f.x, z: f.z }); }
        else { f.air = false; f.vx = f.vz = f.vy = 0; }
      }
    }
  }
  // 그림(z 정렬용 목록)
  function items(ox, oy, vw, vh) {
    const out = [];
    for (const f of fruits.values()) {
      const p = park.toPx(f.x, f.z); if (p.x < ox - 50 || p.x > ox + vw + 50 || p.z * K < oy - 80 || p.z * K > oy + vh + 50) continue;
      out.push({ zp: p.z, draw: (g) => {
        const X = p.x - ox, Y = p.z * K - oy;
        g.beginPath(); g.ellipse(X, Y, 5, 2, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.2)'; g.fill();
        drawFruit(g, X, Y - 5 - f.h * HK * S, f.k, 5.5);
      } });
    }
    return out;
  }
  // 흔들리는 정도(m): 나무 그림을 그릴 때 씀
  function sway(i) { const t0 = shake.get(i); if (t0 == null) return 0; const t = (performance.now() - t0) / 1000; if (t > 1.2) { shake.delete(i); return 0; } return Math.sin(t * 22) * 0.35 * (1 - t / 1.2); }
  return { nearTree, nearFruit, hitTree, pick, throwIt, onMsg, update, items, sway, fruits };
}
