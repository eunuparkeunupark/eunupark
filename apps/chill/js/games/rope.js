// 한 줄 탈출(2~10명): 두세 명씩 줄로 묶여 점프맵을 빠져나간다. 장소 다섯(사막·공원·도서관·학교·감옥)마다 세 단계, 한 단계를 통과하면 다음 단계로.
// 팀 모두가 문에 닿아야 통과, 여러 팀이면 세 단계를 더 많이·더 빨리 통과한 팀이 이긴다. 그림은 js/ropeart.js.
// 각자 브라우저가 자기 몸을 움직이고(js/ropeui.js, 자리는 DataChannel 'rpp') 줄은 양쪽이 저마다 자기 몫만큼 당겨진다: 땅에 선 사람이 버티면
// 떨어진 사람은 매달리고, 버틴 사람이 걸어가면 끌려 올라온다. 한 명이 죽으면 팀이 함께 마지막 깃발로. 맵은 단계 id 로 정해져 모두 같다.
// 단위 1 = 한 칸, y 는 위가 +(발 자리). 맵을 고치면 15개 단계를 끝까지 갈 수 있는지 돌려 볼 것(tests/unit/chill-rope.test.mjs).
import { L as tr, B } from '../i18n.js';
import { rng } from './iron.js';
export const DT = 1 / 60, ROPE = 4.2, BW = 0.8, BH = 0.95, MAX = 240000, COUNT = 5000, STAGES = 3, DEAD = -7;
const G = 40, RUN = 7.2, JUMP = 14.3;
export const isBot = (u) => String(u).startsWith('bot:');

// ── 장소와 단계마다 나오는 구간. 첫 구간은 늘 그 장소만의 것, 나머지는 판마다 섞임 ──
export const THEMES = [
  { k: 'desert', n: tr('사막', 'Desert'), b: B('사막', 'Desert'), p: [['sand', 'spikes', 'stairs', 'gate'], ['roll', 'sand', 'wall', 'ferry', 'spikes'], ['sand', 'roll', 'drop', 'lift', 'vanish', 'gate']] },
  { k: 'park', n: tr('공원', 'Park'), b: B('공원', 'Park'), p: [['spring', 'spikes', 'ferry', 'gate'], ['hop', 'saws', 'stairs', 'wall', 'spring'], ['swing', 'hop', 'spring', 'ferry', 'saws', 'gate']] },
  { k: 'library', n: tr('도서관', 'Library'), b: B('도서관', 'Library'), p: [['vanish', 'stairs', 'drop', 'gate'], ['drop', 'vanish', 'lift', 'wall', 'spikes'], ['vanish', 'saws', 'drop', 'ferry', 'lift', 'gate']] },
  { k: 'school', n: tr('학교', 'School'), b: B('학교', 'School'), p: [['roll', 'stairs', 'spring', 'gate'], ['drop', 'roll', 'wall', 'spring', 'spikes'], ['roll', 'hop', 'saws', 'ferry', 'drop', 'gate']] },
  { k: 'prison', n: tr('감옥', 'Prison'), b: B('감옥', 'Prison'), p: [['saws', 'stairs', 'spikes', 'gate'], ['swing', 'saws', 'wall', 'ferry', 'vanish'], ['swing', 'saws', 'lift', 'vanish', 'drop', 'gate']] },
];
// ── 맵: B 벽·땅(막힘), O 얇은 발판(위에서만), M 움직이는 발판, V 나타났다 사라지는 발판, X 가시, Z 움직이는 위험물(haz), Q 모래 늪, J 튀어 오르는 것,
//    D 문(발판 A·B 중 하나를 팀이 밟고 있으면 열림), F 깃발, end 나가는 문 ──
export function level(id, th = 'prison', st = 0) {
  const r = rng(id + 'rope'), L = { th, st, B: [], O: [], M: [], V: [], X: [], Z: [], Q: [], J: [], D: [], F: [], way: [], tip: [] }; let x = -3, y = 0, top = null;
  const sp = (a, b) => a + r() * (b - a), way = (jump) => L.way.push([x + 0.6, y, jump ? 1 : 0]), at = (d) => L.way.push([x - d, y, 0]), tip = (dx, dy, t) => { if (!L.tip.some((o) => o.t === t)) L.tip.push({ x: x + dx, y: y + dy, t }); };
  const ground = (w) => { if (top && top.y + top.h === y && Math.abs(top.x + top.w - x) < 1e-6) top.w += w; else L.B.push(top = { x, y: -12, w, h: y + 12 }); x += w; }, flag = () => { ground(1.6); L.F.push({ x, y }); ground(2); };
  const part = {
    gaps(n) { for (let i = 0; i < n; i++) { ground(sp(2.6, 4)); at(0.5); x += sp([2, 2.4, 2.7][st], [2.8, 3.3, 3.6][st]); way(1); } ground(3); },
    stairs() { ground(2); for (let i = 0; i < 3; i++) { at(0.4); x += sp(1.2, 1.9); y += 1.7; L.O.push({ x, y: y - 0.45, w: 2.6, h: 0.45 }); way(1); x += 2.6; } at(0.4); x += 1.4; way(1); ground(4); },
    down() { at(0.3); y = Math.max(0, y - 2.2); way(1); ground(3); if (y > 0) { at(0.3); y = 0; way(1); ground(3); } },
    spikes() { const w = [1.5, 1.7, 2][st]; ground(3); for (let i = 0; i < st + 1; i++) { L.X.push({ x, y, w }); at(0.7); ground(w); way(1); ground(3.2); } },
    wall() { tip(3.4, 4.6, tr('친구 머리를 밟고 올라가요', "Climb on your friend's head")); ground(6); at(1.2); y += 3.2; way(1); ground(5.5); },
    gate() { tip(3.6, 3.4, tr('한 명이 밟고 있으면 열려요', 'Opens while someone stands on it')); L.D.push({ x: x + 6, y, w: 0.7, h: 2.5, a: x + 4.2, b: x + 8.5 }); L.B.push({ x: x + 6, y: y + 2.5, w: 0.7, h: 12, up: 1 }); ground(12); at(0.5); },
    ferry() { ground(2.4); const w = 3, pit = 10.5; at(0.5); L.M.push({ x: x + 0.5, y: y - 0.45, w, h: 0.45, ax: pit - w - 1, ay: 0, per: 6.6 - st * 0.3, ph: r() }); x += pit; way(1); ground(4); },
    lift() { ground(2.4); at(0.5); L.M.push({ x: x + 0.5, y: y - 0.45, w: 3, h: 0.45, ax: 0, ay: 4.4, per: 5.6, ph: r() }); x += 4; y += 4.2; way(1); ground(4.5); },
    saws() { ground(2.6); for (let i = 0; i < (st ? 3 : 2); i++) { L.Z.push({ x: x + 1, y: y - 0.2, r: 0.85, ay: 2.9, per: 2.7 - st * 0.15, ph: r() }); at(0.9); ground(4.6); } },
    sand() { tip(3, 3.2, tr('계속 점프해야 안 빠져요', 'Keep jumping or you sink')); ground(2.6); for (let i = 0; i < (st ? 2 : 1); i++) { const w = [3.6, 4.2, 4.8][st]; L.Q.push({ x, y, w }); at(0.5); L.B.push({ x, y: -12, w, h: y + 12 - SINK - 0.3 }); x += w; way(1); ground(3.4); } },
    roll() { ground(2.4); const w = 13; L.Z.push({ m: 'roll', x: x + w - 0.6, x0: x + 0.4, y: y + 0.6, r: 0.6, sp: 3.6 + st * 0.8, per: 4.2 - st * 0.6, ph: r() }); at(0.5); ground(w / 2); way(1); ground(w / 2); at(0.3); ground(1.6); },
    drop() { ground(2.4); const n = st + 1, ph = r(); for (let i = 0; i < n; i++) { L.Z.push({ m: 'drop', x: x + 1.5, y, w: 1.9, h: 1.1, up: 4.3, per: 3.5 - st * 0.25, ph: ph + i * 0.37 }); at(0.4); ground(4.4); } at(0.4); },
    swing() { ground(1.6); for (let i = 0; i < st; i++) { L.Z.push({ m: 'swing', x: x + 4.6, y: y + 5.5, len: 4.6, r: 0.8, a: 1.1, per: 3.3 - st * 0.15, ph: r() }); at(0.6); ground(9.6); } at(0.4); },
    vanish() { ground(2.4); at(0.5); const n = st ? 3 : 2, ph = r(); for (let i = 0; i < n; i++) { x += 1.4; L.V.push({ x, y: y - 0.45, w: 2.7, h: 0.45, per: 5 - st * 0.3, ph: ph - i * 0.15 }); way(1); x += 2.7; at(0.5); } x += 1.4; way(1); ground(4); },
    spring() { ground(5); L.J.push({ x: x - 1.9, y, w: 1.5 }); at(1.2); y += 3.5; way(1); ground(5); },
    hop() { ground(2.8); at(0.5); for (let i = 0; i < st; i++) { x += 2.3; L.J.push({ x, y, w: 2, air: 1 }); L.B.push({ x: x + 0.2, y: y - 0.7, w: 1.6, h: 0.6, pad: 1 }); way(1); x += 2; at(1); } x += 2.3; way(1); ground(4.4); },
  };
  ground(6); L.way.push([0.6, 0, 0]); part.gaps(1); flag();
  const mid = (THEMES.find((o) => o.k === th) || THEMES[4]).p[st].slice(); for (let i = mid.length - 1; i > 1; i--) { const j = 1 + Math.floor(r() * i); [mid[i], mid[j]] = [mid[j], mid[i]]; }
  mid.forEach((k, i) => { part[k](); if (y > 3) part.down(); if (i % 2) part.gaps(1); if (i < mid.length - 1) flag(); });
  ground(4); L.end = { x: x + 1, y }; way(0); ground(6); L.way.push([L.end.x + 1, y, 0]); L.B.push({ x, y: -12, w: 2, h: 40, up: 1 }, { x: -5, y: -12, w: 2, h: 40, up: 1 }); L.len = L.end.x;
  return L;
}
export const wave = (o, t) => (1 - Math.cos((t / o.per + o.ph) * Math.PI * 2)) / 2;
export const mover = (o, t) => ({ x: o.x + o.ax * wave(o, t), y: o.y + o.ay * wave(o, t), w: o.w, h: o.h });
const mod = (v) => v - Math.floor(v);
export const SINK = 1.3, BOING = 18.4; // 모래 늪에서 이만큼 빠지면 끝, 튀어 오르는 빠르기(3.5칸 위까지)
// 사라지는 발판: 0 없음 · 1 있음 · 그 사이 = 곧 사라짐(깜빡임)
export const shown = (o, t) => { const k = mod(t / o.per + o.ph); return k < 0.56 ? 1 : k < 0.7 ? 0.5 : 0; };
// 움직이는 위험물의 지금 자리. on 이 1 일 때만 다침. saw(오르내림)·swing(추)·roll(굴러옴)은 가운데, drop(떨어짐)은 밑면
export function haz(s, t) {
  if (s.m === 'swing') { const a = s.a * Math.sin((t / s.per + s.ph) * Math.PI * 2); return { x: s.x + Math.sin(a) * s.len, y: s.y - Math.cos(a) * s.len, a, on: 1 }; }
  if (s.m === 'roll') { const T = mod(t / s.per + s.ph) * s.per, n = Math.ceil((s.x - s.x0) / s.sp / s.per); let b = null; for (let i = 0; i < n; i++) { const x = s.x - s.sp * (T + i * s.per); if (x > s.x0) (b ||= []).push({ x, y: s.y, on: Math.min(1, (T + i * s.per) / 0.5, (x - s.x0) / 0.5) }); } return { all: b || [] }; }
  if (s.m === 'drop') { const T = mod(t / s.per + s.ph) * s.per, h = s.per - 1.9; return { x: s.x, y: s.y + s.up * (T < h ? 1 : T < h + 0.22 ? 1 - ((T - h) / 0.22) ** 2 : T < h + 0.7 ? 0 : (T - h - 0.7) / 1.2), sh: T > h - 0.45 && T < h, on: 1 }; }
  return { x: s.x, y: s.y + s.ay * wave(s, t), on: 1 };
}
const hurts = (s, p, t) => {
  const c = haz(s, t); if (s.m === 'drop') return Math.abs(p.x - c.x) < s.w / 2 + 0.25 && p.y < c.y + s.h - 0.15 && p.y + BH > c.y + 0.08;
  return (c.all || [c]).some((q) => q.on > 0.95 && Math.hypot(p.x - q.x, p.y + BH / 2 - q.y) < s.r + (s.m === 'roll' ? 0.26 : 0.33));
};
export const pressed = (D, ps) => ps.some((p) => Math.abs(p.y - D.y) < 0.3 && (Math.abs(p.x - D.a) < 0.75 || Math.abs(p.x - D.b) < 0.75));

export const body = (i) => ({ x: 0.4 - i * 1.1, y: 0, vx: 0, vy: 0, g: true, cp: -1, rc: 0, inn: 0, buf: 0, coy: 0, climb: 0, safe: 1, taut: false, ev: [], face: 1 });
export function spawn(p, L, i) { const f = p.cp < 0 ? { x: 0.8, y: 0 } : L.F[p.cp]; Object.assign(p, { x: f.x + 0.3 - i * 0.75, y: f.y + 0.02, vx: 0, vy: 0, g: false, buf: 0, safe: 1, taut: false }); }
const hitX = (p, b) => p.x + BW / 2 > b.x && p.x - BW / 2 < b.x + b.w, hitY = (p, b) => p.y + BH > b.y + 0.001 && p.y < b.y + b.h - 0.001;
function slideX(p, dx, solid) { p.x += dx; for (const b of solid) if (hitX(p, b) && hitY(p, b)) { if (dx > 0) p.x = b.x - BW / 2; else if (dx < 0) p.x = b.x + b.w + BW / 2; else continue; p.vx = 0; } }
function slideY(p, dy, solid, thin) {
  const y0 = p.y; p.y += dy; let on = null;
  for (const b of solid) if (hitX(p, b) && hitY(p, b)) { if (dy <= 0) { p.y = b.y + b.h; on = b; } else p.y = b.y - BH; p.vy = 0; }
  if (dy <= 0) for (const b of thin) { const top = b.y + b.h; if (hitX(p, b) && y0 >= top - 0.12 - (b.dy || 0) && p.y <= top) { p.y = top; p.vy = Math.min(0, p.vy); p.vy = 0; on = b; } }
  return on;
}
// inp { x -1~1, jump 새로 누름 }, near = 줄로 이어진 이웃 [{x,y,g}], mates = 팀 모두(머리를 밟을 수 있음), t = 출발 뒤 초
export function step(p, L, inp, near, mates, t) {
  if (p.buf > 0) p.buf -= DT; if (inp.jump) p.buf = 0.13; p.safe = Math.max(0, p.safe - DT); p.climb = Math.max(0, p.climb - DT);
  const X0 = p.x - 14, X1 = p.x + 14, by = (b) => b.x < X1 && b.x + b.w > X0, solid = L.B.filter(by);
  for (const d of L.D) if (by(d) && !pressed(d, [p, ...mates])) solid.push(d);
  const thin = L.O.filter(by); for (const o of L.V) if (by(o) && shown(o, t)) thin.push(o);
  for (const m of L.M) if (by({ ...m, w: m.w + m.ax })) { const a = mover(m, t - DT), b = mover(m, t); thin.push({ ...b, dx: b.x - a.x, dy: b.y - a.y }); }
  for (const m of mates) if (p.vy <= 0.5) thin.push({ x: m.x - BW / 2, y: m.y, w: BW, h: BH, head: 1 });
  const sand = L.Q.some((q) => p.x > q.x && p.x < q.x + q.w && p.y < q.y + 0.02 && p.y > q.y - SINK - 0.5);
  const acc = (p.g ? 62 : 34) * DT, want = inp.x * RUN * (sand ? 0.45 : 1); p.vx += Math.max(-acc, Math.min(acc, want - p.vx)); if (Math.abs(inp.x) > 0.2) p.face = Math.sign(inp.x);
  p.coy = p.g ? 0.09 : Math.max(0, p.coy - DT);
  const pad = p.vy <= 0.5 && L.J.find((j) => Math.abs(p.x - j.x - j.w / 2) < j.w / 2 + (j.air ? 0.25 : 0) && p.y < j.y + 0.4 && p.y > j.y - 0.3);
  if (pad) { p.vy = BOING; p.y = Math.max(p.y, pad.y + 0.05); p.buf = 0; p.coy = 0; p.g = false; p.ev.push('boing'); }
  else if (sand && p.buf > 0) { p.vy = 9.6; p.buf = 0; p.coy = 0; p.ev.push('hop'); }
  else if (p.buf > 0 && p.coy > 0) { p.vy = JUMP; p.buf = 0; p.coy = 0; p.g = false; p.ev.push('jump'); }
  else if (p.buf > 0 && p.taut && !p.climb && near.some((n) => n.g && n.y > p.y + 0.8)) { p.vy = 13; p.buf = 0; p.climb = 0.45; p.ev.push('climb'); } // 매달린 채 점프 = 줄을 당겨 오르기
  p.vy = Math.max(sand ? -1.1 : -21, p.vy - G * DT);
  slideX(p, p.vx * DT, solid); const was = p.g, vy = p.vy, on = slideY(p, p.vy * DT, solid, thin); p.g = !!on; if (on && !was && vy < -8) p.ev.push('land');
  if (on && on.dx) slideX(p, on.dx, solid); if (on && on.dy > 0) p.y = on.y + on.h;
  // 줄
  p.taut = false;
  for (const n of near) {
    const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy); if (d <= ROPE || d > ROPE * 5) continue; p.taut = true;
    const ux = dx / d, uy = dy / d, over = d - ROPE, sh = p.g && !n.g ? (over > 0.8 ? 0.5 : 0) : !p.g && n.g ? 1 : 0.5, m = Math.min(0.3, over * sh); if (!m) continue;
    const x0 = p.x; slideX(p, ux * m, solid); const held = Math.abs(ux * m) - Math.abs(p.x - x0), my = uy * m + (held > 0.001 && uy > -0.3 && !p.g ? held : 0), o2 = slideY(p, my, solid, my > 0 ? [] : thin); if (my > uy * m) p.vy = Math.max(p.vy, 0); // 벽에 붙어 매달리면 줄이 모서리를 넘어 위로 끌어 올림
     if (o2) p.g = true; else if (my > 0.02) p.g = false;
    const out = p.vx * ux + p.vy * uy; if (out < 0) { p.vx -= out * ux * sh; p.vy -= out * uy * sh; }
  }
  L.F.forEach((f, i) => { if (i > p.cp && p.x > f.x && Math.abs(p.y - f.y) < 4) { p.cp = i; p.ev.push('flag'); } });
  if (!p.inn && p.x > L.end.x) { p.inn = t; p.ev.push('in'); }
  if (p.safe <= 0 && !p.inn) {
    const X = L.X.some((s) => p.x + 0.22 > s.x && p.x - 0.22 < s.x + s.w && p.y < s.y + 0.42 && p.y > s.y - 0.5), Z = L.Z.some((s) => hurts(s, p, t)), Q = L.Q.some((q) => p.x > q.x && p.x < q.x + q.w && p.y < q.y - SINK && p.y > q.y - SINK - 1);
    if (X || Z || Q || p.y < DEAD) p.ev.push('die');
  }
}
// ── 사람 팀에 낀 로봇: 앞 사람이 간 길을 그대로 따라간다(가까우면 서서 버팀). 문에서는 반대쪽 발판으로 ──
export const follower = () => ({ tr: [], x: 0, y: 0, g: true, face: 1 });
export function followStep(f, h, L, i) {
  if (f.rc !== h.rc) { f.rc = h.rc; f.tr = []; f.x = h.x - 0.75 * i; f.y = h.y; f.go = null; }
  const last = f.tr[f.tr.length - 1]; if (!last || Math.hypot(last.x - h.x, last.y - h.y) > 0.06) f.tr.push({ x: h.x, y: h.y, g: h.g });
  const D = L.D.find((d) => Math.abs(h.y - d.y) < 0.3 && Math.abs(h.x - d.a) < 0.75 && f.x < d.b + 1);
  if (D && h.g) { f.hold = (f.hold || 0) + DT; if (f.hold > 0.35) f.go = D; } else f.hold = 0;
  if (f.go) { const w = f.go.b, d = w - f.x; f.x += Math.sign(d) * Math.min(Math.abs(d), 5.5 * DT); f.y = f.go.y; f.g = true; f.face = 1; if (h.x > f.go.b - 0.3 || Math.abs(h.x - f.x) > 7) { f.go = null; f.tr = [{ x: h.x, y: h.y, g: h.g }]; } return; }
  const far = Math.hypot(h.x - f.x, h.y - f.y); if (f.g && (far < 1.25 || (!h.g && h.y < f.y - 1.2))) return; // 앞 사람이 떨어지면 그 자리에서 버팀
  let m = (far > 3.4 ? 13 : 7.4) * DT; while (m > 0 && f.tr.length) { const q = f.tr[0], d = Math.hypot(q.x - f.x, q.y - f.y); if (d <= m) { if (Math.abs(q.x - f.x) > 0.01) f.face = Math.sign(q.x - f.x); f.x = q.x; f.y = q.y; f.g = q.g; f.tr.shift(); m -= d || 0.001; if (f.g && Math.hypot(h.x - f.x, h.y - f.y) < 1.25) break; } else { f.x += (q.x - f.x) / d * m; f.y += (q.y - f.y) / d * m; m = 0; } }
}
// ── 로봇만 있는 팀: 정해진 길을 시간대로 ──
export function ghost(id, k, L) {
  const r = rng(id + 'team' + k), seg = []; let t = 0.4; for (let i = 0; i < L.way.length - 1; i++) { const a = L.way[i], b = L.way[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), d = Math.max(0.12, len / 6.6), wait = r() * (b[2] ? 1.7 : 0.5) + (r() < 0.12 ? 2.5 : 0); seg.push({ t: t + wait, d, a, b }); t += wait + d; }
  return { seg, end: t };
}
export function ghostAt(Q, t) {
  let s = Q.seg[0]; for (const q of Q.seg) { if (q.t > t) break; s = q; } const k = Math.max(0, Math.min(1, (t - s.t) / s.d)), up = s.b[2] ? Math.sin(k * Math.PI) * 1.3 : 0;
  return { x: s.a[0] + (s.b[0] - s.a[0]) * k, y: s.a[1] + (s.b[1] - s.a[1]) * k + up, g: !up, face: 1 };
}

// 팀 나누기: 사람 먼저, 되도록 둘씩(홀수면 한 팀이 셋)
export function split(us) { const n = us.length, c = n <= 3 ? 1 : n === 6 || n === 9 ? n / 3 : Math.floor(n / 2), T = Array.from({ length: c }, () => []), a = [...us.filter((u) => !isBot(u)), ...us.filter(isBot)]; let i = 0; for (let k = 0; k < c; k++) { const z = Math.floor(n / c) + (k >= c - n % c ? 1 : 0); T[k] = a.slice(i, i + z); i += z; } return T; }
const live = (S) => S.order.filter((u) => !S.gone.includes(u));
const prog = (S, t) => Math.min(...t.filter((u) => !S.gone.includes(u) && (!isBot(u) || t.every(isBot))).map((u) => S.pos[u] || 0), 1e9);
export const rank = (s) => s.teams.map((t, i) => i).sort((a, b) => (s.done[b] || 0) - (s.done[a] || 0) || (s.sum[a] || 0) - (s.sum[b] || 0) || (s.prog[b] || 0) - (s.prog[a] || 0));
function finish(S, win) {
  S.ph = 'end'; S.prog = S.teams.map((t) => prog(S, t)); const k = rank(S)[0], T = THEMES[S.th];
  S.over = win && S.done[k] ? { win: S.teams[k].slice(), t: B('3단계까지 통과!', 'All 3 stages cleared!') } : { text: T ? B(`${T.b} ${S.st + 1}단계에서 멈췄어요`, `Stopped at stage ${S.st + 1}: ${T.b}`) : B('아무도 탈출하지 못했어요', 'No one escaped') };
}
function load(S, ctx, th, st) { // 장소 th 의 st 단계를 새로 깐다
  Object.assign(S, { th, st, id: `${S.gid}-${st}`, pos: {}, in: {}, fin: {}, gt: {}, first: 0, last: 0, t0: 0, ph: 'count', until: ctx.now() + COUNT });
  const L = level(S.id, THEMES[th].k, st); S.len = L.len; S.teams.forEach((t, k) => { if (t.every(isBot)) S.gt[k] = Math.round((ghost(S.id, k, L).end + 0.5) * 1000); });
}
function pass(S, now) { // 한 단계가 끝남: 못 들어온 팀은 그때까지의 시간
  const any = S.teams.some((t, k) => S.fin[k]); S.teams.forEach((t, k) => { S.sum[k] += S.fin[k] || now - S.t0; if (S.fin[k]) S.done[k]++; });
  if (!any || S.st >= STAGES - 1) finish(S, any); else { S.ph = 'clear'; S.until = now + 4200; }
}
export default {
  key: 'rope', title: tr('한 줄 탈출', 'Rope Escape'), min: 2, max: 10,
  rules: tr('줄로 묶인 팀이 함께 빠져나가요. 장소를 고르면 1단계부터 3단계까지 이어져요. 떨어진 친구는 버티고 걸어가서 끌어 올려요.', 'Get out tied to your team. Pick a place and go from stage 1 to 3. If a friend falls, hold on and walk to pull them up.'),
  init(S, players, ctx) {
    const teams = split(players), id = Math.random().toString(36).slice(2, 8); Object.assign(S, { gid: id, id, order: teams.flat(), teams, gone: [], pos: {}, in: {}, fin: {}, gt: {}, sum: teams.map(() => 0), done: teams.map(() => 0), th: -1, st: 0, len: 1, ph: 'pick', until: ctx.now() + 30000, t0: 0, last: 0 });
  },
  input(S, uid, m, ctx) {
    if (S.over || !S.order.includes(uid)) return;
    if (m.a === 'th') { if (S.ph === 'pick' && Number.isInteger(m.v) && THEMES[m.v]) load(S, ctx, m.v, 0); return; }
    if (S.ph !== 'go' || m.r !== S.id || !Number.isFinite(m.v)) return;
    if (m.a === 'at') S.pos[uid] = Math.max(S.pos[uid] || 0, Math.min(S.len, m.v));
    else if (m.a === 'in' && !S.in[uid] && m.v > S.len / 9 * 1000 && m.v < ctx.now() - S.t0 + 2500) { S.in[uid] = Math.round(m.v); S.pos[uid] = S.len; }
  },
  tick(S, ctx) {
    if (S.over) return false; const now = ctx.now();
    if (S.ph === 'pick') { if (now < S.until) return false; load(S, ctx, Math.floor(Math.random() * THEMES.length), 0); return true; }
    if (S.ph === 'clear') { if (now < S.until) return false; load(S, ctx, S.th, S.st + 1); return true; }
    if (S.ph === 'count') { if (now < S.until) return false; S.ph = 'go'; S.t0 = S.until; S.until = S.t0 + MAX; return true; }
    let ch = false; S.teams.forEach((t, k) => {
      if (S.fin[k]) return; const hu = t.filter((u) => !isBot(u) && !S.gone.includes(u));
      if (S.gt[k]) { for (const u of t) S.pos[u] = S.len * Math.min(1, (now - S.t0) / S.gt[k]); if (now >= S.t0 + S.gt[k]) { S.fin[k] = S.gt[k]; ch = true; } } else if (hu.length && hu.every((u) => S.in[u])) { S.fin[k] = Math.max(...hu.map((u) => S.in[u])); S.last = now; S.first ||= now; ch = true; }
    });
    const wait = S.teams.some((t, k) => !S.fin[k] && t.some((u) => !isBot(u) && !S.gone.includes(u)));
    if ((!wait && now > S.last + 1600) || now >= S.until || (S.first && now > S.first + 45000)) { pass(S, now); return true; }
    return ch;
  },
  leave(S, uid) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!S.over && !live(S).some((u) => !isBot(u))) finish(S); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, teams: S.teams, ph: S.ph, th: S.th, st: S.st, fin: S.fin, in: S.in, sum: S.sum, done: S.done, prog: S.teams.map((t) => Math.round(prog(S, t))), len: S.len, gone: S.gone, left: S.until - ctx.now() }),
  status: (s) => (s.ph === 'pick' ? tr('어디로 갈까요?', 'Where to?') : ''), isBot, view: () => '<div class="rp-slot"></div>',
};
