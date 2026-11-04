'use strict';
const { classify, labelOf, buildSignal } = require('./analyze');

/**
 * live / demo 공통: raw → 클라이언트용 응답.
 * raw: { symbol,name,exchange,currency,tz,price,prevClose,chart,afterHours,stats,
 *        closes (일봉 종가 배열, 최근 6개월),news[{title,desc,url,time,score?}],
 *        marketState,lastTs,source,note }
 */
function assemble(raw, lang = 'ko', { prev = null, deep = null } = {}) {
  const scored = raw.news.map((n) => {
    if (typeof n.score === 'number') return { ...n, label: labelOf(n.score) };
    const c = classify(`${n.title} ${n.desc || ''}`);
    return { ...n, score: c.score, label: c.label };
  });

  const impact = (e) => {
    const ageH = e.time ? Math.max(0, (Date.now() - e.time) / 3.6e6) : 0;
    return Math.abs(e.score) * Math.exp(-ageH / 72) * (1 + Math.log(Math.max(1, e.count || 1)));
  };
  const ranked = [...scored].sort((a, b) => impact(b) - impact(a)).slice(0, 30);

  const change = raw.price - raw.prevClose;
  const changePct = raw.prevClose ? (change / raw.prevClose) * 100 : null;

  const signal = buildSignal({
    events: scored,
    closes: raw.closes,
    price: raw.price,
    hi52: raw.stats.hi52,
    changePct,
    analyst: raw.analyst || {},
    pe: { trailing: raw.stats.pe, forward: raw.forwardPE ?? null },
    lang,
    prev,
    deep,
  });

  return {
    symbol: raw.symbol,
    name: raw.name,
    nameKo: raw.nameKo || null,
    code: raw.code || null,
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
    events: ranked.map((e) => ({
      id: e.id || null,
      title: e.title,
      desc: e.desc || '',
      label: e.label,
      score: e.score,
      url: e.url || null,
      time: e.time || null,
      firstSeen: e.firstSeen || e.time || null,
      count: e.count || 1,
      sources: e.sources || (e.source ? [e.source] : []),
      source: e.source || null,
      scope: e.scope || 'company',
      ...(e.origTitle ? { origTitle: e.origTitle } : {}),
    })),
    eventCount: scored.length,
    signal,
    earnings: raw.earnings || null,
    lang,
    source: raw.source,
    note: raw.note || null,
    asOf: Date.now(),
  };
}

module.exports = { assemble };
