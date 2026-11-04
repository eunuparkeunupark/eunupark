'use strict';
// 데모 데이터: 실시간 시세 연결이 안 될 때만 사용. 모든 값은 가짜(시드 기반 난수).
// TSLA 만 스크린샷 시안 값(403.82 등)을 그대로 씀. 투자 판단에 쓰면 안 됨.
const US = { tz: 'America/New_York', open: [9, 30], close: [16, 0], post: 48, currency: 'USD' };
const KR = { tz: 'Asia/Seoul', open: [9, 0], close: [15, 30], post: 0, currency: 'KRW' };
let MK = US; // 현재 생성 중인 시장 (동기 함수라 호출 시작 때 설정)
const isKrSym = (s) => /\.(KS|KQ)$/.test(s);

const KNOWN = {
  TSLA: { name: 'Tesla Inc', exchange: 'NASDAQ' },
  V: { name: 'Visa Inc.', exchange: 'NYSE' },
  MSFT: { name: 'Microsoft Corp', exchange: 'NASDAQ' },
  NKE: { name: 'Nike Inc', exchange: 'NYSE' },
  AAPL: { name: 'Apple Inc', exchange: 'NASDAQ' },
  NVDA: { name: 'NVIDIA Corp', exchange: 'NASDAQ' },
  GOOGL: { name: 'Alphabet Inc', exchange: 'NASDAQ' },
  AMZN: { name: 'Amazon.com Inc', exchange: 'NASDAQ' },
  META: { name: 'Meta Platforms Inc', exchange: 'NASDAQ' },
};

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function gauss(rnd) {
  let u = 0;
  let v = 0;
  while (!u) u = rnd();
  while (!v) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const fmts = {};
const fmtFor = (tz) => (fmts[tz] ||= new Intl.DateTimeFormat('en-US', {
  timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
}));
function partsAt(ms) {
  const o = {};
  for (const p of fmtFor(MK.tz).formatToParts(new Date(ms))) o[p.type] = p.value;
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, mi: +o.minute, s: +o.second, wd: o.weekday };
}
function zoned(y, m, d, h, mi) {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = partsAt(guess);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return guess - (asUtc - Math.floor(guess / 1000) * 1000);
}
const isWeekend = (wd) => wd === 'Sat' || wd === 'Sun';

/** 마감(16:00 ET)이 이미 지난 가장 최근 평일 */
function lastTradingDay(nowMs = Date.now()) {
  let ms = nowMs;
  for (let i = 0; i < 10; i++) {
    const p = partsAt(ms);
    if (!isWeekend(p.wd) && zoned(p.y, p.m, p.d, MK.close[0], MK.close[1]) <= nowMs) return { y: p.y, m: p.m, d: p.d };
    ms -= 86400000;
  }
  const p = partsAt(nowMs);
  return { y: p.y, m: p.m, d: p.d };
}
function prevWeekday(day) {
  let ms = zoned(day.y, day.m, day.d, 12, 0) - 86400000;
  while (isWeekend(partsAt(ms).wd)) ms -= 86400000;
  const p = partsAt(ms);
  return { y: p.y, m: p.m, d: p.d };
}

function walkBack(rnd, n, endPrice, sigma) {
  const a = new Array(n);
  a[n - 1] = endPrice;
  for (let i = n - 1; i > 0; i--) a[i - 1] = a[i] * Math.exp(-sigma * gauss(rnd));
  return a;
}

function profile(sym) {
  const seed = hash(sym);
  const rnd = mulberry32(seed);
  if (isKrSym(sym)) {
    const price = Math.round((10000 + rnd() * 290000) / 100) * 100;
    const dayPct = (rnd() - 0.45) * 0.04;
    return {
      name: `${sym.split('.')[0]} (demo)`, exchange: sym.endsWith('.KQ') ? 'KOSDAQ' : 'KOSPI', seed, price,
      prev: Math.round(price / (1 + dayPct) / 10) * 10, ah: price, cap: 1e12 + rnd() * 4e14, pe: +(6 + rnd() * 30).toFixed(2),
      hi52: Math.round(price * (1.05 + rnd() * 0.35)), lo52: Math.round(price * (0.55 + rnd() * 0.35)),
      div: rnd() < 0.6 ? +(0.5 + rnd() * 3).toFixed(2) : null, divAmt: null, vol: 0.001 + rnd() * 0.0012,
    };
  }
  const known = KNOWN[sym] || { name: `${sym} (demo)`, exchange: 'NASDAQ' };
  if (sym === 'TSLA') {
    return { ...known, seed, price: 403.82, prev: 399.81, ah: 404.32, cap: 1.6e12, pe: 444.05, hi52: 498.82, lo52: 297.38, div: null, divAmt: null, vol: 0.0014 };
  }
  const price = +(40 + rnd() * 460).toFixed(2);
  const dayPct = (rnd() - 0.45) * 0.04;
  return {
    ...known, seed, price,
    prev: +(price / (1 + dayPct)).toFixed(2),
    ah: +(price * (1 + (rnd() - 0.5) * 0.004)).toFixed(2),
    cap: 5e10 + rnd() * 2.5e12,
    pe: +(8 + rnd() * 50).toFixed(2),
    hi52: +(price * (1.05 + rnd() * 0.35)).toFixed(2),
    lo52: +(price * (0.55 + rnd() * 0.35)).toFixed(2),
    div: rnd() < 0.5 ? +(0.3 + rnd() * 2.5).toFixed(2) : null,
    divAmt: null,
    vol: 0.0008 + rnd() * 0.0012,
  };
}

function chart1d(p, day) {
  const rnd = mulberry32(p.seed ^ 0x1d);
  const start = zoned(day.y, day.m, day.d, MK.open[0], MK.open[1]) / 1000;
  const end = zoned(day.y, day.m, day.d, MK.close[0], MK.close[1]) / 1000;
  const reg = walkBack(rnd, Math.round((end - start) / 300) + 1, p.price, p.vol);
  const pts = reg.map((v, i) => [start + i * 300, +v.toFixed(2)]);
  const m = MK.post;
  const post = walkBack(rnd, m + 1, p.ah, p.vol * 0.4);
  const shift = p.price - post[0];
  for (let i = 1; i <= m; i++) pts.push([end + i * 300, +(post[i] + shift * (1 - i / m)).toFixed(2)]);
  return { points: pts, session: { start, end } };
}

function seriesChart(p, key, day) {
  const rnd = mulberry32(p.seed ^ hash(key));
  const endTs = zoned(day.y, day.m, day.d, MK.close[0], MK.close[1]) / 1000;
  const weekdayTs = (ts) => {
    while (isWeekend(partsAt(ts * 1000).wd)) ts -= 86400;
    return ts;
  };
  let ts = [];
  const dailySigma = p.vol * 11;
  let sigma = dailySigma;
  if (key === '5D') {
    sigma = p.vol * 3;
    let d = { ...day };
    for (let k = 0; k < 5; k++) {
      const s = zoned(d.y, d.m, d.d, MK.open[0], MK.open[1]) / 1000;
      const day13 = [];
      for (let i = 0; i < 13; i++) day13.push(s + i * 1800);
      ts = day13.concat(ts);
      d = prevWeekday(d);
    }
  } else if (key === '5Y' || key === 'MAX') {
    const n = key === '5Y' ? 260 : 120;
    const step = key === '5Y' ? 7 * 86400 : 30 * 86400;
    sigma = key === '5Y' ? dailySigma * 2.2 : dailySigma * 1.8;
    for (let i = n - 1; i >= 0; i--) ts.push(endTs - i * step);
  } else {
    let n = { '1M': 21, '6M': 126, '1Y': 252 }[key];
    if (key === 'YTD') {
      n = 0;
      for (let t = zoned(day.y, 1, 1, MK.close[0], MK.close[1]) / 1000; t <= endTs; t += 86400) if (!isWeekend(partsAt(t * 1000).wd)) n++;
      n = Math.max(n, 2);
    }
    let t = endTs;
    for (let i = 0; i < n; i++) {
      t = weekdayTs(t);
      ts.unshift(t);
      t -= 86400;
    }
  }
  const vals = walkBack(rnd, ts.length, p.price, sigma);
  return { points: ts.map((t, i) => [t, +vals[i].toFixed(2)]), session: null };
}

const NEG = [
  (n, en) => (en ? { title: `${n} supply chain delay concerns`, desc: 'Reports of key parts shortage, near-term earnings worries' } : { title: `${n} 공급망 지연 우려`, desc: '주요 부품 공급 차질 보도, 단기 실적 우려' }),
  (n, en) => (en ? { title: `${n} hit with lawsuit`, desc: 'Regulator opens probe, possible fines' } : { title: `${n} 소송 제기`, desc: '규제 당국 조사 착수, 벌금 가능성' }),
  (n, en) => (en ? { title: `${n} price target cut`, desc: 'Analyst downgrade, slowing growth worries' } : { title: `${n} 목표가 하향`, desc: '애널리스트 투자의견 하향, 성장 둔화 우려' }),
];
const POS = [
  (n, en) => (en ? { title: `${n} unveils new product`, desc: 'New product unveiled, market response is hot' } : { title: `${n} 신제품 공개`, desc: '신제품 공개, 시장 반응 뜨겁' }),
  (n, en) => (en ? { title: `${n} wins large order`, desc: 'Large contract win, revenue growth expected' } : { title: `${n} 대형 수주`, desc: '대규모 수주 소식, 매출 증가 기대' }),
  (n, en) => (en ? { title: `${n} quarterly profit expands`, desc: 'Earnings improve, guidance raised' } : { title: `${n} 분기 흑자 확대`, desc: '이익 개선, 가이던스 상향' }),
];
const MID = [
  (n, en) => (en ? { title: `${n} earnings release`, desc: 'Revenue beat expectations, cost pressure persists' } : { title: `${n} 실적 발표`, desc: '매출은 예상 상회, 비용 부담은 지속' }),
  (n, en) => (en ? { title: `${n} executive interview`, desc: 'Future plans mentioned, no concrete figures' } : { title: `${n} 경영진 인터뷰`, desc: '향후 계획 언급, 구체 수치는 없음' }),
  (n, en) => (en ? { title: `${n} shareholder meeting`, desc: 'Agenda approved, limited price impact' } : { title: `${n} 주주총회 개최`, desc: '안건 통과, 주가 영향은 제한적' }),
];

function news(sym, p, lang) {
  const en = lang === 'en';
  const now = Date.now();
  if (sym === 'TSLA') {
    return en
      ? [
        { title: 'Tesla crash incident', desc: 'Tesla Roadster collides with a passing vehicle, safety concerns', score: -0.7, time: now - 3 * 3.6e6 },
        { title: 'Tesla Z unveiled', desc: 'Tesla Z unveiled, hot response', score: 0.7, time: now - 6 * 3.6e6 },
        { title: 'Earnings release', desc: "Tesla's earnings: strong sales but heavy debt", score: 0.0, time: now - 9 * 3.6e6 },
      ]
      : [
        { title: 'TESLA 충돌 사건사고', desc: '테슬라 로드스터 지나가는 차량과 충돌, 안전 우려', score: -0.7, time: now - 3 * 3.6e6 },
        { title: '테슬라 Z 공개', desc: '테슬라 Z공개, 반응 뜨겁', score: 0.7, time: now - 6 * 3.6e6 },
        { title: '실적 공개', desc: '테슬라의 실적 공개, 매출 좋지만 빚 많음', score: 0.0, time: now - 9 * 3.6e6 },
      ];
  }
  const rnd = mulberry32(p.seed ^ 0x9e);
  const used = new Set();
  return [0, 1, 2].map((i) => {
    const sc = +((rnd() * 2 - 1) * 0.9).toFixed(2);
    const pool = sc < -0.25 ? NEG : sc > 0.25 ? POS : MID;
    let k = Math.floor(rnd() * pool.length);
    for (let tries = 0; tries < pool.length && used.has(`${sc < -0.25 ? 'n' : sc > 0.25 ? 'p' : 'm'}${k}`); tries++) k = (k + 1) % pool.length;
    used.add(`${sc < -0.25 ? 'n' : sc > 0.25 ? 'p' : 'm'}${k}`);
    return { ...pool[k](sym, en), score: sc, time: now - (i + 1) * 3 * 3.6e6 };
  });
}

function rawDemo(symbol, note, lang = 'ko') {
  const sym = symbol.toUpperCase();
  MK = isKrSym(sym) ? KR : US;
  const p = profile(sym);
  const day = lastTradingDay();
  const c = chart1d(p, day);
  const regPts = c.points.filter((q) => q[0] <= c.session.end);
  const six = seriesChart(p, '6M', day).points.map((q) => q[1]);
  const lastTs = c.points[c.points.length - 1][0];
  return {
    symbol: sym,
    name: p.name,
    exchange: p.exchange,
    currency: MK.currency,
    tz: MK.tz,
    price: p.price,
    prevClose: p.prev,
    marketState: 'CLOSED',
    lastTs,
    afterHours: MK.post ? { price: p.ah, change: +(p.ah - p.price).toFixed(2), pct: ((p.ah - p.price) / p.price) * 100 } : null,
    stats: {
      open: regPts[0][1],
      high: Math.max(...regPts.map((q) => q[1])),
      low: Math.min(...regPts.map((q) => q[1])),
      cap: p.cap, pe: p.pe, hi52: p.hi52, lo52: p.lo52, dividend: p.div, divAmt: p.divAmt,
    },
    chart: { range: '1D', tz: MK.tz, prevClose: p.prev, session: c.session, points: c.points },
    closes: six,
    news: news(sym, p, lang),
    source: 'demo',
    note: note || 'demo',
  };
}

function demoChart(symbol, key) {
  const sym = symbol.toUpperCase();
  MK = isKrSym(sym) ? KR : US;
  const p = profile(sym);
  const day = lastTradingDay();
  if (key === '1D') {
    const c = chart1d(p, day);
    return { range: '1D', tz: MK.tz, prevClose: p.prev, session: c.session, points: c.points };
  }
  const c = seriesChart(p, key, day);
  return { range: key, tz: MK.tz, prevClose: null, session: null, points: c.points };
}

module.exports = { rawDemo, demoChart };
