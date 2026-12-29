// 폭탄 피하기(js/games/dodge.js) 그림: 내 캠(거울) 위로 폭탄·바위·별이 떨어지고, 얼굴 둘레 동그라미에 닿으면 맞는다. camui.js 가 이 캔버스를 붙인다.
// 얼굴이 2초 넘게 안 보이면(화면 밖으로 숨기) 1.5초마다 맞은 것으로 센다.
import { L } from './i18n.js';
import { sound } from './sound.js';
import { C, grab, video } from './camsense.js';
import { items, GO, LIFE } from './games/dodge.js';
export const D = { c: document.createElement('canvas'), round: '', s: null, mine: false, list: [], hits: 0, stars: 0, img: '', gone: new Set(), fx: [], hurt: 0, seen: 0, raf: 0, send: null };
D.c.className = 'cb-yum';
export function dodgeSet(s, mine, send) {
  if (D.round !== s.round) Object.assign(D, { round: s.round, list: items(s.round), hits: 0, stars: 0, img: '', gone: new Set(), fx: [], hurt: 0, seen: 0 });
  D.s = s; D.mine = mine; D.send = send; if (!D.raf) D.raf = requestAnimationFrame(draw);
}
export const dodgeOff = () => { D.s = null; };
const circ = (x, a, b, r, f) => { x.fillStyle = f; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); };
function thing(x, k, r, now) {
  if (k === 'star') { x.beginPath(); for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 0.52 : 1.15) * r; x[i ? 'lineTo' : 'moveTo'](Math.cos(t) * q, Math.sin(t) * q); } x.closePath(); x.fillStyle = '#ffd21f'; x.fill(); x.lineWidth = r * 0.12; x.strokeStyle = '#b97b00'; x.stroke(); return; }
  if (k === 'rock') { const p = [[-1, 0.1], [-0.72, -0.62], [-0.1, -0.95], [0.6, -0.72], [1, -0.05], [0.78, 0.66], [0.1, 0.95], [-0.7, 0.75]]; x.beginPath(); p.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * r, b * r)); x.closePath(); x.fillStyle = '#7d858d'; x.fill(); x.lineWidth = r * 0.1; x.strokeStyle = '#3d4248'; x.stroke(); x.beginPath(); [[-0.72, -0.62], [-0.1, -0.95], [0.6, -0.72], [0.15, -0.3], [-0.45, -0.2]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * r, b * r)); x.closePath(); x.fillStyle = '#a9b1b8'; x.fill(); return; }
  circ(x, 0, 0.08 * r, r * 0.92, '#25262b'); x.lineWidth = r * 0.08; x.strokeStyle = 'rgba(255,255,255,.75)'; x.stroke(); circ(x, -0.32 * r, -0.25 * r, r * 0.2, 'rgba(255,255,255,.6)');
  x.fillStyle = '#5a5d66'; x.fillRect(-0.25 * r, -1.05 * r, 0.5 * r, 0.3 * r); x.beginPath(); x.moveTo(0, -1.05 * r); x.quadraticCurveTo(0.15 * r, -1.5 * r, 0.6 * r, -1.4 * r); x.lineWidth = r * 0.13; x.strokeStyle = '#c9a36a'; x.stroke(); const f = 0.2 + 0.1 * Math.sin(now / 40); circ(x, 0.64 * r, -1.4 * r, r * (f + 0.12), '#ff7b00'); circ(x, 0.64 * r, -1.4 * r, r * f * 0.7, '#fff3a0');
}
const tell = () => D.send({ a: 'st', r: D.round, h: D.hits, s: D.stars });
export function hurt(x, y, now) { D.hits++; D.hurt = now; D.fx.push({ x, y, at: now, k: 'boom' }); D.img = grab() || D.img; sound.boom(); try { navigator.vibrate?.(120); } catch {} tell(); }
function draw() {
  D.raf = 0; const s = D.s, c = D.c; if (!s || !c.isConnected) return; D.raf = requestAnimationFrame(draw);
  const d = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * d), H = Math.round(c.clientHeight * d); if (!W) return; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const x = c.getContext('2d'), v = video(), now = Date.now(), R = Math.min(W, H) * 0.062, el = s.ph === 'go' ? GO - (s.until - now) : -1, alive = D.mine && D.hits < LIFE && s.ph === 'go'; let me = null;
  const sh = now - D.hurt < 350 ? (1 - (now - D.hurt) / 350) * R * 0.5 : 0; x.setTransform(1, 0, 0, 1, sh ? (Math.random() - 0.5) * sh : 0, sh ? (Math.random() - 0.5) * sh : 0); x.fillStyle = '#2b2b2b'; x.fillRect(-R, -R, W + 2 * R, H + 2 * R);
  if (v) {
    const k = Math.max(W / v.videoWidth, H / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k, ox = (W - w) / 2, oy = (H - h) / 2; x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(v, ox, oy, w, h); x.restore();
    if (C.lm && now - C.seen < 350) { const n = C.lm[1]; me = { x: W - (ox + n.x * w), y: oy + n.y * h, r: Math.max(R * 1.1, Math.min(W * 0.11, C.fw * w * 0.42)) }; }
  }
  if (me) D.seen = now; else if (alive && el > 2000 && now - Math.max(D.seen, s.until - GO) > 2000) { D.seen = now - 500; hurt(W / 2, H / 2, now); }
  if (me && s.ph !== 'reveal') { x.beginPath(); x.arc(me.x, me.y, me.r, 0, 7); x.lineWidth = 4 * d; x.strokeStyle = now - D.hurt < 700 ? '#e03131' : 'rgba(255,255,255,.95)'; x.stroke(); }
  if (el >= 0) for (let i = 0; i < D.list.length; i++) {
    const o = D.list[i], f = (el - o.t) / o.d; if (f < 0) break; if (f > 1.2 || D.gone.has(i)) continue; const r = R * o.z, X = o.x * W, Y = -r * 1.5 + f * f * 0.35 * H + f * 0.65 * H + f * r * 3;
    if (alive && D.hits < LIFE && me && Math.hypot(X - me.x, Y - me.y) < me.r + r * 0.72) { if (o.k === 'star') { D.gone.add(i); D.stars++; D.fx.push({ x: X, y: Y, at: now, k: '+3' }); sound.eat(true); tell(); continue; } if (now - D.hurt > 900) { D.gone.add(i); hurt(X, Y, now); continue; } }
    x.save(); x.translate(X, Y); x.rotate(o.k === 'bomb' ? Math.sin(f * 6 + i) * 0.3 : f * o.r); thing(x, o.k, r, now); x.restore();
  }
  D.fx = D.fx.filter((q) => now - q.at < 650);
  for (const q of D.fx) { const f = (now - q.at) / 650; x.globalAlpha = 1 - f; if (q.k === 'boom') { circ(x, q.x, q.y, R * (1 + f * 3.2), '#ff8a00'); circ(x, q.x, q.y, R * (0.7 + f * 2), '#ffe066'); } else { x.font = `900 ${Math.round(R * 1.5)}px Inter,sans-serif`; x.textAlign = 'center'; x.lineWidth = 5 * d; x.strokeStyle = '#fff'; x.fillStyle = '#2f9e44'; x.strokeText(q.k, q.x, q.y - f * R * 3); x.fillText(q.k, q.x, q.y - f * R * 3); } x.globalAlpha = 1; }
  x.setTransform(1, 0, 0, 1, 0, 0); if (now - D.hurt < 350) { x.fillStyle = `rgba(224,49,49,${0.45 * (1 - (now - D.hurt) / 350)})`; x.fillRect(0, 0, W, H); }
  if (D.mine && (s.ph === 'go' || s.ph === 'show')) for (let i = 0; i < LIFE; i++) heart(x, W - R * (1 + i * 1.5), R * 0.95, R * 0.55, i < LIFE - D.hits ? '#e03131' : 'rgba(255,255,255,.35)', d);
  if (D.mine && D.hits >= LIFE && s.ph === 'go') { x.fillStyle = 'rgba(20,20,22,.6)'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.font = `900 ${Math.round(R * 2.4)}px Inter,"Asta Sans",sans-serif`; x.textAlign = 'center'; x.fillText(L('탈락!', 'Out!'), W / 2, H / 2 + R * 0.8); }
}
function heart(x, a, b, r, f, d) { x.beginPath(); x.moveTo(a, b + r); x.bezierCurveTo(a - r * 1.9, b - r * 0.1, a - r * 0.9, b - r * 1.4, a, b - r * 0.4); x.bezierCurveTo(a + r * 0.9, b - r * 1.4, a + r * 1.9, b - r * 0.1, a, b + r); x.fillStyle = f; x.fill(); x.lineWidth = 1.5 * d; x.strokeStyle = 'rgba(0,0,0,.35)'; x.stroke(); }
