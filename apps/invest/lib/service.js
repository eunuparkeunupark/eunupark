'use strict';
// 서버(local-server.js)와 Vercel 함수(api/*.js)가 함께 쓰는 서비스 계층
const yahoo = require('./yahoo');
const demo = require('./demo');
const { assemble } = require('./stock');
const { searchAlias } = require('./alias');
const { translateBatch } = require('./translate');
const { digest } = require('./digest');
const { collectNews } = require('./news');

const FORCE_DEMO = process.env.WHYINVEST_DEMO === '1';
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

async function liveRaw(sym, lang) {
  const c1p = yahoo.getChart(sym, '1D');
  const [c1, c6, col, ex] = await Promise.all([
    c1p,
    yahoo.getChart(sym, '6M').catch(() => null),
    c1p.then((c) => collectNews(sym, c.meta.longName || c.meta.shortName || sym, lang)).catch(() => ({ items: [], sources: {} })),
    yahoo.getQuoteExtras(sym),
  ]);
  const news = col.items;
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
    newsSources: col.sources,
  };
}

const normLang = (x) => (x === 'en' ? 'en' : 'ko');

/** 요약 대체: 첫 문장, 최대 140자 */
function shortDesc(t) {
  const s = String(t || '').trim();
  const first = (s.match(/^.*?[.!?](\s|$)/) || [s])[0].trim();
  return first.length > 140 ? `${first.slice(0, 137)}…` : first;
}

async function translateEvents(v) {
  if (!v.events.length) return v;
  const texts = v.events.flatMap((e) => [e.title, e.desc || '']);
  const r = await translateBatch(texts, 'ko');
  v.events = v.events.map((e, i) => ({
    ...e,
    title: r.texts[i * 2],
    desc: r.texts[i * 2 + 1],
    origTitle: e.title,
    origDesc: e.desc || '',
  }));
  v.translate = { ok: r.ok, provider: r.provider, error: r.error };
  return v;
}

async function getStock(sym, lang) {
  if (FORCE_DEMO) return assemble(demo.rawDemo(sym, 'WHYINVEST_DEMO=1', lang), lang);
  try {
    const raw = await liveRaw(sym, lang);
    demoSyms.delete(sym);
    // 1순위: AI 요약 (Claude 또는 OpenAI)(사건 제목 + 한 줄 요약 + 호재/악재 점수, 언어별)
    // 회사 뉴스 최대 25 + 간접(경쟁사·업계·거시) 최대 15 → AI 가 영향 있는 것만 고름
    const byTime = (a, b) => (b.time || 0) - (a.time || 0);
    const direct = raw.news.filter((n) => (n.scope || 'company') === 'company').sort(byTime).slice(0, 25);
    const indirect = raw.news.filter((n) => n.scope && n.scope !== 'company').sort(byTime).slice(0, 15);
    const recent = [...direct, ...indirect];
    const dg = await digest(recent, { symbol: sym, name: raw.name, lang });
    if (dg && dg.ok) {
      const relevant = dg.items.filter((x) => x.relevant);
      raw.news = relevant.length ? relevant : dg.items;
      const v = assemble(raw, lang);
      v.digest = { ok: true, provider: dg.provider };
      v.newsSources = raw.newsSources;
      return v;
    }
    // 2순위: 키워드 분류 + (한국어면) 번역, 요약은 첫 문장만
    raw.news = raw.news.filter((n) => (n.scope || 'company') === 'company').map((n) => ({ ...n, desc: shortDesc(n.desc) }));
    let v = assemble(raw, lang);
    if (lang === 'ko') v = await translateEvents(v);
    v.digest = { ok: false, error: dg ? dg.error : 'AI API key not set' };
    return v;
  } catch (e) {
    if (e && e.notFound) throw e;
    demoSyms.set(sym, Date.now());
    const note = lang === 'en' ? `Live fetch failed: ${e.message}` : `실시간 조회 실패: ${e.message}`;
    return assemble(demo.rawDemo(sym, note, lang), lang);
  }
}

async function getChart(sym, key) {
  if (!yahoo.RANGES[key]) throw Object.assign(new Error('bad range'), { status: 400 });
  if (FORCE_DEMO || demoSyms.has(sym)) return demo.demoChart(sym, key);
  return chartPayload(await yahoo.getChart(sym, key), key);
}


const stockCached = (sym, lang) => cached(`s:${sym}:${lang}`, () => getStock(sym, lang));
const chartCached = (sym, range) => cached(`c:${sym}:${range}`, () => getChart(sym, range));

async function search(q, lang) {
  const text = String(q || '').trim().slice(0, 40);
  if (!text) return [];
  const out = [];
  const seen = new Set();
  const add = (r) => { if (r.symbol && !seen.has(r.symbol)) { seen.add(r.symbol); out.push(r); } };
  searchAlias(text).forEach(add);
  if (!FORCE_DEMO) {
    try { (await yahoo.searchSymbols(text)).forEach(add); } catch { /* 별칭/직접입력으로 대체 */ }
  }
  const direct = text.toUpperCase();
  if (!out.length && SYMBOL_RE.test(direct) && /^[A-Z.\-^=]{1,6}$/.test(direct)) add({ symbol: direct, name: lang === 'en' ? 'Direct input' : '직접 입력', exchange: '' });
  return out.slice(0, 8);
}

/** 공통 요청 처리: {status, body} 반환 */
async function handle(kind, symRaw, rangeRaw, langRaw) {
  const lang = normLang(langRaw);
  if (kind === 'search') {
    try { return { status: 200, body: { results: await cached(`q:${lang}:${String(symRaw).toLowerCase()}`, () => search(symRaw, lang)) } }; }
    catch (e) { return { status: 502, body: { error: e.message || 'search failed' } }; }
  }
  const sym = String(symRaw || '').toUpperCase().trim();
  if (!SYMBOL_RE.test(sym)) return { status: 400, body: { error: 'invalid symbol' } };
  try {
    if (kind === 'stock') return { status: 200, body: await stockCached(sym, lang) };
    const range = String(rangeRaw || '1D').toUpperCase();
    return { status: 200, body: await chartCached(sym, range) };
  } catch (e) {
    if (e && e.notFound) return { status: 404, body: { error: lang === 'en' ? 'Symbol not found' : '종목을 찾을 수 없음' } };
    return { status: e.status || 502, body: { error: e.message || 'upstream error' } };
  }
}

module.exports = { handle, FORCE_DEMO };
