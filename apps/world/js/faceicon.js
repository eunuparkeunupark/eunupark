// 사람 얼굴 아이콘(미니맵·왼쪽 위 접속자 목록·파티 칸 공용). 앞에서 본 머리: 피부 얼굴 + 그 사람의 머리 모양·머리색·수염.
// 동그란 판(옅은 회색) + 테두리(ring: 보통 겉옷 색, 나는 흰색, 파티원은 초록) 안에 그리고, 똥머리·포니테일·뾰족머리처럼 튀어나온 것은 판 밖으로.
// 한 번 그린 아이콘은 look·크기·테두리마다 작은 캔버스로 캐시.
import { decode, defaultLook, HAIRS, HAIR_COLORS, FRINGES, LENGTHS, topColor } from './look.js';

const SKIN = '#f2c9a0', BG = '#dfe5ea', EYE = '#16181d';
export const PARTY_RING = '#2ecc71';

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
// 점들을 부드럽게 잇는 경로(중점 2차 곡선). 같은 점을 두 번 넣으면 뾰족한 모서리
function smooth(c, pts) {
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], [nx, ny] = pts[i + 1]; c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); }
  const l = pts[pts.length - 1]; c.lineTo(l[0], l[1]);
}

// 얼굴 창(머리카락이 덮지 않는 곳)의 위 가장자리: 왼쪽 → 오른쪽, 단위 = 머리 반지름(가운데 0,0, 아래 +y)
const W = 0.84;
const TOPS = {
  flat: (fy, w = W) => [[-w, 2], [-w, fy + 0.18], [-w + 0.06, fy], [w - 0.06, fy], [w, fy + 0.18], [w, 2]],
  arch: (fy, w = W) => [[-w, 2], [-w, fy + 0.45], [-0.45, fy + 0.08], [0, fy], [0, fy], [0.45, fy + 0.08], [w, fy + 0.45], [w, 2]],   // 가운데 가르마
  slant: (a, b, w = W) => [[-w, 2], [-w, a + 0.12], [-w + 0.1, a], [w - 0.1, b], [w, b + 0.12], [w, 2]],                             // 옆가르마로 비스듬히
  mussel: (w = W) => [[-w, 2], [-w, -0.2], [-0.55, -0.12], [-0.22, -0.2], [0, -0.55], [0, -0.55], [0.22, -0.2], [0.55, -0.12], [w, -0.2], [w, 2]], // 두 덩이 + 가운데 V 골
  zig: (fy, w = W) => { const p = [[-w, 2], [-w, fy + 0.2]]; for (let i = 0; i <= 6; i++) { const x = -w + 0.1 + i * ((2 * w - 0.2) / 6); p.push([x, fy + (i % 2 ? 0.16 : 0)], [x, fy + (i % 2 ? 0.16 : 0)]); } p.push([w, fy + 0.2], [w, 2]); return p; },
};

// 스타일 → 그림 설명. crown: 머리통을 덮는 반지름, top: 얼굴 창 위 가장자리, bot: 옆머리가 내려오는 깊이(얼굴 앞),
// back: 얼굴 뒤로 내려오는 머리 길이(null = 없음), extra: 튀어나온 것들
function spec(L) {
  const k = HAIRS[L.hs]?.k || 'bald', fr = FRINGES[L.fr]?.k, long = LENGTHS[L.ln]?.k === 'long';
  const fringe = () => (fr === 'mussel' ? TOPS.mussel() : fr === 'three' ? TOPS.flat(-0.55) : TOPS.flat(-0.72, 0.8));
  const three = fr === 'three' ? ['three'] : [];
  switch (k) {
    case 'bald': return null;
    case 'buzz': return { crown: 1.03, top: TOPS.flat(-0.58, 0.88), bot: 0.05 };
    case 'curly': return { crown: 1.0, top: TOPS.flat(-0.42), bot: 0.3, extra: ['curls'] };
    case 'slick': return { crown: 1.08, top: TOPS.flat(-0.66), bot: 0.1, extra: ['pomp'] };
    case 'part': return { crown: 1.07, top: TOPS.slant(-0.6, -0.36), bot: 0.15, extra: ['part'] };
    case 'spiky': return { crown: 1.0, top: TOPS.flat(-0.52, 0.86), bot: 0.05, extra: ['spikes'] };
    case 'straight': return { crown: 1.07, top: fringe(), bot: long ? 2 : 0.85, back: long ? 2 : 0.85, extra: three };
    case 'bun': return { crown: 1.05, top: fringe(), bot: long ? 2 : 0.1, back: long ? 2 : null, extra: ['bun', ...three] };
    case 'pony': return { crown: 1.05, top: fringe(), bot: 0.2, extra: [long ? 'ponyL' : 'pony', ...three] };
    case 'lib:dandy': return { crown: 1.08, top: TOPS.slant(-0.28, -0.5), bot: 0.25 };
    case 'lib:mush': return { crown: 1.12, top: TOPS.flat(-0.18, 0.9), bot: 0.1 };
    case 'lib:wolf': return { crown: 1.08, top: TOPS.zig(-0.3), bot: 0.95, back: 1.0, jag: true };
    case 'lib:shag': return { crown: 1.1, top: TOPS.zig(-0.28), bot: 0.8, back: 0.9, jag: true };
    case 'lib:bob': return { crown: 1.1, top: TOPS.flat(-0.3, 0.86), bot: 0.75, back: 0.75 };
    case 'lib:midbang': return { crown: 1.08, top: TOPS.flat(-0.22, 0.82), bot: 1.1, back: 1.15 };
    case 'lib:longside': return { crown: 1.08, top: TOPS.slant(-0.62, -0.12, 0.8), bot: 2, back: 2 };
    case 'lib:hime': return { crown: 1.08, top: TOPS.flat(-0.24, 0.66), bot: 2, back: 2, extra: ['hime'] };
    case 'lib:fullbang': return { crown: 1.08, top: TOPS.flat(-0.16, 0.8), bot: 2, back: 2 };
    case 'lib:wave': return { crown: 1.08, top: TOPS.arch(-0.62, 0.8), bot: 2, back: 2, wavy: true };
    case 'lib:curllong': return { crown: 1.12, top: TOPS.arch(-0.6, 0.78), bot: 2, back: 2, wavy: true, extra: ['curlsS'] };
    case 'lib:curlmid': return { crown: 1.12, top: TOPS.arch(-0.55, 0.8), bot: 1.0, back: 1.05, wavy: true, extra: ['curlsS'] };
    case 'lib:hipony': return { crown: 1.04, top: TOPS.flat(-0.66, 0.84), bot: 0.1, extra: ['hipony'] };
    case 'lib:bangpony': return { crown: 1.05, top: TOPS.flat(-0.25, 0.84), bot: 0.25, extra: ['pony'] };
    case 'lib:twinwave': return { crown: 1.05, top: TOPS.arch(-0.6, 0.82), bot: 0.3, extra: ['twinL', 'twinR'] };
    case 'lib:twinbun': return { crown: 1.05, top: TOPS.arch(-0.6, 0.84), bot: 0.15, extra: ['bunL', 'bunR'] };
    case 'lib:topbun': return { crown: 1.04, top: TOPS.flat(-0.64, 0.84), bot: 0.1, extra: ['bun'] };
    case 'lib:braids': return { crown: 1.05, top: TOPS.arch(-0.6, 0.84), bot: 0.3, extra: ['braidL', 'braidR'] };
    case 'lib:sidebraid': return { crown: 1.06, top: TOPS.slant(-0.6, -0.3, 0.84), bot: 0.3, extra: ['braidR'] };
    default: return { crown: 1.06, top: TOPS.flat(-0.45), bot: 0.3 };
  }
}

// 그리기(머리 반지름 1 단위로 변환된 상태에서). lw = 1px 굵기
function paint(c, L, ring, ringW, lw) {
  const hc = HAIR_COLORS[L.hc] || '#452A0D', dark = shade(hc, hc === '#000000' ? 1 : 0.7), lite = hc === '#000000' ? '#3a3a3e' : shade(hc, 1.18);
  const S = spec(L), ex = new Set(S?.extra || []), D = 1.36; // D = 판 반지름
  const fillH = (f) => { c.beginPath(); f(); c.fillStyle = hc; c.fill(); c.lineWidth = lw * 0.9; c.strokeStyle = dark; c.stroke(); };
  const disc = (x, y, r) => c.arc(x, y, r, 0, Math.PI * 2);
  // 1. 판 + 테두리
  c.beginPath(); disc(0, -0.08, D); c.fillStyle = BG; c.fill();
  if (ring) { c.lineWidth = ringW; c.strokeStyle = ring; c.beginPath(); disc(0, -0.08, D - ringW / 2); c.stroke(); }
  // 2. 뒤로 튀어나온 것(얼굴 뒤): 똥머리·포니테일·양갈래·땋은머리
  const tail = (sx, x0, y0, len, w, wavy) => fillH(() => { // 머리 옆에서 아래로 늘어진 꼬리
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8, y = y0 + t * len, ww = w * (1 - t * 0.55) + (wavy ? Math.sin(t * 9) * 0.06 : 0); pts.push([x0 + sx * ww, y]); }
    c.moveTo(x0, y0); for (const p of pts) c.lineTo(p[0], p[1]); for (let i = 8; i >= 0; i--) { const t = i / 8; c.lineTo(x0 - sx * w * 0.35 * (1 - t), y0 + t * len); } c.closePath();
  });
  if (ex.has('pony')) tail(1, 0.78, -0.35, 0.9, 0.42, false);
  if (ex.has('ponyL')) tail(1, 0.8, -0.35, 1.35, 0.42, false);
  if (ex.has('hipony')) fillH(() => { c.moveTo(0.3, -1.0); c.quadraticCurveTo(1.25, -1.45, 1.18, -0.2); c.quadraticCurveTo(1.05, 0.5, 0.95, 0.7); c.quadraticCurveTo(0.8, -0.3, 0.35, -0.75); c.closePath(); });
  if (ex.has('twinL')) tail(-1, -0.85, -0.3, 1.3, 0.42, true);
  if (ex.has('twinR')) tail(1, 0.85, -0.3, 1.3, 0.42, true);
  for (const [k, sx] of [['braidL', -1], ['braidR', 1]]) if (ex.has(k)) for (let i = 0; i < 5; i++) fillH(() => disc(sx * (0.9 + i * 0.02), 0.05 + i * 0.26, 0.17 - i * 0.012));
  if (ex.has('bun')) fillH(() => disc(0, -1.12, 0.38));
  if (ex.has('bunL')) fillH(() => disc(-0.78, -0.92, 0.3));
  if (ex.has('bunR')) fillH(() => disc(0.78, -0.92, 0.3));
  // 3. 얼굴 뒤로 내려오는 머리(판 안으로만)
  if (S && S.back != null) {
    c.save(); c.beginPath(); disc(0, -0.08, D - (ring ? ringW : 0)); c.clip();
    const yb = Math.min(S.back, 1.6), w = S.crown + (S.back > 1.2 ? 0.24 : 0.08);
    fillH(() => {
      c.moveTo(-w, -0.2); c.lineTo(-w - (S.wavy ? 0.08 : 0.02), yb);
      if (S.jag) { for (let i = 0; i <= 6; i++) c.lineTo(-w + (i / 6) * 2 * w, yb - (i % 2 ? 0.18 : 0)); }
      else if (S.wavy) { for (let i = 0; i <= 8; i++) c.lineTo(-w + (i / 8) * 2 * w, yb - Math.abs(Math.sin(i * 1.3)) * 0.12); }
      else c.quadraticCurveTo(0, yb + 0.15, w + 0.02, yb);
      c.lineTo(w, -0.2); c.closePath();
    });
    c.restore();
  }
  // 4. 얼굴
  c.beginPath(); disc(0, 0, 1); c.fillStyle = SKIN; c.fill(); c.lineWidth = lw * 0.8; c.strokeStyle = 'rgba(120,80,50,.35)'; c.stroke();
  // 5. 앞 머리: (머리통 원 ∩ 옆머리 깊이) − 얼굴 창
  if (S) {
    c.save(); c.beginPath(); c.rect(-3, -3, 6, 3 + S.bot); c.clip(); c.beginPath(); disc(0, 0, S.crown); c.clip();
    c.beginPath(); disc(0, 0, S.crown); smooth(c, S.top); c.closePath();
    c.fillStyle = hc; c.fill('evenodd'); c.lineWidth = lw * 0.9; c.strokeStyle = dark; c.stroke();
    c.restore();
    // 윤기 한 줄
    c.beginPath(); c.arc(0, 0, S.crown * 0.8, -Math.PI * 0.78, -Math.PI * 0.6); c.lineWidth = lw * 1.4; c.strokeStyle = lite; c.lineCap = 'round'; c.stroke();
  }
  if (ex.has('pomp')) fillH(() => c.ellipse(0.05, -0.92, 0.72, 0.3, -0.1, 0, Math.PI * 2));
  if (ex.has('part')) { c.beginPath(); c.moveTo(-0.38, -1.0); c.quadraticCurveTo(-0.32, -0.8, -0.42, -0.6); c.lineWidth = lw; c.strokeStyle = dark; c.stroke(); }
  if (ex.has('spikes')) {
    for (let i = 0; i < 9; i++) { const a = Math.PI * (1.08 + i * 0.105), b = 0.17; fillH(() => { c.moveTo(Math.cos(a - b) * 0.92, Math.sin(a - b) * 0.92); c.lineTo(Math.cos(a) * 1.42, Math.sin(a) * 1.42); c.lineTo(Math.cos(a + b) * 0.92, Math.sin(a + b) * 0.92); c.closePath(); }); }
    for (const sx of [-1, 0, 1]) fillH(() => { c.moveTo(sx * 0.3 - 0.13, -0.6); c.lineTo(sx * 0.3 + sx * 0.08, -0.3); c.lineTo(sx * 0.3 + 0.13, -0.6); c.closePath(); });
  }
  if (ex.has('three')) for (const sx of [-1, 0, 1]) fillH(() => { c.moveTo(sx * 0.32 - 0.16, -0.6); c.lineTo(sx * 0.32 + sx * 0.1, -0.22); c.lineTo(sx * 0.32 + 0.16, -0.6); c.closePath(); });
  if (ex.has('hime')) for (const sx of [-1, 1]) fillH(() => c.rect(sx * 0.82 - 0.15, -0.3, 0.3, 1.0));
  if (ex.has('curls') || ex.has('curlsS')) {
    const big = ex.has('curls'), n = big ? 11 : 9, rr = big ? 0.33 : 0.24, R0 = big ? 1.0 : 1.04;
    for (let i = 0; i < n; i++) { const a = Math.PI * (big ? 0.88 : 0.95) + (i / (n - 1)) * Math.PI * (big ? 1.24 : 1.1); const x = Math.cos(a) * R0, y = Math.sin(a) * R0;
      fillH(() => disc(x, y, rr)); c.beginPath(); disc(x - rr * 0.3, y - rr * 0.3, rr * 0.35); c.fillStyle = lite; c.fill(); }
  }
  // 6. 눈(검은 점 + 흰 반짝)
  for (const sx of [-1, 1]) {
    c.beginPath(); disc(sx * 0.36, 0.14, 0.13); c.fillStyle = EYE; c.fill();
    c.beginPath(); disc(sx * 0.36 + 0.04, 0.1, 0.045); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill();
  }
  // 7. 수염(머리색)
  if (L.bd) {
    c.fillStyle = hc;
    if (L.bd === 3) { c.beginPath(); c.arc(0, 0, 1.0, Math.PI * 0.08, Math.PI * 0.92); c.ellipse(0, 0.3, 0.62, 0.5, 0, Math.PI * 0.95, Math.PI * 0.05, true); c.closePath(); c.fill(); }
    c.beginPath(); c.moveTo(-0.34, 0.58); c.quadraticCurveTo(0, 0.4, 0.34, 0.58); c.quadraticCurveTo(0, 0.5, -0.34, 0.58); c.lineWidth = Math.max(lw * 1.6, 0.09); c.strokeStyle = hc; c.lineCap = 'round'; c.stroke();
    if (L.bd === 2) { c.beginPath(); c.moveTo(-0.14, 0.82); c.lineTo(0.14, 0.82); c.lineTo(0, 1.04); c.closePath(); c.fill(); }
  }
}

const cache = new Map();
// 아이콘 캔버스(캐시). size = 판 반지름(px)
function icon(look, uid, size, ring, ringPx) {
  const key = `${look}|${look ? '' : uid}|${size.toFixed(1)}|${ring}|${ringPx}`;
  let cv = cache.get(key); if (cv) return cv;
  const L = decode(look) || defaultLook(uid || ''), PAD = 1.9, n = Math.ceil(size * PAD * 2);
  cv = document.createElement('canvas'); cv.width = cv.height = n;
  const c = cv.getContext('2d'), hr = size / 1.36; // 머리 반지름(px)
  c.translate(n / 2, n / 2 + 0.08 * hr); c.scale(hr, hr); c.lineJoin = 'round';
  paint(c, L, ring, ringPx / hr, 1 / hr);
  if (cache.size > 400) cache.clear();
  cache.set(key, cv); return cv;
}
// ctx 의 (x, y) 를 가운데로, 판 반지름 size(px). opts.ring 테두리 색(없으면 겉옷 색, false 면 없음), opts.ringW 굵기(px)
export function drawHead(ctx, x, y, size, look, uid, opts = {}) {
  const L = decode(look) || defaultLook(uid || ''), ring = opts.ring === false ? '' : (opts.ring || topColor(L));
  const cv = icon(look || '', uid, size, ring, opts.ringW || Math.max(1.5, size * 0.14));
  ctx.drawImage(cv, Math.round(x - cv.width / 2), Math.round(y - cv.height / 2));
  return topColor(L);
}
// 캔버스 하나를 통째로 아이콘으로(접속자 목록·파티 칸). 캔버스 크기 = CSS 크기 × dpr 로 맞춰 둔다
export function paintHead(cv, look, uid, opts = {}) {
  const css = opts.css || cv.clientWidth || 22, dpr = Math.min(2, devicePixelRatio || 1), n = Math.round(css * dpr);
  if (cv.width !== n) { cv.width = cv.height = n; }
  const c = cv.getContext('2d'); c.clearRect(0, 0, n, n);
  return drawHead(c, n / 2, n / 2, n / 2 / (opts.pad || 1.15), look, uid, { ...opts, ringW: (opts.ringW || 2) * dpr });
}
