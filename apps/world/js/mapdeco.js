// 맵 디테일 부품: 광장 바닥 무늬(분수 광장 동심원 화강암 포장·책상 광장 헤링본 벽돌), 판석 길, 몰딩 분수, 돌 상판 책상,
// 길가 소품(쓰레기통·음수대·자전거 거치대·안내판·볼라드), 생울타리·관목·바위. 모두 정적이라 map 의 statics 에 넣어 bake 된다.
import * as THREE from 'three';
import { mk, lit, at, rng, canvasTex } from './gfx.js';

const MOBILE = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
export const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;

// 고리 모양 블록 하나(가운데 c, 반지름 r0~r1, 각 a0~a1, 줄눈 g px)
function sett(x, c, s, r0, r1, a0, a1, g) {
  const ga = g / Math.max(1, r1 * s);
  x.beginPath(); x.arc(c, c, r1 * s - g / 2, a0 + ga, a1 - ga); x.arc(c, c, r0 * s + g / 2, a1 - ga, a0 + ga, true); x.closePath(); x.fill();
}

// 분수 광장(반지름 R): 화강암 사각 돌을 동심원으로, 길 방향 8줄은 밝은 돌 띠(나침반), 2m 마다 짙은 띠, 바깥 테 짙은 화강암
export function plazaTexture(R, r0 = 4.6) {
  const W = MOBILE ? 1024 : 2048;
  return canvasTex(W, W, (x, w) => {
    const c = w / 2, s = c / R, r = rng(41);
    x.fillStyle = '#7d756b'; x.fillRect(0, 0, w, w);
    const band = (rr) => Math.abs(((rr - r0) % 2.1) - 1.95) < 0.17;
    for (let rr = r0; rr < R - 0.6; rr += 0.3) {
      const n = Math.max(8, Math.round((2 * Math.PI * (rr + 0.15)) / 0.45)), off = r() * 6;
      for (let i = 0; i < n; i++) {
        const a0 = off + (i / n) * Math.PI * 2, a1 = off + ((i + 1) / n) * Math.PI * 2;
        x.fillStyle = band(rr) ? hsl(25, 8, 38 + r() * 8) : hsl(30 + r() * 14, 8 + r() * 10, 62 + r() * 12);
        sett(x, c, s, rr, rr + 0.3, a0, a1, 2);
      }
    }
    // 나침반 띠: 길 8방향(0·45·…도), 밝은 석회암
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      for (let rr = r0 + 0.6; rr < R - 0.7; rr += 0.6) {
        const da = 0.32 / rr; x.fillStyle = hsl(38, 22, 80 + r() * 6);
        sett(x, c, s, rr, rr + 0.6, a - da, a + da, 2);
      }
    }
    // 분수 둘레 띠 + 바깥 테두리(짙은 화강암 두 줄)
    for (const [a, b, l] of [[r0, r0 + 0.35, 34], [R - 0.6, R - 0.3, 30], [R - 0.3, R, 40]]) {
      const n = Math.round((2 * Math.PI * b) / 0.6);
      for (let i = 0; i < n; i++) { x.fillStyle = hsl(28, 6, l + r() * 6); sett(x, c, s, a, b, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2, 2); }
    }
    // 낡은 얼룩
    for (let i = 0; i < 90; i++) { const px = r() * w, py = r() * w, rr = 10 + r() * 60, g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, `rgba(60,50,40,${0.05 + r() * 0.06})`); g.addColorStop(1, 'rgba(60,50,40,0)'); x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
  });
}

// 책상 광장(반지름 R): 붉은 벽돌 헤링본 + 책상 밑 화강암 원판(테두리 두 줄) + 가운데로 모이는 화강암 띠 + 바깥 세운 벽돌 테
export function deskPlazaTexture(R, desks) {
  const W = MOBILE ? 1024 : 2048;
  return canvasTex(W, W, (x, w) => {
    const c = w / 2, s = c / R, r = rng(43);
    // 헤링본(벽돌 0.2×0.1m): 가로 벽돌 (k,k)u + 세로 벽돌 한 쌍을 (2u,-2u) 간격으로, 45도 돌려 깐다
    const u = 0.1 * s, N = Math.ceil(w / u);
    x.fillStyle = '#6e4a3a'; x.fillRect(0, 0, w, w);
    x.save(); x.translate(c, c); x.rotate(Math.PI / 4);
    for (let k = -N; k <= N; k++) for (let m = -N; m <= N; m++) {
      const px = (k + 2 * m) * u, py = (k - 2 * m) * u;
      if (px * px + py * py > w * w * 0.55) continue;
      x.fillStyle = hsl(10 + r() * 10, 45 + r() * 15, 34 + r() * 12); x.fillRect(px + 0.8, py + 0.8, 2 * u - 1.6, u - 1.6);
      x.fillStyle = hsl(10 + r() * 10, 45 + r() * 15, 34 + r() * 12); x.fillRect(px + 0.8, py + u + 0.8, u - 1.6, 2 * u - 1.6);
    }
    x.restore();
    const ring = (cx, cy, rr, wdt, col) => { x.strokeStyle = col; x.lineWidth = wdt * s; x.beginPath(); x.arc(cx, cy, rr * s, 0, Math.PI * 2); x.stroke(); };
    // 가운데에서 둘레 책상으로 가는 띠
    x.lineCap = 'butt';
    for (const [dx, dz] of desks) if (dx || dz) { x.strokeStyle = '#b8b0a2'; x.lineWidth = 0.5 * s; x.beginPath(); x.moveTo(c, c); x.lineTo(c + dx * s, c + dz * s); x.stroke(); }
    for (const [dx, dz] of desks) {
      const cx = c + dx * s, cy = c + dz * s;
      x.fillStyle = '#c9c1b2'; x.beginPath(); x.arc(cx, cy, 2.15 * s, 0, Math.PI * 2); x.fill();
      // 원판도 돌 조각(동심 두 줄)
      for (const [a, b] of [[0, 1.2], [1.2, 1.75]]) { const n = b < 1.3 ? 10 : 18; for (let i = 0; i < n; i++) { x.fillStyle = hsl(35, 10, 70 + r() * 10); x.save(); x.translate(cx - c, cy - c); sett(x, c, s, a, b, (i / n) * 6.283, ((i + 1) / n) * 6.283, 2); x.restore(); } }
      ring(cx, cy, 1.95, 0.4, '#5f5a52'); ring(cx, cy, 2.15, 0.06, '#3f3a34');
    }
    // 바깥 테: 세운 벽돌(soldier course) + 화강암 줄
    const n = Math.round((2 * Math.PI * R) / 0.1);
    for (let i = 0; i < n; i++) { x.fillStyle = hsl(8 + r() * 8, 40, 28 + r() * 8); sett(x, c, s, R - 0.75, R - 0.35, (i / n) * 6.283, ((i + 1) / n) * 6.283, 1.5); }
    ring(c, c, R - 0.18, 0.36, '#9d958a');
    for (let i = 0; i < 70; i++) { const px = r() * w, py = r() * w, rr = 10 + r() * 50, g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(40,30,25,.07)'); g.addColorStop(1, 'rgba(40,30,25,0)'); x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
  });
}

// 판석 길(가로 = 길 폭 전체, 세로 = 3m): 줄마다 높이가 다른 사각 판석, 짙은 줄눈. 세로로 이어진다
export function flagTexture() {
  return canvasTex(256, 256, (x, w, h) => {
    const r = rng(47);
    x.fillStyle = '#857a6a'; x.fillRect(0, 0, w, h);
    const rows = []; let tot = 0; while (tot < h) { const rh = 34 + r() * 30; rows.push(rh); tot += rh; }
    const k = h / tot; let y = 0;
    for (const rh0 of rows) {
      const rh = rh0 * k; let xx = -r() * 40;
      while (xx < w) {
        const sw = 50 + r() * 70, v = r();
        x.fillStyle = hsl(32 + r() * 10, 10 + r() * 10, 62 + v * 14); x.fillRect(xx + 2, y + 2, sw - 4, rh - 4);
        // 결·얼룩
        for (let i = 0; i < 6; i++) { x.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(60,50,40,.08)'; x.fillRect(xx + 2 + r() * (sw - 8), y + 2 + r() * (rh - 8), 2 + r() * 10, 1 + r() * 3); }
        xx += sw;
      }
      y += rh;
    }
    // 가장자리 한 줄은 작은 돌(경계석 안쪽)
    for (const ex of [0, w - 14]) for (let yy = 0; yy < h; yy += 16) { x.fillStyle = hsl(30, 8, 48 + r() * 10); x.fillRect(ex + 1, yy + 1, 12, 14); }
  }, { repeat: [1, 1] });
}

// 분수 수반 바닥: 청록 모자이크 + 동심 띠
export function basinTexture() {
  return canvasTex(512, 512, (x, w) => {
    const c = w / 2, r = rng(53), s = c / 4.0;
    x.fillStyle = '#2f5d63'; x.fillRect(0, 0, w, w);
    for (let rr = 0.9; rr < 4.0; rr += 0.16) {
      const n = Math.round((2 * Math.PI * rr) / 0.16), band = Math.round(rr / 0.16) % 7 === 0;
      for (let i = 0; i < n; i++) { x.fillStyle = band ? hsl(42, 40, 60 + r() * 10) : hsl(178 + r() * 20, 30 + r() * 20, 34 + r() * 14); sett(x, c, s, rr, rr + 0.16, (i / n) * 6.283, ((i + 1) / n) * 6.283, 1.5); }
    }
  });
}

// 책상 상판: 밝은 대리석 + 가운데 체스판 상감 + 테두리 띠
export function deskTopTexture() {
  return canvasTex(512, 512, (x, w) => {
    const c = w / 2, r = rng(59);
    x.fillStyle = '#ddd6c9'; x.fillRect(0, 0, w, w);
    for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(120,110,100,${0.06 + r() * 0.1})`; x.lineWidth = 1 + r() * 2; x.beginPath(); let px = r() * w, py = r() * w; x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 120; py += (r() - 0.3) * 80; x.lineTo(px, py); } x.stroke(); }
    const q = w * 0.07; // 칸 7cm(상판 지름 2m 기준 512px)
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? 'rgba(70,62,55,.55)' : 'rgba(245,240,230,.55)'; x.fillRect(c - 4 * q + i * q, c - 4 * q + j * q, q, q); }
    x.strokeStyle = 'rgba(70,62,55,.6)'; x.lineWidth = 3; x.strokeRect(c - 4 * q - 4, c - 4 * q - 4, 8 * q + 8, 8 * q + 8);
    x.strokeStyle = 'rgba(90,80,70,.5)'; x.lineWidth = 6; x.beginPath(); x.arc(c, c, c * 0.88, 0, 6.283); x.stroke();
    x.lineWidth = 2; x.beginPath(); x.arc(c, c, c * 0.84, 0, 6.283); x.stroke();
  });
}

// ── 분수: 몰딩 테두리·계단·장식 기둥·갈빗대 접시·꼭대기 항아리 ──
export function fountainParts(f, stone, stone2) {
  const rimP = [[4.62, 0], [4.62, 0.09], [4.54, 0.12], [4.5, 0.18], [4.47, 0.42], [4.53, 0.45], [4.53, 0.52], [4.47, 0.55]];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; rimP.push([4.235 + Math.cos(a) * 0.235, 0.58 + Math.sin(a) * 0.075]); }
  rimP.push([4.0, 0.12]);
  f.add(mk(lathe(rimP, 128), stone));
  f.add(mk(lathe([[5.3, 0], [5.3, 0.035], [5.27, 0.05], [4.62, 0.05]], 128), stone2)); // 둘레 낮은 계단
  // 바깥 벽 기둥 장식 16개
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, p = mk(new THREE.BoxGeometry(0.16, 0.24, 0.05), stone2); p.position.set(Math.cos(a) * 4.5, 0.3, Math.sin(a) * 4.5); p.rotation.y = -a + Math.PI / 2; f.add(p); }
  // 받침 기둥: 받침·허리·세로 홈·띠·주두
  f.add(mk(lathe([[0, 0.12], [0.95, 0.12], [0.95, 0.28], [0.86, 0.34], [0.8, 0.42], [0.64, 0.5], [0.57, 0.6], [0.52, 0.66], [0.5, 1.46], [0.56, 1.52], [0.62, 1.6], [0.6, 1.68], [0.46, 1.78], [0.42, 2.06], [0, 2.06]], 48), stone2));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, fl = mk(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 6), stone); fl.position.set(Math.cos(a) * 0.5, 1.06, Math.sin(a) * 0.5); f.add(fl); }
  f.add(at(mk(new THREE.TorusGeometry(0.53, 0.035, 8, 40).rotateX(Math.PI / 2), stone), 0, 0.68, 0));
  // 받침 둘레 소용돌이 장식 4개
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4, sc = mk(new THREE.TorusGeometry(0.2, 0.06, 8, 16, Math.PI * 1.3), stone); sc.position.set(Math.cos(a) * 0.78, 0.48, Math.sin(a) * 0.78); sc.rotation.y = -a; f.add(sc); }
  // 아래 접시: 밑면이 둥글게 벌어지고 가장자리 몰딩, 안은 물(2.46) 아래
  f.add(mk(lathe([[0.42, 2.0], [0.62, 2.04], [1.0, 2.13], [1.4, 2.25], [1.75, 2.36], [1.93, 2.42], [1.98, 2.47], [1.96, 2.52], [1.88, 2.53], [1.8, 2.47], [0, 2.43]], 72), stone));
  f.add(at(mk(new THREE.TorusGeometry(1.96, 0.035, 8, 72).rotateX(Math.PI / 2), stone2), 0, 2.405, 0));
  const ribs = (n, r0, y0, r1, y1, th) => {
    const len = Math.hypot(r1 - r0, y1 - y0), ang = Math.atan2(y1 - y0, r1 - r0);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, g = new THREE.Group(); g.rotation.y = -a; const b = mk(new THREE.BoxGeometry(len, th, 0.05), stone2); b.position.set((r0 + r1) / 2, (y0 + y1) / 2 - th * 0.45, 0); b.rotation.z = ang; g.add(b); f.add(g); }
  };
  ribs(16, 0.55, 2.03, 1.85, 2.39, 0.07);
  // 위 기둥과 위 접시(물 3.8)
  f.add(mk(lathe([[0, 2.43], [0.38, 2.43], [0.4, 2.5], [0.3, 2.6], [0.23, 2.9], [0.29, 3.18], [0.36, 3.28], [0.3, 3.38], [0.27, 3.5], [0, 3.5]], 32), stone2));
  f.add(mk(lathe([[0.27, 3.45], [0.5, 3.52], [0.8, 3.63], [1.0, 3.73], [1.06, 3.8], [1.04, 3.85], [0.96, 3.85], [0.92, 3.79], [0, 3.77]], 56), stone));
  ribs(10, 0.3, 3.48, 0.98, 3.72, 0.05);
  // 꼭대기 항아리 + 솔방울 장식
  f.add(mk(lathe([[0, 3.77], [0.2, 3.79], [0.22, 3.85], [0.14, 3.92], [0.1, 4.0], [0.18, 4.1], [0.23, 4.2], [0.2, 4.28], [0.12, 4.32], [0.09, 4.38], [0.12, 4.42], [0, 4.44]], 32), stone2));
  const cone = mk(new THREE.ConeGeometry(0.09, 0.22, 10), stone); cone.position.y = 4.54; f.add(cone);
}

// ── 책상: 돌 상판(몰딩 가장자리) + 주철 받침(다리 셋) ──
export function deskParts(g, topMat, stone, iron) {
  g.add(mk(lathe([[0, 0.72], [0.9, 0.72], [0.97, 0.735], [1.01, 0.755], [1.02, 0.78], [1.0, 0.797], [0, 0.797]], 48), stone));
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.985, 48), topMat); top.rotation.x = -Math.PI / 2; top.position.y = 0.799; top.receiveShadow = true; g.add(top);
  g.add(mk(lathe([[0, 0.02], [0.2, 0.02], [0.16, 0.08], [0.09, 0.16], [0.075, 0.6], [0.11, 0.66], [0.26, 0.7], [0.3, 0.72], [0, 0.72]], 24), iron));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2, l = new THREE.Group(); l.rotation.y = a; g.add(l);
    const leg = mk(new THREE.TorusGeometry(0.22, 0.03, 6, 14, Math.PI / 2), iron); leg.position.set(0.08, 0.23, 0); leg.rotation.set(0, 0, -Math.PI / 2); l.add(leg);
    const ft = mk(new THREE.SphereGeometry(0.05, 10, 8), iron); ft.scale.y = 0.5; ft.position.set(0.31, 0.025, 0); l.add(ft);
  }
}

// ── 길가 소품 ──
export function makeProps(iron) {
  const green = lit('#2f4a35', { flat: false, rough: 0.5 }), steel = lit('#9aa1a8', { flat: false, rough: 0.35 }), dark = lit('#1b1d20', { flat: false, rough: 0.6 });
  const wood = lit('#7a5230', { rough: 0.8 }), stoneM = lit('#cfc7b8', { flat: false, rough: 0.7 });
  return {
    // 철망 쓰레기통(초록 철 + 검은 뚜껑)
    trash() {
      const g = new THREE.Group();
      g.add(at(mk(new THREE.CylinderGeometry(0.3, 0.27, 0.86, 18, 1, true), green), 0, 0.45, 0));
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = mk(new THREE.BoxGeometry(0.035, 0.88, 0.02), iron); b.position.set(Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3); b.rotation.y = -a; g.add(b); }
      for (const y of [0.08, 0.5, 0.88]) g.add(at(mk(new THREE.TorusGeometry(0.3, 0.02, 6, 24).rotateX(Math.PI / 2), iron), 0, y, 0));
      g.add(at(mk(new THREE.CylinderGeometry(0.33, 0.31, 0.06, 18), dark), 0, 0.92, 0));
      g.add(at(mk(new THREE.SphereGeometry(0.32, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark), 0, 0.94, 0));
      return g;
    },
    // 음수대: 돌 기둥 + 철 그릇
    drink() {
      const g = new THREE.Group();
      g.add(mk(lathe([[0, 0], [0.28, 0], [0.28, 0.08], [0.2, 0.14], [0.16, 0.82], [0.24, 0.9], [0.24, 0.95], [0, 0.95]], 20), stoneM));
      g.add(mk(lathe([[0, 0.94], [0.08, 0.94], [0.24, 0.98], [0.27, 1.03], [0.24, 1.04], [0.2, 1.0], [0, 0.99]], 24), steel));
      g.add(at(mk(new THREE.CylinderGeometry(0.02, 0.025, 0.12, 8), steel), 0.05, 1.05, 0));
      g.add(at(mk(new THREE.BoxGeometry(0.06, 0.03, 0.08), steel), 0, 0.55, 0.17));
      return g;
    },
    // 자전거 거치대: ∩ 모양 철 고리 다섯
    rack() {
      const g = new THREE.Group();
      for (let i = 0; i < 5; i++) { const t = mk(new THREE.TorusGeometry(0.34, 0.03, 8, 18, Math.PI), steel); t.position.set((i - 2) * 0.6, 0.45, 0); g.add(t); for (const s of [-1, 1]) g.add(at(mk(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), steel), (i - 2) * 0.6 + s * 0.34, 0.225, 0)); }
      return g;
    },
    // 안내판: 나무 틀 + 지도 그림 + 지붕
    board(mapTex) {
      const g = new THREE.Group();
      for (const s of [-1, 1]) g.add(at(mk(new THREE.BoxGeometry(0.1, 2.0, 0.1), wood), s * 0.65, 1.0, 0));
      g.add(at(mk(new THREE.BoxGeometry(1.3, 0.9, 0.06), wood), 0, 1.35, 0));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.78), new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.8 })); face.position.set(0, 1.35, 0.032); g.add(face);
      const roof = mk(new THREE.BoxGeometry(1.55, 0.06, 0.4), dark); roof.position.set(0, 2.02, 0); roof.rotation.x = 0.12; g.add(roof);
      return g;
    },
    // 볼라드(길 입구 작은 돌 기둥)
    bollard() { return mk(lathe([[0, 0], [0.16, 0], [0.16, 0.06], [0.13, 0.1], [0.12, 0.62], [0.14, 0.66], [0.1, 0.72], [0, 0.74]], 16), stoneM); },
    // 큰 돌 화분 + 꽃(광장 둘레)
    urn(flowers) {
      const g = new THREE.Group();
      g.add(mk(lathe([[0, 0], [0.32, 0], [0.32, 0.12], [0.2, 0.2], [0.18, 0.32], [0.3, 0.42], [0.5, 0.6], [0.56, 0.72], [0.52, 0.76], [0, 0.7]], 28), stoneM));
      const soil = mk(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 20), lit('#4a3423')); soil.position.y = 0.73; g.add(soil);
      const bush = mk(new THREE.IcosahedronGeometry(0.45, 1), lit('#3f7f3a')); bush.scale.y = 0.6; bush.position.y = 0.88; g.add(bush);
      const r = rng(61 + flowers.length);
      for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = r() * 0.38, b = mk(new THREE.IcosahedronGeometry(0.06, 0), flowers[Math.floor(r() * flowers.length)]); b.position.set(Math.cos(a) * d, 0.95 + r() * 0.15, Math.sin(a) * d); g.add(b); }
      return g;
    },
  };
}

// 안내판 지도 그림(공원을 단순하게)
export function mapBoardTexture() {
  return canvasTex(256, 172, (x, w, h) => {
    x.fillStyle = '#efe6cf'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#9cc77e'; x.fillRect(14, 14, w - 28, h - 40);
    x.strokeStyle = '#e8dcc0'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(w / 2, 14); x.lineTo(w / 2, h - 26); x.moveTo(14, (h - 12) / 2); x.lineTo(w - 14, (h - 12) / 2); x.moveTo(30, 24); x.lineTo(w - 30, h - 36); x.moveTo(w - 30, 24); x.lineTo(30, h - 36); x.stroke();
    x.fillStyle = '#d6cdb8'; x.beginPath(); x.arc(w / 2, (h - 12) / 2, 14, 0, 6.28); x.fill();
    x.fillStyle = '#5b9fd0'; x.beginPath(); x.arc(w / 2, (h - 12) / 2, 6, 0, 6.28); x.fill();
    x.beginPath(); x.ellipse(52, 40, 22, 13, 0, 0, 6.28); x.fill();
    x.fillStyle = '#c9a27a'; x.beginPath(); x.arc(w / 2, h - 46, 12, 0, 6.28); x.fill();
    x.fillStyle = '#cc0000'; x.beginPath(); x.arc(w / 2 + 20, (h - 12) / 2 + 12, 5, 0, 6.28); x.fill();
    x.fillStyle = '#333'; x.font = '800 14px Inter, sans-serif'; x.textAlign = 'center'; x.fillText('EP WORLD PARK', w / 2, h - 8);
  });
}
