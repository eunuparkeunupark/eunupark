// EP World 가운데 공원(울타리 안)을 비스듬히 내려다본 2D(3/4 시점) 컬러 지도로 그린다.
// 배치는 data/park.json(EP World 3D 맵에서 tools/export-park.cjs 로 뽑은 값, 단위 m, 북쪽 = -z)을 그대로 쓴다.
// 화면: 바닥은 세로로 K 만큼 눌러(기울어 보이게) 칸(타일)에 한 번 그려 두고, 높이가 있는 것(나무·가스등·벤치·울타리…)은
// 앞모습 그림(sprite)으로 세워 캐릭터와 앞뒤(z) 순서대로 섞어 그린다(main.js).
// 좌표: 1m = S px, 공원 바깥으로 PAD m 만큼 인도. main.js 의 x·z(px) ↔ 공원 m 은 toM/toPx, 화면 y = z(px) × K.
export const S = 20;      // 1m = 20px
export const K = 0.72;    // 바닥 세로 눌림(비스듬히 내려다봄)
export const HK = 1.25;          // 높이 1m 가 화면에서 몇 m 로 보이나(캐릭터와 어울리게 조금 크게)
const PAD = 4;            // 울타리 밖 인도 폭(m)
const BODY_R = 0.35;      // 사람 몸 반지름(m, 부딪힘)

// 결정적 난수(지도 장식이 늘 같게)
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const seedOf = (x, z) => (Math.round(x * 131 + z * 71) & 0xffff) | 1;
const TREE = { // 수관 색: [바탕, 밝은 쪽, 어두운 쪽]
  elm: ['#4f8a3a', '#78b356', '#34652a'], oak: ['#3f7a30', '#62a148', '#2b5a22'], round: ['#5c9a3e', '#82bf5c', '#437a2c'],
  pine: ['#2f5e34', '#4a7f4a', '#21452a'], birch: ['#7fae4c', '#a6cf70', '#5f8c38'], poplar: ['#5a8f3a', '#7fb456', '#42702b'],
  maple: ['#d0662f', '#ee9250', '#a3471f'], cherry: ['#f0a8c4', '#fcd0e0', '#d385a5'],
};
const TOPS = { // EP World map.js 의 잎 범위(k=1 기준): 반지름·잎 아래·꼭대기 높이(m)
  pine: { r: 2.0, bot: 1.1, top: 6.5 }, elm: { r: 3.4, bot: 4.0, top: 8 }, oak: { r: 3.6, bot: 3.0, top: 6.6 }, round: { r: 2.3, bot: 2.0, top: 5.3 },
  birch: { r: 1.6, bot: 2.8, top: 7.2 }, poplar: { r: 1.2, bot: 1.4, top: 8.2 }, maple: { r: 2.6, bot: 2.4, top: 6.2 }, cherry: { r: 2.6, bot: 2.0, top: 5.0 },
};

// 색 밝기 바꾸기(#rrggbb × f)
const shadeCache = new Map();
function shade(hex, f) {
  const key = hex + f.toFixed(2); let v = shadeCache.get(key); if (v) return v;
  const n = parseInt(hex.slice(1), 16), c = (s) => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  v = `rgb(${c(16)},${c(8)},${c(0)})`; shadeCache.set(key, v); return v;
}

export function createPark(D) {
  const P = D.park;
  const MAP_W = (P.x1 - P.x0 + PAD * 2) * S, MAP_H = (P.z1 - P.z0 + PAD * 2) * S;
  const toPx = (x, z) => ({ x: (x - P.x0 + PAD) * S, z: (z - P.z0 + PAD) * S });
  const toM = (x, z) => ({ x: x / S + P.x0 - PAD, z: z / S + P.z0 - PAD });

  // ── 바닥 무늬(작은 캔버스를 반복) ──
  const pat = (n, draw) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); return c; };
  const grassC = pat(256, (x, n) => {
    x.fillStyle = '#6aa84a'; x.fillRect(0, 0, n, n);
    const r = rng(5);
    for (let i = 0; i < 40; i++) { const cx = r() * n, cy = r() * n, rr = 20 + r() * 50, gr = x.createRadialGradient(cx, cy, 0, cx, cy, rr), c = r() < 0.5 ? '120,180,80' : '70,130,50';
      gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`); x.fillStyle = gr;
      for (const ax of [-n, 0, n]) for (const az of [-n, 0, n]) { x.save(); x.translate(ax, az); x.fillRect(cx - rr, cy - rr, rr * 2, rr * 2); x.restore(); } } // 가장자리를 넘는 얼룩은 반대편에도(이음매 없이)
    for (let i = 0; i < 2600; i++) { const v = r(); x.fillStyle = v < 0.5 ? 'rgba(60,110,40,.35)' : 'rgba(150,200,100,.35)'; x.fillRect(r() * n, r() * n, 1.5, 1.5); }
  });
  const walkC = pat(128, (x, n) => { // 인도 보도블록
    x.fillStyle = '#d8d4cc'; x.fillRect(0, 0, n, n); x.strokeStyle = 'rgba(0,0,0,.08)'; x.lineWidth = 2;
    for (let i = 0; i <= n; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, n); x.moveTo(0, i); x.lineTo(n, i); x.stroke(); }
  });
  const brickC = pat(128, (x, n) => { // 책상 광장 헤링본 벽돌
    x.fillStyle = '#b8694c'; x.fillRect(0, 0, n, n); const r = rng(9);
    for (let i = -n; i < n * 2; i += 16) for (let j = -n; j < n * 2; j += 16) {
      x.fillStyle = `hsl(${12 + r() * 8},${38 + r() * 12}%,${44 + r() * 10}%)`;
      x.save(); x.translate(i, j); x.rotate(((i + j) / 16) % 2 ? Math.PI / 4 : -Math.PI / 4); x.fillRect(-7, -3, 14, 6); x.restore();
    }
  });
  let pats = null; // 패턴은 그릴 컨텍스트에서 만든다(1m 당 무늬 크기를 맞춤)
  const mkPat = (g, c, meters) => { const p = g.createPattern(c, 'repeat'); p.setTransform(new DOMMatrix().scale(meters / c.width)); return p; };

  // ── 바닥을 칸(타일)으로 나눠 한 번 그려 둔다 ──
  // 칸 크기 CH m(세로는 화면에서 CH×K), 화면 배율(m 당 화면 px)이 바뀌면 다시 그림. 오래 안 본 칸은 버린다.
  const CH = 24, tiles = new Map(); let tileScale = 0;
  function tile(i, j, sc) {
    const key = i + ',' + j; let t = tiles.get(key);
    if (t) { t.used = performance.now(); return t.c; }
    const c = document.createElement('canvas'); c.width = Math.ceil(CH * sc); c.height = Math.ceil(CH * sc * K);
    const x = c.getContext('2d');
    const x0 = P.x0 - PAD + i * CH, z0 = P.z0 - PAD + j * CH;
    x.setTransform(sc, 0, 0, sc * K, -x0 * sc, -z0 * sc * K);
    drawGround(x, x0, z0, x0 + CH, z0 + CH);
    tiles.set(key, t = { c, used: performance.now() });
    if (tiles.size > 60) { const old = [...tiles.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, 20); for (const [k] of old) tiles.delete(k); }
    return c;
  }

  // ── 바닥 그리기 도구(단위 m, 위에서 본 평면: 타일 변환이 세로를 누름) ──
  const circle = (g, x, z, r, fill) => { g.beginPath(); g.arc(x, z, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
  const near = (x, z, r, b) => x + r > b[0] && x - r < b[2] && z + r > b[1] && z - r < b[3];
  function rot(g, x, z, ry, fn) { g.save(); g.translate(x, z); g.rotate(-ry); fn(); g.restore(); } // 3D 의 rotation.y = ry 와 같은 방향
  function label(g, x, z, t, size = 1.6, col = 'rgba(255,255,255,.85)') { // 글자는 눌리지 않게 세로를 되돌림
    g.save(); g.translate(x, z); g.scale(1, 1 / K);
    g.font = `700 ${size}px Inter, "Asta Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = size * 0.22; g.strokeStyle = 'rgba(0,0,0,.25)'; g.strokeText(t, 0, 0); g.fillStyle = col; g.fillText(t, 0, 0); g.restore();
  }
  const polyPath = (g, pts) => { g.beginPath(); pts.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); };
  function rrect(g, x, z, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, z, w, h, r) : g.rect(x, z, w, h); }
  const SHADOW = 'rgba(20,40,10,.22)';

  const byK = (k) => D.colliders.filter((c) => c.k === k);
  const LIST = { // 종류별로 나눠 둔 소품
    hedge: byK('hedge'), shrub: byK('shrub'), rock: byK('rock'), urn: byK('urn'), rack: byK('rack'),
    small: D.colliders.filter((c) => ['bollard', 'trash', 'drink', 'board', 'sign'].includes(c.k)),
    planter: D.colliders.filter((c) => !c.k && Math.abs(c.r - 0.8) < 0.01), // 분수 광장 둘레 돌 화분
    flood: D.colliders.filter((c) => !c.k && Math.abs(c.r - 0.5) < 0.01),  // 코트·콘서트 조명탑
  };
  const lily = (() => { const r = rng(21), out = []; while (out.length < 16) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.8; out.push([D.pond.x + Math.cos(a) * D.pond.rx * d, D.pond.z + Math.sin(a) * D.pond.rz * d, 0.5 + r() * 0.5, r() * 6]); } return out; })();
  // 울타리 문 기둥 자리
  const gatePosts = []; for (const [gx, gz] of D.gates) { const ax = gz === P.z0 || gz === P.z1; for (const s of [-1, 1]) gatePosts.push([gx + (ax ? s * 2.2 : 0), gz + (ax ? 0 : s * 2.2)]); }

  function drawGround(g, bx0, bz0, bx1, bz1) {
    const B = [bx0, bz0, bx1, bz1];
    if (!pats) pats = { grass: mkPat(g, grassC, 12), walk: mkPat(g, walkC, 4), brick: mkPat(g, brickC, 3) };
    // 인도 + 잔디
    g.fillStyle = pats.walk; g.fillRect(bx0, bz0, bx1 - bx0, bz1 - bz0);
    g.fillStyle = '#c3bdb2'; g.fillRect(P.x0 - 0.6, P.z0 - 0.6, P.x1 - P.x0 + 1.2, P.z1 - P.z0 + 1.2); // 연석
    g.fillStyle = pats.grass; g.fillRect(P.x0, P.z0, P.x1 - P.x0, P.z1 - P.z0);
    // 스포츠 구역 바닥
    const SP = D.sports; g.fillStyle = '#c9c4b8'; g.fillRect(82.4, SP.z0, SP.x1 - 82.4, SP.z1 - SP.z0);
    // 둘레길(자전거 길)
    { const L = D.loop; g.lineWidth = L.w; g.strokeStyle = '#d3c6ac'; rrect(g, -L.x, -L.z, L.x * 2, L.z * 2, L.r); g.stroke();
      g.lineWidth = 0.08; g.strokeStyle = 'rgba(255,255,255,.55)'; g.setLineDash([1.2, 1.2]); rrect(g, -L.x, -L.z, L.x * 2, L.z * 2, L.r); g.stroke(); g.setLineDash([]); }
    // 길: 경계석 + 판석
    g.lineJoin = g.lineCap = 'round';
    for (const p of D.paths) { g.beginPath(); p.pts.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.lineWidth = p.w + 0.32; g.strokeStyle = '#b8b1a4'; g.stroke(); }
    for (const p of D.paths) { g.beginPath(); p.pts.forEach(([x, z], k) => (k ? g.lineTo(x, z) : g.moveTo(x, z))); g.lineWidth = p.w; g.strokeStyle = '#e3d6bd'; g.stroke();
      g.lineWidth = p.w * 0.55; g.strokeStyle = 'rgba(255,255,255,.12)'; g.stroke(); }
    // 분수 광장: 동심원 화강암(분수 자체는 세운 그림)
    { const q = D.plaza; circle(g, q.x, q.z, q.r + 0.2, '#b8b1a4'); circle(g, q.x, q.z, q.r, '#e2dccf');
      g.strokeStyle = 'rgba(120,110,95,.28)'; g.lineWidth = 0.06;
      for (let r = 1.2; r < q.r; r += 1.2) { g.beginPath(); g.arc(q.x, q.z, r, 0, Math.PI * 2); g.stroke(); }
      for (let a = 0; a < 32; a++) { const t = (a / 32) * Math.PI * 2; g.beginPath(); g.moveTo(q.x + Math.cos(t) * 5, q.z + Math.sin(t) * 5); g.lineTo(q.x + Math.cos(t) * q.r, q.z + Math.sin(t) * q.r); g.stroke(); }
      const f = D.fountain; circle(g, f.x + 0.5, f.z + 0.6, f.rim + 0.15, 'rgba(0,0,0,.14)');
    }
    // 책상 광장: 벽돌 원 + 책상 밑 화강암 원판(책상은 세운 그림)
    { const q = D.deskArea; circle(g, q.x, q.z, q.r + 0.2, '#9b5a42'); g.beginPath(); g.arc(q.x, q.z, q.r, 0, Math.PI * 2); g.fillStyle = pats.brick; g.fill();
      for (const d of D.desks) circle(g, d.x, d.z, 2.6, '#d7d0c2');
      for (const d of D.desks) circle(g, d.x + 0.35, d.z + 0.4, 1.1, 'rgba(0,0,0,.16)');
    }
    // 연못: 진흙 테두리 → 돌 → 물(가장자리 얕고 밝게)
    { const q = D.pond; g.beginPath(); g.ellipse(q.x, q.z, q.rx + q.rim, q.rz + q.rim, 0, 0, Math.PI * 2); g.fillStyle = '#a49c90'; g.fill();
      const r = rng(31); for (let a = 0; a < 140; a++) { const t = (a / 140) * Math.PI * 2, k = 1 + (q.rim * 0.5) / Math.min(q.rx, q.rz); circle(g, q.x + Math.cos(t) * q.rx * k, q.z + Math.sin(t) * q.rz * k, 0.3 + r() * 0.25, ['#8f897f', '#b3ada2', '#9d978c'][a % 3]); }
      g.save(); g.beginPath(); g.ellipse(q.x, q.z, q.rx, q.rz, 0, 0, Math.PI * 2); g.clip();
      g.translate(q.x, q.z); g.scale(1, q.rz / q.rx); const w = g.createRadialGradient(0, 0, 0, 0, 0, q.rx); w.addColorStop(0, '#2f6f9e'); w.addColorStop(0.75, '#4b94c2'); w.addColorStop(1, '#7cc0de');
      g.fillStyle = w; g.fillRect(-q.rx, -q.rx, q.rx * 2, q.rx * 2); g.restore();
      // 북쪽 물가 안쪽 돌벽 그림자(물이 돌 테두리보다 낮아 보이게)
      g.save(); g.beginPath(); g.ellipse(q.x, q.z, q.rx, q.rz, 0, 0, Math.PI * 2); g.clip(); g.beginPath(); g.ellipse(q.x, q.z - 0.7, q.rx + 0.2, q.rz + 0.2, 0, Math.PI, 0); g.lineWidth = 1.2; g.strokeStyle = 'rgba(20,50,80,.25)'; g.stroke(); g.restore();
      for (const [x, z, s, a] of lily) { g.beginPath(); g.moveTo(x, z); g.arc(x, z, s, a, a + Math.PI * 1.75); g.closePath(); g.fillStyle = '#4f9a3c'; g.fill(); if (s > 0.85) circle(g, x + 0.1, z - 0.1, 0.18, '#f4a6c6'); }
    }
    // 코트 바닥: 농구(회색·흰 줄)·배드민턴(초록)·복싱 링 그림자·풋살(초록 잔디). 펜스·골대·링은 세운 그림
    { const C = D.court, f = C.fence;
      g.fillStyle = '#5c5c5c'; g.fillRect(f.x0, f.z0, f.x1 - f.x0, f.z1 - f.z0); g.fillStyle = '#6b6b6b'; g.fillRect(C.x - C.w / 2, C.z - C.l / 2, C.w, C.l);
      g.strokeStyle = '#fff'; g.lineWidth = 0.06; g.strokeRect(C.x - C.w / 2, C.z - C.l / 2, C.w, C.l);
      g.beginPath(); g.moveTo(C.x - C.w / 2, C.z); g.lineTo(C.x + C.w / 2, C.z); g.stroke(); g.beginPath(); g.arc(C.x, C.z, 1.8, 0, Math.PI * 2); g.stroke();
      for (const h of C.hoops) { const s = Math.sign(h.z - C.z); g.beginPath(); g.arc(h.x, h.z, C.arc, s > 0 ? Math.PI : 0, s > 0 ? 2 * Math.PI : Math.PI); g.stroke();
        g.strokeRect(h.x - 1.8, s > 0 ? h.z - 3.4 : h.z - 1.2, 3.6, 4.6); }
      const b = D.badminton, bf = b.fence; g.fillStyle = '#4f8a5b'; g.fillRect(bf.x0, bf.z0, bf.x1 - bf.x0, bf.z1 - bf.z0); g.fillStyle = '#3f7d50'; g.fillRect(b.x - b.w / 2 - 0.4, b.z - b.l / 2 - 0.4, b.w + 0.8, b.l + 0.8);
      g.strokeStyle = '#fff'; g.lineWidth = 0.05; g.strokeRect(b.x - b.w / 2, b.z - b.l / 2, b.w, b.l); g.beginPath(); g.moveTo(b.x - b.w / 2, b.z - 1.98); g.lineTo(b.x + b.w / 2, b.z - 1.98); g.moveTo(b.x - b.w / 2, b.z + 1.98); g.lineTo(b.x + b.w / 2, b.z + 1.98); g.moveTo(b.x, b.z - b.l / 2); g.lineTo(b.x, b.z - 1.98); g.moveTo(b.x, b.z + 1.98); g.lineTo(b.x, b.z + b.l / 2); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(b.x - b.w / 2 - 0.3, b.z, b.w + 0.6, 0.5); // 네트 그림자
      const rr = D.ring.rect; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(rr.x0 + 0.4, rr.z0 + 0.5, rr.x1 - rr.x0, rr.z1 - rr.z0);
      const F = D.futsal; g.fillStyle = '#3f8f4a'; g.fillRect(F.x - F.w / 2, F.z - F.l / 2, F.w, F.l);
      for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)'; g.fillRect(F.x - F.w / 2, F.z - F.l / 2 + (F.l / 10) * i, F.w, F.l / 10); }
      g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 0.08; g.strokeRect(F.x - F.w / 2 + 0.3, F.z - F.l / 2 + 0.3, F.w - 0.6, F.l - 0.6);
      g.beginPath(); g.moveTo(F.x - F.w / 2 + 0.3, F.z); g.lineTo(F.x + F.w / 2 - 0.3, F.z); g.stroke(); g.beginPath(); g.arc(F.x, F.z, 1.6, 0, Math.PI * 2); g.stroke();
      for (const s of [-1, 1]) { g.beginPath(); g.arc(F.x, F.z + s * (F.l / 2 - 0.3), 2.8, s > 0 ? Math.PI : 0, s > 0 ? 2 * Math.PI : Math.PI); g.stroke(); }
      for (const fr of [f, bf]) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(fr.x0, fr.z1, fr.x1 - fr.x0, 0.6); } // 펜스 그림자
    }
    // 콘서트 무대 그림자
    { const C = D.concert; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(C.x - C.w / 2 - 1.3, C.z - C.d / 2 + 0.3, C.w + 3.2, C.d + 0.4); }
    // 미니골프: 레인(초록 펠트 + 나무 테두리)·장애물·컵
    { const G = D.golf; g.fillStyle = 'rgba(60,110,40,.35)'; g.fillRect(G.x - G.w / 2, G.z - G.d / 2, G.w, G.d);
      for (const H of D.golfHoles) {
        polyPath(g, H.poly); g.lineWidth = 0.18; g.strokeStyle = '#8a5a35'; g.stroke(); g.fillStyle = '#3fa357'; g.fill();
        g.save(); polyPath(g, H.poly); g.clip(); g.lineWidth = 0.35; g.strokeStyle = 'rgba(0,0,0,.12)'; polyPath(g, H.poly); g.stroke(); g.restore();
        for (const o of H.obs) { polyPath(g, o); g.fillStyle = H.tunnel ? '#7d6a55' : '#8a5a35'; g.fill(); }
        circle(g, H.cup[0], H.cup[1], 0.12, '#111'); circle(g, H.tee[0], H.tee[1], 0.14, '#f4f4f4');
      }
      const s = D.golfStart; circle(g, s.x, s.z, s.r, 'rgba(70,190,90,.55)'); g.strokeStyle = '#2f8a44'; g.lineWidth = 0.08; g.beginPath(); g.arc(s.x, s.z, s.r, 0, Math.PI * 2); g.stroke();
    }
    // 꽃밭(낮아서 바닥에)
    for (const b of D.beds) { if (!near(b.x, b.z, b.r + 0.5, B)) continue; circle(g, b.x, b.z, b.r * 0.8, 'rgba(60,110,40,.45)');
      for (const [fx, fz, c] of b.f) { circle(g, b.x + fx, b.z + fz, 0.13, c); circle(g, b.x + fx, b.z + fz, 0.05, '#f6c431'); } }
    // 바위·자전거 거치대(낮은 것)
    for (const s of LIST.rock) if (near(s.x, s.z, 1, B)) { const r = rng(seedOf(s.x, s.z)); for (let k = 0; k < 3; k++) { const a = r() * 6.28, d = r() * 0.3, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, rr = 0.2 + r() * 0.2;
      circle(g, x + 0.08, z + 0.12, rr, 'rgba(0,0,0,.18)'); circle(g, x, z, rr, ['#9a958b', '#b3ada2', '#86817a'][k]); circle(g, x - rr * 0.3, z - rr * 0.3, rr * 0.45, 'rgba(255,255,255,.22)'); } }
    for (const s of LIST.rack) if (near(s.x, s.z, 1, B)) rot(g, s.x, s.z, s.ry || 0, () => { g.fillStyle = '#555a60'; for (const k of [-0.25, 0, 0.25]) g.fillRect(k - 0.03, -0.35, 0.06, 0.7); });
    // 세운 것들의 그림자(오른쪽 아래로)
    for (const l of D.lamps) if (near(l.x, l.z, 2, B)) { const gr = g.createRadialGradient(l.x, l.z, 0, l.x, l.z, 1.6); gr.addColorStop(0, 'rgba(255,230,150,.32)'); gr.addColorStop(1, 'rgba(255,230,150,0)'); circle(g, l.x, l.z, 1.6, gr); circle(g, l.x + 0.12, l.z + 0.12, 0.2, 'rgba(0,0,0,.2)'); }
    for (const b of D.benches) if (near(b.x, b.z, 1.6, B)) rot(g, b.x + 0.15, b.z + 0.2, b.ry, () => { g.fillStyle = 'rgba(0,0,0,.14)'; b.chair ? g.fillRect(-0.3, -0.3, 0.6, 0.6) : g.fillRect(-1.35, -0.45, 2.7, 0.75); });
    for (const h of LIST.hedge) if (near(h.x, h.z, 1.5, B)) rot(g, h.x + 0.3, h.z + 0.35, h.ry || 0, () => { g.fillStyle = 'rgba(0,0,0,.16)'; rrect(g, -0.35, -0.7, 0.7, 1.4, 0.25); g.fill(); });
    for (const s of [...LIST.shrub, ...LIST.urn, ...LIST.planter, ...LIST.small, ...LIST.flood]) if (near(s.x, s.z, 1.5, B)) circle(g, s.x + 0.2, s.z + 0.25, Math.max(0.2, s.r * 0.9), 'rgba(0,0,0,.15)');
    for (const s of D.swings) if (near(s.x, s.z, 3, B)) rot(g, s.x + 0.4, s.z + 0.5, s.ry, () => { g.fillStyle = 'rgba(0,0,0,.12)'; s.kind === 'swing' ? g.fillRect(-1.9, -0.6, 3.8, 1.2) : g.fillRect(-0.9, -0.5, 1.8, 1); });
    g.fillStyle = 'rgba(0,0,0,.18)'; for (const r of D.rects) if (r.tag === 'fence' && near((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, Math.max(r.x1 - r.x0, r.z1 - r.z0), B)) g.fillRect(r.x0 + 0.1, r.z0 + 0.15, r.x1 - r.x0, r.z1 - r.z0 + 0.15);
    for (const t of D.trees) { const r = Math.max(1, t.r * 0.9); if (!near(t.x, t.z, r + 2, B)) continue;
      circle(g, t.x + r * 0.35, t.z + r * 0.3, r, SHADOW); circle(g, t.x, t.z, 0.45, 'rgba(20,40,10,.18)'); }
    // 장소 이름
    for (const [x, z, t] of LABELS) if (near(x, z, 6, B)) label(g, x, z, t, 1.4);
  }
  const LABELS = [
    [D.plaza.x, D.plaza.z + D.plaza.r - 1.6, '분수 광장'], [D.pond.x, D.pond.z + 2.5, '연못'], [D.deskArea.x, D.deskArea.z + D.deskArea.r - 1.4, '책상 광장'],
    [D.court.x, D.court.z + 3, '농구장'], [D.badminton.x, D.badminton.z + 4, '배드민턴장'], [D.ring.x, D.ring.z + 4.6, '복싱장'], [D.futsal.x, D.futsal.z + 4, '풋살장'],
    [D.concert.x, D.concert.z + D.concert.d / 2 + 2, '콘서트장'], [D.golf.x, D.golf.z - D.golf.d / 2 - 1, '미니골프'],
  ];

  // 바닥: 화면에 보이는 칸을 붙인다. (ox, oy) = 화면 왼쪽 위의 맵 px(가로)·눌린 px(세로), sc = 공원 1m 당 기기 px
  function draw(g, ox, oy, vw, vh, zoom, dpr) {
    const sc = S * zoom * dpr;
    if (Math.abs(sc - tileScale) > 0.01) { tiles.clear(); sprCache.clear(); tileScale = sc; }
    const i0 = Math.floor(ox / S / CH), i1 = Math.floor((ox + vw) / S / CH);
    const j0 = Math.floor(oy / (S * K) / CH), j1 = Math.floor((oy + vh) / (S * K) / CH);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true;
    for (let i = Math.max(0, i0); i <= i1; i++) for (let j = Math.max(0, j0); j <= j1; j++) {
      const c = tile(i, j, sc), sx = Math.round((i * CH * S - ox) * zoom * dpr), sy = Math.round((j * CH * S * K - oy) * zoom * dpr);
      const ex = Math.round(((i + 1) * CH * S - ox) * zoom * dpr), ey = Math.round(((j + 1) * CH * S * K - oy) * zoom * dpr);
      g.drawImage(c, sx, sy, ex - sx + 1, ey - sy + 1);
    }
    g.restore();
  }

  // ── 세운 그림(sprite) ──
  // 그리는 좌표: 단위 m, 원점 = 그 물체의 바닥 기준점, 오른쪽 +x, 화면 아래 +y. 땅 위 (dx, dz) 높이 h → (dx, dz·K − h·HK)
  const pj = (dx, h, dz) => [dx, dz * K - h * HK];
  const rotP = (lx, lz, ry) => [lx * Math.cos(ry) + lz * Math.sin(ry), -lx * Math.sin(ry) + lz * Math.cos(ry)]; // 3D rotation.y
  function quad(g, pts, fill) { g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); }
  // 각기둥: 바닥 다각형(local lx,lz) 을 ry 로 돌려 y0..y1 로 세움. 보이는 옆면(카메라 = 남쪽 +z 를 보는 면) + 윗면
  function prism(g, poly, y0, y1, col, ry = 0, ox = 0, oz = 0, top = null) {
    const W = poly.map(([lx, lz]) => { const [a, b] = rotP(lx, lz, ry); return [a + ox, b + oz]; });
    const cx = W.reduce((s, p) => s + p[0], 0) / W.length, cz = W.reduce((s, p) => s + p[1], 0) / W.length;
    const faces = [];
    for (let i = 0; i < W.length; i++) {
      const a = W[i], b = W[(i + 1) % W.length]; let nx = b[1] - a[1], nz = -(b[0] - a[0]);
      const mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz; if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (nz > 0.01) faces.push({ a, b, nx, nz, d: (a[1] + b[1]) / 2 });
    }
    faces.sort((p, q) => p.d - q.d);
    for (const f of faces) quad(g, [pj(f.a[0], y0, f.a[1]), pj(f.b[0], y0, f.b[1]), pj(f.b[0], y1, f.b[1]), pj(f.a[0], y1, f.a[1])], shade(col, 0.8 - f.nx * 0.12));
    quad(g, W.map(([x, z]) => pj(x, y1, z)), top || shade(col, 1.06));
  }
  const boxP = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  // 원기둥(세로): 옆면 가로 그라데이션 + 윗면 타원
  function cyl(g, x, z, r, y0, y1, col, topCol) {
    const [, b] = pj(x, y0, z), [, t] = pj(x, y1, z), ry = r * K;
    const gr = g.createLinearGradient(x - r, 0, x + r, 0); gr.addColorStop(0, shade(col, 0.95)); gr.addColorStop(0.35, shade(col, 1.05)); gr.addColorStop(1, shade(col, 0.68));
    g.beginPath(); g.moveTo(x - r, t); g.lineTo(x - r, b); g.ellipse(x, b, r, ry, 0, Math.PI, 0, true); g.lineTo(x + r, t); g.closePath(); g.fillStyle = gr; g.fill();
    g.beginPath(); g.ellipse(x, t, r, ry, 0, 0, Math.PI * 2); g.fillStyle = topCol || shade(col, 1.12); g.fill();
  }
  // 공(잎 덩이·관목): 왼쪽 위가 밝은 원
  function ball(g, x, y, r, col, hi = 1.18, lo = 0.78) {
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); gr.addColorStop(0, shade(col, hi)); gr.addColorStop(0.6, col); gr.addColorStop(1, shade(col, lo));
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
  }
  const line = (g, a, b, w, col) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineWidth = w; g.strokeStyle = col; g.lineCap = 'round'; g.stroke(); };
  const qRy = (ry) => { const n = 32, q = ((Math.round((ry / (Math.PI * 2)) * n) % n) + n) % n; return { q, ry: (q / n) * Math.PI * 2 }; }; // 방향을 32 단계로(그림 캐시)
  const IRON = '#2a2d31', WOOD = '#a9733f', STONE = '#d9d3c6';

  // 나무: 줄기 + 잎 덩이(종류별 모양)
  // 울퉁불퉁한 덩이 테두리(작은 호를 이어 잎 덩이 가장자리처럼)
  function lumpy(g, cx, cy, rx, ry, n, R) {
    const pts = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.25, q = 1 + (R() - 0.5) * 0.14; pts.push([cx + Math.cos(t) * rx * q, cy + Math.sin(t) * ry * q, t]); }
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; let tm = (p[2] + q[2] + (i === n - 1 ? Math.PI * 2 : 0)) / 2; const bump = 1.16 + R() * 0.1;
      g.quadraticCurveTo(cx + Math.cos(tm) * rx * bump, cy + Math.sin(tm) * ry * bump, q[0], q[1]); }
    g.closePath();
  }
  // 잎 덩이 하나: 울퉁불퉁한 테두리 + 왼쪽 위 빛 → 오른쪽 아래 그늘 + 잎 결(작은 호) + 어두운 테두리
  function clump(g, cx, cy, rx, ry, col, R, extra) {
    const [base, hi, lo] = col;
    lumpy(g, cx, cy, rx, ry, 9 + Math.floor(R() * 4), R);
    const gr = g.createRadialGradient(cx - rx * 0.38, cy - ry * 0.45, Math.min(rx, ry) * 0.05, cx + rx * 0.1, cy + ry * 0.15, Math.max(rx, ry) * 1.25);
    gr.addColorStop(0, hi); gr.addColorStop(0.5, base); gr.addColorStop(1, lo);
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    // 잎 결: 위쪽은 밝은 호, 아래쪽은 어두운 호
    const n = Math.round(rx * ry * 14);
    g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d, lr = 0.09 + R() * 0.08;
      const lit = (x - cx) / rx * -0.5 + (y - cy) / ry * -0.7 + (R() - 0.5) * 0.6;
      g.beginPath(); g.arc(x, y, lr, 0.15 * Math.PI, 0.85 * Math.PI); g.lineWidth = 0.035;
      g.strokeStyle = lit > 0.15 ? 'rgba(255,255,230,.30)' : 'rgba(0,25,0,.22)'; g.stroke();
    }
    if (extra) extra(cx, cy, rx, ry);
    g.restore();
    lumpy(g, cx, cy, rx, ry, 11, rng(7)); // 가장자리 살짝 어둡게(덩이끼리 떨어져 보이게)
    g.lineWidth = 0.035; g.strokeStyle = shade(lo.startsWith('#') ? lo : '#2b5a22', 0.8); g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1;
  }
  // 줄기: 아래가 넓고 뿌리가 퍼진 기둥 + 가지 둘 + 잎 아래 그늘
  function trunk(g, tr, h, col, R, birch) {
    const [, yt] = pj(0, h, 0);
    const bark = g.createLinearGradient(-tr * 1.4, 0, tr * 1.4, 0); bark.addColorStop(0, shade(col, 1.08)); bark.addColorStop(0.4, col); bark.addColorStop(1, shade(col, 0.62));
    g.beginPath(); g.moveTo(-tr * 1.5, 0.02); g.quadraticCurveTo(-tr * 0.95, -0.12, -tr * 0.8, -0.35); g.lineTo(-tr * 0.55, yt); g.lineTo(tr * 0.55, yt); g.lineTo(tr * 0.8, -0.35); g.quadraticCurveTo(tr * 0.95, -0.12, tr * 1.5, 0.02);
    g.quadraticCurveTo(0, tr * 0.5, -tr * 1.5, 0.02); g.closePath(); g.fillStyle = bark; g.fill();
    for (const sd of [-1, 1]) { const y0 = yt * (0.55 + R() * 0.15); g.beginPath(); g.moveTo(sd * tr * 0.3, y0); g.quadraticCurveTo(sd * tr * 2.2, y0 - 0.5, sd * tr * (3 + R() * 1.5), yt - 0.2); g.lineWidth = tr * 0.55; g.lineCap = 'round'; g.strokeStyle = shade(col, sd < 0 ? 0.95 : 0.7); g.stroke(); }
    if (birch) for (let i = 0; i < 7; i++) { const y = -0.25 + yt * R() * 0.95, w = tr * (0.4 + R() * 0.5); g.fillStyle = 'rgba(30,30,30,.75)'; g.beginPath(); g.ellipse(-tr * 0.4 + R() * tr * 0.8, y, w * 0.5, 0.035, 0, 0, Math.PI * 2); g.fill(); }
    else { g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.025; for (let i = 0; i < 4; i++) { const x = -tr * 0.5 + R() * tr; g.beginPath(); g.moveTo(x, -0.2); g.lineTo(x * 0.8, yt * (0.5 + R() * 0.4)); g.stroke(); } }
    const ao = g.createLinearGradient(0, yt, 0, yt * 0.45); ao.addColorStop(0, 'rgba(0,0,0,.45)'); ao.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = ao; g.fillRect(-tr * 3, yt, tr * 6, -yt * 0.55);
  }
  const MAPLE = [['#d0662f', '#f2a15c', '#9c3f1a'], ['#c4492a', '#e9784f', '#8a2c16'], ['#e3912f', '#f8c46a', '#a8621b']];
  function paintTree(g, kind, k, seed) {
    const T = TOPS[kind] || TOPS.oak, c = TREE[kind] || TREE.oak, R = rng(seed);
    const r = T.r * k, bot = T.bot * k, top = T.top * k, tr = (kind === 'elm' || kind === 'oak' ? 0.24 : 0.17) * Math.max(0.75, k);
    const trunkCol = kind === 'birch' ? '#ece8df' : kind === 'cherry' ? '#5a3a2c' : kind === 'pine' ? '#5b3f2b' : '#6e4c33';
    const [, yb] = pj(0, bot, 0), [, yTop] = pj(0, top, 0);
    if (kind === 'pine') { // 층층이 쌓인 뾰족한 잎(아래층 먼저, 가장자리는 톱니)
      trunk(g, tr, bot + (top - bot) * 0.3, trunkCol, R, false);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const f = i / n, w = r * (1.05 - f * 0.82), yB = yb + (yTop - yb) * f * 0.82 + 0.15, yT = yB + (yTop - yb) * 0.34 * (1 - f * 0.25);
        const teeth = 7;
        g.beginPath(); g.moveTo(0, yT);
        g.quadraticCurveTo(-w * 0.35, (yT + yB) / 2, -w, yB);
        for (let t = 0; t < teeth; t++) { const x0 = -w + (2 * w * t) / teeth, x1 = x0 + (2 * w) / teeth, sag = Math.sin(((t + 0.5) / teeth) * Math.PI) * w * K * 0.35; g.quadraticCurveTo((x0 + x1) / 2, yB + sag + 0.18, x1, yB + Math.sin(((t + 1) / teeth) * Math.PI) * w * K * 0.3); }
        g.quadraticCurveTo(w * 0.35, (yT + yB) / 2, 0, yT); g.closePath();
        const gr = g.createLinearGradient(-w, yT, w * 0.8, yB); gr.addColorStop(0, c[1]); gr.addColorStop(0.45, c[0]); gr.addColorStop(1, c[2]);
        g.fillStyle = gr; g.fill();
        g.save(); g.clip();
        g.strokeStyle = 'rgba(0,20,0,.25)'; g.lineWidth = 0.03; for (let j = 0; j < 30 * w; j++) { const x = (R() - 0.5) * 2 * w, y = yT + (yB - yT) * (0.3 + R() * 0.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x > 0 ? 0.12 : -0.12), y + 0.12); g.stroke(); }
        const sh = g.createLinearGradient(0, yB - 0.5, 0, yB + 0.3); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,20,0,.35)'); g.fillStyle = sh; g.fillRect(-w, yB - 0.5, w * 2, 1);
        g.restore();
      }
      return;
    }
    // 잎 아래 그늘에서 나오는 줄기
    trunk(g, tr, bot + (top - bot) * 0.25, trunkCol, R, kind === 'birch');
    const cy = (yb + yTop) / 2, vh = (yb - yTop) / 2, hr = kind === 'poplar' ? r * 1.15 : r;
    // 바탕(전체 수관, 어두운 색) → 뒤 덩이 → 앞 덩이(아래가 앞)
    g.save(); lumpy(g, 0, cy, hr * 0.98, vh * 0.98, 16, R); g.fillStyle = c[2]; g.fill(); g.restore();
    const spots = kind === 'poplar'
      ? [[0, -0.62, 0.55, 0.36], [-0.2, -0.25, 0.6, 0.34], [0.22, -0.02, 0.6, 0.34], [-0.12, 0.3, 0.68, 0.34], [0.15, 0.55, 0.6, 0.3]]
      : kind === 'birch'
        ? [[-0.38, -0.35, 0.45, 0.42], [0.35, -0.4, 0.45, 0.4], [0, -0.6, 0.42, 0.36], [-0.45, 0.2, 0.42, 0.4], [0.42, 0.18, 0.44, 0.4], [0, 0.05, 0.5, 0.45], [0.05, 0.5, 0.46, 0.38]]
        : [[-0.42, -0.3, 0.5, 0.48], [0.4, -0.35, 0.52, 0.48], [0, -0.55, 0.5, 0.44], [-0.5, 0.22, 0.48, 0.45], [0.48, 0.2, 0.5, 0.46], [0, 0, 0.55, 0.5], [-0.18, 0.5, 0.52, 0.42], [0.25, 0.52, 0.5, 0.4]];
    const L = spots.map(([x, y, sx, sy]) => [x + (R() - 0.5) * 0.12, y + (R() - 0.5) * 0.1, sx * (0.92 + R() * 0.16), sy * (0.92 + R() * 0.16)]);
    L.sort((a, b) => a[1] - b[1]);
    for (const [x, y, sx, sy] of L) {
      const col = kind === 'maple' ? MAPLE[Math.floor(R() * 3)] : c;
      clump(g, x * hr, cy + y * vh, sx * hr, sy * vh, col, R, kind === 'cherry' ? (cx, cyy, rx, ry) => { for (let i = 0; i < 18; i++) { const a = R() * 6.28, d = Math.sqrt(R()); g.beginPath(); g.arc(cx + Math.cos(a) * rx * d, cyy + Math.sin(a) * ry * d, 0.05 + R() * 0.05, 0, 6.28); g.fillStyle = R() < 0.5 ? '#fff6fa' : '#e889ad'; g.fill(); } } : null);
    }
  }
  function paintLamp(g) {
    cyl(g, 0, 0, 0.17, 0, 0.45, '#2c3035'); cyl(g, 0, 0, 0.07, 0.45, 3.2, '#2c3035');
    const [, y0] = pj(0, 3.2, 0), [, y1] = pj(0, 3.8, 0);
    const glow = g.createRadialGradient(0, (y0 + y1) / 2, 0, 0, (y0 + y1) / 2, 0.9); glow.addColorStop(0, 'rgba(255,224,140,.55)'); glow.addColorStop(1, 'rgba(255,224,140,0)');
    g.fillStyle = glow; g.fillRect(-0.9, (y0 + y1) / 2 - 0.9, 1.8, 1.8);
    quad(g, [[-0.2, y0], [0.2, y0], [0.26, y1], [-0.26, y1]], '#ffe7a6');
    line(g, [-0.2, y0], [-0.26, y1], 0.05, '#2c3035'); line(g, [0.2, y0], [0.26, y1], 0.05, '#2c3035'); line(g, [0, y0], [0, y1], 0.04, '#2c3035');
    quad(g, [[-0.34, y1], [0.34, y1], [0, y1 - 0.38]], '#2c3035'); g.beginPath(); g.arc(0, y1 - 0.42, 0.06, 0, 6.28); g.fillStyle = '#2c3035'; g.fill();
    quad(g, [[-0.24, y0], [0.24, y0], [0.24, y0 + 0.07], [-0.24, y0 + 0.07]], '#2c3035');
  }
  // 벤치(local +z 가 앉는 쪽): 철 다리·나무 판·등받이·팔걸이. 부품을 먼 것부터
  function paintBench(g, ry, w = 1.33) {
    const parts = [
      { p: boxP(-w, w, -0.25, 0.25), y0: 0.4, y1: 0.47, c: WOOD },
      { p: boxP(-w, w, -0.44, -0.38), y0: 0.55, y1: 0.95, c: '#9a6838' },
      ...[-w + 0.1, w - 0.1].flatMap((x) => [{ p: boxP(x - 0.04, x + 0.04, -0.25, 0.22), y0: 0, y1: 0.4, c: IRON }, { p: boxP(x - 0.03, x + 0.03, -0.44, -0.38), y0: 0.0, y1: 0.95, c: IRON }, { p: boxP(x - 0.04, x + 0.04, -0.4, 0.22), y0: 0.62, y1: 0.67, c: IRON }]),
    ];
    for (const o of parts) { const [, d] = rotP((o.p[0][0] + o.p[2][0]) / 2, (o.p[0][1] + o.p[2][1]) / 2, ry); o.d = d; }
    parts.sort((a, b) => a.d - b.d || a.y0 - b.y0);
    for (const o of parts) prism(g, o.p, o.y0, o.y1, o.c, ry);
  }
  function paintChair(g, ry) {
    const parts = [
      ...[[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].map(([x, z]) => ({ p: boxP(x - 0.03, x + 0.03, z - 0.03, z + 0.03), y0: 0, y1: 0.42, c: IRON })),
      { p: boxP(-0.25, 0.25, -0.22, 0.22), y0: 0.42, y1: 0.48, c: WOOD },
      { p: boxP(-0.25, 0.25, -0.26, -0.21), y0: 0.48, y1: 0.9, c: '#8a5a30' },
    ];
    for (const o of parts) { const [, d] = rotP((o.p[0][0] + o.p[2][0]) / 2, (o.p[0][1] + o.p[2][1]) / 2, ry); o.d = d; }
    parts.sort((a, b) => a.d - b.d || a.y0 - b.y0);
    for (const o of parts) prism(g, o.p, o.y0, o.y1, o.c, ry);
  }
  function paintDesk(g) {
    cyl(g, 0, 0, 0.32, 0, 0.7, '#3a3c40'); cyl(g, 0, 0, 1.05, 0.7, 0.8, '#e9e3d6', '#efe9dd');
    const [, ty] = pj(0, 0.8, 0); g.save(); g.translate(0, ty); g.scale(1, K); g.beginPath(); g.arc(0, 0, 0.72, 0, 6.28); g.clip();
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { g.fillStyle = (a + b) % 2 ? '#3c3a37' : '#efe9dd'; g.fillRect(-0.72 + a * 0.24, -0.72 + b * 0.24, 0.24, 0.24); } g.restore();
  }
  function paintHedge(g, ry) {
    prism(g, [[-0.3, -0.65], [0.3, -0.65], [0.3, 0.65], [-0.3, 0.65]], 0, 1.0, '#2f622d', ry, 0, 0, '#3d7a38');
    const R = rng(7); for (let i = 0; i < 10; i++) { const [x, z] = rotP((R() - 0.5) * 0.5, (R() - 0.5) * 1.2, ry), [sx, sy] = pj(x, 1.0, z); g.beginPath(); g.arc(sx, sy, 0.08, 0, 6.28); g.fillStyle = 'rgba(120,180,90,.5)'; g.fill(); }
  }
  function paintShrub(g, seed) {
    const R = rng(seed), bl = []; for (let i = 0; i < 6; i++) { const a = R() * 6.28, d = R() * 0.45; bl.push([Math.cos(a) * d, Math.sin(a) * d * K - (0.3 + R() * 0.35) * HK, 0.3 + R() * 0.16]); }
    bl.sort((a, b) => a[1] - b[1]); for (const [x, y, r] of bl) ball(g, x, y, r, ['#3d7a34', '#356f30', '#468a3c'][Math.floor(R() * 3)]);
  }
  function paintUrn(g) {
    cyl(g, 0, 0, 0.32, 0, 0.35, STONE); cyl(g, 0, 0, 0.55, 0.35, 0.8, STONE, '#5b4636');
    const R = rng(3); for (let i = 0; i < 9; i++) { const a = R() * 6.28, d = R() * 0.35, [x, y] = pj(Math.cos(a) * d, 0.9 + R() * 0.15, Math.sin(a) * d); ball(g, x, y, 0.16, ['#3d7a34', '#e84a6b', '#f2c94c', '#ffffff'][i % 4]); }
  }
  function paintPlanter(g) {
    cyl(g, 0, 0, 0.78, 0, 0.5, '#cfc8ba', '#6b4f3a');
    const R = rng(11); for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = R() * 0.45, [x, y] = pj(Math.cos(a) * d, 0.75 + R() * 0.3, Math.sin(a) * d); ball(g, x, y, 0.32, '#3d7a34'); }
  }
  function paintFlood(g) {
    cyl(g, 0, 0, 0.3, 0, 0.5, '#8a8f96'); cyl(g, 0, 0, 0.12, 0.5, 8, '#6b7178');
    const [, y] = pj(0, 8, 0); quad(g, [[-1.0, y - 0.9], [1.0, y - 0.9], [1.0, y + 0.1], [-1.0, y + 0.1]], '#3d4248');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(-0.72 + i * 0.48, y - 0.62 + j * 0.45, 0.17, 0, 6.28); g.fillStyle = '#fff6d8'; g.fill(); }
  }
  function paintSmall(g, s) {
    if (s.k === 'bollard') { cyl(g, 0, 0, 0.13, 0, 0.9, '#2a2d31'); return; }
    if (s.k === 'trash') { cyl(g, 0, 0, 0.3, 0, 0.9, '#2f5d3a'); cyl(g, 0, 0, 0.33, 0.9, 1.0, '#1e3d26'); return; }
    if (s.k === 'drink') { cyl(g, 0, 0, 0.18, 0, 0.85, '#7d8088'); cyl(g, 0, 0, 0.3, 0.85, 1.0, '#8d9098', '#9fd0ff'); return; }
    if (s.k === 'sign') { for (const x of [-0.7, 0.7]) cyl(g, x, 0, 0.06, 0, 1.6, '#6b4a32'); const [, a] = pj(0, 1.0, 0), [, b] = pj(0, 1.6, 0); quad(g, [[-0.85, a], [0.85, a], [0.85, b], [-0.85, b]], '#8a5a35'); return; }
    if (s.k === 'board') { const ry = qRy(s.ry || 0).ry; for (const x of [-0.5, 0.5]) prism(g, boxP(x - 0.04, x + 0.04, -0.04, 0.04), 0, 1.9, '#1f2a22', ry); prism(g, boxP(-0.6, 0.6, -0.05, 0.05), 1.0, 1.9, '#1f4f2b', ry); }
  }
  function paintGatePost(g) { prism(g, boxP(-0.35, 0.35, -0.35, 0.35), 0, 2.1, '#a65a3e'); prism(g, boxP(-0.42, 0.42, -0.42, 0.42), 2.1, 2.3, STONE); }
  // 울타리 한 토막(길이 L m): 가로(동서)면 세로 창살, 세로(남북)면 옆에서 본 띠
  function paintFence(g, L, horiz) {
    const H = 1.6;
    if (horiz) {
      for (let x = -L / 2 + 0.09; x < L / 2; x += 0.18) { line(g, pj(x, 0, 0), pj(x, H, 0), 0.035, IRON); g.beginPath(); const [sx, sy] = pj(x, H + 0.06, 0); g.arc(sx, sy, 0.045, 0, 6.28); g.fillStyle = IRON; g.fill(); }
      for (const h of [0.12, H - 0.12]) line(g, pj(-L / 2, h, 0), pj(L / 2, h, 0), 0.06, IRON);
    } else {
      for (const h of [0.12, H - 0.12]) line(g, pj(0, h, -L / 2), pj(0, h, L / 2), 0.06, IRON);
      for (let z = -L / 2 + 0.09; z < L / 2; z += 0.18) line(g, pj(0, 0, z), pj(0, H, z), 0.03, 'rgba(42,45,49,.55)');
    }
  }
  // 코트 철조망 한 토막
  function paintChain(g, L, horiz) {
    const H = 3.0, a = horiz ? [pj(-L / 2, 0, 0), pj(L / 2, 0, 0), pj(L / 2, H, 0), pj(-L / 2, H, 0)] : [pj(-0.07, 0, -L / 2), pj(0.07, 0, L / 2), pj(0.07, H, L / 2), pj(-0.07, H, -L / 2)]; // 남북 펜스는 옆에서 본 띠(살짝 폭)
    quad(g, a, 'rgba(70,74,80,.16)');
    g.save(); quad(g, a, 'rgba(0,0,0,0)'); g.clip(); g.strokeStyle = 'rgba(60,64,70,.35)'; g.lineWidth = 0.025;
    const x0 = Math.min(...a.map((p) => p[0])), x1 = Math.max(...a.map((p) => p[0])), y0 = Math.min(...a.map((p) => p[1])), y1 = Math.max(...a.map((p) => p[1]));
    for (let d = -10; d < 14; d += 0.3) { g.beginPath(); g.moveTo(x0 + d, y1); g.lineTo(x0 + d + (y1 - y0), y0); g.moveTo(x0 + d, y0); g.lineTo(x0 + d + (y1 - y0), y1); g.stroke(); } g.restore();
    line(g, a[3], a[2], 0.06, '#4a4f55'); line(g, a[0], a[1], 0.05, '#4a4f55');
    for (const p of horiz ? [-L / 2, L / 2] : []) line(g, pj(p, 0, 0), pj(p, H, 0), 0.07, '#4a4f55');
    if (!horiz) for (const p of [-L / 2, L / 2]) line(g, pj(0, 0, p), pj(0, H, p), 0.07, '#4a4f55');
  }
  function paintHoop(g, s) { // s = 골대가 코트 바깥쪽(+1 남쪽 끝, -1 북쪽 끝)
    const pz = s * 1.4, bz = s * 0.62;
    const pole = () => { cyl(g, 0, pz, 0.09, 0, 3.4, '#3a3e44'); prism(g, boxP(-0.05, 0.05, Math.min(pz, bz), Math.max(pz, bz)), 3.3, 3.4, '#3a3e44'); };
    const board = () => { prism(g, boxP(-0.9, 0.9, bz - 0.03, bz + 0.03), 2.9, 3.95, '#f4f4f4'); const [, a] = pj(0, 3.05, bz + 0.03), [, b] = pj(0, 3.5, bz + 0.03); g.strokeStyle = '#e53935'; g.lineWidth = 0.05; g.strokeRect(-0.3, b, 0.6, a - b); };
    const rim = () => { const [, y] = pj(0, 3.05, 0); g.beginPath(); g.moveTo(-0.42, y); g.lineTo(-0.28, y + 0.5); g.lineTo(0.28, y + 0.5); g.lineTo(0.42, y); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); g.beginPath(); g.ellipse(0, y, 0.42, 0.42 * K, 0, 0, 6.28); g.strokeStyle = '#ff7a1a'; g.lineWidth = 0.06; g.stroke(); };
    if (s > 0) { rim(); board(); pole(); } else { pole(); board(); rim(); }
  }
  function paintNet(g, w) {
    for (const x of [-w / 2, w / 2]) cyl(g, x, 0, 0.05, 0, 1.55, '#ddd');
    const [, a] = pj(0, 0.8, 0), [, b] = pj(0, 1.55, 0); quad(g, [[-w / 2, a], [w / 2, a], [w / 2, b], [-w / 2, b]], 'rgba(30,30,30,.35)');
    g.strokeStyle = 'rgba(20,20,20,.45)'; g.lineWidth = 0.015; for (let x = -w / 2; x < w / 2; x += 0.12) { g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); } for (let y = b; y < a; y += 0.12) { g.beginPath(); g.moveTo(-w / 2, y); g.lineTo(w / 2, y); g.stroke(); }
    quad(g, [[-w / 2, b], [w / 2, b], [w / 2, b + 0.06], [-w / 2, b + 0.06]], '#fafafa');
  }
  function paintRing(g) { // 원점 = 링 가운데
    const R = D.ring, h = (R.rect.x1 - R.rect.x0) / 2, ph = 1.0, rope = h - 0.25;
    prism(g, boxP(-h, h, -h, h), 0, ph, '#1f3f63', 0, 0, 0, '#3a6b9c');
    const [, cy] = pj(0, ph, 0); g.save(); g.translate(0, cy); g.scale(1, K); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 0.06; g.strokeRect(-h + 0.4, -h + 0.4, (h - 0.4) * 2, (h - 0.4) * 2);
    g.font = '900 1.3px Montserrat, Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('EP', 0, 0); g.restore();
    const post = (x, z, c) => cyl(g, x, z, 0.12, ph, ph + 1.3, c);
    const ropes = (z) => { for (const [hh, c] of [[1.45, '#e53935'], [1.8, '#ffffff'], [2.15, '#1e5fd0']]) line(g, pj(-rope, hh, z), pj(rope, hh, z), 0.05, c); };
    const side = (x) => { for (const [hh, c] of [[1.45, '#e53935'], [1.8, '#ffffff'], [2.15, '#1e5fd0']]) line(g, pj(x, hh, -rope), pj(x, hh, rope), 0.05, c); };
    post(-rope, -rope, '#cc0000'); post(rope, -rope, '#0b5394'); ropes(-rope); side(-rope); side(rope);
    post(-rope, rope, '#0b5394'); post(rope, rope, '#cc0000'); ropes(rope);
  }
  function paintStage(g) { // 원점 = 무대 가운데
    const C = D.concert, w = C.w / 2, d = C.d / 2, h = C.h;
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x0 = s > 0 ? w + k * 0.5 : -w - (k + 1) * 0.5; prism(g, boxP(x0, x0 + 0.5, -d, d), 0, h * (1 - (k + 1) / 4), '#7d5d40'); }
    prism(g, boxP(-w, w, -d, d), 0, h, '#1b1b1f', 0, 0, 0, '#6b4a32');
    g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 0.03; for (let x = -w + 0.3; x < w; x += 0.3) { const a = pj(x, h, -d), b = pj(x, h, d); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    for (const s of [-1, 1]) { prism(g, boxP(s * (w - 0.6) - 0.45, s * (w - 0.6) + 0.45, d - 0.9, d - 0.2), h, h + 1.1, '#222'); const [x, y] = pj(s * (w - 0.6), h + 0.55, d - 0.2); g.beginPath(); g.arc(x, y, 0.28, 0, 6.28); g.fillStyle = '#444'; g.fill(); }
    cyl(g, 0, d - 1.0, 0.03, h, h + 1.5, '#222'); const [mx, my] = pj(0, h + 1.55, d - 1.0); g.beginPath(); g.arc(mx, my, 0.09, 0, 6.28); g.fillStyle = '#555'; g.fill();
  }
  function paintScreen(g) { // 원점 = 무대 뒤 가장자리 가운데
    const C = D.concert, w = C.w / 2, h = C.h;
    for (const x of [-w, w]) prism(g, boxP(x - 0.15, x + 0.15, -0.15, 0.15), 0, 6.2, '#b8bcc2');
    prism(g, boxP(-w - 0.15, w + 0.15, -0.15, 0.15), 6.0, 6.3, '#b8bcc2');
    const [, a] = pj(0, h + 0.4, 0.16), [, b] = pj(0, 5.7, 0.16); quad(g, [[-w + 1.2, a], [w - 1.2, a], [w - 1.2, b], [-w + 1.2, b]], '#121217');
    g.font = '500 0.85px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('EUNUPARK', 0, (a + b) / 2 - 0.7);
    g.font = '900 1.25px Inter, sans-serif'; g.fillStyle = '#ff2d3a'; g.fillText('CONCERT', 0, (a + b) / 2 + 0.5);
    for (const s of [-1, 1]) { prism(g, boxP(s * (w + 0.4) - 0.35, s * (w + 0.4) + 0.35, -0.3, 0.3), 3.2, 5.6, '#1e1e22'); }
  }
  function paintGoal(g, s) { // s = 골대 뒤쪽(+1 남쪽 끝)
    const back = s * 0.9, side = (x) => [line(g, pj(x, 2.0, 0), pj(x, 2.0, back), 0.04, '#ddd'), line(g, pj(x, 0, back), pj(x, 2.0, back), 0.04, '#ccc')];
    const net = () => { quad(g, [pj(-1.55, 0, back), pj(1.55, 0, back), pj(1.55, 2.0, back), pj(-1.55, 2.0, back)], 'rgba(255,255,255,.22)'); };
    const front = () => { for (const x of [-1.55, 1.55]) cyl(g, x, 0, 0.07, 0, 2.0, '#fafafa'); line(g, pj(-1.55, 2.0, 0), pj(1.55, 2.0, 0), 0.12, '#fafafa'); };
    if (s < 0) { net(); side(-1.55); side(1.55); front(); } else { front(); side(-1.55); side(1.55); net(); }
  }
  function paintMill(g) {
    prism(g, boxP(-0.45, 0.45, -0.45, 0.45), 0, 2.2, '#c0392b'); const [, y] = pj(0, 2.2, 0); quad(g, [[-0.6, y + 0.15], [0.6, y + 0.15], [0, y - 0.9]], '#7a2a20');
    const [cx, cy] = pj(0, 1.7, 0.47); for (const a of [0.4, 0.4 + Math.PI / 2, 0.4 + Math.PI, 0.4 + Math.PI * 1.5]) { g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = '#f5e6c8'; g.fillRect(-0.1, 0, 0.2, 1.3); g.restore(); }
    g.beginPath(); g.arc(cx, cy, 0.1, 0, 6.28); g.fillStyle = '#333'; g.fill();
  }
  function paintSwing(g, ry) { // 2인용 그네 틀(EP World swings.js: 높이 2.5·폭 1.75·다리 벌림 1.05): A 자 다리 + 위 가로대. 줄·자리는 play.js 가 매 프레임
    const leg = (x, z) => rotP(x, z, ry), C = '#7d848c', H = 2.5, X = 1.75, Z = 1.05;
    const parts = [];
    for (const x of [-X, X]) for (const z of [-Z, Z]) parts.push({ d: leg(x, z)[1], f: () => { const [a, b] = leg(x, z), [c, d] = leg(x, 0); line(g, pj(a, 0, b), pj(c, H, d), 0.09, shade(C, z * Math.cos(ry) < 0 ? 0.8 : 1.05)); } });
    for (const x of [-X, X]) parts.push({ d: leg(x, 0)[1], f: () => { const [a, b] = leg(x, -Z * 0.64), [c, d] = leg(x, Z * 0.64); line(g, pj(a, 0.9, b), pj(c, 0.9, d), 0.05, C); } });
    parts.push({ d: 0.01, f: () => { const [a, b] = leg(-X - 0.15, 0), [c, d] = leg(X + 0.15, 0); line(g, pj(a, H, b), pj(c, H, d), 0.11, '#5d646b'); for (const x of [-X, X]) { const [e, f] = leg(x, 0), [px, py] = pj(e, H, f); g.beginPath(); g.arc(px, py, 0.09, 0, 6.28); g.fillStyle = '#4d535a'; g.fill(); } } });
    parts.sort((a, b) => a.d - b.d); for (const p of parts) p.f();
  }
  function paintRocker(g, ry) { // 매단 벤치 틀(나무 A 자, 높이 2.3·폭 1.45·벌림 0.95)
    const leg = (x, z) => rotP(x, z, ry), C = '#8a5530', H = 2.3, X = 1.45, Z = 0.95;
    const parts = [];
    for (const x of [-X, X]) for (const z of [-Z, Z]) parts.push({ d: leg(x, z)[1], f: () => { const [a, b] = leg(x, z), [c, d] = leg(x, 0); line(g, pj(a, 0, b), pj(c, H, d), 0.12, shade(C, z * Math.cos(ry) < 0 ? 0.78 : 1.05)); } });
    parts.push({ d: 0.01, f: () => { const [a, b] = leg(-X - 0.2, 0), [c, d] = leg(X + 0.2, 0); line(g, pj(a, H, b), pj(c, H, d), 0.14, '#6a3a14'); const [e, f] = leg(-X - 0.2, 0), [h, k] = leg(X + 0.2, 0), A = pj(e, H + 0.1, f), B = pj(h, H + 0.1, k); quad(g, [[A[0], A[1] - 0.05], [B[0], B[1] - 0.05], [B[0], B[1] - 0.25], [A[0], A[1] - 0.25]], '#7a4520'); } });
    parts.sort((a, b) => a.d - b.d); for (const p of parts) p.f();
  }
  function paintNotice(g) {
    for (const x of [-0.65, 0.65]) cyl(g, x, 0, 0.06, 0, 2.0, '#4e321c');
    prism(g, boxP(-0.75, 0.75, -0.06, 0.06), 0.9, 2.0, '#4e321c');
    const [, a] = pj(0, 1.0, 0.07), [, b] = pj(0, 1.9, 0.07); quad(g, [[-0.65, a], [0.65, a], [0.65, b], [-0.65, b]], '#f4ecd8');
    const R = rng(4); for (let i = 0; i < 3; i++) { const x = -0.55 + i * 0.4; g.fillStyle = ['#ffffff', '#fff4b8', '#e8f1ff'][i]; g.fillRect(x, b + 0.1 + R() * 0.1, 0.3, 0.45); }
    prism(g, boxP(-0.85, 0.85, -0.12, 0.12), 2.0, 2.1, '#3a2414');
  }
  function paintBox(g) { cyl(g, 0, 0, 0.05, 0, 0.9, '#444'); prism(g, boxP(-0.3, 0.3, -0.25, 0.25), 0.9, 1.45, '#c62828', 0, 0, 0, '#d84343'); const [, y] = pj(0, 1.3, 0.25); g.fillStyle = '#5c1010'; g.fillRect(-0.16, y, 0.32, 0.05); }
  function paintChalk(g, ry) {
    const parts = [{ p: boxP(-1.15, 1.15, -0.05, 0.05), y0: 0.7, y1: 1.95, c: '#6b4a32' }, ...[-1.05, 1.05].map((x) => ({ p: boxP(x - 0.05, x + 0.05, -0.25, 0.25), y0: 0, y1: 0.7, c: '#6b4a32' }))];
    for (const o of parts) prism(g, o.p, o.y0, o.y1, o.c, ry);
    // 판 앞면(보이는 쪽) 초록
    const nz = Math.cos(ry), sg = nz >= 0 ? 1 : -1, cor = [[-1.05, 0.8], [1.05, 0.8], [1.05, 1.85], [-1.05, 1.85]].map(([x, h]) => { const [a, b] = rotP(x, 0.06 * sg, ry); return pj(a, h, b); });
    if (Math.abs(nz) > 0.05) quad(g, cor, '#244a35');
  }
  function paintScreenP(g, ry) { // 빔프로젝터 스크린
    for (const x of [-1.5, 1.5]) prism(g, boxP(x - 0.05, x + 0.05, -0.05, 0.05), 0, 2.6, '#333', ry);
    prism(g, boxP(-1.45, 1.45, -0.02, 0.02), 0.7, 2.5, '#fafafa', ry, 0, 0, '#ddd');
  }
  function paintProj(g) { cyl(g, 0, 0, 0.05, 0, 0.75, '#333'); prism(g, boxP(-0.28, 0.28, -0.22, 0.22), 0.75, 1.0, '#2b2b2f'); const [x, y] = pj(0, 0.88, 0.22); g.beginPath(); g.arc(x, y, 0.07, 0, 6.28); g.fillStyle = '#9fd0ff'; g.fill(); }
  function paintFountain(g) {
    const f = D.fountain, rim = f.rim, h = 0.5;
    // 바깥 돌 테두리(옆면 띠 + 윗면 고리) → 물 → 가운데 단
    cyl(g, 0, 0, rim, 0, h, '#e6dfd1', '#efe9dd');
    const [, ty] = pj(0, h, 0); g.beginPath(); g.ellipse(0, ty, f.rIn, f.rIn * K, 0, 0, 6.28);
    const w = g.createLinearGradient(0, ty - f.rIn * K, 0, ty + f.rIn * K); w.addColorStop(0, '#3f8cc0'); w.addColorStop(1, '#7cc3e6'); g.fillStyle = w; g.fill();
    g.save(); g.translate(0, ty + 0.06); g.scale(1, K); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 0.07; for (const r of [1.9, 2.7, 3.4]) { g.beginPath(); g.arc(0, 0, r, 0, 6.28); g.stroke(); } g.restore();
    cyl(g, 0, 0, f.pillar * 0.9, 0.3, 1.3, '#e6dfd1'); cyl(g, 0, 0, 1.6, 1.3, 1.45, '#e6dfd1', '#7cc3e6');
    cyl(g, 0, 0, 0.35, 1.45, 2.2, '#e6dfd1'); cyl(g, 0, 0, 0.8, 2.2, 2.32, '#e6dfd1', '#8fd0ee');
    cyl(g, 0, 0, 0.12, 2.32, 2.75, '#e6dfd1'); const [, sy] = pj(0, 2.85, 0); ball(g, 0, sy, 0.16, '#e6dfd1');
    // 물줄기
    g.strokeStyle = 'rgba(200,235,255,.8)'; g.lineWidth = 0.05; const [, py] = pj(0, 2.4, 0);
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, sy); g.quadraticCurveTo(s * 0.9, py - 0.5, s * 1.4, py + 0.75); g.stroke(); }
  }

  // 그림 목록: { x, z(m 기준점), key, box[l,t,r,b](m, 기준점 기준 화면), paint, fade }
  const items = [];
  const add = (x, z, key, box, paint, extra) => items.push({ x, z, zp: (z - P.z0 + PAD) * S, key, box, paint, ...extra });
  const tall = (h) => -h * HK - 0.3;
  D.trees.forEach((t, ti) => {
    const T = TOPS[t.k] || TOPS.oak, k = Math.round((t.r / T.r) * 10) / 10, v = seedOf(t.x, t.z) % 3, r = T.r * k * (t.k === 'poplar' ? 1.1 : 1);
    add(t.x, t.z, `t${t.k}${k}${v}`, [-r - 0.4, tall(T.top * k) - 0.4, r + 0.4, 0.5], (g) => paintTree(g, t.k, k, 99 + v * 17), { fade: [-r, tall(T.top * k), r, -T.bot * k * HK * 0.6], tree: ti, top: T.top * k });
  });
  for (const l of D.lamps) add(l.x, l.z, 'lamp', [-1, tall(4.3), 1, 0.3], paintLamp);
  for (const b of D.benches) { const { q, ry } = qRy(b.ry); b.chair ? add(b.x, b.z, 'c' + q, [-0.5, tall(1) - 0.3, 0.5, 0.5], (g) => paintChair(g, ry)) : add(b.x, b.z, 'b' + q, [-1.6, tall(1) - 1.2, 1.6, 1.2], (g) => paintBench(g, ry)); }
  for (const d of D.desks) add(d.x, d.z, 'desk', [-1.2, tall(0.85) - 0.8, 1.2, 0.9], paintDesk);
  for (const h of LIST.hedge) { const { q, ry } = qRy(h.ry || 0); add(h.x, h.z, 'h' + q, [-0.8, tall(1) - 0.6, 0.8, 0.7], (g) => paintHedge(g, ry)); }
  for (const s of LIST.shrub) { const v = seedOf(s.x, s.z) % 4; add(s.x, s.z, 'sh' + v, [-1, -1.6, 1, 0.6], (g) => paintShrub(g, 5 + v * 13)); }
  for (const u of LIST.urn) add(u.x, u.z, 'urn', [-0.8, tall(1.1) - 0.3, 0.8, 0.6], paintUrn);
  for (const u of LIST.planter) add(u.x, u.z, 'pl', [-1, tall(1.1) - 0.4, 1, 0.7], paintPlanter);
  for (const u of LIST.flood) add(u.x, u.z, 'fl', [-1.2, tall(8) - 1, 1.2, 0.4], paintFlood);
  for (const s of LIST.small) { const ry = s.k === 'board' ? qRy(s.ry || 0) : { q: 0 }; add(s.x, s.z, s.k + ry.q, [-1, tall(2) - 0.5, 1, 0.7], (g) => paintSmall(g, s)); }
  for (const [x, z] of gatePosts) add(x, z, 'gp', [-0.6, tall(2.3) - 0.5, 0.6, 0.5], paintGatePost);
  // 울타리(공원 둘레): 2m 토막
  for (const r of D.rects) if (r.tag === 'fence') {
    const horiz = r.x1 - r.x0 >= r.z1 - r.z0, L = horiz ? r.x1 - r.x0 : r.z1 - r.z0, n = Math.max(1, Math.round(L / 2)), l = L / n;
    for (let i = 0; i < n; i++) { const x = horiz ? r.x0 + l * (i + 0.5) : (r.x0 + r.x1) / 2, z = horiz ? (r.z0 + r.z1) / 2 : r.z0 + l * (i + 0.5), lk = l.toFixed(2);
      add(x, z, `f${horiz ? 'h' : 'v'}${lk}`, horiz ? [-l / 2 - 0.1, tall(1.7), l / 2 + 0.1, 0.2] : [-0.2, -l / 2 * K - 1.7 * HK - 0.3, 0.2, l / 2 * K + 0.2], (g) => paintFence(g, l, horiz)); }
  }
  // 코트 철조망: 2.4m 토막
  for (const f of [D.court.fence, D.badminton.fence]) {
    for (const [horiz, a0, a1, c] of [[1, f.x0, f.x1, f.z0], [1, f.x0, f.x1, f.z1], [0, f.z0, f.z1, f.x0], [0, f.z0, f.z1, f.x1]]) {
      const L = a1 - a0, n = Math.max(1, Math.round(L / 2.4)), l = L / n;
      for (let i = 0; i < n; i++) { const m = a0 + l * (i + 0.5), x = horiz ? m : c, z = horiz ? c : m, lk = l.toFixed(2);
        add(x, z, `ch${horiz}${lk}`, horiz ? [-l / 2 - 0.1, tall(3), l / 2 + 0.1, 0.2] : [-0.2, -l / 2 * K - 3 * HK - 0.3, 0.2, l / 2 * K + 0.2], (g) => paintChain(g, l, !!horiz)); }
    }
  }
  for (const h of D.court.hoops) { const s = Math.sign(h.z - D.court.z); add(h.x, h.z, 'hoop' + s, [-1.1, tall(4) - 1.2, 1.1, 1.3], (g) => paintHoop(g, s)); }
  add(D.badminton.x, D.badminton.z, 'bnet', [-D.badminton.w / 2 - 0.5, tall(1.6), D.badminton.w / 2 + 0.5, 0.3], (g) => paintNet(g, D.badminton.w + 0.6));
  { const h = (D.ring.rect.x1 - D.ring.rect.x0) / 2; add(D.ring.x, D.ring.z, 'ring', [-h - 0.3, -h * K - 2.5 * HK - 0.3, h + 0.3, h * K + 0.3], paintRing); }
  { const C = D.concert; add(C.x, C.z, 'stage', [-C.w / 2 - 1.8, -C.d / 2 * K - 2.8 * HK, C.w / 2 + 1.8, C.d / 2 * K + 0.3], paintStage);
    add(C.x, C.z - C.d / 2 - 0.2, 'screen', [-C.w / 2 - 1, tall(6.4), C.w / 2 + 1, 0.4], paintScreen); }
  for (const s of [-1, 1]) { const F = D.futsal; add(F.x, F.z + s * (F.l / 2 - 0.2), 'goal' + s, [-1.8, tall(2.1) - 0.8, 1.8, 1], (g) => paintGoal(g, s)); }
  for (const H of D.golfHoles) if (H.mill) { const cx = (H.poly[0][0] + H.poly[1][0]) / 2, cz = H.poly[0][1] + 0.75; add(cx, cz, 'mill', [-1.5, tall(3.4) - 0.6, 1.5, 0.6], paintMill); }
  for (const s of D.swings) { const { q, ry } = qRy(s.ry); s.kind === 'swing' ? add(s.x, s.z, 'sw' + q, [-2.3, tall(2.6) - 1.2, 2.3, 1.2], (g) => paintSwing(g, ry)) : add(s.x, s.z, 'rk' + q, [-2, tall(2.5) - 1.2, 2, 1.2], (g) => paintRocker(g, ry)); }
  add(D.notice.board.x, D.notice.board.z, 'notice', [-1, tall(2.2), 1, 0.3], paintNotice);
  add(D.notice.box.x, D.notice.box.z, 'nbox', [-0.5, tall(1.5) - 0.3, 0.5, 0.4], paintBox);
  for (const b of D.boards) { const { q, ry } = qRy(b.ry); add(b.x, b.z, 'cb' + q, [-1.4, tall(2) - 1, 1.4, 1], (g) => paintChalk(g, ry)); }
  for (const p of D.projectors) { const { q, ry } = qRy(p.ry); add(p.sx, p.sz, 'ps' + q, [-1.8, tall(2.7) - 1.2, 1.8, 1.2], (g) => paintScreenP(g, ry)); add(p.px, p.pz, 'pj', [-0.5, tall(1.1) - 0.3, 0.5, 0.4], paintProj); }
  { const f = D.fountain; add(f.x, f.z, 'fountain', [-f.rim - 0.2, tall(3), f.rim + 0.2, f.rim * K + 0.3], paintFountain); }

  // 칸으로 묶어 보이는 것만 찾는다
  const SG = 16, sgrid = new Map();
  for (const it of items) { const k = Math.floor(it.x / SG) + ',' + Math.floor(it.z / SG); (sgrid.get(k) || sgrid.set(k, []).get(k)).push(it); }
  // 그림 캐시(종류·방향마다 한 장, 화면 배율이 바뀌면 다시)
  const sprCache = new Map();
  function canvasOf(it) {
    let c = sprCache.get(it.key); if (c) return c;
    const sc = tileScale, [l, t, r, b] = it.box; c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil((r - l) * sc)); c.height = Math.max(1, Math.ceil((b - t) * sc));
    const x = c.getContext('2d'); x.setTransform(sc, 0, 0, sc, -l * sc, -t * sc); it.paint(x);
    sprCache.set(it.key, c); return c;
  }
  // 화면(ox, oy, vw, vh: 맵 px·눌린 px)에 걸치는 그림
  function sprites(ox, oy, vw, vh) {
    const out = [], m0x = ox / S + P.x0 - PAD - 4, m1x = (ox + vw) / S + P.x0 - PAD + 4;
    const m0z = oy / (S * K) + P.z0 - PAD - 2, m1z = (oy + vh) / (S * K) + P.z0 - PAD + 14;
    for (let i = Math.floor(m0x / SG); i <= Math.floor(m1x / SG); i++) for (let j = Math.floor(m0z / SG); j <= Math.floor(m1z / SG); j++) {
      const l = sgrid.get(i + ',' + j); if (!l) continue;
      for (const it of l) if (it.x >= m0x && it.x <= m1x && it.z >= m0z && it.z <= m1z) out.push(it);
    }
    return out;
  }
  // 한 장 그리기(g 는 main 의 변환: 맵 px × ZOOM × dpr). alpha 는 뒤에 사람이 있으면 흐리게
  // sway: 나무를 흔들 때 위쪽을 좌우로 미는 정도(m)
  function drawSprite(g, it, ox, oy, alpha = 1, sway = 0) {
    const c = canvasOf(it), [l, t, r, b] = it.box, X = (it.x - P.x0 + PAD) * S - ox, Y = it.zp * K - oy;
    if (alpha < 1) g.globalAlpha = alpha;
    if (sway) { // 밑동은 그대로 두고 위로 갈수록 옆으로 기울임
      g.save(); g.translate(X, Y); g.transform(1, 0, -sway / Math.max(1, -t), 1, 0, 0); g.drawImage(c, l * S, t * S, (r - l) * S, (b - t) * S); g.restore();
    } else g.drawImage(c, X + l * S, Y + t * S, (r - l) * S, (b - t) * S);
    if (alpha < 1) g.globalAlpha = 1;
  }
  // 이 그림이 화면 점(맵 px: sx, 눌린 sy)을 가리나(잎 부분)
  function covers(it, sx, sy) {
    const f = it.fade; if (!f) return false;
    const X = (it.x - P.x0 + PAD) * S, Y = it.zp * K;
    return sx > X + f[0] * S && sx < X + f[2] * S && sy > Y + f[1] * S && sy < Y + f[3] * S;
  }

  // ── 부딪힘(m 단위) ──
  const solids = D.colliders.filter((c) => c.r > 0.1);
  const C = D.concert;
  const rects = [...D.rects, { x0: C.x - C.w / 2 - 1.5, x1: C.x + C.w / 2 + 1.5, z0: C.z - C.d / 2, z1: C.z + C.d / 2, tag: 'stage' }]; // 무대는 올라가지 않음
  const GRID = 8, grid = new Map(); // 원을 칸으로 묶어 가까운 것만 본다
  for (const c of solids) { const k = Math.floor(c.x / GRID) + ',' + Math.floor(c.z / GRID); (grid.get(k) || grid.set(k, []).get(k)).push(c); }
  const pond = D.pond, fnt = D.fountain;
  // 물: 연못 물 안(타원, 0 가운데 · 1 물가), 분수 수반 안
  const pondE = (x, z, m = 0) => ((x - pond.x) / (pond.rx + m)) ** 2 + ((z - pond.z) / (pond.rz + m)) ** 2;
  const inPond = (x, z) => pondE(x, z, -BODY_R) < 1;
  const fntD = (x, z) => Math.hypot(x - fnt.x, z - fnt.z);
  const inFount = (x, z) => { const d = fntD(x, z); return d < fnt.rIn - BODY_R && d > fnt.pillar + BODY_R; };
  // mode: undefined 걷기 · 'cat' 고양이 · 'pond' 연못 안에서 수영(물 밖으로 못 나감) · 'fnt' 분수 안 · 'air' 점프 중(연못·분수 테두리를 넘을 수 있음)
  function blocked(x, z, mode) {
    if (mode === 'pond') return !inPond(x, z);
    if (mode === 'fnt') return !inFount(x, z);
    if (x < P.x0 - PAD + BODY_R || x > P.x1 + PAD - BODY_R || z < P.z0 - PAD + BODY_R || z > P.z1 + PAD - BODY_R) return true;
    if (mode !== 'air') {
      if (fntD(x, z) < fnt.rim + BODY_R) return true;
      if (pondE(x, z, pond.rim * 0.5 + BODY_R) < 1) return true;
    } else if (fntD(x, z) < fnt.pillar + BODY_R) return true;
    for (const r of rects) if (x > r.x0 - BODY_R && x < r.x1 + BODY_R && z > r.z0 - BODY_R && z < r.z1 + BODY_R) return true;
    if (mode === 'cat') return false; // 고양이: 물·울타리만 막힘(벤치·나무 사이로 빠져나감)
    const gi = Math.floor(x / GRID), gj = Math.floor(z / GRID);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = grid.get(gi + a + ',' + (gj + b)); if (l) for (const c of l) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + BODY_R) ** 2) return true; }
    return false;
  }
  // (x, z) 에서 (dx, dz) 만큼 움직이기: 작게 나눠 축마다 막히면 그 축만 멈춤(벽을 따라 미끄러짐)
  function step(x, z, dx, dz, mode) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1));
    for (let i = 0; i < n; i++) {
      const sx = dx / n, sz = dz / n;
      if (!blocked(x + sx, z + sz, mode)) { x += sx; z += sz; continue; }
      if (sx && !blocked(x + sx, z, mode)) x += sx; else if (sz && !blocked(x, z + sz, mode)) z += sz;
    }
    return { x, z };
  }

  // 앉을 자리: 벤치(자리 3)·책상 의자. 보는 방향은 3D 의 local +z = (sin ry, cos ry). h = 앉는 높이(화면 px)
  const seats = [], seatMap = new Map();
  for (const b of D.benches) for (const s of b.seats) { const o = { id: s.id, x: s.x, z: s.z, fx: Math.sin(b.ry), fz: Math.cos(b.ry), chair: b.chair, h: (b.chair ? 0.48 : 0.47) * HK * S }; seats.push(o); seatMap.set(o.id, o); }

  // 미니맵용: 공원 바닥 전체를 sc(1m 당 px) 로 그린 캔버스(세로는 게임과 같이 K 로 눌림) + 나무 수관
  function miniMap(sc) {
    const w = MAP_W / S, h = MAP_H / S, c = document.createElement('canvas'); c.width = Math.ceil(w * sc); c.height = Math.ceil(h * sc * K);
    const x = c.getContext('2d'); x.setTransform(sc, 0, 0, sc * K, (PAD - P.x0) * sc, (PAD - P.z0) * sc * K);
    pats = null; drawGround(x, P.x0 - PAD, P.z0 - PAD, P.x1 + PAD, P.z1 + PAD); pats = null; tiles.clear();
    const TC = { oak: '#2f6a2c', elm: '#367530', poplar: '#4b8236', pine: '#1f5132', round: '#336f2e', birch: '#5d8f3a', maple: '#c4562a', cherry: '#e58fae' };
    for (const t of D.trees) { circle(x, t.x + 0.4, t.z + 0.5, Math.max(1.2, t.r * 0.9), 'rgba(0,0,0,.18)'); circle(x, t.x, t.z, Math.max(1.2, t.r * 0.9), TC[t.k] || '#2f6a2c'); }
    return c;
  }
  // 물가 가장 가까운 바깥 자리(연못·분수에서 나올 때 뛰어 갈 곳)
  function shoreOut(x, z, which) {
    if (which === 'fnt') { const d = fntD(x, z) || 1, k = (fnt.rim + BODY_R + 0.5) / d; return { x: fnt.x + (x - fnt.x) * k, z: fnt.z + (z - fnt.z) * k }; }
    const a = Math.atan2((z - pond.z) / pond.rz, (x - pond.x) / pond.rx);
    for (let m = 0.9; m < 4; m += 0.3) { const q = { x: pond.x + Math.cos(a) * (pond.rx + pond.rim + m), z: pond.z + Math.sin(a) * (pond.rz + pond.rim + m) }; if (!blocked(q.x, q.z)) return q; }
    return { x: pond.x + Math.cos(a) * (pond.rx + pond.rim + 1.5), z: pond.z + Math.sin(a) * (pond.rz + pond.rim + 1.5) };
  }
  // 물가까지 거리(m, 물 안에서): 연못은 타원이라 대략
  const shoreDist = (x, z, which) => which === 'fnt' ? fnt.rIn - fntD(x, z) : (1 - Math.sqrt(pondE(x, z))) * Math.min(pond.rx, pond.rz);
  const treeItems = items.filter((it) => it.tree != null);

  return { MAP_W, MAP_H, toPx, toM, draw, sprites, drawSprite, covers, step, blocked, seats, seatMap, spawn: D.notice.spawn, inPond, inFount, shoreOut, shoreDist, miniMap, treeItems, fountain: fnt };
}
