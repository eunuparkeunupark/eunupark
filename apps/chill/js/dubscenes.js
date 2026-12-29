// 더빙 게임의 만화 장면(직접 쓰고 그린 것, 파일 없음). 화면은 960×540 좌표에 draw(g, t, st) 로 그린다.
// st = { i 지금 대사 번호, k 그 대사 안 0~1, m(who) 입 벌림 0~1 }. 대사 하나 = { w 인물 번호, d 초, t 글 }.
const T2 = Math.PI * 2;
import { L } from './i18n.js';
const ln = (w, d, t) => ({ w, d, t });
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (v) => { v = cl(v); return v * v * (3 - 2 * v); };
const R = (n) => { const q = Math.sin(n * 91.7) * 43758.5453; return q - Math.floor(q); };
let g = null, T = 0; // 지금 그리는 화면(한 번에 하나만 그린다)
const box = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const cir = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, T2); g.fill(); };
const ell = (x, y, a, b, c, q = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(0, a), Math.max(0, b), q, 0, T2); g.fill(); };
const pol = (p, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.closePath(); g.fill(); };
const line = (p, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(p[i], p[i + 1]) : g.moveTo(p[0], p[1]); g.stroke(); };
const curve = (x0, y0, x1, y1, x2, y2, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x1, y1, x2, y2); g.stroke(); };
const grad = (y0, y1, ...c) => { const q = g.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => q.addColorStop(i / (c.length - 1), v)); return q; };
const word = (t, x, y, s, c, f = '900') => { g.font = `${f} ${s}px Inter,"Asta Sans",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y); };
const at = (x, y, s, q, f) => { g.save(); g.translate(x, y); if (q) g.rotate(q); g.scale(s, Math.abs(s)); f(); g.restore(); };
const zoom = (x, y, z) => { g.translate(480, 270); g.scale(z, z); g.translate(-x, -y); };
// 화면이 지금 말하는 사람 쪽으로 천천히 당겨짐
const shot = (st, list) => { const a = list[Math.max(0, st.i - 1)] || list[0], b = list[st.i] || list[0], k = st.i ? ease(st.k * 5) : 1; zoom(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + st.k * 0.04); };
const blink = (n) => ((T + n * 1.7) % 3.4 < 0.12 ? 0.1 : 1);

// 눈·눈썹·입: mood = '' | angry | sad | shock | smug | happy
function eyes(dx, y, r, o, n = 0) {
  const b = blink(n), k = o.mood === 'shock' ? 1.45 : 1;
  for (const s of [-1, 1]) {
    const x = s * dx + (o.look || 0) * r * 0.5;
    if (o.mood === 'happy') { curve(x - r, y + r * 0.3, x, y - r * 1.1, x + r, y + r * 0.3, r * 0.55, '#1b1b1f'); continue; }
    if (o.white || o.mood === 'shock') ell(s * dx, y, r * 1.75, r * 1.95 * b * (k > 1 ? 1.1 : 1), '#fff');
    ell(x, y, r * (k > 1 ? 0.75 : 1), r * (k > 1 ? 0.75 : 1.15) * b, '#1b1b1f'); if (b === 1) cir(x - r * 0.3, y - r * 0.4, r * 0.32, '#fff');
    if (o.mood === 'smug') { g.fillStyle = o.lid || '#e8b48c'; g.fillRect(s * dx - r * 1.8, y - r * 2, r * 3.6, r * 1.7); line([s * dx - r * 1.5, y - r * 0.3, s * dx + r * 1.5, y - r * 0.3], r * 0.35, '#1b1b1f'); }
    if (o.mood === 'sad') { const q = (T * 0.9 + (s > 0 ? 0.4 : 0)) % 1; ell(s * dx + r * 0.6, y + r * 1.6 + q * r * 5, r * 0.45, r * 0.7, `rgba(80,170,255,${1 - q})`); }
  }
  const bw = o.brow || '#3a2a22'; if (o.brow === 0) return;
  for (const s of [-1, 1]) { const a = { angry: [-1.6, -2.7], sad: [-2.9, -1.9], shock: [-3.6, -3.6] }[o.mood] || [-2.5, -2.5]; line([s * (dx - r * 1.1), y + a[0] * r, s * (dx + r * 1.2), y + a[1] * r], r * 0.55, bw); }
}
function mouth(x, y, w, m, o) {
  if (m > 0.06) { const h = w * (0.18 + m * 0.75); ell(x, y + h * 0.25, w * (0.62 + m * 0.12), h, '#5a1420'); g.save(); g.beginPath(); g.ellipse(x, y + h * 0.25, w * (0.62 + m * 0.12), h, 0, 0, T2); g.clip(); ell(x, y + h * 1.1, w * 0.5, h * 0.7, '#ef6b7b'); g.fillStyle = '#fff'; g.fillRect(x - w, y - h, w * 2, h * 0.55); g.restore(); return; }
  if (o.mood === 'shock') { ell(x, y + w * 0.2, w * 0.3, w * 0.42, '#5a1420'); return; }
  const c = o.mood === 'angry' || o.mood === 'sad' ? -0.45 : o.mood === 'smug' ? 0.25 : 0.4; curve(x - w * 0.6, y - c * w * 0.2, x, y + c * w, x + w * 0.6, y - c * w * (o.mood === 'smug' ? 0.8 : 0.2), w * 0.16, '#5a1420');
}
// 사람(허리 위). 머리 반지름 70, 원점은 턱 아래 목. o: skin top top2 hair hs(머리 모양) mood look n(깜빡임) arm glass
function man(x, y, s, m, o) {
  const bob = m * 5 + Math.sin(T * 2 + (o.n || 0)) * 2, sk = o.skin || '#f6cba6', h = o.hair || '#2b211d';
  at(x, y + 0, s, o.tilt || 0, () => {
    if (o.hs === 'long') box(-86, -140 - bob, 172, 230, 80, h);
    if (o.hs === 'bun') { cir(0, -196 - bob, 38, h); }
    g.fillStyle = o.top || '#4c6ef5'; g.beginPath(); g.moveTo(-34, 0); g.quadraticCurveTo(-108, 14, -122, 90); g.lineTo(-136, 330); g.lineTo(136, 330); g.lineTo(122, 90); g.quadraticCurveTo(108, 14, 34, 0); g.fill();
    box(-24, -34, 48, 60, 18, sk); pol([-34, -2, 0, 52, 34, -2, 18, -8, -18, -8], o.top2 || '#fff'); box(-22, -30, 44, 44, 18, sk);
    if (o.body) o.body();
    at(0, -92 - bob, 1, (o.nod || 0) + Math.sin(T * 9) * m * 0.03, () => {
      for (const q of [-1, 1]) cir(q * 74, 8, 15, sk);
      ell(0, 0, 74, 80, sk); ell(-44, 32, 15, 9, 'rgba(255,110,110,.3)'); ell(44, 32, 15, 9, 'rgba(255,110,110,.3)');
      const H = { // 앞머리
        short: () => { g.fillStyle = h; g.beginPath(); g.moveTo(-80, 0); g.bezierCurveTo(-96, -110, 96, -118, 80, 0); g.quadraticCurveTo(66, -34, 48, -40); g.quadraticCurveTo(-10, -18, -56, -46); g.quadraticCurveTo(-68, -30, -80, 0); g.fill(); },
        long: () => { g.fillStyle = h; g.beginPath(); g.moveTo(-82, 20); g.bezierCurveTo(-98, -112, 98, -112, 82, 20); g.quadraticCurveTo(72, -40, 14, -58); g.quadraticCurveTo(-50, -44, -82, 20); g.fill(); },
        bun: () => { g.fillStyle = h; g.beginPath(); g.moveTo(-80, 6); g.bezierCurveTo(-94, -112, 94, -112, 80, 6); g.quadraticCurveTo(64, -46, 0, -54); g.quadraticCurveTo(-64, -46, -80, 6); g.fill(); },
        sage: () => { cir(0, -92, 24, h); box(-30, -84, 60, 12, 6, '#8d2f2f'); g.fillStyle = h; g.beginPath(); g.moveTo(-80, 26); g.bezierCurveTo(-94, -104, 94, -104, 80, 26); g.quadraticCurveTo(66, -40, 0, -50); g.quadraticCurveTo(-66, -40, -80, 26); g.fill(); },
        cap: () => { g.fillStyle = o.cap || '#e03131'; g.beginPath(); g.moveTo(-80, -30); g.bezierCurveTo(-88, -118, 88, -118, 80, -30); g.fill(); box(-6, -46, 116, 18, 9, o.cap2 || '#b02525'); },
      }[o.hs]; if (H) H();
      eyes(28, 0, 9, { ...o, lid: sk, brow: o.brow ?? h }, o.n); if (o.glass) for (const q of [-1, 1]) { g.strokeStyle = '#222'; g.lineWidth = 5; g.beginPath(); g.arc(q * 28, 0, 21, 0, T2); g.stroke(); }
      curve(-4, 16, 2, 24, 7, 17, 4, 'rgba(150,80,50,.5)');
      if (o.beard) { g.fillStyle = h; g.beginPath(); g.moveTo(-64, 32); g.quadraticCurveTo(0, 26, 64, 32); g.quadraticCurveTo(50, 120, 0, 190 + Math.sin(T * 2) * 5); g.quadraticCurveTo(-50, 120, -64, 32); g.fill(); mouth(0, 48, 26, m, o); for (const q of [-1, 1]) curve(0, 34, q * 26, 28, q * 44, 58, 13, h); } else mouth(0, 42, 26, m, o);
    });
  });
}
const arm = (x0, y0, x1, y1, x2, y2, w, c, sk = '#f6cba6') => { line([x0, y0, x1, y1, x2, y2], w, c); cir(x2, y2, w * 0.56, sk); };
const speed = (c = '#fff') => { for (let i = 0; i < 30; i++) { const a = (i / 30) * T2 + R(i) * 0.15, r = 300 + R(i + Math.floor(T * 12)) * 80; pol([480 + Math.cos(a) * r, 270 + Math.sin(a) * r * 0.7, 480 + Math.cos(a - 0.03) * 700, 270 + Math.sin(a - 0.03) * 700, 480 + Math.cos(a + 0.03) * 700, 270 + Math.sin(a + 0.03) * 700], c); } };

// ── 1. 막장 드라마 ──
const drama = {
  id: 'drama', name: L('돈봉투 드라마', 'The Envelope'), cast: L(['사모님', '민지', '준호'], ['Mrs. Kim', 'Minji', 'Junho']), pitch: [235, 290, 150], bgm: 'sad',
  lines: [ln(0, 3.4, L('이 돈 받고, 우리 아들이랑 헤어져!', 'Take this money and leave my son!')), ln(1, 3.2, L('어머님… 저 그런 사람 아니에요!', 'Ma\'am… I\'m not that kind of person!')), ln(0, 3.6, L('부족해? 그럼 떡볶이 쿠폰도 얹어 줄게.', 'Not enough? I\'ll add some sushi coupons.')), ln(1, 2.4, L('…몇 장인데요?', '…How many?')), ln(2, 3, L('엄마! 지금 뭐 하시는 거예요!', 'Mom! What are you doing?!')), ln(0, 4, L('준호야, 사실 넌… 시장에서 주워 왔다.', 'Junho, the truth is… we found you at a market.')), ln(2, 3.6, L('뭐라고요?! 그럼 제 진짜 엄마는요?', 'What?! Then who is my real mother?')), ln(1, 3.4, L('오빠… 사실 그게… 나야.', 'Honey… actually… it\'s me.')), ln(0, 3, L('물! 누가 물 좀 가져와!', 'Water! Somebody get me water!'))],
  sfx: [[13, 'boom'], [20, 'boom'], [26.3, 'boom']],
  draw(t, st) {
    const i = st.i, late = i >= 4;
    shot(st, [[330, 250, 1.35], [640, 250, 1.4], [430, 260, 1.2], [660, 240, 1.75], [480, 250, 1.15], [280, 240, 1.5], [480, 235, 1.8], [700, 240, 1.7], [480, 270, 1.05]]);
    g.fillStyle = grad(0, 400, '#6d2e3a', '#8f4450'); g.fillRect(-200, -200, 1400, 900); for (let x = -200; x < 1200; x += 60) { g.fillStyle = 'rgba(255,220,180,.07)'; g.fillRect(x, -200, 26, 640); }
    box(360, 40, 240, 170, 8, '#d9a441'); box(376, 56, 208, 138, 4, '#e9ddc7'); ell(480, 130, 44, 52, '#b98d6d'); ell(480, 176, 70, 32, '#46303a');
    for (const x of [120, 840]) { g.fillStyle = grad(0, 420, '#b33a4d', '#7c2434'); g.fillRect(x - 90, -200, 180, 700); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(40,0,15,.16)'; g.fillRect(x - 78 + k * 30, -200, 11, 700); } }
    line([480, -200, 480, -10], 5, '#d9a441'); for (const q of [-1, 0, 1]) { cir(480 + q * 46, 6 + Math.abs(q) * -8, 34, 'rgba(255,240,180,.25)'); cir(480 + q * 46, 6 + Math.abs(q) * -8, 12, '#fff6cf'); }
    if (late) man(480, 300 + (1 - ease(i === 4 ? st.k * 8 : 1)) * 260, 0.92, st.m(2), { hs: 'short', top: '#26304a', top2: '#fff', mood: i >= 6 ? 'shock' : 'angry', n: 3, look: i === 7 ? 1 : -1, body: () => pol([-8, 40, 8, 40, 14, 120, 0, 140, -14, 120], '#c0392b') });
    man(270, 330, 1, st.m(0), { hs: 'bun', hair: '#4a2c3a', top: '#7b2d8b', top2: '#f2d7ee', mood: i === 8 ? 'shock' : i === 5 ? 'smug' : i === 2 ? 'smug' : i < 5 ? 'angry' : '', look: 1, n: 1, body: () => { for (let k = -4; k <= 4; k++) cir(k * 11, 22 + (16 - k * k) * 1.4, 7, '#fff8ea'); } });
    man(700, 330, 1, st.m(1), { hs: 'long', hair: '#3a2417', top: '#f3a6b8', mood: i === 1 ? 'sad' : i === 3 ? 'smug' : i === 7 ? 'sad' : i < 3 ? 'sad' : 'shock', look: -1, n: 2 });
    box(-200, 440, 1400, 300, 0, '#5a3524'); box(60, 420, 840, 40, 16, '#7a4a30'); box(150, 398, 60, 30, 8, '#fff'); box(790, 392, 38, 36, 6, 'rgba(200,235,255,.7)');
    const k = i === 0 ? ease(st.k * 3) : 1, ex = 380 + k * 120; if (i < 4) { arm(230, 400, 300, 440, ex - 70, 408, 30, '#7b2d8b'); g.save(); g.translate(ex, 402); g.rotate(-0.08); box(-62, -26, 124, 52, 5, '#fff7e6'); pol([-62, -24, 0, 12, 62, -24], '#eadcc0'); for (let n = 0; n < 3; n++) box(-46 + n * 5, -40 - n * 5, 84, 22, 2, n % 2 ? '#8fcf9b' : '#7bbf88'); g.restore(); }
    if (i === 2 || i === 3) { const q = i === 2 ? ease((st.k - 0.35) * 5) : 1; for (let n = 0; n < 2; n++) at(500 + n * 62, 400 - (1 - q) * 200, 0.9, n * 0.12 - 0.2, () => { box(-30, -16, 60, 32, 5, '#ff6b4a'); word(L('떡볶이', 'SUSHI'), 0, 1, 15, '#fff'); }); }
    if (i === 8) { for (let n = 0; n < 26; n++) { const q = (st.k * 1.6 + R(n) * 0.5) % 1; ell(300 + q * 420 + R(n + 5) * 40, 250 - Math.sin(q * 3) * 130 + R(n + 9) * 90, 7, 10, 'rgba(150,215,255,.9)'); } }
    g.setTransform(...st.base); if ((i === 5 || i === 7) && st.k > 0.62) { g.globalAlpha = 0.5; speed('#1a0d12'); g.globalAlpha = 1; }
  },
};

// ── 2. 우주선 ──
function robot(x, y, s, m, o = {}) { at(x, y, s, Math.sin(T * 3) * 0.02, () => { box(-90, 20, 180, 220, 30, '#aeb9c4'); box(-54, 56, 108, 60, 12, '#5b6875'); for (let k = 0; k < 3; k++) cir(-30 + k * 30, 86, 9, (T * 3 + k) % 3 < 1 ? '#ff6b6b' : ['#ffd43b', '#69db7c', '#4dabf7'][k]); box(-18, -10, 36, 34, 6, '#7d8994'); box(-92, -150, 184, 146, 40, '#cfd8df'); box(-74, -128, 148, 96, 28, '#22303c'); for (const q of [-1, 1]) { o.mood === 'happy' ? curve(q * 34 - 14, -78, q * 34, -104, q * 34 + 14, -78, 8, '#7ff0ff') : ell(q * 34, -86, 13, 15 * blink(5), '#7ff0ff'); cir(q * 98, -78, 16, '#8b98a5'); } for (let k = 0; k < 7; k++) { const h = 4 + m * 22 * Math.abs(Math.sin(T * 20 + k * 1.3)); box(-36 + k * 11, -48 - h / 2, 7, h, 3, '#7ff0ff'); } line([0, -150, 0, -182], 7, '#8b98a5'); cir(0, -190, 12, Math.sin(T * 8) > 0 ? '#ff5252' : '#a33'); }); }
function alien(x, y, s, m, o = {}) { at(x, y, s, 0, () => { for (const q of [-1, 1]) { curve(q * 40, -120, q * 70, -190, q * (86 + Math.sin(T * 4) * 8), -196, 9, '#5cb85c'); cir(q * (86 + Math.sin(T * 4) * 8), -200, 15, '#c6f68d'); } ell(0, 80, 80, 110, '#3f9142'); ell(0, -50, 112, 96, '#6fcf5b'); cir(-60, -100, 10, '#58b548'); cir(78, -30, 13, '#58b548'); for (const [ex, ey, r] of [[-52, -62, 24], [0, -84, 30], [52, -62, 24]]) { cir(ex, ey, r, '#fff'); ell(ex + Math.sin(T) * 5, ey + 3, r * 0.45, r * 0.5 * blink(1), '#222'); } if (o.mood === 'sad') for (const q of [-1, 1]) line([q * 20, -122, q * 74, -100], 8, '#3f9142'); mouth(0, 0, 44, m, o); }); }
const space = {
  id: 'space', name: L('우주선 비상 사태', 'Spaceship Emergency'), cast: L(['선장', '로봇', '외계인'], ['Captain', 'Robot', 'Alien']), pitch: [125, 330, 95], bgm: 'space',
  lines: [ln(1, 3.4, L('선장님, 큰일입니다! 운석이 날아옵니다!', 'Captain, trouble! A meteor is coming!')), ln(0, 3.2, L('침착해! 당장 핸들을 왼쪽으로 꺾어!', 'Stay calm! Turn the wheel left, now!')), ln(1, 3.2, L('핸들은 아까 선장님이 드셨습니다.', 'You ate the wheel earlier, sir.')), ln(0, 3.2, L('그게 초콜릿이 아니었단 말이야?!', 'You mean that wasn\'t chocolate?!')), ln(2, 3.8, L('지구인들아, 항복해라! 너희는 포위됐다!', 'Earthlings, surrender! You are surrounded!')), ln(0, 2.8, L('원하는 게 뭐냐! 말만 해라!', 'What do you want? Just say it!')), ln(2, 3.2, L('와이파이 비밀번호 좀 알려 줘라.', 'Give us your Wi-Fi password.')), ln(1, 3, L('저희도 옆 별 거 훔쳐 쓰는데요.', 'We steal ours from the next star.')), ln(2, 3.4, L('…그럼 치킨이라도 같이 먹을래?', '…Then want to share some chicken?'))],
  sfx: [[0.2, 'alarm'], [13, 'boom']],
  draw(t, st) {
    const i = st.i, red = i < 4 ? 0.5 + Math.sin(T * 7) * 0.5 : 0;
    g.fillStyle = '#1b2436'; g.fillRect(-200, -200, 1400, 900); g.save(); if (i < 4) g.translate(Math.sin(T * 40) * 3, Math.cos(T * 37) * 3);
    shot(st, [[620, 260, 1.25], [330, 250, 1.4], [640, 250, 1.4], [330, 240, 1.7], [480, 170, 1.45], [350, 250, 1.35], [480, 170, 1.7], [640, 240, 1.35], [480, 230, 1.12]]);
    box(130, -10, 700, 330, 60, '#0a0f20'); g.save(); g.beginPath(); g.roundRect(142, 2, 676, 306, 50); g.clip();
    g.fillStyle = grad(0, 310, '#0b1030', '#2a1550'); g.fillRect(140, 0, 700, 320); for (let n = 0; n < 70; n++) { const x = 140 + ((R(n) * 700 - T * (20 + R(n + 1) * 80)) % 700 + 700) % 700; cir(x, R(n + 2) * 310, 1 + R(n + 3) * 2, '#fff'); }
    if (i < 4) for (let n = 0; n < 5; n++) { const q = (T * 0.35 + R(n)) % 1, r = 8 + q * q * 66, x = 480 + (R(n + 4) - 0.5) * 900 * q, y = 150 + (R(n + 6) - 0.5) * 420 * q; cir(x + r * 0.3, y - r * 0.4, r * 1.2, 'rgba(255,140,60,.35)'); cir(x, y, r, '#8a6a55'); cir(x - r * 0.3, y - r * 0.2, r * 0.25, '#6b5040'); cir(x + r * 0.35, y + r * 0.3, r * 0.2, '#6b5040'); }
    else { g.fillStyle = 'rgba(120,255,170,.12)'; g.fillRect(140, 0, 700, 320); alien(480, 210, 0.95, st.m(2), { mood: i === 8 ? 'sad' : i >= 6 ? '' : 'angry' }); for (let y = 0; y < 320; y += 6) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(140, y, 700, 2); } if (i === 8) { cir(452, 236, 18, '#d9822b'); cir(482, 230, 21, '#c9721b'); cir(512, 238, 17, '#d9822b'); box(425, 240, 110, 66, 12, '#fff'); word(L('치킨', 'CHICKEN'), 480, 276, 32, '#e8590c'); } }
    g.restore(); g.strokeStyle = '#55657d'; g.lineWidth = 16; g.beginPath(); g.roundRect(134, -6, 692, 322, 56); g.stroke();
    man(300, 360, 1, st.m(0), { hs: 'short', hair: '#7a4b21', top: '#e8590c', top2: '#ffd8a8', mood: i === 3 ? 'shock' : i === 1 || i === 5 ? 'angry' : i === 2 ? 'smug' : '', look: 1, n: 1, body: () => { box(-64, 74, 52, 34, 6, '#fff'); word('EP', -38, 92, 22, '#e8590c'); box(-126, 40, 38, 14, 7, '#ffd43b'); box(88, 40, 38, 14, 7, '#ffd43b'); } });
    robot(665, 350, 0.95, st.m(1), { mood: i === 7 ? 'happy' : '' });
    box(-200, 440, 1400, 300, 0, '#313d52'); pol([40, 460, 920, 460, 860, 410, 100, 410], '#45546e'); for (let n = 0; n < 16; n++) box(130 + n * 44, 424 + (n % 2) * 12, 24, 11, 5, ['#ff6b6b', '#ffd43b', '#69db7c', '#74c0fc'][(n + Math.floor(T * 3)) % 4]);
    if (i >= 2 && i < 4) { box(446, 384, 68, 30, 8, '#5c3a21'); g.strokeStyle = '#5c3a21'; g.lineWidth = 12; g.beginPath(); g.arc(480, 380, 40, Math.PI * 1.1, Math.PI * 1.75); g.stroke(); } else if (i < 2) line([480, 420, 480, 380], 12, '#8896ad');
    g.restore(); g.setTransform(...st.base); if (red) { g.fillStyle = `rgba(255,30,30,${red * 0.2})`; g.fillRect(0, 0, 960, 540); }
  },
};

// ── 3. 초원 다큐 ──
function lion(x, y, s, m, o) { at(x, y, s, 0, () => { ell(120, 90, 150, 78, '#e0a448'); for (const lx of [40, 90, 180, 230]) box(lx, 120 + Math.sin(T * (o.walk ? 7 : 0) + lx) * 6, 32, 110, 14, '#d5963a'); curve(262, 70, 330, 30 + Math.sin(T * 3) * 20, 322, -20, 14, '#d5963a'); cir(322, -26, 20, '#7a3f1a'); for (let k = 0; k < 16; k++) { const a = (k / 16) * T2; ell(Math.cos(a) * 84, Math.sin(a) * 84, 36, 26, k % 2 ? '#9a4f1f' : '#8a4218', a); } for (const q of [-1, 1]) { cir(q * 62, -62, 22, '#e0a448'); cir(q * 62, -62, 11, '#b9712c'); } cir(0, 0, 80, '#f0b85a'); ell(0, 34, 44, 32, '#fbe3b8'); eyes(30, -14, 10, { ...o, lid: '#f0b85a', brow: '#7a3f1a' }, 2); pol([-14, 14, 14, 14, 0, 30], '#5b2a18'); mouth(0, 44, 28, m, o); }); }
function zebra(x, y, s, m, o) { at(x, y, s, 0, () => { ell(120, 60, 140, 66, '#fff'); g.save(); g.beginPath(); g.ellipse(120, 60, 140, 66, 0, 0, T2); g.clip(); for (let k = 0; k < 9; k++) line([10 + k * 30, -20, -6 + k * 30, 140], 11, '#23232a'); g.restore(); for (const lx of [30, 70, 180, 220]) { box(lx, 96, 22, 120, 9, '#fff'); for (let k = 0; k < 3; k++) box(lx, 118 + k * 24, 22, 9, 3, '#23232a'); box(lx - 2, 204, 26, 16, 6, '#23232a'); } pol([-34, -30, 30, -60, 100, 40, 30, 92], '#fff'); for (let k = 0; k < 4; k++) line([-4 + k * 22, -40 + k * 22, 8 + k * 18, 24 + k * 12], 9, '#23232a'); at(-30, -80, 1, (o.eat ? 0.5 : 0) + Math.sin(T * 8) * m * 0.04, () => { for (const q of [-1, 1]) ell(q * 36, -66, 14, 30, '#fff', q * 0.4); for (let k = 0; k < 5; k++) box(-10 + k * 5 - 8, -94 + Math.abs(k - 2) * 5, 12, 40, 5, '#23232a'); ell(0, 0, 56, 72, '#fff'); for (const q of [-1, 1]) for (let k = 0; k < 3; k++) line([q * 54, -30 + k * 20, q * 34, -22 + k * 18], 7, '#23232a'); ell(0, 48, 44, 34, '#4a4a55'); for (const q of [-1, 1]) cir(q * 14, 36, 5, '#23232a'); eyes(26, -8, 10, { ...o, lid: '#fff', brow: '#23232a' }, 4); mouth(0, 60, 24, m, o); }); }); }
const nature = {
  id: 'nature', name: L('초원의 다큐멘터리', 'Life on the Savanna'), cast: L(['해설', '사자', '얼룩말'], ['Narrator', 'Lion', 'Zebra']), pitch: [115, 100, 250], bgm: 'nature',
  lines: [ln(0, 4, L('드넓은 초원. 배고픈 사자 한 마리가 걸어갑니다.', 'The wide savanna. A hungry lion walks alone.')), ln(1, 3, L('아… 다이어트 중인데 배고파 죽겠네.', 'Ugh… I\'m on a diet and I\'m starving.')), ln(0, 3.4, L('저 멀리, 얼룩말이 풀을 뜯고 있군요.', 'Far away, a zebra is eating grass.')), ln(2, 2.6, L('거기 사자 씨, 다 보이거든요?', 'Mr. Lion? I can see you.')), ln(1, 3.2, L('저기 혹시… 한 입만 먹어도 될까요?', 'Um, could I maybe… have one bite?')), ln(2, 3.4, L('저 사흘째 안 씻었는데 괜찮으시겠어요?', 'I haven\'t washed in three days. Is that okay?')), ln(1, 3.4, L('으악, 냄새! 그냥 샐러드 먹을게요!', 'Ew, the smell! I\'ll just have a salad!')), ln(0, 3.4, L('오늘도 초원은 이렇게 평화롭습니다.', 'And so, the savanna is peaceful once more.'))],
  sfx: [[19.6, 'boom']],
  draw(t, st) {
    const i = st.i, k = st.k;
    shot(st, [[420, 270, 1.02], [330, 270, 1.6], [650, 280, 1.3], [640, 270, 1.65], [360, 270, 1.5], [660, 270, 1.6], [330, 265, 1.6], [480, 270, 1]]);
    g.fillStyle = grad(-60, 360, '#ff9e4f', '#ffd98a', '#fff1c2'); g.fillRect(-200, -200, 1400, 900); cir(720, 170, 74, '#fff6d8'); cir(720, 170, 100, 'rgba(255,255,255,.25)');
    pol([-200, 330, 60, 250, 260, 320, 520, 230, 760, 310, 980, 250, 1200, 320, 1200, 420, -200, 420], '#c9a56b'); box(-200, 340, 1400, 400, 0, '#d9b04c');
    const tree = (x, y, s) => at(x, y, s, 0, () => { line([0, 0, 6, -110, -40, -160], 16, '#5b3b22'); line([6, -110, 60, -164], 13, '#5b3b22'); for (const [a, b, w] of [[-60, -176, 76], [40, -190, 96], [90, -168, 60]]) ell(a, b, w, 26, '#5f7d2f'); }); tree(150, 350, 0.9); tree(880, 356, 1.15);
    for (let n = 0; n < 3; n++) { const x = 300 + n * 70 + ((T * 18) % 900) - 300, y = 110 + n * 16; curve(x - 16, y - Math.sin(T * 6 + n) * 8, x - 7, y - 10, x, y, 4, '#5b3b22'); curve(x, y, x + 7, y - 10, x + 16, y - Math.sin(T * 6 + n) * 8, 4, '#5b3b22'); }
    const lx = i === 0 ? 60 + k * 160 : i >= 6 ? 200 - ease(k * 1.4) * (i === 6 ? 60 : 60) : 210; zebra(640, 270, 0.95, st.m(2), { mood: i === 5 ? 'smug' : i === 3 ? 'angry' : i >= 6 ? 'happy' : '', eat: i < 3, look: -1 });
    lion(lx + 60, 280, -1, st.m(1), { walk: i === 0, mood: i === 6 ? 'shock' : i === 4 ? 'happy' : i === 1 ? 'sad' : i === 7 ? 'sad' : '', look: -1 });
    if (i >= 5) for (let n = 0; n < 6; n++) { const q = (T * 0.4 + n / 6) % 1; g.globalAlpha = 1 - q; curve(600 + n * 40, 260 - q * 130, 620 + n * 40, 240 - q * 130, 602 + n * 40, 220 - q * 130, 7, '#8fbf4d'); g.globalAlpha = 1; }
    for (let n = 0; n < 60; n++) { const x = -160 + n * 22, h = 34 + R(n) * 40; curve(x, 560, x + 4, 540 - h, x + 12 + Math.sin(T * 2 + n) * 6, 520 - h, 8, n % 2 ? '#a9822b' : '#bd9636'); }
    if (i === 7) at(lx + 40, 400, 1, 0, () => { ell(0, 0, 54, 20, '#fff'); for (let n = 0; n < 6; n++) cir(-34 + n * 14, -12 - R(n) * 12, 15, n % 2 ? '#6cbf4b' : '#8ed36b'); cir(10, -26, 9, '#e8453c'); });
    g.setTransform(...st.base); box(26, 24, 104, 34, 6, 'rgba(0,0,0,.45)'); cir(46, 41, 7, '#ff4d4d'); word('NATURE', 91, 42, 16, '#fff', '800');
  },
};

// ── 4. 주인 없는 집 ──
function dog(x, y, s, m, o) { at(x, y, s, Math.sin(T * 8) * (o.mood === 'happy' ? 0.04 : 0.005), () => { ell(0, 130, 84, 100, '#d99a56'); ell(0, 150, 46, 70, '#fbe6cb'); curve(76, 180, 140, 150 + Math.sin(T * 14) * 30, 136, 100 + Math.sin(T * 14) * 36, 20, '#d99a56'); for (const q of [-1, 1]) ell(q * 40, 222, 30, 18, '#fbe6cb'); ell(0, 0, 86, 78, '#e3a864'); for (const q of [-1, 1]) ell(q * 84, 2 + m * 6, 26, 56, '#a4622a', q * -0.25); ell(0, 30, 46, 36, '#fbe6cb'); eyes(32, -14, 11, { ...o, lid: '#e3a864', brow: '#8a4f20' }, 1); ell(0, 14, 15, 11, '#2a2020'); mouth(0, 42, 28, m, o); if (m < 0.06 && o.mood === 'happy') ell(0, 62, 12, 18, '#ef6b7b'); box(-56, 70, 112, 18, 9, '#e03131'); cir(0, 90, 11, '#ffd43b'); }); }
function cat(x, y, s, m, o) { at(x, y, s, 0, () => { ell(20, 120, 110, 82, '#5b6270'); curve(110, 150, 190, 150, 180, 80 + Math.sin(T * 1.5) * 20, 20, '#5b6270'); for (const q of [-1, 1]) { pol([q * 76, -10, q * 70, -96, q * 18, -58], '#6b7383'); pol([q * 66, -24, q * 62, -76, q * 32, -54], '#f3a8b5'); } ell(0, 0, 82, 72, '#6b7383'); ell(0, 28, 36, 24, '#e9ecf1'); if (o.sleep) for (const q of [-1, 1]) curve(q * 32 - 15, -6, q * 32, 8, q * 32 + 15, -6, 6, '#1b1b1f'); else { eyes(32, -8, 12, { ...o, white: 0, lid: '#6b7383', brow: 0 }, 3); } pol([-8, 14, 8, 14, 0, 22], '#f3a8b5'); for (const q of [-1, 1]) for (const k of [-1, 1]) line([q * 40, 26 + k * 6, q * 96, 22 + k * 14], 3, '#e9ecf1'); mouth(0, 34, 20, m, o); }); }
const pets = {
  id: 'pets', name: L('주인 없는 집', 'Home Alone Pets'), cast: L(['강아지', '고양이', '금붕어'], ['Dog', 'Cat', 'Goldfish']), pitch: [260, 190, 420], bgm: 'pets',
  lines: [ln(0, 3, L('주인 나갔다! 파티 시작이다, 멍!', 'The human is gone! Party time, woof!')), ln(1, 3.4, L('시끄러워. 나 열여덟 시간밖에 못 잤거든?', 'Quiet. I\'ve only slept eighteen hours.')), ln(0, 3.4, L('야, 냉장고에 소시지 있어! 네가 문 열어!', 'Hey, there\'s sausage in the fridge! Open it!')), ln(1, 3.2, L('내가 왜? 부탁할 땐 무릎부터 꿇어야지.', 'Why should I? Get on your knees and beg.')), ln(2, 3, L('저기요… 제 밥은 언제 줘요?', 'Excuse me… when do I get fed?')), ln(0, 2.8, L('헉! 발소리다! 주인 왔다!', 'Gasp! Footsteps! The human\'s back!')), ln(1, 3.2, L('다들 자는 척해! 난 원래 자고 있었어!', 'Everyone act asleep! I was asleep already!')), ln(2, 3.4, L('근데… 우리 지금 뭐 하고 있었죠?', 'Wait… what were we doing just now?'))],
  sfx: [[16.2, 'knock']],
  draw(t, st) {
    const i = st.i, off = i >= 6;
    shot(st, [[300, 280, 1.35], [660, 290, 1.5], [330, 270, 1.3], [650, 280, 1.6], [480, 220, 2.1], [330, 270, 1.6], [650, 280, 1.4], [480, 225, 2.2]]);
    g.fillStyle = '#bfe3dc'; g.fillRect(-200, -200, 1400, 900); for (let n = 0; n < 30; n++) cir(-180 + (n % 10) * 140 + (n % 20 > 9 ? 70 : 0), 20 + Math.floor(n / 10) * 110, 9, '#aed8d0'); box(-200, 400, 1400, 340, 0, '#d8a56c'); for (let n = 0; n < 5; n++) line([-200, 430 + n * 34, 1200, 430 + n * 34], 3, '#c08d55');
    box(60, 60, 150, 350, 18, '#f1f3f5'); line([60, 190, 210, 190], 5, '#ced4da'); box(190, 110, 9, 56, 4, '#adb5bd'); box(190, 220, 9, 80, 4, '#adb5bd'); if (i === 2) at(135, 250, 1 + Math.sin(T * 10) * 0.06, 0, () => { for (let n = 0; n < 3; n++) curve(-34, -18 + n * 24, 0, -2 + n * 24, 34, -18 + n * 24, 17, '#e8604c'); });
    box(740, 40, 170, 130, 10, '#fff'); box(752, 52, 146, 106, 4, '#8fd0f5'); cir(860, 84, 17, '#fff3b0'); line([825, 52, 825, 158], 7, '#fff');
    box(520, 330, 360, 100, 40, '#e8776b'); box(490, 300, 54, 140, 26, '#d9655a'); box(860, 300, 54, 140, 26, '#d9655a'); box(540, 250, 320, 110, 34, '#ef8a7d');
    box(410, 300, 140, 16, 5, '#8a5a34'); box(424, 316, 14, 110, 3, '#6f4526'); box(522, 316, 14, 110, 3, '#6f4526');
    cir(480, 234, 66, 'rgba(255,255,255,.55)'); g.save(); g.beginPath(); g.arc(480, 234, 60, 0, T2); g.clip(); g.fillStyle = '#7cc9ee'; g.fillRect(400, 206, 160, 100); ell(480, 298, 70, 14, '#e9c98a'); curve(446, 292, 440, 262, 450 + Math.sin(T * 2) * 4, 240, 6, '#3aa35a');
    const fx = 484 + Math.sin(T * 0.9) * 12, fy = 246 + Math.sin(T * 1.7) * 5; pol([fx + 22, fy, fx + 48, fy - 18, fx + 44, fy + 18], '#ff922b'); ell(fx, fy, 30, 20, '#ffa94d'); cir(fx - 12, fy - 5, 7, '#fff'); cir(fx - 13, fy - 5, 3.5, '#222'); ell(fx - 27, fy + 5, 3 + st.m(2) * 3, 2 + st.m(2) * 6, '#5a1420'); for (let n = 0; n < 3; n++) { const q = (T * 0.6 + n / 3) % 1; cir(fx - 32 + n * 3, fy - q * 46, 3, `rgba(255,255,255,${1 - q})`); } g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.ellipse(480, 178, 36, 7, 0, 0, T2); g.stroke();
    if (off) at(300, 400, 1, 0, () => { ell(0, 0, 120, 44, '#d99a56'); ell(-90, -6, 60, 44, '#e3a864'); ell(-120, 6, 20, 40, '#a4622a', 0.5); curve(-110, -10, -98, 0, -86, -10, 6, '#1b1b1f'); ell(-146, 6, 11, 8, '#2a2020'); word('z', -60, -70 - Math.sin(T * 2) * 6, 34, '#fff'); word('Z', -26, -104 - Math.sin(T * 2 + 1) * 6, 46, '#fff'); });
    else dog(i === 0 ? 300 + Math.sin(T * 6) * 26 : 310, 230 - (i === 0 || i === 5 ? Math.abs(Math.sin(T * 7)) * 22 : 0), 0.95, st.m(0), { mood: i === 5 ? 'shock' : i === 3 ? 'sad' : 'happy', look: 1 });
    cat(690, 230, 0.9, st.m(1), { mood: i === 1 ? 'angry' : i === 3 ? 'smug' : i === 5 ? 'shock' : '', sleep: i === 0 || i === 7, look: -1 });
  },
};

// ── 5. 무림 ──
const mu = {
  id: 'mu', name: L('무림 고수와 짜장면', 'The Master and the Noodles'), cast: L(['검객', '도사', '배달원'], ['Swordsman', 'Master', 'Delivery']), pitch: [160, 105, 270], bgm: 'mu',
  lines: [ln(0, 3.4, L('드디어 찾았다! 전설의 고수, 백두 도사!', 'At last! The legendary Master Baekdu!')), ln(1, 3.2, L('허허, 애송이가 여기까지 왔구나.', 'Ho ho, the little one made it this far.')), ln(0, 3.2, L('십 년을 갈고닦은 내 칼을 받아라!', 'Taste the blade I sharpened for ten years!')), ln(1, 3.2, L('잠깐! …그 칼, 장난감 아니냐?', 'Wait! …Isn\'t that sword a toy?')), ln(0, 2.6, L('어… 어떻게 알았지?!', 'H-how did you know?!')), ln(2, 2.8, L('짜장면 시키신 분~!', 'Who ordered noodles?')), ln(1, 3.2, L('승부는 무슨. 일단 먹고 하자.', 'Forget the duel. Let\'s eat first.')), ln(0, 3, L('군만두는… 서비스입니까?', 'Are the dumplings… free?')), ln(2, 3, L('단무지밖에 안 왔는데요.', 'All they gave us was pickles.'))],
  sfx: [[7.2, 'slash'], [13, 'boom'], [15.6, 'bell']],
  draw(t, st) {
    const i = st.i;
    shot(st, [[320, 260, 1.4], [650, 255, 1.45], [340, 260, 1.2], [600, 255, 1.5], [310, 245, 1.85], [480, 265, 1.15], [660, 260, 1.45], [320, 260, 1.55], [480, 260, 1.3]]);
    g.fillStyle = grad(-60, 400, '#e8d9b5', '#f6ecd2'); g.fillRect(-200, -200, 1400, 900); cir(480, 130, 92, '#d9583f');
    for (const [x, h, c] of [[60, 270, '#b7b79c'], [260, 340, '#c6c4a8'], [520, 250, '#c9c8ae'], [760, 360, '#b7b79c'], [960, 260, '#c6c4a8']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 170, 430); g.quadraticCurveTo(x - 50, 430 - h, x, 430 - h); g.quadraticCurveTo(x + 60, 420 - h, x + 180, 430); g.fill(); } for (let n = 0; n < 4; n++) ell(100 + n * 260 + Math.sin(T * 0.4 + n) * 30, 360 + (n % 2) * 30, 190, 24, 'rgba(255,255,255,.6)');
    for (const x of [40, 905]) for (let n = 0; n < 3; n++) { const bx = x + n * 22; line([bx, 560, bx + 8, -100], 15, n % 2 ? '#5d8a45' : '#6f9e52'); for (let k = 0; k < 6; k++) { line([bx - 7, 460 - k * 92, bx + 10, 460 - k * 92], 4, '#48702f'); ell(bx + 30, 430 - k * 92, 30, 7, '#7fae5c', -0.4 + Math.sin(T * 1.5 + k) * 0.08); } }
    box(-200, 440, 1400, 300, 0, '#a98b5d'); ell(480, 446, 620, 26, '#bb9c6b');
    const food = i >= 6;
    if (i >= 5) man(480, 340 + (1 - ease(i === 5 ? st.k * 6 : 1)) * 330, 0.82, st.m(2), { hs: 'cap', hair: '#222', top: '#e03131', mood: i === 8 ? 'smug' : 'happy', n: 4, body: () => { box(-40, 60, 80, 34, 6, '#fff'); word(L('배달', 'FOOD'), 0, 78, 24, '#e03131'); } });
    man(690, 335, 1, st.m(1), { hs: 'sage', hair: '#eceff1', brow: '#cfd8dc', beard: 1, top: '#f8f9fa', top2: '#adb5bd', mood: i === 3 ? 'smug' : i >= 6 ? 'happy' : i === 5 ? 'shock' : '', look: -1, n: 2, body: () => line([-50, 130, 50, 130], 16, '#495057') });
    man(270, 335, 1, st.m(0), { hs: 'short', hair: '#1d1d22', top: '#23395b', top2: '#e03131', mood: i === 4 ? 'shock' : i >= 6 ? 'happy' : i < 3 ? 'angry' : '', look: 1, n: 1, body: () => { box(-84, -132 - 14, 168, 20, 6, '#c92a2a'); line([-80, -132, -140, -110 + Math.sin(T * 6) * 14], 12, '#c92a2a'); } });
    if (i < 5) { const sw = i === 2 ? -0.9 + ease(st.k * 2.4) * 1.7 : i === 0 ? -0.5 : i >= 3 ? 1.05 : -0.3; at(390, 400, 1, sw, () => { line([-60, 10, 0, 0], 34, '#23395b'); cir(6, 0, 18, '#f6cba6'); box(-2, -34, 16, 60, 5, '#3d2b1f'); box(-16, -44, 44, 12, 5, '#ffd43b'); if (i >= 3) { g.globalAlpha = 0.95; } pol([-6, -44, 18, -44, 14, -230, 6, -262, -2, -230], i >= 3 ? '#ff8fc7' : '#e9f1f7'); if (i >= 3) { g.globalAlpha = 1; for (let n = 0; n < 4; n++) star(6, -80 - n * 42, 9, '#fff'); } }); if (i === 2 && st.k > 0.2 && st.k < 0.62) { g.globalAlpha = 0.7; g.strokeStyle = '#fff'; g.lineWidth = 18; g.beginPath(); g.arc(390, 400, 230, -1.9, -0.4); g.stroke(); g.globalAlpha = 1; } }
    if (food) { box(330, 440, 300, 22, 8, '#7a4a30'); for (const x of [400, 560]) { ell(x, 436, 56, 14, '#fff'); box(x - 50, 412, 100, 26, 14, '#fff'); ell(x, 412, 48, 13, '#3b2115'); for (let n = 0; n < 5; n++) curve(x - 34 + n * 14, 412, x - 26 + n * 14, 404, x - 18 + n * 14, 412, 5, '#5a3420'); for (let n = 0; n < 2; n++) curve(x - 12 + n * 24, 390, x - 20 + n * 24 + Math.sin(T * 3 + n) * 8, 372, x - 8 + n * 24, 352, 5, 'rgba(255,255,255,.7)'); } if (i === 8) { ell(480, 434, 34, 10, '#fff'); for (let n = 0; n < 4; n++) ell(462 + n * 12, 428, 12, 6, '#ffe066'); } }
    if (i < 3) for (let n = 0; n < 12; n++) { const q = (T * 0.25 + R(n)) % 1; ell(960 - q * 1100 + 60, 60 + R(n + 2) * 380 + Math.sin(T * 2 + n) * 20, 9, 4, '#8fb868', T * 2 + n); }
  },
};
function star(x, y, r, c) { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }

// ── 6. 뉴스 속보 ──
const news = {
  id: 'news', name: L('뉴스 속보: 거대 고양이', 'Breaking News: Giant Cat'), cast: L(['앵커', '기자', '고양이'], ['Anchor', 'Reporter', 'Cat']), pitch: [140, 240, 70], bgm: 'news',
  lines: [ln(0, 4, L('속보입니다! 서울에 거대한 고양이가 나타났습니다!', 'Breaking news! A giant cat has appeared in Seoul!')), ln(1, 3.4, L('네! 저는 지금 고양이 바로 앞에 나와 있습니다!', 'Yes! I am standing right in front of the cat!')), ln(0, 2.6, L('기자님, 위험하지 않습니까?', 'Isn\'t that dangerous?')), ln(1, 3.6, L('괜찮습니다! 생각보다 푹신푹신… 으아악!', 'I\'m fine! It\'s softer than I thou— aaah!')), ln(2, 3.8, L('냐아앙… 간식 안 주면 남산 타워 부순다.', 'Meow… Give me treats or I smash the tower.')), ln(0, 3.8, L('시청자 여러분, 참치캔을 들고 나와 주십시오!', 'Viewers, please come out with cans of tuna!')), ln(1, 3.2, L('성공입니다! 고양이가 골골거립니다!', 'It worked! The cat is purring!')), ln(2, 2.8, L('이 정도면… 오늘은 봐준다. 냥.', 'That\'ll do… I\'ll let you live today. Meow.')), ln(0, 3.4, L('이상, 목숨 걸고 전해 드린 뉴스였습니다.', 'That was the news, at the risk of our lives.'))],
  sfx: [[0.1, 'news'], [12.6, 'boom']],
  draw(t, st) {
    const i = st.i, studio = st.w === 0;
    if (studio) {
      shot({ i: 0, k: st.k }, [[480, 260, 1.12]]); g.fillStyle = grad(0, 540, '#0b2a5b', '#164a94'); g.fillRect(-200, -200, 1400, 900); for (let n = 0; n < 9; n++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(-100 + n * 140 + ((T * 20) % 140), -200, 60, 900); }
      box(560, 60, 320, 200, 14, '#0a1b38'); g.save(); g.beginPath(); g.roundRect(570, 70, 300, 180, 8); g.clip(); g.fillStyle = grad(70, 250, '#ffb36b', '#ffe3b0'); g.fillRect(570, 70, 300, 180); for (let n = 0; n < 8; n++) box(575 + n * 38, 190 - R(n) * 60, 32, 100, 2, '#5b6b84'); cat(720, 160, 0.72, 0, { mood: i >= 5 ? 'happy' : 'angry' }); g.restore();
      man(330, 330, 1.05, st.m(0), { hs: 'short', hair: '#2b211d', top: '#2b3a55', glass: 1, mood: i === 2 || i === 0 ? 'shock' : i === 8 ? 'sad' : 'angry', n: 1, body: () => pol([-9, 44, 9, 44, 15, 130, 0, 150, -15, 130], '#c92a2a') });
      box(-200, 440, 1400, 300, 0, '#e9eef5'); box(-200, 430, 1400, 16, 0, '#c92a2a'); box(230, 414, 150, 18, 4, '#fff');
    } else {
      shot(st, [[480, 270, 1], [420, 280, 1.2], [420, 280, 1.2], [400, 290, 1.35], [600, 200, 1.35], [480, 270, 1], [420, 270, 1.12], [600, 210, 1.4], [480, 270, 1]]);
      const sh = i === 4 ? Math.sin(T * 40) * 5 : 0; g.translate(0, sh); g.fillStyle = grad(-60, 420, '#ff9e6b', '#ffd9a0'); g.fillRect(-200, -200, 1400, 900);
      for (let n = 0; n < 16; n++) { const x = -140 + n * 84, h = 120 + R(n) * 150; box(x, 440 - h, 74, h, 4, n % 2 ? '#8794ad' : '#76849e'); for (let k = 0; k < 9; k++) if (R(n * 9 + k) > 0.4) box(x + 10 + (k % 3) * 20, 440 - h + 16 + Math.floor(k / 3) * 30, 12, 16, 2, '#ffe9a8'); }
      pol([200, 440, 330, 330, 470, 440], '#6f9159'); line([330, 340, 330, 190], 12, '#e9ecef'); box(306, 200, 48, 34, 10, '#ced4da'); line([330, 190, 330, 130], 5, '#fa5252');
      const b = Math.sin(T * 2) * 5; cat(660, 200 + b, 1.75, st.m(2), { mood: i === 4 ? 'angry' : i >= 6 ? 'happy' : '', look: -1 });
      if (i === 4) { arm(560, 330, 460, 260 + Math.sin(T * 5) * 20, 380, 216 + Math.sin(T * 5) * 20, 54, '#5b6270', '#e9ecf1'); }
      box(-200, 436, 1400, 300, 0, '#59606e'); for (let n = 0; n < 9; n++) box(-150 + n * 150, 484, 80, 10, 2, '#fff');
      const fl = i === 3 ? ease((st.k - 0.62) * 4) : 0; if (i >= 4 && i < 6) { /* 날아간 뒤 */ } else { g.save(); g.translate(-fl * 500, -fl * 460); g.translate(260, 350); g.rotate(-fl * 7); man(0, 0, 0.86, st.m(1), { hs: 'long', hair: '#5a3822', top: '#1c7ed6', mood: i === 6 ? 'happy' : i === 3 ? (st.k > 0.55 ? 'shock' : 'happy') : 'shock', look: 1, n: 2 }); arm(70, 110, 84, 60, 40, 4, 26, '#1c7ed6'); box(32, -40, 18, 46, 6, '#222'); cir(41, -44, 17, '#444'); g.restore(); }
      if (i >= 6) for (let n = 0; n < 9; n++) { const x = 450 + n * 46; box(x, 424 - (n % 2) * 6, 40, 24, 5, '#ced4da'); box(x, 430 - (n % 2) * 6, 40, 12, 0, '#1c7ed6'); }
    }
    g.setTransform(...st.base); box(30, 26, 86, 34, 5, '#c92a2a'); word(studio ? L('속보', 'NEWS') : 'LIVE', 73, 44, 20, '#fff');
  },
};

export const SCENES = [drama, pets, news, space, mu, nature];
for (const s of SCENES) { let a = 0; for (const l of s.lines) { l.s = a; a += l.d; } s.dur = a; }
export const sceneOf = (id) => SCENES.find((s) => s.id === id) || null;
const live = { m: () => 0 };
// 장면 s 의 t 초를 ctx(960×540 로 맞춰 둔 변환)에 그린다. level(0~1) = 지금 나는 목소리 크기 → 말하는 인물의 입
export function drawScene(ctx, s, t, level) {
  g = ctx; T = t + 10; t = cl(t, 0, s.dur - 0.001); let i = s.lines.findIndex((l) => t < l.s + l.d); if (i < 0) i = s.lines.length - 1; const l = s.lines[i], q = ctx.getTransform();
  Object.assign(live, { i, k: (t - l.s) / l.d, w: l.w, m: (w) => (w === l.w ? level : 0), base: [q.a, q.b, q.c, q.d, q.e, q.f] });
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 960, 540); ctx.clip(); try { s.draw(t, live); } finally { ctx.restore(); }
}
