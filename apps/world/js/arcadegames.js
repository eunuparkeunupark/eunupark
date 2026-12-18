// 오락실 기계 화면 게임(arcade.js 가 띄움): 레이싱(유사 3D 도로)·대전 격투(vs CPU)·댄스(4방향 화살표 리듬).
// 화면 가운데 오락기 베젤 안 캔버스(640×480)에서 하고, arcade.js 가 같은 캔버스를 3D 기계 화면에도 옮겨 그린다.
// 키: 게임 중에는 이 모듈이 keydown 을 먼저 받아 막는다(Esc 나가기, Enter 다시). 소리는 자체 Web Audio(작게).
const W = 640, H = 480;
const R = (s) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TITLES = { race: 'EP RACING 3D', fight: 'EP FIGHTERS', dance: 'EP DANCE' };
const HELP = {
  race: '←→ / A D  핸들   ↑ / W  가속   ↓ / S  브레이크',
  fight: 'A D  이동   W  점프   S  막기   J·클릭  펀치   K  킥   L  필살기',
  dance: '← ↓ ↑ → (또는 A S W D) 를 화살표가 위 칸에 닿을 때',
};

// ── 소리 ──
let AC = null, OUT = null;
function ac() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createGain(); OUT.gain.value = 0.22; OUT.connect(AC.destination); } catch { AC = null; } }
  if (AC?.state === 'suspended') AC.resume();
  return AC;
}
function blip(f0, f1, d, type = 'square', v = 0.5, at = 0) {
  const a = ac(); if (!a) return; const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g); g.connect(OUT); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v = 0.4, hp = 2000, at = 0) {
  const a = ac(); if (!a) return; const t = a.currentTime + at, n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), c = b.getChannelData(0);
  for (let i = 0; i < n; i++) c[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v;
  s.connect(f); f.connect(g); g.connect(OUT); s.start(t);
}

// ── 레이싱 ──
function race() {
  const SEG = 200, ROADW = 2000, N = 1600, DEPTH = 0.84, CAMH = 1000, DRAW = 160, MAXV = SEG * 60, LANES = 3, r = R(7);
  const segs = []; let curve = 0, cl = 0, hill = 0, hl = 0;
  for (let i = 0; i < N; i++) {
    if (cl-- <= 0) { cl = 60 + Math.floor(r() * 140); curve = i < 40 ? 0 : (r() < 0.25 ? 0 : (r() < 0.5 ? -1 : 1) * (2 + r() * 4)); }
    if (hl-- <= 0) { hl = 80 + Math.floor(r() * 120); hill = r() < 0.4 ? 0 : (r() - 0.5) * 80; }
    const y = i ? segs[i - 1].y + hill * Math.sin(Math.PI * (hl / 200)) * 0.0 + hill * 0.2 : 0;
    segs.push({ curve, y: clamp(y, -2400, 2400), c: Math.floor(i / 3) % 2 });
  }
  for (let i = 0; i < 40; i++) { const a = segs[N - 40 + i]; a.y *= 1 - i / 40; }
  const cars = []; for (let i = 0; i < 26; i++) cars.push({ z: (30 + i * 55 + r() * 30) * SEG, x: [-0.66, 0, 0.66][i % LANES] + (r() - 0.5) * 0.2, v: MAXV * (0.32 + r() * 0.25), col: ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#ffffff', '#8e24aa'][i % 6] });
  const S = { pos: 0, x: 0, v: 0, t: 75, score: 0, over: false, shake: 0, passed: 0, km: 0, crash: 0 };
  const segAt = (z) => segs[Math.floor(z / SEG) % N];
  return {
    S, step(dt, K) {
      if (S.over) return;
      S.t -= dt; if (S.t <= 0) { S.t = 0; S.over = true; S.score = Math.round(S.km * 100) + S.passed * 50; return; }
      const acc = K.up ? MAXV / 4 : K.down ? -MAXV / 1.2 : -MAXV / 9;
      S.v = clamp(S.v + acc * dt, 0, MAXV); const k = S.v / MAXV;
      S.x += (K.left ? -1 : K.right ? 1 : 0) * dt * 2.2 * (0.4 + k * 0.6);
      S.x -= dt * 2.2 * k * segAt(S.pos).curve * 0.06 * k;
      if (Math.abs(S.x) > 1.05) { S.v = Math.max(S.v - MAXV * 0.9 * dt, Math.min(S.v, MAXV / 3)); S.shake = 2; }
      S.x = clamp(S.x, -2, 2);
      for (const c of cars) {
        c.z = (c.z + c.v * dt) % (N * SEG);
        const dz = c.z - S.pos; const rel = ((dz % (N * SEG)) + N * SEG) % (N * SEG);
        if (rel < SEG * 0.9 && Math.abs(c.x - S.x) < 0.38 && S.v > c.v) { S.v = c.v * 0.6; S.crash = 0.4; S.shake = 6; noise(0.3, 0.6, 400); }
        if (!c.ahead && rel < N * SEG / 2) c.ahead = true;
        if (c.ahead && rel > N * SEG / 2) { c.ahead = false; S.passed++; }
      }
      S.pos = (S.pos + S.v * dt) % (N * SEG); S.km += S.v * dt / SEG / 60 * 0.5; S.crash = Math.max(0, S.crash - dt); S.shake *= 0.9;
      if (Math.random() < dt * 12) blip(60 + k * 160, 50 + k * 140, 0.08, 'sawtooth', 0.08 + k * 0.08);
    },
    draw(x) {
      const sky = x.createLinearGradient(0, 0, 0, H * 0.6); sky.addColorStop(0, '#1b1446'); sky.addColorStop(0.6, '#ff5e8a'); sky.addColorStop(1, '#ffc46b');
      x.fillStyle = sky; x.fillRect(0, 0, W, H);
      const base = Math.floor(S.pos / SEG), bs = segs[base % N], par = (bs.curve * 0) + S.pos / (N * SEG);
      x.fillStyle = '#ffe9a8'; x.beginPath(); x.arc(W / 2 - par * 900 % 900 + 300, H * 0.42, 46, 0, 7); x.fill();
      x.fillStyle = '#2a1f5c'; for (let i = 0; i < 16; i++) { const bx = ((i * 97 - par * 4000) % 1200 + 1200) % 1200 - 200, bh = 40 + (i * 37 % 70); x.fillRect(bx, H * 0.5 - bh, 50, bh); }
      x.fillStyle = '#ffe24d'; for (let i = 0; i < 16; i++) { const bx = ((i * 97 - par * 4000) % 1200 + 1200) % 1200 - 200; for (let j = 0; j < 4; j++) if ((i + j) % 3) x.fillRect(bx + 8 + (j % 2) * 20, H * 0.5 - 30 - Math.floor(j / 2) * 18, 7, 7); }
      const camY = CAMH + bs.y, camX = S.x * ROADW, pz = S.pos % SEG;
      let dx = -(bs.curve * pz / SEG), xx = 0, maxY = H; const proj = [];
      for (let n = 0; n < DRAW; n++) {
        const s = segs[(base + n) % N], z1 = n * SEG - pz, z2 = z1 + SEG;
        const p = (z, xo, y) => { const sc = DEPTH / Math.max(1, z / 1000) ; return { sx: W / 2 + sc * (xo - camX) * W / 2 / 1000, sy: H / 2 - sc * (y - camY) * H / 2 / 1000, sw: sc * ROADW * W / 2 / 1000, sc }; };
        const ny = segs[(base + n + 1) % N].y;
        const a = p(Math.max(z1, 1), xx, s.y), b = p(z2, xx + dx, ny); xx += dx; dx += s.curve;
        proj.push({ a, b, s, n });
      }
      for (let i = proj.length - 1; i >= 0; i--) {
        const { a, b, s } = proj[i]; if (b.sy >= a.sy) continue;
        const quad = (c, x1, y1, w1, x2, y2, w2) => { x.fillStyle = c; x.beginPath(); x.moveTo(x1 - w1, y1); x.lineTo(x2 - w2, y2); x.lineTo(x2 + w2, y2); x.lineTo(x1 + w1, y1); x.fill(); };
        x.fillStyle = s.c ? '#3f9b4a' : '#368a41'; x.fillRect(0, b.sy, W, a.sy - b.sy + 1);
        quad(s.c ? '#ffffff' : '#e53935', a.sx, a.sy, a.sw * 1.15, b.sx, b.sy, b.sw * 1.15);
        quad(s.c ? '#5d5f66' : '#575960', a.sx, a.sy, a.sw, b.sx, b.sy, b.sw);
        if (s.c) for (const l of [-1 / 3, 1 / 3]) quad('#f4f4f4', a.sx + a.sw * l * 2, a.sy, a.sw * 0.02, b.sx + b.sw * l * 2, b.sy, b.sw * 0.02);
      }
      // 다른 차(먼 것부터)
      const vis = cars.map((c) => { const rel = (((c.z - S.pos) % (N * SEG)) + N * SEG) % (N * SEG); return { c, rel }; }).filter((o) => o.rel < (DRAW - 2) * SEG && o.rel > SEG * 0.3).sort((a, b) => b.rel - a.rel);
      for (const { c, rel } of vis) {
        const n = Math.floor((rel + pz) / SEG), pr = proj[clamp(n, 0, proj.length - 1)], t = ((rel + pz) % SEG) / SEG;
        const sx = pr.a.sx + (pr.b.sx - pr.a.sx) * t, sy = pr.a.sy + (pr.b.sy - pr.a.sy) * t, sw = pr.a.sw + (pr.b.sw - pr.a.sw) * t;
        const cw = sw * 0.42, ch = cw * 0.55, cx = sx + c.x * sw;
        x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(cx - cw / 2, sy - ch * 0.1, cw, ch * 0.18);
        x.fillStyle = c.col; x.fillRect(cx - cw / 2, sy - ch, cw, ch * 0.9); x.fillStyle = 'rgba(20,20,30,.85)'; x.fillRect(cx - cw * 0.38, sy - ch * 0.95, cw * 0.76, ch * 0.3);
        x.fillStyle = '#ff2b2b'; x.fillRect(cx - cw * 0.46, sy - ch * 0.45, cw * 0.16, ch * 0.12); x.fillRect(cx + cw * 0.3, sy - ch * 0.45, cw * 0.16, ch * 0.12);
      }
      // 내 차
      const sh = S.shake ? (Math.random() - 0.5) * S.shake : 0, cx = W / 2 + sh, cy = H - 24, cw = 150, ch = 70, tl = (S.v > 0 && Math.random() < 0.5) ? 1 : 0;
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(cx, cy + 6, 86, 12, 0, 0, 7); x.fill();
      x.fillStyle = '#1a1a1a'; x.fillRect(cx - 78, cy - 26, 26, 30); x.fillRect(cx + 52, cy - 26, 26, 30);
      x.fillStyle = '#0b5394'; x.beginPath(); x.moveTo(cx - 75, cy - 4); x.lineTo(cx - 70, cy - ch + 18); x.lineTo(cx - 40, cy - ch); x.lineTo(cx + 40, cy - ch); x.lineTo(cx + 70, cy - ch + 18); x.lineTo(cx + 75, cy - 4); x.fill();
      x.fillStyle = '#ffffff'; x.fillRect(cx - 6, cy - ch, 12, ch - 4);
      x.fillStyle = 'rgba(160,220,255,.85)'; x.beginPath(); x.moveTo(cx - 38, cy - ch + 4); x.lineTo(cx + 38, cy - ch + 4); x.lineTo(cx + 52, cy - ch + 22); x.lineTo(cx - 52, cy - ch + 22); x.fill();
      x.fillStyle = tl || S.crash ? '#ff3030' : '#a01818'; x.fillRect(cx - 70, cy - 22, 28, 9); x.fillRect(cx + 42, cy - 22, 28, 9);
      if (S.v > MAXV * 0.8) { x.fillStyle = 'rgba(255,170,40,.8)'; x.beginPath(); x.arc(cx - 30, cy + 2, 4 + Math.random() * 5, 0, 7); x.arc(cx + 30, cy + 2, 4 + Math.random() * 5, 0, 7); x.fill(); }
      // 계기판
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(10, 10, 190, 64); x.fillRect(W - 170, 10, 160, 64);
      x.fillStyle = '#ffe24d'; x.font = '700 15px Inter, sans-serif'; x.textAlign = 'left'; x.fillText('TIME', 22, 32); x.fillText('SCORE', W - 158, 32);
      x.fillStyle = '#fff'; x.font = '900 28px Inter, sans-serif'; x.fillText(Math.ceil(S.t) + '', 22, 64); x.fillText(String(Math.round(S.km * 100) + S.passed * 50), W - 158, 64);
      x.fillStyle = '#9fe0ff'; x.font = '700 15px Inter, sans-serif'; x.fillText(Math.round(S.v / MAXV * 280) + ' km/h', 100, 64);
    },
  };
}

// ── 대전 격투 ──
function fight() {
  const GY = 390, mk = (x, face, col, cpu) => ({ x, y: GY, vx: 0, vy: 0, face, col, cpu, hp: 100, st: 'idle', t: 0, cd: 0, hitT: 0, guard: false, ai: 0, win: 0 });
  const S = { p: mk(200, 1, '#1e88e5', false), c: mk(440, -1, '#e53935', true), round: 1, t: 60, pause: 1.6, msg: 'ROUND 1', over: false, score: 0, fx: [], balls: [] };
  const MOV = { punch: [0.28, 0.08, 0.16, 70, 7], kick: [0.42, 0.14, 0.26, 92, 11] };
  const start = (f, st) => { if (f.st === 'idle' || f.st === 'walk' || (f.st === 'jump' && st !== 'special')) { f.st = st; f.t = 0; f.hitDone = false; if (st !== 'special') blip(320, 180, 0.06, 'triangle', 0.25); } };
  function hurt(f, o, dmg, kb) {
    if (f.guard && f.st !== 'jump') { dmg *= 0.2; kb *= 0.4; S.fx.push({ x: f.x, y: f.y - 70, t: 0, c: '#9fe0ff', k: 'guard' }); blip(900, 700, 0.05, 'square', 0.15); }
    else { f.st = 'hit'; f.t = 0; S.fx.push({ x: f.x - f.face * 10, y: f.y - 80, t: 0, c: '#fff36b', k: 'hit' }); noise(0.12, 0.6, 800); blip(160, 60, 0.12, 'square', 0.35); }
    f.hp = Math.max(0, f.hp - dmg); f.vx = o.face * kb;
  }
  function think(c, p, dt) {
    c.ai -= dt; const d = p.x - c.x, ad = Math.abs(d); c.face = Math.sign(d) || c.face; c.guard = false;
    if (S.balls.some((b) => b.o === p && Math.abs(b.x - c.x) < 140) && c.st !== 'jump' && Math.random() < 0.5) { c.vy = -560; c.st = 'jump'; c.t = 0; }
    if ((p.st === 'punch' || p.st === 'kick') && ad < 110 && Math.random() < 0.6) { c.guard = true; c.vx = 0; return; }
    if (c.ai > 0) return; c.ai = 0.18 + Math.random() * 0.25;
    if (ad > 260 && c.cd <= 0 && Math.random() < 0.35) { start(c, 'special'); return; }
    if (ad > 85) { c.vx = c.face * 170; if (c.st === 'idle') c.st = 'walk'; }
    else { c.vx = 0; if (Math.random() < 0.65) start(c, Math.random() < 0.6 ? 'punch' : 'kick'); else if (Math.random() < 0.3) c.vx = -c.face * 160; }
  }
  function body(x, f) {
    const { x: X, y: Y, col, face: F, st, t } = f; x.save(); x.translate(X, Y); x.scale(F, 1);
    const k = st === 'walk' ? Math.sin(t * 14) : 0, crouch = f.guard ? 8 : 0;
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 2, 40, 8, 0, 0, 7); x.fill();
    x.lineCap = 'round'; x.strokeStyle = '#1b1b2a'; x.lineWidth = 15;
    const kickOut = st === 'kick' && t > 0.1 && t < 0.3;
    x.beginPath(); x.moveTo(-6, -60 + crouch); x.lineTo(-14 - k * 10, -30); x.lineTo(-18 - k * 14, 0); x.stroke();
    x.beginPath(); x.moveTo(6, -60 + crouch); if (kickOut) { x.lineTo(40, -64); x.lineTo(78, -66); } else { x.lineTo(14 + k * 10, -30); x.lineTo(18 + k * 14, 0); } x.stroke();
    x.fillStyle = col; x.beginPath(); x.roundRect(-22, -118 + crouch, 44, 62, 14); x.fill();
    x.fillStyle = '#ffffff'; x.fillRect(-22, -70 + crouch, 44, 7);
    const punch = (st === 'punch' && t > 0.06 && t < 0.2) || (st === 'special' && t > 0.15 && t < 0.4);
    x.strokeStyle = col; x.lineWidth = 13;
    x.beginPath(); x.moveTo(8, -104 + crouch); if (punch) { x.lineTo(40, -100); x.lineTo(70, -98); } else if (f.guard) { x.lineTo(26, -110); x.lineTo(22, -132); } else { x.lineTo(22, -86); x.lineTo(30, -104); } x.stroke();
    x.beginPath(); x.moveTo(-8, -104 + crouch); if (f.guard) { x.lineTo(14, -112); x.lineTo(16, -128); } else { x.lineTo(-20, -84); x.lineTo(-6, -100 + k * 4); } x.stroke();
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(punch ? 72 : f.guard ? 22 : 31, punch ? -98 : f.guard ? -134 : -106, 10, 0, 7); x.fill();
    // 머리: 하얀 동그란 얼굴 + 검은 눈(EP World 캐릭터처럼) + 머리띠
    const hy = -140 + crouch + (st === 'hit' ? 4 : 0);
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(0, hy, 26, 0, 7); x.fill(); x.strokeStyle = '#1b1b2a'; x.lineWidth = 3; x.stroke();
    x.fillStyle = col; x.fillRect(-26, hy - 16, 52, 8); x.beginPath(); x.moveTo(-24, hy - 12); x.lineTo(-44, hy - 22 + Math.sin(t * 9) * 4); x.lineTo(-40, hy - 6); x.fill();
    x.fillStyle = '#121212'; if (st === 'hit' || st === 'ko') { x.font = '900 14px Inter'; x.textAlign = 'center'; x.fillText('x  x', 8, hy + 4); } else { x.beginPath(); x.arc(4, hy, 4.5, 0, 7); x.arc(16, hy, 4.5, 0, 7); x.fill(); }
    x.restore();
  }
  const roundOver = (w) => {
    if (w) w.win++; S.pause = 2.2;
    const pw = S.p.win, cw = S.c.win;
    if (pw >= 2 || cw >= 2) { S.msg = pw >= 2 ? 'YOU WIN!' : 'YOU LOSE'; S.end = true; S.score = pw * 1000 + Math.round(S.p.hp) * 10; if (pw >= 2) blip(523, 1046, 0.5, 'square', 0.3); return; }
    S.msg = w === S.p ? 'K.O.!  ROUND ' + (S.round + 1) : w === S.c ? 'K.O.  ROUND ' + (S.round + 1) : 'TIME  ROUND ' + (S.round + 1); S.next = true;
  };
  return {
    S, click() { start(S.p, 'punch'); },
    step(dt, K, T) {
      if (S.pause > 0) { S.pause -= dt; if (S.pause <= 0) { if (S.end) { S.over = true; return; } if (S.next) { S.next = false; S.round++; Object.assign(S.p, { x: 200, hp: 100, st: 'idle', vx: 0 }); Object.assign(S.c, { x: 440, hp: 100, st: 'idle', vx: 0 }); S.t = 60; S.balls = []; } S.msg = ''; } return; }
      S.t -= dt; if (S.t <= 0) { S.t = 0; roundOver(S.p.hp > S.c.hp ? S.p : S.c.hp > S.p.hp ? S.c : null); return; }
      const p = S.p, c = S.c;
      if (T.punch) start(p, 'punch'); if (T.kick) start(p, 'kick'); if (T.sp && p.cd <= 0) start(p, 'special');
      p.guard = K.down && p.st !== 'jump';
      if (p.st === 'idle' || p.st === 'walk') { p.vx = p.guard ? 0 : (K.left ? -220 : K.right ? 220 : 0); p.st = p.vx ? 'walk' : 'idle'; if (T.up) { p.vy = -620; p.st = 'jump'; p.t = 0; blip(200, 500, 0.1, 'square', 0.15); } }
      p.face = Math.sign(c.x - p.x) || p.face; think(c, p, dt);
      for (const [f, o] of [[p, c], [c, p]]) {
        f.t += dt; f.cd = Math.max(0, f.cd - dt);
        if (f.st === 'jump' || f.y < GY) { f.vy += 1600 * dt; f.y += f.vy * dt; if (f.y >= GY) { f.y = GY; f.vy = 0; if (f.st === 'jump') f.st = 'idle'; } }
        const m = MOV[f.st];
        if (m) { f.vx = f.y < GY ? f.vx : 0; if (!f.hitDone && f.t > m[1] && f.t < m[2] && Math.abs(o.x - f.x) < m[3] && Math.sign(o.x - f.x) === f.face && Math.abs(o.y - f.y) < 90) { f.hitDone = true; hurt(o, f, m[4], 260); } if (f.t > m[0]) f.st = 'idle'; }
        if (f.st === 'special') { f.vx = 0; if (!f.hitDone && f.t > 0.22) { f.hitDone = true; f.cd = 3; S.balls.push({ x: f.x + f.face * 60, y: f.y - 100, v: f.face * 380, o: f, t: 0 }); blip(200, 900, 0.35, 'sawtooth', 0.25); } if (f.t > 0.5) f.st = 'idle'; }
        if (f.st === 'hit') { f.vx *= 0.9; if (f.t > 0.32) f.st = f.hp <= 0 ? 'ko' : 'idle'; }
        if (f.st !== 'ko') f.x = clamp(f.x + f.vx * dt, 40, W - 40);
      }
      for (let i = S.balls.length - 1; i >= 0; i--) { const b = S.balls[i], o = b.o === p ? c : p; b.x += b.v * dt; b.t += dt;
        if (Math.abs(b.x - o.x) < 34 && Math.abs(b.y - (o.y - 90)) < 70) { hurt(o, b.o, 14, 320); S.balls.splice(i, 1); continue; }
        if (b.x < -40 || b.x > W + 40) S.balls.splice(i, 1); }
      if (Math.abs(p.x - c.x) < 50 && p.y >= GY && c.y >= GY) { const m = (50 - Math.abs(p.x - c.x)) / 2, s = Math.sign(p.x - c.x) || 1; p.x += s * m; c.x -= s * m; }
      for (const f of S.fx) f.t += dt; S.fx = S.fx.filter((f) => f.t < 0.3);
      if (p.hp <= 0 || c.hp <= 0) { if (p.hp <= 0) p.st = 'ko'; if (c.hp <= 0) c.st = 'ko'; noise(0.5, 0.7, 200); roundOver(c.hp <= 0 ? p : c); }
    },
    draw(x) {
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120a2a'); g.addColorStop(0.7, '#3b1d5e'); g.addColorStop(1, '#1a1030'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      // 네온 거리 배경 + 관중
      for (let i = 0; i < 7; i++) { x.fillStyle = ['#2a1748', '#22133d', '#301a52'][i % 3]; x.fillRect(i * 95 - 10, 120 + (i * 31 % 60), 90, 300); }
      x.font = '900 28px Inter'; x.textAlign = 'center'; x.shadowBlur = 16;
      x.shadowColor = '#ff2fd6'; x.fillStyle = '#ffb8f2'; x.fillText('ARCADE', 150, 170); x.shadowColor = '#00e5ff'; x.fillStyle = '#c8f8ff'; x.fillText('EP', 470, 150); x.shadowBlur = 0;
      x.fillStyle = '#140c26'; for (let i = 0; i < 26; i++) { x.beginPath(); x.arc(i * 26 + 6, 318 + (i % 3) * 4, 14, 0, 7); x.fill(); x.fillRect(i * 26 - 8, 318 + (i % 3) * 4, 28, 40); }
      x.fillStyle = '#5a4a6e'; x.fillRect(0, GY, W, H - GY); x.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 12; i++) x.fillRect(i * 60, GY + 18, 40, 4);
      for (const b of S.balls) { x.shadowColor = '#4dd2ff'; x.shadowBlur = 24; x.fillStyle = '#bff0ff'; x.beginPath(); x.arc(b.x, b.y, 15 + Math.sin(b.t * 30) * 3, 0, 7); x.fill(); x.shadowBlur = 0; }
      body(x, S.c); body(x, S.p);
      for (const f of S.fx) { x.strokeStyle = f.c; x.lineWidth = 4; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, r1 = 8 + f.t * 120, r2 = r1 + 16; x.moveTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1); x.lineTo(f.x + Math.cos(a) * r2, f.y + Math.sin(a) * r2); } x.stroke(); }
      // 체력·시간
      const bar = (x0, hp, col, flip, name, win) => { x.fillStyle = '#000'; x.fillRect(x0 - 3, 17, 246, 24); x.fillStyle = '#c62828'; x.fillRect(x0, 20, 240, 18); x.fillStyle = col; const w = 240 * hp / 100; x.fillRect(flip ? x0 + 240 - w : x0, 20, w, 18);
        x.fillStyle = '#fff'; x.font = '800 13px Inter'; x.textAlign = flip ? 'right' : 'left'; x.fillText(name, flip ? x0 + 240 : x0, 56); for (let i = 0; i < win; i++) { x.fillStyle = '#ffe24d'; x.beginPath(); x.arc(flip ? x0 + 228 - i * 16 : x0 + 12 + i * 16, 66, 5, 0, 7); x.fill(); } };
      bar(16, S.p.hp, '#ffe24d', false, 'YOU', S.p.win); bar(W - 256, S.c.hp, '#ffe24d', true, 'CPU', S.c.win);
      x.fillStyle = '#fff'; x.font = '900 30px Inter'; x.textAlign = 'center'; x.fillText(String(Math.ceil(S.t)), W / 2, 44);
      x.fillStyle = S.p.cd > 0 ? 'rgba(255,255,255,.25)' : '#9fe0ff'; x.font = '800 12px Inter'; x.fillText(S.p.cd > 0 ? 'SPECIAL ' + S.p.cd.toFixed(1) : 'SPECIAL READY (L)', W / 2, 66);
      if (S.msg) { x.font = '900 54px Inter'; x.lineWidth = 8; x.strokeStyle = '#1b0f33'; x.strokeText(S.msg, W / 2, 230); x.fillStyle = '#ffe24d'; x.fillText(S.msg, W / 2, 230); }
    },
  };
}

// ── 댄스 ──
function dance() {
  const BPM = 124, SPB = 60 / BPM, BEATS = 104, TRAVEL = 1.5, TY = 88, LX = [W / 2 - 150, W / 2 - 50, W / 2 + 50, W / 2 + 150], r = R(42);
  const notes = [];
  for (let b = 8; b < BEATS - 4; b++) {
    const lvl = b < 32 ? 0 : b < 72 ? 1 : 2;
    const add = (t, l) => notes.push({ t, l, hit: null });
    if (b % 2 === 0 || r() < 0.45 + lvl * 0.15) add(b * SPB, Math.floor(r() * 4));
    if (lvl >= 1 && r() < 0.25 + lvl * 0.12) add((b + 0.5) * SPB, Math.floor(r() * 4));
    if (lvl === 2 && b % 8 === 7) { const a = Math.floor(r() * 4); add(b * SPB, (a + 2) % 4); }
  }
  const S = { t: -1.6, score: 0, combo: 0, max: 0, judge: '', jt: 0, over: false, flash: [0, 0, 0, 0], counts: { PERFECT: 0, GREAT: 0, GOOD: 0, MISS: 0 } };
  let a0 = null, nextBeat = -4; const CH = [[0, 3, 7], [5, 8, 12], [7, 11, 14], [3, 7, 10]];
  function schedule(now) { // 박자 소리: 킥·하이햇·클랩·베이스·코드
    const a = ac(); if (!a) return;
    while (nextBeat * SPB < now + 0.25 && nextBeat < BEATS) {
      const at = a0 + nextBeat * SPB - a.currentTime; if (at > -0.05) {
        const bar = Math.floor(nextBeat / 4) % 4, root = 110 * Math.pow(2, CH[bar][0] / 12);
        blip(150, 45, 0.25, 'sine', 0.9, Math.max(0, at)); noise(0.04, 0.18, 7000, Math.max(0, at + SPB / 2));
        if (nextBeat % 2 === 1) noise(0.12, 0.35, 1500, Math.max(0, at));
        blip(root / 2, root / 2, SPB * 0.45, 'sawtooth', 0.12, Math.max(0, at + SPB / 2));
        if (nextBeat % 4 === 0) for (const s of CH[bar]) blip(root * 2 * Math.pow(2, (s - CH[bar][0]) / 12), root * 2 * Math.pow(2, (s - CH[bar][0]) / 12), SPB * 3.5, 'triangle', 0.05, Math.max(0, at));
      }
      nextBeat++;
    }
  }
  const arrow = (x, cx, cy, dir, s, fill, line) => {
    x.save(); x.translate(cx, cy); x.rotate([Math.PI / 2, Math.PI, 0, -Math.PI / 2][dir]); x.scale(s, s);
    x.beginPath(); x.moveTo(0, -34); x.lineTo(30, -2); x.lineTo(13, -2); x.lineTo(13, 30); x.lineTo(-13, 30); x.lineTo(-13, -2); x.lineTo(-30, -2); x.closePath();
    if (fill) { x.fillStyle = fill; x.fill(); } x.lineWidth = 4; x.strokeStyle = line; x.stroke(); x.restore();
  };
  const COL = ['#ff3ea5', '#3ec8ff', '#3eff8b', '#ffd23e'];
  function judge(l) {
    let best = null, bd = 0.15;
    for (const n of notes) if (n.l === l && n.hit == null) { const d = Math.abs(n.t - S.t); if (d < bd) { bd = d; best = n; } }
    S.flash[l] = 0.12; if (!best) return;
    const j = bd < 0.045 ? 'PERFECT' : bd < 0.09 ? 'GREAT' : 'GOOD'; best.hit = j; S.counts[j]++;
    S.combo++; S.max = Math.max(S.max, S.combo); S.score += { PERFECT: 300, GREAT: 200, GOOD: 100 }[j] + Math.min(S.combo, 50) * 4; S.judge = j; S.jt = 0.5;
  }
  return {
    S, step(dt, K, T) {
      const a = ac();
      if (a && a0 == null) a0 = a.currentTime + 1.6;
      S.t = a && a0 != null ? a.currentTime - a0 : S.t + dt; schedule(S.t);
      for (let l = 0; l < 4; l++) if (T['l' + l]) judge(l);
      for (const n of notes) if (n.hit == null && S.t - n.t > 0.15) { n.hit = 'MISS'; S.counts.MISS++; S.combo = 0; S.judge = 'MISS'; S.jt = 0.5; }
      S.jt -= dt; for (let l = 0; l < 4; l++) S.flash[l] = Math.max(0, S.flash[l] - dt);
      if (S.t > BEATS * SPB + 0.5) S.over = true;
    },
    draw(x) {
      const beat = S.t / SPB, pulse = Math.max(0, 1 - (beat - Math.floor(beat)) * 3);
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d0221'); g.addColorStop(1, '#2b0b52'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 9; i++) { x.strokeStyle = `rgba(255,62,165,${0.12 + 0.2 * pulse})`; x.lineWidth = 2; x.beginPath(); x.moveTo(W / 2, H * 0.55); x.lineTo(i * W / 8, H); x.stroke(); }
      for (let i = 0; i < 6; i++) { const y = H * 0.55 + ((i + (S.t * 2) % 1) / 6) ** 2 * H * 0.45; x.strokeStyle = 'rgba(62,200,255,.18)'; x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke(); }
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(LX[0] - 48, 0, LX[3] - LX[0] + 96, H);
      for (let l = 0; l < 4; l++) arrow(x, LX[l], TY, l, 1 + S.flash[l] * 1.5, S.flash[l] ? 'rgba(255,255,255,.6)' : 'rgba(255,255,255,.06)', `rgba(255,255,255,${0.4 + pulse * 0.5})`);
      for (const n of notes) { if (n.hit && n.hit !== 'MISS') continue; const dtN = n.t - S.t; if (dtN > TRAVEL || dtN < -0.3) continue;
        const y = TY + dtN / TRAVEL * (H - TY + 40); arrow(x, LX[n.l], y, n.l, 0.95, COL[n.l], '#ffffff'); }
      x.textAlign = 'center'; if (S.jt > 0) { x.font = '900 40px Inter'; x.fillStyle = { PERFECT: '#ffe24d', GREAT: '#3eff8b', GOOD: '#3ec8ff', MISS: '#ff4d6d' }[S.judge]; x.globalAlpha = Math.min(1, S.jt * 3); x.fillText(S.judge, W / 2, 250); x.globalAlpha = 1; }
      if (S.combo > 3) { x.font = '900 26px Inter'; x.fillStyle = '#fff'; x.fillText(S.combo + ' COMBO', W / 2, 290); }
      x.textAlign = 'left'; x.font = '800 14px Inter'; x.fillStyle = '#ffb8f2'; x.fillText('SCORE', 18, 34); x.font = '900 26px Inter'; x.fillStyle = '#fff'; x.fillText(String(S.score), 18, 64);
      const pr = clamp(S.t / (BEATS * SPB), 0, 1); x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(18, H - 22, W - 36, 6); x.fillStyle = '#ff3ea5'; x.fillRect(18, H - 22, (W - 36) * pr, 6);
      if (S.t < 0) { x.textAlign = 'center'; x.font = '900 60px Inter'; x.fillStyle = '#ffe24d'; x.fillText(String(Math.ceil(-S.t)), W / 2, 260); }
    },
  };
}
const MAKERS = { race, fight, dance };

export function createArcadeGames({ controls, onEnd, onStart }) {
  const root = document.createElement('div'); root.id = 'arcOv'; root.hidden = true;
  root.style.cssText = 'position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:rgba(6,4,14,.55)';
  root.innerHTML = `<div class="ao-cab" style="background:linear-gradient(#2a2340,#120e22);padding:18px 18px 14px;border-radius:22px;box-shadow:0 0 0 3px #674EA7,0 0 40px rgba(160,90,255,.55),0 20px 60px rgba(0,0,0,.6);text-align:center;color:#fff;font:600 13px Inter,'Asta Sans',sans-serif">
    <div class="ao-t" style="font:900 22px Inter,sans-serif;letter-spacing:.12em;margin-bottom:10px;color:#ffe24d;text-shadow:0 0 12px #ff2fd6"></div>
    <canvas width="${W}" height="${H}" style="display:block;border-radius:10px;background:#000;width:min(80vw,${W}px);aspect-ratio:4/3;height:auto"></canvas>
    <div class="ao-h" style="margin-top:10px;opacity:.75"></div></div>`;
  document.body.appendChild(root);
  const cv = root.querySelector('canvas'), x = cv.getContext('2d'), title = root.querySelector('.ao-t'), help = root.querySelector('.ao-h');
  const K = { left: 0, right: 0, up: 0, down: 0 }; let T = {}, game = null, kind = null, done = false, raf = 0, last = 0;
  const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
  const LANE = { ArrowLeft: 0, KeyA: 0, ArrowDown: 1, KeyS: 1, ArrowUp: 2, KeyW: 2, ArrowRight: 3, KeyD: 3 };
  addEventListener('keydown', (e) => {
    if (!kind) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
    if (e.code === 'Escape') { close(); return; }
    if (done) { if (e.code === 'Enter' || e.code === 'Space') begin(); return; }
    const k = KEYMAP[e.code]; if (k) { K[k] = 1; if (k === 'up') T.up = 1; }
    if (kind === 'dance' && LANE[e.code] != null) T['l' + LANE[e.code]] = 1;
    if (e.code === 'KeyJ') T.punch = 1; if (e.code === 'KeyK') T.kick = 1; if (e.code === 'KeyL') T.sp = 1;
  }, true);
  addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) K[k] = 0; }, true);
  root.addEventListener('pointerdown', (e) => { if (e.target === root) { close(); return; } if (kind === 'fight' && !done) game.click(); else if (done) begin(); });
  function best() { return +(localStorage.getItem('epw.arc.' + kind) || 0); }
  function begin() { game = MAKERS[kind](); done = false; T = {}; last = performance.now(); onStart?.(kind); }
  function loop() {
    raf = requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!done) { game.step(dt, K, T); T = {}; }
    game.draw(x);
    if (!done && game.S.over) {
      done = true; const sc = game.S.score | 0, hi = Math.max(best(), sc); localStorage.setItem('epw.arc.' + kind, hi); onEnd?.(kind, sc, sc >= hi && sc > 0);
      blip(392, 784, 0.4, 'square', 0.25);
    }
    if (done) {
      x.fillStyle = 'rgba(8,4,20,.72)'; x.fillRect(0, 0, W, H); x.textAlign = 'center';
      x.font = '900 44px Inter'; x.fillStyle = '#ffe24d'; x.fillText(kind === 'fight' ? (game.S.p.win >= 2 ? 'YOU WIN!' : 'GAME OVER') : 'FINISH!', W / 2, 170);
      x.font = '800 18px Inter'; x.fillStyle = '#fff'; x.fillText('SCORE  ' + (game.S.score | 0), W / 2, 220); x.fillStyle = '#9fe0ff'; x.fillText('BEST  ' + best(), W / 2, 252);
      if (kind === 'dance') { const c = game.S.counts; x.font = '700 14px Inter'; x.fillStyle = '#ddd'; x.fillText(`PERFECT ${c.PERFECT}   GREAT ${c.GREAT}   GOOD ${c.GOOD}   MISS ${c.MISS}   MAX COMBO ${game.S.max}`, W / 2, 290); }
      x.font = '700 15px Inter'; x.fillStyle = '#ffb8f2'; x.fillText('Enter  다시 하기     Esc  나가기', W / 2, 340);
    }
  }
  function open(k) {
    kind = k; title.textContent = TITLES[k]; help.textContent = HELP[k] + '     Esc  나가기'; root.hidden = false; controls?.unlock?.();
    for (const q in K) K[q] = 0; ac(); begin(); cancelAnimationFrame(raf); loop();
  }
  function close() { if (!kind) return; const k = kind; kind = null; root.hidden = true; cancelAnimationFrame(raf); controls?.relock?.(); onEnd?.(k, null); }
  return { open, close, get playing() { return kind; }, canvas: cv, click() { if (kind === 'fight' && !done) game.click(); } };
}
