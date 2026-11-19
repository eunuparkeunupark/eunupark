var $ = function (id) { return document.getElementById(id); };
var cheer = $('cheer');

// ---------- copy ----------
var METRICS = [
  { t: '수능 잘 볼 가능성', s: '수능 잘 볼' },
  { t: '끝나고 발 뻗고 편하게 잘 확률', s: '발 뻗고 푹 잘' },
  { t: '끝나고 교문을 웃는 얼굴로 나올 확률', s: '웃으며 교문을 나설' },
  { t: '시험지 받자마자 아는 문제가 보일 확률', s: '술술 풀어낼' },
  { t: '듣기평가를 한 문제도 안 놓칠 확률', s: '듣기까지 완벽할' },
  { t: '마킹 한 번에 깔끔하게 끝낼 확률', s: '마킹까지 완벽할' },
  { t: '컨디션 최고로 시험장에 들어갈 확률', s: '컨디션 최고일' },
  { t: '마지막 문제까지 여유롭게 풀 확률', s: '끝까지 여유로울' },
  { t: '실수 없이 내 실력 그대로 보여줄 확률', s: '실력 발휘할' },
  { t: '수능 대박 날 확률', s: '대박 날' },
  { t: '원하는 곳에 합격할 확률', s: '꿈을 이룰' },
  { t: '긴장 안 하고 평소처럼 풀 확률', s: '떨지 않고 해낼' }
];
var BODY = [
  '수능을 앞둔 여러분, 그동안 고생하셨습니다. 열심히 한 만큼, 그에 맞는 결과를 맞이하게 될 거라고 믿습니다.',
  '저는 입시에서 결과만큼이나 중요한 것이, 자신의 꿈을 향해 노력하고 공부해온 그 과정이라고 생각합니다. 세상은 더 이상 과거와 같지 않습니다. AI의 등장으로 문제를 빨리 푸는 능력이나 많은 정보를 저장하는 능력은, 앞으로 그것만으로는 큰 경쟁력이 되기 어려워질 가능성이 높습니다. 오히려 능동적으로 문제를 찾고 해결하려고 행동하는 사람이 더 높이 평가받게 될 것입니다.',
  '여러분이 미래를 꿈꾸며 수많은 고난과 역경을 헤쳐 온 그 노력과 끈기는, 능동적으로 해결하는 힘의 바탕이 될 것입니다. 훗날 또 다른 열정을 좇을 때에도 큰 자양분이 되어줄 것이라고 자신 있게 말합니다! 시험이 끝난 뒤, 스스로 쏟은 노력을 떠올리며 마음 편히 미래를 그려볼 수 있기를 기원합니다.',
  '내일 모두 화이팅입니다!'
];
var BIG = [100000, 999999, 1000000, 314159, 777777, 123456];

function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

// ---------- steps ----------
function show(step) {
  ['stepIntro', 'stepBar', 'stepResult'].forEach(function (id) { $(id).classList.toggle('show', id === step); });
  cheer.dataset.step = step === 'stepIntro' ? 'intro' : step === 'stepBar' ? 'bar' : 'result';
}

function parseBirth(s) {
  var d = String(s).replace(/\D/g, '');
  if (d.length !== 8) return null;
  var y = +d.slice(0, 4), m = +d.slice(4, 6), day = +d.slice(6, 8);
  var dt = new Date(y, m - 1, day);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== day) return null;
  if (y < 1900 || y > new Date().getFullYear()) return null;
  return { y: y, m: m, d: day };
}

var current = null;

// special names (easter eggs)
var NEXT_YEAR = ['성우진', '황지원', '홍성연', '박윤우'];
var NOT_TAKING = ['권해민', '권서준'];
var DEFAULT_CONG = ['축하드립니다 !', '엄청난 행운아셨군요!'];

async function run(name, b) {
  var key = name.replace(/\s+/g, '');
  var kind = NEXT_YEAR.indexOf(key) >= 0 ? 'next' : NOT_TAKING.indexOf(key) >= 0 ? 'nope' : 'normal';
  var metric = kind === 'normal' ? pick(METRICS) : METRICS[0], big = pick(BIG), low = rnd(7, 64);
  var pctText = kind === 'next' ? '0%' : kind === 'nope' ? '67%' : big + '%';
  if (kind === 'nope') low = 67;
  if (kind === 'next') low = rnd(35, 75);
  current = {
    name: name, b: b, metric: metric, pctText: pctText,
    cong: kind === 'next' ? ['내년을 기약하길...'] : kind === 'nope' ? ['? 넌 수능도 안 보잖니.', '내가 모를 줄 알았니?'] : DEFAULT_CONG,
    body: kind === 'normal' ? BODY : [], confetti: kind === 'normal', kind: kind
  };
  try {
    CHEERLOG.add({ t: new Date().toISOString(), name: name, birth: b.y + '-' + (b.m < 10 ? '0' : '') + b.m + '-' + (b.d < 10 ? '0' : '') + b.d, metric: metric.t, pct: pctText, device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' });
  } catch (e) {}

  $('whoLine').textContent = name + '/' + b.y + '년' + b.m + '월' + b.d + '일생';
  $('metricTitle').textContent = metric.t;
  var fill = $('fill'), pct = $('pct'), bar = fill.parentNode;
  bar.classList.remove('boom'); fill.style.width = '0%'; pct.textContent = '0%';
  show('stepBar');
  await sleep(350);

  // count up to a modest number...
  await new Promise(function (res) {
    var t0 = performance.now(), dur = 1500;
    (function f(now) {
      var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3), v = Math.round(low * e);
      fill.style.width = Math.max(e * low, 8) + '%'; pct.textContent = v + '%';
      p < 1 ? requestAnimationFrame(f) : res();
    })(t0);
  });
  await sleep(800);
  if (kind === 'next') {
    // ...then drain back down to 0%
    await new Promise(function (res) {
      var t0 = performance.now(), dur = 1400;
      (function f(now) {
        var p = Math.min(1, (now - t0) / dur), e = p * p, v = Math.round(low * (1 - e));
        fill.style.width = Math.max((1 - e) * low, 8) + '%'; pct.textContent = v + '%';
        p < 1 ? requestAnimationFrame(f) : res();
      })(t0);
    });
    pct.textContent = '0%';
    await sleep(1100);
  } else if (kind === 'nope') {
    await sleep(900);
  } else {
    // ...then burst out of the bar
    bar.classList.add('boom');
    pct.textContent = big + '%!!!!!!!!!';
    await sleep(2100);
  }

  $('resTitle').textContent = metric.t;
  $('resPct').textContent = pctText;
  $('resPct').style.color = kind === 'next' ? '#d02b1c' : kind === 'nope' ? '#555' : '';
  $('congText').innerHTML = current.cong.join('<br>');
  $('signLead').textContent = metric.s;
  $('signName').textContent = name;
  $('cardBody').innerHTML = current.body.map(function (p) { return '<p>' + p.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>'; }).join('');
  show('stepResult');
  fitResult();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (current.confetti) confettiBurst();
}

$('cheerForm').addEventListener('submit', function (e) {
  e.preventDefault();
  var name = $('inName').value.trim(), b = parseBirth($('inBirth').value), err = $('formErr');
  if (!name) { err.textContent = '이름을 입력해 주세요.'; return; }
  if (!b) { err.textContent = '생년월일을 8자리 숫자로 입력해 주세요. (예: 20081031)'; return; }
  err.textContent = '';
  document.activeElement && document.activeElement.blur();
  run(name, b);
});
$('inBirth').addEventListener('input', function () { $('formErr').textContent = ''; });

$('btnAgain').addEventListener('click', function () {
  $('inName').value = ''; $('inBirth').value = '';
  show('stepIntro'); stopConfetti();
});
$('scrollHint').addEventListener('click', function () {
  CHEERLOG.track('more', '', current ? current.name : ''); $('why').scrollIntoView({ behavior: 'smooth' }); });

$('links').addEventListener('click', function (e) {
  var a = e.target.closest('a'); if (!a) return;
  var l = a.querySelector('.wl');
  CHEERLOG.track('service', (l && l.getAttribute('aria-label')) || a.href, current ? current.name : '');
});

// feedback form
var fbLast = 0;
$('fbForm').addEventListener('submit', function (e) {
  e.preventDefault();
  var v = $('fbText').value.trim(), msg = $('fbMsg');
  if (!v) return;
  if (Date.now() - fbLast < 4000) { msg.textContent = '잠시 후 다시 보내주세요.'; return; }
  fbLast = Date.now();
  CHEERLOG.feedback(v, current ? current.name : '');
  $('fbText').value = ''; msg.textContent = '소중한 의견 감사합니다!';
  setTimeout(function () { msg.textContent = ''; }, 5000);
});

// shrink the result card (--s) until card + buttons fit the viewport
function fitResult() {
  var step = $('stepResult'), head = document.querySelector('.ch-head');
  if (!step.classList.contains('show')) return;
  var s = 1; step.style.setProperty('--s', s);
  while (head.offsetHeight + step.offsetHeight > window.innerHeight && s > 0.62) { s = Math.round((s - 0.03) * 100) / 100; step.style.setProperty('--s', s); }
}
addEventListener('resize', fitResult);

// ---------- confetti / streamers ----------
var cf = $('confetti'), cx = cf.getContext('2d'), parts = [], cfRun = false;
var COLORS = ['#ff4d4d', '#ffb020', '#ffe14d', '#4cd37b', '#4db8ff', '#8b6cff', '#ff6fb5'];
function sizeCf() { cf.width = innerWidth * Math.min(devicePixelRatio || 1, 2); cf.height = innerHeight * Math.min(devicePixelRatio || 1, 2); }
function spawn(side, n) {
  var k = cf.width / innerWidth;
  for (var i = 0; i < n; i++) {
    var left = side === 'left';
    parts.push({
      x: (left ? 0 : innerWidth) * k, y: innerHeight * (0.45 + Math.random() * 0.35) * k,
      vx: (left ? 1 : -1) * (6 + Math.random() * 12) * k, vy: -(8 + Math.random() * 14) * k,
      w: (5 + Math.random() * 7) * k, h: (9 + Math.random() * 16) * k, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4,
      c: COLORS[(Math.random() * COLORS.length) | 0], life: 0
    });
  }
}
function tick() {
  cx.clearRect(0, 0, cf.width, cf.height);
  var k = cf.width / innerWidth;
  parts = parts.filter(function (p) { return p.y < cf.height + 40 && p.life < 420; });
  parts.forEach(function (p) {
    p.life++; p.vy += 0.38 * k; p.vx *= 0.992; p.x += p.vx + Math.sin(p.life / 9 + p.r) * 1.2 * k; p.y += p.vy; p.r += p.vr;
    cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); cx.restore();
  });
  if (parts.length || cfRun) requestAnimationFrame(tick); else cx.clearRect(0, 0, cf.width, cf.height);
}
function confettiBurst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  sizeCf(); cfRun = true;
  var n = 0, id = setInterval(function () { spawn('left', 28); spawn('right', 28); if (++n >= 5) { clearInterval(id); cfRun = false; } }, 380);
  requestAnimationFrame(tick);
}
function stopConfetti() { parts = []; cfRun = false; cx.clearRect(0, 0, cf.width, cf.height); }
addEventListener('resize', sizeCf);

// ---------- share / save image ----------
function wrap(ctx, text, maxW) {
  var lines = [], line = '';
  text.split(/(\s+)/).forEach(function (tok) {
    if (!tok) return;
    var t = line + tok;
    if (ctx.measureText(t).width <= maxW) { line = t; return; }
    if (line.trim()) { lines.push(line.trimEnd()); line = ''; }
    tok = tok.trimStart();
    // very long token: break by characters
    for (var i = 0; i < tok.length; i++) {
      var tt = line + tok[i];
      if (ctx.measureText(tt).width > maxW && line) { lines.push(line); line = tok[i]; } else line = tt;
    }
  });
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

async function buildImage(cta) {
  var FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
  try { await document.fonts.load('700 40px "Hedvig Letters Serif"'); } catch (e) {}
  var W = 1080, PAD = 70, CW = W - 120, cvs = document.createElement('canvas'), ctx = cvs.getContext('2d');
  var c = current;
  // measure
  ctx.font = '400 27px ' + FONT;
  var paras = c.body.map(function (p) { return wrap(ctx, p, CW - PAD * 2); });
  var bodyLines = paras.reduce(function (a, p) { return a + p.length; }, 0), LH = 42, PG = 26;
  var cardH = 60 + c.cong.length * 62 + 40 + 60 + 70 + bodyLines * LH + Math.max(0, paras.length - 1) * PG + (paras.length ? 50 : -30) + 150 + 40;
  var top = 150, H = top + cardH + 70 + (cta ? 130 : 0);
  cvs.width = W; cvs.height = H;
  ctx.fillStyle = '#f8f8f8'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#111'; ctx.font = '700 64px "Hedvig Letters Serif", serif'; ctx.fillText('Eunu Park', W / 2, 90);
  // card
  var cx0 = 60, cy0 = top;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#fff'; rrect(ctx, cx0, cy0, CW, cardH, 56); ctx.fill(); ctx.restore();
  var y = cy0 + 100; ctx.fillStyle = '#111'; ctx.font = '700 44px ' + FONT;
  c.cong.forEach(function (ln, i) { ctx.fillText(ln, W / 2, y); if (i < c.cong.length - 1) y += 62; }); y += 100;
  ctx.font = '700 36px ' + FONT;
  var t1 = c.metric.t + ' ', t2 = c.pctText;
  var w1 = ctx.measureText(t1).width, w2 = ctx.measureText(t2).width, sx = W / 2 - (w1 + w2) / 2;
  ctx.textAlign = 'left'; ctx.fillText(t1, sx, y); ctx.fillStyle = c.kind === 'next' ? '#d02b1c' : c.kind === 'nope' ? '#555' : '#ff6a00'; ctx.fillText(t2, sx + w1, y);
  ctx.fillStyle = '#222'; ctx.font = '400 27px ' + FONT; y += 70;
  paras.forEach(function (lines, i) { lines.forEach(function (ln) { ctx.fillText(ln, cx0 + PAD, y); y += LH; }); y += PG; });
  y += 30; ctx.textAlign = 'center'; ctx.fillStyle = '#111'; ctx.font = '700 36px ' + FONT;
  var a = c.metric.s + ' ', bn = c.name, cc = ' 씨에게,';
  ctx.font = '700 36px ' + FONT; var wa = ctx.measureText(a).width, wc = ctx.measureText(cc).width;
  ctx.font = '700 54px ' + FONT; var wb = ctx.measureText(bn).width, tx = W / 2 - (wa + wb + wc) / 2;
  ctx.textAlign = 'left'; ctx.font = '700 36px ' + FONT; ctx.fillText(a, tx, y);
  ctx.font = '700 54px ' + FONT; ctx.fillText(bn, tx + wa, y);
  ctx.font = '700 36px ' + FONT; ctx.fillText(cc, tx + wa + wb, y);
  y += 78; ctx.textAlign = 'center'; ctx.font = '700 46px "Hedvig Letters Serif", serif';
  ctx.fillText('Eunu Park , 박은우가.', W / 2, y);
  if (cta) {
    // "try it yourself" call-to-action under the card
    var label = '나도 하기', url = 'eunupark.com', by = top + cardH + 34, bh = 84;
    ctx.font = '700 34px ' + FONT; var lw = ctx.measureText(label).width;
    ctx.font = '700 34px "Hedvig Letters Serif", serif'; var uw = ctx.measureText(url).width;
    var bw = lw + uw + 100, bx = (W - bw) / 2;
    ctx.fillStyle = '#111'; rrect(ctx, bx, by, bw, bh, 42); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = '700 34px ' + FONT; ctx.fillText(label, bx + 36, by + 55);
    ctx.fillStyle = '#ffb020'; ctx.font = '700 34px "Hedvig Letters Serif", serif'; ctx.fillText(url, bx + 64 + lw, by + 55);
  }
  return new Promise(function (res) { cvs.toBlob(res, 'image/png'); });
}

function toast(msg) {
  var t = $('toast') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'toast', className: 'toast' });
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 2400);
}
function download(blob) {
  var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'eunupark-cheer.png';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
}
$('btnSave').addEventListener('click', async function () {
  if (!current) return;
  CHEERLOG.track('save', current.metric.t, current.name);
  var blob = await buildImage(); download(blob); toast('사진을 저장했어요');
});
$('btnShare').addEventListener('click', async function () {
  if (!current) return;
  CHEERLOG.track('share', current.metric.t, current.name);
  var blob = await buildImage(true);
  var file = new File([blob], 'eunupark-cheer.png', { type: 'image/png' });
  var text = current.name + '님의 수능 응원 결과 - Eunu Park\n나도 하기 👉 https://eunupark.com';
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: '수능 응원', text: text }); return; }
    if (navigator.share) { await navigator.share({ title: '수능 응원', text: text, url: 'https://eunupark.com' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  download(blob); toast('공유가 지원되지 않아 사진으로 저장했어요');
});

window.CHEER = { run: run };
