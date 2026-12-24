// House — 도면 사진 → AI(서버 ../api/floorplan, Claude) → 벽·문·창·방. 사진을 따라 그리기 배경으로도 쓴다.
import { dist, sub, add, mul, dot, norm, segDist, uid } from './util.js';
import { emptyPlan, addWall, tidy, syncRooms, wallAt, clampOpen } from './plan.js';
import { OPENINGS } from './catalog.js';

// 그림 파일 → 긴 변 max px 의 JPEG data URL (+ 크기)
export function loadImage(file, max = 1568, q = 0.86) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H); URL.revokeObjectURL(url);
      ok({ src: c.toDataURL('image/jpeg', q), width: W, height: H });
    };
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That file isn’t an image')); };
    img.src = url;
  });
}
// 저장용으로 더 작게(따라 그리기 배경은 문서 안에 같이 저장되므로)
export async function shrink(src, max = 1200, q = 0.7) {
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}

export async function askAI(image, token, knownWidthCm) {
  const r = await fetch('../api/floorplan', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify({ image: image.src, width: image.width, height: image.height, knownWidthCm: knownWidthCm || undefined }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `The AI server answered ${r.status}`);
  return j;
}

const FLOOR_OF = [[/bath|toilet|wc|shower|laundry|utility/i, 'tile'], [/kitchen/i, 'gray_tile'], [/balcony|terrace|porch|veranda/i, 'terracotta'], [/garage|storage|boiler/i, 'concrete'], [/entry|entrance|foyer/i, 'slate'], [/bed|kid|nursery/i, 'oak'], [/office|study/i, 'walnut']];
const median = (a) => { const s = a.filter((v) => isFinite(v)).sort((p, q) => p - q); return s.length ? s[s.length >> 1] : NaN; };
const R5 = (v) => Math.round(v / 5) * 5;

// AI 답(픽셀) → 새 도면(cm). 좌표를 정리한다: 거의 수평·수직이면 똑바로, 가까운 끝점은 하나로, T 자 이음은 벽 위로.
export function toPlan(ai, image, knownWidthCm) {
  const W = ai.walls || [];
  let k = +ai.cm_per_pixel;
  if (knownWidthCm > 50 && W.length) { const xs = W.flatMap((w) => [w.x1, w.x2]); const span = Math.max(...xs) - Math.min(...xs); if (span > 10) k = knownWidthCm / span; }
  if (!(k > 0.05 && k < 50)) k = 1000 / Math.max(image.width, image.height); // 모르면 긴 변 10m
  const tExt = median(W.filter((w) => w.exterior).map((w) => w.thickness_px * k)), tInt = median(W.filter((w) => !w.exterior).map((w) => w.thickness_px * k));
  const th = (w) => Math.round(Math.min(40, Math.max(8, (w.exterior ? tExt : tInt) || w.thickness_px * k || 15)));
  let segs = W.map((w) => ({ a: [w.x1 * k, w.y1 * k], b: [w.x2 * k, w.y2 * k], t: th(w) })).filter((s) => dist(s.a, s.b) > 10);
  // 1) 똑바로(4° 안)
  for (const s of segs) {
    const d = sub(s.b, s.a), ang = Math.abs(Math.atan2(d[1], d[0]) * 180 / Math.PI) % 180;
    if (ang < 4 || ang > 176) { const y = (s.a[1] + s.b[1]) / 2; s.a[1] = s.b[1] = y; }
    else if (Math.abs(ang - 90) < 4) { const x = (s.a[0] + s.b[0]) / 2; s.a[0] = s.b[0] = x; }
  }
  // 2) 같은 줄에 있는 수평·수직 벽은 좌표를 맞춘다(사진이 조금 기울어도 한 줄로)
  const tol = Math.max(8, (tExt || 20) * 0.75);
  for (const axis of [0, 1]) {
    const lines = segs.filter((s) => s.a[axis] === s.b[axis]).sort((p, q) => p.a[axis] - q.a[axis]);
    for (let i = 0; i < lines.length;) {
      let j = i; while (j + 1 < lines.length && lines[j + 1].a[axis] - lines[i].a[axis] < tol * 0.6) j++;
      const grp = lines.slice(i, j + 1), v = grp.reduce((s, g) => s + g.a[axis], 0) / grp.length;
      for (const g of grp) g.a[axis] = g.b[axis] = v; i = j + 1;
    }
  }
  // 3) 끝점 모으기 + T 자 이음
  const ends = segs.flatMap((s) => [s.a, s.b]);
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    if (ends[i] !== ends[j] && dist(ends[i], ends[j]) < tol) { const m = mul(add(ends[i], ends[j]), 0.5); ends[i][0] = ends[j][0] = m[0]; ends[i][1] = ends[j][1] = m[1]; }
  }
  for (const s of segs) for (const e of ['a', 'b']) {
    const q = s[e]; let best = null;
    for (const o of segs) { if (o === s) continue; const r = segDist(q, o.a, o.b); if (r.d < tol && r.d > 0.01 && (!best || r.d < best.d)) best = { ...r, o }; }
    if (best) { const np = add(best.o.a, mul(sub(best.o.b, best.o.a), best.t)); q[0] = np[0]; q[1] = np[1]; }
  }
  // 4) 0,0 에서 시작, 5cm 단위
  const xs = segs.flatMap((s) => [s.a[0], s.b[0]]), ys = segs.flatMap((s) => [s.a[1], s.b[1]]);
  const ox = xs.length ? Math.min(...xs) : 0, oy = ys.length ? Math.min(...ys) : 0;
  const C = (q) => [R5(q[0] - ox), R5(q[1] - oy)];
  const p = emptyPlan(); if (isFinite(tExt)) p.def.t = Math.round(Math.min(40, Math.max(8, tExt)));
  for (const s of segs) { const a = C(s.a), b = C(s.b); if (dist(a, b) >= 10) addWall(p, a, b, { t: s.t }); }
  tidy(p);
  // 방 이름·바닥
  for (const r of ai.rooms || []) {
    const q = C([r.x * k, r.y * k]); const room = p.rooms.find((m) => inside(q, m.pts)); if (!room) continue;
    room.name = String(r.name || 'Room').slice(0, 40); room.floor = (FLOOR_OF.find(([re]) => re.test(room.name)) || [0, 'oak'])[1];
  }
  // 문·창: 구간 가운데에서 가장 가까운 벽 위
  const put = (o, kind) => {
    const a = C([o.x1 * k, o.y1 * k]), b = C([o.x2 * k, o.y2 * k]), m = mul(add(a, b), 0.5), w = dist(a, b);
    const hit = wallAt(p, m, 30); if (!hit || w < 40) return;
    let type = kind === 'window' ? (w > 150 ? 'window_wide' : 'window') : { swing: 'door', double: 'door_double', sliding: 'door_slide', opening: 'door_open' }[o.kind] || 'door';
    const d = OPENINGS[type]; const op = { id: uid(), wall: hit.w.id, kind: d.kind, type, at: hit.t, w: Math.round(Math.min(400, w)), h: d.h, s: d.s, flip: false, hinge: false, c: d.c };
    if (type === 'door' && op.w > 120) { op.type = 'door_double'; }
    clampOpen(p, op); if (!p.opens.some((x) => x.wall === op.wall && Math.abs(x.at - op.at) * dist(hit.w.a, hit.w.b) < (x.w + op.w) / 2)) p.opens.push(op);
  };
  for (const o of ai.doors || []) put(o, 'door');
  for (const o of ai.windows || []) put(o, 'window');
  syncRooms(p);
  return { plan: p, bg: { x: -ox, y: -oy, w: image.width * k }, k };
}
function inside(q, pts) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
