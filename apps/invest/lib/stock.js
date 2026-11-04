'use strict';
const { classify, labelOf, buildSignal } = require('./analyze');

/**
 * live / demo 공통: raw → 클라이언트용 응답.
 * raw: { symbol,name,exchange,currency,tz,price,prevClose,chart,afterHours,stats,
 *        closes (일봉 종가 배열, 최근 6개월),news[{title,desc,url,time,score?}],
 *        marketState,lastTs,source,note }
 */
function assemble(raw, lang = 'ko') {
  const scored = raw.news.map((n) => {
    if (typeof n.score === 'number') return { ...n, label: labelOf(n.score) };
    const c = classify(`${n.title} ${n.desc || ''}`);
    return { ...n, score: c.score, label: c.label };
  });

  const impact = (e) => {
    const ageH = e.time ? Math.max(0, (Date.now() - e.time) / 3.6e6) : 0;
    return Math.abs(e.score) * Math.exp(-ageH / 72);
  };
  const top = [...scored].sort((a, b) => impact(b) - impact(a)).slice(0, 5);

  const change = raw.price - raw.prevClose;
  const changePct = raw.prevClose ? (change / raw.prevClose) * 100 : null;

  let ret1m = null;
  if (raw.closes && raw.closes.length > 5) {
    const c = raw.closes;
    const ref = c[Math.max(0, c.length - 22)];
    if (ref) ret1m = c[c.length - 1] / ref - 1;
  }

  const signal = buildSignal({
    events: scored,
    changePct,
    ret1m,
    price: raw.price,
    hi52: raw.stats.hi52,
    lo52: raw.stats.lo52,
    pe: raw.stats.pe,
    lang,
  });

  return {
    symbol: raw.symbol,
    name: raw.name,
    exchange: raw.exchange,
    currency: raw.currency,
    tz: raw.tz,
    price: raw.price,
    prevClose: raw.prevClose,
    change,
    changePct,
    marketState: raw.marketState,
    lastTs: raw.lastTs,
    afterHours: raw.afterHours,
    stats: raw.stats,
    chart: raw.chart,
    events: top.map((e) => ({ title: e.title, desc: e.desc || '', label: e.label, score: e.score, url: e.url || null, time: e.time || null, ...(e.origTitle ? { origTitle: e.origTitle } : {}), scope: e.scope || 'company', source: e.source || null })),
    eventCount: scored.length,
    signal,
    lang,
    source: raw.source,
    note: raw.note || null,
    asOf: Date.now(),
  };
}

module.exports = { assemble };
