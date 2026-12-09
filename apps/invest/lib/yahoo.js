'use strict';
// Yahoo Finance 비공식 엔드포인트. 공식 API 아님 → 예고 없이 막히거나 바뀔 수 있음.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const TIMEOUT = 5000; // 늦은 출처는 버리고 진행

const RANGES = {
  '1D': { range: '1d', interval: '5m', prepost: true },
  '5D': { range: '5d', interval: '30m', prepost: false },
  '1M': { range: '1mo', interval: '1d', prepost: false },
  '6M': { range: '6mo', interval: '1d', prepost: false },
  YTD: { range: 'ytd', interval: '1d', prepost: false },
  '1Y': { range: '1y', interval: '1d', prepost: false },
  '5Y': { range: '5y', interval: '1wk', prepost: false },
  MAX: { range: 'max', interval: '1mo', prepost: false },
};

class NotFoundError extends Error {
  constructor(msg) {
    super(msg);
    this.notFound = true;
  }
}

async function http(url, headers = {}) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: '*/*', ...headers },
    signal: AbortSignal.timeout(TIMEOUT),
    redirect: 'follow',
  });
  return res;
}

async function getJson(url, headers) {
  const res = await http(url, headers);
  if (res.status === 404) throw new NotFoundError('symbol not found');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const EX_MAP = {
  NMS: 'NASDAQ', NGM: 'NASDAQ', NCM: 'NASDAQ', NASDAQ: 'NASDAQ', NasdaqGS: 'NASDAQ', NasdaqGM: 'NASDAQ', NasdaqCM: 'NASDAQ',
  NYQ: 'NYSE', NYSE: 'NYSE', ASE: 'NYSE American', PCX: 'NYSE Arca', BTS: 'Cboe', BATS: 'Cboe',
  KSC: 'KOSPI', KSE: 'KOSPI', KOE: 'KOSDAQ', KOSDAQ: 'KOSDAQ', KOSPI: 'KOSPI',
};
const prettyExchange = (...names) => {
  for (const n of names) if (n && EX_MAP[n]) return EX_MAP[n];
  return names.find(Boolean) || '';
};

async function getChart(symbol, key = '1D') {
  const r = RANGES[String(key).toUpperCase()];
  if (!r) throw new Error('bad range');
  const url =
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}` +
    `?range=${r.range}&interval=${r.interval}&includePrePost=${r.prepost}`;
  const j = await getJson(url);
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res) {
    const err = j && j.chart && j.chart.error;
    if (err && /not found/i.test(`${err.code} ${err.description}`)) throw new NotFoundError(err.description);
    throw new Error((err && err.description) || 'no chart data');
  }
  const ts = res.timestamp || [];
  const q = (res.indicators && res.indicators.quote && res.indicators.quote[0]) || {};
  const points = [];
  const opens = [];
  for (let i = 0; i < ts.length; i++) {
    if (q.close && q.close[i] != null) points.push([ts[i], q.close[i]]);
    if (q.open && q.open[i] != null) opens.push([ts[i], q.open[i]]);
  }
  return { meta: res.meta || {}, points, opens, rangeKey: String(key).toUpperCase() };
}

// ---- crumb (v7 quote 에 필요: marketCap, P/E, 배당) ----
let crumbState = null;
async function getCrumb() {
  if (crumbState && Date.now() - crumbState.at < 3600e3) return crumbState;
  const r1 = await fetch('https://fc.yahoo.com', { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
  const cookie = (r1.headers.getSetCookie ? r1.headers.getSetCookie() : []).map((c) => c.split(';')[0]).join('; ');
  if (!cookie) throw new Error('no cookie');
  const r2 = await http('https://query1.finance.yahoo.com/v1/test/getcrumb', { Cookie: cookie });
  const crumb = (await r2.text()).trim();
  if (!r2.ok || !crumb || crumb.includes('<')) throw new Error('no crumb');
  crumbState = { crumb, cookie, at: Date.now() };
  return crumbState;
}

/** 실패해도 throw 안 함 → {} */
async function getQuoteExtras(symbol) {
  try {
    const { crumb, cookie } = await getCrumb();
    const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbol)}&crumb=${encodeURIComponent(crumb)}`;
    const j = await getJson(url, { Cookie: cookie });
    return (j.quoteResponse && j.quoteResponse.result && j.quoteResponse.result[0]) || {};
  } catch {
    crumbState = null;
    return {};
  }
}

// ---- news (RSS) ----
const decode = (s) =>
  String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

async function getNews(symbol) {
  const url = `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`;
  const res = await http(url);
  if (!res.ok) throw new Error(`news HTTP ${res.status}`);
  const xml = await res.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (t) => {
      const mm = m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`));
      return mm ? decode(mm[1]) : '';
    };
    const title = tag('title');
    if (!title) continue;
    const t = Date.parse(tag('pubDate'));
    items.push({ title, desc: tag('description'), url: tag('link') || null, time: isNaN(t) ? null : t });
  }
  return items.slice(0, 20);
}

/** 종목명/티커 검색. 실패 시 throw */
async function searchSymbols(q) {
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&lang=en-US`;
  const j = await getJson(url);
  return ((j && j.quotes) || [])
    .filter((x) => x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF'))
    .map((x) => ({ symbol: x.symbol, name: x.longname || x.shortname || x.symbol, exchange: prettyExchange(x.exchDisp, x.exchange) }));
}

/** 업종 정보 (Yahoo 검색 결과의 sector/industry). 실패 시 {} */
async function getProfile(symbol) {
  try {
    const j = await getJson(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=5&newsCount=0&lang=en-US`);
    const q = ((j && j.quotes) || []).find((x) => x.symbol === symbol) || {};
    return { sector: q.sector || q.sectorDisp || null, industry: q.industry || q.industryDisp || null };
  } catch {
    return {};
  }
}

/** 임의 RSS/Atom 가져오기 → [{title,desc,url,time,source}] */
async function getRss(url, sourceName) {
  const res = await http(url);
  if (!res.ok) throw new Error(`${sourceName} HTTP ${res.status}`);
  const xml = await res.text();
  const items = [];
  for (const m of xml.matchAll(/<(item|entry)>([\s\S]*?)<\/\1>/g)) {
    const body = m[2];
    const tag = (t) => {
      const mm = body.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`));
      return mm ? decode(mm[1]) : '';
    };
    let title = tag('title');
    if (!title) continue;
    const src = tag('source') || sourceName;
    if (src && title.endsWith(` - ${src}`)) title = title.slice(0, -(src.length + 3));
    const linkHref = (body.match(/<link[^>]*href="([^"]+)"/) || [])[1];
    const t = Date.parse(tag('pubDate') || tag('published') || tag('updated'));
    items.push({ title, desc: tag('description') || tag('summary'), url: tag('link') || linkHref || null, time: isNaN(t) ? null : t, source: src });
  }
  return items;
}

/** Google 뉴스 RSS (키 불필요). 실패 시 throw */
async function getGoogleNews(symbol, name) {
  const short = String(name || '').replace(/,?\s+(Inc\.?|Corp\.?|Corporation|Co\.?|Ltd\.?|plc|Holdings?|Platforms|Company)\b.*$/i, '').trim() || symbol;
  const q = `(${short} OR ${symbol}) stock when:7d`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
  const res = await http(url);
  if (!res.ok) throw new Error(`gnews HTTP ${res.status}`);
  const xml = await res.text();
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const tag = (t) => {
      const mm = m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`));
      return mm ? decode(mm[1]) : '';
    };
    const raw = tag('title');
    if (!raw) continue;
    const src = tag('source');
    const title = src && raw.endsWith(` - ${src}`) ? raw.slice(0, -(src.length + 3)) : raw;
    const t = Date.parse(tag('pubDate'));
    items.push({ title, desc: '', url: tag('link') || null, time: isNaN(t) ? null : t, source: src || null });
  }
  return items.slice(0, 20);
}

/** 두 출처 합치기: 제목 기준 중복 제거, 최신순 */
function mergeNews(...lists) {
  const seen = new Set();
  const out = [];
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9가-힣]+/g, ' ').trim().slice(0, 60);
  for (const n of lists.flat()) {
    const k = norm(n.title);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(n);
  }
  return out.sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 80);
}

/** 1D 차트의 정규장 구간(마지막 데이터가 있는 날 기준) */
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

/** 장 상태: 마지막 데이터 20분 이내 + 정규장 안 → REGULAR, 정규장 뒤 → POST, 그 외 CLOSED */
function marketStateOf(meta, lastTs, nowSec = Date.now() / 1000) {
  const s = sessionFor(meta, lastTs);
  let state = 'CLOSED';
  if (s && nowSec - lastTs < 20 * 60) state = nowSec <= s.end ? 'REGULAR' : 'POST';
  return { state, session: s };
}

module.exports = { sessionFor, marketStateOf, RANGES, NotFoundError, getChart, getQuoteExtras, getNews, getGoogleNews, mergeNews, getProfile, getRss, searchSymbols, prettyExchange };
