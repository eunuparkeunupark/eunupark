'use strict';
// 서버(local-server.js)와 Vercel 함수(api/*.js)가 함께 쓰는 서비스 계층
const yahoo = require('./yahoo');
const demo = require('./demo');
const { assemble } = require('./stock');
const { searchAlias } = require('./alias');
const { translateBatch } = require('./translate');
const newsdb = require('./newsdb');
const krx = require('./krx');
const deep = require('./deep');
const issues = require('./issues');
const { bg } = require('./bg');
const { trendFactor } = require('./analyze');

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

async function liveRaw(sym, { withNews = true } = {}) {
  const c1p = yahoo.getChart(sym, '1D');
  const [c1, cY, doc, ex, kr] = await Promise.all([
    c1p,
    yahoo.getChart(sym, '1Y').catch(() => null),
    withNews ? c1p.then((c) => newsdb.getEventsFast(sym, c.meta.longName || c.meta.shortName || sym)).catch((e) => ({ events: [], error: e.message })) : null,
    yahoo.getQuoteExtras(sym),
    krx.infoOf(sym).catch(() => null),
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
    nameKo: kr ? kr.name : null,
    code: kr ? kr.code : null,
    exchange: krx.isKr(sym) ? (kr && kr.market) || (sym.endsWith('.KQ') ? 'KOSDAQ' : 'KOSPI') : yahoo.prettyExchange(ex.fullExchangeName, m.fullExchangeName, m.exchangeName),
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
    closes: cY ? cY.points.map((q) => q[1]) : null,
    analyst: { target: ex.targetMeanPrice ?? null, rating: parseRating(ex.averageAnalystRating), analysts: ex.numberOfAnalystOpinions ?? null },
    forwardPE: ex.forwardPE ?? null,
    earnings: ex.earningsTimestamp ? { time: ex.earningsTimestamp * 1000 } : null,
    doc,
    news: [],
    source: 'yahoo',
  };
}

const normLang = (x) => (x === 'en' ? 'en' : 'ko');
// "1.8 - Buy" → 1.8
const parseRating = (r) => { const n = parseFloat(String(r || '')); return Number.isFinite(n) ? n : null; };

/** 저장된 사건 → assemble 입력 */
function eventsToNews(doc, lang) {
  return (doc.events || []).map((e) => {
    const t = (lang === 'ko' ? e.ko : e.en) || e.en || {};
    const a0 = (e.articles && e.articles[0]) || {};
    return {
      id: e.id,
      title: t.title || a0.title || '',
      desc: t.desc || '',
      score: e.score,
      scope: e.scope,
      time: e.lastSeen,
      firstSeen: e.firstSeen,
      count: e.count || (e.articles || []).length || 1,
      url: a0.url || null,
      source: a0.source || null,
      sources: [...new Set((e.articles || []).map((x) => x.source).filter(Boolean))],
      origTitle: a0.title || null,
      needsTr: lang === 'ko' && !e.ko,
    };
  });
}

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

/** 시세만 (뉴스 기다리지 않음) */
async function getQuote(sym, lang) {
  let raw;
  if (FORCE_DEMO) raw = demo.rawDemo(sym, 'WHYINVEST_DEMO=1', lang);
  else {
    try { raw = await liveRaw(sym, { withNews: false }); demoSyms.delete(sym); } catch (e) {
      if (e && e.notFound) throw e;
      demoSyms.set(sym, Date.now());
      raw = demo.rawDemo(sym, lang === 'en' ? `Live fetch failed: ${e.message}` : `실시간 조회 실패: ${e.message}`, lang);
    }
  }
  if (lang === 'ko' && raw.nameKo) raw.name = raw.nameKo;
  raw.news = [];
  const v = assemble(raw, lang);
  v.events = [];
  v.signal = null;
  v.partial = true;
  return v;
}

/** 심층 분석 입력 요약 */
function deepCtx(raw, v) {
  const tf = trendFactor(raw.closes, raw.price, raw.stats.hi52);
  return {
    name: raw.name,
    events: v.events.map((e) => ({ ...e, enTitle: e.enTitle, enDesc: e.enDesc })),
    price: {
      price: raw.price, currency: raw.currency, changePctToday: v.changePct,
      ret1m: tf ? +tf.ret1m.toFixed(4) : null, ret3m: tf ? +tf.ret3m.toFixed(4) : null,
      above200d: tf ? tf.aboveMa200 : null, nearHigh52: tf ? tf.nearHigh : null, dailyVol: tf ? +tf.vol.toFixed(4) : null,
      hi52: raw.stats.hi52, lo52: raw.stats.lo52,
    },
    analyst: raw.analyst || null,
    pe: { trailing: raw.stats.pe, forward: raw.forwardPE ?? null },
    factors: (v.signal.factors || []).filter((f) => f.key !== 'ai'),
  };
}

async function getStock(sym, lang) {
  if (FORCE_DEMO) return assemble(demo.rawDemo(sym, 'WHYINVEST_DEMO=1', lang), lang);
  let raw;
  try {
    raw = await liveRaw(sym);
    demoSyms.delete(sym);
  } catch (e) {
    if (e && e.notFound) throw e;
    demoSyms.set(sym, Date.now());
    const note = lang === 'en' ? `Live fetch failed: ${e.message}` : `실시간 조회 실패: ${e.message}`;
    return assemble(demo.rawDemo(sym, note, lang), lang);
  }
  const doc = raw.doc || { events: [] };
  const dp = await deep.getDeep(sym);
  const dv = dp && dp.t ? dp : null;
  if (lang === 'ko' && raw.nameKo) raw.name = raw.nameKo;
  raw.news = eventsToNews(doc, lang);
  let v = assemble(raw, lang, { prev: doc.lastVerdict || null, deep: dv });
  // AI 없이 저장된 사건(영어 원문)은 한국어일 때 번역
  if (lang === 'ko' && v.events.some((e) => raw.news.find((n) => n.id === e.id && n.needsTr))) {
    const need = v.events.filter((e) => raw.news.find((n) => n.id === e.id && n.needsTr));
    const tv = await translateEvents({ events: need.map((e) => ({ ...e, desc: shortDesc(e.desc) })) });
    const map = new Map(tv.events.map((e) => [e.id, e]));
    v.events = v.events.map((e) => map.get(e.id) || e);
    v.translate = tv.translate;
  }
  v.digest = doc.digest || (doc.error ? { ok: false, error: doc.error } : null);
  v.headline = (dv && dv[lang] && dv[lang].headline) || (doc.headline && doc.headline[lang]) || '';
  v.newsUpdatedAt = doc.updatedAt || null;
  v.newsSources = doc.sources || {};
  v.stale = !!doc.stale;
  v.pending = !!doc.pending;
  v.deep = dv ? { t: dv.t, verdict: dv.verdict, stance: dv.stance, confidence: dv.confidence, model: dv.model, ...(dv[lang] || dv.en || {}) } : null;
  if (doc.updatedAt && (!doc.lastVerdict || doc.lastVerdict.verdict !== v.signal.verdict)) bg(newsdb.saveVerdict(sym, v.signal.verdict));
  // 심층 분석: AI 정리된 사건이 있을 때만, 백그라운드
  if (doc.digest && doc.digest.ok && !v.pending) {
    const enMap = new Map((doc.events || []).map((e) => [e.id, e.en || {}]));
    const ctx = deepCtx(raw, v);
    ctx.events = ctx.events.map((e) => ({ ...e, enTitle: (enMap.get(e.id) || {}).title, enDesc: (enMap.get(e.id) || {}).desc }));
    bg(deep.maybeRun(sym, ctx).then((d) => { if (d) invalidate(sym); }));
  }
  return v;
}

async function getChart(sym, key) {
  if (!yahoo.RANGES[key]) throw Object.assign(new Error('bad range'), { status: 400 });
  if (FORCE_DEMO || demoSyms.has(sym)) return demo.demoChart(sym, key);
  return chartPayload(await yahoo.getChart(sym, key), key);
}


/** 백그라운드 작업이 끝나면 그 종목 응답 캐시 비움 */
function invalidate(sym) { for (const k of [...cache.keys()]) if (k.startsWith(`s:${sym}:`)) cache.delete(k); }
// 정리 중(stale/pending) 응답은 캐시하지 않음 → 재요청 시 새 결과
async function stockCached(sym, lang) {
  const key = `s:${sym}:${lang}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const v = await getStock(sym, lang);
  if (!v.stale && !v.pending) cache.set(key, { t: Date.now(), v });
  return v;
}
const quoteCached = (sym, lang) => cached(`q2:${sym}:${lang}`, () => getQuote(sym, lang));
const chartCached = (sym, range) => cached(`c:${sym}:${range}`, () => getChart(sym, range));

async function search(q, lang) {
  const text = String(q || '').trim().slice(0, 40);
  if (!text) return [];
  const out = [];
  const seen = new Set();
  const add = (r) => { if (r.symbol && !seen.has(r.symbol)) { seen.add(r.symbol); out.push(r); } };
  // 국내: 한글 또는 숫자 입력이면 KRX 목록 우선
  if (/[가-힣]/.test(text) || /^\d{1,6}$/.test(text)) (await krx.search(text, 6).catch(() => [])).forEach(add);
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
  if (kind === 'issues') {
    const market = ['US', 'KR', 'MIX'].includes(String(symRaw || '').toUpperCase()) ? String(symRaw).toUpperCase() : 'MIX';
    try { return { status: 200, body: { market, lang, ...(await issues.issuesFor(market, lang)) } }; }
    catch (e) { return { status: 502, body: { error: e.message } }; }
  }
  const sym = String(symRaw || '').toUpperCase().trim();
  if (!SYMBOL_RE.test(sym)) return { status: 400, body: { error: 'invalid symbol' } };
  try {
    if (kind === 'stock') return { status: 200, body: await stockCached(sym, lang) };
    if (kind === 'quote') return { status: 200, body: await quoteCached(sym, lang) };
    const range = String(rangeRaw || '1D').toUpperCase();
    return { status: 200, body: await chartCached(sym, range) };
  } catch (e) {
    if (e && e.notFound) return { status: 404, body: { error: lang === 'en' ? 'Symbol not found' : '종목을 찾을 수 없음' } };
    return { status: e.status || 502, body: { error: e.message || 'upstream error' } };
  }
}

module.exports = { handle, FORCE_DEMO };
