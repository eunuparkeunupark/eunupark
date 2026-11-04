'use strict';
// 뉴스 수집: 회사 직접 뉴스 + 경쟁사 + 업계 + 거시경제 + (한국어면) 국내 기사. 모두 키 불필요, 각 출처 실패는 무시.
const yahoo = require('./yahoo');
const { koNameOf } = require('./alias');
const { related } = require('./digest');
const { secFilings } = require('./sec');
const krx = require('./krx');
const { dartFilings } = require('./dart');

const shortName = (name, symbol) =>
  String(name || '').replace(/,?\s+(Inc\.?|Corp\.?|Corporation|Co\.?|Ltd\.?|plc|Holdings?|Platforms|Company|Group)\b.*$/i, '').trim() || symbol;

const gnewsUrl = (q, lang) => lang === 'ko'
  ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`
  : `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;

const tagged = (p, scope, limit) => p.then((items) => items.slice(0, limit).map((n) => ({ ...n, scope }))).catch(() => []);

const macroCache = { t: 0, items: [] };
async function macroNews() {
  if (Date.now() - macroCache.t < 10 * 60 * 1000) return macroCache.items;
  const items = await tagged(yahoo.getRss(gnewsUrl('(Federal Reserve OR inflation OR "interest rates" OR tariffs OR "stock market") when:2d', 'en'), 'Google News'), 'macro', 8);
  if (items.length) Object.assign(macroCache, { t: Date.now(), items });
  return items;
}

const krMacroCache = { t: 0, items: [] };
async function krMacroNews() {
  if (Date.now() - krMacroCache.t < 10 * 60 * 1000) return krMacroCache.items;
  const items = await tagged(yahoo.getRss(gnewsUrl('(한국은행 기준금리 OR 원달러 환율 OR 코스피 OR 외국인 순매수) when:2d', 'ko'), 'Google 뉴스'), 'macro', 8);
  if (items.length) Object.assign(krMacroCache, { t: Date.now(), items });
  return items;
}

/** 국내 종목: 한국어 뉴스 중심 + DART 공시 */
async function collectKr(symbol, name) {
  const info = await krx.infoOf(symbol);
  const ko = (info && info.name) || koNameOf(symbol) || shortName(name, symbol);
  const en = shortName(name, symbol);
  const code = symbol.split('.')[0];
  const rel = await related(symbol, `${ko} (${en})`).catch(() => null);
  const competitors = (rel && rel.competitors) || [];
  const themes = (rel && rel.themes) || [];
  const jobs = {
    korea: tagged(yahoo.getRss(gnewsUrl(`"${ko}" when:7d`, 'ko'), 'Google 뉴스'), 'company', 25),
    koreaStock: tagged(yahoo.getRss(gnewsUrl(`${ko} 주가 when:7d`, 'ko'), 'Google 뉴스'), 'company', 10),
    google: en && en !== code ? tagged(yahoo.getRss(gnewsUrl(`"${en}" when:7d`, 'en'), 'Google News'), 'company', 10) : Promise.resolve([]),
    yahoo: tagged(yahoo.getNews(symbol).then((a) => a.map((n) => ({ ...n, source: n.source || 'Yahoo Finance' }))), 'company', 10),
    dart: tagged(dartFilings(code, ko), 'filing', 10),
    competitors: competitors.length
      ? tagged(yahoo.getRss(gnewsUrl(`(${competitors.slice(0, 4).map((c) => `"${c}"`).join(' OR ')}) when:3d`, 'ko'), 'Google 뉴스'), 'competitor', 8)
      : Promise.resolve([]),
    industry: themes.length
      ? tagged(yahoo.getRss(gnewsUrl(`(${themes.slice(0, 3).map((t) => `"${t}"`).join(' OR ')}) when:3d`, 'ko'), 'Google 뉴스'), 'industry', 8)
      : Promise.resolve([]),
    macroKr: krMacroNews(),
    macro: macroNews().then((a) => a.slice(0, 4)),
  };
  const keys = Object.keys(jobs);
  const results = await Promise.all(keys.map((k) => jobs[k]));
  const sources = {};
  keys.forEach((k, i) => { sources[k] = results[i].length; });
  return { items: yahoo.mergeNews(...results).slice(0, 40), sources, profile: { nameKo: ko, competitors, themes } };
}

/**
 * @returns {Promise<{items:object[], sources:Record<string,number>}>}
 */
async function collectNews(symbol, name) {
  if (krx.isKr(symbol)) return collectKr(symbol, name);
  const short = shortName(name, symbol);
  const [profile, rel] = await Promise.all([yahoo.getProfile(symbol), related(symbol, short).catch(() => null)]);
  const competitors = (rel && rel.competitors) || [];
  const themes = (rel && rel.themes) || [];
  const industry = profile.industry || (themes[0] || null);

  const jobs = {
    yahoo: tagged(yahoo.getNews(symbol).then((a) => a.map((n) => ({ ...n, source: n.source || 'Yahoo Finance' }))), 'company', 20),
    google: tagged(yahoo.getRss(gnewsUrl(`("${short}" OR ${symbol}) when:7d`, 'en'), 'Google News'), 'company', 20),
    nasdaq: tagged(yahoo.getRss(`https://www.nasdaq.com/feed/rssoutbound?symbol=${encodeURIComponent(symbol)}`, 'Nasdaq'), 'company', 10),
    seekingalpha: tagged(yahoo.getRss(`https://seekingalpha.com/api/sa/combined/${encodeURIComponent(symbol)}.xml`, 'Seeking Alpha'), 'company', 10),
    competitors: competitors.length
      ? tagged(yahoo.getRss(gnewsUrl(`(${competitors.slice(0, 4).map((c) => `"${c}"`).join(' OR ')}) when:3d`, 'en'), 'Google News'), 'competitor', 8)
      : Promise.resolve([]),
    industry: industry
      ? tagged(yahoo.getRss(gnewsUrl(`("${industry}"${themes.slice(0, 2).map((t) => ` OR "${t}"`).join('')}) when:3d`, 'en'), 'Google News'), 'industry', 8)
      : Promise.resolve([]),
    macro: macroNews(),
  };
  jobs.sec = tagged(secFilings(symbol), 'filing', 6);
  const ko = koNameOf(symbol);
  jobs.korea = tagged(yahoo.getRss(gnewsUrl(`${ko || short} 주가 when:7d`, 'ko'), 'Google 뉴스'), 'company', 10);

  const keys = Object.keys(jobs);
  const results = await Promise.all(keys.map((k) => jobs[k]));
  const sources = {};
  keys.forEach((k, i) => { sources[k] = results[i].length; });
  // 회사 직접 뉴스 우선, 그다음 경쟁사·업계·거시 순으로 합침(중복 제목 제거)
  const items = yahoo.mergeNews(...results).slice(0, 40);
  return { items, sources, profile: { ...profile, competitors, themes } };
}

module.exports = { collectNews };
