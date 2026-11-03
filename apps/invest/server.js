'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const yahoo = require('./lib/yahoo');
const demo = require('./lib/demo');
const { assemble } = require('./lib/stock');

const PORT = Number(process.env.PORT) || 3000;
const FORCE_DEMO = process.env.WHYINVEST_DEMO === '1';
const PUBLIC = path.join(__dirname, 'public');
const TTL = 45_000;

const cache = new Map();
const demoSyms = new Map(); // 데모로 응답한 심볼 → 차트도 데모로 일관 유지
async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return v;
}

const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-^=]{0,11}$/;

// ---------- live ----------
function sessionFor(meta, lastTs) {
  const reg = meta.currentTradingPeriod && meta.currentTradingPeriod.regular;
  if (!reg) return null;
  let { start, end } = reg;
  // 주말/장 전에는 Yahoo가 '다음 거래일' 세션을 줄 수 있음 → 마지막 데이터가 있는 날로 이동
  while (start > lastTs) {
    start -= 86400;
    end -= 86400;
  }
  return { start, end };
}

function chartPayload(c, key) {
  const pts = c.points;
  if (!pts.length) throw new Error('no chart points');
  if (key !== '1D') return { range: key, tz: c.meta.exchangeTimezoneName || 'America/New_York', prevClose: null, session: null, points: pts };
  const lastTs = pts[pts.length - 1][0];
  return {
    range: '1D',
    tz: c.meta.exchangeTimezoneName || 'America/New_York',
    prevClose: c.meta.previousClose ?? c.meta.chartPreviousClose ?? null,
    session: sessionFor(c.meta, lastTs),
    points: pts,
  };
}

async function liveRaw(sym) {
  const [c1, c6, news, ex] = await Promise.all([
    yahoo.getChart(sym, '1D'),
    yahoo.getChart(sym, '6M').catch(() => null),
    yahoo.getNews(sym).catch(() => []),
    yahoo.getQuoteExtras(sym),
  ]);
  const m = c1.meta;
  const chart = chartPayload(c1, '1D');
  const pts = chart.points;
  const lastTs = pts[pts.length - 1][0];
  const s = chart.session;
  const price = m.regularMarketPrice ?? pts[pts.length - 1][1];
  const prevClose = chart.prevClose ?? ex.regularMarketPreviousClose;
  if (prevClose == null) throw new Error('no previous close');

  const regPts = s ? pts.filter((q) => q[0] >= s.start && q[0] <= s.end) : pts;
  const openPt = s ? c1.opens.find((q) => q[0] >= s.start) : c1.opens[0];
  const nowSec = Date.now() / 1000;
  let marketState = 'CLOSED';
  if (s && nowSec - lastTs < 20 * 60) marketState = nowSec <= s.end ? 'REGULAR' : 'POST';

  let afterHours = null;
  if (s && lastTs > s.end) {
    const ahp = pts[pts.length - 1][1];
    afterHours = { price: ahp, change: ahp - price, pct: ((ahp - price) / price) * 100 };
  }
  const yld = ex.trailingAnnualDividendYield;
  const rate = ex.trailingAnnualDividendRate;
  return {
    symbol: sym,
    name: m.longName || m.shortName || ex.longName || ex.shortName || sym,
    exchange: yahoo.prettyExchange(ex.fullExchangeName, m.fullExchangeName, m.exchangeName),
    currency: m.currency || 'USD',
    tz: chart.tz,
    price,
    prevClose,
    marketState,
    lastTs,
    afterHours,
    stats: {
      open: openPt ? openPt[1] : ex.regularMarketOpen ?? null,
      high: m.regularMarketDayHigh ?? (regPts.length ? Math.max(...regPts.map((q) => q[1])) : null),
      low: m.regularMarketDayLow ?? (regPts.length ? Math.min(...regPts.map((q) => q[1])) : null),
      cap: ex.marketCap ?? null,
      pe: ex.trailingPE ?? null,
      hi52: m.fiftyTwoWeekHigh ?? ex.fiftyTwoWeekHigh ?? null,
      lo52: m.fiftyTwoWeekLow ?? ex.fiftyTwoWeekLow ?? null,
      dividend: yld ? yld * 100 : null,
      divAmt: rate ? rate / 4 : null, // 분기 지급 가정(연 배당 ÷ 4)
    },
    chart,
    closes: c6 ? c6.points.map((q) => q[1]) : null,
    news,
    source: 'yahoo',
  };
}

async function getStock(sym) {
  if (FORCE_DEMO) return assemble(demo.rawDemo(sym, 'WHYINVEST_DEMO=1'));
  try {
    const v = assemble(await liveRaw(sym));
    demoSyms.delete(sym);
    return v;
  } catch (e) {
    if (e && e.notFound) throw e;
    demoSyms.set(sym, Date.now());
    return assemble(demo.rawDemo(sym, `실시간 조회 실패: ${e.message}`));
  }
}

async function getChart(sym, key) {
  if (!yahoo.RANGES[key]) throw Object.assign(new Error('bad range'), { status: 400 });
  if (FORCE_DEMO || demoSyms.has(sym)) return demo.demoChart(sym, key);
  return chartPayload(await yahoo.getChart(sym, key), key);
}

// ---------- http ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.png': 'image/png',
};
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, demo: FORCE_DEMO });
      const sym = (url.searchParams.get('symbol') || '').toUpperCase().trim();
      if (!SYMBOL_RE.test(sym)) return send(res, 400, { error: 'invalid symbol' });
      if (url.pathname === '/api/stock') return send(res, 200, await cached(`s:${sym}`, () => getStock(sym)));
      if (url.pathname === '/api/chart') {
        const range = (url.searchParams.get('range') || '1D').toUpperCase();
        return send(res, 200, await cached(`c:${sym}:${range}`, () => getChart(sym, range)));
      }
      return send(res, 404, { error: 'not found' });
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'forbidden', 'text/plain');
    fs.readFile(file, (err, buf) => {
      if (err) return send(res, 404, 'not found', 'text/plain');
      send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
    });
  } catch (e) {
    if (e && e.notFound) return send(res, 404, { error: '종목을 찾을 수 없음' });
    send(res, e.status || 502, { error: e.message || 'upstream error' });
  }
});

server.listen(PORT, () => console.log(`WhyInvest → http://localhost:${PORT}${FORCE_DEMO ? '  (DEMO 모드)' : ''}`));
