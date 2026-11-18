import { Char, pickTwo } from './chars.js';

var $ = function (id) { return document.getElementById(id); };
var cheer = $('cheer');

// ---------- copy ----------
var METRICS = [
  { t: '수능 잘 볼 가능성', s: '수능 잘 볼' },
  { t: '끝나고 발 뻗고 편하게 잘 확률', s: '발 뻗고 푹 잘' },
  { t: '끝나고 교문을 웃는 얼굴로 나올 확률', s: '웃으며 교문을 나설' },
  { t: '찍은 문제가 줄줄이 맞을 확률', s: '찍는 족족 맞힐' },
  { t: '시험지 받자마자 아는 문제가 보일 확률', s: '술술 풀어낼' },
  { t: '듣기평가를 한 문제도 안 놓칠 확률', s: '듣기까지 완벽할' },
  { t: '마킹 한 번에 깔끔하게 끝낼 확률', s: '마킹까지 완벽할' },
  { t: '점심 도시락이 꿀맛일 확률', s: '도시락이 꿀맛일' },
  { t: '컨디션 최고로 시험장에 들어갈 확률', s: '컨디션 최고일' },
  { t: '마지막 문제까지 여유롭게 풀 확률', s: '끝까지 여유로울' },
  { t: '끝나고 치킨이 기가 막히게 맛있을 확률', s: '치킨이 꿀맛일' },
  { t: '끝나고 친구들과 신나게 놀 확률', s: '신나게 놀' },
  { t: '끝나고 늦잠 실컷 잘 확률', s: '늦잠 실컷 잘' },
  { t: '실수 없이 내 실력 그대로 보여줄 확률', s: '실력 발휘할' },
  { t: '시험 직전에 본 문제가 그대로 나올 확률', s: '운까지 따라줄' },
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

// ---------- characters ----------
var L = null, R = null, ready = false;
function startChars() {
  try {
    L = new Char($('cL'), 'left'); R = new Char($('cR'), 'right');
  } catch (e) { $('cL').hidden = $('cR').hidden = true; return; }
  var last = performance.now();
  (function loop(now) { var dt = Math.min(0.05, (now - last) / 1000); last = now; L.update(dt); R.update(dt); requestAnimationFrame(loop); })(last);
  assign();
}
async function assign() {
  ready = false;
  $('cL').classList.remove('in'); $('cR').classList.remove('in');
  var two = pickTwo();
  try {
    await Promise.all([L.setModel(two[0]), R.setModel(two[1])]);
    L.play('idle'); R.play('idle'); ready = true;
    $('cL').classList.add('in'); $('cR').classList.add('in');
  } catch (e) { console.warn(e); }
}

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

async function run(name, b) {
  var metric = pick(METRICS), big = pick(BIG), low = rnd(7, 64);
  current = { name: name, b: b, metric: metric, big: big };
  try {
    CHEERLOG.add({ t: new Date().toISOString(), name: name, birth: b.y + '-' + (b.m < 10 ? '0' : '') + b.m + '-' + (b.d < 10 ? '0' : '') + b.d, metric: metric.t, pct: big + '%', device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' });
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
  // ...then burst out of the bar
  bar.classList.add('boom');
  pct.textContent = big + '%!!!!!!!!!';
  await sleep(2100);

  $('resTitle').textContent = metric.t;
  $('resPct').textContent = big + '%';
  $('signLead').textContent = metric.s;
  $('signName').textContent = name;
  $('cardBody').innerHTML = BODY.map(function (p) { return '<p>' + p.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</p>'; }).join('');
  show('stepResult');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (ready) { L.play('dance'); R.play('clap'); }
  confettiBurst();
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
  if (ready) { L.play('idle'); R.play('idle'); }
  assign();
});
$('scrollHint').addEventListener('click', function () { $('why').scrollIntoView({ behavior: 'smooth' }); });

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

async function buildImage() {
  var FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif';
  try { await document.fonts.load('700 40px "Hedvig Letters Serif"'); } catch (e) {}
  var W = 1080, PAD = 70, CW = W - 120, cvs = document.createElement('canvas'), ctx = cvs.getContext('2d');
  var c = current;
  // measure
  ctx.font = '400 27px ' + FONT;
  var paras = BODY.map(function (p) { return wrap(ctx, p, CW - PAD * 2); });
  var bodyLines = paras.reduce(function (a, p) { return a + p.length; }, 0), LH = 42, PG = 26;
  var cardH = 60 + 2 * 62 + 40 + 60 + 70 + bodyLines * LH + (paras.length - 1) * PG + 50 + 150 + 40;
  var chW = 430, top = 150, chH = Math.round(chW * 4 / 3), H = top + cardH + 30 + chH;
  cvs.width = W; cvs.height = H;
  ctx.fillStyle = '#f8f8f8'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#111'; ctx.font = '700 64px "Hedvig Letters Serif", serif'; ctx.fillText('Eunu Park', W / 2, 90);
  // characters (behind the card's lower edge)
  var cl = L && ready ? L.snapshot() : null, cr = R && ready ? R.snapshot() : null;
  var chY = top + cardH + 30;
  if (cl) ctx.drawImage(cl, 20, chY, chW, chW * cl.height / cl.width);
  if (cr) ctx.drawImage(cr, W - 20 - chW, chY, chW, chW * cr.height / cr.width);
  // card
  var cx0 = 60, cy0 = top;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#fff'; rrect(ctx, cx0, cy0, CW, cardH, 56); ctx.fill(); ctx.restore();
  var y = cy0 + 100; ctx.fillStyle = '#111'; ctx.font = '700 44px ' + FONT;
  ctx.fillText('축하드립니다 !', W / 2, y); y += 62; ctx.fillText('엄청난 행운아셨군요!', W / 2, y); y += 100;
  ctx.font = '700 36px ' + FONT;
  var t1 = c.metric.t + ' ', t2 = c.big + '%';
  var w1 = ctx.measureText(t1).width, w2 = ctx.measureText(t2).width, sx = W / 2 - (w1 + w2) / 2;
  ctx.textAlign = 'left'; ctx.fillText(t1, sx, y); ctx.fillStyle = '#ff6a00'; ctx.fillText(t2, sx + w1, y);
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
  var blob = await buildImage(); download(blob); toast('사진을 저장했어요');
});
$('btnShare').addEventListener('click', async function () {
  if (!current) return;
  var blob = await buildImage();
  var file = new File([blob], 'eunupark-cheer.png', { type: 'image/png' });
  var text = current.name + '님의 수능 응원 결과 - Eunu Park';
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: '수능 응원', text: text }); return; }
    if (navigator.share) { await navigator.share({ title: '수능 응원', text: text, url: location.href }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  download(blob); toast('공유가 지원되지 않아 사진으로 저장했어요');
});

startChars();
window.CHEER = { run: run, chars: function () { return [L, R]; } };
